export async function purgeExpired(db,now){
 if(!db||!Number.isSafeInteger(now)||now<=0)throw Error("Invalid retention binding");
 await db.batch([
  db.prepare("DELETE FROM sitechat_account_pending WHERE token_hash IN (SELECT token_hash FROM sitechat_account_pending WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)").bind(now),
  db.prepare("DELETE FROM sitechat_account_sessions WHERE token_hash IN (SELECT token_hash FROM sitechat_account_sessions WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)").bind(now),
  db.prepare("DELETE FROM sitechat_account_ingress WHERE digest IN (SELECT digest FROM sitechat_account_ingress WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)").bind(now)
 ]);
}
export async function purgeHomeExpired(db,now){if(!db||!Number.isSafeInteger(now)||now<=0)throw Error("Invalid retention binding");await db.batch([
 db.prepare("DELETE FROM sitehome_account_pending WHERE token_hash IN (SELECT token_hash FROM sitehome_account_pending WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)").bind(now),
 db.prepare("DELETE FROM sitehome_account_sessions WHERE token_hash IN (SELECT token_hash FROM sitehome_account_sessions WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)").bind(now),
 db.prepare("DELETE FROM sitehome_account_ingress WHERE digest IN (SELECT digest FROM sitehome_account_ingress WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)").bind(now)
]);}
export async function purgeProfileExpired(db,now){if(!db||!Number.isSafeInteger(now)||now<=0)throw Error("Invalid retention binding");await db.batch([
 db.prepare("DELETE FROM siteprofile_pending WHERE digest IN (SELECT digest FROM siteprofile_pending WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)").bind(now),
 db.prepare("DELETE FROM siteprofile_session WHERE digest IN (SELECT digest FROM siteprofile_session WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)").bind(now)
]);}
export default {
 async scheduled(_event,env){const now=Math.floor(Date.now()/1000);await purgeExpired(env.SITECHAT_ACCOUNT_DB,now);if(env.SITEHOME_RETENTION_ENABLED==="true")await purgeHomeExpired(env.SITECHAT_ACCOUNT_DB,now);if(env.SITEPROFILE_RETENTION_ENABLED==="true")await purgeProfileExpired(env.SITECHAT_ACCOUNT_DB,now);},
 fetch(){return new Response(null,{status:404,headers:{"cache-control":"no-store"}});}
};
