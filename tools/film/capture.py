"""Drive the production build over local TLS and capture every UI state the film uses.

Fictional documents only. Storage is in memory and disappears with the server.
Writes tmp/film/ui/*.png plus shots.json, which holds element positions for the camera and cursor.
"""
import json, os, subprocess, sys, tempfile
from pathlib import Path
root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / 'test'))
from browser import launch, sync_playwright, expect
from secure import certificate, listener

out = root / 'tmp/film/ui'
out.mkdir(parents=True, exist_ok=True)
shots = {}

RECT = """sel => { const r={}; for (const [k,s] of Object.entries(sel)) {
  const e=[...document.querySelectorAll(s)].filter(x=>x.getClientRects().length).at(0); if(!e) continue;
  const b=e.getBoundingClientRect(); r[k]=[b.x,b.y+scrollY,b.width,b.height].map(Math.round) } return r }"""

def shot(tab, name, full=True, **sel):
    tab.evaluate('document.fonts.ready')
    tab.mouse.move(2, 2)
    tab.wait_for_timeout(220)
    tab.screenshot(path=out / f'{name}.png', full_page=full)
    v = tab.viewport_size
    h = tab.evaluate('document.documentElement.scrollHeight') if full else v['height']
    shots[name] = {'w': v['width'], 'h': max(h, v['height']), 'at': tab.evaluate(RECT, sel)}
    print(name, shots[name], flush=True)

def click(tab, text):
    tab.get_by_role('button', name=text, exact=True).click()

def sample(tab, field, doc):
    tab.get_by_label(field, exact=True).set_input_files(root / 'public/samples' / doc)

def scroll(tab, sel, top=70):
    tab.evaluate("([s,t])=>{const e=document.querySelector(s),d=document.querySelector('dialog');d.scrollTop+=e.getBoundingClientRect().top-d.getBoundingClientRect().top-t}", [sel, top])

def film(b, url):
    ctx = dict(ignore_https_errors=True, locale='en-IN', timezone_id='Asia/Kolkata')
    tab = b.new_context(viewport={'width': 1280, 'height': 800}, device_scale_factor=2, **ctx).new_page()
    tab.set_default_timeout(55000)
    tab.goto(url, wait_until='networkidle')
    shot(tab, 'd-home', create='.tabs button:nth-child(2)')
    click(tab, 'Create delivery card')
    shot(tab, 'd-create', drop='.drop')
    sample(tab, 'Order confirmation image', 'order1.png')
    tab.locator('dialog .loading').wait_for()
    shot(tab, 'd-scan', False, dialog='dialog')
    tab.get_by_role('button', name='Confirm order', exact=True).wait_for()
    shot(tab, 'd-read', False, dialog='dialog', image='.evidence img', m1='dialog mark:nth-of-type(1)', evidence='dialog .evidence')
    scroll(tab, 'dialog .fields', 40)
    shot(tab, 'd-fields', False, dialog='dialog', fields='.fields', confirm='dialog .primary')
    click(tab, 'Confirm order')
    shot(tab, 'd-one', add='.drop-section > .text', record='.record')
    for n in (2, 3):
        click(tab, 'Add another parcel')
        sample(tab, 'Upload', f'order{n}.png')
        click(tab, 'Confirm order')
        shot(tab, f'd-{n}', make='.bottom .primary', record=f'.record:nth-of-type({n})', section='.drop-section', panel='.panel')
    click(tab, 'Create private link')
    tab.get_by_label('Delivery link').wait_for()
    shot(tab, 'd-link', shared='.shared', link='.shared input', actions='.shared .actions', whatsapp='.shared a[href*="wa.me"]', revoke='.danger-link')
    link = tab.get_by_label('Delivery link').input_value()

    mob = b.new_context(viewport={'width': 390, 'height': 800}, device_scale_factor=3, **ctx).new_page()
    mob.set_default_timeout(55000)
    mob.goto(link)
    expect(mob.locator('.record')).to_have_count(3)
    shot(mob, 'm-card', section='.drop-section', label='.drop-section.label', photo='.label .alt button', amount='.amount')

    def take(n, tag, typed=()):
        sample(mob, 'Parcel label image', f'label{n}.png')
        if tag == 'x':
            mob.locator('dialog .loading').wait_for()
            shot(mob, 'm-scan', False)
        use = mob.get_by_role('button', name='Use label details', exact=True)
        use.wait_for()
        shot(mob, f'm-{tag}-read', False, dialog='dialog', image='.evidence img', evidence='dialog .evidence')
        if tag == 'x':
            scroll(mob, 'dialog .fields', 60)
            shot(mob, 'm-x-fields', False, use='dialog .primary', fields='.fields')
        use.click()
        shot(mob, f'm-{tag}-used', amount='.amount', check='.bottom button')
        for i in range(1, len(typed) + 1):
            mob.locator('.amount input').fill(typed[:i])
            if tag == 'x':
                shot(mob, f'm-x-type{i}', amount='.amount', check='.bottom button')
        mob.locator('.bottom button').click()
        mob.locator('.verdict').wait_for()
        shot(mob, f'm-{tag}-result', verdict='.verdict', comparison='.comparison', read='.read', asked='.comparison > div:nth-child(3)', language='.language')

    take(2, 'x', '999')
    expect(mob.locator('.verdict h2')).to_have_text('Payment mismatch')
    mob.locator('.language').click()
    shot(mob, 'm-x-hindi', verdict='.verdict', read='.read', comparison='.comparison')
    mob.evaluate("Object.defineProperty(window,'speechSynthesis',{value:undefined})")
    mob.locator('.read').click()
    shot(mob, 'm-x-play', read='.read')
    mob.locator('.language').click()
    for n, tag, asked, title in ((3, 'pre', '499', 'Payment mismatch'), (4, 'digit', '699', 'Unexpected delivery'),
                                 (5, 'torn', '699', 'Cannot confirm'), (1, 'ok', '699', 'Details match')):
        mob.get_by_role('button', name='Check another', exact=True).click()
        take(n, tag, asked)
        expect(mob.locator('.verdict h2')).to_have_text(title)
    click(tab, 'Revoke link')
    tab.get_by_role('button', name='Create private link').wait_for()
    mob.reload()
    expect(mob.get_by_text('This link is unavailable', exact=False)).to_be_visible()
    shot(mob, 'm-revoked', alert='.alert')

with tempfile.TemporaryDirectory() as d:
    certificate(Path(d))
    server = subprocess.Popen(['node', '--input-type=module', '-e', listener], cwd=root,
                              env={**os.environ, 'TLS_DIR': d}, stdout=subprocess.PIPE, text=True)
    try:
        url = server.stdout.readline().strip()
        with sync_playwright() as p:
            b = launch(p)
            try:
                film(b, url)
            finally:
                b.close()
    finally:
        server.terminate()
        server.wait(timeout=8)
(out / 'shots.json').write_text(json.dumps(shots, indent=1))
