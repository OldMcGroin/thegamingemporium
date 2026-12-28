"""Local-only Game Manager native select smoke checks (Chromium + Firefox)."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json
import base64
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
            # A freshly deployed X import is still shadowed by an older local
            # draft with a blank image. Inject only a synthetic test record,
            # without changing the repository catalogue or contacting GitHub.
            artwork_path = '/Images/Games/manager-999999-0123456789abcdef.webp'
            artwork_game = {
                'id': 999999, 'title': 'Artwork regression fixture',
                'category': 'decompilations-recompilations',
                'link': 'https://example.test/artwork-regression', 'genre1': 'action',
                'platform': 'Windows', 'image': artwork_path, 'source_import': 'x-text',
                'date_added': '2026-12-28', 'hidden': False, 'collection': ''
            }
            html = (root / 'static/admin/game-manager/index.html').read_text(encoding='utf-8')
            assert html.count('const baseline=[') == 1
            html = html.replace('const baseline=[', 'const baseline=[' + json.dumps(artwork_game) + ',', 1)
            page.route(origin + '/admin/game-manager/', lambda r: r.fulfill(
                body=html, content_type='text/html; charset=utf-8'))
            # A failed initial image load gets a cache-busted retry. Serve a
            # tiny valid PNG as the mock response (no real game artwork).
            image_bytes = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAFElEQVR4nGPkStnCAANMDEgAhQMAKdwBKJ2UlMUAAAAASUVORK5CYII=')
            image_requests = []
            def serve_artwork(route):
                image_requests.append(route.request.url)
                if len(image_requests) == 1:
                    route.fulfill(status=404, body='Not yet deployed')
                else:
                    route.fulfill(body=image_bytes, content_type='image/png')
            page.route(origin + artwork_path + '*', serve_artwork)
            page.evaluate("draft => localStorage.setItem('tge_manager_stage1_drafts', JSON.stringify({games:[draft],collections:[]}))",
                          {**artwork_game, 'image': ''})
            page.reload()
            page.evaluate("id => tgeOpenAt(games.findIndex(g => g.id === id))", artwork_game['id'])
            page.wait_for_function("document.querySelector('#imagePreview img')?.naturalWidth > 0")
            assert len(image_requests) >= 2
            assert 'artworkRetry=' in image_requests[1]
            collection_slug = page.evaluate("collections[0].slug")
            page.evaluate("slug => { document.getElementById('f_collection').value=slug; tgeSyncSearchFields(); }", collection_slug)
            page.evaluate('saveGame()')
            page.wait_for_function("!document.getElementById('gameDialog').open")
            saved = page.evaluate("id => JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.find(g => g.id === id)", artwork_game['id'])
            assert saved['image'] == artwork_path
            assert saved['collection'] == collection_slug
            page.reload()
            page.evaluate("id => tgeOpenAt(games.findIndex(g => g.id === id))", artwork_game['id'])
            page.wait_for_function("document.querySelector('#imagePreview img')?.naturalWidth > 0")
            print(f'{engine.name} {viewport}: genre and artwork checks passed')
            browser.close()
finally:
    server.shutdown()
