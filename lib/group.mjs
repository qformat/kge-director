/**
 * 分组多镜（group multi-shot）工具：
 *  - 一个 H3 任务可以是一组（3–6 个文字 [Shot] 分镜）或单镜；
 *  - groupShots 存每个文字分镜的元数据（atSec/shotSize/cameraAngle/cameraMove/blocking/propState…）；
 *  - 组内切点由提示词里的 "At 00:03.500, the shot cuts to…" 驱动；
 *  - 这里提供规范化、提示词一致性检查、切点时间列表，以及节奏/镜头多样性 lint。
 */

export const PACING_PRESETS = {
  auto: { label: '自动（通用准则）', maxPushPull: 0.40, minWideFull: 0.15, maxClose: 0.55, minDistinctMoves: 4, minUnder3: 0.12 },
  'realistic-drama': { label: '写实都市/情感（参考 A）', maxPushPull: 0.25, minWideFull: 0.25, maxClose: 0.48, minDistinctMoves: 5, minUnder3: 0.30, minInsert: 0.05, maxBand: 0.55 },
  'stylized-wide': { label: '风格化宽银幕（参考 B）', maxPushPull: 0.30, minWideFull: 0.20, maxClose: 0.48, minDistinctMoves: 3, minUnder3: 0.08, minStatic: 0.20 },
  'handheld-thriller': { label: '手持灾难/惊悚（参考 C）', maxPushPull: 0.30, minWideFull: 0.15, maxClose: 0.50, minDistinctMoves: 4, minUnder3: 0.30, minHandheld: 0.10, minInsert: 0.04 },
  'sci-fi-action': { label: '科幻快战/动作（样片验证）', maxPushPull: 0.38, minWideFull: 0.15, maxClose: 0.50, minDistinctMoves: 5, minUnder3: 0.35 },
};

const str = (x) => (x === undefined || x === null ? '' : String(x));
const round3 = (x) => Math.round(Number(x) * 1000) / 1000;

/** 规范化 groupShots：按 atSec 升序、重编 n、首个 atSec 固定 0。 */
export function normalizeGroupShots(input) {
  if (!Array.isArray(input)) return [];
  const arr = input
    .filter((x) => x && typeof x === 'object')
    .map((x, i) => ({
      n: Math.max(1, Math.round(Number(x.n) || i + 1)),
      title: str(x.title),
      atSec: Math.max(0, Number(x.atSec ?? x.startSec) || 0),
      shotSize: str(x.shotSize),
      cameraAngle: str(x.cameraAngle),
      cameraMove: str(x.cameraMove),
      blocking: str(x.blocking),
      eyelineDir: str(x.eyelineDir),
      eyelineTarget: str(x.eyelineTarget),
      propState: str(x.propState),
      description: str(x.description),
    }))
    .sort((a, b) => (a.atSec - b.atSec) || (a.n - b.n));
  arr.forEach((x, i) => {
    x.n = i + 1;
    if (i === 0) x.atSec = 0;
  });
  return arr;
}

export function isGroupShot(shot) {
  return Array.isArray(shot?.groupShots) && shot.groupShots.length > 1;
}

/** 组内预期切点（不含第一个分镜的 0s 起点）。 */
export function groupCutTimes(shot) {
  const list = Array.isArray(shot?.groupShots) ? shot.groupShots : [];
  return list.slice(1).map((g) => round3(Math.max(0, Number(g.atSec) || 0)));
}

