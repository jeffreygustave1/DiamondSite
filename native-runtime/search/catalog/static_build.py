"""Operator-only static discovery candidate builder, private output; no upload."""
import argparse,base64,collections,gzip,hashlib,json,os,sqlite3,time
from pathlib import Path
from array import array
from merge import VerifiedCatalog
BLOCK=1024
BUCKETS=512
MAX_ASSET=25*1024**2
MAX_TOTAL=240*1024**2
MAX_FILES=16000
def delta64(ids):
    out=bytearray();previous=0
    for rid in ids:
        delta=rid-previous
        if delta<=0:raise ValueError('Unsorted posting')
        previous=rid
        while delta>127:out.append((delta&127)|128);delta>>=7
        out.append(delta)
    return base64.b64encode(out).decode('ascii')
def bucket_id(term):return int.from_bytes(hashlib.sha256(term.encode()).digest()[:2],'big')%BUCKETS
def build_static(paths,destination):
    if destination.exists() or not destination.parent.is_dir() or destination.parent.is_symlink():raise ValueError('New isolated output only')
    inventory=VerifiedCatalog(paths);destination.mkdir(mode=0o700)
    total=0;files=0;maximum=0;started=time.monotonic();manifest=[]
    def write(path,value):
        nonlocal total,files,maximum
        with path.open('xb') as f:
            with gzip.GzipFile(fileobj=f,mode='wb',compresslevel=4,mtime=0) as out:
                # Stream JSON to bound transient output memory.
                encoder=json.JSONEncoder(separators=(',',':'),ensure_ascii=False,default=lambda o:o.tolist() if isinstance(o,array) else None)
                for chunk in encoder.iterencode(value):out.write(chunk.encode())
        size=path.stat().st_size
        total+=size;files+=1;maximum=max(maximum,size)
        if size>MAX_ASSET or total>MAX_TOTAL or files>MAX_FILES or time.monotonic()-started>600:raise ValueError('Static asset budget exceeded; do not publish this incomplete directory')
        return size
    for number,(path,revision,sources) in enumerate(inventory.shards):
        db=sqlite3.connect(path.resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
        db.execute('CREATE VIRTUAL TABLE temp.vocab USING fts5vocab(main,lookup,instance)')
        base=destination/str(number);base.mkdir(mode=0o700)
        postings=collections.defaultdict(dict)
        previous=None;entry=None
        for term,rid,col in db.execute('SELECT term,doc,col FROM temp.vocab'):
            key=(term,rid)
            if term!=previous:
                previous=term
                entry=postings[bucket_id(term)].setdefault(term,[array('I'),array('I')])
            if not entry[0] or entry[0][-1]!=rid:entry[0].append(rid)
            if col=='title' and (not entry[1] or entry[1][-1]!=rid):entry[1].append(rid)
        term_sizes={}
        for bucket,terms in sorted(postings.items()):term_sizes[str(bucket)]=write(base/f't{bucket}.json.gz',{term:[delta64(a),delta64(b)] for term,(a,b) in terms.items()})
        postings.clear()
        doc_sizes={};current=None;docs={};ranges=[]
        for rid,source,title,url,info in db.execute('SELECT id,source,title,url,info FROM entries ORDER BY id'):
            block=rid//BLOCK
            if block!=current:
                if current is not None:doc_sizes[str(current)]=write(base/f'd{current}.json.gz',docs)
                current=block;docs={}
            docs[str(rid)]=[source,title,url,info]
            if not ranges or ranges[-1][2]!=source:ranges.append([rid,rid,source])
            else:ranges[-1][1]=rid
        if current is not None:doc_sizes[str(current)]=write(base/f'd{current}.json.gz',docs)
        count=db.execute('SELECT count(*) FROM entries').fetchone()[0]
        db.close()
        manifest.append({'shard':str(number),'revision':revision,'count':count,'ranges':ranges,'termSizes':term_sizes,'docSizes':doc_sizes})
        print(json.dumps({'shard':number,'records':count,'termFiles':len(term_sizes),'docFiles':len(doc_sizes),'bytes':sum(term_sizes.values())+sum(doc_sizes.values()),'largest_file':max([*term_sizes.values(),*doc_sizes.values()]),'elapsed':round(time.monotonic()-started,2)}),flush=True)
    result={'version':2,'indexedCatalogRecords':inventory.total,'blockSize':BLOCK,'bucketCount':BUCKETS,'shards':manifest}
    m=destination/'manifest.json';m.write_text(json.dumps(result,separators=(',',':')),encoding='utf8')
    print(json.dumps({'complete':True,'recordCount':inventory.total,'assetCount':files+1,'compressedBytes':total,'manifestBytes':m.stat().st_size,'largestAssetBytes':maximum,'elapsed':round(time.monotonic()-started,2)}),flush=True)
    return result

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('destination',type=Path);p.add_argument('databases',type=Path,nargs='+');a=p.parse_args();build_static(a.databases,a.destination)
