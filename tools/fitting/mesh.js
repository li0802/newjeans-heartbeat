import {
  Group, WebGLRenderer, OrthographicCamera, Scene, HemisphereLight, DirectionalLight,
  Box3, Vector3, Quaternion, AnimationMixer, LoadingManager, SRGBColorSpace
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let renderer,scene,camera;
// 用同一份 GLB 生成离线预览和试玩，不需要为 file: 网页启动本地服务器。
export function unpack(encoded){
  const raw=atob(encoded),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes.buffer;
}
function ensureRenderer(){
  if(renderer)return;
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:true});
  if(!context)throw new Error('浏览器没有启用 WebGL 2，可先试用透明 PNG。');
  renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.outputColorSpace=SRGBColorSpace;
  renderer.setClearColor(0x000000,0);
  renderer.setSize(1170,1322,false);
  camera=new OrthographicCamera(-195,195,220.25,-220.25,1,8000);
  camera.position.z=2500;
  scene=new Scene();
  const ambient=new HemisphereLight(0xfffaff,0xffe9f8,1.48);
  const key=new DirectionalLight(0xfff7ee,1.22);
  key.position.set(-2,5,6);
  const edge=new DirectionalLight(0xcbe7ff,.84);
  edge.position.set(3,4,-4);
  const soft=new DirectionalLight(0xd7ecff,.26);
  soft.position.set(4,2,5);
  scene.add(ambient,key,edge,soft);
  for(const light of scene.children)light.userData.baseIntensity=light.intensity;
}

function validate(buffer){
  const view=new DataView(buffer);
  if(view.byteLength<24||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)
    throw new Error('请选择 Blender 导出的二进制 glTF 2.0 文件（.glb）。');
  const size=view.getUint32(12,true);
  if(size>view.byteLength-20||view.getUint32(16,true)!==0x4e4f534a)throw new Error('GLB 结构不完整，请重新导出。');
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)));
  const uris=[...(meta.images||[]),...(meta.buffers||[])];
  if(uris.some(r=>r.uri&&!r.uri.startsWith('data:')))
    throw new Error('模型引用了外部文件。请把贴图嵌入 GLB 再试。');
  const unsupported=['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_meshopt_compression','KHR_texture_basisu'];
  if(meta.extensionsRequired?.some(key=>unsupported.includes(key)))
    throw new Error('这个 GLB 需要额外解码器，请关闭网格和贴图压缩再导出。');
}