/** groupShots 元数据与 H3 提示词中的 [Shot N] / "At 00:xx.xxx" 是否一致。 */
export function groupLint(shot) {
  const errors = [];
  const warnings = [];
  const list = Array.isArray(shot?.groupShots) ? shot.groupShots : [];
  if (!list.length) return { errors, warnings, cuts: [] };
  if (list.length === 1) warnings.push('groupShots 只有 1 项；单镜请留空 groupShots，按普通镜头管理');
  const dur = Number(shot.frames || 0) / 24 || Number(shot.durationSec) || 0;
  if (list.length > 6) warnings.push(`groupShots 有 ${list.length} 个：一段内超过 6 个，H3 容易丢动作或切点漂移，建议拆成多组`);
  if (dur > 14.4) errors.push(`分组总时长 ${dur.toFixed(3)}s 超过 H3 单段上限 14.375s（345 帧）`);
  list.forEach((g, i) => {
    const t = Number(g.atSec);
    if (!Number.isFinite(t) || t < 0) errors.push(`[Shot ${i + 1}] atSec 非法: ${g.atSec}`);
    if (i === 0 && Math.abs(t) > 1e-6) errors.push('[Shot 1] atSec 必须为 0');
    if (i > 0 && !(t > Number(list[i - 1].atSec))) errors.push(`[Shot ${i + 1}] atSec=${t} 必须严格大于前一镜 ${list[i - 1].atSec}`);
    if (dur && t >= dur - 0.05) errors.push(`[Shot ${i + 1}] atSec=${t} 必须小于总时长 ${dur.toFixed(3)}s`);
    if (!g.shotSize) warnings.push(`[Shot ${i + 1}] 缺 shotSize`);
    if (!g.cameraMove) warnings.push(`[Shot ${i + 1}] 缺 cameraMove`);
  });
  if (list.length > 1) {
    const prompt = str(shot.prompt);
    // FL2VA 对齐句 "Picture 1 (from [Shot 1]) aligns…" 不是分镜标记，先剥掉再数
    const promptForMarks = prompt
      .replace(/\(\s*from\s+\[\s*Shot\s+\d+\s*\]\s*\)/gi, ' ')
      // retention_analysis 里的 "<Subject 1> (appears in [Shot 1], [Shot 2]…)" 是引用，不是分镜标记
      .replace(/\(\s*appears?\s+in[^)]*\)/gi, ' ');
    const marks = [...promptForMarks.matchAll(/\[\s*Shot\s+(\d+)\s*\]/gi)].map((m) => Number(m[1]));
    if (!marks.length) errors.push(`groupShots 有 ${list.length} 个分镜，但 prompt 里没有任何 [Shot N] 标记`);
    else {
      if (marks.length < list.length) errors.push(`groupShots 有 ${list.length} 个，prompt 只找到 ${marks.length} 个 [Shot N] 标记`);
      else if (marks.length > list.length) warnings.push(`groupShots 有 ${list.length} 个，但 prompt 有 ${marks.length} 个 [Shot N] 标记`);
      if (Math.max(...marks) > list.length || Math.min(...marks) < 1) warnings.push(`[Shot N] 编号与 groupShots 不一致（检测到 ${marks.join(',')}）`);
    }
    const ats = [...prompt.matchAll(/\bAt\s+(\d{1,2}):(\d{2}(?:\.\d+)?)/g)].map((m) => round3(Number(m[1]) * 60 + Number(m[2])));
    const expected = groupCutTimes({ groupShots: list });
    if (ats.length < expected.length) warnings.push(`提示词只写了 ${ats.length} 个 "At mm:ss" 切点，groupShots 预期 ${expected.length} 个`);
    expected.forEach((ex, i) => {
      const got = ats[i];
      if (got === undefined) return;
      if (Math.abs(got - ex) > 0.08) warnings.push(`[Shot ${i + 2}] 切点不一致：groupShots=${ex}s，prompt=${got}s`);
    });
    // 每个 [Shot N] 段落单独验对白构图/eyeline：不能靠同组其它 Shot 的 three-quarter/eyeline 词蒙混过关
    const bodyStart = promptForMarks.search(/(?:integrated_multimodal_description|detailed_description)\s*:/i);
    const body = bodyStart >= 0
      ? promptForMarks.slice(promptForMarks.indexOf(':', bodyStart) + 1)
      : promptForMarks;
    const hits = [];
    const blockRe = /\[\s*Shot\s+(\d+)\s*\]/gi;
    let hm;
    while ((hm = blockRe.exec(body))) hits.push({ n: Number(hm[1]), start: hm.index, after: blockRe.lastIndex });
    const EYELINE_RE = /\b(?:eyeline|eye[- ]line|gaze|stares?|glares?|glanc\w*|looks?\s+(?:down|up|over|at|toward|towards|across|back|away)|looking\s+(?:down|up|at|toward|towards)|eyes?\s+(?:stay|stays|rest|rests|lock|locks|fixed|are|follow|follows|on|toward|towards|down))\b/i;
    const ANGLED_RE = /\b(?:three[- ]quarter|3\/4|in profile|profile shot|profile two[- ]shot|profile two shot|from the side|side view|side angle|profile view)\b/i;
    for (let i = 0; i < hits.length; i += 1) {
      const h = hits[i];
      const txt = body.slice(h.after, i + 1 < hits.length ? hits[i + 1].start : undefined);
      if (!/<d>|\(S\d+\)/.test(txt)) continue;
      if (!ANGLED_RE.test(txt)) warnings.push(`[Shot ${h.n}] 对白段未写 in three-quarter profile / from the side / profile view / profile two-shot（不能用同组其它 Shot 的侧脸词代替）`);
      if (!EYELINE_RE.test(txt)) warnings.push(`[Shot ${h.n}] 对白段未写 eyeline（eyes stay fixed/looks toward… — never toward the lens）`);
    }
  }
  return { errors, warnings, cuts: groupCutTimes(shot) };
}

