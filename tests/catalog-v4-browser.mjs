import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=resolve(fileURLToPath(new URL('../',import.meta.url))),catalog=resolve(process.argv[2]),expanded=resolve(process.argv[3]),latest=resolve(process.argv[4]),expected=JSON.parse(await readFile(resolve(process.argv[5]),'utf8'));
const source=await readFile(resolve(root,'functions/api/search.js'),'utf8');
const {rankWebResults}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {rankWebResults};').toString('base64'));
const observedYouTube=[
 {title:'YouTube - YouTube',url:'https://www.youtube.com/youtube',source:'Bing'},
 {title:'YouTube',url:'https://www.youtube.com/',source:'Bing'},
 {title:'About YouTube - YouTube',url:'https://about.youtube/',source:'Bing'},
 {title:'YouTube Insider for the Latest YouTube News & Insights',url:'https://blog.youtube/',source:'Bing'},
 {title:'YouTube - Facebook',url:'https://www.facebook.com/youtube/',source:'Bing'},
 {title:'YouTube | History, Founders, Purchase, Google, Music, Videos, & Facts ...',url:'https://www.britannica.com/topic/YouTube',source:'Bing'},
 {title:'YouTube (YouTube channel) - Wikipedia',url:'https://en.wikipedia.org/wiki/YouTube_(YouTube_channel)',source:'Bing'},
 {title:'YouTube - Wikipedia',url:'https://en.wikipedia.org/wiki/YouTube',source:'Bing'},
 {title:'YouTube - Google Accounts',url:'https://accounts.google.com/InteractiveLogin?service=youtube',source:'Bing'},
 {title:'Official NASA Social Media Accounts - NASA',url:'https://www.nasa.gov/social-media/',source:'DiamondSite Index',snippet:'NASA social media accounts on YouTube'}
];
expected.counts.YouTube=8;
let blockExpanded=false,blockLatest=false;
const requests=[];
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.gif':'image/gif','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.gz':'application/gzip'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/search'){
   if(req.headers.cookie||req.headers.authorization)throw Error('Unexpected identity');
   if(url.searchParams.get('q')==='YouTube'){res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({results:rankWebResults(observedYouTube,'YouTube'),sources:['Bing','DiamondSite Index'],partial:true,hasMore:true,nextPage:1,nextSources:['bing']}));return}
   // Actual currently installed loopback web search, not public account traffic.
   const data=await fetch('http://127.0.0.1:18449/api/search?'+url.searchParams,{signal:AbortSignal.timeout(4000)});
   res.writeHead(data.status,{'content-type':'application/json'}).end(await data.text());return;
  }
  if(url.pathname.startsWith('/api/')){res.writeHead(200,{'content-type':'application/json'}).end('{}');return}
  const isV4=url.pathname.startsWith('/assets/discovery-v4/'),isV3=url.pathname.startsWith('/assets/discovery-v3/'),isCatalog=isV4||isV3||url.pathname.startsWith('/assets/discovery-v2/');
  if(isV4&&blockLatest||isV3&&blockExpanded){res.writeHead(404).end();return}
  const base=isV4?latest:isV3?expanded:isCatalog?catalog:root;
  const path=isCatalog?url.pathname.slice('/assets/discovery-v2/'.length):'.'+(url.pathname==='/'?'/index.html':url.pathname);
  const target=resolve(base,path);if(!target.startsWith(base+sep)||!(await stat(target)).isFile())throw Error('Not found');
  const bytes=await readFile(target);
  if(isCatalog)requests.push({path:url.pathname,bytes:bytes.length,query:url.search,cookie:req.headers.cookie,referer:req.headers.referer});
  res.writeHead(200,{'content-type':types[extname(target)]||'application/octet-stream','content-length':bytes.length}).end(bytes);
 }catch{res.writeHead(404).end()}
});
await new Promise((r,j)=>server.listen(0,'127.0.0.1',r).once('error',j));const base='http://127.0.0.1:'+server.address().port;
const nativeChromium=require('@sparticuz/chromium').default;const browser=await chromium.launch({headless:true,executablePath:await nativeChromium.executablePath(),args:nativeChromium.args});
try{
 for(const scenario of (process.env.DIAMOND_CATALOG_CASES||'youtube,desktop,mobile,v3fallback,v2fallback').split(',')){
 const mobile=scenario==='mobile';blockExpanded=scenario==='v2fallback';blockLatest=blockExpanded||scenario==='v3fallback';
  requests.length=0;const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:900},serviceWorkers:'block',isMobile:mobile,hasTouch:mobile});
  const page=await context.newPage();await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  if(mobile){const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:90,downloadThroughput:1250000,uploadThroughput:625000,connectionType:'cellular4g'})}
  await page.goto(base,{waitUntil:'domcontentloaded'});
  assert.equal(requests.length,0,'No catalog load on homepage');
  const query=scenario==='youtube'?'YouTube':mobile?'Houston':'Roblox Luau';await page.locator('#browserAddress').fill(query);await page.locator('#browserAddress').press('Enter');
  const panel=page.locator('[data-catalog-discovery]');await panel.waitFor({timeout:15000});assert.equal(await page.locator('[data-catalog-overview]').count(),1,'Overview visible above results');
  const start=performance.now();
  await panel.locator('.catalog-link').first().waitFor({timeout:30000});
  const status=await panel.locator('.catalog-status').innerText();if(blockExpanded){assert.match(status,/Original catalog fallback/);assert.match(status,/1,198,908 indexed records/);assert.match(status,/48 matching/)}else if(blockLatest){assert.match(status,/Previous catalog fallback/);assert.match(status,/6,482,778 indexed records/);assert.match(status,/48 matching/)}else{assert(status.includes(new Intl.NumberFormat().format(expected.total)+' indexed records'));assert(status.includes(new Intl.NumberFormat().format(expected.counts[query])+' matching'))}
  assert.match(await page.locator('[data-catalog-overview]').innerText(),/matches.*indexed records/);
  const first=await panel.locator('.catalog-link a').evaluateAll(x=>x.map(a=>a.href));assert(first.length>0&&first.length<=20);const links=await panel.locator('.catalog-link').count();
  if(mobile&&!blockLatest){assert(first.some(href=>new URL(href).hostname==='en.wikipedia.org'),'Actual Wikipedia article links included');assert((await panel.locator('.catalog-link .source').allTextContents()).some(label=>label.includes('CC BY-SA 4.0')),'Wikipedia title metadata attribution visible')}
  if(blockLatest)assert.equal(await panel.locator('[data-catalog-source=Wikipedia]').evaluate(e=>e.hidden),true,'Wikipedia attribution hidden in old fallback');
  assert.equal(await panel.evaluate(e=>e.getBoundingClientRect().right<=innerWidth+2),true,'No viewport overflow');
  assert.equal(await panel.evaluate(e=>getComputedStyle(e).borderTopColor),'rgba(220, 184, 133, 0.2)','Catalog default border is quiet champagne');
  assert.equal(await panel.locator('.catalog-link').first().evaluate(e=>getComputedStyle(e).borderBottomColor),'rgba(220, 184, 133, 0.16)','Catalog separators are not white');
  assert.equal(requests.every(x=>!x.query&&!x.cookie&&!x.referer),true,'Static no raw query, cookie or referrer');
  assert.equal(await panel.evaluate(e=>{const web=document.querySelectorAll('[data-search-result]');return !web.length||!!(web[web.length-1].compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING)}),true,'Web results remain first');
  const elapsed=Math.round(performance.now()-start);const bytes=requests.reduce((n,r)=>n+r.bytes,0);assert(bytes<4*1024*1024);
  console.log(JSON.stringify({scenario,elapsed,bytes,requests:requests.length,links,status,ordinaryWebResults:await page.locator('[data-search-result]').count()}));
  if(scenario==='youtube'){assert.equal(await page.locator('[data-search-result] a[data-search-open-url]').first().getAttribute('href'),'https://www.youtube.com/');assert.equal(links,7);assert.equal(await page.locator('[data-search-more]').count(),1);await page.locator('[data-search-result] a[data-search-open-url]').first().click();await page.locator('[data-embed-status=verified-restriction]').waitFor({timeout:5000});assert.match(await page.locator('[data-embed-status=verified-restriction]').innerText(),/prevents its full website from being framed/);assert.equal(await page.locator('[data-embed-status=verified-restriction] a').getAttribute('href'),'https://www.youtube.com/');}
  if(scenario==='desktop'){await panel.getByRole('button',{name:'More catalog links'}).click();await page.waitForFunction(old=>{const current=[...document.querySelectorAll('[data-catalog-discovery] .catalog-link a')].map(e=>e.href);return current.length>0&&!current.some(x=>old.includes(x))},first,{timeout:30000});assert((await panel.locator('.catalog-status').innerText()).includes(new Intl.NumberFormat().format(expected.counts[query])+' matching'))}
  await context.close();
 }
 const privateContext=await browser.newContext({serviceWorkers:'block'}),privatePage=await privateContext.newPage();let privateAssets=0;
 await privatePage.route('**/*',r=>{const u=new URL(r.request().url());if(/\/assets\/(?:discovery-v[234]\/|diamond-catalog-)/.test(u.pathname))privateAssets++;return u.origin===base?r.continue():r.abort()});
 await privatePage.goto(base+'/private.html',{waitUntil:'domcontentloaded'});assert.equal(privateAssets,0,'InPrivate does not request catalog assets or modules');assert.equal(await privatePage.locator('[data-catalog-discovery]').count(),0);await privateContext.close();console.log('InPrivate v4 isolation passed');
}finally{await browser.close();await new Promise(r=>server.close(r))}
