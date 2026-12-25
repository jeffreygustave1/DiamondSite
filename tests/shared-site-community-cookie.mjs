import test from 'node:test';import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import {issueSharedCommunityCookie,verifySharedCommunityCookie,sharedSiteDigest,sharedCommunityConsent,revokeSharedCommunityConsent} from '../functions/api/_shared_community_cookie.mjs';
const site='https://diamondsite.pages.dev',t=Math.floor(Date.now()/1000),m='synthetic-subject',opaque='A'.repeat(43),account={sub:m,diamondId:'fixture_member'};
function fixture(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');db.exec(readFileSync(new URL('../community/release/sitehome-account-schema.sql',import.meta.url),'utf8'));
 const prep=(sql,params=[])=>({bind:(...v)=>prep(sql,v),first:()=>db.prepare(sql).get(...params)??null,run:()=>({meta:{changes:Number(db.prepare(sql).run(...params).changes)}})});
 const env={SITEHOME_ACCOUNT_ENABLED:'true',SITEHOME_COMMUNITY_SUBJECT_ENABLED:'true',COMMUNITY_PUBLIC_ENABLED:'true',SITEHOME_ACCOUNT_RATE_SALT:'s'.repeat(48),SITEHOME_ACCOUNT_DB:{prepare:prep,batch:async xs=>xs.map(x=>x.run())}};
 return {db,env};
}
const req=(cookie,origin=site)=>new Request(origin+'/api/community',{headers:{cookie}});
const ps='__Host-ds_photo_authority='+opaque;
test('signed Community consent is bound to exact Site cookie, bounded and revocable',async()=>{const {db,env}=fixture();try{
 const digest=await sharedSiteDigest(req(ps)),cookie=(await issueSharedCommunityCookie(env,digest,t+3600,account,t)).split(';')[0];assert.match(cookie,/^__Host-ds_home_shared=/);assert(!cookie.includes(opaque));
 const valid=await verifySharedCommunityCookie(req(ps+'; '+cookie),env,t);assert.equal(valid.digest,digest);const row=await sharedCommunityConsent(env,valid.tokenHash,t);assert.equal(row.handle,'fixture_member');assert.match(row.account_id,/^[a-f0-9]{64}$/);
 assert.equal(await verifySharedCommunityCookie(req(cookie),env,t),null);assert.equal(await verifySharedCommunityCookie(req('__Host-ds_photo_authority='+'B'.repeat(43)+'; '+cookie),env,t),null);
 assert.equal(await verifySharedCommunityCookie(req(ps+'; '+cookie.slice(0,-1)+(cookie.endsWith('a')?'b':'a')),env,t),null);assert.equal(await verifySharedCommunityCookie(req(ps+'; '+cookie,'https://evil.invalid'),env,t),null);assert.equal(await verifySharedCommunityCookie(req(ps+'; '+cookie),env,t+3600),null);
 await revokeSharedCommunityConsent(env,valid.tokenHash);assert.equal(await sharedCommunityConsent(env,valid.tokenHash,t),null);assert.equal(db.prepare('SELECT count(*) AS n FROM sitehome_account_subjects').get().n,0);
 await assert.rejects(issueSharedCommunityCookie(env,digest,t+7*86400+1,account,t));
 }finally{db.close();}});
test('Community start refuses an oversized streaming request before reading it all',async()=>{
 const {sharedCommunityStart}=await import('../functions/api/_shared_community_account.mjs');let pulls=0,cancelled=false;
 const body=new ReadableStream({pull(c){pulls++;c.enqueue(new Uint8Array(33));},cancel(){cancelled=true;}},{highWaterMark:0});
 const r=await sharedCommunityStart(new Request(site+'/api/community-auth/start',{method:'POST',headers:{origin:site,'x-diamond-community':'regular','content-type':'application/json'},body,duplex:'half'}),{});
 assert.equal(r.status,403);assert.equal(pulls,1);assert.equal(cancelled,true);
});
