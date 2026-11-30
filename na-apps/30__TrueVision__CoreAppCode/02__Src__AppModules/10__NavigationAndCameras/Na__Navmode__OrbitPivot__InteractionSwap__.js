// =============================================================================
// TRUEVISION3D - ORBIT PIVOT - EXTERIOR RE-ANCHORING
// =============================================================================
//
// FILE       : Na__Navmode__OrbitPivot__InteractionSwap__.js
// NAMESPACE  : Na__OrbitPivot
// MODULE     : Orbit Pivot Exterior Re-Anchoring
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Keep Walk/Fly-to-Orbit transitions framed on the raycasted
//              surface point right away, then smoothly re-anchor the orbit
//              pivot back onto OrbitHelperCube during exterior rotation drags
// CREATED    : 30-Nov-2026
//
// DESCRIPTION:
// - When returning to Orbit from Walk or Fly, ModeTransition places
//   controls.target directly on the raycasted 3D surface point at screen
//   centre so the camera experiences zero rotation jump on entry and orbits
//   naturally around what is in front of it.
// - Indoors (inside an enclosed room), that local surface target stays active
//   for the whole Orbit session so dragging spins around the room rather than
//   swinging wildly around a distant building centre.
// - Outdoors (outside the building), once the user drags to rotate around the
//   scheme, this module smoothly eases controls.target towards OrbitHelperCube
//   in proportion to the camera's angular travel. Unlike an instant target
//   overwrite on the first pointer pixel, angular easing produces zero view
//   pop on touch while naturally re-centring the orbit on the building as the
//   viewer swings round it.
//
// INTEGRATION:
// - Call Na__OrbitPivot__Initialize({ scene, controls }) once from Index.html.
// - ModeTransition calls Na__OrbitPivot__ArmExteriorReanchor() when leaving
//   Walk or Fly outdoors, and Na__OrbitPivot__Disarm() when indoors.
// - SceneTransition and Reset View call Na__OrbitPivot__Disarm() when applying
//   an authored orbit target.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 0.0.1
// - Initial release for seamless Walk/Fly-to-Orbit exterior pivot recovery.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Core
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Unit Conversion and Project Data Fallback
    // ------------------------------------------------------------
    import { Na__Math__ConvertMmToUnits } from '../04__MathUtils/Na__Math__Units.js';
    import { Na__CfApi__GetLoadedProjectData } from '../80__CloudflareIntegration/Na__CloudflareIntegration__ApiClient__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Re-Anchor Tuning
    // ------------------------------------------------------------
    const Na__OrbitPivot__CONVERGE_PER_RADIAN = 1.8;   // <-- Target blend rate per radian of camera orbit travel (~85% over 60 deg)
    const Na__OrbitPivot__SNAP_THRESHOLD_SQ   = 0.0004; // <-- Snap cleanly once within 20 mm of OrbitHelperCube
    const Na__OrbitPivot__MIN_ANGLE_RAD       = 0.0005; // <-- Ignore sub-pixel float noise
    // ------------------------------------------------------------

    // MODULE VARIABLES | Runtime State
    // ------------------------------------------------------------
    let Na__OrbitPivot__Scene       = null;
    let Na__OrbitPivot__Controls    = null;
    let Na__OrbitPivot__Armed       = false;
    let Na__OrbitPivot__Interacting = false;
    let Na__OrbitPivot__Applying    = false;
    let Na__OrbitPivot__Initialized = false;

    const Na__OrbitPivot__LastOffsetDir = new THREE.Vector3();
    const Na__OrbitPivot__CurrOffsetDir = new THREE.Vector3();
    const Na__OrbitPivot__CachedCubePos = new THREE.Vector3();
    let   Na__OrbitPivot__CachedCubeRef = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Resolve OrbitHelperCube World Centre
