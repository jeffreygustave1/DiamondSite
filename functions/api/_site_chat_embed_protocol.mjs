/* DIAMOND first-party embedded Chat authorization protocol. No identity is
 * accepted from Site browser or profile grants. Disabled without reviewed
 * private transport, separate cryptographic keys, schema and hard quota. */
export const CHAT='https://diamondchat.pages.dev',SITE='https://diamondsite.pages.dev';
export const CLIENT='diamondsite-chat-v1',AUD='diamondchat-embed-bridge-v1',SCOPE='chat-embed:access',REDIRECT=SITE+'/api/site-chat-embed?action=callback',TTL=120000,SESSION_TTL=1800000;
export const RENEW_SCOPE='chat-embed:renewable-v2',LINK_TTL=7*24*60*60*1000,RENEW_THRESHOLD=60000,RECEIPT_TTL=300000;
export const renewable=v=>v?.scope===RENEW_SCOPE;
const enc=new TextEncoder(),dec=new TextDecoder(),bytes=v=>enc.encode(JSON.stringify(v));
export const b64=v=>btoa(String.fromCharCode(...new Uint8Array(v))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export const unb64=v=>Uint8Array.from(atob(v.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-v.length%4)%4)),c=>c.charCodeAt(0));
export const token=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v),random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
export const sha=async v=>b64(await crypto.subtle.digest('SHA-256',typeof v==='string'?enc.encode(v):v));
export const bodyHash=v=>sha(bytes(v));
export const valid=v=>v&&Object.keys(v).sort().join(',')==='challenge,client,redirect,scope,state'&&v.client===CLIENT&&v.redirect===REDIRECT&&[SCOPE,RENEW_SCOPE].includes(v.scope)&&token(v.state)&&token(v.challenge);
export const requestFrom=p=>({client:p.get('client'),redirect:p.get('redirect'),scope:p.get('scope'),state:p.get('state'),challenge:p.get('challenge')});
export const response=(data,status=200,headers={})=>Response.json(data,{status,headers:{'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff',...headers}});
export const fail=(status=401)=>response({connected:false,error:status===503?'Connection temporarily unavailable.':'DIAMOND connection required.'},status);
export function cookie(req,name){return (req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||''}
export const setCookie=(name,value,max)=>name+'='+value+'; Path=/; Max-Age='+max+'; HttpOnly; Secure; SameSite=Lax';
export const bind=(db,sql,...args)=>db.prepare(sql).bind(...args);
export async function readText(req,max=20000){const declared=req.headers.get('content-length');if(declared&&(!/^\d+$/.test(declared)||Number(declared)>max))throw Error('Body too large');if(!req.body)return '';const reader=req.body.getReader(),parts=[];let total=0;try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>max){await reader.cancel();throw Error('Body too large')}parts.push(value)}}finally{reader.releaseLock()}const b=new Uint8Array(total);let offset=0;for(const part of parts){b.set(part,offset);offset+=part.length}return dec.decode(b)}
export async function readJson(req,max=20000){return JSON.parse(await readText(req,max))}
export async function seal(keyMaterial,aad,value){const k=await crypto.subtle.importKey('raw',unb64(keyMaterial),'AES-GCM',false,['encrypt']);const iv=crypto.getRandomValues(new Uint8Array(12)),data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(aad)},k,bytes(value));return b64(iv)+'.'+b64(data)}
export async function open(keyMaterial,aad,value){if(typeof value!=='string'||value.length>20000)throw Error('Invalid grant');const [iv,data,...rest]=value.split('.');if(rest.length||!iv||!data)throw Error('Invalid grant');const k=await crypto.subtle.importKey('raw',unb64(keyMaterial),'AES-GCM',false,['decrypt']);return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv),additionalData:bytes(aad)},k,unb64(data))))}
export async function proof(privateKey,path,body,now=Date.now()){const k=await crypto.subtle.importKey('jwk',JSON.parse(privateKey),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);const p=b64(bytes({iss:CLIENT,aud:AUD,scope:SCOPE,host:SITE,path,body:await bodyHash(body),jti:random(),exp:now+30000}));return p+'.'+b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},k,enc.encode(p)))}
export async function verifyProof(publicKey,path,body,signed,now=Date.now()){if(typeof signed!=='string'||signed.length>1500)return null;try{const [p,sig,...rest]=signed.split('.');if(rest.length)return null;const k=await crypto.subtle.importKey('jwk',JSON.parse(publicKey),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},k,unb64(sig),enc.encode(p)))return null;const v=JSON.parse(dec.decode(unb64(p)));return v.iss===CLIENT&&v.aud===AUD&&v.scope===SCOPE&&v.host===SITE&&v.path===path&&v.body===await bodyHash(body)&&token(v.jti)&&Number.isSafeInteger(v.exp)&&v.exp>now&&v.exp<=now+30000?v:null}catch{return null}}
export const grantAAD=[CLIENT,AUD,SCOPE,REDIRECT];
export const renewalAAD=[CLIENT,AUD,RENEW_SCOPE,REDIRECT,'renewal'];
export const revocationAAD=[CLIENT,AUD,RENEW_SCOPE,REDIRECT,'revoke-only'];


// Server-to-server transport authentication. Fixed canonical endpoint and
// separate shared MAC key; the independently signed Site proof remains required.
export const RELAY_PATH='/api/site-chat-embed-relay';
export async function relayMAC(secret,path,signed){
 if(!token(secret)||!['exchange','status','ask','renew','revoke'].includes(path)||typeof signed!=='string'||signed.length>1500)throw Error('Invalid transport');
 const key=await crypto.subtle.importKey('raw',unb64(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return b64(await crypto.subtle.sign('HMAC',key,bytes([CHAT+RELAY_PATH,CLIENT,AUD,path,signed])));
}
export async function verifyRelayMAC(secret,path,signed,mac){
 if(!token(secret)||!token(mac)||!['exchange','status','ask','renew','revoke'].includes(path)||typeof signed!=='string'||signed.length>1500)return false;
 try{const key=await crypto.subtle.importKey('raw',unb64(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);return await crypto.subtle.verify('HMAC',key,unb64(mac),bytes([CHAT+RELAY_PATH,CLIENT,AUD,path,signed]))}catch{return false}
}

// Only fixed server routes may call the isolated quota service. No account,
// IP, cookies, headers, browser body, or model content are forwarded.
export async function ingress(env,kind){
 if(!env.EMBED_INGRESS?.fetch)return 503;
 try{const r=await env.EMBED_INGRESS.fetch('https://diamond-embed-ingress.internal/consume/'+kind,{method:'POST'});return r.status===204?204:r.status===429?429:503}catch{return 503}
}
