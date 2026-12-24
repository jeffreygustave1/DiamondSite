import {chromium} from 'playwright';import assert from 'node:assert/strict';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'}),page=await context.newPage();const calls=[];let attemptedVideoMedia=0;
 await page.route('**/*',r=>{const u=r.request().url();if(/youtube-nocookie\.com\/embed|googlevideo\.com/.test(u))attemptedVideoMedia++;return r.request().resourceType()==='media'||/tiktok\.com|youtube-nocookie\.com|googlevideo\.com|favicon\.ico/.test(u)?r.abort():r.continue()});
 const pix=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO8CZ2QAAAAASUVORK5CYII=','base64');
 await page.route('https://example.com/*.png',r=>r.fulfill({contentType:'image/png',body:pix}));
 const image=n=>({title:'Fixture image '+n,thumbnail:'https://example.com/i'+n+'.png',imageUrl:'https://example.com/i'+n+'.png',pageUrl:'https://example.com/images/'+n,source:'Wikimedia Commons'});
 const video=n=>({title:'Video metadata '+n,url:'https://www.youtube.com/watch?v='+String(n).padStart(11,'a'),thumbnail:'https://example.com/v'+n+'.png',source:'YouTube metadata'});
 const web=n=>({title:'News source '+n,url:'https://example.org/news/'+n,source:'Yahoo News',snippet:'Fixture headline'});
 const product=n=>({title:'Merchant item '+n,url:'https://example.com/product/'+n,source:'B&H',product:{title:'Merchant item '+n,merchant:'B&H',price:'19.99',currency:'USD'}});
 await page.route('**/api/search?**',async r=>{const u=new URL(r.request().url()),kind=u.searchParams.get('kind'),p=Number(u.searchParams.get('page')||0),providers=u.searchParams.get('providers'),color=u.searchParams.get('color');calls.push({kind,p,providers,color});let rows=[],ids=[];
  if(kind==='images'){rows=p?[image(1),image(3)]:[image(1),image(2)];ids=['commons'];if(p){assert.equal(providers,'commons');assert.equal(color,'red')}}
  else if(kind==='videos'){rows=p?[video(1),video(3)]:[video(1),video(2)];ids=['bing-video'];if(p)assert.equal(providers,'bing-video')}
  else if(kind==='news'){rows=p?[web(1),web(3)]:[web(1),web(2)];ids=['yahoo'];if(p)assert.equal(providers,'yahoo')}
  else if(kind==='shopping'){rows=p?[product(1),product(3)]:[product(1),product(2)];ids=['bh'];if(p)assert.equal(providers,'bh')}
  else if(kind==='maps')rows=[];else rows=[{title:'Web fixture',url:'https://example.com/',source:'Fixture'}];
  await r.fulfill({json:{results:rows,hasMore:p===0&&ids.length>0,nextPage:p===0&&ids.length?1:null,nextSources:p===0?ids:[],partial:false,page:p,pageLimit:9}});
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#query').fill('public fixture discovery');await page.locator('#query').press('Enter');await page.getByText('Web fixture',{exact:true}).waitFor();
 await page.locator('.tab[data-kind=images]').click();await page.locator('.image-card img[alt="Fixture image 1"]').waitFor();await page.getByLabel('Color',{exact:true}).selectOption('red');await page.waitForFunction(()=>document.querySelector('[data-search-more]')?.dataset.filters?.includes('"red"'));await page.getByRole('button',{name:'Show more images'}).click();await page.locator('.image-card img[alt="Fixture image 3"]').waitFor();assert.equal(await page.locator('.image-card').count(),3);assert.equal(await page.locator('[data-search-more]').count(),0);assert(calls.some(x=>x.kind==='images'&&x.p===1&&x.color==='red'));
 await page.locator('.tab[data-kind=videos]').click();await page.getByText('Video metadata 1',{exact:true}).waitFor();await page.getByRole('button',{name:'Show more video links'}).click();await page.getByText('Video metadata 3',{exact:true}).waitFor();assert.equal(await page.locator('.video-card').count(),3);assert.equal(await page.locator('[data-search-more]').count(),0);
 await page.locator('.video-card a').first().click();await page.waitForFunction(()=>document.body.classList.contains('browser-mode'));assert.match(await page.locator('#browserAddress').inputValue(),/^https:\/\/www\.youtube\.com\/watch\?v=/);assert.equal(attemptedVideoMedia,0);
 const ids=await page.locator('#browserTabs [data-browser-tab]').evaluateAll(nodes=>nodes.map(n=>n.dataset.browserTab));await page.locator('#browserTabs [data-browser-tab="'+ids[0]+'"]').click();await page.locator('.tab[data-kind=news]').click();await page.getByText('News source 1',{exact:true}).waitFor();await page.getByRole('button',{name:'Show more results'}).click();await page.getByText('News source 3',{exact:true}).waitFor();assert.equal(await page.locator('[data-search-result]').count(),3);
 await page.locator('.tab[data-kind=shopping]').click();await page.getByText('Merchant item 1',{exact:true}).waitFor();await page.getByRole('button',{name:'Show more products'}).click();await page.getByText('Merchant item 3',{exact:true}).waitFor();assert.equal(await page.locator('.shopping-card').count(),3);assert.equal(await page.locator('[data-search-more]').count(),0);
 await page.locator('.tab[data-kind=maps]').click();await page.locator('.diamond-map-panel').waitFor();assert.equal(await page.locator('[data-search-more]').count(),0);
 assert.deepEqual(calls.filter(x=>x.p===1).map(x=>[x.kind,x.providers]),[['images','commons'],['videos','bing-video'],['news','yahoo'],['shopping','bh']]);
 await context.close();console.log('Category-specific provider continuation, image filters, unique results and external-only video source navigation verified.');
}finally{await browser.close()}
