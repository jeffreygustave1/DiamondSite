// Canonical DIAMOND catalog only. No discovery URL, external stream or identity data.
export function originals(raw){
 if(raw?.schemaVersion!==1||!Array.isArray(raw.original3d))return [];
 const allowed=new Set(['/assets/ai-cinema/sealed-letter/preview.mp4','/assets/ai-cinema/sealed-letter/continuation.mp4']);
 const used=new Set();return raw.original3d.flatMap(t=>{
 if(t?.rights?.authorization!=='owner-original'||t.rights.music!=='silent-original'||typeof t.title!=='string'||!Array.isArray(t.parts))return [];
 return t.parts.flatMap(p=>{const src=p?.srcs?.[0];if(!allowed.has(src)||used.has(src)||!Number.isFinite(p.duration)||p.duration<=0)return [];used.add(src);return [{title:t.title,src,duration:p.duration}]});
 });
}
if(typeof document!=='undefined'){
 const feed=document.querySelector('#feed'),status=document.querySelector('#status'),position=document.querySelector('#position'),prev=document.querySelector('#previous'),next=document.querySelector('#next');let cards=[],active=-1,observer,manualPause=new Set();
 function go(i){if(i>=0&&i<cards.length)cards[i].scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});}
 function sync(i){if(active===i)return;active=i;cards.forEach((c,n)=>{const v=c.querySelector('video');if(!v)return;if(n!==i)v.pause();else if(!document.hidden&&!manualPause.has(i))v.play().catch(()=>{});});position.textContent=i===cards.length-1?'End of feed':(i+1)+' / '+(cards.length-1);prev.disabled=i<=0;next.disabled=i>=cards.length-1;}
 prev.onclick=()=>go(active-1);next.onclick=()=>go(active+1);
 feed.addEventListener('keydown',e=>{if(e.target!==feed)return;if(['ArrowDown','PageDown','ArrowUp','PageUp'].includes(e.key)){e.preventDefault();go(active+(/Down$/.test(e.key)?1:-1));}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cards.forEach(c=>c.querySelector('video')?.pause());else if(active>=0&&!manualPause.has(active))cards[active].querySelector('video')?.play().catch(()=>{});});
 fetch('/assets/cinema-catalog.json',{credentials:'omit',cache:'no-store'}).then(r=>{if(!r.ok)throw Error('No catalog');return r.json()}).then(raw=>{
 const items=originals(raw);if(!items.length)throw Error('No cleared originals');status.remove();
 for(const [i,item] of items.entries()){const c=document.querySelector('#clip').content.firstElementChild.cloneNode(true),v=c.querySelector('video'),p=c.querySelector('.play');v.src=item.src;v.defaultMuted=true;v.muted=true;v.loop=false;c.querySelector('h1').textContent=item.title;c.querySelector('p').textContent=item.duration+' seconds · Original 3D scene, not a full episode';v.onplay=()=>p.textContent='Pause';v.onpause=()=>p.textContent='Play';v.onerror=()=>{c.querySelector('p').textContent='Video temporarily unavailable.'};p.onclick=()=>{if(v.paused){manualPause.delete(i);v.play().catch(()=>{});}else{manualPause.add(i);v.pause();}};c.querySelector('.fullscreen').onclick=async()=>{try{if(v.requestFullscreen)await v.requestFullscreen();else if(v.webkitEnterFullscreen)v.webkitEnterFullscreen();}catch{}};v.onended=()=>{manualPause.add(i);if(active===i&&!document.hidden)go(i+1)};feed.append(c);cards.push(c);}
 const end=document.createElement('article');end.className='end';const h=document.createElement('h1');h.textContent='You’re caught up.';const p=document.createElement('p');p.textContent='More original clips appear after review. Nothing repeats automatically.';end.append(h,p);feed.append(end);cards.push(end);
 const ratios=new Map();observer=new IntersectionObserver(es=>{es.forEach(e=>ratios.set(e.target,e.intersectionRatio));let best=-1,m=.55;cards.forEach((c,i)=>{if((ratios.get(c)||0)>m){m=ratios.get(c);best=i;}});if(best>=0)sync(best);},{root:feed,threshold:[0,.55,.8,1]});cards.forEach(c=>observer.observe(c));sync(0);
 }).catch(()=>{status.textContent='No approved originals are available right now. Please try again later.';prev.disabled=next.disabled=true;});
}
