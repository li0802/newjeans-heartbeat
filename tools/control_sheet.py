"""Clickable index for UI elements. Images stay separate for the game's UI tools."""
import json
from html import escape
from ui_common import CUTS as OUT, READY, launch
from playwright.sync_api import sync_playwright

PAGE=OUT/"控件一览.html"
ICONS=["返回","上一项","下一项","重来","设置","帮助","声音","静音","播放","暂停","关闭","旋转","首页","锁定","确认","空白"]
TEMPLATE="""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>心跳节拍 · 透明控件</title>
<link rel="icon" href="../../assets/roles/hop-icon.png">
<style>
@font-face{font-family:Hop;src:url("../../assets/fonts/HopUI.ttf") format("truetype");font-weight:100 900;font-display:swap}
*{box-sizing:border-box} body{color:#182044;font:700 15px/1.5 Hop,"Microsoft YaHei",sans-serif;margin:0;
background:radial-gradient(circle,#fff9 1px,transparent 1.4px) 0 0/14px 14px,linear-gradient(155deg,#afe1ff,#edf4ff 35%,#faedff 72%,#ffdbef)}
main{width:min(94%,1380px);margin:auto;padding:29px 0 36px}
header,section,h1,h2{margin:0}header,h2{display:flex;align-items:center;gap:20px}header{padding-bottom:14px}
h1{font-size:29px;font-weight:900;letter-spacing:1px;text-shadow:0 2px white}h2{font-size:19px;margin:17px 0 9px 5px;font-weight:900;gap:10px}
h2 b{border-radius:19px;padding:4px 10px;font:900 13px/1.1 Arial,sans-serif;color:white;background:#222a57}
header img{width:216px;transform:rotate(-6deg);filter:drop-shadow(0 3px 0 #18204455)}
small{display:block;color:#4d597c;font-size:14px;font-weight:650}
.swatches{margin-left:auto;display:flex;gap:12px}
.swatches span{display:grid;justify-items:center;gap:5px;font:800 12px/1.4 Arial,sans-serif}
.swatches i{display:block;width:39px;height:39px;border:1.5px solid #182044;border-radius:50%;box-shadow:0 2px #182044,inset 0 0 0 3px #fff8}
section{display:grid;align-items:center;gap:7px;grid-template-columns:repeat(var(--columns),minmax(0,1fr));border-radius:24px;box-shadow:0 3px #253057;border:1.9px solid #182044;
background:#ffffffae;padding:13px 14px 16px}
a{display:grid;justify-items:center;align-items:center;gap:5px;text-align:center;color:inherit;text-decoration:none;border-radius:12px;font-size:14px;padding:4px}
a:hover{background:#f2d9ff88}a:focus-visible{outline:3px solid #3b40e6}
a img{max-width:100%;width:auto;height:128px;object-fit:contain;display:block}
.icons img{height:64px}.buttons img{height:75px}.stage img{height:116px}
.stage{padding:12px 22px}
@media(max-width:1150px){.icons{--columns:8!important}.buttons{--columns:3!important}.swatches{display:none}}
@media(max-width:735px){header img{width:130px}h1{font-size:22px}.icons{--columns:4!important}.buttons{--columns:2!important}.trinkets{--columns:3!important}.stage{--columns:1!important}.buttons img{height:60px}}
@media(max-width:510px){header{display:block}header img{margin-bottom:15px}.buttons{--columns:1!important}.buttons img{height:auto;width:100%;max-height:76px}a img{height:84px}small{font-size:12px}}
</style>
</head><body><main><header>
<img src="../../assets/art/logo.png" alt="NewJeans">
<div><h1>心跳节拍 · 透明控件</h1><small>39 个独立 PNG　·　点击控件可打开原图</small></div>
<div class="swatches">__COLORS__</div></header>__SECTIONS__</main></body></html>"""

def create():
    controls=json.loads((OUT/"映射.json").read_text(encoding="utf-8"))["controls"]
    all_names=list(controls)
    sections=[
        ("立体装饰","trinkets",9,[k for k in all_names if k.startswith("装饰-")]),
        ("导航与操作","icons",16,[k for k in all_names if k.startswith("icon-")]+["空白-圆形按钮"]),
        ("主按钮与辅助按钮","buttons",4,[k for k in all_names if k.startswith("主按钮-")]+["空白-主按钮"]+
          [k for k in all_names if k.startswith("副按钮-")]+["空白-副按钮"]),
        ("角色选择","stage",2,["选角-头像栏","选角-展台"])]
    body=[]
    assert sorted(k for group in sections for k in group[3])==sorted(all_names)
    for title,group,col,names in sections:
        body.append(f'<h2><b>{len(names):02}</b>{title}</h2><section class="{group}" style="--columns:{col}">')
        for i,k in enumerate(names):
            file=escape(controls[k]["file"])
            label=ICONS[i] if group=="icons" else k.split("-")[-1]
            name="" if group=="buttons" else label
            body.append(f'<a href="{file}" target="_blank" rel="noopener" aria-label="打开{k}" title="{k}"><img src="{file}" alt="{label}">{name}</a>')
        body.append('</section>')
    colors=['#4CAAFF','#FF77B1','#FFE85B','#B3F94B','#182044','#FFFEFE']
    swatches="".join(f'<span><i style="background:{col}"></i>{col}</span>' for col in colors)
    PAGE.write_text(TEMPLATE.replace('__COLORS__',swatches).replace('__SECTIONS__',''.join(body)),encoding="utf-8")

if __name__=="__main__":
    create()
    with sync_playwright() as pw:
        b=launch(pw)
        p=b.new_page(viewport={'width':1440,'height':900})
        p.goto(PAGE.as_uri())
        p.evaluate(READY)
        assert p.locator("a[target]").count()==39
        p.screenshot(path=OUT/"控件一览.png",full_page=True)
        with p.context.expect_page(timeout=4000) as popup:p.locator('a').first.click()
        original=popup.value
        original.wait_for_load_state('load')
        assert original.evaluate('document.images[0].naturalWidth>300')
        original.close()
        print('All 39 icons loaded, original PNG link checked.')
        for w in [320,375,768,1280]:
            p.set_viewport_size({'width':w,'height':740})
            assert p.evaluate("document.body.scrollWidth<=innerWidth")
        b.close()
