import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ffprobeDuration } from './media.mjs';

/**
 * Breeze-TTS-2.cpp 一次性 CLI 桥接。
 * - device=cpu：纯 CPU（--cpu），不占显存，可与 H3 渲染并行；
 * - device=vulkan：快一个数量级，但占 ~4GB 显存，必须与 H3 串行。
 * 克隆需要参考音频的逐字字稿（--ref-text）；缺字稿时回退到 instruction 声音设计。
 */
export class BreezeTts {
  constructor({ breezeDir, ttsDevice = 'cpu' }) {
    this.dir = breezeDir;
    this.defaultDevice = ttsDevice === 'vulkan' ? 'vulkan' : 'cpu';
    this.exe = path.join(breezeDir, 'app', 'breeze-cli.exe');
    this.model = path.join(breezeDir, 'models', 'breeze-tts-2-q8_0.gguf');
  }

  ready() {
    return fs.existsSync(this.exe) && fs.existsSync(this.model);
  }

  /** 当前占用显存的进程名（nvidia-smi），用于串行守卫。 */
  async gpuHolders() {
    return new Promise((resolve) => {
      let out = '';
      let child;
      try {
        child = spawn('nvidia-smi', ['--query-compute-apps=process_name', '--format=csv,noheader'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      } catch {
        resolve([]);
        return;
      }
      const timer = setTimeout(() => { try { child.kill(); } catch {} resolve([]); }, 8000);
      child.stdout.on('data', (d) => { out += d.toString(); });
      child.on('error', () => { clearTimeout(timer); resolve([]); });
      child.on('close', () => {
        clearTimeout(timer);
        resolve(out.split('\n').map((s) => s.trim()).filter(Boolean));
      });
    });
  }

  async holdsGpu() {
    const holders = await this.gpuHolders();
    return holders.some((n) => /breeze/i.test(n));
  }

  /**
   * 合成一句台词。返回 { output, durationSec, device, cloned, warnings }。
   */
  async generate({ text, instruction, refAudio, refText, cfg = 1, seed = 42, device, output }) {
    if (!this.ready()) throw new Error(`Breeze TTS 不可用：${this.dir}（配置 breezeDir 可改）`);
    const dev = device === 'vulkan' ? 'vulkan' : device === 'cpu' ? 'cpu' : this.defaultDevice;
    const warnings = [];
    const args = [this.model, '--text', String(text), '--output', output, '--seed', String(seed), '--cfg-scale', String(cfg)];
    if (instruction) args.push('--instruction', String(instruction));
    let cloned = false;
    if (refAudio && fs.existsSync(refAudio)) {
      if (refText && String(refText).trim()) {
        args.push('--ref-audio', refAudio, '--ref-text', String(refText));
        cloned = true;
      } else {
        warnings.push('音色参考缺少逐字字稿（transcript），已回退为 instruction 声音设计；补字稿后可真克隆');
      }
    }
    if (dev === 'cpu') args.push('--cpu');
    fs.mkdirSync(path.dirname(output), { recursive: true });
    await new Promise((resolve, reject) => {
      let stderr = '';
      const child = spawn(this.exe, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      const timer = setTimeout(() => { try { child.kill(); } catch {} reject(new Error('Breeze TTS 超时（300s）')); }, 300000);
      child.stderr.on('data', (d) => { stderr += d.toString(); if (stderr.length > 100000) stderr = stderr.slice(-50000); });
      child.on('error', (err) => { clearTimeout(timer); reject(new Error(`Breeze TTS 启动失败: ${err.message}`)); });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0 || !fs.existsSync(output)) reject(new Error(`Breeze TTS 失败(code ${code}): ${stderr.slice(-400)}`));
        else resolve();
      });
    });
    const durationSec = await ffprobeDuration(output);
    return { output, durationSec: Math.round(durationSec * 100) / 100, device: dev, cloned, warnings };
  }
}
