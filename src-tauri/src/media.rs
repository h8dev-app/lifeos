//! What the media players play (Spotify, Deezer, a browser tab…), read from
//! MPRIS: the D-Bus interface Linux media players expose on the session bus
//! (`org.mpris.MediaPlayer2.*`). Lists the players with their track, and
//! sends play/pause, next, previous and seek to one of them.
//!
//! Covers: `mpris:artUrl` is a local file (browsers write one) or an https
//! URL (Spotify: its own image server). The page only shows `data:` images,
//! so Rust reads or downloads the cover, checks it is an image and returns a
//! data URL. Nothing else leaves the computer.

use serde::Serialize;

const PREFIX: &str = "org.mpris.MediaPlayer2.";

#[derive(Serialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct MediaPlayer {
    /// D-Bus name, e.g. `org.mpris.MediaPlayer2.spotify`.
    bus: String,
    /// Name the player gives itself ("Spotify", "Mozilla Firefox").
    identity: String,
    /// Its .desktop file name ("spotify", "firefox"), may be empty.
    desktop: String,
    /// "Playing", "Paused" or "Stopped".
    status: String,
    title: String,
    artists: Vec<String>,
    album: String,
    art_url: String,
    /// Page or file played (browsers), may be empty.
    url: String,
    track_id: String,
    /// Microseconds, 0 when unknown.
    length_us: i64,
    position_us: i64,
    rate: f64,
    can_next: bool,
    can_previous: bool,
    can_play: bool,
    can_pause: bool,
    can_seek: bool,
}

#[cfg(target_os = "linux")]
mod bus {
    use super::{MediaPlayer, PREFIX};
    use std::collections::HashMap;
    use std::sync::Mutex;
    use std::time::Duration;
    use zbus::blocking::Connection;
    use zbus::zvariant::{ObjectPath, OwnedValue, Value};

    const PATH: &str = "/org/mpris/MediaPlayer2";

    fn es(e: impl std::fmt::Display) -> String {
        e.to_string()
    }

    /// One session bus connection, made again after a failure.
    static CONN: Mutex<Option<Connection>> = Mutex::new(None);

    /// A player that hangs must not block LifeOS: short method timeout.
    fn conn() -> Result<Connection, String> {
        let mut slot = CONN.lock().map_err(es)?;
        if let Some(c) = slot.as_ref() {
            return Ok(c.clone());
        }
        let c = zbus::blocking::connection::Builder::session()
            .map_err(es)?
            .method_timeout(Duration::from_millis(800))
            .build()
            .map_err(es)?;
        *slot = Some(c.clone());
        Ok(c)
    }

    /// Forget a broken connection: the next call makes a new one.
    fn drop_conn() {
        if let Ok(mut slot) = CONN.lock() {
            *slot = None;
        }
    }

    fn inner<'a, 'b>(v: &'b Value<'a>) -> &'b Value<'a> {
        match v {
            Value::Value(b) => inner(b),
            v => v,
        }
    }
    fn text(v: &Value) -> Option<String> {
        match inner(v) {
            Value::Str(s) => Some(s.to_string()),
            Value::ObjectPath(p) => Some(p.as_str().to_string()),
            _ => None,
        }
    }
    fn texts(v: &Value) -> Vec<String> {
        match inner(v) {
            Value::Array(a) => a.iter().filter_map(text).collect(),
            other => text(other).into_iter().collect(),
        }
    }
    fn int(v: &Value) -> Option<i64> {
        match *inner(v) {
            Value::I64(n) => Some(n),
            Value::U64(n) => i64::try_from(n).ok(),
            Value::I32(n) => Some(n.into()),
            Value::U32(n) => Some(n.into()),
            Value::I16(n) => Some(n.into()),
            Value::U16(n) => Some(n.into()),
            Value::U8(n) => Some(n.into()),
            Value::F64(f) if f.is_finite() => Some(f as i64),
            _ => None,
        }
    }
    fn float(v: &Value) -> Option<f64> {
        match *inner(v) {
            Value::F64(f) => Some(f),
            _ => int(v).map(|n| n as f64),
        }
    }
    fn flag(v: &Value) -> Option<bool> {
        match *inner(v) {
            Value::Bool(b) => Some(b),
            _ => None,
        }
    }