// -----------------------------------------------------------------------------

    // FUNCTION | Resolve the Building's Canonical OrbitHelperCube Centre (Units)
    // ------------------------------------------------------------
    function Na__OrbitPivot__ResolveCubePosition(outVec) {
        const target = outVec || new THREE.Vector3();

        if (Na__OrbitPivot__Scene) {
            const cubeObj = Na__OrbitPivot__Scene.getObjectByName('OrbitHelperCube');
            if (cubeObj) {
                if (cubeObj !== Na__OrbitPivot__CachedCubeRef) {
                    const box = new THREE.Box3().setFromObject(cubeObj);
                    if (!box.isEmpty()) {
                        box.getCenter(Na__OrbitPivot__CachedCubePos);
                    } else {
                        cubeObj.getWorldPosition(Na__OrbitPivot__CachedCubePos);
                    }
                    Na__OrbitPivot__CachedCubeRef = cubeObj;
                }
                return target.copy(Na__OrbitPivot__CachedCubePos);
            }
        }

        const projectData = Na__CfApi__GetLoadedProjectData();
        const savedOrbit  = projectData && projectData.OrbitHelperCube__Position;
        if (savedOrbit
            && Number.isFinite(savedOrbit.OrbitHelperCube__Position__PosX)
            && Number.isFinite(savedOrbit.OrbitHelperCube__Position__PosY)
            && Number.isFinite(savedOrbit.OrbitHelperCube__Position__PosZ)) {
            return target.set(
                Na__Math__ConvertMmToUnits(savedOrbit.OrbitHelperCube__Position__PosX),
                Na__Math__ConvertMmToUnits(savedOrbit.OrbitHelperCube__Position__PosY),
                Na__Math__ConvertMmToUnits(savedOrbit.OrbitHelperCube__Position__PosZ)
            );
        }

        return null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | OrbitControls Gesture Listeners
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Capture Initial Camera-to-Target Direction on Gesture Start
    // ------------------------------------------------------------
    function Na__OrbitPivot__OnStart() {
        Na__OrbitPivot__Interacting = true;
        if (!Na__OrbitPivot__Armed || !Na__OrbitPivot__Controls || !Na__OrbitPivot__Controls.object) return;

        Na__OrbitPivot__LastOffsetDir
            .subVectors(Na__OrbitPivot__Controls.object.position, Na__OrbitPivot__Controls.target);
        if (Na__OrbitPivot__LastOffsetDir.lengthSq() > 1e-6) {
            Na__OrbitPivot__LastOffsetDir.normalize();
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Smoothly Ease Target Towards OrbitHelperCube as User Rotates
    // ------------------------------------------------------------
    function Na__OrbitPivot__OnChange() {
        if (!Na__OrbitPivot__Interacting || !Na__OrbitPivot__Armed || Na__OrbitPivot__Applying) return;
        if (!Na__OrbitPivot__Controls || !Na__OrbitPivot__Controls.object) return;

        const cubePos = Na__OrbitPivot__ResolveCubePosition(new THREE.Vector3());
        if (!cubePos) {
            Na__OrbitPivot__Armed = false;
            return;
        }

        const controls = Na__OrbitPivot__Controls;
        const distSq   = controls.target.distanceToSquared(cubePos);
        if (distSq <= Na__OrbitPivot__SNAP_THRESHOLD_SQ) {
            controls.target.copy(cubePos);
            Na__OrbitPivot__Armed = false;
            return;
        }

        Na__OrbitPivot__CurrOffsetDir.subVectors(controls.object.position, controls.target);
        if (Na__OrbitPivot__CurrOffsetDir.lengthSq() <= 1e-6) return;
        Na__OrbitPivot__CurrOffsetDir.normalize();

        const dot = THREE.MathUtils.clamp(Na__OrbitPivot__LastOffsetDir.dot(Na__OrbitPivot__CurrOffsetDir), -1, 1);
        const angleRad = Math.acos(dot);
        Na__OrbitPivot__LastOffsetDir.copy(Na__OrbitPivot__CurrOffsetDir);

        if (angleRad < Na__OrbitPivot__MIN_ANGLE_RAD) return;  // <-- Pure zoom or pan: keep current pivot

        const blend = Math.min(1, 1 - Math.exp(-Na__OrbitPivot__CONVERGE_PER_RADIAN * angleRad));
        controls.target.lerp(cubePos, blend);

        Na__OrbitPivot__Applying = true;
        try {
            controls.update();
            Na__OrbitPivot__LastOffsetDir.subVectors(controls.object.position, controls.target).normalize();
        } finally {
            Na__OrbitPivot__Applying = false;
        }

        if (controls.target.distanceToSquared(cubePos) <= Na__OrbitPivot__SNAP_THRESHOLD_SQ) {
            controls.target.copy(cubePos);
            Na__OrbitPivot__Armed = false;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Mark Gesture End
    // ------------------------------------------------------------
    function Na__OrbitPivot__OnEnd() {
        Na__OrbitPivot__Interacting = false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Initialise Exterior Pivot Re-Anchoring Listeners
    // ------------------------------------------------------------
    function Na__OrbitPivot__Initialize({ scene, controls } = {}) {
        if (scene) Na__OrbitPivot__Scene = scene;
        if (controls) Na__OrbitPivot__Controls = controls;

        if (Na__OrbitPivot__Initialized || !Na__OrbitPivot__Controls) return;
        Na__OrbitPivot__Initialized = true;

        Na__OrbitPivot__Controls.addEventListener('start',  Na__OrbitPivot__OnStart);
        Na__OrbitPivot__Controls.addEventListener('change', Na__OrbitPivot__OnChange);
        Na__OrbitPivot__Controls.addEventListener('end',    Na__OrbitPivot__OnEnd);
    }
    // ------------------------------------------------------------


    // FUNCTION | Arm Smooth Re-Anchoring to OrbitHelperCube (Exterior Only)
    // ------------------------------------------------------------
    function Na__OrbitPivot__ArmExteriorReanchor() {
        Na__OrbitPivot__Armed = true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Disarm Re-Anchoring (Indoors or Authored Scene Target)
    // ------------------------------------------------------------
    function Na__OrbitPivot__Disarm() {
        Na__OrbitPivot__Armed = false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Orbit Pivot Exterior Re-Anchoring API
    // ------------------------------------------------------------
    export {
        Na__OrbitPivot__Initialize,
        Na__OrbitPivot__ResolveCubePosition,
        Na__OrbitPivot__ArmExteriorReanchor,
        Na__OrbitPivot__Disarm
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
