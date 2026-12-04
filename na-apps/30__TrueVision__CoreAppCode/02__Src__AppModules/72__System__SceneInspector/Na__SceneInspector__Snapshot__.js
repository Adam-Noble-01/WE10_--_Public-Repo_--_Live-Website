// =============================================================================
// SCENE INSPECTOR - DATA - SCENE SNAPSHOT
// =============================================================================
//
// FILE       : Na__SceneInspector__Snapshot__.js
// NAMESPACE  : Na__SiSnap
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : One pass over the live scene: every node's identity, what it is and what it costs
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Na__SiSnap__Take(scene) walks the scene once and returns a plain, JSON-safe
//   snapshot: a flat depth-first array of nodes (identity, classification, own and
//   total cost), the scene's materials, textures and geometries with their users and
//   duplicates, the totals, and group roll-ups for the inspector's group-by and
//   colour-by.
// - The walk is spread across tasks: it works in slices of SliceBudgetMs and yields
//   between them (a MessageChannel, so a hidden main window does not slow it to one
//   slice a second), so a big scene never freezes the page. Meta.longestSliceMs is
//   the longest block of work a person could feel.
// - It reads the scene and changes nothing that is drawn. It does two things three.js
//   itself does: scene.updateMatrixWorld() first, as every renderer.render does (an
//   object added since the last frame has a stale matrix until then), and it fills a
//   geometry's own boundingBox when three.js has not computed it yet.
// - The Object3D, material, texture and geometry objects are kept beside the
//   snapshot in a WeakMap, read with ObjectAt, MaterialAt, TextureAt, GeometryAt, so
//   the snapshot itself exports as JSON as it stands.
// - Objects the inspector put in the scene itself (userData.Na__SceneInspectorOwned,
//   its selection outline) are left out with everything under them.
// - Na__SiSnap__MeasureOf(node, key, 'own'|'total') is the one place a measure is
//   read (tris, verts, draws, mats, memMb, lines), so no two views disagree.
// - Na__SiSnap__Signature(scene) is a cheap fingerprint (nodes, visible nodes, live
//   phase) for the shell's once-a-second stale check.
// - The app's category group pattern comes from the seams file, so this file is
//   the same in both apps.
//
// UNITS:
// - Triangles are as the GPU draws them: index count / 3, times instances (fat lines
//   are 6 triangles a segment), the same figure renderer.info counts for the same
//   objects. Vertices are stored vertices, not times instances.
// - Bytes: geometry arrays exactly (each array once per geometry); textures ESTIMATED
//   from size, format and type (x 4/3 with mipmaps, x 6 for a cube), marked Est.
// - The *Share fields divide a shared geometry's or texture's bytes among its users,
//   so they add up exactly to the scene totals (an honest treemap by memory).
// - Bounds are world axis-aligned boxes in integer mm, three.js axes, Y up.
//
// INTEGRATION:
// - Data shapes: the job's DataShapes note (Coding Monkey 02 is their authority).
// - Read by the Scene Inspector's shell, tree, views and charts. Imports three.js,
//   the design phase library (the live phase's root and id) and the app's seams.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version: identity, classification, own and total cost, materials,
//   textures, geometries, duplicates, totals, group roll-ups, sliced walk.
// - Frozen contract 0.0.2: materialCount in own and total, MeasureOf, Signature,
//   IndexOfUuid, MeasureKeys, CategoryKeys; the category pattern from the seams; the inspector's
//   own objects left out.
// - Frozen contract 0.0.3: meshTriangles (own, total, Totals, every Groups row) and the measure
//   keys tris (mesh triangles) and drawn (everything drawn); lineSegments in every Groups row;
//   a fat line's vertices 0; Totals.meshObjectCount beside lineObjectCount. A fat line whose
//   LineMaterial is hidden draws nothing and no longer counts its segments (SK02: DoorSwings,
//   ElementsForRemoval, ClearanceLines, Vegetation ProxyLines, 1,143 segments). Signature
//   folds in draw ranges and instance counts; Clear; compact JSON; "(Type)" for unnamed nodes.
// - Round 4 (board post 6, H1): a read while Heat in 3D is on is of the model, never
//   of the paint. Na__SiSnap__SetStandIn(fn) lets Heat say what each object really
//   wears (fn(object) -> its own material, or undefined); every material, texture,
//   draw call and memory figure reads through it.
// - V2 (board post 5): the live root comes from the seams' Na__SiSeam__LiveRoot when
//   the app gives it (ValeVision has no phase library), else the phase library.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | three.js, the Design Phase Library and the App's Seams
    // ------------------------------------------------------------
    import * as THREE from 'three';
    import { Na__PhaseLib__GetRoot, Na__PhaseLib__GetLiveId } from '../26__System__ToggleModelElements/Na__ModelGroup__PhaseLibrary__.js';
    import { Na__SiSeam__CATEGORY_PATTERN } from './Na__SceneInspector__AppSeams__.js';
    import * as Na__SiSeams from './Na__SceneInspector__AppSeams__.js';      // <-- For seams one app gives and the other may not (LiveRoot)
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Tunables
    // ------------------------------------------------------------
    const Na__SiSnap__Tunables = {
        SliceBudgetMs           : 8,                                             // <-- Work per slice before yielding to the page
        SliceCheckEveryNodes    : 32,                                            // <-- How often the clock is read inside a slice
        FootprintFloorM2        : 0.01,                                          // <-- Smallest footprint, so density stays finite
        DuplicateSamplePoints   : 4                                              // <-- Positions sampled into a geometry's duplicate key
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Category Group Names
    // ------------------------------------------------------------
    const Na__SiSnap__CategoryPattern = Na__SiSeam__CATEGORY_PATTERN;         // <-- The loader's category groups (one GLB each), from the seams
    const Na__SiSnap__StoreyWord      = 'Storey';                                // <-- Storey__<Storey>__<Cat>, the same in both apps
    const Na__SiSnap__RolePattern     = /__(MeshRoot|LineworkRoot)$/;            // <-- A category's mesh or linework root
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Bytes per Pixel by Format and Type
    // ------------------------------------------------------------
    const Na__SiSnap__ChannelsByFormat = new Map([
        [THREE.RGBAFormat, 4], [THREE.RedFormat, 1], [THREE.RGFormat, 2], [THREE.AlphaFormat, 1],
        [THREE.RGBAIntegerFormat, 4], [THREE.RedIntegerFormat, 1], [THREE.RGIntegerFormat, 2],
        [THREE.DepthFormat, 1], [THREE.DepthStencilFormat, 1]
    ]);
    const Na__SiSnap__BytesByType = new Map([
        [THREE.UnsignedByteType, 1], [THREE.ByteType, 1], [THREE.ShortType, 2], [THREE.UnsignedShortType, 2],
        [THREE.IntType, 4], [THREE.UnsignedIntType, 4], [THREE.FloatType, 4], [THREE.HalfFloatType, 2],
        [THREE.UnsignedInt248Type, 4]
    ]);
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Objects Kept Beside Each Snapshot, the Last One, the Run in Hand
    // ------------------------------------------------------------
    const Na__SiSnap__Objects = new WeakMap();                                   // <-- snapshot -> { objects, materials, textures, geometries, uuidToIndex }
    let   Na__SiSnap__Last    = null;
    let   Na__SiSnap__Running = null;                                            // <-- The promise of a walk in hand
    let   Na__SiSnap__Counter = 0;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Yield to the Page (a task, not throttled in a hidden tab like a timer)
    // ------------------------------------------------------------
    function Na__SiSnap__Yield() {
        return new Promise((resolve) => {
            const channel = new MessageChannel();
            channel.port1.onmessage = () => { channel.port1.close(); resolve(); };
            channel.port2.postMessage(0);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Empty Cost Block
    // ------------------------------------------------------------
    function Na__SiSnap__NewCost() {
        return {
            meshCount            : 0,
            drawCallsEst         : 0,
            triangles            : 0,                                            // <-- Everything drawn: meshes plus six a fat-line segment (held against renderer.info)
            meshTriangles        : 0,                                            // <-- Meshes and instanced meshes only (contract 0.0.3: TRIS)
            vertices             : 0,                                            // <-- Mesh vertices: a fat line's base quad is not counted
            lineSegments         : 0,
            points               : 0,
            materialCount        : 0,                                            // <-- Unique materials (total: in the whole subtree, not a sum)
            geometryBytes        : 0,
            geometryBytesShare   : 0,
            textureBytesShareEst : 0
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Add One Cost Block into Another
    // ------------------------------------------------------------
    function Na__SiSnap__AddCost(into, from) {
        into.meshCount            += from.meshCount;
        into.drawCallsEst         += from.drawCallsEst;
        into.triangles            += from.triangles;
        into.meshTriangles        += from.meshTriangles;
        into.vertices             += from.vertices;
        into.lineSegments         += from.lineSegments;
        into.points               += from.points;
        // materialCount is not additive: the walk counts unique materials itself
        into.geometryBytes        += from.geometryBytes;
        into.geometryBytesShare   += from.geometryBytesShare;
        into.textureBytesShareEst += from.textureBytesShareEst;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Node's Family
    // ------------------------------------------------------------
    function Na__SiSnap__FamilyOf(node) {
        if (node.isLineSegments2 || node.isLine2 || node.isWireframe) return 'line';     // <-- Fat lines are meshes underneath
        if (node.isInstancedMesh || node.isBatchedMesh)               return 'instanced';
        if (node.isMesh)                                              return 'mesh';
        if (node.isLine)                                              return 'line';
        if (node.isPoints)                                            return 'points';
        if (node.isLight)                                             return 'light';
        if (node.isCamera)                                            return 'camera';
        if (node.isScene || node.isGroup || node.type === 'Object3D') return 'group';
        return 'other';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is It Drawn by the Renderer?
    // ------------------------------------------------------------
    function Na__SiSnap__IsDrawable(node) {
        return !!(node.isMesh || node.isLine || node.isPoints || node.isSprite) && !!node.geometry;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Node's Materials as an Array
    // ------------------------------------------------------------
    function Na__SiSnap__MaterialsOf(node) {
        const material = Na__SiSnap__RealMaterialOf(node);
        if (!material) return [];
        return Array.isArray(material) ? material.filter(Boolean) : [material];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What an Object Really Wears (Heat in 3D's record while it is on)
    // ------------------------------------------------------------
    let Na__SiSnap__StandIn = null;                                            // <-- fn(object) -> its own material, or undefined
    function Na__SiSnap__RealMaterialOf(node) {
        if (Na__SiSnap__StandIn) {
            const own = Na__SiSnap__StandIn(node);
            if (own !== undefined) return own;
        }
        return node.material;
    }
    // ------------------------------------------------------------


    // FUNCTION | Let a Painter Say What Each Object Really Wears (null to stop)
    // ------------------------------------------------------------
    function Na__SiSnap__SetStandIn(fn) {
        Na__SiSnap__StandIn = typeof fn === 'function' ? fn : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | How Many Instances the Renderer Draws
    // ------------------------------------------------------------
    // An InstancedMesh draws node.count; an instanced geometry (fat lines) draws the
    // smaller of its instanceCount and what its instanced attributes hold, as
    // three.js's renderer does.
    // ------------------------------------------------------------
    function Na__SiSnap__InstanceCountOf(node) {
        if (node.isInstancedMesh) return Math.max(0, node.count | 0);
        const geometry = node.geometry;
        if (!geometry || !geometry.isInstancedBufferGeometry) return 1;
        let held = Infinity;
        for (const name in geometry.attributes) {
            const attribute = geometry.attributes[name];
            const isInstanced = attribute.isInstancedBufferAttribute || (attribute.isInterleavedBufferAttribute && attribute.data && attribute.data.isInstancedInterleavedBuffer);
            if (isInstanced) held = Math.min(held, attribute.count);
        }
        const wanted = Number.isFinite(geometry.instanceCount) ? geometry.instanceCount : Infinity;
        const count  = Math.min(wanted, held);
        return Number.isFinite(count) ? Math.max(0, count) : 1;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Element Count of a Range, Clipped to the Draw Range
    // ------------------------------------------------------------
    function Na__SiSnap__RangeCount(geometry, start, count, elementCount) {
        const drawStart = geometry.drawRange ? geometry.drawRange.start : 0;
        const drawCount = geometry.drawRange ? geometry.drawRange.count : Infinity;
        const from      = Math.max(start, drawStart);
        const to        = Math.min(start + count, drawStart + drawCount, elementCount);
        return Math.max(0, to - from);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What a Drawable Costs to Draw (calls, triangles, segments, points)
    // ------------------------------------------------------------
    function Na__SiSnap__DrawCostOf(node, materials) {
        const geometry     = node.geometry;
        const position     = geometry.attributes ? geometry.attributes.position : null;
        const elementCount = geometry.index ? geometry.index.count : (position ? position.count : 0);
        const instances    = Na__SiSnap__InstanceCountOf(node);
        const ranges       = [];

        // three.js draws a transparent double-sided material in two passes (back faces, then
        // front) unless it is forceSinglePass: two calls, the triangles drawn twice
        const passesOf = (material) => (material.transparent === true && material.side === THREE.DoubleSide && material.forceSinglePass !== true) ? 2 : 1;

        const worn = Na__SiSnap__RealMaterialOf(node);
        if (Array.isArray(worn) && geometry.groups && geometry.groups.length) {
            for (const group of geometry.groups) {
                const material = worn[group.materialIndex];
                if (!material || material.visible === false) continue;
                ranges.push({ count : Na__SiSnap__RangeCount(geometry, group.start, group.count, elementCount), passes : passesOf(material) });
            }
        } else if (materials.length && materials[0].visible !== false) {
            ranges.push({ count : Na__SiSnap__RangeCount(geometry, 0, Infinity, elementCount), passes : passesOf(materials[0]) });
        }

        const isFatLine = !!(node.isLineSegments2 || node.isLine2);
        const cost = { drawCalls : 0, triangles : 0, meshTriangles : 0, lineSegments : 0, points : 0, instances : instances, twoPass : false };
        for (const range of ranges) {
            const count = range.count;
            if (count <= 0 || instances <= 0) continue;
            cost.drawCalls += range.passes;                                      // <-- Calls as three.js issues them
            if (range.passes > 1 && (node.isMesh || node.isSprite)) cost.twoPass = true;
            if (node.isMesh || node.isSprite) {
                const triangles = Math.floor(count / 3) * instances;
                cost.triangles += triangles;
                if (!isFatLine) cost.meshTriangles += triangles;
            }
            else if (node.isLineSegments)     cost.lineSegments += Math.floor(count / 2) * instances;
            else if (node.isLineLoop)         cost.lineSegments += count * instances;
            else if (node.isLine)             cost.lineSegments += Math.max(0, count - 1) * instances;
            else if (node.isPoints)           cost.points += count * instances;
        }
        if (isFatLine && cost.drawCalls > 0) cost.lineSegments += instances;     // <-- Fat-line segments (6 triangles each), only when drawn: a hidden LineMaterial draws nothing
        return cost;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Geometry's Bytes (each array once)
    // ------------------------------------------------------------
    function Na__SiSnap__GeometryBytesOf(geometry) {
        const arrays = new Set();
        const take = (attribute) => {
            if (!attribute) return;
            const array = attribute.isInterleavedBufferAttribute ? (attribute.data && attribute.data.array) : attribute.array;
            if (array && array.byteLength) arrays.add(array);
        };
        for (const name in geometry.attributes) take(geometry.attributes[name]);
        for (const name in (geometry.morphAttributes || {})) for (const attribute of geometry.morphAttributes[name]) take(attribute);
        take(geometry.index);
        let bytes = 0;
        for (const array of arrays) bytes += array.byteLength;
        return bytes;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Texture's Size in Pixels
    // ------------------------------------------------------------
    function Na__SiSnap__TextureSizeOf(texture) {
        const image = texture.isCubeTexture && Array.isArray(texture.image) ? texture.image[0] : texture.image;
        if (!image) return { widthPx : 0, heightPx : 0, known : false };
        const width  = image.width || image.videoWidth || image.naturalWidth || 0;
        const height = image.height || image.videoHeight || image.naturalHeight || 0;
        return { widthPx : width, heightPx : height, known : width > 0 && height > 0 };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Texture's Estimated Bytes on the GPU
    // ------------------------------------------------------------
    function Na__SiSnap__TextureBytesEstOf(texture, size) {
        const isCube = !!(texture.isCubeTexture || (texture.image && Array.isArray(texture.image) && texture.image.length === 6));
        const faces  = isCube ? 6 : 1;

        if (texture.isCompressedTexture) {
            const mipmaps = texture.mipmaps || (texture.image && texture.image.mipmaps) || [];
            let bytes = 0;
            for (const level of mipmaps) bytes += (level && level.data && level.data.byteLength) || 0;
            return bytes * (texture.isCompressedArrayTexture ? 1 : faces);
        }
        if ((texture.isDataTexture || texture.isData3DTexture || texture.isDataArrayTexture) && texture.image && texture.image.data) {
            return texture.image.data.byteLength * (texture.generateMipmaps ? 4 / 3 : 1);
        }

        const channels = Na__SiSnap__ChannelsByFormat.get(texture.format) || 4;
        const bytesPer = Na__SiSnap__BytesByType.get(texture.type) || 1;
        const usesMips = texture.generateMipmaps && texture.minFilter !== THREE.LinearFilter && texture.minFilter !== THREE.NearestFilter;
        const depth    = (texture.image && texture.image.depth) || 1;
        return Math.round(size.widthPx * size.heightPx * depth * channels * bytesPer * faces * (usesMips ? 4 / 3 : 1));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Name of a three.js Constant
    // ------------------------------------------------------------
    const Na__SiSnap__ConstantNames = new Map();
    function Na__SiSnap__ConstantName(value, suffix) {
        const key = suffix + ':' + value;
        if (Na__SiSnap__ConstantNames.has(key)) return Na__SiSnap__ConstantNames.get(key);
        let found = String(value);
        for (const name in THREE) {
            if (name.endsWith(suffix) && THREE[name] === value) { found = name.slice(0, -suffix.length); break; }
        }
        Na__SiSnap__ConstantNames.set(key, found);
        return found;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Textures a Material Holds
    // ------------------------------------------------------------
    function Na__SiSnap__TexturesOf(material) {
        const found = [];
        for (const key in material) {
            const value = material[key];
            if (value && value.isTexture) found.push(value);
        }
        if (material.uniforms) {
            for (const key in material.uniforms) {
                const value = material.uniforms[key] && material.uniforms[key].value;
                if (value && value.isTexture && !found.includes(value)) found.push(value);
            }
        }
        return found;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Readable Label from a Category Key
    // ------------------------------------------------------------
    function Na__SiSnap__LabelOf(key) {
        return String(key || '')
            .replace(/^[A-Za-z0-9]+__/, '')                                       // <-- The app or Storey word in front
            .split('__')
            .map((part) => part.replace(/([a-z0-9])([A-Z])/g, '$1 $2'))
            .join(', ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read a Category Group's Name
    // ------------------------------------------------------------
    // Storey__GroundFloor__ProposedFixtures__MeshRoot -> storey GroundFloor, category
    // ProposedFixtures, role MeshRoot, key Storey__GroundFloor__ProposedFixtures.
    // TrueVision__MainBuildingModel__Proposed -> category MainBuildingModel__Proposed.
    // ------------------------------------------------------------
    function Na__SiSnap__ReadCategoryName(name) {
        if (!name || !Na__SiSnap__CategoryPattern.test(name)) return null;
        const roleMatch = name.match(Na__SiSnap__RolePattern);
        const key       = roleMatch ? name.slice(0, -roleMatch[0].length) : name;
        const parts     = key.split('__');
        if (parts[0] === Na__SiSnap__StoreyWord && parts.length >= 3) {
            return { key, storey : parts[1], category : parts.slice(2).join('__'), role : roleMatch ? roleMatch[1] : null };
        }
        return { key, storey : null, category : parts.slice(1).join('__'), role : roleMatch ? roleMatch[1] : null };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Grow a World Box by a Local Box Under a Matrix (m)
    // ------------------------------------------------------------
    function Na__SiSnap__GrowByLocalBox(bounds, box, matrix) {
        const e = matrix.elements;
        for (let corner = 0; corner < 8; corner++) {
            const x = (corner & 1) ? box.max.x : box.min.x;
            const y = (corner & 2) ? box.max.y : box.min.y;
            const z = (corner & 4) ? box.max.z : box.min.z;
            const w = e[3] * x + e[7] * y + e[11] * z + e[15] || 1;
            const wx = (e[0] * x + e[4] * y + e[8]  * z + e[12]) / w;
            const wy = (e[1] * x + e[5] * y + e[9]  * z + e[13]) / w;
            const wz = (e[2] * x + e[6] * y + e[10] * z + e[14]) / w;
            if (wx < bounds[0]) bounds[0] = wx; if (wy < bounds[1]) bounds[1] = wy; if (wz < bounds[2]) bounds[2] = wz;
            if (wx > bounds[3]) bounds[3] = wx; if (wy > bounds[4]) bounds[4] = wy; if (wz > bounds[5]) bounds[5] = wz;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Drawable's Local Box (three.js's own cache, filled if empty)
    // ------------------------------------------------------------
    function Na__SiSnap__LocalBoxOf(node) {
        try {
            if (node.isInstancedMesh || node.isBatchedMesh) {
                if (!node.boundingBox && typeof node.computeBoundingBox === 'function') node.computeBoundingBox();
                return node.boundingBox || null;
            }
            const geometry = node.geometry;
            if (!geometry) return null;
            if (!geometry.boundingBox && typeof geometry.computeBoundingBox === 'function') geometry.computeBoundingBox();
            const box = geometry.boundingBox;
            if (!box || !Number.isFinite(box.min.x) || !Number.isFinite(box.max.x)) return null;
            return box;
        } catch (error) {
            return null;                                                         // <-- A geometry three.js cannot box (no positions)
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Geometry's Duplicate Key
    // ------------------------------------------------------------
    function Na__SiSnap__GeometryKeyOf(geometry, vertices, indexCount) {
        const position = geometry.attributes ? geometry.attributes.position : null;
        const box      = geometry.boundingBox;
        const parts    = [vertices, indexCount];
        if (box && Number.isFinite(box.min.x)) {
            parts.push([box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].map((v) => Math.round(v * 1000)).join(','));
        }
        if (position && position.count > 0 && typeof position.getX === 'function') {
            const steps = Na__SiSnap__Tunables.DuplicateSamplePoints;
            for (let s = 0; s < steps; s++) {
                const i = Math.floor((position.count - 1) * s / Math.max(1, steps - 1));
                parts.push(Math.round(position.getX(i) * 10000) + ':' + Math.round(position.getY(i) * 10000) + ':' + Math.round(position.getZ(i) * 10000));
            }
        }
        return parts.join('|');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Walk
// -----------------------------------------------------------------------------

    // FUNCTION | Walk the Scene into a Snapshot (sliced)
    // ------------------------------------------------------------
    async function Na__SiSnap__Walk(scene, options) {
        const tunables   = Object.assign({}, Na__SiSnap__Tunables, options || {});
        const startedAt  = performance.now();
        let   sliceStart = startedAt;
        let   busyMs     = 0;
        let   longest    = 0;
        let   slices     = 1;

        // The clock inside a slice: yields when the budget is spent
        const maybeYield = async () => {
            const now = performance.now();
            if (now - sliceStart < tunables.SliceBudgetMs) return;
            const spent = now - sliceStart;
            busyMs += spent; if (spent > longest) longest = spent;
            await Na__SiSnap__Yield();
            slices += 1;
            sliceStart = performance.now();
        };

        const objects       = [];
        const nodes         = [];
        const materialIndex = new Map();     const materialsOut = [];  const materialObjects = [];
        const textureIndex  = new Map();     const texturesOut  = [];  const textureObjects  = [];
        const geometryIndex = new Map();     const geometriesOut = []; const geometryObjects = [];
        const nodeTextures  = [];                                                // <-- nodeIndex -> texture ids (unique)

        let liveRoot = null, liveId = null;
        try { liveRoot = Na__PhaseLib__GetRoot(); liveId = Na__PhaseLib__GetLiveId(); } catch (error) { /* no phase library yet */ }
        const seamLiveRoot = Na__SiSeams['Na__SiSeam__' + 'LiveRoot'];           // <-- V2: the app's own word for the root that holds the model
        if (typeof seamLiveRoot === 'function') { try { liveRoot = seamLiveRoot() || liveRoot; } catch (error) { /* keep the phase library's */ } }

        // World matrices as the next render will have them: renderer.render does exactly
        // this first. Without it, an object added since the last frame (planting arrives
        // last) still has the matrix it was made with, and its bounds come out wrong
        if (scene.matrixWorldAutoUpdate !== false) scene.updateMatrixWorld();

        // Register a texture once
        const takeTexture = (texture) => {
            if (textureIndex.has(texture)) return textureIndex.get(texture);
            const id   = texturesOut.length;
            const size = Na__SiSnap__TextureSizeOf(texture);
            textureIndex.set(texture, id);
            textureObjects.push(texture);
            texturesOut.push({
                textureId     : id,
                uuid          : texture.uuid,
                name          : texture.name || '',
                sourceUuid    : texture.source ? texture.source.uuid : null,
                widthPx       : size.widthPx,
                heightPx      : size.heightPx,
                sizeKnown     : size.known,
                formatName    : Na__SiSnap__ConstantName(texture.format, 'Format'),
                typeName      : Na__SiSnap__ConstantName(texture.type, 'Type'),
                hasMipmaps    : !!(texture.generateMipmaps || (texture.mipmaps && texture.mipmaps.length > 1)),
                isCompressed  : !!texture.isCompressedTexture,
                isCubeOrPmrem : !!(texture.isCubeTexture || texture.mapping === THREE.CubeUVReflectionMapping),
                isRenderTarget: !!texture.isRenderTargetTexture,
                bytesEst      : Na__SiSnap__TextureBytesEstOf(texture, size),
                materialIds   : [],
                userNodeCount : 0,
                duplicateKey  : '',
                duplicateOfId : -1
            });
            return id;
        };

        // Register a material once
        const takeMaterial = (material) => {
            if (materialIndex.has(material)) return materialIndex.get(material);
            const id = materialsOut.length;
            materialIndex.set(material, id);
            materialObjects.push(material);
            const textureIds = Na__SiSnap__TexturesOf(material).map(takeTexture);
            for (const textureId of textureIds) texturesOut[textureId].materialIds.push(id);
            const colourHex = material.color && material.color.isColor ? '#' + material.color.getHexString() : null;
            materialsOut.push({
                materialId      : id,
                uuid            : material.uuid,
                name            : material.name || '',
                type            : material.type,
                colourHex       : colourHex,
                opacity         : material.opacity,
                transparent     : !!material.transparent,
                side            : material.side,
                visible         : material.visible !== false,
                textureIds      : textureIds,
                userNodeCount   : 0,
                userNodeIndices : [],
                trianglesUsing  : 0,
                meshTrianglesUsing : 0,
                lineSegmentsUsing  : 0,
                isWater         : !!(material.userData && material.userData.na_isWater),
                duplicateKey    : [material.type, colourHex, material.opacity, !!material.transparent, material.side,
                                   material.roughness, material.metalness,
                                   material.emissive && material.emissive.isColor ? material.emissive.getHexString() : '',
                                   textureIds.map((t) => texturesOut[t].sourceUuid || texturesOut[t].uuid).sort().join('+')].join('|'),
                duplicateOfId   : -1
            });
            return id;
        };

        // Register a geometry once
        const takeGeometry = (geometry) => {
            if (geometryIndex.has(geometry)) return geometryIndex.get(geometry);
            const id         = geometriesOut.length;
            const position   = geometry.attributes ? geometry.attributes.position : null;
            const vertices   = position ? position.count : 0;
            const indexCount = geometry.index ? geometry.index.count : vertices;
            geometryIndex.set(geometry, id);
            geometryObjects.push(geometry);
            geometriesOut.push({
                geometryId      : id,
                uuid            : geometry.uuid,
                name            : geometry.name || '',
                vertices        : vertices,
                triangles       : Math.floor(indexCount / 3),
                isIndexed       : !!geometry.index,
                isInstanced     : !!geometry.isInstancedBufferGeometry,
                attributeNames  : Object.keys(geometry.attributes || {}),
                bytes           : Na__SiSnap__GeometryBytesOf(geometry),
                userNodeCount   : 0,
                userNodeIndices : [],
                duplicateKey    : '',                                            // <-- Filled once its box is known
                duplicateOfId   : -1
            });
            return id;
        };

        // Depth-first, preorder, children in their own order
        const stack = [{ node : scene, parentIndex : -1, depth : 0, path : '', context : { categoryKey : null, category : null, storey : null, role : null, categoryGroupIndex : -1, phaseGroupId : null, isAppObject : false, libraryAsset : null } }];
        let counter = 0;
        let skippedOwned = 0;
        const nodeMaterials = [];                                                // <-- nodeIndex -> Set of material ids under it (freed as it rolls up)

        while (stack.length) {
            const item    = stack.pop();
            const node    = item.node;
            if (node.userData && node.userData.Na__SceneInspectorOwned) { skippedOwned += 1; continue; }   // <-- The inspector's own outline and helpers
            const index   = nodes.length;
            const family  = Na__SiSnap__FamilyOf(node);
            const name    = node.name || '';
            const shown   = name || '(' + node.type + ')';                       // <-- As the tree shows it: "(Scene)", "(Mesh)"
            const path    = item.path ? item.path + ' / ' + shown : shown;
            const context = Object.assign({}, item.context);

            // Classification, inherited and then overridden by the node's own name
            if (item.depth === 1) context.isAppObject = node !== liveRoot;
            if (node === liveRoot) { context.phaseGroupId = liveId || 'live'; context.isAppObject = false; }
            const categoryName = Na__SiSnap__ReadCategoryName(name);
            if (categoryName) {
                if (categoryName.key !== context.categoryKey) context.categoryGroupIndex = index;
                context.categoryKey = categoryName.key;
                context.category    = categoryName.category;
                context.storey      = categoryName.storey;
                if (categoryName.role) context.role = categoryName.role;
            }
            const ownAsset = node.userData && node.userData.Na__LibraryAsset;
            if (ownAsset && typeof ownAsset === 'object') {
                context.libraryAsset = { code : ownAsset.Code || '', type : ownAsset.Type || '', category : ownAsset.Category || '', name : ownAsset.Name || '' };
            }

            // Ancestors' visibility
            const parentRecord     = item.parentIndex >= 0 ? nodes[item.parentIndex] : null;
            const visibleEffective = node.visible !== false && (!parentRecord || parentRecord.visibleEffective);

            const own = Na__SiSnap__NewCost();
            const record = {
                nodeIndex          : index,
                uuid               : node.uuid,
                name               : name,
                type               : node.type || 'Object3D',
                family             : family,
                parentIndex        : item.parentIndex,
                childIndices       : [],
                depth              : item.depth,
                path               : path,
                visible            : node.visible !== false,
                visibleEffective   : visibleEffective,
                layersMask         : node.layers ? node.layers.mask >>> 0 : 1,          // <-- A camera draws it only on a layer it shares
                category           : context.category,
                categoryKey        : context.categoryKey,
                categoryGroupIndex : context.categoryGroupIndex,
                storey             : context.storey,
                modelRole          : context.role,
                phaseGroupId       : context.phaseGroupId,
                isAppObject        : context.isAppObject,
                libraryAsset       : context.libraryAsset,
                libraryAssetIsOwn  : !!(ownAsset && typeof ownAsset === 'object'),
                instanceCount      : 1,
                isTwoPassTransparent : false,                                   // <-- Drawn twice (back, then front): its triangles count once, its calls twice
                isConsolidated     : !!(node.userData && node.userData.na_consolidated),
                geometryId         : -1,
                materialIds        : [],
                boundsMinMm        : null,
                boundsMaxMm        : null,
                footprintM2        : 0,
                densityTrisPerM2   : 0,
                own                : own,
                total              : null
            };

            // Bounds work in metres until the end, as a 6-number array
            record._bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

            if (Na__SiSnap__IsDrawable(node)) {
                const materials   = Na__SiSnap__MaterialsOf(node);
                const geometryId  = takeGeometry(node.geometry);
                const geometryOut = geometriesOut[geometryId];
                const drawCost    = Na__SiSnap__DrawCostOf(node, materials);
                const textureIds  = new Set();

                record.geometryId    = geometryId;
                record.materialIds   = materials.map(takeMaterial);
                record.instanceCount = drawCost.instances;
                record.isTwoPassTransparent = drawCost.twoPass;
                geometryOut.userNodeCount += 1;
                geometryOut.userNodeIndices.push(index);

                for (const materialId of record.materialIds) {
                    const materialOut = materialsOut[materialId];
                    if (materialOut.userNodeIndices[materialOut.userNodeIndices.length - 1] !== index) {
                        materialOut.userNodeCount += 1;
                        materialOut.userNodeIndices.push(index);
                        materialOut.trianglesUsing += drawCost.triangles;
                        materialOut.meshTrianglesUsing += drawCost.meshTriangles;
                        materialOut.lineSegmentsUsing  += drawCost.lineSegments;
                    }
                    for (const textureId of materialOut.textureIds) textureIds.add(textureId);
                }
                for (const textureId of textureIds) texturesOut[textureId].userNodeCount += 1;
                nodeTextures[index] = [...textureIds];

                nodeMaterials[index] = new Set(record.materialIds);
                own.materialCount = nodeMaterials[index].size;
                own.meshCount    = 1;
                own.drawCallsEst = drawCost.drawCalls;
                own.triangles    = drawCost.triangles;
                own.meshTriangles = drawCost.meshTriangles;
                own.vertices     = (node.isLineSegments2 || node.isLine2) ? 0 : geometryOut.vertices;   // <-- Contract 0.0.3: linework is measured in segments
                own.lineSegments = drawCost.lineSegments;
                own.points       = drawCost.points;
                own.geometryBytes = geometryOut.bytes;

                const box = Na__SiSnap__LocalBoxOf(node);
                if (box) Na__SiSnap__GrowByLocalBox(record._bounds, box, node.matrixWorld);
            }

            if (parentRecord) parentRecord.childIndices.push(index);
            nodes.push(record);
            objects.push(node);

            // Children pushed last first, so they come off in their own order
            const children = node.children || [];
            for (let c = children.length - 1; c >= 0; c--) {
                stack.push({ node : children[c], parentIndex : index, depth : item.depth + 1, path : path, context : context });
            }

            counter += 1;
            if (counter % tunables.SliceCheckEveryNodes === 0) await maybeYield();
        }

        // Scene-level textures (environment, background) belong to the scene node
        const sceneTextureIds = [];
        for (const texture of [scene.environment, scene.background]) {
            if (texture && texture.isTexture) {
                const id = takeTexture(texture);
                if (!sceneTextureIds.includes(id)) { sceneTextureIds.push(id); texturesOut[id].userNodeCount += 1; }
            }
        }
        if (sceneTextureIds.length) nodeTextures[0] = (nodeTextures[0] || []).concat(sceneTextureIds);

        // Duplicate keys for geometries (their boxes are known now) and textures
        for (let g = 0; g < geometriesOut.length; g++) {
            const out = geometriesOut[g];
            out.duplicateKey = Na__SiSnap__GeometryKeyOf(geometryObjects[g], out.vertices, out.isIndexed ? geometryObjects[g].index.count : out.vertices);
            if (g % 64 === 63) await maybeYield();
        }
        for (const out of texturesOut) {
            out.duplicateKey = out.sourceUuid ? 'src:' + out.sourceUuid : [out.widthPx, out.heightPx, out.formatName, out.typeName].join('|') + '|' + out.name;
        }
        const markDuplicates = (list, idField) => {
            const firstByKey = new Map();
            for (const out of list) {
                if (!out.duplicateKey) continue;
                if (firstByKey.has(out.duplicateKey)) out.duplicateOfId = firstByKey.get(out.duplicateKey);
                else firstByKey.set(out.duplicateKey, out[idField]);
            }
        };
        markDuplicates(geometriesOut, 'geometryId');
        markDuplicates(materialsOut, 'materialId');
        // Textures sharing one source are one upload, not a duplicate: only a size, format and name match is
        for (const out of texturesOut) if (out.duplicateKey.startsWith('src:')) out.duplicateKey = '';
        markDuplicates(texturesOut, 'textureId');

        // Shares, then roll-ups from the leaves up (reverse preorder: every child before its parent)
        for (let i = 0; i < nodes.length; i++) {
            const record = nodes[i];
            if (record.geometryId >= 0) {
                const geometryOut = geometriesOut[record.geometryId];
                record.own.geometryBytesShare = geometryOut.bytes / Math.max(1, geometryOut.userNodeCount);
            }
            const textureIds = nodeTextures[i];
            if (textureIds) {
                let share = 0;
                for (const textureId of textureIds) share += texturesOut[textureId].bytesEst / Math.max(1, texturesOut[textureId].userNodeCount);
                record.own.textureBytesShareEst = share;
            }
            if (i % 512 === 511) await maybeYield();
        }
        for (let i = nodes.length - 1; i >= 0; i--) {
            const record = nodes[i];
            const total  = Na__SiSnap__NewCost();
            Na__SiSnap__AddCost(total, record.own);
            for (const childIndex of record.childIndices) {
                const child = nodes[childIndex];
                Na__SiSnap__AddCost(total, child.total);
                const b = child._bounds, a = record._bounds;
                if (b[0] < a[0]) a[0] = b[0]; if (b[1] < a[1]) a[1] = b[1]; if (b[2] < a[2]) a[2] = b[2];
                if (b[3] > a[3]) a[3] = b[3]; if (b[4] > a[4]) a[4] = b[4]; if (b[5] > a[5]) a[5] = b[5];
            }
            // Unique materials in the subtree: the children's sets merged into this one
            let materialSet = nodeMaterials[i] || null;
            for (const childIndex of record.childIndices) {
                const childSet = nodeMaterials[childIndex];
                if (!childSet) continue;
                if (!materialSet) materialSet = new Set(childSet);
                else for (const id of childSet) materialSet.add(id);
                nodeMaterials[childIndex] = null;
            }
            nodeMaterials[i] = materialSet;
            total.materialCount = materialSet ? materialSet.size : 0;
            record.total = total;
            if (i % 512 === 0) await maybeYield();
        }

        // Bounds to integer mm, footprint and density
        for (const record of nodes) {
            const b = record._bounds;
            delete record._bounds;
            if (!Number.isFinite(b[0]) || !Number.isFinite(b[3])) continue;
            record.boundsMinMm      = [Math.round(b[0] * 1000), Math.round(b[1] * 1000), Math.round(b[2] * 1000)];
            record.boundsMaxMm      = [Math.round(b[3] * 1000), Math.round(b[4] * 1000), Math.round(b[5] * 1000)];
            record.footprintM2      = Math.max(Na__SiSnap__Tunables.FootprintFloorM2, (b[3] - b[0]) * (b[5] - b[2]));
            record.densityTrisPerM2 = record.total.meshTriangles / record.footprintM2;
        }

        // Totals
        const sceneTotal = nodes[0].total;
        const totals = {
            nodes                     : nodes.length,
            groups                    : 0,
            meshCount                 : sceneTotal.meshCount,
            instancedMeshCount        : 0,
            instances                 : 0,
            lineObjectCount           : 0,
            lineSegments              : sceneTotal.lineSegments,
            points                    : sceneTotal.points,
            lights                    : 0,
            cameras                   : 0,
            triangles                 : sceneTotal.triangles,                     // <-- Drawn: meshes plus six a segment
            meshTriangles             : sceneTotal.meshTriangles,                 // <-- The Triangles cell (contract 0.0.3)
            meshObjectCount           : 0,                                        // <-- Drawables that are not line objects: the "Meshes" cell
            meshTrianglesVisible      : 0,
            vertices                  : sceneTotal.vertices,
            drawCallsEst              : sceneTotal.drawCallsEst,
            drawCallsEstVisible       : 0,
            trianglesVisible          : 0,
            materialsUnique           : materialsOut.length,
            texturesUnique            : texturesOut.length,
            geometriesUnique          : geometriesOut.length,
            geometryBytes             : 0,
            textureBytesEst           : 0,
            duplicateGeometryBytes    : 0,
            duplicateTextureBytesEst  : 0,
            duplicateMaterialCount    : 0,
            programsLive              : null
        };
        for (const record of nodes) {
            if (record.family === 'group') totals.groups += 1;
            if (record.family === 'light') totals.lights += 1;
            if (record.family === 'camera') totals.cameras += 1;
            if (record.family === 'line' && record.own.meshCount) totals.lineObjectCount += 1;
            else if (record.own.meshCount) totals.meshObjectCount += 1;
            if (record.family === 'instanced') { totals.instancedMeshCount += 1; totals.instances += record.instanceCount; }
            if (record.own.meshCount && record.visibleEffective) {
                totals.drawCallsEstVisible += record.own.drawCallsEst;
                totals.trianglesVisible    += record.own.triangles;
                totals.meshTrianglesVisible += record.own.meshTriangles;
            }
        }
        for (const out of geometriesOut) { totals.geometryBytes += out.bytes; if (out.duplicateOfId >= 0) totals.duplicateGeometryBytes += out.bytes; }
        for (const out of texturesOut)   { totals.textureBytesEst += out.bytesEst; if (out.duplicateOfId >= 0) totals.duplicateTextureBytesEst += out.bytesEst; }
        for (const out of materialsOut)  { if (out.duplicateOfId >= 0) totals.duplicateMaterialCount += 1; }
        if (options && options.renderer && options.renderer.info && Array.isArray(options.renderer.info.programs)) {
            totals.programsLive = options.renderer.info.programs.length;
        }

        // Group roll-ups (drawables only, own cost, so nothing counts twice)
        const groups = { byCategory : {}, byStorey : {}, byPhase : {}, byFamily : {}, byLibraryAsset : {} };
        const addTo = (map, key, label, record) => {
            if (key === null || key === undefined || key === '') return;
            let entry = map[key];
            if (!entry) entry = map[key] = { key, label, groupNodeIndex : -1, nodeIndices : [], meshCount : 0, triangles : 0, meshTriangles : 0, lineSegments : 0, vertices : 0, drawCallsEst : 0, geometryBytesShare : 0, textureBytesShareEst : 0 };
            entry.nodeIndices.push(record.nodeIndex);
            entry.meshCount            += record.own.meshCount;
            entry.triangles            += record.own.triangles;
            entry.meshTriangles        += record.own.meshTriangles;
            entry.lineSegments         += record.own.lineSegments;
            entry.vertices             += record.own.vertices;
            entry.drawCallsEst         += record.own.drawCallsEst;
            entry.geometryBytesShare   += record.own.geometryBytesShare;
            entry.textureBytesShareEst += record.own.textureBytesShareEst;
        };
        for (const record of nodes) {
            if (!record.own.meshCount) continue;
            addTo(groups.byCategory, record.categoryKey || (record.isAppObject ? '__AppObjects' : '__Uncategorised'),
                  record.categoryKey ? Na__SiSnap__LabelOf(record.categoryKey) : (record.isAppObject ? 'App objects' : 'Uncategorised'), record);
            addTo(groups.byStorey, record.storey || '__NoStorey', record.storey ? Na__SiSnap__LabelOf(record.storey) : 'No storey', record);
            addTo(groups.byPhase, record.phaseGroupId || '__AppObjects', record.phaseGroupId || 'App objects', record);
            addTo(groups.byFamily, record.family, record.family, record);
            if (record.libraryAsset) addTo(groups.byLibraryAsset, record.libraryAsset.code || record.libraryAsset.name,
                                            (record.libraryAsset.code ? record.libraryAsset.code + ' ' : '') + record.libraryAsset.name, record);
        }
        for (const key in groups.byCategory) {
            const entry = groups.byCategory[key];
            const first = nodes[entry.nodeIndices[0]];
            entry.groupNodeIndex = first ? first.categoryGroupIndex : -1;
        }

        const finishedAt = performance.now();
        const lastSlice  = finishedAt - sliceStart;
        busyMs += lastSlice; if (lastSlice > longest) longest = lastSlice;

        Na__SiSnap__Counter += 1;
        let projectCode = '';
        try { projectCode = new URLSearchParams(location.search).get('project') || ''; } catch (error) { /* no location */ }

        const snapshot = {
            Meta : {
                id             : 'Snap_' + Na__SiSnap__Counter,
                takenAtIso     : new Date().toISOString(),
                durationMs     : +(finishedAt - startedAt).toFixed(2),
                busyMs         : +busyMs.toFixed(2),
                longestSliceMs : +longest.toFixed(2),
                sliceCount     : slices,
                skippedOwned   : skippedOwned,                                   // <-- The inspector's own objects left out
                projectCode    : projectCode,
                liveGroupId    : liveId,
                threeRevision  : THREE.REVISION,
                rendererKnown  : !!(options && options.renderer)
            },
            Nodes      : nodes,
            Materials  : materialsOut,
            Textures   : texturesOut,
            Geometries : geometriesOut,
            Totals     : totals,
            Groups     : groups
        };

        Na__SiSnap__Objects.set(snapshot, {
            objects     : objects,
            materials   : materialObjects,
            textures    : textureObjects,
            geometries  : geometryObjects,
            uuidToIndex : null                                                   // <-- Built on first lookup
        });
        return snapshot;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Take a Snapshot of the Scene
    // ------------------------------------------------------------
    // options: { renderer (adds Totals.programsLive), SliceBudgetMs }. A call while a
    // walk is in hand gets that walk's snapshot.
    // ------------------------------------------------------------
    function Na__SiSnap__Take(scene, options) {
        if (!scene || !scene.isObject3D) return Promise.reject(new Error('Na__SiSnap__Take: no scene'));
        if (Na__SiSnap__Running) return Na__SiSnap__Running;
        Na__SiSnap__Running = Na__SiSnap__Walk(scene, options)
            .then((snapshot) => { Na__SiSnap__Last = snapshot; return snapshot; })
            .finally(() => { Na__SiSnap__Running = null; });
        return Na__SiSnap__Running;
    }
    // ------------------------------------------------------------


    // FUNCTION | Readers
    // ------------------------------------------------------------
    function Na__SiSnap__GetLast()      { return Na__SiSnap__Last; }
    function Na__SiSnap__Clear()        { Na__SiSnap__Last = null; }        // <-- Drops the last snapshot and so its objects (the WeakMap entry goes with it)
    function Na__SiSnap__IsRunning()    { return !!Na__SiSnap__Running; }
    function Na__SiSnap__ObjectAt(snapshot, nodeIndex)     { const kept = Na__SiSnap__Objects.get(snapshot); return kept ? kept.objects[nodeIndex] || null : null; }
    function Na__SiSnap__MaterialAt(snapshot, materialId)  { const kept = Na__SiSnap__Objects.get(snapshot); return kept ? kept.materials[materialId] || null : null; }
    function Na__SiSnap__TextureAt(snapshot, textureId)    { const kept = Na__SiSnap__Objects.get(snapshot); return kept ? kept.textures[textureId] || null : null; }
    function Na__SiSnap__GeometryAt(snapshot, geometryId)  { const kept = Na__SiSnap__Objects.get(snapshot); return kept ? kept.geometries[geometryId] || null : null; }
    // ------------------------------------------------------------


    // FUNCTION | Find a Node by uuid (-1 when it is not in the snapshot)
    // ------------------------------------------------------------
    function Na__SiSnap__FindIndexByUuid(snapshot, uuid) {
        const kept = Na__SiSnap__Objects.get(snapshot);
        if (!kept) return -1;
        if (!kept.uuidToIndex) {
            kept.uuidToIndex = new Map();
            for (const record of snapshot.Nodes) kept.uuidToIndex.set(record.uuid, record.nodeIndex);
        }
        return kept.uuidToIndex.has(uuid) ? kept.uuidToIndex.get(uuid) : -1;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Contract's Name for the Same Lookup
    // ------------------------------------------------------------
    function Na__SiSnap__IndexOfUuid(snapshot, uuid) {
        return Na__SiSnap__FindIndexByUuid(snapshot, uuid);
    }
    // ------------------------------------------------------------


    // FUNCTION | Read One Measure of a Node (the one place every view reads it)
    // ------------------------------------------------------------
    // key: tris | verts | draws | mats | memMb | lines; scope: 'own' | 'total'.
    // memMb is in BYTES (geometry share + texture share, estimated): the UI formats it.
    // ------------------------------------------------------------
    function Na__SiSnap__MeasureOf(node, key, scope) {
        const cost = node ? (scope === 'own' ? node.own : node.total) : null;
        if (!cost) return 0;
        switch (key) {
            case 'tris'  : return cost.meshTriangles;                            // <-- Contract 0.0.3: mesh triangles only
            case 'drawn' : return cost.triangles;                                // <-- Everything drawn, linework at six a segment
            case 'verts' : return cost.vertices;
            case 'draws' : return cost.drawCallsEst;
            case 'mats'  : return cost.materialCount;
            case 'memMb' : return cost.geometryBytesShare + cost.textureBytesShareEst;
            case 'lines' : return cost.lineSegments;
            default      : return 0;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | The Category Keys in the Scene's Own Order (fixed colours, never by weight)
    // ------------------------------------------------------------
    // Categories with a group node come in the order their node appears (the GLB load
    // list); App objects and Uncategorised come last.
    // ------------------------------------------------------------
    function Na__SiSnap__CategoryKeys(snapshot) {
        if (!snapshot || !snapshot.Groups) return [];
        const entries = Object.values(snapshot.Groups.byCategory);
        entries.sort((a, b) => {
            const ai = a.groupNodeIndex >= 0 ? a.groupNodeIndex : Infinity;
            const bi = b.groupNodeIndex >= 0 ? b.groupNodeIndex : Infinity;
            return ai !== bi ? ai - bi : (a.key < b.key ? -1 : 1);
        });
        return entries.map((entry) => entry.key);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Measure Keys, in the Order the Toolbar Lists Them
    // ------------------------------------------------------------
    function Na__SiSnap__MeasureKeys() {
        return ['tris', 'drawn', 'verts', 'draws', 'mats', 'memMb', 'lines'];
    }
    // ------------------------------------------------------------


    // FUNCTION | A Cheap Fingerprint of the Scene (stale check, about once a second)
    // ------------------------------------------------------------
    // Node count, visible node count and the live design phase, as one string. The
    // inspector's own objects are left out, as in the snapshot. About 0.3 ms on SK02.
    // ------------------------------------------------------------
    function Na__SiSnap__Signature(scene) {
        if (!scene || !scene.isObject3D) return '';
        let count = 0, visible = 0, filled = 0;                                  // <-- filled: draw ranges and instance counts (vegetation fills its buffers after load)
        const stack = [scene], shown = [true];
        while (stack.length) {
            const node = stack.pop(), parentShown = shown.pop();
            if (node.userData && node.userData.Na__SceneInspectorOwned) continue;
            const isShown = parentShown && node.visible !== false;
            count += 1; if (isShown) visible += 1;
            if (node.isInstancedMesh) filled += node.count | 0;
            const geometry = node.geometry;
            if (geometry) {
                if (geometry.drawRange && Number.isFinite(geometry.drawRange.count)) filled += geometry.drawRange.count;
                if (Number.isFinite(geometry.instanceCount)) filled += geometry.instanceCount;
            }
            const children = node.children;
            for (let c = 0; c < children.length; c++) { stack.push(children[c]); shown.push(isShown); }
        }
        let liveId = '';
        try { liveId = Na__PhaseLib__GetLiveId() || ''; } catch (error) { /* no phase library yet */ }
        return count + ':' + visible + ':' + filled + ':' + liveId;
    }
    // ------------------------------------------------------------


    // FUNCTION | Find a Node by Its Object3D (walks up to the nearest node in the snapshot)
    // ------------------------------------------------------------
    function Na__SiSnap__FindIndexByObject(snapshot, object) {
        let current = object;
        while (current) {
            const index = Na__SiSnap__FindIndexByUuid(snapshot, current.uuid);
            if (index >= 0) return index;
            current = current.parent;
        }
        return -1;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Snapshot as JSON Text
    // ------------------------------------------------------------
    function Na__SiSnap__ToJson(snapshot) {
        return JSON.stringify(snapshot);                                         // <-- Compact: pretty-printed, SK02 was 15.5 MB
    }
    // ------------------------------------------------------------


    // FUNCTION | The Nodes as CSV Text (one row per node, total cost)
    // ------------------------------------------------------------
    function Na__SiSnap__ToCsv(snapshot) {
        const columns = ['nodeIndex', 'parentIndex', 'depth', 'path', 'name', 'type', 'family', 'categoryKey', 'storey', 'modelRole',
                         'visibleEffective', 'instanceCount', 'meshCount', 'drawCallsEst', 'meshTriangles', 'trianglesDrawn', 'vertices', 'lineSegments',
                         'materialCount', 'geometryBytesShare', 'textureBytesShareEst', 'ownMeshTriangles', 'ownDrawCallsEst'];
        const quote = (value) => {
            const text = value === null || value === undefined ? '' : String(value);
            return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
        };
        const lines = [columns.join(',')];
        for (const record of snapshot.Nodes) {
            const t = record.total;
            lines.push([record.nodeIndex, record.parentIndex, record.depth, record.path, record.name || '(' + record.type + ')', record.type, record.family,
                        record.categoryKey, record.storey, record.modelRole, record.visibleEffective, record.instanceCount,
                        t.meshCount, t.drawCallsEst, t.meshTriangles, t.triangles, t.vertices, t.lineSegments, t.materialCount,
                        Math.round(t.geometryBytesShare), Math.round(t.textureBytesShareEst), record.own.meshTriangles, record.own.drawCallsEst].map(quote).join(','));
        }
        return lines.join('\r\n');
    }
    // ------------------------------------------------------------


    // FUNCTION | A Readable Label for a Category or Storey Key
    // ------------------------------------------------------------
    function Na__SiSnap__Label(key) {
        return Na__SiSnap__LabelOf(key);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Snapshot API
    // ------------------------------------------------------------
    export {
        Na__SiSnap__Take,
        Na__SiSnap__GetLast,
        Na__SiSnap__Clear,
        Na__SiSnap__IsRunning,
        Na__SiSnap__ObjectAt,
        Na__SiSnap__MaterialAt,
        Na__SiSnap__TextureAt,
        Na__SiSnap__GeometryAt,
        Na__SiSnap__FindIndexByUuid,
        Na__SiSnap__IndexOfUuid,
        Na__SiSnap__FindIndexByObject,
        Na__SiSnap__MeasureOf,
        Na__SiSnap__MeasureKeys,
        Na__SiSnap__CategoryKeys,
        Na__SiSnap__Signature,
        Na__SiSnap__ToJson,
        Na__SiSnap__ToCsv,
        Na__SiSnap__Label,
        Na__SiSnap__SetStandIn
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
