// The stencil buffer itself: the canvas depth-stencil texture read through a
// 'stencil-only' view (a u32 texture), one colour per reference value.

@group(0) @binding(0) var tStencil : texture_2d<u32>;

struct Vertex {
  @location(0) position : vec3f,
  @location(1) uv : vec2f,
}

@vertex
fn vs(v : Vertex) -> @builtin(position) vec4f {
  return vec4f(v.position, 1.0);
}

const PALETTE = array<vec3f, 5>(
  vec3f(0.06),
  vec3f(0.95, 0.55, 0.3),
  vec3f(0.25, 0.7, 0.75),
  vec3f(0.6, 0.4, 0.9),
  vec3f(0.5, 0.8, 0.35),
);

@fragment
fn fs(@builtin(position) p : vec4f) -> @location(0) vec4f {
  let s = textureLoad(tStencil, vec2i(p.xy), 0).r;
  return vec4f(PALETTE[min(s, 4u)], 1.0);
}
