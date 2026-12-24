/* DIAMOND daily discovery — editorial rotation of verified official links, no tracking or network fetch. */
(function(){
'use strict';
const destinations=[
 {id:'space',category:'SCIENCE',title:'Explore the solar system',description:'Discover planets, missions and what NASA is learning.',source:'NASA',url:'https://science.nasa.gov/solar-system/',icon:'✦'},
 {id:'parks',category:'TRAVEL',title:'Find your next national park',description:'Discover parks by location or activity.',source:'National Park Service',url:'https://www.nps.gov/findapark/index.htm',icon:'⌁'},
 {id:'quakes',category:'EARTH',title:'See the planet in motion',description:'Explore recent earthquakes and the science behind them.',source:'USGS',url:'https://www.usgs.gov/programs/earthquake-hazards',icon:'◉'},
 {id:'economy',category:'BUSINESS',title:'Understand the economy',description:'Explore charts and published economic data for yourself.',source:'FRED · St. Louis Fed',url:'https://fred.stlouisfed.org/',icon:'↗'},
 {id:'weather',category:'EVERYDAY',title:'Check the weather ahead',description:'Find official forecasts and local alerts.',source:'National Weather Service',url:'https://www.weather.gov/',icon:'☼'},
 {id:'web',category:'BUILD',title:'Learn to build for the web',description:'Explore practical guides and web development references.',source:'MDN Web Docs',url:'https://developer.mozilla.org/en-US/',icon:'⌘'},
 {id:'books',category:'READ',title:'Find a book to read today',description:'Browse the free eBook library and discover a new author.',source:'Project Gutenberg',url:'https://www.gutenberg.org/',icon:'▤'},
 {id:'map',category:'EXPLORE',title:'Look somewhere new',description:'Explore communities, routes and places on an open map.',source:'OpenStreetMap',url:'https://www.openstreetmap.org/',icon:'◈'}
];
const dayKey=now=>Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000);
function daily(now=new Date(),offset=0){const n=destinations.length,start=((dayKey(now)*3+offset*3)%n+n)%n;return Array.from({length:3},(_,i)=>destinations[(start+i)%n])}
function categoryCounts(stories){const map=new Map;for(const story of stories){const name=String(story||'Latest').trim()||'Latest';map.set(name,(map.get(name)||0)+1)}return [...map].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))}
if(typeof module!=='undefined'&&module.exports){module.exports={destinations,daily,categoryCounts};return}
const root=document.getElementById('homeDiscovery');if(!root||document.getElementById('dailyDiscover'))return;
function element(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt)e.textContent=txt;return e}
const panel=element('section','discovery-panel daily-discover');panel.id='dailyDiscover';panel.dataset.homeSection='discover';panel.setAttribute('aria-labelledby','dailyDiscoverTitle');
const header=element('div','daily-head'),copy=element('div'),kicker=element('p','daily-kicker','DIAMOND DISCOVER'),heading=element('h3','','A little curiosity goes a long way.');heading.id='dailyDiscoverTitle';copy.append(kicker,heading);
const next=element('button','daily-next','Explore more ↻');next.type='button';next.setAttribute('aria-label','Show three more discovery destinations');header.append(copy,next);
const grid=element('div','daily-grid'),note=element('p','daily-note','Handpicked official destinations · Changes daily · No personal tracking');panel.append(header,grid,note);
const discoveryGrid=root.querySelector('.discovery-grid');root.insertBefore(panel,discoveryGrid||null);
let offset=0,shownDay=dayKey(new Date()),active='All';
function render(){grid.replaceChildren();for(const item of daily(new Date(),offset)){const link=element('a','daily-card');link.href=item.url;link.rel='noopener noreferrer';link.target='_blank';link.setAttribute('aria-label',item.title+' — '+item.source);
 const icon=element('span','daily-icon',item.icon);icon.setAttribute('aria-hidden','true');const text=element('span','daily-copy');text.append(element('small','daily-category',item.category),element('strong','',item.title),element('span','daily-desc',item.description),element('small','daily-source',item.source+' ↗'));link.append(icon,text);
 link.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;const event=new CustomEvent('diamondsite:open-discovery',{cancelable:true,detail:{url:item.url,title:item.title}});if(!document.dispatchEvent(event))e.preventDefault()});grid.append(link)}}
next.addEventListener('click',()=>{offset=(offset+1)%destinations.length;render()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&dayKey(new Date())!==shownDay){shownDay=dayKey(new Date());offset=0;render()}});render();
// Filter only the stories already fetched by the existing publisher feed.
const feed=document.getElementById('newsFeed');if(!feed)return;const filters=element('div','daily-news-filters');filters.dataset.homeSection='news';filters.setAttribute('aria-label','Filter current headlines');const report=element('p','daily-filter-status');report.setAttribute('aria-live','polite');feed.before(filters,report);
const cards=()=>[...feed.querySelectorAll('.news-item')];const nameOf=card=>card.querySelector('.news-category')?.textContent?.trim()||'Latest';
function filter(){const current=cards();const counts=categoryCounts(current.map(nameOf));if(active!=='All'&&!counts.some(([n])=>n===active))active='All';
 filters.replaceChildren();for(const [label,count] of [['All',current.length],...counts]){const b=element('button','daily-filter',label+' · '+count);b.type='button';b.setAttribute('aria-pressed',String(label===active));b.addEventListener('click',()=>{active=label;filter();[...filters.children].find(x=>x.getAttribute('aria-pressed')==='true')?.focus()});filters.append(b)}
 let n=0;for(const card of current){const visible=active==='All'||nameOf(card)===active;card.classList.toggle('daily-hidden-story',!visible);if(visible)n++}filters.hidden=current.length===0;report.hidden=current.length===0;report.textContent=active==='All'?'All current headlines':n+' current '+active+' '+(n===1?'story':'stories');
}
new MutationObserver(filter).observe(feed,{childList:true});filter();
})();