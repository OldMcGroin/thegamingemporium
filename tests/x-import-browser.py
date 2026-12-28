"""Browser integration against the actual manager, all network requests mocked.
Run: python3 tests/x-import-browser.py (Chromium + Playwright required)."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
manager = root / 'static/admin/game-manager'
sample = """🏁 FLATOUT — FlatOut SDL v0.2.2 brings the classic destruction racer to modern platforms!

Developed by Torisutan, this native port of the 2004 destruction racing classic is based on the decompiled PC version.

💻 Available natively for:
🔹 Windows 10/11 x64.
🔹 Linux x64 and ARM64 (AppImage).
🔹 macOS 11 or newer (experimental).

🚧 Wii and PSP ports planned for the future.

🔗 https://github.com/Torisutan/flatout-pc-sdl/releases/tag/v0.2.2
🔗 https://github.com/Torisutan/flatout-pc-sdl
🔗 https://thegamingemporium.com"""
url = 'https://x.com/TheEmporium83/status/2137235403518136813?s=19'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    for live in (False, True):
        hostname = 'www.thegamingemporium.com' if live else 'preview.example.test'
        page = browser.new_page(viewport={'width': 380, 'height': 850})
        page.on('dialog', lambda d: d.accept())
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        writes = []
        latest = [{'id': 100000+i, 'title': 'Fixture '+str(i), 'link': 'https://example.test/fixture/'+str(i)} for i in range(1000)]
        latest[0].update(title='FlatOut PC Port',collection='flatout',category='decompilations-recompilations')
        latest[1].update(title='FlatOut PC Port 2',collection='flatout',category='decompilations-recompilations')
        latest[2].update(title='FlatOut PC Port 4',collection='flatout',category='decompilations-recompilations')
        latest[3].update(title='Virtua Fighter 4 PC Port 2',link='https://github.com/mr-finster/vf4-recomp',collection='virtua-fighter-4',category='decompilations-recompilations')


        def intercept(route):
            request = route.request
            if 'raw.githubusercontent.com/OldMcGroin/thegamingemporium/main/data/games.json' in request.url:
                return route.fulfill(json=latest,headers={'Access-Control-Allow-Origin':'*'})
            if 'raw.githubusercontent.com/OldMcGroin/thegamingemporium/main/data/collections.json' in request.url:
                return route.fulfill(json=[{'slug':'flatout','name':'FlatOut','enabled':True}, {'slug':'flatout-2','name':'FlatOut 2','enabled':True}, {'slug':'virtua-fighter-4','name':'Virtua Fighter 4','enabled':True}],headers={'Access-Control-Allow-Origin':'*'})
            if request.url.startswith('https://'+hostname+'/admin/game-manager/'):
                name = request.url.split('/admin/game-manager/',1)[1].split('?',1)[0]
                if name == 'publish':
                    if request.method == 'POST':
                        body = request.post_data_json
                        writes.append(body)
                        record = body['record']
                        return route.fulfill(json={'ok': True, 'id':record['id'], 'record':{**record,'date_added':'2026-12-27'}})
                    return route.fulfill(json={'ok': True, 'enabled':True, 'branch':'main'})
                if name == 'x-import':
                    raise AssertionError('Text-only importer must never call an X API endpoint')
                filename = manager / (name or 'index.html')
                if filename.is_file():
                    return route.fulfill(path=filename,content_type='text/html' if filename.suffix=='.html' else 'application/javascript')
            return route.abort()
        page.route('**/*',intercept)
        page.goto('https://'+hostname+'/admin/game-manager/')
        page.get_by_role('button',name='Import from X').wait_for(timeout=15000)
        assert page.get_by_role('button',name='Bulk Import Games').count() == 0
        page.get_by_role('button',name='Import from X').click(timeout=15000)
        # Both routes use paste-only mode. Exercise optional attribution separately.
        if live:
            page.locator('#tgeXUrl').fill(url)
        page.locator('#tgeXText').fill(sample)
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXTitle').input_value() == 'FlatOut PC Port 5'
        assert page.locator('#tgeXCategory').input_value() == 'decompilations-recompilations'
        assert page.locator('#tgeXPlatform').input_value() == 'Windows'
        assert page.locator('#tgeXGenre').input_value() == 'racing'
        assert page.locator('#tgeXProject').input_value() == 'https://github.com/Torisutan/flatout-pc-sdl'
        assert page.locator('#tgeXPlatforms input:checked').count() == 2
        assert page.locator('#tgeXCollection').input_value() == 'flatout'
        assert 'automatically selected: FlatOut' in page.locator('#tgeXCollectionHint').inner_text()
        # A manual selection is editable, and changing to another category hides it.
        page.locator('#tgeXCollection').select_option('flatout-2')
        assert page.locator('#tgeXCollection').input_value() == 'flatout-2'
        assert page.locator('#tgeXTitle').input_value() == 'FlatOut PC Port 3'
        page.locator('#tgeXCategory').select_option('mods')
        assert not page.locator('#tgeXCollectionField').is_visible()
        assert page.locator('#tgeXCollection').input_value() == ''
        page.locator('#tgeXCategory').select_option('decompilations-recompilations')
        assert page.locator('#tgeXCollection').input_value() == 'flatout'
        assert page.locator('#tgeXTitle').input_value() == 'FlatOut PC Port 5'
        # A preview must not publish even if the existing publisher claims to be enabled.
        assert page.locator('#tgeXPublish').is_enabled() == live
        page.locator('#tgeXPublish' if live else '#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('"+("Published to GitHub" if live else "Saved one local draft")+"')")
        draft = page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.find(g=>g.source_import==='x-text')")
        assert draft['title'] == 'FlatOut PC Port 5' and draft['id'] == 101000
        assert draft['genre1'] == 'racing' and draft['show_in_recent'] and draft['collection'] == 'flatout'
        assert bool(draft['source_x_post']) == live
        assert len(writes) == int(live)
        if live:
            assert writes[0]['action'] == 'create' and 'allowDuplicateUrl' not in writes[0] and writes[0]['record']['collection'] == 'flatout'
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill(sample)
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Already listed')")
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('No entry created')")
        assert len(writes) == int(live)
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill('''🥋 VIRTUA FIGHTER 4 — Recomp v1.0.1 adds 120 FPS rendering.

Developed as a dynamic recompilation of the arcade fighting games.
💻 Available natively for:
🔹 Windows.
🔹 Linux.
💻 SOURCE CODE:
🔗 github.com/mr-finster/vf4…
🌍 OFFICIAL PROJECT WEBSITE:
🔗 vf4-recomp.pages.dev''')
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Possible duplicate')")
        assert page.locator('#tgeXProject').input_value() == 'https://github.com/mr-finster/vf4-recomp'
        assert 'already stored in the catalogue' in page.locator('#tgeXLinkHint').inner_text()
        assert page.locator('#tgeXGenre').input_value() == 'fighting'
        page.locator('#tgeXProject').fill('https://vf4-recomp.pages.dev/')
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('no entry was created')")
        page.locator('#tgeXProject').fill('github.com/mr-finster/vf4-recomp')
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Already listed')")
        assert len(writes) == int(live)
        # Multiple selected categories are always prepared together as drafts;
        # the same repository in another category is not a duplicate.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        multi = '''🚁 MULTI CATEGORY TEST — Native port of the decompiled Saturn game.
Developed as a native PC and Android port of a Sega Saturn action game.
🎮 GAME DETAILS:
🔹 Project type: Decompilation and native port
🔹 Category: Decompilations & Recompilations
🔹 Additional categories: Android Ports
🔹 Original platform: Sega Saturn
🔹 Genre: Action
💻 Available natively for:
🔹 Windows
🔹 Android
💻 SOURCE CODE:
🔗 https://github.com/test/multi-category-fixture'''
        page.locator('#tgeXText').fill(multi)
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXAdditionalCategories input[value="android-ports"]').is_checked()
        assert 'Multi Category Test PC Port' in page.locator('#tgeXCategoryPlan').inner_text()
        assert 'Multi Category Test for Android' in page.locator('#tgeXCategoryPlan').inner_text()
        assert not page.locator('#tgeXPublish').is_enabled()
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Saved 2 local drafts')")
        result = page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.filter(g=>g.link==='https://github.com/test/multi-category-fixture')")
        assert {g['category'] for g in result} == {'decompilations-recompilations','android-ports'}
        assert len({g['id'] for g in result}) == 2
        assert len(writes) == int(live)
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill(multi)
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Already listed')")
        assert page.locator('#tgeXCategoryPlan').inner_text().count('Already listed') == 2
        # A manually picked category is supported, not just Android.
        page.locator('#tgeXAdditionalCategories input[value="console-to-pc-port"]').check()
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Saved one local draft')")
        result = page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.filter(g=>g.link==='https://github.com/test/multi-category-fixture')")
        assert {g['category'] for g in result} == {'decompilations-recompilations','android-ports','console-to-pc-port'}
        assert len({g['id'] for g in result}) == 3
        assert len(writes) == int(live)
        assert not errors, errors
        print(('Production publishing (mocked)' if live else 'Preview draft')+': passed extraction, duplicate blocking, and save')
        page.close()
    browser.close()
