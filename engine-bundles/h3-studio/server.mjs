import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { MODES, LIMITS, sanitizeSpec, validateSpec, buildArgv, prettyCommand, roundFrames, joinedFrames, segmentCount } from './lib/command.mjs';
import { createTracker, STAGES } from './lib/monitor.mjs';
import { checkModels, findExe, diskFree, probeGpu, findFfmpeg, systemInfo, runPowerShell } from './lib/env.mjs';
import { findTela, buildTelaArgs, createTelaTracker, estimateStepSeconds } from './lib/tela.mjs';
import { ModelDownloader } from './lib/download.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, 'public');
const DATA = path.join(HERE, 'data');
const THUMBS = path.join(DATA, 'thumbs');
const CONFIG_FILE = path.join(DATA, 'config.json');
const RUNS_FILE = path.join(DATA, 'runs.json');
const WORKSPACE = path.dirname(HERE);

// The engine writes argv echoes back in the ANSI code page (CP936 here), so
// decode its output accordingly instead of assuming UTF-8.
const DECODER = (() => {
  for (const enc of ['gbk', 'windows-936', 'utf-8']) {
    try {
      return new TextDecoder(enc);
    } catch {}
  }
  return new TextDecoder('utf-8');
})();

fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(THUMBS, { recursive: true });

/* ------------------------------------------------------------------ config */

const ASCII_PATH = /^[\x20-\x7e]*$/;

/** The engine only understands ANSI paths, so pick an ASCII output root. */
function asciiOutDir() {
  const candidates = [];
  if (fs.existsSync('F:\\')) candidates.push('F:\\h3-outputs');
  candidates.push(path.join(os.homedir(), 'Videos', 'h3-outputs'));
  candidates.push(path.join(os.homedir(), 'h3-outputs'));
  candidates.push('C:\\h3-outputs');
  return candidates.find((p) => ASCII_PATH.test(p)) || 'C:\\h3-outputs';
}

const DEFAULT_CONFIG = {
  exePath: '',
  modelDir: '',
  outDir: asciiOutDir(),
  downloadDir: fs.existsSync('F:\\') ? 'F:\\h3-model' : path.join(os.homedir(), 'h3-model'),
  tmpDir: '',
  gpu: null,
  ffmpegPath: '',
  lastMode: 't2va',
  engine: 'ncnn',
  telaPath: '',
  telaCheckpoint: '',
};

let config = { ...DEFAULT_CONFIG };
try {
  Object.assign(config, JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')));
} catch {}
if (!config.outDir || !ASCII_PATH.test(config.outDir)) {
  config.outDir = DEFAULT_CONFIG.outDir;
  fsp.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8').catch(() => {});
}

async function saveConfig(patch) {
  const next = { ...config, ...patch };
  if (!next.outDir) next.outDir = DEFAULT_CONFIG.outDir;
  config = next;
  await fsp.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
  return config;
}

/* -------------------------------------------------------------------- env */

async function getEnv() {
  const found = findExe(config);
  const exePath = found.exePath;
  const modelDir = config.modelDir || (exePath ? path.join(path.dirname(exePath), 'models', 'h3') : '');
  const models = await checkModels(modelDir);
  const outDir = config.outDir || DEFAULT_CONFIG.outDir;

  let exeStat = null;
  if (exePath) {
    try {
      const st = fs.statSync(exePath);
      exeStat = { size: st.size, mtime: st.mtimeMs };
    } catch {}
  }

  const [outDisk, tmpDisk] = await Promise.all([
    diskFree(fs.existsSync(outDir) ? outDir : WORKSPACE),
    config.tmpDir ? diskFree(config.tmpDir) : Promise.resolve(null),
  ]);

  return {
    exe: { exists: !!exePath, path: exePath, ...exeStat, tried: found.tried },
    models: { ...models, required: models.missingFor?.t2va || [] },
    outDir,
    tmpDir: config.tmpDir,
    disks: { out: outDisk, tmp: tmpDisk },
    system: systemInfo(),
    ffmpeg: findFfmpeg(config.ffmpegPath),
    config: {
      exePath: config.exePath,
      modelDir: config.modelDir,
      outDir,
      tmpDir: config.tmpDir,
      gpu: config.gpu,
      lastMode: config.lastMode,
      engine: config.engine === 'tela' ? 'tela' : 'ncnn',
      telaPath: config.telaPath || '',
      telaCheckpoint: config.telaCheckpoint || '',
    },
    stages: STAGES,
  };
}

/* ------------------------------------------------------------- run manager */

const runs = new Map();
let runOrder = [];
const streams = new Set();
let bootAt = Date.now();

function broadcast(ev) {
  const payload = `data: ${JSON.stringify(ev)}\n\n`;
  for (const res of streams) {
    try {
      res.write(payload);
    } catch {}
  }
}

function persistRuns() {
  const list = runOrder
    .map((id) => runs.get(id))
    .filter((r) => r && !r.demo)
    .slice(0, 60)
    .map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      mode: r.mode,
      prompt: (r.spec?.prompt || '').slice(0, 160),
      spec: r.spec,
      argv: r.argv,
      output: r.output,
      status: r.status,
      durationMs: r.durationMs || 0,
      width: r.spec?.width,
      height: r.spec?.height,
      frames: r.frames,
      steps: r.spec?.steps,
      seed: r.spec?.seed,
      size: r.size || 0,
      error: r.error || '',
      thumb: r.thumb || '',
      preview: r.preview || '',
    }));
  fsp.writeFile(RUNS_FILE, JSON.stringify(list, null, 2), 'utf8').catch(() => {});
}

function loadRuns() {
  try {
    const list = JSON.parse(fs.readFileSync(RUNS_FILE, 'utf8'));
    for (const r of list) {
      runs.set(r.id, { ...r, log: [], finished: true });
      runOrder.push(r.id);
    }
  } catch {}
}

/* --------------------------------------------------------------- downloader */

const MANIFEST = JSON.parse(fs.readFileSync(path.join(HERE, 'lib', 'model-manifest.json'), 'utf8'));
const DL_STATE = path.join(DATA, 'download.json');
let dlWriteAt = 0;
let dlWriteTimer = null;

function persistDownload(snap) {
  if (!downloader.state) return;
  const write = () => {
    dlWriteAt = Date.now();
    const body = {
      status: snap.status,
      targetDir: snap.targetDir,
      set: snap.set,
      source: snap.source,
      startedAt: snap.startedAt,
      finishedAt: snap.finishedAt,
      error: snap.error,
      files: (snap.files || []).map((f) => ({ path: f.path, size: f.size, got: f.got, repo: f.repo || '', rel: f.rel || '' })),
    };
    fsp.writeFile(DL_STATE, JSON.stringify(body, null, 1), 'utf8').catch(() => {});
  };
  if (snap.status === 'done' && snap.targetDir && config.modelDir !== snap.targetDir) {
    saveConfig({ modelDir: snap.targetDir }).catch(() => {});
  }
  if (Date.now() - dlWriteAt > 1500 || ['done', 'error', 'cancelled', 'paused'].includes(snap.status)) {
    write();
  } else if (!dlWriteTimer) {
    dlWriteTimer = setTimeout(() => {
      dlWriteTimer = null;
      write();
    }, 1500);
  }
}

