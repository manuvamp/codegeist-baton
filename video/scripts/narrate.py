"""Generate one narration clip per entry of ../narration.json with ElevenLabs.

Usage: python narrate.py [voice_name] [id ...]
The API key is read at run time from the local secrets file and is never printed.
Output: ../audio/<id>.mp3 (git-ignored).
"""
import json, os, sys, pathlib, requests

KEY_FILE = r"E:\ai\claude\relay ai\.secrets\elevenlabs-video-only.env"
HERE = pathlib.Path(__file__).resolve().parent.parent
OUT = HERE / "audio"
OUT.mkdir(exist_ok=True)


def load_key():
    for line in open(KEY_FILE, encoding="utf-8"):
        if line.startswith("ELEVENLABS_VIDEO_API_KEY"):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("key not found")


def main():
    voice_name = sys.argv[1] if len(sys.argv) > 1 else "Rachel"
    only = set(sys.argv[2:])
    h = {"xi-api-key": load_key()}
    voices = requests.get("https://api.elevenlabs.io/v1/voices", headers=h, timeout=30).json().get("voices", [])
    v = next((x for x in voices if x["name"].lower().startswith(voice_name.lower())), None)
    if not v:
        print("voices:", [x["name"] for x in voices][:30])
        raise SystemExit("voice not found")
    print("voice:", v["name"], v["voice_id"])
    items = json.load(open(HERE / "narration.json", encoding="utf-8"))
    for it in items:
        if only and it["id"] not in only:
            continue
        r = requests.post(
            f"https://api.elevenlabs.io/v1/text-to-speech/{v['voice_id']}?output_format=mp3_44100_128",
            headers={**h, "Content-Type": "application/json"},
            json={
                "text": it["text"],
                "model_id": "eleven_multilingual_v2",
                "voice_settings": {"stability": 0.5, "similarity_boost": 0.75, "style": 0.15, "use_speaker_boost": True},
            },
            timeout=120,
        )
        if r.status_code != 200:
            print(it["id"], "failed", r.status_code, r.text[:200])
            continue
        (OUT / f"{it['id']}.mp3").write_bytes(r.content)
        print(it["id"], len(r.content))


main()
