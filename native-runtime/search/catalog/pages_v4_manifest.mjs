import {readFile,writeFile,readdir} from 'node:fs/promises';import {resolve,relative} from 'node:path';import {createHash} from 'node:crypto';
const stage=resolve(process.argv[2]),dir=resolve(stage,'public-dist'),m=JSON.parse(await readFile(resolve(stage,'live-baseline-pages-hashes.json'),'utf8'));
const {createFileHasher}=await import(process.env.HASHER_MODULE),hash=await createFileHasher();
const allowed=['/index.html','/assets/diamond-catalog-search.mjs','/assets/diamond-catalog-ui.mjs'];
for(const n of allowed){const h=hash(resolve(dir,'.'+n));if(!m[n]||m[n]===h)throw Error('Expected changed public path');m[n]=h}
async function walk(dir){let files=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=resolve(dir,e.name);if(e.isDirectory())files.push(...await walk(p));else if(e.isFile())files.push(p);else throw Error('Unexpected link')}return files}
for(const p of await walk(resolve(dir,'assets/discovery-v4'))){const n='/'+relative(dir,p);if(m[n])throw Error('Duplicate new asset');m[n]=hash(p)}
if(Object.keys(m).length>=20000)throw Error('Asset limit');
const str=JSON.stringify(m);await writeFile(resolve(stage,'pages-hash-manifest.json'),str);console.log(JSON.stringify({assets:Object.keys(m).length,sha256:createHash('sha256').update(str).digest('hex')}));
