"""Generate the HyperFrames project (index.html + compositions/*.html) from the timeline.

Footage scenes live in index.html (video clip + untimed zoom wrapper + labels); card scenes are
sub-compositions in compositions/. Run: python -I scripts/gen_project.py
"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from timeline import layout, ROOT
from build_shots import SCENES

scenes, TOTAL = layout()
(ROOT / "compositions").mkdir(exist_ok=True)

GROUND, INK, AMBER, MUTED = "#0C1222", "#F5F1E8", "#F6A21E", "#9AA7BD"

# per footage scene: zoom keys (t_rel, scale, origin_x%, origin_y%), labels (t_rel, dur, text)
ZOOM = {
    "s01_list":    [(0, 1.0, 0, 20), (13.4, 1.12, 0, 20)],
    "s03_load":    [(0, 1.0, 45, 45), (5, 1.0, 45, 45), (9, 1.22, 45, 48), (13.77, 1.22, 45, 48)],
    "s04_form":    [(0, 1.05, 45, 55), (12.6, 1.18, 45, 55)],
    "s05_cards":   [(0, 1.0, 40, 40), (3, 1.0, 40, 40), (6, 1.26, 40, 42), (12.5, 1.26, 40, 45)],
    "s06_rovo":    [(0, 1.0, 50, 45), (3, 1.0, 50, 45), (5.5, 1.3, 100, 45), (10.5, 1.3, 100, 50), (12, 1.45, 100, 58), (17.5, 1.45, 100, 58), (19.5, 1.2, 38, 42), (25, 1.3, 38, 45)],
    "s07_pass":    [(0, 1.0, 38, 40), (5.5, 1.18, 38, 45), (6.5, 1.28, 40, 52), (14.5, 1.28, 40, 52), (16, 1.0, 40, 40), (20.1, 1.18, 40, 45)],
    "s08_page":    [(0, 1.0, 50, 40), (5.8, 1.12, 50, 45), (6.4, 1.3, 0, 62), (11.5, 1.35, 0, 62)],
    "s09_sim":     [(0, 1.0, 45, 50), (1.0, 1.0, 45, 50), (3.5, 1.5, 45, 50), (15.5, 1.5, 45, 50)],
    "s10_panel":   [(0, 1.0, 0, 55), (4, 1.0, 0, 55), (7, 1.4, 0, 60), (10.5, 1.4, 0, 60)],
    "s11_ask":     [(0, 1.0, 50, 50), (3, 1.0, 50, 50), (5, 1.5, 100, 50), (14.17, 1.5, 100, 50)],
    "s12_letter":  [(0, 1.0, 42, 45), (3, 1.0, 42, 45), (18.67, 1.22, 42, 50)],
    "s13_catchup": [(0, 1.0, 42, 45), (3.5, 1.0, 42, 45), (6, 1.4, 100, 50), (12.47, 1.4, 100, 50)],
    "s14_takeback":[(0, 1.0, 40, 50), (12.2, 1.25, 40, 55), (12.9, 1.2, 50, 62), (18.87, 1.3, 50, 62)],
}
LABELS = {
    "s01_list":    [(3.5, 7, "A pile of tickets, a new owner, no context")],
    "s03_load":    [(1.0, 11.5, "Demo data: 8 issues and a Confluence page")],
    "s04_form":    [(0.8, 10.8, "Hand over: dates, a default cover, a note")],
    "s05_cards":   [(0.8, 10.8, "Ranked by risk, every point with a reason")],
    "s06_rovo":    [(1.2, 21, "Rovo writes the state of play. You confirm what it saves.")],
    "s07_pass":    [(0.8, 17.5, "Preview the page, then an exact list of what will change")],
    "s08_page":    [(0.6, 5.0, "The Confluence handover page"), (6.2, 5.0, "A comment on every handed-over issue")],
    "s09_sim":     [(0.8, 14, "Demo button: fast-forwards the time away")],
    "s10_panel":   [(0.8, 9, "Baton handover panel on the issue")],
    "s11_ask":     [(0.8, 12.8, "Ask Baton about this issue (the Rovo agent)")],
    "s12_letter":  [(0.8, 17, "Welcome back: what is waiting on you comes first")],
    "s13_catchup": [(0.8, 11, "Catch me up with Rovo")],
    "s14_takeback":[(0.8, 11.2, "Take my work back: a plan first, then one click"), (12.5, 5.8, "The Confluence page now says Returned")],
}


def speed_tags(sid):
    """(t_rel, dur, speed) for sped-up segments of a footage scene."""
    out, t = [], 0.0
    if sid not in SCENES:
        return out
    for clip, a, b, sp in SCENES[sid][0]:
        d = (b - a) / sp
        if sp > 1.4:
            out.append((round(t, 2), round(d, 2), sp))
        t += d
    return out


CSS_BASE = f"""
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  :root {{ --ground: {GROUND}; --ink: {INK}; --amber: {AMBER}; --muted: {MUTED}; }}
"""

# ---------------------------------------------------------------- index.html
vids, foot = [], []
tl_js = []
z = 1
for s in scenes:
    sid = s["id"]
    if s["kind"] != "shot":
        continue
    z += 1
    st, du = s["start"], s["dur"]
    foot.append(f"""
    <div id="zw-{sid}" class="zoomwrap" style="z-index:{z}">
      <video id="v-{sid}" class="clip" src="assets/shots/{sid}.mp4" muted playsinline
        data-start="{st}" data-duration="{du}" data-track-index="1"></video>
    </div>""")
    tl_js.append(f'tl.fromTo("#v-{sid}", {{opacity:0}}, {{opacity:1, duration:0.3, ease:"power1.out"}}, {st});')
    keys = ZOOM.get(sid)
    if keys:
        first = True
        for (t0, s0, x0, y0), (t1, s1, x1, y1) in zip(keys, keys[1:]):
            if t1 - t0 <= 0:
                continue
            ir = "" if first else ", immediateRender:false"
            first = False
            tl_js.append(
                f'tl.fromTo("#zw-{sid}", {{scale:{s0}, transformOrigin:"{x0}% {y0}%"}}, '
                f'{{scale:{s1}, transformOrigin:"{x1}% {y1}%", duration:{round(t1-t0,3)}, ease:"power1.inOut"{ir}}}, {round(st+t0,3)});')
    for i, (lt, ld, text) in enumerate(LABELS.get(sid, [])):
        lid = f"lb-{sid}-{i}"
        vids.append(f"""
    <div id="{lid}" class="clip label" data-start="{round(st+lt,3)}" data-duration="{ld}" data-track-index="3" style="z-index:36"><i></i><span>{text}</span></div>""")
        tl_js.append(f'tl.fromTo("#{lid}", {{opacity:0, y:14}}, {{opacity:1, y:0, duration:0.4, ease:"power2.out"}}, {round(st+lt,3)});')
        tl_js.append(f'tl.to("#{lid}", {{opacity:0, duration:0.3}}, {round(st+lt+ld-0.35,3)});')
    for i, (tt, td, sp) in enumerate(speed_tags(sid)):
        tid = f"sp-{sid}-{i}"
        label = f"{sp:g}x" if sp == int(sp) else f"{sp:g}x"
        vids.append(f"""
    <div id="{tid}" class="clip speed" data-start="{round(st+tt,3)}" data-duration="{td}" data-track-index="4" style="z-index:37">{label} speed-up</div>""")

hosts = []
for s in scenes:
    if s["kind"] != "card":
        continue
    hosts.append(f"""
    <div id="{s['id']}" data-composition-id="{s['id']}" data-composition-src="compositions/{s['id']}.html"
      data-start="{s['start']}" data-duration="{s['dur']}" data-track-index="2" data-track-kind="graphics"
      data-width="1920" data-height="1080" style="z-index:40"></div>""")

index = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>Baton demo video</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>{CSS_BASE}
      html, body {{ width:1920px; height:1080px; overflow:hidden; background:var(--ground); font-family:Inter, sans-serif; }}
      #root {{ position:relative; width:1920px; height:1080px; overflow:hidden; background:var(--ground); }}
      /* the footage lives in a 1920x964 window; captions sit in the solid band below it, so they never cover the UI */
      #footage {{ position:absolute; left:0; top:0; width:1920px; height:964px; overflow:hidden; background:#fff; z-index:1; }}
      #band {{ position:absolute; left:0; top:964px; width:1920px; height:116px; background:var(--ground); border-top:4px solid var(--amber); z-index:35; }}
      /* soft white edge on all four sides of the footage window: a pan or zoom never leaves a half-cut word at the frame edge */
      #edgefade {{ position:absolute; left:0; top:0; width:1920px; height:964px; z-index:100; pointer-events:none;
        background:
          linear-gradient(to right, #fff 0, rgba(255,255,255,0) 90px, rgba(255,255,255,0) calc(100% - 90px), #fff 100%),
          linear-gradient(to bottom, #fff 0, rgba(255,255,255,0) 30px, rgba(255,255,255,0) calc(100% - 56px), #fff 100%); }}
      .zoomwrap {{ position:absolute; left:0; top:0; width:1920px; height:964px; }}
      .zoomwrap video {{ position:absolute; left:0; top:0; width:1920px; height:964px; object-fit:fill; }}
      .label {{ position:absolute; left:192px; top:984px; height:64px; display:flex; align-items:center; gap:18px;
        color:var(--ink); font-size:38px; font-weight:600; letter-spacing:-0.01em; }}
      .label i {{ width:16px; height:16px; border-radius:50%; background:var(--amber); display:block; flex:none; }}
      .speed {{ position:absolute; right:192px; top:990px; background:var(--amber); color:#1B1405; font-weight:800;
        font-size:28px; padding:8px 18px; border-radius:999px; letter-spacing:0.01em; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{TOTAL}" data-width="1920" data-height="1080">
      <div id="footage">{''.join(foot)}
        <div id="edgefade" data-layout-ignore></div>
      </div>
      <div id="band"></div>
{''.join(vids)}
{''.join(hosts)}
      <audio id="mix" src="assets/mix.m4a" data-start="0" data-duration="{TOTAL}" data-volume="1"></audio>
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      const tl = gsap.timeline({{ paused: true }});
      {chr(10).join('      ' + l for l in tl_js).strip()}
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
"""
(ROOT / "index.html").write_text(index, encoding="utf-8")


