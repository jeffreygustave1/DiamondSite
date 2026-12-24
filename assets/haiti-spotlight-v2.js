/* Beautiful Haiti: historical/cultural discovery using verified licensed stills.
   Sports: official dated football facts and ESPN public RSS reader. No media playback. */
(function(){
'use strict';
const CHECKED='2026-12-24';
const CULTURE=[
{title:'Citadelle Laferrière',source:'UNESCO World Heritage',category:'Heritage',description:'A mountain fortress and enduring symbol of Haitian independence.',url:'https://whc.unesco.org/en/list/180',image:'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d4/Citadelle_Laferri%C3%A8re_Aerial_View.jpg/500px-Citadelle_Laferri%C3%A8re_Aerial_View.jpg',credit:'SPC Gibran Torres, U.S. Army · Public domain',creditUrl:'https://commons.wikimedia.org/wiki/File:Citadelle_Laferri%C3%A8re_Aerial_View.jpg',icon:'🏰'},
{title:'Bassin Bleu',source:'Visit Haiti',category:'Nature',description:'Cobalt pools and cascading waterfalls near Jacmel.',url:'https://visithaiti.com/wildlife-nature/bassin-bleu-waterfall/',image:'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Bassin_Bleu%2C_Haiti.jpg/500px-Bassin_Bleu%2C_Haiti.jpg',credit:'HOPE Art · CC BY 2.0',creditUrl:'https://commons.wikimedia.org/wiki/File:Bassin_Bleu,_Haiti.jpg',icon:'🌿'},
{title:'Soup Joumou',source:'UNESCO Intangible Heritage',category:'Food',description:'Haiti’s January 1 tradition, shared in celebration of independence.',url:'https://ich.unesco.org/en/RL/soup-joumou-01853',image:'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Soup_joumou.jpg/500px-Soup_joumou.jpg',credit:'Lëa-Kim Châteauneuf · CC BY-SA 4.0',creditUrl:'https://commons.wikimedia.org/wiki/File:Soup_joumou.jpg',icon:'🥣'},
{"title":"Griot (griyo)","source":"Visit Haiti","category":"Food","description":"Seasoned fried pork, a beloved Haitian staple.","url":"https://visithaiti.com/food-drink/15-creole-feasts/","image":"https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Griot_ha%C3%AFtien.jpg/500px-Griot_ha%C3%AFtien.jpg","credit":"Lëa-Kim Châteauneuf · CC BY-SA 4.0","creditUrl":"https://commons.wikimedia.org/wiki/File:Griot_ha%C3%AFtien.jpg","icon":"🍽️"},
{"title":"Pikliz","source":"Visit Haiti","category":"Food","description":"Spicy Haitian pickled vegetables, served alongside fritay.","url":"https://visithaiti.com/food-drink/haitian-street-food-you-have-to-try/","image":"https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/Haitian_Pikliz.jpg/500px-Haitian_Pikliz.jpg","credit":"Aliceba · CC BY-SA 4.0","creditUrl":"https://commons.wikimedia.org/wiki/File:Haitian_Pikliz.jpg","icon":"🌶️"},
{"title":"Diri kole, griot & pikliz","source":"Visit Haiti","category":"Food","description":"A traditional plate of rice and beans, meat and spicy pickled vegetables.","url":"https://visithaiti.com/food-drink/haitian-cuisine-food-guide/","image":"https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/Ayiti%26DR_2007_085.jpg/500px-Ayiti%26DR_2007_085.jpg","credit":"Coolsarahs · Public domain (2007)","creditUrl":"https://commons.wikimedia.org/wiki/File:Ayiti%26DR_2007_085.jpg","icon":"🍚"},
{title:'Jacmel Carnival',source:'UNESCO Creative Cities',category:'Arts & artists',description:'A celebration of mask-makers, artists and local craft traditions.',url:'https://www.unesco.org/fr/creative-cities/jacmel',image:'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/Kanaval_in_Jacmel_Haiti_2014_03.jpg/500px-Kanaval_in_Jacmel_Haiti_2014_03.jpg',credit:'HOPE Art · CC BY 2.0 (2014)',creditUrl:'https://commons.wikimedia.org/wiki/File:Kanaval_in_Jacmel_Haiti_2014_03.jpg',icon:'🎨'},
{title:'Jacmel’s coastline',source:'Visit Haiti',category:'Landscapes',description:'Discover the bay, beaches and coastal heritage of southeast Haiti.',url:'https://visithaiti.com/destinations/jacmel-city-guide/',image:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/Rade_de_Jacmel-Haiti.jpg/500px-Rade_de_Jacmel-Haiti.jpg',credit:'Community User Group Wikimédia Haïti · CC BY-SA 4.0',creditUrl:'https://commons.wikimedia.org/wiki/File:Rade_de_Jacmel-Haiti.jpg',icon:'🏝️'},
{title:'Keeping Haitian cuisine alive',source:'UNESCO Transcultura',category:'Community',description:'Chef Weizman’s work to preserve and share Caribbean culinary heritage.',url:'https://www.unesco.org/en/articles/caribbean-cuisine-transcends-borders-thanks-unescos-transcultura-programme?hub=365',icon:'👨‍🍳'}
];
const FOOTBALL=[
{title:'Haiti Women vs Ghana',category:'Women’s World Cup playoff',source:'FIFA · confirmed Dec 23, 2026',date:'Feb 26, 2027 · 20:00 local (Rabat)',description:'Winner qualifies for the 2027 FIFA Women’s World Cup.',url:'https://inside.fifa.com/tournament-organisation/news/final-three-fwomens-world-cup-brazil-2027-berths-rabat',image:"https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/Melchie_Dumornay.png/500px-Melchie_Dumornay.png",imageAlt:"Haitian international Melchie Dumornay at a club game, September 2025; archive photo, not the announced fixture.",credit:"Melchie Dumornay at club match, 2025 (archival) · LHC88 · CC BY 4.0",creditUrl:"https://commons.wikimedia.org/wiki/File:Melchie_Dumornay.png",icon:'🇭🇹 ⚽ 🇬🇭'},
{title:'Haiti Men vs Nicaragua',category:'Gold Cup qualifying',source:'Concacaf',date:'March 2027 · exact schedule pending',description:'Two-leg Gold Cup preliminary round.',url:'https://www.concacaf.com/competitions/gold-cup/news/2027-concacaf-gold-cup-prelims-matchups-confirmed',image:"https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5c/Derrick_Etienne_IMG_2019.jpg/500px-Derrick_Etienne_IMG_2019.jpg",imageAlt:"Derrick Etienne Jr. with Haiti national team, 2019 archive photo, not the announced fixture.",credit:"Derrick Etienne Jr., Haiti national team, 2019 (archival) · General116 · CC BY-SA 4.0",creditUrl:"https://commons.wikimedia.org/wiki/File:Derrick_Etienne_IMG_2019.jpg",icon:'🇭🇹 ⚽ 🇳🇮'},
{title:'Haiti Women 6 – 0 Panama',category:'Last women’s qualifying result · FT',source:'FIFA',date:'Dec 2, 2026',description:'Haiti secured a place in the World Cup playoff final phase.',url:'https://www.fifa.com/en/articles/el-salvador-costa-rica-panama-haiti-play-ins-roundup',icon:'🇭🇹 6:0 🇵🇦'},
{title:'USA 2 – 0 Haiti',category:'Last men’s result · FT',source:'Concacaf · FIFA',date:'Nov 18, 2026',description:'Nations League quarterfinal second leg.',url:'https://www.concacaf.com/competitions/nations-league/news/the-united-states-secures-quarterfinals-win-over-haiti',icon:'🇺🇸 2:0 🇭🇹'},
{title:'Follow the Grenadiers',category:'Official team updates',source:'FHF · Fédération Haïtienne de Football',description:'National teams, federation news and announcements.',url:'https://fhf.ht/',icon:'🇭🇹 ⚽'},
{title:'Haiti national team match centre',category:'Official fixtures/results',source:'Inside FIFA',description:'Check match schedules and updates from the official federation.',url:'https://inside.fifa.com/data-centre/teams/haiti',icon:'⚽'}
];
const sportIcon={'Basketball':'🏀','Football':'🏈','College football':'🏈','College basketball':'🏀','Baseball':'⚾','Soccer':'⚽','Hockey':'🏒','Tennis':'🎾','Golf':'⛳','Formula 1':'🏎️','MMA':'🥊','Boxing':'🥊','Sports':'🏆'};
function validSports(raw){
 const seen=new Set;return (Array.isArray(raw?.items)?raw.items:[]).filter(x=>{try{const u=new URL(x.url);if(u.protocol!=='https:'||u.hostname!=='www.espn.com'||u.username||u.password||u.port||!/^\/[a-z]+\//i.test(u.pathname)||/(?:\/video\/|\/watch\/|\.(?:mp4|webm|mp3|m3u8)$)/i.test(u.pathname)||x.source!=='ESPN'||typeof x.title!=='string'||!x.title||x.title.length>350||!Number.isFinite(Date.parse(x.publishedAt))||seen.has(u.href))return false;seen.add(u.href);return true}catch{return false}}).slice(0,12);
}
if(typeof module!=='undefined'&&module.exports){module.exports={CULTURE,FOOTBALL,validSports,CHECKED};return}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n}
function link(url,title,cls=''){
 const a=el('a',cls);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;const route=new CustomEvent('diamondsite:open-discovery',{cancelable:true,detail:{url:a.href,title}});if(!document.dispatchEvent(route))e.preventDefault()});return a
}
function card(x,cls){
 const article=el('article',cls),a=link(x.url,x.title,'haiti-card-link'),thumb=el('div','haiti-thumb'),copy=el('div','haiti-copy');
 if(x.image){const img=el('img');img.src=x.image;img.alt=x.imageAlt||x.title;img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{thumb.replaceChildren(el('span','haiti-category-icon',x.icon||'🇭🇹'))});thumb.append(img)}
 else {thumb.append(el('span','haiti-category-icon',x.icon||'🏆'));thumb.setAttribute('aria-hidden','true')}
 copy.append(el('span','haiti-source',x.category?x.category+' · '+x.source:x.source),el('strong','haiti-title',x.title));
 if(x.date)copy.append(el('span','haiti-date',x.date));
 if(x.description)copy.append(el('span','haiti-description',x.description));
 a.append(thumb,copy);article.append(a);
 if(x.credit){const credit=link(x.creditUrl,'Photo credit','haiti-photo-credit');credit.textContent='Photo: '+x.credit;article.append(credit)}
 return article
}
const culture=document.querySelector('[data-haiti-spotlight]'),football=document.querySelector('[data-haiti-football]'),sports=document.querySelector('[data-sports-headlines]');
if(culture){culture.append(...CULTURE.map(x=>card(x,'haiti-card')))}
if(football){football.append(...FOOTBALL.map(x=>card(x,'haiti-feed-card')));football.append(el('p','haiti-date','Verified team information: Dec 24, 2026 · Official sources for the latest schedules.'))}
if(!sports)return;
const list=el('div','haiti-sports-list'),status=el('p','haiti-date','Checking ESPN headlines…');status.setAttribute('role','status');sports.append(list,status);
let visible=!('IntersectionObserver'in window),last=0,pending=false,haveRows=false;
async function refresh(){
 if(!visible||document.hidden||pending||Date.now()-last<900000)return;pending=true;last=Date.now();
 try{const r=await fetch('/api/sports-headlines',{credentials:'same-origin',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error();const raw=await r.json(),items=validSports(raw);if(!items.length)throw Error();
  const rows=items.map(x=>card({...x,category:x.category,date:new Date(x.publishedAt).toLocaleString(),icon:sportIcon[x.category]||sportIcon.Sports},'haiti-feed-card'));
  list.replaceChildren(...rows);haveRows=true;status.textContent='Headlines provided by ESPN · Checked '+new Date(raw.fetchedAt).toLocaleString();
 }catch{if(!haveRows){let a=link('https://www.espn.com/','ESPN latest sports news','haiti-feed-card');a.textContent='Open ESPN for current sports headlines ↗';list.replaceChildren(a)}status.textContent=haveRows?'ESPN refresh unavailable · Previous dated headlines shown.':'ESPN headline feed unavailable · Open official source for updates.'}finally{pending=false}
}
if('IntersectionObserver'in window)new IntersectionObserver(([r])=>{visible=r.isIntersecting;if(visible)refresh()},{threshold:0}).observe(sports);
else refresh();
document.addEventListener('visibilitychange',refresh);
setInterval(refresh,900000);
})();
