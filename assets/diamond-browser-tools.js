/* DiamondSite-owned browser tools. No account/server writes. Native browser
   controls and third-party frames cannot expose their private device data. */
(()=>{
"use strict";
const KEYS={favorites:"diamondsite-favorites",history:"diamondsite-history-v1",downloads:"diamondsite-downloads-v1",extensions:"diamondsite-tools-v1",theme:"diamondsite-theme-v1",prefs:"diamondsite-browser-prefs-v1",backgroundImage:"diamondsite-custom-background-v1"};
const FEATURES={
  split:{name:"Split screen",description:"Two independently navigable website panes."},
  find:{name:"Find on page",description:"Find text in the DiamondSite-owned page."},
  apps:{name:"DIAMOND app shortcuts",description:"Open real DIAMOND ecosystem websites."},
  screenshot:{name:"Screen capture",description:"Save a screenshot after your device's capture chooser grants access."},
  "bookmark-copy":{name:"Copy bookmark links",description:"Add a Copy bookmark links command to your Favorites manager.",optional:true}
};
const $=id=>document.getElementById(id);
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||"null")??fallback}catch{return fallback}};
const write=(key,data)=>{try{localStorage.setItem(key,JSON.stringify(data));if(key===KEYS.favorites)queueMicrotask(syncFavoritesBar);return true}catch{return false}};
const list=key=>{const value=read(key,[]);return Array.isArray(value)?value:[]};
const safe=value=>{try{const u=new URL(value);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:""}catch{return ""}};
const mode=()=>document.body.classList.contains("browser-mode")?"website":document.body.classList.contains("browser-search-mode")?"search":"home";
const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
let dialog,heading,content,notice,theme="dark",returnFocus=null;
const liveFiles=new Map();
function message(msg){if(notice)notice.textContent=msg}
function btn(text,fn,options={}){const b=make("button",text,options.cls);b.type="button";b.disabled=Boolean(options.disabled);b.addEventListener("click",fn);return b}
function add(node,parent=content){parent.append(node);return node}
function help(text){return add(make("p",text,"browser-tools-help"))}
function row(title,detail){const r=make("div",undefined,"browser-tools-row"),description=make("div",undefined,"browser-tools-row-copy");description.append(make("strong",title));if(detail)description.append(make("small",detail));r.append(description);const actions=make("div",undefined,"browser-tools-actions");r.append(actions);add(r);return actions}
function actionRow(text,fn,options={}){return add(btn(text,fn,options))}
function prepare(){
 if(dialog)return;
 dialog=make("dialog",undefined,"diamond-browser-tools");dialog.id="diamondBrowserTools";dialog.setAttribute("aria-labelledby","diamondBrowserToolsTitle");
 const head=make("div",undefined,"browser-tools-head");heading=make("h2");heading.id="diamondBrowserToolsTitle";const close=btn("×",()=>closeDialog());close.setAttribute("aria-label","Close browser tools");head.append(heading,close);
 content=make("div",undefined,"browser-tools-content");notice=make("p",undefined,"browser-tools-notice");notice.setAttribute("role","status");notice.setAttribute("aria-live","polite");dialog.append(head,content,notice);document.body.append(dialog);
 dialog.addEventListener("close",()=>{returnFocus?.focus({preventScroll:true});returnFocus=null});
 dialog.addEventListener("cancel",event=>{event.preventDefault();closeDialog()});
}
function show(title,render){
 prepare();if(!dialog.open)returnFocus=document.activeElement;
 heading.textContent=title;content.replaceChildren();notice.textContent="";
 if(!dialog.open){if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","")}
 render();return true;
}
function closeDialog(){if(!dialog)return;if(typeof dialog.close==="function"&&dialog.open)dialog.close();else dialog.removeAttribute("open")}
function current(){
 try{const t=activeTab(),e=t?.history?.[t.index];if(e?.type==="website"&&t?.url){const url=safe(e?.originalUrl||t.url);return url?{type:"website",title:String(t.title||url).slice(0,200),url}:null}
 if(e?.type==="search"&&e?.query)return {type:"search",title:String(e.query).slice(0,180)+" – Search",query:String(e.query).slice(0,180),kind:String(e.kind||"web")};
 }catch{}return null;
}
function keyOf(e){return e?.type==="search"?"search:"+e.kind+":"+e.query:e?.url?"url:"+e.url:""}
function recordCurrent(){
 const e=current();if(!e)return;
 const prefs=getPrefs();if(prefs.history==="off")return;const cutoff=prefs.history==="7"?Date.now()-7*86400000:prefs.history==="30"?Date.now()-30*86400000:0;const old=list(KEYS.history).filter(item=>!cutoff||item.time>=cutoff),key=keyOf(e);
 syncFavoritesBar();if(old[0]&&keyOf(old[0])===key)return;
 write(KEYS.history,[{...e,time:Date.now(),id:String(Date.now())+"-"+Math.random().toString(36).slice(2,8)},...old].slice(0,300));
}
function openEntry(e){
 closeDialog();
 if(e.type==="search"&&e.query){input.value=String(e.query);kind=["web","news","images","videos","maps","shopping","ai"].includes(e.kind)?e.kind:"web";document.querySelectorAll(".tab").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.kind===kind)));runSearch(input.value);return}
 const url=safe(e.url);if(url)openInDiamondBrowser(url,e.title||new URL(url).hostname);
}
function addCurrentFavorite(){
 const e=current();if(!e)return false;const old=list(KEYS.favorites);if(old.some(x=>keyOf(x)===keyOf(e)))return false;write(KEYS.favorites,[...old,{...e,time:Date.now()}].slice(0,300));return true;
}
function moveFavorite(key,index){const data=list(KEYS.favorites),from=data.findIndex(e=>keyOf(e)===key);if(from<0)return;const [entry]=data.splice(from,1);data.splice(Math.max(0,Math.min(index,data.length)),0,entry);write(KEYS.favorites,data);syncFavoritesBar()}
function favoriteView(){return show("Favorites",()=>{
 const currentPage=current(),data=list(KEYS.favorites);help("Bookmarks are saved on this device. Pinned live tabs stay in this browser session and survive a regular reload.");
 actionRow("Add current page or search",()=>{const added=addCurrentFavorite();favoriteView();message(added?"Saved to favorites.":"Already in your favorites.")},{disabled:!currentPage});
 const active=typeof activeTab==="function"?activeTab():null;
 if(active)actionRow(active.pinned?"Unpin active tab":"Pin active tab",()=>{setBrowserTabPinned(active.id,!active.pinned);favoriteView()});
 const pinned=typeof browserTabs!=="undefined"?browserTabs.filter(t=>t.pinned):[];
 if(pinned.length){add(make("h3","Pinned tabs","browser-tools-settings-heading"));pinned.forEach((t,index)=>{const a=row(t.title||"New tab",t.group||"Active browser session");a.append(btn("Open",()=>{closeDialog();switchBrowserTab(t.id)}),btn("Unpin",()=>{setBrowserTabPinned(t.id,false);favoriteView()}),btn("Move left",()=>{reorderBrowserTabSubset(String(t.id),index-1,true);favoriteView()},{disabled:index===0}),btn("Move right",()=>{reorderBrowserTabSubset(String(t.id),index+1,true);favoriteView()},{disabled:index===pinned.length-1}))})}
 add(make("h3","Saved bookmarks","browser-tools-settings-heading"));
 if(available("bookmark-copy"))actionRow("Copy bookmark links",async()=>{const text=data.map(e=>e.url||("Search: "+e.query)).join("\\n");if(!text){message("No bookmarks to copy.");return}try{await navigator.clipboard.writeText(text);message("Bookmark links copied.")}catch{const field=make("textarea");field.value=text;field.readOnly=true;add(field);field.select();message("Select Copy using your device menu.")}});
 if(!data.length)help("No saved favorites yet.");
 data.forEach((e,index)=>{const a=row(e.title||e.url,e.type==="search"?e.query:e.url);a.append(btn("Open",()=>openEntry(e)),btn("Remove",()=>{write(KEYS.favorites,list(KEYS.favorites).filter((_,i)=>i!==index));favoriteView()}),btn("Move left",()=>{moveFavorite(keyOf(e),index-1);favoriteView()},{disabled:index===0}),btn("Move right",()=>{moveFavorite(keyOf(e),index+1);favoriteView()},{disabled:index===data.length-1}))});
})}
function historyView(){return show("Browsing history",()=>{
 const days=getPrefs().history,cutoff=days==="7"?Date.now()-7*86400000:days==="30"?Date.now()-30*86400000:0;const data=list(KEYS.history).filter(item=>!cutoff||item.time>=cutoff);help("Regular DiamondSite browsing only, recorded locally on this device. InPrivate browsing and AI conversations are not recorded here.");
 actionRow("Clear browsing history…",()=>clearView(["history"]));
 if(!data.length)help("No browsing history recorded.");
 data.forEach(e=>{const a=row(e.title||e.url,(e.type==="search"?e.query:e.url)+" · "+new Date(e.time).toLocaleString());a.append(btn("Reopen",()=>openEntry(e)),btn("Remove",()=>{write(KEYS.history,list(KEYS.history).filter(x=>x.id!==e.id));historyView()}))});
})}
function saveBlob(blob,filename,kind,extra={}){
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;a.style.display="none";document.body.append(a);a.click();a.remove();
 const e={id:String(Date.now())+"-"+Math.random().toString(36).slice(2,7),filename,kind,time:Date.now(),size:blob.size,state:"Save requested",...extra};
 liveFiles.set(e.id,{url,blob});while(liveFiles.size>20){const id=liveFiles.keys().next().value;URL.revokeObjectURL(liveFiles.get(id).url);liveFiles.delete(id)}
 write(KEYS.downloads,[e,...list(KEYS.downloads)].slice(0,100));return e;
}
function downloadText(text,filename,kind){const value=String(text);return saveBlob(new Blob([value],{type:"text/plain;charset=utf-8"}),filename,kind,value.length<=25000?{text:value}:{})}
function ownedPageText(){if(mode()==="website")return "";const node=document.querySelector("main");if(!node)return "";return [...node.querySelectorAll("h1,h2,h3,p,.result > a,.result-site small")].filter(el=>el.getClientRects().length&&!el.closest("#browserShell,video,audio,iframe,.home-cinema-viewer")).map(el=>el.innerText.trim()).filter(Boolean).join("\n\n").slice(0,100000)}
function downloadView(){return show("Downloads",()=>{
 help("These are files explicitly created by DiamondSite. We cannot inspect Safari, Chrome, or Edge's downloads or confirm where your device saved a file. Open the device's Downloads area for publisher-provided files.");
 const e=current();
 actionRow("Save current page link (.txt)",()=>{if(!e)return;downloadText(e.type==="website"?e.url:"Search: "+e.query+"\nhttps://diamondsite.pages.dev/", "diamondsite-link.txt","Page link");downloadView();message("Your device was asked to save the file.")},{disabled:!e});
 actionRow("Save visible DiamondSite text (.txt)",()=>{const value=ownedPageText();if(!value){message("No DiamondSite-owned visible text is available here.");return}downloadText(value,"diamondsite-page.txt","Visible page text");downloadView();message("Your device was asked to save the file.")},{disabled:mode()==="website"});
 actionRow("Export bookmarks (.json)",()=>{const value=JSON.stringify(list(KEYS.favorites),null,2);saveBlob(new Blob([value],{type:"application/json"}),"diamondsite-bookmarks.json","Bookmarks",value.length<=25000?{text:value}:{});downloadView();message("Bookmark export initiated.")});
 actionRow("Capture screenshot…",captureView);
 add(make("h3","Download history","browser-tools-settings-heading"));const entries=list(KEYS.downloads);if(!entries.length)help("No DiamondSite-initiated downloads yet. Save a link, text file, bookmarks, or screenshot above to begin.");
 entries.forEach(item=>{const a=row(item.filename,item.kind+" · "+item.state+" · "+Math.ceil(item.size/1024)+" KB · "+new Date(item.time).toLocaleString());const live=liveFiles.get(item.id);if(live&&["Screenshot","Page link","Visible page text","Bookmarks"].includes(item.kind)){const preview=make("a","Open preview ↗","browser-tools-link");preview.href=live.url;preview.target="_blank";preview.rel="noopener noreferrer";a.append(preview)}else if(item.text){a.append(btn("Open preview ↗",()=>{const blob=new Blob([item.text],{type:item.filename.endsWith(".json")?"application/json":"text/plain"}),url=URL.createObjectURL(blob),preview=make("a");preview.href=url;preview.target="_blank";preview.rel="noopener noreferrer";document.body.append(preview);preview.click();preview.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}))}if(item.text)a.append(btn("Save again",()=>{const type=item.filename.endsWith(".json")?"application/json":"text/plain";saveBlob(new Blob([item.text],{type}),item.filename,item.kind,{text:item.text});downloadView()}));a.append(btn("Remove record",()=>{const live=liveFiles.get(item.id);if(live){URL.revokeObjectURL(live.url);liveFiles.delete(item.id)}write(KEYS.downloads,list(KEYS.downloads).filter(x=>x.id!==item.id));downloadView()}))});
 help("Removing a record does not delete the downloaded file from your device.");
})}
function featureState(){const value=read(KEYS.extensions,{});return value&&typeof value==="object"?value:{}}
function featureStatus(action){return featureState()[action]||(FEATURES[action]?.optional?"not-added":"enabled")}
function available(action){return !FEATURES[action]||featureStatus(action)==="enabled"}
function syncTools(){for(const [id] of Object.entries(FEATURES)){const e=document.querySelector('[data-browser-action="'+id+'"]');if(e){e.disabled=!available(id);e.title=e.disabled?"Enable this DIAMOND tool in Extensions.":""}}}
let extensionSearch="",extensionFilter="all";
function extensionView(){return show("DIAMOND tools & extensions",()=>{
 help("Find and add supported DiamondSite tools. These are real built-in features, not native Safari, Chrome, or Edge extensions.");
 const search=make("input");search.type="search";search.placeholder="Search extensions…";search.setAttribute("aria-label","Search extensions");search.value=extensionSearch;add(search);
 const filters=make("div",undefined,"browser-tools-actions");for(const [value,label] of [["all","All tools"],["installed","Installed"],["available","Add tools"]]){const b=btn(label,()=>{extensionFilter=value;extensionView()});b.setAttribute("aria-pressed",String(extensionFilter===value));filters.append(b)}add(filters);
 const grid=make("div");add(grid);
 function renderRegistry(){grid.replaceChildren();let count=0;for(const [id,feature] of Object.entries(FEATURES)){const state=featureStatus(id),added=state!=="removed"&&state!=="not-added";if(extensionFilter==="installed"&&!added||extensionFilter==="available"&&added||extensionSearch&&!((feature.name+" "+feature.description).toLowerCase().includes(extensionSearch.toLowerCase())))continue;count++;
 const r=make("div",undefined,"browser-tools-row"),copy=make("div",undefined,"browser-tools-row-copy");copy.append(make("strong",feature.name),make("small",feature.description+" · "+(added?state:"Not added")));const actions=make("div",undefined,"browser-tools-actions");r.append(copy,actions);grid.append(r);
 actions.append(btn(!added?"Add":state==="enabled"?"Disable":"Enable",()=>setFeature(id,state==="enabled"?"disabled":"enabled")));if(added)actions.append(btn("Remove",()=>setFeature(id,"removed")));
 }if(!count)grid.append(make("p","No matching tools. Try another search or filter.","browser-tools-help"))}
 search.addEventListener("input",()=>{extensionSearch=search.value;renderRegistry()});renderRegistry();
 help("Native extensions are managed in your device browser’s extension settings. DiamondSite cannot install arbitrary native extensions or connect an unverified extension.");
})}
function setFeature(id,value){const state=featureState();state[id]=value;write(KEYS.extensions,state);syncTools();extensionView()}
function clearView(defaults=[]){return show("Clear DiamondSite browsing data",()=>{
 help("Only selected local DiamondSite browsing data will be removed. This does not delete your DIAMOND account, AI memories, conversations, passwords, external cookies, downloaded files, or device browser history.");
 const options=[["history","Browsing history"],["favorites","Favorites"],["downloads","Download records (not actual files)"],["extensions","Local tool preferences"],["session","Current browsing tabs and session"]];
 const selections=new Map();
 for(const [id,label] of options){const el=make("label",undefined,"browser-tools-checkbox"),check=make("input");check.type="checkbox";check.checked=defaults.includes(id);el.append(check,document.createTextNode(label));add(el);selections.set(id,check)}
 const agree=make("label",undefined,"browser-tools-checkbox"),box=make("input");box.type="checkbox";agree.append(box,document.createTextNode("I understand the selected local data will be removed."));add(agree);
 const confirmButton=btn("Clear selected data",()=>{if(!box.checked)return;for(const [id,check] of selections){if(!check.checked)continue;if(id==="session"){if(typeof resetBrowserWorkspace==="function")resetBrowserWorkspace()}else {if(id==="downloads"){for(const file of liveFiles.values())URL.revokeObjectURL(file.url);liveFiles.clear()}localStorage.removeItem(KEYS[id])}}syncTools();syncFavoritesBar();closeDialog();browserNotice("Selected DiamondSite browsing data cleared.")},{cls:"browser-tools-danger",disabled:true});add(confirmButton);
 const update=()=>{confirmButton.disabled=!box.checked||![...selections.values()].some(x=>x.checked)};box.addEventListener("change",update);for(const check of selections.values())check.addEventListener("change",update);
 actionRow("Cancel",closeDialog);
})}
function newWindowView(privateWindow){return show(privateWindow?"New InPrivate window":"New window",()=>{
 help(privateWindow?"The separate DIAMOND InPrivate page has no account, chat, saved history or local browsing storage. Public providers and your network can retain independent records. Native incognito is controlled by your device browser, not DiamondSite.":"Open another independent DiamondSite browsing window or browser tab. Your device decides how new windows are displayed.");
 const link=make("a",privateWindow?"Open InPrivate window ↗":"Open new window ↗","browser-tools-link");link.href=privateWindow?"/private.html":"/";link.target="_blank";link.rel="noopener noreferrer";link.addEventListener("click",closeDialog);add(link);
})}
function passwordView(){return show("Password manager",()=>{
 help("DiamondSite does not store, display or read passwords. Use your device's secure password manager or the website's own sign-in screen.");
 help(/iPhone|iPad|iPod/i.test(navigator.userAgent)?"On iPhone or iPad, open the Passwords app or Settings → Passwords (depending on iOS version).":/Chrome/i.test(navigator.userAgent)?"In Chrome, open its menu → Passwords and autofill → Google Password Manager. In Edge, use Settings → Profiles → Passwords.":"Open your browser’s Settings → Passwords or your system password manager.");
})}
function safeView(){return show("Page security",()=>{
 const e=current(),url=e?.url?new URL(e.url):new URL(location.href);help("Address: "+url.origin);
 help(url.protocol==="https:"?"This URL uses HTTPS encryption for its connection. HTTPS does not guarantee that the site is legitimate or free of scams/malware.":"This URL is not HTTPS. Avoid entering private information.");
 help("DiamondSite cannot independently inspect every third-party frame or certify that a website is safe. Do not enter credentials if you are unsure of the address.");
 if(e?.url){const a=make("a","Open publisher in original browser ↗","browser-tools-link");a.href=e.url;a.target="_blank";a.rel="noopener noreferrer";add(a)}
})}
function printView(){return show("Print",()=>{
 if(mode()==="website"){help("External pages control their own printing. Open the original site to print it using your device browser.");const e=current();if(e?.url){const a=make("a","Open original site ↗","browser-tools-link");a.href=e.url;a.target="_blank";a.rel="noopener noreferrer";add(a)}}
 else{help("Print the DiamondSite-owned page using your device print dialog.");actionRow("Print this page…",()=>{closeDialog();window.print()})}
})}
function findView(){return show("Find on page",()=>{
 if(mode()==="website"){help("DiamondSite cannot read text inside third-party frames. Use the external site's own Find command in the original browser.");const e=current();if(e?.url){const a=make("a","Open original site ↗","browser-tools-link");a.href=e.url;a.target="_blank";a.rel="noopener noreferrer";add(a)}return}
 help("Search visible DiamondSite page text.");const field=make("input");field.placeholder="Find text…";field.setAttribute("aria-label","Find text on page");add(field);
 actionRow("Find next",()=>{const q=field.value.trim();if(!q)return;const root=document.querySelector("main"),walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>{const p=n.parentElement;return p&&!p.closest("#browserShell,script,style")&&p.getClientRects().length?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT}});let n;while((n=walker.nextNode())){const i=n.textContent.toLowerCase().indexOf(q.toLowerCase());if(i===-1)continue;const range=document.createRange();range.setStart(n,i);range.setEnd(n,i+q.length);closeDialog();const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);n.parentElement.scrollIntoView({block:"center",behavior:"smooth"});return}message("No matching visible text.")});
})}
function shareView(){return show("Share page",()=>{
 const e=current(),url=e?.url||location.origin+(e?.type==="search"?"/":"");help(e?.type==="search"?"Share DiamondSite or copy the current search phrase; the query is not placed in a shared URL.":"Share this address using your device's share sheet or copy it.");
 const field=make("input");field.readOnly=true;field.value=e?.type==="search"?e.query:url;field.setAttribute("aria-label","Share address or search");add(field);
 if(navigator.share)actionRow("Open device share sheet",()=>navigator.share(e?.type==="search"?{text:e.query,url}:{title:e?.title||"DiamondSite",url}).catch(()=>message("Sharing was canceled or unavailable.")));
 actionRow("Copy",async()=>{try{await navigator.clipboard.writeText(field.value);message("Copied.")}catch{field.focus();field.select();message("Select Copy using your device menu.")}});
})}
function captureView(){return show("Screenshot",()=>{
 help("Choose a screen, tab or window in your device's capture dialog. DiamondSite will save one image from the source you explicitly authorize, then immediately stop sharing. Do not capture private information unnecessarily.");
 if(!navigator.mediaDevices?.getDisplayMedia){help("This browser does not expose screen capture to web apps. Use your device screenshot controls instead.");return}
 actionRow("Choose screen and save screenshot…",async()=>{let stream;try{stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});const video=document.createElement("video");video.muted=true;video.srcObject=stream;await video.play();const canvas=document.createElement("canvas");canvas.width=video.videoWidth;canvas.height=video.videoHeight;if(!canvas.width||!canvas.height)throw Error("capture unavailable");canvas.getContext("2d").drawImage(video,0,0);const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));if(!blob)throw Error("capture unavailable");saveBlob(blob,"diamondsite-screenshot-"+Date.now()+".png","Screenshot");message("Screenshot save requested. Your device controls where it is stored.")}catch{message("Screen capture was canceled, unavailable or blocked.")}finally{stream?.getTracks().forEach(t=>t.stop())}});
})}
function castView(){return show("Cast media",()=>{
 help("Casting is available only for an eligible DiamondSite-owned media player when the device provides a remote playback chooser. Third-party frames control their own cast features.");
 const video=[...document.querySelectorAll("video")].find(v=>!v.paused&&!v.ended);
 if(video?.remote?.prompt)actionRow("Choose remote playback device",()=>video.remote.prompt().catch(()=>message("No compatible device selected or playback unsupported.")));
 else if(video?.webkitShowPlaybackTargetPicker)actionRow("Choose AirPlay device",()=>{try{video.webkitShowPlaybackTargetPicker()}catch{message("AirPlay is not available.")}});
 else help("No supported active player/cast chooser is available. Use your device browser's Cast or Screen Mirroring controls.");
})}
function applyTheme(value,save=true){theme=["dark","white","auto"].includes(value)?value:"dark";const light=theme==="white"||(theme==="auto"&&matchMedia("(prefers-color-scheme:light)").matches);document.documentElement.dataset.theme=light?"light":"dark";document.documentElement.dataset.themePreference=theme;document.documentElement.style.colorScheme=light?"light":"dark";if(save)write(KEYS.theme,theme)}
const DEFAULT_PREFS={accent:"champagne",brightness:"dim",layout:"normal",font:"normal",startup:"restore",history:"30",hideNews:false,hideTopics:false,hideCinema:false,hideDrama:false,hideDiscover:false,motion:false,zoom:100,background:"live",liveBackground:"diamond"};
function getPrefs(){const saved=document.body.classList.contains("browser-private-mode")?{}:read(KEYS.prefs,{});const result={...DEFAULT_PREFS,...(saved&&typeof saved==="object"?saved:{})};if(result.liveBackground==="abstract"||!["diamond","weather","news"].includes(result.liveBackground))result.liveBackground="diamond";return result}
function applyPrefs(prefs=getPrefs()){
 const root=document.documentElement;
 for(const key of ["accent","brightness","layout","font"])root.dataset[key]=String(prefs[key]);
 for(const key of ["hideNews","hideTopics","hideCinema","hideDrama","hideDiscover"])root.dataset[key]=String(Boolean(prefs[key]));
 document.body.classList.toggle("diamond-fewer-motion",Boolean(prefs.motion));
 applyHomeBackground(prefs);
 if(Number.isFinite(Number(prefs.zoom)))document.documentElement.style.zoom=Math.min(200,Math.max(50,Number(prefs.zoom)))+"%";
 syncFavoritesBar();
}
function savePref(key,value){const prefs=getPrefs();if(document.body.classList.contains("browser-private-mode"))return prefs;prefs[key]=value;if(!write(KEYS.prefs,prefs))message("This browser could not save the setting. It is applied for the current page only.");applyPrefs(prefs);return prefs}
const BG_MODES=["black","pink","green","live","custom"],LIVE_BG=["diamond","weather","news"];let newsTimer=null,newsObserver=null,newsIndex=0,newsKey="",backgroundMedia,backgroundCredit;
function localBackgroundImage(){const value=read(KEYS.backgroundImage,"");return typeof value==="string"&&value.length<=1800000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value)?value:""}
function bgParts(){const backdrop=$("homeWeatherBackdrop"),local=$("homeLocalPanel");if(!backdrop||!local)return false;if(!backgroundMedia){backgroundMedia=make("img");backgroundMedia.id="homeCustomBackgroundImage";backgroundMedia.alt="";backgroundMedia.referrerPolicy="no-referrer";backgroundMedia.hidden=true;backdrop.append(backgroundMedia);backgroundCredit=make("div",undefined,"home-background-credit");backgroundCredit.id="homeBackgroundCredit";backgroundCredit.hidden=true;local.append(backgroundCredit)}return true}
function newsItems(auto=false){return [...document.querySelectorAll("#newsFeed .news-item")].map(a=>{const image=a.querySelector("img"),title=a.querySelector(".news-copy strong")?.textContent,source=a.querySelector(".news-copy small")?.textContent,url=safe(a.href);let img="";try{const u=new URL(image?.currentSrc||image?.src||"");if(u.protocol==="https:"&&/\.(?:jpe?g|png|webp|avif)$/i.test(u.pathname)&&(!auto||image?.complete&&image.naturalWidth>0))img=u.href}catch{}return url&&title&&source?{title,source,url,img}:null}).filter(Boolean)}
function activeNews(){const root=document.documentElement;return root.dataset.background==="live"&&(root.dataset.liveBackground==="news"||root.dataset.liveBackground==="diamond"&&root.dataset.diamondScene==="news")&&mode()==="home"&&!document.hidden&&!document.body.classList.contains("browser-private-mode")}
function renderNewsBackground(advance=false){if(!bgParts()||!activeNews())return;const auto=document.documentElement.dataset.liveBackground==="diamond";const items=newsItems(auto),photoItems=items.filter(x=>x.img),pool=photoItems.length?photoItems:items;if(advance&&pool.length)newsIndex=(newsIndex+1)%pool.length;const item=pool[newsIndex%Math.max(1,pool.length)];backgroundCredit.hidden=false;backgroundCredit.replaceChildren();const label=make("small",item?(auto?"Diamond · News background · ":"News background · ")+item.source:"News background · Waiting for current publisher headlines");backgroundCredit.append(label);if(!item){backgroundMedia.hidden=true;backgroundMedia.removeAttribute("src");newsKey="";return}const link=make("a",item.title);link.href=item.url;link.title=item.title;link.addEventListener("click",e=>{e.preventDefault();if(typeof openExternalWebsite==="function")openExternalWebsite(item.url,item.title)});backgroundCredit.append(link);if(!item.img){backgroundCredit.append(make("small","No publisher photo available."));backgroundMedia.hidden=true;backgroundMedia.removeAttribute("src");newsKey="";return}if(newsKey!==item.img){newsKey=item.img;backgroundMedia.hidden=false;backgroundMedia.onerror=()=>{backgroundMedia.hidden=true;backgroundCredit.append(make("small","Publisher photo temporarily unavailable."))};backgroundMedia.src=item.img} }
function stopNewsBackground(){clearInterval(newsTimer);newsTimer=null;newsObserver?.disconnect();newsObserver=null;newsKey="";newsIndex=0}
function startNewsBackground(){stopNewsBackground();renderNewsBackground();const feed=$("newsFeed");if(feed){newsObserver=new MutationObserver(()=>renderNewsBackground());newsObserver.observe(feed,{childList:true,subtree:true})}if(document.documentElement.dataset.liveBackground==="news"&&!document.body.classList.contains("diamond-fewer-motion")&&!matchMedia("(prefers-reduced-motion:reduce)").matches)newsTimer=setInterval(()=>renderNewsBackground(true),30000)}
function clearSceneMedia(){backgroundMedia.onerror=null;backgroundMedia.hidden=true;backgroundMedia.removeAttribute("src");backgroundCredit.hidden=true;backgroundCredit.replaceChildren()}
function activeDiamond(){const root=document.documentElement;return root.dataset.background==="live"&&root.dataset.liveBackground==="diamond"&&mode()==="home"&&!document.hidden&&!document.body.classList.contains("browser-private-mode")}
function updateDiamondScene(){if(!activeDiamond()||!bgParts()||!window.DiamondHomeScenes)return;const root=document.documentElement,weather=Boolean(document.body.dataset.homeWeather&&document.body.dataset.homeWeather!=="neutral"&&!$("homeWeatherSource")?.hidden),news=newsItems(true).length>0,reduced=document.body.classList.contains("diamond-fewer-motion")||matchMedia("(prefers-reduced-motion:reduce)").matches,scene=window.DiamondHomeScenes.choose(new Date(),{weather,news,reduced});if(root.dataset.diamondScene===scene)return;stopNewsBackground();clearSceneMedia();root.dataset.diamondScene=scene;const el=window.DiamondHomeScenes.create(document,$("homeWeatherBackdrop"));el.hidden=scene==="weather"||scene==="news";el.dataset.scene=scene;if(scene==="news"){startNewsBackground();return}backgroundCredit.hidden=false;backgroundCredit.append(make("small",scene==="weather"?"Diamond · Selected-location weather illustration":"Diamond · "+window.DiamondHomeScenes.label(scene)+" · Artistic scene, not current weather"))}
function applyHomeBackground(prefs){const root=document.documentElement;if(!bgParts()||document.body.classList.contains("browser-private-mode"))return;let bg=BG_MODES.includes(prefs.background)?prefs.background:"live";const live=LIVE_BG.includes(prefs.liveBackground)?prefs.liveBackground:"diamond",custom=bg==="custom"?localBackgroundImage():"";if(bg==="custom"&&!custom)bg="live";root.dataset.background=bg;root.dataset.liveBackground=live;delete root.dataset.diamondScene;const previous=$("homeDiamondScene");if(previous)previous.hidden=true;stopNewsBackground();clearSceneMedia();if(bg==="custom"){backgroundMedia.src=custom;backgroundMedia.hidden=false}if(bg==="live"&&live==="news")startNewsBackground();if(bg==="live"&&live==="diamond")updateDiamondScene()}
async function convertBackgroundFile(file){if(!file||!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type)||file.size>8*1024*1024)throw Error("Choose a JPEG, PNG, WebP or AVIF picture up to 8 MB.");const u=URL.createObjectURL(file);try{const image=new Image();image.src=u;await image.decode();const w=image.naturalWidth,h=image.naturalHeight;if(!w||!h||w>10000||h>10000||w*h>40000000)throw Error("This picture is too large to use safely.");const scale=Math.min(1,1600/Math.max(w,h)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));const ctx=canvas.getContext("2d");if(!ctx)throw Error("This browser cannot resize the picture.");ctx.fillStyle="#201b19";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);let data=canvas.toDataURL("image/jpeg",.8);if(data.length>1800000)data=canvas.toDataURL("image/jpeg",.55);if(data.length>1800000||!data.startsWith("data:image/jpeg;base64,"))throw Error("This picture could not be saved at a suitable size.");return data}finally{URL.revokeObjectURL(u)}}
document.addEventListener("visibilitychange",()=>{if(document.hidden)return;updateDiamondScene();if(activeNews())renderNewsBackground()});matchMedia("(prefers-reduced-motion:reduce)").addEventListener?.("change",()=>{if(["news","diamond"].includes(document.documentElement.dataset.liveBackground))applyHomeBackground(getPrefs())});new MutationObserver(()=>{updateDiamondScene();if(activeNews())renderNewsBackground()}).observe(document.body,{attributes:true,attributeFilter:["class","data-home-weather"]});setInterval(updateDiamondScene,60000);
function syncCelebrationSettings(){const shared=window.DiamondCelebration,box=$("siteCelebrationToggle"),status=$("siteCelebrationStatus");if(!shared)return;if(box)box.checked=shared.isEnabled();if(status){const active=document.documentElement.dataset.diamondCelebration;status.textContent=!shared.isEnabled()?"Holiday backgrounds are off.":active==="christmas"?"Today · Christmas":active==="haitian-flag-day"?"Today · Haitian Flag Day":"Holiday backgrounds appear automatically on selected dates.";}}
document.addEventListener("diamondcelebrationchange",()=>{updateDiamondScene();syncCelebrationSettings()});
function celebrationSettings(){const shared=window.DiamondCelebration;if(!shared)return;settingHeading("DIAMOND Celebration");const wrap=make("label",undefined,"browser-tools-checkbox"),box=make("input");box.type="checkbox";box.id="siteCelebrationToggle";box.checked=shared.isEnabled();box.addEventListener("change",()=>shared.setEnabled(box.checked));wrap.append(box,document.createTextNode("Automatic holiday backgrounds"));add(wrap);const line=help("");line.id="siteCelebrationStatus";line.setAttribute("role","status");syncCelebrationSettings();help("Christmas · December 25 and Haitian Flag Day · May 18. Applies only to the Live Diamond homepage, not your custom background, Weather, News, private windows or opened websites.");}
function backgroundOptions(){settingHeading("Background");help("Choose the homepage scene. Appearance and background are separate. Changes stay in this browser.");let prefs=getPrefs();const choices=make("div",undefined,"browser-background-options");for(const [value,label] of [["black","Black"],["pink","Pink"],["green","Green"],["live","Live"],["custom","My picture"]]){const b=btn(label,()=>{if(value==="custom"&&!localBackgroundImage()){file.click();return}savePref("background",value);appearanceView()});b.setAttribute("aria-pressed",String((prefs.background||"live")===value));b.dataset.backgroundChoice=value;choices.append(b)}add(choices);
const file=make("input");file.type="file";file.accept="image/jpeg,image/png,image/webp,image/avif";file.setAttribute("aria-label","Choose your own background picture");file.hidden=true;add(file);const upload=btn(localBackgroundImage()?"Change my picture":"Upload my picture",()=>file.click());add(upload);file.addEventListener("change",async()=>{const selected=file.files?.[0];if(!selected)return;upload.disabled=true;message("Resizing your picture locally…");try{const data=await convertBackgroundFile(selected);if(!write(KEYS.backgroundImage,data))throw Error("Not enough local browser storage to save this picture.");savePref("background","custom");appearanceView();message("Your picture is saved only on this device.")}catch(e){message(e.message||"Could not open this picture.")}finally{upload.disabled=false;file.value=""}});
help("JPEG, PNG, WebP or AVIF · up to 8 MB · resized locally · not uploaded.");if(localBackgroundImage())actionRow("Remove my picture",()=>{localStorage.removeItem(KEYS.backgroundImage);if(getPrefs().background==="custom")savePref("background","live");appearanceView();message("Your saved picture has been removed.")});if(prefs.background==="live"||!BG_MODES.includes(prefs.background)){const liveOptions=make("div",undefined,"browser-background-options live-background-options");for(const [value,label] of [["diamond","Diamond"],["weather","Weather"],["news","News"]]){const b=btn(label,()=>{savePref("liveBackground",value);appearanceView()});b.setAttribute("aria-pressed",String((prefs.liveBackground||"diamond")===value));b.dataset.liveBackgroundChoice=value;liveOptions.append(b)}add(liveOptions);help("Diamond changes original scenery automatically with the local calendar and rotates selected-location weather or available publisher stories. Weather follows the selected location. News uses actual current publisher thumbnails where available. Artistic scenery is not actual weather. Reduced motion pauses automatic effects.")}}

