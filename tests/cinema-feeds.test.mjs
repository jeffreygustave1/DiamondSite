import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const api=require('../assets/cinema-feeds-live-v2.js');
const raw=JSON.parse(readFileSync(new URL('../assets/cinema-catalog.json',import.meta.url),'utf8'));
const js=readFileSync(new URL('../assets/cinema-feeds-live-v2.js',import.meta.url),'utf8');
const {validCatalog,nextUnfinished,previousOrNext,partForTime,readState,swipeDirection,total,clock}=api;
test('catalog data is extensible without a title count limit, and rejects unverified URLs',()=>{
 const real=validCatalog(raw,'real'),ai=validCatalog(raw,'ai');
 assert.ok(real.length>=11);assert.ok(ai.length>=2);assert.equal(total(ai.find(x=>x.id==='last-light')),2520);assert.equal(total(ai.find(x=>x.id==='midnight-ledger')),1260);
 const huge={schemaVersion:1,real:Array.from({length:600},(_,i)=>({...real[0],id:'movie-'+i}))};
 assert.equal(validCatalog(huge,'real').length,600);
 huge.real.push({...real[0],id:'unverified',parts:[{title:'Unknown',duration:30,srcs:['https://example.com/movie.mp4']}]});
 assert.equal(validCatalog(huge,'real').length,600);
 const duplicated={schemaVersion:1,ai:[ai[0],ai[0]]};
 assert.equal(validCatalog(duplicated,'ai').length,1);
});
test('full-length original features are real, distinct, video-only MP4 chapters',()=>{
 const ai=validCatalog(raw,'ai'),digests=new Set;
 assert.ok(ai.some(x=>total(x)>=2400));
 for(const film of ai)for(const part of film.parts){
  const bytes=readFileSync(new URL('..'+part.srcs[0],import.meta.url));
  let duration=0;const types=[];
  function walk(start,end){
   for(let pos=start;pos+8<=end;){
    const size=bytes.readUInt32BE(pos),kind=bytes.toString('ascii',pos+4,pos+8);
    assert.ok(size>=8&&pos+size<=end);
    if(['moov','trak','mdia'].includes(kind))walk(pos+8,pos+size);
    if(kind==='hdlr')types.push(bytes.toString('ascii',pos+16,pos+20));
    if(kind==='mvhd'){
     const v=bytes[pos+8],ts=bytes.readUInt32BE(pos+(v?28:20));
     duration=v?Number(bytes.readBigUInt64BE(pos+32))/ts:bytes.readUInt32BE(pos+24)/ts;
    }
    pos+=size;
   }
  }
  walk(0,bytes.length);assert.equal(duration,part.duration);assert.deepEqual(types,['vide']);
  const sha=createHash('sha256').update(bytes).digest('hex');assert.ok(!digests.has(sha));digests.add(sha);
 }
});
test('next unseen film is selected, no immediate repeats, deliberate navigation can revisit',()=>{
 const real=validCatalog(raw,'real'),first=real[0].id,second=real[1].id;
 const finished=new Set([first]);assert.equal(nextUnfinished(real,first,finished),second);
 for(const t of real)finished.add(t.id);assert.equal(nextUnfinished(real,first,finished),null);
 assert.equal(previousOrNext(real,second,-1),first);
 assert.equal(previousOrNext(real,first,-1),real.at(-1).id);
});
test('whole-film timeline finds exact chapter and swipe direction is intentional',()=>{
 const film=validCatalog(raw,'ai')[0];
 assert.deepEqual(partForTime(film,220),{index:2,local:10,base:210});
 assert.equal(clock(total(film)),'42:00');
 assert.equal(swipeDirection(8,-110),1);assert.equal(swipeDirection(4,110),-1);
 assert.equal(swipeDirection(120,100),0);assert.equal(swipeDirection(2,18),0);
 assert.equal(readState('corrupt').active,null);
 const saved=readState('{"active":"last-light","progress":{"last-light":220},"completed":["other"]}');
 assert.equal(saved.progress['last-light'],220);assert.ok(saved.completed.has('other'));
});
function fakeRuntime(config,saved={},blobMode=false,live=false,now=Date.now()){
 const MockDate=class extends Date{static now(){return now}};
 const observers=new Map,store=new Map(Object.entries(saved)),docEvents=new Map;
 class Fake{
  constructor(){this.hidden=false;this.disabled=false;this.children=[];this.events=new Map;this.value='';this.textContent='';this.open=false;this.attributes={};this.classList={add:()=>{},remove:()=>{}};}
  addEventListener(n,fn){const list=this.events.get(n)||[];list.push(fn);this.events.set(n,list)}
  fire(n,event={}){for(const fn of this.events.get(n)||[])fn({...event,target:event.target||this})}
  appendChild(x){this.children.push(x);x.parent=this}
  replaceChildren(...x){this.children=x}
  setAttribute(n,v){this.attributes[n]=v}
  getClientRects(){return [1]}
  getBoundingClientRect(){return {top:0,bottom:600,width:350}}
  focus(){}
  querySelectorAll(){return []}
  closest(){return null}
 }
 class Video extends Fake{
  constructor(){super();this.src='';this.currentTime=0;this.duration=105;this.paused=true;this.ended=false;this.playCount=0;}
  pause(){this.paused=true;this.fire('pause')}
  play(){this.paused=false;this.playCount++;return Promise.resolve()}
  load(){this.currentTime=0;this.paused=true;this.ended=false}
  removeAttribute(k){delete this[k]}
 }
 const nodes={};
 function root(id,keys){
  const controls=Object.fromEntries(keys.map(k=>[k,new Fake]));
  nodes[id]=Object.assign(new Fake,{controls,querySelector:s=>controls[s]||null});
  return controls;
 }
 const base=['[data-cinema-video-home]','[data-feed-title]','[data-feed-meta]','[data-feed-summary]','[data-cinema-status]','[data-cinema-prev]','[data-cinema-next]','[data-cinema-retry]','[data-cinema-replay]','[data-cinema-open]','[data-cinema-source]','[data-cinema-browse]','[data-cinema-list]','[data-cinema-progress]','[data-cinema-time]'];
 if(live)base.push('[data-cinema-live]','[data-cinema-live-status]');
 root('movieSpotlight',base);root('aiMovieSpotlight',base);nodes.moviePlayer=new Video;nodes.aiMoviePlayer=new Video;
 const v=root('cinemaViewer',['[data-cinema-stage]','[data-viewer-title]','[data-viewer-meta]','[data-viewer-status]','[data-viewer-progress]','[data-viewer-time]','[data-viewer-prev]','[data-viewer-next]','[data-viewer-close]']);nodes.cinemaViewer.hidden=true;
 const document={hidden:false,body:new Fake,getElementById:id=>nodes[id],createElement:()=>new Fake,createDocumentFragment:()=>new Fake,addEventListener:(n,f)=>docEvents.set(n,f)};
 class Observer{constructor(fn){this.fn=fn}observe(x){observers.set(x,this.fn)}}
 const window={IntersectionObserver:Observer,addEventListener:()=>{}};
 vm.runInNewContext(js,{window,document,IntersectionObserver:Observer,URL,Date:MockDate,
  Blob:blobMode?Blob:undefined,AbortController:blobMode?AbortController:undefined,
  fetch:async url=>String(url).includes('cinema-catalog.json')?({ok:true,json:async()=>config}):({ok:true,headers:{get:()=>'32'},blob:async()=>new Blob(['silent video fixture'],{type:'video/mp4'})}),
  localStorage:{getItem:k=>store.get(k)||null,setItem:(k,s)=>store.set(k,s)}});
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 const view=(id,vis)=>observers.get(nodes[id])([{isIntersecting:vis,intersectionRatio:vis?1:0}]);
 return {nodes,store,view,settle,viewer:v};
}
test('controller advances all feature chapters before choosing another title, then stops honestly',async()=>{
 const feature=validCatalog(raw,'ai')[0],second={...feature,id:'test-second',title:'Test second film',parts:[{title:'Entire short film',duration:105,srcs:['/assets/ai-cinema/test/short.mp4']}]};
 const mock=fakeRuntime({...raw,ai:[feature,second]});await mock.settle();
 const video=mock.nodes.aiMoviePlayer,controls=mock.nodes.aiMovieSpotlight.controls;
 mock.view('aiMoviePlayer',true);video.fire('loadedmetadata');
 for(let n=1;n<feature.parts.length;n++){
  video.currentTime=105;video.ended=true;video.fire('ended');
  assert.equal(video.src,feature.parts[n].srcs[0]);assert.equal(controls['[data-feed-title]'].textContent,feature.title);
  video.fire('loadedmetadata');
 }
 video.currentTime=105;video.ended=true;video.fire('ended');
 assert.equal(video.src,second.parts[0].srcs[0]);assert.equal(controls['[data-feed-title]'].textContent,second.title);
 video.fire('loadedmetadata');video.currentTime=105;video.ended=true;video.fire('ended');await mock.settle();
 assert.match(controls['[data-cinema-status]'].textContent,/caught up/i);assert.equal(controls['[data-cinema-replay]'].hidden,false);
 controls['[data-cinema-replay]'].fire('click');assert.equal(video.src,feature.parts[0].srcs[0]);
});
test('full-size viewer keeps the same player, vertical swipe changes real film, and preserves position',async()=>{
 const real=validCatalog(raw,'real'),saved={'diamondsite-cinema-real-v2':JSON.stringify({active:real[0].id,progress:{[real[0].id]:90},completed:[]})};
 const mock=fakeRuntime(raw,saved);await mock.settle();
 const video=mock.nodes.moviePlayer,controls=mock.nodes.movieSpotlight.controls,stage=mock.viewer['[data-cinema-stage]'];
 video.duration=real[0].parts[0].duration;mock.view('moviePlayer',true);video.fire('loadedmetadata');
 assert.equal(video.currentTime,90);
 controls['[data-cinema-open]'].fire('click');assert.equal(mock.nodes.cinemaViewer.hidden,false);assert.equal(video.parent,stage);
 stage.fire('touchstart',{touches:[{clientX:100,clientY:300}]});
 stage.fire('touchend',{changedTouches:[{clientX:102,clientY:180}],cancelable:true,preventDefault:()=>{}});
 assert.equal(controls['[data-feed-title]'].textContent,real[1].title);
 video.duration=real[1].parts[0].duration;video.fire('loadedmetadata');
 stage.fire('touchstart',{touches:[{clientX:100,clientY:180}]});
 stage.fire('touchend',{changedTouches:[{clientX:100,clientY:300}],cancelable:true,preventDefault:()=>{}});
 assert.equal(controls['[data-feed-title]'].textContent,real[0].title);
 video.duration=real[0].parts[0].duration;video.fire('loadedmetadata');assert.equal(video.currentTime,90);
 mock.viewer['[data-viewer-close]'].fire('click');assert.equal(mock.nodes.cinemaViewer.hidden,true);
 assert.equal(video.parent,controls['[data-cinema-video-home]']);
});

