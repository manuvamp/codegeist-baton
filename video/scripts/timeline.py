"""The film's scene order, durations and narration offsets. Shared by build_audio.py and gen_project.py.

Footage scene durations come from assets/shot_durations.json (written by build_shots.py);
narration clip lengths come from the mp3 files in audio/ (ElevenLabs).
"""
import json, pathlib, subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = json.loads((ROOT / "assets" / "shot_durations.json").read_text())

# (scene id, kind, duration or None = footage length, narration id, narration offset in the scene)
ORDER = [
    ("s01_list",    "shot",     13.4, "n01", 0.8),
    ("title",       "card",     10.8, "n02", 0.8),
    ("ch1",         "card",      2.2, None,  0),
    ("s03_load",    "shot",     None, "n03", 0.4),
    ("s04_form",    "shot",     None, "n04", 1.8),
    ("s05_cards",   "shot",     None, "n05", 0.5),
    ("s06_rovo",    "shot",     None, "n06", 1.0),
    ("s07_pass",    "shot",     None, "n07", 1.0),
    ("s08_page",    "shot",     None, "n08", 0.2),
    ("ch2",         "card",      2.2, None,  0),
    ("s09_sim",     "shot",     None, "n09", 0.3),
    ("s10_panel",   "shot",     None, "n10", 0.5),
    ("s11_ask",     "shot",     None, "n11", 0.5),
    ("ch3",         "card",      2.2, None,  0),
    ("s12_letter",  "shot",     None, "n12", 0.3),
    ("s13_catchup", "shot",     None, "n13", 0.8),
    ("s14_takeback","shot",     None, "n14", 1.5),
    ("terminal",    "card",     18.2, "n15", 0.6),
    ("hood",        "card",     16.0, "n16", 0.5),
    ("end",         "card",      7.5, "n17", 0.6),
]


def audio_len(nid):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
                          str(ROOT / "audio" / f"{nid}.mp3")], capture_output=True, text=True).stdout
    return float(out)


def layout():
    t = 0.0
    scenes = []
    for sid, kind, dur, nid, off in ORDER:
        d = dur if dur is not None else SHOTS[sid]
        scenes.append({"id": sid, "kind": kind, "start": round(t, 3), "dur": round(d, 3), "nid": nid, "off": off,
                       "nlen": audio_len(nid) if nid else 0})
        t += d
    return scenes, round(t, 3)


if __name__ == "__main__":
    sc, total = layout()
    for s in sc:
        end_n = s["off"] + s["nlen"]
        flag = "  <-- narration overruns scene" if s["nid"] and end_n > s["dur"] + 0.01 else ""
        print(f'{s["start"]:8.2f} {s["id"]:14s} dur {s["dur"]:6.2f}  narr {s["nid"]} ends@{end_n:5.2f}{flag}')
    print("total", total, f"({int(total//60)}:{total%60:04.1f})")
