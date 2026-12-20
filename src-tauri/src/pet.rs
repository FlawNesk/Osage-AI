//! The companion owns exactly one local webview. All coordinates are relative
//! to the selected display's work area, in logical pixels.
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
            perch: true,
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
    permit: tokio::sync::watch::Sender<u64>,
    art: Option<(String, Value)>,
    last_idea: Option<std::time::Instant>,
    last_push: Option<std::time::Instant>,
    revision: u64,
    monitor: Option<Monitor>,
    multiple: bool,
    size: Option<PhysicalSize<u32>>,
    listening: bool,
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
            permit: tokio::sync::watch::channel(0).0,
            art: None,
            last_idea: None,
            last_push: None,
            revision: 0,
            monitor: None,
            multiple: false,
            size: None,
            listening: false,
        }
    }

    fn snapshot(&self, active: bool) -> Value {
        let area = self.monitor.as_ref().map(|screen| {
            let size = screen
                .work_area()
                .size
                .to_logical::<f64>(screen.scale_factor());
            json!({"width":size.width.floor(), "height":size.height.floor()})
        });
        json!({
            "ativo":active, "pausa":active && self.paused, "versao":self.revision,
            "config":self.settings, "lang":self.lang, "area":area,
            "multiple":self.multiple, "stage":wayland(),
            "windows":cfg!(windows), "vision":self.vision && active, "nudge":self.nudge && active
        })
    }

    fn display(&mut self, window: &WebviewWindow, next: bool) -> Result<(), String> {
        let screens = window.available_monitors().map_err(|_| "display")?;
        self.multiple = screens.len() > 1;
        let selected = self
            .monitor
            .as_ref()
            .and_then(|old| screens.iter().position(|s| s.position() == old.position()));
        let monitor = selected
            .and_then(|i| {
                screens
                    .get((i + usize::from(next)) % screens.len())
                    .cloned()
            })
            .or_else(|| window.current_monitor().ok().flatten())
            .or_else(|| window.primary_monitor().ok().flatten())
            .or_else(|| screens.first().cloned())
            .ok_or("display")?;
        if self
            .monitor
            .as_ref()
            .map(|s| (s.position(), s.scale_factor()))
            != Some((monitor.position(), monitor.scale_factor()))
        {
            self.size = None;
            self.revoke();
        }
        self.monitor = Some(monitor);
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
        self.monitor = None;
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
                            pet.revoke();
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
    fn frame(&mut self, window: &WebviewWindow, args: &[Value]) -> Result<Value, String> {
        let screen = self.monitor.as_ref().ok_or("display")?;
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
        let initial = self.size.is_none();
        if self.size != Some(size) {
            window.set_size(size).map_err(|_| "resize")?;
        }
        if !wayland() {
            let offset = |n: f64, max: u32| (n * scale).round().clamp(0.0, max as f64) as i32;
            let x = offset(value(0)?, work.size.width - size.width);
            let y = offset(value(1)?, work.size.height - size.height);
            window
                .set_position(PhysicalPosition::new(
                    work.position.x.saturating_add(x),
                    work.position.y.saturating_add(y),
                ))
                .map_err(|_| "move")?;
        }
        if initial {
            window.show().map_err(|_| "window")?;
        }
        self.size = Some(size);
        Ok(Value::Null)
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
        if !updated.ai || matches!(updated.ritmo, Frequency::Quieta) {
            self.permit.send_modify(|v| *v = v.wrapping_add(1));
        }
        if !updated.perch {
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
    if matches!(method, "pet_nudge" | "pet_surfaces") {
        if pet.paused || !pet.settings.perch || wayland() {
            return Ok(json!([]));
        }
        let m = pet.monitor.clone().ok_or("display")?;
        if method == "pet_surfaces" {
            drop(session);
            return tauri::async_runtime::spawn_blocking(move || {
                crate::windows_desktop::surfaces(&m)
            })
            .await
            .map_err(|_| "display".into());
        }
        if !pet.nudge || pet.last_push.is_some_and(|t| t.elapsed().as_secs() < 8) {
            return Ok(json!(0));
        }
        let id = first.as_str().ok_or("option")?.to_owned();
        let dx = args
            .get(1)
            .and_then(Value::as_f64)
            .ok_or("option")?
            .clamp(-140., 140.);
        pet.last_push = Some(std::time::Instant::now());
        return tauri::async_runtime::spawn_blocking(move || {
            json!(crate::windows_desktop::nudge(&m, &id, dx))
        })
        .await
        .map_err(|_| "display".into());
    }
    let action = match method {
        "acionar_alive" => first.as_str().unwrap_or("estado"),
        "pet_ready" => {
            if pet.monitor.is_none() {
                pet.display(window.as_ref().ok_or("closed")?, false)?;
            }
            return Ok(pet.snapshot(true));
        }
        "pet_screen" => {
            pet.display(window.as_ref().ok_or("closed")?, false)?;
            return Ok(pet.snapshot(true));
        }
        "pet_frame" => return pet.frame(window.as_ref().ok_or("closed")?, args),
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
            pet.revoke();
            pet.art = None;
            active = false;
            pet.paused = false;
        }
        "pausa" if active => {
            pet.paused = !pet.paused;
            if pet.paused {
                pet.revoke();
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
    fn revoke(&mut self) {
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
    if !crate::provider::valid(&model) {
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
        if pet.paused || (see && !pet.vision) {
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
        (pet.monitor.clone(), previous, pet.permit.subscribe())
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
        if pet.paused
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
        _=revoked.changed()=>Err("permission".into()),
        _=stop.changed()=>Err("cancelled".into()),
        value=work=>value,
    };
    let _ = app.emit_to(LABEL, "pet-thinking", false);
    crate::chat::notify(app, "state", json!("ready"));
    if let Ok(idea) = &result {
        let _ = app.emit_to(LABEL, "pet-idea", idea);
    }
    result
}
