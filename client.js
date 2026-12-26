window.__ModuleLoader__.load({
  id: 'dsh-tela-h3-director',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useMemo } = React;

    /* ------------------------------------------------------------ i18n */

    const ZH = {
      'panel.title': '一条过 · H3 导演台',
      'tab.script': '剧本', 'tab.cast': '角色 · 音色', 'tab.shots': '分镜', 'tab.final': '成片',
      'stage.concept': '立项', 'stage.script': '剧本', 'stage.cast': '角色',
      'stage.storyboard': '分镜', 'stage.render': '生成', 'stage.assemble': '合成', 'stage.done': '完成',
      'status.pending': '待生成', 'status.running': '生成中', 'status.done': '完成', 'status.failed': '失败',
      'mode.t2va': '文生', 'mode.fl2va': '首尾帧', 'mode.ref2va': '参考',
      'route.native': 'H3 原生对白', 'route.timbre': '音色参考', 'route.tts': 'TTS 对口型',
      'route.title': '台词音频路线', 'route.ttsHint': '还没有配音：在对话里让助手生成（drama_tts）',
      'import.button': '导入小说/剧本', 'import.title': '导入小说或剧本',
      'import.path': '文件路径（.txt / .md / .docx）', 'import.name': '剧名（可选）',
      'import.submit': '导入并立项', 'import.hint': '导入后助手会分析主线、角色与爽点，给出改编方案供你确认，再进入剧本阶段。',
      'import.mode.paste': '直接粘贴文本', 'import.mode.file': '选择文件',
      'import.paste': '粘贴小说 / 剧本文字', 'import.pastePh': '把小说或剧本全文直接粘贴到这里…（只有 1 集时最方便）',
      'import.chars': '字', 'import.file': '本地文件（.txt / .md / .docx）',
      'import.chooseFile': '选择文件…', 'import.reading': '读取中…', 'import.picked': '已选择：', 'import.noPick': '未选择文件',
      'import.pathOr': '或输入本地文件绝对路径', 'import.needText': '请先粘贴小说或剧本文字',
      'import.needFile': '请选择文件或填写文件路径', 'import.badType': '只支持 .txt / .md / .docx 文件',
      'import.fileTooBig': '文件太大（上限 20MB）',
      'meta.source': '原著', 'meta.chars': '字',
      'ref.button': '生成参考图', 'ref.busy': '生成中（约1–3分钟）…',
      'engine.off': '引擎未连接', 'engine.idle': '引擎空闲', 'engine.busy': '生成中',
      'engine.offhint': 'h3-studio 尚未运行；提交生成任务后将自动启动。',
      'new.title': '创建短剧项目',
      'new.hero': '把脑海里的故事，拍成一部 AI 短剧',
      'new.heroBody': '定好集数、时长和画风，创建项目后在一条过里和助手对话；分镜、生成、成片，进度实时可见。',
      'kit.open': '套件管家', 'kit.close': '返回导演台', 'kit.title': '运行环境与模型', 'kit.sub': '统一管理本机运行环境：检查必需组件、下载并校验缺失资源，完成后自动接入导演台。',
      'kit.refresh': '重新检查', 'kit.download': '下载缺失权重', 'kit.downloading': '下载中…', 'kit.cancel': '取消',
      'kit.allReady': '必需组件已就绪', 'kit.needAttention': '部分必需组件尚未就绪，请先完成安装',
      'kit.required': '必需', 'kit.optional': '可选', 'kit.ready': '就绪', 'kit.missing': '未安装', 'kit.partial': '部分就绪',
      'kit.checking': '正在检查运行环境…', 'kit.license': '模型与引擎不随插件分发；安装或使用前请阅读并遵守对应许可证。', 'kit.finished': '下载完成，已校验文件大小',
      'kit.failed': '下载失败', 'kit.manual': '下载源尚未接入', 'kit.done': '已完成',
      'nav.quick': '快速生成', 'nav.project': '导演台 · 项目', 'nav.kit': '套件管家',
      'new.name': '剧名', 'new.namePh': '例如：重生回到高考前',
      'new.synopsis': '大致内容', 'new.synopsisPh': '一句话故事：主角 + 目标 + 阻碍。',
      'new.genre': '题材（可多选）', 'new.tone': '基调', 'new.audience': '受众', 'new.aspect': '画幅',
      'new.quickStart': '快速模板（点一下自动填好下面规格，可再手动改）',
      'preset.scifi': '科幻大片 · 奥创式', 'preset.scifi.desc': '科幻 + 超级英雄 + 人工智能 · 横屏 16:9 · 90 秒 · 1 集 · 塞林结构',
      'preset.rebirth': '重生逆袭爽剧', 'preset.rebirth.desc': '重生逆袭 + 都市 · 竖屏 · 3 集 × 60 秒 · 高德曼结构',
      'preset.romance': '都市甜宠', 'preset.romance.desc': '甜宠 + 都市 · 竖屏 · 3 集 × 60 秒 · 怀德结构',
      'preset.mystery': '悬疑罪案（今日说法风）', 'preset.mystery.desc': '悬疑 + 刑侦 + 真实案件改编 · 竖屏 · 1 集 × 30 秒 · 唐恩结构',
      'preset.ancient': '古装权谋', 'preset.ancient.desc': '古装 + 权谋 · 竖屏 · 3 集 × 60 秒',
      'new.genreOptional': '题材（可多选；拿不准可留空，助手会帮你定）',
      'new.scifiHint': '科幻怎么选：① AI/机器人失控 → 人工智能；② 英雄团战（复联/奥创式）→ 超级英雄，可再叠「科幻」「人工智能」；③ 机甲／巨型机器人 → 机甲；④ 外星人入侵／文明接触 → 外星文明；⑤ 未来都市／霓虹 → 赛博朋克；⑥ 末日求生 → 末世废土 或 末日生存；⑦ 太空 → 星际冒险；⑧ 穿越 → 时空穿越；⑨ 规则怪谈／高概念反转 → 规则怪谈。',
      'new.advanced': '更多选项：风格 / 画质 / 画幅 / 基调 / 受众 / 导演与编剧语法（默认已配好，可不改）',
      'new.summary': '当前配置',
      'new.style': '画面风格', 'new.episodesLabel': '先做几集（试水批，后面可续做）', 'new.durationLabel': '每集时长（秒）',
      'new.episodes': '先做几集（试水批，后面可续做）', 'new.duration': '每集时长（秒）', 'new.style': '风格', 'new.custom': '自定义',
      'new.epUnit': ' 集', 'new.styleCustom': '自定义风格描述（如「水墨漫画」「赛博朋克 3D」）',
      'new.errPlan': '请先选择集数、每集时长和风格',
      'new.submit': '创建项目', 'new.submitting': '创建中…',
      'new.cancel': '取消', 'new.button': '新建项目', 'new.errTitle': '请填写剧名',
      'new.quality': '画质', 'quality.draft': '快速出片', 'quality.hd': '高清', 'quality.uhd': '超清 1080P',
      'quality.size.draft': '576×1024 / 832×480 / 768×768', 'quality.size.hd': '864×1536 / 1280×736 / 1024×1024', 'quality.size.uhd': '1152×2048 / 1920×1088 / 1440×1440',
      'aspect.vertical': '9:16 竖屏', 'aspect.horizontal': '16:9 横屏', 'aspect.square': '1:1 方形',
      'guide.next': '下一步', 'guide.copy': '复制提示词', 'guide.copied': '已复制',
      'delete.button': '删除项目', 'delete.confirm': '确认删除（连带工作区）', 'delete.cancel': '取消',
      'guide.concept': '项目已创建。先在右侧对话里确认本批制作方案（集数/时长/风格/题材/受众），确认前助手不会开始写剧本。这是试水批，不是全剧结局，随时可以续做下一批。',
      'guide.script': '剧本阶段。在右侧对话里打磨剧本，左边「剧本」页实时看内容。',
      'guide.cast': '角色阶段。让助手建角色资产卡（可点生成参考图）、登记音色参考（2–15秒干净人声）并绑定角色。',
      'guide.storyboard': '分镜阶段。让助手把剧本拆成 H3 结构化提示词分镜表，确认后再开始生成。',
      'guide.render': '生成阶段。让助手逐镜提交 h3-studio（单卡串行），每镜完成后预览、不满意重 roll。',
      'guide.assemble': '镜头齐了。让助手合成成片（拼接 + 配乐 + 字幕）。',
      'guide.done': '成片已完成，去「成片」页播放。想改哪一镜，直接告诉助手。',
      'stats.shots': '镜头', 'stats.voices': '音色', 'stats.cast': '角色', 'stats.duration': '镜头总长',
      'meta.episodes': '本批集数', 'meta.duration': '每集时长', 'style.label': '风格',
      'nextBatch.button': '续做下一批',
      'script.empty': '剧本还没有写。在右侧对话里让助手进入剧本阶段。',
      'cast.empty': '还没有角色。在右侧对话里让助手创建角色档案（外貌锚点 + 参考图 + 音色绑定）。',
      'voices.title': '音色参考库',
      'voices.empty': '音色库是空的。给助手一段 2–15 秒的干净人声（录音或音频文件），它会登记并绑定到角色。',
      'voices.hint': 'H3 参考生视频用 <Audio N> 锁定角色音色；同一角色全片用同一条参考。',
      'shots.empty': '还没有分镜。在右侧对话里让助手把剧本拆成分镜表。',
      'shots.expand': '详情', 'shots.collapse': '收起',
      'shots.epLabel': '第 {n} 集', 'shots.epCount': '{n} 镜', 'shots.epDone': '完成 {done}/{total}',
      'shots.epRunning': '生成中 {n}', 'shots.epPending': '待生成 {n}', 'shots.epFailed': '失败 {n}',
      'shots.epExpand': '展开本集', 'shots.epCollapse': '收起本集',
      'shots.groupBadge': '组内 {n} 镜', 'shots.groupSub': '组内文字分镜（atSec 为计划切点）',
      'shots.groupCut': '实测', 'shots.groupWarn': '切点有偏差', 'shots.propState': '道具状态',
      'shots.dialogue': '台词', 'shots.prompt': 'H3 提示词', 'shots.refs': '参考素材',
      'shots.reveal': '打开文件位置', 'shots.ask': '让助手修改', 'shots.estimate': '预计',
      'final.empty': '还没有成片。完成镜头生成后，让助手执行合成。',
      'final.title': '成片', 'final.srt': '字幕 SRT', 'final.shots': '镜头数', 'final.episode': '集',
      'meta.aspect': '画幅', 'meta.genre': '题材', 'meta.tone': '基调',
      'loading': '加载中…', 'error': '加载失败',
      'voice.bind': '绑定音色', 'voice.none': '未绑定音色',
      'cast.ref': '参考图', 'cast.noref': '无参考图', 'sec': '秒',
      'chat.title': '项目对话', 'chat.placeholder': '和导演助手对话…（Enter 发送，Shift+Enter 换行）',
      'chat.send': '发送', 'chat.stop': '停止', 'chat.running': '助手正在处理…', 'chat.empty': '在下面输入消息开始项目对话；未选的集数/时长/风格可以在这里让助手用问答帮你确认。',
      'chat.hint': 'Enter 发送', 'chat.loadOlder': '加载更早的消息', 'chat.you': '你', 'chat.assistant': '导演助手',
      'chat.thinking': '思考', 'chat.tool': '工具调用',
      'q.title': '助手提问', 'q.open': '等待回答', 'q.continued': '待回答', 'q.custom': '或输入自定义回答…',
      'q.submit': '提交回答', 'q.needPick': '请先选择选项或填写回答', 'q.openOriginal': '到普通对话回答',
      'q.openNote': '这张卡片还在等待窗口内，暂时不能从面板提交：可点「到普通对话回答」，或稍等片刻再提交。',
      'q.blocked': '等待回答（提交后会把你的选择发给助手继续）',
      'tab.assets': '场景·道具',
      'queue.start': '批量渲染待生成', 'queue.progress': '队列', 'queue.failed': '失败', 'queue.stop': '停止队列', 'stop.button': '停止生成',
      'shot.edit': '编辑', 'shot.rerender': '重新生成', 'shot.hd': '超清重渲染', 'shot.chain': '接上一镜尾帧', 'shot.version': '版本',
      'refTurbo.label': '4步生成（固定 · AnyFlow2）', 'refTurbo.hint': '导演台固定 4 步生成：ref2va 一律走 AnyFlow2 4-step LoRA（euler / cfg1.0 / shift 12:3 / spark on），t2va/fl2va 走 pi-H3 4步；不提供/不再询问 25 步。',
      'edit.title': '标题', 'edit.duration': '时长（秒）', 'edit.seed': 'seed', 'edit.mode': '模式', 'edit.route': '音频路线',
      'edit.prompt': 'H3 提示词', 'edit.dialogue': '台词（每行：角色|台词|开始秒|结束秒）', 'edit.save': '保存修改', 'edit.cancel': '取消',
      'assets.empty': '还没有场景/道具/服装资产。在右侧对话里让助手添加（drama_asset）。',
      'asset.kind.scene': '场景', 'asset.kind.prop': '道具', 'asset.kind.costume': '服装', 'asset.gen': '生成参考图', 'asset.busy': '生成中…',
      'post.title': '后期与合成', 'post.bgm': '配乐音频路径（可选）', 'post.volume': '配乐音量', 'post.burn': '烧录字幕（ASS 样式）',
      'post.fontSize': '字号（留空=自动）', 'post.fontColor': '字幕颜色 #RRGGBB', 'post.outline': '描边颜色', 'post.marginV': '底部边距',
      'post.transition': '转场', 'post.transition.none': '硬切', 'post.transition.fade': '淡入淡出', 'post.fadeSec': '转场秒',
      'post.episode': '第几集', 'post.run': '合成', 'post.running': '合成中…',
      'post.asyncNote': '烧录字幕 + 淡入淡出转场会重新编码整集，耗时约几十秒到几分钟',
      'new.directorStyle': '导演风格（镜头语法）',
      'new.screenwriterStyle': '编剧风格（叙事结构）',
      'screenwriter.auto': '自动·按题材', 'screenwriter.wilder': '比利·怀德·铺垫反讽', 'screenwriter.coen': '科恩兄弟·连锁反噬', 'screenwriter.towne': '罗伯特·唐恩·悬疑线索', 'screenwriter.goldman': '威廉·高德曼·目标反转', 'screenwriter.serling': '罗德·塞林·高概念',
      'meta.screenwriter': '编剧语法', 'script.outline': '故事大纲 / 因果节拍表',
      'director.auto': '自动·按场次混用', 'director.hitchcock': '希区柯克·悬念', 'director.kubrick': '库布里克·对称', 'director.kurosawa': '黑泽明·群像/天气', 'director.scorsese': '斯科塞斯·运动/音乐', 'director.spielberg': '斯皮尔伯格·纵深/反应',
      'edit.continuity': '接戏 / 转场',
      'edit.shotSize': '景别', 'edit.cameraAngle': '机位角度', 'edit.cameraMove': '运镜',
      'edit.blocking': '空间调度（画左/右/前景/纵深 + 朝向）',
      'edit.eyelineDir': '视线方向', 'edit.eyelineTarget': '看谁/看什么',
      'edit.startState': '开场状态（承接上镜）', 'edit.endState': '结束状态（交给下镜）',
      'edit.transitionIn': '入点转场', 'edit.transitionDur': '转场时长（秒）',
      'edit.eyeline.left': '画左', 'edit.eyeline.right': '画右', 'edit.eyeline.up': '向上', 'edit.eyeline.down': '向下', 'edit.eyeline.away': '背离/背后', 'edit.eyeline.camera': '直视镜头（仅刻意）', 'edit.eyeline.none': '未设',
      'trans.cut': '硬切 cut', 'trans.dissolve': '叠化 dissolve', 'trans.fade': '交叉淡化 fade', 'trans.fadeblack': '黑场 fadeblack', 'trans.fadewhite': '白闪 fadewhite', 'trans.wipeleft': '左划 wipeleft', 'trans.wiperight': '右划 wiperight', 'trans.slideleft': '左滑 slideleft', 'trans.slideright': '右滑 slideright',
      'music.title': '整集配乐（ACE-Step 1.5）', 'music.hint': '统一在成片阶段生成一条连续配乐：镜头提示词的 non_diegetic_music 写 N/A，只留现场声；BGM 只在这里配一次，合成时自动混入并淡入淡出。',
      'music.prompt': '配乐描述（英文 tags）', 'music.bpm': 'BPM', 'music.gen': '生成配乐', 'music.busy': '配乐生成中…', 'music.ready': '已配乐', 'music.noModel': '未安装 ACE-Step 模型',
      'post.transition.auto': '按分镜 transitionIn',
      'meta.director': '导演语法',
    };
    const EN = {
      'panel.title': 'H3 Director',
      'tab.script': 'Script', 'tab.cast': 'Cast & voices', 'tab.shots': 'Storyboard', 'tab.final': 'Final cut',
      'stage.concept': 'Concept', 'stage.script': 'Script', 'stage.cast': 'Cast',
      'stage.storyboard': 'Storyboard', 'stage.render': 'Render', 'stage.assemble': 'Assemble', 'stage.done': 'Done',
      'status.pending': 'Pending', 'status.running': 'Rendering', 'status.done': 'Done', 'status.failed': 'Failed',
      'mode.t2va': 'T2VA', 'mode.fl2va': 'FL2VA', 'mode.ref2va': 'Ref2VA',
      'route.native': 'H3 native', 'route.timbre': 'Voice ref', 'route.tts': 'TTS lip-sync',
      'route.title': 'Dialogue audio route', 'route.ttsHint': 'No dub yet: ask the assistant in chat (drama_tts)',
      'import.button': 'Import novel/script', 'import.title': 'Import novel or script',
      'import.path': 'File path (.txt / .md / .docx)', 'import.name': 'Title (optional)',
      'import.submit': 'Import & create', 'import.hint': 'The assistant analyzes plot, characters and hooks, proposes an adaptation plan for your confirmation, then writes the script.',
      'import.mode.paste': 'Paste text', 'import.mode.file': 'Choose file',
      'import.paste': 'Paste novel / script text', 'import.pastePh': 'Paste the full novel or script here… (fastest for a single episode)',
      'import.chars': 'chars', 'import.file': 'Local file (.txt / .md / .docx)',
      'import.chooseFile': 'Choose file…', 'import.reading': 'Reading…', 'import.picked': 'Selected: ', 'import.noPick': 'No file chosen',
      'import.pathOr': 'Or enter an absolute local path', 'import.needText': 'Paste some novel or script text first',
      'import.needFile': 'Choose a file or enter a file path', 'import.badType': 'Only .txt / .md / .docx files are supported',
      'import.fileTooBig': 'File is too large (max 20MB)',
      'meta.source': 'Source', 'meta.chars': 'chars',
      'ref.button': 'Generate reference image', 'ref.busy': 'Generating…',
      'engine.off': 'Engine offline', 'engine.idle': 'Engine idle', 'engine.busy': 'Rendering',
      'engine.offhint': 'h3-studio is not running. It starts automatically when a generation task is submitted.',
      'new.title': 'New drama project',
      'new.hero': 'Turn a story in your head into an AI short drama',
      'new.heroBody': 'Pick episodes, duration and style, then create the project and chat with the assistant inside H3 Director. Storyboard, render and final cut, with progress in view.',
      'kit.open': 'Engine kit', 'kit.close': 'Back to director', 'kit.title': 'Runtime environment & models', 'kit.sub': 'Manage the local runtime environment: verify required components, download and validate missing resources, and connect them to the director automatically.',
      'kit.refresh': 'Re-check', 'kit.download': 'Download missing weights', 'kit.downloading': 'Downloading…', 'kit.cancel': 'Cancel',
      'kit.allReady': 'Required components are ready', 'kit.needAttention': 'Some required components are missing. Please complete installation first.',
      'kit.required': 'Required', 'kit.optional': 'Optional', 'kit.ready': 'Ready', 'kit.missing': 'Missing', 'kit.partial': 'Partial',
      'kit.checking': 'Checking the runtime environment…', 'kit.license': 'Models and engines are not distributed with the plugin. Read and comply with each license before installing or using them.', 'kit.finished': 'Download complete, size verified',
      'kit.failed': 'Download failed', 'kit.manual': 'Download source not connected yet', 'kit.done': 'Done',
      'nav.quick': 'Quick Studio', 'nav.project': 'Director · Projects', 'nav.kit': 'Engine Kit',
      'new.name': 'Title', 'new.namePh': 'e.g. Reborn Before the Exam',
      'new.synopsis': 'Rough idea', 'new.synopsisPh': 'One line: protagonist + goal + obstacle.',
      'new.genre': 'Genre (multi)', 'new.tone': 'Tone', 'new.audience': 'Audience', 'new.aspect': 'Aspect',
      'new.quickStart': 'Quick templates (fill the specs below; still editable)',
      'preset.scifi': 'Sci-fi blockbuster · Ultron-style', 'preset.scifi.desc': 'Sci-fi + superhero + AI · 16:9 · 90s · 1 ep · Serling structure',
      'preset.rebirth': 'Rebirth revenge drama', 'preset.rebirth.desc': 'Rebirth + city · vertical · 3 × 60s · Goldman structure',
      'preset.romance': 'Urban romance', 'preset.romance.desc': 'Sweet romance + city · vertical · 3 × 60s · Wilder structure',
      'preset.mystery': 'True-crime mystery', 'preset.mystery.desc': 'Mystery + detective + true case · vertical · 1 × 30s · Towne structure',
      'preset.ancient': 'Costume power drama', 'preset.ancient.desc': 'Costume + power struggle · vertical · 3 × 60s',
      'new.genreOptional': 'Genre (multi; leave blank if unsure — the assistant will help)',
      'new.scifiHint': 'Picking sci-fi: ① rogue AI/robot → 人工智能; ② hero team battle (Avengers/Ultron) → 超级英雄, add 科幻 + 人工智能; ③ mecha/giant robot → 机甲; ④ alien invasion/contact → 外星文明; ⑤ neon future city → 赛博朋克; ⑥ wasteland survival → 末世废土 or 末日生存; ⑦ space → 星际冒险; ⑧ time travel → 时空穿越; ⑨ rule-based horror/twist → 规则怪谈.',
      'new.advanced': 'More options: look / quality / aspect / tone / audience / director & screenwriter grammar (defaults pre-set)',
      'new.summary': 'Current setup',
      'new.style': 'Look / style', 'new.episodesLabel': 'Episodes this batch (trial run; more later)', 'new.durationLabel': 'Duration per episode (s)',
      'new.episodes': 'Episodes this batch (trial run; more later)', 'new.duration': 'Duration per episode (s)', 'new.style': 'Style', 'new.custom': 'Custom',
      'new.epUnit': ' ep', 'new.styleCustom': 'Custom style description (e.g. ink-wash comic, cyberpunk 3D)',
      'new.errPlan': 'Please choose episodes, duration and style first',
      'new.submit': 'Create project', 'new.submitting': 'Creating…',
      'new.cancel': 'Cancel', 'new.button': 'New project', 'new.errTitle': 'Please enter a title',
      'new.quality': 'Quality', 'quality.draft': 'Fast draft', 'quality.hd': 'HD', 'quality.uhd': 'UHD 1080P',
      'quality.size.draft': '576×1024 / 832×480 / 768×768', 'quality.size.hd': '864×1536 / 1280×736 / 1024×1024', 'quality.size.uhd': '1152×2048 / 1920×1088 / 1440×1440',
      'aspect.vertical': '9:16 vertical', 'aspect.horizontal': '16:9 wide', 'aspect.square': '1:1 square',
      'guide.next': 'Next step', 'guide.copy': 'Copy prompt', 'guide.copied': 'Copied',
      'delete.button': 'Delete project', 'delete.confirm': 'Confirm delete (+workspace)', 'delete.cancel': 'Cancel',
      'guide.concept': 'Project created. Confirm this batch\'s plan in the chat at right (episodes/duration/style/genre). This is a trial batch, not the series finale — you can continue with the next batch anytime.',
      'guide.script': 'Script stage. Refine the script in chat; the Script tab on the left shows content live.',
      'guide.cast': 'Cast stage. Ask the assistant to build character cards (generate reference images), register voice references and bind them.',
      'guide.storyboard': 'Storyboard stage. Ask the assistant to break the script into H3-structured shots; confirm before rendering.',
      'guide.render': 'Render stage. The assistant submits shots one by one (single GPU); preview each clip and re-roll if needed.',
      'guide.assemble': 'All shots ready. Ask the assistant to assemble the final cut (concat + music + subtitles).',
      'guide.done': 'Final cut is ready — play it in the Final tab. Tell the assistant which shot to revise.',
      'stats.shots': 'Shots', 'stats.voices': 'Voices', 'stats.cast': 'Cast', 'stats.duration': 'Total shot length',
      'meta.episodes': 'Episodes in batch', 'meta.duration': 'Per episode', 'style.label': 'Style',
      'nextBatch.button': 'Make next batch',
      'script.empty': 'No script yet. Ask the assistant to start the script stage in the chat.',
      'cast.empty': 'No characters yet. Ask the assistant to create character cards.',
      'voices.title': 'Voice reference library',
      'voices.empty': 'The library is empty. Give the assistant a 2–15s clean voice clip to register and bind to a character.',
      'voices.hint': 'H3 Ref2VA uses <Audio N> to lock a character voice; keep one reference per character across the film.',
      'shots.empty': 'No storyboard yet. Ask the assistant to break the script into shots.',
      'shots.expand': 'Details', 'shots.collapse': 'Collapse',
      'shots.epLabel': 'Episode {n}', 'shots.epCount': '{n} shots', 'shots.epDone': 'Done {done}/{total}',
      'shots.epRunning': 'Rendering {n}', 'shots.epPending': 'Pending {n}', 'shots.epFailed': 'Failed {n}',
      'shots.epExpand': 'Show episode', 'shots.epCollapse': 'Hide episode',
      'shots.groupBadge': '{n}-shot group', 'shots.groupSub': 'In-prompt shots (atSec = planned cuts)',
      'shots.groupCut': 'actual', 'shots.groupWarn': 'Cut offset', 'shots.propState': 'Prop state',
      'shots.dialogue': 'Dialogue', 'shots.prompt': 'H3 prompt', 'shots.refs': 'References',
      'shots.reveal': 'Reveal file', 'shots.ask': 'Ask assistant to revise', 'shots.estimate': 'est.',
      'final.empty': 'No final cut yet. Render shots, then ask the assistant to assemble.',
      'final.title': 'Final cut', 'final.srt': 'Subtitles SRT', 'final.shots': 'Shots', 'final.episode': 'ep',
      'meta.aspect': 'Aspect', 'meta.genre': 'Genre', 'meta.tone': 'Tone',
      'loading': 'Loading…', 'error': 'Load failed',
      'voice.bind': 'Voice', 'voice.none': 'No voice bound',
      'cast.ref': 'Reference', 'cast.noref': 'No reference image', 'sec': 's',
      'chat.title': 'Project chat', 'chat.placeholder': 'Talk to the director assistant… (Enter sends, Shift+Enter newline)',
      'chat.send': 'Send', 'chat.stop': 'Stop', 'chat.running': 'Assistant is working…', 'chat.empty': 'Type below to start the project chat. Unsettled episodes/duration/style can be confirmed here through Q&A.',
      'chat.hint': 'Enter to send', 'chat.loadOlder': 'Load older messages', 'chat.you': 'You', 'chat.assistant': 'Director assistant',
      'chat.thinking': 'Thinking', 'chat.tool': 'Tool',
      'q.title': 'Assistant asks', 'q.open': 'waiting', 'q.continued': 'pending', 'q.custom': 'Or type a custom answer…',
      'q.submit': 'Submit answer', 'q.needPick': 'Pick an option or type an answer first', 'q.openOriginal': 'Answer in the normal chat',
      'q.openNote': 'This question is still in its waiting window: use "Answer in the normal chat", or retry shortly.',
      'q.blocked': 'waiting for your answer (submitting sends your choice to the assistant)',
      'tab.assets': 'Scenes & props',
      'queue.start': 'Render pending', 'queue.progress': 'Queue', 'queue.failed': 'failed', 'queue.stop': 'Stop queue', 'stop.button': 'Stop render',
      'shot.edit': 'Edit', 'shot.rerender': 'Re-render', 'shot.hd': 'UHD re-render', 'shot.chain': 'Chain from prev', 'shot.version': 'Versions',
      'refTurbo.label': '4-step (fixed · AnyFlow2)', 'refTurbo.hint': 'Fixed 4-step generation: ref2va always uses the AnyFlow2 4-step LoRA; t2va/fl2va use pi-H3 4-step. The 25-step mode is not used or offered.',
      'edit.title': 'Title', 'edit.duration': 'Duration (s)', 'edit.seed': 'Seed', 'edit.mode': 'Mode', 'edit.route': 'Audio route',
      'edit.prompt': 'H3 prompt', 'edit.dialogue': 'Dialogue (one per line: character|text|startSec|endSec)', 'edit.save': 'Save changes', 'edit.cancel': 'Cancel',
      'assets.empty': 'No scene/prop/costume assets yet. Ask the assistant to add them (drama_asset).',
      'asset.kind.scene': 'Scene', 'asset.kind.prop': 'Prop', 'asset.kind.costume': 'Costume', 'asset.gen': 'Generate image', 'asset.busy': 'Generating…',
      'post.title': 'Finishing', 'post.bgm': 'BGM path (optional)', 'post.volume': 'BGM volume', 'post.burn': 'Burn subtitles (ASS style)',
      'post.fontSize': 'Font size (blank=auto)', 'post.fontColor': 'Subtitle color #RRGGBB', 'post.outline': 'Outline color', 'post.marginV': 'Bottom margin',
      'post.transition': 'Transition', 'post.transition.none': 'Cut', 'post.transition.fade': 'Fade', 'post.fadeSec': 'Fade sec',
      'post.episode': 'Episode', 'post.run': 'Assemble', 'post.running': 'Assembling…',
      'post.asyncNote': 'Burn-in subtitles and fade transitions re-encode the episode — may take minutes',
      'new.directorStyle': 'Director style (camera grammar)',
      'new.screenwriterStyle': 'Screenwriter style (story structure)',
      'screenwriter.auto': 'Auto · by genre', 'screenwriter.wilder': 'Billy Wilder · setup/payoff', 'screenwriter.coen': 'Coen Bros · chain reaction', 'screenwriter.towne': 'Robert Towne · clue chain', 'screenwriter.goldman': 'William Goldman · goal/reversal', 'screenwriter.serling': 'Rod Serling · high concept',
      'meta.screenwriter': 'Story grammar', 'script.outline': 'Outline / causal beats',
      'director.auto': 'Auto · mix by scene', 'director.hitchcock': 'Hitchcock · suspense', 'director.kubrick': 'Kubrick · symmetry', 'director.kurosawa': 'Kurosawa · weather/blocking', 'director.scorsese': 'Scorsese · motion/music', 'director.spielberg': 'Spielberg · depth/reaction',
      'edit.continuity': 'Continuity / transitions',
      'edit.shotSize': 'Shot size', 'edit.cameraAngle': 'Camera angle', 'edit.cameraMove': 'Camera move',
      'edit.blocking': 'Blocking (frame left/right/foreground/depth + facing)',
      'edit.eyelineDir': 'Eyeline', 'edit.eyelineTarget': 'Looking at',
      'edit.startState': 'Start state (from prev shot)', 'edit.endState': 'End state (to next shot)',
      'edit.transitionIn': 'Transition in', 'edit.transitionDur': 'Transition seconds',
      'edit.eyeline.left': 'left', 'edit.eyeline.right': 'right', 'edit.eyeline.up': 'up', 'edit.eyeline.down': 'down', 'edit.eyeline.away': 'away', 'edit.eyeline.camera': 'camera (deliberate)', 'edit.eyeline.none': 'unset',
      'trans.cut': 'cut', 'trans.dissolve': 'dissolve', 'trans.fade': 'fade', 'trans.fadeblack': 'fadeblack', 'trans.fadewhite': 'fadewhite', 'trans.wipeleft': 'wipeleft', 'trans.wiperight': 'wiperight', 'trans.slideleft': 'slideleft', 'trans.slideright': 'slideright',
      'music.title': 'Episode score (ACE-Step 1.5)', 'music.hint': 'One continuous score for the whole episode at finishing: set non_diegetic_music: N/A per shot, keep only diegetic sound. Generate BGM once here; assembly mixes it with fades.',
      'music.prompt': 'Score prompt (English tags)', 'music.bpm': 'BPM', 'music.gen': 'Generate score', 'music.busy': 'Generating score…', 'music.ready': 'Score ready', 'music.noModel': 'ACE-Step model missing',
      'post.transition.auto': 'Follow shot transitionIn',
      'meta.director': 'Director grammar',
    };

    const GENRE_GROUPS = [
      { label: '热门短剧', items: ['重生逆袭', '战神', '战神归来', '赘婿', '豪门', '甜宠', '虐恋', '追妻火葬场', '萌宝'] },
      { label: '都市 · 情感', items: ['都市', '职场', '商战', '家庭伦理', '青春校园', '治愈', '搞笑'] },
      { label: '悬疑 · 罪案', items: ['悬疑', '刑侦', '犯罪', '真实案件改编'] },
      { label: '科幻 · 超英', items: ['科幻', '人工智能', '超级英雄', '赛博朋克', '机甲', '外星文明', '末世', '末世废土', '末日生存', '星际冒险', '时空穿越', '规则怪谈'] },
      { label: '奇幻 · 修仙', items: ['奇幻', '修仙', '仙侠', '玄幻', '武侠'] },
      { label: '古装 · 历史', items: ['古装', '古风', '宫斗', '宅斗', '权谋', '历史'] },
    ];
    const GENRES = GENRE_GROUPS.flatMap((g) => g.items);
    const TONES = ['爽燃', '甜虐', '搞笑', '暗黑', '温情', '悬疑', '史诗燃', '治愈'];
    const AUDIENCES = ['男频', '女频', '全年龄'];
    const CREATE_PRESETS = [
      { key: 'scifi', genre: ['科幻', '超级英雄', '人工智能'], tone: '史诗燃', audience: '全年龄', aspect: '16:9', episodes: 1, durationSec: 90, style: 'live-action', quality: 'draft', directorStyle: 'auto', screenwriterStyle: 'serling' },
      { key: 'rebirth', genre: ['重生逆袭', '都市'], tone: '爽燃', audience: '男频', aspect: '9:16', episodes: 3, durationSec: 60, style: 'live-action', quality: 'draft', directorStyle: 'auto', screenwriterStyle: 'goldman' },
      { key: 'romance', genre: ['甜宠', '都市'], tone: '甜虐', audience: '女频', aspect: '9:16', episodes: 3, durationSec: 60, style: 'live-action', quality: 'draft', directorStyle: 'auto', screenwriterStyle: 'wilder' },
      { key: 'mystery', genre: ['悬疑', '刑侦', '真实案件改编'], tone: '悬疑', audience: '全年龄', aspect: '9:16', episodes: 1, durationSec: 30, style: 'live-action', quality: 'draft', directorStyle: 'auto', screenwriterStyle: 'towne' },
      { key: 'ancient', genre: ['古装', '权谋'], tone: '爽燃', audience: '全年龄', aspect: '9:16', episodes: 3, durationSec: 60, style: 'guofeng', quality: 'draft', directorStyle: 'auto', screenwriterStyle: 'goldman' },
    ];
    const STAGES = ['concept', 'script', 'cast', 'storyboard', 'render', 'assemble', 'done'];
    const STYLE_OPTIONS = [
      ['live-action', '真人写实·电影感'],
      ['anime', '二次元动漫'],
      ['pixar', '皮克斯 3D'],
      ['guofeng', '国风古风'],
      ['custom', '自定义'],
    ];

    function styleLabel(p) {
      if (!p || !p.style) return '—';
      if (p.style === 'custom') return p.styleCustom || '自定义';
      const hit = STYLE_OPTIONS.find((x) => x[0] === p.style);
      return hit ? hit[1] : p.style;
    }

    /** 工具参数一行摘要：action/name/projectId… 前两个有意义字段 */
    function summarizeArgs(name, raw) {
      try {
        const a = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
        const bits = [];
        for (const k of ['action', 'name', 'projectId', 'characterId', 'shotId', 'skill', 'query', 'filePath', 'command', 'id']) {
          if (typeof a[k] === 'string' && a[k]) { bits.push(String(a[k]).slice(0, 36)); if (bits.length >= 2) break; }
        }
        return bits.join(' · ');
      } catch { return ''; }
    }

    function shotVersionsClient(s) {
      if (Array.isArray(s.versions) && s.versions.length) return s.versions;
      if (s.output) return [{ n: 1, output: s.output, seed: s.seed, mode: s.mode, at: '' }];
      return [];
    }

    function parseDialogueText(txt) {
      const out = [];
      for (const raw of String(txt || '').split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) continue;
        const parts = line.split('|');
        const character = (parts[0] || '').trim();
        const text = (parts[1] || '').trim();
        if (!text) continue;
        const cue = { character, text };
        if (parts[2] !== undefined && parts[2].trim() !== '' && Number.isFinite(Number(parts[2]))) cue.startSec = Number(parts[2]);
        if (parts[3] !== undefined && parts[3].trim() !== '' && Number.isFinite(Number(parts[3]))) cue.endSec = Number(parts[3]);
        out.push(cue);
      }
      return out;
    }

    /* ------------------------------------------------------------ utils */

    const fileUrl = (p) => '/drama-director/file?path=' + encodeURIComponent(p);
    async function getJson(url) {
      const r = await fetch(url, { credentials: 'include' });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || String(r.status));
      return data;
    }
    async function postJson(url, body) {
      const r = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || String(r.status));
      return data;
    }

    function inline(text, keyBase) {
      const parts = String(text).split(/\*\*(.+?)\*\*/g);
      return parts.map((p, i) => (i % 2 === 1 ? h('strong', { key: keyBase + 'b' + i }, p) : p));
    }

    function Markdown({ text }) {
      const lines = String(text || '').split(/\r?\n/);
      const out = [];
      let list = null;
      const flush = () => { if (list) { out.push(h('ul', { key: 'ul' + out.length, className: 'dd-ul' }, list)); list = null; } };
      lines.forEach((raw, i) => {
        const line = raw.trimEnd();
        if (!line.trim()) { flush(); return; }
        if (/^---+$/.test(line.trim())) { flush(); out.push(h('hr', { key: 'hr' + i, className: 'dd-hr' })); return; }
        const hm = /^(#{1,4})\s+(.*)$/.exec(line);
        if (hm) { flush(); out.push(h('h' + Math.min(4, hm[1].length + 1), { key: 'h' + i, className: 'dd-h' }, inline(hm[2], 'h' + i))); return; }
        if (/^[-*]\s+/.test(line)) { (list = list || []).push(h('li', { key: 'li' + i }, inline(line.replace(/^[-*]\s+/, ''), 'li' + i))); return; }
        if (/^>\s?/.test(line)) { flush(); out.push(h('blockquote', { key: 'q' + i, className: 'dd-quote' }, inline(line.replace(/^>\s?/, ''), 'q' + i))); return; }
        flush();
        out.push(h('p', { key: 'p' + i, className: 'dd-p' }, inline(line, 'p' + i)));
      });
      flush();
      return h('div', { className: 'dd-md' }, out);
    }

    function Icon({ size = 20, active = false }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 36 36', 'aria-hidden': true,
        style: { display: 'block', opacity: active ? 1 : 0.72 },
      },
        h('path', { d: 'M7 9.5h22v5H7z', fill: 'currentColor' }),
        h('path', { d: 'M10.2 9.5h3.4l-2.2 5H8zM17 9.5h3.4l-2.2 5h-3.4zM23.8 9.5h3.4l-2.2 5h-3.4z', fill: 'var(--dsw-alias-bg-base, #fff)', opacity: 0.85 }),
        h('rect', { x: 7, y: 14.5, width: 22, height: 14, rx: 2, fill: 'currentColor' }),
        h('path', { d: 'M15.6 18.4l6.4 3.6-6.4 3.6z', fill: 'var(--dsw-alias-bg-base, #fff)' }),
      );
    }

    function Bar({ pct }) {
      return h('div', { className: 'dd-bar' }, h('div', { className: 'dd-bar-fill', style: { width: Math.max(2, Math.min(100, pct)) + '%' } }));
    }

    const fmtBytes = (n) => {
      const v = Number(n) || 0;
      if (v >= 1073741824) return (v / 1073741824).toFixed(2) + ' GB';
      if (v >= 1048576) return (v / 1048576).toFixed(1) + ' MB';
      if (v >= 1024) return (v / 1024).toFixed(1) + ' KB';
      return v + ' B';
    };

    /* ------------------------------------------------------ quick studio */

    const QUICK_KINDS = [
      { id: 'video', label: '创作视频', sub: 'MiniMax H3 · 本地 tela', ph: '想拍一条什么样的视频？例如：黄昏的海边码头，一只橘猫慵懒地伸了个懒腰，镜头缓缓推近，海风轻拂，远处有轮船的汽笛声。' },
      { id: 'image', label: '创作图片', sub: 'Krea 2 Turbo · 本地 ComfyUI', ph: '想要一张什么样的画面？例如：雨后的江南小巷，青石板路反着暖色灯光，一位撑着油纸伞的红衣女子回眸，电影感，浅景深。' },
      { id: 'music', label: '创作音乐', sub: 'ACE-Step 1.5 · 本地 ComfyUI', ph: '用英文 tags 描述音乐，例如：epic cinematic orchestral score, dark heroic, 90 bpm, low brass, taiko drums, racing strings, instrumental, no vocals' },
    ];
    const QUICK_EXAMPLES = {
      video: ['一只橘猫在夕阳下的屋顶伸懒腰，镜头缓缓推近，暖金色光线，远处城市虚化。', '雨夜霓虹街道，一位穿黑色长风衣的女子撑伞走过水洼，镜头低角度跟拍，电影感，冷蓝色调。'],
      image: ['雨后的江南小巷，青石板路反着暖色灯光，撑油纸伞的红衣女子回眸，电影感，浅景深。', '白色背景上的产品静物：一瓶磨砂玻璃香水，柔和的侧逆光，高级质感，极简构图。'],
      music: ['epic cinematic orchestral score, dark heroic, 90 bpm, low brass, taiko drums, racing strings, instrumental, no vocals', 'warm lo-fi hip hop, mellow electric piano, soft vinyl crackle, relaxed night mood, 82 bpm, instrumental'],
    };
    const QUICK_VIDEO_MODES = [
      ['t2va', '文生视频'], ['i2v', '图生视频'], ['multi', '多主体'], ['audio', '音生视频'],
    ];
    const QUICK_MODE_LABEL = { t2va: '文生视频', i2v: '图生视频', multi: '多主体', audio: '音生视频' };

    function fmtQuickTime(n) {
      try { return new Date(n).toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
    }
    function fmtQuickDur(totalSec) {
      const sec = Math.max(0, Math.round(Number(totalSec) || 0));
      const m = Math.floor(sec / 60), s = sec % 60;
      return m > 0 ? `${m} 分 ${String(s).padStart(2, '0')} 秒` : `${s} 秒`;
    }
    function fmtQuickClock(totalSec) {
      const sec = Math.max(0, Math.floor(Number(totalSec) || 0));
      return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
    }

    function QuickPanel({ t }) {
      const [kind, setKind] = useState('video');
      const [prompts, setPrompts] = useState({ video: '', image: '', music: '' });
      const prompt = prompts[kind] || '';
      const setPrompt = (value) => setPrompts((p) => ({ ...p, [kind]: value }));
      const [s, setS] = useState({ aspect: '16:9', quality: 'hd', seconds: 5, seed: '', imgAspect: '1:1', duration: 20, bpm: 90, lyrics: '', videoMode: 't2va', firstFrame: null, refImages: [], audioRef: null });
      const [data, setData] = useState({ jobs: [], active: false });
      const [err, setErr] = useState('');
      const [busy, setBusy] = useState(false);
      const [uploadBusy, setUploadBusy] = useState('');
      const [cancelBusy, setCancelBusy] = useState(false);
      const [copiedId, setCopiedId] = useState('');
      const [tick, setTick] = useState(0);
      const [nowMs, setNowMs] = useState(Date.now());
      const set = (patch) => setS((v) => ({ ...v, ...patch }));
      const cur = QUICK_KINDS.find((k) => k.id === kind) || QUICK_KINDS[0];
      const anyRunning = (data.jobs || []).some((j) => j.status === 'running' || j.status === 'queued');
      useEffect(() => {
        if (!anyRunning) return undefined;
        setNowMs(Date.now());
        const timer = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(timer);
      }, [anyRunning]);

      const onPick = async (e, uploadKind, target) => {
        const picked = Array.from(e.target.files || []);
        try { e.target.value = ''; } catch {}
        const max = target === 'firstFrame' || uploadKind === 'audio' ? 1 : target === 'audioRefs' ? 2 : 4;
        const files = picked.slice(0, max);
        if (!files.length) return;
        setUploadBusy(uploadKind); setErr('');
        try {
          for (const file of files) {
            if (file.size > 25 * 1024 * 1024) throw new Error(`「${file.name}」超过 25MB，请压缩后再上传`);
            const dataUrl = await new Promise((resolve, reject) => {
              const fr = new FileReader();
              fr.onload = () => resolve(String(fr.result || ''));
              fr.onerror = () => reject(new Error('读取文件失败'));
              fr.readAsDataURL(file);
            });
            const r = await postJson('/drama-director/quick/upload', { kind: uploadKind, name: file.name, dataUrl });
            const item = { path: r.path, url: r.url, name: file.name };
            if (target === 'firstFrame') set({ firstFrame: item });
            else if (target === 'audio') set({ audioRef: item });
            else setS((v) => v.refImages.length >= max ? v : ({ ...v, refImages: [...v.refImages, item] }));
          }
        } catch (e2) { setErr(String((e2 && e2.message) || e2)); }
        finally { setUploadBusy(''); }
      };

      useEffect(() => {
        let alive = true;
        let timer = null;
        const load = async () => {
          try { const d = await getJson('/drama-director/quick/jobs'); if (!alive) return; setData(d); if (d.active) timer = setTimeout(load, 1800); else timer = setTimeout(load, 5000); }
          catch { if (alive) timer = setTimeout(load, 5000); }
        };
        load();
        return () => { alive = false; if (timer) clearTimeout(timer); };
      }, [kind, tick]);

      const submit = async () => {
        if (!prompt.trim() || busy || data.active) return;
        setBusy(true); setErr('');
        try {
          const vm = s.videoMode || 't2va';
          if (kind === 'video') {
            if (vm === 'i2v' && !s.firstFrame) throw new Error('图生视频需要先上传一张首帧图片');
            if (vm === 'multi' && !s.refImages.length) throw new Error('多主体模式至少需要上传 1 张主体参考图');
            if (vm === 'audio' && !s.audioRef) throw new Error('音生视频需要先上传一段驱动音频');
          }
          const body = { kind, prompt: prompt.trim(), seed: s.seed === '' ? 0 : Number(s.seed) };
          if (kind === 'video') {
            Object.assign(body, { aspect: s.aspect, quality: s.quality, durationSec: Number(s.seconds), mode: vm });
            if (vm === 'i2v') body.firstFrame = s.firstFrame.path;
            if (vm === 'multi') body.refImages = s.refImages.map((x) => x.path);
            if (vm === 'audio') { body.audioRef = s.audioRef.path; body.refImages = s.refImages.map((x) => x.path); }
          }
          if (kind === 'image') Object.assign(body, { aspect: s.imgAspect });
          if (kind === 'music') Object.assign(body, { durationSec: Number(s.duration), bpm: Number(s.bpm), lyrics: s.lyrics });
          await postJson('/drama-director/quick/generate', body);
          setTick((v) => v + 1);
        } catch (e) { setErr(String((e && e.message) || e)); }
        finally { setBusy(false); }
      };
      const removeJob = async (job) => {
        try {
          if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
            if (!window.confirm('删除这条作品？对应的视频/图片/音乐文件也会一起删除，不能恢复。')) return;
          }
          await postJson('/drama-director/quick/delete', { id: job.id });
          setData((d) => ({ ...d, jobs: (d.jobs || []).filter((x) => x.id !== job.id) }));
          setErr(''); setTick((v) => v + 1);
        } catch (e) { setErr(String((e && e.message) || e)); }
      };
      const cancelJob = async (job) => {
        if (cancelBusy) return;
        setCancelBusy(true); setErr('');
        try {
          await postJson('/drama-director/quick/cancel', { id: job.id });
          setData((d) => ({ ...d, jobs: (d.jobs || []).map((x) => x.id === job.id ? { ...x, stage: '正在停止…' } : x) }));
          setTick((v) => v + 1);
        } catch (e) { setErr(String((e && e.message) || e)); }
        finally { setCancelBusy(false); }
      };
      const copyJobPrompt = async (job) => {
        const text = String(job.prompt || '');
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          setCopiedId(job.id);
          setTimeout(() => setCopiedId((cur) => cur === job.id ? '' : cur), 1600);
        } catch (e) { setErr('复制失败：' + String((e && e.message) || e)); }
      };
      const reuseAsVideo = (job) => {
        if (!job || !job.output || job.status !== 'done') return;
        setErr('');
        const fileName = String(job.output).split(/[\\/]/).pop() || job.id;
        if (job.kind === 'image') {
          const w = Number(job.width) || 0, h = Number(job.height) || 0;
          const aspect = !w || !h ? '16:9' : Math.abs(w - h) < Math.max(w, h) * 0.08 ? '1:1' : w > h ? '16:9' : '9:16';
          set({ videoMode: 'i2v', aspect, firstFrame: { path: job.output, url: fileUrl(job.output), name: fileName }, refImages: [], audioRef: null });
        } else if (job.kind === 'music') {
          set({ videoMode: 'audio', seconds: 5, firstFrame: null, refImages: [], audioRef: { path: job.output, url: fileUrl(job.output), name: fileName } });
        } else return;
        setKind('video');
        try { const scroller = document.querySelector('.dd-page'); if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
      };

      const field = (label, control) => h('label', { className: 'dd-quick-field' }, h('span', null, label), control);
      const select = (value, values, onChange) => h('select', { value, onChange: (e) => onChange(e.target.value) }, values.map(([v, label]) => h('option', { key: v, value: v }, label)));

      const form = h('div', { className: 'dd-quick-form' },
        h('div', { className: 'dd-quick-card' },
          h('div', { className: 'dd-quick-types' }, QUICK_KINDS.map((k) => h('button', {
            key: k.id, type: 'button', className: 'dd-quick-type' + (kind === k.id ? ' is-on' : ''), onClick: () => { setKind(k.id); setErr(''); },
          }, h('span', { className: 'dd-quick-type-name' }, k.label), h('span', { className: 'dd-quick-type-sub' }, k.sub)))),
          h('textarea', {
            className: 'dd-quick-prompt', value: prompt, onChange: (e) => setPrompt(e.target.value),
            placeholder: kind === 'video' && s.videoMode === 'i2v' ? '上传一张首帧图，再描述画面接下来怎么动。例如：镜头缓缓推近，女子回眸微笑，油纸伞轻轻旋转，雨滴从伞沿滑落…'
              : kind === 'video' && s.videoMode === 'multi' ? '描述每个主体在做什么、场景与镜头。例如：第1张图的红衣女子和第2张图的白猫在雨夜街头并肩前行，镜头中景跟拍，暖色灯笼倒映在水洼里…'
              : kind === 'video' && s.videoMode === 'audio' ? '描述表演的画面与场景；上传的音频会作为 <Audio 1> 驱动口型、节奏与情绪。例如：舞台上暖色聚光灯下，歌手面对镜头深情演唱，镜头缓慢推近…'
              : cur.ph, maxLength: 6000, rows: kind === 'music' ? 4 : 5,
            onKeyDown: (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submit(); } },
          }),
          h('div', { className: 'dd-quick-examples' }, h('span', null, '试试：'), QUICK_EXAMPLES[kind].map((p, i) => h('button', { key: i, type: 'button', className: 'dd-quick-example', onClick: () => setPrompt(p) }, p.length > 34 ? p.slice(0, 34) + '…' : p))),
          h('div', { className: 'dd-quick-fields' },
            kind === 'video' ? h('span', { className: 'dd-quick-fields' },
              field('模型', h('div', { className: 'dd-quick-static' }, 'MiniMax H3 · 本地 tela')),
              field('创作模式', select(s.videoMode || 't2va', QUICK_VIDEO_MODES, (v) => set({ videoMode: v, firstFrame: null, refImages: [], audioRef: null }))),
              field('画面比例', select(s.aspect, [['16:9', '16:9 横屏'], ['9:16', '9:16 竖屏'], ['1:1', '1:1 方形']], (v) => set({ aspect: v }))),
              field('画质', select(s.quality, [['draft', '快速出片'], ['hd', '高清'], ['uhd', '超清 1080P']], (v) => set({ quality: v }))),
              field('视频秒数', select(String(s.seconds), [['5', '5 秒'], ['8', '8 秒'], ['10', '10 秒']], (v) => set({ seconds: v }))),
              field('seed（可空）', h('input', { type: 'number', className: 'dd-quick-input', placeholder: '随机', value: s.seed, onChange: (e) => set({ seed: e.target.value }) }))) : null,
            kind === 'image' ? h('span', { className: 'dd-quick-fields' },
              field('模型', h('div', { className: 'dd-quick-static' }, 'Krea 2 Turbo · 本地 ComfyUI')),
              field('画面比例', select(s.imgAspect, [['1:1', '1:1 方形'], ['3:4', '3:4 竖图'], ['4:3', '4:3 横图'], ['16:9', '16:9 横屏']], (v) => set({ imgAspect: v }))),
              field('seed（可空）', h('input', { type: 'number', className: 'dd-quick-input', placeholder: '随机', value: s.seed, onChange: (e) => set({ seed: e.target.value }) }))) : null,
            kind === 'music' ? h('span', { className: 'dd-quick-fields' },
              field('模型', h('div', { className: 'dd-quick-static' }, 'ACE-Step 1.5 · 本地 ComfyUI')),
              field('时长', select(String(s.duration), [['10', '10 秒'], ['20', '20 秒'], ['30', '30 秒'], ['45', '45 秒'], ['60', '60 秒']], (v) => set({ duration: v }))),
              field('BPM', h('input', { type: 'number', className: 'dd-quick-input', min: 30, max: 240, value: s.bpm, onChange: (e) => set({ bpm: e.target.value }) })),
              field('歌词（可空）', h('input', { type: 'text', className: 'dd-quick-input dd-quick-lyrics', placeholder: '纯器乐可留空；填歌词会生成带人声歌曲', value: s.lyrics, onChange: (e) => set({ lyrics: e.target.value }) }))) : null,
          ),
          kind === 'video' && s.videoMode && s.videoMode !== 't2va' ? h('div', { className: 'dd-quick-attach' },
            s.videoMode === 'i2v' ? h('div', { className: 'dd-quick-uploadrow' },
              h('label', { className: 'dd-quick-upload' }, uploadBusy === 'image' ? '上传中…' : (s.firstFrame ? '更换首帧图片' : '上传首帧图片'), h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/bmp', onChange: (e) => onPick(e, 'image', 'firstFrame') })),
              s.firstFrame ? h('div', { className: 'dd-quick-attachment' }, h('img', { src: s.firstFrame.url, alt: s.firstFrame.name }), h('span', null, s.firstFrame.name), h('button', { type: 'button', title: '移除', onClick: () => set({ firstFrame: null }) }, '×')) : null,
              h('span', { className: 'dd-quick-attach-note' }, '首帧图会作为视频的起始画面；尺寸会自动按所选画幅适配。')) : null,
            s.videoMode === 'multi' ? h('div', { className: 'dd-quick-uploadrow' },
              h('label', { className: 'dd-quick-upload' }, uploadBusy === 'image' ? '上传中…' : '添加主体参考图（1–4 张）', h('input', { type: 'file', multiple: true, accept: 'image/png,image/jpeg,image/webp,image/bmp', onChange: (e) => onPick(e, 'image', 'refs') })),
              s.refImages.length ? h('div', { className: 'dd-quick-attachments' }, s.refImages.map((x, i) => h('div', { key: x.path, className: 'dd-quick-attachment' }, h('img', { src: x.url, alt: x.name }), h('span', null, `图${i + 1} · ${x.name}`), h('button', { type: 'button', title: '移除', onClick: () => setS((v) => ({ ...v, refImages: v.refImages.filter((y) => y.path !== x.path) })) }, '×')))) : null,
              h('span', { className: 'dd-quick-attach-note' }, '第 1 张当作 <Picture 1>/<Subject 1>，第 2 张当作 <Picture 2>/<Subject 2>；提示词里直接写“第1张图的人物…”即可。')) : null,
            s.videoMode === 'audio' ? h('div', { className: 'dd-quick-uploadrow' },
              h('label', { className: 'dd-quick-upload' }, uploadBusy === 'audio' ? '上传中…' : (s.audioRef ? '更换音频' : '上传驱动音频'), h('input', { type: 'file', accept: 'audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/flac,audio/x-flac,audio/ogg,.wav,.mp3,.m4a,.flac,.ogg', onChange: (e) => onPick(e, 'audio', 'audio') })),
              s.audioRef ? h('div', { className: 'dd-quick-attachment dd-quick-audiochip' }, h('span', null, s.audioRef.name), h('button', { type: 'button', title: '移除', onClick: () => set({ audioRef: null }) }, '×')) : null,
              h('label', { className: 'dd-quick-upload' }, uploadBusy === 'image' ? '上传中…' : '加参考图（可选，最多 2 张）', h('input', { type: 'file', multiple: true, accept: 'image/png,image/jpeg,image/webp,image/bmp', onChange: (e) => onPick(e, 'image', 'audioRefs') })),
              s.refImages.length ? h('div', { className: 'dd-quick-attachments' }, s.refImages.map((x, i) => h('div', { key: x.path, className: 'dd-quick-attachment' }, h('img', { src: x.url, alt: x.name }), h('span', null, `参考图${i + 1}`), h('button', { type: 'button', title: '移除', onClick: () => setS((v) => ({ ...v, refImages: v.refImages.filter((y) => y.path !== x.path) })) }, '×')))) : null,
              h('span', { className: 'dd-quick-attach-note' }, '建议上传 5–15 秒清晰人声/歌曲（wav/flac 更稳）；音频作为 <Audio 1> forced，驱动口型与节奏。')) : null,
          ) : null,
          kind === 'video' && s.quality === 'uhd' ? h('div', { className: 'dd-quick-warn' }, '超清 1080P：16:9 输出 1920×1088（9:16 为 1152×2048、1:1 为 1440×1440）。该画质对显存容量与生成时间要求更高，建议先用 5 秒试跑，确认效果后再生成超清成片。') : null,
          err ? h('div', { className: 'dd-quick-err' }, err) : null,
          h('div', { className: 'dd-quick-submitrow' },
            h('span', { className: 'dd-quick-hint' }, uploadBusy ? '正在上传参考文件…' : data.active ? '已有生成任务正在处理，完成后将自动更新' : 'Ctrl / ⌘ + Enter 可快速提交'),
            h('button', { type: 'button', className: 'dd-quick-submit', disabled: busy || !!uploadBusy || data.active || !prompt.trim(), onClick: submit },
              uploadBusy ? '上传中…' : busy || data.active ? '生成中…' : kind === 'video' ? '生成视频' : kind === 'image' ? '生成图片' : '生成音乐'))),
        h('div', { className: 'dd-quick-historyhead' }, h('h3', null, '最近作品'), h('span', null, '生成结果自动保存在本机 · 最多显示最近 24 条')),
        data.jobs.length ? h('div', { className: 'dd-quick-grid' }, data.jobs.map((job) => {
          const running = job.status === 'running' || job.status === 'queued';
          const label = job.kind === 'video' ? '视频' : job.kind === 'image' ? '图片' : '音乐';
          const qmode = job.kind === 'video' ? (QUICK_MODE_LABEL[job.quickMode] || (job.mode === 't2va' ? '文生视频' : job.mode === 'fl2va' ? '图生视频' : job.mode === 'ref2va' ? '参考视频' : job.mode || '视频')) : '';
          const meta = job.kind === 'video' ? `${qmode} · ${job.width || '—'}×${job.height || '—'} · ${job.durationSec || '—'} 秒 · seed ${job.seed ?? '—'}`
            : job.kind === 'image' ? `${job.width || '—'}×${job.height || '—'} · seed ${job.seed ?? '—'}`
              : `${job.durationSec || '—'} 秒 · ${job.bpm || '—'} BPM · seed ${job.seed ?? '—'}`;
          const estimateSec = Number(job.estimateSec) || 0;
          const elapsedSec = running ? Math.max(0, (nowMs - Number(job.createdAt || nowMs)) / 1000) : Math.max(0, ((Number(job.finishedAt) || nowMs) - Number(job.createdAt || nowMs)) / 1000);
          const timePct = estimateSec ? Math.min(95, Math.max(2, Math.round((elapsedSec * 100) / estimateSec))) : 0;
          return h('article', { key: job.id, className: 'dd-quick-job is-' + job.status },
            h('div', { className: 'dd-quick-result' },
              job.output && job.status === 'done' && job.kind === 'image' ? h('img', { className: 'dd-quick-media', src: fileUrl(job.output), alt: job.prompt }) : null,
              job.output && job.status === 'done' && job.kind === 'video' ? h('video', { className: 'dd-quick-media', src: fileUrl(job.output), controls: true, preload: 'metadata' }) : null,
              job.output && job.status === 'done' && job.kind === 'music' ? h('div', { className: 'dd-quick-audio' }, h('div', { className: 'dd-quick-wave' }, '♪'), h('audio', { src: fileUrl(job.output), controls: true, preload: 'metadata' })) : null,
              running ? h('div', { className: 'dd-quick-progress' },
                h('div', { className: 'dd-quick-progress-top' }, h('strong', null, label + ' · ' + (job.stage || '生成中')), h('span', { className: 'dd-quick-elapsed' }, `已用时 ${fmtQuickClock(elapsedSec)}`)),
                h('div', { className: 'dd-quick-progressbar' + (estimateSec ? '' : ' is-indeterminate') }, h('div', estimateSec ? { style: { width: timePct + '%' } } : null)),
                h('div', { className: 'dd-quick-progress-foot' },
                  h('span', { className: 'dd-quick-progress-note' }, estimateSec ? `预计约 ${fmtQuickDur(estimateSec)}（按预估耗时显示进度条，实际以完成为准） · 生成在后台继续，可切换其他页面` : '正在处理，请稍候… · 生成在后台继续，可切换其他页面'),
                  h('button', { type: 'button', className: 'dd-quick-stop', disabled: cancelBusy || job.stage === '正在停止…', onClick: () => cancelJob(job) }, cancelBusy || job.stage === '正在停止…' ? '正在停止…' : '停止生成'))) : null,
              job.status === 'error' ? h('div', { className: 'dd-quick-errorbox' }, h('strong', null, label + ' · 没有生成成功'), h('span', null, job.error || '未知错误')) : null,
              job.status === 'cancelled' ? h('div', { className: 'dd-quick-cancelled' }, h('strong', null, label + ' · 已停止生成'), h('span', null, '本次没有保存产物，可以修改提示词或参数后重新提交。')) : null),
            h('div', { className: 'dd-quick-job-body' },
              h('div', { className: 'dd-quick-job-head' }, h('span', { className: 'dd-quick-kind' }, label), h('span', { className: 'dd-quick-status is-' + job.status }, job.status === 'done' ? '已完成' : job.status === 'running' ? '生成中' : job.status === 'queued' ? '排队中' : job.status === 'cancelled' ? '已停止' : '失败'), h('span', { className: 'dd-quick-time' }, fmtQuickTime(job.createdAt))),
              h('p', { className: 'dd-quick-job-prompt' }, job.prompt),
              h('div', { className: 'dd-quick-meta' }, h('span', null, job.model || ''), h('span', null, meta), job.finishedAt ? h('span', { className: 'dd-quick-duration' }, `耗时 ${fmtQuickDur(elapsedSec)}`) : null),
              job.status !== 'running' && job.status !== 'queued' ? h('div', { className: 'dd-quick-actions' },
                job.status === 'done' && job.output ? h('a', { className: 'dd-btn dd-btn-sm', href: fileUrl(job.output) + '&download=1', download: true }, '下载到本地') : null,
                job.status === 'done' && job.output && (job.kind === 'image' || job.kind === 'music') ? h('button', { className: 'dd-btn dd-btn-sm dd-quick-tovideo', type: 'button', title: job.kind === 'image' ? '用这张图片进入图生视频' : '用这段音乐进入音生视频', onClick: () => reuseAsVideo(job) }, '生成视频') : null,
                h('button', { className: 'dd-btn dd-btn-sm dd-quick-copy', type: 'button', onClick: () => copyJobPrompt(job) }, copiedId === job.id ? '已复制' : '复制提示词'),
                h('button', { className: 'dd-btn dd-btn-sm dd-quick-del', type: 'button', onClick: () => removeJob(job) }, '删除')) : null));
        })) : h('div', { className: 'dd-quick-empty' }, h('strong', null, '暂无作品'), h('span', null, '在上方选择创作类型并填写描述，提交后生成结果会显示在这里。')),
      );
      return h('div', { className: 'dd-quick-wrap' },
        h('div', { className: 'dd-quick-hero' },
          h('div', { className: 'dd-kicker' }, 'QUICK STUDIO  /  本地单次生成'),
          h('h2', null, '想拍什么，直接生成'),
          h('p', null, '无需创建项目，输入描述即可生成视频、图片或音乐；结果自动保存在最近作品，可直接预览和管理。')),
        form);
    }

    /* ------------------------------------------------------ engine kit */

    function KitPanel({ t }) {
      const [kit, setKit] = useState(null);
      const [err, setErr] = useState('');
      const [rev, setRev] = useState(0);
      const [busy, setBusy] = useState('');

      useEffect(() => {
        let alive = true;
        let timer = null;
        const load = async () => {
          try {
            const d = await getJson('/drama-director/kit');
            if (!alive) return;
            setKit(d); setErr('');
            if (d.job && d.job.status === 'running') timer = setTimeout(load, 1200);
          } catch (e) { if (alive) setErr(String((e && e.message) || e)); }
        };
        load();
        return () => { alive = false; if (timer) clearTimeout(timer); };
      }, [rev]);

      const install = async (id) => {
        setBusy(id); setErr('');
        try { await postJson('/drama-director/kit/install', { component: id }); setRev((v) => v + 1); }
        catch (e) { setErr(String((e && e.message) || e)); }
        finally { setBusy(''); }
      };
      const cancel = async () => {
        try { await postJson('/drama-director/kit/cancel', {}); setRev((v) => v + 1); }
        catch (e) { setErr(String((e && e.message) || e)); }
      };

      const job = kit && kit.job;
      const jobRunning = !!(job && job.status === 'running');
      const label = (st) => t('kit.' + (st === 'partial' ? 'partial' : st === 'ready' ? 'ready' : 'missing'));
      const items = (kit && kit.items) || [];
      return h('div', { className: 'dd-kit' },
        h('div', { className: 'dd-kit-hero' },
          h('div', { className: 'dd-kicker' }, 'ENGINE KIT  /  本地引擎与模型'),
          h('h2', null, t('kit.title')),
          h('p', null, t('kit.sub'))),
        err ? h('div', { className: 'dd-kit-alert' }, err) : null,
        !kit ? h('div', { className: 'dd-kit-loading' }, t('kit.checking')) :
          h('div', null,
            h('div', { className: 'dd-kit-summary ' + (kit.summary.allReady ? 'is-ready' : 'is-gap') },
              h('div', { className: 'dd-kit-score' }, h('strong', null, String(kit.summary.ready)), h('span', null, '/ ' + kit.summary.total)),
              h('div', { className: 'dd-kit-summary-text' },
                h('strong', null, kit.summary.allReady ? t('kit.allReady') : t('kit.needAttention')),
                h('span', null, '必需组件须全部就绪；可选组件不影响基本使用')),
              h('button', { className: 'dd-btn dd-btn-sm', onClick: () => setRev((v) => v + 1) }, t('kit.refresh'))),
            job ? h('div', { className: 'dd-kit-job is-' + job.status },
              h('div', { className: 'dd-kit-job-head' },
                h('strong', null, job.status === 'running' ? t('kit.downloading') + ' ' + job.current : job.status === 'completed' ? t('kit.finished') : job.status === 'error' ? t('kit.failed') : t('kit.done')),
                h('span', null, fmtBytes(job.bytesDone) + ' / ' + fmtBytes(job.bytesTotal)),
                job.status === 'running' ? h('button', { className: 'dd-btn dd-btn-sm', onClick: cancel }, t('kit.cancel')) : null),
              h('div', { className: 'dd-kit-progress' }, h('div', { className: 'dd-kit-progress-fill', style: { width: Math.max(1, Math.min(100, job.progress * 100)) + '%' } })),
              h('div', { className: 'dd-kit-job-msg' }, job.status === 'error' ? job.error : (job.message || ''))) : null,
            h('div', { className: 'dd-kit-grid' }, items.map((it, i) => h('article', { key: it.id, className: 'dd-kit-item is-' + it.status },
              h('div', { className: 'dd-kit-item-head' },
                h('span', { className: 'dd-kit-no' }, String(i + 1).padStart(2, '0')),
                h('span', { className: 'dd-kit-name' }, it.name),
                h('span', { className: 'dd-kit-state is-' + it.status }, label(it.status))),
              h('div', { className: 'dd-kit-role' }, it.role),
              h('div', { className: 'dd-kit-detail' }, it.detail),
              it.path ? h('div', { className: 'dd-kit-path' }, it.path) : null,
              it.hint ? h('div', { className: 'dd-kit-hint' }, it.hint) : null,
              h('div', { className: 'dd-kit-item-foot' },
                h('span', { className: 'dd-kit-tag' }, it.required ? t('kit.required') : t('kit.optional')),
                it.action ? h('button', { className: 'dd-btn dd-btn-primary dd-btn-sm', disabled: jobRunning || !!busy, onClick: () => install(it.id) }, busy === it.id || jobRunning ? t('kit.downloading') : t('kit.download')) : null))),
            h('div', { className: 'dd-kit-foot' }, t('kit.license'))))
      );
    }

    /* ------------------------------------------------------ create form */

