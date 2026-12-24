export const SHADER = /* wgsl */ `
struct Uniforms {
  model: mat4x4f,
  view: vec4f,      // 画布半宽、半高（世界单位），相机距离，当前倾斜量 0..1
  material: vec4f,  // holo, roughness, emissive, scanline
  card: vec4f,      // 宽高比，圆角（以高为 1），像素化块数（横、纵，0 表示关闭）
  extra: vec4f,     // 扫描线条数，碎金强度，其余未用
}

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var face: texture_2d<f32>;
@group(0) @binding(3) var back: texture_2d<f32>;
@group(0) @binding(4) var mask: texture_2d<f32>;

struct V {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) @interpolate(flat) side: f32,
}

@vertex
fn vs(@location(0) pos: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) side: f32) -> V {
  let world = (u.model * vec4f(pos, 1.0)).xyz;
  let w = 1.0 - world.z / u.view.z;
  var out: V;
  out.clip = vec4f(world.x / u.view.x, world.y / u.view.y, 0.5 * w, w);
  out.world = world;
  out.normal = (u.model * vec4f(normal, 0.0)).xyz;
  out.uv = uv;
  out.side = side;
  return out;
}

@fragment
fn fs(in: V) -> @location(0) vec4f {
  let uv = in.uv;
  // 像素化只作用于高光和镭射，卡面本身保持清晰。
  var lit = in.uv;
  if (u.card.z > 0.0) { lit = (floor(in.uv * u.card.zw) + 0.5) / u.card.zw; }

  // 采样要在统一控制流里做，先全部取出来。
  let frontTexel = textureSample(face, samp, uv);
  let rearTexel = textureSample(back, samp, uv);
  let m = textureSample(mask, samp, uv).rgb;
  // 侧边取卡面边框的颜色：从边缘垂直往里挪一点，圆角处也一样。最细的边框约 4 像素，不能挪过头。
  let size = vec2f(u.card.x, 1.0);
  let q = (in.uv - 0.5) * size;
  let corner = max(abs(q) - (size * 0.5 - u.card.y), vec2f(0.0));
  let inward = sign(q) * corner / max(length(corner), 0.0001);
  let rim = textureSample(face, samp, in.uv - inward * 0.007 / size);

  let n = normalize(in.normal);
  let v = normalize(vec3f(0.0, 0.0, u.view.z) - in.world);
  let l = normalize(vec3f(-0.35, 0.45, 0.82));
  let tilt = u.view.w;

  let edge = 0.06 + 0.12 * tilt;

  if (in.side > 1.5) {
    // 倾斜时侧边只露出不到一个像素，明暗和边框不同就会显成一条虚线，所以跟着边框一起受光；
    // 翻面时侧边变宽，再过渡到自己的明暗。
    let shaded = rim.rgb * (0.55 + 0.45 * max(dot(n, l), 0.0));
    let glow = min(rim.rgb + edge, vec3f(1.0));
    return vec4f(mix(glow, shaded, smoothstep(0.3, 0.8, dot(n, v))) * rim.a, rim.a);
  }

  let isBack = in.side > 0.5;
  let texel = select(frontTexel, rearTexel, isBack);
  var color = texel.rgb;
  let props = select(m, vec3f(0.45, 0.0, 0.5), isBack);

  // 彩虹镭射：相位随视角变化。静止时很淡。
  let phase = dot(lit, vec2f(1.3, 0.8)) * 1.8 + (n.x * 1.9 + n.y * 1.4);
  let rainbow = 0.5 + 0.5 * cos(6.28318 * (phase + vec3f(0.0, 0.33, 0.67)));
  let strength = u.material.x * props.r * (0.12 + 0.5 * tilt);
  color = 1.0 - (1.0 - color) * (1.0 - rainbow * strength);

  // 高光：粗糙的地方弱而散。
  let rough = clamp(u.material.y * props.b * 1.4, 0.0, 1.0);
  let half = normalize(l + v);
  let gloss = pow(max(dot(n, half), 0.0), mix(90.0, 14.0, rough)) * (1.0 - rough) * 0.55;

  // 到圆角矩形边缘的距离，正值在卡内。
  let p = abs((lit - 0.5) * size) - (size * 0.5 - u.card.y);
  let inside = -(length(max(p, vec2f(0.0))) + min(max(p.x, p.y), 0.0) - u.card.y);
  // 边框的反光带着自己的颜色，像金属；用白光会把区分稀有度的边框冲白。
  let border = 1.0 - smoothstep(0.018, 0.03, inside);
  color += mix(vec3f(1.0), color * 0.4, border) * gloss * (0.25 + 0.75 * tilt);
  // 边缘再亮一道。
  color += vec3f(1.0 - smoothstep(0.0, 0.018, inside)) * edge;

  // 碎金：每个小格当成朝向不同的金箔，转动时轮流闪。只在正面。
  let cell = floor(in.uv * size * 70.0);
  let jitter = fract(sin(vec2f(dot(cell, vec2f(127.1, 311.7)), dot(cell, vec2f(269.5, 183.3)))) * 43758.5453) - 0.5;
  let glint = pow(max(dot(normalize(n + vec3f(jitter, 0.0)), half), 0.0), 60.0);
  color = mix(color, vec3f(1.0, 0.83, 0.32), glint * u.extra.y * select(m.r, 0.0, isBack));

  color += color * props.g * u.material.z;
  color *= 1.0 - u.material.w * step(0.5, fract(in.uv.y * u.extra.x));

  // 卡面透明的地方保持透明（例如像素主题的缺角）。画布用预乘 alpha。
  return vec4f(clamp(color, vec3f(0.0), vec3f(1.0)) * texel.a, texel.a);
}
`;
