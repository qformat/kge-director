# 一条过 · H3 导演台 · 实现说明

## 定位

DeepSeek Harness（DSH）的本地短剧制作插件，英文显示名 H3 Director，中文名「一条过 · H3 导演台」，作者 B站「K哥讲AI」。用户通过侧边栏「一条过 · H3 导演台」或 `drama_*` 工具完成剧本、角色、分镜、视频生成与成片；本机推理引擎由套件管家安装和管理，通过 HTTP 或命令行调用。

## 模块

| 文件 | 说明 |
|---|---|
| `index.js` | DSH 工具注册、同源 HTTP 路由（`/drama-director/*`）、项目流水线、渲染队列、TTS/配乐/合成、快速生成任务 |
| `client.js` | DSH 面板；包含快速生成、导演台·项目、套件管家及项目子标签 |
| `lib/store.mjs` | 项目、分镜、角色、音色库与状态存储（JSON） |
| `lib/h3.mjs` | h3-studio HTTP 桥、提示词与连续性检查、时长估算 |
| `lib/group.mjs` | 多镜分组、切点与节奏检查 |
| `lib/script.mjs` | 因果大纲、剧本检查与 Markdown 输出 |
| `lib/promptcraft.mjs` | 提示词可执行性检查 |
| `lib/image.mjs` | ComfyUI Krea 2 文生图/资产卡工作流，ComfyClient |
| `lib/music.mjs` | ACE-Step 1.5（ComfyUI）配乐 |
| `lib/tts.mjs` | Breeze TTS 2 CLI 桥（CPU 默认、Vulkan 可选） |
| `lib/media.mjs` | ffmpeg/ffprobe 切片、抽帧、字幕与合成；支持 `KGE_FFMPEG` / `KGE_FFPROBE` |
| `lib/kit.mjs` | 套件管家：运行环境检查、下载、校验、解压与安装任务状态 |
| `engine-bundles/h3-studio/` | 随插件分发的 h3-studio 编排服务（Node.js，无 npm 依赖） |
| `skills/drama-director/` | 导演工作流技能与参考手册 |

## 项目流程

`立项(concept) → 剧本(script) → 角色(cast) → 分镜(storyboard) → 生成(render) → 合成(assemble) → 完成(done)`

- 每个项目在 `projectsRoot` 下维护项目 JSON、`outline.md`、`script.md`、`characters.md`、`storyboard.md`、`episodes/`、`assets/`、`audio/` 等。
- 支持单集、多集分批（`episodes`、`episodeOffset`、`next_batch`）。
- 正式项目渲染复用 H3 队列和串行显存保护。

## 快速生成

- 面板顶层模式导航：`快速生成 / 导演台 · 项目 / 套件管家`。
- 前端 `QuickPanel` 提供视频、图片、音乐三种类型；各类型的提示词草稿分别保留。
- 后端接口：
  - `GET /drama-director/quick/jobs`：返回最近 24 条作品及运行状态。
  - `POST /drama-director/quick/generate {kind,prompt,...}`：创建任务。
  - `POST /drama-director/quick/cancel {id}`：停止运行中或排队中的任务。
  - `POST /drama-director/quick/delete {id}`：删除非运行中的任务记录及其本地产物。
  - `POST /drama-director/quick/upload {kind,name,dataUrl}`：上传参考图片或音频（单文件上限 25 MB）。
- 任务记录：`<outputsRoot>/quick/jobs.json`；产物：`<outputsRoot>/quick/<id>.mp4 | .png | .flac`；上传素材：`<outputsRoot>/quick/uploads/`。参考文件必须位于快速生成目录内。
- 视频模式（MiniMax-H3 / tela）：
  - 文生视频（T2VA）：自然语言提示词包装为 T2VA 结构，经 `H3Bridge.buildSpec()` 调用 h3-studio。
  - 图生视频（FL2VA）：上传首帧图片。
  - 多主体（Ref2VA）：上传 1–4 张主体参考图，自动生成主体定义。
  - 音生视频（Ref2VA）：上传音频作为音频参考 `<Audio 1>`，可选 1–2 张参考图片。
  - 画质：draft / hd / uhd（超清 1080P）。尺寸与正式项目 UHD 档一致：16:9 为 1920×1088，9:16 为 1152×2048，1:1 为 1440×1440。
  - 以上四种视频模式均由本机 H3 执行；提交时若 h3-studio 未运行，`H3Bridge.run()` 会通过 `ensure()` 自动启动。
