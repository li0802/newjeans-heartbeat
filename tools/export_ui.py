"""从同一套界面代码导出原图与缩略图。运行 python tools/export_ui.py。"""
from playwright.sync_api import sync_playwright
from ui_common import ROOT, PANELS, APP, SCREENS, panel_path, thumb_path, launch, READY
import sys

def export(browser, requested, short=False):
    errors = []
    w,h=(360,640) if short else (390,844)
    print(f"Rendering {w*3} x {h*3}")
    tab = browser.new_page(viewport={"width":w, "height":h}, device_scale_factor=3,
                           is_mobile=True, has_touch=True, reduced_motion="no-preference")
    tab.on("pageerror", lambda e: errors.append(str(e)))
    tab.on("requestfailed", lambda r: errors.append(r.url))
    tab.goto(APP.as_uri()+"?proof=1", wait_until="load")
    pics = [p.relative_to(ROOT).as_posix() for p in (ROOT / "assets").rglob("*")
            if p.suffix.lower() in (".jpg", ".png")]
    tab.evaluate("""async paths=>{
      window.readyImages=paths.map(path=>{let im=new Image();im.src=path;return im});
      await Promise.all(window.readyImages.map(im=>im.decode()));
    }""", pics)
    PANELS.mkdir(parents=True,exist_ok=True)
    thumb_path(0,short).parent.mkdir(parents=True,exist_ok=True)
    for i, (key, title, section) in enumerate(SCREENS):
        if requested and key not in requested and str(i+1) not in requested:
            continue
        tab.evaluate("key=>artboard(key)", key)
        tab.evaluate(READY)
        assert tab.evaluate("document.fonts.check('900 22px Hop', '节拍')"), "UI 字体未就绪"
        assert not errors, errors
        tab.screenshot(path=panel_path(i,short), type="png", scale="device")
        tab.screenshot(path=thumb_path(i,short), type="jpeg", quality=94, scale="css")
        print(f"{i+1:02}  {title}   {key}", flush=True)
    tab.close()
    assert not errors, errors

if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = launch(pw)
        args=set(sys.argv[1:])-{"--short","--tall"}
        if "--short" not in sys.argv: export(browser, args)
        if "--tall" not in sys.argv: export(browser, args, short=True)
        browser.close()
