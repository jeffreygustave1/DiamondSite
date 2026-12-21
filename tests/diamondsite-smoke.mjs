import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = (process.env.DIAMONDSITE_URL || 'https://diamondsite.pages.dev').replace(/\/$/, '');
const cases = [
  { kind: 'web', q: 'artificial intelligence research', expectResults: true },
  { kind: 'news', q: 'artificial intelligence news', expectResults: false },
  { kind: 'images', q: 'moon landscape', expectResults: true },
  { kind: 'videos', q: 'artificial intelligence explainers', expectResults: true },
  { kind: 'maps', q: 'coffee shop Houston TX', expectResults: true },
  { kind: 'shopping', q: 'Sony WH-1000XM6', expectResults: false }
];

const browser = await chromium.launch({ headless: true });
const report = { target: base, checks: [], errors: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const consoleErrors = [];
  page.on('pageerror', error => consoleErrors.push(error.message));
  const home = await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 45000 });
  assert(home && home.ok(), `Homepage returned ${home?.status()}`);
  assert.equal(await page.title(), 'DiamondSite');
  await page.locator('#query').waitFor({ state: 'visible' });
  for (const kind of ['web','images','videos','maps','news','shopping','ai']) {
    assert.equal(await page.locator(`.tab[data-kind="${kind}"]`).count(), 1, `Missing ${kind} tab`);
  }
  report.checks.push({ name: 'homepage and search tabs', status: 'passed' });

  for (const item of cases) {
    const url = new URL('/api/search', base);
    url.searchParams.set('q', item.q);
    url.searchParams.set('kind', item.kind);
    const response = await page.request.get(url.toString(), { timeout: 60000 });
    assert(response.ok(), `${item.kind} API returned HTTP ${response.status()}`);
    const data = await response.json();
    assert(Array.isArray(data.results), `${item.kind} API did not return a results array`);
    const count = data.results.length;
    const sources = Array.isArray(data.sources) ? data.sources : [];
    if (item.expectResults) assert(count > 0, `${item.kind} returned zero results`);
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
    const urls = data.results.map(result => result.url).filter(Boolean);
    assert.equal(new Set(urls).size, urls.length, item.kind + ' page 2 contains duplicate URLs');
    report.checks.push({ name: item.kind + ' pagination API', status: 'passed', count: data.results.length, hasMore: Boolean(data.hasMore), sources: data.sources || [] });
  }

  // Verify image search filter parameters are accepted by the live API.
  const filteredImages = new URL('/api/search', base);
  filteredImages.searchParams.set('q', 'blue mountain lake');
  filteredImages.searchParams.set('kind', 'images');
  filteredImages.searchParams.set('safeSearch', 'strict');
  filteredImages.searchParams.set('color', 'blue');
  const filteredResponse = await page.request.get(filteredImages.toString(), { timeout: 60000 });
  assert(filteredResponse.ok(), 'Filtered image search returned HTTP ' + filteredResponse.status());
  const filteredData = await filteredResponse.json();
  assert(Array.isArray(filteredData.results), 'Filtered image search did not return a results array');
  assert((filteredData.sources || []).every(source => source === 'Bing Images'), 'Filtered image search included a provider that cannot guarantee the selected filters');
  report.checks.push({ name: 'image filters API', status: 'passed', count: filteredData.results.length, sources: filteredData.sources || [] });

  // Verify the public page reader rejects private-network targets.
  const privateReadUrl = new URL('/api/read', base);
  privateReadUrl.searchParams.set('url', 'https://127.0.0.1/');
  const privateReadResponse = await page.request.get(privateReadUrl.toString(), { timeout: 15000 });
  assert([400, 403].includes(privateReadResponse.status()), 'Reader must reject private IP targets');
  report.checks.push({ name: 'reader private-network protection', status: 'passed', statusCode: privateReadResponse.status() });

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
  report.checks.push({ name: 'web search UI interaction', status: 'passed' });

  await page.locator('.tab[data-kind="news"]').click();
  assert.equal(await page.locator('.tab[data-kind="news"]').getAttribute('aria-pressed'), 'true');
  report.checks.push({ name: 'category tab selection', status: 'passed' });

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
