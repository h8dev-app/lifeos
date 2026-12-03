//! Spreadsheets for the "Tableaux": a CSV, Excel or LibreOffice file the
//! user picks (read again from its path when the table is linked to it), a
//! Google Sheets shared with a link (read as CSV), and a CSV export.
//!
//! The open and save dialogs run here: the page never gives a path to write
//! to. Files are read only with a spreadsheet extension, 25 MB at most.
//! Google Sheets: only `https://docs.google.com/spreadsheets/…` is fetched,
//! when the user links a sheet or refreshes it.

use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

const CSV_EXT: [&str; 3] = ["csv", "tsv", "txt"];
const BOOK_EXT: [&str; 5] = ["xlsx", "xlsm", "xlsb", "xls", "ods"];
const MAX_BYTES: u64 = 25 * 1024 * 1024;
const MAX_ROWS: usize = 20_000;
const MAX_COLS: usize = 200;

#[derive(Serialize)]
pub struct Sheet {
    name: String,
    rows: Vec<Vec<String>>,
}

/// CSV text (parsed by the page, lib/tables/csv.ts) or the sheets of a workbook.
#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Book {
    Csv { text: String },
    Sheets { sheets: Vec<Sheet> },
}

#[derive(Serialize)]
pub struct Picked {
    path: String,
    name: String,
    book: Book,
}

fn ext_of(path: &Path) -> String {
    path.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase()
}

/// Bytes of a CSV: UTF-8, else Windows-1252 (CSV saved by Excel on Windows).
fn decode_text(bytes: &[u8]) -> String {
    let bytes = bytes.strip_prefix(&[0xef, 0xbb, 0xbf]).unwrap_or(bytes);
    if let Ok(s) = std::str::from_utf8(bytes) {
        return s.to_string();
    }
    const HIGH: [u32; 32] = [
        0x20AC, 0xFFFD, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, 0xFFFD,
        0x017D, 0xFFFD, 0xFFFD, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A,
        0x0153, 0xFFFD, 0x017E, 0x0178,
    ];
    bytes
        .iter()
        .map(|&b| match b {
            0x80..=0x9f => char::from_u32(HIGH[(b - 0x80) as usize]).unwrap_or('\u{fffd}'),
            _ => b as char,
        })
        .collect()
}

fn number(f: f64) -> String {
    if f.fract() == 0.0 && f.abs() < 1e15 {
        format!("{}", f as i64)
    } else {
        format!("{f}")
    }
}

fn cell(d: &calamine::Data) -> String {
    use calamine::Data;
    match d {
        Data::Empty | Data::Error(_) => String::new(),
        Data::String(s) | Data::DateTimeIso(s) | Data::DurationIso(s) => s.clone(),
        Data::Int(i) => i.to_string(),
        Data::Float(f) => number(*f),
        Data::Bool(b) => if *b { "oui" } else { "non" }.to_string(),
        Data::DateTime(dt) => {
            if dt.is_duration() {
                return number(dt.as_f64());
            }
            let (y, m, d, h, mi, s, _) = dt.to_ymd_hms_milli();
            if h == 0 && mi == 0 && s == 0 {
                format!("{y:04}-{m:02}-{d:02}")
            } else {
                format!("{y:04}-{m:02}-{d:02} {h:02}:{mi:02}")
            }
        }
    }
}

