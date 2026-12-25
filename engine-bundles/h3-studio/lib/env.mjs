import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';

const BASE_FILES = [
  'processor/vocab.txt',
  'vae/decoder.ncnn.param',
  'vae/decoder.ncnn.bin',
  'audio_vae/decoder.ncnn.param',
  'audio_vae/decoder.ncnn.bin',
  'transformer/fl2va/transformer-core.ncnn.param',
  'transformer/fl2va/transformer-core.ncnn.bin',
  'transformer/fl2va/fixed-build/modulations.ncnn.param',
  'transformer/fl2va/fixed-build/modulations.ncnn.bin',
  'transformer/fl2va/fixed-modulations-bf16-steps50-none.bin',
];
const BASE_DIRS = ['processor', 'text_encoder'];

const FL_FILES = [
  'vae/encoder_spatial.ncnn.param',
  'vae/encoder_spatial.ncnn.bin',
  'transformer/fl2va/fixed-modulations-bf16-steps50-video.bin',
];
const FL_DIRS = ['vision'];
const FL_AUDIO_FILES = ['audio_vae/encoder.ncnn.param', 'audio_vae/encoder.ncnn.bin'];

const REF_FILES = [
  ...FL_FILES,
  ...FL_AUDIO_FILES,
  'vae/encoder_temporal.ncnn.param',
  'vae/encoder_temporal.ncnn.bin',
  'transformer/ref2va/transformer-core.ncnn.param',
  'transformer/ref2va/transformer-core.ncnn.bin',
  'transformer/ref2va/fixed-build/modulations.ncnn.param',
  'transformer/ref2va/fixed-build/modulations.ncnn.bin',
  'transformer/ref2va/fixed-modulations-bf16-steps50-both.bin',
];

// pi-H3 的 2/4 步支持文件与 LoRA 适配器：T2VA 也能用，所以单独分组。
const LORA_FILES = [
  'transformer/pi-h3.safetensors',
  'transformer/fl2va/fixed-modulations-bf16-pi-h3-4step-none.bin',
  'transformer/fl2va/fixed-modulations-bf16-pi-h3-4step-video.bin',
  'transformer/fl2va/fixed-modulations-bf16-pi-h3-2step-none.bin',
  'transformer/fl2va/fixed-modulations-bf16-pi-h3-2step-video.bin',
  'loras/pi_h3_4step_adapter/diffusion_pytorch_model.safetensors',
];

export const MODEL_GROUPS = {
  base: { label: 'T2VA 基础包', size: '约 128 GB', files: BASE_FILES, dirs: BASE_DIRS },
  fl: { label: 'FL2VA 扩展', size: '约 +2.9 GB', files: FL_FILES, dirs: FL_DIRS },
  flAudio: { label: 'FL2VA 音频参考', size: '少量', files: FL_AUDIO_FILES, dirs: [] },
  ref: { label: 'Ref2VA 扩展', size: '约 +70 GB', files: REF_FILES, dirs: ['vision'] },
  lora: { label: 'pi-H3 4 步加速', size: '约 1.3 GB', files: LORA_FILES, dirs: [] },
};

async function isFile(p) {
  try {
    const st = await fsp.stat(p);
    return st.isFile() && st.size > 0;
  } catch {
    return false;
  }
}

async function dirHasFiles(p) {
  try {
    const items = await fsp.readdir(p);
    return items.length > 0;
  } catch {
    return false;
  }
}