- 图片：Krea 2 Turbo（ComfyUI），4 步，1:1 / 3:4 / 4:3 / 16:9。
- 音乐：ACE-Step 1.5（ComfyUI），10–60 秒，可设置 BPM 与歌词。
- 计时与状态：运行中每秒刷新已用时；视频按预估耗时显示进度条，无预估的类型显示不确定进度；完成后展示总耗时。
- 停止：视频调用 H3 `/api/run/:id/cancel`；图片/音乐调用 ComfyUI `/interrupt`。取消后状态为 `cancelled`，不保留产物，可删除。
- 队列：同一时间仅允许一个快速任务；提交前检查 H3 运行状态、ComfyUI 队列、ACE 配乐状态与 Breeze Vulkan 显存占用。
- 复用：最近作品卡片提供「复制提示词」；已生成的图片可进入图生视频（作为首帧），已生成的音乐可进入音生视频（作为输入音频）。

## 套件管家

- 状态：`GET /drama-director/kit` 返回各组件的 `status(ready/missing/partial)`、路径、说明与可执行动作。
- 安装：`POST /drama-director/kit/install {component}` 支持 `h3-studio`、`tela`、`comfyui`、`breeze-tts`、`ffmpeg`、`krea2-models`。
- 取消：`POST /drama-director/kit/cancel`。
- 默认根目录：`%PUBLIC%\KGeDirector`（Windows 下为 `C:\Users\Public\KGeDirector`），可用 `kitRoot` 覆盖。
  - `engines/h3-studio`、`engines/ComfyUI_windows_portable`、`engines/breeze-tts`
  - `tools/ffmpeg/bin`、`downloads/`
  - tela 安装到 `%LOCALAPPDATA%\tela`
- 加载时自动识别套件目录中已安装的引擎并更新运行配置；并前置 ffmpeg 的搜索路径。
- 安装完成后在进程内更新已创建的 `H3Bridge`、`ComfyClient`、`BreezeTts` 路径，无需重启 DSH。
- 下载流支持 Range 续传、进度记录、完成大小校验与 SHA-256 校验（视来源而定）。

### 组件来源

| 组件 | 来源 | 校验 |
|---|---|---|
| h3-studio | 插件内置源码 `engine-bundles/h3-studio` | 复制后检查 `server.mjs` |
| tela v0.5.26 | `https://github.com/sfumato-ai/tela/releases/download/v0.5.26/tela-windows-x86_64-cu128.zip` | 大小 + SHA-256 |
| ComfyUI v0.50.0 NVIDIA | `https://github.com/Comfy-Org/ComfyUI/releases/download/v0.50.0/ComfyUI_windows_portable_nvidia.7z` | 大小 + SHA-256；缺少 7-Zip 时下载官方 `7zr.exe` |
| ffmpeg | `https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip` | 实时读取官网 `.sha256` 与 Content-Length |
| Breeze TTS 2 | GitHub `HoppouAI/Breeze-TTS-2.cpp` v0.1.6 Windows 程序 + `hf-mirror` Q8_0 权重 | 大小 + SHA-256 |
| Krea 2 模型 | `hf-mirror`：底模、FP8 文本编码器、VAE、ComfyUI 4-step LoRA | 大小校验 |

## 本地引擎说明

- **H3 / tela**：h3-studio 负责队列与调用 tela；模型不随插件分发。H3 模型路径可通过 h3-studio 设置或 `H3_MODEL_DIR` 配置。
- **Krea 2**：调用 ComfyUI 内部 API（`/prompt`、`/history`、`/view`），不打开 WebUI；模型路径遵循 ComfyUI 的 `extra_model_paths.yaml`。
- **ACE-Step 配乐**：经 ComfyUI 工作流，需要本机已配置对应模型。
- **Breeze TTS**：CPU 默认（可与 H3 并行）；Vulkan 模式占用显存，需与 H3 串行。
- **IndexTTS 2**：尚未接入。

## 数据与许可

- 默认数据与套件根目录：`%PUBLIC%\KGeDirector`；项目输出在 `outputsRoot/quick/` 与 `outputsRoot/drama/` 等。
- 自有代码：MIT License。
- 第三方组件与模型：遵循各自许可，详见仓库根目录 `THIRD_PARTY_NOTICES.md`。

## 一键安装包（0.4.0）

- installer/KGeInstaller.cs 为 .NET Framework 4.x WinForms 安装器源码；编译只需 Windows 自带 csc，无额外依赖。
- 安装器内嵌当前版本插件 zip；复制到 %LOCALAPPDATA%\\KGeDirector\\plugin，修改 DSH desktop profile 的 package.json 增加 dsh-tela-h3-director 依赖与 bundle，并建 node_modules 的 junction；从 v0.3.0 的 @local/drama-director 会自动迁移并移除旧依赖/旧链接。原 package.json 自动备份为 package.json.kge-backup-*。
- 已验证：临时 profile 上全新安装、从 v0.3.0 迁移、重复安装幂等、含空格路径均成功。
