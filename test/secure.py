"""Temporary TLS listener with the production request handler, no WhatsApp traffic."""
import os, tempfile, datetime, subprocess
from urllib.parse import urlparse,parse_qs
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import hashes, serialization
from browser import root, launch, sync_playwright, expect, output

def certificate(temp):
    k=ec.generate_private_key(ec.SECP256R1())
    name=x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME,'localhost')])
    now=datetime.datetime.now(datetime.timezone.utc)
    cert=(x509.CertificateBuilder().issuer_name(name).subject_name(name).serial_number(x509.random_serial_number())
        .public_key(k.public_key()).not_valid_before(now-datetime.timedelta(minutes=1))
        .not_valid_after(now+datetime.timedelta(hours=1))
        .add_extension(x509.SubjectAlternativeName([x509.DNSName('localhost')]),False).sign(k,hashes.SHA256()))
    (temp/'cert.pem').write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    (temp/'key.pem').write_bytes(k.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))

listener="""
import {makeServer} from './server.mjs'
import {createServer} from 'node:https'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
let app
const read=name=>readFileSync(join(process.env.TLS_DIR,name+'.pem'))
const tls=createServer({cert:read('cert'),key:read('key')},(req,res)=>app.emit('request',req,res))
tls.listen(0,'127.0.0.1',()=>{
 const origin='https://127.0.0.1:'+tls.address().port
 app=makeServer({dbFile:':memory:',origin})
 console.log(origin)
})
"""
def test(b,url):
    tab=b.new_page(ignore_https_errors=True)
    outbound=[]
    tab.on('request',lambda req:outbound.append(req.url) if not req.url.startswith((url+'/','data:','blob:')) else None)
    res=tab.goto(url)
    assert 'strict-transport-security' in res.headers
    print('Native vision model availability:',tab.evaluate("""async()=>window.LanguageModel ?
       await LanguageModel.availability({expectedInputs:[{type:'text',languages:['en']},{type:'image'}],expectedOutputs:[{type:'text',languages:['en']}]}) : 'absent'"""),flush=True)
    tab.get_by_text('Create delivery card',exact=True).click()
    tab.get_by_text('Paste text',exact=True).click()
    tab.locator('textarea').fill('AWB: 2223344556\nCOD: 699')
    tab.get_by_text('Confirm order',exact=True).click()
    tab.get_by_text('Create private link',exact=True).click()
    link=tab.get_by_label('Delivery link').input_value()
    target=urlparse(tab.get_by_text('WhatsApp',exact=True).get_attribute('href'))
    assert target.scheme=='https' and target.netloc=='wa.me' and parse_qs(target.query)['text'][0].endswith(link)
    assert not outbound
    phone=b.new_page(ignore_https_errors=True,viewport={'width':360,'height':800})
    phone.goto(link)
    expect(phone.locator('.record')).to_have_count(1)
    phone.get_by_label('Parcel label image').set_input_files(root/'public/samples/label1.png')
    expect(phone.locator('.barcode')).to_contain_text('7294815639',timeout=50000)
    phone.get_by_role('button',name='Use label details').click()
    phone.get_by_role('button',name='Edit label',exact=True).click()
    phone.get_by_label('Tracking ID / AWB').fill('7294815638')
    expect(phone.locator('dialog').get_by_role('alert')).to_be_visible()
    phone.get_by_label('Read Hindi text too').check()
    expect(phone.locator('.barcode')).to_contain_text('7294815639',timeout=50000)
    expect(phone.get_by_label('Tracking ID / AWB')).to_have_value('7294815639')
    phone.keyboard.press('Escape')
    phone.get_by_role('button',name='Remove label').click()
    doc=phone.evaluate("""async()=>{
      document.querySelector('.language').click()
      await document.fonts.load('600 48px "Noto Sans Devanagari Variable"','डिलीवरी पर भुगतान')
      const c=document.createElement('canvas')
      c.width=1250;c.height=470
      const ctx=c.getContext('2d')
      ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
      ctx.fillStyle='black';ctx.font='600 48px "Noto Sans Devanagari Variable",sans-serif'
      ctx.fillText('AWB: 2223344556',80,125)
      ctx.fillText('डिलीवरी पर भुगतान 699',80,260)
      return c.toDataURL().split(',')[1]
    }""")
    import base64
    phone.get_by_label('Parcel label image').set_input_files({'name':'Hindi.png','mimeType':'image/png','buffer':base64.b64decode(doc)})
    expect(phone.locator('.fields')).to_be_visible(timeout=55000)
    assert phone.locator('.fields input,.fields select').evaluate_all('els=>els.map(e=>e.value)')==['2223344556','','cod','699']
    print('Hindi OCR and payable amount passed',flush=True)
    phone.screenshot(path=output/'hindi-scan.png')
    phone.keyboard.press('Escape')
    phone.goto(link.rsplit('.',1)[0]+'.'+'A'*43)
    expect(phone.get_by_text('This link is unavailable',exact=False)).to_be_visible()
    print('HTTPS sharing link, separate recipient, barcode and Hindi model loading, invalid key passed')
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as temp:
        certificate(Path(temp))
        server=subprocess.Popen(['node','--input-type=module','-e',listener],env={**os.environ,'TLS_DIR':temp},stdout=subprocess.PIPE,text=True,cwd=root)
        try:
            url=server.stdout.readline().strip()
            with sync_playwright() as p:
                b=launch(p)
                try:test(b,url)
                finally:b.close()
        finally:
            server.terminate()
            server.wait(timeout=8)
