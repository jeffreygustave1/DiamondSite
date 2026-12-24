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
if(typeof document!=='undefined'&&document.querySelector('#feed')&&document.querySelector('#clip')){
 const feed=document.querySelector('#feed'),status=document.querySelector('#status'),position=document.querySelector('#position'),prev=document.querySelector('#previous'),next=document.querySelector('#next');let cards=[],active=-1,observer,manualPause=new Set(),systemPause=new WeakSet(),played=new Set(),attempts=new Map();const params=new URLSearchParams(location.search),embedded=params.get('embedded')==='1'&&window.parent!==window,osReduced=matchMedia('(prefers-reduced-motion:reduce)'),reduced={get matches(){return osReduced.matches||params.get('motion')==='reduce'}};if(embedded)document.documentElement.dataset.scrollEmbedded='true';const notify=text=>{if(embedded)window.parent.postMessage({type:'diamondsite:scroll-status',text},location.origin)};
 function pauseVideo(v){if(!v)return;v.autoplay=false;if(!v.paused){systemPause.add(v);v.pause();}}
 function autoStart(i){if(i<0||i!==active||document.hidden||reduced.matches||manualPause.has(i))return;const v=cards[i]?.querySelector('video');if(!v||v.ended||!v.paused)return;v.muted=true;v.defaultMuted=true;v.setAttribute('muted','');v.autoplay=true;v.preload='auto';const count=attempts.get(i)||0;if(count>=3)return;attempts.set(i,count+1);v.play().catch(error=>{if(active===i&&error?.name==='NotAllowedError'){v.autoplay=false;notify('DIAMOND original · Device blocked automatic playback · Tap the video Play control')}});}
 function go(i){if(i>=0&&i<cards.length)cards[i].scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});}
 function sync(i){if(active===i)return;active=i;if(i>=0)attempts.delete(i);cards.forEach((c,n)=>{const v=c.querySelector('video');if(v&&n!==i)pauseVideo(v);});autoStart(i);if(i<0)return;position.textContent=i===cards.length-1?'End of feed':(i+1)+' / '+(cards.length-1);prev.disabled=i<=0;next.disabled=i>=cards.length-1;if(embedded){const title=cards[i]?.querySelector('h1')?.textContent||'';notify(i===cards.length-1?'DIAMOND originals · You’re caught up · No repeat':('DIAMOND original · '+title+' · Silent · '+(i+1)+'/'+(cards.length-1)))}}
 prev.onclick=()=>go(active-1);next.onclick=()=>go(active+1);
 feed.addEventListener('keydown',e=>{if(e.target!==feed)return;if(['ArrowDown','PageDown','ArrowUp','PageUp'].includes(e.key)){e.preventDefault();go(active+(/Down$/.test(e.key)?1:-1));}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cards.forEach(c=>pauseVideo(c.querySelector('video')));else autoStart(active);});osReduced.addEventListener?.('change',e=>{if(e.matches)cards.forEach(c=>pauseVideo(c.querySelector('video')));else autoStart(active)});if(embedded){window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===window.parent&&e.data?.type==='diamondsite:scroll-pause'){cards.forEach(c=>pauseVideo(c.querySelector('video')));}});document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();window.parent.postMessage({type:'diamondsite:scroll-close'},location.origin)}});}
 approvedOriginals().then(items=>{if(!items.length)throw Error('No cleared originals');status.remove();
 for(const [i,item] of items.entries()){const c=document.querySelector('#clip').content.firstElementChild.cloneNode(true),v=c.querySelector('video'),p=c.querySelector('.play');v.defaultMuted=true;v.muted=true;v.setAttribute('muted','');v.playsInline=true;v.setAttribute('playsinline','');v.loop=false;v.preload='none';v.setAttribute('aria-label',item.title+' · '+item.duration+' seconds · silent original scene');v.src=item.src;v.addEventListener('canplay',()=>{if(active===i&&!manualPause.has(i)&&v.paused)autoStart(i)});c.querySelector('h1').textContent=item.title;c.querySelector('p').textContent=item.duration+' seconds · Original 3D scene, not a full episode';v.onplay=()=>{p.textContent='Pause';played.add(i);manualPause.delete(i);cards.forEach((other,n)=>{if(n!==i)pauseVideo(other.querySelector('video'))});if(embedded&&active===i)notify('DIAMOND original · '+item.title+' · Playing muted · '+(i+1)+'/'+items.length)};v.onpause=()=>{p.textContent='Play';if(systemPause.has(v))systemPause.delete(v);else if(played.has(i)&&!v.ended){manualPause.add(i);v.autoplay=false}};v.onerror=()=>{c.querySelector('p').textContent='Video temporarily unavailable.'};p.onclick=()=>{if(v.paused){manualPause.delete(i);v.play().catch(()=>{});}else{manualPause.add(i);v.pause();}};c.querySelector('.fullscreen').onclick=async()=>{try{if(v.requestFullscreen)await v.requestFullscreen();else if(v.webkitEnterFullscreen)v.webkitEnterFullscreen();}catch{}};v.onended=()=>{manualPause.add(i);if(active===i&&!document.hidden&&!reduced.matches)go(i+1)};feed.append(c);cards.push(c);}
 const end=document.createElement('article');end.className='end';const h=document.createElement('h1');h.textContent='You’re caught up.';const p=document.createElement('p');p.textContent='More original clips appear after review. Nothing repeats automatically.';end.append(h,p);feed.append(end);cards.push(end);
 const ratios=new Map();observer=new IntersectionObserver(es=>{es.forEach(e=>ratios.set(e.target,e.intersectionRatio));let best=-1,m=.55;cards.forEach((c,i)=>{if((ratios.get(c)||0)>m){m=ratios.get(c);best=i;}});sync(best);},{root:feed,threshold:[0,.55,.8,1]});cards.forEach(c=>observer.observe(c));sync(0);setTimeout(()=>{if(active===0)autoStart(0)},600);
 }).catch(()=>{status.textContent='No approved originals are available right now. Please try again later.';notify('No approved originals available right now');prev.disabled=next.disabled=true;});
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
