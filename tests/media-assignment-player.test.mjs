import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {CLIPS,nextClip,approvedSequence}=require('../assets/original-3d-preview-v3.js');
const now=Date.now(), ids=CLIPS.map(c=>c.id);
const plan=(sequence=ids)=>({engine:'diamond-core',permissionScope:'owner-approved-deployed-film-catalog-read-only-v1',assignment:'approved-media-catalog-maintenance',generation:false,mediaFetch:false,modelCalls:false,checkedAt:now,channels:{original3d:{sequence,durationSeconds:sequence.reduce((n,id)=>n+(CLIPS.find(x=>x.id===id)?.seconds||0),0),next:Object.fromEntries(sequence.map((id,i)=>[id,sequence[i+1]||null]))}}});
test('actual central sequence controls next only among exact local clips and stops',()=>{
 assert.deepEqual(approvedSequence(plan(),now),[0,1]);assert.equal(nextClip(0,[0,1]),1);assert.equal(nextClip(1,[0,1]),null);
 assert.deepEqual(approvedSequence(plan([ids[1]]),now),[1]);assert.equal(nextClip(0,[1]),null);assert.equal(nextClip(1,[1]),null);
 assert.deepEqual(approvedSequence(plan([]),now),[]);assert.equal(nextClip(0,[]),null);
});
test('untrusted, stale, reordered, duplicate IDs or incorrect duration cannot steer local player',()=>{
 assert.equal(approvedSequence(plan(['external']),now),null);assert.equal(approvedSequence(plan(ids.slice().reverse()),now),null);assert.equal(approvedSequence(plan([ids[0],ids[0]]),now),null);
 assert.equal(approvedSequence({...plan(),checkedAt:now-3600000},now),null);assert.equal(approvedSequence({...plan(),modelCalls:true},now),null);
 assert.deepEqual(CLIPS.map(x=>x.seconds),[6,8]);
});
