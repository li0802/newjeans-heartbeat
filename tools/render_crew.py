"""从正式 WebGL 渲染路径输出角色后备图和骨骼动作检查表。"""
from ui_common import ROOT, MEMBERS, PREVIEWS, launch
from playwright.sync_api import sync_playwright
import base64

def render(browser):
    page=browser.new_page(viewport={'width':1300,'height':1240})
    page.on('pageerror',lambda e:print(e))
    page.set_content("""<!doctype html><style>
    body{margin:0;background:linear-gradient(140deg,#e3f4ff,#fff3f7 55%,#f4eaff);color:#20244b;font:700 20px Arial,'Microsoft YaHei'}
    main{display:grid;grid-template-columns:130px repeat(6,1fr);text-align:center;align-items:center;padding:10px 15px}
    img{width:185px;margin:auto;filter:drop-shadow(0 5px 3px #26397626)}
    header{display:flex;padding:18px 45px;justify-content:space-between;align-items:center;color:#354884;border-bottom:1px solid #b3c8f2}
    header b{font:900 italic 28px Arial}header strong{font-size:24px;letter-spacing:2px}
    em{font:900 italic 21px Arial}
    </style><header><strong>心跳节拍　✦　角色与跑姿</strong><b>NewJeans</b></header>
    <main><span></span><span>待机</span><span>招手</span><span>迈步</span><span>腾空</span><span>落地</span><span>背面</span></main>""")
    page.add_script_tag(path=str(ROOT/'tools/fitting/BunnyMesh.min.js'))
    page.evaluate('window.CREW_GLB={}')
    for name in ['hop',*MEMBERS]:
        page.add_script_tag(path=str(ROOT/'assets/models'/('bonnie-model.js' if name=='hop' else name+'.js')))
        images=page.evaluate("""async name=>{
          const model=await BunnyMesh.loadModel(BunnyMesh.unpack(name==='hop'?window.BONNIE_GLB:CREW_GLB[name.toLowerCase()]));
          const snap=(angle,step,t=0,width=640,scale=107,y=0)=>model.draw({
            width,square:true,clip:0,angle,scale,y,x:0,light:100,step,inPlace:true
          },t).toDataURL();
          const main=document.querySelector('main'),title=document.createElement('em');
          title.innerText=name==='hop'?'邦尼子':name;main.append(title);
          for(const [deg,step,time] of [[0,null,0],[12,null,5.84],[-52,.25],[-88,.58],[-80,.99],[162,1.56]]){
            const img=new Image();img.src=snap(deg,step,time,370);await img.decode();main.append(img);
          }
          const shots={front:snap(0),side:snap(-69),back:snap(180),icon:snap(0,null,0,192,152,53)};
          model.dispose();
          return shots;
        }""",name)
        if name!='hop':
            for key,url in images.items():
                (ROOT/'assets/roles'/f'{name.lower()}-{key}.png').write_bytes(base64.b64decode(url.split(',')[1]))
        print(name,flush=True)
    page.screenshot(path=PREVIEWS/'六人跑姿预览.png',full_page=True)
    page.close()
if __name__=='__main__':
    with sync_playwright() as pw:
        b=launch(pw)
        render(b)
        b.close()
