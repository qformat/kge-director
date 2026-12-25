/* H3 Studio front-end controller — vanilla ES module, no build step.
   One screen, one run at a time, every style derived from state. */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const MODE_LABEL = { t2va: '文生视频', fl2va: '首尾帧', ref2va: '参考生视频' };
const MODE_INDEX = { t2va: '01', fl2va: '02', ref2va: '03' };
const ROUGH_HELP = {
  0: '每个前向都重算，最慢但最准。',
  1: '缓存文本 K/V，隔一个前向刷新一次。',
  2: '缓存文本与参考 K/V，隔一个前向刷新一次。',
  3: '只在第一个前向计算，最快，运动可能变僵。',
};
const STAGES = [
  { id: 'init', label: '初始化引擎', short: '初始化' },
  { id: 'text', label: '文本编码', short: '文本' },
  { id: 'cond', label: '参考条件编码', short: '条件' },
  { id: 'bank', label: '调制缓存', short: '调制' },
  { id: 'dit', label: 'DiT 采样', short: '采样' },
  { id: 'video', label: '视频 VAE 解码', short: '视频' },
  { id: 'audio', label: '音频 VAE', short: '音频' },
  { id: 'mux', label: '封装输出', short: '封装' },
];
const RES_PRESETS = [
  { w: 384, h: 256, name: '384 × 256 · 试跑' },
  { w: 640, h: 352, name: '640 × 352' },
  { w: 832, h: 480, name: '832 × 480 · 默认' },
  { w: 768, h: 768, name: '768 × 768 · 方形' },
  { w: 1024, h: 1024, name: '1024 × 1024' },
  { w: 1280, h: 736, name: '1280 × 736' },
  { w: 1920, h: 1088, name: '1920 × 1088' },
  // 竖屏（9:16）——边长都是 32 的倍数，比例精确
  { w: 288, h: 512, name: '288 × 512 · 竖屏试跑' },
  { w: 576, h: 1024, name: '576 × 1024 · 竖屏' },
  { w: 864, h: 1536, name: '864 × 1536 · 竖屏高清' },
  { w: 1152, h: 2048, name: '1152 × 2048 · 竖屏 2K' },
];
const FRAME_CHIPS = [22, 56, 124, 243, 345];
const MEM_ROWS = [
  { w: 640, h: 352, frames: 56, ram: 1408, vram: 1408 },
  { w: 640, h: 352, frames: 124, ram: 1408, vram: 2304 },
  { w: 640, h: 352, frames: 243, ram: 1408, vram: 3712 },
  { w: 832, h: 480, frames: 56, ram: 1408, vram: 2048 },
  { w: 832, h: 480, frames: 124, ram: 1408, vram: 3584 },
  { w: 832, h: 480, frames: 243, ram: 1408, vram: 5760 },
  { w: 1024, h: 1024, frames: 124, ram: 1664, vram: 7424 },
  { w: 1280, h: 736, frames: 56, ram: 1664, vram: 3584 },
  { w: 1280, h: 736, frames: 124, ram: 1664, vram: 6784 },
  { w: 1280, h: 736, frames: 243, ram: 1664, vram: 12416 },
  { w: 1920, h: 1088, frames: 56, ram: 3072, vram: 6784 },
  { w: 1920, h: 1088, frames: 124, ram: 3200, vram: 13952 },
  { w: 1920, h: 1088, frames: 243, ram: 3200, vram: 26496 },
];

const state = {
  env: null,
  runs: [],
  probe: null,
  mode: 't2va',
  form: {
    prompt: '',
    promptMode: 'shared',
    prompts: [],
    width: 832,
    height: 480,
    frames: 124,
    segmentFrames: [],
    steps: 50,
    seed: 42,
    outputPath: '',
    format: 'mkv',
    keyframes: [],
    lastImage: '',
    refImages: [],
    refVideos: [],
    refAudios: [],
    flAudio: '',
    refShortEdge: 2048,
    refVideoShortEdge: 768,
    loras: [],
    speedMode: 'std',
    rough: 0,
    kvCache: 6144,
    ramBudget: 0,
    vramBudget: 0,
    bake: 'none',
    gpu: null,
    modelDir: '',
    tmpDir: '',
    engine: 'ncnn',
  },
  preview: null,
  run: null,
  running: false,
  clock: null,
  stageStart: 0,
  stage: 'init',
  progressPct: 0,
  picker: null,
  dl: { catalog: null, dir: '', set: 't2va', source: 'auto', snap: null, filesKey: '', rows: new Map(), poll: null, applied: false },
  engineJob: null,
  telaDl: null,
  telaCatalog: null,
  loraItems: [],
};

/* ------------------------------------------------------------------ utils */

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const baseName = (p) => String(p || '').split(/[\\/]/).pop() || '';
const extOf = (p) => {
  const m = String(p || '').match(/\.([a-z0-9]+)$/i);
  return m ? m[1].toLowerCase() : '';
};
const mediaUrl = (p) => `/api/media?path=${encodeURIComponent(p)}`;
const thumbUrl = (p) => `/api/thumb?path=${encodeURIComponent(p)}`;

const fmtClock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h) return `${h}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

const fmtSec = (sec) => {
  if (!isFinite(sec) || sec <= 0) return '';
  if (sec < 60) return `${sec.toFixed(sec < 10 ? 2 : 1)} 秒`;
  return `${Math.floor(sec / 60)} 分 ${String(Math.round(sec % 60)).padStart(2, '0')} 秒`;
};

const fmtBytes = (n) => {
  if (!n) return '—';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1000 && i < u.length - 1) {
    v /= 1000;
    i += 1;
  }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${u[i]}`;
};

const fmtDate = (ms) => {
  if (!ms) return '';
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

function roundFrames(n) {
  const v = Math.floor(Number(n));
  if (!isFinite(v) || v <= 0) return null;
  const k = Math.max(1, Math.ceil((v - 5) / 17));
  return 17 * k + 5;
}

function debounce(fn, ms) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

async function api(path, opts = {}) {
  const init = { method: opts.method || 'GET', headers: {} };
  if (opts.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(opts.body);
  }
  const res = await fetch(path, init);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    const err = new Error(data?.error || `请求失败 (${res.status})`);
    err.data = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

function toast(message, bad = false) {
  const box = $('#toasts');
  const div = document.createElement('div');
  div.className = `toast${bad ? ' bad' : ''}`;
  div.textContent = message;
  box.appendChild(div);
  setTimeout(() => {
    div.style.transition = 'opacity .2s ease, transform .2s ease';
    div.style.opacity = '0';
    div.style.transform = 'translateY(4px)';
    setTimeout(() => div.remove(), 220);
  }, bad ? 5200 : 3200);
}

async function copyText(text, note = '已复制') {
  try {
    await navigator.clipboard.writeText(text);
    toast(note);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast(note);
  }
}

/* --------------------------------------------------------------- spec glue */

function syncSegments() {
  const f = state.form;
  const n = Math.max(1, f.keyframes.length - 1);
  const base = f.segmentFrames[f.segmentFrames.length - 1] || f.frames || 124;
  f.segmentFrames = Array.from({ length: n }, (_, i) => f.segmentFrames[i] || base);
  f.prompts = Array.from({ length: n }, (_, i) => f.prompts[i] || '');
}

function buildSpec() {
  const f = state.form;
  return {
    mode: state.mode,
    prompt: state.mode === 'fl2va' && f.promptMode === 'segment' ? '' : f.prompt,
    promptMode: f.promptMode,
    prompts: f.prompts,
    width: Number(f.width) || 832,
    height: Number(f.height) || 480,
    frames: Number(f.frames) || 124,
    segmentFrames: state.mode === 'fl2va' ? f.segmentFrames.map((n) => Number(n) || 124) : [],
    steps: Number(f.steps) || 50,
    seed: Number(f.seed) || 0,
    format: f.engine === 'tela' ? 'mp4' : f.format,
    outputPath: f.outputPath.trim(),
    keyframes: f.keyframes,
    lastImage: f.lastImage.trim(),
    refImages: f.refImages,
    refVideos: f.refVideos,
    refAudios: state.mode === 'fl2va' ? (f.flAudio ? [f.flAudio] : []) : f.refAudios,
    refShortEdge: Number(f.refShortEdge) || 2048,
    refVideoShortEdge: Number(f.refVideoShortEdge) || 768,
    loras: f.loras.map((l) => ({ path: l.path, scale: Number(l.scale) || 1 })),
    rough: Number(f.rough) || 0,
    kvCache: Number(f.kvCache) || 0,
    ramBudget: Number(f.ramBudget) || 0,
    vramBudget: Number(f.vramBudget) || 0,
    bake: f.bake,
    gpu: f.gpu === '' || f.gpu === null ? null : Number(f.gpu),
    modelDir: f.modelDir.trim(),
    tmpDir: f.tmpDir.trim(),
  };
}

/* ------------------------------------------------------------- draft saving */

const DRAFT_KEY = 'h3studio.draft.v2';

function saveDraft() {
  const f = state.form;
  try {
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        mode: state.mode,
        prompt: f.prompt,
        promptMode: f.promptMode,
        prompts: f.prompts,
        width: f.width,
        height: f.height,
        frames: f.frames,
        segmentFrames: f.segmentFrames,
        steps: f.steps,
        seed: f.seed,
        format: f.format,
        rough: f.rough,
        kvCache: f.kvCache,
        ramBudget: f.ramBudget,
        vramBudget: f.vramBudget,
        refShortEdge: f.refShortEdge,
        refVideoShortEdge: f.refVideoShortEdge,
        loras: f.loras.map((l) => ({ path: l.path, scale: l.scale })),
        speedMode: f.speedMode,
      }),
    );
  } catch {}
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d && typeof d === 'object' ? d : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------- boot */

async function boot() {
  buildStaticUI();
  bindEvents();
  try {
    const bootState = await api('/api/state');
    state.env = bootState.env;
    state.runs = bootState.runs || [];
    state.mode = ['t2va', 'fl2va', 'ref2va'].includes(bootState.env.config.lastMode)
      ? bootState.env.config.lastMode
      : 't2va';

    const draft = loadDraft();
    if (draft) {
      Object.assign(state.form, {
        prompt: draft.prompt ?? '',
        promptMode: draft.promptMode === 'segment' ? 'segment' : 'shared',
        prompts: Array.isArray(draft.prompts) ? draft.prompts : [],
        width: Number(draft.width) || 832,
        height: Number(draft.height) || 480,
        frames: Number(draft.frames) || 124,
        segmentFrames: Array.isArray(draft.segmentFrames) ? draft.segmentFrames : [],
        steps: Number(draft.steps) || 50,
        seed: Number.isFinite(draft.seed) ? draft.seed : 42,
        format: draft.format === 'mkv' ? 'mkv' : 'webm',
        rough: Number(draft.rough) || 0,
        kvCache: Number(draft.kvCache) || 6144,
        ramBudget: Number(draft.ramBudget) || 0,
        vramBudget: Number(draft.vramBudget) || 0,
        refShortEdge: Number(draft.refShortEdge) || 2048,
        refVideoShortEdge: Number(draft.refVideoShortEdge) || 768,
        loras: Array.isArray(draft.loras)
          ? draft.loras.filter((l) => l && typeof l.path === 'string').map((l) => ({ path: l.path, scale: Number(l.scale) || 1 }))
          : [],
        speedMode: ['fast', 'std', 'custom'].includes(draft.speedMode) ? draft.speedMode : 'std',
      });
    }
    state.form.modelDir = bootState.env.config.modelDir || bootState.env.models.dir || '';
    state.form.tmpDir = bootState.env.config.tmpDir || '';
    state.form.gpu = bootState.env.config.gpu ?? null;
    state.form.engine = bootState.env.engine === 'tela' ? 'tela' : 'ncnn';

    applyEnv();
    renderAll();
    connectStream();
    probeDevices();
    refreshHistory();
    loadLorasAuto(draft);
    api('/api/models')
      .then((res) => {
        state.dl.catalog = res;
        state.dl.snap = res.dl;
        state.dl.dir = res.dl?.targetDir || res.dir || '';
        updateDlBanner();
      })
      .catch(() => {});
  } catch (err) {
    toast(`无法连接后端：${err.message}`, true);
    setStatus('离线', 'failed');
  }
}

