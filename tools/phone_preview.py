"""按需启动的同一 Wi-Fi 试玩页。--check 只监听本机，离开进程即停止。"""
from ui_common import ROOT,SOURCE,READY
from pathlib import Path
from tempfile import TemporaryDirectory
from ipaddress import ip_address,ip_network
import asyncio,base64,io,re,secrets,socket,subprocess,sys,webbrowser
from aiohttp import web
import qrcode

PRIVATE=[ip_network(cidr) for cidr in ('192.168.0.0/16','10.0.0.0/8','172.16.0.0/12')]

def private_addresses(values):
    result=[]
    for value in values:
        try:addr=ip_address(value.strip())
        except ValueError:continue
        if any(addr in block for block in PRIVATE) and str(addr) not in result:result.append(str(addr))
    return result

def addresses():
    # VPN 或虚拟网卡可能接管主机名解析，直接读取已连接的物理网卡地址。
    if sys.platform=='win32':
        query=("Get-NetAdapter -Physical | Where-Object Status -eq 'Up' | "
               "Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred | "
               "Select-Object -ExpandProperty IPAddress")
        try:
            result=subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-Command',query],
                                  capture_output=True,timeout=15,creationflags=subprocess.CREATE_NO_WINDOW)
            active=private_addresses(result.stdout.decode('ascii','ignore').splitlines())
            if active:return active
        except (OSError,subprocess.TimeoutExpired):pass
    try:
        return private_addresses(entry[-1][0] for entry in socket.getaddrinfo(socket.gethostname(),None,socket.AF_INET))
    except OSError:return []

def files():
    keys=set(SOURCE+['tools/fitting/BunnyMesh.min.js','assets/fonts/HopUI.ttf','assets/fonts/HopStrong.ttf',
                     'assets/sounds/ui-tap.wav','assets/sounds/heart-pop.wav'])
    for folder,suffixes in [('art',['.png','.jpg']),('models',['.js']),('roles',['.png','.jpg']),('tracks',['.mp3','.jpg'])]:
        for path in (ROOT/'assets'/folder).iterdir():
            if path.suffix.lower() in suffixes and path.is_file():
                keys.add(path.relative_to(ROOT).as_posix())
    paths={k:(ROOT/k).resolve() for k in keys}
    assert all(p.is_file() and p.is_relative_to(ROOT) for p in paths.values())
    return paths

