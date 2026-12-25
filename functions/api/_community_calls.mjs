import {memberNotPublicBlocked} from "./_community_private.mjs";
// Member call signaling only. No media recording, device access or Apple FaceTime API.
const json=(value,status=200)=>Response.json(value,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
const fail=(error,status=400)=>json({error},status);
const now=()=>Math.floor(Date.now()/1000);
const stmt=(db,sql,...args)=>db.prepare(sql).bind(...args);
const first=(db,sql,...args)=>stmt(db,sql,...args).first();
const all=async(db,sql,...args)=>(await stmt(db,sql,...args).all()).results||[];
const run=(db,sql,...args)=>stmt(db,sql,...args).run();
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const handle=/^[a-z0-9._-]{3,32}$/i;
const activeStates="('ringing','accepted')";
const enabled=env=>env.COMMUNITY_CALL_SIGNALING_ENABLED==="true"&&env.COMMUNITY_CALL_MEDIA_READY==="true";
const eligible=(a,b)=>[
 "EXISTS(SELECT 1 FROM community_members m JOIN community_call_preferences p ON p.account_id=m.account_id WHERE m.account_id="+a+" AND m.dm_allowed=1 AND p.allowed=1)",
 "EXISTS(SELECT 1 FROM community_members m JOIN community_call_preferences p ON p.account_id=m.account_id WHERE m.account_id="+b+" AND m.dm_allowed=1 AND p.allowed=1)",
 "EXISTS(SELECT 1 FROM community_friendships f WHERE f.lo=min("+a+","+b+") AND f.hi=max("+a+","+b+") AND f.status='accepted')",
 "NOT EXISTS(SELECT 1 FROM community_blocks b WHERE (b.blocker="+a+" AND b.blocked="+b+") OR (b.blocker="+b+" AND b.blocked="+a+"))",memberNotPublicBlocked(a,b)
].join(" AND ");
const participant=(id)=>"(c.caller="+id+" OR c.callee="+id+")";
const validString=(v,min,max)=>typeof v==="string"&&v.length>=min&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(v);
function signalPayload(kind,payload){
 if(!payload||typeof payload!=="object"||Array.isArray(payload))return null;
 if(kind==="offer"||kind==="answer"){
  if(payload.type!==kind||!validString(payload.sdp,3,6000)||!/^v=0(?:\r?\n)/.test(payload.sdp))return null;
  return JSON.stringify({type:kind,sdp:payload.sdp});
 }
 if(kind==="candidate"){
  if(!validString(payload.candidate,9,1024)||!/^candidate:/i.test(payload.candidate)||/[\r\n]/.test(payload.candidate))return null;
  if(payload.sdpMid!==null&&!(typeof payload.sdpMid==="string"&&payload.sdpMid.length<=64))return null;
  if(payload.sdpMLineIndex!==null&&!(Number.isInteger(payload.sdpMLineIndex)&&payload.sdpMLineIndex>=0&&payload.sdpMLineIndex<32))return null;
  if(payload.sdpMid===null&&payload.sdpMLineIndex===null)return null;
  const value={candidate:payload.candidate,sdpMid:payload.sdpMid,sdpMLineIndex:payload.sdpMLineIndex};
  if(typeof payload.usernameFragment==="string"&&payload.usernameFragment.length<=128)value.usernameFragment=payload.usernameFragment;
  return JSON.stringify(value);
 }
 return null;
}
async function rate(db,uid,key,limit){
 const bucket=Math.floor(now()/60);
 return Boolean(await first(db,"INSERT INTO community_rate(account_id,action,bucket,count) VALUES(?1,?2,?3,1) ON CONFLICT(account_id,action,bucket) DO UPDATE SET count=count+1 WHERE count<?4 RETURNING count",uid,key,bucket,limit));
}
// Call raw connection metadata is never logged. Expired or closed rows are inaccessible
// immediately; physical deletion needs scheduled pruning verified before production.
async function prune(db){
 const t=now();
 await db.batch([
  stmt(db,"DELETE FROM community_call_signals WHERE id IN (SELECT id FROM community_call_signals WHERE expires_at<=?1 LIMIT 200)",t),
  stmt(db,"DELETE FROM community_calls WHERE id IN (SELECT id FROM community_calls WHERE expires_at<=?1 LIMIT 100)",t)
 ]);
}
export async function revokePeerCalls(db,uid,peer=null){
 // Stop signaling on consent revocation; client must close media when status is denied.
 if(peer){
  await db.batch([
   stmt(db,"UPDATE community_calls SET state='ended',expires_at=?3,updated_at=?3 WHERE ((caller=?1 AND callee=?2) OR (caller=?2 AND callee=?1)) AND state IN ('ringing','accepted')",uid,peer,now()),
   stmt(db,"DELETE FROM community_call_signals WHERE call_id IN (SELECT id FROM community_calls WHERE ((caller=?1 AND callee=?2) OR (caller=?2 AND callee=?1)) AND state='ended')",uid,peer)
  ]);
 }else{
  await db.batch([
   stmt(db,"UPDATE community_calls SET state='ended',expires_at=?2,updated_at=?2 WHERE (caller=?1 OR callee=?1) AND state IN ('ringing','accepted')",uid,now()),
   stmt(db,"DELETE FROM community_call_signals WHERE call_id IN (SELECT id FROM community_calls WHERE (caller=?1 OR callee=?1) AND state='ended')",uid)
  ]);
 }
}
export async function callAction(db,env,uid,body){
 const action=body.action;
 if(action==="call-capabilities")return json({signalingEnabled:enabled(env),mediaConfigured:false,available:false,notice:"Peer audio/video calling is staged. Device consent, reviewed STUN/TURN relay, media client and end-to-end testing are not complete."});
 // A sandbox may turn on both flags to exercise signaling with synthetic participants.
 // Real UI stays disabled until a distinct reviewed media capability is implemented.
 if(!enabled(env))return fail("Member calling is not enabled.",503);
 const t=now();
 if(action==="call-preferences"){
  if(typeof body.allowed!=="boolean"||(body.allowed&&body.consent!==true))return fail("Choose whether to receive member call requests.");
  if(!await rate(db,uid,"call-preferences",5))return fail("Too many preference changes.",429);
  await run(db,"INSERT INTO community_call_preferences(account_id,allowed,updated_at) VALUES(?1,?2,?3) ON CONFLICT(account_id) DO UPDATE SET allowed=excluded.allowed,updated_at=excluded.updated_at",uid,Number(body.allowed),t);
  if(!body.allowed)await revokePeerCalls(db,uid);
  return json({allowed:body.allowed});
 }
 if(action==="call-prune"){
  if(!String(env.COMMUNITY_MODERATOR_ACCOUNTS||"").split(",").map(v=>v.trim()).includes(uid))return fail("Not authorized.",403);
  await prune(db);return json({ok:true});
 }
 if(action==="call-start"){
  if(!["audio","video"].includes(body.kind)||body.consent!==true||typeof body.handle!=="string"||!handle.test(body.handle))return fail("Choose a member and request an audio or video call.");
  if(!await rate(db,uid,"call-start",4))return fail("Call request rate limit reached.",429);
  // Opportunistic indexed cleanup; scheduled pruning is still a release gate.
  await prune(db);
  const target=await first(db,"SELECT account_id FROM community_members WHERE handle=?1 COLLATE NOCASE",body.handle);
  if(!target||uid===target.account_id)return fail("Call unavailable. Both members must allow calls and private messages, be friends, and be available.",403);
  const peer=target.account_id,id=crypto.randomUUID();
  const row=await first(db,"INSERT INTO community_calls(id,caller,callee,kind,state,created_at,expires_at,updated_at) SELECT ?1,?2,?3,?4,'ringing',?5,?6,?5 WHERE "+eligible("?2","?3")+" AND NOT EXISTS(SELECT 1 FROM community_calls q WHERE q.caller IN (?2,?3) AND q.state IN "+activeStates+" AND q.expires_at>?5) AND NOT EXISTS(SELECT 1 FROM community_calls q WHERE q.callee IN (?2,?3) AND q.state IN "+activeStates+" AND q.expires_at>?5) RETURNING id,state,expires_at",id,uid,peer,body.kind,t,t+45);
  return row?json({call:row},201):fail("Call unavailable. Both members must allow calls and private messages, be friends, and be available.",403);
 }
 if(action==="call-inbox"){
  const rows=await all(db,"SELECT c.id,c.kind,c.state,c.expires_at,CASE WHEN c.caller=?1 THEN 'outgoing' ELSE 'incoming' END AS direction,m.handle,m.display_name FROM community_calls c JOIN community_members m ON m.account_id=CASE WHEN c.caller=?1 THEN c.callee ELSE c.caller END WHERE "+participant("?1")+" AND c.state IN "+activeStates+" AND c.expires_at>?2 AND "+eligible("c.caller","c.callee")+" ORDER BY c.created_at DESC LIMIT 10",uid,t);
  return json({calls:rows});
 }
 if(typeof body.callId!=="string"||!uuid.test(body.callId))return fail("Invalid call identifier.");
 const id=body.callId;
 if(action==="call-accept"){
  if(body.consent!==true)return fail("Accept the call explicitly.");
  const row=await first(db,"UPDATE community_calls AS c SET state='accepted',updated_at=?3,expires_at=?4 WHERE c.id=?1 AND c.callee=?2 AND c.state='ringing' AND c.expires_at>?3 AND "+eligible("c.caller","c.callee")+" RETURNING id,state,expires_at",id,uid,t,t+600);
  return row?json({call:row}):fail("Call unavailable or expired.",404);
 }
 if(action==="call-decline"||action==="call-end"){
  const recipientOnly=action==="call-decline",state=recipientOnly?"declined":"ended";
  const allowed=recipientOnly?"c.callee=?2 AND c.state='ringing'":participant("?2")+" AND c.state IN "+activeStates;
  const row=await first(db,"UPDATE community_calls AS c SET state=?3,updated_at=?4,expires_at=?4 WHERE c.id=?1 AND "+allowed+" RETURNING id,state",id,uid,state,t);
  if(!row)return fail("Call unavailable.",404);
  await run(db,"DELETE FROM community_call_signals WHERE call_id=?1",id);
  return json({call:row});
 }
 if(action==="call-state"){
  const row=await first(db,"SELECT c.id,c.kind,c.state,c.expires_at,CASE WHEN c.caller=?2 THEN 'outgoing' ELSE 'incoming' END AS direction FROM community_calls c WHERE c.id=?1 AND "+participant("?2")+" AND c.expires_at>?3 AND c.state IN "+activeStates+" AND "+eligible("c.caller","c.callee"),id,uid,t);
  return row?json({call:row}):fail("Call unavailable or expired.",404);
 }
 if(action==="call-signal"){
  const kind=body.kind,payload=signalPayload(kind,body.payload);
  if(!payload)return fail("Invalid signaling payload.");
  if(!await rate(db,uid,"call-signal",80))return fail("Signaling rate limit reached.",429);
  const direction=kind==="offer"?"c.caller=?2":kind==="answer"?"c.callee=?2":participant("?2");
  const prerequisites=kind==="answer"?" AND EXISTS(SELECT 1 FROM community_call_signals s WHERE s.call_id=c.id AND s.kind='offer')":"";
  let row;
  try{
   row=await first(db,"INSERT INTO community_call_signals(call_id,sender,kind,payload,created_at,expires_at) SELECT c.id,?2,?3,?4,?5,min(c.expires_at,?6) FROM community_calls c WHERE c.id=?1 AND "+direction+" AND c.state='accepted' AND c.expires_at>?5 AND "+eligible("c.caller","c.callee")+prerequisites+" AND (SELECT count(*) FROM community_call_signals s WHERE s.call_id=c.id)<120 RETURNING id",id,uid,kind,payload,t,t+90);
  }catch{return fail("Signaling unavailable or duplicate.",409);}
  return row?json({id:row.id},201):fail("Call unavailable or not accepted.",403);
 }
 if(action==="call-signals"){
  const after=Number.isSafeInteger(body.after)&&body.after>=0?body.after:0;
  // Return only the other participant's active signals. Never broadcast SDP/ICE.
  const call=await first(db,"SELECT c.id FROM community_calls c WHERE c.id=?1 AND "+participant("?2")+" AND c.state='accepted' AND c.expires_at>?3 AND "+eligible("c.caller","c.callee"),id,uid,t);
  if(!call)return fail("Call unavailable or not accepted.",404);
  const signals=await all(db,"SELECT s.id,s.kind,s.payload FROM community_call_signals s JOIN community_calls c ON c.id=s.call_id WHERE s.call_id=?1 AND s.sender<>?2 AND s.id>?3 AND s.expires_at>?4 AND "+participant("?2")+" AND c.state='accepted' AND c.expires_at>?4 AND "+eligible("c.caller","c.callee")+" ORDER BY s.id LIMIT 50",id,uid,after,t);
  return json({signals:signals.map(s=>({id:s.id,kind:s.kind,payload:JSON.parse(s.payload)}))});
 }
 return fail("Unknown call operation.",404);
}
export const callFeatureEnabled=enabled;
