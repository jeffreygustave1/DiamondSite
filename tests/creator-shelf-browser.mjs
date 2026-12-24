import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const start=Date.UTC(2026,11,24,20,0,5);await page.clock.install({time:new Date(start)});
 await page.route('**/*',route=>route.request().resourceType()==='media'||route.request().resourceType()==='image'||/tiktok\.com/.test(route.request().url())?route.abort():route.continue());
 const root=page.locator('#realisticAIspotlight'),shelf=root.locator('[data-creator-shelf]'),cards=shelf.locator('.creator-shelf-card');
 const ids=()=>cards.evaluateAll(xs=>xs.map(x=>x.dataset.creatorId));
 await page.goto(base,{waitUntil:'domcontentloaded'});await cards.nth(2).waitFor();await root.scrollIntoViewIfNeeded();await page.mouse.move(1,1);
 const first=await ids();assert.equal(new Set(first).size,3);
 const columns=()=>shelf.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
 assert.equal(await columns(),3);
 for(const card of await cards.all()){const link=await card.locator('.creator-watch-link').getAttribute('href');assert.match(link,/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);assert.match(await card.locator('.creator-shelf-meta').textContent(),/ · /)}
 assert.equal(await shelf.locator('video,iframe,audio').count(),0);
 await page.clock.fastForward(60000);await page.waitForFunction(first=>JSON.stringify(Array.from(document.querySelectorAll('[data-creator-shelf] .creator-shelf-card'),el=>el.dataset.creatorId))!==JSON.stringify(first),first);
 const second=await ids();assert.equal(second.filter(id=>first.includes(id)).length,0);
 await page.reload({waitUntil:'domcontentloaded'});await cards.nth(2).waitFor();assert.deepEqual(await ids(),second);
 await page.setViewportSize({width:390,height:844});assert.equal(await columns(),1);assert.equal(await shelf.evaluate(el=>el.scrollWidth-el.clientWidth),0);
 await page.setViewportSize({width:760,height:900});assert.equal(await columns(),2);
 console.log('PASS realistic creator shelf has three distinct external titles, no inline media, wall-clock rotation and reload continuity, responsive 3/2/1 columns.');
} finally {await browser.close()}
