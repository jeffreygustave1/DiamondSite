import * as P from './_site_chat_embed_protocol.mjs';
import {schemaReady,renewalEnabled,workspaceValue,readWorkspace,writeWorkspace,due,renewWorkspace,deleteWorkspace,detachWorkspace,pruneRenewable} from './_site_chat_embed_renewal.mjs';
const E=e=>e.SITE_CHAT_EMBED_ENABLED==='yes'&&e.SITE_CHAT_EMBED_COST_VERIFIED==='yes'&&e.SITE_CHAT_EMBED_DB&&e.EMBED_INGRESS?.fetch&&P.token(e.SITE_CHAT_EMBED_SEAL_KEY)&&typeof e.SITE_CHAT_EMBED_PRIVATE_JWK==='string'&&(e.CHAT_EMBED_AUTHORITY?.fetch||(e.SITE_CHAT_EMBED_HTTPS_RELAY==='yes'&&P.token(e.SITE_CHAT_EMBED_RELAY_KEY)));
const PENDING='__Host-ds_chat_pending',WORKSPACE='__Host-ds_chat_workspace',q=(e,s,...a)=>P.bind(e.SITE_CHAT_EMBED_DB,s,...a),now=()=>Date.now();
const guest=()=>P.response({available:true,connected:false,workspace:'guest',premium:false,advancedTextModes:false});
const error=(status=503)=>P.response({available:true,connected:false,workspace:'unavailable',premium:false,error:'Account verification temporarily unavailable.'},status);
const budget=async(e,kind,limit)=>!!await q(e,'INSERT INTO site_chat_embed_budget(day,kind,n) VALUES(?,?,1) ON CONFLICT(day,kind) DO UPDATE SET n=n+1 WHERE n<? RETURNING n',Math.floor(now()/86400000),kind,limit).first();
async function priv(e,path,body){
 const signed=await P.proof(e.SITE_CHAT_EMBED_PRIVATE_JWK,path,body);
 const init={method:'POST',headers:{'content-type':'application/json','x-diamond-embed-proof':signed},body:JSON.stringify(body),redirect:'manual',...(path==='ask'?{}:{signal:AbortSignal.timeout(8000)})};
 if(e.CHAT_EMBED_AUTHORITY?.fetch)return e.CHAT_EMBED_AUTHORITY.fetch(new Request('https://diamond-chat-embed.internal/'+path,init));
 if(e.SITE_CHAT_EMBED_HTTPS_RELAY!=='yes'||!P.token(e.SITE_CHAT_EMBED_RELAY_KEY))throw Error('Transport disabled');
 init.headers['x-diamond-embed-relay-mac']=await P.relayMAC(e.SITE_CHAT_EMBED_RELAY_KEY,path,signed);
 const r=await fetch(P.CHAT+P.RELAY_PATH+'/'+path,init);
 if(r.status>=300&&r.status<400)throw Error('Unexpected relay redirect');
 return r;
}
const redirect=(url,headers={})=>new Response(null,{status:303,headers:{location:String(url),'cache-control':'no-store','referrer-policy':'no-referrer',...headers}});
const same=req=>req.headers.get('origin')===P.SITE&&(!req.headers.has('sec-fetch-site')||req.headers.get('sec-fetch-site')==='same-origin');
const ended=path=>P.response({available:true,connected:false,workspace:'guest',premium:false,sessionEnded:true,error:'DIAMOND session ended. Connect again.'},path==='status'?200:401,{'set-cookie':P.setCookie(WORKSPACE,'',0)});
async function resolve(e,req,path,extra={}){
 const raw=P.cookie(req,WORKSPACE);if(!P.token(raw))return path==='status'?guest():P.fail();
 const g=await P.ingress(e,'site-'+path);if(g!==204)return error(g);
 let w;try{w=await readWorkspace(e,await P.sha(raw))}catch{return error()};if(!w)return ended(path);
 if(w.renewal&&!renewalEnabled(e))return error();
 try{
  if(due(w)){
   const refreshed=await renewWorkspace(e,w,priv);if(refreshed.status===401)return ended(path);if(refreshed.status!==200)return refreshed.status===503&&path==='ask'?P.response({available:true,connected:false,workspace:'unavailable',premium:false,retryableBeforeInference:true,error:'DIAMOND account renewal is temporarily unavailable.'},503):error(refreshed.status);w=refreshed.w;
  }
  if(!await budget(e,path,path==='status'?300:80))return error(429);
  const r=await priv(e,path,{grant:w.grant,...extra});
  if(r.status===401){if(w.renewal&&w.accessExpiresAt<=now())return error();return await deleteWorkspace(e,w)?ended(path):error()}
  if(r.status===409)return P.response({available:true,connected:true,error:'DIAMOND account changed during this response. Please retry.'},409);
  if(!r.ok)return error(r.status===429?429:503);const b=await r.json();
  if(path==='status'){if(b.connected!==true||!['member','premium'].includes(b.workspace)||b.premium!==(b.workspace==='premium')||b.advancedTextModes!==true||!Number.isSafeInteger(b.expiresAt)||b.expiresAt>w.expires||b.expiresAt<=now())return error();return P.response({available:true,connected:true,workspace:b.workspace,premium:b.premium,advancedTextModes:true,expiresAt:b.expiresAt})}
  if(typeof b.answer!=='string'||!b.answer||!['member','premium'].includes(b.workspace)||b.premium!==(b.workspace==='premium'))return error();return P.response({answer:b.answer,mode:b.mode,workspace:b.workspace,premium:b.premium,memorySaved:false})
 }catch{return error()}
}
export async function onRequest({request,env:e}){
 if(!E(e))return P.response({available:false,connected:false,workspace:'guest',premium:false},503);const u=new URL(request.url);if(u.origin!==P.SITE||u.pathname!=='/api/site-chat-embed'||u.hash||u.searchParams.getAll('action').length!==1)return P.fail(403);const action=u.searchParams.get('action');
 try{
  if(action==='callback'&&request.method==='GET'){
   const state=u.searchParams.get('state'),code=u.searchParams.get('code'),denied=u.searchParams.get('error')==='access_denied',browser=P.cookie(request,PENDING);
   if(!P.token(state)||!P.token(browser)||(!denied&&!P.token(code))||[...u.searchParams.keys()].some(k=>!['action','state','code','error'].includes(k))||[...u.searchParams.keys()].some(k=>u.searchParams.getAll(k).length!==1))return P.fail();
   {const g=await P.ingress(e,'site-callback');if(g!==204)return error(g)}
   if(!await budget(e,'callback',80))return error(429);
   const id=await P.sha(state),pending=await q(e,'DELETE FROM site_chat_embed_pending WHERE id=? AND browser_hash=? AND expires>? RETURNING sealed',id,await P.sha(browser),now()).first();if(!pending)return P.fail();
   if(denied)return redirect(P.SITE+'/',{'set-cookie':P.setCookie(PENDING,'',0)});
   const {request:req,verifier}=await P.open(e.SITE_CHAT_EMBED_SEAL_KEY,['pending',id],pending.sealed);
   if(P.renewable(req)&&!renewalEnabled(e))return error();
   const r=await priv(e,'exchange',{code,request:req,verifier});if(!r.ok)return error(r.status===429?429:503);const value=workspaceValue(await r.json(),req.scope);if(!value)return error();
   const session=P.random(),digest=await P.sha(session);
   const old=P.cookie(request,WORKSPACE);if(P.token(old))await detachWorkspace(e,await P.sha(old),priv);
   await writeWorkspace(e,digest,value);
   const headers=new Headers({location:P.SITE+'/', 'cache-control':'no-store','referrer-policy':'no-referrer'});headers.append('set-cookie',P.setCookie(PENDING,'',0));headers.append('set-cookie',P.setCookie(WORKSPACE,session,Math.max(1,Math.floor((value.expires-now())/1000))));return new Response(null,{status:303,headers});
  }
  if([...u.searchParams.keys()].length!==1)return P.fail(400);
  if(action==='status'&&request.method==='GET'){if(request.headers.has('sec-fetch-site')&&request.headers.get('sec-fetch-site')!=='same-origin')return P.fail(403);return resolve(e,request,'status')}
  if(request.method!=='POST'||!same(request)||!(request.headers.get('content-type')||'').startsWith('application/json'))return P.fail(403);
  if(action==='start'){
   {const g=await P.ingress(e,'site-start');if(g!==204)return error(g)}
   if(!await budget(e,'start',80))return error(429);const verifier=P.random(),state=P.random(),browser=P.random(),id=await P.sha(state),req={client:P.CLIENT,redirect:P.REDIRECT,scope:renewalEnabled(e)?P.RENEW_SCOPE:P.SCOPE,state,challenge:await P.sha(verifier)};
   const sealed=await P.seal(e.SITE_CHAT_EMBED_SEAL_KEY,['pending',id],{request:req,verifier});await q(e,'INSERT INTO site_chat_embed_pending VALUES(?,?,?,?)',id,await P.sha(browser),sealed,now()+P.TTL).run();
   const authorize=new URL(P.CHAT+'/api/site-chat-embed');authorize.search=new URLSearchParams(req).toString();return P.response({authorize:authorize.toString()},200,{'set-cookie':P.setCookie(PENDING,browser,120)});
  }
  if(action==='disconnect'){const raw=P.cookie(request,WORKSPACE);let remoteRevoked=true;if(P.token(raw)){const g=await P.ingress(e,'site-disconnect');if(g!==204)return error(g);remoteRevoked=await detachWorkspace(e,await P.sha(raw),priv)}return P.response({available:true,connected:false,workspace:'guest',premium:false,remoteRevoked},200,{'set-cookie':P.setCookie(WORKSPACE,'',0)})}
  if(action==='ask'){const body=await P.readJson(request,20000);if(!body||Object.keys(body).some(k=>!['message','history','mode'].includes(k))||typeof body.message!=='string'||!body.message.trim()||body.message.length>4000)return P.fail(400);return resolve(e,request,'ask',body)}
  return P.fail(400);
 }catch{return error()}
}


// Private scheduled maintenance only; no browser route.
export async function pruneExpiredSiteEmbed(e){if(!e.SITE_CHAT_EMBED_DB||(!E(e)&&e.EMBED_MAINTENANCE_ENABLED!=='yes'))return false;const t=now();for(const table of ['site_chat_embed_pending','site_chat_embed_workspace'])await q(e,'DELETE FROM '+table+' WHERE id IN (SELECT id FROM '+table+' WHERE expires<=? ORDER BY expires LIMIT 50)',t).run();await q(e,'DELETE FROM site_chat_embed_budget WHERE rowid IN (SELECT rowid FROM site_chat_embed_budget WHERE day<? ORDER BY day LIMIT 50)',Math.floor(t/86400000)-2).run();await pruneRenewable(e,t,priv);return true}
