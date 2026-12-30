const { app, BrowserWindow, WebContentsView, ipcMain, shell, dialog, session } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const { createDatabase } = require("./database.cjs");

let mainWindow;
let browserView;
let database;
let browserDownloadHandlerAttached = false;
let autoBackupTimer;
let autoBackupInProgress = false;

function isHttpUrl(value) {
  try { return ["http:", "https:"].includes(new URL(value).protocol); }
  catch { return false; }
}

function openDatabase() {
  const file = path.join(app.getPath("userData"), "database", "taskforge.db");
  try {
    database = createDatabase(file);
    return file;
  } catch (openError) {
    if (!fs.existsSync(file)) throw openError;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const preserved = `${file}.corrupt-${stamp}`;
    fs.renameSync(file, preserved);
    for (const suffix of ["-wal", "-shm"]) {
      const sidecar = file + suffix;
      if (fs.existsSync(sidecar)) fs.renameSync(sidecar, preserved + suffix);
    }
    database = createDatabase(file);
    const backupDir = path.join(app.getPath("userData"), "backups");
    let recoveredFrom = null;
    if (fs.existsSync(backupDir)) {
      const backups = fs.readdirSync(backupDir)
        .filter(name => /\.(db|sqlite|sqlite3)$/i.test(name))
        .map(name => ({ name, modified: fs.statSync(path.join(backupDir, name)).mtimeMs }))
        .sort((a, b) => b.modified - a.modified);
      for (const backup of backups) {
        try {
          const tasks = database.readBackup(path.join(backupDir, backup.name));
          database.replaceAll(tasks);
          recoveredFrom = backup.name;
          break;
        } catch {}
      }
    }
    const detail = recoveredFrom
      ? `The damaged database was preserved as ${path.basename(preserved)}. Your tasks were recovered from ${recoveredFrom}.`
      : `The damaged database was preserved as ${path.basename(preserved)}. No valid automatic backup was found, so TaskForge opened a new empty database. You can still inspect the preserved file in the database folder.`;
    dialog.showErrorBox("TaskForge database recovery", detail);
    return file;
  }
}
function scheduleAutoBackup(delay = 120000) {
  if (autoBackupTimer) clearTimeout(autoBackupTimer);
  autoBackupTimer = setTimeout(() => { void createAutoBackup(); }, delay);
  autoBackupTimer.unref?.();
}

async function createAutoBackup() {
  if (!database) return;
  if (autoBackupInProgress) { scheduleAutoBackup(30000); return; }
  autoBackupInProgress = true;
  try {
    const backupDir = path.join(app.getPath("userData"), "backups");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const destination = path.join(backupDir, `taskforge-auto-${stamp}.db`);
    await database.backup(destination);
    const automatic = fs.readdirSync(backupDir).filter(name => name.startsWith("taskforge-auto-") && name.endsWith(".db")).map(name => ({ name, modified: fs.statSync(path.join(backupDir, name)).mtimeMs })).sort((a, b) => b.modified - a.modified);
    for (const old of automatic.slice(14)) fs.rmSync(path.join(backupDir, old.name), { force: true });
  } catch (error) {
    mainWindow?.webContents.send("taskforge:backup:error", { description: error.message });
  } finally {
    autoBackupInProgress = false;
  }
}
function createBrowserView(initialUrl = null) {
  const browserSession = session.fromPartition("persist:taskforge-browser");
  if (!browserDownloadHandlerAttached) {
    browserSession.on("will-download", (event, item) => {
      item.pause();
      const defaultPath = path.join(app.getPath("downloads"), path.basename(item.getFilename()));
      dialog.showSaveDialog(mainWindow, { title: "Save download", defaultPath }).then(result => {
        if (result.canceled || !result.filePath) item.cancel();
        else { item.setSavePath(result.filePath); item.resume(); }
      }).catch(() => item.cancel());
    });
    browserDownloadHandlerAttached = true;
  }
  browserView = new WebContentsView({
    webPreferences: {
      session: browserSession,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      autoplayPolicy: "user-gesture-required"
    }
  });
  mainWindow.contentView.addChildView(browserView);
  browserView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
  browserView.setVisible(false);
  const contents = browserView.webContents;
  contents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  contents.on("will-navigate", (event, url) => {
    if (!isHttpUrl(url)) event.preventDefault();
  });
  contents.on("will-redirect", (event, url) => {
    if (!isHttpUrl(url)) event.preventDefault();
  });
  contents.on("did-navigate", (_event, url) => mainWindow?.webContents.send("taskforge:browser:navigate", url));
  contents.on("did-navigate-in-page", (_event, url) => mainWindow?.webContents.send("taskforge:browser:navigate", url));
  contents.on("did-fail-load", (_event, code, description, validatedURL, isMainFrame) => {
    if (isMainFrame && code !== -3) mainWindow?.webContents.send("taskforge:browser:error", { code, description, url: validatedURL });
  });
  mainWindow?.webContents.send("taskforge:browser:ready");
  if (initialUrl) contents.loadURL(initialUrl).catch(error => mainWindow?.webContents.send("taskforge:browser:error", { description: error.message }));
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
      sandbox: true
    }
  });

  const appFileUrl = pathToFileURL(path.join(__dirname, "..", "index.html")).href;
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(appFileUrl)) event.preventDefault();
  });
  const ownerWindow = mainWindow;
  mainWindow.on("closed", () => {
    if (browserView && !browserView.webContents.isDestroyed()) browserView.webContents.close();
    if (mainWindow === ownerWindow) { mainWindow = null; browserView = null; }
  });
  mainWindow.loadFile(path.join(__dirname, "..", "index.html")).catch(error => {
    dialog.showErrorBox("TaskForge window failed to load", error.message);
    if (!ownerWindow.isDestroyed()) ownerWindow.close();
  });
}

