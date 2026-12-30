"""竖屏游戏界面剪辑。手势和落点由程序演示，音乐和音效完全来自本地游戏资源。"""
from ui_common import ROOT, APP, MOBILE_VIDEO as DEST, launch
from showcase import CLOCK
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from pathlib import Path
import base64,subprocess,sys,json

N=1368
SETUP=r"""async()=>{
  if(!await BonnieActor.ready)throw Error('WebGL 2');
  await document.fonts.ready;
  prefs.song=songs.findIndex(s=>s.id==='a06t02');
  prefs.level=1;prefs.role='haerin';prefs.muted=false;
  const start=track().beats[80],times=new WeakMap();
  const scenes=['blossom','night','day','orbit','sunset','lagoon'];
  const people=[1,5,0,2,3,4];
  const bgs=scenes.map(id=>{const im=new Image();im.src=stageArt(id);return im});
  await Promise.all(bgs.map(i=>i.decode()));
  await BonnieActor.load(runner());show('home');
  const hand=document.createElement('i');
  hand.style.cssText='position:fixed;z-index:200;border:2px solid white;box-shadow:0 0 0 1.4px #4d59afcc,0 0 12px white,inset 0 0 3px #fff;background:#faffff6b;pointer-events:none;width:30px;height:30px;display:none;border-radius:50%;translate:-50% -50%';
  document.body.appendChild(hand);
  function mark(x,y,size,alpha=1){Object.assign(hand.style,{display:'block',left:x+'px',top:y+'px',scale:size,opacity:alpha})}
  const touch=(n,at,sel)=>{
    if(n<at-7||n>at)return;
    const b=document.querySelector(sel);
    if(!b)throw Error(sel+' @ '+n);
    if(n===at){b.click();document.activeElement?.blur();return}
    const r=b.getBoundingClientRect();
    mark(r.left+r.width*.58,r.top+r.height*.6,1.15-(at-n)*.059,Math.min(1,(8-at+n)*.35));
  };
  const ease=v=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,v)));
  const taps=[[72,'studio'],[156,'pose-apply'],[168,'prefs'],[282,'panel:audio'],[304,'buzz:buzz:beat'],[324,'dismiss'],
    [336,'songs'],[360,'scenes'],[400,'venue:blossom'],[414,'cast'],[431,'run-pose'],[456,'confirm']];
  const clickLog=[];
  const connect=AudioBufferSourceNode.prototype.connect;
  AudioBufferSourceNode.prototype.connect=function(dest,...args){
    if(this.buffer?.duration<.2)clickLog.push([Math.round(performance.now()),this.playbackRate.value,dest.gain.value]);
    return connect.call(this,dest,...args);
  };
  const tune=(n,key,at,len,max)=>{
    if(n<at||n>at+len)return;
    const input=$(key),r=input.getBoundingClientRect(),progress=(n-at)/len;
    input.value=100+5*Math.round((max-100)*ease(progress)/5);
    input.dispatchEvent(new Event('input'));
    const pos=(input.value-input.min)/(input.max-input.min);
    mark(r.x+11+(r.width-22)*pos,r.y+r.height/2,.98,.8);
  };
  let missTicks=[];
  window.recordFrame=async frame=>{
    const n=frame<=168?frame:frame<324?169:frame-120;
    sim.at(frame);hand.style.display='none';
    if(n<72){
      const a=ease((n-9)/47);
      BonnieActor.aim(8+a*360);
      if(n>9&&n<56)mark(47+266*a,285+24*Math.sin(a*3.14),.9,Math.min(1,(n-9)/6,(56-n)/6));
    }
    for(const [at,op] of taps)touch(frame,at,'[data-do="'+op+'"]');
    if(n===85){
      $('motion').value='run';$('motion').dispatchEvent(new Event('change'));
    }
    if(n>86&&n<150){
      const a=ease((n-87)/41);
      $('fit-angle').value=8-Math.round(91*a);$('fit-angle').dispatchEvent(new Event('input'));
      if(n<130)mark(186-62*a,433,.83,.86);
    }
    tune(frame,'sensitivity',183,26,150);
    tune(frame,'guideSize',213,22,115);
    if(frame>=242&&frame<=267){
      const b=$('guide-preview').getBoundingClientRect();
      mark(b.x+b.width*.365+60*ease((frame-242)/25),b.y+b.height*.5,.95,.83);
    }
    if(n>=396&&n<972){
      const i=Math.floor((n-396)/96);
      if((n-396)%96===0){
        await BonnieActor.load(roles[people[i]]);
        setVenue(track(),scenes[i]);prefs.role=roles[people[i]].id;
        show('stage');await Promise.resolve();
      }
      active.preview(start+frame/30);
      if(active.run.miss)throw Error('unexpected miss');
    }else if(n>=972&&n<1068){
      if(n===972){
        prefs.role='hop';setVenue(track(),'orbit');
        await BonnieActor.load(runner());show('stage');await Promise.resolve();
        active.preview(start+frame/30-.045);
      }
      const r=active.run,at=start+frame/30;
      if(!r.done){
        const before=r.miss;
        while(r.i<r.notes.length&&r.notes[r.i].at<=at+1e-7&&!r.done){
          const step=r.notes[r.i];
          r.x=n>=[981,1006,1030][r.miss]?(step.x<0?.85:-.85):step.x;
          HopStage.tick(r,step.at);
        }
        HopStage.tick(r,at);
        if(r.miss!==before)missTicks.push(frame);
        active.paint();
      }
    }else{
      if(n===1068){
        if(active.run.hearts!==0||missTicks.length!==3)throw Error('expected three misses');
        settle(HopStage.result(active.run));
      }
      if(n===1152){
        prefs.role='haerin';await BonnieActor.load(runner());setVenue(track(),'blossom');
        show('stage');active.preview(track().length);settle(HopStage.result(active.run));
      }
      sim.step();
    }
    await Promise.all([...document.images].map(im=>im.decode()));
    for(const a of document.getAnimations()){
      if(!times.has(a)){
        if(a.playState==='paused')continue;
        times.set(a,performance.now());a.pause();
      }
      a.currentTime=performance.now()-times.get(a);
    }
    return [current,modal,BonnieActor.mode,track().env,missTicks,active?.run.i,clickLog];
  };
  return start;
}"""