const downloader = new ModelDownloader({
  manifest: MANIFEST,
  onEvent: (snap) => broadcast({ t: 'dl', dl: snap }),
  persist: persistDownload,
  statfs: fsp.statfs,
});
try {
  downloader.restore(JSON.parse(fs.readFileSync(DL_STATE, 'utf8')));
} catch {}

/* -------------------------------------------------- tela downloader (separate) */

// tela 用另一套 INT8 权重，落在它自己的模型根目录，和 ncnn 的互不干扰。
const TELA_MANIFEST = JSON.parse(fs.readFileSync(path.join(HERE, 'lib', 'tela-manifest.json'), 'utf8'));
const TELA_DL_STATE = path.join(DATA, 'tela-download.json');
let telaDlWriteAt = 0;
let telaDlWriteTimer = null;

function telaModelsDir() {
  const cands = [path.join(os.homedir(), '.tela', 'models'), path.join(process.env.LOCALAPPDATA || '', 'tela', 'models')];
  return cands.find((p) => fs.existsSync(p)) || cands[0];
}

function persistTelaDownload(snap) {
  if (!telaDownloader.state) return;
  const write = () => {
    telaDlWriteAt = Date.now();
    const body = {
      status: snap.status,
      targetDir: snap.targetDir,
      set: snap.set,
      source: snap.source,
      startedAt: snap.startedAt,
      finishedAt: snap.finishedAt,
      error: snap.error,
      files: (snap.files || []).map((f) => ({ path: f.path, size: f.size, got: f.got, repo: f.repo || '', rel: f.rel || '' })),
    };
    fsp.writeFile(TELA_DL_STATE, JSON.stringify(body, null, 1), 'utf8').catch(() => {});
  };
  if (Date.now() - telaDlWriteAt > 1500 || ['done', 'error', 'cancelled', 'paused'].includes(snap.status)) {
    write();
  } else if (!telaDlWriteTimer) {
    telaDlWriteTimer = setTimeout(() => {
      telaDlWriteTimer = null;
      write();
    }, 1500);
  }
}

const telaDownloader = new ModelDownloader({
  manifest: TELA_MANIFEST,
  onEvent: (snap) => broadcast({ t: 'telaDl', telaDl: snap }),
  persist: persistTelaDownload,
  statfs: fsp.statfs,
});
try {
  telaDownloader.restore(JSON.parse(fs.readFileSync(TELA_DL_STATE, 'utf8')));
} catch {}

/* --------------------------------------------------------- engine installer */

const ENGINE_ZIP_URL =
  'https://github.com/nihui/h3-ncnn-vulkan/releases/download/20261210/h3-ncnn-vulkan-20261210-windows.zip';
const ENGINE_ZIP_SIZE = 13436180;
let engineJob = { status: 'idle', received: 0, total: ENGINE_ZIP_SIZE, error: '', exePath: '' };

function engineInstallDir() {
  const cands = [path.join(os.homedir(), 'h3-engine'), 'C:\\h3-engine', path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'h3-engine')];
  return cands.find((p) => ASCII_PATH.test(p)) || cands[0];
}

