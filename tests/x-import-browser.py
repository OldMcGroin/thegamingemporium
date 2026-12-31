"""Browser integration against the actual manager, all network requests mocked.
Run: python3 tests/x-import-browser.py (Chromium + Playwright required)."""
import os
import struct
import zlib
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

def solid_png(rgb, width=1, height=1):
    # Different original, valid PNG fixtures with independent aspect ratios.
    def chunk(name, data):
        return struct.pack('!I', len(data)) + name + data + struct.pack('!I', zlib.crc32(name + data) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('!2I5B', width, height, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress((b'\x00' + bytes(rgb)*width)*height)) + chunk(b'IEND', b'')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    for live in (False, True):
        hostname = 'www.thegamingemporium.com' if live else 'preview.example.test'
        page = browser.new_page(viewport={'width': 380, 'height': 850}, has_touch=True, is_mobile=True)
        page.on('dialog', lambda d: d.accept())
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        writes = []
        latest = [{'id': 100000+i, 'title': 'Fixture '+str(i), 'link': 'https://example.test/fixture/'+str(i)} for i in range(1000)]
        latest[0].update(title='FlatOut PC Port',collection='flatout',category='decompilations-recompilations')
        latest[1].update(title='FlatOut PC Port 2',collection='flatout',category='decompilations-recompilations')
        latest[2].update(title='FlatOut PC Port 4',collection='flatout',category='decompilations-recompilations')
        latest[3].update(title='Virtua Fighter 4 PC Port 2',link='https://github.com/mr-finster/vf4-recomp',collection='virtua-fighter-4',category='decompilations-recompilations')
        latest[4].update(title='Marvel Vs. Capcom 2 PC Port',link='https://github.com/gibletto/mvc2-naomi-dc',category='decompilations-recompilations')
        latest[5].update(title='Marvel vs. Capcom: Clash of Super Heroes Recompilation',link='https://example.test/mvc1',category='decompilations-recompilations')
        latest[6].update(title='Marvel Vs. Capcom 2 for Android',link='https://example.test/mvc2-android',category='android-ports')
        latest[8].update(series='Fresh Catalogue Series Fixture')
        latest[9].update(genre1='rail-shooter')
        latest[10].update(title='Panzer Dragoon Saga Decompilation',series='Panzer Dragoon',category='decompilations-recompilations')
        latest[11].update(title='Pikmin 2 Decompilation',series='Pikmin',category='decompilations-recompilations')
        latest[12].update(title='Pikmin 4 PC Port',series='Pikmin',category='decompilations-recompilations')
        latest[13].update(title='Bioshock - Native HDR Mod',series='Bioshock',category='mods',genre1='first-person-shooter')
        latest[14].update(title='BioShock Remastered VR',series='BioShock',category='vr-ports',genre1='first-person-shooter',genre2='action')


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
        # A registered genre is selectable before any project uses it.
        for dropdown in ('f_genre1', 'f_genre2'):
            option=page.locator(f'#{dropdown} option[value="top-down-shooter"]')
            assert option.count() == 1 and option.text_content() == 'Top Down Shooter'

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
        # Multiple selected categories can publish together on production;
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
        assert page.locator('#tgeXPreparedCategories input[value="android-ports"]').is_checked()
        assert page.locator('#tgeXPreparedCategories input[value="android-ports"]').is_visible()
        assert page.locator('#tgeXIncludePrimary').is_visible()
        assert not page.locator('#tgeXCategoryChooser').evaluate('(el)=>el.open')
        assert page.locator('#tgeXTitle').is_visible()
        assert page.locator('#tgeXTitle').input_value() == 'Multi Category Test PC Port'
        assert not page.locator('#tgeXTitle_1').is_visible()
        assert '1 of 2' in page.locator('#tgeXNavStatus').inner_text()
        assert page.locator('#tgeXPublish').is_enabled() == live
        assert page.locator('#tgeXPlatformField').is_visible()
        assert page.locator('#tgeXReleaseField').is_visible()

        # Each page keeps its own file input and edits. Phone-width form must fit
        # inside the modal without horizontal scrolling.
        assert page.locator('#tgeXDialog').evaluate('(el)=>el.scrollWidth <= el.clientWidth + 2')
        page.locator('#tgeXArtwork').set_input_files({'name':'pc.png','mimeType':'image/png','buffer':solid_png((255,0,0),1536,1073)})
        assert page.locator('#tgeXArtName').inner_text() == 'pc.png'
        page.locator('#tgeXNotes').fill('PC notes')
        page.locator('#tgeXSeriesSearch').fill('halo')
        page.locator('#tgeXSeriesMatches').get_by_role('button',name='Halo',exact=True).click()
        assert page.locator('#tgeXSeries').input_value() == 'Halo'

        page.locator('#tgeXNext').click()
        assert not page.locator('#tgeXTitle').is_visible()
        assert page.locator('#tgeXTitle_1').is_visible()
        assert page.locator('#tgeXTitle_1').input_value() == 'Multi Category Test for Android'
        assert '2 of 2' in page.locator('#tgeXNavStatus').inner_text()
        assert page.locator('#tgeXArtwork_1').evaluate('(el)=>el.files.length') == 0
        assert not page.locator('#tgeXPlatformField_1').is_visible()
        assert not page.locator('#tgeXReleaseField_1').is_visible()
        page.locator('#tgeXTitle_1').fill('Multi Category Test Android Edition')
        page.locator('#tgeXNotes_1').fill('Android notes')
        assert page.locator('#tgeXSeriesSearch_1').is_visible()
        assert page.locator('#tgeXSeries_1').input_value() == ''
        page.locator('#tgeXSeriesSearch_1').fill('fresh catalogue series')
        page.locator('#tgeXSeriesMatches_1').get_by_role('button',name='Fresh Catalogue Series Fixture',exact=True).click()
        assert page.locator('#tgeXSeries_1').input_value() == 'Fresh Catalogue Series Fixture'

        page.locator('#tgeXArtwork_1').set_input_files({'name':'android.png','mimeType':'image/png','buffer':solid_png((0,0,255),400,700)})
        page.locator('#tgeXPrev').click()
        assert page.locator('#tgeXNotes').input_value() == 'PC notes'
        assert page.locator('#tgeXSeries').input_value() == 'Halo'
        assert page.locator('#tgeXArtwork').evaluate('(el)=>el.files[0].name') == 'pc.png'
        # Simulate the requested rightward swipe on a non-input part of the header.
        page.locator('#tgeXNavStatus').evaluate('''(el)=>{
          const a=new Touch({identifier:1,target:el,clientX:60,clientY:100});
          const b=new Touch({identifier:1,target:el,clientX:210,clientY:105});
          el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[a]}));
          el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[b]}));
        }''')
        assert page.locator('#tgeXTitle_1').is_visible()
        assert page.locator('#tgeXTitle_1').input_value() == 'Multi Category Test Android Edition'
        assert page.locator('#tgeXArtwork_1').evaluate('(el)=>el.files[0].name') == 'android.png'
        assert page.locator('#tgeXSeries_1').input_value() == 'Fresh Catalogue Series Fixture'
        page.locator('#tgeXPublish' if live else '#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXActionStatus').textContent.includes("+repr('Published to GitHub: 2 entries' if live else 'Saved 2 local drafts')+")")
        result = page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.filter(g=>g.link==='https://github.com/test/multi-category-fixture')")
        assert {g['category'] for g in result} == {'decompilations-recompilations','android-ports'}
        assert len({g['id'] for g in result}) == 2
        by_cat = {g['category']:g for g in result}
        assert by_cat['decompilations-recompilations']['notes'] == 'PC notes'
        assert by_cat['android-ports']['notes'] == 'Android notes'
        assert by_cat['decompilations-recompilations']['series'] == 'Halo'
        assert by_cat['android-ports']['series'] == 'Fresh Catalogue Series Fixture'
        assert by_cat['android-ports']['title'] == 'Multi Category Test Android Edition'
        assert by_cat['decompilations-recompilations']['image'] != by_cat['android-ports']['image']
        assert by_cat['android-ports']['platform'] == ''
        assert by_cat['android-ports']['release_platforms'] == []
        assert by_cat['decompilations-recompilations']['platform'] == 'Sega Saturn'
        assert by_cat['decompilations-recompilations']['release_platforms']
        image_bytes = [r['imageUpload']['base64'] for r in writes[-2:]] if live else page.evaluate('''async (paths)=>Promise.all(paths.map(async path=>(await window.tgeGetImageUpload(path)).base64))''', [g['image'] for g in result])
        assert all(image_bytes) and len(set(image_bytes)) == 2
        # Decode the actual staged/published WebP bytes to verify both distinct
        # originals retain their proportions; neither is forced into a square.
        dimensions = page.evaluate('''async (encoded)=>Promise.all(encoded.map(async bytes=>{
          const img=new Image();
          await new Promise((ok,fail)=>{img.onload=ok;img.onerror=fail;img.src='data:image/webp;base64,'+bytes;});
          return [img.naturalWidth,img.naturalHeight];
        }))''', image_bytes)
        assert sorted(dimensions) == sorted([[1400,978],[400,700]]), dimensions
        assert len(writes) == 3*int(live)
        if live:
            assert {r['record']['series'] for r in writes[-2:]} == {'Halo','Fresh Catalogue Series Fixture'}
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill(multi)
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Already listed')")
        page.locator('#tgeXCategoryChooser summary').click()
        assert page.locator('#tgeXCategoryPlan').inner_text().count('Already listed') == 2
        # A manually picked category is supported, not just Android.
        page.locator('#tgeXAdditionalCategories input[value="console-to-pc-port"]').check()
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Saved one local draft')")
        result = page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.filter(g=>g.link==='https://github.com/test/multi-category-fixture')")
        assert {g['category'] for g in result} == {'decompilations-recompilations','android-ports','console-to-pc-port'}
        assert len({g['id'] for g in result}) == 3
        assert len(writes) == 3*int(live)
        # A distinct project for the same game must suggest grouping, without
        # creating a collection, changing another title, or blocking the import.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        related_post = '''🎮 MARVEL VS. CAPCOM 2 — Recompilation v0.1.0.
Developed as a static recompilation of the arcade fighting game.
🎮 GAME DETAILS:
🔹 Project type: Static recompilation
🔹 Category: Decompilations & Recompilations
🔹 Original platform: Arcade
🔹 Genre: Fighting
💻 SOURCE CODE:
🔗 https://github.com/test/mvc2-recomp'''
        page.locator('#tgeXText').fill(related_post)
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        notice=page.locator('#tgeXCollectionSuggestion')
        assert notice.is_visible()
        assert 'Collection suggestion' in notice.inner_text()
        assert 'Marvel Vs. Capcom 2 PC Port' in notice.inner_text()
        assert 'Clash of Super Heroes' not in notice.inner_text()
        assert 'for Android' not in notice.inner_text()
        assert page.locator('#tgeXCollection').input_value() == ''
        page.locator('#tgeXCategory').select_option('mods')
        assert not notice.is_visible()
        page.locator('#tgeXCategory').select_option('decompilations-recompilations')
        assert notice.is_visible()
        # A project arriving while the card is open is surfaced before saving.
        latest[7].update(title='Marvel Vs. Capcom 2 Linux Port',link='https://example.test/mvc2-linux',category='decompilations-recompilations')
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXActionStatus').textContent.includes('catalogue or local drafts have changed')")
        assert 'Marvel Vs. Capcom 2 Linux Port' in notice.inner_text()
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXActionStatus').textContent.includes('Saved one local draft')")
        assert 'Collection suggestion' in page.locator('#tgeXActionStatus').inner_text()
        entries=page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts'))")
        assert len(entries['collections']) == 0
        assert entries['games'][-1]['title'].startswith('Marvel Vs. Capcom 2 Recompilation')
        assert entries['games'][-1]['collection'] == ''
        assert len(writes) == 3*int(live)
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill('''💥 EXPENDABLE: MILLENNIUM SOLDIER — Invaluable v0.9 adds modern twin-stick controls.
Developed by PaulloDEC, this unofficial decompilation-based PC port modernises Rage Software's 1999 top-down run-and-gun shooter, combining reconstructed C code with a new OpenGL renderer and SDL3.
💻 Available natively for:
🔹 Windows (x86)
Steam Deck and Linux are supported through Proton.
💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/PaulloDEC/Invaluable''')
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXGenre').input_value() == 'top-down-shooter'
        assert page.locator('#tgeXGenre option:checked').text_content() == 'Top Down Shooter'
        assert page.locator('#tgeXGenre2').input_value() == ''
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXActionStatus').textContent.includes('Saved one local draft')")
        entry=page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.find(g=>g.link==='https://github.com/PaulloDEC/Invaluable')")
        assert entry['genre1'] == 'top-down-shooter' and entry['genre2'] == ''
        assert entry['release_platforms'][0]['id'] == 'windows' and len(entry['release_platforms']) == 1
        assert len(writes) == 3*int(live)
        # Console-exclusive recompilation: a distinct named target is not the
        # source platform or proof of a physical-hardware release.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill('''🚀 STARCRAFT 64 — PlayStation 2 Recompilation v0.4.0
Developed by Santolege, this unofficial static recompilation of Blizzard Entertainment and Mass Media's 2000 Nintendo 64 real-time strategy game builds upon N64Recomp.
🎮 Target platform: PlayStation 2.
💿 Requires your own original North American StarCraft 64 ROM.
⚠️ Preview tested in PCSX2. Physical PS2 compatibility remains unverified.
💻 SOURCE CODE:
🔗 https://github.com/Santolege/StarCraft64PS2''')
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXTitle').input_value() == 'StarCraft 64 PlayStation 2 Port'
        assert page.locator('#tgeXCategory').input_value() == 'console-ports'
        assert page.locator('#tgeXGenre').input_value() == 'real-time-strategy'
        assert not page.locator('#tgeXCollectionField').is_visible()
        assert not page.locator('#tgeXPlatform').is_visible()
        assert not page.locator('#tgeXPlatforms').is_visible()
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXActionStatus').textContent.includes('Saved one local draft')")
        console_entries=page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.filter(g=>g.link==='https://github.com/Santolege/StarCraft64PS2')")
        assert len(console_entries) == 1
        assert console_entries[0]['category'] == 'console-ports'
        assert console_entries[0]['platform'] == '' and console_entries[0]['release_platforms'] == [] and console_entries[0]['collection'] == ''
        assert len(writes) == 3*int(live)
        # Excluding the inferred primary category must not require publishing
        # and deleting it. All selected checkboxes are outside the collapsed
        # extra-category menu, and excluded cards retain their input/file data.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        android_only=multi.replace('multi-category-fixture','android-only-fixture').replace('MULTI CATEGORY TEST','ANDROID ONLY TEST')
        page.locator('#tgeXText').fill(android_only)
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        primary=page.locator('#tgeXIncludePrimary')
        android=page.locator('#tgeXPreparedCategories input[value="android-ports"]')
        assert primary.is_visible() and primary.is_checked()
        assert android.is_visible() and android.is_checked()
        assert not page.locator('#tgeXCategoryChooser').evaluate('(el)=>el.open')
        assert page.locator('#tgeXPrimaryLabel').inner_text() == 'Decompilations & Recompilations'
        page.locator('#tgeXNotes').fill('Do not publish this PC entry')
        page.locator('#tgeXArtwork').set_input_files({'name':'excluded.png','mimeType':'image/png','buffer':solid_png((255,0,0),200,200)})
        primary.uncheck()
        assert page.locator('#tgeXTitle_1').is_visible() and not page.locator('#tgeXTitle').is_visible()
        assert '1 selected' in page.locator('#tgeXSelectionCount').inner_text()
        page.locator('#tgeXTitle_1').fill('Android Only Test for Android (edited)')
        page.locator('#tgeXNotes_1').fill('Keep these Android notes')
        page.locator('#tgeXSeriesSearch_1').fill('Metal Slug')
        page.locator('#tgeXSeriesMatches_1').get_by_role('button',name='Metal Slug',exact=True).click()
        page.locator('#tgeXSeriesSearch_1').fill('no matching series test')
        assert page.locator('#tgeXSeries_1').input_value() == ''
        page.locator('#tgeXSeriesMatches_1').get_by_role('button',name='— No series —',exact=True).click()
        assert page.locator('#tgeXSeriesSearch_1').input_value() == ''
        page.locator('#tgeXSeriesSearch_1').fill('Metal Slug')
        page.locator('#tgeXSeriesMatches_1').get_by_role('button',name='Metal Slug',exact=True).click()

        page.locator('#tgeXArtwork_1').set_input_files({'name':'android-only.png','mimeType':'image/png','buffer':solid_png((0,0,255),300,200)})
        android.uncheck()
        assert page.locator('#tgeXDraft').is_disabled() and page.locator('#tgeXPublish').is_disabled()
        assert 'No categories selected' in page.locator('#tgeXSelectionHint').inner_text()
        primary.check()
        assert page.locator('#tgeXTitle').is_visible()
        assert page.locator('#tgeXNotes').input_value() == 'Do not publish this PC entry'
        assert page.locator('#tgeXArtwork').evaluate('(el)=>el.files[0].name') == 'excluded.png'
        # Invalid data on the excluded primary must not block Android.
        page.locator('#tgeXProject').fill('')
        android.check()
        primary.uncheck()
        assert page.locator('#tgeXTitle_1').input_value() == 'Android Only Test for Android (edited)'
        assert page.locator('#tgeXNotes_1').input_value() == 'Keep these Android notes'
        assert page.locator('#tgeXSeries_1').input_value() == 'Metal Slug'
        assert page.locator('#tgeXArtwork_1').evaluate('(el)=>el.files[0].name') == 'android-only.png'
        page.locator('#tgeXPublish' if live else '#tgeXDraft').click()
        expected='Published to GitHub: Android Only Test for Android (edited)' if live else 'Saved one local draft'
        page.wait_for_function("document.getElementById('tgeXActionStatus').textContent.includes("+repr(expected)+")")
        result=page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.filter(g=>g.link==='https://github.com/test/android-only-fixture')")
        assert len(result)==1 and result[0]['category']=='android-ports'
        assert result[0]['notes']=='Keep these Android notes' and result[0]['image']
        assert result[0]['series']=='Metal Slug'
        assert len(writes)==4*int(live)
        if live:
            assert writes[-1]['record']['category']=='android-ports'
            assert writes[-1]['record']['title']=='Android Only Test for Android (edited)'
        # JRPG is an alias of the existing RPG genre, not a second genre.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill('''⚔️ FINAL FANTASY XIII-2 — Nintendo Switch 2 Recompilation v1.0 is out now, with early testing achieving 60 FPS!
Developed by wesleyxdz, this unofficial console-to-console port of Square Enix's 2011 Xbox 360 JRPG combines recomp-nx's FNXF XIII-2 static recompilation with RAMIEL's Gungnir Switch 2 compatibility layer.
💻 Available natively for:
🔹 Nintendo Switch 2 (build from source)
🚧 Experimental first release.
💻 SOURCE CODE:
🔗 https://github.com/wesleyxdz/ffxiii-2-switch2''')
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXTitle').input_value() == 'Final Fantasy XIII-2 Nintendo Switch 2 Port'
        assert page.locator('#tgeXCategory').input_value() == 'console-ports'
        assert page.locator('#tgeXGenre').input_value() == 'rpg'
        assert page.locator('#tgeXGenre option:checked').text_content() == 'RPG'
        assert page.locator('#tgeXGenre2').input_value() == ''
        assert page.locator('#tgeXSelectionCount').inner_text() == 'Entries to import (1 selected)'
        assert len(writes)==4*int(live)
        # Source-level reconstruction is recognised even without the literal
        # words decompilation/recompilation in the headline or introduction.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill('''💥 METAL SLUG 2 — MS2EX v0.2.0 is out now, bringing the arcade classic natively to PC with widescreen support, up to 240Hz, online co-op and optional slowdown removal!
Developed by Andreas711, this unofficial source-level reconstruction of SNK's 1998 Neo Geo arcade run & gun game translates the original 68000 game code and Z80 sound driver into portable C++20, without CPU emulation.
⚠️ Linux and macOS builds remain untested.
💻 Available natively for:
🔹 Windows 10/11 (64-bit)
💻 SOURCE CODE:
🔗 https://github.com/Andreas711/MS2EX''')
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXTitle').input_value() == 'Metal Slug 2 PC Port'
        assert page.locator('#tgeXCategory').input_value() == 'decompilations-recompilations'
        assert page.locator('#tgeXPlatform').input_value() == 'Neo Geo'
        assert page.locator('#tgeXGenre').input_value() == 'run-and-gun'
        assert page.locator('#tgeXPlatforms input:checked').count() == 1
        assert page.locator('#tgeXPlatforms input[value="Windows"]').is_checked()
        assert page.locator('#tgeXSelectionCount').inner_text() == 'Entries to import (1 selected)'
        assert len(writes)==4*int(live)
        # Emulator host is detected from the generic availability heading,
        # but the native-only fields are not shown for Console To PC Ports.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill("""⚔️ GHOST OF YŌTEI — Unofficial PC Port v0.5.1 is now available!
Developed by alielmorsy, this experimental PC port of Sucker Punch Productions' 2025 PlayStation 5 open-world action-adventure game utilises a customised version of the KytyPS5 emulator rather than native recompilation.
💻 Available for:
🔹 Windows (64-bit)
💻 SOURCE CODE:
🔗 https://github.com/alielmorsy/yotei-port""")
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXTitle').input_value() == 'Ghost of Yōtei PC Port'
        assert page.locator('#tgeXCategory').input_value() == 'console-to-pc-port'
        assert page.locator('#tgeXHostHint').is_visible()
        assert 'Windows' in page.locator('#tgeXHostHint').inner_text()
        assert page.locator('#tgeXPlatformField').is_hidden()
        assert page.locator('#tgeXReleaseField').is_hidden()
        assert page.locator('#tgeXPlatforms input:checked').count() == 0
        # A real recompilation with the same generic heading selects Windows.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill("""🎮 TEST NATIVE GAME — Static Recompilation v1.0.
Developed as a static recompilation of the N64 platforming game.
💻 Available for:
🔹 Windows (64-bit)
🔹 Linux (planned)
🔹 macOS (experimental)
💻 SOURCE CODE:
🔗 https://github.com/example/native-game""")
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXCategory').input_value() == 'decompilations-recompilations'
        assert page.locator('#tgeXReleaseField').is_visible()
        assert page.locator('#tgeXHostHint').is_hidden()
        assert page.locator('#tgeXPlatforms input[value="Windows"]').is_checked()
        assert page.locator('#tgeXPlatforms input:checked').count() == 1
        assert 'macOS' in page.locator('#tgeXCaveat').inner_text()
        assert len(writes)==4*int(live)
        # Panzer Dragoon Orta: bare genre noun and both independent cards.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill("""🐉 PANZER DRAGOON ORTA — ReplicantDragoon Recompilation v1.1.4 brings the original Xbox classic to modern hardware with 60 FPS gameplay!
Developed by DanimanX, this unofficial static recompilation of Smilebit and SEGA's 2002 Xbox rail shooter is powered by xboxrecomp and the ProjectTenshin runtime.
💻 Available natively for:
🔹 Windows
🔹 macOS (Apple Silicon)
🔹 Linux (x86-64 & ARM64)
🔹 Android (ARM64, local compilation required)
🧪 Nintendo Switch homebrew builds are also available, but full gameplay has not been verified.
💻 SOURCE CODE:
🔗 https://github.com/DanimanX/ReplicantDragoon""")
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXTitle').input_value() == 'Panzer Dragoon Orta Recompilation'
        assert page.locator('#tgeXGenre').input_value() == 'rail-shooter'
        assert page.locator('#tgeXGenre option:checked').text_content() == 'Rail Shooter'
        assert page.locator('#tgeXGenre2').input_value() == ''
        assert page.locator('#tgeXSelectionCount').inner_text() == 'Entries to import (2 selected)'
        assert page.locator('#tgeXCategory_1').input_value() == 'android-ports'
        assert page.locator('#tgeXGenre_1').input_value() == 'rail-shooter'
        assert page.locator('#tgeXGenre2_1').input_value() == ''
        assert page.locator('#tgeXSeries').input_value() == 'Panzer Dragoon'
        assert page.locator('#tgeXSeries_1').input_value() == 'Panzer Dragoon'
        assert 'automatically selected: Panzer Dragoon' in page.locator('#tgeXSeriesHint').inner_text()
        # A manual clear of the second category must not alter the first.
        page.locator('#tgeXNext').click()
        page.locator('#tgeXSeriesSearch_1').focus()
        page.locator('#tgeXSeriesMatches_1').get_by_role('button',name='— No series —',exact=True).click()
        assert page.locator('#tgeXSeries_1').input_value() == ''
        page.locator('#tgeXPrev').click()
        assert page.locator('#tgeXSeries').input_value() == 'Panzer Dragoon'
        assert len(writes)==4*int(live)
        # Open-source engine reimplementation with a published but
        # developer-untested Android build: two cards, not a playable claim.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill("""⚔️ FINAL FANTASY VI PIXEL REMASTER — FFPR-ReIMPed v0.9.1 rebuilds the classic RPG for PC, Android and low-powered Linux handhelds!
Developed by typing-cat, this unofficial engine reimplementation of Square Enix's 2022 Pixel Remaster is written in Rust.
💻 Native builds available for:
🔹 Windows
🔹 Linux (x86-64)
🔹 Linux (ARM64)
🔹 Android
⚠️ Windows, Android and ARM64 builds have not yet been tested by the developer.
💿 Requires your own Steam copy of Final Fantasy VI Pixel Remaster.
💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/typing-cat/FFPR-ReIMPed/
📦 FREE DOWNLOAD v0.9.1:
🔗 https://github.com/typing-cat/FFPR-ReIMPed/releases/tag/v0.9.1""")
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXSelectionCount').inner_text() == 'Entries to import (2 selected)'
        assert page.locator('#tgeXCategory').input_value() == 'open-source'
        assert page.locator('#tgeXTitle').input_value() == 'Final Fantasy VI Pixel Remaster'
        assert page.locator('#tgeXGenre').input_value() == 'rpg'
        assert page.locator('#tgeXPlatformField').is_hidden()
        assert page.locator('#tgeXReleaseField').is_hidden()
        assert page.locator('#tgeXBuildHint').is_hidden()
        page.locator('#tgeXNext').click()
        assert page.locator('#tgeXCategory_1').input_value() == 'android-ports'
        assert page.locator('#tgeXTitle_1').input_value() == 'Final Fantasy VI Pixel Remaster for Android'
        assert page.locator('#tgeXGenre_1').input_value() == 'rpg'
        assert page.locator('#tgeXPlatformField_1').is_hidden()
        assert page.locator('#tgeXReleaseField_1').is_hidden()
        assert page.locator('#tgeXBuildHint_1').is_visible()
        assert 'developer has not tested' in page.locator('#tgeXBuildHint_1').inner_text()
        assert page.locator('#tgeXProject_1').input_value() == 'https://github.com/typing-cat/FFPR-ReIMPed'
        assert len(writes)==4*int(live)
        # Project Chaldea has a reported native experimental PS5 release.
        # Preselect it for review, with the unconfirmed gameplay warning,
        # and prepare the separate console card.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        page.locator('#tgeXText').fill("""⚔️ FATE/GRAND ORDER ARCADE — Project Chaldea v0.1.0 brings the Japanese arcade game natively to PC, Steam Deck and experimentally to PS5!
Developed by Dimi-Sama, this unofficial static recompilation of the 2018 arcade action RPG translates the original executable into C.
🔥 ADDITIONAL FEATURES:
🔹 Experimental native PS5 homebrew support.
💻 Available natively for:
🔹 Windows
🔹 Linux — Including Steam Deck
🔹 PlayStation 5 — Experimental
💻 SOURCE CODE & INSTALLATION INSTRUCTIONS:
🔗 https://github.com/Dimi-Sama/Project-Chaldea
📦 FREE DOWNLOAD v0.1.0:
🔗 https://github.com/Dimi-Sama/Project-Chaldea/releases/tag/v0.1.0""")
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXSelectionCount').inner_text() == 'Entries to import (2 selected)'
        assert page.locator('#tgeXCategory').input_value() == 'decompilations-recompilations'
        assert page.locator('#tgeXTitle').input_value() == 'Fate/Grand Order Arcade Recompilation'
        assert page.locator('#tgeXPlatform').input_value() == 'Arcade'
        assert page.locator('#tgeXPlatforms input[value="Windows"]').is_checked()
        assert page.locator('#tgeXPlatforms input[value="Linux"]').is_checked()
        assert page.locator('#tgeXPlatforms input[value="PlayStation 5"]').is_checked()
        assert 'Experimental native console release selected for review: PlayStation 5' in page.locator('#tgeXCaveat').inner_text()
        assert 'gameplay is not independently confirmed' in page.locator('#tgeXCaveat').inner_text()
        assert page.locator('#tgeXBuildHint').is_hidden()
        # The reported failure: a new, unconfirmed series typed on the first
        # card must focus that field, not snap to the card heading.
        page.locator('#tgeXSeriesSearch').fill('Fate Series Fixture')
        page.locator('#tgeXNext').click()
        page.locator('#tgeXPublish' if live else '#tgeXDraft').click()
        page.locator('#tgeXSeriesSearch-error').wait_for(state='visible')
        assert page.locator('#tgeXSeriesSearch').get_attribute('aria-invalid') == 'true'
        assert page.locator('#tgeXSeriesSearch').evaluate('(el) => document.activeElement === el')
        assert 'Use new series' in page.locator('#tgeXSeriesSearch-error').inner_text()
        assert len(writes)==4*int(live)
        page.locator('#tgeXSeriesMatches').get_by_role('button',name='Use new series: Fate Series Fixture',exact=True).click()
        assert page.locator('#tgeXSeries').input_value() == 'Fate Series Fixture'
        assert page.locator('#tgeXSeriesSearch').get_attribute('aria-invalid') is None
        page.locator('#tgeXNext').click()
        page.locator('#tgeXSeriesSearch_1').fill('Fate Series Fixture')
        page.locator('#tgeXSeriesMatches_1').get_by_role('button',name='Fate Series Fixture',exact=True).click()
        assert page.locator('#tgeXSeries_1').input_value() == 'Fate Series Fixture'
        assert page.locator('#tgeXCategory_1').input_value() == 'console-ports'
        assert page.locator('#tgeXTitle_1').input_value() == 'Fate/Grand Order Arcade PlayStation 5 Port'
        assert page.locator('#tgeXPlatformField_1').is_hidden()
        assert page.locator('#tgeXReleaseField_1').is_hidden()
        assert page.locator('#tgeXBuildHint_1').is_visible()
        assert 'PlayStation 5' in page.locator('#tgeXBuildHint_1').inner_text()
        assert 'playability is not confirmed' in page.locator('#tgeXBuildHint_1').inner_text()
        assert page.locator('#tgeXProject_1').input_value() == 'https://github.com/Dimi-Sama/Project-Chaldea'
        assert len(writes)==4*int(live)
        # Reported gameplay on a Steam Deck LCD supports an explicitly
        # listed experimental native Linux release. Unverified models do
        # not invalidate a positive test of another model.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        owl = """🦉 KILLZONE SHADOW FALL — OWL PC Port v1.4.0 brings native Linux support!
Developed by Buser and based on Lesca's native PC port of Guerrilla Games' 2013 PlayStation 4 first-person shooter, OWL utilises the shadPS4 graphics core with Vulkan rendering.
💻 Available natively for:
🔹 Windows
🔹 Linux (Experimental)
🎮 Steam Deck LCD has been tested at 720p targeting 30 FPS. Steam Deck OLED remains untested.
💻 SOURCE CODE:
🔗 https://github.com/buser2/killzone-shadowfall-owl"""
        for compatible_only in (False, True):
            page.locator('#tgeXText').fill(owl.replace('targeting 30 FPS.', 'targeting 30 FPS using Proton.') if compatible_only else owl)
            page.locator('#tgeXParse').click()
            page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
            # Preserve the existing category rules. Check the native-release
            # form when the user explicitly selects Decompilations & Recompilations.
            page.locator('#tgeXCategory').select_option('decompilations-recompilations')
            assert page.locator('#tgeXReleaseField').is_visible()
            assert page.locator('#tgeXPlatforms input[value="Windows"]').is_checked()
            assert page.locator('#tgeXPlatforms input[value="Linux"]').is_checked() == (not compatible_only)
            caveat=page.locator('#tgeXCaveat').inner_text()
            assert ('Requires manual verification: Linux' if compatible_only else 'Experimental release with reported gameplay testing: Linux') in caveat
            assert len(writes)==4*int(live)
            if not compatible_only:
                page.locator('#tgeXClose').click()
                page.get_by_role('button',name='Import from X').click()
        # Original platform can be inferred from a directional headline or
        # an inline original-game file requirement, independently.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        koppile = """🌱 PIKMIN 3 DELUXE — Koppile Recompilation v0.1.2 brings the Nintendo Switch adventure natively to PC with enhanced graphics!
Developed by Dvrkie13, this unofficial static recompilation of Nintendo's 2020 real-time strategy game translates the original ARM code into C.
✅ NATIVE RECOMPILATION — Play directly on Windows without requiring a traditional Nintendo Switch emulator.
💻 Available natively for:
🔹 Windows
⚠️ An early playable release with some remaining bugs. Your own legally obtained Nintendo Switch game files, update 1.1.3 and console keys are required.
💻 SOURCE CODE:
🔗 https://github.com/Dvrkie13/Koppile"""
        for i, post in enumerate((koppile, koppile.replace('the Nintendo Switch adventure', 'the adventure'), koppile.replace('Your own legally obtained Nintendo Switch game files, update 1.1.3 and console keys are required.', ''))):
            if i:
                page.locator('#tgeXClose').click()
                page.get_by_role('button',name='Import from X').click()
            page.locator('#tgeXText').fill(post)
            page.locator('#tgeXParse').click()
            page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
            assert page.locator('#tgeXTitle').input_value() == 'Pikmin 3 Deluxe Recompilation'
            assert page.locator('#tgeXCategory').input_value() == 'decompilations-recompilations'
            assert page.locator('#tgeXPlatform').input_value() == 'Nintendo Switch'
            assert page.locator('#tgeXGenre').input_value() == 'real-time-strategy'
            assert page.locator('#tgeXPlatforms input[value="Windows"]').is_checked()
            assert page.locator('#tgeXPlatforms input:checked').count() == 1
            assert page.locator('#tgeXSeries').input_value() == 'Pikmin'
            assert len(writes)==4*int(live)
        # Fresh conflicting series data must pause the import for review,
        # not silently retain or replace a formerly automatic assignment.
        latest[11]['series']='Pikmin Other Series'
        latest[12]['series']='Pikmin Different Series'
        page.locator('#tgeXDraft').click()
        page.wait_for_function("document.getElementById('tgeXActionStatus').textContent.includes('Existing series assignments have changed')")
        assert page.locator('#tgeXSeries').input_value() == ''
        assert 'Multiple possible series' in page.locator('#tgeXSeriesHint').inner_text()
        result=page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')||'{}').games||[]")
        assert not any(g.get('link')=='https://github.com/Dvrkie13/Koppile' for g in result)
        assert len(writes)==4*int(live)
        # Android-only static recompilations are Android Ports, not two
        # records. Negated emulator requirements are not compatibility flags.
        page.locator('#tgeXClose').click()
        page.get_by_role('button',name='Import from X').click()
        bioshock = """🌊 BIOSHOCK TRILOGY — BioShock ∞ v0.4 brings all three BioShock games natively to Android through a single application!
Developed by loneskiii, this unofficial Android recompilation project utilises nx2android and nxnative technology to adapt the Nintendo Switch releases for ARM64 Android devices, with shaders translated to Vulkan.
✅ NATIVE ANDROID EXECUTION — Builds playable versions directly on your device without requiring a traditional Nintendo Switch emulator.
💻 Available natively for:
🔹 Android
⚠️ Early release requiring Android 12 or newer and your own Nintendo Switch game files. All three games have been tested on the Retroid Pocket 6, but other devices and complete playthroughs remain untested.
💻 SOURCE CODE:
https://github.com/loneskiii/bioshock-infinity"""
        page.locator('#tgeXText').fill(bioshock)
        page.locator('#tgeXParse').click()
        page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
        assert page.locator('#tgeXSelectionCount').inner_text() == 'Entries to import (1 selected)'
        assert page.locator('#tgeXCategory').input_value() == 'android-ports'
        assert page.locator('#tgeXTitle').input_value() == 'Bioshock Trilogy for Android'
        assert page.locator('#tgeXGenre').input_value() == 'first-person-shooter'
        assert page.locator('#tgeXGenre2').input_value() == ''
        assert 'existing catalogue entries' in page.locator('#tgeXGenreHint').inner_text()
        assert page.locator('#tgeXGenreHint').is_visible()
        page.locator('#tgeXGenre').select_option('racing')
        assert page.locator('#tgeXGenreHint').is_hidden()
        assert page.locator('#tgeXGenre').input_value() == 'racing'
        assert page.locator('#tgeXPlatformField').is_hidden()
        assert page.locator('#tgeXReleaseField').is_hidden()
        assert page.locator('#tgeXCollectionField').is_hidden()
        assert len(writes)==4*int(live)
        assert not errors, errors
        print(('Production publishing (mocked)' if live else 'Preview draft')+': passed extraction, duplicate blocking, and save')
        page.close()
    browser.close()
