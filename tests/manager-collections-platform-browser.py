"""Mobile Manager collections and custom Original Platform regression; no real writes."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
manager = root / 'static/admin/game-manager'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 380, 'height': 850}, has_touch=True, is_mobile=True)
    hostname = 'www.thegamingemporium.com'
    latest = [{'id': 100000+i, 'title': f'Fixture {i}', 'link': f'https://example.test/fixture/{i}'} for i in range(1000)]
    writes, errors, prompts = [], [], []
    accept = True
    new_platform = 'Custom Arcade Board'
    rejection = False

    def dialog(d):
        prompts.append(d.message)
        if d.type == 'prompt':
            d.accept(new_platform)
        elif d.type == 'confirm' and not accept:
            d.dismiss()
        else:
            d.accept()

    def route_handler(route):
        req = route.request
        if 'raw.githubusercontent.com/OldMcGroin/thegamingemporium/main/data/games.json' in req.url:
            return route.fulfill(json=latest, headers={'Access-Control-Allow-Origin': '*'})
        if 'raw.githubusercontent.com/OldMcGroin/thegamingemporium/main/data/collections.json' in req.url:
            return route.fulfill(json=[], headers={'Access-Control-Allow-Origin': '*'})
        if req.url.startswith('https://' + hostname + '/admin/game-manager/'):
            name = req.url.split('/admin/game-manager/', 1)[1].split('?', 1)[0]
            if name == 'publish':
                if req.method == 'POST':
                    body = req.post_data_json
                    writes.append(body)
                    if rejection:
                        return route.fulfill(status=409, json={'ok': False, 'message': 'Membership changed'})
                    assert body['type'] == 'collection' and body['action'] == 'delete'
                    return route.fulfill(json={'ok': True, 'unassigned': len(body['expectedGameIds'])})
                return route.fulfill(json={'ok': True, 'enabled': True, 'branch': 'main'})
            path = manager / (name or 'index.html')
            if path.is_file():
                return route.fulfill(path=path, content_type='text/html' if path.suffix=='.html' else 'application/javascript')
        return route.abort()

    page.on('dialog', dialog)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', route_handler)
    page.goto('https://' + hostname + '/admin/game-manager/')
    page.get_by_role('button', name='Import from X').wait_for()
    page.locator('#collectionsTab').click()
    assert page.locator('#collectionList .collection').count() > 5
    assert page.evaluate("""() => {
      const expected=collections.map(c=>c.name).sort((a,b)=>a.localeCompare(b,'en',{numeric:true,sensitivity:'base'}));
      return JSON.stringify(expected)===JSON.stringify([...document.querySelectorAll('#collectionList .collection b')].map(e=>e.textContent));
    }""")
    search = page.locator('#collectionSearch')
    search.fill('BLOODBORNE')
    assert page.locator('#collectionList .collection').count() == 1
    page.locator('#collectionList').get_by_role('button', name='Edit', exact=True).click()
    assert page.locator('#c_name').input_value() == 'Bloodborne'
    page.locator('#collectionDialog').get_by_role('button', name='Cancel', exact=True).click()
    search.fill('does-not-exist-fixture')
    assert page.locator('#collectionList').get_by_text('No matching collections.').is_visible()

    # Local collection deletion updates only its assigned draft and makes no network write.
    page.evaluate("""() => {
      collections.push({slug:'fixture-new-collection',name:'Fixture New Collection',enabled:true});
      games.unshift({id:990000,title:'Fixture local game',link:'https://example.test/local',collection:'fixture-new-collection'});
      games.unshift({id:990001,title:'Fixture unrelated game',link:'https://example.test/unrelated'});
      persistDrafts();renderCollections();
    }""")
    search.fill('fixture new')
    page.locator('#collectionList').get_by_role('button', name='Delete Collection').click()
    assert not writes
    assert page.evaluate("games.find(g=>g.id===990000).collection === ''")
    assert page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.some(g=>g.id===990001)")
    assert page.evaluate("!JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).collections.some(c=>c.slug==='fixture-new-collection')")

    search.fill('bloodborne')
    remove = page.locator('#collectionList').get_by_role('button', name='Delete Collection')
    accept = False
    remove.click()
    assert not writes and page.locator('#collectionList .collection').count() == 1
    accept = True
    expected = page.evaluate("baseline.filter(g=>g.collection==='bloodborne').map(g=>g.id)")
    original = page.evaluate("structuredClone(baselineCollections.find(c=>c.slug==='bloodborne'))")
    # Block unpublished member edits rather than losing them.
    page.evaluate("""() => {const i=games.findIndex(g=>g.collection==='bloodborne');
      games[i]={...games[i],notes:'UNSAVED EDIT'};persistDrafts();}""")
    remove.click()
    assert not writes and 'local drafts' in prompts[-1]
    page.evaluate("""() => {const i=games.findIndex(g=>g.collection==='bloodborne'&&g.notes==='UNSAVED EDIT');
      games[i]={...baseline.find(g=>g.id===games[i].id)};persistDrafts();}""")
    rejection = True
    with page.expect_response(lambda r: r.request.method == 'POST' and r.url.endswith('/publish')):
        remove.click()
    expect(remove).to_be_enabled()
    assert len(writes)==1 and page.locator('#collectionList .collection').count()==1
    assert 'Membership changed' in prompts[-1]
    rejection = False
    with page.expect_response(lambda r: r.request.method == 'POST' and r.url.endswith('/publish')):
        remove.click()
    page.locator('#collectionList').get_by_text('No matching collections.').wait_for()
    assert len(writes)==2 and writes[-1]['before']==original and writes[-1]['expectedGameIds']==expected
    assert page.locator('#collectionList').get_by_text('No matching collections.').is_visible()
    assert page.evaluate("!baselineCollections.some(c=>c.slug==='bloodborne') && !collections.some(c=>c.slug==='bloodborne')")
    assert page.evaluate("(ids)=>ids.every(id=>games.some(g=>g.id===id&&g.collection==='')&&baseline.some(g=>g.id===id&&g.collection===''))", expected)
    assert page.evaluate("JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.some(g=>g.id===990001)")

    # Original platform entry accepts a typed custom value, avoids case duplicates,
    # and saves the chosen value as part of the ordinary imported draft.
    page.get_by_role('button', name='Import from X').click()
    page.locator('#tgeXText').fill("""CUSTOM PLATFORM FIXTURE — Native PC port of a decompiled Sega Saturn action game.
