import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {current,entries,ROTATION_MS}=require('../assets/fruit-creator-shelf-v2.js');
test('fruit creator catalog uses distinct original external links and stills',()=>{
 assert.equal(new Set(entries.map(x=>x.url)).size,5);
 assert.ok(entries.some(x=>x.url==='https://youtu.be/gN_iAbWjsk8?is=KBS7_o9jl0BobXCd'));
 assert.ok(entries.every(x=>/^https:\/\/(www\.youtube\.com\/watch\?v=|youtu\.be\/)/.test(x.url)&&/\.jpg$/.test(x.image)&&x.meta.includes('Fruvella AI')));
 assert.equal(new Set(current(0).map(x=>x.url)).size,3);
 assert.notDeepEqual(current(0),current(ROTATION_MS));
 assert.deepEqual(current(ROTATION_MS),current(0,1));
});
