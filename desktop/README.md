# TaskForge Desktop

TaskForge Desktop wraps the existing TaskForge interface in Electron and stores task records in a real SQLite database on the computer.

## Requirements

- Windows 10/11 x64
- Node.js 24 LTS or newer
- npm

## Run from source

From the repository root:

```powershell
npm install
npm test
npm start
```

`npm test` rebuilds the SQLite native module for Node.js before running the database tests. `npm start` and `npm run dist` rebuild it for the Electron runtime so the native ABI always matches the process that loads it.

## Build the Windows installer

```powershell
npm run dist
```

The NSIS installer is written to `dist/TaskForge Setup 2.0.0.exe` (the exact filename follows the package version).

## Local database

The database is created automatically at:

`%APPDATA%\taskforge\database\taskforge.db`

The application uses SQLite through the desktop main process. The renderer never receives filesystem or SQLite access; it receives a narrow API through the isolated preload script.

Automatic backups are created 30 seconds after the last task change, and the 14 newest automatic copies are retained. Manual backups are also stored here:


`%APPDATA%\taskforge\backups\`

## Existing browser data migration

On first desktop launch, TaskForge checks the previous TaskForge IndexedDB database and imports its tasks into SQLite if the new SQLite database is empty. The old browser data is not deleted by this migration. The desktop also checks the legacy TaskForge localStorage key. Data in a separate Chrome or Edge profile must be moved using JSON export/import.

Use **Backup database** to create a consistent SQLite backup. **Restore database** opens a file picker, checks SQLite integrity and TaskForge task records, creates a safety backup of the current database, then restores the selected backup. At startup, if the active database is damaged, TaskForge preserves the damaged file and attempts recovery from the newest valid backup. **Open data folder** opens the database directory directly.

## Integrated browser

The Browser workspace embeds Chromium using Electron's WebContentsView API, positioned over a DOM placeholder and isolated in its own persistent session. It is isolated from the desktop Node.js process and uses a persistent browser partition. Downloads open a native save dialog. Some websites may block embedded browsing or require opening in the system browser.

## Current scope and limitations

- Tasks are stored in SQLite on this computer.
- The integrated browser can navigate and search the web.
- Search results are displayed as ordinary web pages; automatic AI research, page extraction, cross-site automation, and autonomous actions are not included in this first desktop foundation.
- Supabase remains an optional feature for the existing web build; it is not required for local desktop task storage.
