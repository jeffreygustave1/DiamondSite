import {readFile} from 'node:fs/promises';import {resolve} from 'node:path';import {searchStatic} from './static_search.mjs';import assert from 'node:assert/strict';
const [base,expanded,newest,countsPath]=process.argv.slice(2);
const m=JSON.parse(await readFile(resolve(newest,'manifest.json'),'utf8'));const expected=JSON.parse(await readFile(countsPath,'utf8'));
const root={'discovery-v2':base,'discovery-v3':expanded,'discovery-v4':newest};
const load=path=>{const [collection,...rest]=path.split('/');assert.ok(root[collection]);return readFile(resolve(root[collection],...rest))};
for(const [q,want] of Object.entries(expected)){
 const r=await searchStatic(m,q,{load});assert.equal(r.exact,true,q);assert.equal(r.matches,want,q);
 console.log(JSON.stringify({q,matches:r.matches,displayed:r.results.length,providers:r.providerMatches,posts:r.postingBytes,docs:r.documentBytes,ms:r.elapsedMilliseconds,limited:r.windowLimited}));
}
const a=await searchStatic(m,'Haiti',{load,page:1});const b=await searchStatic(m,'Haiti',{load,page:2});assert.equal(a.matches,b.matches);assert.equal(new Set([...a.results,...b.results].map(x=>x.url)).size,a.results.length+b.results.length);
console.log('Exact combined v4 counts and repeatable pagination verified.');
