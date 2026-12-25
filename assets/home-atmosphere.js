/* Homepage weather and clock. Explicit selected city/coarse location is local-only, never account-synced. */
(()=>{
"use strict";
const $=id=>document.getElementById(id);
const card=$("homeWeather"),clock=$("homeClock");if(!card||!clock)return;
const cities=[
 ["Houston, TX",29.8,-95.4],["Katy, TX",29.8,-95.8],["Austin, TX",30.3,-97.7],["Dallas, TX",32.8,-96.8],["San Antonio, TX",29.4,-98.5],["Fort Worth, TX",32.8,-97.3],["El Paso, TX",31.8,-106.5],
 ["Albuquerque, NM",35.1,-106.6],["Anchorage, AK",61.2,-149.9],["Atlanta, GA",33.7,-84.4],["Baltimore, MD",39.3,-76.6],["Boston, MA",42.4,-71.1],["Charlotte, NC",35.2,-80.8],["Chicago, IL",41.9,-87.6],["Cincinnati, OH",39.1,-84.5],["Cleveland, OH",41.5,-81.7],["Columbus, OH",40,-83],["Denver, CO",39.7,-105],["Detroit, MI",42.3,-83],["Honolulu, HI",21.3,-157.9],["Indianapolis, IN",39.8,-86.2],["Jacksonville, FL",30.3,-81.7],["Kansas City, MO",39.1,-94.6],["Las Vegas, NV",36.2,-115.1],["Los Angeles, CA",34.1,-118.2],["Memphis, TN",35.2,-90],["Miami, FL",25.8,-80.2],["Minneapolis, MN",45,-93.3],["Nashville, TN",36.2,-86.8],["New Orleans, LA",30,-90.1],["New York, NY",40.7,-74],["Oklahoma City, OK",35.5,-97.5],["Orlando, FL",28.5,-81.4],["Philadelphia, PA",40,-75.2],["Phoenix, AZ",33.4,-112.1],["Pittsburgh, PA",40.4,-80],["Portland, OR",45.5,-122.7],["Raleigh, NC",35.8,-78.6],["Sacramento, CA",38.6,-121.5],["Salt Lake City, UT",40.8,-111.9],["San Diego, CA",32.7,-117.2],["San Francisco, CA",37.8,-122.4],["San Jose, CA",37.3,-121.9],["Seattle, WA",47.6,-122.3],["St. Louis, MO",38.6,-90.2],["Tampa, FL",27.9,-82.5],["Washington, DC",38.9,-77]
];
const forecastPanel=$("homeWeatherForecast"),hourList=$("homeWeatherHourly"),dayList=$("homeWeatherDaily");
const select=$("homeWeatherCity"),status=$("homeWeatherStatus"),locationEl=$("homeWeatherLocation"),temp=$("homeWeatherTemp"),desc=$("homeWeatherDesc"),icon=$("homeWeatherIcon"),source=$("homeWeatherSource"),details=$("homeWeatherChoices");
for(const [name] of cities){const option=document.createElement("option");option.value=name;option.textContent=name;select.append(option)}
let active=null,controller=null,refreshAt=0,weather=null;
const preferenceKey="diamondsite.weather-location.v1";
function savePreference(selection){try{const city=cities.find(item=>item[0]===selection.name);localStorage.setItem(preferenceKey,JSON.stringify(city?{city:city[0]}:{coarse:[selection.lat,selection.lon]}));return true}catch{return false}}
function readPreference(){try{const value=JSON.parse(localStorage.getItem(preferenceKey)||"null");if(!value)return null;const city=cities.find(item=>item[0]===value.city);if(city)return{name:city[0],lat:city[1],lon:city[2]};if(Array.isArray(value.coarse)&&value.coarse.length===2&&value.coarse.every(Number.isFinite)&&Math.abs(value.coarse[0])<=90&&Math.abs(value.coarse[1])<=180)return{name:"Saved approximate location",lat:rounded(value.coarse[0]),lon:rounded(value.coarse[1])};}catch{}return null}
function forgetPreference(){try{localStorage.removeItem(preferenceKey)}catch{}}

const motionNote=$("homeWeatherMotionNote"),motionPreference=window.matchMedia("(prefers-reduced-motion: reduce)");
function describeSky(){if(!motionNote)return;const reduced=motionPreference.matches||document.body.classList.contains("diamond-fewer-motion"),root=document.documentElement,showWeather=root.dataset.background==="live"&&(root.dataset.liveBackground==="weather"||root.dataset.liveBackground==="diamond"&&root.dataset.diamondScene==="weather");motionNote.textContent=showWeather?(weather?"Weather-reactive illustration":"Illustrative sky preview — choose a city for local conditions")+(reduced?" · Motion reduced":" · Animated sky"):(weather?"Local weather card · Separate from decorative background":"Choose a city for local conditions · Location optional");}
motionPreference.addEventListener?.("change",describeSky);
new MutationObserver(describeSky).observe(document.body,{attributes:true,attributeFilter:["class"]});new MutationObserver(describeSky).observe(document.documentElement,{attributes:true,attributeFilter:["data-background","data-live-background","data-diamond-scene"]});
const visibleHome=()=>document.body.classList.contains("browser-newtab-mode")&&!document.hidden;
const rounded=n=>Math.round(Number(n)*10)/10;
const weatherIcons={clear:"☀",cloud:"☁",rain:"☂",storm:"ϟ",snow:"❄",fog:"≋",neutral:"◇"};
function clockTick(){if(!visibleHome())return;const now=new Date(),hour=now.getHours();document.body.dataset.homeTime=hour>=6&&hour<18?"day":"night";
 const fmt=new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit",second:"2-digit",timeZoneName:"short"}),parts=fmt.formatToParts(now);
 $("homeClockTime").dateTime=now.toISOString();$("homeClockTime").textContent=parts.filter(p=>p.type!=="timeZoneName").map(p=>p.value).join("").trim();
 $("homeClockZone").textContent=(parts.find(p=>p.type==="timeZoneName")?.value||"Local time")+" · "+(Intl.DateTimeFormat().resolvedOptions().timeZone||"Device local time").replaceAll("_"," ");
 $("homeClockDate").textContent=new Intl.DateTimeFormat(undefined,{weekday:"short",month:"short",day:"numeric"}).format(now);
}
function node(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);if(className)el.className=className;return el}
function forecastTime(value){const m=String(value||"").match(/T(\d{2}):(\d{2})/);if(!m)return "—";const h=Number(m[1]);return (h%12||12)+":"+m[2]+(h<12?" AM":" PM")}
function forecastIcon(item){return item.condition==="clear"&&item.isDaytime===false?"☾":weatherIcons[item.condition]||weatherIcons.neutral}
function renderForecast(data){
 const hours=Array.isArray(data.hourly)?data.hourly.slice(0,24):[],days=Array.isArray(data.daily)?data.daily.slice(0,7):[];hourList.replaceChildren();dayList.replaceChildren();forecastPanel.hidden=!hours.length&&!days.length;
 $("homeWeatherForecastSummary").textContent=[hours.length?hours.length+"-hour forecast":"",days.length?days.length+"-day forecast":""].filter(Boolean).join(" · ")||"Upcoming forecast";
 for(const item of hours){const card=node("article",undefined,"weather-hour-card");const glyph=node("span",forecastIcon(item),"weather-forecast-glyph");glyph.setAttribute("aria-hidden","true");card.append(node("small",forecastTime(item.time)),glyph,node("strong",Number.isFinite(item.temperatureF)?item.temperatureF+"°F":"—"),node("span",item.description||"Forecast"),node("small",Number.isFinite(item.precipitation)?item.precipitation+"% precipitation":""));hourList.append(card)}
 if(!hours.length)hourList.append(node("p","Hourly forecast is temporarily unavailable."));
 for(const item of days){const row=node("article",undefined,"weather-day-row"),glyph=node("span",forecastIcon(item),"weather-forecast-glyph");glyph.setAttribute("aria-hidden","true");row.append(node("strong",item.label||item.date),glyph,node("span",item.description||"Forecast"),node("span",(Number.isFinite(item.highF)?"High "+item.highF+"°":"High —")+" / "+(Number.isFinite(item.lowF)?"Low "+item.lowF+"°":"Low —"),"weather-day-temperatures"));dayList.append(row)}
 if(!days.length)dayList.append(node("p","Multi-day forecast is temporarily unavailable."));
}
function clearForecast(){forecastPanel.hidden=true;forecastPanel.open=false;hourList.replaceChildren();dayList.replaceChildren()}
function setWeather(result){weather=result;const c=["clear","cloud","rain","storm","snow","fog","neutral"].includes(result.condition)?result.condition:"neutral";document.body.dataset.homeWeather=c;if(typeof result.isDaytime==="boolean")document.body.dataset.homeWeatherNight=String(!result.isDaytime);else delete document.body.dataset.homeWeatherNight;
 icon.textContent=c==="clear"&&result.isDaytime===false?"☾":weatherIcons[c];locationEl.textContent=(result.location||active?.name||"Selected area")+(active?.saved?" · Saved on this browser":" · Current selection");
 temp.textContent=Math.round(Number(result.temperatureC)*9/5+32)+"°F";temp.title=String(result.temperatureC)+"°C";desc.textContent=result.description||"Conditions available";
 const stamp=result.asOf?new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit"}).format(new Date(result.asOf)):"";
 status.textContent=(result.basis==="observation"?"Observed":"Hourly forecast")+(stamp?" · "+stamp+" device time":"");source.hidden=false;details.open=false;renderForecast(result);describeSky();
}
function errorWeather(message){weather=null;delete document.body.dataset.homeWeather;delete document.body.dataset.homeWeatherNight;icon.textContent="◇";temp.textContent="—";locationEl.textContent=active?.name||"Local weather";desc.textContent="Weather unavailable";status.textContent=message;source.hidden=true;clearForecast();describeSky();}
function clearWeather(){controller?.abort();controller=null;active=null;weather=null;refreshAt=0;forgetPreference();select.value="";delete document.body.dataset.homeWeather;delete document.body.dataset.homeWeatherNight;icon.textContent="◇";temp.textContent="—";locationEl.textContent="Local weather";desc.textContent="Choose your area";status.textContent="Location is optional.";source.hidden=true;clearForecast();describeSky()}
async function refresh(force=false){if(!active||!visibleHome()||(!force&&Date.now()<refreshAt))return;controller?.abort();const c=new AbortController();controller=c;const selection=active;status.textContent="Updating weather…";refreshAt=Date.now()+20*60*1000;
 try{const response=await fetch("/api/weather",{method:"POST",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",headers:{"Content-Type":"application/json"},body:JSON.stringify({lat:selection.lat,lon:selection.lon}),signal:c.signal});
 const data=await response.json();if(c.signal.aborted||selection!==active)return;if(!response.ok)throw Error(data.error||"Weather temporarily unavailable.");if(!Number.isFinite(data.temperatureC))throw Error("Weather data is incomplete.");setWeather(data)
 }catch(e){if(c.signal.aborted||selection!==active)return;errorWeather(e.message||"Please try again later.")}finally{if(controller===c)controller=null}
}
function choose(name,lat,lon){if(!Number.isFinite(Number(lat))||!Number.isFinite(Number(lon)))return;active={name,lat:rounded(lat),lon:rounded(lon)};active.saved=savePreference(active);refresh(true)}
select.addEventListener("change",()=>{const city=cities.find(x=>x[0]===select.value);if(city)choose(city[0],city[1],city[2])});
$("homeWeatherUseLocation").addEventListener("click",()=>{if(!navigator.geolocation){status.textContent="Location unavailable. Choose a city instead.";details.open=true;return}status.textContent="Waiting for your device’s location permission…";
 navigator.geolocation.getCurrentPosition(p=>{if(!visibleHome())return;choose("Approximate location",p.coords.latitude,p.coords.longitude)},()=>{status.textContent="Location not available. Choose a city instead.";details.open=true},{enableHighAccuracy:false,timeout:8000,maximumAge:600000});
});
$("homeWeatherClear").addEventListener("click",clearWeather);
$("homeWeatherRefresh").addEventListener("click",()=>{if(active&&Date.now()+18*60*1000>=refreshAt)refresh(true);else if(active)status.textContent="Weather is up to date."});
active=readPreference();if(active){active.saved=true;const savedCity=cities.find(item=>item[0]===active.name);if(savedCity)select.value=savedCity[0];locationEl.textContent=active.name+" · Saved on this browser";status.textContent="Using your saved location.";refresh(true)}
describeSky();clockTick();setInterval(clockTick,1000);setInterval(()=>refresh(),60000);document.addEventListener("visibilitychange",()=>{if(!document.hidden){clockTick();refresh()}});
})();
