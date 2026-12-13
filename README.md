<div align="center">

# ✦ 星枢仓 · HoYoVault

**米哈游 PC 游戏本地资源管理器 —— 看清每 1 GB 去了哪里，安全瘦身，一键补全。**

*A fast, safe local resource manager & official Sophon repairer for HoYoverse PC games.*

[![Release](https://img.shields.io/github/v/release/Ryuz1nc/HoYoVault?style=flat-square&color=FFD43B&labelColor=1E1F23)](https://github.com/Ryuz1nc/HoYoVault/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Ryuz1nc/HoYoVault/total?style=flat-square&color=38C9A4&labelColor=1E1F23)](https://github.com/Ryuz1nc/HoYoVault/releases)
[![License](https://img.shields.io/github/license/Ryuz1nc/HoYoVault?style=flat-square&color=60A5FA&labelColor=1E1F23)](./LICENSE)
![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?style=flat-square&logo=windows&labelColor=1E1F23)
![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&labelColor=1E1F23)
![Rust](https://img.shields.io/badge/Rust-stable-DEA584?style=flat-square&logo=rust&labelColor=1E1F23)

**原神** · **崩坏：星穹铁道** · **绝区零**

[下载最新版](https://github.com/Ryuz1nc/HoYoVault/releases/latest) · [功能特性](#-功能特性) · [安全设计](#️-安全设计) · [本地构建](#️-本地构建) · [English](#-english)

<img src="docs/screenshots/overview.png" alt="HoYoVault 资源总览" width="88%" />

</div>

---

## ✨ 功能特性

<table>
<tr>
<td width="50%" valign="top">

### 📊 资源透视
- 多线程 Rust 引擎，扫描 100+ GB 游戏目录仅需 **百毫秒级**
- 按 **核心资源 / 语音包 / 过场动画 / 热更 / 缓存 / 日志** 精确分类统计
- 目录透视浏览器，逐层查看任意文件夹体积
- 自动识别 HoYoPlay、注册表与常见磁盘中的安装位置

</td>
<td width="50%" valign="top">

### 🧹 安全瘦身
- 清理 **未使用的语音包**（同步清理 `Audio_*_pkg_version` 清单）
- 按账号主角性别一键清理另一性别专属过场动画（空/荧、穹/星、哲/铃）
- 清理历史版本网页缓存、SDK 缓存、崩溃转储与运行日志
- 默认 **移入回收站**，可随时恢复

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🔧 官方 Sophon 校验补全
- 直连 HoYoPlay 官方 Sophon CDN，覆盖 **国服 / B 服 / 国际服**
- 每款游戏可独立切换服务器渠道
- 区分 **必要补全**（运行必备）与 **可选补全**（动画 / 闲置语音等）
- 6 线程并发分块下载 + 流式 ZSTD 解压 + 逐块 MD5 校验

</td>
<td width="50%" valign="top">

### 🎙️ 语音包管理
- 识别 `StreamingAssets` 与 `Persistent` 中的全部语音包（含游戏内下载的）
- **游戏外一键切换默认配音**，无需进入游戏设置
- 切换后自动解锁旧语音包供清理，新默认配音立即受保护

</td>
</tr>
</table>

### 🎨 其他

- **HoYoPlay 启动器风格界面**：无边框窗口、官方实时背景原画与图标、支持 Aero Snap 贴边分屏
- **四语言界面**：简体中文 / 日本語 / 한국어 / English
- **单文件 EXE**：约 10 MB，零外部 DLL，双击即用
- **内置检查更新**：GitHub API 限流时自动回退备用通道

<div align="center">
<img src="docs/screenshots/cleaner.png" alt="HoYoVault 智能清理" width="88%" />
</div>

---

## 🛡️ 安全设计

HoYoVault 的原则是 **宁可少删，绝不误删**。所有删除操作都在 Rust 后端经过多层校验：

| 防护层 | 说明 |
| --- | --- |
| **路径白名单** | 只允许操作当前游戏目录与对应 `AppData\LocalLow` 目录内的文件 |
| **核心保护区** | 游戏主程序、`GameAssembly.dll`、反作弊驱动、`AssetBundles` / `Asb` / `Blocks` 等核心资源硬拦截 |
| **当前配音保护** | 自动读取注册表 / 配置文件识别当前启用配音，禁止删除 |
| **启动资源保护** | 绝区零 `Launch` / `LoginBangumi` / `UI` 视频等启动必需资源不可删除（缺失会导致启动黑屏） |
| **运行时锁定** | 检测到游戏进程运行中时，自动禁用清理与配音切换 |
| **回收站优先** | 默认移入回收站，误操作可随时还原 |

> [!NOTE]
> HoYoVault 只做**本地文件读取分析**、**用户确认后的清理**，以及从**官方公开 CDN** 下载缺失文件。不注入游戏进程、不读写游戏内存、不修改网络数据包、不接触账号信息。

---

## 🚀 快速开始

1. 前往 [Releases](https://github.com/Ryuz1nc/HoYoVault/releases/latest) 下载 `HoYoVault.exe`
2. 双击运行（Windows 10 / 11，系统自带 WebView2 即可，无需安装其他依赖）
3. 程序会自动检测已安装的游戏；也可点击左下角按钮手动添加游戏目录

> [!TIP]
> 首次使用建议先在「资源总览」中选择 **稳健零影响方案**，只清理 100% 不影响游戏的缓存与闲置语音。

---

## 🛠️ 本地构建

**环境要求**：Node.js 20+ · Rust stable · WebView2 Runtime

```bash
git clone https://github.com/Ryuz1nc/HoYoVault.git
cd HoYoVault
npm install
npm run build
cargo build --release --features custom-protocol --manifest-path src-tauri/Cargo.toml
```

产物位于 `src-tauri/target/release/hoyo-vault.exe`。

> [!IMPORTANT]
> 发布构建必须带上 `--features custom-protocol`，否则程序会尝试连接开发服务器 `localhost:1420` 而显示空白页。

开发模式：

```bash
npm run tauri dev
```

### 技术栈

| 层 | 技术 |
| --- | --- |
| 桌面框架 | [Tauri v2](https://tauri.app/) |
| 后端 | Rust · `rayon` 并行扫描 · `reqwest` · `ruzstd` · `winreg` · `trash` |
| 前端 | React 19 · TypeScript · Tailwind CSS v4 · Vite |

### 项目结构

```text
src/                    前端（React）
├─ components/          页面与组件
├─ i18n.tsx             四语言文案
└─ api.ts               Tauri 命令封装
src-tauri/src/          后端（Rust）
├─ detector.rs          游戏安装检测、配音读取与切换
├─ analyzer.rs          资源扫描与分类
├─ cleaner.rs           安全清理与防护校验
├─ sophon.rs            官方 Sophon 清单解析与补全下载
└─ updater.rs           检查更新
```

---

## 🤝 参与贡献

欢迎提交 Issue 与 Pull Request！

- 发现误判或被错误标记为可清理的文件，请在 Issue 中附上**相对路径**与游戏版本
- 新增清理规则时，请同步在 `cleaner.rs` 中补充对应防护与单元测试

---

## 📄 许可证与声明

本项目基于 [MIT License](./LICENSE) 开源。

> [!WARNING]
> 本项目为**非官方**第三方工具，与 miHoYo / HoYoverse / 米哈游 **无任何隶属或合作关系**。
> 「原神」「崩坏：星穹铁道」「绝区零」及相关名称、图标、美术素材的版权归其各自权利人所有；程序界面中显示的游戏图标与背景图均在运行时从官方公开接口实时获取，本仓库不分发任何游戏资源。
> 清理操作存在风险，请在使用前确认所选内容。因使用本工具造成的任何损失，作者不承担责任。

---

## 🌐 English

**HoYoVault** is a high-performance, safety-first local resource manager for **Genshin Impact**, **Honkai: Star Rail**, and **Zenless Zone Zero** on Windows.

- **Analyze** — Rust-powered parallel scanner breaks down 100+ GB installs by category in milliseconds.
- **Clean safely** — Remove unused voice packs, opposite-gender protagonist cutscenes, stale web caches and logs. Core files, the active voice pack and boot-critical assets are hard-locked; deletions go to the Recycle Bin by default.
- **Verify & repair** — Validate against official HoYoPlay Sophon manifests (CN / Bilibili / Global) and re-download only what's missing, split into *Required* and *Optional* repairs.
- **Switch voice language** outside the game.
- **HoYoPlay-style frameless UI**, 4 languages (ZH / JA / KO / EN), single ~10 MB EXE with zero external DLLs.

Download the latest build from [Releases](https://github.com/Ryuz1nc/HoYoVault/releases/latest). Licensed under [MIT](./LICENSE).

*Unofficial tool. Not affiliated with or endorsed by miHoYo / HoYoverse. All game names and assets belong to their respective owners.*

<div align="center">
<br/>
<sub>如果这个工具帮你省下了硬盘空间，欢迎点一个 ⭐ Star</sub>
</div>
