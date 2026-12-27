/* DIAMOND Celebration: managed civil dates. Public visitors cannot change
 * the celebration policy. No cookies, storage reads/writes, account or network. */
(()=>{"use strict";
 if(window.__diamondCelebrationV1)return;
 window.__diamondCelebrationV1=true;
 const root=document.documentElement,key="diamond.celebration.enabled.v1";
 const calendar=Object.freeze({"05-18":"haitian-flag-day","12-25":"christmas"});
 let timer=null,lastHoliday;
 function getHoliday(now){const month=String(now.getMonth()+1).padStart(2,"0"),day=String(now.getDate()).padStart(2,"0");return calendar[month+"-"+day]||"";}
 // Keep read-only compatibility with existing scene consumers. Legacy mutable
 // preferences are ignored (not migrated or treated as owner authorization).
 window.DiamondCelebration=Object.freeze({holiday:getHoliday,preferenceKey:key,isEnabled:()=>true,setEnabled:()=>false});
 function refresh(){const holiday=getHoliday(new Date());
  if(holiday)root.dataset.diamondCelebration=holiday;else delete root.dataset.diamondCelebration;
  if(lastHoliday!==holiday){lastHoliday=holiday;document.dispatchEvent(new Event("diamondcelebrationchange"));}
 }
 function schedule(){if(timer!==null){clearTimeout(timer);timer=null;}refresh();if(document.hidden)return;
  const now=new Date(),next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,0,0);
  timer=setTimeout(schedule,Math.max(1,Math.min(60000,next.getTime()-now.getTime()+25)));
 }
 document.addEventListener("visibilitychange",schedule);
 window.addEventListener("focus",schedule);window.addEventListener("pageshow",schedule);
 window.addEventListener("pagehide",()=>{if(timer!==null){clearTimeout(timer);timer=null;}});
 schedule();
})();
