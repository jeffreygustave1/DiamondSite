/* Static public creator metadata. At the site owner's instruction these
   titles autoplay muted in their card through YouTube's official embed
   player (member taps to unmute one card), with attribution and an Open on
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
    "label": "Autoplays muted · tap for sound"
  },
  {
    "title": "Everyone Mocked the Ugly Lemon Twin…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=FAZ0fSw2x9U",
    "image": "https://i.ytimg.com/vi/FAZ0fSw2x9U/hqdefault.jpg",
    "label": "Autoplays muted · tap for sound"
  },
  {
    "title": "Her Fiancé Was Secretly Dating Her Mother…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=jOt5QHndUpM",
    "image": "https://i.ytimg.com/vi/jOt5QHndUpM/hqdefault.jpg",
    "label": "Autoplays muted · tap for sound"
  },
  {
    "title": "He Invited His Ex to His Wedding as a Waitress…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=m_BU4qI731c",
    "image": "https://i.ytimg.com/vi/m_BU4qI731c/hqdefault.jpg",
    "label": "Autoplays muted · tap for sound"
  },
  {
    "title": "She Married a Stranger to Save Her Family…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=OrHwwCUmXeU",
    "image": "https://i.ytimg.com/vi/OrHwwCUmXeU/hqdefault.jpg",
    "label": "Autoplays muted · tap for sound"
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
const embedUrl=(url,autoplay=true)=>{const id=videoId(url);return id?sharedPlayer.embedUrl(id,{autoplay,muted:true,origin:typeof window!=='undefined'?window.location.origin:undefined}):''};
if(typeof module!=='undefined'&&module.exports){module.exports={entries,current,ROTATION_MS,videoId,embedUrl,chooseNextId:sharedPlayer.chooseNextId,initialSelection:sharedPlayer.initialSelection};return}
const shelf=document.querySelector('[data-fruit-creator-shelf]');if(!shelf)return;
const root=shelf.closest('section')||shelf.parentElement, status=root.querySelector('[data-fruit-creator-status]');
const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
const PLAYED_KEY='diamondsite-fruit-played-v1';
let paused=reducedMotion,playerObserver=null;
let played=sharedPlayer.loadPlayed(PLAYED_KEY),currentIds=[],history=[],historyIndex=-1;
const players=new Map(),slotStates=[];
const entryById=id=>entries.find(x=>videoId(x.url)===id);
const persistPlayed=()=>sharedPlayer.savePlayed(PLAYED_KEY,played);
function link(x,cls){const a=document.createElement('a');a.href=x.url;a.className=cls;a.dataset.diamondSourceTab='true';a.dataset.sourceTitle=x.title;return a}
function updateBadge(state,x,s){
 if(s.playing&&!s.muted){state.badge.textContent='🔊 Sound on · tap to mute';state.badge.setAttribute('aria-label','Mute '+x.title)}
 else if(s.playing){state.badge.textContent='🔇 Playing muted · tap for sound';state.badge.setAttribute('aria-label','Unmute '+x.title)}
 else if(reducedMotion&&!s.started){state.badge.textContent='Tap play · plays in card';state.badge.setAttribute('aria-label','Play '+x.title+' in this card')}
 else{state.badge.textContent='🔇 Tap for sound';state.badge.setAttribute('aria-label','Unmute '+x.title)}
}
function updatePauseButton(state){
 if(!state.pauseBtn)return;
 state.pauseBtn.textContent=state.memberPaused?'▶ Play':'⏸ Pause';
 state.pauseBtn.setAttribute('aria-label',(state.memberPaused?'Play ':'Pause ')+(state.x?.title||'video')+' in this card');
 state.pauseBtn.setAttribute('aria-pressed',String(!!state.memberPaused));
}
function applyItem(state,x){
 state.x=x;state.card.dataset.creatorId=videoId(x.url);
 state.image.hidden=false;state.poster.classList.remove('creator-image-unavailable');
 state.image.src=x.image;state.image.alt=x.title+' — creator still image';
 state.frame.title=x.title+' — plays in this card';state.frame.dataset.videoId=videoId(x.url);
 state.frame.dataset.src=embedUrl(x.url,!reducedMotion);
 state.title.textContent=x.title;state.meta.textContent=x.meta;
 state.watch.href=x.url;state.watch.dataset.sourceTitle=x.title;
 state.source.href='https://www.youtube.com/watch?v='+videoId(x.url);
 updateBadge(state,x,{playing:false,muted:true,started:false});
}
function advance(slot){
 const next=sharedPlayer.chooseNextId(entries.map(x=>videoId(x.url)),played,currentIds);
 const state=slotStates[slot];if(!next||!state)return;
 played=next.played;persistPlayed();
 currentIds[slot]=next.id;history[historyIndex]=[...currentIds];
 const x=entryById(next.id);if(!x)return;
 applyItem(state,x);state.player.loadVideo(next.id);
}
function observePlayers(){
 playerObserver?.disconnect();
 const byPoster=new Map(slotStates.filter(Boolean).map(st=>[st.poster,st]));
 if(!('IntersectionObserver'in window)){if(!reducedMotion&&!paused)byPoster.forEach(st=>sharedPlayer.queueStart(st.player));return}
 playerObserver=new IntersectionObserver(entries2=>{
  const entering=entries2.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio);
  for(const entry of entries2)if(!entry.isIntersecting&&!byPoster.get(entry.target)?.memberPaused)byPoster.get(entry.target)?.player.pause();
  if(!reducedMotion&&!paused&&!document.hidden)for(const entry of entering)sharedPlayer.queueStart(byPoster.get(entry.target)?.player);
 },{rootMargin:'300px 0px',threshold:[0,0.2,0.5]});
 byPoster.forEach((st,poster)=>playerObserver.observe(poster));
}
function pausePlayers(){players.forEach(player=>player.pause())}
function resumeVisible(){
 if(reducedMotion||paused||document.hidden)return;
 for(const st of slotStates){if(!st||st.memberPaused)continue;const r=st.poster.getBoundingClientRect();if(r.bottom>-300&&r.top<window.innerHeight+300)sharedPlayer.queueStart(st.player)}
}
function renderStatus(){
 if(status)status.textContent=paused?'Spotlight paused. Use Previous or Next to change titles.':reducedMotion?'Videos play in their card when you tap play, muted until you tap for sound. When one finishes, a new title loads automatically.':'Videos autoplay muted in their card — tap 🔇 to unmute one card. When one finishes, a new title loads automatically; titles do not repeat until you have seen them all.';
}
function render(ids){
 for(const player of players.values())player.destroy();
 players.clear();slotStates.length=0;currentIds=[...ids];
 const f=document.createDocumentFragment();
 currentIds.forEach((id,slot)=>{
  const x=entryById(id);if(!x)return;
  const card=document.createElement('article');card.className='creator-shelf-card';
  const poster=document.createElement('div');poster.className='creator-poster';
  const image=document.createElement('img');image.loading='lazy';image.referrerPolicy='no-referrer';image.addEventListener('error',()=>{image.hidden=true;poster.classList.add('creator-image-unavailable')});
  const frame=document.createElement('iframe');frame.className='creator-inline-player';frame.id='diamond-drama-fruit-'+slot+'-'+id;frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
  const badge=document.createElement('button');badge.type='button';badge.className='creator-watch-badge creator-sound-button';
  const title=document.createElement('h3');title.className='creator-shelf-title';
  const meta=document.createElement('p');meta.className='creator-shelf-meta discover-note';
  const watch=link(x,'creator-watch-link');watch.textContent='Watch larger · DiamondSite tab';
  const source=document.createElement('a');source.className='creator-source-link';source.target='_blank';source.rel='noopener noreferrer';source.textContent='Open on YouTube ↗';
  const state={card,poster,image,frame,badge,title,meta,watch,source,x,player:null,memberPaused:false,pauseBtn:null};
  const player=sharedPlayer.createPlayer(frame,{
   shouldPlay:()=>!paused&&!state.memberPaused&&!document.hidden&&frame.isConnected,
   onState:s=>{updateBadge(state,state.x,s);updatePauseButton(state)},
   onEnded:()=>advance(slot),
  });
  state.player=player;players.set(frame,player);slotStates[slot]=state;
  badge.addEventListener('click',()=>{if(reducedMotion&&!player.started)player.start();else if(state.memberPaused)player.setMuted(!player.desiredMuted,{play:false});else player.toggleSound()});
  const pauseBtn=document.createElement('button');pauseBtn.type='button';pauseBtn.className='creator-pause-button';state.pauseBtn=pauseBtn;updatePauseButton(state);
  pauseBtn.addEventListener('click',()=>{state.memberPaused=!state.memberPaused;updatePauseButton(state);if(state.memberPaused)player.pause();else sharedPlayer.queueStart(player)});
  applyItem(state,x);
  poster.append(image,frame,badge,pauseBtn);card.append(poster,title,meta,watch,source);f.appendChild(card);
 });
 shelf.replaceChildren(f);observePlayers();renderStatus();requestAnimationFrame(()=>resumeVisible());setTimeout(resumeVisible,700);
}
function selectFresh(){
 const selection=sharedPlayer.initialSelection(entries.map(x=>videoId(x.url)),played,3);
 played=selection.played;persistPlayed();
 history=history.slice(0,historyIndex+1);history.push(selection.ids);historyIndex=history.length-1;
 render(selection.ids);
}
const controls=document.createElement('div');controls.className='cinema-controls';
for(const [name,handler]of [['‹ Previous',()=>{if(historyIndex>0){historyIndex--;render(history[historyIndex])}}],['Next ›',()=>{if(historyIndex<history.length-1){historyIndex++;render(history[historyIndex])}else selectFresh()}],['Pause spotlight',()=>{paused=!paused;pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));renderStatus();if(paused)pausePlayers();else resumeVisible()}]]){
 const b=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('click',handler);controls.appendChild(b);
}
const pause=controls.lastChild;pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));shelf.after(controls);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pausePlayers();else resumeVisible()});
selectFresh();
})();
