import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {CLIPS,nextClip}=require('../assets/original-3d-preview-v2.js');
test('exactly two original local previews advance one time and stop',()=>{
 assert.equal(CLIPS.length,2);
 assert.deepEqual(CLIPS.map(x=>x.seconds),[6,8]);
 assert.ok(CLIPS.every(x=>x.src.startsWith('/assets/ai-cinema/sealed-letter/')&&x.src.endsWith('.mp4')));
 assert.notEqual(CLIPS[0].src,CLIPS[1].src);
 assert.equal(nextClip(0),1);
 assert.equal(nextClip(1),null);
});
