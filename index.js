import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { Store, STAGES, MODES, STYLES, QUALITIES, DIRECTOR_STYLES, SCREENWRITER_STYLES, TRANSITIONS, styleClause, qualitySize, roundFrames } from './lib/store.mjs';
import { H3Bridge, lintPrompt, estimateSeconds, cameraLintPrompt, continuityLint } from './lib/h3.mjs';
import { PACING_PRESETS, groupLint, paceLint, groupCutTimes, normalizeGroupShots, isGroupShot } from './lib/group.mjs';
import { outlineLint, scriptLint, outlineMarkdown } from './lib/script.mjs';
import * as media from './lib/media.mjs';
import { BreezeTts } from './lib/tts.mjs';
import { ComfyClient, assetCardPrompt, assetPrompt, buildKrea2Payload } from './lib/image.mjs';
import { AceMusic } from './lib/music.mjs';
import { KitManager } from './lib/kit.mjs';
import { craftLintAll } from './lib/promptcraft.mjs';

const PKG_DIR = path.dirname(fileURLToPath(import.meta.url));

const DEFAULTS = {
  h3StudioDir: path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'KGeDirector', 'engines', 'h3-studio'),
  projectsRoot: path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'KGeDirector', 'projects'),
  voicesRoot: path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'KGeDirector', 'voices'),
  outputsRoot: path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'KGeDirector', 'outputs'),
  autoStartStudio: true,
  mediaRoots: [],
  breezeDir: path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'KGeDirector', 'engines', 'breeze-tts'),
  ttsDevice: 'cpu',
  comfyUrl: 'http://127.0.0.1:8188',
  comfyDir: path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'KGeDirector', 'engines', 'ComfyUI_windows_portable'),
  comfyPython: path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'KGeDirector', 'engines', 'ComfyUI_windows_portable', 'python_embeded', 'python.exe'),
  // K哥导演台 · 可选套件路径（都可通过插件配置覆盖；不存在时套件管家会提示）
  telaExe: '',
  comfyModelsDir: '',
  indexTtsDir: '',
  ffmpegPath: '',
};

function boundedJson(value, cap = 9000) {
  const text = JSON.stringify(value, null, 1);
  if (text.length <= cap) return text;
  return text.slice(0, cap) + `\n…[截断，共 ${text.length} 字符]`;
}

function makeTool(name, description, parameters, execute, opts = {}) {
  // 会话日志按「无损 JSON」校验工具 schema：undefined 值会让 request/header 落盘失败。
  // 这里做一次 JSON 往返，保证任何 undefined/非 JSON 值都不会进入注册表。
  const cleanParameters = JSON.parse(JSON.stringify(parameters));
  return {
    name,
    description,
    parameters: cleanParameters,
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: boundedJson(value) }],
    },
    execute: async (args) => execute(args || {}),
    timeoutMs: opts.timeoutMs || 60000,
    isConcurrencySafe: () => !!opts.readOnly,
  };
}

const P = {
  action: (values, extra = '') => (extra ? { type: 'string', enum: values, description: extra } : { type: 'string', enum: values }),
  projectId: { type: 'string', description: '项目 id（drama_project create/list 返回）' },
};

export const inject = ['tools', 'skills', 'webServer', 'workspaceRegistry', 'agents', 'userQuestions'];

