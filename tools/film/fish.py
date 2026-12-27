"""Record the narration with Fish Audio's free model on OpenRouter into tmp/film/voice-fish as 48 kHz WAV.

Reads OPENROUTER_API_KEY, or the key saved in the git-ignored tmp/openrouter.key. Only `:free` models are allowed.
All voices are designed (synthetic) voices from Fish Audio's library, not clones of real people.
"""
import json, os, re, subprocess, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import imageio_ffmpeg, numpy as np, soundfile as sf
root = Path(__file__).resolve().parents[2]
out = root / 'tmp/film/voice-fish'
out.mkdir(parents=True, exist_ok=True)
saved = root / 'tmp/openrouter.key'
found = re.search(r'sk-or-v1-[0-9a-f]+', os.environ.get('OPENROUTER_API_KEY', '') or (saved.read_text() if saved.exists() else ''))
if not found: raise SystemExit('Set OPENROUTER_API_KEY or save the key in tmp/openrouter.key')
MODEL = 'fish-audio/s3-pro:free'
assert MODEL.endswith(':free')
lines = json.loads((Path(__file__).parent / 'narration.json').read_text('utf8'))
cast = {'narrator': ('536d3a5e000945adb7038665781a4aca', ''),                                   # Ethan
        'maa': ('73afc43fab8848cbb088e7c0a9261f03', '[warm, slightly worried] '),               # Meena
        'courier': ('83fe5c653203482cb7f0d1e8ffa9bc85', '[brisk, impatient] ')}                 # Ishaan
SPEED = {'courier': .85, 'maa': .92, 'n02': .87, 'n06': .92, 'n08': .92, 'n13': .94, 'n14': .97, 'n17': .92}    # keeps words on their on-screen cues

def fetch(body):
    for wait in (4, 8, 15, 25, 0):
        ask = urllib.request.Request('https://openrouter.ai/api/v1/audio/speech', json.dumps(body).encode(),
                                     {'Authorization': 'Bearer ' + found[0], 'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(ask, timeout=60) as reply: return reply.read()
        except urllib.error.HTTPError as e:
            why = f'{e.code} {e.read()[:300]}'
            if e.code not in (429, 500, 502, 503): break
        except OSError as e: why = repr(e)
        time.sleep(wait)
    raise RuntimeError(why)

def record(line):
    voice, mood = cast[line['who']]
    body = {'model': MODEL, 'voice': voice, 'input': mood + line['text'], 'response_format': 'mp3', 'speed': SPEED.get(line['id'], 1)}
    mp3, wav, done = (out / f"{line['id']}.{x}" for x in ('mp3', 'wav', 'txt'))
    key = json.dumps(body)
    if not (wav.exists() and done.exists() and done.read_text('utf8') == key):
        mp3.write_bytes(fetch(body))
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-i', mp3, '-ac', '1', '-ar', '48000', wav], check=True)
        y, sr = sf.read(wav)
        loud = np.flatnonzero(np.abs(y) > .008)
        sf.write(wav, y[max(0, loud[0] - 1400):loud[-1] + 5000], sr)
        done.write_text(key, 'utf8')
    return line['id'], round(sf.info(wav).duration, 2)

with ThreadPoolExecutor(3) as pool: lengths = dict(pool.map(record, lines))
(out / 'lengths.json').write_text(json.dumps(lengths))
print(lengths, 'total', round(sum(lengths.values()), 1))
