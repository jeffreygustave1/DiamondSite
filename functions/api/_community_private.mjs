// Separate private feature capability: never changes the host's OIDC boundary.
export const PRIVATE_ACTIONS=new Set(['directory','friends','blocks','profile','friend-request','friend-accept','friend-remove','block','unblock','dm','send-dm','export-dm','remove-dm','report','moderation-list','moderation-hide','moderation-review','call-capabilities','profile-photo','profile-photo-save','profile-photo-remove']);
export const CALL_ACTIONS=new Set(['call-preferences','call-start','call-inbox','call-accept','call-decline','call-state','call-signal','call-signals','call-end']);
// Report capture/retention and reviewer authorization are independent. Empty
// roster is deliberately valid for private conversations, but grants nobody
// reviewer access. Malformed nonempty configuration fails closed.
const validReviewerRoster=env=>typeof env.COMMUNITY_PRIVATE_MODERATOR_ACCOUNTS==='string'&&/^[a-f0-9]{64}(?:,[a-f0-9]{64})*$/.test(env.COMMUNITY_PRIVATE_MODERATOR_ACCOUNTS);
export const privateReportReviewEnabled=env=>validReviewerRoster(env);
export function privateReady(env){
 const roster=env.COMMUNITY_PRIVATE_MODERATOR_ACCOUNTS;
 return env.COMMUNITY_MEMBER_PRIVATE_ENABLED==='true'&&env.COMMUNITY_PRIVATE_RETENTION_READY==='true'&&env.COMMUNITY_PRIVATE_MODERATION_READY==='true'&&(roster===undefined||roster===''||validReviewerRoster(env));
}
export const photosReady=env=>privateReady(env)&&env.COMMUNITY_PROFILE_PHOTOS_READY==="true"&&env.COMMUNITY_ERASURE_SCHEMA_READY==="true";
export function privateCallReady(env){
 // Independent media gate. Never turn on merely because private messaging is ready.
 return privateReady(env)&&env.COMMUNITY_CALL_SIGNALING_ENABLED==='true'&&env.COMMUNITY_CALL_MEDIA_READY==='true'&&env.COMMUNITY_CALL_RETENTION_READY==='true'&&env.COMMUNITY_CALL_CLIENT_READY==='true';
}
export const privateAction=action=>PRIVATE_ACTIONS.has(action)||CALL_ACTIONS.has(action);
export async function purgePrivate(db,t){
 if(!db||!Number.isSafeInteger(t)||t<=0)throw Error('Invalid private retention binding');
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 await db.batch([
  q('DELETE FROM community_call_signals WHERE id IN (SELECT id FROM community_call_signals WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)',t),
  q('DELETE FROM community_calls WHERE id IN (SELECT id FROM community_calls WHERE expires_at<=?1 ORDER BY expires_at LIMIT 100)',t),
  q("DELETE FROM community_reports WHERE id IN (SELECT r.id FROM community_reports r JOIN community_messages m ON m.id=r.message_id WHERE m.recipient IS NOT NULL AND r.created_at<=?1 ORDER BY r.created_at LIMIT 100)",t-86400*30),
  q('DELETE FROM community_messages WHERE id IN (SELECT id FROM community_messages WHERE recipient IS NOT NULL AND created_at<=?1 ORDER BY created_at LIMIT 100)',t-86400*30)
 ]);
}

// A prior member-to-member public block also protects private interactions until its existing expiry.
export const memberNotPublicBlocked=(a,b)=>"NOT EXISTS(SELECT 1 FROM community_public_blocks pb WHERE pb.blocker_kind='member' AND pb.blocked_kind='member' AND pb.expires_at>CAST(strftime('%s','now') AS INTEGER) AND ((pb.blocker_id="+a+" AND pb.blocked_id="+b+") OR (pb.blocker_id="+b+" AND pb.blocked_id="+a+")))";
