// Browser-ready isolated catalog adapter, no identity, cookies, raw query URL,
// server query storage, external origin or publication. Existing web results stay first.
const providers=['Roblox Creator Hub','MDN Web Docs','NASA','PubMed / NLM','Project Gutenberg','Wikipedia','GeoNames'];
const ASSET_LIMIT=25*1024*1024, POSTING_BUDGET=3*1024*1024, DOC_BUDGET=1200*1024;
const MAX_INFLATED=24*1024*1024, MAX_POSTING_IDS=1000000, MAX_DOC_BLOCKS=16;
// Explicit user-requested pages only. Bounded source-balanced window expands
// from 200 to 400 links; the same per-page transfer and document limits remain.
const MAX_PAGE=20, MAX_PAGE_SIZE=20, MAX_SOURCE_WINDOW=MAX_PAGE*MAX_PAGE_SIZE;
// One view-owned, in-memory query plan. The WeakMap does not retain a removed panel.
const plans=new WeakMap();
export function createSearchSession(){return Object.freeze({})}
// URL identity for supplemental catalog pagination, not a security token.
// Normalize display-only variations; preserve meaningful query parameters.
function catalogURLKey(raw){
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)return '';
  u.hash='';for(const key of [...u.searchParams.keys()])if(/^(?:utm_.+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|_hsenc|_hsmi)$/i.test(key))u.searchParams.delete(key);
  u.searchParams.sort();return u.hostname.toLowerCase().replace(/^www\./,'')+(u.port?':'+u.port:'')+(u.pathname.replace(/\/+$/,'')||'/')+u.search;
 }catch{return ''}
}
function intersect(a,b){
  if(a==null)return b;
  const out=[];let i=0,j=0;
  while(i<a.length&&j<b.length){if(a[i]===b[j]){out.push(a[i]);i++;j++}else if(a[i]<b[j])i++;else j++}
  return out;
}
function tokens(query){
 if(typeof query!=='string'||query.length>160)throw Error('Invalid discovery query');
 return [...new Set(query.normalize('NFD').replace(/\p{M}/gu,'').normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])].slice(0,8)
}
async function bucket(term,n){
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(term)));
 return ((hash[0]<<8)+hash[1])%n
}
async function decode(bytes,max=MAX_INFLATED){
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
 const chunks=[];let total=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max)throw Error('Inflated response budget');chunks.push(value)}
 }finally{await reader.cancel().catch(()=>{})}
 return JSON.parse(await new Blob(chunks).text());
}
function deltaIds(encoded){
 if(typeof encoded!=='string'||encoded.length>6*MAX_POSTING_IDS)throw Error('Invalid delta posting');
 const bytes=atob(encoded),out=[];let delta=0,shift=0,previous=0;
 for(let i=0;i<bytes.length;i++){
  const n=bytes.charCodeAt(i);delta+=(n&127)*2**shift;
  if(n&128){shift+=7;if(shift>28)throw Error('Invalid variable-length ID')}
  else{if(!delta||!Number.isSafeInteger(previous+delta)||out.length>=MAX_POSTING_IDS)throw Error('Posting overflow');previous+=delta;out.push(previous);delta=0;shift=0}
 }
 if(shift||delta)throw Error('Incomplete variable-length ID');
 return out;
}
function posting(value,version){if(version===2&&Array.isArray(value)&&value.length===2)value=value.map(deltaIds);
 if(!Array.isArray(value)||value.length!==2||value.some(a=>!Array.isArray(a)||a.length>MAX_POSTING_IDS))throw Error('Invalid posting block');
 for(const list of value)for(let i=0;i<list.length;i++)if(!Number.isSafeInteger(list[i])||list[i]<1||(i&&list[i]<=list[i-1]))throw Error('Invalid posting ID');
 return value
}
export async function searchStatic(manifest,query,{load,page=1,limit=20,session=null}={}){
 if(![1,2,3,4].includes(manifest.version)||manifest.bucketCount!==512||manifest.blockSize!==1024||manifest.shards.length>(manifest.version===4?16:12)||manifest.shards.length===0||!Number.isSafeInteger(manifest.indexedCatalogRecords)||manifest.indexedCatalogRecords!==manifest.shards.reduce((n,s)=>n+s.count,0)||typeof load!=='function'||!Number.isInteger(page)||page<1||page>MAX_PAGE||!Number.isInteger(limit)||limit<1||limit>MAX_PAGE_SIZE)throw Error('Invalid manifest or pagination');
 const terms=tokens(query),planKey=terms.join("\u0000"),prior=session&&plans.get(session),reusePlan=prior?.manifest===manifest&&prior.key===planKey;
 const idsByProvider=new Map(providers.map(p=>[p,[]])),counts=reusePlan?{...prior.counts}:{},postingCache=new Map(),docCache=new Map();
 if(session&&!reusePlan)plans.delete(session);
 let transferredPostings=0,transferredDocs=0,reservedPostings=0,reservedDocs=0,exact=true,matchCount=reusePlan?prior.matchCount:0,blocks=0;const started=performance.now();
 async function read(shard,key,name,category){
  const cache=category==='postings'?postingCache:docCache;
  const sizes=category==='postings'?shard.termSizes:shard.docSizes;
  const size=sizes[String(key)];
  if(size===undefined)return category==='postings'?{}:null;
  if(!Number.isSafeInteger(size)||size<1||size>ASSET_LIMIT)throw Error('Invalid manifest size');
  const path=(manifest.version>=3?shard.assetRoot+'/':'')+shard.shard+'/'+name;
  if(manifest.version>=3&&!['discovery-v2','discovery-v3',...(manifest.version===4?['discovery-v4']:[])].includes(shard.assetRoot))throw Error('Unexpected static asset root');
  if(cache.has(path))return cache.get(path);
  if(category==='postings'&&reservedPostings+size>POSTING_BUDGET)throw Error('Posting transfer budget');
  if(category==='docs'&&(reservedDocs+size>DOC_BUDGET||blocks>=MAX_DOC_BLOCKS))throw Error('Document transfer budget');
  if(category==='postings')reservedPostings+=size;else{reservedDocs+=size;blocks++}
  // Reserve once, including requests already in-flight. Parallel result
  // windows can otherwise download the same metadata block twice.
  const pending=(async()=>{
   const bytes=await load(path,size);
   if(bytes.byteLength!==size)throw Error('Static asset size mismatch');
   if(category==='postings')transferredPostings+=size;else transferredDocs+=size;
   return decode(bytes);
  })();
  cache.set(path,pending);return pending
 }
 if(!terms.length)return {matches:0,exact:true,indexedCatalogRecords:manifest.indexedCatalogRecords,results:[],page,pageLimit:MAX_PAGE,displayLimit:MAX_PAGE*limit,hasMore:false,windowLimited:false};
 async function evaluateShard(shard){
  try{
   if(!/^\d{1,2}$/.test(shard.shard)||!Number.isSafeInteger(shard.count)||shard.count<0||!Array.isArray(shard.ranges)||shard.ranges.length>10)throw Error('Invalid shard');
   let all=null,titles=null;
   for(const term of terms){
    const b=await bucket(term,manifest.bucketCount),data=await read(shard,b,'t'+b+'.json.gz','postings');
    const p=Object.hasOwn(data,term)?posting(data[term],manifest.version>=3?2:manifest.version):[[],[]];
    all=intersect(all,p[0]);titles=intersect(titles,p[1]);if(!all.length)break;
   }
   const titleSet=new Set(titles||[]);matchCount+=all.length;
   for(const [first,last,provider] of shard.ranges){
    if(!providers.includes(provider)||!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||last<first)throw Error('Unrecognized source range');
    let n=0;const strong=[],weak=[];
    for(const rid of all)if(rid>=first&&rid<=last){
     n++;const list=titleSet.has(rid)?strong:weak;if(list.length<MAX_SOURCE_WINDOW)list.push({shard,rid,provider,strong:titleSet.has(rid)})
    }
    counts[provider]=(counts[provider]||0)+n;
    idsByProvider.get(provider).push([...strong,...weak])
   }
  }catch(err){exact=false}
 }
 // Bounded three-shard concurrency reduces mobile RTT without overbooking bytes.
 if(!reusePlan)for(let i=0;i<manifest.shards.length;i+=3)await Promise.all(manifest.shards.slice(i,i+3).map(evaluateShard));
 // Multiple shards from the same provider are interleaved, while explicit
 // title matches come first. No huge geographic collection can crowd out
 // the small NASA/Roblox/Gutenberg collections with relevant matches.
 const ordered=new Map();
 for(const [provider,windows] of idsByProvider){
  windows.sort((a,b)=>manifest.shards.indexOf(a[0]?.shard)-manifest.shards.indexOf(b[0]?.shard));
  const out=[];
  for(const strength of [true,false]){
   const queues=windows.map(w=>w.filter(v=>v.strong===strength));
   while(queues.some(q=>q.length)&&out.length<MAX_SOURCE_WINDOW)for(const q of queues)if(q.length&&out.length<MAX_SOURCE_WINDOW)out.push(q.shift())
  }
  ordered.set(provider,out)
 }
 const candidates=reusePlan?prior.candidates:[];
 if(!reusePlan){
  // Rank all title matches before weaker metadata matches while preserving
  // round-robin source diversity within each relevance group.
  for(const strength of [true,false]){const queues=new Map(providers.map(source=>[source,ordered.get(source).filter(item=>item.strong===strength)]));while([...queues.values()].some(x=>x.length))for(const source of providers){const queue=queues.get(source);if(queue.length)candidates.push(queue.shift())}}
  // Partial scans may be incomplete due to budget/transport; never cache
  // their candidate sequence or suggest the resulting count is exact.
  if(session&&exact)plans.set(session,{manifest,key:planKey,candidates,counts:{...counts},matchCount,displayedByLimit:new Map()})
 }
 // Only prior pages in this view and page-size window are compared. The
 // bounded plan holds URL keys only (not account data or query history), so
 // revisiting a page is deterministic and source duplicates are never padded.
 const displayed=exact&&session?plans.get(session)?.displayedByLimit:null;
 let displayedPages=displayed?.get(limit);
 if(displayed&&!displayedPages){displayedPages=new Map();displayed.set(limit,displayedPages)}
 const seenUrls=new Set();
 if(displayedPages)for(const [priorPage,keys] of displayedPages)if(priorPage<page)for(const key of keys)seenUrls.add(key);
 const pageUrls=new Set(),results=[];let displayLimited=false;
 const requested=candidates.slice((page-1)*limit,page*limit);
 async function readCandidate(candidate){
  try{
   const key=Math.floor(candidate.rid/manifest.blockSize),data=await read(candidate.shard,key,'d'+key+'.json.gz','docs');
   const row=data?.[String(candidate.rid)];
   if(!Array.isArray(row)||row.length!==4||row[0]!==candidate.provider||!/^https:\/\//.test(row[2]))throw Error('Invalid metadata record');
   return {source:row[0],title:row[1],url:row[2],snippet:row[3]};
  }catch{return null}
 }
 // Download at most three metadata blocks concurrently, retaining ranked
 // output order, existing transfer caps and the cache's in-flight dedupe.
 for(let i=0;i<requested.length;i+=3){
  for(const row of await Promise.all(requested.slice(i,i+3).map(readCandidate))){
   const key=row?catalogURLKey(row.url):"";
   if(!key||seenUrls.has(key)||pageUrls.has(key)){displayLimited=true;continue}
   pageUrls.add(key);results.push(row);
  }
 }
 if(displayedPages)displayedPages.set(page,[...pageUrls]);
 // Refine only this already loaded page: exact title, then leading phrase; stable ties preserve source balance. No new metadata reads.
 const normalizedQuery=terms.join(" ");const titleRank=row=>{const title=String(row.title||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(" ")||"";return title===normalizedQuery?2:title.startsWith(normalizedQuery+" ")?1:0};results.sort((a,b)=>titleRank(b)-titleRank(a));
 return {indexedCatalogRecords:manifest.indexedCatalogRecords,matches:exact?matchCount:null,exact,providerMatches:counts,page,pageLimit:MAX_PAGE,displayLimit:MAX_PAGE*limit,results,windowLimited:displayLimited||!exact||matchCount>Math.min(candidates.length,MAX_PAGE*limit),hasMore:exact&&page<MAX_PAGE&&candidates.length>page*limit,postingBytes:transferredPostings,documentBytes:transferredDocs,elapsedMilliseconds:Math.round(performance.now()-started),reusedQueryPlan:reusePlan}
}
export function sameOriginStaticLoader(baseUrl){
 const base=new URL(baseUrl,location.href);
 if(base.origin!==location.origin||!base.pathname.endsWith('/'))throw Error('Same-origin catalog required');
 return async(path,size)=>{
  if(!/^(?:discovery-v[234]\/)?\d{1,2}\/[td]\d{1,5}\.json\.gz$/.test(path))throw Error('Unexpected static path');
  const response=await fetch(new URL(path,base),{credentials:'omit',referrerPolicy:'no-referrer',cache:'force-cache',redirect:'error',signal:AbortSignal.timeout(4000)});
  if(!response.ok)throw Error('Discovery data unavailable');
  // Read streamed bytes, not unbounded arrayBuffer on a malformed response.
  const reader=response.body.getReader(),parts=[];let n=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>size)throw Error('Asset exceeds expected length');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}
  if(n!==size)throw Error('Incomplete asset');
  return new Uint8Array(await new Blob(parts).arrayBuffer())
 }
}

// Integration contract: native web output stays authoritative and unchanged.
// Metadata is a separately labelled supplemental collection, not an estimate
// of the web query total. Do not invoke in InPrivate unless product privacy
// rules explicitly permit the same-origin asset requests.
export function supplementWebResults(webResponse,discovery){
 const key=raw=>{try{const u=new URL(raw);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)return '';u.hash='';return u.hostname.toLowerCase().replace(/^www\./,'')+(u.port?':'+u.port:'')+(u.pathname.replace(/\/+$/,'')||'/')+u.search}catch{return ''}};
 const urls=new Set((webResponse?.results||[]).map(row=>key(row?.url)).filter(Boolean));
 const supplemental=[];
 for(const item of discovery?.results||[]){
  const k=key(item?.url);
  if(!k||urls.has(k))continue;
  urls.add(k);supplemental.push({...item,collection:'Licensed public metadata discovery'});
 }
 return {web:webResponse,discovery:{...discovery,results:supplemental,notice:'Exact matches in the independent metadata catalog only; live web results are separate.'}};
}
