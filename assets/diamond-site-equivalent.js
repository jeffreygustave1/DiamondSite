/* Automatic in-site equivalent for websites that refuse to open inside
   DiamondSite (X-Frame-Options / CSP frame-ancestors), the same treatment
   YouTube got. DiamondSite never proxies or strips headers and never fakes
   another site's login form. Instead, a blocked site opens here: a working
   DiamondSite-built home for that site — its name/favicon, search, category
   chips and real content cards from DiamondSite's /api/search — with the
   DIAMOND ID profile bottom-left and "Open officially" as the member's
   explicit choice. Tailored: ChatGPT-style chat powered by DIAMOND AI
   (/api/assistant), Google-style search, social feeds, streaming browse
   rows, shopping grids, mail/banking explainers. Everything else uses the
   generic generator, so any domain a member searches ends working inside
   DiamondSite. */
(function(){
'use strict';
/* host (no www) -> [label, type]. Types: chat, search, social, stream,
   shop, mail, secure, generic. */
const BLOCKED={
 'chatgpt.com':['ChatGPT','chat'],'chat.openai.com':['ChatGPT','chat'],
 'openai.com':['OpenAI','generic'],'claude.ai':['Claude','chat'],
 'gemini.google.com':['Gemini','chat'],'copilot.microsoft.com':['Copilot','chat'],
 'google.com':['Google','search'],'bing.com':['Bing','search'],
 'duckduckgo.com':['DuckDuckGo','search'],'search.yahoo.com':['Yahoo Search','search'],
 'facebook.com':['Facebook','social'],'m.facebook.com':['Facebook','social'],
 'instagram.com':['Instagram','social'],'x.com':['X','social'],
 'twitter.com':['X','social'],'tiktok.com':['TikTok','social'],
 'linkedin.com':['LinkedIn','social'],'threads.net':['Threads','social'],
 'snapchat.com':['Snapchat','social'],'pinterest.com':['Pinterest','social'],
 'reddit.com':['Reddit','social'],'discord.com':['Discord','social'],
 'whatsapp.com':['WhatsApp','social'],'web.whatsapp.com':['WhatsApp','social'],
 'telegram.org':['Telegram','social'],'twitch.tv':['Twitch','stream'],
 'netflix.com':['Netflix','stream'],'hulu.com':['Hulu','stream'],
 'disneyplus.com':['Disney+','stream'],'max.com':['Max','stream'],
 'hbomax.com':['Max','stream'],'primevideo.com':['Prime Video','stream'],
 'amazon.com':['Amazon','shop'],'ebay.com':['eBay','shop'],
 'walmart.com':['Walmart','shop'],'target.com':['Target','shop'],
 'bestbuy.com':['Best Buy','shop'],'etsy.com':['Etsy','shop'],
 'aliexpress.com':['AliExpress','shop'],'temu.com':['Temu','shop'],
 'shein.com':['SHEIN','shop'],'homedepot.com':['Home Depot','shop'],
 'lowes.com':['Lowe’s','shop'],'costco.com':['Costco','shop'],
 'mail.google.com':['Gmail','mail'],'gmail.com':['Gmail','mail'],'googlemail.com':['Gmail','mail'],'accounts.google.com':['Gmail','mail'],'outlook.com':['Outlook','mail'],'hotmail.com':['Outlook','mail'],'live.com':['Outlook','mail'],'yahoo.com':['Yahoo Mail','mail'],'protonmail.com':['Proton Mail','mail'],'outlook.live.com':['Outlook','mail'],
 'outlook.office.com':['Outlook','mail'],'mail.yahoo.com':['Yahoo Mail','mail'],
 'icloud.com':['iCloud','mail'],'proton.me':['Proton','mail'],
 'chase.com':['Chase','secure'],'bankofamerica.com':['Bank of America','secure'],
 'wellsfargo.com':['Wells Fargo','secure'],'citi.com':['Citi','secure'],
 'capitalone.com':['Capital One','secure'],'paypal.com':['PayPal','secure'],
 'venmo.com':['Venmo','secure'],'cash.app':['Cash App','secure'],
 'apple.com':['Apple','generic'],'microsoft.com':['Microsoft','generic'],
 'github.com':['GitHub','generic'],'spotify.com':['Spotify','stream'],
 'open.spotify.com':['Spotify','stream'],'music.apple.com':['Apple Music','stream'],
 'airbnb.com':['Airbnb','generic'],'booking.com':['Booking.com','generic'],
 'expedia.com':['Expedia','generic'],'uber.com':['Uber','generic'],
 'doordash.com':['DoorDash','generic'],'grubhub.com':['Grubhub','generic'],
};
const CHIPS={
 chat:['New chat','Write','Learn','Code','Ideas'],
 search:['All','News','Images','Videos','Shopping','Maps'],
 social:['For you','Trending','News','Sports','Haiti','Videos'],
 stream:['Trending now','Movies','TV shows','Kids & family','New releases'],
 shop:['Deals','Electronics','Home','Fashion','Groceries','Best sellers'],
 mail:['Inbox tips','Security','Help'],
 secure:['Help','Security','Locations','Rates'],
 generic:['Home','Latest','Popular','News','Help'],
};
const SEARCH_KIND={social:'news',stream:'web',shop:'shopping',search:'web',generic:'web',mail:'web',secure:'web',chat:'web'};
function hostOf(value){try{return new URL(value).hostname.toLowerCase().replace(/^www\./,'')}catch{return ''}}
function isBlockedUrl(value){const h=hostOf(value);return Boolean(h&&(BLOCKED[h]||BLOCKED['www.'+h]||h.startsWith('mail.')))}
function prettyLabel(host){
 const core=host.split('.')[0]||host;
 return core.replace(/[-_]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
}
function profileForUrl(value){
 let url;try{url=new URL(value)}catch{return null}
 const host=url.hostname.toLowerCase().replace(/^www\./,'');
 const known=BLOCKED[host]||(host.startsWith('mail.')?[prettyLabel(host.slice(5))+' Mail','mail']:null);
 const label=known?known[0]:prettyLabel(host);
 const type=known?known[1]:'generic';
 return{host,label,type,origin:url.origin,url:url.href,
  favicon:url.origin+'/favicon.ico',
  chips:CHIPS[type]||CHIPS.generic,
  searchKind:SEARCH_KIND[type]||'web',
  official:url.href};
}
function normalizeCards(raw){
 const out=[],seen=new Set();
 for(const item of raw||[]){
  const url=String(item?.url||'');
  if(!/^https?:\/\//i.test(url)||seen.has(url))continue;seen.add(url);
  out.push({
   title:String(item.title||url).slice(0,180),
   snippet:String(item.snippet||item.description||'').slice(0,320),
   url,source:String(item.source||hostOf(url)).slice(0,60),
   thumbnail:/^https?:\/\//i.test(item.thumbnail||item.image||'')?(item.thumbnail||item.image):'',
   price:String(item.price||item.product?.price||'').slice(0,40),
  });
 }
 return out.slice(0,30);
}
/* Canonical URL for each equivalent view, so the omnibox keeps the real
   domain and tab Back/Forward behave like a real browser. */
function urlForState(profile,state){
 if(!profile)return '';
 if(!state||state.view==='home'&&!state.query&&(!state.chip||state.chip===profile.chips[0]))return profile.origin+'/';
 if(state.view==='detail'&&state.card?.url)return state.card.url;
 const q=state.query||state.chip||'';
 if(profile.type==='search')return profile.origin+'/search?q='+encodeURIComponent(q);
 return profile.origin+'/?q='+encodeURIComponent(q);
}
function accountLabel(account){
 if(!account)return '';
 const raw=account.displayName||account.name||account.username||account.diamondId||account.email||account.id||'';
 return String(raw).replace(/@diamond\.com$/i,'').slice(0,40);
}
const api={BLOCKED,CHIPS,hostOf,isBlockedUrl,profileForUrl,normalizeCards,urlForState,accountLabel};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
if(typeof window==='undefined')return;

const CSS=`
.dse{position:absolute;inset:0;overflow:auto;overscroll-behavior:contain;background:#101418;color:#eef2f6;font-family:Arial,Helvetica,sans-serif;z-index:5;text-align:left}
.dse[hidden]{display:none!important}
.dse-top{position:sticky;top:0;z-index:6;display:flex;align-items:center;gap:14px;padding:10px 16px;background:rgba(16,20,24,.96);border-bottom:1px solid #ffffff1f}
.dse-logo{display:flex;align-items:center;gap:10px;background:none;border:0;color:#fff;cursor:pointer;font:inherit;text-align:left;padding:0}
.dse-logo img{width:30px;height:30px;border-radius:8px;object-fit:contain;background:#fff}
.dse-logo b{font-size:19px;letter-spacing:-.3px}
.dse-logo small{display:block;font-size:10px;color:#9fb0c0;font-weight:400}
.dse-search{flex:1;display:flex;max-width:620px;margin:0 auto}
.dse-search input{flex:1;min-width:0;background:#1b222b;border:1px solid #ffffff2b;color:#fff;border-radius:20px 0 0 20px;padding:10px 16px;font-size:15px;outline:none}
.dse-search button{background:#26303c;border:1px solid #ffffff2b;border-left:0;color:#fff;border-radius:0 20px 20px 0;padding:0 20px;cursor:pointer;font-size:16px}
.dse-official{flex:none;color:#9ecbff;font-size:13px;text-decoration:none;border:1px solid #ffffff2b;border-radius:16px;padding:8px 14px;white-space:nowrap}
.dse-body{display:flex;align-items:flex-start}
.dse-side{position:sticky;top:57px;width:196px;flex:none;padding:10px 12px;display:flex;flex-direction:column;gap:2px;min-height:calc(100dvh - 190px)}
.dse-side button{display:flex;gap:14px;align-items:center;background:none;border:0;color:#eef2f6;font-size:14px;padding:9px 12px;border-radius:10px;cursor:pointer;text-align:left}
.dse-side button:hover,.dse-side button[aria-current="true"]{background:#ffffff1a}
.dse-main{flex:1;min-width:0;padding:6px 22px 48px}
.dse-note{color:#9fb0c0;font-size:13px;line-height:1.55;max-width:760px}
.dse-chips{display:flex;gap:10px;overflow-x:auto;padding:10px 0 16px;scrollbar-width:none}
.dse-chips button{flex:none;background:#26303c;color:#fff;border:0;border-radius:8px;padding:7px 13px;font-size:14px;font-weight:500;cursor:pointer}
.dse-chips button[aria-pressed="true"]{background:#fff;color:#101418}
.dse-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:26px 16px}
.dse-card{cursor:pointer;background:none;border:0;color:inherit;text-align:left;padding:0;font:inherit}
.dse-thumb{border-radius:12px;overflow:hidden;aspect-ratio:16/9;background:linear-gradient(140deg,#26303c,#171d24);display:grid;place-items:center}
.dse-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.dse-thumb span{font-size:34px;font-weight:700;color:#ffffff55}
.dse-card h3{font-size:15px;line-height:1.35;margin:10px 0 4px;font-weight:600;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dse-card p{margin:0;color:#9fb0c0;font-size:13px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.dse-card small{display:block;margin-top:5px;color:#7e93a8;font-size:12px}
.dse-price{color:#7ee2a8!important;font-weight:700;font-size:15px!important}
.dse-status{color:#9fb0c0;font-size:14px;padding:22px 0}
.dse-hero{text-align:center;padding:9vh 16px 26px}
.dse-hero h1{font-size:clamp(44px,8vw,76px);margin:0 0 22px;font-weight:600;letter-spacing:-2px}
.dse-hero .dse-search{max-width:640px}
.dse-hero .dse-search input{border-radius:24px;padding:14px 20px}
.dse-hero .dse-search button{display:none}
.dse-detail{max-width:860px;margin:0 auto}
.dse-detail img{width:100%;max-height:420px;object-fit:cover;border-radius:14px}
.dse-detail h2{font-size:26px;line-height:1.3}
.dse-detail p{color:#c7d3df;line-height:1.65;font-size:16px}
.dse-actions{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}
.dse-actions button,.dse-actions a{background:#26303c;color:#fff;border:0;border-radius:18px;padding:10px 18px;font-size:14px;cursor:pointer;text-decoration:none}
.dse-actions .primary{background:#3ea6ff;color:#0b1220;font-weight:600}
.dse-profile{margin-top:auto;display:flex;align-items:center;gap:12px;width:100%;background:none;border:0;border-top:1px solid #ffffff1f;color:#eef2f6;padding:14px 12px 6px;cursor:pointer;text-align:left;font:inherit}
.dse-profile:hover{background:#ffffff1a;border-radius:10px}
.dse-avatar{width:38px;height:38px;border-radius:50%;background:#7b1fa2;color:#fff;display:grid;place-items:center;font-weight:600;flex:none;overflow:hidden}
.dse-profile-text{display:flex;flex-direction:column;min-width:0}
.dse-profile-text b{font-size:14px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dse-profile-text small{color:#9fb0c0;font-size:12px}
.dse-chat{display:flex;flex-direction:column;max-width:820px;margin:0 auto;min-height:calc(100dvh - 250px)}
.dse-chat-log{flex:1;padding:12px 0 20px;display:flex;flex-direction:column;gap:16px}
.dse-msg{max-width:86%;padding:12px 16px;border-radius:18px;line-height:1.6;font-size:15px;white-space:pre-wrap;word-break:break-word}
.dse-msg.user{align-self:flex-end;background:#2f6fed;color:#fff;border-bottom-right-radius:6px}
.dse-msg.ai{align-self:flex-start;background:#1b222b;border-bottom-left-radius:6px}
.dse-msg small{display:block;margin-top:8px;color:#8fa5ba;font-size:11px}
.dse-composer{display:flex;gap:10px;position:sticky;bottom:0;background:#101418;padding:12px 0}
.dse-composer textarea{flex:1;resize:none;background:#1b222b;border:1px solid #ffffff2b;color:#fff;border-radius:22px;padding:13px 18px;font:inherit;font-size:15px;outline:none;max-height:140px}
.dse-composer button{background:#fff;color:#101418;border:0;border-radius:50%;width:46px;height:46px;font-size:19px;cursor:pointer;flex:none}
.dse-composer button:disabled{opacity:.45;cursor:wait}
.dse-suggest{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;padding:8px 0}
.dse-suggest button{background:#1b222b;color:#eef2f6;border:1px solid #ffffff1f;border-radius:16px;padding:10px 16px;cursor:pointer;font-size:14px}
@media(max-width:820px){.dse-side{display:none}.dse-main{padding:6px 14px 84px}.dse-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,190px),1fr))}.dse-official{display:none}.dse-top{flex-wrap:wrap;padding:8px 10px;gap:8px}.dse-search{flex:1 1 100%;order:3;max-width:none}.dse-chat .dse-hero h1{font-size:34px}}
.dse[data-type="chat"] .dse-search{display:none}
.dse{overflow-x:hidden;box-sizing:border-box}.dse *{box-sizing:border-box;max-width:100%}
.dse-mobile-profile{display:none}
@media(max-width:820px){.dse-mobile-profile{display:flex;position:sticky;bottom:10px;left:10px;z-index:7;align-items:center;gap:10px;width:max-content;max-width:calc(100% - 20px);margin:0 0 10px 10px;background:rgba(27,34,43,.97);border:1px solid #ffffff2b;border-radius:999px;color:#eef2f6;padding:6px 16px 6px 6px;cursor:pointer;font:inherit;text-align:left}}
.dse-stream-hero{background:linear-gradient(120deg,#141414,#3d0a0e 60%,#141414);border-radius:16px;padding:26px 22px;margin:8px 0 4px}
.dse-stream-hero h1{margin:0 0 6px;font-size:clamp(30px,6vw,52px);letter-spacing:-1px}
.dse-stream-hero p{color:#d8d8d8;margin:0;max-width:640px;line-height:1.55}
.dse[data-type="stream"] .dse-thumb{aspect-ratio:2/3}
.dse[data-type="stream"] .dse-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr))}
.dse-mailbox{border:1px solid #ffffff2b;border-radius:16px;padding:20px;margin:10px 0;background:#161d26}
.dse-mailbox h2{margin:0 0 8px;font-size:24px}.dse-mailbox p{color:#c7d3df;line-height:1.65}
`;
let styleInjected=false,current=null;
function loadList(key){try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[]}catch{return[]}}
function saveList(key,list){try{localStorage.setItem(key,JSON.stringify(list.slice(0,60)))}catch{}}
async function fetchCards(profile,query,signal){
 const attempts=profile.type==='stream'
  ? [profile.label+' '+(query||'movies TV shows')+' catalogue posters genres',
     'site:'+profile.host+' '+(query||'movies shows')]
  : ['site:'+profile.host+' '+query, profile.label+' '+query];
 for(const q of attempts){
  try{
   const r=await fetch('/api/search?q='+encodeURIComponent(q.trim())+'&kind='+encodeURIComponent(profile.searchKind),{headers:{Accept:'application/json'},signal});
   if(!r.ok)continue;
   const d=await r.json();
   let cards=normalizeCards(d.results||[]);if(profile.type==='stream')cards=cards.filter(c=>!/youtube\.|youtu\.be|vimeo\./i.test(c.url));
   if(cards.length)return cards;
  }catch(e){if(signal?.aborted)throw e}
 }
 return [];
}
function mount(container,opts={}){
 if(!styleInjected){const st=document.createElement('style');st.textContent=CSS;document.head.append(st);styleInjected=true}
 unmount();
 const profile=profileForUrl(opts.url||'');
 if(!profile)return null;
 const root=document.createElement('div');root.className='dse';root.dataset.type=profile.type;
 root.setAttribute('aria-label',profile.label+' inside DiamondSite');
 container.append(root);
 const restore=opts.restore||null;
 const state={root,profile,view:restore?.view||'home',chip:restore?.chip||profile.chips[0],
  query:restore?.query||'',card:restore?.card||null,cards:restore?.cards||[],
  controller:null,destroyed:false,suppressNav:true,authHandler:null,
  chatId:restore?.chatId||'',messages:restore?.messages||[]};
 const snapshot=()=>({view:state.view,chip:state.chip,query:state.query,card:state.card,
  cards:state.cards.slice(0,24),chatId:state.chatId,messages:state.messages.slice(-20),scrollTop:root.scrollTop});
 const navigate=(title,previousState)=>{
  if(state.suppressNav||!opts.onNavigate)return;
  const s=snapshot();
  opts.onNavigate({url:urlForState(profile,s),title:title||profile.label,state:s,previousState});
 };
 current=state;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
 const account=()=>window.DiamondSiteScopedAccount?.account?.()||null;
 /* Header */
 const top=el('div','dse-top');
 const logo=el('button','dse-logo');logo.type='button';
 logo.setAttribute('aria-label',profile.label+' home inside DiamondSite');
 const fav=el('img');fav.alt='';fav.referrerPolicy='no-referrer';fav.src=profile.favicon;
 fav.addEventListener('error',()=>fav.remove());
 const logoText=el('span');const logoName=el('b',null,profile.label);
 logoText.append(logoName,el('small',null,'inside DiamondSite'));
 logo.append(fav,logoText);
 logo.addEventListener('click',()=>showHome(profile.chips[0],''));
 const form=el('form','dse-search');form.setAttribute('role','search');
 const input=el('input');input.type='search';
 input.placeholder=profile.type==='chat'?'Message DIAMOND AI':('Search '+profile.label);
 input.setAttribute('aria-label','Search '+profile.label+' inside DiamondSite');
 input.value=state.query;
 const go=el('button',null,'⌕');go.type='submit';go.setAttribute('aria-label','Search');
 form.append(input,go);
 form.addEventListener('submit',e=>{e.preventDefault();const q=input.value.trim();
  if(profile.type==='chat'){if(q){input.value='';sendChat(q)}}
  else if(q)showHome(state.chip,q);});
 const official=el('a','dse-official','Open '+profile.label+' officially ↗');
 official.href=profile.official;official.target='_blank';official.rel='noopener noreferrer';
 top.append(logo,form,official);
 /* Sidebar + DIAMOND ID profile bottom-left */
 const body=el('div','dse-body');
 const side=el('nav','dse-side');side.setAttribute('aria-label',profile.label+' sections');
 const sideButtons=new Map();
 const icons={chat:'✎',search:'⌕',social:'⌂',stream:'▶',shop:'🛒',mail:'✉',secure:'🔒',generic:'⌂'};
 for(const chip of profile.chips){
  const b=el('button',null,(icons[profile.type]||'⌂')+'  '+chip);b.type='button';
  b.addEventListener('click',()=>{
   if(profile.type==='chat'&&chip==='New chat'){newChat();return}
   showHome(chip,'');
  });
  sideButtons.set(chip,b);side.append(b);
 }
 const profileBtn=el('button','dse-profile');profileBtn.type='button';
 const paintProfile=()=>{
  const name=accountLabel(account());
  profileBtn.replaceChildren();
  const avatar=el('span','dse-avatar',name?name.charAt(0).toUpperCase():'◉');
  const text=el('span','dse-profile-text');
  text.append(el('b',null,name||'Sign in with DIAMOND ID'),
   el('small',null,name?'DIAMOND ID · saved on DiamondSite':'One DIAMOND ID across DiamondSite'));
  profileBtn.append(avatar,text);
  profileBtn.setAttribute('aria-label',name?('DIAMOND ID profile: '+name):'Sign in with DIAMOND ID');
 };
 paintProfile();
 profileBtn.addEventListener('click',()=>opts.onSignIn?.());
 state.authHandler=()=>paintProfile();
 document.addEventListener('diamond:authenticated',state.authHandler);
 document.addEventListener('diamond:signedout',state.authHandler);
 side.append(profileBtn);
 const main=el('main','dse-main');
 body.append(side,main);
 const mobileProfile=el('button','dse-mobile-profile');mobileProfile.type='button';
 const paintMobileProfile=()=>{const name=accountLabel(account());mobileProfile.replaceChildren(el('span','dse-avatar',name?name.charAt(0).toUpperCase():'◉'),el('span',null,name||'Sign in with DIAMOND ID'));mobileProfile.setAttribute('aria-label',name?('DIAMOND ID profile: '+name):'Sign in with DIAMOND ID')};
 paintMobileProfile();
 mobileProfile.addEventListener('click',()=>opts.onSignIn?.());
 const prevAuth=state.authHandler;state.authHandler=()=>{prevAuth?.();paintMobileProfile()};
 document.removeEventListener('diamond:authenticated',prevAuth);document.removeEventListener('diamond:signedout',prevAuth);
 document.addEventListener('diamond:authenticated',state.authHandler);document.addEventListener('diamond:signedout',state.authHandler);
 root.append(top,body,mobileProfile);

 function paintChips(){
  const chips=el('div','dse-chips');
  for(const chip of profile.chips){
   const b=el('button',null,chip);b.type='button';
   b.setAttribute('aria-pressed',String(chip===state.chip&&!state.query));
   b.addEventListener('click',()=>{
    if(profile.type==='chat'&&chip==='New chat'){newChat();return}
    showHome(chip,'');
   });
   chips.append(b);
  }
  sideButtons.forEach((b,chip)=>b.setAttribute('aria-current',String(chip===state.chip&&!state.query)));
  return chips;
 }
 function cardEl(card){
  const b=el('button','dse-card');b.type='button';
  const thumb=el('div','dse-thumb');
  if(card.thumbnail){const img=el('img');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.src=card.thumbnail;
   img.addEventListener('error',()=>{img.remove();thumb.append(el('span',null,profile.label.charAt(0)))});thumb.append(img)}
  else thumb.append(el('span',null,profile.label.charAt(0)));
  b.append(thumb,el('h3',null,card.title));
  if(card.price)b.append(el('p','dse-price',card.price));
  if(card.snippet)b.append(el('p',null,card.snippet));
  b.append(el('small',null,card.source));
  b.addEventListener('click',()=>showDetail(card));
  return b;
 }
 async function loadCards(queryText){
  state.controller?.abort();
  const controller=new AbortController();state.controller=controller;
  const status=main.querySelector('.dse-status');
  try{
   const cards=await fetchCards(profile,queryText,controller.signal);
   if(state.destroyed||controller.signal.aborted)return;
   state.cards=cards;
   const grid=main.querySelector('.dse-grid');
   if(grid){grid.replaceChildren(...cards.map(cardEl))}
   if(status)status.textContent=cards.length?'':'No live results returned right now. Search again, or open '+profile.label+' officially ↗.';
   opts.onStateUpdate?.(snapshot());
  }catch{/* aborted */}
 }
 function showHome(chip,query,restoreCards){
  const previous=snapshot();
  state.view='home';state.chip=chip||profile.chips[0];state.query=query||'';state.card=null;
  input.value=state.query;
  main.replaceChildren();
  if(profile.type==='chat'){renderChat();navigate(profile.label+' · DIAMOND AI',previous);return}
  if(profile.type==='search'&&!state.query){
   const hero=el('div','dse-hero');
   hero.append(el('h1',null,profile.label));
   const heroForm=el('form','dse-search');
   const heroInput=el('input');heroInput.type='search';
   heroInput.placeholder='Search '+profile.label+' inside DiamondSite';
   heroInput.setAttribute('aria-label','Search '+profile.label);
   const heroGo=el('button',null,'⌕');heroGo.type='submit';
   heroForm.append(heroInput,heroGo);
   heroForm.addEventListener('submit',e=>{e.preventDefault();const q=heroInput.value.trim();if(q)showHome(state.chip,q)});
   hero.append(heroForm,el('p','dse-note',profile.label+' doesn’t allow itself inside other websites, so DiamondSite runs this search for you here — results open inside DiamondSite.'));
   main.append(hero);
  }else{
   main.append(el('p','dse-note',profile.label+' doesn’t allow itself inside other websites, so this is '+profile.label+' inside DiamondSite: real results below, opening here. Open officially ↗ only if you want the real site.'));
  }
  if(profile.type==='stream'){
   const hero=el('div','dse-stream-hero');
   hero.append(el('h1',null,profile.label),el('p',null,'Browse the '+profile.label+' catalogue inside DiamondSite — movies, TV shows and genres below. Sign in with DIAMOND ID (bottom left) to save your list here. Watching on '+profile.label+' itself needs your '+profile.label+' account: use Open '+profile.label+' officially ↗ only if you choose the real site.'));
   main.append(hero);
  }
  if(profile.type==='mail'){
   const box=el('div','dse-mailbox');
   box.append(el('h2',null,'Diamond Mail'),el('p',null,profile.label+' never opens inside other websites, and DiamondSite will never ask for your '+profile.label+' password. Your Diamond home for mail is Diamond Mail with your DIAMOND ID — sign in bottom left. Help and security guides are below, or open '+profile.label+' officially ↗ if you choose the real site.'));
   main.append(box);
  }
  if(profile.type==='mail'||profile.type==='secure'){
   main.append(el('p','dse-note','For your security, DiamondSite never asks for your '+profile.label+' password and can’t show your private account. Sign in with DIAMOND ID (bottom left) to save '+profile.label+' here, use the help and security guides below, or open '+profile.label+' officially ↗.'));
  }
  main.append(paintChips());
  const grid=el('div','dse-grid');
  const status=el('div','dse-status','Loading '+profile.label+' inside DiamondSite…');
  main.append(grid,status);
  const seedQuery=state.query||(state.chip===profile.chips[0]?'':state.chip);
  if(restoreCards&&state.cards.length){
   grid.replaceChildren(...state.cards.map(cardEl));status.textContent='';
  }else loadCards(seedQuery);
  navigate(state.query?(state.query+' · '+profile.label):profile.label,previous);
 }
 function showDetail(card){
  const previous=snapshot();
  state.view='detail';state.card=card;
  main.replaceChildren();
  const detail=el('article','dse-detail');
  const back=el('button',null,'← Back to '+profile.label);back.type='button';
  back.className='dse-official';back.style.marginBottom='16px';
  back.addEventListener('click',()=>showHome(state.chip,state.query,true));
  detail.append(back);
  if(card.thumbnail){const img=el('img');img.alt='';img.referrerPolicy='no-referrer';img.src=card.thumbnail;
   img.addEventListener('error',()=>img.remove());detail.append(img)}
  detail.append(el('h2',null,card.title));
  if(card.price)detail.append(el('p','dse-price',card.price));
  if(card.snippet)detail.append(el('p',null,card.snippet));
  detail.append(el('p','dse-note','Source: '+card.source));
  const actions=el('div','dse-actions');
  const openInside=el('button','primary','Open inside DiamondSite');openInside.type='button';
  openInside.addEventListener('click',()=>opts.onOpenUrl?.(card.url,card.title));
  const officialLink=el('a',null,'Open officially ↗');
  officialLink.href=card.url;officialLink.target='_blank';officialLink.rel='noopener noreferrer';
  actions.append(openInside,officialLink);
  detail.append(actions);
  main.append(detail);
  root.scrollTop=0;
  navigate(card.title,previous);
 }
 /* ChatGPT-style chat powered by DIAMOND AI (/api/assistant). */
 const chatKey='diamondsite-equivalent-chats-v1:'+profile.host;
 function renderChat(){
  main.replaceChildren();
  const wrap=el('div','dse-chat');
  const log=el('div','dse-chat-log');
  const paint=()=>{
   log.replaceChildren();
   if(!state.messages.length){
    const hello=el('div','dse-hero');
    hello.append(el('h1',null,'What can I help with?'));
    hello.append(el('p','dse-note','ChatGPT doesn’t allow itself inside other websites, so you’re chatting with DIAMOND AI inside DiamondSite. Open ChatGPT officially ↗ only if you want the real site.'));
    const suggest=el('div','dse-suggest');
    for(const s of ['Write a short story','Explain photosynthesis simply','Help me plan a trip to Haiti','Write a poem about diamonds']){
     const b=el('button',null,s);b.type='button';
     b.addEventListener('click',()=>sendChat(s));suggest.append(b);
    }
    hello.append(suggest);log.append(hello);return;
   }
   for(const m of state.messages){
    const bubble=el('div','dse-msg '+(m.role==='user'?'user':'ai'),m.content);
    if(m.role!=='user')bubble.append(el('small',null,'DIAMOND AI inside DiamondSite'));
    log.append(bubble);
   }
   root.scrollTop=root.scrollHeight;
  };
  state.paintChat=paint;
  const composer=el('form','dse-composer');
  const area=el('textarea');area.rows=1;area.placeholder='Message DIAMOND AI';
  area.setAttribute('aria-label','Message DIAMOND AI');
  const send=el('button',null,'↑');send.type='submit';send.setAttribute('aria-label','Send message');
  state.chatSend=send;state.chatArea=area;
  composer.append(area,send);
  composer.addEventListener('submit',e=>{e.preventDefault();const q=area.value.trim();if(q){area.value='';sendChat(q)}});
  area.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();composer.requestSubmit()}});
  wrap.append(log,composer);
  main.append(wrap);
  paint();
 }
 function persistChat(){
  if(!state.chatId)state.chatId=Date.now().toString(36);
  const chats=loadList(chatKey).filter(c=>c.id!==state.chatId);
  chats.unshift({id:state.chatId,title:(state.messages.find(m=>m.role==='user')?.content||'New chat').slice(0,60),messages:state.messages.slice(-40)});
  saveList(chatKey,chats);
 }
 function newChat(){
  const previous=snapshot();
  state.chatId='';state.messages=[];state.view='home';state.chip='New chat';state.query='';
  renderChat();
  navigate(profile.label+' · DIAMOND AI',previous);
 }
 async function sendChat(text){
  if(state.view!=='home'||profile.type!=='chat')showHome('New chat','');
  state.messages.push({role:'user',content:text});
  state.paintChat?.();persistChat();
  if(state.chatSend)state.chatSend.disabled=true;
  const thinking={role:'assistant',content:'DIAMOND AI is thinking…'};
  state.messages.push(thinking);state.paintChat?.();
  const history=state.messages.slice(0,-2).slice(-8).map(m=>({role:m.role,content:m.content}));
  let answered='';
  for(let attempt=0;attempt<3&&!answered;attempt++){
   try{
    if(attempt)thinking.content='DIAMOND AI is busy — retrying ('+(attempt+1)+'/3)…',state.paintChat?.(),await new Promise(r=>setTimeout(r,1500*attempt));
    const r=await fetch('/api/assistant',{method:'POST',
     headers:{'Content-Type':'application/json','Accept':'application/json'},
     body:JSON.stringify({mode:'auto',message:text,history})});
    const d=await r.json().catch(()=>({}));
    if(r.ok&&d.answer)answered=String(d.answer);
    else if(r.status!==429&&r.status<500)break;
   }catch{/* retry */}
  }
  thinking.content=answered||'DIAMOND AI is at capacity right now — your message is saved in this chat. Tap send again in a moment and I will pick it right up.';
  if(state.chatSend)state.chatSend.disabled=false;
  state.paintChat?.();persistChat();
  opts.onStateUpdate?.(snapshot());
 }
 /* Initial render: restore snapshot (Back/Forward) or fresh home. */
 if(state.view==='detail'&&state.card){showDetail(state.card)}
 else showHome(state.chip,state.query,Boolean(restore?.cards?.length));
 if(restore?.scrollTop)root.scrollTop=restore.scrollTop;
 state.suppressNav=false;
 return state;
}
function unmount(){
 if(!current)return;
 current.destroyed=true;
 current.controller?.abort();
 if(current.authHandler){
  document.removeEventListener('diamond:authenticated',current.authHandler);
  document.removeEventListener('diamond:signedout',current.authHandler);
 }
 current.root?.remove();
 current=null;
}
window.DiamondSiteEquivalent={mount,unmount,profileForUrl,isBlockedUrl,normalizeCards,urlForState,BLOCKED};
})();
