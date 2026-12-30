const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("taskforge", Object.freeze({
  platform: process.platform,
  db: Object.freeze({
    getAll: () => ipcRenderer.invoke("taskforge:db:get-all"),
    replaceAll: tasks => ipcRenderer.invoke("taskforge:db:replace-all", tasks),
    getPath: () => ipcRenderer.invoke("taskforge:db:get-path"),
    backup: () => ipcRenderer.invoke("taskforge:db:backup"),
    restore: () => ipcRenderer.invoke("taskforge:db:restore"),
    openDataFolder: () => ipcRenderer.invoke("taskforge:open-data-folder")
  })
}));
