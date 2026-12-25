/* Site's own verified account only. This BFF session is distinct from
 * embedded AI and Community auth. Browser stores no access token. */
(()=>{
'use strict';
let current=null,lastDisplay=null,inflight=null,epoch=0,timer=null,retry=null,last=0,failures=0,availability='checking';
const header={'X-Diamond-Profile':'1',accept:'application/json'};
const emit=()=>window.dispatchEvent(new CustomEvent('diamond:site-profile-session'));
function clear(){current=null;lastDisplay=null;availability='signedout';failures=0;clearTimeout(timer);clearTimeout(retry);emit();}
function valid(v){return v?.authenticated===true&&typeof v.sub==='string'&&v.sub.length>0&&v.sub.length<=200&&typeof v.name==='string'&&typeof v.diamondId==='string'&&/^[A-Za-z0-9._-]{3,32}$/.test(v.diamondId)&&Number.isSafeInteger(v.expiresAt)&&v.expiresAt>Date.now();}
async function refresh(force=false){
 if(document.body.classList.contains('browser-private-mode')){clear();return null;}
 if(inflight)return inflight;if(!force&&Date.now()-last<5000)return current;
 const seq=epoch;last=Date.now();
 inflight=(async()=>{try{
  const r=await fetch('/api/profile-photo/account',{credentials:'same-origin',cache:'no-store',redirect:'error',headers:header});
  if(!r.ok)throw Error();const data=await r.json();if(seq!==epoch)return null;
  if(data?.authenticated===false){clear();return null;}if(!valid(data))throw Error('Invalid session response');
  current={sub:data.sub,name:data.name,diamondId:data.diamondId,expiresAt:data.expiresAt,renewable:data.renewable===true,canRenew:data.canRenew===true};lastDisplay={...current};availability='verified';failures=0;clearTimeout(retry);
  clearTimeout(timer);timer=setTimeout(()=>{current=null;availability='checking';emit();refresh(true).catch(()=>{});},Math.max(1,current.expiresAt-Date.now()+1));emit();return current;
 }catch{if(seq===epoch){current=null;availability=++failures<=3?'checking':'unavailable';emit();if(failures<=3){clearTimeout(retry);retry=setTimeout(()=>{if(document.visibilityState==='visible')refresh(true).catch(()=>{});},1000*failures);}}return null;}finally{inflight=null;}})();return inflight;
}
function account(){return current&&current.expiresAt>Date.now()&&!document.body.classList.contains('browser-private-mode')?{...current}:null;}
function display(){return lastDisplay&&lastDisplay.expiresAt>Date.now()&&!document.body.classList.contains('browser-private-mode')?{...lastDisplay}:null;}
async function signIn(expectedSub=''){
 if(document.body.classList.contains('browser-private-mode'))throw Error('Private browsing stays signed out.');
 const r=await fetch('/api/profile-photo/connect',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{...header,'Content-Type':'application/json'},body:JSON.stringify(expectedSub?{expectedSub}:{})});
 if(!r.ok){if(r.status===429)throw Error('Please wait a moment before reconnecting.');throw Error('Secure DIAMOND sign-in is temporarily unavailable.');}
 const data=await r.json(),url=new URL(data.authorizationURL);
 if(url.origin!=='https://diamondcloud.pages.dev'||url.pathname!=='/identity/authorize')throw Error('Secure DIAMOND sign-in request is invalid.');
 location.assign(url.href);
}
async function signOut(){
 ++epoch;clear();
 const r=await fetch('/api/profile-photo/logout',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:header});
 if(!r.ok)throw Error('Could not confirm sign-out. Please retry.');
 const data=await r.json();if(data.ok!==true)throw Error('Could not confirm sign-out.');
}
window.DiamondSiteScopedAccount=Object.freeze({account,display,availability:()=>availability,refresh,signIn,signOut});
const url=new URL(location.href);
const result=url.searchParams.get('diamond_profile'),reason=url.searchParams.get('diamond_profile_reason');
if(result||reason){url.searchParams.delete('diamond_profile');url.searchParams.delete('diamond_profile_reason');history.replaceState(history.state,'',url.pathname+url.search+url.hash);}
const callbackMessages={
 'browser-context':'The sign-in returned in a different browser context or cookies were unavailable. Start again from the same DiamondSite window.',
 'expired-request':'This sign-in request expired. Use Sign-in/up to reconnect.',
 'declined':'The DIAMOND sign-in was cancelled or declined. Use Sign-in/up to reconnect.',
 'invalid-grant':'DIAMOND could not complete the secure sign-in. Please try again.',
 'identity-proof':'DIAMOND could not verify this account. Please reconnect using the same DIAMOND ID.',
 'session-proof':'Your trusted DIAMOND session could not be confirmed. Reconnect using the same DIAMOND ID.',
 'service-unavailable':'The secure identity service was temporarily unavailable. Please try again.'
};
let callbackNotice=result==='not-connected'?(callbackMessages[reason]||callbackMessages['service-unavailable']):'';
window.addEventListener('diamond:site-profile-session',()=>{if(account())callbackNotice='';});
window.DiamondSiteProfileNotice=()=>callbackNotice;
refresh(true).then(()=>{if(callbackNotice){const popover=document.getElementById('profilePopover');if(popover?.hidden)document.getElementById('memberAvatar')?.click();emit();}});
// An installed shell can return from the old read-only SDK callback.
// Do not treat the legacy identity as Site authority: make the one-time
// normal reconnect visible, without automatically issuing a new grant.
let legacyPrompted=false;
async function legacyEntry(){
 if(!window.DiamondSiteLegacyEntry||legacyPrompted||!window.DiamondIdentity?.hasVerifiedAccount?.())return;
 legacyPrompted=true;const verified=await refresh(true);if(verified||availability!=='signedout'){if(!verified)legacyPrompted=false;return;}
 const popover=document.getElementById('profilePopover');if(popover?.hidden)document.getElementById('memberAvatar')?.click();
 emit();
}
window.addEventListener('diamond:authenticated',legacyEntry);
window.addEventListener('diamond:site-profile-session',()=>{if(availability==='signedout')legacyEntry().catch(()=>{});});
legacyEntry().catch(()=>{});
window.addEventListener('focus',()=>refresh());window.addEventListener('pageshow',()=>refresh());
// A legacy SDK sign-out is not authority to revoke the independent Site
// account. Explicit Site logout calls signOut() directly.
})();
