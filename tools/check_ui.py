"""Regression checks for layouts, real controls, touch, playback and result handling."""
from playwright.sync_api import sync_playwright
from ui_common import APP, SINGLE, SCREENS, launch, READY
from time import perf_counter
import sys

ERRORS = []
def new(browser, source, proof=False, size=(390,844), touch=False):
    page = browser.new_page(viewport=dict(zip(("width","height"),size)), device_scale_factor=1,
                            is_mobile=touch, has_touch=touch, reduced_motion="reduce")
    page.set_default_timeout(20000)
    page.on("pageerror", lambda e: ERRORS.append(str(e)))
    page.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
    page.on("request", lambda req: ERRORS.append("external " + req.url) if req.url.startswith("http") else None)
    page.goto(source.as_uri() + ("?proof=check" if proof else ""), wait_until="load")
    page.evaluate(READY)
    return page

def ensure(page, condition):
    if not page.evaluate(condition):
        raise AssertionError(condition+" · "+str(page.evaluate("({current,modal,position,view,prefs})")))

def click(page, op):
    target = page.locator(f'[data-do="{op}"]')
    if page.locator(".pop").count():
        target = page.locator(f'.pop [data-do="{op}"]')
    if target.count() > 1:
        target = target.last
    target.click()

def layout(browser, src):
    page = new(browser, src, proof=True, touch=True)
    check = """() => {
      let errors=[];
      const frame=$('player').getBoundingClientRect();
      if (frame.x < -1 || frame.y < -1 || frame.right>innerWidth+1 || frame.bottom>innerHeight+1)
        errors.push(['outside viewport',frame.toJSON(),innerWidth,innerHeight]);
      let q=document.querySelector('.pop')||$('screen');
      if(q.matches('.pop')){
        const r=q.getBoundingClientRect();
        if(r.top<frame.top-1||r.bottom>frame.bottom+1)errors.push(['dialog cut off',r.toJSON()]);
      }
      for (const el of q.querySelectorAll('button, input, #guide-preview')) {
        if(el.closest('[hidden]'))continue;
        const r=el.getBoundingClientRect(), id=el.dataset.do||el.id;
        const list=el.closest('.record-list');
        if(list && (r.top<list.getBoundingClientRect().top || r.bottom>list.getBoundingClientRect().bottom))continue;
        if(r.left<frame.left-1 || r.top<frame.top-1 || r.right>frame.right+1 || r.bottom>frame.bottom+1)
          errors.push([id, 'cut off', r.toJSON()]);
        const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        if(!el.contains(top))errors.push([id, 'covered', top?.className||'unknown']);
        if(el.textContent.trim() && el.scrollWidth>el.clientWidth+3 && !el.classList.contains('go'))
          errors.push([id,'overflow',el.scrollWidth,el.clientWidth]);
      }
      const important=['.profile','.game-hud','.model-no','.pl-head','.how-to','.final-title','.slip','.role-tray','.song-tray','.song-text','.bar','.pop','.home-actions','.record-list','.pose-panel','.scene-grid','#hint'];
      for (const el of q.querySelectorAll(important.join(','))) {
        const r=el.getBoundingClientRect();
        if(r.left<frame.left-1 || r.top<frame.top-1 || r.right>frame.right+1 || r.bottom>frame.bottom+1)
          errors.push([el.className,'panel cut off',r.toJSON()]);
      }
      if(!document.fonts.check('900 22px Hop','选择曲目')) errors.push('font missing');
      if([...document.images].some(im=>im.complete&&!im.naturalWidth))errors.push('broken image');
      return errors;
    }"""
    sizes = [(320,568),(360,640),(375,812),(390,844),(412,915),(428,926),(540,720),(1366,768),(844,390)]
    cases = 0
    for w,h in sizes:
        page.set_viewport_size({"width":w,"height":h})
        page.evaluate("fit()")
        for key in [s[0] for s in SCREENS]+['settings-audio','pause-audio']:
            page.evaluate("key=>artboard(key)",key)
            page.evaluate(READY)
            problems = page.evaluate(check)
            assert not problems, (w,h,key,problems)
            cases += 1
    print("layout:",cases,"artboard/viewport combinations passed",flush=True)
    page.close()

