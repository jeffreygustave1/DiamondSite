import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});const page=await context.newPage();const requests=[];
 await page.route('**/*',r=>r.request().resourceType()==='media'||/tiktok\.com|favicon\.ico/.test(r.request().url())?r.abort():r.continue());
 const item=(title,url,source='Fixture publisher')=>({title,url,snippet:'Synthetic public search result',source});
 await page.route('**/api/search?**',async r=>{const u=new URL(r.request().url()),q=u.searchParams.get('q'),p=Number(u.searchParams.get('page')||0);requests.push({q,p,providers:u.searchParams.get('providers')});
  if(q==='public alpha research'){
   if(p===0)return r.fulfill({json:{results:[item('Original alpha','https://example.com/first'),item('Tracking duplicate','https://example.com/first?utm_source=feed#top'),item('Second publisher','https://example.org/second','Other fixture')],hasMore:true,nextPage:1,nextSources:['bing','duckduckgo'],partial:true,page:0}});
   if(p===1){assert.equal(u.searchParams.get('providers'),'bing,duckduckgo');return r.fulfill({json:{results:[item('Duplicate first','https://example.com/first/'),item('Next distinct','https://example.net/third','Third fixture')],hasMore:true,nextPage:2,nextSources:['bing'],page:1}})}
   assert.equal(p,2);assert.equal(u.searchParams.get('providers'),'bing');return r.fulfill({json:{results:[item('Duplicate third','https://example.net/third#same')],hasMore:true,nextPage:3,nextSources:['bing'],page:2}});
  }
  if(q==='race fixture'){
   if(p===0)return r.fulfill({json:{results:[item('Race initial','https://example.com/race')],hasMore:true,nextPage:1,nextSources:['bing'],page:0}});
   await new Promise(resolve=>setTimeout(resolve,1200));try{return await r.fulfill({json:{results:[item('Late stale response','https://example.com/stale')],hasMore:false,page:1}})}catch{return}
  }
  if(q==='Eiffel Tower architecture')return r.fulfill({json:{results:[item('Irrelevant budget report','https://agency.gov/budget'),item('Eiffel Tower architecture','https://example.com/eiffel'),item('Eiffel Tower engineering','https://example.org/eiffel')],hasMore:false,page:0}});
  return r.fulfill({json:{results:[item('New query result','https://example.org/new')],hasMore:false,page:0}});
 });
 await page.route('**/api/read?**',r=>r.fulfill({json:{title:'Synthetic public source',text:'Sample verified evidence about Eiffel Tower architecture and engineering.'}}));
 let aiBody=null;await page.route('**/api/assistant',r=>{aiBody=r.request().postDataJSON();return r.fulfill({json:{answer:'[CORROBORATED] **A relevant finding** from the source [1].\n\nEvidence assessment: Moderate.'}})});
 await page.goto(base,{waitUntil:'domcontentloaded'});
 const search=async(q)=>{await page.locator('#browserAddress').fill(q);await page.locator('#browserAddress').press('Enter')};
 await search('public alpha research');await page.getByText('Original alpha',{exact:true}).waitFor();assert.equal(await page.locator('[data-search-result]').count(),2);assert.match(await page.locator('#status').textContent(),/2 results shown · 2 website domains/);assert.match(await page.locator('#status').textContent(),/Partial coverage/);
 await page.getByRole('button',{name:'Show more results'}).click();await page.getByText('Next distinct',{exact:true}).waitFor();assert.equal(await page.locator('[data-search-result]').count(),3);assert.equal(await page.locator('[data-search-more]').getAttribute('data-page'),'2');
 const alpha=await page.locator('#browserTabs [aria-selected=true][data-browser-tab]').getAttribute('data-browser-tab');await page.locator('#browserNewTab').click();await search('alternate public query');await page.getByText('New query result',{exact:true}).waitFor();assert.equal(await page.locator('[data-search-more]').count(),0);
 await page.locator('#browserTabs [data-browser-tab="'+alpha+'"]').click();await page.getByText('Next distinct',{exact:true}).waitFor();assert.equal(await page.locator('[data-search-result]').count(),3);await page.getByRole('button',{name:'Show more results'}).click();await page.getByText(/No additional unique results/).waitFor();assert.equal(await page.locator('[data-search-more]').count(),0);assert.equal(await page.locator('[data-search-result]').count(),3);
 await search('race fixture');await page.getByText('Race initial',{exact:true}).waitFor();await page.getByRole('button',{name:'Show more results'}).click();await search('another public query');await page.getByText('New query result',{exact:true}).waitFor();await page.waitForTimeout(1500);assert.equal(await page.getByText('Late stale response',{exact:true}).count(),0);
 await search('Eiffel Tower architecture');await page.getByText('Eiffel Tower architecture',{exact:true}).waitFor();await page.locator('.tab[data-kind="ai"]').click();await page.locator('.ai-search-answer strong').waitFor();assert.equal(await page.locator('.ai-search-answer strong').textContent(),'A relevant finding');assert.equal(await page.locator('.ai-evidence-corroborated').count(),1);assert.equal(await page.locator('.ai-inline-citation').count(),1);assert(aiBody.message.length<=19000);assert.match(aiBody.message,/SEARCH RESULT SOURCES/);assert(aiBody.message.indexOf('Eiffel Tower architecture')<aiBody.message.indexOf('Irrelevant budget report'));
 await context.close();console.log('Actual browser canonical result dedup, partial status, provider-scoped Show more, restored page navigation, stale cancellation, grounded Markdown and citation chips verified.');
}finally{await browser.close()}
