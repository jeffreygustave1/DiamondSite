import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const {drama,films,nextIndex,restore}=require('../assets/home-cinema-live-v1.js');
const js=readFileSync(new URL('../assets/home-cinema-live-v1.js',import.meta.url),'utf8');
test('four distinct linked episodes; no auto replay at end',()=>{
  assert.equal(drama.length,4);
  assert.equal(new Set(drama.map(x=>x.srcs[0])).size,4);
  assert.equal(nextIndex(0,4,1,false),1);
  assert.equal(nextIndex(2,4,1,false),3);
  assert.equal(nextIndex(3,4,1,false),null);
  assert.equal(nextIndex(0,4,-1,false),null);
});
test('native episodes are video-only MP4s with full 28-second durations',()=>{
  for(const item of drama){
    const bytes=readFileSync(new URL('..'+item.srcs[0],import.meta.url));
    const types=[];let duration=0;
    const walk=(start,end)=>{
      for(let pos=start;pos+8<=end;){
        const size=bytes.readUInt32BE(pos),kind=bytes.toString('ascii',pos+4,pos+8);
        assert.ok(size>=8&&pos+size<=end,'valid MP4 atom');
        if(['moov','trak','mdia'].includes(kind))walk(pos+8,pos+size);
        if(kind==='hdlr')types.push(bytes.toString('ascii',pos+16,pos+20));
        if(kind==='mvhd'){
          const v=bytes[pos+8],ts=bytes.readUInt32BE(pos+(v?28:20));
          duration=v?Number(bytes.readBigUInt64BE(pos+32))/ts:bytes.readUInt32BE(pos+24)/ts;
        }
        pos+=size;
      }
    };
    walk(0,bytes.length);
    assert.equal(duration,28);
    assert.deepEqual(types,['vide']);
  }
});
test('movies rotate to a different feature and retain a rights source',()=>{
  assert.equal(films.length,3);
  assert.equal(nextIndex(2,films.length,1,true),0);
  assert.equal(nextIndex(0,films.length,-1,true),2);
  for(const f of films){
    assert.match(f.runtime,/1h/);
    assert.match(f.srcs[0],/^https:\/\/upload\.wikimedia\.org\/.*\.480p\.vp9\.webm$/);
    assert.match(f.source,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.ok(f.year<=1930);
  }
});
test('stored progress is restored and malformed/unknown entries recover',()=>{
  assert.deepEqual(restore(drama,'{"id":"glass-house-03","time":17}',0),{index:2,time:17,complete:false});
  assert.deepEqual(restore(drama,'{"id":"glass-house-04","time":28,"complete":true}',0),{index:3,time:28,complete:true});
  assert.deepEqual(restore(drama,'broken',0),{index:0,time:0,complete:false});
  assert.deepEqual(restore(drama,'{"id":"bad"}',1),{index:1,time:0,complete:false});
});
function runtime(saved={}){
  const listeners=new Map, store=new Map(Object.entries(saved)),observed=new Map;
  class Fake {
    constructor(){this.listeners=new Map;this.children=[];this.hidden=false;this.disabled=false;this.value='';this.textContent='';}
    addEventListener(n,fn){const all=this.listeners.get(n)||[];all.push(fn);this.listeners.set(n,all)}
    fire(n){for(const fn of this.listeners.get(n)||[])fn({target:this})}
    appendChild(x){this.children.push(x)}
    setAttribute(n,v){this[n]=v}
    getClientRects(){return [1]}
  }
  class Video extends Fake{
    constructor(){super();this.currentTime=0;this.duration=28;this.paused=true;this.ended=false;this.playCount=0;this.src='';}
    pause(){this.paused=true;this.fire('pause')}
    play(){this.paused=false;this.playCount++;return Promise.resolve()}
    load(){this.currentTime=0;this.paused=true;this.ended=false}
    removeAttribute(n){delete this[n]}
  }
  const nodes={};
  for(const [root,video,title,meta] of [['dramaSpotlight','episode','dramaTitle','dramaMeta'],['movieSpotlight','moviePlayer','movieTitle','movieMeta']]){
    const controls={};for(const k of ['status','prev','next','select','retry','replay','source'])controls[k]=new Fake;
    nodes[root]=Object.assign(new Fake,{controls,querySelector:s=>controls[s.slice(13,-1)]});
    nodes[video]=new Video;nodes[title]=new Fake;nodes[meta]=new Fake;
  }
  const document={hidden:false,getElementById:id=>nodes[id],createElement:()=>new Fake,addEventListener:(n,fn)=>listeners.set(n,fn)};
  class Observer{constructor(fn){this.fn=fn}observe(node){observed.set(node,this.fn)}}
  const window={IntersectionObserver:Observer,addEventListener:()=>{}};
  vm.runInNewContext(js,{window,document,IntersectionObserver:Observer,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}});
  const view=(id,visible)=>observed.get(nodes[id])([{isIntersecting:visible,intersectionRatio:visible?1:0}]);
  return {nodes,document,view,store};
}
test('actual controller lazily loads, advances, saves and ends finite drama',()=>{
  const {nodes,view,store}=runtime();
  const video=nodes.episode;
  assert.equal(video.src,'');
  view('episode',true);
  assert.equal(video.src,drama[0].srcs[0]);video.fire('loadedmetadata');
  assert.equal(video.playCount,1);
  for(let i=1;i<drama.length;i++){
    video.ended=true;video.currentTime=28;video.fire('ended');
    assert.equal(video.src,drama[i].srcs[0]);video.fire('loadedmetadata');
  }
  video.ended=true;video.currentTime=28;video.fire('ended');
  assert.equal(video.src,drama[3].srcs[0]);
  assert.equal(JSON.parse(store.get('diamondsite-cinema-drama-v1')).complete,true);
  assert.equal(nodes.dramaSpotlight.controls.replay.hidden,false);
  nodes.dramaSpotlight.controls.replay.fire('click');
  assert.equal(video.src,drama[0].srcs[0]);
  view('episode',false);
  assert.equal(video.paused,true);
});
test('movie resumes stored position and advances on native ended event',()=>{
  const {nodes,view,store}=runtime({'diamondsite-cinema-film-v1':'{"id":"mark-of-zorro","time":90}'});
  const video=nodes.moviePlayer;video.duration=6104;
  view('moviePlayer',true);video.fire('loadedmetadata');
  assert.equal(video.src,films[1].srcs[0]);assert.equal(video.currentTime,90);
  video.ended=true;video.currentTime=6104;video.fire('ended');
  assert.equal(video.src,films[2].srcs[0]);
  assert.equal(JSON.parse(store.get('diamondsite-cinema-film-v1')).id,'city-girl');
});
