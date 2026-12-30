"""Pack and verify the full six-character playable project. Also smoke-test the extracted project."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_STORED, ZIP_DEFLATED
from playwright.sync_api import sync_playwright
import base64, hashlib, json,struct,sys
from ui_common import (ROOT, SINGLE, GALLERY, FITTING, CUTS, PREVIEWS, VIDEOS, MOBILE_BOARD,
                       MOBILE_VIDEO, MAIN_BOARD, ROSTER_BOARD, ALL_BOARD, SCREENS, SOURCE,
                       panel_path, thumb_path, READY, launch)

ARCHIVE=ROOT.parent/(ROOT.name+'-手机动感版.zip')
BASE='NewJeans-心跳节拍'
TOOLS=[
    "pulse.py","check_mobile.py","mobile_video.py","phone_preview.py","export_crew.py","render_crew.py","music_pack.py","crew_video.py","check_pack.py",
    "build.py","build_fitting.py","check_fitting.py","check_ui.py","control_sheet.py","bonnie_blender.py","render_bonnie.py",
    "export_ui.py","gallery-template.html","gallery.py","layers.py","package_ui.py","type.py","ui_common.py","showcase.py",
    "fitting/BunnyMesh.min.js","fitting/mesh.js","fitting/preview.html","fitting/preview.js","fitting/THREE-LICENSE.txt"
]
ASSETS={
    "sounds":["ui-tap.wav","heart-pop.wav"],
    "art":["albums.jpg","charms.png","day.png","disc.png","hero.png","logo.png","night.png","paper.jpg","blossom.png","orbit.png","lagoon.png","sunset.png"],
    "roles":["hop-icon.png","hop-front.png","hop-back.png","hop-side.png","hop-travel.png","hop-welcome.png","team-blue.jpg","team-pink.jpg","lime.jpg",
             "Minji.png","Hanni.png","Hyein.png","Haerin.png","Danielle.png"],
    "models":["邦尼子.glb","bonnie-model.js","来源.json"],
    "music":["attention.mp3","ditto.mp3"],"fonts":["HopUI.ttf","HopStrong.ttf","OFL-NotoSansSC.txt"]
}

def check_png(file,shape=None,alpha=False):
    with file.open("rb") as fp:header=fp.read(33)
    assert header.startswith(b"\x89PNG\r\n\x1a\n"),file
    if shape:assert struct.unpack(">II",header[16:24])==shape,file
    if alpha:assert header[25] in (4,6),file

def files():
    models=ROOT/"assets"/"models"
    info=json.loads((models/"来源.json").read_text(encoding="utf8"))
    glb=(models/"邦尼子.glb").read_bytes()
    assert hashlib.sha256(glb).hexdigest()==info["glbSHA256"]
    assert info['character']=='邦尼子' and info['source']=='心跳小兔.blend'
    model_data=base64.b64encode(glb)
    for out in [models/"bonnie-model.js",SINGLE,FITTING]:
        assert model_data in out.read_bytes(),out
    length=struct.unpack_from('<I',glb,12)[0]
    doc=json.loads(glb[20:20+length])
    assert doc["asset"]["extras"]["sourceSHA256"]==info["sourceSHA256"]
    assert len(doc['meshes'])==4 and len(doc['skins'][0]['joints'])==27
    assert not doc.get("cameras") and len(doc['animations'])==1
    entries=[SINGLE,GALLERY,FITTING,MAIN_BOARD,ROSTER_BOARD,ALL_BOARD,MOBILE_BOARD,MOBILE_VIDEO]
    entries+=[ROOT/k for k in SOURCE+["手机扫码试玩.cmd","README.md","使用说明.md","开发说明.md"]]
    check_png(MOBILE_BOARD,(1920,1527))
    entries.extend(PREVIEWS/f for f in ["角色试摆预览.png","邦尼子模型试摆示例.png","邦尼子视角预览.png","六人跑姿预览.png"])
    entries.extend(VIDEOS/f for f in ["邦尼子试玩演示.mp4","六人跑跳演示.mp4"])
    entries.append(models/'成员来源.json')
    for member in json.loads((models/'成员来源.json').read_text('utf8')):
        glb=models/member['glb']
        assert hashlib.sha256(glb.read_bytes()).hexdigest()==member['glbSHA256']
        entries.extend([glb,glb.with_suffix('.js')])
        entries.extend(ROOT/'assets/roles'/(member['character'].lower()+'-'+view+'.png') for view in ['front','side','back','icon'])
    tracks=ROOT/'assets/tracks'
    songs=json.loads((ROOT/'tracks.js').read_text('utf8').split('=',1)[1].strip().rstrip(';'))
    assert len(songs)==40
    entries.append(tracks/'来源.json')
    entries.extend(tracks/(s['id']+'.mp3') for s in songs)
    entries.extend(tracks/f'album-{i}.jpg' for i in range(1,13))
    entries+=[ROOT/"assets"/group/f for group,items in ASSETS.items() for f in items]
    entries+=[ROOT/"tools"/f for f in TOOLS]
    for i in range(len(SCREENS)):
        for short,shape in [(False,(1170,2532)),(True,(1080,1920))]:
            check_png(panel_path(i,short),shape)
            entries.extend([panel_path(i,short),thumb_path(i,short)])
    cut=CUTS
    entries+=[cut/f for f in ["控件一览.html","控件一览.png","映射.json"]]
    data=json.loads((cut/"映射.json").read_text(encoding="utf8"))
    assert len(data['controls'])==39 and len(data['roles'])==6
    for ctrl in data["controls"].values():
        file=cut/ctrl['file']
        check_png(file,(round(ctrl['width']*3),round(ctrl['height']*3)),alpha=True)
        entries.append(file)
    for r in data["roles"]:
        for layer in ["bg","ui"]:
            f=cut/r[layer]
            check_png(f,(1170,2532),alpha=layer=="ui")
            entries.append(f)
    for name in ["晴空","雪夜","樱花","星环","幻海","落日"]:
        f=cut/"舞台"/(name+"-HUD示例.png")
        check_png(f,(1170,2532),alpha=True);entries.append(f)
    assert len(entries)==len(set(entries))
    for p in entries:
        assert p.resolve().is_relative_to(ROOT.resolve()) and p.is_file() and p.stat().st_size>0,p
        assert '全新gemini-ui' not in p.parts
    return entries

def pack():
    entries=files()
    print("Checked",len(entries),"files, both screen sizes and all alpha channels.",flush=True)
    with ZipFile(ARCHIVE,"w",compression=ZIP_DEFLATED,compresslevel=5) as z:
        for p in sorted(entries):
            name=p.relative_to(ROOT).as_posix()
            mode=ZIP_STORED if p.suffix in ('.jpg','.png','.mp3','.mp4') else ZIP_DEFLATED
            z.write(p,BASE+"/"+name,compress_type=mode)
    print(ARCHIVE.name,round(ARCHIVE.stat().st_size/1024**2,2),'MiB',flush=True)

def smoke():
    with TemporaryDirectory(prefix="heartbeat-verified-") as temp:
        folder=Path(temp)
        with ZipFile(ARCHIVE) as z:
            assert not z.testzip()
            names=set(z.namelist())
            assert names=={BASE+"/"+p.relative_to(ROOT).as_posix() for p in files()}
            for name in names:assert (folder/name).resolve().is_relative_to(folder.resolve())
            z.extractall(folder)
        base=folder/BASE
        errors=[]
        with sync_playwright() as pw:
            b=launch(pw)
            p=b.new_page(viewport={"width":1100,"height":800},reduced_motion="reduce")
            p.set_default_timeout(25000)
            p.on("pageerror",lambda e:errors.append(str(e)))
            p.on("request",lambda r:errors.append(r.url[:100]) if r.url.startswith("http") else None)
            p.on("console",lambda e:errors.append(e.text[:210]) if e.type=="error" else None)
            p.goto((base/GALLERY.relative_to(ROOT)).as_uri())
            p.evaluate(READY)
            assert p.locator(".tile").count()==len(SCREENS)
            assert p.locator('nav a[href="预览/手机体验预览.png"]').count()==1
            movie=p.locator('nav a[href="演示/手机动效演示.mp4"]')
            assert movie.evaluate("""a=>new Promise((resolve,reject)=>{
                const v=document.createElement('video');
                v.muted=true;v.onloadedmetadata=()=>resolve(v.videoWidth===1080 && v.videoHeight===1920 && v.duration>30);
                v.onerror=()=>reject(Error('video metadata failed'));v.src=a.href;
            })""")
            p.locator('#size').select_option('short');p.evaluate(READY)
            p.locator(".open-app.fit").click()
            p.locator('body[data-ready="true"]').wait_for()
            p.locator('#scene canvas').wait_for()
            assert p.evaluate("role().name==='邦尼子' && role().local.builtin && duration()===8")
            p.locator('#roles button').nth(1).click()
            p.locator('#scene canvas').wait_for()
            assert p.locator('#now').inner_text().startswith('Haerin')
            p.locator('header .back').click()
            p.locator('.open-app:not(.fit)').click()
            p.locator('[data-do="songs"]').click()
            p.locator('[data-do="listen"]').click()
            p.wait_for_function("audition && playerAudio.currentTime>.1")
            p.locator('[data-do="listen"]').click()
            p.goto((base/CUTS.relative_to(ROOT)/"控件一览.html").as_uri())
            p.evaluate(READY)
            assert p.locator("a[target]").count()==39
            isolated=folder/"独立副本.html"
            isolated.write_bytes((base/SINGLE.name).read_bytes())
            p.goto(isolated.as_uri())
            p.evaluate(READY)
            assert p.evaluate("BonnieActor.loaded && BonnieActor.mode==='home'")
            assert p.locator('.home-nav .full-btn').is_visible()
            p.locator('[data-do="prefs"]').click()
            p.locator('#sensitivity').fill('130')
            p.locator('#guideSize').fill('110')
            p.locator('[data-do="panel:audio"]').click()
            assert p.locator('[data-do="switch:clickSfx"]').is_visible()
            p.locator('.pop .go').click()
            p.locator('[data-do="collection"]').click()
            p.locator('[data-do="role:1"]').click()
            p.locator('[data-do="turn"]').click()
            p.evaluate(READY)
            assert p.locator('canvas.avatar').count()==1 and p.evaluate('view===1 && roles[1].ready && roles[1].id==="haerin"')
            assert p.locator('input[type=file],[data-do="models"]').count()==0
            p.locator('[data-do="studio"]').click()
            p.locator('#fit-angle').fill('-43')
            p.locator('[data-do="pose-apply"]').click()
            p.locator('[data-do="confirm"]').click()
            p.evaluate(READY)
            assert p.evaluate("runner().id==='haerin' && BonnieActor.angle===-43")
            p.locator('[data-do="songs"]').click()
            p.locator('[data-do="scenes"]').click()
            assert p.locator('.scene-grid button').count()==6
            for im in p.locator('.scene-grid img').all():
                assert im.evaluate("async im=>{await im.decode();return im.naturalWidth>700}")
            p.locator('[data-do="venue:orbit"]').click()
            assert p.evaluate("track().env==='orbit'&&track().dark")
            p.locator('[data-do="cast"]').click()
            p.locator('[data-do="confirm"]').click()
            p.locator('[data-do="stage"]').click()
            p.locator('canvas.runner-live').wait_for()
            p.wait_for_function('active.run.time>0.05')
            p.locator('[data-do="pause"]').click()
            assert p.locator('#sensitivity').input_value()=='130' and p.locator('#guideSize').input_value()=='110'
            p.locator('[data-do="panel:audio"]').click()
            assert p.locator('.buzz-box').is_visible()
            assert not errors,errors
            b.close()
        print("Archive CRCs, extracted gallery, fitting, controls, playback and isolated demo passed.")

if __name__=="__main__":
    if "--verify" not in sys.argv:pack()
    smoke()
