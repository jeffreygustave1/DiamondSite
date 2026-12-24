import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { communityRequest } from "../../functions/api/_community.mjs";
const schema=readFileSync(new URL("../migrations/0001_member_community.sql",import.meta.url),"utf8");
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
