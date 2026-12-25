import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

const MAIN_REPO = 'nihui-szyl/h3-ncnn';
const MS_BASE = 'https://modelscope.cn/api/v1/models/nihuisyzl/h3-ncnn/repo';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function hfUrl(repo, p) {
  const r = repo || MAIN_REPO;
  return `https://huggingface.co/${r}/resolve/main/${p.split('/').map(encodeURIComponent).join('/')}?download=true`;
}
const MS_REPO_ALIAS = { 'nihui-szyl/h3-ncnn': 'nihuisyzl/h3-ncnn' };

function msUrl(repo, p) {
  const r = MS_REPO_ALIAS[repo || ''] || repo || 'nihuisyzl/h3-ncnn';
  return `https://modelscope.cn/api/v1/models/${r}/repo?Revision=master&FilePath=${encodeURIComponent(p)}`;
}

function fileRel(item) {
  if (item.rel) return item.rel;
  return String(item.path).replace(/^h3\//, '');
}

/**
 * Sequential-ish (2 parallel) model downloader with resume, pause and cancel.
 * Files are ordered small → large so the model directory becomes useful early.
 */
export class ModelDownloader {
  constructor({ manifest, onEvent, persist, statfs = fsp.statfs }) {
    this.manifest = manifest;
    this.onEvent = onEvent || (() => {});
    this.persist = persist || (() => {});
    this.statfs = statfs;
    this.state = null;
    this.controller = null;
    this.token = 0;
    this.lastEmit = 0;
    this.emitTimer = null;
    this.samples = [];
  }

  snapshot() {
    if (!this.state) return { status: 'idle', files: [] };
    const s = this.state;
    const speed = this.speed();
    const remain = Math.max(0, s.totalBytes - s.doneBytes);
    return {
      status: s.status,
      targetDir: s.targetDir,
      set: s.set,
      source: s.source,
      startedAt: s.startedAt,
      finishedAt: s.finishedAt,
      totalBytes: s.totalBytes,
      doneBytes: s.doneBytes,
      filesTotal: s.files.length,
      filesDone: s.files.filter((f) => f.status === 'done').length,
      speed,
      eta: speed > 0 ? remain / speed : 0,
      current: s.current,
      error: s.error || '',
      files: s.files.map((f) => ({
        path: f.path,
        size: f.size,
        got: f.got,
        status: f.status,
        error: f.error || '',
        repo: f.repo || '',
        rel: f.rel || '',
      })),
    };
  }

  speed() {
    const now = Date.now();
    this.samples = this.samples.filter((s) => now - s.t < 6000);
    if (this.samples.length < 2) return 0;
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    const dt = (last.t - first.t) / 1000;
    if (dt <= 0) return 0;
    return Math.max(0, (last.b - first.b) / dt);
  }

  emit(force = false) {
    const now = Date.now();
    if (!force && now - this.lastEmit < 260) {
      if (!this.emitTimer) {
        this.emitTimer = setTimeout(() => {
          this.emitTimer = null;
          this.emit(true);
        }, 260 - (now - this.lastEmit));
      }
      return;
    }
    this.lastEmit = now;
    this.samples.push({ t: now, b: this.state?.doneBytes || 0 });
    const snap = this.snapshot();
    this.onEvent(snap);
    this.persist(snap);
  }

  filesFor(set) {
    const groups = this.manifest.sets[set] || [];
    return this.manifest.files.filter((f) => groups.includes(f.group));
  }

  async freeSpace(dir) {
    try {
      const st = await this.statfs(dir);
      return { free: st.bavail * st.bsize, total: st.blocks * st.bsize };
    } catch {
      return null;
    }
  }

  async start({ targetDir, set, source = 'auto' }) {
    if (this.state && ['running', 'paused', 'preparing'].includes(this.state.status)) {
      throw new Error('已有下载任务在运行');
    }
    if (!this.manifest.sets[set]) throw new Error('未知的下载内容');
    if (!targetDir) throw new Error('请选择安装目录');

    const files = this.filesFor(set).map((f) => ({
      path: f.path,
      size: Number(f.size) || 0,
      got: 0,
      status: 'wait',
      error: '',
      repo: f.repo || '',
      rel: f.rel || '',
    }));
    const totalBytes = files.reduce((a, f) => a + f.size, 0);

    await fsp.mkdir(targetDir, { recursive: true });
    const space = await this.freeSpace(targetDir);
    if (space && space.free < totalBytes * 1.02) {
      throw new Error(
        `磁盘空间不足：需要约 ${(totalBytes / 1024 ** 3).toFixed(0)} GB，可用 ${(space.free / 1024 ** 3).toFixed(0)} GB`,
      );
    }

    this.state = {
      status: 'running',
      targetDir,
      set,
      source,
      startedAt: Date.now(),
      finishedAt: 0,
      totalBytes,
      doneBytes: 0,
      current: '',
      error: '',
      files,
    };
    this.samples = [];
    this.controller = new AbortController();
    this.token += 1;
    this.emit(true);
    this.runPool(this.token);
    return this.snapshot();
  }

  async resume() {
    const s = this.state;
    if (!s || !['paused', 'error', 'cancelled'].includes(s.status)) return this.snapshot();
    s.status = 'running';
    s.error = '';
    for (const f of s.files) {
      if (f.status === 'paused' || f.status === 'retry' || f.status === 'error') f.status = 'wait';
    }
    this.controller = new AbortController();
    this.token += 1;
    this.emit(true);
    this.runPool(this.token);
    return this.snapshot();
  }

  pause() {
    const s = this.state;
    if (!s || s.status !== 'running') return this.snapshot();
    s.status = 'paused';
    this.controller?.abort();
    for (const f of s.files) if (f.status === 'run') f.status = 'paused';
    this.emit(true);
    return this.snapshot();
  }

  stop() {
    const s = this.state;
    if (!s) return this.snapshot();
    this.token += 1;
    this.controller?.abort();
    s.status = 'cancelled';
    for (const f of s.files) if (f.status === 'run') f.status = 'wait';
    this.emit(true);
    return this.snapshot();
  }

  fail(message) {
    const s = this.state;
    if (!s) return;
    s.status = 'error';
    s.error = message;
    this.controller?.abort();
    this.finishedAt = Date.now();
    s.finishedAt = Date.now();
    this.emit(true);
  }

  finish() {
    const s = this.state;
    if (!s || s.status !== 'running') return;
    if (s.files.some((f) => f.status !== 'done')) return;
    s.status = 'done';
    s.finishedAt = Date.now();
    s.current = '';
    s.doneBytes = s.totalBytes;
    this.emit(true);
  }

  runPool(token) {
    const s = this.state;
    if (!s) return;
    const queue = s.files.filter((f) => f.status !== 'done');
    let active = 0;

    const pump = () => {
      if (!this.state || this.state !== s || this.token !== token) return;
      if (s.status !== 'running') return;
      while (active < 2 && queue.length) {
        const item = queue.shift();
        active += 1;
        this.downloadFile(item, token)
          .catch((err) => {
            if (s.status === 'running') this.fail(err.message || String(err));
          })
          .finally(() => {
            active -= 1;
            pump();
          });
      }
      if (!queue.length && active === 0 && s.status === 'running') this.finish();
    };
    pump();
  }

  urlFor(item, attempt) {
    const source = this.state.source;
    const repo = item.repo || MAIN_REPO;
    // 两条仓库在 ModelScope 都有镜像（主仓库 nihuisyzl/h3-ncnn、tela 用的 Comfy-Org/MiniMax-H3、
    // pi-H3 的 Lakonik/pi-H3），所以 repo 原样带过去。
    if (source === 'modelscope') return msUrl(repo, item.path);
    if (source === 'hf') return hfUrl(repo, item.path);
    return attempt % 2 === 0 ? hfUrl(repo, item.path) : msUrl(repo, item.path);
  }

  async downloadFile(item, token) {
    const s = this.state;
    const dest = path.join(s.targetDir, fileRel(item));
    const part = `${dest}.part`;
    await fsp.mkdir(path.dirname(dest), { recursive: true });

    if (item.size > 0 && fs.existsSync(dest) && fs.statSync(dest).size === item.size) {
      item.got = item.size;
      item.status = 'done';
      s.doneBytes += item.size;
      s.current = item.path;
      this.emit(true);
      return;
    }

    let lastError = '';
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (!this.state || this.state !== s || this.token !== token || s.status !== 'running') {
        item.status = 'paused';
        return;
      }
      try {
        item.status = 'run';
        item.error = '';
        s.current = item.path;
        await this.fetchOnce(item, dest, part, attempt, token);
        item.status = 'done';
        this.emit(true);
        return;
      } catch (err) {
        lastError = err?.message || String(err);
        if (this.token !== token || s.status !== 'running') {
          item.status = 'paused';
          return;
        }
        item.error = lastError;
        item.status = 'retry';
        this.emit(true);
        await sleep(1200 * (attempt + 1));
      }
    }
    item.status = 'error';
    item.error = lastError;
    throw new Error(`下载失败：${fileRel(item)}（${lastError}）`);
  }

  async fetchOnce(item, dest, part, attempt, token) {
    const s = this.state;
    let got = 0;
    try {
      got = (await fsp.stat(part)).size;
    } catch {}
    if (item.size > 0 && got > item.size) {
      await fsp.rm(part, { force: true });
      got = 0;
    }
    item.got = got;
    s.doneBytes = s.doneBytes - (item._counted || 0) + got;
    item._counted = got;

    const headers = {};
    if (got > 0) headers.Range = `bytes=${got}-`;
    const url = this.urlFor(item, attempt);
    const res = await fetch(url, { headers, signal: this.controller.signal, redirect: 'follow' });
    if (res.status === 416) {
      await fsp.rename(part, dest).catch(() => {});
      item.got = item.size;
      return;
    }
    if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);

    const contentRange = res.headers.get('content-range');
    const append = got > 0 && (res.status === 206 || !!contentRange);
    if (got > 0 && !append) {
      await fsp.rm(part, { force: true });
      s.doneBytes -= got;
      got = 0;
      item.got = 0;
      item._counted = 0;
    }
    const expected = Number(res.headers.get('content-length')) || 0;

    const ws = fs.createWriteStream(part, { flags: append ? 'a' : 'w' });
    const reader = res.body.getReader();
    try {
      for (;;) {
        if (this.token !== token || s.status !== 'running') {
          await reader.cancel().catch(() => {});
          break;
        }
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        if (!ws.write(buf)) await new Promise((r) => ws.once('drain', r));
        got += buf.length;
        item.got = got;
        s.doneBytes += buf.length;
        item._counted = got;
        this.emit(false);
      }
    } finally {
      await new Promise((r) => ws.end(r));
    }

    const finalSize = (await fsp.stat(part)).size;
    if (item.size > 0 && finalSize !== item.size) {
      throw new Error(`大小不符 ${finalSize}/${item.size}${expected ? '' : ''}`);
    }
    await fsp.rename(part, dest);
    item.got = item.size || finalSize;
  }

  restore(saved) {
    if (!saved || !Array.isArray(saved.files) || !saved.files.length) return;
    if (this.state) return;
    if (!saved.targetDir || !fs.existsSync(saved.targetDir)) return;
    const files = saved.files.map((f) => ({
      path: f.path,
      size: Number(f.size) || 0,
      got: 0,
      status: 'wait',
      error: '',
      repo: f.repo || '',
      rel: f.rel || '',
    }));
    let doneBytes = 0;
    for (const f of files) {
      const dest = path.join(saved.targetDir, fileRel(f));
      const part = `${dest}.part`;
      let got = 0;
      try {
        if (fs.existsSync(dest) && fs.statSync(dest).size === f.size) got = f.size;
        else if (fs.existsSync(part)) got = fs.statSync(part).size;
      } catch {}
      f.got = Math.min(got, f.size || got);
      f.status = f.size && f.got >= f.size ? 'done' : 'wait';
      doneBytes += f.got;
    }
    const totalBytes = files.reduce((a, f) => a + f.size, 0);
    // 已经全部下完的旧任务不该显示成"已暂停 94%"。
    const allDone = totalBytes > 0 && files.every((f) => f.status === 'done');
    this.state = {
      status: allDone ? 'done' : saved.status === 'running' ? 'paused' : saved.status || 'paused',
      targetDir: saved.targetDir,
      set: saved.set,
      source: saved.source || 'auto',
      startedAt: saved.startedAt || Date.now(),
      finishedAt: saved.finishedAt || 0,
      totalBytes,
      doneBytes,
      current: '',
      error: saved.error || '',
      files,
    };
    if (this.state.status === 'paused' && doneBytes > 0) this.state.error = '';
  }
}
