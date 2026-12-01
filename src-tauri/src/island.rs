//! Island notifications: reminders shown at the top centre of every screen,
//! like the iPhone Dynamic Island, also while the overlay is hidden.
//!
//! They live in their own `lifeos --island` process, for the same reason as
//! the screen widgets (widgets.rs): on a GNOME Wayland session only XWayland
//! lets a window choose its place and stay above everything. Each screen gets
//! one small transparent window, unmanaged by the window manager
//! (override-redirect: above full-screen windows, never takes the focus).
//!
//! The main process writes one JSON note per line on the island's stdin; the
//! island shows it on every screen. End of stdin (LifeOS quit) ends it.

use std::io::{BufRead, Write};
use std::process::{ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

/// `lifeos --island`: run as the notification process.
pub const ISLAND_FLAG: &str = "--island";
/// Window size (logical pixels): room for the expanded pill and its shadow.
const WIDTH: f64 = 480.0;
const HEIGHT: f64 = 150.0;
/// Gap between the top of the screen and the window.
const TOP: f64 = 4.0;
/// A window that starts late (first note) still gets the notes of this delay.
const BACKLOG: Duration = Duration::from_secs(20);

pub fn island_arg(args: &[String]) -> bool {
    args.iter().any(|a| a == ISLAND_FLAG)
}

/// XWayland is needed to place windows (and present on an X11 session).
fn x11_available() -> bool {
    cfg!(target_os = "linux") && std::env::var_os("DISPLAY").is_some()
}

// ------------------------------------------------------------ main process

/// The running island process: its stdin.
#[derive(Default)]
pub struct Island(Mutex<Option<ChildStdin>>);

fn spawn_island() -> Result<ChildStdin, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let mut cmd = Command::new(exe);
    cmd.arg(ISLAND_FLAG).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null());
    if std::env::var_os("WAYLAND_DISPLAY").is_some() {
        cmd.env("GDK_BACKEND", "x11");
    }
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let stdin = child.stdin.take().ok_or("stdin indisponible")?;
    // Reap it when it ends.
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(stdin)
}

/// Show a note on every screen (starts the island process when needed).
/// Fails when no window can be placed: the page then uses a system notification.
#[tauri::command]
pub fn island_notify(state: tauri::State<Island>, note: serde_json::Value) -> Result<(), String> {
    if !x11_available() {
        return Err("îlot indisponible (pas de XWayland)".into());
    }
    let line = serde_json::to_string(&note).map_err(|e| e.to_string())?;
    let mut running = state.0.lock().unwrap();
    // A second try after restarting the process if it was gone (broken pipe).
    for _ in 0..2 {
        if running.is_none() {
            *running = Some(spawn_island()?);
        }
        let stdin = running.as_mut().unwrap();
        if writeln!(stdin, "{line}").and_then(|_| stdin.flush()).is_ok() {
            return Ok(());
        }
        *running = None;
    }
    Err("îlot injoignable".into())
}

// --------------------------------------------------------- island process

static READY: AtomicBool = AtomicBool::new(false);
/** Last sign of life of the page (a note, a change of the clickable area). */
static ACTIVE_AT: Mutex<Option<Instant>> = Mutex::new(None);
/// Shown windows with no sign of life for this long are hidden (page stuck or crashed).
const STUCK: Duration = Duration::from_secs(40);

fn alive() {
    *ACTIVE_AT.lock().unwrap() = Some(Instant::now());
}
/// Recent notes, for windows whose page was not loaded yet when they came.
static RECENT: Mutex<Vec<(Instant, serde_json::Value)>> = Mutex::new(Vec::new());

/// One window per screen, at its top centre; windows of unplugged screens go.
fn sync_windows(app: &AppHandle) {
    let monitors = app.available_monitors().unwrap_or_default();
    for (i, m) in monitors.iter().enumerate() {
        let scale = m.scale_factor();
        let (pos, size) = (m.position(), m.size());
        let x = pos.x as f64 / scale + (size.width as f64 / scale - WIDTH) / 2.0;
        let y = pos.y as f64 / scale + TOP;
        let label = format!("island-{i}");
        if let Some(w) = app.get_webview_window(&label) {
            let _ = w.set_position(tauri::LogicalPosition::new(x, y));
            continue;
        }
        let built = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
            .title("LifeOS · notification")
            .inner_size(WIDTH, HEIGHT)
            .position(x, y)
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .visible_on_all_workspaces(true)
            .resizable(false)
            .focused(false)
            .visible(false)
            .build();
        if let Ok(w) = built {
            unmanaged(&w);
        }
    }
    for w in app.webview_windows().into_values() {
        let idx = w.label().strip_prefix("island-").and_then(|n| n.parse::<usize>().ok());
        if idx.is_some_and(|n| n >= monitors.len()) {
            let _ = w.destroy();
        }
    }
}

