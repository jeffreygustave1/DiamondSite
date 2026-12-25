/* Display only a freshly verified OIDC account's safe picture claim. Cloud owns
 * the private photo editor; its same-origin cookie endpoint must not be proxied
 * or loaded cross-site. Nothing here grants authorization or stores photos. */
(()=>{
  'use strict';
  const card=document.getElementById('diamondSiteAccountPreview');
  const trigger=document.getElementById('memberAvatar');
  const profileName=document.getElementById('diamondSiteProfileName');
  const identityStatus=document.getElementById('diamondSiteIdentityStatus');
  const mainButton=document.getElementById('diamondIdMainButton');
  const upload=document.getElementById('diamondSiteProfilePhotoEditor');
  const note=document.getElementById('diamondSiteProfilePhotoNote');
  const reconnect=document.getElementById('diamondSiteProfileReconnect');
  if(!card||!trigger||!profileName||!identityStatus||!mainButton||!upload||!note||!reconnect)return;
  const photos=[...document.querySelectorAll('#memberAvatar .site-profile-photo,#diamondSiteAccountPreview .site-profile-photo')];
  const fallback='/assets/diamondsite-tab.gif?v=full-fit-20261222b';
  let expiryTimer=null;
  // A verified UserInfo picture is optional. Avoid arbitrary external URLs,
  // SVG, credentials, cookies, tracking parameters and unsafe/oversized data.
  function supportedPicture(value){
    if(typeof value!=='string'||value.length>174800)return '';
    if(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))return value;
    try{
      const url=new URL(value);
      if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search||url.port)return '';
      if(url.hostname==='lh3.googleusercontent.com'&&/^\/a-?\/[A-Za-z0-9_=-]+$/.test(url.pathname))return url.href;
    }catch{}
    return '';
  }
  function display(photo,source){
    const displayed=source||fallback;
    if(photo.getAttribute('src')===displayed){photo.classList.toggle('custom',!!source);return;}
    photo.classList.toggle('custom',!!source);
    if(source?.startsWith('https:'))photo.crossOrigin='anonymous';else photo.removeAttribute('crossorigin');
    photo.src=displayed;
  }
  for(const photo of photos)photo.addEventListener('error',()=>{if(photo.classList.contains('custom'))display(photo,'');});
  function sync(){
    clearTimeout(expiryTimer);
    let identity=null,connected=false,verified=false;
    if(!document.body.classList.contains('browser-private-mode'))try{
      const sdk=window.DiamondIdentity;
      connected=sdk?.isSignedIn?.()===true;
      if(connected)identity=sdk.getIdentity?.()||null;
      verified=!!identity&&sdk?.hasVerifiedAccount?.()===true&&typeof identity.sub==='string'&&!!identity.sub&&Number.isFinite(identity.expiresAt)&&identity.expiresAt>Date.now();
    }catch{identity=null;connected=false;verified=false;}
    card.dataset.accountState=verified?'member':connected?'connected':'guest';
    const name=verified&&typeof identity.name==='string'?identity.name.trim().slice(0,120):'';
    profileName.textContent=name||'DIAMOND account';
    if(!connected){identityStatus.textContent='Use your DIAMOND ID to connect this browser across the Diamond ecosystem.';mainButton.textContent='Sign in, sign up';}
    const source=verified?supportedPicture(identity.picture):'';
    for(const photo of photos)display(photo,source);
    upload.hidden=!verified;note.hidden=!verified;reconnect.hidden=!connected||verified;
    if(identity&&Number.isFinite(identity.expiresAt)&&identity.expiresAt>Date.now())expiryTimer=setTimeout(sync,Math.min(identity.expiresAt-Date.now()+1,2147483647));
  }
  window.addEventListener('diamond:authenticated',sync);
  window.addEventListener('diamond:signedout',sync);
  trigger.addEventListener('click',sync);
  window.addEventListener('pageshow',sync);
  window.addEventListener('focus',sync);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync();});
  sync();
})();
