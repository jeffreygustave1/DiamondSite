(()=>{"use strict";
 const card=document.getElementById("homeCommunityCard"),stage=document.getElementById("communityHomeStage"),openButton=document.getElementById("openCommunityPreview"),composer=document.getElementById("openCommunityConversation");
 if(!card||!stage||!openButton||!composer)return;
 let frame=null,wanted=false,ready=false,accountWanted=false,autoOpen=true,requestedView='global',sentView=null;
 const permitted=()=>!document.hidden&&document.body.classList.contains("browser-newtab-mode")&&!document.body.classList.contains("browser-private-mode");
 const send=(type,extra={})=>{if(frame?.contentWindow&&ready)frame.contentWindow.postMessage({type,...extra},location.origin);};
 function sync(){if(!frame){if(autoOpen&&permitted()){autoOpen=false;open();}return;}const active=wanted&&permitted();frame.hidden=!active;send("diamond-community:active",{active});if(active&&ready&&sentView!==requestedView){send("diamond-community:view",{view:requestedView});sentView=requestedView;}if(!active)sentView=null;if(!permitted()&&document.body.classList.contains("browser-private-mode")){wanted=false;frame.remove();frame=null;ready=false;composer.hidden=true;stage.hidden=false;}}
 function close(){autoOpen=false;wanted=false;accountWanted=false;send("diamond-community:active",{active:false});if(frame)frame.hidden=true;composer.hidden=true;stage.hidden=false;openButton.textContent="Open Community Chat";openButton.setAttribute("aria-expanded","false");}
 function open(view=requestedView){if(!permitted()){if(typeof browserNotice==="function")browserNotice("Open Community Chat in a regular DiamondSite tab.");return;}requestedView=Object.hasOwn({global:1,members:1,private:1},view)?view:"global";wanted=true;stage.hidden=true;composer.hidden=true;openButton.textContent="Close Community Chat";openButton.setAttribute("aria-expanded","true");if(!frame){frame=document.createElement("iframe");frame.title="DiamondSite Community Chat";frame.id="homeGlobalCommunity";frame.src="/community.html";frame.referrerPolicy="no-referrer";frame.setAttribute("sandbox","allow-same-origin allow-scripts allow-forms allow-modals");frame.setAttribute("allow","camera 'none'; microphone 'none'; display-capture 'none'; geolocation 'none'");stage.after(frame);}sync();}
 document.getElementById("homeCommunityAccountLogo")?.addEventListener("click",()=>{accountWanted=true;open();if(ready){send("diamond-community:account-menu");accountWanted=false;}});
 openButton.addEventListener("click",()=>wanted?close():open("global"));composer.addEventListener("click",()=>open("global"));
 card.addEventListener("click",e=>{const button=e.target.closest?.("[data-community-preview-view]");if(!button)return;open(button.dataset.communityPreviewView);});
 async function signIn(){
  if(!wanted||!permitted())return;
  try{const r=await fetch("/api/community-auth/start",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","x-diamond-community":"regular"},body:"{}",cache:"no-store"});const body=await r.json();
   if(!r.ok)throw Error("DIAMOND ID connection unavailable.");
   const u=new URL(body.authorizationURL);if(u.origin!=="https://diamondcloud.pages.dev"||u.pathname!=="/identity/authorize")throw Error("Invalid identity destination.");
   location.assign(u.href);
  }catch(e){send("diamond-community:notice",{message:"DIAMOND ID could not connect here. Open the standalone Site Chat if needed."});}
 }
 window.addEventListener("message",e=>{if(e.origin!==location.origin||e.source!==frame?.contentWindow||typeof e.data?.type!=="string")return;if(e.data.type==="diamond-community:ready"){ready=true;sync();if(accountWanted&&wanted&&permitted()){send("diamond-community:account-menu");accountWanted=false;}}else if(e.data.type==="diamond-community:signin"&&wanted&&permitted())void signIn();});
 document.addEventListener("visibilitychange",sync);const params=new URLSearchParams(location.search);if(params.get("community")==="global"&&permitted()){params.delete("community");history.replaceState(history.state,"",location.pathname+(params.size?"?"+params.toString():"")+location.hash);open();}new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:["class"]});sync();
window.addEventListener("diamond:signedout",async()=>{if(frame)send("diamond-community:active",{active:false});try{const result=await fetch("/api/community-auth/logout",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","x-diamond-community":"regular"},body:"{}",cache:"no-store"});if(!result.ok)throw Error("sign-out");sentView=null;sync();}catch{send("diamond-community:notice",{message:"Community sign-out could not be confirmed. Refresh after reconnecting."});}});
})();
