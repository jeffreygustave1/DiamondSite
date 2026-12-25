/* Dedicated renewable grant remains bounded by the actual issuer session.
 * No browser token or cached display identity is a credential. All token
 * material is encrypted in the Site BFF table. One CAS refresh lease per
 * session prevents concurrent browser tabs from reusing a rotated token. */
export const PROFILE_MAX_ABSOLUTE=7*86400,PROFILE_IDLE=72*3600,PROFILE_MAX_ACCESS=600;
export const RENEWAL_SCOPE='openid profile profile_photo:write offline_access';
export const exactScope=(value,renewable)=>{
 const a=String(value||'').split(/ +/),expected=(renewable?RENEWAL_SCOPE:'openid profile profile_photo:write').split(' ');
 return a.length===expected.length&&new Set(a).size===a.length&&expected.every(x=>a.includes(x));
};
export const opaque=v=>typeof v==='string'&&/^[A-Za-z]{32}$/.test(v);
const now=()=>Math.floor(Date.now()/1000);
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export class AuthorityUnavailable extends Error{}
function absolute(proof,t,prior=Infinity){
 const value=proof?.absoluteExpiresAt;
 if(!Number.isSafeInteger(value)||value<=t*1000||proof?.renewable!==true)return null;
 return Math.min(Math.floor(value/1000),t+PROFILE_MAX_ABSOLUTE,prior);
}
export function createProfileRenewal({env,seal,open,digest,random,issuer,client,readJSON,clock=now,wait=sleep}){
 const db=env.SITEPROFILE_AUTH_DB,enabled=env.SITEPROFILE_RENEWAL_ENABLED==='true';
 async function row(digest){return q(db,'SELECT subject,sealed,expires_at,access_expires_at,absolute_expires_at,refresh_sealed,refresh_lock,refresh_lock_until FROM siteprofile_session WHERE digest=? AND expires_at>?',digest,clock()).first();}
 async function revokeToken(token,kind){
  if(!opaque(token))return false;
  try{const r=await issuer('revoke',{method:'POST',headers:{authorization:'Bearer '+token,'x-diamond-token-kind':kind}});return r.ok&&(await readJSON(r,256)).ok===true;}catch{return false;}
 }
 async function revokeRow(session){
  if(!session)return true;
  let token='',kind=session.refresh_sealed?'refresh':'access';
  try{token=session.refresh_sealed?await open(env,session.digest+'\0refresh',session.refresh_sealed):await open(env,session.digest,session.sealed);}catch{}
  // Delete exact local session even if the provider is temporarily unavailable;
  // the old encrypted credentials cannot be reused from the BFF afterward.
  await q(db,'DELETE FROM siteprofile_session WHERE digest=?',session.digest).run();
  return revokeToken(token,kind);
 }
 // A proof can be in flight while another tab rotates the access token.
 // Only an exact, unlocked row still holding the denied credentials may be
 // deleted. Never let denial of a superseded access token revoke the latest
 // grant family. Explicit logout is deliberately separate.
 async function denyCurrent(session,{expiredLease=false}={}){
  if(!session)return true;
  if(expiredLease&&(!session.refresh_lock||!Number.isSafeInteger(session.refresh_lock_until)||session.refresh_lock_until>clock()))return false;
  const removed=expiredLease
   ?await q(db,'DELETE FROM siteprofile_session WHERE digest=? AND sealed=? AND refresh_sealed IS ? AND refresh_lock=? AND refresh_lock_until=? AND refresh_lock_until<=? RETURNING subject',session.digest,session.sealed,session.refresh_sealed??null,session.refresh_lock,session.refresh_lock_until,clock()).first()
   :await q(db,'DELETE FROM siteprofile_session WHERE digest=? AND sealed=? AND refresh_sealed IS ? AND refresh_lock IS NULL RETURNING subject',session.digest,session.sealed,session.refresh_sealed??null).first();
  if(!removed)return !(await row(session.digest));
  let token='',kind=session.refresh_sealed?'refresh':'access';
  try{token=session.refresh_sealed?await open(env,session.digest+'\0refresh',session.refresh_sealed):await open(env,session.digest,session.sealed);}catch{}
  await revokeToken(token,kind);
  return true;
 }
 async function initial(tokens,proof,subject,digestValue,t=clock()){
  const access=Number(tokens.expires_in);
  if(!opaque(tokens.access_token)||!Number.isSafeInteger(access)||access<1||access>PROFILE_MAX_ACCESS)return null;
  const sealed=await seal(env,digestValue,tokens.access_token);
  const renewable=enabled&&opaque(tokens.refresh_token)&&exactScope(tokens.scope,true);
  if(!renewable){if(!exactScope(tokens.scope,false)||tokens.refresh_token)return null;return {sealed,refresh:null,accessExpires:t+access,absoluteExpires:null,expires:t+access,cookieTtl:access};}
  const expires=absolute(proof,t);if(!expires||proof.sub!==subject)return null;
  return {sealed,refresh:await seal(env,digestValue+'\0refresh',tokens.refresh_token),accessExpires:Math.min(t+access,expires),absoluteExpires:expires,expires:Math.min(expires,t+PROFILE_IDLE),cookieTtl:expires-t};
 }
 async function proofFor(token,subject){
  try{
   const r=await issuer('account',{headers:{accept:'application/json',authorization:'Bearer '+token}});
   if(r.status===401||r.status===403)return null;if(!r.ok)throw new AuthorityUnavailable('Issuer proof unavailable');
   const p=await readJSON(r,4096);return p?.authenticated===true&&p.sub===subject?p:null;
  }catch{throw new AuthorityUnavailable('Issuer proof unavailable');}
 }
 async function invalidate(session,extraToken){
  if(extraToken)await revokeToken(extraToken,'refresh');
  await revokeRow(session);return null;
 }
 async function resolve(digestValue,attempt=0){
  if(attempt>2)throw new AuthorityUnavailable('Refresh in progress');
  let s=await row(digestValue);if(!s)return null;s={...s,digest:digestValue};
  const t=clock(),accessExpires=s.access_expires_at||s.expires_at;
  if(accessExpires>t+30||!s.refresh_sealed&&accessExpires>t){
   return {...s,token:await open(env,digestValue,s.sealed)};
  }
  if(!s.refresh_sealed||!enabled||!Number.isSafeInteger(s.absolute_expires_at)||s.absolute_expires_at<=t)return null;
  if(s.refresh_lock){
   // Wait only for the single owner, never retry an in-flight or uncertain
   // refresh token. A stale lease may mean the prior token rotated before
   // the response was lost; revoke that exact family rather than replay.
   if(s.refresh_lock_until<=t){if(await denyCurrent(s,{expiredLease:true}))return null;return resolve(digestValue,attempt+1);}
   for(const delay of [100,200,300,400,500]){
    await wait(delay);const next=await row(digestValue);if(!next)return null;
    if(!next.refresh_lock&&next.access_expires_at>clock())return {...next,digest:digestValue,token:await open(env,digestValue,next.sealed)};
   }
   throw new AuthorityUnavailable('Refresh in progress');
  }
  const lock=random(),until=t+30;
  const claim=await q(db,'UPDATE siteprofile_session SET refresh_lock=?,refresh_lock_until=? WHERE digest=? AND refresh_lock IS NULL AND refresh_sealed=? AND access_expires_at<=? AND expires_at>? RETURNING subject',lock,until,digestValue,s.refresh_sealed,t+30,t).first();
  if(!claim)return resolve(digestValue,attempt+1);
  let rotated=null;
  try{
   const prior=await open(env,digestValue+'\0refresh',s.refresh_sealed);if(!opaque(prior))return invalidate(s);
   const response=await issuer('token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},body:new URLSearchParams({grant_type:'refresh_token',client_id:client,refresh_token:prior,scope:RENEWAL_SCOPE})});
   if(!response.ok)return invalidate(s);
   const tokens=await readJSON(response,32768);rotated=tokens.refresh_token;
   if(!opaque(rotated)||rotated===prior||!opaque(tokens.access_token)||String(tokens.token_type).toLowerCase()!=='bearer'||!exactScope(tokens.scope,true)||!Number.isSafeInteger(tokens.expires_in)||tokens.expires_in<1||tokens.expires_in>PROFILE_MAX_ACCESS)return invalidate(s,rotated);
   // Rotation has already succeeded; retry only the read-only proof,
   // never the consumed refresh token. Bound transient recovery to two
   // additional attempts within the existing CAS lease.
   let proof;
   for(let attempt=0;attempt<3;attempt++){
    try{proof=await proofFor(tokens.access_token,s.subject);break;}catch(error){if(!(error instanceof AuthorityUnavailable)||attempt===2)throw error;await wait(250*(attempt+1));}
   }
   if(!proof)return invalidate(s,rotated);
   const time=clock(),abs=absolute(proof,time,s.absolute_expires_at);if(!abs||abs<=time)return invalidate(s,rotated);
   const nextAccess=Math.min(time+tokens.expires_in,abs),expires=Math.min(abs,time+PROFILE_IDLE),newSealed=await seal(env,digestValue,tokens.access_token),newRefresh=await seal(env,digestValue+'\0refresh',rotated);
   const updates=await q(db,'UPDATE siteprofile_session SET sealed=?,refresh_sealed=?,access_expires_at=?,absolute_expires_at=?,expires_at=?,refresh_lock=NULL,refresh_lock_until=NULL WHERE digest=? AND subject=? AND refresh_lock=? AND refresh_sealed=? AND expires_at>? RETURNING subject',newSealed,newRefresh,nextAccess,abs,expires,digestValue,s.subject,lock,s.refresh_sealed,time).first();
   if(!updates)return invalidate(s,rotated);
   return {...s,sealed:newSealed,token:tokens.access_token,access_expires_at:nextAccess,absolute_expires_at:abs,expires_at:expires,refresh_lock:null,refresh_lock_until:null,refresh_sealed:newRefresh};
  }catch{
   // Uncertain rotation cannot be retried with the prior token. Revoke its
   // family, fail closed, and require a normal reconnect rather than replay.
   return invalidate(s,rotated);
  }
 }
 async function touch(session,proof){
  if(!session?.refresh_sealed||proof?.renewable!==true)return session.expires_at;
  const t=clock(),abs=absolute(proof,t,session.absolute_expires_at);if(!abs)return session.expires_at;
  const expires=Math.min(abs,t+PROFILE_IDLE);
  if(abs<session.absolute_expires_at){const updated=await q(db,'UPDATE siteprofile_session SET absolute_expires_at=?,expires_at=MIN(expires_at,?) WHERE digest=? AND absolute_expires_at=? AND refresh_lock IS NULL',abs,expires,session.digest,session.absolute_expires_at).run();if(updated.meta?.changes===1)return Math.min(session.expires_at,expires);}
  // Avoid writes on every poll; extend only when at least one hour is needed.
  if(expires>session.expires_at+3600){const changed=await q(db,'UPDATE siteprofile_session SET expires_at=? WHERE digest=? AND expires_at>? AND expires_at<? AND absolute_expires_at=? AND refresh_lock IS NULL',expires,session.digest,t,expires,session.absolute_expires_at).run();if(changed.meta?.changes===1)return expires;}
  return session.expires_at;
 }
 return {enabled,initial,resolve,proofFor,revokeRow,denyCurrent,touch};
}
