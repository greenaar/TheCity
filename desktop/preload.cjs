// [Desktop] The address page gets one single function; the page of a server gets nothing.
const { contextBridge, ipcRenderer } = require("electron");
if (location.protocol === "file:") contextBridge.exposeInMainWorld("thecity", { connect: (url) => ipcRenderer.invoke("connect", url) });
