# 镜头语言手册：景别 · 机位 · 运镜 · 对话戏（H3 专用）

> 三个通病：**人物总是正对镜头说话 / 概念镜头一动不动 / 只有中景**。
> 根因是提示词里没写机位、没写景别、没写运镜——H3 只会执行你写清楚的镜头，不写它就默认「正面中景固定机位」。
> 每条 `drama_shots` 的 prompt 都要能回答：**摄影机在哪、朝哪拍、人物在画面哪侧、距镜头多远、镜头怎么动。**

## 1. 空间先行：先定机位，再写动作（《持械入宋》方法论）

每个镜头先回答四个问题（写进 prompt）：

1. **摄影机在哪**（机位 + 高度 + 角度）
2. **朝哪拍**（朝向、轴线）
3. **人物在画面哪一侧**（只用画面方位：画面左侧/右侧/中央/前景/纵深处）
4. **距镜头多远**（景别）

可直接套用的句式：

```text
The camera is behind <Subject 2>'s left shoulder at eye level, looking toward <Subject 1> who stands at frame right in a medium close-up.
The camera sits low near the wet cobblestones, looking up at <Subject 1> at frame left.
```

- 站位**只用画面方位**（画面左侧/右侧/中央/前景/纵深），不用「人物左手边」这类自身左右。
- 正反打要**重新算左右**：正拍 A 画左 B 画右；反打 B 画左 A 画右。
- **动作物理化**：写接触点、重量、惯性、结果。不是 "fights hard"，而是 "drives his elbow into the attacker's chest; the man doubles over, gasping"。
- **参考图只负责它该负责的**：`<Picture 1> defines only his face and outfit, not the framing or the pose.` 防止参考图把构图带回正面证件照。

## 2. 景别阶梯（shot size）——每镜必须写英文景别词

| 景别 | H3 英文写法 | 作用 | 用法 |
| --- | --- | --- | --- |
| 大远景 / 远景 | extreme wide shot / wide shot | 交代空间、孤立、压迫 | 每场第一镜；一集 1–2 次 |
| 全景 | full shot | 全身动作、走位、进出画 | 动作戏 / 人物登场 |
| 中景 | medium shot | 两人关系、肢体动作 | 不要连续用超过 2 镜 |
| 中近景 | medium close-up | 对话常用（**必须配 three-quarter profile / 侧面，别正面**） | 对话主力 |
| 近景 | close-up | 情绪、反应、关键台词 | 反应镜头 |
| 特写 | extreme close-up | 眼睛、手、道具细节 | 每场 1–2 个 |
| 局部 / 插入 | insert shot / close-up of his hand | 手机屏、纸条、鞋、扳机 | 信息点 |

**配额建议（60 秒、10–16 镜）**：远景/全景 1–2 镜；中景/中近景 4–6；近景/特写 3–5；双人 profile two-shot / 单人反打 / 反应 2–4；局部 insert 1–2。

**硬规则**
- **连续两镜不得同景别 + 同角度**（同一动作的 FL2VA 首帧续写/组内跨接缝除外）；每 3 镜内至少一次景别跳变（远→近 或 近→远）。
- **正面平视镜头的比例要低**（对白戏里尽量 0，除非故意 POV）。
- 动作/打脸用「全景交代空间 → 中景动作 → 特写结果」的阶梯，不要一镜到底中景。
- 9:16 竖屏适合「纵向」构图：仰拍、俯拍、从脚到脸的 tilt；不要把人都塞成中景。

## 3. 机位与角度（cameraAngle）

| 角度 | H3 英文 | 效果 / 用法 |
| --- | --- | --- |
| 平视 | eye-level | 中立；不要全程只用它 |
| 低角度 | low angle / low-angle shot | 权力、压迫（主角狠、反派大） |
| 高角度 | high angle / high-angle shot | 弱小、被压制 |
| 过肩 | over-the-shoulder shot (OTS) | ⚠️ Ref2VA 双参考下容易「同人正背同屏」（见 §10）：优先拆成两个单人镜头；同框用 profile two-shot |
| 侧面 | profile shot / side view | 对峙、距离感 |
| 3/4 侧 | three-quarter profile | 对话最自然的角度（不是正面） |
| 背面 / 肩后 | from behind / back to camera | 悬念、跟随、神秘 |
| 主观 | POV shot | 冲击、代入（只用于关键点） |
| 俯拍 | top-down shot / overhead shot | 无力感、上帝视角 |
| 大仰拍 | worm's-eye view | 英雄感、巨大压迫 |

