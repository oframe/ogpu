import { Box, Camera, Cone, GUI, Mesh, Orbit, Quad, Renderer, RenderPipeline, Shader, Sphere, Torus, Transform, UniformBuffer, blit } from 'ogpu';

import sceneCode from './scene.wgsl?raw';
import stencilViewCode from './stencilview.wgsl?raw';

// Four worlds in the same place, one behind each side of an open cube. Each window
// writes its reference into the stencil buffer (colour writes off); each world
// draws only where the stencil equals its reference. One render(), ordered by
// renderOrder: frame, then the masks, then the worlds.
const WORLDS = [
    { room: [0.95, 0.55, 0.3], object: [1.0, 0.9, 0.55], shape: 'torus' },
    { room: [0.25, 0.7, 0.75], object: [0.9, 0.97, 1.0], shape: 'spheres' },
    { room: [0.6, 0.4, 0.9], object: [1.0, 0.65, 0.9], shape: 'cone' },
    { room: [0.5, 0.8, 0.35], object: [0.97, 1.0, 0.75], shape: 'box' },
];

// a mask: depth-tested against the frame, writes only stencil
const MASK = Object.freeze({
    writeMask: 0,
    depthWrite: false,
    stencilFront: { compare: 'always', passOp: 'replace' },
});
// a world: drawn where the stencil equals its mesh.stencilRef
const INSIDE = Object.freeze({ stencilFront: { compare: 'equal' } });
const INSIDE_ROOM = Object.freeze({ ...INSIDE, cullMode: 'front' });
const ROOM = Object.freeze({ cullMode: 'front' });
const PLAIN = Object.freeze({});

const VIEWS = { scene: 'scene', 'stencil buffer': 'stencil' };

export class Stencil {
    constructor() {
        this.init();
    }

    async init() {
        const canvas = document.getElementById('web-gpu-canvas');
        // the canvas depth texture as depth24plus-stencil8
        this.renderer = new Renderer({ canvas, stencil: true });
        await this.renderer.ready;
        this.gpu = this.renderer.gpu;
        this.renderer.setClearColor({ r: 0.07, g: 0.07, b: 0.08 });

        this.camera = new Camera({ aspect: canvas.width / canvas.height, fov: 40 });
        this.camera.position.set(3.2, 1.6, 4.2);
        this.camera.lookAt([0, 0, 0]);
        this.orbit = new Orbit(this.camera, { element: this.gpu.canvas });

        this.shader = new Shader(this.gpu, { label: 'stencil-scene', code: sceneCode });
        this.scene = new Transform();
        this.cube = new Transform();
        this.cube.setParent(this.scene);

        this.buildFrame();
        this.buildWindows();
        this.buildWorlds();
        this.buildStencilView();

        this.params = { stencil: true, spin: 0.3, view: 'scene' };
        this.gui = new GUI({ title: 'stencil' });
        this.gui.add(this.params, 'stencil').on('change', () => this.applyStencil());
        this.gui.add(this.params, 'spin', { min: 0, max: 2, step: 0.01 });
        this.gui.add(this.params, 'view', { options: VIEWS });

        this.renderer.addResizeHandler(this.handleResize);
        this.handleResize();
        this.renderer.add(this.update);
    }

    mesh(label, geometry, color, { state = PLAIN, renderOrder = 0, stencilRef = 0 } = {}) {
        const uniforms = new UniformBuffer(this.gpu, this.shader.uniforms, {
            uColor: [...color, 1],
        });
        return new Mesh({
            label,
            geometry,
            shader: this.shader,
            state,
            renderOrder,
            stencilRef,
            bindGroups: [this.shader.bindGroupLayout(0).createBindGroup({ uniforms })],
        });
    }

    // twelve beams and a lid and floor; drawn first so they occlude the masks
    buildFrame() {
        const box = new Box(this.gpu, { size: 1 });
        const t = 0.07;
        const beam = (pos, size) => {
            const m = this.mesh('stencil-frame', box, [0.88, 0.87, 0.84], { renderOrder: -2 });
            m.position.set(...pos);
            m.scale.set(...size);
            m.setParent(this.cube);
        };
        for (const a of [-1, 1]) {
            for (const b of [-1, 1]) {
                beam([0, a, b], [2 + t, t, t]);
                beam([a, 0, b], [t, 2 + t, t]);
                beam([a, b, 0], [t, t, 2 + t]);
            }
        }
        beam([0, 1, 0], [2, t * 0.5, 2]);
        beam([0, -1, 0], [2, t * 0.5, 2]);
    }

