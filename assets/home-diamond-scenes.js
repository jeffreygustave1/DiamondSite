/* Original decorative Diamond scenes; local calendar only. No external media,
 * geolocation, weather calls, analytics, or state written to storage here. */
(function(root){
 "use strict";
 const names={christmas:"Christmas",haiti:"Haitian Flag Day",newyear:"New Year",earth:"Earth Day",summer:"Summer light",autumn:"Autumn gold",winter:"Winter starlight",spring:"Spring bloom",aurora:"Mysterious aurora",ocean:"Ocean at dusk",crystal:"Diamond night",forest:"Forest mist"};
 function holiday(date){const m=date.getMonth()+1,d=date.getDate();if(m===12&&d===25)return "christmas";if(m===5&&d===18)return "haiti";if(m===1&&d===1)return "newyear";if(m===4&&d===22)return "earth";return ""}
 function number(date){return date.getFullYear()*10000+(date.getMonth()+1)*100+date.getDate()}
 function hash(value){let h=2166136261;for(const c of String(value)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
 function choose(date,{weather=false,news=false,reduced=false}={}){
  const special=holiday(date);if(special)return special;
  const m=date.getMonth()+1,season=[12,1,2].includes(m)?"winter":[3,4,5].includes(m)?"spring":[6,7,8].includes(m)?"summer":"autumn";
  // A changing daily permutation; no repeating adjacent scene. Halloween is
  // deliberately not a scene or a calendar event, including October 31.
  const pool=["crystal","aurora","ocean","forest",season,...(weather?["weather"]:[]),...(news?["news"]:[])];
  const day=number(date),permuted=[...pool].sort((a,b)=>hash(day+":"+a)-hash(day+":"+b));
  const bucket=reduced?0:Math.floor((date.getHours()*60+date.getMinutes())/6);
  return permuted[bucket%permuted.length];
 }
 function create(doc,parent){let el=doc.getElementById("homeDiamondScene");if(el)return el;el=doc.createElement("div");el.id="homeDiamondScene";el.setAttribute("aria-hidden","true");el.hidden=true;
  // Original CSS scene elements, purely decorative. No external image fetch.
  for(const clazz of ["diamond-sky-stars","diamond-sky-flow","diamond-horizon","diamond-gem","diamond-festive-tree","diamond-festive-lights","diamond-haiti-banner","diamond-haiti-spark","diamond-scene-veil"]){const child=doc.createElement("span");child.className=clazz;el.append(child)}
  const flag=el.querySelector(".diamond-haiti-banner");const central=doc.createElement("i");central.setAttribute("aria-hidden","true");flag.append(central);parent.append(el);return el;
 }
 root.DiamondHomeScenes=Object.freeze({choose,create,label:scene=>names[scene]||"Diamond nature scene"});
})(globalThis);
