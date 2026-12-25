import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { normalizeGroupShots, PACING_PRESETS } from './group.mjs';

export const STAGES = ['concept', 'script', 'cast', 'storyboard', 'render', 'assemble', 'done'];
export const MODES = ['t2va', 'fl2va', 'ref2va'];

/** 风格 → 生图 / H3 提示词都要带上的统一风格子句（保证全片风格一致）。 */
export const STYLES = {
  'live-action': { label: '真人写实·电影感', prompt: 'Live-action, cinematic, photorealistic, 35mm film look, natural lighting' },
  anime: { label: '二次元动漫', prompt: 'Japanese 2D anime style, cel-shaded, clean line art, expressive eyes, vibrant colors' },
  pixar: { label: '皮克斯 3D', prompt: 'Pixar-style 3D animation, stylized character design, soft global illumination, expressive eyes, cinematic' },
  guofeng: { label: '国风古风', prompt: 'Chinese ancient-style animation, ink-wash aesthetics, flowing hanfu robes, misty landscapes, elegant' },
  custom: { label: '自定义', prompt: '' },
};

export function styleClause(project) {
  const key = project?.style || '';
  if (key === 'custom') return String(project?.styleCustom || '').trim();
  return STYLES[key]?.prompt || '';
}

export function newId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/** VAE rounds any requested length up to 17n+5 (24 fps). */
export function roundFrames(n) {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v) || v <= 0) return null;
  const k = Math.max(1, Math.ceil((v - 5) / 17));
  return Math.min(345, 17 * k + 5);
}

export function framesForSeconds(sec) {
  return roundFrames(Math.max(1, Number(sec) || 5) * 24) || 124;
}

export function aspectSize(aspect) {
  if (aspect === '16:9') return { width: 1280, height: 736 };
  if (aspect === '1:1') return { width: 1024, height: 1024 };
  return { width: 736, height: 1280 }; // 9:16 vertical drama default
}

/** 画质档位：draft 快速出片（0.4MP 级）/ hd 高清（0.94MP 级）/ uhd 超清 1080P（约 2.09MP）。 */
export const QUALITIES = {
  draft: { label: '快速出片' },
  hd: { label: '高清' },
  uhd: { label: '超清 1080P' },
};

/** 导演语法预设：项目级基调 + 分镜级继承；auto=按场次从大师手册里选。 */
export const DIRECTOR_STYLES = {
  auto: '自动（按场次选用大师语法）',
  hitchcock: '希区柯克·悬念/视点',
  kubrick: '库布里克·对称/单点透视',
  kurosawa: '黑泽明·天气/群像调度',
  scorsese: '斯科塞斯·欲望运动/音乐',
  spielberg: '斯皮尔伯格·纵深/反应优先',
};

/** 编剧风格预设：用世界编剧的「结构+因果」方法，适配 30–90 秒短剧。 */
export const SCREENWRITER_STYLES = {
  auto: '自动（按题材选）',
  wilder: '比利·怀德·严谨铺垫/反讽',
  coen: '科恩兄弟·黑色幽默/连锁反噬',
  towne: '罗伯特·唐恩·悬疑/层层真相',
  goldman: '威廉·高德曼·目标/阻碍/反转',
  serling: '罗德·塞林·高概念/单集反转',
};

/** 分镜级转场（由下一镜的 transitionIn 决定它与上一镜之间的衔接）。 */
export const TRANSITIONS = ['cut', 'dissolve', 'fade', 'fadeblack', 'fadewhite', 'wipeleft', 'wiperight', 'slideleft', 'slideright'];

export function qualitySize(aspect, quality) {
  const q = quality === 'draft' ? 'draft' : quality === 'uhd' ? 'uhd' : 'hd';
  if (q === 'draft') {
    if (aspect === '16:9') return { width: 832, height: 480 };
    if (aspect === '1:1') return { width: 768, height: 768 };
    return { width: 576, height: 1024 };
  }
  if (q === 'uhd') {
    if (aspect === '16:9') return { width: 1920, height: 1088 };
    if (aspect === '1:1') return { width: 1440, height: 1440 };
    return { width: 1152, height: 2048 };
  }
  if (aspect === '16:9') return { width: 1280, height: 736 };
  if (aspect === '1:1') return { width: 1024, height: 1024 };
  return { width: 864, height: 1536 };
}