function buildStaticUI() {
  const resSel = $('#resPreset');
  resSel.innerHTML =
    RES_PRESETS.map((r) => `<option value="${r.w}x${r.h}">${r.name}</option>`).join('') +
    `<option value="custom">自定义</option>`;
  resSel.value = '832x480';

  $('#framesChips').innerHTML = FRAME_CHIPS.map(
    (n) => `<button type="button" class="chip-btn" data-frames="${n}">${n}</button>`,
  ).join('');

  const tokens = [];
  for (let i = 1; i <= 9; i += 1) tokens.push(`<button class="token" data-token="Picture ${i}" type="button">&lt;Picture ${i}&gt;</button>`);
  for (let i = 1; i <= 3; i += 1) tokens.push(`<button class="token" data-token="Video ${i}" type="button">&lt;Video ${i}&gt;</button>`);
  for (let i = 1; i <= 3; i += 1) tokens.push(`<button class="token" data-token="Audio ${i}" type="button">&lt;Audio ${i}&gt;</button>`);
  $('#tokenRow').innerHTML = tokens.join('');

  $('#stageList').innerHTML = STAGES.map(
    (s, i) => `<li class="stage" data-stage="${s.id}" data-st="idle">
      <span class="stage-idx">${String(i + 1).padStart(2, '0')}</span>
      <span>${s.label}</span>
      <span class="stage-mark"></span>
    </li>`,
  ).join('');

  const bar = document.createElement('div');
  bar.className = 'result-bar';
  bar.id = 'resultBar';
  bar.hidden = true;
  $('#screen').after(bar);

  $('#memTable').innerHTML =
    `<thead><tr><th>分辨率</th><th>帧数</th><th>时长</th><th>RAM MiB</th><th>VRAM MiB</th></tr></thead><tbody>` +
    MEM_ROWS.map(
      (r) =>
        `<tr data-w="${r.w}" data-h="${r.h}" data-f="${r.frames}"><td>${r.w}×${r.h}</td><td>${r.frames}</td><td>${(r.frames / 24).toFixed(2)}s</td><td>${r.ram}</td><td>${r.vram}</td></tr>`,
    ).join('') +
    `</tbody>`;
}

function applyEnv() {
  const env = state.env;
  if (!env) return;

  const chips = [];
  chips.push(
    env.engine === 'tela'
      ? `<button class="chip ${env.tela?.path ? '' : 'warn'}" data-act="open-settings" type="button"><span class="cd"></span><b>${env.tela?.path ? 'tela' : 'tela 未找到'}</b></button>`
      : `<button class="chip ${env.exe.exists ? '' : 'warn'}" data-act="open-settings" type="button"><span class="cd"></span><b>${env.exe.exists ? 'h3-ncnn-vulkan' : '引擎缺失'}</b></button>`,
  );
  chips.push(
    `<button class="chip ${env.models.ok ? '' : 'warn'}" data-act="open-settings" type="button"><span class="cd"></span><b>模型</b> ${env.models.ok ? '就绪' : `${env.models.count}/${env.models.total}`}</button>`,
  );
  chips.push(`<span class="chip idle keep" id="gpuChip"><span class="cd"></span>GPU 检测中</span>`);
  if (env.ffmpeg) chips.push(`<span class="chip keep"><span class="cd"></span>ffmpeg</span>`);
  $('#envChips').innerHTML = chips.join('');

  const outDir = env.outDir;
  // 引擎路径在顶部 chip 里已可见，脚注只留模型与输出，给作者信息腾位置。
  $('#footPaths').textContent = `模型 ${env.models.dir || '未设置'}  ·  输出 ${outDir}`;

  $('#heroMeta').innerHTML = [
    `<span>${env.engine === 'tela' ? 'tela · CUDA' : 'ncnn · Vulkan'}</span>`,
    `<span>${esc(env.system.cpu)}</span>`,
    `<span>${Math.round(env.system.ramTotal / 1024 ** 3)} GB RAM</span>`,
    `<span>${env.system.cores} 线程</span>`,
    `<span>输出 ${esc(outDir)}</span>`,
    `<span>${env.models.ok ? '模型就绪' : '模型待补齐'}</span>`,
  ].join('');

  $('#modelBanner').hidden = env.models.ok;
  if (!env.models.ok) {
    const missing = env.models.missingFor?.t2va?.length ? env.models.missingFor.t2va : env.models.missing;
    $('#bannerBadge').textContent = `${env.models.count}/${env.models.total}`;
    $('#bannerText').textContent = env.models.dir
      ? `模型目录 ${env.models.dir} 缺少 ${missing.length} 项，补齐后即可生成。`
      : '还没有指定模型目录。MiniMax-H3 的 T2VA 模型约 128 GB，放在任意磁盘即可。';
  }

  // tela 只产 MP4：把格式选择收起来，并用统一的提示文案。
  const telaEngine = env.engine === 'tela';
  if ($('#formatSeg')) $('#formatSeg').hidden = telaEngine;
  syncFormatHint();

  updateDlBanner();
  renderSettings();
}

/** 格式提示统一在这里生成：tela 只有 MP4，ncnn 才有 MKV/WebM 之分。 */
function syncFormatHint() {
  const el = $('#formatHint');
  if (!el) return;
  if (state.form.engine === 'tela') {
    el.textContent = 'tela 只输出 MP4（h264 + aac），浏览器可直接播放';
  } else if (state.form.format === 'mkv') {
    el.textContent = 'VP9 无损 RGB + 32 kHz 无损音频；跑完自动压一份 WebM 供预览';
  } else {
    el.textContent = 'VP9 有损 + Opus 48 kHz，体积小、可直接播放';
  }
}

function probeDevices() {
  if (!state.env?.exe?.exists) {
    const chip = $('#gpuChip');
    if (chip) chip.innerHTML = '<span class="cd"></span>GPU 未检测';
    return;
  }
  api('/api/probe', { method: 'POST', body: {} })
    .then((res) => {
      state.probe = res.probe;
      const dev = res.probe?.devices?.find((d) => d.index === res.probe.recommended) || res.probe?.devices?.[0];
      const chip = $('#gpuChip');
      if (chip) {
        chip.innerHTML = dev
          ? `<span class="cd"></span><b>${esc(dev.name.replace(/\(R\)|\(TM\)/g, '').trim())}</b>`
          : '<span class="cd"></span>GPU 未检测';
        chip.classList.toggle('warn', !dev);
      }
      renderGpuSelect();
    })
    .catch(() => {
      const chip = $('#gpuChip');
      if (chip) chip.innerHTML = '<span class="cd"></span>GPU 未检测';
    });
}

/* ---------------------------------------------------------------- rendering */

function renderAll() {
  renderMode();
  renderTiles();
  renderSegments();
  fillForm();
  renderDerived();
  renderSpeed();
  renderHistory();
}

function renderMode() {
  $$('#modeNav .mode').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === state.mode));
  $$('[data-mode-block]').forEach((b) => {
    const on = b.dataset.modeBlock === state.mode;
    b.hidden = !on;
    if (on) {
      b.classList.remove('mode-block-in');
      void b.offsetWidth;
      b.classList.add('mode-block-in');
    }
  });
  syncSegments();
  $('#framesField').hidden = state.mode === 'fl2va';
  $('#segmentList').hidden = state.mode !== 'fl2va';
  $('#sharedPromptWrap').hidden = state.mode === 'fl2va' && state.form.promptMode === 'segment';
  $('#btnRunText').textContent = state.form.bake !== 'none' ? '开始烘焙' : '开始生成';
  renderSegments();
  renderDerived();
}

function fillForm() {
  const f = state.form;
  $('#prompt').value = f.prompt;
  $('#width').value = f.width;
  $('#height').value = f.height;
  $('#frames').value = f.frames;
  $('#steps').value = f.steps;
  $('#seed').value = f.seed;
  $('#outPath').value = f.outputPath;
  $('#refShortEdge').value = f.refShortEdge;
  $('#refVideoShortEdge').value = f.refVideoShortEdge;
  $('#kvCache').value = f.kvCache;
  $('#ramBudget').value = f.ramBudget;
  $('#vramBudget').value = f.vramBudget;
  $('#lastImage').value = f.lastImage;
  $('#flRefAudio').value = f.flAudio || '';
  $('#modelDir').value = f.modelDir;
  $('#tmpDir').value = f.tmpDir;
  $('#bakeSelect').value = f.bake;
  $('#perSegmentPrompts').checked = f.promptMode === 'segment';

  const preset = RES_PRESETS.find((r) => r.w === Number(f.width) && r.h === Number(f.height));
  $('#resPreset').value = preset ? `${preset.w}x${preset.h}` : 'custom';
  $$('#formatSeg .seg').forEach((b) => b.classList.toggle('is-active', b.dataset.format === f.format));
  $$('#roughSeg .seg').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.rough) === Number(f.rough)));
  $('#roughHelp').textContent = ROUGH_HELP[f.rough];
  $('#promptCount').textContent = `${f.prompt.length} 字`;
}

function tilesFor(list, kind, act, max) {
  const items = list
    .map((p, i) => {
      if (kind === 'audio') {
        const name = baseName(p);
        return `<div class="tile audio" title="${esc(p)}">
          <span class="tile-idx">${String(i + 1).padStart(2, '0')}</span>
          <div class="wave">${Array.from({ length: 12 }, (_, k) => {
            const hgt = 4 + ((name.charCodeAt(k % Math.max(1, name.length)) * (k + 3)) % 20);
            return `<i style="height:${hgt}px"></i>`;
          }).join('')}</div>
          <span class="tile-name">${esc(name)}</span>
          <button class="tile-x" data-act="rm:${act}:${i}" title="移除" type="button">✕</button>
        </div>`;
      }
      const isVideo = kind === 'video';
      const bg = isVideo ? '' : ` style="background-image:url('${mediaUrl(p)}')"`;
      const img = isVideo
        ? `<img src="${thumbUrl(p)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.85" onerror="this.remove()">`
        : '';
      return `<div class="tile"${bg} title="${esc(p)}">
        ${img}
        <span class="tile-idx">${String(i + 1).padStart(2, '0')}</span>
        <span class="tile-name">${esc(baseName(p))}</span>
        <button class="tile-x" data-act="rm:${act}:${i}" title="移除" type="button">✕</button>
      </div>`;
    })
    .join('');
  const add = list.length < max ? `<button class="tile-add" data-act="add:${act}" type="button" title="添加">+</button>` : '';
  return items + add;
}

function renderTiles() {
  const f = state.form;
  const kf = $('#keyframeTiles');
  if (kf) kf.innerHTML = tilesFor(f.keyframes, 'image', 'keyframes', 12);
  const ri = $('#refImageTiles');
  if (ri) ri.innerHTML = tilesFor(f.refImages, 'image', 'refImages', 9);
  const rv = $('#refVideoTiles');
  if (rv) rv.innerHTML = tilesFor(f.refVideos, 'video', 'refVideos', 3);
  const ra = $('#refAudioTiles');
  if (ra) ra.innerHTML = tilesFor(f.refAudios, 'audio', 'refAudios', 3);
  renderLoras();
}

function renderLoras() {
  const box = $('#loraList');
  if (!box) return;
  box.innerHTML = state.form.loras
    .map(
      (l, i) => `<div class="lora-row">
        <span class="lora-name" title="${esc(l.path)}">${esc(baseName(l.path))}</span>
        <input type="number" step="0.05" min="0" max="4" value="${l.scale}" data-lora-scale="${i}" aria-label="强度">
        <button class="tile-x" data-act="rm-lora:${i}" title="移除" type="button">✕</button>
      </div>`,
    )
    .join('');
  $('#loraHelp').textContent = state.form.loras.length
    ? `按顺序叠加 ${state.form.loras.length} 个适配器。pi-H3 / Turbo 会改写采样预设。`
    : '按顺序叠加。pi-H3 等适配器会改写采样预设。';
}

/* ------------------------------------------------------- 采样模式（4 步 / 标准） */

const PIH3_RE = /pi[-_]?h3/i;