fn read_book(path: &Path) -> Result<Book, String> {
    let ext = ext_of(path);
    if !CSV_EXT.contains(&ext.as_str()) && !BOOK_EXT.contains(&ext.as_str()) {
        return Err("Ce n'est pas un tableur (CSV, Excel ou LibreOffice).".into());
    }
    let meta = std::fs::metadata(path).map_err(|e| format!("Fichier introuvable : {e}"))?;
    if !meta.is_file() || meta.len() > MAX_BYTES {
        return Err("Fichier trop gros (25 Mo au plus).".into());
    }
    if CSV_EXT.contains(&ext.as_str()) {
        let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
        return Ok(Book::Csv { text: decode_text(&bytes) });
    }
    use calamine::Reader;
    let mut book = calamine::open_workbook_auto(path).map_err(|e| format!("Lecture impossible : {e}"))?;
    let mut sheets = Vec::new();
    for name in book.sheet_names() {
        let Ok(range) = book.worksheet_range(&name) else { continue };
        let rows = range
            .rows()
            .take(MAX_ROWS + 1)
            .map(|r| r.iter().take(MAX_COLS).map(cell).collect())
            .collect();
        sheets.push(Sheet { name, rows });
    }
    Ok(Book::Sheets { sheets })
}

/// Open dialog (above the LifeOS window), then read the file chosen.
#[tauri::command]
pub async fn sheet_pick(app: AppHandle) -> Result<Option<Picked>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = app
            .dialog()
            .file()
            .set_title("Importer un tableur")
            .add_filter("Tableurs (CSV, Excel, LibreOffice)", &["csv", "tsv", "txt", "xlsx", "xlsm", "xlsb", "xls", "ods"]);
        if let Some(w) = app.get_webview_window("main") {
            dialog = dialog.set_parent(&w);
        }
        let Some(file) = dialog.blocking_pick_file() else { return Ok(None) };
        let path: PathBuf = file.into_path().map_err(|e| e.to_string())?;
        let book = read_book(&path)?;
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("Tableur").to_string();
        Ok(Some(Picked { path: path.to_string_lossy().into_owned(), name, book }))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// A linked file, read again (refresh).
#[tauri::command]
pub async fn sheet_read(path: String) -> Result<Book, String> {
    tauri::async_runtime::spawn_blocking(move || read_book(Path::new(&path)))
        .await
        .map_err(|e| e.to_string())?
}

fn gsheet_url(url: &str) -> Result<reqwest::Url, String> {
    let u = reqwest::Url::parse(url).map_err(|_| "Lien invalide.".to_string())?;
    if u.scheme() != "https" || u.host_str() != Some("docs.google.com") || !u.path().starts_with("/spreadsheets/d/") {
        return Err("Seuls les liens Google Sheets (docs.google.com/spreadsheets) sont lus.".into());
    }
    Ok(u)
}

/// CSV text of a Google Sheets readable by anyone with the link.
#[tauri::command]
pub async fn sheet_fetch(url: String) -> Result<String, String> {
    let u = gsheet_url(&url)?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let mut res = client.get(u).send().await.map_err(|e| format!("Google Sheets injoignable : {e}"))?;
    let status = res.status();
    let html = res
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|t| t.contains("text/html"));
    if status.as_u16() == 401 || status.as_u16() == 403 || html {
        return Err("Ce Google Sheets n'est pas partagé. Dans Google Sheets : Partager → « Tous les utilisateurs disposant du lien », puis recopie le lien.".into());
    }
    if !status.is_success() {
        return Err(format!("Google Sheets a répondu {status}."));
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
        bytes.extend_from_slice(&chunk);
        if bytes.len() as u64 > MAX_BYTES {
            return Err("Feuille trop grosse (25 Mo au plus).".into());
        }
    }
    Ok(decode_text(&bytes))
}

