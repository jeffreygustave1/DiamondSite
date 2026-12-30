import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {validate,shelfAt,ROTATION_MS,fallback,embedUrl,chooseNextId,initialSelection}=require('../assets/creator-spotlight-v4.js');
const dramaPlayer=require('../assets/diamond-drama-player.js');
test('three distinct official reviewed titles with no adjacent repeats when stock permits',()=>{
 const items=validate(fallback);assert.equal(items.length,8);
 for(let i=0;i<20;i++){
 const prior=shelfAt(items,i*ROTATION_MS);
 const next=shelfAt(items,(i+1)*ROTATION_MS);
 assert.equal(new Set(prior.map(x=>x.id)).size,3);
 assert.equal(prior.filter(x=>next.some(y=>x.id===y.id)).length,0);
 }
});
test('reopen and time advance: identical epoch yields identical cards; another minute changes all three',()=>{
 const items=validate(fallback),now=Date.UTC(2026,11,24,16,0);
 assert.deepEqual(shelfAt(items,now),shelfAt(items,now+15000));
 assert.notDeepEqual(shelfAt(items,now),shelfAt(items,now+ROTATION_MS));
 assert.deepEqual(shelfAt(items,now,1),shelfAt(items,now+ROTATION_MS));
 assert.equal(shelfAt(items.slice(0,2),now).length,2);
 assert.deepEqual(shelfAt([],now),[]);
});
test('in-card embed autoplays muted with controls; reduced-motion variant does not autoplay',()=>{
 const url=new URL(embedUrl('EOLpmYI2A7g'));
 assert.equal(url.origin+url.pathname,'https://www.youtube-nocookie.com/embed/EOLpmYI2A7g');
 assert.equal(url.searchParams.get('autoplay'),'1');assert.equal(url.searchParams.get('mute'),'1');
 assert.equal(url.searchParams.get('playsinline'),'1');assert.equal(url.searchParams.get('controls'),'1');
 assert.equal(new URL(embedUrl('EOLpmYI2A7g',false)).searchParams.get('autoplay'),null);
});
test('reject duplicate invalid metadata and nonexternal playback',()=>{
 const x=fallback.entries[0];
 assert.equal(validate({schemaVersion:1,entries:[x,x,{...x,id:'invalid'},{...x,id:'abcdefghijk',playback:'inline'}]}).length,1);
});

test('embed handshake params: origin and widget_referrer, starts muted by default',()=>{
 const url=new URL(dramaPlayer.embedUrl('EOLpmYI2A7g',{origin:'https://diamondsite.pages.dev'}));
 assert.equal(url.searchParams.get('mute'),'1');assert.equal(url.searchParams.get('autoplay'),'1');
 assert.equal(url.searchParams.get('enablejsapi'),'1');
 assert.equal(url.searchParams.get('origin'),'https://diamondsite.pages.dev');
 assert.equal(url.searchParams.get('widget_referrer'),'https://diamondsite.pages.dev/');
 assert.equal(dramaPlayer.DEFAULT_MUTED,true);
});
test('ended card generates a new unseen title; no repeats until catalog exhausted',()=>{
 const catalog=validate(fallback).map(x=>x.id);
 let played=[],showing=initialSelection(catalog,played,3,()=>0).ids;
 played=[...showing];const seen=new Set(showing);
 // Finish cards one at a time; every replacement must be unseen while stock remains.
 for(let i=0;i<5;i++){
  const next=chooseNextId(catalog,played,showing,()=>0);
  assert.ok(next&&!seen.has(next.id),'replacement repeats '+next?.id);
  seen.add(next.id);played=next.played;showing[i%3]=next.id;
 }
 assert.equal(seen.size,8);
 // Catalog exhausted: fresh cycle still avoids everything currently showing.
 const next=chooseNextId(catalog,played,showing,()=>0);
 assert.ok(next&&!showing.includes(next.id));
});
test('continuous timeline: refresh/reopen resumes same video at position+elapsed; paused stays',()=>{
 const catalog=validate(fallback).map(x=>({id:x.id,duration:x.duration}));
 const slot={videoId:catalog[0].id,positionSec:600,durationSec:catalog[0].duration,savedAt:1000000,playing:true};
 const resumed=dramaPlayer.advanceTimeline(slot,1000000+300000,catalog,[catalog[0].id],[catalog[0].id],()=>0);
 assert.equal(resumed.videoId,catalog[0].id);assert.equal(resumed.positionSec,900);
 const pausedSlot={...slot,playing:false,memberPaused:true};
 const paused=dramaPlayer.advanceTimeline(pausedSlot,1000000+86400000,catalog,[catalog[0].id],[catalog[0].id],()=>0);
 assert.equal(paused.videoId,catalog[0].id);assert.equal(paused.positionSec,600);
});
test('continuous timeline: long absence skips finished videos to correct unseen offset, no repeats',()=>{
 const catalog=[{id:'aaaaaaaaaaa',duration:100},{id:'bbbbbbbbbbb',duration:100},{id:'ccccccccccc',duration:100},{id:'ddddddddddd',duration:100}];
 const slot={videoId:'aaaaaaaaaaa',positionSec:90,durationSec:100,savedAt:0,playing:true};
 // 250s away: a finishes (+10), b full (100), c full (100) -> lands d at 40.
 const r=dramaPlayer.advanceTimeline(slot,250000,catalog,['aaaaaaaaaaa'],['aaaaaaaaaaa'],()=>0);
 assert.equal(r.videoId,'ddddddddddd');assert.equal(r.positionSec,40);
 assert.deepEqual(r.consumed,['aaaaaaaaaaa','bbbbbbbbbbb','ccccccccccc']);
 assert.equal(new Set(r.played).size,r.played.length);
});
test('no DiamondSite overlay pause/mute buttons; YouTube controls only',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const f of ['creator-spotlight-v4.js','fruit-creator-shelf-v3.js','diamond-youtube-home.js']){
  const src=await readFile(new URL('../assets/'+f,import.meta.url),'utf8');
  assert.doesNotMatch(src,/creator-pause-button|creator-watch-badge|creator-sound-button|Tap for sound/,f);
 }
});
