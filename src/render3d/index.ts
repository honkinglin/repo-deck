import { fail, getGpu, onFailure, SAMPLES, type Gpu } from './device';
import { cardMesh, STRIDE } from './mesh';
import { spring, step } from './motion';
import type { Material } from '../themes/types';

/** 画布比卡片大一圈，倾斜和翻面时才不会被裁掉。数值是卡片宽高的比例。 */
export const MARGIN = { x: 0.04, y: 0.06 };
/** 相机距离是卡宽的多少倍（世界单位里卡高为 1）。按宽度算，横版翻面时才不会放大到出画布。 */
const CAMERA = 5.6;
const MAX_TILT = 0.2;

export interface Textures {
  face: HTMLCanvasElement;
  back: HTMLCanvasElement;
  mask: HTMLCanvasElement;
}

export interface Card3D {
  width: number;
  height: number;
  radius: number;
  material: Material;
  /** 只在卡片可见、真正要画时才调用。scale 是纹理相对主题尺寸的倍数。 */
  paint(scale: number): Textures;
}

export interface View {
  /** 卡片内容或主题变了。 */
  update(card: Card3D): void;
  /** 指针在卡片上的位置，0..1；null 表示移开。 */
  pointer(point: { x: number; y: number } | null): void;
  flip(flipped: boolean): void;
  destroy(): void;
}

// 所有卡片共用一个动画循环；没有卡需要画时不申请下一帧。
const queue = new Set<CardView>();
let frame = 0;
let last = 0;

function wake(view: CardView): void {
  queue.add(view);
  frame ||= requestAnimationFrame(tick);
}

function tick(time: number): void {
  const dt = last ? (time - last) / 1000 : 1 / 60;
  for (const view of queue) if (!view.render(dt)) queue.delete(view);
  if (queue.size) {
    last = time;
    frame = requestAnimationFrame(tick);
  } else {
    last = 0;
    frame = 0;
  }
}

const views = new WeakMap<Element, CardView>();
let observer: IntersectionObserver | undefined;

function observe(canvas: Element): void {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) views.get(entry.target)?.setVisible(entry.isIntersecting);
    },
    { rootMargin: '100px' },
  );
  observer.observe(canvas);
}

class CardView implements View {
  #rx = spring();
  #ry = spring();
  #turn = spring();
  #visible = false;
  #stale = true;
  #dead = false;
  #ready = false;
  #context: GPUCanvasContext;
  #uniforms: GPUBuffer;
  #vertices: GPUBuffer | null = null;
  #vertexCount = 0;
  #textures: GPUTexture[] = [];
  #msaa: GPUTexture | null = null;
  #bind: GPUBindGroup | null = null;
  #resize: ResizeObserver;
  #unlisten: () => void;

