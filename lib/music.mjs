import fs from 'node:fs';
import path from 'node:path';

/** ACE-Step 1.5 AIO（ComfyUI 原生节点）配置与工作流。
 *  checkpoint: ComfyUI/models/checkpoints/ace_step_1.5_turbo_aio.safetensors
 *  nodes: CheckpointLoaderSimple → ModelSamplingAuraFlow → TextEncodeAceStepAudio1.5 / EmptyAceStep1.5LatentAudio
 *         → KSampler(euler/simple, 8步) → VAEDecodeAudio → SaveAudioAdvanced(flac)
 * 仅在成片阶段整集生成一条连续配乐；生成镜头时不写 non_diegetic_music（N/A），避免每段各自生成配乐不连贯。
 */
export const ACE_AIO_NAME = 'ace_step_1.5_turbo_aio.safetensors';

export function buildAce15Payload({
  tags,
  lyrics = '',
  durationSec = 30,
  seed = 42,
  bpm = 90,
  keyscale = 'D minor',
  steps = 8,
  cfg = 1.0,
  generateAudioCodes = true,
  filenamePrefix = 'audio/drama-bgm',
}) {
  const seconds = Math.max(3, Math.min(600, Number(durationSec) || 30));
  return {
    1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: ACE_AIO_NAME } },
    2: { class_type: 'ModelSamplingAuraFlow', inputs: { shift: 3, model: ['1', 0] } },
    3: {
      class_type: 'TextEncodeAceStepAudio1.5',
      inputs: {
        clip: ['1', 1], tags: String(tags || ''), lyrics: String(lyrics || ''),
        seed, bpm: Number(bpm) || 90, duration: seconds, timesignature: '4', language: 'en',
        keyscale: String(keyscale || 'D minor'), generate_audio_codes: !!generateAudioCodes,
        cfg_scale: 2.0, temperature: 0.85, top_p: 0.9, top_k: 0, min_p: 0,
      },
    },
    4: { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['3', 0] } },
    5: { class_type: 'EmptyAceStep1.5LatentAudio', inputs: { seconds, batch_size: 1 } },
    6: {
      class_type: 'KSampler',
      inputs: {
        model: ['2', 0], positive: ['3', 0], negative: ['4', 0], latent_image: ['5', 0],
        seed, steps: Number(steps) || 8, cfg: Number(cfg) || 1.0, sampler_name: 'euler', scheduler: 'simple', denoise: 1.0,
      },
    },
    7: { class_type: 'VAEDecodeAudio', inputs: { samples: ['6', 0], vae: ['1', 2] } },
    8: { class_type: 'SaveAudioAdvanced', inputs: { audio: ['7', 0], filename_prefix: filenamePrefix, format: 'flac' } },
  };
}

export class AceMusic {
  constructor({ comfy, comfyDir = '' }) {
    this.comfy = comfy;
    this.comfyDir = comfyDir;
    this.busy = false;
    this.lastError = '';
  }

  checkpointPath() {
    return path.join(this.comfyDir, 'ComfyUI', 'models', 'checkpoints', ACE_AIO_NAME);
  }

  statusSync() {
    const file = this.checkpointPath();
    let mb = 0;
    try { mb = Math.round(fs.statSync(file).size / 1048576); } catch {}
    return { available: mb > 0, model: ACE_AIO_NAME, checkpoint: file, modelMB: mb, busy: this.busy, lastError: this.lastError };
  }

  /** 从 ComfyUI 的 history 里取 SaveAudioAdvanced 的音频文件条目。 */
  collectAudioFiles(entry) {
    const files = [];
    for (const out of Object.values(entry?.outputs || {})) {
      for (const val of Object.values(out || {})) {
        if (!Array.isArray(val)) continue;
        for (const item of val) if (item && typeof item === 'object' && item.filename) files.push(item);
      }
    }
    return files;
  }

  async waitAudio(promptId, timeoutMs = 1500000, shouldStop = null) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2500));
      if (shouldStop && shouldStop()) throw new Error('已停止');
      let hist;
      try { hist = await this.comfy.api('/history/' + encodeURIComponent(promptId), { timeoutMs: 8000 }); } catch { continue; }
      const entry = hist?.[promptId];
      if (!entry) continue;
      if (entry.status?.status_str === 'error') throw new Error('ComfyUI 配乐出错: ' + JSON.stringify(entry.status).slice(0, 500));
      const files = this.collectAudioFiles(entry);
      if (files.length) return files[0];
    }
    throw new Error('ACE-Step 配乐超时（ComfyUI 未返回音频）');
  }

  async generate({ prompt, durationSec = 30, seed = 42, bpm = 90, keyscale = 'D minor', steps = 8, lyrics = '', filenamePrefix = 'audio/drama-bgm', timeoutMs = 1500000, shouldStop = null, onPromptId = null }) {
    const st = this.statusSync();
    if (!st.available) throw new Error(`ACE-Step 1.5 模型未安装：缺 ${st.checkpoint}（约 9.34GB）。放到 ComfyUI/models/checkpoints/ 后重试`);
    const up = await this.comfy.ensure();
    if (!up.ok) throw new Error(up.error || 'ComfyUI 不可用');
    if (await this.comfy.queueBusy()) throw new Error('ComfyUI 队列里已有任务，稍后再试配乐');
    this.busy = true;
    this.lastError = '';
    try {
      const wf = buildAce15Payload({ tags: prompt, durationSec, seed, bpm, keyscale, steps, lyrics, filenamePrefix });
      const promptId = await this.comfy.submit(wf);
      try { if (onPromptId) onPromptId(promptId); } catch {}
      const file = await this.waitAudio(promptId, timeoutMs, shouldStop);
      const res = await fetch(this.comfy.base + '/view?' + new URLSearchParams({ filename: file.filename, subfolder: file.subfolder || '', type: file.type || 'output' }), { signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(`下载配乐失败: HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      return { buf, filename: file.filename, promptId };
    } catch (err) {
      this.lastError = String(err.message || err);
      throw err;
    } finally {
      this.busy = false;
      try { await this.comfy.free(); } catch {}
    }
  }
}
