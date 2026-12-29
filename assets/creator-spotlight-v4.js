/* Photorealistic AI-drama creator spotlight. At the site owner's instruction
   these creator titles play in their card through YouTube's official embed
   player (muted autoplay, tap for sound), with creator attribution and an
   Open on YouTube fallback. Cards never auto-rotate away while playing. */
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
const embedUrl=(id,autoplay=true)=>'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(id)+'?playsinline=1&controls=1&rel=0&enablejsapi=1'+(autoplay?'&autoplay=1&mute=1':'');
const playerCommand=(frame,func)=>{try{frame.contentWindow?.postMessage(JSON.stringify({event:'command',func,args:[]}),'https://www.youtube-nocookie.com')}catch{}};
const ROTATION_MS=60000;
function shelfAt(items, now=Date.now(), offset=0,count=3){
 const n=items.length;if(!n)return [];
 const slot=Math.floor(now/ROTATION_MS)+offset;
 const step=Math.min(count,n);
 const first=((slot*step)%n+n)%n;
 return Array.from({length:step},(_,i)=>items[(first+i)%n]);
}
if(typeof module!=='undefined'&&module.exports){module.exports={validate,move,runtime,watchUrl,thumbnail,embedUrl,shelfAt,ROTATION_MS,fallback:FALLBACK};return}

const root=document.getElementById('realisticAIspotlight');if(!root)return;
const shelf=root.querySelector('[data-creator-shelf]'),prev=root.querySelector('[data-creator-prev]'),next=root.querySelector('[data-creator-next]'),pause=root.querySelector('[data-creator-pause]'),status=root.querySelector('[data-creator-status]'),details=root.querySelector('[data-creator-browse]'),list=root.querySelector('[data-creator-list]');
if(!shelf)return;
const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
let items=validate(FALLBACK),visible=false,paused=reducedMotion,hover=false,focus=false,offset=0,shelfEpoch=Math.floor(Date.now()/86400000)*86400000,shown='',playerObserver=null;
const clear=()=>{};
/* No timed rotation: a playing card must never be cut off. Titles change
   only with Previous/Next. */