async function installEngine() {
  if (engineJob.status === 'running') return;
  engineJob = { status: 'running', received: 0, total: ENGINE_ZIP_SIZE, error: '', exePath: '' };
  broadcast({ t: 'engine', job: engineJob });
  try {
    const dir = engineInstallDir();
    await fsp.mkdir(dir, { recursive: true });
    const zipPath = path.join(dir, 'h3-ncnn-vulkan-20261210-windows.zip');
    const res = await fetch(ENGINE_ZIP_URL, { redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || ENGINE_ZIP_SIZE;
    engineJob.total = total;
    const ws = fs.createWriteStream(zipPath);
    let last = 0;
    for await (const chunk of res.body) {
      if (!ws.write(chunk)) await new Promise((r) => ws.once('drain', r));
      engineJob.received += chunk.length;
      const now = Date.now();
      if (now - last > 300) {
        last = now;
        broadcast({ t: 'engine', job: engineJob });
      }
    }
    await new Promise((r) => ws.end(r));

    const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
    const ex = await runPowerShell(
      `Expand-Archive -LiteralPath ${q(zipPath)} -DestinationPath ${q(dir)} -Force`,
      180000,
    );
    if (!ex.ok) throw new Error((ex.stderr || '解压失败').slice(0, 300));

    let exe = '';
    const queue = [dir];
    while (queue.length && !exe) {
      const d = queue.pop();
      for (const e of await fsp.readdir(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) queue.push(p);
        else if (e.name.toLowerCase() === 'h3-ncnn-vulkan.exe') exe = p;
      }
    }
    if (!exe) throw new Error('压缩包里没有找到 h3-ncnn-vulkan.exe');
    // 只有当前没有可用引擎时才接管配置，避免把用户已经配好的 exe 覆盖掉。
    const current = config.exePath || (await getEnv()).exe.path;
    if (!current || !fs.existsSync(current)) await saveConfig({ exePath: exe });
    engineJob.status = 'done';
    engineJob.exePath = exe;
    broadcast({ t: 'engine', job: engineJob });
  } catch (err) {
    engineJob.status = 'error';
    engineJob.error = String(err.message || err);
    broadcast({ t: 'engine', job: engineJob });
  }
}

function tsName(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function uniquePath(target) {
  if (!fs.existsSync(target)) return target;
  const ext = path.extname(target);
  const base = target.slice(0, -ext.length || undefined);
  for (let i = 2; i < 999; i += 1) {
    const next = `${base}-${i}${ext}`;
    if (!fs.existsSync(next)) return next;
  }
  return `${base}-${Date.now()}${ext}`;
}

function resolveOutput(spec, outDir, ext) {
  if (spec.outputPath) {
    let abs = path.resolve(spec.outputPath);
    if (ext && path.extname(abs).toLowerCase() !== ext) abs = abs.replace(/\.[^./\\]+$/, '') + ext;
    return { path: abs, auto: false };
  }
  const suffix = String(ext || spec.format || 'mp4').replace(/^\./, '');
  const file = path.join(outDir, `${tsName()}_${spec.mode}_${spec.seed}.${suffix}`);
  return { path: file, auto: true };
}

/* The engine receives argv and paths through the ANSI code page: a non-ASCII
   media path crashes it (0xC0000409), and a non-ASCII output path does too.
   Media is transparently copied into an ASCII staging folder. */
let stageRoot = '';

function isAsciiPath(p) {
  return ASCII_PATH.test(String(p || ''));
}

function stageDir() {
  if (stageRoot) return stageRoot;
  const candidates = [
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'h3-studio', 'stage') : '',
    process.env.TEMP ? path.join(process.env.TEMP, 'h3-studio', 'stage') : '',
    'C:\\h3-studio-stage',
    'D:\\h3-studio-stage',
  ].filter(Boolean);
  for (const dir of candidates) {
    if (!isAsciiPath(dir)) continue;
    try {
      fs.mkdirSync(dir, { recursive: true });
      stageRoot = dir;
      return dir;
    } catch {}
  }
  stageRoot = os.tmpdir();
  return stageRoot;
}

function stageDestFor(p) {
  const st = fs.statSync(p);
  const hash = crypto.createHash('sha1').update(`${p}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 18);
  return path.join(stageDir(), `${hash}${path.extname(p).toLowerCase()}`);
}

async function relink(p, materialize) {
  if (!p || isAsciiPath(p) || !fs.existsSync(p)) return p;
  const dest = stageDestFor(p);
  if (materialize && !fs.existsSync(dest)) await fsp.copyFile(p, dest);
  return dest;
}

async function prepare(rawSpec, opts = {}) {
  const materialize = !!opts.materialize;
  const spec = sanitizeSpec(rawSpec, config);
  const engine = config.engine === 'tela' ? 'tela' : 'ncnn';
  if (!spec.modelDir) {
    spec.modelDir = config.modelDir || (findExe(config).exePath ? path.join(path.dirname(findExe(config).exePath), 'models', 'h3') : '');
  }
  const outDir = config.outDir || DEFAULT_CONFIG.outDir;
  const out = resolveOutput(spec, outDir, engine === 'tela' ? '.mp4' : '');

  if (spec.bake === 'none') {
    spec.outputPath = out.path;
  } else {
    spec.outputPath = '';
  }

  const staged = [];
  const stagedPairs = [];
  const relinkList = async (list) => {
    const next = [];
    for (const p of list) {
      const dest = await relink(p, materialize);
      if (dest !== p) {
        staged.push(p);
        stagedPairs.push([dest, p]);
      }
      next.push(dest);
    }
    return next;
  };

  spec.keyframes = await relinkList(spec.keyframes);
  spec.refImages = await relinkList(spec.refImages);
  spec.refVideos = await relinkList(spec.refVideos);
  spec.refAudios = await relinkList(spec.refAudios);
  if (spec.lastImage) {
    const dest = await relink(spec.lastImage, materialize);
    if (dest !== spec.lastImage) {
      staged.push(spec.lastImage);
      stagedPairs.push([dest, spec.lastImage]);
    }
    spec.lastImage = dest;
  }
  for (const lora of spec.loras) {
    const dest = await relink(lora.path, materialize);
    if (dest !== lora.path) {
      staged.push(lora.path);
      stagedPairs.push([dest, lora.path]);
    }
    lora.path = dest;
  }

  const env = await getEnv();
  const { errors, warnings } = validateSpec(spec, env, { engine });

  if (staged.length) {
    warnings.push(
      `有 ${staged.length} 个素材路径含非 ASCII 字符，已${materialize ? '复制' : '计划复制'}到 ASCII 暂存目录由引擎读取：${stageDir()}`,
    );
  }

  if (spec.bake === 'none') {
    const ext = path.extname(out.path).toLowerCase();
    if (['.webm', '.mkv', '.mp4'].includes(ext)) spec.format = ext.slice(1);
    const files = [
      ...spec.keyframes,
      ...(spec.lastImage ? [spec.lastImage] : []),
      ...spec.refImages,
      ...spec.refVideos,
      ...spec.refAudios,
      ...spec.loras.map((l) => l.path),
    ];
    const stagedOrigin = new Map(stagedPairs);
    for (const f of files) {
      if (!f) continue;
      if (fs.existsSync(f)) continue;
      const origin = stagedOrigin.get(f);
      if (origin && fs.existsSync(origin)) continue;
      errors.push({ field: 'refs', message: `文件不存在：${origin || f}` });
    }
  }

  if (spec.bake !== 'none') {
    if (!spec.modelDir) errors.push({ field: 'modelDir', message: '烘焙调制缓存需要先指定模型目录' });
  }

  let argv;
  let cmd;
  let telaMeta = null;
  if (engine === 'tela') {
    const telaExe = findTela(config.telaPath);
    if (!telaExe) errors.push({ field: 'engine', message: '没找到 tela：装好后在设置里指定 tela.exe，或运行官方安装脚本。' });
    const built = buildTelaArgs(spec, {
      checkpoint: config.telaCheckpoint || '',
      modelsDir: path.join(os.homedir(), '.tela', 'models'),
    });
    warnings.push(...built.warnings);
    telaMeta = built.meta;
    argv = [...built.argv, '-o', out.path];
    cmd = prettyCommand(telaExe || 'tela.exe', argv);
  } else {
    argv = buildArgv(spec);
    cmd = prettyCommand(env.exe.path || 'h3-ncnn-vulkan.exe', argv);
  }

  return { spec, env, engine, argv, cmd, errors, warnings, outPath: out.path, autoOut: out.auto, telaMeta };
}

async function startRun(prepared, opts = {}) {
  const { spec, env, argv, outPath, engine, telaMeta } = prepared;
  const id = 'r' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex');
  const run = {
    id,
    createdAt: Date.now(),
    mode: spec.mode,
    engine,
    spec,
    argv,
    output: spec.bake === 'none' ? outPath : '',
    status: opts.demo ? 'demo' : 'running',
    stage: 'init',
    frames: joinedFrames(spec),
    log: [],
    demo: !!opts.demo,
  };
  runs.set(id, run);
  runOrder.unshift(id);
  broadcast({ t: 'run', run: publicRun(run) });

  if (opts.demo) {
    runDemo(run);
    return run;
  }

  if (spec.bake === 'none') {
    await fsp.mkdir(path.dirname(outPath), { recursive: true }).catch(() => {});
  }

  const spawnEnv = { ...process.env };
  if (spec.tmpDir) spawnEnv.H3_WEIGHT_TMPDIR = spec.tmpDir;
  // tela 默认拒绝覆盖同名文件，这里让它按我们给的路径直写。
  spawnEnv.TELA_OVERWRITE = '1';

  const isTela = engine === 'tela';
  const exePath = isTela ? findTela(config.telaPath) : env.exe.path;

  let child;
  try {
    child = spawn(exePath, argv, {
      cwd: isTela ? path.dirname(exePath) : path.dirname(env.exe.path),
      windowsHide: true,
      env: spawnEnv,
    });
  } catch (err) {
    run.status = 'failed';
    run.error = String(err.message || err);
    broadcast({ t: 'exit', run: publicRun(run), error: run.error });
    return run;
  }
  run.child = child;
  run.tracker = isTela
    ? createTelaTracker({
        width: spec.width,
        height: spec.height,
        steps: telaMeta?.steps || spec.steps,
      })
    : createTracker();
  run.startedAt = Date.now();

  if (isTela) {
    // tela 只报里程碑，DiT 阶段靠估时插值推动百分比。
    run.tickTimer = setInterval(() => {
      if (run.finished || !run.tracker) return;
      for (const e of run.tracker.tick()) broadcast({ t: e.t, runId: id, ...e });
    }, 1000);
  }

  const logStream = fs.createWriteStream(path.join(DATA, `run-${id}.log`), { flags: 'a' });

  const feed = (stream) => {
    let buf = '';
    stream.on('data', (chunk) => {
      buf += DECODER.decode(chunk, { stream: true });
      if (buf.length > 1024 * 1024) buf = buf.slice(-512 * 1024);
      let m;
      // Handle both \r (in-place progress) and \n line endings.
      while ((m = buf.match(/\r\n|\n|\r/))) {
        const line = buf.slice(0, m.index);
        buf = buf.slice(m.index + m[0].length);
        if (line.trim()) handleLine(run, line, logStream);
      }
    });
  };
  feed(child.stdout);
  feed(child.stderr);

  const fin = (code, signal) => {
    if (run.finished) return;
    run.finished = true;
    run.durationMs = Date.now() - (run.startedAt || run.createdAt);
    const cancelled = run.cancelling;
    if (run.status === 'running') {
      run.status = cancelled ? 'cancelled' : code === 0 ? 'done' : 'failed';
    }
    if (run.status === 'done') {
      // A successful run still fails when the writer produced no file.
      if (spec.bake === 'none' && !spec.estimate && !fs.existsSync(outPath)) {
        run.status = 'failed';
        run.error = '进程结束但未生成输出文件，请查看日志。';
      }
    }
    if (run.status === 'failed' && run.log.length === 0) {
      if (code === 3221226505) {
        run.error = '引擎异常退出（0xC0000409）。这类崩溃几乎都由含中文或非 ASCII 字符的路径触发，请检查输出与素材路径。';
      } else {
        run.error = `引擎没有输出任何内容就退出了（代码 ${code ?? '未知'}）。`;
      }
    }
    const t = run.tracker?.finish(run.status === 'done');
    if (t) broadcast({ t: 'pct', runId: id, value: t.value });
    if (run.output && fs.existsSync(run.output)) {
      try {
        run.size = fs.statSync(run.output).size;
      } catch {}
    }
  if (run.status === 'done' && run.output) {
      makeThumb(run.output).then((thumb) => {
        if (thumb) {
          run.thumb = thumb;
          broadcast({ t: 'thumb', runId: id, thumb });
          persistRuns();
        }
      });
      // MP4 浏览器能直接播，不需要再压一份预览。
      if (!/\.mp4$/i.test(run.output)) makePreview(run.output).then((preview) => {
        if (preview) {
          run.preview = preview;
          broadcast({ t: 'preview', runId: id, preview });
          persistRuns();
        }
      });
    }
    logStream.end();
    if (run.tickTimer) {
      clearInterval(run.tickTimer);
      run.tickTimer = null;
    }
    broadcast({
      t: 'exit',
      runId: id,
      run: publicRun(run),
      code: code ?? null,
      signal: signal ?? null,
    });
    persistRuns();
    setTimeout(() => {
      // keep the child reference out of memory after settling
      run.child = null;
    }, 1000);
  };

  child.on('close', fin);
  child.on('error', (err) => {
    run.error = String(err.message || err);
    fin(1, null);
  });

  return run;
}

function handleLine(run, line, logStream) {
  // tela 的输出每行都有信息量，原样进日志面板；ncnn 的进度行仍交给 monitor 折叠。
  if (run.engine === 'tela') {
    const entry = { line: line.slice(0, 400), cls: /error|failed|cannot|not found/i.test(line) ? 'err' : '' };
    run.log.push(entry);
    if (run.log.length > 3000) run.log.shift();
    broadcast({ t: 'log', runId: run.id, ...entry });
    logStream?.write(line + '\n');
  }
  const events = run.tracker.onLine(line);
  let logged = false;
  for (const ev of events) {
    if (ev.t === 'log') {
      logged = true;
      const entry = { line: ev.line, cls: ev.cls || '' };
      run.log.push(entry);
      if (run.log.length > 3000) run.log.shift();
      broadcast({ t: 'log', runId: run.id, ...entry });
    } else if (ev.t === 'stage') {
      run.stage = ev.id;
      broadcast({ t: 'stage', runId: run.id, id: ev.id });
    } else if (ev.t === 'pct') {
      broadcast({ t: 'pct', runId: run.id, value: ev.value });
    } else if (ev.t === 'progress') {
      broadcast({ t: 'progress', runId: run.id, stage: ev.stage, cur: ev.cur, total: ev.total, sec: ev.sec });
    } else if (ev.t === 'detail') {
      broadcast({ t: 'detail', runId: run.id, text: ev.text });
    }
  }
  if (!logged && /^DiT |^video VAE |^loading |^prompt|^canvas/.test(line)) {
    // Progress/echo lines are folded into the monitor, but still written to disk.
    logStream?.write(line + '\n');
    return;
  }
  if (logged) logStream?.write(line + '\n');
}

function publicRun(run) {
  return {
    id: run.id,
    createdAt: run.createdAt,
    mode: run.mode,
    engine: run.engine || 'ncnn',
    prompt: run.spec?.prompt || '',
    spec: run.spec,
    argv: run.argv,
    output: run.output,
    status: run.status,
    durationMs: run.durationMs || 0,
    frames: run.frames,
    width: run.spec?.width,
    height: run.spec?.height,
    steps: run.spec?.steps,
    seed: run.spec?.seed,
    size: run.size || 0,
    thumb: run.thumb || '',
    preview: run.preview || '',
    error: run.error || '',
    demo: !!run.demo,
    live: !run.finished && (run.status === 'running' || run.status === 'demo'),
    log: run.log.slice(-400),
  };
}

async function runDemo(run) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const emit = (ev) => {
    if (run.cancelling) throw new Error('cancelled');
    broadcast({ t: ev.t, runId: run.id, ...ev });
  };
  const stage = async (id, label, weight) => {
    emit({ t: 'stage', id });
    const lines = [
      { line: `[演示] ${label}`, cls: '' },
      { line: `[演示] 这里会显示引擎的真实输出，正式运行时替换为 h3-ncnn-vulkan 的日志。`, cls: '' },
    ];
    for (const l of lines) emit({ t: 'log', ...l });
  };
  const started = Date.now();
  run.startedAt = started;
  try {
    await stage('init', '初始化引擎 · Vulkan 设备', 2);
    emit({ t: 'detail', text: '演示模式：不加载模型、不生成文件' });
    await sleep(900);

    await stage('text', '文本编码', 4);
    await sleep(1100);
    await stage('cond', '参考条件编码', 3);
    await sleep(700);
    await stage('bank', '调制银行', 5);
    emit({ t: 'detail', text: '演示模式：使用便携 BF16 调制银行' });
    await sleep(900);

    await stage('dit', 'DiT 采样', 70);
    const total = Math.min(49, Number(run.spec?.steps || 50) - 1 || 49);
    for (let i = 1; i <= total; i += 1) {
      await sleep(140);
      emit({ t: 'progress', stage: 'dit', cur: i, total, sec: 0.14 });
      emit({ t: 'pct', value: 14 + (i / total) * 70 });
    }

    await stage('video', '视频 VAE 解码', 11);
    for (let i = 1; i <= 8; i += 1) {
      await sleep(150);
      emit({ t: 'progress', stage: 'video', cur: i, total: 8 });
      emit({ t: 'pct', value: 84 + (i / 8) * 11 });
    }
    await stage('audio', '音频 VAE', 3);
    await sleep(500);
    await stage('mux', '封装输出', 2);
    await sleep(500);

    run.finished = true;
    run.durationMs = Date.now() - started;
    run.status = 'demo';
    emit({ t: 'log', line: '[演示] 完成。安装模型后即可生成真实视频。', cls: '' });
    emit({ t: 'pct', value: 100 });
    broadcast({ t: 'exit', runId: run.id, run: publicRun(run), code: 0 });
  } catch {
    run.finished = true;
    run.status = 'cancelled';
    broadcast({ t: 'exit', runId: run.id, run: publicRun(run), code: null });
  }
}

/* ------------------------------------------------------------------ thumbs */

const thumbJobs = new Map();

async function makeThumb(file) {
  if (!file || !fs.existsSync(file)) return '';
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    return '';
  }
  const key = crypto.createHash('sha1').update(`${file}:${st.size}:${st.mtimeMs}`).digest('hex').slice(0, 16);
  const out = path.join(THUMBS, `${key}.jpg`);
  if (fs.existsSync(out)) return `/api/thumb?id=${key}`;
  if (thumbJobs.has(key)) return thumbJobs.get(key);
  const job = new Promise((resolve) => {
    const ff = findFfmpeg(config.ffmpegPath);
    const attempt = (ss, cb) =>
      execFile(
        ff,
        ['-y', '-v', 'error', ...(ss !== null ? ['-ss', String(ss)] : []), '-i', file, '-frames:v', '1', '-vf', 'scale=760:-2', '-q:v', '4', out],
        { windowsHide: true, timeout: 60000 },
        (err) => cb(!err && fs.existsSync(out)),
      );
    attempt(0.6, (ok) => {
      if (ok) return resolve(`/api/thumb?id=${key}`);
      attempt(null, (ok2) => resolve(ok2 ? `/api/thumb?id=${key}` : ''));
    });
  });
  thumbJobs.set(key, job);
  const res = await job;
  if (!res) thumbJobs.delete(key);
  return res;
}

/* ------------------------------------------------------- preview (webm 预览) */

// MKV 是无损母版，但浏览器放不了 Matroska；跑完顺手压一份小 webm 用于内嵌预览，
// 只编码一次（几秒到几十秒），比让引擎重跑一遍便宜得多。
const previewJobs = new Map();
const PREVIEWS = path.join(DATA, 'previews');

function previewPathFor(master) {
  let st = { size: 0, mtimeMs: 0 };
  try {
    st = fs.statSync(master);
  } catch {}
  const key = crypto
    .createHash('sha1')
    .update(`${path.resolve(master)}:${st.size}:${st.mtimeMs}`)
    .digest('hex')
    .slice(0, 20);
  fs.mkdirSync(PREVIEWS, { recursive: true });
  return path.join(PREVIEWS, `${key}.webm`);
}

async function makePreview(master) {
  if (!master || !fs.existsSync(master)) return '';
  if (!/\.(mkv|webm|mov|mp4)$/i.test(master)) return '';
  if (/\.preview\.webm$/i.test(master)) return '';
  // 本身就是 webm 的成品浏览器能直接播，不需要再压一遍。
  if (/\.webm$/i.test(master)) return '';
  let out = previewPathFor(master);
  try {
    if (fs.existsSync(out) && fs.statSync(out).size > 0) return out;
  } catch {}
  if (previewJobs.has(out)) return previewJobs.get(out);
  const job = new Promise((resolve) => {
    const ff = findFfmpeg(config.ffmpegPath);
    const args = [
      '-y', '-v', 'error',
      '-i', master,
      '-c:v', 'libvpx-vp9', '-crf', '36', '-b:v', '0',
      '-deadline', 'realtime', '-cpu-used', '6', '-row-mt', '1',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'libopus', '-b:a', '96k', '-ac', '2',
      out,
    ];
    execFile(ff, args, { windowsHide: true, timeout: 20 * 60 * 1000 }, (err) => {
      let ok = false;
      try {
        ok = !err && fs.existsSync(out) && fs.statSync(out).size > 0;
      } catch {
        ok = false;
      }
      if (!ok) {
        fs.rm(out, { force: true }, () => {});
        out = '';
      }
      resolve(ok ? out : '');
    });
  });
  previewJobs.set(out, job);
  const res = await job;
  if (!res) previewJobs.delete(out);
  return res;
}

/* -------------------------------------------------------------------- HTTP */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mp4': 'video/mp4',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.ico': 'image/x-icon',
};

const MEDIA_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.webm', '.mkv', '.mp4', '.wav', '.mp3', '.ogg', '.flac', '.m4a']);

function json(res, code, data) {
  const body = JSON.stringify(data);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req, limit = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, urlPath) {
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC)) return json(res, 403, { error: 'forbidden' });
  fs.readFile(file, (err, buf) => {
    if (err) return json(res, 404, { error: 'not found' });
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(buf);
  });
}

function serveMedia(req, res, file, opts = {}) {
  if (!file) return json(res, 400, { error: 'missing path' });
  const abs = path.resolve(file);
  if (!MEDIA_EXT.has(path.extname(abs).toLowerCase())) return json(res, 403, { error: 'unsupported media type' });
  let st;
  try {
    st = fs.statSync(abs);
    if (!st.isFile()) throw new Error('not a file');
  } catch {
    return json(res, 404, { error: 'not found' });
  }
  const type = MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream';
  const disposition = opts.download
    ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(abs))}` }
    : {};
  const range = req.headers.range;
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? Number(m[1]) : 0;
    let end = m && m[2] ? Number(m[2]) : st.size - 1;
    if (start >= st.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
      return res.end();
    }
    end = Math.min(end, st.size - 1);
    res.writeHead(206, {
      'Content-Type': type,
      'Content-Length': end - start + 1,
      'Content-Range': `bytes ${start}-${end}/${st.size}`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      ...disposition,
    });
    fs.createReadStream(abs, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': st.size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
    ...disposition,
  });
  fs.createReadStream(abs).pipe(res);
}

const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
const VIDEO_EXT = ['.webm', '.mkv', '.mp4'];
const AUDIO_EXT = ['.wav', '.mp3', '.ogg', '.flac', '.m4a'];

function kindAllows(kind, ext) {
  if (kind === 'image') return IMAGE_EXT.includes(ext);
  if (kind === 'video') return VIDEO_EXT.includes(ext);
  if (kind === 'audio') return AUDIO_EXT.includes(ext);
  if (kind === 'media') return IMAGE_EXT.includes(ext) || VIDEO_EXT.includes(ext) || AUDIO_EXT.includes(ext);
  return true;
}

async function listDir(dir, kind = 'any', limit = 600) {
  const entries = [];
  const items = await fsp.readdir(dir, { withFileTypes: true });
  for (const it of items) {
    const full = path.join(dir, it.name);
    if (it.isDirectory()) {
      entries.push({ name: it.name, path: full, dir: true });
    } else {
      const ext = path.extname(it.name).toLowerCase();
      if (!kindAllows(kind, ext)) continue;
      let size = 0;
      let mtime = 0;
      try {
        const st = await fsp.stat(full);
        size = st.size;
        mtime = st.mtimeMs;
      } catch {}
      entries.push({ name: it.name, path: full, dir: false, ext, size, mtime });
    }
  }
  entries.sort((a, b) => {
    if (a.dir !== b.dir) return a.dir ? -1 : 1;
    return a.name.localeCompare(b.name, 'zh-CN', { numeric: true });
  });
  return entries.slice(0, limit);
}

function roots() {
  const list = [];
  const add = (name, p) => {
    if (p && fs.existsSync(p) && !list.some((x) => x.path === p)) list.push({ name, path: p });
  };
  add('输出目录', config.outDir);
  add('工作区', WORKSPACE);
  add('下载', path.join(os.homedir(), 'Downloads'));
  add('桌面', path.join(os.homedir(), 'Desktop'));
  add('图片', path.join(os.homedir(), 'Pictures'));
  add('视频', path.join(os.homedir(), 'Videos'));
  add('用户目录', os.homedir());
  for (const d of ['C:', 'D:', 'E:', 'F:', 'G:']) add(d, d + '\\');
  return list;
}

const PS_PRELUDE = `
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$owner = New-Object System.Windows.Forms.Form
$owner.Text = 'H3 Studio'
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$owner.Size = New-Object System.Drawing.Size(1,1)
$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$owner.Opacity = 0.01
$owner.Show()
`;

const FILTERS = {
  image: '图片|*.png;*.jpg;*.jpeg;*.webp;*.gif|所有文件|*.*',
  video: '视频|*.webm;*.mkv;*.mp4|所有文件|*.*',
  audio: '音频|*.wav;*.mp3;*.ogg;*.flac;*.m4a|所有文件|*.*',
  media: '媒体|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.webm;*.mkv;*.mp4;*.wav;*.mp3;*.flac|所有文件|*.*',
  lora: 'LoRA 适配器|*.safetensors|所有文件|*.*',
  any: '所有文件|*.*',
};

async function pickNative(body) {
  const kind = body.kind === 'dir' ? 'dir' : body.kind === 'save' ? 'save' : 'file';
  const filter = FILTERS[body.filter] || FILTERS.any;
  const start = body.startPath && fs.existsSync(body.startPath) ? body.startPath : '';
  const esc = (s) => String(s || '').replace(/'/g, "''");
  let script = PS_PRELUDE;
  if (kind === 'dir') {
    script += `
$d = New-Object System.Windows.Forms.FolderBrowserDialog
$d.Description = '选择目录'
${start ? `$d.SelectedPath = '${esc(start)}'` : ''}
if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { $d.SelectedPath }
`;
  } else if (kind === 'save') {
    script += `
$d = New-Object System.Windows.Forms.SaveFileDialog
$d.Filter = '${filter}'
$d.OverwritePrompt = $true
$d.FileName = '${esc(body.saveName || 'output.webm')}'
${start ? `$d.InitialDirectory = '${esc(start)}'` : ''}
if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { $d.FileName }
`;
  } else {
    script += `
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Filter = '${filter}'
$d.Multiselect = $${body.multiple ? 'true' : 'false'}
${start ? `$d.InitialDirectory = '${esc(start)}'` : ''}
if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { $d.FileNames | ForEach-Object { $_ } }
`;
  }
  script += `\n$owner.Close()\n`;

  const r = await runPowerShell(script, 600000);
  const files = r.stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && /^[A-Za-z]:\\|^\\\\/.test(s));
  return { ok: true, files };
}

/* ------------------------------------------------------------------ routes */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  try {
    if (p === '/api/state' && req.method === 'GET') {
      const env = await getEnv();
      env.engine = config.engine === 'tela' ? 'tela' : 'ncnn';
      env.tela = { path: findTela(config.telaPath), checkpoint: config.telaCheckpoint || '' };
      return json(res, 200, {
        env,
        modes: MODES,
        limits: LIMITS,
        stages: STAGES,
        runs: runOrder
          .map((id) => publicRun(runs.get(id)))
          .filter((r) => r && !r.demo)
          .slice(0, 24),
      });
    }

    if (p === '/api/check' && req.method === 'POST') {
      const env = await getEnv();
      return json(res, 200, { env });
    }

    if (p === '/api/config' && req.method === 'POST') {
      const body = await readBody(req);
      const patch = {};
      for (const key of ['exePath', 'modelDir', 'outDir', 'tmpDir', 'ffmpegPath', 'downloadDir', 'telaPath', 'telaCheckpoint']) {
        if (typeof body[key] === 'string') patch[key] = body[key].trim();
      }
      if (body.engine === 'ncnn' || body.engine === 'tela') patch.engine = body.engine;
      if (body.gpu === null || Number.isInteger(body.gpu)) patch.gpu = body.gpu;
      const saved = await saveConfig(patch);
      const env = await getEnv();
      return json(res, 200, { config: saved, env });
    }

    if (p === '/api/tela/doctor' && req.method === 'GET') {
      const exe = findTela(config.telaPath);
      if (!exe) return json(res, 200, { ok: false, exe: '', error: '没有找到 tela.exe', text: '' });
      const r = await runPowerShell(`& '${exe.replace(/'/g, "''")}' doctor`, 60000);
      const text = `${r.stdout || ''}${r.stderr ? '\n' + r.stderr : ''}`.trim();
      const gpu = /gpu\s+(.+?)\s{2,}/.exec(text)?.[1] || /gpu\s+(.+)$/m.exec(text)?.[1] || '';
      const supported = /supported/i.test(text) && !/not supported/i.test(text);
      return json(res, 200, { ok: r.ok, exe, gpu: gpu.trim(), supported, text: text.slice(0, 4000) });
    }

    if (p === '/api/loras' && req.method === 'GET') {
      const modelsDir = config.modelDir || (await getEnv()).models.dir || '';
      const loraDir = modelsDir ? path.join(modelsDir, 'loras') : '';
      const items = [];
      const walk = async (dir, depth) => {
        let entries = [];
        try {
          entries = await fsp.readdir(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const e of entries) {
          const full = path.join(dir, e.name);
          if (e.isDirectory()) {
            if (depth < 3) await walk(full, depth + 1);
            continue;
          }
          if (!/\.(safetensors|pt|bin|ckpt)$/i.test(e.name)) continue;
          let size = 0;
          try {
            size = (await fsp.stat(full)).size;
          } catch {}
          const bucket = path.basename(path.dirname(full));
          const m = `${bucket} ${e.name}`.match(/(\d+)\s*step/i);
          items.push({
            path: full,
            name: e.name,
            dir: bucket,
            size,
            steps: m ? Number(m[1]) : null,
            pih3: /pi[-_]?h3/i.test(bucket) || /pi[-_]?h3/i.test(e.name),
          });
        }
      };
      if (loraDir) await walk(loraDir, 0);
      items.sort((a, b) => (a.steps || 99) - (b.steps || 99) || a.path.localeCompare(b.path));
      return json(res, 200, { dir: loraDir, exists: !!loraDir && fs.existsSync(loraDir), items });
    }

    if (p === '/api/models' && req.method === 'GET') {
      const dir = (url.searchParams.get('dir') || config.downloadDir || DEFAULT_CONFIG.downloadDir || '').trim();
      let space = null;
      let exists = false;
      if (dir) {
        exists = fs.existsSync(dir);
        space = await diskFree(exists ? dir : path.dirname(dir) || dir);
      }
      return json(res, 200, {
        dir,
        exists,
        ascii: ASCII_PATH.test(dir),
        free: space?.free ?? null,
        total: space?.total ?? null,
        defaultDir: config.downloadDir || DEFAULT_CONFIG.downloadDir,
        repo: MANIFEST.repo,
        generatedAt: MANIFEST.generatedAt,
        sets: MANIFEST.totals,
        groups: MANIFEST.groups,
        files: MANIFEST.files.length,
        dl: downloader.snapshot(),
      });
    }

    if (p === '/api/models/start' && req.method === 'POST') {
      const body = await readBody(req);
      const dir = String(body.dir || '').trim();
      if (!dir) return json(res, 400, { error: '请选择安装目录' });
      if (!path.isAbsolute(dir)) return json(res, 400, { error: '安装目录需要是绝对路径' });
      if (!ASCII_PATH.test(dir)) return json(res, 400, { error: '安装目录必须是纯英文路径（引擎只认 ANSI 路径）' });
      try {
        await saveConfig({ downloadDir: dir });
        const snap = await downloader.start({
          targetDir: path.resolve(dir),
          set: body.set || 't2va',
          source: body.source || 'auto',
        });
        return json(res, 200, { dl: snap });
      } catch (err) {
        return json(res, 400, { error: String(err.message || err), dl: downloader.snapshot() });
      }
    }

    if (p === '/api/models/pause' && req.method === 'POST') return json(res, 200, { dl: downloader.pause() });
    if (p === '/api/models/resume' && req.method === 'POST') return json(res, 200, { dl: await downloader.resume() });
    if (p === '/api/models/stop' && req.method === 'POST') return json(res, 200, { dl: downloader.stop() });
    if (p === '/api/models/reset' && req.method === 'POST') {
      const snap = downloader.snapshot();
      if (snap.status === 'running') {
        return json(res, 409, { error: '先暂停或停止当前下载' });
      }
      downloader.state = null;
      clearTimeout(dlWriteTimer);
      dlWriteTimer = null;
      fsp.rm(DL_STATE, { force: true }).catch(() => {});
      return json(res, 200, { dl: downloader.snapshot() });
    }

    /* ---- tela weights: 独立目录、独立清单、独立状态 ---- */

    if (p === '/api/tela-models' && req.method === 'GET') {
      const dir = telaModelsDir();
      const space = await diskFree(fs.existsSync(dir) ? dir : path.dirname(dir));
      return json(res, 200, {
        dir,
        exists: fs.existsSync(dir),
        free: space?.free ?? null,
        total: space?.total ?? null,
        sets: TELA_MANIFEST.totals,
        groups: TELA_MANIFEST.groups,
        files: TELA_MANIFEST.files.length,
        dl: telaDownloader.snapshot(),
        tela: { path: findTela(config.telaPath) },
      });
    }

    if (p === '/api/tela-models/start' && req.method === 'POST') {
      const body = await readBody(req);
      try {
        const snap = await telaDownloader.start({
          targetDir: path.resolve(String(body.dir || '').trim() || telaModelsDir()),
          set: body.set || 'video',
          source: body.source || 'modelscope',
        });
        return json(res, 200, { dl: snap });
      } catch (err) {
        return json(res, 400, { error: String(err.message || err), dl: telaDownloader.snapshot() });
      }
    }

    if (p === '/api/tela-models/pause' && req.method === 'POST') return json(res, 200, { dl: telaDownloader.pause() });
    if (p === '/api/tela-models/resume' && req.method === 'POST') return json(res, 200, { dl: await telaDownloader.resume() });
    if (p === '/api/tela-models/stop' && req.method === 'POST') return json(res, 200, { dl: telaDownloader.stop() });
    if (p === '/api/tela-models/reset' && req.method === 'POST') {
      if (telaDownloader.snapshot().status === 'running') return json(res, 409, { error: '先暂停或停止当前下载' });
      telaDownloader.state = null;
      clearTimeout(telaDlWriteTimer);
      telaDlWriteTimer = null;
      fsp.rm(TELA_DL_STATE, { force: true }).catch(() => {});
      return json(res, 200, { dl: telaDownloader.snapshot() });
    }

    if (p === '/api/engine/install' && req.method === 'POST') {
      if (engineJob.status === 'running') return json(res, 409, { error: '引擎下载已在进行', job: engineJob });
      installEngine();
      return json(res, 200, { job: engineJob });
    }

    if (p === '/api/engine/status' && req.method === 'GET') {
      return json(res, 200, { job: engineJob });
    }

    if (p === '/api/probe' && req.method === 'POST') {
      const b = await readBody(req);
      const exe = b.exePath || (await getEnv()).exe.path;
      const probe = await probeGpu(exe);
      return json(res, 200, { probe });
    }

    if (p === '/api/preview' && req.method === 'POST') {
      const body = await readBody(req);
      const prepared = await prepare(body.spec || body, { materialize: false });
      return json(res, 200, {
        argv: prepared.argv,
        cmd: prepared.cmd,
        errors: prepared.errors,
        warnings: prepared.warnings,
        spec: prepared.spec,
        outPath: prepared.outPath,
        joinedFrames: joinedFrames(prepared.spec),
        segments: prepared.spec.mode === 'fl2va' ? segmentCount(prepared.spec.keyframes) : 1,
      });
    }

    if (p === '/api/run' && req.method === 'POST') {
      const body = await readBody(req);
      if (runs.size && runOrder.length) {
        const active = runOrder.map((id) => runs.get(id)).find((r) => r && r.status === 'running');
        if (active) return json(res, 409, { error: '已有一个任务在运行', runId: active.id });
      }
      const prepared = await prepare(body.spec || body, { materialize: true });
      if (prepared.errors.length) return json(res, 400, { error: prepared.errors[0].message, errors: prepared.errors });
      const run = await startRun(prepared, { demo: !!body.demo });
      return json(res, 200, { run: publicRun(run), argv: prepared.argv, cmd: prepared.cmd, outPath: prepared.outPath });
    }

    if (p === '/api/preview-webm' && req.method === 'POST') {
      const body = await readBody(req);
      const run = runs.get(String(body.id || ''));
      const file = run?.output || String(body.path || '');
      if (!file || !fs.existsSync(file)) return json(res, 404, { error: '找不到源文件' });
      const preview = await makePreview(file);
      if (!preview) return json(res, 500, { error: '生成预览失败（检查 ffmpeg 与磁盘空间）' });
      if (run) {
        run.preview = preview;
        persistRuns();
      }
      return json(res, 200, { preview });
    }

    if (p.startsWith('/api/run/') && p.endsWith('/cancel') && req.method === 'POST') {
      const id = p.split('/')[3];
      const run = runs.get(id);
      if (!run) return json(res, 404, { error: 'run not found' });
      run.cancelling = true;
      if (run.child) {
        const child = run.child;
        try {
          child.kill();
        } catch {}
        setTimeout(() => {
          if (run.status === 'running' && child.pid) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
        }, 2500);
      }
      return json(res, 200, { ok: true });
    }

    if (p === '/api/stream' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write(`retry: 2000\n\n`);
      streams.add(res);
      const active = runOrder
        .map((id) => runs.get(id))
        .find((r) => r && !r.finished && (r.status === 'running' || r.status === 'demo'));
      if (active) res.write(`data: ${JSON.stringify({ t: 'run', run: publicRun(active) })}\n\n`);
      const ping = setInterval(() => {
        try {
          res.write(`: ping\n\n`);
        } catch {}
      }, 15000);
      req.on('close', () => {
        clearInterval(ping);
        streams.delete(res);
      });
      return;
    }

    if (p === '/api/runs' && req.method === 'GET') {
      const list = runOrder
        .map((id) => publicRun(runs.get(id)))
        .filter((r) => r && !r.demo);
      return json(res, 200, { runs: list });
    }

    if (p === '/api/media' && req.method === 'GET') {
      return serveMedia(req, res, url.searchParams.get('path'), {
        download: url.searchParams.get('download') === '1',
      });
    }

    if (p === '/api/thumb' && req.method === 'GET') {
      const id = url.searchParams.get('id');
      const target = url.searchParams.get('path');
      let file = '';
      if (id) file = path.join(THUMBS, `${id.replace(/[^a-f0-9]/gi, '')}.jpg`);
      else if (target) {
        const t = await makeThumb(target);
        if (t) {
          const q = new URL(t, 'http://localhost');
          file = path.join(THUMBS, `${q.searchParams.get('id')}.jpg`);
        }
      }
      if (!file || !fs.existsSync(file)) return json(res, 404, { error: 'no thumb' });
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' });
      return fs.createReadStream(file).pipe(res);
    }

    if (p === '/api/fs' && req.method === 'GET') {
      const raw = url.searchParams.get('path') || '';
      const kind = url.searchParams.get('kind') || 'any';
      if (!raw) {
        return json(res, 200, { path: '', parent: null, roots: roots(), entries: roots().map((r) => ({ ...r, dir: true })) });
      }
      const dir = path.resolve(raw);
      let st;
      try {
        st = fs.statSync(dir);
      } catch {
        return json(res, 404, { error: '目录不存在' });
      }
      if (!st.isDirectory()) return json(res, 400, { error: '不是目录' });
      const parent = path.dirname(dir);
      const entries = await listDir(dir, kind);
      return json(res, 200, { path: dir, parent: parent === dir ? null : parent, roots: roots(), entries });
    }

    if (p === '/api/pick' && req.method === 'POST') {
      const body = await readBody(req);
      const result = await pickNative(body);
      return json(res, 200, result);
    }

    if (p === '/api/reveal' && req.method === 'POST') {
      const body = await readBody(req);
      const target = body.path;
      if (!target || !fs.existsSync(target)) return json(res, 400, { error: '路径不存在' });
      const st = fs.statSync(target);
      if (st.isDirectory()) spawn('explorer.exe', [target], { windowsHide: true, detached: true }).unref();
      else spawn('explorer.exe', [`/select,${target}`], { windowsHide: true, detached: true }).unref();
      return json(res, 200, { ok: true });
    }

    if (p === '/api/open' && req.method === 'POST') {
      const body = await readBody(req);
      const target = body.path;
      if (!target || !fs.existsSync(target)) return json(res, 400, { error: '路径不存在' });
      const script = `Start-Process -FilePath '${String(target).replace(/'/g, "''")}'`;
      runPowerShell(script, 20000);
      return json(res, 200, { ok: true });
    }

    if (p.startsWith('/api/')) return json(res, 404, { error: 'unknown api' });

    if (req.method === 'GET') return serveStatic(req, res, p);
    return json(res, 405, { error: 'method not allowed' });
  } catch (err) {
    if (!res.headersSent) json(res, 500, { error: String(err.message || err) });
    else res.end();
  }
});

