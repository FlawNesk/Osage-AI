use super::*;
use discord_rich_presence::{
    activity::{Activity, Assets, Timestamps},
    DiscordIpc, DiscordIpcClient,
};
use std::{
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
const APP_ID: &str = "1545320950961152000";
const ICON: &str =
    "https://cdn.discordapp.com/app-icons/1545320950961152000/8e683168740905b8a1b72425f9caf303.png";
const TEXT: [[&str; 4]; 5] = [
    [
        "🌧️ Running Osage AI ☔",
        "🌧️ Usando Osage AI ☔",
        "🌧️ Osage AI を起動中 ☔",
        "🌧️ Rodando Osage AI ☔",
    ],
    [
        "Silly little creature · AI assistant by Flaw",
        "Criaturita divertida · IA de Flaw",
        "おちゃめな相棒 · Flaw の AI アシスタント",
        "criatura estúpida (IA ASSISTANT BY FLAW)",
    ],
    [
        "Chatting with Osage",
        "Charlando con Osage",
        "Osage とおしゃべり中",
        "Conversando com a Osage",
    ],
    [
        "Listening with Osage",
        "Escuchando música con Osage",
        "Osage と音楽を聴いています",
        "Ouvindo música com a Osage",
    ],
    [
        "Osage is exploring the desktop",
        "Osage explora el escritorio",
        "Osage がデスクトップをお散歩中",
        "Osage passeando pela área de trabalho",
    ],
];
pub fn start(app: AppHandle) {
    thread::spawn(move || {
        let state = app.state::<App>();
        let origin = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs() as i64
            - 670 * 3600;
        loop {
            let enabled = || state.prefs.lock().unwrap()["discord_rpc"] == true;
            while !enabled() {
                *state.discord.lock().unwrap() = "off".into();
                thread::sleep(Duration::from_secs(1))
            }
            let mut client = DiscordIpcClient::new(APP_ID);
            *state.discord.lock().unwrap() = "connecting".into();
            if client.connect().is_ok() {
                let mut prev = None;
                let mut tick = 0;
                while enabled() {
                    let lang = match state.language().as_str() {
                        "es" => 1,
                        "ja" => 2,
                        "pt-BR" => 3,
                        _ => 0,
                    };
                    let mode = if music::active() {
                        3
                    } else if app.get_webview_window("pet").is_some()
                        && !state.busy.load(Ordering::Relaxed)
                    {
                        4
                    } else if state.in_chat.load(Ordering::Relaxed) {
                        2
                    } else {
                        1
                    };
                    if tick >= 30 || (prev != Some((lang, mode)) && (tick >= 5 || prev.is_none())) {
                        let act = Activity::new()
                            .details(TEXT[0][lang])
                            .state(TEXT[mode][lang])
                            .timestamps(Timestamps::new().start(origin))
                            .assets(Assets::new().large_image(ICON).large_text("☕ Osage AI ☕"));
                        if client.set_activity(act).is_err() {
                            break;
                        }
                        *state.discord.lock().unwrap() = "connected".into();
                        prev = Some((lang, mode));
                        tick = 0;
                    }
                    thread::sleep(Duration::from_secs(1));
                    tick += 1;
                }
                let _ = client.clear_activity();
                let _ = client.close();
            }
            *state.discord.lock().unwrap() = "waiting".into();
            for _ in 0..8 {
                if !enabled() {
                    break;
                }
                thread::sleep(Duration::from_secs(1));
            }
        }
    });
}
