"""Private exact current-Site overlay; no upload, deploy, or account changes."""
import argparse,gzip,hashlib,json,os,pathlib,shutil,subprocess
ALLOWED={'_headers','index.html','assets/diamond-catalog-search.mjs','assets/diamond-catalog-ui.mjs'}
BASE='b0502c6d3230139b0b72be0abb39fb99ef12f7c7'
def prepare(repo,commit,checkpoint,static,dest):
    assert not dest.exists() and dest.parent.is_dir()
    baseline=json.loads(gzip.decompress((checkpoint/'overlay-sha256.json.gz').read_bytes()))
    assert len(baseline)==2832
    assert all(hashlib.sha256((checkpoint/'public-dist'/n).read_bytes()).hexdigest()==h for n,h in baseline.items())
    changes=set(subprocess.check_output(['git','-C',str(repo),'diff','--name-only',BASE,commit],text=True).splitlines())
    assert ALLOWED<=changes
    assert all(n in ALLOWED or n.startswith('native-runtime/search/catalog/') or n.startswith('tests/') for n in changes),changes
    manifest=json.loads((static/'manifest.json').read_text());assert manifest['version']==3 and manifest['indexedCatalogRecords']>=6000000
    dest.mkdir(mode=0o700)
    public=dest/'public-dist';shutil.copytree(checkpoint/'public-dist',public,copy_function=os.link)
    for name in ['_worker.bundle','functions-filepath-routing-config.json']:os.link(checkpoint/name,dest/name)
    for n in ALLOWED:
        target=public/n;assert target.is_file();target.unlink() # Fresh inode only; never edit checkpoint hardlinks.
        target.write_bytes(subprocess.check_output(['git','-C',str(repo),'show',commit+':'+n]))
    shutil.copytree(static,public/'assets/discovery-v3',copy_function=os.link)
    out={str(f.relative_to(public)):hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(public.rglob('*')) if f.is_file()}
    assert set(baseline)<=set(out)
    changed={n for n in baseline if baseline[n]!=out[n]};assert changed==ALLOWED,changed
    add={n for n in out if n not in baseline};assert all(n.startswith('assets/discovery-v3/') for n in add)
    assert len(out)-2<20000 and all(f.stat().st_size<=25*1024**2 for f in public.rglob('*') if f.is_file())
    assert hashlib.sha256((dest/'_worker.bundle').read_bytes()).hexdigest()=='c06e4fbd1646c36a07d549d750c45b867ee87cd8603bdd45a697e49182d99038'
    (dest/'sha256-manifest.json').write_text(json.dumps(out,indent=2,sort_keys=True)+'\n')
    print(json.dumps({'source':commit,'previousAssets':len(baseline),'unchanged':len(baseline)-len(changed),'changed':sorted(changed),'addedStatic':len(add),'allPublicFiles':len(out),'uploadPaths':len(out)-2,'manifestSHA256':hashlib.sha256((dest/'sha256-manifest.json').read_bytes()).hexdigest()}))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('repo',type=pathlib.Path);p.add_argument('commit');p.add_argument('checkpoint',type=pathlib.Path);p.add_argument('static',type=pathlib.Path);p.add_argument('destination',type=pathlib.Path);a=p.parse_args();prepare(a.repo,a.commit,a.checkpoint,a.static,a.destination)
