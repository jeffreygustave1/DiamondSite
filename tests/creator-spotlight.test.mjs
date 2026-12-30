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
test('reload does not restart the same set: next visit picks unseen titles',()=>{
 const catalog=validate(fallback).map(x=>x.id);
 const first=initialSelection(catalog,[],3,()=>0);
 const second=initialSelection(catalog,first.played,3,()=>0);
 assert.equal(first.ids.filter(id=>second.ids.includes(id)).length,0);
});
test('no DiamondSite overlay pause/mute buttons; YouTube controls only',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const f of ['creator-spotlight-v4.js','fruit-creator-shelf-v3.js','diamond-youtube-home.js']){
  const src=await readFile(new URL('../assets/'+f,import.meta.url),'utf8');
  assert.doesNotMatch(src,/creator-pause-button|creator-watch-badge|creator-sound-button|Tap for sound/,f);
 }
});