def scoring(page):
    result = page.evaluate("""() => {
      const tests=[];
      for (const s of songs) for(let l=0;l<levels.length;l++) {
        const r=HopStage.newRun(s,l);
        for(const n of r.notes) {
          if(n.at<=r.time || !Number.isFinite(n.x) || Math.abs(n.x)>1)throw Error('invalid chart');
          const speed=(n.x-r.x)/(n.at-r.time);
          if(Math.abs(speed)>1.9)throw Error('unreachable');
          HopStage.tick(r,n.at,speed/1.9);
        }
        HopStage.tick(r,s.length);
        let res=HopStage.result(r);
        if(!res.passed || res.rank!=='S' || res.acc!=='100.0' || r.perfect!==r.notes.length ||
          r.gems!==res.totalGems || r.maxCombo!==r.perfect || !r.done)throw Error('full combo');
        const fail=HopStage.newRun(s,l);fail.x=1;HopStage.tick(fail,s.length);
        const out=HopStage.result(fail);
        if(out.passed||out.miss!==3||out.count!==3||out.score||fail.hearts)throw Error('lives');
        tests.push([s.title,l,r.notes.length,r.score]);
      }
      return tests;
    }""")
    print("scoring:",len(result),"charts,",sum(r[2] for r in result),"notes",flush=True)

def controls(page):
    do = lambda op: click(page,op)
    ensure(page, "current==='home' && !prefs.muted && prefs.volume===76")
    ensure(page, "runner().name==='邦尼子' && BonnieActor.loaded && !!document.querySelector('canvas.headliner')")
    do("sound");ensure(page,"prefs.muted && playerAudio.muted")
    do("sound");do("prefs")
    page.locator("#vol").fill("41")
    ensure(page,"prefs.volume===41 && playerAudio.volume===.41 && $('vol-n').textContent==='41%'")
    do("switch:guide");do("switch:spark");do("dismiss")
    page.reload()
    ensure(page, "prefs.volume===41 && !prefs.guide && !prefs.spark")
    do("prefs");do("switch:guide");do("switch:spark")
    page.locator("#vol").focus();page.keyboard.press("Escape")
    ensure(page,"!modal && prefs.guide && prefs.spark")
    do("help");do("more");do("more");ensure(page,"tutStep===2")
    do("lesson:0");ensure(page,"tutStep===0");do("lesson:2");do("dismiss")
    do("records");ensure(page,"document.querySelectorAll('.record-levels button').length===120")
    do("record:1:2");ensure(page,"current==='roles' && prefs.song===1 && prefs.level===2")
    do("songs");do("home");do("collection")
    for i in range(1,6):
        do("role:"+str(i))
        page.locator("canvas.avatar").wait_for()
        ensure(page,f"position==={i} && !!document.querySelector('[data-do=confirm]') && view===0")
        do("run-pose");ensure(page,"view===1 && BonnieActor.mode==='run'")
        do("run-pose")
        do("turn");ensure(page,"view===1 && !!document.querySelector('canvas.avatar')")
        do("turn");ensure(page,"view===2")
        do("turn");ensure(page,"view===3 && !!document.querySelector('.photo-card')")
        do("turn");ensure(page,"view===4 && !!document.querySelector('.pixel-view')")
    do("role:0");do("turn");do("turn")
    ensure(page,"document.querySelector('.profile h2').textContent.includes('邦尼子') && BonnieActor.mode==='role'")
    ensure(page,"view===2 && position===0 && document.querySelector('.avatar').src.endsWith(runner().runner)")
    do("prev-role");ensure(page,"position===5")
    do("next-role");do("confirm")
    ensure(page,"current==='home' && runner().id==='hop'")
    do("songs");do("song:0");do("level:0")
    do("listen")
    page.wait_for_function("audition && playerAudio.currentTime>.12 && !playerAudio.paused")
    do("next-song")
    page.wait_for_function("audition && playerAudio.currentTime>.1 && prefs.song===1 && !playerAudio.paused")
    do("listen");ensure(page,"!audition && playerAudio.paused")
    page.keyboard.press("ArrowLeft");do("level:1");do("level:2");do("level:0")
    ensure(page,"prefs.song===0 && prefs.level===0")
    print("controls: settings, lessons, records, 6 roles and track previews passed",flush=True)

