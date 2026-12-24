(() => {
  'use strict';
  const $=(tag,className,text)=>{const el=document.createElement(tag);if(className)el.className=className;if(text!=null)el.textContent=text;return el};
  function addressQuery(value){if(typeof value!=='string')return '';const q=value.trim().replace(/\s+/g,' ').replace(/^(?:where is|find|show me|locate|map)\s+(?:the address\s+)?/i,'').replace(/\?$/,'').trim();return q.length>=8&&q.length<=100&&/^\d{1,6}[a-z]?\s+[a-z0-9][a-z0-9 .,'\-#/]*$/i.test(q)&&/\b(?:street|st|road|rd|avenue|ave|boulevard|blvd|drive|dr|lane|ln|court|ct|circle|cir|way|parkway|pkwy|highway|hwy|place|pl|terrace|ter|trail|trl|loop|route|rte)\b/i.test(q)?q:''}
  async function lookup(query,{signal,ai=false}={}){
    const q=addressQuery(query);if(!q)return null;
    try{const response=await fetch('/api/address-map',{method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{'content-type':'application/json'},body:JSON.stringify({query:q,publicAddress:true,ai}),signal});if(!response.ok)return {status:'unavailable',matches:[]};return await response.json()}catch{return signal?.aborted?null:{status:'unavailable',matches:[]}}
  }
  function validPoint(m){return m&&Number.isFinite(m.lat)&&Number.isFinite(m.lon)&&Math.abs(m.lat)<=90&&Math.abs(m.lon)<=180&&typeof(m.label||m.title)==='string'}
  function mapURL(p){const lat=Math.max(-85,Math.min(85,p.lat)),lon=p.lon,pad=.006;const url=new URL('https://www.openstreetmap.org/export/embed.html');url.searchParams.set('bbox',[Math.max(-180,lon-pad),Math.max(-85,lat-pad),Math.min(180,lon+pad),Math.min(85,lat+pad)].join(','));url.searchParams.set('layer','mapnik');url.searchParams.set('marker',lat+','+lon);return url.href}
  function externalURL(q){const url=new URL('https://www.openstreetmap.org/search');url.searchParams.set('query',q||'');return url.href}
  function sourceLink(href,label){const a=$('a','diamond-map-source',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a}
  function panel({query='',items=[],status='',answer='',compact=false,census=false}={}){
    const valid=items.filter(validPoint).slice(0,40),first=valid[0];const wrap=$('section','diamond-map-panel'+(compact?' diamond-map-compact':''));wrap.dataset.diamondMapPanel='';wrap.setAttribute('aria-label','Map search');
    const title=$('h2','diamond-map-title',compact?'Location on the map':'Maps');wrap.append(title);
    const form=$('form','diamond-map-query');form.dataset.diamondMapSearch='';const search=$('input');search.type='search';search.placeholder='Search a public place or street address';search.value=query;search.setAttribute('aria-label','Search Maps');search.autocomplete='off';const submit=$('button','diamond-map-button','Search');submit.type='submit';form.append(search,submit);wrap.append(form);
    const info=$('p','diamond-map-note',census?'US Census street-range estimate, not rooftop or proof a structure exists. Map display: OpenStreetMap.':'Public place results depend on available sources; use a public address or landmark.');wrap.append(info);
    if(answer)wrap.append($('p','diamond-map-answer',answer));
    if(first){
      const view=$('div','diamond-map-view');const frame=$('iframe','diamond-map-frame');frame.title='Map of '+(first.label||first.title);frame.loading=compact?'lazy':'eager';frame.referrerPolicy='strict-origin-when-cross-origin';frame.src=mapURL(first);view.append(frame);
      const controls=$('div','diamond-map-view-controls');const full=$('button','diamond-map-button','Full screen');full.type='button';full.dataset.diamondMapFull='';full.setAttribute('aria-expanded','false');controls.append(full);view.append(controls);wrap.append(view);
      const list=$('div','diamond-map-matches');for(const item of valid){const row=$('div','diamond-map-match'),choose=$('button','diamond-map-point',item.label||item.title);choose.type='button';choose.dataset.lat=String(item.lat);choose.dataset.lon=String(item.lon);choose.dataset.diamondMapPoint='';row.append(choose);if(item.address||item.snippet)row.append($('p','diamond-map-note',item.address||item.snippet));const u=new URL('https://www.openstreetmap.org/');u.searchParams.set('mlat',String(item.lat));u.searchParams.set('mlon',String(item.lon));u.hash='map=16/'+item.lat+'/'+item.lon;row.append(sourceLink(u.href,'Open this location at source'));list.append(row)}wrap.append(list);
    }else{const empty=$('div','diamond-map-empty',status==='unavailable'?'Map provider is temporarily unavailable.':status==='ambiguous'?'Choose a more specific location.':'No verified map match was returned.');wrap.append(empty)}
    const bottom=$('div','diamond-map-footer');const track=$('button','diamond-map-button','Use / track my current location');track.type='button';track.dataset.diamondMapTrack='';bottom.append(track,sourceLink(externalURL(query),'Open search in OpenStreetMap'),sourceLink('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors'));if(census)bottom.append(sourceLink('https://www.census.gov/programs-surveys/geography/technical-documentation/complete-technical-documentation/census-geocoder.html','US Census geocoder'));wrap.append(bottom);
    return wrap;
  }
  let tracking=null;
  // Device coordinates never enter search history, the network request, or
  // the page context. Only a coarse standard z=11 map tile is requested after
  // explicit opt-in, using normal browser caching and attribution.
  const tileZoom=11;
  function pointTile(lat,lon){lat=Math.max(-85.05112878,Math.min(85.05112878,lat));const n=2**tileZoom,rad=lat*Math.PI/180;return {x:(lon+180)/360*n,y:(1-Math.asinh(Math.tan(rad))/Math.PI)/2*n}}
  function stopLocation(reason='Location tracking stopped.'){
    const t=tracking;if(!t)return;tracking=null;if(t.watch!=null)navigator.geolocation?.clearWatch(t.watch);t.pos=null;t.dialog.remove();if(t.returnFocus?.isConnected)t.returnFocus.focus({preventScroll:true});if(t.panel?.isConnected)t.panel.querySelector('[data-diamond-map-track]')?.setAttribute('aria-label',reason+' Use or track my current location');
  }
  function startLocation(button){
    stopLocation();if(document.visibilityState!=='visible')return;
    const dialog=$('section','diamond-map-locate-dialog');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-label','Foreground device location');dialog.dataset.privateContext='';const title=$('h2','','Your current location');const note=$('p','diamond-map-note','Exact device position stays in this panel. The map requests only a coarse area tile from OpenStreetMap after you opt in; no GPS coordinates are sent or saved. Tracking stops when you leave or hide this page.');const status=$('p','diamond-map-location-status','Requesting device location permission…');status.setAttribute('role','status');const area=$('div','diamond-map-local-area');area.hidden=true;const tile=$('img','diamond-map-area-tile');tile.alt='OpenStreetMap map of your approximate region';tile.referrerPolicy='strict-origin-when-cross-origin';const marker=$('span','diamond-map-local-marker');marker.setAttribute('aria-label','Device position within current map tile');marker.hidden=true;area.append(tile,marker);const update=$('button','diamond-map-button','Update map area');update.type='button';update.hidden=true;const stop=$('button','diamond-map-button','Stop and close');stop.type='button';dialog.append(title,note,status,area,update,sourceLink('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors'),stop);document.body.append(dialog);
    const t={dialog,panel:button.closest('[data-diamond-map-panel]'),returnFocus:button,watch:null,pos:null,cell:null};tracking=t;stop.addEventListener('click',()=>stopLocation());
    function draw(force=false){if(!t.pos||tracking!==t)return;const p=t.pos,xy=pointTile(p.latitude,p.longitude),x=Math.floor(xy.x),y=Math.floor(xy.y);if(force||!t.cell){if(x<0||x>=2**tileZoom||y<0||y>=2**tileZoom)return;t.cell={x,y};tile.src='https://tile.openstreetmap.org/'+tileZoom+'/'+x+'/'+y+'.png';area.hidden=false;update.hidden=true}
      if(t.cell.x!==x||t.cell.y!==y){marker.hidden=true;update.hidden=false;status.textContent='Location active · moved outside the displayed area. Update the map when ready.';return}
      marker.style.left=((xy.x-x)*100)+'%';marker.style.top=((xy.y-y)*100)+'%';marker.hidden=false;status.textContent='Location active · reported accuracy ±'+Math.round(p.accuracy)+' m. Position marker is calculated on this device.';
    }
    update.addEventListener('click',()=>draw(true));tile.addEventListener('error',()=>{area.hidden=true;status.textContent='Location active, but map tile unavailable. No fabricated map is displayed.'});stop.focus();
    if(!navigator.geolocation){status.textContent='Device geolocation is not supported in this browser.';return}
    try{t.watch=navigator.geolocation.watchPosition(p=>{if(tracking!==t||document.visibilityState!=='visible')return;const c=p.coords;if(!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude)||!Number.isFinite(c.accuracy)||Math.abs(c.latitude)>90||Math.abs(c.longitude)>180)return;t.pos={latitude:c.latitude,longitude:c.longitude,accuracy:c.accuracy};draw()},err=>{if(tracking!==t)return;if(t.watch!=null)navigator.geolocation.clearWatch(t.watch);t.watch=null;t.pos=null;area.hidden=true;update.hidden=true;status.textContent=err?.code===1?'Location permission denied. You can search a public place instead.':'Current location is unavailable. You can search a place instead.'},{enableHighAccuracy:false,maximumAge:15000,timeout:12000})}catch{status.textContent='Unable to request current location.'}
  }
  document.addEventListener('submit',event=>{const form=event.target.closest?.('[data-diamond-map-search]');if(!form)return;event.preventDefault();const q=form.querySelector('input').value.trim();if(q){stopLocation();document.dispatchEvent(new CustomEvent('diamondsite:map-search',{detail:{query:q}}))}});
  document.addEventListener('click',event=>{const button=event.target.closest?.('button');if(!button)return;const wrap=button.closest('[data-diamond-map-panel]');
    if(button.hasAttribute('data-diamond-map-full')&&wrap){const full=wrap.classList.toggle('diamond-map-fullscreen');button.textContent=full?'Exit full screen':'Full screen';button.setAttribute('aria-expanded',String(full));return}
    if(button.hasAttribute('data-diamond-map-point')&&wrap){const lat=Number(button.dataset.lat),lon=Number(button.dataset.lon);if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;const frame=wrap.querySelector('iframe');if(frame){frame.src=mapURL({lat,lon});frame.title='Map of '+button.textContent}return}
    if(button.hasAttribute('data-diamond-map-track')&&wrap)startLocation(button);
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(tracking){stopLocation();return}const full=document.querySelector('.diamond-map-fullscreen');if(full){full.querySelector('[data-diamond-map-full]')?.click()}}});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')stopLocation()});addEventListener('pagehide',()=>stopLocation());
  new MutationObserver(()=>{if(tracking&&(!tracking.panel?.isConnected||!document.body.classList.contains('browser-search-mode')))stopLocation()}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
  window.DiamondMapExperience=Object.freeze({addressQuery,lookup,panel,stopLocation});
})();