test('real movie completion advances to next unseen title and preserves completed record',async()=>{
 const real=validCatalog(raw,'real'),mock=fakeRuntime(raw,{'diamondsite-cinema-real-v2':JSON.stringify({active:real[0].id,progress:{},completed:[]})});await mock.settle();
 const video=mock.nodes.moviePlayer;mock.view('moviePlayer',true);video.duration=real[0].parts[0].duration;video.fire('loadedmetadata');video.currentTime=video.duration;video.ended=true;video.fire('ended');
 assert.equal(mock.nodes.movieSpotlight.controls['[data-feed-title]'].textContent,real[1].title);
 const state=JSON.parse(mock.store.get('diamondsite-cinema-real-v2'));assert.ok(state.completed.includes(real[0].id));assert.equal(state.active,real[1].id);
});

test('small original AI chapters use fully seekable object URLs and keep their source identity',async()=>{
 const mock=fakeRuntime(raw,{},true);await mock.settle();const video=mock.nodes.aiMoviePlayer;
 mock.view('aiMoviePlayer',true);await mock.settle();
 assert.match(video.src,/^blob:/);const old=video.src;
 assert.match(video.attributes['data-cinema-source-url'],/last-light\/chapter-01\.mp4/);
 video.fire('loadedmetadata');video.currentTime=105;video.ended=true;video.fire('ended');await mock.settle();
 assert.match(video.src,/^blob:/);assert.notEqual(video.src,old);assert.match(video.attributes['data-cinema-source-url'],/last-light\/chapter-02\.mp4/);
});

