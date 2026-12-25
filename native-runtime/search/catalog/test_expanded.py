import gzip,tempfile,unittest,sqlite3
from pathlib import Path
from catalog import build,search,source_rows,geo_row
from merge import VerifiedCatalog
class ExpandedTests(unittest.TestCase):
 def test_metadata_only_and_dedup(self):
  with tempfile.TemporaryDirectory() as t:
   d=Path(t);p=d/'pubmed26n1334.xml.gz'
   xml='<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>1234</PMID><Article><ArticleTitle>Public citation title</ArticleTitle><Journal><Title>Public Journal</Title></Journal><Abstract><AbstractText>private abstract not retained</AbstractText></Abstract><AuthorList><Author><LastName>private name</LastName></Author></AuthorList></Article></MedlineCitation></PubmedArticle><PubmedArticle><MedlineCitation><PMID>1235</PMID><Article><ArticleTitle>Retracted medical study</ArticleTitle></Article></MedlineCitation></PubmedArticle></PubmedArticleSet>'
   with gzip.open(p,'wt') as f:f.write(xml)
   nasa=d/'nasa-posts-2.xml'
   nasa.write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.nasa.gov/public-page/</loc></url></urlset>')
   mdn=d/'mdn-en.xml.gz'
   with gzip.open(mdn,'wt') as f:f.write('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://developer.mozilla.org/en-US/docs/Web/JavaScript</loc></url><url><loc>https://developer.mozilla.org/api/private</loc></url><url><loc>https://developer.mozilla.org/es/docs/Web/JavaScript</loc></url></urlset>')
   a=d/'a.db';b=d/'b.db';build(a,[nasa]);receipt=build(b,[p,nasa,mdn],exclude=[a])
   self.assertEqual(receipt['actual_unique_indexed'],2)
   r=VerifiedCatalog([a,b]).query('public')
   self.assertEqual(r['matches'],3)
   self.assertFalse(any('private abstract' in str(x) or 'private name' in str(x) for x in r['results']))
   self.assertEqual(search(b,'retracted')['matches'],0)
   self.assertEqual(search(b,'JavaScript')['matches'],1)
   self.assertEqual(search(b,'private')['matches'],0)
if __name__=='__main__':unittest.main()
