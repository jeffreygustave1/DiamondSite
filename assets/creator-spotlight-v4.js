/* Photorealistic AI-drama creator spotlight. At the site owner's instruction
   these creator titles autoplay muted in their card through YouTube's
   official embed player (YouTube's own controls pause/unmute), with creator
   attribution and an Open on YouTube fallback. When a title finishes, the
   next unseen title loads in its place; nothing repeats until the whole
   catalog has played. Player handshake/queue logic lives in
   diamond-drama-player.js. */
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
const sharedPlayer=typeof module!=='undefined'&&module.exports?require('./diamond-drama-player.js'):(typeof window!=='undefined'?window.DiamondDramaPlayer:null);
const embedUrl=(id,autoplay=true,start=0)=>sharedPlayer.embedUrl(id,{autoplay,muted:true,start,origin:typeof window!=='undefined'?window.location.origin:undefined});
const ROTATION_MS=60000;
function shelfAt(items, now=Date.now(), offset=0,count=3){
 const n=items.length;if(!n)return [];
 const slot=Math.floor(now/ROTATION_MS)+offset;
 const step=Math.min(count,n);
 const first=((slot*step)%n+n)%n;
 return Array.from({length:step},(_,i)=>items[(first+i)%n]);
}
if(typeof module!=='undefined'&&module.exports){module.exports={validate,move,runtime,watchUrl,thumbnail,embedUrl,shelfAt,ROTATION_MS,fallback:FALLBACK,chooseNextId:sharedPlayer.chooseNextId,initialSelection:sharedPlayer.initialSelection};return}

