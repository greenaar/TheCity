// [Desktop] Our own pages (address, question) get two functions. The page of a server gets only a working prompt(): Electron has none, and the game asks for the god password with it.
const { contextBridge, ipcRenderer } = require("electron");
if (location.protocol === "file:") contextBridge.exposeInMainWorld("thecity", { connect: (url) => ipcRenderer.invoke("connect", url), answer: (v) => ipcRenderer.send("answer", v) });
else contextBridge.executeInMainWorld({ func: (ask) => { window.prompt = (text = "") => ask(String(text)); }, args: [(text) => ipcRenderer.sendSync("prompt", text)] });
