'use strict';
const $ = id => document.getElementById(id);
const $screen=$('screen'), $player=$('player'), $layer=$('layer');
const {roles,songs,levels}=Library;
const IS_DECK=new URLSearchParams(location.search).has('proof');
const KEY='bunny-hop-ui-v1';
const normal={volume:76,muted:false,guide:true,sensitivity:100,guideSize:100,spark:true,clickSfx:true,sfx:true,hitBuzz:true,buzz:'peak',interval:2,song:0,level:0,role:'hop',best:{}};
const tuning={sensitivity:['滑动灵敏度',50,200],guideSize:['落点条大小',75,125]};
let local={};
try{local=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
const prefs={...normal,...(IS_DECK?{}:local)};
for(const [key,[,min,max]] of Object.entries(tuning)){
  const v=prefs[key];
  prefs[key]=Number.isFinite(v)?Math.min(max,Math.max(min,Math.round(v/5)*5)):normal[key];
}
if(!songs[prefs.song])prefs.song=0;
if(!levels[prefs.level])prefs.level=0;
if(!roles.some(r=>r.ready&&r.id===prefs.role))prefs.role=roles[0].id;
prefs.venues={...prefs.venues};
function setVenue(song,env){
  const theme=Library.themes.find(v=>v.env===env);
  if(theme)Object.assign(song,theme);
}
for(const s of songs)setVenue(s,prefs.venues[s.id]);
let current='home',modal='',from='songs',audition=false,position=0,view=0,lastRun=null,active=null;
let sceneTimeout=0,toastTimeout=0,tutStep=0,designH=780,zoom=1,voiceId=0;
const track=()=>songs[prefs.song];
const runner=()=>roles.find(r=>r.ready&&r.id===prefs.role)||roles[0];
const persist=()=>{if(!IS_DECK)try{
  localStorage.setItem(KEY,JSON.stringify({...prefs,role:runner().id}));
}catch{}};
const duration=seconds=>Math.floor(seconds/60)+':'+fmt(Math.floor(seconds%60));
let runningPose=false;
const fmt=n=>String(n).padStart(2,'0');
const points=n=>Number(n).toLocaleString('en-US');
const getBest=(song=track(),level=prefs.level)=>prefs.best[song.id+'-'+level];
const wrap=(i,n)=>(i+n)%n;
const playerAudio=new Audio();
playerAudio.preload='auto';
const glyphs={
  expand:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5" stroke-width="2.8"/>',
  contract:'<path d="M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5" stroke-width="2.8"/>',
  share:'<path d="M8 9H4v12h16V9h-4M12 14V2M8 6l4-4 4 4"/>',
  plus:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8m-4-4h8"/>',
  cube:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/>',
  bun:'<path d="M6.5 10C2.7 3 .9.2 5.5 2 8.1 3 10 7.8 10 9h4c0-1.2 1.9-6 4.5-7 4.6-1.8 2.8 1-1 8 7.2 3.9 3.7 12-5.5 12S-.7 13.9 6.5 10Z" stroke-width="1.8"/><path d="M8.5 14.7v1.5m7-1.5v1.5"/>',
  back:'<path d="M19 12H5m7-7-7 7 7 7"/>',
  play:'<path fill="currentColor" d="M7 4.6 20 12 7 19.4Z"/>',
  pause:'<path stroke-width="4.7" d="M8 5v14m8-14v14"/>',
  left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',
  forward:'<path d="m4 6 6 6-6 6m9-12 6 6-6 6"/>',
  next:'<path d="M5 5 15 12 5 19ZM19 5v14" fill="currentColor"/>',
  home:'<path d="M3 11 12 3l9 8v9h-6v-6H9v6H3z"/>',
  sound:'<path d="m11 4-6 5H2v6h3l6 5z" fill="currentColor"/><path d="M15 9q3 3 0 6m3-10q7 7 0 14"/>',
  mute:'<path d="m11 4-6 5H2v6h3l6 5z" fill="currentColor"/><path d="m16 10 5 5m0-5-5 5"/>',
  gear:'<path d="m10 2-.8 2.4-2 .9-2.3-1.1-2.2 3.6 1.8 1.7v4.6l-1.8 1.7 2.2 3.7 2.4-1 1.9.9.8 2.6h4l.8-2.6 1.9-.9 2.4 1 2.2-3.7-1.8-1.7V9.5l1.8-1.7-2.2-3.6-2.3 1.1-2-.9L14 2Z"/><circle cx="12" cy="12" r="3.35"/>',
  help:'<path d="M7 8a5 5 0 1 1 8.1 3.9q-3.1 1.9-3.1 3.6M12 20v.1" stroke-width="3.2"/>',
  check:'<path d="m4.3 12.3 5.2 5.2L20 6.9" stroke-width="3.4"/>',
  close:'<path d="m6 6 12 12M6 18 18 6" stroke-width="3"/>',
  replay:'<path d="M3 4v6h6M3 10a9 9 0 1 1 1.7 8"/>',
  spin:'<path d="M20 6v5h-5M4 18v-5h5M4 8a9 9 0 0 1 16 3M20 16a9 9 0 0 1-16-3"/>',
  notes:'<path d="M9 17V6l11-3v11M9 9l11-3"/><ellipse cx="6" cy="17.8" rx="3" ry="2.4" fill="currentColor"/><ellipse cx="17" cy="14.8" rx="3" ry="2.4" fill="currentColor"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="3" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v2" stroke="white"/>',
  trophy:'<path d="M6 4h12v5q0 7-6 7T6 9ZM6 6H2q0 7 5 7M18 6h4q0 7-5 7M12 16v4m-4 0h8"/>',
  star:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="currentColor"/>',
  hand:'<path fill="white" d="M7.8 12V4a2 2 0 0 1 4 0v6-2a2 2 0 0 1 3.8 0v2a1.9 1.9 0 0 1 3.3 0v2a1.7 1.7 0 0 1 3 1v3q-.2 3-3.4 5.8H10c-3.4-2-4.6-5.5-7.2-8.2-2.4-3 1.4-4.6 5-.2Z"/>',
  disc:'<circle cx="12" cy="12" r="9.3"/><circle cx="12" cy="12" r="2.3"/><path d="M6 12a6 6 0 0 1 6-6m0 12a6 6 0 0 0 6-6"/>',
};
const icon=(name,sz=22)=>`<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.35" aria-hidden="true">${glyphs[name]}</svg>`;
const charm=(n,size,cl='')=>`<i class="charm ${cl}" aria-hidden="true" style="width:${size}px;height:${size}px;background-position:${n%3*50}% ${Math.floor(n/3)*50}%"></i>`;
const round=(doit,name,label,cl='')=>`<button type="button" class="round ${cl}" data-do="${doit}" aria-label="${label}" title="${label}">${icon(name)}</button>`;
const primary=(action,label,ic='play',cl='')=>`<button type="button" data-do="${action}" class="go ${cl}"><i class="shine"></i><span>${icon(ic,24)}${label}</span>${icon('forward',23)}<i class="tiny-twinkle">✦</i></button>`;
const sub=(doit,title,ic,cl='')=>`<button type="button" class="soft ${cl}" data-do="${doit}">${icon(ic,19)}${title}</button>`;
const titleBar=(name,en,prev='home',side='sound')=>`<div class="bar">${round(prev,'back','返回')}<div class="page-name"><small>${en}</small><h1>${name}</h1></div>${side==='sound'?soundBtn():round(side,'help','玩法说明')}</div>`;
const soundBtn=()=>round('sound',prefs.muted||!prefs.volume?'mute':'sound',prefs.muted||!prefs.volume?'打开声音':'关闭声音','audio-btn');
const decos=()=>`<div class="decos" aria-hidden="true"><i>✦</i><i>✧</i><i>✦</i><i>✦</i><i>✧</i><i>✦</i><i>✦</i><i>✧</i></div>`;
function fit() {
  // 逻辑跑道始终保持等比。沉浸模式只把背景扩到安全区外，手指落点和按钮仍在安全区内。
  const css=getComputedStyle(document.body),vp=window.visualViewport;
  const px=k=>parseFloat(css.getPropertyValue('padding-'+k))||0;
  const top=px('top'),bottom=px('bottom'),left=px('left'),right=px('right');
  const width=vp?.width||document.documentElement.clientWidth;
  const height=vp?.height||document.documentElement.clientHeight;
  const W=Math.max(1,width-left-right),H=Math.max(1,height-top-bottom);
  const oldH=designH,oldZoom=zoom;
  $player.style.top=((vp?.offsetTop||0)+top+H/2)+'px';
  $player.style.left=((vp?.offsetLeft||0)+left+W/2)+'px';
  zoom=Math.min(W/390,H/693);
  designH=Math.round(Math.max(693,Math.min(880,H/zoom)));
  $player.classList.toggle('short-screen',designH<752);
  const x=Math.max(0,(width/zoom-390)/2)+Math.abs(left-right)/(2*zoom);
  const y=Math.max(0,(H/zoom-designH)/2);
  $player.style.setProperty('--bleed-x',Math.ceil(x)+'px');
  $player.style.setProperty('--bleed-t',Math.ceil(y+top/zoom)+'px');
  $player.style.setProperty('--bleed-b',Math.ceil(y+bottom/zoom)+'px');
  $player.style.setProperty('--extra',(designH-693)+'px');
  $player.style.height=designH+'px';
  $player.style.transform='translate(-50%,-50%) scale('+zoom+')';
  document.body.classList.toggle('broad',W/H>.78);
  if(active&&(oldH!==designH||oldZoom!==zoom))active.resize(designH);
  Showroom.resize();
}
function tell(t) {
  clearTimeout(toastTimeout);$('status').textContent=t;
  $('status').classList.add('show');
  toastTimeout=setTimeout(()=>$('status').classList.remove('show'),1700);
}
function updateAudio(){
  playerAudio.muted=prefs.muted;playerAudio.volume=prefs.volume/100;
  if(prefs.muted||!prefs.volume){Pulse.quietTaps();Pulse.silence()}
  document.querySelectorAll('.audio-btn').forEach(b=>{
    const off=prefs.muted||!prefs.volume;
    b.innerHTML=icon(off?'mute':'sound');b.title=off?'打开声音':'关闭声音';b.setAttribute('aria-label',b.title);
  });
}
let packedUrl='',packedTrack='',previewTimer=0;
function audioSource(song){
  const tag=$('audio-'+song.id);
  if(!tag)return song.audio;
  if(packedTrack!==song.id){
    if(packedUrl)URL.revokeObjectURL(packedUrl);
    const bytes=BunnyMesh.unpack(tag.textContent);
    packedUrl=URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}));
    packedTrack=song.id;
  }
  return packedUrl;
}
function stopMedia() {
  clearInterval(previewTimer);previewTimer=0;
  voiceId++;playerAudio.onended=null;playerAudio.onerror=null;playerAudio.pause();audition=false;
}
function playClip(onend,fail,offset=0) {
  const id=++voiceId;
  playerAudio.src=audioSource(track());updateAudio();
  if(offset)playerAudio.currentTime=offset;
  playerAudio.onended=()=>{if(voiceId===id)onend?.()};
  const broken=error=>{
    if(voiceId!==id)return;
    // 自动播放受限时先等一次点按，保留本曲的结束事件和播放位置。
    if(error?.name!=='NotAllowedError')voiceId++;
    fail?.(error);
  };
  playerAudio.onerror=broken;
  playerAudio.play().catch(broken);
}
function syncTheme(ev){
  $player.dataset.env=ev.env;$player.dataset.dark=String(ev.dark);
  $player.style.setProperty('--accent',ev.accent);
  $player.style.setProperty('--theme',ev.theme);
  $player.style.setProperty('--lit',ev.light);
  $player.style.setProperty('--scene','url("'+stageArt(ev.env)+'")');
}
function show(name){
  Pulse.stop();BonnieActor.stop();
  $player.classList.toggle('no-spark',!prefs.spark);
  if(name!=='roles')runningPose=false;
  const samePage=name===current&&$screen.hasChildNodes();
  clearTimeout(sceneTimeout);clearTimeout(toastTimeout);$('status').classList.remove('show');
  active?.destroy();active=null;stopMedia();
  modal='';$layer.innerHTML='';$screen.inert=false;current=name;
  syncTheme(track());$player.dataset.page=name;
  if(name==='stage') {mountStage();return;}
  const views={home,studio:Showroom.render,songs:musicMenu,roles:cast,loading:prelude,finish:finishView,records:records};
  $screen.innerHTML=views[name]();$screen.className=samePage?'replace':'enter';
  if(name==='loading'&&!IS_DECK)sceneTimeout=setTimeout(()=>show('stage'),1850);
  if(name==='roles'){
    keepInRack();
    const r=roles[position],style=!runningPose&&!view?Showroom.saved(r):null;
    if(view<3){
      BonnieActor.mount(document.querySelector('img.avatar'),runningPose?'run':'role',view,r,style);
      if(style)document.querySelector('.pose-name').textContent=style.angle+'°';
    }
  }
  if(name==='home'&&runner().model){
    const style=Showroom.saved(runner());
    Showroom.layout(style);
    BonnieActor.mount(document.querySelector('img.headliner'),'home',0,runner(),style);
  }
  if(name==='studio')Showroom.bind();
  if(['home','roles','studio'].includes(name))Showroom.gestures();
  if(name==='loading'&&runner().model)BonnieActor.mount(document.querySelector('img.traveler'),'loading',0,runner());
  if(name==='finish')Pulse.count(lastRun.score);
  if(name==='finish'&&runner().model)BonnieActor.mount(document.querySelector('img.try-hop'),lastRun.passed?'win':'finish',0,runner());
}
function home() {
  return `<section class="page home">
    <div class="cover">
      <img class="hero" src="${stageArt('hero')}" alt="">
      <div class="disc-shadow"></div>
      <img class="headliner" src="${runner().welcome||runner().views[0]}" alt="${runner().name}在彩虹唱片上挥手">
      <button class="greet" data-spin="home" data-do="greet" aria-label="左右滑动让${runner().name}转身，轻点打招呼"></button>
    </div>
    ${decos()}
    <div class="home-nav">${round('prefs','gear','设置')}${ScreenMode.button()}${soundBtn()}</div>
    <div class="home-brand"><img src="${stageArt('logo')}" alt="NewJeans"><h1><i>✦</i> 心跳节拍 <i>✦</i></h1></div>
    <div class="home-fit"><span>${icon('spin',15)}滑动转身</span><button data-do="studio">${icon('cube',17)}角色试摆</button></div>
    <nav class="home-actions">
      ${primary('songs','开始游戏')}
      <div class="quick">
        <button data-do="collection">${charm(3,30)}角色图鉴</button>
        <button data-do="records">${charm(4,30)}成绩册</button>
        <button data-do="help">${charm(8,31)}怎么玩</button>
      </div>
    </nav>
  </section>`;
}
function album(song,cl=''){
  return `<div class="album ${cl}" style="background-image:url('${song.cover}');background-size:cover" role="img" aria-label="${song.title} 专辑封面"></div>`;
}
function trackList(){
  const albums=[...new Map(songs.map(s=>[s.albumNo,s.albumName]))].sort((a,b)=>a[0]-b[0]);
  return `<div class="catalog">
    <div class="find-song"><input id="find" type="search" placeholder="搜索歌名" aria-label="搜索歌名" autocomplete="off">
      <select id="filter" aria-label="按专辑筛选"><option value="">全部专辑</option>${albums.map(([i,name])=>`<option value="${i}">${name}</option>`).join('')}</select></div>
    <div class="catalog-list">${songs.map((s,i)=>`<button class="catalog-item" data-do="pick:${i}" aria-pressed="${i===prefs.song}">
      ${album(s)}<span><b>${s.title}</b><small>${s.albumName} · ${duration(s.length)} · ${s.bpm} BPM</small></span>
      ${i===prefs.song?icon('check',17):icon('right',14)}</button>`).join('')}
      <p id="empty" hidden>没有匹配的曲目</p></div></div>`;
}
function bindList(){
  const list=document.querySelector('.catalog-list');
  const items=[...list.querySelectorAll('button')];
  list.scrollTop=items[prefs.song].offsetTop-list.clientHeight*.36;
  $('filter').onchange=$('find').oninput=()=>{
    const q=$('find').value.trim().toLowerCase(),a=$('filter').value;
    items.forEach((el,i)=>{
      const s=songs[i];
      el.hidden=!!(a&&Number(a)!==s.albumNo)||!s.title.toLowerCase().includes(q);
    });
    $('empty').hidden=items.some(el=>!el.hidden);
    list.scrollTop=0;
  };
}
function venues(){
  const song=track();
  return `<div class="scene-heading">${album(song)}<span>${song.title}</span></div>
    <div class="scene-grid">${Library.themes.map(v=>`<button class="venue ${v.dark?'night':'day'}" data-do="venue:${v.env}" aria-pressed="${v.env===song.env}">
      <img src="${stageArt(v.env)}" alt=""><span><b>${v.stage}</b></span>
      ${v.env===song.defaultEnv?'<em>推荐</em>':''}
      ${v.env===song.env?`<i>${icon('check',15)}</i>`:''}
    </button>`).join('')}</div>
    <p>选好后会为这首歌记住舞台</p>`;
}
function musicMenu(){
  const n=prefs.song,s=track(),record=getBest();
  return `<section class="page sugar song-menu">
    ${decos()}${titleBar('选择曲目','TRACK SELECT')}
    <div class="jukebox" data-swipe="song">
      <div class="song-graphic">
        <canvas id="preview-wave" width="780" height="200" aria-hidden="true"></canvas>
        <div class="orbit"></div><div class="turntable">
          <div class="cd"><img alt="" src="${stageArt('disc')}">${album(s,'disc-label')}</div>
          <div class="case">${album(s)}<span class="case-binding"></span><div class="case-glow"></div></div>
          ${charm(1,47,'star-tag')}${charm(0,38,'heart-tag')}
        </div>
        ${round('prev-song','left','上一首','prev')}${round('next-song','right','下一首','next')}
      </div>
      <div class="song-text"><h2 class="${s.title.length>24?'long':s.title.length>12?'medium':''}">${s.title}</h2>
        <button class="listen" data-do="listen" aria-label="试听十五秒"><span>${icon('play',13)}</span><b>试听 15 秒</b></button>
      </div>
      <div class="best-line"><span>${duration(s.length)} · ${s.bpm} BPM</span> ${icon('trophy',16)} ${levels[prefs.level]}最佳 <strong>${record?points(record.score):'—'}</strong></div>
    </div>
    <div class="song-tray">
      <div class="section-label"><button class="open-list scenes" data-do="scenes">${icon('disc',16)}换舞台 ${icon('right',13)}</button><button class="open-list" data-do="catalog">全部曲目 ${icon('right',13)}</button><b>${fmt(n+1)} / ${fmt(songs.length)}</b></div>
      <div class="stage-options">${[n-n%2,n-n%2+1].map(i=>{const song=songs[i];return `<button type="button" class="venue ${song.dark?'night':'day'}" data-do="song:${i}" aria-pressed="${i===n}" aria-label="选择 ${song.title}">
        <img src="${stageArt(song.env)}" alt="">
        ${/\(Inst/.test(song.title)?'<em>伴奏</em>':/Remix/.test(song.title)?'<em>REMIX</em>':''}
        <span><b>${song.title.replace(/ \(Inst(rumental|\.)\)/,'').replace(/ \(.+ Remix\)/,'')}</b><small>${song.stage} · ${duration(song.length)}</small></span>
        ${i===n?`<i>${icon('check',15)}</i>`:''}</button>`}).join('')}</div>
      <div class="levels">${levels.map((lev,j)=>`<button aria-pressed="${j===prefs.level}" data-do="level:${j}"><span class="rank">${[1,2,3].map(k=>`<i class="${k<=j+1?'on':''}"></i>`).join('')}</span>${lev}</button>`).join('')}</div>
      ${primary('cast','选择角色','bun')}
    </div>
  </section>`;
}
function markPreview(){
  const el=document.querySelector('.listen');if(!el)return;
  el.innerHTML=`<span>${icon(audition?'pause':'play',13)}</span><b>${audition?'停止试听':'试听 15 秒'}</b>`;
  el.setAttribute('aria-label',audition?'停止试听':'试听十五秒');
  document.querySelector('.cd')?.classList.toggle('playing',audition);
  Pulse.preview();
}
function listen() {
  if(audition){stopMedia();markPreview();return;}
  prefs.muted=false;if(!prefs.volume)prefs.volume=76;updateAudio();persist();
  audition=true;markPreview();
  const end=()=>{stopMedia();markPreview()};
  const offset=track().preview;
  playClip(end,()=>{end();tell('试听加载失败，请稍后重试')},offset);
  previewTimer=setInterval(()=>{if(playerAudio.currentTime>=offset+15)end()},75);
}
function portrait(r,photo=false){
  if(r.icon&&!photo)return `<span class="portrait" style="background-color:${r.tint}"><img src="${r.icon}" alt=""></span>`;
  const [w,x,y,size]=r.crop;
  return `<span class="portrait"><img alt="" src="${r.poster}" style="width:${w/size*100}%;left:${(0.5-x/size)*100}%;top:${(0.5-y/size)*100}%"></span>`;
}
function cast(){
  const r=roles[position],ok=!!r.ready;
  const turn=ok&&r.views?.length>1;
  return `<section class="page sugar cast" style="--tint:${r.tint};--r-ink:${r.ink}">
    ${decos()}${titleBar(from==='home'?'角色图鉴':'选择角色','BUNNY CREW',from)}
    <div class="model-view" ${view<3?'data-spin="role"':'data-swipe="role"'}>
      <div class="model-heart"></div><div class="model-orbit"></div>
      <span class="model-no">NO. ${fmt(position+1)}</span>
      ${turn?round('turn','spin','切换'+r.name+'视角','turn'):r.pixel?round('turn','spin','切换立绘和像素造型','turn'):''}
      <button class="pose-toggle" data-do="run-pose" aria-pressed="${runningPose}">${icon(runningPose?'pause':'play',13)}${runningPose?'待机':'试跑'}</button>
      <div class="platform"></div>
      ${ok&&view<3?`<img class="avatar" src="${r.views[view]}" alt="${r.name} ${['正面','侧面','背面'][view]}">`:
        view===4&&r.pixel?`<img class="pixel-view" alt="${r.name} 像素造型" src="${r.pixel}">`:
        `<div class="photo-card">${portrait(r,true)}${charm(5,49,'pin')}</div>`}
      ${charm(1,36,'floating-star')}${ok||view?charm(0,32,'floating-heart'):''}
      ${round('prev-role','left','上一个角色','prev')}${round('next-role','right','下一个角色','next')}
    </div>
    <div class="profile">
      <h2><i>✦</i>${r.name}<i>✦</i></h2>
      <div class="role-annotation">${ok?`${icon('check',16)} ${runner().id===r.id?'已选择':'可出场'}　·　<span class="pose-name">${runningPose?'奔跑 · ':''}${['正面','侧面','背面','立绘','像素'][view]}</span>`:`${icon('lock',15)} ${view?'像素':'立绘'}预览　·　模型制作中`}</div>
    </div>
    <div class="role-tray">
      <div class="section-label"><span>${icon('star',16)} 我的伙伴</span><button data-do="studio" class="model-link">${icon('cube',16)}角色试摆</button><b>${fmt(position+1)} / ${fmt(roles.length)}</b></div>
      <div class="rack">${roles.map((item,i)=>`<button class="slot" style="--slot:${item.tint}" data-do="role:${i}" data-active="${item.id===runner().id}" aria-label="${item.name}${item.ready?'':'，建模中'}" aria-pressed="${i===position}">${portrait(item)}<em>${icon(!item.ready?'lock':item.id===runner().id?'check':'star',12)}</em></button>`).join('')}</div>
      ${ok?primary('confirm',from==='home'?'使用角色':'开始挑战',from==='home'?'check':'play'):primary('use-ready','返回'+runner().name,'back','pearl')}
    </div>
  </section>`;
}
function keepInRack(){
  const rack=document.querySelector('.rack'),sel=rack?.querySelector('[aria-pressed=true]');
  if(sel)rack.scrollLeft=Math.max(0,sel.offsetLeft-rack.clientWidth/2+sel.offsetWidth/2);
}
function jewels(count){
  const types=[1,5,0,1,2,0,5,1];
  return Array.from({length:count},(_,i)=>`<i style="--i:${i};--a:${i*360/count}deg;--d:${-i*.41}s">${charm(types[i%8],i%3===0?25:18)}</i>`).join('');
}
function prelude(){
  const song=track(),r=runner();
  return `<section class="page prelude">
    <div class="tunnel"></div><div class="warp" aria-hidden="true"><i></i><i></i><i></i><i></i></div>${decos()}
    <div class="flight-ring" aria-hidden="true">${jewels(12)}</div>
    <div class="pl-head"><b>TRACK　${fmt(prefs.song+1)}</b><h1 class="${song.title.length>24?'long':song.title.length>12?'medium':''}">${song.title}</h1><span>${song.stage}　·　${levels[prefs.level]}</span></div>
    <div class="portal"><div class="laser-disc"><img src="${stageArt('disc')}" alt=""></div><div class="planet"></div><div class="portal-orbit"></div>${charm(1,40,'portal-star')}${charm(0,35,'portal-heart')}
      <img src="${r.travel||r.views[1]||r.views[0]}" class="traveler" alt="${r.name}"></div>
    <div class="load-foot"><h2>${icon('notes',18)} 前往舞台 <span class="tiny-eq"><i></i><i></i><i></i><i></i><i></i></span></h2><div class="loader"><i></i></div>
      <button data-do="stage">跳过 ${icon('forward',17)}</button></div>
  </section>`;
}
// 对局页使用 Canvas 画跳台，分数、按键和提示独立排版。音乐播放进度是时间基准。
function mountStage(){
  const song=track(),role=runner(),run=HopStage.newRun(song,prefs.level);
  const bunny=new Image();bunny.src=role.runner;
  $screen.innerHTML=`<section class="page arena ${song.dark?'night':'day'}">
    <div id="stage-art" aria-hidden="true"></div>
    <div class="stage-shade" aria-hidden="true"></div>
    <canvas id="road" aria-label="按住左右拖动，让${role.name}落在跳台上"></canvas>
    <div class="game-hud">
      <div class="game-row">
        <div class="playing">${album(song)}<div><b>${song.title}</b><small>${levels[prefs.level]} · ${duration(song.length)}</small></div></div>
        <div class="score"><strong id="score">00000</strong><span>SCORE</span></div>
        <div class="game-tools">${soundBtn()}${round('pause','pause','暂停')}</div>
      </div>
      <div class="progress"><b id="fill"></b></div>
      <div class="timeline"><span id="stamp">0:00</span><div id="lives">${charm(0,23).repeat(3)}</div><span id="pct">0%</span></div>
    </div>
    <div class="combo"><strong id="combo">00</strong><span>COMBO</span></div>
    <div id="fever" hidden>${icon('star',14)} FEVER</div>
    <div id="judgement"></div>
    <div id="hurt-edge" aria-hidden="true"></div>
    <div id="damage" role="status"></div>
    <div class="arrival" aria-hidden="true"></div>
    <div id="countin"><strong id="counter">3</strong><p>按住左右滑动，接住发光跳台</p></div>
    <div id="hint">${prefs.guide?'蓝点对准金色区，空中也能移动':'按住屏幕，左右滑动'}</div>
  </section>`;
  BonnieActor.prepare(role);
  const drawCharacter=(...args)=>BonnieActor.runner(...args,role);
  const road=$('road'),painter=HopStage.makePainter(road,bunny,song.dark,drawCharacter,song.env);
  painter.resize(designH);
  const feedback=Pulse.session(song);
  let inCount=true,hold=false,stopped=false,silent=false,clockStart=0,start=performance.now();
  let frame=0,over=0,lastJudge=-1,dragging=null,dx=0,left=false,right=false;
  function paint(){
    const hit=run.last,grade=hit?.grade;
    const pulse=feedback(run,!inCount&&!hold);
    painter.paint(run,prefs.guide,prefs.spark,pulse,prefs.guideSize);
    $('fill').style.width=(run.time/song.length*100)+'%';
    $('pct').textContent=Math.floor(run.time/song.length*100)+'%';
    $('stamp').textContent=duration(run.time);
    $('countin').hidden=!inCount;
    if(lastJudge!==run.i) {
      lastJudge=run.i;
      $('score').textContent=String(run.score).padStart(5,'0');
      $('combo').textContent=fmt(run.combo);
      $('fever').hidden=run.combo<5;
      Array.from($('lives').children).forEach((el,i)=>el.classList.toggle('lost',i>=run.hearts));
      $('judgement').innerHTML=hit?`<b class="${grade.toLowerCase()}">${grade}</b>`:'';
      if(hit&&!IS_DECK&&!Pulse.reduced.matches&&grade!=='MISS'){
        $('combo').animate({transform:['scale(1.13)','scale(1)']},{duration:165});
      }
    }
    $('judgement').style.opacity=hit?String(Math.max(0,Math.min(1,(.48-(run.time-hit.n.at))/.12))):'0';
  }
  function finish(){
    if(stopped||over||IS_DECK)return;
    stopMedia();
    over=setTimeout(()=>{if(!stopped)settle(HopStage.result(run))},run.hearts?540:820);
  }
  function sync(){
    if(stopped||hold||inCount||run.done||IS_DECK)return;
    const t=silent?(performance.now()-clockStart)/1000:playerAudio.ended?song.length:playerAudio.currentTime;
    HopStage.tick(run,t,Number(right)-Number(left));
    if(run.done)finish();
  }
  function fallback(error){
    if(stopped||hold)return;
    if(error?.name==='NotAllowedError'){
      pause();tell('点击继续游戏，开启音乐');return;
    }
    silent=true;clockStart=performance.now()-1000*run.time;
    tell('音频未能加载，当前为静音演示');
  }
  function draw(now) {
    frame=0;
    if(stopped||hold)return;
    if(inCount){
      const wait=Math.max(0,now-start);
      $('counter').textContent=String(3-Math.min(2,Math.floor(wait/710)));
      if(wait>=2130&&!IS_DECK){
        inCount=false;
        playClip(()=>{if(!stopped&&!hold){HopStage.tick(run,song.length);paint();finish()}},fallback);
      }
    }
    sync();paint();
    if(!run.done&&!IS_DECK)frame=requestAnimationFrame(draw);
  }
  const cancelInput=()=>{left=right=false;dragging=null};
  function pause(){
    if(stopped||hold||run.done||IS_DECK)return;
    sync();if(run.done)return;
    hold=true;Pulse.stop();cancelInput();cancelAnimationFrame(frame);playerAudio.pause();popup('pause');
  }
  function resume(){
    if(!hold||stopped)return;
    hold=false;
    if(inCount)start=performance.now();
    else if(silent)clockStart=performance.now()-1000*run.time;
    else playerAudio.play().catch(fallback);
    draw(performance.now());
  }
  function key(code,down){
    if(hold||stopped||run.done)return;sync();
    if(code==='ArrowLeft')left=down;
    if(code==='ArrowRight')right=down;
  }
  const surface=road.parentElement;
  surface.onpointerdown=e=>{
    if(e.target.closest('button')||e.button!==0||dragging!==null||hold||run.done)return;
    dragging=e.pointerId;dx=e.clientX;
    surface.setPointerCapture(e.pointerId);e.preventDefault();
  };
  surface.onpointermove=e=>{
    if(dragging!==e.pointerId||hold||stopped||run.done)return;
    sync();if(run.done)return;
    run.x=HopStage.slide(run.x,e.clientX-dx,road.getBoundingClientRect().width,prefs.sensitivity);
    dx=e.clientX;paint();
  };
  surface.onpointerup=e=>{if(dragging===e.pointerId){surface.onpointermove(e);dragging=null}};
  surface.onpointercancel=surface.onlostpointercapture=e=>{if(dragging===e.pointerId)dragging=null};
  function preview(at,count=false,fail=false) {
    inCount=count;
    if(!count){
      while(run.i<run.notes.length&&run.notes[run.i].at<=at&&!run.done){
        const n=run.notes[run.i];
        run.x=fail&&[2,5,7].includes(run.i)?-.99:n.x+(run.i===(fail?3:2)?.19:0);
        HopStage.tick(run,n.at);
      }
      const next=run.notes[run.i];
      if(next&&run.last&&!run.done)run.x=run.last.n.x+(next.x-run.last.n.x)*(at-run.last.n.at)/(next.at-run.last.n.at);
      HopStage.tick(run,at);
    }
    paint();
  }
  active={pause,resume,key,run,preview,paint,resize(h){painter.resize(h);paint()},
    destroy(){stopped=true;cancelAnimationFrame(frame);clearTimeout(over);cancelInput();bunny.onload=null}};
  bunny.onload=()=>{if(!stopped)paint()};
  draw(start);
}
function settle(res){
  if(res.passed){
    const key=track().id+'-'+prefs.level,old=getBest();
    res.record=!old||old.score<res.score;
    if(res.record){prefs.best[key]={score:res.score,rank:res.rank,max:res.max,acc:res.acc};persist();}
  }
  lastRun={...res,elapsed:res.passed?track().length:active?.run.time||0};show('finish');
}
function stats(r){
  const data=[['PERFECT',r.perfect],['GREAT',r.great],['MISS',r.miss]];
  return `<div class="judges">${data.map(([grade,total])=>`<div><em class="tag ${grade.toLowerCase()}">${grade}</em><b>${total}</b></div>`).join('')}</div>`;
}
function finishView(){
  const t=track(),r=lastRun,win=r.passed;
  return `<section class="page backstage ${win?'won':'failed'}">
    ${decos()}
    <div class="final-title"><div class="end-brand">${charm(win?1:2,26)}${win?'STAGE CLEAR':'TRY AGAIN'}${charm(win?1:2,26)}</div>
      <h1>${win?'演奏完成':'再接再厉'}</h1>
    </div>
    <div class="prize">
      <div class="relic" aria-hidden="true"><img src="${stageArt('disc')}" alt=""><span></span></div>
      <div class="prize-stars" aria-hidden="true">${jewels(8)}</div>
      ${win?`<div class="grade-s">${r.rank}</div>${charm(4,124,'trophy')}<img class="try-hop winner" alt="${runner().name}" src="${runner().views[0]}">`:`<img class="try-hop" alt="${runner().name}" src="${runner().views[1]||runner().views[0]}">${charm(0,42,'heart-top')}${charm(5,31,'wing-top')}`}
    </div>
    <div class="slip">
      <div class="seal-song">${album(t)}<b>${t.title}</b><i></i>${levels[prefs.level]}</div>
      <div class="finish-progress" aria-label="本次播放进度"><span>${duration(r.elapsed)}</span>
        <div><i style="width:${Math.min(100,100*r.elapsed/t.length)}%"></i></div><span>${duration(t.length)}</span></div>
      <div class="result-score">${points(r.score)}</div>
      <strong class="result-stamp ${r.record?'gold':''}">${icon(r.record?'trophy':win?'star':'notes',15)} ${r.record?'新纪录':win?'挑战成功':'爱心耗尽'}</strong>
      <div class="three">
        <div><span>${charm(0,19)}准确率</span><strong>${r.acc}%</strong></div>
        <div><span>${charm(1,18)}最高连击</span><strong>${r.max}</strong></div>
        <div><span>${charm(7,19)}星光跳台</span><strong>${r.gems}<small> / ${r.totalGems}</small></strong></div>
      </div>
      ${stats(r)}
      ${primary('retry','再玩一次','replay')}
      <div class="row-actions">${sub('songs','返回选曲','back')}${sub('advance','下一首','next')}</div>
    </div>
  </section>`;
}
function records(){
  return `<section class="page sugar records">${decos()}${titleBar('成绩册','MY RECORDS')}
    <div class="badges">${charm(1,41)}${charm(4,115)}${charm(0,36)}</div>
    <div class="record-list">${songs.map((t,i)=>`<article class="record">
      <div class="record-title">${album(t)}<div><b>${t.title}</b><span>${t.albumName} · ${duration(t.length)}</span></div>${round('song-go:'+i,'play','挑战 '+t.title)}</div>
      <div class="record-levels">${levels.map((l,j)=>{
        const best=getBest(t,j);
        return `<button data-do="record:${i}:${j}"><span>${l}</span><strong>${best?points(best.score):'—'}</strong><small>${best?best.rank+' · '+best.acc+'%':'未通关'}</small></button>`;
      }).join('')}</div>
    </article>`).join('')}</div>
    ${primary('songs','去选曲','notes')}
  </section>`;
}
const lessons=[
  {title:'跟着节拍自动跳',hint:'邦尼子会自动起跳。按住屏幕左右滑动，空中也能调整方向。',art:'swipe'},
  {title:'瞄准下一块跳台',hint:'蓝点代表邦尼子，金色区域代表下一块跳台。落地时让蓝点进入金色区。',art:'guide'},
  {title:'守住三颗爱心',hint:'落在中心得 PERFECT，擦边得 GREAT。漏接会扣一颗心并清空连击。',art:'hearts'}
];
function helpView(){
  const step=lessons[tutStep];
  return `<div class="how-to">
    <div class="how-visual ${step.art}">${tutStep===2?`<div class="hp-demo">${charm(0,65).repeat(3)}</div><div class="rating-demo"><em class="tag perfect">PERFECT</em><em class="tag great">GREAT</em><em class="tag miss">MISS</em></div>`:
    `<div class="demo-pad"></div><img src="${runner().runner}" alt="">
    ${tutStep===0?`<div class="gesture">${icon('left',25)}<i></i>${icon('right',25)}${icon('hand',39)}</div>`:`<div class="aim-line"><i></i><b></b></div>`}`}</div>
    <h3>${step.title}</h3><p>${step.hint.split('邦尼子').join(runner().name)}</p>
    <div class="steps">${lessons.map((l,i)=>`<button aria-current="${i===tutStep}" data-do="lesson:${i}" aria-label="第 ${i+1} 条提示"></button>`).join('')}</div>
    ${primary(tutStep===2?'dismiss':'more',tutStep===2?'知道啦':'下一步',tutStep===2?'check':'right')}
  </div>`;
}
function audioSlider(){
  const volume=prefs.muted?0:prefs.volume;
  return `<label class="volume" for="vol">${icon('sound',21)}<span>游戏音量</span><b id="vol-n">${volume}%</b></label>
    <input type="range" aria-label="游戏音量" id="vol" value="${volume}" min="0" max="100" step="1" style="--v:${volume}%">`;
}
function option(name,title,desc){
  return `<div class="flag"><div><b>${title}</b><small>${desc}</small></div><button role="switch" aria-label="${title}" data-do="switch:${name}" aria-checked="${prefs[name]}"><i></i></button></div>`;
}
function settingsView(){
  const range=([key,[label,min,max]])=>`
    <label class="tune-label" for="${key}"><span>${label}</span><small>${key==='guideSize'?'不影响判定':'越高移动越快'}</small><b id="${key}-n"></b></label>
    <input type="range" class="tune-range" id="${key}" min="${min}" max="${max}" step="5" value="${prefs[key]}">`;
  return `
    <div class="prefs-tabs" role="group" aria-label="设置分类">
      <button data-do="panel:controls" aria-pressed="true" aria-controls="controls-pane">${icon('hand',17)}操控与画面</button>
      <button data-do="panel:audio" aria-pressed="false" aria-controls="audio-pane">${icon('sound',17)}声音与震动</button>
    </div>
    <div class="settings-panes">
      <div id="controls-pane" data-panel="controls">
        <div class="tune-preview">
          <canvas id="guide-preview" width="780" height="112" role="img" aria-label="左右滑动蓝点，对准金色区域"></canvas>
          <span id="tune-tip">左右滑动试手感</span>
          <button data-do="reset-controls" aria-label="恢复默认灵敏度和落点条大小">${icon('replay',13)}恢复默认</button>
        </div>
        ${Object.entries(tuning).map(range).join('')}
        ${option('guide','落点提示','显示蓝点和下一跳的金色区')}
        ${option('spark','舞台特效','音乐波浪、灯光与粒子')}
      </div>
      <div id="audio-pane" data-panel="audio" hidden>
        ${option('clickSfx','点击音效','点按按钮时播放短提示音')}
        ${option('sfx','掉心音效','漏接时播放碎心声')}
        ${option('hitBuzz','掉心震动','漏接时短震两次')}
        ${Pulse.controls()}
      </div>
    </div>
    ${audioSlider()}`;
}
function settingsPanel(name){
  for(const panel of $layer.querySelectorAll('[data-panel]'))panel.hidden=panel.dataset.panel!==name;
  for(const tab of $layer.querySelectorAll('.prefs-tabs button'))tab.setAttribute('aria-pressed',String(tab.dataset.do==='panel:'+name));
  Pulse.stopBuzz();
}
function bindTuning(){
  const canvas=$('guide-preview'),pad=canvas.parentElement,c=canvas.getContext('2d'),tip=$('tune-tip');
  const target=.36,half=HopStage.halfWidth(prefs.level);
  let x=-.32,pointer=null,last=0;
  function draw(){
    c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,390,56);
    HopStage.guideBar(c,28,x,target,half,prefs.guideSize);
    const aligned=Math.abs(x-target)<=half;
    tip.classList.toggle('aligned',aligned);
    tip.textContent=aligned?'已对准金色区':pointer===null?'左右滑动试手感':x<target?'向右滑动 →':'← 向左滑动';
  }
  function display(key,value){
    const el=$(key),[,min,max]=tuning[key];
    el.value=value;
    el.style.setProperty('--v',(value-min)*100/(max-min)+'%');
    el.setAttribute('aria-valuetext',value+'%');
    $(key+'-n').textContent=value+'%';
  }
  for(const key of Object.keys(tuning)){
    display(key,prefs[key]);
    $(key).oninput=e=>{
      prefs[key]=Number(e.target.value);display(key,prefs[key]);
      draw();persist();
      if(key==='guideSize')active?.paint();
    };
  }
  $layer.querySelector('[data-do="reset-controls"]').onclick=()=>{
    for(const key of Object.keys(tuning))display(key,prefs[key]=normal[key]);
    x=-.32;draw();persist();active?.paint();
  };
  // 预览只移动自己的蓝点，不写入暂停中的局面。
  pad.onpointerdown=e=>{
    if(pointer!==null||e.button!==0||e.target.closest('button'))return;
    pointer=e.pointerId;last=e.clientX;
    pad.setPointerCapture(pointer);e.preventDefault();draw();
  };
  pad.onpointermove=e=>{
    if(pointer!==e.pointerId)return;
    x=HopStage.slide(x,e.clientX-last,$player.getBoundingClientRect().width,prefs.sensitivity);
    last=e.clientX;draw();
  };
  pad.onpointerup=e=>{if(pointer===e.pointerId){pad.onpointermove(e);pointer=null;draw()}};
  pad.onpointercancel=pad.onlostpointercapture=e=>{if(pointer===e.pointerId){pointer=null;draw()}};
  draw();
}
function popup(type){
  clearTimeout(toastTimeout);$('status').classList.remove('show');
  modal=type;$screen.inert=true;
  const info={fullscreen:['iPhone 全屏',3],catalog:['全部曲目',4],prefs:['设置',3],help:['怎么玩',8],pause:['暂停中',6],scenes:['选择舞台',7]};
  const [head,id]=info[type];let body='';
  if(type==='fullscreen')body=ScreenMode.guide();
  else if(type==='catalog')body=trackList();
  else if(type==='help')body=helpView();
  else if(type==='scenes')body=venues();
  else if(type==='prefs')body=`<div class="prefs">${settingsView()}
    ${primary('dismiss','完成','check')}</div>`;
  else body=`<div class="pause-content">
    <div class="paused-track">${album(track())}<div><b>${track().title}</b><small>${levels[prefs.level]} · ${track().stage}</small></div></div>
    ${settingsView()}
    ${primary('dismiss','继续游戏')}
    <div class="row-actions">${sub('restart','重新开始','replay')}${sub('songs','返回选曲','notes')}</div>
  </div>`;
  $layer.innerHTML=`<div class="shade"><section role="dialog" aria-modal="true" aria-label="${head}" tabindex="-1" class="pop pop-${type}">
    ${round('dismiss','close','关闭','x')}${type==='prefs'||type==='pause'?ScreenMode.button():''}${charm(id,74,'top-charm')}
    <h2><span>✦</span> ${head} <span>✦</span></h2>${body}</section></div>`;
  if(type==='catalog')bindList();
  if($('guide-preview'))bindTuning();
  if($('vol'))$('vol').oninput=e=>{
    prefs.volume=Number(e.target.value);prefs.muted=!prefs.volume;
    e.target.style.setProperty('--v',prefs.volume+'%');$('vol-n').textContent=prefs.volume+'%';updateAudio();persist();
  };
  // 触摸打开时让读屏先读出弹窗标题，按 Tab 后再显示第一个按钮的焦点框。
  $layer.querySelector('.pop').focus({preventScroll:true});
}
function dismiss(){
  Pulse.stopBuzz();
  const was=modal;modal='';$layer.innerHTML='';$screen.inert=false;
  if(was==='pause')active?.resume();
  if(was==='fullscreen')ScreenMode.back();
}
function toCast(origin){
  from=origin;position=roles.indexOf(runner());view=0;show('roles');
}
function selectSong(i) {
  const playing=audition;prefs.song=wrap(i,songs.length);persist();show('songs');if(playing)listen();
}
function selectRole(i) {runningPose=false;position=wrap(i,roles.length);view=0;show('roles')}
function action(raw,button){
  const [a,ii,jj]=raw.split(':'),n=Number(ii);
  if(['confirm','stage','restart','retry','advance','dismiss'].includes(a))Pulse.unlock();
  switch(a){
    case 'home':case 'songs':case 'records':case 'stage':show(a);break;
    case 'fullscreen':ScreenMode.toggle();break;
    case 'prefs':popup('prefs');break;
    case 'help':tutStep=0;popup('help');break;
    case 'lesson':tutStep=n;popup('help');break;
    case 'more':tutStep++;popup('help');break;
    case 'buzz-test':Pulse.test();break;
    case 'buzz':Pulse.choose(ii,jj,button);break;
    case 'panel':settingsPanel(ii);break;
    case 'switch':
      prefs[ii]=!prefs[ii];button.setAttribute('aria-checked',prefs[ii]);persist();
      $player.classList.toggle('no-spark',!prefs.spark);
      if(ii==='hitBuzz'&&!prefs.hitBuzz)Pulse.stopBuzz();
      if(ii==='sfx'&&!prefs.sfx)Pulse.silence();
      if(active&&(ii==='guide'||ii==='spark')){
        $('hint').textContent=prefs.guide?'蓝点对准金色区，空中也能移动':'按住屏幕，左右滑动';
        active.paint();
      }
      break;
    case 'sound':
      if(!prefs.volume){prefs.volume=76;prefs.muted=false}else prefs.muted=!prefs.muted;
      updateAudio();persist();break;
    case 'dismiss':dismiss();break;
    case 'prev-song':selectSong(prefs.song-1);break;
    case 'next-song':selectSong(prefs.song+1);break;
    case 'song':if(n!==prefs.song)selectSong(n);else listen();break;
    case 'level':prefs.level=n;persist();show('songs');break;
    case 'listen':listen();break;
    case 'catalog':if(audition){stopMedia();markPreview()}popup('catalog');break;
    case 'pick':selectSong(n);break;
    case 'scenes':popup('scenes');break;
    case 'venue':{
      const song=track();
      setVenue(song,ii);prefs.venues[song.id]=song.env;persist();
      dismiss();
      // 切舞台只更新配色与卡片，让正在试听的歌曲从原处继续。
      const card=document.querySelector('.stage-options .venue[aria-pressed=true]');
      card.className='venue '+(song.dark?'night':'day');
      card.querySelector('img').src=stageArt(song.env);
      card.querySelector('small').textContent=song.stage+' · '+duration(song.length);
      syncTheme(song);
      tell('已选择'+song.stage);
      break;
    }
    case 'run-pose':{
      const selected=roles[position];
      runningPose=!runningPose;view=runningPose?1:0;show('roles');
      if(runningPose)BonnieActor.load(selected).then(mesh=>{
        if(!mesh&&current==='roles'&&selected===roles[position]&&runningPose){
          runningPose=false;show('roles');tell('实时试跑需要 WebGL 2，当前显示侧面图');
        }
      });
      break;
    }
    case 'cast':toCast('songs');break;
    case 'collection':toCast('home');break;
    case 'prev-role':selectRole(position-1);break;
    case 'next-role':selectRole(position+1);break;
    case 'role':selectRole(n);break;
    case 'greet':BonnieActor.greet();break;
    case 'studio':case 'studio-back':case 'tool':case 'pose-apply':case 'pose-play':
    case 'pose-save':case 'pose-front':case 'pose-back':case 'pose-reset':
      Showroom.action(a,ii);break;
    case 'turn':{
      const r=roles[position];
      const prev=view;
      view=wrap(view+1,!r.pixel||runningPose?3:5);
      if(prev<3&&view<3){
        const img=document.querySelector('img.avatar'),label=['正面','侧面','背面'][view];
        img.src=r.views[view];img.style.scale='';img.alt=r.name+' '+label;img.dataset.view=String(view);
        document.querySelector('.pose-name').textContent=(runningPose?'奔跑 · ':'')+label;
        BonnieActor.turn(view);
      }else show('roles');
      break;
    }
    case 'use-ready':selectRole(roles.indexOf(runner()));break;
    case 'confirm':
      if(!roles[position].ready)return;
      prefs.role=roles[position].id;persist();
      if(from==='home'){show('home');tell('已选择'+runner().name)}
      else show('loading');
      break;
    case 'pause':active?.pause();break;
    case 'retry':case 'restart':show('stage');break;
    case 'advance':prefs.song=wrap(prefs.song+1,songs.length);persist();show('loading');break;
    case 'song-go':prefs.song=n;persist();show('songs');break;
    case 'record':prefs.song=n;prefs.level=Number(jj);persist();toCast('songs');break;
  }
}
let swipe=null,noClick=0;
// 部分触屏浏览器会省略快速连续点按的第二个 click。
// 只在同一个按钮上完成短距离触摸时直接激活，保留滑动与音量拖动。
let finger=null;
$player.addEventListener('touchstart',e=>{
  const el=e.target.closest('button[data-do]'),p=e.touches[0];
  finger=el&&e.touches.length===1?{el,id:p.identifier,x:p.clientX,y:p.clientY}:null;
},{passive:true});
$player.addEventListener('touchcancel',()=>{finger=null},{passive:true});
$player.addEventListener('touchend',e=>{
  const f=finger,p=e.changedTouches[0];finger=null;
  if(!f||!p||!e.cancelable||p.identifier!==f.id||!f.el.isConnected)return;
  const within=Math.hypot(p.clientX-f.x,p.clientY-f.y)<14;
  if(!within||!f.el.contains(document.elementFromPoint(p.clientX,p.clientY)))return;
  e.preventDefault();
  f.el.click();
},{passive:false});
$player.addEventListener('click',e=>{
  const button=e.target.closest('[data-do]');if(!button)return;
  if(e.detail&&performance.now()<noClick)return;
  const op=button.dataset.do;
  const changesSound=op==='sound'||op==='switch:clickSfx';
  if(!changesSound)Pulse.tap(op,button);
  action(op,button);
  if(changesSound)Pulse.tap(op,button);
});
$player.addEventListener('pointerdown',e=>{
  // 只屏蔽同一次滑动附带的 click。新一次按下应立刻响应。
  if(e.target.closest('button')){noClick=0;return;}
  const el=e.target.closest('[data-swipe]');if(!el||modal||swipe)return;
  swipe={id:e.pointerId,kind:el.dataset.swipe,x:e.clientX,y:e.clientY};
  el.setPointerCapture(e.pointerId);
});
$player.addEventListener('pointerup',e=>{
  if(swipe?.id!==e.pointerId)return;
  const {kind,x,y}=swipe;swipe=null;
  const delta=e.clientX-x;
  if(Math.abs(delta)>39*zoom&&Math.abs(delta)>Math.abs(e.clientY-y)*1.3){
    noClick=performance.now()+220;
    action((delta<0?'next-':'prev-')+kind);
  }
});
$player.addEventListener('pointercancel',()=>{swipe=null});
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='Escape'){
    e.preventDefault();
    if(modal)dismiss();
    else if(active)active.pause();
    else if(current==='home'&&ScreenMode.inline)ScreenMode.toggle();
    else if(current==='studio')Showroom.action('studio-back');
    else if(current==='roles')show(from);
    else if(current==='loading'||current==='finish')show('songs');
    else if(current!=='home')show('home');
    return;
  }
  if(e.target.matches('input,select'))return;
  if(modal&&e.code==='Space'&&modal==='pause'&&!e.repeat){e.preventDefault();dismiss();return}
  if(modal)return;
  if(active&&e.code==='Space'){e.preventDefault();if(!e.repeat)active.pause();return}
  if(!['ArrowLeft','ArrowRight'].includes(e.code))return;
  e.preventDefault();
  if(active)active.key(e.code,true);
  else if(!e.repeat&&['songs','roles'].includes(current))action((e.code==='ArrowLeft'?'prev-':'next-')+(current==='songs'?'song':'role'));
});
window.addEventListener('keyup',e=>{if(!modal)active?.key(e.code,false)});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    Pulse.stopBuzz();Pulse.silence();Pulse.quietTaps();
    if(active&&!modal)active.pause();
    if(audition){stopMedia();markPreview()}
    if(current==='loading')clearTimeout(sceneTimeout);
  }else if(current==='loading'&&!IS_DECK)sceneTimeout=setTimeout(()=>show('stage'),1000);
});
window.addEventListener('blur',()=>{if(active&&!modal)active.pause()});
window.addEventListener('pagehide',()=>{Pulse.stop();Pulse.quietTaps();stopMedia();clearTimeout(sceneTimeout)});
ScreenMode.start();show('home');
if(IS_DECK) {
  // 导图专用。此模式不写入用户的成绩与偏好，也不会启动音频。
  document.body.classList.add('proof');
  window.artboard=(key)=>{
    prefs.best={};prefs.level=0;prefs.song=key.endsWith('-night')?1:0;
    if(key==='home')show('home');
    else if(key==='settings'||key==='settings-audio'){show('home');popup('prefs');if(key.endsWith('-audio'))settingsPanel('audio')}
    else if(key.startsWith('help')){show('home');tutStep=Number(key.slice(-1))-1;popup('help')}
    else if(key==='studio'){prefs.role='haerin';show('home');Showroom.action('studio');prefs.role='hop'}
    else if(key==='scenes'){show('songs');popup('scenes')}
    else if(key.startsWith('scene-')){prefs.song=songs.findIndex(s=>s.env===key.slice(6));show('stage');active.preview(3.114)}
    else if(key.startsWith('song')){if(prefs.song)prefs.level=1;show('songs')}
    else if(key.startsWith('role')){
      from=key.includes('gallery')?'home':'songs';
      position=key==='role-preview'?1:Math.max(0,roles.findIndex(r=>key.includes('-'+r.id)));
      view=key.includes('pixel')?4:key.includes('side')?1:key.includes('back')?2:0;show('roles')
    }
    else if(key.startsWith('load'))show('loading');
    else if(key==='records'){
      show('stage');active.preview(track().length);
      settle(HopStage.result(active.run));show('records');
    }
    else if(key==='success'||key==='fail'){
      show('stage');active.preview(track().length,false,key==='fail');
      settle(HopStage.result(active.run));
    }else{
      if(key==='play-night')prefs.level=1;
      show('stage');
      active.preview(key==='count'?0:key==='play-night'?2.943:3.114,key==='count');
      if(key==='pause'||key==='pause-audio'){popup('pause');if(key.endsWith('-audio'))settingsPanel('audio')}
    }
  };
}
