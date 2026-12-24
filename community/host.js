(()=>{"use strict";
 const pendingKey="diamondsite.community.signin-pending";
 const normal=()=>!document.body.classList.contains("browser-private-mode");
 function communityTab(tab){try{const u=new URL(tab.url);return u.origin===location.origin&&u.pathname==="/community.html";}catch{return false;}}
 function tell(tab,type,extra={}){
  const frame=browserFrames.get(tab.id);if(!frame?.contentWindow||!communityTab(tab))return;
  try{const src=new URL(frame.getAttribute("src"),location.origin);if(src.origin!==location.origin||src.pathname!=="/community.html")return;}catch{return;}
  frame.contentWindow.postMessage({type,...extra},location.origin);
 }
 function notify(message){if(typeof browserNotice==="function")browserNotice(message);}
 function sync(){
  for(const tab of browserTabs.filter(communityTab)){
   const allowed=normal()&&tab.id===activeBrowserTab;
   tell(tab,"diamond-community:active",{active:allowed});
  }
 }
 function open(){
  if(!normal()){notify("DiamondSite Chat is unavailable in InPrivate mode.");return;}
  const existing=browserTabs.find(communityTab);
  if(existing){switchBrowserTab(existing.id);setTimeout(()=>{sync();tell(existing,"diamond-community:global");},0);return;}
  createBrowserTab();
  // One community browser tab. Private thread selection never enters URL, tab
  // history, title, or parent messages; the child panel owns the in-memory view.
  openInDiamondBrowser(location.origin+"/community.html","DiamondSite Chat");
  setTimeout(sync,0);
 }
 async function api(action,args={}){
  return fetch("/api/community",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","x-diamond-community":"regular"},body:JSON.stringify({action,...args}),cache:"no-store"});
 }
 async function connect(){
  if(!normal())return;
  const token=window.DiamondIdentity?.getAccessToken?.();
  if(!token){
   try{sessionStorage.setItem(pendingKey,"1");}catch{notify("DIAMOND sign-in is unavailable in this session.");return;}
   window.DiamondIdentity?.signIn?.();return;
  }
  try{
   const response=await api("session",{accessToken:token});const data=await response.json();
   if(!response.ok)throw Error(data.error||"Member sign-in unavailable.");
   for(const tab of browserTabs.filter(communityTab))tell(tab,"diamond-community:auth");
   sync();
  }catch(e){for(const tab of browserTabs.filter(communityTab))tell(tab,"diamond-community:notice",{message:e.message||"Member sign-in unavailable."});}
 }
 window.addEventListener("message",event=>{
  if(!normal()||event.origin!==location.origin||typeof event.data?.type!=="string")return;
  const tab=browserTabs.find(t=>t.id===activeBrowserTab&&communityTab(t));
  if(!tab)return;const frame=browserFrames.get(tab.id);if(!frame||event.source!==frame.contentWindow)return;
  try{const u=new URL(frame.getAttribute("src"),location.origin);if(u.origin!==location.origin||u.pathname!=="/community.html")return;}catch{return;}
  if(event.data.type==="diamond-community:ready")sync();
  if(event.data.type==="diamond-community:signin")connect();
 });
 window.addEventListener("diamond:authenticated",()=>{
  let pending=false;try{pending=sessionStorage.getItem(pendingKey)==="1";sessionStorage.removeItem(pendingKey);}catch{}
  if(pending&&normal()){if(!browserTabs.some(communityTab))open();connect();}
 });
 window.addEventListener("diamond:signedout",()=>{
  try{sessionStorage.removeItem(pendingKey);}catch{}
  for(const tab of browserTabs.filter(communityTab))tell(tab,"diamond-community:signedout");
  void api("logout").catch(()=>{});
 });
 document.getElementById("openMemberCommunity")?.addEventListener("click",()=>open());
 window.DiamondCommunityHost=Object.freeze({open,sync});
 new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:["class"]});
})();
