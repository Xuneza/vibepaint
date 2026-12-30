const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  call: (key, arg) => ipcRenderer.invoke("editor", key, arg),
  closing: (fn) => ipcRenderer.on("close", () => fn()),
});
