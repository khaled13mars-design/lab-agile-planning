const { app, BrowserWindow, ipcMain, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const Database = require("better-sqlite3");

let mainWindow;
let db;

function openDatabase() {
  const directory = path.join(app.getPath("userData"), "database");
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, "taskforge.db");
  db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS tasks_updated_at_idx ON tasks(updated_at);
  `);
  return file;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: "#101827",
    title: "TaskForge",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true
    }
  });

  mainWindow.webContents.on("will-attach-webview", (event, webPreferences, params) => {
    if (!String(params.src || "").startsWith("https://") && !String(params.src || "").startsWith("http://")) {
      event.preventDefault();
      return;
    }
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    webPreferences.webSecurity = true;
    webPreferences.allowRunningInsecureContent = false;
  });

  mainWindow.webContents.on("did-attach-webview", (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://") || url.startsWith("http://")) shell.openExternal(url);
      return { action: "deny" };
    });
    contents.on("will-navigate", (event, url) => {
      if (!url.startsWith("https://") && !url.startsWith("http://")) event.preventDefault();
    });
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://") || url.startsWith("http://")) shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file://")) event.preventDefault();
  });

  mainWindow.loadFile(path.join(__dirname, "..", "index.html"));
}

app.whenReady().then(() => {
  openDatabase();

  ipcMain.handle("taskforge:db:get-all", () =>
    db.prepare("SELECT payload FROM tasks ORDER BY updated_at DESC")
      .all()
      .map(row => JSON.parse(row.payload))
  );

  ipcMain.handle("taskforge:db:replace-all", (_event, tasks) => {
    if (!Array.isArray(tasks)) throw new TypeError("Tasks must be an array.");
    const insert = db.prepare(
      "INSERT INTO tasks (id, payload, updated_at) VALUES (?, ?, ?) " +
      "ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at"
    );
    const removeMissing = db.prepare(
      tasks.length
        ? `DELETE FROM tasks WHERE id NOT IN (${tasks.map(() => "?").join(",")})`
        : "DELETE FROM tasks"
    );
    const transaction = db.transaction(items => {
      for (const task of items) {
        if (!task || typeof task.id !== "string" || typeof task.title !== "string") continue;
        insert.run(task.id, JSON.stringify(task), task.updatedAt || task.createdAt || new Date().toISOString());
      }
      removeMissing.run(...(tasks.length ? tasks.map(task => task.id) : []));
    });
    transaction(tasks);
    return { count: db.prepare("SELECT COUNT(*) AS count FROM tasks").get().count };
  });

  ipcMain.handle("taskforge:db:get-path", () => path.join(app.getPath("userData"), "database", "taskforge.db"));

  ipcMain.handle("taskforge:db:backup", async () => {
    const backupDir = path.join(app.getPath("userData"), "backups");
    fs.mkdirSync(backupDir, { recursive: true });
    db.pragma("wal_checkpoint(TRUNCATE)");
    const destination = path.join(backupDir, `taskforge-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
    fs.copyFileSync(path.join(app.getPath("userData"), "database", "taskforge.db"), destination);
    return destination;
  });

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("before-quit", () => {
  if (db) { db.pragma("wal_checkpoint(TRUNCATE)"); db.close(); db = null; }
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
