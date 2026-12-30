"""Render fallback PNGs from the same packaged WebGL model, including eye and scarf materials."""
import base64
from playwright.sync_api import sync_playwright
from ui_common import ROOT, PREVIEWS, launch

# 角度、原动画秒数、逻辑大小、位置、像素宽度。
VIEWS={
    "front":(0,0,107,0,0,1170),
    "side":(-69,0,107,0,0,1170),
    "back":(180,0,107,0,0,1170),
    "welcome":(8,5.84,107,0,0,1170),
    "travel":(35,5.45,105,0,0,900),
    "icon":(-2,0,149,0,35,270),
}

def render(browser):
    p=browser.new_page(viewport={"width":1170,"height":1170})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_content('<html><style>body{margin:0}canvas{display:block}</style></html>')
    for file in ["tools/fitting/BunnyMesh.min.js","assets/models/bonnie-model.js"]:
        p.add_script_tag(path=str(ROOT/file))
    p.evaluate("""async()=>{window.mesh=await BunnyMesh.loadModel(BunnyMesh.unpack(window.BONNIE_GLB))}""")
    out=ROOT/"assets/roles"
    for key,(a,t,s,x,y,w) in VIEWS.items():
        p.set_viewport_size({"width":w,"height":w})
        p.evaluate("""([angle,t,scale,x,y,width])=>{
          const el=mesh.draw({clip:0,square:true,angle,scale,x,y,width,light:100},t);
          document.body.replaceChildren(el);
        }""",[a,t,s,x,y,w])
        p.screenshot(omit_background=True,path=out/('hop-'+key+'.png'))
        print("邦尼子",key,w)
    # 同一个镜头和同一比例核对四个方向与原文件的挥手动作。
    p.set_viewport_size({"width":1660,"height":576})
    font=base64.b64encode((ROOT/"assets/fonts/HopUI.ttf").read_bytes()).decode("ascii")
    p.evaluate("""async font=>{
      const face=new FontFace('BonnieUI','url(data:font/ttf;base64,'+font+')',{weight:'100 900'});
      document.fonts.add(await face.load());
      const style=document.createElement('style');
      style.textContent=`
        body{margin:0;background:linear-gradient(165deg,#fff3ec,#fbdac9 54%,#fee5ee);color:#332943;font:800 25px BonnieUI,"Microsoft YaHei",sans-serif}
        header{margin:0 48px;border-bottom:1px solid #ad738754;height:91px;display:flex;align-items:center;gap:25px}
        header strong{font-size:39px;letter-spacing:3px}
        header i{height:24px;width:1px;background:#945b735e}
        header small{color:#775667;letter-spacing:1px;font-weight:700}
        header b{margin-left:auto;font:italic 900 28px "Arial Black",sans-serif;color:#74425c}
        main{display:flex;justify-content:space-evenly;align-items:center}
        figure{margin:13px 0 0;position:relative;display:flex;flex-direction:column;align-items:center}
        figure:before{content:'';position:absolute;z-index:-1;bottom:57px;width:145px;height:20px;background:radial-gradient(ellipse,#aa5b6855,transparent 69%)}
        figure img{display:block;width:400px;height:400px}
        figcaption{font-size:19px;font-weight:800;line-height:1.5;letter-spacing:4px;background:#fff9;border:1px solid #924a6544;border-radius:30px;padding:4px 22px 5px 26px;color:#64344e}
      `;
      document.head.appendChild(style);
      document.body.innerHTML='<header><strong>邦尼子</strong><i></i><small>3D 角色预览</small><b>NewJeans</b></header><main></main>';
      for(const [name,angle,t] of [['正面',0,0],['侧面',-90,0],['背面',180,0],['挥手',10,5.84]]){
        const img=new Image();
        img.src=mesh.draw({square:true,width:1170,x:0,y:0,light:100,angle,clip:0,scale:107},t).toDataURL('image/png');
        await img.decode();
        const fig=document.createElement('figure'),label=document.createElement('figcaption');
        label.textContent=name;fig.append(img,label);document.querySelector('main').append(fig);
      }
      await document.fonts.ready;
    }""",font)
    p.screenshot(path=PREVIEWS/"邦尼子视角预览.png")
    assert not errors,errors
    p.close()

if __name__=="__main__":
    with sync_playwright() as pw:
        b=launch(pw)
        render(b)
        b.close()
