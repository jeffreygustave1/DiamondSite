"""Combine verified v2 fallback and new source shards without duplicating v2 assets."""
import argparse,hashlib,json,pathlib,sqlite3
from merge import VerifiedCatalog
def load(root):
    manifest=json.loads((root/'manifest.json').read_text())
    assert manifest['version']==2
    seen=set()
    for shard in manifest['shards']:
        assert shard['shard'] not in seen;seen.add(shard['shard'])
        for kind,sizes in [('t',shard['termSizes']),('d',shard['docSizes'])]:
            for key,size in sizes.items():
                file=root/shard['shard']/(kind+key+'.json.gz')
                assert file.is_file() and not file.is_symlink() and file.stat().st_size==size and size<=25*1024**2
    return manifest
def combine(base,new,dbs):
    original=load(base);additional=load(new)
    catalog=VerifiedCatalog(dbs) # Physical cross-shard exact URL uniqueness proof.
    shards=[]
    for root,manifest in [('discovery-v2',original),('discovery-v3',additional)]:
        shards.extend({**s,'assetRoot':root} for s in manifest['shards'])
    assert len(shards)<=12
    total=sum(s['count'] for s in shards)
    assert total==catalog.total
    by_revision={rev for _,rev,_ in catalog.shards}
    assert {s['revision'] for s in shards}==by_revision
    manifest={'version':3,'indexedCatalogRecords':total,'blockSize':1024,'bucketCount':512,'shards':shards}
    # Preserve original v2 manifest, replace only new v3 manifest atomically.
    encoded=json.dumps(manifest,separators=(',',':')).encode()
    assert len(encoded)<=256*1024
    temp=new/'manifest-v3.tmp';temp.write_bytes(encoded)
    temp.replace(new/'manifest.json')
    files=sum(1 for r in (base,new) for p in r.rglob('*') if p.is_file())
    size=sum(p.stat().st_size for r in (base,new) for p in r.rglob('*') if p.is_file())
    assert files<=18000 # Reserve at least 2k files for DiamondSite's existing assets.
    print(json.dumps({'actual_unique_records':total,'shards':len(shards),'base_records':original['indexedCatalogRecords'],'new_records':additional['indexedCatalogRecords'],'total_static_files':files,'combined_static_bytes':size,'manifest_bytes':len(encoded),'manifest_sha256':hashlib.sha256(encoded).hexdigest()}),flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('base',type=pathlib.Path);p.add_argument('new',type=pathlib.Path);p.add_argument('databases',type=pathlib.Path,nargs='+');a=p.parse_args();combine(a.base,a.new,a.databases)
