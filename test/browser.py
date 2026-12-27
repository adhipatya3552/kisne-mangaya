"""Run production UI in isolated browser contexts against a disposable local DB."""
import sys, os, subprocess, tempfile, re, time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]
output=root/'tmp'
output.mkdir(exist_ok=True)
def launch(p):
    chrome=os.getenv('CHROMIUM')
    if not chrome and not Path(p.chromium.executable_path).exists():
        cache=Path.home()/'AppData/Local/ms-playwright'
        chrome=next(cache.glob('chromium_headless_shell-*/chrome-headless-shell-win64/chrome-headless-shell.exe'),None)
    return p.chromium.launch(executable_path=chrome)

def with_server(fn):
    with tempfile.TemporaryDirectory() as temp:
        server=subprocess.Popen(['node','server.mjs'],cwd=root,env={**os.environ,'PORT':'0','CARD_DIR':temp,'PUBLIC_ORIGIN':''},stdout=subprocess.PIPE,text=True)
        try:
            url=server.stdout.readline().strip().split()[-1]
            if url.endswith(':0'):
                raise Exception('Need dynamic port')
            with sync_playwright() as p:
                b=launch(p)
                try:fn(b,url)
                finally:b.close()
        finally:
            server.terminate()
            server.wait(timeout=8)

def test(b,url):
    errors=[]
    def open_page(w,h):
        tab=b.new_page(viewport={'width':w,'height':h})
        tab.set_default_timeout(6000)
        tab.on('pageerror',lambda e:errors.append(str(e)))
        tab.on('console',lambda e:errors.append(e.text) if e.type=='error' and '404' not in e.text else None)
        tab.on('request',lambda req:errors.append('Third party request') if not req.url.startswith((url+'/','blob:', 'data:')) else None)
        return tab
    def shot(tab,name):
        tab.evaluate('document.fonts.ready')
        assert tab.evaluate('document.documentElement.scrollWidth<=window.innerWidth'),name
        tab.screenshot(path=output/(name+'.png'),full_page=True)
    def click(tab,text):
        tab.get_by_role('button',name=text,exact=True).click()
    tab=open_page(1366,850)
    tab.goto(url,wait_until='networkidle')
    shot(tab,'desktop')
    mob=open_page(390,844)
    mob.goto(url,wait_until='networkidle')
    shot(mob,'mobile')
    click(tab,'Try a demo')
    tab.locator('.choice').nth(1).click()
    expect(tab.locator('.demo-bar')).to_be_visible(timeout=65000)
    shot(tab,'demo')
    tab.locator('.bottom button').click()
    expect(tab.locator('.verdict h2')).to_have_text('Payment mismatch')
    shot(tab,'result')
    for summary in tab.locator('summary').all():summary.click()
    expect(tab.locator('.barcode')).to_contain_text('5248612793')
    shot(tab,'evidence')
    print('Views and demo passed',flush=True)
    for i,title in [(1,'Details match'),(3,'Payment mismatch'),(4,'Unexpected delivery'),(5,'Cannot confirm'),(6,'Payment mismatch')]:
        click(tab,'Try a demo')
        tab.locator('.choice').nth(i-1).click()
        expect(tab.locator('.demo-bar')).to_be_visible(timeout=65000)
        tab.locator('.bottom button').click()
        expect(tab.locator('.verdict h2')).to_have_text(title)
        shot(tab,'scenario'+str(i))
        print(i,title,flush=True)
    click(tab,'Create delivery card')
    assert tab.locator('.record').count()==0
    posts=[]
    tab.on('request',lambda r: posts.append(r.post_data) if r.method=='POST' else None)
    def upload(tab,field,doc,button):
        tab.get_by_label(field,exact=True).set_input_files(root/'public/samples'/doc)
        tab.get_by_role('button',name=button,exact=True).click(timeout=55000)
    upload(tab,'Order confirmation image','order1.png','Confirm order')
    click(tab,'Add another parcel')
    upload(tab,'Upload','order2.png','Confirm order')
    click(tab,'Add another parcel')
    upload(tab,'Upload','order3.png','Confirm order')
    shot(tab,'buyer')
    click(tab,'Create private link')
    link=tab.get_by_label('Delivery link').input_value()
    assert len(posts)==1 and all(x not in posts[0] for x in ['7294815639','6478392156','prepaid','data:image',link.split('.')[-1]])
    mob.goto(link)
    expect(mob.locator('.record')).to_have_count(3)
    shot(mob,'recipient')
    def receive(n,amount,title):
        upload(mob,'Parcel label image','label'+str(n)+'.png','Use label details')
        mob.get_by_label('Amount asked at the door').fill(amount)
        mob.locator('.bottom button').click()
        expect(mob.locator('.verdict h2')).to_have_text(title)
    receive(1,'699','Details match')
    shot(mob,'matched')
    mob.evaluate("""window.sounds=[]; const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){ this.onplaying=()=>window.sounds.push(this.src); return play.call(this) };
      Object.defineProperty(window,'speechSynthesis',{value:undefined})""")
    for lang in ['en','hi']:
        mob.locator('.read').click()
        mob.wait_for_function("lang=>sounds.some(s=>s.endsWith(lang+'-match.wav'))",arg=lang)
        mob.locator('.read').click()
        mob.locator('.language').click()
        if lang=='en':
            mob.set_viewport_size({'width':320,'height':680})
            shot(mob,'hindi')
    click(mob,'Mark received in this tab')
    receive(1,'699','Cannot confirm')
    shot(mob,'repeated')
    expect(mob.get_by_text('You already marked',exact=False)).to_be_visible()
    click(mob,'Check another')
    receive(3,'0','Details match')
    click(mob,'Review inputs')
    click(tab,'Revoke link')
    expect(tab.get_by_role('button',name='Create private link')).to_be_visible()
    mob.locator('.bottom button').click()
    expect(mob.get_by_text('This link is unavailable',exact=False)).to_be_visible()
    mob.reload()
    expect(mob.get_by_text('This link is unavailable',exact=False)).to_be_visible()
    print('Encrypted handoff, duplicate, audio and revocation passed',flush=True)
    mob.goto(url)
    mob.get_by_label('Parcel label image').set_input_files({'name':'bad.png','mimeType':'image/png','buffer':b'not an image'})
    expect(mob.get_by_text('Use a JPG',exact=False)).to_be_visible()
    mob.keyboard.press('Escape')
    mob.locator('.order').get_by_text('Paste text').click()
    mob.locator('textarea').fill('AWB: 1223456789\nCOD: Rs 699')
    click(mob,'Confirm order')
    mob.locator('.label').get_by_text('Enter manually').click()
    mob.get_by_label('Tracking ID / AWB').fill('1223456789')
    mob.locator('select').select_option('cod')
    mob.get_by_placeholder('0.00').fill('699')
    click(mob,'Use label details')
    mob.locator('.amount input').fill('899')
    mob.locator('.bottom button').click()
    expect(mob.locator('.verdict h2')).to_have_text('Payment mismatch')
    shot(mob,'manual')
    assert not errors,[str(e)[:220] for e in errors[:4]]
    print('Text, manual, invalid photo, privacy and responsive checks passed')

if __name__=='__main__':with_server(test)
