// Canonical DIAMOND catalog only. No discovery URL, external stream or identity data.
export function originals(raw){
 if(raw?.schemaVersion!==1||!Array.isArray(raw.original3d))return [];
 const allowed=new Set(['/assets/ai-cinema/sealed-letter/preview.mp4','/assets/ai-cinema/sealed-letter/continuation.mp4']);
 const used=new Set();return raw.original3d.flatMap(t=>{
 if(t?.rights?.authorization!=='owner-original'||t.rights.music!=='silent-original'||typeof t.title!=='string'||!Array.isArray(t.parts))return [];
 return t.parts.flatMap(p=>{const src=p?.srcs?.[0];if(!allowed.has(src)||used.has(src)||!Number.isFinite(p.duration)||p.duration<=0)return [];used.add(src);return [{id:t.id,title:t.title,src,duration:p.duration}]});
 });
}
// Shared reviewed Core assignment; only exact authored IDs and duration permitted.
export function approvedSequence(d,now=Date.now()){
 const c=d?.channels?.original3d,ids=['the-sealed-letter','the-hidden-mark'],seconds=[6,8];
 if(d?.engine!=='diamond-core'||d.permissionScope!=='owner-approved-deployed-film-catalog-read-only-v1'||d.assignment!=='approved-media-catalog-maintenance'||d.generation!==false||d.mediaFetch!==false||d.modelCalls!==false||!Number.isFinite(d.checkedAt)||Math.abs(now-d.checkedAt)>1800000||!Array.isArray(c?.sequence)||c.sequence.length>ids.length)return null;
 const seq=c.sequence.map(id=>ids.indexOf(id));if(seq.some((i,n)=>i<0||(n>0&&i<=seq[n-1]))||c.durationSeconds!==seq.reduce((a,i)=>a+seconds[i],0)||!c.sequence.every((id,i)=>c.next?.[id]===(c.sequence[i+1]||null)))return null;
 return c.sequence;
}
let catalogPromise;
export function approvedOriginals(){
 if(!catalogPromise)catalogPromise=Promise.all([fetch('/assets/cinema-catalog.json',{credentials:'omit',cache:'no-store'}).then(r=>{if(!r.ok)throw Error('No catalog');return r.json()}),fetch('/api/media-assignment',{credentials:'omit',signal:AbortSignal.timeout(3500)}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>approvedSequence(d)).catch(()=>null)]).then(([raw,seq])=>{const items=originals(raw);return seq===null?items:seq.map(id=>items.find(x=>x.id===id)).filter(Boolean)});
 return catalogPromise;
}
// One shared vertical feed for the public Scroll page and DiamondSite's in-page overlay.
// The host can prewarm a cleared local clip and call mountScrollFeed synchronously from a click.
export function prepareFirstVideo(item){
 if(!item||!['/assets/ai-cinema/sealed-letter/preview.mp4','/assets/ai-cinema/sealed-letter/continuation.mp4'].includes(item.src))return null;
 const v=document.createElement('video');v.controls=true;v.defaultMuted=true;v.muted=true;v.setAttribute('muted','');v.playsInline=true;v.setAttribute('playsinline','');v.loop=false;v.preload='metadata';v.src=item.src;return v;
}
export function createScrollSurface(root){
 const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
 const feed=node('div','diamond-scroll-feed');feed.tabIndex=0;feed.setAttribute('aria-label','Vertical original video feed');const status=node('p','diamond-scroll-status','Loading approved originals…');status.setAttribute('role','status');feed.append(status);
 const nav=node('div','diamond-scroll-navigation');const prev=node('button','diamond-scroll-previous','Previous clip'),next=node('button','diamond-scroll-next','Next clip'),position=node('span','diamond-scroll-position');prev.type=next.type='button';position.setAttribute('aria-live','polite');nav.append(prev,position,next);
 const template=document.createElement('template');template.innerHTML='<article class="clip"><video muted playsinline preload="none" controls></video><div class="details"><span class="badge">DIAMOND ORIGINAL · SILENT</span><h1></h1><p></p><button class="play" type="button">Play</button> <button class="fullscreen" type="button">Full screen</button></div></article>';
 root.replaceChildren(feed,nav);return {feed,status,position,prev,next,template};
}
export function mountScrollFeed({feed,status,position,prev,next,template,items,preparedVideo=null,explicitStart=false,reducedMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches,onStatus=()=>{}}){
 let cards=[],active=-1,observer,disposed=false,manualPause=new Set(),systemPause=new WeakSet(),played=new Set(),attempts=new Map(),explicitPending=new Set();
 const lifetime=new AbortController(),signal=lifetime.signal;let intent=null,touch=null,wheelSum=0,wheelAt=0,wheelLockUntil=0,requestedIndex=explicitStart?0:null;
 const notify=text=>{if(!disposed)onStatus(text)};
 function pauseVideo(v){if(!v)return;v.autoplay=false;if(!v.paused){systemPause.add(v);v.pause()}}
 function pause(){cards.forEach(c=>pauseVideo(c.querySelector('video')))}
 function autoStart(i,explicit=false){
  if(disposed||i<0||i!==active||document.hidden||visibleIndex()!==i||(!explicit&&requestedIndex!==i&&reducedMotion())||manualPause.has(i))return;explicit=explicit||requestedIndex===i;
  const v=cards[i]?.querySelector('video');if(!v||v.ended||!v.paused)return;
  const count=attempts.get(i)||0;if(count>=3)return;attempts.set(i,count+1);
  v.muted=true;v.defaultMuted=true;v.setAttribute('muted','');v.autoplay=!reducedMotion()||explicit;v.preload='auto';
  // Intentional: no await, timer, iframe load or provider request before this call.
  const play=v.play();if(play&&typeof play.catch==='function')play.catch(error=>{if(!disposed&&active===i&&error?.name==='NotAllowedError'){v.autoplay=false;notify('DIAMOND original · Device blocked automatic playback · Use the video Play control')}});
 }
 function closestIndex(){const top=feed.getBoundingClientRect().top;let best=0,distance=Infinity;cards.forEach((c,i)=>{const d=Math.abs(c.getBoundingClientRect().top-top);if(d<distance){best=i;distance=d}});return best}
 function visibleIndex(){const r=feed.getBoundingClientRect();let best=-1,ratio=.55;cards.forEach((c,i)=>{const b=c.getBoundingClientRect(),n=Math.max(0,Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top))/Math.max(1,b.height);if(n>ratio){ratio=n;best=i}});return best}
 function intentional(i){if(i<0||i>=cards.length)return false;if(requestedIndex!==null&&requestedIndex!==i)explicitPending.delete(requestedIndex);requestedIndex=i;if(!manualPause.has(i))explicitPending.add(i);intent={index:i,until:performance.now()+1800};return true}
 function pendingIntent(i){return i>=0&&((requestedIndex===i&&!manualPause.has(i))||(intent&&intent.index===i&&performance.now()<intent.until&&!manualPause.has(i)))}
 function go(i,explicit=false){if(i<0||i>=cards.length)return;if(explicit)intentional(i);const a=cards[i].getBoundingClientRect(),b=feed.getBoundingClientRect();feed.scrollTo({top:feed.scrollTop+a.top-b.top,behavior:explicit||reducedMotion()?'instant':'smooth'});if(explicit&&visibleIndex()===i)sync(i,true)}
 function sync(i,explicit=false){if(disposed)return;if(active===i){const v=cards[i]?.querySelector('video');if(explicit&&i>=0&&!manualPause.has(i)&&v?.paused&&!v.ended){explicitPending.add(i);attempts.delete(i);autoStart(i,true)}return}active=i;if(i>=0)attempts.delete(i);cards.forEach((c,n)=>{const v=c.querySelector('video');if(v&&n!==i)pauseVideo(v)});if(explicit&&!manualPause.has(i))explicitPending.add(i);autoStart(i,explicit||explicitPending.has(i));if(i<0)return;position.textContent=i===cards.length-1?'End of feed':(i+1)+' / '+(cards.length-1);prev.disabled=i<=0;next.disabled=i>=cards.length-1;const title=cards[i]?.querySelector('h1')?.textContent||'';notify(i===cards.length-1?'DIAMOND originals · You’re caught up · No repeat':('DIAMOND original · '+title+' · Silent · '+(i+1)+'/'+(cards.length-1)))}
 const currentIndex=()=>active>=0?active:closestIndex();
 prev.addEventListener('click',()=>go(currentIndex()-1,true),{signal});next.addEventListener('click',()=>go(currentIndex()+1,true),{signal});
 feed.addEventListener('keydown',e=>{if(e.target!==feed)return;if(['ArrowDown','PageDown','ArrowUp','PageUp','Home','End'].includes(e.key)){e.preventDefault();go(e.key==='Home'?0:e.key==='End'?cards.length-1:currentIndex()+(/Down$/.test(e.key)?1:-1),true)}},{signal});
 // A real wheel notch or swipe is a deliberate playback request for the next
 // visible clip, not background autoplay. Snap within this feed, never the page.
 feed.addEventListener('wheel',e=>{if(!e.isTrusted||e.ctrlKey||Math.abs(e.deltaY)<=Math.abs(e.deltaX)||!cards.length)return;e.preventDefault();const now=performance.now();if(now<wheelLockUntil)return;if(now-wheelAt>180||Math.sign(wheelSum)!==Math.sign(e.deltaY))wheelSum=0;wheelAt=now;wheelSum+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?feed.clientHeight:1);if(Math.abs(wheelSum)<24)return;const direction=Math.sign(wheelSum);wheelSum=0;wheelLockUntil=now+420;go(currentIndex()+direction,true)},{passive:false,signal});
 feed.addEventListener('touchstart',e=>{if(!e.isTrusted||e.touches.length!==1){touch=null;return}const t=e.touches[0];touch={x:t.clientX,y:t.clientY,start:closestIndex(),target:null}},{passive:true,signal});
 feed.addEventListener('touchmove',e=>{if(!touch||e.touches.length!==1)return;const t=e.touches[0],dy=touch.y-t.clientY,dx=touch.x-t.clientX;if(Math.abs(dy)>22&&Math.abs(dy)>Math.abs(dx)*1.35){if(e.cancelable)e.preventDefault();const i=touch.start+Math.sign(dy);if(intentional(i))touch.target=i}},{passive:false,signal});
 feed.addEventListener('touchend',e=>{if(!touch)return;const t=e.changedTouches[0];const dy=t?touch.y-t.clientY:0,dx=t?touch.x-t.clientX:0;const i=Math.abs(dy)>=35&&Math.abs(dy)>Math.abs(dx)*1.35?touch.start+Math.sign(dy):touch.target;touch=null;if(e.isTrusted&&Number.isInteger(i)){if(e.cancelable)e.preventDefault();go(i,true)}},{passive:false,signal});
 feed.addEventListener('touchcancel',()=>{if(touch?.target!==null&&touch?.target!==undefined&&active!==touch.target&&requestedIndex===touch.target){explicitPending.delete(requestedIndex);requestedIndex=null;intent=null}touch=null},{passive:true,signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){requestedIndex=null;explicitPending.clear();intent=null;pause()}else autoStart(active)},{signal});
 const motion=matchMedia('(prefers-reduced-motion:reduce)');motion.addEventListener?.('change',e=>{if(e.matches&&requestedIndex!==active&&!explicitPending.has(active))pause();else autoStart(active,explicitPending.has(active)||requestedIndex===active)},{signal});
 if(!Array.isArray(items)||!items.length){status.textContent='No approved originals are available right now. Please try again later.';notify('No approved originals available right now');prev.disabled=next.disabled=true;return {pause,destroy(){disposed=true;lifetime.abort()}}}
 status.remove();
 for(const [i,item] of items.entries()){
  const c=template.content.firstElementChild.cloneNode(true);let v=c.querySelector('video');const p=c.querySelector('.play');
  if(i===0&&preparedVideo?.getAttribute('src')===item.src){v.replaceWith(preparedVideo);v=preparedVideo}
  v.controls=true;v.defaultMuted=true;v.muted=true;v.setAttribute('muted','');v.playsInline=true;v.setAttribute('playsinline','');v.loop=false;v.autoplay=false;v.preload=i===0?'metadata':'none';v.setAttribute('aria-label',item.title+' · '+item.duration+' seconds · silent original scene');if(v.getAttribute('src')!==item.src)v.src=item.src;
  v.addEventListener('canplay',()=>{if(active===i&&!manualPause.has(i)&&v.paused)autoStart(i,explicitPending.has(i))},{signal});
  c.querySelector('h1').textContent=item.title;c.querySelector('p').textContent=item.duration+' seconds · Original 3D scene, not a full episode';
  v.addEventListener('play',()=>{p.textContent='Pause';played.add(i);explicitPending.delete(i);manualPause.delete(i);cards.forEach((other,n)=>{if(n!==i)pauseVideo(other.querySelector('video'))});if(active===i)notify('DIAMOND original · '+item.title+' · Playing muted · '+(i+1)+'/'+items.length)},{signal});
  v.addEventListener('pause',()=>{p.textContent=v.ended?'Replay':'Play';if(systemPause.has(v))systemPause.delete(v);else if(played.has(i)&&!v.ended&&active===i&&visibleIndex()===i){manualPause.add(i);explicitPending.delete(i);if(requestedIndex===i)requestedIndex=null;v.autoplay=false}},{signal});
  v.addEventListener('error',()=>{c.querySelector('p').textContent='Video temporarily unavailable.';if(active===i)notify('Original video temporarily unavailable')},{signal});
  p.addEventListener('click',()=>{if(v.paused){if(v.ended)v.currentTime=0;manualPause.delete(i);v.play().catch(()=>{})}else{manualPause.add(i);explicitPending.delete(i);if(requestedIndex===i)requestedIndex=null;v.autoplay=false;v.pause()}},{signal});
  c.querySelector('.fullscreen').addEventListener('click',async()=>{try{if(v.requestFullscreen)await v.requestFullscreen();else if(v.webkitEnterFullscreen)v.webkitEnterFullscreen()}catch{}},{signal});
  v.addEventListener('ended',()=>{manualPause.add(i);explicitPending.delete(i);if(requestedIndex===i)requestedIndex=null;v.autoplay=false;if(active===i&&!document.hidden&&!reducedMotion())go(i+1)},{signal});
  feed.append(c);cards.push(c);
 }
 const end=document.createElement('article');end.className='end';const h=document.createElement('h1');h.textContent='You’re caught up.';const p=document.createElement('p');p.textContent='More original clips appear after review. Nothing repeats automatically.';end.append(h,p);feed.append(end);cards.push(end);
 observer=new IntersectionObserver(()=>{const best=visibleIndex();sync(best,Boolean(pendingIntent(best)))},{root:feed,threshold:[0,.55,.8,1]});cards.forEach(c=>observer.observe(c));
 // Explicit host gesture starts the first approved clip synchronously, even if reduced motion disables background autoplay.
 sync(0,explicitStart);const retry=setTimeout(()=>{if(active===0)autoStart(0,explicitPending.has(0))},600);
 return {pause,destroy(){disposed=true;clearTimeout(retry);observer?.disconnect();lifetime.abort();pause();cards.forEach(c=>{const v=c.querySelector('video');if(v){v.removeAttribute('src');v.load()}});cards=[]}};
}
if(typeof document!=='undefined'&&document.querySelector('#feed')&&document.querySelector('#clip')){
 const feed=document.querySelector('#feed'),status=document.querySelector('#status'),position=document.querySelector('#position'),prev=document.querySelector('#previous'),next=document.querySelector('#next'),template=document.querySelector('#clip'),params=new URLSearchParams(location.search),embedded=params.get('embedded')==='1'&&window.parent!==window;let view=null;if(embedded)document.documentElement.dataset.scrollEmbedded='true';
 const notify=text=>{if(embedded)window.parent.postMessage({type:'diamondsite:scroll-status',text},location.origin)};
 approvedOriginals().then(items=>{view=mountScrollFeed({feed,status,position,prev,next,template,items,reducedMotion:()=>params.get('motion')==='reduce'||matchMedia('(prefers-reduced-motion:reduce)').matches,onStatus:notify})}).catch(()=>{status.textContent='No approved originals are available right now. Please try again later.';notify('No approved originals available right now');prev.disabled=next.disabled=true});
 if(embedded){window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===window.parent&&e.data?.type==='diamondsite:scroll-pause')view?.pause()});document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();window.parent.postMessage({type:'diamondsite:scroll-close'},location.origin)}})}
}
// Shared compact recommendations; no automatic replay, no offscreen or hoverless autoplay.
export async function mountRecommendedShorts(root){
 if(!root||root.dataset.diamondShortsMounted)return;root.dataset.diamondShortsMounted='true';
 const reduced=matchMedia('(prefers-reduced-motion:reduce)'),hover=matchMedia('(hover:hover) and (pointer:fine)');let playing=null,visibility;
 const pause=()=>{if(playing){playing.pause();playing=null;}};
 const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Loading original shorts…';root.append(status);
 try{const items=await approvedOriginals();if(!items.length)throw Error();status.remove();
 const row=document.createElement('div');row.className='diamond-shorts-row';root.append(row);
 visibility=new IntersectionObserver(entries=>entries.forEach(e=>{if(!e.isIntersecting&&playing===e.target){pause();}}),{threshold:.15});
 for(const item of items){const card=document.createElement('article');card.className='diamond-short-card';const v=document.createElement('video');v.src=item.src;v.muted=true;v.defaultMuted=true;v.playsInline=true;v.preload='metadata';v.loop=false;v.setAttribute('aria-label',item.title+' silent original preview');visibility.observe(v);
 const caption=document.createElement('p');caption.textContent=item.title+' · '+item.duration+'s';const play=document.createElement('button');play.type='button';play.textContent='Play';play.setAttribute('aria-label','Play '+item.title);const start=()=>{if(document.hidden||v.ended)return;if(playing!==v){pause();playing=v;}document.dispatchEvent(new CustomEvent('diamond:original-preview-start',{detail:{source:'compact',video:v}}));v.play().catch(()=>{if(playing===v)playing=null;});};v.addEventListener('play',()=>play.textContent='Pause');v.addEventListener('pause',()=>play.textContent=v.ended?'Replay':'Play');v.addEventListener('ended',()=>{if(playing===v)playing=null;play.textContent='Replay';});play.onclick=()=>{if(!v.paused){pause();return;}if(v.ended)v.currentTime=0;start();};card.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&hover.matches&&!reduced.matches)start();});card.addEventListener('pointerleave',()=>{if(playing===v)pause();});card.append(v,caption,play);row.append(card);}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});document.addEventListener('diamond:original-preview-start',e=>{if(e.detail?.source!=='compact'||e.detail?.video!==playing)pause();});
 }catch{status.textContent='No approved original shorts available right now.'}
 return {stop:pause,disconnect:()=>{pause();visibility?.disconnect();}};
}
