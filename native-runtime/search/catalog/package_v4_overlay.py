"""Exact immutable current live checkpoint overlay; no uploads or private data."""
import argparse,gzip,hashlib,json,os,pathlib,shutil
def package(prior,source,static,dest):
    assert prior.is_dir() and not dest.exists() and dest.parent.is_dir() and not dest.parent.is_symlink()
    dest.mkdir(mode=0o700);public=dest/'public-dist'
    shutil.copytree(prior/'public-dist',public,copy_function=os.link)
    for n in ('_worker.bundle','functions-filepath-routing-config.json'):os.link(prior/n,dest/n)
    old=json.loads((prior/'sha256-manifest.json').read_bytes() if (prior/'sha256-manifest.json').is_file() else gzip.decompress((prior/'overlay-sha256.json.gz').read_bytes()))
    changed=['index.html','_headers','assets/diamond-catalog-search.mjs','assets/diamond-catalog-ui.mjs']
    for n in changed:
        target=public/n;tmp=target.with_suffix(target.suffix+'.overlay')
        b=(source/n).read_bytes();h=hashlib.sha256(b).hexdigest();assert old[n]!=h
        tmp.write_bytes(b);tmp.replace(target);old[n]=h
    destv4=public/'assets/discovery-v4';assert not destv4.exists()
    shutil.copytree(static,destv4,copy_function=os.link)
    count=0
    for p in destv4.rglob('*'):
        if p.is_file():
            assert not p.is_symlink() and (p.name=='manifest.json' or p.name.endswith('.json.gz'))
            n=p.relative_to(public).as_posix();assert n not in old
            old[n]=hashlib.sha256(p.read_bytes()).hexdigest();count+=1
    assert len(old)<20000
    (dest/'sha256-manifest.json').write_text(json.dumps(old,separators=(',',':')))
    (dest/'live-baseline-pages-hashes.json').write_bytes((prior/'pages-hash-manifest.json').read_bytes() if (prior/'pages-hash-manifest.json').is_file() else gzip.decompress((prior/'pages-hash-manifest.json.gz').read_bytes()))
    print(json.dumps({'files':len(old),'new_assets':count,'changed_existing':changed,'worker_sha256':hashlib.sha256((dest/'_worker.bundle').read_bytes()).hexdigest(),'routes_sha256':hashlib.sha256((public/'_routes.json').read_bytes()).hexdigest()}))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('prior',type=pathlib.Path);p.add_argument('source',type=pathlib.Path);p.add_argument('static',type=pathlib.Path);p.add_argument('destination',type=pathlib.Path);a=p.parse_args();package(a.prior,a.source,a.static,a.destination)
