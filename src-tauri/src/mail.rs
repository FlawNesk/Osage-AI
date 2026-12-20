//! Opt-in private mailbox. Only the HTTPS origin is persisted in app data.
//! Attachments come from the visible composer, never a process-wide "last file".
use base64::{engine::general_purpose::STANDARD, Engine as _};
use futures_util::{stream, StreamExt};
use reqwest::{Client, Response};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    fs,
    io::{Cursor, Read, Write},
    path::Path,
    time::Duration,
};
use tauri::Manager;
use uuid::Uuid;

const MAX: usize = 1024 * 1024;
const CONFIRM: &str = "Confirm mailbox";
const MEDIA: &str = "media";
const LOCAL: &str = "local";
type Result<T> = std::result::Result<T, String>;

// Serialize updates to the per-origin receipt list, including across windows.
static MAIL: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn origin(input: &str) -> Result<String> {
    let input = input.trim();
    let url = url::Url::parse(input).map_err(|_| CONFIRM)?;
    let canonical = url.origin().ascii_serialization();
    if url.scheme() != "https"
        || !url.has_host()
        || canonical.len() > 126
        || !input
            .strip_suffix('/')
            .unwrap_or(input)
            .eq_ignore_ascii_case(&canonical)
        || !canonical[8..]
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b".-:".contains(&b))
    {
        return Err(CONFIRM.into());
    }
    Ok(canonical)
}

const DEFAULT_BOX: &str = "https://osage-post.sage----dmin.workers.dev";
fn destination(path: &Path) -> String {
    match fs::read_to_string(path) {
        Ok(value) => origin(&value).unwrap_or_default(),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => DEFAULT_BOX.into(),
        Err(_) => String::new(),
    }
}

fn invite(value: &str, endpoint: &str) -> Result<String> {
    let mut s = value.trim();
    if (s.starts_with("OsageIA") || s.starts_with("Osage AI")) && s.contains("Mailbox") {
        let rest = s
            .strip_prefix("OsageIA")
            .or_else(|| s.strip_prefix("Osage AI"))
            .and_then(|v| v.trim_start().strip_prefix('/'))
            .and_then(|v| v.trim_start().strip_prefix("Mailbox"))
            .and_then(|v| v.trim_start().strip_prefix(endpoint))
            .ok_or("invite")?;
        s = rest
            .strip_prefix('/')
            .unwrap_or(rest)
            .trim_start()
            .strip_prefix("Invite")
            .ok_or("invite")?
            .trim();
    } else if let Some((label, code)) = s.split_once(char::is_whitespace) {
        let label = label.trim_end_matches([':', '-']);
        if label.eq_ignore_ascii_case("invite") || label.eq_ignore_ascii_case("convite") {
            s = code.trim();
        }
    }
    if s.is_empty() || s.len() > 256 || s.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("invite".into());
    }
    Ok(s.to_owned())
}

fn extension(mime: &str) -> Result<&'static str> {
    match mime {
        "image/png" => Ok("png"),
        "image/jpeg" => Ok("jpg"),
        "image/gif" => Ok("gif"),
        "video/mp4" => Ok("mp4"),
        _ => Err(MEDIA.into()),
    }
}

fn identify(bytes: &[u8]) -> Result<&'static str> {
    if bytes.len() < 16 || bytes.len() > MAX {
        return Err(MEDIA.into());
    }
    if &bytes[4..8] == b"ftyp" {
        let size = u32::from_be_bytes(bytes[..4].try_into().unwrap()) as usize;
        if (16..=bytes.len()).contains(&size)
            && matches!(
                &bytes[8..12],
                b"isom"
                    | b"iso2"
                    | b"iso3"
                    | b"iso4"
                    | b"iso5"
                    | b"iso6"
                    | b"iso7"
                    | b"iso8"
                    | b"iso9"
                    | b"mp41"
                    | b"mp42"
                    | b"avc1"
                    | b"M4V "
                    | b"dash"
            )
            && bytes.windows(4).any(|w| w == b"moov")
            && bytes.windows(4).any(|w| w == b"mdat")
        {
            return Ok("video/mp4");
        }
        return Err(MEDIA.into());
    }
    let format = image::guess_format(bytes).map_err(|_| MEDIA)?;
    let mime = match format {
        image::ImageFormat::Jpeg if bytes.ends_with(&[255, 217]) => "image/jpeg",
        image::ImageFormat::Png if bytes.ends_with(b"IEND\xaeB\x60\x82") => "image/png",
        image::ImageFormat::Gif if bytes.last() == Some(&59) => "image/gif",
        _ => return Err(MEDIA.into()),
    };
    let (w, h) = image::ImageReader::with_format(Cursor::new(bytes), format)
        .into_dimensions()
        .map_err(|_| MEDIA)?;
    if w == 0 || h == 0 || w > 8192 || h > 8192 || w * h > 16_000_000 {
        return Err(MEDIA.into());
    }
    Ok(mime)
}

