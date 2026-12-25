"""Offline licensed metadata discovery catalog; never fetches records or stores queries."""
import argparse, csv, gzip, hashlib, io, json, os, re, sqlite3, time, zipfile
from urllib.parse import urlsplit, unquote
import xml.etree.ElementTree as ET
from pathlib import Path

CAP = 1_000_000
BATCH = 2000
MAX_COMPRESSED = 32*1024**2
MAX_INFLATED = 160*1024**2
MAX_DB = 512*1024**2
MAX_FILE = 32*1024**2
COUNTRIES = {"HT":"Haiti","FR":"France","CA":"Canada","GB":"United Kingdom","JP":"Japan","MX":"Mexico","IN":"India","RU":"Russia","NO":"Norway","FI":"Finland","CN":"China","BR":"Brazil","AU":"Australia","DE":"Germany","ID":"Indonesia","ES":"Spain","IT":"Italy","KR":"South Korea","TR":"Turkey","ZA":"South Africa","NG":"Nigeria","EG":"Egypt","AR":"Argentina","PE":"Peru","CL":"Chile","CO":"Colombia","PL":"Poland","SE":"Sweden","UA":"Ukraine","PH":"Philippines","US":"United States"}
FEATURES = {"P":"populated place","A":"administrative area","H":"water feature","T":"terrain","V":"vegetation","L":"area"}
SENSITIVE = re.compile(r'[\x00-\x1f\x7f<>]|[\w.%+-]+@[\w.-]+\.[a-z]{2,}|\b(?:password|api[_ -]?key|access[_ -]?token)\s*[:=]',re.I)
SCHEMA = """
CREATE TABLE entries(id INTEGER PRIMARY KEY, source TEXT NOT NULL, identity TEXT NOT NULL, url TEXT NOT NULL UNIQUE,title TEXT NOT NULL,info TEXT NOT NULL,UNIQUE(source,identity));
CREATE VIRTUAL TABLE lookup USING fts5(title,info,content='entries',content_rowid='id',tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER index_insert AFTER INSERT ON entries BEGIN INSERT INTO lookup(rowid,title,info) VALUES(new.id,new.title,new.info); END;
CREATE TABLE imports(source TEXT,filename TEXT,sha256 TEXT,accepted INTEGER,PRIMARY KEY(source,filename));
CREATE TABLE catalog_state(revision TEXT NOT NULL,completed INTEGER NOT NULL CHECK(completed=1));
"""
def clean(value,n):
    if not isinstance(value,str) or SENSITIVE.search(value): return ""
    return " ".join(value.split())[:n].strip()

def geo_row(line,country):
    parts=line.rstrip('\n').split('\t')
    if len(parts)!=19:return None
    ident,title,kind,code,cc=parts[0],clean(parts[1],240),parts[6],parts[7],parts[8]
    if not re.fullmatch(r'[1-9][0-9]{0,11}',ident) or not title or cc!=country or kind not in FEATURES or not re.fullmatch(r'[A-Z0-9]{1,8}',code): return None
    return ('GeoNames',ident,'https://www.geonames.org/'+ident,title,FEATURES[kind]+' · '+COUNTRIES[cc]+' · GeoNames (CC BY 4.0)')

def book_row(row):
    ident=row.get('Text#','')
    title=clean(row.get('Title',''),240)
    lang=clean(row.get('Language',''),30)
    if not re.fullmatch(r'[1-9][0-9]{0,9}',ident) or not title or row.get('Type')!='Text': return None
    subjects=clean(row.get('Subjects',''),300)
    return ('Project Gutenberg',ident,'https://www.gutenberg.org/ebooks/'+ident,title,' · '.join(filter(None,[subjects,lang,'Project Gutenberg public-domain catalog metadata'])))