﻿    function CreateForm({ t, onCreated, onCancel }) {
      const [title, setTitle] = useState('');
      const [synopsis, setSynopsis] = useState('');
      const [genre, setGenre] = useState([]);
      const [tone, setTone] = useState('爽燃');
      const [audience, setAudience] = useState('全年龄');
      const [aspect, setAspect] = useState('9:16');
      const [episodes, setEpisodes] = useState(3);
      const [customEp, setCustomEp] = useState('');
      const [durationSec, setDurationSec] = useState(60);
      const [customDur, setCustomDur] = useState('');
      const [style, setStyle] = useState('live-action');
      const [styleCustom, setStyleCustom] = useState('');
      const [quality, setQuality] = useState('draft');
      const [directorStyle, setDirectorStyle] = useState('auto');
      const [screenwriterStyle, setScreenwriterStyle] = useState('auto');
      const [preset, setPreset] = useState('');
      const [busy, setBusy] = useState(false);
      const [err, setErr] = useState('');

      const toggleGenre = (g) => setGenre((xs) => xs.includes(g) ? xs.filter((x) => x !== g) : [...xs, g]);
      const applyPreset = (p) => {
        setPreset(p.key); setGenre(p.genre); setTone(p.tone); setAudience(p.audience); setAspect(p.aspect);
        setEpisodes(p.episodes); setCustomEp(''); setDurationSec(p.durationSec); setCustomDur('');
        setStyle(p.style); setQuality(p.quality); setDirectorStyle(p.directorStyle); setScreenwriterStyle(p.screenwriterStyle);
        setErr('');
      };
      const submit = async (e) => {
        e.preventDefault();
        if (!title.trim()) { setErr(t('new.errTitle')); return; }
        if (!episodes || !durationSec || !style || (style === 'custom' && !styleCustom.trim())) { setErr(t('new.errPlan')); return; }
        setBusy(true); setErr('');
        try {
          const r = await postJson('/drama-director/create', {
            title: title.trim(), synopsis: synopsis.trim(), genre, tone, audience, aspect,
            episodes, episodeDurationSec: durationSec, style, styleCustom: style === 'custom' ? styleCustom.trim() : '',
            quality, directorStyle, screenwriterStyle,
          });
          onCreated(r.project);
        } catch (e2) { setErr(String(e2.message || e2)); }
        finally { setBusy(false); }
      };
      const styleText = style === 'custom' ? (styleCustom.trim() || t('new.custom')) : ((STYLE_OPTIONS.find((x) => x[0] === style) || ['', style])[1]);
      const aspectLabel = aspect === '16:9' ? t('aspect.horizontal') : aspect === '1:1' ? t('aspect.square') : t('aspect.vertical');
      const summary = [(episodes || '?') + ' × ' + (durationSec || '?') + t('sec'), styleText, aspectLabel, t('quality.' + quality), tone, t('director.' + directorStyle), t('screenwriter.' + screenwriterStyle)].join(' · ');

      return h('form', { className: 'dd-form', onSubmit: submit },
        h('div', { className: 'dd-form-title' }, t('new.title')),
        h('label', { className: 'dd-field' }, h('span', null, t('new.name')), h('input', { value: title, onChange: (e) => setTitle(e.target.value), placeholder: t('new.namePh'), maxLength: 60, autoFocus: true })),
        h('label', { className: 'dd-field' }, h('span', null, t('new.synopsis')), h('textarea', { value: synopsis, onChange: (e) => setSynopsis(e.target.value), placeholder: t('new.synopsisPh'), rows: 2, maxLength: 2000 })),
        h('div', { className: 'dd-field' },
          h('span', null, t('new.quickStart')),
          h('div', { className: 'dd-presets' }, CREATE_PRESETS.map((p) => h('button', {
            type: 'button', key: p.key, className: 'dd-preset' + (preset === p.key ? ' is-on' : ''),
            onClick: () => applyPreset(p),
          }, h('strong', null, t('preset.' + p.key)), h('span', { className: 'dd-preset-desc' }, t('preset.' + p.key + '.desc')))))),
        h('div', { className: 'dd-field' },
          h('span', null, t('new.genreOptional')),
          GENRE_GROUPS.map((g) => h('div', { key: g.label, className: 'dd-genre-group' },
            h('div', { className: 'dd-genre-label' }, g.label),
            h('div', { className: 'dd-chips' }, g.items.map((x) => h('button', {
              type: 'button', key: x, className: 'dd-chipbtn' + (genre.includes(x) ? ' is-on' : ''), onClick: () => toggleGenre(x),
            }, x)))))),
        h('div', { className: 'dd-small dd-muted dd-scifi-hint' }, t('new.scifiHint')),
        h('div', { className: 'dd-field' },
          h('span', null, t('new.episodesLabel')),
          h('div', { className: 'dd-chips' },
            [1, 3, 5, 10].map((n) => h('button', { type: 'button', key: n, className: 'dd-chipbtn' + (episodes === n ? ' is-on' : ''), onClick: () => { setEpisodes(n); setCustomEp(''); setPreset(''); } }, String(n) + t('new.epUnit'))),
            h('input', { type: 'number', min: 1, max: 200, className: 'dd-num', placeholder: t('new.custom'), value: customEp, onChange: (e) => { const v = e.target.value; setCustomEp(v); const n = Math.round(Number(v)); setEpisodes(n > 0 ? n : null); setPreset(''); } }))),
        h('div', { className: 'dd-field' },
          h('span', null, t('new.durationLabel')),
          h('div', { className: 'dd-chips' },
            [30, 60, 90, 120].map((n) => h('button', { type: 'button', key: n, className: 'dd-chipbtn' + (durationSec === n ? ' is-on' : ''), onClick: () => { setDurationSec(n); setCustomDur(''); setPreset(''); } }, String(n) + t('sec'))),
            h('input', { type: 'number', min: 10, max: 600, className: 'dd-num', placeholder: t('new.custom'), value: customDur, onChange: (e) => { const v = e.target.value; setCustomDur(v); const n = Math.round(Number(v)); setDurationSec(n > 0 ? n : null); setPreset(''); } }))),
        h('div', { className: 'dd-summary' }, h('span', { className: 'dd-label' }, t('new.summary')), ' ', h('span', { className: 'dd-small' }, summary)),
        h('details', { className: 'dd-advanced' },
          h('summary', null, t('new.advanced')),
          h('div', { className: 'dd-advanced-body' },
            h('div', { className: 'dd-field' },
              h('span', null, t('new.style')),
              h('div', { className: 'dd-chips' }, STYLE_OPTIONS.map(([key, label]) => h('button', { type: 'button', key, className: 'dd-chipbtn' + (style === key ? ' is-on' : ''), onClick: () => setStyle(key) }, label))),
              style === 'custom' ? h('input', { value: styleCustom, onChange: (e) => setStyleCustom(e.target.value), placeholder: t('new.styleCustom'), maxLength: 200 }) : null),
            h('div', { className: 'dd-field' },
              h('span', null, t('new.quality')),
              h('div', { className: 'dd-chips' }, ['draft', 'hd', 'uhd'].map((q) => h('button', { type: 'button', key: q, className: 'dd-chipbtn' + (quality === q ? ' is-on' : ''), onClick: () => setQuality(q) }, t('quality.' + q) + ' · ' + t('quality.size.' + q))))),
            h('div', { className: 'dd-form-row' },
              h('label', { className: 'dd-field' }, h('span', null, t('new.aspect')), h('select', { value: aspect, onChange: (e) => setAspect(e.target.value) }, h('option', { value: '9:16' }, t('aspect.vertical')), h('option', { value: '16:9' }, t('aspect.horizontal')), h('option', { value: '1:1' }, t('aspect.square')))),
              h('label', { className: 'dd-field' }, h('span', null, t('new.tone')), h('select', { value: tone, onChange: (e) => setTone(e.target.value) }, TONES.map((x) => h('option', { key: x, value: x }, x)))),
              h('label', { className: 'dd-field' }, h('span', null, t('new.audience')), h('select', { value: audience, onChange: (e) => setAudience(e.target.value) }, AUDIENCES.map((x) => h('option', { key: x, value: x }, x))))),
            h('div', { className: 'dd-field' },
              h('span', null, t('new.directorStyle')),
              h('div', { className: 'dd-chips' }, ['auto', 'hitchcock', 'kubrick', 'kurosawa', 'scorsese', 'spielberg'].map((d) => h('button', { type: 'button', key: d, className: 'dd-chipbtn' + (directorStyle === d ? ' is-on' : ''), onClick: () => setDirectorStyle(d) }, t('director.' + d))))),
            h('div', { className: 'dd-field' },
              h('span', null, t('new.screenwriterStyle')),
              h('div', { className: 'dd-chips' }, ['auto', 'wilder', 'coen', 'towne', 'goldman', 'serling'].map((d) => h('button', { type: 'button', key: d, className: 'dd-chipbtn' + (screenwriterStyle === d ? ' is-on' : ''), onClick: () => setScreenwriterStyle(d) }, t('screenwriter.' + d))))))),
        err ? h('p', { className: 'dd-err' }, err) : null,
        h('div', { className: 'dd-form-actions' },
          onCancel ? h('button', { type: 'button', className: 'dd-btn', onClick: onCancel }, t('new.cancel')) : null,
          h('button', { type: 'submit', className: 'dd-btn dd-btn-primary', disabled: busy }, busy ? t('new.submitting') : t('new.submit'))),
      );
    }

    /* ---------------------------------------------------------- import */

    function ImportForm({ t, onDone, onCancel }) {
      const [mode, setMode] = useState('paste');
      const [text, setText] = useState('');
      const [pickedName, setPickedName] = useState('');
      const [pickedBase64, setPickedBase64] = useState('');
      const [pickedChars, setPickedChars] = useState(0);
      const [file, setFile] = useState('');
      const [title, setTitle] = useState('');
      const [busy, setBusy] = useState(false);
      const [reading, setReading] = useState(false);
      const [err, setErr] = useState('');
      const fileRef = useRef(null);
      const onPick = async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        if (!['txt', 'md', 'docx'].includes(ext)) { setErr(t('import.badType')); e.target.value = ''; return; }
        if (f.size > 20 * 1024 * 1024) { setErr(t('import.fileTooBig')); e.target.value = ''; return; }
        setErr(''); setReading(true);
        try {
          if (ext === 'docx') {
            const dataUrl = await new Promise((res, rej) => {
              const r = new FileReader();
              r.onload = () => res(String(r.result || ''));
              r.onerror = () => rej(new Error('读取文件失败'));
              r.readAsDataURL(f);
            });
            setPickedBase64(dataUrl); setText(''); setPickedChars(f.size);
          } else {
            const tx = await f.text();
            setText(tx); setPickedBase64(''); setPickedChars(tx.length);
          }
          setPickedName(f.name);
          if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, '').slice(0, 60));
        } catch (e2) { setErr(String(e2.message || e2)); }
        finally { setReading(false); e.target.value = ''; }
      };
      const submit = async (e) => {
        e.preventDefault();
        const payload = { title: title.trim() || undefined };
        if (mode === 'paste') {
          if (!text.trim()) { setErr(t('import.needText')); return; }
          payload.text = text;
          if (pickedName) payload.fileName = pickedName;
        } else if (pickedBase64) {
          payload.contentBase64 = pickedBase64; payload.fileName = pickedName;
        } else if (pickedName && text.trim()) {
          payload.text = text; payload.fileName = pickedName;
        } else if (file.trim()) {
          payload.filePath = file.trim();
        } else { setErr(t('import.needFile')); return; }
        setBusy(true); setErr('');
        try { await postJson('/drama-director/import', payload); onDone(); }
        catch (e2) { setErr(String(e2.message || e2)); }
        finally { setBusy(false); }
      };
      const pickedLabel = pickedName
        ? t('import.picked') + pickedName + (pickedChars ? ' · ' + (pickedBase64 ? (Math.max(1, Math.round(pickedChars / 1024)) + ' KB') : (pickedChars + t('import.chars'))) : '')
        : t('import.noPick');
      return h('form', { className: 'dd-form', onSubmit: submit },
        h('div', { className: 'dd-form-title' }, t('import.title')),
        h('p', { className: 'dd-small dd-muted' }, t('import.hint')),
        h('div', { className: 'dd-chips' },
          h('button', { type: 'button', className: 'dd-chipbtn' + (mode === 'paste' ? ' is-on' : ''), onClick: () => { setMode('paste'); setErr(''); } }, t('import.mode.paste')),
          h('button', { type: 'button', className: 'dd-chipbtn' + (mode === 'file' ? ' is-on' : ''), onClick: () => { setMode('file'); setErr(''); } }, t('import.mode.file'))),
        mode === 'paste'
          ? h('label', { className: 'dd-field' },
              h('span', null, t('import.paste') + (text.trim() ? ' · ' + text.trim().length + t('import.chars') : '')),
              h('textarea', { rows: 9, value: text, onChange: (e) => setText(e.target.value), placeholder: t('import.pastePh'), autoFocus: true }))
          : h('div', { className: 'dd-field' },
              h('span', null, t('import.file')),
              h('input', { ref: fileRef, type: 'file', accept: '.txt,.md,.docx,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document', style: { display: 'none' }, onChange: onPick }),
              h('div', { className: 'dd-filepick' },
                h('button', { type: 'button', className: 'dd-btn dd-btn-primary', disabled: reading, onClick: () => fileRef.current && fileRef.current.click() }, reading ? t('import.reading') : t('import.chooseFile')),
                h('span', { className: 'dd-small dd-muted' }, pickedLabel)),
              h('label', { className: 'dd-field' }, h('span', null, t('import.pathOr')),
                h('input', { value: file, onChange: (e) => setFile(e.target.value), placeholder: 'D:\\小说\\xxx.txt' }))),
        h('label', { className: 'dd-field' }, h('span', null, t('import.name')),
          h('input', { value: title, onChange: (e) => setTitle(e.target.value), maxLength: 60 })),
        err ? h('p', { className: 'dd-err' }, err) : null,
        h('div', { className: 'dd-form-actions' },
          h('button', { type: 'button', className: 'dd-btn', onClick: onCancel }, t('new.cancel')),
          h('button', { type: 'submit', className: 'dd-btn dd-btn-primary', disabled: busy || reading }, busy ? t('new.submitting') : t('import.submit'))),
      );
    }

    /* --------------------------------------------------- question card */

    function QuestionCard({ t, item, onAnswer, onOpenOriginal }) {
      const qs = item.questions || [];
      const [sel, setSel] = useState({});
      const [custom, setCustom] = useState({});
      const [busy, setBusy] = useState(false);
      const [err, setErr] = useState('');
      const pick = (q, label) => {
        setSel((prev) => {
          const cur = prev[q.id] || [];
          if (q.multiSelect) return { ...prev, [q.id]: cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label] };
          return { ...prev, [q.id]: [label] };
        });
      };
      const submit = async () => {
        const answers = qs.map((q) => {
          const a = { id: q.id, selected: sel[q.id] || [] };
          const c = (custom[q.id] || '').trim();
          if (c) a.custom = c;
          return a;
        });
        if (answers.some((a) => !a.selected.length && !a.custom)) { setErr(t('q.needPick')); return; }
        setBusy(true); setErr('');
        try { await onAnswer(item.callId, answers); } catch (e) { setErr(String((e && e.message) || e)); }
        finally { setBusy(false); }
      };
      return h('div', { className: 'dd-qcard' },
        h('div', { className: 'dd-qcard-title' }, t('q.title') + ' · ' + (item.state === 'continued' ? t('q.continued') : item.state === 'blocked' ? t('q.blocked') : t('q.open'))),
        qs.map((q) => h('div', { key: q.id, className: 'dd-q' },
          q.header ? h('div', { className: 'dd-q-header' }, q.header) : null,
          h('div', { className: 'dd-q-text' }, q.question),
          q.detail ? h('div', { className: 'dd-small dd-muted' }, q.detail) : null,
          (q.options || []).length ? h('div', { className: 'dd-q-opts' }, q.options.map((o) => h('button', {
            key: o.label, type: 'button',
            className: 'dd-qopt' + ((sel[q.id] || []).includes(o.label) ? ' is-on' : ''),
            title: o.description || '',
            onClick: () => pick(q, o.label),
          }, o.label + (o.description ? ' — ' + o.description : '')))) : null,
          h('input', { className: 'dd-qcustom', placeholder: t('q.custom'), value: custom[q.id] || '', onChange: (e) => { const v = e.target.value; setCustom((p) => ({ ...p, [q.id]: v })); } }),
        )),
        err ? h('div', { className: 'dd-err' }, err) : null,
        h('div', { className: 'dd-q-actions' },
          h('button', { type: 'button', className: 'dd-btn dd-btn-primary dd-btn-sm', disabled: busy, onClick: submit }, busy ? '…' : t('q.submit')),
          item.state === 'open' && onOpenOriginal ? h('button', { type: 'button', className: 'dd-btn dd-btn-sm', onClick: onOpenOriginal }, t('q.openOriginal')) : null));
    }

    /* --------------------------------------------------- embedded chat */

    function ChatPane({ ctx, t, project, seed }) {
      const [sessionId, setSessionId] = useState('');
      const [entries, setEntries] = useState([]);
      const [running, setRunning] = useState(false);
      const [hasMore, setHasMore] = useState(false);
      const [err, setErr] = useState('');
      const [draft, setDraft] = useState('');
      const [sending, setSending] = useState(false);
      const [questions, setQuestions] = useState([]);
      const inputRef = useRef(null);
      const scrollRef = useRef(null);
      const projectId = project.id;

      // 首次挂载：确保项目有专属会话（不自动发消息，只把 kickoff 放进草稿）。
      useEffect(() => {
        let alive = true;
        (async () => {
          try {
            const r = await postJson('/drama-director/prepare-chat', { projectId });
            let sid = r.sessionId;
            const snap = ctx.sessions.list.getSnapshot();
            if (!sid || !snap.byId[sid]) {
              sid = await ctx.uiWorkspace.connectWorkspace(r.workspaceId);
              await postJson('/drama-director/link-session', { projectId, sessionId: sid });
              // connectWorkspace 可能把主面板导航到会话，切回导演台（对话是内嵌的，不离开本面板）
              try { ctx.layout.selectPanel('drama-director'); } catch {}
              if (alive) setDraft((d) => d || r.kickoff);
            }
            if (alive) setSessionId(sid);
          } catch (e) { if (alive) setErr(String(e.message || e)); }
        })();
        return () => { alive = false; };
      }, [projectId]);

      // 订阅会话快照 + 事件窗口。
      useEffect(() => {
        if (!sessionId) return;
        let alive = true;
        let cleanup = () => {};
        (async () => {
          try {
            const ref = ctx.sessions.retain(sessionId, { source: 'gateway', connection: true });
            const b = await ref.ready;
            if (!alive) { try { ref.release(); } catch {} return; }
            let qface = null;
            try {
              qface = b.session.projections && typeof b.session.projections.faceOf === 'function' ? b.session.projections.faceOf('userQuestions') : null;
            } catch {}
            const read = () => {
              try {
                const snap = b.session.getSnapshot();
                const win = b.eventSource.getSnapshot();
                setRunning(!!snap.running);
                setHasMore(!!win.hasMore);
                setEntries(win.entries || []);
              } catch {}
              try {
                if (qface) {
                  const v = qface.getSnapshot();
                  const active = v && (Array.isArray(v.active) ? v.active : (v.values && v.values.userQuestions && v.values.userQuestions.active));
                  setQuestions(Array.isArray(active) ? active : []);
                }
              } catch {}
            };
            read();
            const u1 = b.session.subscribe(read);
            const u2 = b.eventSource.subscribe(read);
            let u3 = null;
            try { if (qface) u3 = qface.subscribe(read); } catch {}
            cleanup = () => { try { u1(); } catch {} try { u2(); } catch {} try { if (u3) u3(); } catch {} try { ref.release(); } catch {} };
          } catch (e) { if (alive) setErr(String(e.message || e)); }
        })();
        return () => { alive = false; cleanup(); };
      }, [sessionId]);

      useEffect(() => {
        if (seed && seed.text) {
          setDraft(seed.text);
          try { if (inputRef.current) inputRef.current.focus(); } catch {}
        }
      }, [seed]);

      useEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      }, [entries.length, running]);

      const { items, pendingAsk } = useMemo(() => {
        const out = [];
        const pending = new Map();
        for (const ent of entries) {
          if (!ent || ent.type !== 'event') continue;
          const ev = ent.event;
          if (!ev || !ev.type) continue;
          if (ev.type === 'user/message') {
            const txt = ((ev.data && ev.data.content) || []).filter((b) => b && b.type === 'text').map((b) => b.text).join('\n').trim();
            if (txt) out.push({ kind: 'user', text: txt, key: 'u' + ev.seq });
          } else if (ev.type === 'assistant/message') {
            const content = (ev.data && ev.data.message && ev.data.message.content) || [];
            content.forEach((b, bi) => {
              if (!b) return;
              if (b.type === 'reasoning' && String(b.text || '').trim()) out.push({ kind: 'reasoning', text: b.text, key: 'r' + ev.seq + '-' + bi });
              else if (b.type === 'text' && String(b.text || '').trim()) out.push({ kind: 'assistant', text: b.text, key: 'a' + ev.seq + '-' + bi });
            });
            const calls = content.filter((b) => b && b.type === 'tool-call');
            for (const b of calls) {
              if (b.name !== 'ask_user_question') continue;
              try {
                const a = typeof b.arguments === 'string' ? JSON.parse(b.arguments) : (b.arguments || {});
                if (Array.isArray(a.questions) && a.questions.length) pending.set(b.id || ('seq' + ev.seq), a.questions);
              } catch {}
            }
          } else if (ev.type === 'tool/call') {
            const nm = ev.data && ev.data.name;
            if (nm) {
              const sum = summarizeArgs(nm, ev.data.arguments);
              out.push({ kind: 'tools', tools: [nm + (sum ? ' · ' + sum : '')], key: 'tc' + ev.seq });
            }
          } else if (ev.type === 'tool/result') {
            const id = ev.data && ev.data.message && ev.data.message.toolCallId;
            if (id && pending.has(id)) pending.delete(id);
          }
        }
        return { items: out, pendingAsk: pending };
      }, [entries]);

      // 正在流式输出/思考的临时块（assistant/live-chunk），与工作区对话同步显示
      const live = useMemo(() => {
        const blocks = [];
        let active = false;
        for (const ent of entries) {
          if (!ent) continue;
          if (ent.type === 'transient' && ent.event && ent.event.type === 'assistant/live-chunk') {
            const ch = ent.event.data && ent.event.data.chunk;
            if (!ch) continue;
            active = true;
            if (ch.type === 'block-start') blocks[ch.index] = { kind: ch.blockType === 'reasoning' ? 'reasoning' : ch.blockType === 'tool-call' ? 'tool' : 'text', text: '' };
            else if (ch.type === 'text-delta') { const b = blocks[ch.index] || (blocks[ch.index] = { kind: 'text', text: '' }); b.text = (b.text || '') + (ch.text || ''); }
            else if (ch.type === 'reasoning-delta') { const b = blocks[ch.index] || (blocks[ch.index] = { kind: 'reasoning', text: '' }); b.text = (b.text || '') + (ch.text || ''); }
            else if (ch.type === 'tool-call-delta') { const b = blocks[ch.index] || (blocks[ch.index] = { kind: 'tool', text: '', name: '' }); if (ch.name) b.name = ch.name; b.args = (b.args || '') + (ch.argumentsDelta || ''); }
            else if (ch.type === 'block-end' && ch.block) {
              const bl = ch.block;
              blocks[ch.index] = { kind: bl.type === 'reasoning' ? 'reasoning' : bl.type === 'tool-call' ? 'tool' : 'text', text: bl.text || '', name: bl.name, args: bl.arguments || '' };
            }
          } else if (ent.type === 'event' && ent.event && (ent.event.type === 'assistant/message' || ent.event.type === 'step/start' || ent.event.type === 'user/message')) {
            active = false; blocks.length = 0;
          }
        }
        return active ? blocks.filter(Boolean) : [];
      }, [entries]);

      const send = async () => {
        const text = draft.trim();
        if (!text || !sessionId || sending) return;
        setSending(true); setErr('');
        try {
          const res = await ctx.sessions.using(sessionId, { source: 'gateway' }, async (ref) => {
            const b = await ref.ready;
            return b.session.prompt([{ type: 'text', text }], 'queue');
          });
          if (res && res.ok === false) throw new Error((res.error && (res.error.message || res.error.code)) || 'send failed');
          setDraft('');
        } catch (e) { setErr(String((e && e.message) || e)); }
        finally { setSending(false); }
      };

      const stop = async () => {
        try {
          await ctx.sessions.using(sessionId, { source: 'gateway' }, async (ref) => {
            const b = await ref.ready;
            return b.session.cancel();
          });
        } catch (e) { setErr(String((e && e.message) || e)); }
      };

      const loadOlder = async () => {
        try {
          await ctx.sessions.using(sessionId, { source: 'gateway' }, async (ref) => {
            const b = await ref.ready;
            await b.session.loadOlder();
            await b.session.consumeOlder();
          });
        } catch {}
      };

      const answerQuestion = async (callId, answers) => {
        const r = await postJson('/drama-director/answer-question', { projectId, callId, answers });
        if (r && r.ok === false) throw new Error(r.error || 'answer failed');
        if (r && r.accepted === false) throw new Error(t('q.openNote'));
      };

      /** 阻塞式 ask_user_question（无 timeout，旧 schema）：取消等待中的回合，再把回答作为文字消息发给助手继续。 */
      const answerBlockedAsk = async (card, answers) => {
        const flat = answers.map((a) => {
          const q = (card.questions || []).find((x) => x.id === a.id) || {};
          const picked = [...(a.selected || []), ...(a.custom ? [a.custom] : [])].join('、');
          return String(q.header || q.question || a.id).slice(0, 40) + '：' + (picked || '（未填）');
        }).join('；');
        await ctx.sessions.using(sessionId, { source: 'gateway' }, async (ref) => {
          const b = await ref.ready;
          return b.session.cancel();
        });
        await new Promise((r) => setTimeout(r, 500));
        const res = await ctx.sessions.using(sessionId, { source: 'gateway' }, async (ref) => {
          const b = await ref.ready;
          return b.session.prompt([{ type: 'text', text: '【回答刚才的提问】' + flat }], 'queue');
        });
        if (res && res.ok === false) throw new Error((res.error && (res.error.message || res.error.code)) || 'send failed');
      };

      const askCards = [];
      for (const q of questions) askCards.push({ key: 'p' + q.callId, callId: q.callId, state: q.state, questions: q.questions, source: 'projection' });
      for (const [id, qs] of pendingAsk) {
        if (!questions.some((q) => q.callId === id)) askCards.push({ key: 'e' + id, callId: id, state: 'blocked', questions: qs, source: 'event' });
      }

      return h('aside', { className: 'dd-chat' },
        h('div', { className: 'dd-chat-head' },
          h('span', { className: 'dd-chat-title' }, t('chat.title')),
          running ? h('button', { className: 'dd-btn dd-btn-sm', onClick: stop }, t('chat.stop')) : null),
        h('div', { className: 'dd-chat-msgs', ref: scrollRef },
          hasMore ? h('button', { className: 'dd-btn dd-btn-sm', onClick: loadOlder }, t('chat.loadOlder')) : null,
          items.length ? items.map((it) => (it.kind === 'tools'
            ? h('div', { key: it.key, className: 'dd-chat-tools' }, it.tools.map((n, i) => h('span', { key: i, className: 'dd-toolchip' }, n)))
            : it.kind === 'reasoning'
              ? h('details', { key: it.key, className: 'dd-think' }, h('summary', null, t('chat.thinking')), h('div', { className: 'dd-think-body' }, it.text))
              : h('div', { key: it.key, className: 'dd-msg dd-msg-' + it.kind },
                  h('div', { className: 'dd-msg-role' }, it.kind === 'user' ? t('chat.you') : t('chat.assistant')),
                  h('div', { className: 'dd-msg-text' }, it.text))))
            : h('div', { className: 'dd-chat-empty' }, t('chat.empty')),
          live.map((b, i) => (b.kind === 'reasoning'
            ? h('details', { key: 'lr' + i, className: 'dd-think' }, h('summary', null, t('chat.thinking')), h('div', { className: 'dd-think-body' }, b.text))
            : b.kind === 'tool'
              ? h('div', { key: 'lt' + i, className: 'dd-chat-tools' }, h('span', { className: 'dd-toolchip' }, (b.name || t('chat.tool')) + (b.args ? ' · ' + String(b.args).slice(0, 60) : '')))
              : (String(b.text || '').trim()
                  ? h('div', { key: 'la' + i, className: 'dd-msg dd-msg-assistant' }, h('div', { className: 'dd-msg-role' }, t('chat.assistant')), h('div', { className: 'dd-msg-text' }, b.text))
                  : null))),
          running ? h('div', { className: 'dd-chat-running' }, t('chat.running')) : null,
          err ? h('div', { className: 'dd-err' }, err) : null),
        askCards.length ? h('div', { className: 'dd-qcards' }, askCards.map((c) => h(QuestionCard, {
          key: c.key, t,
          item: { callId: c.callId, state: c.state, questions: c.questions },
          onAnswer: (callId, answers) => (c.source === 'projection' ? answerQuestion(callId, answers) : answerBlockedAsk(c, answers)),
          onOpenOriginal: () => { try { ctx.uiWorkspace.openSession(sessionId); ctx.layout.selectPanel('conversation'); } catch {} },
        }))) : null,
        h('div', { className: 'dd-chat-input' },
          h('textarea', {
            ref: inputRef, rows: 3, value: draft, placeholder: t('chat.placeholder'),
            onChange: (e) => setDraft(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } },
          }),
          h('div', { className: 'dd-chat-actions' },
            h('span', { className: 'dd-small dd-muted' }, t('chat.hint')),
            h('button', { className: 'dd-btn dd-btn-primary', disabled: sending || !draft.trim() || !sessionId, onClick: send }, sending ? '…' : t('chat.send')))),
      );
    }

    /* ---------------------------------------------------------- panel */

    function Panel({ ctx, t }) {
      const [state, setState] = useState(null);
      const [detail, setDetail] = useState(null);
      const [tab, setTab] = useState('shots');
      const [expanded, setExpanded] = useState(null);
      const [openEp, setOpenEp] = useState(null);
      const [tick, setTick] = useState(0);
      const [err, setErr] = useState('');
      const [showCreate, setShowCreate] = useState(false);
      const [showImport, setShowImport] = useState(false);
      const [view, setView] = useState('project');
      const [copied, setCopied] = useState(false);
      const [confirmDelete, setConfirmDelete] = useState(false);
      const [refBusyId, setRefBusyId] = useState('');
      const [chatSeed, setChatSeed] = useState(null);
      const [batchBusy, setBatchBusy] = useState(false);
      const [editId, setEditId] = useState(null);
      const [edit, setEdit] = useState({});
      const [assetBusyId, setAssetBusyId] = useState('');
      const [post, setPost] = useState({ bgmPath: '', bgmVolume: 0.18, burnSubtitles: false, fontSize: '', fontColor: '#FFFFFF', outlineColor: '#000000', marginV: '', transition: 'auto', fadeSec: 0.45, episode: '' });
      const [postBusy, setPostBusy] = useState(false);
      const [musicPrompt, setMusicPrompt] = useState('epic cinematic orchestral score, dark heroic, 90 bpm, low brass, taiko drums, racing strings, instrumental, no vocals');
      const [musicBpm, setMusicBpm] = useState(90);
      const [musicBusy, setMusicBusy] = useState(false);

      useEffect(() => {
        let alive = true;
        const load = async () => {
          try {
            const s = await getJson('/drama-director/state');
            if (!alive) return;
            setState(s);
            setErr('');
            if (s.activeProjectId) {
              const d = await getJson('/drama-director/project?id=' + encodeURIComponent(s.activeProjectId));
              if (alive) setDetail(d);
            } else if (alive) setDetail(null);
          } catch (e) {
            if (alive) setErr(String(e.message || e));
          }
        };
        load();
        const timer = setInterval(load, 3000);
        return () => { alive = false; clearInterval(timer); };
      }, [tick]);

      // 项目配乐路径/音量同步到后期表单（只在项目值变化时触发，不覆盖正在输入的内容）
      useEffect(() => {
        const pj = detail && detail.project;
        if (!pj) return;
        setPost((x) => ({ ...x, bgmPath: pj.bgmPath || '', bgmVolume: pj.bgmVolume !== undefined ? pj.bgmVolume : x.bgmVolume }));
      }, [detail && detail.project && detail.project.id, detail && detail.project && detail.project.bgmPath, detail && detail.project && detail.project.bgmVolume]);

      // 切换项目时收起集分组和镜头详情；多集分镜默认全部折叠，点开某集才显示该集镜头。
      useEffect(() => {
        setOpenEp(null);
        setExpanded(null);
      }, [detail && detail.project && detail.project.id]);

      const selectProject = async (id) => {
        try { await postJson('/drama-director/select', { id }); setShowCreate(false); setTick((x) => x + 1); } catch (e) { setErr(String(e.message || e)); }
      };
      const reveal = (p) => postJson('/drama-director/reveal', { path: p }).catch(() => {});
      const setRoute = async (shotId, route) => {
        try { await postJson('/drama-director/shot-audio', { projectId: project.id, shotId, audioRoute: route }); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
      };
      const goChat = () => { try { ctx.layout.selectPanel('conversation'); } catch {} };
      const refresh = () => setTick((x) => x + 1);

      const doDelete = async () => {
        if (!project) return;
        try { await postJson('/drama-director/delete', { projectId: project.id }); setConfirmDelete(false); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
      };

      const genRef = async (characterId) => {
        if (!project || refBusyId) return;
        setRefBusyId(characterId); setErr('');
        try { await postJson('/drama-director/gen-ref', { projectId: project.id, characterId }); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
        finally { setRefBusyId(''); }
      };

      const doNextBatch = async () => {
        if (!project || batchBusy) return;
        setBatchBusy(true); setErr('');
        try {
          const r = await postJson('/drama-director/next-batch', { projectId: project.id });
          const from = r.project.episodeOffset;
          const to = from + r.project.episodes - 1;
          setChatSeed({ text: `继续做这个项目的下一批（第 ${from}–${to} 集）。沿用当前制作方案（${r.project.episodes} 集 × ${project.episodeDurationSec} 秒，风格 ${styleLabel(project)}）与已有角色/音色，先给我确认这一批的分集方向，再写剧本。`, at: Date.now() });
          refresh();
        } catch (e) { setErr(String(e.message || e)); }
        finally { setBatchBusy(false); }
      };

      const startEdit = (s) => {
        setEditId(s.id);
        setEdit({
          title: s.title || '', durationSec: s.durationSec || 5, seed: s.seed ?? 42, mode: s.mode || 't2va',
          audioRoute: s.audioRoute || (s.mode === 'ref2va' ? 'timbre' : 'native'), prompt: s.prompt || '',
          dialogueText: (s.dialogue || []).map((d) => [d.character || '', d.text || '', d.startSec ?? 0, d.endSec ?? ''].join('|')).join('\n'),
          shotSize: s.shotSize || '', cameraAngle: s.cameraAngle || '', cameraMove: s.cameraMove || '',
          blocking: s.blocking || '', eyelineDir: s.eyelineDir || '', eyelineTarget: s.eyelineTarget || '',
          startState: s.startState || '', endState: s.endState || '', transitionIn: s.transitionIn || 'cut', transitionDur: s.transitionDur ?? 0.45,
        });
      };
      const saveEdit = async (s) => {
        try {
          const patch = {
            title: edit.title, durationSec: Number(edit.durationSec) || 5, seed: Number(edit.seed) || 0, mode: edit.mode, audioRoute: edit.audioRoute, prompt: edit.prompt, dialogue: parseDialogueText(edit.dialogueText),
            shotSize: edit.shotSize, cameraAngle: edit.cameraAngle, cameraMove: edit.cameraMove,
            blocking: edit.blocking, eyelineDir: edit.eyelineDir, eyelineTarget: edit.eyelineTarget,
            startState: edit.startState, endState: edit.endState, transitionIn: edit.transitionIn, transitionDur: Number(edit.transitionDur) || 0.45,
          };
          const r = await postJson('/drama-director/shot-edit', { projectId: project.id, shotId: s.id, patch });
          if (r.lint && r.lint.errors && r.lint.errors.length) setErr(r.lint.errors.join('；'));
          else if (r.lint && r.lint.warnings && r.lint.warnings.length) setErr('提示词警告：' + r.lint.warnings.join('；'));
          setEditId(null); refresh();
        } catch (e) { setErr(String(e.message || e)); }
      };
      const renderShot = async (shotId, hd) => {
        try { await postJson('/drama-director/render-shot', { projectId: project.id, shotId, hd: !!hd }); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
      };
      const chainShot = async (shotId) => {
        try { await postJson('/drama-director/chain', { projectId: project.id, shotId }); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
      };
      const selectVersion = async (shotId, n) => {
        try { await postJson('/drama-director/shot-version', { projectId: project.id, shotId, n }); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
      };
      const genAsset = async (assetId) => {
        if (assetBusyId) return;
        setAssetBusyId(assetId); setErr('');
        try { await postJson('/drama-director/gen-asset', { projectId: project.id, assetId }); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
        finally { setAssetBusyId(''); }
      };
      const startQueue = async () => {
        try { const r = await postJson('/drama-director/queue-start', { projectId: project.id }); if (!r.queued && r.note) setErr(r.note); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
      };
      const stopQueue = async () => { try { await postJson('/drama-director/cancel-render', { projectId: project.id }); refresh(); } catch {} };
      const stopRender = async () => { try { await postJson('/drama-director/cancel-render', { projectId: project.id }); refresh(); } catch {} };
      const setQuality = async (q) => {
        try { await postJson('/drama-director/project-quality', { projectId: project.id, quality: q }); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
      };
      const setDirectorStyle = async (v) => {
        try { await postJson('/drama-director/project-director', { projectId: project.id, directorStyle: v }); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
      };
      const setScreenwriterStyle = async (v) => {
        try { await postJson('/drama-director/project-screenwriter', { projectId: project.id, screenwriterStyle: v }); refresh(); }
        catch (e) { setErr(String(e.message || e)); }
      };
      const genMusic = async () => {
        if (!project || musicBusy) return;
        setMusicBusy(true); setErr('');
        try {
          const r = await postJson('/drama-director/music-generate', { projectId: project.id, prompt: musicPrompt, bpm: Number(musicBpm) || 90, volume: Number(post.bgmVolume) || 0.18 });
          setPost((x) => ({ ...x, bgmPath: r.path }));
          refresh();
        } catch (e) { setErr(String(e.message || e)); }
        finally { setMusicBusy(false); }
      };
      const runPost = async () => {
        if (postBusy) return;
        setPostBusy(true); setErr('');
        try {
          const off = Number(project.episodeOffset) || 1;
          const body = { projectId: project.id, episode: Number(post.episode) || off, bgmPath: post.bgmPath.trim() || (project.bgmPath || ''), bgmVolume: Number(post.bgmVolume), burnSubtitles: !!post.burnSubtitles, transition: post.transition || 'auto', fadeSec: Number(post.fadeSec) || 0.45 };
          if (String(post.fontSize).trim()) body.fontSize = Number(post.fontSize);
          if (String(post.marginV).trim()) body.marginV = Number(post.marginV);
          body.fontColor = post.fontColor; body.outlineColor = post.outlineColor;
          await postJson('/drama-director/assemble', body);
          refresh();
        } catch (e) { setErr(String(e.message || e)); }
        finally { setPostBusy(false); }
      };

      if (!state) return h('div', { className: 'dd-page' }, h('style', null, CSS), h('div', { className: 'dd-empty' }, t('loading')));

      const engine = state.engine || {};
      const project = detail && detail.project;
      const docs = (detail && detail.docs) || {};
      const shots = project ? project.shots || [] : [];
      const cast = project ? project.cast || [] : [];
      const voices = state.voices || [];
      const voiceById = Object.fromEntries(voices.map((v) => [v.id, v]));
      const doneCount = shots.filter((s) => s.status === 'done').length;
      const plannedSec = shots.reduce((a, s) => a + (Number(s.durationSec) || 0), 0);

      const engineBadge = !engine.reachable
        ? h('span', { className: 'dd-chip dd-chip-off', title: t('engine.offhint') }, t('engine.off'))
        : engine.activeRun
          ? h('span', { className: 'dd-chip dd-chip-run' }, t('engine.busy') + ' · ' + (engine.activeRun.mode || ''))
          : h('span', { className: 'dd-chip dd-chip-idle' }, t('engine.idle') + ' · ' + (engine.engine || ''));

      const head = h('header', { className: 'dd-head' },
        h('div', { className: 'dd-brand' },
          h('span', { className: 'dd-mark' }, h(Icon, { size: 24, active: true })),
          h('span', { className: 'dd-brandtext' },
            h('span', { className: 'dd-kicker' }, 'H3 DIRECTOR  /  ONE-TAKE FILM STUDIO'),
            h('span', { className: 'dd-title' }, t('panel.title')),
            h('span', { className: 'dd-byline' }, h('b', null, '作者 · B站「K哥讲AI」'), h('span', null, '微信 · qformatq')))),
        h('select', {
          className: 'dd-select', value: state.activeProjectId || '',
          onChange: (e) => e.target.value && selectProject(e.target.value),
        },
          h('option', { value: '' }, '—'),
          (state.projects || []).map((p) => h('option', { key: p.id, value: p.id }, p.title + ' · ' + t('stage.' + p.stage)))),
        h('button', { className: 'dd-btn dd-btn-new', onClick: () => setShowCreate((v) => !v) }, t('new.button')),
        h('button', { className: 'dd-btn dd-btn-new', onClick: () => setShowImport((v) => !v) }, t('import.button')),
        project ? (confirmDelete
          ? h('span', { className: 'dd-delwrap' },
              h('button', { className: 'dd-btn dd-btn-danger', onClick: doDelete }, t('delete.confirm')),
              h('button', { className: 'dd-btn', onClick: () => setConfirmDelete(false) }, t('delete.cancel')))
          : h('button', { className: 'dd-btn dd-btn-new', onClick: () => setConfirmDelete(true) }, t('delete.button'))) : null,
        engineBadge,
      );
      const topNav = h('nav', { className: 'dd-topnav' }, [
        ['quick', t('nav.quick')], ['project', t('nav.project')], ['kit', t('nav.kit')],
      ].map(([id, label]) => h('button', { key: id, className: 'dd-topnav-item' + (view === id ? ' is-on' : ''), onClick: () => setView(id) }, label)));
      const importForm = showImport ? h('div', { className: 'dd-create-wrap' },
        h(ImportForm, { t, onDone: () => { setShowImport(false); refresh(); }, onCancel: () => setShowImport(false) })) : null;

      /* no project yet → hero + create form */
      if (view === 'kit') return h('div', { className: 'dd-page dd-kitpage' }, h('style', null, CSS), head, topNav, h(KitPanel, { t }));
      if (view === 'quick') return h('div', { className: 'dd-page dd-quickpage' }, h('style', null, CSS), head, topNav, h(QuickPanel, { t }));
      if (!project || showCreate) {
        return h('div', { className: 'dd-page' }, h('style', null, CSS), head, topNav,
          importForm,
          h('div', { className: 'dd-create-wrap' },
            !project ? h('div', { className: 'dd-hero' },
              h('div', { className: 'dd-hero-kicker' }, 'STORY  /  STAGE  /  SCREEN'),
              h('h2', null, t('new.hero')),
              h('p', null, t('new.heroBody'))) : null,
            h(CreateForm, {
              t,
              onCreated: () => { setShowCreate(false); refresh(); },
              onCancel: project ? () => setShowCreate(false) : null,
            }),
            err ? h('p', { className: 'dd-err' }, t('error') + ': ' + err) : null,
          ));
      }

      const stageIdx = STAGES.indexOf(project.stage);
      const stages = h('div', { className: 'dd-stages' }, STAGES.map((s, i) =>
        h('span', { key: s, className: 'dd-stage' + (i < stageIdx ? ' is-done' : i === stageIdx ? ' is-on' : '') },
          (i < stageIdx ? '✓ ' : '') + t('stage.' + s))));

      const epOff = Number(project.episodeOffset) || 1;
      const epLast = epOff + Number(project.episodes || 1) - 1;
      const stats = h('div', { className: 'dd-stats' },
        h('div', { className: 'dd-stat' }, h('strong', null, project.episodes + ' × ' + project.episodeDurationSec + t('sec')), h('span', null, t('meta.episodes') + ' ' + epOff + '–' + epLast)),
        h('div', { className: 'dd-stat' }, h('strong', null, doneCount + '/' + shots.length), h('span', null, t('stats.shots'))),
        h('div', { className: 'dd-stat' }, h('strong', null, String(cast.length)), h('span', null, t('stats.cast'))),
        h('div', { className: 'dd-stat' }, h('strong', null, String(voices.length)), h('span', null, t('stats.voices'))),
        h('div', { className: 'dd-stat' },
          h('strong', null, t('quality.' + (project.quality || 'hd'))),
          h('span', null, project.width + '×' + project.height),
          h('span', { className: 'dd-qswitch' }, ['draft', 'hd', 'uhd'].map((q) => h('button', { key: q, type: 'button', className: 'dd-chipbtn' + ((project.quality || 'hd') === q ? ' is-on' : ''), onClick: () => setQuality(q) }, t('quality.' + q))))),
        h('div', { className: 'dd-stat dd-stat-meta' },
          h('span', null, t('style.label') + ': ' + styleLabel(project) + ' · ' + project.aspect),
          h('span', { className: 'dd-dirwrap' }, t('meta.director') + ': ',
            h('select', { className: 'dd-minisel', value: project.directorStyle || 'auto', onChange: (e) => setDirectorStyle(e.target.value) },
              ['auto', 'hitchcock', 'kubrick', 'kurosawa', 'scorsese', 'spielberg'].map((d) => h('option', { key: d, value: d }, t('director.' + d))))),
          h('span', { className: 'dd-dirwrap' }, t('meta.screenwriter') + ': ',
            h('select', { className: 'dd-minisel', value: project.screenwriterStyle || 'auto', onChange: (e) => setScreenwriterStyle(e.target.value) },
              ['auto', 'wilder', 'coen', 'towne', 'goldman', 'serling'].map((d) => h('option', { key: d, value: d }, t('screenwriter.' + d))))),
          h('span', null, (project.genre || []).join('/') + (project.tone ? ' · ' + project.tone : '') + (project.audience ? ' · ' + project.audience : '')),
          project.source ? h('span', null, t('meta.source') + ' ' + (project.source.type || '') + ' · ' + project.source.chars + t('meta.chars')) : null));

      const nextPrompt = '继续制作短剧《' + project.title + '》（项目 id: ' + project.id + '，当前阶段: ' + project.stage + '，' + project.episodes + ' 集 × ' + project.episodeDurationSec + ' 秒，风格：' + styleLabel(project) + '）。' +
        (project.synopsis ? '故事梗概：' + project.synopsis + '。' : '') +
        '请按 drama-director 技能流程推进当前阶段的下一步，先给我确认。';
      const copyPrompt = async () => {
        try { await navigator.clipboard.writeText(nextPrompt); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {}
      };
      const guide = h('div', { className: 'dd-guide' },
        h('div', { className: 'dd-guide-text' },
          h('span', { className: 'dd-guide-label' }, t('guide.next')),
          h('span', null, t('guide.' + project.stage))),
        h('div', { className: 'dd-guide-actions' },
          project.stage === 'done' ? h('button', { className: 'dd-btn dd-btn-primary', onClick: doNextBatch, disabled: batchBusy }, t('nextBatch.button')) : null,
        h('button', { className: 'dd-btn', onClick: copyPrompt }, copied ? t('guide.copied') : t('guide.copy'))));

      const tabs = h('nav', { className: 'dd-tabs' }, [
        ['script', t('tab.script')],
        ['cast', t('tab.cast')],
        ['assets', t('tab.assets')],
        ['shots', t('tab.shots') + ' ' + doneCount + '/' + shots.length],
        ['final', t('tab.final')],
      ].map(([id, label]) => h('button', {
        key: id, className: 'dd-tab' + (tab === id ? ' is-on' : ''), onClick: () => setTab(id),
      }, label)));

      let body = null;
      if (tab === 'script') {
        const eps = docs.episodes || [];
        const content = eps.length
          ? h('div', null, eps.map((ep) => h('div', { key: ep.name, className: 'dd-episode' },
              h('div', { className: 'dd-label' }, ep.name), h(Markdown, { text: ep.text }))))
          : (docs.script ? h(Markdown, { text: docs.script }) : h('div', { className: 'dd-empty' }, t('script.empty')));
        body = h('div', null,
          docs.outline ? h('details', { className: 'dd-think dd-outline' }, h('summary', null, t('script.outline')), h('div', { className: 'dd-think-body' }, h(Markdown, { text: docs.outline }))) : null,
          content);
      } else if (tab === 'cast') {
        body = h('div', null,
          cast.length ? h('div', { className: 'dd-cards' }, cast.map((c) => {
            const v = c.voiceId && voiceById[c.voiceId];
            return h('div', { key: c.id, className: 'dd-card' },
              h('div', { className: 'dd-card-head' },
                h('strong', null, c.name),
                h('span', { className: 'dd-chip' }, c.role || c.speaker),
                h('span', { className: 'dd-chip dd-chip-speaker' }, c.speaker)),
              c.refImage
                ? h('img', { className: 'dd-ref', src: fileUrl(c.refImage), loading: 'lazy', alt: c.name, onError: (e) => { e.currentTarget.style.display = 'none'; } })
                : h('div', { className: 'dd-ref dd-ref-none' }, t('cast.noref')),
              h('p', { className: 'dd-small' }, c.appearance || ''),
              h('button', { className: 'dd-btn', disabled: refBusyId === c.id, onClick: () => genRef(c.id) }, refBusyId === c.id ? t('ref.busy') : t('ref.button')),
              h('div', { className: 'dd-voice' },
                v ? h('span', { className: 'dd-small' }, t('voice.bind') + ': ' + v.name) : h('span', { className: 'dd-small dd-muted' }, t('voice.none')),
                v && v.audio ? h('audio', { className: 'dd-audio', src: fileUrl(v.audio), controls: true, preload: 'none' }) : null),
            );
          })) : h('div', { className: 'dd-empty' }, t('cast.empty')),
          h('h3', { className: 'dd-h3' }, t('voices.title')),
          h('p', { className: 'dd-small dd-muted' }, t('voices.hint')),
          voices.length ? h('div', { className: 'dd-voicelist' }, voices.map((v) =>
            h('div', { key: v.id, className: 'dd-voiceitem' },
              h('div', null, h('strong', null, v.name), h('span', { className: 'dd-small dd-muted' }, ' ' + (v.durationSec ? v.durationSec.toFixed(1) + t('sec') : ''))),
              h('div', { className: 'dd-small dd-muted' }, v.description || ''),
              v.audio ? h('audio', { className: 'dd-audio', src: fileUrl(v.audio), controls: true, preload: 'none' }) : null,
            ))) : h('div', { className: 'dd-empty dd-empty-sm' }, t('voices.empty')),
        );
      } else if (tab === 'assets') {
        const assets = project.assets || [];
        body = assets.length ? h('div', { className: 'dd-cards' }, assets.map((a) => h('div', { key: a.id, className: 'dd-card' },
            h('div', { className: 'dd-card-head' }, h('strong', null, a.name), h('span', { className: 'dd-chip' }, t('asset.kind.' + a.kind))),
            a.refImage ? h('img', { className: 'dd-ref', src: fileUrl(a.refImage), loading: 'lazy', onError: (e) => { e.currentTarget.style.display = 'none'; } }) : h('div', { className: 'dd-ref dd-ref-none' }, t('cast.noref')),
            h('p', { className: 'dd-small' }, a.description || ''),
            h('button', { className: 'dd-btn', disabled: assetBusyId === a.id, onClick: () => genAsset(a.id) }, assetBusyId === a.id ? t('asset.busy') : t('asset.gen')))))
          : h('div', { className: 'dd-empty' }, t('assets.empty'));
      } else if (tab === 'shots') {
        const q = state.queue || {};
        const pendingCount = shots.filter((s) => s.status !== 'done' && s.status !== 'running').length;
        const toolbar = shots.length ? h('div', { className: 'dd-shotbar' },
          h('button', { className: 'dd-btn dd-btn-primary dd-btn-sm', disabled: !pendingCount || q.active, onClick: startQueue }, t('queue.start') + ' (' + pendingCount + ')'),
          q.total ? h('span', { className: 'dd-small dd-muted' }, t('queue.progress') + ' ' + (q.done || 0) + '/' + q.total + (q.failed ? ' · ' + t('queue.failed') + ' ' + q.failed : '') + (q.current ? ' · ' + q.current.shotId : '') + (q.totalEstimateSec ? ' · ~' + Math.ceil(q.totalEstimateSec / 60) + ' min' : '')) : null,
          q.active ? h('button', { className: 'dd-btn dd-btn-sm', onClick: stopQueue }, t('queue.stop')) : null,
          engine.activeRun ? h('button', { className: 'dd-btn dd-btn-danger dd-btn-sm', onClick: stopRender }, t('stop.button')) : null,
          h('span', { className: 'dd-chip dd-chip-idle', title: t('refTurbo.hint') }, t('refTurbo.label'))) : null;
        const shotCard = (s) => {
          const open = expanded === s.id;
          const run = s.status === 'running' && engine.runs ? engine.runs.find((r) => r.id === s.runId) : null;
          let pct = null;
          if (s.status === 'running' && s.startedAt && s.estimateSec) {
            pct = Math.min(96, ((Date.now() - s.startedAt) / 1000 / s.estimateSec) * 100);
          }
          const vers = shotVersionsClient(s);
          const isEdit = editId === s.id;
          const gs = Array.isArray(s.groupShots) ? s.groupShots : [];
          const grp = gs.length > 1;
          return h('div', { key: s.id, className: 'dd-shot' + (s.status === 'running' ? ' is-running' : '') },
            h('div', { className: 'dd-shot-head', onClick: () => setExpanded(open ? null : s.id) },
              h('span', { className: 'dd-shot-idx' }, String(s.index).padStart(2, '0')),
              h('span', { className: 'dd-shot-title' }, s.title),
              grp ? h('span', { className: 'dd-chip dd-chip-group' }, t('shots.groupBadge').replace('{n}', String(gs.length))) : null,
              (s.cutWarnings || []).length ? h('span', { className: 'dd-chip dd-chip-warn', title: (s.cutWarnings || []).join('\n') }, t('shots.groupWarn')) : null,
              project.episodes > 1 ? h('span', { className: 'dd-chip' }, t('final.episode') + ' ' + (s.episode || 1)) : null,
              h('span', { className: 'dd-chip' }, t('mode.' + s.mode)),
              h('span', { className: 'dd-chip dd-chip-route' }, t('route.' + (s.audioRoute || (s.mode === 'ref2va' ? 'timbre' : 'native')))),
              h('span', { className: 'dd-small dd-muted' }, (Math.round(Number(s.durationSec) * 10) / 10) + t('sec')),
              s.estimateSec ? h('span', { className: 'dd-small dd-muted', title: t('shots.estimate') }, '~' + (s.estimateSec >= 90 ? Math.round(s.estimateSec / 60) + ' min' : s.estimateSec + t('sec'))) : null,
              s.shotSize ? h('span', { className: 'dd-chip' }, s.shotSize) : null,
              s.cameraMove ? h('span', { className: 'dd-chip' }, s.cameraMove) : null,
              h('span', { className: 'dd-status dd-status-' + s.status }, t('status.' + s.status)),
              h('span', { className: 'dd-small dd-muted' }, open ? t('shots.collapse') : t('shots.expand'))),
            pct !== null ? h('div', { className: 'dd-shot-progress' }, h(Bar, { pct }), h('span', { className: 'dd-small dd-muted' }, Math.round(pct) + '% · ' + t('shots.estimate') + ' ' + s.estimateSec + t('sec') + (run && run.lastLog ? ' · ' + run.lastLog.slice(0, 60) : ''))) : null,
            open ? h('div', { className: 'dd-shot-body' },
              s.status === 'running' ? h('div', { className: 'dd-shot-actions' },
                h('button', { className: 'dd-btn dd-btn-danger dd-btn-sm', onClick: stopRender }, t('stop.button'))) : null,
              h('div', { className: 'dd-route' },
                h('span', { className: 'dd-label' }, t('route.title')),
                ['native', 'timbre', 'tts'].map((r) => h('button', {
                  key: r, type: 'button',
                  className: 'dd-chipbtn' + ((s.audioRoute || (s.mode === 'ref2va' ? 'timbre' : 'native')) === r ? ' is-on' : ''),
                  onClick: () => setRoute(s.id, r),
                }, t('route.' + r))),
                s.audioRoute === 'tts' ? (s.ttsAudio
                  ? h('audio', { className: 'dd-audio dd-audio-inline', src: fileUrl(s.ttsAudio), controls: true, preload: 'none' })
                  : h('span', { className: 'dd-small dd-muted' }, t('route.ttsHint'))) : null),
              h('div', { className: 'dd-shot-actions' },
                h('button', { className: 'dd-btn dd-btn-sm', onClick: () => startEdit(s) }, t('shot.edit')),
                h('button', { className: 'dd-btn dd-btn-sm', onClick: () => renderShot(s.id, false) }, t('shot.rerender')),
                h('button', { className: 'dd-btn dd-btn-sm', onClick: () => renderShot(s.id, true) }, t('shot.hd')),
                s.index > 1 ? h('button', { className: 'dd-btn dd-btn-sm', onClick: () => chainShot(s.id) }, t('shot.chain')) : null),
              vers.length ? h('div', { className: 'dd-route' },
                h('span', { className: 'dd-label' }, t('shot.version')),
                vers.map((v) => h('button', { key: v.n, type: 'button', className: 'dd-chipbtn' + (v.output === s.output ? ' is-on' : ''), onClick: () => selectVersion(s.id, v.n), title: v.at || '' }, 'v' + v.n + (v.hd ? ' HD' : '') + (v.width ? ' ' + v.width + '×' + v.height : '')))) : null,
              isEdit ? h('div', { className: 'dd-edit' },
                h('div', { className: 'dd-form-row' },
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.title')), h('input', { value: edit.title || '', onChange: (e) => setEdit((x) => ({ ...x, title: e.target.value })) })),
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.duration')), h('input', { type: 'number', value: edit.durationSec, onChange: (e) => setEdit((x) => ({ ...x, durationSec: e.target.value })) })),
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.seed')), h('input', { type: 'number', value: edit.seed, onChange: (e) => setEdit((x) => ({ ...x, seed: e.target.value })) }))),
                h('div', { className: 'dd-form-row' },
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.mode')), h('select', { value: edit.mode, onChange: (e) => setEdit((x) => ({ ...x, mode: e.target.value })) }, ['t2va', 'fl2va', 'ref2va'].map((m) => h('option', { key: m, value: m }, m)))),
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.route')), h('select', { value: edit.audioRoute, onChange: (e) => setEdit((x) => ({ ...x, audioRoute: e.target.value })) }, ['native', 'timbre', 'tts'].map((m) => h('option', { key: m, value: m }, m))))),
                h('div', { className: 'dd-form-row' },
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.shotSize')), h('input', { value: edit.shotSize || '', onChange: (e) => setEdit((x) => ({ ...x, shotSize: e.target.value })) })),
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.cameraAngle')), h('input', { value: edit.cameraAngle || '', onChange: (e) => setEdit((x) => ({ ...x, cameraAngle: e.target.value })) })),
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.cameraMove')), h('input', { value: edit.cameraMove || '', onChange: (e) => setEdit((x) => ({ ...x, cameraMove: e.target.value })) }))),
                h('div', { className: 'dd-label' }, t('edit.continuity')),
                h('label', { className: 'dd-field' }, h('span', null, t('edit.blocking')), h('input', { value: edit.blocking || '', onChange: (e) => setEdit((x) => ({ ...x, blocking: e.target.value })) })),
                h('div', { className: 'dd-form-row' },
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.eyelineDir')), h('select', { value: edit.eyelineDir || 'none', onChange: (e) => setEdit((x) => ({ ...x, eyelineDir: e.target.value === 'none' ? '' : e.target.value })) }, ['', 'left', 'right', 'up', 'down', 'away', 'camera', 'none'].map((v) => h('option', { key: v || 'none', value: v || 'none' }, t('edit.eyeline.' + (v || 'none')))))),
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.eyelineTarget')), h('input', { value: edit.eyelineTarget || '', onChange: (e) => setEdit((x) => ({ ...x, eyelineTarget: e.target.value })) }))),
                h('label', { className: 'dd-field' }, h('span', null, t('edit.startState')), h('input', { value: edit.startState || '', onChange: (e) => setEdit((x) => ({ ...x, startState: e.target.value })) })),
                h('label', { className: 'dd-field' }, h('span', null, t('edit.endState')), h('input', { value: edit.endState || '', onChange: (e) => setEdit((x) => ({ ...x, endState: e.target.value })) })),
                h('div', { className: 'dd-form-row' },
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.transitionIn')), h('select', { value: edit.transitionIn || 'cut', onChange: (e) => setEdit((x) => ({ ...x, transitionIn: e.target.value })) }, ['cut', 'dissolve', 'fade', 'fadeblack', 'fadewhite', 'wipeleft', 'wiperight', 'slideleft', 'slideright'].map((m) => h('option', { key: m, value: m }, t('trans.' + m))))),
                  h('label', { className: 'dd-field' }, h('span', null, t('edit.transitionDur')), h('input', { type: 'number', step: '0.05', value: edit.transitionDur ?? 0.45, onChange: (e) => setEdit((x) => ({ ...x, transitionDur: e.target.value })) }))),
                h('label', { className: 'dd-field' }, h('span', null, t('edit.prompt')), h('textarea', { rows: 6, value: edit.prompt || '', onChange: (e) => setEdit((x) => ({ ...x, prompt: e.target.value })) })),
                h('label', { className: 'dd-field' }, h('span', null, t('edit.dialogue')), h('textarea', { rows: 3, value: edit.dialogueText || '', onChange: (e) => setEdit((x) => ({ ...x, dialogueText: e.target.value })) })),
                h('div', { className: 'dd-shot-actions' },
                  h('button', { className: 'dd-btn dd-btn-primary dd-btn-sm', onClick: () => saveEdit(s) }, t('edit.save')),
                  h('button', { className: 'dd-btn dd-btn-sm', onClick: () => setEditId(null) }, t('edit.cancel')))) : null,
              grp ? h('div', { className: 'dd-group-box' },
                h('div', { className: 'dd-label' }, t('shots.groupSub')),
                gs.map((g, i) => {
                  const actual = i > 0 && Array.isArray(s.actualCutsSec) ? s.actualCutsSec[i - 1] : null;
                  const delta = i > 0 && Array.isArray(s.cutDeltasSec) ? s.cutDeltasSec[i - 1] : null;
                  return h('div', { key: i, className: 'dd-group-row' },
                    h('span', { className: 'dd-group-time' }, Number(g.atSec || 0).toFixed(2) + 's'),
                    actual !== null && actual !== undefined ? h('span', { className: 'dd-small dd-muted' }, t('shots.groupCut') + ' ' + Number(actual).toFixed(3) + 's' + (delta !== null && delta !== undefined ? ' (' + (delta > 0 ? '+' : '') + Number(delta).toFixed(3) + 's)' : '')) : null,
                    g.shotSize ? h('span', { className: 'dd-chip' }, g.shotSize) : null,
                    g.cameraMove ? h('span', { className: 'dd-chip' }, g.cameraMove) : null,
                    h('span', { className: 'dd-small' }, g.title || g.description || g.blocking || ('[Shot ' + (i + 1) + ']')),
                    g.propState ? h('span', { className: 'dd-small dd-muted' }, t('shots.propState') + ': ' + g.propState) : null);
                }),
                (s.cutWarnings || []).length ? h('p', { className: 'dd-err' }, (s.cutWarnings || []).join('；')) : null) : null,
              s.scene ? h('p', { className: 'dd-small' }, s.scene) : null,
              s.propState ? h('p', { className: 'dd-small dd-muted' }, t('shots.propState') + ': ' + s.propState) : null,
              (s.dialogue || []).length ? h('div', null,
                h('div', { className: 'dd-label' }, t('shots.dialogue')),
                s.dialogue.map((d, i) => h('p', { key: i, className: 'dd-small' },
                  h('strong', null, (d.character || '') + ' '), d.text,
                  h('span', { className: 'dd-muted' }, '  (' + (d.startSec ?? 0) + '–' + (d.endSec ?? '?') + t('sec') + ')')))) : null,
              h('div', { className: 'dd-label' }, t('shots.prompt')),
              h('pre', { className: 'dd-pre' }, s.prompt || '—'),
              (s.refImages || []).length || s.firstFrame ? h('div', null,
                h('div', { className: 'dd-label' }, t('shots.refs')),
                h('div', { className: 'dd-refs' },
                  [s.firstFrame, ...(s.refImages || [])].filter(Boolean).map((p, i) =>
                    h('img', { key: i, className: 'dd-thumb', src: fileUrl(p), loading: 'lazy', onError: (e) => { e.currentTarget.style.display = 'none'; } })))) : null,
              s.status === 'done' && s.output ? h('video', { className: 'dd-video', src: fileUrl(s.output), controls: true, preload: 'metadata' }) : null,
              s.status === 'failed' && s.error ? h('p', { className: 'dd-err' }, s.error) : null,
              h('div', { className: 'dd-shot-actions' },
                s.output ? h('button', { className: 'dd-btn', onClick: () => reveal(s.output) }, t('shots.reveal')) : null,
                h('button', { className: 'dd-btn', onClick: () => setChatSeed({ text: '请帮我修改镜头 ' + s.id + '（' + s.title + '）：', at: Date.now() }) }, t('shots.ask'))),
            ) : null,
          );
        };
        const epMap = new Map();
        for (const s of shots) {
          const ep = Number(s.episode) || 1;
          if (!epMap.has(ep)) epMap.set(ep, []);
          epMap.get(ep).push(s);
        }
        const epGroups = [...epMap.entries()].sort((a, b) => a[0] - b[0]);
        const multiEp = epGroups.length > 1;
        const epLabel = (n) => t('shots.epLabel').replace('{n}', String(n));
        const listView = multiEp
          ? h('div', { className: 'dd-ep-list' }, epGroups.map(([ep, list]) => {
              const open = openEp === ep;
              const done = list.filter((x) => x.status === 'done').length;
              const running = list.filter((x) => x.status === 'running').length;
              const pending = list.filter((x) => x.status === 'pending').length;
              const failed = list.filter((x) => x.status === 'failed').length;
              return h('section', { key: ep, className: 'dd-episode-group' + (open ? ' is-open' : '') },
                h('button', {
                  type: 'button', className: 'dd-episode-toggle', 'aria-expanded': open,
                  onClick: () => { setOpenEp(open ? null : ep); setExpanded(null); },
                },
                  h('span', { className: 'dd-ep-chevron' }, open ? '▾' : '▸'),
                  h('strong', { className: 'dd-ep-title' }, epLabel(ep)),
                  h('span', { className: 'dd-chip' }, t('shots.epCount').replace('{n}', String(list.length))),
                  h('span', { className: 'dd-chip dd-chip-idle' }, t('shots.epDone').replace('{done}', String(done)).replace('{total}', String(list.length))),
                  running ? h('span', { className: 'dd-chip dd-chip-run' }, t('shots.epRunning').replace('{n}', String(running))) : null,
                  failed ? h('span', { className: 'dd-chip' }, t('shots.epFailed').replace('{n}', String(failed))) : null,
                  pending ? h('span', { className: 'dd-chip' }, t('shots.epPending').replace('{n}', String(pending))) : null,
                  h('span', { className: 'dd-ep-hint dd-small dd-muted' }, open ? t('shots.epCollapse') : t('shots.epExpand')),
                ),
                open ? h('div', { className: 'dd-shotlist dd-ep-body' }, list.map(shotCard)) : null,
              );
            }))
          : h('div', { className: 'dd-shotlist' }, shots.map(shotCard));
        body = shots.length ? h('div', null, toolbar, listView) : h('div', { className: 'dd-empty' }, t('shots.empty'));
      } else if (tab === 'final') {
        const asm = project.assemblies || {};
        const keys = Object.keys(asm).sort((a, b) => Number(a) - Number(b));
        const list = keys.length ? keys.map((k) => ({ ep: k, ...asm[k] })) : (project.assembly && project.assembly.output ? [{ ep: '', ...project.assembly }] : []);
        const epOff0 = Number(project.episodeOffset) || 1;
        const epCount = Number(project.episodes) || 1;
        const epChoices = [];
        for (let i = 0; i < epCount; i += 1) epChoices.push(epOff0 + i);
        const epSel = Number(post.episode) || epOff0;
        const transChoices = ['dissolve', 'fade', 'fadeblack', 'fadewhite', 'wipeleft', 'wiperight', 'slideleft', 'slideright'];
        const musicMeta = state.music || {};
        const settings = h('div', { className: 'dd-form dd-post' },
          h('div', { className: 'dd-form-title' }, t('post.title')),
          epCount > 1 ? h('label', { className: 'dd-field' }, h('span', null, t('post.episode')), h('select', { value: epSel, onChange: (e) => setPost((x) => ({ ...x, episode: e.target.value })) }, epChoices.map((n) => h('option', { key: n, value: n }, 'EP ' + n)))) : null,
          h('div', { className: 'dd-musicbox' },
            h('div', { className: 'dd-label' }, t('music.title')),
            h('div', { className: 'dd-small dd-muted' }, t('music.hint')),
            h('label', { className: 'dd-field' }, h('span', null, t('music.prompt')), h('textarea', { rows: 2, value: musicPrompt, onChange: (e) => setMusicPrompt(e.target.value) })),
            h('div', { className: 'dd-form-row' },
              h('label', { className: 'dd-field' }, h('span', null, t('music.bpm')), h('input', { type: 'number', min: 30, max: 240, value: musicBpm, onChange: (e) => setMusicBpm(e.target.value) })),
              h('button', { type: 'button', className: 'dd-btn', disabled: musicBusy || !musicMeta.available, onClick: genMusic }, musicBusy ? t('music.busy') : t('music.gen'))),
            !musicMeta.available ? h('div', { className: 'dd-small dd-err' }, t('music.noModel')) : null),
          h('label', { className: 'dd-field' }, h('span', null, t('post.bgm')), h('input', { value: post.bgmPath, onChange: (e) => setPost((x) => ({ ...x, bgmPath: e.target.value })), placeholder: 'F:\\...\\bgm.flac' })),
          h('div', { className: 'dd-form-row' },
            h('label', { className: 'dd-field' }, h('span', null, t('post.volume')), h('input', { type: 'number', step: '0.05', min: 0, max: 1, value: post.bgmVolume, onChange: (e) => setPost((x) => ({ ...x, bgmVolume: e.target.value })) })),
            h('label', { className: 'dd-field' }, h('span', null, t('post.transition')), h('select', { value: post.transition, onChange: (e) => setPost((x) => ({ ...x, transition: e.target.value })) },
              h('option', { value: 'auto' }, t('post.transition.auto')),
              h('option', { value: 'none' }, t('post.transition.none')),
              transChoices.map((m) => h('option', { key: m, value: m }, t('trans.' + m))))),
            h('label', { className: 'dd-field' }, h('span', null, t('post.fadeSec')), h('input', { type: 'number', step: '0.1', min: '0.1', max: '3', value: post.fadeSec, onChange: (e) => setPost((x) => ({ ...x, fadeSec: e.target.value })) }))),
          h('label', { className: 'dd-check' }, h('input', { type: 'checkbox', checked: !!post.burnSubtitles, onChange: (e) => setPost((x) => ({ ...x, burnSubtitles: e.target.checked })) }), h('span', null, t('post.burn'))),
          post.burnSubtitles ? h('div', { className: 'dd-form-row' },
            h('label', { className: 'dd-field' }, h('span', null, t('post.fontSize')), h('input', { value: post.fontSize, onChange: (e) => setPost((x) => ({ ...x, fontSize: e.target.value })) })),
            h('label', { className: 'dd-field' }, h('span', null, t('post.fontColor')), h('input', { value: post.fontColor, onChange: (e) => setPost((x) => ({ ...x, fontColor: e.target.value })) })),
            h('label', { className: 'dd-field' }, h('span', null, t('post.outline')), h('input', { value: post.outlineColor, onChange: (e) => setPost((x) => ({ ...x, outlineColor: e.target.value })) })),
            h('label', { className: 'dd-field' }, h('span', null, t('post.marginV')), h('input', { value: post.marginV, onChange: (e) => setPost((x) => ({ ...x, marginV: e.target.value })) }))) : null,
          h('div', { className: 'dd-small dd-muted' }, t('post.asyncNote')),
          h('div', { className: 'dd-form-actions' }, h('button', { className: 'dd-btn dd-btn-primary', disabled: postBusy, onClick: runPost }, postBusy ? t('post.running') : t('post.run'))));
        body = h('div', null, settings, list.length
          ? h('div', null, list.map((a) => h('div', { key: a.ep || 'one', className: 'dd-assembly' },
              h('h3', { className: 'dd-h3' }, t('final.title') + (a.ep ? ' · ' + t('final.episode') + ' ' + a.ep : '')),
              h('video', { className: 'dd-video dd-video-big', src: fileUrl(a.output), controls: true, preload: 'metadata' }),
              h('div', { className: 'dd-meta' },
                h('span', null, t('final.shots') + ': ' + doneCount),
                a.srt ? h('button', { className: 'dd-btn', onClick: () => reveal(a.srt) }, t('final.srt')) : null,
                h('button', { className: 'dd-btn', onClick: () => reveal(a.output) }, t('shots.reveal'))))))
          : h('div', { className: 'dd-empty' }, t('final.empty')));
      }

      return h('div', { className: 'dd-page' }, h('style', null, CSS), head, topNav, importForm, stages, stats, guide,
        h('div', { className: 'dd-split' },
          h('div', { className: 'dd-left' }, tabs, h('section', { className: 'dd-body' }, body),
            !engine.reachable ? h('p', { className: 'dd-small dd-muted dd-foot' }, t('engine.offhint')) : null,
            err ? h('p', { className: 'dd-err' }, t('error') + ': ' + err) : null),
          h(ChatPane, { key: project.id, ctx, t, project, seed: chatSeed })));
    }

    /* ------------------------------------------------------------ css */

    const CSS = `
.dd-page { height: 100%; overflow-y: auto; padding: 20px 24px 40px; box-sizing: border-box; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 13px; }
.dd-head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
.dd-brand { display: flex; align-items: center; gap: 8px; color: var(--dsw-alias-label-primary); }
.dd-title { font-size: 16px; font-weight: 600; }
.dd-select { flex: 1; max-width: 340px; min-width: 160px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; padding: 6px 10px; font-size: 13px; }
.dd-btn-new { margin-top: 0; white-space: nowrap; }
.dd-chip { display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 12px; white-space: nowrap; }
.dd-chip-off { color: var(--dsw-alias-state-idle-primary); }
.dd-chip-idle { color: var(--dsw-alias-state-success-primary); }
.dd-chip-run { color: var(--dsw-alias-state-warn-primary); }
.dd-chip-speaker { color: var(--dsw-alias-brand-primary); }
.dd-chip-route { color: var(--dsw-alias-brand-primary); }
.dd-route { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin: 8px 0; }
.dd-route .dd-label { margin: 0 4px 0 0; }
.dd-audio-inline { width: 220px; margin-top: 0; }
.dd-stages { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.dd-stage { padding: 3px 10px; border-radius: 999px; font-size: 12px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); }
.dd-stage.is-done { color: var(--dsw-alias-state-success-primary); }
.dd-stage.is-on { color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); font-weight: 600; }
.dd-stats { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.dd-stat { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; padding: 8px 14px; display: flex; flex-direction: column; gap: 2px; min-width: 72px; }
.dd-stat strong { font-size: 16px; }
.dd-stat span { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.dd-stat-meta { flex: 1; justify-content: center; min-width: 180px; }
.dd-guide { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-left: 3px solid var(--dsw-alias-brand-primary); border-radius: 10px; padding: 10px 14px; margin-bottom: 14px; }
.dd-guide-text { flex: 1; min-width: 220px; line-height: 1.6; }
.dd-guide-label { font-weight: 600; color: var(--dsw-alias-brand-primary); margin-right: 8px; }
.dd-guide-actions { display: flex; gap: 8px; }
.dd-guide-actions .dd-btn { margin-top: 0; }
.dd-meta { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; color: var(--dsw-alias-label-secondary); font-size: 12px; margin-bottom: 12px; }
.dd-tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--dsw-alias-border-l1); margin-bottom: 14px; }
.dd-tab { background: none; border: none; border-bottom: 2px solid transparent; color: var(--dsw-alias-label-secondary); padding: 8px 12px; font-size: 13px; cursor: pointer; }
.dd-tab.is-on { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-brand-primary); font-weight: 600; }
.dd-body { min-height: 200px; }
.dd-empty { padding: 32px 20px; text-align: center; color: var(--dsw-alias-label-secondary); max-width: 560px; margin: 0 auto; line-height: 1.7; }
.dd-empty-sm { padding: 16px; }
.dd-hero { text-align: center; max-width: 600px; margin: 12px auto 18px; }
.dd-hero h2 { font-size: 18px; margin: 0 0 8px; }
.dd-hero p { color: var(--dsw-alias-label-secondary); line-height: 1.7; margin: 0; }
.dd-create-wrap { max-width: 640px; margin: 0 auto; }
.dd-form { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 18px 20px; display: flex; flex-direction: column; gap: 12px; }
.dd-form-title { font-size: 15px; font-weight: 600; }
.dd-field { display: flex; flex-direction: column; gap: 5px; flex: 1; }
.dd-field > span { font-size: 12px; color: var(--dsw-alias-label-secondary); font-weight: 500; }
.dd-field input, .dd-field textarea, .dd-field select { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; padding: 8px 10px; font-size: 13px; font-family: inherit; resize: vertical; }
.dd-field input:focus, .dd-field textarea:focus, .dd-field select:focus { outline: none; border-color: var(--dsw-alias-brand-primary); }
.dd-form-row { display: flex; gap: 12px; flex-wrap: wrap; }
.dd-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.dd-chipbtn { background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); border-radius: 999px; padding: 4px 12px; font-size: 12px; cursor: pointer; }
.dd-chipbtn.is-on { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); font-weight: 600; }
.dd-num { width: 96px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; padding: 4px 8px; font-size: 12px; }
.dd-form-actions { display: flex; justify-content: flex-end; gap: 8px; }
.dd-btn { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); border-radius: 8px; padding: 6px 14px; font-size: 13px; cursor: pointer; margin-top: 10px; }
.dd-btn:hover { border-color: var(--dsw-alias-brand-primary); }
.dd-btn-primary { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); font-weight: 600; }
.dd-btn-danger { background: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-bg-base); font-weight: 600; }
.dd-delwrap { display: flex; gap: 6px; align-items: center; }
.dd-delwrap .dd-btn { margin-top: 0; }
.dd-btn:disabled { opacity: 0.6; cursor: default; }
.dd-btn-sm { padding: 3px 10px; font-size: 12px; margin-top: 0; }
.dd-err { color: var(--dsw-alias-state-error-primary); font-size: 12px; }
.dd-muted { color: var(--dsw-alias-label-secondary); }
.dd-small { font-size: 12px; line-height: 1.6; }
.dd-label { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); margin: 10px 0 4px; }
.dd-h3 { font-size: 14px; font-weight: 600; margin: 18px 0 6px; }
.dd-foot { margin-top: 18px; }
.dd-md .dd-h { margin: 14px 0 6px; font-weight: 600; }
.dd-md .dd-p { margin: 6px 0; line-height: 1.75; }
.dd-md .dd-ul { margin: 6px 0; padding-left: 20px; line-height: 1.75; }
.dd-md .dd-quote { margin: 8px 0; padding: 6px 12px; border-left: 3px solid var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-1); border-radius: 0 8px 8px 0; color: var(--dsw-alias-label-secondary); }
.dd-md .dd-hr { border: none; border-top: 1px solid var(--dsw-alias-border-l1); margin: 14px 0; }
.dd-episode { margin-bottom: 18px; }
.dd-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
.dd-card { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; padding: 12px; }
.dd-card-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
.dd-ref { width: 100%; max-height: 180px; object-fit: cover; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); }
.dd-ref-none { display: flex; align-items: center; justify-content: center; height: 60px; color: var(--dsw-alias-label-secondary); font-size: 12px; background: var(--dsw-alias-bg-layer-2); }
.dd-voice { margin-top: 8px; }
.dd-audio { width: 100%; height: 32px; margin-top: 4px; }
.dd-voicelist { display: flex; flex-direction: column; gap: 8px; }
.dd-voiceitem { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; padding: 10px 12px; }
.dd-shotlist { display: flex; flex-direction: column; gap: 8px; }
.dd-ep-list { display: flex; flex-direction: column; gap: 8px; }
.dd-episode-group { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; overflow: hidden; }
.dd-episode-toggle { width: 100%; box-sizing: border-box; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px; border: 0; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; text-align: left; cursor: pointer; }
.dd-episode-toggle:hover { background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.08)); }
.dd-episode-group.is-open .dd-episode-toggle { border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dd-ep-chevron { width: 14px; flex: none; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dd-ep-title { font-size: 13px; white-space: nowrap; }
.dd-ep-hint { margin-left: auto; white-space: nowrap; }
.dd-ep-body { padding: 10px; border: 0; border-radius: 0; background: var(--dsw-alias-bg-base); }
.dd-chip-group { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2, var(--dsw-alias-border-l1)); }
.dd-chip-warn { background: rgba(255, 180, 60, 0.16); color: #d98a00; }
.dd-group-box { margin: 8px 0; padding: 8px 10px; border: 1px dashed var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-base); }
.dd-group-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 6px 0; border-top: 1px solid var(--dsw-alias-border-l1); }
.dd-group-row:first-of-type { border-top: 0; }
.dd-group-time { min-width: 46px; font-family: ui-monospace, Consolas, monospace; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dd-shot { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; overflow: hidden; }
.dd-shot.is-running { border-color: var(--dsw-alias-state-warn-primary); }
.dd-shot-head { display: flex; align-items: center; gap: 10px; padding: 10px 12px; cursor: pointer; flex-wrap: wrap; }
.dd-shot-idx { font-weight: 700; color: var(--dsw-alias-brand-primary); font-size: 13px; }
.dd-shot-title { flex: 1; min-width: 120px; font-weight: 500; }
.dd-status { font-size: 12px; padding: 2px 9px; border-radius: 999px; }
.dd-status-pending { color: var(--dsw-alias-state-idle-primary); background: var(--dsw-alias-bg-layer-2); }
.dd-status-running { color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-bg-layer-2); }
.dd-status-done { color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-bg-layer-2); }
.dd-status-failed { color: var(--dsw-alias-state-error-primary); background: var(--dsw-alias-bg-layer-2); }
.dd-shot-progress { padding: 0 12px 8px; display: flex; align-items: center; gap: 10px; }
.dd-bar { flex: 1; height: 4px; border-radius: 2px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.dd-bar-fill { height: 100%; background: var(--dsw-alias-brand-primary); border-radius: 2px; transition: width 0.6s ease; }
.dd-shot-body { padding: 4px 12px 12px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dd-pre { background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; padding: 10px; font-size: 11.5px; line-height: 1.6; white-space: pre-wrap; word-break: break-word; max-height: 260px; overflow-y: auto; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
.dd-refs { display: flex; gap: 8px; flex-wrap: wrap; }
.dd-thumb { width: 84px; height: 84px; object-fit: cover; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); }
.dd-video { width: 100%; max-height: 380px; border-radius: 10px; background: #000; margin-top: 10px; }
.dd-video-big { max-height: 560px; }
.dd-shot-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.dd-split { display: flex; gap: 16px; align-items: flex-start; }
.dd-left { flex: 1 1 58%; min-width: 0; }
.dd-chat { flex: 1 1 36%; min-width: 300px; position: sticky; top: 8px; display: flex; flex-direction: column; height: calc(100vh - 120px); max-height: 760px; min-height: 420px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; overflow: hidden; }
.dd-chat-head { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dd-chat-title { font-size: 13px; font-weight: 600; }
.dd-chat-msgs { flex: 1; overflow-y: auto; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
.dd-msg { max-width: 92%; padding: 9px 12px; border-radius: 10px; line-height: 1.65; font-size: 13px; }
.dd-msg-user { align-self: flex-end; background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); }
.dd-msg-assistant { align-self: flex-start; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.dd-msg-role { font-size: 11px; opacity: .7; margin-bottom: 3px; }
.dd-msg-text { white-space: pre-wrap; word-break: break-word; }
.dd-chat-tools { display: flex; flex-wrap: wrap; gap: 4px; align-self: flex-start; }
.dd-toolchip { font-size: 11px; color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; padding: 1px 8px; }
.dd-chat-running { font-size: 12px; color: var(--dsw-alias-label-secondary); font-style: italic; }
.dd-chat-empty { font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.7; }
.dd-chat-input { border-top: 1px solid var(--dsw-alias-border-l1); padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
.dd-chat-input textarea { width: 100%; box-sizing: border-box; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; padding: 8px 10px; font-size: 13px; font-family: inherit; resize: none; line-height: 1.5; }
.dd-chat-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dd-chat-actions .dd-btn { margin-top: 0; }
@media (max-width: 1100px) {
  .dd-split { flex-direction: column; }
  .dd-chat { position: static; width: 100%; max-width: none; height: 420px; min-height: 320px; }
}
.dd-qcards { padding: 8px 12px; border-top: 1px solid var(--dsw-alias-border-l1); display: flex; flex-direction: column; gap: 8px; max-height: 45%; overflow-y: auto; }
.dd-qcard { background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
.dd-qcard-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-brand-primary); }
.dd-q-header { font-size: 11px; color: var(--dsw-alias-label-secondary); margin-bottom: 2px; }
.dd-q-text { font-size: 13px; line-height: 1.6; }
.dd-q-opts { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
.dd-qopt { text-align: left; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); border-radius: 8px; padding: 5px 10px; font-size: 12px; cursor: pointer; }
.dd-qopt.is-on { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); font-weight: 600; }
.dd-qcustom { width: 100%; box-sizing: border-box; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; padding: 5px 8px; font-size: 12px; }
.dd-q-actions { display: flex; gap: 8px; align-items: center; }
.dd-think { align-self: flex-start; font-size: 12px; color: var(--dsw-alias-label-secondary); max-width: 92%; }
.dd-think summary { cursor: pointer; user-select: none; }
.dd-think-body { white-space: pre-wrap; word-break: break-word; margin: 4px 0 0 14px; padding-left: 8px; border-left: 2px solid var(--dsw-alias-border-l1); max-height: 160px; overflow-y: auto; }
.dd-shotbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
.dd-edit { display: flex; flex-direction: column; gap: 8px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; padding: 10px; margin: 8px 0; }
.dd-check { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.dd-post { margin-bottom: 14px; }
.dd-qswitch { display: flex; gap: 4px; margin-top: 4px; }
.dd-musicbox { border: 1px dashed var(--dsw-alias-border-l1); border-radius: 8px; padding: 8px 10px; margin-bottom: 10px; display: flex; flex-direction: column; gap: 6px; }
.dd-filepick { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 4px 0; }
.dd-outline { margin: 0 0 12px; }
.dd-outline .dd-think-body { max-height: none; white-space: normal; }
.dd-presets { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px; }
.dd-preset { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; text-align: left; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); border-radius: 8px; cursor: pointer; }
.dd-preset.is-on { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 1px var(--dsw-alias-brand-primary); }
.dd-preset-desc { font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.35; }
.dd-genre-group { margin: 6px 0 2px; }
.dd-genre-label { font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary); margin: 2px 0; }
.dd-scifi-hint { line-height: 1.5; margin-top: 2px; }
.dd-summary { border-top: 1px dashed var(--dsw-alias-border-l1); padding-top: 8px; line-height: 1.5; }
.dd-advanced { border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; padding: 6px 10px; }
.dd-advanced summary { cursor: pointer; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dd-advanced-body { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
.dd-minisel { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; padding: 2px 4px; font-size: 11px; max-width: 190px; }
.dd-dirwrap { display: inline-flex; align-items: center; gap: 4px; }

/* ============================================================
   一条过 · H3 导演台 · 视觉主题层
   Near-black stage / warm-white type / one mint accent / one soft blue glow.
   Tokens are scoped to .dd-page so DSH's own chrome is untouched.
   ============================================================ */
.dd-page {
  --kg-bg: #07070b; --kg-fg: #f4f1ea; --kg-muted: #b9b4aa; --kg-accent: #8fd3c8;
  --kg-accent-fill: rgba(143, 211, 200, .12); --kg-line: rgba(255, 255, 255, .09);
  --kg-card: rgba(255, 255, 255, .035); --kg-card-2: rgba(255, 255, 255, .06);
  --dsw-alias-bg-base: #07070b; --dsw-alias-bg-layer-1: #0d0f14; --dsw-alias-bg-layer-2: #13161d;
  --dsw-alias-label-primary: #f4f1ea; --dsw-alias-label-secondary: #b9b4aa; --dsw-alias-label-tertiary: #8c877d;
  --dsw-alias-border-l1: rgba(255, 255, 255, .09); --dsw-alias-border-l2: rgba(255, 255, 255, .17);
  --dsw-alias-brand-primary: #8fd3c8; --dsw-alias-state-success-primary: #8fd3c8;
  --dsw-alias-state-idle-primary: #b9b4aa; --dsw-alias-state-warn-primary: #d8c193; --dsw-alias-state-error-primary: #e28b7a;
  color-scheme: dark;
  position: relative; padding: 28px 40px 64px; box-sizing: border-box;
  color: var(--kg-fg); background-color: #07070b;
  background-image: radial-gradient(circle at 86% -12%, rgba(61, 132, 198, .28), rgba(7, 7, 11, 0) 44%), linear-gradient(rgba(255, 255, 255, .03) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, .03) 1px, transparent 1px);
  background-size: auto, 120px 120px, 120px 120px;
  background-repeat: no-repeat, repeat, repeat;
  font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
  font-size: 13.5px; line-height: 1.65; letter-spacing: .01em;
}
.dd-page ::selection { background: #8fd3c8; color: #07070b; }
.dd-page .dd-head { max-width: 1200px; margin: 0 auto 22px; padding-bottom: 18px; gap: 10px; border-bottom: 1px solid var(--kg-line); }
.dd-page .dd-brand { display: inline-flex; align-items: center; gap: 12px; margin-right: 10px; color: var(--kg-fg); }
.dd-page .dd-mark { width: 44px; height: 44px; display: grid; place-items: center; border: 1px solid var(--kg-line); border-radius: 14px; color: var(--kg-accent); background: var(--kg-accent-fill); flex: none; }
.dd-page .dd-brandtext { display: flex; flex-direction: column; gap: 2px; line-height: 1.15; }
.dd-page .dd-kicker { font-size: 9.5px; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; color: var(--kg-accent); }
.dd-page .dd-title { display: block; font-size: 22px; font-weight: 800; letter-spacing: .08em; color: var(--kg-fg); }
.dd-page .dd-select { flex: 1 1 180px; max-width: 320px; background: rgba(255, 255, 255, .04); border: 1px solid var(--kg-line); border-radius: 12px; color: var(--kg-fg); padding: 8px 12px; font-size: 13px; outline: none; }
.dd-page .dd-select:focus { border-color: var(--kg-accent); }
.dd-page select, .dd-page option { color-scheme: dark; }
.dd-page select option, .dd-page .dd-select option { background-color: #10131a; color: #f4f1ea; }
.dd-page select option:checked, .dd-page .dd-select option:checked { background-color: #213b3b; color: #f4f1ea; }
.dd-page select option:hover, .dd-page select option:focus { background-color: #24302f; color: #ffffff; }
.dd-page .dd-btn { border-radius: 12px; border: 1px solid var(--kg-line); background: rgba(255, 255, 255, .055); color: var(--kg-fg); padding: 8px 14px; font-weight: 600; letter-spacing: .01em; cursor: pointer; transition: border-color .18s ease, background-color .18s ease, color .18s ease; }
.dd-page .dd-btn:hover { border-color: var(--kg-accent); background: var(--kg-accent-fill); }
.dd-page .dd-btn:focus-visible, .dd-page .dd-tab:focus-visible, .dd-page .dd-kitbtn:focus-visible { outline: 2px solid var(--kg-accent); outline-offset: 2px; }
.dd-page .dd-btn-primary { background: var(--kg-accent); border-color: var(--kg-accent); color: #061512; font-weight: 700; }
.dd-page .dd-btn-primary:hover { background: #a9e2d8; border-color: #a9e2d8; }
.dd-page .dd-btn-new { font-weight: 600; }
.dd-page .dd-btn-danger { background: transparent; border-color: rgba(226, 139, 122, .55); color: #e28b7a; }
.dd-page .dd-btn-sm { padding: 4px 11px; font-size: 12px; border-radius: 10px; }
.dd-page .dd-btn:disabled { opacity: .45; cursor: not-allowed; }
.dd-page .dd-kitbtn { margin-top: 0; white-space: nowrap; }
.dd-page .dd-kitbtn.is-on { background: var(--kg-accent); border-color: var(--kg-accent); color: #061512; font-weight: 700; }
.dd-page .dd-chip { border: 1px solid var(--kg-line); background: rgba(255, 255, 255, .035); border-radius: 999px; color: var(--kg-muted); }
.dd-page .dd-chip-idle, .dd-page .dd-chip-speaker, .dd-page .dd-chip-route { color: var(--kg-accent); }
.dd-page .dd-chip-run { color: #d8c193; }
.dd-page .dd-chip-off { color: #e28b7a; }
.dd-page .dd-stages, .dd-page .dd-stats, .dd-page .dd-guide, .dd-page .dd-tabs, .dd-page .dd-meta, .dd-page .dd-kit { max-width: 1200px; margin-left: auto; margin-right: auto; }
.dd-page .dd-tabs { gap: 2px; border-bottom: 1px solid var(--kg-line); margin-bottom: 18px; }
.dd-page .dd-tab { padding: 10px 14px; color: var(--kg-muted); border-bottom: 2px solid transparent; border-radius: 0; font-weight: 500; transition: color .18s ease, border-color .18s ease; }
.dd-page .dd-tab:hover { color: var(--kg-fg); }
.dd-page .dd-tab.is-on { color: var(--kg-fg); border-bottom-color: var(--kg-accent); font-weight: 700; }
.dd-page .dd-stage { background: rgba(255, 255, 255, .03); border-color: var(--kg-line); color: var(--kg-muted); padding: 4px 11px; font-size: 11.5px; }
.dd-page .dd-stage.is-done { color: var(--kg-accent); }
.dd-page .dd-stage.is-on { background: transparent; color: var(--kg-accent); border-color: var(--kg-accent); font-weight: 700; }
.dd-page .dd-stat { background: var(--kg-card); border: 1px solid var(--kg-line); border-radius: 14px; padding: 12px 16px; min-width: 96px; }
.dd-page .dd-stat strong { font-size: 22px; font-weight: 800; letter-spacing: -.02em; line-height: 1.2; }
.dd-page .dd-stat span { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--kg-muted); }
.dd-page .dd-guide { background: var(--kg-card); border: 1px solid var(--kg-line); border-left: 3px solid var(--kg-accent); border-radius: 0 14px 14px 0; padding: 12px 16px; }
.dd-page .dd-guide-label { color: var(--kg-accent); letter-spacing: .04em; }
.dd-page .dd-body { max-width: 1200px; margin: 0 auto; }
.dd-page .dd-hero { text-align: left; max-width: 860px; margin: 66px auto 30px; padding: 0 2px; }
.dd-page .dd-hero-kicker, .dd-page .dd-kit-hero .dd-kicker { font-size: 10.5px; font-weight: 700; letter-spacing: .24em; text-transform: uppercase; color: var(--kg-accent); margin-bottom: 16px; }
.dd-page .dd-hero h2 { font-size: 46px; line-height: 1.16; letter-spacing: -.015em; font-weight: 800; margin: 0 0 18px; color: var(--kg-fg); }
.dd-page .dd-hero p { font-size: 16px; line-height: 1.85; color: var(--kg-muted); max-width: 640px; margin: 0; }
.dd-page .dd-hero::after { content: ""; display: block; width: 148px; height: 2px; margin-top: 28px; background: linear-gradient(90deg, #8fd3c8, rgba(143, 211, 200, 0)); }
.dd-page .dd-create-wrap { max-width: 900px; margin: 0 auto 32px; background: var(--kg-card); border: 1px solid var(--kg-line); border-radius: 16px; padding: 24px 26px; box-sizing: border-box; animation: kg-rise .22s cubic-bezier(.22, 1, .36, 1) both; }
.dd-page .dd-create-wrap .dd-create { background: transparent; border: 0; padding: 0; }
.dd-page input, .dd-page textarea, .dd-page select { border-radius: 10px; }
.dd-page input:focus, .dd-page textarea:focus, .dd-page select:focus { outline: none; border-color: var(--kg-accent); }
.dd-page .dd-card, .dd-page .dd-shot, .dd-page .dd-voiceitem, .dd-page .dd-episode-group { background: var(--kg-card); border: 1px solid var(--kg-line); border-radius: 16px; }
.dd-page .dd-btn, .dd-page .dd-card, .dd-page .dd-stat, .dd-page .dd-shot, .dd-page .dd-kit-item { transition: border-color .18s ease, background-color .18s ease; }
.dd-page .dd-card:hover, .dd-page .dd-shot:hover, .dd-page .dd-kit-item:hover { border-color: rgba(143, 211, 200, .34); }
.dd-page .dd-ref, .dd-page .dd-thumb { border-radius: 12px; border-color: var(--kg-line); }
.dd-page .dd-video { border-radius: 14px; background: #050608; }
.dd-page .dd-pre, .dd-page .dd-edit, .dd-page .dd-musicbox { background: rgba(255, 255, 255, .025); border-color: var(--kg-line); border-radius: 12px; }
.dd-page .dd-label { letter-spacing: .06em; text-transform: uppercase; font-size: 10.5px; color: var(--kg-muted); }
.dd-page .dd-h3 { font-size: 15px; letter-spacing: .01em; }
.dd-page .dd-chat { border-radius: 16px; border: 1px solid var(--kg-line); background: var(--kg-card); }
.dd-page .dd-chat-head { border-bottom-color: var(--kg-line); }
.dd-page .dd-msg { border-radius: 12px; }
.dd-page .dd-msg-user { background: var(--kg-accent); color: #061512; font-weight: 500; }
.dd-page .dd-msg-assistant { background: rgba(255, 255, 255, .055); color: var(--kg-fg); }
.dd-page .dd-chat-input { border-top-color: var(--kg-line); }
.dd-page .dd-bar { background: rgba(255, 255, 255, .08); }
.dd-page .dd-bar-fill { background: var(--kg-accent); }
.dd-page .dd-err { color: #e28b7a; }
@keyframes kg-rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
@media (prefers-reduced-motion: reduce) { .dd-page .dd-create-wrap { animation: none; } }

/* 套件管家 */
.dd-kit { animation: kg-rise .22s cubic-bezier(.22, 1, .36, 1) both; }
.dd-kit-hero { margin: 10px 0 26px; max-width: 820px; }
.dd-kit-hero h2 { font-size: 40px; line-height: 1.15; font-weight: 800; letter-spacing: -.01em; margin: 0 0 12px; color: var(--kg-fg); }
.dd-kit-hero p { margin: 0; font-size: 15px; line-height: 1.8; color: var(--kg-muted); max-width: 700px; }
.dd-kit-loading { padding: 36px 0; color: var(--kg-muted); }
.dd-kit-alert { border: 1px solid rgba(226, 139, 122, .45); color: #e28b7a; background: rgba(226, 139, 122, .07); padding: 10px 14px; border-radius: 12px; margin-bottom: 14px; font-size: 12.5px; }
.dd-kit-summary { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; border: 1px solid var(--kg-line); border-radius: 16px; padding: 16px 18px; margin-bottom: 18px; background: var(--kg-card); }
.dd-kit-summary.is-ready { border-left: 3px solid var(--kg-accent); border-radius: 0 16px 16px 0; }
.dd-kit-summary.is-gap { border-left: 3px solid #d8c193; border-radius: 0 16px 16px 0; }
.dd-kit-score { display: flex; align-items: baseline; gap: 4px; color: var(--kg-fg); min-width: 78px; }
.dd-kit-score strong { font-size: 34px; line-height: 1; font-weight: 800; letter-spacing: -.03em; }
.dd-kit-score span { font-size: 14px; color: var(--kg-muted); }
.dd-kit-summary-text { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 240px; }
.dd-kit-summary-text strong { font-size: 14px; }
.dd-kit-summary-text span { font-size: 12px; color: var(--kg-muted); }
.dd-kit-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(330px, 1fr)); gap: 12px; }
.dd-kit-item { background: var(--kg-card); border: 1px solid var(--kg-line); border-radius: 16px; padding: 16px 17px 14px; display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.dd-kit-item.is-missing { border-left: 2px solid rgba(226, 139, 122, .55); }
.dd-kit-item.is-partial { border-left: 2px solid #d8c193; }
.dd-kit-item.is-ready { border-left: 2px solid var(--kg-accent); }
.dd-kit-item-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dd-kit-no { font-size: 10.5px; font-weight: 700; letter-spacing: .1em; color: var(--kg-muted); }
.dd-kit-name { font-size: 15px; font-weight: 700; color: var(--kg-fg); }
.dd-kit-state { margin-left: auto; font-size: 10.5px; font-weight: 700; letter-spacing: .08em; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--kg-line); color: var(--kg-muted); white-space: nowrap; }
.dd-kit-state.is-ready { color: var(--kg-accent); border-color: rgba(143, 211, 200, .45); }
.dd-kit-state.is-partial { color: #d8c193; border-color: rgba(216, 193, 147, .4); }
.dd-kit-state.is-missing { color: #e28b7a; border-color: rgba(226, 139, 122, .35); }
.dd-kit-role { font-size: 12px; color: var(--kg-muted); line-height: 1.6; }
.dd-kit-detail { font-size: 12.5px; color: var(--kg-fg); line-height: 1.6; }
.dd-kit-path { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 11px; color: var(--kg-muted); background: rgba(0, 0, 0, .24); border: 1px solid var(--kg-line); border-radius: 8px; padding: 4px 8px; overflow-wrap: anywhere; }
.dd-kit-hint { font-size: 11.5px; line-height: 1.65; color: var(--kg-muted); }
.dd-kit-item-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 4px; }
.dd-kit-tag { font-size: 10px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--kg-muted); }
.dd-kit-foot { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--kg-line); font-size: 11.5px; color: var(--kg-muted); line-height: 1.7; }
.dd-kit-job { background: var(--kg-card); border: 1px solid var(--kg-line); border-radius: 16px; padding: 14px 16px; margin-bottom: 16px; }
.dd-kit-job.is-error { border-color: rgba(226, 139, 122, .45); }
.dd-kit-job-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 12.5px; }
.dd-kit-job-head strong { font-size: 13px; }
.dd-kit-job-head span { color: var(--kg-muted); flex: 1; }
.dd-kit-progress { height: 4px; background: rgba(255, 255, 255, .08); border-radius: 2px; overflow: hidden; margin: 10px 0 7px; }
.dd-kit-progress-fill { height: 100%; background: var(--kg-accent); border-radius: 2px; transition: width .4s ease; }
.dd-kit-job-msg { font-size: 11.5px; color: var(--kg-muted); overflow-wrap: anywhere; }
@media (max-width: 760px) {
  .dd-page { padding: 20px 16px 48px; }
  .dd-page .dd-hero h2 { font-size: 34px; }
  .dd-page .dd-hero { margin-top: 38px; }
  .dd-page .dd-kit-hero h2 { font-size: 30px; }
  .dd-page .dd-title { font-size: 19px; }
  .dd-page .dd-kit-grid { grid-template-columns: 1fr; }
}

/* 顶层模式导航 */
.dd-topnav { display: flex; flex-wrap: wrap; gap: 4px; max-width: 1200px; margin: 0 auto 22px; align-items: center; border-bottom: 1px solid var(--kg-line); }
.dd-topnav-item { background: none; border: 0; border-bottom: 2px solid transparent; color: var(--kg-muted); padding: 9px 16px 11px; font-family: inherit; font-size: 13px; font-weight: 600; letter-spacing: .02em; cursor: pointer; transition: color .18s ease, border-color .18s ease; }
.dd-topnav-item:hover { color: var(--kg-fg); }
.dd-topnav-item.is-on { color: var(--kg-fg); border-bottom-color: var(--kg-accent); }
.dd-page .dd-byline { display: flex; flex-wrap: wrap; gap: 2px 12px; margin-top: 2px; font-size: 10.5px; line-height: 1.35; letter-spacing: .03em; color: var(--kg-muted); }
.dd-page .dd-byline b { color: var(--kg-accent); font-weight: 600; }

/* 快速生成 */
.dd-quick-wrap { max-width: 1200px; margin: 0 auto; }
.dd-quick-hero { margin: 10px 0 26px; max-width: 820px; }
.dd-quick-hero h2 { font-size: 44px; line-height: 1.14; letter-spacing: -.015em; font-weight: 800; margin: 0 0 12px; color: var(--kg-fg); }
.dd-quick-hero p { margin: 0; color: var(--kg-muted); font-size: 15px; line-height: 1.8; }
.dd-quick-form { animation: kg-rise .22s cubic-bezier(.22, 1, .36, 1) both; }
.dd-quick-card { background: var(--kg-card); border: 1px solid var(--kg-line); border-radius: 16px; padding: 18px 20px 20px; }
.dd-quick-types { display: flex; flex-wrap: wrap; gap: 6px; padding: 4px; background: rgba(255, 255, 255, .035); border: 1px solid var(--kg-line); border-radius: 14px; width: fit-content; max-width: 100%; margin-bottom: 14px; }
.dd-quick-type { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; background: transparent; border: 1px solid transparent; color: var(--kg-muted); border-radius: 10px; padding: 7px 16px; cursor: pointer; text-align: left; font-family: inherit; transition: background-color .18s ease, color .18s ease, border-color .18s ease; }
.dd-quick-type:hover { color: var(--kg-fg); }
.dd-quick-type.is-on { background: var(--kg-accent-fill); border-color: rgba(143, 211, 200, .38); color: var(--kg-fg); }
.dd-quick-type-name { font-size: 13px; font-weight: 700; }
.dd-quick-type-sub { font-size: 10px; color: var(--kg-muted); letter-spacing: .01em; }
.dd-quick-prompt { width: 100%; box-sizing: border-box; resize: vertical; min-height: 124px; background: rgba(0, 0, 0, .24); color: var(--kg-fg); border: 1px solid var(--kg-line); border-radius: 12px; padding: 14px 15px; font-family: inherit; font-size: 14px; line-height: 1.75; outline: none; }
.dd-quick-prompt::placeholder { color: #85827a; }
.dd-quick-prompt:focus { border-color: var(--kg-accent); }
.dd-quick-examples { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 9px 0 14px; color: var(--kg-muted); font-size: 11.5px; }
.dd-quick-example { background: none; border: 1px solid var(--kg-line); border-radius: 999px; color: var(--kg-muted); padding: 3px 10px; font-family: inherit; font-size: 11px; cursor: pointer; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dd-quick-example:hover { color: var(--kg-accent); border-color: rgba(143, 211, 200, .45); }
.dd-quick-fields { display: flex; flex-wrap: wrap; gap: 10px 12px; align-items: flex-end; }
.dd-quick-field { display: flex; flex-direction: column; gap: 5px; font-size: 11px; color: var(--kg-muted); letter-spacing: .02em; min-width: 108px; }
.dd-quick-field select, .dd-quick-field input { background: rgba(0, 0, 0, .24); color: var(--kg-fg); border: 1px solid var(--kg-line); border-radius: 10px; padding: 8px 10px; font-family: inherit; font-size: 12.5px; height: 36px; box-sizing: border-box; }
.dd-quick-field select { min-width: 132px; }
.dd-quick-field select:focus, .dd-quick-field input:focus { outline: none; border-color: var(--kg-accent); }
.dd-quick-static { background: rgba(255, 255, 255, .035); border: 1px solid var(--kg-line); border-radius: 10px; padding: 8px 12px; font-size: 12.5px; color: var(--kg-fg); height: 20px; display: flex; align-items: center; white-space: nowrap; }
.dd-quick-input { width: 106px; }
.dd-quick-lyrics { width: 240px; }
.dd-quick-err { color: #e28b7a; font-size: 12.5px; margin-top: 12px; line-height: 1.6; }
.dd-quick-warn { margin-top: 12px; border: 1px solid rgba(216, 193, 147, .35); background: rgba(216, 193, 147, .06); color: #d8c193; border-radius: 12px; padding: 8px 12px; font-size: 11.5px; line-height: 1.65; }
.dd-quick-submitrow { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 18px; }
.dd-quick-hint { font-size: 11.5px; color: var(--kg-muted); }
.dd-quick-submit { border: 1px solid var(--kg-accent); background: var(--kg-accent); color: #061512; border-radius: 12px; padding: 10px 24px; font-family: inherit; font-size: 13.5px; font-weight: 800; letter-spacing: .04em; cursor: pointer; transition: background-color .18s ease, transform .18s ease; }
.dd-quick-submit:hover { background: #a9e2d8; }
.dd-quick-submit:disabled { opacity: .42; cursor: not-allowed; }
.dd-quick-historyhead { display: flex; align-items: baseline; gap: 12px; margin: 30px 0 12px; flex-wrap: wrap; }
.dd-quick-historyhead h3 { margin: 0; font-size: 17px; font-weight: 700; color: var(--kg-fg); }
.dd-quick-historyhead span { font-size: 11.5px; color: var(--kg-muted); }
.dd-quick-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 14px; }
.dd-quick-job { background: var(--kg-card); border: 1px solid var(--kg-line); border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; min-width: 0; }
.dd-quick-job.is-done:hover { border-color: rgba(143, 211, 200, .38); }
.dd-quick-result { background: rgba(0, 0, 0, .32); min-height: 210px; display: flex; align-items: center; justify-content: center; border-bottom: 1px solid var(--kg-line); }
.dd-quick-media { width: 100%; max-height: 420px; display: block; object-fit: contain; background: #050608; }
video.dd-quick-media { max-height: 390px; aspect-ratio: 16 / 9; }
.dd-quick-audio { width: 100%; box-sizing: border-box; padding: 22px; display: flex; align-items: center; gap: 12px; }
.dd-quick-wave { width: 46px; height: 46px; flex: none; display: grid; place-items: center; border: 1px solid rgba(143, 211, 200, .42); border-radius: 12px; background: var(--kg-accent-fill); color: var(--kg-accent); font-size: 20px; }
.dd-quick-audio audio { width: 100%; height: 38px; }
.dd-quick-progress { width: 100%; box-sizing: border-box; padding: 28px 24px; }
.dd-quick-progress-top { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; margin-bottom: 10px; }
.dd-quick-progress-top strong { font-size: 12.5px; color: var(--kg-fg); font-weight: 600; }
.dd-quick-progress-top span { font-size: 12px; color: var(--kg-accent); font-variant-numeric: tabular-nums; }
.dd-quick-progressbar { height: 4px; background: rgba(255, 255, 255, .09); border-radius: 2px; overflow: hidden; }
.dd-quick-progressbar > div { height: 100%; background: var(--kg-accent); border-radius: 2px; transition: width .5s ease; }
.dd-quick-progress-note { display: block; font-size: 11.5px; color: var(--kg-muted); margin-top: 10px; }
.dd-quick-progress-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 10px; }
.dd-quick-progress-foot .dd-quick-progress-note { margin-top: 0; flex: 1; }
.dd-quick-stop { flex: none; border: 1px solid rgba(226, 139, 122, .5); background: rgba(226, 139, 122, .08); color: #e28b7a; border-radius: 10px; padding: 6px 14px; font-family: inherit; font-size: 12px; font-weight: 700; cursor: pointer; transition: background-color .18s ease, border-color .18s ease; }
.dd-quick-stop:hover { background: rgba(226, 139, 122, .16); border-color: #e28b7a; }
.dd-quick-stop:disabled { opacity: .55; cursor: not-allowed; }
.dd-quick-progress-top .dd-quick-elapsed { color: var(--kg-accent); font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: .02em; white-space: nowrap; }
.dd-quick-progressbar.is-indeterminate > div { width: 36%; animation: dd-quick-indeterminate 1.35s ease-in-out infinite; }
.dd-quick-duration { color: var(--kg-accent); font-weight: 600; }
@keyframes dd-quick-indeterminate { from { transform: translateX(-120%); } to { transform: translateX(320%); } }
@media (prefers-reduced-motion: reduce) { .dd-quick-progressbar.is-indeterminate > div { animation: none; width: 100%; } }
.dd-quick-errorbox { width: 100%; box-sizing: border-box; padding: 22px 24px; display: flex; flex-direction: column; gap: 6px; }
.dd-quick-errorbox strong { color: #e28b7a; font-size: 13px; }
.dd-quick-errorbox span { color: var(--kg-muted); font-size: 12px; line-height: 1.65; overflow-wrap: anywhere; }
.dd-quick-cancelled { width: 100%; box-sizing: border-box; padding: 26px 24px; display: flex; flex-direction: column; gap: 6px; }
.dd-quick-cancelled strong { color: var(--kg-fg); font-size: 13px; }
.dd-quick-cancelled span { color: var(--kg-muted); font-size: 12px; line-height: 1.65; }
.dd-quick-job-body { padding: 13px 16px 15px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dd-quick-job-head { display: flex; align-items: center; gap: 8px; }
.dd-quick-kind { font-size: 11px; font-weight: 700; color: var(--kg-accent); border: 1px solid rgba(143, 211, 200, .35); border-radius: 999px; padding: 2px 8px; }
.dd-quick-status { font-size: 11px; color: var(--kg-muted); border: 1px solid var(--kg-line); border-radius: 999px; padding: 2px 8px; }
.dd-quick-status.is-done { color: var(--kg-accent); border-color: rgba(143, 211, 200, .35); }
.dd-quick-status.is-running, .dd-quick-status.is-queued { color: #d8c193; border-color: rgba(216, 193, 147, .32); }
.dd-quick-status.is-error { color: #e28b7a; border-color: rgba(226, 139, 122, .35); }
.dd-quick-status.is-cancelled { color: var(--kg-muted); border-color: var(--kg-line); }
.dd-quick-time { margin-left: auto; font-size: 11px; color: var(--kg-muted); }
.dd-quick-job-prompt { margin: 0; font-size: 12.5px; color: var(--kg-fg); line-height: 1.65; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.dd-quick-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; color: var(--kg-muted); font-size: 11px; }
.dd-quick-actions { display: flex; gap: 8px; margin-top: 2px; }
.dd-quick-del { color: var(--kg-muted); }
.dd-quick-del:hover { color: #e28b7a; border-color: rgba(226, 139, 122, .5); background: rgba(226, 139, 122, .06); }
.dd-quick-tovideo { color: var(--kg-accent); border-color: rgba(143, 211, 200, .45); background: var(--kg-accent-fill); }
.dd-quick-tovideo:hover { color: #061512; background: var(--kg-accent); border-color: var(--kg-accent); }
.dd-quick-empty { border: 1px dashed var(--kg-line); border-radius: 16px; padding: 34px 24px; display: flex; flex-direction: column; gap: 6px; align-items: center; text-align: center; }
.dd-quick-empty strong { font-size: 15px; color: var(--kg-fg); }
.dd-quick-empty span { font-size: 12.5px; color: var(--kg-muted); }
@media (max-width: 760px) {
  .dd-quick-hero h2 { font-size: 32px; }
  .dd-quick-hero { margin-top: 12px; }
  .dd-quick-card { padding: 14px; }
  .dd-quick-grid { grid-template-columns: 1fr; }
  .dd-quick-static { white-space: normal; height: auto; }
  .dd-quick-lyrics { width: 180px; }
}
.dd-quick-attach { margin-top: 12px; padding: 12px 14px; border: 1px solid var(--kg-line); border-radius: 12px; background: rgba(0, 0, 0, .2); }
.dd-quick-uploadrow { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.dd-quick-upload { position: relative; display: inline-flex; align-items: center; gap: 6px; border: 1px dashed rgba(143, 211, 200, .45); border-radius: 10px; padding: 7px 13px; color: var(--kg-accent); background: var(--kg-accent-fill); font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.dd-quick-upload:hover { border-style: solid; }
.dd-quick-upload input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.dd-quick-attachments { display: flex; flex-wrap: wrap; gap: 8px; width: 100%; }
.dd-quick-attachment { display: inline-flex; align-items: center; gap: 7px; border: 1px solid var(--kg-line); border-radius: 10px; background: rgba(255, 255, 255, .04); padding: 4px 8px 4px 4px; font-size: 11.5px; color: var(--kg-fg); max-width: 100%; }
.dd-quick-attachment img { width: 38px; height: 38px; object-fit: cover; border-radius: 7px; display: block; flex: none; }
.dd-quick-attachment span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 200px; }
.dd-quick-attachment button { flex: none; background: none; border: 0; color: var(--kg-muted); font-size: 15px; line-height: 1; padding: 2px 4px; cursor: pointer; }
.dd-quick-attachment button:hover { color: #e28b7a; }
.dd-quick-audiochip { padding: 5px 8px 5px 11px; border-color: rgba(143, 211, 200, .3); color: var(--kg-accent); }
.dd-quick-attach-note { flex: 1 1 100%; font-size: 11px; line-height: 1.65; color: var(--kg-muted); }
`;

    /* ------------------------------------------------------------ apply */

    return {
      inject: ['slots', 'locale', 'layout', 'sessions', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => {
          const offs = [];
          for (const [locale, dict] of [['zh', ZH], ['zh-CN', ZH], ['en', EN]]) {
            try { offs.push(ctx.locale.register('drama-director', locale, dict)); } catch {}
          }
          return () => offs.forEach((off) => off && off());
        }, 'drama-director: locale');
        const t = ctx.locale.bind('drama-director');
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: 'drama-director', order: 6, label: () => t('panel.title'),
        }, (props) => h(Icon, { size: (props && props.size) || 20, active: !!(props && props.active) })));
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: 'drama-director',
        }, (props) => h(Panel, { ...props, ctx, t })));
      },
    };
  },
});
