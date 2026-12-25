-- REVIEW ONLY; do not run from DiamondSite or apply to production.
-- Exact column layout reviewed against DiamondBot worker/migrations/0014_first_party_identity_clients.sql.
-- Generate a new unique public client identifier on the issuer, verify both id and clientId
-- do not already exist, bind as ?1 (never reuse another product's clientId).
-- Initially disabled; local logout only (no global issuer logout). Explicit consent, code+PKCE.
INSERT INTO oauthClient (
 id, clientId, disabled, skipConsent, enableEndSession, subjectType, scopes,
 userId, createdAt, updatedAt, name, uri, icon, redirectUris,
 postLogoutRedirectUris, tokenEndpointAuthMethod, applicationType,
 grantTypes, responseTypes, requirePKCE, dpopBoundAccessTokens, referenceId
) VALUES (
 'diamondsitechat-first-party', ?1, 1, 0, 0, 'public',
 '["openid","profile"]', NULL, datetime('now'), datetime('now'),
 'Diamond Site Chat', 'https://diamondsitechat.pages.dev',
 'https://diamondsitechat.pages.dev/assets/diamondsite-tab.gif',
 '["https://diamondsitechat.pages.dev/api/identity/callback"]',
 '["https://diamondsitechat.pages.dev/"]',
 'none', 'web', '["authorization_code"]', '["code"]', 1, 0, 'diamond-first-party'
);
-- Separately review issuer trustedOrigins exact addition https://diamondsitechat.pages.dev
-- and any first-party client ID allowlist. Do not enable disabled=0 until secure isolated
-- binding, callbacks, role/consent, rate/retention and user-authorized QA are confirmed.
