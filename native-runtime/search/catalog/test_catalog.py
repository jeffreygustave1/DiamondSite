import csv,gzip,tempfile,unittest,zipfile
from pathlib import Path
from catalog import build,search,geo_row,book_row

class CatalogTests(unittest.TestCase):
 def test_source_rules(self):
  self.assertIsNone(book_row({'Text#':'1','Title':'Audio','Type':'Sound'}))
  self.assertIsNone(book_row({'Text#':'1','Title':'user@example.com','Type':'Text'}))
  self.assertIsNone(geo_row('fake','HT'))
 def test_unique_exact_count_and_pages(self):
  with tempfile.TemporaryDirectory() as tmp:
   d=Path(tmp); pg=d/'pg_catalog.csv.gz'
   with gzip.open(pg,'wt',newline='') as f:
    w=csv.DictWriter(f,fieldnames=['Text#','Type','Title','Language','Authors','Subjects']);w.writeheader()
    for i in [1,1,2,3,4]:
     w.writerow({'Text#':str(i),'Type':'Text','Title':'Ocean wildlife '+str(i),'Language':'en','Authors':'not retained','Subjects':'Nature'})
   db=d/'catalog.sqlite'; receipt=build(db,[pg])
   self.assertEqual(receipt['actual_unique_indexed'],4)
   a=search(db,'ocean',limit=2);b=search(db,'ocean',2,2)
   self.assertEqual(a['matches'],4);self.assertTrue(a['hasMore']);self.assertFalse(b['hasMore'])
   self.assertFalse(set(x['url'] for x in a['results'])&set(x['url'] for x in b['results']))
   self.assertEqual(search(db,'unmatched')['matches'],0)
   self.assertNotIn('not retained',str(a))
   self.assertEqual(search(db,'ocean OR "wildlife"')['matches'],0)
   with self.assertRaises(ValueError):build(db,[pg])
   limited=d/'limited.sqlite';self.assertEqual(build(limited,[pg],cap=2)['actual_unique_indexed'],2)
 def test_wrong_archive_rejected_without_database(self):
  with tempfile.TemporaryDirectory() as tmp:
   d=Path(tmp);z=d/'HT.zip'
   with zipfile.ZipFile(z,'w') as f:f.writestr('random.txt','invalid')
   with self.assertRaises(KeyError):build(d/'bad.sqlite',[z])
   self.assertFalse((d/'bad.sqlite').exists())
if __name__=='__main__':unittest.main()
