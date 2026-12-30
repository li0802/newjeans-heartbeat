# NewJeans · 心跳节拍

一款可以离线玩的竖屏 H5 节奏游戏。角色跟随音乐自动起跳，你只需要左右滑动，让蓝点在落地时对准金色区域。游戏有 6 位角色、6 个舞台、12 张专辑的 40 个曲目条目，以及标准、挑战、极限三档难度。

[下载单文件试玩版](https://github.com/li0802/newjeans-heartbeat/releases/tag/offline-v1) · [查看全部界面](UI/预览/全部界面一览.png) · [使用说明](使用说明.md) · [开发说明](开发说明.md)

![从首页、选曲、选角到晴空与雪夜舞台的五个游戏界面](UI/预览/核心界面预览.png)

## 开始试玩

| 使用方式 | 操作 |
| --- | --- |
| 只想试玩 | 在上方下载页的 Assets 中下载 `NewJeans-Heartbeat.html`，用电脑浏览器打开。文件约 266 MiB，已包含音乐和角色。 |
| 已有完整项目 | 克隆仓库或解压源码包，保留目录结构，双击根目录的 [index.html](index.html)。无需启动服务。 |
| 手机扫码 | 手机和电脑连接同一可信 Wi-Fi。电脑安装好下方依赖后，在 Windows 上双击 [手机扫码试玩.cmd](手机扫码试玩.cmd)，扫码后在浏览器中打开，试玩期间保持命令窗口运行。 |

第一次可以点「开始游戏」→「全部曲目」，搜索 **Get Up**，选标准难度，再点「选择角色」→「开始挑战」。这首约 36 秒，适合练习落点。电脑上可用方向键移动，空格暂停或继续，Esc 返回。成绩与设置保存在当前浏览器，换浏览器或访问地址后可能各有一份存档。

## UI 设计资料

下载完整项目后打开 [UI/界面总览.html](UI/界面总览.html)，可以按类别筛选 36 个界面状态、切换尺寸、查看原图和进入试玩。GitHub 上可以直接点下表的图片预览。

| 内容 | 位置 |
| --- | --- |
| 两套设计稿与缩略图 | [1170 × 2532](UI/设计稿/) · [1080 × 1920](UI/设计稿/1080x1920/) |
| 39 个透明控件、选角分层与舞台 HUD | [控件一览](UI/切图/控件一览.png) · [切图目录](UI/切图/) · [坐标映射](UI/切图/映射.json) |
| 手机界面与六人图鉴 | [手机体验](UI/预览/手机体验预览.png) · [角色图鉴](UI/预览/角色图鉴一览.png) · [独立试摆页](UI/角色试摆.html) |
| 试玩录像和动作展示 | [演示视频](UI/演示/) |
| 早期 UI 参考素材 | [UI 目录](UI/) 下的 `全新gemini-ui/`，仅在仓库中保留，打包脚本会跳过它。 |

## 开发与打包

游戏入口在根目录。`app.js` 管理页面与交互，`stage.js` 处理跳跃和判定，`ui.css` 控制布局与动效。[assets/](assets/) 存放运行资源，[tools/](tools/) 存放导出、打包和验证脚本。运行游戏时需保留 `tools/fitting/BunnyMesh.min.js`。

在项目根目录按需执行下列命令。本项目使用 Python 3.11 验证。

```powershell
# 手机扫码需要的依赖
python -m pip install aiohttp qrcode Pillow

# 从现有资源生成离线 HTML，只需 Python 标准库
python -B tools/build.py --ios-copy

# 可选的浏览器回归测试，使用本机 Chrome 或 Edge
python -m pip install playwright
python -B tools/phone_preview.py --check
python -B tools/check_pack.py
python -B tools/check_pack.py --single
```

`tools/build.py` 默认生成 `心跳节拍-单文件试玩.html`。加上 `--ios-copy` 会在根目录额外生成同内容的 `心跳节拍-iOS全屏版.html`，供需要换文件名刷新缓存的设备使用。两个生成文件均由 Git 忽略，下载页只保留一份。

有关设计稿导出、模型来源、曲目分析、完整打包及字体和 Three.js 许可，见[开发说明](开发说明.md)。重新导入模型和音乐需要另备原始 Blender 工程与无损音频。对外分发前请先核对音乐、图像和模型的使用授权。
