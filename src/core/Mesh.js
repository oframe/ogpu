import { Transform } from './Transform';
import { Mat3, Mat4 } from '@math';
import { ENGINE_GROUP, TIME_GROUP, NEEDS_NORMAL, NEEDS_OBJECT } from './Shader.js';

const NO_STATE = Object.freeze({});
const _offsets = [0, 0]; // group(1) dynamic offsets: camera slot, object slot

// Renderable node: geometry + Shader + plain `state` + bind groups. Holds no GPU
// objects of its own — the renderer derives the GPURenderPipeline from
// (shader, state, geometry layout, pass formats) and binds its engine groups:
// group(1) (camera + object slots of the shared PerDrawBuffer) and group(3)
// (time, once per pass). `geometry`,
// `shader`, `state` and `bindGroups` are all swappable; bind groups belong to
// the shader, so a new shader needs new bind groups.
export class Mesh extends Transform {
    constructor({ label = 'mesh', geometry, shader, state = NO_STATE, bindGroups = [], manualRender = false, renderOrder = 0, frustumCulled = true, stencilRef = 0, ...rest } = {}) {
        super();

        if (rest.device) {
            throw new Error(`[mesh] Mesh takes no gpu: new Mesh({ geometry, shader, state, bindGroups }) (ogpu 0.9)`);
        }

        this.label = label;
        this.visible = true;
        this.manualRender = manualRender;
        this.renderOrder = renderOrder;
        this.frustumCulled = frustumCulled;
        this.stencilRef = stencilRef;
        this.beforeRenderCallbacks = new Set();
        this.afterRenderCallbacks = new Set();

        if (!geometry) throw new Error(`[mesh ${label}] no geometry provided`);
        if (!shader) throw new Error(`[mesh ${label}] no shader provided`);

        this.geometry = geometry;
        this.shader = shader;
        this.state = state;
        this.bindGroups = bindGroups;
        // PerDrawBuffer's slot record, set on first draw; declared here so the field
        // isn't added later (measured: recorded 10k static/orbit render() CPU +17–26% without)
        this._perDrawSlot = null;

        // depend on worldMatrix only — recomputed when Transform.worldVersion moves,
        // and only the ones the shader reads (Shader.needs); updateDerived() makes
        // both current for CPU readers
        this.normalMatrix = new Mat3();
        this.objectMatrix = new Mat4();
        this._derivedVersion = -1;
        this._derivedMask = 0;
    }

    // The reference state.stencilFront/stencilBack compare against and 'replace'
    // writes; set per draw (setStencilReference), so changing it builds nothing.
    // Every WebGPU stencil format is 8-bit: above 255 only the low 8 bits count
    // (256 acts as 0), so keep those and say so. Negative or non-finite would make
    // setStencilReference throw mid-pass (EnforceRange): throw here instead.
    get stencilRef() {
        return this._stencilRef;
    }

    set stencilRef(ref) {
        if (!Number.isFinite(ref) || ref < 0) {
            throw new Error(`[mesh ${this.label}] stencilRef must be a non-negative number (0..255: the stencil is 8-bit), got ${ref}`);
        }
        let r = Math.trunc(ref);
        if (r > 0xff) {
            if (!this._stencilRefWarned) {
                this._stencilRefWarned = true;
                console.warn(`[mesh ${this.label}] stencilRef ${ref} is beyond the 8-bit stencil — only the low 8 bits count: using ${r & 0xff}`);
            }
            r &= 0xff;
        }
        this._stencilRef = r;
    }

    get state() {
        return this._state;
    }

    // frozen: the pipeline registry compares states by identity, so a mutation would
    // be silently ignored — replace the object instead
    set state(state) {
        if (!state) state = NO_STATE;
        if (state.blending) deepFreeze(state.blending);
        if (state.stencilFront) deepFreeze(state.stencilFront);
        if (state.stencilBack) deepFreeze(state.stencilBack);
        this._stencil = !!(state.stencilFront || state.stencilBack);
        this._state = Object.freeze(state);
    }

    get bindGroups() {
        return this._bindGroups;
    }

    set bindGroups(groups) {
        if (groups[ENGINE_GROUP] || groups[TIME_GROUP]) {
            throw new Error(`[mesh ${this.label}] bindGroups[1] and bindGroups[3] must be empty — groups 1 and 3 are the engine's`);
        }
        this._bindGroups = groups;
    }

    // Frees the mesh's engine slot (it holds no GPU objects). A destroyed mesh
    // that draws again takes a new slot. Dropping a mesh without destroy() frees
    // the slot when it's garbage collected.
    destroy() {
        this._perDrawSlot?.owner?.release(this);
    }

    onBeforeRender(f) {
        this.beforeRenderCallbacks.add(f);
        return this;
    }

    onAfterRender(f) {
        this.afterRenderCallbacks.add(f);
        return this;
    }

    updateDerived(needs = NEEDS_NORMAL | NEEDS_OBJECT) {
        if (this._derivedVersion !== this.worldVersion) {
            this._derivedVersion = this.worldVersion;
            this._derivedMask = 0;
        }
        const missing = needs & ~this._derivedMask;
        if (!missing) return;
        if (missing & NEEDS_NORMAL) this.normalMatrix.fromNormalMatrix(this.worldMatrix);
        if (missing & NEEDS_OBJECT) this.objectMatrix.copy(this.worldMatrix).invert();
        this._derivedMask |= missing;
    }

