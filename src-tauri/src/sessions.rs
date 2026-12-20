use super::*;
use rusqlite::{params, Connection};
use std::{
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};

pub struct Store {
    db: Connection,
    pub active: String,
    pub total: u64,
}
fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos() as i64
}
const ERR: &str = "Could not access local history.";
pub fn old_file() -> Option<PathBuf> {
    if !cfg!(windows) {
        return None;
    }
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .map(|dir| {
            dir.join("OsageIA-Playtest")
                .join("data")
                .join("sessoes.sqlite3")
        })
        .filter(|p| p.is_file())
}
impl Store {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        let db = Connection::open(path)?;
        db.execute_batch("PRAGMA foreign_keys=ON;
        CREATE TABLE IF NOT EXISTS sessao(id TEXT PRIMARY KEY,titulo TEXT,provedor TEXT NOT NULL,pasta TEXT NOT NULL,alterada INTEGER NOT NULL,marco INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS mensagem(id INTEGER PRIMARY KEY,sessao TEXT NOT NULL REFERENCES sessao(id) ON DELETE CASCADE,papel TEXT NOT NULL,texto TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS conversa ON mensagem(sessao,id);
        CREATE TABLE IF NOT EXISTS imports(id TEXT PRIMARY KEY);")?;
        Ok(Self {
            db,
            active: String::new(),
            total: 0,
        })
    }
    pub(crate) fn list(&self) -> rusqlite::Result<V> {
        let mut q = self
            .db
            .prepare("SELECT id,titulo,pasta,provedor FROM sessao ORDER BY alterada DESC")?;
        let items=q.query_map([],|r| Ok(json!({"id":r.get::<_,String>(0)?,"titulo":r.get::<_,Option<String>>(1)?,"pasta":r.get::<_,String>(2)?,"provedor":r.get::<_,String>(3)?})))?.collect::<Result<Vec<_>,_>>()?;
        Ok(json!({"atual":self.active,"lista":items}))
    }
    pub(crate) fn new_session(&mut self, id: &str, folder: &str) -> rusqlite::Result<()> {
        let k = uuid::Uuid::new_v4().simple().to_string();
        self.db.execute(
            "INSERT INTO sessao(id,provedor,pasta,alterada)VALUES(?,?,?,?)",
            params![k, id, folder, now()],
        )?;
        self.active = k;
        self.total = 0;
        Ok(())
    }
    pub fn reset(&mut self, model: &str) -> Result<(), String> {
        self.db.execute("UPDATE sessao SET provedor=?,marco=(SELECT coalesce(max(id),0) FROM mensagem WHERE sessao=?) WHERE id=?",params![model,self.active,self.active]).map_err(|_|ERR)?;
        self.total = 0;
        Ok(())
    }
    fn location(&self, id: &str) -> rusqlite::Result<(String, String)> {
        self.db
            .query_row("SELECT pasta,provedor FROM sessao WHERE id=?", [id], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
    }
    fn messages(&self, all: bool) -> rusqlite::Result<Vec<V>> {
        let mut q=self.db.prepare("SELECT papel,texto FROM mensagem JOIN sessao ON mensagem.sessao=sessao.id WHERE sessao.id=? AND (? OR mensagem.id>marco) ORDER BY mensagem.id")?;
        let rows = q.query_map(params![self.active, all], |r| {
            Ok(json!({"role":r.get::<_,String>(0)?,"content":r.get::<_,String>(1)?}))
        })?;
        rows.collect()
    }
    fn record(&mut self, role: &str, body: &str) -> rusqlite::Result<()> {
        let title = (role == "user").then(|| {
            body.chars()
                .take(64)
                .collect::<String>()
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ")
        });
        let tx = self.db.transaction()?;
        tx.execute(
            "INSERT INTO mensagem(sessao,papel,texto) VALUES(?,?,?)",
            params![self.active, role, body],
        )?;
        tx.execute(
            "UPDATE sessao SET titulo=coalesce(titulo,?),alterada=? WHERE id=?",
            params![title, now(), self.active],
        )?;
        tx.commit()
    }
    pub fn begin(&mut self, app: &App, id: &str, msg: &str) -> Result<Vec<V>, String> {
        let path = project::folder();
        if self.active.is_empty() {
            self.new_session(id, &path).map_err(|_| ERR)?;
        }
        self.db
            .execute(
                "UPDATE sessao SET pasta=? WHERE id=?",
                params![path, self.active],
            )
            .map_err(|_| ERR)?;
        let mut history = self.messages(false).map_err(|_| ERR)?;
        while history.last().is_some_and(|m| m["role"] == "user") {
            history.pop();
        }
        let mut budget: usize = if id == "super" { 320_000 } else { 48_000 };
        let keep = history
            .iter()
            .rev()
            .take(if id == "super" { 5000 } else { 20 })
            .take_while(|m| {
                let n = m["content"].as_str().unwrap_or_default().len();
                if n > budget {
                    return false;
                }
                budget -= n;
                true
            })
            .count();
        history.drain(..history.len() - keep);
        if history.first().is_some_and(|m| m["role"] != "user") {
            history.remove(0);
        }
        app.push("memoria", json!(history.len() / 2));
        self.record("user", msg).map_err(|_| ERR)?;
        app.push("sessoes", self.list().map_err(|_| ERR)?);
        Ok(history)
    }
    pub fn answer(&mut self, body: &str) -> Result<(), String> {
        self.record("assistant", body).map_err(|_| ERR.to_owned())
    }
    fn import(&mut self, old: &Path) -> rusqlite::Result<usize> {
        // Read fixed columns from a read-only connection. Never import credentials, project grants or binary attachments.
        let source = Connection::open_with_flags(old, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        source.execute_batch("PRAGMA trusted_schema=OFF;")?;
        let mut q = source
            .prepare("SELECT id,titulo,provedor,alterada,marco FROM sessao ORDER BY alterada")?;
        let mut rows = q.query([])?;
        let tx = self.db.transaction()?;
        let mut count = 0;
        while let Some(row) = rows.next()? {
            let k = row.get::<_, String>(0)?;
            if tx.execute("INSERT OR IGNORE INTO imports VALUES(?)", [&k])? == 0 {
                continue;
            }
            let id = uuid::Uuid::new_v4().simple().to_string();
            let model = row.get::<_, String>(2)?;
            let marker = row.get::<_, i64>(4)?;
            tx.execute(
                "INSERT INTO sessao(id,titulo,provedor,pasta,alterada)VALUES(?,?,?,'',?)",
                params![
                    id,
                    row.get::<_, Option<String>>(1)?,
                    if provider::valid(&model) {
                        &model
                    } else {
                        "super"
                    },
                    row.get::<_, i64>(3)?
                ],
            )?;
            let mut m=source.prepare("SELECT id,papel,texto FROM mensagem WHERE sessao=? AND papel IN ('user','assistant') ORDER BY id")?;
            let mut messages = m.query([&k])?;
            let mut cut = 0;
            while let Some(r) = messages.next()? {
                tx.execute(
                    "INSERT INTO mensagem(sessao,papel,texto)VALUES(?,?,?)",
                    params![id, r.get::<_, String>(1)?, r.get::<_, String>(2)?],
                )?;
                if r.get::<_, i64>(0)? <= marker {
                    cut = tx.last_insert_rowid();
                }
            }
            tx.execute("UPDATE sessao SET marco=? WHERE id=?", params![cut, id])?;
            count += 1;
        }
        tx.commit()?;
        Ok(count)
    }
}

pub async fn call(app: &AppHandle, m: &str, a: &[V]) -> Reply {
    let s = app.state::<App>();
    if m == "listar_sessoes" {
        return s.sessions.lock().unwrap().list().map_err(|_| ERR.into());
    }
    if s.busy.load(Ordering::Acquire) {
        return Ok(json!("Pare a resposta antes de trocar de sessão."));
    }
    let chosen = if m == "trocar_sessao" && text(a, 1) == "escolher" {
        let Some(f) = rfd::AsyncFileDialog::new().pick_folder().await else {
            return Ok(json!(""));
        };
        Some(project::confirm_folder(&s.dir, f.path())?)
    } else {
        None
    };
    let mut selected = s.selected.lock().unwrap();
    let mut db = s.sessions.lock().unwrap();
    if s.busy.load(Ordering::Acquire) {
        return Err("Busy".into());
    }
    let previous = db.active.clone();
    let key = text(a, 0);
    if m == "novo_contexto" {
        db.reset(&selected)?;
        return Ok(json!(true));
    }
    if m == "import_legacy" {
        let n = db.import(&old_file().ok_or(ERR)?).map_err(|_| ERR)?;
        s.push("sessoes", db.list().map_err(|_| ERR)?);
        return Ok(json!(n));
    }
    if m == "apagar_sessao" {
        db.db
            .execute("DELETE FROM sessao WHERE id=?", [key])
            .map_err(|_| ERR)?;
        if key != previous {
            s.push("sessoes", db.list().map_err(|_| ERR)?);
            return Ok(json!(""));
        }
        db.active.clear();
        project::set_folder("");
    } else if key.is_empty() {
        let path = match chosen {
            Some(p) => p,
            None if !text(a, 1).is_empty() => db.location(text(a, 1)).map_err(|_| ERR)?.0,
            _ => String::new(),
        };
        db.new_session(&selected, &path).map_err(|_| ERR)?;
        project::set_folder(&path);
    } else {
        let (path, id) = db.location(key).map_err(|_| ERR)?;
        db.active = key.to_owned();
        *selected = id;
        project::set_folder(&path);
    }
    provider::reset_confirmation();
    db.total = 0;
    s.push(
        "memoria",
        json!(db.messages(false).map_err(|_| ERR)?.len() / 2),
    );
    s.push("troca",json!({"anterior":previous,"provedor":*selected,"mensagens":db.messages(true).map_err(|_|ERR)?,"sessoes":db.list().map_err(|_|ERR)?}));
    s.push("uso", V::Null);
    s.push("state", json!("ready"));
    Ok(json!(""))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn legacy_import_is_repeatable_and_does_not_restore_grants() {
        let path =
            std::env::temp_dir().join(format!("osage-test-{}.sqlite3", uuid::Uuid::new_v4()));
        {
            let mut previous = Store::open(&path).unwrap();
            previous.new_session("super", "private-folder").unwrap();
            previous.record("user", "old message").unwrap();
            previous.reset("super").unwrap();
            previous.record("user", "after reset").unwrap();
            previous.answer("ready").unwrap();
        }
        let mut store = Store::open(Path::new(":memory:")).unwrap();
        assert_eq!(store.import(&path).unwrap(), 1);
        assert_eq!(store.import(&path).unwrap(), 0);
        let list = store.list().unwrap();
        assert_eq!(list["lista"][0]["pasta"], "");
        store.active = list["lista"][0]["id"].as_str().unwrap().to_owned();
        assert_eq!(store.messages(true).unwrap().len(), 3);
        assert_eq!(store.messages(false).unwrap().len(), 2);
        let mut old = Store::open(&path).unwrap();
        old.active = old.list().unwrap()["lista"][0]["id"]
            .as_str()
            .unwrap()
            .to_owned();
        assert_eq!(old.location(&old.active).unwrap().0, "private-folder");
        assert_eq!(old.messages(true).unwrap().len(), 3);
        drop(old);
        std::fs::remove_file(path).unwrap();
    }
    #[test]
    fn lifecycle() {
        let mut db = Store::open(Path::new(":memory:")).unwrap();
        db.new_session("super", "").unwrap();
        db.record("user", "Hello").unwrap();
        db.answer("Welcome").unwrap();
        assert_eq!(db.messages(false).unwrap().len(), 2);
        db.reset("ultra").unwrap();
        assert!(db.messages(false).unwrap().is_empty());
        assert_eq!(db.messages(true).unwrap().len(), 2);
        db.db.execute("DELETE FROM sessao", []).unwrap();
        assert_eq!(
            db.db
                .query_row("SELECT count(*) FROM mensagem", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            0
        );
    }
}
