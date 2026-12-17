# Changelog

## 0.22.0

Async compute compile.

### Added

- **Async compute compile.** `new ComputeShader(gpu, { code, async: true })` builds its pipelines
  with `createComputePipelineAsync`, so construction doesn't stall on them. `defs`,
  `bindGroupLayout()` and bind groups work immediately; `kernels` are `null` until
  `compute.ready` and `dispatch` skips them meanwhile, so await `ready` before a one-shot
  dispatch. Kernels land together; a failed one is reported and stays `null`. The default is
  still synchronous (there `ready` is already resolved).

## 0.21.0

Stencil buffering.

### Added

- **Stencil buffering.** `new Renderer({ stencil: true })` (or a RenderTarget with a stencil
  `depthFormat`), Mesh `state.stencilFront` / `stencilBack` and `mesh.stencilRef`. Example:
  `?src=stencil`.

## 0.20.1

The canvas is sized before `ready` resolves, closing a boot race that left apps reading a
300×150 canvas.

### Fixed

- **Canvas size at boot.** Until the Renderer's first `ResizeObserver` callback the canvas kept
  its 300×150 default, and that callback can land after an app has finished `init`. Anything that
  read `canvas.width`/`height` in between was sized wrong: `renderbundle`'s camera kept a 2:1
  aspect on a 16:9 canvas (the scene squashed 11%) until the window was resized, and render
  targets sized there rendered their first frames at 300×150. The Renderer now sizes the canvas
  and depth texture in `init`, before `ready`, from `getBoundingClientRect()` × `devicePixelRatio`
  (with the `dpr` cap), rounded like the resize path.
- **Examples** size from `renderer.addResizeHandler` plus one direct call, instead of
  `window` `resize` and a `setTimeout(handleResize, 150–350)` that raced the observer.

### Changed

- **`addResizeHandler`** fires only when the canvas backing size actually changes. A resize
  entry that computes the current size (normally the observer's first callback, now that `init`
  pre-sizes) no longer re-fires handlers or remakes the depth texture. A handler added after
  `ready` therefore isn't called until a real resize: call it once yourself to size from the
  current canvas, as the examples do.

## 0.20.0

`Renderer` `dpr` is back as an opt-in canvas cap that works on every browser; the default is
unchanged. Terser README.

### Added

- **`dpr` on `Renderer`** (option, `renderer.dpr = n` at runtime, or `?dpr=` in the URL): caps the
  canvas at `min(dpr, display)` px per CSS px, and the browser stretches it onto the page. For apps
  with no post chain to put a render scale in. Unset (the default), the canvas stays the display's
  pixel grid, as in 0.19.0, and render resolution remains the app's. Unlike the pre-0.19 option it
  applies on Chrome and Edge too: it scales the device box instead of losing to it. The display's
  ratio is measured from the resize entry (device box ÷ CSS box), not `devicePixelRatio`, so the
  cap never lands above the real pixel grid (headless DPR emulation reports the two differently).
  A `dpr` at or above the display's ratio keeps the exact device box.

### Docs

- README rewritten tersely; the engine-block and pipeline detail now lives only in `AGENTS.md`
  and `src/core/CLAUDE.md`.

## 0.19.0

Breaking. The canvas is always the display's pixel grid; render resolution belongs to the app.

### Breaking

- **`Renderer` has no `dpr`.** The option and `renderer.dpr` are gone. It never applied on
  Chrome or Edge: `devicePixelContentBoxSize` won over the `dpr` fallback, so only Safari saw
  it. The canvas is now `devicePixelContentBoxSize` (or `contentBoxSize × devicePixelRatio` on
  Safari) everywhere. To render cheaper or supersample, render into a target at
  `canvas × scale` and resample onto the canvas in the last pass. Read `devicePixelRatio`
  where `renderer.dpr` was used for CSS-px conversions. A passed `dpr` is silently ignored.

## 0.18.0

Breaking. The public launch release, and the first on `main` since 0.8.0: every change from
0.9.0 to 0.17.0 below lands with it. Two core classes are renamed and the two core files under
every Mesh draw now read top-down (ported from dgpu 0.18.0 and 0.19.0; behaviour unchanged).
Also new: a render-bundle example, a quad wireframe view for MSDF text, and OGL's MSDF font,
which replaces Instrument Serif. Compressed KTX textures now load.

### Changed

- **`PipelineCache` → `PipelineRegistry`** (`src/core/PipelineRegistry.js`). It builds each
  pipeline on first request and hands every later asker the same object, so it's where Mesh
  pipelines come from rather than an optional speed-up (and Vulkan's `VkPipelineCache` means a
  driver-level binary cache). Errors are prefixed `[pipeline-registry]`; `renderer.pipelines`
  keeps its name. No alias.
- **`RecordedGroup` → `RenderBundleGroup`** (`src/core/RenderBundleGroup.js`): the name people
  search for plus what it is in the scene graph. Not `RenderBundle`: it owns up to 16
  GPURenderBundles (one per pass kind + camera slot) and re-encodes them itself.
  `isRecordedGroup` → `isRenderBundleGroup`; default label `render-bundle-group`, warnings
  prefixed `[render-bundle-group <label>]`. No alias.
- **PipelineRegistry and PerDrawBuffer read top-down**: the idea first (`get` / `key` /
  `descriptor` / `passInfo`; `writeObject` / `writeCamera` / `writeTime` / `flush`), then one
  section per hardening concern, each opening with the problem it solves. In PerDrawBuffer,
  rare paths moved into named helpers (`_claim`, `_flushRuns`, `_newCameraSlot`,
  `_warnRewrite`), so the per-draw path gains no calls.
- **Counters say what they count**: `pipelines.generation` → `pipelines.version`;
  `perDraw.generation` → `perDraw.bufferVersion`; `perDraw.epoch` → `perDraw.submitIndex`. A
  mesh's per-draw slot state is one record,
  `mesh._perDrawSlot = { owner, index, worldVersion, needs, submit }`, declared in the Mesh
  constructor, in place of five `_slot*` fields.
- **Bundled font: Fira Sans Bold**, the font OGL's msdf-text example uses (TTF from
  oframe/ogl, rebaked as MTSDF with `npm run build:font`: pxrange 16, 512×512, 118 glyphs; OFL
  included). Instrument Serif is removed; `build:font` defaults to Fira.
- `vite preview` serves the production build under `/ogpu/`, like GitHub Pages (Vite's
  `isPreview`); only `vite dev` stays at `/`.
- Dev dependencies: brace-expansion 1.1.21, js-yaml 4.3.2, source-map-js 1.2.2.

### Added

- **`MSDFText` `wireframe`** option and accessor (uniform `uWireframe`): each glyph quad's
  edges plus the diagonal its two triangles share, ~1 px, in the text colour. The reveal still
  applies; the overflow mask is skipped so whole quads show.
- **`examples/renderbundle`** (`?src=renderbundle`): 6400 static meshes plus movers in a
  `RenderBundleGroup` vs the same meshes drawn live, with re-record, a state swap that makes
  the group stale, and render() timings (`?mode=live` starts live).
- **`examples/msdftext`** matches OGL's msdf-text example: "don't panic", size 1, width 4,
  centred, black on white, with a wireframe toggle and every reveal preset.

### Fixed

- **KTX mips that aren't a whole number of compression blocks** (any level whose size isn't a
  multiple of 4, e.g. 125×125, 2×2 or 1×1, of a BC/ETC2/ASTC texture) failed `writeTexture`
  validation, so the ktx example errored. The copy extent is now rounded up to whole blocks, as
  WebGPU validates it against the physical mip size.
- msdftext and highmeshcount build their Renderer in the constructor, so the boot loader
  attaches (it was created inside async `init()`, after `main.js` looked for it).
