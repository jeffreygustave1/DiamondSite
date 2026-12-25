/* Crop math and JPEG limits ported from the reviewed DIAMONDCloud profile editor.
 * All decoding and crop selection stays in DiamondSite. Save requires a dedicated
 * same-origin BFF, never direct access to the authority's private cookie endpoint. */
(()=>{
'use strict';
const get=id=>document.getElementById(id);
const file=get('diamondSiteProfilePhotoFile'),dialog=get('diamondSiteCrop'),preview=get('diamondSiteCropPreview'),zoom=get('diamondSiteCropZoom'),x=get('diamondSiteCropX'),y=get('diamondSiteCropY'),save=get('diamondSiteCropSave'),cancel=get('diamondSiteCropCancel'),reset=get('diamondSiteCropReset'),status=get('diamondSiteCropStatus');
if([file,dialog,preview,zoom,x,y,save,cancel,reset,status].some(v=>!v))return;
let crop=null,busy=false,drag=null,subject='',epoch=0,readAccount=()=>'',readProof=()=>null,saved=()=>{},abort=null,poll=null,authorized=false;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function area(){const {im,zoom,x,y}=crop,side=Math.min(im.width,im.height)/zoom;return {side,left:(im.width-side)*x,top:(im.height-side)*y};}
function draw(canvas,size){const {left,top,side}=area(),ctx=canvas.getContext('2d',{alpha:false});canvas.width=canvas.height=size;ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.drawImage(crop.im,left,top,side,side,0,0,size,size);}
function update(){if(!crop)return;zoom.value=String(crop.zoom);x.value=String(Math.round(crop.x*1000));y.value=String(Math.round(crop.y*1000));const {side}=area();x.disabled=busy||crop.im.width-side<.01;y.disabled=busy||crop.im.height-side<.01;draw(preview,320);}
function controls(value){busy=value;for(const c of [zoom,save,cancel,reset])c.disabled=value;update();}
function clear(){++epoch;clearInterval(poll);poll=null;authorized=false;save.textContent='Save profile picture';abort?.abort();abort=null;drag=null;if(crop){URL.revokeObjectURL(crop.source);crop.im.width=crop.im.height=1;crop=null;}preview.getContext('2d').clearRect(0,0,preview.width,preview.height);subject='';busy=false;status.textContent='';file.value='';if(dialog.open)dialog.close();}
function valid(expected){return !!expected&&readAccount()===expected;}
function move(dx,dy){if(!crop||busy)return;const {side}=area(),w=crop.im.width-side,h=crop.im.height-side;if(w>.01)crop.x=clamp(crop.x+dx*side/w,0,1);if(h>.01)crop.y=clamp(crop.y+dy*side/h,0,1);update();}
async function open(chosen,expected,seq){
 if(!['image/jpeg','image/png','image/webp','image/gif'].includes(chosen.type)||chosen.size>10*1024*1024)throw Error('Choose a photo up to 10 MB.');
 const source=URL.createObjectURL(chosen),im=new Image();
 try{
 await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(Error('Choose a readable photo.'));im.src=source;});
 if(seq!==epoch||!valid(expected))throw Error('Your account changed.');
 if(!im.naturalWidth||!im.naturalHeight||im.naturalWidth*im.naturalHeight>25000000)throw Error('Choose a smaller photograph.');
 const frozen=document.createElement('canvas');frozen.width=im.naturalWidth;frozen.height=im.naturalHeight;frozen.getContext('2d').drawImage(im,0,0);
 crop={source,im:frozen,zoom:1,x:.5,y:.5};controls(false);dialog.showModal();preview.focus();await checkAuth(expected,seq);
 }catch(e){URL.revokeObjectURL(source);throw e;}
}
async function encode(){if(!crop)throw Error('Choose a photo first.');const canvas=document.createElement('canvas');for(const size of [512,384,256]){draw(canvas,size);for(const quality of [.88,.75,.6,.45]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(blob?.type==='image/jpeg'&&blob.size>0&&blob.size<=131072)return blob;}}throw Error('Could not resize this photograph.');}
zoom.addEventListener('input',()=>{if(!crop||busy)return;const a=area(),cx=a.left+a.side/2,cy=a.top+a.side/2;crop.zoom=Number(zoom.value);const {side}=area(),w=crop.im.width-side,h=crop.im.height-side;crop.x=w>.01?clamp((cx-side/2)/w,0,1):.5;crop.y=h>.01?clamp((cy-side/2)/h,0,1):.5;update();});
x.addEventListener('input',()=>{if(crop&&!busy){crop.x=Number(x.value)/1000;update();}});y.addEventListener('input',()=>{if(crop&&!busy){crop.y=Number(y.value)/1000;update();}});
reset.addEventListener('click',()=>{if(crop&&!busy){crop.zoom=1;crop.x=crop.y=.5;update();}});
preview.addEventListener('pointerdown',e=>{if(crop&&!busy&&e.isPrimary&&e.button===0){drag={id:e.pointerId,x:e.clientX,y:e.clientY};preview.setPointerCapture(e.pointerId);}});
preview.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const r=preview.getBoundingClientRect();move((drag.x-e.clientX)/r.width,(drag.y-e.clientY)/r.height);drag.x=e.clientX;drag.y=e.clientY;});
for(const event of ['pointerup','pointercancel','lostpointercapture'])preview.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
preview.addEventListener('keydown',e=>{const step=e.shiftKey?.1:.025,directions={ArrowLeft:[step,0],ArrowRight:[-step,0],ArrowUp:[0,step],ArrowDown:[0,-step]};if(directions[e.key]){e.preventDefault();move(...directions[e.key]);}});
cancel.addEventListener('click',()=>{if(!busy)clear();});dialog.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();if(!busy)clear();});
dialog.addEventListener('click',e=>{e.stopPropagation();if(e.target===dialog&&!busy){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)clear();}});
file.addEventListener('change',async()=>{const chosen=file.files[0];file.value='';if(!chosen||!valid(subject))return;const expected=subject,seq=epoch;try{await open(chosen,expected,seq);}catch(e){if(seq===epoch){clear();if(valid(expected))alert(e.message);}}});
async function checkAuth(expected,seq){
 try{
  const r=await fetch('/api/profile-photo/status',{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'X-Diamond-Profile':'1','X-Diamond-Expected-Sub':expected}});
  if(seq!==epoch||!valid(expected))return;
  if(!r.ok){authorized=false;status.textContent='Secure profile picture service is unavailable. Your photo has not been sent.';return;}
  authorized=(await r.json())?.authorized===true;
  if(authorized){clearInterval(poll);poll=null;save.textContent='Save profile picture';status.textContent='Ready to securely save your cropped picture.';}
  else{save.textContent='Authorize profile update';if(!poll)status.textContent='To save your crop, authorize this account once. Your picture stays here.';}
 }catch{if(seq===epoch)status.textContent='Secure profile picture service is unavailable.';}
}
save.addEventListener('click',async()=>{
 if(!crop||busy||!valid(subject))return;const expected=subject,seq=epoch;
 if(!authorized){
  const accessToken=readProof();if(!accessToken){status.textContent='Reconnect your DIAMOND account before saving. Your picture has not been sent.';return;}
  // Open only after the member explicitly chooses authorization, never on
  // file selection or crop. The crop and original page remain untouched.
  const popup=window.open('about:blank','_blank','popup,width=460,height=700');
  if(!popup){status.textContent='Allow the secure authorization window to continue. Your photo has not been sent.';return;}
  try{popup.opener=null;}catch{}
  controls(true);status.textContent='Opening secure profile authorization…';
  try{
   const r=await fetch('/api/profile-photo/start',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json','X-Diamond-Profile':'1'},body:JSON.stringify({sub:expected,accessToken})});
   if(!r.ok)throw Error('Could not authorize this account. Your picture has not been sent.');
   const data=await r.json(),u=new URL(data.authorizationURL);
   if(u.origin!=='https://diamondcloud.pages.dev'||u.pathname!=='/identity/authorize')throw Error('Invalid authorization route.');
   if(seq!==epoch||!valid(expected)){popup.close();return;}
   popup.location.replace(u.href);status.textContent='Approve the profile update in the secure window, then return here.';
   controls(false);let checks=0;clearInterval(poll);poll=setInterval(()=>{if(++checks>20||seq!==epoch||!valid(expected)){clearInterval(poll);poll=null;return;}checkAuth(expected,seq);},5000);
  }catch(e){try{popup.close()}catch{}if(seq===epoch){controls(false);status.textContent=e.message;}}
  return;
 }
 controls(true);status.textContent='Saving profile picture…';abort=new AbortController();
 try{
  const blob=await encode();if(seq!==epoch||!valid(expected))return;
  const r=await fetch('/api/profile-photo',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal:abort.signal,headers:{'Content-Type':'image/jpeg','X-Diamond-Profile':'1','X-Diamond-Expected-Sub':expected,accept:'application/json'},body:blob});
  if(seq!==epoch||!valid(expected))return;
  if(!r.ok)throw Error(r.status===401||r.status===403?'Secure profile authorization required. Your photo has not been saved.':r.status===429?'Please wait before trying again.':'Profile picture could not be saved.');
  const ack=await r.json();if(ack?.ok!==true||ack.sub!==expected)throw Error('Profile picture save could not be confirmed.');
  const canonical=await fetch('/api/profile-photo',{credentials:'same-origin',cache:'no-store',redirect:'error',signal:abort.signal,headers:{'X-Diamond-Profile':'1','X-Diamond-Expected-Sub':expected,accept:'image/jpeg'}});
  if(seq!==epoch||!valid(expected))return;
  if(!canonical.ok||canonical.headers.get('content-type')!=='image/jpeg'||canonical.headers.get('x-diamond-sub')!==expected)throw Error('Saved picture could not be reloaded.');
  const image=await canonical.blob();if(!image.size||image.size>131072||seq!==epoch||!valid(expected))throw Error('Saved picture could not be reloaded.');
  saved(expected,image);clear();
 }catch(e){if(seq===epoch&&valid(expected)){controls(false);status.textContent=e.message||'Profile picture could not be saved.';}}
});
window.addEventListener('focus',()=>{if(crop&&!busy&&!authorized)checkAuth(subject,epoch);});
window.addEventListener('pagehide',clear);
window.DiamondSiteProfileCrop=Object.freeze({bind({account,proof,onSaved}){readAccount=account;readProof=proof;saved=onSaved;},choose(expected){if(!valid(expected))return;clear();subject=expected;file.click();},clear});
})();
