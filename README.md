# 一条过 · H3 导演台

**H3 Director** · 本地 AI 短剧导演台 · 基于 Tela × MiniMax H3

> DeepSeek Harness（DSH）的本地 AI 短剧制作插件：从标题和故事梗概出发，完成剧本、角色与音色库、分镜、MiniMax-H3 本地生成、配乐与成片合成；内置套件管家，检查本机运行环境并安装缺失组件。
>
> 作者：B站「K哥讲AI」 · 微信：qformatq · 状态：内测版（DSH Desktop `0.3.0-rc.x`）
>
> v0.4.0 品牌更名：原名「K哥导演台」，现中文名「一条过 · H3 导演台」，英文显示名 **H3 Director**。K哥讲AI 作为作者署名保留。

## 命名

- 中文主品牌：**一条过**；完整产品名：**一条过 · H3 导演台**
- 英文显示名：**H3 Director**
- npm 包 / GitHub 仓库：`dsh-tela-h3-director`
- 副标题：本地 AI 短剧导演台 · 基于 Tela × MiniMax H3
- 作者：B站「K哥讲AI」 · 微信 qformatq

> Tela 与 MiniMax H3 是第三方引擎/模型。本项目是独立第三方插件，不是 Tela 官方产品，也不代表 Tela 或 MiniMax。

## 功能

- **快速生成**：无需创建项目，输入描述即可在本机生成视频、图片或音乐；结果保存在「最近作品」，可预览、下载、复制提示词或删除。
  - 视频：支持文生视频、图生视频、多主体、音生视频四种模式；画质可选快速出片、高清、超清 1080P。
  - 图片：Krea 2 Turbo，支持 1:1、3:4、4:3、16:9。
  - 音乐：ACE-Step 1.5，支持 10–60 秒、BPM 与歌词。
  - 生成中的作品显示已用时与预计耗时，可停止生成；完成后显示总耗时。
  - 已生成的图片和音乐可一键带入视频页：图片作为图生视频首帧，音乐作为音生视频输入音频。
- **项目制作**：提供对话式导演工作流与 `drama_*` 工具，覆盖立项、因果大纲与剧本、角色/资产卡、分镜、批量渲染、配乐/字幕与成片合成。
- **导演台面板**：管理项目、角色与音色、场景与道具、分镜镜头及成片。
- **套件管家**：检查必需组件与模型，并按需下载、校验、安装和配置。

## 运行环境

- Windows x64
- DSH Desktop（开发验证版本 `0.3.0-rc.3`）
- Node.js 20 或更新版本
- NVIDIA 显卡：显存容量决定可用画质与生成速度；建议 12 GB 及以上，8 GB 可使用部分模型与快速档位
- 磁盘空间：视安装的组件和模型档位而定，建议预留 100 GB 以上

## 安装

### 方式一：双击一键安装包（推荐）

