import * as P from './_site_chat_embed_protocol.mjs';
import {pruneExpiredSiteEmbed} from './site-chat-embed.js';
const url='https://diamondsite.pages.dev/api/site-chat-embed-maintenance';
export async function onRequest({request,env}){
 if(env.EMBED_MAINTENANCE_ENABLED!=='yes'||!P.token(env.EMBED_MAINTENANCE_KEY)||!env.EMBED_INGRESS?.fetch)return P.fail(404);
 const stamp=request.headers.get('x-diamond-maintenance-hour'),sig=request.headers.get('x-diamond-maintenance-proof');
 if(request.url!==url||request.method!=='POST'||request.headers.has('cookie')||request.headers.has('origin')||!/^\d{1,12}$/.test(stamp||'')||!P.token(sig))return P.fail(403);
 const hour=Math.floor(Date.now()/3600000);
 if(Number(stamp)!==hour)return P.fail(401);
 try{
  const key=await crypto.subtle.importKey('raw',P.unb64(env.EMBED_MAINTENANCE_KEY),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('HMAC',key,P.unb64(sig),new TextEncoder().encode(url+'|'+stamp)))return P.fail(401);
  if(await P.readText(request,0)!=='')return P.fail(400);
  const gate=await P.ingress(env,'site-prune');if(gate!==204)return P.fail(gate);
  return await pruneExpiredSiteEmbed(env)?P.response({maintained:true}):P.fail(503);
 }catch{return P.fail(503)}
}
