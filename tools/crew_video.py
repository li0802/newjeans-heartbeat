"""以游戏实际渲染器逐帧录制六人试跑剪辑。声音仅取自本地曲库中同一首音源。"""
from ui_common import ROOT, APP, VIDEOS, launch
from showcase import CLOCK
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from pathlib import Path
import subprocess,base64,json,sys

OUT=VIDEOS/'六人跑跳演示.mp4'
SETUP=r"""async()=>{
  if(!await BonnieActor.ready)throw Error('WebGL 2');
  await document.fonts.ready;
  prefs.song=songs.findIndex(s=>s.id==='a06t02');
  prefs.level=1;prefs.muted=true;
  const start=track().beats[80],times=new WeakMap();
  show('home');
  window.recordFrame=async n=>{
    sim.at(n);
    if(n===48)show('songs');
    if(n>=96&&n<384){
      const i=Math.floor((n-96)/48),f=(n-96)%48;
      if(f===0){
        await BonnieActor.load(roles[i]);
        from='songs';selectRole(i);
      }
      if(f===16)action('run-pose');
      if(f===32)action('turn');
    }
    if(n>=384){
      const i=Math.floor((n-384)/96),f=(n-384)%96;
      if(f===0){
        await BonnieActor.load(roles[i]);
        prefs.role=roles[i].id;show('stage');
        // 所有片段取自同一时间轴，各成员在单独的演示局进入相同谱面。

      }
      if((n-384)%96===0){
        sim.step();

      }
      active.preview(start+n/30);
      if(active.run.miss)throw Error('unexpected miss');
    }else sim.step();
    await Promise.all([...document.images].map(im=>im.decode()));
    for(const a of document.getAnimations()){
      if(!times.has(a)){
        if(a.playState==='paused')continue;
        times.set(a,performance.now());a.pause();
      }
      a.currentTime=performance.now()-times.get(a);
    }
    if(current!=='songs'&&!BonnieActor.mode)throw Error(current+' '+n);
    return [current,BonnieActor.mode,position,active?.run.i];
  };
  return start;
}"""
def record(b,tmp):
    errors=[]
    p=b.new_page(viewport={'width':360,'height':640},device_scale_factor=3,is_mobile=True,has_touch=True)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script(CLOCK)
    p.goto(APP.as_uri())
    start=p.evaluate(SETUP)
    cdp=p.context.new_cdp_session(p)
    out=Path(tmp)/'crew.mp4'
    audio=ROOT/'assets/tracks/a06t02.mp3'
    cmd=['ffmpeg','-v','error','-y','-f','image2pipe','-c:v','mjpeg','-framerate','30','-i','pipe:0',
         '-ss',str(start),'-t','32','-i',str(audio),'-map','0:v','-map','1:a','-c:v','libx264','-preset','fast','-crf','16','-threads','5',
         '-vf','scale=1080:1920:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,fade=t=out:st=31.55:d=0.45',
         '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','192k',
         '-af','afade=t=in:d=0.28,afade=t=out:st=31.25:d=0.75','-movflags','+faststart',str(out)]
    proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    try:
        for n in range(960):
            state=p.evaluate("n=>recordFrame(n)",n)
            if n%48==0:print(n,state,flush=True)
            assert not errors,errors
            snap=cdp.send('Page.captureScreenshot',{'format':'jpeg','quality':96,'optimizeForSpeed':True,'fromSurface':True,'captureBeyondViewport':True,
                      'clip':{'x':0,'y':0,'width':360,'height':640,'scale':1}})
            proc.stdin.write(base64.b64decode(snap['data']))
    finally:
        proc.stdin.close()
        p.close()
        assert proc.wait(timeout=120)==0
    streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-of','json','-show_streams',str(out)]))['streams']
    v,a=streams
    assert v['width']==1080 and v['height']==1920 and v['nb_frames']=='960' and a['codec_name']=='aac'
    assert all(abs(float(s['duration'])-32)<.05 for s in streams)
    subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(out),'-f','null','-'],check=True)
    out.replace(OUT)
    print('Verified',OUT,flush=True)
if __name__=='__main__':
    with TemporaryDirectory(dir=ROOT) as tmp,sync_playwright() as pw:
        b=launch(pw)
        record(b,tmp)
        b.close()
