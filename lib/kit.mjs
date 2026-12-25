// K哥导演台 · 套件管家（零 npm 依赖）
// 只负责“检测 / 下载 / 校验 / 写路径说明”，不把模型或引擎打进插件包。
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HF = 'https://hf-mirror.com/Comfy-Org/Krea-2/resolve/main';
const LORA_URL = 'https://hf-mirror.com/lvladikov/Krea2-Turbo-Distill-4step-LoRA/resolve/main/krea2_turbo_4step_rank_64_lora_comfyui.safetensors';

// 与 lib/image.mjs 的 Krea-2 Turbo 工作流一致（ComfyUI 侧）。
export const KREA2_MODELS = [
  { rel: 'diffusion_models/krea2_turbo_int8_convrot.safetensors', size: 13492686496, url: `${HF}/diffusion_models/krea2_turbo_int8_convrot.safetensors` },
  { rel: 'text_encoders/qwen3vl_4b_fp8_scaled.safetensors', size: 5242467968, url: `${HF}/text_encoders/qwen3vl_4b_fp8_scaled.safetensors` },
  { rel: 'vae/qwen_image_vae.safetensors', size: 253806246, url: `${HF}/vae/qwen_image_vae.safetensors` },
  { rel: 'loras/krea2_turbo_4step_rank_64_lora_comfyui.safetensors', size: 438141176, url: LORA_URL },
];

// Breeze-TTS-2.cpp v0.1.6 Windows 便携包（Apache-2.0 程序）+ Q8_0 权重。
// 来源与校验值取自 D:\breeze-TTS2-CPU\download_model.py（官方 release / HF 镜像）。
export const BREEZE_KIT = {
  appZipName: 'breeze-tts-2-v0.1.6-windows-x64.zip',
  app: {
    url: 'https://github.com/HoppouAI/Breeze-TTS-2.cpp/releases/download/v0.1.6/breeze-tts-2-v0.1.6-windows-x64.zip',
    size: 74074894,
    sha256: 'bd0ac723092407da85d124204fa95a909c3bb41272af1a5c9155ae6e1044dcc2',
  },
  model: {
    url: 'https://hf-mirror.com/HoppouAI/Breeze-TTS-2.cpp/resolve/main/breeze-tts-2-q8_0.gguf',
    size: 3568844480,
    sha256: 'a02bcc4b69b0601032727f8040c4942149b1b73aa0f69022fe5aaa6a8f0ef879',
  },
};

export const ENGINE_KITS = {
  tela: {
    version: '0.5.26',
    zipName: 'tela-windows-x86_64-cu128.zip',
    url: 'https://github.com/sfumato-ai/tela/releases/download/v0.5.26/tela-windows-x86_64-cu128.zip',
    size: 610860259,
    sha256: 'f951161e9a1dea9ba27caf9b4a82908fda457a89844a6ff51af9736aeae5a25b',
    note: '官方 tela v0.5.26（CUDA 12.8 构建，约 583MB）',
  },
  comfyui: {
    version: '0.50.0',
    archiveName: 'ComfyUI_windows_portable_nvidia_v0.50.0.7z',
    url: 'https://github.com/Comfy-Org/ComfyUI/releases/download/v0.50.0/ComfyUI_windows_portable_nvidia.7z',
    size: 1970315900,
    sha256: 'ee186ed7678eba4ce4afde6c1d4c0ff8eff708043fa7bf926c2bdb28e7b59f1d',
    sevenZrUrl: 'https://www.7-zip.org/a/7zr.exe',
    sevenZrSize: 602624,
    note: 'ComfyUI Windows 便携版 v0.50.0 NVIDIA（约 1.88GB，内置 Python 运行时）',
  },
};

export const H3_ENGINE_BUNDLE = fileURLToPath(new URL('../engine-bundles/h3-studio', import.meta.url));

// gyan.dev 的 release 构建是滚动版本：安装时实时读取 .sha256 与 HEAD Content-Length。
export const FFMPEG_KIT = {
  url: 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip',
  checksumUrl: 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip.sha256',
  zipName: 'ffmpeg-release-essentials.zip',
  note: 'gyan.dev FFmpeg release essentials（Windows 静态构建，约 114MB）',
};

const exists = (p) => { try { return !!p && fs.existsSync(p); } catch { return false; } };
const human = (n) => {
  const v = Number(n) || 0;
  if (v >= 1073741824) return (v / 1073741824).toFixed(2) + ' GB';
  if (v >= 1048576) return (v / 1048576).toFixed(1) + ' MB';
  if (v >= 1024) return (v / 1024).toFixed(1) + ' KB';
  return v + ' B';
};
function first(ps) { for (const p of ps) if (exists(p)) return p; return ''; }

export class KitManager {
  constructor(cfg = {}) {
    this.cfg = cfg;
    this.job = null;
    this.abort = null;
    this.onInstalled = null;
    this.root = cfg.kitRoot || path.join(os.homedir(), 'KGeDirector');
  }

  h3Target() {
    return exists(path.join(this.cfg.h3StudioDir || '', 'server.mjs')) ? this.cfg.h3StudioDir : path.join(this.root, 'engines', 'h3-studio');
  }

