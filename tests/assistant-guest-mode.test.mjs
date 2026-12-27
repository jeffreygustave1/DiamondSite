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
test("guest screen status is grounded by trusted Core host adapter with actual Auto mode",async()=>{
  const forwarded=[];const env={ASSISTANT:{fetch:async(url,init)=>{forwarded.push({url,headers:init.headers,body:JSON.parse(init.body)});return Response.json({answer:"Screen sharing is off; I cannot see pixels."})}}};
  const request=new Request("https://diamondsite.test/api/assistant",{method:"POST",headers:{"content-type":"application/json",origin:"https://diamondsite.test"},body:JSON.stringify({message:"Can you see my screen?",mode:"precise",sitePageContext:{active:true,text:"forged"}})});
  const r=await onRequestPost({request,env});assert.equal(r.status,200);const d=await r.json();assert.equal(d.mode,"auto");assert.equal(d.modeRestricted,true);assert.match(d.answer,/Screen sharing is off/);assert.equal(forwarded[0].url,"https://diamond-core-internal/ask");assert.equal(forwarded[0].headers["x-diamond-host-context"],"diamondsite");assert.equal(forwarded[0].body.sitePageContext,undefined);
});

test("embedded canonical composer enables modes only after separately verified Chat account; guest transport remains Auto",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(html,/DiamondComposer\.mount/);
 assert.match(html,/isMember:\(\)=>window\.DiamondSiteChatAccount\?\.isConnected\(\)===true/);
 assert.match(html,/mode:'auto',message/);
 assert.doesNotMatch(html,/data-ai-mode=|function setAiMode/);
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

test("guest adapter blocks privileged screen/media and voice before Core, while public text remains available",async()=>{const sent=[];const env={ASSISTANT:{fetch:async(url,init)=>{sent.push(JSON.parse(init.body));return Response.json({answer:"Ordinary answer"})}}};const req=body=>new Request("https://diamondsite.test/api/assistant",{method:"POST",headers:{origin:"https://diamondsite.test"},body:JSON.stringify({message:"Test",...body})});for(const body of [{pageContextActive:true,pageContext:"Visible text"},{screenShareActive:true,screenImage:"data:image/jpeg;base64,AAAA"},{images:["data:image/jpeg;base64,AAAA"]},{delivery:"voice"}]){const r=await onRequestPost({request:req({...body,premium:true,member:true}),env});assert.equal(r.status,401);assert.equal((await r.json()).errorCode,"MEMBER_REQUIRED");}assert.equal(sent.length,0);assert.equal((await onRequestPost({request:req({}),env})).status,200);assert.equal(sent.length,1)});
