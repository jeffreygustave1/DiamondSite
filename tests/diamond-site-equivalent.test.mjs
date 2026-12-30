import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const eq=require('../assets/diamond-site-equivalent.js');
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('known blocked sites route to tailored in-site equivalents',()=>{
 assert.equal(eq.isBlockedUrl('https://chatgpt.com/'),true);
 assert.equal(eq.profileForUrl('https://chatgpt.com/').type,'chat');
 assert.equal(eq.profileForUrl('https://www.google.com/').type,'search');
 assert.equal(eq.profileForUrl('https://www.facebook.com/').type,'social');
 assert.equal(eq.profileForUrl('https://www.instagram.com/').type,'social');
 assert.equal(eq.profileForUrl('https://x.com/').type,'social');
 assert.equal(eq.profileForUrl('https://www.tiktok.com/').type,'social');
 assert.equal(eq.profileForUrl('https://www.netflix.com/').type,'stream');
 assert.equal(eq.profileForUrl('https://www.amazon.com/').type,'shop');
 assert.equal(eq.profileForUrl('https://mail.google.com/').type,'mail');
 assert.equal(eq.profileForUrl('https://www.chase.com/').type,'secure');
 assert.equal(eq.isBlockedUrl('https://en.wikipedia.org/wiki/Haiti'),false);
});

test('any unknown domain gets a generic equivalent profile',()=>{
 const p=eq.profileForUrl('https://www.some-random-shop.example.org/page');
 assert.equal(p.type,'generic');
 assert.equal(p.host,'some-random-shop.example.org');
 assert.ok(p.label.length>0);
 assert.ok(p.chips.length>=4);
 assert.equal(eq.profileForUrl('not a url'),null);
});

test('equivalent cards normalize real search results and dedupe',()=>{
 const cards=eq.normalizeCards([
  {title:'A',url:'https://facebook.com/a',snippet:'one',source:'Facebook',thumbnail:'https://img.example/a.jpg'},
  {title:'Dup',url:'https://facebook.com/a'},
  {title:'Bad',url:'javascript:alert(1)'},
  {title:'B',url:'https://example.com/b',price:'$9.99'},
 ]);
 assert.equal(cards.length,2);
 assert.equal(cards[0].thumbnail,'https://img.example/a.jpg');
 assert.equal(cards[1].price,'$9.99');
});

test('omnibox keeps the real domain for equivalent views',()=>{
 const chat=eq.profileForUrl('https://chatgpt.com/');
 assert.equal(eq.urlForState(chat,{view:'home',chip:'New chat',query:''}),'https://chatgpt.com/');
 const google=eq.profileForUrl('https://www.google.com/');
 assert.equal(eq.urlForState(google,{view:'home',query:'haiti'}),'https://www.google.com/search?q=haiti');
 const fb=eq.profileForUrl('https://www.facebook.com/');
 assert.equal(eq.urlForState(fb,{view:'detail',card:{url:'https://www.facebook.com/post/1'}}),'https://www.facebook.com/post/1');
});

test('index routes blocked + blank unknown sites to the equivalent, no dead card',()=>{
 assert.match(index,/mountSiteEquivalent\(tab,entry,original,frame\)/);
 assert.match(index,/diamond-site-equivalent\.js\?v=mobile-wave2-/);
 assert.match(index,/Open inside DiamondSite instead/);
 assert.match(index,/!frameLoaded\)mountSiteEquivalent/);
});

test('duplicate bottom search results are removed, top results kept',()=>{
 assert.doesNotMatch(index,/mountCatalog/);
 assert.match(index,/\[data-catalog-discovery\],\[data-catalog-overview\]\{display:none!important\}/);
 assert.match(index,/id="results" aria-label="Search results"/);
});

test('endless results + embeddable sites work inside', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const api = readFileSync(new URL('../functions/api/search.js', import.meta.url), 'utf8');
  assert.match(api, /MAX_WEB_PAGE = 250/);
  assert.match(html, /attachEndlessSentinel/);
  assert.match(html, /broadenEndless/);
  assert.match(html, /maps:\['maps'\]/);
  assert.match(html, /allow-forms allow-scripts allow-same-origin allow-popups allow-modals allow-downloads/);
  assert.match(html, /fullscreen; payment; publickey-credentials-get/);
  for (const host of ['en.wikipedia.org','example.com','developer.mozilla.org','www.openstreetmap.org']) assert.equal(eq.isBlockedUrl('https://'+host+'/'), false, host);
});

test('mobile autoplay not gated by reduced-motion; mobile chrome reachable', () => {
  for (const f of ['creator-spotlight-v4.js','fruit-creator-shelf-v3.js']) {
    const src = readFileSync(new URL('../assets/'+f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /paused=reducedMotion|!reducedMotion&&/);
    assert.match(src, /diamondsite:drama-resume/);
  }
  const yt = readFileSync(new URL('../assets/diamond-youtube-home.js', import.meta.url), 'utf8');
  assert.match(yt, /dyh-top\{flex-wrap:wrap/);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /diamond-id-pill-label">DIAMOND ID/);
  assert.match(html, /#browserNewTab\{flex:0 0 36px;position:sticky/);
});

test('mobile wave2: gmail/mail route to Diamond Mail, netflix catalogue, profile, chat retry', () => {
  assert.equal(eq.isBlockedUrl('https://gmail.com/'), true);
  assert.equal(eq.profileForUrl('https://gmail.com/').type, 'mail');
  assert.equal(eq.profileForUrl('https://mail.example.com/').type, 'mail');
  assert.equal(eq.profileForUrl('https://www.netflix.com/').type, 'stream');
  const src = readFileSync(new URL('../assets/diamond-site-equivalent.js', import.meta.url), 'utf8');
  assert.match(src, /stream:'web'/);
  assert.match(src, /youtube\\.\|youtu\\\.be\|vimeo/);
  assert.match(src, /dse-stream-hero/);
  assert.match(src, /Diamond Mail/);
  assert.match(src, /dse-mobile-profile/);
  assert.match(src, /data-type="chat"\] \.dse-search\{display:none\}/);
  assert.match(src, /retrying/);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /'gmail\.com':'Gmail'/);
  assert.match(html, /mobile-wave2-/);
  assert.match(html, /#browserTabs\{padding-right:48px/);
  for (const f of ['creator-spotlight-v4.js','fruit-creator-shelf-v3.js']) {
    const shelf = readFileSync(new URL('../assets/'+f, import.meta.url), 'utf8');
    assert.match(shelf, /flags\.push\(slot\.memberPaused===true\);/);
    assert.doesNotMatch(shelf, /slot\.playing!==true/);
  }
  const player = readFileSync(new URL('../assets/diamond-drama-player.js', import.meta.url), 'utf8');
  assert.match(player, /autoplay/); assert.match(player, /playsinline/);
  const assistant = readFileSync(new URL('../functions/api/assistant.js', import.meta.url), 'utf8');
  assert.match(assistant, /diamondsite-free-fallback/);
  assert.match(assistant, /llama-3\.2-3b-instruct/);
});
