//! A single small webview moves between native work areas. Frames carry a
//! display index and topology revision, never a caller-provided desktop origin.
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use tauri::{
    ipc::CapabilityBuilder, AppHandle, Emitter, Manager, Monitor, PhysicalPosition, PhysicalSize,
    WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tokio::sync::Mutex;

const LABEL: &str = "pet";
static SESSION: Mutex<Option<Session>> = Mutex::const_new(None);

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Frequency {
    #[default]
    Quieta,
    Curiosa,
    Travessa,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(default)]
struct Settings {
    andar: bool,
    perch: bool,
    ai: bool,
    gravity: bool,
    mirror: bool,
    rabiscar: bool,
    ritmo: Frequency,
    size: u16,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            andar: true,
            perch: false,
            ai: false,
            gravity: true,
            mirror: false,
            rabiscar: true,
            ritmo: Frequency::Curiosa,
            size: 108,
        }
    }
}

fn settings_file(app: &AppHandle) -> std::path::PathBuf {
    app.state::<crate::App>().dir.join("pet.json")
}

fn wayland() -> bool {
    cfg!(target_os = "linux")
        && std::env::var_os("WAYLAND_DISPLAY").is_some()
        && std::env::var("GDK_BACKEND").as_deref() != Ok("x11")
}

struct Session {
    settings: Settings,
    lang: String,
    paused: bool,
    vision: bool,
    nudge: bool,
    manual: tokio::sync::watch::Sender<u64>,
    permit: tokio::sync::watch::Sender<u64>,
    art: Option<(String, Value)>,
    last_idea: Option<std::time::Instant>,
    last_push: Option<std::time::Instant>,
    revision: u64,
    screens: Vec<Monitor>,
    screen: usize,
    topology: u64,
    motion: tokio::sync::watch::Sender<u64>,
    size: Option<PhysicalSize<u32>>,
    listening: bool,
}

fn same_display(a: &Monitor, b: &Monitor) -> bool {
    a.name() == b.name()
        && a.position() == b.position()
        && a.size() == b.size()
        && a.scale_factor() == b.scale_factor()
        && a.work_area().position == b.work_area().position
        && a.work_area().size == b.work_area().size
}

fn geometry(m: &Monitor) -> Value {
    let work = m.work_area();
    let pos = m.position();
    json!({
        "scale":m.scale_factor(), "x":work.position.x, "y":work.position.y,
        "w":work.size.width, "h":work.size.height, "left":pos.x, "top":pos.y,
        "right":i64::from(pos.x)+i64::from(m.size().width),
        "bottom":i64::from(pos.y)+i64::from(m.size().height)
    })
}

// Permit a partial frame across a seam, keeping its center on the selected
// physical monitor. Ordinary resting positions are inside the work area.
fn frame_axis(origin: i32, offset: f64, start: i32, span: u32, length: u32) -> i32 {
    let half = f64::from(length) / 2.0;
    let low = f64::from(start) - half;
    (f64::from(origin) + offset)
        .clamp(low, low + f64::from(span))
        .round() as i32
}

impl Session {
    fn new(app: &AppHandle) -> Self {
        let mut settings: Settings = fs::read(settings_file(app))
            .ok()
            .and_then(|data| serde_json::from_slice(&data).ok())
            .unwrap_or_default();
        settings.size = settings.size.clamp(80, 148);
        Self {
            settings,
            lang: "en".into(),
            paused: false,
            vision: false,
            nudge: false,
            manual: tokio::sync::watch::channel(0).0,
            permit: tokio::sync::watch::channel(0).0,
            art: None,
            last_idea: None,
            last_push: None,
            revision: 0,
            screens: Vec::new(),
            screen: 0,
            topology: 0,
            motion: tokio::sync::watch::channel(0).0,
            size: None,
            listening: false,
        }
    }