// Bookmarks and their controls live only in the DIAMOND ID Favorites panel.
function shouldShowFavoritesBar(){return false}
function syncFavoritesBar(){$("diamondFavoritesBar")?.remove();document.body.classList.remove("diamond-favorites-bar-visible");document.body.style.removeProperty("--diamond-shell-height")}
function selectSetting(label,key,options){
 const wrap=make("label",undefined,"browser-tools-setting"),name=make("span",label),select=make("select");select.setAttribute("aria-label",label);
 for(const [value,text] of options){const option=make("option",text);option.value=value;select.append(option)}
 select.value=String(getPrefs()[key]);select.addEventListener("change",()=>savePref(key,select.value));wrap.append(name,select);add(wrap);
}
function checkSetting(label,key){const wrap=make("label",undefined,"browser-tools-checkbox"),box=make("input");box.type="checkbox";box.checked=Boolean(getPrefs()[key]);box.addEventListener("change",()=>savePref(key,box.checked));wrap.append(box,document.createTextNode(label));add(wrap)}
function settingHeading(title){add(make("h3",title,"browser-tools-settings-heading"))}
function appearanceView(){return show("Customize DiamondSite",()=>{
 help("These settings change DiamondSite itself and are saved locally for regular windows. External website pages keep the publisher’s own appearance.");
 settingHeading("Appearance");
 for(const [value,label] of [["dark","Dark"],["white","White"],["auto","Automatic (device preference)"]]){const b=btn(label,()=>{applyTheme(value);appearanceView()});b.setAttribute("aria-pressed",String(theme===value));add(b)}
 backgroundOptions();celebrationSettings();
 selectSetting("Accent color","accent",[["champagne","Champagne"],["ice","Ice blue"],["rose","Rose gold"],["silver","Silver"]]);
 selectSetting("Glass text brightness","brightness",[["dim","Very dim (default)"],["soft","Soft"],["bright","Brighter"]]);
 selectSetting("Content font size","font",[["compact","Small"],["normal","Medium"],["large","Large"]]);
 selectSetting("Tab and result spacing","layout",[["compact","Compact"],["normal","Standard"],["comfortable","Comfortable"]]);
 const zoom=make("input");zoom.type="range";zoom.min="50";zoom.max="200";zoom.step="10";zoom.value=String(getPrefs().zoom);zoom.setAttribute("aria-label","Default page zoom percent");const z=make("label","Default page zoom: "+zoom.value+"%");add(z);add(zoom);zoom.addEventListener("input",()=>{savePref("zoom",Number(zoom.value));z.textContent="Default page zoom: "+zoom.value+"%"});
 actionRow("Reset default zoom",()=>{savePref("zoom",100);appearanceView()});
 checkSetting("Reduce motion","motion");
 settingHeading("Startup and homepage");
 selectSetting("When opening DiamondSite","startup",[["restore","Restore tabs in this browser session"],["newtab","Start with a new tab"]]);
 checkSetting("Hide discovery hub","hideDiscover");checkSetting("Hide homepage news","hideNews");checkSetting("Hide homepage quick topics","hideTopics");checkSetting("Hide movie shelves","hideCinema");checkSetting("Hide AI drama shelves","hideDrama");
 settingHeading("Toolbar and favorites");
 help("Manage saved bookmarks and pinned live tabs from the DIAMOND ID Favorites menu.");

 help("DIAMOND AI remains next to the address field; Back and Forward remain accessible through gestures and the menu.");
 settingHeading("Privacy and local tools");
 selectSetting("Save browsing history","history",[["7","7 days"],["30","30 days"],["all","Until I clear it"],["off","Do not record new visits"]]);
 actionRow("Clear browsing data…",()=>clearView());
 actionRow("Manage built-in DIAMOND tools",extensionView);
 actionRow("Restore customization defaults",()=>{write(KEYS.prefs,{...DEFAULT_PREFS});localStorage.removeItem(KEYS.backgroundImage);applyPrefs();applyTheme("dark");appearanceView();message("Customization defaults restored.")});
 help("Device browser settings, native password vault, native extensions and translation permissions remain in your device browser.");
})}
const handlers={favorites:favoriteView,"add-favorite":()=>{if(!current()){browserNotice("Open a page or search first, then add it to favorites.");return true}browserNotice(addCurrentFavorite()?"Saved to favorites.":"Already in your favorites.");return true},history:historyView,downloads:downloadView,extensions:extensionView,passwords:passwordView,"clear-data":()=>clearView(),inprivate:()=>{location.assign("/private");return true},"new-window":()=>newWindowView(false),print:printView,find:findView,share:shareView,safe:safeView,screenshot:captureView,cast:castView,customize:appearanceView,appearance:appearanceView};
window.DiamondBrowserTools={recordCurrent,handle(action){if(!available(action)){extensionView();message("Enable this DIAMOND tool first.");return true}if(handlers[action])return handlers[action]();return false},isOpen:()=>Boolean(dialog?.open),syncFavoritesBar,shouldShowFavoritesBar};
applyTheme(read(KEYS.theme,"dark"),false);matchMedia("(prefers-color-scheme:light)").addEventListener?.("change",()=>{if(theme==="auto")applyTheme("auto",false)});applyPrefs();syncTools();
})();