/* DiamondSite homepage cinema: local, finite original clips and verified silent public-domain films.
   More titles can be added to these lists only after checking rights, the actual stream
   has no protected soundtrack, and the source is authorized and available. */
(function () {
  'use strict';
  const drama = [
    { id:'glass-house-01', title:'The invitation', duration:'0:28', srcs:['/assets/home-cinema/glass-house-01.mp4'] },
    { id:'glass-house-02', title:'The missing key', duration:'0:28', srcs:['/assets/home-cinema/glass-house-02.mp4'] },
    { id:'glass-house-03', title:'The secret guest', duration:'0:28', srcs:['/assets/home-cinema/glass-house-03.mp4'] },
    { id:'glass-house-04', title:'The rooftop promise', duration:'0:28', srcs:['/assets/home-cinema/glass-house-04.mp4'] }
  ];
  // Each Wikimedia original and the selected 480p derivative has a video-only VP9
  // stream and a feature-length duration. No modern silent-film soundtrack is included.
  function film(id,title,year,runtime,path){
    const name=path.slice(path.lastIndexOf('/')+1);
    return {id,title,year,runtime,
      srcs:[
        'https://upload.wikimedia.org/wikipedia/commons/transcoded/'+path+'/'+name+'.480p.vp9.webm',
        'https://upload.wikimedia.org/wikipedia/commons/'+path
      ],
      source:'https://commons.wikimedia.org/wiki/File:'+name
    };
  }
  const films = [
    film('lady-of-the-pavements','Lady of the Pavements',1929,'1h 25m','7/74/Lady_of_the_Pavements_%281929%29.webm'),
    film('mark-of-zorro','The Mark of Zorro',1920,'1h 41m','7/78/The_Mark_of_Zorro_1920.webm'),
    film('city-girl','City Girl',1930,'1h 28m','5/53/City_Girl_%281930%29.webm')
  ];
  const dayNumber=now=>Math.floor(now/86400000);
  function dramaLivePosition(items,epoch,now=Date.now()){
    let sec=Math.max(0,(now-epoch)/1000);for(let i=0;i<items.length;i++){const d=Number(items[i].duration.split(':')[0])*60+Number(items[i].duration.split(':')[1]);if(sec<d)return {index:i,time:sec,ended:false};sec-=d}return {index:Math.max(0,items.length-1),time:0,ended:true};
  }
  function nextIndex(index,count,direction,wrap){
    if(!Number.isInteger(index)||!Number.isInteger(count)||count<1||![-1,1].includes(direction))return null;
    const next=index+direction;
    if(next<0||next>=count)return wrap&&count>1?(next+count)%count:null;
    return next;
  }
  function restore(items,raw,defaultIndex){
    let parsed=null;
    try{parsed=JSON.parse(raw||'null')}catch{}
    const i=items.findIndex(item=>item.id===parsed?.id);
    if(i<0)return {index:defaultIndex,time:0,complete:false};
    return {index:i,time:Number.isFinite(parsed.time)?Math.max(0,parsed.time):0,complete:parsed.complete===true};
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={drama,films,nextIndex,restore,dayNumber,dramaLivePosition};return}
  function mount(config) {
    const root=document.getElementById(config.root), video=document.getElementById(config.video);
    if(!root||!video)return;
    const title=document.getElementById(config.title), meta=document.getElementById(config.meta);
    const status=root.querySelector('[data-cinema-status]'), previous=root.querySelector('[data-cinema-prev]'), next=root.querySelector('[data-cinema-next]');
    const picker=root.querySelector('[data-cinema-select]'), retry=root.querySelector('[data-cinema-retry]'), replay=root.querySelector('[data-cinema-replay]');
    const source=root.querySelector('[data-cinema-source]');
    const items=config.items, wrap=config.wrap;
    const read=()=>{try{return localStorage.getItem(config.key)}catch{return null}};
    const initial=restore(items,read(),config.defaultIndex);
    let index=initial.index,resumeTime=initial.time,complete=!wrap&&initial.complete;
    const liveButton=root.querySelector('[data-cinema-live]'),liveBadge=root.querySelector('[data-cinema-live-status]');let liveMode=Boolean(liveButton),epoch=0;
    if(liveMode){try{epoch=Number(localStorage.getItem(config.key+'-live-epoch'))}catch{}if(!epoch||epoch>Date.now()){epoch=Date.now();try{localStorage.setItem(config.key+'-live-epoch',String(epoch))}catch{}}const slot=dramaLivePosition(items,epoch);index=slot.index;resumeTime=slot.time;complete=slot.ended;}
    function showLive(){if(liveBadge)liveBadge.textContent=liveMode?(complete?'Schedule ended':'Virtual live · advances on this browser'):'On demand';if(liveButton)liveButton.textContent=liveMode?'Live schedule':'Return to live'}
    function manual(){if(liveMode){liveMode=false;showLive()}}
    let visible=false,loaded=false,loading=false,wantPlay=!complete,attempt=0,revision=0,lastSaved=0;
    const canShow=()=>visible&&!document.hidden&&!document.body?.classList?.contains?.('cinema-viewer-open')&&root.getClientRects().length>0;
    const setStatus=message=>{status.textContent=message};
    const persist=(time=video.currentTime)=>{
      if(!Number.isFinite(time))time=resumeTime;
      if(!loaded||loading)time=resumeTime;
      try{localStorage.setItem(config.key,JSON.stringify({id:items[index].id,time:Math.max(0,time),complete}))}catch{}
    };
    const updateUI=()=>{
      const item=items[index]; title.textContent=config.formatTitle(item);
      meta.textContent=config.formatMeta(item,index);
      video.setAttribute('aria-label',config.formatTitle(item));
      picker.value=item.id;
      previous.disabled=nextIndex(index,items.length,-1,wrap)===null;
      next.disabled=nextIndex(index,items.length,1,wrap)===null;
      replay.hidden=!complete;
      if(source)source.href=item.source;
      if(complete)setStatus(liveMode?'Live episodes finished. No more authorized episodes; revisit an earlier episode on demand.':'You’re caught up. Replay or select an earlier episode whenever you like.');
      else setStatus(config.idleStatus);
    };
    function tryPlay(force=false){
      if(!loaded||complete||!wantPlay||(!force&&!canShow()))return;
      const active=revision;
      const p=video.play();
      if(p&&typeof p.catch==='function')p.catch(()=>{
        if(active===revision&&!complete&&canShow())setStatus('Tap the video’s Play button to continue.');
      });
    }
    function assign(){
      const item=items[index]; loaded=true;loading=true;retry.hidden=true;revision++;
      video.muted=true;video.defaultMuted=true;video.loop=false;
      video.preload='metadata';video.src=item.srcs[attempt];video.load();
      if(!complete)setStatus('Loading '+(wrap?'full movie':'episode')+'…');
    }
    function alignLive(force=false){if(!liveMode)return;const slot=dramaLivePosition(items,epoch);if(slot.ended){complete=true;wantPlay=false;if(!video.paused)video.pause();showLive();updateUI();return}if(force||slot.index!==index||(!loading&&Math.abs((loaded?video.currentTime:resumeTime)-slot.time)>5)){select(slot.index,false,slot.time)}}
    function sync(){
      if(canShow()&&liveMode)alignLive();
      if(!canShow()){if(loaded){if(!video.paused)video.pause();persist()}return}
      if(!loaded)assign();
      else if(!loading)tryPlay();
    }
    function select(target,gesture=false,start=0){
      if(target===null||target<0||target>=items.length)return;
      if(gesture)manual();loading=true;revision++;if(!video.paused)video.pause();
      index=target;resumeTime=start;complete=false;wantPlay=true;attempt=0;
      loaded=false;video.removeAttribute('src');video.load();loading=false;
      updateUI();persist(start);
      if(canShow()||gesture){assign();if(gesture)tryPlay(true)}
    }
    function step(direction,gesture=false){
      const target=nextIndex(index,items.length,direction,wrap);
      if(target!==null)select(target,gesture);
    }
    items.forEach((item,i)=>{
      const opt=document.createElement('option');opt.value=item.id;
      opt.textContent=wrap?item.title+' ('+item.year+')':'Episode '+(i+1)+' · '+item.title;
      picker.appendChild(opt);
    });
    showLive();if(liveButton){liveButton.addEventListener('click',()=>{liveMode=true;showLive();alignLive(true);sync()});if(typeof setInterval==='function')setInterval(()=>{if(canShow())alignLive()},5000)}
    previous.addEventListener('click',()=>step(-1,true));
    next.addEventListener('click',()=>step(1,true));
    picker.addEventListener('change',()=>select(items.findIndex(x=>x.id===picker.value),true));
    replay.addEventListener('click',()=>select(0,true));
    retry.addEventListener('click',()=>{attempt=0;wantPlay=!complete;assign();tryPlay(true)});
    video.addEventListener('loadedmetadata',()=>{
      if(!loaded)return;
      loading=false;
      if(Number.isFinite(video.duration)&&video.duration>0){
        const desired=complete?Math.max(0,video.duration-.1):Math.min(resumeTime,Math.max(0,video.duration-.3));
        if(desired>.15){try{video.currentTime=desired}catch{}}
      }
      retry.hidden=true;
      if(!complete)setStatus(config.readyStatus);
      tryPlay();
    });
    video.addEventListener('playing',()=>{
      if(!canShow()){video.pause();return}
      loading=false;wantPlay=true;retry.hidden=true;
      if(!complete)setStatus(config.playingStatus);
    });
    video.addEventListener('pause',()=>{
      // A visibility pause should resume when the card returns; a manual pause should not.
      if(canShow()&&loaded&&!loading&&!video.ended&&!complete){manual();wantPlay=false;setStatus('Paused. Your progress is saved on this device.')}
      persist();
    });
    video.addEventListener('timeupdate',()=>{
      if(Date.now()-lastSaved>=3000){lastSaved=Date.now();persist()}
    });
    video.addEventListener('seeked',()=>persist());
    video.addEventListener('ended',()=>{
      if(loading||!loaded)return;
      if(liveMode){alignLive(true);return}
      const target=nextIndex(index,items.length,1,wrap);
      if(target!==null){select(target);return}
      complete=true;wantPlay=false;persist(video.currentTime);updateUI();
    });
    video.addEventListener('error',()=>{
      if(!loaded)return;
      const candidates=items[index].srcs;
      if(attempt+1<candidates.length){resumeTime=Number.isFinite(video.currentTime)&&video.currentTime>0?video.currentTime:resumeTime;attempt++;assign();return}
      loading=false;retry.hidden=false;setStatus(config.errorStatus||'This video could not load. Retry or select another title.');
    });
    document.addEventListener('visibilitychange',sync);
    document.addEventListener('cinema:viewerchange',sync);
    window.addEventListener('pagehide',()=>persist());
    if('IntersectionObserver' in window){
      new IntersectionObserver(([entry])=>{visible=entry.isIntersecting&&entry.intersectionRatio>=.25;sync()},{threshold:[0,.25]}).observe(video);
    }else{
      const onView=()=>{const r=video.getBoundingClientRect();visible=r.bottom>0&&r.top<innerHeight&&r.width>0;sync()};
      window.addEventListener('scroll',onView,{passive:true});window.addEventListener('resize',onView);onView();
    }
    updateUI();
    // Coming from a previous episode restores local watch position; no media gets
    // loaded or plays until its card scrolls into view.
  }
  mount({root:'dramaSpotlight',video:'episode',title:'dramaTitle',meta:'dramaMeta',
    key:'diamondsite-cinema-drama-v1',items:drama,defaultIndex:0,wrap:false,
    formatTitle:item=>'The Glass House · '+item.title,
    formatMeta:(item,i)=>'DIAMOND Originals · Episode '+(i+1)+' of '+drama.length+' · '+item.duration+' · Silent animation',
    idleStatus:'Episodes play in story order. Live mode follows the device’s elapsed schedule.',
    readyStatus:'Next episode starts when this one ends.',
    playingStatus:'Now playing · Next episode follows automatically.'});
  if(!document.getElementById('movieSpotlight')?.hasAttribute?.('data-cinema-feed'))mount({root:'movieSpotlight',video:'moviePlayer',title:'movieTitle',meta:'movieMeta',
    key:'diamondsite-cinema-film-v1',items:films,defaultIndex:dayNumber(Date.now())%films.length,wrap:true,
    formatTitle:item=>item.title,
    formatMeta:item=>item.year+' · '+item.runtime+' · Full live-action silent movie · Public domain (US)',
    idleStatus:'A rotating selection of complete classic films, with local watch progress.',
    readyStatus:'Full film · Next film follows when this one ends.',
    errorStatus:'The movie couldn’t load or this browser cannot play its WebM format. Retry, choose another film, or open the full film at Wikimedia.',
    playingStatus:'Now playing · Full-length film.'});
})();
