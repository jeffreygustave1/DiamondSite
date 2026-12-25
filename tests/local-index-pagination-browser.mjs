import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=fileURLToPath(new URL('../',import.meta.url)),baseDirectory=resolve(root);
const searchSource=await readFile(new URL('../functions/api/search.js',import.meta.url),'utf8');
const {onRequestGet}=await import('data:text/javascript;base64,'+Buffer.from(searchSource).toString('base64'));
const db=new DatabaseSync(':memory:');db.exec(`CREATE TABLE search_pages(id INTEGER PRIMARY KEY,title TEXT,url TEXT,hostname TEXT,description TEXT,body_text TEXT,fetched_at TEXT);
CREATE VIRTUAL TABLE search_pages_fts USING fts5(title,description,body_text,content='search_pages',content_rowid='id',tokenize='unicode61');`);
const insert=db.prepare('INSERT INTO search_pages VALUES(?,?,?,?,?,?,?)');
for(let i=1;i<=55;i++)insert.run(i,'Synthetic atlas entry '+i,'https://publisher'+i+'.example/atlas/'+i,'publisher'+i+'.example','Synthetic atlas','Genuine synthetic atlas directory entry','2026-12-25T00:00:00Z');db.exec("INSERT INTO search_pages_fts(search_pages_fts) VALUES('rebuild')");
let localQueries=0;const DB={prepare(sql){return {bind(...args){return {async all(){localQueries++;return {results:db.prepare(sql).all(...args)};}}}}}};
const calls=[],network=[],originalFetch=globalThis.fetch;
globalThis.fetch=async input=>{const url=new URL(input);network.push(url.hostname);return url.hostname==='en.wikipedia.org'?Response.json({query:{pages:{}}}):new Response('');};
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.gif':'image/gif','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/search'){
   calls.push({page:Number(url.searchParams.get('page')||0),providers:url.searchParams.get('providers'),kind:url.searchParams.get('kind')});
   const result=await onRequestGet({request:new Request('https://diamondsite.pages.dev'+req.url),env:{DB}});res.writeHead(result.status,{'content-type':'application/json'}).end(await result.text());return;
  }
  if(url.pathname.startsWith('/api/')){res.writeHead(200,{'content-type':'application/json'}).end('{}');return;}
  const target=resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
  if(target!==baseDirectory&&!target.startsWith(baseDirectory+sep))throw Error();if(!(await stat(target)).isFile())throw Error();res.writeHead(200,{'content-type':types[extname(target)]||'application/octet-stream'}).end(await readFile(target));
 }catch{res.writeHead(404).end();}
});
await new Promise((r,j)=>server.listen(0,'127.0.0.1',r).once('error',j));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});const page=await context.newPage();
 await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.locator('#browserAddress').fill('synthetic atlas');await page.locator('#browserAddress').press('Enter');await page.locator('[data-search-result]').first().waitFor();
 for(const [category,width] of [['all',1366],['web',390]]){
  await page.setViewportSize({width,height:844});
  if(category==='web'){await page.locator('.tab[data-kind="web"]').click();await page.waitForFunction(()=>document.querySelectorAll('[data-search-result]').length===24);}
  const more=page.locator('[data-search-more]');await more.waitFor();assert.equal(await more.getAttribute('data-providers'),'index');assert.equal(await page.locator('[data-search-result]').count(),24);
  const n=network.length,q=localQueries;
  await more.click();await page.waitForFunction(()=>document.querySelectorAll('[data-search-result]').length===48);assert.equal(await more.getAttribute('data-providers'),'index');
  await more.click();await page.waitForFunction(()=>document.querySelectorAll('[data-search-result]').length===55);assert.equal(await more.count(),0);
  const keys=await page.locator('[data-search-result]').evaluateAll(a=>a.map(x=>x.dataset.searchResult));
  assert.equal(keys.length,55);assert.equal(new Set(keys).size,55);assert(keys.every(key=>key&&key.includes('publisher')));
  assert.deepEqual(calls.slice(-3),[{page:0,providers:null,kind:'web'},{page:1,providers:'index',kind:'web'},{page:2,providers:'index',kind:'web'}]);
  assert.equal(localQueries-q,2);assert.equal(network.length,n);
  console.log('Real synthetic FTS through actual DiamondSite '+category+' search: 24 → 48 → 55 distinct results, one DB query per page, no external continuation requests, viewport '+width);
 }
 await context.close();
}finally{globalThis.fetch=originalFetch;await browser.close();await new Promise(r=>server.close(r));db.close();}