export function apply(ctx, config = {}) {
  const cfg = { ...DEFAULTS, ...(config || {}) };
  // 套件安装目录：无需改 DSH 配置，重启后也能识别上次一键安装的引擎。
  // Windows 的 C:\Users\Public 永远是不含中文的公共路径，避免 H3/tela 因非 ASCII 路径崩溃。
  cfg.kitRoot = cfg.kitRoot || path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'KGeDirector');
  const kitEngines = path.join(cfg.kitRoot, 'engines');
  if (!fs.existsSync(path.join(cfg.h3StudioDir || '', 'server.mjs')) && fs.existsSync(path.join(kitEngines, 'h3-studio', 'server.mjs'))) {
    cfg.h3StudioDir = path.join(kitEngines, 'h3-studio');
  }
  if (!fs.existsSync(path.join(cfg.comfyDir || '', 'ComfyUI', 'main.py')) && fs.existsSync(path.join(kitEngines, 'ComfyUI_windows_portable', 'ComfyUI', 'main.py'))) {
    cfg.comfyDir = path.join(kitEngines, 'ComfyUI_windows_portable');
    cfg.comfyPython = path.join(cfg.comfyDir, 'python_embeded', 'python.exe');
  }
  if (!fs.existsSync(cfg.breezeDir || '') && fs.existsSync(path.join(kitEngines, 'breeze-tts', 'app', 'breeze-cli.exe'))) {
    cfg.breezeDir = path.join(kitEngines, 'breeze-tts');
  }
  const prependPath = (dir) => {
    if (!dir) return;
    const cur = process.env.PATH || '';
    if (!cur.toLowerCase().split(';').includes(path.resolve(dir).toLowerCase())) process.env.PATH = dir + ';' + cur;
  };
  if (!cfg.ffmpegPath) {
    const managedFf = path.join(cfg.kitRoot, 'tools', 'ffmpeg', 'bin', 'ffmpeg.exe');
    if (fs.existsSync(managedFf)) cfg.ffmpegPath = managedFf;
  }
  if (cfg.ffmpegPath && fs.existsSync(cfg.ffmpegPath)) {
    process.env.KGE_FFMPEG = cfg.ffmpegPath;
    const managedProbe = path.join(path.dirname(cfg.ffmpegPath), 'ffprobe.exe');
    if (fs.existsSync(managedProbe)) process.env.KGE_FFPROBE = managedProbe;
    prependPath(path.dirname(cfg.ffmpegPath));
  }
  const store = new Store(cfg);
  const h3 = new H3Bridge(cfg);
  const tts = new BreezeTts(cfg);
  const comfyPort = (() => { try { return new URL(cfg.comfyUrl).port || '8188'; } catch { return '8188'; } })();
  const comfy = new ComfyClient({
    comfyUrl: cfg.comfyUrl,
    comfyDir: cfg.comfyDir,
    comfyLaunch: [cfg.comfyPython, '-s', 'ComfyUI\\main.py', '--windows-standalone-build', '--disable-auto-launch', '--port', comfyPort, '--vram-headroom', '3'],
  });
  const music = new AceMusic({ comfy, comfyDir: cfg.comfyDir });
  const musicJob = { active: false };
  const kit = new KitManager(cfg);
  kit.onInstalled = (component, info = {}) => {
    if (component === 'h3-studio' && info.target) {
      cfg.h3StudioDir = info.target; h3.studioDir = info.target;
    } else if (component === 'tela' && info.exe) {
      cfg.telaExe = info.exe;
    } else if (component === 'comfyui' && info.target) {
      cfg.comfyDir = info.target; if (info.python) cfg.comfyPython = info.python;
      comfy.dir = info.target;
      try {
        const port = new URL(cfg.comfyUrl).port || '8188';
        comfy.launch = [cfg.comfyPython, '-s', 'ComfyUI\\main.py', '--windows-standalone-build', '--disable-auto-launch', '--port', port, '--vram-headroom', '3'];
      } catch {}
    } else if (component === 'breeze-tts' && info.dir) {
      cfg.breezeDir = info.dir; tts.dir = info.dir;
      tts.exe = path.join(info.dir, 'app', 'breeze-cli.exe');
      tts.model = path.join(info.dir, 'models', 'breeze-tts-2-q8_0.gguf');
    } else if (component === 'ffmpeg' && info.ffmpeg) {
      cfg.ffmpegPath = info.ffmpeg;
      process.env.KGE_FFMPEG = info.ffmpeg;
      if (info.ffprobe) process.env.KGE_FFPROBE = info.ffprobe;
      prependPath(info.binDir || path.dirname(info.ffmpeg));
    }
  };

  /* ------------------------------------------------ 快速生成（免建项目的单次任务） */
  const quickRoot = path.join(cfg.outputsRoot, 'quick');
  const quickJobsFile = path.join(quickRoot, 'jobs.json');
  let quickJobs = [];
  try {
    quickJobs = JSON.parse(fs.readFileSync(quickJobsFile, 'utf8'));
    if (!Array.isArray(quickJobs)) quickJobs = [];
  } catch { quickJobs = []; }
  const saveQuickJobs = () => {
    try {
      fs.mkdirSync(quickRoot, { recursive: true });
      fs.writeFileSync(quickJobsFile, JSON.stringify(quickJobs.slice(0, 60), null, 2));
    } catch {}
  };
  // 上一进程里没跑完的单次任务不会自行续跑，重新加载后如实标记中断。
  for (const q of quickJobs) if (q.status === 'running' || q.status === 'queued') { q.status = 'error'; q.error = 'DSH 重新加载，任务已中断；请重新提交'; q.finishedAt = Date.now(); }
  if (quickJobs.length) saveQuickJobs();

  const quickAspectSize = (aspect, quality) => qualitySize(aspect === '9:16' ? '9:16' : aspect === '1:1' ? '1:1' : '16:9', quality === 'draft' ? 'draft' : quality === 'uhd' ? 'uhd' : 'hd');
  const quickPromptText = (prompt, style) => {
    const p = String(prompt || '').trim();
    if (/integrated_multimodal_description\s*:/i.test(p)) return p;
    return `integrated_multimodal_description: ${p}${style ? `. Visual direction: ${style}` : ''}\nsummary: One continuous cinematic shot vividly depicting the moment described above.\noverall_soundscape: Natural ambient sound that belongs to this scene; no spoken dialogue unless explicitly requested.\nnon_diegetic_music: N/A`;
  };
  const quickUploadRoot = path.join(quickRoot, 'uploads');
  const quickUploadPath = (p) => {
    if (!p) return '';
    const resolved = path.resolve(String(p));
    const base = path.resolve(quickUploadRoot) + path.sep;
    if (!resolved.toLowerCase().startsWith(base.toLowerCase())) throw new Error('快速生成的参考文件必须来自快速生成上传目录');
    if (!fs.existsSync(resolved)) throw new Error('找不到已上传的参考文件：' + path.basename(resolved));
    return resolved;
  };
  const quickRefPromptText = (prompt, count) => {
    const p = String(prompt || '').trim();
    if (/subject_definitions\s*:/i.test(p)) return p;
    const defs = Array.from({ length: count }, (_, i) => `<Subject ${i + 1}> is the primary subject shown in <Picture ${i + 1}>, preserving its identity, face, hair, outfit and distinctive details.`).join('\n');
    return `subject_definitions:\n${defs}\nsummary: ${p}\nretention_analysis: Keep every <Subject N> visually consistent with its own reference picture throughout the shot; preserve facial identity, hairstyle, clothing and signature attributes.\ndetailed_description: ${p}\noverall_soundscape: Natural ambient sound that belongs to this scene; no spoken dialogue unless explicitly requested.\nnon_diegetic_music: N/A`;
  };
  const quickAudioPromptText = (prompt, hasPicture) => {
    const p = String(prompt || '').trim();
    if (/subject_definitions\s*:/i.test(p)) return p;
    return `subject_definitions:\n${hasPicture ? '<Subject 1> is the primary performer shown in <Picture 1>, keeping consistent identity and appearance.\n' : ''}<Audio 1> is the driving audio; lip movement, rhythm, breathing and emotional performance must follow <Audio 1> closely.\nsummary: ${p}\nretention_analysis: Keep the performer identity consistent and strictly follow the timing, syllables and rhythm of <Audio 1>; the final soundtrack uses <Audio 1> forced.\ndetailed_description: ${p}\noverall_soundscape: Forced from <Audio 1>; no extra background music.\nnon_diegetic_music: N/A`;
  };
  const publicQuick = (q) => ({
    id: q.id, kind: q.kind, status: q.status, progress: q.progress || 0, stage: q.stage || '', prompt: q.prompt,
    seed: q.seed, model: q.model, mode: q.mode || '', quickMode: q.quickMode || '', width: q.width, height: q.height, durationSec: q.durationSec,
    frames: q.frames, bpm: q.bpm, estimateSec: q.estimateSec || 0, output: q.status === 'done' ? q.output : '', poster: q.poster || '',
    error: q.error || '', createdAt: q.createdAt, finishedAt: q.finishedAt || 0,
  });
  const quickStatus = () => ({ jobs: quickJobs.slice(0, 24).map(publicQuick), active: quickJobs.some((q) => q.status === 'running' || q.status === 'queued') });
  async function guardQuickExclusive() {
    try {
      if (await tts.holdsGpu()) throw new Error('Breeze TTS（Vulkan）正在占用显存，稍后再试或改用 CPU 模式');
    } catch (e) { if (/正在占用显存/.test(String(e.message))) throw e; }
  }
  async function runQuickVideo(q, args) {
    try {
      if (q.cancelRequested) { q.status = 'cancelled'; q.stage = '已停止'; q.finishedAt = Date.now(); saveQuickJobs(); return; }
      q.status = 'running'; q.stage = '检查本机引擎与显存'; saveQuickJobs();
      await guardQuickExclusive();
      let st = null;
      try { st = await h3.state({ allowStart: false }); } catch {}
      if (st && (st.runs || []).some((r) => r.status === 'running')) throw new Error('H3 正在渲染正式项目镜头，等它完成或排队后再试');
      if (musicJob.active || music.busy) throw new Error('ACE-Step 正在配乐，稍后再试');
      let cq = null; try { cq = await comfy.queueBusy(); } catch {}
      if (cq) throw new Error('ComfyUI 队列里已有任务（生图/配乐/修图），稍后再试');
      try { await comfy.free(); } catch {}
      const aspect = args.aspect === '9:16' || args.aspect === '1:1' ? args.aspect : '16:9';
      const quality = args.quality === 'draft' ? 'draft' : args.quality === 'uhd' ? 'uhd' : 'hd';
      const size = quickAspectSize(aspect, quality);
      const seconds = Math.max(3, Math.min(10, Math.round(Number(args.durationSec) || 5)));
      const frames = roundFrames(seconds * 24) || 124;
      const seed = Number.isFinite(Number(args.seed)) && Number(args.seed) !== 0 ? Math.round(Number(args.seed)) : Math.floor(Math.random() * 1000000);
      const out = path.join(quickRoot, q.id + '.mp4');
      const project = { id: 'quick-' + q.id, width: size.width, height: size.height, engineDefaults: { steps: 5, vramBudget: 0 } };
      const quickMode = ['t2va', 'i2v', 'multi', 'audio'].includes(args.mode) ? args.mode : 't2va';
      let shot;
      if (quickMode === 'i2v') {
        const firstFrame = quickUploadPath(args.firstFrame);
        if (!firstFrame) throw new Error('图生视频需要先上传一张首帧图片');
        shot = { id: q.id, mode: 'fl2va', firstFrame, lastFrame: '', prompt: quickPromptText(args.prompt, args.style), durationSec: seconds, frames, seed, width: size.width, height: size.height };
      } else if (quickMode === 'multi') {
        const refs = (Array.isArray(args.refImages) ? args.refImages : []).filter(Boolean).slice(0, 4).map(quickUploadPath);
        if (!refs.length) throw new Error('多主体模式至少需要上传 1 张主体参考图（建议 2–4 张）');
        shot = { id: q.id, mode: 'ref2va', refImages: refs, prompt: quickRefPromptText(args.prompt, refs.length), durationSec: seconds, frames, seed, width: size.width, height: size.height, refAudios: [] };
      } else if (quickMode === 'audio') {
        const audioRef = quickUploadPath(args.audioRef);
        if (!audioRef) throw new Error('音生视频需要先上传一段音频（建议 5–15 秒）');
        const refs = (Array.isArray(args.refImages) ? args.refImages : []).filter(Boolean).slice(0, 2).map(quickUploadPath);
        shot = { id: q.id, mode: 'ref2va', refImages: refs, refAudios: [audioRef], prompt: quickAudioPromptText(args.prompt, refs.length), durationSec: seconds, frames, seed, width: size.width, height: size.height };
      } else {
        shot = { id: q.id, mode: 't2va', prompt: quickPromptText(args.prompt, args.style), durationSec: seconds, frames, seed, width: size.width, height: size.height };
      }
      const built = await h3.buildSpec(project, shot, { outputPath: out });
      Object.assign(q, { width: size.width, height: size.height, durationSec: seconds, frames, seed, estimateSec: built.estimateSec, model: 'MiniMax H3 · tela', mode: built.spec.mode, quickMode });
      q.stage = '提交 H3 渲染（首次载入模型可能需要一两分钟）'; saveQuickJobs();
      let result;
      try { result = await h3.run(built.spec); }
      catch (e) { if (e.status === 409) throw new Error('H3 引擎已有任务在运行，稍后再试'); throw e; }
      const runId = result?.run?.id || result?.id || '';
      q.runId = runId; saveQuickJobs();
      if (q.cancelRequested) { try { await h3.cancel(runId); } catch {} throw new Error('已停止'); }
      for (let i = 0; i < 900; i += 1) {
        await sleepMs(2500);
        if (q.cancelRequested && !q.cancelSent) { q.cancelSent = true; try { await h3.cancel(runId); } catch {} }
        let runs;
        try { runs = await h3.runs({ allowStart: false }); } catch { continue; }
        const r = (runs.runs || []).find((x) => x.id === runId);
        if (!r) { if (q.cancelRequested) throw new Error('已停止'); continue; }
        if (Number.isFinite(Number(r.pct))) q.progress = Math.max(0, Math.min(99, Math.round(Number(r.pct))));
        if (r.stage) q.stage = String(r.stage);
        if (r.status === 'done') {
          if (fs.existsSync(out)) {
            q.status = 'done'; q.progress = 100; q.stage = '完成'; q.output = out; q.finishedAt = Date.now(); saveQuickJobs(); return;
          }
          throw new Error('H3 报告完成但未找到输出文件');
        }
        if (r.status === 'failed' || r.status === 'cancelled') throw new Error(q.cancelRequested ? '已停止' : (r.error || ('H3 任务' + r.status)));
      }
      throw new Error('等待 H3 任务超时');
    } catch (e) {
      if (q.cancelRequested || String(e.message || e) === '已停止') { q.status = 'cancelled'; q.stage = '已停止'; q.error = ''; }
      else { q.status = 'error'; q.stage = '失败'; q.error = String(e.message || e); }
      q.finishedAt = Date.now(); saveQuickJobs();
    }
  }
  async function runQuickImage(q, args) {
    try {
      if (q.cancelRequested) { q.status = 'cancelled'; q.stage = '已停止'; q.finishedAt = Date.now(); saveQuickJobs(); return; }
      q.status = 'running'; q.stage = '检查本机引擎与显存'; saveQuickJobs();
      await guardQuickExclusive();
      let st = null; try { st = await h3.state({ allowStart: false }); } catch {}
      if (st && (st.runs || []).some((r) => r.status === 'running')) throw new Error('H3 正在渲染，单卡串行；等它完成后再生成图片');
      if (musicJob.active || music.busy) throw new Error('ACE-Step 正在配乐，稍后再试');
      if (await comfy.queueBusy()) throw new Error('ComfyUI 队列里已有任务，稍后再试');
      const up = await comfy.ensure();
      if (!up.ok) throw new Error(up.error || 'ComfyUI 不可用，请先到套件管家安装/启动');
      if (q.cancelRequested) throw new Error('已停止');
      const map = { '1:1': [1024, 1024], '3:4': [768, 1024], '4:3': [1024, 768], '16:9': [1280, 736] };
      const [width, height] = map[args.aspect] || map['1:1'];
      const seed = Number.isFinite(Number(args.seed)) && Number(args.seed) !== 0 ? Math.round(Number(args.seed)) : Math.floor(Math.random() * 1000000);
      Object.assign(q, { width, height, seed, model: 'Krea 2 Turbo · ComfyUI', mode: 't2i' });
      const wf = buildKrea2Payload({
        prompt: args.prompt, width, height, seed, outputPrefix: 'quick/' + q.id,
        loraName: 'krea2_turbo_4step_rank_64_lora_comfyui.safetensors',
      });
      q.stage = '提交 ComfyUI 生图'; saveQuickJobs();
      const promptId = await comfy.submit(wf);
      q.promptId = promptId; q.progress = 20; saveQuickJobs();
      let images;
      try { images = await comfy.waitImages(promptId, 300000, () => !!q.cancelRequested); }
      finally { try { await comfy.free(); } catch {} }
      const out = path.join(quickRoot, q.id + '.png');
      await comfy.saveImage(images[0], out);
      q.status = 'done'; q.progress = 100; q.stage = '完成'; q.output = out; q.finishedAt = Date.now(); saveQuickJobs();
    } catch (e) {
      if (q.cancelRequested || String(e.message || e) === '已停止') { q.status = 'cancelled'; q.stage = '已停止'; q.error = ''; }
      else { q.status = 'error'; q.stage = '失败'; q.error = String(e.message || e); }
      q.finishedAt = Date.now(); saveQuickJobs();
    }
  }
  async function runQuickMusic(q, args) {
    try {
      if (q.cancelRequested) { q.status = 'cancelled'; q.stage = '已停止'; q.finishedAt = Date.now(); saveQuickJobs(); return; }
      q.status = 'running'; q.stage = '检查本机引擎与显存'; saveQuickJobs();
      await guardQuickExclusive();
      let st = null; try { st = await h3.state({ allowStart: false }); } catch {}
      if (st && (st.runs || []).some((r) => r.status === 'running')) throw new Error('H3 正在渲染，单卡串行；等它完成后再生成音乐');
      if (musicJob.active || music.busy) throw new Error('ACE-Step 正在配乐（占显存），稍后再试');
      if (await comfy.queueBusy()) throw new Error('ComfyUI 队列里已有任务，稍后再试');
      const durationSec = Math.max(5, Math.min(120, Math.round(Number(args.durationSec) || 20)));
      const bpm = Math.max(30, Math.min(240, Math.round(Number(args.bpm) || 90)));
      const seed = Number.isFinite(Number(args.seed)) && Number(args.seed) !== 0 ? Math.round(Number(args.seed)) : Math.floor(Math.random() * 1000000);
      Object.assign(q, { durationSec, bpm, seed, model: 'ACE-Step 1.5 · ComfyUI', mode: 'music' });
      if (q.cancelRequested) throw new Error('已停止');
      musicJob.active = true; q.stage = 'ACE-Step 编曲生成中'; q.progress = 15; saveQuickJobs();
      try {
        const out = await music.generate({
          prompt: args.prompt, durationSec, seed, bpm, steps: 8, lyrics: String(args.lyrics || ''), filenamePrefix: 'audio/quick-' + q.id, timeoutMs: 1800000,
          shouldStop: () => !!q.cancelRequested,
          onPromptId: (pid) => { q.promptId = pid; saveQuickJobs(); },
        });
        fs.mkdirSync(quickRoot, { recursive: true });
        const dst = path.join(quickRoot, q.id + '.flac');
        fs.writeFileSync(dst, out.buf);
        q.status = 'done'; q.progress = 100; q.stage = '完成'; q.output = dst; q.finishedAt = Date.now(); saveQuickJobs();
      } finally { musicJob.active = false; }
    } catch (e) {
      if (q.cancelRequested || String(e.message || e) === '已停止') { q.status = 'cancelled'; q.stage = '已停止'; q.error = ''; }
      else { q.status = 'error'; q.stage = '失败'; q.error = String(e.message || e); }
      q.finishedAt = Date.now(); saveQuickJobs();
    }
  }
  function startQuick(kind, args = {}) {
    const k = kind === 'video' || kind === 'image' || kind === 'music' ? kind : '';
    if (!k) throw new Error('kind 必须是 video / image / music');
    const prompt = String(args.prompt || '').trim();
    if (!prompt) throw new Error(k === 'music' ? '写一点音乐描述（风格/情绪/配器/速度，英文 tags 更稳）' : '提示词不能为空');
    if (prompt.length > 6000) throw new Error('提示词过长（上限 6000 字）');
    if (quickJobs.some((q) => q.status === 'running' || q.status === 'queued')) throw new Error('已有快速生成任务在跑，等它完成再提交下一条');
    if (k === 'video') {
      if (musicJob.active || music.busy) throw new Error('ACE-Step 正在配乐，稍后再生成视频');
    }
    const q = { id: 'q' + Date.now().toString(36) + Math.floor(Math.random() * 100).toString(36).padStart(2, '0'), kind: k, status: 'queued', progress: 0, stage: '准备', prompt, seed: 0, createdAt: Date.now() };
    q.__args = args;
    quickJobs.unshift(q);
    quickJobs = quickJobs.slice(0, 60);
    saveQuickJobs();
    const job = k === 'video' ? runQuickVideo : k === 'image' ? runQuickImage : runQuickMusic;
    Promise.resolve().then(() => job(q, args));
    return publicQuick(q);
  }

  /** 生成角色参考图（Krea-2 Turbo 文生图）：资产卡规格；ComfyUI 内部 API，不打开 webui。 */
  async function generateRefImage(projectId, characterId, opts = {}) {
    const p = store.getProject(projectId);
    const c = p.cast.find((x) => x.id === characterId || x.name === characterId);
    if (!c) throw new Error(`角色不存在: ${characterId}`);
    try {
      const st = await h3.state({ allowStart: false });
      if ((st.runs || []).some((r) => r.status === 'running')) throw new Error('H3 正在渲染：单卡串行，等它完成再生成参考图');
    } catch (e) { if (/H3 正在渲染/.test(String(e.message))) throw e; }
    if (await tts.holdsGpu()) throw new Error('Breeze TTS（Vulkan）正占显存：等它退出或改用 CPU 后再生成参考图');
    if (await comfy.queueBusy()) throw new Error('ComfyUI 队列里已有任务，稍后再试');
    const up = await comfy.ensure();
    if (!up.ok) throw new Error(up.error || 'ComfyUI 不可用');
    const prompt = assetCardPrompt(c.appearance, opts.extra || '', styleClause(p));
    const seed = Number.isFinite(Number(opts.seed)) ? Number(opts.seed) : Math.floor(Math.random() * 1000000);
    const wf = buildKrea2Payload({
      prompt,
      width: Number(opts.width) || 768,
      height: Number(opts.height) || 1024,
      seed,
      outputPrefix: 'drama-ref/' + p.id + '-' + c.id,
      loraName: opts.useLora === false ? '' : 'krea2_turbo_4step_rank_64_lora_comfyui.safetensors',
    });
    const promptId = await comfy.submit(wf);
    let images;
    try {
      images = await comfy.waitImages(promptId, 300000);
    } finally {
      try { await comfy.free(); } catch {}
    }
    const dst = path.join(store.projectDir(p.id), 'assets', 'characters', `${c.id}-${Date.now().toString(36)}.png`);
    await comfy.saveImage(images[0], dst);
    store.updateCast(p.id, c.id, { refImage: dst });
    return { image: dst, seed, prompt, width: Number(opts.width) || 768, height: Number(opts.height) || 1024 };
  }

  /** 生成场景 / 道具 / 服装参考图（Krea-2 Turbo）。 */
  async function generateAssetImage(projectId, assetId, opts = {}) {
    const p = store.getProject(projectId);
    const a = (p.assets || []).find((x) => x.id === assetId);
    if (!a) throw new Error(`资产不存在: ${assetId}`);
    try {
      const st = await h3.state({ allowStart: false });
      if ((st.runs || []).some((r) => r.status === 'running')) throw new Error('H3 正在渲染：单卡串行，等它完成再生成资产图');
    } catch (e) { if (/H3 正在渲染/.test(String(e.message))) throw e; }
    if (await tts.holdsGpu()) throw new Error('Breeze TTS（Vulkan）正占显存：等它退出或改用 CPU 后再生成资产图');
    if (await comfy.queueBusy()) throw new Error('ComfyUI 队列里已有任务，稍后再试');
    const up = await comfy.ensure();
    if (!up.ok) throw new Error(up.error || 'ComfyUI 不可用');
    const prompt = assetPrompt(a.kind, a.description, styleClause(p), opts.extra || '');
    const seed = Number.isFinite(Number(opts.seed)) ? Number(opts.seed) : Math.floor(Math.random() * 1000000);
    const defW = a.kind === 'scene' ? 1024 : 768;
    const defH = a.kind === 'scene' ? 576 : a.kind === 'prop' ? 768 : 1024;
    const wf = buildKrea2Payload({
      prompt, width: Number(opts.width) || defW, height: Number(opts.height) || defH, seed,
      outputPrefix: 'drama-assets/' + p.id + '-' + a.id,
      loraName: opts.useLora === false ? '' : 'krea2_turbo_4step_rank_64_lora_comfyui.safetensors',
    });
    const promptId = await comfy.submit(wf);
    let images;
    try { images = await comfy.waitImages(promptId, 300000); } finally { try { await comfy.free(); } catch {} }
    const dst = path.join(store.projectDir(p.id), 'assets', 'refs', `${a.id}-${Date.now().toString(36)}.png`);
    await comfy.saveImage(images[0], dst);
    store.updateAsset(p.id, a.id, { refImage: dst });
    return { image: dst, seed, prompt };
  }

  /** 整集配乐：ACE-Step 1.5 turbo（ComfyUI 原生节点）。仅在成片阶段一次性生成一条连续 BGM。 */
  async function generateMusic(projectId, args = {}) {
    const p = store.getProject(projectId);
    if (musicJob.active || music.busy) throw new Error('ACE-Step 正在配乐，稍等它完成');
    const prompt = String(args.prompt || '').trim();
    if (!prompt) throw new Error('prompt 不能为空：写整集配乐的英文 tags（风格/情绪/配器/速度），如 epic cinematic orchestral score, dark heroic, 90 bpm, low brass, taiko drums, racing strings, instrumental');
    try {
      const st = await h3.state({ allowStart: false });
      if ((st.runs || []).some((r) => r.status === 'running')) throw new Error('H3 正在渲染：单卡串行，等它完成再生成配乐');
    } catch (e) { if (/H3 正在渲染/.test(String(e.message))) throw e; }
    if (await tts.holdsGpu()) throw new Error('Breeze TTS（Vulkan）正占显存：等它退出或改用 CPU 后再生成配乐');
    if (await comfy.queueBusy()) throw new Error('ComfyUI 队列里已有任务（可能在生图），稍后再试配乐');
    const durationSec = Math.max(5, Math.min(300, Math.round(Number(args.durationSec) || Number(p.episodeDurationSec) || 30)));
    const seed = Number.isFinite(Number(args.seed)) ? Math.round(Number(args.seed)) : 42;
    const bpm = Math.max(30, Math.min(240, Math.round(Number(args.bpm) || 90)));
    const keyscale = String(args.keyscale || 'D minor');
    const steps = Math.max(4, Math.min(50, Math.round(Number(args.steps) || 8)));
    const lyrics = String(args.lyrics || '');
    musicJob.active = true;
    try {
      const out = await music.generate({ prompt, durationSec, seed, bpm, keyscale, steps, lyrics, filenamePrefix: `audio/drama-${p.id}-${seed}`, timeoutMs: 1800000 });
      const dst = path.join(store.projectDir(p.id), 'assets', 'music', `${p.id}-bgm-${Date.now().toString(36)}.flac`);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, out.buf);
      let actualSec = 0;
      try { actualSec = Math.round((await media.ffprobeDuration(dst)) * 100) / 100; } catch {}
      const volume = args.volume !== undefined ? Math.max(0, Math.min(1, Number(args.volume) || 0)) : Number(p.bgmVolume) || 0.18;
      store.updateProject(p.id, { bgmPath: dst, bgmVolume: volume });
      return {
        ok: true, path: dst, durationSec: actualSec, requestedSec: durationSec, prompt, seed, bpm, keyscale, volume,
        engine: 'ACE-Step 1.5 turbo AIO（ComfyUI 内置节点）',
        hint: '已写入项目 bgmPath / bgmVolume；runAssembly 会自动整段混入并淡入淡出，也可显式传 bgmPath/bgmVolume。',
      };
    } finally {
      musicJob.active = false;
    }
  }

  /* ---------------------------------------------------- source import */

  async function readSourceFile(file) {
    const ext = path.extname(file).toLowerCase();
    if (ext === '.txt' || ext === '.md') return { type: ext.slice(1), text: fs.readFileSync(file, 'utf8') };
    if (ext === '.docx') {
      const tmp = path.join(cfg.projectsRoot, '.tmp-import-' + Date.now().toString(36));
      fs.mkdirSync(tmp, { recursive: true });
      const zip = path.join(tmp, 'src.zip');
      fs.copyFileSync(file, zip);
      const outDir = path.join(tmp, 'x');
      await new Promise((resolve, reject) => {
        const child = spawn('powershell.exe', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${outDir.replace(/'/g, "''")}' -Force`], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
        let err = '';
        child.stderr.on('data', (d) => { err += d.toString(); });
        child.on('error', reject);
        child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('docx 解压失败: ' + err.slice(-300)))));
      });
      const xml = fs.readFileSync(path.join(outDir, 'word', 'document.xml'), 'utf8');
      const text = xml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
      fs.rmSync(tmp, { recursive: true, force: true });
      return { type: 'docx', text };
    }
    throw new Error('目前支持 .txt / .md / .docx 小说或剧本文件');
  }

  async function importSource(args) {
    const file = String(args.filePath || '').trim();
    const fileName = String(args.fileName || (file ? path.basename(file) : '')).trim();
    const pasted = typeof args.text === 'string' ? args.text : '';
    const b64 = typeof args.contentBase64 === 'string' ? args.contentBase64.trim().replace(/^data:[^,]*,/, '') : '';
    if (!file && !pasted.trim() && !b64) throw new Error('请粘贴小说/剧本文字，或选择一个本地文件（.txt / .md / .docx）');
    if (pasted.length > 2000000) throw new Error('粘贴文本过长（上限 200 万字符）；请改用文件导入');
    let type = '';
    let text = '';
    let tmpFile = '';
    let original = fileName || '粘贴文本';
    if (pasted.trim()) {
      text = pasted;
      const pe = path.extname(fileName).toLowerCase();
      type = pe === '.md' ? 'md' : 'txt';
    } else if (b64) {
      const buf = Buffer.from(b64, 'base64');
      if (!buf.length) throw new Error('文件内容为空或无法解码');
      const fe = path.extname(fileName).toLowerCase();
      const ext = ['.txt', '.md', '.docx'].includes(fe) ? fe : '.txt';
      fs.mkdirSync(cfg.projectsRoot, { recursive: true });
      tmpFile = path.join(cfg.projectsRoot, '.tmp-import-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + ext);
      fs.writeFileSync(tmpFile, buf);
      try { const r = await readSourceFile(tmpFile); type = r.type; text = r.text; }
      catch (e) { try { fs.unlinkSync(tmpFile); } catch {} throw e; }
      original = fileName || ('上传文件' + ext);
    } else {
      if (!fs.existsSync(file)) throw new Error(`文件不存在: ${file}`);
      const r = await readSourceFile(file);
      type = r.type; text = r.text; original = file;
    }
    if (!text.trim()) throw new Error('导入内容为空');
    let p = args.projectId ? store.getProject(args.projectId) : null;
    if (!p) {
      const firstLine = text.split(/\r?\n/).find((l) => l.trim()) || '';
      const fallbackName = fileName && fileName !== '粘贴文本' ? path.basename(fileName, path.extname(fileName)) : '';
      const title = String(args.title || '').trim() || firstLine.replace(/^#+\s*/, '').trim().slice(0, 40) || fallbackName || '未命名短剧';
      p = store.createProject({ title, synopsis: text.replace(/\s+/g, ' ').slice(0, 200), aspect: args.aspect });
    }
    const dir = store.projectDir(p.id);
    fs.mkdirSync(path.join(dir, 'source'), { recursive: true });
    const srcExt = tmpFile ? path.extname(tmpFile) : (file ? path.extname(file).toLowerCase() : (type === 'md' ? '.md' : '.txt'));
    const dest = path.join(dir, 'source', 'source-' + Date.now().toString(36) + (srcExt || '.txt'));
    try {
      if (pasted.trim()) fs.writeFileSync(dest, text, 'utf8');
      else if (tmpFile) fs.copyFileSync(tmpFile, dest);
      else fs.copyFileSync(file, dest);
    } finally {
      if (tmpFile) { try { fs.unlinkSync(tmpFile); } catch {} }
    }
    p.source = { path: dest, original, type, chars: text.length, importedAt: new Date().toISOString() };
    store.saveProject(p);
    const chapters = (text.match(/第[0-9一二三四五六七八九十百千]+[章集节回]/g) || []).length;
    const scenes = (text.match(/场次|Scene\s*\d|INT\.|EXT\./gi) || []).length;
    return {
      projectId: p.id,
      source: p.source,
      chapters,
      scenes,
      excerpt: text.slice(0, 1200),
      next: '按技能 references/adaptation-guide.md 做改编分析：提主线、合并角色、砍支线、压缩成钩子-冲突-反转结构；改编方案给用户确认后再写剧本',
    };
  }

  /* ------------------------------------------- workspace / chat link */

  /** 反向连带：工作区被用户在别处删除时，连带删除项目。 */
  function reconcileWorkspaces() {
    const reg = ctx.workspaceRegistry;
    if (!reg) return;
    for (const summary of store.listProjects()) {
      let p;
      try { p = store.getProject(summary.id); } catch { continue; }
      if (!p.workspaceId) continue;
      if (reg.get(p.workspaceId)) continue;
      try { store.deleteProject(p.id); } catch {}
    }
  }

  function kickoffText(p) {
    return [
      `你是这部 AI 短剧的导演助手。当前项目：《${p.title}》（项目 id: ${p.id}）。`,
      p.synopsis ? `故事梗概：${p.synopsis}` : '',
      `当前阶段：${p.stage}。已选：${p.episodes} 集 · 每集约 ${p.episodeDurationSec} 秒 · 风格「${p.style === 'custom' ? (p.styleCustom || '自定义') : ((STYLES[p.style] && STYLES[p.style].label) || '未选')}」· 画幅 ${p.aspect}。已建角色 ${p.cast.length} 个、分镜 ${p.shots.length} 个。`,
      p.source ? `已导入原著/剧本：${p.source.original}（${p.source.chars} 字），改编分析见技能 references/adaptation-guide.md。` : '',
      '请加载 drama-director 技能。先检查制作方案（集数/单集时长/风格/画幅/题材/受众）是否有未确定项：有就用问答方式一次问清并等我确认，确认前不要写剧本或生成任何内容。',
    ].filter(Boolean).join('\n');
  }

  async function prepareChat(projectId) {
    const p = store.getProject(projectId);
    const dir = store.projectDir(p.id);
    let wid = p.workspaceId;
    if (!wid || !ctx.workspaceRegistry.get(wid)) {
      const ws = await ctx.workspaceRegistry.create(dir, '短剧·' + p.title);
      wid = ws.id;
      store.updateProject(p.id, { workspaceId: wid });
    }
    return { workspaceId: wid, sessionId: p.sessionId || '', kickoff: kickoffText(store.getProject(p.id)) };
  }

  async function deleteProjectCascade(projectId) {
    const p = store.getProject(projectId);
    const reg = ctx.workspaceRegistry;
    if (p.workspaceId && reg.get(p.workspaceId)) {
      try { await reg.archiveAllSessions(p.workspaceId, { stopActivity: true }); } catch {}
      try { await reg.delete(p.workspaceId); } catch {}
    }
    return store.deleteProject(projectId);
  }

  /* ------------------------------------------- shot rendering core */

  function shotVersions(s) {
    if (Array.isArray(s.versions) && s.versions.length) return s.versions;
    if (s.output) return [{ n: 1, output: s.output, runId: s.runId || '', seed: s.seed, mode: s.mode, audioRoute: s.audioRoute || '', at: s.updatedAt || '' }];
    return [];
  }

  function hdSize(p) {
    if (p.aspect === '16:9') return { width: 1920, height: 1088 };
    if (p.aspect === '1:1') return { width: 1440, height: 1440 };
    return { width: 1152, height: 2048 };
  }

  /**
   * 选出镜头要用的场景/道具/服装垫图。
   * - prompt 中 {{asset:a1}} 占位符：强制引用（缺图报错）
   * - shot.assetIds 非空：按该清单引用（缺图报错）
   * - 都为空：自动匹配（scene 资产名与镜头 scene 相同/包含；prop/costume 资产名出现在 scene/blocking/title/prompt）
   */
  function selectShotAssets(p, s) {
    const prompt = String(s.prompt || '');
    const tokens = [...new Set([...prompt.matchAll(/\{\{\s*asset:([\w-]+)\s*\}\}/g)].map((m) => m[1]))];
    const explicit = Array.isArray(s.assetIds) ? s.assetIds.map((x) => String(x)) : [];
    const byId = new Map((p.assets || []).map((a) => [a.id, a]));
    const problems = [];
    const selected = new Set();
    const hasImg = (a) => !!(a && a.refImage && fs.existsSync(a.refImage));
    for (const id of explicit) {
      const a = byId.get(id);
      if (!a) problems.push(`assetIds 引用的资产不存在: ${id}`);
      else if (!hasImg(a)) problems.push(`assetIds 里的资产 ${a.id}「${a.name}」还没有已生成的参考图：先 drama_asset.generate {projectId, assetId:"${a.id}"}`);
      else selected.add(id);
    }
    for (const id of tokens) {
      const a = byId.get(id);
      if (!a) problems.push(`占位符 {{asset:${id}}} 对应的资产不存在`);
      else if (!hasImg(a)) problems.push(`占位符 {{asset:${id}}} 对应的资产「${a.name}」还没有已生成的参考图：先 drama_asset.generate {projectId, assetId:"${id}"}`);
      else selected.add(id);
    }
    if (!explicit.length) {
      const sc = String(s.scene || '').trim();
      const hay = `${sc} ${s.title || ''} ${s.blocking || ''} ${prompt}`;
      for (const a of p.assets || []) {
        if (!hasImg(a)) continue;
        const nm = String(a.name || '').trim();
        if (!nm) continue;
        let hit = false;
        if (a.kind === 'scene') hit = !!sc && (sc === nm || sc.includes(nm) || nm.includes(sc));
        else hit = hay.includes(nm);
        if (hit) selected.add(a.id);
      }
    }
    return {
      tokens, explicit, problems,
      selectedAssets: (p.assets || []).filter((a) => selected.has(a.id)),
    };
  }

  /** 提交一个镜头（版本化输出）。opts.width/height 用于高清重渲染。 */
  async function submitShot(projectId, shotId, opts = {}) {
    const p = store.getProject(projectId);
    let s = p.shots.find((x) => x.id === shotId);
    if (!s) throw new Error(`镜头不存在: ${shotId}`);
    if (!s.prompt?.trim()) throw new Error('镜头提示词为空，先用 drama_shots.update 写 H3 结构提示词');
    if (s.mode === 'fl2va' && !s.firstFrame && opts.chainFromPrev !== false) {
      try {
        await chainFromPrev(projectId, shotId);
        s = store.getProject(projectId).shots.find((x) => x.id === shotId);
      } catch (err) {
        throw new Error(`fl2va 需要首帧；自动取上一镜尾帧失败：${err.message}。先完成上一镜，或传 autoChain=false 并手动设 firstFrame`);
      }
    }
    const gl = groupLint(s);
    if (gl.errors.length) throw new Error(`分组分镜预检未通过：${gl.errors.join('；')}`);
    const camGate = cameraLintPrompt(s.prompt);
    if (camGate.warnings.length && !opts.skipCameraGate) {
      throw new Error(`镜头语言预检未通过（先改 prompt 再生成，避免抽卡）：${camGate.warnings.join('；')}。见 references/camera-grammar.md §10。确实要强行生成可传 drama_render.submit 的 skipCameraGate=true（不推荐）`);
    }
    const route = s.audioRoute || (s.mode === 'ref2va' ? 'timbre' : 'native');
    const voiceAudios = [];
    const castEntries = [];
    if (s.mode === 'ref2va') {
      if (route === 'tts') {
        if (!s.ttsAudio || !fs.existsSync(s.ttsAudio)) throw new Error('audioRoute=tts 但缺少配音音频：先 drama_tts.generate（带 shotId）生成台词配音');
        voiceAudios.push(s.ttsAudio);
      } else if (route === 'timbre') {
        for (const line of s.dialogue || []) {
          const c = p.cast.find((x) => x.id === line.character || x.name === line.character);
          if (!c || !c.voiceId) continue;
          try {
            const v = store.getVoice(c.voiceId);
            if (v.audio && fs.existsSync(v.audio) && !voiceAudios.includes(v.audio)) voiceAudios.push(v.audio);
          } catch {}
        }
      }
      const shotSz = String(s.shotSize || '');
      const gList = Array.isArray(s.groupShots) ? s.groupShots : [];
      const groupAllWide = gList.length > 1 && gList.every((g) => /\b(wide|full|full[- ]?body|medium[- ]wide|two[- ]?shot|tracking)\b/i.test(String(g.shotSize || '')));
      const wideFrame = groupAllWide || (!/multi[- ]shot/i.test(shotSz) && /\b(wide|full|full[- ]?body|medium[- ]wide|two[- ]?shot|tracking)\b/i.test(shotSz));
      for (const line of s.dialogue || []) {
        if (line.noRef) continue;
        const c = p.cast.find((x) => x.id === line.character || x.name === line.character);
        if (!c) continue;
        // 胸像卡用于中近景/对话特写；wide/full/全身动作优先用 refFullImage，缺省再回退 refImage
        const candidates = wideFrame ? [c.refFullImage, c.refImage] : [c.refImage, c.refFullImage];
        const chosen = candidates.find((f) => f && fs.existsSync(f));
        if (chosen && !castEntries.some((x) => x.path === chosen)) castEntries.push({ path: chosen, characterId: c.id, name: c.name });
      }
    }
    const versions = shotVersions(s);
    const versionNo = versions.length + 1;
    const outPath = path.join(cfg.outputsRoot, 'drama', p.id, `${s.id}-v${versionNo}.mp4`);
    const refEntries = [];
    const addRef = (filePath, meta) => {
      let idx = refEntries.findIndex((r) => r.path === filePath);
      if (idx < 0) { refEntries.push({ path: filePath, ...meta }); idx = refEntries.length - 1; }
      return idx;
    };
    for (const x of s.refImages || []) {
      if (!x || !fs.existsSync(x)) throw new Error(`镜头 refImages 里的文件不存在: ${x}`);
      addRef(x, { source: 'shot.refImages' });
    }
    if (s.mode === 'ref2va') for (const c of castEntries) addRef(c.path, { source: 'cast', characterId: c.characterId, name: c.name });
    const assetSel = selectShotAssets(p, s);
    const assetEntries = [];
    if (s.mode === 'ref2va') {
      if (assetSel.problems.length) throw new Error('资产垫图预检未通过：' + assetSel.problems.join('；'));
      for (const a of assetSel.selectedAssets) {
        const idx = addRef(a.refImage, { source: 'asset', assetId: a.id, kind: a.kind, name: a.name });
        if (!assetEntries.some((x) => x.assetId === a.id)) assetEntries.push({ assetId: a.id, kind: a.kind, name: a.name, path: a.refImage, pictureIndex: idx + 1 });
      }
    } else if (assetSel.tokens.length) {
      throw new Error(`提示词用了 {{asset:…}} 垫图占位符，但当前 mode=${s.mode} 不支持参考图；改用 mode=ref2va（ref2va 不能与 firstFrame/chain 混用）或用 t2va/fl2va 纯文本描述`);
    }
    if (refEntries.length > 9) throw new Error(`参考图共 ${refEntries.length} 张，超过 H3 上限 9 张：减少 explicit refImages / 对白角色 / 资产垫图`);
    let promptResolved = String(s.prompt || '');
    for (const id of assetSel.tokens) {
      const hit = assetEntries.find((a) => a.assetId === id);
      if (!hit) throw new Error(`提示词占位符 {{asset:${id}}} 没有可用垫图：先用 drama_asset.generate 生成该资产参考图`);
      const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      promptResolved = promptResolved.replace(new RegExp('\\{\\{\\s*asset:' + esc + '\\s*\\}\\}', 'g'), `<Picture ${hit.pictureIndex}>`);
    }
    const autoAssetAdvice = s.mode !== 'ref2va' && assetSel.selectedAssets.length
      ? `项目里有 ${assetSel.selectedAssets.length} 张场景/道具垫图（${assetSel.selectedAssets.map((a) => `${a.id}:${a.name}`).join('、')}），但本镜 mode=${s.mode} 不接收参考图；想挂垫图请改 mode=ref2va（ref2va 不能与首尾帧/chain 混用）`
      : '';
    const fullRefImages = refEntries.map((r) => r.path);
    const pictureMap = refEntries.map((r, i) => ({
      index: i + 1, source: r.source,
      ...(r.characterId ? { characterId: r.characterId, name: r.name } : {}),
      ...(r.assetId ? { assetId: r.assetId, kind: r.kind, name: r.name } : {}),
      file: r.path,
    }));
    const shotForSpec = {
      ...s, audioRoute: route,
      prompt: promptResolved,
      refAudios: route === 'tts' ? [] : (s.refAudios || []),
      refImages: fullRefImages,
      ...(opts.width ? { width: opts.width } : {}),
      ...(opts.height ? { height: opts.height } : {}),
    };
    const { spec, lint, estimateSec } = await h3.buildSpec(p, shotForSpec, { voiceAudios, outputPath: outPath });
    if (autoAssetAdvice) lint.warnings.push(autoAssetAdvice);
    for (const w of gl.warnings) lint.warnings.push(w);
    if (lint.errors.length) throw new Error(`镜头预检未通过：${lint.errors.join('；')}`);
    if (spec.mode === 'ref2va' && (spec.width * spec.height) / 1e6 >= 1.5) lint.warnings.push('ref2va 在超清分辨率（≥1.5MP）不走分窗解码（h3-studio 只对 t2va/fl2va 分窗），12GB 卡可能极慢或 OOM——建议改用 t2va/fl2va，或降到高清档（竖屏 864×1536 / 横屏 1280×736）');
    if (spec.mode === 'ref2va' && !spec.refImages.length && !spec.refAudios.length) throw new Error('ref2va 至少需要 1 个参考（角色参考图或音色）；无参考请改 mode=t2va');
    if (await tts.holdsGpu()) throw new Error('Breeze TTS（Vulkan）正占用显存：等它退出或关闭 breeze-server 后再提交 H3；CPU 模式不占显存可并行');
    if (musicJob.active) throw new Error('ACE-Step 正在配乐（占显存）：等配乐完成再提交 H3；配乐在成片阶段进行，别和逐镜渲染并行');
    if (await comfy.queueBusy()) throw new Error('ComfyUI 正在生图/配乐（占显存）：等它完成再提交 H3');
    try { await comfy.free(); } catch {}
    let result;
    try {
      result = await h3.run(spec);
    } catch (err) {
      if (err.status === 409) throw new Error(`引擎已有任务在跑（${err.data?.runId || ''}），先 drama_render sync/cancel 或等待完成`);
      throw err;
    }
    const runId = result.run?.id || '';
    const versionsNext = [...versions, { n: versionNo, output: outPath, runId, seed: spec.seed, mode: spec.mode, audioRoute: route, at: new Date().toISOString(), width: spec.width, height: spec.height, hd: !!(opts.width || opts.height) }];
    store.updateShot(p.id, s.id, { status: 'running', runId, output: outPath, error: '', startedAt: Date.now(), estimateSec, versions: versionsNext });
    return {
      runId, outputPath: spec.outputPath, mode: spec.mode, width: spec.width, height: spec.height, frames: spec.frames, estimateSec, warnings: lint.warnings,
      attached: { voices: voiceAudios, castImages: castEntries.map((c) => c.path), assetImages: assetEntries, pictureMap, promptPlaceholdersResolved: assetSel.tokens.length },
      version: versionNo,
      next: '生成中；用 drama_render.sync 同步结果，或 status 看进度' + (assetSel.tokens.length ? `（已将 ${assetSel.tokens.length} 个 {{asset:…}} 占位符解析为 <Picture N>）` : ''),
    };
  }

  /** 把上一镜（同集）尾帧设为这一镜 firstFrame，t2va 自动切 fl2va。 */
  async function chainFromPrev(projectId, shotId) {
    const p = store.getProject(projectId);
    const cur = p.shots.find((x) => x.id === shotId);
    if (!cur) throw new Error(`镜头不存在: ${shotId}`);
    const ep = Number(cur.episode) || 1;
    const arr = p.shots.filter((s) => (Number(s.episode) || 1) === ep).sort((a, b) => (a.index || 0) - (b.index || 0));
    const idx = arr.findIndex((x) => x.id === shotId);
    if (idx <= 0) throw new Error('这一镜是本集第一镜，没有上一镜可衔接');
    const prev = arr[idx - 1];
    if (!prev.output || !fs.existsSync(prev.output)) throw new Error(`上一镜 ${prev.id} 还没有完成的成片`);
    if (cur.mode === 'ref2va') throw new Error('这一镜是 ref2va：H3 不允许首尾帧与参考素材混用；请先改 mode=fl2va');
    const dst = path.join(store.projectDir(p.id), 'frames', `${cur.id}-first-from-${prev.id}.png`);
    await media.extractFrame(prev.output, dst, 'last');
    const updates = { firstFrame: dst };
    let modeChanged = false;
    if (cur.mode === 't2va') { updates.mode = 'fl2va'; modeChanged = true; }
    const u = store.updateShot(p.id, cur.id, updates);
    return { shot: { id: u.id, mode: u.mode, firstFrame: dst, episode: u.episode }, from: prev.id, modeChanged, hint: modeChanged ? '已把 mode 改成 fl2va：提示词开头要写 FL2VA 对齐句（How the reference pictures align with the target video — …），描述从首帧画面继续发展' : '已用上一镜尾帧作 firstFrame；确认提示词从该画面继续' };
  }

  /**
   * 组内文字切点实测：ffmpeg scene detection → 与 groupShots.atSec 最近匹配，
   * 回写 actualCutsSec / detectedCutsSec / cutDeltasSec / cutWarnings / cutCheckedAt。
   * 容差 0.6s；实际切点通常比文字晚 0.04–0.38s（H3 时间不是帧精确）。字幕/台词按实测值校正。
   */
  async function validateShotCuts(projectId, shotId) {
    const p = store.getProject(projectId);
    const s = p.shots.find((x) => x.id === shotId);
    if (!s) throw new Error(`镜头不存在: ${shotId}`);
    if (!isGroupShot(s)) return null;
    if (!s.output || !fs.existsSync(s.output)) throw new Error(`镜头 ${s.id} 还没有完成的输出，无法校验切点`);
    const expected = groupCutTimes(s);
    const det = await media.detectSceneCuts(s.output, { threshold: 0.12 });
    const used = new Set();
    const matched = [];
    for (const ex of expected) {
      let best = -1; let bestAbs = Infinity;
      det.cuts.forEach((c, idx) => {
        if (used.has(idx)) return;
        const d = Math.abs(c.t - ex);
        if (d <= 0.9 && d < bestAbs) { best = idx; bestAbs = d; }
      });
      if (best >= 0) {
        used.add(best);
        const c = det.cuts[best];
        matched.push({ expectedSec: ex, actualSec: Math.round(c.t * 1000) / 1000, deltaSec: Math.round((c.t - ex) * 1000) / 1000, score: c.score });
      } else {
        matched.push({ expectedSec: ex, actualSec: null, deltaSec: null, missing: true });
      }
    }
    const warnings = [];
    for (const m of matched) {
      if (m.missing) warnings.push(`预期切点 ${m.expectedSec}s 在 ±0.9s 内未检测到 scene cut（±0.6s 内人工核对）`);
      else if (Math.abs(m.deltaSec) > 0.6) warnings.push(`切点偏差 ${m.deltaSec > 0 ? '+' : ''}${m.deltaSec}s > 容差 0.6s（预期 ${m.expectedSec}s / 实测 ${m.actualSec}s）`);
    }
    const actualCutsSec = matched.filter((m) => m.actualSec !== null).map((m) => m.actualSec);
    const cutDeltasSec = matched.filter((m) => m.deltaSec !== null).map((m) => m.deltaSec);
    const detectedCutsSec = det.cuts.map((c) => Math.round(c.t * 1000) / 1000);
    store.updateShot(projectId, s.id, { actualCutsSec, detectedCutsSec, cutDeltasSec, cutWarnings: warnings, cutCheckedAt: new Date().toISOString() });
    return { shotId: s.id, expectedSec: expected, actualCutsSec, cutDeltasSec, cutWarnings: warnings, matched, detectedCutsSec, toleranceSec: 0.6, checkedAt: new Date().toISOString() };
  }

  /* -------------------------------------------------- render queue */

  const renderQueue = { items: [], current: null, done: 0, failed: 0, total: 0, active: false, totalEstimateSec: 0, lastError: '', cancel: false };
  const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

  function queueSnapshot() {
    return {
      active: renderQueue.active, total: renderQueue.total, done: renderQueue.done, failed: renderQueue.failed,
      remaining: renderQueue.items.length, current: renderQueue.current ? { shotId: renderQueue.current.shotId, projectId: renderQueue.current.projectId, attempt: renderQueue.current.attempt || 1 } : null,
      totalEstimateSec: renderQueue.totalEstimateSec, lastError: renderQueue.lastError,
    };
  }

  async function waitForRun(runId) {
    for (let i = 0; i < 900; i += 1) {
      await sleepMs(4000);
      let runs;
      try { runs = await h3.runs({ allowStart: false }); } catch { continue; }
      const r = (runs.runs || []).find((x) => x.id === runId);
      if (!r) continue;
      if (r.status === 'done') return { status: 'done' };
      if (r.status === 'failed' || r.status === 'cancelled') return { status: 'failed', error: r.error || r.status };
    }
    return { status: 'failed', error: '等待超时' };
  }

  async function pumpQueue() {
    if (renderQueue.active) return;
    renderQueue.active = true;
    try {
      while (renderQueue.items.length && !renderQueue.cancel) {
        const item = renderQueue.items.shift();
        let pj;
        try { pj = store.getProject(item.projectId); } catch { renderQueue.failed += 1; continue; }
        if (!pj.shots.find((x) => x.id === item.shotId)) { renderQueue.failed += 1; continue; }
        renderQueue.current = { projectId: item.projectId, shotId: item.shotId, attempt: 1 };
        let ok = false; let lastErr = '';
        for (let attempt = 0; attempt < 2 && !ok && !renderQueue.cancel; attempt += 1) {
          try {
            for (let k = 0; k < 180; k += 1) {
              try { const st = await h3.state({ allowStart: false }); if (!(st.runs || []).some((r) => r.status === 'running')) break; } catch {}
              await sleepMs(5000);
            }
            const sub = await submitShot(item.projectId, item.shotId);
            renderQueue.current.attempt = attempt + 1;
            const w = await waitForRun(sub.runId);
            if (w.status === 'done') {
              const cur = store.getProject(item.projectId).shots.find((x) => x.id === item.shotId);
              if (cur && cur.status !== 'done') store.updateShot(item.projectId, item.shotId, { status: 'done' });
              if (cur && isGroupShot(cur)) { try { await validateShotCuts(item.projectId, item.shotId); } catch {} }
              ok = true;
            } else {
              lastErr = w.error || '渲染失败';
              const cur = store.getProject(item.projectId).shots.find((x) => x.id === item.shotId);
              if (cur && cur.status === 'running') store.updateShot(item.projectId, item.shotId, { status: 'failed', error: lastErr });
            }
          } catch (e) { lastErr = String(e.message || e); await sleepMs(4000); }
        }
        renderQueue.current = null;
        if (ok) renderQueue.done += 1;
        else { renderQueue.failed += 1; renderQueue.lastError = `${item.shotId}: ${lastErr}`; }
      }
    } finally {
      renderQueue.active = false; renderQueue.current = null; renderQueue.cancel = false;
    }
  }

  function startRenderQueue(projectId, shotIds) {
    const p = store.getProject(projectId);
    const target = Array.isArray(shotIds) && shotIds.length ? p.shots.filter((s) => shotIds.includes(s.id)) : p.shots.filter((s) => s.status !== 'done' && s.status !== 'running');
    const queued = new Set(renderQueue.items.map((i) => i.shotId));
    if (renderQueue.current) queued.add(renderQueue.current.shotId);
    const list = target.filter((s) => !queued.has(s.id));
    if (!list.length) return { queued: 0, note: '没有可排队的镜头（都已生成或正在排队）' };
    if (!renderQueue.active) { renderQueue.done = 0; renderQueue.failed = 0; renderQueue.total = 0; renderQueue.totalEstimateSec = 0; renderQueue.lastError = ''; }
    let est = 0;
    for (const s of list) est += Number(s.estimateSec) || estimateSeconds({ width: p.width, height: p.height, frames: s.frames, mode: s.mode, turbo: s.mode === 'ref2va' });
    for (const s of list) {
      if (s.status === 'failed') store.updateShot(projectId, s.id, { status: 'pending', error: '' });
      renderQueue.items.push({ projectId, shotId: s.id });
    }
    renderQueue.total += list.length;
    renderQueue.totalEstimateSec += est;
    pumpQueue().catch(() => {});
    return { queued: list.length, shots: list.map((s) => s.id), estimateSec: est, totalEstimateSec: renderQueue.totalEstimateSec, note: '队列已开始（单卡串行，失败自动重试 1 次）；进度看面板或 /state 的 queue' };
  }

  /** 停止生成：取消当前正在跑的 run，并停掉/清空渲染队列。 */
  async function cancelRender(projectId, runId) {
    if (renderQueue.active || renderQueue.items.length || renderQueue.current) {
      renderQueue.cancel = true;
      renderQueue.items.length = 0;
    }
    let rid = runId || '';
    let st = { runs: [] };
    try { st = await h3.state({ allowStart: false }); } catch {}
    const running = (st.runs || []).find((r) => r.status === 'running');
    if (!rid) rid = running ? running.id : '';
    if (!rid) return { cancelled: false, note: '当前没有运行中的任务' };
    await h3.cancel(rid);
    try {
      const p = store.getProject(projectId);
      for (const s of p.shots) {
        if (s.runId === rid && s.status === 'running') store.updateShot(p.id, s.id, { status: 'failed', error: '已取消' });
      }
    } catch {}
    return { cancelled: true, runId: rid };
  }

  async function runAssembly(args) {
    const p = store.getProject(args.projectId);
    const totalEp = Number(p.episodes) || 1;
    const off = Number(p.episodeOffset) || 1;
    const lastEp = off + totalEp - 1;
    const ep = Math.max(1, Math.round(Number(args.episode) || off));
    if (totalEp > 1 && !args.episode) throw new Error(`多集项目请指定 episode（${off}–${lastEp}）`);
    if (ep < off || ep > lastEp) throw new Error(`episode 超出本批集号（${off}–${lastEp}）`);
    const pFiltered = totalEp > 1 ? { ...p, shots: p.shots.filter((s) => (Number(s.episode) || 1) === ep) } : p;
    if (totalEp > 1 && !pFiltered.shots.length) throw new Error(`第 ${ep} 集还没有分镜镜头（drama_shots 的 episode 字段）`);
    const cont = continuityLint(pFiltered.shots);
    const result = await media.assembleProject(pFiltered, store.projectDir(p.id), {
      bgmPath: args.bgmPath !== undefined ? args.bgmPath : (p.bgmPath || ''),
      bgmVolume: args.bgmVolume !== undefined ? args.bgmVolume : (p.bgmVolume !== undefined ? p.bgmVolume : 0.18),
      subtitles: args.subtitles !== false,
      burnSubtitles: !!args.burnSubtitles,
      outputName: args.outputName || (totalEp > 1 ? `${p.id}-ep${String(ep).padStart(2, '0')}-final.mp4` : undefined),
      width: Number(args.width) || p.width, height: Number(args.height) || p.height,
      fontSize: args.fontSize, fontColor: args.fontColor, outlineColor: args.outlineColor, marginV: args.marginV,
      transition: args.transition || 'auto', fadeSec: args.fadeSec,
    });
    const assemblies = { ...(p.assemblies || {}), [String(ep)]: { output: result.output, durationSec: result.durationSec, srt: result.srt, at: new Date().toISOString() } };
    const patch = { assembly: { output: result.output, status: 'done', srt: result.srt, bgm: result.bgm }, assemblies, stage: 'done' };
    if (args.bgmPath !== undefined) patch.bgmPath = args.bgmPath || '';
    if (args.bgmVolume !== undefined) patch.bgmVolume = Math.max(0, Math.min(1, Number(args.bgmVolume) || 0));
    store.updateProject(p.id, patch);
    return { ...result, episode: ep, assemblies, continuityWarnings: cont.warnings };
  }

  /* ------------------------------------------------------------- skill */

  ctx.effect(() => {
    const skillDir = path.join(PKG_DIR, 'skills', 'drama-director');
    const body = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
    return ctx.skills.register({
      name: 'drama-director',
      description: 'AI 短剧导演台：从标题+大致内容出发，分步完成剧本、角色与音色参考库、分镜、MiniMax-H3 逐镜生成与成片合成。Use when the user wants to make an AI short drama (AI短剧/微短剧) from a title and idea, manage a drama voice library, or render storyboard shots with local h3-studio / MiniMax-H3.',
      whenToUse: '用户要做 AI 短剧、短剧剧本转视频、音色参考库、分镜生成或短剧成片时加载。',
      content: body,
      path: path.join(skillDir, 'SKILL.md'),
      resourceBase: { kind: 'directory', path: skillDir },
      source: 'bundled',
      invocation: { modelInvocable: true, userInvocable: true },
    });
  }, 'drama-director: skill');

  /* ------------------------------------------------------------- tools */

  const tools = [];

  tools.push(makeTool('drama_project',
    "创建/管理短剧项目：create/list/get/update/next_batch。create/update 支持 pacingPreset（auto/realistic-drama/stylized-wide/handheld-thriller/sci-fi-action）与 textOnlyVisuals（纯文字无需参考图/垫图）；directorStyle/screenwriterStyle 选导演/编剧语法；完整流程见 drama-director skill。",
    {
      type: 'object',
      properties: {
        action: P.action(['create', 'list', 'get', 'update', 'next_batch']),
        title: { type: 'string', description: 'create 必填：短剧标题' },
        synopsis: { type: 'string', description: 'create：大致内容/一句话故事' },
        genre: { type: 'array', items: { type: 'string' }, description: '题材标签，如 重生逆袭/甜宠/悬疑' },
        tone: { type: 'string', description: '基调：爽燃/甜虐/搞笑/暗黑/温情' },
        audience: { type: 'string', description: '受众：男频/女频/全年龄' },
        aspect: { type: 'string', enum: ['9:16', '16:9', '1:1'], description: '画幅，默认 9:16 竖屏' },
        episodes: { type: 'number', description: '本批制作集数（先做几集试试水，1/3/5/10 或自定义；next_batch 时为下一批集数）。注意：这不是全剧总集数，后面可续做' },
        episodeDurationSec: { type: 'number', description: '单集目标时长（秒），如 30/60/90/120' },
        episodeOffset: { type: 'number', description: '本批起始集号（默认 1；续做时自动推进，一般不用手填）' },
        style: { type: 'string', enum: Object.keys(STYLES), description: '风格：live-action 真人写实 / anime 二次元 / pixar 皮克斯3D / guofeng 国风 / custom 自定义' },
        styleCustom: { type: 'string', description: 'style=custom 时的风格描述（英文风格子句或中文说明）' },
        quality: { type: 'string', enum: ['draft', 'hd', 'uhd'], description: '画质（对齐 h3-studio 官方预设）：draft 快速出片（竖屏 576×1024 / 横屏 832×480 / 1:1 768×768）/ hd 高清（竖屏 864×1536 / 横屏 1280×736 / 1:1 1024×1024）/ uhd 超清（竖屏 1152×2048 / 横屏 1920×1088 / 1:1 1440×1440）；≥1.5MP 自动分窗，慢，ref2va 慎用' },
        ref2va4step: { type: 'boolean', description: '固定开启：导演台所有 ref2va 一律走 4 步（AnyFlow2 Ref2VA 4-step LoRA，euler/cfg1/shift12:3/spark on），不再使用/询问 25 步；字段仅保留兼容，传 false 也会被忽略' },
        directorStyle: { type: 'string', enum: Object.keys(DIRECTOR_STYLES), description: '导演语法预设：auto 按场次混用 / hitchcock 希区柯克（信息差·视点·延迟）/ kubrick 库布里克（对称·单点透视·长凝视）/ kurosawa 黑泽明（天气·横向阵型·等待）/ scorsese 斯科塞斯（有目的运动·音乐蒙太奇·落差）/ spielberg 斯皮尔伯格（三层纵深·反应前置）。写分镜前读 references/master-directors.md' },
        screenwriterStyle: { type: 'string', enum: Object.keys(SCREENWRITER_STYLES), description: '编剧风格预设：auto 按题材选 / wilder 比利·怀德（严谨铺垫·反讽·对白机锋）/ coen 科恩兄弟（黑色幽默·小贪念→连锁反噬）/ towne 罗伯特·唐恩（悬疑·层层真相·线索回收）/ goldman 威廉·高德曼（目标·阻碍·反转·结构先行）/ serling 罗德·塞林（高概念·单集反讽反转）。写剧本前读 references/master-screenwriters.md' },
        pacingPreset: { type: 'string', enum: Object.keys(PACING_PRESETS), description: '节奏/景别/运镜 lint 预设（auto/realistic-drama/stylized-wide/handheld-thriller/sci-fi-action）；阈值与选择见 camera-grammar §12' },
        textOnlyVisuals: { type: 'boolean', description: '纯文字无参考图模式（默认 false）；true 时无需垫图/参考图，靠文字锚点+groupShots/FL2VA 链，check 不报缺资产' },
        projectId: P.projectId,
        patch: { type: 'object', description: 'update：可含 title/synopsis/genre/tone/audience/aspect/width/height/quality/directorStyle/screenwriterStyle/pacingPreset/textOnlyVisuals/outline/bgmPath/bgmVolume/stage/assembly/assemblies/engineDefaults/episodes/episodeDurationSec/style/styleCustom；改 quality 会自动按画幅重设 width/height' },
      },
      required: ['action'],
    },
    async (args) => {
      switch (args.action) {
        case 'create': {
          const p = store.createProject(args);
          return { project: { id: p.id, title: p.title, stage: p.stage, aspect: p.aspect, width: p.width, height: p.height, quality: p.quality, directorStyle: p.directorStyle, screenwriterStyle: p.screenwriterStyle, pacingPreset: p.pacingPreset || 'auto', textOnlyVisuals: !!p.textOnlyVisuals, episodes: p.episodes, episodeOffset: p.episodeOffset, episodeDurationSec: p.episodeDurationSec, style: p.style || '未选' }, dir: store.projectDir(p.id), next: '先和用户确认本批制作方案（集数=这次先做几集试水，不是全剧总集数；单集时长/风格/画质等未定项用问答补齐），确认后才进入剧本阶段；不要直接开始写或生成' };
        }
        case 'list':
          try { reconcileWorkspaces(); } catch {}
          return { projects: store.listProjects(), activeProjectId: store.readState().activeProjectId };
        case 'get':
          return { project: store.getProject(args.projectId) };
        case 'update':
          return { project: store.updateProject(args.projectId, args.patch || {}) };
        case 'next_batch': {
          const cur = store.getProject(args.projectId);
          const off = Number(cur.episodeOffset) || 1;
          const cnt = Math.max(1, Number(cur.episodes) || 1);
          const nextCount = Math.max(1, Math.round(Number(args.episodes) || cnt));
          const nextOffset = off + cnt;
          const p2 = store.updateProject(args.projectId, { episodeOffset: nextOffset, episodes: nextCount, stage: 'concept' });
          return { project: { id: p2.id, stage: p2.stage, episodeOffset: nextOffset, episodes: nextCount, episodeDurationSec: p2.episodeDurationSec }, next: `下一批：第 ${nextOffset}–${nextOffset + nextCount - 1} 集。沿用既有方案/角色/音色；与用户确认这一批方向后写 episodes/ep${String(nextOffset).padStart(2, '0')}.md 起的新剧本，分镜 episode 用实际集号` };
        }
        default:
          throw new Error(`未知 action: ${args.action}`);
      }
    },
    { readOnly: true, timeoutMs: 30000 }));

  tools.push(makeTool('drama_cast',
    "管理角色表：add/update/remove/list/check。appearance 写英文外貌锚点；voiceId 绑定音色；refImage=胸像卡；可选 refFullImage=全身卡（wide/full/tracking 自动优先，缺失回退）。",
    {
      type: 'object',
      properties: {
        action: P.action(['add', 'update', 'remove', 'list', 'check']),
        projectId: P.projectId,
        characterId: { type: 'string', description: 'update/remove 必填，如 c1' },
        name: { type: 'string', description: '角色名（中文）' },
        role: { type: 'string', description: '定位：主角/反派/配角' },
        appearance: { type: 'string', description: '英文外貌锚点，供 H3 提示词与参考图使用' },
        personality: { type: 'string', description: '性格与语言特征' },
        voiceId: { type: 'string', description: '绑定的音色库 id' },
        refImage: { type: 'string', description: '角色参考图绝对路径' },
        refFullImage: { type: 'string', description: '可选：全身参考图绝对路径（从头到脚、同服装/同发型、中性站姿；wide/full/追拍动作镜优先于 refImage；无则回退 refImage）' },
      },
      required: ['action', 'projectId'],
    },
    async (args) => {
      switch (args.action) {
        case 'add': return { character: store.addCast(args.projectId, args) };
        case 'update': return { character: store.updateCast(args.projectId, args.characterId, args) };
        case 'remove': return store.removeCast(args.projectId, args.characterId);
        case 'list': return { cast: store.getProject(args.projectId).cast };
        default: throw new Error(`未知 action: ${args.action}`);
      }
    },
    { readOnly: true, timeoutMs: 30000 }));

  tools.push(makeTool('drama_voices',
    '全局音色参考库（跨项目）。add 登记一条参考音频：H3 Ref2VA 用 <Audio N> 作音色参考，要求 2–15 秒干净人声（无 BGM）；超长自动裁剪到 15 秒，可用 startSec/endSec 选段。trim 从原始音频重新选段。list 列库。音色绑定角色用 drama_cast.update voiceId。',
    {
      type: 'object',
      properties: {
        action: P.action(['add', 'update', 'list', 'remove', 'trim']),
        name: { type: 'string', description: 'add：音色名，如 少女·清亮' },
        audioPath: { type: 'string', description: 'add：源音频绝对路径（wav/mp3/m4a/flac/视频亦可提取）' },
        description: { type: 'string', description: '音色描述：性别/年龄感/音质/语速/情绪' },
        transcript: { type: 'string', description: 'add/update：参考音频的逐字字稿（Breeze 克隆必需；H3 音色参考不需要）' },
        tags: { type: 'array', items: { type: 'string' } },
        startSec: { type: 'number', description: '选段起点秒，默认 0' },
        endSec: { type: 'number', description: '选段终点秒，默认起点+15；H3 上限 15 秒' },
        voiceId: { type: 'string', description: 'remove/trim 必填' },
      },
      required: ['action'],
    },
    async (args) => {
      switch (args.action) {
        case 'add': {
          const src = String(args.audioPath || '');
          if (!src || !fs.existsSync(src)) throw new Error(`音频不存在: ${src}`);
          const total = await media.ffprobeDuration(src);
          const start = Math.max(0, Number(args.startSec) || 0);
          let end = Number(args.endSec) || Math.min(total, start + 15);
          const warnings = [];
          if (end - start > 15) { end = start + 15; warnings.push('H3 音频参考上限 15 秒，已裁剪'); }
          if (end - start < 2) throw new Error(`选段不足 2 秒（${(end - start).toFixed(1)}s），H3 音频参考要求 2–15 秒`);
          const id = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          const srcCopy = store.voiceFile(id + '-src', path.extname(src).toLowerCase() || '.wav');
          await fspCopy(src, srcCopy);
          const audio = store.voiceFile(id, '.wav');
          await media.trimAudio(srcCopy, audio, start, end);
          const durationSec = await media.ffprobeDuration(audio);
          const record = store.addVoice({ name: args.name, description: args.description, transcript: args.transcript, tags: args.tags, audio, source: srcCopy, durationSec });
          return { voice: record, warnings };
        }
        case 'update':
          return { voice: store.updateVoice(args.voiceId, { name: args.name, description: args.description, transcript: args.transcript, tags: args.tags }) };
        case 'list':
          return { voices: store.readVoices(), root: cfg.voicesRoot };
        case 'remove':
          return store.removeVoice(args.voiceId);
        case 'trim': {
          const v = store.getVoice(args.voiceId);
          const start = Math.max(0, Number(args.startSec) || 0);
          let end = Number(args.endSec) || start + 15;
          if (end - start > 15) end = start + 15;
          if (end - start < 2) throw new Error('选段不足 2 秒');
          await media.trimAudio(v.source || v.audio, v.audio, start, end);
          const durationSec = await media.ffprobeDuration(v.audio);
          return { voice: store.updateVoice(args.voiceId, { durationSec }) };
        }
        default: throw new Error(`未知 action: ${args.action}`);
      }
    },
    { timeoutMs: 180000 }));

  tools.push(makeTool('drama_asset',
    "管理场景/道具/服装参考图：add/update/remove/list；generate 用 Krea-2 生成 refImage（scene 1024×576 / prop 768×768 / costume 768×1024）。仅需要垫图的非纯文字项目用（textOnlyVisuals=true 可跳过）；ref2va 自动挂匹配资产，prompt 用 {{asset:aN}}。",
    {
      type: 'object',
      properties: {
        action: P.action(['add', 'update', 'remove', 'list', 'generate']),
        projectId: P.projectId,
        assetId: { type: 'string', description: 'update/remove/generate 必填，如 a1' },
        kind: { type: 'string', enum: ['scene', 'prop', 'costume'], description: 'scene 场景 / prop 道具 / costume 服装' },
        name: { type: 'string', description: '资产名（中文）' },
        description: { type: 'string', description: '英文外观锚点（提示词用）' },
        seed: { type: 'number' },
        extra: { type: 'string', description: 'generate 可选补充描述（英文）' },
        width: { type: 'number', description: 'generate 可选：宽度（默认 scene 1024 / prop 768 / costume 768）' },
        height: { type: 'number', description: 'generate 可选：高度（默认 scene 576 / prop 768 / costume 1024）' },
      },
      required: ['action', 'projectId'],
    },
    async (args) => {
      switch (args.action) {
        case 'add': return { asset: store.addAsset(args.projectId, args) };
        case 'update': return { asset: store.updateAsset(args.projectId, args.assetId, args) };
        case 'remove': return store.removeAsset(args.projectId, args.assetId);
        case 'list': return { assets: store.getProject(args.projectId).assets || [] };
        case 'generate': return generateAssetImage(args.projectId, args.assetId, args);
        default: throw new Error(`未知 action: ${args.action}`);
      }
    },
    { timeoutMs: 600000 }));

  tools.push(makeTool('drama_shots',
    "管理分镜表：add/update/remove/list/check。每镜必有 shotSize/cameraAngle/cameraMove 与对应英文 prompt（h3-prompt-*.md）；对白写 <d>[Chinese]…</d> + eyeline/侧脸；non_diegetic_music 一律 N/A。分组多镜用 groupShots（n/title/atSec/shotSize/cameraAngle/cameraMove/blocking/propState…，prompt 写 [Shot N] At mm:ss）；单镜 groupShots 留空。check 报 missing/promptWarnings/group*/pace/asset/continuity/craft（参考职责、动作结果、结束态）；细则读 camera-grammar.md 与 group-multishot-workflow.md。",
    {
      type: 'object',
      properties: {
        action: P.action(['add', 'update', 'remove', 'list', 'check']),
        projectId: P.projectId,
        shotId: { type: 'string', description: 'update/remove 必填，如 s01' },
        shot: {
          type: 'object',
          description: 'add/update 的镜头字段',
          properties: {
            title: { type: 'string' },
            episode: { type: 'number', description: '第几集（默认 1）' },
            scene: { type: 'string', description: '场景说明（中文，给导演看）' },
            durationSec: { type: 'number', description: '时长秒（省略默认5；自动按24fps 17n+5取整，单段≤345帧≈14.375s；不强制固定秒数，组建议8–12s）' },
            mode: { type: 'string', enum: MODES, description: 't2va 文生 / fl2va 首尾帧 / ref2va 参考（角色+音色一致性）' },
            audioRoute: { type: 'string', enum: ['native', 'timbre', 'tts'], description: '台词音频路线：native=H3 自生成对白；timbre=音色库参考锁音色（H3 说新台词）；tts=Breeze 先配音再对口型（内容保真，数字人）。默认 ref2va=timbre 其余=native' },
            ttsAudio: { type: 'string', description: 'tts 路线的配音 wav（drama_tts.generate 自动写入）' },
            prompt: { type: 'string', description: 'H3 结构化英文提示词' },
            dialogue: {
              type: 'array',
              description: '台词 cue（用于字幕与音色绑定）',
              items: {
                type: 'object',
                properties: {
                  character: { type: 'string', description: '角色 id（c1）或名' },
                  text: { type: 'string' },
                  startSec: { type: 'number' },
                  endSec: { type: 'number' },
                },
              },
            },
            refImages: { type: 'array', items: { type: 'string' }, description: 'ref2va 手工参考图路径，顺序即 <Picture N>（排在最前；角色图与场景/道具垫图会自动追加在后面）' },
            refAudios: { type: 'array', items: { type: 'string' }, description: 'ref2va 音频参考路径，顺序即 <Audio N>；角色绑定音色会自动附加' },
            assetIds: { type: 'array', items: { type: 'string' }, description: 'ref2va 可选：指定要挂的场景/道具/服装资产 id（如 ["a1","a2"]）；留空则按规则自动匹配：scene 资产名 = 镜头 scene；prop/costume 名字出现在 scene/blocking/title/prompt 里。Prompt 里的 {{asset:a1}} 占位符也会强制挂载并在 submit 时替换为 <Picture N>' },
            groupShots: {
              type: 'array',
              description: '分组多镜的子分镜元数据（≥2 项=多镜组；单镜留空）。与 prompt 里的 [Shot N] 顺序对应；切点由 atSec 与 prompt 的 "At 00:mm.xxx" 共同描述（scene detect 以实测为准）。',
              items: {
                type: 'object',
                properties: {
                  n: { type: 'number', description: '文字分镜序号 1..N（可省略，自动重排）' },
                  title: { type: 'string', description: '本分镜一句话内容' },
                  atSec: { type: 'number', description: '本分镜在组内的起点秒（Shot1 必须 0；之后严格递增，如 1.5/3.0/4.625）' },
                  shotSize: { type: 'string', description: '景别/机位（宽银幕、全景、双人、插入等）' },
                  cameraAngle: { type: 'string' },
                  cameraMove: { type: 'string', description: '本分镜唯一主运镜（Push In only when motivated / Truck / Tracking / Arc / Static / Handheld / Tilt / Crane / Rack Focus）' },
                  blocking: { type: 'string' },
                  eyelineDir: { type: 'string' },
                  eyelineTarget: { type: 'string' },
                  propState: { type: 'string', description: '本分镜结束时道具状态（在谁手里/已丢失/空手）' },
                  description: { type: 'string' },
                },
              },
            },
            propState: { type: 'string', description: '道具连续性账本：本镜（或组结束）时手机/刀/伞/晶核等在哪只手、是否丢失/碎裂/空手。丢失后后续镜头用空手参考图，prompt 明写 no phone/no …；防止参考图把道具带回。' },
            firstFrame: { type: 'string', description: 'fl2va 首帧图路径' },
            lastFrame: { type: 'string', description: 'fl2va 尾帧图路径（可选）' },
            seed: { type: 'number' },
            notes: { type: 'string' },
            shotSize: { type: 'string', description: '景别（英文）：wide shot / full shot / medium shot / medium close-up / close-up / extreme close-up / over-the-shoulder shot / two-shot / insert shot' },
            cameraAngle: { type: 'string', description: '机位角度：eye-level / low angle / high angle / over-the-shoulder / profile / POV / back-to-camera' },
            cameraMove: { type: 'string', description: '运镜（每镜只写一个主运镜）：Push In slow / Pull Out / Pan Right / Tilt Up / Truck Left / Tracking Shot / Arc Shot / Handheld / Static Shot' },
            blocking: { type: 'string', description: '画面空间调度（中文/英文都行）：谁在画左/画右/前景/纵深、朝向、道具位置。保证上一镜 endState 与下一镜 startState 空间连续' },
            eyelineDir: { type: 'string', enum: ['left', 'right', 'up', 'down', 'away', 'camera', 'none'], description: '说话人/主体视线在画面上的方向（left/right 在正反打时要镜像；camera 仅用于刻意的 POV/对观众；away=看背后/离开）' },
            eyelineTarget: { type: 'string', description: '看谁/看什么：如 c2 顾长风 / 画外右侧机群 / 脚下的 c1' },
            startState: { type: 'string', description: '本镜开场状态（人物位置/姿势/道具/朝向）；同场接戏时 = 上一镜 endState' },
            endState: { type: 'string', description: '本镜结束状态（人物位置/姿势/道具/朝向/谁在哪）；下一镜从这接' },
            transitionIn: { type: 'string', enum: TRANSITIONS, description: '本镜入点转场：cut 默认硬切（动作/对话连戏）；跨场/明确时间省略/章节才 dissolve|fade|fadeblack|fadewhite|wipe*；同场默认 cut' },
            transitionDur: { type: 'number', description: '本镜转场时长秒（默认 0.45；仅当 transitionIn 非 cut）' },
            status: { type: 'string', enum: ['pending', 'running', 'done', 'failed'], description: '一般由 drama_render 维护' },
          },
        },
      },
      required: ['action', 'projectId'],
    },
    async (args) => {
      const shot = args.shot || {};
      switch (args.action) {
        case 'add': {
          const entry = store.addShot(args.projectId, shot);
          const lint = lintPrompt(entry.prompt, entry.mode, { refAudios: entry.refAudios, keyframes: [entry.firstFrame, entry.lastFrame].filter(Boolean) });
          return { shot: entry, lint, group: groupLint(entry) };
        }
        case 'update': {
          const entry = store.updateShot(args.projectId, args.shotId, shot);
          const lint = lintPrompt(entry.prompt, entry.mode, { refAudios: entry.refAudios, keyframes: [entry.firstFrame, entry.lastFrame].filter(Boolean) });
          return { shot: entry, lint, group: groupLint(entry) };
        }
        case 'remove': return store.removeShot(args.projectId, args.shotId);
        case 'list': return { shots: store.getProject(args.projectId).shots };
        case 'check': {
          const p = store.getProject(args.projectId);
          const shots = p.shots || [];
          const bySize = {}; const byMove = {}; const missing = []; const facesCamera = []; const sameSizeRuns = []; const promptWarnings = []; const eyelineMissing = []; const otsRisk = []; const profileMissing = []; const musicLeft = [];
          const groupErrors = []; const groupWarnings = []; const groupMissing = []; const fl2vaAlignMissing = []; const fl2vaMissingFirstFrame = [];
          let prevSize = ''; let prevId = '';
          for (const s of shots) {
            const sz = String(s.shotSize || '').trim();
            const mv = String(s.cameraMove || '').trim();
            if (sz) bySize[sz] = (bySize[sz] || 0) + 1; else missing.push(s.id + ':shotSize');
            if (mv) byMove[mv] = (byMove[mv] || 0) + 1; else missing.push(s.id + ':cameraMove');
            for (const k of ['blocking', 'startState', 'endState', 'eyelineDir']) if (!String(s[k] || '').trim()) missing.push(s.id + ':' + k);
            const cam = cameraLintPrompt(s.prompt);
            if (cam.facesCamera) facesCamera.push(s.id);
            if (cam.hasDialogue && !cam.hasEyeline) eyelineMissing.push(s.id);
            if (cam.hasOts) otsRisk.push(s.id);
            if (cam.hasDialogue && !cam.hasAngledSubject && !cam.hasOts) profileMissing.push(s.id);
            if (!cam.musicIsSilent) musicLeft.push(s.id);
            if (cam.warnings.length) promptWarnings.push({ id: s.id, warnings: cam.warnings });
            const gl = groupLint(s);
            for (const e of gl.errors) groupErrors.push(`${s.id}: ${e}`);
            for (const w of gl.warnings) groupWarnings.push(`${s.id}: ${w}`);
            if (isGroupShot(s)) {
              for (const g of s.groupShots) {
                if (!g.shotSize) groupMissing.push(`${s.id}[Shot ${g.n}]:shotSize`);
                if (!g.cameraMove) groupMissing.push(`${s.id}[Shot ${g.n}]:cameraMove`);
                if (!g.blocking) groupMissing.push(`${s.id}[Shot ${g.n}]:blocking`);
              }
            }
            if (s.mode === 'fl2va') {
              if (!/How the reference pictures? align|reference pictures? align with the target video/i.test(s.prompt || '')) fl2vaAlignMissing.push(s.id);
              if (!s.firstFrame) fl2vaMissingFirstFrame.push(s.id);
            }
            if (sz && prevSize && sz.toLowerCase() === prevSize.toLowerCase()) sameSizeRuns.push(prevId + '→' + s.id);
            prevSize = sz; prevId = s.id;
          }
          const staticCount = Object.entries(byMove).filter(([k]) => /static|hold/i.test(k)).reduce((a, [, n]) => a + n, 0);
          const cont = continuityLint(shots);
          const pace = paceLint(shots, { preset: p.pacingPreset || 'auto' });
          const craftWarnings = craftLintAll(shots);
          const assets = p.assets || [];
          const readyAssets = assets.filter((a) => a.refImage && fs.existsSync(a.refImage));
          const assetWarnings = []; const assetErrors = []; const assetMatched = {};
          const sceneNames = [...new Set(shots.map((s) => String(s.scene || '').trim()).filter(Boolean))];
          for (const sc of (p.textOnlyVisuals ? [] : sceneNames)) {
            if (!readyAssets.some((a) => a.kind === 'scene' && a.name && (a.name === sc || sc.includes(a.name) || a.name.includes(sc)))) {
              assetWarnings.push(`场景「${sc}」没有垫图：drama_asset.add {kind:'scene', name:'${sc}', description:'英文环境/光效/材质锚点'} → drama_asset.generate`);
            }
          }
          if (!p.textOnlyVisuals && shots.length >= 2 && !readyAssets.some((a) => a.kind === 'prop' || a.kind === 'costume')) assetWarnings.push('缺少关键道具/武器/服装垫图：至少生成 1 个 prop/costume 资产，并在 prompt 里用 {{asset:aN}} 引用');
          for (const s of shots) {
            const sel = selectShotAssets(p, s);
            for (const pr of sel.problems) assetErrors.push(`${s.id}: ${pr}`);
            if (s.mode === 'ref2va' && sel.selectedAssets.length) assetMatched[s.id] = sel.selectedAssets.map((a) => ({ id: a.id, kind: a.kind, name: a.name }));
            if (s.mode !== 'ref2va' && sel.selectedAssets.length) assetWarnings.push(`${s.id}: mode=${s.mode} 不会自动挂场景/道具垫图（只有 ref2va 使用参考图；且 ref2va 不能与首尾帧/chain 混用）`);
            if (s.prompt && /\{\{\s*asset:/.test(s.prompt) && s.mode !== 'ref2va') assetErrors.push(`${s.id}: {{asset:…}} 占位符只支持 ref2va`);
          }
          return {
            shotCount: shots.length, sizes: bySize, moves: byMove, missing, facesCamera, eyelineMissing, profileMissing, otsRisk, musicLeft,
            sameSizeConsecutive: sameSizeRuns, promptWarnings, staticCount,
            continuity: { pairs: cont.pairs, warnings: cont.warnings },
            chainCandidates: cont.pairs.filter((x) => x.chainCandidate).map((x) => x.from + '→' + x.to),
            groupErrors, groupWarnings, groupMissing, fl2vaAlignMissing, fl2vaMissingFirstFrame, pace, craftWarnings,
            assetErrors, assetWarnings, textOnlyVisuals: !!p.textOnlyVisuals,
            assetCoverage: {
              assets: assets.length, withImage: readyAssets.length,
              sceneAssets: readyAssets.filter((a) => a.kind === 'scene').length,
              propAssets: readyAssets.filter((a) => a.kind === 'prop' || a.kind === 'costume').length,
              matched: assetMatched,
            },
            hint: (p.textOnlyVisuals ? 'textOnlyVisuals=true：纯文字无参考图模式，无需垫图；' : '需垫图时：drama_asset.add→generate，ref2va 才自动挂图（textOnlyVisuals=true 可跳过）；') + '逐项修 missing/promptWarnings/groupErrors/groupWarnings/fl2va*；建议项看 pace.warnings、continuity.warnings、craftWarnings（参考职责/动作结果/结束态）；流程见 group-multishot-workflow.md 与 camera-grammar.md。',
          };
        }
        default: throw new Error(`未知 action: ${args.action}`);
      }
    },
    { readOnly: true, timeoutMs: 30000 }));

  tools.push(makeTool('drama_render',
    "h3-studio 生成桥：status/submit/sync/cut_check/cancel/extract_frame/hd/chain/queue/queue_status/queue_clear。submit 提交单镜/分组；fl2va 无 firstFrame 时 autoChain 默认 true 自动取上一镜/组尾帧；sync 自动回写分组实测切点；cut_check 重跑；queue 串行失败重试1次。ref2va 自动挂角色/匹配资产图；t2va/fl2va 不用参考图。",
    {
      type: 'object',
      properties: {
        action: P.action(['status', 'submit', 'sync', 'cut_check', 'cancel', 'extract_frame', 'hd', 'chain', 'queue', 'queue_status', 'queue_clear']),
        projectId: P.projectId,
        shotId: { type: 'string', description: 'submit/extract_frame 必填' },
        skipCameraGate: { type: 'boolean', description: 'submit 可选：跳过镜头语言预检（默认 false；lint警告时会拒绝提交，避免浪费一次生成）' },
        autoChain: { type: 'boolean', description: 'submit 可选：默认 true；fl2va 且没有 firstFrame 时自动用上一镜/组尾帧（上一镜必须已完成）。手动设过 firstFrame 时不动' },
        shotIds: { type: 'array', items: { type: 'string' }, description: 'queue 可选：指定要排队的镜头 id；不给=所有 pending/failed 镜头' },
        width: { type: 'number', description: 'hd 可选：目标宽度（默认按画幅：竖屏 1152×2048 / 横屏 1920×1088 / 1:1 1440×1440）' },
        height: { type: 'number', description: 'hd 可选：目标高度' },
        runId: { type: 'string', description: 'cancel 可选，默认取消当前任务' },
        position: { type: 'string', enum: ['last', 'first'], description: 'extract_frame 抽帧位置，默认 last' },
      },
      required: ['action'],
    },
    async (args) => {
      switch (args.action) {
        case 'status': {
          const ready = await h3.ensure();
          if (!ready.ok) return { reachable: false, error: ready.error, hint: `手动启动：${path.join(cfg.h3StudioDir, 'start.bat')}` };
          const state = await h3.state({ allowStart: false });
          const runs = (state.runs || []).slice(0, 5).map(publicRunBrief);
          return { reachable: true, studioUrl: ready.base, engine: state.env?.engine, tela: state.env?.tela, activeRun: runs.find((r) => r.status === 'running') || null, recentRuns: runs };
        }
        case 'submit': {
          return await submitShot(args.projectId, args.shotId, { skipCameraGate: !!args.skipCameraGate, chainFromPrev: args.autoChain !== false });
        }
        case 'hd': {
          const p = store.getProject(args.projectId);
          const d = hdSize(p);
          return { ...(await submitShot(args.projectId, args.shotId, { width: Math.round(Number(args.width) || d.width), height: Math.round(Number(args.height) || d.height) })), hd: true };
        }
        case 'chain':
          return await chainFromPrev(args.projectId, args.shotId);
        case 'queue':
          return startRenderQueue(args.projectId, args.shotIds);
        case 'queue_status':
          return queueSnapshot();
        case 'queue_clear':
          renderQueue.cancel = true; renderQueue.items.length = 0;
          return { clearing: true, note: renderQueue.active ? '当前任务完成后队列停止' : '队列已清空' };
        case 'sync': {
          const p = store.getProject(args.projectId);
          const data = await h3.runs();
          const byId = new Map((data.runs || []).map((r) => [r.id, r]));
          const updated = [];
          for (const s of p.shots) {
            if (!s.runId) continue;
            const r = byId.get(s.runId);
            if (!r) continue;
            const status = r.status === 'done' ? 'done' : r.status === 'failed' ? 'failed' : r.status === 'cancelled' ? 'failed' : r.status === 'running' ? 'running' : s.status;
            const output = r.output && fs.existsSync(r.output) ? r.output : s.output;
            if (status !== s.status || output !== s.output || (r.error || '') !== s.error) {
              store.updateShot(p.id, s.id, { status, output, error: r.error || (r.status === 'cancelled' ? '已取消' : '') });
              updated.push({ shotId: s.id, status, output });
            }
          }
          const shots = store.getProject(p.id).shots;
          const cutChecks = [];
          for (const s of shots) {
            if (isGroupShot(s) && s.status === 'done' && s.output && fs.existsSync(s.output)) {
              try { const c = await validateShotCuts(p.id, s.id); if (c) cutChecks.push(c); } catch (err) { cutChecks.push({ shotId: s.id, error: String(err.message || err) }); }
            }
          }
          const after = store.getProject(p.id).shots;
          return { updated, cutChecks, summary: after.map((s) => ({ id: s.id, index: s.index, title: s.title, status: s.status, output: s.output, ...(isGroupShot(s) ? { groupShots: s.groupShots.length, actualCutsSec: s.actualCutsSec || [], cutWarnings: s.cutWarnings || [] } : {}) })) };
        }
        case 'cut_check': {
          const p = store.getProject(args.projectId);
          const targets = args.shotId ? p.shots.filter((s) => s.id === args.shotId) : p.shots.filter((s) => isGroupShot(s));
          if (!targets.length) throw new Error(args.shotId ? `镜头不存在或不是分组多镜: ${args.shotId}` : '项目里没有 groupShots 分组镜头可校验');
          const results = [];
          for (const s of targets) {
            if (!isGroupShot(s)) throw new Error(`镜头 ${s.id} 不是分组多镜（groupShots ≤1）`);
            try { results.push(await validateShotCuts(p.id, s.id)); } catch (err) { results.push({ shotId: s.id, error: String(err.message || err) }); }
          }
          return { checks: results };
        }
        case 'cancel': {
          return await cancelRender(args.projectId, args.runId);
        }
        case 'extract_frame': {
          const p = store.getProject(args.projectId);
          const s = p.shots.find((x) => x.id === args.shotId);
          if (!s?.output || !fs.existsSync(s.output)) throw new Error('镜头还没有完成的输出视频');
          const dst = path.join(store.projectDir(p.id), 'frames', `${s.id}-${args.position === 'first' ? 'first' : 'last'}.png`);
          await media.extractFrame(s.output, dst, args.position === 'first' ? 'first' : 'last');
          return { frame: dst, hint: '把该路径设为下一镜 firstFrame（fl2va）可保持画面连贯' };
        }
        default: throw new Error(`未知 action: ${args.action}`);
      }
    },
    { timeoutMs: 240000 }));

  tools.push(makeTool('drama_assemble',
    "按镜头顺序合成成片：run/status。拼接 + 整段 BGM（项目 bgmPath/bgmVolume 或参数）+ 字幕 SRT（可选烧录）。transition 默认按分镜 transitionIn/auto，none=全硬切；返回 videoSec/audioSec/avDeltaSec（>0.15s 拒绝）。多集必传 episode。",
    {
      type: 'object',
      properties: {
        action: P.action(['run', 'status']),
        projectId: P.projectId,
        bgmPath: { type: 'string', description: '配乐音频路径（可选；省略=项目 bgmPath；传空字符串=本次不加配乐）' },
        bgmVolume: { type: 'number', description: '配乐音量 0–1（默认项目 bgmVolume 0.18），自动整段淡入淡出' },
        subtitles: { type: 'boolean', description: '生成 SRT 字幕，默认 true' },
        burnSubtitles: { type: 'boolean', description: '把字幕烧进画面，默认 false（平台常要求无字幕母版）' },
        outputName: { type: 'string', description: '输出文件名（ASCII），默认 <项目id>-final.mp4' },
        episode: { type: 'number', description: '多集项目必填：合成第几集（按 shot.episode 过滤）' },
        fontSize: { type: 'number', description: '烧录字幕字号（默认按画面高度 4%）' },
        fontColor: { type: 'string', description: '字幕颜色 #RRGGBB，默认 #FFFFFF' },
        outlineColor: { type: 'string', description: '字幕描边色 #RRGGBB，默认 #000000' },
        marginV: { type: 'number', description: '字幕底部边距（像素）' },
        transition: { type: 'string', enum: ['auto', 'none', 'cut', 'dissolve', 'fade', 'fadeblack', 'fadewhite', 'wipeleft', 'wiperight', 'slideleft', 'slideright'], description: '转场模式：auto/省略=按每镜 transitionIn；none/cut=全部硬切；其余=所有边界统一用该转场（覆盖分镜）' },
        fadeSec: { type: 'number', description: '统一转场模式或分镜未设 transitionDur 时的默认时长，默认 0.45' },
      },
      required: ['action', 'projectId'],
    },
    async (args) => {
      const p = store.getProject(args.projectId);
      if (args.action === 'status') {
        const done = p.shots.filter((s) => s.status === 'done').length;
        return { assembly: p.assembly, doneShots: done, totalShots: p.shots.length, bgmPath: p.bgmPath || '', bgmVolume: p.bgmVolume, transitionDefaults: p.shots.reduce((acc, s) => { const k = s.transitionIn || 'cut'; acc[k] = (acc[k] || 0) + 1; return acc; }, {}) };
      }
      if (args.action !== 'run') throw new Error(`未知 action: ${args.action}`);
      return await runAssembly(args);
    },
    { timeoutMs: 600000 }));

  tools.push(makeTool('drama_music',
    "生成整集/整段配乐（ACE-Step 1.5 turbo，ComfyUI）：status/generate。只在成片阶段一次性生成一条连续纯器乐，写 project.bgmPath/bgmVolume；prompt 用英文 tags（风格/情绪/配器/BPM），non_diegetic_music 保持 N/A。",
    {
      type: 'object',
      properties: {
        action: P.action(['status', 'generate']),
        projectId: P.projectId,
        prompt: { type: 'string', description: '配乐提示词（英文 tags）：风格、情绪、配器、速度；不要写歌词（除非刻意做主题曲并传 lyrics）' },
        durationSec: { type: 'number', description: '配乐时长秒；默认=项目 episodeDurationSec（建议 ≥成片时长）' },
        seed: { type: 'number', description: '随机种子，默认 42' },
        bpm: { type: 'number', description: '节拍 BPM，默认 90' },
        keyscale: { type: 'string', description: '调性：如 D minor / A minor / E minor，默认 D minor' },
        steps: { type: 'number', description: '采样步数，默认 8（turbo）' },
        volume: { type: 'number', description: '写入项目 bgmVolume 的音量 0–1，默认 0.18' },
        lyrics: { type: 'string', description: '可选：歌词（默认空=纯器乐）' },
      },
      required: ['action', 'projectId'],
    },
    async (args) => {
      if (args.action === 'status') return { ...music.statusSync(), active: musicJob.active || music.busy };
      if (args.action === 'generate') return await generateMusic(args.projectId, args);
      throw new Error(`未知 action: ${args.action}`);
    },
    { timeoutMs: 1800000 }));

  tools.push(makeTool('drama_tts',
    'Breeze TTS 2 配音（数字人路线第一步）：把台词合成 wav。device=cpu 不占显存、可与 H3 并行（默认）；device=vulkan 快但占显存，与 H3 串行。带 shotId 时自动把镜头切到 audioRoute=tts、写入 ttsAudio、按配音真实时长调整镜头时长与台词 endSec。克隆用角色绑定音色的参考音频+逐字字稿（transcript）；缺字稿回退 instruction 声音设计。情绪/ vocal 事件标签需 cfg 2–3。',
    {
      type: 'object',
      properties: {
        action: P.action(['generate']),
        projectId: P.projectId,
        shotId: { type: 'string', description: '可选：关联镜头，自动切 tts 路线并校准时长' },
        lineIndex: { type: 'number', description: 'shotId 存在时取 dialogue[lineIndex] 的台词，默认 0' },
        character: { type: 'string', description: '角色 id 或名（决定克隆音色与默认语气）' },
        text: { type: 'string', description: '要合成的台词（不给则取镜头台词）' },
        instruction: { type: 'string', description: '语气/情绪导演指示，如「压低声音，克制而冷」' },
        cfg: { type: 'number', description: 'guidance 强度，默认 1；情绪标签要 2–3' },
        seed: { type: 'number' },
        device: { type: 'string', enum: ['cpu', 'vulkan'], description: '默认 cpu（零显存并行）；vulkan 快一个数量级但需与 H3 串行' },
        voiceId: { type: 'string', description: '覆盖克隆音色（默认用角色绑定音色）' },
        refAudio: { type: 'string', description: '覆盖参考音频路径' },
        refText: { type: 'string', description: '覆盖参考音频逐字字稿' },
      },
      required: ['action', 'projectId'],
    },
    async (args) => {
      if (args.action !== 'generate') throw new Error(`未知 action: ${args.action}`);
      const p = store.getProject(args.projectId);
      const shot = args.shotId ? p.shots.find((x) => x.id === args.shotId) : null;
      if (args.shotId && !shot) throw new Error(`镜头不存在: ${args.shotId}`);
      const lineIdx = Number.isInteger(args.lineIndex) ? args.lineIndex : 0;
      const cue = shot?.dialogue?.[lineIdx];
      const text = String(args.text || cue?.text || '').trim();
      if (!text) throw new Error('缺少台词文本（text 或 shotId+lineIndex）');
      const charKey = args.character || cue?.character || '';
      const c = p.cast.find((x) => x.id === charKey || x.name === charKey);
      const voiceId = args.voiceId || c?.voiceId || '';
      let voice = null;
      if (voiceId) { try { voice = store.getVoice(voiceId); } catch {} }
      const device = args.device || cfg.ttsDevice;
      if (device === 'vulkan') {
        try {
          const st = await h3.state({ allowStart: false });
          if ((st.runs || []).some((r) => r.status === 'running')) throw new Error('H3 正在渲染：Vulkan TTS 与 H3 不能同卡并行，等渲染完成或改用 device=cpu');
        } catch (e) {
          if (/H3 正在渲染/.test(String(e.message))) throw e;
        }
      }
      const instruction = args.instruction || (voice?.description
        ? voice.description + '，用中文普通话自然口语表达。'
        : c?.personality
          ? c.personality + '，用中文普通话自然口语表达。'
          : '用中文普通话自然口语表达，清晰平稳。');
      const output = path.join(store.projectDir(p.id), 'assets', 'audio', `${shot ? shot.id : 'line'}-${Date.now().toString(36)}.wav`);
      const r = await tts.generate({
        text, instruction,
        refAudio: args.refAudio || voice?.audio,
        refText: args.refText || voice?.transcript,
        cfg: Number(args.cfg) || 1,
        seed: Number.isFinite(Number(args.seed)) ? Number(args.seed) : 42,
        device, output,
      });
      let shotUpdate = null;
      if (shot) {
        const newDur = Math.max(Number(shot.durationSec) || 0, Math.ceil(r.durationSec + 0.8));
        const dialogue = (shot.dialogue || []).map((d, i) => (i === lineIdx ? { ...d, endSec: Math.round(((Number(d.startSec) || 0) + r.durationSec) * 100) / 100 } : d));
        const u = store.updateShot(p.id, shot.id, { ttsAudio: output, audioRoute: 'tts', durationSec: newDur, dialogue });
        shotUpdate = { id: u.id, durationSec: u.durationSec, frames: u.frames, audioRoute: u.audioRoute };
      }
      return { ...r, shotUpdate, next: shot ? '镜头已切 tts 对口型路线：按 references/tts-lipsync.md 写 fully_copy 数字人提示词，再 drama_render.submit' : '音频已生成，可试听或绑定到镜头' };
    },
    { timeoutMs: 320000 }));

  tools.push(makeTool('drama_import',
    '导入小说/剧本并立项：**可直接粘贴文本（text，单集最方便）**，也可传本地路径 filePath（.txt/.md/.docx）或浏览器选择的 contentBase64+fileName。保存到项目 source/、统计字数与章节/场次、返回开头摘录。改编分析由助手按技能 references/adaptation-guide.md 完成（提主线/合并角色/砍支线/钩子-冲突-反转压缩），方案经用户确认后进入剧本阶段。',
    {
      type: 'object',
      properties: {
        action: P.action(['import', 'get']),
        filePath: { type: 'string', description: '可选：本地小说或剧本文件绝对路径（.txt/.md/.docx）' },
        text: { type: 'string', description: '可选：直接粘贴的小说/剧本文本（与 filePath 二选一；单集直接粘贴最方便）' },
        fileName: { type: 'string', description: '可选：文件名（与 text 同传用于记录来源/判断格式，或与 contentBase64 同传）' },
        contentBase64: { type: 'string', description: '可选：文件内容的 base64/data URL（浏览器选择文件时用；.docx 也可）' },
        projectId: P.projectId,
        title: { type: 'string', description: '可选剧名（不给则取文件首行/文件名）' },
        aspect: { type: 'string', enum: ['9:16', '16:9', '1:1'] },
      },
      required: ['action'],
    },
    async (args) => {
      if (args.action === 'import') return importSource(args);
      if (args.action === 'get') return { source: store.getProject(args.projectId).source || null };
      throw new Error(`未知 action: ${args.action}`);
    },
    { timeoutMs: 120000 }));

  tools.push(makeTool('drama_script',
    '剧本/故事大纲的因果结构工具（写剧本阶段用）。**先 save_outline（logline + 因果节拍 beats + hook），给用户确认大纲后再 save_script**。save_outline 每个 beat 必填 t/scene/want/because/but/therefore（可选 setup/payoff）；工具校验并写入项目 outline 与 outline.md。save_script 写入 script.md（单集）或 episodes/epNN.md（多集实际集号）并返回 scriptLint（台词字数 vs 时长、顺承词/因果词、开头钩子、因果词数量）。check 综合检查；get 读回。写之前读 references/master-screenwriters.md。',
    {
      type: 'object',
      properties: {
        action: P.action(['save_outline', 'save_script', 'check', 'get']),
        projectId: P.projectId,
        episode: { type: 'number', description: '多集项目实际集号（save_script/check 默认本批起始集号 episodeOffset）' },
        logline: { type: 'string', description: '一句话故事：谁想要什么 + 为什么紧迫/代价 + 但什么在阻挡' },
        theme: { type: 'string', description: '主题/反讽句（可选但强烈建议）' },
        hook: { type: 'string', description: '集尾钩子：由本集高潮结果自然长出的新问题/反转（不要凭空加事件）' },
        beats: {
          type: 'array',
          description: '因果节拍表：每拍写清 want（想要什么）/ because（因为什么，承接上一拍结果或前史）/ but（但什么阻碍）/ therefore（所以做了什么/结果如何）；setup & payoff 写埋下的伏笔与回收',
          items: {
            type: 'object',
            properties: {
              t: { type: 'string', description: '时间，如 0-5s' },
              scene: { type: 'string', description: '场景名（同一空间用同一字符串）' },
              want: { type: 'string', description: '谁想要什么' },
              because: { type: 'string', description: '前因/为何现在发生' },
              but: { type: 'string', description: '阻碍/冲突/意外' },
              therefore: { type: 'string', description: '所以的行动、结果与转折' },
              setup: { type: 'string', description: '本拍埋下的伏笔（可选）' },
              payoff: { type: 'string', description: '本拍回收的伏笔（可选）' },
            },
            required: ['t', 'scene', 'want', 'because', 'but', 'therefore'],
          },
        },
        text: { type: 'string', description: 'save_script：完整剧本文本' },
        force: { type: 'boolean', description: 'save_script 可选：即使 scriptLint errors（如正文过载）也强制保存草稿；默认 false（不保存）' },
      },
      required: ['action', 'projectId'],
    },
    async (args) => {
      const p = store.getProject(args.projectId);
      const dur = Number(p.episodeDurationSec) || 60;
      if (args.action === 'get') return { outline: p.outline || {}, scriptPath: ((Number(p.episodes) || 1) > 1 ? path.join('episodes', `ep${String(Number(p.episodeOffset) || 1).padStart(2, '0')}.md`) : 'script.md'), screenwriterStyle: p.screenwriterStyle || 'auto' };
      if (args.action === 'save_outline') {
        const beats = Array.isArray(args.beats) ? args.beats.map((b) => ({
          t: String(b.t || ''), scene: String(b.scene || ''), want: String(b.want || ''), because: String(b.because || ''),
          but: String(b.but || ''), therefore: String(b.therefore || ''), setup: String(b.setup || ''), payoff: String(b.payoff || ''),
        })) : [];
        const outline = { logline: String(args.logline || (p.outline && p.outline.logline) || ''), theme: String(args.theme || ''), hook: String(args.hook || ''), beats };
        const lint = outlineLint(outline, { durationSec: dur });
        store.updateProject(p.id, { outline });
        const markdown = outlineMarkdown(outline);
        const dest = path.join(store.projectDir(p.id), 'outline.md');
        fs.writeFileSync(dest, markdown, 'utf8');
        return { ok: lint.ok, outline, lint, path: dest, next: lint.errors.length ? '先修复 errors（否则大纲不完整）再写剧本；warnings 也逐条处理' : '大纲已保存到 outline.md；把「故事前提 + 因果节拍表 + 钩子」给用户确认后再 save_script' };
      }
      if (args.action === 'save_script') {
        const text = String(args.text || '');
        if (!text.trim()) throw new Error('text 不能为空');
        const lint = scriptLint(text, { durationSec: dur });
        if (lint.errors.length && !args.force) {
          return { ok: false, saved: false, path: null, lint, note: '未保存：先修复 lint.errors（正文过载/空稿等）再 save_script；确实要保存未打磨草稿可传 force:true' };
        }
        const multi = (Number(p.episodes) || 1) > 1;
        const ep = multi ? Math.max(1, Math.round(Number(args.episode) || Number(p.episodeOffset) || 1)) : 1;
        let dest;
        if (multi) {
          const dir = path.join(store.projectDir(p.id), 'episodes');
          fs.mkdirSync(dir, { recursive: true });
          dest = path.join(dir, `ep${String(ep).padStart(2, '0')}.md`);
        } else {
          dest = path.join(store.projectDir(p.id), 'script.md');
        }
        fs.writeFileSync(dest, text, 'utf8');
        const oLint = p.outline && Array.isArray(p.outline.beats) && p.outline.beats.length ? outlineLint(p.outline, { durationSec: dur }) : null;
        return {
          ok: lint.ok, saved: true, path: dest, episode: multi ? ep : undefined, lint, outlineLint: oLint,
          note: !oLint ? '还没写大纲：先 save_outline 再确认大纲与剧本的因果关系' : (lint.warnings.length ? '按 warnings 自检（因果/字数/开头钩子）；改好并给用户确认后 stage=cast' : '结构自检通过；把剧本给用户确认后 stage=cast'),
        };
      }
      if (args.action === 'check') {
        const multi = (Number(p.episodes) || 1) > 1;
        const ep = multi ? Math.max(1, Math.round(Number(args.episode) || Number(p.episodeOffset) || 1)) : 1;
        const dest = multi ? path.join(store.projectDir(p.id), 'episodes', `ep${String(ep).padStart(2, '0')}.md`) : path.join(store.projectDir(p.id), 'script.md');
        let text = '';
        try { text = fs.readFileSync(dest, 'utf8'); } catch {}
        const hasOutline = !!(p.outline && Array.isArray(p.outline.beats) && p.outline.beats.length);
        const oLint = hasOutline ? outlineLint(p.outline, { durationSec: dur }) : { ok: false, errors: ['还没有 outline：先用 drama_script.save_outline 写 logline + 因果节拍 + hook'], warnings: [], metrics: {} };
        const sLint = text ? scriptLint(text, { durationSec: dur }) : { ok: false, errors: ['还没有剧本文件：先用 drama_script.save_script 写剧本'], warnings: [], metrics: {} };
        return { ok: oLint.ok && sLint.ok, outline: oLint, script: sLint, scriptPath: dest, screenwriterStyle: p.screenwriterStyle || 'auto', hint: '写剧本流程：先读 master-screenwriters.md 选风格 → save_outline → 用户确认 → save_script → check → 用户确认 → stage=cast' };
      }
      throw new Error(`未知 action: ${args.action}`);
    },
    { timeoutMs: 30000 }));

  tools.push(makeTool('drama_image',
    '生成本机角色参考图（Krea-2 Turbo 文生图，ComfyUI 内部 API，不打开 webui）：资产卡规格=胸口以上/正脸/闭嘴/平静/单人/纯色背景；自动用角色英文外貌锚点拼提示词，写入 cast.refImage。与 H3/TTS 串行守卫（H3 在跑会拒绝），完成后自动 /free 释放显存。',
    {
      type: 'object',
      properties: {
        action: P.action(['generate']),
        projectId: P.projectId,
        characterId: { type: 'string', description: '角色 id 或名，如 c1' },
        extra: { type: 'string', description: '可选补充（英文）：额外服装/气质描述' },
        width: { type: 'number', description: '默认 768' },
        height: { type: 'number', description: '默认 1024' },
        seed: { type: 'number' },
      },
      required: ['action', 'projectId', 'characterId'],
    },
    async (args) => {
      if (args.action !== 'generate') throw new Error(`未知 action: ${args.action}`);
      return generateRefImage(args.projectId, args.characterId, args);
    },
    { timeoutMs: 600000 }));

  ctx.effect(() => {
    const offs = tools.map((t) => ctx.tools.register(t));
    return () => offs.forEach((off) => off());
  }, 'drama-director: tools');

  /* ------------------------------------------------------- web routes */

  const mediaRoots = [cfg.projectsRoot, cfg.voicesRoot, cfg.outputsRoot, ...(Array.isArray(cfg.mediaRoots) ? cfg.mediaRoots : [])]
    .map((r) => path.resolve(String(r)));

  let engineCache = { at: 0, data: null };

  async function engineBrief() {
    const now = Date.now();
    if (engineCache.data && now - engineCache.at < 2500) return engineCache.data;
    const ready = await h3.ensure({ allowStart: false });
    if (!ready.ok) {
      engineCache = { at: now, data: { reachable: false } };
      return engineCache.data;
    }
    try {
      const state = await h3.api('/api/state', { allowStart: false, timeoutMs: 5000 });
      const runs = (state.runs || []).slice(0, 12).map(publicRunBrief);
      try { reconcileShots(state.runs || []); } catch {}
      engineCache = { at: now, data: { reachable: true, studioUrl: ready.base, engine: state.env?.engine, runs, activeRun: runs.find((r) => r.status === 'running') || null } };
    } catch {
      engineCache = { at: now, data: { reachable: false } };
    }
    return engineCache.data;
  }

  function publicRunBrief(r) {
    return {
      id: r.id, mode: r.mode, engine: r.engine, status: r.status,
      createdAt: r.createdAt, durationMs: r.durationMs,
      width: r.width, height: r.height, frames: r.frames, steps: r.steps,
      output: r.output, thumb: r.thumb, error: r.error,
      prompt: String(r.prompt || '').slice(0, 160),
      pct: r.status === 'done' ? 100 : r.status === 'running' ? (r.pct ?? null) : null,
      stage: r.stage || '',
      lastLog: String(r.log?.[r.log.length - 1]?.line || '').slice(0, 160),
    };
  }

  /** 面板轮询时把引擎运行结果对账回分镜状态，无需等助手 sync。 */
  function reconcileShots(runs) {
    const byId = new Map(runs.map((r) => [r.id, r]));
    for (const summary of store.listProjects()) {
      let p;
      try { p = store.getProject(summary.id); } catch { continue; }
      let changed = false;
      for (const s of p.shots) {
        if (s.status !== 'running' || !s.runId) continue;
        const r = byId.get(s.runId);
        if (!r || r.status === 'running') continue;
        s.status = r.status === 'done' ? 'done' : 'failed';
        if (r.output && fs.existsSync(r.output)) s.output = r.output;
        s.error = r.error || (r.status === 'cancelled' ? '已取消' : '');
        changed = true;
      }
      if (changed) store.saveProject(p);
    }
  }

  function json(res, status, data) {
    const body = JSON.stringify(data);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
  }

  function readBody(req, maxBytes = 1e6) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > maxBytes) { reject(new Error('body too large')); req.destroy(); return; }
        chunks.push(c);
      });
      req.on('end', () => {
        try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
        catch { reject(new Error('invalid json')); }
      });
      req.on('error', reject);
    });
  }

  const MIME = {
    '.mp4': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/x-matroska',
    '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.flac': 'audio/flac',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
    '.json': 'application/json; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.srt': 'text/plain; charset=utf-8',
  };

  function serveFile(req, res, file) {
    const resolved = path.resolve(file);
    if (!mediaRoots.some((root) => resolved === root || resolved.startsWith(root + path.sep))) {
      return json(res, 403, { error: '路径不在允许的媒体目录内' });
    }
    let stat;
    try { stat = fs.statSync(resolved); } catch { return json(res, 404, { error: '文件不存在' }); }
    if (!stat.isFile()) return json(res, 404, { error: '不是文件' });
    const type = MIME[path.extname(resolved).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
        if (start >= stat.size || end < start) {
          res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
          return res.end();
        }
        res.writeHead(206, {
          'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'no-store',
        });
        if (req.method === 'HEAD') return res.end();
        return fs.createReadStream(resolved, { start, end }).pipe(res);
      }
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(resolved).pipe(res);
  }

  async function route(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const sub = url.pathname.slice('/drama-director'.length) || '/';
    if (req.method === 'GET' && sub === '/state') {
      try { reconcileWorkspaces(); } catch {}
      const projects = store.listProjects();
      const active = store.readState().activeProjectId;
      return json(res, 200, { projects, activeProjectId: active, voices: store.readVoices(), engine: await engineBrief(), queue: queueSnapshot(), music: { ...music.statusSync(), active: musicJob.active || music.busy }, roots: { projects: cfg.projectsRoot, voices: cfg.voicesRoot, outputs: cfg.outputsRoot } });
    }
    if (req.method === 'GET' && sub === '/project') {
      const id = url.searchParams.get('id');
      const p = store.getProject(id);
      const dir = store.projectDir(id);
      const readDoc = (name) => {
        try { return fs.readFileSync(path.join(dir, name), 'utf8').slice(0, 120000); } catch { return ''; }
      };
      let episodes = [];
      try {
        episodes = fs.readdirSync(path.join(dir, 'episodes')).filter((n) => /\.md$/i.test(n)).sort().slice(0, 60)
          .map((n) => ({ name: n, text: readDoc(path.join('episodes', n)) }));
      } catch {}
      const shotsWithEst = (p.shots || []).map((s) => ({ ...s, estimateSec: (s.status === 'running' && Number(s.estimateSec)) || estimateSeconds({ width: Number(s.width) || p.width, height: Number(s.height) || p.height, frames: s.frames, mode: s.mode || 't2va', turbo: s.mode === 'ref2va' }) }));
      return json(res, 200, { project: { ...p, shots: shotsWithEst }, docs: { outline: readDoc('outline.md'), script: readDoc('script.md'), characters: readDoc('characters.md'), storyboard: readDoc('storyboard.md'), episodes } });
    }
    if (req.method === 'GET' && sub === '/engine') {
      return json(res, 200, await engineBrief());
    }
    if (req.method === 'GET' && sub === '/quick/jobs') {
      return json(res, 200, quickStatus());
    }
    if (req.method === 'POST' && sub === '/quick/generate') {
      const body = await readBody(req);
      try { return json(res, 200, { ok: true, job: startQuick(body.kind, body) }); }
      catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/quick/delete') {
      try {
        const body = await readBody(req);
        const idx = quickJobs.findIndex((q) => q.id === body.id);
        if (idx < 0) return json(res, 404, { error: '这条作品记录不存在（可能已经删除）' });
        const q = quickJobs[idx];
        if (q.status === 'running' || q.status === 'queued') return json(res, 409, { error: '任务正在生成，等它结束或失败后才能删除' });
        if (q.output) {
          const resolved = path.resolve(String(q.output));
          const base = path.resolve(quickRoot) + path.sep;
          if (resolved.toLowerCase().startsWith(base.toLowerCase())) {
            try { fs.rmSync(resolved, { force: true }); } catch {}
          }
        }
        quickJobs.splice(idx, 1);
        saveQuickJobs();
        return json(res, 200, { ok: true, id: q.id, removedFile: q.output || '' });
      } catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/quick/cancel') {
      try {
        const body = await readBody(req);
        const q = quickJobs.find((x) => x.id === body.id);
        if (!q) return json(res, 404, { error: '这条作品记录不存在' });
        if (q.status !== 'running' && q.status !== 'queued') return json(res, 409, { error: '这个任务已经结束，无需停止' });
        q.cancelRequested = true; q.stage = '正在停止…'; saveQuickJobs();
        if (q.kind === 'video' && q.runId) {
          try { h3.cancel(q.runId).catch(() => {}); } catch {}
        } else if ((q.kind === 'image' || q.kind === 'music') && q.promptId) {
          try { comfy.api('/interrupt', { method: 'POST', body: {}, timeoutMs: 8000 }).catch(() => {}); } catch {}
        }
        return json(res, 200, { ok: true, job: publicQuick(q) });
      } catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/quick/upload') {
      let body;
      try { body = await readBody(req, 36 * 1024 * 1024); }
      catch (e) { return json(res, 400, { error: '参考文件过大（上限约 25MB）或格式无效' }); }
      try {
        const m = /^data:([^;,]+);base64,(.+)$/s.exec(String(body.dataUrl || ''));
        if (!m) return json(res, 400, { error: '上传内容不是有效的 data URL' });
        const mime = m[1].toLowerCase();
        const imageExt = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/bmp': '.bmp' };
        const audioExt = { 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/flac': '.flac', 'audio/x-flac': '.flac', 'audio/ogg': '.ogg' };
        const ext = body.kind === 'audio' ? audioExt[mime] : imageExt[mime];
        if (!ext) return json(res, 400, { error: body.kind === 'audio' ? '音频仅支持 wav / mp3 / m4a / flac / ogg' : '图片仅支持 png / jpg / webp / bmp' });
        const buf = Buffer.from(m[2], 'base64');
        if (!buf.length) return json(res, 400, { error: '文件内容为空' });
        if (buf.length > 25 * 1024 * 1024) return json(res, 400, { error: '单个参考文件不能超过 25MB' });
        fs.mkdirSync(quickUploadRoot, { recursive: true });
        const out = path.join(quickUploadRoot, 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36) + ext);
        fs.writeFileSync(out, buf);
        return json(res, 200, { ok: true, path: out, url: '/drama-director/file?path=' + encodeURIComponent(out), kind: body.kind || 'image', bytes: buf.length });
      } catch (e) { return json(res, 400, { error: '保存上传文件失败：' + String(e.message || e) }); }
    }
    if (req.method === 'GET' && sub === '/kit') {
      try { return json(res, 200, await kit.status()); }
      catch (e) { return json(res, 500, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/kit/install') {
      const body = await readBody(req);
      try { return json(res, 200, kit.install(String(body.component || ''))); }
      catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/kit/cancel') {
      return json(res, 200, kit.cancel());
    }
    if (req.method === 'GET' && sub === '/file') {
      return serveFile(req, res, url.searchParams.get('path') || '');
    }
    if (req.method === 'POST' && sub === '/select') {
      const body = await readBody(req);
      store.getProject(body.id);
      store.writeState({ activeProjectId: body.id });
      return json(res, 200, { ok: true, activeProjectId: body.id });
    }
    if (req.method === 'POST' && sub === '/create') {
      const body = await readBody(req);
      const p = store.createProject({
        title: body.title,
        synopsis: body.synopsis,
        genre: Array.isArray(body.genre) ? body.genre : [],
        tone: body.tone,
        audience: body.audience,
        aspect: body.aspect,
        episodes: body.episodes,
        episodeDurationSec: body.episodeDurationSec,
        style: body.style,
        styleCustom: body.styleCustom,
        quality: body.quality,
        directorStyle: body.directorStyle,
        screenwriterStyle: body.screenwriterStyle,
      });
      return json(res, 200, { ok: true, project: { id: p.id, title: p.title, stage: p.stage }, dir: store.projectDir(p.id) });
    }
    if (req.method === 'POST' && sub === '/project-quality') {
      const body = await readBody(req);
      if (!QUALITIES[body.quality]) return json(res, 400, { error: '非法画质（draft/hd）' });
      const p = store.updateProject(body.projectId, { quality: body.quality });
      return json(res, 200, { ok: true, project: { id: p.id, quality: p.quality, width: p.width, height: p.height } });
    }
    if (req.method === 'POST' && sub === '/project-ref-turbo') {
      const body = await readBody(req);
      const p = store.updateProject(body.projectId, { ref2va4step: !!body.enabled });
      return json(res, 200, { ok: true, project: { id: p.id, ref2va4step: !!p.ref2va4step } });
    }
    if (req.method === 'POST' && sub === '/project-director') {
      const body = await readBody(req);
      if (!DIRECTOR_STYLES[body.directorStyle]) return json(res, 400, { error: '非法导演风格（auto/hitchcock/kubrick/kurosawa/scorsese/spielberg）' });
      const p = store.updateProject(body.projectId, { directorStyle: body.directorStyle });
      return json(res, 200, { ok: true, project: { id: p.id, directorStyle: p.directorStyle } });
    }
    if (req.method === 'POST' && sub === '/project-screenwriter') {
      const body = await readBody(req);
      if (!SCREENWRITER_STYLES[body.screenwriterStyle]) return json(res, 400, { error: '非法编剧风格（auto/wilder/coen/towne/goldman/serling）' });
      const p = store.updateProject(body.projectId, { screenwriterStyle: body.screenwriterStyle });
      return json(res, 200, { ok: true, project: { id: p.id, screenwriterStyle: p.screenwriterStyle } });
    }
    if (req.method === 'POST' && sub === '/import') {
      let body;
      try { body = await readBody(req, 36 * 1024 * 1024); }
      catch (e) { return json(res, 400, { error: '导入请求过大或内容无效：' + String(e.message || e) }); }
      try { return json(res, 200, await importSource(body)); }
      catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/shot-audio') {
      const body = await readBody(req);
      const route = String(body.audioRoute || '');
      if (!['native', 'timbre', 'tts'].includes(route)) return json(res, 400, { error: 'audioRoute 必须是 native/timbre/tts' });
      const s = store.updateShot(body.projectId, body.shotId, { audioRoute: route });
      return json(res, 200, { ok: true, shot: { id: s.id, audioRoute: s.audioRoute, ttsAudio: s.ttsAudio } });
    }
    if (req.method === 'POST' && sub === '/gen-ref') {
      const body = await readBody(req);
      return json(res, 200, await generateRefImage(body.projectId, body.characterId, body));
    }
    if (req.method === 'POST' && sub === '/gen-asset') {
      const body = await readBody(req);
      try { return json(res, 200, await generateAssetImage(body.projectId, body.assetId, body)); }
      catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/shot-edit') {
      const body = await readBody(req);
      try {
        const patch = body.patch || {};
        const clean = {};
        for (const k of ['title', 'scene', 'durationSec', 'seed', 'mode', 'audioRoute', 'prompt', 'dialogue', 'notes', 'episode', 'firstFrame', 'shotSize', 'cameraAngle', 'cameraMove', 'blocking', 'eyelineDir', 'eyelineTarget', 'startState', 'endState', 'transitionIn', 'transitionDur']) {
          if (patch[k] !== undefined) clean[k] = patch[k];
        }
        if (clean.mode && !MODES.includes(clean.mode)) return json(res, 400, { error: '非法 mode' });
        if (clean.audioRoute && !['native', 'timbre', 'tts'].includes(clean.audioRoute)) return json(res, 400, { error: '非法 audioRoute' });
        if (clean.transitionIn !== undefined && !TRANSITIONS.includes(clean.transitionIn)) return json(res, 400, { error: '非法 transitionIn（' + TRANSITIONS.join('/') + '）' });
        if (clean.eyelineDir !== undefined && !['', 'left', 'right', 'up', 'down', 'away', 'camera', 'none'].includes(clean.eyelineDir)) return json(res, 400, { error: '非法 eyelineDir' });
        if (clean.durationSec !== undefined) clean.durationSec = Math.max(1, Number(clean.durationSec) || 5);
        if (clean.seed !== undefined) clean.seed = Math.round(Number(clean.seed) || 0);
        if (clean.transitionDur !== undefined) clean.transitionDur = Math.min(3, Math.max(0.1, Number(clean.transitionDur) || 0.45));
        if (clean.dialogue !== undefined && !Array.isArray(clean.dialogue)) return json(res, 400, { error: 'dialogue 必须是数组' });
        const s = store.updateShot(body.projectId, body.shotId, clean);
        const lint = lintPrompt(s.prompt, s.mode, { refAudios: s.refAudios, keyframes: [s.firstFrame, s.lastFrame].filter(Boolean), audioRoute: s.audioRoute || '' });
        return json(res, 200, { ok: true, shot: s, lint });
      } catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/shot-version') {
      const body = await readBody(req);
      try {
        const p = store.getProject(body.projectId);
        const s = p.shots.find((x) => x.id === body.shotId);
        if (!s) return json(res, 404, { error: '镜头不存在' });
        const v = shotVersions(s).find((x) => Number(x.n) === Number(body.n));
        if (!v) return json(res, 404, { error: '版本不存在' });
        if (!fs.existsSync(v.output)) return json(res, 400, { error: '该版本文件不存在' });
        const u = store.updateShot(p.id, s.id, { output: v.output, runId: v.runId || '', error: '' });
        return json(res, 200, { ok: true, shot: { id: u.id, output: u.output } });
      } catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/render-shot') {
      const body = await readBody(req);
      try {
        const r = body.hd
          ? await submitShot(body.projectId, body.shotId, hdSize(store.getProject(body.projectId)))
          : await submitShot(body.projectId, body.shotId);
        return json(res, 200, { ok: true, ...r });
      } catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/chain') {
      const body = await readBody(req);
      try { return json(res, 200, await chainFromPrev(body.projectId, body.shotId)); }
      catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/queue-start') {
      const body = await readBody(req);
      try { return json(res, 200, startRenderQueue(body.projectId, body.shotIds)); }
      catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/queue-stop') {
      renderQueue.cancel = true; renderQueue.items.length = 0;
      return json(res, 200, { ok: true, clearing: true, queue: queueSnapshot() });
    }
    if (req.method === 'POST' && sub === '/cancel-render') {
      const body = await readBody(req);
      try { return json(res, 200, await cancelRender(body.projectId, body.runId)); }
      catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/assemble') {
      const body = await readBody(req);
      try { return json(res, 200, await runAssembly(body)); }
      catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/music-generate') {
      const body = await readBody(req);
      try { return json(res, 200, await generateMusic(body.projectId, body)); }
      catch (e) { return json(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === 'POST' && sub === '/answer-question') {
      const body = await readBody(req);
      try {
        const p = store.getProject(body.projectId);
        const agent = ctx.agents.get(p.sessionId);
        if (!agent) return json(res, 404, { error: '项目会话不在运行，无法提交回答' });
        const answer = {
          answers: (body.answers || []).map((a) => ({ id: a.id, selected: Array.isArray(a.selected) ? a.selected : [], ...(a.custom ? { custom: a.custom } : {}) })),
        };
        const accepted = ctx.userQuestions.answer(agent, body.callId, answer);
        return json(res, 200, { ok: true, accepted });
      } catch (e) {
        return json(res, 400, { error: String(e.message || e), code: e.code || '' });
      }
    }
    if (req.method === 'POST' && sub === '/next-batch') {
      const body = await readBody(req);
      const cur = store.getProject(body.projectId);
      const off = Number(cur.episodeOffset) || 1;
      const cnt = Math.max(1, Number(cur.episodes) || 1);
      const nextCount = Math.max(1, Math.round(Number(body.episodes) || cnt));
      const p2 = store.updateProject(body.projectId, { episodeOffset: off + cnt, episodes: nextCount, stage: 'concept' });
      return json(res, 200, { ok: true, project: { id: p2.id, stage: p2.stage, episodeOffset: p2.episodeOffset, episodes: p2.episodes } });
    }
    if (req.method === 'POST' && sub === '/prepare-chat') {
      const body = await readBody(req);
      return json(res, 200, await prepareChat(body.projectId));
    }
    if (req.method === 'POST' && sub === '/link-session') {
      const body = await readBody(req);
      store.updateProject(body.projectId, { sessionId: String(body.sessionId || '') });
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && sub === '/delete') {
      const body = await readBody(req);
      return json(res, 200, await deleteProjectCascade(body.projectId));
    }
    if (req.method === 'POST' && sub === '/reveal') {
      const body = await readBody(req);
      const target = String(body.path || '');
      if (!target || !fs.existsSync(target)) return json(res, 400, { error: '路径不存在' });
      const resolved = path.resolve(target);
      if (!mediaRoots.some((root) => resolved === root || resolved.startsWith(root + path.sep))) {
        return json(res, 403, { error: '路径不在允许的媒体目录内' });
      }
      const stat = fs.statSync(resolved);
      spawn('explorer.exe', stat.isDirectory() ? [resolved] : [`/select,${resolved}`], { windowsHide: true, detached: true }).unref();
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'unknown route' });
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/drama-director',
    auth: 'required',
    handler: async (req, res) => {
      try {
        await route(req, res);
      } catch (err) {
        if (!res.headersSent) json(res, 500, { error: String(err.message || err) });
        else res.end();
      }
    },
  }), 'drama-director: web routes');
}

async function fspCopy(src, dst) {
  await fs.promises.copyFile(src, dst);
}
