# K哥导演台

DeepSeek Harness（DSH）的 AI 短剧制作插件：从标题和故事梗概出发，完成剧本、角色与音色库、分镜、MiniMax-H3 视频生成、配乐与成片合成；内置套件管家，用于检查运行环境并安装缺失组件。

> 状态：内测版。宿主为 DSH Desktop `0.3.0-rc.x`。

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
- Node.js 18 或更新版本（h3-studio 需要）
- NVIDIA 显卡：显存容量决定可用画质与生成速度；建议 12 GB 及以上，8 GB 可使用部分模型与快速档位
- 磁盘空间：视安装的组件和模型档位而定，建议预留 100 GB 以上

## 安装

当前通过 GitHub 源码分发，未上架 DSH 插件市场：

1. 下载本仓库或 Releases 中的版本，解压到纯英文目录（例如 `D:\KGeDirector-plugin`）。
2. 在 DSH 的「插件 → 添加插件」中选择该目录，或通过插件管理器将目录作为本地 bundle 安装。
3. 重新加载 DSH 后，侧边栏会出现「K哥导演台」。
4. 打开面板进入「套件管家」，按提示安装缺失组件和模型。

插件自身无 npm 依赖；第三方引擎与模型不随仓库分发，由套件管家按需从官方地址下载，或由用户自行安装。

## 配置

默认数据与套件目录为 `C:\Users\Public\KGeDirector`（`%PUBLIC%\KGeDirector`），以保持路径为纯 ASCII。可在 DSH 插件配置中覆盖：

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

接口：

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

## 第三方组件与许可

本仓库自有代码采用 MIT License。第三方引擎与模型遵循各自许可，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。模型权重与第三方引擎二进制不包含在本仓库中。

特别提示：Breeze TTS 2 权重为非商用许可；将其用于商业用途前需自行取得授权或更换其他配音后端。

## 作者

- B站：K哥讲AI
- 微信：qformatq
