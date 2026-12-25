# 分组多镜 + 单镜混合生成工作流（2026-12-22 实操固化）

> 来源：20s《雨停之前》（4镜一条14.375s → 尾帧FL2VA 2镜5.875s）与 26s《裂穹：零号协议》（5镜10.833s → 单镜4.458s FL2VA → 5镜10.833s FL2VA）两次验证。切点实测误差 +0.042–0.250s（多数 ≤0.17s）；详见插件 `docs/group-multishot-test-2026-12-22.md` 与 `docs/sci-fi-group-action-test-2026-12-22.md`。

## 1. 什么时候分组、什么时候单镜

| 段落 | 推荐 | 说明 |
|---|---|---|
| 连续对话/连续动作，3–5 个因果咬合的镜头 | **组（一条提示词，多个 `[Shot N]`）** | 建议总长 8–12s（最多 345 帧≈14.375s）；跨镜动作/人物/场景由同一次生成连续保证；组内切点用 `At 00:mm.xxx` |
| 关键动作节点、精确“闪转腾挪”、必须看清的手部接触/道具掉落 | **单镜**（1 个 shot，2–4.5s；可用 FL2VA 接上一组尾帧） | 一镜一动作最稳；单镜 FL2VA 实测 107 帧约 2.6 分钟 |
| 下一组从上一组/单镜无缝继续 | **FL2VA + 上一镜尾帧做 firstFrame** | submit/queue 对无 firstFrame 的 fl2va 自动取上一镜 tail；否则 `drama_render.chain` / `extract_frame` |
| 快切 0.6–1.5s 极短镜太多、或在 14s 里塞 >6 个 Shot | 拆成两组或单镜，再在后期裁/切 | 过长组耗时陡增、切点漂移、one-shot 失败代价高（345 帧重抽 ≈7–22 分钟） |

**不要全片逐镜 2–5 秒硬拼，也不要盲目整集一条 14 秒长组。** 混合用：组→关键单镜→组；片头建立/人物预备/关键转折用单镜或短组，连续动作/对话高潮用组。

## 2. `drama_shots` 数据格式

组镜头是一条 root shot（一个输出文件→一个组），`groupShots` 保存每个文字分镜元数据：

```json
{
  "title": "组A·巨城泰坦初战（10.833s·5文字分镜）",
  "scene": "雨夜巨城·公路与泰坦战场",
  "durationSec": 10.83,
  "mode": "t2va",
  "audioRoute": "native",
  "shotSize": "multi-shot (extreme wide → close-up → low wide → ground tracking → kinetic tracking)",
  "cameraAngle": "multi-angle (low angle / eye level / high angle)",
  "cameraMove": "Push In fast / Handheld / Whip Pan / Tracking Shot / Handheld Tracking",
  "blocking": "16:9宽银幕。Shot1 0s 大景；Shot2 1.5s 白甲英雄举刀；Shot3 3.0s 蓝焰横喷射闪；Shot4 4.625s 滑铲穿爪反斩；Shot5 6.5s 踏臂三连斩落前臂…",
  "propState": "英雄：白甲/白热刃/蓝焰靴；泰坦：右前臂被踏、右肩冒烟；核心亮红",
  "prompt": "integrated_multimodal_description: [Shot 1] ... [Shot 2] At 00:01.500, the shot cuts to ... [Shot 3] At 00:03.000, the shot cuts to ... [Shot 4] At 00:04.625, ... [Shot 5] At 00:06.500, ... overall_soundscape: ... non_diegetic_music: N/A",
  "groupShots": [
    {"n":1,"title":"巨城大景·泰坦踏楼","atSec":0,"shotSize":"extreme wide shot","cameraAngle":"high angle","cameraMove":"Push In fast","blocking":"...","propState":"..."},
    {"n":2,"title":"英雄举刀特写","atSec":1.5,"shotSize":"close-up","cameraAngle":"low angle","cameraMove":"Handheld","blocking":"..."},
    {"n":3,"title":"红刃下劈·蓝焰横闪","atSec":3.0,"shotSize":"low wide shot","cameraAngle":"low angle","cameraMove":"Whip Pan","blocking":"..."},
    {"n":4,"title":"滑铲穿爪·反斩腕部","atSec":4.625,"shotSize":"tracking shot","cameraAngle":"low angle","cameraMove":"Tracking Shot","blocking":"..."},
    {"n":5,"title":"踏臂三连斩·蹲落前臂","atSec":6.5,"shotSize":"medium close-up","cameraAngle":"low angle","cameraMove":"Handheld Tracking","blocking":"..."}
  ]
}
```

