(()=>{"use strict";
 const card=document.getElementById("homeCommunityCard"),stage=document.getElementById("communityHomeStage"),openButton=document.getElementById("openCommunityPreview"),composer=document.getElementById("openCommunityConversation");
 if(!card||!stage||!openButton||!composer)return;
 let frame=null,wanted=false,ready=false;
 const permitted=()=>!document.hidden&&document.body.classList.contains("browser-newtab-mode")&&!document.body.classList.contains("browser-private-mode");
 const send=(type,extra={})=>{if(frame?.contentWindow&&ready)frame.contentWindow.postMessage({type,...extra},location.origin);};
 function sync(){if(!frame)return;const active=wanted&&permitted();frame.hidden=!active;send("diamond-community:active",{active});if(!permitted()&&document.body.classList.contains("browser-private-mode")){wanted=false;frame.remove();frame=null;ready=false;composer.hidden=false;stage.hidden=false;}}
 function close(){wanted=false;send("diamond-community:active",{active:false});if(frame)frame.hidden=true;composer.hidden=false;stage.hidden=false;openButton.textContent="Open Global Chat";openButton.setAttribute("aria-expanded","false");}
 function open(){if(!permitted()){if(typeof browserNotice==="function")browserNotice("Open Global Chat in a regular DiamondSite tab.");return;}wanted=true;stage.hidden=true;composer.hidden=true;openButton.textContent="Close Global Chat";openButton.setAttribute("aria-expanded","true");if(!frame){frame=document.createElement("iframe");frame.title="Public Global conversation";frame.id="homeGlobalCommunity";frame.src="/community.html";frame.referrerPolicy="no-referrer";frame.setAttribute("sandbox","allow-same-origin allow-scripts allow-forms allow-modals");frame.setAttribute("allow","camera 'none'; microphone 'none'; display-capture 'none'; geolocation 'none'");stage.after(frame);}sync();}
 openButton.addEventListener("click",()=>wanted?close():open());composer.addEventListener("click",open);
 card.addEventListener("click",e=>{const button=e.target.closest?.("[data-community-preview-view]");if(!button)return;if(button.dataset.communityPreviewView==="global")open();else close();});
 window.addEventListener("message",e=>{if(e.origin!==location.origin||e.source!==frame?.contentWindow||typeof e.data?.type!=="string")return;if(e.data.type==="diamond-community:ready"){ready=true;sync();}else if(e.data.type==="diamond-community:signin"&&wanted&&permitted())location.assign("https://diamondsitechat.pages.dev/account.html");});
 document.addEventListener("visibilitychange",sync);new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:["class"]});
})();