1. 下载 [v0.4.0 Release](https://github.com/qformat/dsh-tela-h3-director/releases/latest) 中的 `H3Director-Setup-0.4.0.exe`。
2. 先安装并启动过一次 DeepSeek Harness，然后**双击安装包 → 点「一键安装」**。无需管理员权限，也不需要手动改配置。
3. **完全退出并重新打开 DSH**。左侧出现「一条过 · H3 导演台」→ 打开它 → 顶部「套件管家」→ 按提示安装缺失引擎与模型。

安装器会做三件事：把插件释放到 `%LOCALAPPDATA%\KGeDirector\plugin`（沿用旧版内部目录，避免升级丢配置）；把它登记到 DSH 的 `desktop` profile（自动备份原 `package.json`）；建立 `node_modules\dsh-tela-h3-director` 本地链接。

> 从 v0.3.0 升级时，安装器会自动移除旧的 `@local/drama-director` 依赖和旧链接，保留你的模型、项目和设置。
>
> Windows SmartScreen 可能提示“未知发布者”，因为目前没有代码签名证书：点「更多信息」→「仍要运行」即可。安装器不会下载任何引擎/模型，也不会修改你的项目。
>
> 如安装器提示找不到 DSH 配置：先安装并启动登录一次 DSH Desktop，再重新运行安装包。

安装包只包含插件本体（无需联网下载），不含模型、tela、ComfyUI 等大组件。首次使用时，套件管家会按需下载这些组件。

### 方式二：手动添加插件（源码）

未上架 DSH 插件市场。可以下载本仓库 `main` 分支 ZIP，解压到纯英文目录（例如 `D:\H3Director-plugin`），然后在 DSH 的「插件 → 添加插件」中选择该目录并启用；重启 DSH 后侧边栏出现「一条过 · H3 导演台」。

插件自身无 npm 依赖；第三方引擎与模型不随仓库分发。

### 安装后：第一次必须补的两类东西

- 打开「套件管家」，安装 `h3-studio`、`ffmpeg`、`tela`、`ComfyUI`、`Krea 2 模型包`（以及可选的 Breeze TTS 2）。
- **H3 视频模型权重不在套件管家的一键列表里**：打开 h3-studio 的模型页面，在「模型未就绪」横幅点「下载模型」，选择 tela 那套权重（约 53–77 GB，放纯英文路径）；已有权重的用户直接指向已有目录。

安装器源码在 [installer/KGeInstaller.cs](installer/KGeInstaller.cs)。它只写用户目录和 DSH 的 desktop profile，不碰系统目录。

## 配置

默认数据与套件目录保留历史内部名 `C:\Users\Public\KGeDirector`（`%PUBLIC%\KGeDirector`，仅内部路径，不是对外品牌），以兼容旧数据并保持纯 ASCII。可在 DSH 插件配置中覆盖：

`h3StudioDir`、`projectsRoot`、`voicesRoot`、`outputsRoot`、`breezeDir`、`comfyDir`、`comfyPython`、`comfyUrl`、`kitRoot`、`ffmpegPath`、`telaExe`、`indexTtsDir`。

## 套件管家

| 组件 | 说明 |
|---|---|
| h3-studio | MiniMax-H3 工作流编排服务，随插件提供并自动释放安装 |
| tela v0.5.26 | MiniMax-H3 推理引擎（NVIDIA CUDA 构建） |
| ComfyUI v0.50.0 | Krea 2 图片生成与 ACE-Step 配乐所需的工作台；自动安装 NVIDIA 便携版 |
| Breeze TTS 2 | 可选配音组件（CPU 运行） |
| ffmpeg / ffprobe | 切片、抽帧、音轨处理与成片合成 |
| Krea 2 模型包 | 底模、文本编码器、VAE 与 4-step LoRA，按需下载到 ComfyUI 模型目录 |
| IndexTTS 2 | 可选扩展，当前版本尚未接入 |

接口（内部路径保持 `drama-director` 不变）：

- `GET /drama-director/kit`：检查运行环境与组件状态
- `POST /drama-director/kit/install`：`{"component":"h3-studio" | "tela" | "comfyui" | "breeze-tts" | "ffmpeg" | "krea2-models"}`
- `POST /drama-director/kit/cancel`：取消当前下载或安装任务

## 接口（快速生成）

- `GET /drama-director/quick/jobs`：最近作品与运行状态
- `POST /drama-director/quick/generate`：创建单次生成任务
- `POST /drama-director/quick/cancel`：停止任务
- `POST /drama-director/quick/delete`：删除记录及其本机产物
- `POST /drama-director/quick/upload`：上传参考图或音频素材

## 已知限制

- IndexTTS 2 尚未接入。
- H3/tela 模型权重需通过 h3-studio 或 `tela pull ref2va` 获取，不包含在套件安装包内。
- 高清/超清画质或参考视频模式对显存与生成时间要求更高；具体可用档位取决于本机显卡与驱动。
- 内置剧本文本与部分组件说明中「导演台」是品类词；产品对外名称为「一条过 · H3 导演台」/ H3 Director。

## 第三方组件与许可

本仓库自有代码采用 MIT License。第三方引擎与模型遵循各自许可，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。模型权重与第三方引擎二进制不包含在本仓库中。

特别提示：Breeze TTS 2 权重为非商用许可；将其用于商业用途前需自行取得授权或更换其他配音后端。

## 作者

- B站：K哥讲AI
- 微信：qformatq
- GitHub：https://github.com/qformat/dsh-tela-h3-director
