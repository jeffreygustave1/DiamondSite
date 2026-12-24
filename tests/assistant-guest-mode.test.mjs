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
