// =============================================================================
// TRUEVISION3D - TEST - NAVIGATION MODE TRANSITIONS, DOLLY-ZOOM AND BANNER
// =============================================================================
//
// FILE       : Na__Test__NavigationModeTransitions__.test.mjs
// NAMESPACE  : Na__Test
// MODULE     : Navigation Mode Transitions Test
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Prove 3D raycast dolly-zoom, indoor backward wall-clamp, direct
//              Walk/Fly handoff, Walk plinth fallback ground, and the mode
//              confirmation banner work across arbitrary millimetre lenses
// CREATED    : 30-Nov-2026
//
// USAGE:
//     node 80__Testing__PrototypeEnvironment/Na__Test__NavigationModeTransitions__.test.mjs
//
//   Exit 0 = every check passed. Exit 1 = at least one did not.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 0.0.2
// - Added Matrix3/Matrix4 support and coverage for Walk/Fly soft-start
//   acceleration, 20% slower touring config, hidden/ghostable collision mesh
//   filtering, world-space rotated wall-slide normals, and overhang safety.
//
// 30-Nov-2026 - Version 0.0.1
// - Initial test suite covering 3D dolly-zoom invariants, indoor wall-clamp,
//   Walk/Fly direct handoff, plinth free-fall protection, and mode banner UI.
//
// =============================================================================

import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';


// -----------------------------------------------------------------------------
// REGION | Minimal Three.js Math + Raycast Shim for Node Execution
// -----------------------------------------------------------------------------

    class Vector3 {
        constructor(x = 0, y = 0, z = 0) {
            this.x = x; this.y = y; this.z = z;
            this.isVector3 = true;
        }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vector3(this.x, this.y, this.z); }
        add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
        sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
        subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
        addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
        multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
        negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
        dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
        lengthSq() { return this.dot(this); }
        length() { return Math.sqrt(this.lengthSq()); }
        distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
        distanceToSquared(v) { const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z; return dx * dx + dy * dy + dz * dz; }
        normalize() { const l = this.length(); if (l > 0) this.multiplyScalar(1 / l); return this; }
        cross(v) {
            const x = this.y * v.z - this.z * v.y;
            const y = this.z * v.x - this.x * v.z;
            const z = this.x * v.y - this.y * v.x;
            return this.set(x, y, z);
        }
        crossVectors(a, b) { return this.copy(a).cross(b); }
        lerp(v, t) {
            this.x += (v.x - this.x) * t;
            this.y += (v.y - this.y) * t;
            this.z += (v.z - this.z) * t;
            return this;
        }
        applyAxisAngle(axis, angle) {
            // Axis (0, 1, 0) yaw rotation used by WalkMode
            if (Math.abs(axis.y - 1) < 1e-6 && Math.abs(axis.x) < 1e-6 && Math.abs(axis.z) < 1e-6) {
                const c = Math.cos(angle), s = Math.sin(angle);
                const nx = this.x * c + this.z * s;
                const nz = -this.x * s + this.z * c;
                this.x = nx; this.z = nz;
            }
            return this;
        }
        applyEuler(euler) {
            // 'YXZ': pitch around X, then yaw around Y (roll = 0)
            const cp = Math.cos(euler.x), sp = Math.sin(euler.x);
            const cy = Math.cos(euler.y), sy = Math.sin(euler.y);
            // Local (0, 0, -1) rotated by X(pitch) -> (0, sp, -cp), then Y(yaw) -> (-sy*cp, sp, -cy*cp)
            const y1 = this.y * cp - this.z * sp;
            const z1 = this.y * sp + this.z * cp;
            const x2 = this.x * cy + z1 * sy;
            const z2 = -this.x * sy + z1 * cy;
            return this.set(x2, y1, z2);
        }
        applyMatrix3(m) {
            const x = this.x, y = this.y, z = this.z, e = m.elements;
            return this.set(
                e[0] * x + e[3] * y + e[6] * z,
                e[1] * x + e[4] * y + e[7] * z,
                e[2] * x + e[5] * y + e[8] * z
            );
        }
    }

    class Euler {
        constructor(x = 0, y = 0, z = 0, order = 'XYZ') {
            this.x = x; this.y = y; this.z = z; this.order = order;
        }
        set(x, y, z, order = this.order) {
            this.x = x; this.y = y; this.z = z; this.order = order;
            return this;
        }
        setFromQuaternion(q, order = 'YXZ') {
            this.x = q._pitch || 0;
            this.y = q._yaw   || 0;
            this.z = 0;
            this.order = order;
            return this;
        }
    }

    class Quaternion {
        constructor() { this._pitch = 0; this._yaw = 0; this.isQuaternion = true; }
        copy(q) { this._pitch = q._pitch || 0; this._yaw = q._yaw || 0; return this; }
        clone() { return new Quaternion().copy(this); }
        setFromEuler(e) { this._pitch = e.x; this._yaw = e.y; return this; }
    }

    class Box3 {
        constructor() { this.min = new Vector3(Infinity, Infinity, Infinity); this.max = new Vector3(-Infinity, -Infinity, -Infinity); }
        setFromObject(obj) {
            if (obj && obj._box) { this.min.copy(obj._box.min); this.max.copy(obj._box.max); }
            return this;
        }
        isEmpty() { return this.min.x > this.max.x; }
        getCenter(out) { return out.set((this.min.x + this.max.x) * 0.5, (this.min.y + this.max.y) * 0.5, (this.min.z + this.max.z) * 0.5); }
    }

    // Analytic AABB slab raycaster so synthetic room/ground boxes intersect accurately
    class Raycaster {
        constructor() {
            this.origin = new Vector3();
            this.direction = new Vector3(0, 0, -1);
            this.near = 0;
            this.far = Infinity;
            this.camera = null;
            this.layers = { enable : () => {} };
        }
        set(origin, direction) {
            this.origin.copy(origin);
            this.direction.copy(direction).normalize();
        }
        intersectObjects(meshes) {
            const hits = [];
            for (const m of meshes) {
                if (!m || !m._aabb) continue;
                const b = m._aabb;
                let tmin = this.near;
                let tmax = this.far;
                for (const axis of ['x', 'y', 'z']) {
                    const o = this.origin[axis];
                    const d = this.direction[axis];
                    if (Math.abs(d) < 1e-9) {
                        if (o < b.min[axis] || o > b.max[axis]) { tmin = Infinity; break; }
                    } else {
                        let t1 = (b.min[axis] - o) / d;
                        let t2 = (b.max[axis] - o) / d;
                        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
                        tmin = Math.max(tmin, t1);
                        tmax = Math.min(tmax, t2);
                        if (tmin > tmax) break;
                    }
                }
                if (tmin <= tmax && tmin >= this.near && tmin <= this.far) {
                    const pt = this.origin.clone().addScaledVector(this.direction, tmin);
                    const n  = m._faceNormal ? m._faceNormal.clone() : new Vector3(0, 0, 1);
                    hits.push({ distance : tmin, point : pt, object : m, face : { normal : n } });
                }
            }
            hits.sort((a, b) => a.distance - b.distance);
            return hits;
        }
    }

    class Matrix4 {
        constructor() {
            this.elements = [1, 0, 0, 0,  0, 1, 0, 0,  0, 0, 1, 0,  0, 0, 0, 1];
        }
        makeRotationY(theta) {
            const c = Math.cos(theta), s = Math.sin(theta);
            this.elements = [c, 0, -s, 0,  0, 1, 0, 0,  s, 0, c, 0,  0, 0, 0, 1];
            return this;
        }
    }

    class Matrix3 {
        constructor() {
            this.elements = [1, 0, 0,  0, 1, 0,  0, 0, 1];
        }
        getNormalMatrix(m4) {
            const me = m4.elements;
            const t11 = me[0], t12 = me[4], t13 = me[8];
            const t21 = me[1], t22 = me[5], t23 = me[9];
            const t31 = me[2], t32 = me[6], t33 = me[10];
            const c11 = t22 * t33 - t23 * t32;
            const c12 = t23 * t31 - t21 * t33;
            const c13 = t21 * t32 - t22 * t31;
            const det = t11 * c11 + t12 * c12 + t13 * c13;
            if (Math.abs(det) < 1e-12) return this;
            const inv = 1 / det;
            this.elements = [
                c11 * inv, (t13 * t32 - t12 * t33) * inv, (t12 * t23 - t13 * t22) * inv,
                c12 * inv, (t11 * t33 - t13 * t31) * inv, (t13 * t21 - t11 * t23) * inv,
                c13 * inv, (t12 * t31 - t11 * t32) * inv, (t11 * t22 - t12 * t21) * inv
            ];
            return this;
        }
    }

    const MathUtils = {
        degToRad : (d) => d * (Math.PI / 180),
        radToDeg : (r) => r * (180 / Math.PI),
        clamp    : (v, min, max) => Math.min(Math.max(v, min), max)
    };

    globalThis.__THREE = { Vector3, Euler, Quaternion, Box3, Matrix3, Matrix4, Raycaster, MathUtils };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Minimal DOM + Window Harness
