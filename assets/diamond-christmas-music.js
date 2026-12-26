/* DiamondSite seasonal music: original local instrumental only.
   Browser autoplay and background-media restrictions are respected. */
(()=>{
"use strict";
const panel=document.getElementById("diamondChristmasMusic"),form=document.getElementById("searchForm");
if(!panel||!form||window.top!==window.self||document.body.classList.contains("browser-private-mode"))return;
const volume=document.getElementById("diamondChristmasVolume"),output=document.getElementById("diamondChristmasVolumeValue"),button=document.getElementById("diamondChristmasMute"),mode=document.getElementById("diamondChristmasMusicMode"),message=document.getElementById("diamondChristmasMusicStatus");
const KEY="diamondsite-christmas-music-v1",LEASE="diamondsite-christmas-audio-owner-v1",LOCK="diamondsite-christmas-audio";
const defaults={volume:10,muted:false,behavior:"continue",lastBehavior:"continue"};
const safeRead=(key)=>{try{return JSON.parse(localStorage.getItem(key)||"null")}catch{return null}};
function read(){const r=safeRead(KEY)||{};return {volume:Number.isFinite(r.volume)?Math.round(Math.min(100,Math.max(0,r.volume))):10,muted:r.muted===true,behavior:["continue","home","off"].includes(r.behavior)?r.behavior:"continue",lastBehavior:r.lastBehavior==="home"?"home":"continue"};}
let prefs=read(),audio=null,ctx=null,gain=null,release=null,claiming=false,heartbeat=null,generation=0,pageGone=false,blocked=false,otherTab=false,started=false,requested=false,lastVisibleHome=false,bufferSource=null,decodedBuffer=null,autoAttempted=false,buttonIntent=null;
const owner=globalThis.crypto?.randomUUID?.()||String(Date.now())+"-"+Math.random().toString(36).slice(2);
function save(){try{localStorage.setItem(KEY,JSON.stringify(prefs))}catch{}render()}
function seasonal(){const d=new Date(),root=document.documentElement.dataset;return d.getMonth()===11&&d.getDate()===25&&root.background==="live"&&root.liveBackground==="diamond"&&!document.body.classList.contains("browser-private-mode")}
const home=()=>document.body.classList.contains("browser-newtab-mode")&&!document.body.classList.contains("browser-mode")&&!document.body.classList.contains("browser-search-mode");
const wants=()=>seasonal()&&!prefs.muted&&prefs.volume>0&&prefs.behavior!=="off"&&!pageGone;
function canStart(){return wants()&&!document.hidden&&(home()||prefs.behavior==="continue"&&(started||requested))}
function canKeep(){return wants()&&(prefs.behavior==="continue"||home()&&!document.hidden)}
function status(text){if(message.textContent!==text)message.textContent=text}
function isPlaying(){return !!release&&ctx?.state==="running"&&(!!bufferSource||!!audio&&!audio.paused)}
function render(){
 volume.value=String(prefs.volume);output.textContent=prefs.volume+"%";mode.value=prefs.behavior;
 const playing=isPlaying();
 button.textContent=playing?"Mute":"Play music";
 button.setAttribute("aria-label",playing?"Mute Christmas music":"Play or unmute Christmas music");
 button.setAttribute("aria-pressed",String(playing));
 if(gain&&ctx)gain.gain.setTargetAtTime(prefs.muted?0:prefs.volume/100,ctx.currentTime,.02);
 panel.dataset.playing=String(playing);
 if(prefs.behavior==="off"||prefs.muted)status("Music is muted. It stays muted when you return.");
 else if(prefs.volume===0)status("Volume is 0%.");
 else if(playing)status("Playing · Winter Lanterns, original DIAMOND instrumental");
 else if(otherTab)status("Music is active in another DiamondSite tab.");
 else if(prefs.behavior==="home"&&!home())status("Paused while browsing. Returns on the homepage.");
 else if(blocked)status("Tap Play music to start (browser autoplay protection).");
 else if(claiming)status("Preparing music…");
 else status("Original Christmas instrumental · Loop");
}
function createAudio(){
 if(ctx)return true;
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio){blocked=true;render();return false}
 try{
  ctx=new Audio();gain=ctx.createGain();gain.gain.value=prefs.volume/100;
  audio=document.createElement("audio");audio.id="diamondChristmasTrack";audio.loop=true;audio.preload="none";audio.setAttribute("playsinline","");audio.hidden=true;panel.append(audio);
  const source=ctx.createMediaElementSource(audio);source.connect(gain);gain.connect(ctx.destination);
  for(const event of ["play","pause","ended","error"])audio.addEventListener(event,()=>{if(event==="error"){blocked=true;stop()}else if((event==="pause"||event==="ended")&&release&&audio.paused&&!bufferSource){stop()}render()});
  ctx.addEventListener?.("statechange",render);
  return true;
 }catch{blocked=true;ctx=null;gain=null;audio=null;render();return false}
}
function clearLease(){
 if(heartbeat){clearInterval(heartbeat);heartbeat=null}
 try{if(safeRead(LEASE)?.owner===owner)localStorage.removeItem(LEASE)}catch{}
}
function stop(){
 generation++;claiming=false;
 if(bufferSource){const node=bufferSource;bufferSource=null;try{node.stop()}catch{}try{node.disconnect()}catch{}}
 if(audio&&!audio.paused)audio.pause();
 if(release){const fn=release;release=null;fn()}
 clearLease();render();
}
// Some mobile browsers permit an explicitly unlocked AudioContext but
// require media.play() itself to run in the original click handler. Only
// after the visitor has deliberately requested music and the context is
// running, a decoded local buffer can use that already permitted context.
// It remains under the same exclusive-tab lock, gain and stop policies.
async function startBuffer(seq){
 if(!requested||ctx?.state!=="running"||seq!==generation||!canKeep()||!release){blocked=true;stop();return}
 try{
  if(!decodedBuffer){
   const r=await fetch("/assets/diamond-winter-lanterns.wav?v=1",{credentials:"omit",referrerPolicy:"no-referrer",cache:"force-cache"});
   if(!r.ok)throw Error("audio unavailable");const bytes=await r.arrayBuffer();if(bytes.byteLength>3000000)throw Error("audio size");
   decodedBuffer=await ctx.decodeAudioData(bytes);
  }
  if(seq!==generation||!canKeep()||!release||ctx.state!=="running")return;
  const node=ctx.createBufferSource();node.buffer=decodedBuffer;node.loop=true;node.connect(gain);bufferSource=node;
  node.onended=()=>{if(bufferSource===node){bufferSource=null;stop()}};
  node.start();started=true;blocked=false;otherTab=false;render();
 }catch{if(seq===generation){blocked=true;stop()}}
}
function startPlayback(seq){
 if(seq!==generation||!canKeep()||!release||!audio||ctx?.state!=="running"){stop();return}
 if(!audio.hasAttribute("src"))audio.src="/assets/diamond-winter-lanterns.wav?v=1";
 audio.loop=true;audio.volume=1;gain.gain.value=prefs.volume/100;
 const result=audio.play();Promise.resolve(result).then(()=>{
  if(seq!==generation||!canKeep()||!release){audio.pause();return}
  started=true;blocked=false;otherTab=false;render();
 }).catch(error=>{if(seq===generation&&error?.name==="NotAllowedError"&&requested&&ctx?.state==="running")startBuffer(seq);else if(seq===generation){blocked=true;stop()}});
}
function ownStorageLease(seq){
 // Only needed on browsers without Web Locks. Settle competing claims before
 // playing; a storage event stops the former owner if another tab wins.
 try{
  const current=safeRead(LEASE);
  if(current&&current.owner!==owner&&current.until>Date.now()){otherTab=true;claiming=false;render();return}
  localStorage.setItem(LEASE,JSON.stringify({owner,until:Date.now()+180000}));
  setTimeout(()=>{
   if(seq!==generation||!canStart()){clearLease();claiming=false;render();return}
   if(safeRead(LEASE)?.owner!==owner){otherTab=true;claiming=false;render();return}
   release=clearLease;claiming=false;
   heartbeat=setInterval(()=>{try{if(safeRead(LEASE)?.owner!==owner){otherTab=true;stop();return}localStorage.setItem(LEASE,JSON.stringify({owner,until:Date.now()+180000}))}catch{stop()}},20000);
   startPlayback(seq)
  },80)
 }catch{claiming=false;blocked=true;render()}
}
function claim(){
 if(release||claiming||!canStart()||ctx?.state!=="running")return;
 otherTab=false;claiming=true;const seq=++generation;render();
 if(navigator.locks?.request){
  navigator.locks.request(LOCK,{ifAvailable:true},lock=>{
   if(seq!==generation||!canStart()){claiming=false;render();return}
   if(!lock){claiming=false;otherTab=true;render();return}
   return new Promise(resolve=>{release=resolve;claiming=false;startPlayback(seq)});
  }).catch(()=>{if(seq===generation){claiming=false;blocked=true;render()}})
 }else ownStorageLease(seq);
}
function tryStart(gesture=false){
 if(gesture)requested=true;
 if(!canStart()||claiming)return;
 if(!gesture&&!started&&autoAttempted)return;
 if(!gesture&&!started)autoAttempted=true;
 if(release){if(gesture&&ctx?.state!=="running")ctx.resume().then(render).catch(()=>{blocked=true;render()});return}
 if(!createAudio())return;
 if(ctx.state==="running"){blocked=false;claim();return}
 blocked=true;
 // A call made directly during the user's gesture unlocks the audio context.
 // The non-playing context does not play anything while waiting.
 if(gesture){const seq=generation;ctx.resume().then(()=>{if(seq===generation&&ctx.state==="running"&&canStart()){blocked=false;claim()}else render()}).catch(()=>{blocked=true;render()})}
 render();
}
function sync(){
 const active=seasonal(),visibleHome=active&&home();
 // Controls belong beneath the homepage composer, even while the selected
 // playback policy keeps the original audio playing on another view.
 panel.hidden=!visibleHome;
 if(active&&(panel.parentNode!==form.parentNode||panel.previousElementSibling!==form))form.after(panel);
 panel.classList.remove("diamond-christmas-floating");
 if(!canKeep()){stop();otherTab=false}
 else if(active&&!document.hidden&&home()&&!lastVisibleHome){tryStart(false)}
 lastVisibleHome=active&&home()&&!document.hidden;
 render();
}
// Preserve the action the member saw when they began the click. A
// browser can unlock audio at pointer/keyboard activation and emit a late
// play event before click; that must not convert Play into a mute action.
button.addEventListener("pointerdown",()=>{buttonIntent=button.getAttribute("aria-pressed")==="true"?"mute":"play"});
button.addEventListener("pointercancel",()=>{buttonIntent=null});
button.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" ")buttonIntent=button.getAttribute("aria-pressed")==="true"?"mute":"play"});
button.addEventListener("click",()=>{
 const intent=buttonIntent||(button.getAttribute("aria-pressed")==="true"?"mute":"play");buttonIntent=null;
 if(intent==="mute"){prefs.muted=true;save();stop();return}
 prefs.muted=false;if(prefs.behavior==="off")prefs.behavior=prefs.lastBehavior;if(prefs.volume===0)prefs.volume=10;
 save();blocked=false;otherTab=false;tryStart(true);
});
volume.addEventListener("input",()=>{prefs.volume=Number(volume.value);save();if(prefs.volume===0)stop();else if(!prefs.muted&&prefs.behavior!=="off")tryStart(true)});
mode.addEventListener("change",()=>{
 prefs.behavior=mode.value;
 if(prefs.behavior==="off"){prefs.muted=true;save();stop();return}
 prefs.lastBehavior=prefs.behavior;
 save();sync();if(!prefs.muted)tryStart(true);
});
window.addEventListener("storage",event=>{
 if(event.key===KEY){prefs=read();sync();if(!canKeep())stop();return}
 if(event.key===LEASE&&!navigator.locks?.request&&release&&safeRead(LEASE)?.owner!==owner){otherTab=true;stop()}
});
document.addEventListener("visibilitychange",()=>{sync();if(!document.hidden&&home()&&started&&!prefs.muted)tryStart(false)});
window.addEventListener("pagehide",()=>{pageGone=true;stop()});
window.addEventListener("pageshow",()=>{pageGone=false;sync();if(home()&&!document.hidden&&!prefs.muted)tryStart(false)});
new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:["data-background","data-live-background","data-diamond-scene"]});
new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:["class"]});
setInterval(sync,60000);
// Browsers that explicitly allow autoplay may start on a visible homepage.
// Otherwise the first intentional Play/Unmute action starts the looping track.
if(document.visibilityState==="visible")tryStart(false);
sync();
})();