SITEMAPS={"roblox-creator-docs.xml":("Roblox Creator Hub","create.roblox.com"),"nasa-pages.xml":("NASA","www.nasa.gov"),"nasa-posts.xml":("NASA","www.nasa.gov"),"mdn-en.xml.gz":("MDN Web Docs","developer.mozilla.org")}
SITEMAPS.update({f"nasa-posts-{i}.xml":("NASA","www.nasa.gov") for i in range(2,9)})
SITEMAPS.update({f"nasa-press-{i}.xml":("NASA","www.nasa.gov") for i in range(1,5)})
PUBMED={"pubmed26n1334.xml.gz","pubmed26n1333.xml.gz"}
def pubmed_rows(file):
    # NLM public baseline citation metadata only. No abstract, full text,
    # authors, affiliations, identifiers other than PMID or raw XML retained.
    with gzip.open(file,'rb') as raw:
        head=raw.peek(4096)[:4096]
        if b'<!ENTITY' in head.upper():raise ValueError('Unsafe XML entity declaration')
        # Official DTD identifies the format; ElementTree never retrieves the DTD.
        for _,entry in ET.iterparse(raw,events=('end',)):
            if entry.tag!='PubmedArticle':continue
            m=entry.find('MedlineCitation')
            if m is not None:
                pmid=m.findtext('PMID') or ''
                article=m.find('Article')
                if article is not None and re.fullmatch(r'[1-9][0-9]{0,12}',pmid):
                    title=article.find('ArticleTitle')
                    name=clean(''.join(title.itertext()) if title is not None else '',240)
                    journal=clean(article.findtext('Journal/Title') or '',100)
                    types=' '.join(''.join(v.itertext()) for v in article.findall('PublicationTypeList/PublicationType'))
                    corrections=' '.join(v.get('RefType','') for v in m.findall('CommentsCorrectionsList/CommentsCorrections'))
                    if name and not re.search(r'retract|withdraw|expression of concern',name+' '+types+' '+corrections,re.I):
                        yield ('PubMed / NLM',pmid,'https://pubmed.ncbi.nlm.nih.gov/'+pmid+'/',name,' · '.join(filter(None,[journal,'NLM PubMed citation metadata; Jan 2026 baseline snapshot (may be outdated); no abstract or endorsement'])))
            entry.clear()
def sitemap_rows(file):
    source,host=SITEMAPS[file.name]
    if file.name.endswith(".gz"):
        with gzip.open(file,"rb") as f:data=f.read(5*1024**2+1)
    else:data=file.read_bytes()
    if len(data)>5*1024**2 or b'<!DOCTYPE' in data.upper() or b'<!ENTITY' in data.upper():raise ValueError('Unsafe sitemap XML')
    root=ET.fromstring(data)
    ns='{http://www.sitemaps.org/schemas/sitemap/0.9}'
    if root.tag!=ns+'urlset':raise ValueError('Expected public URL list')
    for item in root.iter(ns+'loc'):
        u=urlsplit(item.text or '')
        if u.scheme!='https' or u.netloc!=host or u.query or u.fragment or len(u.path)>400:continue
        path=u.path.rstrip('/') or '/'
        if not re.fullmatch(r'/[A-Za-z0-9_/%.-]*',path) or '..' in path or '%' in path:continue
        if source=='MDN Web Docs' and not path.startswith('/en-US/docs/'):continue
        if source=='Roblox Creator Hub':
            if path!='/docs' and not path.startswith('/docs/'):continue
            if re.match(r'/docs/[a-z]{2}-[a-z]{2}(?:/|$)',path) and not path.startswith('/docs/en-us'):continue
        if re.search(r'/(?:account|login|private|admin|dashboard|talent|search|wp-admin|wp-json)(?:/|$)',path,re.I):continue
        slug=path.rsplit('/',1)[-1] or source
        title=clean(slug.replace('-',' ').replace('_',' '),240)
        if not title:continue
        words=clean(path.replace('/',' ').replace('-',' ').replace('_',' '),300)
        link='https://'+host+path
        yield (source,link,link,title,source+' public sitemap metadata (title derived from URL) · '+words)
