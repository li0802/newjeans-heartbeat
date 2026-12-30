"""用本机已安装的 Noto Sans SC 制作仅包含界面文字的可变字体。"""
from pathlib import Path
import os,string,re
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib.instancer import instantiateVariableFont
ROOT=Path(__file__).resolve().parents[1]
source=Path(os.environ['WINDIR'])/'Fonts'/'NotoSansSC-VF.ttf'
font=TTFont(source)
charset=set(string.printable+'。・·•，。！？…。；：、（）「」“”—–～，中文')
for f in [*ROOT.glob('*.js'),ROOT/'index.html',ROOT/'ui.css',
          ROOT/'tools'/'gallery-template.html',ROOT/'tools'/'ui_common.py',ROOT/'tools'/'control_sheet.py',
          *[ROOT/'tools'/'fitting'/f for f in ('preview.html','preview.js','mesh.js')]]:
    charset.update(re.findall(r'[\u4e00-\u9fff]',f.read_text(encoding='utf8')))
opts=subset.Options()
opts.hinting=False
sub=subset.Subsetter(options=opts)
sub.populate(text=''.join(sorted(charset)))
sub.subset(font)
for record in font['name'].names:
    value={1:'Hop UI',2:'Regular',4:'Hop UI',6:'HopUI',16:'Hop UI'}.get(record.nameID)
    if value:record.string=value.encode(record.getEncoding())
dest=ROOT/'assets/fonts/HopUI.ttf'
font.save(dest)
# 固定字重用于旧版 WebKit，避免系统把整套可变字体都渲染为极细体。
static=instantiateVariableFont(font,{'wght':825},inplace=False)
for record in static['name'].names:
    value={1:'Hop Strong',2:'Regular',4:'Hop Strong',6:'HopStrong',16:'Hop Strong'}.get(record.nameID)
    if value:record.string=value.encode(record.getEncoding())
static.save(dest.with_name('HopStrong.ttf'))
missing={ch for ch in charset if '\u4e00'<=ch<='\u9fff' and ord(ch) not in font.getBestCmap()}
print('UI font',dest.stat().st_size,'bytes, missing Chinese:',missing)
assert not missing
