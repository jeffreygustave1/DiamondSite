# DiamondSite owner profile picture
Only source-owned, explicitly cropped member photos are submitted. Photo selection
and crop are local in DiamondSite, do not open a website, and never upload until
the user chooses Save and the dedicated authority has granted permission.
An existing ordinary DIAMOND identity access token is used solely to check the
immutable verified subject when initiating the separate authorization grant, not
as write authority. The dedicated public PKCE client requests exactly
`openid profile profile_photo:write`; the explicit Cloud consent window is only
opened when the user chooses Authorize profile update after cropping. The
original DiamondSite stays open and the chosen photo stays in memory. Denial,
expiry, revoke, account switching, loss of verified session and cancellation do
not claim success. An authorized member saves the cropped JPEG and only sees the
canonical returned image, never a fake locally saved picture.

## Deployment gates
- Deploy exact reviewed issuer branch with migration **0036** dedicated disabled
  client (other ordinary identity and community clients retain read-only
  scopes). Enable `DIAMOND_SITE_PROFILE_SCOPE_ENABLED` and the exact client only
  after integrated verification; production defaults fail closed.
- Deploy Cloud exact dedicated callback allowlist and scope-specific consent copy.
- Bind `SITEPROFILE_AUTH_DB` to the existing **isolated DiamondSite account DB**
  (no additional database required), apply `migrations/0001_scope_bff.sql` only,
  use separate `SITEPROFILE_AUTH_SECRET` (at least 64 random characters; never
  embed in frontend), configure the existing community edge guard binding.
- Leave `SITEPROFILE_AUTH_ENABLED` unset until tested. No public storage URL,
  external photo transport, issuer-cookie proxy, or normal access token write.
- Crypto: one-time PKCE state/pending cookie, verified issuer JWK signature,
  exact client audience, nonce, at_hash, approved subject, exact dedicated
  scope; short-lived scoped opaque token encrypted AES-GCM at rest in private
  BFF session table, host-only HttpOnly cookie, revoked/deleted issuer
  sessions and tokens denied on every photo operation. Browser checks expected
  subject only as mismatch protection. The canonical private JPEG validator
  and atomic issuer quota remain shared with Cloud.
- Existing verified registry and account IDs remain unchanged. No phone
  verification, email delivery, community grants or public avatar claims
  added by this feature. Browser guest/private sessions obtain no authority.
- Test with isolated synthetic JPEG only; never upload an actual member
  picture during deployment validation.

Tests: `node tests/profile-card-browser.mjs [local reviewed public SDK file]`;
`node tests/profile-photo-e2e.mjs <reviewed disposable issuer checkout> [reviewed Cloud checkout]`
uses actual browser, disposable issuer and BFF databases, real signed OAuth,
canonical Cloud photo read-back, no real accounts/files. Optional Cloud checkout
exercises its exact displayed consent flow; no live access is required.

## Normal DIAMOND sign-in update
The new Site account menu signs in via the exact dedicated server PKCE flow. It
discloses the profile permission at ordinary Cloud consent, stores the scoped
token exclusively in the encrypted same-origin BFF session, and restores verified
name/ID on reload through live issuer validation. The valid profile session can
save repeatedly (subject to issuer quota) without a second consent or popup.
An older read-only session is not a write grant: reconnect once using the
normal DIAMOND sign-in. If the old Cloud login is current, the issuer uses SSO;
previously consented exact scope does not trigger another consent prompt.
No private selected photo is persisted across navigation. Reconnect before
choosing a file or reselect afterward; there is no automatic redirect at picker
or save. Logout, revoked/expired token and subject mismatch deny all private
operations. The original 3-scope grants share the issuer's short access-token expiry (up to
ten minutes). Members may reconnect once via ordinary DIAMOND sign-in to
explicitly grant renewable access; old grants are never silently broadened.
Apply additive `0002_scope_account_mode.sql` only after a fresh encrypted backup
and in-memory replay of the existing account database. Existing pending rows
default to the old popup flow. New account flow uses same exact registered
client and callback; no new issuer registration or permission expansion.

## Dedicated durable renewal
- Apply issuer migration **0037** only to the exact dedicated public client:
  adds `offline_access` and `refresh_token` grant while preserving existing
  client ID, callback, PKCE and mandatory consent. Existing grants unchanged.
- Issuer flag `DIAMOND_SITE_PROFILE_RENEWAL_ENABLED` remains OFF until reviewed.
  Generic offline grants ordinarily outlive issuer sessions; this dedicated
  grant expressly cannot. Exact issuer refresh wrapper requires original
  active, unlocked session and verified owner/consent. It rejects alternate
  encodings, other origins and replay, revokes only that exact authorization
  code family (not other devices), checks both rotated tokens after issue,
  and caps original session duration to 7 days absolute and 72 hours idle.
- Apply additive Site migration `0003_durable_scope_session.sql` after encrypted
  snapshot and replay. No existing rows or member records changed. Same
  isolated account database and SITEPROFILE_ISSUER service binding.
- Keep `SITEPROFILE_RENEWAL_ENABLED` OFF until issuer/Cloud canonical proof.
  Dedicated normal connect then requests exactly openid profile
  profile_photo:write offline_access, explicitly disclosing seven-day limit.
  Access and refresh tokens encrypted server-side using domain-separated
  associated data; browser never receives tokens. Host-only Lax HttpOnly
  Secure cookie is bounded by original issuer session/7d max, with 72h idle
  server expiry. A single atomic CAS lease serializes parallel tab refreshes:
  uncertain rotation is revoked rather than replayed. Explicit logout deletes
  local authority and revokes only its issuer family; old 3-scope unexpired
  sessions keep working under their previous limit.
- Real issuer access proof checks the original active session on account,
  status and canonical photo reads/writes. Transient provider outage shows a
  checking state and retries, never grants via display-only cache. No
  authorization popup after valid normal sign-in. No private image survives
  reconnect navigation. Browser clearing cookies, issuer revocation/device
  lock, absolute expiry or idle expiry requires genuine reconnect.
