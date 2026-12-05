"""Read-only browser checks; the popularity API is mocked, never production."""
import json
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
GAMES = {
    "pok%C3%A9mon-iv-pc": {"title": "Pokémon IV: PC", "url": "/game/pokemon-iv-pc/", "dateAdded": "2020-01-01"},
    "unicode": {"title": "NieR: Réplicant — 日本語  HD VR GBA NES SNES PS2 PSP GTA FPS II III VI", "url": "/game/unicode-42/"},
    "long": {"title": "A very long title " + "W" * 110 + " PC Port", "url": "/game/long/"},
}
ROWS = [{"id": key, "count": 100-i} for i,key in enumerate(GAMES)] + [{"id": "missing%20game", "count": 1}]
HTML = '''<meta name="viewport" content="width=device-width,initial-scale=1">
<button data-popular-toggle>Most Popular</button>
<div class="nav-popular" id="popularPopover" hidden><button data-popular-mode="trending">Trending</button><button data-popular-mode="all">All-time</button><div id="popularMsg"></div><div class="popular__scroll"><ol id="popularList" class="popular__list"></ol></div></div>
<section data-category-popular class="category-popular"><button data-category-popular-mode="trending">Picks Trending</button><button data-category-popular-mode="all">Picks All-time</button><ol class="category-popular__list" data-category-popular-list></ol></section>
<div data-game-grid>{cards}</div>
<button data-rising-open>Rising</button><div class="rising-modal" data-rising-modal hidden><div class="rising-modal__panel"><button data-rising-close>Close Rising</button><div class="rising-modal__list" data-rising-list></div></div></div>
<button data-hidden-gems-open>Gems</button><div class="hidden-gems-modal" data-hidden-gems-modal hidden><div class="hidden-gems-modal__panel"><button data-hidden-gems-close>Close Gems</button><div class="hidden-gems-modal__list" data-hidden-gems-list></div></div></div>'''
class PopularityBrowserTests(unittest.TestCase):
    def test_all_modes_and_widths(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=["--no-sandbox"])
            for width,height in [(320,640),(360,800),(412,915),(1280,800),(1920,1080)]:
                with self.subTest(width=width):
                    page = browser.new_page(viewport={"width":width,"height":height})
                    page.route("**/*", lambda route: route.fulfill(content_type="application/json", body=json.dumps({"ok":True,"top":ROWS})) if "/api/top?" in route.request.url else route.fulfill(content_type="text/html", body=HTML.format(cards="".join(f'<a class="game-card__link" data-game-id="{key}" href="/wrong"><span class="game-card__title">Incorrect Case</span></a>' for key in GAMES))))
                    page.goto("https://catalogue.test/")
                    page.add_style_tag(path=str(ROOT/"assets/css/main.css"))
                    page.evaluate("(games) => { window.TGE_POPULARITY_GAMES = games; window.__GAMES_BY_SLUG__ = {unicode:{title:'WRONG',url:'/wrong'}}; }", GAMES)
                    for script in ("main.js","rising.js","hidden-gems.js"):
                        page.add_script_tag(path=str(ROOT/"assets/js"/script))
                    page.evaluate("document.dispatchEvent(new Event('DOMContentLoaded'))")
                    def verify(selector, fire=False, ordered=True):
                        expected = [(g["title"],g["url"]) for g in GAMES.values()]
                        if fire: expected[0] = ("🔥 "+expected[0][0],expected[0][1])
                        # A previous mode may still have three rows while the new fetch is pending.
                        page.wait_for_function("([s, title]) => document.querySelectorAll(s).length === 3 && document.querySelector(s).textContent === title", arg=[selector, expected[0][0]])
                        links = page.locator(selector)
                        actual = [(a.text_content(),a.get_attribute("href")) for a in links.all()]
                        if ordered: self.assertEqual(actual,expected)
                        else: self.assertCountEqual(actual,expected)
                        for a in links.all():
                            self.assertTrue(a.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1"))
                    page.locator("[data-popular-toggle]").click()
                    verify("#popularList a",True)
                    page.locator('[data-popular-mode="all"]').click()
                    verify("#popularList a")
                    page.locator("[data-popular-toggle]").click()
                    page.locator('[data-category-popular-mode="trending"]').click()
                    verify("[data-category-popular-list] a",True)
                    page.locator('[data-category-popular-mode="all"]').click()
                    verify("[data-category-popular-list] a")
                    page.locator("[data-rising-open]").click()
                    # Verify the title text alone, not the rank/metadata.
                    for selector in ("[data-rising-list] a", "[data-hidden-gems-list] a"):
                        if "hidden-gems" in selector:
                            page.locator("[data-rising-close]").click()
                            page.locator("[data-hidden-gems-open]").click()
                        page.wait_for_function("(s) => document.querySelectorAll(s).length === 3", arg=selector)
                        titles = [(a.locator("strong").text_content(),a.get_attribute("href")) for a in page.locator(selector).all()]
                        self.assertCountEqual(titles, [(g["title"],g["url"]) for g in GAMES.values()])
                        for a in page.locator(selector).all():
                            self.assertTrue(a.locator("strong").evaluate("(el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1"))
                    page.close()
            browser.close()

if __name__ == "__main__":
    unittest.main()
