(()=>{"use strict";
 const card=document.getElementById("homeCommunityCard"),stage=document.getElementById("communityHomeStage"),openButton=document.getElementById("openCommunityPreview"),composer=document.getElementById("openCommunityConversation");
 if(!card||!stage||!openButton||!composer)return;
 let frame=null,wanted=false,ready=false,accountWanted=false,autoOpen=true;
 const permitted=()=>!document.hidden&&document.body.classList.contains("browser-newtab-mode")&&!document.body.classList.contains("browser-private-mode");
 const send=(type,extra={})=>{if(frame?.contentWindow&&ready)frame.contentWindow.postMessage({type,...extra},location.origin);};
 function sync(){if(!frame){if(autoOpen&&permitted()){autoOpen=false;open();}return;}const active=wanted&&permitted();frame.hidden=!active;send("diamond-community:active",{active});if(!permitted()&&document.body.classList.contains("browser-private-mode")){wanted=false;frame.remove();frame=null;ready=false;composer.hidden=true;stage.hidden=false;}}
 function close(){autoOpen=false;wanted=false;accountWanted=false;send("diamond-community:active",{active:false});if(frame)frame.hidden=true;composer.hidden=true;stage.hidden=false;openButton.textContent="Open Global Chat";openButton.setAttribute("aria-expanded","false");}
 function open(){if(!permitted()){if(typeof browserNotice==="function")browserNotice("Open Global Chat in a regular DiamondSite tab.");return;}wanted=true;stage.hidden=true;composer.hidden=true;openButton.textContent="Close Global Chat";openButton.setAttribute("aria-expanded","true");if(!frame){frame=document.createElement("iframe");frame.title="Public Global Chat";frame.id="homeGlobalCommunity";frame.src="/community.html";frame.referrerPolicy="no-referrer";frame.setAttribute("sandbox","allow-same-origin allow-scripts allow-forms allow-modals");frame.setAttribute("allow","camera 'none'; microphone 'none'; display-capture 'none'; geolocation 'none'");stage.after(frame);}sync();}
 document.getElementById("homeCommunityAccountLogo")?.addEventListener("click",()=>{accountWanted=true;open();if(ready){send("diamond-community:account-menu");accountWanted=false;}});
 openButton.addEventListener("click",()=>wanted?close():open());composer.addEventListener("click",open);
 card.addEventListener("click",e=>{const button=e.target.closest?.("[data-community-preview-view]");if(!button)return;if(button.dataset.communityPreviewView==="global")open();else close();});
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
window.addEventListener("diamond:signedout",()=>{if(frame)send("diamond-community:signedout");void fetch("/api/community-auth/logout",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","x-diamond-community":"regular"},body:"{}",cache:"no-store"}).catch(()=>{});});
})();
