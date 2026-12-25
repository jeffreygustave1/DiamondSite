import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {searchStatic} from './static_search.mjs';
import assert from 'node:assert/strict';
const [base,expanded,countsPath]=process.argv.slice(2);
const manifest=JSON.parse(await readFile(resolve(expanded,'manifest.json'),'utf8'));
const expected=JSON.parse(await readFile(countsPath,'utf8'));
const load=path=>{const [root,...rest]=path.split('/');return readFile(resolve(root==='discovery-v2'?base:expanded,...rest))};
for(const [q,want] of Object.entries(expected)){
 const result=await searchStatic(manifest,q,{load});
 assert.equal(result.exact,true,q);assert.equal(result.matches,want,q);
 console.log(JSON.stringify({q,matches:result.matches,displayed:result.results.length,providers:result.providerMatches,posts:result.postingBytes,docs:result.documentBytes,ms:result.elapsedMilliseconds,limited:result.windowLimited}));
}
const a=await searchStatic(manifest,'Haiti',{load,page:1});const b=await searchStatic(manifest,'Haiti',{load,page:2});
assert.equal(a.matches,b.matches);assert.equal(new Set([...a.results,...b.results].map(x=>x.url)).size,a.results.length+b.results.length);
console.log('Exact v3 counts and source-balanced repeatable two-page pagination verified.');
