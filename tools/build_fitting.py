"""Compile the offline local fitting page. No uploaded file is included in the build."""
from pathlib import Path
from ui_common import ROOT, FITTING as PAGE, CUTS as LAYERS
import os,subprocess,base64,json,re,shutil

SOURCE=ROOT/"tools"/"fitting"

def url(path):
    mime={".png":"image/png",".ttf":"font/ttf"}[path.suffix]
    return f"data:{mime};base64,"+base64.b64encode(path.read_bytes()).decode("ascii")

def read(path):
    return path.read_text(encoding="utf-8")

def first(paths):
    return next((Path(p) for p in paths if p and Path(p).is_file()),None)

def compile_three():
    vendor=SOURCE/"BunnyMesh.min.js"
    notice=SOURCE/"THREE-LICENSE.txt"
    if vendor.is_file() and notice.is_file() and vendor.stat().st_mtime >= (SOURCE/"mesh.js").stat().st_mtime:
        return read(vendor),read(notice)
    modules=[ROOT/"node_modules",ROOT.parent/"node_modules",ROOT.parent/"christmas-tree"/"node_modules",ROOT.parent/"lkwg"/"node_modules"]
    modules=[Path(os.environ['HOP_NODE_MODULES'])]+modules if 'HOP_NODE_MODULES' in os.environ else modules
    dist=first([base/"three"/"LICENSE" for base in modules])
    builder=first([os.environ.get("HOP_ESBUILD"),shutil.which("esbuild")]+[base/"@esbuild"/"win32-x64"/"esbuild.exe" for base in modules])
    if not builder or not dist:raise RuntimeError("Use three 0.187.0 and esbuild 0.28.2 to rebuild the optional GLB viewer.")
    env={**os.environ,"NODE_PATH":str(dist.parent.parent)}
    args=[str(builder),str(SOURCE/"mesh.js"),"--bundle","--minify","--platform=browser","--format=iife",
          "--global-name=BunnyMesh","--target=es2021","--legal-comments=inline","--outfile="+str(vendor)]
    subprocess.run(args,cwd=ROOT,check=True,env=env)
    notice.write_text(read(dist),encoding="utf-8")
    return read(vendor),read(notice)

def build():
    bundle,license_text=compile_three()
    frames=json.loads(read(LAYERS/"映射.json"))["roles"]
    for role in frames:
        for key in ["bg","ui"]:
            role[key]=url(LAYERS/role[key])
        pictures=[role["id"]+"-"+key for key in ("front","side","back")]
        role["views"]=[url(ROOT/"assets"/"roles"/(stem+".png")) for stem in pictures]
        role["packedModel"]=base64.b64encode((ROOT/"assets/models"/(role["name"]+".glb")).read_bytes()).decode("ascii")
    fields={"FONT":url(ROOT/"assets/fonts/HopUI.ttf"),"ICON":url(ROOT/"assets/roles/hop-icon.png"),
            "RESOURCES":json.dumps(frames,ensure_ascii=False,separators=(",",":")),
            "MODEL":bundle,"TOOL":read(SOURCE/"preview.js"),
            "LICENSES":license_text+"\n"+read(ROOT/"assets/fonts/OFL-NotoSansSC.txt")}
    html=re.sub(r"__([A-Z]+)__",lambda m:fields[m.group(1)],read(SOURCE/"preview.html"))
    PAGE.write_text(html,encoding="utf-8")
    print(PAGE.name,round(PAGE.stat().st_size/1024**2,2),"MiB")

if __name__=="__main__":
    build()
