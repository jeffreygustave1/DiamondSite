import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {current,entries,ROTATION_MS,videoId,embedUrl,chooseNextId,initialSelection}=require('../assets/fruit-creator-shelf-v3.js');
test('fruit in-card embed autoplays muted; reduced-motion variant does not autoplay',()=>{
 assert.equal(videoId('https://youtu.be/gN_iAbWjsk8?is=x'),'gN_iAbWjsk8');
 const url=new URL(embedUrl(entries[0].url));
 assert.equal(url.pathname,'/embed/gN_iAbWjsk8');
 assert.equal(url.searchParams.get('autoplay'),'1');assert.equal(url.searchParams.get('mute'),'1');
 assert.equal(url.searchParams.get('playsinline'),'1');assert.equal(url.searchParams.get('controls'),'1');
 assert.equal(new URL(embedUrl(entries[0].url,false)).searchParams.get('autoplay'),null);
});
test('fruit creator catalog uses distinct original external links and stills',()=>{
 assert.equal(new Set(entries.map(x=>x.url)).size,5);
 assert.ok(entries.some(x=>x.url==='https://youtu.be/gN_iAbWjsk8?is=KBS7_o9jl0BobXCd'));
 assert.ok(entries.every(x=>/^https:\/\/(www\.youtube\.com\/watch\?v=|youtu\.be\/)/.test(x.url)&&/\.jpg$/.test(x.image)&&x.meta.includes('Fruvella AI')));
 assert.equal(new Set(current(0).map(x=>x.url)).size,3);
 assert.notDeepEqual(current(0),current(ROTATION_MS));
 assert.deepEqual(current(ROTATION_MS),current(0,1));
});

test('fruit ended card generates unseen title; reload avoids the same set',()=>{
 const catalog=entries.map(x=>videoId(x.url));
 const first=initialSelection(catalog,[],3,()=>0);
 const second=initialSelection(catalog,first.played,3,()=>0);
 assert.ok(first.ids.filter(id=>second.ids.includes(id)).length<=1);
 let played=[...first.ids],showing=[...first.ids];const seen=new Set(showing);
 for(let i=0;i<2;i++){
  const next=chooseNextId(catalog,played,showing,()=>0);
  assert.ok(next&&!seen.has(next.id));seen.add(next.id);played=next.played;showing[i]=next.id;
 }
 assert.equal(seen.size,5);
 const next=chooseNextId(catalog,played,showing,()=>0);
 assert.ok(next&&!showing.includes(next.id));
});
