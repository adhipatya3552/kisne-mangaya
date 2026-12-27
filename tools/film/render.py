"""Render film.html.

render.py                  full film, in parallel chunks
render.py stills 5 12.5    preview frames in tmp/film/frames
render.py redo 85-92 120-  re-render only the chunks touching these seconds, then rebuild the MP4
"""
import json, subprocess, sys, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import imageio_ffmpeg
here = Path(__file__).resolve().parent
root = here.parents[1]
sys.path.insert(0, str(root / 'test'))
from browser import launch, sync_playwright
tmp, FPS, WORKERS = root / 'tmp/film', 30, 9
END = json.loads((here / 'cues.json').read_text())['end']
ff = imageio_ffmpeg.get_ffmpeg_exe()

def stage(p):
    b = launch(p)
    page = b.new_page(viewport={'width': 1920, 'height': 1080})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto((here / 'film.html').as_uri())
    if errors: raise SystemExit(errors)
    page.evaluate('ready')
    return b, page

def part(job):
    k, a, b = job
    out = tmp / f'frames/part{k}.mp4'
    enc = subprocess.Popen([ff, '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', str(FPS), '-i', '-',
                            '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-threads', '2',
                            '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', out], stdin=subprocess.PIPE)
    with sync_playwright() as p:
        br, page = stage(p)
        for f in range(a, b):
            page.evaluate('t=>seek(t)', f / FPS)
            enc.stdin.write(page.screenshot(type='jpeg', quality=96))
        br.close()
    enc.stdin.close()
    if enc.wait(): raise SystemExit('encode failed')
    return out.name

if __name__ == '__main__':
    (tmp / 'frames').mkdir(parents=True, exist_ok=True)
    if sys.argv[1:2] == ['stills']:
        with sync_playwright() as p:
            br, page = stage(p)
            for t in map(float, sys.argv[2:]):
                page.evaluate('t=>seek(t)', t)
                page.screenshot(path=tmp / f'frames/{t:06.2f}.jpg', type='jpeg', quality=90)
            br.close()
        sys.exit()
    began = time.time()
    total, size = END * FPS, 225
    jobs = [(k, a, min(total, a + size)) for k, a in enumerate(range(0, total, size))]
    names = [f'part{k}.mp4' for k, _, _ in jobs]
    if sys.argv[1:2] == ['redo']:
        spans = [[float(x or END) for x in s.split('-')] for s in sys.argv[2:]]
        jobs = [j for j in jobs if any(j[1] / FPS < b and j[2] / FPS > a for a, b in spans)]
    with ProcessPoolExecutor(WORKERS) as pool:
        list(pool.map(part, jobs))
    (tmp / 'frames/parts.txt').write_text(''.join(f'file {n}\n' for n in names))
    movie = root / 'evidence/Kisne-Mangaya-demo.mp4'
    subprocess.run([ff, '-loglevel', 'error', '-y', '-f', 'concat', '-i', tmp / 'frames/parts.txt', '-i', tmp / 'mix.wav', '-map', '0:v', '-map', '1:a',
                    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', str(END), '-movflags', '+faststart', movie], check=True)
    print(movie.name, round(movie.stat().st_size / 1e6, 1), 'MB in', round(time.time() - began), 's')
