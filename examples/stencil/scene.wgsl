// validate-prepend: ../../src/core/engine.wgsl
// One shader for the frame, the window masks (colour writes off) and the worlds.

struct Uniforms {
  uColor : vec4f,
}

@group(0) @binding(0) var<uniform> uniforms : Uniforms;

struct Vertex {
  @location(0) position : vec3f,
  @location(1) normal : vec3f,
  @location(2) uv : vec2f,
}

struct VertexOutput {
  @builtin(position) position : vec4f,
  @location(0) vNormal : vec3f,
  @location(1) vWorld : vec3f,
}

@vertex
fn vs(v : Vertex) -> VertexOutput {
  var out : VertexOutput;
  let world = object.modelMatrix * vec4f(v.position, 1.0);
  out.position = camera.projectionMatrix * (camera.viewMatrix * world);
  out.vNormal = object.normalMatrix * v.normal;
  out.vWorld = world.xyz;
  return out;
}

@fragment
fn fs(in : VertexOutput, @builtin(front_facing) front : bool) -> @location(0) vec4f {
  // the rooms are seen from inside (back faces): light those faces too
  let n = normalize(select(-in.vNormal, in.vNormal, front));
  let l = normalize(vec3f(0.4, 0.8, 0.5));
  let v = normalize(camera.cameraPosition - in.vWorld);
  let diffuse = max(dot(n, l), 0.0) * 0.65 + 0.35;
  let rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.25;
  return vec4f(uniforms.uColor.rgb * diffuse + rim, 1.0);
}
