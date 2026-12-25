import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createProfileRenewal,AuthorityUnavailable,RENEWAL_SCOPE} from '../functions/api/_profile_renewal.mjs';
const A='A'.repeat(32),B='B'.repeat(32),R='R'.repeat(32),N='N'.repeat(32),S='synthetic-subject',d='synthetic-digest';
function fixture(){
 const sql=new DatabaseSync(':memory:');
 for(const n of ['0001_scope_bff.sql','0002_scope_account_mode.sql','0003_durable_scope_session.sql'])sql.exec(readFileSync(new URL('../profile-photo/migrations/'+n,import.meta.url),'utf8'));
 const prepare=(text,args=[])=>({bind:(...v)=>prepare(text,v),first:()=>sql.prepare(text).get(...args)??null,run:()=>({meta:{changes:Number(sql.prepare(text).run(...args).changes)}})});
 let now=1000,failProof=0,rotations=0,revokes=0,proofs=0;
 const env={SITEPROFILE_AUTH_DB:{prepare},SITEPROFILE_RENEWAL_ENABLED:'true'};
 const proof={authenticated:true,sub:S,renewable:true,absoluteExpiresAt:7000*1000};
 const svc=createProfileRenewal({env,seal:async(e,context,token)=>token,open:async(e,context,value)=>value,digest:async v=>v,random:()=> 'lock',clock:()=>now,wait:async()=>{},client:'fixture-client',readJSON:r=>r.json(),issuer:async(kind,options)=>{
   if(kind==='token'){rotations++;assert.equal(options.body.get('refresh_token'),R);return Response.json({access_token:B,refresh_token:N,token_type:'Bearer',scope:RENEWAL_SCOPE,expires_in:600});}
   if(kind==='account'){proofs++;if(failProof>0){failProof--;return new Response(null,{status:503});}return options.headers.authorization==='Bearer '+B?Response.json(proof):new Response(null,{status:401});}
   if(kind==='revoke'){revokes++;return Response.json({ok:true});}
   throw Error('unknown');
 }});
 sql.prepare('INSERT INTO siteprofile_session(digest,subject,sealed,expires_at,access_expires_at,absolute_expires_at,refresh_sealed) VALUES(?,?,?,?,?,?,?)').run(d,S,A,7000,1100,7000,R);
 return {sql,svc,setTime:n=>now=n,failProof:n=>failProof=n,counts:()=>({rotations,revokes,proofs}),row:()=>sql.prepare('SELECT * FROM siteprofile_session WHERE digest=?').get(d)};
}
test('denial of a superseded token does not revoke another tab’s rotated session',async()=>{
 const f=fixture();try{
 const stale=await f.svc.resolve(d);assert.equal(stale.token,A);
 f.setTime(1080);const latest=await f.svc.resolve(d);assert.equal(latest.token,B);assert.equal(latest.sealed,B);
 assert.equal(await f.svc.proofFor(stale.token,S),null);
 assert.equal(await f.svc.denyCurrent(stale),false);
 assert.equal(f.row().sealed,B);assert.equal(f.counts().revokes,0);
 assert.equal((await f.svc.resolve(d)).token,B);
 assert.equal(await f.svc.denyCurrent(latest),true);assert.equal(f.row(),undefined);assert.equal(f.counts().revokes,1);
 }finally{f.sql.close();}
});
test('proof denial while another tab owns renewal cannot delete the session',async()=>{
 const f=fixture();try{
 const stale=await f.svc.resolve(d);f.sql.prepare('UPDATE siteprofile_session SET refresh_lock=?,refresh_lock_until=? WHERE digest=?').run('another-tab',1200,d);
 assert.equal(await f.svc.denyCurrent(stale),false);assert.equal(f.row().refresh_lock,'another-tab');assert.equal(f.counts().revokes,0);
 }finally{f.sql.close();}
});
test('after one rotation, transient read-only proof retries recover without replay or revoke',async()=>{
 const f=fixture();try{
 f.setTime(1080);f.failProof(2);const session=await f.svc.resolve(d);assert.equal(session.token,B);assert.deepEqual(f.counts(),{rotations:1,revokes:0,proofs:3});assert.equal(f.row().sealed,B);
 }finally{f.sql.close();}
});
test('read-only transient proof preserves the row without revoking it',async()=>{
 const f=fixture();try{f.failProof(1);await assert.rejects(f.svc.proofFor(A,S),AuthorityUnavailable);assert.equal(f.row().sealed,A);assert.equal(f.counts().revokes,0);}finally{f.sql.close();}
});

test('stale lease expiry cannot revoke a newly persisted rotation',async()=>{
 const f=fixture();try{
 f.setTime(1080);f.sql.prepare('UPDATE siteprofile_session SET refresh_lock=?,refresh_lock_until=? WHERE digest=?').run('old-owner',1079,d);
 const stale={...f.row(),digest:d};
 f.sql.prepare('UPDATE siteprofile_session SET sealed=?,refresh_sealed=?,access_expires_at=?,refresh_lock=NULL,refresh_lock_until=NULL WHERE digest=?').run(B,N,1600,d);
 assert.equal(await f.svc.denyCurrent(stale,{expiredLease:true}),false);assert.equal(f.row().sealed,B);assert.equal(f.counts().revokes,0);
 }finally{f.sql.close();}
});
test('genuine expired lease still fails closed and revokes the unconfirmed family',async()=>{
 const f=fixture();try{
 f.setTime(1080);f.sql.prepare('UPDATE siteprofile_session SET refresh_lock=?,refresh_lock_until=? WHERE digest=?').run('old-owner',1079,d);
 assert.equal(await f.svc.resolve(d),null);assert.equal(f.row(),undefined);assert.equal(f.counts().revokes,1);assert.equal(f.counts().rotations,0);
 }finally{f.sql.close();}
});
