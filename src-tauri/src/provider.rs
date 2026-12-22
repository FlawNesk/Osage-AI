//! Provider bridge for the launcher, model gallery and chat. Only endpoint()
//! returns credentials, and it is an internal Rust API, never a webview method.
use crate::vault;
use reqwest::{Client, RequestBuilder};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tauri::Manager;

const NVIDIA_URL: &str = "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_PORTAL: &str = "https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b";
const ROUTER_URL: &str = "https://openrouter.ai/api/v1/chat/completions";
const MODELS_URL: &str = "https://openrouter.ai/api/v1/models";
const KEY_URL: &str = "https://openrouter.ai/api/v1/key";
const SUPER: &str = "nvidia/nemotron-3.5-super-vl-120b-a12b";
const OMNI: &str = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning";
const ULTRA: &str = "nvidia/nemotron-3-ultra-550b-a55b";
const OR_SUPER: &str = "nvidia/nemotron-3.5-super-vl:free";
const OR_ULTRA: &str = "nvidia/nemotron-3-ultra-550b-a55b:free";
const AUTO: &str = "openrouter/free";

// These are also translation keys and, in two JS callers, control-flow values.
const SELECTED: &str = "Modelo selecionado para esta conversa.";
const INVALID_MODEL: &str = "Não foi possível selecionar o modelo. Confira a conexão.";
const CONFIRM_PAID: &str = "Confirme o modelo pago na galeria antes de enviar.";
const REFRESH_PAID: &str = "Atualize o catálogo antes de escolher um modelo pago.";
const INVALID_KEY: &str = "Confira a chave colada.";
const NO_NVIDIA: &str = "Cole sua chave NVIDIA.";
const NO_ROUTER: &str = "Cole sua chave OpenRouter para conectar.";
const SAVE_ERROR: &str = "Não foi possível salvar a chave.";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Route<'a> {
    Nvidia(&'a str),
    Free(&'a str),
    Paid(&'a str),
}

fn slug(s: &str) -> bool {
    let alnum = |b: u8| b.is_ascii_lowercase() || b.is_ascii_digit();
    s.bytes().next().is_some_and(alnum)
        && s.bytes()
            .all(|b| alnum(b) || matches!(b, b'.' | b'_' | b'-'))
}

// Do not display or persist upstream bodies. Recognize just this specific
// service outage, which also affects tiny, otherwise valid images.
fn screening_error(body: &[u8]) -> bool {
    let Ok(v) = serde_json::from_slice::<Value>(body) else { return false };
    v["error"]["message"].as_str().is_some_and(|msg| {
        msg.to_ascii_lowercase().contains("content safety screening is temporarily unavailable")
    })
}

pub async fn screening_unavailable(mut response: reqwest::Response) -> bool {
    if response.status().as_u16() != 503 { return false; }
    let mut body = Vec::new();
    while let Ok(Some(chunk)) = response.chunk().await {
        if body.len() + chunk.len() > 2048 { return false; }
        body.extend_from_slice(&chunk);
    }
    screening_error(&body)
}

pub fn screening_notice(locale: &str) -> &'static str {
    match locale {
        "pt-BR" => "A verificação de segurança do provedor está indisponível. Tente mais tarde. (HTTP 503)",
        "es" => "La comprobación de seguridad del proveedor no está disponible. Inténtalo más tarde. (HTTP 503)",
        "ja" => "プロバイダーの安全性チェックを利用できません。後でもう一度お試しください。 (HTTP 503)",
        _ => "Provider safety screening is unavailable. Try again later. (HTTP 503)",
    }
}

fn model_path(s: &str) -> bool {
    s.split_once('/')
        .is_some_and(|(org, name)| slug(org) && slug(name))
}

fn route(id: &str) -> Option<Route<'_>> {
    match id {
        "super" => Some(Route::Nvidia(SUPER)),
        "ultra" => Some(Route::Nvidia(ULTRA)),
        "omni" => Some(Route::Nvidia(OMNI)),
        "or-super" => Some(Route::Free(OR_SUPER)),
        "or-ultra" => Some(Route::Free(OR_ULTRA)),
        "or-free" => Some(Route::Free(AUTO)),
        _ if id.len() > 180 => None,
        _ => {
            if let Some(model) = id.strip_prefix("or:") {
                let path = model.strip_suffix(":free")?;
                model_path(path.strip_prefix('~').unwrap_or(path)).then_some(Route::Free(model))
            } else {
                let model = id.strip_prefix("orp:")?;
                model_path(model).then_some(Route::Paid(model))
            }
        }
    }
}