要点：
- `groupShots` 数量 = prompt 里 `[Shot N]` 数量；`atSec` = 该 Shot 的起点；Shot 1 必须 0，后续严格递增、小于总长。切点由 `At 00:03.000, the shot cuts to…` 文字驱动。
- root `shotSize/cameraMove` 写**汇总**（面板/交接可读），真实 lint 用每个 sub-shot 的 `shotSize/cameraMove` 展开统计。
- `durationSec` 是整组总秒数；`frames` 自动取整到 `17n+5`、上限 345。组总时长不要超过 14.3s。
- **FL2VA 组**：`mode:'fl2va'`，`firstFrame` 可留空（submit/queue 会自动取上一镜尾帧），prompt 开头必须写：
  `How the reference pictures align with the target video — Picture 1 (from [Shot 1]) aligns with the 0.00-second mark of the target video.` 随后 `[Shot 1] ... Start exactly from the final frame of Picture 1 at 0.00 seconds...`，组内切点继续写 `[Shot 2] At 00:01.625, the shot cuts to...`。
- `dialogue` 是组级 cue，时间相对整个组文件（绝对秒数），不是每 Shot 内相对；合成 SRT/烧字幕时使用。没有对白就留空。纯动作快战可完全无对白，用 `overall_soundscape` 写现场声、`non_diegetic_music: N/A`（BGM 最后统一生成）。
- `propState` 是镜头/组末道具状态账本（尤其 ref2va：参考图有手机/自拍杆/伞，后续若已丢失必须换空手/无道具参考图或改 t2va，prompt 明写 no phone/no …）。

## 3. 工具调用顺序（推荐）

1. `drama_project.update {projectId, patch:{pacingPreset:'sci-fi-action' | 'handheld-thriller' | 'realistic-drama' | 'stylized-wide' | 'auto'}}`（可选，用于 check 的阈值/提示）。
2. `drama_shots.add`（或 `drama_shots.update`）创建组镜头：`prompt` + `groupShots` + `shotSize/cameraMove` 汇总 + `durationSec` + `mode` + `blocking/startState/endState/propState`。
   - `groupErrors` 必须为 0；`groupWarnings` 尽量清零（切点/缺 shotSize/cameraMove 等）。
3. `drama_render.submit {projectId, shotId}`（或 `drama_render.queue {shotIds}`）：
   - 首组/单镜普通镜头 `mode:'t2va'`，无参考图/无对白也能跑；组内切点一次生成。
   - 下一单镜或下一组 `mode:'fl2va'`：不用手工 chain（autoChain 默认 true，自动抽上一镜尾帧并设 firstFrame）；若上一镜没完成会报错。
   - `drama_render.sync` 查状态/同步输出；分组镜头会**自动 scene detect**，回写 `actualCutsSec/cutDeltasSec/cutWarnings`（容差 0.6s；偏差 >0.6s 或缺失报警）。
   - 手动复核：`drama_render.cut_check {projectId, shotId?}`；只校验分组镜头。`drama_shots.check` 也显示组信息/切点提示。
4. 交付/合成前：`drama_shots.check {projectId}` → 看 `groupErrors/groupWarnings/groupMissing/fl2vaAlignMissing/fl2vaMissingFirstFrame/pace.warnings/continuity/assetErrors`。
5. 合成：`drama_music.generate`（可选整段 BGM）→ `drama_assemble.run`；若用组内对白/字幕，SRT cue 应在实测切点上微调（`actualCutsSec` 与 `cutDeltasSec` 在 shot 上）。
6. 片名/黑体字不要塞给 H3 生成（容易乱码/被当画面文字）；用后期 ASS/OpenFilm 叠加（`No subtitles, no on-screen text` 写进 prompt）。

