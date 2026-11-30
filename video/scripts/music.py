"""Generate an instrumental music bed with the ElevenLabs music API (key loaded at run time, never printed)."""
import pathlib, sys, requests

KEY_FILE = r"E:\ai\claude\relay ai\.secrets\elevenlabs-video-only.env"
OUT = pathlib.Path(__file__).resolve().parent.parent / "audio" / "music.mp3"
key = next(l.split("=", 1)[1].strip().strip('"') for l in open(KEY_FILE, encoding="utf-8") if l.startswith("ELEVENLABS_VIDEO_API_KEY"))
secs = int(sys.argv[1]) if len(sys.argv) > 1 else 270
r = requests.post(
    "https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128",
    headers={"xi-api-key": key, "Content-Type": "application/json"},
    json={
        "prompt": "Soft, warm, minimal instrumental underscore for a product demo video: gentle felt piano and airy synth pads, "
                  "subtle light pulse, calm and optimistic, no vocals, no drums build-up, steady and unobtrusive so a voiceover sits on top.",
        "music_length_ms": secs * 1000,
        "force_instrumental": True,
    },
    timeout=600,
)
print(r.status_code, len(r.content))
if r.status_code == 200:
    OUT.write_bytes(r.content)
else:
    print(r.text[:400])