- **180° 轴线**：同一场对话，摄影机只在轴线同一侧；两人的视线方向必须对得上。
- ~~过肩写法示例~~（实测易穿帮，改用单人 + 视线看画外或 profile two-shot）：
  `The camera sits behind <Subject 2>'s shoulder in the right foreground (soft, out of focus), framing <Subject 1> in a medium close-up at frame left. <Subject 1>'s eyes are on <Subject 2>, toward off-frame right — he never looks into the lens.`

## 4. 运镜（cameraMove）——每镜写一句 camera 指令

H3 官方词汇（见 `h3-prompt-base.md` §4.3）：Push In / Pull Out / Pan Left/Right / Tilt Up/Down / Truck Left/Right / Pedestal Up/Down / Arc Shot / Tracking Shot / Static Shot / Shake Slightly / Strongly / POV / Roll。

官方写法 = **运动类型 + 幅度 + 速度**，用自然英文句写进镜头描述里（紧挨着主体动作）：

```text
The camera pushes in with small amplitude at slow speed toward her eyes.
The camera tilts up slowly from the rain puddle to his face.
The camera pans right with large amplitude at fast speed, revealing the bodyguards at the mouth of the alley.
The camera trucks left slowly, foreground rain passing in parallax.
The camera holds a static shot as the banknote drifts down.
```

| 运镜 | 用途 | 示例 |
| --- | --- | --- |
| Push In（慢推） | 情绪升温、逼近、悬念 | The camera pushes in slowly toward `<Subject 1>`'s face. |
| Pull Out（拉远） | 揭示环境、孤立、收尾 | The camera pulls out slowly, revealing the empty wet alley around him. |
| Pan Left / Right | 扫视、转场、跟随横向移动 | The camera pans right, revealing … |
| Tilt Up / Down | 从脚到脸、从手到眼、揭示高度 | The camera tilts up from his trembling hand to his eyes. |
| Truck Left / Right | 横移、前景视差（比 pan 更有立体感） | The camera trucks left past a row of doorways. |
| Tracking Shot | 跟拍行走/奔跑 | A tracking shot follows `<Subject 1>` from behind at walking pace. |
| Handheld | 手持感、临场、紧张 | The camera is handheld, with slight shake, following … |
| Arc Shot（小角度） | 出场、英雄式、展示 | The camera arcs 20 degrees clockwise around `<Subject 1>`. |
| Crane / Pedestal Up | 揭示全景、结尾升格 | The camera rises slowly to a high wide shot of the alley. |
| Whip Pan | 快速甩镜转场 | The camera whip-pans right to `<Subject 2>`. |
| Rack Focus | 焦点的转移（手→脸） | Focus racks from the banknote in his hand to his eyes. |
| Static Shot | 凝视、群像、留白、克制对白；可作为主运镜（参考片 B 固定/微动约25%，C 约14%） | The camera holds a static shot while he stares at the dropped note. |

**硬规则**
- **每镜必须有一句明确的 camera 指令**（含 Static Shot）。没有运镜的镜头 = 默认静帧，禁止。
- **一镜只写一个主运镜**（最多再加一次 rack focus）。堆 3 个以上会乱。
- 写清：**方向 + 速度 + 锁定什么（脸/服装/地平线）+ 结束构图**（`ending on a tight close-up of his eyes`）。
- 静态 / 概念镜头也要有「内部运动或表演张力」：雨、烟、呼吸、光影闪烁、人物小动作、群像视线；固定机位**可以**是主运镜，不必硬加 push-in。
- 按项目 `pacingPreset` 与戏剧功能选主运镜：推近只给情绪收束/逼问/发现；Pull Out=孤立/揭示；建立镜头用 Tilt/Pan/Truck/Tracking；灾难/动作段 Handheld/Tracking/Whip 配 Static/Arc；风格化宽银幕用 Static/慢移/Pull Out/Arc + 留白。不要全片只有推拉或只有一种。
- 官方还支持 `[pan]`、`[zoom]`、`[static]` 这类括号标记，可放在关键描述后面；没有公布的词表不要假造。
- 官方提醒：环绕运镜建议用 `truck left + pan right` 之类的组合而不是笼统说"环绕"；大弧度环绕容易露馅，先小角度。

