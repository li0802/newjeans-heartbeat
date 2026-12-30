"""Build the self-contained offline demo from the same HTML, scripts and assets."""
import base64
import json
import re
import shutil
import sys
from ui_common import ROOT, APP, SINGLE

MIME = {".jpg":"image/jpeg", ".png":"image/png", ".mp3":"audio/mpeg", ".ttf":"font/ttf"}

def read(name):
    return (ROOT / name).read_text(encoding="utf-8")

def build():
    # 无 Web Audio 的浏览器通过本地文件或 HTTP 播放，保持和单文件内嵌声效一致。
    sound_dir=ROOT/'assets/sounds'
    sound_dir.mkdir(exist_ok=True)
    for name in ['ui-tap','heart-pop']:
        wav=base64.b64decode(read(f'assets/{name}.js').split('"')[1],validate=True)
        assert wav[:4]==b'RIFF' and wav[8:12]==b'WAVE'
        out=sound_dir/(name+'.wav')
        if not out.exists() or out.read_bytes()!=wav:out.write_bytes(wav)
    files = {}
    lazy = []
    for f in sorted((ROOT / "assets").rglob("*")):
        if not f.is_file() or f.suffix.lower() not in MIME:
            continue
        key = f.relative_to(ROOT).as_posix()
        if f.parent.name=='tracks' and f.suffix=='.mp3':
            lazy.append(('audio-'+f.stem,f))
            continue
        files[key] = [MIME[f.suffix.lower()], base64.b64encode(f.read_bytes()).decode("ascii")]
    sheet = read("ui.css")
    for path in re.findall(r'url\("(assets/[^"]+)"\)', sheet):
        assert path in files, path
    loader = """<script>
    (() => {
      const payload = __BUNDLE__;
      const res = window.HOP_RES = Object.create(null);
      for(const [path,[type,data]] of Object.entries(payload)){
        const binary=atob(data), bytes=new Uint8Array(binary.length);
        for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
        res[path]=URL.createObjectURL(new Blob([bytes], {type}));
      }
      const mark=document.createElement('link');
      mark.rel='icon';mark.href=res['assets/roles/hop-icon.png'];document.head.appendChild(mark);
      const css=document.createElement('style');
      css.textContent=__SHEET__.replace(/assets\\/[\\w-]+\\/[\\w.-]+/g, path=>res[path]||path);
      document.head.appendChild(css);
      document.currentScript.remove();
    })();
    </script>"""
    loader = loader.replace("__BUNDLE__", json.dumps(files, separators=(",",":")))
    loader = loader.replace("__SHEET__", json.dumps(sheet, ensure_ascii=False))
    html = re.sub(r'  <link rel="(?:icon|preload|apple-touch-icon)" [^>]+>\n', '', APP.read_text(encoding="utf-8"))
    html = re.sub(r'  <script>\n    if\(location\.protocol===.*?</script>\n', '', html, count=1, flags=re.S)
    html = html.replace('<link rel="stylesheet" href="ui.css">', loader)
    for f in ["tracks.js","library.js","tools/fitting/BunnyMesh.min.js","assets/models/bonnie-model.js","character.js","showroom.js","screen-mode.js","pulse-data.js","assets/heart-pop.js","assets/ui-tap.js","feedback.js","stage.js","app.js"]:
        html = html.replace(f'<script src="{f}"></script>', '<script>\n'+read(f)+'\n</script>')
    license_text = read("assets/fonts/OFL-NotoSansSC.txt")+"\n"+read("tools/fitting/THREE-LICENSE.txt")
    html = html.replace('</head>', '<script type="text/plain" id="font-license">\n'+license_text+'</script>\n</head>')
    assert '<script src=' not in html and '<link rel="stylesheet"' not in html
    # 资源按条目存放，不让浏览器编译数百 MB 的脚本或在首页同时解码所有曲目。
    lazy.extend(('model-'+f.stem.lower(),f) for f in sorted((ROOT/'assets/models').glob('*.glb')) if f.stem!='邦尼子')
    assert len(lazy)==45
    head,tail=html.split('</body>')
    with SINGLE.open('w',encoding='utf-8') as out:
        # 正文内的 app.js 可能先于后面的数据块运行，故将资源置于脚本之前。
        first,rest=head.split('<script>\nconst MusicPack',1)
        out.write(first)
        for key,path in lazy:
            out.write(f'<script type="application/octet-stream" id="{key}">')
            out.write(base64.b64encode(path.read_bytes()).decode('ascii'))
            out.write('</script>\n')
        out.write('<script>\nconst MusicPack'+rest+'</body>'+tail)
    print(SINGLE.name, len(files), "assets,", round(SINGLE.stat().st_size/1024**2,2), "MiB")

if __name__ == "__main__":
    build()
    if '--ios-copy' in sys.argv:
        # 旧的文件预览器可能按文件名缓存 HTML，给已经收过旧版的手机一个新文件名。
        copy=ROOT/'心跳节拍-iOS全屏版.html'
        shutil.copyfile(SINGLE,copy)
        print(copy.name,copy.stat().st_size,'bytes')
