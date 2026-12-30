'use strict';
// 首页、选角、转场和跳台共用 WebGL 画布。缓存邦尼子与最近使用的两个成员。
const BonnieActor=(()=>{
  const proof=new URLSearchParams(location.search).has('proof');
  const quiet=matchMedia('(prefers-reduced-motion: reduce)');
  const angleAt=[0,-69,-180];
  const square={clip:0,scale:107,square:true,x:0,y:0,light:100,angle:0};
  const meshes=new Map(),pending=new Map();
  window.CREW_GLB=Object.create(null);
  let element=null,host=null,poster=null,mode='',timer=0,seq=0,chosen=null;
  let format=null,clock=0,last=-Infinity,angle=0,from=0,to=0,opened=0,hello=-Infinity,lost=false;
  async function open(role){
    if(!globalThis.BunnyMesh)return null;
    if(role.id==='hop')return BunnyMesh.loadModel(BunnyMesh.unpack(window.BONNIE_GLB));
    const packed=document.getElementById('model-'+role.id);
    if(packed)return BunnyMesh.loadModel(BunnyMesh.unpack(packed.textContent));
    // file:// 下不依赖 fetch 读取磁盘文件。
    const tag=document.createElement('script');
    tag.src=role.model.replace(/\.glb$/,'.js');
    try{
      await new Promise((resolve,reject)=>{
        tag.onload=resolve;tag.onerror=()=>reject(new Error('模型脚本读取失败'));document.head.append(tag);
      });
      return BunnyMesh.loadModel(BunnyMesh.unpack(CREW_GLB[role.id]));
    }finally{tag.remove();delete CREW_GLB[role.id]}
  }
  const meshFor=r=>meshes.get(r.id);
  function load(r){
    const id=r.id;
    if(meshFor(r)){
      const mesh=meshes.get(id);meshes.delete(id);meshes.set(id,mesh);
      return Promise.resolve(meshFor(r));
    }
    if(pending.has(id))return pending.get(id);
    const job=open(r).then(mesh=>{
      if(!mesh)return null;
      meshes.set(id,mesh);
      const members=[...meshes.keys()].filter(k=>k!=='hop');
      if(members.length>2){
        const key=members.find(k=>k!==chosen?.id&&k!==id);
        if(key){meshes.get(key).dispose();meshes.delete(key)}
      }
      return mesh;
    }).catch(e=>{console.warn(r.name+' 使用同模型的透明渲染图。',e.message);return null})
      .finally(()=>pending.delete(id));
    pending.set(id,job);
    return job;
  }
  const ready=load(Library.roles[0]).then(Boolean);
  function stop(){
    seq++;cancelAnimationFrame(timer);timer=0;
    if(poster)poster.style.visibility='';
    element?.remove();
    format=null;host=null;poster=null;mode='';chosen=null;last=-Infinity;hello=-Infinity;
  }
  function place(options,t,r){
    const el=meshFor(r).draw(options,t);
    if(element!==el){
      element=el;
      el.setAttribute('aria-hidden','true');
      el.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;stop()});
      el.addEventListener('webglcontextrestored',()=>{lost=false});
    }
    return el;
  }
  function frame(now,force=false,output=0){
    if(!host?.isConnected||!chosen||!meshFor(chosen)||lost)return;
    const animated=!proof&&(!quiet.matches||mode==='run'||mode==='studio');
    const spinning=Math.min(1,Math.max(0,(now-opened)/410));
    angle=from+(to-from)*(animated?spinning*spinning*(3-2*spinning):1);
    const t=animated?Math.max(0,(now-clock)/1000):0;
    const wave=(now-hello)/1000;
    let time=0,step;
    if(mode==='home')time=(5.84+t)%8;
    if(mode==='role')time=wave>=0&&wave<4?4+wave:t%4;
    if(mode==='run')step=.54+t*3.15;
    if(mode==='loading')time=5.45+Math.min(1.85,t);
    if(mode==='finish')time=(6.85+t*.85)%8;
    if(mode==='win')time=(4.32+t*1.05)%8;
    if(format&&['studio','home','role'].includes(mode)){
      const elapsed=format.time+(format.paused?0:t);
      if(format.motion==='run'){step=.5+elapsed*3;time=0}
      else if(format.motion==='idle')time=elapsed%4;
      else time=elapsed%8;
      if(wave>=0&&wave<4){time=4+wave;step=undefined}
      if(mode==='studio'&&!format.paused)Showroom.sync(elapsed);
    }
    const frozen=format?.paused&&spinning>=1&&!(wave>=0&&wave<4.05);
    if(force||(!document.hidden&&(last===-Infinity||(!frozen&&now-last>(spinning<1?15:32))))){
      try{
        const size=output||(proof?1170:Math.min(860,Math.ceil((mode==='win'||mode==='finish'?215:410)*Math.max(1.3,devicePixelRatio))));
        const canvas=place({...square,angle,width:size,light:format?.light??100,step,inPlace:['home','studio','role','win','finish'].includes(mode)&&!!(mode!=='role'||format)},time,chosen);
        if(canvas.parentNode!==host){
          canvas.removeAttribute('style');
          canvas.className=poster.className+' bonnie-live';
          host.insertBefore(canvas,poster.nextSibling);
          poster.style.visibility='hidden';
        }
        last=now;
      }catch(e){console.warn(e);stop();return;}
    }
    if(animated&&!force)timer=requestAnimationFrame(ts=>frame(ts));
  }
  function snapshot(){
    if(mode!=='studio'||!host?.isConnected)return null;
    frame(performance.now(),true,1170);return element;
  }
  function restoreSize(){if(mode==='studio')frame(performance.now(),true)}
  function mount(img,where,view,r,settings=null){
    if(!img)return;
    img.dataset.view=String(view);
    const generation=seq;
    format=settings;
    from=to=angle=settings?.angle??(where==='home'?8:where==='loading'?35:where==='finish'?-15:angleAt[view]||0);
    chosen=r;
    load(r).then(mesh=>{
      if(generation!==seq||!img.isConnected)return;
      if(!mesh||lost){
        if(settings)Showroom.poster(img,r,settings.angle,settings.light);
        return;
      }
      host=img.parentElement;poster=img;mode=where;
      clock=performance.now();opened=clock-500;
      if(!settings&&['role','run'].includes(where)&&img.dataset.free!=='1')from=to=angle=angleAt[Number(img.dataset.view)]||0;
      frame(clock);
    });
  }
  function aim(degrees){
    if(!Number.isFinite(degrees))return;
    from=to=angle=degrees;
    if(format)format.angle=degrees;
    opened=performance.now();
    if(proof||quiet.matches)frame(performance.now(),true);
  }
  function pose(values,restart=false){
    format=values;
    if(restart)clock=performance.now();
    aim(values.angle);
    if(values.paused&&!proof&&!quiet.matches)frame(performance.now(),true);
  }
  function turn(view){
    if(!['role','run'].includes(mode))return;
    from=angle;to=from+(((angleAt[view]-from+540)%360+360)%360-180);opened=performance.now();
    frame(opened,true);
  }
  function greet(){
    if(!['home','role'].includes(mode)||quiet.matches||proof)return;
    if(mode==='role'||format)hello=performance.now();
    else clock=performance.now()-6160;
  }
  function prepare(r){chosen=r;return load(r)}
  function runner(road,x,y,side,u,delta,air,seconds,index,r){
    if(!meshFor(r)||lost||!road.isConnected)return false;
    const flight=air?Math.sin(u*Math.PI):0;
    const size=proof?450:Math.min(390,Math.ceil(side*Math.max(1.8,devicePixelRatio)));
    const opts={...square,width:size,angle:180-56*delta*flight,inPlace:true,step:air?index+u:undefined};
    let el=element;
    try{
      const now=performance.now();
      if(proof||mode!=='road'||!el||now-last>20){
        el=place(opts,0,r);last=now;
      }
    }catch(e){console.warn(e);stop();return false;}
    if(mode!=='road'||el.parentNode!==road.parentNode){
      el.removeAttribute('style');el.className='runner-live bonnie-live';
      road.after(el);mode='road';
    }
    el.style.width=el.style.height=side+'px';
    el.style.transform=`translate3d(${x-side/2}px,${y-side*363/390}px,0) rotate(${delta*.18*flight}rad)`;
    return true;
  }
  return {ready,load,mount,stop,turn,greet,prepare,runner,aim,pose,snapshot,restoreSize,get angle(){return angle},get mode(){return mode},get loaded(){return meshes.has('hop')&&!lost}};
})();