# ---------------------------------------------------------------- card scenes
def scene_file(sid, dur, style, body, script):
    html = f"""<template>
  <style>{CSS_BASE}
    #root {{ position:absolute; inset:0; background:var(--ground); font-family:Inter, sans-serif; color:var(--ink); overflow:hidden; }}
    .stage {{ position:absolute; inset:0; }}
    .mark {{ width:120px; height:120px; border-radius:28px; background:var(--amber); position:relative; flex:none; }}
    .mark:before {{ content:""; position:absolute; left:20px; top:54px; width:80px; height:14px; border-radius:7px; background:#fff; transform:rotate(-38deg); }}
    .mark:after {{ content:""; position:absolute; left:74px; top:26px; width:16px; height:16px; border-radius:50%; background:#1B1405; }}
    .glow {{ position:absolute; border-radius:50%; filter:blur(120px); opacity:0.5; }}
    {style}
  </style>
  <div id="root" data-composition-id="{sid}" data-width="1920" data-height="1080">
    <div class="stage" id="{sid}-stage">
{body}
    </div>
  </div>
  <script>
    const tl = gsap.timeline({{ paused: true }});
    tl.fromTo("#{sid}-stage", {{opacity:0}}, {{opacity:1, duration:0.35, ease:"power1.out"}}, 0);
{script}
    window.__timelines["{sid}"] = tl;
  </script>
</template>
"""
    (ROOT / "compositions" / f"{sid}.html").write_text(html, encoding="utf-8")


