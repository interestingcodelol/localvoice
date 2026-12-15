use rusqlite::{params, Connection};
use std::sync::atomic::{AtomicI64, Ordering};
pub static OPEN: AtomicI64 = AtomicI64::new(0);
#[tauri::command]
#[specta::specta]
pub fn prompt_open() -> i64 {
    OPEN.swap(0, Ordering::Relaxed)
}
use tauri::{AppHandle, Emitter};
use tauri_plugin_clipboard_manager::ClipboardExt;

pub fn remember(app: &AppHandle, original: &str, result: &str) {
    if db(app)
        .and_then(|c| record(&c, original, result).map_err(|_| "record".into()))
        .is_ok()
    {
        let _ = app.emit_to("main", "recent-changed", ());
    } else {
        log::warn!("Recent prompt could not be stored");
    }
}
fn record(c: &Connection, original: &str, result: &str) -> rusqlite::Result<()> {
    c.execute(
        "INSERT INTO recent(original,body) VALUES(?1,?2)",
        params![original, result],
    )?;
    Ok(())
}
fn db(app: &AppHandle) -> Result<Connection, String> {
    let path = crate::portable::app_data_dir(app)
        .map_err(|_| "folder")?
        .join("prompts.db");
    let c = Connection::open(path).map_err(|_| "open")?;
    init(&c).map_err(|_| "schema")?;
    Ok(c)
}
fn init(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch("PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS recent(id INTEGER PRIMARY KEY AUTOINCREMENT,original TEXT NOT NULL,body TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS trim_recent AFTER INSERT ON recent BEGIN
 DELETE FROM recent WHERE id <= (SELECT id FROM recent ORDER BY id DESC LIMIT 1 OFFSET 10);
END;
 CREATE TABLE IF NOT EXISTS prompts(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,body TEXT NOT NULL UNIQUE);")
}
fn store(c: &Connection, id: Option<i64>, title: &str, body: &str) -> Result<i64, String> {
    if body.trim().is_empty() {
        return Err("empty".into());
    }
    let label = if title.trim().is_empty() {
        body.trim().lines().next().unwrap_or_default()
    } else {
        title.trim()
    };
    let label = label.chars().take(80).collect::<String>();
    if let Some(id) = id {
        if c.execute(
            "UPDATE prompts SET title=?1,body=?2 WHERE id=?3",
            params![label, body, id],
        )
        .map_err(|_| "update")?
            != 1
        {
            return Err("missing".into());
        }
        return Ok(id);
    }
    c.execute(
        "INSERT INTO prompts(title,body) VALUES(?1,?2) ON CONFLICT(body) DO NOTHING",
        params![label, body],
    )
    .map_err(|_| "insert")?;
    c.query_row("SELECT id FROM prompts WHERE body=?1", [body], |r| r.get(0))
        .map_err(|_| "read".into())
}
#[tauri::command]
#[specta::specta]
pub fn prompt_list(app: AppHandle) -> Result<Vec<(i64, String, String)>, String> {
    let c = db(&app)?;
    let mut q = c
        .prepare("SELECT id,title,body FROM prompts ORDER BY id DESC")
        .map_err(|_| "query")?;
    let rows = q
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(|_| "list")?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| "rows".into())
}
#[tauri::command]
#[specta::specta]
pub fn prompt_recent(app: AppHandle) -> Result<Vec<(i64, String, String)>, String> {
    let c = db(&app)?;
    let mut q = c
        .prepare("SELECT id,original,body FROM recent ORDER BY id DESC")
        .map_err(|_| "query")?;
    let rows = q
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(|_| "list")?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| "rows".into())
}
#[tauri::command]
#[specta::specta]
pub fn prompt_clear(app: AppHandle, through: i64) -> Result<(), String> {
    db(&app)?
        .execute("DELETE FROM recent WHERE id<=?1", [through])
        .map_err(|_| "clear")?;
    Ok(())
}
#[tauri::command]
#[specta::specta]
pub async fn prompt_polish(app: AppHandle, body: String) -> Result<String, String> {
    let names = crate::settings::get_settings(&app).custom_words;
    crate::localvoice::manual_refine(&body, &names)
        .await
        .ok_or_else(|| "unchanged".to_string())
}
#[tauri::command]
#[specta::specta]
pub fn prompt_save(
    app: AppHandle,
    id: Option<i64>,
    title: String,
    body: Option<String>,
) -> Result<i64, String> {
    let body = match body {
        Some(text) => text,
        None if id.is_none() => db(&app)?
            .query_row(
                "SELECT body FROM recent ORDER BY id DESC LIMIT 1",
                [],
                |r| r.get(0),
            )
            .map_err(|_| "empty")?,
        None => return Err("missing".into()),
    };
    store(&db(&app)?, id, &title, &body)
}
#[tauri::command]
#[specta::specta]
pub fn prompt_delete(app: AppHandle, id: i64) -> Result<(), String> {
    db(&app)?
        .execute("DELETE FROM prompts WHERE id=?1", [id])
        .map_err(|_| "delete")?;
    Ok(())
}
#[tauri::command]
#[specta::specta]
pub fn prompt_copy(app: AppHandle, text: String) -> Result<(), String> {
    app.clipboard().write_text(text).map_err(|_| "copy".into())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn library() {
        let c = Connection::open_in_memory().unwrap();
        init(&c).unwrap();
        for n in 1..=12 {
            record(&c, &n.to_string(), "result").unwrap();
        }
        assert_eq!(
            c.query_row("SELECT COUNT(*),MIN(id),MAX(id) FROM recent", [], |r| Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, i64>(2)?
            )))
            .unwrap(),
            (10, 3, 12)
        );
        assert!(store(&c, None, "", " ").is_err());
        let text = "Keep this\n\n  exactly as is.";
        let id = store(&c, None, "Custom", text).unwrap();
        assert_eq!(store(&c, None, "", text).unwrap(), id);
        assert_eq!(
            c.query_row("SELECT title,body FROM prompts", [], |r| Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?
            )))
            .unwrap(),
            ("Custom".into(), text.into())
        );
        c.execute("DELETE FROM recent WHERE id<=?1", [12]).unwrap();
        assert_eq!(
            c.query_row("SELECT COUNT(*) FROM recent", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            0
        );
        assert_eq!(
            c.query_row("SELECT COUNT(*) FROM prompts", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            1
        );
        let other = store(&c, None, "", "second").unwrap();
        assert!(store(&c, Some(id), "", "second").is_err());
        assert_eq!(store(&c, Some(id), "Updated", "changed").unwrap(), id);
        c.execute("DELETE FROM prompts WHERE id=?1", [id]).unwrap();
        assert!(store(&c, Some(id), "", "changed").is_err());
        assert!(store(&c, None, "", "changed").unwrap() > other);
    }
}
