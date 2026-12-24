// Public creator discovery only; never retrieve media or use member/AI databases.
const CHANNEL='UCrCM7u5xb9yHw94MzfqzjKg';
const FEED='https://www.youtube.com/feeds/videos.xml?channel_id='+CHANNEL;
const PLAYLIST='https://www.youtube.com/playlist?list=UU'+CHANNEL.slice(2);
const TTL=900000;
let memo=null,pending=null,failedAt=0;
const decode=s=>s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,(m,x)=>{
 const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
 if(x in named)return named[x];const n=x[1]==='x'?parseInt(x.slice(2),16):Number(x.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):m;
});
export function parseUploads(xml){
 if(typeof xml!=='string'||xml.length>262144||!xml.includes('<yt:channelId>'+CHANNEL+'</yt:channelId>'))throw Error('Invalid feed');
 const out=[],seen=new Set();
 for(const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)){
  const field=tag=>m[1].match(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>'))?.[1]||'';
  const id=field('yt:videoId'),title=decode(field('title')).trim().slice(0,300);
  if(field('yt:channelId')!==CHANNEL||!/^[-_a-zA-Z0-9]{11}$/.test(id)||!title||seen.has(id))continue;
  seen.add(id);out.push({id,title,published:field('published').slice(0,40),url:'https://www.youtube.com/watch?v='+id,playback:'external',review:'unreviewed'});
  if(out.length>=30)break;
 }
 return out;
}
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':status===200?'public, max-age=900':'no-store','X-Content-Type-Options':'nosniff'}});
export async function onRequestGet({request,waitUntil}){
 const now=Date.now(),key=new Request(new URL('/api/creator-uploads',request.url));
 if(memo&&now-memo.checkedAt<TTL)return response(memo);
 if(now-failedAt<TTL)return response({creator:'BingeBites Drama',playlist:PLAYLIST,items:[],unavailable:true},503);
 const cache=globalThis.caches?.default;
 try{const hit=await cache?.match(key);if(hit){const data=await hit.clone().json();if(now-data.checkedAt<TTL){memo=data;return hit}}}catch{}
 if(!pending)pending=(async()=>{
  const r=await fetch(FEED,{headers:{Accept:'application/atom+xml'},signal:AbortSignal.timeout(6000),redirect:'error'});
  if(!r.ok)throw Error('Unavailable');
  const reader=r.body.getReader();let bytes=0,xml='';const decoder=new TextDecoder();try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>262144)throw Error('Oversize feed');xml+=decoder.decode(value,{stream:true})}xml+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}
  const items=parseUploads(xml);
  if(!items.length)throw Error('Unavailable');
  const data={checkedAt:Date.now(),creator:'BingeBites Drama',playlist:PLAYLIST,items};
  memo=data;const res=response(data);
  if(cache&&waitUntil)waitUntil(cache.put(key,res.clone()).catch(()=>{}));
  return data;
 })().finally(()=>{pending=null});
 try{return response(await pending)}catch{failedAt=Date.now();return response({creator:'BingeBites Drama',playlist:PLAYLIST,items:[],unavailable:true},503)}
}
