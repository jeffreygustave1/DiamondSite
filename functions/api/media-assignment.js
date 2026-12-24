/* Read-only public status adapter. Only the canonical DIAMOND Core computes
   the assignment using the deployed static editorial manifest; no browser input,
   private state, D1, model, external media or arbitrary destination. */
const CORE='https://diamond-core-internal/media-assignment',SCOPE='owner-approved-deployed-film-catalog-read-only-v1';
const TTL=900000,LIMIT=65536;
const ORIGINALS=Object.freeze([
 {id:'the-sealed-letter',path:'/assets/ai-cinema/sealed-letter/preview.mp4',size:372962},
 {id:'the-hidden-mark',path:'/assets/ai-cinema/sealed-letter/continuation.mp4',size:523816}
]);
let memo=null,pending=null;
const headers={'content-type':'application/json; charset=utf-8','x-content-type-options':'nosniff'};
function status(d,code=200){return Response.json(d,{status:code,headers:{...headers,'cache-control':code===200?'public,max-age=900':'no-store'}})}
function unavailable(){return {unavailable:true,assignment:'approved-media-catalog-maintenance',notice:'Central catalog check unavailable; the player can use its two already approved original local previews.'}}
async function readBounded(response){
 if(!response.ok||Number(response.headers.get('content-length')||0)>LIMIT||!response.body)throw Error('Catalog unavailable');
 const reader=response.body.getReader(),decoder=new TextDecoder();let length=0,raw='';
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>LIMIT)throw Error('Catalog too large');raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}
 return JSON.parse(raw)
}
export function validPlan(d){
 if(d?.engine!=='diamond-core'||d.permissionScope!==SCOPE||d.assignment!=='approved-media-catalog-maintenance'||d.generation!==false||d.mediaFetch!==false||d.modelCalls!==false||!Number.isFinite(d.checkedAt))return false;
 return ['original3d','photoreal','modern'].every(kind=>{
  const c=d.channels?.[kind];if(c?.channel!==kind||!Array.isArray(c.sequence)||c.sequence.length>24||!c.sequence.every(id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(id))||new Set(c.sequence).size!==c.sequence.length||!Number.isFinite(c.durationSeconds)||c.durationSeconds<0||c.behavior!=='one-pass-no-loop'||c.status!==(c.sequence.length?'ready':'awaiting-approved-media')||!c.sequence.every((id,i)=>c.next?.[id]===(c.sequence[i+1]||null)))return false;
  return kind!=='original3d'||c.sequence.every(id=>ORIGINALS.some(x=>x.id===id))
 })
}
async function assetHead(assets,origin,item){
 try{const r=await assets.fetch(new Request(new URL(item.path,origin),{method:'HEAD'}));const len=Number(r.headers.get('content-length')||0);return r.ok&&/^video\/mp4(?:;|$)/i.test(r.headers.get('content-type')||'')&&(!len||len===item.size)?item.id:null}catch{return null}
}
export async function requestPlan(env,origin){
 if(typeof env?.ASSETS?.fetch!=='function'||typeof env?.ASSISTANT?.fetch!=='function')throw Error('Binding unavailable');
 const raw=await readBounded(await env.ASSETS.fetch(new Request(new URL('/assets/cinema-catalog.json',origin))));
 const catalog={schemaVersion:raw.schemaVersion,original3d:raw.original3d,photoreal:raw.photoreal,modern:raw.modern};
 if(catalog.schemaVersion!==1||!Object.values(catalog).slice(1).every(Array.isArray))throw Error('Invalid catalog');
 const availableOriginals=(await Promise.all(ORIGINALS.map(x=>assetHead(env.ASSETS,origin,x)))).filter(Boolean);
 const payload=JSON.stringify({host:'diamondsite',catalog,availableOriginals});if(new TextEncoder().encode(payload).byteLength>LIMIT)throw Error('Catalog too large');
 const d=await readBounded(await env.ASSISTANT.fetch(CORE,{method:'POST',headers:{'content-type':'application/json'},body:payload}));
 if(!validPlan(d))throw Error('Invalid canonical assignment');return d
}
export async function onRequestGet({env,request,waitUntil}={}){
 const url=new URL(request.url);if(url.search)return status({error:'This read-only assignment accepts no arguments.'},400);
 const now=Date.now(),cache=globalThis.caches?.default,key=new Request(new URL('/api/media-assignment-catalog-cache-v1',url));
 if(memo&&now-memo.at<TTL)return status(memo.data,memo.data.unavailable?503:200);
 try{const hit=await cache?.match(key);if(hit){const saved=await hit.json();if(now-saved.at>=0&&now-saved.at<TTL&&(saved.data?.unavailable===true||validPlan(saved.data))){memo=saved;return status(saved.data,saved.data.unavailable?503:200)}}}catch{}
 if(!pending)pending=(async()=>{let data;try{data=await requestPlan(env,url.origin)}catch{data=unavailable()}memo={at:Date.now(),data};if(cache&&waitUntil)waitUntil(cache.put(key,Response.json(memo,{headers:{'cache-control':'public,max-age=900'}})).catch(()=>{}));return memo})().finally(()=>pending=null);
 const result=await pending;return status(result.data,result.data.unavailable?503:200)
}