    // called by Renderer.render for every queued mesh, inside its pass. `bound`
    // (optional) skips state the encoder already has.
    draw({ pass, passInfo, renderer, camera, cameraOffset, bound }) {
        this.beforeRenderCallbacks.forEach((cb) => cb && cb({ mesh: this, camera }));

        const pipeline = renderer.pipelines.get(this, passInfo);
        if (!pipeline) return; // reported by the registry
        // this mesh's fixed slot, rewritten only if it moved; Renderer.render
        // uploads the dirty slots after the pass
        const objectOffset = renderer.perDraw.writeObject(this);

        if (!bound || bound.pipeline !== pipeline) {
            pass.setPipeline(pipeline);
            if (bound) bound.pipeline = pipeline;
        }
        const groups = this._bindGroups;
        setBindGroup(pass, bound, 0, groups[0] ?? renderer.emptyBindGroup);
        // a pass starts at reference 0; bundle encoders have no setStencilReference
        if (this._stencil) {
            const ref = this._stencilRef;
            if (!bound) pass.setStencilReference?.(ref);
            else if (bound.stencilRef !== ref) {
                pass.setStencilReference(ref);
                bound.stencilRef = ref;
            }
        }
        _offsets[0] = cameraOffset;
        _offsets[1] = objectOffset;
        // after writeObject: it may grow the buffer (new bind group)
        pass.setBindGroup(ENGINE_GROUP, renderer.engineBindGroup, _offsets);
        // group(3) and the empty group 2 are bound once per pass (bindPassGroups);
        // a draw only swaps group 2 when it differs
        const g2 = groups[2] ?? renderer.emptyBindGroup;
        if (!bound) {
            pass.setBindGroup(2, g2);
            pass.setBindGroup(TIME_GROUP, renderer.timeBindGroup);
        } else if (bound.g2 !== g2) {
            // a `bound` nobody seeded (fresh or reset): group(3) isn't bound yet either
            if (bound.g2 === null) pass.setBindGroup(TIME_GROUP, renderer.timeBindGroup);
            pass.setBindGroup(2, g2);
            bound.g2 = g2;
        }

        drawGeometry(pass, this.geometry, bound);

        this.afterRenderCallbacks.forEach((cb) => cb && cb({ mesh: this, camera }));
    }
}

function deepFreeze(o) {
    for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v);
    return Object.freeze(o);
}

// What a pass or bundle encoder already has bound, so draws skip repeated
// pipelines, bind groups and buffers. reset() whenever anything else touches the
// encoder — executeBundles clears a pass's state.
export class BoundState {
    constructor() {
        this.groups = [];
        this.vertex = [];
        this.reset();
    }

    reset() {
        this.pipeline = null;
        this.g2 = null; // group 2, tracked apart: bindPassGroups seeds it
        this.groups.length = 0;
        this.vertex.length = 0;
        this.index = null;
        this.indexFormat = null;
        // executeBundles keeps it; reset() at a pass start matches the pass's 0
        this.stencilRef = 0;
        return this;
    }
}

// Pass start (and after executeBundles, which clears a pass's state): bind the
// engine's group(3) and the empty group 2, and seed `bound` to match. Draws
// then never touch group 3 and compare group 2 once.
export function bindPassGroups(pass, renderer, bound) {
    pass.setBindGroup(TIME_GROUP, renderer.timeBindGroup);
    pass.setBindGroup(2, renderer.emptyBindGroup);
    bound.g2 = renderer.emptyBindGroup;
}

function setBindGroup(pass, bound, index, group) {
    if (bound) {
        if (bound.groups[index] === group) return;
        bound.groups[index] = group;
    }
    pass.setBindGroup(index, group);
}

function setVertexBuffer(pass, bound, slot, buffer) {
    if (bound) {
        if (bound.vertex[slot] === buffer) return;
        bound.vertex[slot] = buffer;
    }
    pass.setVertexBuffer(slot, buffer);
}

// vertex/instance/index binding + the draw call (indexed, indirect or plain);
// `bound` (a BoundState) skips buffers already set
export function drawGeometry(pass, geometry, bound) {
    const verts = geometry.nonInstancedVerts;
    const vertexBuffers = verts.buffers;
    for (let i = 0; i < vertexBuffers.length; i++) setVertexBuffer(pass, bound, i, vertexBuffers[i]);

    const instanced = geometry.hasInstancedAttributes;
    if (instanced) {
        const instanceBuffers = geometry.instancedVerts.buffers;
        for (let i = 0; i < instanceBuffers.length; i++) {
            setVertexBuffer(pass, bound, vertexBuffers.length + i, instanceBuffers[i]);
        }
    }

    const drawBuffer = geometry.drawBuffer;
    const drawOffset = geometry.drawBufferOffset ?? 0;
    const instanceCount = instanced ? geometry.instancedVerts.numElements : 1;

    if (verts.indexBuffer) {
        if (!bound || bound.index !== verts.indexBuffer || bound.indexFormat !== verts.indexFormat) {
            pass.setIndexBuffer(verts.indexBuffer, verts.indexFormat);
            if (bound) {
                bound.index = verts.indexBuffer;
                bound.indexFormat = verts.indexFormat;
            }
        }
        if (drawBuffer) pass.drawIndexedIndirect(drawBuffer, drawOffset);
        else pass.drawIndexed(verts.numElements, instanceCount);
    } else if (drawBuffer) {
        pass.drawIndirect(drawBuffer, drawOffset);
    } else {
        pass.draw(verts.numElements, instanceCount);
    }
}
