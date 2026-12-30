'use strict';
// 离线分析的三个频带每秒 25 个采样。只解码当前曲目。视觉和触感都读取歌曲时间。
const Pulse=(()=>{
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const modes=[['off','关闭'],['peak','高潮'],['beat','跟拍']];
  const speeds=[[4,'每 4 拍'],[2,'每 2 拍'],[1,'每拍']];
  let selected='',frames='',context,buffer,source,previewFrame=0,scoreFrame=0,buzzing=false;
  let tapBuffer,decoding=false;
  const taps=new Set();
  const media={};
  // 部分内嵌浏览器只提供 HTMLAudioElement，继续复用同一份短音效。
  function smallAudio(kind){
    if(!media[kind]){
      const file=kind==='tap'?'ui-tap':'heart-pop';
      const url=globalThis.HOP_RES?'data:audio/wav;base64,'+(kind==='tap'?UITapWav:HeartPop):'assets/sounds/'+file+'.wav';
      const clip=new Audio(url);
      clip.preload='auto';clip.preservesPitch=false;
      media[kind]=clip;
    }
    return media[kind];
  }
  function playSmall(kind,volume,speed=1){
    try{
      const clip=smallAudio(kind);
      if(clip.currentTime)clip.currentTime=0;
      clip.volume=volume;clip.playbackRate=speed;
      clip.play()?.catch(()=>{});
    }catch{}
  }
  function read(song,time){
    const item=PulseData[song.id];
    if(song.id!==selected){
      selected=song.id;
      frames=atob(item.frames);
    }
    const frame=Math.max(0,time*25),f=Math.floor(frame),a=frame-f;
    const idx=(time-song.first)*song.bpm/60,beat=Math.floor(idx+1e-7);
    const band=(channel,offset=0)=>{
      const pos=(f+offset)*3+channel;
      return ((frames.charCodeAt(pos)||0)*(1-a)+(frames.charCodeAt(pos+3)||0)*a)/255;
    };
    const hot=item.hot[Math.floor(beat/8)]==='1';
    const lo=band(0),mid=band(1),hi=band(2);
    const kick=beat<0?0:Math.exp(-7*(idx-beat))*(.35+.65*lo);
    return {beat,hot,kick,lo,mid,hi,band};
  }
  function awaken(){
    if(IS_DECK||document.hidden)return false;
    try{
      if(!context)context=new (window.AudioContext||window.webkitAudioContext)();
      if(context.state==='suspended'||context.state==='interrupted')context.resume().catch(()=>{});
      return true;
    }catch{return false}
  }
  function unlock(){
    if(IS_DECK||document.hidden||!prefs.sfx)return;
    if(!awaken()){smallAudio('pop');return}
    if(buffer||decoding)return;
    decoding=true;
    try{
      context.decodeAudioData(BunnyMesh.unpack(HeartPop)).then(b=>{buffer=b}).catch(()=>{}).finally(()=>{decoding=false});
    }catch{decoding=false}
  }
  function quietTaps(){
    media.tap?.pause();
    for(const node of taps)try{node.stop()}catch{}
    taps.clear();
  }
  function tap(action,button){
    if(prefs.muted||!prefs.volume||!prefs.clickSfx){quietTaps();return}
    if(IS_DECK||document.hidden||action==='greet'||action==='buzz-test')return;
    const main=button.classList.contains('go'),small=action.includes(':')||action==='sound';
    const speed=main ? .88 : small ? 1.32 : action==='studio' ? 1.04 : 1.16;
    const volume=prefs.volume*(main ? .007 : small ? .004 : .0057);
    if(!awaken()){playSmall('tap',volume,speed);return}
    try{
      // 预剪掉开头的空白。直接复制采样，首次点按不必再等待异步解码。
      if(!tapBuffer){
        const samples=new Int16Array(BunnyMesh.unpack(UITapWav),44);
        tapBuffer=context.createBuffer(1,samples.length,48000);
        const out=tapBuffer.getChannelData(0);
        for(let i=0;i<samples.length;i++)out[i]=samples[i]/32768;
      }
      const node=context.createBufferSource(),gain=context.createGain();
      node.buffer=tapBuffer;
      node.playbackRate.value=speed;
      gain.gain.value=volume;
      node.connect(gain);gain.connect(context.destination);
      node.onended=()=>{taps.delete(node);node.disconnect();gain.disconnect()};
      node.start();taps.add(node);
    }catch{playSmall('tap',volume,speed)}
  }
  function silence(){
    media.pop?.pause();
    try{source?.stop()}catch{}
    source=null;
  }
  function pop(){
    if(prefs.muted||!prefs.sfx||!prefs.volume||document.hidden)return;
    silence();
    if(!buffer){playSmall('pop',prefs.volume*.009);return}
    const gain=context.createGain();
    gain.gain.value=prefs.volume*.009;
    source=context.createBufferSource();
    source.buffer=buffer;source.connect(gain);gain.connect(context.destination);source.start();
  }
  function vibrate(pattern){
    if(IS_DECK||document.hidden||!navigator.vibrate)return false;
    try{buzzing=!!navigator.vibrate(pattern);return buzzing}catch{return false}
  }
  function stopBuzz(){
    if(buzzing)try{navigator.vibrate(0)}catch{}
    buzzing=false;
  }
  function stop(){
    stopBuzz();silence();
    cancelAnimationFrame(previewFrame);
    cancelAnimationFrame(scoreFrame);
  }
  function test(){
    stopBuzz();
    const ok=vibrate([24,70,44]);
    $('buzz-status').textContent=ok?'已请求两次短震，请感受手机反馈':'当前环境未响应震动，仍有画面和音效';
  }
  function controls(){
    const row=(key,label,choices)=>`<div class="buzz-row" role="group" aria-label="${label}"><b>${label}</b><div>
      ${choices.map(([value,name])=>`<button data-do="buzz:${key}:${value}" aria-pressed="${prefs[key]===value}">${name}</button>`).join('')}
      </div></div>`;
    return `<div class="buzz-box">
      <div class="buzz-title"><b>手机震动</b><button data-do="buzz-test">${icon('hand',16)}试震</button></div>
      ${row('buzz','音乐',modes)}${row('interval','频率',speeds)}
      <small id="buzz-status" role="status">${navigator.vibrate?'高潮跟随高能段，跟拍覆盖整首歌':'当前环境不支持震动，设置可保留'}</small>
    </div>`;
  }
  function choose(key,value,btn){
    if(key!=='buzz'&&key!=='interval')return;
    stopBuzz();
    prefs[key]=key==='interval'?Number(value):value;
    for(const el of btn.parentElement.children)el.setAttribute('aria-pressed',String(el===btn));
    persist();
  }
  function burst(hearts,lost){
    const stage=document.querySelector('.arena');
    const msg=$('damage');
    msg.innerHTML=`<span class="shards">${charm(0,32)}${charm(0,32)}</span><b>−${lost}</b><small>${hearts?'剩 '+hearts+' 颗心':'爱心耗尽'}</small>`;
    for(const el of [stage,msg,...$('lives').children]){
      for(const anim of el.getAnimations())if(anim.id==='damage')anim.cancel();
    }
    const animate=(el,frames,duration)=>el.animate(frames,{duration,id:'damage',easing:'ease-out'});
    const calm=reduced.matches||!prefs.spark;
    animate(msg,calm?{opacity:[1,1,1,0]}:[
      {opacity:0,transform:'translateY(6px) scale(.8)'},{opacity:1,transform:'translateY(-3px) scale(1.12)',offset:.18},
      {opacity:1,transform:'translateY(0) scale(1)',offset:.76},{opacity:0,transform:'translateY(-8px)'}],720);
    if(calm)return;
    animate(stage,{transform:['translateX(0)','translateX(-4px)','translateX(3px)','translateX(-2px)','translateX(0)']},205);
    const edge=$('hurt-edge');
    edge.getAnimations().forEach(a=>a.cancel());
    animate(edge,{opacity:[.88,.54,0]},450);
    for(let i=hearts;i<hearts+lost;i++){
      const heart=$('lives').children[i];
      if(heart)animate(heart,{transform:['scale(1.55)','scale(.62)','scale(1.12)','scale(1)'],filter:['brightness(2)','grayscale(1)'],opacity:[1,.6]},430);
    }
  }
  function session(song){
    let beat=-1,miss=0,safeUntil=-1,peak=false;
    const scene=$('stage-art');
    return (run,playing)=>{
      const t=run.time,p=read(song,t);
      const animated=prefs.spark&&!reduced.matches;
      if(peak!==(p.hot&&animated)){
        peak=p.hot&&animated;
        scene.parentElement.classList.toggle('peak',peak);
      }
      if(animated){
        scene.style.transform=`translate3d(${-run.x*4+Math.sin(t*.69)*2}px,${Math.cos(t*.58)*3}px,0) scale(${1+p.kick*(peak?.017:.008)})`;
      }else if(scene.style.transform)scene.style.transform='';
      const changed=beat!==p.beat;
      beat=p.beat;
      if(!IS_DECK&&playing&&!document.hidden){
        if(miss<run.miss){
          burst(run.hearts,run.miss-miss);
          pop();safeUntil=t+.25;
          if(prefs.hitBuzz)vibrate(run.hearts?[38,38,46]:[60,45,85]);
        }else if(changed&&beat>=0&&beat<song.beats.length&&t>safeUntil&&!run.done&&
                 (prefs.buzz==='beat'||(prefs.buzz==='peak'&&p.hot))&&beat%prefs.interval===0){
          vibrate(Math.round(11+Number(song.power[beat])*4+8*p.lo+(p.hot?5:0)));
        }
      }
      miss=run.miss;
      return p;
    };
  }
  function preview(){
    cancelAnimationFrame(previewFrame);
    const canvas=$('preview-wave');
    if(canvas)canvas.hidden=!audition;
    if(!canvas||!audition||!prefs.spark||reduced.matches)return;
    const c=canvas.getContext('2d');c.setTransform(2,0,0,2,0,0);
    let last=-100;
    function tick(now){
      if(!audition||!canvas.isConnected)return;
      if(now-last>=32){
        last=now;c.clearRect(0,0,390,100);
        sceneryWave(c,50,playerAudio.currentTime,read(track(),playerAudio.currentTime),true);
      }
      previewFrame=requestAnimationFrame(tick);
    }
    previewFrame=requestAnimationFrame(tick);
  }
  function count(total){
    const target=document.querySelector('.result-score');
    if(!target||IS_DECK||reduced.matches||!total)return;
    const begin=performance.now();
    function frame(now){
      if(!target.isConnected)return;
      const t=Math.min(1,Math.max(0,(now-begin-160)/880));
      target.textContent=points(Math.round(total*(1-(1-t)**3)));
      if(t<1)scoreFrame=requestAnimationFrame(frame);
    }
    frame(begin);
  }
  return {read,controls,choose,test,unlock,tap,quietTaps,stop,stopBuzz,silence,session,preview,count,reduced};
})();