async function loadLorasAuto(draft) {
  try {
    const res = await api('/api/loras');
    state.loraItems = res.items || [];
  } catch {
    state.loraItems = [];
  }
  const f = state.form;
  const ad4 = speedAdapter(4);
  const draftLoras = Array.isArray(draft?.loras) ? draft.loras : [];
  const draftPointsHere = draftLoras.length && f.modelDir && draftLoras.every((l) => l.path.startsWith(f.modelDir));
  // 用户上次明确选了「标准」，就别再把 4 步塞回去。
  const keptStandard = draftLoras.length === 0 && draft?.speedMode === 'std';

  if (draftLoras.length && draftPointsHere) {
    // 用户上次手动配过：沿用，但校准步数（适配器路径可能已换到模型目录）。
    const mapped = draftLoras.map((l) => {
      const hit = (state.loraItems || []).find((i) => i.path === l.path || baseName(i.path) === baseName(l.path));
      return { path: hit ? hit.path : l.path, scale: l.scale };
    });
    f.loras = mapped;
  } else if (ad4 && !keptStandard) {
    // 首次使用或上次就是 4 步：默认自动挂上 4 步适配器。
    f.loras = [{ path: ad4.path, scale: 1 }];
  } else {
    f.loras = [];
  }
  renderLoras();
  normalizeSampling();
  saveDraft();
  schedulePreview();
}

function speedAdapter(steps) {
  const items = state.loraItems || [];
  return (
    items.find((i) => i.pih3 && i.steps === steps) ||
    items.find((i) => i.steps === steps) ||
    null
  );
}

function adapterSteps(p) {
  const m = String(p || '').match(/(\d+)\s*step/i);
  return m ? Number(m[1]) : null;
}

/**
 * 让「LoRA 列表 / 采样步数 / 模式按钮」三者保持一致：
 * 挂了 pi-H3 适配器就把步数设成 适配器步数 + 1（含最后的归零点）。
 */
function normalizeSampling() {
  const f = state.form;
  const pih3 = f.loras.find((l) => PIH3_RE.test(l.path));
  if (pih3) {
    const n = adapterSteps(pih3.path) || 4;
    f.speedMode = 'fast';
    f.steps = n + 1;
  } else if (!f.loras.length) {
    f.speedMode = 'std';
    if (f.steps <= 9) f.steps = 50;
  } else {
    f.speedMode = 'custom';
  }
  if ($('#steps')) $('#steps').value = f.steps;
  renderSpeed();
  renderDerived();
}

function applySpeedMode(mode) {
  const f = state.form;
  if (mode === 'fast') {
    const ad = speedAdapter(4) || speedAdapter(2);
    if (!ad) {
      toast('没找到 pi-H3 4 步适配器：先下载模型（含 loras 目录），或在「高级 → LoRA」里手动添加', true);
      return;
    }
    f.loras = [{ path: ad.path, scale: 1 }];
    renderLoras();
  } else if (mode === 'std') {
    f.loras = f.loras.filter((l) => !PIH3_RE.test(l.path));
    renderLoras();
  }
  normalizeSampling();
  saveDraft();
  schedulePreview();
}

function renderSpeed() {
  const f = state.form;
  const mode = f.speedMode || (f.loras.length ? 'custom' : 'std');
  $$('#speedSeg .seg').forEach((b) => b.classList.toggle('is-active', b.dataset.speed === mode));
  const help = $('#speedHelp');
  if (!help) return;
  const pih3 = f.loras.find((l) => PIH3_RE.test(l.path));
  const ad4 = speedAdapter(4);
  if (mode === 'fast' && pih3) {
    const n = adapterSteps(pih3.path) || 4;
    if (f.steps === n + 1) {
      help.textContent = `已加载 ${baseName(pih3.path)}，采样步数 ${f.steps}（${n} 次 DiT 前向）。约快 10 倍，适合试构图。`;
    } else {
      help.textContent = `⚠ ${n} 步适配器要把采样步数设为 ${n + 1}（当前 ${f.steps}），否则会被当成普通 LoRA、画面发糊。`;
    }
  } else if (mode === 'custom') {
    help.textContent = `自定义 LoRA（${f.loras.length} 个），采样步数 ${f.steps}。`;
  } else {
    help.textContent = ad4
      ? '标准采样：50 步（49 次 DiT 前向），画质最好、最慢。想快就切「4 步加速」。'
      : '标准采样：50 步（49 次 DiT 前向）。没找到 pi-H3 4 步适配器，下载模型后会自动出现在这里。';
  }
}

function renderSegments() {
  const f = state.form;
  const box = $('#segmentList');
  if (!box) return;
  if (state.mode !== 'fl2va') {
    box.innerHTML = '';
    return;
  }
  syncSegments();
  const segPrompts = f.promptMode === 'segment';
  box.innerHTML = f.segmentFrames
    .map((frames, i) => {
      const rf = roundFrames(frames) || 0;
      return `<div class="segment-row">
        <div class="segment-id">段 ${String(i + 1).padStart(2, '0')}
          <small>${(rf / 24).toFixed(2)}s</small>
          <small>关键帧 ${i + 1} → ${i + 2}</small>
        </div>
        <div class="segment-fields">
          <input type="number" min="22" max="345" value="${frames}" data-seg-frames="${i}" aria-label="第 ${i + 1} 段帧数">
          ${
            segPrompts
              ? `<textarea rows="2" data-seg-prompt="${i}" spellcheck="false" placeholder="第 ${i + 1} 段提示词">${esc(f.prompts[i] || '')}</textarea>`
              : `<div class="help" style="margin:0;padding-top:9px">输出 ${rf} 帧 · ${(rf / 24).toFixed(2)} 秒</div>`
          }
        </div>
      </div>`;
    })
    .join('');

  const segs = f.segmentFrames.length;
  const total = f.segmentFrames.reduce((a, n) => a + (roundFrames(n) || 0), 0) - (segs - 1);
  $('#segmentHint').textContent = `${segs} 段 · 共 ${total} 帧 · ${(total / 24).toFixed(2)} 秒（共享边界只计一次）`;
}

function renderGpuSelect() {
  const sel = $('#gpuSelect');
  if (!sel) return;
  const devices = state.probe?.devices || [];
  const current = state.form.gpu;
  sel.innerHTML =
    `<option value="">自动（评分最高）</option>` +
    devices
      .map(
        (d) =>
          `<option value="${d.index}" ${Number(current) === d.index ? 'selected' : ''}>[${d.index}] ${esc(d.name)} · r${d.score}${state.probe?.recommended === d.index ? ' · 推荐' : ''}</option>`,
      )
      .join('');
  if (current === null || current === undefined) sel.value = '';
  const dev = devices.find((d) => d.index === (current ?? state.probe?.recommended));
  $('#gpuHelp').textContent = devices.length
    ? dev
      ? `${dev.name} · 评分 ${dev.score} · subgroup ${dev.subgroup || '?'}${dev.coopMatrix ? ' · 支持协作矩阵' : ''}`
      : `${devices.length} 个 Vulkan 设备可用`
    : '尚未检测到 Vulkan 设备（引擎可能需要能访问桌面会话）。';
}

function renderDerived() {
  const f = state.form;
  const rf = roundFrames(f.frames);
  const badSize = f.width % 32 !== 0 || f.height % 32 !== 0;
  $('#sizeHelp').classList.toggle('bad', badSize);
  $('#sizeHelp').textContent = badSize ? '两侧必须是 32 的倍数。' : '两侧必须是 32 的倍数。';

  if (state.mode !== 'fl2va') {
    $('#framesDerived').innerHTML = rf
      ? `<b>${rf}</b> 帧 · ${(rf / 24).toFixed(2)} 秒 <span class="hint">（按 17n+5 取整）</span>`
      : '帧数无效';
    $('#framesDerived').classList.toggle('bad', !rf || rf > 345);
  }
  $$('#framesChips .chip-btn').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.frames) === Number(f.frames)));
  $('#stepsHelp').textContent = `${f.steps} 步 = ${Math.max(0, f.steps - 1)} 次 DiT 前向（-l 数值含最后的归零点）`;
  $('#promptCount').textContent = `${f.prompt.length} 字`;
  $('#roughHelp').textContent = ROUGH_HELP[f.rough] || ROUGH_HELP[0];
  $('#advSummary').textContent = `Rough ${f.rough} · KV ${f.kvCache} MiB · 预算 ${
    f.ramBudget || f.vramBudget ? `${f.ramBudget || '自动'}/${f.vramBudget || '自动'}` : '自动'
  }`;
  $('#btnRunText').textContent = f.bake !== 'none' ? '开始烘焙' : '开始生成';

  const frames = state.mode === 'fl2va' ? f.segmentFrames.map(roundFrames) : [rf];
  const maxFrames = Math.max(...frames.filter(Boolean), 0);
  const match = MEM_ROWS.find((r) => r.w === Number(f.width) && r.h === Number(f.height));
  $('#memHint').textContent = match
    ? `${f.width}×${f.height} 参考：${match.frames} 帧需 RAM ${match.ram} MiB / VRAM ${match.vram} MiB`
    : '表里没有这一档分辨率，可先用预估显存跑一次。';
  $$('#memTable tbody tr').forEach((tr) => {
    tr.classList.toggle('match', Number(tr.dataset.w) === Number(f.width) && Number(tr.dataset.h) === Number(f.height));
  });
  void maxFrames;

  schedulePreview();
}

const schedulePreview = debounce(async () => {
  // 参数一变就把旧命令作废，免得「命令」对话框拿上一次的预览当当前结果。
  state.preview = null;
  try {
    const res = await api('/api/preview', { method: 'POST', body: { spec: buildSpec() } });
    state.preview = res;
    $('#outPreview').textContent = res.outPath ? `→ ${res.outPath}` : '';
    const warnBox = $('#warnings');
    const warnings = (res.warnings || []).filter((w) => w && !w.startsWith('模型目录不完整'));
    warnBox.hidden = warnings.length === 0;
    warnBox.innerHTML = warnings.map((w) => `<p>${esc(w)}</p>`).join('');
  } catch {
    state.preview = null;
  }
}, 320);

/* ------------------------------------------------------------------ status */

function setStatus(text, key = '') {
  $('#statusText').textContent = text;
  $('#statusLabel').dataset.s = key;
}

function setStage(id) {
  state.stage = id;
  state.stageStart = Date.now();
  const idx = STAGES.findIndex((s) => s.id === id);
  $$('#stageList .stage').forEach((li, i) => {
    if (i < idx) li.dataset.st = 'done';
    else if (i === idx) li.dataset.st = 'active';
    else li.dataset.st = 'idle';
  });
  const stage = STAGES.find((s) => s.id === id);
  $('#liveStage').textContent = stage ? stage.label : '运行中';
  $('#stageText').textContent = stage ? stage.label : '运行中';
  if (id === 'dit') $('#liveSub').textContent = '扩散采样中';
  else if (id === 'video') $('#liveSub').textContent = '解码画面';
  else if (id === 'audio') $('#liveSub').textContent = '解码声音';
  else if (id === 'mux') $('#liveSub').textContent = '写入文件';
}

function setPct(value) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  state.progressPct = v;
  $('#pctNum').textContent = String(Math.floor(v));
  $('#bar').style.width = `${v}%`;
}

function setProgress(ev) {
  const stage = STAGES.find((s) => s.id === ev.stage);
  const elapsed = (Date.now() - state.stageStart) / 1000;
  const per = ev.cur > 0 ? elapsed / ev.cur : 0;
  const remain = ev.total > ev.cur ? per * (ev.total - ev.cur) : 0;
  $('#etaText').textContent = remain > 1 ? `剩余约 ${fmtSec(remain)}` : '';
  if (stage) {
    const label = ev.stage === 'dit' ? 'DiT 采样' : stage.label;
    $('#stageText').textContent = `${label} ${ev.cur}/${ev.total}`;
    $('#liveDetail').textContent = `${ev.cur} / ${ev.total}${ev.stage === 'dit' ? ' 步' : ''}`;
  }
}

function startClock(run) {
  clearInterval(state.clock);
  const t0 = run.createdAt || Date.now();
  const tick = () => {
    $('#elapsed').textContent = fmtClock(Date.now() - t0);
  };
  tick();
  state.clock = setInterval(tick, 1000);
}

