// =============================================================================
// TRUEVISION3D - DISTANCE CULLING
// =============================================================================
//
// FILE      : Na__RenderEffect__DistanceCulling__.js
// NAMESPACE : Na__DistanceCulling
// MODULE    : DistanceCulling
// AUTHOR    : Adam Noble - Noble Architecture
// PURPOSE   : Hide furniture / interior-decor items beyond a cull distance,
//             and the furniture and decor the camera cannot see
// CREATED   : 07-Jun-2026
//
// DESCRIPTION:
// - Per-item distance culling for furniture and interior-decor categories.
// - Reads enable flag, cull distance (mm -> units), and category tokens from
//   AppConfig (RenderEffect__DistanceCulling), passed in at initialise time.
// - Interior decor culls closer than furniture: a decor category (matched by
//   DecorCategoryNameTokens) uses the cull distance times DecorDistanceFactor
//   (0.5, so 25 m for furniture is 12.5 m for decor). The decor distance
//   follows the furniture one, so a per-project override moves both.
// - BEHIND A FLOOR (BehindFloorEnabled). Furniture and decor (the categories
//   matching UnseenCategoryNameTokens) on the far side of a floor from the
//   camera are hidden when every line of sight to an item passes through
//   solid floor, so the storey you are standing in draws without the one
//   above or below. The floors are the categories
//   matched by FloorCategoryNameTokens: on every registration their level
//   faces become plan maps, one for each level and facing, with gaps under
//   FloorGapCloseMm closed and only real openings (a stairwell, a void, the
//   slab's edge) left open (Na__RenderEffect__DistanceCulling__FloorBands__.js
//   has the maths). An item seen down a stairwell or across a void stays.
//   A floor counts only while it is drawn: a storey hidden, or a cut that
//   takes any of it away, stands it down, and a cut that is not level stands
//   the whole rule down.
// - CUT AWAY (CutAwayEnabled). The same items wholly on the cut-away side of
//   an active section cut are hidden: the cut would draw none of them, but
//   they would still cost their draw calls and vertices.
// - The cull distance is retunable at runtime (SetCullDistanceMm) so a
//   per-project override and the Dev Tools panel can change it on a live
//   registry without reloading the model.
// - Registers individual item nodes from each matching category group's
//   MeshRoot and LineworkRoot, caching each item's world-space box once.
// - Per frame (camera-move only) toggles each item's .visible from those
//   tests, using a squared-distance comparison first.
// - Operates only on individual item nodes, never on category groups, so it
//   composes safely with the model-toggle and storey visibility systems via
//   the THREE.js visibility hierarchy.
// - Every picture taken from another camera (a sheet's 3D viewport, a
//   drawing) is rendered with 3D suspended, which switches this off and
//   restores every item first (Na__DrawView__Transitions__SuspendThreeD).
//
// -----
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 1.2.3 (TrueVision3D v2.190.29)
// - Furniture joins decor behind a floor and cut away: the default unseen
//   tokens are Decor and Furniture, as the app config now ships them.
//
// 14-Dec-2026 - Version 1.2.2 (TrueVision3D v2.190.27)
// - Decor behind a floor is hidden: floor bands built from the floor
//   categories on every registration, tested against each decor item's box
//   every frame (RenderEffect__DistanceCulling__BehindFloorEnabled).
// - Decor wholly cut away by a section cut is hidden
//   (RenderEffect__DistanceCulling__CutAwayEnabled).
// - Each registry entry caches its world box and why it is hidden; GetStats
//   adds the counts for each reason and the floor bands.
//
// 14-Dec-2026 - Version 1.2.1 (TrueVision3D v2.190.25)
// - Interior decor has its own, shorter cull distance: the furniture
//   distance times RenderEffect__DistanceCulling__DecorDistanceFactor (0.5).
//   Each registry entry carries its factor, so SetCullDistanceMm retunes
//   both in place. Decor categories are matched by
//   RenderEffect__DistanceCulling__DecorCategoryNameTokens (default Decor).
// - GetStats adds decorDistanceFactor, decorDistanceMm, decorRegisteredCount
//   and decorCulledCount for the Dev Tools readout.
//
// 31-Aug-2026 - Version 1.2.0
// - Cull distance is now mutable at runtime via SetCullDistanceMm. Each
//   registry entry caches its bounding radius, so retuning the distance
//   recomputes thresholds in place rather than forcing a re-registration.
// - GetStats reports enable state, distance and live registered / culled
//   counts, backing the Dev Tools "Asset Cull Distance" readout.
//
// 07-Jun-2026 - Version 1.1.0
// - World bounds now computed via Box3.setFromObject (+ explicit fat-line
//   instanceStart/instanceEnd union) so deeply nested components and
//   InstancedMesh foliage are bounded at their true world positions.
//   Fixes leaf items popping in/out due to instance transforms not being
//   captured by a single node matrixWorld.
//
// 07-Jun-2026 - Version 1.0.0
// - Initial stable release.
//
// =============================================================================


// #Region ---
// REGION | Module Imports
// -----

    import * as THREE from 'three';

    // @delegate: ../04__MathUtils/Na__Math__Units.js
    import { Na__Math__ConvertMmToUnits } from '../04__MathUtils/Na__Math__Units.js';

    // @delegate: ./Na__RenderEffect__DistanceCulling__FloorBands__.js
    import { Na__FloorBands__Build, Na__FloorBands__IsBehind } from './Na__RenderEffect__DistanceCulling__FloorBands__.js';

    // @delegate: ./Na__RenderEffect__SectionClipping__State.js
    import { Na__SectionClipping__GetPlanes } from './Na__RenderEffect__SectionClipping__State.js';

