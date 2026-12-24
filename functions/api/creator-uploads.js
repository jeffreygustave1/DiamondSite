// Thin DiamondSite adapter. Canonical DIAMOND Core owns source review and caching.
// Metadata only: no media, database, member identity, or arbitrary external URL.
const URL='https://diamond-core-internal/creator-discovery?feed=bingebites';
const fallback={creator:'BingeBites Drama',playlist:'https://www.youtube.com/playlist?list=UUrCM7u5xb9yHw94MzfqzjKg',items:[],unavailable:true};
export async function onRequestGet({env}){
 const fail=()=>new Response(JSON.stringify(fallback),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
 if(typeof env?.ASSISTANT?.fetch!=='function')return fail();
 try{
  const r=await env.ASSISTANT.fetch(URL,{method:'GET',headers:{accept:'application/json'}});
  if(!r.ok)return fail();const d=await r.json();
  if(!Array.isArray(d?.items)||d.creator!=='BingeBites Drama'||d.playlist!==fallback.playlist)return fail();
  return new Response(JSON.stringify(d),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'public,max-age=900','x-content-type-options':'nosniff'}});
 }catch{return fail()}
}
