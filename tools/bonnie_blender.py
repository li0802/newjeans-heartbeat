"""从指定的房间工程单独导出邦尼子。只在独立的 Blender 进程内做临时材质转换。"""
import bpy
from pathlib import Path
import struct, json, hashlib, sys, base64

BASE=Path(__file__).resolve().parents[1]
SOURCE=(BASE.parent/"心跳小兔"/"心跳小兔.blend").resolve()
if '--' in sys.argv and sys.argv.index('--') < len(sys.argv)-1:
    SOURCE=Path(sys.argv[sys.argv.index('--')+1]).resolve()
if not bpy.app.background or SOURCE.name!='心跳小兔.blend' or not SOURCE.is_file():
    raise RuntimeError("请在独立后台进程中指定心跳小兔.blend")
out=BASE/"assets"/"models"
out.mkdir(exist_ok=True)
target=out/"邦尼子.glb"
digest=lambda:hashlib.sha256(SOURCE.read_bytes()).hexdigest()
before=digest()
bpy.ops.wm.open_mainfile(filepath=str(SOURCE),load_ui=False,use_scripts=False)
assert Path(bpy.data.filepath).resolve()==SOURCE
s=bpy.context.scene
char=next(c for c in bpy.data.collections if c.name.startswith("01") and c.objects.get("Rig"))
rig=char.objects["Rig"]
meshes=[o for o in char.objects if o.type=="MESH" and o.parent==rig]
assert {o.name for o in meshes}=={"Milk","Gingham","eye","mouth"}
assert len(rig.data.bones)==27
print("Selected",char.name,"in",SOURCE,flush=True)
s.frame_start=1
s.frame_end=241
s.frame_set(1)
bpy.ops.object.select_all(action="DESELECT")
for ob in [rig,*meshes]:
    ob.select_set(True)
bpy.context.view_layer.objects.active=rig
assert len(bpy.context.selected_objects)==5
# Blender 的实时 AO 节点无法直接写入 glTF。保留原始贴图，实时光照由预览器提供。
for mat in {o.active_material for o in meshes}:
    tree=mat.node_tree
    shader=next(n for n in tree.nodes if n.type=="BSDF_PRINCIPLED")
    texture=next(n for n in tree.nodes if n.type=="TEX_IMAGE")
    assert texture.image and texture.image.packed_file
    tree.links.new(texture.outputs['Color'],shader.inputs['Base Color'])
    tree.links.new(texture.outputs['Color'],shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value=.12
    shader.inputs['Metallic'].default_value=0
    shader.inputs['Roughness'].default_value=.84
    shader.inputs['Specular IOR Level'].default_value=.5
    mat.use_backface_culling=True
    tree.nodes.active=texture
s.name='邦尼子'
tmp=out/'bonnie-export.glb'
status=bpy.ops.export_scene.gltf(
    filepath=str(tmp),export_format='GLB',use_selection=True,export_yup=True,
    export_animations=True,export_animation_mode='SCENE',export_frame_range=True,export_anim_slide_to_zero=True,
    export_frame_step=1,export_force_sampling=True,export_morph=True,export_morph_normal=True,export_morph_animation=True,
    export_skins=True,export_materials='EXPORT',export_current_frame=False,export_rest_position_armature=True,
    export_cameras=False,export_lights=False,export_optimize_animation_size=True,export_extras=False)
assert 'FINISHED' in status
raw=tmp.read_bytes()
magic,ver,n,jslen,js=struct.unpack_from('<4sIII4s',raw,0)
assert magic==b'glTF' and ver==2 and n==len(raw) and js==b'JSON'
doc=json.loads(raw[20:20+jslen])
payload=raw[20+jslen:]
assert payload[4:8]==b'BIN\0'
def sample(idx,width):
    ac=doc['accessors'][idx];v=doc['bufferViews'][ac['bufferView']]
    assert ac['componentType']==5126
    start=v.get('byteOffset',0)+ac.get('byteOffset',0)+8
    return list(struct.unpack_from('<'+str(width)+'f',payload,start))
assert len(doc['meshes'])==4 and len(doc['skins'])==1 and len(doc['skins'][0]['joints'])==27
assert len(doc['images'])==1 and not any("uri" in f for f in doc['buffers']+doc['images'])
assert not doc.get('cameras') and all(m['pbrMetallicRoughness'].get('baseColorTexture') for m in doc['materials'])
targets=sum(len(m['primitives'][0].get('targets',[])) for m in doc['meshes'])
triangles=sum(doc['accessors'][p['indices']]['count']//3 for m in doc['meshes'] for p in m['primitives'])
assert targets==14 and triangles==11880
scene=doc['scenes'][doc.get('scene',0)]
# 只有骨骼和蒙皮网格。静态查看器也应从自然站姿开始。
for i in list(scene['nodes']):
    ob=doc['nodes'][i]
    if ob.get('name')!='Rig':continue
    assert not any(k in ob for k in ('rotation','translation','scale','matrix'))
    for child in list(ob.get('children',[])):
        if 'skin' in doc['nodes'][child]:
            ob['children'].remove(child)
            scene['nodes'].append(child)
    ob['name']='邦尼子'
take={'name':'邦尼子 · 待机与蹦蹦招手','samplers':[],'channels':[]}
for action in doc['animations']:
    start=len(take['samplers'])
    take['samplers'].extend(action['samplers'])
    for channel in action['channels']:
        channel['sampler']+=start
        take['channels'].append(channel)
doc['animations']=[take]
counts={}
for ch in take['channels']:
    sampler=take['samplers'][ch['sampler']]
    node=doc['nodes'][ch['target']['node']]
    kind=ch['target']['path']
    counts[kind]=counts.get(kind,0)+1
    t=doc['accessors'][sampler['input']]
    assert abs(t['min'][0])<.00001 and abs(t['max'][0]-8)<.00001,t
    if kind=='weights':
        mesh=doc['meshes'][node['mesh']]
        mesh['weights']=sample(sampler['output'],len(mesh['primitives'][0]['targets']))
    else:
        node[kind]=sample(sampler['output'],4 if kind=='rotation' else 3)
assert counts.get('weights')==2 and counts.get('rotation',0)>=20
markers=[{'frame':m.frame,'label':m.name} for m in s.timeline_markers]
meta=dict(character='邦尼子',source=SOURCE.name,sourceSHA256=before,blender=bpy.app.version_string,
          meshes=len(meshes),bones=len(rig.data.bones),morphTargets=targets,triangles=triangles,framesPerSecond=s.render.fps,
          seconds=8,markers=markers)
doc['asset']['extras']=meta
doc['scenes'][doc.get('scene',0)]['name']='邦尼子'
text=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
text+=b' '*((-len(text))%4)
content=struct.pack('<4sIII4s',magic,ver,20+len(text)+len(payload),len(text),js)+text+payload
assert digest()==before
target.write_bytes(content)
(out/'bonnie-model.js').write_text('window.BONNIE_GLB="'+base64.b64encode(content).decode('ascii')+'";\n',encoding='utf8')
meta.update(glb=target.name,glbSHA256=hashlib.sha256(content).hexdigest())
(out/'来源.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf8')
tmp.unlink()
print("Created",target,"bytes",target.stat().st_size,"channels",counts,"source SHA-256",before,flush=True)