// 丝带的振幅、纵向脉冲和小节峰值由当前频带控制，滚动时采样最近约一秒。
function sceneryWave(c,y,t,p,preview=false){
  c.save();
  c.translate(0,y);
  const cyan=preview?'#248af8':'#75fffe',pink=preview?'#ff60b4':'#ff9adc';
  const g=c.createLinearGradient(0,0,390,0);
  [cyan,'#ffffee',pink,'#f6ebff',cyan].forEach((color,i)=>g.addColorStop(i/4,color));
  const lift=p.hot?1.18:1;
  const speed=t*3.1;
  c.lineCap='round';
  for(let j=0;j<3;j++){
    c.beginPath();
    for(let i=0;i<=78;i++){
      const u=i/78,x=i*5;
      const away=Math.abs(u-.5)*2;
      const amplitude=(4+18*p.band(j,-Math.round(away*21))+9*p.kick)*lift;
      const swing=Math.sin(u*12+speed+j*.84)+.43*Math.cos(u*23-speed*.64+j*2);
      const dy=swing*amplitude*(.23+.71*away);
      if(!i)c.moveTo(x,dy);
      else c.lineTo(x,dy);
    }
    c.strokeStyle=j===0?g:j===1?pink:cyan;
    c.globalAlpha=j===0?.25:.12;c.lineWidth=j===0?8:5;c.stroke();
    c.globalAlpha=j===0?.98:.83;c.lineWidth=j===0?2.3:1.3;c.stroke();
  }
  // 两翼短柱随低频与鼓点起伏，中央给连击和判定留空。
  c.strokeStyle=g;c.lineWidth=2.6;
  for(let k=0;k<24;k++){
    const x=4+k*5;
    const h=(2+p.band(k%3,-Math.floor(k*.6))*16+p.kick*9)*(1-k/25);
    c.globalAlpha=.72-k*.017;
    c.beginPath();c.moveTo(x,-h);c.lineTo(x,h);c.moveTo(390-x,-h);c.lineTo(390-x,h);c.stroke();
  }
  c.restore();
}

