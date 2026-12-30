"""Paths, artboard order, and the local browser used for rendering and checks."""
from pathlib import Path
import os
import shutil

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "UI"
PANELS = UI / "设计稿"
CUTS = UI / "切图"
PREVIEWS = UI / "预览"
VIDEOS = UI / "演示"
APP = ROOT / "index.html"
SINGLE = ROOT / "心跳节拍-单文件试玩.html"
GALLERY = UI / "界面总览.html"
FITTING = UI / "角色试摆.html"
MAIN_BOARD = PREVIEWS / "核心界面预览.png"
ALL_BOARD = PREVIEWS / "全部界面一览.png"
ROSTER_BOARD = PREVIEWS / "角色图鉴一览.png"
MOBILE_BOARD = PREVIEWS / "手机体验预览.png"
MOBILE_VIDEO = VIDEOS / "手机动效演示.mp4"
SOURCE = ["index.html", "ui.css", "tracks.js", "library.js", "character.js", "showroom.js", "screen-mode.js", "app.webmanifest", "pulse-data.js", "assets/heart-pop.js", "assets/ui-tap.js", "feedback.js", "stage.js", "app.js"]
MEMBERS = ["Haerin", "Minji", "Hanni", "Danielle", "Hyein"]

# 每一行对应一个可直接导出的界面状态。
SCREENS = [
    ("home", "首页", "选曲与角色"),
    ("song", "选择曲目", "选曲与角色"),
    ("song-night", "雪夜选曲", "选曲与角色"),
    ("role", "选择角色", "选曲与角色"),
    ("role-gallery-side", "角色图鉴", "选曲与角色"),
    ("load", "晴空转场", "舞台"),
    ("load-night", "雪夜转场", "舞台"),
    ("count", "倒计时", "舞台"),
    ("play", "晴空舞台", "舞台"),
    ("play-night", "雪夜走廊", "舞台"),
    ("pause", "暂停", "成绩与设置"),
    ("success", "演奏完成", "成绩与设置"),
    ("fail", "再接再厉", "成绩与设置"),
    ("records", "成绩册", "成绩与设置"),
    ("settings", "设置", "成绩与设置"),
    ("help1", "自动起跳", "玩法教学"),
    ("help2", "落点提示", "玩法教学"),
    ("help3", "命中判定", "玩法教学"),
    ("role-gallery-hop", "邦尼子正面", "角色造型"),
    ("role-gallery-back", "邦尼子背面", "角色造型"),
]
for name in MEMBERS:
    SCREENS.extend([
        ("role-gallery-" + name.lower(), name + " 3D", "角色造型"),
        ("role-gallery-" + name.lower() + "-pixel", name + " 像素", "角色造型"),
    ])

SCREENS.extend([
    ("studio", "角色试摆", "选曲与角色"),
    ("scenes", "选择舞台", "选曲与角色"),
    ("scene-blossom", "樱花花园", "舞台"),
    ("scene-orbit", "星环轨道", "舞台"),
    ("scene-lagoon", "水母幻海", "舞台"),
    ("scene-sunset", "落日天台", "舞台"),
])

def panel_path(index, short=False):
    title = SCREENS[index][1].replace(" ", "-")
    base = PANELS / "1080x1920" if short else PANELS
    return base / f"{index+1:02}-{title}.png"

def thumb_path(index, short=False):
    base = PANELS / "1080x1920" if short else PANELS
    return base / "缩略图" / f"{index+1:02}.jpg"

def launch(pw):
    folders = [Path(os.environ.get(key, ".")) for key in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA")]
    candidates = [Path(os.environ.get("HOP_BROWSER", "."))]
    candidates += [base / name for base in folders for name in (
        "Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe")]
    candidates += [Path(p) for p in (shutil.which("google-chrome"), shutil.which("chromium")) if p]
    browser = next((str(p) for p in candidates if p.is_file()), None)
    return pw.chromium.launch(headless=True, executable_path=browser)

READY = """async () => {
  if(typeof BonnieActor!=='undefined'){await BonnieActor.ready;await BonnieActor.load(current==='studio'||current==='roles'?roles[position]:runner());}
  await document.fonts.ready;
  await Promise.all([...document.images].filter(im=>im.hasAttribute('src')).map(im=>im.decode()));
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  if(window.artboard && active)active.paint();
}"""
