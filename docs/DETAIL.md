# K哥导演台 · 实现细节

## 定位

DSH 的对话式短剧导演台插件。用户通过侧边栏「K哥导演台」或对话里的 `drama_*` 工具，把一个标题/想法推进为 AI 短剧成片；本机推理引擎由套件管家安装、管理并通过 HTTP / CLI 调用。

## 模块

| 文件 | 说明 |
|---|---|
| `index.js` | DSH 工具注册、同源 HTTP 路由（`/drama-director/*`）、项目流水线、渲染队列、TTS/配乐/合成调用 |
| `client.js` | 侧边栏面板；React 由 DSH 模块加载器提供；OpenFilm 主题样式内嵌 |
| `lib/store.mjs` | 项目、分镜、演员、音色库、状态 JSON 存储 |
| `lib/h3.mjs` | h3-studio HTTP 桥、提示词与连续性 lint、时长预估 |
| `lib/group.mjs` | 多镜分组、切点、节奏 lint |
| `lib/script.mjs` | 因果大纲、剧本 lint 与 Markdown 输出 |
| `lib/promptcraft.mjs` | 提示词可拍性检查 |
| `lib/image.mjs` | ComfyUI Krea 2 / 资产卡工作流 |
| `lib/music.mjs` | ACE-Step（ComfyUI）配乐 |
| `lib/tts.mjs` | Breeze TTS 2 CLI 桥（CPU 默认、Vulkan 可选）；后续在此抽象 `TtsProvider` |
| `lib/media.mjs` | ffmpeg/ffprobe 切片、抽帧、字幕、合成；支持 `KGE_FFMPEG` / `KGE_FFPROBE` |
| `lib/kit.mjs` | 套件管家：检测、下载、解压、校验、路径回写与安装任务状态 |
| `skills/drama-director/` | 给对话助手的工作流技能与参考手册 |
| `engine-bundles/h3-studio/` | 随插件分发的 h3-studio 编排器（纯 Node.js，无依赖） |

## 项目阶段

`立项(concept) → 剧本(script) → 角色(cast) → 分镜(storyboard) → 生成(render) → 合成(assemble) → 完成(done/演出)`

- 单集：`project.stage` 串行推进；工具会提示当前阶段。
- 多集：`episodes`、`episodeOffset`、`next_batch` 支持分批制作。
- 每个项目在 `projectsRoot` 下有项目 JSON、`outline.md`、`script.md`、`characters.md`、`storyboard.md`、`episodes/`、`audio/`、`cast/`、`refs/` 等。

## 套件管家（一键安装）

- 状态：`GET /drama-director/kit`，返回每个组件的 `status(ready/missing/partial)`、说明、路径、可用动作与当前下载任务。
- 安装：`POST /drama-director/kit/install {component}`，支持 `h3-studio`、`tela`、`comfyui`、`breeze-tts`、`ffmpeg`、`krea2-models`。
- 取消：`POST /drama-director/kit/cancel`。
- 下载器：流式 Range 续传、进度记录、最终大小校验；引擎与权重按需做 SHA-256。滚动构建（ffmpeg）每次从官网读取校验值。
- 安装根目录：`kitRoot`，默认 `%USERPROFILE%\KGeDirector`；各引擎/模型子目录：
  - `engines/h3-studio`
  - `engines/ComfyUI_windows_portable`
  - `engines/breeze-tts`
  - `tools/ffmpeg/bin`
  - `downloads/`（临时下载；成功后清理）
  - tela 安装到 `%LOCALAPPDATA%\tela`
- 重启后自动识别：`index.js` 在加载时把 `kitRoot` 下已安装的引擎路径同步到运行配置，并前置 ffmpeg 的 PATH。
- 安装成功后通过内存回调立即更新已构造的 `H3Bridge` / `ComfyClient` / `BreezeTts`，无需重启 DSH。

### 安装来源

- tela：`https://github.com/sfumato-ai/tela/releases/download/v0.5.26/tela-windows-x86_64-cu128.zip`（SHA-256 固定）。
- ComfyUI：`https://github.com/Comfy-Org/ComfyUI/releases/download/v0.50.0/ComfyUI_windows_portable_nvidia.7z`（SHA-256 固定）；缺少 7-Zip 时下载官方 `7zr.exe` 解压。
- ffmpeg：`https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip`（实时校验）。
- Breeze TTS：程序 v0.1.6 Windows zip（固定 SHA-256）+ `hf-mirror` Q8_0 权重（固定 SHA-256）。
- Krea 2：`hf-mirror` 的 4 个权重（底模、FP8 文本编码器、VAE、ComfyUI 格式 4-step LoRA），Range 续传、大小校验。

