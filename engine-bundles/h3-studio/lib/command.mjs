import path from 'node:path';

export const MODES = {
  t2va: {
    id: 't2va',
    index: '01',
    name: '文生视频',
    sub: '文本 → 视频 + 音频',
    requiresKeyframes: false,
  },
  fl2va: {
    id: 'fl2va',
    index: '02',
    name: '首尾帧',
    sub: '关键帧 → 视频 + 音频',
    requiresKeyframes: true,
  },
  ref2va: {
    id: 'ref2va',
    index: '03',
    name: '参考生视频',
    sub: '图片 / 视频 / 音频 → 视频',
    requiresKeyframes: false,
  },
};

export const LIMITS = {
  minSide: 32,
  maxSide: 4096,
  minFrames: 22,
  maxFrames: 2048,
  maxSteps: 200,
  maxSeed: 4294967295,
  maxImages: 9,
  maxVideos: 3,
  maxAudios: 3,
};

/** VAE rounds any requested length up to 17 * n + 5. */
export function roundFrames(n) {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v) || v <= 0) return null;
  const k = Math.max(1, Math.ceil((v - 5) / 17));
  return 17 * k + 5;
}

export function segmentCount(keyframes) {
  return Math.max(1, (keyframes?.length || 0) - 1);
}

const isStr = (v) => typeof v === 'string' && v.length > 0;
const num = (v, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const strList = (v) => (Array.isArray(v) ? v.filter(isStr).map(String) : []);

export function sanitizeSpec(raw, cfg) {
  const mode = MODES[raw?.mode] ? raw.mode : 't2va';
  const spec = {
    mode,
    prompt: typeof raw?.prompt === 'string' ? raw.prompt : '',
    promptMode: raw?.promptMode === 'segment' ? 'segment' : 'shared',
    prompts: strList(raw?.prompts),
    width: Math.round(num(raw?.width, 832)),
    height: Math.round(num(raw?.height, 480)),
    frames: Math.round(num(raw?.frames, 124)),
    segmentFrames: Array.isArray(raw?.segmentFrames) ? raw.segmentFrames.map((n) => Math.round(num(n, 124))) : [],
    steps: Math.round(num(raw?.steps, 50)),
    seed: Math.round(num(raw?.seed, 42)),
    format: raw?.format === 'webm' ? 'webm' : 'mkv',
    outputPath: typeof raw?.outputPath === 'string' ? raw.outputPath.trim() : '',
    keyframes: strList(raw?.keyframes),
    lastImage: typeof raw?.lastImage === 'string' ? raw.lastImage.trim() : '',
    refImages: strList(raw?.refImages),
    refVideos: strList(raw?.refVideos),
    refAudios: strList(raw?.refAudios),
    refShortEdge: Math.round(num(raw?.refShortEdge, 2048)),
    refVideoShortEdge: Math.round(num(raw?.refVideoShortEdge, 768)),
    loras: Array.isArray(raw?.loras)
      ? raw.loras
          .filter((l) => l && isStr(l.path))
          .map((l) => ({ path: String(l.path), scale: Number.isFinite(Number(l.scale)) ? Number(l.scale) : 1 }))
      : [],
    rough: Math.min(3, Math.max(0, Math.round(num(raw?.rough, 0)))),
    kvCache: Math.round(num(raw?.kvCache, 6144)),
    ramBudget: Math.round(num(raw?.ramBudget, 0)),
    vramBudget: Math.round(num(raw?.vramBudget, 0)),
    bake: ['none', 'video', 'audio', 'both'].includes(raw?.bake) ? raw.bake : 'none',
    estimate: !!raw?.estimate,
    gpu: raw?.gpu === null || raw?.gpu === undefined || raw?.gpu === '' ? null : Math.round(num(raw.gpu, 0)),
    modelDir: typeof raw?.modelDir === 'string' ? raw.modelDir.trim() : (cfg?.modelDir || ''),
    tmpDir: typeof raw?.tmpDir === 'string' ? raw.tmpDir.trim() : (cfg?.tmpDir || ''),
  };

  if (mode === 'fl2va') {
    const segs = segmentCount(spec.keyframes);
    if (spec.segmentFrames.length !== segs) {
      const first = spec.segmentFrames[0] || spec.frames || 124;
      spec.segmentFrames = Array.from({ length: segs }, (_, i) => spec.segmentFrames[i] ?? first);
    }
    spec.frames = spec.segmentFrames[0];
    if (spec.promptMode === 'segment' && spec.prompts.length !== segs) {
      spec.prompts = Array.from({ length: segs }, (_, i) => spec.prompts[i] || spec.prompt || '');
    }
  } else {
    spec.segmentFrames = [spec.frames];
    spec.prompts = [];
    spec.promptMode = 'shared';
  }
  return spec;
}

/** Output frame count of a joined FL2VA run: shared boundaries are counted once. */
export function joinedFrames(spec) {
  if (spec.mode !== 'fl2va') return roundFrames(spec.frames);
  const segs = spec.segmentFrames.map(roundFrames);
  if (segs.some((v) => !v)) return null;
  return segs.reduce((a, b) => a + b, 0) - (segs.length - 1);
}

export function validateSpec(spec, env, opts = {}) {
  const errors = [];
  const warnings = [];
  const push = (field, message) => errors.push({ field, message });
  const engine = opts.engine || 'ncnn';

  const baking = spec.bake !== 'none';

  if (!baking) {
    if (!spec.prompt.trim() && !(spec.mode === 'fl2va' && spec.promptMode === 'segment' && spec.prompts.some((p) => p.trim()))) {
      push('prompt', '提示词不能为空');
    }
    if (spec.mode === 'fl2va' && spec.promptMode === 'segment') {
      const segs = segmentCount(spec.keyframes);
      if (spec.prompts.length !== segs) push('prompts', `逐段提示词需要 ${segs} 条，当前 ${spec.prompts.length} 条`);
      else if (spec.prompts.some((p) => !p.trim())) push('prompts', '每一段都需要提示词');
    }
    if (spec.mode === 'fl2va' && spec.keyframes.length === 0) push('keyframes', '首尾帧模式至少需要 1 个关键帧');
    if (spec.mode === 'ref2va') {
      if (spec.refImages.length === 0 && spec.refVideos.length === 0 && spec.refAudios.length === 0) {
        push('refs', '参考生视频至少需要 1 个图片、视频或音频参考');
      }
      if (spec.refImages.length > LIMITS.maxImages) push('refImages', `图片参考最多 ${LIMITS.maxImages} 个`);
      if (spec.refVideos.length > LIMITS.maxVideos) push('refVideos', `视频参考最多 ${LIMITS.maxVideos} 个`);
      if (spec.refAudios.length > LIMITS.maxAudios) push('refAudios', `音频参考最多 ${LIMITS.maxAudios} 个`);
    }
    if (spec.mode === 'fl2va' && spec.refAudios.length > 1) push('refAudios', '首尾帧模式只接受 1 个音频参考');
  }

  for (const [axis, value] of [['宽', spec.width], ['高', spec.height]]) {
    if (value < LIMITS.minSide || value > LIMITS.maxSide) push('size', `${axis}度需在 ${LIMITS.minSide}–${LIMITS.maxSide} 之间`);
    else if (value % 32 !== 0) push('size', `${axis}度必须是 32 的倍数（当前 ${value}）`);
  }

  if (!baking) {
    const framesToCheck = spec.mode === 'fl2va' ? spec.segmentFrames : [spec.frames];
    for (const f of framesToCheck) {
      const rf = roundFrames(f);
      if (!rf) push('frames', '帧数无效');
      else if (rf > LIMITS.maxFrames) push('frames', `单段最多 ${LIMITS.maxFrames} 帧（当前取整后 ${rf} 帧）`);
    }
    if (!spec.outputPath) push('outputPath', '输出路径不能为空');
    else {
      const ext = path.extname(spec.outputPath).toLowerCase();
      const allowed = engine === 'tela' ? ['.mp4', '.webm', '.mkv'] : ['.webm', '.mkv'];
      if (!allowed.includes(ext)) {
        push('outputPath', `输出文件扩展名必须是 ${allowed.join(' / ')}`);
      }
    }
  }

  if (!Number.isFinite(spec.steps) || spec.steps < 1 || spec.steps > LIMITS.maxSteps) {
    push('steps', `采样步数需在 1–${LIMITS.maxSteps} 之间`);
  }
  if (!Number.isFinite(spec.seed) || spec.seed < 0 || spec.seed > LIMITS.maxSeed) {
    push('seed', `随机种子需在 0–${LIMITS.maxSeed} 之间`);
  }

  // The engine converts argv and file paths through the ANSI code page, so any
  // non-ASCII path either fails to open or takes the process down.
  const ASCII = /^[\x20-\x7e]*$/;
  if (spec.modelDir && !ASCII.test(spec.modelDir)) {
    push('modelDir', '模型目录含中文或其它非 ASCII 字符，引擎读不到，请放到纯英文路径。');
  }
  if (spec.tmpDir && !ASCII.test(spec.tmpDir)) {
    push('tmpDir', '权重换页目录含非 ASCII 字符，请改用纯英文路径。');
  }
  if (spec.outputPath && !ASCII.test(spec.outputPath)) {
    push('outputPath', '输出路径含中文或其它非 ASCII 字符，引擎会直接崩溃，请改用纯英文路径。');
  }

  // Environment
  if (!env?.exe?.exists) {
    push('env', '找不到 h3-ncnn-vulkan.exe，请在设置里指定引擎路径');
  }
  if (!baking && env?.models && !env.models.ok) {
    const missing = env.models.missingFor?.[spec.mode] || env.models.missing || [];
    warnings.push(
      `模型目录不完整：缺少 ${missing.length} 项${
        missing.length ? `（如 ${missing[0].replace(/^[^/]+[/\\]/, '').replace(/.*[\\/]/, '')}）` : ''
      }。补齐后即可生成。`,
    );
  }

  if (spec.rough > 0) {
    warnings.push('Rough 模式会复用 K/V，画面与声音可能偏离精确结果。');
  }
  if (!baking && joinedFrames(spec) && joinedFrames(spec) > 345) {
    warnings.push('总帧数超过 345 帧时请用中间关键帧分段生成。');
  }
  return { errors, warnings };
}

export function buildArgv(spec) {
  const a = [];
  const push = (...v) => a.push(...v);
  const baking = spec.bake !== 'none';

  push('-t', spec.mode);

  if (!baking) {
    if (spec.mode === 'fl2va') {
      for (const f of spec.keyframes) push('-i', f);
      if (spec.lastImage) push('--last-image', spec.lastImage);
      if (spec.refAudios[0]) push('--reference-audio', spec.refAudios[0]);
    }
    if (spec.mode === 'ref2va') {
      for (const f of spec.refImages) push('-i', f);
      for (const f of spec.refVideos) push('--reference-video', f);
      for (const f of spec.refAudios) push('--reference-audio', f);
      if (spec.refShortEdge !== 2048) push('--reference-short-edge', String(spec.refShortEdge));
      if (spec.refVideoShortEdge !== 768) push('--reference-video-short-edge', String(spec.refVideoShortEdge));
    }

    if (spec.mode === 'fl2va' && spec.promptMode === 'segment') {
      for (const p of spec.prompts) push('-p', p);
    } else {
      push('-p', spec.prompt);
    }

    if (spec.mode === 'fl2va') {
      for (const f of spec.segmentFrames) push('-f', String(f));
    } else {
      push('-f', String(spec.frames));
    }
    push('-s', `${spec.width},${spec.height}`);
  }

  push('-l', String(spec.steps));
  if (spec.modelDir) push('-m', spec.modelDir);
  if (spec.gpu !== null) push('-g', String(spec.gpu));

  for (const l of spec.loras) push('--lora', l.path);
  // --lora-scale maps positionally onto --lora; emit up to the last non-default value.
  let lastScaled = -1;
  spec.loras.forEach((l, i) => {
    if (Number(l.scale) !== 1) lastScaled = i;
  });
  for (let i = 0; i <= lastScaled; i += 1) push('--lora-scale', String(spec.loras[i].scale));

  if (baking) {
    push('--bake-modulations', spec.bake);
    return a;
  }

  if (spec.rough) push('--rough-mode', String(spec.rough));
  if (spec.kvCache !== 6144) push('--kv-cache-mib', String(spec.kvCache));
  if (spec.ramBudget) push('--ram-budget', String(spec.ramBudget));
  if (spec.vramBudget) push('--vram-budget', String(spec.vramBudget));
  if (spec.estimate) push('--estimate-memory');
  push('-r', String(spec.seed));
  push('-o', spec.outputPath);
  return a;
}

const SAFE = /^[A-Za-z0-9_\-.:,\/\\+@=%]+$/;

export function quoteWin(arg) {
  const s = String(arg);
  if (s.length && SAFE.test(s)) return s;
  return `"${s.replace(/"/g, '\\"')}"`;
}

/** Human readable multi-line command; prompts are shown with their real text. */
export function prettyCommand(exePath, argv) {
  const tokens = [quoteWin(exePath || 'h3-ncnn-vulkan.exe')];
  for (let i = 0; i < argv.length; i += 1) {
    const cur = argv[i];
    const next = argv[i + 1];
    const isFlag = cur.startsWith('-');
    const nextIsValue = next !== undefined && !next.startsWith('-');
    if (isFlag && nextIsValue) {
      tokens.push(`${cur} ${quoteWin(next)}`);
      i += 1;
    } else {
      tokens.push(quoteWin(cur));
    }
  }
  return tokens.join(' `\n  ');
}
