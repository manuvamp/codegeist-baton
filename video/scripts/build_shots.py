"""Cut the raw browser captures (capture/*.webm) into one 1920x1080 30 fps silent clip per scene.

Each scene is a list of segments (clip, start, end, speed). Speed-ups are shown on screen by the
composition (a small "4x" tag), so nothing is passed off as real time. Output: assets/shots/<scene>.mp4
(git-ignored with the other mp4s). Run: python -I scripts/build_shots.py [scene ...]
"""
import json, subprocess, sys, pathlib, tempfile, shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAP = ROOT / "capture"
OUT = ROOT / "assets" / "shots"
OUT.mkdir(parents=True, exist_ok=True)

# scene: (segments, hold_seconds_at_end)
SCENES = {
    "s03_load":   ([("c01-load", 3.5, 5.0, 1), ("c01-load", 5.0, 24.5, 5), ("c01-load", 24.5, 32.0, 1)], 0.8),
    "s04_form":   ([("c01-load", 33.0, 67.0, 2.8)], 0.5),
    "s05_cards":  ([("c01-load", 68.0, 98.0, 2.5)], 0.5),
    "s06_rovo":   ([("c02-rovo", 2.0, 9.0, 1), ("c02-rovo", 9.0, 30.0, 6), ("c02-rovo", 30.0, 46.0, 2), ("c02-rovo", 46.0, 64.0, 3)], 0.5),
    "s07_pass":   ([("c03-pass", 7.0, 27.0, 3.5), ("c03-pass", 32.0, 43.0, 1.5), ("c03-pass", 43.0, 52.0, 4), ("c03-pass", 52.0, 58.0, 1.5)], 0.8),
    "s08_page":   ([("c04-page", 2.0, 17.0, 2.5), ("c05-issue", 5.0, 10.0, 1)], 0.5),
    "s09_sim":    ([("c06-simulate", 1.5, 16.5, 1)], 0.5),
    "s10_panel":  ([("c07-panel", 59.0, 73.0, 2), ("c07-panel", 73.0, 76.0, 1)], 0.5),
    "s11_ask":    ([("c07-panel", 83.0, 87.0, 1.3), ("c07-panel", 87.0, 100.0, 5), ("c07-panel", 100.0, 120.0, 2.5)], 0.5),
    "s12_letter": ([("c08-letter", 8.0, 48.0, 2.2)], 0.5),
    "s13_catchup":([("c08-letter", 42.0, 47.0, 1.5), ("c08-letter", 47.0, 54.0, 3), ("c08-letter", 54.0, 76.0, 3.5)], 0.5),
    "s14_takeback":([("c08-letter", 77.0, 105.0, 2.3), ("c09-returned", 3.0, 16.0, 2.2)], 0.8),
}
# still scene: last frame of the 1 s list capture held for N seconds
STILLS = {"s01_list": ("c10-list", 14.0)}

# The footage window is 1920x964 (a 116 px caption band sits below it): crop the source to 1280x642 (drops the bottom 62 px).
VF = "crop=1280:642:0:0,scale=1920:964:flags=lanczos,fps=30,format=yuv420p"
# Scenes on the plain white Baton page: paint out the Jira page title "Baton" and the "Expand sidebar" tooltip at the
# top-left of the source, so a zoom or pan never leaves a half-cut word at the frame edge.
BOX = {"s03_load", "s04_form", "s05_cards", "s06_rovo", "s09_sim", "s12_letter", "s13_catchup"}
BOXF = "drawbox=x=0:y=46:w=170:h=78:color=white:t=fill,"


def run(args):
    r = subprocess.run(args, capture_output=True, text=True)
    if r.returncode:
        print(r.stderr[-1500:])
        raise SystemExit(1)


def build_scene(name, segs, hold):
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="baton-"))
    parts = []
    for i, (clip, a, b, sp) in enumerate(segs):
        p = tmp / f"p{i}.mp4"
        vf = f"{BOXF if name in BOX else ''}{VF.split(',fps')[0]},setpts=(PTS-STARTPTS)/{sp},fps=30,format=yuv420p"
        run(["ffmpeg", "-v", "error", "-y", "-ss", str(a), "-to", str(b), "-i", str(CAP / f"{clip}.webm"),
             "-vf", vf, "-an", "-c:v", "libx264", "-crf", "17", "-preset", "fast", str(p)])
        parts.append(p)
    lst = tmp / "list.txt"
    lst.write_text("".join(f"file '{p.as_posix()}'\n" for p in parts))
    out = OUT / f"{name}.mp4"
    run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst),
         "-vf", f"tpad=stop_mode=clone:stop_duration={hold}", "-c:v", "libx264", "-crf", "17", "-preset", "fast",
         "-pix_fmt", "yuv420p", "-an", str(out)])
    shutil.rmtree(tmp, ignore_errors=True)
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out)],
                               capture_output=True, text=True).stdout)
    return dur


def build_still(name, clip, secs):
    out = OUT / f"{name}.mp4"
    png = OUT / f"{name}.png"
    run(["ffmpeg", "-v", "error", "-y", "-sseof", "-0.1", "-i", str(CAP / f"{clip}.webm"), "-frames:v", "1",
         "-vf", VF.split(",fps")[0], str(png)])
    run(["ffmpeg", "-v", "error", "-y", "-loop", "1", "-i", str(png), "-t", str(secs), "-r", "30",
         "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", str(out)])
    return secs


def main():
    only = set(sys.argv[1:])
    info = {}
    for name, (segs, hold) in SCENES.items():
        if only and name not in only:
            continue
        info[name] = round(build_scene(name, segs, hold), 2)
        print(name, info[name])
    for name, (clip, secs) in STILLS.items():
        if only and name not in only:
            continue
        info[name] = build_still(name, clip, secs)
        print(name, info[name])
    pathlib.Path(ROOT / "assets" / "shot_durations.json").write_text(json.dumps(info, indent=1))


if __name__ == "__main__":
    main()
