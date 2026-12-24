// Explicit US public-address lookup. No D1, cookies, request logging, cache, batch,
// reverse geocoding, autocomplete, or current-device coordinates.
export function addressQuery(value){
  if(typeof value!=='string')return '';
  const q=value.trim().replace(/\s+/g,' ').replace(/^(?:where is|find|show me|locate|map)\s+(?:the address\s+)?/i,'').replace(/\?$/,'').trim();
  return q.length>=8&&q.length<=100&&/^\d{1,6}[a-z]?\s+[a-z0-9][a-z0-9 .,'\-#/]*$/i.test(q)&&/\b(?:street|st|road|rd|avenue|ave|boulevard|blvd|drive|dr|lane|ln|court|ct|circle|cir|way|parkway|pkwy|highway|hwy|place|pl|terrace|ter|trail|trl|loop|route|rte)\b/i.test(q)?q:'';
}
export async function lookupAddress(query, fetchImpl=fetch){
  const q=addressQuery(query);
  const empty=status=>({query:q,status,provider:'us-census',matches:[]});
  if(!q)return empty('not-found');
  try{
    const url=new URL('https://geocoding.geo.census.gov/geocoder/locations/onelineaddress');
    url.searchParams.set('address',q);url.searchParams.set('benchmark','Public_AR_Current');url.searchParams.set('format','json');
    const response=await fetchImpl(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(3500),cache:'no-store'});
    if(!response.ok)return empty('unavailable');
    const data=await response.json();if(!Array.isArray(data?.result?.addressMatches))return empty('unavailable');
    const matches=[],seen=new Set();
    for(const m of data.result.addressMatches){
      const lat=m?.coordinates?.y,lon=m?.coordinates?.x,label=typeof m?.matchedAddress==='string'?m.matchedAddress.trim().slice(0,180):'';
      if(!label||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||seen.has(label.toLowerCase()))continue;
      seen.add(label.toLowerCase());matches.push({label,lat,lon});if(matches.length===3)break;
    }
    return {query:q,status:matches.length===1?'resolved':matches.length>1?'ambiguous':'not-found',provider:'us-census',matches};
  }catch{return empty('unavailable')}
}
const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','Referrer-Policy':'no-referrer'};
const json=(body,status=200)=>Response.json(body,{status,headers});
export async function onRequestPost({request,env}){
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Request origin could not be verified.'},403);
  let body;try{body=await request.json()}catch{return json({error:'Invalid request.'},400)}
  const q=addressQuery(body?.query);
  if(!q||typeof body.query!=='string'||body.query.length>130||body?.publicAddress!==true)return json({error:'Submit a public US street address (number and street name).'},400);
  const result=await lookupAddress(q);
  let answer=null;
  if(false&&body?.ai===true&&env.ASSISTANT?.fetch){
    try{const response=await env.ASSISTANT.fetch('https://diamond-core-internal/ask',{method:'POST',headers:{'content-type':'application/json','x-diamond-host-context':'diamondsite'},body:JSON.stringify({message:q,mode:'auto',requestClass:'site-address-map',siteAddressResult:result,history:[],memory:[]}),signal:AbortSignal.timeout(1500)});
      if(response.ok){const data=await response.json();if(typeof data.answer==='string'&&data.answer.length<=1500)answer=data.answer}
    }catch{}
  }
  return json({...result,answer,approximate:true,documentation:'https://www.census.gov/programs-surveys/geography/technical-documentation/complete-technical-documentation/census-geocoder.html'});
}
