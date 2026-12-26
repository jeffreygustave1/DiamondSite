(()=>{"use strict";
 const card=document.getElementById("homeCommunityCard"),stage=document.getElementById("communityHomeStage"),openButton=document.getElementById("openCommunityPreview"),composer=document.getElementById("openCommunityConversation");
 if(!card||!stage||!openButton||!composer)return;
 let frame=null,wanted=false,ready=false,accountWanted=false,accountAttempts=0,accountTimer=null,autoOpen=true,requestedView='global',sentView=null;
 const permitted=()=>!document.hidden&&document.body.classList.contains("browser-newtab-mode")&&!document.body.classList.contains("browser-private-mode");
 const send=(type,extra={})=>{if(frame?.contentWindow&&ready)frame.contentWindow.postMessage({type,...extra},location.origin);};
 function clearAccount(){accountWanted=false;accountAttempts=0;clearTimeout(accountTimer);accountTimer=null;}
 function requestAccount(){if(!accountWanted||!wanted||!ready||!permitted()||accountTimer)return;send("diamond-community:account-menu");if(++accountAttempts>=3){clearAccount();return;}accountTimer=setTimeout(()=>{accountTimer=null;requestAccount();},250);}
 function sync(){if(!frame){if(autoOpen&&permitted()){autoOpen=false;open();}return;}const active=wanted&&permitted();frame.hidden=!active;send("diamond-community:active",{active});if(active&&ready&&sentView!==requestedView){send("diamond-community:view",{view:requestedView});sentView=requestedView;}if(!active)sentView=null;if(!permitted()&&document.body.classList.contains("browser-private-mode")){wanted=false;clearAccount();frame.remove();frame=null;ready=false;composer.hidden=true;stage.hidden=false;}}
 function close(){autoOpen=false;wanted=false;clearAccount();send("diamond-community:active",{active:false});if(frame)frame.hidden=true;composer.hidden=true;stage.hidden=false;openButton.textContent="Open Community Chat";openButton.setAttribute("aria-expanded","false");}
 function open(view=requestedView){if(!permitted()){if(typeof browserNotice==="function")browserNotice("Open Community Chat in a regular DiamondSite tab.");return;}requestedView=Object.hasOwn({global:1,members:1,private:1},view)?view:"global";wanted=true;stage.hidden=true;composer.hidden=true;openButton.textContent="Close Community Chat";openButton.setAttribute("aria-expanded","true");if(!frame){frame=document.createElement("iframe");frame.title="DiamondSite Community Chat";frame.id="homeGlobalCommunity";frame.src="/community.html";frame.referrerPolicy="no-referrer";frame.setAttribute("sandbox","allow-same-origin allow-scripts allow-forms allow-modals");frame.setAttribute("allow","camera 'none'; microphone 'none'; display-capture 'none'; geolocation 'none'");stage.after(frame);}sync();}
 // A touch can end on the intended control while the mobile page reflows;
 // the synthesized click may then land on an unrelated ancestor. Handle a
 // stationary native tap on these explicit buttons, but never a swipe.
 function bindTap(button,action){
  if(!button)return;let touch=null,lastTap=0;
  button.addEventListener("touchstart",e=>{const t=e.touches.length===1&&e.touches[0];touch=t?{id:t.identifier,x:t.clientX,y:t.clientY}:null;},{passive:true});
  button.addEventListener("touchmove",e=>{if(!touch)return;const t=Array.from(e.touches).find(t=>t.identifier===touch.id);if(!t||Math.hypot(t.clientX-touch.x,t.clientY-touch.y)>12)touch=null;},{passive:true});
  button.addEventListener("touchcancel",()=>{touch=null;},{passive:true});
  button.addEventListener("touchend",e=>{if(!touch)return;const t=Array.from(e.changedTouches).find(t=>t.identifier===touch.id),start=touch;touch=null;if(!t||Math.hypot(t.clientX-start.x,t.clientY-start.y)>12)return;if(e.cancelable)e.preventDefault();lastTap=Date.now();action();},{passive:false});
  button.addEventListener("click",e=>{if(e.detail&&Date.now()-lastTap<500)return;action();});
 }
 bindTap(document.getElementById("homeCommunityAccountLogo"),()=>{clearAccount();accountWanted=true;open();requestAccount();});
 bindTap(openButton,()=>wanted?close():open("global"));bindTap(composer,()=>open("global"));
 for(const button of card.querySelectorAll("[data-community-preview-view]"))bindTap(button,()=>open(button.dataset.communityPreviewView));
 async function signIn(){
  if(!wanted||!permitted())return;
  try{const r=await fetch("/api/community-auth/start",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","x-diamond-community":"regular"},body:"{}",cache:"no-store"});const body=await r.json();
   if(!r.ok)throw Error("DIAMOND ID connection unavailable.");
   if(body.connected===true){send("diamond-community:active",{active:false});sentView=null;sync();return;}
   const u=new URL(body.authorizationURL);if(u.origin!=="https://diamondcloud.pages.dev"||u.pathname!=="/identity/authorize")throw Error("Invalid identity destination.");
   location.assign(u.href);
  }catch(e){send("diamond-community:notice",{message:"DIAMOND ID could not connect here. Open the standalone Site Chat if needed."});}
 }
 window.addEventListener("message",e=>{if(e.origin!==location.origin||e.source!==frame?.contentWindow||typeof e.data?.type!=="string")return;if(e.data.type==="diamond-community:ready"){ready=true;sync();requestAccount();}else if(e.data.type==="diamond-community:view-changed"&&wanted&&permitted()&&Object.hasOwn({global:1,members:1,private:1},e.data.view)){requestedView=e.data.view;sentView=requestedView;for(const button of card.querySelectorAll("[data-community-preview-view]"))button.setAttribute("aria-selected",String(button.dataset.communityPreviewView===requestedView));}else if(e.data.type==="diamond-community:account-menu-open"){clearAccount();}else if(e.data.type==="diamond-community:signin"&&wanted&&permitted())void signIn();else if(e.data.type==="diamond-community:status"&&wanted&&permitted()){const footer=card.querySelector(":scope > small");if(footer){const message=String(e.data.message||"Public Global Chat");footer.textContent=(message==="Guest · public Global only"?"Public Global Chat · Guest · Posts expire after 24 hours":message==="Verified member · regular browser tab"?"Public Global Chat · DIAMOND member · Posts expire after 30 days":message).slice(0,180);}}});
 document.addEventListener("visibilitychange",sync);const params=new URLSearchParams(location.search);if(params.get("community")==="global"&&permitted()){params.delete("community");history.replaceState(history.state,"",location.pathname+(params.size?"?"+params.toString():"")+location.hash);open();}new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:["class"]});sync();
// Only the actual Site authority may change the shared membership state;
// the legacy display SDK is not an authentication/logout authority.
let verifiedSite=!!window.DiamondSiteScopedAccount?.account?.();
window.addEventListener("diamond:site-profile-session",()=>{const verified=!!window.DiamondSiteScopedAccount?.account?.(),availability=window.DiamondSiteScopedAccount?.availability?.();if(verifiedSite&&availability==="signedout"&&frame){send("diamond-community:active",{active:false});sentView=null;sync();}if(verified||availability==="signedout")verifiedSite=verified;});
})();
