/* Static public creator metadata. At the site owner's instruction these
   titles autoplay muted in their card through YouTube's official embed
   player (YouTube's own controls pause/unmute), with attribution and an Open on
   YouTube fallback. When a title finishes, the next unseen title loads in
   its place; nothing repeats until the whole catalog has played. Player
   handshake/queue logic lives in diamond-drama-player.js. */
(function(){
'use strict';
// Reviewed creator links: official channel UCumI0i5Soy-ZcUb9Hdnvzmg;
// title/author verified via YouTube oEmbed 2026-12-24.
const entries=[
  {
    "title": "He Chose the Rich Girl…",
    "meta": "Fruvella AI · Fruit drama · 15:03",
    "url": "https://youtu.be/gN_iAbWjsk8?is=KBS7_o9jl0BobXCd",
    "image": "https://i.ytimg.com/vi/gN_iAbWjsk8/hqdefault.jpg",
    "label": "Autoplays muted"
  },
  {
    "title": "Everyone Mocked the Ugly Lemon Twin…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=FAZ0fSw2x9U",
    "image": "https://i.ytimg.com/vi/FAZ0fSw2x9U/hqdefault.jpg",
    "label": "Autoplays muted"
  },
  {
    "title": "Her Fiancé Was Secretly Dating Her Mother…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=jOt5QHndUpM",
    "image": "https://i.ytimg.com/vi/jOt5QHndUpM/hqdefault.jpg",
    "label": "Autoplays muted"
  },
  {
    "title": "He Invited His Ex to His Wedding as a Waitress…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=m_BU4qI731c",
    "image": "https://i.ytimg.com/vi/m_BU4qI731c/hqdefault.jpg",
    "label": "Autoplays muted"
  },
  {
    "title": "She Married a Stranger to Save Her Family…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=OrHwwCUmXeU",
    "image": "https://i.ytimg.com/vi/OrHwwCUmXeU/hqdefault.jpg",
    "label": "Autoplays muted"
  }
];
const ROTATION_MS=60000;
function current(now=Date.now(),offset=0){
 // Rotate distinct creator titles; the finite catalog necessarily overlaps between some groups.
 const start=((Math.floor(now/ROTATION_MS)*3+offset*3)%entries.length+entries.length)%entries.length;
 return Array.from({length:3},(_,i)=>entries[(start+i)%entries.length]);
}
const videoId=url=>{try{const u=new URL(url);const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v');return /^[A-Za-z0-9_-]{11}$/.test(id||'')?id:''}catch{return ''}};
const sharedPlayer=typeof module!=='undefined'&&module.exports?require('./diamond-drama-player.js'):(typeof window!=='undefined'?window.DiamondDramaPlayer:null);
const embedUrl=(url,autoplay=true,start=0)=>{const id=videoId(url);return id?sharedPlayer.embedUrl(id,{autoplay,muted:true,start,origin:typeof window!=='undefined'?window.location.origin:undefined}):''};
if(typeof module!=='undefined'&&module.exports){module.exports={entries,current,ROTATION_MS,videoId,embedUrl,chooseNextId:sharedPlayer.chooseNextId,initialSelection:sharedPlayer.initialSelection};return}
const shelf=document.querySelector('[data-fruit-creator-shelf]');if(!shelf)return;
const root=shelf.closest('section')||shelf.parentElement, status=root.querySelector('[data-fruit-creator-status]');
const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
const PLAYED_KEY='diamondsite-fruit-played-v1';
let paused=false,playerObserver=null;
let played=sharedPlayer.loadPlayed(PLAYED_KEY),currentIds=[],history=[],historyIndex=-1;
const players=new Map(),slotStates=[];
const entryById=id=>entries.find(x=>videoId(x.url)===id);
const persistPlayed=()=>sharedPlayer.savePlayed(PLAYED_KEY,played);
const TIMELINE_KEY='diamondsite-fruit-timeline-v1';let lastTimelineSave=0;
function persistTimeline(){
 const now=Date.now();if(now-lastTimelineSave<2000)return;lastTimelineSave=now;
 sharedPlayer.saveTimeline(TIMELINE_KEY,{slots:slotStates.filter(Boolean).map(st=>({videoId:st.card.dataset.creatorId,positionSec:st.positionSec||0,durationSec:st.durationSec||0,savedAt:now,playing:!paused&&!st.memberPaused,memberPaused:!!st.memberPaused})),played,spotlightPaused:paused});
}
function persistTimelineNow(){lastTimelineSave=0;persistTimeline()}
function link(x,cls){const a=document.createElement('a');a.href=x.url;a.className=cls;a.dataset.diamondSourceTab='true';a.dataset.sourceTitle=x.title;return a}
function applyItem(state,x,startAt=0){
 state.x=x;state.card.dataset.creatorId=videoId(x.url);
 state.image.hidden=true;state.poster.classList.remove('creator-image-unavailable');
 state.image.src=x.image;state.image.alt=x.title+' — creator still image';
 state.frame.title=x.title+' — plays in this card';state.frame.dataset.videoId=videoId(x.url);
 state.positionSec=startAt||0;state.durationSec=state.durationSec||0;
 state.frame.dataset.src=embedUrl(x.url,!state.memberPaused,startAt);
 state.title.textContent=x.title;state.meta.textContent=x.meta;
 state.watch.href=x.url;state.watch.dataset.sourceTitle=x.title;
 state.source.href='https://www.youtube.com/watch?v='+videoId(x.url);
}
function advance(slot){
 const next=sharedPlayer.chooseNextId(entries.map(x=>videoId(x.url)),played,currentIds);
 const state=slotStates[slot];if(!next||!state)return;
 played=next.played;persistPlayed();
 currentIds[slot]=next.id;history[historyIndex]=[...currentIds];
 const x=entryById(next.id);if(!x)return;
 state.memberPaused=false;applyItem(state,x);state.player.loadVideo(next.id,0);persistTimelineNow();
}
function observePlayers(){
 playerObserver?.disconnect();
 const byPoster=new Map(slotStates.filter(Boolean).map(st=>[st.poster,st]));
 if(!('IntersectionObserver'in window)){if(!paused)byPoster.forEach(st=>sharedPlayer.queueStart(st.player));return}
 playerObserver=new IntersectionObserver(entries2=>{
  const entering=entries2.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio);
  for(const entry of entries2)if(!entry.isIntersecting&&!byPoster.get(entry.target)?.memberPaused)byPoster.get(entry.target)?.player.pause();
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
 if(status)status.textContent=paused?'Spotlight paused. Use Previous or Next to change titles.':'Videos autoplay muted in their card — use YouTube’s sound button in the card to unmute one. When one finishes, a new title loads automatically; titles do not repeat until you have seen them all, and each card keeps playing on its timeline when you come back.';
}
function render(ids,starts=[],memberPausedFlags=[]){
 for(const player of players.values())player.destroy();
 players.clear();slotStates.length=0;currentIds=[...ids];
 const f=document.createDocumentFragment();
 currentIds.forEach((id,slot)=>{
  const x=entryById(id);if(!x)return;
  const card=document.createElement('article');card.className='creator-shelf-card';
  const poster=document.createElement('div');poster.className='creator-poster';
  const image=document.createElement('img');image.loading='lazy';image.referrerPolicy='no-referrer';image.addEventListener('error',()=>{image.hidden=true;poster.classList.add('creator-image-unavailable')});
  const frame=document.createElement('iframe');frame.className='creator-inline-player';frame.id='diamond-drama-fruit-'+slot+'-'+id;frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
  const title=document.createElement('h3');title.className='creator-shelf-title';
  const meta=document.createElement('p');meta.className='creator-shelf-meta discover-note';
  const watch=link(x,'creator-watch-link');watch.textContent='Watch larger · DiamondSite tab';
  const source=document.createElement('a');source.className='creator-source-link';source.target='_blank';source.rel='noopener noreferrer';source.textContent='Open on YouTube ↗';
  const state={card,poster,image,frame,title,meta,watch,source,x,player:null,memberPaused:!!memberPausedFlags[slot],positionSec:starts[slot]||0,durationSec:0,playing:false};
  const player=sharedPlayer.createPlayer(frame,{
   shouldPlay:()=>!paused&&!state.memberPaused&&!document.hidden&&frame.isConnected,
   onState:s=>{state.memberPaused=!!s.memberPaused;state.playing=!!s.playing;if(Number.isFinite(s.currentTime)&&s.currentTime>0)state.positionSec=s.currentTime;if(s.duration>0)state.durationSec=s.duration;persistTimeline()},
   onEnded:()=>advance(slot),
  });
  state.player=player;players.set(frame,player);slotStates[slot]=state;
  applyItem(state,x,starts[slot]||0);if(state.memberPaused){player.memberPaused=true;frame.src=frame.dataset.src}
  poster.append(image,frame);card.append(poster,title,meta,watch,source);f.appendChild(card);
 });
 shelf.replaceChildren(f);observePlayers();renderStatus();requestAnimationFrame(()=>resumeVisible());setTimeout(resumeVisible,700);if(!window.__diamondDramaScrollWatch){window.__diamondDramaScrollWatch=1;let tick=false;addEventListener('scroll',()=>{if(tick)return;tick=true;setTimeout(()=>{tick=false;document.dispatchEvent(new Event('diamondsite:drama-resume'))},350)},{passive:true})}document.addEventListener('diamondsite:drama-resume',resumeVisible);
}
function restoreTimeline(){
 const saved=sharedPlayer.loadTimeline(TIMELINE_KEY);
 if(!saved?.slots?.length)return false;
 const catalog=entries.map(x=>({id:videoId(x.url),duration:0}));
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
 const selection=sharedPlayer.initialSelection(entries.map(x=>videoId(x.url)),played,3);
 played=selection.played;persistPlayed();
 history=history.slice(0,historyIndex+1);history.push(selection.ids);historyIndex=history.length-1;
 render(selection.ids);persistTimelineNow();
}
const controls=document.createElement('div');controls.className='cinema-controls';
for(const [name,handler]of [['‹ Previous',()=>{if(historyIndex>0){historyIndex--;render(history[historyIndex])}}],['Next ›',()=>{if(historyIndex<history.length-1){historyIndex++;render(history[historyIndex])}else selectFresh()}],['Pause spotlight',()=>{paused=!paused;pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));renderStatus();if(paused)pausePlayers();else resumeVisible()}]]){
 const b=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('click',handler);controls.appendChild(b);
}
const pause=controls.lastChild;pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));shelf.after(controls);
document.addEventListener('visibilitychange',()=>{persistTimelineNow();if(document.hidden)pausePlayers();else resumeVisible()});
window.addEventListener('beforeunload',persistTimelineNow);
if(!restoreTimeline())selectFresh();
})();
