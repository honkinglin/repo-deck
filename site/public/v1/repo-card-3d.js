function e(e,t,n,r=8){let i=e/2,a=.5,o=n/2,s=[];[[i-t,a-t],[t-i,a-t],[t-i,t-a],[i-t,t-a]].forEach(([e,n],i)=>{for(let a=0;a<=r;a++){let o=(i+a/r)*(Math.PI/2);s.push([e+Math.cos(o)*t,n+Math.sin(o)*t,Math.cos(o),Math.sin(o)])}});let c=[],l=(t,n,r,i,a,o,s)=>{let l=s===1?.5-t/e:.5+t/e;c.push(t,n,r,i,a,o,l,.5-n,s)};return s.forEach(([e,t,n,r],i)=>{let[a,c,u,d]=s[(i+1)%s.length];l(0,0,o,0,0,1,0),l(e,t,o,0,0,1,0),l(a,c,o,0,0,1,0),l(0,0,-o,0,0,-1,1),l(a,c,-o,0,0,-1,1),l(e,t,-o,0,0,-1,1),l(e,t,o,n,r,0,2),l(e,t,-o,n,r,0,2),l(a,c,-o,u,d,0,2),l(e,t,o,n,r,0,2),l(a,c,-o,u,d,0,2),l(a,c,o,u,d,0,2)}),new Float32Array(c)}var t=null,n=!1,r=/* @__PURE__ */ new Set;function i(e){if(!n){n=!0,console.warn(`[repo-deck] WebGPU 不可用，改用平面版`,e);for(let e of[...r])e()}}function a(e){return r.add(e),()=>r.delete(e)}async function o(){let e=await navigator.gpu?.requestAdapter();if(!e)return null;let t=await e.requestDevice();t.lost.then(e=>i(e.message||e.reason)),t.addEventListener(`uncapturederror`,e=>i(e.error.message));let n=navigator.gpu.getPreferredCanvasFormat(),r=t.createShaderModule({code:`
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
`});return{device:t,format:n,pipeline:await t.createRenderPipelineAsync({layout:`auto`,vertex:{module:r,entryPoint:`vs`,buffers:[{arrayStride:36,attributes:[{shaderLocation:0,offset:0,format:`float32x3`},{shaderLocation:1,offset:12,format:`float32x3`},{shaderLocation:2,offset:24,format:`float32x2`},{shaderLocation:3,offset:32,format:`float32`}]}]},fragment:{module:r,entryPoint:`fs`,targets:[{format:n}]},primitive:{topology:`triangle-list`,cullMode:`back`},multisample:{count:4}}),sampler:t.createSampler({magFilter:`linear`,minFilter:`linear`})}}async function s(){t??=o().catch(e=>(i(e),null));let e=await t;return n?null:e}var c=(e=0)=>({value:e,velocity:0,target:e});function l(e,t){for(let n=Math.min(t,.1);n>0;n-=1/120){let t=Math.min(n,1/120);e.velocity+=((e.target-e.value)*120-e.velocity*16)*t,e.value+=e.velocity*t}return Math.abs(e.target-e.value)<8e-4&&Math.abs(e.velocity)<.008?(e.value=e.target,e.velocity=0,!1):!0}var u={x:.04,y:.06},d=5.6,f=.2,p=/* @__PURE__ */ new Set,m=0,h=0;function g(e){p.add(e),m||=requestAnimationFrame(_)}function _(e){let t=h?(e-h)/1e3:1/60;for(let e of p)e.render(t)||p.delete(e);p.size?(h=e,m=requestAnimationFrame(_)):m=h=0}var v=/* @__PURE__ */ new WeakMap,y;function b(e){(y??=new IntersectionObserver(e=>{for(let t of e)v.get(t.target)?.setVisible(t.isIntersecting)},{rootMargin:`100px`})).observe(e)}var x=class{gpu;canvas;card;hooks;#e=c();#t=c();#n=c();#r=!1;#i=!0;#a=!1;#o=!1;#s;#c;#l=null;#u=0;#d=[];#f=null;#p=null;#m;#h;constructor(e,t,n,r,i){this.gpu=e,this.canvas=t,this.card=r,this.hooks=i,this.#s=n,n.configure({device:e.device,format:e.format,alphaMode:`premultiplied`}),this.#c=e.device.createBuffer({size:128,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),this.#m=new ResizeObserver(()=>{(this.#i||t.width!==Math.round(t.clientWidth*(devicePixelRatio||1)))&&(this.#i=!0,g(this))}),this.#m.observe(t),this.#h=a(()=>{this.destroy(),this.hooks.lost()}),v.set(t,this),b(t)}update(e){this.card=e,this.#i=!0,g(this)}setVisible(e){if(!this.#a){if(this.#r=e,!e)return this.#g();this.#o&&this.#i&&this.render(0),g(this)}}#g(){p.delete(this),this.#_(),this.#i=!0,this.canvas.width=1,this.canvas.height=1}pointer(e){matchMedia(`(prefers-reduced-motion: reduce)`).matches||(this.#e.target=e?(e.y-.5)*2*f:0,this.#t.target=e?(e.x-.5)*2*f:0,g(this))}flip(e){this.#n.target=e?Math.PI:0,matchMedia(`(prefers-reduced-motion: reduce)`).matches&&(this.#n.value=this.#n.target),g(this)}destroy(){this.#a||(this.#a=!0,p.delete(this),y?.unobserve(this.canvas),this.#m.disconnect(),this.#h(),this.#_(),this.#c.destroy(),this.#s.unconfigure())}#_(){for(let e of this.#d)e.destroy();this.#d=[],this.#l?.destroy(),this.#l=null,this.#f?.destroy(),this.#f=null,this.#p=null}#v(){let{device:t,pipeline:n,sampler:r}=this.gpu,i=this.canvas.clientWidth/(1+2*u.x);if(!i)return!1;let a=devicePixelRatio||1;this.#_(),this.canvas.width=Math.round(this.canvas.clientWidth*a),this.canvas.height=Math.round(this.canvas.clientHeight*a);let{width:o,height:s,radius:c}=this.card,l=e(o/s,c/s,.012);this.#u=l.length/9,this.#l=t.createBuffer({size:l.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST}),t.queue.writeBuffer(this.#l,0,l);let d=this.card.paint(Math.min(i*a/o,3));return this.#d=[d.face,d.back,d.mask].map(e=>{let n=[e.width,e.height],r=t.createTexture({size:n,format:`rgba8unorm`,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});return t.queue.copyExternalImageToTexture({source:e},{texture:r},n),r}),this.#f=t.createTexture({size:[this.canvas.width,this.canvas.height],format:this.gpu.format,sampleCount:4,usage:GPUTextureUsage.RENDER_ATTACHMENT}),this.#p=t.createBindGroup({layout:n.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:this.#c}},{binding:1,resource:r},...this.#d.map((e,t)=>({binding:t+2,resource:e.createView()}))]}),!0}#y(){let{width:e,height:t,radius:n,material:r}=this.card,i=e/t,a=this.#n.value,o=i>1,s=this.#e.value*(o?Math.cos(a)**2:1),c=this.#t.value+a,l=o?1-.1*Math.abs(Math.sin(a)):1,[p,m,h,g]=[Math.cos(s),Math.sin(s),Math.cos(c),Math.sin(c)],_=new Float32Array([l*h,l*m*g,-l*p*g,0,0,l*p,l*m,0,l*g,-l*m*h,l*p*h,0,0,0,0,1,i/2*(1+2*u.x),.5*(1+2*u.y),d*i,Math.min(Math.hypot(s,this.#t.value)/f,1),r.holo,r.roughness,r.emissive,r.scanline,i,n/t,r.pixelate?e/r.pixelate:0,r.pixelate?t/r.pixelate:0,t*150/448,r.glitter??0,0,0]);this.gpu.device.queue.writeBuffer(this.#c,0,_)}render(e){if(this.#a||!this.#r)return!1;try{let t=[this.#e,this.#t,this.#n].map(t=>l(t,e)).some(Boolean),{device:n,pipeline:r}=this.gpu,a=!this.#o;if(a&&n.pushErrorScope(`validation`),this.#i){if(!this.#v())return a&&n.popErrorScope(),!1;this.#i=!1}this.#y();let o=n.createCommandEncoder(),s=o.beginRenderPass({colorAttachments:[{view:this.#f.createView(),resolveTarget:this.#s.getCurrentTexture().createView(),clearValue:[0,0,0,0],loadOp:`clear`,storeOp:`discard`}]});return s.setPipeline(r),s.setBindGroup(0,this.#p),s.setVertexBuffer(0,this.#l),s.draw(this.#u),s.end(),n.queue.submit([o.finish()]),a&&(this.#o=!0,n.popErrorScope().then(e=>{e?i(e.message):this.#a||this.hooks.ready()})),t}catch(e){return i(e),!1}}};async function S(e,t,n){let r=await s();if(!r)return null;let i=e.getContext(`webgpu`);return i?new x(r,e,i,t,n):null}export{S as createView};