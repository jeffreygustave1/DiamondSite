"""Assemble independently bounded new shard artifacts using private hardlinks."""
import argparse,pathlib,json,os,shutil
from combine_static import load
def join(destination,parts):
    assert not destination.exists() and destination.parent.is_dir()
    destination.mkdir(mode=0o700)
    shards=[]
    for part in parts:
        manifest=load(part)
        for source in manifest['shards']:
            n=str(len(shards));shutil.copytree(part/source['shard'],destination/n,copy_function=os.link)
            shards.append({**source,'shard':n})
    manifest={'version':2,'indexedCatalogRecords':sum(x['count'] for x in shards),'blockSize':1024,'bucketCount':512,'shards':shards}
    (destination/'manifest.json').write_text(json.dumps(manifest,separators=(',',':')))
    print(json.dumps({'new_shards':len(shards),'new_records':manifest['indexedCatalogRecords'],'new_files':sum(1 for p in destination.rglob('*') if p.is_file())}))
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('destination',type=pathlib.Path);parser.add_argument('parts',nargs='+',type=pathlib.Path);args=parser.parse_args();join(args.destination,args.parts)
