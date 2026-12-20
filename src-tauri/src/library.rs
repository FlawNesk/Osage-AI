use super::*;
use base64::{engine::general_purpose::STANDARD, Engine};
use image::{GenericImageView, ImageFormat};
use std::{fs, path::Path};

pub fn write(path: &Path, data: &[u8]) -> Result<(), String> {
    let tmp = path.with_extension(uuid::Uuid::new_v4().to_string());
    fs::write(&tmp, data)
        .and_then(|_| fs::rename(&tmp, path))
        .map_err(|_| {
            let _ = fs::remove_file(tmp);
            "Unable to save local file.".to_owned()
        })
}
#[cfg(test)]
#[test]
fn default_portrait_allows_explicit_3d() {
    assert_eq!(defaults()["retrato"], "original");
    assert!(valid("retrato", &json!("volume")));
}

fn defaults() -> V {
    json!({"idioma":"en","fit":"cover","tema":"estacao","turma":"passeio","trilha":"desligada","abertura":"completa","retrato":"original","fonte":"normal","largura":"padrao","envio":"enter","discord_rpc":false,"guide_key":false,"guide_chat":false,"wait_long":false,"check_launch":true,"wall":false,"dark":42,"horizontal":50,"vertical":50,"favoritos":[],"volume":80,"pelucia":"original","reacao":true,"efeitos":true,"guarda_chuva":true,"cidade":true,"paralaxe":true,"aura":true,"inercia":true,"repulsao":true,"customPalette":null})
}
fn palette(v: &V) -> bool {
    let Some(obj) = v.as_object() else {
        return false;
    };
    obj.len() == 7
        && v["name"]
            .as_str()
            .is_some_and(|s| !s.is_empty() && s.len() <= 70 && !s.chars().any(char::is_control))
        && ["sky", "light", "horizon", "accent", "panel", "ink"]
            .iter()
            .all(|k| {
                v[*k].as_str().is_some_and(|c| {
                    c.len() == 7
                        && c.starts_with('#')
                        && c[1..].bytes().all(|b| b.is_ascii_hexdigit())
                })
            })
}
fn valid(k: &str, v: &V) -> bool {
    let x = v.as_str().unwrap_or("");
    match k {
        "customPalette" => v.is_null() || palette(v),
        "idioma" => matches!(x, "en" | "es" | "ja" | "pt-BR"),
        "favoritos" => v.as_array().is_some_and(|a| {
            a.len() <= 150 && a.iter().all(|i| i.as_str().is_some_and(|s| s.len() < 256))
        }),
        "volume" | "dark" | "horizontal" | "vertical" => v.as_u64().is_some_and(|n| n <= 100),
        "pelucia" => matches!(x, "oculta" | "original") || uuid::Uuid::parse_str(x).is_ok(),
        "fit" | "tema" | "turma" | "trilha" | "abertura" | "retrato" | "fonte" | "largura"
        | "envio" => !x.is_empty() && x.len() < 40 && x.bytes().all(|b| b.is_ascii_alphabetic()),
        _ => defaults().get(k).is_some_and(V::is_boolean) && v.is_boolean(),
    }
}
pub fn load(dir: &Path) -> V {
    let mut prefs = defaults();
    if let Some(V::Object(map)) = fs::read(dir.join("preferences.json"))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
    {
        for (k, v) in map {
            if valid(&k, &v) {
                prefs[k] = v
            }
        }
    }
    prefs
}
fn files(dir: &Path) -> Vec<String> {
    let mut names = vec!["original".to_owned()];
    if let Ok(items) = fs::read_dir(dir.join("characters")) {
        for f in items.flatten() {
            if let Some(stem) = f
                .path()
                .file_stem()
                .and_then(|s| s.to_str())
                .filter(|s| uuid::Uuid::parse_str(s).is_ok())
            {
                names.push(stem.to_string())
            }
        }
    }
    names
}
fn uri(bytes: &[u8]) -> Reply {
    let fmt = image::guess_format(bytes).map_err(|_| "Unknown image")?;
    if !matches!(
        fmt,
        ImageFormat::Png | ImageFormat::Jpeg | ImageFormat::Gif | ImageFormat::WebP
    ) {
        return Err("Unsupported image".into());
    }
    Ok(json!(format!(
        "data:{};base64,{}",
        fmt.to_mime_type(),
        STANDARD.encode(bytes)
    )))
}
fn read(path: &Path, limit: u64) -> Result<Vec<u8>, String> {
    if !path.is_file() || path.metadata().map_err(|_| "Unreadable")?.len() > limit {
        return Err("Size limit".into());
    }
    fs::read(path).map_err(|_| "Read failed".into())
}
fn image_file(path: &Path, character: bool) -> Result<Vec<u8>, String> {
    let bytes = read(path, if character { 12 } else { 24 } * 1024 * 1024)?;
    let fmt = image::guess_format(&bytes).map_err(|_| "Unknown image")?;
    if character && fmt != ImageFormat::Png {
        return Err("PNG required".into());
    }
    let (w, h) = image::ImageReader::with_format(std::io::Cursor::new(&bytes), fmt)
        .into_dimensions()
        .map_err(|_| "Invalid image")?;
    if u64::from(w) * u64::from(h) > 20_000_000 {
        return Err("Resolution limit".into());
    }
    if !character {
        return Ok(bytes);
    }
    let mut png = image::load_from_memory_with_format(&bytes, fmt).map_err(|_| "Invalid PNG")?;
    if png.dimensions().0.max(png.dimensions().1) > 640 {
        png = png.thumbnail(640, 640);
    }
    let mut out = std::io::Cursor::new(Vec::new());
    png.write_to(&mut out, ImageFormat::Png)
        .map_err(|_| "PNG encoding failed")?;
    Ok(out.into_inner())
}
pub async fn call(app: &AppHandle, m: &str, a: &[V]) -> Reply {
    let s = app.state::<App>();
    let dir = &s.dir;
    let wall = dir.join("wallpaper");
    let k = text(a, 0);
    match m {
        "preferencias" => Ok(
            json!({"safe":crate::safe_mode(),"linux":cfg!(target_os="linux"),"valores":*s.prefs.lock().unwrap(),"pelucias":files(dir),"legacy":sessions::old_file().is_some()}),
        ),
        "ajustar" => {
            let v = a.get(1).ok_or("Value required")?;
            if !valid(k, v) {
                return Err("Invalid preference".into());
            }
            let mut prefs = s.prefs.lock().unwrap();
            let mut next = prefs.clone();
            next[k] = v.clone();
            write(&dir.join("preferences.json"), next.to_string().as_bytes())?;
            *prefs = next;
            drop(prefs);
            if k == "tema" {
                let _ = app.emit_to("pet", "pet-palette", v);
            }
            Ok(V::Null)
        }
        "imagem_pelucia" => {
            if k == "oculta" {
                return Ok(json!(""));
            }
            if k == "original" {
                return uri(include_bytes!("../../ui/osage.png"));
            }
            let id = uuid::Uuid::parse_str(k).map_err(|_| "Unknown character")?;
            uri(&read(
                &dir.join("characters").join(format!("{id}.png")),
                12 << 20,
            )?)
        }
        "fundo_ler" => {
            if wall.is_file() {
                uri(&read(&wall, 24 << 20)?)
            } else {
                Ok(json!(""))
            }
        }
        "fundo_remover" => {
            if wall.is_file() {
                fs::remove_file(wall).map_err(|_| "Could not remove wallpaper")?;
            }
            Ok(V::Null)
        }
        "importar_pelucia" | "fundo_importar" => {
            let character = m == "importar_pelucia";
            let types: &[&str] = if character {
                &["png"]
            } else {
                &["png", "jpg", "jpeg", "gif", "webp"]
            };
            let Some(p) = rfd::AsyncFileDialog::new()
                .add_filter("Image", types)
                .pick_file()
                .await
            else {
                return Ok(V::Null);
            };
            let bytes =
                tauri::async_runtime::spawn_blocking(move || image_file(p.path(), character))
                    .await
                    .map_err(|_| "Decode failed")??;
            if character {
                let folder = dir.join("characters");
                fs::create_dir_all(&folder).map_err(|_| "Storage error")?;
                let id = uuid::Uuid::new_v4();
                write(&folder.join(format!("{id}.png")), &bytes)?;
                Ok(json!(id.to_string()))
            } else {
                let data = uri(&bytes)?;
                write(&wall, &bytes)?;
                Ok(data)
            }
        }
        "palette_import" => {
            let Some(p) = rfd::AsyncFileDialog::new()
                .add_filter("Theme", &["json"])
                .pick_file()
                .await
            else {
                return Ok(V::Null);
            };
            let v: V =
                serde_json::from_slice(&read(p.path(), 4096)?).map_err(|_| "Invalid theme")?;
            if !palette(&v) {
                return Err("Invalid palette".into());
            }
            Ok(v)
        }
        "palette_export" | "exportar" => {
            let (name, body) = if m == "palette_export" {
                let v = a.first().filter(|x| palette(x)).ok_or("Invalid palette")?;
                ("Osage-theme.json", serde_json::to_string_pretty(v).unwrap())
            } else {
                ("Osage-chat.txt", k.to_string())
            };
            if let Some(file) = rfd::AsyncFileDialog::new()
                .set_file_name(name)
                .save_file()
                .await
            {
                write(file.path(), body.as_bytes())?;
                Ok(json!(true))
            } else {
                Ok(json!(false))
            }
        }
        _ => Err("Unknown command".into()),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn data_only() {
        let mut theme = json!({"name":"Fog","sky":"#111111","horizon":"#222222","accent":"#ffEEEE","ink":"#FFFFFF","panel":"#000000","light":"#cccccc"});
        assert!(palette(&theme));
        theme["accent"] = json!("url(https://example.org)");
        assert!(!palette(&theme));
        assert!(!valid("pelucia", &json!("../test")));
        assert!(!valid("secret", &json!(true)));
    }
}
