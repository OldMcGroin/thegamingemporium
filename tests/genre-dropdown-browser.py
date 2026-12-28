"""Local-only Game Manager native select smoke checks (Chromium + Firefox)."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json
import threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial

root = Path(__file__).resolve().parents[1]
catalogue = json.loads((root / 'data/games.json').read_text(encoding='utf-8'))
legacy = next(g for g in catalogue if g.get('genre1') == 'Platformer')
handler = partial(SimpleHTTPRequestHandler, directory=str(root / 'static'))
server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = f'http://127.0.0.1:{server.server_port}'
try:
    with sync_playwright() as p:
        for engine, viewport, mobile in [
            (p.chromium, {'width': 390, 'height': 844}, True),
            (p.chromium, {'width': 1280, 'height': 800}, False),
            (p.firefox, {'width': 1440, 'height': 900}, False),
        ]:
            browser = engine.launch()
            context = browser.new_context(viewport=viewport, is_mobile=mobile, has_touch=mobile)
            page = context.new_page()
            # Only the isolated static test server is allowed; no production requests.
            page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(origin + '/') else route.abort())
            page.on('dialog', lambda d: d.accept('Genre Smoke Test') if d.type == 'prompt' else d.accept())
            page.goto(origin + '/admin/game-manager/')
            page.evaluate("id => tgeOpenAt(games.findIndex(g => g.id === id))", legacy['id'])
            for selector in ['#f_genre1', '#f_genre2']:
                select = page.locator(selector)
                assert select.locator('option').first.get_attribute('value') == ''
                assert select.locator('optgroup').evaluate_all('(gs) => gs.map(g => g.label)') == ['Most Used Genres','All Other Genres']
                assert select.locator('optgroup').first.locator('option').count() == 8
                assert select.locator('option[value="top-down-shooter"]').count() == 1
                assert select.locator('option[value="top-down-shooter"]').text_content() == 'Top Down Shooter'
                assert select.locator('option[value="run-and-gun"]').count() == 1
                assert select.locator('option[value="run-and-gun"]').text_content() == 'Run & Gun'
                assert select.evaluate('(s) => new Set([...s.options].map(o => o.text)).size === s.options.length')
            assert page.locator('#f_genre1').input_value() == legacy['genre1']
            assert page.locator('#f_genre2').input_value() == (legacy.get('genre2') or '')
            page.locator('#f_hidden').set_checked(not legacy.get('hidden', False))
            page.evaluate('saveGame()')
            page.wait_for_function("!document.getElementById('gameDialog').open")
            draft = page.evaluate("id => JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.find(g => g.id === id)", legacy['id'])
            assert draft['genre1'] == legacy['genre1']
            assert draft['genre2'] == (legacy.get('genre2') or '')
            page.reload()
            page.evaluate("id => tgeOpenAt(games.findIndex(g => g.id === id))", legacy['id'])
            assert page.locator('#f_genre1').input_value() == legacy['genre1']
            page.evaluate("addOption('genre')")
            assert page.locator('#f_genre1').input_value() == 'Genre Smoke Test'
            assert page.locator('#f_genre2 option[value="Genre Smoke Test"]').count() == 1
            page.locator('#f_genre2').select_option('Genre Smoke Test')
            page.evaluate('saveGame()')
            page.wait_for_function("!document.getElementById('gameDialog').open")
            page.reload()
            page.evaluate("id => tgeOpenAt(games.findIndex(g => g.id === id))", legacy['id'])
            assert page.locator('#f_genre1').input_value() == 'Genre Smoke Test'
            assert page.locator('#f_genre2').input_value() == 'Genre Smoke Test'
            assert page.evaluate("tgeGenreGroups(games).other.find(g => g.key === 'genre-smoke-test').count") == 2
            print(f'{engine.name} {viewport}: passed')
            browser.close()
finally:
    server.shutdown()