const SIZE_KEYS = ['wideFull', 'medium', 'close', 'insert', 'other'];
const MOVE_KEYS = ['pushPull', 'static', 'handheld', 'horizontal', 'vertical', 'tracking', 'arc', 'crane', 'rackFocus', 'other'];

export function sizeBucket(text) {
  const s = str(text).toLowerCase();
  if (!s.trim()) return 'other';
  // 取字符串里“最先出现”的景别词，避免把摘要 "medium close → medium-wide" 误归为 wideFull
  const rules = [
    ['insert', /\binsert(?:\s+shot)?\b|close[- ]?up of (?:his|her|the)|macro/i],
    ['wideFull', /extreme\s+wide|ultra\s+wide|\bwide(?:\s+shot)?\b|\bestablishing(?:\s+shot)?\b|\bfull(?:\s+shot|-?body)\b|medium[\s-]wide|profile\s+two[\s-]shot|\btwo[\s-]shot\b/i],
    ['close', /extreme\s+close|medium[\s-]close|close[\s-]?up\b/i],
    ['medium', /\bmedium(?:\s+shot)?\b/i],
  ];
  let best = null;
  for (const [key, re] of rules) {
    const m = re.exec(s);
    if (m && (!best || m.index < best.index)) best = { key, index: m.index };
  }
  if (best) return best.key;
  return 'other';
}

export function moveBucket(text) {
  const s = str(text).toLowerCase().trim();
  if (!s || /^multi/.test(s)) return 'other';
  // 一条 groupShots 记录只放一个主运镜；单镜若写了 "A / B" 用第一个为主
  const first = s.split(/[\/+;,]/)[0].trim() || s;
  if (/push|pull/.test(first)) return 'pushPull';
  if (/static|still|fixed|hold/.test(first)) return 'static';
  if (/hand-?held|shake/.test(first)) return 'handheld';
  if (/arc|orbit/.test(first)) return 'arc';
  if (/whip|pan|truck|horizontal/.test(first)) return 'horizontal';
  if (/tilt|pedestal|crane|vertical|jib/.test(first)) return 'vertical';
  if (/track|follow|dolly/.test(first)) return 'tracking';
  if (/rack.*focus|focus.*rack/.test(first)) return 'rackFocus';
  return 'other';
}