    fn get_all(c: &Connection, bus: &str, iface: &str) -> Result<HashMap<String, OwnedValue>, String> {
        let m = c
            .call_method(Some(bus), PATH, Some("org.freedesktop.DBus.Properties"), "GetAll", &(iface,))
            .map_err(es)?;
        m.body().deserialize::<HashMap<String, OwnedValue>>().map_err(es)
    }

    fn read(c: &Connection, bus: &str) -> Result<MediaPlayer, String> {
        let p = get_all(c, bus, "org.mpris.MediaPlayer2.Player")?;
        let root = get_all(c, bus, "org.mpris.MediaPlayer2").unwrap_or_default();
        let s = |m: &HashMap<String, OwnedValue>, k: &str| m.get(k).and_then(|v| text(v)).unwrap_or_default();
        let b = |k: &str| p.get(k).and_then(|v| flag(v)).unwrap_or(false);
        let mut out = MediaPlayer {
            bus: bus.to_string(),
            identity: s(&root, "Identity"),
            desktop: s(&root, "DesktopEntry"),
            status: s(&p, "PlaybackStatus"),
            position_us: p.get("Position").and_then(|v| int(v)).unwrap_or(0),
            rate: p.get("Rate").and_then(|v| float(v)).unwrap_or(1.0),
            can_next: b("CanGoNext"),
            can_previous: b("CanGoPrevious"),
            can_play: b("CanPlay"),
            can_pause: b("CanPause"),
            can_seek: b("CanSeek"),
            ..Default::default()
        };
        if let Some(Value::Dict(d)) = p.get("Metadata").map(|v| inner(v)) {
            for (k, v) in d.iter() {
                match text(k).as_deref() {
                    Some("xesam:title") => out.title = text(v).unwrap_or_default(),
                    Some("xesam:artist") => out.artists = texts(v),
                    Some("xesam:album") => out.album = text(v).unwrap_or_default(),
                    Some("mpris:artUrl") => out.art_url = text(v).unwrap_or_default(),
                    Some("xesam:url") => out.url = text(v).unwrap_or_default(),
                    Some("mpris:trackid") => out.track_id = text(v).unwrap_or_default(),
                    Some("mpris:length") => out.length_us = int(v).unwrap_or(0).max(0),
                    _ => {}
                }
            }
        }
        Ok(out)
    }

    pub fn players() -> Result<Vec<MediaPlayer>, String> {
        let c = conn()?;
        let names = match zbus::blocking::fdo::DBusProxy::new(&c).and_then(|p| p.list_names().map_err(Into::into)) {
            Ok(n) => n,
            Err(e) => {
                drop_conn();
                return Err(es(e));
            }
        };
        Ok(names
            .iter()
            .map(|n| n.as_str())
            .filter(|n| n.starts_with(PREFIX))
            .filter_map(|n| read(&c, n).ok())
            .collect())
    }

    pub fn control(bus: &str, action: &str, track_id: Option<String>, position_us: Option<i64>) -> Result<(), String> {
        let c = conn()?;
        let iface = Some("org.mpris.MediaPlayer2.Player");
        let r = match action {
            "PlayPause" | "Next" | "Previous" => c.call_method(Some(bus), PATH, iface, action, &()),
            "SetPosition" => {
                let path = ObjectPath::try_from(track_id.unwrap_or_default()).map_err(es)?;
                c.call_method(Some(bus), PATH, iface, action, &(path, position_us.unwrap_or(0).max(0)))
            }
            _ => return Err(format!("action inconnue : {action}")),
        };
        r.map(|_| ()).map_err(es)
    }
}

#[tauri::command]
pub async fn media_players() -> Result<Vec<MediaPlayer>, String> {
    #[cfg(target_os = "linux")]
    {
        tauri::async_runtime::spawn_blocking(bus::players).await.map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "linux"))]
    {
        Ok(Vec::new())
    }
}

#[tauri::command]
pub async fn media_control(
    bus: String,
    action: String,
    track_id: Option<String>,
    position_us: Option<i64>,
) -> Result<(), String> {
    if !bus.starts_with(PREFIX) || bus.len() > 255 {
        return Err("lecteur invalide".into());
    }
    #[cfg(target_os = "linux")]
    {
        tauri::async_runtime::spawn_blocking(move || bus::control(&bus, &action, track_id, position_us))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (action, track_id, position_us);
        Err("lecteurs non pris en charge sur ce système".into())
    }
}

// ---------------------------------------------------------------- covers