## 本地引擎说明

- **H3 / tela**：h3-studio 负责队列与调用 tela；模型不随插件分发。H3 模型路径通过 h3-studio 设置或 `H3_MODEL_DIR` 配置。
- **Krea 2**：ComfyUI 内部 API（`/prompt`、`/history`、`/view`），不打开 WebUI；模型按 ComfyUI `extra_model_paths.yaml` 解析。
- **ACE-Step 配乐**：经 ComfyUI 工作流；需要本机已配置对应模型。
- **Breeze TTS**：CPU 默认（可与 H3 并行）；Vulkan 模式会占显存，需要与 H3 串行。权重为非商用许可。
- **IndexTTS2**：暂未接入，后续计划作为可选 `TtsProvider` sidecar。

## 许可

自有代码 MIT；第三方组件/模型许可见仓库根目录 `THIRD_PARTY_NOTICES.md` 与各项目官方许可。

## 快速生成（Quick Studio，v0.2.0）

- 前端：面板顶部模式导航 `快速生成 / 导演台 · 项目 / 套件管家`；`QuickPanel` 提供视频、图片、音乐三种单次生成表单与结果流。
- 后端：`GET /drama-director/quick/jobs` 返回最近 24 条任务与是否有任务运行；`POST /drama-director/quick/generate {kind,prompt,...}` 启动单次任务。
- 任务记录保存在 `<outputsRoot>/quick/jobs.json`，产物写入 `<outputsRoot>/quick/<id>.mp4|png|flac`；结果通过 `/drama-director/file` 播放/下载。
- 视频：自然语言提示词自动包装为 H3 T2VA 结构，借用 `H3Bridge.buildSpec()` 合成工程参数并调用 h3-studio `/api/run`，跟踪运行进度；当前为文生视频，支持 16:9 / 9:16 / 1:1 与 5/8/10 秒、draft/hd 画质。
- 图片：Krea 2 Turbo 工作流，1:1 / 3:4 / 4:3 / 16:9，4 步，可指定 seed。
- 创作模式（v0.2.1）：视频支持 	2va 文生视频、i2v 图生视频（首帧图 → H3 l2va，firstFrame）、multi 多主体（1–4 张参考图 → H3 ef2va，自动生成六段式主体定义）、udio 音生视频（上传 wav/mp3/m4a/flac/ogg + 可选 1–2 张参考图 → H3 ef2va，音频作为 <Audio 1> forced）。参考文件通过 POST /drama-director/quick/upload（25MB 上限）保存到 quick/uploads/，只允许引用该目录中的文件。
- 音乐：ACE-Step 1.5，10–60 秒，BPM 可调、可填歌词。
- 防冲突：同一时间只允许一个快速任务；提交前检查 H3 正在渲染、ComfyUI 队列、ACE 配乐与 Breeze Vulkan 占显存；完成后释放 ComfyUI 显存。
- 默认数据目录：`%PUBLIC%\KGeDirector`（ASCII 安全）；`kitRoot` 可覆盖。
- 删除：POST /drama-director/quick/delete {id} 删除非运行中的作品记录；只清理位于 quick 输出目录内的产物文件，不碰项目或上传参考图。

- 计时（v0.2.3）：快速生成运行中每秒刷新已用时（mm:ss），视频显示按预估耗时的进度条，无预估的图片/音乐显示流动进度；完成后在作品信息里显示总耗时（分/秒）。

- 停止生成（v0.2.4）：运行中卡片提供「停止生成」；POST /drama-director/quick/cancel {id} 标记取消，视频调用 H3 /api/run/:id/cancel，图片/音乐调用 ComfyUI /interrupt；Job 状态转为 cancelled（不保留产物、可删除），退出码/半成品不会写入历史作品。

- 复制提示词（v0.2.5）：最近作品操作区提供「复制提示词」，沿用完整原始 prompt（不受卡片三行截断影响）写入系统剪贴板，按钮短暂显示「已复制」。

- 超清 1080P（v0.2.6）：快速生成视频新增 quality=uhd，使用项目同款 qualitySize：16:9→1920×1088、9:16→1152×2048、1:1→1440×1440；更慢更吃显存，UI 有风险提示，建议先用 5 秒试跑。

- 文案规范（v0.2.7）：面向所有用户的提示不再写死具体显卡型号/显存容量；套件页、超清画质提示、运行状态与引擎提示统一为面向大众的正式产品文案。

- 作者署名（v0.2.9）：作者 B站「K哥讲AI」与微信 qformatq 移至面板顶部 Header 的品牌区（所有模式第一屏可见），不再放在页脚。
