import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * tela 后端：把界面参数翻译成 `tela render` 的命令行，并把它的里程碑输出
 * 转成我们自己的阶段/百分比事件。
 *
 * 和 ncnn 的差别：
 *  - tela 的 --steps 是"实际步数"，而界面的 -l 含最后一个归零点（5 → 4 步）；
 *  - tela 只写 mp4（h264/aac），没有 mkv/webm 之分；
 *  - tela 打印的是里程碑，不是逐步进度，所以 DiT 阶段用像素量估时来插值。
 */

export const TELA_CANDIDATES = [
  path.join(process.env.LOCALAPPDATA || '', 'tela', 'bin', 'tela.exe'),
  'C:\\Program Files\\tela\\tela.exe',
  path.join(os.homedir(), '.tela', 'bin', 'tela.exe'),
];

export function findTela(cfgPath) {
  if (cfgPath && fs.existsSync(cfgPath)) return cfgPath;
  for (const c of TELA_CANDIDATES) {
    if (c && fs.existsSync(c)) return c;
  }
  return '';
}

/** tela 的 --steps 是真实步数，界面的 -l 多算一个归零点。 */
export function telaSteps(steps) {
  const n = Number(steps) || 0;
  return Math.max(1, n - 1 || n);
}

/** 4 步 / 2 步适配器的识别：文件名里带 Nstep 且属于 pi-H3 就当成 DWD 适配器。 */
function classifyLora(loraPath) {
  const full = String(loraPath || '');
  const base = path.basename(full);
  const dir = path.basename(path.dirname(full));
  // 步数可能写在文件名（pi_h3_1_5_4step_dwd...），也可能写在目录名（pi_h3_4step_adapter/）
  const hit = /(\d+)\s*[-_]?step/i.exec(base) || /(\d+)\s*[-_]?step/i.exec(dir);
  const isPih3 = /pi[-_]?h3/i.test(base) || /pi[-_]?h3/i.test(dir);
  const isDwd = /dwd/i.test(base) || /dwd/i.test(dir);
  return { base, dir, isPih3, isDwd, steps: hit ? Number(hit[1]) : null };
}

/** 在 tela 的模型目录里找同步数的 DWD 适配器（能免掉视频 VAE 解码）。 */
function findDwdAdapter(modelsDir, steps) {
  if (!modelsDir) return '';
  const dir = path.join(modelsDir, 'loras');
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return '';
  }
  const want = new RegExp(`(^|[^0-9])${steps}\\s*[-_]?step`, 'i');
  const hit = names.find((n) => /dwd/i.test(n) && want.test(n) && /\.safetensors$/i.test(n));
  return hit ? path.join(dir, hit) : '';
}

/**
 * 生成 tela 的命令行。
 * @returns {{argv: string[], warnings: string[], meta: object}}
 */
