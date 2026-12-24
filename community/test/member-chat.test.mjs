import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { communityRequest } from "../../functions/api/_community.mjs";
const schema=readFileSync(new URL("../migrations/0001_member_community.sql",import.meta.url),"utf8")+"\n"+readFileSync(new URL("../migrations/0002_peer_calls.sql",import.meta.url),"utf8");
class LocalD1{
 constructor(){this.raw=new DatabaseSync(":memory:");this.raw.exec(schema);}
 prepare(sql){
  const self=this;
  return {bind(...args){
   const st=self.raw.prepare(sql);
   return {first:async()=>st.get(...args)||null,all:async()=>({results:st.all(...args)}),run:async()=>({success:true,meta:st.run(...args)})};
  }};
 }
 async batch(stmts){
  this.raw.exec("BEGIN");
  try{const result=[];for(const st of stmts)result.push(await st.run());this.raw.exec("COMMIT");return result;}catch(e){this.raw.exec("ROLLBACK");throw e;}
 }
}
const origin="https://diamondsite.example";
const aliceToken="a".repeat(40), bobToken="b".repeat(40), hiddenToken="c".repeat(40);
const db=new LocalD1();
const env={COMMUNITY_ENABLED:"true",COMMUNITY_DB:db};
const fake=async(url,options)=>{
 assert.equal(url,"https://diamondbot.pages.dev/api/auth/oauth2/userinfo");
 const t=options.headers.authorization;
 const who=t==="Bearer "+aliceToken?["subject-a","member-a"]:t==="Bearer "+bobToken?["subject-b","member-b"]:t==="Bearer "+hiddenToken?["subject-c","member-c"]:null;
 return who?Response.json({sub:who[0],preferred_username:who[1],name:"Never use issuer name",email:"not-public@example.invalid",picture:"not-public"}):Response.json({error:"bad token"},{status:401});
};
async function call(action,args={},cookie="",options={}){
 const req=new Request(origin+"/api/community",{method:"POST",headers:{"content-type":"application/json","origin":options.origin??origin,"x-diamond-community":options.context??"regular",...(cookie?{cookie}:{})},body:JSON.stringify({action,...args})});
 const r=await communityRequest(req,options.env??env,fake);const data=await r.json();
 return {status:r.status,data,cookie:r.headers.get("set-cookie")?.split(";")[0]};
}
const good=async(action,args,cookie,expected=200)=>{
 const result=await call(action,args,cookie);
 assert.equal(result.status,expected,action+": "+JSON.stringify(result.data));return result.data;
};
test("real SQL/API contract: verified identities, opt-in discovery, public chat, DM consent, block/report, regular-only context",async()=>{
 assert.equal((await call("global")).status,401);
 assert.equal((await call("directory",{}, "",{context:"private"})).status,403);
 assert.equal((await call("session",{accessToken:aliceToken},"",{origin:"https://wrong.example"})).status,403);
 assert.equal((await call("global",{},"",{env:{}})).status,503);
 assert.equal((await call("session",{handle:"forged",account_id:"other"})).status,400);
 assert.equal((await call("session",{accessToken:"x".repeat(40)})).status,401);
 const a=await call("session",{accessToken:aliceToken,handle:"forged"});
 const b=await call("session",{accessToken:bobToken});
 const c=await call("session",{accessToken:hiddenToken});
 assert.equal(a.status,200);assert.equal(a.data.handle,"member-a");
 assert.ok(a.cookie.startsWith("__Host-ds_community="));assert.notEqual(a.cookie,b.cookie);
 assert.equal((await call("global",{},a.cookie)).status,403);
 await good("activate",{displayName:"Synthetic Alpha",discoverable:true,dmAllowed:true,consent:true},a.cookie);
 await good("activate",{displayName:"Synthetic Beta",discoverable:true,dmAllowed:false,consent:true},b.cookie);
 await good("activate",{displayName:"Synthetic Hidden",discoverable:false,dmAllowed:true,consent:true},c.cookie);
 const directory=await good("directory",{},a.cookie);
 assert.deepEqual(directory.members,[{handle:"member-b",display_name:"Synthetic Beta"}]);
 assert.equal(JSON.stringify(directory).includes("subject-"),false);assert.equal(JSON.stringify(directory).includes("email"),false);
 assert.equal((await call("profile",{handle:"member-c"},a.cookie)).status,404);
 assert.equal((await call("unblock",{handle:"member-c"},a.cookie)).status,404);
 const publicMsg=await good("send-global",{text:"synthetic public message",sender:"forged"},a.cookie,201);
 let global=await good("global",{},b.cookie);
 assert.equal(global.messages[0].handle,"member-a");
 assert.equal(global.messages[0].body,"synthetic public message");
 assert.equal((await call("send-dm",{handle:"member-b",text:"before consent"},a.cookie)).status,403);
 await good("friend-request",{handle:"member-b"},a.cookie,201);
 assert.equal((await call("friend-accept",{handle:"member-b"},a.cookie)).status,404);
 const pending=await good("friends",{},b.cookie);assert.equal(pending.friends[0].direction,"incoming");
 await good("friend-accept",{handle:"member-a"},b.cookie);
 assert.equal((await call("send-dm",{handle:"member-b",text:"recipient opted out"},a.cookie)).status,403);
 await good("activate",{displayName:"Synthetic Beta",discoverable:true,dmAllowed:true,consent:true},b.cookie);
 const dm=await good("send-dm",{handle:"member-b",text:"synthetic private message"},a.cookie,201);
 const messages=await good("dm",{handle:"member-a"},b.cookie);assert.equal(messages.messages[0].body,"synthetic private message");
 global=await good("global",{},c.cookie);assert.equal(global.messages.some(m=>m.id===dm.id),false);
 assert.equal((await call("dm",{handle:"member-a"},c.cookie)).status,403);
 assert.equal((await call("report",{messageId:dm.id,reason:"other"},c.cookie)).status,404);
 assert.equal((await call("moderation-list",{},a.cookie)).status,403);
 await good("report",{messageId:dm.id,reason:"other"},b.cookie,201);
 assert.equal((await call("report",{messageId:dm.id,reason:"other"},b.cookie)).status,404);
 const moderatorAccount=db.raw.prepare("SELECT account_id FROM community_members WHERE handle=?").get("member-c").account_id;
 const moderation=await call("moderation-list",{},c.cookie,{env:{...env,COMMUNITY_MODERATOR_ACCOUNTS:moderatorAccount}});
 assert.equal(moderation.status,200);assert.equal(moderation.data.reports.length,1);assert.equal(moderation.data.reports[0].body,"synthetic private message");
 const hidden=await call("moderation-hide",{reportId:moderation.data.reports[0].id},c.cookie,{env:{...env,COMMUNITY_MODERATOR_ACCOUNTS:moderatorAccount}});
 assert.equal(hidden.status,200);assert.equal((await good("dm",{handle:"member-a"},b.cookie)).messages.length,0);
 await good("block",{handle:"member-a"},b.cookie);
 assert.equal((await call("send-dm",{handle:"member-b",text:"blocked"},a.cookie)).status,404);
 assert.equal((await call("dm",{handle:"member-a"},b.cookie)).status,404);
 global=await good("global",{},b.cookie);assert.equal(global.messages.some(m=>m.id===publicMsg.id),false);
 assert.equal((await good("directory",{},a.cookie)).members.length,0);
 await good("unblock",{handle:"member-a"},b.cookie);
 assert.equal((await call("send-dm",{handle:"member-b",text:"must friend again"},a.cookie)).status,403);
 for(let n=0;n<8;n++)await good("send-global",{text:"rate-"+n},a.cookie,201);
 assert.equal((await call("send-global",{text:"rate overflow"},a.cookie)).status,429);
 await good("logout",{},a.cookie);
 assert.equal((await call("global",{},a.cookie)).status,401);
});