Developed as a native PC port of the Sega Saturn game.
🎮 GAME DETAILS:
🔹 Project type: Decompilation and native port
🔹 Category: Decompilations & Recompilations
🔹 Original platform: Sega Saturn
🔹 Genre: Action
💻 Available natively for:
🔹 Windows
🔗 https://github.com/test/custom-platform-fixture""")
    page.locator('#tgeXParse').click()
    page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Fields extracted')")
    page.locator('#tgeXNewPlatform').click()
    assert page.locator('#tgeXPlatform').input_value() == new_platform
    new_platform = 'custom arcade board'
    page.locator('#tgeXNewPlatform').click()
    assert page.locator('#tgeXPlatform').input_value() == 'Custom Arcade Board'
    assert page.locator('#tgeXPlatform option[value="Custom Arcade Board"]').count() == 1
    page.locator('#tgeXDraft').click()
    page.wait_for_function("document.getElementById('tgeXStatus').textContent.includes('Saved one local draft')")
    assert page.evaluate("""() => JSON.parse(localStorage.getItem('tge_manager_stage1_drafts')).games.find(g=>g.link==='https://github.com/test/custom-platform-fixture').platform""") == 'Custom Arcade Board'
    assert not errors, errors
    assert len(writes) == 2
    browser.close()
    print('Mobile collections and custom original platform regression passed.')
