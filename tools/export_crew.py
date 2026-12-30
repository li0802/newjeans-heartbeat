"""后台读取五个指定的工程，仅导出角色。在内存中转换 AO 材质，绝不覆写 .blend。"""
import bpy
from pathlib import Path
import sys, struct, base64, hashlib, json
ROOT=Path(__file__).resolve().parents[1]
out=ROOT/'assets'/'models'
source=Path(sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else r'E:\codex\3d模型')
assert bpy.app.background
members=['Haerin','Minji','Hanni','Danielle','Hyein']
report=[]
for index,name in enumerate(members,1):
    file,=source.glob(f'0{index}_*.blend')
    sha=lambda:hashlib.sha256(file.read_bytes()).hexdigest()
    before=sha()
    bpy.ops.wm.open_mainfile(filepath=str(file),load_ui=False,use_scripts=False)
    s=bpy.context.scene
    rig=s.objects['Rig']
    meshes=[o for o in s.objects if o.parent==rig and o.type=='MESH']
    assert len(meshes)>=10
    print(name,s.render.fps,[(m.frame,m.name) for m in s.timeline_markers],flush=True)
    s.frame_start=1
    s.frame_end=241
    s.frame_set(1)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in [rig,*meshes]:
        ob.hide_set(False)
        ob.select_set(True)
    bpy.context.view_layer.objects.active=rig
    assert len(bpy.context.selected_objects)==1+len(meshes)
    for mat in {m for o in meshes for m in o.data.materials}:
        nodes=mat.node_tree.nodes
        bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
        im=next(n for n in nodes if n.type=='TEX_IMAGE')
        assert im.image and im.image.packed_file
        for slot in ['Base Color','Emission Color']:
            mat.node_tree.links.new(im.outputs['Color'],bs.inputs[slot])
        bs.inputs['Emission Strength'].default_value=.14
        bs.inputs['Metallic'].default_value=0
        bs.inputs['Roughness'].default_value=.85
        bs.inputs['Specular IOR Level'].default_value=.35
        nodes.active=im
    tmp=out/(name+'.glb')
    result=bpy.ops.export_scene.gltf(
        filepath=str(tmp),export_format='GLB',use_selection=True,use_active_scene=True,export_yup=True,
        export_animations=True,export_animation_mode='SCENE',export_frame_range=True,export_anim_slide_to_zero=True,
        export_frame_step=1,export_force_sampling=True,export_morph=True,export_morph_normal=True,export_morph_animation=True,
        export_skins=True,export_materials='EXPORT',export_current_frame=False,export_rest_position_armature=True,
        export_cameras=False,export_lights=False,export_optimize_animation_size=True,export_extras=False)
    assert 'FINISHED' in result and sha()==before
    data=tmp.read_bytes()
    size=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+size]); payload=data[20+size:]
    assert len(doc['meshes'])==len(meshes) and len(doc['skins'])==1 and not doc.get('cameras')
    assert not any("uri" in im for im in doc['buffers']+doc['images'])
    assert all('baseColorTexture' in m['pbrMetallicRoughness'] for m in doc['materials'])
    scene=doc['scenes'][doc.get('scene',0)]
    scene['name']=name
    for i in list(scene['nodes']):
        ob=doc['nodes'][i]
        if ob.get('name')!='Rig':continue
        assert not any(k in ob for k in ('rotation','translation','scale','matrix'))
        for child in list(ob.get('children',[])):
            if 'skin' in doc['nodes'][child]:
                ob['children'].remove(child)
                scene['nodes'].append(child)
        ob['name']=name
    take=dict(name=name+' · 原生表演',samplers=[],channels=[])
    seconds=0
    for a in doc['animations']:
        start=len(take['samplers'])
        take['samplers']+=a['samplers']
        for ch in a['channels']:
            ch['sampler']+=start
            take['channels'].append(ch)
            sampler=take['samplers'][ch['sampler']]
            node=doc['nodes'][ch['target']['node']]
            attr=ch['target']['path']
            t=doc['accessors'][sampler['input']]
            seconds=max(seconds,t['max'][0])
            ac=doc['accessors'][sampler['output']]
            assert ac['componentType']==5126
            width=ac['count']//t['count'] if attr=='weights' else 4 if attr=='rotation' else 3
            v=doc['bufferViews'][ac['bufferView']]
            pos=v.get('byteOffset',0)+ac.get('byteOffset',0)+8
            value=struct.unpack_from('<'+str(width)+'f',payload,pos)
            if attr=='weights':doc['meshes'][node['mesh']]['weights']=value
            else:node[attr]=value
    doc['animations']=[take]
    info=dict(character=name,source=file.name,sourceSHA256=before,blender=bpy.app.version_string,
              bones=len(rig.data.bones),meshes=len(meshes),seconds=seconds,framesPerSecond=s.render.fps,
              triangles=sum(doc['accessors'][p['indices']]['count']//3 for m in doc['meshes'] for p in m['primitives']),
              morphTargets=sum(len(m['primitives'][0].get('targets',[])) for m in doc['meshes']))
    doc['asset']['extras']=info
    text=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    text+=b' '*((-len(text))%4)
    blob=struct.pack('<4sIII4s',b'glTF',2,20+len(text)+len(payload),len(text),b'JSON')+text+payload
    tmp.write_bytes(blob)
    (out/(name+'.js')).write_text('window.CREW_GLB.'+name.lower()+'="'+base64.b64encode(blob).decode('ascii')+'";\n',encoding='utf8')
    info.update(glb=tmp.name,glbSHA256=hashlib.sha256(blob).hexdigest())
    report.append(info)
    print(info,flush=True)
(out/'成员来源.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')

