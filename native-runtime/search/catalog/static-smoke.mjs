import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {searchStatic} from './static_search.mjs';
import assert from 'node:assert/strict';
const dir=resolve(process.argv[2]);
const manifest=JSON.parse(await readFile(resolve(dir,'manifest.json'),'utf8'));
for(const [q,want] of [['Roblox coding',92],['Roblox Luau',48],['NASA',2010],['NASA moon',47],['Haiti',16400],['ocean',210],['architecture',207],['Paris',620],['weather',41],['nonsensezzqqzz',0]]){
 const result=await searchStatic(manifest,q,{load:(path,size)=>readFile(resolve(dir,path))});
 assert.equal(result.matches,want,q);assert.equal(result.exact,true,q);
 console.log(JSON.stringify({q,matches:result.matches,displayed:result.results.length,providers:result.providerMatches,posts:result.postingBytes,docs:result.documentBytes,ms:result.elapsedMilliseconds,limited:result.windowLimited}));
}
const a=await searchStatic(manifest,'Haiti',{load:path=>readFile(resolve(dir,path)),page:1});
const b=await searchStatic(manifest,'Haiti',{load:path=>readFile(resolve(dir,path)),page:2});
assert.equal(a.matches,b.matches);assert.equal(new Set([...a.results,...b.results].map(x=>x.url)).size,a.results.length+b.results.length);
