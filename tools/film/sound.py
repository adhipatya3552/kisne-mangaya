"""Compose the score and effects, duck them under the narration, and master to tmp/film/mix.wav.

Everything here is synthesised from scratch, so the soundtrack needs no third-party licence.
"""
import sys, json, subprocess
from pathlib import Path
import imageio_ffmpeg, numpy as np, soundfile as sf
from scipy.signal import butter, fftconvolve, sosfilt, sosfiltfilt
root = Path(__file__).resolve().parents[2]
tmp = root / 'tmp/film'
lines = json.loads((Path(__file__).parent / 'narration.json').read_text('utf8'))
cues = json.loads((Path(__file__).parent / 'cues.json').read_text('utf8'))
SR, END = 48000, cues['end']
N = int(SR * END)
rng = np.random.default_rng(7)
BEAT = 60 / 96
BAR = BEAT * 4

def filt(y, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), y, axis=0)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def put(bus, y, at, gain=1., pan=0.):
    i = int(at * SR)
    y = y[:max(0, N - i)]
    if y.ndim == 1: y = np.stack([y * np.cos((pan + 1) * np.pi / 4), y * np.sin((pan + 1) * np.pi / 4)], 1) * 1.2
    bus[i:i + len(y)] += y * gain
def ramp(y, a=.004, r=.03):
    n, m = int(a * SR), int(r * SR)
    y = y.copy(); y[:n] *= np.linspace(0, 1, n); y[-m:] *= np.linspace(1, 0, m)
    return y

def keys(m, d, v=1.):
    """Soft FM electric piano."""
    t = np.arange(int((d + 1.4) * SR)) / SR
    f = hz(m)
    mod = np.sin(2 * np.pi * f * t) * (1.5 * v * np.exp(-t * 3.2) + .12)
    tine = np.sin(2 * np.pi * f * 14 * t) * .035 * v * np.exp(-t * 16)
    env = np.exp(-t * (1.0 + m / 90)) * np.where(t > d, np.exp(-(t - d) * 6), 1)
    return ramp((np.sin(2 * np.pi * f * t + mod) + tine) * env * v)
def pad(ms, d):
    t = np.arange(int(d * SR)) / SR
    out = np.zeros((len(t), 2))
    for m in ms:
        for k, det in enumerate((-.07, .0, .08)):
            f = hz(m + det); ph = rng.random() * 6.28
            y = sum(np.sin(2 * np.pi * f * h * t + ph * h) / h ** 1.7 for h in range(1, 7))
            out[:, 0] += y * (.7 if k == 0 else .45); out[:, 1] += y * (.7 if k == 2 else .45)
    env = np.minimum(1, t / .7) * np.minimum(1, (d - t) / .9)
    return out * env[:, None] * .06
def bass(m, d):
    t = np.arange(int(d * SR)) / SR
    y = np.tanh(1.5 * (np.sin(2 * np.pi * hz(m) * t) + .22 * np.sin(4 * np.pi * hz(m) * t)))
    return ramp(y * np.exp(-t * 1.3), .008, .06)
def kick():
    t = np.arange(int(.34 * SR)) / SR
    return ramp(np.sin(2 * np.pi * (46 * t + 7.5 * (1 - np.exp(-t * 32)))) * np.exp(-t * 13), .001)
def noise(d): return rng.standard_normal(int(d * SR))
def shaker(v): return ramp(filt(noise(.09), 'highpass', 6500) * np.exp(-np.arange(int(.09 * SR)) / SR * 45) * v, .006, .02)
def snap():
    t = np.arange(int(.2 * SR)) / SR
    return ramp(filt(noise(.2), 'bandpass', (1100, 5200)) * np.exp(-t * 26), .001)

dry, wet, drum, fx = (np.zeros((N, 2)) for _ in range(4))
# Dm9  Bbmaj9  Fmaj9  C6/9: warm, hopeful, not saccharine
prog = [([62, 65, 69, 72, 76], 38), ([58, 62, 65, 69, 72], 34), ([57, 60, 64, 65, 67], 41), ([60, 64, 67, 69, 74], 36)]
arp = [0, 2, 4, 3, 1, 3, 2, 4]
for b in range(int(END / BAR)):
    at = b * BAR
    chord, root_note = prog[b % 4]
    sec = next(s for s in reversed(cues['music']) if at >= s[0] - .01)[1]
    if sec == 'silent': continue
    last = b == int(END / BAR) - 3
    if last: chord, root_note = [57, 60, 64, 65, 67, 72], 29
    if b > int(END / BAR) - 3: continue
    put(wet, pad(chord[:4], BAR * (3 if last else 1) + .8), at, {'tense': .75, 'full': .62, 'light': .7, 'think': .7, 'end': .9}[sec])
    if sec == 'tense':
        for k in range(4): put(dry, bass(38, .4), at + k * BEAT, .13)
        put(wet, keys(chord[b % 5] + 12, 1.6, .5), at + BEAT, .17, .3)
        put(wet, keys(chord[(b + 2) % 5] + 12, 1.6, .5), at + 2.5 * BEAT, .13, -.3)
        continue
    for k, m in enumerate(chord):
        put(wet, keys(m, 1.5, .65), at + k * .012, .15, (k - 2) * .18)
        if sec == 'full': put(dry, keys(m, .35, .5), at + 2.5 * BEAT + k * .008, .085, (k - 2) * .18)
    put(dry, bass(root_note, BEAT * (4 if last else 1.4)), at, .30)
    if last: continue
    if sec in ('full', 'think'):
        put(dry, bass(root_note, BEAT * .8), at + 2.5 * BEAT, .24)
        for k in range(8): put(wet, keys(chord[arp[k] % 5] + 12, .25, .35), at + k * BEAT / 2, .075 if sec == 'think' else .055, .5 * (-1) ** k)
    if sec == 'full':
        for k in (0, 2.5): put(drum, kick(), at + k * BEAT, .42)
        for k in (1, 3): put(drum, snap(), at + k * BEAT, .055, .1)
        for k in range(8): put(drum, shaker(1 if k % 2 else .5), at + (k + (.08 if k % 2 else 0)) * BEAT / 2, .05, -.25)
    elif sec == 'think': put(drum, kick(), at, .3)