## 4. 两次样片的实测结论

### 雨夜 20s《雨停之前》项目 dmxy98z1xkpcp
- 组1：345 帧 = 14.375s，4 个 [Shot]：雨夜公交站大景→双人侧面“躲一下吧”→透明伞/手插入→男生近景“还是你打吧”；写切点 1.5/3.0/4.625? 实际该组写 `At 00:03.500 / 00:07.000 / 00:10.500`，实测切点 3.500（精确）/7.375（+0.375）/10.792（+0.292）。
- 组2：FL2VA 141 帧 = 5.875s，首帧=组1尾帧，2 个 [Shot]：从男近景慢拉成双人（“那就一起淋”）→ 3.0s 写切点实测 3.167（+0.167）到公交站大景。
- 组2 首帧与组1尾帧 MAE 7.19 / PSNR 24.3dB（FL2VA 重绘轻微差异但同构图同人物连续）。
- 成本：组1 22.5min（345帧 ref2va）+组2 5.5min；色/透明伞/角色连续性跨组成立。

### 科幻 26s《裂穹：零号协议》项目 dmxyastwk9tck
- 组A：t2va 260 帧=10.833s，5 个 Shot：大景→举刀→下劈横闪→滑铲反斩→踏臂三连斩蹲前臂；写 1.5/3.0/4.625/6.5 → 实测 1.542/3.042/4.792/6.75（全成立，偏差 +0.04–0.25s）。
- 单镜：FL2VA 107 帧=4.458s，首帧=组A尾帧；抓腕/腾挪/蹬臂/举刃过头，一镜连续；实测生成 155.6s。
- 组B：FL2VA 260 帧=10.833s，首帧=单镜尾帧，5 个 Shot：空中桶滚→俯冲四连斩→红刃横劈后空翻→俯冲 X 斩核心→爆闪后落地大景；写 1.625/3.5/5.25/7.5 → 实测 1.75(1.708)/3.542/5.333/7.667（+0.04–0.17s）。
- 成本：组A 429.9s、单镜 155.6s、组B 459.1s（合计 17.4min，不含后制）。
- 角色/材质一致性在无参考图下靠：同一组 text2va 内连续生成 + 所有 Shot 重复同一 "白甲/青vis/白金发/蓝喷靴/白热刃 vs 黑曜甲/四红眼/红核/红刃" 锚点 + 组间 FL2VA 首帧锁。
- **验收提醒**：组B最后“泰坦爆核解体倒下”未完全执行：实际是核心爆闪/泰坦冒烟站着；需要“当场击杀”时再加 1 条 FL2VA 单镜补刀。群组/动作长组需人工看尾态（H3 不保证文字结果）；可在 groupShots 末项 propState 写明要求。

## 5. 经验阈值（check 的 `pace` 会报）

- 起步 `pacingPreset`：情感/都市 `realistic-drama`；风格化慢燃/科幻美术 `stylized-wide`；灾难/惊悚/动作 `handheld-thriller`；科幻快战/爽片 `sci-fi-action`。
- 参考片视觉特征：
  - A 写实都市：中位 2.17s，<3s 69%，wide/full + 手/文件/鞋/杯子等插入多，长镜 5–9s 少而准；推拉显著约 35%。
  - B 风格化宽银幕：中位 3.5s，静止/微动多、长镜 4–10s，固定/留白；推拉 25%。
  - C 校园灾难：中位2.9s，手持跟拍、低/高机位、群像/纸笔/倒计时牌道具插入；推拉16%。
