// =============================================================================
// TRUEVISION3D - FLOOR PLAN VIEWS - MODE CONTROLLER
// =============================================================================
//
// FILE       : Na__FloorPlan__ModeController__.js
// NAMESPACE  : Na__FloorPlanMode
// MODULE     : Floor Plan Views - Mode Controller
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Orchestrate entering, switching and leaving 2D floor plan mode
// CREATED    : 31-Aug-2026
//
// DESCRIPTION:
// - The single place the cut, the orthographic camera, the locked navigation
//   and the annotation layer are switched on and off together. Every other
//   floor plan module is a leaf that knows nothing about the others.
// - ENTERING from 3D applies the cut FIRST, so the cap geometry is built while
//   the viewer is still stationary rather than hitching at the end of the
//   flight, and so the building is already sliced as the camera rises over it.
//   The perspective camera then eases up to a top-down pose framed to roughly
//   match the plan, and only at the end does the projection swap to
//   orthographic - which is the one moment the two projections differ.
// - SWITCHING between two plans is an instant flip, by design. The plans are
//   drawing pages; animating between two top-down parallel views reads as
//   jarring rather than pleasant, so the config ships that transition at 0ms.
//   Raising it above 0 fades instead of moving the camera.
// - LEAVING reverses it: annotations go first so the text is gone before the
//   view moves, then the projection swaps back at the top-down pose and the
//   perspective camera eases down to the target 3D scene.
// - Annotation undo history and the editing shortcuts are bound and unbound
//   with the markup itself, so neither can ever outlive the plan it belongs to.
// - The render loop asks the DRAWING VIEW BROKER for a camera each frame. A
//   non-null answer means a 2D drawing owns the view and the composer is
//   bypassed for a flat render; this controller registers the adapter that
//   answers it while a plan is on screen.
//
// INTEGRATION:
// - Initialized once from Index.html with the camera, controls, canvas and
//   model root.
// - Na__FloorPlan__DevMenu__Editor__ drives Preview / Annotate.
// - The scene carousel routes a floor plan scene here instead of animating
//   the perspective camera to it.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.2.0 (v2.190.1)
// - Replaced the tilted perspective camera flight into and out of plan mode
//   with a clean white loading-spinner veil fade so the viewport settles into
//   the aligned orthographic plan (or target 3D scene) before revealing.
// - Stood the active storey's doors open and drew quarter-circle door swings
//   on live floor plans via Na__ProjectedLinework__DoorPose__, restoring every
//   door cleanly on plan switch or exit.
// - Tightened default plan framing to honour synced SketchUp plan frame bounds
//   (Sync__FrameCentreMm / Sync__FrameSizeMm) or building-only bounds instead
//   of zooming out to the whole site ground.
//
// 12-Nov-2026 - Version 1.1.1 (v2.184.0)
// - Leaving a plan with no scene to fly to stops a flight in that has not
//   landed (it carried on, pulled the camera back from the pose set here and
//   landed on the drawing's light) and lights the 3D view its own way again
//   (Na__SceneLighting__ApplyBase): a plan keeps the app's default lighting,
//   the 3D view the project's, now that a project can have its own. As in
//   ValeVision 3D v2.98.0's controllers.
//
// 07-Sep-2026 - Version 1.1.0
// - Plan mode now registers itself with the drawing view broker rather than
//   being the only 2D drawing the markup layers know about, and drives the
//   shared 2D navigation instead of its own copy. Entering releases any
//   elevation first, because there is one annotation layer for both.
//
// 31-Aug-2026 - Version 1.0.0
// - Initial implementation for the Floor Plan Builder.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js, Render Loop and Math Utilities
    // ------------------------------------------------------------
    import * as THREE from 'three';
    import { Na__RenderLoop__RequestRender } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    import {
        Na__DistanceCulling__SetEnabled,
        Na__DistanceCulling__IsEnabled
    } from '../05__RenderPipeline/Na__RenderEffect__DistanceCulling__.js';
    import {
        Na__Math__ConvertMmToUnits,
        Na__Math__ConvertUnitsToMm
    } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Active Drawing View Broker
    // ------------------------------------------------------------
    // Registering an adapter here is what lets the shared annotation and
    // dimension layers draw on a plan without importing the plan camera.
    // @delegate: ../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js
    // ------------------------------------------------------------
    import {
        Na__DrawView__KIND_PLAN,
        Na__DrawView__SetActiveView,
        Na__DrawView__ClearActiveView,
        Na__DrawView__ReleaseOtherKind
    } from '../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Section Cut Engine
    // ------------------------------------------------------------
    // @delegate: ../41__System__SectionCutEngine/Na__SectionCut__Engine__.js
    // ------------------------------------------------------------
    import {
        Na__SectionCut__UpsertHorizontalPlane,
        Na__SectionCut__SetActivePlane,
        Na__SectionCut__RemovePlane
    } from '../41__System__SectionCutEngine/Na__SectionCut__Engine__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Floor Plan Camera, Navigation, Data and Config
    // ------------------------------------------------------------
    // @delegate: ./Na__FloorPlan__OrthoCamera__.js
    // @delegate: ../40__System__DrawingViewCore/Na__DrawView__Navigation__.js
    // @delegate: ./Na__FloorPlan__ProjectJson__Data__.js
    // @delegate: ./Na__FloorPlan__Framing__.js
    // ------------------------------------------------------------
    import {
        Na__FpCam__EnsureCamera,
        Na__FpCam__GetCamera,
        Na__FpCam__PositionForCut,
        Na__FpCam__FrameToBounds,
        Na__FpCam__FrameToHeightMm,
        Na__FpCam__HandleResize,
        Na__FpCam__SetPanTargetMm,
        Na__FpCam__GetPanTargetMm,
        Na__FpCam__SetZoom,
        Na__FpCam__GetZoom,
        Na__FpCam__PanByUnits,
        Na__FpCam__ZoomByFactor,
        Na__FpCam__GetUnitsPerPixel
    } from './Na__FloorPlan__OrthoCamera__.js';
    import {
        Na__DrawNav__Attach,
        Na__DrawNav__Detach
    } from '../40__System__DrawingViewCore/Na__DrawView__Navigation__.js';
    import {
        Na__DrawView__Transitions__ReturnToOrbit
    } from '../40__System__DrawingViewCore/Na__DrawView__Transitions__.js';
    import {
        Na__PlDoors__Apply,
        Na__PlDoors__Restore,
        Na__PlDoors__SwingEdges
    } from '../50__System__ProjectedLinework/Na__ProjectedLinework__DoorPose__.js';
    import {
        Na__FpData__GetCutHeightMm,
        Na__FpData__GetViewDepthMm,
        Na__FpData__GetSavedView,
        Na__FpData__SetSavedView,
        Na__FpData__GetAnnotations,
        Na__FpData__GetClientDimensionsEnabled
    } from './Na__FloorPlan__ProjectJson__Data__.js';
    import {
        Na__FpCfg__Load,
        Na__FpCfg__IsEnabled,
        Na__FpCfg__GetTransitionSetup,
        Na__FpCfg__GetNavigationSetup
    } from './Na__FloorPlan__ConfigState__.js';
    import {
        Na__FpFrame__MeasureModel,
        Na__FpFrame__GetBuildingBounds,
        Na__FpFrame__BuildTopDownScene
    } from './Na__FloorPlan__Framing__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Markup Stack
    // ------------------------------------------------------------
    // Raising and lowering the eleven markup modules in the right order is the
    // drawing view core's job, because an elevation needs the identical
    // sequence. This controller supplies the plan's arrays and reads back only
    // the two per-frame reprojection calls.
    // @delegate: ../40__System__DrawingViewCore/Na__DrawView__MarkupMount__.js
    // ------------------------------------------------------------
    import {
        Na__DrawMarkup__Mount,
        Na__DrawMarkup__Unmount,
        Na__DrawMarkup__SyncLayerBox
    } from '../40__System__DrawingViewCore/Na__DrawView__MarkupMount__.js';
    import { Na__PlanAnno__Load } from '../43__System__PlanAnnotations/Na__PlanAnnotations__Data__.js';
    import {
        Na__PlanDim__Load,
        Na__PlanDim__GetPlanDimensions
    } from '../44__System__PlanDimensions/Na__PlanDimensions__Data__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Presentation Camera Easing (reused for the flight)
    // ------------------------------------------------------------
    // The eased flight into and out of plan mode is the SAME transition the
    // scene carousel uses, driven with a synthesised top-down pose. Keeping
    // one easing implementation means plan transitions always feel identical
    // to scene transitions.
    // @delegate: ../21__System__PresentationMode/Na__PresentationMode__Camera__SceneTransition.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__Camera__ApplySceneCameraState,
        Na__PresentationMode__Camera__CancelCurrentTransition
    } from '../21__System__PresentationMode/Na__PresentationMode__Camera__SceneTransition.js';
    import { Na__PmVisibility__ApplyState } from '../21__System__PresentationMode/Na__PresentationMode__Visibility__StateCapture.js';
    import {
        Na__SceneLighting__ApplyBase,
        Na__SceneLighting__ApplyDefaults
    } from '../06__Scene__LightingEffects/Na__Scene__PerSceneLighting__.js';   // <-- Drawing default light vs 3D project light
    // ------------------------------------------------------------

    // MODULE IMPORTS | Carousel Scene Navigation Override
    // ------------------------------------------------------------
    // Registering a router with the carousel is how a floor plan scene card
    // switches into 2D instead of flying the perspective camera. The import
    // points one way only - the carousel never imports this module - so no
    // dependency cycle is introduced.
    // @delegate: ../21__System__PresentationMode/Na__PresentationMode__UI__SceneCarousel.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__UI__AddSceneNavigationRouter
    } from '../21__System__PresentationMode/Na__PresentationMode__UI__SceneCarousel.js';
    import {
        Na__FpData__GetPlanForScene,
        Na__FpData__IsFloorPlanScene
    } from './Na__FloorPlan__ProjectJson__Data__.js';
    import { Na__ElevData__IsElevationScene } from '../45__System__ElevationViews/Na__Elevation__ProjectJson__Data__.js';
    import {
        Na__PresentationMode__ProjectJson__GetActiveConfig
    } from '../21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Mode States
    // ------------------------------------------------------------
    const Na__FpMode__STATE_IDLE       = 'idle';         // <-- Ordinary 3D
    const Na__FpMode__STATE_ENTERING   = 'entering';     // <-- Perspective camera flying up
    const Na__FpMode__STATE_PLAN       = 'plan';         // <-- Orthographic plan owns the view
    const Na__FpMode__STATE_LEAVING    = 'leaving';      // <-- Perspective camera flying back down
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Section Cut Plane Id Prefix
    // ------------------------------------------------------------
    const Na__FpMode__CUT_ID_PREFIX = 'FloorPlanCut__';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Broadcast Event Name and Transition Veil Timings
    // ------------------------------------------------------------
    const Na__FpMode__CHANGED_EVENT        = 'na-floorplan-mode-changed';
    const Na__FpMode__VEIL_FADE_IN_MS      = 220;    // <-- Smooth white fade in before projection swap
    const Na__FpMode__VEIL_FADE_OUT_MS     = 260;    // <-- Smooth reveal once orthographic plan / 3D scene has painted
    const Na__FpMode__DOOR_SWING_LIFT_M    = 0.025;  // <-- 25 mm above floor so swing arcs never z-fight slabs
    const Na__FpMode__DOOR_SWING_COLOUR    = 0x2f2f2f;
    const Na__FpMode__DOOR_SWING_OPACITY   = 0.78;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | App Context (set once at init)
    // ------------------------------------------------------------
    let Na__FpMode__PerspCamera = null;
    let Na__FpMode__Controls    = null;
    let Na__FpMode__Canvas      = null;
    let Na__FpMode__ModelRoot   = null;
    let Na__FpMode__Initialized = false;
    // ------------------------------------------------------------

    // MODULE VARIABLES | Active Plan, Door Pose, Veil and Mode State
    // ------------------------------------------------------------
    let Na__FpMode__State            = Na__FpMode__STATE_IDLE;
    let Na__FpMode__ActivePlan       = null;   // <-- Live floor plan record being displayed
    let Na__FpMode__EditMode         = false;  // <-- Annotation authoring enabled (developer only)
    let Na__FpMode__PriorCulling     = null;   // <-- Distance-culling state to restore on exit
    let Na__FpMode__OnChanged        = null;   // <-- Host callback for unsaved-change tracking
    let Na__FpMode__DoorHandle       = null;   // <-- DoorPose handle holding posed 3D doors for restore
    let Na__FpMode__DoorSwingsMesh   = null;   // <-- THREE.LineSegments overlay for active-storey door swings
    let Na__FpMode__VeilEl           = null;   // <-- Reusable white fade + Vale spinner veil over the canvas
    let Na__FpMode__VeilTextEl       = null;   // <-- Text element inside the veil
    let Na__FpMode__VeilHideTimer    = null;   // <-- Pending display:none timer after veil fade-out
    let Na__FpMode__TransitionSerial = 0;      // <-- Monotonic token cancelling stale fade callbacks
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Broadcast the Current Mode to Interested UI
    // ------------------------------------------------------------
    function Na__FpMode__DispatchChanged() {
        window.dispatchEvent(new CustomEvent(Na__FpMode__CHANGED_EVENT, {
            detail : {
                state  : Na__FpMode__State,
                planId : Na__FpMode__ActivePlan ? Na__FpMode__ActivePlan.FloorPlan__Id : null,
                isPlan : Na__FpMode__State === Na__FpMode__STATE_PLAN
            }
        }));
        if (typeof Na__FpMode__OnChanged === 'function') Na__FpMode__OnChanged();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Viewport Size of the Render Canvas
    // ------------------------------------------------------------
    function Na__FpMode__GetViewportSize() {
        if (!Na__FpMode__Canvas) return { width: window.innerWidth, height: window.innerHeight };
        return {
            width  : Na__FpMode__Canvas.clientWidth  || window.innerWidth,
            height : Na__FpMode__Canvas.clientHeight || window.innerHeight
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Section Cut Plane Id for a Floor Plan
    // ------------------------------------------------------------
    function Na__FpMode__CutIdFor(plan) {
        return Na__FpMode__CUT_ID_PREFIX + plan.FloorPlan__Id;
    }
    // ------------------------------------------------------------


// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Suspending the 3D Systems
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Stand Down the 3D Systems a Plan Must Not Share
    // ------------------------------------------------------------
    // ORBIT CONTROLS listen on the same canvas as the plan pan handler. Left
    // enabled they would rotate the perspective camera underneath the drawing
    // on every drag, so leaving plan mode would land somewhere the viewer
    // never chose. Disabling is the only reliable fix - the two cannot share
    // a pointer.
    //
    // DISTANCE CULLING hides furniture beyond a radius of the 3D camera. A
    // drawing has no such notion and must show everything on the storey, so it
    // is switched off - which also restores anything already culled - and put
    // back exactly as it was on exit.
    // ------------------------------------------------------------
    function Na__FpMode__SuspendThreeDSystems() {
        if (Na__FpMode__Controls) Na__FpMode__Controls.enabled = false;

        if (Na__FpMode__PriorCulling === null) {
            Na__FpMode__PriorCulling = Na__DistanceCulling__IsEnabled();
            if (Na__FpMode__PriorCulling) Na__DistanceCulling__SetEnabled(false);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hand the 3D Systems Back
    // ------------------------------------------------------------
    function Na__FpMode__ResumeThreeDSystems() {
        if (Na__FpMode__Controls) Na__FpMode__Controls.enabled = true;

        if (Na__FpMode__PriorCulling !== null) {
            if (Na__FpMode__PriorCulling) Na__DistanceCulling__SetEnabled(true);
            Na__FpMode__PriorCulling = null;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cut and Camera Application
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build or Fetch the Transition Fade + Spinner Veil
    // ------------------------------------------------------------
    // Reuses the app's own .na-le-veil--over-model and .loading-spinner
    // classes from Na__UiFeature__Styles__LoadingOverlays__.css so the
    // transition between 3D and 2D Plan mode matches the practice styling
    // and stays below the header and scene carousel.
    // ------------------------------------------------------------
    function Na__FpMode__EnsureVeil() {
        if (Na__FpMode__VeilEl && Na__FpMode__VeilEl.isConnected) return Na__FpMode__VeilEl;

        const veil = document.createElement('div');
        veil.className = 'na-le-veil na-le-veil--over-model na-fp-transition-veil';
        veil.setAttribute('aria-hidden', 'true');
        veil.style.backgroundColor = '#ffffff';
        veil.style.backdropFilter  = 'none';
        veil.style.transition      = `opacity ${Na__FpMode__VEIL_FADE_IN_MS}ms ease-out`;

        const spinner = document.createElement('div');
        spinner.className = 'loading-spinner';
        veil.appendChild(spinner);

        const label = document.createElement('p');
        label.className   = 'na-le-veil__text';
        label.textContent = 'Opening Floor Plan';
        veil.appendChild(label);

        document.body.appendChild(veil);
        Na__FpMode__VeilEl     = veil;
        Na__FpMode__VeilTextEl = label;
        return veil;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fade the Transition Veil In, Then Run onCovered
    // ------------------------------------------------------------
    function Na__FpMode__FadeVeilIn(labelText, serial, onCovered) {
        const veil = Na__FpMode__EnsureVeil();
        if (Na__FpMode__VeilHideTimer !== null) {
            clearTimeout(Na__FpMode__VeilHideTimer);
            Na__FpMode__VeilHideTimer = null;
        }
        if (Na__FpMode__VeilTextEl && typeof labelText === 'string' && labelText.trim()) {
            Na__FpMode__VeilTextEl.textContent = labelText.trim();
        }
        veil.style.transition = `opacity ${Na__FpMode__VEIL_FADE_IN_MS}ms ease-out`;

        const alreadyOpaque = veil.classList.contains('na-le-veil--visible') && veil.classList.contains('na-le-veil--shown');
        if (!alreadyOpaque) {
            veil.classList.add('na-le-veil--visible');
            void veil.offsetWidth;                                               // <-- Commit display:flex before opacity transition
            veil.classList.add('na-le-veil--shown');
        }

        const delayMs = alreadyOpaque ? 16 : (Na__FpMode__VEIL_FADE_IN_MS + 30);
        setTimeout(() => {
            if (serial !== Na__FpMode__TransitionSerial) return;                 // <-- Superseded by a newer scene click
            if (typeof onCovered === 'function') onCovered();
        }, delayMs);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Wait Two Painted Frames, Then Fade the Veil Out
    // ------------------------------------------------------------
    function Na__FpMode__FadeVeilOutAfterPaint(serial) {
        requestAnimationFrame(() => {
            if (serial !== Na__FpMode__TransitionSerial) return;
            Na__RenderLoop__RequestRender();
            requestAnimationFrame(() => {
                if (serial !== Na__FpMode__TransitionSerial) return;
                Na__FpMode__HideVeil(false);
            });
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Dismiss the Transition Veil (Smoothly or Instantly)
    // ------------------------------------------------------------
    function Na__FpMode__HideVeil(immediate) {
        if (!Na__FpMode__VeilEl) return;
        if (Na__FpMode__VeilHideTimer !== null) {
            clearTimeout(Na__FpMode__VeilHideTimer);
            Na__FpMode__VeilHideTimer = null;
        }
        if (immediate) {
            Na__FpMode__VeilEl.classList.remove('na-le-veil--shown');
            Na__FpMode__VeilEl.classList.remove('na-le-veil--visible');
            return;
        }
        Na__FpMode__VeilEl.style.transition = `opacity ${Na__FpMode__VEIL_FADE_OUT_MS}ms ease-out`;
        Na__FpMode__VeilEl.classList.remove('na-le-veil--shown');
        Na__FpMode__VeilHideTimer = setTimeout(() => {
            Na__FpMode__VeilHideTimer = null;
            if (Na__FpMode__VeilEl && !Na__FpMode__VeilEl.classList.contains('na-le-veil--shown')) {
                Na__FpMode__VeilEl.classList.remove('na-le-veil--visible');
            }
        }, Na__FpMode__VEIL_FADE_OUT_MS + 40);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Restore Posed Plan Doors and Dispose Swing Arcs
    // ------------------------------------------------------------
    function Na__FpMode__ClearDoorPose() {
        if (Na__FpMode__DoorSwingsMesh) {
            if (Na__FpMode__DoorSwingsMesh.parent) Na__FpMode__DoorSwingsMesh.parent.remove(Na__FpMode__DoorSwingsMesh);
            if (Na__FpMode__DoorSwingsMesh.geometry) Na__FpMode__DoorSwingsMesh.geometry.dispose();
            if (Na__FpMode__DoorSwingsMesh.material) Na__FpMode__DoorSwingsMesh.material.dispose();
            Na__FpMode__DoorSwingsMesh = null;
        }
        if (Na__FpMode__DoorHandle) {
            Na__PlDoors__Restore(Na__FpMode__DoorHandle);
            Na__FpMode__DoorHandle = null;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stand Active-Storey Doors Open and Draw Quarter-Circle Swings
    // ------------------------------------------------------------
    // Uses TrueVision's own Na__ProjectedLinework__DoorPose__ system so live
    // floor plans match the published drawing sheets: every door on the cut
    // storey stands open with its hinged swing arc, while doors on other
    // storeys remain shut with no stray swings.
    // ------------------------------------------------------------
    function Na__FpMode__ApplyDoorPose(plan) {
        Na__FpMode__ClearDoorPose();
        if (!Na__FpMode__ModelRoot || !plan) return;

        const cutMm    = Na__FpData__GetCutHeightMm(plan);
        const depthMm  = Na__FpData__GetViewDepthMm(plan);
        const cutUnits = Na__Math__ConvertMmToUnits(cutMm);
        const cut      = {
            NormalX       : 0,
            NormalY       : -1,
            NormalZ       : 0,
            DistanceUnits : -cutUnits,
            DepthUnits    : Number.isFinite(depthMm) ? Na__Math__ConvertMmToUnits(depthMm) : null
        };
        const pose = { Swings : true };

        Na__FpMode__DoorHandle = Na__PlDoors__Apply(Na__FpMode__ModelRoot, pose, cut);
        if (!Na__FpMode__DoorHandle) return;

        const swings = Na__PlDoors__SwingEdges(Na__FpMode__DoorHandle, pose, null, Na__FpMode__ModelRoot);
        if (!swings || !swings.Edges || swings.Edges.length < 6) return;

        const raw   = swings.Edges;
        const count = Math.floor(raw.length / 6);
        const verts = [];
        for (let i = 0; i < count; i++) {
            const at = i * 6;
            const y0 = raw[at + 1];
            const y1 = raw[at + 4];
            if (y0 > cutUnits || y1 > cutUnits) continue;                        // <-- Never draw swings above the cut plane
            verts.push(
                raw[at],     y0 + Na__FpMode__DOOR_SWING_LIFT_M, raw[at + 2],
                raw[at + 3], y1 + Na__FpMode__DOOR_SWING_LIFT_M, raw[at + 5]
            );
        }
        if (verts.length < 6) return;

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        const material = new THREE.LineBasicMaterial({
            color       : Na__FpMode__DOOR_SWING_COLOUR,
            transparent : true,
            opacity     : Na__FpMode__DOOR_SWING_OPACITY,
            depthWrite  : false
        });
        const lines = new THREE.LineSegments(geometry, material);
        lines.name                       = 'Na__FloorPlan__DoorSwings';
        lines.renderOrder                = 4;
        lines.frustumCulled              = false;
        lines.userData.Na__FpIgnoreBounds = true;                                // <-- Never expand plan framing bounds

        Na__FpMode__ModelRoot.add(lines);
        Na__FpMode__DoorSwingsMesh = lines;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply a Plan's Section Cut
    // ------------------------------------------------------------
    function Na__FpMode__ApplyCut(plan) {
        const cutId  = Na__FpMode__CutIdFor(plan);
        const cutMm  = Na__FpData__GetCutHeightMm(plan);
        const depth  = Na__FpData__GetViewDepthMm(plan);

        Na__SectionCut__UpsertHorizontalPlane(cutId, cutMm, depth);
        Na__SectionCut__SetActivePlane(cutId);
        return cutId;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Place and Frame the Orthographic Camera for a Plan
    // ------------------------------------------------------------
    // Priority:
    //  1. Synced SketchUp plan frame (Sync__FrameCentreMm / Sync__FrameSizeMm)
    //     so SketchUp and TrueVision match framing tightly around the floor.
    //  2. Building-only bounds (excluding site ground, roads and landscape) so
    //     authored plans fill the viewport with the building itself.
    //  3. Saved author pan/zoom overrides when present.
    // ------------------------------------------------------------
    function Na__FpMode__ApplyPlanCamera(plan) {
        const size  = Na__FpMode__GetViewportSize();
        const cutMm = Na__FpData__GetCutHeightMm(plan);
        const saved = Na__FpData__GetSavedView(plan);

        Na__FpCam__EnsureCamera(size.width, size.height);

        const syncCentre = plan && plan.Sync__FrameCentreMm;
        const syncSize   = plan && plan.Sync__FrameSizeMm;
        if (syncCentre && Number.isFinite(syncCentre.X) && Number.isFinite(syncCentre.Y)
            && syncSize && Number.isFinite(syncSize.Height) && syncSize.Height > 0) {
            Na__FpCam__FrameToHeightMm(syncSize.Height, size.width, size.height);
            Na__FpCam__PositionForCut(cutMm, syncCentre.X, syncCentre.Y);
        } else {
            const bounds = Na__FpFrame__GetBuildingBounds(Na__FpMode__ModelRoot);
            if (bounds) {
                Na__FpCam__FrameToBounds(bounds, size.width, size.height);
                const centre = bounds.getCenter(new THREE.Vector3());
                Na__FpCam__PositionForCut(cutMm, centre.x * 1000, centre.z * 1000);
            } else {
                const frame = Na__FpFrame__MeasureModel(Na__FpMode__ModelRoot, Na__FpMode__PerspCamera);
                Na__FpCam__PositionForCut(cutMm, frame ? frame.centreXMm : 0, frame ? frame.centreZMm : 0);
            }
        }

        if (saved.zoom !== null) Na__FpCam__SetZoom(saved.zoom);
        if (saved.targetXMm !== null && saved.targetZMm !== null) {
            Na__FpCam__SetPanTargetMm(saved.targetXMm, saved.targetZMm);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hand the Viewport to This Plan
    // ------------------------------------------------------------
    // The adapter is what the shared markup layers and the shared navigation
    // steer through, and it is the ONLY place the plan's own axis mapping is
    // written down:
    //
    //     drawing axis 1 -> world X          screen right
    //     drawing axis 2 -> world Z          screen down
    //     the third      -> the cut height   fixed
    //
    // Registered BEFORE anything mounts, because the layers project on their
    // very first sync and a missing adapter reads to them as "no drawing yet".
    //
    // The cut height is captured per plan rather than read live, so switching
    // plans installs a new adapter instead of quietly moving an old one - a
    // stale plane is the one failure that would look like correct markup in
    // the wrong place.
    // ------------------------------------------------------------
    function Na__FpMode__RegisterDrawingView(plan) {
        const cutHeightUnits = Na__Math__ConvertMmToUnits(Na__FpData__GetCutHeightMm(plan));

        Na__DrawView__SetActiveView({
            kind             : Na__DrawView__KIND_PLAN,
            getCamera        : Na__FpCam__GetCamera,
            getUnitsPerPixel : Na__FpCam__GetUnitsPerPixel,

            // Called when an elevation takes the viewport. Leaving without a
            // flight, because the incoming drawing is about to fly the camera
            // itself and two transitions would fight over it.
            onRelease : () => Na__FloorPlanMode__ExitPlan(null),

            planeMmToWorldUnits : (axis1Mm, axis2Mm) => ({
                x : Na__Math__ConvertMmToUnits(axis1Mm),
                y : cutHeightUnits,
                z : Na__Math__ConvertMmToUnits(axis2Mm)
            }),

            // Under a parallel projection one pixel is a fixed number of scene
            // units everywhere, so a canvas offset from the centre converts to
            // a world offset from the camera without a ray solve.
            screenOffsetToPlaneMm : (offsetXPx, offsetYPx, unitsPerPixel) => {
                const camera = Na__FpCam__GetCamera();
                if (!camera) return null;
                return {
                    posXMm : Na__Math__ConvertUnitsToMm(camera.position.x + (offsetXPx * unitsPerPixel)),
                    posZMm : Na__Math__ConvertUnitsToMm(camera.position.z + (offsetYPx * unitsPerPixel))
                };
            },

            panByPlaneUnits : (du, dv) => Na__FpCam__PanByUnits(du, dv),
            zoomByFactor    : Na__FpCam__ZoomByFactor
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Raise the Markup Stack Over This Plan
    // ------------------------------------------------------------
    // ONE array reference is shared by the layer, the history stack and the
    // floor plan record that gets saved. Resolved once here so all three can
    // never end up bound to different copies.
    //
    // The mounting sequence itself lives in the drawing view core, because an
    // elevation needs the identical one and two copies of it would drift.
    // ------------------------------------------------------------
    function Na__FpMode__MountAnnotations(plan) {
        Na__DrawMarkup__Mount({
            canvas        : Na__FpMode__Canvas,
            modelRoot     : Na__FpMode__ModelRoot,
            annotations   : Na__FpData__GetAnnotations(plan),
            dimensions    : Na__PlanDim__GetPlanDimensions(plan),
            editMode      : Na__FpMode__EditMode,
            clientAllowed : Na__FpData__GetClientDimensionsEnabled(
                Na__PresentationMode__ProjectJson__GetActiveConfig()
            ),
            planeHeightMm : Na__FpData__GetCutHeightMm(plan),
            onChanged     : () => {
                if (typeof Na__FpMode__OnChanged === 'function') Na__FpMode__OnChanged();
            },
            onAnnotateDone : () => Na__FloorPlanMode__SetEditMode(false)
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Take the Markup Stack Down
    // ------------------------------------------------------------
    function Na__FpMode__UnmountAnnotations() {
        Na__DrawMarkup__Unmount();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Remember How the Author Left a Plan Framed
    // ------------------------------------------------------------
    function Na__FpMode__StoreFraming(plan) {
        if (!plan || !Na__FpCam__GetCamera()) return;
        const pan = Na__FpCam__GetPanTargetMm();
        Na__FpData__SetSavedView(plan, Na__FpCam__GetZoom(), pan.targetXMm, pan.targetZMm);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Mode Transitions
// -----------------------------------------------------------------------------

    // FUNCTION | Enter Plan Mode, or Flip to a Different Plan
    // ------------------------------------------------------------
    // Flipping between two plans is an instant page swap: door pose, cut,
    // camera and annotations update in one frame.
    // Entering from 3D fades in an opaque white veil with the loading spinner,
    // settles visibility, open doors with swings, the section cut, and the
    // aligned orthographic camera behind the veil, waits two painted frames,
    // and then fades the veil smoothly away.
    // ------------------------------------------------------------
    function Na__FloorPlanMode__EnterPlan(plan, displayLabel) {
        if (!Na__FpMode__Initialized || !plan) return false;
        if (!Na__FpCfg__IsEnabled()) return false;

        Na__DrawView__ReleaseOtherKind(Na__DrawView__KIND_PLAN);                 // <-- An elevation cannot stay mounted underneath a plan

        const alreadyInPlan = (Na__FpMode__State === Na__FpMode__STATE_PLAN);
        const serial        = ++Na__FpMode__TransitionSerial;

        // FLIP | Already in plan mode: instant page swap with updated door swings
        if (alreadyInPlan) {
            if (Na__FpMode__ActivePlan && Na__FpMode__ActivePlan !== plan) {
                Na__FpMode__StoreFraming(Na__FpMode__ActivePlan);
                Na__SectionCut__RemovePlane(Na__FpMode__CutIdFor(Na__FpMode__ActivePlan));
            }
            Na__FpMode__UnmountAnnotations();
            Na__FpMode__ApplyDoorPose(plan);                                     // <-- Stand the new storey's doors open + swings
            Na__FpMode__ApplyCut(plan);
            Na__FpMode__ActivePlan = plan;
            Na__FpMode__ApplyPlanCamera(plan);
            Na__FpMode__RegisterDrawingView(plan);                               // <-- New page, new plane
            Na__FpMode__MountAnnotations(plan);
            Na__RenderLoop__RequestRender();
            Na__FpMode__DispatchChanged();
            return true;
        }

        // VEIL FADE | Coming from 3D: cover the viewport while settling into 2D plan
        Na__FpMode__State = Na__FpMode__STATE_ENTERING;
        Na__FpMode__DispatchChanged();

        const rawLabel  = (typeof displayLabel === 'string' && displayLabel.trim())
            ? displayLabel.trim()
            : ((plan.FloorPlan__Name && String(plan.FloorPlan__Name).trim()) || '');
        const planLabel = rawLabel ? ('Opening ' + rawLabel) : 'Opening Floor Plan';

        Na__FpMode__FadeVeilIn(planLabel, serial, () => {
            Na__PresentationMode__Camera__CancelCurrentTransition();
            Na__DrawView__Transitions__ReturnToOrbit();                          // <-- Release Walk or Fly before suspending 3D
            Na__PmVisibility__ApplyState(null);                                  // <-- Restore full building if coming from a Dollhouse view
            Na__SceneLighting__ApplyDefaults({ requestRender : false });         // <-- Plans use the app default lighting

            if (Na__FpMode__ActivePlan && Na__FpMode__ActivePlan !== plan) {
                Na__SectionCut__RemovePlane(Na__FpMode__CutIdFor(Na__FpMode__ActivePlan));
            }
            Na__FpMode__UnmountAnnotations();
            Na__FpMode__ApplyDoorPose(plan);                                     // <-- Stand active storey doors open + draw swings
            Na__FpMode__ApplyCut(plan);
            Na__FpMode__ActivePlan = plan;

            Na__FpMode__ApplyPlanCamera(plan);
            Na__FpMode__RegisterDrawingView(plan);                               // <-- Before the layers mount and project
            Na__FpMode__SuspendThreeDSystems();                                  // <-- Orbit must let go of the canvas first
            Na__FpMode__State = Na__FpMode__STATE_PLAN;                          // <-- Render loop now takes the ortho camera
            Na__DrawNav__Attach(
                Na__FpMode__Canvas,
                Na__FpCfg__GetNavigationSetup(),
                () => Na__FpMode__StoreFraming(Na__FpMode__ActivePlan)           // <-- Every pan and zoom is remembered as it happens
            );
            Na__FpMode__MountAnnotations(plan);
            Na__RenderLoop__RequestRender();
            Na__FpMode__DispatchChanged();
            Na__FpMode__FadeVeilOutAfterPaint(serial);                          // <-- Reveal only after the settled plan has painted
        });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Leave Plan Mode and Return to a 3D Scene
    // ------------------------------------------------------------
    // targetScene is an ordinary presentation scene to reveal behind the veil.
    // Passing null exits synchronously (used by Exit Preview and elevation
    // hand-offs), restoring doors, cut and lighting immediately.
    // ------------------------------------------------------------
    function Na__FloorPlanMode__ExitPlan(targetScene) {
        if (!Na__FpMode__Initialized) return false;
        if (Na__FpMode__State === Na__FpMode__STATE_IDLE) return false;

        const serial = ++Na__FpMode__TransitionSerial;
        const plan   = Na__FpMode__ActivePlan;

        const tearDownPlan = () => {
            if (plan && Na__FpMode__State === Na__FpMode__STATE_PLAN) {
                Na__FpMode__StoreFraming(plan);
            }
            Na__FpMode__UnmountAnnotations();
            Na__DrawView__ClearActiveView();                                     // <-- 3D owns the viewport again
            Na__DrawNav__Detach();
            Na__FpMode__ClearDoorPose();                                         // <-- Restore 3D doors + dispose swing lines
            if (plan) Na__SectionCut__RemovePlane(Na__FpMode__CutIdFor(plan));
            Na__SectionCut__SetActivePlane(null);
            Na__FpMode__ResumeThreeDSystems();                                   // <-- Orbit and culling come back
        };

        // SYNCHRONOUS EXIT | Exit Preview or hand-off to another drawing kind
        if (!targetScene) {
            Na__FpMode__HideVeil(true);
            Na__PresentationMode__Camera__CancelCurrentTransition();
            tearDownPlan();
            if (plan) {
                const pose = Na__FpFrame__BuildTopDownScene(
                    plan,
                    Na__FpFrame__MeasureModel(Na__FpMode__ModelRoot, Na__FpMode__PerspCamera),
                    Na__FpMode__PerspCamera.fov, 0, Na__FpCfg__GetTransitionSetup().easing
                );
                const camPos = pose.PresentationMode__Scene__CameraPosition.Camera__DefaultPos;
                Na__FpMode__PerspCamera.position.set(
                    Na__Math__ConvertMmToUnits(camPos.Camera__DefaultPos__PosX),
                    Na__Math__ConvertMmToUnits(camPos.Camera__DefaultPos__PosY),
                    Na__Math__ConvertMmToUnits(camPos.Camera__DefaultPos__PosZ)
                );
                Na__FpMode__PerspCamera.rotation.set(-Math.PI / 2, 0, 0);
                Na__FpMode__PerspCamera.updateProjectionMatrix();
            }
            Na__SceneLighting__ApplyBase({ requestRender : false });
            Na__FpMode__State      = Na__FpMode__STATE_IDLE;
            Na__FpMode__ActivePlan = null;
            Na__RenderLoop__RequestRender();
            Na__FpMode__DispatchChanged();
            return true;
        }

        // VEIL FADE | Returning to a 3D scene: cover, snap cleanly, reveal
        Na__FpMode__State = Na__FpMode__STATE_LEAVING;
        Na__FpMode__DispatchChanged();

        const targetLabel = (targetScene.PresentationMode__Scene__Name && String(targetScene.PresentationMode__Scene__Name).trim())
            ? 'Opening ' + String(targetScene.PresentationMode__Scene__Name).trim()
            : 'Returning to 3D View';

        Na__FpMode__FadeVeilIn(targetLabel, serial, () => {
            tearDownPlan();
            Na__PresentationMode__Camera__ApplySceneCameraState(
                Na__FpMode__PerspCamera,
                Na__FpMode__Controls,
                targetScene
            );                                                                   // <-- Applies pose, FOV, visibility, lighting and Fly/Orbit mode
            Na__FpMode__State      = Na__FpMode__STATE_IDLE;
            Na__FpMode__ActivePlan = null;
            Na__RenderLoop__RequestRender();
            Na__FpMode__DispatchChanged();
            Na__FpMode__FadeVeilOutAfterPaint(serial);                          // <-- Reveal only after the 3D scene has painted
        });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn Annotation Authoring On or Off
    // ------------------------------------------------------------
    // Remounts the layer, because whether a node is interactive is decided
    // when the node is built.
    // ------------------------------------------------------------
    function Na__FloorPlanMode__SetEditMode(enabled) {
        Na__FpMode__EditMode = (enabled === true);

        if (Na__FpMode__State === Na__FpMode__STATE_PLAN && Na__FpMode__ActivePlan) {
            Na__FpMode__MountAnnotations(Na__FpMode__ActivePlan);                // <-- Mount unmounts the previous stack first
            Na__RenderLoop__RequestRender();
        }
        Na__FpMode__DispatchChanged();
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Carousel Scene Routing
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Route One Carousel Scene Selection
    // ------------------------------------------------------------
    // Returns true when this system has taken over the navigation:
    //   - A floor plan scene always enters (or flips to) plan mode.
    //   - An ordinary 3D scene selected WHILE in plan mode leaves plan mode
    //     and flies down to it, so the text and the cut are cleared properly
    //     instead of being stranded over a moving perspective view.
    //   - An ordinary scene selected from 3D is not ours; the carousel handles
    //     it exactly as it always has.
    // ------------------------------------------------------------
    function Na__FpMode__RouteSceneSelection(scene) {
        if (!Na__FpMode__Initialized || !scene) return false;

        if (Na__FpData__IsFloorPlanScene(scene)) {
            const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
            const plan   = Na__FpData__GetPlanForScene(config, scene);
            if (!plan) return false;                                             // <-- Dangling link: fall back to the normal path
            return Na__FloorPlanMode__EnterPlan(plan, scene.PresentationMode__Scene__Name);
        }

        // AN ELEVATION SCENE IS NOT OURS TO FLY TO. Claiming it here would
        // animate the perspective camera to the elevation's pose and then
        // stop, because the elevation router would never be offered the
        // scene at all. Declining lets that router take it; the handover
        // itself is done through the view broker when it enters.
        if (Na__ElevData__IsElevationScene(scene)) return false;

        if (Na__FpMode__State !== Na__FpMode__STATE_IDLE) {
            return Na__FloorPlanMode__ExitPlan(scene);                           // <-- Leave plan mode and fly to the 3D scene
        }
        return false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Render Loop Integration
// -----------------------------------------------------------------------------

    // FUNCTION | Handle a Viewport Resize
    // ------------------------------------------------------------
    // The camera's frustum aspect is corrected whether or not the plan is on
    // screen, so switching to it after a resize does not open at the wrong
    // shape. The markup only moves when the plan is the drawing being shown.
    // ------------------------------------------------------------
    function Na__FloorPlanMode__HandleResize(width, height) {
        Na__FpCam__HandleResize(width, height);
        if (Na__FpMode__State !== Na__FpMode__STATE_PLAN) return;
        Na__DrawMarkup__SyncLayerBox();                                          // <-- Canvas box moved; the layers must follow it
    }
    // ------------------------------------------------------------


    // FUNCTION | Point the Controller at a Different Model Root
    // ------------------------------------------------------------
    function Na__FloorPlanMode__SetModelRoot(modelRoot) {
        if (Na__FpMode__ModelRoot !== modelRoot) {
            Na__FpMode__ClearDoorPose();
        }
        Na__FpMode__ModelRoot = modelRoot || null;
        if (Na__FpMode__State === Na__FpMode__STATE_PLAN && Na__FpMode__ActivePlan && Na__FpMode__ModelRoot) {
            Na__FpMode__ApplyDoorPose(Na__FpMode__ActivePlan);
            Na__RenderLoop__RequestRender();
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - State Queries and Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Record How the Plan on Screen Is Currently Framed
    // ------------------------------------------------------------
    // Navigation already records this as it settles, so this is the belt to
    // that braces: the Dev menu calls it immediately before saving and before
    // capturing a thumbnail, so what is written is provably what is on screen
    // rather than what the last gesture happened to leave behind.
    // ------------------------------------------------------------
    function Na__FloorPlanMode__StoreActiveFraming() {
        if (Na__FpMode__State !== Na__FpMode__STATE_PLAN || !Na__FpMode__ActivePlan) return false;
        Na__FpMode__StoreFraming(Na__FpMode__ActivePlan);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Current Mode State String ('idle' | 'entering' | 'plan' | 'leaving')
    // ------------------------------------------------------------
    function Na__FloorPlanMode__GetState() {
        return Na__FpMode__State;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is Plan Mode Currently Displaying a Plan?
    // ------------------------------------------------------------
    function Na__FloorPlanMode__IsActive() {
        return Na__FpMode__State === Na__FpMode__STATE_PLAN;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is Plan Mode Active or Mid-Transition?
    // ------------------------------------------------------------
    function Na__FloorPlanMode__IsEngaged() {
        return Na__FpMode__State !== Na__FpMode__STATE_IDLE;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Floor Plan Currently Displayed (null When None)
    // ------------------------------------------------------------
    function Na__FloorPlanMode__GetActivePlan() {
        return Na__FpMode__ActivePlan;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is Annotation Authoring On?
    // ------------------------------------------------------------
    function Na__FloorPlanMode__IsEditMode() {
        return Na__FpMode__EditMode;
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize the Floor Plan Mode Controller
    // ------------------------------------------------------------
    // context: { camera, controls, canvas, modelRoot, onChanged }
    // Resolves false when the feature is switched off in config, so callers
    // can skip mounting the Dev menu section entirely.
    // ------------------------------------------------------------
    async function Na__FloorPlanMode__Initialize(context) {
        if (!context || !context.camera || !context.canvas) {
            console.warn('[TrueVision3D] Floor plan mode init skipped - missing camera or canvas.');
            return false;
        }

        Na__FpMode__PerspCamera = context.camera;
        Na__FpMode__Controls    = context.controls  || null;
        Na__FpMode__Canvas      = context.canvas;
        Na__FpMode__ModelRoot   = context.modelRoot || null;
        Na__FpMode__OnChanged   = (typeof context.onChanged === 'function') ? context.onChanged : null;

        const [planEnabled] = await Promise.all([
            Na__FpCfg__Load(),
            Na__PlanAnno__Load(),
            Na__PlanDim__Load()                                                  // <-- Also configures the dimension snap grid
        ]);

        Na__FpMode__Initialized = true;

        // From here a floor plan scene card switches into 2D rather than
        // flying the perspective camera to a pose it cannot read correctly.
        Na__PresentationMode__UI__AddSceneNavigationRouter(Na__FpMode__RouteSceneSelection);

        return planEnabled === true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Floor Plan Mode Controller API
    // ------------------------------------------------------------
    export {
        Na__FpMode__CHANGED_EVENT,
        Na__FloorPlanMode__Initialize,
        Na__FloorPlanMode__EnterPlan,
        Na__FloorPlanMode__ExitPlan,
        Na__FloorPlanMode__SetEditMode,
        Na__FloorPlanMode__IsEditMode,
        Na__FloorPlanMode__StoreActiveFraming,
        Na__FloorPlanMode__HandleResize,
        Na__FloorPlanMode__SetModelRoot,
        Na__FloorPlanMode__GetState,
        Na__FloorPlanMode__IsActive,
        Na__FloorPlanMode__IsEngaged,
        Na__FloorPlanMode__GetActivePlan
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