/// Launcher choices. A restored conversation can contain a paid id, but it
/// must pass through the gallery again before inference.
pub fn valid(id: &str) -> bool {
    id == "demo" || matches!(route(id), Some(Route::Nvidia(_) | Route::Free(_)))
}

struct Consent {
    revision: u64,
    paid: Option<String>,
}

static CONSENT: Mutex<Consent> = Mutex::new(Consent {
    revision: 0,
    paid: None,
});
static SELECT: Mutex<()> = Mutex::new(());

/// Called on session changes, including restoring the same model in a new chat.
pub fn reset_confirmation() {
    let mut state = CONSENT.lock().unwrap_or_else(|e| e.into_inner());
    state.revision = state.revision.wrapping_add(1);
    state.paid = None;
}

pub(crate) fn confirmed(id: &str) -> bool {
    CONSENT.lock().is_ok_and(|s| s.paid.as_deref() == Some(id))
}

/// Blocking native keyring lookup. Keep the returned key out of IPC and logs.
pub fn endpoint(id: &str) -> Result<(String, String, String), String> {
    let (url, model, service, missing) = match route(id).ok_or(INVALID_MODEL)? {
        Route::Nvidia(model) => (NVIDIA_URL, model, "nvidia", NO_NVIDIA),
        Route::Paid(_) if !confirmed(id) => return Err(CONFIRM_PAID.into()),
        Route::Free(model) | Route::Paid(model) => (ROUTER_URL, model, "openrouter", NO_ROUTER),
    };
    let key = vault::get(service).ok_or(missing)?;
    let key = checked_key(service, &key)?;
    Ok((url.into(), model.into(), key.into()))
}

type Models = BTreeMap<String, Value>;

struct Catalog {
    fetched: Instant,
    free: Models,
    paid: Models,
}

static CATALOG: Mutex<Option<Arc<Catalog>>> = Mutex::new(None);
static FETCH: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn cached() -> Option<Arc<Catalog>> {
    CATALOG.lock().ok()?.clone()
}

fn contains(list: &Value, item: &str) -> bool {
    list.as_array().is_some_and(|a| a.iter().any(|x| x == item))
}

fn price(pricing: &Value, field: &str) -> Option<f64> {
    let raw = pricing.get(field)?;
    let n = raw.as_f64().or_else(|| raw.as_str()?.parse().ok())?;
    (0.0..100.0).contains(&n).then_some(n)
}

fn title<'a>(name: &'a str, id: &'a str) -> &'a str {
    let name = name.trim();
    let suffix = name.len().saturating_sub(6);
    let name = if name
        .get(suffix..)
        .is_some_and(|s| s.eq_ignore_ascii_case("(free)"))
    {
        name[..suffix].trim_end()
    } else {
        name
    };
    if name.is_empty() {
        id.strip_suffix(":free").unwrap_or(id)
    } else {
        name
    }
}

// Only pass known, typed fields into the webview. A free route must have
// both the :free suffix and no nonzero advertised usage charges.
fn catalog_item(row: &Value) -> Option<(&str, bool, Value)> {
    let id = row.get("id")?.as_str()?;
    let free = id.ends_with(":free");
    let prefix = if free { "or:" } else { "orp:" };
    route(&format!("{prefix}{id}"))?;
    let arch = &row["architecture"];
    let inputs = arch.get("input_modalities");
    if !contains(&arch["output_modalities"], "text") || inputs.is_some_and(|v| !contains(v, "text"))
    {
        return None;
    }

    let pricing = &row["pricing"];
    let mut rates = [0.0; 4];
    for (i, field) in ["prompt", "completion", "request", "image"]
        .into_iter()
        .enumerate()
    {
        if pricing.get(field).is_some() || (!free && i < 2) {
            rates[i] = price(pricing, field)?;
        }
    }
    if (free && rates.iter().any(|v| *v != 0.0)) || (!free && rates[0] == 0.0 && rates[1] == 0.0) {
        return None;
    }
    let supported = &row["supported_parameters"];
    let mut data = json!({
        "id": id,
        "nome": title(row["name"].as_str().unwrap_or_default(), id),
        "raciocinio": contains(supported, "reasoning"),
        "maximo": row["top_provider"]["max_completion_tokens"].as_u64().unwrap_or(0),
        "contexto": row["context_length"].as_u64().unwrap_or(0),
        "visao": inputs.is_some_and(|v| contains(v, "image")),
        "ferramentas": contains(supported, "tools"),
    });
    if !free {
        let per_million = |rate: f64| (rate * 1e12).round() / 1e6;
        data["pago"] = json!(true);
        data["entrada"] = json!(per_million(rates[0]));
        data["saida"] = json!(per_million(rates[1]));
    }
    Some((id, free, data))
}