function stopClock() {
  clearInterval(state.clock);
  state.clock = null;
}

function appendLog(line, cls = '') {
  const box = $('#logBody');
  const empty = box.querySelector('.log-empty');
  if (empty) empty.remove();
  const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 24;
  const row = document.createElement('div');
  row.className = `log-row ${cls}`.trim();
  row.textContent = line;
  box.appendChild(row);
  while (box.children.length > 600) box.firstElementChild.remove();
  if (atBottom) box.scrollTop = box.scrollHeight;
}

function clearLog() {
  $('#logBody').innerHTML = '<div class="log-empty">引擎输出会实时出现在这里。</div>';
}

/* -------------------------------------------------------------------- runs */

async function startRun(demo = false) {
  if (state.running) return;
  const spec = buildSpec();
  const errors = quickErrors(spec);
  if (errors.length) {
    showErrors(errors.map((m) => ({ message: m })));
    return;
  }
  hideErrors();
  try {
    const res = await api('/api/run', { method: 'POST', body: { spec, demo } });
    state.run = res.run;
    state.running = true;
    clearLog();
    resetMonitor();
    startClock(res.run);
    $('#screen').dataset.state = 'live';
    setStatus(demo ? '演示运行' : '生成中', demo ? 'demo' : 'running');
    setPct(0);
    setStage('init');
    appendLog(`$ ${String(res.cmd).split('`').join('').replace(/\s*\n\s*/g, ' ')}`, 'sys');
    appendLog(`输出 ${res.outPath}`, 'sys');
    toggleRunningUI(true);
    $('#resultBar').hidden = true;
    $('#player').hidden = true;
    $('#player').removeAttribute('src');
    $('#screenDone').hidden = true;
    $('#screenFail').hidden = true;
    $('#screen .idle-note').textContent = '等待一次生成';
  } catch (err) {
    showErrors(err.data?.errors || [{ message: err.message }]);
    toast(err.message, true);
  }
}

function quickErrors(spec) {
  const errs = [];
  const baking = spec.bake !== 'none';
  if (!baking) {
    if (state.mode === 'fl2va' && spec.promptMode === 'segment') {
      if (!spec.prompts.length || spec.prompts.some((p) => !p.trim())) errs.push('每一段都需要提示词');
    } else if (!spec.prompt.trim()) errs.push('提示词不能为空');
    if (state.mode === 'fl2va' && spec.keyframes.length === 0) errs.push('首尾帧模式至少需要 1 个关键帧');
    if (state.mode === 'ref2va' && !spec.refImages.length && !spec.refVideos.length && !spec.refAudios.length) {
      errs.push('参考生视频至少需要 1 个参考素材');
    }
  }
  if (spec.width % 32 || spec.height % 32) errs.push('宽高必须是 32 的倍数');
  if (spec.width < 32 || spec.height < 32 || spec.width > 4096 || spec.height > 4096) errs.push('宽高需在 32–4096 之间');
  const asciiOnly = (p) => !/[^\x20-\x7e]/.test(p || '');
  if (spec.outputPath && !asciiOnly(spec.outputPath)) errs.push('输出路径含中文或非 ASCII 字符，引擎会崩溃，请改用纯英文路径');
  if (spec.modelDir && !asciiOnly(spec.modelDir)) errs.push('模型目录含非 ASCII 字符，引擎读不到，请放到纯英文路径');
  const frames = state.mode === 'fl2va' ? spec.segmentFrames : [spec.frames];
  if (frames.some((n) => !roundFrames(n) || roundFrames(n) > 345)) errs.push('每段帧数需在 22–345 之间');
  if (!Number.isFinite(spec.steps) || spec.steps < 1) errs.push('采样步数至少为 1');
  return errs;
}

function showErrors(list) {
  const box = $('#errors');
  box.hidden = false;
  box.innerHTML = list.map((e) => `<p>${esc(e.message || e)}</p>`).join('');
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function hideErrors() {
  const box = $('#errors');
  box.hidden = true;
  box.innerHTML = '';
}

function resetMonitor() {
  setStage('init');
  setPct(0);
  $('#liveDetail').textContent = '';
  $('#etaText').textContent = '';
  $('#stageText').textContent = '初始化引擎';
  $$('#stageList .stage').forEach((li) => {
    li.dataset.st = 'idle';
  });
}

function toggleRunningUI(running) {
  $('#btnRun').disabled = running;
  $('#btnCancel').disabled = !running;
  $('#btnEstimate').disabled = running;
  $('#btnRunText').textContent = running ? '生成中…' : state.form.bake !== 'none' ? '开始烘焙' : '开始生成';
}

function connectStream() {
  const es = new EventSource('/api/stream');
  es.onmessage = (e) => {
    let ev;
    try {
      ev = JSON.parse(e.data);
    } catch {
      return;
    }
    handleEvent(ev);
  };
  es.onerror = () => {
    if (state.running) setStatus('重连中', 'running');
  };
}

function handleEvent(ev) {
  if (ev.t === 'engine') {
    state.engineJob = ev.job;
    renderEngineHint();
    if (ev.job.status === 'done') {
      toast('引擎已下载并配置好');
      api('/api/check', { method: 'POST', body: {} })
        .then((r) => {
          state.env = r.env;
          applyEnv();
          probeDevices();
        })
        .catch(() => {});
    } else if (ev.job.status === 'error') {
      toast(`引擎下载失败：${ev.job.error}`, true);
    }
    return;
  }
  if (ev.t === 'telaDl') {
    state.telaDl = ev.telaDl;
    renderTelaDl();
    if (ev.telaDl.status === 'done') toast('tela 权重下载完成');
    if (ev.telaDl.status === 'error') toast(`tela 权重下载失败：${ev.telaDl.error}`, true);
    return;
  }
  if (ev.t === 'dl') {
    state.dl.snap = ev.dl;
    if (ev.dl.targetDir) state.dl.dir = ev.dl.targetDir;
    updateDlBanner();
    if ($('#dlgModels').open) renderDl();
    if (ev.dl.status === 'done' && !state.dl.applied) {
      state.dl.applied = true;
      onDownloadDone(ev.dl);
    }
    if (['done', 'error', 'cancelled'].includes(ev.dl.status)) applyEnv();
    return;
  }
  if (ev.t === 'run') {
    if (ev.run.live && ['running', 'demo'].includes(ev.run.status)) {
      const isSame = state.run?.id === ev.run.id;
      state.run = ev.run;
      if (!isSame) {
        state.running = true;
        $('#screen').dataset.state = 'live';
        setStatus(ev.run.demo ? '演示运行' : '生成中', ev.run.demo ? 'demo' : 'running');
        startClock(ev.run);
        toggleRunningUI(true);
      }
    }
    return;
  }
  if (!state.run || ev.runId !== state.run.id) return;

  if (ev.t === 'log') appendLog(ev.line, ev.cls || '');
  else if (ev.t === 'stage') setStage(ev.id);
  else if (ev.t === 'pct') setPct(ev.value);
  else if (ev.t === 'progress') setProgress(ev);
  else if (ev.t === 'detail') $('#liveDetail').textContent = ev.text;
  else if (ev.t === 'thumb') state.run.thumb = ev.thumb;
  else if (ev.t === 'preview') {
    if (state.run && state.run.id === ev.runId) {
      state.run.preview = ev.preview;
      showResult(state.run);
    }
    const rec = state.runs.find((r) => r.id === ev.runId);
    if (rec) rec.preview = ev.preview;
  }
  else if (ev.t === 'exit') finishRun(ev.run);
}

function finishRun(run) {
  state.running = false;
  state.run = run;
  stopClock();
  toggleRunningUI(false);
  hideErrors();
  if (run.status === 'done') {
    setPct(100);
    if (run.output) {
      setStatus('完成', 'done');
      showResult(run);
    } else {
      const bake = run.spec?.bake && run.spec.bake !== 'none';
      const estimate = !!run.spec?.estimate;
      setStatus(bake ? '烘焙完成' : estimate ? '预估完成' : '完成', 'done');
      $('#screen').dataset.state = 'idle';
      $('#screen .idle-note').textContent = bake
        ? '调制缓存已写入模型目录'
        : estimate
          ? '内存计划见日志'
          : '未生成文件';
      $('#resultBar').hidden = true;
    }
  } else if (run.status === 'demo') {
    setStatus('演示完成', 'demo');
    setPct(100);
    $('#screen').dataset.state = 'idle';
    $('#screen .idle-note').textContent = '演示完成 · 未生成文件';
  } else if (run.status === 'cancelled') {
    setStatus('已取消', '');
    $('#screen').dataset.state = 'idle';
    $('#screen .idle-note').textContent = '已取消';
    appendLog('任务已取消。', 'sys');
  } else {
    setStatus('失败', 'failed');
    $('#screen').dataset.state = 'failed';
    const lastErr = [...$('#logBody').querySelectorAll('.log-row.err')].pop()?.textContent;
    $('#failText').textContent = run.error || lastErr || '引擎退出，请查看日志。';
    setPct(state.progressPct);
  }
  if (run.durationMs) appendLog(`耗时 ${fmtClock(run.durationMs)}`, 'sys');
  refreshHistory();
}

function showResult(run) {
  const ext = extOf(run.output);
  const player = $('#player');
  const done = $('#screenDone');
  const bar = $('#resultBar');
  // MKV 母版浏览器放不了；服务端会自动压一份 .preview.webm 用于内嵌播放。
  const playable = ext === 'webm' || ext === 'mp4' ? run.output : run.preview || '';
  $('#screenFail').hidden = true;
  $('#screen').dataset.state = 'done';
  if (playable) {
    player.hidden = false;
    done.hidden = true;
    player.poster = run.thumb || '';
    player.src = mediaUrl(playable);
    player.load();
  } else {
    player.hidden = true;
    player.removeAttribute('src');
    done.hidden = false;
    $('#doneThumb').style.backgroundImage = run.thumb ? `url('${run.thumb}')` : '';
    $('#doneNote').textContent = `${ext.toUpperCase()} · ${fmtBytes(run.size)} · 预览还在生成，或用外部播放器查看`;
  }
  bar.hidden = false;
  const links = [
    `<button class="link" data-act="reveal" data-path="${esc(run.output)}" type="button">打开目录</button>`,
    `<button class="link" data-act="open-file" data-path="${esc(run.output)}" type="button">用播放器打开</button>`,
  ];
  if (run.preview) {
    links.push(
      `<a class="link" href="${mediaUrl(run.preview)}&download=1" download>另存 WebM</a>`,
    );
  } else if (ext === 'mkv') {
    links.push(`<button class="link" data-act="make-preview" data-run="${esc(run.id)}" type="button">生成 WebM 预览</button>`);
  }
  bar.innerHTML = `
    <span class="label">输出</span>
    <span class="mono rpath" title="${esc(run.output)}">${esc(baseName(run.output))}</span>
    <span class="rmeta">${fmtBytes(run.size)} · ${run.frames || ''} 帧${ext ? ` · ${ext.toUpperCase()}` : ''}</span>
    <span class="rlinks">${links.join('')}</span>`;
}

async function refreshHistory() {
  try {
    const res = await api('/api/runs');
    state.runs = res.runs || [];
  } catch {
    return;
  }
  renderHistory();
}

function renderHistory() {
  const grid = $('#historyGrid');
  const runs = state.runs.slice(0, 8);
  $('#historyHint').textContent = runs.length ? `${state.runs.length} 条记录 · 点击可复用参数` : '还没有生成记录';
  if (!runs.length) {
    grid.innerHTML = `<div class="hempty">还没有输出。第一次生成会出现在这里，附带首帧缩略图。</div>`;
    return;
  }
  grid.innerHTML = runs
    .map((r) => {
      const ok = r.status === 'done';
      const status = ok ? '完成' : r.status === 'failed' ? '失败' : r.status === 'cancelled' ? '取消' : r.status;
      return `<button class="hcard" data-run="${esc(r.id)}" type="button">
        <span class="hthumb ${r.thumb ? '' : 'empty'}" style="${r.thumb ? `background-image:url('${r.thumb}')` : ''}">
          <span class="hbadge">${MODE_INDEX[r.mode] || '00'} · ${r.frames || 0}f</span>
        </span>
        <span class="hbody">
          <span class="hprompt">${esc((r.prompt || '（逐段提示词）').slice(0, 90))}</span>
          <span class="hmeta">
            <span>${r.width || '—'}×${r.height || '—'}</span>
            <span>${r.steps || '—'} 步</span>
            <span>seed ${r.seed ?? '—'}</span>
            <span>${fmtDate(r.createdAt)}</span>
          </span>
          <span class="hstatus ${ok ? '' : 'bad'}">${status}</span>
        </span>
      </button>`;
    })
    .join('');
}

function loadRun(id) {
  const run = state.runs.find((r) => r.id === id);
  if (!run?.spec) return;
  applySpec(run.spec);
  renderAll();

  // Reset any previous result before showing this record.
  $('#resultBar').hidden = true;
  $('#player').hidden = true;
  $('#player').removeAttribute('src');
  $('#screenDone').hidden = true;
  $('#screenFail').hidden = true;
  $('#screen').dataset.state = 'idle';
  $('#screen .idle-note').textContent = '已载入记录';
  setStatus('已载入记录', '');
  setPct(0);
  $('#stageText').textContent = `记录 · ${fmtDate(run.createdAt)}`;
  $('#etaText').textContent = run.durationMs ? `耗时 ${fmtClock(run.durationMs)}` : '';
  $('#elapsed').textContent = fmtClock(run.durationMs || 0);

  if (run.log?.length) {
    clearLog();
    run.log.forEach((l) => appendLog(l.line, l.cls));
  }
  if (run.status === 'done' && run.output) showResult(run);
  else if (run.error) {
    $('#screen').dataset.state = 'failed';
    $('#failText').textContent = run.error;
    setStatus('记录 · 失败', 'failed');
  }
  $('#screen').scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function applySpec(spec) {
  const f = state.form;
  state.mode = ['t2va', 'fl2va', 'ref2va'].includes(spec.mode) ? spec.mode : 't2va';
  f.prompt = spec.prompt || '';
  f.promptMode = spec.promptMode === 'segment' ? 'segment' : 'shared';
  f.prompts = Array.isArray(spec.prompts) ? spec.prompts : [];
  f.width = Number(spec.width) || 832;
  f.height = Number(spec.height) || 480;
  f.frames = Number(spec.frames) || 124;
  f.segmentFrames = Array.isArray(spec.segmentFrames) ? spec.segmentFrames : [];
  f.steps = Number(spec.steps) || 50;
  f.seed = Number(spec.seed) || 0;
  f.keyframes = Array.isArray(spec.keyframes) ? spec.keyframes : [];
  f.lastImage = spec.lastImage || '';
  f.refImages = Array.isArray(spec.refImages) ? spec.refImages : [];
  f.refVideos = Array.isArray(spec.refVideos) ? spec.refVideos : [];
  f.refAudios = Array.isArray(spec.refAudios) ? spec.refAudios : [];
  f.flAudio = spec.mode === 'fl2va' ? spec.refAudios?.[0] || '' : '';
  f.loras = Array.isArray(spec.loras) ? spec.loras : [];
  f.rough = Number(spec.rough) || 0;
  f.kvCache = Number(spec.kvCache) || 6144;
  f.ramBudget = Number(spec.ramBudget) || 0;
  f.vramBudget = Number(spec.vramBudget) || 0;
  f.bake = spec.bake || 'none';
  f.format = spec.format === 'mkv' ? 'mkv' : 'webm';
  f.outputPath = '';
  syncSegments();
}

/* ------------------------------------------------------------------ events */

function bindEvents() {
  $('#modeNav').addEventListener('click', (e) => {
    const btn = e.target.closest('.mode');
    if (!btn || state.running) return;
    state.mode = btn.dataset.mode;
    syncSegments();
    renderMode();
    fillForm();
    saveDraft();
  });

  const fieldSetters = {
    prompt: (v) => (state.form.prompt = v),
    width: (v) => (state.form.width = v),
    height: (v) => (state.form.height = v),
    frames: (v) => (state.form.frames = v),
    steps: (v) => (state.form.steps = v),
    seed: (v) => (state.form.seed = v),
    outPath: (v) => (state.form.outputPath = v),
    refShortEdge: (v) => (state.form.refShortEdge = v),
    refVideoShortEdge: (v) => (state.form.refVideoShortEdge = v),
    kvCache: (v) => (state.form.kvCache = v),
    ramBudget: (v) => (state.form.ramBudget = v),
    vramBudget: (v) => (state.form.vramBudget = v),
    lastImage: (v) => (state.form.lastImage = v),
    flRefAudio: (v) => (state.form.flAudio = v),
    modelDir: (v) => (state.form.modelDir = v),
    tmpDir: (v) => (state.form.tmpDir = v),
  };

  for (const [id, setter] of Object.entries(fieldSetters)) {
    const node = document.getElementById(id);
    if (!node) continue;
    node.addEventListener('input', () => {
      const raw = node.value;
      setter(node.type === 'number' ? (raw === '' ? '' : Number(raw)) : raw);
      if (id === 'width' || id === 'height') {
        const preset = RES_PRESETS.find((r) => r.w === Number(state.form.width) && r.h === Number(state.form.height));
        $('#resPreset').value = preset ? `${preset.w}x${preset.h}` : 'custom';
      }
      if (id === 'prompt') $('#promptCount').textContent = `${raw.length} 字`;
      if (id === 'steps') renderSpeed();
      renderDerived();
      saveDraft();
    });
    node.addEventListener('blur', () => {
      if (node.type === 'number' && (node.value === '' || Number.isNaN(Number(node.value)))) {
        const key = id;
        const fallback = state.form[key];
        node.value = fallback === '' || fallback === null || fallback === undefined ? 0 : fallback;
      }
    });
  }

  $('#resPreset').addEventListener('change', (e) => {
    const hit = RES_PRESETS.find((r) => `${r.w}x${r.h}` === e.target.value);
    if (!hit) return;
    state.form.width = hit.w;
    state.form.height = hit.h;
    $('#width').value = hit.w;
    $('#height').value = hit.h;
    renderDerived();
    saveDraft();
  });

  $('#gpuSelect').addEventListener('change', (e) => {
    state.form.gpu = e.target.value === '' ? null : Number(e.target.value);
    renderGpuSelect();
  });

  $('#bakeSelect').addEventListener('change', (e) => {
    state.form.bake = e.target.value;
    renderDerived();
  });

  $('#perSegmentPrompts').addEventListener('change', (e) => {
    state.form.promptMode = e.target.checked ? 'segment' : 'shared';
    syncSegments();
    renderMode();
    fillForm();
    saveDraft();
  });

  $('#segmentList').addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.segFrames !== undefined) {
      state.form.segmentFrames[Number(t.dataset.segFrames)] = Number(t.value) || 124;
      renderSegments();
      renderDerived();
      saveDraft();
    } else if (t.dataset.segPrompt !== undefined) {
      state.form.prompts[Number(t.dataset.segPrompt)] = t.value;
      saveDraft();
    }
  });

  $('#loraList').addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.loraScale !== undefined) {
      state.form.loras[Number(t.dataset.loraScale)].scale = Number(t.value) || 1;
      schedulePreview();
    }
  });

  document.addEventListener('click', (e) => {
    const actEl = e.target.closest('[data-act]');
    if (actEl) {
      const [act, ...rest] = actEl.dataset.act.split(':');
      handleAct(act, actEl, rest);
      return;
    }
    const fmt = e.target.closest('[data-format]');
    if (fmt) return setFormat(fmt.dataset.format);
    const speed = e.target.closest('[data-speed]');
    if (speed) return applySpeedMode(speed.dataset.speed);
    const eng = e.target.closest('[data-engine]');
    if (eng) {
      state.form.engine = eng.dataset.engine;
      $$('#engineSeg .seg').forEach((b) => b.classList.toggle('is-active', b.dataset.engine === state.form.engine));
      syncFormatHint();
      renderSettings();
      return;
    }
    const rough = e.target.closest('[data-rough]');
    if (rough) {
      state.form.rough = Number(rough.dataset.rough);
      $$('#roughSeg .seg').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.rough) === state.form.rough));
      renderDerived();
      saveDraft();
      return;
    }
    const frameBtn = e.target.closest('[data-frames]');
    if (frameBtn) {
      state.form.frames = Number(frameBtn.dataset.frames);
      $('#frames').value = state.form.frames;
      renderDerived();
      saveDraft();
      return;
    }
    const tokenBtn = e.target.closest('[data-token]');
    if (tokenBtn) return insertToken(tokenBtn.dataset.token);
    const setBtn = e.target.closest('[data-set]');
    if (setBtn) {
      state.dl.set = setBtn.dataset.set;
      renderDlSetup();
      return;
    }
    const srcBtn = e.target.closest('[data-source]');
    if (srcBtn) {
      state.dl.source = srcBtn.dataset.source;
      $$('#dlSource .seg').forEach((b) => b.classList.toggle('is-active', b.dataset.source === state.dl.source));
      return;
    }
    const hcard = e.target.closest('[data-run]');
    if (hcard) loadRun(hcard.dataset.run);
  });

  $('#btnRun').addEventListener('click', () => startRun(false));
  $('#btnCancel').addEventListener('click', cancelRun);
  $('#btnEstimate').addEventListener('click', runEstimate);
  $('#btnCmd').addEventListener('click', openCmdDialog);
  $('#btnSettings').addEventListener('click', openSettings);

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!document.querySelector('dialog[open]')) startRun(false);
    }
    if (e.key === 'Escape' && !document.querySelector('dialog[open]') && state.running) cancelRun();
  });

  $('#dlgFs').addEventListener('click', (e) => {
    if (e.target.id === 'dlgFs') closeFs();
  });
  $('#fsPath').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') fsGo($('#fsPath').value);
  });
  $('#fsRoots').addEventListener('click', (e) => {
    const b = e.target.closest('[data-root]');
    if (b) fsGo(b.dataset.root);
  });
  $('#fsList').addEventListener('click', (e) => {
    const item = e.target.closest('[data-fs]');
    if (!item) return;
    if (item.dataset.dir === '1') fsGo(item.dataset.fs);
    else fsPickFile(item.dataset.fs);
  });
  $('#dlgSettings').addEventListener('click', (e) => {
    if (e.target.id === 'dlgSettings') closeSettings();
  });
  $('#dlgModels').addEventListener('click', (e) => {
    if (e.target.id === 'dlgModels') closeDownload();
  });
  $('#dlgModels').addEventListener('close', stopDlPoll);
  $('#dlDir').addEventListener('change', () => loadCatalog($('#dlDir').value.trim()));
  ['dlgCmd', 'dlgMem'].forEach((id) => {
    document.getElementById(id).addEventListener('click', (e) => {
      if (e.target.id === id) e.target.close();
    });
  });
}