def record(b,tmp,quick):
    p=b.new_page(viewport={'width':360,'height':640},device_scale_factor=1 if quick else 3,is_mobile=True,has_touch=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script(CLOCK)
    p.goto(APP.as_uri())
    start=p.evaluate(SETUP)
    cdp=p.context.new_cdp_session(p)
    video=tmp/'raw.mp4'
    proc=None
    if not quick:
        proc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','image2pipe','-c:v','mjpeg','-framerate','30','-i','pipe:0',
            '-c:v','libx264','-preset','fast','-crf','16','-threads','5','-vf','scale=1080:1920:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,fade=t=out:st=45.15:d=0.45',
            '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',str(video)],stdin=subprocess.PIPE)
    try:
        for n in range(N):
            if quick and n not in [0,12,32,54,69,72,76,85,108,144,154,156,168,182,190,209,222,235,242,257,267,273,282,295,304,313,324,336,350,360,385,400,414,431,449,456,472,500,512,516,567,612,645,708,762,804,858,900,944,996,1050,1091,1188,1208,1256,1272,1308,1334,1367] and not 1092<=n<1188:continue
            state=p.evaluate("n=>recordFrame(n)",n)
            if 242<=n<=267:
                x,y=p.evaluate("()=>{const h=document.body.lastElementChild;return [parseFloat(h.style.left),parseFloat(h.style.top)]}")
                p.mouse.move(x,y)
                if n==242:p.mouse.down()
                if n==267:
                    p.mouse.up()
                    assert p.evaluate("$('tune-tip').classList.contains('aligned')")
            if n%96==0 or n in (1188,1272):print(n,state[:6],flush=True)
            assert not errors,errors
            if quick:
                if n in [32,108,190,222,257,273,313,385,449,472,500,567,645,762,858,944,1050,1108,1134,1163,1208,1256,1308,1334]:
                    p.screenshot(path=tmp/(str(n)+'.png'))
            else:
                snap=cdp.send('Page.captureScreenshot',{'format':'jpeg','quality':96,'optimizeForSpeed':True,'fromSurface':True,'captureBeyondViewport':True,
                          'clip':{'x':0,'y':0,'width':360,'height':640,'scale':1}})
                proc.stdin.write(base64.b64decode(snap['data']))
        hits=state[4]
        clicks=state[6]
        assert len(clicks)==12,clicks
    finally:
        p.close()
        if proc:
            proc.stdin.close()
            assert proc.wait(timeout=120)==0
    if quick:return
    sfx=tmp/'heart.wav'
    sfx.write_bytes(base64.b64decode((ROOT/'assets/heart-pop.js').read_text('utf8').split('"')[1]))
    button=tmp/'button.wav'
    button.write_bytes(base64.b64decode((ROOT/'assets/ui-tap.js').read_text('utf8').split('"')[1]))
    out=tmp/'edition.mp4'
    audio=ROOT/'assets/tracks/a06t02.mp3'
    sec=N/30
    fx=f'[1:a]volume=0.86,afade=t=in:d=0.26,afade=t=out:st={sec-.65}:d=0.65[music];[2:a]asplit=3[a][b][c];'
    for i,name in enumerate('abc'):
        fx+=f'[{name}]volume=0.68,adelay={round(hits[i]*1000/30)}:all=1[p{i}];'
    fx+=f'[3:a]asplit={len(clicks)}'+''.join(f'[t{i}]' for i in range(len(clicks)))+';'
    for i,(ms,speed,volume) in enumerate(clicks):
        fx+=f'[t{i}]asetrate={round(48000*speed)},aresample=48000,volume={volume:.5f},adelay={ms}:all=1[u{i}];'
    fx+='[music][p0][p1][p2]'+''.join(f'[u{i}]' for i in range(len(clicks)))
    fx+=f'amix=inputs={len(clicks)+4}:duration=first:normalize=0,alimiter=limit=0.95:level=false:latency=1[mix]'
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(video),'-ss',str(start),'-t',str(sec),'-i',str(audio),'-i',str(sfx),
        '-i',str(button),
        '-filter_complex',fx,'-map','0:v','-map','[mix]','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',str(out)],check=True)
    v,a=json.loads(subprocess.check_output(['ffprobe','-v','error','-of','json','-show_streams',str(out)]))['streams']
    assert v['width']==1080 and v['height']==1920 and int(v['nb_frames'])==N and a['codec_name']=='aac'
    assert all(abs(float(s['duration'])-sec)<.05 for s in [v,a])
    subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(out),'-f','null','-'],check=True)
    out.replace(DEST)
    print('Verified',DEST,flush=True)

if __name__=='__main__':
    with TemporaryDirectory(dir=ROOT) as tmp,sync_playwright() as pw:
        b=launch(pw)
        quick='--quick' in sys.argv
        dest=Path(sys.argv[sys.argv.index('--quick')+1]) if quick else Path(tmp)
        dest.mkdir(exist_ok=True,parents=True)
        record(b,dest,quick)
        b.close()