dur = {s["id"]: s["dur"] for s in scenes}

# title
scene_file("title", dur["title"], """
    .glow.a { width:900px; height:900px; background:#F6A21E; left:1100px; top:-260px; }
    .glow.b { width:800px; height:800px; background:#2B5CE6; left:-250px; top:560px; opacity:0.35; }
    .wrap { position:absolute; left:192px; top:300px; width:1536px; }
    .row { display:flex; align-items:center; gap:36px; }
    h1 { font-size:200px; font-weight:900; letter-spacing:-0.045em; line-height:1; }
    .tag { font-size:70px; font-weight:700; letter-spacing:-0.02em; line-height:1.15; margin-top:44px; max-width:1400px; }
    .tag b { color:var(--amber); font-weight:800; }
    .sub { margin-top:40px; font-size:34px; color:var(--muted); font-weight:500; }
""", """
      <div class="glow a" id="title-ga"></div><div class="glow b" id="title-gb"></div>
      <div class="wrap">
        <div class="row"><div class="mark" id="title-mark"></div><h1 id="title-h1">Baton</h1></div>
        <div class="tag" id="title-tag">Hand over your work,<br/><b>not just your tickets.</b></div>
        <div class="sub" id="title-sub">A Forge app for Jira, Confluence and Rovo</div>
      </div>
""", """
    tl.fromTo("#title-mark", {opacity:0, scale:0.6}, {opacity:1, scale:1, duration:0.6, ease:"back.out(1.6)"}, 0.5);
    tl.fromTo("#title-h1", {opacity:0, x:-40}, {opacity:1, x:0, duration:0.7, ease:"power3.out"}, 0.7);
    tl.fromTo("#title-tag", {opacity:0, y:30}, {opacity:1, y:0, duration:0.8, ease:"power3.out"}, 2.2);
    tl.fromTo("#title-sub", {opacity:0}, {opacity:1, duration:0.8, ease:"power1.out"}, 4.4);
    tl.fromTo("#title-ga", {x:0}, {x:-160, duration:10, ease:"none"}, 0);
""")

