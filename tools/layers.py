"""Export reusable transparent UI layers and buttons directly from the live DOM."""
import json
from playwright.sync_api import sync_playwright
from ui_common import CUTS as OUT, APP, READY, launch

FRAME=OUT/"选角"
WIDGETS=OUT/"控件"
HUD=OUT/"舞台"
STYLE = """
html,body,#player{background:transparent!important;box-shadow:none!important}
.surround{display:none!important}
body[data-pass] .model-view :is(.avatar,.photo-card,.pixel-view){visibility:hidden}
body[data-pass="bg"] .cast :is(.bar,.model-no,.round,.floating-star,.floating-heart,.profile,.role-tray){visibility:hidden}
body[data-pass="ui"] .cast{background:none}
body[data-pass="ui"] .cast:before,body[data-pass="ui"] .cast :is(.model-orbit,.model-heart,.platform,.decos){visibility:hidden}
body[data-pass="ui"] .slot[aria-pressed=true] em{background:#ddff6e;color:var(--ink)}
body[data-pass="hud"] .arena{background:none}
body[data-pass="hud"] .arena:before, body[data-pass="hud"] :is(canvas,#stage-art,.stage-shade,.arrival,#damage,#hurt-edge){visibility:hidden!important}
#isolated{position:absolute;inset:0;display:grid;place-items:center}
#isolated>.go{width:350px}
#isolated>.soft{width:167px}
#isolated>.round{position:relative}
#isolated .shine{visibility:hidden}
#isolated>.platform{position:relative;bottom:auto;left:auto;width:224px;height:62px}
#isolated>.rack{width:350px}
"""
STAGE = """idx=>{
  artboard(idx?'role-'+roles[idx].id:'role');
  const $q=sel=>document.querySelector(sel);
  document.querySelectorAll('.model-link,.pose-toggle').forEach(el=>el.remove());
  $q('.role-annotation').innerHTML=icon('check',16)+'造型预览';
  $q('.role-tray .go').outerHTML=primary('export','保存效果图','check');
  $q('.bar .audio-btn').outerHTML=round('reset','replay','还原');
  const s=$q('.slot[aria-pressed=true] em');
  if(idx)$q('.slot:first-child em').innerHTML=icon('star',12);
  s.innerHTML=icon('check',12);
  const getRect=el=>{
    const {x,y,width,height}=el.getBoundingClientRect();
    return [x,y,width,height].map(n=>Math.round(n*10)/10);
  };
  return {
    name:roles[idx].name,id:roles[idx].id,tint:roles[idx].tint,
    view:getRect($q('.model-view')),platform:getRect($q('.platform')),
    buttons:Object.fromEntries([...document.querySelectorAll('[data-do]')].map(b=>[b.dataset.do,getRect(b)]))
  };
}"""

def export(browser):
    for part in [FRAME,WIDGETS,HUD]:
        part.mkdir(parents=True,exist_ok=True)
    page=browser.new_page(viewport={"width":390,"height":844},device_scale_factor=3,
                          is_mobile=True,has_touch=True,reduced_motion="reduce")
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(APP.as_uri()+"?proof=1")
    page.add_style_tag(content=STYLE)
    page.evaluate("""async () => {
      let imgs=['charms','day','night'].map(k=>stageArt(k)).concat(assetUrl('assets/art/paper.jpg'));
      await Promise.all(imgs.map(src=>{const im=new Image();im.src=src;return im.decode()}));
    }""")
    data={"width":390,"height":844,"scale":3,"roles":[],"controls":{}}
    for i in range(page.evaluate("roles.length")):
        info=page.evaluate(STAGE,i)
        for layer in ["bg","ui"]:
            page.evaluate("v=>document.body.dataset.pass=v",layer)
            page.evaluate(READY)
            filename=info["id"]+"-"+layer+".png"
            page.screenshot(path=FRAME/filename,omit_background=True)
            info[layer]="选角/"+filename
        data["roles"].append(info)
        print("fitting layers:",info["name"],flush=True)
    page.evaluate("document.body.dataset.pass='hud'")
    for key,title in [("play","晴空"),("play-night","雪夜"),("scene-blossom","樱花"),("scene-orbit","星环"),("scene-lagoon","幻海"),("scene-sunset","落日")]:
        page.evaluate("key=>artboard(key)",key)
        page.evaluate(READY)
        page.screenshot(path=HUD/(title+"-HUD示例.png"),omit_background=True)
    page.evaluate("""()=>{
      delete document.body.dataset.pass;
      show('home');$('screen').innerHTML='<div id="isolated"></div>';
    }""")
    def shot(name,expr):
        box=page.evaluate("""expr=>{
          const div=document.querySelector('#isolated');
          div.innerHTML=Function('return '+expr)();
          const r=div.firstElementChild.getBoundingClientRect();
          if(div.firstElementChild.classList.contains('platform')){
            return {x:18,y:Math.floor(r.top)-20,width:354,height:Math.ceil(r.height)+88};
          }
          return {x:Math.floor(r.x)-12,y:Math.floor(r.y)-10,width:Math.ceil(r.width)+24,height:Math.ceil(r.height)+26};
        }""",expr)
        page.evaluate(READY)
        page.screenshot(path=WIDGETS/(name+'.png'),clip=box,omit_background=True)
        data["controls"][name]={"width":box["width"],"height":box["height"],"file":"控件/"+name+".png"}
    for name in ["back","left","right","replay","gear","help","sound","mute","play","pause","close","spin","home","lock","check"]:
        shot("icon-"+name,"round('preview','"+name+"','')")
    for label,icon in [("开始游戏","play"),("选择角色","bun"),("开始挑战","play"),("继续游戏","play"),("再玩一次","replay"),("下一步","right"),("完成","check")]:
        shot("主按钮-"+label,"primary('preview','"+label+"','"+icon+"')")
    for label,icon in [("下一首","next"),("返回选曲","notes"),("重新开始","replay")]:
        shot("副按钮-"+label,"sub('preview','"+label+"','"+icon+"')")
    for i,name in enumerate(["爱心","星星","音符","耳机","奖杯","蝴蝶","磁带","钻石","手柄"]):
        shot("装饰-"+name,"charm("+str(i)+",120)")
    shot("空白-主按钮","'<button class=go></button>'")
    shot("空白-副按钮","'<button class=soft></button>'")
    shot("空白-圆形按钮","'<button class=round></button>'")
    shot("选角-头像栏","(()=>{position=0; const e=document.createElement('div');e.innerHTML=cast();return e.querySelector('.rack').outerHTML})()")
    shot("选角-展台","'<div class=platform></div>'")
    assert not errors,errors
    (OUT/"映射.json").write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
    print("controls:",len(data["controls"]), "positions:",data["roles"][0]["view"])
    page.close()

if __name__=="__main__":
    with sync_playwright() as pw:
        browser=launch(pw)
        export(browser)
        browser.close()
