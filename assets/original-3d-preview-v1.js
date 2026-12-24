/* Only the locally authored, verified silent six-second 3D preview is eligible.
   No external media, no loop, and never override an explicit user pause. */
(function(){
'use strict';
const video=document.querySelector('[data-original-3d-preview]');if(!video)return;
const status=document.querySelector('[data-original-3d-status]');
const supported='/assets/ai-cinema/sealed-letter/preview.mp4';
if(video.getAttribute('src')!==supported)return;
video.muted=true;video.defaultMuted=true;video.loop=false;video.controls=true;video.playsInline=true;
let attempted=false,visible=false;
function show(text){if(status)status.textContent=text}
function attempt(){
 if(attempted||!visible||document.hidden||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 attempted=true;const p=video.play();if(p&&typeof p.catch==='function')p.catch(()=>show('Tap Play to watch the original silent preview.'));
}
video.addEventListener('play',()=>{attempted=true;show('Original 3D preview · 6 seconds · silent')});
video.addEventListener('ended',()=>show('Preview finished. Tap Play to replay.'));
video.addEventListener('error',()=>show('Preview could not load. Please refresh to try again.'));
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!video.paused)video.pause();else attempt()});
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{visible=r.isIntersecting&&r.intersectionRatio>=.35;if(visible)attempt();else if(!video.paused)video.pause()},{threshold:[0,.35]}).observe(video);
else {visible=true;attempt()}
})();
