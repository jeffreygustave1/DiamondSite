// Private Worker via Pages service binding; workers_dev=false and preview_urls=false required.
const ACTIONS=new Set(['me','activate','global','send-global','report-public','block-public','public-moderation-list','public-moderation-hide','public-moderation-review']);
const no=(s)=>new Response(null,{status:s,headers:{'cache-control':'no-store'}});
export async function purgePublic(db,t){if(!db||!Number.isSafeInteger(t)||t<=0)throw Error('Invalid retention binding');const q=(sql,...args)=>db.prepare(sql).bind(...args);await db.batch([
 q('DELETE FROM community_guest_sessions WHERE token_hash IN (SELECT token_hash FROM community_guest_sessions WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)',t),
 q('DELETE FROM community_guest_ingress WHERE digest IN (SELECT digest FROM community_guest_ingress WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)',t),
 q('DELETE FROM community_guest_messages WHERE id IN (SELECT id FROM community_guest_messages WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)',t),
 q('DELETE FROM community_public_blocks WHERE rowid IN (SELECT rowid FROM community_public_blocks WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)',t),
 q("DELETE FROM community_rate WHERE rowid IN (SELECT rowid FROM community_rate WHERE bucket<?1 ORDER BY bucket LIMIT 100)",Math.floor(t/3600)-1),
 q("DELETE FROM community_rate WHERE rowid IN (SELECT rowid FROM community_rate WHERE bucket<?1 AND action<>'guest-message-hour' ORDER BY bucket LIMIT 100)",Math.floor(t/60)-60),
 q('DELETE FROM community_public_reports WHERE id IN (SELECT id FROM community_public_reports WHERE created_at<=?1 ORDER BY created_at LIMIT 100)',t-86400*30),
 q('DELETE FROM community_messages WHERE id IN (SELECT id FROM community_messages WHERE recipient IS NULL AND created_at<=?1 ORDER BY created_at LIMIT 100)',t-86400*30),
 q("UPDATE community_public_reports SET reporter_id='expired-report:'||id WHERE id IN(SELECT id FROM community_public_reports WHERE reporter_kind='guest' AND reporter_id LIKE 'guest:%' AND created_at<=?1 ORDER BY created_at LIMIT 100)",t-86400)
 ]);}
export default {async fetch(request,env){try{const u=new URL(request.url);if(u.origin!=='https://community-edge.internal'||u.pathname!=='/check'||request.method!=='POST'||!env.NETWORK_LIMIT?.limit||!env.GLOBAL_LIMIT?.limit)return no(404);const text=await request.text();if(text.length>256)return no(400);const body=JSON.parse(text);if(!/^[a-f0-9]{64}$/.test(body.digest)||!ACTIONS.has(body.action))return no(400);const global=await env.GLOBAL_LIMIT.limit({key:'all-community'});if(!global.success)return no(429);const network=await env.NETWORK_LIMIT.limit({key:body.digest});return no(network.success?204:429);}catch{return no(503);}},async scheduled(_e,env){if(env.RETENTION_ENABLED==='true')await purgePublic(env.COMMUNITY_DB,Math.floor(Date.now()/1000));}};