const MAX_ART: usize = 4 * 1024 * 1024;

/// Image type from the first bytes; None when it is not a usual image.
fn image_mime(b: &[u8]) -> Option<&'static str> {
    if b.starts_with(&[0x89, b'P', b'N', b'G']) {
        Some("image/png")
    } else if b.starts_with(&[0xff, 0xd8, 0xff]) {
        Some("image/jpeg")
    } else if b.starts_with(b"GIF8") {
        Some("image/gif")
    } else if b.len() > 12 && b.starts_with(b"RIFF") && &b[8..12] == b"WEBP" {
        Some("image/webp")
    } else {
        None
    }
}

fn data_url(bytes: &[u8]) -> Option<String> {
    use base64::Engine;
    let mime = image_mime(bytes)?;
    Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

async fn fetch_art(url: &str) -> Result<Option<String>, String> {
    if url.starts_with("file://") {
        let path = crate::wallpaper::uri_to_path(url).ok_or("chemin invalide")?;
        let bytes = tauri::async_runtime::spawn_blocking(move || -> Result<Vec<u8>, String> {
            let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;
            if !meta.is_file() || meta.len() as usize > MAX_ART {
                return Err("pochette trop grande".into());
            }
            std::fs::read(&path).map_err(|e| e.to_string())
        })
        .await
        .map_err(|e| e.to_string())??;
        return Ok(data_url(&bytes));
    }
    if !url.starts_with("https://") {
        return Ok(None);
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(6))
        .build()
        .map_err(|e| e.to_string())?;
    let mut res = client.get(url).send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Ok(None);
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
        bytes.extend_from_slice(&chunk);
        if bytes.len() > MAX_ART {
            return Err("pochette trop grande".into());
        }
    }
    Ok(data_url(&bytes))
}

/// The cover at `url` (from a player's `mpris:artUrl`) as a data URL, or
/// None. The last few covers stay in memory: the page asks again on every
/// refresh.
#[tauri::command]
pub async fn media_art(url: String) -> Result<Option<String>, String> {
    use std::sync::Mutex;
    static CACHE: Mutex<Vec<(String, Option<String>)>> = Mutex::new(Vec::new());
    if url.len() > 4096 {
        return Ok(None);
    }
    if let Some((_, v)) = CACHE.lock().map_err(|e| e.to_string())?.iter().find(|(u, _)| *u == url) {
        return Ok(v.clone());
    }
    let v = fetch_art(&url).await.unwrap_or(None);
    let mut cache = CACHE.lock().map_err(|e| e.to_string())?;
    cache.retain(|(u, _)| *u != url);
    cache.push((url, v.clone()));
    if cache.len() > 6 {
        cache.remove(0);
    }
    Ok(v)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_images() {
        assert_eq!(image_mime(&[0x89, b'P', b'N', b'G', 1]), Some("image/png"));
        assert_eq!(image_mime(&[0xff, 0xd8, 0xff, 0xe0]), Some("image/jpeg"));
        assert_eq!(image_mime(b"RIFF\0\0\0\0WEBPVP8 "), Some("image/webp"));
        assert_eq!(image_mime(b"-----BEGIN OPENSSH"), None);
        assert_eq!(image_mime(b"<svg"), None);
    }

    #[test]
    fn data_url_only_for_images() {
        assert!(data_url(&[0xff, 0xd8, 0xff, 0xe0]).unwrap().starts_with("data:image/jpeg;base64,"));
        assert_eq!(data_url(b"secret"), None);
    }
}

#[cfg(all(test, target_os = "linux"))]
mod live {
    /// `cargo test --lib media::live -- --ignored --nocapture` with a player running.
    #[test]
    #[ignore]
    fn prints_players() {
        println!("{:#?}", super::bus::players());
    }

    /// With `fake_mpris.py spotify …` running: play/pause and seek reach it.
    #[test]
    #[ignore]
    fn controls_fake_player() {
        let bus = "org.mpris.MediaPlayer2.spotify";
        let status = || super::bus::players().unwrap().into_iter().find(|p| p.bus == bus).unwrap().status;
        let before = status();
        super::bus::control(bus, "PlayPause", None, None).unwrap();
        assert_ne!(status(), before);
        super::bus::control(bus, "SetPosition", Some("/fake/track/0".into()), Some(5_000_000)).unwrap();
        assert!(super::bus::control(bus, "Quit", None, None).is_err());
    }
}
