"""整首音频离线抽听与谱面、渲染、筛选回归。可用 --single 验证单个 HTML。"""
from ui_common import ROOT,APP,SINGLE,launch,READY
from check_ui import click,ensure,scoring,ERRORS
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from pathlib import Path
from shutil import copyfile
import sys,hashlib,json,base64

def assets():
    folder=ROOT/'assets/models'
    for item in [json.loads((folder/'来源.json').read_text('utf8')),*json.loads((folder/'成员来源.json').read_text('utf8'))]:
        raw=(folder/item['glb']).read_bytes()
        assert hashlib.sha256(raw).hexdigest()==item['glbSHA256']
        script='bonnie-model.js' if item['character']=='邦尼子' else item['character']+'.js'
        assert base64.b64encode(raw) in (folder/script).read_bytes()
    print('6 model hashes verified')

def verify(browser,src):
    p=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce',has_touch=True,is_mobile=True)
    p.context.set_offline(True)
    p.set_default_timeout(30000)
    p.on('pageerror',lambda e:ERRORS.append(str(e)))
    p.on('console',lambda m:ERRORS.append(m.text[:170]) if m.type=='error' else None)
    p.on('request',lambda req:ERRORS.append(req.url[:160]) if req.url.startswith('http') or (src!=APP and req.url.startswith('file:') and req.url!=src.as_uri()) else None)
    p.goto(src.as_uri())
    p.evaluate(READY)
    ensure(p,'BonnieActor.loaded && songs.length===40 && roles.length===6')
    scoring(p)
    click(p,'songs');click(p,'catalog')
    p.locator('#filter').select_option('10')
    assert p.locator('.catalog-item:visible').count()==12
    p.locator('#find').fill('Hype Boy')
    assert p.locator('.catalog-item:visible').count()==2
    click(p,'pick:29')
    ensure(p,'prefs.song===29 && !modal')
    p.evaluate("prefs.muted=true;updateAudio()")
    for i in range(40):
        result=p.evaluate("""async i=>{
          selectSong(i);
          const s=track(),img=new Image();img.src=s.cover;await img.decode();
          const a=playerAudio;a.src=audioSource(s);
          await a.play();
          const duration=a.duration;
          await new Promise((ok,fail)=>{
            a.onseeked=ok;a.onerror=fail;a.currentTime=s.length-.4;
          });
          a.pause();a.onseeked=a.onerror=null;
          return [s.id,duration,s.length,Math.abs(s.length-duration),a.currentTime,s.beats.length,s.preview];
        }""",i)
        assert result[3]<.1 and result[4]>result[2]-1 and result[6]+15<result[2],result
        if (i+1)%10==0:print('offline audio',i+1,flush=True)
    for i in range(6):
        p.evaluate("""i=>{prefs.song=i%2;toCast("songs");selectRole(i)}""",i)
        p.locator('canvas.avatar').wait_for()
        click(p,'run-pose')
        p.wait_for_function("BonnieActor.mode==='run'")
        p.wait_for_timeout(95)
        assert p.evaluate("""async()=>{
          const el=document.querySelector('canvas.avatar'),before=el.toDataURL();
          await new Promise(r=>setTimeout(r,185));
          return before!==el.toDataURL();
        }""")
        click(p,'confirm');click(p,'stage')
        p.locator('canvas.runner-live').wait_for()
        ensure(p,f"BonnieActor.mode==='road' && runner()===roles[{i}]")
        p.evaluate("show('songs')")
    print('6 live animated cast views and stage models',flush=True)
    p.reload();p.evaluate(READY)
    p.wait_for_function("BonnieActor.mode==='home'")
    ensure(p,"runner().id==='hyein'")
    click(p,'songs')
    p.evaluate('selectSong(14)')
    click(p,'listen')
    p.wait_for_function("audition && playerAudio.currentTime>track().preview+.15")
    p.wait_for_function("!audition && playerAudio.paused")
    ensure(p,'Math.abs(playerAudio.currentTime-track().preview-15)<.35')
    p.close()
    assert not ERRORS,ERRORS
    print('isolated' if src!=APP else 'folder','all checks passed',flush=True)

if __name__=='__main__':
    assets()
    with TemporaryDirectory() as temp,sync_playwright() as pw:
        source=APP
        if '--single' in sys.argv:
            source=Path(temp)/'独立副本.html'
            copyfile(SINGLE,source)
        b=launch(pw)
        verify(b,source)
        b.close()