/// Save dialog, then write the CSV there. Returns the path, or None if cancelled.
#[tauri::command]
pub async fn sheet_save_csv(app: AppHandle, name: String, content: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let clean: String = name.chars().filter(|c| !"/\\:*?\"<>|".contains(*c)).take(60).collect();
        let mut dialog = app
            .dialog()
            .file()
            .set_title("Exporter en CSV")
            .set_file_name(format!("{}.csv", if clean.trim().is_empty() { "tableau" } else { clean.trim() }))
            .add_filter("CSV", &["csv"]);
        if let Some(w) = app.get_webview_window("main") {
            dialog = dialog.set_parent(&w);
        }
        let Some(file) = dialog.blocking_save_file() else { return Ok(None) };
        let mut path: PathBuf = file.into_path().map_err(|e| e.to_string())?;
        if ext_of(&path) != "csv" {
            path.set_extension("csv");
        }
        std::fs::write(&path, content).map_err(|e| e.to_string())?;
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Files saved by file_save in this session: the only ones file_open opens.
static SAVED: std::sync::Mutex<Vec<PathBuf>> = std::sync::Mutex::new(Vec::new());

/// Save dialog, then write the bytes there (PDF of a quote or an invoice).
/// Returns the path, or None if cancelled.
#[tauri::command]
pub async fn file_save(app: AppHandle, name: String, ext: String, data: Vec<u8>) -> Result<Option<String>, String> {
    let ext = ext.to_ascii_lowercase();
    if !["pdf", "csv", "md"].contains(&ext.as_str()) {
        return Err("type de fichier refusé".into());
    }
    if data.len() > 20 * 1024 * 1024 {
        return Err("fichier trop gros".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let clean: String = name.chars().filter(|c| !"/\\:*?\"<>|".contains(*c)).take(80).collect();
        let mut dialog = app
            .dialog()
            .file()
            .set_title("Enregistrer")
            .set_file_name(format!("{}.{ext}", if clean.trim().is_empty() { "document" } else { clean.trim() }))
            .add_filter(ext.to_uppercase(), &[ext.as_str()]);
        if let Some(w) = app.get_webview_window("main") {
            dialog = dialog.set_parent(&w);
        }
        let Some(file) = dialog.blocking_save_file() else { return Ok(None) };
        let mut path: PathBuf = file.into_path().map_err(|e| e.to_string())?;
        if ext_of(&path) != ext {
            path.set_extension(&ext);
        }
        std::fs::write(&path, data).map_err(|e| e.to_string())?;
        if let Ok(mut saved) = SAVED.lock() {
            saved.push(path.clone());
        }
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Open a file saved just before (default app: PDF viewer).
#[tauri::command]
pub fn file_open(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    let known = SAVED.lock().map(|s| s.contains(&p)).unwrap_or(false);
    if !known {
        return Err("fichier inconnu".into());
    }
    tauri_plugin_opener::open_path(&p, None::<&str>).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_windows_csv() {
        assert_eq!(decode_text("Étape;€".as_bytes()), "Étape;€");
        assert_eq!(decode_text(&[0xef, 0xbb, 0xbf, b'a']), "a");
        assert_eq!(decode_text(&[0xc9, b't', 0x80]), "Ét€");
    }

    #[test]
    fn only_google_sheets() {
        assert!(gsheet_url("https://docs.google.com/spreadsheets/d/abc/export?format=csv").is_ok());
        assert!(gsheet_url("https://docs.google.com.evil.fr/spreadsheets/d/abc").is_err());
        assert!(gsheet_url("http://docs.google.com/spreadsheets/d/abc").is_err());
        assert!(gsheet_url("https://docs.google.com/document/d/abc").is_err());
    }

    #[test]
    fn refuses_other_files() {
        assert!(read_book(Path::new("/etc/passwd")).is_err());
        assert!(read_book(Path::new("/home/nobody/x.xlsx")).is_err());
    }

    #[test]
    fn numbers_without_trailing_zero() {
        assert_eq!(number(12.0), "12");
        assert_eq!(number(12.5), "12.5");
    }
}

#[cfg(test)]
mod live {
    /// `SHEET=/path/file.xlsx cargo test --lib sheets::live -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn prints_sheet() {
        let path = std::env::var("SHEET").unwrap();
        match super::read_book(std::path::Path::new(&path)).unwrap() {
            super::Book::Csv { text } => println!("CSV {text:?}"),
            super::Book::Sheets { sheets } => {
                for s in sheets {
                    println!("{} {:?}", s.name, s.rows);
                }
            }
        }
    }
}
