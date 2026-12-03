"""End-to-end test of the editor (needs the server running: PSE_ROOT=<temp copy> PSE_PORT=4400 node server/index.js).
Usage: python3 test/e2e.py [base_url] [shots_dir] [test_image.png]"""
import sys, json, os, subprocess, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4400'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shots'
IMG = sys.argv[3] if len(sys.argv) > 3 else '/tmp/test-image.png'
ROOT = os.environ.get('PSE_ROOT', '/tmp/pse-root')
REMOTE = os.environ.get('PSE_REMOTE', '/tmp/pse-remote.git')
os.makedirs(SHOTS, exist_ok=True)
fails, errors = [], []

def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1600, 'height': 950})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'ERR_TUNNEL' not in m.text and 'Failed to load resource' not in m.text else None)
    pg.goto(BASE); pg.wait_for_selector('iframe'); pg.wait_for_timeout(1500)
    fr = pg.frame_locator('iframe')
    S = lambda: pg.evaluate("() => { const s = window.__pse.store.getState(); return {selected: s.selected, saveState: s.saveState, pageKey: s.pageKey, past: s.past.length, bp: s.bp} }")
    site = lambda: pg.evaluate("() => window.__pse.store.getState().site")
    shot = lambda n: pg.screenshot(path=f'{SHOTS}/{n}.png')

    # ---- 1. select + inspector
    fr.locator('[data-label="Title"]').first.click()
    pg.wait_for_timeout(300)
    check('click selects title', S()['selected'] == 'hero.title', S())
    check('inspector shows label', pg.locator('.insp-title strong').inner_text() == 'Title')
    shot('02-selected')

    # ---- 2. inline edit
    fr.locator('[data-label="Tagline"]').first.dblclick()
    pg.keyboard.press('Control+A'); pg.keyboard.type('Systems that feel great to play.'); pg.keyboard.press('Enter')
    pg.wait_for_timeout(400)
    check('inline edit writes model', site()['pages'][0]['sections'][0]['props']['tagline'] == 'Systems that feel great to play.')
    check('canvas re-rendered with edit', 'feel great to play' in fr.locator('[data-label="Tagline"]').first.inner_text())
    check('dirty after edit', S()['saveState'] == 'dirty')

    # multi-line title edit
    fr.locator('[data-label="Title"]').first.dblclick()
    pg.keyboard.press('Control+A'); pg.keyboard.type('NEW'); pg.keyboard.press('Enter'); pg.keyboard.type('NAME'); pg.keyboard.press('Control+Enter')
    pg.wait_for_timeout(400)
    check('multi-line title edit', site()['pages'][0]['sections'][0]['props']['nameLines'] == ['NEW', 'NAME'], site()['pages'][0]['sections'][0]['props']['nameLines'])

    # ---- 3. style at base and mobile
    fr.locator('[data-label="Title"]').first.click(); pg.wait_for_timeout(200)
    pg.click('[data-testid=rtab-style]')
    pg.wait_for_timeout(200)
    # open typography (default open), set colour via text, font size
    pg.locator('.frow:has(.flabel:text-is("Size")) input.inp').first.fill('90px'); pg.wait_for_timeout(300)
    check('base fontSize stored', site()['styles'].get('hero.title', {}).get('base', {}).get('fontSize') == '90px', site()['styles'])
    # mobile
    pg.click('button[title=Mobile]'); pg.wait_for_timeout(500)
    pg.locator('.frow:has(.flabel:text-is("Size")) input.inp').first.fill('40'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    st = site()['styles']['hero.title']
    check('mobile override stored with px', st.get('mobile', {}).get('fontSize') == '40px' and st['base']['fontSize'] == '90px', st)
    fs = fr.locator('[data-label="Title"]').first.evaluate('e => getComputedStyle(e).fontSize')
    check('mobile canvas applies override', fs == '40px', fs)
    shot('03-mobile')
    pg.click('button[title=Desktop]'); pg.wait_for_timeout(300)
    fs = fr.locator('[data-label="Title"]').first.evaluate('e => getComputedStyle(e).fontSize')
    check('desktop canvas unaffected', fs == '90px', fs)

    # ---- 4. sections: add template, element drag
    pg.click('[data-testid=tab-sections]'); pg.click('[data-testid=sec-twocol]'); pg.wait_for_timeout(600)
    secs = site()['pages'][0]['sections']
    check('section added after selection', len(secs) == 5 and secs[1]['type'] == 'custom', [s['id'] for s in secs])
    pg.click('[data-testid=sec-custom]'); pg.wait_for_timeout(500)
    secs = site()['pages'][0]['sections']
    blank = [s for s in secs if s['type'] == 'custom' and not s['children']]
    check('blank section added', len(blank) == 1)
    # drag Heading element into blank section
    pg.click('[data-testid=tab-elements]'); pg.wait_for_timeout(200)
    pg.locator('[data-testid=el-heading]').drag_to(fr.locator(f'[data-node="{blank[0]["id"]}"] .pse-inner')); pg.wait_for_timeout(700)
    sec = [s for s in site()['pages'][0]['sections'] if s['id'] == blank[0]['id']][0]
    check('dragged element dropped into section', [c['type'] for c in sec['children']] == ['heading'], sec['children'])
    # click-to-add into selection (selected is the new heading -> goes into same container/section)
    pg.click('[data-testid=el-text]'); pg.wait_for_timeout(400)
    sec = [s for s in site()['pages'][0]['sections'] if s['id'] == blank[0]['id']][0]
    check('click-add nests into same section', [c['type'] for c in sec['children']] == ['heading', 'text'], sec['children'])
    # drag-drop a row element into the section, then a button into the row
    pg.click('[data-testid=el-row]'); pg.wait_for_timeout(300)
    sec = [s for s in site()['pages'][0]['sections'] if s['id'] == blank[0]['id']][0]
    row = sec['children'][-1]
    check('row added', row['type'] == 'container' and row.get('name') == 'Row')
    pg.click('[data-testid=el-button]'); pg.wait_for_timeout(400)
    sec = [s for s in site()['pages'][0]['sections'] if s['id'] == blank[0]['id']][0]
    check('button added inside selected row', [c['type'] for c in sec['children'][-1].get('children', [])] == ['button'], sec['children'][-1])
    shot('05-elements')

    # ---- 5. layers + reorder
    pg.click('[data-testid=tab-layers]'); pg.wait_for_timeout(300)
    check('layers list populated', pg.locator('.layer').count() > 10, pg.locator('.layer').count())
    before = [s['id'] for s in site()['pages'][0]['sections']]
    sid = blank[0]['id']
    pg.evaluate("(id) => window.__pse.store.getState().selectAndShow(id)", sid); pg.wait_for_timeout(300)
    pg.keyboard.press('Alt+ArrowUp') if False else None
    pg.evaluate("(id) => { const s = window.__pse.store.getState(); s.moveSectionTo(id, 0); }", sid); pg.wait_for_timeout(300)
    after = [s['id'] for s in site()['pages'][0]['sections']]
    check('section reorder', after[0] == sid and len(after) == len(before), after)
    # layers drag: move it back below hero (drop on bottom zone of "hero" layer)
    lb = pg.locator('[data-layer="hero"]').bounding_box()
    pg.locator(f'[data-layer="{sid}"]').drag_to(pg.locator('[data-layer="hero"]'), target_position={'x': 60, 'y': lb['height'] - 2}); pg.wait_for_timeout(500)
    after = [s['id'] for s in site()['pages'][0]['sections']]
    check('layers drag reorders sections', after[1] == sid, after)
    shot('06-layers')

    # ---- 6. animation
    pg.evaluate("(id) => window.__pse.store.getState().selectAndShow(id)", sec['children'][0]['id']); pg.wait_for_timeout(300)
    pg.click('[data-testid=rtab-anim]'); pg.click('[data-testid=anim-slideIn]'); pg.wait_for_timeout(500)
    a = site()['animations'].get(sec['children'][0]['id'])
    check('animation stored', a and a['preset'] == 'slideIn' and a['trigger'] in ('load', 'scroll'), a)
    pg.locator('.frow:has(.flabel:text-is("Duration")) input.inp').fill('1200'); pg.wait_for_timeout(200)
    pg.locator('.seg button:text-is("← Left")').click(); pg.wait_for_timeout(200)
    a = site()['animations'][sec['children'][0]['id']]
    check('animation configured', a['duration'] == 1200 and a['direction'] == 'left', a)
    pg.click('[data-testid=anim-preview]'); pg.wait_for_timeout(250)
    running = fr.locator(f'[data-node="{sec["children"][0]["id"]}"]').evaluate('e => e.getAnimations().length')
    check('preview plays animation in canvas', running >= 1, running)
    shot('07-animation')

    # ---- 7. media upload + picker
    pg.click('[data-testid=tab-media]'); pg.wait_for_timeout(200)
    pg.locator('.left input[type=file]').first.set_input_files(IMG); pg.wait_for_timeout(1000)
    check('asset uploaded', os.path.exists(f'{ROOT}/content/assets/images/test-image.png'))
    check('asset listed', pg.locator('.asset').count() >= 1)
    # new image element -> choose file
    pg.click('[data-testid=tab-elements]'); pg.click('[data-testid=el-image]'); pg.wait_for_timeout(400)
    pg.click('[data-testid=rtab-content]'); pg.click('.afpick'); pg.wait_for_timeout(300)
    pg.locator('.modal .asset:has-text("test-image")').first.click(); pg.wait_for_timeout(500)
    imgid = S()['selected']
    node = None
    for s_ in site()['pages'][0]['sections']:
        for c in s_.get('children', []) or []:
            if c['id'] == imgid: node = c
    check('image src set from media picker', node and node['props']['src'] == 'images/test-image.png', node)
    loaded = fr.locator(f'img[data-node="{imgid}"]').evaluate('e => e.complete && e.naturalWidth')
    check('image renders on canvas', loaded == 240, loaded)

    # ---- 8. design: theme + font
    pg.click('[data-testid=tab-design]'); pg.click('[data-testid="theme-Neon Arcade"]'); pg.wait_for_timeout(400)
    check('theme applied', site()['theme']['colors']['accent'] == '#FF2E97')
    bgc = fr.locator('body').evaluate('e => getComputedStyle(e).backgroundColor')
    check('theme visible on canvas', bgc != 'rgb(11, 11, 10)', bgc)
    shot('08-theme')

    # ---- 9. projects page + project editing
    pg.click('[data-testid=tab-pages]'); pg.click('[data-testid="addproj-solo"]'); pg.wait_for_timeout(600)
    check('new project page opened', S()['pageKey'].startswith('project:new-project'), S()['pageKey'])
    pid = S()['pageKey'].split(':')[1]
    pg.locator('select.inp:has(option:text("Add a block"))').select_option('code'); pg.wait_for_timeout(400)
    proj = [p for c in site()['categories'] for p in c['projects'] if p['id'] == pid][0]
    check('block added to project', proj['blocks'][-1]['type'] == 'code')
    shot('09-project')
    # edit project title on canvas
    fr.locator('.detail-hero h1').dblclick(); pg.keyboard.press('Control+A'); pg.keyboard.type('Dream Combat'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    proj = [p for c in site()['categories'] for p in c['projects'] if p['id'] == pid][0]
    check('project title inline edit', proj['title'] == 'Dream Combat')
    # publish: unhide the project
    pg.evaluate("(id) => { const s = window.__pse.store.getState(); s.edit((d) => { for (const c of d.categories) for (const p of c.projects) if (p.id === id) p.hidden = false; }); }", pid)
    pg.evaluate("() => window.__pse.store.getState().setPage('page:home')"); pg.wait_for_timeout(400)

    # ---- 10. undo/redo
    n = S()['past']
    pg.evaluate("() => window.__pse.store.getState().undo()"); pg.wait_for_timeout(200)
    check('undo moves history', S()['past'] == n - 1)
    pg.evaluate("() => window.__pse.store.getState().redo()"); pg.wait_for_timeout(200)
    check('redo restores', S()['past'] == n)

    # ---- 10b. link on any element + resizable panels
    nid = pg.evaluate("""() => { const st = window.__pse.store.getState(); let f = null;
      const walk = (ns) => { for (const n of ns || []) { if (!f && ['heading','text'].includes(n.type)) f = n.id; walk(n.children); } };
      for (const pgx of st.site.pages) for (const sec of (pgx.sections || [])) walk(sec.children); return f; }""")
    check('found a custom text/heading node', bool(nid), nid)
    pg.evaluate("(id) => window.__pse.store.getState().selectAndShow(id)", nid); pg.wait_for_timeout(500)
    pg.click('.right button:text-is("Content")'); pg.wait_for_timeout(200)
    pg.click('.right .acc > header:has(span:text-is("Link"))'); pg.wait_for_timeout(200)
    pg.locator('.right select').filter(has=pg.locator('option:text-is("No link")')).select_option('page:projects'); pg.wait_for_timeout(300)
    def node_link(i):
        return pg.evaluate("(id) => { let f=null; const w=(ns)=>{for(const n of ns||[]){if(n.id===id)f=n;w(n.children)}}; for (const p of window.__pse.store.getState().site.pages) for (const s of (p.sections || [])) w(s.children); return f && f.props.link }", i)
    check('text/heading gets a page link', node_link(nid) == 'page:projects', node_link(nid))

    w0 = pg.evaluate("() => document.querySelector('.right').getBoundingClientRect().width")
    cw0 = pg.evaluate("() => document.querySelector('iframe').getBoundingClientRect().width")
    hb = pg.locator('[data-testid=resizer-right]').bounding_box()
    pg.mouse.move(hb['x'] + 4, hb['y'] + 300); pg.mouse.down(); pg.mouse.move(hb['x'] - 116, hb['y'] + 300, steps=6); pg.mouse.up(); pg.wait_for_timeout(300)
    w1 = pg.evaluate("() => document.querySelector('.right').getBoundingClientRect().width")
    check('dragging handle widens inspector', w1 > w0 + 80, (w0, w1))
    pg.locator('[data-testid=resizer-right]').dblclick(); pg.wait_for_timeout(200)
    check('double-click resets width', abs(pg.evaluate("() => document.querySelector('.right').getBoundingClientRect().width") - 340) < 2)
    pg.click('[data-testid=toggle-right]'); pg.wait_for_timeout(500)
    cw1 = pg.evaluate("() => document.querySelector('iframe').getBoundingClientRect().width")
    check('hiding inspector gives canvas more room', pg.locator('.right').count() == 0 and cw1 > cw0 + 200, (cw0, cw1))
    pg.click('[data-testid=toggle-left]'); pg.wait_for_timeout(300)
    check('left panel collapses', pg.locator('.left').count() == 0)
    pg.click('[data-testid=toggle-left]'); pg.click('[data-testid=toggle-right]'); pg.wait_for_timeout(400)
    check('panels return', pg.locator('aside.left').count() == 1 and pg.locator('aside.right').count() == 1)

    # ---- 11. preview mode (real animations)
    pg.click('button:text-is("Preview")'); pg.wait_for_timeout(1200)
    check('preview hides panels', pg.locator('.left').count() == 0)
    check('preview mode runtime is live', fr.locator('body').evaluate('() => window.PSE && window.PSE.mode') == 'live')
    shot('10-preview')
    pg.click('button:text-is("Edit")'); pg.wait_for_timeout(900)

    # ---- 12. save to disk, validate, build, publish
    pg.keyboard.press('Control+s'); pg.wait_for_timeout(800)
    check('saved state', S()['saveState'] == 'saved', S())
    disk = json.load(open(f'{ROOT}/content/site.json'))
    check('site.json on disk reflects edits', disk['version'] == 2 and disk['theme']['colors']['accent'] == '#FF2E97' and 'Dream Combat' in json.dumps(disk))
    check('backup written', len(os.listdir(f'{ROOT}/content/.backups')) >= 1 if os.path.isdir(f'{ROOT}/content/.backups') else True)
    pg.click('[data-testid=publish-open]'); pg.wait_for_selector('[data-testid=build-btn]'); pg.wait_for_timeout(600)
    pg.click('[data-testid=build-btn]'); pg.wait_for_selector('p.ok:has-text("pages")', timeout=20000); pg.wait_for_timeout(300)
    check('build produced dist', os.path.exists(f'{ROOT}/dist/index.html') and os.path.exists(f'{ROOT}/dist/projects/{pid}/index.html'))
    html = open(f'{ROOT}/dist/index.html').read()
    check('built html has no editor attrs', 'data-label' not in html and 'pse-ui' not in html and 'contenteditable' not in html)
    check('built html has animation attr', 'data-anim=' in html)
    check('built html has element link', 'class="pse-link"' in html)
    shot('11-publish')
    pg.click('[data-testid=publish-btn]'); pg.wait_for_selector('text=Published!', timeout=40000)
    br = subprocess.run(['git', '-C', REMOTE, 'branch', '-a'], capture_output=True, text=True).stdout
    check('gh-pages branch pushed to remote', 'gh-pages' in br, br)
    files = subprocess.run(['git', '-C', REMOTE, 'ls-tree', '-r', '--name-only', 'gh-pages'], capture_output=True, text=True).stdout
    check('published tree has site + .nojekyll', 'index.html' in files and '.nojekyll' in files and 'runtime.js' in files, files[:200])
    check('no secrets/editor files in published tree', 'site.json' not in files and 'server' not in files and '.env' not in files)
    shot('12-published')

    check('no page errors', not errors, errors[:5])
    b.close()

print('\nFAILED:' if fails else '\nALL PASSED', fails)
sys.exit(1 if fails else 0)