impl Catalog {
    fn parse(response: &Value) -> Option<Self> {
        let mut free = Models::new();
        let mut paid = Models::new();
        for row in response.get("data")?.as_array()? {
            if let Some((id, gratis, item)) = catalog_item(row) {
                let map = if gratis { &mut free } else { &mut paid };
                map.insert(id.to_owned(), item);
            }
        }
        Some(Self {
            fetched: Instant::now(),
            free,
            paid,
        })
    }

    fn paid_list(&self) -> Value {
        fn order(item: &Value) -> (bool, bool, &str) {
            let id = item["id"].as_str().unwrap_or_default();
            let featured = ["openai/", "anthropic/", "deepseek/"]
                .iter()
                .any(|p| id.starts_with(*p));
            (
                id != "deepseek/deepseek-v4.1-flash",
                !featured,
                item["nome"].as_str().unwrap_or_default(),
            )
        }
        let mut items: Vec<_> = self.paid.values().collect();
        items.sort_by(|a, b| order(a).cmp(&order(b)));
        json!(items)
    }

    fn details(&self, id: &str) -> Option<&Value> {
        match route(id)? {
            Route::Free(m) => self.free.get(m),
            Route::Paid(m) => self.paid.get(m),
            Route::Nvidia(_) => None,
        }
    }
}

/// Merge these fields into the project's response. "ferramentas" in that
/// response is the list of MCP tool names, while "suporta" is a boolean.
pub fn metadata(id: &str) -> Value {
    let catalog = cached();
    let item = catalog
        .as_ref()
        .and_then(|c| c.details(id))
        .unwrap_or(&Value::Null);
    let model = route(id);
    // The hosted NVIDIA routes differ from similarly named OpenRouter models.
    // Unlisted OpenRouter routes must wait for verified catalog capabilities.
    let vision = matches!(model, Some(Route::Nvidia(SUPER | OMNI) | Route::Free(OR_SUPER | AUTO)));
    let tools = matches!(model, Some(Route::Nvidia(_) | Route::Free(OR_SUPER | OR_ULTRA | AUTO)));
    let context = match model {
        Some(Route::Nvidia(ULTRA)) => 1_000_000,
        Some(Route::Nvidia(SUPER | OMNI)) => 262_000,
        _ => 0,
    };
    json!({
        "visao": item["visao"].as_bool().unwrap_or(vision),
        "contexto": item["contexto"].as_u64().unwrap_or(context),
        "maximo": item["maximo"].as_u64().unwrap_or(0),
        "raciocinio": item["raciocinio"].as_bool().unwrap_or(false),
        "suporta": item["ferramentas"].as_bool().unwrap_or(tools),
        "confirmar_pago": matches!(model, Some(Route::Paid(_))) && !confirmed(id),
    })
}

// RequestBuilder comes from App.http, which disables redirects. Never include
// error bodies, transport errors, or key metadata in the returned messages.
#[derive(Debug, PartialEq, Eq)]
enum Failure {
    Http(u16),
    Network,
    Timeout,
    Invalid,
}

fn transport(error: reqwest::Error) -> Failure {
    if error.is_timeout() {
        Failure::Timeout
    } else {
        Failure::Network
    }
}

