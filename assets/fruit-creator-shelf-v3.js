/* Static public creator metadata. At the site owner's instruction these
   titles play in their card through YouTube's official embed player (muted
   autoplay, tap for sound), with attribution and an Open on YouTube fallback.
   Cards never auto-rotate away while playing. */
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
    "label": "Play in card · muted"
  },
  {
    "title": "Everyone Mocked the Ugly Lemon Twin…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=FAZ0fSw2x9U",
    "image": "https://i.ytimg.com/vi/FAZ0fSw2x9U/hqdefault.jpg",
    "label": "Play in card · muted"
  },
  {
    "title": "Her Fiancé Was Secretly Dating Her Mother…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=jOt5QHndUpM",
    "image": "https://i.ytimg.com/vi/jOt5QHndUpM/hqdefault.jpg",
    "label": "Play in card · muted"
  },
  {
    "title": "He Invited His Ex to His Wedding as a Waitress…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=m_BU4qI731c",
    "image": "https://i.ytimg.com/vi/m_BU4qI731c/hqdefault.jpg",
    "label": "Play in card · muted"
  },
  {
    "title": "She Married a Stranger to Save Her Family…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=OrHwwCUmXeU",
    "image": "https://i.ytimg.com/vi/OrHwwCUmXeU/hqdefault.jpg",
    "label": "Play in card · muted"
  }
];
const ROTATION_MS=60000;
function current(now=Date.now(),offset=0){
 // Rotate distinct creator titles; the finite catalog necessarily overlaps between some groups.
 const start=((Math.floor(now/ROTATION_MS)*3+offset*3)%entries.length+entries.length)%entries.length;
 return Array.from({length:3},(_,i)=>entries[(start+i)%entries.length]);
}
const videoId=url=>{try{const u=new URL(url);const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v');return /^[A-Za-z0-9_-]{11}$/.test(id||'')?id:''}catch{return ''}};
const embedUrl=(url,autoplay=true)=>{const id=videoId(url);return id?'https://www.youtube-nocookie.com/embed/'+id+'?playsinline=1&controls=1&rel=0&enablejsapi=1'+(autoplay?'&autoplay=1&mute=1':''):''};
const playerCommand=(frame,func)=>{try{frame.contentWindow?.postMessage(JSON.stringify({event:'command',func,args:[]}),'https://www.youtube-nocookie.com')}catch{}};
if(typeof module!=='undefined'&&module.exports){module.exports={entries,current,ROTATION_MS,videoId,embedUrl};return}
const shelf=document.querySelector('[data-fruit-creator-shelf]');if(!shelf)return;
const root=shelf.closest('section')||shelf.parentElement, status=root.querySelector('[data-fruit-creator-status]');
const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
let visible=!('IntersectionObserver'in window),paused=reducedMotion,hover=false,focused=false,shown='',offset=0,shelfEpoch=Math.floor(Date.now()/86400000)*86400000,playerObserver=null;
const clear=()=>{};
/* No timed rotation: a playing card must never be cut off. */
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
function link(x,cls){const a=document.createElement('a');a.href=x.url;a.className=cls;a.dataset.diamondSourceTab='true';a.dataset.sourceTitle=x.title;return a}
function render(){
 clear();
 const items=current(shelfEpoch,offset),key=items.map(x=>x.url).join(',');
 if(key!==shown){
 const f=document.createDocumentFragment();
 for(const x of items){
 const card=document.createElement('article');card.className='creator-shelf-card';
 const poster=document.createElement('div');poster.className='creator-poster';
 const image=document.createElement('img');image.src=x.image;image.alt=x.title+' — creator still image';image.loading='lazy';image.referrerPolicy='no-referrer';image.addEventListener('error',()=>{image.hidden=true;poster.classList.add('creator-image-unavailable')});
 const frame=document.createElement('iframe');frame.className='creator-inline-player';frame.dataset.src=embedUrl(x.url,!reducedMotion);frame.title=x.title+' — plays in this card';frame.loading='lazy';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
 let badge;
 if(reducedMotion){badge=document.createElement('span');badge.className='creator-watch-badge';badge.textContent='Tap play · plays in card'}
 else{badge=document.createElement('button');badge.type='button';badge.className='creator-watch-badge creator-sound-button';badge.textContent='🔇 Playing muted · tap for sound';badge.setAttribute('aria-label','Unmute '+x.title);badge.addEventListener('click',()=>{shelf.querySelectorAll('iframe.creator-inline-player').forEach(other=>{if(other!==frame)playerCommand(other,'mute')});const unmute=()=>{playerCommand(frame,'unMute');playerCommand(frame,'playVideo')};if(!frame.getAttribute('src')){frame.addEventListener('load',unmute,{once:true});frame.src=frame.dataset.src}else unmute();badge.textContent='🔊 Sound on'})}
 const title=document.createElement('h3');title.className='creator-shelf-title';title.textContent=x.title;
 const meta=document.createElement('p');meta.className='creator-shelf-meta discover-note';meta.textContent=x.meta;
 const watch=link(x,'creator-watch-link');watch.textContent='Watch larger · DiamondSite tab';
 const source=document.createElement('a');source.href=x.url;source.className='creator-source-link';source.target='_blank';source.rel='noopener noreferrer';source.textContent='Open on YouTube ↗';
 poster.append(image,frame,badge);card.append(poster,title,meta,watch,source);f.appendChild(card);
 }shelf.replaceChildren(f);shown=key;observePlayers();
 }
 if(status)status.textContent=paused?'Spotlight paused. Use Previous or Next to change titles.':reducedMotion?'Videos play in their card when you tap play. Titles change only with Previous or Next.':'Videos autoplay muted in their card — tap a video for sound and controls. Titles will not rotate away while playing.';
}
const controls=document.createElement('div');controls.className='cinema-controls';
for(const [name,handler]of [['‹ Previous',()=>{offset--;render()}],['Next ›',()=>{offset++;render()}],['Pause spotlight',()=>{paused=!paused;pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));render();if(paused)pausePlayers();else if(!reducedMotion)observePlayers()}]]){
 const b=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('click',handler);controls.appendChild(b);
}
const pause=controls.lastChild;pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));shelf.after(controls);
root.addEventListener('mouseenter',()=>{hover=true;clear()});root.addEventListener('mouseleave',()=>{hover=false;if(!focused)render()});
root.addEventListener('focusin',()=>{focused=true;clear()});root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget)){focused=false;if(!hover)render()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!focused&&!hover)render();else clear()});
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{visible=r.isIntersecting;if(visible&&!focused&&!hover)render();else clear()},{threshold:0}).observe(root);
render();
})();
