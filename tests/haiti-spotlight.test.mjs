import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {CULTURE,FOOTBALL,validSports,CHECKED}=require('../assets/haiti-spotlight-v1.js');
test('positive Haiti culture uses documented real Commons photos and attribution',()=>{
 assert.equal(CHECKED,'2026-12-24');assert.equal(CULTURE.length,6);
 assert.equal(new Set(CULTURE.map(x=>x.url)).size,6);
 assert.equal(CULTURE.filter(x=>x.image).length,5);
 for(const x of CULTURE.filter(x=>x.image)){assert.ok(x.image.startsWith('https://thumb.wikimedia.org/'));assert.ok(x.creditUrl.startsWith('https://commons.wikimedia.org/wiki/File:'));assert.ok(x.credit)}
});
test('Haiti women and men have dated confirmed official sources, no invented fixtures',()=>{
 assert.ok(FOOTBALL.some(x=>x.title==='Haiti Women vs Ghana'&&x.date.includes('Feb 26, 2027')&&x.source.includes('Dec 23, 2026')));
 assert.ok(FOOTBALL.some(x=>x.title==='Haiti Men vs Nicaragua'&&x.date.includes('pending')));
 assert.ok(FOOTBALL.some(x=>x.title==='USA 2 – 0 Haiti'&&x.date==='Nov 18, 2026'));
});
test('public sport cards accept current dated publisher links but not arbitrary media URLs',()=>{
 const row={url:'https://www.espn.com/nba/story/_/id/1',source:'ESPN',title:'Exact headline',publishedAt:'2026-12-24T18:00:00Z'};
 assert.equal(validSports({items:[row,row,{...row,url:'https://evil.test/nba/story/1'},{...row,url:'https://www.espn.com/video/clip/1'}]}).length,1);
});