async fn request(builder: RequestBuilder, seconds: u64, limit: usize) -> Result<Value, Failure> {
    let mut res = builder
        .header(reqwest::header::ACCEPT, "application/json")
        .timeout(Duration::from_secs(seconds))
        .send()
        .await
        .map_err(transport)?;
    if !res.status().is_success() {
        return Err(Failure::Http(res.status().as_u16()));
    }
    if res.content_length().is_some_and(|n| n > limit as u64) {
        return Err(Failure::Invalid);
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(transport)? {
        if chunk.len() > limit - bytes.len() {
            return Err(Failure::Invalid);
        }
        bytes.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&bytes).map_err(|_| Failure::Invalid)
}

async fn catalog(client: &Client) -> Result<Arc<Catalog>, String> {
    // Concurrent gallery/list requests share a single snapshot. A later
    // explicit refresh can retry immediately, even after an offline error.
    let started = Instant::now();
    let _fetch = FETCH.lock().await;
    if let Some(c) = cached().filter(|c| c.fetched >= started) {
        return Ok(c);
    }
    let body = request(client.get(MODELS_URL), 8, 8 * 1024 * 1024)
        .await
        .map_err(router_error)?;
    let parsed = Arc::new(Catalog::parse(&body).ok_or_else(|| router_error(Failure::Invalid))?);
    *CATALOG.lock().map_err(|_| INVALID_MODEL)? = Some(parsed.clone());
    Ok(parsed)
}

fn clean(raw: &str) -> &str {
    let s = raw.trim().trim_matches(['"', '\'']).trim();
    if s.get(..6).is_some_and(|p| p.eq_ignore_ascii_case("bearer"))
        && s.as_bytes().get(6).is_some_and(u8::is_ascii_whitespace)
    {
        s[6..].trim()
    } else {
        s
    }
}

fn checked_key<'a>(service: &str, raw: &'a str) -> Result<&'a str, &'static str> {
    let key = clean(raw);
    let malformed = !(12..=1280).contains(&key.len()) || !key.bytes().all(|b| b.is_ascii_graphic());
    let starts = |prefix: &str| {
        key.get(..prefix.len())
            .is_some_and(|s| s.eq_ignore_ascii_case(prefix))
    };
    if service == "nvidia" {
        if malformed || starts("sk-") {
            return Err("Confira se copiou a chave completa da NVIDIA.");
        }
    } else if malformed || starts("nvapi-") {
        return Err(INVALID_KEY);
    }
    Ok(key)
}

fn pasted_key<'a>(service: &str, raw: &'a str) -> Result<&'a str, &'static str> {
    let key = checked_key(service, raw)?;
    if vault::environment(service).is_some_and(|env| clean(&env) != key) {
        return Err(match (service, cfg!(windows)) {
            ("nvidia", true) => "NVIDIA_API_KEY já está definida no Windows. Altere a variável para trocar de chave.",
            ("nvidia", false) => "NVIDIA_API_KEY · Confira a chave NVIDIA.",
            (_, true) => "OPENROUTER_API_KEY está definida no Windows. Use Verificar chave atual ou altere a variável para trocar de chave.",
            (_, false) => "OPENROUTER_API_KEY · Confira a chave OpenRouter.",
        });
    }
    Ok(key)
}

fn nvidia_error(error: Failure) -> String {
    const TIMEOUT: &str = "A NVIDIA demorou para responder. Tente novamente em instantes.";
    match error {
        Failure::Timeout => TIMEOUT.into(),
        Failure::Network => {
            "Sem conexão com a NVIDIA. Verifique a internet e tente novamente.".into()
        }
        Failure::Invalid => "A NVIDIA retornou uma resposta vazia. Tente de novo.".into(),
        Failure::Http(status) => {
            let message = match status {
                401 => "Chave NVIDIA inválida ou expirada. Crie uma nova e tente novamente.",
                402 => "Verifique a cota e o saldo da conta NVIDIA.",
                403 => "A conta NVIDIA não tem acesso a este modelo. Verifique o acesso no portal.",
                408 | 504 => TIMEOUT,
                429 => "Limite da NVIDIA atingido. Aguarde antes de tentar novamente.",
                _ => "O modelo da NVIDIA está indisponível. Tente novamente mais tarde.",
            };
            format!("{message} · HTTP {status}")
        }
    }
}

