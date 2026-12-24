/* Two genuinely rendered original silent 3D previews only. No external sources.
   Auto-advance once, stop after the second; never loop or call a clip an episode. */
(function(){
'use strict';
const CLIPS=[
 {src:'/assets/ai-cinema/sealed-letter/preview.mp4',poster:'/assets/ai-cinema/sealed-letter/poster.jpg',title:'The Sealed Letter',seconds:6},
 {src:'/assets/ai-cinema/sealed-letter/continuation.mp4',poster:'/assets/ai-cinema/sealed-letter/continuation-poster.jpg',title:'The Hidden Mark',seconds:8}
];
function nextClip(i){return i===0?1:null}
if(typeof module!=='undefined'&&module.exports){module.exports={CLIPS,nextClip};return}
const video=document.querySelector('[data-original-3d-preview]');if(!video||video.getAttribute('src')!==CLIPS[0].src)return;
const status=document.querySelector('[data-original-3d-status]'),title=document.querySelector('[data-original-3d-title]'),controls=document.querySelector('[data-original-3d-controls]');
video.muted=true;video.defaultMuted=true;video.loop=false;video.controls=true;video.playsInline=true;
let index=0,pendingStart=true,visible=false,autoPaused=false;
function show(text){if(status)status.textContent=text}
function describe(){const c=CLIPS[index];if(title)title.textContent=c.title;show('Original 3D preview '+(index+1)+' of '+CLIPS.length+' · '+c.seconds+' seconds · silent')}
function maybePlay(explicit=false){if(!explicit&&(!pendingStart||!visible||document.hidden||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches))return;pendingStart=false;autoPaused=false;const p=video.play();if(p&&typeof p.catch==='function')p.catch(()=>show('Tap Play to watch the original silent preview.'))}
function select(i,explicit=false){
 if(!CLIPS[i])return;index=i;const c=CLIPS[i];video.pause();video.src=c.src;video.poster=c.poster;video.loop=false;video.muted=true;video.load();pendingStart=true;autoPaused=false;describe();
 if(controls)for(const b of controls.querySelectorAll('[data-preview-select]'))b.setAttribute('aria-pressed',String(Number(b.dataset.previewSelect)===index));
 maybePlay(explicit)
}
function pauseOffscreen(){if(!video.paused&&!video.ended){autoPaused=true;pendingStart=true;video.pause()}}
video.addEventListener('play',()=>{pendingStart=false;autoPaused=false;describe()});
video.addEventListener('pause',()=>{if(!autoPaused&&!video.ended){pendingStart=false}});
video.addEventListener('ended',()=>{const next=nextClip(index);if(next===null){pendingStart=false;show('Both previews finished. Choose a preview or replay this one.');return}select(next)});
video.addEventListener('error',()=>{pendingStart=false;show('Preview could not load. Please refresh to try again.')});
if(controls)CLIPS.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.dataset.previewSelect=String(i);b.textContent=c.title;b.setAttribute('aria-pressed',String(i===index));b.addEventListener('click',()=>select(i,true));controls.appendChild(b)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseOffscreen();else maybePlay()});
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{visible=r.isIntersecting&&r.intersectionRatio>=.35;if(visible)maybePlay();else pauseOffscreen()},{threshold:[0,.35]}).observe(video);
else {visible=true;maybePlay()}
describe();
})();
