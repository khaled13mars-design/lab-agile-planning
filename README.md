# TaskForge

TaskForge is a local-first productivity app. The repository now includes a Windows desktop application with a real SQLite database stored on the user's computer, plus an integrated Chromium browser workspace.

## Desktop edition (recommended)

### What it includes

- Native Windows desktop shell powered by Electron
- Existing Kanban board: create, edit, delete, drag, and move tasks
- Priorities, due dates, overdue indicators, search and filters
- Dashboard statistics, dark mode, JSON import/export
- SQLite database stored on the computer's local disk
- Best-effort migration from compatible local IndexedDB data; browser-profile data can be transferred using JSON export/import
- Integrated browser for web search and website navigation, including automatic recognition of typed domain names, persistent sessions and save-location prompts for downloads
- Persistent browser cookies/session partition
- Automatic database creation, automatic SQLite backups 30 seconds after the last task change (retaining the 14 newest automatic copies), manual backups, validated restore, startup recovery from the newest valid backup if the database is damaged, and a shortcut to the database folder
- Automated tests for SQLite persistence across restarts, atomic replacement, invalid task rejection, backup integrity and backup inspection

### Run from source

Requirements: Windows 10/11 x64 and Node.js 24 LTS or newer.

```powershell
npm install
npm test
npm start
```

### Build the Windows installer

```powershell
npm run dist
```

The installer is generated in the `dist` directory. It creates Start Menu and desktop shortcuts and lets the user choose an installation folder.

### Where the database lives

TaskForge creates a real SQLite file in Electron's user-data directory:

`%APPDATA%\taskforge\database\taskforge.db`

Automatic and manual database backups are stored in:

`%APPDATA%\taskforge\backups\`

The desktop renderer cannot access the filesystem or SQLite directly. A restricted preload bridge exposes only the database operations the UI needs. Use **Open data folder** in the app to open the folder containing the active SQLite database on your PC. Use **Backup database** to create a consistent SQLite backup, or **Restore database** to validate and restore a `.db` backup. TaskForge first creates a safety backup of the current database before restoring. If the active database is damaged, the app preserves the damaged file and attempts recovery from the newest valid backup.

### Existing data migration

On first launch, if the SQLite database is empty, TaskForge checks for compatible IndexedDB data available to the desktop origin and imports it, and also checks the legacy localStorage migration key. Browser data stored under a different origin or inside a separate Chrome/Edge profile cannot be read directly by Electron. To move tasks from the hosted web edition, open it in your browser, choose Export, then use Import in TaskForge Desktop. The source browser data is left intact.

## Integrated browser: current scope

The Browser workspace embeds Chromium in an isolated Electron WebContentsView, allowing users to enter a URL or search the web from inside TaskForge. This uses Electron's supported native view architecture rather than Electron's less stable webview tag. Navigation, back, forward and reload are included. Typing a domain such as `example.com` opens that site directly. Optional cloud code is loaded only when cloud sync is configured, so the desktop app does not block startup on a third-party CDN.

This is a browser foundation, not yet a fully autonomous research agent. AI-powered page summarization, extracting structured results from websites, multi-step browser automation, and task creation from research are planned follow-up capabilities. Some websites may block embedded browsers or require opening in the system browser.

## Web edition

The original static web edition remains available by opening `index.html` in a modern browser. In web mode, tasks use IndexedDB in that browser profile. Clearing browser site data can delete that database, so export backups regularly.

Optional Supabase authentication and cloud synchronization remain available for the web edition. They are not required by the desktop edition.

## Project structure

```
.
├── desktop/
│   ├── main.cjs
│   ├── preload.cjs
│   ├── database.cjs
│   ├── database.test.cjs
│   └── README.md
├── index.html
├── styles.css
├── app.js
├── package.json
├── supabase-config.js
├── supabase/schema.sql
└── .github/workflows/pages.yml
```

## Technology

- Electron + Chromium
- Node.js
- SQLite via better-sqlite3
- HTML, CSS and vanilla JavaScript
- Optional Supabase integration for the web edition

## Security notes

- Electron renderer has context isolation and Node integration disabled.
- SQLite and filesystem operations run only in the main process.
- The preload exposes a narrow, explicit IPC API.
- Embedded browser pages do not receive the desktop preload bridge or Node.js access.
- Never add private API keys or service-role credentials to the frontend.

## License

MIT
