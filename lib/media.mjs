import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';

function runTool(exe, args, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const resolved = exe === 'ffmpeg'
      ? (process.env.KGE_FFMPEG || 'ffmpeg')
      : exe === 'ffprobe' ? (process.env.KGE_FFPROBE || 'ffprobe') : exe;
    let child;
    try {
      child = spawn(resolved, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      reject(new Error(`无法启动 ${exe}: ${err.message}`));
      return;
    }
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      reject(new Error(`${exe} 超时（${Math.round(timeoutMs / 1000)}s）`));
    }, timeoutMs);
    child.stdout.on('data', (d) => { stdout += d.toString(); if (stdout.length > 200000) stdout = stdout.slice(-100000); });
    child.stderr.on('data', (d) => { stderr += d.toString(); if (stderr.length > 400000) stderr = stderr.slice(-200000); });
    child.on('error', (err) => { clearTimeout(timer); reject(new Error(`${exe} 启动失败: ${err.message}`)); });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

export async function ffprobeDuration(file) {
  const { code, stdout } = await runTool('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], 30000);
  const sec = Number(String(stdout).trim());
  if (code !== 0 || !Number.isFinite(sec)) throw new Error(`无法读取媒体时长: ${file}`);
  return sec;
}

/** 读取视频/音频轨各自时长（秒），用于检查合成后音画对齐。 */
export async function ffprobeTrackDurations(file) {
  const { code, stdout } = await runTool('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,duration', '-of', 'json', file], 30000);
  if (code !== 0) throw new Error(`无法读取轨道时长: ${file}`);
  let data;
  try { data = JSON.parse(stdout); } catch { data = {}; }
  const streams = Array.isArray(data.streams) ? data.streams : [];
  const get = (type) => {
    const st = streams.find((x) => x.codec_type === type && Number.isFinite(Number(x.duration)));
    return st ? Number(st.duration) : null;
  };
  return { video: get('video'), audio: get('audio') };
}

/**
 * 用 FFmpeg scene-score 检测视频内硬切点（组内多镜校验用）。
 * 返回 [{t, score}]（升序）；阈值越低越敏感，动作片默认 0.12，候选中再按预期切点匹配。
 */
export async function detectSceneCuts(file, { threshold = 0.12 } = {}) {
  if (!file || !fs.existsSync(file)) throw new Error(`detectSceneCuts: 文件不存在: ${file}`);
  const { stderr } = await runTool('ffmpeg', [
    '-hide_banner', '-nostats', '-i', file, '-an',
    '-vf', `select='gt(scene,${threshold})',metadata=print`, '-f', 'null', '-',
  ], 180000);
  const cuts = [];
  let pending = null;
  for (const line of String(stderr || '').split(/\r?\n/)) {
    const mt = line.match(/pts_time:([0-9]+(?:\.[0-9]+)?)/);
    if (mt) { pending = { t: Number(mt[1]), score: null }; continue; }
    const ms = line.match(/lavfi\.scene_score=([0-9.]+)/);
    if (ms && pending) {
      pending.score = Number(ms[1]);
      if (Number.isFinite(pending.t) && pending.t > 0.02) cuts.push(pending);
      pending = null;
    }
  }
  cuts.sort((a, b) => a.t - b.t);
  return { file, threshold, cuts: cuts.map((c) => ({ t: Math.round(c.t * 1e6) / 1e6, score: c.score })) };
}

/** 裁剪参考音频为 wav（H3 音频参考要求 2–15 秒）。 */
export async function trimAudio(src, dst, startSec = 0, endSec = 15) {
  const args = ['-y', '-ss', String(Math.max(0, startSec)), '-to', String(Math.max(0.1, endSec)), '-i', src, '-vn', '-ac', '1', '-ar', '32000', '-c:a', 'pcm_s16le', dst];
  const { code, stderr } = await runTool('ffmpeg', args, 120000);
  if (code !== 0 || !fs.existsSync(dst)) throw new Error(`音频裁剪失败: ${stderr.slice(-400)}`);
  return dst;
}