/** 把 shots 展开成节奏 lint 用的“真实镜头单元”：group 展开为若干 sub-shot，单镜就是自己。 */
export function expandPacingUnits(shots) {
  const units = [];
  const sorted = [...(shots || [])].sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0));
  for (const s of sorted) {
    const gs = Array.isArray(s.groupShots) ? s.groupShots : [];
    const chainedStart = s.mode === 'fl2va' && !!s.firstFrame;
    if (gs.length > 1) {
      const total = Number(s.frames || 0) / 24 || Number(s.durationSec) || 0;
      gs.forEach((g, i) => {
        const start = Number(g.atSec) || 0;
        const end = i + 1 < gs.length ? Number(gs[i + 1].atSec) || total : total;
        units.push({
          shotId: s.id, subN: i + 1, isGroup: true,
          title: g.title || `${s.title || s.id} [Shot ${i + 1}]`,
          dur: Math.max(0.05, end - start),
          shotSize: g.shotSize || '', cameraMove: g.cameraMove || '', cameraAngle: g.cameraAngle || '',
          blocking: g.blocking || '',
          chainedStart: chainedStart && i === 0,
        });
      });
    } else {
      units.push({
        shotId: s.id, subN: 0, isGroup: false,
        title: s.title || s.id,
        dur: Number(s.frames || 0) / 24 || Number(s.durationSec) || 0,
        shotSize: s.shotSize || '', cameraMove: s.cameraMove || '', cameraAngle: s.cameraAngle || '',
        blocking: s.blocking || '',
        chainedStart,
      });
    }
  }
  return units;
}

function pct(n, d) { return d ? n / d : 0; }
function median(arr) {
  if (!arr.length) return 0;
  const b = [...arr].sort((x, y) => x - y);
  const m = Math.floor(b.length / 2);
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
}

/**
 * 节奏 / 景别 / 运镜多样性 lint。只给 warning，不阻断渲染。
 * preset 见 PACING_PRESETS；项目字段 pacingPreset 为空时用 auto。
 */
