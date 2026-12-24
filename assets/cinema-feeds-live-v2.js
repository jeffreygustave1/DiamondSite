/* DiamondSite: independent, data-driven real and AI film feeds.
   Catalog entries are reviewed source files, never arbitrary search/crawl results. */
(function(){
'use strict';
const CATALOG='/assets/cinema-catalog.json';
const clip=(x,a,b)=>Math.max(a,Math.min(b,x));
const num=x=>Number.isFinite(x)?x:0;
const total=title=>title.parts.reduce((n,p)=>n+p.duration,0);
function livePosition(items,epoch,now=Date.now()){
 let elapsed=Math.max(0,(now-epoch)/1000);for(const title of items){const duration=total(title);if(elapsed<duration)return {id:title.id,time:elapsed,ended:false};elapsed-=duration}return {id:items.at(-1)?.id||null,time:items.length?total(items.at(-1)):0,ended:true};
}
function clock(sec){
 sec=Math.max(0,Math.floor(num(sec)));
 const h=Math.floor(sec/3600),m=Math.floor(sec/60)%60,s=sec%60;
 return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s).padStart(2,'0');
}
function sourceAllowed(src,kind){
 if(typeof src!=='string')return false;
 if(kind==='modern')return /^\/assets\/modern-cinema\/[a-z0-9/-]+\.mp4$/i.test(src);
 if(kind==='ai'||kind==='photoreal')return /^\/assets\/ai-cinema\/[a-z0-9/-]+\.mp4$/i.test(src);
 try{const u=new URL(src);return u.protocol==='https:'&&u.hostname==='upload.wikimedia.org'&&u.pathname.startsWith('/wikipedia/commons/')&&/\.webm$/i.test(u.pathname)}catch{return false}
}
function validCatalog(raw,kind){
 const input=raw?.schemaVersion===1&&Array.isArray(raw[kind])?raw[kind]:[], seen=new Set(), output=[];
 for(const t of input){
  if(!t||t.kind!==kind||typeof t.id!=='string'||!/^[-a-z0-9]+$/.test(t.id)||seen.has(t.id)||
     typeof t.title!=='string'||!t.title.trim()||!Array.isArray(t.parts)||!t.parts.length||
     !t.parts.every(p=>p&&typeof p.title==='string'&&Number.isFinite(p.duration)&&p.duration>0&&Array.isArray(p.srcs)&&p.srcs.length&&p.srcs.every(s=>sourceAllowed(s,kind))))continue;
  if((kind==='photoreal'||kind==='modern')&&(t.rights?.music!=='verified-music-free'||t.rights?.authorization!=='verified-file'||typeof t.rights?.evidence!=='string'||!t.rights.evidence.trim()))continue;
  if(kind==='modern'&&(!Number.isInteger(t.year)||t.year<2026))continue;
  if(kind==='real'){
   let source;try{source=new URL(t.source)}catch{continue}
   if(source.protocol!=='https:'||source.hostname!=='commons.wikimedia.org'||!source.pathname.startsWith('/wiki/File:')||!Number.isInteger(t.year)||t.year>1930)continue;
  }
  seen.add(t.id);output.push(t);
 }
 return output;
}
function nextUnfinished(items,active,completed){
 if(!items.length)return null;
 let start=items.findIndex(x=>x.id===active);
 for(let i=1;i<=items.length;i++){
  const item=items[(start+i+items.length)%items.length];
  if(!completed.has(item.id))return item.id;
 }
 return null;
}
function previousOrNext(items,active,direction){
 const i=items.findIndex(x=>x.id===active);
 if(i<0||items.length<2||![-1,1].includes(direction))return null;
 return items[(i+direction+items.length)%items.length].id;
}
function partForTime(title,time){
 const target=clip(num(time),0,Math.max(0,total(title)-.1));let base=0;
 for(let i=0;i<title.parts.length;i++){
  const p=title.parts[i];
  if(target<base+p.duration||i===title.parts.length-1)return {index:i,local:Math.max(0,target-base),base};
  base+=p.duration;
 }
 return {index:0,local:0,base:0};
}
function readState(raw){
 let x;try{x=JSON.parse(raw||'null')}catch{}
 return {active:typeof x?.active==='string'?x.active:null,
  completed:new Set(Array.isArray(x?.completed)?x.completed.filter(x=>typeof x==='string'):[]),
  progress:x?.progress&&typeof x.progress==='object'&&!Array.isArray(x.progress)?x.progress:{},exhausted:x?.exhausted===true};
}
function swipeDirection(dx,dy){
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dy)<60||Math.abs(dy)<Math.abs(dx)*1.35)return 0;
 return dy<0?1:-1;
}
if(typeof module!=='undefined'&&module.exports){module.exports={validCatalog,nextUnfinished,previousOrNext,partForTime,readState,swipeDirection,total,clock,livePosition};return}
let catalogPromise=null;
function catalog(refresh=false){
 if(!catalogPromise||refresh)catalogPromise=fetch(CATALOG,{cache:'no-cache',credentials:'same-origin'})
  .then(r=>{if(!r.ok)throw new Error('catalog unavailable');return r.json()})
  .catch(e=>{catalogPromise=null;throw e});
 return catalogPromise;
}
const viewerRoot=document.getElementById('cinemaViewer');
let activeViewer=null,lastFocus=null,drag=null;const controllers=[];
function notifyViewerChange(){for(const c of controllers)c.sync();if(typeof document.dispatchEvent==='function'&&typeof Event==='function')document.dispatchEvent(new Event('cinema:viewerchange'))}
const viewer=viewerRoot?{
 root:viewerRoot,stage:viewerRoot.querySelector('[data-cinema-stage]'),title:viewerRoot.querySelector('[data-viewer-title]'),
 meta:viewerRoot.querySelector('[data-viewer-meta]'),status:viewerRoot.querySelector('[data-viewer-status]'),
 progress:viewerRoot.querySelector('[data-viewer-progress]'),time:viewerRoot.querySelector('[data-viewer-time]'),
 prev:viewerRoot.querySelector('[data-viewer-prev]'),next:viewerRoot.querySelector('[data-viewer-next]'),
 close:viewerRoot.querySelector('[data-viewer-close]'),live:viewerRoot.querySelector('[data-viewer-live]')
}:null;
function closeViewer(){
 if(!activeViewer||!viewer)return;
 const c=activeViewer;activeViewer=null;viewer.root.hidden=true;document.body.classList.remove('cinema-viewer-open');
 c.home.appendChild(c.video);notifyViewerChange();if(lastFocus?.focus)lastFocus.focus();lastFocus=null;drag=null;
}
function openViewer(c,button){
 if(!viewer)return;
 if(activeViewer&&activeViewer!==c)closeViewer();
 lastFocus=button||document.activeElement;activeViewer=c;viewer.root.hidden=false;
 document.body.classList.add('cinema-viewer-open');viewer.stage.appendChild(c.video);
 c.render();notifyViewerChange();c.activate();viewer.close.focus();
}
if(viewer){
 viewer.close.addEventListener('click',closeViewer);viewer.live?.addEventListener('click',()=>activeViewer?.returnLive());
 viewer.prev.addEventListener('click',()=>activeViewer?.step(-1,true));
 viewer.next.addEventListener('click',()=>activeViewer?.step(1,true));
 viewer.progress.addEventListener('change',()=>activeViewer?.seek(Number(viewer.progress.value),true));
 document.addEventListener('keydown',e=>{
  if(!activeViewer)return;
  if(e.key==='Escape'){e.preventDefault();closeViewer()}
  else if(e.key==='Tab'){
   const candidates=[...viewer.root.querySelectorAll('button:not([disabled]),input:not([disabled]),video[controls]')].filter(x=>!x.hidden);
   const first=candidates[0],last=candidates[candidates.length-1];
   if(e.shiftKey&&document.activeElement===first&&last){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&document.activeElement===last&&first){e.preventDefault();first.focus()}
  }
 });
 viewer.stage.addEventListener('touchstart',e=>{
  if(!activeViewer||e.touches.length!==1)return;
  const t=e.touches[0],target=e.target;
  if(target.closest?.('button,input,select,a,[role="button"]'))return;
  // Leave the bottom band of the native video untouched for playback/seek controls.
  const r=activeViewer.video.getBoundingClientRect();
  if(target===activeViewer.video&&t.clientY>r.bottom-58)return;
  drag={x:t.clientX,y:t.clientY};
 },{passive:true});
 viewer.stage.addEventListener('touchend',e=>{
  if(!drag||!activeViewer){drag=null;return}
  const t=e.changedTouches[0],direction=t&&swipeDirection(t.clientX-drag.x,t.clientY-drag.y);drag=null;
  if(direction){if(e.cancelable)e.preventDefault();activeViewer.step(direction,true)}
 },{passive:false});
 viewer.stage.addEventListener('touchcancel',()=>{drag=null},{passive:true});
}
function mount(kind,rootId,videoId){
 const root=document.getElementById(rootId),video=document.getElementById(videoId);if(!root||!video)return;
 const home=root.querySelector('[data-cinema-video-home]'),titleEl=root.querySelector('[data-feed-title]'),summary=root.querySelector('[data-feed-summary]'),
 meta=root.querySelector('[data-feed-meta]'),status=root.querySelector('[data-cinema-status]'),
 previous=root.querySelector('[data-cinema-prev]'),next=root.querySelector('[data-cinema-next]'),
 retry=root.querySelector('[data-cinema-retry]'),replay=root.querySelector('[data-cinema-replay]'),
 open=root.querySelector('[data-cinema-open]'),source=root.querySelector('[data-cinema-source]'),
 browse=root.querySelector('[data-cinema-browse]'),list=root.querySelector('[data-cinema-list]'),
 progress=root.querySelector('[data-cinema-progress]'),time=root.querySelector('[data-cinema-time]');
 const key='diamondsite-cinema-'+kind+'-v2', storage={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
 const saved=readState(storage.get(key));
 const liveButton=root.querySelector('[data-cinema-live]'),liveBadge=root.querySelector('[data-cinema-live-status]');let liveMode=Boolean(liveButton),liveEpoch=Number(storage.get(key+'-live-epoch'));
 if(!Number.isFinite(liveEpoch)||liveEpoch<=0||liveEpoch>Date.now()){liveEpoch=Date.now();storage.set(key+'-live-epoch',String(liveEpoch))}
 function showLive(){if(activeViewer===controller&&viewer?.live)viewer.live.textContent=liveMode?'Live schedule':'Return to live';if(liveBadge)liveBadge.textContent=liveMode?(exhausted?'Schedule ended':'Virtual live · advances on this browser'):'On demand';if(liveButton)liveButton.textContent=liveMode?'Live schedule':'Return to live';}
 function manual(){if(liveMode){liveMode=false;showLive()}}
 if(kind==='real'&&!saved.active){
  try{const old=JSON.parse(storage.get('diamondsite-cinema-film-v1')||'null');if(old?.id){saved.active=old.id;saved.progress[old.id]=Math.max(0,num(old.time));}}catch{}
 }
 let items=[],item=null,part=0,offset=0,completed=saved.completed,positions=saved.progress;
 let visible=false,loaded=false,loading=false,seeking=false,wantPlay=true,exhausted=saved.exhausted,attempt=0,revision=0,lastSaved=0;
 let refreshing=false,controller,assetAbort=null,objectURL=null,waitingAsset=false;
 const canShow=()=>!document.hidden&&(activeViewer?activeViewer===controller:visible&&root.getClientRects().length>0);
 const wholeTime=()=>item?item.parts.slice(0,part).reduce((sum,p)=>sum+p.duration,0)+(loaded&&!loading?clip(num(video.currentTime),0,item.parts[part].duration):offset):0;
 const state=()=>{if(item)positions[item.id]=wholeTime();storage.set(key,JSON.stringify({active:item?.id||saved.active,progress:positions,completed:[...completed],exhausted}))};
 function statusText(value){status.textContent=value;if(activeViewer===controller)viewer.status.textContent=value}
 function metadata(){
  if(!item)return '';
  const runtime=clock(total(item));
  return kind==='real'?item.year+' · '+runtime+' · Full live-action silent movie · Public domain (US)':
   item.year+' · '+runtime+' · '+item.edition+' · '+((kind==='photoreal'||kind==='modern')?'Music-free':'Silent');
 }
 function renderProgress(){
  if(!item)return;
  const max=total(item),pos=clip(wholeTime(),0,max),lab=clock(pos)+' / '+clock(max)+(item.parts.length>1?' · Chapter '+(part+1)+' of '+item.parts.length:'');
  progress.max=String(max);progress.value=String(pos);time.textContent=lab;
  if(activeViewer===controller){
   viewer.progress.max=String(max);viewer.progress.value=String(pos);viewer.time.textContent=lab;
  }
 }
 function render(){
  if(!item)return;
  titleEl.textContent=item.title;meta.textContent=metadata();video.setAttribute('aria-label',item.title);if(summary)summary.textContent=item.description||'';
  if(kind!=='real'&&typeof item.poster==='string'&&/^\/assets\/ai-cinema\/[a-z0-9/-]+\.jpg$/i.test(item.poster))video.poster=item.poster;
  const many=items.length>1;previous.disabled=!many;next.disabled=!many;open.disabled=false;
  replay.hidden=!exhausted;progress.disabled=false;
  if(source){source.href=item.source||'#';source.hidden=!item.source}
  if(activeViewer===controller){viewer.title.textContent=item.title;viewer.meta.textContent=metadata()+(liveMode?' · Live schedule':' · On demand');viewer.prev.disabled=!many;viewer.next.disabled=!many;viewer.status.textContent=status.textContent;if(viewer.live){viewer.live.hidden=!liveButton;viewer.live.textContent=liveMode?'Live schedule':'Return to live'}}
  renderProgress();
  if(browse?.open)renderList();
 }
 function renderList(){
  if(!list)return;
  const f=document.createDocumentFragment();
  for(const movie of items){
   const button=document.createElement('button');button.type='button';button.className='cinema-catalog-item';
   button.textContent=movie.title+' · '+clock(total(movie))+(completed.has(movie.id)?' · Watched':'');
   if(movie.id===item?.id)button.setAttribute('aria-current','true');
   button.addEventListener('click',()=>selectTitle(movie.id,true));f.appendChild(button);
  }
  list.replaceChildren(f);
 }
 browse?.addEventListener('toggle',()=>{if(browse.open)renderList()});
 function tryPlay(force=false){
  if(!loaded||waitingAsset||exhausted||!wantPlay||(!force&&!canShow()))return;
  const active=revision;
  try{
   const p=video.play();
   if(p?.catch)p.catch(()=>{if(active===revision&&!exhausted&&canShow()&&!loading)statusText('Tap the video’s Play button to continue.')});
  }catch{if(canShow())statusText('Tap Play to continue.')}
 }
 function releaseAsset(){
  if(assetAbort){assetAbort.abort();assetAbort=null}
  if(objectURL){try{URL.revokeObjectURL(objectURL)}catch{}objectURL=null}
  waitingAsset=false;
 }
 function assign(){
  if(!item)return;
  loaded=true;loading=true;seeking=false;retry.hidden=true;const token=++revision;
  const original=item.parts[part].srcs[attempt];
  video.setAttribute('data-cinema-source-url',original);
  video.muted=true;video.defaultMuted=true;video.loop=false;video.preload='metadata';
  if(!exhausted)statusText(item.parts.length>1?'Loading '+item.parts[part].title+'…':'Loading full movie…');
  const attach=src=>{
   if(token!==revision)return;
   waitingAsset=false;video.src=src;video.load();
  };
  if(kind!=='real'&&typeof Blob==='function'&&typeof URL.createObjectURL==='function'){
   // Pages' static MP4 responses may return 200 even when a Range is requested.
   // Our original silent chapters are small. A locally fetched Blob gives the
   // native player a fully seekable file, so whole-film seek and resume work
   // without Workers requests, extra servers, or false completion of a chapter.
   if(!video.paused)video.pause();
   video.removeAttribute('src');video.load();releaseAsset();
   waitingAsset=true;video.preload='auto';
   assetAbort=typeof AbortController==='function'?new AbortController():null;
   const options={cache:'force-cache',credentials:'same-origin'};
   if(assetAbort)options.signal=assetAbort.signal;
   fetch(original,options).then(res=>{
    if(!res.ok)throw Error('chapter unavailable');
    const bytes=Number(res.headers?.get?.('content-length')||0);
    if(bytes>12*1024*1024)throw Error('chapter too large for in-memory seek');
    return res.blob();
   }).then(blob=>{
    if(token!==revision)return;
    if(!blob.size||blob.size>12*1024*1024||!/^video\/mp4(?:$|;)/i.test(blob.type))throw Error('invalid chapter media');
    assetAbort=null;objectURL=URL.createObjectURL(blob);attach(objectURL);
   }).catch(()=>{
    if(token!==revision)return;
    assetAbort=null;attach(original);
   });
  }else attach(original);
 }
 function alignLive(force=false){
  if(!liveMode||!items.length)return;
  const slot=livePosition(items,liveEpoch);
  if(slot.ended){if(!exhausted){exhausted=true;wantPlay=false;if(!video.paused)video.pause();render();state()}showLive();statusText('Live lineup finished. No additional authorized films; browse on demand while waiting for more.');return;}
  if(!item||item.id!==slot.id||force||(!loading&&!seeking&&Math.abs(wholeTime()-slot.time)>15)){
   const t=items.find(x=>x.id===slot.id);if(!t)return;item=t;exhausted=false;wantPlay=true;showLive();const p=partForTime(t,slot.time);switchPart(p.index,p.local);statusText('Live schedule · current title follows the clock.');
  }
 }
 function sync(){
  if(liveMode&&canShow())alignLive();
  if(!item)return;
  if(!canShow()){
   if(loaded){if(!video.paused)video.pause();state()}
   return;
  }
  if(!loaded&&!exhausted)assign();
  else if(loaded&&!loading)tryPlay();
 }
 function switchPart(nextPart,local=0,gesture=false){
  if(!item||nextPart<0||nextPart>=item.parts.length)return;
  loading=true;seeking=false;revision++;if(!video.paused)video.pause();
  part=nextPart;offset=clip(num(local),0,Math.max(0,item.parts[part].duration-.1));attempt=0;
  loaded=false;video.removeAttribute('src');video.load();releaseAsset();loading=false;wantPlay=!exhausted;
  render();state();
  if(canShow()||gesture){assign();if(gesture)tryPlay(true)}
 }
 function selectTitle(id,gesture=false,fromAuto=false){
  const t=items.find(x=>x.id===id);if(!t)return;
  if(gesture)manual();if(item)state();
  // A user may choose a completed title again. Auto-next never selects a completed title.
  item=t;exhausted=false;wantPlay=true;
  let time=completed.has(id)?0:clip(num(positions[id]),0,Math.max(0,total(t)-.1));
  if(fromAuto&&time>=total(t)-.5)time=0;
  const p=partForTime(t,time);switchPart(p.index,p.local,gesture);
  statusText(loaded?status.textContent:'Ready. Scroll into view or open full size to play.');
 }
 function step(direction,gesture=false){
  const id=previousOrNext(items,item?.id,direction);
  if(id)selectTitle(id,gesture);
  else if(item)statusText('Only one authorized title is available right now. More titles will appear when added.');
 }
 function seek(sec,gesture=false){
  if(!item)return;if(gesture)manual();
  exhausted=false;wantPlay=true;
  const p=partForTime(item,sec);
  if(p.index===part&&loaded&&!loading&&Number.isFinite(video.duration)){
   try{const destination=clip(p.local,0,Math.max(0,video.duration-.1));seeking=Math.abs(video.currentTime-destination)>.1;video.currentTime=destination;state();renderProgress();tryPlay(gesture)}catch{seeking=false;switchPart(p.index,p.local,gesture)}
  }else switchPart(p.index,p.local,gesture);
 }
 function replayLineup(){
  if(!item)return;manual();
  completed=new Set();positions={};exhausted=false;item=null;selectTitle(items[0].id,true);
 }
 async function finishTitle(){
  if(refreshing||!item)return;
  const finished=item.id;completed.add(finished);positions[finished]=total(item);exhausted=true;wantPlay=false;state();render();
  let id=nextUnfinished(items,finished,completed);
  if(id){selectTitle(id,false,true);return}
  refreshing=true;const rev=revision;
  statusText('Checking for more available films…');
  try{
   const fresh=validCatalog(await catalog(true),kind);
   if(revision!==rev||item?.id!==finished)return;
   if(fresh.length){items=fresh;item=items.find(x=>x.id===finished)||item}
   id=nextUnfinished(items,finished,completed);
   if(id){selectTitle(id,false,true);return}
  }catch{}finally{refreshing=false}
  if(item?.id===finished&&revision===rev){
   exhausted=true;wantPlay=false;render();state();
   statusText('You’re caught up. No unseen authorized titles are available right now. Replay the lineup or revisit a movie.');
  }
 }
 controller={video,home,render,sync,step,seek,returnLive:()=>{liveMode=true;showLive();alignLive(true);sync()},activate:()=>{
  // Moving one native video into the full-size viewer preserves its exact position.
  if(liveMode)alignLive();if(exhausted){statusText('You’re caught up. Replay the lineup or choose another film.');return}
  wantPlay=true;if(!loaded)assign();tryPlay(true)
 }};
 controllers.push(controller);
 showLive();if(liveButton)liveButton.addEventListener('click',()=>{liveMode=true;showLive();alignLive(true);sync()});if(liveButton&&typeof setInterval==='function')setInterval(()=>{if(liveMode&&canShow())alignLive()},15000);
 open.disabled=true;previous.disabled=true;next.disabled=true;progress.disabled=true;
 open.addEventListener('click',()=>{if(item)openViewer(controller,open)});
 video.addEventListener('dblclick',()=>{if(activeViewer!==controller&&item)openViewer(controller,open)});
 previous.addEventListener('click',()=>step(-1,true));next.addEventListener('click',()=>step(1,true));
 replay.addEventListener('click',replayLineup);
 progress.addEventListener('change',()=>seek(Number(progress.value),true));
 retry.addEventListener('click',()=>{
  if(!item){init(true);return}
  offset=loaded&&!loading?num(video.currentTime):offset;attempt=0;wantPlay=!exhausted;assign();tryPlay(true)
 });
 video.addEventListener('loadedmetadata',()=>{
  if(!loaded||!item)return;loading=false;
  if(Number.isFinite(video.duration)&&video.duration>0){
   const desired=clip(offset,0,Math.max(0,video.duration-.1));
   if(desired>.12)try{seeking=Math.abs(video.currentTime-desired)>.1;video.currentTime=desired}catch{seeking=false}
  }
  retry.hidden=true;renderProgress();
  statusText(item.parts.length>1?'Chapter '+(part+1)+' of '+item.parts.length+' · One continuous film.':'Full movie · Next unseen title follows automatically.');
  tryPlay();
 });
 video.addEventListener('playing',()=>{
  if(!canShow()){video.pause();return}
  loading=false;wantPlay=true;retry.hidden=true;
  statusText(item.parts.length>1?'Now playing · '+item.parts[part].title+' · Chapter '+(part+1)+' of '+item.parts.length:'Now playing · Full-length film.');
 });
 video.addEventListener('pause',()=>{
  if(canShow()&&loaded&&!loading&&!seeking&&!video.seeking&&!video.ended&&!exhausted){wantPlay=false;manual();statusText('Paused on demand. Return to live to catch up with the schedule.')}
  state();renderProgress();
 });
 video.addEventListener('timeupdate',()=>{renderProgress();if(Date.now()-lastSaved>=2000){lastSaved=Date.now();state()}});
 video.addEventListener('seeking',()=>{if(liveMode&&!loading&&!seeking&&canShow())manual()});
 video.addEventListener('seeked',()=>{seeking=false;state();renderProgress();if(wantPlay&&canShow())tryPlay()});
 video.addEventListener('canplay',()=>{if(!loading&&wantPlay&&canShow())tryPlay()});
 video.addEventListener('ended',()=>{
  if(!item||!loaded||loading||exhausted)return;
  if(part+1<item.parts.length){switchPart(part+1,0);return}
  if(liveMode){alignLive(true);return}
  finishTitle();
 });
 video.addEventListener('error',()=>{
  if(!loaded||!item||waitingAsset)return;
  if(attempt+1<item.parts[part].srcs.length){offset=Number.isFinite(video.currentTime)&&video.currentTime>0?video.currentTime:offset;attempt++;assign();return}
  loading=false;retry.hidden=false;statusText(kind==='real'
    ?'This stream couldn’t load, or this browser cannot play WebM. Retry, choose another title, or open the full film at Wikimedia.'
    :'This chapter couldn’t load. Retry or seek to another chapter using the movie timeline.');
 });
 document.addEventListener('visibilitychange',sync);window.addEventListener('pagehide',state);
 if('IntersectionObserver'in window){
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting&&entry.intersectionRatio>=.25;sync()},{threshold:[0,.25]}).observe(video);
 }else{
  const check=()=>{const r=video.getBoundingClientRect();visible=r.bottom>0&&r.top<innerHeight&&r.width>0;sync()};
  window.addEventListener('scroll',check,{passive:true});window.addEventListener('resize',check);check()
 }
 async function init(refresh=false){
  retry.hidden=true;statusText('Loading the movie catalog…');
  try{
   items=validCatalog(await catalog(refresh),kind);
   if(!items.length){if(kind==='photoreal'||kind==='modern'){root.hidden=true;return}throw Error('no approved titles')}
   if(kind==='modern')root.hidden=false;
   if(kind==='photoreal'){root.hidden=false;const notice=document.querySelector('[data-photoreal-note]');if(notice)notice.textContent='Continuous inline playback below uses the reviewed music-free movie catalog. Separate YouTube creator promotions open on YouTube.'}
   if(liveMode){const slot=livePosition(items,liveEpoch);if(slot.ended){item=items.at(-1);part=item.parts.length-1;offset=item.parts[part].duration;exhausted=true;wantPlay=false;render();showLive();statusText('Live lineup finished. No additional authorized films; browse on demand.');return}alignLive(true);sync();return}
   let selected=items.find(x=>x.id===saved.active);
   if(!selected)selected=items[kind==='real'?Math.floor(Date.now()/86400000)%items.length:0];
   if(exhausted){
    const newId=nextUnfinished(items,selected.id,completed);
    if(newId){exhausted=false;selectTitle(newId);return}
    item=selected;const p=partForTime(item,num(positions[item.id]));part=p.index;offset=p.local;
    render();statusText('You’re caught up. Replay the lineup or revisit a film. More authorized titles will appear when added.');return;
   }
   item=selected;const p=partForTime(item,num(positions[item.id]));part=p.index;offset=p.local;render();state();sync();
   if(!loaded)statusText('Ready. Scroll into view or watch full size. The next unseen title plays after this one.');
  }catch{retry.hidden=false;statusText('No playable catalog is available right now. Retry to check again.')}
 }
 init();
}
mount('modern','modernInlineSpotlight','modernMoviePlayer');
mount('real','movieSpotlight','moviePlayer');
mount('ai','aiMovieSpotlight','aiMoviePlayer');
mount('photoreal','realisticInlineSpotlight','realisticMoviePlayer');
})();
