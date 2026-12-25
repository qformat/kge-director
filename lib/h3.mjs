import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { roundFrames } from './store.mjs';

const ASCII = /^[\x20-\x7e]*$/;

/** tela 实测点：(百万像素, 每步秒数)，与 h3-studio lib/tela.mjs 对齐。 */
function stepSeconds(megapixels) {
  const points = [[0.09, 0.84], [0.4, 10.3], [0.95, 30.2]];
  const mp = Math.max(0.05, megapixels || 0.4);
  if (mp <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (mp <= x1) return y0 + ((mp - x0) / (x1 - x0)) * (y1 - y0);
  }
  const [xl, yl] = points[points.length - 1];
  return yl * Math.pow(mp / xl, 1.35);
}

export function estimateSeconds({ width, height, frames, mode, turbo = false }) {
  const mp = (Number(width) * Number(height)) / 1e6;
  const steps = mode === 'ref2va' ? (turbo ? 4 : 25) : 4;
  const frameFactor = Math.max(0.5, Number(frames) / 124);
  // ref2va turbo 实测 736×1280/124帧 ≈ 235s（固定开销约 110s）；普通 ref2va 25 步用 25s 固定项。
  return Math.round(stepSeconds(mp) * steps * frameFactor + (mode === 'ref2va' ? (turbo ? 110 : 25) : 18));
}

/**
 * H3 提示词结构检查。描述必须英文；中文只允许出现在 <d> 台词与引号内可见文字。
 * 返回 { errors, warnings }。
 */
export function lintPrompt(prompt, mode, { refAudios = [], keyframes = [], audioRoute = '' } = {}) {
  const errors = [];
  const warnings = [];
  const text = String(prompt || '');
  if (!text.trim()) {
    errors.push('提示词为空');
    return { errors, warnings };
  }
  if (mode === 'ref2va') {
    for (const section of ['subject_definitions:', 'summary:', 'retention_analysis:', 'detailed_description:', 'overall_soundscape:', 'non_diegetic_music:']) {
      if (!text.includes(section)) errors.push(`Ref2VA 提示词缺少 ${section}`);
    }
    if (audioRoute === 'tts') {
      if (!/<Audio\s*1>/.test(text)) errors.push('配音对口型路线（audioRoute=tts）必须定义 <Audio 1> 为表演音轨');
      if (!/fully_copy|lip[- ]sync/i.test(text)) errors.push('audioRoute=tts 需要数字人对口型写法：<Audio 1> fully_copy + 描述 synchronized mouth movement / lip-sync（见 references/tts-lipsync.md）');
    } else {
      if (refAudios.length && !/<Audio\s*1>/.test(text)) warnings.push('附带了音频参考，但提示词没有定义 <Audio 1>（音色参考需在 subject_definitions 绑定到说话人）');
      if (refAudios.length && !/\(S\d+\)/.test(text)) warnings.push('有音频参考但缺少说话人 ID (S1)，台词应写成 <Subject N> (S1) says <d>[Chinese] …</d>');
    }
  } else {
    if (!text.includes('integrated_multimodal_description:')) errors.push('T2VA/FL2VA 提示词缺少 integrated_multimodal_description:');
    if (!text.includes('overall_soundscape:')) warnings.push('缺少 overall_soundscape:（环境/动作声）');
    if (!text.includes('non_diegetic_music:')) warnings.push('缺少 non_diegetic_music:（配乐，无配乐写 N/A）');
  }
  if (mode === 'fl2va' && !keyframes.length) errors.push('FL2VA 需要至少 1 个关键帧（firstFrame）');
  // 去掉 <d>…</d> 台词与引号内可见文字后，不应再有中文
  const stripped = text.replace(/<d>[\s\S]*?<\/d>/g, '').replace(/"[^"]*"/g, '').replace(/“[^”]*”/g, '');
  if (/[\u4e00-\u9fff]/.test(stripped)) warnings.push('描述部分含中文：H3 描述必须英文，中文台词只放在 <d>[Chinese] …</d> 内');
  if (!/<d>/.test(text) && /\(S\d+\)/.test(text)) warnings.push('有说话人 ID 但没有 <d> 台词');
  if (/字幕|subtitle/i.test(stripped) && !/no subtitle|without subtitle|no text|禁止字幕/i.test(stripped)) {
    warnings.push('提示词提到字幕但未禁止：H3 容易烧录字幕，建议显式写 no subtitles, no on-screen text');
  }
  for (const w of cameraLintPrompt(text).warnings) warnings.push(w);
  return { errors, warnings };
}