# chapters
for n, (num, name, blurb) in enumerate([
        ("Act one", "Before you go", "Hand over your work"),
        ("Act two", "While you're out", "A ledger of what changes"),
        ("Act three", "When you're back", "Catch up, take it back")], start=1):
    sid = f"ch{n}"
    scene_file(sid, dur[sid], """
    .glow.a { width:700px; height:700px; background:#F6A21E; left:1200px; top:500px; opacity:0.35; }
    .wrap { position:absolute; left:192px; top:370px; }
    .kick { font-size:38px; font-weight:700; color:var(--amber); letter-spacing:0.14em; text-transform:uppercase; }
    .name { font-size:150px; font-weight:900; letter-spacing:-0.04em; line-height:1.05; margin-top:14px; }
    .bar { height:8px; width:0; background:var(--amber); border-radius:4px; margin-top:34px; }
    .blurb { font-size:40px; color:var(--muted); margin-top:26px; font-weight:500; }
""", f"""
      <div class="glow a"></div>
      <div class="wrap">
        <div class="kick" id="{sid}-kick">{num}</div>
        <div class="name" id="{sid}-name">{name}</div>
        <div class="bar" id="{sid}-bar"></div>
        <div class="blurb" id="{sid}-blurb">{blurb}</div>
      </div>
""", f"""
    tl.fromTo("#{sid}-kick", {{opacity:0, x:-30}}, {{opacity:1, x:0, duration:0.45, ease:"power2.out"}}, 0.2);
    tl.fromTo("#{sid}-name", {{opacity:0, y:34}}, {{opacity:1, y:0, duration:0.6, ease:"power3.out"}}, 0.35);
    tl.fromTo("#{sid}-bar", {{width:0}}, {{width:420, duration:0.7, ease:"power2.inOut"}}, 0.7);
    tl.fromTo("#{sid}-blurb", {{opacity:0}}, {{opacity:1, duration:0.5}}, 1.0);
""")