test("peer calls: explicit member consent, private signaling, block revocation and expiry",async()=>{
 const callDb=new LocalD1();
 const callEnv={COMMUNITY_ENABLED:"true",COMMUNITY_DB:callDb,COMMUNITY_CALL_SIGNALING_ENABLED:"true",COMMUNITY_CALL_MEDIA_READY:"true"};
 const callAs=async(action,args={},cookie="",expected=200,override=callEnv)=>{
   const result=await call(action,args,cookie,{env:override});
   assert.equal(result.status,expected,action+": "+JSON.stringify(result.data));return result;
 };
 const A=(await callAs("session",{accessToken:aliceToken})).cookie;
 const B=(await callAs("session",{accessToken:bobToken})).cookie;
 const C=(await callAs("session",{accessToken:hiddenToken})).cookie;
 for(const [c,name] of [[A,"Synthetic A"],[B,"Synthetic B"],[C,"Synthetic C"]])await callAs("activate",{displayName:name,discoverable:true,dmAllowed:true,consent:true},c);
 const capabilities=await callAs("call-capabilities",{},A);
 assert.equal(capabilities.data.available,false);
 await callAs("call-start",{handle:"member-b",kind:"audio",consent:true},A,503,{...callEnv,COMMUNITY_CALL_MEDIA_READY:"false"});
 await callAs("call-inbox",{},"",401);
 await callAs("call-preferences",{allowed:true,consent:false},A,400);
 await callAs("call-start",{handle:"member-b",kind:"video",consent:true},A,403);
 await callAs("call-preferences",{allowed:true,consent:true},A);
 await callAs("call-preferences",{allowed:true,consent:true},B);
 await callAs("call-start",{handle:"member-b",kind:"video",consent:true},A,403);
 await callAs("friend-request",{handle:"member-b"},A,201);
 await callAs("friend-accept",{handle:"member-a"},B);
 await callAs("call-start",{handle:"member-b",kind:"audio",consent:false},A,400);
 const started=(await callAs("call-start",{handle:"member-b",kind:"video",consent:true},A,201)).data.call;
 assert.equal(started.state,"ringing");
 assert.equal((await callAs("call-inbox",{},B)).data.calls[0].direction,"incoming");
 assert.equal((await callAs("call-inbox",{},C)).data.calls.length,0);
 await callAs("call-state",{callId:started.id},C,404);
 await callAs("call-accept",{callId:started.id,consent:true},A,404);
 await callAs("call-accept",{callId:started.id,consent:false},B,400);
 const offer={type:"offer",sdp:"v=0\r\ns=synthetic fixture\r\n"};
 const answer={type:"answer",sdp:"v=0\r\ns=synthetic fixture answer\r\n"};
 await callAs("call-signal",{callId:started.id,kind:"offer",payload:offer},A,403);
 await callAs("call-accept",{callId:started.id,consent:true},B);
 await callAs("call-start",{handle:"member-b",kind:"audio",consent:true},A,403);
 await callAs("call-signal",{callId:started.id,kind:"answer",payload:answer},B,403);
 await callAs("call-signal",{callId:started.id,kind:"offer",payload:offer},A,201);
 let signals=(await callAs("call-signals",{callId:started.id},B)).data.signals;
 assert.deepEqual(signals[0].payload,offer);
 assert.equal((await callAs("call-signals",{callId:started.id},A)).data.signals.length,0);
 await callAs("call-signals",{callId:started.id},C,404);
 await callAs("call-signal",{callId:started.id,kind:"answer",payload:answer},C,403);
 await callAs("call-signal",{callId:started.id,kind:"answer",payload:answer},B,201);
 const candidate={candidate:"candidate:synthetic 1 udp 1 192.0.2.1 9 typ host",sdpMid:"0",sdpMLineIndex:0};
 await callAs("call-signal",{callId:started.id,kind:"candidate",payload:candidate},B,201);
 assert.equal((await callAs("call-signals",{callId:started.id},A)).data.signals.length,2);
 await callAs("call-end",{callId:started.id},C,404);
 await callAs("block",{handle:"member-a"},B);
 await callAs("call-state",{callId:started.id},A,404);
 await callAs("call-signals",{callId:started.id},B,404);
 assert.equal(callDb.raw.prepare("SELECT count(*) AS n FROM community_call_signals WHERE call_id=?").get(started.id).n,0);
 await callAs("unblock",{handle:"member-a"},B);
 await callAs("friend-request",{handle:"member-a"},B,201);
 await callAs("friend-accept",{handle:"member-b"},A);
 const expired=(await callAs("call-start",{handle:"member-a",kind:"audio",consent:true},B,201)).data.call;
 callDb.raw.prepare("UPDATE community_calls SET expires_at=? WHERE id=?").run(Math.floor(Date.now()/1000)-1,expired.id);
 await callAs("call-accept",{callId:expired.id,consent:true},A,404);
 assert.equal((await callAs("call-inbox",{},A)).data.calls.length,0);
 const declined=(await callAs("call-start",{handle:"member-a",kind:"audio",consent:true},B,201)).data.call;
 await callAs("call-decline",{callId:declined.id},A);
 await callAs("call-state",{callId:declined.id},B,404);
 const ended=(await callAs("call-start",{handle:"member-a",kind:"audio",consent:true},B,201)).data.call;
 await callAs("call-accept",{callId:ended.id,consent:true},A);
 await callAs("call-end",{callId:ended.id},B);
 await callAs("call-state",{callId:ended.id},A,404);
 const revoked=(await callAs("call-start",{handle:"member-a",kind:"audio",consent:true},B,201)).data.call;
 await callAs("call-accept",{callId:revoked.id,consent:true},A);
 await callAs("call-preferences",{allowed:false},B);
 await callAs("call-state",{callId:revoked.id},A,404);
});