// endregion ----


// #Region ---
// REGION | Module State
// -----

    // MODULE STATE | Culling Configuration and Registry
    // ------------------------------------------------------------
    let Na__DistanceCulling__Enabled          = false;                   // <-- Master enable flag (from config)
    let Na__DistanceCulling__CullDistanceUnits = 0;                      // <-- Cull distance in 3D units
    let Na__DistanceCulling__CullDistanceMm   = 0;                       // <-- Cull distance in mm (source of truth for UI + persistence)
    let Na__DistanceCulling__CategoryTokens   = [];                      // <-- Category-key tokens to match
    let Na__DistanceCulling__DecorTokens      = [];                      // <-- Category-key tokens that cull at the decor distance
    let Na__DistanceCulling__DecorFactor      = 1;                       // <-- Decor distance = cull distance x this (1 until initialised)
    let Na__DistanceCulling__Registry         = [];                      // <-- [{ node, centre:Vector3, radius, factor, isDecor, unseen, box, thresholdSq, hiddenBy }, ...]
    // ------------------------------------------------------------


    // MODULE STATE | Behind a Floor and Cut Away
    // ------------------------------------------------------------
    let Na__DistanceCulling__BehindFloorEnabled   = false;               // <-- Floors hide the decor beyond them
    let Na__DistanceCulling__CutAwayEnabled       = false;               // <-- Section cuts hide the decor they take wholly away
    let Na__DistanceCulling__UnseenTokens         = [];                  // <-- Category-key tokens both rules apply to
    let Na__DistanceCulling__FloorTokens          = [];                  // <-- Category-key tokens whose level faces make floor bands
    let Na__DistanceCulling__FloorGapCloseUnits   = 0;                   // <-- Plan gaps narrower than this count as floor
    let Na__DistanceCulling__FloorEdgeMarginUnits = 0;                   // <-- Widens each sight rectangle, so an item by an opening stays
    let Na__DistanceCulling__FloorBands           = [];                  // <-- [{ band, categoryKey, group, roots }, ...]
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Scratch Objects (avoid per-frame / per-item allocation)
    // ------------------------------------------------------------
    const Na__DistanceCulling__ScratchItemBox  = new THREE.Box3();       // <-- Reused: accumulated item world bounds
    const Na__DistanceCulling__ScratchPoint    = new THREE.Vector3();    // <-- Reused: per-vertex world point
    const Na__DistanceCulling__ScratchMatrix   = new THREE.Matrix4();    // <-- Reused: a floor mesh's (or instance's) world matrix
    const Na__DistanceCulling__ScratchInstance = new THREE.Matrix4();    // <-- Reused: one instance's own matrix
    const Na__DistanceCulling__FrameBands      = [];                     // <-- The floor bands in force this frame (refilled each Update)
    const Na__DistanceCulling__NoPlanes        = [];                     // <-- Stands in for the clip list when neither rule needs it
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Default Category Tokens (fallback)
    // ------------------------------------------------------------
    const Na__DistanceCulling__DefaultTokens       = ['Furniture', 'InteriorDecor', 'Decor'];  // <-- Used when config omits tokens
    const Na__DistanceCulling__DefaultDecorTokens  = ['Decor'];          // <-- ProposedInteriorDecor, GroundFloorDecor and the rest
    const Na__DistanceCulling__DefaultDecorFactor  = 0.5;                // <-- Decor culls at half the furniture distance
    const Na__DistanceCulling__DefaultUnseenTokens = ['Decor', 'Furniture'];  // <-- Decor and furniture hide behind floors and cuts
    const Na__DistanceCulling__DefaultFloorTokens  = ['ProposedFloors', 'ExistingFloors'];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Floor Band Defaults and Limits
    // ------------------------------------------------------------
    const Na__DistanceCulling__DefaultFloorGapCloseMm   = 400;           // <-- Under a wall, between room finishes
    const Na__DistanceCulling__DefaultFloorEdgeMarginMm = 200;           // <-- Keeps an item by a stairwell's edge shown
    const Na__DistanceCulling__FloorCellMm              = 100;           // <-- Plan map cell
    const Na__DistanceCulling__FloorLevelToleranceMm    = 30;            // <-- Faces this close in height are one level
    const Na__DistanceCulling__FloorMinBandAreaMm2      = 2000000;       // <-- 2 m2: a hearth or a step makes no band
    const Na__DistanceCulling__LevelPlaneMinNormalY     = 0.999;         // <-- A cut this close to level counts as level
    const Na__DistanceCulling__SeeThroughNamePattern    = /glass|water|transparent|translucent/i;
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Why an Item Is Hidden (entry.hiddenBy)
    // ------------------------------------------------------------
    const Na__DistanceCulling__HiddenByNone     = 0;
    const Na__DistanceCulling__HiddenByDistance = 1;
    const Na__DistanceCulling__HiddenByFloor    = 2;
    const Na__DistanceCulling__HiddenByCut      = 3;
    // ------------------------------------------------------------

// endregion ----


