/* Photorealistic AI-drama creator discovery. These public watch-page metadata
   entries are promotional links only. Never construct an embedded media player
   from these external entries: their music rights or tracks are not verified. */
(function(){
'use strict';
const FALLBACK={"schemaVersion":1,"entries":[{"id":"vDMwHnG2foI","title":"My Island, My Rules","officialTitle":"[FULL] I Was the Company Loser... Until I Awakened a Survival System on a Deserted Island!","duration":3854,"genre":"Survival · Adventure","creator":"BingeBites Drama","source":"https://www.youtube.com/channel/UCrCM7u5xb9yHw94MzfqzjKg","playback":"external","inlineMusicRights":"unverified"},{"id":"EOLpmYI2A7g","title":"The Wicked Stepmom","officialTitle":"[FULL] She Became the Hated Stepmom… Her Husband Gave Her 30 Days to Change!","duration":4535,"genre":"Family · Fantasy","creator":"BingeBites Drama","source":"https://www.youtube.com/channel/UCrCM7u5xb9yHw94MzfqzjKg","playback":"external","inlineMusicRights":"unverified"},{"id":"j58TnaLUEnw","title":"The Wealthy Family's Adorable Tot","officialTitle":"[FULL] ✨ My Real Mother is a Billionaire?The Wealthy Family's Adorable Tot Searches for Fam","duration":3865,"genre":"Family · Mystery","creator":"BingeBites Drama","source":"https://www.youtube.com/channel/UCrCM7u5xb9yHw94MzfqzjKg","playback":"external","inlineMusicRights":"unverified"},{"id":"0jrqBGyyo9k","title":"Reborn as the King of Doom","officialTitle":"[FULL] Betrayed by My Enemies | Reborn as the King of Doom","duration":4161,"genre":"Survival · Thriller","creator":"BingeBites Drama","source":"https://www.youtube.com/channel/UCrCM7u5xb9yHw94MzfqzjKg","playback":"external","inlineMusicRights":"unverified"},{"id":"ownZes4ocYs","title":"Seven Days Off Limits","officialTitle":"[FULL] She Made a 7-Day Bet With Her Best Friend’s Billionaire Dad! | SEVEN DAYS OFF LIMITS","duration":2602,"genre":"Romance · Family","creator":"BingeBites Drama","source":"https://www.youtube.com/channel/UCrCM7u5xb9yHw94MzfqzjKg","playback":"external","inlineMusicRights":"unverified"},{"id":"dGUKpS-xikA","title":"The Wolf Cub Who Called Me Mom","officialTitle":"[FULL] One Little Boy Made an Entire Wolf Pack Kneel | The Wolf Cub Who Called Me Mom","duration":3774,"genre":"Supernatural · Family","creator":"BingeBites Drama","source":"https://www.youtube.com/channel/UCrCM7u5xb9yHw94MzfqzjKg","playback":"external","inlineMusicRights":"unverified"},{"id":"7DJzg2gMvVE","title":"Moonlit Luna Rising","officialTitle":"[FULL] I Escaped My Abusive Ex & Awakened as the Alpha's Fated Mate! | Moonlit Luna Rising","duration":4103,"genre":"Fantasy · Romance","creator":"BingeBites Drama","source":"https://www.youtube.com/channel/UCrCM7u5xb9yHw94MzfqzjKg","playback":"external","inlineMusicRights":"unverified"},{"id":"Rvcl27ChY-Q","title":"Six Minutes","officialTitle":"Six Minutes Film","duration":2544,"genre":"Psychological mystery · Drama","creator":"Afro Futcha","source":"https://afrofutcha.com/how-i-made-six-minutes-my-first-fully-ai-generated-feature-film/","playback":"external","inlineMusicRights":"music-credited"}]};
function validate(raw){
 const seen=new Set(),out=[];
 for(const x of raw?.schemaVersion===1&&Array.isArray(raw.entries)?raw.entries:[]){
  if(!x||typeof x.id!=='string'||!/^[-_a-zA-Z0-9]{11}$/.test(x.id)||seen.has(x.id)||typeof x.title!=='string'||
     typeof x.creator!=='string'||!Number.isFinite(x.duration)||x.duration<=0||x.playback!=='external')continue;
  seen.add(x.id);out.push(x);
 }
 return out;
}
const move=(i,n,d)=>n>1?(i+d+n)%n:0;
function runtime(s){s=Math.floor(s);const h=Math.floor(s/3600),m=Math.floor(s/60)%60,r=s%60;return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(r).padStart(2,'0')}
const watchUrl=id=>'https://www.youtube.com/watch?v='+encodeURIComponent(id);
const thumbnail=id=>'https://i.ytimg.com/vi/'+encodeURIComponent(id)+'/hqdefault.jpg';
const ROTATION_MS=60000;
function shelfAt(items, now=Date.now(), offset=0,count=3){
 const n=items.length;if(!n)return [];
 const slot=Math.floor(now/ROTATION_MS)+offset;
 const step=Math.min(count,n);
 const first=((slot*step)%n+n)%n;
 return Array.from({length:step},(_,i)=>items[(first+i)%n]);
}
if(typeof module!=='undefined'&&module.exports){module.exports={validate,move,runtime,watchUrl,thumbnail,shelfAt,ROTATION_MS,fallback:FALLBACK};return}

const root=document.getElementById('realisticAIspotlight');if(!root)return;
const shelf=root.querySelector('[data-creator-shelf]'),prev=root.querySelector('[data-creator-prev]'),next=root.querySelector('[data-creator-next]'),pause=root.querySelector('[data-creator-pause]'),status=root.querySelector('[data-creator-status]'),details=root.querySelector('[data-creator-browse]'),list=root.querySelector('[data-creator-list]');
if(!shelf)return;
let items=validate(FALLBACK),visible=false,paused=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true,hover=false,focus=false,timer=null,offset=0,frozen=Date.now(),shown='';
const clear=()=>{if(timer!==null){clearTimeout(timer);timer=null}};
function schedule(){
 clear();if(visible&&!document.hidden&&!paused&&!hover&&!focus&&items.length>3)timer=setTimeout(()=>render(),ROTATION_MS-Date.now()%ROTATION_MS+30);
}
function link(x,cls){
 const a=document.createElement('a');a.href=watchUrl(x.id);a.target='_blank';a.rel='noopener noreferrer';a.className=cls;a.dataset.diamondExternalSource='true';a.addEventListener('click',event=>event.stopPropagation());return a;
}
function renderList(current){
 if(!details?.open)return;
 const f=document.createDocumentFragment();items.forEach(x=>{const a=link(x,'cinema-catalog-item');a.textContent=x.title+' · '+runtime(x.duration)+' · '+x.creator+' ↗';if(current.some(y=>y.id===x.id))a.setAttribute('aria-current','true');f.appendChild(a)});list.replaceChildren(f);
}
function render(){
 const current=shelfAt(items,paused?frozen:Date.now(),offset);
 const signature=current.map(x=>x.id).join(',');
 if(signature!==shown){
 const f=document.createDocumentFragment();
 for(const x of current){
 const card=document.createElement('article');card.className='creator-shelf-card';card.dataset.creatorId=x.id;
 const poster=link(x,'creator-poster');poster.setAttribute('aria-label','Watch '+x.title+' at source on YouTube (opens another tab)');
 const img=document.createElement('img');img.src=thumbnail(x.id);img.alt=x.title+' — official YouTube thumbnail';img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{img.hidden=true;poster.classList.add('creator-image-unavailable')});
 const badge=document.createElement('span');badge.className='creator-watch-badge';badge.textContent='YouTube · External';const play=document.createElement('span');play.className='creator-source-play';play.setAttribute('aria-hidden','true');play.textContent='▶';
 const title=document.createElement('h3');title.className='creator-shelf-title';title.textContent=x.title;title.title=x.officialTitle||x.title;
 const meta=document.createElement('p');meta.className='creator-shelf-meta discover-note';meta.textContent=x.creator+' · '+runtime(x.duration)+' · '+(x.genre||'AI drama');
 const watch=link(x,'creator-watch-link');watch.textContent='▶ Watch at source · YouTube ↗';
 poster.append(img,play,badge);card.append(poster,title,meta,watch);f.appendChild(card);
 }shelf.replaceChildren(f);shown=signature;
 }
 prev.disabled=next.disabled=items.length<=3;pause.disabled=items.length<=3;
 pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));
 status.textContent=(paused?'Spotlight paused. ':'Creator recommendations automatically change every minute. ')+items.length+' verified external creator titles; each opens on YouTube.';
 renderList(current);schedule();
}
prev.addEventListener('click',()=>{offset--;render()});
next.addEventListener('click',()=>{offset++;render()});
pause.addEventListener('click',()=>{paused=!paused;if(paused)frozen=Date.now();render()});
details?.addEventListener('toggle',()=>renderList(shelfAt(items,paused?frozen:Date.now(),offset)));
root.addEventListener('mouseenter',()=>{hover=true;clear()});root.addEventListener('mouseleave',()=>{hover=false;if(!focus)render()});
root.addEventListener('focusin',()=>{focus=true;clear()});root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget)){focus=false;if(!hover)render()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!hover&&!focus)render();else clear()});
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{visible=r.isIntersecting;if(visible&&!hover&&!focus)render();else clear()},{threshold:0}).observe(root);
else visible=true;
render();
fetch('/assets/ai-creators.json',{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(raw=>{
 const updated=validate(raw);if(!updated.length)throw Error();items=updated;render();
}).catch(()=>{schedule()});
const taskStatus=root.querySelector('[data-creator-task-status]'),latest=root.querySelector('[data-creator-latest]');
let lastCheck=0,checking=false;
async function refreshUploads(){
 if(!taskStatus||!latest||document.hidden||!visible||checking||Date.now()-lastCheck<900000)return;
 checking=true;lastCheck=Date.now();taskStatus.textContent='Background catalog check: checking public creator uploads…';
 try{
  const r=await fetch('/api/creator-uploads',{credentials:'same-origin',signal:AbortSignal.timeout(10000)});
  if(!r.ok&&r.status!==503)throw Error();const d=await r.json();if(!Array.isArray(d.items))throw Error();
  const stale=!r.ok&&d.unavailable===true&&d.stale===true&&Number.isFinite(Date.parse(d.metadataVerifiedAt));if(!r.ok&&!stale)throw Error();
  const known=new Set(items.map(x=>x.id)), unseen=d.items.filter(x=>x?.review==='unreviewed'&&x?.playback==='external'&&/^[-_a-zA-Z0-9]{11}$/.test(x.id)&&typeof x.title==='string'&&!known.has(x.id));
  const f=document.createDocumentFragment();
  for(const x of unseen){const a=document.createElement('a');a.href=watchUrl(x.id);a.target='_blank';a.rel='noopener noreferrer';a.textContent=x.title+' ↗';a.className='cinema-catalog-item';f.appendChild(a)}
  latest.replaceChildren(f);
  taskStatus.textContent=stale?'DIAMOND Core: Live creator feed unavailable. Showing '+d.items.length+' previously verified upload links (last verified '+new Date(d.metadataVerifiedAt).toLocaleString()+'), '+unseen.length+' outside our reviewed promotion list. External links only; no inline films approved.':'DIAMOND Core: '+d.items.length+' creator uploads found, '+unseen.length+' outside our reviewed promotion list. These are external links awaiting source review; no new inline films approved.';
 }catch{taskStatus.textContent='Background catalog check unavailable. Reviewed external links and the official playlist remain available.'}
 finally{checking=false}
}
if(taskStatus&&latest){
document.addEventListener('visibilitychange',refreshUploads);
setInterval(refreshUploads,900000);
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{if(r.isIntersecting)refreshUploads()},{threshold:0}).observe(root);
setTimeout(refreshUploads,1000);
}
})();
