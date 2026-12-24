import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = (process.env.DIAMONDSITE_URL || 'https://diamondsite.pages.dev').replace(/\/$/, '');
const cases = [
  { kind: 'web', q: 'artificial intelligence research', expectResults: true },
  { kind: 'news', q: 'artificial intelligence news', expectResults: false },
  { kind: 'images', q: 'moon landscape', expectResults: true },
  { kind: 'videos', q: 'artificial intelligence explainers', expectResults: true },
  { kind: 'maps', q: 'Eiffel Tower', expectResults: true },
  { kind: 'maps', q: 'coffee shop Houston TX', expectResults: false },
  { kind: 'shopping', q: 'Sony WH-1000XM6', expectResults: false }
];

const browser = await chromium.launch({ headless: true });
const report = { target: base, checks: [], errors: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  // Navigation tests must not play third-party entertainment media on the homepage.
  await page.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    const thirdPartyMedia = request.resourceType() === 'media' || /(^|\.)(tiktok\.com|tiktokcdn\.com|tiktokv\.com)$/.test(url.hostname);
    return thirdPartyMedia ? route.abort() : route.continue();
  });
  const swipe = async (selector, dx, dy=0) => page.locator(selector).evaluate((target, {dx,dy}) => {
    const touch = (x,y) => new Touch({ identifier: 17, target, clientX:x, clientY:y });
    const start = touch(150, 120);
    target.dispatchEvent(new TouchEvent('touchstart', { bubbles:true, cancelable:true, touches:[start], changedTouches:[start] }));
    const end = touch(150+dx,120+dy);
    target.dispatchEvent(new TouchEvent('touchend', { bubbles:true, cancelable:true, touches:[], changedTouches:[end] }));
  }, {dx,dy});
  const consoleErrors = [];
  page.on('pageerror', error => consoleErrors.push(error.message));
  const home = await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 45000 });
  assert(home && home.ok(), `Homepage returned ${home?.status()}`);
  assert.equal(await page.title(), 'DiamondSite | Web Search, Browsing & DIAMOND AI');
  await page.locator('#query').waitFor({ state: 'visible' });
  for (const kind of ['ai','all','web','images','videos','maps','news','shopping','more']) {
    assert.equal(await page.locator(`.tab[data-kind="${kind}"]`).count(), 1, `Missing ${kind} tab`);
  }
  report.checks.push({ name: 'homepage and search tabs', status: 'passed' });
  assert.match(home.headers()['cache-control']||'',/no-cache|no-store|max-age=0/);
  const worker=await page.request.get(base+'/sw.js');assert(worker.ok());assert.match(await worker.text(),/diamondsite-shell-v3/);
  const previousTab=await page.locator('#browserTabs [aria-selected=true][data-browser-tab]').getAttribute('data-browser-tab');
  await page.evaluate(()=>window.__tabRefreshMarker='same');await page.locator('#browserReload').click();assert.equal(await page.evaluate(()=>window.__tabRefreshMarker),'same','Toolbar refresh must never reload app shell');
  await page.locator('#memberAvatar').click();await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#browserAppRefresh').click()]);await page.locator('#query').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>window.__tabRefreshMarker),undefined,'Explicit app refresh revalidates document');
  assert.equal(await page.locator('#browserTabs [aria-selected=true][data-browser-tab]').getAttribute('data-browser-tab'),previousTab);
  report.checks.push({name:'selected home refresh stays in document; explicit app refresh revalidates shell and retains tab',status:'passed'});
  async function checkDockedAssistant(label,exercise=false){
    const box=await page.evaluate(()=>{
      const address=document.querySelector('#browserAddress'),ai=document.querySelector('#aiLaunch'),profile=document.querySelector('#memberAvatar'),toolbar=document.querySelector('.browser-toolbar');
      const a=address.getBoundingClientRect(),b=ai.getBoundingClientRect(),t=toolbar.getBoundingClientRect(),p=profile.getBoundingClientRect(),image=ai.querySelector('img').getBoundingClientRect();
      return {single:document.querySelectorAll('#aiLaunch').length,adjacent:address.nextElementSibling===ai,position:getComputedStyle(ai).position,profilePosition:getComputedStyle(profile.parentElement).position,gap:b.left-a.right,centerDelta:Math.abs((a.top+a.bottom-b.top-b.bottom)/2),inside:b.left>=t.left-1&&b.right<=t.right+1&&b.top>=t.top-1&&b.bottom<=t.bottom+1,profileInRow:p.top>=t.top-1&&p.bottom<=t.bottom+1,fit:image.width<=b.width&&image.height<=b.height,addressWidth:a.width};
    });
    assert.equal(box.single,1);
    assert(box.adjacent&&box.position!=='fixed'&&box.inside,label+' DIAMOND toggle must sit in address toolbar');
    assert(box.gap>=-1&&box.gap<=12&&box.centerDelta<=3,label+' DIAMOND toggle must directly adjoin and align with URL field: '+JSON.stringify(box));
    assert(box.profilePosition!=='fixed'&&box.profileInRow,label+' member/menu controls must not float at page bottom');
    assert(box.fit&&box.addressWidth>=60,label+' icon must fit and address must remain usable');
    if(exercise){
      const address=await page.locator('#browserAddress').inputValue();
      await page.locator('#aiLaunch').click();
      assert.equal(await page.locator('#aiPanel').getAttribute('aria-hidden'),'false');
      assert.equal(await page.locator('#aiLaunch').getAttribute('aria-expanded'),'true');
      await page.waitForTimeout(240);
      await page.locator('#aiClose').click();
      assert.equal(await page.locator('#aiPanel').getAttribute('aria-hidden'),'true');
      assert.equal(await page.locator('#aiLaunch').getAttribute('aria-expanded'),'false');
      assert.equal(await page.locator('#browserAddress').inputValue(),address);
      await page.waitForTimeout(240);
    }
    report.checks.push({name:label+' address-adjacent DIAMOND and in-row browser controls',status:'passed'});
  }
  await checkDockedAssistant('desktop homepage');
  async function checkCrystalTypography(label,selectors){
    const result=await page.evaluate(selectors=>{
      const values=selectors.map(selector=>{const el=document.querySelector(selector);const style=getComputedStyle(el);return {selector,clip:style.backgroundClip,gradient:style.backgroundImage,shadow:style.textShadow,text:el.textContent.trim()}});
      const input=document.querySelector('#browserAddress'),inputStyle=getComputedStyle(input);
      return {values,inputClip:inputStyle.backgroundClip,inputShadow:inputStyle.textShadow};
    },selectors);
    assert(result.values.every(value=>value.text&&value.clip==='text'&&value.gradient.includes('linear-gradient')),label+' headings/body must use actual crystal text gradients');
    assert.notEqual(result.inputClip,'text','URL input must retain solid text');
    assert.equal(result.inputShadow,'none','URL input should remain crisp');
    report.checks.push({name:label+' crystal gradients and readable solid URL',status:'passed'});
  }
  await checkCrystalTypography('desktop home',['.intro h1','.intro p']);
  assert.equal(await page.locator('#browserMenuButton').count(),0);
  assert(!(await page.locator('#browserBack').isVisible())&&!(await page.locator('#browserForward').isVisible()));
  assert(await page.locator('#browserReload').isVisible()&&await page.locator('#browserReload').isEnabled());
  await page.locator('#memberAvatar').click();
  assert(await page.locator('#profilePopover').isVisible());
  assert.equal(await page.locator('#profilePopover [data-browser-action]').count(),26);
  assert(await page.locator('#diamondIdMainButton').isVisible());
  await page.locator('#profilePopover [data-browser-action="apps"]').click();
  assert(await page.locator('#appsPopover').isVisible());
  await page.keyboard.press('Escape');
  assert(!(await page.locator('#profilePopover').isVisible()));
  report.checks.push({name:'one DIAMOND ID menu contains all browser commands and homepage refresh only',status:'passed'});
  async function checkFixedFooter(label) {
    const footer=page.locator('#diamondSiteFooter');await footer.waitFor({state:'visible'});
    const before=await page.evaluate(()=>{const m=document.querySelector('body>main'),f=document.querySelector('#diamondSiteFooter');m.scrollTop=0;const r=f.getBoundingClientRect();return {position:getComputedStyle(f).position,top:r.top,bottom:r.bottom,height:r.height,viewport:innerHeight,scrollHeight:m.scrollHeight,clientHeight:m.clientHeight}});
    assert.equal(before.position,'fixed');assert(before.height<=55&&before.bottom<=before.viewport+1&&before.bottom>=before.viewport-30,'Collapsed footer must stay compact at viewport bottom');
    assert(before.scrollHeight>before.clientHeight);
    await page.evaluate(()=>{const m=document.querySelector('body>main');m.scrollTop=Math.min(600,m.scrollHeight-m.clientHeight)});
    await page.waitForFunction(()=>document.querySelector('body>main').scrollTop>0);
    const after=await footer.evaluate(f=>f.getBoundingClientRect().bottom);assert(Math.abs(after-before.bottom)<=2,'Footer must remain in viewport while feed scrolls');
    await footer.locator('[data-footer-toggle="company"]').click();assert(await footer.getByRole('link',{name:'About DIAMOND'}).isVisible());assert(await footer.getByRole('link',{name:'DIAMOND Official'}).isVisible());
    const expanded=await footer.boundingBox();assert(expanded.height<=before.viewport*.45+45,'Expanded footer must not obscure most of homepage');
    await footer.locator('[data-footer-toggle="company"]').click();assert(await footer.locator('#diamondFooterContent').isHidden());
    report.checks.push({name:label+' fixed compact footer while feed scrolls',status:'passed'});await page.evaluate(()=>{document.querySelector('body>main').scrollTop=0;});
  }
  await checkFixedFooter('desktop');
  await page.setViewportSize({width:390,height:844});
  await checkDockedAssistant('mobile homepage');
  await checkCrystalTypography('390px mobile home',['.intro h1','.intro p']);
  await checkFixedFooter('mobile');
  // The fixed tray's support action opens the assistant, not an external message.
  await page.locator('#diamondSiteFooter [data-footer-toggle="support"]').click();
  await page.locator('#diamondFooterAsk').click();
  assert.equal(await page.locator('#aiPanel').getAttribute('aria-hidden'),'false');
  await page.waitForTimeout(220);
  await page.locator('#aiClose').click();
  assert.equal(await page.locator('#aiPanel').getAttribute('aria-hidden'),'true');
  await page.evaluate(()=>{document.activeElement?.blur();document.querySelector('body>main').scrollTop=0;});
  await page.setViewportSize({width:1440,height:1000});

  for (const item of cases) {
    const url = new URL('/api/search', base);
    url.searchParams.set('q', item.q);
    url.searchParams.set('kind', item.kind);
    const started=Date.now();
    const response = await page.request.get(url.toString(), { timeout: 60000 });
    const elapsedMs=Date.now()-started;
    assert(response.ok(), `${item.kind} API returned HTTP ${response.status()}`);
    const data = await response.json();
    assert(Array.isArray(data.results), `${item.kind} API did not return a results array`);
    const count = data.results.length;
    const sources = Array.isArray(data.sources) ? data.sources : [];
    if (item.expectResults) assert(count > 0, `${item.kind} returned zero results`);
    let webWikiCount=0,webPublisherCount=0;
    if(item.kind==='web'){
      const isWiki = result => /(^|\.)wikipedia\.org$/i.test(new URL(result.url).hostname);
      webWikiCount=data.results.filter(isWiki).length;
      const direct=data.results.filter(result=>!isWiki(result));
      webPublisherCount=new Set(direct.map(result=>new URL(result.url).hostname.replace(/^www\./i,''))).size;
      assert(webWikiCount<=2,'Ordinary Web searches must not be dominated by Wikipedia language/mobile domains');
      if(direct.length)assert(!isWiki(data.results[0]),'Direct website results must precede Wikipedia for ordinary queries');
      assert.equal(new Set(data.results.map(result=>result.url)).size,data.results.length,'Web search returned duplicate URLs');
    }
    if (item.kind === 'news') {
      const dated = data.results.filter(result => result.publishedAt);
      const timestamps = dated.map(result => Date.parse(result.publishedAt));
      assert(timestamps.every(Number.isFinite), 'News publication dates must be normalized ISO-compatible timestamps');
      assert(timestamps.every((value, index) => index === 0 || timestamps[index - 1] >= value), 'Dated news results must be ordered newest first');
    }
    let structuredProducts = 0;
    let discoveryLinks = 0;
    if (item.kind === 'shopping') {
      for (const result of data.results) {
        if (result.product) {
          structuredProducts++;
          assert(typeof result.product.title === 'string' && result.product.title.length > 0, 'Structured shopping item is missing its product title');
          assert(typeof result.product.merchant === 'string' && result.product.merchant.length > 0, 'Structured shopping item is missing its merchant');
        } else {
          discoveryLinks++;
          assert(!result.price && !result.availability, 'Unverified shopping discovery link must not expose a fabricated price or availability');
          const host = new URL(result.url).hostname.toLowerCase();
          assert(!host.includes('duckduckgo.com') && !(host === 'bing.com'), 'Shopping discovery must link to a publisher or merchant, not an ad/search redirect');
        }
      }
    }
    if (item.kind === 'shopping') {
      for (const result of data.results.filter(entry => entry.product)) {
        assert(/^https:\/\//i.test(result.url), 'Product listing must use HTTPS');
        assert(typeof result.product.currency === 'string' && result.product.currency.length === 3, 'Structured product is missing ISO currency');
        const normalizedTitle = String(result.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        assert(normalizedTitle.includes('sony') && normalizedTitle.includes('1000xm6'), 'Exact-model Shopping query returned an unrelated structured product');
        if (result.product.price !== null && result.product.price !== undefined && result.product.price !== '') {
          const numericPrice = Number(String(result.product.price).replace(/[^0-9.]/g, ''));
          assert(Number.isFinite(numericPrice) && numericPrice > 0, 'Structured product price must be a positive numeric amount');
        }
      }
    }
    report.checks.push({
      name: `${item.kind} search API`,
      query:item.q,elapsedMs,
      status: count > 0 ? 'passed' : 'responded-empty',
      count,
      ...(item.kind === 'shopping' ? {
        structuredProducts,
        discoveryLinks,
        merchantCount: new Set(data.results.filter(entry => entry.product?.merchant).map(entry => entry.product.merchant)).size,
        currencies: [...new Set(data.results.filter(entry => entry.product?.currency).map(entry => entry.product.currency))],
        notice: data.notice
      } : {}),
      sources,
      ...(item.kind === 'web' ? {wikiResults:webWikiCount,directPublisherHosts:webPublisherCount} : {}),
      ...(item.kind === 'news' ? { datedResults: data.results.filter(result => result.publishedAt).length } : {}),
      errors: Array.isArray(data.errors) ? data.errors : []
    });
  }

  // Exercise provider pagination and make sure later pages remain valid, deduplicated result sets.
  for (const item of [
    { kind: 'web', q: 'artificial intelligence research' },
    { kind: 'images', q: 'moon landscape' },
    { kind: 'videos', q: 'artificial intelligence explainers' },
    { kind: 'news', q: 'artificial intelligence news' }
  ]) {
    const url = new URL('/api/search', base);
    url.searchParams.set('q', item.q);
    url.searchParams.set('kind', item.kind);
    url.searchParams.set('page', '1');
    const response = await page.request.get(url.toString(), { timeout: 60000 });
    assert(response.ok(), item.kind + ' page 2 API returned HTTP ' + response.status());
    const data = await response.json();
    assert(Array.isArray(data.results), item.kind + ' page 2 did not return a results array');
    if (['web','news'].includes(item.kind)) assert.equal(data.page, 1, item.kind + ' pagination response must identify the requested page');
    const urls = data.results.map(result => result.url).filter(Boolean);
    assert.equal(new Set(urls).size, urls.length, item.kind + ' page 2 contains duplicate URLs');
    report.checks.push({ name: item.kind + ' pagination API', status: 'passed', count: data.results.length, hasMore: Boolean(data.hasMore), sources: data.sources || [] });
  }

  // Verify image search filter parameters are accepted by the live API.
  const filteredImages = new URL('/api/search', base);
  filteredImages.searchParams.set('q', 'blue sky');
  filteredImages.searchParams.set('kind', 'images');
  filteredImages.searchParams.set('safeSearch', 'moderate');
  filteredImages.searchParams.set('color', 'blue');
  const filteredResponse = await page.request.get(filteredImages.toString(), { timeout: 60000 });
  assert(filteredResponse.ok(), 'Filtered image search returned HTTP ' + filteredResponse.status());
  const filteredData = await filteredResponse.json();
  assert(Array.isArray(filteredData.results), 'Filtered image search did not return a results array');
  assert((filteredData.sources || []).every(source => source === 'Bing Images'), 'Filtered image search included a provider that cannot guarantee the selected filters');
  report.checks.push({ name: 'image filters API', status: 'passed', count: filteredData.results.length, sources: filteredData.sources || [] });

  // Verify the public page reader rejects private-network targets.
  const blockedReaderTargets = [
    'https://127.0.0.1/',
    'https://2130706433/',
    'https://0x7f000001/',
    'https://0177.0.0.1/',
    'https://10.0.0.1/',
    'https://192.168.1.1/',
    'https://169.254.169.254/',
    'https://100.64.0.1/',
    'https://router.local/',
    'https://service.internal/',
    'https://router.home.arpa/',
    'https://device.lan/',
    'https://host.intranet/',
    'https://service.private/'
  ];
  const blockedReaderStatuses = [];
  for (const target of blockedReaderTargets) {
    const privateReadUrl = new URL('/api/read', base);
    privateReadUrl.searchParams.set('url', target);
    const privateReadResponse = await page.request.get(privateReadUrl.toString(), { timeout: 15000 });
    assert([400, 403].includes(privateReadResponse.status()), 'Reader must reject private or reserved target: ' + target);
    blockedReaderStatuses.push(privateReadResponse.status());
  }
  report.checks.push({ name: 'reader private and reserved destination protection', status: 'passed', blockedTargets: blockedReaderTargets.length, statuses: [...new Set(blockedReaderStatuses)] });

  // Verify the public reader returns usable article text and metadata.
  const readUrl = new URL('/api/read', base);
  readUrl.searchParams.set('url', 'https://www.nasa.gov/');
  const readResponse = await page.request.get(readUrl.toString(), { timeout: 60000 });
  assert(readResponse.ok(), `Reader API returned HTTP ${readResponse.status()}`);
  const readData = await readResponse.json();
  assert(typeof readData.text === 'string' && readData.text.length > 100, 'Reader returned no meaningful page text');
  report.checks.push({ name: 'public page reader', status: 'passed', title: readData.title, textLength: readData.text.length, hasDescription: Boolean(readData.description) });

  // Exercise the actual search form and category-tab event handlers without opening external sites.
  await page.locator('#query').fill('artificial intelligence research');
  await page.locator('#query').press('Enter');
  await page.locator('.tab[data-kind="web"]').waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('.tab[data-kind="web"]').click();
  await page.waitForFunction(() => {
    const status = document.querySelector('#status')?.textContent || '';
    return !/searching|loading/i.test(status) && document.querySelector('#results')?.children.length > 0;
  }, { timeout: 60000 });
  assert.equal(await page.locator('#diamondSiteFooter').isVisible(),false,'Footer must not obstruct search results');
  await checkCrystalTypography('desktop search results',['#results .result a','#results .snippet']);
  report.checks.push({ name: 'web search UI interaction', status: 'passed' });

  await page.locator('.tab[data-kind="news"]').click();
  assert.equal(await page.locator('.tab[data-kind="news"]').getAttribute('aria-pressed'), 'true');
  report.checks.push({ name: 'category tab selection', status: 'passed' });

  // A fresh tab keeps the browser toolbar and search form available. History
  // navigation must remain reachable, even when the embedded page is hidden.
  await page.locator('#browserNewTab').click();
  await page.waitForFunction(() => document.body.classList.contains('browser-newtab-mode'));
  await page.locator('#query').fill('diamondsite browser smoke query');
  await page.locator('#query').press('Enter');
  await page.waitForFunction(() => document.body.classList.contains('browser-search-mode') && !/searching|loading/i.test(document.querySelector('#status')?.textContent || ''), { timeout: 60000 });
  assert.equal(await page.locator('#browserAddress').inputValue(), 'diamondsite browser smoke query');
  report.checks.push({ name: 'new-tab homepage search routes through DiamondSite Web', status: 'passed' });

  await page.locator('#browserBack').click();
  await page.waitForFunction(() => document.body.classList.contains('browser-newtab-mode'));
  assert(!(await page.locator('#browserBack').isVisible())&&!(await page.locator('#browserForward').isVisible()), 'Fresh-tab homepage must hide both visual history arrows');
  assert(await page.locator('#browserBack').isDisabled(), 'Back must be disabled at the first history entry');
  assert(await page.locator('#browserForward').isEnabled(), 'Forward internal history remains available after returning to the fresh tab');
  await page.locator('#memberAvatar').click();
  assert(await page.locator('#profileHistoryForward').isEnabled());
  await page.locator('#profileHistoryForward').click();
  await page.waitForFunction(() => document.body.classList.contains('browser-search-mode'));
  assert.equal(await page.locator('#browserAddress').inputValue(), 'diamondsite browser smoke query');
  await page.locator('#browserBack').click();
  await page.waitForFunction(() => document.body.classList.contains('browser-newtab-mode'));
  report.checks.push({ name: 'browser back returns to the clean new-tab homepage', status: 'passed' });

  // Re-enter search mode from the clean homepage before testing the address bar.
  await page.locator('#query').fill('restore browser toolbar for address tests');
  await page.locator('#query').press('Enter');
  await page.waitForFunction(() => document.body.classList.contains('browser-search-mode'), { timeout: 60000 });
  await page.locator('#browserAddress').waitFor({ state: 'visible', timeout: 15000 });
  await checkDockedAssistant('desktop search results');

  await page.locator('#browserAddress').fill('https://example.com');
  await page.locator('#browserAddress').press('Enter');
  await page.waitForFunction(() => document.body.classList.contains('browser-mode'));
  assert.equal(await page.locator('#browserAddress').inputValue(), 'https://example.com/');
  assert(await page.locator('.browser-toolbar').isVisible(), 'The browser toolbar must stay above opened websites');
  await page.locator('.browser-frame:not([hidden])').waitFor({state:'visible'});
  assert.equal(await page.locator('.browser-frame:not([hidden])').getAttribute('src'), 'https://example.com/');
  assert.equal(await page.locator('#browserOpenOriginal').getAttribute('href'), 'https://example.com/');
  await checkDockedAssistant('desktop website',true);
  assert.notEqual(await page.locator('#browserFrameNote').getAttribute('data-embed-status'),'verified-restriction');
  // Confirm actual full content from our owned external site, not the changing
  // markup of example.com (which is not a service intended for monitoring).
  await page.locator('#browserAddress').fill('https://diamondofficial.pages.dev/');
  await page.locator('#browserAddress').press('Enter');
  await page.frameLocator('.browser-frame:not([hidden])').locator('h1').waitFor({state:'visible',timeout:20000});
  assert.match(await page.frameLocator('.browser-frame:not([hidden])').locator('h1').innerText(),/Technology,\s*connected/i);
  assert.notEqual(await page.locator('#browserFrameNote').getAttribute('data-embed-status'),'verified-restriction');
  await page.locator('#browserBack').click();
  assert.equal(await page.locator('#browserAddress').inputValue(),'https://example.com/');
  report.checks.push({ name: 'browser address bar opens explicit websites in-site with the toolbar', status: 'passed' });

  // Publishers can prohibit embedding full pages. The shell remains navigable
  // and the user is given an explicit original-site link instead of a broken frame.
  await page.locator('#browserAddress').fill('https://chatgpt.com/');
  await page.locator('#browserAddress').press('Enter');
  await page.waitForFunction(() => document.querySelector('#browserFrameNote').classList.contains('restricted'));
  assert(await page.locator('.browser-toolbar').isVisible());
  assert(await page.locator('#browserOpenOriginal').isVisible());
  assert.equal(await page.locator('#browserOpenOriginal').getAttribute('href'), 'https://chatgpt.com/');
  assert.equal(await page.locator('#browserOpenOriginal').getAttribute('target'), '_blank');
  assert.match(await page.locator('#browserFrameNote').textContent(),/chatgpt\.com explicitly prevents/);
  await page.locator('#browserAddress').fill('https://www.iana.org/');
  await page.locator('#browserAddress').press('Enter');
  assert.equal(await page.locator('.browser-frame:not([hidden])').getAttribute('src'),'https://www.iana.org/');
  assert.notEqual(await page.locator('#browserFrameNote').getAttribute('data-embed-status'),'verified-restriction');
  await page.locator('#browserAddress').fill('https://www.youtube.com/');
  await page.locator('#browserAddress').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#browserFrameNote').dataset.embedStatus==='verified-restriction');
  assert.match(await page.locator('#browserFrameNote').textContent(),/www\.youtube\.com explicitly prevents/);
  await page.route('https://unavailable.example/**',route=>route.abort('failed'));
  await page.locator('#browserAddress').fill('https://unavailable.example/');
  await page.locator('#browserAddress').press('Enter');
  assert.equal(await page.locator('.browser-frame:not([hidden])').getAttribute('src'),'https://unavailable.example/');
  assert.notEqual(await page.locator('#browserFrameNote').getAttribute('data-embed-status'),'verified-restriction');
  assert.equal(await page.locator('#browserOpenOriginal').getAttribute('href'),'https://unavailable.example/');
  assert(!/explicitly prevents/.test(await page.locator('#browserFrameNote').textContent()));
  await page.unroute('https://unavailable.example/**');
  for(let i=0;i<4;i++)await page.locator('#browserBack').click();
  assert.equal(await page.locator('#browserAddress').inputValue(), 'https://example.com/');
  assert(await page.locator('.browser-frame:not([hidden])').isVisible());
  report.checks.push({ name: 'restricted website fallback preserves toolbar and tab history', status: 'passed' });

  await page.locator('#browserAddress').fill('NASA Artemis mission');
  await page.locator('#browserAddress').press('Enter');
  await page.waitForFunction(() => document.body.classList.contains('browser-search-mode') && document.querySelector('#browserAddress')?.value === 'NASA Artemis mission' && !/searching|loading/i.test(document.querySelector('#status')?.textContent || '') && document.querySelector('#results')?.children.length > 0, { timeout: 60000 });
  report.checks.push({ name: 'plain text in browser address bar runs DiamondSite Web search', status: 'passed' });
  await page.locator('#browserBack').click();
  await page.waitForFunction(() => document.body.classList.contains('browser-mode'));
  assert.equal(await page.locator('#browserAddress').inputValue(), 'https://example.com/');
  await page.locator('#browserForward').click();
  await page.waitForFunction(() => document.body.classList.contains('browser-search-mode'));
  assert.equal(await page.locator('#browserAddress').inputValue(), 'NASA Artemis mission');
  report.checks.push({ name: 'browser history restores website and address-bar search entries', status: 'passed' });

  // Check the actual history gesture handler on mobile shell content and the
  // narrow in-site rails around an embedded page; cross-origin iframe gestures
  // themselves cannot bubble up to DiamondSite.
  await page.setViewportSize({width:375,height:812});
  await page.evaluate(()=>document.activeElement?.blur());
  await page.waitForTimeout(270);
  await checkDockedAssistant('mobile search results');
  await checkCrystalTypography('mobile search results',['#results .result a','#results .snippet']);
  // Actual search-result scrolling, not just a synthetic swipe, must hide the
  // entire mobile top shell and reveal it on a short scroll in the other direction.
  const y = await page.evaluate(()=>{const el=document.scrollingElement;el.scrollTop=Math.min(220,el.scrollHeight-el.clientHeight);return el.scrollTop});
  assert(y>26,'Search results must provide scrolling content for chrome test');
  await page.waitForFunction(()=>document.body.classList.contains('browser-chrome-hidden')&&document.querySelector('#browserShell').getBoundingClientRect().bottom<=1);
  await page.waitForTimeout(260);
  await page.evaluate(()=>{document.scrollingElement.scrollTop-=20});
  await page.waitForFunction(()=>!document.body.classList.contains('browser-chrome-hidden')&&document.querySelector('#browserShell').getBoundingClientRect().top>=-1);
  await swipe('#results',0,-95);
  await page.waitForFunction(()=>document.body.classList.contains('browser-chrome-hidden'));
  await swipe('#results',0,18);
  await page.waitForFunction(()=>!document.body.classList.contains('browser-chrome-hidden'));
  // Keyboard/focus access must make the offscreen address field available.
  await swipe('#results',0,-95);
  await page.waitForFunction(()=>document.body.classList.contains('browser-chrome-hidden'));
  await page.locator('#browserAddress').focus();
  await page.waitForFunction(()=>!document.body.classList.contains('browser-chrome-hidden'));
  await page.evaluate(()=>{document.activeElement?.blur();document.scrollingElement.scrollTop=0});
  await page.waitForFunction(()=>!document.body.classList.contains('browser-chrome-hidden')&&document.querySelector('#browserShell').getBoundingClientRect().top>=-1);
  report.checks.push({name:'mobile search chrome hides on reading scroll, reveals on small reverse swipe and focus',status:'passed'});
  await swipe('#browserAddress',110);
  assert.equal(await page.locator('#browserAddress').inputValue(), 'NASA Artemis mission');
  await swipe('#results',20,130);
  assert.equal(await page.locator('#browserAddress').inputValue(), 'NASA Artemis mission');
  await swipe('#results',110);
  await page.waitForFunction(() => document.body.classList.contains('browser-mode'));
  assert.equal(await page.locator('#browserAddress').inputValue(), 'https://example.com/');
  assert(await page.locator('.browser-swipe-edge-right').isVisible());
  const initialFrameHeight = (await page.locator('.browser-frame-wrap').boundingBox()).height;
  await swipe('.browser-swipe-edge-left',0,-95);
  await page.waitForFunction(()=>document.body.classList.contains('browser-chrome-hidden')&&document.querySelector('.browser-toolbar').getBoundingClientRect().height<=1);
  const expandedFrameHeight = (await page.locator('.browser-frame-wrap').boundingBox()).height;
  assert(expandedFrameHeight>initialFrameHeight+35,'Embedded website should take the freed browser chrome space');
  assert.equal(await page.locator('#aiLaunch').evaluate(el=>getComputedStyle(el).opacity),'0','Assistant follows hidden mobile browser chrome');
  await swipe('.browser-swipe-edge-left',0,20);
  await page.waitForFunction(()=>!document.body.classList.contains('browser-chrome-hidden')&&document.querySelector('.browser-toolbar').getBoundingClientRect().height>=30);
  await page.waitForTimeout(220);
  await checkDockedAssistant('mobile website after reverse swipe');
  await swipe('.browser-swipe-edge-left',0,-95);
  await page.waitForFunction(()=>document.body.classList.contains('browser-chrome-hidden'));
  report.checks.push({name:'mobile website edge swipe collapses browser chrome, expands page and reveals controls',status:'passed'});
  // The horizontal forward gesture should still navigate and reveal hidden chrome.
  await swipe('.browser-swipe-edge-right',-110);
  await page.waitForFunction(() => document.body.classList.contains('browser-search-mode'));
  assert.equal(await page.locator('#browserAddress').inputValue(), 'NASA Artemis mission');
  assert(await page.locator('.browser-toolbar').isVisible());
  report.checks.push({ name: 'mobile swipes navigate browser history and ignore vertical/input gestures', status: 'passed' });

  // Reproduce the user's actual flow: open a real restored search result,
  // swipe right to that search, then swipe left to the same opened website.
  const restoredLink = page.locator('#results .result a[href^="http"]').first();
  await restoredLink.waitFor({state:'visible'});
  const resultURL = await restoredLink.getAttribute('href');
  await restoredLink.click();
  await page.waitForFunction(()=>document.body.classList.contains('browser-mode'));
  assert.equal(new URL(page.url()).origin, new URL(base).origin);
  assert.equal(await page.locator('#browserAddress').inputValue(), resultURL);
  assert(await page.locator('.browser-toolbar').isVisible());
  await checkDockedAssistant('mobile clicked search-result website',true);
  await swipe('.browser-swipe-edge-left',110);
  await page.waitForFunction(()=>document.body.classList.contains('browser-search-mode'));
  assert.equal(await page.locator('#browserAddress').inputValue(), 'NASA Artemis mission');
  await swipe('#results',-110);
  await page.waitForFunction(()=>document.body.classList.contains('browser-mode'));
  assert.equal(await page.locator('#browserAddress').inputValue(), resultURL);
  await swipe('.browser-swipe-edge-left',110);
  await page.waitForFunction(()=>document.body.classList.contains('browser-search-mode'));
  report.checks.push({ name: 'mobile search-result click and bidirectional swipe preserve the same search and page', status:'passed' });

  // The home feed scrolls in its own main element, unlike search results.
  await page.locator('#browserNewTab').click();
  await page.waitForFunction(()=>document.body.classList.contains('browser-newtab-mode'));
  await page.waitForTimeout(270);
  const homeY=await page.locator('main').evaluate(el=>{el.scrollTop=Math.min(220,el.scrollHeight-el.clientHeight);return el.scrollTop});
  assert(homeY>26,'Home feed should scroll');
  await page.waitForFunction(()=>document.body.classList.contains('browser-chrome-hidden')&&document.querySelector('#browserShell').getBoundingClientRect().bottom<=1);
  await page.waitForTimeout(260);
  await page.locator('main').evaluate(el=>{el.scrollTop-=20});
  await page.waitForFunction(()=>!document.body.classList.contains('browser-chrome-hidden')&&document.querySelector('#browserShell').getBoundingClientRect().top>=-1);
  await page.locator('#optionalOriginalsArchive').evaluate(el=>{el.open=true});
  await swipe('#episode',0,-95);
  assert.equal(await page.evaluate(()=>document.body.classList.contains('browser-chrome-hidden')),false,'Cinema video controls must not trigger browser auto-hide');
  await page.locator('.browser-tab.active .tab-close').click();
  await page.waitForFunction(()=>document.body.classList.contains('browser-search-mode'));
  report.checks.push({name:'mobile home feed auto-hide respects cinema and separate main scroll container',status:'passed'});
  await page.setViewportSize({width:1440,height:1000});
  await swipe('#results',0,-95);
  assert.equal(await page.evaluate(()=>document.body.classList.contains('browser-chrome-hidden')),false,'Desktop toolbar must remain unchanged');

  await page.locator('#browserNewTab').click();
  await page.waitForFunction(() => document.body.classList.contains('browser-newtab-mode'));
  await page.locator('#query').fill('Houston public library');
  await page.locator('#query').press('Enter');
  await page.waitForFunction(() => document.body.classList.contains('browser-search-mode') && document.querySelector('#browserAddress')?.value === 'Houston public library' && !/searching|loading/i.test(document.querySelector('#status')?.textContent || '') && document.querySelector('#results')?.children.length > 0, { timeout: 60000 });
  await page.locator('.browser-tab[data-browser-tab]').filter({ hasText: 'NASA Artemis mission - Search' }).click();
  await page.waitForFunction(() => document.body.classList.contains('browser-search-mode'));
  assert.equal(await page.locator('#browserAddress').inputValue(), 'NASA Artemis mission');
  await page.locator('.browser-tab[data-browser-tab]').filter({ hasText: 'Houston public library - Search' }).click();
  await page.waitForFunction(() => document.body.classList.contains('browser-search-mode'));
  assert.equal(await page.locator('#browserAddress').inputValue(), 'Houston public library');
  report.checks.push({ name: 'switching tabs restores each tab’s independent page state', status: 'passed' });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.classList.contains('browser-search-mode') || document.body.classList.contains('browser-mode') || document.body.classList.contains('browser-newtab-mode'), { timeout: 15000 });
  assert.equal(await page.locator('#browserAddress').inputValue(), 'Houston public library');
  report.checks.push({ name: 'browser session restores active tab and search after reload', status: 'passed' });

  // API guard tests deliberately stop before the upstream assistant binding,
  // so CI never spends a model call or needs an AI provider secret.
  const assistantUrl = new URL('/api/assistant', base);
  const rejectedOrigin = await page.request.post(assistantUrl.toString(), {
    headers: { 'content-type': 'application/json', origin: 'https://attacker.example' },
    data: { message: 'hello' }
  });
  assert.equal(rejectedOrigin.status(), 403, 'Assistant must reject cross-origin requests');
  const emptyAssistantMessage = await page.request.post(assistantUrl.toString(), {
    headers: { 'content-type': 'application/json', origin: new URL(base).origin },
    data: { message: '   ' }
  });
  assert.equal(emptyAssistantMessage.status(), 400, 'Assistant must reject empty messages before calling upstream');
  report.checks.push({ name: 'assistant origin and empty-message guards (no model call)', status: 'passed' });

  await page.locator('#aiLaunch').click();
  await page.locator('#aiPanel').waitFor({ state: 'visible' });
  await page.locator('#aiPrompt').waitFor({ state: 'visible' });
  report.checks.push({ name: 'DIAMOND assistant panel and composer', status: 'passed' });

  if (consoleErrors.length) report.errors.push(...consoleErrors.map(message => `Browser page error: ${message}`));
  assert.equal(consoleErrors.length, 0, 'Browser JavaScript errors were reported');
} catch (error) {
  report.errors.push(error.stack || error.message);
} finally {
  await browser.close();
}
console.log(JSON.stringify(report, null, 2));
if (report.errors.length) process.exitCode = 1;