/** 从视频提取一帧（position: 'last' | 'first' | 秒数）。 */
export async function extractFrame(video, dst, position = 'last') {
  let ss = 0;
  if (position === 'last') {
    const dur = await ffprobeDuration(video);
    ss = Math.max(0, dur - 0.15);
  } else if (typeof position === 'number') {
    ss = Math.max(0, position);
  }
  const args = ['-y', '-ss', String(ss), '-i', video, '-frames:v', '1', '-q:v', '2', dst];
  const { code, stderr } = await runTool('ffmpeg', args, 120000);
  if (code !== 0 || !fs.existsSync(dst)) throw new Error(`抽帧失败: ${stderr.slice(-400)}`);
  return dst;
}

function srtTime(sec) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const mm = ms % 1000;
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(mm, 3)}`;
}

/** shots: [{offsetSec, dialogue:[{character,text,startSec,endSec}]}]; nameById 把角色 id 映射成名字 */
export function buildCues(shots, nameById = {}) {
  const cues = [];
  for (const shot of shots) {
    for (const line of shot.dialogue || []) {
      const text = String(line.text || '').trim();
      if (!text) continue;
      const start = Number(line.startSec) || 0;
      const end = Number(line.endSec) || start + Math.max(1.5, text.length / 4.5);
      cues.push({
        start: shot.offsetSec + start,
        end: shot.offsetSec + Math.max(end, start + 0.8),
        text: (line.character ? `${nameById[line.character] || line.character}：` : '') + text,
      });
    }
  }
  cues.sort((a, b) => a.start - b.start);
  return cues;
}

export function buildSrt(shots, nameById = {}) {
  const cues = buildCues(shots, nameById);
  return cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');
}

function assTime(sec) {
  const cs = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const c2 = cs % 100;
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${h}:${pad(m)}:${pad(s)}.${pad(c2)}`;
}

function assColor(hex) {
  let c = String(hex || '#FFFFFF').replace('#', '');
  if (c.length === 3) c = c.split('').map((x) => x + x).join('');
  if (!/^[0-9a-f]{6}$/i.test(c)) c = 'FFFFFF';
  return '&H00' + (c.slice(4, 6) + c.slice(2, 4) + c.slice(0, 2)).toUpperCase();
}

/** 带样式的 ASS 字幕（烧录用） */
export function buildAss(cues, { width = 480, height = 832, fontSize, fontColor = '#FFFFFF', outlineColor = '#000000', marginV } = {}) {
  const fs = Number(fontSize) || Math.round(height * 0.04);
  const mv = Number.isFinite(Number(marginV)) ? Number(marginV) : Math.round(height * 0.06);
  const header = [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${width}`, `PlayResY: ${height}`, 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,Microsoft YaHei,${fs},${assColor(fontColor)},&H000000FF,${assColor(outlineColor)},&H00000000,-1,0,0,0,100,100,0,0,1,2,0,2,20,20,${mv},1`, '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n') + '\n';
  const events = cues.map((c) => `Dialogue: 0,${assTime(c.start)},${assTime(c.end)},Default,,0,0,0,,${String(c.text).replace(/[\r\n]+/g, ' ').replace(/[{}]/g, (m) => (m === '{' ? '(' : ')'))}`).join('\n');
  return header + events + '\n';
}