export async function loadModel(buffer){
  validate(buffer);
  ensureRenderer();
  const manager=new LoadingManager();
  let missingTexture=false;
  manager.onError=()=>{missingTexture=true;};
  manager.setURLModifier(url=>{
    if(/^(data|blob):/.test(url))return url;
    throw new Error('请使用包含贴图的单个 GLB。');
  });
  const data=await new GLTFLoader(manager).parseAsync(buffer,'');
  const root=data.scene;
  if(!root)throw new Error('这个模型没有可显示的场景。');
  const hips=root.getObjectByName('Hips');
  const lights=[];
  root.traverse(o=>{if(o.isLight)lights.push(o);});
  lights.forEach(o=>{o.visible=false;});
  const pivot=new Group(),offset=new Group();
  pivot.add(offset);offset.add(root);
  const clips=data.animations;
  const mixer=new AnimationMixer(root);
  const meshes=[],materials=new Set(),textures=new Set();
  root.traverse(o=>{
    if(!o.isMesh)return;
    meshes.push(o);
    for(const mat of [].concat(o.material||[])){
      materials.add(mat);
      for(const t of Object.values(mat))if(t?.isTexture)textures.add(t);
    }
  });
  let unit=1,selected=-1;
  function dispose(){
    mixer.stopAllAction();mixer.uncacheRoot(root);pivot.removeFromParent();
    for(const m of meshes){m.geometry.dispose();m.skeleton?.dispose();}
    for(const m of materials)m.dispose();
    for(const t of textures){t.dispose();t.image?.close?.();}
    renderer.renderLists.dispose();
  }
  function pose(i){
    mixer.stopAllAction();selected=i;
    if(i>=0&&clips[i]){mixer.clipAction(clips[i]).reset().play();mixer.setTime(0);}
    pivot.rotation.set(0,0,0);pivot.position.set(0,0,0);pivot.scale.setScalar(1);offset.position.set(0,0,0);
    pivot.updateMatrixWorld(true);
    const bounds=new Box3().setFromObject(root,true);
    const extent=bounds.getSize(new Vector3()),center=bounds.getCenter(new Vector3());
    if(!meshes.length||bounds.isEmpty()||extent.y<1e-8||!Number.isFinite(extent.length()))
      throw new Error('没有读到有尺寸的网格，请检查导出的模型。');
    unit=Math.min(314/extent.y,291/Math.max(extent.x,extent.z));
    offset.position.set(-center.x,-bounds.min.y,-center.z);
  }
  // 将模型空间的旋转轴换算到关节父坐标系。每次渲染后还原，避免累计偏转或污染原动画。
  let strideRig=null;
  function makeStrideRig(){
    const joints=new Map();
    root.updateMatrixWorld(true);
    root.traverse(b=>{
      if(!b.isBone)return;
      const inverse=b.parent.getWorldQuaternion(new Quaternion()).invert();
      const axes=[[1,0,0],[0,1,0],[0,0,1]].map(v=>new Vector3(...v).applyQuaternion(inverse));
      joints.set(b.name,{b,axes,base:b.quaternion.clone(),backup:new Quaternion()});
    });
    const q=new Quaternion(),touched=[];
    function tilt(name,x=0,y=0,z=0){
      const j=joints.get(name);if(!j)return;
      j.backup.copy(j.b.quaternion);touched.push(j);
      const pose=j.b.quaternion.copy(j.base);
      if(z)pose.premultiply(q.setFromAxisAngle(j.axes[2],z));
      if(x)pose.premultiply(q.setFromAxisAngle(j.axes[0],x));
      if(y)pose.premultiply(q.setFromAxisAngle(j.axes[1],y));
    }
    return {
      apply(step){
        // 每个跳台换一次支撑脚。膝盖先屈曲，再向前送腿，落脚时躯干下沉。
        const phase=Math.PI*step, swing=Math.sin(phase-.36), lift=Math.sin(phase)**2;
        const impact=Math.exp(-Math.pow((Math.sin(Math.PI*(step-.085))/.36),2));
        const hop=joints.has('ScarfTip'),span=hop?.91:1;
        tilt('Hips',0,.09*swing,-.043*swing);
        tilt('Spine',.119+.052*impact,-.13*swing);
        tilt('Chest',.028,-.108*swing,.037*swing);
        tilt('Head',-.09+.038*Math.sin(phase*2-.6),.082*swing,.044*swing);
        for(const [side,sign] of [['Left',1],['Right',-1]]){
          const stride=swing*sign, back=Math.max(0,-stride);
          const knee=.13+.55*back+.29*lift+.23*impact;
          tilt(side+'UpperLeg',(-.18-.68*stride-.13*impact)*span,0,sign*(.04+.08*lift));
          tilt(side+'LowerLeg',knee*span);
          tilt(side+'Foot',.11+.19*stride-.21*knee);
          const phone=side==='Left'&&meshes.some(m=>m.name.includes('Phone'));
          tilt(side+'UpperArm',(.15+stride*(phone?.39:.69))*span,0,sign*(.08+.13*back));
          tilt(side+'LowerArm',phone?-.12:-.51-.18*back);
          const suffix=sign>0?'L':'R';
          tilt('Ear'+suffix,-.085-.08*Math.sin(phase*2-.6),0,.035*swing);
          tilt('EarTip'+suffix,-.105*Math.sin(phase*2-1.2));
          tilt('Hair'+suffix,.15+.065*Math.cos(phase*2),0,-.055*swing);
          tilt('HairTip'+suffix,.11+.085*Math.cos(phase*2-.7));
        }
        tilt('ScarfTip',.22+.16*lift,.12*swing);
        if(hips)hips.position.y=standingY*(1-.075*impact+.045*lift);
      },
      restore(){for(const j of touched)j.b.quaternion.copy(j.backup);touched.length=0;}
    };
  }
  function draw(options,t){
    if(selected!==options.clip)pose(options.clip);
    if(selected>=0){
      mixer.clipAction(clips[selected]).setEffectiveWeight(options.poseMix??1);
      mixer.setTime(t);
    }
    const w=options.width||1170,h=options.square?w:Math.round(440.5*w/390);
    const tall=options.square?390:440.5;
    if(renderer.domElement.width!==w||renderer.domElement.height!==h){
      renderer.setSize(w,h,false);camera.top=tall/2;camera.bottom=-tall/2;
      camera.updateProjectionMatrix();
    }
    const rootY=hips?.position.y;
    // 跳台的落点轨迹由谱面决定，保留原动作的屈膝、腿部与耳朵摆动。
    if(options.inPlace&&hips)hips.position.y=Math.min(rootY,standingY);
    if(Number.isFinite(options.step))strideRig?.apply(options.step);
    pivot.position.set(options.x,tall/2-(options.square?363:385)-options.y,0);
    pivot.rotation.y=options.angle*Math.PI/180;
    pivot.scale.setScalar(unit*options.scale/100);
    for(const light of scene.children)if(light.isLight)light.intensity=light.userData.baseIntensity*options.light/100;
    scene.add(pivot);
    try{renderer.render(scene,camera);}finally{
      scene.remove(pivot);
      if(Number.isFinite(options.step))strideRig?.restore();
      if((options.inPlace||Number.isFinite(options.step))&&hips)hips.position.y=rootY;
    }
    return renderer.domElement;
  }
  try{
    if(missingTexture)throw new Error('部分贴图读取失败，请在 Blender 里把贴图嵌入 GLB。');
    pose(clips.length?0:-1);
  }catch(e){dispose();throw e;}
  const standingY=hips?.position.y;
  if(hips)strideRig=makeStrideRig();
  return {draw,dispose,clips:clips.map((clip,i)=>({name:clip.name||'动作 '+(i+1),duration:clip.duration}))};
}