fn uri(data: &[u8]) -> Result<String> {
    Ok(format!(
        "data:{};base64,{}",
        identify(data)?,
        STANDARD.encode(data)
    ))
}

fn decode(s: &str) -> Result<Vec<u8>> {
    if s.len() > MAX.div_ceil(3) * 4 + 32 {
        return Err(MEDIA.into());
    }
    let (kind, body) = s.split_once(";base64,").ok_or(MEDIA)?;
    let data = STANDARD.decode(body).map_err(|_| MEDIA)?;
    if kind.strip_prefix("data:") != Some(identify(&data)?) {
        return Err(MEDIA.into());
    }
    Ok(data)
}

async fn pick() -> Result<Value> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .add_filter("GIF, MP4, PNG, JPEG", &["gif", "mp4", "png", "jpg", "jpeg"])
        .pick_file()
        .await
    else {
        return Ok(Value::Null);
    };
    let path = file.path().to_owned();
    tokio::task::spawn_blocking(move || {
        if !path.is_file() {
            return Err(MEDIA.to_string());
        }
        let mut bytes = Vec::new();
        fs::File::open(path)
            .and_then(|f| f.take(MAX as u64 + 1).read_to_end(&mut bytes))
            .map_err(|_| MEDIA)?;
        uri(&bytes).map(Value::String)
    })
    .await
    .map_err(|_| MEDIA)?
}

fn archive(name: &str, text: &str, category: &str, data: &[u8]) -> Result<Vec<u8>> {
    use zip::{write::SimpleFileOptions, CompressionMethod, ZipWriter};
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    zip.start_file("feedback.txt", options).map_err(|_| LOCAL)?;
    write!(zip, "From: {name}\nCategory: {category}\n\n{text}").map_err(|_| LOCAL)?;
    if !data.is_empty() {
        let ext = extension(identify(data)?)?;
        zip.start_file(format!("attachment.{ext}"), options)
            .map_err(|_| LOCAL)?;
        zip.write_all(data).map_err(|_| LOCAL)?;
    }
    Ok(zip.finish().map_err(|_| LOCAL)?.into_inner())
}

async fn offline(name: &str, text: &str, category: &str, data: &[u8]) -> Result<Value> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .add_filter("ZIP", &["zip"])
        .set_file_name("Osage-feedback.zip")
        .save_file()
        .await
    else {
        return Ok(json!(false));
    };
    if !file
        .path()
        .extension()
        .is_some_and(|s| s.eq_ignore_ascii_case("zip"))
    {
        return Err(LOCAL.into());
    }
    let bytes = archive(name, text, category, data)?;
    file.write(&bytes).await.map_err(|_| LOCAL)?;
    Ok(json!(true))
}

fn network(error: reqwest::Error) -> String {
    (if error.is_timeout() {
        "timeout"
    } else {
        "network"
    })
    .into()
}

// Never follow a redirect with an invite, receipt, or attachment.
fn client() -> Result<Client> {
    Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .timeout(Duration::from_secs(16))
        .build()
        .map_err(network)
}

