"""Private anonymous, read-only loopback discovery + existing native web index."""
import argparse,json,time
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
from urllib.parse import parse_qs,urlsplit,urlencode
from urllib.request import Request,build_opener,HTTPRedirectHandler
from merge import VerifiedCatalog

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*_args,**_kwargs):return None

def web_search(q,page):
    # Configured native public-only search origin is fixed; never forward
    # identity, cookies, other headers, arbitrary URLs, or private traffic.
    url='http://127.0.0.1:18449/api/search?'+urlencode({'q':q,'page':page})
    with build_opener(NoRedirect()).open(Request(url,headers={'Accept':'application/json'}),timeout=2) as response:
        data=response.read(384*1024+1)
        if len(data)>384*1024:raise ValueError('Web index response too large')
        value=json.loads(data)
        if not isinstance(value,dict) or not isinstance(value.get('results'),list):raise ValueError('Unexpected web index response')
        # Preserve native search result semantics, not invent counts; original
        # result list is a separate section from new metadata-only results.
        return value

def make_handler(catalog,port,web=web_search):
    # One request at a time via HTTPServer; global anonymous budget with no IP
    # or request log. No CORS, no credentials, no file routes, no arbitrary proxy.
    last=[]
    class Handler(BaseHTTPRequestHandler):
        timeout=4
        def log_message(self,*_a):pass
        def reply(self,code,data):
            payload=json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
            self.send_response(code);self.send_header('Content-Type','application/json; charset=utf-8')
            self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Content-Length',str(len(payload)));self.end_headers();self.wfile.write(payload)
        def do_GET(self):
            if self.headers.get('Host') not in ('127.0.0.1:'+str(port),'localhost:'+str(port)) or self.headers.get('Origin') not in (None,'http://127.0.0.1:'+str(port),'http://localhost:'+str(port)) or self.headers.get('Cookie') or self.headers.get('Authorization'):
                return self.reply(403,{'error':'Anonymous local discovery only'})
            if len(self.path)>720 or not self.path.startswith('/') or self.path.startswith('//'):
                return self.reply(400,{'error':'Invalid request'})
            u=urlsplit(self.path)
            if u.path!='/api/discovery/search':return self.reply(404,{'error':'Not found'})
            try:
                args=parse_qs(u.query,max_num_fields=2,strict_parsing=True)
                if set(args)-{'q','page'} or any(len(v)!=1 for v in args.values()):raise ValueError()
                q=args['q'][0];page=int(args.get('page',['1'])[0])
                if not q.strip() or len(q)>160 or not 1<=page<=10:raise ValueError()
            except (KeyError,ValueError):return self.reply(400,{'error':'Invalid query'})
            now=time.monotonic()
            last[:]=[t for t in last if now-t<60]
            if len(last)>=30:return self.reply(429,{'error':'Local search rate limit'})
            last.append(now)
            metadata=catalog.query(q,page)
            try:original=web(q,page)
            except Exception:original={'results':[],'partial':True,'notice':'Original native web index unavailable.'}
            # Remove exact URL duplicates from supplemental display; its
            # metadata match count still pertains to the independent corpus.
            existing={str(x.get('url','')).rstrip('/') for x in original['results'] if isinstance(x,dict)}
            metadata['results']=[x for x in metadata['results'] if x['url'].rstrip('/') not in existing]
            return self.reply(200,{'scope':'native-private-public-metadata','web':original,'discovery':metadata,'notice':'Discovery counts cover only the licensed metadata catalog; the web index is separate.'})
    return Handler

def main():
    p=argparse.ArgumentParser();p.add_argument('port',type=int);p.add_argument('shards',type=Path,nargs='+')
    args=p.parse_args()
    if not 1024<=args.port<=65535:raise ValueError('Invalid loopback port')
    catalog=VerifiedCatalog(args.shards)
    server=HTTPServer(('127.0.0.1',args.port),make_handler(catalog,args.port));server.serve_forever()
if __name__=='__main__': main()