# terminal (real output of tools/mcp-check, see capture/mcp-run.txt)
raw = (ROOT / "capture" / "mcp-run.txt").read_text(encoding="utf-8").splitlines()
keep = [l for l in raw if not l.startswith(("AUTHORIZATION_URL", "AUTH_REQUIRED", "RESULTS_WRITTEN", "TOKEN_EXCHANGE_OK"))]
# drop the long, clipped comment lines of get-issue-brief's tail; keep the first lines verbatim
lines = []
for l in keep:
    if l.startswith("- Ryan Lee (demo ...[+"):
        continue
    lines.append(l)
term_rows, script_rows = [], []
t = 2.2
for i, l in enumerate(lines):
    esc = l.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    cls = "call" if l.startswith("CALL") else ("tool" if l.startswith("  - ") else ("ok" if l.startswith("CONNECTED") else "out"))
    term_rows.append(f'<div class="ln {cls}" id="term-l{i}">{esc}</div>')
    script_rows.append(f'    tl.fromTo("#term-l{i}", {{opacity:0, x:-12}}, {{opacity:1, x:0, duration:0.25, ease:"power1.out"}}, {round(t,2)});')
    t += 0.35 if cls == "tool" else (0.8 if cls == "call" else 0.45)
    if i > 0 and lines[i - 1].startswith("CALL"):
        pass
scene_file("terminal", dur["terminal"], """
    .win { position:absolute; left:192px; top:150px; width:1536px; height:780px; border-radius:18px; background:#0D1117; border:1px solid #263041; overflow:hidden; box-shadow:0 30px 80px rgba(0,0,0,0.5); }
    .bar { height:58px; background:#161C27; display:flex; align-items:center; gap:10px; padding:0 22px; }
    .bar i { width:16px; height:16px; border-radius:50%; background:#3A4457; display:block; }
    .bar span { margin-left:18px; color:var(--muted); font-size:22px; font-family:'JetBrains Mono', monospace; }
    .body { padding:26px 34px; font-family:'JetBrains Mono', monospace; font-size:27px; line-height:1.42; color:#D7DEEA; }
    .cmd { color:#fff; margin-bottom:10px; white-space:nowrap; overflow:hidden; width:0; }
    .ln { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .call { color:var(--amber); margin-top:10px; }
    .tool { color:#8FD0A5; }
    .ok { color:#8FD0A5; }
    .cap { position:absolute; left:192px; top:78px; font-size:30px; color:var(--muted); font-weight:600; }
    .cap b { color:var(--ink); }
    .note { position:absolute; left:192px; top:944px; font-size:25px; color:var(--muted); font-weight:500; }
""", f"""
      <div class="cap"><b>An outside MCP client</b> calls Baton's tools (tools/mcp-check, official TypeScript SDK)</div>
      <div class="note">Run after the take-back, so get-handover reports no handover; get-issue-brief reads the live issue.</div>
      <div class="win">
        <div class="bar"><i></i><i></i><i></i><span>terminal</span></div>
        <div class="body">
          <div class="cmd" id="term-cmd">$ npm run check</div>
          {chr(10).join('          ' + r for r in term_rows)}
        </div>
      </div>
""", """
    tl.to("#term-cmd", {width:480, duration:1.2, ease:"steps(16)"}, 0.7);
""" + "\n".join(script_rows))