loadRuns();

const PORT_START = Number(process.env.H3_PORT || 7860);

function listen(port, attempt = 0) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attempt < 8) {
      listen(port + 1, attempt + 1);
    } else {
      console.error(err);
      process.exit(1);
    }
  });
  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}`;
    console.log(
      `\n  H3 Studio  ${url}\n  工作区 ${WORKSPACE}\n  首次使用请在右上角「设置」里指定模型目录。\n` +
        `  作者 K哥讲AI（B 站同名） · 微信 qformatq\n`,
    );
    fs.writeFileSync(path.join(DATA, 'port.txt'), String(port));
    if (process.argv.includes('--open')) openAppWindow(url);
  });
}

// 取桌面可用区域（扣掉任务栏），用来把窗口摆在屏幕正中。
async function desktopArea() {
  try {
    const r = await runPowerShell(
      'Add-Type -AssemblyName System.Windows.Forms; $a=[System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; "$($a.X),$($a.Y),$($a.Width),$($a.Height)"',
      8000,
    );
    const m = /(-?\d+),(-?\d+),(\d+),(\d+)/.exec(r.stdout || '');
    if (m) return { x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]) };
  } catch {}
  return null;
}

// 窗口占屏幕可用区域的比例，按分辨率自适应，不写死具体像素。
// 2048×1104 的桌面上约等于 1568×861。
const WIN_WIDTH_RATIO = 0.765;
const WIN_HEIGHT_RATIO = 0.78;

function appWindowBox(area) {
  const aw = area ? area.w : 1920;
  const ah = area ? area.h : 1040;
  const w = Math.max(1100, Math.min(1920, Math.round(aw * WIN_WIDTH_RATIO)));
  const h = Math.max(700, Math.min(1040, Math.round(ah * WIN_HEIGHT_RATIO)));
  const ox = area ? area.x : 0;
  const oy = area ? area.y : 0;
  return {
    w,
    h,
    x: ox + Math.round((aw - w) / 2),
    y: oy + Math.round((ah - h) / 2),
  };
}

async function openAppWindow(url) {
  const edges = [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ];
  const browser = edges.find((p) => fs.existsSync(p));
  if (browser) {
    const box = appWindowBox(await desktopArea());
    // 独立的浏览器配置：既不打扰用户平时用的浏览器，也保证窗口尺寸/位置参数一定生效。
    const profile = path.join(DATA, 'browser-profile');
    await fsp.mkdir(path.join(profile, 'Default'), { recursive: true }).catch(() => {});
    // 浏览器退出时会把窗口位置写回配置，下次就会盖掉 --window-*；这里先清掉，保证每次都是居中默认尺寸。
    try {
      const prefs = path.join(profile, 'Default', 'Preferences');
      const j = JSON.parse(await fsp.readFile(prefs, 'utf8'));
      if (j?.browser?.app_window_placement) {
        delete j.browser.app_window_placement;
        await fsp.writeFile(prefs, JSON.stringify(j), 'utf8');
      }
    } catch {}
    // 已经有一个用这份专用配置在跑的浏览器时，新窗口会继承旧尺寸、忽略 --window-size；
    // 先关掉它（只针对本应用的 profile，不碰用户平时的浏览器），再冷启动。
    await runPowerShell(
      `Get-CimInstance Win32_Process -Filter "Name='msedge.exe' or Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*browser-profile*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
      8000,
    ).catch(() => {});
    spawn(
      browser,
      [
        `--app=${url}`,
        `--user-data-dir=${profile}`,
        `--window-size=${box.w},${box.h}`,
        `--window-position=${box.x},${box.y}`,
        '--no-first-run',
        '--no-default-browser-check',
      ],
      {
      windowsHide: false,
      detached: true,
      stdio: 'ignore',
      },
    ).unref();
  } else {
    spawn('cmd.exe', ['/c', 'start', '', url], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
  }
}

listen(PORT_START);

process.on('SIGINT', () => {
  for (const id of runOrder) {
    const r = runs.get(id);
    if (r?.child) {
      try {
        r.child.kill();
      } catch {}
    }
  }
  process.exit(0);
});