function setFormat(fmt) {
  state.form.format = fmt;
  $$('#formatSeg .seg').forEach((b) => b.classList.toggle('is-active', b.dataset.format === fmt));
  syncFormatHint();
  if (state.form.outputPath) {
    state.form.outputPath = state.form.outputPath.replace(/\.(webm|mkv)$/i, `.${fmt}`);
    $('#outPath').value = state.form.outputPath;
  }
  renderDerived();
  saveDraft();
}

function insertToken(name) {
  const ta = $('#prompt');
  const token = `<${name}>`;
  const start = ta.selectionStart ?? ta.value.length;
  const end = ta.selectionEnd ?? ta.value.length;
  ta.value = ta.value.slice(0, start) + token + ta.value.slice(end);
  state.form.prompt = ta.value;
  ta.selectionStart = ta.selectionEnd = start + token.length;
  ta.focus();
  $('#promptCount').textContent = `${ta.value.length} 字`;
  renderDerived();
  saveDraft();
}

async function cancelRun() {
  if (!state.running || !state.run) return;
  $('#btnCancel').disabled = true;
  try {
    await api(`/api/run/${state.run.id}/cancel`, { method: 'POST', body: {} });
    appendLog('已请求取消，等待进程退出…', 'sys');
  } catch (err) {
    toast(err.message, true);
  }
}

