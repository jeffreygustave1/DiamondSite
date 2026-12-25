"""Bounded official Wikimedia page-table metadata importer, title and URL only.
Partial compressed prefix deliberately selected; no article text, user pages,
redirect aliases, full dump, user queries or raw input saved. Only completed DBs.
"""
import argparse,gzip,hashlib,json,os,re,sqlite3,time,urllib.request
from pathlib import Path
from urllib.parse import quote
from catalog import SCHEMA,clean
URL='https://dumps.wikimedia.org/enwiki/20261201/enwiki-20261201-page.sql.gz'
SOURCE='Wikipedia'
MAX_TRANSFER=640*1024**2
MAX_INFLATED=2800*1024**2
TARGET=3530000
SHARD=1000000
ROW=re.compile(rb"^\(([1-9][0-9]{0,11}),0,'((?:\\.|[^'\\]){1,1020})',0,")
ESCAPE=re.compile(rb"\\(.)")
UNESCAPE={b"'":b"'",b'"':b'"',b'\\':b'\\',b'0':b'\0',b'n':b'\n',b'r':b'\r',b't':b'\t',b'Z':b'\x1a',b'b':b'\b'}
def parse_row(line):
    m=ROW.match(line)
    if not m:return None
    raw=ESCAPE.sub(lambda m:UNESCAPE.get(m.group(1),m.group(1)),m[2])
    try:raw=raw.decode('utf-8','strict')
    except UnicodeDecodeError:return None
    title=clean(raw.replace('_',' '),240)
    if not title or raw in {'.','..'} or len(raw.encode())>255:return None
    slug=quote(raw,safe="()'!,-._~")
    if not slug or len(slug)>800:return None
    return (SOURCE,m[1].decode(),'https://en.wikipedia.org/wiki/'+slug,title,'Encyclopedia article title · Dec 2026 snapshot')
class DigestReader:
    def __init__(self,stream):self.stream=stream;self.bytes=0;self.hash=hashlib.sha256()
    def read(self,n=-1):
        if n<0 or n>8*1024**2:raise ValueError('Unexpected read size')
        r=self.stream.read(n);self.bytes+=len(r)
        if self.bytes>MAX_TRANSFER:raise ValueError('Compressed budget')
        self.hash.update(r);return r
def build(dest,target=TARGET):
    if not dest.is_dir() or dest.is_symlink() or not 1<=target<=TARGET:raise ValueError('Private data root and bounded target')
    req=urllib.request.Request(URL,headers={'Range':f'bytes=0-{MAX_TRANSFER-1}','User-Agent':'DIAMOND-Discovery/1.0 (licensed metadata-only index; single bounded bulk read)'})
    start=time.monotonic();db=None;tmp=None;accepted=0;raw_rows=0;inflated=0;shards=[];batch=[];db_count=0;last_page=0
    def new():
        nonlocal db,tmp,db_count
        tmp=dest/f'wiki-{len(shards)}.sqlite.building'
        fd=os.open(tmp,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.close(fd)
        db=sqlite3.connect(tmp);db.executescript('PRAGMA journal_mode=DELETE;PRAGMA synchronous=NORMAL;PRAGMA cache_size=-16000;'+SCHEMA);db_count=0
    def flush():
        nonlocal accepted,db_count
        if not batch:return
        cur=db.executemany('INSERT INTO entries(source,identity,url,title,info) VALUES(?,?,?,?,?)',batch)
        accepted+=cur.rowcount;db_count+=cur.rowcount;db.commit();batch.clear()
    def finish(reader):
        nonlocal db,tmp
        flush();assert db.execute('SELECT count(*) FROM entries').fetchone()[0]==db_count
        source={'source':SOURCE,'file':'enwiki-20261201-page.sql.gz partial compressed prefix','accepted':db_count,'inputPrefixBytesRead':reader.bytes,'inputPrefixSHA256':reader.hash.hexdigest(),'lastPageId':last_page,'license':'Wikimedia public metadata, CC BY-SA 4.0 attribution preserved'}
        rev=hashlib.sha256(json.dumps(source,sort_keys=True).encode()).hexdigest()
        db.execute('INSERT INTO imports VALUES(?,?,?,?)',(SOURCE,source['file'],source['inputPrefixSHA256'],db_count));db.execute('INSERT INTO catalog_state VALUES(?,1)',(rev,));db.commit()
        if db.execute('PRAGMA quick_check').fetchone()[0]!='ok':raise ValueError('DB integrity failed')
        db.close();db=None
        out=tmp.with_suffix('');os.link(tmp,out);tmp.unlink();tmp=None
        item={'path':out.name,'count':db_count,'revision':rev,'source':source,'seconds':round(time.monotonic()-start,2)}
        shards.append(item);print(json.dumps(item),flush=True)
    try:
        with urllib.request.urlopen(req,timeout=30) as response:
            expected=f'bytes 0-{MAX_TRANSFER-1}/2451054574'
            if response.status!=206 or response.headers.get('Content-Range')!=expected or response.geturl()!=URL or int(response.headers.get('Content-Length','0'))!=MAX_TRANSFER:raise ValueError('Unexpected source or range')
            reader=DigestReader(response)
            seen_header=set()
            with gzip.GzipFile(fileobj=reader) as stream:
                for line in stream:
                    inflated+=len(line)
                    if inflated>MAX_INFLATED or len(line)>1024**2 or time.monotonic()-start>900:raise ValueError('Source budget exceeded')
                    if line.startswith(b'  `page_'):
                        field=line.split(b'`')[1];seen_header.add(field)
                    if line.startswith(b'('):
                        if not {b'page_id',b'page_namespace',b'page_title',b'page_is_redirect'}<=seen_header:raise ValueError('Unknown source schema')
                        raw_rows+=1
                        row=parse_row(line)
                        if row:
                            pid=int(row[1])
                            if pid<=last_page:raise ValueError('Source page ordering invalid')
                            last_page=pid
                            if db is None:new()
                            batch.append(row)
                            if len(batch)>=min(2000,SHARD-db_count,target-accepted):
                                flush()
                                if db_count==SHARD or accepted==target:finish(reader)
                                if accepted==target:break
            if accepted!=target:raise ValueError('Bounded range insufficient; completed shards only, no full claim')
            receipt={'actual_unique_indexed':accepted,'sourceUrl':URL,'range':expected,'compressedBytesRead':reader.bytes,'compressedPrefixSHA256':reader.hash.hexdigest(),'inflatedBytesRead':inflated,'rawRowsScanned':raw_rows,'shards':shards,'seconds':round(time.monotonic()-start,2),'articleTextStored':False,'redirectAliasesExcluded':True}
            (dest/'wiki-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n');print(json.dumps(receipt),flush=True)
    finally:
        if db is not None:db.close()
        if tmp is not None:tmp.unlink(missing_ok=True)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('directory',type=Path);p.add_argument('--target',type=int,default=TARGET);a=p.parse_args();build(a.directory,a.target)
