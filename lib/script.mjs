/**
 * 剧本 / 故事大纲的因果结构校验（启发式，advisory）。
 * 目标：把「然后…然后…」变成「因为…所以…但是…结果…」，
 * 并在写镜头前先过一遍：logline、因果节拍、setup→payoff、集尾 hook。
 */

function cell(v) {
  return String(v ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '／').trim();
}

export function outlineMarkdown(outline = {}) {
  const o = outline || {};
  const beats = Array.isArray(o.beats) ? o.beats : [];
  const lines = ['# 故事大纲 / 因果节拍表', ''];
  if (o.logline) lines.push(`**一句话故事（logline）**：${o.logline}`, '');
  if (o.theme) lines.push(`**主题 / 反讽**：${o.theme}`, '');
  lines.push('| # | 时间 | 场景 | 谁想要什么 want | 前因 because | 阻碍 but | 结果 therefore | 伏笔 setup | 回收 payoff |');
  lines.push('|---|---|---|---|---|---|---|---|---|');
  beats.forEach((b, i) => {
    lines.push(`| ${i + 1} | ${cell(b.t)} | ${cell(b.scene)} | ${cell(b.want)} | ${cell(b.because)} | ${cell(b.but)} | ${cell(b.therefore)} | ${cell(b.setup)} | ${cell(b.payoff)} |`);
  });
  if (beats.length) lines.push('');
  if (o.hook) lines.push(`**集尾钩子（hook）**：${o.hook}`);
  return lines.join('\n') + '\n';
}

const CAUSAL_WORD_RE = /因为|由于|所以|因此|但是|但|却|然而|可是|结果|于是|不料|原来|反而|竟然|谁知|哪知|只是|不过|直到/;
const SEQUENCE_ONLY_RE = /^(?:然后|接着|后来|随后)[，,、\s]*/;

