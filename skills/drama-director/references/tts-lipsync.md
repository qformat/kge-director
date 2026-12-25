# TTS 配音 → H3 对口型（数字人路线）

## 为什么需要这条路线

H3 的 `timbre` 路线（`<Audio N>` reference + `<d>` 新台词）让模型**自己说**新台词：音色像参考，但台词内容/口型偶尔偏离剧本。
要**内容 100% 保真**：先用 Breeze TTS 2 把台词合成 wav，再让 H3 把这条 wav 当**表演音轨**对口型（`fully_copy`）——画面人物跟着真实音频做口型，台词一字不差。这就是数字人/口播能力。

## 三条音频路线（用户自选，面板可切换）

| audioRoute | 音频来源 | 台词保真 | 音色一致 | 速度 | 适用 |
| --- | --- | --- | --- | --- | --- |
| `native` | H3 自生成 | 中（模型可能改写） | 无锁定 | 最快 | 试片、空镜、无参考 |
| `timbre` | H3 说新台词 + 音色库参考 | 中 | 强 | 中 | 快速出片且要音色统一 |
| `tts` | Breeze 先配音 → H3 fully_copy 对口型 | **100%** | 强（克隆参考） | 多一步 TTS | 正式成片、口播、数字人 |

默认建议：正式成片台词镜用 `tts`；赶时间用 `timbre`；试片用 `native`。**每次把选择权交给用户**（面板分镜详情里有三个路线按钮）。

## GPU 与串行

- `device=cpu`（默认）：Breeze 纯 CPU，**不占显存**，可与 H3 渲染并行，无需切换。短句约 12–20 秒/句（i3-12100 实测 0.2x 实时）。
- `device=vulkan`：快一个数量级（3060 约 1.4–2x 实时），但占 ~4GB 显存，**与 H3 互斥**：插件双向守卫（H3 在跑时拒绝 vulkan TTS；breeze 占显存时拒绝 H3 提交）。
- 用户说"显存吃不住/来回切换"时：优先 cpu 并行；要快就 vulkan 串行，插件自动排队守卫。

## 步骤

1. `drama_tts.generate {projectId, shotId, lineIndex?, instruction?, cfg?, device?}`
   - 自动取镜头台词；克隆用角色绑定音色的参考音频 + **逐字字稿**（voice.transcript）。
   - 缺字稿 → 回退 instruction 声音设计（警告提示补字稿）。字稿必须与参考音频逐字一致（含标点），否则克隆劣化。
   - 情绪/声乐事件标签（`(sigh)`、`[笑]`、`(whispering)`）需 `cfg: 2–3`；普通台词 cfg 1。
   - 自动：镜头切 `audioRoute=tts`、写 `ttsAudio`、按配音真实时长 +0.8s 调整 durationSec/帧数、台词 endSec。
2. 试听（面板分镜详情里的播放器），不满意换 seed/instruction 重生成。
3. 写 **fully_copy 数字人提示词**（见下），`drama_shots.update`。
4. `drama_render.submit` → sync → 预览口型。

## H3 数字人提示词模板（ref2va + fully_copy）

```text
subject_definitions:
<Subject 1> is the young Chinese woman in her mid-20s with shoulder-length black hair tied in a low ponytail, plain beige delivery jacket over a white shirt, small silver stud earrings, calm composed face.
<Audio 1> is the target dialogue performance track for <Subject 1> (S1), reused 1:1 as the final vocal.

summary:
[reference generation + audio reuse] The target video is a vertical 9:16 digital-human lip-sync close-up in which <Subject 1> visibly performs the copied dialogue from <Audio 1> with synchronized mouth movement while preserving her identity anchors.

retention_analysis:
<Subject 1> (appears in [Shot 1]): fully_preserved - identity anchors, low ponytail, beige delivery jacket, white shirt and silver stud earrings are retained.
<Audio 1>: fully_copy - <Audio 1> is reused 1:1 as the target vocal track; <Subject 1>'s mouth movement, breathing and facial performance are synchronized to it.

detailed_description:
The target video uses a realistic cinematic lip-sync style with warm cafe lighting, shallow depth of field, vertical 9:16 framing.
[Shot 1] A medium close-up frames <Subject 1> beside the wooden counter, facing slightly off-camera toward the manager. <Subject 1> (S1) performs to the copied vocal track from <Audio 1>, keeping stable facial identity and clear eye direction while using synchronized mouth shapes, visible mouth articulation, subtle jaw motion, controlled breathing, natural blinking and small expression changes matched to the vocal rhythm. When <Audio 1> reaches the line, <Subject 1> (S1) lip-syncs, <d>[Chinese] 这家店，我买下了。</d> The mouth shapes follow each syllable; the head makes only restrained rhythm-matched movements; no unrelated actions or distracting camera movement. After the final word the mouth closes naturally and the expression settles calm. The camera holds a static shot. No subtitles, no on-screen text.

overall_soundscape:
Low cafe room tone and faint espresso steam continue underneath the copied vocal.

non_diegetic_music:
N/A
```

要点：
- `<Audio 1>` 定义成 **target performance track**，retention 写 `fully_copy`（不是 reference）。
- 每个口型镜都写 synchronized mouth shapes / jaw motion / breathing；动作克制，不加分心戏。
- `<d>` 内台词与 TTS 文本逐字一致（供模型对齐口型节奏）。
- 多句台词：一镜一句最稳；长台词拆镜，音频按句切（ffmpeg -ss/-to）后各镜 fully_copy 各自片段。
- 配音 wav 24kHz 单声道即可；H3 参考音频上限 15 秒/条、总 ≤15 秒——单句台词天然满足。

## 字稿从哪来

- 用户提供的录音：问用户原话，或看配套字幕文件。
- 自己生成的 TTS 片段：生成时的 text 就是字稿（登记音色时一并存 transcript）。
- 无字稿：先 `drama_tts` 用 instruction 设计声音生成一句 → 该句 text 即字稿 → 登记进音色库 → 之后真克隆。
