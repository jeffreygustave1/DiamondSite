import assert from 'node:assert/strict';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const query='4600 Silver Hill Rd, Washington, DC 20233'; // published Census API example, not a user's address
const start=Date.now();
const response=await fetch(base+'/api/address-map',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({query,publicAddress:true,ai:true}),signal:AbortSignal.timeout(9000)});
assert.equal(response.status,200);assert.match(response.headers.get('cache-control')||'',/no-store/);const data=await response.json();assert.equal(data.provider,'us-census');assert.equal(data.status,'resolved');assert.equal(data.matches.length,1);assert.match(data.matches[0].label,/4600 SILVER HILL/i);assert(Math.abs(data.matches[0].lat-38.846)<.03);assert(Math.abs(data.matches[0].lon+76.927)<.03);assert.match(data.answer||'',/approximate|street.range|interpolated/i);console.log('Live public Census example and shared deterministic Core answer:',JSON.stringify({ms:Date.now()-start,provider:data.provider,status:data.status,label:data.matches[0].label,answer:data.answer}));
