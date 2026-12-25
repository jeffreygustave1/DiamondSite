import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base=(process.env.DIAMONDSITE_URL||'https://diamondsite.pages.dev').replace(/\/$/,'');
const browser=await chromium.launch({headless:true});
const sourceBounds=new Map();
async function alpha(page,src){
 if(sourceBounds.has(src))return sourceBounds.get(src);
 const url=src.startsWith('blob:')?base+'/assets/diamondsite-tab.gif?v=full-fit-20261222b':src;
 const res=await page.request.get(url,{timeout:15000});assert(res.ok(),'Logo source unavailable '+url);
 const bytes=(await res.body()).toString('base64');
 const measured=await page.evaluate(async bytes=>{
 const raw=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0));let frames=[];
 if(typeof ImageDecoder==='function'){
 try{const d=new ImageDecoder({data:raw,type:'image/gif'});await d.tracks.ready;const count=d.tracks.selectedTrack.frameCount;
 for(const index of [...new Set([0,Math.floor(count/2),count-1])]){const decoded=await d.decode({frameIndex:index});const f=decoded.image;frames.push({image:f,w:f.displayWidth,h:f.displayHeight,close:()=>f.close()})}d.close()}catch{}
 }
 if(!frames.length){const img=new Image(),u=URL.createObjectURL(new Blob([raw],{type:'image/gif'}));img.src=u;await img.decode();frames=[{image:img,w:img.naturalWidth,h:img.naturalHeight,close:()=>URL.revokeObjectURL(u)}]}
 let result=null;
 for(const f of frames){const c=document.createElement('canvas');c.width=f.w;c.height=f.h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(f.image,0,0);const data=ctx.getImageData(0,0,c.width,c.height).data;
 let x0=c.width,y0=c.height,x1=-1,y1=-1;
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(data[(y*c.width+x)*4+3]>32){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
 if(x1>=x0){const bounds={w:c.width,h:c.height,x0,y0,x1:x1+1,y1:y1+1};if(!result)result=bounds;else{result.x0=Math.min(result.x0,x0);result.y0=Math.min(result.y0,y0);result.x1=Math.max(result.x1,x1+1);result.y1=Math.max(result.y1,y1+1)}}f.close()}
 return result;
 },bytes);
 assert(measured,'GIF has no visible alpha '+src);sourceBounds.set(src,measured);return measured;
}
const report=[];
async function inspect(page,selector,label){
 const nodes=await page.locator(selector).all();
 for(let i=0;i<nodes.length;i++){
 const node=nodes[i];if(!await node.isVisible())continue;await node.evaluate(async img=>{if(!img.complete||!img.naturalWidth)await img.decode()});
 const m=await node.evaluate(img=>{const a=img.getBoundingClientRect(),p=img.parentElement.getBoundingClientRect(),s=getComputedStyle(img);return {src:img.currentSrc||img.src,fit:s.objectFit,image:{x:a.x,y:a.y,w:a.width,h:a.height},parent:{x:p.x,y:p.y,w:p.width,h:p.height}}});
 const a=await alpha(page,m.src);const scale=Math.min(m.image.w/a.w,m.image.h/a.h),x=m.image.x+(m.image.w-a.w*scale)/2+a.x0*scale,y=m.image.y+(m.image.h-a.h*scale)/2+a.y0*scale,w=(a.x1-a.x0)*scale,h=(a.y1-a.y0)*scale;
 const fit=Math.max(w,h)/Math.min(m.parent.w,m.parent.h),contained=x>=m.parent.x-2&&y>=m.parent.y-2&&x+w<=m.parent.x+m.parent.w+2&&y+h<=m.parent.y+m.parent.h+2;
 report.push({label:label+(nodes.length>1?' '+i:''),source:m.src,alpha:[a.x0,a.y0,a.x1,a.y1,a.w,a.h],visible:[+w.toFixed(1),+h.toFixed(1)],container:[+m.parent.w.toFixed(1),+m.parent.h.toFixed(1)],fill:+fit.toFixed(2),contained});
 }
}
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage();
 await page.route('**/*',route=>route.request().resourceType()==='media'||/tiktok\.com/.test(route.request().url())?route.abort():route.continue());
 await page.goto(base,{waitUntil:'domcontentloaded'});
 for(const width of [1440,390]){
 await page.setViewportSize({width,height:900});await inspect(page,'.browser-brand img',width+' browser tab diamond');await inspect(page,'#aiLaunch img',width+' Diamond launcher');await inspect(page,'img.gem',width+' homepage legacy diamond');
 const main=await page.locator('body>main').evaluate(el=>({overflow:getComputedStyle(el).overflowY,scrollbar:getComputedStyle(el).scrollbarWidth,content:el.scrollHeight,client:el.clientHeight}));assert.notEqual(main.overflow,'hidden');assert.equal(main.scrollbar,'none');assert(main.content>main.client);await page.locator('body>main').evaluate(el=>el.scrollTop=100);assert((await page.locator('body>main').evaluate(el=>el.scrollTop))>0);await page.locator('body>main').evaluate(el=>el.scrollTop=0);
 await page.locator('#aiLaunch').click();await inspect(page,'#aiPanel #siteDiamondAccountHeader .diamond-account-header-button img',width+' assistant header diamond');await page.locator('#siteDiamondOptions .diamond-composer-launcher img').waitFor({state:'visible'});await inspect(page,'#siteDiamondOptions .diamond-composer-launcher img',width+' canonical composer diamond');await page.locator('#aiClose').click();
 await page.locator('#memberAvatar').click();await page.locator('#profilePopover [data-browser-action="apps"]').click();await inspect(page,'#appsPopover .app-logo',width+' website apps');await page.keyboard.press('Escape');
 }
 await page.goto(base+'/private',{waitUntil:'domcontentloaded'});await page.locator('#privateBrandGem').waitFor({state:'visible'});await inspect(page,'#privateBrandGem','390 private tab diamond');
 assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollbarWidth),'none');
 console.log(JSON.stringify(report,null,2));
 await page.goto(base+'/jeffrey-gustave',{waitUntil:'load'});await page.waitForFunction(()=>getComputedStyle(document.documentElement).scrollbarWidth==='none',{},{timeout:15000});assert(report.length>=19);
 for(const r of report){assert(r.contained,r.label+' animated visible alpha exceeds its container');assert(r.fill>=.40,r.label+' animated visible alpha is too small')}
}finally{await browser.close()}
