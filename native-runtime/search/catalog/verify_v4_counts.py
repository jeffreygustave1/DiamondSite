"""Build exact private FTS counts independently of browser posting intersections."""
import argparse,json,pathlib,time
from merge import VerifiedCatalog
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('output',type=pathlib.Path);p.add_argument('dbs',type=pathlib.Path,nargs='+');a=p.parse_args()
 start=time.monotonic();c=VerifiedCatalog(a.dbs);print(json.dumps({'uniqueRecords':c.total,'duplicateCheckSeconds':round(time.monotonic()-start,2),'sources':len(c.shards)}),flush=True)
 assert c.total>=10_000_000;counts={};bench={}
 for q in ['Roblox coding','Roblox Luau','Haiti','Houston','NASA moon','JavaScript','mitochondrial','ocean','weather','Paris','Christmas','xylqznonexistent']:
    start=time.monotonic();result=c.query(q);assert result['exact'],q;counts[q]=result['matches'];bench[q]={'exact':True,'matches':result['matches'],'providerMatches':result['providerMatches'],'ms':round((time.monotonic()-start)*1000)};print(json.dumps({'query':q,**bench[q]}),flush=True)
 (a.output/'query-counts.json').write_text(json.dumps(counts))
 (a.output/'expected-browser.json').write_text(json.dumps({'total':c.total,'counts':counts}))
 (a.output/'benchmark-receipt.json').write_text(json.dumps({'uniqueRecords':c.total,'shards':len(c.shards),'benchmarks':bench},indent=2))
