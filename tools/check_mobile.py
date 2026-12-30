"""真实触摸事件、试摆、舞台记忆、频带、震动调度和受伤动效。震动使用浏览器桩，不代替真机。"""
from pathlib import Path
import struct,sys
from playwright.sync_api import sync_playwright
from ui_common import APP,SINGLE,READY,launch
from check_ui import ensure,ERRORS

def mobile(browser,source):
    p=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True)
    p.context.set_offline(True)
    p.set_default_timeout(22000)
    p.on('pageerror',lambda e:ERRORS.append(str(e)))
    p.on('console',lambda m:ERRORS.append(m.text[:170]) if m.type=='error' else None)
    p.on('request',lambda r:ERRORS.append('External request '+r.url[:60]) if r.url.startswith('http') else None)
    p.add_init_script("""window.buzzes=[];window.effects=[];window.rates=[];
      Object.defineProperty(navigator,'vibrate',{configurable:true,value:v=>{buzzes.push(v);return true}});
      const play=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        effects.push(this.buffer.duration);rates.push(this.playbackRate.value);return play.apply(this,args)};
    """)
    p.goto(source.as_uri())
    p.evaluate(READY)
    cdp=p.context.new_cdp_session(p)
    def gesture(positions):
        for i,pts in enumerate(positions):
            cdp.send("Input.dispatchTouchEvent",{"type":"touchStart" if not i else "touchMove",
                "touchPoints":[{'x':x,'y':y,'id':k+1} for k,(x,y) in enumerate(pts)]})
        cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
    def drag(x,y,dx,dy=0):
        gesture([[(x+dx*k/4,y+dy*k/4)] for k in range(5)])
    def tap(key):
        prefix='.pop ' if p.locator('.pop').count() else ''
        p.locator(prefix+'[data-do="'+key+'"]').last.tap()
    p.wait_for_function("BonnieActor.mode==='home'")
    ensure(p,"roles.map(r=>r.id).join(',')==='hop,haerin,minji,hanni,danielle,hyein'")
    drag(149,354,122)
    ensure(p,"current==='home'&&BonnieActor.angle>140&&effects.length===0")
    tap('prefs')
    ensure(p,"effects.length===1&&effects[0]<.15&&rates[0]>1&&prefs.clickSfx&&prefs.sensitivity===100&&prefs.guideSize===100")
    p.wait_for_function("document.querySelector('.pop').getAnimations().every(a=>a.playState!=='running')")
    def slide_control(key,fraction):
        b=p.locator('#'+key).bounding_box()
        n=p.locator('#'+key).evaluate('e=>(e.value-e.min)/(e.max-e.min)')
        drag(b['x']+12+(b['width']-24)*n,b['y']+b['height']/2,(fraction-n)*(b['width']-24))
    def try_guide(dx):
        rect=p.locator('#guide-preview').bounding_box()
        drag(rect['x']+rect['width']*.35,rect['y']+rect['height']*.52,dx)
    def bar_width():
        return p.evaluate("""()=>{
          const c=$('guide-preview'),ctx=c.getContext('2d'),pixels=ctx.getImageData(0,c.height/2,c.width,1).data;
          let a=0,b=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>32){a=a||i;b=i}
          return 1+(b-a)/4
        }""")
    standard=bar_width()
    slide_control('sensitivity',1)
    slide_control('guideSize',1)
    ensure(p,"prefs.sensitivity===200&&prefs.guideSize===125&&$('guideSize-n').textContent==='125%'")
    assert abs(bar_width()/standard-1.25)<.015
    try_guide(48)
    ensure(p,"$('tune-tip').classList.contains('aligned')&&effects.length===1")
    slide_control('guideSize',0)
    assert abs(bar_width()/standard-.75)<.015
    tap('reset-controls')
    ensure(p,"prefs.sensitivity===100&&prefs.guideSize===100&&effects.length===2")
    try_guide(36)
    ensure(p,"!$('tune-tip').classList.contains('aligned')&&effects.length===2")
    tap('panel:audio')
    tap('switch:clickSfx')
    tap('dismiss');tap('sound');tap('sound')
    ensure(p,"!prefs.clickSfx&&effects.length===3&&!prefs.muted")
    tap('prefs');tap('panel:audio');tap('switch:clickSfx')
    ensure(p,"prefs.clickSfx&&effects.length===4")
    tap('dismiss');tap('sound');tap('prefs');tap('dismiss')
    ensure(p,"prefs.muted&&effects.length===5")
    tap('sound');tap('studio')
    ensure(p,"effects.length===7&&rates[6]>1&&rates[6]<1.1")
    tap('studio-back');tap('songs')
    ensure(p,"current==='songs'&&effects.length===9&&rates[8]<1")
    tap('home')
    ensure(p,"document.querySelector('.home-nav .full-btn').textContent==='全屏'")
    tap('fullscreen');p.wait_for_function('!!document.fullscreenElement')
    tap('fullscreen');p.wait_for_function('!document.fullscreenElement&&!ScreenMode.active()')
    print('Touch sliders, 75–125% guide, targeting, muted/disabled UI audio, home click rates and native fullscreen passed.',flush=True)
    tap('collection')
    ensure(p,"!document.querySelector('[data-do=models],input[type=file]')&&!document.body.innerText.includes('导入模型')")
    tap('role:1');p.wait_for_function("BonnieActor.mode==='role'")
    drag(233,265,-104)
    ensure(p,"position===1&&view===0&&BonnieActor.angle< -100")
    tap('studio')
    p.wait_for_function("BonnieActor.mode==='studio'")
    ensure(p,"current==='studio'&&Number($('fit-angle').value)<-100")
    tap('pose-front');ensure(p,"BonnieActor.angle===0")
    tap('pose-back');ensure(p,"Math.abs(BonnieActor.angle)===180")
    tap('pose-reset')
    drag(164,299,52)
    ensure(p,"BonnieActor.angle>53&&BonnieActor.angle<78")
    gesture([[(124,250),(264,250)],[(148,250),(247,250)],[(157,250),(236,250)]])
    ensure(p,"Number($('fit-scale').value)<90")
    tap('tool:move')
    drag(157,281,28,-14)
    tap('tool:rotate')
    p.locator('#fit-scale').fill('96');p.locator('#fit-light').fill('121')
    p.locator('#motion').select_option('run')
    p.wait_for_function("Number($('pose-time').value)>60")
    p.locator('#pose-time').fill('715')
    ensure(p,"$('pose-play').textContent==='播放'&&$('pose-time').value==='715'")
    with p.expect_download() as download:tap("pose-save")
    dest=download.value.path()
    data=dest.read_bytes()
    assert data[:4]==b'\x89PNG' and struct.unpack('>II',data[16:24])==(1170,1170) and len(data)>50000,len(data)
    tap('pose-apply')
    ensure(p,"current==='roles'&&runner().id==='haerin'&&prefs.fits.haerin.scale===96&&prefs.fits.haerin.light===121&&prefs.fits.haerin.paused&&prefs.fits.haerin.x>20&&prefs.fits.haerin.y< -7")
    tap('confirm');p.reload()
    p.wait_for_function("BonnieActor.mode==='home'")
    ensure(p,"runner().id==='haerin'&&BonnieActor.angle===prefs.fits.haerin.angle&&prefs.fits.haerin.motion==='run'")
    drag(140,318,-82)
    ensure(p,"BonnieActor.angle<0")
    tap('studio');tap('pose-reset');tap('pose-apply')
    ensure(p,"current==='home'&&BonnieActor.angle===0&&prefs.fits.haerin.scale===100")
    print('Home and cast touch rotation, pinch, move, pose timeline, transparent export and settings restore passed.',flush=True)
    tap('prefs')
    p.locator('#sensitivity').fill('150');p.locator('#guideSize').fill('120')
    tap('panel:audio');tap('buzz:interval:4');tap('buzz:buzz:beat');tap('buzz-test')
    ensure(p,"JSON.stringify(buzzes.at(-1))==='[24,70,44]'")
    tap('dismiss');tap('songs')
    tap('listen')
    p.wait_for_function("audition&&playerAudio.currentTime>track().preview+.18")
    tap('scenes')
    ensure(p,"document.querySelectorAll('.scene-grid button').length===6")
    tap('venue:lagoon')
    ensure(p,"track().env==='lagoon'&&track().dark&&audition&&!playerAudio.paused")
    tap('listen');tap('song:1');tap('scenes');tap('venue:blossom')
    ensure(p,"track().env==='blossom'&&!track().dark")
    p.reload();p.evaluate(READY)
    ensure(p,"prefs.interval===4&&prefs.buzz==='beat'&&prefs.sensitivity===150&&prefs.guideSize===120&&songs[0].env==='lagoon'&&songs[1].env==='blossom'")
    stats=p.evaluate("""async()=>{
      const images=await Promise.all(Library.themes.map(async s=>{const im=new Image();im.src=stageArt(s.env);await im.decode();return im.naturalHeight}));
      if(images.some(v=>v<1000))throw Error('Missing scenery');
      for(const s of songs){
        const d=PulseData[s.id],size=atob(d.frames).length;
        if(size<Math.floor(s.length*25)*3||!d.hot.includes('1')||!d.hot.includes('0'))throw Error('pulse '+s.id);
        for(const at of [0,s.first,s.preview,s.length*.6,s.length-.01]){
          const {lo,mid,hi}=Pulse.read(s,at);
          if(![lo,mid,hi].every(v=>v>=0&&v<=1))throw Error('bad band');
        }
      }
      prefs.song=0;show('stage');
      const s=track(),out=[];
      for(const mode of ['off','peak','beat'])for(const gap of [4,2,1]){
        prefs.buzz=mode;prefs.interval=gap;
        const send=Pulse.session(s);
        buzzes.length=0;
        for(const t of s.beats){
          const run={time:t,x:0,miss:0};
          send(run,true);send(run,true);
        }
        const expected=s.beats.filter((t,i)=>i%gap===0&&(mode==='beat'||(mode==='peak'&&PulseData[s.id].hot[Math.floor(i/8)]==='1'))).length;
        if(buzzes.length!==expected||buzzes.some(v=>typeof v!=='number'||v<10||v>42))throw Error([mode,gap,expected,buzzes.length]);
        out.push([mode,gap,expected]);
      }
      show('home');return out
    }""")
    print('6 scenes, 40 energy maps, settings, preview and deduplicated haptic requests',stats,flush=True)
    tap('songs');tap('level:2');tap('cast');tap('confirm')
    p.wait_for_function("current==='loading'&&document.getAnimations().length>3")
    tap('stage')
    drag(150,555,48)
    ensure(p,"Math.abs(active.run.x-.5)<.01")
    tap('pause')
    p.locator('#sensitivity').fill('50');p.locator('#guideSize').fill('75')
    try_guide(73)
    ensure(p,"Math.abs(active.run.x-.5)<.01&&active.run.i===0&&active.run.notes[0].half===.265")
    tap('switch:guide');ensure(p,"!prefs.guide&&!$('hint').textContent.includes('蓝点')")
    tap('switch:guide');tap('dismiss')
    drag(210,555,-144)
    ensure(p,"Math.abs(active.run.x)<.01&&prefs.sensitivity===50&&prefs.guideSize===75")
    p.wait_for_function("current==='stage'&&active.run.time>.05")
    tap('pause');tap('reset-controls');tap('panel:audio');tap('buzz:buzz:off');tap('switch:hitBuzz');tap('switch:hitBuzz')
    p.evaluate("buzzes.length=0;effects.length=0")
    tap('dismiss')
    p.wait_for_function("active?.run.miss>=1")
    ensure(p,"$('damage').textContent.includes('剩')&&document.querySelectorAll('#lives .lost').length>0")
    p.wait_for_function("current==='finish'")
    ensure(p,"lastRun.miss===3&&!lastRun.passed&&effects.filter(d=>d>.4).length===3&&effects.filter(d=>d<.2).length===1&&buzzes.filter(v=>Array.isArray(v)).length===3&&buzzes.some(v=>Array.isArray(v)&&v[0]===60)")
    p.wait_for_function("document.querySelector('.result-score').textContent===points(lastRun.score)")
    ensure(p,"BonnieActor.mode==='finish'&&document.querySelector('.relic img').getAnimations().length>0")
    tap('songs');tap('home')
    p.evaluate("Object.defineProperty(navigator,'vibrate',{value:undefined})")
    tap('prefs');tap('panel:audio');tap('buzz-test')
    ensure(p,"$('buzz-status').textContent.includes('未响应')")
    tap('dismiss')
    p.close()
    assert not ERRORS,ERRORS
    print('Live challenge, pause, break-heart SFX and double pulses, results and unsupported device fallback passed.',flush=True)

