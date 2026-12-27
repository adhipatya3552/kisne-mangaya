"""Write English subtitles for the film from the same timing sheet that drives picture and sound."""
import json, re, sys
from pathlib import Path
here = Path(__file__).resolve().parent
root = here.parents[1]
lines = json.loads((here / 'narration.json').read_text('utf8'))
length = json.loads((root / 'tmp/film' / (sys.argv[1] if len(sys.argv) > 1 else 'voice-fish') / 'lengths.json').read_text())
cues = json.loads((here / 'cues.json').read_text())
rows = []
for l in lines:
    text = l.get('en') or l['text'].replace('I.D.', 'ID')
    parts, cur = [], ''
    for bit in re.findall(r'[^,.:?]+[,.:?]+\s*', text):
        if cur and len(cur) + len(bit) > 74: parts.append(cur); cur = ''
        cur += bit
    parts.append(cur)
    at, total = l['at'], sum(map(len, parts))
    for p in parts:
        d = length[l['id']] * len(p) / total
        rows.append((at, at + d + (.25 if p is parts[-1] else 0), p.strip())); at += d
a, b = cues['appClip']
rows.append((cues['appAt'], cues['appAt'] + b - a, "(App, in Hindi) The payment details differ. Don't pay yet."))
rows.sort()
rows = [(s, min([e, *(r[0] for r in rows[i + 1:i + 2])]), t) for i, (s, e, t) in enumerate(rows)]
def stamp(t): ms = round(t * 1000); return f'{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}'
out = root / 'evidence/Kisne-Mangaya-demo.en.srt'
out.write_text(''.join(f'{i}\n{stamp(s)} --> {stamp(e)}\n{t}\n\n' for i, (s, e, t) in enumerate(rows, 1)), 'utf8')
print(len(rows), 'captions')
