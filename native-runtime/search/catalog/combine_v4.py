"""Preserve exact v2/v3 assets and validate a v4 combined manifest."""
import argparse,hashlib,json,pathlib,sqlite3,time
from merge import VerifiedCatalog
def read_manifest(path,version):
    m=json.loads((path/'manifest.json').read_text());assert m['version']==version and m['blockSize']==1024 and m['bucketCount']==512
    assert m['indexedCatalogRecords']==sum(x['count'] for x in m['shards']);return m
def check(shard,root):
    for kind,sizes in [('t',shard['termSizes']),('d',shard['docSizes'])]:
        for key,size in sizes.items():
            p=root/shard['shard']/(kind+key+'.json.gz')
            assert p.is_file() and not p.is_symlink() and p.stat().st_size==size and 0<size<=25*1024**2
def combine(base,new,dbs,counts_path=None):
    prior=read_manifest(base/'discovery-v3',3)
    additional=read_manifest(new,2)
    existing=prior['shards'];added=[{**x,'assetRoot':'discovery-v4'} for x in additional['shards']]
    shards=existing+added
    assert len(shards)<=16 and len({(s['assetRoot'],s['shard']) for s in shards})==len(shards)
    for s in existing:
        assert s['assetRoot'] in ('discovery-v2','discovery-v3')
        check(s,base/s['assetRoot'])
    for s in added:check(s,new)
    started=time.monotonic();exact=VerifiedCatalog(dbs);duplicate_seconds=round(time.monotonic()-started,2)
    assert {s['revision'] for s in shards}=={rev for _,rev,_ in exact.shards}
    assert exact.total==sum(s['count'] for s in shards) and exact.total>=10_000_000
    m={'version':4,'indexedCatalogRecords':exact.total,'blockSize':1024,'bucketCount':512,'shards':shards,'sourceLicenses':{'Wikipedia':{'source':'https://dumps.wikimedia.org/enwiki/20261201/','license':'https://creativecommons.org/licenses/by-sa/4.0/','changes':'Filtered to nonredirect main-namespace article title metadata; underscores rendered as spaces; no article content','credit':'Article links point to Wikipedia contributors; not Wikimedia-endorsed'}}}
    raw=json.dumps(m,separators=(',',':')).encode();assert len(raw)<256*1024
    tmp=new/'manifest-v4.tmp';tmp.write_bytes(raw);tmp.replace(new/'manifest.json')
    allfiles=[p for r in [base/'discovery-v2',base/'discovery-v3',new] for p in r.rglob('*') if p.is_file()]
    assert len(allfiles)<19800 and sum(p.stat().st_size for p in allfiles)<240*1024**2
    print(json.dumps({'actual_unique_records':exact.total,'source_shards':len(shards),'prior_count':prior['indexedCatalogRecords'],'additional_count':additional['indexedCatalogRecords'],'static_assets':len(allfiles),'compressed_bytes':sum(p.stat().st_size for p in allfiles),'manifest_bytes':len(raw),'manifest_sha256':hashlib.sha256(raw).hexdigest(),'duplicate_check_seconds':duplicate_seconds}),flush=True)
    if counts_path:
        counts={};bench={}
        for q in ['Roblox coding','Roblox Luau','Haiti','Houston','NASA moon','JavaScript','mitochondrial','ocean','weather','Paris','Christmas','xylqznonexistent']:
            t=time.monotonic();r=exact.query(q);assert r['exact'],q
            counts[q]=r['matches'];bench[q]={'matches':r['matches'],'providerMatches':r['providerMatches'],'exact':True,'ms':round((time.monotonic()-t)*1000)}
            print(json.dumps({'query':q,**bench[q]}),flush=True)
        (counts_path/'query-counts.json').write_text(json.dumps(counts))
        (counts_path/'expected-browser.json').write_text(json.dumps({'total':exact.total,'counts':counts}))
        (counts_path/'benchmark-receipt.json').write_text(json.dumps({'uniqueRecords':exact.total,'shards':len(shards),'duplicateCheckSeconds':duplicate_seconds,'benchmarks':bench},indent=2))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('base',type=pathlib.Path);p.add_argument('new',type=pathlib.Path);p.add_argument('dbs',type=pathlib.Path,nargs='+');p.add_argument('--counts-path',type=pathlib.Path);a=p.parse_args();combine(a.base,a.new,a.dbs,a.counts_path)