app.whenReady().then(() => {
  openDatabase();
  scheduleAutoBackup(10000);
  ipcMain.handle("taskforge:db:get-all", () => database.getAll());
  ipcMain.handle("taskforge:db:replace-all", (_event, tasks) => { const result = database.replaceAll(tasks); scheduleAutoBackup(); return result; });
  ipcMain.handle("taskforge:db:get-path", () => path.join(app.getPath("userData"), "database", "taskforge.db"));
  ipcMain.handle("taskforge:open-data-folder", async () => shell.openPath(path.join(app.getPath("userData"), "database")));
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
  ipcMain.handle("taskforge:browser:navigate", async (_event, url) => {
    if (!isHttpUrl(url)) throw new Error("Only HTTP and HTTPS websites can be opened.");
    if (!browserView) createBrowserView(url);
    else await browserView.webContents.loadURL(url);
    return true;
  });
  ipcMain.handle("taskforge:browser:back", () => { if (browserView?.webContents.canGoBack()) browserView.webContents.goBack(); });
  ipcMain.handle("taskforge:browser:forward", () => { if (browserView?.webContents.canGoForward()) browserView.webContents.goForward(); });
  ipcMain.handle("taskforge:browser:reload", () => browserView?.webContents.reload());
  ipcMain.on("taskforge:browser:set-bounds", (event, value) => {
    if (!mainWindow || event.sender !== mainWindow.webContents || !value) return;
    const values = [value.x, value.y, value.width, value.height];
    if (!values.every(Number.isFinite)) return;
    const [contentWidth, contentHeight] = mainWindow.getContentSize();
    const x = Math.max(0, Math.min(Math.round(value.x), contentWidth));
    const y = Math.max(0, Math.min(Math.round(value.y), contentHeight));
    const width = Math.max(0, Math.min(Math.round(value.width), contentWidth - x));
    const height = Math.max(0, Math.min(Math.round(value.height), contentHeight - y));
    if (!value.visible || width < 2 || height < 2) { browserView?.setVisible(false); return; }
    if (!browserView) createBrowserView("https://www.google.com");
    browserView.setBounds({ x, y, width, height });
    browserView.setVisible(true);
  });
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}).catch(error => { dialog.showErrorBox("TaskForge could not start", error.message); app.quit(); });

app.on("before-quit", () => { if (autoBackupTimer) clearTimeout(autoBackupTimer); if (database) { database.close(); database = null; } });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
