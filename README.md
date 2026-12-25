# K哥导演台

DeepSeek Harness（DSH）里的 AI 短剧一条龙导演台：从标题和大致内容出发，完成剧本 → 角色与音色库 → 分镜 → 本地 MiniMax-H3 逐镜生成 → 配乐/字幕 → 成片合成。

> 状态：**内测版（v0.2.0）**。宿主为 DSH Desktop `0.3.0-rc.x`，本地需要 Windows x64 与 NVIDIA 显卡（H3/tela、Krea 2、ACE-Step 均在本机推理）。

## 功能

- **快速生成（Quick Studio）**：面板第一页。不用新建项目，写一句提示词直接在本机生成**视频 / 图片 / 音乐**；结果自动出现在「最近作品」，生成中实时显示已用时与预计耗时、可点「停止生成」中止任务，完成后标出总耗时；每条历史作品支持一键复制完整提示词、播放、下载或删除（删除会一并移除本机视频/图片/音乐文件）。视频走 MiniMax-H3（tela），支持 **文生视频 / 图生视频 / 多主体 / 音生视频** 四种创作模式，画质可选快速出片 / 高清 / **超清 1080P**；图片走 Krea 2 Turbo（ComfyUI），音乐走 ACE-Step 1.5（ComfyUI）；与正式项目共用显存串行保护。
- **对话式制作**：`drama_*` 工具 + `drama-director` 技能，覆盖立项、因果大纲、剧本、角色/资产卡、分镜、批量渲染、整集配乐、合成。
- **剧本与分镜手艺**：编剧风格预设（怀德/科恩/唐恩/高德曼/塞林）与导演语法预设（希区柯克/库布里克/黑泽明/斯科塞斯/斯皮尔伯格），自带因果、镜头、连续性 lint。
- **K哥导演台面板**：DSH 侧边栏「K哥导演台」，管理项目、角色、音色、分镜镜头与成片交付。界面使用 OpenFilm 暗色舞台视觉：近黑背景、暖白文字、单一薄荷强调色。
- **套件管家**：体检本机环境，并在缺件时**一键下载/校验/安装/配置**：

| 组件 | 一键安装 | 说明 |
|---|---|---|
| h3-studio 编排器 | ✅ 随插件提供并释放 | 约 292KB 纯 Node.js 源码，需要 Node.js 18+ 在 PATH 中 |
| tela v0.5.26 | ✅ 官方 Windows CUDA 12.8 包（约 583MB） | 下载到 `%LOCALAPPDATA%\tela`；模型权重另行下载 |
| ComfyUI v0.50.0 NVIDIA 便携版 | ✅ 官方包（约 1.88GB） | 自动下载官方校验值、解压并绑定内置 Python |
| Breeze TTS 2 | ✅ 程序 + Q8_0 权重（约 3.7GB） | **权重为非商用许可，见下方许可说明** |
| ffmpeg / ffprobe | ✅ gyan.dev release essentials（约 114MB） | 实时读取官网 SHA-256 校验，装后插件优先使用套件版本 |
| Krea 2 模型包 | ✅ 4 个权重（约 19.5GB） | 下载到 ComfyUI `models/`，Range 续传、大小校验 |

模型权重不放进插件仓库；下载前会校验大小，下载后做 SHA-256（滚动版本实时取官网校验值）。

## 环境要求

- Windows x64 + DSH Desktop（开发验证版本：`0.3.0-rc.3`）
- Node.js 18+（h3-studio 子进程需要；插件本身零 npm 依赖）
- 推荐 NVIDIA RTX 3060 12GB 或以上；8GB 显卡可运行部分流程但会限制分辨率/模型档位
- 磁盘：H3 模型约 43–77GB（tela，视量化档位）；Krea 2 约 19.5GB；Breeze TTS 约 3.7GB；ComfyUI/tela/ffmpeg 程序约 2.6GB
- 安装 h3-studio 编排器后，H3 模型可通过其内置下载器或 `tela pull ref2va` 拉取

## 安装

当前为 GitHub 源码分发，未上架 DSH 插件市场：

