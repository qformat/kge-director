# 大师导演语法手册（精简版）

> 本手册只保留五位大师的独特调度语法与选型决策表；通用景别/机位/运镜/对白/防穿帮/接戏/最终配乐统一归口 `camera-grammar.md`、`group-multishot-workflow.md` 与 `SKILL.md`，这里不再重复。

> 写分镜前先读 `camera-grammar.md`；只有项目 `directorStyle` 非 auto 或需要按大师语法选场时读本手册。

---

## 1. 五位大师：各自解决什么问题，H3 怎么写

> 只选一位作为项目 `directorStyle`，或者 `auto` 按场次选。**同一场戏不要中途换语法**；换语法只能跨场。

### 1.1 希区柯克 · Hitchcock —「观众先知道，角色后知道」

- **一句话**：把炸弹放在桌下先让观众看见，让角色在桌上聊天——悬念是等待的时长。
- **适用**：悬疑、跟踪、误认身份、密室、日常空间里的威胁、每一集结尾钩子。
- **签名语法**：信息差（观众知道 X，角色不知道 X）；「看 → 所见 → 反应」三镜一组的 POV；偷窥式前景遮挡（门缝/栏杆/百叶）；时钟声（滴水、钟摆、脚步）贯穿；暴力只给碎片（0.4–1.5s 短镜）而不是完整动作；最紧之后放一句轻台词/日常动作缓冲。
- **H3 提示词配方**：
  1. 先用 `wide shot` 交代房间地图（出口/藏身处/危险物各在哪）。
  2. `close-up` 给道具/危险源（同一景别每次重现：`the same tight close-up on the ticking clock by the door`）。
  3. 切回人物单人 3/4：`her eyes stay on the door off-frame left — never toward the lens.`
  4. 反打时保持 eyeline 镜像；下一镜 `blocking` 把角色向危险推进半步。
