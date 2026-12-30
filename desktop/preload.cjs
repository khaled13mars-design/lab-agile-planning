const { contextBridge, ipcRenderer } = require("electron");

const subscribe = (channel, callback) => {
  if (typeof callback !== "function") return () => {};
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld("taskforge", Object.freeze({
  platform: process.platform,
  db: Object.freeze({
    getAll: () => ipcRenderer.invoke("taskforge:db:get-all"),
    replaceAll: tasks => ipcRenderer.invoke("taskforge:db:replace-all", tasks),
    getPath: () => ipcRenderer.invoke("taskforge:db:get-path"),
    backup: () => ipcRenderer.invoke("taskforge:db:backup"),
    restore: () => ipcRenderer.invoke("taskforge:db:restore"),
    openDataFolder: () => ipcRenderer.invoke("taskforge:open-data-folder"),
    onBackupError: callback => subscribe("taskforge:backup:error", callback)
  }),
  browser: Object.freeze({
    navigate: url => ipcRenderer.invoke("taskforge:browser:navigate", url),
    back: () => ipcRenderer.invoke("taskforge:browser:back"),
    forward: () => ipcRenderer.invoke("taskforge:browser:forward"),
    reload: () => ipcRenderer.invoke("taskforge:browser:reload"),
    setBounds: bounds => ipcRenderer.send("taskforge:browser:set-bounds", bounds),
    onNavigate: callback => subscribe("taskforge:browser:navigate", callback),
    onError: callback => subscribe("taskforge:browser:error", callback),
    onReady: callback => subscribe("taskforge:browser:ready", callback)
  })
}));