def ir(d, tone):
    t = np.arange(int(d * SR)) / SR
    y = np.stack([noise(d), noise(d)], 1) * np.exp(-t * 6.9 / d)[:, None]
    y = filt(filt(y, 'lowpass', tone), 'highpass', 220)
    return y / np.sqrt((y ** 2).sum(0))
def reverb(x, d=2.2, tone=4200): return np.stack([fftconvolve(x[:, c], ir(d, tone)[:, c])[:N] for c in (0, 1)], 1)

def bell(f, d, v=1.):
    t = np.arange(int(d * SR)) / SR
    return ramp(sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in ((1, 1, 2.6), (2, .45, 3.6), (3.01, .22, 6), (5.4, .07, 12))) * v, .002, .1)
def whoosh(d=.7, lo=300, hi=3800):
    n = int(d * SR); y = noise(d); out = np.zeros(n); seg = 1024; win = np.hanning(seg)
    for i in range(0, n - seg, seg // 2):
        p = i / n; f = lo * (hi / lo) ** np.sin(np.pi * p)
        out[i:i + seg] += filt(y[i:i + seg], 'bandpass', (f * .7, f * 1.4)) * win
    return out * np.sin(np.pi * np.linspace(0, 1, n)) ** 1.6
def sfx(kind):
    if kind == 'bell':
        y = np.zeros(int(2.6 * SR)); a = bell(659.3, 2.0); c = bell(523.3, 2.0); y[:len(a)] += a
        i = int(.52 * SR); y[i:i + len(c)] += c; return y * .30
    if kind == 'buzz':
        t = np.arange(int(.62 * SR)) / SR
        return ramp(filt(np.sign(np.sin(2 * np.pi * 152 * t)) * (.75 + .25 * np.sin(2 * np.pi * 24 * t)), 'lowpass', 620), .02, .05) * .075
    if kind == 'whoosh': return whoosh() * .22
    if kind == 'click':
        t = np.arange(int(.05 * SR)) / SR
        return ramp((np.sin(2 * np.pi * 1700 * t) * .5 + noise(.05) * .22) * np.exp(-t * 130), .0008, .01) * .30
    if kind == 'key':
        t = np.arange(int(.05 * SR)) / SR
        return ramp((np.sin(2 * np.pi * 980 * t) + noise(.05) * .3) * np.exp(-t * 110), .001, .01) * .20
    if kind == 'pop':
        t = np.arange(int(.14 * SR)) / SR
        return ramp(np.sin(2 * np.pi * (420 * t + 900 * t * t)) * np.exp(-t * 28), .002, .02) * .20
    if kind == 'scan':
        y = np.zeros(int(1.2 * SR))
        for k, m in enumerate((74, 77, 81, 84, 88)):
            b = bell(hz(m), .6, .22); i = int(k * .085 * SR); y[i:i + len(b)] += b
        return y * .26
    if kind == 'shutter':
        y = np.zeros(int(.2 * SR))
        for i, g in ((0, 1), (int(.075 * SR), .7)):
            n = int(.05 * SR); y[i:i + n] += filt(noise(.05), 'bandpass', (1500, 7000)) * np.exp(-np.arange(n) / SR * 90) * g
        return y * .20
    if kind == 'alert':
        t = np.arange(int(1.4 * SR)) / SR; y = np.zeros(len(t))
        for at, m in ((0, 65), (.17, 62)):
            b = bell(hz(m), 1.1, .6); i = int(at * SR); y[i:i + len(b)] += b
        return (y + np.sin(2 * np.pi * (52 * t + 4 * (1 - np.exp(-t * 24)))) * np.exp(-t * 6) * .9) * .30
    if kind == 'hit':
        t = np.arange(int(1.8 * SR)) / SR
        return ramp(np.sin(2 * np.pi * (43 * t + 6 * (1 - np.exp(-t * 20)))) * np.exp(-t * 3.4), .002, .2) * .55
    if kind == 'good':
        y = np.zeros(int(1.5 * SR))
        for at, m in ((0, 72), (.12, 79)):
            b = bell(hz(m), 1.2, .5); i = int(at * SR); y[i:i + len(b)] += b
        return y * .26
    raise KeyError(kind)
for at, kind in cues['sfx']: put(fx, sfx(kind), at)
# Cinematic lift into the title
n = int(1.5 * SR); r = np.stack([noise(1.5), noise(1.5)], 1); r = filt(r, 'bandpass', (900, 5200)) * np.linspace(0, 1, n)[:, None] ** 3
put(fx, r * .10, cues['title'] - 1.5)

VOICE = sys.argv[1] if len(sys.argv) > 1 else 'voice-fish'    # `sound.py voice` mixes the edge-tts takes from voices.py
MIX = 'mix.wav'
voice = np.zeros((N, 2)); space = np.zeros((N, 2)); gate = np.zeros(N)
def level(y, db):
    a = np.abs(y); act = y[a > a.max() * .06]
    return y * 10 ** (db / 20) / np.sqrt((act ** 2).mean())
def compress(y, thr=-21, ratio=2.6):
    env = np.sqrt(sosfiltfilt(butter(1, 14, 'lowpass', fs=SR, output='sos'), y * y).clip(1e-9))
    return y * 10 ** (-(np.maximum(0, 20 * np.log10(env) - thr) * (1 - 1 / ratio)) / 20)
def speak(y, at, who):
    y = filt(y, 'highpass', 75)
    if who == 'app':  # the app's own bundled clip, heard from the phone's speaker
        y = filt(filt(y, 'highpass', 330), 'lowpass', 5200)
        y = level(compress(level(y, -19), -23, 3.5), -20.5)
    else:
        body = filt(y, 'bandpass', (110, 240), 1); mud = filt(y, 'bandpass', (280, 480), 1); air = filt(y, 'highpass', 5200, 1)
        y = y + body * (.16 if who == 'narrator' else .05) - mud * .12 + air * .16
        y = level(compress(level(y, -19)), -18.5 if who == 'narrator' else -19)
    pan = {'narrator': 0, 'app': .12, 'maa': cues.get('maaPan', 0), 'courier': -.22}[who]
    put(voice, y, at, 1, pan)
    put(space, y, at, {'narrator': .035, 'app': .10, 'maa': .13, 'courier': .13}[who])
    i = int(at * SR); gate[max(0, i - int(.12 * SR)):i + len(y)] = 1
for l in lines:
    y, sr = sf.read(tmp / VOICE / f"{l['id']}.wav"); assert sr == SR
    i = int(l['at'] * SR); speak(y, l['at'], l['who'])
import librosa
app, sr = sf.read(root / 'public/voices/hi-mismatch.wav')
app = librosa.resample(app, orig_sr=sr, target_sr=SR)
a0, a1 = cues['appClip']
speak(ramp(app[int(a0 * SR):int(a1 * SR)], .01, .08), cues['appAt'], 'app')

duck = sosfiltfilt(butter(1, 1.6, 'lowpass', fs=SR, output='sos'), gate).clip(0, 1)
music = dry * .8 + wet * .75 + reverb(wet) * .55 + drum * .75
music = filt(music, 'highpass', 32)
fade = np.ones(N); fade[:int(1.2 * SR)] = np.linspace(0, 1, int(1.2 * SR)); fade[-int(3.2 * SR):] = np.linspace(1, 0, int(3.2 * SR)) ** 1.5
music *= (fade * 10 ** (-(11 * duck) / 20))[:, None] * .39
fx = (fx + reverb(fx, 1.4, 5200) * .22) * (10 ** (-(4 * duck) / 20))[:, None] * .8
speech = voice + reverb(space, .9, 5200) * 1.0
mix = speech + music + fx
def db(x): return round(20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9), 1)
on = gate > .5
print('voice', db(speech[on]), 'dB | music under voice', db(music[on]), 'dB | music alone', db(music[~on]), 'dB | peak', round(np.abs(mix).max(), 2))
sf.write(tmp / 'raw.wav', mix / max(1, np.abs(mix).max() * 1.02), SR, subtype='FLOAT')
ff = imageio_ffmpeg.get_ffmpeg_exe()
goal = 'loudnorm=I=-15:TP=-1.5:LRA=11'
probe = subprocess.run([ff, '-hide_banner', '-i', tmp / 'raw.wav', '-af', goal + ':print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
m, _ = json.JSONDecoder().raw_decode(probe[probe.rindex('{'):])
subprocess.run([ff, '-loglevel', 'error', '-y', '-i', tmp / 'raw.wav', '-af', f"{goal}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}", '-ar', '48000', tmp / MIX], check=True)
print('mastered', round(sf.info(tmp / MIX).duration, 2), 's')