1. 下载本仓库（或 Releases 中的 zip）并解压到纯英文目录，例如 `D:\KGeDirector-plugin`。
2. 在 DSH 的 **插件 → 添加插件** 选择该目录；或让助手用插件管理器把该目录作为本地 bundle 安装。
3. 重新加载 DSH，侧边栏会出现 **K哥导演台**。
4. 打开面板 → **套件管家** → 按提示一键安装缺失组件；安装完成后回到导演台创建项目。
5. 如果使用旧版 DSH，请确认其支持 `0.3.0-rc.2` 以上的插件 API。

数据默认保存在 `%PUBLIC%\KGeDirector`（即 `C:\Users\Public\KGeDirector`；项目、音色库、输出、引擎、工具与模型）。选择 `Public` 是为了确保默认路径始终为纯 ASCII，避免 H3/tela 在中文用户名目录下崩溃。插件配置也可在 DSH profile 中通过 config 覆盖 `h3StudioDir`、`projectsRoot`、`voicesRoot`、`outputsRoot`、`breezeDir`、`comfyDir`、`comfyPython`、`comfyUrl`、`kitRoot`、`ffmpegPath`、`telaExe`、`indexTtsDir`。

## 套件管家接口

- `GET /drama-director/kit`：体检
- `POST /drama-director/kit/install`：`{"component":"h3-studio"}`、`"tela"`、`"comfyui"`、`"breeze-tts"`、`"ffmpeg"`、`"krea2-models"`
- `POST /drama-director/kit/cancel`：取消当前下载/安装任务

> 一键安装 tela/ComfyUI/Breeze 的真实大包下载逻辑已实现并通过小文件/模拟包验证；由于开发机已预装这些组件，发布前仍建议在**干净 Windows 环境**完整跑一遍空环境安装验收。

## 许可与第三方组件

- 本仓库自有代码（`index.js`、`client.js`、`lib/`、`skills/`、`docs/`、`engine-bundles/h3-studio/`）采用 [MIT License](LICENSE)。
- **本仓库不包含模型权重或第三方引擎二进制**。套件管家只是从官方地址下载，用户需自行遵守各自许可：
  - MiniMax-H3 模型：MiniMax-H3 Community License
  - Krea 2 模型与 LoRA：Krea 2 Community License（有营收门槛、内容与披露条款，不保证商用授权）
  - Breeze TTS 2 权重：**BreezeBlue Research and Non-Commercial License（非商用）**；程序为 Apache-2.0。商用请另行取得授权或更换 TTS。
  - tela：BSL 1.1（以官方 LICENSE 为准）
  - ComfyUI：GPL-3.0；ffmpeg gyan 构建：GPL 系（独立进程调用，仅自动下载官方包，未修改）
  - ACE-Step 1.5：Apache-2.0（模型经 ComfyUI 加载）
  - h3-studio 编排器：本仓库内置源码（MIT）
- 更详细的参考来源见 `skills/drama-director/references/ATTRIBUTION.md` 与 `THIRD_PARTY_NOTICES.md`。

## 已知限制

- 快速生成视频支持文生视频、图生视频（上传首帧）、多主体（1–4 张主体参考图）、音生视频（上传音频驱动口型/节奏，可选参考图）；单次仅保留一个运行中任务。
- MV 工作台、漫剧自动化、全局资产库是下一阶段（当前 MV 仍在正式项目流程中，已实测可出片）。
- IndexTTS 2 暂未接入（可选增强，将在后续版本支持多 TTS 后端）。
- H3 模型权重不在自动安装清单中，需在 h3-studio 内下载或运行 `tela pull ref2va`。
- 需要联网下载；国内访问 GitHub/Hugging Face 的速度取决于网络环境。
- 当前版本为内测，接口与配置可能变动。

## 后续计划

- H3 模型权重一键拉取（接入 tela 配方与进度显示）
- 快速生成：参考图/首尾帧、历史管理、转正式项目
- MV 工作台（自动拆段/歌词对齐/模板）与漫剧自动化向导、全局资产库
- 自动更新（发布源清单、版本比较、校验与回滚）
- IndexTTS2 / CosyVoice 等 TTS 多后端
- 干净机器端到端验收、GitHub Releases 自动构建

## 文档

- [docs/DETAIL.md](docs/DETAIL.md)：架构、工具与流程细节
- 开发答疑 / 更新：关注 B 站 **K哥讲AI**

## 作者

- B站：K哥讲AI
- 微信：qformatq
