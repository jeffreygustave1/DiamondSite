import * as P from './_site_chat_embed_protocol.mjs';
const q=(e,s,...a)=>P.bind(e.SITE_CHAT_EMBED_DB,s,...a),now=()=>Date.now();
export const schemaReady=e=>e.SITE_CHAT_EMBED_RENEWAL_SCHEMA_READY==='yes';
export const renewalEnabled=e=>e.SITE_CHAT_EMBED_RENEWAL_ENABLED==='yes'&&schemaReady(e);
const safeBlob=s=>typeof s==='string'&&s.length>0&&s.length<=2000;
export function workspaceValue(b,scope){
 if(!b||!safeBlob(b.grant)||!Number.isSafeInteger(b.expiresAt)||b.expiresAt<=now()||b.expiresAt>now()+P.SESSION_TTL)return null;
 if(scope===P.SCOPE)return b.renewal===undefined&&b.revocation===undefined&&b.absoluteExpiresAt===undefined?{grant:b.grant,accessExpiresAt:b.expiresAt,expires:b.expiresAt}:null;
 if(scope!==P.RENEW_SCOPE||!safeBlob(b.renewal)||!safeBlob(b.revocation)||!Number.isSafeInteger(b.absoluteExpiresAt)||b.absoluteExpiresAt<b.expiresAt||b.absoluteExpiresAt>now()+P.LINK_TTL)return null;
 return {grant:b.grant,renewal:b.renewal,revocation:b.revocation,accessExpiresAt:b.expiresAt,expires:b.absoluteExpiresAt,renewedAt:now()};
}
export async function readWorkspace(e,id){
 const fields=schemaReady(e)?'sealed,expires,revision,lease,lease_until,renewal_attempt':'sealed,expires';
 const r=await q(e,'SELECT '+fields+' FROM site_chat_embed_workspace WHERE id=? AND expires>?',id,now()).first();
 if(!r)return null;
 try{
  const v=await P.open(e.SITE_CHAT_EMBED_SEAL_KEY,['workspace',id],r.sealed);
  if(!safeBlob(v.grant))return null;
  if(v.renewal!==undefined&&(!safeBlob(v.renewal)||!safeBlob(v.revocation)||!Number.isSafeInteger(v.accessExpiresAt)||v.expires!==r.expires||v.accessExpiresAt>r.expires))return null;
  return {id,grant:v.grant,renewal:v.renewal,revocation:v.revocation,accessExpiresAt:v.accessExpiresAt??r.expires,expires:r.expires,renewedAt:v.renewedAt??0,revision:r.revision??0,lease:r.lease,leaseUntil:r.lease_until,attempt:r.renewal_attempt};
 }catch{return null}
}
export async function writeWorkspace(e,id,value){
 const sealed=await P.seal(e.SITE_CHAT_EMBED_SEAL_KEY,['workspace',id],value);
 await q(e,'INSERT INTO site_chat_embed_workspace(id,sealed,expires) VALUES(?,?,?)',id,sealed,value.expires).run();
}
export const due=w=>!!w.renewal&&w.accessExpiresAt<w.expires&&(w.accessExpiresAt<=now()||(w.accessExpiresAt<=now()+P.RENEW_THRESHOLD&&w.renewedAt<=now()-P.RENEW_THRESHOLD));
const state=(status,w=null)=>({status,w});
export async function renewWorkspace(e,w,priv){
 if(!w.renewal||!due(w))return state(200,w);
 if(!renewalEnabled(e))return state(503);
 const gate=await P.ingress(e,'site-renew');if(gate!==204)return state(gate);
 const lease=P.random(),attempt=P.random(),t=now();
 // Lease protects the local sealed proof. Existing attempt survives a lost
 // response/retry; a completed rotation clears it in the same CAS.
 const locked=await q(e,'UPDATE site_chat_embed_workspace SET lease=?,lease_until=?,renewal_attempt=COALESCE(renewal_attempt,?) WHERE id=? AND revision=? AND expires>? AND (lease_until IS NULL OR lease_until<=?) RETURNING renewal_attempt',lease,t+15000,attempt,w.id,w.revision,t,t).first();
 if(!locked){const latest=await readWorkspace(e,w.id);return latest&&!due(latest)?state(200,latest):state(503)}
 const release=()=>q(e,'UPDATE site_chat_embed_workspace SET lease=NULL,lease_until=NULL WHERE id=? AND revision=? AND lease=?',w.id,w.revision,lease).run();
 try{
  const r=await priv(e,'renew',{renewal:w.renewal,attempt:locked.renewal_attempt});
  if(r.status===401){const deleted=await q(e,'DELETE FROM site_chat_embed_workspace WHERE id=? AND revision=? AND lease=? RETURNING id',w.id,w.revision,lease).first();return state(deleted?401:503)}
  if(!r.ok){await release();return state(r.status===429?429:503)}
  const value=workspaceValue(await r.json(),P.RENEW_SCOPE);
  if(!value||value.expires!==w.expires||value.renewal===w.renewal){await release();return state(503)}
  const sealed=await P.seal(e.SITE_CHAT_EMBED_SEAL_KEY,['workspace',w.id],value);
  const changed=await q(e,'UPDATE site_chat_embed_workspace SET sealed=?,revision=revision+1,lease=NULL,lease_until=NULL,renewal_attempt=NULL WHERE id=? AND revision=? AND lease=? AND expires>? RETURNING revision',sealed,w.id,w.revision,lease,now()).first();
  if(!changed){const latest=await readWorkspace(e,w.id);return latest&&!due(latest)?state(200,latest):state(503)}
  return state(200,{...value,id:w.id,revision:changed.revision});
 }catch{await release().catch(()=>{});return state(503)}
}
export async function deleteWorkspace(e,w){
 const deleted=await (schemaReady(e)?q(e,'DELETE FROM site_chat_embed_workspace WHERE id=? AND revision=? RETURNING id',w.id,w.revision):q(e,'DELETE FROM site_chat_embed_workspace WHERE id=? RETURNING id',w.id)).first();
 return !!deleted;
}
// Transactionally remove browser workspace and keep only encrypted remote
// revoke capability. Any racing renewal uses the same approved link and is
// revoked by either old or current proof. No browser cookies survive.
export async function detachWorkspace(e,id,priv){
 const w=await readWorkspace(e,id);
 if(!w?.revocation||!schemaReady(e)){await q(e,'DELETE FROM site_chat_embed_workspace WHERE id=?',id).run();return true}
 const sealed=await P.seal(e.SITE_CHAT_EMBED_SEAL_KEY,['revocation',id],{revocation:w.revocation});
 await e.SITE_CHAT_EMBED_DB.batch([
  q(e,'INSERT INTO site_chat_embed_revoke(id,sealed,expires) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING',id,sealed,w.expires),
  q(e,'DELETE FROM site_chat_embed_workspace WHERE id=?',id)
 ]);
 return flushRevoke(e,id,priv);
}
export async function flushRevoke(e,id,priv){
 if(!schemaReady(e))return false;
 try{
  const row=await q(e,'SELECT sealed,expires FROM site_chat_embed_revoke WHERE id=? AND expires>?',id,now()).first();
  if(!row)return true;
  const w=await P.open(e.SITE_CHAT_EMBED_SEAL_KEY,['revocation',id],row.sealed);
  if(!safeBlob(w.revocation)||Object.keys(w).join(',')!=='revocation')return false;
  const r=await priv(e,'revoke',{revocation:w.revocation});
  if(r.ok||r.status===401){await q(e,'DELETE FROM site_chat_embed_revoke WHERE id=?',id).run();return true}
 }catch{}
 return false;
}
export async function pruneRenewable(e,t,priv){
 if(!schemaReady(e))return;
 await q(e,'DELETE FROM site_chat_embed_revoke WHERE id IN (SELECT id FROM site_chat_embed_revoke WHERE expires<=? ORDER BY expires LIMIT 50)',t).run();
 // Bounded retries reserved in signed hourly maintenance; no browser request
 // can trigger the outbox batch. The relay applies a separate revoke cap.
 if(renewalEnabled(e)){
  const rows=await q(e,'SELECT id FROM site_chat_embed_revoke WHERE expires>? ORDER BY expires LIMIT 5',t).all();
  for(const row of rows.results??[])await flushRevoke(e,row.id,priv);
 }
}