async function runEstimate() {
  if (state.running) return;
  const spec = { ...buildSpec(), estimate: true };
  const errors = quickErrors(spec);
  if (errors.length) {
    showErrors(errors.map((m) => ({ message: m })));
    return;
  }
  try {
    const res = await api('/api/run', { method: 'POST', body: { spec } });
    state.run = res.run;
    state.running = true;
    clearLog();
    resetMonitor();
    startClock(res.run);
    $('#screen').dataset.state = 'live';
    setStatus('估算中', 'running');
    $('#liveStage').textContent = '内存规划';
    $('#liveSub').textContent = '不加载权重，只读图';
    toggleRunningUI(true);
    appendLog(`$ ${String(res.cmd).split('`').join('').replace(/\s*\n\s*/g, ' ')}`, 'sys');
    appendLog('只计算内存计划，不生成视频。', 'sys');
  } catch (err) {
    showErrors(err.data?.errors || [{ message: err.message }]);
  }
}

/* ---------------------------------------------------------------- actions */

// 提示词必须是英文：这个 ncnn 版的词表里没有汉字，中文会被编码成噪声。
const TEMPLATE_PROMPT = `integrated_multimodal_description: [Shot 1] <subject and setting>. <lighting and mood>. <camera move>. <action over the shot>.
overall_soundscape: <ambient sound, foley, no dialogue>
non_diegetic_music: None.`;

const EXAMPLE_T2VA = `integrated_multimodal_description: [Shot 1] A red clay teapot sits on a pale oak table, late-afternoon side light falling through a window on the right, tiny specular highlights on the glaze. The camera slowly pushes in as the teapot turns gently and a thin wisp of steam rises from the lid. [Shot 2] At 00:03.500 cut to a close-up of the spout, the steam lit from behind, the wood grain behind falling into warm blur.
overall_soundscape: Quiet room tone, very light ceramic scraping against the wood, a faint hiss of steam. No voices.
non_diegetic_music: None.`;

const EXAMPLE_FL = `integrated_multimodal_description: [Shot 1] On the same table, the red clay teapot starts from the given first frame and turns a quarter turn to the right, the glaze shifting from terracotta to cobalt blue. Locked-off camera, shallow depth of field, the warm white background stays stable. It settles into the pose of the given last frame. [Shot 2] Camera unchanged, only the steam above the lid keeps rising.
overall_soundscape: Very light ceramic friction, room tone, one soft set-down at the end.
non_diegetic_music: None.`;

const EXAMPLE_REF = `subject_definitions: <Picture 1> defines the subject's appearance. <Video 1> is the motion reference. <Audio 1> is the voice reference.
summary: The character in <Picture 1> performs the action from <Video 1> and speaks in the timbre of <Audio 1>.
detailed_description: [Shot 1] Locked-off medium shot, soft daylight from the left. The character raises the right hand following the reference motion, then lowers it gently, relaxed expression, timing matching <Video 1>. Fabric and edges keep the material detail of the reference image.
overall_soundscape: Quiet interior ambience, one cloth rustle, close-miked speech.
non_diegetic_music: None.`;

const HF_COMMAND = `hf download nihui-szyl/h3-ncnn --local-dir models --include "h3/LICENSE" --include "h3/NOTICE" --include "h3/processor/*" --include "h3/text_encoder/*" --include "h3/vae/decoder.ncnn.*" --include "h3/audio_vae/decoder.ncnn.*" --include "h3/transformer/fl2va/transformer-core.ncnn.*" --include "h3/transformer/fl2va/fixed-build/modulations.ncnn.*" --include "h3/transformer/fl2va/fixed-modulations-bf16-steps50-none.bin"`;

function fillPrompt(text) {
  const ta = $('#prompt');
  ta.value = text;
  state.form.prompt = text;
  $('#promptCount').textContent = `${text.length} 字`;
  ta.focus();
  ta.setSelectionRange(text.length, text.length);
  saveDraft();
  renderDerived();
}

function removeAt(kind, index) {
  const list = state.form[kind];
  if (!Array.isArray(list)) return;
  list.splice(index, 1);
  syncSegments();
  renderTiles();
  renderSegments();
  renderDerived();
  saveDraft();
}

const PICK_SPECS = {
  keyframes: { list: 'keyframes', filter: 'image', max: 12 },
  refImages: { list: 'refImages', filter: 'image', max: 9 },
  refVideos: { list: 'refVideos', filter: 'video', max: 3 },
  refAudios: { list: 'refAudios', filter: 'audio', max: 3 },
};

async function pickMedia(kind) {
  const spec = PICK_SPECS[kind];
  if (!spec) return;
  const files = await pickNative({ kind: 'file', filter: spec.filter, multiple: true });
  if (!files?.length) return;
  const list = state.form[spec.list];
  const room = spec.max - list.length;
  if (room <= 0) {
    toast(`最多 ${spec.max} 个`, true);
    return;
  }
  for (const f of files.slice(0, room)) if (!list.includes(f)) list.push(f);
  toast(files.length > room ? `已达上限，只接收了前 ${room} 个` : `已添加 ${Math.min(files.length, room)} 个文件`, files.length > room);
  syncSegments();
  renderTiles();
  renderSegments();
  renderDerived();
  saveDraft();
}

async function pickLoras() {
  const loraDir = state.form.modelDir ? `${state.form.modelDir}\\loras` : '';
  const files = await pickNative({ kind: 'file', filter: 'lora', multiple: true, startPath: loraDir });
  if (!files?.length) return;
  for (const f of files) if (!state.form.loras.some((l) => l.path === f)) state.form.loras.push({ path: f, scale: 1 });
  renderLoras();
  normalizeSampling();
  saveDraft();
  schedulePreview();
}

function setFieldValue(field, value) {
  if (field === 'lastImage') {
    state.form.lastImage = value;
    $('#lastImage').value = value;
  } else if (field === 'flRefAudio') {
    state.form.flAudio = value;
    $('#flRefAudio').value = value;
  } else if (field === 'modelDir') {
    state.form.modelDir = value;
    $('#modelDir').value = value;
  } else if (field === 'tmpDir') {
    state.form.tmpDir = value;
    $('#tmpDir').value = value;
  }
  renderDerived();
  saveDraft();
}

async function pickIntoField(field, filter) {
  const files = await pickNative({ kind: 'file', filter, multiple: false });
  if (files?.length) setFieldValue(field, files[0]);
}

async function pickDirInto(field) {
  const dirs = await pickNative({ kind: 'dir' });
  if (dirs?.length) setFieldValue(field, dirs[0]);
}

async function pickFileInto(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const files = await pickNative({ kind: 'file', filter: 'any', multiple: false });
  if (files?.length) el.value = files[0];
}

async function pickDirInput(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const dirs = await pickNative({ kind: 'dir' });
  if (dirs?.length) el.value = dirs[0];
}

async function pickSaveAs() {
  const name = `${new Date().toISOString().slice(0, 10).replace(/-/g, '')}_${state.mode}.${state.form.format}`;
  const files = await pickNative({ kind: 'save', filter: 'video', saveName: name, startPath: state.env?.outDir });
  if (!files?.length) return;
  const p = files[0];
  state.form.outputPath = p;
  $('#outPath').value = p;
  const ext = extOf(p);
  if (ext === 'webm' || ext === 'mkv') {
    state.form.format = ext;
    $$('#formatSeg .seg').forEach((b) => b.classList.toggle('is-active', b.dataset.format === ext));
  }
  renderDerived();
  saveDraft();
}

async function pickNative(payload) {
  try {
    const res = await api('/api/pick', { method: 'POST', body: payload });
    if (res.ok === false) throw new Error('native dialog failed');
    return res.files || [];
  } catch {
    return openFs(payload);
  }
}

async function handleAct(act, el, rest) {
  switch (act) {
    case 'prompt-template':
      return fillPrompt(TEMPLATE_PROMPT);
    case 'prompt-example':
      return fillPrompt(state.mode === 't2va' ? EXAMPLE_T2VA : state.mode === 'fl2va' ? EXAMPLE_FL : EXAMPLE_REF);
    case 'prompt-clear':
      state.form.prompt = '';
      $('#prompt').value = '';
      $('#promptCount').textContent = '0 字';
      saveDraft();
      renderDerived();
      return;
    case 'seed-random':
      state.form.seed = Math.floor(Math.random() * 4294967295);
      $('#seed').value = state.form.seed;
      saveDraft();
      return;
    case 'add':
      return pickMedia(rest[0]);
    case 'rm':
      return removeAt(rest[0], Number(rest[1]));
    case 'rm-lora':
      state.form.loras.splice(Number(rest[0]), 1);
      renderLoras();
      normalizeSampling();
      saveDraft();
      schedulePreview();
      return;
    case 'pick':
      return pickIntoField(rest[0], rest[1] || 'media');
    case 'pick-refImages':
      return pickMedia('refImages');
    case 'pick-refVideos':
      return pickMedia('refVideos');
    case 'pick-refAudios':
      return pickMedia('refAudios');
    case 'pick-lora':
      return pickLoras();
    case 'pick-out':
      return pickSaveAs();
    case 'pick-modelDir':
    case 'pick-tmpDir':
      return pickDirInto(rest[0] || act.replace('pick-', ''));
    case 'pick-exe':
      return pickFileInto('cfgExe');
    case 'pick-tela':
      return pickFileInto('cfgTela');
    case 'tela-doctor': {
      const hint = $('#telaDoctorHint');
      hint.hidden = false;
      hint.textContent = '检测中…';
      try {
        const d = await api('/api/tela/doctor');
        if (!d.ok && !d.text) {
          hint.textContent = d.error || '没有找到 tela';
          toast(d.error || '没有找到 tela', true);
          return;
        }
        hint.textContent = `${d.gpu || '未知 GPU'}${d.supported ? ' · 支持' : ' · 不支持（需要 NVIDIA RTX 20 系及以上）'}`;
        toast(d.supported ? 'tela 可用' : '这块显卡 tela 不支持', !d.supported);
      } catch (err) {
        hint.textContent = err.message;
      }
      return;
    }
    case 'tela-download': {
      try {
        const r = await api('/api/tela-models/start', { method: 'POST', body: { set: 'full', source: 'modelscope' } });
        state.telaDl = r.dl;
        renderTelaDl();
        toast('开始下载 tela 权重（约 77 GB）');
      } catch (err) {
        toast(err.message, true);
      }
      return;
    }
    case 'tela-dl-stop': {
      try {
        const r = await api('/api/tela-models/stop', { method: 'POST', body: {} });
        state.telaDl = r.dl;
        renderTelaDl();
      } catch (err) {
        toast(err.message, true);
      }
      return;
    }
    case 'pick-cfgModel':
    case 'pick-cfgOut':
    case 'pick-cfgTmp':
      return pickDirInput(act.replace('pick-', ''));
    case 'open-settings':
      return openSettings();
    case 'open-download':
      return openDownload();
    case 'install-engine':
      try {
        const r = await api('/api/engine/install', { method: 'POST', body: {} });
        state.engineJob = r.job;
        renderEngineHint();
      } catch (err) {
        toast(err.message, true);
      }
      return;
    case 'dl-close':
      return closeDownload();
    case 'dl-browse':
      return dlBrowse();
    case 'dl-start':
      return dlStart();
    case 'dl-pause':
      return dlAction('/api/models/pause');
    case 'dl-resume':
      return dlAction('/api/models/resume');
    case 'dl-stop':
      return dlAction('/api/models/stop');
    case 'dl-reset':
      return dlAction('/api/models/reset');
    case 'open-outdir':
      return revealPath(state.env?.outDir);
    case 'reveal':
      return revealPath(el.dataset.path);
    case 'open-file':
      return openPath(el.dataset.path);
    case 'make-preview': {
      const id = el.dataset.run;
      el.disabled = true;
      el.textContent = '压缩中…';
      try {
        const r = await api('/api/preview-webm', { method: 'POST', body: { id } });
        const run = state.runs.find((x) => x.id === id);
        if (run) run.preview = r.preview;
        if (state.run?.id === id) state.run.preview = r.preview;
        if (run) showResult(run);
        else refreshHistory();
        toast('预览已生成');
      } catch (err) {
        el.disabled = false;
        el.textContent = '生成 WebM 预览';
        toast(err.message, true);
      }
      return;
    }
    case 'copy-hf':
      return copyText(HF_COMMAND);
    case 'copy-wechat':
      return copyText('qformatq', '微信号 qformatq 已复制');
    case 'log-copy':
      return copyText($('#logBody').innerText.trim());
    case 'log-clear':
      clearLog();
      return;
    case 'log-demo':
      if (!state.form.prompt.trim()) {
        fillPrompt(state.mode === 't2va' ? EXAMPLE_T2VA : state.mode === 'fl2va' ? EXAMPLE_FL : EXAMPLE_REF);
      }
      return startRun(true);
    case 'mem-help':
      return $('#dlgMem').showModal();
    case 'mem-close':
      return $('#dlgMem').close();
    case 'fs-close':
    case 'fs-cancel':
      return closeFs();
    case 'fs-up':
      return fsGo(state.picker?.parent || '');
    case 'fs-go':
      return fsGo($('#fsPath').value);
    case 'fs-current':
      if (state.picker?.resolve) state.picker.resolve([state.picker.path || '']);
      return closeFs(true);
    case 'settings-close':
    case 'settings-cancel':
      return closeSettings();
    case 'settings-save':
      return saveSettings();
    case 'cmd-close':
      return $('#dlgCmd').close();
    case 'cmd-copy':
      return copyText(state.preview?.cmd || $('#cmdText').textContent);
    default:
  }
}

async function revealPath(p) {
  if (!p) return;
  try {
    await api('/api/reveal', { method: 'POST', body: { path: p } });
  } catch (err) {
    toast(err.message, true);
  }
}

async function openPath(p) {
  if (!p) return;
  try {
    await api('/api/open', { method: 'POST', body: { path: p } });
  } catch (err) {
    toast(err.message, true);
  }
}

/* ------------------------------------------------------------ file browser */

async function openFs(payload) {
  const dlg = $('#dlgFs');
  const resolved = new Promise((resolve) => {
    state.picker = { ...payload, resolve };
  });
  if (!dlg.open) dlg.showModal();
  $('#fsHint').innerHTML =
    payload.kind === 'dir'
      ? '<button class="link" data-act="fs-current" type="button">选用当前目录</button>'
      : '点击文件即可选用';
  await fsGo(payload.startPath || state.env?.outDir || '');
  return resolved;
}

async function fsGo(pathname) {
  if (!state.picker) return;
  try {
    const kind = state.picker.kind === 'dir' ? 'any' : state.picker.filter || 'any';
    const res = await api(`/api/fs?path=${encodeURIComponent(pathname || '')}&kind=${encodeURIComponent(kind)}`);
    state.picker.parent = res.parent;
    state.picker.path = res.path;
    $('#fsPath').value = res.path || '';
    $('#fsRoots').innerHTML = (res.roots || [])
      .map((r) => `<button class="chip-btn" data-root="${esc(r.path)}" type="button">${esc(r.name)}</button>`)
      .join('');
    const rows = [];
    if (res.parent) {
      rows.push(
        `<button class="fs-item" data-fs="${esc(res.parent)}" data-dir="1" type="button"><span class="fs-ico">↑</span><span>..</span><span class="fs-size"></span></button>`,
      );
    }
    for (const e of res.entries || []) {
      rows.push(`<button class="fs-item" data-fs="${esc(e.path)}" data-dir="${e.dir ? 1 : 0}" type="button">
        <span class="fs-ico">${e.dir ? 'DIR' : (e.ext || '').replace('.', '').toUpperCase().slice(0, 4)}</span>
        <span>${esc(e.name)}</span>
        <span class="fs-size">${e.dir ? '' : fmtBytes(e.size)}</span>
      </button>`);
    }
    if (!rows.length) rows.push(`<div class="fs-item" style="cursor:default"><span class="fs-ico"></span><span>空目录</span><span></span></div>`);
    $('#fsList').innerHTML = rows.join('');
  } catch (err) {
    toast(err.message, true);
  }
}

function fsPickFile(p) {
  if (!state.picker) return;
  if (state.picker.resolve) state.picker.resolve([p]);
  closeFs(true);
}

function closeFs(skipResolve = false) {
  const dlg = $('#dlgFs');
  if (!skipResolve && state.picker?.resolve) state.picker.resolve([]);
  state.picker = null;
  if (dlg.open) dlg.close();
}

/* --------------------------------------------------------------- settings */

function openSettings() {
  renderSettings();
  const dlg = $('#dlgSettings');
  if (!dlg.open) dlg.showModal();
}

function closeSettings() {
  $('#dlgSettings').close();
}

function renderEngineHint() {
  const el = $('#engineInstallHint');
  if (!el) return;
  const j = state.engineJob;
  if (!j || j.status === 'idle') el.textContent = '';
  else if (j.status === 'running') el.textContent = `下载中 ${Math.min(100, Math.round((j.received / (j.total || 1)) * 100))}%…`;
  else if (j.status === 'done') el.textContent = `已安装：${j.exePath}`;
  else el.textContent = j.error || '下载失败';
}

/* ---------------------------------------------------- tela 权重下载（独立目录） */

let telaModelsLoaded = false;

async function loadTelaModels() {
  if (telaModelsLoaded) return;
  telaModelsLoaded = true;
  try {
    const m = await api('/api/tela-models');
    state.telaCatalog = m;
    state.telaDl = m.dl;
    renderTelaDl();
  } catch {}
}

function renderTelaDl() {
  const hint = $('#telaDlStatus');
  const wrap = $('#telaDlBarWrap');
  const bar = $('#telaDlBar');
  if (!hint) return;
  const dl = state.telaDl;
  const cat = state.telaCatalog;
  if (!dl || dl.status === 'idle') {
    const total = cat?.sets?.full?.bytes;
    hint.textContent = total ? `· 完整包 ${(total / 1e9).toFixed(0)} GB / 只要文生视频 ${(cat.sets.video.bytes / 1e9).toFixed(0)} GB` : '';
    if (wrap) wrap.hidden = true;
    return;
  }
  const pct = dl.totalBytes ? Math.min(100, (dl.doneBytes / dl.totalBytes) * 100) : 0;
  const mb = (n) => (n / 1e9).toFixed(1) + ' GB';
  if (dl.status === 'running') {
    hint.textContent = `下载中 ${pct.toFixed(0)}% · ${mb(dl.doneBytes)} / ${mb(dl.totalBytes)} · ${dl.speed ? (dl.speed / 1e6).toFixed(1) + ' MB/s' : ''}`;
    if (wrap) {
      wrap.hidden = false;
      bar.style.width = `${pct}%`;
    }
  } else if (dl.status === 'done') {
    hint.textContent = '· 已下载完成';
    if (wrap) wrap.hidden = true;
  } else if (dl.status === 'paused') {
    hint.textContent = `· 已暂停 ${pct.toFixed(0)}%`;
  } else {
    hint.textContent = `· ${dl.status}${dl.error ? '：' + dl.error : ''}`;
  }
  if (!$('#telaDlStop') && dl.status === 'running' && hint.parentElement) {
    const btn = document.createElement('button');
    btn.id = 'telaDlStop';
    btn.className = 'link';
    btn.type = 'button';
    btn.dataset.act = 'tela-dl-stop';
    btn.textContent = '停止';
    hint.parentElement.appendChild(btn);
  }
  if (dl.status !== 'running') $('#telaDlStop')?.remove();
}

function renderSettings() {
  const env = state.env;
  if (!env) return;
  // 这里只看本地选择：用 env.engine 参与判断的话，点一下就会被服务端的旧值反弹回去。
  const engine = state.form.engine === 'tela' ? 'tela' : 'ncnn';
  $$('#engineSeg .seg').forEach((b) => b.classList.toggle('is-active', b.dataset.engine === engine));
  if ($('#telaRow')) $('#telaRow').hidden = engine !== 'tela';
  if ($('#engineHelp')) {
    $('#engineHelp').textContent =
      engine === 'tela'
        ? 'tela 只支持 NVIDIA（RTX 20 系及以上 / sm_75+），用它自己那套 INT8 权重，比 ncnn 快一个数量级。'
        : 'ncnn 支持 NVIDIA / AMD / Intel，权重约 129–207 GB；tela 更快但只认 NVIDIA。';
  }
  if ($('#cfgTela') && document.activeElement?.id !== 'cfgTela') {
    $('#cfgTela').value = env.config.telaPath || env.tela?.path || '';
  }
  if (engine === 'tela') loadTelaModels();
  renderTelaDl();
  if (document.activeElement?.id !== 'cfgExe') $('#cfgExe').value = env.config.exePath || env.exe.path || '';
  if (document.activeElement?.id !== 'cfgModel') $('#cfgModel').value = env.config.modelDir || env.models.dir || '';
  if (document.activeElement?.id !== 'cfgOut') $('#cfgOut').value = env.config.outDir || env.outDir;
  if (document.activeElement?.id !== 'cfgTmp') $('#cfgTmp').value = env.config.tmpDir || '';

  const disk = env.disks?.out;
  $('#envTable').innerHTML = `
    <dt>引擎</dt><dd>${esc(engine === 'tela' ? env.tela?.path || '未找到 tela' : env.exe.path || '未找到')} · ${engine}</dd>
    <dt>系统</dt><dd>${esc(env.system.platform)} · ${env.system.cores} 线程 · ${(env.system.ramTotal / 1024 ** 3).toFixed(1)} GB RAM</dd>
    <dt>输出盘</dt><dd>${disk ? `剩余 ${(disk.free / 1024 ** 3).toFixed(1)} GB / 共 ${(disk.total / 1024 ** 3).toFixed(0)} GB` : '未知'}</dd>
    <dt>ffmpeg</dt><dd>${esc(env.ffmpeg || '未找到')}</dd>
    <dt>界面</dt><dd>127.0.0.1 · 单机 · 数据保存在 h3-studio/data</dd>`;

  const groups = env.models?.groups || {};
  const order = [
    ['base', 'T2VA 基础包', '约 128 GB'],
    ['lora', 'pi-H3 4 步加速', '约 1.3 GB'],
    ['fl', 'FL2VA 扩展', '约 +2.9 GB'],
    ['flAudio', '音频参考编码器', '少量'],
    ['ref', 'Ref2VA 扩展', '约 +70 GB'],
  ];
  $('#modelGroups').innerHTML = order
    .map(([key, label, size]) => {
      const g = groups[key] || { present: 0, total: 1, missing: [] };
      const ok = g.missing.length === 0;
      return `<div class="mgroup" data-ok="${ok ? 1 : 0}">
        <div class="mgroup-head"><span class="mgroup-name">${label} <span class="hint">${size}</span></span>
          <span class="mgroup-state">${ok ? '完整' : `${g.present}/${g.total}`}</span></div>
        ${ok ? '' : `<div class="mgroup-list">${g.missing.slice(0, 6).map((m) => esc(m)).join('<br>')}${g.missing.length > 6 ? `<br>… 另 ${g.missing.length - 6} 项` : ''}</div>`}
      </div>`;
    })
    .join('');

  renderEngineHint();
}

async function saveSettings() {
  const body = {
    exePath: $('#cfgExe').value.trim(),
    modelDir: $('#cfgModel').value.trim(),
    outDir: $('#cfgOut').value.trim(),
    tmpDir: $('#cfgTmp').value.trim(),
    engine: state.form.engine === 'tela' ? 'tela' : 'ncnn',
    telaPath: $('#cfgTela')?.value.trim() || '',
  };
  try {
    const res = await api('/api/config', { method: 'POST', body });
    state.env = res.env;
    state.form.engine = res.env.engine === 'tela' ? 'tela' : 'ncnn';
    state.form.modelDir = res.env.models.dir || '';
    state.form.tmpDir = res.env.config.tmpDir || '';
    $('#modelDir').value = state.form.modelDir;
    $('#tmpDir').value = state.form.tmpDir;
    applyEnv();
    renderDerived();
    $('#settingsHint').textContent = '已保存';
    toast('设置已保存');
    setTimeout(() => {
      $('#settingsHint').textContent = '';
      closeSettings();
    }, 500);
  } catch (err) {
    toast(err.message, true);
  }
}

/* ------------------------------------------------------------ model download */

const DL_LABEL = { wait: '等待', run: '下载中', done: '完成', paused: '已暂停', retry: '重试', error: '失败' };

function fmtGB(bytes) {
  if (bytes === null || bytes === undefined) return '—';
  const gb = bytes / 1e9;
  if (gb >= 10) return `${gb.toFixed(0)} GB`;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.round(bytes / 1e6)} MB`;
}

function fmtDuration(sec) {
  if (!isFinite(sec) || sec <= 0) return '';
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h} 小时 ${String(m).padStart(2, '0')} 分`;
  if (m) return `${m} 分 ${String(s % 60).padStart(2, '0')} 秒`;
  return `${s} 秒`;
}