- **H3 句式**：`A wide shot maps the narrow apartment hallway: the camera sits at the far end looking down the corridor, the coat rack in the left foreground, the door at frame right.`；`Cut to a close-up of the dropped key beneath the radiator.`（逐镜时把这句拆给对应镜的 `endState/startState`）
- **节奏**：ASL 4–9s；延迟段落用 3–5 个可数节拍（每个 1–3s）；揭示前 1–2s 的环境声先到。
- **配乐**：整集只布一条「时钟」低频/弦乐单音，张力爬升但不盖过对白；不要每镜换曲。
- **别用**：血浆喷溅/慢动作展示暴力（不展示过程，只展示后果和碎片）。
- 参考：[希区柯克式镜头语言要点](https://www.bilibili.com/opus/267444946350071064)、[《夺命索》长镜头分析](https://www.bilibili.com/video/BV1uP411477V/)、[OmniAiLab 希区柯克预设](https://github.com/aiskillstore/marketplace/blob/f108f525068de829cc136d341bda212011761326/skills/threerocks/sweety-handdraw-video/dependencies/omniailab-ai-director/examples/director-presets/02_%E5%B8%8C%E5%8C%BA%E6%9F%AF%E5%85%8B.md)。

### 1.2 库布里克 · Kubrick —「让空间比人更有权力」

- **一句话**：广角、单点透视、对称与匀速推轨——人被压进几何里，观众被要求冷静分析。
- **适用**：科幻/制度/心理恐怖、长走廊/舱体/大厅/军事营房、失控的理性、仪式感场面。
- **签名语法**：中轴构图+消失点在画面正中（走廊两壁收束到中央）；广角深焦（背景和前景都清晰）；成排均匀硬光（高照度，无柔软雾光）；每场一个高饱和色块（如全白走廊里的一抹红）；摄影机**只做匀速直线推轨或完全静止**，无手持无绕拍无变速；长凝视；同一动作仪式化重复 3 次，每次一个细节变化。
- **H3 提示词配方**：
  1. 先写「空间代表什么制度」一句（不进 prompt）：例如「白色走廊 = 无形的公司秩序」。
  2. 景别 `symmetrical wide shot`；`cameraAngle: one-point perspective / eye-level`；`cameraMove: Push In (slow constant)`。
  3. prompt 写 `The camera is centered on the vanishing point of a long white corridor; both walls converge symmetrically at frame center; two small figures stand exactly on the center axis... The camera pushes in at a constant slow speed with small amplitude along the axis, no acceleration, no handheld.`
  4. 照明 `even fluorescent ceiling lights in rows, bright clean white walls; a single red chair at the center`。
  5. 长镜 8–14s；重复 3 次拍同一构图但换一个细节（椅子从空到坐人、液体的红色…）。
- **H3 句式**：`A perfectly symmetrical wide shot down a pale blue corridor, vanishing point dead center; ... The camera glides forward along the axis at a constant slow speed, no handheld, ending on a centered close-up of her face.`
- **节奏**：不靠快切；一个段落的末尾回到开场**相同机位**只换内容，制造闭环。
- **配乐**：整段同一音色/持续低音，不要跟着动作做「音效式配乐」；可以在长凝视里让低频渐变。
- **别用**：手持晃动/斜角度/大广角贴脸歪曲；未给空间几何的走廊（H3 容易崩成普通房间）。
- 参考：[《闪灵》对称与单点透视解析](https://news.qq.com/rain/a/20260206A06W0L00)、[OmniAiLab 库布里克预设](https://github.com/aiskillstore/marketplace/blob/f108f525068de829cc136d341bda212011761326/skills/threerocks/sweety-handdraw-video/dependencies/omniailab-ai-director/examples/director-presets/03_%E5%BA%93%E5%B8%83%E9%87%8C%E5%85%8B.md)。

### 1.3 黑泽明 · Kurosawa —「天气与阵型是主角，等待比爆发长」

- **一句话**：长焦把人群压成横向的带，让风雨泥作用在身体上；决定性一击只有 0.3–1s，然后 3–8s 的静止收尾。
- **适用**：史诗、群像、战斗、恶劣天气、阶级压迫、英雄牺牲；一边是队列/人群的场面。
- **签名语法**：横向运动（队列从画左横穿到画右）；方向全段一致（除非插入明确转身镜）；中长焦压缩人群成「一堵墙」；深焦、6:1 以上硬反差；天气作用到布料/步态/视线/声音四件事；机位与人物同高、不俯视弱者；打斗靠**阵型**，不是贴身乱打；暴力的后果比暴力本身长；雨里先站 10s 再动手。
- **H3 提示词配方**：
  1. 场景先写一张阵型图：`wide shot at eye level from across the muddy road: the defenders stand in a tight horizontal line at frame left, the attackers as a dark compressed wall at frame right...`
  2. 景别 `full shot` 或 `wide shot`；cameraMove `Pan Right slowly` / `Tracking Shot` 横向；写 `The camera stays at shoulder height, never looking down on the villagers.`
  3. 天气动词落到身体：`rain slaps their wet sleeves onto their shoulders; wind pushes the sleeves across their faces; their boots sink into the mud, each step slower`. 不要出现「dry」。
  4. 击打：`In a single fast beat, the blade strike lands off-frame center; then the shot holds still for three seconds on the rain pooling around the fallen spear.`（一击 0.3–1s → 3–8s 静止）
  5. 如果要学黑泽明的 wipe（画面被前景棚布/墙/人群横扫遮住完成转场）：可在 `transitionIn` 用 `wipeleft`/`wiperight`，或者 prompt 写 `a passing cart wipes across the frame`。
- **H3 句式**：`A wide shot from a low but level camera: a column of farmers forms a tight horizontal band across the middle ground, compressed against the grey rain by a long lens; the camera pans slowly with them, keeping the same screen direction.`
- **节奏**：等待段 ≥ 战斗段（50–60%）；打斗镜头 2–5s；暴风眼后给静止。
- **配乐**：鼓点只做「阵型心跳」；雨声是主声床；音乐留给等待和收尾，不要给每下打击配乐。
- **别用**：手持贴身混战/升格慢动作杀戮/没有阵型图的群架。
- 参考：[黑泽明电影讲解](https://www.bilibili.com/opus/411841570745091973)、[《七武士》影片分析](https://www.bilibili.com/opus/1013837393983176711)、[OmniAiLab 黑泽明预设](https://github.com/aiskillstore/marketplace/blob/f108f525068de829cc136d341bda212011761326/skills/threerocks/sweety-handdraw-video/dependencies/omniailab-ai-director/examples/director-presets/04_%E9%BB%91%E6%B3%BD%E6%98%8E.md)。

### 1.4 斯科塞斯 · Scorsese —「摄影机被欲望拖着走；上升配乐，坠落抽掉」

- **一句话**：稳定器长镜带观众穿过入口→关卡→私密房间；上升段用音乐蒙太奇 1.5–3s 短切踩拍，崩塌段抽掉音乐把镜头拉长。
- **适用**：犯罪/都市人物、道德坠落、圈层生态、入会/进入一个世界、叙述性旁白（第一人称、自辩式、不可靠）。
- **签名语法**：有目的的机器运动（稳定器长镜/推轨/急推），不是呼吸式手持；摄影机明确起点、速度曲线（慢起、中段快、硬停）和落点；广角特写空间感；实用光源互相打架的 5:1 光比（酒吧红/钠黄/后厨绿）；上升段 1.5–3s 短镜配流行歌踩鼓点，坠落段 8–15s 无音乐长镜、饱和度降；暴力短促 0.5–2s 笨拙有后果；到最后失去一样具体的东西。
- **H3 提示词配方**：
  1. 写一条**入口路线**：`The camera tracks backward ahead of <Subject 1> through the crowded club entrance, past the bouncer's nod, through the red-lit back hallway, and stops hard at the closed kitchen door.` （一路上背景贴着人物滑动：`the background streams past behind him`）
  2. `blocking` 写清楚谁在哪扇门旁（空间关卡＝社会规则）。
  3. 速度曲线：`The camera starts slow, then speeds up through the corridor, and stops abruptly on a tight close-up of his face.`
  4. 旁白：`<Subject 1>'s voice (S1) talks over the scene, smooth and self-justifying`；裁到单个镜头时写 `his lips stay closed, his eyes stay on the door off-frame right` —— 不可靠旁白是画外音，不是对镜头说话。
  5. 上升段：2–3s 多镜切换（`[Shot 2] At 00:02.000, the camera cuts to...`）可写在同一个 t2va/ref2va 提示中；若是逐镜生成，就在剪辑里用短时长+音乐节拍剪。
- **H3 句式**：`The camera tracks backward smoothly in front of him as he pushes through the red-lit crowd; the foreground shoulders slide past the lens; it stops abruptly on his knuckles tightening around the cash.`
- **配乐**：整集成片一条连续 BGM，按段落起伏（先上升后下坠：先鼓点/主题推进，后段抽掉只留低音或留白——在 `drama_music` 的 prompt 写 `builds with driving drums in the middle, drops to sparse low strings near the ending`）。
- **别用**：无动机手持漂移；把犯罪拍成无代价的酷炫。
- 参考：[斯科塞斯《恐怖角》拉片](https://www.bilibili.com/video/av37512488/)、[《花月杀手》摄影谈](https://www.bilibili.com/opus/958834028502319104)、[OmniAiLab 斯科塞斯预设](https://github.com/aiskillstore/marketplace/blob/f108f525068de829cc136d341bda212011761326/skills/threerocks/sweety-handdraw-video/dependencies/omniailab-ai-director/examples/director-presets/05_%E6%96%AF%E7%A7%91%E5%A1%9E%E6%96%AF.md)。

### 1.5 斯皮尔伯格 · Spielberg —「先拍看见的人，再拍被看见的东西」

- **一句话**：奇观永远排在第二；三层纵深（前景/中景/背景）让观众始终知道危险在哪、出口在哪。
- **适用**：冒险、科幻奇观、灾难、家庭情感、儿童视角、需要观众认同主角的段落。
- **签名语法**：反应前置——先给人物 1.5–3s 的「看」的镜头（面部/眼睛 off-frame），再切「被看见的东西」；三层纵深（前景道具/虚焦人群、中景主角、背景威胁或出口）；机位有时降到儿童眼高（约 1–1.3 m）仰看世界；平滑稳定器（非手持），一戏最多一次升降；硬光柱穿过薄雾/尘（来自命名光源：走廊顶灯/车灯/探照灯）；温暖段 3:1、威胁段撤补光到 8:1；硬切为主，剪在反应上不在揭示上；音乐单人物动机早 1–2s 进入；威胁先闻其声后见其形 3–8s；奇观后立刻切一个手/物件特写把规模拉回人。
- **H3 提示词配方**：
  1. 反应镜：`A close-up of <Subject 1> at frame left, eyes fixed up on something off-frame upper right — never toward the lens; his eyebrows lift, lips parting in a silent breath.` 镜头 `slow push in`。
  2. 揭示镜：`A wide shot through foreground power lines: <Subject 2> stands small at frame right in mid-ground, the huge saucer rising behind him in the far background, a lit exit sign at frame left edge.` cameraMove `Crane Up slowly` 最后给全景。
  3. 三层纵深 prompt 必有一句 `in the blurred foreground ..., in the midground ..., in the background ...`。
  4. 光源写名字：`the single sodium streetlamp at the alley mouth behind him` 而非 `mysterious light`。
  5. 低角度儿童视线：`the camera is at a child's eye level, about one meter high, looking up at ...`。
  6. 奇观后立刻插 `insert shot`（颤抖的手/掉落物/门缝漏光）。
- **H3 句式**：`A medium close-up of the boy at frame right, the camera at his eye level, a blurred bicycle handlebar in the left foreground; his eyes stay fixed on something off-frame left, never toward the lens. In the background the forest is softly out of focus.`
- **节奏**：动作 3–7s、情绪 5–9s；障碍升级而不是剪得更快；每个动作段结束前给 1.5–3s 的消化镜头。
- **配乐**：一条 BGM 带一个清晰主题，由远及近（`starts soft, builds to a warm brass motif in the middle, resolves gently at the end`）。
- **别用**：手持摇晃/绕拍（除非物理冲击那几帧）；无动机的广角大奇观；光线平均的平板。
- 参考：[《侏罗纪公园》长镜头分析](https://www.bilibili.com/video/BV1Nt4y1y7uZ/)、[《大白鲨》摄影与剪辑](https://www.empireonline.com/movies/features/jaws-filmmaking-101/)、[OmniAiLab 斯皮尔伯格预设](https://github.com/aiskillstore/marketplace/blob/f108f525068de829cc136d341bda212011761326/skills/threerocks/sweety-handdraw-video/dependencies/omniailab-ai-director/examples/director-presets/01_%E6%96%AF%E7%9A%AE%E5%B0%94%E4%BC%AF%E6%A0%BC.md)。

---

## 2. 选型决策表（自动 / 手动）

| 戏的戏剧问题 | 选 | 起手式 | 镜头时长建议 |
| --- | --- | --- | --- |
| 观众知道但角色不知道的威胁 | 希区柯克 | 地图 wide → 危险物 close → 人物看画外 | 4–9s，延迟 3–5 拍 |
| 人被制度/几何吞没 | 库布里克 | 对称 wide，消失点居中，匀速推/静止 | 8–14s 长凝视 |
| 群像/战斗/天气与阶级 | 黑泽明 | 横向阵型 full/wide，长焦压缩，风雨打身 | 等待 8–20s、战斗 2–5s |
| 进入一个圈层/上升与坠落 | 斯科塞斯 | 稳定器长镜穿三道门，急停；蒙太奇 1.5–3s | 上升短、坠落长 |
| 奇观/冒险/家庭/儿童视角 | 斯皮尔伯格 | 反应 close → 三层纵深 reveal；低机位/硬光柱 | 反应 1.5–3s、动作 3–7s |
| 普通对白/过场（不想太风格化） | 中性主镜头 | 单人 3/4 侧 or profile two-shot + 干净轴线 + cut on action | 4–8s |

- **`directorStyle` 是项目级默认**（`auto` = 让助手按上表逐场选）；**换风格只跨场**，同一场别混两个语法。
- 无论选谁，`camera-grammar.md §10` 的防穿帮规则与 `drama_shots` 的字段都必须填。

---


---

## 3. 资料来源

- 大师技巧预设（仅作方法参考，本手册已用自己的话重写）：OmniAiLab AI Director 开源示例，[aiskillstore/marketplace director-presets](https://github.com/aiskillstore/marketplace/tree/f108f525068de829cc136d341bda212011761326/skills/threerocks/sweety-handdraw-video/dependencies/omniailab-ai-director/examples/director-presets)（希区柯克/库布里克/黑泽明/斯科塞斯/斯皮尔伯格等 20 位）。
- 公开视频/文章参考：
  - 希区柯克：《惊魂记》镜头与悬疑元素分析（B站专栏 https://m.bilibili.com/opus/267444946350071064 ）；《夺命索》长镜头（B站 BV1uP411477V）。
  - 库布里克：《闪灵》对称构图与单点透视（新京报/腾讯新闻 https://news.qq.com/rain/a/20260206A06W0L00 ）；《2001太空漫游》单点透视与对称（B站专栏 https://www.bilibili.com/opus/383400593664048152 ）。
  - 黑泽明：黑泽明电影讲解（B站专栏 https://www.bilibili.com/opus/411841570745091973 ）；《七武士》分析（B站专栏 https://www.bilibili.com/opus/1013837393983176711 ）。
  - 斯科塞斯：《恐怖角》拉片（B站 av37512488）；《花月杀手》摄影指导普列托访谈（B站专栏 https://www.bilibili.com/opus/958834028502319104 ）。
  - 斯皮尔伯格：《侏罗纪公园》与斯皮尔伯格长镜头（B站 BV1Nt4y1y7uZ）；Jaws 摄影与剪辑（Empire https://www.empireonline.com/movies/features/jaws-filmmaking-101/ ）。
- 通用电影语法（180° 轴线、30° 规则、动作切/匹配剪、establishing shot 等）为电影学院通识，h3-prompt-base.md / camera-grammar.md 为 H3 官方写法来源。
- 用户此前《持械入宋》《归墟》的讨论与 `camera-grammar.md §10` 的实测结论继续有效。
