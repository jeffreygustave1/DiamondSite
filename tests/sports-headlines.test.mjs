import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSports,mergeSports,safeArticle} from '../functions/api/sports-headlines.js';
const now=Date.UTC(2026,11,24,20,0);
const item=(title,url,pub='Thu, 24 Dec 2026 13:56:38 EST')=>`<item><title><![CDATA[${title}]]></title><link>${url}</link><pubDate>${pub}</pubDate></item>`;
test('ESPN terms respected: exact title and link, explicit ESPN attribution, no unsupported photos',()=>{
 const url='https://www.espn.com/soccer/story/_/id/1?x=1',rows=parseSports(item('An exact & title',url),now);assert.equal(rows.length,1);
 assert.equal(rows[0].title,'An exact & title');assert.equal(rows[0].url,url);assert.equal(rows[0].source,'ESPN');assert.equal(rows[0].thumbnail,null);
 assert.equal(rows[0].category,'Soccer');assert.equal(mergeSports([rows,rows]).length,1);
});
test('bad external sources, video URLs and stale/future dates are rejected',()=>{
 assert.equal(safeArticle('https://evil.test/nba/story/1'),null);
 assert.equal(safeArticle('https://www.espn.com/video/clip/1'),null);
 assert.equal(safeArticle('https://www.espn.com/nba/story/1.mp4'),null);
 assert.equal(parseSports(item('Old','https://www.espn.com/nba/story/1','2024-01-01'),now).length,0);
 assert.equal(parseSports(item('Future','https://www.espn.com/nba/story/1','2028-01-01'),now).length,0);
});