test('realistic AI inline playback only accepts reviewed music-free authorized files, not creator links',()=>{
 const sample={id:'realistic-example',kind:'photoreal',title:'Example',year:2026,edition:'Photorealistic AI',parts:[{title:'Complete movie',duration:3000,srcs:['/assets/ai-cinema/example/movie.mp4']}]};
 assert.equal(validCatalog({schemaVersion:1,photoreal:[sample]},'photoreal').length,0);
 const approved={...sample,rights:{music:'verified-music-free',authorization:'verified-file',evidence:'Reviewed authorized source file and music-free audio'}};
 assert.equal(validCatalog({schemaVersion:1,photoreal:[approved]},'photoreal').length,1);
 assert.equal(validCatalog({schemaVersion:1,photoreal:[{...approved,parts:[{title:'External',duration:3000,srcs:['https://www.youtube.com/watch?v=vDMwHnG2foI']}]}]},'photoreal').length,0);
});
test('YouTube creator spotlight validates distinct external metadata entries and does not embed videos',()=>{
 const promo=require('../assets/creator-spotlight.js');const data=JSON.parse(readFileSync(new URL('../assets/ai-creators.json',import.meta.url),'utf8'));const entries=promo.validate(data);
 assert.ok(entries.length>=8);assert.deepEqual(promo.validate(promo.fallback),entries,'bundled verified fallback matches initial creator catalog');assert.equal(entries[0].id,'vDMwHnG2foI');assert.equal(promo.runtime(entries[0].duration),'1:04:14');
 assert.equal(promo.move(0,entries.length,1),1);assert.equal(promo.move(entries.length-1,entries.length,1),0);
 assert.match(promo.watchUrl(entries[0].id),/^https:\/\/www\.youtube\.com\/watch\?v=/);
 assert.equal(promo.validate({schemaVersion:1,entries:[{...entries[0],playback:'inline'}]}).length,0);
});