// #Region ---
// REGION | Initialization
// -----

    // HELPER FUNCTION | Read a Category Token List From Config
    // ------------------------------------------------------------
    // Returns the trimmed, non-empty strings; an empty array when the value
    // is missing or holds none (the caller then falls back to its default).
    // ------------------------------------------------------------
    function Na__DistanceCulling__ReadTokens(value) {
        return Array.isArray(value)
            ? value
                .filter((token) => typeof token === 'string')
                .map((token) => token.trim())
                .filter((token) => token.length > 0)
            : [];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read a Length in Mm From Config (0 or More)
    // ------------------------------------------------------------
    function Na__DistanceCulling__ReadMm(value, fallbackMm) {
        return (Number.isFinite(value) && value >= 0) ? value : fallbackMm;
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialise Distance Culling From AppConfig
    // ------------------------------------------------------------
    function Na__DistanceCulling__Initialize(config) {
        Na__DistanceCulling__Registry   = [];                            // <-- Reset registry on (re)init
        Na__DistanceCulling__FloorBands = [];
        Na__DistanceCulling__FrameBands.length = 0;

        if (!config || config.RenderEffect__DistanceCulling__Enabled !== true) {
            Na__DistanceCulling__Enabled            = false;             // <-- Strict equality per AppConfig authority
            Na__DistanceCulling__CullDistanceMm     = 0;                 // <-- Nothing meaningful for the Dev Tools readout
            Na__DistanceCulling__CullDistanceUnits  = 0;
            Na__DistanceCulling__BehindFloorEnabled = false;
            Na__DistanceCulling__CutAwayEnabled     = false;
            console.log('[TrueVision3D] Distance culling disabled (config).');
            return;
        }

        const cullDistanceMm    = Number.isFinite(config.RenderEffect__DistanceCulling__CullDistanceMm)
            ? config.RenderEffect__DistanceCulling__CullDistanceMm
            : 15000;                                                     // <-- Sensible fallback (15 m)
        const cullDistanceUnits = Na__Math__ConvertMmToUnits(cullDistanceMm);

        const configuredTokens       = Na__DistanceCulling__ReadTokens(config.RenderEffect__DistanceCulling__CategoryNameTokens);
        const configuredDecorTokens  = Na__DistanceCulling__ReadTokens(config.RenderEffect__DistanceCulling__DecorCategoryNameTokens);
        const configuredUnseenTokens = Na__DistanceCulling__ReadTokens(config.RenderEffect__DistanceCulling__UnseenCategoryNameTokens);
        const configuredFloorTokens  = Na__DistanceCulling__ReadTokens(config.RenderEffect__DistanceCulling__FloorCategoryNameTokens);
        const configuredDecorFactor  = config.RenderEffect__DistanceCulling__DecorDistanceFactor;

        Na__DistanceCulling__Enabled           = true;
        Na__DistanceCulling__CullDistanceUnits = cullDistanceUnits;      // <-- Per-item threshold adds the item radius (nearest-point cull)
        Na__DistanceCulling__CullDistanceMm    = cullDistanceMm;         // <-- Retained for the Dev Tools readout and per-project override
        Na__DistanceCulling__CategoryTokens    = configuredTokens.length > 0
            ? configuredTokens
            : Na__DistanceCulling__DefaultTokens;
        Na__DistanceCulling__DecorTokens       = configuredDecorTokens.length > 0
            ? configuredDecorTokens
            : Na__DistanceCulling__DefaultDecorTokens;
        Na__DistanceCulling__DecorFactor       = (Number.isFinite(configuredDecorFactor) && configuredDecorFactor > 0 && configuredDecorFactor <= 1)
            ? configuredDecorFactor
            : Na__DistanceCulling__DefaultDecorFactor;                   // <-- Never further than furniture

        // BEHIND A FLOOR AND CUT AWAY | Strict true, as the master flag
        Na__DistanceCulling__BehindFloorEnabled   = config.RenderEffect__DistanceCulling__BehindFloorEnabled === true;
        Na__DistanceCulling__CutAwayEnabled       = config.RenderEffect__DistanceCulling__CutAwayEnabled === true;
        Na__DistanceCulling__UnseenTokens         = configuredUnseenTokens.length > 0
            ? configuredUnseenTokens
            : Na__DistanceCulling__DefaultUnseenTokens;
        Na__DistanceCulling__FloorTokens          = configuredFloorTokens.length > 0
            ? configuredFloorTokens
            : Na__DistanceCulling__DefaultFloorTokens;
        Na__DistanceCulling__FloorGapCloseUnits   = Na__Math__ConvertMmToUnits(Na__DistanceCulling__ReadMm(
            config.RenderEffect__DistanceCulling__FloorGapCloseMm, Na__DistanceCulling__DefaultFloorGapCloseMm));
        Na__DistanceCulling__FloorEdgeMarginUnits = Na__Math__ConvertMmToUnits(Na__DistanceCulling__ReadMm(
            config.RenderEffect__DistanceCulling__FloorEdgeMarginMm, Na__DistanceCulling__DefaultFloorEdgeMarginMm));

        console.log(
            `[TrueVision3D] Distance culling enabled: ${cullDistanceUnits}u (${cullDistanceMm}mm), ` +
            `decor x${Na__DistanceCulling__DecorFactor} (${Math.round(cullDistanceMm * Na__DistanceCulling__DecorFactor)}mm), ` +
            `tokens=[${Na__DistanceCulling__CategoryTokens.join(', ')}], decor tokens=[${Na__DistanceCulling__DecorTokens.join(', ')}]; ` +
            `behind a floor ${Na__DistanceCulling__BehindFloorEnabled ? 'on' : 'off'}, cut away ${Na__DistanceCulling__CutAwayEnabled ? 'on' : 'off'}, ` +
            `unseen tokens=[${Na__DistanceCulling__UnseenTokens.join(', ')}], floor tokens=[${Na__DistanceCulling__FloorTokens.join(', ')}]`
        );
    }
    // ------------------------------------------------------------

// endregion ----


// #Region ---
// REGION | Registry Building
// -----

    // HELPER FUNCTION | Squared Nearest-Point Threshold for an Item Radius
    // ------------------------------------------------------------
    // Nearest-point culling: an item is hidden only once (distance - radius)
    // exceeds the cull distance, so a large merged mesh stays visible while
    // any part of it is still close to the camera. factor scales the cull
    // distance for the item's category (1 furniture, DecorFactor decor).
    // ------------------------------------------------------------
    function Na__DistanceCulling__ComputeThresholdSq(radius, factor) {
        const threshold = (Na__DistanceCulling__CullDistanceUnits * factor) + radius;
        return threshold * threshold;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Category Key Holds Any of a Token List
    // ------------------------------------------------------------
    function Na__DistanceCulling__KeyHasToken(categoryKey, tokens) {
        if (typeof categoryKey !== 'string') return false;
        return tokens.some((token) => categoryKey.includes(token));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Category Key Matches a Cull Token
    // ------------------------------------------------------------
    function Na__DistanceCulling__CategoryMatches(categoryKey) {
        return Na__DistanceCulling__KeyHasToken(categoryKey, Na__DistanceCulling__CategoryTokens);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Category Key Is Interior Decor
    // ------------------------------------------------------------
    function Na__DistanceCulling__CategoryIsDecor(categoryKey) {
        return Na__DistanceCulling__KeyHasToken(categoryKey, Na__DistanceCulling__DecorTokens);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Category Hides Behind Floors and Cuts
    // ------------------------------------------------------------
    function Na__DistanceCulling__CategoryIsUnseen(categoryKey) {
        return Na__DistanceCulling__KeyHasToken(categoryKey, Na__DistanceCulling__UnseenTokens);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Category Key Is a Floor
    // ------------------------------------------------------------
    function Na__DistanceCulling__CategoryIsFloor(categoryKey) {
        return Na__DistanceCulling__KeyHasToken(categoryKey, Na__DistanceCulling__FloorTokens);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Expand a Box by a Position-like Buffer Attribute
    // ------------------------------------------------------------
    // Iterates a (possibly interleaved) attribute via getX/getY/getZ,
    // transforming each point into world space and expanding outBox.
    // Works for standard BufferAttribute AND InterleavedBufferAttribute
    // (used by fat-line instanceStart / instanceEnd).
    // ------------------------------------------------------------
    function Na__DistanceCulling__ExpandBoxByAttribute(attribute, matrixWorld, outBox) {
        if (!attribute || typeof attribute.count !== 'number') return;

        for (let i = 0; i < attribute.count; i++) {
            Na__DistanceCulling__ScratchPoint
                .set(attribute.getX(i), attribute.getY(i), attribute.getZ(i))
                .applyMatrix4(matrixWorld);
            outBox.expandByPoint(Na__DistanceCulling__ScratchPoint);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Compute World-Space Bounds for an Item Node
    // ------------------------------------------------------------
    // Accumulates a world-space AABB for an item and ALL its descendants.
    // - Box3.setFromObject is used for standard meshes: it correctly walks
    //   arbitrarily deep group/component nesting AND expands InstancedMesh
    //   by each instance's instanceMatrix (foliage is frequently instanced,
    //   so a single matrixWorld does NOT capture where the leaves really are).
    // - Fat-line LineSegments2 store endpoints in interleaved instanceStart /
    //   instanceEnd attributes that setFromObject does NOT bound; those are
    //   added explicitly so LINEWORK items are bounded too.
    // Returns false when no measurable geometry is found. Assumes world
    // matrices are already up to date (caller bakes them per root group).
    // ------------------------------------------------------------
    function Na__DistanceCulling__ComputeWorldBounds(itemNode, outBox) {
        outBox.setFromObject(itemNode);                                  // <-- Robust: deep nesting + InstancedMesh instance matrices

        itemNode.traverse((child) => {
            const geometry = child.geometry;
            if (geometry && geometry.attributes && geometry.attributes.instanceStart) {
                // FAT LINE | Read interleaved segment endpoints directly (setFromObject misses these)
                Na__DistanceCulling__ExpandBoxByAttribute(geometry.attributes.instanceStart, child.matrixWorld, outBox);
                Na__DistanceCulling__ExpandBoxByAttribute(geometry.attributes.instanceEnd, child.matrixWorld, outBox);
            }
        });

        return !outBox.isEmpty();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Register Item Nodes From a Root Group
    // ------------------------------------------------------------
    // Iterates the direct children (individual items) of a MeshRoot or
    // LineworkRoot, caching each item's world-space box and centre plus a
    // radius-aware squared threshold for nearest-point distance culling.
    // isDecor gives the items the decor factor (a shorter distance); unseen
    // lets floors and cuts hide them too.
    // ------------------------------------------------------------
    function Na__DistanceCulling__RegisterRootChildren(rootGroup, isDecor, unseen) {
        if (!rootGroup || !Array.isArray(rootGroup.children)) return 0;

        rootGroup.updateWorldMatrix(true, true);                         // <-- Bake matrices for the whole subtree once
        const factor   = isDecor === true ? Na__DistanceCulling__DecorFactor : 1;
        let registered = 0;

        for (const itemNode of rootGroup.children) {
            if (!itemNode) continue;

            const bounds = Na__DistanceCulling__ScratchItemBox;
            if (!Na__DistanceCulling__ComputeWorldBounds(itemNode, bounds)) {
                continue;                                                // <-- No measurable geometry; cannot cull safely
            }

            const centre = new THREE.Vector3();
            bounds.getCenter(centre);                                    // <-- World-space centre

            // RADIUS | Bounding-sphere radius of the AABB (corner-to-centre).
            // Cached on the entry so a runtime cull-distance change only has to
            // recompute the threshold, never re-measure the geometry.
            const radius      = bounds.min.distanceTo(bounds.max) * 0.5;
            const thresholdSq = Na__DistanceCulling__ComputeThresholdSq(radius, factor);

            Na__DistanceCulling__Registry.push({
                node        : itemNode,
                centre      : centre,
                radius      : radius,
                factor      : factor,                                    // <-- 1 furniture, DecorFactor decor
                isDecor     : isDecor === true,
                unseen      : unseen === true,                           // <-- Floors and cuts may hide it
                box         : {                                          // <-- World box, read by the floor and cut tests
                    minX : bounds.min.x, minY : bounds.min.y, minZ : bounds.min.z,
                    maxX : bounds.max.x, maxY : bounds.max.y, maxZ : bounds.max.z
                },
                thresholdSq : thresholdSq,
                hiddenBy    : Na__DistanceCulling__HiddenByNone          // <-- Why it was hidden at the last Update
            });
            registered++;
        }

        return registered;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is a Material One the Eye Sees Through?
    // ------------------------------------------------------------
    // Glass and water carry transmission (MeshPhysicalMaterial). Opacity is
    // not read: a transition may fade any material for a moment.
    // ------------------------------------------------------------
    function Na__DistanceCulling__MaterialIsSeeThrough(material) {
        if (!material) return true;                                      // <-- Nothing to draw the face with
        if (material.visible === false) return true;
        if (material.transmission > 0) return true;
        return Na__DistanceCulling__SeeThroughNamePattern.test(material.name || '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Append One Mesh's Opaque Triangles in World Space
    // ------------------------------------------------------------
    // Pushes 9 numbers a triangle onto out, wound so its rendered front face
    // is counter-clockwise: three.js draws a mirrored object (a world matrix
    // with a negative determinant) the other way round, so its triangles are
    // turned over here to match. Faces drawn with a see-through material are
    // left out, and an InstancedMesh gives every instance.
    // ------------------------------------------------------------
    function Na__DistanceCulling__AppendMeshTriangles(mesh, out) {
        const geometry = mesh.geometry;
        const position = geometry && geometry.attributes ? geometry.attributes.position : null;
        if (!position) return;

        const index       = geometry.index;
        const vertexCount = index ? index.count : position.count;
        const drawStart   = Math.max(0, geometry.drawRange ? geometry.drawRange.start : 0);
        const drawEnd     = Math.min(vertexCount, geometry.drawRange ? drawStart + geometry.drawRange.count : vertexCount);
        const materials   = Array.isArray(mesh.material) ? mesh.material : null;

        // RANGES | The stretches of vertices drawn with an opaque material
        const ranges = [];
        if (materials && Array.isArray(geometry.groups) && geometry.groups.length > 0) {
            for (const group of geometry.groups) {
                if (Na__DistanceCulling__MaterialIsSeeThrough(materials[group.materialIndex])) continue;
                const start = Math.max(drawStart, group.start);
                const end   = Math.min(drawEnd, group.start + group.count);
                if (end > start) ranges.push(start, end);
            }
        } else if (!Na__DistanceCulling__MaterialIsSeeThrough(materials ? materials[0] : mesh.material)) {
            ranges.push(drawStart, drawEnd);
        }
        if (ranges.length === 0) return;

        const flip      = mesh.matrixWorld.determinant() < 0;
        const instances = mesh.isInstancedMesh ? mesh.count : 1;
        const point     = Na__DistanceCulling__ScratchPoint;
        const matrix    = Na__DistanceCulling__ScratchMatrix;

        for (let instance = 0; instance < instances; instance++) {
            if (mesh.isInstancedMesh) {
                mesh.getMatrixAt(instance, Na__DistanceCulling__ScratchInstance);
                matrix.multiplyMatrices(mesh.matrixWorld, Na__DistanceCulling__ScratchInstance);
            } else {
                matrix.copy(mesh.matrixWorld);
            }

            for (let r = 0; r < ranges.length; r += 2) {
                const first = ranges[r] + ((3 - (ranges[r] % 3)) % 3);   // <-- First whole triangle in the stretch
                for (let v = first; v + 3 <= ranges[r + 1]; v += 3) {
                    for (let k = 0; k < 3; k++) {
                        const corner = (flip && k > 0) ? 3 - k : k;      // <-- 0, 2, 1 when mirrored
                        const vertex = index ? index.getX(v + corner) : v + corner;
                        point.fromBufferAttribute(position, vertex).applyMatrix4(matrix);
                        out.push(point.x, point.y, point.z);
                    }
                }
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Floor Bands From the Floor Categories
    // ------------------------------------------------------------
    // One set of bands for each floor category, each facing (a slab's top
    // faces up, its soffit down). Each band keeps its category group and mesh
    // roots, so the per-frame test can ask whether that floor is drawn.
    // ------------------------------------------------------------
    function Na__DistanceCulling__BuildFloorBands(loadedGroups) {
        Na__DistanceCulling__FloorBands = [];
        Na__DistanceCulling__FrameBands.length = 0;
        if (!Na__DistanceCulling__BehindFloorEnabled) return 0;

        const unitsPerMm = Na__Math__ConvertMmToUnits(1);
        const options    = {
            cellSize       : Na__DistanceCulling__FloorCellMm * unitsPerMm,
            gapClose       : Na__DistanceCulling__FloorGapCloseUnits,
            levelTolerance : Na__DistanceCulling__FloorLevelToleranceMm * unitsPerMm,
            minBandArea    : Na__DistanceCulling__FloorMinBandAreaMm2 * unitsPerMm * unitsPerMm,
            facing         : 'up'
        };

        loadedGroups.forEach((categoryGroup, categoryKey) => {
            if (!Na__DistanceCulling__CategoryIsFloor(categoryKey)) return;
            if (!categoryGroup || !Array.isArray(categoryGroup.children)) return;

            const roots = categoryGroup.children.filter((child) => child && child.userData && child.userData.Na__ModelType === 'mesh');
            if (roots.length === 0) return;

            // TRIANGLES | The faces drawn now (a root's own flag is read per frame)
            const positions = [];
            for (const root of roots) {
                root.updateWorldMatrix(true, true);
                for (const child of root.children) {
                    child.traverseVisible((node) => {
                        if (node.isMesh) Na__DistanceCulling__AppendMeshTriangles(node, positions);
                    });
                }
            }

            for (const facing of ['up', 'down']) {
                options.facing = facing;
                for (const band of Na__FloorBands__Build(positions, options)) {
                    Na__DistanceCulling__FloorBands.push({ band, categoryKey, group: categoryGroup, roots });
                }
            }
        });

        return Na__DistanceCulling__FloorBands.length;
    }
    // ------------------------------------------------------------


    // FUNCTION | Register Furniture / Decor Items From Loaded Model Groups
    // ------------------------------------------------------------
    // Accepts the loadedGroups Map (category -> THREE.Group) from the
    // multi-model loader. Rebuilds the cull registry and the floor bands
    // from scratch so the system stays correct across model-group switches.
    // ------------------------------------------------------------
    function Na__DistanceCulling__RegisterModelGroups(loadedGroups) {
        Na__DistanceCulling__Registry   = [];                            // <-- Always rebuild clean
        Na__DistanceCulling__FloorBands = [];
        Na__DistanceCulling__FrameBands.length = 0;

        if (!Na__DistanceCulling__Enabled) return 0;
        if (!loadedGroups || typeof loadedGroups.forEach !== 'function') return 0;

        let matchedCategories = 0;
        let meshItemCount     = 0;                                        // <-- Diagnostics: mesh items registered
        let lineworkItemCount = 0;                                        // <-- Diagnostics: linework items registered

        loadedGroups.forEach((categoryGroup, categoryKey) => {
            if (!Na__DistanceCulling__CategoryMatches(categoryKey)) return;
            if (!categoryGroup || !Array.isArray(categoryGroup.children)) return;

            matchedCategories++;
            const isDecor = Na__DistanceCulling__CategoryIsDecor(categoryKey);   // <-- Decor culls at the shorter distance
            const unseen  = Na__DistanceCulling__CategoryIsUnseen(categoryKey);  // <-- Floors and cuts may hide it

            for (const rootChild of categoryGroup.children) {
                const modelType = rootChild && rootChild.userData && rootChild.userData.Na__ModelType;
                if (modelType === 'mesh') {
                    meshItemCount += Na__DistanceCulling__RegisterRootChildren(rootChild, isDecor, unseen);      // <-- Register mesh items
                } else if (modelType === 'linework') {
                    lineworkItemCount += Na__DistanceCulling__RegisterRootChildren(rootChild, isDecor, unseen);  // <-- Register linework items
                }
            }
        });

        const anyUnseen      = Na__DistanceCulling__Registry.some((entry) => entry.unseen);
        const floorBandCount = anyUnseen ? Na__DistanceCulling__BuildFloorBands(loadedGroups) : 0;  // <-- No furniture or decor (an existing building): nothing for a floor to hide

        const decorItemCount =Na__DistanceCulling__Registry.filter((entry) => entry.isDecor).length;
        console.log(
            `[TrueVision3D] Distance culling registered ${Na__DistanceCulling__Registry.length} item(s) ` +
            `(${meshItemCount} mesh, ${lineworkItemCount} linework; ${decorItemCount} decor) ` +
            `across ${matchedCategories} matched categor${matchedCategories === 1 ? 'y' : 'ies'}; ` +
            `${floorBandCount} floor band${floorBandCount === 1 ? '' : 's'}.`
        );

        return Na__DistanceCulling__Registry.length;
    }
    // ------------------------------------------------------------

// endregion ----


// #Region ---
// REGION | Per-Frame Update
// -----

    // HELPER FUNCTION | Is an Object Drawn (It and Every Parent Visible, Under a Scene)?
    // ------------------------------------------------------------
    // A group no longer in a scene (an old design phase's) is not drawn.
    // ------------------------------------------------------------
    function Na__DistanceCulling__IsDrawn(object) {
        let node = object;
        while (node) {
            if (node.visible === false) return false;
            if (node.isScene) return true;
            node = node.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Lowest Signed Distance of a Box From a Plane
    // ------------------------------------------------------------
    // box: { minX, minY, minZ, maxX, maxY, maxZ }. three.js clips where the
    // distance is negative, so a box whose lowest distance is 0 or more is
    // kept whole by this plane.
    // ------------------------------------------------------------
    function Na__DistanceCulling__BoxMinDistance(plane, box) {
        const n = plane.normal;
        return n.x * (n.x > 0 ? box.minX : box.maxX)
             + n.y * (n.y > 0 ? box.minY : box.maxY)
             + n.z * (n.z > 0 ? box.minZ : box.maxZ)
             + plane.constant;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Highest Signed Distance of a Box From a Plane
    // ------------------------------------------------------------
    // Below 0: the plane takes the whole box away. The model's materials clip
    // by every plane in the list (a point on the cut side of any one goes),
    // so one such plane is enough.
    // ------------------------------------------------------------
    function Na__DistanceCulling__BoxMaxDistance(plane, box) {
        const n = plane.normal;
        return n.x * (n.x > 0 ? box.maxX : box.minX)
             + n.y * (n.y > 0 ? box.maxY : box.minY)
             + n.z * (n.z > 0 ? box.maxZ : box.minZ)
             + plane.constant;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Gather the Floor Bands in Force This Frame
    // ------------------------------------------------------------
    // A band counts while its floor is drawn and no cut takes any of it away.
    // A cut that is not level opens the floors from the side, so while one is
    // active no band counts at all.
    // ------------------------------------------------------------
    function Na__DistanceCulling__CollectFrameBands(planes) {
        const frame = Na__DistanceCulling__FrameBands;
        frame.length = 0;
        if (!Na__DistanceCulling__BehindFloorEnabled || Na__DistanceCulling__FloorBands.length === 0) return frame;

        for (let p = 0; p < planes.length; p++) {
            if (Math.abs(planes[p].normal.y) < Na__DistanceCulling__LevelPlaneMinNormalY) return frame;
        }

        for (const entry of Na__DistanceCulling__FloorBands) {
            if (!Na__DistanceCulling__IsDrawn(entry.group)) continue;

            let drawn = true;
            for (const root of entry.roots) {
                if (root.visible === false) { drawn = false; break; }    // <-- The group is drawn, so the root's own flag decides
            }
            if (!drawn) continue;

            let whole = true;
            for (let p = 0; p < planes.length; p++) {
                if (Na__DistanceCulling__BoxMinDistance(planes[p], entry.band) < 0) { whole = false; break; }
            }
            if (whole) frame.push(entry.band);
        }
        return frame;
    }
    // ------------------------------------------------------------


    // FUNCTION | Update Item Visibility Against the Camera
    // ------------------------------------------------------------
    // Called each rendered frame (camera-move only under the invalidation
    // render loop). An item is hidden beyond its cull distance; furniture and
    // decor are also hidden when a section cut takes them wholly away, or
    // when a floor stands between them and the camera. Returns true when any
    // visibility flag changed (so the caller can request a redraw).
    // ------------------------------------------------------------
    function Na__DistanceCulling__Update(cameraWorldPos) {
        if (!Na__DistanceCulling__Enabled) return false;
        if (!cameraWorldPos || Na__DistanceCulling__Registry.length === 0) return false;

        const planes    = (Na__DistanceCulling__CutAwayEnabled || Na__DistanceCulling__BehindFloorEnabled)
            ? (Na__SectionClipping__GetPlanes() || Na__DistanceCulling__NoPlanes)
            : Na__DistanceCulling__NoPlanes;
        const cutPlanes = (Na__DistanceCulling__CutAwayEnabled && planes.length > 0) ? planes : null;
        const bands     = Na__DistanceCulling__CollectFrameBands(planes);
        const bandCount = bands.length;
        const margin    = Na__DistanceCulling__FloorEdgeMarginUnits;
        const camX      = cameraWorldPos.x;
        const camY      = cameraWorldPos.y;
        const camZ      = cameraWorldPos.z;

        let changed = false;

        for (const entry of Na__DistanceCulling__Registry) {
            let hiddenBy = Na__DistanceCulling__HiddenByNone;

            if (cameraWorldPos.distanceToSquared(entry.centre) > entry.thresholdSq) {
                hiddenBy = Na__DistanceCulling__HiddenByDistance;        // <-- Nearest-point cull (threshold includes item radius)
            } else if (entry.unseen) {
                if (cutPlanes !== null) {
                    for (let p = 0; p < cutPlanes.length; p++) {
                        if (Na__DistanceCulling__BoxMaxDistance(cutPlanes[p], entry.box) < 0) {
                            hiddenBy = Na__DistanceCulling__HiddenByCut;
                            break;
                        }
                    }
                }
                if (hiddenBy === Na__DistanceCulling__HiddenByNone) {
                    for (let b = 0; b < bandCount; b++) {
                        if (Na__FloorBands__IsBehind(bands[b], camX, camY, camZ, entry.box, margin)) {
                            hiddenBy = Na__DistanceCulling__HiddenByFloor;
                            break;
                        }
                    }
                }
            }

            entry.hiddenBy = hiddenBy;
            const shouldBeVisible = hiddenBy === Na__DistanceCulling__HiddenByNone;
            if (entry.node.visible !== shouldBeVisible) {
                entry.node.visible = shouldBeVisible;                    // <-- Toggle individual item only
                changed = true;
            }
        }

        return changed;
    }
    // ------------------------------------------------------------

// endregion ----


// #Region ---
// REGION | Runtime Toggle
// -----

    // FUNCTION | Enable or Disable Culling at Runtime
    // ------------------------------------------------------------
    // When disabling, all registered item nodes are restored to visible so
    // nothing stays hidden from a prior cull pass.
    // ------------------------------------------------------------
    function Na__DistanceCulling__SetEnabled(enabled) {
        Na__DistanceCulling__Enabled = enabled === true;

        if (!Na__DistanceCulling__Enabled) {
            for (const entry of Na__DistanceCulling__Registry) {
                entry.node.visible = true;                               // <-- Restore all on disable
                entry.hiddenBy     = Na__DistanceCulling__HiddenByNone;
            }
            Na__DistanceCulling__FrameBands.length = 0;
        }

        return Na__DistanceCulling__Enabled;
    }
    // ------------------------------------------------------------


    // FUNCTION | Report Current Enable State
    // ------------------------------------------------------------
    function Na__DistanceCulling__IsEnabled() {
        return Na__DistanceCulling__Enabled;
    }
    // ------------------------------------------------------------

// endregion ----


// #Region ---
// REGION | Runtime Distance Control
// -----

    // FUNCTION | Retune the Cull Distance at Runtime (Mm)
    // ------------------------------------------------------------
    // Applies a new cull distance to an already-built registry in place: every
    // entry keeps its cached bounding radius, so only the squared threshold is
    // recomputed (no geometry is re-measured). Safe to call before the registry
    // exists - the value is then picked up by the next RegisterModelGroups
    // pass - and safe to call again after a model-group switch.
    //
    // Visibility flags are NOT touched here; the caller drives the next
    // Update(cameraWorldPos) pass so items settle against the live camera.
    // Returns false when the value is not a usable positive distance.
    // ------------------------------------------------------------
    function Na__DistanceCulling__SetCullDistanceMm(cullDistanceMm) {
        if (!Number.isFinite(cullDistanceMm) || cullDistanceMm <= 0) return false;

        Na__DistanceCulling__CullDistanceMm    = cullDistanceMm;
        Na__DistanceCulling__CullDistanceUnits = Na__Math__ConvertMmToUnits(cullDistanceMm);

        for (const entry of Na__DistanceCulling__Registry) {
            entry.thresholdSq = Na__DistanceCulling__ComputeThresholdSq(entry.radius, entry.factor);  // <-- Radius and factor cached at registration
        }

        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Report the Active Cull Distance (Mm)
    // ------------------------------------------------------------
    // Returns 0 when culling is disabled by AppConfig.
    // ------------------------------------------------------------
    function Na__DistanceCulling__GetCullDistanceMm() {
        return Na__DistanceCulling__CullDistanceMm;
    }
    // ------------------------------------------------------------


    // FUNCTION | Snapshot Culling State for the Dev Tools Readout
    // ------------------------------------------------------------
    // culledCount counts registered items currently flagged not-visible. Other
    // systems (context-menu hide, isolate) can also clear an item's .visible,
    // so treat it as "hidden right now", not strictly "hidden by distance".
    // The counts by reason (distance, behind a floor, cut away) are what the
    // last Update decided; floorBands lists every band, active ones as of
    // that Update.
    // ------------------------------------------------------------
    function Na__DistanceCulling__GetStats() {
        let culledCount          = 0;
        let decorRegisteredCount = 0;
        let decorCulledCount     = 0;
        const reasonCounts       = [0, 0, 0, 0];
        for (const entry of Na__DistanceCulling__Registry) {
            const hidden = entry.node.visible === false;
            if (hidden) culledCount++;
            if (entry.isDecor) {
                decorRegisteredCount++;
                if (hidden) decorCulledCount++;
            }
            reasonCounts[entry.hiddenBy] = (reasonCounts[entry.hiddenBy] || 0) + 1;
        }

        const unitsPerMm = Na__Math__ConvertMmToUnits(1);
        return {
            enabled              : Na__DistanceCulling__Enabled,
            cullDistanceMm       : Na__DistanceCulling__CullDistanceMm,
            decorDistanceFactor  : Na__DistanceCulling__DecorFactor,
            decorDistanceMm      : Na__DistanceCulling__CullDistanceMm * Na__DistanceCulling__DecorFactor,
            registeredCount      : Na__DistanceCulling__Registry.length,
            culledCount          : culledCount,
            decorRegisteredCount : decorRegisteredCount,
            decorCulledCount     : decorCulledCount,
            behindFloorEnabled   : Na__DistanceCulling__BehindFloorEnabled,
            cutAwayEnabled       : Na__DistanceCulling__CutAwayEnabled,
            distanceCulledCount  : reasonCounts[Na__DistanceCulling__HiddenByDistance],
            behindFloorCount     : reasonCounts[Na__DistanceCulling__HiddenByFloor],
            cutAwayCount         : reasonCounts[Na__DistanceCulling__HiddenByCut],
            floorBandCount       : Na__DistanceCulling__FloorBands.length,
            activeFloorBandCount : Na__DistanceCulling__FrameBands.length,
            floorBands           : Na__DistanceCulling__FloorBands.map((entry) => ({
                categoryKey : entry.categoryKey,
                facing      : entry.band.facing,
                levelMm     : Math.round(entry.band.minY / unitsPerMm),
                floorAreaM2 : Math.round(entry.band.solidArea / (unitsPerMm * unitsPerMm) / 10000) / 100,
                active      : Na__DistanceCulling__FrameBands.includes(entry.band)
            })),
            categoryTokens       : Na__DistanceCulling__CategoryTokens.slice(),  // <-- Copy; callers must not mutate module state
            decorCategoryTokens  : Na__DistanceCulling__DecorTokens.slice(),
            unseenCategoryTokens : Na__DistanceCulling__UnseenTokens.slice(),
            floorCategoryTokens  : Na__DistanceCulling__FloorTokens.slice()
        };
    }
    // ------------------------------------------------------------

// endregion ----


// #Region ---
// REGION | Module Exports
// -----

    // MODULE EXPORTS | Distance Culling API
    // ------------------------------------------------------------
    export {
        Na__DistanceCulling__Initialize,
        Na__DistanceCulling__RegisterModelGroups,
        Na__DistanceCulling__Update,
        Na__DistanceCulling__SetEnabled,
        Na__DistanceCulling__IsEnabled,
        Na__DistanceCulling__SetCullDistanceMm,
        Na__DistanceCulling__GetCullDistanceMm,
        Na__DistanceCulling__GetStats
    };
    // ------------------------------------------------------------

// endregion ----
