"""Mix narration clips (placed per timeline.py) with the music bed, ducking the music under the voice.
Output: assets/mix.m4a (AAC) at about -16 LUFS integrated. Run: python -I scripts/build_audio.py
"""
import pathlib, subprocess, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from timeline import layout, ROOT

scenes, total = layout()
inputs, filt, labels = [], [], []
i = 0
for s in scenes:
    if not s["nid"]:
        continue
    inputs += ["-i", str(ROOT / "audio" / f'{s["nid"]}.mp3')]
    ms = int((s["start"] + s["off"]) * 1000)
    filt.append(f"[{i}:a]aresample=44100,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{i}]")
    labels.append(f"[v{i}]")
    i += 1
inputs += ["-i", str(ROOT / "audio" / "music.mp3")]
mi = i
filt.append("".join(labels) + f"amix=inputs={i}:normalize=0:duration=longest,apad=whole_dur={total}[voice]")
filt.append("[voice]asplit=2[vo][sc]")
filt.append(f"[{mi}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:{total},afade=t=in:d=2,afade=t=out:st={total-4}:d=4,volume=0.55[mus]")
filt.append("[mus][sc]sidechaincompress=threshold=0.02:ratio=8:attack=40:release=500:makeup=1[duck]")
filt.append("[vo][duck]amix=inputs=2:normalize=0:duration=first[mix]")
filt.append("[mix]loudnorm=I=-16:TP=-1.5:LRA=9[out]")
out = ROOT / "assets" / "mix.m4a"
cmd = ["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(filt), "-map", "[out]", "-t", str(total),
       "-c:a", "aac", "-b:a", "192k", str(out)]
r = subprocess.run(cmd, capture_output=True, text=True)
print(r.stderr[-1500:] or "ok", out)
