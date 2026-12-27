"""Record the narration with neural voices (edge-tts, needs internet) into tmp/film/voice as 48 kHz WAV."""
import asyncio, json, subprocess
from pathlib import Path
import edge_tts, imageio_ffmpeg, numpy as np, soundfile as sf
root = Path(__file__).resolve().parents[2]
out = root / 'tmp/film/voice'
out.mkdir(parents=True, exist_ok=True)
lines = json.loads((Path(__file__).parent / 'narration.json').read_text('utf8'))
cast = {'narrator': ('en-US-AndrewMultilingualNeural', '+0%', '+0Hz'),
        'maa': ('hi-IN-SwaraNeural', '-4%', '-12Hz'),
        'courier': ('hi-IN-MadhurNeural', '+4%', '+0Hz')}
gate = asyncio.Semaphore(4)

async def record(line):
    voice, rate, pitch = cast[line['who']]
    rate = line.get('rate', rate)
    mp3, wav = out / f"{line['id']}.mp3", out / f"{line['id']}.wav"
    key = json.dumps([line['text'], voice, rate, pitch])
    done = out / f"{line['id']}.txt"
    if wav.exists() and done.exists() and done.read_text('utf8') == key:
        return line['id'], round(sf.info(wav).duration, 2)
    async with gate:
        for attempt in range(12):
            try:
                await edge_tts.Communicate(line['text'], voice, rate=rate, pitch=pitch).save(str(mp3))
                break
            except edge_tts.exceptions.NoAudioReceived:
                await asyncio.sleep(.6)
        else:
            raise SystemExit(f"No audio for {line['id']}")
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-i', mp3, '-ac', '1', '-ar', '48000', wav], check=True)
    y, sr = sf.read(wav)
    loud = np.flatnonzero(np.abs(y) > .008)
    y = y[max(0, loud[0] - 1400):loud[-1] + 5000]
    sf.write(wav, y, sr)
    done.write_text(key, 'utf8')
    return line['id'], round(len(y) / sr, 2)

async def main():
    lengths = dict(await asyncio.gather(*map(record, lines)))
    (out / 'lengths.json').write_text(json.dumps(lengths))
    print(lengths, 'total', round(sum(lengths.values()), 1))
asyncio.run(main())
