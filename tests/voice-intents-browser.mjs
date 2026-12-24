import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),searches=[];
 await page.addInitScript(()=>{window.__voiceStarts=0;window.SpeechRecognition=class{start(){window.__voiceStarts++;window.__voice=this;this.onstart?.()}stop(){this.onend?.()}abort(){this.onerror?.({error:'aborted'})}}});
 await page.route('**/*',route=>{const req=route.request(),url=new URL(req.url());if(req.resourceType()==='media'||/youtube|youtu\.be|tiktok/.test(url.hostname))return route.abort();if(url.pathname==='/api/search'){const q=url.searchParams.get('q');searches.push(q);return route.fulfill({json:{results:[{title:'Result '+q,url:'https://example.com/',snippet:'Synthetic result',source:'Test'}],sources:['Test']}})}return route.continue()});
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>Boolean(window.DiamondBrowserIntents&&window.DiamondSiteVoiceActions));
 const address=page.locator('#browserAddress'),query=page.locator('#query');
 const spoken=async(mic,text,final=true)=>{await page.locator(mic).click();await page.evaluate(({text,final})=>{window.__voice.onresult({results:[Object.assign([{transcript:text}],{isFinal:final})]});window.__voice.onend()},{text,final})};
 const home='#homeVoiceSearch',bar='#browserVoiceSearch';
 assert.equal(await page.evaluate(()=>window.__voiceStarts),0);
 await spoken(home,'search weather in Houston',false);assert.equal(searches.length,0);assert.equal(await query.inputValue(),'search weather in Houston');
 await spoken(home,'search synthetic voice intent');await page.locator('#results .result').first().waitFor();assert(searches.includes('synthetic voice intent'));
 await spoken(bar,'open YouTube');const proceed=page.getByRole('button',{name:/Continue with/i});await page.waitForFunction(()=>document.getElementById('browserAddress').value.includes('youtube.com'));assert.equal(await proceed.count(),0);
 await spoken(bar,'play documentary about space on YouTube');await page.waitForFunction(()=>document.getElementById('browserAddress').value.includes('search_query'));const path=new URL(await address.inputValue());assert.equal(path.hostname,'www.youtube.com');assert.equal(path.pathname,'/results');assert.equal(path.searchParams.get('search_query'),'documentary about space');assert(!path.searchParams.has('autoplay'));
 await spoken(bar,'open Unknown Local Brand');await proceed.waitFor();await page.locator('#browserVoiceCancel').click();assert.equal(new URL(await address.inputValue()).pathname,'/results');
 await spoken(bar,'open https://example.com');await proceed.waitFor();await proceed.click();await page.waitForFunction(()=>document.getElementById('browserAddress').value.includes('example.com'));
 await spoken(bar,'open javascript:alert(1)');assert.equal(await proceed.count(),0);assert.match(await page.locator('#browserVoiceStatus').textContent(),/not|invalid|blocked|unsafe|cannot/i);assert.match(await address.inputValue(),/example\.com/);
 await page.goto(base+'/private',{waitUntil:'domcontentloaded'});assert.equal(await page.locator('[data-diamond-voice-target],script[src*="diamond-browser-intents"]').count(),0);
 console.log('PASS explicitly activated final-only central intent search, direct known website/YouTube search with ambiguous confirmation, ambiguous cancel, unsafe blocked, no autoplay or media and private exclusion.');
}finally{await browser.close()}
