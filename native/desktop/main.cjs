"use strict";
const { app, BaseWindow, WebContentsView, session, ipcMain, Menu } = require("electron");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { HOME, AI, safeURL, addressTarget, isolatedPartition, guestPreferences, defaultSettingsGuide } = require("./browser-policy.cjs");
const smoke = process.argv.includes("--smoke");
const chromePath = path.join(__dirname,"chrome.html");
const chromeURL = pathToFileURL(chromePath).href;
app.setName("DiamondSite Desktop Pilot");
app.setPath("userData",path.join(app.getPath("appData"),"DiamondSite-Desktop-Pilot" + (smoke?"-Smoke":"")));
const configured = new WeakSet();
let win, chrome, active, nextId=0, message="";
const tabs=new Map();
let pendingOSURL=null;
const initialURL=process.argv.map(safeURL).find(Boolean);

function configureSiteSession(ses) {
  if(configured.has(ses)) return;
  configured.add(ses);
  // Explicitly deny requests until real per-origin consent/permission UI is implemented.
  ses.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
  ses.setPermissionCheckHandler(()=>false);
  // Downloads are not supported by this disposable pilot; do not silently save.
  ses.on("will-download",event=>event.preventDefault());
}
function publish() {
  if(!chrome || chrome.webContents.isDestroyed()) return;
  const tab=tabs.get(active);const wc=tab?.view.webContents;
  chrome.webContents.send("diamond:state",{
    tabs:[...tabs.values()].map(t=>({id:t.id,isPrivate:t.isPrivate,title:t.isPrivate?"Private tab":(t.view.webContents.getTitle()||"New tab").slice(0,120)})),
    active,url:wc?.getURL()||"",canBack:wc?.navigationHistory.canGoBack()||false,
    canForward:wc?.navigationHistory.canGoForward()||false,isPrivate:tab?.isPrivate||false,message
  });
}
function layout() {
  if(!win || win.isDestroyed()) return;
  const {width,height}=win.getContentBounds(), headerHeight=108;
  chrome.setBounds({x:0,y:0,width,height:headerHeight});
  const tab=tabs.get(active);
  if(tab) tab.view.setBounds({x:0,y:headerHeight,width,height:Math.max(1,height-headerHeight)});
}
function select(id) {
  const next=tabs.get(id);
  if(!next || !win || win.isDestroyed()) return false;
  const previous=tabs.get(active);
  if(previous && previous!==next) win.contentView.removeChildView(previous.view);
  if(previous!==next) win.contentView.addChildView(next.view);
  active=id;message="";layout();publish();return true;
}
async function navigate(tab, url) {
  if(!tab || !safeURL(url) || tab.view.webContents.isDestroyed()) return false;
  message="";publish();
  try {
    await tab.view.webContents.loadURL(safeURL(url));
    return true;
  } catch(error) {
    if(tabs.get(tab.id)!==tab) return false;
    if(error.code!=="ERR_ABORTED") message="Site could not load. Check its address, connection, or browser compatibility.";
    publish();return false;
  }
}
function newTab({url=null,isPrivate=false,focus=true}={}) {
  const partition=isolatedPartition(isPrivate);
  const ses=session.fromPartition(partition,{cache:!isPrivate});
  configureSiteSession(ses);
  const view = new WebContentsView({webPreferences:guestPreferences(partition)});
  const wc=view.webContents, tab={id:++nextId,isPrivate,view,ses,partition};
  tabs.set(tab.id,tab);
  // No arbitrary protocols, local files or credentials in the address or redirect.
  // Site security policy and Chromium TLS verification are left enabled.
  wc.on("will-navigate",(details,legacyURL)=>{
    if(!safeURL(details.url || legacyURL)) details.preventDefault();
  });
  wc.on("will-redirect",(details,legacyURL,_inPlace,legacyMain)=>{
    const main=details.isMainFrame ?? legacyMain;
    if(main && !safeURL(details.url || legacyURL)) details.preventDefault();
  });
  wc.setWindowOpenHandler(details=>{
    // Keep link-created tabs in the same privacy mode. Script popup / auxiliary windows
    // are intentionally not provided by this early pilot; OAuth popups may need later work.
    if(safeURL(details.url) && ["foreground-tab","background-tab"].includes(details.disposition)) {
      setImmediate(()=>{if(tabs.has(tab.id) && !win.isDestroyed()) newTab({url:details.url,isPrivate:tab.isPrivate,focus:details.disposition!=="background-tab"});});
    }
    return {action:"deny"};
  });
  for(const event of ["did-navigate","did-navigate-in-page","did-stop-loading","page-title-updated","did-finish-load"]) wc.on(event,publish);
  wc.on("render-process-gone",()=>{message="Page process stopped. Reload or close the tab.";publish();});
  if(focus || active==null) select(tab.id);
  if(url) void navigate(tab,url);
  return tab;
}
async function closeTab(id,{replace=true}={}) {
  const tab=tabs.get(id);if(!tab) return false;
  const wasActive=active===id;
  if(wasActive && win && !win.isDestroyed())win.contentView.removeChildView(tab.view);
  tabs.delete(id);
  if(!tab.view.webContents.isDestroyed())tab.view.webContents.close({waitForBeforeUnload:false});
  if(wasActive) {
    active=null;
    if(tabs.size) select([...tabs.keys()].at(-1));
    else if(replace && !win.isDestroyed()) newTab({url:smoke?null:HOME});
  }
  if(tab.isPrivate) {
    // Nonpersisted partition is unique per tab; clear RAM resources after renderer closes.
    await Promise.allSettled([tab.ses.clearStorageData(),tab.ses.clearCache()]);
  }
  publish();return true;
}
function makeWindow({loadHome=true}={}) {
  win=new BaseWindow({width:1200,height:850,minWidth:750,minHeight:450,title:"DiamondSite Desktop Pilot",show:!smoke});
  chrome=new WebContentsView({webPreferences:{
    sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,
    webviewTag:false,preload:path.join(__dirname,"preload.cjs")
  }});
  chrome.webContents.on("will-navigate",event=>event.preventDefault());
  chrome.webContents.on("will-redirect",event=>event.preventDefault());
  chrome.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  win.contentView.addChildView(chrome);
  chrome.webContents.on("did-finish-load",publish);
  void chrome.webContents.loadFile(chromePath);
  win.on("resize",layout);
  win.on("closed",()=>{
    if(chrome && !chrome.webContents.isDestroyed())chrome.webContents.close();
    for(const tab of tabs.values()) {
      if(!tab.view.webContents.isDestroyed())tab.view.webContents.close({waitForBeforeUnload:false});
      if(tab.isPrivate)void Promise.allSettled([tab.ses.clearStorageData(),tab.ses.clearCache()]);
    }
    tabs.clear();active=null;win=null;
  });
  newTab({url:loadHome?(pendingOSURL||initialURL||HOME):null});
  layout();
}
ipcMain.handle("diamond:toolbar",async(event,command,value)=>{
  // Every IPC message must come from the local toolbar's main frame.
  if(!chrome || event.sender!==chrome.webContents || event.senderFrame?.url!==chromeURL || event.senderFrame!==chrome.webContents.mainFrame) return false;
  const tab=tabs.get(active),wc=tab?.view.webContents;
  switch(command) {
    case "state": publish();return true;
    case "back": if(wc?.navigationHistory.canGoBack())wc.navigationHistory.goBack();return true;
    case "forward": if(wc?.navigationHistory.canGoForward())wc.navigationHistory.goForward();return true;
    case "reload": if(wc?.getURL())wc.reload();return true;
    case "new": newTab({url:HOME});return true;
    case "private": newTab({isPrivate:true});return true;
    case "home": if(!tab?.isPrivate)return navigate(tab,HOME);return false;
    case "ai": if(!tab?.isPrivate){newTab({url:AI});return true;}return false;
    case "select": return Number.isInteger(value)&&select(value);
    case "close": return Number.isInteger(value)&&closeTab(value);
    case "navigate": {
      const url=addressTarget(value);
      if(url)return navigate(tab,url);
      message="Use a complete web address or DiamondSite's homepage search. Unsupported URL schemes are blocked.";publish();return false;
    }
    case "default": message=defaultSettingsGuide(process.platform,app.isPackaged);publish();return true;
    default:return false;
  }
});
function handleOSURL(value) {
  const url=safeURL(value);if(!url || smoke)return;
  if(win&&!win.isDestroyed()) {newTab({url});win.show();win.focus();}
  else pendingOSURL=url;
}
if(!smoke) {
  if(!app.requestSingleInstanceLock())app.quit();
  app.on("second-instance",(_event,argv)=>{const url=argv.map(safeURL).find(Boolean);if(url)handleOSURL(url);else if(win)win.focus();});
  app.on("open-url",(event,url)=>{event.preventDefault();handleOSURL(url);});
}
app.whenReady().then(async()=>{
  Menu.setApplicationMenu(null);
  makeWindow({loadHome:!smoke});
  if(smoke) {
    const {runSmoke}=require("./smoke.cjs");
    try {
      await runSmoke({tabs,active:()=>active,newTab,navigate,select,closeTab,window:()=>win,toolbar:()=>chrome});
      console.log("DiamondSite native smoke passed");app.exit(0);
    } catch(error) {console.error(error);app.exit(1);}
  }
});
app.on("activate",()=>{if(!win&&!smoke)makeWindow();});
app.on("window-all-closed",()=>{if(process.platform!=="darwin" || smoke)app.quit();});
