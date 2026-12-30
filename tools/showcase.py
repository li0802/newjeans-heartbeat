"""用实际界面、真实角色网格和可重复的示范输入录一段静音竖屏预览。"""
from playwright.sync_api import sync_playwright
from ui_common import APP, ROOT, VIDEOS, launch
from tempfile import TemporaryDirectory
from pathlib import Path
import base64, json, struct, subprocess, sys

VIDEO=VIDEOS/"邦尼子试玩演示.mp4"
FPS=30
# 仅在录制用的独立页中逐帧驱动时间。音频时钟只提供时间，没有音频数据。
CLOCK=r"""
(() => {
  let id=0, ms=0;
  const callbacks=new Map(),timers=new Map();
  Object.defineProperty(performance,'now',{value:()=>ms});
  window.requestAnimationFrame=f=>{callbacks.set(++id,f);return id};
  window.cancelAnimationFrame=i=>callbacks.delete(i);
  window.setTimeout=(f,delay,...args)=>{timers.set(++id,[ms+Number(delay||0),()=>f(...args)]);return id};
  window.clearTimeout=i=>timers.delete(i);
  window.Audio=class {
    constructor(){this.paused=true;this.start=0;}
    play(){this.start=ms;this.paused=false;return Promise.resolve()}
    pause(){this.paused=true}
    get currentTime(){return Math.max(0,(ms-this.start)/1000)}
  };
  window.sim={
    at(n){ms=n*1000/30},
    step(){
      const ids=[...callbacks.keys()];
      for(const [i,[when,f]] of timers)if(ms>=when){timers.delete(i);f()}
      for(const i of ids){const f=callbacks.get(i);if(f){callbacks.delete(i);f(ms)}}
    }
  };
})();
"""
SETUP=r"""
async () => {
  if(!await BonnieActor.ready)throw Error('3D model not loaded');
  await document.fonts.ready;
  prefs.muted=true;updateAudio();
  // 复现旧演示的六秒场次，完整曲库录像使用 crew_video.py。
  for(const [index,count] of [[0,10],[1,12]]){const s=songs[index];s.length=6;s.beats=s.beats.slice(0,count);}
  const taps=[[75,'songs'],[123,'cast'],[149,'turn'],[178,'turn'],[207,'turn'],[245,'confirm'],[608,'advance']];
  const marker=document.createElement('div');
  marker.style.cssText='position:fixed;pointer-events:none;z-index:999;border:2px solid white;background:#ffffff75;box-shadow:0 0 0 2px #5161b3a1;width:38px;height:38px;border-radius:50%;display:none;translate:-50% -50%';
  document.body.appendChild(marker);
  const started=new WeakMap();
  let last='';
  window.stepFrame=async n=>{
    sim.at(n);
    const now=performance.now();
    marker.style.display='none';
    for(const [at,id] of taps)if(n<=at&&at-n<=6){
      const button=document.querySelector('[data-do="'+id+'"]');
      if(!button)throw Error('Missing '+id+' on '+current);
      if(n===at){button.click();break}
      const r=button.getBoundingClientRect(),f=(at-n)/6;
      Object.assign(marker.style,{display:'block',top:(r.y+r.height*.52)+'px',
        left:(r.x+r.width*.54)+'px',scale:1.06-f*.46,opacity:Math.min(1,2-f*2)});
    }
    // 按落点之间的时间平滑滑动。分数、碰撞、运动和特效直接由试玩代码处理。
    if(active&&!active.run.done&&!playerAudio.paused){
      const r=active.run,t=playerAudio.currentTime;
      const next=r.notes[r.i],prev=r.notes[r.i-1]||{x:0,at:0};
      if(next){
        const u=Math.max(0,Math.min(1,(t-prev.at)/(next.at-prev.at)));
        r.x=prev.x+(next.x-prev.x)*u*u*(3-2*u);
      }
    }
    sim.step();
    await Promise.resolve();
    if(current!==last){
      await Promise.all([...document.images].map(img=>img.decode()));
      last=current;
    }
    for(const a of document.getAnimations()){
      if(!started.has(a)){
        if(a.playState==='paused')continue;
        started.set(a,now);a.pause();
      }
      a.currentTime=now-started.get(a);
    }
    return [current,BonnieActor.mode,prefs.song,view,active?.run.i||0,
      current==='finish'?lastRun.perfect:0,active?.run.time||0];
  };
}
"""
def record(browser,folder,quick=False):
    scale=1 if quick else 3
    tab=browser.new_page(viewport={"width":360,"height":640},device_scale_factor=scale,is_mobile=True,has_touch=True)
    errors=[]
    tab.on("pageerror",lambda e:errors.append(str(e)))
    tab.on("console",lambda m:errors.append(m.text[:190]) if m.type=="error" else None)
    tab.on("request",lambda r:errors.append(r.url[:190]) if r.url.startswith("http") or r.url.endswith(".mp3") else None)
    tab.add_init_script(CLOCK)
    tab.goto(APP.as_uri())
    tab.evaluate(SETUP)
    cdp=tab.context.new_cdp_session(tab)
    capture={"fromSurface":True,"captureBeyondViewport":True,
             "clip":{"x":0,"y":0,"width":360,"height":640,"scale":1}}
    def dimensions():
        sample=base64.b64decode(cdp.send("Page.captureScreenshot",{"format":"png",**capture})["data"])
        return struct.unpack(">II",sample[16:24])
    w,h=dimensions()
    capture["clip"]["scale"]=scale*360/w
    assert dimensions()==(360*scale,640*scale)
    path=folder/"video.mp4"
    if not quick:
        args=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","image2pipe","-c:v","mjpeg","-framerate",str(FPS),"-i","pipe:0",
              "-map","0:v","-an","-c:v","libx264","-preset","fast","-crf","16","-threads","5",
              "-vf","scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p","-colorspace","bt709",
              "-color_primaries","bt709","-color_trc","bt709","-movflags","+faststart",str(path)]
        proc=subprocess.Popen(args,stdin=subprocess.PIPE)
    results=set()
    written=0
    last=None
    try:
        for n in range(975):
            info=tab.evaluate("n=>stepFrame(n)",n)
            if info[:4]!=last:
                print("frame",n,*info[:4],flush=True)
                last=info[:4]
            if info[0]=="finish":results.add((info[2],info[5]))
            if info[0] in ("home","roles","loading","stage"):
                assert info[1],(n,info)
            assert not errors,errors
            # 第二首直接从转场进入对局，省去重复倒数。
            if 664<=n<728:continue
            if quick and n not in (36,73,110,145,170,200,240,295,321,436,593,650,755,820,966):continue
            item=cdp.send("Page.captureScreenshot",{"format":"jpeg","quality":96,"optimizeForSpeed":True,**capture})
            frame=base64.b64decode(item["data"])
            if quick:(folder/f"frame-{n}.jpg").write_bytes(frame)
            else:proc.stdin.write(frame)
            written+=1
    finally:
        tab.close()
        if not quick:
            proc.stdin.close()
            assert proc.wait(timeout=90)==0
    assert results=={(0,10),(1,12)},results
    if not quick:
        check(path,written)
        path.replace(VIDEO)
    print("verified",written,"frames, both stages, results",sorted(results),flush=True)

def check(file,expected=911):
    data=json.loads(subprocess.check_output(["ffprobe","-v","error","-print_format","json","-show_streams",str(file)]))
    assert len(data["streams"])==1
    s=data["streams"][0]
    assert s["codec_name"]=="h264" and s["width"]==1080 and s["height"]==1920 and s["r_frame_rate"]=="30/1",s
    assert int(s["nb_frames"])==expected and abs(float(s["duration"])-expected/FPS)<.01
    subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(file),"-f","null","-"],check=True)

if __name__=="__main__":
    if "--verify" in sys.argv:
        check(VIDEO)
        print("Video verified.")
    else:
        quick="--samples" in sys.argv
        with TemporaryDirectory(dir=ROOT,prefix="movie-work-") as temp,sync_playwright() as pw:
            folder=Path(sys.argv[sys.argv.index("--samples")+1]) if quick else Path(temp)
            folder.mkdir(exist_ok=True,parents=True)
            b=launch(pw)
            record(b,folder,quick)
            b.close()
