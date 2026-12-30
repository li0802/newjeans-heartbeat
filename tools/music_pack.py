"""从指定的本地 FLAC 目录制作完整曲库。用节奏强度推导时间轴，不写入任何音高数据。"""
from pathlib import Path
import json, re, subprocess, shutil, sys, hashlib
import numpy as np
from ui_common import ROOT

source=Path(sys.argv[1] if len(sys.argv)>1 else r'D:\nj音乐包\NewJeans')
folder=ROOT/'assets'/'tracks'
folder.mkdir(exist_ok=True)
albums=['New Jeans','Ditto','OMG','Zero','Be Who You Are','Get Up','A Time Called You','GODS','MY DEMON','NJWMX','How Sweet','Supernatural']
# 相同歌名在不同专辑各占一个入口。映射不随文件系统排序改变。
def order(file):
    a=int(file.parent.name.split('.')[0])
    return (0 if a==1 and file.stem.startswith('01.') else 1 if a==2 else 2,a,int(file.name[:2]),len(file.name))
def audio(args):
    return subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin',*map(str,args)],check=True,stdout=subprocess.PIPE).stdout

def analyse(path):
    raw=audio(['-i',path,'-map','0:a:0','-ac','1','-ar','12000','-f','f32le','-'])
    y=np.frombuffer(raw,dtype='<f4')
    window=np.hanning(480)
    frames=np.lib.stride_tricks.sliding_window_view(np.pad(y,240),480)[::60]
    spec=np.concatenate([np.abs(np.fft.rfft(frames[i:i+2048]*window)) for i in range(0,len(frames),2048)])
    flux=np.maximum(0,np.diff(np.log1p(spec*3),axis=0))
    parts=[flux[:,lo:hi].mean(axis=1) for lo,hi in [(1,8),(8,70),(70,220)]]
    strength=sum(np.minimum(2,p/(np.percentile(p,95)+1e-8))*w for p,w in zip(parts,[1.4,1,1.1]))
    # 整首自相关，跨多个小节比较候选速度，兼顾半拍和重拍。
    n=1<<(2*len(strength)).bit_length()
    corr=np.fft.irfft(abs(np.fft.rfft(strength-strength.mean(),n))**2)[:2600]
    corr/=corr[0]
    bpm=np.arange(78,160,.01)
    lags=12000/bpm
    quality=sum(np.interp(lags*m,np.arange(len(corr)),corr)*w for m,w in
                [(1,2),(2,1.6),(3,1),(4,1.6),(6,1),(8,1.5),(12,1),(16,1.4),(.5,.55)])
    top=[]
    for i in quality.argsort()[::-1]:
        if all(abs(bpm[i]-a)>2 for a,b in top):top.append((round(float(bpm[i]),2),round(float(quality[i]),2)))
        if len(top)==4:break
    rate=top[0][0]
    if abs(rate-round(rate))<.14:rate=round(rate)
    # 整首相位扫描，先锁定最稳定的脉冲，再小范围优化速度以抑制累积漂移。
    env=np.convolve(strength,np.hanning(9)/4,'same')
    times=np.arange(len(env))
    def grid(tempo):
        step=12000/tempo
        phase=np.arange(0,step,1)
        peaks=np.arange(0,len(env)-step,step)[:,None]+phase
        energy=np.interp(peaks,times,env).mean(axis=0)
        return float(energy.max()),int(energy.argmax()),tempo
    peak,offset,rate=max(grid(round(rate+d*.01,2)) for d in range(-22,23))
    step=12000/rate
    ticks=np.arange(offset,len(env)-34,step)
    ticks=ticks[ticks>=105]
    intensity=np.interp(ticks,times,env)
    level=np.percentile(intensity,[25,54,78])
    power=''.join(str(i) for i in np.searchsorted(level,intensity))
    # 试听从强度较高的连续段起播，避免仅听到前奏留白。
    first=int(len(ticks)*.15)
    preview=int(np.convolve(intensity,np.ones(24),'valid')[first:].argmax())+first
    return dict(length=round(len(y)/12000,4),bpm=rate,first=round(ticks[0]/200,4),power=power,
                preview=round(ticks[preview]/200,3)),dict(candidates=top,peak=round(peak/env.mean(),2),pcm=hashlib.sha256(raw).hexdigest())
def main():
    songs=[];info=[]
    for file in sorted(source.rglob('*.flac'),key=order):
        _,a,number,_=order(file)
        title=file.stem.split('. ',1)[1]
        sid='a%02dt%02d'%(a,number)+('-remix' if a==4 and '(' in title else '')
        cover=folder/f'album-{a}.jpg'
        shutil.copyfile(file.parent/'Folder.jpg',cover)
        dest=folder/(sid+'.mp3')
        if not dest.exists() or dest.stat().st_mtime<file.stat().st_mtime:
            audio(['-y','-i',file,'-map','0:a:0','-vn','-map_metadata','-1','-ar','44100','-c:a','libmp3lame','-b:a','160k',dest])
        chart,report=analyse(dest)
        song=dict(id=sid,title=title,albumName=albums[a-1],albumNo=a,**chart)
        songs.append(song)
        info.append(dict(id=sid,source=file.relative_to(source).as_posix(),**report))
        print(sid,title,chart['length'],chart['bpm'],chart['first'],len(chart['power']),report['peak'],report['candidates'],flush=True)
    assert len(set(s['id'] for s in songs))==len(songs)==40
    (ROOT/'tracks.js').write_text('const MusicPack = '+json.dumps(songs,ensure_ascii=False,indent=2)+';\n',encoding='utf8')
    (folder/'来源.json').write_text(json.dumps(info,ensure_ascii=False,indent=2),encoding='utf8')
if __name__=='__main__':
    main()