export async function checkModels(dir) {
  const out = { dir, exists: false, ok: false, missing: [], missingFor: {}, groups: {}, count: 0, total: 0 };
  if (!dir) {
    out.missing = [...BASE_FILES];
    out.missingFor = { t2va: [...BASE_FILES], fl2va: [...BASE_FILES, ...FL_FILES], ref2va: [...BASE_FILES, ...REF_FILES] };
    return out;
  }
  out.exists = fs.existsSync(dir);

  const checkSet = async (files, dirs) => {
    const missing = [];
    let total = 0;
    let present = 0;
    for (const f of files) {
      total += 1;
      if (await isFile(path.join(dir, f))) present += 1;
      else missing.push(f);
    }
    for (const d of dirs) {
      total += 1;
      if (await dirHasFiles(path.join(dir, d))) present += 1;
      else missing.push(d + '/');
    }
    return { missing, total, present };
  };

  const base = await checkSet(BASE_FILES, BASE_DIRS);
  const fl = await checkSet(FL_FILES, FL_DIRS);
  const ref = await checkSet(REF_FILES, ['vision']);
  const flAudio = await checkSet(FL_AUDIO_FILES, []);
  const lora = await checkSet(LORA_FILES, []);
  const refDir = await checkSet([FL_AUDIO_FILES[0]], []); // just to count audio encoder presence once

  out.groups = {
    base: { ...base, weight: 1 },
    fl: { ...fl, weight: 2 },
    flAudio: { ...flAudio, weight: 3 },
    ref: { ...ref, weight: 4 },
    lora: { ...lora, weight: 5 },
  };
  out.missingFor = {
    t2va: base.missing,
    fl2va: [...base.missing, ...fl.missing],
    ref2va: [...base.missing, ...ref.missing],
  };
  out.missing = base.missing;
  out.count = base.present;
  out.total = base.total;
  out.ok = base.missing.length === 0;
  out.hasFl = fl.missing.length === 0;
  out.hasRef = ref.missing.length === 0;
  out.hasLora = lora.missing.length === 0;
  out.hasAudioEncoder = refDir.present > 0;
  return out;
}

// 只探测“程序自己旁边”和常见安装位置，不写死任何个人路径。
const EXE_CANDIDATES = [
  path.join(process.cwd(), 'h3-ncnn-vulkan.exe'),
  path.join(process.cwd(), 'engine', 'h3-ncnn-vulkan.exe'),
  path.join(os.homedir(), 'h3-engine', 'h3-ncnn-vulkan-20261210-windows', 'h3-ncnn-vulkan.exe'),
  'C:\\h3-engine\\h3-ncnn-vulkan-20261210-windows\\h3-ncnn-vulkan.exe',
];

export function findExe(cfg) {
  const tried = [];
  const consider = (p) => {
    if (!p) return null;
    tried.push(p);
    try {
      if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    } catch {}
    return null;
  };
  let hit = consider(cfg?.exePath);
  if (!hit) for (const c of EXE_CANDIDATES) if ((hit = consider(c))) break;
  if (!hit) {
    const pathEnv = process.env.PATH || '';
    for (const dir of pathEnv.split(';')) {
      if (!dir) continue;
      const p = path.join(dir, 'h3-ncnn-vulkan.exe');
      if ((hit = consider(p))) break;
    }
  }
  return { exePath: hit || '', tried };
}

export async function diskFree(dir) {
  try {
    const st = await fsp.statfs(dir);
    return { free: st.bavail * st.bsize, total: st.blocks * st.bsize };
  } catch {
    return null;
  }
}

let probeCache = { at: 0, key: '', value: null };

