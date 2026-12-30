/* Shared YouTube embed player for DiamondSite AI-drama cards.
   Jeffrey's chosen default: every card starts MUTED autoplay on open;
   a member uses YouTube's own controls in the card to pause or unmute
   that one card (unmuting mutes the others). No DiamondSite overlay
   buttons are drawn over the video. No sound preference is
   persisted, so every visit starts muted.
   Autoplay reliability: the previous build only set iframe src and sent
   bare playVideo messages, which YouTube ignores without the IFrame API
   "listening" handshake, and six lazy players started in the same instant.
   This module assigns each player an id, sends the listening handshake on
   load, retries mute+playVideo until the player itself reports
   playerState=1 (playing), and staggers starts through one global queue.
   The youtube-nocookie host is kept: two cards did autoplay on it in live
   verification, so the host was not the blocker — the missing handshake,
   loading=lazy and simultaneous starts were. */
(function(){
'use strict';
const EMBED_ORIGIN='https://www.youtube-nocookie.com';
const YOUTUBE_ORIGINS=new Set([EMBED_ORIGIN,'https://www.youtube.com','https://youtube.com']);
const DEFAULT_MUTED=true; /* flip here if the sound default ever changes */
function embedUrl(id,opts){
 const o=typeof opts==='boolean'?{autoplay:opts}:(opts||{});
 const autoplay=o.autoplay!==false,muted=o.muted!==false;
 const u=new URL(EMBED_ORIGIN+'/embed/'+encodeURIComponent(id));
 u.searchParams.set('playsinline','1');u.searchParams.set('controls','1');
 u.searchParams.set('rel','0');u.searchParams.set('enablejsapi','1');u.searchParams.set('fs','1');
 if(autoplay)u.searchParams.set('autoplay','1');
 if(Number.isFinite(o.start)&&o.start>1)u.searchParams.set('start',String(Math.floor(o.start)));
 if(muted)u.searchParams.set('mute','1');
 if(o.origin){u.searchParams.set('origin',o.origin);u.searchParams.set('widget_referrer',o.origin+'/')}
 return u.href;
}
function shuffle(list,rand=Math.random){
 const out=[...list];
 for(let i=out.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[out[i],out[j]]=[out[j],out[i]]}
 return out;
}
/* Pick the next unseen title. `played` is the persisted history for the
   shelf, `showing` the ids currently in cards. Nothing repeats until the
   whole catalog has played; then a fresh cycle starts that still avoids
   everything currently showing (including the just-finished title, which
   the caller keeps in `showing` until it is replaced). Returns
   {id,played} with the pick reserved in played, or null if the catalog
   has nothing else to show. */
function chooseNextId(catalogIds,playedIds,showingIds,rand=Math.random){
 const catalog=[...new Set(catalogIds||[])];if(!catalog.length)return null;
 const showing=new Set(showingIds||[]);
 let played=[...new Set(playedIds||[])].filter(id=>catalog.includes(id));
 let pool=catalog.filter(id=>!played.includes(id)&&!showing.has(id));
 if(!pool.length){
  pool=catalog.filter(id=>!showing.has(id));
  if(!pool.length)return null;
  played=catalog.filter(id=>showing.has(id));
 }
 const id=pool[Math.floor(rand()*pool.length)]||pool[0];
 return {id,played:[...played,id]};
}
/* Initial shelf for a visit: unseen titles first, so reloads do not show
   the same set over and over. */
function initialSelection(catalogIds,playedIds,count=3,rand=Math.random){
 const ids=[];let played=[...(playedIds||[])];
 while(ids.length<count){
  const next=chooseNextId(catalogIds,played,ids,rand);
  if(!next)break;
  ids.push(next.id);played=next.played;
 }
 return {ids,played};
}
function loadPlayed(key){
 try{const raw=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(raw)?raw.filter(id=>typeof id==='string'):[]}catch{return []}
}
function savePlayed(key,played){
 try{localStorage.setItem(key,JSON.stringify([...new Set(played)].slice(-200)))}catch{}
}
/* Continuous timeline: a card is one timeline whether DiamondSite is
   open or closed. Persisted per slot {videoId,positionSec,durationSec,
   savedAt,playing}; on reopen a playing card lands at
   position + elapsed real time, advancing through unseen titles
   (subtracting durations) if it finished while away. A member-paused
   card reopens paused at the same position. Unknown queued durations
   stop catch-up at that video; the player then corrects on load
   (seek past end ends it and the next unseen title loads). */
function advanceTimeline(slot,now,catalog,playedIds,showingIds,rand=Math.random){
 const durations=new Map((catalog||[]).map(x=>[x.id,Number(x.duration)||0]));
 let played=[...(playedIds||[])],videoId=slot?.videoId,positionSec=Math.max(0,Number(slot?.positionSec)||0);
 let durationSec=Number(slot?.durationSec)||durations.get(videoId)||0;
 const consumed=[];
 if(!videoId)return null;
 if(slot.playing&&Number.isFinite(slot.savedAt))positionSec+=Math.max(0,(now-slot.savedAt)/1000);
 let guard=0;
 while(durationSec>0&&positionSec>=durationSec&&guard++<500){
  positionSec-=durationSec;consumed.push(videoId);
  const next=chooseNextId([...durations.keys()],played,showingIds,rand);
  if(!next){positionSec=Math.max(0,durationSec-1);break}
  played=next.played;videoId=next.id;durationSec=durations.get(videoId)||0;
 }
 return {videoId,positionSec,durationSec,played,consumed};
}
function timelineKey(base){
 try{
  const account=window.DiamondSiteScopedAccount?.account?.();
  const name=account?String(account.displayName||account.name||account.username||account.diamondId||account.email||'').replace(/@diamond\.com$/i,''):'';
  return name?base+':'+name:base;
 }catch{return base}
}
function loadTimeline(base){
 try{
  const raw=localStorage.getItem(timelineKey(base))||localStorage.getItem(base);
  const v=JSON.parse(raw||'null');
  return v&&Array.isArray(v.slots)?v:null;
 }catch{return null}
}
function saveTimeline(base,value){
 try{localStorage.setItem(timelineKey(base),JSON.stringify(value))}catch{}
}
function parsePlayerMessage(data){
 try{return typeof data==='string'?JSON.parse(data):data}catch{return null}
}
/* One global start queue across both shelves: players begin one at a
   time, most-visible first (callers queue in that order), instead of six
   embeds competing in the same instant. */
const startQueue=[];let queueTimer=null;
function queueStart(player){
 if(player.destroyed||player.queued)return;
 player.queued=true;startQueue.push(player);
 if(queueTimer===null)processQueue();
}
function processQueue(){
 const player=startQueue.shift();
 if(!player){queueTimer=null;return}
 player.queued=false;
 if(!player.destroyed&&player.shouldPlay())player.start();
 queueTimer=setTimeout(processQueue,250);
}
const registry=new Set();
function createPlayer(frame,opts={}){
 const player={
  frame,destroyed:false,queued:false,ready:false,started:false,
  playing:false,muted:DEFAULT_MUTED,desiredMuted:DEFAULT_MUTED,
  memberPaused:false,hasPlayed:false,expectPauseUntil:0,currentTime:0,duration:0,
  playerState:-1,retryTimer:null,retries:0,endedFor:null,
  shouldPlay:opts.shouldPlay||(()=>true),
 };
 const emit=()=>{try{opts.onState?.({playing:player.playing,muted:player.muted,playerState:player.playerState,started:player.started,memberPaused:player.memberPaused,currentTime:player.currentTime,duration:player.duration})}catch{}};
 const command=(func,args=[])=>{
  try{frame.contentWindow?.postMessage(JSON.stringify({event:'command',func,args}),EMBED_ORIGIN)}catch{}
 };
 const handshake=()=>{
  try{frame.contentWindow?.postMessage(JSON.stringify({event:'listening',id:frame.id,channel:'widget'}),EMBED_ORIGIN)}catch{}
 };
 player.handshake=handshake;player.command=command;
 function stopRetries(){if(player.retryTimer!==null){clearInterval(player.retryTimer);player.retryTimer=null}}
 /* Retry handshake + mute/unMute + playVideo until the player confirms
    it is playing. This is what makes muted autoplay actually start on
    iOS instead of sitting on YouTube's red Play button. */
 player.ensurePlaying=()=>{
  if(player.destroyed||player.playing)return;
  stopRetries();player.retries=0;
  const attempt=()=>{
   if(player.destroyed||player.playing||player.memberPaused||!player.shouldPlay()){stopRetries();return}
   handshake();
   command(player.desiredMuted?'mute':'unMute');
   if(!player.desiredMuted)command('setVolume',[100]);
   command('playVideo');
   /* Mobile stall fix: if muted autoplay never started (red Play
      button), reload the embed src fresh — a brand-new muted-autoplay
      load starts where postMessage playVideo was ignored. Twice max. */
   if(player.retries===18||player.retries===38){
    if(!player.hasPlayed&&frame.dataset.src){frame.removeAttribute('src');requestAnimationFrame(()=>{if(!player.destroyed&&!player.playing&&!player.memberPaused)frame.src=frame.dataset.src})}
   }
   if(++player.retries>=60)stopRetries();
  };
  attempt();
  player.retryTimer=setInterval(attempt,650);
 };
 player.start=()=>{
  if(player.destroyed)return;
  player.started=true;
  if(!frame.getAttribute('src'))frame.src=frame.dataset.src;
  handshake();player.ensurePlaying();emit();
 };
 /* DiamondSite-initiated pause (off-screen/hidden/spotlight): mark it so
    the resulting playerState=2 is not mistaken for a member pause. */
 player.pause=()=>{stopRetries();player.expectPauseUntil=Date.now()+3000;if(frame.getAttribute('src')){handshake();command('pauseVideo')}};
 player.setMuted=(muted,{play=true}={})=>{
  player.desiredMuted=muted;
  if(!muted)for(const other of registry)if(other!==player&&!other.desiredMuted)other.setMuted(true,{play:false});
  handshake();command(muted?'mute':'unMute');
  if(!muted)command('setVolume',[100]);
  if(play){player.started=true;if(!frame.getAttribute('src'))frame.src=frame.dataset.src;command('playVideo');player.ensurePlaying()}
  emit();
 };
 player.toggleSound=()=>player.setMuted(!player.desiredMuted);
 player.loadVideo=(id,startSec=0)=>{
  player.endedFor=null;player.playing=false;player.playerState=-1;player.memberPaused=false;player.hasPlayed=false;player.expectPauseUntil=0;player.currentTime=startSec||0;
  frame.dataset.src=embedUrl(id,{autoplay:true,muted:player.desiredMuted,start:startSec,origin:window.location.origin});
  if(player.ready&&frame.getAttribute('src')){
   handshake();command(player.desiredMuted?'mute':'unMute');
   command('loadVideoById',[{videoId:id,startSeconds:Math.floor(startSec||0)}]);
  }else frame.src=frame.dataset.src;
  player.started=true;player.ensurePlaying();emit();
 };
 const onLoad=()=>{handshake();if(player.shouldPlay()&&player.started)player.ensurePlaying()};
 frame.addEventListener('load',onLoad);
 const onMessage=event=>{
  if(player.destroyed||event.source!==frame.contentWindow||!YOUTUBE_ORIGINS.has(event.origin))return;
  const data=parsePlayerMessage(event.data);if(!data)return;
  if(data.event==='onReady'){player.ready=true;handshake();if(player.started&&player.shouldPlay())player.ensurePlaying()}
  const info=data.info||{};
  if(Number.isFinite(info.currentTime))player.currentTime=info.currentTime;
  if(Number.isFinite(info.duration)&&info.duration>0)player.duration=info.duration;
  const state=data.event==='onStateChange'?data.info:(typeof info.playerState==='number'?info.playerState:null);
  if(typeof info.muted==='boolean'&&info.muted!==player.muted){
   player.muted=info.muted;
   /* Member used YouTube's own controls: sync our state, and if they
      unmuted this card, mute every other card. */
   if(player.muted!==player.desiredMuted){
    player.desiredMuted=player.muted;
    if(!player.muted)for(const other of registry)if(other!==player&&!other.desiredMuted)other.setMuted(true,{play:false});
   }
  }
  if(typeof state==='number'&&state!==player.playerState){
   player.playerState=state;player.playing=state===1;
   if(player.playing){stopRetries();player.endedFor=null;player.hasPlayed=true;player.memberPaused=false;player.expectPauseUntil=0}
   /* Member paused with YouTube's own controls: never auto-restart this
      card (observer/visibility resume checks memberPaused). Pauses we
      initiated ourselves, and a paused report before first playback
      (autoplay still starting), do not count. */
   if(state===2&&player.hasPlayed&&Date.now()>player.expectPauseUntil){player.memberPaused=true;stopRetries()}
   emit();
   if(state===0&&player.endedFor!==frame.dataset.videoId){
    player.endedFor=frame.dataset.videoId;
    try{opts.onEnded?.()}catch{}
   }
  }else if(typeof info.muted==='boolean')emit();
 };
 if(typeof window!=='undefined')window.addEventListener('message',onMessage);
 player.destroy=()=>{
  player.destroyed=true;stopRetries();registry.delete(player);
  frame.removeEventListener('load',onLoad);
  if(typeof window!=='undefined')window.removeEventListener('message',onMessage);
 };
 registry.add(player);
 return player;
}
const api={EMBED_ORIGIN,YOUTUBE_ORIGINS,DEFAULT_MUTED,embedUrl,shuffle,chooseNextId,initialSelection,loadPlayed,savePlayed,advanceTimeline,loadTimeline,saveTimeline,parsePlayerMessage,queueStart,createPlayer};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof window!=='undefined')window.DiamondDramaPlayer=api;
})();
