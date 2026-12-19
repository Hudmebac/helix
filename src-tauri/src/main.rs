#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::time::Duration;
use tauri::webview::PageLoadEvent;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

fn main() {
    // `HELIX.exe --smoke` loads the game in a hidden window, writes a marker file
    // and exits, so the installed app can be checked without opening a window.
    let smoke = std::env::args().any(|arg| arg == "--smoke");

    tauri::Builder::default()
        .setup(move |app| {
            let mut builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("HELIX")
                .inner_size(1280.0, 800.0)
                .min_inner_size(960.0, 600.0)
                .resizable(true)
                .center()
                .visible(!smoke);

            if smoke {
                builder = builder.on_page_load(move |window, payload| {
                    if let PageLoadEvent::Finished = payload.event() {
                        let marker = std::env::temp_dir().join("helix-smoke.txt");
                        let _ = std::fs::write(&marker, format!("loaded {}", payload.url()));
                        window.app_handle().exit(0);
                    }
                });
            }

            builder.build()?;

            if smoke {
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(20));
                    let marker = std::env::temp_dir().join("helix-smoke.txt");
                    let _ = std::fs::write(&marker, "timeout");
                    std::process::exit(1);
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running HELIX");
}
