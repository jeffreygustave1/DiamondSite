(()=>{"use strict";
 const card=document.getElementById("homeCommunityCard"),open=document.getElementById("openCommunityPreview"),join=document.getElementById("openCommunityConversation");
 if(!card||!open||!join)return;
 const allowed=()=>!document.hidden&&document.body.classList.contains("browser-newtab-mode")&&!document.body.classList.contains("browser-private-mode");
 const enter=()=>{if(!allowed()){if(typeof browserNotice==="function")browserNotice("Open member Global Chat from a regular DiamondSite tab.");return;}location.assign("https://diamondsitechat.pages.dev/community.html");};
 open.addEventListener("click",enter);join.addEventListener("click",enter);
 const sync=()=>{open.disabled=!allowed();join.disabled=!allowed();};
 document.addEventListener("visibilitychange",sync);new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:["class"]});sync();
})();
