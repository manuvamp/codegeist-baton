"""1280x720 thumbnail from a real frame of the capture (the Welcome back letter) plus the title. Output: renders/thumbnail.png"""
import os, pathlib, subprocess
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
tmp = pathlib.Path(os.environ["TEMP"]) / "agent-scratch" / "baton-video" / "thumb_frame.png"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "13.5", "-i", str(ROOT / "capture" / "c08-letter.webm"), "-frames:v", "1", str(tmp)], check=True)
fr = Image.open(tmp).convert("RGB")  # 1280x720 real frame
card = fr.crop((225, 150, 835, 530))  # the recap letter card (Welcome back, Manu ...)
card = card.resize((int(card.width * 1.0), int(card.height * 1.0)), Image.LANCZOS)

W, H = 1280, 720
bg = Image.new("RGB", (W, H), (12, 18, 34))
# amber glow
glow = Image.new("RGB", (W, H), (12, 18, 34))
d = ImageDraw.Draw(glow)
d.ellipse((620, -200, 1500, 700), fill=(190, 120, 20))
glow = glow.filter(ImageFilter.GaussianBlur(160))
bg = Image.blend(bg, glow, 0.55)

# card with shadow
shadow = Image.new("RGBA", (card.width + 80, card.height + 80), (0, 0, 0, 0))
ImageDraw.Draw(shadow).rounded_rectangle((40, 50, card.width + 40, card.height + 50), 22, fill=(0, 0, 0, 170))
shadow = shadow.filter(ImageFilter.GaussianBlur(22))
cx, cy = 625, 215
bg.paste(shadow, (cx - 40, cy - 40), shadow)
mask = Image.new("L", card.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, card.width, card.height), 20, fill=255)
bg.paste(card, (cx, cy), mask)

dr = ImageDraw.Draw(bg)
f_big = ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf", 128)
f_mid = ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf", 52)
f_small = ImageFont.truetype(r"C:\Windows\Fonts\segoeuib.ttf", 27)
# mark
dr.rounded_rectangle((60, 70, 150, 160), 20, fill=(246, 162, 30))
dr.line((82, 132, 128, 98), fill="white", width=10)
dr.ellipse((118, 84, 132, 98), fill=(27, 20, 5))
dr.text((172, 52), "Baton", font=f_big, fill=(245, 241, 232))
dr.text((60, 240), "Hand over your work,", font=f_mid, fill=(245, 241, 232))
dr.text((60, 304), "not just your tickets.", font=f_mid, fill=(246, 162, 30))
dr.text((60, 630), "Codegeist 2026  |  Jira, Confluence, Rovo", font=f_small, fill=(154, 167, 189))
out = ROOT / "renders" / "thumbnail.png"
out.parent.mkdir(exist_ok=True)
bg.save(out)
print(out, bg.size)