- **镜头预算公式（起点，不是硬标准）**：每 10–16 个 sub-shot：wide/full/远景 2–4；medium/profile two-shot/群像 4–6；close/medium close-up 2–4（不要连续 2 个同景别，特别别“一排对话正脸”）；insert 1–2；推拉 ≤25–35%；至少 4–5 种主运镜（Truck/Tracking/Pan/Tilt/Arc/Static/Handheld/Crane/Rack Focus/推近/拉远）。时长用 1.6–2.3s、2.3–4s、4–6s、6–10s 混排，不要把镜头都放 4.4–5.9s。
- **六条剪辑/空间规则**：
  1. 先建立空间再切近：每场首镜 wide/full，交代人/门/窗/距离；后续关系镜可回指。
  2. 切镜换层：大景→中景→近景→手/物件插入→回大景/反应，而不是换脸继续说。
  3. 对白镜至少一半含第二人/前景/画外反应；单人正面只留情绪或隔离。
  4. 每个 4–6 镜至少一个非脸部信息插入（手、伞柄、手机、门、倒计时、纸）。
  5. 运镜为信息/情绪服务：推近=收束/逼问/发现；Pull Out=孤立/揭示；Truck/Tracking=同行/追随并带前景视差；Static=克制/凝视；Handheld=危机临场；Arc=关系/展示；Tilt=从手到脸/从脚到人；Crane=揭示尺度。
  6. 道具保持状态；角色卡与道具/上半身关系见 §6。

## 6. 参考图/角色与道具注意（针对“每次说话只有上半身”“手机复活”）

- **上半身根因**：当前 `drama_image` 资产生成器固定生成 chest-up 胸像卡（768×1024；正脸占画面中位约30%）。H3 ref2va 会沿用其尺度/构图；而分镜若再只写 medium / medium close-up，几乎必然只拍上半身。**双轨解决**：
  - 动作/全景/全身戏另备 **全身参考卡**（同角色，头到脚、中性站姿、无道具/空手，纯背景；可另生成一张 `c1-full.png`）；
  - 单镜/对话近景才用胸像卡；写 full/wide 时 prompt 必须明确 `full body visible from head to shoes`；
  - 更强：**没有图就不用图**——纯文字 t2va 多镜 + FL2VA 尾帧链已证明可以支撑科幻动作样片（白甲/白发/青 visor/蓝焰靴全部靠锚点文字）；
  - 有参考图时，`ref2va` 仅适合单镜引用，组内多镜若必须用角色参考，应先做“全身/空手”版并在组内每个 Shot 反复写同样的外观锚点；如非必要，快战大景用 t2va/FL2VA 尾帧接更自由。
- **道具连续性**：`propState` 每镜/每组必填；参考图会带道具（手机/自拍杆/伞/刀）。掉落/丢失后的镜头：换空手/无道具参考图（例：c11-empty-bust/full）或改 t2va；prompt 明写 `no phone, no selfie stick, no ring light anywhere in frame`；关键掉落入镜（insert）单独一镜，不要和坐倒/挣扎合一起。
- **对白/对白镜**：一段对白可拆成听者反应（画外音延续）而不是每个说话人都给正面近景；多人群众七嘴八舌用同框2–3人（说话人先后）+ 背景点头/画外声叠入，不要每人一条孤立单人镜轮着念，否则字幕/画外关系会变成“自问自答”。H3 一镜多人轮流说话更易乱，可拆成 2–3 个同框/过场镜或用 TTS 多声道叠入。

## 7. 成本参考（RTX 3060 12G）

| 模式/分辨率 | 帧数 | 实测 |
|---|---:|---:|
| t2va 1280×736 多镜 5 Shot | 260f/10.833s | 423–429s（约7min） |
| fl2va 1280×736 单镜 | 107f/4.458s | 156s（约2.6min） |
| fl2va 1280×736 多镜 5 Shot | 260f/10.833s | 459s（约7.6min） |
| ref2va 864×1536 多镜 4 Shot | 345f/14.375s | 约22.5min（注意：长组成本非线性） |
| ref2va 864×1536 单镜 | ~90–107f | 约3–4.5min（v2 实测） |

- 8–12s 组是甜点；14.375s 组只在必须一次成的连续段使用。
- 成品如果最后 AI 执行动作不是你要的结尾（例：泰坦没倒/道具出现），优先加一条 FL2VA 尾帧续写单镜改尾态，不要整片重抽。
