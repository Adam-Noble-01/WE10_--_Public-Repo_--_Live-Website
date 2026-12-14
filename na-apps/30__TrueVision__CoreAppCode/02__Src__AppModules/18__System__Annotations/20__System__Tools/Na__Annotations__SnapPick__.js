// =============================================================================
// TRUEVISION3D - ANNOTATIONS - WHERE A POINTER LANDS: THE GRID, OR A VERTEX
// =============================================================================
//
// FILE       : Na__Annotations__SnapPick__.js
// NAMESPACE  : Na__AnnSnap
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Turn a pointer over the model into a point for the modelling tools: on the 5 mm
//              world grid, or on a real corner of the model while Control is held
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - AS NOBLE DRAWING TOOLS IN SKETCHUP. Every pick is on the world grid, measured from the
//   model's origin. Holding Control snaps to vertices instead (Adam, 11-Dec-2026: "holding
//   control whilst pushing should allow for snapping to vertexes rather than the world grid").
// - WHAT COUNTS AS A VERTEX: a corner of the model's own geometry near the surface under the
//   pointer, and every corner of every drawn volume. The one nearest the pointer on the screen
//   wins, within a few pixels, so a corner can be picked from any side of it.
// - THE SURFACE IS THE PLANTS' PICK (Na__Vegetation__SurfacePick__.js): what is really on the
//   screen, layers and section cuts honoured, through a BVH. A drawn volume is a surface too,
//   found by the sums, so one volume can be drawn on another.
//
// FRAMES:
// - The model's world is metres. Everything handed back is mm in three.js axes: on the grid,
//   whole mm at a vertex.
//
// INTEGRATION:
// - Used by ./Na__Annotations__VolumeTool__.js, ./Na__Annotations__PushPullTool__.js and
//   ./Na__Annotations__NoteTool__.js. Needs Na__VegTools__Prepare to have run (it starts the pick).
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/20__System__Tools/Na__Annotations__SnapPick__.js 0.0.2 (ValeVision3D v2.99.36)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header, console prefix and the tool key's action name apart)
// - Divergences   : none in behaviour. Control is the 3D Model tab file's TrueVision__ToolKeys__VertexSnapHold.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - Snap modes (Adam, 11-Dec-2026: "add different snap modes (vertex, edge, and face mode) and
//   then the ability to toggle all on and off independently"): Vertex, Edge and Face, each on
//   or off, kept per browser. Na__AnnSnap__ObjectNear finds what the modes that are on allow,
//   a vertex before an edge before a face. Control still reaches for a vertex whatever is on.
// - Edges are found from the mesh under the pointer: a triangle side that two triangles of one
//   flat face share is a diagonal nobody modelled, and is left out.
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Shared Pick and Overlay, and This System's Sums
    // ------------------------------------------------------------
    import { Na__VegPick__RayAt, Na__VegPick__AtPointer } from '../../24__System__Vegetation/20__System__Tools/Na__Vegetation__SurfacePick__.js';
    import { Na__VegOverlay__ToScreen } from '../../24__System__Vegetation/20__System__Tools/Na__Vegetation__ToolOverlay__.js';
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the held key, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__IsModifierHeld } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    import {
        Na__AnnBox__SnapMm,
        Na__AnnBox__SnapPointMm,
        Na__AnnBox__RayBox,
        Na__AnnBox__RayPlane,
        Na__AnnBox__Corners,
        Na__AnnBox__Edges
    } from '../02__Core__Data/Na__Annotations__VolumeMaths__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Held Key's Name, and a Limit on One Search
    // ------------------------------------------------------------
    const Na__AnnSnap__HOLD_KEY     = 'TrueVision__ToolKeys__VertexSnapHold';  // <-- Control, in Na__Hotkeys__3dModelTab__.json
    const Na__AnnSnap__MAX_VERTICES = 6000;                                    // <-- Corners weighed in one search: more than any wall end has
    const Na__AnnSnap__AROUND       = [[-1, -1], [1, -1], [-1, 1], [1, 1]];    // <-- Beside the pointer, in snap reaches: the meshes a corner may belong to
    const Na__AnnSnap__FLUSH_MM     = 25;                                      // <-- How far behind the model a volume's face may sit and still be picked
    const Na__AnnSnap__MAX_TRIANGLES = 400000;                                 // <-- Triangles of one mesh looked through for edges in one search
    const Na__AnnSnap__MAX_EDGES    = 2000;                                    // <-- Triangle sides weighed in one search
    const Na__AnnSnap__MODES        = ['Vertex', 'Edge', 'Face'];              // <-- The snap modes, in the order they are tried and shown
    const Na__AnnSnap__STORE_KEY    = 'Na__Annotations__SnapModes';            // <-- Each person's own ticks, in their browser
    // ------------------------------------------------------------

    // MODULE VARIABLES | What Is Reused, and Where the Volumes Are
    // ------------------------------------------------------------
    const Na__AnnSnap__Inverse = new THREE.Matrix4();
    const Na__AnnSnap__Local   = new THREE.Vector3();
    const Na__AnnSnap__World   = new THREE.Vector3();
    const Na__AnnSnap__State   = {
        context : null,
        config  : null,                                                        // <-- Annotations__ModellingTools__Config
        boxes   : () => [],                                                    // <-- Every drawn volume: [{ uid, box }] in mm
        modes   : null                                                         // <-- { Vertex, Edge, Face }, each true or false, once read
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Rays and Surfaces
// -----------------------------------------------------------------------------

    // FUNCTION | Say Where the Model and the Volumes Are
    // ------------------------------------------------------------
    // config: Na__Annotations__AppConfig__.json. boxes(): every drawn volume now, [{ uid, box }].
    // ------------------------------------------------------------
    function Na__AnnSnap__Prepare(context, config, boxes) {
        Na__AnnSnap__State.context = context;
        Na__AnnSnap__State.config  = config.Annotations__ModellingTools__Config;
        Na__AnnSnap__State.boxes   = boxes || (() => []);
    }
    // ------------------------------------------------------------


    // FUNCTION | Which Snap Modes Are On: { Vertex, Edge, Face }
    // ------------------------------------------------------------
    // The config says how a new browser starts; after that each person's own ticks are kept.
    // ------------------------------------------------------------
    function Na__AnnSnap__GetModes() {
        const state = Na__AnnSnap__State;
        if (!state.modes) {
            const start = (state.config && state.config.Annotations__ModellingTools__SnapModes) || {};
            let kept = {};
            try { kept = JSON.parse(window.localStorage.getItem(Na__AnnSnap__STORE_KEY) || '{}') || {}; } catch (error) { kept = {}; }
            state.modes = {};
            Na__AnnSnap__MODES.forEach((name) => { state.modes[name] = typeof kept[name] === 'boolean' ? kept[name] : start[name] === true; });
        }
        return Object.assign({}, state.modes);
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn One Snap Mode On or Off
    // ------------------------------------------------------------
    function Na__AnnSnap__SetMode(name, isOn) {
        if (Na__AnnSnap__MODES.indexOf(name) === -1) return Na__AnnSnap__GetModes();
        Na__AnnSnap__GetModes();
        Na__AnnSnap__State.modes[name] = isOn === true;
        try { window.localStorage.setItem(Na__AnnSnap__STORE_KEY, JSON.stringify(Na__AnnSnap__State.modes)); } catch (error) { /* A browser that keeps nothing: the tick holds for this visit */ }
        return Na__AnnSnap__GetModes();
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Vertex Key Held on This Event?
    // ------------------------------------------------------------
    function Na__AnnSnap__WantsVertex(event) {
        return Na__ModelKeys__IsModifierHeld(event, Na__AnnSnap__HOLD_KEY);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Ray Through a Pointer, in mm: { origin, direction }, or Null
    // ------------------------------------------------------------
    function Na__AnnSnap__RayMm(event) {
        const ray = Na__VegPick__RayAt(event.clientX, event.clientY);
        if (!ray) return null;
        return {
            origin    : [ray.origin.x * 1000, ray.origin.y * 1000, ray.origin.z * 1000],
            direction : [ray.direction.x, ray.direction.y, ray.direction.z]
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Drawn Volume a Ray Strikes First: { uid, axis, side, point, distance }, or Null
    // ------------------------------------------------------------
    // ray in mm, as Na__AnnSnap__RayMm gives it. exceptUid: a volume to look straight through.
    // ------------------------------------------------------------
    function Na__AnnSnap__VolumeUnder(ray, exceptUid) {
        let best = null;
        Na__AnnSnap__State.boxes().forEach((row) => {
            if (row.uid === exceptUid || !row.box) return;
            const hit = Na__AnnBox__RayBox(ray.origin, ray.direction, row.box);
            if (hit && (!best || hit.distance < best.distance)) best = { uid : row.uid, axis : hit.axis, side : hit.side, point : hit.point, distance : hit.distance, box : row.box };
        });
        return best;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Volume Face That Can Be Seen Under a Pointer: { uid, axis, side, box }, or Null
    // ------------------------------------------------------------
    // A volume behind the model is not picked: what is lit is what can be seen. A face drawn
    // flush on a wall is level with it, give or take the pick's rounding, and still counts.
    // ------------------------------------------------------------
    function Na__AnnSnap__FaceUnder(event) {
        const ray = Na__AnnSnap__RayMm(event);
        if (!ray) return null;
        const volume = Na__AnnSnap__VolumeUnder(ray, '');
        if (!volume) return null;
        const model = Na__VegPick__AtPointer(event.clientX, event.clientY);
        if (model) {
            const distance = Math.hypot(model.point.x * 1000 - ray.origin[0], model.point.y * 1000 - ray.origin[1], model.point.z * 1000 - ray.origin[2]);
            if (distance + Na__AnnSnap__FLUSH_MM < volume.distance) return null;   // <-- The model is in front of it
        }
        return { uid : volume.uid, axis : volume.axis, side : volume.side, box : volume.box, point : volume.point };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What Is Under a Pointer: the Model or a Volume, Whichever Is Nearer
    // ------------------------------------------------------------
    // Returns { pointMm, normal, mesh, volume } or null. normal faces whoever is looking.
    // exceptUid: a volume looked straight through. The one being pushed grows under the pointer,
    // and would hide the model whose corners the push is reaching for.
    // ------------------------------------------------------------
    function Na__AnnSnap__SurfaceUnder(event, ray, exceptUid) {
        const model  = Na__VegPick__AtPointer(event.clientX, event.clientY);
        const volume = Na__AnnSnap__VolumeUnder(ray, exceptUid || '');
        let modelMm = null, modelDistance = Infinity;
        if (model) {
            modelMm = [model.point.x * 1000, model.point.y * 1000, model.point.z * 1000];
            modelDistance = Math.hypot(modelMm[0] - ray.origin[0], modelMm[1] - ray.origin[1], modelMm[2] - ray.origin[2]);
        }
        if (volume && volume.distance < modelDistance) {
            const normal = [0, 0, 0];
            normal[volume.axis] = volume.side;
            return { pointMm : volume.point, normal, mesh : null, volume };
        }
        if (model) return { pointMm : modelMm, normal : [model.normal.x, model.normal.y, model.normal.z], mesh : model.mesh, volume : null };
        return null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Vertices
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Mesh's Own Corners Near a World Point, in mm, Added to a List
    // ------------------------------------------------------------
    // A whitecard's faces are exported as triangles between the face's real corners, so every
    // vertex of the mesh is a corner somebody modelled.
    // ------------------------------------------------------------
    function Na__AnnSnap__MeshCornersNear(mesh, pointMm, radiusMm, out) {
        const geometry = mesh && mesh.geometry;
        const position = geometry && geometry.attributes && geometry.attributes.position;
        if (!position || mesh.isInstancedMesh) return;
        Na__AnnSnap__Inverse.copy(mesh.matrixWorld).invert();
        Na__AnnSnap__Local.set(pointMm[0] / 1000, pointMm[1] / 1000, pointMm[2] / 1000).applyMatrix4(Na__AnnSnap__Inverse);
        const scale  = mesh.matrixWorld.getMaxScaleOnAxis() || 1;
        const radius = (radiusMm / 1000) / scale;
        const limit  = radius * radius;
        const lx = Na__AnnSnap__Local.x, ly = Na__AnnSnap__Local.y, lz = Na__AnnSnap__Local.z;
        const plain = !position.isInterleavedBufferAttribute && !position.normalized && position.itemSize === 3;
        const array = position.array;
        const count = position.count;
        for (let i = 0; i < count && out.length < Na__AnnSnap__MAX_VERTICES; i++) {
            const x = plain ? array[i * 3]     : position.getX(i);
            const y = plain ? array[i * 3 + 1] : position.getY(i);
            const z = plain ? array[i * 3 + 2] : position.getZ(i);
            const dx = x - lx, dy = y - ly, dz = z - lz;
            if (dx * dx + dy * dy + dz * dz > limit) continue;
            Na__AnnSnap__World.set(x, y, z).applyMatrix4(mesh.matrixWorld);
            out.push([Na__AnnSnap__World.x * 1000, Na__AnnSnap__World.y * 1000, Na__AnnSnap__World.z * 1000]);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Meshes a Snap May Belong to: [{ mesh, pointMm }], Each Mesh Once
    // ------------------------------------------------------------
    // A corner or an edge is where two things meet, and the pointer is on only one of them: the
    // model a snap's reach to each side of the pointer is weighed too.
    // ------------------------------------------------------------
    function Na__AnnSnap__MeshesNear(event, surface) {
        const reach  = Na__AnnSnap__State.config.Annotations__ModellingTools__VertexSnapPx;
        const meshes = new Set();
        const rows   = [];
        if (surface && surface.mesh) {
            meshes.add(surface.mesh);
            rows.push({ mesh : surface.mesh, pointMm : surface.pointMm });
        }
        for (let i = 0; i < Na__AnnSnap__AROUND.length; i++) {
            const beside = Na__VegPick__AtPointer(event.clientX + Na__AnnSnap__AROUND[i][0] * reach, event.clientY + Na__AnnSnap__AROUND[i][1] * reach);
            if (!beside || !beside.mesh || meshes.has(beside.mesh)) continue;
            meshes.add(beside.mesh);
            rows.push({ mesh : beside.mesh, pointMm : [beside.point.x * 1000, beside.point.y * 1000, beside.point.z * 1000] });
        }
        return rows;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Vertex Nearest a Pointer on the Screen, in Whole mm, or Null
    // ------------------------------------------------------------
    // surface: what Na__AnnSnap__SurfaceUnder found, or null over open space (then only volume
    // corners are weighed). exceptUid: a volume whose own corners are left out, because a face
    // being pushed must not snap to itself. near: Na__AnnSnap__MeshesNear's rows, when the
    // caller already has them.
    // ------------------------------------------------------------
    function Na__AnnSnap__VertexNear(event, surface, exceptUid, near) {
        const state  = Na__AnnSnap__State;
        const config = state.config;
        const rect   = state.context.renderer.domElement.getBoundingClientRect();
        const px = event.clientX - rect.left, py = event.clientY - rect.top;
        const candidates = [];
        const reach  = Na__AnnSnap__WantsVertex(event) ? config.Annotations__ModellingTools__VertexSnapPx : config.Annotations__ModellingTools__VertexNearPx;   // <-- Control reaches further than a snap that is always on
        const search = config.Annotations__ModellingTools__VertexSearchMm;
        (near || Na__AnnSnap__MeshesNear(event, surface)).forEach((row) => Na__AnnSnap__MeshCornersNear(row.mesh, row.pointMm, search, candidates));
        state.boxes().forEach((row) => {
            if (row.uid === exceptUid || !row.box) return;
            Na__AnnBox__Corners(row.box).forEach((corner) => candidates.push(corner));
        });

        let best = null, bestDistance = reach * reach;
        for (let i = 0; i < candidates.length; i++) {
            const corner = candidates[i];
            const screen = Na__VegOverlay__ToScreen(corner[0] / 1000, corner[1] / 1000, corner[2] / 1000);
            if (!screen) continue;
            const dx = screen.x - px, dy = screen.y - py;
            const distance = dx * dx + dy * dy;
            if (distance <= bestDistance) { bestDistance = distance; best = corner; }
        }
        return best ? [Math.round(best[0]), Math.round(best[1]), Math.round(best[2])] : null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Edges
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Point of a Mesh, in World mm
    // ------------------------------------------------------------
    function Na__AnnSnap__WorldMm(mesh, x, y, z) {
        Na__AnnSnap__World.set(x, y, z).applyMatrix4(mesh.matrixWorld);
        return [Na__AnnSnap__World.x * 1000, Na__AnnSnap__World.y * 1000, Na__AnnSnap__World.z * 1000];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Square of How Far a Point Is from a Segment
    // ------------------------------------------------------------
    function Na__AnnSnap__PointSegmentSq(px, py, pz, ax, ay, az, bx, by, bz) {
        const dx = bx - ax, dy = by - ay, dz = bz - az;
        const length = dx * dx + dy * dy + dz * dz;
        let t = length > 0 ? ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / length : 0;
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        const qx = ax + dx * t - px, qy = ay + dy * t - py, qz = az + dz * t - pz;
        return qx * qx + qy * qy + qz * qz;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Mesh's Triangle Sides Near a World Point, Added to a List
    // ------------------------------------------------------------
    // Each side is { a, b, c, normal }: its two ends and the triangle's third corner in world mm,
    // and the triangle's unit normal. A wall is two triangles whose corners are metres apart, so
    // a side is weighed by how near the point it passes, never by where its ends are.
    // ------------------------------------------------------------
    function Na__AnnSnap__MeshSidesNear(mesh, pointMm, radiusMm, out) {
        const geometry = mesh && mesh.geometry;
        const position = geometry && geometry.attributes && geometry.attributes.position;
        if (!position || mesh.isInstancedMesh || position.isInterleavedBufferAttribute || position.normalized || position.itemSize !== 3) return;
        Na__AnnSnap__Inverse.copy(mesh.matrixWorld).invert();
        Na__AnnSnap__Local.set(pointMm[0] / 1000, pointMm[1] / 1000, pointMm[2] / 1000).applyMatrix4(Na__AnnSnap__Inverse);
        const scale  = mesh.matrixWorld.getMaxScaleOnAxis() || 1;
        const radius = (radiusMm / 1000) / scale;
        const limit  = radius * radius;
        const lx = Na__AnnSnap__Local.x, ly = Na__AnnSnap__Local.y, lz = Na__AnnSnap__Local.z;
        const array = position.array;
        const index = geometry.index ? geometry.index.array : null;
        const count = Math.min(Math.floor((index ? index.length : position.count) / 3), Na__AnnSnap__MAX_TRIANGLES);
        const t = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (let i = 0; i < count && out.length < Na__AnnSnap__MAX_EDGES; i++) {
            for (let k = 0; k < 3; k++) {
                const at = (index ? index[i * 3 + k] : i * 3 + k) * 3;
                t[k * 3] = array[at]; t[k * 3 + 1] = array[at + 1]; t[k * 3 + 2] = array[at + 2];
            }
            if (Math.min(t[0], t[3], t[6]) > lx + radius || Math.max(t[0], t[3], t[6]) < lx - radius) continue;
            if (Math.min(t[1], t[4], t[7]) > ly + radius || Math.max(t[1], t[4], t[7]) < ly - radius) continue;
            if (Math.min(t[2], t[5], t[8]) > lz + radius || Math.max(t[2], t[5], t[8]) < lz - radius) continue;
            let corners = null, normal = null;
            for (let k = 0; k < 3; k++) {
                const a = k * 3, b = ((k + 1) % 3) * 3, c = ((k + 2) % 3) * 3;
                if (Na__AnnSnap__PointSegmentSq(lx, ly, lz, t[a], t[a + 1], t[a + 2], t[b], t[b + 1], t[b + 2]) > limit) continue;
                if (!corners) {
                    corners = [Na__AnnSnap__WorldMm(mesh, t[0], t[1], t[2]), Na__AnnSnap__WorldMm(mesh, t[3], t[4], t[5]), Na__AnnSnap__WorldMm(mesh, t[6], t[7], t[8])];
                    const ux = corners[1][0] - corners[0][0], uy = corners[1][1] - corners[0][1], uz = corners[1][2] - corners[0][2];
                    const vx = corners[2][0] - corners[0][0], vy = corners[2][1] - corners[0][1], vz = corners[2][2] - corners[0][2];
                    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
                    const size = Math.hypot(nx, ny, nz);
                    if (size === 0) break;                                     // <-- A triangle with no area has no edges worth a snap
                    normal = [nx / size, ny / size, nz / size];
                }
                out.push({ a : corners[k], b : corners[(k + 1) % 3], c : corners[(k + 2) % 3], normal });
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Sides Somebody Modelled: No Diagonal of a Flat Face
    // ------------------------------------------------------------
    // A flat face is exported as triangles, and the side two of them share across the face is
    // nobody's edge. It shows as one side, twice, from two triangles on one plane whose third
    // corners differ. The same triangle twice (a face and its back) is still a real edge.
    // ------------------------------------------------------------
    function Na__AnnSnap__RealSides(sides) {
        const byEnds = new Map();
        sides.forEach((side) => {
            const one = Math.round(side.a[0]) + ',' + Math.round(side.a[1]) + ',' + Math.round(side.a[2]);
            const two = Math.round(side.b[0]) + ',' + Math.round(side.b[1]) + ',' + Math.round(side.b[2]);
            const key = one < two ? one + '|' + two : two + '|' + one;
            if (!byEnds.has(key)) byEnds.set(key, []);
            byEnds.get(key).push(side);
        });
        const real = [];
        byEnds.forEach((list) => {
            for (let i = 0; i < list.length; i++) {
                for (let j = i + 1; j < list.length; j++) {
                    const flat = Math.abs(list[i].normal[0] * list[j].normal[0] + list[i].normal[1] * list[j].normal[1] + list[i].normal[2] * list[j].normal[2]) > 0.999;
                    const apart = Math.hypot(list[i].c[0] - list[j].c[0], list[i].c[1] - list[j].c[1], list[i].c[2] - list[j].c[2]) > 1;
                    if (flat && apart) return;
                }
            }
            real.push(list[0]);
        });
        return real;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Point of a Segment Nearest a Ray, in mm
    // ------------------------------------------------------------
    function Na__AnnSnap__RaySegment(ray, a, b) {
        const d = ray.direction;
        const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
        const rx = ray.origin[0] - a[0], ry = ray.origin[1] - a[1], rz = ray.origin[2] - a[2];
        const along  = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
        const length = ex * ex + ey * ey + ez * ez;
        if (length === 0) return a.slice();
        const f = ex * rx + ey * ry + ez * rz;
        const c = d[0] * rx + d[1] * ry + d[2] * rz;
        const both = d[0] * ex + d[1] * ey + d[2] * ez;
        const denominator = along * length - both * both;
        const s = denominator > 1e-9 ? (both * f - c * length) / denominator : 0;
        let t = (both * s + f) / length;
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        return [a[0] + ex * t, a[1] + ey * t, a[2] + ez * t];
    }
    // ------------------------------------------------------------


    // FUNCTION | The Point of an Edge Nearest a Pointer on the Screen, in Whole mm, or Null
    // ------------------------------------------------------------
    // Edges of the model near the pointer and of every drawn volume but exceptUid. Along a level
    // or upright edge the point is put on the world grid, so a pick on an edge is still a round
    // number the way along it; on a raking edge it is where the pointer is.
    // ------------------------------------------------------------
    function Na__AnnSnap__EdgeNear(event, ray, surface, exceptUid, near) {
        const state  = Na__AnnSnap__State;
        const config = state.config;
        const rect   = state.context.renderer.domElement.getBoundingClientRect();
        const px = event.clientX - rect.left, py = event.clientY - rect.top;
        const reach  = config.Annotations__ModellingTools__EdgeSnapPx;
        const search = config.Annotations__ModellingTools__VertexSearchMm;
        const found  = [];
        (near || Na__AnnSnap__MeshesNear(event, surface)).forEach((row) => Na__AnnSnap__MeshSidesNear(row.mesh, row.pointMm, search, found));
        const sides = Na__AnnSnap__RealSides(found);
        state.boxes().forEach((row) => {
            if (row.uid === exceptUid || !row.box) return;
            Na__AnnBox__Edges(row.box).forEach((edge) => sides.push({ a : edge.a, b : edge.b }));
        });

        let best = null, bestSide = null, bestDistance = reach * reach;
        for (let i = 0; i < sides.length; i++) {
            const point  = Na__AnnSnap__RaySegment(ray, sides[i].a, sides[i].b);
            const screen = Na__VegOverlay__ToScreen(point[0] / 1000, point[1] / 1000, point[2] / 1000);
            if (!screen) continue;
            const dx = screen.x - px, dy = screen.y - py;
            const distance = dx * dx + dy * dy;
            if (distance <= bestDistance) { bestDistance = distance; best = point; bestSide = sides[i]; }
        }
        if (!best) return null;
        const runs = [0, 1, 2].filter((axis) => Math.abs(bestSide.a[axis] - bestSide.b[axis]) > 0.5);
        if (runs.length === 1) {
            const axis = runs[0];
            const low = Math.min(bestSide.a[axis], bestSide.b[axis]), high = Math.max(bestSide.a[axis], bestSide.b[axis]);
            best = bestSide.a.slice();
            best[axis] = Math.min(high, Math.max(low, Na__AnnBox__SnapMm(Na__AnnSnap__RaySegment(ray, bestSide.a, bestSide.b)[axis], config.Annotations__ModellingTools__GridMm)));
        }
        return [Math.round(best[0]), Math.round(best[1]), Math.round(best[2])];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Pick
// -----------------------------------------------------------------------------

    // FUNCTION | What the Snap Modes That Are On Find at a Pointer: { pointMm, kind, normal }, or Null
    // ------------------------------------------------------------
    // kind is 'vertex', 'edge' or 'face', tried in that order. Control held reaches for a vertex
    // whatever is ticked. A face's point is exactly on the face (whole mm across it, the world
    // grid along it); normal is that face's, and null for a vertex or an edge. Null means
    // nothing was found, and the caller falls back to the world grid.
    // ------------------------------------------------------------
    function Na__AnnSnap__ObjectNear(event, ray, surface, exceptUid) {
        const modes = Na__AnnSnap__GetModes();
        const wantsVertex = modes.Vertex || Na__AnnSnap__WantsVertex(event);
        if (!wantsVertex && !modes.Edge && !modes.Face) return null;
        const near = (wantsVertex || modes.Edge) ? Na__AnnSnap__MeshesNear(event, surface) : null;
        if (wantsVertex) {
            const vertex = Na__AnnSnap__VertexNear(event, surface, exceptUid, near);
            if (vertex) return { pointMm : vertex, kind : 'vertex', normal : null };
        }
        if (modes.Edge) {
            const edge = Na__AnnSnap__EdgeNear(event, ray, surface, exceptUid, near);
            if (edge) return { pointMm : edge, kind : 'edge', normal : null };
        }
        if (modes.Face && surface) {
            const point = Na__AnnBox__SnapPointMm(surface.pointMm, Na__AnnSnap__State.config.Annotations__ModellingTools__GridMm);
            const across = [0, 1, 2].find((axis) => Math.abs(surface.normal[axis]) > 0.999);
            if (across === undefined) return { pointMm : surface.pointMm.map((value) => Math.round(value)), kind : 'face', normal : surface.normal };
            point[across] = Math.round(surface.pointMm[across]);
            return { pointMm : point, kind : 'face', normal : surface.normal };
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Snap at a Pointer While a Volume Is Held: { pointMm, kind, normal }, or Null
    // ------------------------------------------------------------
    // exceptUid: the held volume, looked straight through and never snapped to.
    // ------------------------------------------------------------
    function Na__AnnSnap__SnapUnder(event, ray, exceptUid) {
        const modes = Na__AnnSnap__GetModes();
        if (!modes.Vertex && !modes.Edge && !modes.Face && !Na__AnnSnap__WantsVertex(event)) return null;
        return Na__AnnSnap__ObjectNear(event, ray, Na__AnnSnap__SurfaceUnder(event, ray, exceptUid), exceptUid);
    }
    // ------------------------------------------------------------


    // FUNCTION | Where a Pointer Lands
    // ------------------------------------------------------------
    // Returns { pointMm, kind, normal, ray, surface } or null off the canvas. kind:
    //   'vertex' a corner, exactly where it is (Vertex snap on, or Control held);
    //   'edge'   a point of an edge (Edge snap on);
    //   'face'   exactly on the face under the pointer (Face snap on);
    //   'grid'   the surface under the pointer, on the world grid;
    //   'ground' open space: the level plane at the config's height, on the grid.
    // normal: the surface's, facing whoever is looking, or straight up over open space.
    // ------------------------------------------------------------
    function Na__AnnSnap__Pick(event) {
        const config = Na__AnnSnap__State.config;
        const ray = Na__AnnSnap__RayMm(event);
        if (!ray) return null;
        const grid    = config.Annotations__ModellingTools__GridMm;
        const surface = Na__AnnSnap__SurfaceUnder(event, ray);

        const snap = Na__AnnSnap__ObjectNear(event, ray, surface, '');
        if (snap) return { pointMm : snap.pointMm, kind : snap.kind, normal : surface ? surface.normal : [0, 1, 0], ray, surface };
        if (surface) return { pointMm : Na__AnnBox__SnapPointMm(surface.pointMm, grid), kind : 'grid', normal : surface.normal, ray, surface };

        const ground = Na__AnnBox__RayPlane(ray.origin, ray.direction, 1, config.Annotations__ModellingTools__OpenGroundPlaneMm);
        if (!ground) return { pointMm : null, kind : '', normal : [0, 1, 0], ray, surface : null };
        return { pointMm : Na__AnnBox__SnapPointMm(ground, grid), kind : 'ground', normal : [0, 1, 0], ray, surface : null };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Snap Pick API
    // ------------------------------------------------------------
    export {
        Na__AnnSnap__Prepare,
        Na__AnnSnap__GetModes,
        Na__AnnSnap__SetMode,
        Na__AnnSnap__WantsVertex,
        Na__AnnSnap__RayMm,
        Na__AnnSnap__VolumeUnder,
        Na__AnnSnap__FaceUnder,
        Na__AnnSnap__SurfaceUnder,
        Na__AnnSnap__VertexNear,
        Na__AnnSnap__EdgeNear,
        Na__AnnSnap__ObjectNear,
        Na__AnnSnap__SnapUnder,
        Na__AnnSnap__Pick
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