async fn limited(mut response: Response, limit: usize) -> Result<Vec<u8>> {
    if response.status() != 200 {
        return Err(response.status().as_u16().to_string());
    }
    if response
        .content_length()
        .is_some_and(|len| len > limit as u64)
    {
        return Err(MEDIA.into());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(network)? {
        if bytes.len() + chunk.len() > limit {
            return Err(MEDIA.into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

fn key(endpoint: &str) -> String {
    format!("mail:{}", &endpoint[8..])
}

async fn receipts(endpoint: &str) -> Result<Vec<String>> {
    let key = key(endpoint);
    tokio::task::spawn_blocking(move || {
        crate::vault::get(&key)
            .unwrap_or_default()
            .split_whitespace()
            .filter(|s| s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit()))
            .take(10)
            .map(str::to_owned)
            .collect::<Vec<_>>()
    })
    .await
    .map_err(|_| LOCAL.into())
}

async fn remember(endpoint: &str, tokens: &[String]) -> Result<()> {
    let key = key(endpoint);
    let blob = tokens.join(" ");
    tokio::task::spawn_blocking(move || {
        crate::vault::put(&key, if blob.is_empty() { "-" } else { &blob })
    })
    .await
    .map_err(|_| LOCAL)?
    .map_err(|_| LOCAL.into())
}

fn arg(args: &[Value], index: usize) -> &str {
    args.get(index).and_then(Value::as_str).unwrap_or("")
}

async fn send(path: &Path, args: &[Value], online: bool) -> Result<Value> {
    let name = arg(args, 0).trim();
    let text = arg(args, 1).trim();
    let category = arg(args, 2);
    let image = arg(args, if online { 5 } else { 3 });
    if name.is_empty()
        || name.chars().count() > 40
        || name
            .chars()
            .any(|c| c.is_control() || matches!(c,'\u{2028}'..='\u{202e}'|'\u{2066}'..='\u{2069}'))
        || !matches!(category, "bug" | "idea" | "other")
        || text.chars().count() > 2400
        || (text.is_empty() && image.is_empty())
    {
        return Err("form".into());
    }
    let data = if image.is_empty() {
        vec![]
    } else {
        decode(image)?
    };
    if !online {
        return offline(name, text, category, &data).await;
    }
    let _lock = MAIL.lock().await;
    let endpoint = origin(arg(args, 4))?;
    if destination(path) != endpoint {
        return Err(CONFIRM.into());
    }
    let invite = invite(arg(args, 3), &endpoint)?;
    let client = client()?;
    let token = format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple());
    let old = receipts(&endpoint).await?;
    let updated = std::iter::once(token.clone())
        .chain(old.iter().take(9).cloned())
        .collect::<Vec<_>>();
    // Keep the receipt if transport fails after the server has accepted the message.
    remember(&endpoint, &updated).await?;
    let response = client
        .post(format!("{endpoint}/tickets"))
        .bearer_auth(token)
        .json(&json!({ "name":name,"text":text,"category":category,"image":image,"invite":invite }))
        .send()
        .await
        .map_err(network)?;
    let status = response.status();
    if status != 201 {
        if status.is_client_error() {
            remember(&endpoint, &old).await?;
        }
        return Err(status.as_u16().to_string());
    }
    Ok(json!(true))
}

#[derive(Deserialize)]
struct Reply {
    name: String,
    subject: String,
    reply: String,
    media: Option<Media>,
}
#[derive(Deserialize)]
struct Media {
    mime: String,
    bytes: usize,
    version: String,
}

async fn read_replies(path: &Path) -> Result<Value> {
    let _lock = MAIL.lock().await;
    let endpoint = destination(path);
    if endpoint.is_empty() {
        return Ok(json!([]));
    }
    let client = client()?;
    let tokens = receipts(&endpoint).await?;
    let requests = tokens.into_iter().enumerate().map(|(slot, token)| {
        let request = client.get(format!("{endpoint}/reply")).bearer_auth(token);
        async move {
            let response = request.send().await.map_err(network)?;
            if response.status() == 404 {
                return Ok(None);
            }
            let raw = limited(response, 32768).await?;
            let row: Reply = serde_json::from_slice(&raw).map_err(|_| "form")?;
            let mut item = json!({"name":row.name,"subject":row.subject,"reply":row.reply});
            if let Some(m) = row.media {
                extension(&m.mime)?;
                if m.bytes == 0 || m.bytes > MAX || Uuid::parse_str(&m.version).is_err() {
                    return Err(MEDIA.to_string());
                }
                item["media"] =
                    json!({"mime":m.mime,"bytes":m.bytes,"version":m.version,"slot":slot});
            }
            Ok(Some(item))
        }
    });
    let mut pending = stream::iter(requests).buffered(4);
    let mut rows = Vec::new();
    while let Some(row) = pending.next().await {
        if let Some(item) = row? {
            rows.push(item);
        }
    }
    Ok(Value::Array(rows))
}

async fn reply_media(path: &Path, args: &[Value]) -> Result<Value> {
    let _lock = MAIL.lock().await;
    let endpoint = origin(arg(args, 0))?;
    if destination(path) != endpoint {
        return Err(CONFIRM.into());
    }
    let slot = args
        .get(1)
        .and_then(Value::as_u64)
        .filter(|n| *n < 10)
        .ok_or(MEDIA)? as usize;
    let version = Uuid::parse_str(arg(args, 2)).map_err(|_| MEDIA)?;
    let tokens = receipts(&endpoint).await?;
    let token = tokens.get(slot).ok_or(LOCAL)?;
    let response = client()?
        .get(format!("{endpoint}/reply/media?v={version}"))
        .bearer_auth(token)
        .send()
        .await
        .map_err(network)?;
    let mime = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_owned();
    let bytes = limited(response, MAX).await?;
    if identify(&bytes)? != mime {
        return Err(MEDIA.into());
    }
    uri(&bytes).map(Value::String)
}

fn outcome(result: Result<Value>) -> Value {
    match result {
        Ok(data) => json!({"ok":true,"data":data}),
        Err(error) => json!({"ok":false,"error":error}),
    }
}

pub async fn call(app: &tauri::AppHandle, method: &str, args: &[Value]) -> Result<Value> {
    let path = app.state::<crate::App>().dir.join("mailbox.txt");
    match method {
        "correio_padrao" => Ok(json!(false)),
        "correio_original" => Ok(json!(DEFAULT_BOX)),
        "correio_destino" => Ok(json!(destination(&path))),
        "correio_configurar" => {
            let _lock = MAIL.lock().await;
            let input = args.first().and_then(Value::as_str).ok_or(CONFIRM)?;
            if input.is_empty() {
                crate::library::write(&path, b"").map_err(|_| LOCAL)?;
                return Ok(json!(""));
            }
            let url = origin(input)?;
            fs::write(path, &url).map_err(|_| LOCAL)?;
            Ok(Value::String(url))
        }
        "correio_anexo" if args.first().and_then(Value::as_bool) == Some(true) => Ok(json!("")),
        "correio_anexo" => pick().await,
        "correio_enviar" => send(&path, args, false).await,
        "correio_entregar" => Ok(outcome(send(&path, args, true).await)),
        "correio_respostas" => Ok(outcome(read_replies(&path).await)),
        "correio_ler" => read_replies(&path).await,
        "correio_midia" => reply_media(&path, args).await,
        _ => Err("unknown mailbox command".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fresh_default_can_be_disabled_or_replaced() {
        let path = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        assert_eq!(destination(&path), origin(DEFAULT_BOX).unwrap());
        fs::write(&path, b"").unwrap();
        assert_eq!(destination(&path), "");
        fs::write(&path, b"https://mail.example.org").unwrap();
        assert_eq!(destination(&path), "https://mail.example.org");
        fs::remove_file(path).unwrap();
    }
    #[test]
    fn endpoint_and_invitation_are_bound() {
        let endpoint = origin("https://MAIL.example.invalid/").unwrap();
        assert_eq!(endpoint, "https://mail.example.invalid");
        for bad in [
            "http://mail.invalid",
            "https://user@mail.invalid",
            "https://mail.invalid/a",
            "https://mail.invalid?x",
            "https://mail.invalid#x",
            "https://mail.invalid/..",
            "https://mail.invalid\\other",
        ] {
            assert!(origin(bad).is_err());
        }
        let code = "OsageIA / Mailbox\nhttps://mail.example.invalid/\nInvite abc";
        assert_eq!(invite(code, &endpoint).unwrap(), "abc");
        assert_eq!(
            invite(&code.replace("OsageIA", "Osage AI"), &endpoint).unwrap(),
            "abc"
        );
        assert!(invite(code, "https://different.invalid").is_err());
        assert!(invite("   ", &endpoint).is_err());
    }
    #[test]
    fn preserves_file_and_rejects_bad_inputs() {
        let src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";
        let gif = decode(src).unwrap();
        assert_eq!(uri(&gif).unwrap(), src);
        assert!(decode(&src.replace("image/gif", "video/mp4")).is_err());
        assert!(identify(&vec![0; MAX + 1]).is_err());
        let zip = archive("Test", "Hello", "idea", &gif).unwrap();
        let mut files = zip::ZipArchive::new(Cursor::new(zip)).unwrap();
        assert_eq!(files.len(), 2);
        let mut attachment = vec![];
        files
            .by_name("attachment.gif")
            .unwrap()
            .read_to_end(&mut attachment)
            .unwrap();
        assert_eq!(attachment, gif);
    }
}
