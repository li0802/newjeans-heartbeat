"""从本地成品音频提取低、中、高频能量。手机只需查表，支持 file:// 与单文件。"""
from pathlib import Path
import base64, json
import numpy as np
from ui_common import ROOT
from music_pack import audio

def analyse(song):
    path=ROOT/'assets/tracks'/(song['id']+'.mp3')
    y=np.frombuffer(audio(['-i',path,'-map','0:a:0','-ac','1','-ar','12000','-f','f32le','-']),dtype='<f4')
    # 80 ms Hann 窗，40 ms 步长，在帧中心对齐播放位置。
    frames=np.lib.stride_tricks.sliding_window_view(np.pad(y,480),960)[::480]
    spec=np.abs(np.fft.rfft(frames*np.hanning(960)))**2
    bands=np.array([np.sqrt(spec[:,a:b].sum(axis=1)) for a,b in [(3,15),(15,129),(129,481)]]).T
    bands=np.clip(bands/np.maximum(.0001,np.percentile(bands,96,axis=0)),0,1)**.68
    energy=bands@np.array([.41,.30,.29])
    pulse=np.array(list(song['power']),dtype=float)/3
    ticks=(song['first']+np.arange(len(pulse)+1)*60/song['bpm'])*25
    beats=np.array([energy[round(a):round(b)].mean() for a,b in zip(ticks,ticks[1:])])
    # 以八拍为一组评估持续能量与重音，邻组平滑，避免将孤立鼓点标成高潮。
    groups=np.array([np.mean((beats*.78+pulse*.22)[i:i+8]) for i in range(0,len(pulse),8)])
    scores=np.convolve(np.pad(groups,1,mode='edge'),[.18,.64,.18],'valid')
    hot=scores>=np.percentile(scores,72)
    if len(pulse)%8<4 and len(pulse)%8:hot[-1]=False
    if not hot.any():hot[scores.argmax()]=True
    flags=''.join('1' if v else '0' for v in hot)
    data=base64.b64encode(np.rint(bands*255).astype('u1').tobytes()).decode('ascii')
    assert len(bands)>=int(song['length']*25) and np.isfinite(beats).all()
    print(song['id'],len(bands),flags,flush=True)
    return {'hot':flags,'frames':data}

def build():
    songs=json.loads((ROOT/'tracks.js').read_text('utf8').split('=',1)[1].strip().rstrip(';'))
    table={s['id']:analyse(s) for s in songs}
    (ROOT/'pulse-data.js').write_text('const PulseData='+json.dumps(table,separators=(',',':'))+';\n',encoding='utf8')
if __name__=='__main__':build()
