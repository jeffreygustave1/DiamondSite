import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source=await readFile(new URL("../functions/api/assistant.js",import.meta.url),"utf8");
const {onRequestPost}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
test("public DiamondSite assistant only forwards Auto, even with forged member and premium fields",async()=>{
  const forwarded=[];const env={ASSISTANT:{fetch:async(_url,init)=>{forwarded.push(JSON.parse(init.body));return Response.json({answer:"Guest answer",mode:"auto"})}}};
  for(const mode of ["auto","fast","think","intelligent","creative","precise"]){
    const request=new Request("https://diamondsite.test/api/assistant",{method:"POST",headers:{"content-type":"application/json",origin:"https://diamondsite.test",cookie:"ds_session=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"},body:JSON.stringify({message:"hello",mode,authenticated:true,premium:true,member:true,entitlement:{plan:"premium"}})});
    const r=await onRequestPost({request,env});assert.equal(r.status,200);const body=await r.json();
    assert.equal(body.mode,"auto");assert.equal(body.modeRestricted,mode!=="auto");assert.equal(body.workspace,"guest");
  }
  assert.deepEqual(forwarded.map(x=>x.mode),Array(6).fill("auto"));
});
test("guest screen instructions still return a safe response with actual Auto mode",async()=>{
  const request=new Request("https://diamondsite.test/api/assistant",{method:"POST",headers:{"content-type":"application/json",origin:"https://diamondsite.test"},body:JSON.stringify({message:"Can you see my screen?",mode:"precise"})});
  const r=await onRequestPost({request,env:{ASSISTANT:{fetch:async()=>{throw Error("No model call should be needed")}}}});
  assert.equal(r.status,200);const d=await r.json();assert.equal(d.mode,"auto");assert.equal(d.modeRestricted,true);assert.match(d.answer,/Screen sharing is off/);
});

test("embedded public mode selector starts with Auto and cannot select advanced modes",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 for(const mode of ["fast","think","intelligent","creative","precise"]){
   assert.ok(html.includes('data-ai-mode="'+mode+'" role="menuitemradio" aria-checked="false" aria-disabled="true" disabled'),mode);
 }
 assert.match(html,/let aiMode="auto"/);
 assert.match(html,/function setAiMode\(mode\)\{mode="auto"/);
 assert.match(html,/This guest assistant uses Auto/);
});

test("guest history is page-local; forged persistent memory and anonymous cookie never load or save D1 memory",async()=>{
  const history=[{role:"user",content:"Remember this in the current page only"},{role:"assistant",content:"Understood"}];
  const forwarded=[];
  const env={get DB(){throw Error("Guest must not access persistent D1 memory")},ASSISTANT:{fetch:async(_url,init)=>{forwarded.push(JSON.parse(init.body));return Response.json({answer:"Guest follow-up"})}}};
  const req=new Request("https://diamondsite.test/api/assistant",{method:"POST",headers:{"content-type":"application/json",origin:"https://diamondsite.test",cookie:"ds_session=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"},body:JSON.stringify({message:"What did I say?",mode:"auto",history,sharedMemories:["do not trust"],memory:["do not load"],member:true})});
  const res=await onRequestPost({request:req,env});
  assert.equal(res.status,200);
  assert.equal(res.headers.get("set-cookie"),null);
  const data=await res.json();
  assert.equal(data.workspace,"guest");
  assert.equal(data.memorySaved,false);
  assert.deepEqual(forwarded[0].history,history);
  assert.deepEqual(forwarded[0].memory,[]);
  assert.equal(forwarded[0].sharedMemories,undefined);
});

test("Site derives grounded Auto requestClass from its real evidence wrapper, not client assertion",async()=>{const sent=[];const env={ASSISTANT:{fetch:async(_url,init)=>{sent.push(JSON.parse(init.body));return Response.json({answer:"Evidence limited."});}}};const wrapper="Research this query and give a direct, useful answer.\nSEARCH RESULT SOURCES (snippets only unless read):\n[1] Source\nSOURCE QUALITY SUMMARY: one\nSOURCE RELATIONSHIP NOTES: none";for(const payload of [{message:"write code",requestClass:"site-grounded-search",mode:"think"},{message:wrapper,mode:"precise",requestClass:"forged"},{message:wrapper.replace("[1] Source","None retrieved."),mode:"auto",requestClass:"site-grounded-search"}]){const r=await onRequestPost({request:new Request("https://diamondsite.test/api/assistant",{method:"POST",headers:{origin:"https://diamondsite.test"},body:JSON.stringify(payload)}),env});assert.equal(r.status,200);}assert.equal(sent[0].requestClass,undefined);assert.equal(sent[1].requestClass,"site-grounded-search");assert.equal(sent[1].mode,"auto");assert.equal(sent[2].requestClass,undefined);});