export function paceLint(shots, { preset = 'auto' } = {}) {
  const key = PACING_PRESETS[preset] ? preset : 'auto';
  const P = PACING_PRESETS[key];
  const units = expandPacingUnits(shots);
  const n = units.length;
  const durs = units.map((u) => Number(u.dur) || 0);
  const total = durs.reduce((a, b) => a + b, 0);
  const mean = n ? total / n : 0;
  const med = median(durs);
  const sizes = Object.fromEntries(SIZE_KEYS.map((k) => [k, 0]));
  const moves = Object.fromEntries(MOVE_KEYS.map((k) => [k, 0]));
  const consecutiveSameSize = [];
  const consecutiveSameMove = [];
  let prevSize = ''; let prevSizeId = ''; let prevMove = ''; let prevMoveId = '';
  for (const u of units) {
    const sk = sizeBucket(u.shotSize); sizes[sk] += 1;
    const mk = moveBucket(u.cameraMove); moves[mk] += 1;
    const id = u.isGroup ? `${u.shotId}[Shot ${u.subN}]` : u.shotId;
    // FL2VA 首帧从上一镜/组尾帧无缝续写：跨接缝同景别/同运镜是刻意连续，不算单调
    if (prevSize && sk === prevSize && sk !== 'other' && !u.chainedStart) consecutiveSameSize.push(`${prevSizeId}→${id}`);
    if (prevMove && mk === prevMove && mk !== 'other' && !u.chainedStart) consecutiveSameMove.push(`${prevMoveId}→${id}`);
    prevSize = sk; prevSizeId = id; prevMove = mk; prevMoveId = id;
  }
  const pctOf = (x) => round3(pct(x, n));
  const under2 = durs.filter((d) => d < 2).length;
  const under3 = durs.filter((d) => d < 3).length;
  const band = durs.filter((d) => d >= 4.4 && d <= 5.95).length;
  const over8 = durs.filter((d) => d > 8).length;
  const short = units.filter((u) => u.dur < 3.05).length;
  const distinctMoves = MOVE_KEYS.filter((k) => k !== 'other' && moves[k] > 0).length;
  const shares = {
    wideFull: pctOf(sizes.wideFull), medium: pctOf(sizes.medium), close: pctOf(sizes.close), insert: pctOf(sizes.insert), other: pctOf(sizes.other),
    pushPull: pctOf(moves.pushPull), static: pctOf(moves.static), handheld: pctOf(moves.handheld),
    horizontal: pctOf(moves.horizontal), vertical: pctOf(moves.vertical), tracking: pctOf(moves.tracking), arc: pctOf(moves.arc),
  };
  const warnings = [];
  if (n >= 5) {
    if (shares.pushPull > P.maxPushPull) warnings.push(`推拉（Push In/Pull Out）占 ${(shares.pushPull * 100).toFixed(0)}%（阈值 ${(P.maxPushPull * 100).toFixed(0)}%）：参考片只有 16–35%，改用 Truck/Tracking/Arc/Static/Handheld/Crane 做空间调度`);
    if (shares.wideFull < P.minWideFull) warnings.push(`wide/full/远景类占 ${(shares.wideFull * 100).toFixed(0)}%（建议 ≥${(P.minWideFull * 100).toFixed(0)}%）：每场要给 2.5–5s 全景/全身交代空间与距离，人物关系/动作不要只有中近景`);
    if (shares.close > P.maxClose) warnings.push(`近景/特写占 ${(shares.close * 100).toFixed(0)}%（上限 ${(P.maxClose * 100).toFixed(0)}%）：连续近景会让成片“只有上半身在说话”，穿插 wide/full、双人/群像、手/道具插入`);
    if (distinctMoves < P.minDistinctMoves) warnings.push(`全片只有 ${distinctMoves} 类主运镜（建议 ≥${P.minDistinctMoves}）：至少混用 Truck/Tracking/Arc/Static/Handheld/Tilt/Crane/Rack Focus，不要全片只推拉`);
    if (shares.pushPull < 0.02) warnings.push('几乎完全不用推拉：确认是否适合；推近留给情绪收束/揭示，Pull Out 留给孤立/收尾，不必禁用');
    if (shares.under3 < (P.minUnder3 ?? 0)) warnings.push(`<3s 的短镜占 ${(shares.under3 * 100).toFixed(0)}%（建议 ≥${((P.minUnder3 ?? 0) * 100).toFixed(0)}%）：加入 1.6–2.3s 的手部/道具/接触/反应插入，或用后期裁短动作镜`);
    if (n >= 6 && pctOf(band) >= 0.60) warnings.push(`有 ${(pctOf(band) * 100).toFixed(0)}% 镜头落在 4.4–5.95s 回退带：节奏被默认 5 秒拖平；用 1.6–2.3 / 3–4 / 5–8 的波浪长短交替`);
  }
  if (n >= 8) {
    if (P.minInsert !== undefined && shares.insert < P.minInsert) warnings.push(`<2s 左右的插入镜/手部/道具/环境镜仅 ${sizes.insert} 个（${(shares.insert * 100).toFixed(0)}%）：每 4–6 镜至少一个非脸部信息插入`);
    if (P.minStatic !== undefined && shares.static < P.minStatic) warnings.push(`固定/微动镜头仅 ${(shares.static * 100).toFixed(0)}%（${P.label}建议 ≥${(P.minStatic * 100).toFixed(0)}%）：别让摄影机一直在动，留白/凝视要靠固定机位和内部运动`);
    if (P.minHandheld !== undefined && shares.handheld < P.minHandheld) warnings.push(`手持/移动镜头仅 ${(shares.handheld * 100).toFixed(0)}%（${P.label}建议 ≥${(P.minHandheld * 100).toFixed(0)}%）：危机/追逃段增加手持跟拍、低角度和身体动势`);
  }
  if (consecutiveSameSize.length) warnings.push(`连续同景别/近邻同景别：${consecutiveSameSize.slice(0, 6).join('、')}${consecutiveSameSize.length > 6 ? '…' : ''}（每条组内也按真实 sub-shot 检查）`);
  if (consecutiveSameMove.length >= 3) warnings.push(`连续同主运镜：${consecutiveSameMove.slice(0, 6).join('、')}${consecutiveSameMove.length > 6 ? '…' : ''}`);

  return {
    preset: key, presetLabel: P.label, units: n, totalDurationSec: round3(total),
    duration: { mean: round3(mean), median: round3(med), min: round3(Math.min(...(durs.length ? durs : [0]))), max: round3(Math.max(...(durs.length ? durs : [0]))), under2Pct: pctOf(under2), under3Pct: pctOf(under3), fallbackBandPct: pctOf(band), over8Pct: pctOf(over8), shortCount: short },
    sizes, moves, shares,
    distinctMoves, consecutiveSameSize, consecutiveSameMove,
    thresholds: P, warnings,
    presetHint: '可选预设：' + Object.entries(PACING_PRESETS).map(([k, v]) => `${k}=${v.label}`).join('；'),
  };
}