## 5. 对话戏：不再「正对镜头说话」的 7 种拍法

1. **单人正反打（推荐）**：A 单人 3/4 侧脸、eyeline 看画外 → 切 B 单人反应/回话。**不要写成 OTS「从某人肩后拍」**（H3 Ref2VA 双参考实测会复制人物，见 §10）。
2. **侧面双人（profile two-shot）**：两人侧脸相对，摄影机垂直他们的对话轴。
3. **反应镜头（reaction shot）**：切到听者的脸；说话人的声音从画外继续（`<Subject 1> (S1)'s voice continues from off-screen left`）。
4. **视线看向画外（eyeline off-frame）**：`her eyes stay on <Subject 2>, off-frame right; she never looks into the lens.`
5. **走位调度（blocking）**：人物进画、穿过、转身，摄影机 pan 跟着。
6. **插入动作 / 道具（insert）**：手、纸条、手机屏、门缝、鞋底。
7. **主观 POV**：只用在冲击点（拳头砸来、刀落下）。

**禁止默认句**：`she says, facing the camera` / `looking at the camera` / `looking into the lens`。
**正面注视镜头只允许**：POV、直接对观众、故意设计的那一瞬（一集 ≤1 次）。

## 6. 一集 60s / 12–14 镜的节奏模板（可套）

| # | 景别 | 机位 / 运镜 | 作用 |
| --- | --- | --- | --- |
| 1 | wide shot | low angle，slow push in | 钩子：交代雨夜巷、人物处境 |
| 2 | extreme close-up | tilt up from the puddle | 细节：手被踩 / 钱落地 |
| 3 | medium close-up | 单人 3/4 侧，轻 push | 反派台词（视线看画外 B） |
| 4 | close-up | 反打，3/4 侧 | 主角抬眼，只一句狠话 |
| 5 | profile two-shot | 慢 handheld | 两人对峙（关系变化） |
| 6 | insert | rack focus | 道具/手部信息点 |
| 7 | medium shot | tracking / arc | 动作片 |
| 8 | wide shot | crane up + pull out | 揭示/收尾升格 |
| 9 | medium close-up | 单人反打 | 对方反应（看向画外） |
| 10 | close-up | slow push in | 情绪落点 / 钩尾 |

（不是固定顺序——按你的戏调度；但保证景别/角度/运镜在轮换。）

## 7. 可直接抄的 H3 句式（Ref2VA 的 `detailed_description` / T2VA 的 `integrated_multimodal_description` 里每镜一行）

```text
[Shot 1] A low-angle wide shot establishes the rain-soaked alley at night. The camera pushes in slowly toward <Subject 1> lying in the puddle.
[Shot 2] At 00:05.500, the shot cuts to an over-the-shoulder medium close-up: the camera sits behind <Subject 2>'s left shoulder, his soft blurred shoulder at frame right, framing <Subject 1> at frame left in three-quarter profile. His eyeline is toward <Subject 2> off-frame right — he never looks into the lens. The camera tilts up with small amplitude as he raises his eyes.
[Shot 3] At 00:08.000, the shot cuts to a reaction close-up of <Subject 2> at frame right; <Subject 1> (S1)'s low voice continues from off-screen left. The camera holds a slight handheld drift. <Subject 2>'s smirk falters.
[Shot 4] At 00:10.500, the shot cuts to an insert close-up of a crumpled banknote floating in the puddle. Focus racks from the note to the wet black shoe. The camera slowly pulls out to a full shot of the alley.
```

要点：景别词 + 机位句 + 主体动作 + 视线方向 + 运镜句（方向+速度+锁定）+ 结束画面，全在同一个 `[Shot N]` 里。

## 8. 自检清单（`drama_shots check` 也会自动检查）

