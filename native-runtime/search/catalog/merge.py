"""Bounded private discovery merge. Does not expose any network endpoint."""
import argparse,json,sqlite3,time
from collections import defaultdict,deque
from pathlib import Path
from catalog import search

PROVIDERS=('Roblox Creator Hub','MDN Web Docs','NASA','PubMed / NLM','Project Gutenberg','Wikipedia','GeoNames')
WINDOW=50
def open_ro(path):
    return sqlite3.connect(path.resolve().as_uri()+'?mode=ro&immutable=1',uri=True)

class VerifiedCatalog:
    def __init__(self,paths):
        if not 1<=len(paths)<=16 or len(set(p.resolve() for p in paths))!=len(paths):raise ValueError('Catalog shard bounds')
        self.shards=[]; self.total=0
        for path in paths:
            if path.is_symlink() or not path.is_file():raise ValueError('Physical immutable shard required')
            with open_ro(path) as db:
                rev=db.execute('SELECT revision FROM catalog_state WHERE completed=1').fetchone()[0]
                sources=dict(db.execute('SELECT source,count(*) FROM entries GROUP BY source'))
                if not set(sources).issubset(PROVIDERS):raise ValueError('Unsupported provider')
                for previous,_,_ in self.shards:
                    db.execute('ATTACH DATABASE ? AS other',(previous.resolve().as_uri()+'?mode=ro&immutable=1',))
                    duplicate=db.execute('SELECT 1 FROM entries e JOIN other.entries f ON e.url=f.url LIMIT 1').fetchone()
                    db.execute('DETACH DATABASE other')
                    if duplicate:raise ValueError('Duplicate URL across shards')
                self.total+=sum(sources.values());self.shards.append((path,rev,tuple(sources)))
    def query(self,query,page=1,limit=20):
        if not 1<=limit<=50 or not 1<=page<=10:raise ValueError('Bounded result window')
        start=time.monotonic(); by_provider=defaultdict(list); counts=defaultdict(int); exact=True
        for path,rev,sources in self.shards:
            for source in sources:
                if time.monotonic()-start>2:
                    exact=False;break
                response=search(path,query,limit=WINDOW,source=source)
                if not response.get('exact') or response.get('revision')!=rev:
                    exact=False;continue
                counts[source]+=response['matches']
                by_provider[source].append(deque(response['results']))
        # Round-robin across publishers, so a large geographical collection
        # cannot drown out a smaller collection with matching results.
        # Within a provider with multiple shards, interleave shard windows.
        merged={}
        for source,windows in by_provider.items():
            selection=deque()
            while any(windows) and len(selection)<WINDOW:
                for window in windows:
                    if window and len(selection)<WINDOW:selection.append(window.popleft())
            merged[source]=selection
        by_provider=defaultdict(deque,merged)
        result=[]
        while any(by_provider.values()):
            for source in PROVIDERS:
                if by_provider[source]:result.append(by_provider[source].popleft())
        total=sum(counts.values()) if exact else None
        return {'indexedCatalogRecords':self.total,'matches':total,'exact':exact,
                'providerMatches':dict(counts),'page':page,'hasMore':len(result)>page*limit,
                'windowLimited':total is None or total>len(result),
                'results':result[(page-1)*limit:page*limit]}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('query');p.add_argument('files',type=Path,nargs='+');p.add_argument('--page',type=int,default=1)
    a=p.parse_args();t=time.monotonic();c=VerifiedCatalog(a.files);setup=time.monotonic()-t;t=time.monotonic();result=c.query(a.query,a.page);print(json.dumps({**result,'verifySeconds':round(setup,3),'queryMilliseconds':round((time.monotonic()-t)*1000)},ensure_ascii=False))
