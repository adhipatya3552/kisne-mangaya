"""Narrated walkthrough assembled from the browser tests' real UI captures."""
import json, base64, sys, wave, subprocess, math
from html import escape
from pathlib import Path
import imageio_ffmpeg
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'test'))
from browser import launch
tmp=root/'tmp'
out=root/'evidence'
out.mkdir(exist_ok=True)
titles=['Who ordered this?','One private card','Three deliveries','Read the label','Check the evidence','₹100 extra','₹0 due','One digit off','No readable ID','A match has limits','Same label twice','Listen in Hindi']
script=json.loads((root/'tools/script.json').read_text('utf8'))
ffmpeg=imageio_ffmpeg.get_ffmpeg_exe()
def data(file,typ):
    return 'data:'+typ+';base64,'+base64.b64encode(file.read_bytes()).decode()
font=data(next((root/'dist/assets').glob('plus-jakarta-sans-latin-wght*.woff2')),'font/woff2')
logo=data(root/'public/mark.svg','image/svg+xml')
style="""@font-face{font-family:j;src:url(%s);font-weight:200 900}
body{font-family:j,Arial;margin:0;background:radial-gradient(ellipse at 80%% 40%%,#2345aa,#0b183e 70%%);color:white}
header,footer{position:absolute;left:90px;display:flex;align-items:center;gap:18px;font-size:34px;letter-spacing:-1.5px;font-weight:800;top:80px}
footer{top:auto;bottom:75px;color:#aec6ff;font-size:21px;letter-spacing:2px}
article{position:absolute;left:90px;width:660px;top:50%%;transform:translateY(-50%%)}
b{font-size:24px;letter-spacing:4px;color:#79e5c4}
h1{font-size:72px;line-height:1.12;letter-spacing:-3px;margin:25px 0}
p{font-size:32px;color:#e0e9ff;line-height:1.52;margin:0}
section{position:absolute;left:800px;top:50%%;transform:translateY(-50%%);width:1030px;display:flex;justify-content:center}
main{background:white;border-radius:26px;overflow:hidden;box-shadow:0 32px 70px #050d2d66}
main img{display:block}
aside{height:9px;position:absolute;left:0;bottom:0;background:#62eac9}
"""%font
with sync_playwright() as pw:
    b=launch(pw)
    try:
        page=b.new_page(viewport={'width':1920,'height':1080})
        for i,(name,line) in enumerate(script.items()):
            w,h,x,y,scale=1030,780,168,315,1
            if name=='desktop':w,h,x,y,scale=1366,911,0,0,.75
            if name=='buyer':h,y=686,300
            if name=='evidence':h,y=855,569
            if name in ('recipient','repeated','hindi','hindi-scan'):
                w,h,x,y,scale={'recipient':(390,971,0,0,1),'repeated':(320,770,0,244,1.20),'hindi':(320,1079,0,0,.90),'hindi-scan':(360,800,0,0,1.2)}[name]
            shot=data(tmp/(name+'.png'),'image/png')
            sw=1366 if w==1030 else w
            page.set_content(f"""<style>{style}</style><header><img width="61" src="{logo}">Kisne Mangaya?</header>
            <article><b>{i+1:02} &nbsp; / &nbsp; 12</b><h1>{titles[i]}</h1><p>{escape(line)}</p></article>
            <section><main style="width:{w*scale}px;height:{h*scale}px"><img src="{shot}" style="width:{sw*scale}px;margin:-{y}px 0 0 -{x}px"></main></section>
            <footer>LOCAL DEMO &nbsp; · &nbsp; SYNTHETIC DOCUMENTS</footer>
            <aside style="width:{(i+1)*100/len(script)}%"></aside>""")
            page.evaluate('document.fonts.ready')
            assert page.locator('article').bounding_box()['y']>145
            page.screenshot(path=tmp/f'frame{i}.png')
    finally:b.close()
def run(*args):
    subprocess.run([ffmpeg,'-hide_banner','-loglevel','error','-y',*args],cwd=tmp,check=True)
duration=0
for i,name in enumerate(script):
    with wave.open(str(tmp/(name+'.wav'))) as voice:
        seconds=math.ceil((voice.getnframes()/voice.getframerate()/1.07+.48)*10)/10
    run('-loop','1','-framerate','10','-i',f'frame{i}.png','-i',f'{name}.wav','-af','atempo=1.07,apad','-t',str(seconds),
        '-c:v','libx264','-threads','4','-tune','stillimage','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-ar','48000',f'part{i}.mp4')
    duration+=seconds
(tmp/'parts.txt').write_text(''.join(f"file part{i}.mp4\n" for i in range(len(script))))
movie=str(out/'Kisne-Mangaya-demo.mp4')
run('-f','concat','-safe','1','-i','parts.txt','-c','copy','-movflags','+faststart',movie)
run('-xerror','-i',movie,'-map','0:v','-map','0:a','-f','null','-')
print('Walkthrough decoded, duration approximately',round(duration,1),'seconds')
