'use strict';
// 主游戏内的角色试摆。角度和灯光直接驱动骨架画布，位置与大小从脚底锚点调整。
const Showroom=(()=>{
  let origin='home',draft,tool='rotate',playhead=0,dragged=false;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const wrapAngle=v=>((Math.round(v)+180)%360+360)%360-180;
  const fresh=()=>({angle:0,scale:100,light:100,x:0,y:0,motion:'act',time:0,paused:false});
  const saved=r=>prefs.fits?.[r.id]?{...fresh(),...prefs.fits[r.id]}:null;
  const length=()=>draft.motion==='run'?2:draft.motion==='idle'?4:8;
  function open(){
    origin=current;
    if(origin==='home')position=roles.indexOf(runner());
    draft=saved(roles[position])||fresh();
    if(origin==='roles'&&runningPose){draft.motion='run';draft.paused=false;draft.time=0}
    if(origin==='home'||view<3)draft.angle=wrapAngle(BonnieActor.angle);
    tool='rotate';playhead=draft.time;show('studio');
  }
  function render(){
    const r=roles[position];
    const range=(k,label,min,max,unit)=>`<label class="pose-line"><span>${label}</span><input type="range" aria-label="${label}" id="fit-${k}" min="${min}" max="${max}" value="${draft[k]}"><b id="out-${k}">${draft[k]}${unit}</b></label>`;
    return `<section class="page sugar studio" style="--tint:${r.tint};--r-ink:${r.ink}">
      ${decos()}${titleBar('角色试摆','DRESSING ROOM','studio-back')}
      <div class="model-view" data-spin="studio">
        <div class="model-heart"></div><div class="model-orbit"></div><div class="platform"></div>
        <img class="avatar" src="${r.views[0]}" alt="${r.name}试摆">
        <span class="model-no">${r.name}</span>
        <button class="recenter" data-do="pose-reset">${icon('replay',16)}重置</button>
        <b id="pose-hint">左右滑动转身 · 双指缩放</b>
      </div>
      <div class="pose-panel">
        <div class="fit-tabs">
          <button data-do="tool:rotate" aria-pressed="true">${icon('spin',17)}旋转</button>
          <button data-do="tool:move" aria-pressed="false">${icon('hand',17)}移动</button>
          <button data-do="pose-front">正面</button>
          <button data-do="pose-back">背面</button>
        </div>
        ${range('angle','角度',-180,180,'°')}${range('scale','大小',72,114,'%')}${range('light','灯光',60,140,'%')}
        <div class="fit-anim">
          <select aria-label="选择动作" id="motion"><option value="act">跳跃招手</option><option value="idle">待机歪头</option><option value="run">节拍奔跑</option></select>
          <button data-do="pose-play" id="pose-play">暂停</button>
          <input type="range" id="pose-time" min="0" max="1000" aria-label="动作进度">
        </div>
        <div class="pose-actions">${sub('pose-save','保存图片','star')}${primary('pose-apply',origin==='home'?'应用到首页':'使用造型','check')}</div>
      </div>
    </section>`;
  }
  const measures=new WeakMap();
  function layout(p){
    const home=current==='home',host=document.querySelector(home?'.cover':'.studio .model-view');
    if(!host||!p)return;
    let rect=measures.get(host);
    if(!rect||rect.h!==designH){
      const image=host.querySelector(home?'.headliner':'.avatar');
      const unit=home?image.offsetWidth:Math.min(image.offsetWidth,image.offsetHeight);
      const mark=document.querySelector('.home-brand');
      const floor=home?host.offsetTop+.782*host.offsetHeight:host.offsetHeight*.89;
      const ceiling=home?mark.offsetTop+mark.offsetHeight+9:2;
      const room=floor-unit*27/390-ceiling;
      rect={h:designH,room,unit,limit:home?Math.min(15,8+(designH-693)*.06):Math.min(20,host.offsetHeight-floor-7)};
      measures.set(host,rect);
    }
    // 不改动保存的姿态。每个屏幕只对展示区域做边界保护，给耳朵、标题和工具留空间。
    const {room,unit,limit}=rect;
    const bunny=(home?runner():roles[position]).id==='hop';
    const scale=Math.min(p.scale/100,(room+limit)/(unit*.87));
    const edge=Math.max(0,190-unit*scale*(bunny?.419:.35));
    const x=clamp(p.x,-edge,edge);
    const y=clamp(p.y,Math.max(-30,unit*.87*scale-room),limit);
    host.style.setProperty('--fit-x',x+'px');
    host.style.setProperty('--fit-y',y+'px');
    host.style.setProperty('--fit-scale',scale);
    if(!home)host.classList.toggle('close-up',p.scale>104||p.y< -10);
  }
  function resize(){
    if(current==='home')layout(saved(runner()));
    if(current==='studio')layout(draft);
  }
  function poster(img,r,a,light=100){
    if(!img||!img.isConnected)return;
    const index=Math.abs(a)>130?2:Math.abs(a)>45?1:0;
    const src=r.views[index];
    if(img.getAttribute('src')!==src)img.src=src;
    img.style.scale=index===1&&a>0?'-1 1':'';
    img.style.filter='brightness('+light+'%) drop-shadow(0 5px 5px #823f9930)';
  }
  function sync(time){
    if(current!=='studio'||!$('pose-time'))return;
    playhead=time%length();
    const n=Math.round(playhead*1000/length());
    if(Number($('pose-time').value)!==n)$('pose-time').value=n;
  }
  function update(restart=false){
    if(current!=='studio')return;
    layout(draft);
    for(const k of ['angle','scale','light']){
      $('fit-'+k).value=draft[k];
      $('out-'+k).textContent=draft[k]+(k==='angle'?'°':'%');
    }
    $('motion').value=draft.motion;
    $('pose-play').textContent=draft.paused?'播放':'暂停';
    if(restart)sync(draft.time);
    BonnieActor.pose(draft,restart);
    if(!document.querySelector('.studio canvas.avatar'))poster(document.querySelector('.studio img.avatar'),roles[position],draft.angle,draft.light);
  }
  function bind(){
    const avatar=document.querySelector('img.avatar');
    BonnieActor.mount(avatar,'studio',0,roles[position],draft);
    for(const key of ['angle','scale','light']){
      $('fit-'+key).oninput=e=>{draft[key]=Number(e.target.value);update()};
    }
    $('motion').onchange=e=>{draft.motion=e.target.value;draft.paused=false;draft.time=0;update(true)};
    $('pose-time').oninput=e=>{draft.paused=true;draft.time=Math.min(.99999,Number(e.target.value)/1000)*length();update(true)};
    layout(draft);update(true);
    BonnieActor.load(roles[position]).then(mesh=>{
      if(mesh||!avatar.isConnected)return;
      $('pose-hint').textContent='当前为静态预览 · 左右滑动切换视角';
      for(const el of document.querySelectorAll('.fit-anim>*'))el.disabled=true;
    });
  }
  function apply(){
    prefs.fits={...prefs.fits,[roles[position].id]:{...draft}};
    prefs.role=roles[position].id;persist();
    if(origin==='home'){show('home');tell('已应用 '+runner().name+' 的造型')}
    else{view=0;runningPose=false;show('roles');tell('已保存造型，跑道上自动朝前')}
  }
  function save(){
    const image=BonnieActor.snapshot()||document.querySelector('.studio img.avatar');
    if(!image?.width||image instanceof HTMLImageElement&&!image.naturalWidth){tell('角色加载中，请稍后再试');return}
    try{
      const out=document.createElement('canvas');out.width=out.height=1170;
      const ctx=out.getContext('2d'),s=9.45*draft.scale;
      const room=Math.max(0,570-s*.414),x=clamp(draft.x*3,-room,room);
      const foot=clamp(1028+draft.y*3,20+s*.91,1150-s*.06);
      ctx.translate(585+x,foot);
      if(image instanceof HTMLImageElement){
        if(image.style.scale.startsWith('-'))ctx.scale(-1,1);
        ctx.filter='brightness('+draft.light+'%)';
      }
      ctx.drawImage(image,-s/2,-s*363/390,s,s);
      const a=document.createElement('a');a.download=roles[position].name+'-试摆.png';
      a.href=out.toDataURL('image/png');document.body.append(a);a.click();a.remove();tell('已生成透明角色图');
    }catch{tell('当前环境无法导出角色图，可使用屏幕截图')}
    finally{BonnieActor.restoreSize()}
  }
  function action(key,value){
    switch(key){
      case 'studio':open();break;
      case 'studio-back':show(origin);break;
      case 'pose-apply':apply();break;
      case 'pose-save':save();break;
      case 'pose-front':case 'pose-back':draft.angle=key==='pose-front'?0:180;update();break;
      case 'pose-play':draft.time=playhead;draft.paused=!draft.paused;update(true);break;
      case 'pose-reset':draft=fresh();update(true);break;
      case 'tool':
        tool=value;
        for(const btn of document.querySelectorAll('[data-do^="tool:"]'))btn.setAttribute('aria-pressed',String(btn.dataset.do==='tool:'+tool));
        $('pose-hint').textContent=(tool==='move'?'拖动调整位置':'左右滑动转身')+' · 双指缩放';break;
    }
  }
  function gestures(){
    const pad=document.querySelector('[data-spin]');
    if(!pad)return;
    const editor=pad.dataset.spin==='studio',pointers=new Map();
    let baseX=0,baseY=0,yaw=0,x=0,y=0,startSpan=0,startScale=0;
    const span=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)};
    function anchor(p){
      baseX=p.x;baseY=p.y;yaw=BonnieActor.angle;
      if(editor){x=draft.x;y=draft.y}
    }
    pad.onpointerdown=e=>{
      if(e.button!==0||modal||e.target.closest('button:not(.greet)')||pointers.size>=(editor?2:1))return;
      const p={x:e.clientX,y:e.clientY};
      pointers.set(e.pointerId,p);pad.setPointerCapture(e.pointerId);
      if(pointers.size===1){dragged=false;anchor(p)}
      else{dragged=true;startSpan=span();startScale=draft.scale}
      pad.classList.add('grabbing');
    };
    pad.onpointermove=e=>{
      if(!pointers.has(e.pointerId)||modal)return;
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pointers.size===2){
        draft.scale=clamp(Math.round(startScale*span()/Math.max(12,startSpan)),72,114);update();return;
      }
      const dx=(e.clientX-baseX)/zoom,dy=(e.clientY-baseY)/zoom;
      if(!dragged&&Math.hypot(dx,dy)<4)return;
      dragged=true;finger=null;
      if(editor&&tool==='move'){
        draft.x=clamp(Math.round(x+dx),-50,50);draft.y=clamp(Math.round(y+dy),-30,24);update();
      }else{
        const a=wrapAngle(yaw+dx*1.22);
        if(editor){draft.angle=a;update()}
        else{
          if(current==='roles'&&view>=3)return;
          BonnieActor.aim(a);
          const label=document.querySelector('.pose-name');
          if(label)label.textContent=(runningPose?'奔跑 · ':'')+a+'°';
        }
        if(!editor&&!document.querySelector('.bonnie-live')){
          const img=pad.querySelector('img.avatar')||document.querySelector('img.headliner');
          if(img){img.dataset.free='1';poster(img,current==='home'?runner():roles[position],a)}
        }
      }
    };
    const end=e=>{
      if(!pointers.delete(e.pointerId))return;
      if(pointers.size===1){anchor(pointers.values().next().value);return}
      pad.classList.remove('grabbing');
      if(dragged){noClick=performance.now()+230;finger=null}
      else if(current==='roles'&&e.type==='pointerup')BonnieActor.greet();
    };
    pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=end;
  }
  return {render,bind,layout,resize,poster,saved,gestures,action,sync};
})();
