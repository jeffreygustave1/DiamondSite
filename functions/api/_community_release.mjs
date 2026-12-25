// Exact origin public-only launch adapter. No raw issuer token or public admin route.
import {communityRequest} from './_community.mjs';
import {privateAction,privateReady,privateCallReady,CALL_ACTIONS} from "./_community_private.mjs";
import {ERASURE_ACTIONS,erasureReady,schemaReady} from './_community_erasure.mjs';
import {signedGuestToken} from './_community_public.mjs';
const ORIGINS=new Set(['https://diamondsite.pages.dev','https://diamondsitechat.pages.dev']);
const ALLOWED=new Set(['me','activate','global','send-global','report-public','block-public','public-moderation-list','public-moderation-hide','public-moderation-review']);
const GUEST_ALLOWED=new Set(['guest-session','guest-leave','me','global','send-global','report-public','block-public']);
const privateHeaders={'cache-control':'no-store','x-content-type-options':'nosniff'};
const fail=(error,status)=>Response.json({error},{status,headers:privateHeaders});
export function ready(env){return env.COMMUNITY_PUBLIC_ENABLED==='true'&&env.COMMUNITY_ENABLED==='true'&&(env.COMMUNITY_GUEST_ENABLED==='false'||(env.COMMUNITY_GUEST_ENABLED==='true'&&/^\d{10}$/.test(env.COMMUNITY_GUEST_PUBLIC_SINCE||'')&&Number(env.COMMUNITY_GUEST_PUBLIC_SINCE)>0))&&env.COMMUNITY_MODERATION_READY==='true'&&env.COMMUNITY_DB&&env.COMMUNITY_EDGE_GUARD?.fetch&&typeof env.COMMUNITY_GUEST_RATE_SALT==='string'&&env.COMMUNITY_GUEST_RATE_SALT.length>=32&&typeof env.COMMUNITY_MODERATOR_ACCOUNTS==='string'&&/^[a-f0-9]{64}(?:,[a-f0-9]{64})*$/.test(env.COMMUNITY_MODERATOR_ACCOUNTS);}
async function readRequest(request){const reader=request.body?.getReader();if(!reader)return null;let n=0,parts=[];try{for(;;){const p=await reader.read();if(p.done)break;n+=p.value.length;if(n>8192)return null;parts.push(p.value);}}finally{await reader.cancel().catch(()=>{});}const bytes=new Uint8Array(n);let at=0;for(const p of parts){bytes.set(p,at);at+=p.length;}try{const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!data||typeof data!=='object'||Array.isArray(data))return null;return {action:data.action,bytes};}catch{return null;}}
export async function publicRequest(request,env,{origin,memberSession=null}={}){
 if(origin!=='https://diamondsite.pages.dev'||!ORIGINS.has(origin)||new URL(request.url).origin!==origin||new URL(request.url).pathname!=='/api/community')return fail('Unknown application origin.',403);
 if(request.method!=='POST')return fail('Use the community application.',405);
 if(request.headers.get('origin')!==origin||request.headers.get('x-diamond-community')!=='regular'||request.headers.get('content-type')!=='application/json'||(request.headers.has('sec-fetch-site')&&request.headers.get('sec-fetch-site')!=='same-origin'))return fail('Same-origin community request required.',403);
 if(!ready(env))return fail('Global Chat is currently unavailable. Please try again later.',503);
 const parsed=await readRequest(request),action=parsed?.action,privateEnabled=privateReady(env),isErasure=ERASURE_ACTIONS.has(action),isPrivate=privateAction(action)||isErasure;if(!ALLOWED.has(action)&&!(env.COMMUNITY_GUEST_ENABLED==='true'&&GUEST_ALLOWED.has(action))&&!((ERASURE_ACTIONS.has(action)&&(erasureReady(env)||action==='privacy-status'&&schemaReady(env))||privateAction(action)&&privateEnabled&&(!CALL_ACTIONS.has(action)||privateCallReady(env)))))return fail('This community operation is not available.',404);
 const ip=request.headers.get('CF-Connecting-IP')||'';if(!/^[0-9a-f:.]{3,64}$/i.test(ip))return fail('Community network could not be verified.',403);
 try{
  const day=Math.floor(Date.now()/86400000),enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(env.COMMUNITY_GUEST_RATE_SALT),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const digest=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('public-edge\0'+day+'\0'+ip))),b=>b.toString(16).padStart(2,'0')).join('');
  // The member guard runs only after cryptographic cookie validation, before
  // indexed DB lookup. Guest tokens and session requests use a separate rate
  // partition and cannot exhaust the member lookup or conversation quota.
  const guard=async(mode)=>{
   const edge=await env.COMMUNITY_EDGE_GUARD.fetch('https://community-edge.internal/check',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({digest,action,mode})});
   if(edge.status!==204)throw Object.assign(Error('Community guard'),{status:edge.status===429?429:503});
  };
  const db=env.COMMUNITY_DB;
  // Only a cryptographically valid, current signed cookie may consume the
  // separate shared lookup budget. This bounds revoked-token DB abuse without
  // letting anonymous requests spend the verified-member conversation budget.
  const reserveAuth=async()=>{await guard(isErasure?'privacy':isPrivate?'private':'member');return Boolean(await db.prepare("INSERT INTO community_guest_ingress(digest,expires_at,count) VALUES(?1,?2,1) ON CONFLICT(digest) DO UPDATE SET count=count+1 WHERE count<?3 RETURNING count").bind((isErasure?'privacy-auth-day:':isPrivate?'private-auth-day:':'public-auth-day:')+day,(day+1)*86400,isErasure?500:isPrivate?1800:5000).first());};
  const member=memberSession?await memberSession(request,env,reserveAuth):null;
  const guestEnabled=env.COMMUNITY_GUEST_ENABLED==='true';
  if(!member&&!guestEnabled)return fail('Verified DIAMOND ID required.',401);
  if(!member){
   if(!GUEST_ALLOWED.has(action)||isPrivate)return fail('Verified DIAMOND ID required.',401);
   if(action!=='guest-session'&&!await signedGuestToken(request,env))return fail('Temporary guest session required.',401);
   await guard('guest');
  }else if(action==='guest-session'||action==='guest-leave')return fail('Use your verified DIAMOND ID.',403);
  // Strict shared 2,500 requests/day across both application origins. No individual row writes after cap.
  const budget=await db.prepare("INSERT INTO community_guest_ingress(digest,expires_at,count) VALUES(?1,?2,1) ON CONFLICT(digest) DO UPDATE SET count=count+1 WHERE count<?3 RETURNING count").bind((member?(isErasure?'privacy-day:':isPrivate?'private-day:':'public-day:'):'public-guest-day:')+day,(day+1)*86400,member?(isErasure?300:isPrivate?1200:2500):1000).first();
  if(!budget)return fail('Today’s community capacity is reached. Please try tomorrow.',429);
  const clean=new Request(request.url,{method:"POST",headers:request.headers,body:parsed.bytes});
  return await communityRequest(clean,env,fetch,{publicOnly:true,memberPrivate:privateEnabled,memberSession:async()=>member});
 }catch(error){if(error?.status===429)return fail('Today’s member verification capacity is reached. Please try tomorrow.',429);return fail('Global Chat is temporarily unavailable.',503);}
}
