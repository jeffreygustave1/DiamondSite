import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage();
 await page.route('**/*',route=>route.request().resourceType()==='media'||/tiktok\.com/.test(route.request().url())?route.abort():route.continue());
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.locator('#homeEntertainment').waitFor({state:'visible'});assert(await page.locator('#aiMovieSpotlight').isHidden());assert(await page.locator('#dramaSpotlight').isHidden());await page.locator('#optionalOriginalsArchive>summary').click();
 for(const width of [1440,1150,390]){
  await page.setViewportSize({width,height:900});
  const g=await page.evaluate(()=>{const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}};const main=document.querySelector('body>main'),grid=document.querySelector('#homeDiscovery>.discovery-grid'),news=grid.firstElementChild,topics=grid.lastElementChild;const box=el=>{const r=el.getBoundingClientRect();return{x:r.x,w:r.width}};return {grid:rect('homeEntertainment'),archive:box(document.querySelector('#optionalOriginalsArchive .archive-originals-grid')),discovery:rect('homeDiscovery'),classic:rect('movieSpotlight'),ai:rect('aiMovieSpotlight'),drama:rect('dramaSpotlight'),modern:rect('modernMovieDiscovery'),realistic:rect('realisticAIspotlight'),media:rect('homePreviewMediaGroup'),promo:rect('diamondPromoSpotlight'),news:box(news),topics:box(topics),mainWidth:main.clientWidth,mainScrollWidth:main.scrollWidth}});
  const full=card=>Math.abs(card.x-g.grid.x)<3&&Math.abs(card.w-g.grid.w)<3;
  assert(full(g.classic)&&full(g.modern)&&full(g.promo),'Archive, modern/realistic, and DiamondChat must occupy full content width '+JSON.stringify(g));
  assert(g.realistic.x>=g.media.x&&g.realistic.x+g.realistic.w<=g.media.x+g.media.w+2,'Realistic creator shelf stays within unified media group');assert(Math.abs(g.grid.w-g.discovery.w)<3);assert(Math.abs(g.news.w-g.topics.w)<3&&Math.abs(g.news.x-g.topics.x)<3,'News and quick search should not leave an empty column');
  if(width>760){assert(Math.abs(g.ai.y-g.drama.y)<3,'AI and drama same row');assert(Math.abs(g.ai.x-g.archive.x)<3);assert(Math.abs(g.drama.x+g.drama.w-(g.archive.x+g.archive.w))<3);assert(g.ai.w>=g.archive.w*.45&&g.drama.w>=g.archive.w*.45)}
  else{assert(Math.abs(g.ai.x-g.archive.x)<3&&Math.abs(g.ai.w-g.archive.w)<3&&Math.abs(g.drama.x-g.archive.x)<3&&Math.abs(g.drama.w-g.archive.w)<3);assert(g.drama.y>=g.ai.y+g.ai.h-2);assert(g.promo.y>=g.drama.y+g.drama.h-2)}
  assert(g.mainScrollWidth<=g.mainWidth+3,'No horizontal overflow '+width+' '+JSON.stringify(g));
  console.log('Layout',width,JSON.stringify(g));
 }
 assert.equal(await page.locator('#diamondSiteFooter .footer-chevron').count(),0);
 assert.equal(await page.locator('#aiModeCurrent').count(),0);assert(!((await page.locator('#siteDiamond-modeButton').textContent()).includes('⌄')));
 const archive=page.locator('#classicArchive'),summary=page.locator('#classicArchiveToggle');
 assert.equal(await summary.evaluate(s=>getComputedStyle(s).listStyleType),'none');assert.equal(await page.locator('#dramaSpotlight select').evaluate(s=>getComputedStyle(s).appearance),'none');
 await summary.click();assert(await archive.evaluate(x=>x.open));await summary.click();assert(!await archive.evaluate(x=>x.open));
 assert(await page.locator('#browserBack').count()===1&&await page.locator('#browserForward').count()===1);
 const actual=await page.request.get(base+'/api/discovery?page=0',{timeout:20000});
 if(actual.ok()){const data=await actual.json();const imageCount=(data.results||[]).filter(item=>item.thumbnail).length;for(const item of data.results||[]){if(item.thumbnail){const url=new URL(item.thumbnail);assert.equal(url.protocol,'https:');assert(/\.(jpe?g|png|webp|avif)$/i.test(url.pathname))}}console.log('Publisher image metadata in live first page',imageCount,'of',data.results?.length||0)}
 console.log('PASS desktop/laptop/mobile balanced full-width entertainment, accessible disclosure without decorative arrows, and publisher image metadata checks.');
}finally{await browser.close()}
