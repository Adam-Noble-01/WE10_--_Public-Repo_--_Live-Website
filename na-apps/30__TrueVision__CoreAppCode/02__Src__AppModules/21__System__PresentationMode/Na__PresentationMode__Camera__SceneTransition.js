// =============================================================================
// TRUEVISION3D - PRESENTATION MODE - CAMERA SCENE TRANSITION
// =============================================================================
//
// FILE       : Na__PresentationMode__Camera__SceneTransition.js
// NAMESPACE  : Na__PresentationMode
// MODULE     : PresentationMode - Camera Scene Transition
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Capture, build, apply and animate the camera between saved
//              Presentation Mode scenes using the project data camera format
// CREATED    : 21-Jun-2026
//
// DESCRIPTION:
// - Reuses the existing unit conversion helpers (mm / 1000) to stay in sync
//   with all other camera systems.
// - CaptureCurrentSceneState reads the live camera/controls into a scene-
//   compatible JSON structure (integer mm positions, 4dp rotation/FOV).
// - ApplySceneCameraState performs an instant snap to the saved values.
// - AnimateToScene interpolates position (lerp), orbit target (lerp), FOV
//   (lerp) and orientation (quaternion slerp) per-frame using requestAnima-
//   tionFrame, driven by Na__RenderLoop__RequestActiveRender so the render
//   loop is active only while transitioning.
// - Easing functions: linear, easeInOutQuad, easeInOutCubic (default).
// - Any new AnimateToScene call cancels an in-flight transition first.
// - A scene may carry PresentationMode__Scene__Lighting, its own sun and fill
//   light (Na__Scene__PerSceneLighting__). The instant snap applies it at once;
//   AnimateToScene eases the lights from where they stand to it over the
//   flight, with the camera's eased t, whatever the layer-timing flag says. A
//   scene without one is lit by the default, so a custom light never carries
//   over into the next scene.
//
// INTEGRATION:
// - Imported by Na__PresentationMode__UI__SceneCarousel.js (clicks).
// - Camera and controls references are passed in at call time.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Authored Pose & Lens Preserved on Scene Mode Arrival
// - Release Walk/Fly in place before scene snaps/flights and enter the scene's
//   target navigation mode at its authored pose and saved lens on arrival,
//   disarming exterior Orbit pivot re-anchoring whenever a scene sets its own target.
//
// 26-Nov-2026 - Scene Mode Exported (v2.189.10)
// - ResolveSceneNavigationMode is exported, so the Presentation Scenes
//   editor's Nav Mode switch puts the scene on screen into exactly the mode
//   a flight to it would land in, and names that mode in its messages.
//   Nothing in this module changed behaviour.
//
// 28-Sep-2026 - Per-Scene Lighting (v2.161.0, ported from ValeVision3D v2.71.0)
// - ApplySceneCameraState lights the model the way the scene asks, with the
//   layers, before the navigation mode is entered.
// - AnimateToScene eases the lighting over the flight, or cuts at the start
//   when Scene__PerSceneLighting__BlendDuringFlight is false in the app config.
//
// 31-Aug-2026 - Undeclared Scenes Now Resolve To Orbit
// - An absent PresentationMode__Scene__NavigationMode used to mean "keep the
//   viewer's current mode". It now means ORBIT, and the camera is released
//   from walk/fly on EVERY transition rather than only when a mode was
//   declared. Two bugs, one cause:
//     1. Stepping into a walk/fly scene stranded the viewer there - every
//        undeclared scene after it kept that mode, so cycling back out to an
//        exterior or dolls-house view never handed the camera back.
//     2. Skipping the release left walk/fly owning the camera for the whole
//        flight. It rewrote camera.position from its own state every frame
//        (walk rebuilds it from a capsule that never moved) and discarded the
//        transition's writes, so the view stayed put while the UI reported it
//        had arrived - the "looking at nothing" symptom.
// - The legacy literal value 'keep' is not a valid mode name, so it fails the
//   availability check and resolves to orbit too. No project data migration.
//
// 27-Aug-2026 - Per-Scene Navigation Modes
// - A scene may declare PresentationMode__Scene__NavigationMode as orbit,
//   walk or fly.  The camera is released to orbit before the move (preserving
//   the live framing so the transition still starts where the viewer was),
//   then the declared mode is entered once the camera arrives.
//
// 21-Jun-2026 - Version 1.0.0
// - Ported from ValeVision3D as part of the Presentation Mode transplant.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Unit Conversion Helpers
    // ------------------------------------------------------------
    import { Na__Math__ConvertMmToUnits, Na__Math__ConvertUnitsToMm } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Loop Invalidation
    // ------------------------------------------------------------
    import {
        Na__RenderLoop__RequestActiveRender,
        Na__RenderLoop__StopActiveRender,
        Na__RenderLoop__RequestRender
    } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Model Visibility State Apply (dolls-house scenes)
    // ------------------------------------------------------------
    import { Na__PmVisibility__ApplyState } from './Na__PresentationMode__Visibility__StateCapture.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | 3D Storey Cut Slider State Apply (Doll's House section cuts)
    // @delegate: ../41__System__SectionCutEngine/Na__UiFeature__StoreyCutSlider__.js
    // ------------------------------------------------------------
    import {
        Na__StoreyCut__SCENE_KEY,
        Na__StoreyCutSlider__ApplySceneState
    } from '../41__System__SectionCutEngine/Na__UiFeature__StoreyCutSlider__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Programmatic Navigation Mode Switching (per-scene modes)
    // ------------------------------------------------------------
    import {
        Na__NavigationModes__IsModeAvailable,
        Na__NavigationModes__ReleaseForSceneTransition,
        Na__NavigationModes__EnterSceneModeAtCurrentPose
    } from '../10__NavigationAndCameras/Na__NavigationModes__Switcher.js';
    import { Na__OrbitPivot__Disarm } from '../10__NavigationAndCameras/Na__Navmode__OrbitPivot__InteractionSwap__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Per-Scene Lighting (PresentationMode__Scene__Lighting)
    // @delegate: ../06__Scene__LightingEffects/Na__Scene__PerSceneLighting__.js
    // ------------------------------------------------------------
    import {
        Na__SceneLighting__ApplyScene,
        Na__SceneLighting__ResolveScene,
        Na__SceneLighting__GetLive,
        Na__SceneLighting__IsSame,
        Na__SceneLighting__Blend,
        Na__SceneLighting__Apply,
        Na__SceneLighting__IsBlendDuringFlight
    } from '../06__Scene__LightingEffects/Na__Scene__PerSceneLighting__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Render Active Reason Tag
    // ------------------------------------------------------------
    const Na__PresentationMode__RENDER_REASON    = 'presentation-transition';  // <-- Reason tag for active render loop
    const Na__PresentationMode__DEFAULT_DURATION = 1800;                       // <-- Default transition duration ms
    const Na__PresentationMode__DEFAULT_EASING   = 'easeInOutCubic';          // <-- Default easing function name
    const Na__PresentationMode__KEY__VISIBILITY_BEFORE_CAMERA = 'PresentationMode__Scene__ApplyVisibilityBeforeCamera'; // <-- Per-scene layer timing flag
    const Na__PresentationMode__KEY__NAVIGATION_MODE          = 'PresentationMode__Scene__NavigationMode';             // <-- Per-scene navigation mode (orbit/walk/fly)
    const Na__PresentationMode__FREELOOK_TARGET_DISTANCE_UNITS = 5;                                                    // <-- Orbit target placed 5m along a walk/fly scene's own look axis
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | In-Flight Transition State
    // ------------------------------------------------------------
    let Na__PresentationMode__TransitionId        = 0;      // <-- Incremented per transition; used to cancel stale ones
    let Na__PresentationMode__IsTransitioning     = false;  // <-- Guards against overlapping transitions
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Easing Functions
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Linear Easing
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__EaseLinear(t) {
        return t; // <-- No easing, constant velocity
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ease In-Out Quadratic
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__EaseInOutQuad(t) {
        return t < 0.5
            ? 2 * t * t                                     // <-- Ease in (accelerate)
            : 1 - Math.pow(-2 * t + 2, 2) / 2;             // <-- Ease out (decelerate)
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ease In-Out Cubic
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__EaseInOutCubic(t) {
        return t < 0.5
            ? 4 * t * t * t                                 // <-- Ease in (accelerate)
            : 1 - Math.pow(-2 * t + 2, 3) / 2;             // <-- Ease out (decelerate)
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Easing Function by Name String
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ResolveEasing(easingName) {
        switch (easingName) {
            case 'linear':          return Na__PresentationMode__Camera__EaseLinear;
            case 'easeInOutQuad':   return Na__PresentationMode__Camera__EaseInOutQuad;
            case 'easeInOutCubic':
            default:                return Na__PresentationMode__Camera__EaseInOutCubic; // <-- Default fallback
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scene State Capture and Build
// -----------------------------------------------------------------------------

    // FUNCTION | Capture Current Camera State as a Scene-Compatible Object
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__CaptureCurrentSceneState(camera, controls) {
        if (!camera) return null;

        const posX = Math.round(Na__Math__ConvertUnitsToMm(camera.position.x));  // <-- Convert to integer mm
        const posY = Math.round(Na__Math__ConvertUnitsToMm(camera.position.y));
        const posZ = Math.round(Na__Math__ConvertUnitsToMm(camera.position.z));

        const rotX = parseFloat(camera.rotation.x.toFixed(4));                   // <-- 4dp radians
        const rotY = parseFloat(camera.rotation.y.toFixed(4));
        const rotZ = parseFloat(camera.rotation.z.toFixed(4));

        const fov  = parseFloat(camera.fov.toFixed(4));                          // <-- 4dp degrees

        return {
            Camera__DefaultPos      : {
                Camera__DefaultPos__PosX : posX,
                Camera__DefaultPos__PosY : posY,
                Camera__DefaultPos__PosZ : posZ
            },
            Camera__DefaultRotation : {
                Camera__DefaultRotation__RotX : rotX,
                Camera__DefaultRotation__RotY : rotY,
                Camera__DefaultRotation__RotZ : rotZ
            },
            Camera__DefaultMisc     : {
                Camera__DefaultMisc__Fov : fov
            }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Full Scene Camera JSON Blocks (for project data insertion)
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__BuildSceneCameraJson(camera, controls) {
        const cameraPosition = Na__PresentationMode__Camera__CaptureCurrentSceneState(camera, controls);
        if (!cameraPosition) return null;

        const targetX = controls ? Math.round(Na__Math__ConvertUnitsToMm(controls.target.x)) : 0;
        const targetY = controls ? Math.round(Na__Math__ConvertUnitsToMm(controls.target.y)) : 0;
        const targetZ = controls ? Math.round(Na__Math__ConvertUnitsToMm(controls.target.z)) : 0;

        const orbitHelperCubePosition = {
            OrbitHelperCube__Position__Description : 'Scene orbit target position. Values are integer millimetres; convert to 3D units in code.',
            OrbitHelperCube__Position__PosX        : targetX,
            OrbitHelperCube__Position__PosY        : targetY,
            OrbitHelperCube__Position__PosZ        : targetZ
        };

        return { cameraPosition, orbitHelperCubePosition };  // <-- Two-block return ready for scene JSON
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scene State Application (Instant)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Extract Runtime Camera Values from Scene CameraPosition Block
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ParseSceneToRuntimeValues(scene) {
        const cam    = scene.PresentationMode__Scene__CameraPosition;
        const orbit  = scene.PresentationMode__Scene__OrbitHelperCubePosition;

        if (!cam) return null;

        const pos = cam.Camera__DefaultPos        || {};
        const rot = cam.Camera__DefaultRotation   || {};
        const misc = cam.Camera__DefaultMisc      || {};

        return {
            position : {
                x : Na__Math__ConvertMmToUnits(pos.Camera__DefaultPos__PosX  || 0),
                y : Na__Math__ConvertMmToUnits(pos.Camera__DefaultPos__PosY  || 0),
                z : Na__Math__ConvertMmToUnits(pos.Camera__DefaultPos__PosZ  || 0)
            },
            rotation : {
                x : Number.isFinite(rot.Camera__DefaultRotation__RotX) ? rot.Camera__DefaultRotation__RotX : 0,
                y : Number.isFinite(rot.Camera__DefaultRotation__RotY) ? rot.Camera__DefaultRotation__RotY : 0,
                z : Number.isFinite(rot.Camera__DefaultRotation__RotZ) ? rot.Camera__DefaultRotation__RotZ : 0
            },
            fov : Number.isFinite(misc.Camera__DefaultMisc__Fov) ? misc.Camera__DefaultMisc__Fov : null,
            target : orbit ? {
                x : Na__Math__ConvertMmToUnits(orbit.OrbitHelperCube__Position__PosX || 0),
                y : Na__Math__ConvertMmToUnits(orbit.OrbitHelperCube__Position__PosY || 0),
                z : Na__Math__ConvertMmToUnits(orbit.OrbitHelperCube__Position__PosZ || 0)
            } : null
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Whether Scene Applies Visibility Before Camera Move
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ShouldApplyVisibilityBeforeTransition(scene) {
        return scene?.[Na__PresentationMode__KEY__VISIBILITY_BEFORE_CAMERA] === true; // <-- Default false = after move
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Saved Scene Visibility (if present)
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ApplySceneVisibility(scene, options) {
        Na__PmVisibility__ApplyState(scene?.PresentationMode__Scene__Visibility, options); // <-- No-op when block absent
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does This Scene Bind an Active 3D Storey Cut?
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__HasStoreyCut(scene) {
        const binding = scene?.[Na__StoreyCut__SCENE_KEY];
        return Boolean(binding && typeof binding === 'object' && binding.StoreyCut__Enabled === true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Scene Visibility + Storey Cut Together
    // ------------------------------------------------------------
    // When a Doll's House scene binds a Storey Cut and the project has matching
    // floor plan stops:
    //   1. Keep all storeys and active-phase roofs visible (while still hiding
    //      inactive phases like Existing* and 2D linetypes).
    //   2. Engage the 3D Storey Cut Slider to slice at the bound storey so the
    //      model renders with architectural wall caps and clients can drag the
    //      slider freely between Ground Floor, First Floor and Roof Level.
    //   3. If the project has no configured floor plans, fall back cleanly to
    //      classic StoreySystem visibility hiding.
    // Returns true when the Storey Cut Slider owns the slice (and visibility
    // has already been applied), false otherwise.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ApplySceneStoreyCut(scene, instant) {
        if (Na__PresentationMode__Camera__HasStoreyCut(scene)) {
            Na__PresentationMode__Camera__ApplySceneVisibility(scene, { storeyCutActive : true });
            const applied = Na__StoreyCutSlider__ApplySceneState(scene[Na__StoreyCut__SCENE_KEY], { instant : instant === true });
            if (applied) return true;
            if (instant) {
                Na__PresentationMode__Camera__ApplySceneVisibility(scene);             // <-- Legacy project with no floor plans: fall back to classic storey hide
            }
            return false;
        }

        // Ordinary 3D scene: clear any active Doll's House storey cut cleanly.
        Na__StoreyCutSlider__ApplySceneState(null, { instant : instant === true });
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve the Navigation Mode a Scene Should Be Viewed In
    // ------------------------------------------------------------
    // An undeclared scene resolves to ORBIT, not to "keep whatever the viewer
    // is already in".  That was the old behaviour and it was broken in both
    // directions:
    //
    //  - It left the viewer stranded. Step into a walk or fly scene and every
    //    undeclared scene after it kept you in that mode, so cycling out of an
    //    interior and back to an exterior or dolls-house view never handed the
    //    camera back.
    //  - Worse, it never released the camera at all (see the caller below), so
    //    walk/fly kept re-deriving camera.position from its own state every
    //    frame while the transition was lerping the same property. Walk wins
    //    that fight - it rebuilds the camera from a capsule that never moved -
    //    so the view stayed put while the UI reported it had arrived.
    //
    // A declared-but-unavailable mode (e.g. walk on a model with walk disabled)
    // also resolves to orbit rather than forcing an invalid switch. So does the
    // legacy literal value 'keep', which is not a valid mode name.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ResolveSceneNavigationMode(scene) {
        const requested = scene?.[Na__PresentationMode__KEY__NAVIGATION_MODE];
        if (!requested) return 'orbit';                                                // <-- Key absent / empty = orbit
        if (!Na__NavigationModes__IsModeAvailable(requested)) return 'orbit';          // <-- Not permitted on this model, or legacy 'keep'
        return requested;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Drop to Orbit Before Moving the Camera for a Scene
    // ------------------------------------------------------------
    // Walk and fly own the camera while active - walk in particular ground-snaps
    // and runs capsule physics every frame, which would fight both an instant
    // snap and an animated move.  Dropping to orbit first hands the camera back
    // so the scene position can be applied cleanly; the target mode is then
    // re-activated once the camera has arrived.
    //
    // This now runs for EVERY scene transition, because every scene resolves to
    // a concrete mode. Releasing is what makes the camera actually movable.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ReleaseCameraToOrbit() {
        return Na__NavigationModes__ReleaseForSceneTransition();                        // <-- Release walk/fly in place, returning prior mode name
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is This a Free-Look Scene? (walk or fly)
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__IsFreeLookMode(targetMode) {
        return targetMode === 'walk' || targetMode === 'fly';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Place the Orbit Target Along the Camera's Own Look Axis
    // ------------------------------------------------------------
    // OrbitControls.update() re-aims the camera at controls.target every time
    // it runs, so whatever rotation was just written is immediately replaced by
    // "look at the target". For an ORBIT scene that is harmless: the saved
    // rotation was itself a look-at-target rotation, so the two agree.
    //
    // For a WALK or FLY scene they do not agree at all. The saved rotation is a
    // free-look direction, while the saved orbit target falls back to the
    // project's shared orbit helper cube - every free-look scene in a project
    // tends to carry the same one. The camera therefore arrived in the right
    // place but swung round to face that shared point, and walk/fly then seeded
    // its yaw and pitch from that wrong orientation.
    //
    // Rather than skip controls.update() (which would leave OrbitControls'
    // internal spherical state stale and make the view jump the next time the
    // viewer orbits), this puts the target on the camera's own forward axis.
    // update() then resolves to the rotation we actually want, and OrbitControls
    // is left correctly framed for whenever the viewer returns to orbit.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__PlaceLookAheadTarget(position, quaternion, outTarget) {
        return outTarget
            .set(0, 0, -1)                                                             // <-- Camera forward in local space
            .applyQuaternion(quaternion)
            .multiplyScalar(Na__PresentationMode__FREELOOK_TARGET_DISTANCE_UNITS)
            .add(position);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Activate the Scene's Navigation Mode Once the Camera Has Arrived
    // ------------------------------------------------------------
    // Orbit needs no action: the release above already left the camera there,
    // which is exactly why an undeclared scene now reliably lands in orbit.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ApplySceneNavigationMode(targetMode, previousMode) {
        Na__NavigationModes__EnterSceneModeAtCurrentPose(targetMode || 'orbit', previousMode || 'orbit');
    }
    // ------------------------------------------------------------


    // FUNCTION | Instantly Apply Scene Camera State (no animation)
    // ------------------------------------------------------------
    // options.skipNavigationMode : place the camera and the layers, but do NOT
    // enter the scene's walk or fly mode.
    //
    // FOR ANYTHING THAT IS PLACING THE CAMERA IN ORDER TO RENDER, rather than
    // to hand it to a person. Entering walk or fly gives the camera to a
    // controller that requests pointer lock and then keeps stepping it -
    // gravity, collision, momentum - so the frame that gets captured is no
    // longer the pose that was just set. Across a batch of twenty scenes that
    // is twenty pointer-lock requests nobody asked for and twenty thumbnails
    // of not-quite-the-saved-view.
    //
    // The free-look branch below still runs: it is what puts the orbit target
    // along the camera's own look axis so that controls.update() preserves a
    // walk or fly scene's rotation instead of swinging the camera round to
    // face a stale orbit point. That is about keeping the POSE correct, which
    // is precisely what a render needs.
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__ApplySceneCameraState(camera, controls, scene, options) {
        if (!camera || !scene) return;

        const skipNavigationMode = Boolean(options && options.skipNavigationMode);

        const values = Na__PresentationMode__Camera__ParseSceneToRuntimeValues(scene);
        if (!values) return;

        const targetNavMode   = Na__PresentationMode__Camera__ResolveSceneNavigationMode(scene);
        const previousNavMode = Na__PresentationMode__Camera__ReleaseCameraToOrbit();  // <-- Hand the camera back in place before snapping
        Na__OrbitPivot__Disarm();

        camera.position.set(values.position.x, values.position.y, values.position.z);  // <-- Snap position
        camera.rotation.set(values.rotation.x, values.rotation.y, values.rotation.z);  // <-- Snap rotation

        if (values.fov !== null) {
            camera.fov = values.fov;
            camera.updateProjectionMatrix();                                             // <-- Rebuild projection after FOV change
            if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                window.dispatchEvent(new CustomEvent('na-camera-fov-changed'));
            }
        }

        if (controls) {
            if (Na__PresentationMode__Camera__IsFreeLookMode(targetNavMode)) {
                Na__PresentationMode__Camera__PlaceLookAheadTarget(              // <-- Keep the scene's own free-look rotation
                    camera.position,
                    new THREE.Quaternion().setFromEuler(camera.rotation),
                    controls.target
                );
                controls.update();
            } else if (values.target) {
                controls.target.set(values.target.x, values.target.y, values.target.z); // <-- Snap orbit target
                controls.update();
            }
        }

        const storeyCutOwned = Na__PresentationMode__Camera__ApplySceneStoreyCut(scene, true); // <-- Instant Doll's House cut (or exit stale cut)
        if (!storeyCutOwned && !Na__PresentationMode__Camera__HasStoreyCut(scene)) {
            Na__PresentationMode__Camera__ApplySceneVisibility(scene);                 // <-- Instant snap applies normal visibility with camera
        }
        Na__SceneLighting__ApplyScene(scene, { requestRender : false });               // <-- The scene's own lighting, or the default when it has none (the render request below paints it)
        if (!skipNavigationMode) {
            Na__PresentationMode__Camera__ApplySceneNavigationMode(targetNavMode, previousNavMode);
        }
        Na__RenderLoop__RequestRender();                                                 // <-- Single frame redraw
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scene Camera Animation
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Cancel Any Currently Running Transition
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__CancelCurrentTransition() {
        Na__PresentationMode__TransitionId++;                                // <-- Invalidates any running rAF loop
        if (Na__PresentationMode__IsTransitioning) {
            Na__RenderLoop__StopActiveRender(Na__PresentationMode__RENDER_REASON);
            Na__PresentationMode__IsTransitioning = false;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Animate Camera to a Saved Scene
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__AnimateToScene(camera, controls, scene, options) {
        if (!camera || !scene) return;

        const values = Na__PresentationMode__Camera__ParseSceneToRuntimeValues(scene);
        if (!values) {
            Na__PresentationMode__Camera__ApplySceneCameraState(camera, controls, scene); // <-- Instant fallback if parse fails
            return;
        }

        // RESOLVE TRANSITION PARAMETERS
        const opts        = options || {};
        const rawDuration = opts.durationMs
            ?? scene.PresentationMode__Scene__TransitionTimeToNextSceneMs
            ?? Na__PresentationMode__DEFAULT_DURATION;
        const durationMs  = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : Na__PresentationMode__DEFAULT_DURATION;
        const easingName  = opts.easing ?? scene.PresentationMode__Scene__TransitionEasing ?? Na__PresentationMode__DEFAULT_EASING;
        const easeFn      = Na__PresentationMode__Camera__ResolveEasing(easingName);
        const onComplete  = typeof opts.onComplete === 'function' ? opts.onComplete : null;

        // CANCEL ANY IN-FLIGHT TRANSITION FIRST
        Na__PresentationMode__Camera__CancelCurrentTransition();
        const myTransitionId = Na__PresentationMode__TransitionId;            // <-- Snapshot id for this transition

        // RELEASE THE CAMERA FROM WALK/FLY BEFORE ANIMATING
        // Exiting walk/fly repositions the camera to its stored orbit vantage
        // point, which would make the move start from somewhere the viewer was
        // never looking.  Preserve the live framing across the release so the
        // transition still begins exactly where the viewer currently stands.
        const targetNavMode   = Na__PresentationMode__Camera__ResolveSceneNavigationMode(scene);
        const previousNavMode = Na__PresentationMode__Camera__ReleaseCameraToOrbit();
        Na__OrbitPivot__Disarm();

        // CAPTURE START STATE FROM LIVE CAMERA
        const startPos     = camera.position.clone();
        const startTarget  = controls ? controls.target.clone() : new THREE.Vector3();
        const startFov     = camera.fov;

        const startQuat    = new THREE.Quaternion().setFromEuler(camera.rotation);

        const endRotation  = new THREE.Euler(values.rotation.x, values.rotation.y, values.rotation.z, camera.rotation.order);
        const endQuat      = new THREE.Quaternion().setFromEuler(endRotation);

        const endPos       = new THREE.Vector3(values.position.x, values.position.y, values.position.z);
        const endTarget    = values.target ? new THREE.Vector3(values.target.x, values.target.y, values.target.z) : startTarget.clone();
        const endFov       = values.fov !== null ? values.fov : startFov;

        const tempQuat     = new THREE.Quaternion();                          // <-- Reused scratch quaternion
        const isFreeLookScene = Na__PresentationMode__Camera__IsFreeLookMode(targetNavMode); // <-- Scene's own rotation is authoritative
        const storeyCutOwned  = Na__PresentationMode__Camera__ApplySceneStoreyCut(scene, false); // <-- Glide into Doll's House cut (or lift out) in step with the flight
        const applyVisibilityBeforeMove = Na__PresentationMode__Camera__ShouldApplyVisibilityBeforeTransition(scene);

        if (!storeyCutOwned && applyVisibilityBeforeMove) {
            Na__PresentationMode__Camera__ApplySceneVisibility(scene);       // <-- Per-scene: switch layers before the move
        }

        // PER-SCENE LIGHTING | Eased with the camera, whichever way the layers go
        // ------------------------------------------------------------
        // A sun that jumps while the old view is still on screen reads as a
        // flicker; turned in step with the flight it reads as the light moving.
        // It runs from wherever the lights stand now (an interrupted flight
        // carries on from mid-turn) to the scene's own lighting, or to the
        // default when the scene has none - which is also what a drawing's
        // approach pose resolves to. The layer-timing flag does not touch it:
        // layers switch before or after the move, the light moves WITH it. With
        // blending off in the app config it cuts here, at the start.
        // @delegate: ../06__Scene__LightingEffects/Na__Scene__PerSceneLighting__.js
        // ------------------------------------------------------------
        const lightFrom  = Na__SceneLighting__GetLive();
        const lightTo    = Na__SceneLighting__ResolveScene(scene);
        const blendLight = Boolean(lightFrom && lightTo)
            && Na__SceneLighting__IsBlendDuringFlight()
            && !Na__SceneLighting__IsSame(lightFrom, lightTo);               // <-- Same light both ends: nothing to ease
        if (!blendLight) Na__SceneLighting__Apply(lightTo, { requestRender : false });  // <-- Cut now (a no-op when already there)

        // BEGIN ACTIVE RENDERING
        Na__PresentationMode__IsTransitioning = true;
        Na__RenderLoop__RequestActiveRender(Na__PresentationMode__RENDER_REASON);

        const startTime    = performance.now();

        // PER-FRAME INTERPOLATION LOOP
        function Na__PresentationMode__Camera__AnimationTick() {
            if (Na__PresentationMode__TransitionId !== myTransitionId) return; // <-- Cancelled - exit silently

            const elapsed  = performance.now() - startTime;
            const rawT     = Math.min(elapsed / durationMs, 1);               // <-- Clamp 0-1
            const t        = easeFn(rawT);                                    // <-- Apply easing

            camera.position.lerpVectors(startPos, endPos, t);

            tempQuat.slerpQuaternions(startQuat, endQuat, t);
            camera.setRotationFromQuaternion(tempQuat);                       // <-- Apply slerped rotation

            const interpFov = startFov + (endFov - startFov) * t;
            camera.fov = interpFov;
            camera.updateProjectionMatrix();                                  // <-- Rebuild projection each frame

            // INTERPOLATE LIGHTING | The same eased t, so the light lands with the camera
            if (blendLight) {
                Na__SceneLighting__Apply(Na__SceneLighting__Blend(lightFrom, lightTo, t), { requestRender : false });  // <-- The flight is already drawing every frame
            }

            if (controls) {
                if (isFreeLookScene) {
                    Na__PresentationMode__Camera__PlaceLookAheadTarget(camera.position, tempQuat, controls.target);
                } else {
                    controls.target.lerpVectors(startTarget, endTarget, t);
                }
                controls.update();                                            // <-- Re-aims at target; the target now agrees with the rotation
            }

            if (rawT < 1) {
                requestAnimationFrame(Na__PresentationMode__Camera__AnimationTick); // <-- Continue loop
            } else {
                camera.position.copy(endPos);
                camera.setRotationFromQuaternion(endQuat);
                camera.fov = endFov;
                camera.updateProjectionMatrix();
                if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                    window.dispatchEvent(new CustomEvent('na-camera-fov-changed'));
                }
                if (blendLight) Na__SceneLighting__Apply(lightTo, { requestRender : false });  // <-- Exactly the scene's lighting

                if (controls) {
                    if (isFreeLookScene) {
                        Na__PresentationMode__Camera__PlaceLookAheadTarget(endPos, endQuat, controls.target);
                    } else {
                        controls.target.copy(endTarget);
                    }
                    controls.update();                                        // <-- Must leave the exact saved rotation intact
                }

                Na__RenderLoop__StopActiveRender(Na__PresentationMode__RENDER_REASON); // <-- Stop continuous rendering
                Na__PresentationMode__IsTransitioning = false;

                if (!storeyCutOwned && !applyVisibilityBeforeMove) {
                    Na__PresentationMode__Camera__ApplySceneVisibility(scene);       // <-- Default: switch layers once the move completes
                }

                Na__PresentationMode__Camera__ApplySceneNavigationMode(targetNavMode, previousNavMode);

                Na__RenderLoop__RequestRender();                              // <-- One final clean frame (reflects new visibility)

                if (onComplete) onComplete();                                 // <-- Notify caller
            }
        }

        requestAnimationFrame(Na__PresentationMode__Camera__AnimationTick);  // <-- Kick off animation
    }
    // ------------------------------------------------------------


    // FUNCTION | Check Whether a Transition Is Currently Running
    // ------------------------------------------------------------
    function Na__PresentationMode__Camera__IsTransitioning() {
        return Na__PresentationMode__IsTransitioning; // <-- Public read-only state check
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Camera Scene Transition API
    // ------------------------------------------------------------
    export {
        Na__PresentationMode__Camera__CaptureCurrentSceneState,
        Na__PresentationMode__Camera__BuildSceneCameraJson,
        Na__PresentationMode__Camera__ApplySceneCameraState,
        Na__PresentationMode__Camera__AnimateToScene,
        Na__PresentationMode__Camera__CancelCurrentTransition,
        Na__PresentationMode__Camera__IsTransitioning,
        Na__PresentationMode__Camera__ResolveSceneNavigationMode      // <-- The mode a scene lands in (the editor's Nav Mode switch)
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
