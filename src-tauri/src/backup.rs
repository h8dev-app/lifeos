//! Backups of the database and the notes, in `<app data>/backups/<name>/`:
//! - "version": before the migrations of a new app version, files copied
//!   while nothing has the database open yet;
//! - "daily" and "manual": the notes are copied here, and the page writes a
//!   consistent copy of the database with `VACUUM INTO` (works while in use).
//!
//! Only the last backups of each kind are kept.

use std::io;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const DB_FILES: [&str; 3] = ["lifeos.db", "lifeos.db-wal", "lifeos.db-shm"];
const MARKER: &str = "last_version";

fn keep(kind: &str) -> usize {
    match kind {
        "daily" => 7,
        _ => 10,
    }
}

/// Copy a folder, without the sub-folders named in `skip` (the notes trash).
fn copy_dir(src: &Path, dst: &Path, skip: &[&str]) -> io::Result<()> {
    if !src.is_dir() {
        return Ok(());
    }
    std::fs::create_dir_all(dst)?;
    for entry in std::fs::read_dir(src)? {
        let entry = entry?;
        let name = entry.file_name();
        if skip.iter().any(|s| name == *s) {
            continue;
        }
        let path = entry.path();
        if path.is_dir() {
            copy_dir(&path, &dst.join(&name), skip)?;
        } else {
            std::fs::copy(&path, dst.join(&name))?;
        }
    }
    Ok(())
}

/// Keep the `n` newest backups of a kind (names sort by date).
fn prune(root: &Path, kind: &str, n: usize) -> io::Result<()> {
    let suffix = format!("-{kind}");
    let mut names: Vec<String> = std::fs::read_dir(root)?
        .filter_map(|e| e.ok())
        .filter(|e| e.path().is_dir())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|name| name.ends_with(&suffix))
        .collect();
    names.sort();
    let extra = names.len().saturating_sub(n);
    for name in names.into_iter().take(extra) {
        std::fs::remove_dir_all(root.join(name))?;
    }
    Ok(())
}

/// Before the migrations of a new version: copy the database files and the
/// notes, once per version. Returns whether a backup was made.
pub fn before_migrations(dir: &Path, version: &str) -> io::Result<bool> {
    if !dir.join("lifeos.db").exists() {
        return Ok(false); // first start: nothing to save
    }
    let marker = dir.join(MARKER);
    if std::fs::read_to_string(&marker).is_ok_and(|v| v.trim() == version) {
        return Ok(false);
    }
    let unix = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let root = dir.join("backups");
    let out = root.join(format!("{unix:010}-v{version}-version"));
    std::fs::create_dir_all(&out)?;
    for name in DB_FILES {
        let src = dir.join(name);
        if src.exists() {
            std::fs::copy(&src, out.join(name))?;
        }
    }
    copy_dir(&dir.join("notes"), &out.join("notes"), &[".trash"])?;
    prune(&root, "version", keep("version"))?;
    std::fs::write(marker, version)?;
    Ok(true)
}

/// A stamp from the page: local date (and time), digits and dashes only.
fn valid_stamp(s: &str) -> bool {
    !s.is_empty() && s.len() <= 20 && s.bytes().all(|b| b.is_ascii_digit() || b == b'-')
}

fn prepare(dir: &Path, kind: &str, stamp: &str) -> Result<Option<PathBuf>, String> {
    if !matches!(kind, "daily" | "manual") || !valid_stamp(stamp) {
        return Err("sauvegarde invalide".into());
    }
    let root = dir.join("backups");
    let out = root.join(format!("{stamp}-{kind}"));
    if out.exists() {
        if kind == "daily" {
            return Ok(None); // already done today
        }
        std::fs::remove_dir_all(&out).map_err(|e| e.to_string())?;
    }
    std::fs::create_dir_all(&out).map_err(|e| e.to_string())?;
    copy_dir(&dir.join("notes"), &out.join("notes"), &[".trash"]).map_err(|e| e.to_string())?;
    prune(&root, kind, keep(kind)).map_err(|e| e.to_string())?;
    Ok(Some(out.join("lifeos.db")))
}

/// Make a backup folder (notes copied) and return where the page must write
/// the database (`VACUUM INTO`). None: today's daily backup already exists.
#[tauri::command]
pub fn backup_prepare(app: AppHandle, kind: String, stamp: String) -> Result<Option<String>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(prepare(&dir, &kind, &stamp)?.map(|p| p.to_string_lossy().into_owned()))
}

/// Newest backup folder name, if any (shown in Réglages).
#[tauri::command]
pub fn backup_latest(app: AppHandle) -> Option<String> {
    let root = app.path().app_data_dir().ok()?.join("backups");
    let mut dirs: Vec<(SystemTime, String)> = std::fs::read_dir(root)
        .ok()?
        .filter_map(|e| e.ok())
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.file_name().to_string_lossy().into_owned())))
        .collect();
    dirs.sort();
    dirs.pop().map(|(_, name)| name)
}

/// Open the backups folder in the file manager.
#[tauri::command]
pub fn backup_open(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let root = app.path().app_data_dir().map_err(|e| e.to_string())?.join("backups");
    std::fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    app.opener().open_path(root.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("lifeos-backup-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("notes/.trash")).unwrap();
        std::fs::write(dir.join("lifeos.db"), b"db").unwrap();
        std::fs::write(dir.join("notes/a.md"), b"# A").unwrap();
        std::fs::write(dir.join("notes/.trash/old.md"), b"x").unwrap();
        dir
    }

    #[test]
    fn once_per_version_without_the_trash() {
        let dir = temp("version");
        assert!(before_migrations(&dir, "0.22.0").unwrap());
        assert!(!before_migrations(&dir, "0.22.0").unwrap());
        let made: Vec<_> = std::fs::read_dir(dir.join("backups")).unwrap().filter_map(|e| e.ok()).collect();
        assert_eq!(made.len(), 1);
        let out = made[0].path();
        assert!(out.join("lifeos.db").exists());
        assert!(out.join("notes/a.md").exists());
        assert!(!out.join("notes/.trash").exists());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn daily_once_and_pruned() {
        let dir = temp("daily");
        for d in 1..=9 {
            let stamp = format!("2026-12-{d:02}");
            assert!(prepare(&dir, "daily", &stamp).unwrap().is_some());
            assert!(prepare(&dir, "daily", &stamp).unwrap().is_none());
        }
        let n = std::fs::read_dir(dir.join("backups")).unwrap().count();
        assert_eq!(n, 7);
        assert!(!dir.join("backups/2026-12-01-daily").exists());
        assert!(dir.join("backups/2026-12-09-daily").exists());
        assert!(prepare(&dir, "weekly", "2026-12-01").is_err());
        assert!(prepare(&dir, "manual", "../x").is_err());
        let _ = std::fs::remove_dir_all(dir);
    }
}
