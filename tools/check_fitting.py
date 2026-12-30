"""Test the six built-in models, rotation, movement and PNG export."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
from ui_common import FITTING as PAGE, PREVIEWS, launch
import struct

def export(page, folder, label):
    with page.expect_download(timeout=9000) as d:
        page.locator('#save').click()
    out=folder/(label+'.png')
    d.value.save_as(out)
    with out.open('rb') as f:
        header=f.read(24)
    assert header.startswith(b'\x89PNG') and struct.unpack('>II',header[16:24])==(1170,2532)
    assert out.stat().st_size>1000000
    return out

def check(browser,folder):
    errors=[]
    p=browser.new_page(viewport={'width':1230,'height':872},accept_downloads=True)
    p.set_default_timeout(6000)
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("console",lambda m:errors.append(m.text[:200]) if m.type=="error" else None)
    p.on("request",lambda r:errors.append(r.url[:100]) if r.url.startswith("http") else None)
    p.goto(PAGE.as_uri())
    p.locator('body[data-ready="true"]').wait_for()
    p.locator('#scene canvas').wait_for()
    assert p.evaluate("role().local.builtin && role().name==='邦尼子' && duration()===8")
    for w,h in [(320,568),(375,812),(390,844),(800,700),(812,680),(1010,768),(1440,960)]:
        p.set_viewport_size({'width':w,'height':h})
        assert p.evaluate("document.body.scrollWidth<=innerWidth"),(w,h)
        assert p.evaluate("""() => {
          return [...document.querySelectorAll('.sheet button')].filter(el=>el.offsetWidth)
                  .every(el=>el.scrollWidth<=el.clientWidth+2)
        }"""), (w,h)
    for i in range(6):
        p.locator('#roles button').nth(i).click()
        p.locator('#scene canvas').wait_for()
        p.locator('#clip').select_option('-2')
        p.locator('#time').fill('425')
        assert p.evaluate("role().params.clip===-2 && duration()===2")
        p.locator('#clip').select_option('0')
        assert p.evaluate('current')==i
    p.locator('#hits button[aria-label="下一个角色"]').click()
    p.locator('#scene canvas').wait_for()
    assert p.evaluate("current===0")
    p.locator('#views button').nth(2).click()
    assert p.evaluate('role().params.view===2 && role().params.angle===180')
    p.locator('#roles button').nth(1).click()
    p.locator('#scene canvas').wait_for()
    assert p.evaluate("role().name==='Haerin'&&!document.querySelector('input[type=file]')")
    box=p.locator('#scene').bounding_box()
    x=box['x']+box['width']/2;y=box['y']+box['height']/2
    p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+50,y-20,steps=3);p.mouse.up()
    assert p.evaluate("role().params.angle>45 && role().params.x===0")
    p.locator('#drag-mode button').last.click()
    p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+20,y-20,steps=3);p.mouse.up()
    assert p.evaluate("role().params.x>10 && role().params.y<-10")
    p.locator('#angle').fill('-75')
    p.locator('#light').fill('89')
    p.locator('#scale').fill('95')
    p.locator('#roles button').nth(3).click()
    p.locator('#scene canvas').wait_for()
    p.locator('#roles button').nth(1).click()
    p.locator('#scene canvas').wait_for()
    assert p.evaluate("role().params.angle===-75 && role().params.light===89 && role().params.scale===95")
    p.locator('#reset').click()
    p.locator('#scene canvas').wait_for()
    assert p.evaluate("role().params.angle===0 && role().params.light===100")
    original=export(p,folder,"model-a")
    p.locator('#play').click();p.wait_for_timeout(350);p.locator('#play').click()
    assert p.evaluate('!playing && role().params.time>0')
    p.locator('#time').fill("730")
    assert p.evaluate('Math.abs(role().params.time/duration()-.73)<.001')
    p.locator('#angle').fill('10')
    transformed=export(p,folder,"model-b")
    assert original.read_bytes()!=transformed.read_bytes()
    p.locator('#reset').click()
    p.locator('#scene canvas').wait_for()
    p.screenshot(path=PREVIEWS/'角色试摆预览.png')
    p.locator('#roles button').first.click()
    p.locator('#scene canvas').wait_for()
    p.locator('#reset').click()
    p.locator('#scene canvas').wait_for()
    p.locator('#angle').fill('24')
    export(p,PREVIEWS,"邦尼子模型试摆示例")
    print("7 responsive layouts, all 6 roles, drag rotation, movement, playback, reset, PNG export passed.")
    p.close()
    assert not errors,errors

if __name__=="__main__":
    with sync_playwright() as pw, TemporaryDirectory(prefix="hop-ui-") as folder:
        browser=launch(pw)
        check(browser,Path(folder))
        browser.close()
