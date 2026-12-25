import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {gunzipSync} from 'node:zlib';
const [stage,prior]=process.argv.slice(2),dir=resolve(stage,'public-dist');
const {createFileHasher}=await import(process.env.HASHER_MODULE),hash=await createFileHasher();
const old=JSON.parse(gunzipSync(await readFile(resolve(prior,'pages-hash-manifest.json.gz'))).toString());
async function walk(dir){let files=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=resolve(dir,e.name);if(e.isDirectory())files.push(...await walk(p));else if(e.isFile())files.push(p);else throw Error('Unexpected link')}return files}
const manifest={};for(const p of await walk(dir)){const n=relative(dir,p).replaceAll('\\','/');if(['_headers','_routes.json','_redirects'].includes(n))continue;manifest['/'+n]=hash(p)}
if(Object.keys(manifest).length>=20000||Object.keys(old).some(k=>!Object.hasOwn(manifest,k)))throw Error('Prior asset set changed or file cap exceeded');
const changed=Object.keys(old).filter(k=>old[k]!==manifest[k]),added=Object.keys(manifest).filter(k=>!old[k]);
if(changed.some(k=>!['/index.html','/assets/diamond-catalog-search.mjs','/assets/diamond-catalog-ui.mjs'].includes(k))||added.some(k=>!k.startsWith('/assets/discovery-v3/')))throw Error('Unexpected Pages asset changes');
await writeFile(resolve(stage,'pages-hash-manifest.json'),JSON.stringify(manifest),{mode:0o600});
console.log(JSON.stringify({uploadPaths:Object.keys(manifest).length,priorPaths:Object.keys(old).length,changed,added:added.length},null,2))