fn router_error(error: Failure) -> String {
    match error {
        Failure::Http(status @ (401 | 403)) => format!("Chave recusada pelo OpenRouter (HTTP {status})."),
        Failure::Http(402) => "OpenRouter HTTP 402. Saldo insuficiente no OpenRouter. Escolha um modelo gratuito.".into(),
        Failure::Http(429) => "OpenRouter HTTP 429. Limite de requisições atingido. Aguarde antes de tentar novamente.".into(),
        Failure::Http(status @ (408 | 504)) => format!("O OpenRouter demorou a responder. Tente verificar de novo. · HTTP {status}"),
        Failure::Http(status) => format!("Verificação indisponível (HTTP {status}). Tente novamente."),
        Failure::Timeout => "O OpenRouter demorou a responder. Tente verificar de novo.".into(),
        Failure::Network => "Falha de rede ao consultar o OpenRouter (HTTP).".into(),
        Failure::Invalid => "Resposta de verificação inválida.".into(),
    }
}

fn nvidia_answer(body: &Value) -> bool {
    body["error"].is_null()
        && body["choices"][0]["message"]["content"]
            .as_str()
            .is_some_and(|s| !s.trim().is_empty())
}

fn router_verified(body: &Value) -> bool {
    body["data"].is_object() && body["error"].is_null()
}

// This is only called by the explicit test button. Saving a key later must
// never trigger a second billable prompt.
async fn test_nvidia(client: &Client, raw: &str) -> Result<(), String> {
    let key = pasted_key("nvidia", raw)?;
    let probe = client.post(NVIDIA_URL).bearer_auth(key).json(&json!({
        "model": SUPER, "stream": false, "max_tokens": 96,
        "chat_template_kwargs": {"enable_thinking": false},
        "messages": [{"role": "user", "content": "Reply with the word ready."}]
    }));
    let body = request(probe, 90, 256 * 1024).await.map_err(nvidia_error)?;
    if !nvidia_answer(&body) {
        return Err(nvidia_error(Failure::Invalid));
    }
    Ok(())
}

async fn blocking<T: Send + 'static>(
    task: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tokio::task::spawn_blocking(task)
        .await
        .map_err(|_| SAVE_ERROR)?
}

static CONNECT: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

async fn connect_router(client: &Client, raw: &str) -> Result<(), String> {
    let _connect = CONNECT.lock().await;
    let replace = !raw.trim().is_empty();
    let token = if replace {
        pasted_key("openrouter", raw)?.to_owned()
    } else {
        let saved =
            blocking(|| vault::get("openrouter").ok_or_else(|| NO_ROUTER.to_owned())).await?;
        checked_key("openrouter", &saved)?.to_owned()
    };
    let check = client.get(KEY_URL).bearer_auth(&token);
    let data = request(check, 8, 128 * 1024).await.map_err(router_error)?;
    if !router_verified(&data) {
        return Err("O OpenRouter retornou uma resposta de verificação inesperada.".into());
    }
    if replace {
        blocking(move || vault::put("openrouter", &token)).await?;
    }
    Ok(())
}

fn paid_choice(id: &str, confirm: bool, list: Option<&Catalog>) -> Result<(), &'static str> {
    if !confirm {
        return Err("Confirme a escolha antes de continuar.");
    }
    let Some(Route::Paid(model)) = route(id) else {
        return Err(INVALID_MODEL);
    };
    if !list.is_some_and(|c| c.paid.contains_key(model)) {
        return Err(REFRESH_PAID);
    }
    Ok(())
}

fn has_key(service: &str) -> bool {
    vault::get(service).is_some_and(|key| checked_key(service, &key).is_ok())
}

