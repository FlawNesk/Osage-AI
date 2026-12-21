#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod chat;
mod imagination;
mod library;
mod mail;
mod music;
mod pet;
mod presence;
mod project;
mod provider;
mod sessions;
mod vault;
mod windows_desktop;

use serde_json::{json, Value as V};
use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
};
use tauri::{AppHandle, Emitter, Manager};
type Reply = Result<V, String>;
const REPO: &str = "https://github.com/FlawNesk/Osage-AI";
const VER: &str = env!("CARGO_PKG_VERSION");

#[cfg(target_os = "linux")]
static UI_READY: AtomicBool = AtomicBool::new(false);

pub struct App {
    pub dir: PathBuf,
    pub http: reqwest::Client,
    prefs: Mutex<V>,
    events: Mutex<Vec<V>>,
    sessions: Mutex<sessions::Store>,
    selected: Mutex<String>,
    busy: AtomicBool,
    in_chat: AtomicBool,
    stop: tokio::sync::watch::Sender<u64>,
    discord: Mutex<String>,
}
impl App {
    pub fn push(&self, kind: &str, text: V) {
        let mut q = self.events.lock().unwrap();
        if kind == "delta" && q.last().is_some_and(|e| e["kind"] == "delta") {
            let last = q.last_mut().unwrap();
            if let (V::String(dest), Some(t)) = (&mut last["text"], text.as_str()) {
                dest.push_str(t);
                return;
            }
        }
        q.push(json!({"kind":kind,"text":text}))
    }
    pub fn provider(&self) -> String {
        self.selected.lock().unwrap().clone()
    }
    pub fn select(&self, id: &str) -> Result<(), String> {
        if self.busy.load(Ordering::Acquire) {
            return Err("Finish this reply first.".into());
        }
        if !provider::valid(id) && !id.starts_with("orp:") && id != "demo" {
            return Err("Unknown model".into());
        }
        let mut selected = self.selected.lock().unwrap();
        if provider::valid(id) && id != "demo" {
            library::write(&self.dir.join("model"), id.as_bytes())?;
        }
        if *selected != id && self.in_chat.load(Ordering::Relaxed) {
            self.sessions.lock().unwrap().reset(id)?;
            self.push("provedor", json!(id));
            self.push("uso", V::Null);
            self.push("memoria", json!(0));
            self.push("state", json!("ready"));
        }
        *selected = id.to_string();
        Ok(())
    }
    fn language(&self) -> String {
        self.prefs.lock().unwrap()["idioma"]
            .as_str()
            .unwrap_or("en")
            .to_owned()
    }
}
fn text(args: &[V], i: usize) -> &str {
    args.get(i).and_then(V::as_str).unwrap_or_default()
}
fn yes(args: &[V], i: usize) -> bool {
    args.get(i).and_then(V::as_bool) == Some(true)
}
fn web_link(url: String) -> Reply {
    open::that_detached(url).map_err(|_| "Could not start the browser")?;
    Ok(json!(true))
}
async fn update(s: &App) -> Reply {
    let info = s
        .http
        .get("https://api.github.com/repos/FlawNesk/Osage-AI/releases/latest")
        .timeout(std::time::Duration::from_secs(10))
        .send()
        .await
        .map_err(|_| "Offline")?;
    if info.status().as_u16() == 404 {
        return Ok(json!({"versao":"","direto":false}));
    }
    let data = info
        .error_for_status()
        .map_err(|_| "GitHub unavailable")?
        .json::<V>()
        .await
        .map_err(|_| "Invalid release")?;
    let tag = data["tag_name"]
        .as_str()
        .unwrap_or_default()
        .trim_start_matches('v');
    let parts = |v: &str| {
        v.split('.')
            .map(str::parse::<u32>)
            .collect::<Result<Vec<_>, _>>()
    };
    let candidate = parts(tag).map_err(|_| "Not a stable release")?;
    Ok(
        json!({"versao":if candidate.len()==3 && candidate>parts(VER).unwrap(){tag}else{""},"direto":false}),
    )
}
#[tauri::command]
async fn call(window: tauri::WebviewWindow, app: AppHandle, method: String, args: Vec<V>) -> Reply {
    let m = method.as_str();
    let a = &args[..];
    if window.label() != "main"
        && !((window.label() == "pet" || window.label().starts_with("pet-"))
            && m.starts_with("pet_"))
    {
        return Err("Window access denied".into());
    }
    let s = app.state::<App>();
    match m {
        #[cfg(target_os = "linux")]
        "interface_pronta" => {
            UI_READY.store(true, Ordering::Release);
            Ok(V::Null)
        }
        "carregar" => Ok(json!({"config":{"provedor":s.provider()}})),
        "minimizar" | "fechar" | "fixar" => {
            match m {
                "minimizar" => window.minimize(),
                "fechar" => window.close(),
                _ => window.set_always_on_top(yes(a, 0)),
            }
            .map_err(|_| "Window unavailable")?;
            Ok(json!(yes(a, 0)))
        }
        "iniciar" => {
            let id = a
                .first()
                .and_then(|v| v["provedor"].as_str())
                .ok_or("Select a model")?;
            if !provider::valid(id) && id != "demo" {
                return Err("Invalid model".into());
            }
            provider::reset_confirmation();
            s.select(id)?;
            {
                let mut db = s.sessions.lock().unwrap();
                db.active.clear();
                db.total = 0;
            }
            s.events.lock().unwrap().clear();
            s.in_chat.store(true, Ordering::Release);
            Ok(V::Null)
        }
        "voltar_launcher" => {
            if s.busy.load(Ordering::Acquire) {
                return Err("Stop generation first".into());
            }
            project::set_folder("");
            provider::reset_confirmation();
            s.in_chat.store(false, Ordering::Release);
            *s.selected.lock().unwrap() = saved_model(&s.dir);
            for (name, w) in app.webview_windows() {
                if name == "pet" || name.starts_with("pet-") {
                    let _ = w.close();
                }
            }
            Ok(V::Null)
        }
        "eventos" => Ok(V::Array(std::mem::take(&mut *s.events.lock().unwrap()))),
        "conectar" => {
            s.in_chat.store(true, Ordering::Release);
            s.push("provedor", json!(s.provider()));
            s.push(
                "state",
                json!(if s.busy.load(Ordering::Relaxed) {
                    "busy"
                } else {
                    "ready"
                }),
            );
            Ok(V::Null)
        }
        "parar" => {
            s.stop.send_modify(|v| *v = v.wrapping_add(1));
            project::cancel();
            Ok(json!(true))
        }
        "enviar" => {
            chat::send(
                &app,
                text(a, 0),
                yes(a, 1),
                a.get(2).cloned().unwrap_or(json!({})),
            )
            .await
        }
        "listar_sessoes" | "apagar_sessao" | "trocar_sessao" | "novo_contexto"
        | "import_legacy" => sessions::call(&app, m, a).await,
        "estado_discord" => Ok(json!(*s.discord.lock().unwrap())),
        "versao_app" => Ok(json!({"versao":VER,"ativo":true,"msi":true,"privado":false})),
        "verificar_lancamento" => update(&s).await,
        "abrir_releases" => web_link(format!("{REPO}/releases/latest")),
        "orquestra_estado" | "orquestra_definir" => music::call(&app, m, a).await,
        "acionar_alive" => pet::call(&app, m, a).await,
        "pet_palette" => Ok(s.prefs.lock().unwrap()["tema"].clone()),
        _ if m.starts_with("pet_") => pet::call(&app, m, a).await,
        _ if m.starts_with("correio_") => mail::call(&app, m, a).await,
        "abrir_chave_nvidia"
        | "situacao_chaves"
        | "testar_nvidia"
        | "conectar_openrouter"
        | "catalogo_gratuito"
        | "catalogo_pago"
        | "listar_gratuitos"
        | "usar_nvidia"
        | "usar_adicional"
        | "usar_gratuito"
        | "selecionar_modelo"
        | "metadados_provedor" => provider::call(&app, m, a).await,
        "projeto" => project::call(&app, m, &[provider::metadata(&s.provider())]).await,
        "remover_anexo" | "anexar" | "colar_imagem" | "escolher_pasta" | "configurar_mcp" | "conectar_navegador"
        | "decidir" | "salvar_codigo" | "biblioteca" | "alterar_skill" | "importar_skill"
        | "pesquisar" | "abrir_fonte" => project::call(&app, m, a).await,
        _ => library::call(&app, m, a).await,
    }
}
// A fixed, isolated profile for reproducing first-run issues without touching existing chats.
fn test_profile() -> bool {
    static ENABLED: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ENABLED.get_or_init(|| std::env::args_os().any(|s| s == "--test-profile"))
}

