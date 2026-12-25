import unittest
from wikipedia_snapshot import parse_row
class SnapshotTests(unittest.TestCase):
 def test_nonredirect_article(self):
  got=parse_row(b"(12,0,'Anarchism',0,0,0.87,...)")
  self.assertEqual(got[:4],('Wikipedia','12','https://en.wikipedia.org/wiki/Anarchism','Anarchism'))
  self.assertEqual(parse_row(b"(10,0,'AccessibleComputing',1,0,...)"),None)
  self.assertEqual(parse_row(b"(14,2,'Public_User_Name',0,0,...)"),None)
 def test_url_encoding_and_filter(self):
  got=parse_row("(123,0,'Caf\\'e_#1_?_Percent%',0,0,...)".encode())
  self.assertTrue(got[2].startswith('https://en.wikipedia.org/wiki/'))
  self.assertIn('%23',got[2]);self.assertIn('%3F',got[2]);self.assertIn('%25',got[2])
  self.assertIsNone(parse_row(b"(1,0,'account@example.com',0,0,...)"))
  self.assertIsNone(parse_row(b"(2,0,'..',0,0,...)"))
 def test_rejects_wrong_structure(self):
  self.assertIsNone(parse_row(b"INSERT INTO page VALUES"))
  self.assertIsNone(parse_row(b"(0,0,'Empty id',0,0,...)"))
if __name__=='__main__':unittest.main()