fn choose(state: &crate::App, method: &str, args: &[Value]) -> Result<Value, String> {
    let _serial = SELECT.lock().map_err(|_| INVALID_MODEL)?;
    if state.busy.load(std::sync::atomic::Ordering::Acquire) {
        return Err("Pare a resposta atual antes de trocar de modelo.".into());
    }
    let revision = CONSENT.lock().map_err(|_| INVALID_MODEL)?.revision;
    let id = args.first().and_then(Value::as_str).ok_or(INVALID_MODEL)?;
    let success = match method {
        "usar_nvidia" if matches!(route(id), Some(Route::Nvidia(_))) => {
            let raw = optional_key(args.get(1))?;
            if raw.trim().is_empty() {
                if !has_key("nvidia") {
                    return Err(NO_NVIDIA.into());
                }
            } else {
                let key = pasted_key("nvidia", raw)?;
                vault::put("nvidia", key)?;
            }
            json!("")
        }
        "usar_gratuito" if matches!(route(id), Some(Route::Free(_))) => json!(SELECTED),
        "usar_adicional" => {
            let confirm = args.get(1).and_then(Value::as_bool) == Some(true);
            paid_choice(id, confirm, cached().as_deref())?;
            if !state.in_chat.load(std::sync::atomic::Ordering::Acquire) {
                return Err(CONFIRM_PAID.into());
            }
            json!(SELECTED)
        }
        "selecionar_modelo" if valid(id) && id != "demo" => Value::Null,
        _ => return Err(INVALID_MODEL.into()),
    };
    state.select(id)?;
    // Session switching locks the session store before revoking consent.
    // Never hold CONSENT while calling App::select (which takes that lock).
    let mut consent = CONSENT.lock().map_err(|_| INVALID_MODEL)?;
    if revision != consent.revision {
        return Err(INVALID_MODEL.into());
    }
    consent.paid = (method == "usar_adicional").then(|| id.to_owned());
    Ok(success)
}

fn optional_key(value: Option<&Value>) -> Result<&str, &'static str> {
    match value {
        None => Ok(""),
        Some(v) => v.as_str().ok_or(INVALID_KEY),
    }
}