  comfyTarget() {
    const ok = (d) => d && exists(path.join(d, 'ComfyUI', 'main.py'));
    return ok(this.cfg.comfyDir) ? this.cfg.comfyDir : path.join(this.root, 'engines', 'ComfyUI_windows_portable');
  }

  ffmpegTarget() {
    return path.join(this.root, 'tools', 'ffmpeg', 'bin');
  }

  ffmpegPaths() {
    const managed = path.join(this.ffmpegTarget(), 'ffmpeg.exe');
    const managedProbe = path.join(this.ffmpegTarget(), 'ffprobe.exe');
    if (exists(managed) && exists(managedProbe)) return { ffmpeg: managed, ffprobe: managedProbe, managed: true };
    const configured = this.cfg.ffmpegPath || process.env.KGE_FFMPEG || '';
    if (configured && exists(configured)) {
      const probe = process.env.KGE_FFPROBE || path.join(path.dirname(configured), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
      if (exists(probe)) return { ffmpeg: configured, ffprobe: probe, managed: false };
    }
    return { ffmpeg: '', ffprobe: '', managed: false };
  }

  telaCandidates() {
    const c = [];
    if (this.cfg.telaExe) c.push(this.cfg.telaExe);
    if (process.env.TELA_EXE) c.push(process.env.TELA_EXE);
    const lad = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    c.push(path.join(lad, 'tela', 'bin', 'tela.exe'), 'C:\\Program Files\\tela\\tela.exe', path.join(os.homedir(), '.tela', 'bin', 'tela.exe'));
    return c;
  }

  /** ComfyUI 的模型根：默认 models/ + extra_model_paths.yaml 里的 base_path + 可配置项。 */
  comfyModelRoots() {
    const roots = [];
    if (this.cfg.comfyModelsDir) roots.push(this.cfg.comfyModelsDir);
    const base = this.cfg.comfyDir || '';
    if (base) {
      const comfy = path.join(base, 'ComfyUI');
      roots.push(path.join(comfy, 'models'));
      const yaml = path.join(comfy, 'extra_model_paths.yaml');
      if (exists(yaml)) {
        try {
          for (const line of fs.readFileSync(yaml, 'utf8').split(/\r?\n/)) {
            const m = /^\s*base_path:\s*["']?([^"'#]+?)["']?\s*(?:#.*)?$/.exec(line);
            if (m && m[1].trim()) roots.push(m[1].trim());
          }
        } catch {}
      }
    }
    const seen = new Set();
    return roots.map((r) => path.resolve(r)).filter((r) => (seen.has(r.toLowerCase()) ? false : (seen.add(r.toLowerCase()), true)));
  }

  findKreaModel(item) {
    for (const root of this.comfyModelRoots()) {
      const p = path.join(root, item.rel);
      if (exists(p)) return { path: p, complete: true };
    }
    // 默认下载位置固定为 <comfyDir>/ComfyUI/models；它自己的 extra paths 会接管读取。
    const dst = path.join(this.cfg.comfyDir || '', 'ComfyUI', 'models', item.rel);
    const part = dst + '.part';
    return { path: dst, complete: false, partBytes: exists(part) ? fs.statSync(part).size : 0 };
  }

  kreaSummary() {
    const detail = KREA2_MODELS.map((it) => ({ name: path.basename(it.rel), size: it.size, ...this.findKreaModel(it) }));
    const done = detail.filter((d) => d.complete).length;
    const missing = detail.filter((d) => !d.complete).map((d) => d.name);
    return { done, total: detail.length, missing, detail };
  }

  breezeSummary() {
    let dir = this.cfg.breezeDir || '';
    if (!dir) dir = path.join(this.root, 'engines', 'breeze-tts');
    else if (!exists(dir) && !exists(path.dirname(dir))) dir = path.join(this.root, 'engines', 'breeze-tts');
    const cli = dir ? path.join(dir, 'app', 'breeze-cli.exe') : '';
    const model = dir ? path.join(dir, 'models', 'breeze-tts-2-q8_0.gguf') : '';
    const cliOk = exists(cli), modelOk = exists(model);
    return {
      ready: cliOk && modelOk, cliOk, modelOk, dir, cli, model,
      missing: [!cliOk ? '程序' : '', !modelOk ? 'Q8_0 权重（3.6 GB）' : ''].filter(Boolean),
      appZip: dir ? path.join(dir, 'downloads', BREEZE_KIT.appZipName) : '',
      modelPath: model,
    };
  }

  async probeHttp(url, ms = 1200) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), ms);
      try {
        const r = await fetch(url, { signal: ctrl.signal });
        return r.ok;
      } finally { clearTimeout(timer); }
    } catch { return false; }
  }

  async status() {
    const items = [];
    const add = (it) => items.push(it);
    const c = this.cfg;
    const h3Root = c.h3StudioDir || '';

    // H3 studio
    const h3Ok = !!h3Root && exists(path.join(h3Root, 'server.mjs'));
    const h3Dst = this.h3Target();
    add({ id: 'h3-studio', name: 'h3-studio 编排服务', role: 'H3 视频工作流（分镜生成 / 队列 / 进度）', required: true,
      status: h3Ok ? 'ready' : 'missing', detail: h3Ok ? '已找到服务入口' : `未安装；将释放内置编排器到 ${h3Dst}`,
      path: h3Ok ? h3Root : h3Dst,
      action: !h3Ok && exists(H3_ENGINE_BUNDLE) ? { type: 'h3-studio', label: '一键安装 h3-studio' } : null,
      hint: h3Ok ? '' : '编排器随插件提供（需 Node.js 18+）；模型权重需在安装后通过 h3-studio 下载或 tela pull 获取。' });

    // tela
    const telaExe = first(this.telaCandidates());
    if (telaExe) {
      let version = '';
      try { const r = spawnSync(telaExe, ['--version'], { encoding: 'utf8', timeout: 5000, windowsHide: true }); version = String(r.stdout || '').trim().split(/\r?\n/).pop() || ''; } catch {}
      add({ id: 'tela', name: 'tela 推理引擎', role: 'MiniMax-H3 高速采样后端', required: true, status: 'ready', detail: version || '已找到 tela.exe', path: telaExe });
    } else {
      add({ id: 'tela', name: 'tela 推理引擎', role: 'MiniMax-H3 高速采样后端', required: true, status: 'missing',
        detail: `未安装；将下载 ${ENGINE_KITS.tela.note} 并校验 SHA-256`, path: path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'tela'),
        action: { type: 'tela', label: '一键安装 tela v0.5.26' }, hint: '将安装到当前用户 LOCALAPPDATA\\tela。模型权重需另行获取（约 53–77 GB，可通过 tela pull 或 h3-studio 下载）。' });
    }

    // ComfyUI + Krea 2 models
    const comfyMain = c.comfyDir ? path.join(c.comfyDir, 'ComfyUI', 'main.py') : '';
    const comfyInstalled = !!comfyMain && exists(comfyMain);
    const comfyOnline = await this.probeHttp((c.comfyUrl || 'http://127.0.0.1:8188') + '/system_stats', 900);
    const comfyDst = this.comfyTarget();
    add({ id: 'comfyui', name: 'ComfyUI 工作台', role: 'Krea 2 出图 / ACE-Step 配乐 / 图像编辑', required: true,
      status: comfyInstalled ? 'ready' : 'missing',
      detail: comfyInstalled ? (comfyOnline ? '已安装 · 服务在线' : '已安装 · 服务未启动（提交生图时自动拉起）') : '未找到 ComfyUI 便携版',
      path: comfyInstalled ? c.comfyDir : comfyDst,
      action: !comfyInstalled ? { type: 'comfyui', label: '一键安装 ComfyUI v0.50.0' } : null,
      hint: comfyInstalled ? '' : `将下载 ${ENGINE_KITS.comfyui.note}；解压并配置到 ${comfyDst}，无需手动设置 Python 环境。` });

    const ks = this.kreaSummary();
    add({ id: 'krea2-models', name: 'Krea 2 模型包', role: 'Krea 2 Turbo 文生图 / 参考图；约 19.5 GB', required: false,
      status: ks.total && ks.done === ks.total ? 'ready' : ks.done ? 'partial' : 'missing',
      detail: `${ks.done}/${ks.total} 个权重就绪${ks.done ? '（' + ks.detail.filter((d) => d.complete).map((d) => d.name).join('、') + '）' : ''}`,
      meta: ks, action: ks.done < ks.total && comfyInstalled ? { type: 'krea2', label: '下载缺失权重' } : null,
      hint: '下载到 ComfyUI 默认 models/ 目录；已有文件会自动跳过。Krea 2 权重适用 Krea 2 Community License。' });
    // Keep detailed krea list server-side for progress/target.
    this._kreaMeta = ks;

    // Breeze TTS
    const bs = this.breezeSummary();
    add({ id: 'breeze-tts', name: 'Breeze TTS 2', role: '默认配音 · CPU 运行不占显存', required: false,
      status: bs.ready ? 'ready' : bs.cliOk || bs.modelOk ? 'partial' : 'missing',
      detail: bs.ready ? '程序 + Q8_0 权重就绪，CPU 可并行' : (!c.breezeDir ? '未配置 breezeDir' : `缺少：${bs.missing.join('、')}`),
      path: bs.dir || '', action: !bs.ready && bs.dir ? { type: 'breeze-tts', label: '一键安装 Breeze TTS' } : null,
      hint: bs.ready ? '' : '将自动下载 Windows 程序包 v0.1.6（约 71MB）并解压到 app\\，Q8_0 权重（约 3.6GB）写入 models\\；需预先配置 breezeDir。' });

    // IndexTTS2 optional
    const idxDir = c.indexTtsDir || '';
    const idxOk = !!idxDir && exists(idxDir);
    add({ id: 'indextts2', name: 'IndexTTS 2（可选）', role: '更细腻的情绪 / 时长控制配音后端', required: false,
      status: idxOk ? 'ready' : 'missing', detail: idxOk ? '已找到 IndexTTS2 目录' : '尚未接入（可选增强）', path: idxDir,
      hint: '当前版本暂未提供一键安装与调用；默认配音使用 Breeze TTS 2。' });

    // ffmpeg
    let ff = '', ffWhere = '';
    const ffPaths = this.ffmpegPaths();
    if (ffPaths.managed || ffPaths.ffmpeg) {
      try {
        const r = spawnSync(ffPaths.ffmpeg, ['-version'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
        if (r.status === 0) { ff = String(r.stdout || '').split(/\r?\n/)[0] || 'ffmpeg 可用'; ffWhere = path.dirname(ffPaths.ffmpeg); }
      } catch {}
    } else {
      try {
        const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
        if (r.status === 0) ff = String(r.stdout || '').split(/\r?\n/)[0] || 'ffmpeg 可用';
      } catch {}
    }
    add({ id: 'ffmpeg', name: 'ffmpeg', role: '视频切片 / 抽帧 / 音轨处理 / 成片合成', required: true,
      status: ff ? 'ready' : 'missing',
      detail: ff ? ff + (ffWhere ? `（套件目录：${ffWhere}）` : '（PATH）') : '未找到 ffmpeg / ffprobe',
      path: ffWhere || this.ffmpegTarget(),
      action: ff ? null : { type: 'ffmpeg', label: '一键安装 ffmpeg' },
      hint: ff ? '' : `将下载 ${FFMPEG_KIT.note} 并自动校验官网 SHA-256；解压到 ${this.ffmpegTarget()}，插件会自动改用这套二进制。` });

    const required = items.filter((i) => i.required);
    const summary = { ready: required.filter((i) => i.status === 'ready').length, total: required.length, allReady: required.every((i) => i.status === 'ready') };
    return {
      title: 'K哥导演台 · 套件管家', checkedAt: new Date().toISOString(),
      roots: { h3StudioDir: c.h3StudioDir || '', comfyDir: c.comfyDir || '', comfyModels: this.comfyModelRoots(), outputsRoot: c.outputsRoot || '' },
      summary, items, job: this.publicJob(), disclaimer: '模型权重与第三方引擎不随插件分发；下载前请阅读并遵守对应许可证。',
    };
  }

  publicJob() {
    const j = this.job;
    if (!j) return null;
    return { id: j.id, component: j.component, status: j.status, progress: Math.round(j.progress * 1000) / 1000, bytesDone: j.bytesDone, bytesTotal: j.bytesTotal, current: j.current || '', message: j.message || '', error: j.error || '', startedAt: j.startedAt, finishedAt: j.finishedAt || null };
  }

  install(component) {
    if (!['krea2-models', 'krea2', 'breeze-tts', 'h3-studio', 'tela', 'comfyui', 'ffmpeg'].includes(component)) throw new Error('该组件暂未接入自动下载源；当前支持：krea2-models、breeze-tts、h3-studio、tela、comfyui、ffmpeg');
    if (this.job && this.job.status === 'running') throw new Error('已有套件下载任务在运行：' + (this.job.current || this.job.component));
    if (component === 'h3-studio') {
      if (exists(path.join(this.cfg.h3StudioDir || '', 'server.mjs'))) throw new Error('h3-studio 已安装，无需重复释放');
      if (!exists(H3_ENGINE_BUNDLE)) throw new Error('插件包内缺少 h3-studio 引擎源（engine-bundles/h3-studio）');
      const target = this.h3Target();
      const job = { id: 'kit_' + Date.now().toString(36), component: 'h3-studio', status: 'running', progress: 0, bytesDone: 0, bytesTotal: 0, current: '', message: '释放 h3-studio 编排器', error: '', startedAt: Date.now(), finishedAt: 0 };
      this.job = job; this.abort = new AbortController();
      this._runH3(target).catch((e) => { job.status = 'error'; job.error = String(e.message || e); job.message = '安装失败'; job.finishedAt = Date.now(); });
      return { ok: true, job: this.publicJob() };
    }
    if (component === 'tela') {
      if (first(this.telaCandidates())) throw new Error('tela 已安装，无需重复下载');
      if (process.platform !== 'win32') throw new Error('tela 一键安装当前仅支持 Windows x64');
      const job = { id: 'kit_' + Date.now().toString(36), component: 'tela', status: 'running', progress: 0, bytesDone: 0, bytesTotal: ENGINE_KITS.tela.size, current: '', message: '准备下载 tela', error: '', startedAt: Date.now(), finishedAt: 0 };
      this.job = job; this.abort = new AbortController();
      this._runTela(job).catch((e) => { job.status = String(e.message || e).includes('已取消') ? 'cancelled' : 'error'; job.error = String(e.message || e); job.message = '安装失败'; job.finishedAt = Date.now(); });
      return { ok: true, job: this.publicJob() };
    }
    if (component === 'comfyui') {
      if (exists(path.join(this.cfg.comfyDir || '', 'ComfyUI', 'main.py'))) throw new Error('ComfyUI 已安装，无需重复下载');
      if (process.platform !== 'win32') throw new Error('ComfyUI 一键安装当前仅支持 Windows x64');
      const job = { id: 'kit_' + Date.now().toString(36), component: 'comfyui', status: 'running', progress: 0, bytesDone: 0, bytesTotal: ENGINE_KITS.comfyui.size, current: '', message: '准备下载 ComfyUI', error: '', startedAt: Date.now(), finishedAt: 0 };
      this.job = job; this.abort = new AbortController();
      this._runComfy(job).catch((e) => { job.status = String(e.message || e).includes('已取消') ? 'cancelled' : 'error'; job.error = String(e.message || e); job.message = '安装失败'; job.finishedAt = Date.now(); });
      return { ok: true, job: this.publicJob() };
    }
    if (component === 'ffmpeg') {
      if (process.platform !== 'win32') throw new Error('ffmpeg 一键安装当前仅支持 Windows x64');
      const paths = this.ffmpegPaths();
      if (paths.managed || (paths.ffmpeg && (this.cfg.ffmpegPath || process.env.KGE_FFMPEG))) throw new Error('ffmpeg 已由套件安装，无需重复下载');
      if (exists(path.join(this.ffmpegTarget(), 'ffmpeg.exe')) && exists(path.join(this.ffmpegTarget(), 'ffprobe.exe'))) throw new Error('ffmpeg 已安装，无需重复下载');
      const job = { id: 'kit_' + Date.now().toString(36), component: 'ffmpeg', status: 'running', progress: 0, bytesDone: 0, bytesTotal: 0, current: '', message: '准备下载 ffmpeg', error: '', startedAt: Date.now(), finishedAt: 0 };
      this.job = job; this.abort = new AbortController();
      this._runFfmpeg(job).catch((e) => { job.status = String(e.message || e).includes('已取消') ? 'cancelled' : 'error'; job.error = String(e.message || e); job.message = '安装失败'; job.finishedAt = Date.now(); });
      return { ok: true, job: this.publicJob() };
    }
    if (component === 'breeze-tts') {
      const bs = this.breezeSummary();
      if (!bs.dir) throw new Error('未配置 breezeDir，无法确定 Breeze TTS 安装目录');
      if (bs.ready) throw new Error('Breeze TTS 2 已就绪，无需下载');
      const total = (!bs.cliOk ? BREEZE_KIT.app.size : 0) + (!bs.modelOk ? BREEZE_KIT.model.size : 0);
      const job = { id: 'kit_' + Date.now().toString(36), component: 'breeze-tts', status: 'running', progress: 0, bytesDone: 0, bytesTotal: total, current: '', message: '准备安装 Breeze TTS 2', error: '', startedAt: Date.now(), finishedAt: 0 };
      this.job = job;
      this.abort = new AbortController();
      this._runBreeze(bs).catch((e) => { if (String(e.message || e).includes('已取消')) { job.status = 'cancelled'; job.message = '已取消'; job.error = ''; } else { job.status = 'error'; job.error = String(e.message || e); job.message = '安装失败'; } job.finishedAt = Date.now(); });
      return { ok: true, job: this.publicJob() };
    }
    const ks = this.kreaSummary();
    if (!ks.missing.length) throw new Error('Krea 2 模型已全部就绪，无需下载');
    if (!this.cfg.comfyDir) throw new Error('未配置 comfyDir，无法确定 ComfyUI 模型目录');
    const missing = [];
    for (const it of KREA2_MODELS) {
      const st = this.findKreaModel(it);
      if (st.complete) continue;
      missing.push({ ...it, dst: path.join(this.cfg.comfyDir, 'ComfyUI', 'models', it.rel) });
    }
    const total = missing.reduce((a, m) => a + m.size, 0);
    const job = { id: 'kit_' + Date.now().toString(36), component, status: 'running', progress: 0, bytesDone: 0, bytesTotal: total, current: '', message: '准备下载', error: '', startedAt: Date.now(), finishedAt: 0 };
    this.job = job;
    this.abort = new AbortController();
    this._runKrea2(missing).catch((e) => { job.status = 'error'; job.error = String(e.message || e); job.message = '下载失败'; job.finishedAt = Date.now(); });
    return { ok: true, job: this.publicJob() };
  }

  cancel() {
    if (!this.job || this.job.status !== 'running') return { ok: false, error: '没有正在运行的下载任务' };
    try { this.abort && this.abort.abort(); } catch {}
    return { ok: true };
  }

  async _notify(component, info) {
    try { if (this.onInstalled) await this.onInstalled(component, info || {}); } catch {}
  }

  _findFile(dir, name) {
    let found = '';
    const walk = (d) => {
      if (found) return;
      let list; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
      for (const e of list) {
        const p = path.join(d, e.name);
        if (e.isFile() && e.name.toLowerCase() === name.toLowerCase()) { found = p; return; }
        if (e.isDirectory()) walk(p);
      }
    };
    walk(dir);
    return found;
  }

  _expandZip(zip, dest) {
    fs.mkdirSync(dest, { recursive: true });
    const cmd = `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`;
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, encoding: 'utf8', timeout: 900000 });
    if (r.status !== 0) throw new Error('解压失败：' + String(r.stderr || r.stdout || r.error || '').slice(-300));
  }

  async _runH3(target) {
    const job = this.job;
    job.current = 'h3-studio'; job.message = '释放内置 h3-studio 编排器';
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.cp(H3_ENGINE_BUNDLE, target, { recursive: true, force: true });
    if (!exists(path.join(target, 'server.mjs'))) throw new Error('h3-studio 复制后缺少 server.mjs');
    this.cfg.h3StudioDir = target;
    job.status = 'completed'; job.progress = 1; job.bytesDone = 1; job.bytesTotal = 1; job.message = 'h3-studio 编排器已就绪（模型下一步用 tela pull 拉取）'; job.current = ''; job.finishedAt = Date.now();
    await this._notify('h3-studio', { target });
  }

  async _runTela(job) {
    const kit = ENGINE_KITS.tela, signal = this.abort.signal;
    const downloads = path.join(this.root, 'downloads');
    await fsp.mkdir(downloads, { recursive: true });
    const zip = path.join(downloads, kit.zipName);
    job.current = kit.zipName; job.message = '下载 tela v0.5.26（约 583MB）';
    await this._download({ url: kit.url, size: kit.size, sha256: kit.sha256, dst: zip }, (d) => { job.bytesDone += d; job.progress = Math.min(0.999, job.bytesDone / kit.size); }, signal);
    job.current = '解压 tela'; job.message = '解压 tela…';
    const tmp = path.join(downloads, '_extract-tela-' + Date.now().toString(36));
    await fsp.rm(tmp, { recursive: true, force: true });
    this._expandZip(zip, tmp);
    const found = this._findFile(tmp, 'tela.exe');
    if (!found) throw new Error('tela 压缩包内没有 tela.exe');
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const dest = path.join(local, 'tela');
    await fsp.mkdir(dest, { recursive: true });
    // 归档通常是 bin/assets/...；若带顶层目录，则去掉顶层目录后并入安装位置。
    const rootDir = path.basename(path.dirname(found)).toLowerCase() === 'bin' ? path.dirname(path.dirname(found)) : path.dirname(found);
    for (const ent of await fsp.readdir(rootDir)) {
      await fsp.cp(path.join(rootDir, ent), path.join(dest, ent), { recursive: true, force: true });
    }
    await fsp.rm(tmp, { recursive: true, force: true });
    const exe = path.join(dest, 'bin', 'tela.exe');
    const real = exists(exe) ? exe : this._findFile(dest, 'tela.exe');
    this.cfg.telaExe = real;
    try { await fsp.rm(zip, { force: true }); } catch {}
    job.status = 'completed'; job.progress = 1; job.bytesDone = job.bytesTotal; job.message = 'tela 引擎已安装（模型权重请在 h3-studio / tela pull 中下载）'; job.current = ''; job.finishedAt = Date.now();
    await this._notify('tela', { exe: real });
  }

  async _runComfy(job) {
    const kit = ENGINE_KITS.comfyui, signal = this.abort.signal;
    const downloads = path.join(this.root, 'downloads');
    const tools = path.join(this.root, 'tools');
    await fsp.mkdir(downloads, { recursive: true }); await fsp.mkdir(tools, { recursive: true });
    let seven = first(['C:\\Program Files\\7-Zip\\7z.exe', 'C:\\Program Files (x86)\\7-Zip\\7z.exe']);
    if (!seven) {
      seven = path.join(tools, '7zr.exe');
      if (!exists(seven) || fs.statSync(seven).size !== kit.sevenZrSize) {
        job.current = '7zr.exe'; job.message = '下载 7-Zip 精简解压器'; job.bytesTotal += kit.sevenZrSize;
        await this._download({ url: kit.sevenZrUrl, size: kit.sevenZrSize, dst: seven }, (d) => { job.bytesDone += d; job.progress = Math.min(0.999, job.bytesDone / job.bytesTotal); }, signal);
      } else { job.bytesTotal += kit.sevenZrSize; job.bytesDone += kit.sevenZrSize; }
    }
    const archive = path.join(downloads, kit.archiveName);
    job.current = kit.archiveName; job.message = '下载 ComfyUI 便携版 v0.50.0（约 1.88GB）';
    const base = job.bytesDone;
    await this._download({ url: kit.url, size: kit.size, sha256: kit.sha256, dst: archive }, (d) => { job.bytesDone = base + d; job.progress = Math.min(0.999, job.bytesDone / job.bytesTotal); }, signal);
    job.current = '解压 ComfyUI'; job.message = '解压 ComfyUI（可能需要数分钟）…';
    const tmp = path.join(downloads, '_extract-comfy-' + Date.now().toString(36));
    await fsp.rm(tmp, { recursive: true, force: true }); await fsp.mkdir(tmp, { recursive: true });
    const r = spawnSync(seven, ['x', '-y', `-o${tmp}`, archive], { windowsHide: true, encoding: 'utf8', timeout: 1200000 });
    if (r.status !== 0) throw new Error('ComfyUI 解压失败：' + String(r.stderr || r.stdout || r.error || '').slice(-300));
    const mainPy = this._findFile(tmp, 'main.py');
    if (!mainPy || path.basename(path.dirname(mainPy)).toLowerCase() !== 'comfyui') throw new Error('ComfyUI 压缩包内未找到 ComfyUI\\main.py');
    const extracted = path.dirname(path.dirname(mainPy));
    const target = this.comfyTarget();
    if (path.resolve(extracted).toLowerCase() !== path.resolve(target).toLowerCase()) {
      await fsp.mkdir(path.dirname(target), { recursive: true });
      await fsp.rm(target, { recursive: true, force: true });
      try { await fsp.rename(extracted, target); }
      catch { await fsp.cp(extracted, target, { recursive: true }); await fsp.rm(extracted, { recursive: true, force: true }); }
    }
    await fsp.rm(tmp, { recursive: true, force: true });
    try { await fsp.rm(archive, { force: true }); } catch {}
    const py = path.join(target, 'python_embeded', 'python.exe');
    this.cfg.comfyDir = target; this.cfg.comfyPython = exists(py) ? py : this.cfg.comfyPython;
    job.status = 'completed'; job.progress = 1; job.bytesDone = job.bytesTotal; job.message = 'ComfyUI 工作台已安装；接下来可下载 Krea 2 模型'; job.current = ''; job.finishedAt = Date.now();
    await this._notify('comfyui', { target, python: this.cfg.comfyPython });
  }

  async _runFfmpeg(job) {
    const signal = this.abort.signal;
    job.current = '校验下载源'; job.message = '读取 ffmpeg 官网 SHA-256 与文件大小';
    const ckRes = await fetch(FFMPEG_KIT.checksumUrl, { headers: { 'User-Agent': 'KgeDirector-Kit/1.0' }, signal });
    if (!ckRes.ok) throw new Error(`读取 ffmpeg 校验值失败 HTTP ${ckRes.status}`);
    const sha256 = (await ckRes.text()).trim().split(/\s+/)[0].toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error('官网返回的 ffmpeg SHA-256 格式无效');
    const head = await fetch(FFMPEG_KIT.url, { method: 'HEAD', redirect: 'follow', headers: { 'User-Agent': 'KgeDirector-Kit/1.0' }, signal });
    if (!head.ok) throw new Error(`ffmpeg 下载源不可用 HTTP ${head.status}`);
    const size = Number(head.headers.get('content-length') || 0);
    if (!(size > 10 * 1024 * 1024)) throw new Error('无法获取 ffmpeg 下载包大小');
    job.bytesTotal = size;
    const downloads = path.join(this.root, 'downloads');
    await fsp.mkdir(downloads, { recursive: true });
    const zip = path.join(downloads, FFMPEG_KIT.zipName);
    job.current = FFMPEG_KIT.zipName; job.message = '下载 ffmpeg（约 114MB）';
    await this._download({ url: FFMPEG_KIT.url, size, sha256, dst: zip }, (d) => { job.bytesDone += d; job.progress = Math.min(0.999, job.bytesDone / size); }, signal);
    job.current = '解压 ffmpeg'; job.message = '解压并安装 ffmpeg / ffprobe…';
    const tmp = path.join(downloads, '_extract-ffmpeg-' + Date.now().toString(36));
    await fsp.rm(tmp, { recursive: true, force: true });
    this._expandZip(zip, tmp);
    const exe = this._findFile(tmp, 'ffmpeg.exe');
    const probe = this._findFile(tmp, 'ffprobe.exe');
    if (!exe || !probe) throw new Error('ffmpeg 压缩包内缺少 ffmpeg.exe / ffprobe.exe');
    const binSrc = path.dirname(exe);
    if (path.resolve(path.dirname(probe)).toLowerCase() !== path.resolve(binSrc).toLowerCase()) throw new Error('ffmpeg 与 ffprobe 不在同一目录');
    const dest = this.ffmpegTarget();
    await fsp.mkdir(dest, { recursive: true });
    for (const ent of await fsp.readdir(binSrc)) {
      await fsp.cp(path.join(binSrc, ent), path.join(dest, ent), { recursive: true, force: true });
    }
    await fsp.rm(tmp, { recursive: true, force: true });
    try { await fsp.rm(zip, { force: true }); } catch {}
    const ffmpeg = path.join(dest, 'ffmpeg.exe'), ffprobe = path.join(dest, 'ffprobe.exe');
    this.cfg.ffmpegPath = ffmpeg;
    job.status = 'completed'; job.progress = 1; job.bytesDone = job.bytesTotal; job.message = 'ffmpeg / ffprobe 已安装，插件自动改用这套二进制'; job.current = ''; job.finishedAt = Date.now();
    await this._notify('ffmpeg', { binDir: dest, ffmpeg, ffprobe });
  }

  async _runBreeze(bs) {
    const job = this.job;
    const signal = this.abort.signal;
    const emit = (delta) => { job.bytesDone += delta; job.progress = job.bytesTotal ? Math.min(0.999, job.bytesDone / job.bytesTotal) : 0; };
    if (!bs.cliOk) {
      const zip = bs.appZip;
      await fsp.mkdir(path.dirname(zip), { recursive: true });
      job.current = path.basename(zip); job.message = '下载 Breeze TTS Windows 程序包';
      await this._download({ ...BREEZE_KIT.app, dst: zip }, emit, signal);
      job.current = '解压 Breeze TTS 程序'; job.message = '解压程序包…';
      await this._extractBreezeApp(zip, bs.dir, signal);
      try { await fsp.rm(zip, { force: true }); } catch {}
      if (!exists(bs.cli)) throw new Error('程序包解压后未找到 breeze-cli.exe');
    }
    if (!bs.modelOk) {
      await fsp.mkdir(path.dirname(bs.modelPath), { recursive: true });
      job.current = path.basename(bs.modelPath); job.message = '下载 Breeze TTS Q8_0 权重（约 3.6 GB）';
      await this._download({ ...BREEZE_KIT.model, dst: bs.modelPath }, emit, signal);
    }
    job.status = 'completed'; job.progress = 1; job.message = 'Breeze TTS 2 安装完成，可立即用于配音'; job.current = ''; job.finishedAt = Date.now();
    await this._notify('breeze-tts', { dir: bs.dir });
  }

  async _extractBreezeApp(zip, breezeDir, signal) {
    const tmp = path.join(breezeDir, 'downloads', '_extract-' + Date.now().toString(36));
    await fsp.rm(tmp, { recursive: true, force: true });
    await fsp.mkdir(tmp, { recursive: true });
    // PowerShell 5+ 自带 Expand-Archive，无需第三方 7zip。
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${tmp.replace(/'/g, "''")}' -Force`], { windowsHide: true, encoding: 'utf8', timeout: 300000 });
    if (signal.aborted) throw new Error('已取消');
    if (r.status !== 0) throw new Error('解压失败：' + String(r.stderr || r.stdout || r.error || '').slice(-300));
    // 在解压结果里定位 breeze-cli.exe 所在目录（zip 可能带一层顶层文件夹）。
    let appRoot = '';
    const walk = (dir) => {
      if (appRoot) return;
      let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      if (entries.some((e) => e.isFile() && e.name.toLowerCase() === 'breeze-cli.exe')) { appRoot = dir; return; }
      for (const e of entries) if (e.isDirectory()) walk(path.join(dir, e.name));
    };
    walk(tmp);
    if (!appRoot) throw new Error('压缩包内没有 breeze-cli.exe');
    const appDir = path.join(breezeDir, 'app');
    await fsp.mkdir(appDir, { recursive: true });
    await fsp.cp(appRoot, appDir, { recursive: true, force: true });
    await fsp.rm(tmp, { recursive: true, force: true });
  }

  async _runKrea2(items) {
    const job = this.job;
    const signal = this.abort.signal;
    for (const it of items) {
      await fsp.mkdir(path.dirname(it.dst), { recursive: true });
      job.current = path.basename(it.dst);
      job.message = '下载中 · ' + job.current;
      await this._download(it, (delta) => { job.bytesDone += delta; job.progress = job.bytesTotal ? Math.min(0.999, job.bytesDone / job.bytesTotal) : 0; }, signal);
    }
    job.status = 'completed'; job.progress = 1; job.message = '下载完成，已校验文件大小'; job.current = ''; job.finishedAt = Date.now();
  }

  async _download(it, onDelta, signal) {
    const part = it.dst + '.part';
    let have = exists(part) ? fs.statSync(part).size : 0;
    if (have > it.size) { await fsp.rm(part, { force: true }); have = 0; }
    // 已完整下好的 .part 直接转正
    if (have === it.size) {
      if (it.sha256 && await this._sha256(part) !== it.sha256) { await fsp.rm(part, { force: true }); have = 0; }
      else { await fsp.rename(part, it.dst); return; }
    }
    const headers = { 'User-Agent': 'KgeDirector-Kit/1.0' };
    if (have > 0) headers.Range = `bytes=${have}-`;
    const res = await fetch(it.url, { headers, redirect: 'follow', signal });
    if (res.status !== 200 && res.status !== 206) throw new Error(`下载失败 HTTP ${res.status}: ${path.basename(it.dst)}`);
    const resumable = res.status === 206;
    if (!resumable) have = 0;
    const len = Number(res.headers.get('content-length')) || 0;
    if (len && have + len !== it.size) {
      // 有些镜像使用分块传输；仅记录，不直接判错；最终按实际大小校验。
    }
    const ws = fs.createWriteStream(part, { flags: resumable ? 'a' : 'w' });
    let lastSave = Date.now();
    try {
      for await (const chunk of Readable.fromWeb(res.body)) {
        if (signal.aborted) throw new Error('已取消');
        if (!ws.write(chunk)) await new Promise((r) => ws.once('drain', r));
        onDelta(chunk.length);
        if (Date.now() - lastSave > 1500) { lastSave = Date.now(); /* progress is read from memory by UI */ }
      }
    } finally {
      await new Promise((resolve) => ws.end(resolve));
    }
    if (signal.aborted) throw new Error('已取消');
    const got = exists(part) ? fs.statSync(part).size : 0;
    if (got !== it.size) throw new Error(`文件大小校验失败：${path.basename(it.dst)} 实际 ${got} / 期望 ${it.size}`);
    if (it.sha256) {
      const hash = await this._sha256(part);
      if (hash !== it.sha256) {
        await fsp.rm(part, { force: true });
        throw new Error(`SHA-256 校验失败：${path.basename(it.dst)}`);
      }
    }
    await fsp.rename(part, it.dst);
  }

  async _sha256(file) {
    return new Promise((resolve, reject) => {
      const h = createHash('sha256');
      const rs = fs.createReadStream(file);
      rs.on('error', reject);
      rs.on('data', (c) => h.update(c));
      rs.on('end', () => resolve(h.digest('hex')));
    });
  }
}

export { human as humanBytes };
