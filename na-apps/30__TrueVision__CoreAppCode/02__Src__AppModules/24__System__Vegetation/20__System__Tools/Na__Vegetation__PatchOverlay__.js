// =============================================================================
// TRUEVISION3D - VEGETATION - PAINTED PATCH 3D OVERLAY
// =============================================================================
//
// FILE       : Na__Vegetation__PatchOverlay__.js
// NAMESPACE  : Na__VegPatchOverlay
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Draw transparent muted green 3D surface-draped overlays for every painted
//              brush patch while the Brush Tool is open, registered as an interactive
//              overlay on layer 1 so it never appears in exports, drawings or for clients
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "Add a coloured overlay to show brushed areas use a slightly
//   differenty shade of tansparent muted green for each painted area."
// - ON LAYER 1, REGISTERED WITH Na__InteractiveOverlays (note 11, recipe a):
//   Drawn on both PureEngine and MaxEngine during live 3D frames only, depth-tested
//   against the whitecard building so walls in front hide beds behind them and plants
//   stand cleanly on top, while staying completely out of normal/profile/SSAO passes,
//   exports, stills, thumbnails, video, Layout Editor sheets and drawings.
// - ONE UNIFORM SEAMLESS WASH PER PATCH: Marching Squares triangles built once per
//   patch from its signed-disc CSG marks (Na__Vegetation__PatchModel__.js), so strokes
//   that overlap never double-blend into blotchy seams.
// - HOVER AND SELECTION ARE ZERO-REBUILD: switching the active or hovered patch updates
//   only material opacities, border line weight, render order and a tiny Y lift.
// - NEVER HIT BY A RAYCAST: every mesh and border disables raycast, so model picks and
//   orbit never see the overlay.
//
// FRAMES:
// - Geometry is in world metres, Y up, lifted above the picked surface by SurfaceLiftMm.
//
// INTEGRATION:
// - Driven by ./Na__Vegetation__BushTool__.js while the Brush Tool section is open.
// - @delegate: ../01__Core__Engine/Na__Vegetation__PatchModel__.js
// - @delegate: ../../05__RenderPipeline/Na__RenderLoop__InteractiveOverlays__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.1.0 (ValeVision3D v2.99.55)
// - Wall patch overlay support: Na__VegPatchOverlay__SampleWallSurface (cached perpendicular
//   wall probes), wall Marching Squares dispatch, and stagger lift along wallNormal so
//   overlapping wall patches never z-fight on vertical facades.
//
// 15-Dec-2026 - Version 1.0.0 (ValeVision3D v2.99.46)
// - Initial build: layer-1 interactive overlay for muted green painted patches, with
//   cached surface probes and crisp fat-line borders.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js and Fat Lines
    // ------------------------------------------------------------
    import * as THREE from 'three';
    import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
    import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
    import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Loop, Interactive Overlays and Patch Sums
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    import {
        Na__InteractiveOverlays__Register,
        Na__InteractiveOverlays__SetWanted
    } from '../../05__RenderPipeline/Na__RenderLoop__InteractiveOverlays__.js';
    import { Na__VegPick__Under, Na__VegPick__IntoSurface } from './Na__Vegetation__SurfacePick__.js';
    import { Na__VegBrush__NormalArray } from '../01__Core__Engine/Na__Vegetation__BrushModel__.js';
    import {
        Na__VegPatch__ShadeOf,
        Na__VegPatch__SurfaceSignature,
        Na__VegPatch__BuildPatchSurface
    } from '../01__Core__Engine/Na__Vegetation__PatchModel__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Layer, Render Order and Line Widths
    // ------------------------------------------------------------
    const Na__VegPatchOverlay__LAYER           = 1;                            // <-- Both engines draw it; profile/SSAO captures skip it (trap T6)
    const Na__VegPatchOverlay__BASE_ORDER      = 8500;                         // <-- Transparent queue, cleanly above ground and below drawn volumes
    const Na__VegPatchOverlay__HOVER_ORDER     = 8580;
    const Na__VegPatchOverlay__ACTIVE_ORDER    = 8600;
    const Na__VegPatchOverlay__BORDER_IDLE_PX  = 1.8;
    const Na__VegPatchOverlay__BORDER_HOVER_PX = 2.4;
    const Na__VegPatchOverlay__BORDER_ACT_PX   = 2.6;
    const Na__VegPatchOverlay__STEP_LIFT_M     = 0.0015;                       // <-- 1.5 mm stagger between overlapping patches so they never fight
    const Na__VegPatchOverlay__ACTIVE_LIFT_M   = 0.003;
    const Na__VegPatchOverlay__NOOP_RAYCAST    = () => {};
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Overlay Root, Per-Patch Meshes and Cached Probes
    // ------------------------------------------------------------
    const Na__VegPatchOverlay__State = {
        scene        : null,
        root         : null,
        config       : null,
        wanted       : false,
        entries      : new Map(),                                              // <-- uid -> { group, fillMesh, borderLine, signature, surface, index }
        surfaceCache : new Map(),                                              // <-- 'x:yBucket:z' -> { yMm, normalY } | null
        wallCache    : new Map()                                               // <-- 'x:y:z:nx:ny:nz' -> { pointMm, normal, signedOffsetMm } | null
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Mark an Object as a Non-Pickable Layer-1 Authoring Helper
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__TagHelper(object) {
        object.layers.set(Na__VegPatchOverlay__LAYER);
        object.userData.naSectionCutHelper   = true;
        object.userData.naCrossSectionHelper = true;
        object.raycast                       = Na__VegPatchOverlay__NOOP_RAYCAST;
        object.frustumCulled                 = false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Dispose One Patch Entry's GPU Geometries and Materials
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__DisposeEntry(entry) {
        if (!entry) return;
        if (entry.fillMesh) {
            entry.fillMesh.geometry.dispose();
            entry.fillMesh.material.dispose();
            entry.fillMesh = null;
        }
        if (entry.borderLine) {
            entry.borderLine.geometry.dispose();
            entry.borderLine.material.dispose();
            entry.borderLine = null;
        }
        if (entry.group && entry.group.parent) {
            entry.group.parent.remove(entry.group);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read Overlay Config Numbers with Safe Fallbacks
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__OptionsFrom(patch, config) {
        const cfg  = config || Na__VegPatchOverlay__State.config || {};
        const opts = {
            gridCellMm     : cfg.Vegetation__BrushOverlay__GridCellMm || 180,
            maxCells       : cfg.Vegetation__BrushOverlay__MaxCellsPerPatch || 4500,
            surfaceLiftMm  : Number.isFinite(cfg.Vegetation__BrushOverlay__SurfaceLiftMm) ? cfg.Vegetation__BrushOverlay__SurfaceLiftMm : 18,
            maxSlopeDeg    : Number.isFinite(patch.Vegetation__Patch__MaxSlopeDeg) ? patch.Vegetation__Patch__MaxSlopeDeg : 35,
            sameHeightOnly : patch.Vegetation__Patch__SameHeightOnly === true,
            sameHeightMm   : patch.Vegetation__Patch__SameHeightMm > 0 ? patch.Vegetation__Patch__SameHeightMm : 200
        };
        if (patch && patch.Vegetation__Patch__Surface === 'Wall') {
            opts.surface              = 'Wall';
            opts.wallNormal           = patch.Vegetation__Patch__WallNormal || null;
            opts.sameWallPlaneOnly    = patch.Vegetation__Patch__SameWallPlaneOnly !== false;
            opts.wallPlaneToleranceMm = patch.Vegetation__Patch__WallPlaneToleranceMm > 0 ? patch.Vegetation__Patch__WallPlaneToleranceMm : 180;
        }
        return opts;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Fill Mesh and Crisp Border for One Patch Surface
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__BuildMeshes(entry, surface, shade) {
        if (entry.fillMesh) {
            entry.group.remove(entry.fillMesh);
            entry.fillMesh.geometry.dispose();
            entry.fillMesh.material.dispose();
            entry.fillMesh = null;
        }
        if (entry.borderLine) {
            entry.group.remove(entry.borderLine);
            entry.borderLine.geometry.dispose();
            entry.borderLine.material.dispose();
            entry.borderLine = null;
        }

        if (surface.fillPositionsM && surface.fillPositionsM.length >= 9) {
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.BufferAttribute(surface.fillPositionsM, 3));
            geometry.computeBoundingSphere();
            const material = new THREE.MeshBasicMaterial({
                color       : new THREE.Color(shade.Shade__Fill),
                transparent : true,
                opacity     : 0.24,
                depthTest   : true,
                depthWrite  : false,
                side        : THREE.DoubleSide,
                toneMapped  : false
            });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.name = 'Na__VegPatchOverlay__Fill__' + entry.uid;
            Na__VegPatchOverlay__TagHelper(mesh);
            entry.group.add(mesh);
            entry.fillMesh = mesh;
        }

        if (surface.borderPositionsM && surface.borderPositionsM.length >= 6) {
            const lineGeo = new LineSegmentsGeometry();
            lineGeo.setPositions(surface.borderPositionsM);
            const lineMat = new LineMaterial({
                color       : new THREE.Color(shade.Shade__Border),
                linewidth   : Na__VegPatchOverlay__BORDER_IDLE_PX,
                transparent : true,
                opacity     : 0.62,
                depthTest   : true,
                depthWrite  : false,
                toneMapped  : false
            });
            const border = new LineSegments2(lineGeo, lineMat);
            border.name = 'Na__VegPatchOverlay__Border__' + entry.uid;
            Na__VegPatchOverlay__TagHelper(border);
            entry.group.add(border);
            entry.borderLine = border;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Style One Entry for Idle, Hovered or Active State (Zero Rebuild)
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__StyleEntry(entry, shade, index, isActive, isHover, config, patch) {
        const cfg = config || Na__VegPatchOverlay__State.config || {};
        const fillIdle    = Number.isFinite(cfg.Vegetation__BrushOverlay__FillOpacity) ? cfg.Vegetation__BrushOverlay__FillOpacity : 0.24;
        const fillActive  = Number.isFinite(cfg.Vegetation__BrushOverlay__ActiveFillOpacity) ? cfg.Vegetation__BrushOverlay__ActiveFillOpacity : 0.34;
        const edgeIdle    = Number.isFinite(cfg.Vegetation__BrushOverlay__BorderOpacity) ? cfg.Vegetation__BrushOverlay__BorderOpacity : 0.62;
        const edgeActive  = Number.isFinite(cfg.Vegetation__BrushOverlay__ActiveBorderOpacity) ? cfg.Vegetation__BrushOverlay__ActiveBorderOpacity : 0.90;
        const edgeHover   = Number.isFinite(cfg.Vegetation__BrushOverlay__HoverBorderOpacity) ? cfg.Vegetation__BrushOverlay__HoverBorderOpacity : 0.85;

        const baseOrder = isActive ? Na__VegPatchOverlay__ACTIVE_ORDER
                        : isHover  ? Na__VegPatchOverlay__HOVER_ORDER
                        : (Na__VegPatchOverlay__BASE_ORDER + (index % 60));

        const liftM = ((index % 8) * Na__VegPatchOverlay__STEP_LIFT_M) + (isActive ? Na__VegPatchOverlay__ACTIVE_LIFT_M : 0);
        if (patch && patch.Vegetation__Patch__Surface === 'Wall') {
            const wn = Na__VegBrush__NormalArray(patch.Vegetation__Patch__WallNormal) || [0, 0, 1];
            entry.group.position.set(wn[0] * liftM, wn[1] * liftM, wn[2] * liftM);
        } else {
            entry.group.position.set(0, liftM, 0);
        }

        if (entry.fillMesh) {
            entry.fillMesh.material.color.set(shade.Shade__Fill);
            entry.fillMesh.material.opacity = isActive ? fillActive : (isHover ? Math.min(fillActive, fillIdle + 0.05) : fillIdle);
            entry.fillMesh.renderOrder      = baseOrder;
        }
        if (entry.borderLine) {
            entry.borderLine.material.color.set(shade.Shade__Border);
            entry.borderLine.material.opacity   = isActive ? edgeActive : (isHover ? edgeHover : edgeIdle);
            entry.borderLine.material.linewidth = isActive ? Na__VegPatchOverlay__BORDER_ACT_PX : (isHover ? Na__VegPatchOverlay__BORDER_HOVER_PX : Na__VegPatchOverlay__BORDER_IDLE_PX);
            entry.borderLine.renderOrder        = baseOrder + 1;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Cached Surface Probe in Mm for Marching Squares and Patch Regeneration
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__SampleSurface(xMm, refYMm, zMm) {
        const cache = Na__VegPatchOverlay__State.surfaceCache;
        const key   = Math.round(xMm) + ':' + Math.round(refYMm / 100) + ':' + Math.round(zMm);
        if (cache.has(key)) return cache.get(key);
        const hit = Na__VegPick__Under(xMm / 1000, refYMm / 1000, zMm / 1000);
        const result = hit ? { yMm : hit.point.y * 1000, normalY : hit.normal.y } : null;
        if (cache.size > 40000) cache.clear();                                 // <-- Keep memory bounded across long sessions
        cache.set(key, result);
        return result;
    }
    // ------------------------------------------------------------


    // FUNCTION | Cached Perpendicular Wall Probe in Mm for Wall Marching Squares & Repopulation
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__SampleWallSurface(xMm, yMm, zMm, nx, ny, nz) {
        const cache = Na__VegPatchOverlay__State.wallCache;
        const key   = Math.round(xMm) + ':' + Math.round(yMm) + ':' + Math.round(zMm)
            + ':' + Math.round(nx * 100) + ':' + Math.round(ny * 100) + ':' + Math.round(nz * 100);
        if (cache.has(key)) return cache.get(key);
        const hit = Na__VegPick__IntoSurface([xMm / 1000, yMm / 1000, zMm / 1000], [nx, ny, nz]);
        const result = hit ? {
            pointMm        : [hit.point.x * 1000, hit.point.y * 1000, hit.point.z * 1000],
            normal         : [hit.normal.x, hit.normal.y, hit.normal.z],
            signedOffsetMm : hit.signedOffsetM * 1000
        } : null;
        if (cache.size > 40000) cache.clear();
        cache.set(key, result);
        return result;
    }
    // ------------------------------------------------------------


    // FUNCTION | Drop Cached Surface Probes (e.g. When Reopening the Brush Tool)
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__ClearSurfaceCache() {
        Na__VegPatchOverlay__State.surfaceCache.clear();
        Na__VegPatchOverlay__State.wallCache.clear();
    }
    // ------------------------------------------------------------


    // FUNCTION | Register the Overlay Root in the Scene, Once per Scene
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__Initialize(context, overlayConfig) {
        const state = Na__VegPatchOverlay__State;
        if (overlayConfig) state.config = overlayConfig;
        if (!context || !context.scene) return;
        if (state.scene === context.scene && state.root) return;

        if (state.root) Na__VegPatchOverlay__DisposeAll();
        const root = new THREE.Group();
        root.name = 'Na__Vegetation__BrushPatchesOverlay';
        Na__VegPatchOverlay__TagHelper(root);
        context.scene.add(root);
        Na__InteractiveOverlays__Register(root);
        state.scene  = context.scene;
        state.root   = root;
        state.wanted = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Bring Every Painted Patch Mesh into Line with the Current Project State
    // ------------------------------------------------------------
    // patches: [{ Vegetation__Patch__Uid, Vegetation__Patch__Marks, ... }, ...]
    // options: { visible, activeUid, hoverUid, config }
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__Sync(patches, options) {
        const state = Na__VegPatchOverlay__State;
        const opts  = options || {};
        if (opts.config) state.config = opts.config;
        if (!state.root) return;

        const list    = Array.isArray(patches) ? patches : [];
        const keepIds = new Set();

        for (let i = 0; i < list.length; i++) {
            const patch = list[i];
            const uid   = patch && patch.Vegetation__Patch__Uid;
            if (!uid) continue;
            keepIds.add(uid);

            const shade     = Na__VegPatch__ShadeOf(patch, state.config);
            const signature = Na__VegPatch__SurfaceSignature(patch);
            let entry       = state.entries.get(uid);

            if (!entry) {
                const group = new THREE.Group();
                group.name = 'Na__VegPatchOverlay__Patch__' + uid;
                Na__VegPatchOverlay__TagHelper(group);
                state.root.add(group);
                entry = { uid, group, fillMesh : null, borderLine : null, signature : '', surface : null, index : i };
                state.entries.set(uid, entry);
            }

            if (entry.signature !== signature) {
                const isWall  = patch.Vegetation__Patch__Surface === 'Wall';
                const sampler = isWall ? Na__VegPatchOverlay__SampleWallSurface : Na__VegPatchOverlay__SampleSurface;
                entry.surface = Na__VegPatch__BuildPatchSurface(
                    patch.Vegetation__Patch__Marks || [],
                    Na__VegPatchOverlay__OptionsFrom(patch, state.config),
                    sampler
                );
                entry.signature = signature;
                Na__VegPatchOverlay__BuildMeshes(entry, entry.surface, shade);
            }

            entry.index = i;
            Na__VegPatchOverlay__StyleEntry(
                entry,
                shade,
                i,
                uid === opts.activeUid,
                uid === opts.hoverUid && uid !== opts.activeUid,
                state.config,
                patch
            );
        }

        // REMOVE DELETED PATCHES
        state.entries.forEach((entry, uid) => {
            if (keepIds.has(uid)) return;
            Na__VegPatchOverlay__DisposeEntry(entry);
            state.entries.delete(uid);
        });

        const show = opts.visible === true && state.entries.size > 0;
        state.wanted = show;
        Na__InteractiveOverlays__SetWanted(state.root, show);
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Get (or Build) the Cached Plantable Surface for One Patch
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__GetSurface(patch, config) {
        if (!patch) return null;
        const state     = Na__VegPatchOverlay__State;
        const uid       = patch.Vegetation__Patch__Uid;
        const cfg       = config || state.config;
        const signature = Na__VegPatch__SurfaceSignature(patch);
        const existing  = uid ? state.entries.get(uid) : null;
        if (existing && existing.signature === signature && existing.surface) {
            return existing.surface;
        }
        const isWall  = patch.Vegetation__Patch__Surface === 'Wall';
        const sampler = isWall ? Na__VegPatchOverlay__SampleWallSurface : Na__VegPatchOverlay__SampleSurface;
        return Na__VegPatch__BuildPatchSurface(
            patch.Vegetation__Patch__Marks || [],
            Na__VegPatchOverlay__OptionsFrom(patch, cfg),
            sampler
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Hide the Overlay When the Brush Tool Folds or Closes
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__Hide() {
        const state = Na__VegPatchOverlay__State;
        state.wanted = false;
        if (state.root) Na__InteractiveOverlays__SetWanted(state.root, false);
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Dispose Every Patch Mesh (e.g. on Remove All)
    // ------------------------------------------------------------
    function Na__VegPatchOverlay__DisposeAll() {
        const state = Na__VegPatchOverlay__State;
        state.entries.forEach((entry) => Na__VegPatchOverlay__DisposeEntry(entry));
        state.entries.clear();
        state.surfaceCache.clear();
        state.wallCache.clear();
        state.wanted = false;
        if (state.root) Na__InteractiveOverlays__SetWanted(state.root, false);
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Painted Patch 3D Overlay API
    // ------------------------------------------------------------
    export {
        Na__VegPatchOverlay__Initialize,
        Na__VegPatchOverlay__SampleSurface,
        Na__VegPatchOverlay__SampleWallSurface,
        Na__VegPatchOverlay__ClearSurfaceCache,
        Na__VegPatchOverlay__Sync,
        Na__VegPatchOverlay__GetSurface,
        Na__VegPatchOverlay__Hide,
        Na__VegPatchOverlay__DisposeAll
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