function schedule(){}
function observePlayers(){
 playerObserver?.disconnect();
 const frames=[...shelf.querySelectorAll('iframe.creator-inline-player')];
 if(!('IntersectionObserver'in window)){frames.forEach(frame=>{if(!frame.getAttribute('src'))frame.src=frame.dataset.src});return}
 playerObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){
   const frame=entry.target;
   if(entry.isIntersecting){
    if(!frame.getAttribute('src'))frame.src=frame.dataset.src;
    else if(!reducedMotion&&!paused&&!document.hidden)playerCommand(frame,'playVideo');
   }else if(frame.getAttribute('src'))playerCommand(frame,'pauseVideo');
  }
 },{rootMargin:'200px 0px',threshold:0});
 frames.forEach(frame=>playerObserver.observe(frame));
}
function pausePlayers(){shelf.querySelectorAll('iframe.creator-inline-player').forEach(frame=>playerCommand(frame,'pauseVideo'))}
function link(x,cls){
 const a=document.createElement('a');a.href=watchUrl(x.id);a.className=cls;a.dataset.diamondSourceTab='true';a.dataset.sourceTitle=x.title;return a;
}
function renderList(current){
 if(!details?.open)return;
 const f=document.createDocumentFragment();items.forEach(x=>{const a=link(x,'cinema-catalog-item');a.textContent=x.title+' · '+runtime(x.duration)+' · '+x.creator+' ↗';if(current.some(y=>y.id===x.id))a.setAttribute('aria-current','true');f.appendChild(a)});list.replaceChildren(f);
}
function render(){
 const current=shelfAt(items,shelfEpoch,offset);
 const signature=current.map(x=>x.id).join(',');
 if(signature!==shown){
 const f=document.createDocumentFragment();
 for(const x of current){
 const card=document.createElement('article');card.className='creator-shelf-card';card.dataset.creatorId=x.id;
 const poster=document.createElement('div');poster.className='creator-poster';
 const img=document.createElement('img');img.src=thumbnail(x.id);img.alt=x.title+' — official YouTube thumbnail';img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{img.hidden=true;poster.classList.add('creator-image-unavailable')});
 const frame=document.createElement('iframe');frame.className='creator-inline-player';frame.dataset.src=embedUrl(x.id,!reducedMotion);frame.title=x.title+' — plays in this card';frame.loading='lazy';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
 let badge;
 if(reducedMotion){badge=document.createElement('span');badge.className='creator-watch-badge';badge.textContent='Tap play · plays in card'}
 else{badge=document.createElement('button');badge.type='button';badge.className='creator-watch-badge creator-sound-button';badge.textContent='🔇 Playing muted · tap for sound';badge.setAttribute('aria-label','Unmute '+x.title);badge.addEventListener('click',()=>{shelf.querySelectorAll('iframe.creator-inline-player').forEach(other=>{if(other!==frame)playerCommand(other,'mute')});const unmute=()=>{playerCommand(frame,'unMute');playerCommand(frame,'playVideo')};if(!frame.getAttribute('src')){frame.addEventListener('load',unmute,{once:true});frame.src=frame.dataset.src}else unmute();badge.textContent='🔊 Sound on'})}
 const title=document.createElement('h3');title.className='creator-shelf-title';title.textContent=x.title;title.title=x.officialTitle||x.title;
 const meta=document.createElement('p');meta.className='creator-shelf-meta discover-note';meta.textContent=x.creator+' · '+runtime(x.duration)+' · '+(x.genre||'AI drama');
 const watch=link(x,'creator-watch-link');watch.textContent='Watch larger · DiamondSite tab';
 const source=document.createElement('a');source.href=watchUrl(x.id);source.className='creator-source-link';source.target='_blank';source.rel='noopener noreferrer';source.textContent='Open on YouTube ↗';
 poster.append(img,frame,badge);card.append(poster,title,meta,watch,source);f.appendChild(card);
 }shelf.replaceChildren(f);shown=signature;observePlayers();
 }
 prev.disabled=next.disabled=items.length<=3;pause.disabled=items.length<=3;
 pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));
 status.textContent=paused?'Spotlight paused. Use Previous or Next to change titles.':reducedMotion?'Videos play in their card when you tap play. Titles change only with Previous or Next.':'Videos autoplay muted in their card — tap a video for sound and controls. Titles will not rotate away while playing; use Previous or Next to change them.';
 renderList(current);schedule();
}
prev.addEventListener('click',()=>{offset--;render()});
next.addEventListener('click',()=>{offset++;render()});
pause.addEventListener('click',()=>{paused=!paused;render();if(paused)pausePlayers();else if(!reducedMotion)observePlayers()});
details?.addEventListener('toggle',()=>renderList(shelfAt(items,shelfEpoch,offset)));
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
  for(const x of unseen){const a=document.createElement('a');a.href=watchUrl(x.id);a.dataset.diamondSourceTab='true';a.dataset.sourceTitle=x.title;a.textContent=x.title+' · plays inside DiamondSite';a.className='cinema-catalog-item';f.appendChild(a)}
  latest.replaceChildren(f);
  taskStatus.textContent=stale?'DIAMOND Core: Live creator feed unavailable. Showing '+d.items.length+' previously verified uploads (last verified '+new Date(d.metadataVerifiedAt).toLocaleString()+'), '+unseen.length+' outside our reviewed list.':'DIAMOND Core: '+d.items.length+' creator uploads found, '+unseen.length+' outside our reviewed list, awaiting source review.';
 }catch{taskStatus.textContent='Background catalog check unavailable. The creator videos above and the official playlist remain available.'}
 finally{checking=false}
}
if(taskStatus&&latest){
document.addEventListener('visibilitychange',refreshUploads);
setInterval(refreshUploads,900000);
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{if(r.isIntersecting)refreshUploads()},{threshold:0}).observe(root);
setTimeout(refreshUploads,1000);
}
})();
