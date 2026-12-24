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
if(typeof module!=='undefined'&&module.exports){module.exports={validate,move,runtime,watchUrl,thumbnail,fallback:FALLBACK};return}
const root=document.getElementById('realisticAIspotlight');if(!root)return;
const title=root.querySelector('[data-creator-title]'),note=root.querySelector('[data-creator-meta]'),img=root.querySelector('[data-creator-image]'),
 poster=root.querySelector('[data-creator-poster]'),watch=root.querySelector('[data-creator-watch]'),prev=root.querySelector('[data-creator-prev]'),
 next=root.querySelector('[data-creator-next]'),pause=root.querySelector('[data-creator-pause]'),status=root.querySelector('[data-creator-status]'),
 details=root.querySelector('[data-creator-browse]'),list=root.querySelector('[data-creator-list]');
let items=[],index=0,visible=false,paused=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true,hover=false,focus=false,timer=null;
const key='diamondsite-realistic-ai-promo-v1';
const clear=()=>{if(timer!==null){clearTimeout(timer);timer=null}};
function schedule(){clear();if(visible&&!document.hidden&&!paused&&!hover&&!focus&&items.length>1)timer=setTimeout(()=>select(move(index,items.length,1),false),20000)}
function renderList(){
 const f=document.createDocumentFragment();
 items.forEach((x,i)=>{const b=document.createElement('button');b.type='button';b.className='cinema-catalog-item';b.textContent=x.title+' · '+runtime(x.duration)+' · '+x.creator;if(i===index)b.setAttribute('aria-current','true');b.addEventListener('click',()=>select(i,true));f.appendChild(b)});list.replaceChildren(f);
}
function select(i,manual){
 if(!items.length)return;index=move(i,items.length,0);const x=items[index];
 title.textContent=x.title;title.title=x.officialTitle||x.title;note.textContent=x.creator+' · '+runtime(x.duration)+' · '+(x.genre||'AI drama');
 img.src=thumbnail(x.id);img.alt=x.title+' — official YouTube thumbnail';poster.href=watch.href=watchUrl(x.id);
 watch.textContent='Watch full drama on YouTube ↗';
 try{localStorage.setItem(key,x.id)}catch{}
 prev.disabled=next.disabled=items.length<2;
 pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));
 status.textContent=paused?'Spotlight paused. Each title opens on YouTube.':'Rotating creator spotlights. Each title opens on YouTube.';
 if(details.open)renderList();schedule();
}
prev.addEventListener('click',()=>select(move(index,items.length,-1),true));
next.addEventListener('click',()=>select(move(index,items.length,1),true));
pause.addEventListener('click',()=>{paused=!paused;select(index,true)});
details.addEventListener('toggle',()=>{if(details.open)renderList()});
root.addEventListener('mouseenter',()=>{hover=true;clear()});root.addEventListener('mouseleave',()=>{hover=false;schedule()});
root.addEventListener('focusin',()=>{focus=true;clear()});root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget)){focus=false;schedule()}});
document.addEventListener('visibilitychange',schedule);
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{visible=r.isIntersecting&&r.intersectionRatio>=.15;schedule()},{threshold:[0,.15]}).observe(root);
else visible=true;
// The bundled reviewed catalog is immediately usable even if a Pages/CDN refresh
// is interrupted. A successful same-origin refresh can add any number of titles.
items=validate(FALLBACK);let lastId;try{lastId=localStorage.getItem(key)}catch{}
let savedIndex=items.findIndex(x=>x.id===lastId);if(items.length)select(savedIndex<0?0:savedIndex,false);
fetch('/assets/ai-creators.json',{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(raw=>{
 const updated=validate(raw);if(!updated.length)throw Error();const currentId=items[index]?.id;items=updated;
 const prior=items.findIndex(x=>x.id===currentId);select(prior<0?0:prior,false);
}).catch(()=>{if(items.length){status.textContent='Showing reviewed creator spotlights. Each title opens on YouTube.';schedule()}else{status.textContent='Creator list is temporarily unavailable. The featured creator link still opens on YouTube.';prev.disabled=next.disabled=pause.disabled=true}});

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
