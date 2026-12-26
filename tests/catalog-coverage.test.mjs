import test from "node:test";
import assert from "node:assert/strict";
import {gzipSync} from "node:zlib";
import {searchStatic,createSearchSession} from "../assets/diamond-catalog-search.mjs";
const gz=x=>gzipSync(JSON.stringify(x));
test("canonical duplicate URLs suppressed across visited pages, replay stable",async()=>{
 const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("fixture"))),b=((hash[0]<<8)+hash[1])%512;
 const ids=Array.from({length:30},(_,i)=>i+1),docs={};
 for(const id of ids)docs[id]=["NASA","Fixture "+id,"https://www.nasa.gov/fixture-"+id,""];
 docs[21]=["NASA","Fixture duplicate","https://nasa.gov/fixture-1/?utm_source=example#section",""];
 docs[22]=["NASA","Fixture duplicate same page","https://nasa.gov/fixture-23",""];
 const p=gz({fixture:[ids,ids]}),d=gz(docs);
 const m={version:1,bucketCount:512,blockSize:1024,indexedCatalogRecords:30,shards:[{shard:"0",count:30,ranges:[[1,30,"NASA"]],termSizes:{[b]:p.byteLength},docSizes:{0:d.byteLength}}]};
 const session=createSearchSession(),load=async(path)=>path.includes("/t")?p:d;
 const a=await searchStatic(m,"fixture",{load,session,page:1});
 const second=await searchStatic(m,"fixture",{load,session,page:2});
 assert.equal(a.results.length,20);assert.equal(a.matches,30);assert.equal(a.hasMore,true);
 assert.equal(second.results.length,8);assert.equal(second.matches,30);assert.equal(second.windowLimited,true);assert.equal(second.hasMore,false);
 const replay=await searchStatic(m,"fixture",{load,session,page:2});assert.deepEqual(replay.results,second.results);
 const prev=await searchStatic(m,"fixture",{load,session,page:1});assert.deepEqual(prev.results,a.results);
 assert.equal(second.displayLimit,400);assert.equal(second.pageLimit,20);
 await assert.rejects(()=>searchStatic(m,"fixture",{load,session,page:21}),/Invalid manifest or pagination/);
});
test("partial source failures never invent exact counts",async()=>{
 const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("fixture"))),b=((hash[0]<<8)+hash[1])%512;
 const m={version:1,bucketCount:512,blockSize:1024,indexedCatalogRecords:1,shards:[{shard:"0",count:1,ranges:[[1,1,"NASA"]],termSizes:{[b]:10},docSizes:{0:10}}]};
 const result=await searchStatic(m,"fixture",{session:createSearchSession(),load:async()=>{throw Error("fixture unavailable")}});
 assert.equal(result.exact,false);assert.equal(result.matches,null);assert.equal(result.hasMore,false);assert.equal(result.windowLimited,true);
});