# hood
rows = [
    ("303", "unit tests", "Gathering, risk ranking, cover suggestion and the recap are deterministic. Every risk point carries a reason.", 3.0),
    ("Rovo", "agent with actions and a skill", "Actions read and save the draft; a reusable skill tells the agent how to write a state of play.", 8.6),
    ("6", "read-only MCP tools", "Any MCP client can ask what is waiting on you, or for the brief on one issue.", 11.6),
    ("Forge", "app: your data stays in Atlassian", "Baton runs on Atlassian and keeps its data there.", 13.3),
]
row_html, row_js = "", ""
for i, (big, small, desc, tt) in enumerate(rows):
    row_html += f"""
        <div class="r" id="hood-r{i}"><div class="big">{big}</div><div class="txt"><div class="s">{small}</div><div class="d">{desc}</div></div></div>"""
    row_js += f'    tl.fromTo("#hood-r{i}", {{opacity:0, x:60}}, {{opacity:1, x:0, duration:0.6, ease:"power3.out"}}, {tt});\n'
scene_file("hood", dur["hood"], """
    .glow.a { width:800px; height:800px; background:#2B5CE6; left:1300px; top:-300px; opacity:0.3; }
    .h { position:absolute; left:192px; top:110px; font-size:44px; font-weight:700; color:var(--amber); letter-spacing:0.14em; text-transform:uppercase; }
    .list { position:absolute; left:192px; top:210px; width:1536px; }
    .r { display:flex; align-items:center; gap:50px; height:180px; border-bottom:1px solid #26314A; }
    .big { width:330px; font-size:120px; font-weight:900; letter-spacing:-0.04em; color:var(--ink); text-align:right; }
    .s { font-size:48px; font-weight:800; }
    .d { font-size:30px; color:var(--muted); margin-top:8px; max-width:1000px; line-height:1.3; }
""", f"""
      <div class="glow a"></div>
      <div class="h" id="hood-h">Under the hood</div>
      <div class="list">{row_html}
      </div>
""", """
    tl.fromTo("#hood-h", {opacity:0, x:-30}, {opacity:1, x:0, duration:0.5, ease:"power2.out"}, 0.5);
""" + row_js)

# end
scene_file("end", dur["end"], """
    .glow.a { width:1000px; height:1000px; background:#F6A21E; left:700px; top:200px; opacity:0.28; }
    .wrap { position:absolute; left:0; right:0; top:260px; text-align:center; }
    .row { display:flex; justify-content:center; align-items:center; gap:36px; }
    h1 { font-size:190px; font-weight:900; letter-spacing:-0.045em; line-height:1; }
    .t1 { font-size:54px; font-weight:700; margin-top:40px; letter-spacing:-0.02em; }
    .t1 b { color:var(--amber); }
    .t2 { font-size:38px; color:var(--muted); margin-top:44px; font-weight:600; }
    .t3 { font-size:30px; color:var(--muted); margin-top:16px; font-weight:500; }
""", """
      <div class="glow a"></div>
      <div class="wrap">
        <div class="row"><div class="mark" id="end-mark"></div><h1 id="end-h1">Baton</h1></div>
        <div class="t1" id="end-t1">Out-of-office apps reassign your tickets.<br/><b>Baton hands over your work.</b></div>
        <div class="t2" id="end-t2">Codegeist 2026 &middot; Apps for Business Teams</div>
        <div class="t3" id="end-t3">Bonus categories: Best Agents &middot; Best app with Atlassian MCP</div>
      </div>
""", """
    tl.fromTo("#end-mark", {opacity:0, scale:0.6}, {opacity:1, scale:1, duration:0.6, ease:"back.out(1.6)"}, 0.3);
    tl.fromTo("#end-h1", {opacity:0, x:-30}, {opacity:1, x:0, duration:0.6, ease:"power3.out"}, 0.45);
    tl.fromTo("#end-t1", {opacity:0, y:24}, {opacity:1, y:0, duration:0.7, ease:"power3.out"}, 1.0);
    tl.fromTo("#end-t2", {opacity:0}, {opacity:1, duration:0.6}, 2.6);
    tl.fromTo("#end-t3", {opacity:0}, {opacity:1, duration:0.6}, 3.4);
""")
print("project written, total", TOTAL)
