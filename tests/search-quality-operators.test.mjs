import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../functions/api/search.js',import.meta.url),'utf8');
const h=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {webMatch,rankWebResults,curatedWebResults,webURLKey,cleanText,fetchLocalIndex,fetchDuckDuckGo,fetchMojeekSearch,providerCooldown};').toString('base64'));
const item=(title,url,snippet='',source='Bing')=>({title,url,snippet,source});
test('accented and bilingual Haiti sources retain real topical coverage',()=>{
 const links=[item('Cuisine haïtienne','https://cuisine.example.org/haiti'),item('La cuisine d’Haïti','https://culture.example.org/creole'),item('Cuisine traditionnelle en Ayiti','https://food.example.org/recipe'),item('Cuisine créole en Haïti','https://heritage.example.org/food'),item('Random sports news','https://sports.example.org/news')];
 for(const link of links.slice(0,4))assert.equal(h.webMatch(link,'Haiti cuisine').coverage,1);
 assert.equal(h.rankWebResults(links,'Haiti cuisine').length,4);
 const bilingual=[item('Haiti Creole traditions','https://e1.example.org/a'),item('Creole culture in Haiti','https://e2.example.org/b'),item('Haiti Creole heritage','https://e3.example.org/c'),item('Traditions créoles haïtiennes','https://f1.example.org/a'),item('Culture créole d’Haïti','https://f2.example.org/b'),item('Patrimoine créole haïtien','https://f3.example.org/c')];assert.equal(h.rankWebResults(bilingual,'Haiti Creole').length,6);
 assert.ok(h.curatedWebResults('Haïti cuisine').length>=4);
 assert.equal(h.cleanText('Ha&#239;ti — cr&eacute;ole'), 'Haïti — créole');
 assert.ok(h.webMatch(item('Countries around the world','https://atlas.example.org/'),'country').coverage===1);
});
test('scope operators are enforced even if upstream provider ignores them',()=>{
 const links=[item('Haitian cuisine guide','https://uni.example.org/docs/haiti.pdf'),item('Haiti cuisine guide','https://uni.example.org/docs/haiti.html'),item('Haiti sports','https://uni.example.org/docs/sports.pdf'),item('Haiti cuisine guide','https://other.example.org/docs/haiti.pdf'),item('Haiti cuisine guide','https://uni.example.org/archive/haiti.pdf')];
 const results=h.rankWebResults(links,'Haiti site:uni.example.org intitle:"cuisine guide" inurl:docs filetype:pdf');
 assert.deepEqual(results.map(x=>x.url),[links[0].url]);
 assert.deepEqual(h.rankWebResults(links,'Haiti site:uni.example.org -inurl:archive filetype:pdf').map(x=>x.url).sort(),[links[0].url,links[2].url].sort());
 assert.equal(h.webMatch(links[0],'Haiti site:uni.example.org intitle:"cuisine guide"').terms.join(','),'haiti');
});
test('local search uses only topical terms and no DB call for scope-only requests',async()=>{
 let reads=0,bindings;const env={DB:{prepare(){reads++;return {bind(...args){bindings=args;return {all:async()=>({results:[]})}}}}}};
 await h.fetchLocalIndex(env,'Haiti cuisine site:example.org filetype:pdf intitle:"food guide"');assert.equal(reads,1);assert.equal(bindings[0],'"haiti" AND "cuisine"');
 await h.fetchLocalIndex(env,'site:example.org filetype:pdf');assert.equal(reads,1);
});
test('canonical URL key collapses only encoded unreserved characters, preserving meaningful path and parameters',()=>{
 assert.equal(h.webURLKey('https://example.org/%7euser?a=1&utm_source=x'),h.webURLKey('https://www.example.org/~user?a=1'));
 assert.notEqual(h.webURLKey('https://example.org/a%2Fb'),h.webURLKey('https://example.org/a/b'));
 assert.notEqual(h.webURLKey('https://example.org/?id=1'),h.webURLKey('https://example.org/?id=2'));
});
test('provider challenge/429 is not retried or bypassed and cooldown suppresses repeat calls',async()=>{
 const original=globalThis.fetch;let n=0;
 try{h.providerCooldown.clear();globalThis.fetch=async()=>{n++;return new Response('<form class="challenge-form"></form>')};
 await assert.rejects(h.fetchDuckDuckGo('Haiti','web'),/challenge/);assert.equal(n,1);await assert.rejects(h.fetchDuckDuckGo('Haiti','web'),/cooldown/);assert.equal(n,1);
 h.providerCooldown.clear();globalThis.fetch=async()=>{n++;return new Response('',{status:429,headers:{'Retry-After':'600'}})};
 await assert.rejects(h.fetchMojeekSearch('Haiti'),/restricted/);await assert.rejects(h.fetchMojeekSearch('Haiti'),/cooldown/);assert.equal(n,2);assert.ok(h.providerCooldown.get('mojeek')>Date.now()+590000);
 }finally{h.providerCooldown.clear();globalThis.fetch=original}
});
