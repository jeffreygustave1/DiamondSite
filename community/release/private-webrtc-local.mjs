// No actual microphone, camera, external ICE servers or production members.
// Real Chromium peer media through the actual signed synthetic private API.
// This proves local media only, not NAT traversal or a production relay.
import assert from 'node:assert/strict';
import {privateFixture} from './member-private.test.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_PATH||'playwright');
const f=await privateFixture({calls:true});
const {call,a,b,c}=f;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
const result=async(action,args,cookie,want=200)=>{const r=await call(action,args,cookie);assert.equal(r.status,want,await r.clone().text());return r.json();};
let ap,bp;
try{
 await result('friend-request',{handle:'member-beta'},a,201);await result('friend-accept',{handle:'member-alpha'},b);
 for(const cookie of [a,b])await result('call-preferences',{allowed:true,consent:true},cookie);
 const start=await result('call-start',{handle:'member-beta',kind:'video',consent:true},a,201),id=start.call.id;
 assert.equal((await call('call-state',{callId:id},c)).status,404);
 assert.equal((await call('call-signal',{callId:id,kind:'offer',payload:{type:'offer',sdp:'v=0\r\n'}},a)).status,403);
 assert.equal((await call('call-accept',{callId:id,consent:false},b)).status,400);
 await result('call-accept',{callId:id,consent:true},b);
 async function peer(label,color){
  const page=await browser.newPage();await page.setContent('<button id="consent">Start synthetic local media</button><canvas id="frame" width="160" height="120"></canvas>');
  await page.evaluate(({color,label})=>{
   window.mediaStarted=false;window.incoming=[];window.peerConnection=null;
   document.getElementById('consent').onclick=async()=>{
    const canvas=document.getElementById('frame'),ctx=canvas.getContext('2d');let n=0;
    const timer=setInterval(()=>{ctx.fillStyle=color;ctx.fillRect(0,0,160,120);ctx.fillStyle='#fff';ctx.fillText(label+' '+n++,12,30);},40);
    const track=canvas.captureStream(25).getVideoTracks()[0],audioContext=new AudioContext(),audioDest=audioContext.createMediaStreamDestination(),oscillator=audioContext.createOscillator();
    oscillator.frequency.value=220;const gain=audioContext.createGain();gain.gain.value=.025;oscillator.connect(gain).connect(audioDest);oscillator.start();await audioContext.resume();
    const stream=new MediaStream([track,...audioDest.stream.getAudioTracks()]);const pc=new RTCPeerConnection({iceServers:[]});
    window.localMedia=stream;window.peerConnection=pc;window.cleanup=()=>{stream.getTracks().forEach(t=>t.stop());oscillator.stop();audioContext.close();clearInterval(timer);pc.close();};
    pc.ontrack=e=>window.incoming.push(e.track);for(const t of stream.getTracks())pc.addTrack(t,stream);window.mediaStarted=true;
   };
  },{color,label});
  assert.equal(await page.evaluate(()=>window.mediaStarted),false);
  await page.click('#consent');await page.waitForFunction(()=>window.mediaStarted===true);return page;
 }
 ap=await peer('Alpha','#214080');bp=await peer('Beta','#804021');
 const offer=await ap.evaluate(async()=>{const pc=window.peerConnection;await pc.setLocalDescription(await pc.createOffer());if(pc.iceGatheringState!=='complete')await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('ICE gathering timeout')),10000);pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timeout);resolve();}};});return pc.localDescription.toJSON();});
 await result('call-signal',{callId:id,kind:'offer',payload:offer},a,201);
 const offered=(await result('call-signals',{callId:id},b)).signals;assert.equal(offered.length,1);
 const answer=await bp.evaluate(async offer=>{const pc=window.peerConnection;await pc.setRemoteDescription(offer);await pc.setLocalDescription(await pc.createAnswer());if(pc.iceGatheringState!=='complete')await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('ICE gathering timeout')),10000);pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timeout);resolve();}};});return pc.localDescription.toJSON();},offered[0].payload);
 await result('call-signal',{callId:id,kind:'answer',payload:answer},b,201);
 const answered=(await result('call-signals',{callId:id},a)).signals;assert.equal(answered.length,1);
 await ap.evaluate(answer=>window.peerConnection.setRemoteDescription(answer),answered[0].payload);
 for(const page of [ap,bp]){
  await page.waitForFunction(()=>window.peerConnection.connectionState==='connected'&&window.incoming.length>=2,{},{timeout:15000});
  await page.waitForFunction(async()=>{const stats=await window.peerConnection.getStats();const received=[...stats.values()].filter(v=>v.type==='inbound-rtp'&&v.bytesReceived>0);return received.some(v=>v.kind==='audio')&&received.some(v=>v.kind==='video');},{},{timeout:15000});
 }
 assert.equal((await call('call-signals',{callId:id},c)).status,404);
 await result('block',{handle:'member-alpha'},b);
 for(const cookie of [a,b]){assert.equal((await call('call-state',{callId:id},cookie)).status,404);assert.equal((await call('call-signals',{callId:id},cookie)).status,404);}
 for(const page of [ap,bp]){await page.evaluate(()=>window.cleanup());assert.equal(await page.evaluate(()=>window.peerConnection.connectionState==='closed'&&window.localMedia.getTracks().every(t=>t.readyState==='ended')),true);}
 assert.equal(f.db.raw.prepare('SELECT count(*) n FROM community_call_signals').get().n,0);
 console.log('PASS actual local Chromium bidirectional audio/video packets with signed synthetic verified pair; consent, outsider deny, block revokes signaling and closes all local tracks. No microphone/camera/paid STUN/TURN.');
}finally{for(const page of [ap,bp])if(page)await page.close().catch(()=>{});await browser.close();f.db.raw.close();f.account.raw.close();}