export function outlineLint(outline, { durationSec = 60 } = {}) {
  const o = outline || {};
  const errors = [];
  const warnings = [];
  const logline = String(o.logline || '').trim();
  if (!logline) errors.push('缺少 logline：一句话写清「谁想要什么，为什么紧迫/代价是什么，但什么在阻挡」');
  else if (logline.length < 12) warnings.push('logline 太短：至少包含 主角 + 目标 + 阻碍/代价');
  if (!String(o.theme || '').trim()) warnings.push('建议写 theme（主题/反讽句），后面每场戏都为它服务');
  const beats = Array.isArray(o.beats) ? o.beats : [];
  const minBeats = durationSec <= 40 ? 3 : durationSec <= 75 ? 5 : 6;
  const maxBeats = durationSec <= 40 ? 5 : durationSec <= 75 ? 7 : 9;
  if (!beats.length) {
    errors.push('没有 beats：先写因果节拍表（每拍：时间/场景/want/because/but/therefore），再写剧本');
  } else {
    if (beats.length < minBeats) warnings.push(`节拍数 ${beats.length} 少于建议（${durationSec}s 建议 ≥${minBeats} 个：30s 3–4 / 60s 5–6 / 90s 6–8）`);
    if (beats.length > maxBeats) warnings.push(`节拍数 ${beats.length} > 建议上限 ${maxBeats}：一集只做一件事（一个目标、一个阻力、一次反转），不要把所有阶段塞进一集`);
  }
  const scenes = [...new Set(beats.map((b) => String(b.scene || '').trim()).filter(Boolean))];
  const maxScenes = durationSec <= 110 ? 3 : 4;
  if (scenes.length > maxScenes) warnings.push(`场景数 ${scenes.length} > 建议 ${maxScenes}（30–90 秒每集 ≤3 场；多场景会稀释因果）`);
  const setups = [];
  const payoffs = [];
  const perBeatLimit = durationSec <= 40 ? 110 : durationSec <= 75 ? 150 : 180;
  const overloadedBeats = [];
  beats.forEach((b, i) => {
    for (const f of ['t', 'scene', 'want', 'because', 'but', 'therefore']) {
      if (!String(b[f] ?? '').trim()) errors.push(`beat ${i + 1} 缺 ${f}`);
    }
    const because = String(b.because || '').trim();
    if (SEQUENCE_ONLY_RE.test(because) && !CAUSAL_WORD_RE.test(because.replace(SEQUENCE_ONLY_RE, ''))) {
      warnings.push(`beat ${i + 1} 的 because 像流水账「然后…」：改成「因为…所以…但…」的因果句`);
    }
    const causal = CAUSAL_WORD_RE.test(`${because} ${b.but || ''} ${b.therefore || ''}`);
    if (!causal) warnings.push(`beat ${i + 1} 找不到因果转折词（因为/所以/但/却/结果/于是…）：检查是不是只写了「然后」`);
    if (String(b.setup || '').trim()) setups.push({ i, text: String(b.setup).trim() });
    if (String(b.payoff || '').trim()) payoffs.push({ i, text: String(b.payoff).trim() });
    const load = [b.want, b.because, b.but, b.therefore, b.setup, b.payoff].join('').replace(/\s+/g, '').length;
    if (load > perBeatLimit) overloadedBeats.push({ i: i + 1, chars: load });
  });
  if (overloadedBeats.length) warnings.push(`第 ${overloadedBeats.map((x) => x.i).join('、')} 拍信息量过大（单拍 >${perBeatLimit} 字）：一拍只做一件事/一个转折；把细节留给正文或后续集，不要在一拍里连续多个反转`);
  if (setups.length && !payoffs.length) warnings.push(`有 ${setups.length} 个 setup 伏笔但没有 payoff 回收：契诃夫之枪必须响（或删掉那个 setup）`);
  if (payoffs.length && !setups.length) warnings.push(`有 ${payoffs.length} 个 payoff 回收但没有 setup 伏笔：回收前必须在前面埋过`);
  for (const s of setups) {
    const hit = payoffs.find((p) => {
      const a = s.text.replace(/\s+/g, '').slice(0, 8);
      return a.length >= 2 && (p.text.includes(a) || s.text.includes(p.text.replace(/\s+/g, '').slice(0, 8)));
    });
    if (!hit && payoffs.length) warnings.push(`setup「${s.text.slice(0, 24)}」没找到对应 payoff（可在后面某拍 payoff 写同一物件/台词/动作）`);
  }
  const hook = String(o.hook || '').trim();
  if (!hook) warnings.push('缺 hook：集尾钩子应是一个从本集高潮结果里自然产生的新问题/反转（不是凭空再加一个事件）');
  else if (hook.length < 6) warnings.push('hook 太短：写成「因为本集的结果，接下来会怎样？」的新问题');
  else if (!/[？?]/.test(hook) && !CAUSAL_WORD_RE.test(hook)) warnings.push('hook 建议写成问句或以因果转折开头（「可是…」「直到…」）');
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    metrics: { loglineChars: logline.length, beats: beats.length, scenes, setups: setups.length, payoffs: payoffs.length, hasHook: !!hook },
  };
}