    fn snapshot(&self, active: bool) -> Value {
        let area = self.screens.get(self.screen).map(|screen| {
            let size = screen
                .work_area()
                .size
                .to_logical::<f64>(screen.scale_factor());
            json!({"width":size.width.floor(), "height":size.height.floor()})
        });
        json!({
            "ativo":active, "pausa":active && self.paused, "versao":self.revision,
            "config":self.settings, "lang":self.lang, "area":area,
            "multiple":self.screens.len()>1, "stage":wayland(),
            "screens":self.screens.iter().map(geometry).collect::<Vec<_>>(),
            "screen":self.screen, "topology":self.topology,
            "windows":cfg!(windows), "vision":self.vision && active, "nudge":self.nudge && active
        })
    }

    fn display(&mut self, window: &WebviewWindow, next: bool) -> Result<(), String> {
        let mut screens = window.available_monitors().map_err(|_| "display")?;
        screens.retain(|m| m.work_area().size.width > 0 && m.work_area().size.height > 0
            && m.scale_factor().is_finite() && m.scale_factor() > 0.0);
        screens.sort_by_key(|m| (m.position().x, m.position().y));
        if screens.is_empty() {
            return Err("display".into());
        }
        let changed = screens.len() != self.screens.len()
            || !screens.iter().zip(&self.screens).all(|(a,b)| same_display(a,b));
        if !changed && !next {
            return Ok(());
        }
        let selected = self.screens.get(self.screen).cloned()
            .or_else(|| window.current_monitor().ok().flatten())
            .or_else(|| window.primary_monitor().ok().flatten());
        let index = selected.and_then(|old| screens.iter().position(|s| {
            s.position() == old.position() && s.name() == old.name()
        })).unwrap_or(0);
        self.revoke();
        self.screen = (index + usize::from(next)) % screens.len();
        self.screens = screens;
        self.topology += 1;
        self.revision += 1;
        Ok(())
    }

    fn open(&mut self, app: &AppHandle) -> Result<(), String> {
        if app.get_webview_window(LABEL).is_some() {
            return Ok(());
        }
        if !self.listening {
            app.add_capability(
                CapabilityBuilder::new("pet-events")
                    .window(LABEL)
                    .permission("core:event:allow-listen")
                    .permission("core:event:allow-unlisten"),
            )
            .map_err(|_| "events")?;
            self.listening = true;
        }
        self.screens.clear();
        if let Some(main) = app.get_webview_window("main") {
            self.display(&main, false)?;
        }
        self.paused = false;
        self.size = None;
        let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("pet.html".into()))
            .title("Osage")
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .resizable(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .focused(false)
            .visible(false)
            .disable_drag_drop_handler()
            .inner_size(108.0, 108.0)
            .on_navigation(|url| {
                matches!(url.scheme(), "tauri" | "http" | "https")
                    && matches!(url.host_str(), Some("localhost" | "tauri.localhost"))
                    && url.path() == "/pet.html"
            })
            .build()
            .map_err(|_| "window")?;
        let handle = app.clone();
        window.on_window_event(move |event| {
            if matches!(event, WindowEvent::Destroyed) {
                let app = handle.clone();
                tauri::async_runtime::spawn(async move {
                    let mut session = SESSION.lock().await;
                    if let Some(pet) = session.as_mut() {
                        if app.get_webview_window(LABEL).is_none() {
                            pet.suspend();
                            pet.art = None;
                            pet.revision += 1;
                            app.state::<crate::App>().push("alive", pet.snapshot(false));
                        }
                    }
                });
            }
        });
        Ok(())
    }

