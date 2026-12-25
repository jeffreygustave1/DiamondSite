// Owner-authenticated Community-only erasure; never deletes DIAMOND identity.
export const ERASURE_ACTIONS=new Set(['privacy-preview','privacy-confirm','privacy-status']);
export const schemaReady=env=>env.COMMUNITY_ERASURE_SCHEMA_READY==='true';
export const erasureReady=env=>schemaReady(env)&&env.COMMUNITY_ERASURE_READY==='true';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args),first=(db,sql,...args)=>q(db,sql,...args).first();
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const response=(d,status=200)=>Response.json(d,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const statusOf=(r)=>({state:r?.state||'none',confirmedAt:r?.confirmed_at||null,completedAt:r?.completed_at||null,scope:'Community Chat only'});
export const tombstone=async(db,uid)=>first(db,"SELECT state,confirmed_at,completed_at FROM community_erasure_requests WHERE account_id=?1 AND state!='preview'",uid);
const count=async(db,sql,uid)=>Number((await first(db,"SELECT count(*) AS n FROM ("+sql+" LIMIT 101)",uid)).n);
const EVIDENCE="NOT EXISTS(SELECT 1 FROM community_reports r WHERE r.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM community_public_feed f JOIN community_public_reports r ON r.feed_id=f.id WHERE f.member_message_id=m.id)";
export async function privacyAction({db,env,uid,body,action,t=Math.floor(Date.now()/1000)}){
 if(!schemaReady(env)||action!=='privacy-status'&&!erasureReady(env))return response({error:'Community erasure is not available.'},404);
 const current=await first(db,"SELECT state,confirmed_at,completed_at FROM community_erasure_requests WHERE account_id=?1",uid);
 if(action==='privacy-status'||current&&current.state!=='preview')return response(statusOf(current));
 if(action==='privacy-preview'){
  if(!await first(db,"SELECT 1 FROM community_members WHERE account_id=?1",uid))return response({error:'No Community profile exists.'},404);
  const token=random(),digest=await hash(token),alias='erased-'+random().slice(0,24);
  const issued=await first(db,"INSERT INTO community_erasure_requests(account_id,state,token_hash,preview_expires_at,alias,created_at) VALUES(?1,'preview',?2,?3,?4,?5) ON CONFLICT(account_id) DO UPDATE SET token_hash=excluded.token_hash,preview_expires_at=excluded.preview_expires_at,alias=excluded.alias,created_at=excluded.created_at WHERE state='preview' RETURNING state",uid,digest,t+300,alias,t);
  if(!issued)return response(statusOf(await tombstone(db,uid)),409);
  const counts={authoredMessages:await count(db,"SELECT id FROM community_messages WHERE sender=?1",uid),relationships:await count(db,"SELECT rowid FROM community_friendships WHERE lo=?1 OR hi=?1",uid),receivedMessagesPreserved:await count(db,"SELECT id FROM community_messages WHERE recipient=?1",uid)};
  return response({state:'preview',confirmationToken:token,expiresAt:t+300,counts,maxCount:101,scope:'Community Chat only. Your authored messages become inaccessible, your profile is anonymized, friendships and call data are removed. Other members’ authored messages and previously reported evidence remain until normal retention. Your DIAMOND ID, Cloud Mail and other services are unchanged.'});
 }
 if(action!=='privacy-confirm'||body.confirm!=='ERASE COMMUNITY'||!/^[a-f0-9]{64}$/.test(body.confirmationToken||''))return response({error:'Explicit Community-only confirmation required.'},400);
 const digest=await hash(body.confirmationToken);
 const row=await first(db,"UPDATE community_erasure_requests SET state='pending',token_hash=NULL,preview_expires_at=NULL,confirmed_at=?3 WHERE account_id=?1 AND state='preview' AND token_hash=?2 AND preview_expires_at>?3 RETURNING state,confirmed_at,completed_at",uid,digest,t);
 if(row)return response(statusOf(row),202);
 const completed=await tombstone(db,uid);
 return completed?response(statusOf(completed)):response({error:'Preview expired or replaced. Start a new preview.'},409);
}
export async function purgeErasure(db,t){
 if(!db||!Number.isSafeInteger(t)||t<=0)throw Error('Invalid erasure retention binding');
 const rows=(await q(db,"SELECT account_id,scan_after,messages_done FROM community_erasure_requests WHERE state='pending' ORDER BY confirmed_at,account_id LIMIT 2").all()).results||[];
 for(const {account_id:id,scan_after,messages_done} of rows){
  // Bounded, idempotent; existing peer-authored content and safety evidence are retained.
  const page=messages_done?[]:(await q(db,"SELECT id FROM community_messages WHERE sender=?1 AND id>?2 ORDER BY id LIMIT 100",id,scan_after).all()).results||[];
  const end=page.length?page[page.length-1].id:scan_after;
  await db.batch([
   q(db,"DELETE FROM community_messages AS m WHERE m.sender=?1 AND m.id>?2 AND m.id<=?3 AND "+EVIDENCE,id,scan_after,end),
   q(db,"UPDATE community_erasure_requests SET scan_after=max(scan_after,?2),messages_done=max(messages_done,?3) WHERE account_id=?1 AND state='pending'",id,end,Number(page.length<100)),
   q(db,"DELETE FROM community_friendships WHERE rowid IN (SELECT rowid FROM community_friendships WHERE lo=?1 OR hi=?1 LIMIT 100)",id),
   q(db,"DELETE FROM community_blocks WHERE rowid IN (SELECT rowid FROM community_blocks WHERE blocker=?1 LIMIT 100)",id),
   q(db,"DELETE FROM community_public_blocks WHERE rowid IN (SELECT rowid FROM community_public_blocks WHERE blocker_kind='member' AND blocker_id=?1 LIMIT 100)",id),
   q(db,"DELETE FROM community_sessions WHERE token_hash IN (SELECT token_hash FROM community_sessions WHERE account_id=?1 LIMIT 100)",id),
   q(db,"DELETE FROM community_rate WHERE rowid IN (SELECT rowid FROM community_rate WHERE account_id=?1 LIMIT 100)",id),
   q(db,"DELETE FROM community_call_signals WHERE id IN (SELECT s.id FROM community_call_signals s JOIN community_calls c ON c.id=s.call_id WHERE c.caller=?1 OR c.callee=?1 LIMIT 100)",id),
   q(db,"DELETE FROM community_calls WHERE id IN (SELECT c.id FROM community_calls c WHERE (c.caller=?1 OR c.callee=?1) AND NOT EXISTS(SELECT 1 FROM community_call_signals s WHERE s.call_id=c.id) LIMIT 100)",id),
   q(db,"DELETE FROM community_call_preferences WHERE account_id=?1",id)
  ]);
  await q(db,"UPDATE community_erasure_requests SET state='complete',completed_at=?2 WHERE account_id=?1 AND state='pending' AND messages_done=1 AND NOT EXISTS(SELECT 1 FROM community_friendships WHERE lo=?1 OR hi=?1) AND NOT EXISTS(SELECT 1 FROM community_blocks WHERE blocker=?1) AND NOT EXISTS(SELECT 1 FROM community_public_blocks WHERE blocker_kind='member' AND blocker_id=?1) AND NOT EXISTS(SELECT 1 FROM community_sessions WHERE account_id=?1) AND NOT EXISTS(SELECT 1 FROM community_rate WHERE account_id=?1) AND NOT EXISTS(SELECT 1 FROM community_calls WHERE caller=?1 OR callee=?1) AND NOT EXISTS(SELECT 1 FROM community_call_preferences WHERE account_id=?1)",id,t).run();
 }
 // No confirmed tombstone expires. Expired previews contain only temporary owner digest/nonce hash.
 await q(db,"DELETE FROM community_erasure_requests WHERE account_id IN (SELECT account_id FROM community_erasure_requests WHERE state='preview' AND preview_expires_at<=?1 LIMIT 100)",t).run();
}