- `api-digest.md` listed no class method named `get` or `set` (`PipelineRegistry.get`,
  `UniformBuffer.set`, the math classes' `set`, …): the generator skipped them as accessors,
  which its pattern never matches anyway.

### Migration

- Import `PipelineRegistry` instead of `PipelineCache`, and `RenderBundleGroup` instead of
  `RecordedGroup` (barrel, `@core/PipelineRegistry`, `@core/RenderBundleGroup`);
  `node.isRecordedGroup` → `node.isRenderBundleGroup`.
- `renderer.pipelines.generation` → `.version`; `renderer.perDraw.generation` →
  `.bufferVersion`; `renderer.perDraw.epoch` → `.submitIndex`.
- Fonts: `public/assets/fonts/instrument-serif/` is gone; load
  `assets/fonts/fira-sans/firasans-bold.{json,png}`, or bake your own with `build:font`.

### Measured

highmeshcount, production builds, base / base again / tip interleaved, 6 runs each. With the
slot record added to each mesh on its first draw, recorded 10k render() CPU was +17% static,
+26% orbit, +8% churn against 0.17.0; with `_perDrawSlot` declared in the constructor, every
recorded row is within the A/A floor and the live rows are within it or slightly faster.

## 0.17.0

Breaking. Time leaves the camera: a new engine `time` block at group(3) holds `time.time` and
`time.delta`, and `camera.resolution` is renamed `camera.viewport`. Users get groups 0 and 2.

### Added

- **Engine `Time` group** (`src/core/engine.wgsl`): `struct Time { time: f32, delta: f32 }` at
  `@group(3) @binding(0) var<uniform> time: Time;`, read in every Mesh shader as `time.time`
  (`renderer.time`) and `time.delta` (`renderer.deltaTime`), both in seconds. Its data is slot 0
  of the PerDrawBuffer (`perDraw.timeOffset`, never released), next to the frame's first camera
  slot, so it uploads in the same `flush()` span with no `writeBuffer` of its own; `render()`
  marks it only when the clock changed (`perDraw.writeTime`). Bound through `renderer.timeLayout`
  / `renderer.timeBindGroup` (a getter rebuilt on growth, like `engineBindGroup`). Group 3 and the
  empty group 2 are bound once per encoder by `bindPassGroups` (`@core/Mesh`): at each
  RecordedGroup bundle's start and on the pass before the first live draw (after
  `executeBundles`); in those passes a draw never touches group 3 and compares group 2 once
  (`BoundState.g2`), restoring the empty group after a mesh that had its own. New exports:
  `TIME_GROUP` (`@core/Shader`), `TIME_SIZE` (8 B) bound as `TIME_BINDING_SIZE` (16 B)
  (`@core/PerDrawBuffer`), `bindPassGroups` (`@core/Mesh`). Like any uniform it holds one value
  per submit: two render()s with different times in one external-encoder submit both see the last.
  Recorded groups read the live value.

### Changed

- The camera block drops `time` and renames `resolution` to `viewport` (same value: the target
  size, else the bound canvas size); it stays 176 B. group(1) is camera + object, as in 0.16.0:
  it is re-set on every draw, so it holds nothing else (a third binding there measured +10 to
  +18 % Chrome GPU-process time on highmeshcount).
- Every Mesh shader's pipeline layout has all four slots: engine groups 1 and 3, the user's
  group 0 and 2 or `renderer.emptyLayout`. A declared group 2 that vs/fs never read is now an
  empty layout (it threw `has no group(2)` when nothing above it was read).
- Shaders: `instancing`, `instancingpicking`, `triangle` and `particles` read `time.time`;
  `gsplat.wgsl` reads `camera.viewport`.
- `types/ogpu.d.ts`, AGENTS.md, README, the core and text CLAUDE.md files and the scaffold-shader
  (template and generator), scaffold-app (generator) and pbr-shading skills follow.

### Fixed

- **Aliased bindings under an explicit ComputeShader layout.** Two WGSL vars on one binding (each
  read by a different kernel) built one entry per var but named them by binding, so
  `createBindGroup` always threw "missing". The wrap now keeps one name per binding: the
  kernel's own, else the first reflected; the other alias is dropped like any declared name
  outside the layout (`wrapBindGroupLayout` takes `entryPoints`). Matches dgpu.

### Migration

- `camera.time` → `time.time`.
- New: `time.delta`, the frame's delta in seconds.
- `camera.resolution` → `camera.viewport`.
- A Mesh shader that declares its own module-scope `time` or `Time` (var, const, override, fn,
  struct or alias) no longer compiles: the engine declares both, and WGSL module names share one
  namespace. Rename yours. A function-local `let time = …` still compiles but shadows the
  engine's; prefer another name. Fullscreen RenderPipelines and ComputeShaders have no engine
  block and keep passing time in their own uniforms.
- group(3) is the engine's: a Mesh shader binding its own resource there, `bindGroupLayout(3)` and
  `mesh.bindGroups[3]` throw. Move group(3) resources to group 2 (or 0).
- `perDraw.writeCamera(camera, time, width, height)` → `writeCamera(camera, width, height)`.
- The PerDrawBuffer reserves one slot for time: a `perDrawSize` sized to an exact mesh count
  needs one more slot (highmeshcount: `(50000 + 2) * 256`).

### Measured

Production builds against 0.16.0 (5850698), headless Chromium on Metal (M1 Pro):

- Read back from a Mesh shader into a 7×5 `rgba32float` target: `time.time` / `time.delta` equal
  `renderer.time` / `deltaTime` (as f32) after a frame, after setting the clock, through a
  RecordedGroup's unchanged bundle at two times, after PerDrawBuffer growth and after
  `forceDeviceLoss()` + restore; `camera.viewport` equals the target size. A second render() at
  the same time issues no time upload.
- setBindGroup per frame: group(3) and a shared group 2 once per pass (highmeshcount: one
  group(1) set per draw, one each for 2 and 3, and likewise in its recorded bundle; two-pass
  shadowmapping: two each); a pass mixing a RecordedGroup with live meshes sets them once in the
  bundle and once after `executeBundles`. With meshes owning different group-2 bind groups
  interleaved with meshes that have none (recorded and live), group 2 is set once per change and
  the pass validates with correct pixels. After PerDrawBuffer growth (also mid-pass) the bundle
  re-encodes against the rebuilt `timeBindGroup` and time reads back right.
- With the clock pinned, every view screenshot-matches 0.16.0 (the time-driven `triangle` and
  `instancingpicking` pixel-identical) within an A/A envelope of 0.16.0 reshoots; views with boot
  races (`scenegraph`, `feedback`, `textures`, `msdftext`, `sorttransparency`) land in the same
  clusters as repeated 0.16.0 shoots. No new console or GPU errors (`ktx` keeps its BC-copy
  warnings). GaussianSplat sorts give bit-identical orders.
- `queue.writeBuffer` calls per frame equal 0.16.0's (hellowebgpu 1, highmeshcount 1, shadowmapping
  2, multicanvas 4): the time slot rides the camera slot's upload (+256 B in frames where the clock
  moved).
- Interleaved A/A/B, 6 runs each, run only while no other benchmark used the GPU:
    - highmeshcount live (1k/10k static, moving, orbit, churn): CPU and wall −3.2 to −0.3 % (A/A
      −3.5 to +0.4 %); GPU medians (N frames in one submit) within the A/A spread except 1k static
      +12 % (A/A +10 %) and 10k moving +4.4 % (A/A +2.3 %).
    - highmeshcount recorded: CPU, wall and GPU within ±1.7 % except 1k churn wall +2.8 % (A/A
      +1.1 %), 10k churn wall +2.2 % (A/A −3.8 %) and 1k moving GPU +4.8 % (A/A +10 %). A focused
      1000-mesh recorded rerun: churn CPU +0.9 % (A/A +0.4 %), wall +2.3 % (A/A −1.8 %); static
      and orbit wall within ±0.5 %; moving GPU +2.5 % (A/A +1.7 %).
    - Light views, per frame (the timer resolves about 5 µs): shadowmapping (two passes) CPU
      −1.7 µs, wall +3.3 µs (A/A 0); hellowebgpu wall +6.7 µs (+7.5 %, A/A +5.6 %); instancing
      wall +6.7 µs (+7.3 %, A/A +5.5 %); multicanvas CPU +3.4 µs; triangle CPU +3.3 µs;
      particles CPU and wall within A/A. GPU timestamps within the A/A spread.

## 0.16.0

Breaking. Bind groups come from a new `BindGroupLayout` engine object, `UniformBuffer` backs
every uniform struct, and the BufferUtils helpers fill from `data`.

### Added

- **`BindGroupLayout`** (`@core/BindGroupLayout`, also from `ogpu`): the raw layout at `.layout`,
  plus `entries`, `names` (WGSL name → binding), `declared`, `label` and
  `createBindGroup(resources, { label })`. Resources by WGSL name: an undeclared name throws, a
  declared name outside this layout is dropped, so one resource object can feed every kernel's
  layout. Interned per device: the raw layout by shape, the object by shape + group + names +
  declared, so kernels reading the same bindings share one object and its bind groups, and a hot
  reload that keeps the shape keeps bind groups valid (compute layouts now also follow a reload
  that changes the shape).
  A ComputeShader with an explicit `layout` wraps that pipeline's layout, not interned.
- **`data` on `createStorageBuffer` / `createBuffer`**: an ArrayBuffer or typed array copied in at
  creation (`mappedAtCreation`); `size` defaults to its byte length rounded up to 4, and an
  explicit smaller `size` throws.

### Changed

