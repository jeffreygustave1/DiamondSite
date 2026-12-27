/* DIAMOND Celebration calendar v1. Civil date on this device only.
 * No permissions, geolocation, telemetry, account state or network requests. */
(()=>{"use strict";
 if(window.__diamondCelebrationV1)return;
 window.__diamondCelebrationV1=true;
 const root=document.documentElement,key="diamond.celebration.enabled.v1";
 const calendar=Object.freeze({"05-18":"haitian-flag-day","12-25":"christmas"});
 const toggle=document.querySelector("[data-diamond-celebration-toggle]");
 const status=document.querySelector("[data-diamond-celebration-status]");
 let enabled=true,timer=null,lastHoliday,lastEnabled;
 function readPreference(){try{return localStorage.getItem(key)!=="off";}catch{return enabled;}}
 function getHoliday(now){const month=String(now.getMonth()+1).padStart(2,"0"),day=String(now.getDate()).padStart(2,"0");return calendar[month+"-"+day]||"";}
 function setEnabled(value){if(typeof value!=="boolean")return false;enabled=value;try{localStorage.setItem(key,enabled?"on":"off");}catch{}schedule();return true;}
 window.DiamondCelebration=Object.freeze({holiday:getHoliday,preferenceKey:key,isEnabled:()=>enabled,setEnabled});
 function refresh(){const holiday=enabled?getHoliday(new Date()):"";
  if(holiday)root.dataset.diamondCelebration=holiday;else delete root.dataset.diamondCelebration;
  if(toggle)toggle.checked=enabled;
  if(status)status.textContent=!enabled?"Holiday backgrounds are off.":holiday==="haitian-flag-day"?"Today · Haitian Flag Day":holiday==="christmas"?"Today · Christmas":"Holiday backgrounds appear automatically on selected dates.";
  if(lastHoliday!==holiday||lastEnabled!==enabled){lastHoliday=holiday;lastEnabled=enabled;document.dispatchEvent(new Event("diamondcelebrationchange"));}
 }
 function schedule(){if(timer!==null){clearTimeout(timer);timer=null;}refresh();if(document.hidden)return;
  const now=new Date(),next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,0,0);
  timer=setTimeout(schedule,Math.max(1,Math.min(60000,next.getTime()-now.getTime()+25)));
 }
 enabled=readPreference();if(toggle)toggle.addEventListener("change",()=>setEnabled(toggle.checked));
 window.addEventListener("storage",event=>{if(event.key===key||event.key===null){enabled=readPreference();schedule();}});
 document.addEventListener("visibilitychange",schedule);
 window.addEventListener("focus",schedule);window.addEventListener("pageshow",schedule);
 window.addEventListener("pagehide",()=>{if(timer!==null){clearTimeout(timer);timer=null;}});
 schedule();
})();
