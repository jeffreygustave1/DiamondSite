import assert from 'node:assert/strict';import {chromium} from 'playwright';
const BASE=process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await page.route('**/*',r=>r.request().resourceType()==='media'?r.abort():r.continue());
 for(let attempt=0;attempt<5;attempt++){await page.goto(BASE+'/?daily-smoke='+Date.now(),{waitUntil:'domcontentloaded'});if(await page.locator('#dailyDiscover').count())break;if(attempt===4)throw Error('Discovery release not propagated');await new Promise(x=>setTimeout(x,5000))}
 const cards=page.locator('#dailyDiscover .daily-card');
 assert.equal(await cards.count(),3);
 const initial=await cards.evaluateAll(xs=>xs.map(x=>x.href));
 const layout=await cards.evaluateAll(xs=>xs.map(x=>({top:x.getBoundingClientRect().top,right:x.getBoundingClientRect().right})));
 assert.ok(layout[1].top>layout[0].top&&layout[2].top>layout[1].top);assert.ok(layout.every(x=>x.right<=391));
 await page.locator('#dailyDiscover .daily-next').click();assert.notDeepEqual(await cards.evaluateAll(xs=>xs.map(x=>x.href)),initial);
 await page.locator('.daily-filter').first().waitFor({timeout:30000});
 const all=await page.locator('#newsFeed .news-item').count();assert.ok(all>0);
 await page.locator('.daily-filter').nth(1).click();assert.equal(await page.locator('.daily-filter').nth(1).getAttribute('aria-pressed'),'true');
 assert.ok(await page.locator('#newsFeed .news-item:not(.daily-hidden-story)').count()>0);
 await page.locator('.daily-filter').first().click();assert.equal(await page.locator('#newsFeed .daily-hidden-story').count(),0);
 for(let i=0;i<8&&!await cards.locator('xpath=self::a[contains(@href,"developer.mozilla.org")]').count();i++){await page.locator('#dailyDiscover .daily-next').click()}
 const mdn=page.locator('#dailyDiscover a[href*="developer.mozilla.org"]');assert.equal(await mdn.count(),1);
 await mdn.click();
 await page.waitForFunction(()=>document.querySelector('#browserAddress')?.value.includes('developer.mozilla.org'));
 assert.equal(new URL(page.url()).hostname,new URL(BASE).hostname);
 console.log('Daily rotation, mobile card fit, publisher filters and in-browser destination navigation passed');
}finally{await browser.close()}
