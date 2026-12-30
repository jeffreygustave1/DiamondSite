import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const home=require('../assets/diamond-youtube-home.js');

test('only real YouTube video URLs become playable grid items',()=>{
 assert.equal(home.videoIdFromUrl('https://www.youtube.com/watch?v=EOLpmYI2A7g'),'EOLpmYI2A7g');
 assert.equal(home.videoIdFromUrl('https://youtu.be/gN_iAbWjsk8?is=x'),'gN_iAbWjsk8');
 assert.equal(home.videoIdFromUrl('https://www.youtube.com/shorts/abcdefghijk'),'abcdefghijk');
 assert.equal(home.videoIdFromUrl('https://www.youtube.com/'),'');
 assert.equal(home.videoIdFromUrl('https://example.com/watch?v=EOLpmYI2A7g'),'');
 assert.equal(home.isShortUrl('https://www.youtube.com/shorts/abcdefghijk'),true);
});

test('search results normalize with channel, views and age; duplicates drop',()=>{
 const items=home.normalizeItems([
  {title:'Big video',url:'https://www.youtube.com/watch?v=EOLpmYI2A7g',source:'YouTube',snippet:'1.2M views · 3 days ago'},
  {title:'Duplicate',url:'https://youtu.be/EOLpmYI2A7g'},
  {title:'Not YouTube',url:'https://vimeo.com/123'},
  {id:'gN_iAbWjsk8',title:'Fruit drama',creator:'Fruvella AI',duration:'15:03'},
 ]);
 assert.equal(items.length,2);
 assert.equal(items[0].meta,'1.2M views · 3 days ago');
 assert.equal(items[1].channel,'Fruvella AI');
 assert.equal(items[1].duration,'15:03');
});

test('tab-history URLs: home, chip, search, watch, shorts, saved',()=>{
 assert.equal(home.youtubeUrlForState({view:'home',category:'All',query:''}),'https://www.youtube.com/');
 assert.equal(home.youtubeUrlForState({view:'home',category:'Gaming',query:''}),'https://www.youtube.com/results?search_query=Gaming');
 assert.equal(home.youtubeUrlForState({view:'home',category:'Shorts',query:''}),'https://www.youtube.com/shorts');
 assert.equal(home.youtubeUrlForState({view:'home',category:'',query:'haiti news'}),'https://www.youtube.com/results?search_query=haiti%20news');
 assert.equal(home.youtubeUrlForState({view:'watch',video:{id:'EOLpmYI2A7g'}}),'https://www.youtube.com/watch?v=EOLpmYI2A7g');
 assert.equal(home.youtubeUrlForState({view:'watch',video:{id:'EOLpmYI2A7g',short:true}}),'https://www.youtube.com/shorts/EOLpmYI2A7g');
 assert.equal(home.youtubeUrlForState({view:'saved',savedLabel:'Watch later'}),'https://www.youtube.com/playlist?list=WL');
 assert.equal(home.accountLabel({diamondId:'jeffrey@Diamond.com'}),'jeffrey');
 assert.equal(home.accountLabel(null),'');
});
test('home has categories, a non-empty seed grid and dedup merge',()=>{
 assert.ok(home.CATEGORIES.some(([name])=>name==='Shorts'));
 assert.ok(home.CATEGORIES.some(([name])=>name==='Gaming'));
 assert.ok(home.normalizeItems(home.SEED).length>=8);
 assert.equal(home.mergeItems([{id:'a'}],[{id:'a'},{id:'b'}]).length,2);
});