export function buildTelaArgs(spec, ctx = {}) {
  const warnings = [];
  const argv = ['render'];
  const isRef = spec.mode === 'ref2va';
  // Ref2VA 有自己的 checkpoint；pi-H3 的 DWD 适配器只对 FL2VA 那张生效。
  const checkpoint =
    ctx.checkpoint ||
    (isRef ? 'minimax_h3_ref2va_pruned_int8_convrot.safetensors' : 'minimax_h3_fl2va_pruned_int8_convrot.safetensors');

  argv.push('--checkpoint', checkpoint);
  argv.push('--quant', 'dit=int8', '--quant', 'text=int8');

  // LoRA / DWD 适配器
  const loras = Array.isArray(spec.loras) ? spec.loras : [];
  let dwd = null;
  const plainLoras = [];
  for (const l of loras) {
    const info = classifyLora(l.path);
    if (isRef) {
      // 参考生视频先按常规 LoRA 处理，不套 DWD 4 步（那是 FL2VA 的）。
      plainLoras.push(l);
      continue;
    }
    if (info.isPih3 && (info.isDwd || info.steps)) {
      // 优先换成本地那份同阶 DWD 适配器：省掉整段视频 VAE 解码。
      const local = info.isDwd ? '' : findDwdAdapter(ctx.modelsDir, info.steps || 4);
      dwd = { ...info, path: local || l.path, scale: l.scale, viaLora: !info.isDwd && !local };
    } else {
      plainLoras.push(l);
    }
  }

  if (isRef && loras.some((l) => classifyLora(l.path).isPih3)) {
    warnings.push('Ref2VA 用不了 pi-H3 的 4 步加速，已按常规采样走（25 步）。');
  }

  // 像素太多时只靠流式换页会把 50 个 block 反复搬进搬出（1080p 实测 13 分钟走不完），
  // 改用 tela 的分窗解码：显存峰值能压到 11 GiB 以内，代价是多解一遍 VAE。
  const megapixels = (Number(spec.width) * Number(spec.height)) / 1e6;
  let windowed = megapixels >= 1.5 && !isRef;
  if (windowed && dwd && !dwd.viaLora) {
    const standalone = loras.find((l) => {
      const info = classifyLora(l.path);
      return info.isPih3 && !info.isDwd;
    });
    if (standalone) {
      // 分窗不支持 --dwd-adapter，只能换成独立的 pi-H3 适配器走 --lora。
      dwd = { ...dwd, path: standalone.path, viaLora: true };
    } else {
      windowed = false;
      warnings.push('这个分辨率需要分窗才能跑得动，但分窗不支持 DWD 适配器；请改用 pi_h3_*step_adapter（非 DWD）或降低分辨率。');
    }
  }

  if (dwd) {
    if (dwd.viaLora) argv.push('--lora', `${dwd.path}:${Number(dwd.scale) || 1}:fold`);
    else argv.push('--dwd-adapter', dwd.path);
    argv.push('--sampler', 'piflow');
    argv.push('--shift', '12/3');
    argv.push('--spark', 'on');
    argv.push('--cfg', '1.0');
    argv.push('--steps', String(dwd.steps || 4));
    if (!dwd.viaLora && !plainLoras.length) argv.push('--lora', 'none');
    for (const l of plainLoras) argv.push('--lora', `${l.path}:${Number(l.scale) || 1}:fold`);
  } else {
    // Ref2VA 默认 25 步；AnyFlow2 Ref2VA 4-step 蒸馏 LoRA 是例外
    // （预设：sampler=euler / cfg=1.0 / shift=12/3 / steps=4 / spark=on）。
    const refTurbo = isRef && plainLoras.some((l) => /anyflow2/i.test(path.basename(l.path || '')) && /ref2va/i.test(path.basename(l.path || '')));
    if (refTurbo) {
      argv.push('--steps', '4');
      argv.push('--sampler', 'euler');
      argv.push('--cfg', '1.0');
      argv.push('--shift', '12/3');
      argv.push('--spark', 'on');
    } else {
      const n = telaSteps(spec.steps);
      argv.push('--steps', String(isRef ? Math.max(25, n) : n));
    }
    if (plainLoras.length) {
      for (const l of plainLoras) argv.push('--lora', `${l.path}:${Number(l.scale) || 1}:fold`);
    } else {
      argv.push('--lora', 'none');
    }
  }

  argv.push('--width', String(spec.width));
  argv.push('--height', String(spec.height));
  argv.push('--frames', String(spec.frames));
  if (windowed) {
    argv.push('--window-frames', '73', '--window-overlap', '12');
    if (!argv.includes('vae-video-dec=int8')) argv.push('--quant', 'vae-video-dec=int8');
  }
  argv.push('--seed', String(spec.seed ?? 0));
  // tela forced audio only accepts one soundtrack. Multi-speaker ref2va (2–3 voice refs)
  // must use generate mode; single-ref shots keep forced lip-synced audio.
  argv.push('--audio', spec.mode === 'ref2va' && spec.refAudios?.length === 1 ? 'forced' : 'generate');
  argv.push('--vram-budget', spec.vramBudget ? `${Math.round(Number(spec.vramBudget))}mb` : 'auto');
  argv.push('--preview', 'off');

  if (spec.prompt) argv.push('--prompt', String(spec.prompt));
  else warnings.push('tela 需要提示词，当前为空。');

  // 参考素材
  if (spec.mode === 'fl2va') {
    const kf = Array.isArray(spec.keyframes) ? spec.keyframes.filter(Boolean) : [];
    if (kf.length) argv.push('--first-frame', kf[0]);
    const last = spec.lastImage || (kf.length > 1 ? kf[kf.length - 1] : '');
    if (last) argv.push('--last-frame', last);
    if (kf.length > 2) warnings.push(`tela 后端目前只支持首帧/尾帧，中间 ${kf.length - 2} 个关键帧被忽略。`);
  } else if (spec.mode === 'ref2va') {
    for (const p of spec.refImages || []) argv.push('--ref', `${p}:0.92mp`);
    for (const p of spec.refVideos || []) argv.push('--ref', p);
    for (const p of spec.refAudios || []) argv.push('--ref', p);
    // 实测 tela 0.5.22 的 Ref2VA checkpoint 支持 --first-frame 与 --ref 图片/音频同用：
    // 用上一镜尾帧锁定本镜首帧（Ref2VA + forced 原曲 + 首帧锚定）。
    const kfRef = Array.isArray(spec.keyframes) ? spec.keyframes.filter(Boolean) : [];
    if (kfRef.length) argv.push('--first-frame', kfRef[0]);
  }

  if (spec.bake && spec.bake !== 'none') warnings.push('tela 后端不支持烘焙调制缓存，已忽略。');
  if (spec.rough) warnings.push('tela 后端没有 rough-mode，已忽略。');
  if (spec.kvCache && spec.kvCache !== 6144) warnings.push('tela 后端没有 KV 缓存参数，已忽略。');
  if (spec.format === 'mkv' || spec.format === 'webm') {
    warnings.push('tela 只输出 MP4（h264/aac），已改为 .mp4。');
  }

  return { argv, warnings, meta: { steps: dwd ? dwd.steps || 4 : telaSteps(spec.steps), dwd: !!dwd } };
}

