//! SQLite setup: database location and versioned migrations.
//!
//! Queries are written in TypeScript (`src/lib/db/`). Rust only decides
//! where the file lives and which `.sql` migrations to run at load time.

use tauri::{App, Manager};
use tauri_plugin_sql::{Migration, MigrationKind};

/// Connection string given to the SQL plugin, shared with the frontend
/// through the `db_url` command. It must match exactly on both sides,
/// otherwise the migrations would not run.
pub struct DbUrl(pub String);

/// Migrations, in order. Never edit a released migration: add a new file.
fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "init",
            sql: include_str!("../migrations/0001_init.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "seed",
            sql: include_str!("../migrations/0002_seed.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "task_board",
            sql: include_str!("../migrations/0003_task_board.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "agenda",
            sql: include_str!("../migrations/0004_agenda.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "projects",
            sql: include_str!("../migrations/0005_projects.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "home_blocks",
            sql: include_str!("../migrations/0006_home_blocks.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "project_modules",
            sql: include_str!("../migrations/0007_project_modules.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "backlog",
            sql: include_str!("../migrations/0008_backlog.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "story_estimates",
            sql: include_str!("../migrations/0009_story_estimates.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "story_category",
            sql: include_str!("../migrations/0010_story_category.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "binder_exams",
            sql: include_str!("../migrations/0011_binder_exams.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 12,
            description: "finance",
            sql: include_str!("../migrations/0012_finance.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 13,
            description: "habits",
            sql: include_str!("../migrations/0013_habits.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 14,
            description: "tables",
            sql: include_str!("../migrations/0014_tables.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 15,
            description: "goals",
            sql: include_str!("../migrations/0015_goals.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 16,
            description: "goal plan",
            sql: include_str!("../migrations/0016_goal_plan.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 17,
            description: "links",
            sql: include_str!("../migrations/0017_links.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 18,
            description: "pro",
            sql: include_str!("../migrations/0018_pro.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 19,
            description: "work sessions",
            sql: include_str!("../migrations/0019_sessions.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 20,
            description: "ideas",
            sql: include_str!("../migrations/0020_ideas.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 21,
            description: "journal",
            sql: include_str!("../migrations/0021_journal.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 22,
            description: "pro pdf",
            sql: include_str!("../migrations/0022_pro_pdf.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

/// Register the SQL plugin with `lifeos.db` in the app data directory:
/// `%APPDATA%\com.henri.lifeos\` (Windows), `~/.local/share/com.henri.lifeos/` (Linux).
///
/// Only the main process migrates (`main`): screen widgets start at the same
/// time and SQLite gives no lock against two migrators. Before migrating, a
/// new app version first backs the database and the notes up (backup.rs).
pub fn setup(app: &App, main: bool) -> Result<(), Box<dyn std::error::Error>> {
    let dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&dir)?;
    // An absolute path replaces the plugin's default folder (app config dir).
    let url = format!("sqlite:{}", dir.join("lifeos.db").display());

    let mut builder = tauri_plugin_sql::Builder::default();
    if main {
        let version = app.package_info().version.to_string();
        if let Err(e) = crate::backup::before_migrations(&dir, &version) {
            eprintln!("backup before migrations failed: {e}");
        }
        builder = builder.add_migrations(&url, migrations());
    }
    app.handle().plugin(builder.build())?;
    app.manage(DbUrl(url));
    Ok(())
}

#[tauri::command]
pub fn db_url(state: tauri::State<DbUrl>) -> String {
    state.0.clone()
}
