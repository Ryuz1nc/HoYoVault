# 星枢仓 · HoYoVault

> 高性能、安全、颜值在线的米哈游 PC 本地资源分析、瘦身清理与官方 Sophon 在线补全工具。  
> High-performance local resource analyzer, safe cleaner, and official Sophon online verifier/repairer for HoYoverse PC games.

支持游戏 / Supported Games：
- **原神 (Genshin Impact)**
- **崩坏：星穹铁道 (Honkai: Star Rail)**
- **绝区零 (Zenless Zone Zero)**

---

## 核心特性 / Features

- **HoYoPlay 风格高颜值界面**：同步官方实时版本壁纸、游戏图标与 Logo，融合磨砂炭黑玻璃卡片与米哈游经典明黄胶囊按钮，支持 **简体中文 / 日本語 / 한국어 / English** 四语实时切换。
- **极致性能（Rust + Tauri v2 + Rayon）**：多线程并行索引，扫描 150+ GB 完整游戏目录仅需约 100~200 ms；纯单文件独立 EXE（约 10 MB，零外置 DLL，双击即用）。
- **精准分级安全清理**：
  - 自动读取 `Persistent` 当前启用配音语言，安全清理未使用语音包并同步清理对应 `Audio_*_pkg_version` 清单；
  - 自动区分历史旧版本 `webCaches`（保留最新抽卡/跃迁/调频记录缓存）、`SDKCaches`、运行日志与空残留目录；
  - 精准成对识别双主角过场动画（空/荧、穹/星、哲/铃），支持按账号主角一键瘦身；
  - 底层 Rust 强制锁定核心运行文件与当前语音包，游戏运行中自动锁定清理，默认**移入 Windows 回收站（可随时恢复）**。
- **官方 Sophon 在线校验与补全下载**：
  - 直连 HoYoPlay 官方 Sophon CDN，覆盖 **国服官服 / 国服 B 站服 / 国际服 (Global)** 全部 9 套渠道，每款游戏可独立切换服务器；
  - 智能区分 **必要补全（运行必备核心组件）** 与 **可选补全（过场动画 / 闲置语音 / 扩展音频 / 过往任务资源）**；
  - 6 并发多线程分块下载 + 流式 ZSTD 解压 + 逐块 MD5 校验，精准回补任意单个文件或完整语音包。
- **内置 GitHub Releases 检查更新**：一键检测最新版本并直接下载新版单文件 EXE。

---

## 快速开始 / Quick Start

1. 前往 [Releases](https://github.com/Ryuz1nc/HoYoVault/releases) 下载最新的 `HoYoVault.exe` 单文件程序。
2. 双击直接运行（需 Windows 10/11，系统内置 Edge WebView2 即可，无需安装其他依赖）。
3. 程序将自动检测本机已安装的《原神》《崩坏：星穹铁道》《绝区零》，也可点击左下角按钮手动添加游戏目录。

---

## 本地编译 / Build from Source

```bash
npm install
npm run build
cargo build --release --features custom-protocol --manifest-path src-tauri/Cargo.toml
```

---

## 免责声明 / Disclaimer

本工具仅在本地对游戏目录执行只读分析、用户主动确认的清理操作以及对接官方公开 CDN 的文件补全下载，不修改任何游戏内存、网络封包或账号数据。与 miHoYo / HoYoverse 无官方隶属关系。
