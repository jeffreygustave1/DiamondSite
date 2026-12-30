/* YouTube home inside DiamondSite.
   youtube.com's homepage refuses framing (X-Frame-Options), and DiamondSite
   does not proxy or strip headers. Instead, opening youtube.com in a
   DiamondSite tab renders this functional in-site equivalent of the YouTube
   homepage Jeffrey asked for: sidebar, YouTube search box, category chips,
   a real video grid and a Shorts shelf. Videos come from DiamondSite's own
   /api/search (kind=videos) and /api/creator-uploads, seeded with the
   reviewed creator catalog so the page is never empty. Clicking a video
   plays it here through YouTube's official embed (muted autoplay, YouTube's
   own controls for pause/sound, related videos). "Open on YouTube" stays available as the
   member's explicit choice to leave for the real site. */
(function(){
'use strict';
const CATEGORIES=[
 ['All','trending popular videos'],['Gaming','gaming gameplay videos'],
 ['Music','music videos'],['News','breaking news today'],['Sports','sports highlights'],
 ['Haiti','Haiti news culture'],['AI Drama','AI drama short film'],
 ['Comedy','funny comedy videos'],['Live','live stream now'],['Shorts','youtube shorts'],
];
const SEED=[
 {id:'EOLpmYI2A7g',title:'The Wicked Stepmom',channel:'BingeBites Drama',duration:'1:15:35'},
 {id:'vDMwHnG2foI',title:'My Island, My Rules',channel:'BingeBites Drama',duration:'1:04:14'},
 {id:'ownZes4ocYs',title:'Seven Days Off Limits',channel:'BingeBites Drama',duration:'43:22'},
 {id:'7DJzg2gMvVE',title:'Moonlit Luna Rising',channel:'BingeBites Drama',duration:'1:08:23'},
 {id:'Rvcl27ChY-Q',title:'Six Minutes',channel:'Afro Futcha',duration:'42:24'},
 {id:'gN_iAbWjsk8',title:'He Chose the Rich Girl…',channel:'Fruvella AI',duration:'15:03'},
 {id:'FAZ0fSw2x9U',title:'Everyone Mocked the Ugly Lemon Twin…',channel:'Fruvella AI'},
 {id:'jOt5QHndUpM',title:'Her Fiancé Was Secretly Dating Her Mother…',channel:'Fruvella AI'},
 {id:'m_BU4qI731c',title:'He Invited His Ex to His Wedding as a Waitress…',channel:'Fruvella AI'},
 {id:'OrHwwCUmXeU',title:'She Married a Stranger to Save Her Family…',channel:'Fruvella AI'},
];
const CHANNELS=['BingeBites Drama','Fruvella AI'];
function videoIdFromUrl(value){
 try{
  const u=new URL(value),host=u.hostname.toLowerCase();
  if(host==='youtu.be'){const id=u.pathname.slice(1);return /^[A-Za-z0-9_-]{11}$/.test(id)?id:''}
  if(host!=='youtube.com'&&!host.endsWith('.youtube.com'))return '';
  if(u.pathname==='/watch'){const id=u.searchParams.get('v')||'';return /^[A-Za-z0-9_-]{11}$/.test(id)?id:''}
  const m=u.pathname.match(/^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})\/?$/);
  return m?m[1]:'';
 }catch{return ''}
}
function isShortUrl(value){try{return new URL(value).pathname.startsWith('/shorts/')}catch{return false}}
/* Normalize /api/search video results + creator uploads into grid items.
   Only real YouTube videos are kept, so every card can play in-site. */
function normalizeItems(raw){
 const out=[],seen=new Set();
 for(const item of raw||[]){
  const id=item?.id&&/^[A-Za-z0-9_-]{11}$/.test(item.id)?item.id:videoIdFromUrl(item?.url||'');
  if(!id||seen.has(id))continue;seen.add(id);
  const snippet=String(item.snippet||'');
  const views=snippet.match(/([\d.,]+\s*[KMB]?\s+views)/i)?.[1]||'';
  const age=snippet.match(/(\d+\s+(?:minute|hour|day|week|month|year)s?\s+ago)/i)?.[1]||'';
  out.push({
   id,
   title:String(item.title||'YouTube video').slice(0,160),
   channel:String(item.creator||item.channel||(item.source&&!/youtube/i.test(item.source)?item.source:'YouTube')).slice(0,80),
   duration:typeof item.duration==='string'?item.duration:'',
   meta:[views,age].filter(Boolean).join(' · '),
   short:item.short===true||isShortUrl(item.url||''),
  });
 }
 return out;
}
function mergeItems(primary,fallback){
 const seen=new Set(),out=[];
 for(const item of [...(primary||[]),...(fallback||[])])if(item&&!seen.has(item.id)){seen.add(item.id);out.push(item)}
 return out;
}
/* Canonical youtube.com URL for each in-site view, so DiamondSite tab
   history/omnibox behave like a real browser: home, then watch?v=... */
