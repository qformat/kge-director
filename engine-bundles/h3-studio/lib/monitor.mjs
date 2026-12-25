export const STAGES = [
  { id: 'init', label: '初始化引擎', short: '初始化', weight: 2 },
  { id: 'text', label: '文本编码', short: '文本', weight: 4 },
  { id: 'cond', label: '参考条件编码', short: '条件', weight: 3 },
  { id: 'bank', label: '调制缓存', short: '调制', weight: 5 },
  { id: 'dit', label: 'DiT 采样', short: '采样', weight: 70 },
  { id: 'video', label: '视频 VAE 解码', short: '视频', weight: 11 },
  { id: 'audio', label: '音频 VAE', short: '音频', weight: 3 },
  { id: 'mux', label: '封装输出', short: '封装', weight: 2 },
];

const STAGE_BY_PREFIX = [
  [/^Text encoder\b/, 'text'],
  [/^Image VAE encode\b/, 'cond'],
  [/^Video VAE encode\b/, 'cond'],
  [/^Audio VAE encode\b/, 'cond'],
  [/^packed rows\b/, 'cond'],
  [/^conditioning\b/, 'cond'],
  [/^using (portable )?BF16 modulation bank\b/, 'bank'],
  [/^modulation bank\b/, 'bank'],
  [/^using BF16 modulation bank\b/, 'bank'],
  [/^DiT load\b/, 'dit'],
  [/^DiT \d+\/\d+/, 'dit'],
  [/^DiT total\b/, 'dit'],
  [/^video VAE\b/, 'video'],
  [/^Video VAE decode\b/, 'video'],
  [/^Audio VAE decode\b/, 'audio'],
  [/^VAE and media output\b/, 'mux'],
  [/^baked \d+ BF16/, 'mux'],
];

const ERROR_RE = /^(cannot|failed|invalid|unsupported|unable|error|fatal|out of memory)\b/i;

export function createTracker() {
  const state = {
    stage: 'init',
    completed: new Set(),
    steps: { cur: 0, total: 0 },
    detail: '',
    errors: 0,
  };

  const totalWeight = STAGES.reduce((a, s) => a + s.weight, 0);

  function enter(stage) {
    if (stage === state.stage) return false;
    const from = STAGES.findIndex((s) => s.id === state.stage);
    const to = STAGES.findIndex((s) => s.id === stage);
    // The engine re-prints a conditioning timing line after DiT load; never let
    // a stray label move the tracker backwards and freeze the percentage.
    if (to < from) return false;
    if (to > from) {
      for (let i = 0; i <= from; i += 1) state.completed.add(STAGES[i].id);
    }
    state.stage = stage;
    state.steps = { cur: 0, total: 0 };
    return true;
  }

  function percent() {
    let pct = 0;
    for (const s of STAGES) {
      if (state.completed.has(s.id)) pct += s.weight;
      else if (s.id === state.stage) {
        const frac = state.steps.total ? state.steps.cur / state.steps.total : 0;
        pct += s.weight * Math.min(1, Math.max(0, frac));
      }
    }
    if (state.completed.has('mux')) pct = totalWeight;
    return Math.min(99.4, (pct / totalWeight) * 100);
  }

  /**
   * Feed one output line. Returns an array of events for the client.
   */
  function onLine(rawLine) {
    const line = rawLine.replace(/\s+$/, '');
    const events = [];
    if (!line.trim()) return events;

    const progress = line.match(/^DiT (\d+)\/(\d+) ([\d.]+) s$/);
    if (progress) {
      const cur = Number(progress[1]);
      const total = Number(progress[2]);
      if (total > 0) state.steps = { cur, total };
      events.push({ t: 'progress', stage: 'dit', cur, total, sec: Number(progress[3]) });
      events.push({ t: 'pct', value: percent() });
      return events;
    }

    const vae = line.match(/^video VAE (\d+)\/(\d+)/);
    if (vae) {
      state.steps = { cur: Number(vae[1]), total: Number(vae[2]) };
      events.push({ t: 'progress', stage: 'video', cur: state.steps.cur, total: state.steps.total });
      events.push({ t: 'pct', value: percent() });
      return events;
    }

    const load = line.match(/^loading (.+)$/);
    if (load) {
      state.detail = load[1];
      events.push({ t: 'detail', text: `载入 ${load[1]}` });
      return events;
    }

    const flseg = line.match(/^FL2VA (\d+) segments, (\d+) output frames/);
    if (flseg) {
      events.push({ t: 'detail', text: `${flseg[1]} 段 · 共 ${flseg[2]} 帧` });
      return events;
    }

    for (const [re, stage] of STAGE_BY_PREFIX) {
      if (re.test(line)) {
        const changed = enter(stage);
        const done = /^DiT total|^video VAE decode|^VAE and media output|^baked|^Audio VAE decode/.test(line);
        if (done) state.completed.add(stage);
        if (changed) events.push({ t: 'stage', id: stage });
        events.push({ t: 'pct', value: percent() });
        return events;
      }
    }

    if (ERROR_RE.test(line)) {
      state.errors += 1;
      events.push({ t: 'log', line, cls: 'err' });
      return events;
    }

    events.push({ t: 'log', line, cls: '' });
    return events;
  }

  function finish(ok) {
    if (ok) {
      for (const s of STAGES) state.completed.add(s.id);
      state.stage = 'mux';
    }
    return { t: 'pct', value: ok ? 100 : percent() };
  }

  return { onLine, finish, percent, state };
}
