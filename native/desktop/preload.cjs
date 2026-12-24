"use strict";
const {contextBridge,ipcRenderer}=require("electron");
// Only the bundled local chrome receives this tightly scoped API. Sites receive no preload.
contextBridge.exposeInMainWorld("diamondToolbar",Object.freeze({
  command:(name,value)=>ipcRenderer.invoke("diamond:toolbar",name,value),
  onState:(listener)=>{ipcRenderer.on("diamond:state",(_event,state)=>listener(state));}
}));
