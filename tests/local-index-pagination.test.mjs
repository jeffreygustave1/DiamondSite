import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
const source=await readFile(new URL('../functions/api/search.js',import.meta.url),'utf8');
const imp=()=>import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {fetchLocalIndex,webURLKey,KNOWN_D1_RESET};').toString('base64'));
const {fetchLocalIndex,webURLKey,onRequestGet}=await imp();
function fixture(t,matching){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`CREATE TABLE search_pages(id INTEGER PRIMARY KEY, title TEXT, url TEXT, hostname TEXT, description TEXT, body_text TEXT, fetched_at TEXT);
 CREATE VIRTUAL TABLE search_pages_fts USING fts5(title,description,body_text,content='search_pages',content_rowid='id',tokenize='unicode61');`);
 const insert=db.prepare('INSERT INTO search_pages VALUES(?,?,?,?,?,?,?)');
 db.exec('BEGIN');
 for(let i=1;i<=matching+100;i++){const hit=i<=matching;insert.run(i,hit?'Synthetic atlas '+i:'Unrelated polar '+i,'https://publisher'+i+'.example/page-'+i,'publisher'+i+'.example',hit?'Synthetic atlas entry':'Polar weather',hit?'A synthetic atlas reference and relevant directory.':'Unrelated literature.','2026-12-25T00:00:00Z');}
 db.exec("INSERT INTO search_pages_fts(search_pages_fts) VALUES('rebuild');COMMIT");
 const calls=[];let sqlPlan;
 const DB={prepare(sql){return {bind(...args){calls.push({sql,args});return {async all(){sqlPlan=db.prepare('EXPLAIN QUERY PLAN '+sql).all(...args);return {results:db.prepare(sql).all(...args)};}}}}}};
 return {DB,calls,plan:()=>sqlPlan};
}
const request=(page=0,providers=null)=>new Request('https://diamondsite.pages.dev/api/search?'+new URLSearchParams({q:'synthetic atlas',kind:'web',page:String(page),...(providers===null?{}:{providers})}));
async function mockedProviders(fn){const old=globalThis.fetch,requests=[];try{globalThis.fetch=async input=>{requests.push(new URL(input).hostname);return new URL(input).hostname==='en.wikipedia.org'?Response.json({query:{pages:{}}}):new Response('')};return await fn(requests);}finally{globalThis.fetch=old;}}
test('real 400-row FTS corpus: 10 bounded local pages are distinct and a real sentinel determines continuation',async t=>{
 const {DB,calls,plan}=fixture(t,300),seen=new Set();
 for(let page=0;page<10;page++){
  const rows=await fetchLocalIndex({DB},'synthetic atlas',page);
  assert.equal(rows.length,24);assert.equal(rows.moreAvailable,page<9);
  assert(rows.every(x=>x.source==='DiamondSite Index'&&x.title.includes('Synthetic atlas')));
  for(const row of rows){const key=webURLKey(row);assert(!seen.has(key));seen.add(key);}
  assert.deepEqual(calls[page].args,['"synthetic" AND "atlas"',241,'%synthetic atlas%',25,page*24]);
  assert.match(calls[page].sql,/AS MATERIALIZED/);assert.match(calls[page].sql,/ORDER BY rowid LIMIT \?/);
 }
 assert.equal(seen.size,240);assert.equal(calls.length,10);assert.equal((await fetchLocalIndex({DB},'synthetic atlas',10)).length,0);assert.equal(calls.length,10);
 const detail=plan().map(x=>x.detail);assert(detail.some(x=>/MATERIALIZE candidates/.test(x)));assert(detail.some(x=>/VIRTUAL TABLE INDEX/.test(x)));assert(detail.some(x=>/SEARCH p USING INTEGER PRIMARY KEY/.test(x)));
 console.log('Bounded real SQL plan',detail);
});
test('API advertises selected index continuation only while another genuine candidate exists',async t=>{
 const {DB,calls}=fixture(t,55);
 await mockedProviders(async network=>{
  const first=await(await onRequestGet({request:request(),env:{DB}})).json();
  assert.equal(first.results.length,24);assert.equal(first.hasMore,true);assert.deepEqual(first.nextSources,['index']);assert.equal(first.nextPage,1);assert.equal(calls.length,1);
  assert(!Object.hasOwn(first,'total'));assert(first.providerStatus.some(x=>x.name==='DiamondSite Index'&&x.morePossible));
  network.length=0;
  const second=await(await onRequestGet({request:request(1,'index'),env:{DB}})).json();
  assert.equal(second.results.length,24);assert.deepEqual(second.nextSources,['index']);assert.equal(network.length,0);assert.equal(calls.length,2);
  const third=await(await onRequestGet({request:request(2,'index'),env:{DB}})).json();
  assert.equal(third.results.length,7);assert.equal(third.hasMore,false);assert.deepEqual(third.nextSources,[]);assert.equal(calls.length,3);
  assert.equal(new Set([...first.results,...second.results,...third.results].map(webURLKey)).size,55);assert.equal(network.length,0);
  const noIndex=await(await onRequestGet({request:request(3,'bing'),env:{DB}})).json();
  assert.equal(calls.length,3);assert(noIndex.providerStatus.some(x=>x.name==='DiamondSite Index'&&x.status==='not-selected'));
  const end=await(await onRequestGet({request:request(10,'index'),env:{DB}})).json();assert.equal(end.hasMore,false);assert.equal(calls.length,3);
 });
});
test('continuation quota failures pause D1 until UTC reset without other provider calls',async()=>{
 const module=await import('data:text/javascript;base64,'+Buffer.from(source+'\n// quota fixture instance').toString('base64'));
 let reads=0;
 const DB={prepare(){reads++;return {bind(){return {async all(){throw Error('D1_ERROR: account exceeded daily row read limit')}}}}}};
 await mockedProviders(async network=>{
  const once=await(await module.onRequestGet({request:request(1,'index'),env:{DB}})).json();assert.equal(reads,1);assert(once.partial);assert(once.providerStatus.some(x=>x.name==='DiamondSite Index'&&x.status==='quota-paused'));assert.equal(once.hasMore,false);
  const again=await(await module.onRequestGet({request:request(2,'index'),env:{DB}})).json();assert.equal(reads,1);assert(again.providerStatus.some(x=>x.name==='DiamondSite Index'&&x.status==='quota-paused'));assert.equal(network.length,0);
 });
});