    // one quad per side, facing out: only the windows facing the camera write
    buildWindows() {
        const quad = new Quad(this.gpu, { size: 2 });
        this.windows = WORLDS.map((_, i) => {
            const m = this.mesh('stencil-window', quad, [1, 1, 1], {
                state: MASK,
                renderOrder: -1,
                stencilRef: i + 1,
            });
            const angle = (i * Math.PI) / 2;
            m.rotation.y = angle;
            m.position.set(Math.sin(angle), 0, Math.cos(angle));
            m.setParent(this.cube);
            return m;
        });
    }

    // a room (an inside-out box) and an object per world, all centred in the cube
    buildWorlds() {
        const geometries = {
            torus: new Torus(this.gpu, { radius: 0.42, thickness: 0.14, radialSubdivisions: 64 }),
            spheres: new Sphere(this.gpu, { radius: 0.2, subdivisionsAxis: 32 }),
            cone: new Cone(this.gpu, { bottomRadius: 0.4, height: 0.8, radialSubdivisions: 48 }),
            box: new Box(this.gpu, { size: 0.6 }),
        };
        const roomBox = new Box(this.gpu, { size: 1.96 });
        this.worlds = WORLDS.map((w, i) => {
            const ref = i + 1;
            const room = this.mesh('stencil-room', roomBox, w.room, {
                state: INSIDE_ROOM,
                stencilRef: ref,
            });
            room.setParent(this.cube);
            const pivot = new Transform();
            pivot.setParent(this.cube);
            const parts = [room];
            const offsets =
                w.shape === 'spheres'
                    ? [
                          [0.35, 0, 0],
                          [-0.35, 0, 0],
                          [0, 0.35, 0],
                          [0, -0.35, 0],
                      ]
                    : [[0, 0, 0]];
            for (const o of offsets) {
                const m = this.mesh(`stencil-${w.shape}`, geometries[w.shape], w.object, {
                    state: INSIDE,
                    stencilRef: ref,
                });
                m.position.set(...o);
                m.setParent(pivot);
                parts.push(m);
            }
            return { pivot, room, parts, axis: i };
        });
    }

    // stencil off: every world draws everywhere and the masks go, the overlap shows
    applyStencil() {
        const on = this.params.stencil;
        for (const w of this.windows) w.visible = on;
        this.worlds.forEach(({ room, parts }, i) => {
            for (const m of parts) {
                m.state = on ? (m === room ? INSIDE_ROOM : INSIDE) : m === room ? ROOM : PLAIN;
            }
            // off: the rooms nest instead of z-fighting, so the overlap reads
            const k = on ? 1 : 1 - 0.04 * i;
            room.scale.set(k, k, k);
        });
    }

    buildStencilView() {
        this.stencilPipeline = new RenderPipeline(this.gpu, {
            label: 'stencil-view',
            code: stencilViewCode,
            vertexBuffers: this.gpu.TRIANGLE.bufferLayouts,
            cullMode: 'none',
            depthStencil: false,
        });
    }

    // the canvas depth texture is remade on resize: rebuild the view with it
    stencilBindGroup() {
        const tex = this.renderer.depthTexture;
        if (this._stencilTex !== tex) {
            this._stencilTex = tex;
            this._stencilBindGroup = this.stencilPipeline.bindGroupLayout(0).createBindGroup({
                tStencil: tex.createView({ aspect: 'stencil-only' }),
            });
        }
        return this._stencilBindGroup;
    }

    update = ({ time, deltaTime }) => {
        this.orbit.update();
        this.cube.rotation.y += deltaTime * this.params.spin * 0.5;
        this.worlds.forEach(({ pivot, axis }) => {
            pivot.rotation.x = time * (0.4 + 0.15 * axis);
            pivot.rotation.y = time * (0.7 - 0.1 * axis);
        });

        this.renderer.render({ scene: this.scene, camera: this.camera });

        if (this.params.view === 'stencil') {
            const encoder = this.gpu.device.createCommandEncoder({ label: 'stencil-view' });
            blit(encoder, {
                pipeline: this.stencilPipeline,
                geometry: this.gpu.TRIANGLE,
                targetView: this.gpu.getCurrentTexture().createView(),
                bindGroup: this.stencilBindGroup(),
                label: 'stencil-view-pass',
            });
            this.gpu.device.queue.submit([encoder.finish()]);
        }
    };

    handleResize = () => {
        this.camera.aspect = this.renderer.canvas.width / this.renderer.canvas.height;
        this.camera.updateProjectionMatrix();
    };
}