function stageAir(c,h,horizon,t,p,night,spark,env){
  c.save();
  // 从地平线向两侧扫出的灯束，保持轨道和预告跳台的对比度。
  const edge=({blossom:'#fff2ae',orbit:'#af98ff',lagoon:'#76ffe8',sunset:'#ffb586'})[env]||(night?'#76ffe8':'#ffe6ff');
  const wash=c.createLinearGradient(0,horizon,0,58);
  wash.addColorStop(0,'#ffffff00');wash.addColorStop(.46,edge);wash.addColorStop(1,'#ffffff00');
  c.fillStyle=wash;
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const x=195+s*(112+29*i),top=195+s*(70+116*Math.sin(t*.86+i*1.4));
      c.globalAlpha=(.055+.067*p.lo+.082*p.kick)*(p.hot?1.5:1);
      c.beginPath();c.moveTo(x,horizon);c.lineTo(top-24,58);c.lineTo(top+24,58);c.closePath();c.fill();
    }
  }
  c.globalAlpha=1;
  sceneryWave(c,h*.286+9,t,p);
  // 主光效放在跑道两翼，中央预留给角色、判定和下一块跳台。
  if(env==='sunset'){
    c.lineCap='round';
    for(let j=0;j<6;j++){
      const z=(j/6+t*.34)%1;
      const y=horizon+Math.pow(z,1.6)*h*.38;
      const extent=46+z*152;
      c.globalAlpha=.7*Math.sin(Math.PI*z)*(.65+.35*p.lo);
      c.lineWidth=1+z*1.5;c.strokeStyle=j%2?'#ffb3e6':'#ffe5a8';
      c.beginPath();c.moveTo(0,y);c.lineTo(195-extent,y);c.moveTo(390,y);c.lineTo(195+extent,y);c.stroke();
    }
    // 两条倏忽掠过城市天际线的灯带。
    for(const dir of [-1,1]){
      const y=horizon*(dir===1?.87:.92);
      const x=dir*(((t*.32+(dir===1?.5:0))%1)*650-130)+195;
      const beam=c.createLinearGradient(x-dir*112,y,x,y);
      beam.addColorStop(0,'#ff857a00');beam.addColorStop(1,'#fff4b3');
      c.globalAlpha=.9;c.lineWidth=1.8+p.kick;c.strokeStyle=beam;
      c.beginPath();c.moveTo(x-112*dir,y+12);c.lineTo(x,y);c.stroke();
      spark(x,y,4.7,'#fff9cb');
    }
  }
  if(env==='orbit'){
    for(let i=0;i<5;i++){
      const a=(i*.381+t*(.31+i*.019))%1;
      const x=(i*137+230)%625-255*a,y=62+a*(horizon-110);
      const tail=c.createLinearGradient(x,y,x+91,y-74);
      tail.addColorStop(0,'#fffaf3');tail.addColorStop(.28,i%2?'#e59cfc':'#a3fdff');tail.addColorStop(1,'#a4baff00');
      c.globalAlpha=Math.sin(a*Math.PI)*.84;
      c.strokeStyle=tail;c.lineWidth=1.65+p.kick;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+91,y-74);c.stroke();
      spark(x,y,3.5+3*p.hi,'#fffeee');
    }
  }
  if(env==='lagoon'){
    c.save();
    for(let i=0;i<3;i++){
      const a=(i*.33+t*.049)%1;
      const x=195+(i%2?1:-1)*(118+25*(i%3)+12*Math.sin(t+i*3));
      const y=horizon+39-a*horizon;
      const size=8+i*2+Math.sin(t*3+i)*1.4+p.kick*1.1;
      c.globalAlpha=Math.sin(a*Math.PI)*.82;
      const glow=c.createRadialGradient(x,y-6,1,x,y,size*1.3);
      glow.addColorStop(0,'#fffaff');glow.addColorStop(.55,i%2?'#ffa1ffbc':'#98fcffd1');glow.addColorStop(1,'#ba92ff87');
      c.fillStyle=glow;c.strokeStyle='#fffaffdd';c.lineWidth=1.2;
      c.beginPath();c.ellipse(x,y,size,size*.84,0,Math.PI,Math.PI*2);
      c.quadraticCurveTo(x,y+size*.34,x-size,y);c.fill();c.stroke();
      c.lineWidth=.84;
      for(let j=-2;j<=2;j++){
        const tx=x+j*size*.34,wiggle=3.8*Math.sin(t*2+i+j*.5);
        c.beginPath();c.moveTo(tx,y);c.bezierCurveTo(tx+wiggle,y+9,tx-wiggle,y+15,tx+wiggle,y+size*(2.11-Math.abs(j)*.4));c.stroke();
      }
    }
    c.restore();
  }
  const count=env==='blossom'?31:env==='night'?36:22;
  for(let i=0;i<count;i++){
    const up=env==='day'||env==='lagoon';
    const a=(i*.618+t*(up?-.062:.055)*(1+(i%4)*.19)+1000)%1;
    const x=195+(i%2?1:-1)*(71+115*((i*.1781+.09*Math.sin(i+t*.8)+1)%1));
    const y=63+a*((env==='day'||env==='orbit'||env==='sunset'?horizon:h*.80)-57);
    const r=(1.32+i%4*.68)*(1+.54*p.kick);
    c.globalAlpha=Math.sin(a*Math.PI)*(.54+.44*p.hi);
    if(env==='blossom'){
      c.save();c.translate(x,y);c.rotate(i*.96+t*(1+i%3*.43));
      c.scale(.66+.34*Math.sin(i+t*2.46),1);
      c.fillStyle=i%3===0?'#fff4fc':i%3===1?'#ff8db5':'#ffd4ee';
      c.strokeStyle='#fff5faad';c.lineWidth=.72;
      c.beginPath();c.moveTo(0,r*2.1);c.bezierCurveTo(-r*2.2,r*.6,-r*1.7,-r*1.4,-r*.41,-r*1.8);
      c.lineTo(0,-r*1.1);c.lineTo(r*.52,-r*1.9);c.bezierCurveTo(r*2,-r,r*1.15,r,0,r*2.1);c.fill();c.stroke();
      c.restore();
    }else if(env==='night'&&i%4!==0){
      c.fillStyle='#edfcff';c.beginPath();c.arc(x,y,r*.64,0,Math.PI*2);c.fill();
    }else if(!up||i%3===1)spark(x,y,r,i%4?'#fff':'#a7fff8');
    else{
      const size=env==='lagoon'?r*2.76:r*2.1;
      c.lineWidth=1;c.strokeStyle='#ffffffd6';
      c.beginPath();c.arc(x,y,size,0,Math.PI*2);c.stroke();
      c.fillStyle='#fffcffee';c.beginPath();c.arc(x-size*.38,y-size*.49,r*.48,0,Math.PI*2);c.fill();
    }
  }
  c.restore();
}