def play(page):
    do = lambda op: click(page,op)
    do("cast");do("confirm");ensure(page,"current==='loading'")
    page.wait_for_function("active && !$('countin').hidden")
    do("pause");ensure(page,"modal==='pause'")
    do("restart")
    page.wait_for_function("active.run.time>.12 && !playerAudio.paused")
    ensure(page,"BonnieActor.mode==='road' && !!document.querySelector('.runner-live')")
    page.keyboard.press("Space")
    ensure(page,"modal==='pause' && playerAudio.paused")
    before=page.evaluate("active.run.time")
    page.wait_for_timeout(170)
    assert before==page.evaluate("active.run.time")
    page.locator("#vol").fill("29")
    do("dismiss");page.wait_for_function("active.run.time>"+str(before+.04))
    road = page.locator("#road").bounding_box()
    middle = road["x"]+road["width"]/2
    y = road["y"]+road["height"]*.82
    page.mouse.move(middle,y);page.mouse.down()
    xs=page.evaluate("active.run.notes.map(n=>n.x)")
    for i,x in enumerate(xs):
        page.wait_for_function(f"active?.run.i>={i}")
        page.mouse.move(middle+x*144*road["width"]/390,y)
    page.wait_for_function("active?.run.done || current==='finish'")
    page.mouse.up()
    page.wait_for_function("current==='finish'")
    ensure(page,"lastRun.record && lastRun.perfect===lastRun.total && lastRun.rank==='S' && lastRun.total===314")
    print("played one full audio-synced mouse drag run",page.evaluate("lastRun"),flush=True)
    do("retry")
    page.wait_for_function("current==='finish'",timeout=11500)
    ensure(page,"!lastRun.passed && lastRun.miss===3 && getBest().score>300000")
    do("advance");do("stage");do("pause");do("songs")
    ensure(page,"prefs.song===1 && !active && playerAudio.paused")
    page.reload();do("records")
    ensure(page,"getBest(songs[0],0).score>300000 && prefs.volume===29")
    do("song-go:0");ensure(page,"current==='songs' && prefs.song===0")
    print("retry, fail, next track, pause exit and persisted best passed",flush=True)

def touch(browser,src):
    page=new(browser,src,size=(360,640),touch=True)
    cdp=page.context.new_cdp_session(page)
    def touch_event(kind,x=None,y=260):
        pts=[] if x is None else [{"x":x,"y":y,"id":0}]
        cdp.send("Input.dispatchTouchEvent",{"type":"touch"+kind, "touchPoints":pts})
    def tap(name):
        page.locator(f'[data-do="{name}"]').tap()
    tap("songs")
    touch_event("Start",230);touch_event("Move",120);touch_event("End")
    ensure(page,"prefs.song===1")
    tap("cast")
    touch_event("Start",200);touch_event("Move",100);touch_event("End")
    ensure(page,"position===0 && Math.abs(BonnieActor.angle)>75")
    tap("role:1");ensure(page,"position===1 && roles[1].id==='haerin'")
    tap("confirm");tap("stage")
    touch_event("Start",170,530);touch_event("Move",230,530);touch_event("End")
    ensure(page,"active.run.x>.4 && active.run.x<.5")
    page.wait_for_function("active.run.time>.12 && !playerAudio.paused")
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    ensure(page,"modal==='pause' && playerAudio.paused")
    page.keyboard.press("Escape");tap("pause");tap("songs")
    page.close()
    print("touch input: swiped tracks, rotated model and picked Haerin, skipped loading, dragged, paused on blur",flush=True)

def main():
    src = SINGLE if "--single" in sys.argv else APP
    start = perf_counter()
    with sync_playwright() as pw:
        browser=launch(pw)
        if "--skip-layout" not in sys.argv:
            layout(browser,src)
        if "--layout-only" not in sys.argv:
            page=new(browser,src,size=(1300,866))
            scoring(page);controls(page);play(page)
            page.close()
            touch(browser,src)
        browser.close()
    assert not ERRORS,ERRORS
    print(src.name, "passed in",round(perf_counter()-start,1),"s")

if __name__=="__main__":
    main()
