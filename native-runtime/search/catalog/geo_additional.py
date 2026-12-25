"""Bounded public GeoNames supplementary import; reuse prior US archive safely."""
import argparse,hashlib,json,os,sqlite3,time,urllib.request,zipfile
from pathlib import Path
from catalog import SCHEMA,COUNTRIES,source_rows
NAMES={'IR':'Iran','TH':'Thailand','PK':'Pakistan','AF':'Afghanistan','MA':'Morocco','YE':'Yemen','NP':'Nepal','PE':'Peru','IQ':'Iraq','ZA':'South Africa','KZ':'Kazakhstan','CH':'Switzerland','SE':'Sweden','PH':'Philippines','UA':'Ukraine','TW':'Taiwan','CO':'Colombia','VN':'Vietnam','RO':'Romania','PL':'Poland','NG':'Nigeria','EG':'Egypt','AR':'Argentina'}
COUNTRIES.update(NAMES)
ORDER=['IR','TH','PK','AF','MA','YE','NP','PE','IQ','ZA','KZ','CH','SE','PH','UA','TW','CO','VN','RO','PL','NG','EG','AR']
TARGET=1530000;MAX_NEW_BYTES=72*1024**2;SHARD=1000000
def import_more(dest,old,target=TARGET):
    if not dest.is_dir() or dest.is_symlink() or not 0<target<=TARGET:raise ValueError('Bounded fresh output required')
    receipt=json.loads((old/'geo-US.receipt.json').read_text());us=old/'US.zip'
    old_digest=hashlib.file_digest(us.open('rb'),'sha256').hexdigest()
    assert receipt['sources'][0]['sha256']==old_digest and receipt['actual_unique_indexed']==1_000_000
    old_db=sqlite3.connect((old/'geo-US.sqlite').resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
    started=time.monotonic();downloaded=0;accepted=0;db_count=0;db=None;tmp=None;batch=[];shards=[];sources={}
    def new():
        nonlocal db,tmp,db_count,sources
        tmp=dest/f'geo-extra-{len(shards)}.sqlite.building'
        fd=os.open(tmp,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.close(fd)
        db=sqlite3.connect(tmp);db.executescript('PRAGMA journal_mode=DELETE;PRAGMA synchronous=NORMAL;PRAGMA cache_size=-16000;'+SCHEMA);db_count=0;sources={}
    def flush():
        nonlocal db_count,accepted
        if not batch:return
        c=db.executemany('INSERT INTO entries(source,identity,url,title,info) VALUES(?,?,?,?,?)',[r for _,r in batch])
        if c.rowcount!=len(batch):raise ValueError('Unexpected source duplicate')
        for cc,_ in batch:sources[cc]['accepted']+=1
        db_count+=c.rowcount;accepted+=c.rowcount;db.commit();batch.clear()
    def finish():
        nonlocal db,tmp
        flush();assert db.execute('SELECT count(*) FROM entries').fetchone()[0]==db_count
        entries=list(sources.values())
        for r in entries:db.execute('INSERT INTO imports VALUES(?,?,?,?)',('GeoNames',r['filename'],r['sha256'],r['accepted']))
        revision=hashlib.sha256(json.dumps(entries,sort_keys=True).encode()).hexdigest();db.execute('INSERT INTO catalog_state VALUES(?,1)',(revision,));db.commit()
        if db.execute('PRAGMA quick_check').fetchone()[0]!='ok':raise ValueError('Integrity check failed')
        db.close();db=None
        out=tmp.with_suffix('');os.link(tmp,out);tmp.unlink();tmp=None
        r={'path':out.name,'actual_unique_indexed':db_count,'revision':revision,'sources':entries,'seconds':round(time.monotonic()-started,2)}
        shards.append(r);print(json.dumps(r),flush=True)
    try:
        for cc in ['US',*ORDER]:
            if accepted>=target:break
            if cc=='US':file=us;digest=old_digest
            else:
                file=dest/(cc+'.zip')
                url='https://download.geonames.org/export/dump/'+file.name
                if not file.exists():
                    req=urllib.request.Request(url,headers={'User-Agent':'DIAMOND-Discovery/1.0 (licensed public country metadata)'})
                    with urllib.request.urlopen(req,timeout=30) as response:
                        if response.status!=200 or response.geturl()!=url:raise ValueError('Unexpected public archive origin')
                        size=int(response.headers.get('Content-Length','0'))
                        if not 0<size<=16*1024**2 or downloaded+size>MAX_NEW_BYTES:raise ValueError('Download budget exceeded')
                        f=file.with_suffix('.zip.fetching')
                        with f.open('xb') as out:
                            n=0
                            while data:=response.read(256*1024):
                                n+=len(data)
                                if n>size:raise ValueError('Archive exceeded size')
                                out.write(data)
                        if n!=size:raise ValueError('Partial archive')
                        f.replace(file);downloaded+=n
                digest=hashlib.file_digest(file.open('rb'),'sha256').hexdigest()
            old_seen=0;before=accepted
            for row in source_rows(file):
                if cc=='US' and old_seen<receipt['actual_unique_indexed']:
                    # Exact identical source, identical row parser/order and old accepted count.
                    old_seen+=1;continue
                if cc=='US' and old_db.execute('SELECT 1 FROM entries WHERE url=?',(row[2],)).fetchone():continue
                if time.monotonic()-started>600:raise TimeoutError('Import stage time budget')
                if db is None:new()
                if cc not in sources:sources[cc]={'filename':file.name,'sha256':digest,'accepted':0,'source':'GeoNames CC BY 4.0'}
                batch.append((cc,row))
                if len(batch)>=min(8000,SHARD-db_count,target-accepted):
                    flush()
                    if db_count==SHARD or accepted==target:finish()
                    if accepted==target:break
            if batch:flush()
            print(json.dumps({'country':cc,'acceptedSoFar':accepted,'newArchiveBytes':downloaded,'countryAccepted':accepted-before}),flush=True)
        if db is not None:finish()
        if accepted!=target:raise ValueError('Bounded public archives insufficient, no full claim')
        r={'actual_unique_indexed':accepted,'newArchiveBytes':downloaded,'oldArchiveReused':True,'sourceLicense':'https://www.geonames.org/export/','shards':shards,'seconds':round(time.monotonic()-started,2)}
        (dest/'geo-extra-receipt.json').write_text(json.dumps(r,indent=2)+'\n')
        print(json.dumps(r),flush=True)
    finally:
        old_db.close()
        if db is not None:db.close()
        if tmp is not None:tmp.unlink(missing_ok=True)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('destination',type=Path);p.add_argument('previous',type=Path);p.add_argument('--target',type=int,default=TARGET);a=p.parse_args();import_more(a.destination,a.previous,a.target)
