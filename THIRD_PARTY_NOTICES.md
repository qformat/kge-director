# 第三方组件与许可提示

本仓库不打包任何模型权重或第三方引擎二进制。套件管家在用户本机从官方/镜像地址按需下载，并校验官网提供的校验值。以下为安装清单涉及的主要项目；最终以各项目随附的 LICENSE 为准。

| 组件 | 用途 | 下载来源 | 许可提示 |
|---|---|---|---|
| h3-studio 编排器 | H3 工作流 / 队列 | 本仓库 `engine-bundles/h3-studio/` | 随本仓库 MIT |
| tela v0.5.26 | MiniMax-H3 推理 | GitHub `sfumato-ai/tela` Releases | BSL 1.1（以官方 LICENSE 为准） |
| ComfyUI v0.50.0 | Krea 2 / ACE-Step 工作台 | GitHub `Comfy-Org/ComfyUI` Releases | GPL-3.0；本插件仅独立进程通过 HTTP API 调用 |
| 7-Zip `7zr.exe` | 解压 ComfyUI 便携包 | `https://www.7-zip.org/a/7zr.exe` | LGPL / BSD 风格（以 7-Zip 许可为准） |
| Breeze-TTS-2.cpp v0.1.6 | 配音推理程序 | GitHub `HoppouAI/Breeze-TTS-2.cpp` Releases | Apache-2.0 |
| Breeze TTS 2 Q8_0 权重 | 配音模型 | Hugging Face `HoppouAI/Breeze-TTS-2.cpp`（hf-mirror） | **BreezeBlue Research and Non-Commercial License（非商用）** |
| FFmpeg / ffprobe（gyan release essentials） | 切片、抽帧、合成 | `https://www.gyan.dev/ffmpeg/builds/` | GPL 系；独立进程调用，仅自动下载官方包 |
| Krea 2 Turbo 底模 INT8 | Krea 2 文生图 | Hugging Face `Comfy-Org/Krea-2`（hf-mirror） | Krea 2 Community License（含营收门槛、内容与披露条款） |
| Qwen3-VL 4B FP8 文本编码器 | Krea 2 文本条件 | Hugging Face `Comfy-Org/Krea-2`（hf-mirror） | 随 Krea 2 许可；Qwen 相关条款 |
| Qwen-Image VAE | Krea 2 编解码 | Hugging Face `Comfy-Org/Krea-2`（hf-mirror） | 随 Krea 2 许可 |
| Krea2-Turbo 4-step LoRA（ComfyUI 格式） | Krea 2 4 步蒸馏 | Hugging Face `lvladikov/Krea2-Turbo-Distill-4step-LoRA` | 以该仓库模型卡许可为准，使用者自行确认商用条件 |
| ACE-Step 1.5 | 配乐 | 用户本机 ComfyUI 模型目录（本仓库不自动安装该权重） | Apache-2.0（模型页 `Comfy-Org/ace_step_1.5_ComfyUI_files`） |
| MiniMax-H3 权重 | H3 视频生成 | 用户本机或 `tela pull` 下载 | MiniMax-H3 Community License |

## 提示

- Breeze TTS 2 权重为非商用许可。若将本插件用于商业交付，请先自行取得 Breeze 权重商业授权，或改用你有权使用的 TTS 后端。
- 下载或使用 Krea 2、MiniMax-H3 等模型前，请阅读并遵守对应许可（包括营收门槛、内容过滤、AI 生成披露、分发附带许可等要求）。
- 本仓库中的提示词/技能参考文档只包含归纳与引用，来源见 `skills/drama-director/references/ATTRIBUTION.md`；引用材料的知识产权归原作者。
