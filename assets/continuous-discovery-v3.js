/* Continuous Discovery: bounded official publisher metadata, no media or account reads. */
(function(){
'use strict';
function canonicalId(value){try{const u=new URL(value);if(!['https:','http:'].includes(u.protocol))return null;return 'https://'+u.host.toLowerCase()+u.pathname.replace(/\/+$/,'')}catch{return null}}
function safeThumbnailUrl(value,source){
 try{
  const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||!(/\.(?:jpe?g|png|webp|avif)$/i.test(u.pathname)))return null;
  const h=u.hostname.toLowerCase(),domain=name=>h===name||h.endsWith('.'+name);
  const allowed=source==='NPR'?(domain('npr.org')||h==='npr.brightspotcdn.com'):source==='NASA'?domain('nasa.gov'):source==='ScienceDaily'?domain('sciencedaily.com'):source==='Phys.org'?(domain('phys.org')||['scx1.b-cdn.net','scx2.b-cdn.net'].includes(h)):false;
  if(!allowed||[...u.searchParams.values()].some(x=>/^(?:video|audio)\/|^(?:mp3|mp4|webm|m4a|wav|ogg|m3u8)$/i.test(x)))return null;
  return u.href;
 }catch{return null}
}
function distinctPage(results,seen){
 const output=[];for(const item of Array.isArray(results)?results:[]){
  const id=canonicalId(item?.url);
  if(!id||seen.has(id)||typeof item.title!=='string'||!item.title.trim()||typeof item.source!=='string'||!item.source.trim())continue;
  seen.add(id);output.push({...item,id});
 }return output;
}
const AUTO_WINDOW=300000;
function freshCheckDue(snapshot,lastRefresh,now){const parsed=Date.parse(snapshot);return Math.max(now+1000,Number.isFinite(parsed)?parsed+AUTO_WINDOW:now+AUTO_WINDOW,lastRefresh+AUTO_WINDOW)}
function canAutoRefresh({eligible,exhausted,due,now,near,visible,busy}){return Boolean(eligible&&exhausted&&due&&now>=due&&near&&visible&&!busy)}
if(typeof module!=='undefined'&&module.exports){module.exports={canonicalId,distinctPage,freshCheckDue,canAutoRefresh,safeThumbnailUrl};return}
const root=document.getElementById('continuousDiscovery');if(!root||root.dataset.ready==='true')return;
root.dataset.ready='true';root.dataset.homeSection='discover';root.classList.add('discovery-panel','continuous-discovery');root.setAttribute('aria-labelledby','continuousDiscoverTitle');
function el(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt)e.textContent=txt;return e}
const header=el('div','continuous-head'),heading=el('h3','','Keep discovering');heading.id='continuousDiscoverTitle';header.append(heading,el('span','continuous-kicker','MORE FROM PUBLISHERS'));
const explain=el('p','continuous-note','Explore additional current stories as you scroll. Each link opens the original publisher; no repeated items within this visit.');
const list=el('div','continuous-list news-feed');list.setAttribute('role','list');
const status=el('p','continuous-status','More stories are ready to check when you reach this section.');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
const controls=el('div','continuous-controls'),load=el('button','continuous-button','Load more stories'),refresh=el('button','continuous-button','Check for fresh stories');load.type=refresh.type='button';refresh.hidden=true;controls.append(load,refresh);
const sentinel=el('div','continuous-sentinel');sentinel.setAttribute('aria-hidden','true');root.append(header,explain,list,status,controls,sentinel);
let nextPage=0,snapshot='',busy=false,exhausted=false,lastRefresh=0,observer=null,autoPaused=false,total=0;
let nearEnd=false,freshTimer=null,freshDue=0,autoEligible=true;
function clearFreshTimer(){if(freshTimer!==null){clearTimeout(freshTimer);freshTimer=null}}
function scheduleFresh(){clearFreshTimer();if(!autoEligible||!exhausted)return;freshDue=freshCheckDue(snapshot,lastRefresh,Date.now());freshTimer=setTimeout(()=>{freshTimer=null;void maybeFresh()},Math.max(1000,freshDue-Date.now()))}
function beginRefresh(automatic=false){clearFreshTimer();lastRefresh=Date.now();nextPage=0;snapshot='';exhausted=false;autoPaused=false;autoEligible=false;state(automatic?'Checking for new publisher stories…':'Checking for genuinely fresh stories…');void more(true)}
function maybeFresh(){if(canAutoRefresh({eligible:autoEligible,exhausted,due:freshDue,now:Date.now(),near:nearEnd,visible:!document.hidden&&root.getClientRects().length>0,busy}))beginRefresh(true)}
const seen=new Set();
const seedExisting=()=>{for(const a of document.querySelectorAll('#newsFeed .news-item[href]')){const id=canonicalId(a.href);if(id)seen.add(id)}};
seedExisting();
const feed=document.getElementById('newsFeed');
if(feed)new MutationObserver(()=>{seedExisting();const existing=new Set([...feed.querySelectorAll('.news-item[href]')].map(a=>canonicalId(a.href)));for(const row of [...list.children])if(existing.has(row.dataset.discoveryId)){row.remove();total=Math.max(0,total-1)}}).observe(feed,{childList:true});
function render(item){
 const row=el('article','continuous-card');row.setAttribute('role','listitem');row.dataset.discoveryId=item.id;
 const a=el('a','continuous-link news-item compact-photo');a.href=item.url.replace(/^http:/,'https:');a.target='_blank';a.rel='noopener noreferrer';
 const thumb=safeThumbnailUrl(item.thumbnail,item.source),visual=el('span','continuous-visual news-image'),fallback=el('span','continuous-visual-fallback','Category · '+(item.category||item.source));fallback.setAttribute('aria-label','Category fallback: '+(item.category||item.source));visual.append(fallback);
 if(thumb){const img=el('img','continuous-image');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.addEventListener('load',()=>{if(Math.min(img.naturalWidth,img.naturalHeight)<64){img.remove();fallback.hidden=false;return}visual.style.setProperty('--thumb',Math.min(96,img.naturalWidth,img.naturalHeight)+'px');visual.classList.add('has-publisher-image');fallback.hidden=true});img.addEventListener('error',()=>{img.remove();fallback.hidden=false});img.src=thumb;visual.append(img)}
 a.append(visual);
 const copy=el('div','continuous-copy news-copy');copy.append(el('span','continuous-source',item.source+(item.category?' · '+item.category:'')),el('strong','',item.title),el('span','continuous-snippet',typeof item.snippet==='string'?item.snippet.slice(0,180):''));
 if(item.publishedAt&&Number.isFinite(Date.parse(item.publishedAt)))copy.append(el('small','continuous-date',new Date(item.publishedAt).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})));a.append(copy);
 a.addEventListener('click',event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;const route=new CustomEvent('diamondsite:open-discovery',{cancelable:true,detail:{url:a.href,title:item.title}});if(!document.dispatchEvent(route))event.preventDefault()});
 row.append(a);list.append(row);total++;
}
function state(message){status.textContent=message;load.disabled=busy;load.hidden=exhausted;refresh.hidden=!exhausted;refresh.disabled=busy;root.setAttribute('aria-busy',String(busy))}
function finish(){exhausted=true;state('You’re caught up with the current publisher snapshot. '+total+' additional '+(total===1?'story':'stories')+' shown. '+(autoEligible?'We’ll check once after the five-minute cache window if you remain near this section.':'Check for fresh stories later.'));scheduleFresh()}
async function more(manual=false){
 if(busy||exhausted||document.hidden||!root.getClientRects().length)return;
 if(!manual&&autoPaused)return;
 busy=true;state('Checking additional publisher stories…');let appended=0;
 try{
  // A bounded burst of at most three small metadata pages skips duplicates already
  // shown in Top Stories. No polling and no background media requests.
  for(let attempt=0;attempt<3&&nextPage!==null;attempt++){
   const params=new URLSearchParams({page:String(nextPage)});if(snapshot)params.set('snapshot',snapshot);
   const r=await fetch('/api/discovery?'+params,{credentials:'same-origin',signal:AbortSignal.timeout(11000)});
   if(!r.ok)throw Error('Unavailable');const data=await r.json();if(!Array.isArray(data.results)||typeof data.snapshot!=='string'||!Array.isArray(data.sources)||data.sources.length===0)throw Error('Unavailable');
   snapshot=data.snapshot;const prior=nextPage;nextPage=Number.isInteger(data.nextPage)&&data.nextPage>=1&&data.nextPage<=6&&(data.reset===true||data.nextPage!==prior)?data.nextPage:null;
   seedExisting();for(const item of distinctPage(data.results,seen)){render(item);appended++}if(appended)autoEligible=true;
   if(appended||nextPage===null)break;
  }
  if(nextPage===null)finish();
  else state(appended?total+' additional publisher stories · Scroll for more or use Load more.':'Already shown these headlines. Use Load more to check the next page.');
 }catch{autoPaused=true;state('Publisher discovery is temporarily unavailable. Your existing stories are still here; use Load more to retry.')}
 finally{busy=false;state(status.textContent)}
}
load.addEventListener('click',()=>{autoPaused=false;void more(true)});
refresh.addEventListener('click',()=>{if(Date.now()-lastRefresh<60000){state('Checked recently. Publisher snapshots refresh every five minutes.');return}beginRefresh(false)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void maybeFresh()});
if('IntersectionObserver'in window){observer=new IntersectionObserver(([entry])=>{nearEnd=entry.isIntersecting;if(nearEnd){if(exhausted)void maybeFresh();else void more()}}, {rootMargin:'0px 0px 240px 0px',threshold:0});observer.observe(sentinel)}
})();