fn saved_model(dir: &std::path::Path) -> String {
    std::fs::read_to_string(dir.join("model"))
        .ok()
        .filter(|s| s != "demo" && provider::valid(s))
        .unwrap_or_else(|| "super".into())
}

#[cfg(target_os = "linux")]
fn safe_mode() -> bool {
    std::env::args_os().any(|s| s == "--safe-mode")
}

#[cfg(not(target_os = "linux"))]
fn safe_mode() -> bool {
    false
}

#[cfg(target_os = "linux")]
fn prepare_linux() {
    // Set process-local rendering flags before constructing GTK or worker threads.
    // Respect explicit settings on the normal path.
    let safe = safe_mode();
    let nvidia_wayland = std::env::var_os("WAYLAND_DISPLAY").is_some()
        && std::path::Path::new("/proc/driver/nvidia/version").exists();
    if safe || (nvidia_wayland && std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none()) {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    if safe {
        std::env::set_var("LIBGL_ALWAYS_SOFTWARE", "1");
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    prepare_linux();
    tauri::Builder::default()
        .setup(|app| {
            let mut dir = app.path().app_local_data_dir()?;
            if test_profile() {
                dir = dir.join("test-profile");
            }
            std::fs::create_dir_all(&dir)?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700))?;
            }
            let prefs = library::load(&dir);
            // Load prior picker grants before a restored session asks for its workspace.
            let _ = project::init(&dir);
            let sessions = sessions::Store::open(&dir.join("sessions.sqlite3"))?;
            let selected = saved_model(&dir);
            let http = reqwest::Client::builder()
                .user_agent(concat!("OsageAI/", env!("CARGO_PKG_VERSION")))
                .connect_timeout(std::time::Duration::from_secs(12))
                .timeout(std::time::Duration::from_secs(180))
                .redirect(reqwest::redirect::Policy::none())
                .build()?;
            app.manage(App {
                dir,
                http,
                prefs: Mutex::new(prefs),
                events: Mutex::default(),
                sessions: Mutex::new(sessions),
                selected: Mutex::new(selected),
                busy: AtomicBool::new(false),
                in_chat: AtomicBool::new(false),
                stop: tokio::sync::watch::channel(0).0,
                discord: Mutex::new("off".to_owned()),
            });
            // The native loader can fail before setup. This covers a WebKit
            // process which starts but never paints the first interface.
            #[cfg(target_os = "linux")]
            if let Some(main) = app.get_webview_window("main") {
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(std::time::Duration::from_secs(20)).await;
                    if !UI_READY.load(Ordering::Acquire) {
                        let _ = main.set_title("Osage AI — Check WebKitGTK and EGL");
                        let _ = rfd::AsyncMessageDialog::new()
                            .set_title("Osage AI")
                            .set_description("The interface has not started. Check WebKitGTK and EGL (libegl1 on Ubuntu). Launch from a terminal to see any errors.")
                            .set_level(rfd::MessageLevel::Warning)
                            .show()
                            .await;
                    }
                });
            }
            presence::start(app.handle().clone());
            Ok(())
        })
        .on_window_event(|win, event| {
            if win.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                win.app_handle().exit(0);
            }
        })
        .invoke_handler(tauri::generate_handler![call])
        .run(tauri::generate_context!())
        .expect("Osage AI startup failed")
}
