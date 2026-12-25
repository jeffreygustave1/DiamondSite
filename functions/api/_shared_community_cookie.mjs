// A Community opt-in is scoped to the exact verified Site browser session.
// This cookie is not a profile authority, never contains an OAuth token,
// and is independently revocable by Community sign-out.
const ORIGIN='https://diamondsite.pages.dev',NAME='__Host-ds_home_shared',TTL=7*86400;
const enc=new TextEncoder(),seconds=()=>Math.floor(Date.now()/1000);
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const key=e=>crypto.subtle.importKey('raw',enc.encode(e.SITEHOME_ACCOUNT_RATE_SALT),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
function value(r,name){const parts=(r.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));return parts.length===1?parts[0].slice(name.length+1):'';}
export const sharedCommunityEnabled=e=>e.SITEHOME_ACCOUNT_ENABLED==='true'&&e.SITEHOME_COMMUNITY_SUBJECT_ENABLED==='true'&&e.COMMUNITY_PUBLIC_ENABLED==='true'&&!!e.SITEHOME_ACCOUNT_DB&&typeof e.SITEHOME_ACCOUNT_RATE_SALT==='string'&&e.SITEHOME_ACCOUNT_RATE_SALT.length>=32;
const present=(r,name)=>(r.headers.get('cookie')||'').split(';').some(x=>x.trim().startsWith(name+'='));
export const hasSharedCommunityCookie=r=>present(r,NAME);
export const hasAnyScopedSiteCookie=r=>present(r,'__Host-ds_photo_authority');
export const hasScopedSiteCookie=r=>/^[A-Za-z0-9_-]{43}$/.test(value(r,'__Host-ds_photo_authority'));
export const sharedSiteDigest=async r=>hasScopedSiteCookie(r)?b64(await crypto.subtle.digest('SHA-256',enc.encode(value(r,'__Host-ds_photo_authority')))):null;
export const clearSharedCommunityCookie=()=>NAME+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0';
async function consentHash(digest){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('site-shared-community\0'+digest))),n=>n.toString(16).padStart(2,'0')).join('');}
async function accountHash(subject){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('https://diamondbot.pages.dev/api/auth/oauth2/userinfo\0'+subject))),n=>n.toString(16).padStart(2,'0')).join('');}
export async function issueSharedCommunityCookie(env,digest,expires,account,t=seconds()){
 if(!sharedCommunityEnabled(env)||!(/^[A-Za-z0-9_-]{43}$/).test(digest)||!Number.isSafeInteger(expires)||expires<=t||expires>t+TTL)throw Error('Invalid community consent');
 if(typeof account?.sub!=='string'||!account.sub||account.sub.length>200||!(/^[A-Za-z0-9._-]{3,32}$/).test(account.diamondId||''))throw Error('Invalid community identity');
 const base=digest+'.'+expires,mac=b64(await crypto.subtle.sign('HMAC',await key(env),enc.encode(NAME+'\0'+base)));
 const tokenHash=await consentHash(digest),accountId=await accountHash(account.sub),handle=account.diamondId.toLowerCase(),db=env.SITEHOME_ACCOUNT_DB;
 // One deterministic server-side consent row per exact Site session so
 // explicit Community logout revokes all copies of that consent. Reuse
 // the existing isolated Community account schema; no new table or token.
 await db.batch([
  db.prepare('INSERT INTO sitehome_account_sessions(token_hash,handle,expires_at) VALUES(?,?,?) ON CONFLICT(token_hash) DO UPDATE SET handle=excluded.handle,expires_at=excluded.expires_at').bind(tokenHash,handle,expires),
  db.prepare('INSERT INTO sitehome_account_subjects(token_hash,account_id,expires_at) VALUES(?,?,?) ON CONFLICT(token_hash) DO UPDATE SET account_id=excluded.account_id,expires_at=excluded.expires_at').bind(tokenHash,accountId,expires)
 ]);
 return NAME+'='+base+'.'+mac+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(expires-t);
}
export async function verifySharedCommunityCookie(r,env,t=seconds()){
 if(!sharedCommunityEnabled(env)||new URL(r.url).origin!==ORIGIN)return null;
 const raw=value(r,NAME),parts=raw.split('.'),[digest,expires,mac]=parts;
 if(parts.length!==3||!(/^[A-Za-z0-9_-]{43}$/).test(digest)||!/^\d{10}$/.test(expires)||Number(expires)<=t||Number(expires)>t+TTL||!(/^[A-Za-z0-9_-]{43}$/).test(mac)||digest!==await sharedSiteDigest(r))return null;
 try{return await crypto.subtle.verify('HMAC',await key(env),unb64(mac),enc.encode(NAME+'\0'+digest+'.'+expires))?{digest,tokenHash:await consentHash(digest)}:null;}catch{return null;}
}

// Call after HMAC/cookie binding and the existing member lookup budget.
export async function sharedCommunityConsent(env,tokenHash,t=seconds()){
 const row=await env.SITEHOME_ACCOUNT_DB.prepare('SELECT s.handle,p.account_id FROM sitehome_account_sessions s JOIN sitehome_account_subjects p ON p.token_hash=s.token_hash WHERE s.token_hash=? AND s.expires_at>? AND p.expires_at>?').bind(tokenHash,t,t).first();
 return row&&/^[a-f0-9]{64}$/.test(row.account_id)&&/^[a-z0-9._-]{3,32}$/.test(row.handle)?row:null;
}
export async function revokeSharedCommunityConsent(env,tokenHash){
 await env.SITEHOME_ACCOUNT_DB.prepare('DELETE FROM sitehome_account_sessions WHERE token_hash=?').bind(tokenHash).run();
}