const root=document.getElementById('realisticAIspotlight');if(!root)return;
const shelf=root.querySelector('[data-creator-shelf]'),prev=root.querySelector('[data-creator-prev]'),next=root.querySelector('[data-creator-next]'),pause=root.querySelector('[data-creator-pause]'),status=root.querySelector('[data-creator-status]'),details=root.querySelector('[data-creator-browse]'),list=root.querySelector('[data-creator-list]');
if(!shelf)return;
const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
const PLAYED_KEY='diamondsite-realistic-played-v1';
let items=validate(FALLBACK),extraItems=[],visible=false,paused=false,playerObserver=null;
let played=sharedPlayer.loadPlayed(PLAYED_KEY),currentIds=[],history=[],historyIndex=-1;
const players=new Map(),slotStates=[];
const poolItems=()=>{const seen=new Set(),out=[];for(const x of [...items,...extraItems])if(!seen.has(x.id)){seen.add(x.id);out.push(x)}return out};
const itemById=id=>poolItems().find(x=>x.id===id);
const persistPlayed=()=>sharedPlayer.savePlayed(PLAYED_KEY,played);
const TIMELINE_KEY='diamondsite-realistic-timeline-v1';let lastTimelineSave=0;
function persistTimeline(){
 const now=Date.now();if(now-lastTimelineSave<2000)return;lastTimelineSave=now;
 sharedPlayer.saveTimeline(TIMELINE_KEY,{slots:slotStates.filter(Boolean).map(st=>({videoId:st.card.dataset.creatorId,positionSec:st.positionSec||0,durationSec:st.durationSec||0,savedAt:now,playing:!paused&&!st.memberPaused,memberPaused:!!st.memberPaused})),played,spotlightPaused:paused});
}
function persistTimelineNow(){lastTimelineSave=0;persistTimeline()}
function link(x,cls){
 const a=document.createElement('a');a.href=watchUrl(x.id);a.className=cls;a.dataset.diamondSourceTab='true';a.dataset.sourceTitle=x.title;return a;
}
function metaText(x){return x.creator+(Number.isFinite(x.duration)&&x.duration>0?' · '+runtime(x.duration):'')+' · '+(x.genre||'AI drama')}
function renderList(){
 if(!details?.open)return;
 const current=currentIds.map(itemById).filter(Boolean);
 const f=document.createDocumentFragment();for(const x of poolItems()){const a=link(x,'cinema-catalog-item');a.textContent=x.title+(Number.isFinite(x.duration)&&x.duration>0?' · '+runtime(x.duration):'')+' · '+x.creator+' ↗';if(current.some(y=>y.id===x.id))a.setAttribute('aria-current','true');f.appendChild(a)}list.replaceChildren(f);
}
function applyItem(state,x,startAt=0){
 state.x=x;state.card.dataset.creatorId=x.id;
 state.img.hidden=true;state.poster.classList.remove('creator-image-unavailable');
 state.img.src=thumbnail(x.id);state.img.alt=x.title+' — official YouTube thumbnail';
 state.frame.title=x.title+' — plays in this card';state.frame.dataset.videoId=x.id;
 state.positionSec=startAt||0;state.durationSec=x.duration||0;
 state.frame.dataset.src=embedUrl(x.id,!state.memberPaused,startAt);
 state.title.textContent=x.title;state.title.title=x.officialTitle||x.title;
 state.meta.textContent=metaText(x);
 state.watch.href=watchUrl(x.id);state.watch.dataset.sourceTitle=x.title;
 state.source.href=watchUrl(x.id);
}
/* A finished card generates the next unseen title in its place. */
function advance(slot){
 const next=sharedPlayer.chooseNextId(poolItems().map(x=>x.id),played,currentIds);
 const state=slotStates[slot];if(!next||!state)return;
 played=next.played;persistPlayed();
 currentIds[slot]=next.id;history[historyIndex]=[...currentIds];
 const x=itemById(next.id);if(!x)return;
 state.memberPaused=false;applyItem(state,x);state.player.loadVideo(next.id,0);persistTimelineNow();renderList();
}
function observePlayers(){
 playerObserver?.disconnect();
 const byPoster=new Map(slotStates.filter(Boolean).map(st=>[st.poster,st]));
 if(!('IntersectionObserver'in window)){if(!paused)byPoster.forEach(st=>sharedPlayer.queueStart(st.player));return}
 playerObserver=new IntersectionObserver(entries=>{
  const entering=entries.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio);
  for(const entry of entries)if(!entry.isIntersecting&&!byPoster.get(entry.target)?.memberPaused)byPoster.get(entry.target)?.player.pause();
  if(!paused&&!document.hidden)for(const entry of entering)sharedPlayer.queueStart(byPoster.get(entry.target)?.player);
 },{rootMargin:'300px 0px',threshold:[0,0.2,0.5]});
 byPoster.forEach((st,poster)=>playerObserver.observe(poster));
}
function pausePlayers(){players.forEach(player=>player.pause())}
function resumeVisible(){
 if(paused||document.hidden)return;
 for(const st of slotStates){if(!st||st.memberPaused)continue;const r=st.poster.getBoundingClientRect();if(r.bottom>-300&&r.top<window.innerHeight+300)sharedPlayer.queueStart(st.player)}
}
function renderStatus(){
 prev.disabled=historyIndex<=0;next.disabled=poolItems().length<=3;pause.disabled=poolItems().length<=3;
 pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));
 status.textContent=paused?'Spotlight paused. Use Previous or Next to change titles.':'Videos autoplay muted in their card — use YouTube’s sound button in the card to unmute one. When one finishes, a new title loads automatically; titles do not repeat until you have seen them all, and each card keeps playing on its timeline when you come back.';
}
function render(ids,starts=[],memberPausedFlags=[]){
 for(const player of players.values())player.destroy();
 players.clear();slotStates.length=0;currentIds=[...ids];
 const f=document.createDocumentFragment();
 currentIds.forEach((id,slot)=>{
  const x=itemById(id);if(!x)return;
  const card=document.createElement('article');card.className='creator-shelf-card';
  const poster=document.createElement('div');poster.className='creator-poster';
  const img=document.createElement('img');img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{img.hidden=true;poster.classList.add('creator-image-unavailable')});
  const frame=document.createElement('iframe');frame.className='creator-inline-player';frame.id='diamond-drama-realistic-'+slot+'-'+x.id;frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
  const title=document.createElement('h3');title.className='creator-shelf-title';
  const meta=document.createElement('p');meta.className='creator-shelf-meta discover-note';
  const watch=link(x,'creator-watch-link');watch.textContent='Watch larger · DiamondSite tab';
  const source=document.createElement('a');source.className='creator-source-link';source.target='_blank';source.rel='noopener noreferrer';source.textContent='Open on YouTube ↗';
  const state={card,poster,img,frame,title,meta,watch,source,x,player:null,memberPaused:!!memberPausedFlags[slot],positionSec:starts[slot]||0,durationSec:0,playing:false};
  const player=sharedPlayer.createPlayer(frame,{
   shouldPlay:()=>!paused&&!state.memberPaused&&!document.hidden&&frame.isConnected,
   onState:s=>{state.memberPaused=!!s.memberPaused;state.playing=!!s.playing;if(Number.isFinite(s.currentTime)&&s.currentTime>0)state.positionSec=s.currentTime;if(s.duration>0)state.durationSec=s.duration;persistTimeline()},
   onEnded:()=>advance(slot),
  });
  state.player=player;players.set(frame,player);slotStates[slot]=state;
  applyItem(state,x,starts[slot]||0);if(state.memberPaused){player.memberPaused=true;frame.src=frame.dataset.src}
  poster.append(img,frame);card.append(poster,title,meta,watch,source);f.appendChild(card);
 });
 shelf.replaceChildren(f);observePlayers();renderStatus();renderList();requestAnimationFrame(()=>resumeVisible());setTimeout(resumeVisible,700);if(!window.__diamondDramaScrollWatch){window.__diamondDramaScrollWatch=1;let tick=false;addEventListener('scroll',()=>{if(tick)return;tick=true;setTimeout(()=>{tick=false;document.dispatchEvent(new Event('diamondsite:drama-resume'))},350)},{passive:true})}document.addEventListener('diamondsite:drama-resume',resumeVisible);
}
function restoreTimeline(){
 const saved=sharedPlayer.loadTimeline(TIMELINE_KEY);
 if(!saved?.slots?.length)return false;
 const catalog=poolItems().map(x=>({id:x.id,duration:x.duration||0}));
 const valid=saved.slots.filter(s=>catalog.some(c=>c.id===s.videoId));
 if(!valid.length)return false;
 if(Array.isArray(saved.played))played=saved.played;
 paused=saved.spotlightPaused===true;
 const showing=valid.map(s=>s.videoId),ids=[],starts=[],flags=[];
 valid.forEach((slot,i)=>{
  const result=sharedPlayer.advanceTimeline(slot,Date.now(),catalog,played,showing);
  played=result.played;showing[i]=result.videoId;
  ids.push(result.videoId);starts.push(result.positionSec);flags.push(slot.memberPaused===true); /* not-yet-playing is NOT member-paused: that poisoned mobile autoplay forever */
 });
 persistPlayed();
 history=[ids];historyIndex=0;
 render(ids,starts,flags);persistTimelineNow();
 return true;
}
function selectFresh(){
 const selection=sharedPlayer.initialSelection(poolItems().map(x=>x.id),played,3);
 played=selection.played;persistPlayed();
 history=history.slice(0,historyIndex+1);history.push(selection.ids);historyIndex=history.length-1;
 render(selection.ids);persistTimelineNow();
}
prev.addEventListener('click',()=>{if(historyIndex>0){historyIndex--;render(history[historyIndex])}});
next.addEventListener('click',()=>{if(historyIndex<history.length-1){historyIndex++;render(history[historyIndex])}else selectFresh()});
pause.addEventListener('click',()=>{paused=!paused;renderStatus();if(paused)pausePlayers();else resumeVisible()});
details?.addEventListener('toggle',renderList);
document.addEventListener('visibilitychange',()=>{persistTimelineNow();if(document.hidden)pausePlayers();else resumeVisible()});
window.addEventListener('beforeunload',persistTimelineNow);
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{visible=r.isIntersecting},{threshold:0}).observe(root);
else visible=true;
if(!restoreTimeline())selectFresh();
fetch('/assets/ai-creators.json',{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(raw=>{
 const updated=validate(raw);if(!updated.length)throw Error();items=updated;
 if(currentIds.some(id=>!itemById(id)))selectFresh();else{renderStatus();renderList()}
}).catch(()=>{});
const taskStatus=root.querySelector('[data-creator-task-status]'),latest=root.querySelector('[data-creator-latest]');
let lastCheck=0,checking=false;
async function refreshUploads(){
 if(!taskStatus||!latest||document.hidden||!visible||checking||Date.now()-lastCheck<900000)return;
 checking=true;lastCheck=Date.now();taskStatus.textContent='Background catalog check: checking public creator uploads…';
 try{
  const r=await fetch('/api/creator-uploads',{credentials:'same-origin',signal:AbortSignal.timeout(10000)});
  if(!r.ok&&r.status!==503)throw Error();const d=await r.json();if(!Array.isArray(d.items))throw Error();
  const stale=!r.ok&&d.unavailable===true&&d.stale===true&&Number.isFinite(Date.parse(d.metadataVerifiedAt));if(!r.ok&&!stale)throw Error();
  const known=new Set(poolItems().map(x=>x.id)), unseen=d.items.filter(x=>x?.review==='unreviewed'&&x?.playback==='external'&&/^[-_a-zA-Z0-9]{11}$/.test(x.id)&&typeof x.title==='string'&&!known.has(x.id));
  for(const x of unseen)extraItems.push({id:x.id,title:x.title,officialTitle:x.title,duration:Number.isFinite(x.duration)?x.duration:0,genre:'AI drama',creator:typeof x.creator==='string'?x.creator:'BingeBites Drama',source:watchUrl(x.id)});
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
