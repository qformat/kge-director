import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

/**
 * ComfyUI HTTP API 客户端（/prompt /history /view /queue /system_stats）。
 * 工作流模板为 API 格式 JSON，占位符 __PROMPT__ / __SEED__ / __WIDTH__ / __HEIGHT__ / __MODEL__
 * 在提交前递归替换。生图占显存，与 H3 / Vulkan TTS 串行（调用方守卫）。
 */
export class ComfyClient {
  constructor({ comfyUrl = 'http://127.0.0.1:8188', comfyDir = '', comfyLaunch = [] } = {}) {
    this.base = comfyUrl.replace(/\/$/, '');
    this.dir = comfyDir;
    this.launch = Array.isArray(comfyLaunch) ? comfyLaunch : [];
    this.clientId = 'drama-director-' + Math.random().toString(36).slice(2, 10);
  }

  async api(pathname, { method = 'GET', body, timeoutMs = 15000 } = {}) {
    const res = await fetch(this.base + pathname, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`ComfyUI ${pathname} → ${res.status}`);
    return res.json();
  }

  async alive() {
    try {
      await this.api('/system_stats', { timeoutMs: 2500 });
      return true;
    } catch {
      return false;
    }
  }

  async queueBusy() {
    try {
      const q = await this.api('/queue', { timeoutMs: 4000 });
      return (q.queue_running?.length || 0) + (q.queue_pending?.length || 0) > 0;
    } catch {
      return false;
    }
  }

  /** 未运行时按配置拉起（python main.py …），等待就绪最多 90s。 */
  async ensure() {
    if (await this.alive()) return { ok: true };
    if (!this.dir || !this.launch.length) return { ok: false, error: `ComfyUI 未运行（${this.base}），且未配置 comfyDir/comfyLaunch 自动拉起` };
    const [exe, ...args] = this.launch;
    try {
      const child = spawn(exe, args, {
        cwd: this.dir, detached: true, stdio: 'ignore', windowsHide: true,
        // ComfyUI 自定义节点日志含 emoji：不设 UTF-8 输出会在 GBK 控制台抛 UnicodeEncodeError 直接崩
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
      });
      child.unref();
    } catch (err) {
      return { ok: false, error: `ComfyUI 启动失败: ${err.message}` };
    }
    for (let i = 0; i < 120; i += 1) {
      await new Promise((r) => setTimeout(r, 2000));
      if (await this.alive()) return { ok: true, started: true };
    }
    return { ok: false, error: 'ComfyUI 启动超时（240s）' };
  }

  /** 卸载模型 + 释放显存（ComfyUI 标准 /free 接口），生图完成后调用，避免挡 H3。 */
  async free() {
    try {
      await this.api('/free', { method: 'POST', body: { unload_models: true, free_memory: true }, timeoutMs: 15000 });
      return true;
    } catch {
      return false;
    }
  }

  fillTemplate(template, vars) {
    const walk = (v) => {
      if (typeof v === 'string') {
        let s = v;
        for (const [k, val] of Object.entries(vars)) s = s.split('__' + k + '__').join(String(val));
        return s;
      }
      if (Array.isArray(v)) return v.map(walk);
      if (v && typeof v === 'object') {
        const out = {};
        for (const [k, val] of Object.entries(v)) out[k] = walk(val);
        return out;
      }
      return v;
    };
    return walk(template);
  }

  async submit(workflow) {
    const r = await this.api('/prompt', { method: 'POST', body: { prompt: workflow, client_id: this.clientId }, timeoutMs: 30000 });
    if (!r.prompt_id) throw new Error('ComfyUI 提交失败: ' + JSON.stringify(r).slice(0, 300));
    return r.prompt_id;
  }

