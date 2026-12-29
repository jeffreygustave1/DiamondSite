import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {validate,shelfAt,ROTATION_MS,fallback,embedUrl}=require('../assets/creator-spotlight-v4.js');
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
