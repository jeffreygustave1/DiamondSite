"""Measure, do not publish, static browser-search data on a small source shard."""
import argparse,collections,gzip,hashlib,json,sqlite3
from pathlib import Path

def measure(dbfile):
    db=sqlite3.connect(dbfile.resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
    if db.execute('SELECT count(*) FROM entries').fetchone()[0]>20000:
        raise ValueError('Small proof only; do not accidentally materialize massive postings')
    db.execute('CREATE VIRTUAL TABLE temp.vocab USING fts5vocab(main,lookup,instance)')
    bucket=collections.defaultdict(lambda:collections.defaultdict(list))
    docs=collections.defaultdict(dict);last=None
    bucket_id=lambda word:hashlib.sha256(word.encode()).hexdigest()[:2]
    for term,rid in db.execute('SELECT term,doc FROM temp.vocab'):
        if (term,rid)==last:continue
        last=(term,rid);bucket[bucket_id(term)][term].append(rid)
    for rid,source,title,url,info in db.execute('SELECT id,source,title,url,info FROM entries'):
        docs[rid//128][rid]=[source,title,url,info]
    db.close()
    compress=lambda x:gzip.compress(json.dumps(x,separators=(',',':'),ensure_ascii=False).encode(),compresslevel=6)
    posting=[len(compress(v)) for v in bucket.values()]
    document=[len(compress(v)) for v in docs.values()]
    terms=['roblox','luau'];matches=set.intersection(*[set(bucket[bucket_id(term)].get(term,[])) for term in terms])
    return {'posting_files':len(posting),'posting_bytes':sum(posting),'max_posting_file':max(posting,default=0),
            'document_files':len(document),'document_bytes':sum(document),'max_doc_file':max(document,default=0),
            'roblox_luau_exact_matches':len(matches),'two_query_bucket_transfer_gzip_bytes':sum(len(compress(bucket[bucket_id(term)])) for term in terms),
            'top20_document_bucket_transfer_gzip_bytes':sum(len(compress(docs[i])) for i in {rid//128 for rid in sorted(matches)[:20]})}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('db',type=Path);args=p.parse_args();print(json.dumps(measure(args.db)))