function atomicWrite(file, text) {
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export class Store {
  constructor({ projectsRoot, voicesRoot, outputsRoot }) {
    this.projectsRoot = projectsRoot;
    this.voicesRoot = voicesRoot;
    this.outputsRoot = outputsRoot;
    for (const dir of [projectsRoot, voicesRoot, outputsRoot]) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.stateFile = path.join(projectsRoot, 'state.json');
    this.voicesFile = path.join(voicesRoot, 'library.json');
  }

  /* ------------------------------------------------------------- state */

  readState() {
    return readJson(this.stateFile, { activeProjectId: null }) || { activeProjectId: null };
  }

  writeState(patch) {
    const next = { ...this.readState(), ...patch };
    atomicWrite(this.stateFile, JSON.stringify(next, null, 2));
    return next;
  }

  /* ---------------------------------------------------------- projects */

  projectDir(id) {
    if (!/^[a-z0-9-]+$/.test(String(id))) throw new Error('非法项目 id');
    return path.join(this.projectsRoot, id);
  }

  projectFile(id) {
    return path.join(this.projectDir(id), 'project.json');
  }

  listProjects() {
    const out = [];
    let entries = [];
    try {
      entries = fs.readdirSync(this.projectsRoot, { withFileTypes: true });
    } catch {
      return out;
    }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const p = readJson(path.join(this.projectsRoot, e.name, 'project.json'));
      if (!p || !p.id) continue;
      const shots = Array.isArray(p.shots) ? p.shots : [];
      out.push({
        id: p.id,
        title: p.title,
        stage: p.stage,
        updatedAt: p.updatedAt,
        synopsis: String(p.synopsis || '').slice(0, 120),
        shotCount: shots.length,
        doneCount: shots.filter((s) => s.status === 'done').length,
      });
    }
    out.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return out;
  }

  createProject(input) {
    const title = String(input.title || '').trim();
    if (!title) throw new Error('标题不能为空');
    const id = newId('d');
    const dir = this.projectDir(id);
    fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
    const aspect = input.aspect === '16:9' || input.aspect === '1:1' ? input.aspect : '9:16';
    const quality = QUALITIES[input.quality] ? input.quality : 'hd';
    const size = qualitySize(aspect, quality);
    const now = new Date().toISOString();
    const project = {
      id,
      title,
      synopsis: String(input.synopsis || '').trim(),
      genre: Array.isArray(input.genre) ? input.genre : [],
      tone: String(input.tone || ''),
      audience: String(input.audience || ''),
      aspect,
      width: Number(input.width) || size.width,
      height: Number(input.height) || size.height,
      quality,
      // 导演台固定走 4 步生成：ref2va 使用 AnyFlow2 Ref2VA 4-step LoRA（不再提供/询问 25 步）
      ref2va4step: true,
      directorStyle: DIRECTOR_STYLES[input.directorStyle] ? input.directorStyle : 'auto',
      screenwriterStyle: SCREENWRITER_STYLES[input.screenwriterStyle] ? input.screenwriterStyle : 'auto',
      pacingPreset: PACING_PRESETS[input.pacingPreset] ? input.pacingPreset : 'auto',
      textOnlyVisuals: !!input.textOnlyVisuals,
      outline: {},
      bgmPath: '',
      bgmVolume: 0.18,
      episodes: Math.max(1, Math.round(Number(input.episodes) || 1)),
      episodeDurationSec: Math.max(5, Math.round(Number(input.episodeDurationSec) || 60)),
      episodeOffset: Math.max(1, Math.round(Number(input.episodeOffset) || 1)),
      style: STYLES[input.style] ? input.style : '',
      styleCustom: String(input.styleCustom || ''),
      stage: 'concept',
      createdAt: now,
      updatedAt: now,
      cast: [],
      assets: [],
      shots: [],
      assembly: { output: '', status: '', srt: '', bgm: '' },
      assemblies: {},
      engineDefaults: { steps: 5, vramBudget: 11000 },
      workspaceId: '',
      sessionId: '',
    };
    atomicWrite(this.projectFile(id), JSON.stringify(project, null, 2));
    this.writeState({ activeProjectId: id });
    return project;
  }

  getProject(id) {
    const p = readJson(this.projectFile(id));
    if (!p) throw new Error(`项目不存在: ${id}`);
    // 旧项目向后兼容：新字段缺失时回退默认值
    if (!p.episodes) p.episodes = 1;
    if (!p.episodeDurationSec) p.episodeDurationSec = 60;
    if (!p.episodeOffset) p.episodeOffset = 1;
    if (p.style === undefined) p.style = '';
    if (!p.assemblies) p.assemblies = {};
    if (!Array.isArray(p.assets)) p.assets = [];
    if (!p.quality) p.quality = (Number(p.width) || 0) * (Number(p.height) || 0) <= 600000 ? 'draft' : 'hd';
    // 所有项目固定 4 步；旧项目里遗留的 false 也按 true 处理
    p.ref2va4step = true;
    if (!p.directorStyle || !DIRECTOR_STYLES[p.directorStyle]) p.directorStyle = 'auto';
    if (!p.screenwriterStyle || !SCREENWRITER_STYLES[p.screenwriterStyle]) p.screenwriterStyle = 'auto';
    if (!p.pacingPreset || !PACING_PRESETS[p.pacingPreset]) p.pacingPreset = 'auto';
    if (p.textOnlyVisuals === undefined) p.textOnlyVisuals = false;
    if (!p.outline || typeof p.outline !== 'object') p.outline = {};
    if (p.bgmPath === undefined) p.bgmPath = '';
    if (p.bgmVolume === undefined) p.bgmVolume = 0.18;
    return p;
  }

  saveProject(p) {
    p.updatedAt = new Date().toISOString();
    atomicWrite(this.projectFile(p.id), JSON.stringify(p, null, 2));
    return p;
  }

  updateProject(id, patch = {}) {
    const p = this.getProject(id);
    const allowed = ['title', 'synopsis', 'genre', 'tone', 'audience', 'aspect', 'width', 'height', 'quality', 'ref2va4step', 'directorStyle', 'screenwriterStyle', 'pacingPreset', 'textOnlyVisuals', 'outline', 'bgmPath', 'bgmVolume', 'stage', 'assembly', 'assemblies', 'engineDefaults', 'workspaceId', 'sessionId', 'source', 'episodes', 'episodeDurationSec', 'episodeOffset', 'style', 'styleCustom', 'assets'];
    for (const key of allowed) {
      if (patch[key] === undefined) continue;
      if (key === 'stage' && !STAGES.includes(patch.stage)) throw new Error(`非法阶段: ${patch.stage}`);
      if (key === 'quality' && !QUALITIES[patch.quality]) throw new Error(`非法画质: ${patch.quality}`);
      if (key === 'ref2va4step') continue; // 固定 4 步，忽略关闭请求
      if (key === 'directorStyle' && !DIRECTOR_STYLES[patch.directorStyle]) throw new Error(`非法导演风格: ${patch.directorStyle}`);
      if (key === 'screenwriterStyle' && !SCREENWRITER_STYLES[patch.screenwriterStyle]) throw new Error(`非法编剧风格: ${patch.screenwriterStyle}`);
      if (key === 'pacingPreset' && !PACING_PRESETS[patch.pacingPreset]) throw new Error(`非法节奏预设: ${patch.pacingPreset}（可选：${Object.keys(PACING_PRESETS).join('/')}）`);
      if (key === 'bgmVolume') patch.bgmVolume = Math.min(1, Math.max(0, Number(patch.bgmVolume) || 0));
      if (key === 'assembly' || key === 'engineDefaults' || key === 'assemblies') p[key] = { ...p[key], ...patch[key] };
      else p[key] = patch[key];
    }
    if ((patch.quality !== undefined || patch.aspect !== undefined) && patch.width === undefined && patch.height === undefined) {
      const size = qualitySize(p.aspect, p.quality);
      p.width = size.width;
      p.height = size.height;
    }
    return this.saveProject(p);
  }

  /* -------------------------------------------------------------- cast */

  addCast(id, member) {
    const p = this.getProject(id);
    const name = String(member.name || '').trim();
    if (!name) throw new Error('角色名不能为空');
    const n = p.cast.length + 1;
    const entry = {
      id: 'c' + n,
      name,
      role: String(member.role || ''),
      appearance: String(member.appearance || ''),
      personality: String(member.personality || ''),
      voiceId: String(member.voiceId || ''),
      refImage: String(member.refImage || ''),
      refFullImage: String(member.refFullImage || member.fullImage || ''),
      speaker: 'S' + n,
    };
    p.cast.push(entry);
    this.saveProject(p);
    return entry;
  }

  updateCast(id, characterId, patch = {}) {
    const p = this.getProject(id);
    const c = p.cast.find((x) => x.id === characterId);
    if (!c) throw new Error(`角色不存在: ${characterId}`);
    for (const key of ['name', 'role', 'appearance', 'personality', 'voiceId', 'refImage', 'refFullImage']) {
      if (patch[key] !== undefined) c[key] = String(patch[key]);
    }
    this.saveProject(p);
    return c;
  }

  removeCast(id, characterId) {
    const p = this.getProject(id);
    p.cast = p.cast.filter((x) => x.id !== characterId);
    this.saveProject(p);
    return { removed: characterId };
  }

  /* ------------------------------------------------------------ assets */

  addAsset(id, asset) {
    const p = this.getProject(id);
    const name = String(asset.name || '').trim();
    if (!name) throw new Error('资产名不能为空');
    const kind = ['scene', 'prop', 'costume'].includes(asset.kind) ? asset.kind : 'scene';
    const n = (p.assets || []).length + 1;
    const entry = {
      id: 'a' + n, kind, name,
      description: String(asset.description || ''),
      refImage: String(asset.refImage || ''),
      createdAt: new Date().toISOString(),
    };
    p.assets = [...(p.assets || []), entry];
    this.saveProject(p);
    return entry;
  }

  updateAsset(id, assetId, patch = {}) {
    const p = this.getProject(id);
    const a = (p.assets || []).find((x) => x.id === assetId);
    if (!a) throw new Error(`资产不存在: ${assetId}`);
    for (const key of ['kind', 'name', 'description', 'refImage']) {
      if (patch[key] !== undefined) a[key] = patch[key];
    }
    this.saveProject(p);
    return a;
  }

  removeAsset(id, assetId) {
    const p = this.getProject(id);
    p.assets = (p.assets || []).filter((x) => x.id !== assetId);
    this.saveProject(p);
    return { removed: assetId };
  }

  /* ------------------------------------------------------------- shots */

  addShot(id, shot) {
    const p = this.getProject(id);
    const n = p.shots.length + 1;
    const mode = MODES.includes(shot.mode) ? shot.mode : 't2va';
    const durationSec = Number(shot.durationSec) || 5;
    const entry = {
      id: 's' + String(n).padStart(2, '0'),
      index: n,
      title: String(shot.title || `镜头 ${n}`),
      episode: Math.max(1, Math.round(Number(shot.episode) || 1)),
      scene: String(shot.scene || ''),
      durationSec,
      frames: roundFrames(shot.frames || durationSec * 24) || 124,
      mode,
      audioRoute: ['native', 'timbre', 'tts'].includes(shot.audioRoute) ? shot.audioRoute : (mode === 'ref2va' ? 'timbre' : 'native'),
      ttsAudio: String(shot.ttsAudio || ''),
      prompt: String(shot.prompt || ''),
      dialogue: Array.isArray(shot.dialogue) ? shot.dialogue : [],
      refImages: Array.isArray(shot.refImages) ? shot.refImages : [],
      refAudios: Array.isArray(shot.refAudios) ? shot.refAudios : [],
      assetIds: Array.isArray(shot.assetIds) ? shot.assetIds.map((x) => String(x)) : [],
      firstFrame: String(shot.firstFrame || ''),
      lastFrame: String(shot.lastFrame || ''),
      groupShots: normalizeGroupShots(shot.groupShots),
      actualCutsSec: Array.isArray(shot.actualCutsSec) ? shot.actualCutsSec : [],
      detectedCutsSec: Array.isArray(shot.detectedCutsSec) ? shot.detectedCutsSec : [],
      cutDeltasSec: Array.isArray(shot.cutDeltasSec) ? shot.cutDeltasSec : [],
      cutWarnings: Array.isArray(shot.cutWarnings) ? shot.cutWarnings : [],
      cutCheckedAt: String(shot.cutCheckedAt || ''),
      propState: String(shot.propState || ''),
      seed: Number.isFinite(Number(shot.seed)) ? Math.round(Number(shot.seed)) : 42,
      status: 'pending',
      runId: '',
      output: '',
      error: '',
      notes: String(shot.notes || ''),
      shotSize: String(shot.shotSize || ''),
      cameraAngle: String(shot.cameraAngle || ''),
      cameraMove: String(shot.cameraMove || ''),
      blocking: String(shot.blocking || ''),
      eyelineDir: String(shot.eyelineDir || ''),
      eyelineTarget: String(shot.eyelineTarget || ''),
      startState: String(shot.startState || ''),
      endState: String(shot.endState || ''),
      transitionIn: TRANSITIONS.includes(shot.transitionIn) ? shot.transitionIn : 'cut',
      transitionDur: Number.isFinite(Number(shot.transitionDur)) && Number(shot.transitionDur) > 0 ? Number(shot.transitionDur) : 0.45,
      versions: [],
    };
    p.shots.push(entry);
    this.saveProject(p);
    return entry;
  }

  updateShot(id, shotId, patch = {}) {
    const p = this.getProject(id);
    const s = p.shots.find((x) => x.id === shotId);
    if (!s) throw new Error(`镜头不存在: ${shotId}`);
    const allowed = ['title', 'episode', 'scene', 'durationSec', 'frames', 'mode', 'audioRoute', 'ttsAudio', 'prompt', 'dialogue', 'refImages', 'refAudios', 'assetIds', 'firstFrame', 'lastFrame', 'groupShots', 'actualCutsSec', 'detectedCutsSec', 'cutDeltasSec', 'cutWarnings', 'cutCheckedAt', 'propState', 'seed', 'status', 'runId', 'output', 'error', 'notes', 'shotSize', 'cameraAngle', 'cameraMove', 'blocking', 'eyelineDir', 'eyelineTarget', 'startState', 'endState', 'transitionIn', 'transitionDur', 'index', 'startedAt', 'estimateSec', 'versions'];
    for (const key of allowed) {
      if (patch[key] !== undefined) s[key] = patch[key];
    }
    if (patch.durationSec !== undefined && patch.frames === undefined) {
      s.frames = roundFrames(Number(patch.durationSec) * 24) || s.frames;
    }
    if (patch.frames !== undefined) s.frames = roundFrames(patch.frames) || s.frames;
    if (patch.groupShots !== undefined) s.groupShots = normalizeGroupShots(patch.groupShots);
    if (patch.transitionIn !== undefined && !TRANSITIONS.includes(s.transitionIn)) s.transitionIn = 'cut';
    if (s.mode && !MODES.includes(s.mode)) s.mode = 't2va';
    this.saveProject(p);
    return s;
  }

  removeShot(id, shotId) {
    const p = this.getProject(id);
    p.shots = p.shots.filter((x) => x.id !== shotId);
    p.shots.forEach((s, i) => { s.index = i + 1; });
    this.saveProject(p);
    return { removed: shotId };
  }

  /** 删除项目目录与记录；不动音色库（跨项目共享）。 */
  deleteProject(id) {
    const dir = this.projectDir(id);
    fs.rmSync(dir, { recursive: true, force: true });
    const state = this.readState();
    if (state.activeProjectId === id) {
      const rest = this.listProjects();
      this.writeState({ activeProjectId: rest[0]?.id || null });
    }
    return { removed: id };
  }

  /* ------------------------------------------------------------ voices */

  readVoices() {
    const lib = readJson(this.voicesFile, { voices: [] });
    return Array.isArray(lib?.voices) ? lib.voices : [];
  }

  writeVoices(voices) {
    atomicWrite(this.voicesFile, JSON.stringify({ voices }, null, 2));
  }

  getVoice(voiceId) {
    const v = this.readVoices().find((x) => x.id === voiceId);
    if (!v) throw new Error(`音色不存在: ${voiceId}`);
    return v;
  }

  addVoice(entry) {
    const voices = this.readVoices();
    const id = newId('v');
    const record = {
      id,
      name: String(entry.name || '').trim() || id,
      description: String(entry.description || ''),
      transcript: String(entry.transcript || ''),
      tags: Array.isArray(entry.tags) ? entry.tags : [],
      audio: String(entry.audio || ''),
      source: String(entry.source || ''),
      durationSec: Number(entry.durationSec) || 0,
      createdAt: new Date().toISOString(),
    };
    voices.push(record);
    this.writeVoices(voices);
    return record;
  }

  updateVoice(voiceId, patch = {}) {
    const voices = this.readVoices();
    const v = voices.find((x) => x.id === voiceId);
    if (!v) throw new Error(`音色不存在: ${voiceId}`);
    for (const key of ['name', 'description', 'transcript', 'tags', 'audio', 'source', 'durationSec']) {
      if (patch[key] !== undefined) v[key] = patch[key];
    }
    this.writeVoices(voices);
    return v;
  }

  removeVoice(voiceId) {
    const voices = this.readVoices();
    const v = voices.find((x) => x.id === voiceId);
    this.writeVoices(voices.filter((x) => x.id !== voiceId));
    for (const f of [v?.audio, v?.source]) {
      if (f && f.startsWith(this.voicesRoot)) fs.rmSync(f, { force: true });
    }
    return { removed: voiceId };
  }

  voiceFile(id, ext) {
    return path.join(this.voicesRoot, id + ext);
  }
}
