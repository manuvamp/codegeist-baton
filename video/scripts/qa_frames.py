"""QA helper: stills at every scene start/end of the render, contact sheets, black and freeze detection.
Output goes to %TEMP%\\agent-scratch\\baton-video\\qa (not the repo)."""
import os, pathlib, subprocess, sys, re
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from timeline import layout, ROOT

OUT = pathlib.Path(os.environ["TEMP"]) / "agent-scratch" / "baton-video" / "qa"
OUT.mkdir(parents=True, exist_ok=True)
mp4 = str(ROOT / "renders" / "baton-demo.mp4")
sc, total = layout()
files = []
for i, s in enumerate(sc):
    for tag, tt in (("a", s["start"] + 1.5), ("b", s["start"] + s["dur"] - 0.6)):
        f = OUT / f"{i:02d}{tag}_{s['id']}.png"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(tt), "-i", mp4, "-frames:v", "1", "-vf", "scale=640:-1", str(f)])
        files.append(f)
# sheets of 12 (3 x 4)
for n in range(0, len(files), 12):
    chunk = files[n:n + 12]
    cols = 3
    lay = "|".join(f"{'+'.join(['w0'] * (k % cols)) or '0'}_{'+'.join(['h0'] * (k // cols)) or '0'}" for k in range(len(chunk)))
    args = ["ffmpeg", "-v", "error", "-y"]
    for f in chunk:
        args += ["-i", str(f)]
    args += ["-filter_complex", f"xstack=inputs={len(chunk)}:layout={lay}", "-frames:v", "1", str(OUT / f"sheet{n // 12}.png")]
    subprocess.run(args)
# black / freeze
r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", mp4, "-vf", "blackdetect=d=0.2:pix_th=0.05,freezedetect=n=-60dB:d=4", "-an", "-f", "null", "-"],
                   capture_output=True, text=True)
for line in r.stderr.splitlines():
    if "black_start" in line or "freeze_start" in line or "freeze_duration" in line or "freeze_end" in line:
        print(re.sub(r"^\[.*?\]\s*", "", line))
print("done", OUT)
