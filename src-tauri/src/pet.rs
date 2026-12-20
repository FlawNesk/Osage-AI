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
            gravity: true,
            mirror: false,
            rabiscar: true,
            ritmo: Frequency::Quieta,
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
            "multiple":self.multiple, "stage":wayland()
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
            active = false;
            pet.paused = false;
        }
        "pausa" if active => pet.paused = !pet.paused,
        "ajustar" => pet.configure(app, data)?,
        "monitor" if !wayland() => pet.display(window.as_ref().ok_or("closed")?, true)?,
        "visitar" | "demonstrar" | "puxar" | "rabiscar" if active => {}
        "responder" => {
            let value = if from_main { &data["texto"] } else { first };
            let text = value.as_str().ok_or("message")?.trim();
            if text.is_empty() || text.chars().count() > 1800 {
                return Err("message".into());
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