async function openDownload() {
  const dlg = $('#dlgModels');
  if (!dlg.open) dlg.showModal();
  const dir =
    state.dl.snap?.targetDir ||
    state.dl.dir ||
    state.dl.catalog?.dir ||
    state.env?.config?.downloadDir ||
    state.env?.config?.modelDir ||
    '';
  await loadCatalog(dir);
  startDlPoll();
}

function closeDownload() {
  stopDlPoll();
  const dlg = $('#dlgModels');
  if (dlg.open) dlg.close();
}

function stopDlPoll() {
  clearInterval(state.dl.poll);
  state.dl.poll = null;
}

function startDlPoll() {
  stopDlPoll();
  state.dl.poll = setInterval(async () => {
    if (!$('#dlgModels').open) return stopDlPoll();
    try {
      const res = await api(`/api/models?dir=${encodeURIComponent(state.dl.dir || '')}`);
      state.dl.catalog = res;
      state.dl.snap = res.dl;
      renderDl();
    } catch {}
  }, 2500);
}

async function loadCatalog(dir) {
  try {
    const res = await api(`/api/models?dir=${encodeURIComponent(dir || '')}`);
    state.dl.catalog = res;
    state.dl.snap = res.dl;
    state.dl.dir = res.dl?.targetDir || res.dir || dir || '';
    renderDl();
  } catch (err) {
    toast(err.message, true);
  }
}

