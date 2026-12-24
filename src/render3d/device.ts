import { SHADER } from './shader';
import { STRIDE } from './mesh';

export const SAMPLES = 4;

export interface Gpu {
  device: GPUDevice;
  format: GPUTextureFormat;
  pipeline: GPURenderPipeline;
  sampler: GPUSampler;
}

let shared: Promise<Gpu | null> | null = null;
let broken = false;
const listeners = new Set<() => void>();

/** 设备丢失或出错后，整页退回平面版，本次访问不再重试。 */
export function fail(reason: unknown): void {
  if (broken) return;
  broken = true;
  console.warn('[repo-deck] WebGPU 不可用，改用平面版', reason);
  for (const listener of [...listeners]) listener();
}

export function onFailure(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function init(): Promise<Gpu | null> {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  void device.lost.then((info) => fail(info.message || info.reason));
  device.addEventListener('uncapturederror', (event) => fail((event as GPUUncapturedErrorEvent).error.message));

  const format = navigator.gpu.getPreferredCanvasFormat();
  const module = device.createShaderModule({ code: SHADER });
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: {
      module,
      entryPoint: 'vs',
      buffers: [
        {
          arrayStride: STRIDE * 4,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 12, format: 'float32x3' },
            { shaderLocation: 2, offset: 24, format: 'float32x2' },
            { shaderLocation: 3, offset: 32, format: 'float32' },
          ],
        },
      ],
    },
    fragment: { module, entryPoint: 'fs', targets: [{ format }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    multisample: { count: SAMPLES },
  });
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  return { device, format, pipeline, sampler };
}

/** 整页共用一个 GPUDevice。拿不到时返回 null。 */
export async function getGpu(): Promise<Gpu | null> {
  shared ??= init().catch((error) => {
    fail(error);
    return null;
  });
  const gpu = await shared;
  return broken ? null : gpu;
}