- [ ] 每个 shot 填了 `shotSize` / `cameraAngle` / `cameraMove` 三个字段
- [ ] prompt 里有景别英文词（wide shot / medium shot / close-up / extreme close-up / over-the-shoulder shot / two-shot / insert shot）
- [ ] prompt 里有一句运镜（The camera pushes in slowly… / The camera holds a static shot… / The camera tilts up…）
- [ ] 连续两镜不同景别 + 不同角度（同一动作 FL2VA 尾帧续写/组接缝除外）
- [ ] 对白镜：单人 3/4 侧脸 / `in profile` 的 profile two-shot / 反应镜头 为主，正面平视 ≈ 0；OTS（过肩）需按 §10 谨慎
- [ ] 没有 `looking at the camera` / `facing the camera`（除 POV）
- [ ] 每场第一镜是 establishing / wide shot 交代空间
- [ ] 至少 1/3 的镜头有明确运镜；连续 static ≤ 2
- [ ] 每镜只有一个主运镜，有方向/速度/锁定/结束构图
- [ ] 站位只用画面方位；正反打左右重新算
- [ ] 每镜有可执行微表情（下颌、喉结、指尖、呼吸）而不是抽象形容词
- [ ] 台词长短与镜头时长相符（约 4–5 字/秒）

## 9. 资料来源（方法论整理，不是任何人的官方规范）

- 掘金《持械入宋古装战争视频提示词 · 研究与写作方法总结》https://juejin.cn/post/7716375838547230774 —— 空间先行、景别/机位/运镜逐项写、画面方位、第一人称铁律、负面清单、表演微指令。
- 新榜《带娃间隙做AI短剧，5个月花近20万元，播放量上亿 | 对话〈归墟〉创作者泫九》https://newrank.cn/article/detail/34677 —— 局部特写+多镜表达情绪、参考素材逐镜推进、反复抽卡筛选。
- 百度百科·归墟：运镜、光影质感与摇镜头/场面调度受好评 https://baike.baidu.com/item/归墟/68444717
- MiniMax H3 官方提示词指南（中文整理）：https://github.com/AtlasCloudAI/awesome-minimax-h3-prompts/blob/main/docs/prompting-guide.zh-CN.md —— 「大全景交代空间 + 中景承载动作 + 特写强调细节」、切镜写法、台词与镜头时长匹配。
- minimaxh3.tv《MiniMax H3 AI 视频运镜提示词大全》https://minimaxh3.tv/zh/blog/ai-video-camera-movement-prompts —— 运镜公式、方向/速度/锁定、20 组可复制句式。
- 本插件 `h3-prompt-base.md` §4.3 / §4.2 —— 官方运镜词表与切镜写法（最高优先级）。

## 10. 多主体 / 参考图防穿帮（H3 Ref2VA 实测补充）

2026-12 第1集重拍实测：
- **s02 的 over-the-shoulder 写法翻车**：同屏 3 人 —— 赵桀同时以「前景肩/背影」和「背景正脸」出现（因为 prompt 里既写了 from behind his shoulder，又写了 his smirk faltering）；陆野正脸也在。
- **s04 的 profile two-shot 干净**：两人侧脸相对，各一个身形，OK。
- **s01 伞穿帮**：只写了 "under a black umbrella" + "his free hand flicks..."，没写哪只手握伞 / 伞杆在哪 → 伞杆、钩柄穿过赵桀的脸，伞形漂移。

### 10.1 硬规则

1. **默认单人镜头**：一个 ref2va 镜头尽量只出现 1 个参考人物，用「单人 3/4 侧脸 + 视线看画外」完成正反打（剪辑代替同时入镜）。
2. **双人同框只用 profile two-shot**（两人侧脸相对、各一个身形 —— s04 实测可用）。**不要写 OTS「从 <Subject 2> 的肩后/背后拍」**；更不能同一镜里又写他的肩后背影、又写他的表情/正脸。要 OTS 就改成：A 的单人镜头 + B 的单人反应镜头，分两镜剪。
3. **同一镜只给这一镜需要的参考图**：画面只有陆野 → refImages 只放陆野的角色卡；别把不出现的人的角色卡也塞给模型（第二张脸会让它多画一个人）。
4. **参考图必须「一张图 = 一个身体 = 一个视角」**：三视图 / 九宫格 / 多视角拼图直接被模型按身体数复制（社区实测：三视图 → 3 只狐狸；prompt 写「同一角色只有一个」完全无效）。多槽位单视图（一槽一张正面）可以。我们的角色资产卡是单视图半身 —— 合格。
5. **不要指望否定词**：H3 的 CFG≈1 没有负面通道，`no extra people / only one / no duplicates` 反而把词加进条件。写清「谁、在哪、朝哪、穿什么」的期望状态即可。
6. **道具要锁「哪只手、怎么握、在什么高度、全片不变」**：`his left hand holds the straight black umbrella shaft at chest height; the canopy stays above his head; the shaft never crosses his face.` 仍不稳 → **直接删掉这个道具**（s01 可以完全不要伞，雨已经够了）。
7. **水面倒影、镜子、玻璃反光、手机屏**也可能被画成「第二个自己」，慎用；必须用时明确它的存在与边界。
8. 多人动作戏（保镖等无参考人物）：一次只安排 1 个主动作；同屏总人数越少越稳；群众丢到背景虚化里，或单独用反应镜头剪。