function renderDl() {
  const cat = state.dl.catalog;
  if (!cat) return;
  const s = state.dl.snap || { status: 'idle', files: [] };
  const showProgress = Array.isArray(s.files) && s.files.length > 0 && s.status !== 'idle';

  $('#dlSetup').hidden = showProgress;
  $('#dlProgress').hidden = !showProgress;

  renderDlSetup();

  const busy = s.status === 'running';
  const paused = s.status === 'paused';
  const failed = s.status === 'error' || s.status === 'cancelled';
  const done = s.status === 'done';

  $('#dlStartBtn').hidden = showProgress;
  $('#dlPauseBtn').hidden = !busy;
  $('#dlResumeBtn').hidden = !(paused || failed);
  $('#dlResumeBtn').textContent = failed ? '重试' : '继续';
  $('#dlStopBtn').hidden = !(busy || paused);
  $('#dlResetBtn').hidden = !(showProgress && (done || failed));
  $('#dlCloseBtn').textContent = done ? '完成' : '关闭';

  $('#dlHint').textContent = done
    ? `已下载到 ${s.targetDir}，模型目录已切换。`
    : busy
      ? `正在下载 ${s.filesDone}/${s.filesTotal} 个文件`
      : paused
        ? '已暂停，可继续。'
        : failed
          ? s.error || '已停止'
          : '模型约 128 GB，耗时取决于带宽。';

  if (showProgress) renderDlProgress(s);
  if (done && !state.dl.applied) {
    state.dl.applied = true;
    onDownloadDone(s);
  }
}

function renderDlSetup() {
  const cat = state.dl.catalog;
  if (!cat) return;
  if (document.activeElement?.id !== 'dlDir') $('#dlDir').value = state.dl.dir || cat.dir || '';

  const sets = cat.sets || {};
  const html = Object.entries(sets)
    .map(([key, v]) => {
      const meta =
        key === 't2va'
          ? ['T2VA 基础', '文生视频 + 音频 · 含 4 步 LoRA']
          : key === 'fl2va'
            ? ['加上首尾帧', '关键帧驱动 · 含 LoRA']
            : ['完整包', '再加参考生视频 · 含 LoRA'];
      return `<button class="dl-set ${state.dl.set === key ? 'is-active' : ''}" data-set="${key}" type="button">
        <span class="dl-set-name">${meta[0]}</span>
        <span class="dl-set-size">${fmtGB(v.bytes)} · ${v.files} 个文件</span>
        <span class="dl-set-desc">${meta[1]}</span>
      </button>`;
    })
    .join('');
  if ($('#dlSets').innerHTML !== html) $('#dlSets').innerHTML = html;

  const need = sets[state.dl.set]?.bytes || 0;
  const insufficient = cat.free !== null && cat.free !== undefined && cat.free < need * 1.02;
  $('#dlDisk').textContent = `需要 ${fmtGB(need)} · 目标盘可用 ${fmtGB(cat.free)}`;
  $('#dlDisk').classList.toggle('bad', insufficient);
  const warn = !cat.ascii
    ? '路径含非 ASCII 字符，引擎无法读取，请换成纯英文路径。'
    : insufficient
      ? '目标盘空间不足，请换一个目录。'
      : '';
  $('#dlWarn').textContent = warn;
  $('#dlWarn').hidden = !warn;
  $('#dlStartBtn').disabled = !cat.ascii || insufficient;

  $$('#dlSource .seg').forEach((b) => b.classList.toggle('is-active', b.dataset.source === state.dl.source));
}

function renderDlProgress(s) {
  const pct = s.totalBytes ? Math.min(100, (s.doneBytes / s.totalBytes) * 100) : 0;
  const shown = s.status === 'done' ? 100 : pct;
  $('#dlPct').textContent = shown < 10 ? shown.toFixed(1) : String(Math.floor(shown));
  $('#dlBar').style.width = `${shown}%`;
  $('#dlBytes').textContent = `${fmtBytes(s.doneBytes)} / ${fmtBytes(s.totalBytes)} · ${s.filesDone}/${s.filesTotal}`;
  $('#dlSpeed').textContent = s.status === 'running' && s.speed ? `${fmtBytes(s.speed)}/s` : '—';
  $('#dlEta').textContent = s.status === 'running' && s.eta > 1 ? `剩余 ${fmtDuration(s.eta)}` : '';
  $('#dlCurrent').textContent =
    s.status === 'done'
      ? '全部文件已下载'
      : s.status === 'paused'
        ? '已暂停'
        : s.status === 'error'
          ? s.error
          : (s.current || '').replace(/^h3\//, '') || '准备中…';

  const box = $('#dlFiles');
  const key = s.files.map((f) => f.path).join('|');
  if (state.dl.filesKey !== key) {
    state.dl.filesKey = key;
    state.dl.rows = new Map();
    box.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const f of s.files) {
      const row = document.createElement('div');
      row.className = 'dl-file';
      row.dataset.st = 'wait';
      row.innerHTML = `<span class="dl-file-name">${esc(f.path.replace(/^h3\//, ''))}</span>
        <span class="dl-file-size">${fmtBytes(f.size)}</span>
        <span class="dl-file-state">等待</span>
        <i class="dl-mini" style="width:0"></i>`;
      frag.appendChild(row);
      state.dl.rows.set(f.path, {
        el: row,
        state: row.querySelector('.dl-file-state'),
        mini: row.querySelector('.dl-mini'),
      });
    }
    box.appendChild(frag);
  }

  for (const f of s.files) {
    const r = state.dl.rows.get(f.path);
    if (!r) continue;
    const st = f.status || 'wait';
    if (r.el.dataset.st !== st) {
      r.el.dataset.st = st;
      r.state.textContent = DL_LABEL[st] || st;
      if (st === 'run') r.el.scrollIntoView({ block: 'nearest' });
    }
    const width = f.size ? Math.min(100, (f.got / f.size) * 100) : 0;
    r.mini.style.width = st === 'done' ? '0' : `${width}%`;
  }
}

async function dlStart() {
  const dir = $('#dlDir').value.trim();
  if (!dir) {
    toast('请填写安装目录', true);
    return;
  }
  $('#dlStartBtn').disabled = true;
  try {
    const res = await api('/api/models/start', { method: 'POST', body: { dir, set: state.dl.set, source: state.dl.source } });
    state.dl.snap = res.dl;
    state.dl.dir = res.dl.targetDir;
    state.dl.applied = false;
    state.dl.filesKey = '';
    renderDl();
    toast('开始下载，可以关闭这个窗口，任务会继续');
  } catch (err) {
    toast(err.message, true);
    $('#dlWarn').textContent = err.message;
    $('#dlStartBtn').disabled = false;
  }
}

async function dlAction(path) {
  try {
    const res = await api(path, { method: 'POST', body: {} });
    state.dl.snap = res.dl;
    if (res.dl.status === 'idle') {
      state.dl.filesKey = '';
      state.dl.applied = false;
    }
    renderDl();
  } catch (err) {
    toast(err.message, true);
  }
}

async function dlBrowse() {
  const dirs = await pickNative({ kind: 'dir' });
  if (!dirs?.length) return;
  $('#dlDir').value = dirs[0];
  state.dl.dir = dirs[0];
  await loadCatalog(dirs[0]);
}

async function onDownloadDone(dl) {
  toast('模型下载完成');
  try {
    const res = await api('/api/check', { method: 'POST', body: {} });
    state.env = res.env;
    applyEnv();
    renderSettings();
  } catch {}
  // 刚下完的 pi-H3 适配器要立刻能被「4 步加速」用上。
  if (!state.form.loras.length) loadLorasAuto(loadDraft());
  if (!$('#dlgModels').open) updateDlBanner();
}

function updateDlBanner() {
  const env = state.env;
  if (!env || env.models.ok) return;
  const dl = state.dl.snap;
  const wrap = $('#bannerBarWrap');
  const active = dl && ['running', 'paused'].includes(dl.status) && dl.totalBytes;
  if (active) {
    const pct = Math.min(100, (dl.doneBytes / dl.totalBytes) * 100);
    const shown = pct < 10 ? pct.toFixed(1) : String(Math.floor(pct));
    $('#bannerDlLink').textContent = '查看下载';
    $('#bannerText').textContent = `${dl.status === 'paused' ? '下载已暂停' : '正在下载模型'} · ${shown}% · ${fmtBytes(dl.doneBytes)} / ${fmtBytes(dl.totalBytes)}${dl.speed ? ` · ${fmtBytes(dl.speed)}/s` : ''}`;
    wrap.hidden = false;
    $('#bannerBar').style.width = `${pct}%`;
  } else {
    $('#bannerDlLink').textContent = '下载模型';
    wrap.hidden = true;
  }
}

/* -------------------------------------------------------------- cmd dialog */

function openCmdDialog() {
  const dlg = $('#dlgCmd');
  const mode = MODE_LABEL[state.mode];
  const segs = state.mode === 'fl2va' ? Math.max(1, state.form.keyframes.length - 1) : 1;
  $('#cmdHint').textContent = `${mode} · ${segs} 段 · ${state.form.width}×${state.form.height}`;
  if (state.preview?.cmd) {
    $('#cmdText').textContent = state.preview.cmd;
    $('#cmdNote').textContent = '可直接粘贴到 PowerShell 运行，每行末尾是续行符。';
  } else {
    $('#cmdText').textContent = '正在生成命令…';
    api('/api/preview', { method: 'POST', body: { spec: buildSpec() } })
      .then((res) => {
        state.preview = res;
        $('#cmdText').textContent = res.cmd;
        $('#cmdNote').textContent = '可直接粘贴到 PowerShell 运行，每行末尾是续行符。';
        if (res.errors?.length) $('#cmdNote').textContent = `注意：${res.errors.map((e) => e.message).join('；')}`;
      })
      .catch((err) => {
        $('#cmdText').textContent = err.message;
      });
  }
  if (!dlg.open) dlg.showModal();
}

window.addEventListener('DOMContentLoaded', boot);
