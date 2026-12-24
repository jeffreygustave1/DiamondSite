import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf('function rankResearchSources('),end=html.indexOf('function renderCitedAnswer(',start);
const rank=vm.runInNewContext(html.slice(start,end)+'\nrankResearchSources',{URL});
test('research ranks relevant direct sources first, not unrelated institutional pages',()=>{
 const items=[{title:' unrelated government report',url:'https://agency.gov/annual',snippet:'Budget tables'},{title:'Eiffel Tower architecture',url:'https://toureiffel.paris/history',snippet:'Official Eiffel Tower history'},{title:'Eiffel Tower engineering',url:'https://engineering.example.com/tower',snippet:'Architecture methods'},{title:'Eiffel Tower architecture',url:'https://toureiffel.paris/history?utm_source=feed#top',snippet:'Duplicate'},{title:'Eiffel Tower history',url:'https://toureiffel.paris/other',snippet:'More original history'},{title:'Eiffel Tower',url:'https://toureiffel.paris/third',snippet:'Duplicate publisher'}];
 const results=rank(items,'Eiffel Tower architecture');assert.equal(results[0].url,'https://toureiffel.paris/history');assert.equal(results[1].url,'https://engineering.example.com/tower');assert.equal(results.filter(x=>new URL(x.url).hostname==='toureiffel.paris').length,2);assert(!results.some(x=>x.url.includes('utm_source')))
});
test('bounded prompt and canonical shared rendering',()=>{assert.match(html,/message:prompt\.slice\(0,19000\)/);assert.match(html,/DiamondMessageRenderer\??\.render\(parent,text\)/);assert.match(html,/createTreeWalker\(parent,NodeFilter\.SHOW_TEXT/);assert.match(html,/link.className='ai-inline-citation'/)});
