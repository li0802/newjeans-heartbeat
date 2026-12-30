'use strict';
const $=id=>document.getElementById(id);
const data=JSON.parse($('resources').textContent);
$('resources').remove();
const W=390,H=844,F=3;
const id=(i)=>String(i+1).padStart(2,'0');
const bounds=(n,min,max)=>Math.max(min,Math.min(max,n));
const pct=(n,d)=>(n/d*100)+'%';
const defaults=()=>({x:0,y:0,scale:100,angle:0,light:100,view:0,clip:-1,time:0,flip:false});
const all=data.map(r=>({...r,params:defaults(),local:null}));
const role=()=>all[current];
const presets=[0,-69,180];
const startingParams=r=>({...defaults(),clip:r.local?.mesh?.clips.length?0:-1});
let current=0,token=0,shown=null,playing=false,frame=0,stamp=0,drag=null;
let rotateDrag=true;
const tips='左右滑动可以转身。选「移动」可调整角色位置。';
function say(text=tips,mode=''){$('note').textContent=text;$('note').className=mode}
function area(el,rect,w=W,h=H){
  const [x,y,width,height]=rect;
  Object.assign(el.style,{left:pct(x,w),top:pct(y,h),width:pct(width,w),height:pct(height,h)});
}
function setNumber(name,v,unit=''){
  const b=$(name);
  b.value=String(v);
  b.style.setProperty('--pct',pct(Number(b.value)-Number(b.min),Number(b.max)-Number(b.min)));
  $(name+'-n').textContent=(name==='time'?(v/1000*duration()).toFixed(2):String(v))+unit;
}
function duration(){
  const r=role();
  if(r.params.clip===-2)return 2;
  return r.local?.mesh?.clips[r.params.clip]?.duration||0;
}
function reflect(){
  const p=role().params;
  setNumber('light',p.light,'%');
  setNumber('scale',p.scale,'%');setNumber('x',p.x,' px');setNumber('y',p.y,' px');setNumber('angle',p.angle,'°');
  for(const [i,b] of [...$('views').querySelectorAll('button')].entries()){
    const on=role().local?.mesh?Math.abs(p.angle-presets[i])%360===0:i===p.view;
    b.setAttribute('aria-pressed',String(on));
  }
  const d=duration();
  $('scrub').hidden=!d;$('play').disabled=!d;
  $('play').textContent=playing?'暂停动作':'播放动作';
  if(d)setNumber('time',Math.round(p.time/d*1000),' s');
}
function draw(){
  if(!shown||shown.role!==role())return;
  const r=role(),p=r.params,[,top,w,h]=r.view;
  if(r.local?.mesh){
    const el=p.clip===-2 ? r.local.mesh.draw({...p,clip:0,step:p.time*3,inPlace:true},0) : r.local.mesh.draw(p,p.time);
    if(el.parentElement!==$('scene'))$('scene').replaceChildren(el);
    area(el,[0,0,w,h],w,h);
    shown.rect=[0,0,w,h];
  }else{
    const el=shown.image,fit=r.local?315:h*.88;
    const unit=Math.min(fit/el.naturalHeight,(r.local?285:fit)/el.naturalWidth)*p.scale/100;
    const sw=el.naturalWidth*unit,sh=el.naturalHeight*unit;
    const base=r.local?478:top+h*.92-3;
    const rect=[(w-sw)/2+p.x,base-top-sh+p.y,sw,sh];
    area(el,rect,w,h);
    el.style.transform=p.flip?'scaleX(-1)':'none';
    el.style.imageRendering='auto';
    el.style.filter='drop-shadow(0 5px 3px #36488029)';
    if(el.parentElement!==$('scene'))$('scene').replaceChildren(el);
    shown.rect=rect;
  }
}
function pause(){
  playing=false;cancelAnimationFrame(frame);frame=0;$('play').textContent='播放动作';
}
function animate(now){
  const d=duration();
  if(!playing||!d||!shown)return;
  const p=role().params;
  p.time=(p.time+(now-stamp)/1000)%d;stamp=now;
  draw();setNumber('time',Math.round(p.time/d*1000),' s');
  frame=requestAnimationFrame(animate);
}
function turn(){
  const r=role(),p=r.params;
  if(r.local?.mesh)p.angle=(p.angle+270)%360-180;
  else if(!r.local&&r.views.length>1){p.view=(p.view+1)%r.views.length;select(current);return}
  else p.flip=!p.flip;
  reflect();draw();
}
const ops={
  'prev-role':()=>select(current-1),'next-role':()=>select(current+1),
  'reset':()=>reset(),turn,export:()=>save()
};
function hotspots(){
  const hit=$('hits');
  const labels={'prev-role':'上一个角色','next-role':'下一个角色','turn':'切换方向','reset':'还原位置','export':'保存效果图','songs':'返回界面图集'};
  hit.replaceChildren(...Object.entries(role().buttons).map(([action,rect])=>{
    const isBack=action==='songs';
    const el=document.createElement(isBack?'a':'button');
    const i=Number(action.split(':')[1]);
    el.setAttribute('aria-label',labels[action]||all[i]?.name);
    el.title=el.getAttribute('aria-label');
    if(isBack)el.href='界面总览.html';
    else el.onclick=ops[action]||(()=>select(i));
    area(el,rect);
    return el;
  }));
}
async function decoded(src){
  const img=new Image();img.src=src;await img.decode();return img;
}
async function select(i){
  const op=++token;pause();drag=null;$('scene').classList.remove('dragging');
  current=(i+all.length)%all.length;
  const r=role();
  if(!r.local&&r.packedModel&&!r.noGL){
    $('save').disabled=true;shown=null;$('scene').replaceChildren();
    say('正在加载 '+r.name+' …');
    try{
      r.loading??=BunnyMesh.loadModel(BunnyMesh.unpack(r.packedModel));
      const mesh=await r.loading;
      r.base={mesh,builtin:true,name:r.name+'.glb · 内置模型'};
      if(!r.local){r.local=r.base;r.params=startingParams(r)}
    }catch(e){r.noGL=true}
    finally{delete data[all.indexOf(r)].packedModel;delete r.packedModel;delete r.loading}
    if(op!==token)return;
  }
  const local=r.local,p=r.params;
  document.documentElement.style.setProperty('--tint',r.tint);
  $('number').textContent=id(current)+' / '+id(all.length-1);
  [...$('roles').children].forEach((el,k)=>{
    el.setAttribute('aria-pressed',String(k===current));el.dataset.local=!!all[k].local&&!all[k].local.builtin;
  });
  $('now').textContent=local?.name||(r.name+' · 三视图');
  $('now').title=$('now').textContent;
  $('drag-mode').hidden=!local?.mesh;
  $('views').hidden=r.views.length<2;
  $('turn-row').hidden=!local?.mesh;
  $('light-row').hidden=!local?.mesh;
  $('motion').hidden=!local?.mesh?.clips.length;
  if(!$('motion').hidden){
    $('clip').replaceChildren(new Option('绑定姿势','-1'),...local.mesh.clips.map((c,k)=>new Option(c.name,k)));
    if(local.builtin)$('clip').add(new Option('节拍奔跑 · 循环','-2'));
    $('clip').value=String(p.clip);
  }
  reflect();hotspots();area($('scene'),r.view);
  shown=null;
  $('scene').replaceChildren();
  $('base').src=r.bg;$('fore').src=r.ui;$('save').disabled=true;
  const img=local?.mesh?null:decoded(r.views[p.view]);
  try{
    const [image]=await Promise.all([img,$('base').decode(),$('fore').decode()]);
    if(op!==token)return;
    shown={role:r,image};
    draw();
    $('save').disabled=false;
    say(local?'已载入 '+r.name+'。可左右滑动转身，切换为移动后拖动角色调整位置。':r.noGL?'当前显示角色三视图，请用视角按钮切换方向。':tips);
  }catch(e){
    if(op===token)say('预览载入失败，请重新打开页面。','error');
  }
}
function reset(){
  pause();
  const p=role().params;
  Object.assign(p,defaults(),{clip:p.clip});
  if(role().local?.mesh)role().local.mesh.draw(p,0);
  select(current);
}
function save(){
  if(!shown||shown.role!==role())return;
  pause();draw();
  const r=role(),out=document.createElement('canvas');
  out.width=W*F;out.height=H*F;
  const c=out.getContext('2d');
  c.scale(F,F);
  c.drawImage($('base'),0,0,W,H);
  c.save();c.translate(r.view[0],r.view[1]);c.beginPath();c.rect(0,0,r.view[2],r.view[3]);c.clip();
  if(!r.local?.mesh){
    c.filter='drop-shadow(0 15px 9px #36488029)';
    if(r.params.flip){c.translate(shown.rect[0]*2+shown.rect[2],0);c.scale(-1,1);}
    if(!r.local&&r.id!=='hop')c.imageSmoothingEnabled=false;
  }
  c.drawImage($('scene').firstElementChild,...shown.rect);
  c.restore();
  c.drawImage($('fore'),0,0,W,H);
  out.toBlob(blob=>{
    if(!blob){say('当前浏览器未能保存图片。','error');return;}
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=r.name+'-选角预览.png';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    say('已生成 '+r.name+' 的 1170 × 2532 选角效果图。','ok');
  },'image/png');
}
all.forEach((r,i)=>{
  const b=document.createElement('button');
  b.textContent=r.name;
  b.style.setProperty('--color',r.tint);b.onclick=()=>select(i);
  $('roles').appendChild(b);
});
for(const key of ['x','y','angle','light','scale']){
  $(key).oninput=e=>{role().params[key]=Number(e.target.value);reflect();draw()};
}
[...$('views').querySelectorAll('button')].forEach((el,i)=>{
  el.onclick=()=>{
    const r=role();
    r.params.view=i;
    if(r.local?.mesh){r.params.angle=presets[i];reflect();draw();}
    else select(current);
  };
});
const dragModes=[...$('drag-mode').querySelectorAll('button')];
dragModes.forEach((el,i)=>el.onclick=()=>{
  rotateDrag=!i;
  dragModes.forEach(b=>b.setAttribute('aria-pressed',String(b===el)));
});
$('save').onclick=save;$('reset').onclick=reset;
$('clip').onchange=e=>{
  pause();role().params.clip=Number(e.target.value);role().params.time=0;reflect();draw();
};
$('time').oninput=e=>{
  pause();role().params.time=Number(e.target.value)*duration()/1000;reflect();draw();
};
$('play').onclick=()=>{
  if(playing){pause();return;}
  if(!duration())return;
  playing=true;stamp=performance.now();reflect();frame=requestAnimationFrame(animate);
};
$('scene').onpointerdown=e=>{
  if(e.button!==0||!shown||drag)return;
  const p=role().params;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,u:p.x,v:p.y,angle:p.angle};
  $('scene').setPointerCapture(e.pointerId);$('scene').classList.add('dragging');e.preventDefault();
};
$('scene').onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const zoom=W/$('panel').getBoundingClientRect().width,p=role().params;
  if(rotateDrag&&role().local?.mesh){
    p.angle=((Math.round(drag.angle+(e.clientX-drag.x)*zoom*1.22)+180)%360+360)%360-180;
    reflect();draw();return;
  }
  p.x=bounds(Math.round(drag.u+(e.clientX-drag.x)*zoom),-90,90);
  p.y=bounds(Math.round(drag.v+(e.clientY-drag.y)*zoom),-75,65);
  reflect();draw();
};
$('scene').onlostpointercapture=$('scene').onpointerup=$('scene').onpointercancel=()=>{
  drag=null;$('scene').classList.remove('dragging');
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('keydown',e=>{
  if(e.target.matches('input,select')||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowLeft')select(current-1);
  if(e.key==='ArrowRight')select(current+1);
});
async function bootstrap(){
  await select(0);
  document.body.dataset.ready='true';
}
bootstrap();