  constructor(
    private gpu: Gpu,
    private canvas: HTMLCanvasElement,
    context: GPUCanvasContext,
    private card: Card3D,
    private hooks: { ready(): void; lost(): void },
  ) {
    this.#context = context;
    context.configure({ device: gpu.device, format: gpu.format, alphaMode: 'premultiplied' });
    this.#uniforms = gpu.device.createBuffer({ size: 128, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.#resize = new ResizeObserver(() => {
      // 观察开始时也会回调一次，尺寸没变就不用重建。
      if (!this.#stale && canvas.width === Math.round(canvas.clientWidth * (devicePixelRatio || 1))) return;
      this.#stale = true;
      wake(this);
    });
    this.#resize.observe(canvas);
    this.#unlisten = onFailure(() => {
      this.destroy();
      this.hooks.lost();
    });
    views.set(canvas, this);
    observe(canvas);
  }

  update(card: Card3D): void {
    this.card = card;
    this.#stale = true;
    wake(this);
  }

  setVisible(visible: boolean): void {
    if (this.#dead) return;
    this.#visible = visible;
    if (!visible) return this.#sleep();
    // 已经盖住平面版的卡要马上补画，等下一帧会空白一下。
    if (this.#ready && this.#stale) this.render(0);
    wake(this);
  }

  /** 离开屏幕：放掉纹理、网格和画布缓冲，只留翻面和倾斜状态，回来时重建。 */
  #sleep(): void {
    queue.delete(this);
    this.#release();
    this.#stale = true;
    this.canvas.width = 1;
    this.canvas.height = 1;
  }

  pointer(point: { x: number; y: number } | null): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.#rx.target = point ? (point.y - 0.5) * 2 * MAX_TILT : 0;
    this.#ry.target = point ? (point.x - 0.5) * 2 * MAX_TILT : 0;
    wake(this);
  }

  flip(flipped: boolean): void {
    this.#turn.target = flipped ? Math.PI : 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.#turn.value = this.#turn.target;
    wake(this);
  }

  destroy(): void {
    if (this.#dead) return;
    this.#dead = true;
    queue.delete(this);
    observer?.unobserve(this.canvas);
    this.#resize.disconnect();
    this.#unlisten();
    this.#release();
    this.#uniforms.destroy();
    this.#context.unconfigure();
  }

  #release(): void {
    for (const texture of this.#textures) texture.destroy();
    this.#textures = [];
    this.#vertices?.destroy();
    this.#vertices = null;
    this.#msaa?.destroy();
    this.#msaa = null;
    this.#bind = null;
  }

  /** 按当前尺寸重建网格和纹理。布局还没有尺寸时返回 false。 */
  #rebuild(): boolean {
    const { device, pipeline, sampler } = this.gpu;
    const cssWidth = this.canvas.clientWidth / (1 + 2 * MARGIN.x);
    if (!cssWidth) return false;
    const ratio = devicePixelRatio || 1;
    this.#release();
    this.canvas.width = Math.round(this.canvas.clientWidth * ratio);
    this.canvas.height = Math.round(this.canvas.clientHeight * ratio);

    const { width, height, radius } = this.card;
    const mesh = cardMesh(width / height, radius / height, 0.012);
    this.#vertexCount = mesh.length / STRIDE;
    this.#vertices = device.createBuffer({ size: mesh.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.#vertices, 0, mesh);

    const painted = this.card.paint(Math.min((cssWidth * ratio) / width, 3));
    this.#textures = [painted.face, painted.back, painted.mask].map((source) => {
      const size = [source.width, source.height];
      const texture = device.createTexture({
        size,
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      device.queue.copyExternalImageToTexture({ source }, { texture }, size);
      return texture;
    });
    this.#msaa = device.createTexture({
      size: [this.canvas.width, this.canvas.height],
      format: this.gpu.format,
      sampleCount: SAMPLES,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this.#bind = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.#uniforms } },
        { binding: 1, resource: sampler },
        ...this.#textures.map((texture, i) => ({ binding: i + 2, resource: texture.createView() })),
      ],
    });
    return true;
  }

  #writeUniforms(): void {
    const { width, height, radius, material } = this.card;
    const aspect = width / height;
    // 横版翻到一半时边缘离相机近，会超出画布：翻面途中收起上下倾斜，并略微缩小。
    const turn = this.#turn.value;
    const wide = aspect > 1;
    const x = this.#rx.value * (wide ? Math.cos(turn) ** 2 : 1);
    const y = this.#ry.value + turn;
    const s = wide ? 1 - 0.1 * Math.abs(Math.sin(turn)) : 1;
    const [cx, sx, cy, sy] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y)];
    // 先绕 Y 再绕 X，列主序。
    const data = new Float32Array([
      s * cy, s * sx * sy, -s * cx * sy, 0,
      0, s * cx, s * sx, 0,
      s * sy, -s * sx * cy, s * cx * cy, 0,
      0, 0, 0, 1,
      (aspect / 2) * (1 + 2 * MARGIN.x), 0.5 * (1 + 2 * MARGIN.y), CAMERA * aspect,
      Math.min(Math.hypot(x, this.#ry.value) / MAX_TILT, 1),
      material.holo, material.roughness, material.emissive, material.scanline,
      aspect, radius / height,
      material.pixelate ? width / material.pixelate : 0,
      material.pixelate ? height / material.pixelate : 0,
      // 每条约 3 逻辑像素高。
      (height * 150) / 448, material.glitter ?? 0, 0, 0,
    ]);
    this.gpu.device.queue.writeBuffer(this.#uniforms, 0, data);
  }

  /** 返回 true 表示下一帧还要画。 */
  render(dt: number): boolean {
    if (this.#dead || !this.#visible) return false;
    try {
      const moving = [this.#rx, this.#ry, this.#turn].map((s) => step(s, dt)).some(Boolean);
      const { device, pipeline } = this.gpu;
      const first = !this.#ready;
      if (first) device.pushErrorScope('validation');
      if (this.#stale) {
        if (!this.#rebuild()) {
          if (first) void device.popErrorScope();
          return false;
        }
        this.#stale = false;
      }
      this.#writeUniforms();
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: this.#msaa!.createView(),
            resolveTarget: this.#context.getCurrentTexture().createView(),
            clearValue: [0, 0, 0, 0],
            loadOp: 'clear',
            storeOp: 'discard',
          },
        ],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, this.#bind!);
      pass.setVertexBuffer(0, this.#vertices!);
      pass.draw(this.#vertexCount);
      pass.end();
      device.queue.submit([encoder.finish()]);
      if (first) {
        this.#ready = true;
        // 确认第一帧没出错，才让它盖住平面版。
        void device.popErrorScope().then((error) => {
          if (error) fail(error.message);
          else if (!this.#dead) this.hooks.ready();
        });
      }
      return moving;
    } catch (error) {
      fail(error);
      return false;
    }
  }
}

export async function createView(
  canvas: HTMLCanvasElement,
  card: Card3D,
  hooks: { ready(): void; lost(): void },
): Promise<View | null> {
  const gpu = await getGpu();
  if (!gpu) return null;
  const context = canvas.getContext('webgpu');
  if (!context) return null;
  return new CardView(gpu, canvas, context, card, hooks);
}
