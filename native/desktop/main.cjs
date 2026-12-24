"use strict";
const { app, BaseWindow, WebContentsView, session, ipcMain, Menu, dialog } = require("electron");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { HOME, AI, safeURL, addressTarget, isolatedPartition, guestPreferences, defaultSettingsGuide, searchQuery, lookupSearch, canPreviewPage, siteFavicon } = require("./browser-policy.cjs");
const smoke = process.argv.includes("--smoke");
const chromePath = path.join(__dirname,"chrome.html");
const chromeURL = pathToFileURL(chromePath).href;
app.setName("DiamondSite Desktop Pilot");
app.setPath("userData",path.join(app.getPath("appData"),"DiamondSite-Desktop-Pilot" + (smoke?"-Smoke":"")));
const configured = new WeakSet();
let win, chrome, active, nextId=0, message="", searchState=null, previewState=null, liveState=null;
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
    tabs:[...tabs.values()].map(t=>({id:t.id,isPrivate:t.isPrivate,title:t.isPrivate?"Private tab":(t.view.webContents.getTitle()||"New tab").slice(0,120),favicon:t.isPrivate?null:t.favicon})),
    active,url:searchState?.query||wc?.getURL()||"",canBack:!!searchState||wc?.navigationHistory.canGoBack()||false,
    canForward:wc?.navigationHistory.canGoForward()||false,isPrivate:tab?.isPrivate||false,message,search:searchState,preview:previewState,live:!!liveState
  });
}
function layout() {
  if(!win || win.isDestroyed()) return;
  const {width,height}=win.getContentBounds(), headerHeight=108;
  chrome.setBounds({x:0,y:0,width,height:(searchState||previewState)?height:headerHeight});
  const tab=tabs.get(active);
  if(tab){tab.view.setVisible(!searchState&&!previewState);tab.view.setBounds({x:0,y:headerHeight,width,height:Math.max(1,height-headerHeight)});}
}
function select(id) {
  const next=tabs.get(id);
  if(!next || !win || win.isDestroyed()) return false;
  const previous=tabs.get(active);
  if(previous && previous!==next) win.contentView.removeChildView(previous.view);
  if(previous!==next) win.contentView.addChildView(next.view);
  active=id;message="";searchState=null;previewState=null;liveState=null;layout();publish();return true;
}
async function navigate(tab, url) {
  if(!tab || !safeURL(url) || tab.view.webContents.isDestroyed()) return false;
  message="";searchState=null;previewState=null;liveState=null;layout();publish();
  try {
    await tab.view.webContents.loadURL(safeURL(url));
    return true;
  } catch(error) {
    if(tabs.get(tab.id)!==tab) return false;
    if(error.code!=="ERR_ABORTED") message="Site could not load. Check its address, connection, or browser compatibility.";
    publish();return false;
  }
}
async function runSearch(tab,query) {
  if(!tab || tab.isPrivate || smoke || !searchQuery(query))return false;
  const state={query,results:[],loading:true};
  previewState=null;liveState=null;searchState=state;message="Searching DiamondSite…";layout();publish();
  try {
    const results=await lookupSearch(query);
    if(searchState!==state || active!==tab.id)return false;
    state.results=results;state.loading=false;message=results.length?"Select a result to load the website directly.":"No results from DiamondSite.";publish();return true;
  } catch {
    if(searchState===state){state.loading=false;message="DiamondSite search unavailable. Try again or enter a website address.";publish();}
    return false;
  }
}
function newTab({url=null,isPrivate=false,focus=true}={}) {
  const partition=isolatedPartition(isPrivate);
  const ses=session.fromPartition(partition,{cache:!isPrivate});
  configureSiteSession(ses);
  const view = new WebContentsView({webPreferences:guestPreferences(partition)});
  const wc=view.webContents, tab={id:++nextId,isPrivate,view,ses,partition,favicon:null,faviconEpoch:0,faviconKey:""};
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
  wc.on("page-favicon-updated",async(_event,urls)=>{
    // Private tabs stay anonymous in chrome. Never fetch cross-origin favicon URLs.
    if(tab.isPrivate||wc.isDestroyed()||!tabs.has(tab.id))return;
    const pageURL=wc.getURL();
    const key=pageURL+"\n"+JSON.stringify(Array.isArray(urls)?urls.slice(0,4):[]);
    if(tab.faviconKey===key)return;
    tab.faviconKey=key;
    const epoch=++tab.faviconEpoch;
    const icon=await siteFavicon(pageURL,urls,(url,opts)=>ses.fetch(url,opts));
    if(wc.isDestroyed()||!tabs.has(tab.id)||tab.faviconEpoch!==epoch||wc.getURL()!==pageURL)return;
    tab.favicon=icon;publish();
  });
  wc.on("did-start-navigation",details=>{
    if(details.isMainFrame&&!details.isSameDocument){tab.favicon=null;tab.faviconKey="";tab.faviconEpoch++;publish();}
    if(active===tab.id && details.isMainFrame && (previewState||liveState)){previewState=null;liveState=null;message="Allow Live stopped on navigation.";layout();publish();}
  });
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
  win=new BaseWindow({width:1200,height:850,minWidth:750,minHeight:450,title:"DiamondSite Desktop Pilot",show:true});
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
  win.on("hide",()=>{previewState=null;liveState=null;layout();publish();});
  win.on("minimize",()=>{previewState=null;liveState=null;layout();publish();});
  win.on("closed",()=>{
    if(chrome && !chrome.webContents.isDestroyed())chrome.webContents.close();
    for(const tab of tabs.values()) {
      if(!tab.view.webContents.isDestroyed())tab.view.webContents.close({waitForBeforeUnload:false});
      if(tab.isPrivate)void Promise.allSettled([tab.ses.clearStorageData(),tab.ses.clearCache()]);
    }
    tabs.clear();active=null;searchState=null;previewState=null;liveState=null;win=null;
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
    case "back": if(searchState||previewState){searchState=null;previewState=null;layout();publish();return true;} if(wc?.navigationHistory.canGoBack())wc.navigationHistory.goBack();return true;
    case "forward": if(wc?.navigationHistory.canGoForward())wc.navigationHistory.goForward();return true;
    case "reload": if(wc?.getURL()){ /* Reload the active WebContents in place; retain its regular session. */ wc.reload();}return true;
    case "new": newTab({url:HOME});return true;
    case "private": newTab({isPrivate:true});return true;
    case "home": if(!tab?.isPrivate)return navigate(tab,HOME);return false;
    case "ai": if(!tab?.isPrivate){newTab({url:AI});return true;}return false;
    case "select": return Number.isInteger(value)&&select(value);
    case "close": return Number.isInteger(value)&&closeTab(value);
    case "navigate": {
      const url=addressTarget(value);
      if(url)return navigate(tab,url);
      const query=searchQuery(value);
      if(query && !tab?.isPrivate)return runSearch(tab,query);
      message=tab?.isPrivate?"Private tabs accept direct website addresses only; central search is not used.":"Enter a website address or search terms; unsupported schemes are blocked.";publish();return false;
    }
    case "search-open": {
      const result=Number.isInteger(value)?searchState?.results[value]:null;
      if(result && !tab?.isPrivate)return navigate(tab,result.url);
      return false;
    }
    case "live-toggle": {
      if(liveState){liveState=null;previewState=null;message="Allow Live off";layout();publish();return true;}
      if(!tab || smoke || searchState || !win.isVisible() || !canPreviewPage(wc?.getURL(),tab.isPrivate)){
        message="Allow Live unavailable on private tabs, DiamondChat/DiamondSite or sensitive routes.";publish();return false;
      }
      const originalURL=wc.getURL();
      const consent=await dialog.showMessageBox({type:"question",buttons:["Cancel","Allow current website"],defaultId:0,cancelId:0,
        message:"Allow Live for this website tab?",detail:"This enables on-demand current-page capture in this pilot only. No automatic capture or transmission to AI; stop at any time. It ends on navigation, tab switch, minimize or close."});
      if(consent.response!==1||active!==tab.id||wc.isDestroyed()||wc.getURL()!==originalURL||!win.isVisible())return false;
      liveState={tabId:tab.id,url:originalURL};
      message="Allow Live ON • local pilot, not connected to AI vision";publish();return true;
    }
    case "preview": {
      // Local diagnostic on demand. A future DiamondChat question flow must request
      // a fresh frame from this same consent gate and obtain review before sending.
      if(!liveState || !tab || active!==liveState.tabId || liveState.url!==wc?.getURL() || !win.isVisible() ||
         searchState || previewState || !canPreviewPage(wc.getURL(),tab.isPrivate))return false;
      const originalURL=wc.getURL();
      const originalConsent=liveState;
      try {
        let image=await wc.capturePage();
        if(liveState!==originalConsent||active!==tab.id||wc.isDestroyed()||wc.getURL()!==originalURL||image.isEmpty())return false;
        if(image.getSize().width>1200)image=image.resize({width:1200});
        const dataURL=image.toDataURL();
        if(dataURL.length>4_000_000){message="Local preview too large.";publish();return false;}
        previewState={dataURL,title:wc.getTitle().slice(0,200),url:originalURL};message="Allow Live ON • fresh local diagnostic frame, not shared with AI";layout();publish();return true;
      } catch {message="Page preview unavailable.";publish();return false;}
    }
    case "preview-off": previewState=null;message=liveState?"Allow Live ON • local pilot, not connected to AI vision":"";layout();publish();return true;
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