const CAMERA_SIZE_RE = /\b(extreme wide|ultra wide|wide shot|wide|establishing shot|establishing|full shot|full-body|medium[- ]wide|medium shot|medium close|close-up|close up|extreme close|insert shot|insert|two-shot|two shot|over-the-shoulder|over the shoulder|pov|point-of-view|point of view|top-down|top down|aerial|bird'?s-eye)\b/i;
const CAMERA_MOVE_RE = /\b(push(?:es|ed|ing)? in|pull(?:s|ed|ing)? (?:out|back)|pan(?:s|ned|ning)?\s+(?:left|right|to|toward)|tilts?\s+(?:up|down)|truck(?:s|ed|ing)?\s+(?:left|right)|pedestal(?:s|ed|ing)?|tracking shot|tracking|tracks?|follows?\s+(?:him|her|them|the subject)|arcs?|orbit(?:s|ing)?|zoom(?:s|ed|ing)?\s+(?:in|out|inward|outward)|rack(?:s|ed|ing)? focus|focus racks?|whip[- ]?pan|handheld|hand-held|static shot|static|camera holds?|camera (?:is )?still|camera (?:stays|remains) (?:still|fixed|static)|dolly(?:ing)?|crane(?:s|ing)?|shake slightly|shakes slightly|camera shake|rolls?\s+(?:clockwise|counterclockwise))\b/i;
const CAMERA_FACE_RE = /\b(?:looks?|gazes?|stares?|glances?)\s+(?:directly\s+)?(?:at|into)\s+(?:the\s+)?(?:camera|lens|viewer)\b|\bfac(?:e|es|ing)\s+(?:the\s+|toward\s+the\s+)?(?:camera|lens|viewer)\b|\bdirect(?:ly)?\s+(?:to|into)\s+(?:camera|lens)\b|\bto-?camera\b|\bdirect address\b/i;
const GAZE_RE = /\b(?:eyeline|eye[- ]line|gaze|stares?|glares?|glanc\w*|looks?\s+(?:down|up|over|at|toward|towards|across|back|away)|looking\s+(?:down|up|at|toward|towards)|eyes?\s+(?:stay|stays|rest|rests|lock|locks|fixed|are|follow|follows|on|toward|towards|down))\b/i;
const OTS_RE = /\bover[- ]the[- ]shoulder\b|\bbehind\s+<Subject\s*\d+>[’'s]*\s*(?:left\s+|right\s+)?shoulder\b|\bfrom behind <Subject\b/i;
const FREE_HAND_RE = /\bfree hand\b/i;
const UMBRELLA_RE = /\bumbrella\b/i;
const ANGLED_SUBJECT_RE = /\b(?:three[- ]quarter|3\/4|in profile|profile shot|profile two[- ]shot|profile two shot|from the side|side view|side angle|profile view)\b/i;
const NON_DIEGETIC_RE = /non_diegetic_music:\s*\n?([\s\S]*?)(?:\n\s*\n|$)/i;

/** 镜头语言启发式检查：景别 / 运镜 / 是否直视镜头。只给 warning，不阻断。 */
export function cameraLintPrompt(prompt) {
  const text = String(prompt || '');
  const hasSize = CAMERA_SIZE_RE.test(text);
  const hasMove = CAMERA_MOVE_RE.test(text);
  // 否定句（never looks into the lens / does not look at the camera / avoid…）不算直视镜头
  const cleaned = text.replace(/\b(?:no longer|no one|nobody|neither|never|not|does not|doesn't|do not|don't|without|avoid(?:s|ing)?|no)\b[^.;]{0,40}?\b(?:camera|lens|viewer)\b/gi, ' ');
  const facesCamera = CAMERA_FACE_RE.test(cleaned);
  const hasDialogue = /<d>|\(S\d+\)/.test(text);
  const hasEyeline = GAZE_RE.test(text);
  const hasOts = OTS_RE.test(text);
  const hasAngledSubject = ANGLED_SUBJECT_RE.test(text);
  const musicMatch = text.match(NON_DIEGETIC_RE);
  const musicText = musicMatch ? musicMatch[1].trim() : '';
  const musicIsSilent = !musicText || /^(?:n\/a|none|no music|无配乐|无)[.\s。]*$/i.test(musicText);
  const warnings = [];
  if (text.trim()) {
    if (!hasSize) warnings.push('镜头语言：没写景别（medium shot / close-up / wide shot / over-the-shoulder shot / two-shot…）——H3 容易默认中景；见 references/camera-grammar.md');
    if (!hasMove) warnings.push('镜头语言：没写运镜（如 The camera pushes in slowly toward… / The camera tilts up… / The camera holds a static shot…）');
    if (facesCamera) warnings.push('镜头语言：出现正对/直视镜头写法——除 POV/直接对观众外，改成视线看向画外对手（eyeline off-frame left toward…）、过肩或侧面 3/4，不要正面 talking head');
    if (hasDialogue && !hasEyeline) warnings.push('对白镜没写视线方向：他说给谁听、眼睛看哪里（例：his eyes stay fixed down on <Subject 1> at his feet, off-frame below — never toward the lens / her eyes stay on <Subject 2>, off-frame right）——不写 H3 默认让说话人对着镜头讲');
    if (hasDialogue && !hasAngledSubject && !hasOts) warnings.push('对白镜没写侧面/3/4 构图：除了 eyeline，还要在景别/机位句写明 in three-quarter profile / from the side / profile view（镜头放在人物侧前方约 45°，不要正对鼻梁）——否则 H3 仍可能生成正面说话');
    if (hasOts) warnings.push('OTS（over-the-shoulder / 从某人肩后拍）在 Ref2VA 双参考下实测容易「同人正背同屏」→ 同屏 3 人；改用单人正反打，或双人 profile two-shot（见 camera-grammar §10）');
    if (FREE_HAND_RE.test(text)) warnings.push('道具：写了 free hand 但没说哪只手握道具——道具会漂移/穿脸。写清 left/right hand、握持点与高度，或删掉这个道具');
    // 伞是高风险长杆道具；但 prompt 已写清“握柄/伞杆 + 哪只手 + 不越脸”时可放行（雨夜透明伞实测可行）
    if (UMBRELLA_RE.test(text)) {
      const umbrellaSafe = /umbrella\s+(?:shaft|handle)/i.test(text)
        && /(?:grips?|holds?|tilts?|closes?|locked|hand).{0,60}(?:handle|shaft)|(?:handle|shaft).{0,60}(?:grip|grips|held|gripped|locked|staying|stays)/i.test(text)
        && /(?:never\s+cross(?:es|ing)?|does\s+not\s+cross|stays?\s+(?:at|on)\s+the\s+(?:left|right)|shaft\s+staying\s+at|away\s+from\s+(?:his|her|their)\s+face)/i.test(text);
      if (!umbrellaSafe) warnings.push('道具：出现 umbrella（细长杆+钩柄）容易穿帮——写清哪只手握、伞杆位置（never crosses his face），或直接删掉伞');
    }
    if (!musicIsSilent) warnings.push('配乐改到最后统一配：non_diegetic_music 写成 N/A（或删掉音乐描述），画面里只留 overall_soundscape 环境声/动作声；BGM 用 drama_music 整集生成后合成进来，避免每镜各生成一段音乐不连贯');
  }
  return { hasSize, hasMove, facesCamera, hasDialogue, hasEyeline, hasOts, hasAngledSubject, musicText, musicIsSilent, warnings };
}

/**
 * 相邻分镜的接戏/转场检查（advisory，不阻断渲染）。
 * 连续同一场：要求 prev.endState → cur.startState；反向对白 eyeline 应左右翻转；
 * 跨场景/跨时间：transitionIn 不应是裸 cut，建议 dissolve/fade/fadeblack。
 */
export function continuityLint(shots) {
  const list = [...(shots || [])].sort((a, b) => (Number(a.episode) || 1) - (Number(b.episode) || 1) || (Number(a.index) || 0) - (Number(b.index) || 0));
  const pairs = [];
  const warnings = [];
  for (let i = 1; i < list.length; i += 1) {
    const prev = list[i - 1];
    const cur = list[i];
    if ((Number(prev.episode) || 1) !== (Number(cur.episode) || 1)) continue;
    const pScene = String(prev.scene || '').trim();
    const cScene = String(cur.scene || '').trim();
    const sameScene = !!pScene && pScene === cScene;
    // FL2VA 首帧来自上一镜/组尾帧：即使 scene 标签写成更细的空间（如“公路”→“泰坦胸口前臂”），也是连续运镜，不是跨场硬切
    const chainedContinuation = cur.mode === 'fl2va' && !!cur.firstFrame;
    const issues = [];
    if (sameScene) {
      if (!String(prev.endState || '').trim()) issues.push('prevEndStateMissing');
      if (!String(cur.startState || '').trim()) issues.push('curStartStateMissing');
      if (prev.eyelineDir && cur.eyelineDir && ['left', 'right'].includes(prev.eyelineDir) && ['left', 'right'].includes(cur.eyelineDir) && prev.eyelineDir === cur.eyelineDir && String(prev.eyelineTarget || '') !== String(cur.eyelineTarget || '') && String(prev.eyelineTarget || '') && String(cur.eyelineTarget || '')) issues.push('eyelineSameDirection');
      if (['dissolve', 'fade', 'fadeblack', 'fadewhite'].includes(cur.transitionIn)) issues.push('softTransitionInsideScene');
    } else if (pScene && cScene && !chainedContinuation && (!cur.transitionIn || cur.transitionIn === 'cut')) {
      issues.push('hardSceneCut');
    }
    const chainCandidate = sameScene && String(prev.endState || '').trim() && String(prev.endState || '').trim() === String(cur.startState || '').trim() && !cur.firstFrame;
    if (issues.length) warnings.push(`${prev.id}→${cur.id}: ${issues.join(', ')}`);
    pairs.push({ from: prev.id, to: cur.id, sameScene, chainedContinuation, transitionIn: cur.transitionIn || 'cut', issues, chainCandidate: !!chainCandidate });
  }
  return { pairs, warnings };
}

export class H3Bridge {
  constructor({ h3StudioDir, outputsRoot, autoStartStudio = true }) {
    this.studioDir = h3StudioDir;
    this.outputsRoot = outputsRoot;
    this.autoStart = autoStartStudio;
    this.cachedBase = '';
    this.cachedAt = 0;
    this.starting = null;
  }

  async probe(port) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(1800) });
      if (!res.ok) return false;
      const data = await res.json();
      return !!data?.modes;
    } catch {
      return false;
    }
  }

  /** 找到正在运行的 h3-studio；找不到且允许时自动拉起。 */
  async ensure({ allowStart = true } = {}) {
    const now = Date.now();
    if (this.cachedBase && now - this.cachedAt < 15000) {
      if (await this.probe(new URL(this.cachedBase).port)) return { ok: true, base: this.cachedBase };
      this.cachedBase = '';
    }
    const ports = [];
    try {
      const remembered = Number(fs.readFileSync(path.join(this.studioDir, 'data', 'port.txt'), 'utf8').trim());
      if (remembered) ports.push(remembered);
    } catch {}
    for (let p = 7860; p <= 7864; p += 1) if (!ports.includes(p)) ports.push(p);
    for (const port of ports) {
      if (await this.probe(port)) {
        this.cachedBase = `http://127.0.0.1:${port}`;
        this.cachedAt = Date.now();
        return { ok: true, base: this.cachedBase };
      }
    }
    if (!allowStart || !this.autoStart) return { ok: false, error: 'h3-studio 未运行' };
    if (!fs.existsSync(path.join(this.studioDir, 'server.mjs'))) {
      return { ok: false, error: `找不到 h3-studio：${this.studioDir}（可在插件配置 h3StudioDir 修改）` };
    }
    if (!this.starting) {
      this.starting = (async () => {
        try {
          const child = spawn('node', ['server.mjs'], {
            cwd: this.studioDir,
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
            env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
          });
          child.unref();
        } catch (err) {
          return { ok: false, error: `启动 h3-studio 失败: ${err.message}` };
        }
        for (let i = 0; i < 40; i += 1) {
          await new Promise((r) => setTimeout(r, 500));
          let port = 0;
          try {
            port = Number(fs.readFileSync(path.join(this.studioDir, 'data', 'port.txt'), 'utf8').trim());
          } catch {}
          for (const p of port ? [port, 7860] : [7860]) {
            if (await this.probe(p)) {
              this.cachedBase = `http://127.0.0.1:${p}`;
              this.cachedAt = Date.now();
              return { ok: true, base: this.cachedBase, started: true };
            }
          }
        }
        return { ok: false, error: 'h3-studio 启动超时（20 秒），请手动运行 start.bat 查看报错' };
      })().finally(() => {
        this.starting = null;
      });
    }
    return this.starting;
  }

  async api(pathname, { method = 'GET', body, timeoutMs = 30000, allowStart = true } = {}) {
    const ready = await this.ensure({ allowStart });
    if (!ready.ok) throw new Error(ready.error || 'h3-studio 不可用');
    const res = await fetch(ready.base + pathname, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error || `h3-studio ${pathname} → ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  state(opts) {
    return this.api('/api/state', opts);
  }

  runs(opts) {
    return this.api('/api/runs', opts);
  }

  preview(spec) {
    return this.api('/api/preview', { method: 'POST', body: { spec } });
  }

  run(spec) {
    return this.api('/api/run', { method: 'POST', body: { spec }, timeoutMs: 60000 });
  }

  cancel(runId) {
    return this.api(`/api/run/${encodeURIComponent(runId)}/cancel`, { method: 'POST' });
  }

  async pickLora() {
    try {
      const data = await this.api('/api/loras', { allowStart: false });
      const hit = (data.items || []).find((x) => x.pih3 && x.steps === 4);
      if (hit) return hit.path;
    } catch {}
    const modelRoot = process.env.H3_MODEL_DIR || path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'KGeDirector', 'models', 'h3');
    const known = path.join(modelRoot, 'loras', 'pi_h3_4step_adapter', 'diffusion_pytorch_model.safetensors');
    return fs.existsSync(known) ? known : '';
  }

  /** AnyFlow2 Ref2VA 4-step 蒸馏 LoRA（tela 预设 anyflow2-ref2va 的配套权重）。 */
  async findRefTurboLora() {
    try {
      const data = await this.api('/api/loras', { allowStart: false });
      const hit = (data.items || []).find((x) => /anyflow2/i.test(x.name || '') && /ref2va/i.test(x.name || ''));
      if (hit) return hit.path;
    } catch {}
    const cands = [
      path.join(process.env.USERPROFILE || '', '.tela', 'models', 'loras', 'anyflow2_h3_ref2va_33b_4step_bf16.safetensors'),
      path.join(process.env.H3_MODEL_DIR || path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'KGeDirector', 'models', 'h3'), 'loras', 'anyflow2_h3_ref2va_33b_4step_bf16.safetensors'),
    ];
    for (const c of cands) {
      try { if (c && fs.existsSync(c)) return c; } catch {}
    }
    return '';
  }

  /** 由项目 + 镜头 + 音色绑定组装 h3-studio spec。 */
  async buildSpec(project, shot, { voiceAudios = [], outputPath = '' } = {}) {
    const mode = shot.mode || 't2va';
    const width = Number(shot.width) || project.width;
    const height = Number(shot.height) || project.height;
    const frames = roundFrames(shot.frames || shot.durationSec * 24) || 124;
    const outDir = path.join(this.outputsRoot, 'drama', project.id);
    const finalOut = outputPath || path.join(outDir, `${shot.id}.mp4`);
    if (!ASCII.test(finalOut)) throw new Error(`输出路径含非 ASCII 字符，引擎会崩溃：${finalOut}（请改 outputsRoot 配置）`);
    fs.mkdirSync(outDir, { recursive: true });
    fs.mkdirSync(path.dirname(finalOut), { recursive: true });

    const refAudios = [...(shot.refAudios || [])];
    for (const a of voiceAudios) if (!refAudios.includes(a)) refAudios.push(a);

    const spec = {
      mode,
      prompt: shot.prompt,
      promptMode: 'shared',
      prompts: [],
      width,
      height,
      frames,
      segmentFrames: [],
      steps: mode === 'ref2va' ? 26 : Number(project.engineDefaults?.steps) || 5,
      seed: Number.isFinite(Number(shot.seed)) ? Number(shot.seed) : 42,
      format: 'mp4',
      outputPath: finalOut,
      keyframes: mode === 'fl2va' ? [shot.firstFrame, shot.lastFrame].filter(Boolean) : [],
      lastImage: mode === 'fl2va' ? shot.lastFrame || '' : '',
      refImages: mode === 'ref2va' ? (shot.refImages || []).filter(Boolean) : [],
      refVideos: [],
      refAudios: mode === 'ref2va' ? refAudios.slice(0, 3) : mode === 'fl2va' ? refAudios.slice(0, 1) : [],
      loras: [],
      rough: 0,
      kvCache: 6144,
      ramBudget: 0,
      vramBudget: Number(project.engineDefaults?.vramBudget) || 0,
      bake: 'none',
      gpu: null,
      modelDir: '',
      tmpDir: '',
    };
    // 导演台固定 4 步：ref2va 一律走 AnyFlow2 Ref2VA 4-step LoRA（不再回退 25 步、不再询问用户）
    const refTurbo = mode === 'ref2va';
    if (refTurbo) {
      const lora = await this.findRefTurboLora();
      if (lora) { spec.loras = [{ path: lora, scale: 1 }]; spec.steps = 5; }
    } else {
      const lora = await this.pickLora();
      if (lora) spec.loras = [{ path: lora, scale: 1 }];
    }
    const lint = lintPrompt(shot.prompt, mode, { refAudios: spec.refAudios, keyframes: spec.keyframes, audioRoute: shot.audioRoute || '' });
    if (refTurbo && !spec.loras.length) lint.errors.push('ref2va 固定使用 4 步（AnyFlow2 Ref2VA 4-step LoRA），但没找到 anyflow2_h3_ref2va_33b_4step_bf16.safetensors —— 检查 H3_MODEL_DIR\\loras 下的 LoRA 文件（导演台不再回退 25 步）');
    return { spec, lint, estimateSec: estimateSeconds({ width, height, frames, mode, turbo: refTurbo && spec.loras.length > 0 }) };
  }
}
