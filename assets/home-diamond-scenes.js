/* Original decorative Diamond scenes; local calendar only. No external media,
 * geolocation, weather calls, analytics, or state written to storage here. */
(function(root){
 "use strict";
 const names={christmas:"Christmas",haiti:"Haitian Flag Day",newyear:"New Year",earth:"Earth Day",summer:"Summer light",autumn:"Autumn gold",winter:"Winter starlight",spring:"Spring bloom",aurora:"Mysterious aurora",ocean:"Ocean at dusk",crystal:"Diamond night",forest:"Forest mist"};
 function holiday(date){
  // Only the shared owner-approved celebration calendar chooses Christmas/Flag Day.
  // Existing Site-only New Year/Earth Day illustrations are retained as legacy scenes.
  const shared=root.DiamondCelebration,selected=shared?.isEnabled()?shared.holiday(date):"";
  if(selected==="christmas")return "christmas";if(selected==="haitian-flag-day")return "haiti";
  const m=date.getMonth()+1,d=date.getDate();if(m===1&&d===1)return "newyear";if(m===4&&d===22)return "earth";return ""
 }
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
 // Original, self-contained illustration. The artwork is geometry, not stock
 // media: layered evergreen trees, ornaments, garland, a flying Santa sleigh.
 function christmasArtwork(doc,el){
  const wrap=doc.createElement("span");wrap.className="diamond-christmas-art";
  const ns="http://www.w3.org/2000/svg";
  const svg=(className,viewBox,markup)=>{const v=doc.createElementNS(ns,"svg");v.setAttribute("class",className);v.setAttribute("viewBox",viewBox);v.setAttribute("aria-hidden","true");v.setAttribute("focusable","false");v.innerHTML=markup;wrap.append(v);return v;};
  const tree=(side)=>{const gradient="diamond-fir-"+side,bright="diamond-fir-glow-"+side;
   const ornaments=[[101,125,7,"#d8b66c"],[163,165,6,"#e46b65"],[84,198,8,"#f6d181"],[142,214,6,"#ed8b8e"],[198,222,8,"#e9cc88"],[50,266,7,"#db7775"],[112,275,8,"#ebcb75"],[166,277,6,"#fff0bb"],[225,294,8,"#d96267"],[43,333,8,"#d4be7d"],[97,345,7,"#e76671"],[149,352,8,"#f8db8e"],[202,340,7,"#de7378"],[252,357,8,"#f5d39a"],[69,375,6,"#fff0b7"],[181,390,7,"#f5cf81"]];
   const dots=ornaments.map(([x,y,r,c],i)=>'<circle class="diamond-ornament diamond-ornament-'+i%3+'" cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/><circle cx="'+(x-r/3)+'" cy="'+(y-r/3)+'" r="'+r/3+'" fill="#fff4c2" opacity=".8"/>').join("");
   svg("diamond-evergreen diamond-evergreen-"+side,"0 0 300 470",'<defs><linearGradient id="'+gradient+'" x2="1" y2="1"><stop stop-color="#378d58"/><stop offset=".56" stop-color="#125b37"/><stop offset="1" stop-color="#052c25"/></linearGradient><linearGradient id="'+bright+'" x2="1" y2="1"><stop stop-color="#399b62"/><stop offset="1" stop-color="#0a492e"/></linearGradient></defs><ellipse cx="150" cy="440" rx="145" ry="22" fill="#081b24" opacity=".55"/><path d="M132 365h36v75h-36z" fill="#5c3827"/><path d="M150 37 Q137 103 82 154L104 154Q89 192 34 234L76 230Q45 285 11 307L64 305Q38 353 3 399Q70 437 150 420Q233 437 297 399Q261 354 236 305L289 307Q252 277 224 230L266 234Q213 190 196 154L218 154Q164 102 150 37Z" fill="url(#'+gradient+')"/><path d="M150 39 Q132 100 78 157Q113 152 150 169Q187 151 222 157Q169 102 150 39ZM150 137Q102 215 37 242Q93 250 150 258Q207 249 263 242Q198 218 150 137ZM150 219Q86 303 12 322Q79 338 150 335Q220 337 288 322Q216 299 150 219Z" fill="url(#'+bright+')" opacity=".72"/><path d="M91 157Q150 201 210 157M54 234Q150 292 247 230M33 311Q150 376 267 310M22 391Q152 431 281 390" fill="none" stroke="#f3ce81" stroke-linecap="round" stroke-width="3.5" opacity=".76"/><path d="M93 147Q124 153 146 151 M47 228Q85 235 120 227 M20 305Q59 314 95 309 M199 294Q235 315 276 305" fill="none" stroke="#d6f0eb" stroke-width="7" stroke-linecap="round" opacity=".42"/>'+dots+'<path class="diamond-tree-star" d="m150 0 8 24 26 1-21 15 7 25-20-15-21 15 8-25-21-15 26-1z" fill="#ffdd88" stroke="#fff2bc" stroke-width="2"/><g stroke="#edce87" stroke-width="3"><rect x="37" y="416" width="44" height="32" rx="4" fill="#b3404a"/><path d="M59 416v32M37 432h44"/><rect x="220" y="411" width="45" height="36" rx="4" fill="#226256"/><path d="M242 411v36M220 429h45"/><rect x="89" y="428" width="29" height="22" rx="3" fill="#8e323d"/><path d="M103 428v22"/></g>');
  };tree("left");tree("right");
  svg("diamond-santa-sleigh","0 0 420 165",'<g stroke="#cba979" stroke-width="3.5" fill="none" stroke-linecap="round"><path d="M15 130h145q30 0 36-20M32 119l-3 11m96-16 5 16"/><path d="M170 83Q230 92 267 75T358 69"/></g><path d="M17 106q-2-16 8-30l33 9 18 10h92q-2 27-32 27H38q-15 0-21-16z" fill="#a92e43" stroke="#e5c58b" stroke-width="3"/><path d="M33 92Q29 54 52 45q27-5 36 36z" fill="#78452f" stroke="#d3ae78" stroke-width="2"/><path d="M45 49q10-13 18 0" stroke="#d7b06e" stroke-width="3" fill="none"/><path d="M81 91q-1-30 22-34l24 8 18 27z" fill="#bb3648"/><path d="M119 64q22 6 22 20l20 3" stroke="#c33f4f" stroke-width="14" stroke-linecap="round" fill="none"/><path d="M146 87l11 2" stroke="#f6efe0" stroke-width="8" stroke-linecap="round"/><circle cx="111" cy="48" r="16" fill="#e9b69d"/><path d="M96 50q-4 25 15 29 23-6 17-29l-11 11-10-2z" fill="#f8f4e6"/><path d="M93 43q1-28 28-29l19 16-17-4-6 15z" fill="#c0364b"/><path d="M93 43q13 7 28 0" stroke="#fff3dc" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="139" cy="30" r="6" fill="#f8f1dc"/><circle cx="120" cy="48" r="1.6" fill="#4c3c39"/><path d="M110 84l4 14" stroke="#e9c878" stroke-width="4"/><g stroke="#b98e63" stroke-width="5" fill="none" stroke-linecap="round"><path d="M248 95l-13 21 18 12m11-27 16 14-8 13M337 84l-10 20 13 15m15-22 18 13-7 14"/><path d="M284 56l-6-18 8-11m-7 13-12-9m96 18-5-17 10-13m-8 15-12-8"/></g><g fill="#aa7852" stroke="#d0ab80" stroke-width="1.5"><ellipse cx="260" cy="87" rx="29" ry="14" transform="rotate(-8 260 87)"/><path d="M271 83l4-23 15-3 9 10-5 8-10-1-6 17z"/><ellipse cx="348" cy="76" rx="29" ry="13" transform="rotate(-8 348 76)"/><path d="M359 76l5-26 14-4 13 10-5 9-11-1-7 21z"/></g><path d="M231 87q-10-1-15-10m104-1q-10-1-15-10" stroke="#b98e63" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="294" cy="70" r="3" fill="#e97069"/><circle cx="384" cy="59" r="4" fill="#ea7876"/>');
  for(const clazz of ["diamond-christmas-moon","diamond-christmas-ground","diamond-christmas-snow","diamond-shooting-star diamond-shooting-one","diamond-shooting-star diamond-shooting-two","diamond-shooting-star diamond-shooting-three"]){const part=doc.createElement("i");part.className=clazz;wrap.append(part);}
  el.append(wrap);
 }
 function create(doc,parent){let el=doc.getElementById("homeDiamondScene");if(el)return el;el=doc.createElement("div");el.id="homeDiamondScene";el.setAttribute("aria-hidden","true");el.hidden=true;
  // Original CSS scene elements, purely decorative. No external image fetch.
  for(const clazz of ["diamond-sky-stars","diamond-sky-flow","diamond-horizon","diamond-gem","diamond-festive-tree","diamond-festive-lights","diamond-haiti-banner","diamond-haiti-spark","diamond-scene-veil"]){const child=doc.createElement("span");child.className=clazz;el.append(child)}
  const flag=el.querySelector(".diamond-haiti-banner");const central=doc.createElement("i");central.setAttribute("aria-hidden","true");flag.append(central);christmasArtwork(doc,el);parent.append(el);return el;
 }
 root.DiamondHomeScenes=Object.freeze({choose,create,label:scene=>names[scene]||"Diamond nature scene"});
})(globalThis);
