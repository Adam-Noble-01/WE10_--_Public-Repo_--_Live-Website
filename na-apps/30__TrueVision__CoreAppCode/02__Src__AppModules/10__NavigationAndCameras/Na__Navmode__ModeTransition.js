// =============================================================================
// TRUEVISION3D - CAMERA MODE TRANSITION LOGIC
// =============================================================================
//
// FILE       : Na__Navmode__ModeTransition.js
// NAMESPACE  : Na__ModeTransition
// MODULE     : Camera Mode Transition
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Seamless lens-compensated camera transitions between Orbit, Walk,
//              and Fly modes across arbitrary scene lenses and indoor/outdoor spaces
// CREATED    : 27-Feb-2026
//
// DESCRIPTION:
// - Solves spatial and optical continuity when cycling between Orbit, Walk, and
//   Fly across projects and scenes authored with any millimetre lens:
//   1. Raycasts along the active 3D view ray to find the true surface point at
//      screen centre (falling back to OrbitHelperCube depth if aiming at sky).
//   2. Applies bidirectional 3D raycast dolly-zoom:
//      D2 = D1 * tan(alpha1 / 2) / tan(alpha2 / 2)
//      translating along the 3D view ray so the viewed surface keeps the exact
//      same screen size and position across lens changes.
//   3. Clamps backward travel against solid geometry when returning to a
//      narrower Orbit lens indoors, keeping the coupled wider lens that matches
//      the clamped distance so framing never jumps and rooms stay wide.
//   4. Hands off directly between Walk and Fly without routing through Orbit,
//      preserving the original pre-free-look Orbit lens across multi-hop cycles.
//   5. Places Orbit's pivot on the raycasted surface point right away, keeping
//      it local indoors and arming smooth angular re-anchoring to OrbitHelperCube
//      when outdoors.
//
// INTEGRATION:
// - Call Na__ModeTransition__Initialize({ scene, camera, controls, modelRoot })
//   once from Index.html after scene, camera, controls, and modelRoot exist.
// - Called by Na__UiFeature__WalkModeControls.js and Na__UiFeature__FlyModeControls.js.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 27-Feb-2026 - Version 1.0.0
// - Initial implementation extracted per camera-mode-transition-fix plan.
//
// 30-Nov-2026 - Version 1.0.1
// - Replaced fixed cylinder snap and uncompensated lens switches with 3D raycast
//   dolly-zoom, indoor backward wall-clamp, Walk/Fly direct handoff, Walk pitch
//   re-aiming after eye-height change, and indoor/outdoor Orbit pivot selection.
//
// 14-Dec-2026 - Version 1.0.2
// - Enabled firstHitOnly on mode-transition raycaster to leverage MeshBVH
//   raycastFirst acceleration when bounds trees are present.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Core
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Walk Mode System Logic
    // ------------------------------------------------------------
    import {
        Na__WalkMode__Activate,
        Na__WalkMode__Deactivate,
        Na__WalkMode__DeactivateInPlace,
        Na__WalkMode__SetSavedOrbitState,
        Na__WalkMode__SyncFromCamera,
        Na__WalkMode__ClampEntryPitch,
        Na__WalkMode__NudgeCapsuleForward,
        Na__WalkMode__GetSavedOrbitState,
        Na__WalkMode__GetConfig,
        Na__WalkMode__GetFallbackGroundY
    } from './Na__Navmode__WalkMode__SystemLogic.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Fly Mode System Logic
    // ------------------------------------------------------------
    import {
        Na__FlyMode__Activate,
        Na__FlyMode__Deactivate,
        Na__FlyMode__DeactivateInPlace,
        Na__FlyMode__SetSavedOrbitState,
        Na__FlyMode__SyncFromCamera,
        Na__FlyMode__GetSavedOrbitState,
        Na__FlyMode__GetConfig
    } from './Na__Navmode__FlyMode__SystemLogic.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Orbit Pivot Exterior Re-Anchoring
    // ------------------------------------------------------------
    import {
        Na__OrbitPivot__ResolveCubePosition,
        Na__OrbitPivot__ArmExteriorReanchor,
        Na__OrbitPivot__Disarm
    } from './Na__Navmode__OrbitPivot__InteractionSwap__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Unit Conversion
    // ------------------------------------------------------------
    import { Na__Math__ConvertMmToUnits } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Raycast and Dolly-Zoom Bounds (Three.js Units = Metres)
    // ------------------------------------------------------------
    const Na__ModeTransition__MAX_FORWARD_RAY_DIST   = 250.0;  // <-- Max forward focal ray length
    const Na__ModeTransition__DEFAULT_FOCAL_DIST     = 12.0;   // <-- Fallback focal depth when looking at empty sky
    const Na__ModeTransition__MIN_FALLBACK_DIST      = 2.0;    // <-- Min fallback depth when projecting OrbitHelperCube
    const Na__ModeTransition__MAX_FALLBACK_DIST      = 35.0;   // <-- Max fallback depth when projecting OrbitHelperCube
    const Na__ModeTransition__MIN_FORWARD_STANDOFF   = 0.65;   // <-- Closest stand-off from focal surface when widening lens
    const Na__ModeTransition__WALL_CLEARANCE_UNITS   = 0.35;   // <-- Clearance kept in front of back wall when narrowing lens
    const Na__ModeTransition__MAX_BACKWARD_STEP      = 80.0;   // <-- Max open-air backward travel when restoring narrow Orbit lens
    const Na__ModeTransition__MIN_ORBIT_CAMERA_Y     = 0.05;   // <-- Floor guard matching DefaultNavmode minCameraY (0 m)
    const Na__ModeTransition__INDOOR_CEILING_DIST    = 10.0;   // <-- Max upward distance to detect an indoor ceiling
    const Na__ModeTransition__INDOOR_WALL_DIST       = 14.0;   // <-- Max horizontal distance to detect enclosing room walls
    const Na__ModeTransition__INDOOR_MIN_WALL_HITS   = 5;      // <-- Minimum of 8 horizontal rays hitting walls to count as indoors
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Exempt Helper Mesh Tokens
    // ------------------------------------------------------------
    const Na__ModeTransition__EXEMPT_NAME_TOKENS = [
        'Dev__DefaultCube',
        'OrbitHelperCube',
        'Linetype__'
    ];
    // ------------------------------------------------------------

    // MODULE VARIABLES | Runtime References and Handoff State
    // ------------------------------------------------------------
    let Na__ModeTransition__Scene                    = null;
    let Na__ModeTransition__Camera                   = null;
    let Na__ModeTransition__Controls                 = null;
    let Na__ModeTransition__ModelRoot                = null;
    let Na__ModeTransition__PendingHandoffOrbitState = null;

    const Na__ModeTransition__Raycaster              = new THREE.Raycaster();
    Na__ModeTransition__Raycaster.firstHitOnly       = true;
    Na__ModeTransition__Raycaster.layers.enable(1);
    const Na__ModeTransition__UpVector               = new THREE.Vector3(0, 1, 0);
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialisation and Mesh Collection
// -----------------------------------------------------------------------------

    // FUNCTION | Initialise Mode Transition Scene References
    // ------------------------------------------------------------
    function Na__ModeTransition__Initialize({ scene, camera, controls, modelRoot } = {}) {
        if (scene)     Na__ModeTransition__Scene     = scene;
        if (camera)    Na__ModeTransition__Camera    = camera;
        if (controls)  Na__ModeTransition__Controls  = controls;
        if (modelRoot) Na__ModeTransition__ModelRoot = modelRoot;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Test Ancestor Chain for Linework or Exempt Helpers
    // ------------------------------------------------------------
    function Na__ModeTransition__IsExcludedNode(object) {
        let node = object;
        while (node) {
            if (node.userData && node.userData.Na__ModelType === 'linework') return true;
            if (typeof node.name === 'string' && node.name.length > 0) {
                for (let i = 0; i < Na__ModeTransition__EXEMPT_NAME_TOKENS.length; i++) {
                    if (node.name.includes(Na__ModeTransition__EXEMPT_NAME_TOKENS[i])) return true;
                }
            }
            node = node.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Collect Visible Solid Architectural Meshes for Raycasting
    // ------------------------------------------------------------
    function Na__ModeTransition__CollectRaycastMeshes() {
        const root = Na__ModeTransition__ModelRoot || Na__ModeTransition__Scene;
        const meshes = [];
        if (!root || typeof root.traverseVisible !== 'function') return meshes;

        root.traverseVisible((child) => {
            if (!child.isMesh) return;
            if (child.isLine2 || child.isLineSegments2) return;
            const mat = child.material;
            if (Array.isArray(mat)) {
                if (mat.every((m) => m && m.visible === false)) return;
            } else if (mat && mat.visible === false) {
                return;
            }
            if (Na__ModeTransition__IsExcludedNode(child)) return;
            meshes.push(child);
        });

        return meshes;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | 3D Raycast Focal Point, Dolly-Zoom Maths and Indoor Detection
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Resolve Screen-Centre 3D Focal Point and Distance
    // ------------------------------------------------------------
    function Na__ModeTransition__ResolveFocalDistance(cameraPos, lookDir, orbitControls, meshes, fallbackPoint = null) {
        if (meshes && meshes.length > 0) {
            Na__ModeTransition__Raycaster.camera = Na__ModeTransition__Camera;
            Na__ModeTransition__Raycaster.set(cameraPos, lookDir);
            Na__ModeTransition__Raycaster.near = 0.05;
            Na__ModeTransition__Raycaster.far  = Na__ModeTransition__MAX_FORWARD_RAY_DIST;

            const hits = Na__ModeTransition__Raycaster.intersectObjects(meshes, false);
            if (hits.length > 0 && hits[0].distance > 0.1) {
                return hits[0].distance;
            }
        }

        if (fallbackPoint && fallbackPoint.isVector3) {
            const toSaved = new THREE.Vector3().subVectors(fallbackPoint, cameraPos);
            const projSaved = toSaved.dot(lookDir);
            if (projSaved > 0.25) {
                return projSaved;
            }
        }

        // Sky or empty-space fallback: project canonical building pivot onto forward ray
        const refTarget = Na__OrbitPivot__ResolveCubePosition(new THREE.Vector3())
            || (orbitControls && orbitControls.target ? orbitControls.target : null);

        if (refTarget) {
            const toRef = new THREE.Vector3().subVectors(refTarget, cameraPos);
            const projected = toRef.dot(lookDir);
            if (projected > 0.5) {
                return THREE.MathUtils.clamp(
                    projected,
                    Na__ModeTransition__MIN_FALLBACK_DIST,
                    Na__ModeTransition__MAX_FALLBACK_DIST
                );
            }
            const directDist = toRef.length();
            if (directDist > 0.5) {
                return THREE.MathUtils.clamp(
                    directDist,
                    Na__ModeTransition__MIN_FALLBACK_DIST,
                    Na__ModeTransition__MAX_FALLBACK_DIST
                );
            }
        }

        return Na__ModeTransition__DEFAULT_FOCAL_DIST;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Measure Distance to Closest Solid Surface Behind Camera
    // ------------------------------------------------------------
    function Na__ModeTransition__MeasureBackwardWallDist(cameraPos, lookDir, maxBackDist, meshes) {
        if (!meshes || meshes.length === 0 || maxBackDist <= 0) return null;

        const backDir = lookDir.clone().negate();
        Na__ModeTransition__Raycaster.camera = Na__ModeTransition__Camera;
        Na__ModeTransition__Raycaster.set(cameraPos, backDir);
        Na__ModeTransition__Raycaster.near = 0.02;
        Na__ModeTransition__Raycaster.far  = maxBackDist + Na__ModeTransition__WALL_CLEARANCE_UNITS + 0.25;

        const hits = Na__ModeTransition__Raycaster.intersectObjects(meshes, false);
        return hits.length > 0 ? hits[0].distance : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Pure Bidirectional 3D Dolly-Zoom Solver With Backward Wall-Clamp
    // ------------------------------------------------------------
    function Na__ModeTransition__ComputeDollyZoomPose({
        cameraPos,
        lookDir,
        fromFovDeg,
        toFovDeg,
        focalDistance,
        backwardWallDist = null,
        wallClearance    = Na__ModeTransition__WALL_CLEARANCE_UNITS,
        maxBackwardStep  = Na__ModeTransition__MAX_BACKWARD_STEP,
        minForwardDist   = Na__ModeTransition__MIN_FORWARD_STANDOFF,
        enforceFloorGuard = false,
        minCameraY       = Na__ModeTransition__MIN_ORBIT_CAMERA_Y
    }) {
        const safeDist   = (Number.isFinite(focalDistance) && focalDistance > 0.1)
            ? focalDistance
            : Na__ModeTransition__DEFAULT_FOCAL_DIST;
        const focalPoint = cameraPos.clone().addScaledVector(lookDir, safeDist);

        if (!Number.isFinite(fromFovDeg) || !Number.isFinite(toFovDeg)
            || fromFovDeg <= 1 || toFovDeg <= 1
            || Math.abs(fromFovDeg - toFovDeg) < 1e-4) {
            return {
                position    : cameraPos.clone(),
                fovDeg      : Number.isFinite(toFovDeg) && toFovDeg > 1 ? toFovDeg : fromFovDeg,
                focalPoint  : focalPoint,
                newDistance : safeDist,
                clamped     : false
            };
        }

        const tanFrom       = Math.tan(THREE.MathUtils.degToRad(fromFovDeg * 0.5));
        const tanTo         = Math.tan(THREE.MathUtils.degToRad(toFovDeg   * 0.5));
        const idealDistance = safeDist * (tanFrom / tanTo);

        let newDistance = idealDistance;
        let wasClamped  = false;

        if (idealDistance < safeDist) {
            // Widening lens (for example 33 mm Orbit to 20 mm Walk/Fly): move forward along look ray
            const minAllowed = Math.min(minForwardDist, safeDist * 0.5);
            newDistance = Math.max(minAllowed, idealDistance);
            wasClamped  = Math.abs(newDistance - idealDistance) > 1e-5;
        } else if (idealDistance > safeDist) {
            // Narrowing lens (for example 20 mm Walk/Fly to 33 mm Orbit): back up with wall and floor clamp
            const desiredBack = idealDistance - safeDist;
            let allowedBack   = Math.min(desiredBack, maxBackwardStep);

            if (Number.isFinite(backwardWallDist)) {
                allowedBack = Math.min(allowedBack, Math.max(0, backwardWallDist - wallClearance));
            }

            if (enforceFloorGuard && cameraPos.y >= minCameraY && lookDir.y > 1e-4) {
                const maxBackToFloor = (cameraPos.y - minCameraY) / lookDir.y;
                allowedBack = Math.min(allowedBack, Math.max(0, maxBackToFloor));
            }

            newDistance = safeDist + allowedBack;
            wasClamped  = Math.abs(newDistance - idealDistance) > 1e-5;
        }

        const newPosition = focalPoint.clone().addScaledVector(lookDir, -newDistance);

        let finalFovDeg = toFovDeg;
        if (wasClamped && newDistance > 1e-4) {
            const tanFinal = (safeDist * tanFrom) / newDistance;
            finalFovDeg = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(tanFinal)), 10, 120);
        }

        return {
            position    : newPosition,
            fovDeg      : finalFovDeg,
            focalPoint  : focalPoint,
            newDistance : newDistance,
            clamped     : wasClamped
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Detect Whether a World Position Lies Inside an Enclosed Room
    // ------------------------------------------------------------
    function Na__ModeTransition__IsCameraIndoors(worldPos, explicitMeshes) {
        const meshes = explicitMeshes || Na__ModeTransition__CollectRaycastMeshes();
        if (!meshes || meshes.length === 0) return false;

        // 1. Must have a ceiling or soffit overhead within INDOOR_CEILING_DIST
        Na__ModeTransition__Raycaster.camera = Na__ModeTransition__Camera;
        Na__ModeTransition__Raycaster.set(worldPos, Na__ModeTransition__UpVector);
        Na__ModeTransition__Raycaster.near = 0.05;
        Na__ModeTransition__Raycaster.far  = Na__ModeTransition__INDOOR_CEILING_DIST;

        const ceilingHits = Na__ModeTransition__Raycaster.intersectObjects(meshes, false);
        if (ceilingHits.length === 0) return false;

        // 2. Probe 8 horizontal azimuths to distinguish an enclosed room from an open porch
        const horizDir = new THREE.Vector3();
        let wallHitCount = 0;

        for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI) / 4;
            horizDir.set(Math.cos(angle), 0, Math.sin(angle));
            Na__ModeTransition__Raycaster.set(worldPos, horizDir);
            Na__ModeTransition__Raycaster.near = 0.05;
            Na__ModeTransition__Raycaster.far  = Na__ModeTransition__INDOOR_WALL_DIST;

            if (Na__ModeTransition__Raycaster.intersectObjects(meshes, false).length > 0) {
                wallHitCount++;
            }
        }

        return wallHitCount >= Na__ModeTransition__INDOOR_MIN_WALL_HITS;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Snapshot Current Orbit Camera State Before Pre-Dolly
    // ------------------------------------------------------------
    function Na__ModeTransition__SnapshotOrbitState(camera, orbitControls) {
        return {
            cameraPosition   : camera.position.clone(),
            cameraQuaternion : camera.quaternion.clone(),
            cameraFov        : camera.fov,
            orbitTarget      : (orbitControls && orbitControls.target)
                ? orbitControls.target.clone()
                : new THREE.Vector3()
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Orbit / Fly -> Walk Transition
// -----------------------------------------------------------------------------

    // FUNCTION | Transition From Orbit (or Fly Handoff) Into Walk Mode
    // ------------------------------------------------------------
    function Na__ModeTransition__OrbitToWalk(orbitControls, maxEntryPitchDeg, entryForwardNudgeMm, options = {}) {
        const camera = Na__ModeTransition__Camera || (orbitControls && orbitControls.object) || null;
        Na__OrbitPivot__Disarm();

        if (options && options.preservePose === true && camera) {
            Na__ModeTransition__PendingHandoffOrbitState = null;
            const authoredPos  = camera.position.clone();
            const authoredQuat = camera.quaternion.clone();
            const authoredFov  = camera.fov;
            const savedOrbit   = Na__ModeTransition__SnapshotOrbitState(camera, orbitControls);

            const activatedPose = Na__WalkMode__Activate(orbitControls);
            if (!activatedPose) return false;

            camera.position.copy(authoredPos);
            camera.quaternion.copy(authoredQuat);
            Na__WalkMode__SyncFromCamera({ fovDeg: authoredFov, keepEyeHeight: false });
            Na__WalkMode__SetSavedOrbitState(savedOrbit);
            return true;
        }

        const isFromFly     = (options && options.fromMode === 'fly') || Boolean(Na__ModeTransition__PendingHandoffOrbitState);
        const handoffState  = (options && options.savedOrbitState) || Na__ModeTransition__PendingHandoffOrbitState;
        Na__ModeTransition__PendingHandoffOrbitState = null;

        if (!camera) {
            const activatedFallback = Na__WalkMode__Activate(orbitControls);
            if (activatedFallback && Number.isFinite(maxEntryPitchDeg)) {
                Na__WalkMode__ClampEntryPitch(maxEntryPitchDeg * (Math.PI / 180));
            }
            return activatedFallback;
        }

        const savedOrbit = (isFromFly && handoffState)
            ? handoffState
            : Na__ModeTransition__SnapshotOrbitState(camera, orbitControls);

        const walkConfig   = Na__WalkMode__GetConfig();
        const targetWalkFov = (walkConfig && Number.isFinite(walkConfig.horizontalFovDeg))
            ? walkConfig.horizontalFovDeg
            : camera.fov;

        const startPos  = camera.position.clone();
        const startFov  = camera.fov;
        const lookDir   = new THREE.Vector3();
        camera.getWorldDirection(lookDir);

        const meshes        = Na__ModeTransition__CollectRaycastMeshes();
        const focalDistance = Na__ModeTransition__ResolveFocalDistance(
            startPos,
            lookDir,
            orbitControls,
            meshes,
            savedOrbit.focalPoint || null
        );
        const needBackCheck = targetWalkFov < startFov;
        const backWallDist  = needBackCheck
            ? Na__ModeTransition__MeasureBackwardWallDist(startPos, lookDir, Na__ModeTransition__MAX_BACKWARD_STEP, meshes)
            : null;

        const dolly = Na__ModeTransition__ComputeDollyZoomPose({
            cameraPos        : startPos,
            lookDir          : lookDir,
            fromFovDeg       : startFov,
            toFovDeg         : targetWalkFov,
            focalDistance    : focalDistance,
            backwardWallDist : backWallDist
        });

        // Pre-position camera at the dolly-compensated point before Walk snaps to ground
        camera.position.copy(dolly.position);

        const activated = Na__WalkMode__Activate(orbitControls);
        if (!activated) {
            camera.position.copy(startPos);
            return false;
        }

        // Avoid stranding the walker on a pitched roof when entering from high exterior Orbit/Fly
        const eyeHeightUnits = Na__Math__ConvertMmToUnits((walkConfig && walkConfig.eyeHeightMm) || 1550);
        const fallbackGround = Na__WalkMode__GetFallbackGroundY();
        const highAboveGround = dolly.position.y > (fallbackGround + 4.5);
        if (highAboveGround && !Na__ModeTransition__IsCameraIndoors(dolly.position, meshes)) {
            Na__WalkMode__SyncFromCamera({
                fovDeg     : dolly.fovDeg,
                probeFootY : fallbackGround + 2.2
            });
        } else if (Math.abs(dolly.fovDeg - camera.fov) > 1e-4) {
            Na__WalkMode__SyncFromCamera({ fovDeg: dolly.fovDeg, keepEyeHeight: true });
        }

        // Preserve original pre-free-look Orbit state across mode cycles
        if (!savedOrbit.focalPoint && dolly.focalPoint) {
            savedOrbit.focalPoint = dolly.focalPoint.clone();
        }
        Na__WalkMode__SetSavedOrbitState(savedOrbit);

        // Re-aim vertical pitch at the focal point when ground-snap changed eye height,
        // keeping horizontal yaw completely untouched so the camera never twists sideways
        const eyeDropY   = dolly.position.y - camera.position.y;
        const toFocalX   = dolly.focalPoint.x - camera.position.x;
        const toFocalZ   = dolly.focalPoint.z - camera.position.z;
        const horizDist  = Math.hypot(toFocalX, toFocalZ);

        if (Math.abs(eyeDropY) > 0.08 && horizDist > 0.35) {
            const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
            euler.x = Math.atan2(dolly.focalPoint.y - camera.position.y, horizDist);
            camera.quaternion.setFromEuler(euler);
            Na__WalkMode__SyncFromCamera({ keepEyeHeight: true });
        }

        if (Number.isFinite(maxEntryPitchDeg)) {
            const maxEntryPitchRad = maxEntryPitchDeg * (Math.PI / 180);
            Na__WalkMode__ClampEntryPitch(maxEntryPitchRad);
        }

        if (!isFromFly && Number.isFinite(entryForwardNudgeMm) && entryForwardNudgeMm > 0) {
            Na__WalkMode__NudgeCapsuleForward(Na__Math__ConvertMmToUnits(entryForwardNudgeMm));
        }

        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Walk -> Orbit (or Walk -> Fly Handoff) Transition
// -----------------------------------------------------------------------------

    // FUNCTION | Transition From Walk Mode Back to Orbit (or In-Place Handoff)
    // ------------------------------------------------------------
    function Na__ModeTransition__WalkToOrbit(camera, orbitControls, options = {}) {
        if (options && options.handoff === true) {
            Na__ModeTransition__PendingHandoffOrbitState = Na__WalkMode__DeactivateInPlace();
            return true;
        }
        if (options && options.inPlaceOrbit === true) {
            Na__ModeTransition__PendingHandoffOrbitState = null;
            const currentPos = camera ? camera.position.clone() : null;
            const currentFov = camera ? camera.fov : undefined;
            const lookDir    = new THREE.Vector3(0, 0, -1);
            if (camera) camera.getWorldDirection(lookDir);
            const inPlaceTarget = currentPos ? currentPos.clone().addScaledVector(lookDir, 5.0) : null;
            Na__OrbitPivot__Disarm();
            return Na__WalkMode__Deactivate(orbitControls, currentPos, currentFov, inPlaceTarget);
        }

        Na__ModeTransition__PendingHandoffOrbitState = null;

        const savedState = Na__WalkMode__GetSavedOrbitState();
        const cam = camera || Na__ModeTransition__Camera || (orbitControls && orbitControls.object) || null;
        if (!savedState || !cam) {
            return Na__WalkMode__Deactivate(orbitControls);
        }

        return Na__ModeTransition__ReturnFreeLookToOrbit(
            cam,
            orbitControls,
            savedState,
            Na__WalkMode__Deactivate
        );
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Orbit / Walk -> Fly Transition
// -----------------------------------------------------------------------------

    // FUNCTION | Transition From Orbit (or Walk Handoff) Into Fly Mode
    // ------------------------------------------------------------
    function Na__ModeTransition__OrbitToFly(orbitControls, options = {}) {
        const camera = Na__ModeTransition__Camera || (orbitControls && orbitControls.object) || null;
        Na__OrbitPivot__Disarm();

        if (options && options.preservePose === true && camera) {
            Na__ModeTransition__PendingHandoffOrbitState = null;
            const authoredPos  = camera.position.clone();
            const authoredQuat = camera.quaternion.clone();
            const authoredFov  = camera.fov;
            const savedOrbit   = Na__ModeTransition__SnapshotOrbitState(camera, orbitControls);

            const activatedPose = Na__FlyMode__Activate(orbitControls);
            if (!activatedPose) return false;

            camera.position.copy(authoredPos);
            camera.quaternion.copy(authoredQuat);
            Na__FlyMode__SyncFromCamera({ fovDeg: authoredFov });
            Na__FlyMode__SetSavedOrbitState(savedOrbit);
            return true;
        }

        const isFromWalk   = (options && options.fromMode === 'walk') || Boolean(Na__ModeTransition__PendingHandoffOrbitState);
        const handoffState = (options && options.savedOrbitState) || Na__ModeTransition__PendingHandoffOrbitState;
        Na__ModeTransition__PendingHandoffOrbitState = null;

        if (!camera) {
            return Na__FlyMode__Activate(orbitControls);
        }

        const savedOrbit = (isFromWalk && handoffState)
            ? handoffState
            : Na__ModeTransition__SnapshotOrbitState(camera, orbitControls);

        const flyConfig    = Na__FlyMode__GetConfig();
        const targetFlyFov = (flyConfig && Number.isFinite(flyConfig.horizontalFovDeg))
            ? flyConfig.horizontalFovDeg
            : camera.fov;

        const startPos  = camera.position.clone();
        const startFov  = camera.fov;
        const lookDir   = new THREE.Vector3();
        camera.getWorldDirection(lookDir);

        const meshes        = Na__ModeTransition__CollectRaycastMeshes();
        const focalDistance = Na__ModeTransition__ResolveFocalDistance(
            startPos,
            lookDir,
            orbitControls,
            meshes,
            savedOrbit.focalPoint || null
        );
        const needBackCheck = targetFlyFov < startFov;
        const backWallDist  = needBackCheck
            ? Na__ModeTransition__MeasureBackwardWallDist(startPos, lookDir, Na__ModeTransition__MAX_BACKWARD_STEP, meshes)
            : null;

        const dolly = Na__ModeTransition__ComputeDollyZoomPose({
            cameraPos        : startPos,
            lookDir          : lookDir,
            fromFovDeg       : startFov,
            toFovDeg         : targetFlyFov,
            focalDistance    : focalDistance,
            backwardWallDist : backWallDist
        });

        camera.position.copy(dolly.position);

        const activated = Na__FlyMode__Activate(orbitControls);
        if (!activated) {
            camera.position.copy(startPos);
            return false;
        }

        if (!savedOrbit.focalPoint && dolly.focalPoint) {
            savedOrbit.focalPoint = dolly.focalPoint.clone();
        }
        Na__FlyMode__SetSavedOrbitState(savedOrbit);
        if (Math.abs(dolly.fovDeg - camera.fov) > 1e-4) {
            Na__FlyMode__SyncFromCamera({ fovDeg: dolly.fovDeg });
        }

        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Fly -> Orbit (or Fly -> Walk Handoff) Transition
// -----------------------------------------------------------------------------

    // FUNCTION | Transition From Fly Mode Back to Orbit (or In-Place Handoff)
    // ------------------------------------------------------------
    function Na__ModeTransition__FlyToOrbit(camera, orbitControls, options = {}) {
        if (options && options.handoff === true) {
            Na__ModeTransition__PendingHandoffOrbitState = Na__FlyMode__DeactivateInPlace();
            return true;
        }
        if (options && options.inPlaceOrbit === true) {
            Na__ModeTransition__PendingHandoffOrbitState = null;
            const currentPos = camera ? camera.position.clone() : null;
            const currentFov = camera ? camera.fov : undefined;
            const lookDir    = new THREE.Vector3(0, 0, -1);
            if (camera) camera.getWorldDirection(lookDir);
            const inPlaceTarget = currentPos ? currentPos.clone().addScaledVector(lookDir, 5.0) : null;
            Na__OrbitPivot__Disarm();
            return Na__FlyMode__Deactivate(orbitControls, currentPos, currentFov, inPlaceTarget);
        }

        Na__ModeTransition__PendingHandoffOrbitState = null;

        const savedState = Na__FlyMode__GetSavedOrbitState();
        const cam = camera || Na__ModeTransition__Camera || (orbitControls && orbitControls.object) || null;
        if (!savedState || !cam) {
            return Na__FlyMode__Deactivate(orbitControls);
        }

        return Na__ModeTransition__ReturnFreeLookToOrbit(
            cam,
            orbitControls,
            savedState,
            Na__FlyMode__Deactivate
        );
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Shared Walk/Fly -> Orbit Inverse Dolly-Zoom + Pivot Placement
    // ------------------------------------------------------------
    function Na__ModeTransition__ReturnFreeLookToOrbit(camera, orbitControls, savedState, deactivateFn) {
        const startPos       = camera.position.clone();
        const startFov       = camera.fov;
        const targetOrbitFov = (Number.isFinite(savedState.cameraFov) && savedState.cameraFov > 1)
            ? savedState.cameraFov
            : startFov;

        const lookDir = new THREE.Vector3();
        camera.getWorldDirection(lookDir);

        const meshes        = Na__ModeTransition__CollectRaycastMeshes();
        const focalDistance = Na__ModeTransition__ResolveFocalDistance(
            startPos,
            lookDir,
            orbitControls,
            meshes,
            savedState.focalPoint || null
        );
        const backWallDist  = (targetOrbitFov < startFov)
            ? Na__ModeTransition__MeasureBackwardWallDist(startPos, lookDir, Na__ModeTransition__MAX_BACKWARD_STEP, meshes)
            : null;

        const dolly = Na__ModeTransition__ComputeDollyZoomPose({
            cameraPos         : startPos,
            lookDir           : lookDir,
            fromFovDeg        : startFov,
            toFovDeg          : targetOrbitFov,
            focalDistance     : focalDistance,
            backwardWallDist  : backWallDist,
            enforceFloorGuard : true
        });

        // Place controls.target on the raycasted surface point along lookDir, clamped to
        // OrbitControls distance bounds so orbitControls.update() causes zero pose jump
        const minDist = (orbitControls && Number.isFinite(orbitControls.minDistance) && orbitControls.minDistance > 0)
            ? orbitControls.minDistance
            : 0.2;
        const maxDist = (orbitControls && Number.isFinite(orbitControls.maxDistance) && orbitControls.maxDistance > minDist)
            ? orbitControls.maxDistance
            : 45.0;
        const targetDist     = THREE.MathUtils.clamp(dolly.newDistance, minDist, maxDist);
        const overrideTarget = dolly.position.clone().addScaledVector(lookDir, targetDist);

        const deactivated = deactivateFn(orbitControls, dolly.position, dolly.fovDeg, overrideTarget);

        // Indoors: keep local room pivot; Outdoors: smoothly ease back to OrbitHelperCube on orbit drag
        if (Na__ModeTransition__IsCameraIndoors(dolly.position, meshes)) {
            Na__OrbitPivot__Disarm();
        } else {
            Na__OrbitPivot__ArmExteriorReanchor();
        }

        return deactivated;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Mode Transition API
    // ------------------------------------------------------------
    export {
        Na__ModeTransition__Initialize,
        Na__ModeTransition__OrbitToWalk,
        Na__ModeTransition__WalkToOrbit,
        Na__ModeTransition__OrbitToFly,
        Na__ModeTransition__FlyToOrbit,
        Na__ModeTransition__ComputeDollyZoomPose,
        Na__ModeTransition__IsCameraIndoors
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