/* ------------------------------------------------------------------ 进度估算 */

// 实测点：(百万像素, 每步秒数) —— 832×480≈0.40MP/10.3s，1280×736≈0.94MP/30.2s
const DIT_POINTS = [
  [0.09, 0.84],
  [0.4, 10.3],
  [0.95, 30.2],
];

export function estimateStepSeconds(megapixels) {
  const mp = Math.max(0.05, Number(megapixels) || 0.4);
  if (mp <= DIT_POINTS[0][0]) return DIT_POINTS[0][1];
  for (let i = 1; i < DIT_POINTS.length; i += 1) {
    const [x0, y0] = DIT_POINTS[i - 1];
    const [x1, y1] = DIT_POINTS[i];
    if (mp <= x1) return y0 + ((mp - x0) / (x1 - x0)) * (y1 - y0);
  }
  const [xl, yl] = DIT_POINTS[DIT_POINTS.length - 1];
  return yl * Math.pow(mp / xl, 1.35);
}

/**
 * 里程碑解析器。用法：
 *   const t = createTelaTracker({ width, height, steps });
 *   t.onLine(line) -> events[]; t.tick() -> events[]（用于 DiT 阶段插值）
 */
export function createTelaTracker({ width, height, steps, adaFactor }) {
  const mp = ((Number(width) || 832) * (Number(height) || 480)) / 1e6;
  const stepSec = estimateStepSeconds(mp) * (adaFactor || 1);
  const totalDit = Math.max(4, stepSec * Math.max(1, Number(steps) || 4));
  const state = {
    stage: 'init',
    pct: 2,
    ditStart: 0,
    done: false,
  };

  const ev = (t, extra) => [{ t, ...extra }];

  return {
    get stage() {
      return state.stage;
    },
    get pct() {
      return state.pct;
    },
    totalSeconds() {
      return totalDit + 15;
    },
    onLine(rawLine) {
      const line = String(rawLine || '').replace(/\r/g, '').trim();
      if (!line) return [];
      if (/ready in /i.test(line)) {
        state.stage = 'init';
        state.pct = 8;
        return [...ev('stage', { id: 'init' }), ...ev('detail', { text: line.slice(0, 160) }), ...ev('pct', { value: 8 })];
      }
      if (/^text_encoder|^cache prompt|^text_weights/i.test(line)) {
        state.stage = 'text';
        state.pct = Math.max(state.pct, 12);
        return [...ev('stage', { id: 'text' }), ...ev('detail', { text: line.slice(0, 160) }), ...ev('pct', { value: state.pct })];
      }
      if (/^dit_stream|^dit_load|^dwd_head|^adapter_overlay/i.test(line)) {
        if (state.stage !== 'dit') {
          state.stage = 'dit';
          state.ditStart = Date.now();
          state.pct = Math.max(state.pct, 20);
          return [...ev('stage', { id: 'dit' }), ...ev('detail', { text: line.slice(0, 160) }), ...ev('pct', { value: 20 })];
        }
        return ev('detail', { text: line.slice(0, 160) });
      }
      const stages = /^stages .*sample_ms=([\d.]+)/i.exec(line);
      if (stages) {
        state.stage = 'video';
        state.pct = 92;
        return [
          ...ev('stage', { id: 'video' }),
          ...ev('detail', { text: `采样完成，解码中（采样 ${(Number(stages[1]) / 1000).toFixed(1)} s）` }),
          ...ev('pct', { value: 92 }),
        ];
      }
      if (/^render · |^\[tela:perf\]|^clip i=/.test(line)) {
        state.stage = state.done ? state.stage : 'mux';
        state.pct = 99;
        return [...ev('detail', { text: line.slice(0, 200) }), ...ev('pct', { value: 99 })];
      }
      return [];
    },
    tick() {
      if (state.done) return [];
      if (state.stage === 'dit' && state.ditStart) {
        const elapsed = (Date.now() - state.ditStart) / 1000;
        const frac = Math.min(0.98, elapsed / totalDit);
        const pct = 20 + frac * 70;
        if (pct - state.pct >= 0.4) {
          state.pct = pct;
          return ev('pct', { value: pct });
        }
      }
      return [];
    },
    finish(ok) {
      state.done = true;
      state.pct = ok ? 100 : state.pct;
      return ev('pct', { value: state.pct });
    },
  };
}