pub async fn call(app: &tauri::AppHandle, method: &str, args: &[Value]) -> Result<Value, String> {
    let state = app.state::<crate::App>();
    let client = &state.http;
    match method {
        "abrir_chave_nvidia" => {
            open::that_detached(NVIDIA_PORTAL).map_err(|_| "build.nvidia.com")?;
            Ok(Value::Null)
        }
        "situacao_chaves" => {
            blocking(|| {
                Ok(json!({
                    "nvidia": has_key("nvidia"),
                    "openrouter": has_key("openrouter"),
                }))
            })
            .await
        }
        "testar_nvidia" => {
            let result = match args.first().and_then(Value::as_str) {
                Some(raw) => test_nvidia(client, raw).await,
                None => Err(INVALID_KEY.into()),
            };
            Ok(json!(result.err().unwrap_or_default()))
        }
        "conectar_openrouter" => {
            let result = match optional_key(args.first()) {
                Ok(raw) => connect_router(client, raw).await,
                Err(e) => Err(e.into()),
            };
            Ok(match result {
                Ok(()) => json!({"ok": true, "mensagem": "Chave verificada pelo OpenRouter."}),
                Err(e) => json!({"ok": false, "mensagem": e}),
            })
        }
        "catalogo_gratuito" | "catalogo_pago" | "listar_gratuitos" => {
            let list = catalog(client).await?;
            Ok(match method {
                "catalogo_pago" => list.paid_list(),
                "listar_gratuitos" => json!(list.free.keys().collect::<Vec<_>>()),
                _ => Value::Array(list.free.values().cloned().collect()),
            })
        }
        "usar_nvidia" | "usar_gratuito" | "usar_adicional" | "selecionar_modelo" => {
            let handle = app.clone();
            let action = method.to_owned();
            let values = args.to_vec();
            let result =
                blocking(move || choose(&handle.state::<crate::App>(), &action, &values)).await;
            match result {
                Err(e) if method != "selecionar_modelo" => Ok(json!(e)),
                other => other,
            }
        }
        "metadados_provedor" => {
            let id = state.provider();
            if matches!(route(&id), Some(Route::Free(m) | Route::Paid(m)) if m != AUTO)
                && !cached().is_some_and(|c| c.details(&id).is_some())
            {
                catalog(client).await?;
            }
            Ok(metadata(&state.provider()))
        }
        _ => Err("Unknown provider method".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn launcher_and_inference_routes() {
        for (id, expected) in [
            ("super", Route::Nvidia(SUPER)),
            ("ultra", Route::Nvidia(ULTRA)),
            ("or-super", Route::Free(OR_SUPER)),
            ("or-ultra", Route::Free(OR_ULTRA)),
            ("or-free", Route::Free(AUTO)),
            ("or:~lab/one-2.3_v:free", Route::Free("~lab/one-2.3_v:free")),
        ] {
            assert!(valid(id));
            assert_eq!(route(id), Some(expected));
        }
        assert_eq!(route("orp:lab/test"), Some(Route::Paid("lab/test")));
        assert!(!valid("orp:lab/test"));
        assert!(valid("demo"));
        assert!(endpoint("demo").is_err());
        assert_eq!(endpoint("orp:lab/test").unwrap_err(), CONFIRM_PAID);
    }

    #[test]
    fn reject_alternate_urls_and_billing_bypasses() {
        for id in [
            "",
            "codex",
            "catalogo",
            "or:lab/model",
            "or:../secret:free",
            "or:-lab/m:free",
            "or:p/A:free",
            "or:a/b/c:free",
            "or:~a/:free",
            "or:~~a/m:free",
            "or:a/雨:free",
            "or:a/b:free\n",
            "or:a/b:free:free",
            "or:https://example.invalid/a:free",
            "orp:~a/b",
            "orp:a/b:free",
            "orp:a/b?x",
            "orp:a/b#fragment",
            "orp:a/%2e%2e",
        ] {
            assert_eq!(route(id), None, "{id}");
        }
        let boundary = format!("or:a/{}:free", "b".repeat(170));
        assert_eq!(boundary.len(), 180);
        assert!(valid(&boundary));
        assert!(!valid(&boundary.replace("a/", "aa/")));
    }

    #[test]
    fn key_input_is_normalized_and_provider_specific() {
        let dummy = "example-only";
        assert_eq!(
            checked_key("nvidia", "  'bEaReR   example-only' "),
            Ok(dummy)
        );
        assert_eq!(checked_key("openrouter", "\"example-only\""), Ok(dummy));
        for raw in [
            "x",
            " ",
            "a b c d e f g h",
            "header\r\nmore-data",
            "example-雨-abc",
        ] {
            assert!(checked_key("nvidia", raw).is_err());
            assert!(checked_key("openrouter", raw).is_err());
        }
        assert!(checked_key("nvidia", "sk-example-only").is_err());
        assert!(checked_key("openrouter", "nvapi-example-only").is_err());
        assert!(checked_key("openrouter", &"x".repeat(1281)).is_err());
        assert!(optional_key(Some(&json!(false))).is_err());
    }

    fn row(id: &str) -> Value {
        json!({
            "id": id, "name": " Example 雨 (FREE) ",
            "architecture": {"input_modalities":["text","image"], "output_modalities":["text"]},
            "supported_parameters":["reasoning","tools"],
            "pricing": {"prompt":"0","completion":0},
            "context_length":200000, "top_provider":{"max_completion_tokens":6000},
            "description":"arbitrary upstream text"
        })
    }

    fn paid(id: &str) -> Value {
        let mut data = row(id);
        data["pricing"] = json!({"prompt":"0.0000012345678","completion":0.000003});
        data
    }

    #[test]
    fn free_catalog_is_sorted_deduplicated_and_sanitized() {
        let a = row("a/x:free");
        let z = row("z/x:free");
        let catalog = Catalog::parse(&json!({"data":[z, a, a, null, 1]})).unwrap();
        assert_eq!(
            catalog.free.keys().cloned().collect::<Vec<_>>(),
            ["a/x:free", "z/x:free"]
        );
        assert_eq!(
            catalog.details("or:a/x:free").unwrap(),
            &json!({
                "id":"a/x:free","nome":"Example 雨","visao":true,"ferramentas":true,
                "raciocinio":true,"maximo":6000,"contexto":200000
            })
        );
        assert!(Catalog::parse(&json!({"data":{}})).is_none());
        assert_eq!(title(" (free)", "a/x:free"), "a/x");
        assert_eq!(title("あいうえお", "a/x"), "あいうえお");
    }

    #[test]
    fn text_support_and_pricing_are_enforced() {
        let mut free = row("lab/a:free");
        for cost in ["prompt", "completion", "request", "image"] {
            free["pricing"][cost] = json!("0.000001");
            assert!(catalog_item(&free).is_none());
            free["pricing"][cost] = json!("0");
        }
        for bad in [
            json!("-1"),
            json!("NaN"),
            json!("inf"),
            json!(100),
            Value::Null,
        ] {
            let mut item = paid("lab/a");
            item["pricing"]["prompt"] = bad;
            assert!(catalog_item(&item).is_none());
        }
        for modality in ["input_modalities", "output_modalities"] {
            let mut item = row("lab/a:free");
            item["architecture"][modality] = json!(["audio"]);
            assert!(catalog_item(&item).is_none());
        }
        assert!(catalog_item(&row("lab/zero-cost")).is_none());
        assert!(catalog_item(&row("lab/x:free:free")).is_none());
    }

    #[test]
    fn paid_requires_explicit_confirmation_and_a_matching_catalog_entry() {
        let catalog = Catalog::parse(&json!({"data":[
            paid("z/last"), paid("openai/example"), paid("deepseek/deepseek-v4.1-flash")
        ]}))
        .unwrap();
        let list = catalog.paid_list();
        assert_eq!(list[0]["id"], "deepseek/deepseek-v4.1-flash");
        assert_eq!(list[1]["id"], "openai/example");
        assert_eq!(list[2]["pago"], true);
        assert_eq!(list[2]["entrada"], 1.234568);
        assert_eq!(list[2]["saida"], 3.0);
        let id = "orp:z/last";
        assert!(paid_choice(id, false, Some(&catalog)).is_err());
        assert_eq!(paid_choice(id, true, None), Err(REFRESH_PAID));
        assert_eq!(
            paid_choice("orp:z/other", true, Some(&catalog)),
            Err(REFRESH_PAID)
        );
        assert!(paid_choice("or-free", true, Some(&catalog)).is_err());
        assert!(paid_choice("codex", true, Some(&catalog)).is_err());
        assert!(paid_choice(id, true, Some(&catalog)).is_ok());
    }

    #[test]
    fn recognize_only_the_screening_outage() {
        assert!(screening_error(br#"{"error":{"message":"content safety screening is temporarily unavailable"}}"#));
        assert!(!screening_error(br#"{"error":{"message":"access denied"}}"#));
        assert!(!screening_error(b"bad gateway"));
    }
    #[test]
    fn metadata_defaults_match_the_chat() {
        for id in ["super", "or-free", "or-super"] {
            let info = metadata(id);
            assert_eq!(info["visao"], true);
            assert_eq!(info["suporta"], true);
            assert_eq!(info["confirmar_pago"], false);
        }
        assert_eq!(metadata("ultra")["visao"], false);
        assert_eq!(metadata("ultra")["suporta"], true);
        assert_eq!(metadata("omni")["visao"], true);
        assert_eq!(metadata("omni")["suporta"], true);
        assert_eq!(metadata("or:unknown/model:free")["suporta"], false);
        assert_eq!(metadata("or:unknown/model:free")["visao"], false);
        assert_eq!(route("omni"), Some(Route::Nvidia(OMNI)));
        assert_eq!(metadata("demo")["suporta"], false);
        assert_eq!(metadata("orp:lab/restored")["confirmar_pago"], true);
    }

    #[test]
    fn test_responses_distinguish_http_timeout_network_and_empty_content() {
        assert!(nvidia_answer(
            &json!({"choices":[{"message":{"content":"ready"}}]})
        ));
        assert!(!nvidia_answer(
            &json!({"choices":[{"message":{"content":" "}}]})
        ));
        assert!(!nvidia_answer(&Value::Null));
        assert!(router_verified(&json!({"data":{}})));
        assert!(!router_verified(&json!({"data":[] })));
        assert!(!router_verified(
            &json!({"data":{}, "error":{"message":"unexpected"}})
        ));
        for (status, hint) in [
            (401, "inválida"),
            (402, "saldo"),
            (403, "acesso"),
            (408, "demorou"),
            (429, "Limite"),
            (500, "indisponível"),
            (504, "demorou"),
        ] {
            let message = nvidia_error(Failure::Http(status));
            assert!(message.contains(hint) && message.ends_with(&format!("HTTP {status}")));
        }
        assert!(router_error(Failure::Http(403)).contains("recusada"));
        assert!(router_error(Failure::Http(503)).contains("indisponível"));
        assert!(router_error(Failure::Http(402)).contains("Saldo"));
        assert!(router_error(Failure::Http(429)).contains("Limite"));
        assert!(router_error(Failure::Http(504)).contains("demorou"));
        assert_ne!(
            router_error(Failure::Timeout),
            router_error(Failure::Network)
        );
        assert_ne!(
            nvidia_error(Failure::Timeout),
            nvidia_error(Failure::Invalid)
        );
    }
}
