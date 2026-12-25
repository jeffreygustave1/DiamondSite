import {searchStatic,sameOriginStaticLoader} from './diamond-catalog-search.mjs';
const BASE='/assets/discovery-v2/';
const knownSources={
 'GeoNames':{name:'GeoNames · CC BY 4.0',url:'https://www.geonames.org/export/'},
 'Project Gutenberg':{name:'Project Gutenberg · public-domain catalog metadata',url:'https://www.gutenberg.org/cache/epub/feeds/'},
 'Roblox Creator Hub':{name:'Roblox Creator Hub · official public sitemap',url:'https://create.roblox.com/docs'},
 'NASA':{name:'NASA · official public sitemap',url:'https://www.nasa.gov/'}
};
const element=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e};
async function readManifest(){
 const response=await fetch(BASE+'manifest.json',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(4000)});
 if(!response.ok||!response.body)throw Error('Catalog unavailable');
 const reader=response.body.getReader();let n=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>128*1024)throw Error('Manifest oversized');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 return JSON.parse(await new Blob(chunks).text());
}
function validLink(item){
 try{const url=new URL(item.url),source=item.source;
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!knownSources[source])return false;
 return source==='GeoNames'?url.hostname==='www.geonames.org'&&/^\/[1-9]\d*$/.test(url.pathname):
 source==='Project Gutenberg'?url.hostname==='www.gutenberg.org'&&/^\/ebooks\/[1-9]\d*$/.test(url.pathname):
 source==='NASA'?url.hostname==='www.nasa.gov':
 url.hostname==='create.roblox.com'&&/^\/docs(?:\/|$)/.test(url.pathname)
 }catch{return false}
}
export function mountCatalog({parent,query,category,isCurrent}){
 if(!parent||typeof query!=='string'||query.length>160||!['all','web'].includes(category)||!isCurrent()||document.body.classList.contains('browser-private-mode')||/(?:^|\s)(?:-?site|inurl|intitle|filetype):|["]/i.test(query))return;
 parent.querySelector('[data-catalog-discovery]')?.remove();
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
 for(const source of Object.values(knownSources)){const li=element('li');const a=element('a',source.name);a.href=source.url;a.rel='noopener noreferrer';a.target='_blank';li.append(a);sources.append(li)}
 license.append(sources);panel.append(title,desc,status,list,controls,license);parent.append(panel);
 let manifest=null,busy=false,page=1;
 const active=()=>panel.isConnected&&isCurrent();
 async function render(requested){
  if(!active()||busy)return;
  if(typeof DecompressionStream!=='function'||!globalThis.crypto?.subtle||typeof AbortSignal.timeout!=='function'||typeof Object.hasOwn!=='function'){
   status.textContent='This browser cannot open compressed catalog files. The live web results remain available.';return
  }
  busy=true;btn.disabled=previous.disabled=next.disabled=true;status.textContent='Searching public catalog…';
  try{
   manifest??=await readManifest();
   if(!active())return;
   const result=await searchStatic(manifest,query,{load:sameOriginStaticLoader(BASE.startsWith('/')?new URL(BASE,location.origin):BASE),page:requested});
   if(!active())return;
   const known=new Set([...parent.querySelectorAll('[data-search-result]')].map(x=>String(x.dataset.searchResult||'').replace(/\/+$/,'')));
   const rows=result.results.filter(row=>validLink(row)&&!known.has(row.url.replace(/\/+$/,'')));
   page=requested;list.replaceChildren();
   const count=new Intl.NumberFormat().format(result.indexedCatalogRecords);
   status.textContent=result.exact?new Intl.NumberFormat().format(result.matches)+' matching catalog records · '+count+' indexed records across the catalog. Not a live-web result count.':'Catalog count incomplete because the transfer or source limit was reached · '+count+' records indexed. Live web results remain separate.';
   if(!rows.length)list.append(element('p',result.exact&&result.matches===0?'No matching catalog links.':'No additional unique links on this catalog page.'));
   for(const row of rows){const card=element('article',undefined,'catalog-link');const a=element('a',row.title);a.href=row.url;a.dataset.searchOpenUrl=row.url;const p=element('p',row.snippet,'snippet');const badge=element('span',knownSources[row.source].name,'source');card.append(a,p,badge);list.append(card)}
   if(result.windowLimited)list.append(element('small','Showing a limited, source-balanced set of catalog links. Refine your search for additional relevant records.'));
   btn.hidden=true;previous.hidden=page<=1;next.hidden=!result.hasMore||page>=10;
  }catch(error){if(active())status.textContent='Catalog temporarily unavailable. Your live web results are unchanged.'}
  finally{busy=false;if(active())btn.disabled=previous.disabled=next.disabled=false}
 }
 btn.addEventListener('click',()=>render(1));previous.addEventListener('click',()=>render(page-1));next.addEventListener('click',()=>render(page+1));
 return panel
}