function escapeSubPath(p) {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

/**
 * 把已完成镜头按顺序合成成片。
 * opts: { bgmPath, bgmVolume, subtitles, burnSubtitles, outputName,
 *         fontSize, fontColor, outlineColor, marginV, transition:'none'|'fade', fadeSec }
 */
export async function assembleProject(project, projectDir, opts = {}) {
  const shots = (project.shots || [])
    .filter((s) => s.status === 'done' && s.output && fs.existsSync(s.output))
    .sort((a, b) => (a.index || 0) - (b.index || 0));
  if (!shots.length) throw new Error('没有已完成的镜头可合成（先用 drama_render 生成并 sync）');

  const durations = [];
  for (const s of shots) durations.push(await ffprobeDuration(s.output));
  let offset = 0;
  const timed = shots.map((s, i) => {
    const t = { ...s, offsetSec: offset, realDuration: durations[i] };
    offset += durations[i];
    return t;
  });
  // TTS 路线：用真实配音时长校准第一句台词的字幕时长
  for (const s of timed) {
    if (s.ttsAudio && fs.existsSync(s.ttsAudio) && Array.isArray(s.dialogue) && s.dialogue.length) {
      try {
        const ad = await ffprobeDuration(s.ttsAudio);
        s.dialogue = s.dialogue.map((d, i) => (i === 0 ? { ...d, endSec: Math.min(Number(s.durationSec) || (ad + 1), (Number(d.startSec) || 0) + ad) } : d));
      } catch {}
    }
  }

  const listFile = path.join(projectDir, 'concat.txt');
  await fsp.writeFile(listFile, timed.map((s) => `file '${s.output.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n') + '\n', 'utf8');

  const srtFile = path.join(projectDir, 'subtitles.srt');
  const nameById = Object.fromEntries((project.cast || []).map((c) => [c.id, c.name]));
  const cues = buildCues(timed, nameById);
  const srt = cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');
  if (srt.trim()) await fsp.writeFile(srtFile, srt, 'utf8');
  const assFile = path.join(projectDir, 'subtitles.ass');
  if (cues.length && opts.burnSubtitles) {
    await fsp.writeFile(assFile, buildAss(cues, {
      width: Number(opts.width) || project.width || 480, height: Number(opts.height) || project.height || 832,
      fontSize: opts.fontSize, fontColor: opts.fontColor, outlineColor: opts.outlineColor, marginV: opts.marginV,
    }), 'utf8');
  }

  const outName = String(opts.outputName || `${project.id}-final.mp4`).replace(/[^\w.-]/g, '_');
  const output = path.join(projectDir, outName.endsWith('.mp4') ? outName : outName + '.mp4');

  const bgm = opts.bgmPath && fs.existsSync(opts.bgmPath) ? opts.bgmPath : '';
  const bgmVol = Math.min(1, Math.max(0, Number(opts.bgmVolume) || 0.18));
  // 转场：opts.transition 省略或 'auto' 时使用每镜的 transitionIn；'none' 全部硬切；其他值统一覆盖。
  const uniform = !opts.transition || opts.transition === 'auto' ? null : (opts.transition === 'none' ? 'cut' : String(opts.transition));
  const defaultDur = Math.min(3, Math.max(0.1, Number(opts.fadeSec) || 0.45));
  const allowed = ['dissolve', 'fade', 'fadeblack', 'fadewhite', 'wipeleft', 'wiperight', 'slideleft', 'slideright'];
  const plans = [];
  for (let i = 1; i < timed.length; i += 1) {
    let kind = uniform || String(timed[i].transitionIn || 'cut');
    if (kind === 'cut' || kind === 'none' || !allowed.includes(kind)) { plans.push({ kind: 'cut', dur: 0 }); continue; }
    let d = Math.min(3, Math.max(0.1, uniform ? defaultDur : (Number(timed[i].transitionDur) || defaultDur)));
    d = Math.min(d, Math.min(durations[i - 1], durations[i]) * 0.8);
    if (d < 0.08) { plans.push({ kind: 'cut', dur: 0 }); continue; }
    plans.push({ kind, dur: Math.round(d * 1000) / 1000 });
  }
  const anyXfade = plans.some((p) => p.kind !== 'cut');
  const n = timed.length;
  const totalDur = timed.reduce((a, b) => a + b.realDuration, 0);
  const outDur = Math.max(0, totalDur - plans.filter((p) => p.kind !== 'cut').reduce((a, p) => a + p.dur, 0));
  const parts = [];
  for (let i = 0; i < n; i += 1) {
    const d = Math.max(0.04, durations[i]).toFixed(6);
    parts.push(`[${i}:v]fps=24,format=yuv420p,trim=duration=${d},setpts=PTS-STARTPTS,settb=AVTB[v${i}]`);
    // H3 的完整音频轨可能比视频轨短（例如 4.82s vs 5.17s）。必须先裁到/补到该镜头视频时长，
    // 否则 concat 会把下一镜音频提前接上、整片越往后越对不上口型。
    parts.push(`[${i}:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,atrim=0:${d},asetpts=PTS-STARTPTS,apad=whole_dur=${d}[a${i}]`);
  }
  let vprev = 'v0';
  let aprev = 'a0';
  if (anyXfade) {
    let acc = durations[0];
    for (let i = 1; i < n; i += 1) {
      const pl = plans[i - 1];
      if (pl.kind === 'cut') {
        parts.push(`[${vprev}][v${i}]concat=n=2:v=1:a=0[vx${i}]`);
        parts.push(`[${aprev}][a${i}]concat=n=2:v=0:a=1[ax${i}]`);
        acc += durations[i];
      } else {
        const off = Math.max(0, acc - pl.dur);
        parts.push(`[${vprev}][v${i}]xfade=transition=${pl.kind}:duration=${pl.dur}:offset=${off.toFixed(3)}[vx${i}]`);
        parts.push(`[${aprev}][a${i}]acrossfade=d=${pl.dur}[ax${i}]`);
        acc = acc + durations[i] - pl.dur;
      }
      vprev = `vx${i}`; aprev = `ax${i}`;
    }
  } else if (n > 1) {
    const vin = Array.from({ length: n }, (_, i) => `[v${i}]`).join('');
    const ain = Array.from({ length: n }, (_, i) => `[a${i}]`).join('');
    parts.push(`${vin}concat=n=${n}:v=1:a=0[vcat]`);
    parts.push(`${ain}concat=n=${n}:v=0:a=1[acat]`);
    vprev = 'vcat'; aprev = 'acat';
  }
  let vout = vprev;
  let aout = aprev;
  if (opts.burnSubtitles && cues.length) {
    parts.push(`[${vprev}]subtitles=filename='${escapeSubPath(assFile)}'[vsub]`);
    vout = 'vsub';
  }
  if (bgm) {
    const fi = Math.min(1.2, outDur * 0.08);
    const fo = Math.min(2.2, outDur * 0.12);
    parts.push(`[${n}:a]atrim=0:${outDur.toFixed(3)},asetpts=PTS-STARTPTS,volume=${bgmVol},afade=t=in:st=0:d=${fi.toFixed(2)},afade=t=out:st=${Math.max(0, outDur - fo).toFixed(3)}:d=${fo.toFixed(2)}[bgm]`);
    parts.push(`[${aout}][bgm]amix=inputs=2:duration=first:normalize=0[aout2]`);
    aout = 'aout2';
  }
  const args = ['-y'];
  for (const s of timed) args.push('-i', s.output);
  if (bgm) args.push('-stream_loop', '-1', '-i', bgm);
  args.push(
    '-filter_complex', parts.join(';'),
    '-map', `[${vout}]`, '-map', `[${aout}]`,
    '-t', outDur.toFixed(3),
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', output,
  );

  const { code, stderr } = await runTool('ffmpeg', args, 600000);
  if (code !== 0 || !fs.existsSync(output)) throw new Error(`合成失败: ${stderr.slice(-600)}`);
  const durationSec = await ffprobeDuration(output);
  const trackDur = await ffprobeTrackDurations(output);
  const avDeltaSec = trackDur.audio != null && trackDur.video != null ? Math.abs(trackDur.audio - trackDur.video) : null;
  if (avDeltaSec != null && avDeltaSec > 0.15) {
    throw new Error(`合成结果音画时长不一致（video ${trackDur.video.toFixed(3)}s / audio ${trackDur.audio.toFixed(3)}s，差 ${avDeltaSec.toFixed(3)}s）：拒绝交付，请检查镜头音轨补齐/转场链`);
  }
  return {
    output,
    durationSec: Math.round(durationSec * 100) / 100,
    shotCount: shots.length,
    srt: srt.trim() ? srtFile : '',
    bgm: bgm || '',
    ass: cues.length && opts.burnSubtitles ? assFile : '',
    transition: anyXfade ? (uniform || 'per-shot') : 'none',
    transitionPlan: plans,
    videoSec: trackDur.video != null ? Math.round(trackDur.video * 1000) / 1000 : null,
    audioSec: trackDur.audio != null ? Math.round(trackDur.audio * 1000) / 1000 : null,
    avDeltaSec: avDeltaSec != null ? Math.round(avDeltaSec * 1000) / 1000 : null,
  };
}
