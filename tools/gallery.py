"""Build the offline gallery and capture the three contact sheets in Chromium."""
import json
import sys
from playwright.sync_api import sync_playwright
from ui_common import (ROOT, GALLERY, SCREENS, panel_path, thumb_path, launch, READY,
                       ALL_BOARD, MAIN_BOARD, ROSTER_BOARD, MOBILE_BOARD)

def rel(path):
    assert path.is_file(), path
    return path.relative_to(GALLERY.parent).as_posix()

def build_gallery():
    data=[dict(n=i+1,name=name,group=group,file=rel(panel_path(i)),thumb=rel(thumb_path(i)),
               shortFile=rel(panel_path(i,True)),shortThumb=rel(thumb_path(i,True)))
          for i,(_,name,group) in enumerate(SCREENS)]
    template=(ROOT/"tools"/"gallery-template.html").read_text(encoding="utf-8")
    GALLERY.write_text(template.replace("__SCREENS__",json.dumps(data,ensure_ascii=False)),encoding="utf-8")

def boards(browser):
    errors=[]
    for board,width,count,path in [("core",1540,5,MAIN_BOARD), ("cast",1860,12,ROSTER_BOARD),
                                    ("mobile",1920,12,MOBILE_BOARD),("all",1800,len(SCREENS),ALL_BOARD)]:
        if len(sys.argv)>1 and board not in sys.argv[1:]:
            continue
        tab=browser.new_page(viewport={"width":width, "height":820}, device_scale_factor=1)
        tab.on("pageerror",lambda e:errors.append(str(e)))
        tab.goto(GALLERY.as_uri()+"?board="+board,wait_until="load")
        tab.evaluate(READY)
        assert tab.locator(".tile").count()==count and not errors,errors
        assert tab.evaluate("document.body.scrollWidth<=innerWidth"),board
        path.parent.mkdir(parents=True,exist_ok=True)
        tab.screenshot(path=path,full_page=True)
        print(path.name,tab.evaluate("document.body.scrollWidth"),tab.evaluate("document.body.scrollHeight"),flush=True)
        tab.close()

def check(browser):
    errors=[]
    for width,height in [(320,568),(390,844),(686,722),(730,768),(900,740),(1280,830),(1920,1080)]:
        tab=browser.new_page(viewport={"width":width,"height":height},device_scale_factor=1,
                             is_mobile=width<600,has_touch=width<600)
        tab.on("pageerror",lambda e:errors.append(str(e)))
        tab.on("requestfailed",lambda req:errors.append(req.url))
        tab.goto(GALLERY.as_uri())
        tab.evaluate(READY)
        assert tab.evaluate("document.body.scrollWidth<=innerWidth")
        assert tab.evaluate("[...document.querySelectorAll('.dest a')].every(a=>a.scrollWidth<=a.clientWidth+2)")
        assert tab.locator(".tile").count()==len(SCREENS)
        tab.locator("nav button").last.click()
        assert tab.locator(".tile").count()==12
        tab.locator(".tile").first.click()
        tab.locator("dialog").wait_for()
        tab.evaluate("document.getElementById('view').decode()")
        assert tab.evaluate("document.getElementById('view').naturalWidth===1170")
        assert tab.locator("#close").bounding_box()["y"]+41<=height
        assert tab.locator("#heading").bounding_box()["y"]>=0
        tab.keyboard.press("ArrowLeft")
        tab.evaluate("document.getElementById('view').decode()")
        assert "Hyein" in tab.locator("#heading").inner_text()
        tab.locator("#next").click()
        tab.evaluate("document.getElementById('view').decode()")
        assert "正面" in tab.locator("#heading").inner_text()
        tab.keyboard.press("Escape")
        tab.locator("nav button").first.click()
        assert tab.locator(".tile").count()==len(SCREENS)
        tab.locator("#size").select_option("short")
        tab.evaluate(READY)
        first=tab.locator(".tile img").first
        rect=first.bounding_box()
        assert abs(rect["height"]/rect["width"]-16/9)<.01
        first.click()
        tab.evaluate("document.getElementById('view').decode()")
        assert tab.evaluate("document.getElementById('view').naturalWidth===1080")
        if width==1280:
            with tab.context.expect_page(timeout=4000) as popup:
                tab.locator("#download").click()
            pic=popup.value
            pic.wait_for_load_state("load")
            assert pic.evaluate("document.images[0].naturalWidth===1080")
            pic.close()
        assert tab.locator("#close").bounding_box()["y"]+41<=height
        tab.locator("#close").click()
        assert tab.evaluate("document.body.scrollWidth<=innerWidth")
        assert not errors, errors
        tab.close()
    print("Gallery layout, viewer, filtering and keyboard navigation passed on 7 viewports.")

if __name__=="__main__":
    build_gallery()
    with sync_playwright() as pw:
        browser=launch(pw)
        boards(browser)
        check(browser)
        browser.close()