function youtubeUrlForState(s){
 if(!s)return 'https://www.youtube.com/';
 if(s.view==='watch'&&s.video?.id)return 'https://www.youtube.com/'+(s.video.short?'shorts/':'watch?v=')+s.video.id;
 if(s.view==='saved')return s.savedLabel==='Watch later'?'https://www.youtube.com/playlist?list=WL':'https://www.youtube.com/feed/history';
 if(s.query)return 'https://www.youtube.com/results?search_query='+encodeURIComponent(s.query);
 if(s.category==='Shorts')return 'https://www.youtube.com/shorts';
 if(s.category&&s.category!=='All')return 'https://www.youtube.com/results?search_query='+encodeURIComponent(s.category);
 return 'https://www.youtube.com/';
}
function accountLabel(account){
 if(!account)return '';
 const raw=account.displayName||account.name||account.username||account.diamondId||account.email||account.id||'';
 return String(raw).replace(/@diamond\.com$/i,'').slice(0,40);
}
const api={CATEGORIES,SEED,CHANNELS,videoIdFromUrl,isShortUrl,normalizeItems,mergeItems,youtubeUrlForState,accountLabel};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
if(typeof window==='undefined')return;

const CSS=`
.dyh{position:absolute;inset:0;overflow:auto;overscroll-behavior:contain;background:#0f0f0f;color:#f1f1f1;font-family:Roboto,Arial,sans-serif;z-index:5;text-align:left}
.dyh[hidden]{display:none!important}
.dyh-top{position:sticky;top:0;z-index:6;display:flex;align-items:center;gap:16px;padding:10px 16px;background:#0f0f0f}
.dyh-logo{font-size:19px;font-weight:700;letter-spacing:-.5px;white-space:nowrap;cursor:pointer;background:none;border:0;color:#fff}
.dyh-logo b{background:#f03;color:#fff;border-radius:6px;padding:1px 7px;margin-right:5px;font-weight:700}
.dyh-logo small{display:block;font-size:10px;font-weight:400;color:#aaa;letter-spacing:0}
.dyh-search{flex:1;display:flex;max-width:640px;margin:0 auto}
.dyh-search input{flex:1;min-width:0;background:#121212;border:1px solid #303030;color:#fff;border-radius:20px 0 0 20px;padding:10px 16px;font-size:15px;outline:none}
.dyh-search input:focus{border-color:#1c62b9}
.dyh-search button{background:#222;border:1px solid #303030;border-left:0;color:#fff;border-radius:0 20px 20px 0;padding:0 20px;cursor:pointer;font-size:16px}
.dyh-body{display:flex;align-items:flex-start}
.dyh-side{position:sticky;top:57px;width:200px;flex:none;padding:8px 12px;display:flex;flex-direction:column;gap:2px;min-height:calc(100dvh - 180px)}
.dyh-side button{display:flex;gap:18px;align-items:center;background:none;border:0;color:#f1f1f1;font-size:14px;padding:9px 12px;border-radius:10px;cursor:pointer;text-align:left}
.dyh-side button:hover,.dyh-side button[aria-current="true"]{background:#272727}
.dyh-side h4{margin:14px 12px 6px;font-size:15px;border-top:1px solid #272727;padding-top:14px}
.dyh-main{flex:1;min-width:0;padding:4px 20px 40px}
.dyh-chips{display:flex;gap:10px;overflow-x:auto;padding:8px 0 16px;scrollbar-width:none}
.dyh-chips button{flex:none;background:#272727;color:#fff;border:0;border-radius:8px;padding:7px 13px;font-size:14px;font-weight:500;cursor:pointer}
.dyh-chips button[aria-pressed="true"]{background:#fff;color:#0f0f0f}
.dyh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:34px 16px}
.dyh-card{cursor:pointer;background:none;border:0;color:inherit;text-align:left;padding:0;font:inherit}
.dyh-thumb{position:relative;border-radius:12px;overflow:hidden;aspect-ratio:16/9;background:#1f1f1f}
.dyh-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.dyh-dur{position:absolute;right:6px;bottom:6px;background:#000c;color:#fff;font-size:12px;font-weight:500;border-radius:5px;padding:2px 5px}
.dyh-card h3{font-size:15px;line-height:1.35;margin:10px 0 4px;font-weight:500;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dyh-card p{margin:0;color:#aaa;font-size:13px;line-height:1.45}
.dyh-save{margin-top:6px;background:#272727;color:#fff;border:0;border-radius:14px;padding:5px 12px;font-size:12px;cursor:pointer}
.dyh-shorts{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;margin:6px 0 30px}
.dyh-shorts .dyh-thumb{aspect-ratio:9/16}
.dyh-h2{font-size:19px;margin:26px 0 14px}
.dyh-status{color:#aaa;font-size:14px;padding:18px 0}
.dyh-player{max-width:1100px;margin:0 auto}
.dyh-player .dyh-frame{position:relative;aspect-ratio:16/9;background:#000;border-radius:12px;overflow:hidden}
.dyh-player .dyh-frame.short{aspect-ratio:9/16;max-height:72vh;margin:0 auto}
.dyh-player iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.dyh-player h2{font-size:19px;margin:14px 0 6px}
.dyh-actions{display:flex;flex-wrap:wrap;gap:10px;margin:10px 0 22px}
.dyh-account{margin-left:auto;display:flex;align-items:center;gap:10px;flex:none}
.dyh-signin{background:none;border:1px solid #303030;color:#3ea6ff;border-radius:18px;padding:8px 16px;font-size:14px;font-weight:500;cursor:pointer;white-space:nowrap}
.dyh-signin:hover{background:#263850}
.dyh-avatar{width:34px;height:34px;border-radius:50%;background:#7b1fa2;color:#fff;display:grid;place-items:center;font-weight:600;overflow:hidden;flex:none}
.dyh-avatar img{width:100%;height:100%;object-fit:cover}
.dyh-account-name{font-size:14px;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dyh-signout{background:#272727;color:#fff;border:0;border-radius:18px;padding:8px 14px;font-size:13px;cursor:pointer}
.dyh-profile{margin-top:auto;display:flex;align-items:center;gap:12px;width:100%;background:none;border:0;border-top:1px solid #272727;color:#f1f1f1;padding:14px 12px 6px;cursor:pointer;text-align:left;font:inherit}
.dyh-profile:hover{background:#272727;border-radius:10px}
.dyh-profile .dyh-avatar{width:38px;height:38px}
.dyh-profile-text{display:flex;flex-direction:column;min-width:0}
.dyh-profile-text b{font-size:14px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dyh-profile-text small{color:#aaa;font-size:12px}
.dyh-signin-panel{position:absolute;top:56px;right:16px;z-index:8;width:min(360px,calc(100% - 32px));background:#212121;border:1px solid #303030;border-radius:14px;padding:18px;box-shadow:0 12px 32px #000a}
.dyh-signin-panel h3{margin:0 0 8px;font-size:17px}
.dyh-signin-panel p{margin:0 0 14px;color:#ccc;font-size:13px;line-height:1.55}
.dyh-signin-panel .dyh-panel-btn{display:block;width:100%;box-sizing:border-box;text-align:center;background:#3ea6ff;color:#0f0f0f;border:0;border-radius:18px;padding:10px 16px;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none;margin-bottom:10px}
.dyh-signin-panel .dyh-panel-btn.secondary{background:#272727;color:#fff}
.dyh-actions button,.dyh-actions a{background:#272727;color:#fff;border:0;border-radius:18px;padding:8px 16px;font-size:14px;cursor:pointer;text-decoration:none}
@media(max-width:820px){.dyh-side{display:none}.dyh-main{padding:4px 12px 32px}.dyh-grid{grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}.dyh-top{flex-wrap:wrap;gap:8px;padding:8px 10px}.dyh-search{order:3;flex-basis:100%;max-width:none}.dyh-account{margin-left:auto}.dyh-signin{padding:7px 12px}.dyh-account-name{display:none}.dyh-logo small{display:none}}
`;
let styleInjected=false,current=null;
function loadList(key){try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[]}catch{return[]}}
function saveList(key,list){try{localStorage.setItem(key,JSON.stringify(list.slice(0,60)))}catch{}}
async function fetchVideos(query,signal){
 const items=[];
 try{
  const r=await fetch('/api/search?q='+encodeURIComponent(query)+'&kind=videos',{headers:{Accept:'application/json'},signal});
  if(r.ok){const d=await r.json();items.push(...normalizeItems(d.results||[]))}
 }catch{}
 return items;
}
async function fetchCreatorUploads(signal){
 try{
  const r=await fetch('/api/creator-uploads',{credentials:'same-origin',signal});
  if(!r.ok&&r.status!==503)return [];
  const d=await r.json();
  return normalizeItems(Array.isArray(d.items)?d.items:[]);
 }catch{return[]}
}
function mount(container,opts={}){
 if(!styleInjected){const st=document.createElement('style');st.textContent=CSS;document.head.append(st);styleInjected=true}
 unmount();
 const root=document.createElement('div');root.className='dyh';root.setAttribute('aria-label','YouTube inside DiamondSite');
 container.append(root);
 const state={root,items:[],category:'All',query:opts.initialQuery||'',player:null,controller:null,destroyed:false,view:'home',video:null,savedLabel:'',heading:'',suppressNav:true,authHandler:null};
 /* Tab-history integration: every in-site navigation (video, chip,
    search, sidebar) pushes a real entry onto the DiamondSite tab's
    back/forward stack via opts.onNavigate, with a snapshot so Back
    restores this exact screen (category/query/grid/scroll) instead of
    leaving YouTube. Initial mount and Back/Forward restore suppress. */
 const snapshot=()=>({view:state.view,category:state.category,query:state.query,savedLabel:state.savedLabel,heading:state.heading,video:state.video,items:state.items.slice(0,24),scrollTop:root.scrollTop});
 const navigate=(title,previousState)=>{
  if(state.suppressNav||!opts.onNavigate)return;
  const s=snapshot();
  opts.onNavigate({url:youtubeUrlForState(s),title:title||'YouTube',state:s,previousState});
 };
 current=state;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
 /* Top bar: logo + YouTube-style search */
 const top=el('div','dyh-top');
 const logo=el('button','dyh-logo');logo.type='button';logo.setAttribute('aria-label','YouTube home inside DiamondSite');
 const play=el('b',null,'▶');logo.append(play,document.createTextNode('YouTube'));
 const sub=el('small',null,'inside DiamondSite');logo.append(sub);
 logo.addEventListener('click',()=>showHome('All',''));
 const form=el('form','dyh-search');form.setAttribute('role','search');
 const input=el('input');input.type='search';input.placeholder='Search';input.setAttribute('aria-label','Search YouTube inside DiamondSite');input.value=state.query;
 const go=el('button',null,'⌕');go.type='submit';go.setAttribute('aria-label','Search');
 form.append(input,go);
 form.addEventListener('submit',e=>{e.preventDefault();const q=input.value.trim();if(q)showResults(q)});
 let sidebarProfile=null;
 const accountBox=el('div','dyh-account');
 top.append(logo,form,accountBox);
 /* Sign in, like real YouTube's header. Google blocks account sign-in
    inside other sites, so this never fakes a Google form: DIAMOND ID
    signs the member into DiamondSite (History/Watch later/subscriptions
    save with their profile here), and real YouTube sign-in is an
    explicit external choice. */
 const currentAccount=()=>{try{return opts.getAccount?.()||window.DiamondSiteScopedAccount?.account?.()||null}catch{return null}};
 function renderAccount(){
  accountBox.replaceChildren();
  renderSidebarProfile();
  const account=currentAccount(),label=accountLabel(account);
  if(account&&label){
   const avatar=el('span','dyh-avatar');
   const photo=account.avatarUrl||account.photoUrl||account.picture||account.profilePicture||'';
   if(photo){const img=el('img');img.src=photo;img.alt='';img.referrerPolicy='no-referrer';avatar.append(img)}
   else avatar.textContent=label.charAt(0).toUpperCase();
   const out=el('button','dyh-signout','Sign out');out.type='button';
   out.addEventListener('click',async()=>{try{await window.DiamondSiteScopedAccount?.signOut()}catch{}try{window.DiamondIdentity?.signOut()}catch{}renderAccount()});
   accountBox.append(avatar,el('span','dyh-account-name',label),out);
  }else{
   const signIn=el('button','dyh-signin','◉ Sign in');signIn.type='button';
   signIn.setAttribute('aria-haspopup','dialog');
   signIn.addEventListener('click',toggleSignInPanel);
   accountBox.append(signIn);
  }
 }
 function toggleSignInPanel(){
  const existing=root.querySelector('.dyh-signin-panel');
  if(existing){existing.remove();return}
  const account=currentAccount(),label=accountLabel(account);
  const panel=el('div','dyh-signin-panel');panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Sign in');
  if(account&&label){
   panel.append(el('h3',null,label));
   panel.append(el('p',null,'Signed in with DIAMOND ID. Your Subscriptions, History and Watch later save with your DiamondSite profile on this device.'));
   const out=el('button','dyh-panel-btn secondary','Sign out');out.type='button';
   out.addEventListener('click',async()=>{panel.remove();try{await window.DiamondSiteScopedAccount?.signOut()}catch{}try{window.DiamondIdentity?.signOut()}catch{}renderAccount()});
   panel.append(out);
  }else{
   panel.append(el('h3',null,'Sign in'));
   panel.append(el('p',null,'Sign in with your DIAMOND ID to save your Subscriptions, History and Watch later in YouTube inside DiamondSite. Google does not allow YouTube account sign-in inside other websites, so your real YouTube account can only sign in on youtube.com.'));
   const diamond=el('button','dyh-panel-btn','Sign in with DIAMOND ID');diamond.type='button';
   diamond.addEventListener('click',()=>{panel.remove();if(opts.onSignIn)opts.onSignIn();else document.getElementById('diamondIdMainButton')?.click()});
   panel.append(diamond);
  }
  const external=el('a','dyh-panel-btn secondary','Sign in to YouTube on youtube.com ↗');
  external.href='https://www.youtube.com/';external.target='_blank';external.rel='noopener noreferrer';
  panel.append(external);
  root.append(panel);
 }
 /* Profile pinned bottom-left of the sidebar, like Jeffrey asked:
    click signs in with DIAMOND ID; signed in it shows avatar + name. */
 function renderSidebarProfile(){
  if(!sidebarProfile)return;
  const account=currentAccount(),label=accountLabel(account);
  sidebarProfile.replaceChildren();
  const avatar=el('span','dyh-avatar');
  const photo=account?.avatarUrl||account?.photoUrl||account?.picture||account?.profilePicture||'';
  if(photo){const img=el('img');img.src=photo;img.alt='';img.referrerPolicy='no-referrer';avatar.append(img)}
  else avatar.textContent=label?label.charAt(0).toUpperCase():'◉';
  const text=el('span','dyh-profile-text');
  text.append(el('b',null,label||'Sign in'),el('small',null,label?'DIAMOND ID':'with DIAMOND ID'));
  sidebarProfile.append(avatar,text);
  sidebarProfile.setAttribute('aria-label',label?'DIAMOND ID profile: '+label:'Sign in with DIAMOND ID');
 }
 renderAccount();
 state.authHandler=()=>renderAccount();
 for(const ev of ['diamond:authenticated','diamond:signedout','diamond:site-profile-session'])window.addEventListener(ev,state.authHandler);
 try{Promise.resolve(window.DiamondSiteScopedAccount?.refresh?.()).catch(()=>{})}catch{}
 /* Sidebar like the photo */
 const body=el('div','dyh-body'),side=el('nav','dyh-side');side.setAttribute('aria-label','YouTube');
 const navItems=[['⌂','Home',()=>showHome('All','')],['⚡','Shorts',()=>showHome('Shorts','')],
  ['▷','Subscriptions',()=>showResults(CHANNELS.join(' '))],['◷','History',()=>showSaved('History','diamondsite-yt-history-v1')],
  ['☰','Playlists',()=>showResults('AI drama playlist')],['🕐','Watch later',()=>showSaved('Watch later','diamondsite-yt-watchlater-v1')],
  ['◎','You',()=>showSaved('History','diamondsite-yt-history-v1')]];
 const navButtons=[];
 for(const [icon,label,fn] of navItems){
  const b=el('button');b.type='button';b.append(el('span',null,icon),el('span',null,label));
  b.addEventListener('click',()=>{navButtons.forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','true');fn()});
  navButtons.push(b);side.append(b);
 }
 navButtons[0].setAttribute('aria-current','true');
 side.append(el('h4',null,'Subscriptions'));
 for(const ch of CHANNELS){
  const b=el('button');b.type='button';b.append(el('span',null,'●'),el('span',null,ch));
  b.addEventListener('click',()=>showResults(ch));side.append(b);
 }
 sidebarProfile=el('button','dyh-profile');sidebarProfile.type='button';
 sidebarProfile.addEventListener('click',toggleSignInPanel);
 side.append(sidebarProfile);renderSidebarProfile();
 const main=el('div','dyh-main');
 body.append(side,main);root.append(top,body);

 function card(item,short=false){
  const c=el('article','dyh-card');c.tabIndex=0;c.setAttribute('role','button');
  c.setAttribute('aria-label','Play inside DiamondSite: '+item.title);
  const thumb=el('div','dyh-thumb');
  const img=el('img');img.loading='lazy';img.referrerPolicy='no-referrer';img.alt='';
  img.src='https://i.ytimg.com/vi/'+item.id+'/hqdefault.jpg';
  thumb.append(img);
  if(item.duration)thumb.append(el('span','dyh-dur',item.duration));
  c.append(thumb,el('h3',null,item.title),el('p',null,item.channel));
  if(item.meta)c.append(el('p',null,item.meta));
  const save=el('button','dyh-save','🕐 Watch later');save.type='button';
  save.addEventListener('click',e=>{e.stopPropagation();const list=loadList('diamondsite-yt-watchlater-v1');saveList('diamondsite-yt-watchlater-v1',mergeItems([item],list));save.textContent='✓ Saved'});
  c.append(save);
  const open=()=>playVideo(item);
  c.addEventListener('click',open);
  c.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}});
  return c;
 }
 function renderGrid(items,heading){
  main.replaceChildren();
  const chips=el('div','dyh-chips');
  for(const [name] of CATEGORIES){
   const b=el('button',null,name);b.type='button';b.setAttribute('aria-pressed',String(state.category===name&&!state.query));
   b.addEventListener('click',()=>showHome(name,''));chips.append(b);
  }
  main.append(chips);
  if(heading)main.append(el('h2','dyh-h2',heading));
  if(!items.length){main.append(el('p','dyh-status','No videos came back for this yet. Try another search or category.'));return}
  const shorts=items.filter(i=>i.short),regular=items.filter(i=>!i.short);
  const grid=el('div','dyh-grid');
  (regular.length?regular:items).slice(0,24).forEach(i=>grid.append(card(i)));
  main.append(grid);
  if(shorts.length&&regular.length){
   main.append(el('h2','dyh-h2','⚡ Shorts'));
   const shelf=el('div','dyh-shorts');shorts.slice(0,12).forEach(i=>shelf.append(card(i,true)));main.append(shelf);
  }
  root.scrollTop=state.restoreScroll||0;state.restoreScroll=0;
 }
 function loading(text){
  main.replaceChildren(el('p','dyh-status',text));
 }
 async function load(query,heading){
  state.controller?.abort();const controller=new AbortController();state.controller=controller;
  loading('Loading videos…');
  const [searched,uploads]=await Promise.all([
   fetchVideos(query,controller.signal),
   state.category==='All'&&!state.query?fetchCreatorUploads(controller.signal):Promise.resolve([]),
  ]);
  if(state.destroyed||controller.signal.aborted)return;
  let items=mergeItems(searched,uploads);
  if(state.category==='Shorts')items=mergeItems(items.filter(i=>i.short),items.map(i=>({...i,short:true})));
  if(items.length<6)items=mergeItems(items,normalizeItems(SEED));
  state.items=items;
  renderGrid(items,heading);
  if(!state.suppressNav)opts.onStateUpdate?.(snapshot());
 }
 function showHome(category,query){
  const previousState=snapshot();
  state.view='home';state.video=null;state.savedLabel='';state.heading='';
  state.category=category;state.query=query;input.value=query;stopPlayer();
  navigate(category&&category!=='All'?category+' - YouTube':'YouTube',previousState);
  const q=CATEGORIES.find(c=>c[0]===category)?.[1]||'trending popular videos';
  load(query||q,query?'':'');
 }
 function showResults(query){
  const previousState=snapshot();
  state.view='home';state.video=null;state.savedLabel='';
  state.query=query;state.category='';input.value=query;stopPlayer();
  state.heading='Results for “'+query+'”';
  navigate(query+' - YouTube',previousState);
  load(query+' youtube',state.heading);
 }
 function showSaved(label,key){
  const previousState=snapshot();
  stopPlayer();state.view='saved';state.video=null;state.savedLabel=label;state.query='';state.category='';input.value='';
  navigate(label+' - YouTube',previousState);
  const items=normalizeItems(loadList(key));
  state.items=items.length?items:normalizeItems(SEED);
  renderGrid(state.items,items.length?label:label+' — nothing here yet, so here are videos to start with');
  if(!state.suppressNav)opts.onStateUpdate?.(snapshot());
 }
 function stopPlayer(){state.player?.destroy?.();state.player=null}
 function playVideo(item){
  const previousState=snapshot();
  stopPlayer();state.view='watch';state.video=item;
  const history=loadList('diamondsite-yt-history-v1');
  saveList('diamondsite-yt-history-v1',mergeItems([item],history));
  main.replaceChildren();
  const wrap=el('div','dyh-player');
  const frameWrap=el('div','dyh-frame'+(item.short?' short':''));
  const frame=el('iframe');frame.id='diamond-youtube-home-player';frame.title=item.title;
  frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
  frame.referrerPolicy='strict-origin-when-cross-origin';
  const playerApi=window.DiamondDramaPlayer;
  frame.dataset.src=playerApi?playerApi.embedUrl(item.id,{autoplay:true,muted:true,origin:window.location.origin})
   :'https://www.youtube-nocookie.com/embed/'+item.id+'?autoplay=1&mute=1&playsinline=1&controls=1&rel=0&enablejsapi=1';
  frame.src=frame.dataset.src;
  frameWrap.append(frame);
  const actions=el('div','dyh-actions');
  const back=el('button',null,'‹ Back to YouTube home');back.type='button';
  back.addEventListener('click',()=>showHome(state.category||'All',state.query||''));
  const open=el('a',null,'Open on YouTube ↗');
  open.href='https://www.youtube.com/watch?v='+item.id;open.target='_blank';open.rel='noopener noreferrer';
  open.className='creator-source-link';
  actions.append(back,open);
  wrap.append(frameWrap,el('h2',null,item.title),el('p',null,item.channel+(item.meta?' · '+item.meta:'')),actions);
  const related=state.items.filter(i=>i.id!==item.id);
  if(related.length){
   wrap.append(el('h2','dyh-h2','Related videos'));
   const grid=el('div','dyh-grid');related.slice(0,12).forEach(i=>grid.append(card(i)));wrap.append(grid);
  }
  main.append(wrap);root.scrollTop=0;
  if(playerApi){
   /* No DiamondSite pause/mute buttons: YouTube's own controls do both,
      and the shared player tracks a member pause so it is not restarted. */
   const player=playerApi.createPlayer(frame,{shouldPlay:()=>!state.destroyed});
   state.player=player;player.start();
  }
  navigate(item.title+' - YouTube',previousState);
 }
 /* Restore a history entry (Back/Forward/tab switch) without pushing a
    new one; otherwise start at home/search as before. */
 const restore=opts.restore;
 if(restore&&typeof restore==='object'){
  state.category=restore.category||'All';state.query=restore.query||'';input.value=state.query;
  state.items=normalizeItems(restore.items||[]);state.heading=restore.heading||'';
  state.restoreScroll=restore.scrollTop||0;
  if(restore.view==='watch'&&restore.video?.id)playVideo(normalizeItems([restore.video])[0]||restore.video);
  else if(state.items.length){state.view=restore.view||'home';state.savedLabel=restore.savedLabel||'';renderGrid(state.items,state.heading)}
  else if(state.query)showResults(state.query);
  else showHome(state.category,'');
 }else if(state.query)showResults(state.query);else showHome('All','');
 state.suppressNav=false;
 return state;
}
function unmount(){
 if(!current)return;
 current.destroyed=true;current.controller?.abort();current.player?.destroy?.();
 if(current.authHandler)for(const ev of ['diamond:authenticated','diamond:signedout','diamond:site-profile-session'])window.removeEventListener(ev,current.authHandler);
 current.root.remove();current=null;
}
window.DiamondYouTubeHome={...api,mount,unmount};
})();