### 10.2 看到穿帮后的处理顺序

1. **不是改 seed 就完事**（结构性问题换种子复现率高）。
2. 先改**构图**：删掉 OTS / 删掉多余角色 / 删掉道具（伞）/ 改单人镜头。
3. 再改**措辞**：同一人只写一种形态；不写「背影+表情」；不写否定式。
4. 最后才换 seed / 重 roll。

### 10.3 参考来源
- dsh-short-video-studio《三视图必要性与重复角色问题·实验报告》：https://github.com/fengyungithub/dsh-short-video-studio/blob/main/docs/three-view-experiment.md —— 重复角色由参考图里「身体数量/视角数量」决定；prompt「只出现一只」无效；三视图有害；多槽位单视图可行。
- teskor-hub/minimax-h3-skill《Troubleshooting》：https://github.com/teskor-hub/minimax-h3-skill/blob/main/references/troubleshooting.md —— 负面提示无效（CFG≈1）、动作/次数重复问题、镜头术语、道具与手部处理。
- Seedance《MiniMax H3 双人视频工作流》：https://www.seedance.tv/zh/blog/minimax-h3-two-person-video-workflow —— 稳定 Subject/S 标签、屏幕位置、双人同框的正反打与口型分工。
- joeygambino/MiniMax-H3-Multishot-Workflow：https://huggingface.co/joeygambino/MiniMax-H3-Multishot-Workflow —— `reference_subjects` 多角色参考槽位归属（每张参考属于哪个 Subject 必须明确）。

### 10.4 对白镜 eyeline 必写（s01 教训）

s01-v4 已经删掉伞、只留两个人了，但赵桀**还是对着镜头说话**——因为 prompt 只写了他 `leans down`，**没写他的眼睛看哪里**。逻辑上他在对脚下的陆野说话，所以必须明写：

```text
… <Subject 2> leans down in a low-angle medium close-up … his eyes stay fixed down on <Subject 1> at his feet, off-frame below — never toward the lens; his right hand flicks …
```

**对白镜的三件套（缺一不可）**：
1. **谁在说**：`<Subject N> (Sx), in a … voice, says: <d>…</d>`
2. **看哪里 / 对谁说**：`his eyes stay fixed down on <Subject 1> at his feet, off-frame below — never toward the lens` / `her eyes stay on <Subject 2>, off-frame right`——**不要只写 "looks at him" 而没写画内/画外方向**。
3. **听者状态**：`listening, lips closed`（或反应：`his jaw tightens`）。

`lintPrompt` 已新增：对白镜（含 `<d>` 或 `(Sx)`）若没有 eyeline 词（eyes stay / fixed on / looks down at / toward / off-frame / eyeline / gaze 等）→ warning「对白镜没写视线方向」；`drama_shots check` 多了 `eyelineMissing`。其他新增 warning：`otsRisk`（OTS 写法）、`free hand`（未写哪只手握道具）、`umbrella`（细长道具风险）。

## 11. 导演语法 + 接戏 + 最终配乐（2026-12-18 升级）

