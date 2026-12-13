const { contextBridge, ipcRenderer } = require("electron");

if (location.pathname.endsWith("/membership.html") && process.isMainFrame) {
  contextBridge.exposeInMainWorld("membershipLanguage", () => ipcRenderer.invoke("membership-language"));
  contextBridge.exposeInMainWorld("readCatalog", snapshot =>
    ipcRenderer.invoke("membership-catalog", snapshot === true)
  );
}