  async waitImages(promptId, timeoutMs = 300000, shouldStop = null) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 3000));
      if (shouldStop && shouldStop()) throw new Error('已停止');
      let hist;
      try { hist = await this.api('/history/' + encodeURIComponent(promptId), { timeoutMs: 8000 }); } catch { continue; }
      const entry = hist?.[promptId];
      if (!entry) continue;
      if (entry.status?.status_str === 'error') throw new Error('ComfyUI 执行出错: ' + JSON.stringify(entry.status).slice(0, 400));
      const images = [];
      for (const out of Object.values(entry.outputs || {})) {
        for (const im of out.images || []) images.push(im);
      }
      if (images.length) return images;
    }
    throw new Error('ComfyUI 出图超时');
  }

  async saveImage(info, dst) {
    const q = new URLSearchParams({ filename: info.filename, subfolder: info.subfolder || '', type: info.type || 'output' });
    const res = await fetch(this.base + '/view?' + q.toString(), { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`ComfyUI 取图失败 → ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, buf);
    return dst;
  }
}

/** 角色资产卡规格：胸口以上、正脸、闭嘴、表情平静、单人、干净背景。 */
export function assetCardPrompt(appearance, extra = '', style = '') {
  const realistic = !style || /photoreal|live-action/i.test(style);
  return [
    (style ? style + '. ' : '') + 'Character reference sheet, single person, chest-up portrait, facing camera directly, mouth closed, calm neutral expression, plain soft gray studio background, even soft lighting' + (realistic ? ', photorealistic' : '') + ', sharp focus on face.',
    appearance || '',
    extra || '',
    'No text, no watermark, no subtitles, no other people.',
  ].filter(Boolean).join(' ');
}

/** 场景 / 道具 / 服装 概念图提示词（按资产类型） */
export function assetPrompt(kind, description, style = '', extra = '') {
  const stylePart = style ? style + '. ' : '';
  let base;
  if (kind === 'scene') base = 'Scene concept art, wide establishing shot, cinematic composition, no people, no text, no watermark.';
  else if (kind === 'costume') base = 'Costume design reference sheet, full outfit displayed on a plain mannequin, plain soft gray studio background, no face visible, no text, no watermark.';
  else base = 'Object reference photo, one isolated object on a plain soft gray studio background, front view, soft studio lighting, no people, no text, no watermark.';
  return [stylePart + base, description || '', extra || ''].filter(Boolean).join(' ');
}

/**
 * Krea-2 Turbo 文生图 API 工作流（与旧导演台 workflow_api.build_krea2_payload 一致：
 * UNETLoader + CLIPLoader(krea2) + VAELoader(qwen_image_vae) + CLIPTextEncode + KSampler euler/simple cfg=1）。
 * 4 步蒸馏 LoRA 存在时插入 LoraLoaderModelOnly。
 */
export function buildKrea2Payload({
  prompt,
  width = 768,
  height = 1024,
  steps = 4,
  cfg = 1.0,
  seed = 42,
  outputPrefix = 'drama-ref/char',
  unetName = 'krea2_turbo_int8_convrot.safetensors',
  clipName = 'qwen3vl_4b_fp8_scaled.safetensors',
  vaeName = 'qwen_image_vae.safetensors',
  loraName = '',
  loraStrength = 1.0,
}) {
  const nodes = {
    1: { class_type: 'UNETLoader', inputs: { unet_name: unetName, weight_dtype: 'default' } },
    2: { class_type: 'CLIPLoader', inputs: { clip_name: clipName, type: 'krea2', device: 'default' } },
    3: { class_type: 'VAELoader', inputs: { vae_name: vaeName } },
    4: { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: prompt } },
    5: { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['4', 0] } },
    6: { class_type: 'EmptyLatentImage', inputs: { width, height, batch_size: 1 } },
    7: { class_type: 'KSampler', inputs: {
      model: ['1', 0], positive: ['4', 0], negative: ['5', 0], latent_image: ['6', 0],
      seed, steps, cfg, sampler_name: 'euler', scheduler: 'simple', denoise: 1.0,
    } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['7', 0], vae: ['3', 0] } },
    9: { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: outputPrefix } },
  };
  if (loraName) {
    nodes['1a'] = { class_type: 'LoraLoaderModelOnly', inputs: { model: ['1', 0], lora_name: loraName, strength_model: loraStrength } };
    nodes[7].inputs.model = ['1a', 0];
  }
  return nodes;
}