export function probeGpu(exePath, timeoutMs = 30000) {
  return new Promise((resolve) => {
    if (!exePath || !fs.existsSync(exePath)) {
      resolve({ ok: false, error: '引擎不存在', devices: [] });
      return;
    }
    const key = exePath + ':' + (fs.statSync(exePath).mtimeMs || 0);
    if (probeCache.key === key && Date.now() - probeCache.at < 10 * 60 * 1000) {
      resolve(probeCache.value);
      return;
    }
    const args = ['--estimate-memory', '-p', 'probe', '-s', '384,256', '-f', '56', '-o', path.join(os.tmpdir(), 'h3-probe.webm')];
    const child = spawn(exePath, args, { cwd: path.dirname(exePath), windowsHide: true });
    let buf = '';
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
    }, timeoutMs);
    const onData = (d) => {
      buf += d.toString('utf8');
      if (buf.length > 400000) buf = buf.slice(-200000);
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, error: String(err.message || err), devices: [] });
    });
    child.on('close', () => {
      clearTimeout(timer);
      const devices = [];
      const byIndex = new Map();
      for (const raw of buf.split(/\r?\n/)) {
        const line = raw.trim();
        let m = line.match(/^\[(\d+)\s+([^\]]+)\]\s+queueC=(\d+)\[(\d+)\]\s+queueT=(\d+)\[(\d+)\]\s+prefer-slm=(\d+)\s+rebar=(\d+)\s+r-score=(\d+)/);
        if (m) {
          const dev = {
            index: Number(m[1]),
            name: m[2].trim(),
            score: Number(m[9]),
            flags: { preferSml: m[7] === '1', rebar: m[8] === '1' },
          };
          devices.push(dev);
          byIndex.set(dev.index, dev);
          continue;
        }
        m = line.match(/^\[(\d+)\s+([^\]]+)\]\s+(fp16|int8)-p\/s\/u\/a=(.+)$/);
        if (m) {
          const dev = byIndex.get(Number(m[1]));
          if (dev) dev[m[3]] = m[4].trim();
          continue;
        }
        m = line.match(/^\[(\d+)\s+([^\]]+)\]\s+subgroup=(\d+)\((\d+)~(\d+)\)/);
        if (m) {
          const dev = byIndex.get(Number(m[1]));
          if (dev) dev.subgroup = Number(m[3]);
          continue;
        }
        m = line.match(/^\[(\d+)\s+([^\]]+)\]\s+fp16-cm=(.+)$/);
        if (m) {
          const dev = byIndex.get(Number(m[1]));
          if (dev) dev.coopMatrix = m[3].trim();
          continue;
        }
      }
      const recommended = devices.length ? devices.reduce((a, b) => (b.score > a.score ? b : a)).index : null;
      const errors = buf
        .split(/\r?\n/)
        .filter((l) => /^cannot |^invalid |^failed |error/i.test(l.trim()))
        .slice(0, 6);
      const value = {
        ok: devices.length > 0,
        devices,
        recommended,
        errors,
        note: errors[0] || '',
        rawTail: buf.split(/\r?\n/).filter(Boolean).slice(-12).join('\n'),
        probedAt: Date.now(),
      };
      probeCache = { at: Date.now(), key, value };
      resolve(value);
    });
  });
}

let ffmpegCache = null;

export function findFfmpeg(cfgPath) {
  if (cfgPath && fs.existsSync(cfgPath)) return cfgPath;
  if (ffmpegCache) return ffmpegCache;
  const candidates = [];
  for (const dir of String(process.env.PATH || '').split(';')) {
    if (dir) candidates.push(path.join(dir, 'ffmpeg.exe'));
  }
  const local = process.env.LOCALAPPDATA || '';
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  candidates.push(
    path.join(local, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'),
    path.join(pf, 'ffmpeg', 'bin', 'ffmpeg.exe'),
    `C:\\ffmpeg\\bin\\ffmpeg.exe`,
  );
  candidates.push('ffmpeg.exe');
  for (const c of candidates) {
    if (c === 'ffmpeg.exe') {
      ffmpegCache = c;
      return c;
    }
    if (fs.existsSync(c)) {
      ffmpegCache = c;
      return c;
    }
  }
  return 'ffmpeg.exe';
}

export function systemInfo() {
  const cpus = os.cpus();
  return {
    platform: `${os.type()} ${os.release()}`,
    cpu: cpus[0]?.model?.trim() || 'CPU',
    cores: cpus.length,
    ramTotal: os.totalmem(),
    ramFree: os.freemem(),
    home: os.homedir(),
    tmp: os.tmpdir(),
  };
}

export function runPowerShell(script, timeoutMs = 120000) {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        resolve({ ok: !err, stdout: String(stdout || '').trim(), stderr: String(stderr || '').trim(), code: err?.code ?? 0 });
      },
    );
  });
}