/// Override-redirect: the window manager leaves it alone (exact place, above
/// full-screen windows, no focus, no animation), like a tooltip. Clicks go
/// through it until the page says where the pill is (`island_hit`).
#[cfg(target_os = "linux")]
fn unmanaged(w: &tauri::WebviewWindow) {
    use gtk::prelude::*;
    if let Ok(gw) = w.gtk_window() {
        gw.realize();
        if let Some(gdk_window) = gw.window() {
            gdk_window.set_override_redirect(true);
        }
    }
    set_hit(w, 0, 0, 0, 0);
}

#[cfg(not(target_os = "linux"))]
fn unmanaged(_w: &tauri::WebviewWindow) {}

/// Only this rectangle of the window takes clicks (empty: none). The rest
/// lets them through to what is below (the GNOME clock, a browser tab…).
#[cfg(target_os = "linux")]
fn set_hit(w: &tauri::WebviewWindow, x: i32, y: i32, width: i32, height: i32) {
    use gtk::prelude::*;
    if let Ok(gw) = w.gtk_window() {
        if let Some(gdk_window) = gw.window() {
            let region = if width > 0 && height > 0 {
                gtk::cairo::Region::create_rectangle(&gtk::cairo::RectangleInt::new(x, y, width, height))
            } else {
                gtk::cairo::Region::create()
            };
            gdk_window.input_shape_combine_region(&region, 0, 0);
        }
    }
}

#[cfg(not(target_os = "linux"))]
fn set_hit(_w: &tauri::WebviewWindow, _x: i32, _y: i32, _width: i32, _height: i32) {}

/// The pill's rectangle in this window (logical pixels); 0 × 0 when folded away.
#[tauri::command]
pub fn island_hit(window: tauri::WebviewWindow, x: i32, y: i32, width: i32, height: i32) {
    alive();
    set_hit(&window, x, y, width, height);
}

/// A note came from the main process: show it on every screen.
fn deliver(app: &AppHandle, line: &str) {
    let Ok(note) = serde_json::from_str::<serde_json::Value>(line) else { return };
    sync_windows(app);
    {
        let mut recent = RECENT.lock().unwrap();
        recent.retain(|(t, _)| t.elapsed() < BACKLOG);
        recent.push((Instant::now(), note.clone()));
    }
    alive();
    for w in app.webview_windows().into_values() {
        let _ = w.show();
    }
    if READY.load(Ordering::Relaxed) {
        let _ = app.emit("island://note", note);
    }
}

/// Called by each island page once loaded: the notes it may have missed.
#[tauri::command]
pub fn island_ready() -> Vec<serde_json::Value> {
    READY.store(true, Ordering::Relaxed);
    let recent = RECENT.lock().unwrap();
    recent.iter().filter(|(t, _)| t.elapsed() < BACKLOG).map(|(_, n)| n.clone()).collect()
}

/// Nothing left to show in this window: hide it (it lets clicks through again).
#[tauri::command]
pub fn island_hide(window: tauri::WebviewWindow) {
    set_hit(&window, 0, 0, 0, 0);
    let _ = window.hide();
}

/// Close this note on every screen (clicked or closed on one of them).
#[tauri::command]
pub fn island_dismiss(app: AppHandle, id: String) {
    let _ = app.emit("island://dismiss", id);
}

/// Listen to the main process. Windows are made with the first note.
pub fn setup_island(app: &tauri::App) {
    // Safety net: windows left shown by a stuck page are hidden.
    let watcher = app.handle().clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(5));
        let stale = ACTIVE_AT.lock().unwrap().is_some_and(|t| t.elapsed() > STUCK);
        if stale {
            *ACTIVE_AT.lock().unwrap() = None;
            let h = watcher.clone();
            let _ = watcher.run_on_main_thread(move || {
                for w in h.webview_windows().into_values() {
                    set_hit(&w, 0, 0, 0, 0);
                    let _ = w.hide();
                }
            });
        }
    });
    let handle = app.handle().clone();
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines() {
            let Ok(line) = line else { break };
            let h = handle.clone();
            let _ = handle.run_on_main_thread(move || deliver(&h, &line));
        }
        // stdin closed: LifeOS quit.
        handle.exit(0);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_island_flag() {
        let args = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(island_arg(&args(&["lifeos", "--island"])));
        assert!(!island_arg(&args(&["lifeos", "--widget", "clock"])));
    }
}
