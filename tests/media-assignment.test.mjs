import test from 'node:test';
import assert from 'node:assert/strict';
import {requestPlan,validPlan,onRequestGet} from '../functions/api/media-assignment.js';
const seq=['the-sealed-letter','the-hidden-mark'];
const channel=(kind,sequence=[],durationSeconds=0)=>({channel:kind,status:sequence.length?'ready':'awaiting-approved-media',sequence,durationSeconds,next:Object.fromEntries(sequence.map((id,i)=>[id,sequence[i+1]||null])),behavior:'one-pass-no-loop',audit:{accepted:sequence.length,rejected:0}});
const plan={assignment:'approved-media-catalog-maintenance',permissionScope:'owner-approved-deployed-film-catalog-read-only-v1',engine:'diamond-core',engineVersion:'test',checkedAt:Date.now(),generation:false,modelCalls:false,mediaFetch:false,channels:{original3d:channel('original3d',seq,14),photoreal:channel('photoreal'),modern:channel('modern')}};
test('trusted host reads fixed deployed manifest and HEADs only original approved paths, then forwards to Core',async()=>{
 const calls=[],env={ASSETS:{fetch:async r=>{calls.push([r.method,new URL(r.url).pathname]);if(r.method==='GET')return Response.json({schemaVersion:1,original3d:[],photoreal:[],modern:[]});return new Response(null,{headers:{'content-type':'video/mp4'}})}},ASSISTANT:{fetch:async(url,init)=>{assert.equal(url,'https://diamond-core-internal/media-assignment');const body=JSON.parse(init.body);assert.deepEqual(Object.keys(body),['host','catalog','availableOriginals']);assert.deepEqual(body.availableOriginals,seq);return Response.json(plan)}}};
 assert.equal((await requestPlan(env,'https://diamondsite.pages.dev')).engine,'diamond-core');
 assert.deepEqual(calls,[['GET','/assets/cinema-catalog.json'],['HEAD','/assets/ai-cinema/sealed-letter/preview.mp4'],['HEAD','/assets/ai-cinema/sealed-letter/continuation.mp4']]);
});
test('HTML fallback does not count as playable video and arbitrary query rejected',async()=>{
 let available;const env={ASSETS:{fetch:async r=>r.method==='GET'?Response.json({schemaVersion:1,original3d:[],photoreal:[],modern:[]}):new Response(null,{headers:{'content-type':'text/html'}})},ASSISTANT:{fetch:async(u,i)=>{available=JSON.parse(i.body).availableOriginals;return Response.json(plan)}}};
 await requestPlan(env,'https://diamondsite.pages.dev');assert.deepEqual(available,[]);
 assert.equal((await onRequestGet({env,request:new Request('https://diamondsite.pages.dev/api/media-assignment?url=https://arbitrary.test')})).status,400);
});
test('reject unsafe or malformed Core data',()=>{
 assert.ok(validPlan(plan));const copy=structuredClone(plan);copy.channels.original3d=channel('original3d',['external-url'],1);assert.equal(validPlan(copy),false);
 assert.equal(validPlan({...plan,modelCalls:true}),false);
});