def audio_fallback(browser,source):
    p=browser.new_page(viewport={'width':375,'height':667},has_touch=True,is_mobile=True)
    p.set_default_timeout(22000)
    p.context.set_offline(True)
    p.on('pageerror',lambda e:ERRORS.append(str(e)))
    p.on('request',lambda r:ERRORS.append('External request '+r.url[:60]) if r.url.startswith('http') else None)
    p.add_init_script("""window.AudioContext=window.webkitAudioContext=undefined;
        window.clips=[];
        const mediaPlay=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function(...args){
          if(this.src.includes('/sounds/')||this.src.startsWith('data:audio/wav'))
            this.addEventListener('ended',()=>clips.push([this.duration,this.currentTime]),{once:true});
          return mediaPlay.apply(this,args);
        };
    """)
    p.goto(source.as_uri())
    p.evaluate(READY)
    p.locator('[data-do="prefs"]').tap()
    p.wait_for_function('clips.some(([s,t])=>s<.15&&t>.1)')
    p.locator('.pop .go').tap()
    p.wait_for_function('clips.length===2')
    p.evaluate("""()=>{
        show('stage');
        Pulse.session(track())({...active.run,miss:1,hearts:2},true);
    }""")
    p.wait_for_function('clips.some(([s,t])=>s>.5&&t>.5)')
    p.close()
    assert not ERRORS,ERRORS
    print('No Web Audio: browser completed both click and missed-heart WAV playback.',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=launch(pw)
        src=SINGLE if '--single' in sys.argv else APP
        if '--audio-only' not in sys.argv:mobile(browser,src)
        audio_fallback(browser,src)
        browser.close()

