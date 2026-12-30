// UI 资源清单。用稳定的 id 关联选中状态和本地记录，数组次序只决定展示顺序。
// 角色的 icon 是头像，views 是角色页的视图，runner 是跑道上使用的背面。原立绘与像素图仍可在图鉴轮换查看。
// 普通版读取相对路径。单文件预览版使用内嵌的同一份资源。
const assetUrl=path=>globalThis.HOP_RES?.[path]||path;
const stageArt=name=>assetUrl(`assets/art/${name}.png`);
const Library = (() => {
  const roles = [
    {
      id:'hop', name:'邦尼子', ink:'#ea5790', tint:'#ffb9d7', ready:true,
      icon:'assets/roles/hop-icon.png', runner:'assets/roles/hop-back.png',
      views:['assets/roles/hop-front.png','assets/roles/hop-side.png','assets/roles/hop-back.png'],
      model:'assets/models/邦尼子.glb',welcome:'assets/roles/hop-welcome.png',travel:'assets/roles/hop-travel.png'
    },
    // 保留静态图鉴。crop = [原图宽度, 脸部中心 x, 中心 y, 裁切正方形边长]。
    { id:'haerin',name:'Haerin',ink:'#368444',tint:'#b4ed8d',poster:'assets/roles/lime.jpg',crop:[828,419,385,658],pixel:'assets/roles/Haerin.png' },
    { id:'minji',name:'Minji',ink:'#346fd7',tint:'#9cd7ff',poster:'assets/roles/team-blue.jpg',crop:[548,439,686,175],pixel:'assets/roles/Minji.png' },
    { id:'hanni',name:'Hanni',ink:'#d72d85',tint:'#fca6d7',poster:'assets/roles/team-pink.jpg',crop:[900,726,984,342],pixel:'assets/roles/Hanni.png' },
    { id:'danielle',name:'Danielle',ink:'#ab6d00',tint:'#ffe591',poster:'assets/roles/team-blue.jpg',crop:[548,121,684,172],pixel:'assets/roles/Danielle.png' },
    { id:'hyein',name:'Hyein',ink:'#8852cc',tint:'#d6b9ff',poster:'assets/roles/team-pink.jpg',crop:[900,267,282,445],pixel:'assets/roles/Hyein.png' }
  ];
  for(const r of roles.slice(1)){
    const path='assets/roles/'+r.id;
    r.ready=true;
    r.model='assets/models/'+r.name+'.glb';
    r.views=['front','side','back'].map(v=>path+'-'+v+'.png');
    r.icon=path+'-icon.png';
    r.runner=r.views[2];
  }
  const themes=[
    {stage:'晴空舞台',env:'day',color:'#4ccefb',theme:'#99e6ff',light:'#dcf7ff',accent:'#0560bb'},
    {stage:'雪夜走廊',env:'night',color:'#a78fff',theme:'#c9beff',light:'#ebebff',accent:'#5a4ebc',dark:true},
    {stage:'樱花花园',env:'blossom',color:'#ff8bb2',theme:'#ffbadc',light:'#fff1fa',accent:'#b31f6a'},
    {stage:'星环轨道',env:'orbit',color:'#9964ff',theme:'#b9b0ff',light:'#eee8ff',accent:'#5633c7',dark:true},
    {stage:'水母幻海',env:'lagoon',color:'#2ad7c5',theme:'#91eee5',light:'#e3fffe',accent:'#007482',dark:true},
    {stage:'落日天台',env:'sunset',color:'#ff8069',theme:'#ffc9ad',light:'#fff0df',accent:'#b84458',dark:true}
  ];
  for(const theme of themes)theme.dark=!!theme.dark;
  const songs=MusicPack.map((s,i)=>{
    const defaults=['day','night','sunset','orbit','blossom','orbit','night','lagoon','sunset','day','orbit','day','sunset','lagoon','night','blossom','blossom','orbit','night','night'];
    const env=defaults[i]||['orbit','lagoon','blossom','sunset','day','night'][(i-20)%6];
    const beats=Array.from(s.power,(_,i)=>s.first+i*60/s.bpm);
    return {...s,defaultEnv:env,...themes.find(v=>v.env===env),beats,cover:assetUrl('assets/tracks/album-'+s.albumNo+'.jpg'),
        audio:'assets/tracks/'+s.id+'.mp3'};
  });
  for(const role of roles){
    for(const key of ['poster','pixel','icon','runner','welcome','travel']){
      if(role[key])role[key]=assetUrl(role[key]);
    }
    if(role.views)role.views=role.views.map(assetUrl);
  }
  // 单文件版在实际播放时才解码选中的音乐。
  const levels=['标准','挑战','极限'];
  return {roles,songs,levels,themes};
})();
