/* Display only a freshly verified OIDC account's safe picture claim. Cloud owns
 * the private photo editor; its same-origin cookie endpoint must not be proxied
 * or loaded cross-site. Nothing here grants authorization or stores photos. */
(()=>{
  'use strict';
  const byId=id=>document.getElementById(id);
  const card=byId('diamondSiteAccountPreview'),trigger=byId('memberAvatar'),profilePopover=byId('profilePopover');
  const profileName=byId('diamondSiteProfileName'),profileId=byId('diamondSiteProfileId'),identityStatus=byId('diamondSiteIdentityStatus');
  const mainButton=byId('diamondIdMainButton'),picture=byId('diamondSiteProfilePicture'),actions=byId('diamondSiteProfilePictureActions');
  const upload=byId('diamondSiteProfilePhotoEditor'),view=byId('diamondSiteProfileView'),reconnect=byId('diamondSiteProfileReconnect');
  const dialog=byId('diamondSiteProfileViewDialog'),viewPhoto=byId('diamondSiteProfileViewPhoto'),viewName=byId('diamondSiteProfileViewName'),viewId=byId('diamondSiteProfileViewId'),viewClose=byId('diamondSiteProfileViewClose');
  if([card,trigger,profilePopover,profileName,profileId,identityStatus,mainButton,picture,actions,upload,view,reconnect,dialog,viewPhoto,viewName,viewId,viewClose].some(x=>!x))return;
  const photos=[...document.querySelectorAll('#memberAvatar .site-profile-photo,#diamondSiteAccountPreview .site-profile-photo')];
  const fallback='/assets/diamondsite-tab.gif?v=full-fit-20261222b';
  let expiryTimer=null,memberSubject='',displaySubject='',scopedSubject='',canonicalPhoto='';
  function clearCanonical(){if(canonicalPhoto)URL.revokeObjectURL(canonicalPhoto);canonicalPhoto='';}
  window.DiamondSiteProfileCrop?.bind({account:()=>displaySubject,onSaved:(subject,blob)=>{if(subject!==displaySubject)return;clearCanonical();canonicalPhoto=URL.createObjectURL(blob);sync();}});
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
  function fullId(value){const short=typeof value==='string'?value.replace(/@diamond\.com$/i,''):'';return /^[A-Za-z0-9._-]{3,32}$/.test(short)?short+'@Diamond.com':'';}
  function display(photo,source){
    const displayed=source||fallback;
    if(photo.getAttribute('src')===displayed){photo.classList.toggle('custom',!!source);return;}
    photo.classList.toggle('custom',!!source);
    if(source?.startsWith('https:'))photo.crossOrigin='anonymous';else photo.removeAttribute('crossorigin');
    photo.src=displayed;
  }
  for(const photo of [...photos,viewPhoto])photo.addEventListener('error',()=>{if(photo.classList.contains('custom'))display(photo,'');});
  function setActions(open){actions.hidden=!open;picture.setAttribute('aria-expanded',String(open));}
  function clearView(){display(viewPhoto,'');viewName.textContent='';viewId.textContent='';}
  function closeView(){if(dialog.open)dialog.close();clearView();}
  function sync(){
    clearTimeout(expiryTimer);
    let identity=null,connected=false,verified=false,displayIdentity=false,activeScoped='';
    if(!document.body.classList.contains('browser-private-mode'))try{
      const sdk=window.DiamondIdentity,scoped=window.DiamondSiteScopedAccount?.account?.(),hint=window.DiamondSiteScopedAccount?.display?.();
      connected=!!scoped||!!hint||sdk?.isSignedIn?.()===true;
      if(connected)identity=scoped||hint||sdk.getIdentity?.()||null;
      displayIdentity=!!identity&&typeof identity.sub==='string'&&identity.sub.length>0&&identity.sub.length<=256&&!!fullId(identity.diamondId)&&Number.isFinite(identity.expiresAt)&&identity.expiresAt>Date.now();
      verified=displayIdentity&&(!!scoped||!hint&&sdk?.hasVerifiedAccount?.()===true);activeScoped=scoped?.sub||'';
    }catch{identity=null;connected=false;verified=false;displayIdentity=false;}
    const subject=verified?identity.sub:'',displayed=displayIdentity?identity.sub:'';
    if(displayed!==displaySubject||!displayed||(scopedSubject&&activeScoped!==scopedSubject)){setActions(false);closeView();clearCanonical();window.DiamondSiteProfileCrop?.clear();}
    scopedSubject=activeScoped;
    displaySubject=displayed;memberSubject=subject;
    const availability=window.DiamondSiteScopedAccount?.availability?.()||'checking';
    const checking=availability==='checking',unavailable=availability==='unavailable';
    const scopedAccount=window.DiamondSiteScopedAccount?.account?.();
    card.dataset.accountState=scopedAccount?'member':checking?'checking':unavailable?'unavailable':connected?'connected':'guest';
    const name=displayIdentity&&typeof identity.name==='string'&&!/[\x00-\x1f\x7f]/.test(identity.name)?identity.name.trim().slice(0,120):'';
    const full=displayIdentity?fullId(identity.diamondId):'';
    // Session-restored identity is only a display hint; never grants photo,
    // private memory, account actions, or authority. Reconnect remains visible.
    profileName.textContent=name||full.replace(/@Diamond\.com$/,'')||'DIAMOND ID';
    profileId.textContent=full;profileId.hidden=!displayIdentity;
    identityStatus.hidden=displayIdentity;
    if(!connected)identityStatus.textContent='Use your DIAMOND ID to connect this browser across the Diamond ecosystem.';
    if(!scopedAccount&&connected){identityStatus.hidden=false;identityStatus.textContent='Reconnect once to restore a verified DIAMOND session in this browser.';}
    if(checking||unavailable){identityStatus.hidden=false;identityStatus.textContent=checking?'Checking your DIAMOND session…':'Could not check your DIAMOND session. Retry to restore it.';}
    const notice=window.DiamondSiteProfileNotice?.();if(!scopedAccount&&notice&&!checking){identityStatus.hidden=false;identityStatus.textContent=notice;}
    const source=displayIdentity?(canonicalPhoto||(verified?supportedPicture(identity.picture):'')):'';
    for(const photo of photos)display(photo,source);
    picture.disabled=!displayIdentity;
    reconnect.hidden=!connected||checking||unavailable||!!scopedAccount&&(!scopedAccount.canRenew||scopedAccount.renewable);
    reconnect.textContent='Reconnect once to keep this browser signed in';
    if(dialog.open&&displayIdentity){display(viewPhoto,source);viewName.textContent=name||'DIAMOND ID';viewId.textContent=full;byId('diamondSiteProfileViewStatus').hidden=!!source||verified;}
    if(identity&&Number.isFinite(identity.expiresAt)&&identity.expiresAt>Date.now())expiryTimer=setTimeout(sync,Math.min(identity.expiresAt-Date.now()+1,2147483647));
    return displayIdentity;
  }
  picture.addEventListener('click',()=>{if(sync())setActions(actions.hidden);});
  upload.addEventListener('click',event=>{event.preventDefault();if(!sync())return;setActions(false);window.DiamondSiteProfileCrop?.choose(displaySubject);});
  view.addEventListener('click',()=>{
    if(!sync()||profilePopover.hidden||dialog.open||typeof dialog.showModal!=='function')return;
    setActions(false);dialog.showModal();sync();viewClose.focus({preventScroll:true});
  });
  reconnect.addEventListener('click',async()=>{if(!displaySubject)return;try{await window.DiamondSiteScopedAccount.signIn(displaySubject);}catch(e){identityStatus.hidden=false;identityStatus.textContent=e.message||'Could not reconnect DIAMOND ID.';}});
  viewClose.addEventListener('click',closeView);
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeView();});
  dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeView();});
  dialog.addEventListener('close',()=>{if(dialog.open)return;clearView();if(!profilePopover.hidden&&!picture.disabled)picture.focus({preventScroll:true});else trigger.focus({preventScroll:true});});
  // Closing the browser-owned account menu must not leave its nested actions
  // exposed the next time it is opened; no listener touches browser navigation.
  new MutationObserver(()=>{if(profilePopover.hidden)setActions(false);}).observe(profilePopover,{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('diamond:authenticated',sync);
  window.addEventListener('diamond:site-profile-session',sync);
  window.addEventListener('diamond:signedout',sync);
  trigger.addEventListener('click',async()=>{if(!sync()||profilePopover.hidden||!displaySubject)return;const expected=displaySubject;
    try{const r=await fetch('/api/profile-photo',{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'X-Diamond-Profile':'1','X-Diamond-Expected-Sub':expected,accept:'image/jpeg'}});
      if(expected!==displaySubject)return;if(!r.ok||r.headers.get('content-type')!=='image/jpeg'||r.headers.get('x-diamond-sub')!==expected){clearCanonical();sync();return;}
      const b=await r.blob();if(expected!==displaySubject||!b.size||b.size>131072)return;clearCanonical();canonicalPhoto=URL.createObjectURL(b);sync();
    }catch{if(expected===displaySubject){clearCanonical();sync();}}
  });
  window.addEventListener('pageshow',sync);
  window.addEventListener('focus',sync);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync();});
  sync();
})();