// -----------------------------------------------------------------------------

    const domNodesById = new Map();
    function makeEl(tag = 'div') {
        const classes = new Set();
        const attrs   = new Map();
        const el = {
            tagName     : tag.toUpperCase(),
            id          : '',
            className   : '',
            src         : '',
            alt         : '',
            textContent : '',
            dataset     : {},
            children    : [],
            classList   : {
                add      : (...c) => c.forEach((x) => classes.add(x)),
                remove   : (...c) => c.forEach((x) => classes.delete(x)),
                toggle   : (c, force) => {
                    const next = force === undefined ? !classes.has(c) : Boolean(force);
                    if (next) classes.add(c); else classes.delete(c);
                    return next;
                },
                contains : (c) => classes.has(c)
            },
            setAttribute : (k, v) => attrs.set(k, String(v)),
            getAttribute : (k) => attrs.get(k) ?? null,
            appendChild  : (child) => {
                el.children.push(child);
                if (child.id) domNodesById.set(child.id, child);
                return child;
            },
            querySelector : (sel) => {
                const cls = sel.startsWith('.') ? sel.slice(1) : null;
                const queue = [...el.children];
                while (queue.length) {
                    const cur = queue.shift();
                    if (cls && (cur.className.split(/\s+/).includes(cls) || cur.classList.contains(cls))) return cur;
                    queue.push(...cur.children);
                }
                return null;
            }
        };
        return el;
    }

    const bodyEl = makeEl('body');
    const toolbarEl = makeEl('nav');
    toolbarEl.id = 'naNavToolbar';
    bodyEl.appendChild(toolbarEl);

    const dispatchedEvents = [];
    globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init ? init.detail : undefined; } };
    globalThis.document = {
        body           : bodyEl,
        createElement  : (tag) => makeEl(tag),
        getElementById : (id) => domNodesById.get(id) || null
    };
    globalThis.window = {
        dispatchEvent    : (ev) => { dispatchedEvents.push(ev.type); return true; },
        addEventListener : () => {},
        matchMedia       : () => ({ matches : false })
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Loader (Shipped Files With Imports Wired to Sibling Copies)
// -----------------------------------------------------------------------------

    const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
    const SRC        = resolve(SCRIPT_DIR, '..', '02__Src__AppModules');
    const tempFiles  = [];

    async function loadShipped(relative, preamble, tag) {
        let src = readFileSync(resolve(SRC, relative), 'utf8').replace(/\r\n/g, '\n');
        src = src.replace(/^[ \t]*import\s+(?:\{[\s\S]*?\}|[\w*\s,]+)\s+from\s+'[^']+';[ \t]*(?:\/\/[^\n]*)?$/gm, '');
        if (/^\s*import\s/m.test(src)) {
            console.error('FAIL: an import survived in ' + relative);
            process.exit(1);
        }
        const tmp = join(tmpdir(), `Na__Test__NavTrans__${tag}__${ process.pid }.mjs`);
        writeFileSync(tmp, preamble + '\n' + src, 'utf8');
        tempFiles.push(tmp);
        return import(pathToFileURL(tmp).href + '?v=' + Math.random().toString(36).slice(2));
    }

    const Units = await loadShipped('04__MathUtils/Na__Math__Units.js', '', 'Units');
    globalThis.__Units = Units;

    const OrbitPivot = await loadShipped('10__NavigationAndCameras/Na__Navmode__OrbitPivot__InteractionSwap__.js', [
        'const THREE = globalThis.__THREE;',
        'const Na__Math__ConvertMmToUnits = (...a) => globalThis.__Units.Na__Math__ConvertMmToUnits(...a);',
        'const Na__CfApi__GetLoadedProjectData = () => ({ OrbitHelperCube__Position : { OrbitHelperCube__Position__PosX : 0, OrbitHelperCube__Position__PosY : 1500, OrbitHelperCube__Position__PosZ : 0 } });'
    ].join('\n'), 'OrbitPivot');
    globalThis.__OrbitPivot = OrbitPivot;

    const WalkLogic = await loadShipped('10__NavigationAndCameras/Na__Navmode__WalkMode__SystemLogic.js', [
        'const THREE = globalThis.__THREE;',
        'const MeshBVH = null, acceleratedRaycast = null;',
        'const Na__Math__ConvertMmToUnits = (...a) => globalThis.__Units.Na__Math__ConvertMmToUnits(...a);'
    ].join('\n'), 'WalkLogic');
    globalThis.__WalkLogic = WalkLogic;

    const FlyLogic = await loadShipped('10__NavigationAndCameras/Na__Navmode__FlyMode__SystemLogic.js', [
        'const THREE = globalThis.__THREE;',
        'const Na__Math__ConvertMmToUnits = (...a) => globalThis.__Units.Na__Math__ConvertMmToUnits(...a);'
    ].join('\n'), 'FlyLogic');
    globalThis.__FlyLogic = FlyLogic;

    const ModeTrans = await loadShipped('10__NavigationAndCameras/Na__Navmode__ModeTransition.js', [
        'const THREE = globalThis.__THREE;',
        'const Na__Math__ConvertMmToUnits = (...a) => globalThis.__Units.Na__Math__ConvertMmToUnits(...a);',
        'const { Na__WalkMode__Activate, Na__WalkMode__Deactivate, Na__WalkMode__DeactivateInPlace, Na__WalkMode__SetSavedOrbitState, Na__WalkMode__SyncFromCamera, Na__WalkMode__ClampEntryPitch, Na__WalkMode__NudgeCapsuleForward, Na__WalkMode__GetSavedOrbitState, Na__WalkMode__GetConfig, Na__WalkMode__GetFallbackGroundY } = globalThis.__WalkLogic;',
        'const { Na__FlyMode__Activate, Na__FlyMode__Deactivate, Na__FlyMode__DeactivateInPlace, Na__FlyMode__SetSavedOrbitState, Na__FlyMode__SyncFromCamera, Na__FlyMode__GetSavedOrbitState, Na__FlyMode__GetConfig } = globalThis.__FlyLogic;',
        'const { Na__OrbitPivot__ResolveCubePosition, Na__OrbitPivot__ArmExteriorReanchor, Na__OrbitPivot__Disarm } = globalThis.__OrbitPivot;'
    ].join('\n'), 'ModeTrans');

    const Toast = await loadShipped('10__NavigationAndCameras/Na__UiFeature__NavigationModeToast__.js', '', 'Toast');

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Test Assertions
// -----------------------------------------------------------------------------

    let failures = 0;
    function check(name, pass, detail = '') {
        if (pass) {
            console.log('  PASS  ' + name);
        } else {
            failures++;
            console.error('  FAIL  ' + name + (detail ? '  (' + detail + ')' : ''));
        }
    }

    function focalToFov(mm) {
        return MathUtils.radToDeg(2 * Math.atan(24 / (2 * mm)));
    }

    function makeMesh(minX, minY, minZ, maxX, maxY, maxZ, name = 'ArchMesh') {
        return {
            isMesh   : true,
            name     : name,
            material : { visible : true },
            userData : {},
            parent   : null,
            _aabb    : { min : new Vector3(minX, minY, minZ), max : new Vector3(maxX, maxY, maxZ) }
        };
    }

    function makeCamera(x, y, z, yaw, pitch, fovDeg) {
        const cam = {
            position               : new Vector3(x, y, z),
            quaternion             : new Quaternion().setFromEuler(new Euler(pitch, yaw, 0, 'YXZ')),
            fov                    : fovDeg,
            projectionUpdateCalls  : 0,
            updateProjectionMatrix() { this.projectionUpdateCalls++; },
            getWorldDirection(out) {
                return out.set(0, 0, -1).applyEuler(new Euler(this.quaternion._pitch, this.quaternion._yaw, 0, 'YXZ')).normalize();
            }
        };
        return cam;
    }

    function makeControls(camera, tx, ty, tz) {
        return {
            object      : camera,
            target      : new Vector3(tx, ty, tz),
            enabled     : true,
            minDistance : 0.2,
            maxDistance : 45.0,
            addEventListener : () => {},
            update() {
                // Emulate OrbitControls.update(): re-aim camera quaternion towards controls.target
                const dir = new Vector3().subVectors(this.target, this.object.position);
                const horiz = Math.hypot(dir.x, dir.z);
                if (horiz > 1e-6) {
                    const yaw   = Math.atan2(-dir.x, -dir.z);
                    const pitch = Math.atan2(dir.y, horiz);
                    this.object.quaternion.setFromEuler(new Euler(pitch, yaw, 0, 'YXZ'));
                }
                return false;
            }
        };
    }

    // 1. Shipped AppConfig has 0 mm forward walk nudge
    const shippedConfig = JSON.parse(readFileSync(resolve(SRC, '02__AppData/Na__AppConfig__Main.json'), 'utf8'));
    check(
        'AppConfig sets Navmode__WalkMode__EntryForwardNudgeMm to 0',
        shippedConfig.Navmode__Settings.Navmode__WalkMode.Navmode__WalkMode__EntryForwardNudgeMm === 0,
        `got ${shippedConfig.Navmode__Settings.Navmode__WalkMode.Navmode__WalkMode__EntryForwardNudgeMm}`
    );

    // 2. Pure 3D dolly-zoom preserves apparent framing and round-trips across 33 mm <-> 20 mm and 50 mm <-> 20 mm
    for (const [orbitMm, freeMm] of [[33, 20], [50, 20], [24, 18]]) {
        const fovOrbit = focalToFov(orbitMm);
        const fovFree  = focalToFov(freeMm);
        const startPos = new Vector3(3.5, 4.2, 12.0);
        const lookDir  = new Vector3(-0.2, -0.14, -0.97).normalize();
        const D1       = 15.0;

        const forward = ModeTrans.Na__ModeTransition__ComputeDollyZoomPose({
            cameraPos     : startPos,
            lookDir       : lookDir,
            fromFovDeg    : fovOrbit,
            toFovDeg      : fovFree,
            focalDistance : D1
        });

        const heightBefore = 2 * D1 * Math.tan(MathUtils.degToRad(fovOrbit * 0.5));
        const heightAfter  = 2 * forward.newDistance * Math.tan(MathUtils.degToRad(forward.fovDeg * 0.5));
        check(
            `Dolly-zoom ${orbitMm} mm -> ${freeMm} mm preserves exact apparent framing`,
            Math.abs(heightBefore - heightAfter) < 1e-6,
            `before=${heightBefore.toFixed(4)}, after=${heightAfter.toFixed(4)}`
        );

        const inverse = ModeTrans.Na__ModeTransition__ComputeDollyZoomPose({
            cameraPos     : forward.position,
            lookDir       : lookDir,
            fromFovDeg    : forward.fovDeg,
            toFovDeg      : fovOrbit,
            focalDistance : forward.newDistance
        });

        check(
            `Inverse dolly-zoom ${freeMm} mm -> ${orbitMm} mm returns to exact starting position and lens`,
            inverse.position.distanceTo(startPos) < 1e-6 && Math.abs(inverse.fovDeg - fovOrbit) < 1e-6,
            `posDelta=${inverse.position.distanceTo(startPos).toExponential(2)}`
        );
    }

    // 3. Equal-lens transition produces zero camera movement
    {
        const fov20 = focalToFov(20);
        const startPos = new Vector3(1.2, 1.6, -3.4);
        const lookDir  = new Vector3(0, 0, -1);
        const same = ModeTrans.Na__ModeTransition__ComputeDollyZoomPose({
            cameraPos     : startPos,
            lookDir       : lookDir,
            fromFovDeg    : fov20,
            toFovDeg      : fov20,
            focalDistance : 4.2
        });
        check(
            'Equal-lens transition (20 mm -> 20 mm) moves camera by 0 mm',
            same.position.distanceTo(startPos) === 0 && !same.clamped
        );
    }

    // 4. Indoor backward wall-clamp stops 350 mm clear of rear wall and keeps coupled wider lens
    {
        const fov20 = focalToFov(20);
        const fov33 = focalToFov(33);
        const startPos = new Vector3(0, 1.6, 0);
        const lookDir  = new Vector3(0, 0, -1);
        const D1 = 3.2;
        const backWall = 1.10;

        const clamped = ModeTrans.Na__ModeTransition__ComputeDollyZoomPose({
            cameraPos        : startPos,
            lookDir          : lookDir,
            fromFovDeg       : fov20,
            toFovDeg         : fov33,
            focalDistance    : D1,
            backwardWallDist : backWall,
            wallClearance    : 0.35
        });

        const heightBefore = 2 * D1 * Math.tan(MathUtils.degToRad(fov20 * 0.5));
        const heightAfter  = 2 * clamped.newDistance * Math.tan(MathUtils.degToRad(clamped.fovDeg * 0.5));

        check(
            'Indoor backward wall-clamp stops 350 mm before back wall (z = +0.75 m, not +2.08 m)',
            clamped.clamped === true && Math.abs(clamped.position.z - 0.75) < 1e-6,
            `got z=${clamped.position.z}`
        );
        check(
            'Indoor wall-clamp adjusts lens to preserve 100% identical apparent framing',
            Math.abs(heightBefore - heightAfter) < 1e-6 && clamped.fovDeg > fov33 && clamped.fovDeg < fov20,
            `fovDeg=${clamped.fovDeg.toFixed(2)}`
        );
    }

    // 5. Full end-to-end cycle: Orbit (33 mm) -> Walk (20 mm) -> Fly (20 mm) -> Orbit (33 mm)
    {
        const fov33 = focalToFov(33);
        const fov20 = focalToFov(20);
        const cam   = makeCamera(0, 1.62, 10, 0, 0, fov33);
        const ctrl  = makeControls(cam, 0, 1.62, 0);

        // Plinth from x=[-4..4], z=[-4..6] (note: z=10 is OUTSIDE plinth to test fallback ground too!)
        // Front facade wall at z = -2
        const plinthMesh = makeMesh(-4, -0.2, -4, 4, 0, 6, 'GroundPlinth');
        const wallMesh   = makeMesh(-4, 0, -2.2, 4, 3.0, -2.0, 'FrontFacade');
        const allMeshes  = [plinthMesh, wallMesh];
        const modelRoot  = {
            traverse        : (fn) => allMeshes.forEach(fn),
            traverseVisible : (fn) => allMeshes.forEach(fn)
        };

        WalkLogic.Na__WalkMode__Initialize({}, cam, {}, {
            Navmode__WalkMode__EyeHeightMm      : 1620,
            Navmode__WalkMode__CapsuleHeightMm  : 1800,
            Navmode__WalkMode__CapsuleRadiusMm  : 240,
            Navmode__WalkMode__HorizontalFovDeg : fov20
        });
        WalkLogic.Na__WalkMode__SetCollisionMeshes(modelRoot);

        FlyLogic.Na__FlyMode__Initialize({}, cam, {}, {
            Navmode__FlyMode__HorizontalFovDeg : fov20
        });

        ModeTrans.Na__ModeTransition__Initialize({
            scene     : { getObjectByName : () => null },
            camera    : cam,
            controls  : ctrl,
            modelRoot : modelRoot
        });

        // Orbit (33 mm, z=10) -> Walk (20 mm)
        ModeTrans.Na__ModeTransition__OrbitToWalk(ctrl, 30, 0);
        const walkPosAfterEntry = cam.position.clone();

        // Gravity step outside plinth must NOT drop into void
        for (let i = 0; i < 10; i++) WalkLogic.Na__WalkMode__Update(50);

        check(
            'Walk outside finite site plinth stays grounded on fallback datum (no void free-fall)',
            Math.abs(cam.position.y - 1.62) < 1e-4,
            `got y=${cam.position.y}`
        );

        // Direct handoff Walk (20 mm) -> Fly (20 mm)
        ModeTrans.Na__ModeTransition__WalkToOrbit(cam, ctrl, { handoff : true });
        ModeTrans.Na__ModeTransition__OrbitToFly(ctrl, { fromMode : 'walk' });

        check(
            'Direct Walk -> Fly handoff keeps camera at identical 3D position and 20 mm lens',
            cam.position.distanceTo(walkPosAfterEntry) < 1e-5 && Math.abs(cam.fov - fov20) < 1e-5,
            `delta=${cam.position.distanceTo(walkPosAfterEntry)}`
        );

        // Return Fly (20 mm) -> Orbit (must restore original 33 mm Orbit lens and z = 10 m)
        ModeTrans.Na__ModeTransition__FlyToOrbit(cam, ctrl);

        check(
            'Cycle Orbit (33 mm) -> Walk -> Fly -> Orbit restores original 33 mm lens and z = 10 m',
            Math.abs(cam.fov - fov33) < 1e-4 && Math.abs(cam.position.z - 10) < 1e-4,
            `fov=${cam.fov.toFixed(3)}, z=${cam.position.z.toFixed(3)}`
        );
    }

    // 6. NudgeCapsuleForward stops short of an interior wall
    {
        const fov20 = focalToFov(20);
        const cam   = makeCamera(0, 1.62, 0, 0, 0, fov20);
        const ctrl  = makeControls(cam, 0, 1.62, -5);
        const floor = makeMesh(-5, -0.2, -5, 5, 0, 5, 'RoomFloor');
        const wall  = makeMesh(-5, 0, -1.5, 5, 3, -1.3, 'InteriorWall'); // 1.3 m ahead of z=0
        const root  = {
            traverse        : (fn) => [floor, wall].forEach(fn),
            traverseVisible : (fn) => [floor, wall].forEach(fn)
        };

        WalkLogic.Na__WalkMode__Initialize({}, cam, {}, {
            Navmode__WalkMode__EyeHeightMm      : 1620,
            Navmode__WalkMode__CapsuleHeightMm  : 1800,
            Navmode__WalkMode__CapsuleRadiusMm  : 250,
            Navmode__WalkMode__HorizontalFovDeg : fov20
        });
        WalkLogic.Na__WalkMode__SetCollisionMeshes(root);
        WalkLogic.Na__WalkMode__Activate(ctrl);
        WalkLogic.Na__WalkMode__NudgeCapsuleForward(7.0); // Attempt 7 m nudge into wall at z = -1.3 m

        check(
            'NudgeCapsuleForward clamps against interior wall instead of passing through it',
            cam.position.z > -1.0 && cam.position.z < -0.8,
            `got z=${cam.position.z.toFixed(3)} (wall front at -1.300)`
        );
        WalkLogic.Na__WalkMode__Deactivate(ctrl);
    }

    // 6b. Downward ground detection ignores Furniture/Decor props so Walk never stands on a sofa
    {
        const fov20 = focalToFov(20);
        const cam   = makeCamera(0, 1.60, 0, 0, 0, fov20);
        const ctrl  = makeControls(cam, 0, 1.60, -5);
        const floor = makeMesh(-5, -0.2, -5, 5, 0.01, 5, 'Proposed__Floors');
        const sofa  = makeMesh(-1, 0, -1, 1, 0.45, 1, 'Proposed__Furniture__Sofa');
        const root  = {
            traverse        : (fn) => [floor, sofa].forEach(fn),
            traverseVisible : (fn) => [floor, sofa].forEach(fn)
        };

        WalkLogic.Na__WalkMode__Initialize({}, cam, {}, {
            Navmode__WalkMode__EyeHeightMm      : 1550,
            Navmode__WalkMode__CapsuleHeightMm  : 500,
            Navmode__WalkMode__CapsuleRadiusMm  : 240,
            Navmode__WalkMode__HorizontalFovDeg : fov20
        });
        WalkLogic.Na__WalkMode__SetCollisionMeshes(root);
        WalkLogic.Na__WalkMode__Activate(ctrl);

        check(
            'Walk ground detection stands on floor (1560 mm eye), ignoring sofa cushion (450 mm) beneath camera',
            Math.abs(cam.position.y - 1.56) < 1e-4,
            `got y=${cam.position.y.toFixed(3)}`
        );
        WalkLogic.Na__WalkMode__Deactivate(ctrl);
    }

    // 7. Indoor enclosure detector distinguishes enclosed room from open garden
    {
        const roomMeshes = [
            makeMesh(-3, -0.2, -3,  3, 0.0,  3, 'Floor'),
            makeMesh(-3,  2.7, -3,  3, 2.9,  3, 'Ceiling'),
            makeMesh(-3.2, 0, -3, -3.0, 2.8, 3, 'LeftWall'),
            makeMesh( 3.0, 0, -3,  3.2, 2.8, 3, 'RightWall'),
            makeMesh(-3, 0, -3.2,  3, 2.8, -3.0, 'BackWall'),
            makeMesh(-3, 0,  3.0,  3, 2.8,  3.2, 'FrontWall')
        ];
        check(
            'IsCameraIndoors returns true inside an enclosed room and false out in the garden',
            ModeTrans.Na__ModeTransition__IsCameraIndoors(new Vector3(0, 1.6, 0), roomMeshes) === true
            && ModeTrans.Na__ModeTransition__IsCameraIndoors(new Vector3(12, 1.6, 12), roomMeshes) === false
        );
    }

    // 8. Navigation Mode Confirmation Pill renders exact copy and hides over 2D drawings
    {
        Toast.Na__NavModeToast__Show('walk');
        const pill = domNodesById.get('naNavModeToast');
        const title = pill && pill.querySelector('.na-nav-mode-toast__title');
        check(
            'Navigation Mode Toast displays "You are now in Walk mode"',
            Boolean(pill && pill.classList.contains('na-nav-mode-toast--visible') && title && title.textContent === 'You are now in Walk mode'),
            title ? title.textContent : 'missing element'
        );

        Toast.Na__NavModeToast__Show('fly');
        check(
            'Navigation Mode Toast updates to "You are now in Fly mode"',
            Boolean(title && title.textContent === 'You are now in Fly mode')
        );

        Toast.Na__NavModeToast__Show('orbit');
        check(
            'Navigation Mode Toast updates to "You are now in Orbit mode"',
            Boolean(title && title.textContent === 'You are now in Orbit mode')
        );

        Toast.Na__NavModeToast__Hide();
        toolbarEl.classList.add('na-nav-toolbar--hidden');
        Toast.Na__NavModeToast__Show('walk');
        check(
            'Navigation Mode Toast stays hidden while 2D drawing hides the navigation toolbar',
            !pill.classList.contains('na-nav-mode-toast--visible')
        );
    }

    // 9. Shipped AppConfig carries 20% slower touring speeds, full Walk capsule height, and acceleration settings
    {
        const walkCfg = shippedConfig.Navmode__Settings.Navmode__WalkMode;
        const flyCfg  = shippedConfig.Navmode__Settings.Navmode__FlyMode;
        check(
            'AppConfig sets Walk speed to 2800 mm/s, capsule height to 1750 mm, and acceleration/deceleration factors',
            walkCfg.Navmode__WalkMode__MovementSpeedMmPerSec === 2800
            && walkCfg.Navmode__WalkMode__CapsuleHeightMm === 1750
            && walkCfg.Navmode__WalkMode__AccelerationFactor > 0
            && walkCfg.Navmode__WalkMode__DecelerationFactor > walkCfg.Navmode__WalkMode__AccelerationFactor,
            JSON.stringify(walkCfg)
        );
        check(
            'AppConfig sets Fly speeds to 4000 / 3200 mm/s and keyboard rotate to 1.12 rad/s with acceleration factor',
            flyCfg.Navmode__FlyMode__MovementSpeedMmPerSec === 4000
            && flyCfg.Navmode__FlyMode__VerticalSpeedMmPerSec === 3200
            && flyCfg.Navmode__FlyMode__KeyboardRotateRadPerSec === 1.12
            && flyCfg.Navmode__FlyMode__AccelerationFactor > 0,
            JSON.stringify(flyCfg)
        );
    }

    // 10. Soft-start acceleration prevents massive leaps on brief taps while cruising at full 20% slower speed on holds
    {
        const fov20 = focalToFov(20);
        const cam   = makeCamera(0, 1.55, 0, 0, 0, fov20);
        const ctrl  = makeControls(cam, 0, 1.55, -5);
        const floor = makeMesh(-50, -0.2, -50, 50, 0, 50, 'Proposed__Floors');
        const root  = {
            traverse        : (fn) => [floor].forEach(fn),
            traverseVisible : (fn) => [floor].forEach(fn)
        };

        WalkLogic.Na__WalkMode__Initialize({}, cam, {}, shippedConfig.Navmode__Settings.Navmode__WalkMode);
        WalkLogic.Na__WalkMode__SetCollisionMeshes(root);
        WalkLogic.Na__WalkMode__Activate(ctrl);

        // 100 ms tap (6 frames at 16.67 ms), then 300 ms release settle
        WalkLogic.Na__WalkMode__SetMovementInput(1, 0, false);
        for (let i = 0; i < 6; i++) WalkLogic.Na__WalkMode__Update(16.67);
        WalkLogic.Na__WalkMode__SetMovementInput(0, 0, false);
        for (let i = 0; i < 18; i++) WalkLogic.Na__WalkMode__Update(16.67);
        const walkTapDistMm = Math.abs(cam.position.z) * 1000;

        check(
            'Walk 100 ms brief tap nudges gently (< 100 mm) instead of leaping 350 mm',
            walkTapDistMm > 5 && walkTapDistMm < 100,
            `walkTapDistMm=${walkTapDistMm.toFixed(1)} mm`
        );

        // Sustained hold reaches ~2800 mm/s cruise speed
        WalkLogic.Na__WalkMode__SetMovementInput(1, 0, false);
        for (let i = 0; i < 90; i++) WalkLogic.Na__WalkMode__Update(16.67);
        const zBeforeCruiseSample = cam.position.z;
        for (let i = 0; i < 60; i++) WalkLogic.Na__WalkMode__Update(16.67); // 1.000 s at full cruise
        const walkCruiseMmPerSec = Math.abs(cam.position.z - zBeforeCruiseSample) * 1000;

        check(
            'Walk sustained hold reaches configured 2800 mm/s cruise speed',
            Math.abs(walkCruiseMmPerSec - 2800) < 40,
            `walkCruiseMmPerSec=${walkCruiseMmPerSec.toFixed(1)} mm/s`
        );
        WalkLogic.Na__WalkMode__Deactivate(ctrl);

        // Same check for Fly Mode
        cam.position.set(0, 1.55, 0);
        FlyLogic.Na__FlyMode__Initialize({}, cam, {}, shippedConfig.Navmode__Settings.Navmode__FlyMode);
        FlyLogic.Na__FlyMode__Activate(ctrl);
        FlyLogic.Na__FlyMode__SetMovementInput(1, 0, 0);
        for (let i = 0; i < 6; i++) FlyLogic.Na__FlyMode__Update(16.67);
        FlyLogic.Na__FlyMode__SetMovementInput(0, 0, 0);
        for (let i = 0; i < 18; i++) FlyLogic.Na__FlyMode__Update(16.67);
        const flyTapDistMm = Math.abs(cam.position.z) * 1000;

        check(
            'Fly 100 ms brief tap nudges gently (< 120 mm) instead of leaping 500 mm',
            flyTapDistMm > 5 && flyTapDistMm < 120,
            `flyTapDistMm=${flyTapDistMm.toFixed(1)} mm`
        );
        FlyLogic.Na__FlyMode__Deactivate(ctrl);
    }

    // 11. Hidden ancestor layers, ghostable foliage/decor, rotated wall normals, and overhead stairs behave accurately
    {
        const fov20 = focalToFov(20);
        const cam   = makeCamera(0, 1.55, 0, 0, 0, fov20);
        const ctrl  = makeControls(cam, 0, 1.55, -5);
        const floor = makeMesh(-20, -0.2, -20, 20, 0, 20, 'Proposed__Floors');

        // Hidden Existing wall at z = -1.0 m (ancestor group visible = false)
        const hiddenGroup = { name : '01__Existing__Walls', visible : false, parent : null };
        const hiddenWall  = makeMesh(-5, 0, -1.1, 5, 3, -0.9, 'ExistingWall');
        hiddenWall.parent = hiddenGroup;

        // Visible plant mesh at z = -1.5 m (should be ghosted by Vegetation filter)
        const plantMesh = makeMesh(-2, 0, -1.6, 2, 2, -1.4, '02__Existing__Vegetation__Shrub');

        // Overhead stair flight passing at y = [1.30 .. 1.45] above z = [-3 .. -1] (must NEVER pop walker onto upper flight)
        const upperStair = makeMesh(-2, 1.30, -3.0, 2, 1.45, -1.0, 'Proposed__Staircases__UpperFlight');

        // Diagonal/rotated wall at x = -0.35 m whose geometry local normal is (0, 0, 1) but rotated +90 deg around Y -> world (+1, 0, 0)
        const rotatedWall = makeMesh(-0.55, 0, -10, -0.35, 3, 10, 'RotatedSideWall');
        rotatedWall._faceNormal = new Vector3(0, 0, 1);
        rotatedWall.matrixWorld = new Matrix4().makeRotationY(Math.PI * 0.5);

        const meshes = [floor, hiddenWall, plantMesh, upperStair, rotatedWall];
        const root   = {
            traverse        : (fn) => meshes.forEach(fn),
            traverseVisible : (fn) => meshes.forEach(fn)
        };

        WalkLogic.Na__WalkMode__Initialize({}, cam, {}, shippedConfig.Navmode__Settings.Navmode__WalkMode);
        WalkLogic.Na__WalkMode__SetCollisionMeshes(root);
        WalkLogic.Na__WalkMode__Activate(ctrl);

        // Walk straight forward (-Z) for 1.5 s through hidden wall (z=-1.0), plant (z=-1.5), and under upper stair (y=1.30)
        WalkLogic.Na__WalkMode__SetMovementInput(1, 0, false);
        for (let i = 0; i < 90; i++) WalkLogic.Na__WalkMode__Update(16.67);

        check(
            'Walk passes cleanly through hidden ancestor wall and Vegetation prop without snagging',
            cam.position.z < -2.0,
            `got z=${cam.position.z.toFixed(3)}`
        );
        check(
            'Walk passes underneath overhanging stair flight (1.30 m) without popping upward onto it',
            Math.abs(cam.position.y - 1.55) < 1e-3,
            `got y=${cam.position.y.toFixed(3)}`
        );

        // Now steer diagonally forward-left (-X, -Z) into rotatedWall (x = -0.35): must slide smoothly along -Z using world normal (+X)!
        const zBeforeSlide = cam.position.z;
        WalkLogic.Na__WalkMode__SetMovementInput(1, -1, false);
        for (let i = 0; i < 45; i++) WalkLogic.Na__WalkMode__Update(16.67);

        check(
            'Rotated wall transforms local face normal to world space so walker slides smoothly along -Z instead of freezing',
            cam.position.z < zBeforeSlide - 0.8 && cam.position.x > -0.15,
            `z went ${zBeforeSlide.toFixed(2)} -> ${cam.position.z.toFixed(2)}, x=${cam.position.x.toFixed(3)}`
        );
        WalkLogic.Na__WalkMode__Deactivate(ctrl);
    }

    // 12. Multi-tread staircase climbing (straight-on and angled against stairwell wall) + non-climbable sofa block
    {
        const fov20 = focalToFov(20);
        const cam   = makeCamera(0, 1.55, 0.8, 0, 0, fov20);
        const ctrl  = makeControls(cam, 0, 1.55, -5);

        // Ground floor + 8 stair treads (190 mm rise, 240 mm going, narrower than capsuleRadius!) + upper landing at y = 1.52 m
        const stairMeshes = [
            makeMesh(-3, -0.2, -2.0, 3, 0.0, 3.0, 'GroundFloor')
        ];
        for (let s = 0; s < 8; s++) {
            const zFront = -s * 0.24;
            const zBack  = (s === 7) ? -4.5 : -(s + 1) * 0.24;
            const topY   = (s + 1) * 0.19;
            stairMeshes.push(makeMesh(-1.2, 0.0, zBack, 1.2, topY, zFront, `Proposed__Staircases__Tread_${s + 1}`));
        }
        // Enclosing right stairwell wall at x = +0.55 m
        const rightStairWall = makeMesh(0.55, 0.0, -4.5, 0.75, 3.5, 1.0, 'StairwellRightWall');
        rightStairWall._faceNormal = new Vector3(-1, 0, 0);
        stairMeshes.push(rightStairWall);

        // Low 360 mm coffee table / ottoman off to the left at x = -2.0, z = [0.0 .. -1.0] (must NOT be climbed)
        const lowSofa = makeMesh(-2.8, 0.0, -1.0, -1.5, 0.36, 0.0, 'Proposed__Furniture__Ottoman');
        stairMeshes.push(lowSofa);

        const stairRoot = {
            traverse        : (fn) => stairMeshes.forEach(fn),
            traverseVisible : (fn) => stairMeshes.forEach(fn)
        };

        WalkLogic.Na__WalkMode__Initialize({}, cam, {}, shippedConfig.Navmode__Settings.Navmode__WalkMode);
        WalkLogic.Na__WalkMode__SetCollisionMeshes(stairRoot);

        // 12a. Straight stair climb from z = +0.80 m (y = 0.00) up to upper landing (y = 1.52 m)
        WalkLogic.Na__WalkMode__Activate(ctrl);
        WalkLogic.Na__WalkMode__SetMovementInput(1, 0, false);
        for (let i = 0; i < 120; i++) WalkLogic.Na__WalkMode__Update(16.67);
        const topPosStraight = WalkLogic.Na__WalkMode__GetCapsulePosition();
        WalkLogic.Na__WalkMode__Deactivate(ctrl);

        check(
            'Walk climbs full 8-tread staircase (240 mm going, 190 mm rise) cleanly onto upper landing (1.52 m)',
            Math.abs(topPosStraight.y - 1.52) < 1e-3 && topPosStraight.z < -2.0,
            `topPosStraight=(${topPosStraight.x.toFixed(2)}, ${topPosStraight.y.toFixed(2)}, ${topPosStraight.z.toFixed(2)})`
        );

        // 12b. Diagonal stair climb angled 14 deg into right stairwell wall slides and climbs simultaneously
        cam.position.set(0.20, 1.55, 0.80);
        cam.quaternion.setFromEuler(new Euler(0, -0.25, 0, 'YXZ'));
        WalkLogic.Na__WalkMode__Activate(ctrl);
        WalkLogic.Na__WalkMode__SetMovementInput(1, 0, false);
        for (let i = 0; i < 130; i++) WalkLogic.Na__WalkMode__Update(16.67);
        const topPosAngled = WalkLogic.Na__WalkMode__GetCapsulePosition();
        WalkLogic.Na__WalkMode__Deactivate(ctrl);

        check(
            'Walk climbs full 8-tread staircase even when angled into stairwell side wall',
            Math.abs(topPosAngled.y - 1.52) < 1e-3 && topPosAngled.z < -2.0,
            `topPosAngled=(${topPosAngled.x.toFixed(2)}, ${topPosAngled.y.toFixed(2)}, ${topPosAngled.z.toFixed(2)})`
        );

        // 12c. Low 360 mm furniture ottoman (< MaxStepHeight 400 mm) is still blocked horizontally and never climbed
        cam.position.set(-2.1, 1.55, 0.80);
        cam.quaternion.setFromEuler(new Euler(0, 0, 0, 'YXZ'));
        WalkLogic.Na__WalkMode__Activate(ctrl);
        WalkLogic.Na__WalkMode__SetMovementInput(1, 0, false);
        for (let i = 0; i < 80; i++) WalkLogic.Na__WalkMode__Update(16.67);
        const sofaStopPos = WalkLogic.Na__WalkMode__GetCapsulePosition();
        WalkLogic.Na__WalkMode__Deactivate(ctrl);

        check(
            'Low 360 mm furniture ottoman blocks walking and is never climbed onto',
            Math.abs(sofaStopPos.y) < 1e-3 && sofaStopPos.z > 0.20,
            `sofaStopPos=(${sofaStopPos.x.toFixed(2)}, ${sofaStopPos.y.toFixed(2)}, ${sofaStopPos.z.toFixed(2)})`
        );
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cleanup and Exit
// -----------------------------------------------------------------------------

    for (const f of tempFiles) {
        try { unlinkSync(f); } catch { /* ignore */ }
    }

    if (failures > 0) {
        console.error(`\n${failures} check(s) failed.`);
        process.exit(1);
    }
    console.log('\nAll navigation mode transition checks passed.');
    process.exit(0);

// endregion -------------------------------------------------------------------
