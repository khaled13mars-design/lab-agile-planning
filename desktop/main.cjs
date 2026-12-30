const { app, BrowserWindow, ipcMain, shell, dialog } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createDatabase } = require("./database.cjs");

let mainWindow;
let database;

function isHttpUrl(value) {
  try { return ["http:", "https:"].includes(new URL(value).protocol); }
  catch { return false; }
}

function openDatabase() {
  const file = path.join(app.getPath("userData"), "database", "taskforge.db");
  database = createDatabase(file);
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
    if (!isHttpUrl(String(params.src || ""))) {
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
      if (isHttpUrl(url)) shell.openExternal(url);
      return { action: "deny" };
    });
    contents.on("will-navigate", (event, url) => {
      if (!isHttpUrl(url)) event.preventDefault();
    });
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (isHttpUrl(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  const appFileUrl = pathToFileURL(path.join(__dirname, "..", "index.html")).href;
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(appFileUrl)) event.preventDefault();
  });

  mainWindow.loadFile(path.join(__dirname, "..", "index.html"));
}

app.whenReady().then(() => {
  openDatabase();

  ipcMain.handle("taskforge:db:get-all", () => database.getAll());
  ipcMain.handle("taskforge:db:replace-all", (_event, tasks) => database.replaceAll(tasks));
  ipcMain.handle("taskforge:db:get-path", () => path.join(app.getPath("userData"), "database", "taskforge.db"));
  ipcMain.handle("taskforge:open-data-folder", async () => shell.openPath(app.getPath("userData")));
  ipcMain.handle("taskforge:db:backup", async () => {
    const backupDir = path.join(app.getPath("userData"), "backups");
    const destination = path.join(backupDir, `taskforge-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
    return database.backup(destination);
  });

  ipcMain.handle("taskforge:db:restore", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Restore TaskForge database",
      properties: ["openFile"],
      filters: [{ name: "TaskForge SQLite backup", extensions: ["db", "sqlite", "sqlite3"] }]
    });
    if (result.canceled || !result.filePaths[0]) return null;
    return database.readBackup(result.filePaths[0]);
  });
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("before-quit", () => {
  if (database) { database.close(); database = null; }
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