- Every engine-layout `device.createBindGroup` (Skin, the BRDF LUT, GLTFLoader's material
  group, GaussianSplat's sorts, the examples) builds by name. GLTFLoader's `iblEntries` option
  keeps its binding-number form and is named internally. GaussianSplat's sort bind groups come
  from shared resource objects, one per sort and per radix pass.
- Compute, fullscreen and IBL uniform structs (Particles, InstancingPicking, Feedback,
  RenderToTexture, ComputeFrustumCulling, GaussianSplat's SortUniforms, the IBL unpack/prefilter
  passes) are `UniformBuffer`s; create-then-`writeBuffer` pairs use `data`.
- `types/ogpu.d.ts`, AGENTS.md, README, the CLAUDE.md files and the pbr-shading, scaffold-app
  (incl. its generator), scaffold-shader, shadow-mapping and webgpu-utils-lookup skills follow.

### Migration

- `shader.createBindGroup(group, resources)` (0.14.0) is removed, with no alias:
  `shader.bindGroupLayout(group).createBindGroup(resources)`.
- `shader.bindGroupLayout(i)`, `renderPipeline.bindGroupLayout(i)` and
  `computeShader.bindGroupLayout(kernel, group)` return a `BindGroupLayout`, not a
  `GPUBindGroupLayout`. `RenderPipeline.bindGroupLayout` and `ComputeShader.bindGroupLayout` are
  public on `main`: code passing their result to `device.createBindGroup({ layout })` passes
  `.layout` instead, or better, moves to `layout.createBindGroup({ name: resource })`. They now
  throw where they used to return something else: `shader.bindGroupLayout(1)` (was the engine
  layout), a Shader group with nothing declared (was the empty layout) and a RenderPipeline group
  past the last one (was `undefined`).
- `computeShader.bindGroupLayout(kernel, group)` requires both arguments: a kernel (entry-point)
  name string and a group number. The kernel object, a missing group (it defaulted to 0) and a bare
  number all throw: `bindGroupLayout(kernel)` → `bindGroupLayout('kernelName', 0)`.
- `createUniformBuffer` is deprecated (it warns once and forwards to `createBuffer` with UNIFORM
  usage). A uniform struct goes on `new UniformBuffer(gpu, defs.uniforms.<name>, values)` with
  `set()` (or `ub.views.x = …` then `ub.upload()`); structless bytes go in
  `createBuffer(gpu, { usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, data })`.
- `createBindGroup` throws where WebGPU used to fail later: on a binding of the layout left out
  (or `undefined` / `null`), listing what the layout needs. GLTFLoader likewise throws on an
  `iblEntries` binding pbr.wgsl doesn't declare in group(0), or one the material owns (5–12).

### Measured

Production builds against 0.15.0 (bcf8208), headless Chromium on Metal (M1 Pro):

- Every view screenshot-matches 0.15.0 within an A/A envelope of two 0.15.0 reshoots; no new
  console or GPU errors (`ktx` keeps its existing BC-copy validation warnings).
- GaussianSplat (no view): bitonic, radix, sliced and workgroup-128 GPU sorts of a seeded
  5000-splat cloud give bit-identical index orders.
- `layout.createBindGroup` costs 1.03 µs against 1.18 µs for 0.15.0's `shader.createBindGroup`
  (raw `device.createBindGroup` 0.88 µs); a two-binding fullscreen group 0.73 µs against 0.62 µs
  raw. Shader / ComputeShader / RenderPipeline construction within ±5 µs.
- Interleaved A/A/B (5 runs) on particles, computefrustumculling, feedback, instancingpicking,
  msdftext, rendertargets, skinninggltf and highmeshcount: CPU, wall and GPU medians within the
  A/A spread, except highmeshcount's 10k-mesh moving GPU-only batch (+8.4 % against +3.9 % A/A,
  a path this release doesn't touch). No view builds bind groups per frame.

### Known issues

- `GUI.uniform` still accepts the older `{ uniforms, uniformBuffer, gpu }` target next to a
  `UniformBuffer`; nothing in the repo uses it.
- IBL unpack/prefilter keep raw `layout: 'auto'` compute pipelines and raw bind groups (their
  uniforms are `UniformBuffer`s).

## 0.15.0

MSDF text, ported from dgpu 0.15.0.

### Added

- **`MSDFFont`, `MSDFText`, `TEXT_PRESETS`, `layoutText`** (`@modules/text`, also from `ogpu`).
  `MSDFFont.load(gpu, { json, image })` reads an msdf-atlas-gen MTSDF atlas (decoded without
  premultiplied alpha, `rgba8unorm`, no mips). `MSDFText` is a Mesh: one instanced quad per glyph,
  laid out on the CPU (wrap, align, anchors, letter spacing, kerning from the atlas) and revealed
  on the GPU with SplitText-style staggers over chars, words or lines, overflow-hidden masks,
  clip wipes, sdf blur and outline. `animate(preset, overrides)`, scrubbable `progress`,
  `play()` / `reverse()` promises, `setText()`. Nine presets. Every MSDFText shares one Shader per
  device, so they share a pipeline per pass kind and `depthTest` setting; playback advances by
  `renderer.deltaTime` once per frame, so hidden or culled text pauses. Gotchas in
  `src/modules/text/CLAUDE.md`.
- **`?example=msdftext`** (gallery section Text) — headline + body with a GUI over every preset
  and split option.
- **`npm run build:font`** (`scripts/build-msdf-font.mjs`) — rebakes the atlas with
  msdf-atlas-gen (build steps in the script header; exits 2 when it isn't installed).
- Instrument Serif (SIL OFL 1.1, licence beside it) baked to
  `public/assets/fonts/instrument-serif/`.

### Measured

`?src=msdftext`: 13 captures (rest, outline, `setText`, every preset at a fixed progress) are
pixel-identical to dgpu 0.15.0 and to the 0.7.1 draft it was ported from; `play()` resolves in its
`totalDuration`.

### Known issues

- Kerning comes from the legacy `kern` table only; GPOS-only fonts, the bundled one included,
  bake `kerning: []`.
- `outline` / `outlineColor` have no setters after construction; set `text.uniforms`
  (`uOutline`, `uOutlineColor`) as the example does.
- A new `size` passed to `setText` doesn't rescale the em-based `from` offsets until the next
  `animate()`.

## 0.14.0

`Shader.bindGroup` is renamed `createBindGroup`. It allocates a new `GPUBindGroup` on every
call; the getter-like name next to `bindGroupLayout(i)` invited per-frame calls.

### Changed

- **`shader.bindGroup(group, resources, { label })` →
  `shader.createBindGroup(group, resources, { label })`**, mirroring `device.createBindGroup`
  and the repo's `create*` naming. Signature and behaviour are unchanged; there is no alias.
  Examples, `GLTFLoader`, `GaussianSplat`, `types/ogpu.d.ts`, the docs and the skills (incl.
  the `scaffold-app` generator) are updated.

Migration: replace `shader.bindGroup(` with `shader.createBindGroup(` (Shader instances only;
`dispatch({ bindGroup })`, `blit({ bindGroup })` and `mesh.bindGroups` keep their names).

## 0.13.0

webgpu-utils and wgpu-matrix come back, under the current API. Shader + state meshes, the engine
group, PerDrawBuffer slots, RecordedGroup, scissor, `drawBufferOffset` and the failed-pipeline fix
are unchanged; only the internals behind `src/core/reflect`, `Geometry`, the primitives,
`@utils/mipmap`, `@utils/textureFromSource` and `@math/functions` go back to the libraries. Ported
from dgpu 0.13.0 and 0.13.1.

### Changed

- **webgpu-utils 2.1.1** (pinned exactly — its bundled parser is part of the contract) backs
  reflection (`makeShaderDataDefinitions`), struct views (`makeTypedArrayViews`), bind group
  layout derivation, `Geometry`'s vertex/index buffers, `primitives.create*Vertices`,
  `generateMipmap` and the texture-from-source helpers. 2.1.1, not 1.11.0: 1.11.0 drops bindings
  read only inside switch-case bodies (a limit 0.9.0 lifted).
- What ogpu keeps on top of it: `reflect()` adds `inputs` (@location params, for the pipeline
  cache's vertex-input check), parses a comment-free copy, renames `block` (the parser rejects
  it) and drops the type from typed integer const expressions (`const M: u32 = (1u << 19u) - 1u;`
  — "Invalid cast from f32 to u32" otherwise); `StructView` stays a class with a local
  `setStructuredView` (the library's measured 1.9× slower per `set()`); `bindGroupLayoutDescriptors`
  skips the engine group; the texture/mip helpers keep taking `gpu`; `primitives` stays the same
  eight generators.
- **`@utils/webgpu-utils` is the only importer of webgpu-utils** (ESLint enforces it). The library
  reads `Float16Array` while it loads, which Chrome/Edge 113–134 lack: the wrapper defines a
  `Uint16Array`-subclass stand-in just before the library and deletes the global right after, so
  app code still sees no `Float16Array`. package.json `sideEffects` (was `false`) lists the shim,
  the unshim and the wrapper, so bundlers keep them in order.
- **wgpu-matrix 3.4.2** behind `@math/functions`: the same 90 names, re-exported. Local:
  `quat.rotationTo` (3.4.2 still returns a zero-axis quat for antiparallel input) and
  `mat4.inverse`, `lookAt`, `aim` (measured faster in-house). ESLint rejects importing
  `wgpu-matrix` anywhere but `src/math/functions`.
- `StructView` f16 vectors and matrices are `Float16Array` views (values); they were raw `Uint16`
  bits. f16 scalars are still raw bits. No engine or example struct has one.
- `mat3.copy` / `mat3.identity` leave the padding lanes as they were (WGSL ignores them).
- A `@location` given by a const _expression_ is left out of `inputs` (the pipeline still
  validates it); literals and consts with a literal value resolve.
- The webgpu-utils-lookup skill is back, for 2.1.1.

### Removed

- The direct `wgsl_reflect` dependency and the in-house ports: reflection and struct views, the
  vertex generators, Geometry's buffer packing, the mip chain (`src/utils/mipmap.wgsl`), texture
  upload, and the math function bodies the overrides don't need.

### Migration

- **Browser floor unchanged (Chrome/Edge 113+), with two degraded cases before 135:** f16
  vector/matrix struct fields hold raw bits, not values (`StructView` warns once — use f32
  fields or an f32 shader variant), and plain-number `*16float` data passed to the texture
  helpers is truncated and wrapped to uint16 (`textureFromSource` warns once — pass half-float
  bits in a `Uint16Array`, or use a 32float format). No example uses either.
- Import webgpu-utils through `@utils/webgpu-utils`, never `'webgpu-utils'` directly (and import
  `ogpu` before any direct use of the library elsewhere in an app).

### Measured

Parity against 0.12.0. Reflection: 108 WGSL strings (41 captured from all 25 views at runtime, 37
on-disk files, 30 fixtures) — defs, `inputs`, 367 layouts and 453 struct views (shape + `set()`
bytes) equal apart from the two intended changes above. Geometry buffers and layouts
byte-identical over 194 cases, vertex generators over 33. Math: bit-equal per lane over 112
function runs except `mat4.determinant` (≤1 ulp of the returned double) and, with Float64Array
in/out only, `mat3.inverse`; class parity 54/54. All 25 views screenshot-match within animation
phase, natively and with `Float16Array` deleted before load; no new console errors;
`forceDeviceLoss()` behaves as before.

`highmeshcount`, seeded scene and pinned camera, Apple M1 Pro, headless Chromium, production
builds: medians of interleaved page loads (4 live, 6 recorded), best of 5 × 300 frames (× 40 at
10000). CPU = synchronous `render()`; GPU = frames batched into one submit, timed to
`onSubmittedWorkDone`. A/A noise floor (0.12.0 against itself, same session): CPU ±0–4% live,
±1–10% recorded; GPU ±1–8%.

| case                     | CPU ms        | GPU ms        |
| ------------------------ | ------------- | ------------- |
| 1000 static              | 0.340 → 0.335 | 0.238 → 0.216 |
| 1000 every mesh moving   | 0.706 → 0.705 | 0.204 → 0.219 |
| 1000 camera orbiting     | 0.346 → 0.343 |               |
| 1000 50-mesh churn       | 0.438 → 0.434 |               |
| 10000 static             | 6.40 → 6.33   | 1.61 → 1.65   |
| 10000 every mesh moving  | 11.39 → 11.20 | 1.93 → 1.95   |
| 10000 camera orbiting    | 6.73 → 6.86   |               |
| 10000 50-mesh churn      | 7.06 → 6.94   |               |
| 1000 static, recorded    | 0.047 → 0.047 | 0.303 → 0.288 |
| 1000 moving, recorded    | 0.558 → 0.562 | 0.309 → 0.293 |
| 10000 static, recorded   | 0.795 → 0.795 | 2.56 → 2.62   |
| 10000 moving, recorded   | 8.56 → 8.55   | 2.86 → 2.83   |
| 10000 orbiting, recorded | 0.799 → 0.775 |               |

No regression outside noise (1000 static GPU −9%, just past it, is the one move). On the final
build: `UniformBuffer.set()` 0.225 → 0.233 µs, `StructView.set()` 0.062 → 0.061 µs; `reflect()`
of the baked hellowebgpu shader 0.127 → 0.123 ms, `Shader.build()` 0.163 → 0.158 ms. dgpu
0.13.0's RecordedGroup static-frame regression does not show here (0.046–0.052 ms both, in a
fresh page and after live phases; measured before the shim commit, which adds no per-frame
work). One unexplained shift: `scene.updateMatrixWorld()` over 10000 static nodes 0.545 →
0.575 ms (+4–6%, three sets of interleaved runs). That path calls no math function (it compares
TRS and returns); it follows the wgpu-matrix swap (the reflection-only build shows none) and is
too small to resolve in `render()` CPU. Examples bundle +19 KB (+6 KB gzipped).

## 0.12.0

Engine uniforms live in fixed slots written only when they change, live draws skip redundant
state, a `RecordedGroup` replays a static subtree from a render bundle, and a pipeline that
can't be built is skipped by every mesh that uses it. Ported from dgpu 0.11.0, plus the
equivalent of dgpu 0.11.1's pipeline-cache fix.

### Added

- **`RecordedGroup`** (`@core/RecordedGroup`, also from `ogpu`) — a `Transform` whose Mesh
  descendants are drawn from a `GPURenderBundle`. `record()` is the explicit capture (visible
  meshes, sorted by shader, state, geometry, first bind group); the renderer encodes a bundle
  per pass kind + camera slot on first use (16 kept per group) and replays it before the live
  opaque draws. Children may move (their engine slots update; the bundle reads them by frozen
  offset); anything else that changes makes `stale` true, warned once, and the old recording
  keeps replaying until you call `record()`. Engine-side changes (buffer growth, device
  restore, a recorded mesh's slot changing, a pipeline arriving or failing) re-encode the same
  recording. Each group replays under its own resolved scissor; a child's own scissor warns at
  `record()`. Indirect draws stay GPU-driven (`drawBuffer` + `drawBufferOffset` are recorded,
  their contents are not). The group is not frustum culled or sorted. When it fits and when it
  doesn't: `src/core/CLAUDE.md`.
- **`examples/highmeshcount`: live / recorded `mode`** (`?src=highmeshcount&mode=recorded`) and
  an `animate` toggle. The meshes live under one holder, so a mode switch reparents one node.
- **`Mesh.destroy()`** — frees the mesh's engine slot (a mesh holds no GPU objects);
  `GaussianSplat.destroy()` calls it.
- **`Geometry.drawBufferOffset`** (option + property, bytes) — where this geometry's indirect
  args start inside `drawBuffer`, so geometries can share one packed args buffer.
- **`BoundState`** and `drawGeometry(pass, geometry, bound)` exported from `@core/Mesh`.
- `Transform.structureVersion` — bumped up the ancestor chain when a child is added or removed.
- `Shader.device` — the device the shader was built on.

### Changed

- **`PerDrawBuffer` uses fixed slots.** Every mesh owns an object slot from its first draw and
  rewrites it only when its `worldVersion` moves (or its shader starts reading more matrices);
  each `render()` takes the frame's next camera slot. `flush()` uploads the dirty slots as one
  span while it is at most 4× the dirty count, else one `writeBuffer` per run (crossover
  re-measured here: a span wins frame time up to 4× and loses past ~8×). The buffer doubles
  when full (`perDrawSize` is the starting size; growth bumps `generation` and
  `renderer.engineBindGroup` — now a getter — rebuilds). Slots come back through
  `mesh.destroy()` or a `FinalizationRegistry`, reusable after the next frame start. One value
  per slot per submit: a mesh moved between two passes of one external-encoder submit shows its
  last transform in both (warned once). `alloc()` / `write()` / `pointer` / `flushed` are gone;
  `pending`, `release()`, `destroy()` are new.
- **Live draws skip redundant state.** One `BoundState` per `render()`: a draw re-sets only the
  pipeline, bind groups and vertex/index buffers that differ from the previous draw's. (dgpu
  shares one tracker across renders; ogpu makes one per `render()` because a callback may
  render into another pass mid-loop.)

### Fixed

- **A failed pipeline key no longer leaks an invalid pipeline.** After `forceDeviceLoss()` with
  a shader that wasn't rebuilt, the first mesh's report fired once but every other mesh with the
  same key drew with the invalid pipeline (and a `RecordedGroup` baked it into its bundle, then
  never re-encoded after the app rebuilt the shader). The cache now refuses a shader from another
  device synchronously and stores `null`, so every mesh with that key skips; it is reported once
  per key and retried on a shader `version` bump or a cache clear. An async validation failure
  nulls its key even when another key failed in the same frame (one stayed invalid for good
  before). `RecordedGroup` leaves pipeline-less meshes out (warned once) and re-encodes when
  they get one.

### Measured

`highmeshcount`, seeded scene and pinned camera (581 of 1000 / 5780 of 10000 meshes drawn by the
live path), Apple M1 Pro, headless Chromium, against 0.10.1: medians of 4 interleaved page
loads, best of 5 × 300 frames (× 40 at 10000). CPU = synchronous `render()`, wall = pipelined
frame time to `onSubmittedWorkDone`, GPU = frames batched into one submit, timed to
`onSubmittedWorkDone` (6 interleaved loads; includes the uniform uploads).

| case                     | CPU ms        | wall ms       | GPU ms        |
| ------------------------ | ------------- | ------------- | ------------- |
| 1000 static              | 0.497 → 0.345 | 0.501 → 0.349 | 0.253 → 0.239 |
| 1000 every mesh moving   | 0.820 → 0.697 | 0.824 → 0.702 | 0.270 → 0.226 |
| 1000 camera orbiting     | 0.500 → 0.347 | 0.504 → 0.351 |               |
| 1000 50-mesh churn       | 0.574 → 0.438 | 0.578 → 0.442 |               |
| 10000 static             | 7.91 → 6.12   | 8.00 → 6.19   | 2.01 → 1.78   |
| 10000 every mesh moving  | 11.8 → 11.0   | 11.9 → 11.1   | 1.91 → 1.92   |
| 10000 camera orbiting    | 8.49 → 6.47   | 8.58 → 6.54   |               |
| 10000 50-mesh churn      | 8.59 → 6.63   | 8.69 → 6.71   |               |
| 1000 static, recorded    | 0.504 → 0.045 | 0.508 → 0.246 | 0.223 → 0.275 |
| 1000 moving, recorded    | 0.829 → 0.536 | 0.832 → 0.540 | 0.210 → 0.283 |
| 10000 static, recorded   | 8.11 → 0.67   | 8.21 → 2.12   | 1.86 → 2.56   |
| 10000 moving, recorded   | 11.9 → 7.94   | 12.0 → 8.05   | 1.84 → 2.68   |
| 10000 orbiting, recorded | 8.43 → 0.66   | 8.53 → 2.13   |               |

The main-pass timestamp is unchanged (0.586 → 0.587 ms at 10000). The recorded rows draw every
mesh (no frustum culling: 1000 / 10000 against 581 / 5780), hence the higher GPU time; the
frame wall still drops 26–75%. Per-view frame wall and summed GPU pass time of `skinning`,
`skinninggltf`, `gltf`, `instancing`, `pbrshader`, `highmeshcount` (−14% wall), `multicanvas`
and `shadowmapping` are unchanged within noise. Screenshots of every example match 0.10.1.

## 0.11.0

The engine object block no longer depends on the camera. Breaking for shaders that read
`object.modelViewMatrix`. Ported from dgpu 0.10.0.

### Changed

- **`object.modelViewMatrix` is gone** from the engine block: `struct Object` is model,
  normalMatrix, objectMatrix (240 → 176 B). A camera move no longer touches any object slice,
  and the CPU no longer multiplies view × model per draw. Per vertex, write
  `camera.projectionMatrix * (camera.viewMatrix * (object.modelMatrix * p))`: three mat-vec
  products, where the old `camera.projectionMatrix * object.modelViewMatrix * p` did a mat-mat
  product per vertex (WGSL `*` is left-associative). Migrate:
  `object.modelViewMatrix * v` → `camera.viewMatrix * (object.modelMatrix * v)`.
  `modelViewMatrix()` in `engine.wgsl` returns the matrix for code that needs it (a
  module-scope `modelViewMatrix` of your own now collides with it). Every shader in `src/` and
  `examples/` is migrated, as are the scaffold skills and the shadow-mapping skill; the
  `camera.projectionMatrix * camera.viewMatrix * worldPos` chains (pbr, shadow receivers,
  skinned glTF, its shadow caster) are re-associated the same way.
- **Only the derived matrices a shader reads are computed and written.** `Shader.needs`
  (`NEEDS_NORMAL | NEEDS_OBJECT`, from `@core/Shader`) is a text check of the user code for
  `normalMatrix` / `objectMatrix`; a mesh whose shader doesn't mention them skips the adjugate /
  the 4×4 inverse and leaves those bytes alone. `mesh.normalMatrix` / `objectMatrix` can
  therefore be stale on the CPU; `mesh.updateDerived()` (no argument) makes both current. A
  shader swap or hot reload that adds a need computes it on the next draw.
- `PerDrawBuffer.writeObject(mesh)` drops its `camera` argument; `OBJECT_SIZE` is 176.

### Measured

`highmeshcount` with a seeded scene and a pinned camera (581 of 1000 / 5780 of 10000 meshes
drawn), Apple M1 Pro, headless Chromium, against 0.10.1: medians of 4 interleaved page
loads, best of 5 × 300 frames (× 40 at 10000). CPU = synchronous `render()`, wall = pipelined
frame time to `onSubmittedWorkDone`. The A/A noise floor of the same setup is about ±3% at
1000 meshes and ±10% at 10000.

| case                    | CPU ms        | wall ms       |
| ----------------------- | ------------- | ------------- |
| 1000 static             | 0.559 → 0.533 | 0.577 → 0.542 |
| 1000 every mesh moving  | 0.918 → 0.885 | 0.926 → 0.889 |
| 1000 camera orbiting    | 0.577 → 0.537 | 0.582 → 0.551 |
| 10000 every mesh moving | 17.4 → 14.8   | 17.5 → 15.0   |

0.9.0 had measured 1000 meshes all moving at +10% over 0.8.0 (every moved mesh computed the
`objectMatrix` inverse); against 0.8.0 this release is −2% there (0.921 → 0.901 ms) and
−26% static. GPU time (frames batched into one submit) and the summed per-pass GPU time of
`skinning`, `skinninggltf`, `gltf`, `instancing`, `pbrshader` and `highmeshcount` are
unchanged within noise. Screenshots of every example match 0.10.1.

## 0.10.1

### Added

- **Scissor testing** (also released on the 0.8 line as 0.8.1). `node.scissor = { x, y, width,
height }` on any `Transform` clips it and its subtree; nested scissors intersect, and a draw
  clipped to nothing is skipped. Units are attachment pixels (device px on the canvas, texels
  on a RenderTarget), origin top-left; rects are rounded and clamped to the target, and a
  scissor with a non-finite field is ignored with one warning. `setScissorRect` is only issued
  when the resolved rect changes, so scenes without scissors make no extra calls.
  `renderer.resolveScissor(node, width, height, out?)` exposes the resolution. Folded in from a
  patch written for a client project on ogpu, with the same API.

## 0.10.0

The math library is in-house: a function layer written from scratch replaces `wgpu-matrix`, and
ogpu has no math dependency. The classes' API is unchanged. Ported from dgpu 0.9.0 + 0.9.1.

### Added

- **`@math/functions`** — `vec2`, `vec3`, `vec4`, `quat`, `mat3`, `mat4` namespaces of plain
  functions (`import { mat4, vec3 } from '@math/functions'`, also re-exported from `@math` and
  `ogpu`). Same signatures and semantics as the wgpu-matrix 3.x functions ogpu used: out param
  last and optional (a `Float32Array` is allocated when it's omitted), always returned, and it
  may alias any input. Column-major, mat3 padded to 12 floats, perspective/ortho depth in
  [0, 1] (`far = Infinity` supported). Only the 90 functions ogpu calls exist — dgpu's
  `mat4.create`, `mat4.invert` and `vec3.sub` are left out.
- Fixed-size ops are written out per lane: each of vec2/vec3/vec4 spells out its componentwise
  ops, and the identities, `perspective`/`ortho`, `mat3.copy`, `mat4.copy` and the
  `translate`/`rotateX|Y|Z` column copies write each lane instead of using `fill`/`set` (dgpu
  measured a shared loop 1.1–1.7× slower, 2–5× at mixed-type call sites, and `fill`/`set`
  1.3–3×). `mat4.scale`/`getScaling` keep their 3-iteration loops. Hot paths allocate nothing.

### Changed

- `Vec2`–`Vec4`, `Quat`, `Mat3`, `Mat4`, `Euler`, `Mat3Utils` and `Mat4Utils` sit on the
  function layer. Outputs match wgpu-matrix 3.4.2 bit for bit on Float32Array, Float64Array
  and plain-array inputs, except `determinant` (≤ 1.9e-14 relative, floored at 1), with
  Float64 inputs `inverse` (≤ 1.2e-13), and the `rotationTo` fix below; class methods match
  the old classes the same way. Screenshots of every example match the 0.9.0 baseline. CPU
  on `highmeshcount` is unchanged
  within noise: `render()` 0.502 → 0.502 ms at 1000 meshes and 7.99 → 8.05 ms at 10000 static,
  0.665 → 0.664 / 8.86 → 8.67 ms with every mesh moving (mean of three interleaved page loads,
  best of 7 each).
- `mat3.copy` / `mat3.identity` also write the padding slots 3/7/11 (copied / zeroed).
  `mat3.copy` reads exactly 12 floats: a shorter source leaves NaN in the missing slots.
- A plain-array `out` works at any length (lanes are written by index).

### Fixed

- **`quat.rotationTo` / `Quat.setFromUnitVectors` with antiparallel vectors** (dot < -0.999999)
  return a real 180° turn `(axis, 0)`, axis = normalize(x̂ × a), or ŷ × a when a is near ±x̂.
  wgpu-matrix 3.4.2 returned the degenerate `(0, 0, 0, cos(π/2))`, which acts as no rotation.

### Removed

- **`wgpu-matrix`** (dependency and imports).

### Migration

1. `import { mat4, vec3 } from 'wgpu-matrix'` → `import { mat4, vec3 } from 'ogpu'` (examples) or
   `from '@math/functions'` (inside `src/`). Call sites don't change.
2. Only the functions ogpu uses exist. A missing one (`mat4.rotation`, `vec3.clamp`, …) means
   adding it to `src/math/functions/` with the same out-last contract.
3. Never take `subarray()` or a partial `slice(a, b)` of a math class instance — species
   construction returns a fresh full-size instance, not a view (see `src/math/CLAUDE.md`).

## 0.9.0

Meshes hold a Shader, a plain `state` object and bind groups; the renderer derives their
pipelines, engine uniforms live in one fixed group(1), and webgpu-utils is gone. Ported from
dgpu 0.8.0. Breaking.

### Added

- **`Shader`** (`@core/Shader`, exported from `ogpu`) — a shader module plus its reflected
  interface: the `uniforms` struct, `bindGroupLayout(i)` and a pipeline layout with the engine
  layout at slot 1. It knows no geometry, target or blend state.
  `shader.bindGroup(group, { uniforms, tMap: view, … })` binds by WGSL name: undeclared names
  throw, declared-but-unused ones are dropped, group 1 is refused. Hot reload rebuilds it in
  place and bumps `version`.
- **`UniformBuffer`** (`@core/UniformBuffer`, exported) — a struct view plus its GPUBuffer, built
  from any reflected struct (`new UniformBuffer(gpu, shader.uniforms, values)`). `set()` uploads
  immediately. `gui.uniform(ub, 'uScale', …)` binds it.
- **Engine block** (`src/core/engine.wgsl`), appended after the user code of every Mesh shader
  (line numbers and `enable` directives stay put): `@group(1) camera` (projectionMatrix,
  viewMatrix, cameraPosition, time, cameraQuaternion, resolution; 176 B, one slice per pass)
  and `@group(1) object` (modelMatrix, modelViewMatrix, normalMatrix, objectMatrix; 240 B, one
  slice per draw). Both are dynamic offsets into the PerDrawBuffer through one renderer-owned
  bind group, rebuilt on device restore. Field names are declarations now, so a typo is a
  compile error and the misspelling warning is gone. With no camera the matrices are identity.
- **`PipelineCache`** (`renderer.pipelines`, exported) — GPURenderPipelines derived from
  (shader + version, `state`, `geometry.layoutKey`, the pass's colour/depth formats + sample
  count), memoized per mesh and pass kind, with kebab-case labels. A pipeline that can't be
  built, or a shader input the geometry doesn't provide, is reported once naming the mesh and
  the shader, and that mesh's draws are skipped. **`renderer.compile({ scene, target })`**
  pre-builds with `createRenderPipelineAsync`.
- **`Transform.worldVersion`** — bumped whenever the world matrix is recomputed; a Mesh caches
  `normalMatrix` / `objectMatrix` against it.
- **Internal reflection** (`src/core/reflect`) on `wgsl_reflect` 1.6.0 (pinned): `reflect(code)`,
  `StructView` / `makeStructuredView` (same `views` / `set` / `arrayBuffer` shape as before, all
  exported from `ogpu`) and per-entry-point layout derivation. Parity-checked against
  webgpu-utils over every `.wgsl` in the repo.
- **`@core/primitives/vertices.js`**, **`@utils/mipmap.js`** (`generateMipmap(gpu, texture)`,
  `numMipLevels`) and **`@utils/textureFromSource.js`** — ports of the webgpu-utils pieces ogpu
  used, byte-identical output, MIT attribution kept. Geometry builds its own vertex/index
  buffers.
- **`validate:shaders`** understands `// validate-prepend: <file>` (Mesh shaders name
  `src/core/engine.wgsl`), hoisting `enable` / `requires` / `diagnostic` above the prepended code.

### Changed

- **`new Mesh({ label, geometry, shader, state, bindGroups, renderOrder, frustumCulled,
manualRender })`** — no `gpu`, no `pipeline`, no per-mesh GPU objects. `geometry`, `shader`,
  `state` and `bindGroups` are all swappable (bind groups belong to their shader);
  `bindGroups[1]` must be empty, and empty slots get the renderer's shared empty group.
- **`state`** — a plain object, frozen on assignment (its `blending` too); replace it, don't
  mutate it. `transparent`, `depthWrite`, `depthTest`, `depthCompare`, `depthBias`,
  `depthBiasSlopeScale`, `depthBiasClamp`, `cullMode`, `frontFace`, `topology`, `blending`,
  `writeMask`. Defaults match the old RenderPipeline; an explicit `undefined` keeps the default.
- **`RenderPipeline`** is for fullscreen passes and other non-Mesh draws only: no engine block,
  a fully reflected layout, nothing dynamic. `blit` binds group(0) without the dummy `[0]`
  offset.
- **Shaders** — the ten standard fields leave every `Uniforms` struct; shaders read `camera.*`
  and `object.*`. computefrustumculling's field shader, the one that used `@group(1)` for its own
  storage buffers, moved them to `@group(2)`.
- **`pbr.wgsl`** has no `uniforms` block any more, so its group(0) starts at binding 1 — drop the
  binding-0 entry from hand-built bind groups.
- **`GLTFLoader`** builds one Shader (`loader.shader`; `loader.pipelines` is gone) and a
  UniformBuffer per material; its `targets` / `sampleCount` options are gone (formats come from
  the pass). `getSkinnedMesh` binds group(0) by WGSL name.
- **`GaussianSplat`** extends the new Mesh and keeps `uCount` in its own UniformBuffer.
- **Per-draw upload** — every draw takes one 256 B object slice plus one 256 B camera slice per
  pass. hellowebgpu: 512 → 341 B per draw (1536 → 1024 B per frame). highmeshcount, whose
  old struct already padded to 256 B: unchanged at 256 B per drawn mesh.
- **`render()` CPU time** (highmeshcount, Apple M1 Pro, headless Chromium, best of 7 runs × 3 page loads): static
  scene 0.59 → 0.51 ms at 1000 meshes (~600 drawn) and 11.4 → 7.8 ms at 10000 (~5750 drawn);
  every mesh moving every frame 10.9 → 8.6 ms at 10000, but 0.62 → 0.68 ms at 1000. Likely
  cause (not profiled): a moved mesh now always computes the `objectMatrix` inverse, which
  0.7–0.8 skipped when the shader didn't declare it (highmeshcount's didn't).

### Removed

- **`webgpu-utils`** (dependency, imports, docs, the `webgpu-utils-lookup` skill).
- `mesh.uniforms`, `mesh.uniformResource`, `mesh.structSize`, `mesh.modelViewMatrix`,
  `mesh.pipeline`, bind-group factory functions, `RenderPipeline.hasDynamicUniform`.

### Migration

1. WGSL: delete `projectionMatrix`, `viewMatrix`, `modelMatrix`, `modelViewMatrix`,
   `objectMatrix`, `normalMatrix`, `cameraPosition`, `cameraQuaternion`, `resolution` and `time`
   from your `Uniforms` struct (delete the struct and its binding if nothing is left) and read
   `camera.<field>` / `object.<field>` instead. Add
   `// validate-prepend: <path>/src/core/engine.wgsl` for `validate:shaders`. Move any own
   `@group(1)` bindings to group 2.
2. JS: `new RenderPipeline(gpu, { code, vertexBuffers, targets, sampleCount, cullMode, … })` +
   `new Mesh(gpu, { pipeline, geometry, bindGroups: (uniformResource) => […] })` becomes
   `const shader = new Shader(gpu, { code, constants })`,
   `const uniforms = new UniformBuffer(gpu, shader.uniforms, { … })`,
   `new Mesh({ geometry, shader, state: { cullMode, … }, bindGroups: [shader.bindGroup(0, { uniforms, … })] })`.
   Drop `targets` / `sampleCount` / `vertexBuffers` / depth formats.
3. `mesh.uniforms.set(…)` → `uniforms.set(…)`; `gui.uniform(mesh, …)` → `gui.uniform(uniforms, …)`.
   A mesh drawn several times in one submit with different values needs one UniformBuffer +
   bind group per view.
4. A pass that draws a mesh with another shader (shadow casters): a second Mesh sharing the
   geometry, or swap `mesh.shader` and `mesh.bindGroups` together.
5. Fullscreen / direct draws on a RenderPipeline: `pass.setBindGroup(0, group)` with no offsets.
6. `import { makeStructuredView } from 'webgpu-utils'` → `from 'ogpu'`; `primitives` →
   `@core/primitives/vertices.js`; `generateMipmap(device, tex)` → `generateMipmap(gpu, tex)`
   from `@utils/mipmap.js`.
7. After a device loss, rebuild your Shaders (and their bind groups) in a
   `deviceRestoredHandlers` callback; the renderer rebuilds its engine group and pipeline cache.

## 0.8.0

Less per-frame work: skinning and transforms now redo only what changed, ported from dgpu.

### Changed

- **Skinning premultiplies bind inverses on the CPU** — `Skin.updateBones()` uploads final skin
  matrices (root-relative pose × bind inverse), so `skin.wgsl` is a plain weighted sum instead of
  four mat4 × mat4 per vertex. Bind inverses live on the CPU as `skin.inverseBindMatrices` (glTF
  `inverseBindMatrices` when the rig ships them, else FK-derived). Output is identical to float
  noise (max 3e-7 relative across every vertex of both example rigs).
- **Idle skins skip the GPU** — `updateBones()` returns `false` and skips the upload when the
  matrices are unchanged, and `update()` dispatches only after an upload.
  `update(dt, encoder)` records into a caller's encoder when one is passed.
- **Transforms recompose only when TRS changes** — `Transform.updateMatrix` caches position,
  quaternion and scale, so static subtrees no longer recompute their world matrices every frame.
  `Camera.updateMatrixWorld(force)` forwards `force`.

### Breaking

- `skin.invBoneMatrixBuffer` and binding 4 of the skinning bind group are removed;
  `Skin.updateBones()` returns a boolean.
- A direct write to `node.matrix` on an auto-updating node now persists until its TRS next
  changes. A `matrixAutoUpdate = false` node whose `matrix` is rewritten must set
  `worldMatrixNeedsUpdate = true`.

## 0.7.0

Gaussian splatting, and a cheaper per-draw uniform path brought over from dgpu.

### Added

- **`GaussianSplat` + `loadSplat`** (`@modules/gsplat`, exported from `ogpu`) — EWA
  splat rendering with a depth sort that runs as a GPU radix or bitonic sort, a CPU
  counting sort in a worker, or a radix sort time-sliced across frames. Loads `.ply`,
  `.splat`, `.spz` (v1–3) and `.sog`. `destroy()` releases everything it owns. No
  example ships yet.
- **`Quat.setFromUnitVectors(from, to)`** — shortest-arc rotation, antiparallel-safe.
- **`blit({ depthView })`** — optional depth attachment for fullscreen pipelines that
  write `frag_depth`.

### Changed

- **One uniform upload per `render()`** — meshes copy their uniforms into a CPU mirror
  of the per-draw buffer, and `Renderer.render` uploads them in a single `writeBuffer`
  after the pass instead of one per mesh. A `mesh.draw()` issued outside `render()`
  must call `renderer.perDraw.flush()` before submitting; `update()` warns once if it
  finds unflushed slices.
- **Derived matrices only when declared** — `modelViewMatrix`, `normalMatrix` and
  `objectMatrix` (a full inverse) are computed only for shaders whose `Uniforms` struct
  reads them.
- **`ComputeShader.dispatch` is synchronous** — it never awaited anything; being
  `async` only turned throws into unhandled rejections.

### Fixed

- **Per-draw overflow no longer breaks the pass** — a draw that doesn't fit is now
  skipped (and reported once per frame). It used to bind an offset past the end of the
  buffer, which invalidates the whole render pass.
- **Opaque/transparent/UI sort** — the final tie-break compared a node `id` that doesn't
  exist; removed. Ties keep scene-traversal order.
- **`createBrdfLUT` fallback** — the `rgba16float` patch now replaces the exact
  storage-texture token instead of the first `rg16float` anywhere in the source.
- **`validate:shaders`** rejects Homebrew's unrelated `naga` (a Snake game) and falls
  back to `~/.cargo/bin/naga`.

## 0.6.1

Skill and agent-guidance fixes: the scaffolding skills emit code that matches the
per-draw uniform model again, and agent docs no longer contradict the repo.

### Fixed

- **Scaffolded apps failed `createBindGroup`** — the `scaffold-app` template (and
  the wiring snippets in `scaffold-shader`, `pbr-shading` and `shadow-mapping`)
  still bound the mesh's group-0 uniform as `{ buffer: uniformBuffer }`, a
  pre-`PerDrawBuffer` shape. The `bindGroups` factory receives a
  `{buffer, offset, size}` slice, so wrapping it again nested an object where a
  `GPUBuffer` belongs. All of them now bind `uniformResource` verbatim, and the
  stale `mesh.uniformBuffer` references are gone.
- **`scaffold-app` described the wrong `src/main.js`** — it now adds a `views` map
  entry and an `@examples/` import instead of a `switch (view)` case and a
  `./examples/` import.

### Changed

- **Agent docs corrected where the repo contradicted them:** gallery rows live in
  `items` (not `links`); KTX loading is not a gap (`KTXTexture` exists);
  `ComputeShader` only allocates its timestamp query set when `timestamp-query` is
  present; hot reload covers every `*.wgsl?raw` import, not just `src/`; the
  removed `pbrprev.wgsl` is no longer mentioned; the BRDF LUT is called out as the
  `rg16float` exception to the `rgba16float` IBL textures; "used to / no longer"
  history phrasing dropped in favour of current facts.
- **Skill templates follow the repo conventions** — vertex entry parameter named
  `in`, kebab-case labels.
- **Dependency bumps** — `postcss` 8.5.25, `js-yaml` 4.3.1, plus
  `brace-expansion` and `nanoid` patched for advisories.

## 0.6.0

A cheaper BRDF integration LUT, an analytic env-BRDF alternative to sampling it,
and a leaner agent-guidance set.

### Added

- **`Material.useBrdfApprox`** (`1` = on) in `pbr.wgsl` — swaps the `tBrdf` LUT
  sample for Karis' analytic environment-BRDF fit from "Physically Based Shading
  on Mobile", trading one texture fetch for a few ALU ops (worth it on tile-based
  GPUs; slightly off at grazing angles). It's a runtime uniform, not an override
  constant, so it toggles without a pipeline rebuild — the LUT still has to be
  bound either way. Wired to a `brdf-approx` checkbox in the `?src=pbrshader`
  example.

### Changed

- **The split-sum BRDF LUT is stored as `rg16float`**, not `rgba16float` — the
  shader only ever wrote and read two channels, so this halves the texture for
  identical output. `rg16float` as a storage binding is gated behind the
  `texture-formats-tier1` feature, so `createBrdfLUT` feature-detects it and falls
  back to `rgba16float` (patching the format into the compute source) on adapters
  without it. `pbr.wgsl` reads `.xy` either way.
- **`AGENTS.md` and the nested `CLAUDE.md` files were rightsized** for the Claude
  5 generation's context rules: procedural scaffolding and file-system-derivable
  material dropped, cross-file duplication collapsed to a single owner, tokens
  kept on the non-obvious gotchas. `AGENTS.md` went from 139 lines to 73 with no
  loss of engine-specific guidance.

## 0.5.0

Multi-canvas rendering — one device and one frame loop driving any number of canvases.

### Added

- **`Renderer.setContext(canvas)`** — points the **next** `render()` at another
  canvas; `render()` hands the default canvas back on its way out, so a binding
  lasts exactly one render (`setContext(null)` restores immediately). Each extra
  canvas is configured on first bind and carries its own depth texture, parked on
  the context object itself — `getContext('webgpu')` returns the same object per
  canvas, so the context doubles as the per-canvas record, and a device loss
  reconfigures it on the next bind. Extra canvases are **not** observed: set
  `canvas.width/height` yourself (the renderer only watches its own).
- **`Renderer.contextFor(canvas)`** — the same lazy configure **without** binding.
  Hand `blit` a `contextFor(c).getCurrentTexture().createView()` as its
  `targetView` to land composited output on another canvas; the pass pipeline's
  `targets[0].format` must be the canvas format, which every canvas here shares.

- **`?src=multicanvas` example** — eight primitives (box, sphere, torus,
  cylinder, cone, disc, ring, plane), one per canvas, in a scrollable 2×2 CSS
  grid. Backing stores follow the CSS-laid-out boxes via a `ResizeObserver`, an
  `IntersectionObserver` skips cells scrolled out of view, the page canvas is
  reused as the first cell, and every cell records into one command encoder —
  one submit per frame for the whole grid.

### Changed

- **The swapchain depth texture is sized against the bound canvas**
  (`this.gpu.canvas`) instead of `this.width`/`this.height`, which track the
  default canvas only.
- **`Renderer.render` reads as flow, not attachment plumbing.** Descriptor
  building moved into `_targetPassDescriptor` (RenderTarget/MRT, MSAA resolve,
  optional depth) and `_canvasPassDescriptor` (bound canvas + engine depth); the
  body is wrapped in the `try/finally` that enforces the one-render binding,
  including on its early returns (no device / not ready / paused).

## 0.4.0

WGSL validation tooling, and the `ThreeDF` primitive removed.

### Added

- **`naga-setup` skill** (`.claude/skills/naga-setup/`) — installs WGSL validation
  into a repo: the `PostToolUse` hook that runs `naga` on every `.wgsl` an agent
  writes, the batch `scripts/validate-shaders.mjs`, and the `naga`/`jq` toolchain
  they need. Also covers the fresh-clone case, where the hook arrives with the
  repo but the `naga` binary doesn't — leaving a hook that fires and silently does
  nothing.

### Changed

- **`npm run validate:shaders` now walks the whole repo, not just `src/`.** It was
  checking 7 of 44 shaders; the other 37 live in `examples/` and had never been
  batch-validated. Generated and vendored directories are skipped via a `SKIP` set.

### Removed

- **`ThreeDF` primitive.** The 3D-"F" orientation-test geometry (a thin wrap of
  webgpu-utils' `create3DFVertices`) is gone, along with its barrel export and its
  slot in the `primitives` example. webgpu-utils still ships the function if you
  want it back: `new Geometry(gpu, { data: primitives.create3DFVertices() })`.

## 0.3.0

Fullscreen/blit pass system (ported from dgpu), a feedback-trails example, and `GPUEnums`.

### Added

- **Shared fullscreen geometries + `blit` util.** `Renderer` exposes `gpu.TRIANGLE`
  (a `FullscreenTriangle`, the default) and `gpu.QUAD` (a `Quad`, for exact
  4-corner interpolation — e.g. frustum-ray depth→world reconstruction). New
  `blit(encoder, { pipeline, geometry, targetView, bindGroup, clear, label })`
  (`@utils/RenderUtils`, barrel-exported) records a color-only fullscreen pass; it
  takes the `RenderPipeline` wrapper and reads `pipeline.hasDynamicUniform` to
  decide whether group(0) needs the per-draw dynamic offset — a pass with no
  uniform binds only sampler+texture.
- **Feedback Trails example** (`?example=feedback`) — motion-trail feedback built
  on `blit`: a falling-leaves scene renders to an offscreen target, a ping-pong
  pair of accumulation textures blends it over the decayed previous frame, and a
  present blit shows the result.
- **`GPUEnums`** — frozen named-constant tables for the WebGPU string enums
  (`TextureFormat.RGBA16FLOAT`, `AlphaMode.PREMULTIPLIED`, …); string literals
  migrated to enum references across the engine and examples.
- **`RenderPipeline.hasDynamicUniform`** — true iff reflection found a used
  uniform buffer at group(0)/binding(0).

### Changed

- The `rendertotexture` example's display pass now draws the shared `gpu.TRIANGLE`
  through `blit` instead of a `FullscreenTriangle` mesh.

## 0.2.0

Port of the dgpu core audit outcome (parity-reviewed against dgpu as reference).

### Breaking

- **Per-mesh uniform buffers replaced by one renderer-owned `PerDrawBuffer`
  (dynamic offsets).** Every `Mesh.draw` allocates an aligned slice of a shared
  uniform buffer and binds group(0) with a dynamic offset — a mesh can now repeat
  across passes inside one chained-`encoder` submit (shadow + main in one command
  buffer) without uniforms stomping each other. `Mesh` no longer owns
  `uniformBuffer`; it exposes `uniformResource` (`{buffer, offset, size}`), and
  the `bindGroups` factory receives that descriptor instead of a `GPUBuffer`:
  bind it verbatim — `{ binding: 0, resource: uniformResource }`. All examples
  and `GLTFLoader` are migrated. The buffer's `pointer` resets each frame; size
  via the new `Renderer` option `perDrawSize` (default 1 MiB), overflow logs
  loudly. `group(0)/binding(0)` is marked `hasDynamicOffset` on every
  `RenderPipeline` — non-Mesh direct draws must pass `pass.setBindGroup(0, bg,
[0])`; shaders that declare but never read `uniforms` are handled via
  `RenderPipeline.hasDynamicUniform`.
- **`Renderer` `stencil` constructor option removed** — it was stored and never
  read.
- **`Geometry` without `data` now throws** with a clear message instead of
  warning and then crashing inside webgpu-utils.

### Fixed

- **Canvas transparency never worked** — the context was configured with a
  misspelled `alphamode` key (silently ignored). Now `alphaMode:
'premultiplied'|'opaque'`.
- **`ComputeShader` crashed on devices without `timestamp-query`** — timestamp
  query-set creation throws per spec; all timestamp resources are now
  feature-gated and `timing: true` degrades to a no-op (also skipped for
  external passes, which never receive timestamp writes).
- **`RenderTarget` silently flattened 3D/array/cube targets** — the
  constructor's own `onResize` wiped `depth`/`dimension`; both are now
  preserved through every resize.
- **`Geometry.destroy()` leaked index buffers** (webgpu-utils returns
  `indexBuffer` separately from `buffers`).
- **Orthographic cameras swallowed `0` extents** (`left: 0` became `-1` via
  `||`); presence-based type detection and `??` defaults.
- **Wrong-sized swapchain depth texture was never recreated** — the resize
  mismatch branch was dead code.
- **Tab-switch delta spike** — resuming after the page was hidden delivered the
  entire hidden duration as one `deltaTime`; `pause()` now actually stops the
  clock and callbacks, and resume starts with a zero-delta frame.
- **`RenderPipeline` mutated caller-owned `targets` descriptors** when applying
  blend state (shared arrays leaked blending into opaque pipelines); partial
  `blending` without `alpha` now gets the engine default instead of failing
  pipeline creation.
- **`Skin` replaced bone `position`/`quaternion`/`scale` instances**, orphaning
  the `Transform` rotation-sync hooks; bind poses are applied in place.
- **2D-array texture mip uploads shrank the layer count per mip** (only 3D
  depth shrinks); upper mips of higher layers were never written.
- **`cameraQuaternion` uniform was the camera's local rotation** — now
  world-space via the new `Camera.worldQuaternion`.
- **`resolution` uniform was always canvas-sized** — draws into a
  `RenderTarget` now receive the target's dimensions.
- **`Camera.getFrustumSize` returned half extents** (missing ×2).
- **A superseded device's late `lost` event could re-init over a healthy
  replacement**; device-loss recovery failures now log an honest
  recovery-specific error instead of the boot-time message.
- **Instanced attribute shader locations could collide** when vertex data spans
  multiple buffer layouts — locations now derive from all layouts.

### Changed

- `Mesh.draw` always calls `setPipeline` — the redundant-bind skip cache
  desynced when external code set a pipeline on a shared pass.
- `gui.uniform(target, key)` requires only `.uniforms` + `.gpu`;
  `.uniformBuffer` is optional (passes with private buffers keep immediate
  writes; meshes upload on next draw).
- Texture and depth views are cached per texture generation instead of being
  recreated every frame (invalidated through destroy/resize/device-restore).

## 0.1.3

### Changed

- **`webgpu-spec-lookup` skill — W3C spec lookups now run against a cached,
  preprocessed local copy instead of a `WebFetch` per question.** A new
  `update_spec.py` downloads `https://www.w3.org/TR/webgpu/` at most once per day
  (re-fetching only when the cached copy's date differs from today), strips it to
  ~628 KB of greppable text (from 4.5 MB of HTML), and prefixes every heading with
  its `[#anchor]` so a grep hit traces straight back to a spec section.

    **Benefits:** spec answers go from a slow, lossy whole-page fetch to a near-instant
    local `grep` — exact identifiers and limit values (`GPUFeatureName`,
    `GPUSupportedLimits`, default limits) come back verbatim instead of summarized, and
    repeat lookups in a session reuse the same-day cache. Chrome "What's New" lookups
    still use `WebFetch`. The downloaded cache (`webgpu-spec.txt`) is gitignored.
