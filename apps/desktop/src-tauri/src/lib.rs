use std::fs;

use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_sql::{Migration, MigrationKind};

#[derive(Clone)]
struct DbConfig {
    url: String,
}

#[tauri::command]
fn db_url(config: tauri::State<'_, DbConfig>) -> String {
    config.url.clone()
}

#[tauri::command]
async fn open_projects(window: tauri::WebviewWindow) -> Result<(), String> {
    if window.label() != "main" {
        return Err("请从工位主窗口打开项目管理".into());
    }
    let app = window.app_handle();
    if let Some(projects) = app.get_webview_window("projects") {
        projects.unminimize().map_err(|error| error.to_string())?;
        return projects.set_focus().map_err(|error| error.to_string());
    }
    WebviewWindowBuilder::new(
        app,
        "projects",
        WebviewUrl::App("index.html?workspace=projects".into()),
    )
    .title("工位 · 项目管理")
    .inner_size(1280.0, 850.0)
    .min_inner_size(820.0, 600.0)
    .center()
    .build()
    .map(|_| ())
    .map_err(|error| error.to_string())
}

fn prepare_database(identifier: &str) -> String {
    let dir = dirs::data_local_dir()
        .expect("No local data directory found")
        .join(identifier);

    fs::create_dir_all(&dir).expect("Couldn't create local app data dir");

    format!("sqlite:{}", dir.join("workbench.db").display())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    let identifier = context.config().identifier.clone();
    let database_url = prepare_database(&identifier);

    let migrations = vec![
        Migration {
            version: 1,
            description: "create_todos_table",
            sql: concat!(
                "CREATE TABLE IF NOT EXISTS todos (\n",
                "                    id TEXT PRIMARY KEY NOT NULL,\n",
                "                    title TEXT NOT NULL,\n",
                "                    done INTEGER NOT NULL DEFAULT 0,\n",
                "                    priority TEXT NOT NULL DEFAULT 'normal',\n",
                "                    due TEXT,\n",
                "                    created_at INTEGER NOT NULL,\n",
                "                    updated_at INTEGER NOT NULL,\n",
                "                    completed_at INTEGER,\n",
                "                    sort_order INTEGER NOT NULL DEFAULT 0\n",
                "                  )"
            ),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_notes_table",
            sql: concat!(
                "CREATE TABLE IF NOT EXISTS notes (\n",
                "                    id TEXT PRIMARY KEY NOT NULL,\n",
                "                    title TEXT NOT NULL,\n",
                "                    content TEXT NOT NULL DEFAULT '',\n",
                "                    color TEXT NOT NULL DEFAULT 'violet',\n",
                "                    pinned INTEGER NOT NULL DEFAULT 0,\n",
                "                    created_at INTEGER NOT NULL,\n",
                "                    updated_at INTEGER NOT NULL\n",
                "                  )"
            ),
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .manage(DbConfig {
            url: database_url.clone(),
        })
        .invoke_handler(tauri::generate_handler![db_url, open_projects])
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(&database_url, migrations)
                .build(),
        )
        .run(context)
        .expect("error while running tauri application");
}