export function scriptLint(text, { durationSec = 60 } = {}) {
  const t = String(text || '');
  const errors = [];
  const warnings = [];
  if (!t.trim()) return { ok: false, errors: ['剧本为空'], warnings: [], metrics: {} };
  // 人物/设定/附录/补记 不算入正文密度
  const body = t.split(/\n#{1,4}\s*(?:人物|设定|附录|备注|补记)/)[0];
  const cjkChars = (body.match(/[\u4e00-\u9fff]/g) || []).length;
  const maxCjk = Math.round(durationSec * 26);
  const cjkPerSec = Math.round((cjkChars / durationSec) * 10) / 10;
  if (cjkChars > maxCjk) {
    errors.push(`正文过载：约 ${cjkChars} 个汉字 / ${durationSec}s（${cjkPerSec} 字/秒），相当于把 90 秒写成了一部完整电影。舒适上限约 ${maxCjk} 字：删到「一个目标、一个阻力、一次反转」，其余放进分集表或后续集`);
  } else if (cjkChars > maxCjk * 0.82) {
    warnings.push(`正文偏满：约 ${cjkChars} 个汉字 / ${durationSec}s（${cjkPerSec} 字/秒），建议留出动作、停连、呼吸空间`);
  }
  let dialogueChars = 0;
  for (const m of body.matchAll(/["“「『]([^"”」』\n]{1,160})["”」』]/g)) {
    dialogueChars += (m[1].match(/[\u4e00-\u9fffA-Za-z0-9]/g) || []).length;
  }
  const maxDialogue = Math.round(durationSec * 4.5);
  if (dialogueChars > maxDialogue * 1.05) warnings.push(`台词约 ${dialogueChars} 字 > ${durationSec}s 的舒适上限 ${maxDialogue} 字（4–5 字/秒）：成片会赶或被剪掉，删减台词或拆集`);
  else if (dialogueChars > durationSec * 3.6) warnings.push(`台词约 ${dialogueChars} 字（${Math.round((dialogueChars / durationSec) * 100) / 100} 字/秒）偏密：留出动作/停顿的气口`);
  if (dialogueChars === 0) warnings.push('没识别到引号内台词：如果这集全是动作/旁白请写清，否则把对白放进「」或“”。');
  let narrationLines = 0;
  let narrationChars = 0;
  for (const m of body.matchAll(/(?:旁白|画外音|VO|OS)[：:]?\s*[“"「『]([^”"」』\n]{1,300})[”"」』]/g)) {
    narrationLines += 1;
    narrationChars += (m[1].match(/[\u4e00-\u9fffA-Za-z0-9]/g) || []).length;
  }
  if (narrationLines >= 2 || narrationChars > 24) {
    warnings.push(`旁白/画外音 ${narrationLines} 句（约 ${narrationChars} 字）太多：不要用旁白讲世界观/前史；最多留 1 句≤15 字、与人物当下目标有关，其余用动作/道具/对白让观众自己拼出前因`);
  }
  const actionBlocks = (body.match(/^[△▲]/gm) || []).length;
  const maxActionBlocks = durationSec <= 40 ? 8 : durationSec <= 75 ? 18 : 24;
  if (actionBlocks > maxActionBlocks) warnings.push(`动作段 ${actionBlocks} 个 > ${durationSec}s 建议 ≤${maxActionBlocks}：动作太碎、信息太满；合并或删掉不改变局势的动作`);
  const seqCount = (t.match(/然后|接着|后来|随后/g) || []).length;
  const causeCount = (t.match(new RegExp(CAUSAL_WORD_RE.source, 'g')) || []).length;
  if (causeCount < 3) warnings.push(`全文只有 ${causeCount} 处因果/转折词：故事可能只是「然后…然后…」，补足「因为/所以/但/却/结果/于是」的因果链`);
  if (seqCount > causeCount) warnings.push(`顺承词（然后/接着/后来）${seqCount} > 因果转折词 ${causeCount}：把流水账改成「因为…所以…但是…结果…」`);
  const head = body.split(/\r?\n/).filter((l) => !/^#/.test(l)).join(' ').slice(0, 240);
  if (!/(?:！|？|“|「|冲突|反常|突然|却|竟|拒绝|威胁|失踪|死|血|钱|欠|逼|抢|退婚|背叛|冷笑|砸|跪|打断|再次|又)/.test(head)) warnings.push('开头 240 字内看不出钩子/冲突：黄金 3 秒要有一个具体的麻烦、反常或利害关系（且原因能从后面追溯）');
  const sceneHeadings = body.split(/\r?\n/).filter((l) => /^#{1,4}\s/.test(l) && /场|镜/.test(l)).length;
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    metrics: {
      chars: t.length, cjkChars, cjkPerSec, maxCjkChars: maxCjk, dialogueChars, maxDialogueChars: maxDialogue,
      narrationLines, narrationChars, actionBlocks, maxActionBlocks, causeWords: causeCount, sequenceWords: seqCount, sceneHeadings,
    },
  };
}
