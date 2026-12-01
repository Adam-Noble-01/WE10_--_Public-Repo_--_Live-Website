// =============================================================================
// TRUEVISION3D - SECTION CUT ENGINE - SYSTEM LOGIC
// =============================================================================
//
// FILE       : Na__SectionCut__Engine__.js
// NAMESPACE  : Na__SectionCut
// MODULE     : Section Cut Engine - System Logic
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Live boolean-style section cuts with solid cap fills and clean profiles
// CREATED    : 31-Aug-2026
//
// DESCRIPTION:
// - This module answers "what gets CUT"; Na__SectionCut__CapMeshes__ answers
//   "what gets DRAWN". It owns the plane registry, the live clipping plane
//   array and the public API the 2D drawing systems drive.
// - Exactly ONE plane cuts at a time. A floor plan shows one storey and an
//   elevation shows one face, so the multi-plane cross-clipping the ValeVision
//   cross section tool performs is not needed here and is deliberately absent.
// - TWO PLANE ORIENTATIONS, ONE ENGINE. A horizontal plane gives a plan; a
//   vertical plane gives a section through an elevation. Everything past the
//   normal - the clip list, the view depth back plane, the cap fills and the
//   profile outlines - is orientation-agnostic and shared, because the cap
//   geometry solves in a basis built from whatever normal it is handed.
// - The active plane is applied to every model material as a THREE clipping
//   plane (renderer.localClippingEnabled), so the half-space above the cut
//   disappears from the model, its shadows and the profile-line passes.
// - The clip array instance is MUTATED, never replaced. Materials hold a
//   reference to it, so moving a datum only changes plane.constant - no scene
//   re-traversal, which is what keeps slider dragging smooth on a full house.
// - The public API is deliberately plan-shaped: callers give a cut height in
//   millimetres rather than constructing a THREE.Plane themselves.
// - A SECOND MODEL CAN BE CUT IN TANDEM. While the Existing and Proposed
//   comparison holds the other design phase beside the 3D view's own model
//   (SetCompanionRoot), the active cut applies to both: the same live clip
//   list goes on the companion's materials, and its caps are built from its
//   own geometry into a second pair, which the render loop draws on that
//   model's side of the line. They are rebuilt with the live caps on every
//   settle and hidden with them while a cut glides. With no companion,
//   nothing extra is cut, built or drawn.
//
// INTEGRATION:
// - Na__SectionCut__Initialize() is called once from Index.html after the
//   renderer, scene and model root exist.
// - Na__FloorPlan__ModeController__ and Na__Elevation__ModeController__ drive
//   Upsert / SetActive / Remove.
// - The render loop calls Na__SectionCut__RenderOverlay(camera) each frame
//   immediately after the composer (or the flat 2D drawing render), and,
//   with a comparison on, Na__SectionCut__RenderCompanionOverlay(camera)
//   confined to the other model's side of the line.
// - Na__UiFeature__PhaseCompare__ calls SetCompanionRoot as its line comes
//   on, and SetCompanionRoot(null) before the other phase leaves the scene.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 01-Dec-2026 - Version 1.3.1 (v2.190.10)
// - SetCompanionRoot, GetCompanionRoot and RenderCompanionOverlay: the cut
//   carries across the Existing and Proposed line, so the Storeys slider
//   slices the existing building and the proposal at the same height. The
//   companion's materials take the live clip list (and give it up when it
//   goes, so an off-scene phase is never left cut), and its caps are built
//   beside the live ones from the companion shown for the slice (the
//   comparison keeps it hidden between its own side's draws), after its
//   prepare hook has matched its storeys to the 3D view's.
// - A plane record remembers whether its caps are deferred (capsDeferred),
//   so a companion arriving while a cut glides waits for the settle.
// - ApplyClippingToRoot: the one traversal, for the model root and the
//   companion alike.
//
// 30-Nov-2026 - Version 1.3.0 (3D Storey Cut Slider)
// - Added liveDrag 'defer' mode on SetPlaneDistanceMm and options.deferCaps on
//   SetActivePlane so the interactive 3D storey cut slider glides the clipping
//   plane at 60 FPS without stale floating cap meshes, then recomputes crisp
//   caps and outlines the moment it settles.
// - Guarded RenderOverlay against drawing un-depth-tested caps when a 3D
//   camera sits on the kept side of the cut plane (distanceToPoint >= 0),
//   preventing caps bleeding through exterior walls when viewed from below.
// - Cleared pending throttle timers on settle, defer and plane removal.
//
// 20-Sep-2026 - Version 1.2.0 (Elevation Depth Fog)
// - RenderDepthInto: the live cut's caps drawn into a depth buffer somebody
//   else is building, tested against the model and clearing nothing. The
//   drawing's depth fog reads depth, and without the caps in it a poche took
//   the depth of the room behind it and faded with the far wall.
//
// 07-Sep-2026 - Version 1.1.0
// - Added UpsertVerticalPlane for elevation sections, and renamed the datum
//   mover to SetPlaneDistanceMm now that "height" is only half the story.
//   SetPlaneHeightMm stays as a wrapper so the floor plan callers are
//   untouched. The plane record, the clip list and the view depth back plane
//   were already orientation-agnostic and needed no change.
//
// 31-Aug-2026 - Version 1.0.0
// - Initial implementation for the Floor Plan Builder. The cut/fill maths is
//   the ported ValeVision engine; the driver around it is new and carries
//   none of the face-selection, gizmo, flip or placement-mode UX.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Core
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Loop and Shared Clipping State
    // ------------------------------------------------------------
    // The profile-line pass renders with override materials, which bypass
    // per-mesh clippingPlanes. It reads the live plane array from the shared
    // state module instead - without this the linework keeps drawing the
    // roof that the cut has already removed.
    // @delegate: ../05__RenderPipeline/Na__RenderEffect__SectionClipping__State.js
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    import {
        Na__SectionClipping__SetPlanes,
        Na__SectionClipping__SetOverlayRenderer
    } from '../05__RenderPipeline/Na__RenderEffect__SectionClipping__State.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Math Utilities
    // ------------------------------------------------------------
    import { Na__Math__ConvertMmToUnits } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Cap Meshes, Overlay Scene and Config State
    // ------------------------------------------------------------
    // @delegate: ./Na__SectionCut__CapMeshes__.js
    // @delegate: ./Na__SectionCut__ConfigState__.js
    // ------------------------------------------------------------
    import {
        Na__SectMesh__EnsureOverlayScene,
        Na__SectMesh__BuildMeshes,
        Na__SectMesh__DisposeMeshes,
        Na__SectMesh__DisposeCompanionMeshes,
        Na__SectMesh__HideMeshes,
        Na__SectMesh__RepaintAll,
        Na__SectMesh__HandleResize,
        Na__SectMesh__RecomputeCaps,
        Na__SectMesh__RecomputeCompanionCaps,
        Na__SectMesh__RenderOverlay,
        Na__SectMesh__RenderCompanionOverlay,
        Na__SectMesh__RenderDepthInto
    } from './Na__SectionCut__CapMeshes__.js';
    import {
        Na__SectCutCfg__Load,
        Na__SectCutCfg__DragThrottleMs,
        Na__SectCutCfg__GetAppearance,
        Na__SectCutCfg__SetAppearance
    } from './Na__SectionCut__ConfigState__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Plan Cut Plane Normal
    // ------------------------------------------------------------
    // Points DOWN, so the KEPT half-space is everything below the cut - which
    // is exactly what a floor plan shows. With this normal a plane at world
    // height h has constant h, because distanceToPoint(p) = -p.y + h is
    // positive (kept) whenever p.y sits below h.
    // ------------------------------------------------------------
    const Na__SectCut__PLAN_NORMAL_X = 0;
    const Na__SectCut__PLAN_NORMAL_Y = -1;
    const Na__SectCut__PLAN_NORMAL_Z = 0;
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Vertical Plane Normal Tolerance
    // ------------------------------------------------------------
    // A view direction shorter than this in the horizontal plane is not a
    // direction at all - it is a straight-down look that belongs to a plan.
    // ------------------------------------------------------------
    const Na__SectCut__MIN_NORMAL_LENGTH = 1e-6;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Render Context (set once at init)
    // ------------------------------------------------------------
    let Na__SectCut__Renderer     = null;   // <-- WebGLRenderer (localClippingEnabled is switched on here)
    let Na__SectCut__ModelRoot    = null;   // <-- Object3D holding the loaded model groups
    let Na__SectCut__PipelineRef  = null;   // <-- Mutable ref to post-processing state (profile line cache)
    let Na__SectCut__Initialized  = false;  // <-- Guard so every public call is a safe no-op before init
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Model Cut in Tandem (null unless a comparison is on)
    // ------------------------------------------------------------
    let Na__SectCut__CompanionRoot    = null;   // <-- The other design phase's root, in the scene beside the model root
    let Na__SectCut__CompanionPrepare = null;   // <-- Optional: shows its storeys as the 3D view's model shows its own, before each slice
    // ------------------------------------------------------------

    // MODULE VARIABLES | Plane Registry and Live Clip List
    // ------------------------------------------------------------
    const Na__SectCut__Planes   = new Map();   // <-- id -> plane record
    let   Na__SectCut__ActiveId = null;        // <-- Id of the single cutting plane (null = no cut)
    const Na__SectCut__ClipList = [];          // <-- LIVE array handed to materials; mutated in place, never replaced
    // ------------------------------------------------------------

    // MODULE VARIABLES | Config Load Promise and Drag Throttle
    // ------------------------------------------------------------
    let Na__SectCut__LoadPromise     = null;   // <-- One-time config load, so init can be awaited
    let Na__SectCut__ThrottleTimer   = null;   // <-- Active throttle window while a datum slider moves
    let Na__SectCut__ThrottlePending = null;   // <-- Id awaiting the trailing recompute
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Clipping Plane Application
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Hand Every Material Under One Root a Clip List (null Clears It)
    // ------------------------------------------------------------
    function Na__SectCut__ApplyClippingToRoot(root, clipList) {
        if (!root) return;

        root.traverse((obj) => {
            if (!obj.material) return;
            if (obj.userData && obj.userData.naSectionCutHelper) return;         // <-- Defensive: never clip our own helpers
            const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (let i = 0; i < materials.length; i++) {
                materials[i].clippingPlanes = clipList;                          // <-- Live array reference (or null when no cut)
                materials[i].clipShadows    = (clipList !== null);               // <-- Shadows follow the cut
            }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply the Live Clip List to Every Model Material
    // ------------------------------------------------------------
    // Re-invoked whenever the model root changes (design phase switch) or a
    // plane is activated, because a material swap replaces the instances that
    // were holding the array reference. The model cut in tandem, while a
    // comparison holds one, takes the same list.
    // ------------------------------------------------------------
    function Na__SectCut__ApplyClippingToModel() {
        const clipList = Na__SectCut__ClipList.length > 0 ? Na__SectCut__ClipList : null;
        Na__SectCut__ApplyClippingToRoot(Na__SectCut__ModelRoot, clipList);
        Na__SectCut__ApplyClippingToRoot(Na__SectCut__CompanionRoot, clipList);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Sync a Plane's Optional Back (View Depth) Plane
    // ------------------------------------------------------------
    // A second parallel plane with the opposite normal, offset into the kept
    // half-space. Only needed when a model has no floor slabs - without it an
    // upper-storey plan shows the storey below bleeding through. null gives
    // the normal infinite half-space cut.
    // ------------------------------------------------------------
    function Na__SectCut__UpdateBackPlane(record) {
        const depth = record.depthUnits;
        if (!Number.isFinite(depth) || depth <= 0) {
            record.backPlane = null;
            return;
        }
        if (!record.backPlane) record.backPlane = new THREE.Plane();
        const planePos = -record.plane.constant;                                 // <-- Position of the primary along its own normal
        record.backPlane.normal.copy(record.plane.normal).negate();              // <-- Kept side faces back toward the primary
        record.backPlane.constant = planePos + depth;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Rebuild the Live Clip List From the Active Plane
    // ------------------------------------------------------------
    function Na__SectCut__SyncClipList() {
        Na__SectCut__ClipList.length = 0;                                        // <-- Mutate: materials keep their reference

        const record = Na__SectCut__ActiveId ? Na__SectCut__Planes.get(Na__SectCut__ActiveId) : null;
        if (record && record.enabled) {
            Na__SectCut__ClipList.push(record.plane);
            if (record.backPlane) Na__SectCut__ClipList.push(record.backPlane);  // <-- Optional view depth below the cut
        }

        Na__SectCut__ApplyClippingToModel();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Invalidate the Profile Lines Scene Cache
    // ------------------------------------------------------------
    function Na__SectCut__InvalidateProfileCache() {
        const pipeline = Na__SectCut__PipelineRef && Na__SectCut__PipelineRef.current;
        if (pipeline && typeof pipeline.invalidateProfileLinesCache === 'function') {
            pipeline.invalidateProfileLinesCache();                              // <-- Cap meshes joined or left the scene
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cap Recomputation Scheduling
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Recompute One Plane's Caps If It Is the Active Cut
    // ------------------------------------------------------------
    // A plane that is not the active cut contributes nothing to the view, so
    // it is hidden rather than recomputed and never costs anything.
    // ------------------------------------------------------------
    function Na__SectCut__RecomputeCaps(id) {
        const record = Na__SectCut__Planes.get(id);
        if (!record || !Na__SectCut__ModelRoot) return;

        if (!record.enabled || id !== Na__SectCut__ActiveId) {
            Na__SectMesh__HideMeshes(record);
            return;
        }
        record.capsDeferred = false;
        Na__SectMesh__RecomputeCaps(record, Na__SectCut__ModelRoot);
        Na__SectCut__RecomputeCompanionCaps(record);                         // <-- Nothing without a comparison
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Rebuild the Companion's Caps for a Plane
    // ------------------------------------------------------------
    // The comparison keeps the companion's root hidden between its own side's
    // draws, and a hidden branch slices to nothing, so the root is shown for
    // the slice alone and put back as found; nothing is drawn in between.
    // Its storeys are matched to the 3D view's first, as its side's draw will
    // match them.
    // ------------------------------------------------------------
    function Na__SectCut__RecomputeCompanionCaps(record) {
        const root = Na__SectCut__CompanionRoot;
        if (!root || !record) return;

        if (typeof Na__SectCut__CompanionPrepare === 'function') {
            try { Na__SectCut__CompanionPrepare(); } catch (error) { console.warn('[TrueVision3D] Section cut companion prepare failed:', error); }
        }

        const wasVisible = root.visible;
        root.visible = true;
        try {
            Na__SectMesh__RecomputeCompanionCaps(record, root);
        } finally {
            root.visible = wasVisible;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hide a Plane's Caps Until It Settles
    // ------------------------------------------------------------
    // Both models' caps, while the clip plane glides on ahead of them.
    // ------------------------------------------------------------
    function Na__SectCut__DeferCaps(record) {
        if (!record) return;
        record.capsDeferred = true;
        Na__SectMesh__HideMeshes(record);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cancel Any Pending Throttled Cap Rebuild
    // ------------------------------------------------------------
    function Na__SectCut__ClearPendingThrottle(id) {
        if (id && Na__SectCut__ThrottlePending !== null && Na__SectCut__ThrottlePending !== id) return;
        if (Na__SectCut__ThrottleTimer !== null) {
            window.clearTimeout(Na__SectCut__ThrottleTimer);
            Na__SectCut__ThrottleTimer = null;
        }
        Na__SectCut__ThrottlePending = null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Throttled Recompute for Continuous Slider Movement
    // ------------------------------------------------------------
    // Leading-edge recompute, then a trailing one after the gap, so a dragged
    // slider updates continuously without queueing a rebuild per pixel.
    // ------------------------------------------------------------
    function Na__SectCut__ThrottledRecompute(id) {
        if (Na__SectCut__ThrottleTimer !== null) {
            Na__SectCut__ThrottlePending = id;                                   // <-- Coalesce into the pending trailing pass
            return;
        }

        Na__SectCut__RecomputeCaps(id);

        Na__SectCut__ThrottleTimer = window.setTimeout(() => {
            Na__SectCut__ThrottleTimer = null;
            const pending = Na__SectCut__ThrottlePending;
            Na__SectCut__ThrottlePending = null;
            if (pending !== null) Na__SectCut__RecomputeCaps(pending);            // <-- Land on the final datum
        }, Na__SectCutCfg__DragThrottleMs());
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Plane Management
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Create or Update a Plane Record From a Normal and Offset
    // ------------------------------------------------------------
    // The single body behind both public upserts. normalX/Y/Z point toward the
    // KEPT half-space and constantUnits is the plane's THREE constant, so
    // distanceToPoint(p) = n.p + c is positive exactly where geometry survives.
    // The normal is always REWRITTEN on an existing record, never assumed
    // unchanged, because an elevation can be spun to a new direction while
    // keeping its id.
    // ------------------------------------------------------------
    function Na__SectCut__UpsertPlaneRecord(id, normalX, normalY, normalZ, constantUnits, depthUnits) {
        Na__SectMesh__EnsureOverlayScene();

        let record = Na__SectCut__Planes.get(id);
        if (!record) {
            const meshes = Na__SectMesh__BuildMeshes(id);
            record = {
                id           : id,
                plane        : new THREE.Plane(new THREE.Vector3(normalX, normalY, normalZ), constantUnits),
                backPlane    : null,
                depthUnits   : depthUnits,
                capMesh      : meshes.capMesh,
                outlineMesh  : meshes.outlineMesh,
                companion    : null,                                            // <-- The companion's cap and outline pair, built on first use
                capsDeferred : false,                                           // <-- True while a glide has its caps hidden
                enabled      : true
            };
            Na__SectCut__Planes.set(id, record);
        } else {
            record.plane.normal.set(normalX, normalY, normalZ);
            record.plane.constant = constantUnits;                               // <-- Mutated in place: materials keep their reference
            record.depthUnits     = depthUnits;
        }

        Na__SectCut__UpdateBackPlane(record);
        Na__SectCut__SyncClipList();
        if (id === Na__SectCut__ActiveId) Na__SectCut__RecomputeCaps(id);
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Convert an Optional Millimetre Depth to Scene Units
    // ------------------------------------------------------------
    function Na__SectCut__DepthUnits(depthMm) {
        return (Number.isFinite(depthMm) && depthMm > 0)
            ? Na__Math__ConvertMmToUnits(depthMm)
            : null;                                                              // <-- null is the ordinary infinite cut
    }
    // ------------------------------------------------------------


    // FUNCTION | Create or Update a Horizontal Cut Plane by Id
    // ------------------------------------------------------------
    // cutHeightMm is the absolute world height of the cut in millimetres.
    // The kept half-space is everything BELOW it, which is what a floor plan
    // shows. depthMm is optional (null = infinite cut downward).
    // ------------------------------------------------------------
    function Na__SectionCut__UpsertHorizontalPlane(id, cutHeightMm, depthMm) {
        if (!Na__SectCut__Initialized || !id) return false;
        if (!Number.isFinite(cutHeightMm)) return false;

        return Na__SectCut__UpsertPlaneRecord(
            id,
            Na__SectCut__PLAN_NORMAL_X, Na__SectCut__PLAN_NORMAL_Y, Na__SectCut__PLAN_NORMAL_Z,
            Na__Math__ConvertMmToUnits(cutHeightMm),
            Na__SectCut__DepthUnits(depthMm)
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Create or Update a Vertical Cut Plane by Id
    // ------------------------------------------------------------
    // THE ELEVATION CASE. viewNormalX/Z is the horizontal direction pointing
    // FROM the building TOWARD the viewer - the same vector the elevation
    // camera sits along - and does not need to arrive normalised.
    //
    // distanceMm is where the plane sits along that direction, measured from
    // the world origin. Everything on the VIEWER'S side of it is removed and
    // everything beyond it is kept, which is what makes pulling the plane
    // through the building peel the near wall away and expose the section.
    // Pushed past the outermost geometry it removes nothing, and the result is
    // an ordinary uncut elevation.
    //
    // The kept-side normal is therefore the NEGATED view direction, exactly
    // mirroring the plan case where a downward normal keeps what is below.
    // depthMm is optional (null = infinite cut away from the viewer).
    // ------------------------------------------------------------
    function Na__SectionCut__UpsertVerticalPlane(id, viewNormalX, viewNormalZ, distanceMm, depthMm) {
        if (!Na__SectCut__Initialized || !id) return false;
        if (!Number.isFinite(distanceMm)) return false;
        if (!Number.isFinite(viewNormalX) || !Number.isFinite(viewNormalZ)) return false;

        const length = Math.sqrt((viewNormalX * viewNormalX) + (viewNormalZ * viewNormalZ));
        if (length < Na__SectCut__MIN_NORMAL_LENGTH) {
            console.warn('[TrueVision3D] Vertical cut plane rejected - the view direction has no horizontal component.');
            return false;
        }

        const nx = viewNormalX / length;
        const nz = viewNormalZ / length;

        return Na__SectCut__UpsertPlaneRecord(
            id,
            -nx, 0, -nz,                                                         // <-- Keep what lies BEYOND the plane
            Na__Math__ConvertMmToUnits(distanceMm),
            Na__SectCut__DepthUnits(depthMm)
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Move an Existing Plane Along Its Own Normal (Slider Fast Path)
    // ------------------------------------------------------------
    // The plane's ORIENTATION is untouched: this only slides it. For a plan
    // that is the cut height, for an elevation it is how deep the section
    // plane has been pushed into the building - the same single number in both
    // cases, which is why one function serves both.
    //
    // liveDrag true throttles the cap rebuild; 'defer' moves the GPU clip plane
    // immediately and hides stale caps while animating/sliding at 60 FPS; call
    // once more with false on settle so the final position always gets an exact,
    // unthrottled cap and profile pass.
    // ------------------------------------------------------------
    function Na__SectionCut__SetPlaneDistanceMm(id, distanceMm, liveDrag) {
        const record = Na__SectCut__Planes.get(id);
        if (!record || !Number.isFinite(distanceMm)) return false;

        record.plane.constant = Na__Math__ConvertMmToUnits(distanceMm);           // <-- In-place mutation, no re-traversal
        Na__SectCut__UpdateBackPlane(record);

        if (id === Na__SectCut__ActiveId) {
            if (liveDrag === 'defer') {
                Na__SectCut__ClearPendingThrottle(id);
                Na__SectCut__DeferCaps(record);                                  // <-- No stale floating cap while gliding
            } else if (liveDrag === true) {
                Na__SectCut__ThrottledRecompute(id);
            } else {
                Na__SectCut__ClearPendingThrottle(id);
                Na__SectCut__RecomputeCaps(id);
            }
        }
        Na__RenderLoop__RequestRender();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Move an Existing Horizontal Plane to a New Cut Height
    // ------------------------------------------------------------
    // The floor plan spelling of SetPlaneDistanceMm. Kept because "height" is
    // what a plan author is actually setting, and because every existing plan
    // caller reads correctly through it.
    // ------------------------------------------------------------
    function Na__SectionCut__SetPlaneHeightMm(id, cutHeightMm, liveDrag) {
        return Na__SectionCut__SetPlaneDistanceMm(id, cutHeightMm, liveDrag);
    }
    // ------------------------------------------------------------


    // FUNCTION | Make One Plane the Single Active Cut (null Clears the Cut)
    // ------------------------------------------------------------
    function Na__SectionCut__SetActivePlane(id, options) {
        if (!Na__SectCut__Initialized) return false;
        if (id !== null && !Na__SectCut__Planes.has(id)) return false;

        const deferCaps  = Boolean(options && options.deferCaps === true);
        const previousId = Na__SectCut__ActiveId;
        Na__SectCut__ActiveId = id;

        // Hide the outgoing plane's visuals before the new cut is applied.
        if (previousId && previousId !== id) {
            Na__SectCut__ClearPendingThrottle(previousId);
            Na__SectMesh__HideMeshes(Na__SectCut__Planes.get(previousId));
        }

        Na__SectCut__SyncClipList();
        if (id) {
            if (deferCaps) {
                Na__SectCut__ClearPendingThrottle(id);
                Na__SectCut__DeferCaps(Na__SectCut__Planes.get(id));             // <-- Caps built once the opening glide settles
            } else {
                Na__SectCut__RecomputeCaps(id);
            }
        }
        Na__SectCut__InvalidateProfileCache();
        Na__RenderLoop__RequestRender();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Remove One Plane and Dispose Its Geometry
    // ------------------------------------------------------------
    function Na__SectionCut__RemovePlane(id) {
        const record = Na__SectCut__Planes.get(id);
        if (!record) return false;

        Na__SectCut__ClearPendingThrottle(id);
        if (Na__SectCut__ActiveId === id) Na__SectCut__ActiveId = null;

        Na__SectMesh__DisposeMeshes(record);
        Na__SectCut__Planes.delete(id);

        Na__SectCut__SyncClipList();
        Na__SectCut__InvalidateProfileCache();
        Na__RenderLoop__RequestRender();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Remove Every Plane and Clear the Cut
    // ------------------------------------------------------------
    function Na__SectionCut__RemoveAllPlanes() {
        const ids = Array.from(Na__SectCut__Planes.keys());
        for (let i = 0; i < ids.length; i++) Na__SectionCut__RemovePlane(ids[i]);
        Na__SectCut__ActiveId = null;
        Na__SectCut__SyncClipList();
    }
    // ------------------------------------------------------------


    // FUNCTION | Force an Immediate Cap Rebuild for the Active Plane
    // ------------------------------------------------------------
    // Called after the model finishes loading or a design phase is switched,
    // because the cut geometry depends on which meshes are in the scene.
    // ------------------------------------------------------------
    function Na__SectionCut__RecomputeActive() {
        if (Na__SectCut__ActiveId) Na__SectCut__RecomputeCaps(Na__SectCut__ActiveId);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - The Model Cut in Tandem
// -----------------------------------------------------------------------------

    // FUNCTION | Cut a Second Model in Tandem With the 3D View's Own (null Lets It Go)
    // ------------------------------------------------------------
    // For the Existing and Proposed comparison: root is the other design
    // phase's root, in the scene beside the model root while the line is on.
    // The active cut then applies to it as well - the same clip list on its
    // materials, and caps built from its own geometry - so a storey cut
    // slices both buildings at the same height. With no cut active it costs
    // nothing until there is one. Letting it go takes the clip list off its
    // materials, so a phase kept off-scene is never left cut.
    //
    // options.prepare is called before each slice of it: the comparison's
    // way of showing its storeys as the 3D view's model shows its own.
    // ------------------------------------------------------------
    function Na__SectionCut__SetCompanionRoot(root, options) {
        if (!Na__SectCut__Initialized) return false;

        const next     = (root && root.isObject3D && root !== Na__SectCut__ModelRoot) ? root : null;
        const previous = Na__SectCut__CompanionRoot;
        Na__SectCut__CompanionPrepare = (next && options && typeof options.prepare === 'function') ? options.prepare : null;
        if (next === previous) return true;


        // THE ONE LEAVING | Uncut, as it came, with its caps given back
        if (previous) Na__SectCut__ApplyClippingToRoot(previous, null);
        Na__SectCut__Planes.forEach((record) => { Na__SectMesh__DisposeCompanionMeshes(record); });


        // THE ONE ARRIVING | The live list (null while nothing cuts), then caps for a settled cut
        Na__SectCut__CompanionRoot = next;
        Na__SectCut__ApplyClippingToModel();

        const record = Na__SectCut__ActiveId ? Na__SectCut__Planes.get(Na__SectCut__ActiveId) : null;
        if (next && record && record.enabled && !record.capsDeferred) {
            Na__SectCut__RecomputeCompanionCaps(record);                     // <-- A gliding cut builds them as it settles
        }
        Na__RenderLoop__RequestRender();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Model Cut in Tandem (null Unless a Comparison Holds One)
    // ------------------------------------------------------------
    function Na__SectionCut__GetCompanionRoot() {
        return Na__SectCut__CompanionRoot;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Render Integration
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Active Plane, When Its Overlay Belongs on This Frame
    // ------------------------------------------------------------
    // No active cut means nothing to draw, so the overlays cost nothing in the
    // ordinary 3D case where no floor plan is showing.
    // An overlay clears depth so caps sit cleanly over the composited image.
    // That is exact whenever the camera sits on the removed side of the cut
    // plane (distanceToPoint < 0: looking down onto a horizontal cut, or
    // looking onto a vertical section). When a 3D camera sits on the kept side
    // (distanceToPoint >= 0: standing below a horizontal cut looking across at
    // exterior walls), kept geometry lies in front of the plane, so skipping
    // the overlay avoids X-ray caps bleeding through facades.
    // ------------------------------------------------------------
    function Na__SectCut__OverlayRecord(camera) {
        if (!Na__SectCut__ActiveId) return null;
        const record = Na__SectCut__Planes.get(Na__SectCut__ActiveId);
        if (!record || !record.enabled) return null;
        if (camera && camera.position && record.plane.distanceToPoint(camera.position) >= 0) return null;
        return record;
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Section Overlay After the Main Render
    // ------------------------------------------------------------
    // The 3D view's own model's caps, and only those: a thumbnail, a still
    // and a drawing call this and never show the companion's.
    // ------------------------------------------------------------
    function Na__SectionCut__RenderOverlay(camera) {
        if (!Na__SectCut__OverlayRecord(camera)) return;
        Na__SectMesh__RenderOverlay(Na__SectCut__Renderer, camera);
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Companion's Section Overlay After the Main Render
    // ------------------------------------------------------------
    // The caps of the model cut in tandem, by the same rules. The caller
    // confines it to that model's side of the comparison's line. Nothing
    // without a companion.
    // ------------------------------------------------------------
    function Na__SectionCut__RenderCompanionOverlay(camera) {
        if (!Na__SectCut__CompanionRoot || !Na__SectCut__OverlayRecord(camera)) return;
        Na__SectMesh__RenderCompanionOverlay(Na__SectCut__Renderer, camera);
    }
    // ------------------------------------------------------------


    // FUNCTION | Add the Live Cut's Caps to a Depth Buffer Being Built
    // ------------------------------------------------------------
    // For a pass that reads depth - the drawing's depth fog - so the cut faces
    // count as what they are: ON the plane, not as far away as the room behind
    // them. Draws into whatever target is bound and clears nothing; a no-op
    // with no active cut, which is every plain elevation.
    // @delegate: ./Na__SectionCut__CapMeshes__.js
    // ------------------------------------------------------------
    function Na__SectionCut__RenderDepthInto(camera) {
        if (!Na__SectCut__ActiveId) return;
        Na__SectMesh__RenderDepthInto(Na__SectCut__Renderer, camera);
    }
    // ------------------------------------------------------------


    // FUNCTION | Update Fat-Line Resolution After a Viewport Resize
    // ------------------------------------------------------------
    function Na__SectionCut__HandleResize(width, height) {
        Na__SectMesh__HandleResize(Na__SectCut__Planes, width, height);
    }
    // ------------------------------------------------------------


    // FUNCTION | Point the Engine at a Different Model Root
    // ------------------------------------------------------------
    // Design phase switches replace the loaded meshes wholesale, so both the
    // clip assignment and the cap geometry have to be redone.
    // ------------------------------------------------------------
    function Na__SectionCut__SetModelRoot(modelRoot) {
        Na__SectCut__ModelRoot = modelRoot || null;
        Na__SectCut__ApplyClippingToModel();
        Na__SectionCut__RecomputeActive();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - State Queries and Appearance
// -----------------------------------------------------------------------------

    // FUNCTION | Is a Cut Currently Active?
    // ------------------------------------------------------------
    function Na__SectionCut__IsCutting() {
        return Na__SectCut__ActiveId !== null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Active Plane Id (null When Not Cutting)
    // ------------------------------------------------------------
    function Na__SectionCut__GetActivePlaneId() {
        return Na__SectCut__ActiveId;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Current Cut Appearance
    // ------------------------------------------------------------
    function Na__SectionCut__GetAppearance() {
        return Na__SectCutCfg__GetAppearance();
    }
    // ------------------------------------------------------------


    // FUNCTION | List the Live Cut Plane Records (Read-Only View)
    // ------------------------------------------------------------
    // Added 10-Sep-2026 for TD06, so Na__SectionCut__Serialize__ can capture the
    // cut without reaching into the engine's private Map.
    //
    // Returns a NEW array of NEW objects each time. The THREE.Plane inside is
    // the live one by reference and is not to be mutated - the clipping list
    // holds the same object, so writing to it changes the render without going
    // through Upsert, and the caps are then computed from a plane the engine
    // does not know has moved. Reading is safe; that is all this is for.
    // ------------------------------------------------------------
    function Na__SectionCut__GetPlaneRecords() {
        const records = [];
        Na__SectCut__Planes.forEach((record) => {
            records.push({
                id         : record.id,
                plane      : record.plane,                                       // <-- Live reference: READ ONLY
                depthUnits : record.depthUnits,
                enabled    : record.enabled
            });
        });
        return records;
    }
    // ------------------------------------------------------------


    // FUNCTION | Override the Cut Appearance Live
    // ------------------------------------------------------------
    function Na__SectionCut__SetAppearance(appearance) {
        if (Na__SectCutCfg__SetAppearance(appearance)) {
            Na__SectMesh__RepaintAll(Na__SectCut__Planes);                       // <-- Only repaint when something actually changed
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize the Section Cut Engine
    // ------------------------------------------------------------
    // Safe to call before any model exists; planes can be registered later
    // and SetModelRoot re-applies everything once geometry has loaded.
    // ------------------------------------------------------------
    function Na__SectionCut__Initialize(context) {
        if (!context || !context.renderer) {
            console.warn('[TrueVision3D] Section cut engine init skipped - no renderer supplied.');
            return Promise.resolve(false);
        }

        Na__SectCut__Renderer    = context.renderer;
        Na__SectCut__ModelRoot   = context.modelRoot   || null;
        Na__SectCut__PipelineRef = context.pipelineRef || null;
        Na__SectCut__Initialized = true;

        Na__SectCut__Renderer.localClippingEnabled = true;                       // <-- Zero cost until a plane exists

        Na__SectMesh__EnsureOverlayScene();

        // SHARED STATE | Profile-line override passes follow this same array
        Na__SectionClipping__SetPlanes(Na__SectCut__ClipList);
        Na__SectionClipping__SetOverlayRenderer(Na__SectionCut__RenderOverlay);

        // Meshes built before the fetch settles are repainted by the callback.
        if (!Na__SectCut__LoadPromise) {
            Na__SectCut__LoadPromise = Na__SectCutCfg__Load(
                () => Na__SectMesh__RepaintAll(Na__SectCut__Planes)
            );
        }
        return Na__SectCut__LoadPromise;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Section Cut Engine API
    // ------------------------------------------------------------
    export {
        Na__SectionCut__Initialize,
        Na__SectionCut__UpsertHorizontalPlane,
        Na__SectionCut__UpsertVerticalPlane,
        Na__SectionCut__SetPlaneDistanceMm,
        Na__SectionCut__SetPlaneHeightMm,
        Na__SectionCut__SetActivePlane,
        Na__SectionCut__RemovePlane,
        Na__SectionCut__RemoveAllPlanes,
        Na__SectionCut__RecomputeActive,
        Na__SectionCut__SetCompanionRoot,
        Na__SectionCut__GetCompanionRoot,
        Na__SectionCut__RenderOverlay,
        Na__SectionCut__RenderCompanionOverlay,
        Na__SectionCut__RenderDepthInto,
        Na__SectionCut__HandleResize,
        Na__SectionCut__SetModelRoot,
        Na__SectionCut__IsCutting,
        Na__SectionCut__GetActivePlaneId,
        Na__SectionCut__GetAppearance,
        Na__SectionCut__GetPlaneRecords,
        Na__SectionCut__SetAppearance
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