    // Only a small rectangle belonging to this webview may move. The native
    // window contracts around the sprite so idle transparency won't eat clicks.
    fn frame(&mut self, window: &WebviewWindow, args: &[Value]) -> Result<bool, String> {
        if args.get(5).and_then(Value::as_u64) != Some(self.topology) {
            return Err("display".into());
        }
        let index = args.get(4).and_then(Value::as_u64)
            .and_then(|v| usize::try_from(v).ok()).ok_or("display")?;
        let switched = index != self.screen;
        if switched && (wayland() || self.paused) {
            return Err("display".into());
        }
        let screen = self.screens.get(index).ok_or("display")?;
        let work = screen.work_area();
        let scale = screen.scale_factor();
        let value = |i: usize| args.get(i).and_then(Value::as_f64).ok_or("frame");
        let length = |value: f64, limit: f64, max: u32| {
            ((value.clamp(64.0, limit) * scale).round() as u32).min(max)
        };
        let size = PhysicalSize::new(
            length(value(2)?, 360.0, work.size.width),
            length(value(3)?, 480.0, work.size.height),
        );
        let x = frame_axis(work.position.x, value(0)? * scale, screen.position().x,
            screen.size().width, size.width);
        let y = frame_axis(work.position.y, value(1)? * scale, screen.position().y,
            screen.size().height, size.height);
        let initial = self.size.is_none();
        if switched {
            // Hold SESSION through revocation and the native move. No request
            // can observe a new capture target with the old monitor's grant.
            self.revoke();
        }
        if !wayland() {
            window.set_position(PhysicalPosition::new(x, y)).map_err(|_| "move")?;
        }
        if switched || self.size != Some(size) {
            window.set_size(size).map_err(|_| "resize")?;
        }
        if switched {
            self.screen = index;
            self.revision += 1;
        }
        if initial {
            window.show().map_err(|_| "window")?;
        }
        self.size = Some(size);
        Ok(switched)
    }

    fn configure(&mut self, app: &AppHandle, options: &Value) -> Result<(), String> {
        let mut updated = self.settings.clone();
        match options["key"].as_str() {
            Some("perch") => updated.perch = options["value"].as_bool().ok_or("option")?,
            Some("ai") => updated.ai = options["value"].as_bool().ok_or("option")?,
            Some("andar") => updated.andar = options["value"].as_bool().ok_or("option")?,
            Some("gravity") => updated.gravity = options["value"].as_bool().ok_or("option")?,
            Some("mirror") => updated.mirror = options["value"].as_bool().ok_or("option")?,
            Some("rabiscar") => updated.rabiscar = options["value"].as_bool().ok_or("option")?,
            Some("ritmo") => {
                updated.ritmo =
                    serde_json::from_value(options["value"].clone()).map_err(|_| "option")?;
            }
            Some("size") => {
                updated.size = options["value"].as_u64().ok_or("option")?.clamp(80, 148) as u16;
            }
            _ => return Err("option".into()),
        }
        let path = settings_file(app);
        fs::create_dir_all(&app.state::<crate::App>().dir).map_err(|_| "save")?;
        fs::write(path, serde_json::to_vec(&updated).map_err(|_| "save")?).map_err(|_| "save")?;
        if (self.settings.ai && !updated.ai) || (!matches!(self.settings.ritmo, Frequency::Quieta) && matches!(updated.ritmo, Frequency::Quieta)) {
            self.permit.send_modify(|v| *v = v.wrapping_add(1));
        }
        if !updated.perch {
            self.stop_motion();
            self.nudge = false;
        }
        self.settings = updated;
        Ok(())
    }
}

