//! Synchronous native credential storage. Call from a blocking worker.
//! Never pass backend errors (which may contain credential bytes) to the UI.
use keyring::Entry;
use std::sync::Mutex;

const SERVICE: &str = "io.github.flawnesk.osageai";
const SAVE_ERROR: &str = "Não foi possível salvar a chave.";
static ACCESS: Mutex<()> = Mutex::new(());

fn valid_name(key: &str) -> bool {
    (1..=128).contains(&key.len())
        && key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-' | b'.' | b':'))
}

// Only these explicit overrides are visible to the provider layer.
pub(crate) fn environment(key: &str) -> Option<String> {
    if crate::test_profile() {
        return None;
    }
    let name = match key {
        "nvidia" => "NVIDIA_API_KEY",
        "openrouter" => "OPENROUTER_API_KEY",
        _ => return None,
    };
    let value = std::env::var(name).ok()?;
    let value = value.trim();
    (!value.is_empty()).then(|| value.to_owned())
}

fn entry(key: &str) -> Result<Entry, String> {
    if !cfg!(any(target_os = "windows", target_os = "linux")) || !valid_name(key) {
        return Err(SAVE_ERROR.into());
    }
    Entry::new(
        if crate::test_profile() {
            "io.github.flawnesk.osageai.test"
        } else {
            SERVICE
        },
        key,
    )
    .map_err(|_| SAVE_ERROR.to_owned())
}

/// Uses Windows Credential Manager or Linux Secret Service. No disk fallback.
pub fn get(key: &str) -> Option<String> {
    if let Some(value) = environment(key) {
        return Some(value);
    }
    let _guard = ACCESS.lock().ok()?;
    entry(key)
        .ok()?
        .get_password()
        .ok()
        .filter(|s| !s.is_empty())
}

fn store(entry: &Entry, value: &str) -> Result<(), String> {
    // The Windows generic credential blob holds 2560 bytes of UTF-16.
    if value.trim().is_empty() || value.contains('\0') || value.encode_utf16().count() > 1280 {
        return Err("Chave inválida.".into());
    }
    entry
        .set_password(value)
        .map_err(|_| SAVE_ERROR.to_owned())?;
    if !matches!(entry.get_password(), Ok(saved) if saved == value) {
        return Err(SAVE_ERROR.into());
    }
    Ok(())
}

pub fn put(key: &str, value: &str) -> Result<(), String> {
    let _guard = ACCESS.lock().map_err(|_| SAVE_ERROR.to_owned())?;
    store(&entry(key)?, value)
}

#[cfg(test)]
mod tests {
    use super::*;
    use keyring::mock::MockCredential;

    #[test]
    fn only_internal_names() {
        assert!(valid_name("openrouter"));
        assert!(valid_name("voice:eleven_labs"));
        for bad in ["", "a\0b", "../env", "a\nb", " "] {
            assert!(!valid_name(bad));
        }
        assert!(environment("PATH").is_none());
    }

    #[test]
    fn checks_utf16_capacity_before_replacement() {
        let entry = Entry::new_with_credential(Box::<MockCredential>::default());
        let limit = "🌧".repeat(640);
        store(&entry, &limit).unwrap();
        for bad in ["", " ", "abc\0def", &format!("{limit}x")] {
            assert!(store(&entry, bad).is_err());
        }
        assert_eq!(entry.get_password().unwrap(), limit);
    }

    #[test]
    fn backend_errors_are_redacted() {
        let entry = Entry::new_with_credential(Box::<MockCredential>::default());
        let mock = entry
            .get_credential()
            .downcast_ref::<MockCredential>()
            .unwrap();
        mock.set_error(keyring::Error::BadEncoding(b"dummy".to_vec()));
        assert_eq!(store(&entry, "example").unwrap_err(), SAVE_ERROR);
        assert!(entry.get_password().is_err());
    }
}
