import {searchStatic,sameOriginStaticLoader,createSearchSession} from './diamond-catalog-search.mjs?v=4.3';
const BASE='/assets/discovery-v4/',PREVIOUS='/assets/discovery-v3/',FALLBACK='/assets/discovery-v2/';
const knownSources={
 'Wikipedia':{name:'Wikipedia · Dec 2026 nonredirect article title snapshot · CC BY-SA 4.0',url:'https://en.wikipedia.org/wiki/Wikipedia:Copyrights'},
 'GeoNames':{name:'GeoNames · CC BY 4.0',url:'https://www.geonames.org/export/'},
 'Project Gutenberg':{name:'Project Gutenberg · public-domain catalog metadata',url:'https://www.gutenberg.org/cache/epub/feeds/'},
 'Roblox Creator Hub':{name:'Roblox Creator Hub · official public sitemap',url:'https://create.roblox.com/docs'},
 'NASA':{name:'NASA · official public sitemap',url:'https://www.nasa.gov/'},
 'MDN Web Docs':{name:'MDN Web Docs · official public sitemap',url:'https://developer.mozilla.org/'},
 'PubMed / NLM':{name:'NLM PubMed · Jan 2026 citation snapshot; may be outdated, no NLM endorsement',url:'https://www.nlm.nih.gov/databases/download.html'}
};
const element=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e};
async function readManifest(base=BASE){
 const response=await fetch(base+'manifest.json',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(4000)});
 if(!response.ok||!response.body)throw Error('Catalog unavailable');
 const reader=response.body.getReader();let n=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>256*1024)throw Error('Manifest oversized');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const m=JSON.parse(await new Blob(chunks).text());
 const expected=base===BASE?4:base===PREVIOUS?3:2;if(m.version!==expected||!Array.isArray(m.shards)||m.shards.length<1||m.shards.length>(expected===4?16:12)||!Number.isSafeInteger(m.indexedCatalogRecords)||m.indexedCatalogRecords!==m.shards.reduce((n,s)=>n+s.count,0))throw Error('Invalid catalog manifest');
 return m;
}
function validLink(item){
 try{const url=new URL(item.url),source=item.source;
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!knownSources[source])return false;
 return source==='GeoNames'?url.hostname==='www.geonames.org'&&/^\/[1-9]\d*$/.test(url.pathname):
 source==='Project Gutenberg'?url.hostname==='www.gutenberg.org'&&/^\/ebooks\/[1-9]\d*$/.test(url.pathname):
 source==='Wikipedia'?url.hostname==='en.wikipedia.org'&&url.pathname.startsWith('/wiki/')&&url.pathname.length>6:
 source==='NASA'?url.hostname==='www.nasa.gov':
 source==='MDN Web Docs'?url.hostname==='developer.mozilla.org'&&url.pathname.startsWith('/en-US/docs/'):
 source==='PubMed / NLM'?url.hostname==='pubmed.ncbi.nlm.nih.gov'&&/^\/[1-9]\d*\/$/.test(url.pathname):
 url.hostname==='create.roblox.com'&&/^\/docs(?:\/|$)/.test(url.pathname)
 }catch{return false}
}
export function mountCatalog({parent,query,category,isCurrent}){
 if(!parent||typeof query!=='string'||query.length>160||!['all','web'].includes(category)||!isCurrent()||document.body.classList.contains('browser-private-mode')||/(?:^|\s)(?:-?site|inurl|intitle|filetype):|["]/i.test(query))return;
 parent.querySelector('[data-catalog-discovery]')?.remove();
 parent.querySelector('[data-catalog-overview]')?.remove();
 const overview=element('div',undefined,'diamond-catalog-overview');overview.dataset.catalogOverview='';
 const overviewText=element('span','Searching DIAMOND’s indexed catalog…');overviewText.setAttribute('aria-live','polite');
 const jump=element('button','Catalog results','go');jump.type='button';
 overview.append(overviewText,jump);parent.prepend(overview);
 const panel=element('section',undefined,'diamond-catalog-discovery');panel.dataset.catalogDiscovery='';panel.setAttribute('aria-label','Independent discovery catalog');
 const title=element('h2','DIAMOND Discovery');const desc=element('p','Explore additional public catalog and official documentation links. Live web results above remain separate.');
 const status=element('p','','catalog-status');status.setAttribute('aria-live','polite');
 const list=element('div',undefined,'catalog-links');const controls=element('div',undefined,'catalog-controls');
 const btn=element('button','Search DIAMOND catalog','go');btn.type='button';btn.dataset.catalogSearch='';
 const previous=element('button','Previous catalog page','go');previous.type='button';previous.hidden=true;
 const next=element('button','More catalog links','go');next.type='button';next.hidden=true;
 controls.append(btn,previous,next);
 const license=element('details');license.append(element('summary','Catalog sources and attribution'));
 const sources=element('ul');
 for(const [key,source] of Object.entries(knownSources)){const li=element('li');li.dataset.catalogSource=key;const a=element('a',source.name);a.href=source.url;a.rel='noopener noreferrer';a.target='_blank';li.append(a);sources.append(li)}
 license.append(sources);const wLicense=element('p','Wikipedia titles adapted from the December 2026 public page metadata snapshot, with underscores displayed as spaces. Title metadata is available under CC BY-SA 4.0; each article link credits its source. DIAMOND is not affiliated with or endorsed by Wikimedia.');const wLink=element('a',' CC BY-SA 4.0 license');wLink.href='https://creativecommons.org/licenses/by-sa/4.0/';wLink.rel='noopener noreferrer';wLink.target='_blank';wLicense.append(wLink);license.append(wLicense);panel.append(title,desc,status,list,controls,license);parent.append(panel);
 let manifest=null,busy=false,page=1;const searchSession=createSearchSession();
 const active=()=>panel.isConnected&&isCurrent();
 const updateOverview=text=>{if(active())overviewText.textContent=text};
 jump.addEventListener('click',()=>{if(active())panel.scrollIntoView({block:'start'})});
 // Stop starting additional static asset downloads when navigation changes;
 // each existing fetch already has a hard timeout and strict byte cap.
 function guardedLoader(base){const load=sameOriginStaticLoader(base);return (path,size)=>{if(!active())throw Error('Catalog view changed');return load(path,size)}}
 async function render(requested){
  if(!active()||busy)return;
  if(typeof DecompressionStream!=='function'||!globalThis.crypto?.subtle||typeof AbortSignal.timeout!=='function'||typeof Object.hasOwn!=='function'){
   status.textContent='This browser cannot open compressed catalog files. The live web results remain available.';updateOverview('Catalog unavailable in this browser.');return
  }
  busy=true;btn.disabled=previous.disabled=next.disabled=true;status.textContent='Searching public catalog…';
  try{
   if(!manifest){try{manifest=await readManifest(BASE)}catch{try{manifest=await readManifest(PREVIOUS)}catch{manifest=await readManifest(FALLBACK)}}}
   if(!active())return;
   updateOverview(new Intl.NumberFormat().format(manifest.indexedCatalogRecords)+' catalog records indexed · Finding matching links…');
   let result=await searchStatic(manifest,query,{load:guardedLoader(new URL(manifest.version>=3?'/assets/':FALLBACK,location.origin)),page:requested,session:searchSession});
   if(manifest.version===4&&!result.exact&&!result.results.length){try{manifest=await readManifest(PREVIOUS)}catch{manifest=await readManifest(FALLBACK)};result=await searchStatic(manifest,query,{load:guardedLoader(new URL(manifest.version>=3?'/assets/':FALLBACK,location.origin)),page:requested,session:searchSession})}
   if(manifest.version===3&&!result.exact&&!result.results.length){manifest=await readManifest(FALLBACK);result=await searchStatic(manifest,query,{load:guardedLoader(new URL(FALLBACK,location.origin)),page:requested,session:searchSession})}
   if(!active())return;
   const wikipediaSource=sources.querySelector('[data-catalog-source=Wikipedia]');if(wikipediaSource)wikipediaSource.hidden=manifest.version<4;wLicense.hidden=manifest.version<4;
   const known=new Set([...parent.querySelectorAll('[data-search-result]')].map(x=>String(x.dataset.searchResult||'').replace(/\/+$/,'')));
   const rows=result.results.filter(row=>validLink(row)&&!known.has(row.url.replace(/\/+$/,'')));
   page=requested;list.replaceChildren();
   const count=new Intl.NumberFormat().format(result.indexedCatalogRecords);
   const scope=manifest.version===4?'':manifest.version===3?'Previous catalog fallback (latest catalog unavailable) · ':'Original catalog fallback (expanded catalog unavailable) · ';status.textContent=scope+(result.exact?new Intl.NumberFormat().format(result.matches)+' matching catalog records · '+count+' indexed records across the catalog. Not a live-web result count.':'Catalog count incomplete because the transfer or source limit was reached · '+count+' records indexed. Live web results remain separate.');
   updateOverview(scope+(result.exact?new Intl.NumberFormat().format(result.matches)+' catalog matches · '+rows.length+' additional links on page '+page+' · '+count+' indexed records':'Catalog count incomplete · '+count+' indexed records')+' · Separate from live web');
   if(!rows.length)list.append(element('p',result.exact&&result.matches===0?'No matching catalog links.':'No additional unique links on this catalog page.'));
   for(const row of rows){const card=element('article',undefined,'catalog-link');const a=element('a',row.title);a.href=row.url;a.dataset.searchOpenUrl=row.url;const p=element('p',row.snippet,'snippet');const badge=element('span',knownSources[row.source].name,'source');card.append(a,p,badge);list.append(card)}
   const pageLimit=Number.isInteger(result.pageLimit)&&result.pageLimit>=1&&result.pageLimit<=20?result.pageLimit:10;
   const displayLimit=Number.isInteger(result.displayLimit)&&result.displayLimit>=1&&result.displayLimit<=400?result.displayLimit:pageLimit*20;
   if(result.windowLimited)list.append(element('small','Browsing is limited to '+new Intl.NumberFormat().format(displayLimit)+' catalog records across '+pageLimit+' pages. Duplicate or unavailable links are omitted. Refine your search for additional relevant records.'));
   btn.hidden=true;previous.hidden=page<=1;next.hidden=!result.hasMore||page>=pageLimit;
  }catch(error){if(active()){status.textContent='Catalog temporarily unavailable. Your live web results are unchanged.';updateOverview('Catalog temporarily unavailable · Live web results remain separate.')}}
  finally{busy=false;if(active())btn.disabled=previous.disabled=next.disabled=false}
 }
 btn.addEventListener('click',()=>render(1));previous.addEventListener('click',()=>render(page-1));next.addEventListener('click',()=>render(page+1));
 // Ordinary results are already rendered; only this bounded first page
 // starts automatically. More pages remain explicit to limit transfer.
 void render(1);
 return panel
}