- **五位大师**：读 `master-directors.md`（希区柯克 / 库布里克 / 黑泽明 / 斯科塞斯 / 斯皮尔伯格：各自解决什么戏、H3 提示词配方、节奏、禁用项、参考视频）。项目字段 `directorStyle`（auto/hitchcock/kubrick/kurosawa/scorsese/spielberg）选择默认语法。
- **新字段**：`blocking`、`eyelineDir`、`eyelineTarget`、`startState`、`endState`、`transitionIn`、`transitionDur`。
  - 同场下一镜 `startState` 词面接上一镜 `endState`（`chainCandidates`）；反向对白 `eyelineDir` 左右互换，否则 `eyelineSameDirection` 警告。
  - **默认硬切**：动作/对话连戏永远 `cut`（动作切/视线切/声音先行）。跨场或明确时间跳跃可用 `fadeblack` / `dissolve` / `fade`（章节呼吸）；同场默认不要 dissolve/fade，只有明确的非动作时间省略才谨慎使用；连续 FL2VA 尾帧接续保持同一画面（`chainedContinuation`），不报硬切。
  - `transitionIn` 由成片 `drama_assemble` 用 ffmpeg xfade 实现；`transition:'auto'` 使用分镜设定，`none` 全硬切，或传 dissolve/fade/fadeblack/fadewhite/wipeleft/wiperight/slideleft/slideright 统一覆盖。
- **对白镜硬门槛**：对白镜除 eyeline 外必须写 `in three-quarter profile` / `from the side` / `profile view`，双人同框写 `in profile` + `profile two-shot`（`profileMissing`）；有 `— never toward the lens` 不够，还要有侧面构图词。分组多镜按每个 `[Shot N]` 段落分别检查，不能借用同组其它 Shot 的词。
- **最终配乐**：prompt 的 `non_diegetic_music` 一律 `N/A`（`musicLeft` 会列出不合格的镜，lint 阻止提交）；整集成片阶段用 `drama_music.generate`（ACE-Step 1.5 turbo AIO，ComfyUI 内置节点）生成一条连续 BGM → `drama_assemble.run` 自动整段混入（默认音量 0.18、淡入淡出、不足循环裁切）。

## 12. 视觉复核（2026-12-22）+ 分组多镜（最新）

- 三参考片并非“几秒一切”统一标准：A 写实都市平均2.38s/中位2.17s、<3s占69%；B 风格化宽银幕平均3.98s/中位3.50s、固定与留白多；C 校园灾难平均3.31s/中位2.90s、手持/群像/道具插入。全部以硬切为主，叠化/黑场极少。详见 `reference-visual-study-2026-12-22.md`（带逐镜抽帧图在 `docs/reference-study-2026-12-22/`）。
- **核心手法**：建立空间2.5–5s → 切镜=换信息层（关系/近景/手、道具、环境插入/听者反应）→ 再回大景。每4–6镜一个非脸部插入镜；每场至少wide/full；对白镜至少一半含第二人/前景/背景关系；推近只用于情绪收束/逼问/发现，默认多用 Truck/Tracking/Arc/Tilt/Static/Handheld/Crane/Rack Focus。镜次按 1.6–2.3 / 2.3–4 / 4–6 / 6–10s 的波浪分配，避免全部落在4.4–5.95s回退带。
- **分组多镜**：同场连续 3–5 个 `[Shot N]` 放进一条 H3 任务（建议8–12s，最多345帧/14.375s），`groupShots` 记录每个 atSec/shotSize/cameraAngle/cameraMove/blocking/propState；关键精确动作另做2–4.5s单镜；后续组/单镜 `mode:'fl2va'`，自动取上一镜尾帧；`drama_render.sync` 自动 scene detect 回写 `actualCutsSec/cutDeltasSec/cutWarnings`（实测常晚0.04–0.38s，字幕/台词按实测校正）。详见 `group-multishot-workflow.md`。
- **lint**：项目 `pacingPreset`（realistic-drama / stylized-wide / handheld-thriller / sci-fi-action / auto）驱动 `drama_shots.check.pace`，按真实 sub-shot 统计推拉占比、wide/full/close/insert 比例、运镜种类、均值/中位/时长带；`groupErrors/groupWarnings/groupMissing/fl2vaAlignMissing/fl2vaMissingFirstFrame` 逐项修。
- **参考卡与道具**：资产卡是chest-up胸像（768×1024，正脸中位约占画面高30.6%），全身/动作戏需另备全身卡或纯t2va；参考图里的手机/自拍杆/伞会被ref2va带回——丢失后用空手/无道具参考图或改t2va，并在 prompt 写 `no phone…`；`propState` 记账。群众议论用同框2–3人、画外重叠，禁止每人一条孤立单人镜轮流念。
