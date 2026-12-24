/* Public, U.S. National Weather Service data. No member, database, IP lookup or
   coordinate history. Only a coarse grid selected by the visitor is accepted. */
const HEADERS={"cache-control":"private, no-store","content-type":"application/json; charset=utf-8","x-content-type-options":"nosniff"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:HEADERS});
const API="https://api.weather.gov";
function grid(value,min,max){if(typeof value!=="number")return null;const n=value;if(!Number.isFinite(n)||n<min||n>max||value===null||value==="")return null;return Math.round(n*10)/10}
function ownURL(value){try{const url=new URL(value);if(url.protocol==="https:"&&url.hostname==="api.weather.gov"&&!url.port&&!url.username&&!url.password)return url.href}catch{}return null}
function kind(text){const s=String(text||"").toLowerCase();if(/thunder|storm|lightning/.test(s))return "storm";if(/snow|flurr|sleet|ice|freezing/.test(s))return "snow";if(/rain|shower|drizzl/.test(s))return "rain";if(/fog|mist|haze|smoke/.test(s))return "fog";if(/cloud|overcast/.test(s))return "cloud";if(/clear|sunny|fair/.test(s))return "clear";return "neutral"}
function iconDay(icon){const s=String(icon||"");if(s.includes("/day/"))return true;if(s.includes("/night/"))return false;return null}
async function get(url,signal){const safe=ownURL(url);if(!safe)throw Error("Invalid forecast endpoint");const response=await fetch(safe,{headers:{"User-Agent":"DiamondSite Weather (https://diamondsite.pages.dev/)","Accept":"application/geo+json"},signal});if(!response.ok){const error=Error("NWS could not provide data");error.status=response.status;throw error}return response.json()}
function locationLabel(point){const p=point?.properties?.relativeLocation?.properties;return [p?.city,p?.state].filter(x=>typeof x==="string"&&x.length<80).join(", ")||"Approximate location"}
function observationResult(data,location){const p=data?.properties,time=Date.parse(p?.timestamp||""),t=p?.temperature?.value;if(!Number.isFinite(time)||Date.now()-time>3*60*60*1000||time>Date.now()+600000||!Number.isFinite(t)||typeof p?.textDescription!=="string"||!p.textDescription.trim())return null;
const label=p.textDescription.slice(0,100);return {location,temperatureC:Math.round(t),description:label,condition:kind(label),isDaytime:iconDay(p.icon),asOf:new Date(time).toISOString(),basis:"observation",source:"National Weather Service"}}
function futureHour(p,now=Date.now()){const start=Date.parse(p?.startTime||""),end=Date.parse(p?.endTime||"");return Number.isFinite(start)&&(Number.isFinite(end)?end>now:start>=now-60*60*1000)}
function forecastResult(data,location){const p=(data?.properties?.periods||[]).find(p=>futureHour(p));if(!p||!Number.isFinite(p.temperature)||typeof p.shortForecast!=="string")return null;const t=p.temperatureUnit==="F"?(p.temperature-32)*5/9:p.temperature;if(!Number.isFinite(t))return null;
const time=Date.parse(p.startTime);return {location,temperatureC:Math.round(t),description:p.shortForecast.slice(0,100),condition:kind(p.shortForecast),isDaytime:typeof p.isDaytime==="boolean"?p.isDaytime:null,asOf:Number.isFinite(time)?new Date(time).toISOString():null,basis:"hourly-forecast",source:"National Weather Service"}}
function temperatureF(p){if(!Number.isFinite(p?.temperature))return null;return Math.round(p.temperatureUnit==="F"?p.temperature:p.temperature*9/5+32)}
function hourlyList(data){return (data?.properties?.periods||[]).filter(p=>futureHour(p)&&temperatureF(p)!==null).slice(0,24).map(p=>({time:p.startTime,temperatureF:temperatureF(p),description:String(p.shortForecast||"").slice(0,90),condition:kind(p.shortForecast),isDaytime:typeof p.isDaytime==="boolean"?p.isDaytime:null,precipitation:Number.isFinite(p.probabilityOfPrecipitation?.value)?p.probabilityOfPrecipitation.value:null}))}
function dailyList(data){const groups=new Map();for(const p of (data?.properties?.periods||[]).slice(0,16)){if(typeof p?.startTime!=="string"||temperatureF(p)===null)continue;const date=p.startTime.slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;const day=groups.get(date)||{date,label:String(p.name||date).slice(0,40),highF:null,lowF:null,description:String(p.shortForecast||"").slice(0,90),condition:kind(p.shortForecast)};if(p.isDaytime){day.highF=temperatureF(p);day.label=String(p.name||date).slice(0,40);day.description=String(p.shortForecast||"").slice(0,90);day.condition=kind(p.shortForecast)}else day.lowF=temperatureF(p);groups.set(date,day)}return [...groups.values()].slice(0,7)}
export async function onRequestPost({request}){
 const origin=request.headers.get("Origin");if(origin&&origin!==new URL(request.url).origin)return json({error:"Weather requires the DiamondSite origin."},403);
 if(!request.headers.get("Content-Type")?.includes("application/json"))return json({error:"Use JSON."},415);
 let body;try{const text=await request.text();if(text.length>500)throw Error("too large");body=JSON.parse(text)}catch{return json({error:"Invalid weather request."},400)}
 const latitude=grid(body?.lat,-90,90),longitude=grid(body?.lon,-180,180);if(latitude===null||longitude===null)return json({error:"Choose a valid approximate location."},400);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{
  let point;try{point=await get(API+"/points/"+latitude.toFixed(1)+","+longitude.toFixed(1),controller.signal)}catch(error){if(error.status===404)return json({error:"U.S. National Weather Service coverage is not available for this location.",code:"OUTSIDE_COVERAGE"},404);throw error}
  const location=locationLabel(point),stationURL=ownURL(point?.properties?.observationStations),hourlyURL=ownURL(point?.properties?.forecastHourly),dailyURL=ownURL(point?.properties?.forecast);
  // Fetch the current hourly forecast concurrently with the nearest public
  // station observation. A fresh station report is preferred; forecast is
  // explicitly labeled when an observation cannot be obtained.
  const hourly=hourlyURL?get(hourlyURL,controller.signal).then(data=>({current:forecastResult(data,location),hours:hourlyList(data)})).catch(()=>null):Promise.resolve(null);
  const daily=dailyURL?get(dailyURL,controller.signal).then(dailyList).catch(()=>[]):Promise.resolve([]);
  const station=stationURL?get(stationURL,controller.signal).then(async data=>{
   const id=data?.features?.[0]?.properties?.stationIdentifier;if(typeof id!=="string"||!/^[-A-Z0-9]{2,12}$/i.test(id))return null;
   return observationResult(await get(API+"/stations/"+encodeURIComponent(id)+"/observations/latest",controller.signal),location)
  }).catch(()=>null):Promise.resolve(null);
  const [observed,hourData,days]=await Promise.all([station,hourly,daily]);const predicted=hourData?.current,weather=observed||predicted;
  if(!weather)return json({error:"Local weather data is temporarily unavailable.",code:"UPSTREAM_UNAVAILABLE"},503);
  if(weather.isDaytime===null&&predicted)weather.isDaytime=predicted.isDaytime;
  return json({...weather,hourly:hourData?.hours||[],daily:days});
 }catch{return json({error:"Live weather is temporarily unavailable. Try again later.",code:"UPSTREAM_UNAVAILABLE"},503)}finally{clearTimeout(timer)}
}
export function onRequestGet(){return json({error:"Use POST to request local weather."},405)}