def page(url):
    png=io.BytesIO()
    qr=qrcode.QRCode(box_size=9,border=4)
    qr.add_data(url);qr.make(fit=True);qr.make_image(fill_color='#121938',back_color='white').save(png,format='PNG')
    data=base64.b64encode(png.getvalue()).decode('ascii')
    title=base64.b64encode((ROOT/'assets/art/logo.png').read_bytes()).decode('ascii')
    return f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>心跳节拍 · 手机试玩</title>
    <style>*{{box-sizing:border-box}}body{{margin:0;background:radial-gradient(#ffffffb0 1px,transparent 1.5px) 0 0 /14px 14px,
    linear-gradient(160deg,#8bd7ff,#e4e0ff,#ffcae8);display:grid;min-height:100vh;place-items:center;padding:22px;color:#17214c;
    font:700 16px/1.55 "Microsoft YaHei UI",sans-serif;text-align:center}}main{{width:min(480px,98vw);padding:18px 22px 22px;border-radius:36px;
    border:2px solid;background:#ffffffeb;box-shadow:0 5px #17214c,0 10px 50px #3c326326,inset 0 0 0 4px white}}
    .logo{{width:202px}}h1{{font-size:25px;letter-spacing:2px;margin:0 0 5px}}p{{margin:4px auto}}
    .code{{display:block;width:min(310px,100%);border:2px solid #17214c;border-radius:24px;margin:16px auto;image-rendering:pixelated}}
    a{{display:inline-block;font:700 13px/1.4 monospace;color:#374d86;overflow-wrap:anywhere}}small{{display:block;font-size:13px;
    margin:13px 0 0;background:linear-gradient(100deg,#e1f7ff,#ffe3f4);border-radius:16px;padding:10px}}</style></head>
    <body><main><img class="logo" alt="NewJeans" src="data:image/png;base64,{title}">
    <h1>心跳节拍 · 手机试玩</h1><p>手机与电脑连接同一 Wi-Fi 后扫码</p>
    <img class="code" alt="本次试玩二维码" src="data:image/png;base64,{data}"><a href="{url}">{url}</a>
    <small>点首页音量键左边的「全屏」即可铺满可用区域。<br>iPhone 可用 Safari 添加到主屏幕后打开。<br>保留电脑命令窗口，关闭该窗口即可停止试玩。</small>
    </main></body></html>"""

def local_id():
    # 主屏幕图标需要跨次启动保留地址。入口标识仅保存在本机，不对外提供这个文件。
    file=ROOT/'.phone-link'
    try:
        token=file.read_text('ascii').strip()
        if len(token)==22 and all(c.isalnum() or c in '-_' for c in token):return token
    except (FileNotFoundError,UnicodeError):pass
    token=secrets.token_urlsafe(16)
    file.write_text(token,encoding='ascii')
    return token

async def serve(host,check=False):
    paths=files()
    token=secrets.token_urlsafe(16) if check else local_id()
    async def asset(request):
        name=request.match_info['name'] or 'index.html'
        path=paths.get(name)
        if not path or request.host!=address:raise web.HTTPNotFound()
        headers={'Referrer-Policy':'no-referrer','Cache-Control':'private, no-cache'}
        if path.suffix=='.webmanifest':
            return web.Response(body=path.read_bytes(),content_type='application/manifest+json',charset='utf-8',headers=headers)
        if path.suffix=='.html':
            headers['Cache-Control']='private, no-store'
            # 地址可长期保存在主屏幕。更新脚本和样式时主动换资源地址，避免复用旧菜单。
            version=str(max(paths[key].stat().st_mtime_ns for key in SOURCE))
            page_text=re.sub(r'((?:src|href)="[^"]+\.(?:css|js))"',r'\1?v='+version+'"',path.read_text('utf-8'))
            return web.Response(text=page_text,content_type='text/html',charset='utf-8',headers=headers)
        return web.FileResponse(path,headers=headers)
    app=web.Application()
    app.router.add_get('/'+token+'/{name:.*}',asset)
    runner=web.AppRunner(app,access_log=None)
    await runner.setup()
    try:
        for port in range(8765,8776):
            address=f'{host}:{port}'
            try:
                await web.TCPSite(runner,host,port).start()
                break
            except OSError:
                if port==8775:raise
        url=f'http://{address}/{token}/'
        with TemporaryDirectory(prefix='heartbeat-qr-') as folder:
            html=Path(folder)/'phone.html'
            html.write_text(page(url),encoding='utf-8')
            if check:
                await verify(url,html)
                return
            print('\n扫码页已生成。在手机上用浏览器打开下面的试玩地址。')
            print(url)
            print('电脑请保留此窗口，按 Ctrl+C 可随时结束。')
            print('若扫码页未自动打开，可在本机打开',html)
            webbrowser.open_new_tab(html.as_uri())
            await asyncio.Event().wait()
    finally:
        await runner.cleanup()

async def verify(url,html):
    from aiohttp import ClientSession
    from playwright.async_api import async_playwright
    from shutil import which
    import os
    async with ClientSession() as session:
        for item in ['','.phone-link','tools/phone_preview.py','assets/models/来源.json','开发说明.md','assets/tracks/来源.json']:
            async with session.get(url+item) as r:
                assert r.status==(200 if not item else 404),(item,r.status)
        async with session.get(url.rsplit('/',2)[0]+'/') as r:assert r.status==404
        async with session.get(url+'app.webmanifest') as r:
            assert r.status==200 and (await r.json(content_type=None))['display']=='standalone'
        async with session.get(url+'assets/tracks/a01t01.mp3',headers={'Range':'bytes=40-99'}) as r:
            assert r.status==206 and len(await r.read())==60
        for name in ('ui-tap','heart-pop'):
            async with session.get(url+'assets/sounds/'+name+'.wav') as r:
                assert r.status==200 and (await r.read())[:4]==b'RIFF'
    async with async_playwright() as pw:
        browserpath=next((p for p in [os.getenv('HOP_BROWSER'),str(Path(os.getenv('PROGRAMFILES',''))/'Google/Chrome/Application/chrome.exe'),str(Path(os.getenv('PROGRAMFILES(X86)',''))/'Microsoft/Edge/Application/msedge.exe'),which('chromium')] if p and Path(p).is_file()),None)
        b=await pw.chromium.launch(headless=True,executable_path=browserpath)
        p=await b.new_page(viewport={'width':360,'height':640},is_mobile=True,has_touch=True)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        await p.goto(html.as_uri())
        assert await p.locator('.code').evaluate('async im=>{await im.decode();return im.naturalWidth>200}')
        await p.locator('a').click()
        await p.evaluate(READY)
        assert await p.locator('.home-nav .full-btn').is_visible()
        assert await p.evaluate('''[...document.querySelectorAll('script[src],link[rel="stylesheet"]')].every(el=>(el.src||el.href).includes('?v='))''')
        await p.locator('[data-do="prefs"]').tap()
        await p.locator('#sensitivity').fill('125')
        await p.locator('#guideSize').fill('120')
        await p.locator('.pop .go').tap()
        await p.reload()
        await p.evaluate(READY)
        assert await p.evaluate("prefs.sensitivity===125&&prefs.guideSize===120")
        for op in ['collection','role:1']:
            await p.locator('[data-do="'+op+'"]').tap()
        await p.locator('canvas.avatar').wait_for()
        for op in ['confirm','songs','scenes','venue:sunset','cast','confirm','stage']:
            await p.locator('[data-do="'+op+'"]').tap()
        await p.wait_for_function("active.run.time>.1 && !playerAudio.paused && BonnieActor.mode==='road'")
        assert await p.evaluate("track().env==='sunset' && runner().id==='haerin'")
        assert not errors,errors
        await b.close()
    print('Local QR page, game asset list, MP3 range playback, 3D and phone flow passed.')

if __name__=='__main__':
    try:
        if '--check' in sys.argv:asyncio.run(serve('127.0.0.1',True))
        else:
            print('正在识别这台电脑已连接的 Wi-Fi 和有线网络…',flush=True)
            options=addresses()
            if not options:sys.exit('没有找到局域网地址。请让电脑与手机连接同一个 Wi-Fi 后再打开。')
            chosen=0
            if len(options)>1:
                print('电脑有多个地址，请选与手机同一网络的地址。')
                for index,host in enumerate(options):print(index+1,host)
                selected=input('输入序号后回车，直接回车选择第一个地址。').strip() or '1'
                if not selected.isdecimal() or not 1<=int(selected)<=len(options):sys.exit('序号无效，请重新打开并选择网络。')
                chosen=int(selected)-1
            asyncio.run(serve(options[chosen]))
    except KeyboardInterrupt:print('手机试玩已停止。')

