'use strict';
// 原生全屏、主屏幕 Web App 和浏览器内铺满分开处理。状态以系统事件为准。
const ScreenMode=(()=>{
  const app=matchMedia('(display-mode: standalone)');
  const deviceFull=matchMedia('(display-mode: fullscreen)');
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||
    (/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1);
  const standalone=()=>navigator.standalone===true||app.matches;
  const native=()=>document.fullscreenElement||document.webkitFullscreenElement||document.webkitCurrentFullScreenElement;
  let inline=false,inset=false,waiting=false,timeout=0,frame=0,resizeTimer=0,previous='';
  const installed=()=>standalone()||(!native()&&deviceFull.matches);
  const active=()=>!!native()||inline||(installed()&&!inset);
  const label=()=>native()?'退出全屏':installed()&&!inset?'已全屏，点按恢复原比例':inline?'恢复原比例':'全屏显示';
  const caption=()=>native()?'退出':installed()&&!inset?'已全屏':inline?'收起':'全屏';
  const content=()=>icon(active()?'contract':'expand',18)+'<b>'+caption()+'</b>';
  function button(){
    return '<button type="button" class="round full-btn" data-do="fullscreen" title="'+label()+'" aria-label="'+label()+'" aria-pressed="'+active()+'">'+content()+'</button>';
  }
  function resize(){
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=0;fit()});
  }
  function update(){
    document.body.classList.toggle('immersive',active()||(ios&&!inset));
    for(const el of document.querySelectorAll('.full-btn')){
      el.innerHTML=content();
      el.title=label();el.setAttribute('aria-label',label());el.setAttribute('aria-pressed',String(active()));
    }
    fit();resize();clearTimeout(resizeTimer);
    resizeTimer=setTimeout(resize,260);
  }
  function systemChange(){
    waiting=false;clearTimeout(timeout);inline=false;inset=false;
    update();
  }
  function fallback(){
    if(!waiting)return;
    waiting=false;clearTimeout(timeout);
    if(native()){systemChange();return}
    inline=true;inset=false;update();
    if(ios&&!standalone()&&modal!=='fullscreen'){
      previous=modal;
      popup('fullscreen');
    }
    else tell('已铺满可用区域，浏览器工具栏由系统控制');
  }
  function toggle(){
    if(waiting)return;
    const root=document.documentElement;
    if(native()){
      const leave=document.exitFullscreen||document.webkitExitFullscreen||document.webkitCancelFullScreen;
      try{
        const result=leave?.call(document);
        result?.catch?.(()=>tell('请用系统手势退出全屏'));
      }catch{tell('请用系统手势退出全屏')}
      return;
    }
    if(installed()){
      inset=!inset;update();tell(inset?'已恢复原比例':'已铺满屏幕');return;
    }
    if(inline){inline=false;inset=true;update();return}
    waiting=true;
    // 直接在本次点按里调用，不在异步加载或下一帧里申请权限。
    const standard=root.requestFullscreen&&document.fullscreenEnabled!==false;
    const legacy=(root.webkitRequestFullscreen||root.webkitRequestFullScreen);
    try{
      let result;
      if(standard)result=root.requestFullscreen({navigationUI:'hide'});
      else if(legacy&&document.webkitFullscreenEnabled!==false)result=legacy.call(root);
      else{fallback();return}
      if(waiting)timeout=setTimeout(fallback,1500);
      result?.then?.(systemChange,fallback);
    }catch{fallback()}
  }
  function guide(){
    const local=location.protocol==='file:';
    return `<div class="ios-guide">
      <div class="ios-intro"><b>已铺满浏览器可用区域</b><p>要隐藏 Safari 地址栏，请从主屏幕启动游戏。</p></div>
      <ol>
        <li><i>1</i><span>${local?'用 Safari 打开扫码后的游戏链接':'用 Safari 打开游戏，点工具栏的'}${local?'':'<strong>'+icon('share',19)+'分享</strong>'}</span></li>
        <li><i>2</i><span>${local?'点「分享」，选择':'向下滑动，选择'}<strong>${icon('plus',17)}添加到主屏幕</strong></span></li>
        <li><i>3</i><span>点「添加」，从主屏幕打开「心跳节拍」</span></li>
      </ol>
      <p class="ios-note">用电脑扫码试玩时，请保持电脑端的试玩窗口开启。</p>
      ${primary('dismiss','继续试玩','play')}
    </div>`;
  }
  function start(){
    if(ios||(/AppleWebKit/.test(navigator.userAgent)&&!/Chrom(e|ium)|Edg\//.test(navigator.userAgent))){
      document.documentElement.classList.add('strong-type');
    }
    for(const event of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(event,systemChange);
    for(const event of ['fullscreenerror','webkitfullscreenerror'])document.addEventListener(event,fallback);
    for(const query of [app,deviceFull]){
      if(query.addEventListener)query.addEventListener('change',systemChange);
      else query.addListener(systemChange);
    }
    window.addEventListener('orientationchange',update);
    window.addEventListener('pageshow',update);
    window.addEventListener('resize',resize);
    window.visualViewport?.addEventListener('resize',resize);
    window.visualViewport?.addEventListener('scroll',resize);
    update();
  }
  function back(){
    const prev=previous;previous='';
    if(prev==='pause'||prev==='prefs')popup(prev);
  }
  return {button,start,toggle,active,guide,back,get inline(){return inline}};
})();