test('creator spotlight remains usable when catalog refresh fails; buttons change only external promotion',async()=>{
 const source=readFileSync(new URL('../assets/creator-spotlight.js',import.meta.url),'utf8');
 class Fake{constructor(){this.events=new Map;this.children=[];this.open=false;this.disabled=false;this.textContent='';this.attributes={}}addEventListener(n,f){this.events.set(n,f)}fire(n){this.events.get(n)?.({target:this})}appendChild(x){this.children.push(x)}replaceChildren(...x){this.children=x}setAttribute(n,v){this.attributes[n]=v}contains(){return false}}
 const keys=['title','meta','image','poster','watch','prev','next','pause','status','browse','list'];const controls=Object.fromEntries(keys.map(k=>[k,new Fake]));
 const root=Object.assign(new Fake,{querySelector:s=>controls[s.slice(14,-1)]});
 const document={hidden:false,getElementById:()=>root,createDocumentFragment:()=>new Fake,createElement:()=>new Fake,addEventListener:()=>{}};
 const store=new Map;vm.runInNewContext(source,{document,window:{matchMedia:()=>({matches:false})},fetch:async()=>{throw Error('network')},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},setTimeout:()=>1,clearTimeout:()=>{}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(controls.title.textContent,'My Island, My Rules');assert.equal(controls.watch.href,'https://www.youtube.com/watch?v=vDMwHnG2foI');assert.equal(controls.next.disabled,false);
 controls.next.fire('click');assert.equal(controls.title.textContent,'The Wicked Stepmom');assert.match(controls.watch.href,/EOLpmYI2A7g$/);
 controls.browse.open=true;controls.browse.fire('toggle');assert.equal(controls.list.children[0].children.length,8);
});

test('public creator discovery uses only canonical DiamondChat metadata service',async()=>{
 const source=readFileSync(new URL('../functions/api/creator-uploads.js',import.meta.url),'utf8');
 const {onRequestGet}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 let url='';
 const payload={creator:'BingeBites Drama',playlist:'https://www.youtube.com/playlist?list=UUrCM7u5xb9yHw94MzfqzjKg',items:[]};
 const response=await onRequestGet({env:{ASSISTANT:{fetch:async u=>{url=u;return Response.json(payload)}}}});
 assert.equal(url,'https://diamond-core-internal/creator-discovery?feed=bingebites');assert.equal(response.status,200);assert.deepEqual(await response.json(),payload);
 const unavailable=await onRequestGet({env:{}});assert.equal(unavailable.status,503);assert.equal((await unavailable.json()).playlist,payload.playlist);
});

test('creator adapter transparently returns stale central metadata as HTTP 503',async()=>{
 const source=readFileSync(new URL('../functions/api/creator-uploads.js',import.meta.url),'utf8');
 const {onRequestGet}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const payload={creator:'BingeBites Drama',playlist:'https://www.youtube.com/playlist?list=UUrCM7u5xb9yHw94MzfqzjKg',unavailable:true,stale:true,metadataVerifiedAt:'2026-12-24T16:29:15.058Z',engine:'diamond-core',items:[{id:'vDMwHnG2foI',title:'Official upload',url:'https://www.youtube.com/watch?v=vDMwHnG2foI',playback:'external',review:'unreviewed'},{id:'w26z4j15CQU',title:'bad',url:'https://example.com',playback:'external',review:'unreviewed'}]};
 const response=await onRequestGet({env:{ASSISTANT:{fetch:async()=>Response.json(payload,{status:503})}}});
 assert.equal(response.status,503);assert.equal(response.headers.get('cache-control'),'no-store');const data=await response.json();assert.equal(data.stale,true);assert.equal(data.metadataVerifiedAt,payload.metadataVerifiedAt);assert.equal(data.items.length,1);assert.equal(data.engine,payload.engine);
});

test('wall-clock schedule skips whole films while closed, returns to current title after on-demand navigation, and never loops',async()=>{
 const real=validCatalog(raw,'real'),now=Date.now(),epoch=now-3*3600*1000;
 const slot=api.livePosition(real,epoch,now);assert.ok(real.findIndex(x=>x.id===slot.id)>=1);assert.ok(slot.time>0);
 const saved={'diamondsite-cinema-real-v2-live-epoch':String(epoch),'diamondsite-cinema-real-v2':JSON.stringify({active:real[0].id,progress:{[real[0].id]:10},completed:[]})};
 const mock=fakeRuntime(raw,saved,false,true,now);await mock.settle();
 const controls=mock.nodes.movieSpotlight.controls,video=mock.nodes.moviePlayer;
 assert.equal(controls['[data-feed-title]'].textContent,real.find(x=>x.id===slot.id).title);
 mock.view('moviePlayer',true);video.duration=real.find(x=>x.id===slot.id).parts[0].duration;video.fire('loadedmetadata');
 assert.ok(Math.abs(video.currentTime-slot.time)<1);
 controls['[data-cinema-prev]'].fire('click');assert.match(controls['[data-cinema-live-status]'].textContent,/On demand/);
 controls['[data-cinema-live]'].fire('click');assert.equal(controls['[data-feed-title]'].textContent,real.find(x=>x.id===slot.id).title);
 const ended=api.livePosition(validCatalog(raw,'ai'),epoch,now);assert.equal(ended.ended,true);
 const drama=require('../assets/home-cinema-live-v1.js');assert.equal(drama.dramaLivePosition(drama.drama,now-60000,now).index,2);assert.equal(drama.dramaLivePosition(drama.drama,epoch,now).ended,true);
});

test('modern live-action only accepts locally supplied authorized music-free film files',()=>{
 const sample={id:'example',kind:'modern',title:'Example',year:2026,edition:'Live action',parts:[{title:'Complete film',duration:3000,srcs:['/assets/modern-cinema/example/movie.mp4']}]};
 assert.equal(validCatalog({schemaVersion:1,modern:[sample]},'modern').length,0);
 const approved={...sample,rights:{music:'verified-music-free',authorization:'verified-file',evidence:'Source review document'}};
 assert.equal(validCatalog({schemaVersion:1,modern:[approved]},'modern').length,1);
 assert.equal(validCatalog({schemaVersion:1,modern:[{...approved,parts:[{title:'External stream',duration:3000,srcs:['https://tubitv.com/movies/anything']}]}]},'modern').length,0);
});