def source_rows(file):
    if file.name in PUBMED:
        yield from pubmed_rows(file)
        return
    if file.name in SITEMAPS:
        yield from sitemap_rows(file)
        return
    if file.name=='pg_catalog.csv.gz':
        with gzip.open(file,'rt',encoding='utf-8-sig',errors='strict',newline='') as f:
            reader=csv.DictReader(f)
            if not {'Text#','Type','Title','Language','Subjects'}.issubset(reader.fieldnames or []): raise ValueError('Unexpected catalog schema')
            yield from (r for raw in reader if (r:=book_row(raw)))
    else:
        cc=file.stem
        if cc not in COUNTRIES or file.suffix!='.zip': raise ValueError('Source not approved')
        with zipfile.ZipFile(file) as z:
            entry=z.getinfo(cc+'.txt')
            if entry.file_size>(384*1024**2 if cc=='US' else MAX_INFLATED) or not entry.file_size: raise ValueError('Archive expansion limit')
            with z.open(entry) as raw,io.TextIOWrapper(raw,encoding='utf-8',errors='strict') as f:
                yield from (r for line in f if (r:=geo_row(line,cc)))

def build(output,files,cap=CAP,exclude=()):
    if not 0<cap<=CAP or not files or output.exists() or not output.parent.is_dir() or output.parent.is_symlink(): raise ValueError('Unsafe build paths or cap')
    large_us=len(files)==1 and files[0].name=='US.zip'
    per_file=80*1024**2 if large_us else MAX_FILE
    transfer_cap=80*1024**2 if large_us else MAX_COMPRESSED
    if any(not x.is_file() or x.is_symlink() or x.stat().st_size>per_file for x in files): raise ValueError('Unsafe source file')
    if sum(x.stat().st_size for x in files)>transfer_cap:raise ValueError('Transfer budget')
    # Validate total advertised decompressed source size before reading.
    size=0
    for file in files:
        if file.name=='pg_catalog.csv.gz' or file.name in PUBMED or file.name in SITEMAPS and file.name.endswith(".gz"):
            with file.open('rb') as f:
                f.seek(-4,2);size+=int.from_bytes(f.read(4),'little')
        elif file.name in SITEMAPS:size+=file.stat().st_size
        else:
            with zipfile.ZipFile(file) as z:size+=z.getinfo(file.stem+'.txt').file_size
    if size>(384*1024**2 if large_us else MAX_INFLATED):raise ValueError('Inflated source budget')
    tmp=output.with_suffix(output.suffix+'.building')
    fd=os.open(tmp,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.close(fd)
    db=sqlite3.connect(tmp)
    started=time.monotonic()
    try:
        db.execute('PRAGMA journal_mode=DELETE')
        db.execute('PRAGMA synchronous=NORMAL')
        db.execute('PRAGMA cache_size=-16000')
        db.execute('PRAGMA max_page_count='+str(MAX_DB//db.execute('PRAGMA page_size').fetchone()[0]))
        db.executescript(SCHEMA)
        total=0; manifest=[]; stopped=False
        previous=[sqlite3.connect(x.resolve().as_uri()+'?mode=ro&immutable=1',uri=True) for x in exclude]
        for src in files:
            if total>=cap:break
            before=total; batch=[]
            source='Project Gutenberg' if src.name=='pg_catalog.csv.gz' else 'PubMed / NLM' if src.name in PUBMED else SITEMAPS.get(src.name,('GeoNames',))[0]
            with src.open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
            def flush():
                nonlocal total
                # Count inserted entries from cursor rowcount (not trigger side effects).
                c=db.executemany('INSERT OR IGNORE INTO entries(source,identity,url,title,info) VALUES(?,?,?,?,?)',batch)
                total+=c.rowcount;db.commit();batch.clear()
            for row in source_rows(src):
                if any(x.execute('SELECT 1 FROM entries WHERE url=?',(row[2],)).fetchone() for x in previous):continue
                if time.monotonic()-started>180:raise TimeoutError('Build time budget')
                batch.append(row)
                if len(batch)>=min(BATCH,cap-total):
                    flush()
                    if total>=cap:stopped=True;break
            if batch:flush()
            db.execute('INSERT INTO imports VALUES(?,?,?,?)',(source,src.name,digest,total-before));db.commit()
            manifest.append({'source':source,'file':src.name,'sha256':digest,'accepted':total-before})
        for x in previous:x.close()
        assert db.execute('SELECT count(*) FROM entries').fetchone()[0]==total
        revision=hashlib.sha256(json.dumps(manifest,sort_keys=True).encode()).hexdigest()
        db.execute('INSERT INTO catalog_state VALUES(?,1)',(revision,));db.commit()
        if db.execute('PRAGMA quick_check').fetchone()[0]!='ok':raise RuntimeError('Integrity check failed')
        db.close();os.link(tmp,output);tmp.unlink()
        return {'actual_unique_indexed':total,'sources':manifest,'cap_reached':stopped,'revision':revision,'bytes':output.stat().st_size,'seconds':round(time.monotonic()-started,2)}
    except BaseException:
        db.close()
        tmp.unlink(missing_ok=True)
        raise

def search(dbfile,query,page=1,limit=20,source=None):
    if not 1<=page<=100 or not 1<=limit<=50 or len(query)>160:raise ValueError('Query bounds')
    tokens=re.findall(r'[^\W_]+',query.casefold(),re.UNICODE)[:8]
    if not tokens:return {'matches':0,'results':[]}
    q=' AND '.join('"'+x+'"' for x in tokens)
    started=time.monotonic()
    with sqlite3.connect(dbfile.resolve().as_uri()+'?mode=ro&immutable=1',uri=True) as db:
        rev=db.execute('SELECT revision FROM catalog_state WHERE completed=1').fetchone()[0]
        db.set_progress_handler(lambda:int(time.monotonic()-started>2),10000)
        # count actual FTS matches, never pretend total corpus matches arbitrary searches.
        try:
            where='WHERE lookup MATCH ?'+(' AND e.source=?' if source else '')
            args=(q,source) if source else (q,)
            count=db.execute('SELECT count(*) FROM lookup CROSS JOIN entries e ON e.id=lookup.rowid '+where,args).fetchone()[0]
            rows=db.execute('SELECT e.source,e.url,e.title,e.info FROM lookup CROSS JOIN entries e ON e.id=lookup.rowid '+where+' ORDER BY bm25(lookup,5,1),e.id LIMIT ? OFFSET ?',(*args,limit,(page-1)*limit)).fetchall()
            return {'matches':count,'exact':True,'revision':rev,'page':page,'hasMore':count>page*limit,'results':[dict(zip(['source','url','title','snippet'],r)) for r in rows]}
        except sqlite3.OperationalError as e:
            if 'interrupted' not in str(e):raise
            return {'matches':None,'exact':False,'results':[],'partial':True,'revision':rev}

def main():
    p=argparse.ArgumentParser();sub=p.add_subparsers(dest='cmd',required=True)
    b=sub.add_parser('build');b.add_argument('destination',type=Path);b.add_argument('sources',nargs='+',type=Path);b.add_argument('--cap',type=int,default=CAP);b.add_argument('--exclude-db',type=Path,action='append',default=[])
    q=sub.add_parser('search');q.add_argument('db',type=Path);q.add_argument('query');q.add_argument('--page',type=int,default=1)
    args=p.parse_args(); print(json.dumps(build(args.destination,args.sources,args.cap,args.exclude_db) if args.cmd=='build' else search(args.db,args.query,args.page),ensure_ascii=False))
if __name__=='__main__':main()