/// Called by the application's label-checked dispatcher. The companion cannot
/// relay arbitrary methods, choose a project or override model/tool options.
pub async fn call(app: &AppHandle, method: &str, args: &[Value]) -> Result<Value, String> {
    let mut session = SESSION.lock().await;
    let pet = session.get_or_insert_with(|| Session::new(app));
    let window = app.get_webview_window(LABEL);
    let first = args.first().unwrap_or(&Value::Null);
    let data = args.get(1).unwrap_or(&Value::Null);
    let from_main = method == "acionar_alive";
    if !from_main && window.is_none() {
        return Err("closed".into());
    }
    if method == "pet_think" {
        let kind = first["kind"].as_str().ok_or("failed")?;
        let text = first["text"].as_str().unwrap_or("");
        drop(session);
        return reflect(app, kind, text, true).await;
    }
    if method == "pet_stop_nudge" {
        pet.stop_motion();
        return Ok(Value::Null);
    }
    if matches!(method, "pet_nudge" | "pet_surfaces") {
        if pet.paused || !pet.settings.perch || wayland() {
            return Ok(json!([]));
        }
        let m = pet.screens.get(pet.screen).cloned().ok_or("display")?;
        if method == "pet_surfaces" {
            if first.as_u64() != Some(pet.screen as u64) || data.as_u64() != Some(pet.topology) {
                return Err("display".into());
            }
            let size = pet.settings.size;
            drop(session);
            return tauri::async_runtime::spawn_blocking(move || {
                crate::windows_desktop::surfaces(&m,size)
            })
            .await
            .map_err(|_| "display".into());
        }
        if !pet.nudge || args.get(2).and_then(Value::as_u64) != Some(pet.revision) || pet.last_push.is_some_and(|t| t.elapsed().as_secs() < 8) {
            return Ok(json!(0));
        }
        let id = first.as_str().ok_or("option")?.to_owned();
        let dx = args
            .get(1)
            .and_then(Value::as_f64)
            .ok_or("option")?
            .clamp(-140., 140.);
        pet.last_push = Some(std::time::Instant::now());
        let cancel = pet.motion.subscribe();
        let size = pet.settings.size;
        drop(session);
        return tauri::async_runtime::spawn_blocking(move || {
            json!(crate::windows_desktop::nudge(&m, &id, dx, size, cancel))
        })
        .await
        .map_err(|_| "display".into());
    }
    let action = match method {
        "acionar_alive" => first.as_str().unwrap_or("estado"),
        "pet_ready" => {
            if pet.screens.is_empty() {
                pet.display(window.as_ref().ok_or("closed")?, false)?;
            }
            return Ok(pet.snapshot(true));
        }
        "pet_screen" => {
            let previous = pet.topology;
            pet.display(window.as_ref().ok_or("closed")?, false)?;
            let snapshot = pet.snapshot(true);
            if previous != pet.topology {
                app.state::<crate::App>().push("alive", snapshot.clone());
            }
            return Ok(snapshot);
        }
        "pet_frame" => {
            if pet.frame(window.as_ref().ok_or("closed")?, args)? {
                let snapshot = pet.snapshot(true);
                app.state::<crate::App>().push("alive", snapshot.clone());
                return Ok(snapshot);
            }
            return Ok(Value::Null);
        }
        "pet_drag" if wayland() => {
            window
                .as_ref()
                .ok_or("closed")?
                .start_dragging()
                .map_err(|_| "drag")?;
            return Ok(Value::Null);
        }
        "pet_send" => "responder",
        "pet_pause" => "pausa",
        "pet_close" => "sair",
        _ => return Err("method".into()),
    };
    let mut changed_language = false;
    if from_main {
        if let Some(lang @ ("en" | "es" | "ja" | "pt-BR")) = data["lang"].as_str() {
            changed_language = lang != pet.lang;
            pet.lang = lang.into();
        }
    }
    let mut active = window.is_some();
    match action {
        "estado" if !changed_language => return Ok(pet.snapshot(active)),
        "estado" => {}
        "ligar" => {
            pet.open(app)?;
            active = true;
        }
        "sair" => {
            if let Some(w) = window {
                w.destroy().map_err(|_| "window")?;
            }
            pet.suspend();
            pet.art = None;
            active = false;
            pet.paused = false;
        }
        "pausa" if active => {
            pet.paused = !pet.paused;
            if pet.paused {
                pet.suspend();
            }
        }
        "vision" | "nudge" if from_main && cfg!(windows) && active && !pet.paused => {
            let enable = data["enabled"].as_bool().ok_or("option")?;
            if action == "vision" {
                pet.vision = enable;
                if !enable {
                    pet.permit.send_modify(|v| *v = v.wrapping_add(1));
                }
            } else {
                pet.stop_motion();
                pet.nudge = enable && pet.settings.perch;
            }
        }
        "visual" if from_main && active => {
            let text = data["texto"].as_str().ok_or("message")?.trim();
            let Some(kind) = crate::imagination::intent(text, pet.previous(app).is_some()) else {
                return Ok(json!(false));
            };
            drop(session);
            return reflect(app, kind, text, false).await.map(|_| json!(true));
        }
        "ajustar" => pet.configure(app, data)?,
        "monitor" if !wayland() => pet.display(window.as_ref().ok_or("closed")?, true)?,
        "push" if from_main && cfg!(windows) && active && !pet.paused
            && pet.settings.perch && pet.nudge => {}
        "push" => return Err("permission".into()),
        "visitar" | "demonstrar" | "puxar" | "rabiscar" if active => {}
        "responder" => {
            let value = if from_main { &data["texto"] } else { first };
            let text = value.as_str().ok_or("message")?.trim();
            if text.is_empty() || text.chars().count() > 1800 {
                return Err("message".into());
            }
            if active {
                if let Some(kind) = crate::imagination::intent(text, pet.previous(app).is_some()) {
                    drop(session);
                    return reflect(app, kind, text, false).await.map(|_| json!(true));
                }
            }
            drop(session);
            return crate::chat::send(app, text, false, json!({"pet":true})).await;
        }
        _ => return Err("action".into()),
    }
    pet.revision += 1;
    let snapshot = pet.snapshot(active);
    if active && action != "ligar" {
        let theme = data["theme"]
            .as_str()
            .filter(|t| t.len() <= 24 && t.bytes().all(|b| b.is_ascii_lowercase()));
        app.emit_to(
            LABEL,
            "pet-control",
            json!({
                "state":snapshot, "action":action, "theme":theme
            }),
        )
        .map_err(|_| "events")?;
    }
    if !from_main {
        app.state::<crate::App>().push("alive", snapshot.clone());
    }
    Ok(snapshot)
}

