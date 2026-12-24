/* Static public creator metadata. External destination links and still images only. */
(function(){
'use strict';
// Reviewed creator links: official channel UCumI0i5Soy-ZcUb9Hdnvzmg;
// title/author verified via YouTube oEmbed 2026-12-24. Static stills only.
const entries=[
  {
    "title": "He Chose the Rich Girl…",
    "meta": "Fruvella AI · Fruit drama · 15:03",
    "url": "https://youtu.be/gN_iAbWjsk8?is=KBS7_o9jl0BobXCd",
    "image": "https://i.ytimg.com/vi/gN_iAbWjsk8/hqdefault.jpg",
    "label": "Watch on YouTube ↗"
  },
  {
    "title": "Everyone Mocked the Ugly Lemon Twin…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=FAZ0fSw2x9U",
    "image": "https://i.ytimg.com/vi/FAZ0fSw2x9U/hqdefault.jpg",
    "label": "Watch on YouTube ↗"
  },
  {
    "title": "Her Fiancé Was Secretly Dating Her Mother…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=jOt5QHndUpM",
    "image": "https://i.ytimg.com/vi/jOt5QHndUpM/hqdefault.jpg",
    "label": "Watch on YouTube ↗"
  },
  {
    "title": "He Invited His Ex to His Wedding as a Waitress…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=m_BU4qI731c",
    "image": "https://i.ytimg.com/vi/m_BU4qI731c/hqdefault.jpg",
    "label": "Watch on YouTube ↗"
  },
  {
    "title": "She Married a Stranger to Save Her Family…",
    "meta": "Fruvella AI · Fruit drama",
    "url": "https://www.youtube.com/watch?v=OrHwwCUmXeU",
    "image": "https://i.ytimg.com/vi/OrHwwCUmXeU/hqdefault.jpg",
    "label": "Watch on YouTube ↗"
  }
];
const ROTATION_MS=60000;
function current(now=Date.now(),offset=0){
 // Rotate distinct creator titles; the finite catalog necessarily overlaps between some groups.
 const start=((Math.floor(now/ROTATION_MS)*3+offset*3)%entries.length+entries.length)%entries.length;
 return Array.from({length:3},(_,i)=>entries[(start+i)%entries.length]);
}
if(typeof module!=='undefined'&&module.exports){module.exports={entries,current,ROTATION_MS};return}
const shelf=document.querySelector('[data-fruit-creator-shelf]');if(!shelf)return;
const root=shelf.closest('section')||shelf.parentElement, status=root.querySelector('[data-fruit-creator-status]');
let timer=null,visible=!('IntersectionObserver'in window),paused=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true,hover=false,focused=false,shown='',offset=0,frozen=Date.now();
const clear=()=>{if(timer!==null){clearTimeout(timer);timer=null}};
function link(x,cls){const a=document.createElement('a');a.href=x.url;a.target='_blank';a.rel='noopener noreferrer';a.className=cls;a.dataset.diamondExternalSource='true';a.addEventListener('click',event=>event.stopPropagation());return a}
function render(){
 clear();
 const items=current(paused?frozen:Date.now(),offset),key=items.map(x=>x.url).join(',');
 if(key!==shown){
 const f=document.createDocumentFragment();
 for(const x of items){
 const card=document.createElement('article');card.className='creator-shelf-card';
 const poster=link(x,'creator-poster');const watchable=/^https:\/\/(?:youtu\.be\/|www\.youtube\.com\/watch\?v=)/.test(x.url);poster.setAttribute('aria-label',(watchable?'Watch at source: ':'Open creator episode guide: ')+x.title+' (opens another tab)');
 const image=document.createElement('img');image.src=x.image;image.alt=x.title+' — creator still image';image.loading='lazy';image.referrerPolicy='no-referrer';image.addEventListener('error',()=>{image.hidden=true;poster.classList.add('creator-image-unavailable')});const play=document.createElement('span');play.className='creator-source-play';play.setAttribute('aria-hidden','true');play.textContent=watchable?'▶':'↗';const badge=document.createElement('span');badge.className='creator-watch-badge';badge.textContent=watchable?'YouTube · External':'Creator episode guide';
 const title=document.createElement('h3');title.className='creator-shelf-title';title.textContent=x.title;
 const meta=document.createElement('p');meta.className='creator-shelf-meta discover-note';meta.textContent=x.meta;
 const watch=link(x,'creator-watch-link');watch.textContent=watchable?'▶ Watch at source · YouTube ↗':'Open episode guide ↗';poster.append(image,play,badge);card.append(poster,title,meta,watch);f.appendChild(card);
 }shelf.replaceChildren(f);shown=key;
 }
 if(status)status.textContent=(paused?'Recommendations paused. ':'Recommendations change every minute. ')+entries.length+' published creator links; open the original source to view.';
 if(visible&&!document.hidden&&!paused&&!hover&&!focused)timer=setTimeout(render,ROTATION_MS-Date.now()%ROTATION_MS+30);
}
const controls=document.createElement('div');controls.className='cinema-controls';
for(const [name,handler]of [['‹ Previous',()=>{offset--;render()}],['Next ›',()=>{offset++;render()}],['Pause spotlight',()=>{paused=!paused;frozen=Date.now();pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));render()}]]){
 const b=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('click',handler);controls.appendChild(b);
}
const pause=controls.lastChild;pause.textContent=paused?'Resume spotlight':'Pause spotlight';pause.setAttribute('aria-pressed',String(paused));shelf.after(controls);
root.addEventListener('mouseenter',()=>{hover=true;clear()});root.addEventListener('mouseleave',()=>{hover=false;if(!focused)render()});
root.addEventListener('focusin',()=>{focused=true;clear()});root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget)){focused=false;if(!hover)render()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!focused&&!hover)render();else clear()});
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{visible=r.isIntersecting;if(visible&&!focused&&!hover)render();else clear()},{threshold:0}).observe(root);
render();
})();
