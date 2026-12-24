/* Shared DIAMOND Core computes the owner-approved local title order.
   Only the two original local sources below may play, including during outages. */
(function(){
'use strict';
const CLIPS=[
 {id:'the-sealed-letter',src:'/assets/ai-cinema/sealed-letter/preview.mp4',poster:'/assets/ai-cinema/sealed-letter/poster.jpg',title:'The Sealed Letter',seconds:6},
 {id:'the-hidden-mark',src:'/assets/ai-cinema/sealed-letter/continuation.mp4',poster:'/assets/ai-cinema/sealed-letter/continuation-poster.jpg',title:'The Hidden Mark',seconds:8}
];
const LOCAL_SEQUENCE=[0,1],TTL=900000;
function nextClip(i,sequence=LOCAL_SEQUENCE){const n=sequence.indexOf(i);return n>=0&&n+1<sequence.length?sequence[n+1]:null}
function approvedSequence(d,now=Date.now()){
 const c=d?.channels?.original3d;
 if(d?.engine!=='diamond-core'||d.permissionScope!=='owner-approved-deployed-film-catalog-read-only-v1'||d.assignment!=='approved-media-catalog-maintenance'||d.generation!==false||d.mediaFetch!==false||d.modelCalls!==false||!Number.isFinite(d.checkedAt)||Math.abs(now-d.checkedAt)>2*TTL||!Array.isArray(c?.sequence)||c.sequence.length>CLIPS.length)return null;
 const seq=c.sequence.map(id=>CLIPS.findIndex(x=>x.id===id));
 if(seq.some((i,n)=>i<0||(n>0&&i<=seq[n-1]))||c.durationSeconds!==seq.reduce((a,i)=>a+CLIPS[i].seconds,0)||!c.sequence.every((id,i)=>c.next?.[id]===(c.sequence[i+1]||null)))return null;
 return seq;
}
if(typeof module!=='undefined'&&module.exports){module.exports={CLIPS,nextClip,approvedSequence};return}
const video=document.querySelector('[data-original-3d-preview]');if(!video||video.getAttribute('src')!==CLIPS[0].src)return;
const assignmentStatus=document.querySelector('[data-media-assignment-status]');
const status=document.querySelector('[data-original-3d-status]'),title=document.querySelector('[data-original-3d-title]'),controls=document.querySelector('[data-original-3d-controls]');
video.muted=true;video.defaultMuted=true;video.loop=false;video.controls=true;video.playsInline=true;
let index=0,pendingStart=true,visible=false,autoPaused=false,sequence=[],planReady=false,lastCheck=0,checking=false;
function assignmentText(text){if(assignmentStatus)assignmentStatus.textContent=text}
function show(text){if(status)status.textContent=text}
function describe(){const c=CLIPS[index];if(title)title.textContent=c.title;show('Original 3D preview '+(index+1)+' of '+CLIPS.length+' · '+c.seconds+' seconds · silent')}
function maybePlay(explicit=false){if(!explicit&&document.body.classList.contains('diamond-scroll-open'))return;if(!planReady||!sequence.includes(index)||(!explicit&&(!pendingStart||!visible||document.hidden||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)))return;pendingStart=false;autoPaused=false;const p=video.play();if(p&&typeof p.catch==='function')p.catch(()=>show('Tap Play to watch the original silent preview.'))}
function select(i,explicit=false){
 if(!CLIPS[i]||!planReady||!sequence.includes(i))return;index=i;const c=CLIPS[i];video.pause();video.src=c.src;video.poster=c.poster;video.loop=false;video.muted=true;video.load();pendingStart=true;autoPaused=false;describe();
 if(controls)for(const b of controls.querySelectorAll('[data-preview-select]'))b.setAttribute('aria-pressed',String(Number(b.dataset.previewSelect)===index));
 maybePlay(explicit)
}
function updateSelectors(){if(controls)for(const b of controls.querySelectorAll('[data-preview-select]'))b.disabled=!planReady||!sequence.includes(Number(b.dataset.previewSelect))}
function acceptSequence(seq){
 sequence=seq;planReady=true;updateSelectors();
 if(!seq.length){video.pause();video.removeAttribute('src');video.load();pendingStart=false;show('No approved preview is available in the current assignment.');return}
 if(!seq.includes(index)||video.getAttribute('src')!==CLIPS[index].src)select(seq[0]);
}
function pauseOffscreen(){if(!video.paused&&!video.ended){autoPaused=true;pendingStart=true;video.pause()}}
document.addEventListener('diamondsite:scroll-open',()=>{pendingStart=false;autoPaused=false;video.pause()});video.addEventListener('play',()=>{pendingStart=false;autoPaused=false;describe()});
video.addEventListener('pause',()=>{if(!autoPaused&&!video.ended){pendingStart=false}});
video.addEventListener('ended',()=>{const next=nextClip(index,sequence);if(next===null){pendingStart=false;show('Approved previews finished. Choose a preview or replay this one.');return}select(next)});
video.addEventListener('error',()=>{if(planReady&&sequence.includes(index)){pendingStart=false;show('Preview could not load. Please refresh to try again.')}});
if(controls)CLIPS.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.disabled=true;b.dataset.previewSelect=String(i);b.textContent=c.title;b.setAttribute('aria-pressed',String(i===index));b.addEventListener('click',()=>select(i,true));controls.appendChild(b)});
async function refreshAssignment(){
 if(document.hidden||checking||Date.now()-lastCheck<TTL)return;
 checking=true;lastCheck=Date.now();if(!planReady)assignmentText('DIAMOND · Checking approved media catalog…');
 try{
  const r=await fetch('/api/media-assignment',{credentials:'same-origin',signal:AbortSignal.timeout(3500)});
  if(!r.ok)throw Error();const d=await r.json(),seq=approvedSequence(d);if(seq===null)throw Error();
  acceptSequence(seq);
  const photoreal=d.channels?.photoreal?.sequence?.length||0,modern=d.channels?.modern?.sequence?.length||0;
  assignmentText('DIAMOND · Catalog checked '+new Date(d.checkedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+' · '+seq.length+' approved original previews · '+photoreal+' realistic, '+modern+' modern approved films');

 }catch{
  if(!planReady){acceptSequence(LOCAL_SEQUENCE);assignmentText('DIAMOND catalog check unavailable · Playing the two already approved local previews.')}
  else assignmentText('DIAMOND catalog refresh unavailable · Keeping the last approved plan.');
 }finally{checking=false;maybePlay()}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseOffscreen();else{refreshAssignment();maybePlay()}});
setInterval(refreshAssignment,TTL);
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{visible=r.isIntersecting&&r.intersectionRatio>=.35;if(visible){refreshAssignment();maybePlay()}else pauseOffscreen()},{threshold:[0,.35]}).observe(video);
else {visible=true;maybePlay()}
video.removeAttribute('src');video.load();show('Checking approved original previews…');
refreshAssignment();
})();
