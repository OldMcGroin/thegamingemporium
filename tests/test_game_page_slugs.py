import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import generate_game_pages as gen

class GamePageSlugTest(unittest.TestCase):
    def test_collision_fails_before_writing(self):
        records=[dict(id=1,title='Café',link='https://a.test'),dict(id=2,title='Cafe',link='https://b.test',hidden=True)]
        with self.assertRaisesRegex(ValueError,'IDs 1 and 2'):
            gen.validate_game_page_slugs(records)
        records[1]['page_slug']='cafe-2'
        gen.validate_game_page_slugs(records)
        with tempfile.TemporaryDirectory() as tmp,patch.object(gen,'OUT_DIR',Path(tmp)):
            for record in records:gen.write_game_page(record,{}, {})
            visible=(Path(tmp)/'cafe/index.md').read_text()
            hidden=(Path(tmp)/'cafe-2/index.md').read_text()
            self.assertIn('https://a.test',visible)
            self.assertIn('seo_hidden: false',visible)
            self.assertIn('https://b.test',hidden)
            self.assertIn('seo_hidden: true',hidden)
            self.assertIn('seo_image_slug: "cafe"',hidden)

    def test_real_catalogue(self):
        gen.validate_game_page_slugs(gen.read_games())

if __name__=='__main__':unittest.main()
