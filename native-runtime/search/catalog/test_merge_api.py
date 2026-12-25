import gzip,csv,tempfile,unittest,json,threading
from pathlib import Path
from urllib.request import urlopen,Request
from urllib.error import HTTPError
from http.server import HTTPServer
from catalog import build
from merge import VerifiedCatalog
from serve import make_handler

class MergeApiTests(unittest.TestCase):
 def test_balanced_read_api_and_duplicate_detection(self):
  with tempfile.TemporaryDirectory() as t:
   d=Path(t);p=d/'pg_catalog.csv.gz'
   with gzip.open(p,'wt',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=['Text#','Type','Title','Language','Subjects']);writer.writeheader()
    writer.writerow({'Text#':1,'Type':'Text','Title':'Ocean','Language':'en','Subjects':'Nature'})
   a=d/'a.db';b=d/'b.db';build(a,[p])
   xml=d/'nasa-pages.xml'
   xml.write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.nasa.gov/ocean/</loc></url><url><loc>https://unapproved.example/ocean/</loc></url><url><loc>https://www.nasa.gov/private/ocean/</loc></url></urlset>')
   build(b,[xml]);c=VerifiedCatalog([a,b])
   self.assertEqual(c.total,2)
   result=c.query('ocean')
   self.assertEqual(result['matches'],2)
   self.assertEqual([r['source'] for r in result['results']],['NASA','Project Gutenberg'])
   clone=d/'clone.db';build(clone,[p])
   with self.assertRaises(ValueError):VerifiedCatalog([a,clone])
   server=HTTPServer(('127.0.0.1',0),None);port=server.server_port
   server.RequestHandlerClass=make_handler(c,port,lambda q,page:{'results':[{'url':'https://www.nasa.gov/ocean/'}]})
   th=threading.Thread(target=server.serve_forever,daemon=True);th.start()
   try:
    route='http://127.0.0.1:'+str(port)+'/api/discovery/search?q=ocean'
    with urlopen(route) as response:
     self.assertEqual(response.headers['Cache-Control'],'no-store')
     value=json.load(response)
    self.assertEqual(value['discovery']['matches'],2)
    self.assertEqual(len(value['discovery']['results']),1)
    self.assertEqual(len(value['web']['results']),1)
    for headers in ({'Cookie':'account=private'},{'Authorization':'Bearer no'},{'Origin':'https://unknown.example'},{'Host':'unknown.example'}):
     with self.assertRaises(HTTPError) as e:urlopen(Request(route,headers=headers))
     self.assertEqual(e.exception.code,403)
    with self.assertRaises(HTTPError) as e:urlopen(route+'&anything=1')
    self.assertEqual(e.exception.code,400)
   finally:server.shutdown();server.server_close();th.join()
if __name__=='__main__':unittest.main()