// Grants expire as soon as the companion closes, pauses or changes display.
// They never enter pet.json. Keep the last picture tied to the active chat.
impl Session {
    fn stop_motion(&self) {
        self.motion.send_modify(|v| *v = v.wrapping_add(1));
    }
    fn suspend(&mut self) {
        self.manual.send_modify(|v| *v = v.wrapping_add(1));
        self.revoke();
    }
    fn revoke(&mut self) {
        self.stop_motion();
        self.vision = false;
        self.nudge = false;
        self.permit.send_modify(|v| *v = v.wrapping_add(1));
    }
    fn previous(&self, app: &AppHandle) -> Option<Value> {
        let state = app.state::<crate::App>();
        let id = state.sessions.lock().ok()?.active.clone();
        self.art
            .as_ref()
            .filter(|(session, _)| !id.is_empty() && session == &id)
            .map(|(_, v)| v.clone())
    }
}
async fn reflect(app: &AppHandle, kind: &str, text: &str, auto: bool) -> Result<Value, String> {
    use std::sync::atomic::Ordering;
    let s = app.state::<crate::App>();
    let model = s.provider();
    let see = matches!(kind, "look" | "sketch");
    if !s.in_chat.load(Ordering::Acquire) || app.get_webview_window(LABEL).is_none() {
        return Err("permission".into());
    }
    if model == "demo" {
        return Err("offline".into());
    }
    if !crate::provider::valid(&model) && (auto || !crate::provider::confirmed(&model)) {
        return Err("model".into());
    }
    if see && crate::provider::metadata(&model)["visao"] != true {
        return Err("model".into());
    }
    if text.chars().count() > 1800 || text.contains("nvapi-") || text.contains("sk-or-v1-") {
        return Err("permission".into());
    }
    let (monitor, previous, mut revoked) = {
        let mut guard = SESSION.lock().await;
        let pet = guard.as_mut().ok_or("permission")?;
        if pet.paused { return Err("paused".into()); }
        if see && !pet.vision {
            return Err("permission".into());
        }
        if auto {
            if !pet.settings.ai
                || matches!(pet.settings.ritmo, Frequency::Quieta)
                || (matches!(kind, "draw" | "sketch") && !pet.settings.rabiscar)
                || !matches!(kind, "talk" | "draw" | "look" | "sketch")
            {
                return Err("permission".into());
            }
            if pet.last_idea.is_some_and(|t| t.elapsed().as_secs() < 55) {
                return Err("busy".into());
            }
            pet.last_idea = Some(std::time::Instant::now());
        }
        let previous = pet.previous(app);
        if kind == "edit" && previous.is_none() {
            return Err("drawing".into());
        }
        // Text-only manual drawings carry no screen or automatic-use grant.
        let token = if see || auto { &pet.permit } else { &pet.manual };
        (pet.screens.get(pet.screen).cloned(), previous, token.subscribe())
    };
    if s.busy.swap(true, Ordering::AcqRel) {
        return Err("busy".into());
    }
    struct Guard<'a>(&'a crate::App);
    impl Drop for Guard<'_> {
        fn drop(&mut self) {
            self.0.busy.store(false, Ordering::Release)
        }
    }
    let _guard = Guard(&s);
    let mut stop = s.stop.subscribe();
    crate::chat::notify(app, "state", json!("busy"));
    let _ = app.emit_to(LABEL, "pet-thinking", see);
    let grant = *revoked.borrow();
    let work = async {
        if !auto {
            s.sessions.lock().unwrap().begin(&s, &model, text)?;
            crate::chat::notify(app, "user", json!(text));
        }
        let photo = if see {
            let screen = monitor.ok_or("vision")?;
            Some(
                tauri::async_runtime::spawn_blocking(move || {
                    crate::windows_desktop::capture(&screen)
                })
                .await
                .map_err(|_| "vision")??,
            )
        } else {
            None
        };
        let idea = crate::imagination::think(app, kind, text, auto, photo, previous).await?;
        let caption = idea["text"].as_str().ok_or("failed")?;
        let mut session = SESSION.lock().await;
        let pet = session.as_mut().ok_or("permission")?;
        let token = if see || auto { &pet.permit } else { &pet.manual };
        if grant != *token.borrow()
            || pet.paused
            || (see && !pet.vision)
            || (auto && !pet.settings.ai)
            || app.get_webview_window(LABEL).is_none()
        {
            return Err("permission".into());
        }
        {
            let mut db = s.sessions.lock().unwrap();
            if db.active.is_empty() {
                db.new_session(&model, "").map_err(|_| "failed")?;
            }
            db.answer(caption)?;
            if idea["lines"].is_array() {
                pet.art = Some((db.active.clone(), idea.clone()));
            }
            if auto {
                s.push("sessoes", db.list().map_err(|_| "failed")?);
            }
        }
        drop(session);
        s.push("reply", json!(caption));
        Ok::<_, String>(idea)
    };
    let result = tokio::select! {
        biased;
        _=revoked.changed()=>Err(if see {"permission"} else {"cancelled"}.into()),
        _=stop.changed()=>Err("cancelled".into()),
        value=work=>value,
    };
    let _ = app.emit_to(LABEL, "pet-thinking", false);
    crate::chat::notify(app, "state", json!("ready"));
    if let Err(code) = &result {
        if code.starts_with("http:") {
            s.push("diag", json!({"nivel":"erro","etapa":if model.starts_with("or") {"OpenRouter"}else{"NVIDIA"},
                "mensagem":if code=="http:503:screening" {crate::provider::screening_notice(&s.language()).to_owned()}else{format!("Osage Desktop · HTTP {}", &code[5..])}}));
        }
    }
    if let Ok(idea) = &result {
        let _ = app.emit_to(LABEL, "pet-idea", idea);
    }
    result
}
