'use strict';
// 依据每首歌的实测拍点与强弱，按八拍乐句安排跑道。所有难度共用音频时钟。
const HopStage=(()=>{
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  const span=144,halfWidths=[.35,.30,.265];
  // 预览和实战使用相同的滑动距离换算。只缩放提示图形，不改角色、谱面或判定。
  const slide=(x,delta,width,sensitivity)=>clamp(x+delta*390/width/span*sensitivity/100,-1,1);
  function guideBar(c,y,x,target,half,size=100){
    const scale=size/100,tx=target*span,w=2*span*half;
    c.save();c.translate(195,y);c.scale(scale,scale);c.lineCap='round';
    const line=(mid,len,h,color)=>{
      const dx=(len-h)/2;
      c.beginPath();c.moveTo(mid-dx,0);c.lineTo(mid+dx,0);c.lineWidth=h;c.strokeStyle=color;c.stroke();
    };
    const dot=(radius,color,dx=0,dy=0,ry=radius)=>{
      c.beginPath();c.ellipse(x*span+dx,dy,radius,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();
    };
    line(0,2*span+6,6,'#15214777');line(0,2*span+2,2,'#dfeaff');
    line(tx,w+2,12,'#463056');line(tx,w,10,'#ffdc59');line(tx,w*.46,8,'#fff8b1');
    dot(10,'#152147');dot(8.4,'#fff');dot(6.7,'#27beff');dot(2,'white',-1.8,-2,1.5);
    c.restore();
  }
  function chart(song,level){
    // 相同曲目始终得到相同走位，不在游戏帧里随机生成。
    const phrases=[
      [0,-.24,-.52,-.32,.08,.42,.54,.26],
      [0,.32,.56,.27,-.11,-.43,-.23,.12],
      [0,.21,.44,.18,.47,.23,-.12,-.28],
      [0,-.31,-.53,-.23,-.46,-.14,.21,.33],
      [0,-.26,.06,.38,.06,-.28,-.48,-.18],
      [0,.34,.06,-.28,-.54,-.17,.18,.34]
    ];
    const notes=[],beats=song.beats,step=60/song.bpm;
    const seed=[...song.id].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,0);
    let phrase=phrases[0],sign=1,x=0;
    for(let i=0;i<beats.length;i++){
      const strength=Number(song.power[i]);
      if(i%8===0&&i){
        const h=Math.imul((seed+i)^(seed>>>4),2654435761)>>>0;
        phrase=phrases[(h+strength)%phrases.length];sign=h&256?1:-1;
      }
      const target=phrase[i%8]*sign*[.89,1,1.12][level];
      const reach=step*1.22;
      x+=clamp(target-x,-reach,reach);
      notes.push({at:beats[i],x,gem:strength===3&&i>1&&i%2===1,strength});
    }
    const result=[];
    for(let i=0;i<notes.length;i++){
      const n=notes[i],next=notes[i+1];
      result.push(n);
      if(!next||i<3)continue;
      const extra=level===1?(i%8===6||(n.strength>=2&&i%4===2)):
        level===2&&(i%4===2||n.strength>=2||i%8===3);
      if(extra)result.push({at:(n.at+next.at)/2,x:(n.x+next.x)/2,gem:false,fast:true});
    }
    return result.map((n,i)=>({...n,half:halfWidths[level],i}));
  }
  function newRun(song,level){
    return {song,level,notes:chart(song,level),i:0,time:0,x:0,hearts:3,score:0,combo:0,maxCombo:0,
      perfect:0,great:0,miss:0,gems:0,last:null,done:false};
  }
  function tick(r,t,dir=0) {
    if(r.done||t<r.time||!Number.isFinite(t))return;
    const move=at=>{r.x=clamp(r.x+(at-r.time)*dir*1.9,-1,1);r.time=at;};
    while(r.i<r.notes.length&&r.notes[r.i].at<=t+1e-7) {
      const n=r.notes[r.i++];
      move(n.at);
      const dx=Math.abs(r.x-n.x);
      const grade=dx<=n.half*.46?'PERFECT':dx<=n.half?'GREAT':'MISS';
      r.last={n,grade,x:r.x};
      if(grade==='MISS'){
        r.miss++;r.hearts--;r.combo=0;
        if(r.hearts<=0){r.done=true;break;}
      }else{
        if(grade==='PERFECT')r.perfect++;else r.great++;
        r.score+=(grade==='PERFECT'?1000:650)+Math.min(r.combo,50)*5+(n.gem?500:0);
        if(n.gem)r.gems++;
        r.combo++;r.maxCombo=Math.max(r.maxCombo,r.combo);
      }
    }
    if(!r.done)move(Math.min(r.song.length,t));
    if(t>=r.song.length-.001)r.done=true;
  }
  function result(r) {
    const n=r.notes.length,acc=(r.perfect+.65*r.great)/Math.max(1,r.i),passed=r.hearts>0&&r.i===n;
    return {score:r.score,perfect:r.perfect,great:r.great,miss:r.miss,max:r.maxCombo,passed,
      gems:r.gems,totalGems:r.notes.filter(n=>n.gem).length,count:r.i,total:n,
      acc:(acc*100).toFixed(1),rank:!passed?'—':acc>=.95?'S':acc>=.8?'A':acc>=.66?'B':'C'};
  }
  // 玻璃壳按颜色、宽度缓存。曲面反射与内阴影只绘制一次，游戏帧仅采样舞台并移动光带。
  const tiles=new Map();
  const swatches={
    miss:['#ffedf5','#ff5a98','#ad154c','#ffd5c5'],
    star:['#ffffe9','#ffda43','#e96807','#fff8a0'],
    fast:['#fef3ff','#c7a9ff','#6c42e4','#ffafe8'],
    next:['#f6ffff','#54ffed','#007da5','#95feff'],
    sky:['#e3faff','#6adfff','#204cd7','#c4baff'],
    ice:['#edffff','#48cbff','#214cc3','#99c1ff']
  };
  function glass(hw,type){
    const key=type+':'+hw;
    if(tiles.has(key))return tiles.get(key);
    const [light,tint,deep,rim]=swatches[type];
    const w=148,h=82,texture=document.createElement('canvas');
    texture.width=w*3;texture.height=h*3;
    const g=texture.getContext('2d');g.setTransform(3,0,0,3,w*1.5,h*1.5);
    g.lineJoin=g.lineCap='round';
    function shape(a,b,shift=0){
      const p=new Path2D(),far=a-4,top=shift-b,bot=shift+b;
      p.moveTo(-far+10,top);
      p.lineTo(far-9,top);
      p.bezierCurveTo(far-2,top,far,top+3,far+1.3,top+8);
      p.lineTo(a-.4,bot-10);
      p.bezierCurveTo(a+1,bot-3,a-2,bot,a-10,bot);
      p.quadraticCurveTo(0,bot+1.2,-a+10,bot);
      p.bezierCurveTo(-a+2,bot,-a-1,bot-3,-a+.4,bot-10);
      p.lineTo(-far-1.3,top+8);
      p.bezierCurveTo(-far,top+3,-far+2,top,-far+10,top);
      p.closePath();return p;
    }
    const path=shape(hw,16),inner=shape(hw-3.35,13),base=shape(hw,16,8.5);
    function ramp(x,y,u,v,stops){
      const fill=g.createLinearGradient(x,y,u,v);
      for(const [t,color] of stops)fill.addColorStop(t,color);
      return fill;
    }
    function line(p,col,width){g.strokeStyle=col;g.lineWidth=width;g.stroke(p)}
    function fill(p,col){g.fillStyle=col;g.fill(p)}
    const across=stops=>ramp(-hw,0,hw,0,stops);
    const vert=stops=>ramp(0,-16,0,16,stops);
    // 接触阴影与内层透光的厚玻璃底部。
    g.save();
    g.beginPath();g.rect(-hw-8,10,2*hw+16,29);g.clip();
    g.shadowColor='#06176c91';g.shadowBlur=12;g.shadowOffsetY=9;
    line(base,deep+'c8',1.25);
    g.restore();
    g.save();
    g.clip(base);
    g.fillStyle=ramp(0,11,0,25,[[0,deep+'36'],[.38,deep+'ba'],[.59,deep+'e9'],[.81,tint+'cb'],[.94,light],[1,deep]]);
    g.fillRect(-hw,10,hw*2,16);
    g.fillStyle=across([[0,light],[.04,tint+'88'],[.09,'#fff8fdc4'],[.14,tint+'20'],[.63,light+'33'],[.86,rim+'94'],[.94,light+'bc'],[1,deep]]);
    g.fillRect(-hw,12,hw*2,13);
    g.restore();
    // 透亮的面、彩色内折边和沿边缘分布的高光。
    fill(path,vert([[0,light+'f7'],[.15,tint+'a4'],[.34,tint+'65'],[.67,deep+'63'],[.86,deep+'8a'],[1,tint+'db']]));
    fill(path,across([[0,light+'e2'],[.056,tint+'74'],[.115,light+'05'],[.56,tint+'05'],[.88,light+'12'],[.96,rim+'98'],[1,'#fffaffef']]));
    line(path,vert([[0,'#ffffff'],[.32,light+'f5'],[.76,rim],[1,'#fffaff']]),2.05);
    line(inner,vert([[0,light+'b2'],[.42,tint+'1a'],[.75,deep+'55'],[1,light+'f4']]),1.05);
    g.save();g.clip(path);
    const wave=new Path2D();
    wave.moveTo(-hw,-17);wave.lineTo(hw,-17);wave.lineTo(hw,-8);
    wave.bezierCurveTo(hw*.46,-18,-hw*.37,10,-hw,1);wave.closePath();
    fill(wave,across([[0,light+'a4'],[.48,light+'52'],[.83,'#fffeff1e'],[1,light+'8c']]));
    // 一道软反光与两道彩虹焦散，留下透出场景纹理的中央视窗。
    fill(path,ramp(-hw,-13,hw,24,[[0,'#ffffff00'],[.135,'#fffefec4'],[.18,'#fffffe0a'],[.21,'#ffffff5e'],[.25,'#ffffff00'],[.7,'#ffffff04'],[.86,rim+'68'],[1,'#ffffff02']]));
    const lip=new Path2D();
    lip.moveTo(-hw+1,-1);lip.bezierCurveTo(-hw+1,17,-hw+5,14,-hw+32,14.6);
    lip.quadraticCurveTo(hw-5,16,hw-4,10);
    lip.quadraticCurveTo(hw,5,hw-5,-8);
    line(lip,across([[0,'#fff'],[.22,'#bcffff'],[.56,'#ebfcff25'],[.81,rim],[.98,'#fff']]),1.7);
    g.restore();
    const glint=new Path2D();
    glint.moveTo(-hw+4,-7);glint.quadraticCurveTo(-hw+6,-15.4,-hw+13,-15.4);glint.lineTo(-hw+28,-15.4);
    line(glint,'#fff',2.5);
    g.fillStyle='#fff';g.beginPath();g.ellipse(-hw+32,-15.4,1.6,1.1,0,0,Math.PI*2);g.fill();
    g.beginPath();g.ellipse(hw-8,12.9,3.8,1.28,-.32,0,Math.PI*2);g.fill();
    const tile={texture,path,w,h,tint,deep,light};
    tiles.set(key,tile);return tile;
  }
  function makePainter(canvas,bunny,night,drawActor,env){
    const sceneImage=new Image();
    sceneImage.src=stageArt(env);
    let motion=false,beatLight=0;
    const c=canvas.getContext('2d');
    const W=390,center=195,TAU=2*Math.PI;
    let H=0,ground=0,horizon=0,tone=night?'#87fff4':'#faffff';
    function resize(h) {
      H=h;ground=h*.778;
      horizon=h*({day:.492,night:.518,blossom:.45,orbit:.454,lagoon:.464,sunset:.427}[env]||.49);
      const scale=IS_DECK?3:clamp(devicePixelRatio*canvas.getBoundingClientRect().width/W,1.5,2.25);
      canvas.width=Math.round(W*scale);canvas.height=Math.round(H*scale);
      c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    }
    function stroke(x,y,xx,yy,color,w){
      c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.strokeStyle=color;c.lineWidth=w;c.stroke();
    }
    function oval(x,y,w,h,color,line=0){
      c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);
      if(line){c.lineWidth=line;c.strokeStyle=color;c.stroke()}else{c.fillStyle=color;c.fill()}
    }
    function spark(x,y,r,col){
      c.save();c.translate(x,y);c.beginPath();c.moveTo(0,-r);
      for(let i=0;i<4;i++){c.quadraticCurveTo(.14*r,-.14*r,r,0);c.rotate(Math.PI/2)}
      c.fillStyle=col;c.fill();c.restore();
    }
    function pad(n,r,beat){
      const d=(n.at-r.time)/beat;
      const distance=r.level===2?5.85:r.level===1?7:8;
      if(d<-.68||d>distance)return;
      const k=1/(1+.465*d);
      const x=center+n.x*span*k,y=horizon+(ground-horizon)*k;
      if(y>H*.89)return;
      const now=n.i===r.i,previous=n.i===r.i-1;
      const miss=previous&&r.last?.grade==='MISS';
      const type=miss?'miss':n.gem?'star':n.fast?'fast':now?'next':night?'ice':'sky';
      const hw=n.half*span,slab=glass(hw,type);
      const {texture,path,w,h:height,deep,light,tint}=slab;
      const squeeze=motion&&previous&&!miss&&r.last?Math.min(1,(r.time-n.at)/.19):0;
      const push=Math.sin(squeeze*Math.PI)*(1-squeeze)*1.5;
      const sx=k*(1+push*.042),sy=k*clamp(k,.62,1.15)*(1-push*.12);
      const exit=previous?clamp((H*.884-y-18*sy)/(H*.055),0,1):1;
      if(exit<=0)return;
      c.save();c.globalAlpha=exit*clamp(1+d*1.31,0,1)*clamp((distance-d)/2.5,0,1);
      c.translate(x,y+push*2.7);c.scale(sx,sy);
      c.lineJoin='round';c.lineCap='round';
      if(now){

        c.shadowColor=tint;c.shadowBlur=15*k;
        c.lineWidth=2;c.strokeStyle=tint;c.stroke(path);c.shadowBlur=0;
      }
      // 放大并轻微错移正在显示的舞台局部，直接在玻璃面上产生折射。
      if(k>.4&&motion&&sceneImage.naturalWidth){
        const px=sceneImage.naturalWidth/(W+18),py=sceneImage.naturalHeight/(H+14);
        const dx=hw*sx*.79,dy=11.5*sy;
        const phase=r.time*2.95+n.i*.76;
        c.save();c.clip(path);c.globalAlpha*=.62;
        c.drawImage(sceneImage,(x+9-dx+Math.sin(phase)*4)*px,(y+8-dy+Math.cos(phase)*3)*py,
          dx*2*px,dy*2*py,-hw-1,-17,hw*2+2,34);
        c.restore();
      }
      c.drawImage(texture,-w/2,-height/2,w,height);
      if(motion&&k>.42){
        const phase=(r.time*.66+n.i*.237+11)%1;
        const xx=(phase*2-1)*(hw+21);
        if(xx<hw+16){
          c.save();c.clip(path);
          const shine=c.createLinearGradient(xx-13,-6,xx+10,6);
          shine.addColorStop(0,'#fff0');shine.addColorStop(.46,'#fff7');shine.addColorStop(.72,'#fff2');shine.addColorStop(1,'#fff0');
          c.fillStyle=shine;c.fillRect(-hw,-17,hw*2,35);c.restore();
        }
        spark(-hw+9,-14,2.5+2.3*Math.cos(phase*TAU)+1.2*beatLight,'#fff');
        spark(hw-6,13,2.8+1.3*Math.sin(phase*TAU),'#fff');
      }
      if(miss){
        for(const [col,size] of [[deep+'99',6],['#fff',3.2]]){
          stroke(-7,-6,7,6,col,size);stroke(7,-6,-7,6,col,size);
        }
      }else if(n.gem){
        spark(0,1,14,deep+'bf');spark(0,0,11.6,'#fffdee');
      }else for(const m of n.fast?[-3.6,3.6]:[0]){
        c.beginPath();c.moveTo(-10,m+3.7);c.lineTo(0,m-3.1);c.lineTo(10,m+3.7);
        c.strokeStyle=deep+'ad';c.lineWidth=5.6;c.stroke();
        c.strokeStyle=light;c.lineWidth=3.65;c.stroke();
      }
      if(now){
        const outer=Math.max(hw+14,42/k);
        for(const sign of [-1,1]){
          c.beginPath();c.moveTo(sign*outer,-8.5);c.lineTo(sign*(outer-8.6),0);c.lineTo(sign*outer,8.5);
          c.closePath();c.fillStyle='#ffef64';c.fill();c.strokeStyle='#43305a';c.lineWidth=1.55;c.stroke();
        }
      }
      c.restore();
    }
    function paint(r,guide,sparkles,pulse,guideSize=100) {
      c.clearRect(0,0,W,H);
      const t=r.time,n=r.notes[r.i],prev=r.notes[r.i-1]||{at:0,x:0,i:-1,half:.35};
      const beat=r.song.beats[1]-r.song.beats[0],u=n?clamp((t-prev.at)/(n.at-prev.at),0,1):0;
      const h=n?4*u*(1-u)*Math.min(83,(n.at-prev.at)*137):0;
      const x=center+r.x*span;
      motion=sparkles&&!Pulse.reduced.matches;beatLight=pulse?.kick||0;
      if(motion&&pulse)stageAir(c,H,horizon,t,pulse,night,spark,r.song.env);
      c.save();c.beginPath();c.rect(0,horizon,W,H*.884-horizon);c.clip();
      for(const d of [-1,1]){
        const color=c.createLinearGradient(0,horizon,0,H*.91);
        color.addColorStop(0,'#defcff00');color.addColorStop(.42,tone+'a9');color.addColorStop(1,tone+'44');
        stroke(195,horizon,195+d*span*1.58,horizon+(ground-horizon)*1.58,color,1.9);
        stroke(195,horizon,195+d*(span-4)*1.58,horizon+(ground-horizon)*1.58,color,.65);
      }
      for(let j=0;j<11;j++){
        const k=1/(1+.465*(j-t/beat%1)),y=horizon+(ground-horizon)*k;
        stroke(center-span*k,y,center+span*k,y,tone+'50',1);
        spark(center-span*k,y,k*4,tone);spark(center+span*k,y,k*4,tone);
      }
      if(r.i===0)pad(prev,r,beat);
      for(let i=Math.min(r.notes.length-1,r.i+13);i>=Math.max(0,r.i-1);i--)pad(r.notes[i],r,beat);
      c.restore();
      if(motion)for(let j=0;j<22;j++){
        const z=(j*7.126+t*.43)%1;
        const xx=195+(j%2?1:-1)*(35+125*z+Math.sin(j)*42),yy=horizon+z*H*.34;
        c.globalAlpha=.82*Math.sin(z*Math.PI);spark(xx,yy,1.9+3*z,j%3?'#fff':'#fffba2');
      }
      c.globalAlpha=1;
      if(r.last&&t-prev.at<.45){
        const q=(t-prev.at)/.45,clr=r.last.grade==='MISS'?'#ff6d93':'#fff8ad';
        c.globalAlpha=1-q;oval(center+prev.x*span,ground+q*8,26+46*q,6+11*q,clr,2.5-1.6*q);
        if(motion&&r.last.grade!=='MISS'){
          const landing=center+prev.x*span;
          c.globalAlpha=(1-q)*.85;
          oval(landing,ground+q*9,15+52*q,3+13*q,'#b2fffb',2.35-1.5*q);
          oval(landing,ground+q*7,11+35*q,2.6+10*q,'#ffffffe0',1.3);
          for(let j=0;j<8;j++){
            const angle=j*TAU/8,v=Math.sin(Math.PI*q);
            const x=landing+Math.cos(angle)*(15+45*q),y=ground+Math.sin(angle)*(4+14*q)-v*(10+6*(j%3));
            oval(x,y,1.15+v,1.4+v*1.6,'#c6fcffb3');
            oval(x-.5,y-.8,.58,.72,'#fff');
          }
        }
        if(motion)for(let j=0;j<15;j++){
          const a=j*TAU/15;
          spark(center+prev.x*span+Math.sin(a)*(10+q*58),ground-10+Math.cos(a)*q*24-(40+j%3*14)*4*q*(1-q),3+j%4,j%2?clr:'white');
        }
        c.globalAlpha=1;
      }
      oval(x,ground,22-h*.085,5,'#04235438');oval(x,ground,24,6,'#f8fffdbb',1.35);
      if(h>0){
        const g=c.createLinearGradient(0,ground-h,0,ground);g.addColorStop(0,'#ffffffa8');g.addColorStop(1,'#ffffff00');
        c.fillStyle=g;c.fillRect(x-8,ground-h,16,h);
      }
      const side=115+(H-693)*.065;
      const live=drawActor?.(canvas,x,ground-h+3,side,u,n?n.x-prev.x:0,!!n&&t>0,t,r.i);
      if(!live&&bunny.complete && bunny.naturalWidth) {
        c.save();c.translate(x,ground-h+3);c.rotate(((n?.x??0)-prev.x)*.26*Math.sin(Math.PI*u));
        c.shadowBlur=12;c.shadowColor=night?'#bbfffb':'#3048aa9e';
        c.drawImage(bunny,-side/2,-side*.928,side,side);c.restore();
      }
      if(guide&&n)guideBar(c,H*.91,r.x,n.x,n.half,guideSize);
    }
    return {paint,resize};
  }
  return {chart,newRun,tick,result,makePainter,slide,guideBar,halfWidth:level=>halfWidths[level]};
})();
