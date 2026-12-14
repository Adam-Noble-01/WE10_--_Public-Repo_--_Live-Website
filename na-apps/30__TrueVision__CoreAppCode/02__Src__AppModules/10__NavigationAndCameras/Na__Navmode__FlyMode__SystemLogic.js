// =============================================================================
// TRUEVISION3D - FLY MODE NAVIGATION SYSTEM LOGIC
// =============================================================================
//
// FILE       : Na__Navmode__FlyMode__SystemLogic.js
// NAMESPACE  : TrueVision3D
// MODULE     : Fly Mode Navigation - System Logic
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Free-flying first-person camera. No gravity, no collision.
// CREATED    : 25-May-2026
//
// DESCRIPTION:
// - Provides a free-flying navigation mode for fast architectural review.
// - Camera moves directly in 3D space along the look direction (no capsule, no ground).
// - WASD / Arrow keys handle horizontal motion (forward/back/strafe).
// - Q/E (and Space/Ctrl alternatives) handle vertical motion (up/down).
// - Mouse handles yaw + pitch via Pointer Lock; arrow keys may optionally rotate when
//   Pointer Lock is unavailable (handled by the DesktopControls module).
// - Movement values are exponentially smoothed (configurable damping) so motion feels
//   like a stabilised drone rather than a snapping camera, while still allowing instant
//   stops by simply releasing the key.
// - Door proximity opening shares the existing Na__DoorProximity__ system so doors
//   animate naturally as the user flies past them, matching walk mode behaviour.
// - Completely separate from Orbit Mode and Walk Mode with its own state machine.
//
// INTEGRATION:
// - Call Na__FlyMode__Initialize() after scene and camera are ready.
// - Call Na__FlyMode__Update(deltaMs) every frame in the render loop while active.
// - Toggle with Na__FlyMode__Activate() / Na__FlyMode__Deactivate().
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 25-May-2026 - Version 1.0.0
// - Initial implementation of free-flight navigation system.
//
// 30-Nov-2026 - Version 1.0.1
// - Added in-place deactivation, saved-orbit-state inheritance, camera pose
//   sync, optional target/FOV overrides on Deactivate, and lens UI sync events.
//
// 14-Dec-2026 - Version 1.1.0
// - Added asymmetric soft-start acceleration and crisp braking so brief indoor
//   directional taps nudge gently without leaping, and reduced default fly and
//   keyboard rotation speeds by 20% for smoother touring.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Core
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------


    // MODULE IMPORTS | Unit Conversion
    // ------------------------------------------------------------
    import { Na__Math__ConvertMmToUnits } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants (Defaults - Overridden by AppConfig)
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Fly Mode Default Configuration (Millimetres + Scalars)
    // ------------------------------------------------------------
    let Na__FlyMode__Config__HorizontalFovDeg                = 60;          // <-- Fly mode camera FOV (degrees)
    let Na__FlyMode__Config__MovementSpeedMmPerSec           = 4000;        // <-- Horizontal fly speed (mm/sec, 20% slower touring)
    let Na__FlyMode__Config__VerticalSpeedMmPerSec           = 3200;        // <-- Vertical fly speed (mm/sec, 20% slower touring)
    let Na__FlyMode__Config__BoostMultiplier                 = 3.0;         // <-- Boost (Shift) speed multiplier
    let Na__FlyMode__Config__SlowMultiplier                  = 0.25;        // <-- Slow (Alt) speed multiplier
    let Na__FlyMode__Config__MouseSensitivity                = 0.0018;      // <-- Mouse look sensitivity (radians/pixel)
    let Na__FlyMode__Config__KeyboardRotateRadPerSec         = 1.12;        // <-- Keyboard rotation speed (radians/sec, 20% slower)
    let Na__FlyMode__Config__AccelerationFactor              = 3.5;         // <-- Gentle ramp-up rate for fine indoor taps
    let Na__FlyMode__Config__MovementDampingFactor           = 14.0;        // <-- Crisp braking rate when input is released
    let Na__FlyMode__Config__DoorProximityThresholdMm        = 3000;        // <-- Door proximity trigger distance (mm)
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Converted Units (Populated on Initialize)
    // ------------------------------------------------------------
    let Na__FlyMode__Units__MovementSpeedPerSec              = 0;           // <-- Horizontal speed in units/sec
    let Na__FlyMode__Units__VerticalSpeedPerSec              = 0;           // <-- Vertical speed in units/sec
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Pitch Clamp (~85deg) and Throttle Response Constants
    // ------------------------------------------------------------
    const Na__FlyMode__PITCH_CLAMP_RAD                       = 1.483;       // <-- ~85 degrees (prevents gimbal flip)
    const Na__FlyMode__VELOCITY_EPSILON                      = 1e-6;        // <-- Threshold to treat active throttle as zero
    const Na__FlyMode__STOP_EPSILON                          = 1e-3;        // <-- Residual cut-off on release so stillness settles promptly
    const Na__FlyMode__THROTTLE_MIN_SLOPE                    = 0.20;        // <-- Initial quadratic throttle slope for micro-nudges
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State Variables
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Core References
    // ------------------------------------------------------------
    let Na__FlyMode__Scene                                   = null;        // <-- Three.js scene reference
    let Na__FlyMode__Camera                                  = null;        // <-- Three.js camera reference
    let Na__FlyMode__RendererDomElement                      = null;        // <-- Canvas DOM element
    let Na__FlyMode__Initialized                             = false;       // <-- Module initialization flag
    let Na__FlyMode__Active                                  = false;       // <-- Fly mode currently active
    // ------------------------------------------------------------


    // MODULE VARIABLES | Camera Rotation State (Source of Truth for Orientation)
    // ------------------------------------------------------------
    let Na__FlyMode__CameraYaw                               = 0;           // <-- Horizontal rotation (radians)
    let Na__FlyMode__CameraPitch                             = 0;           // <-- Vertical rotation (radians)
    // ------------------------------------------------------------


    // MODULE VARIABLES | Smoothed Velocity (For Drone-Like Glide)
    // ------------------------------------------------------------
    let Na__FlyMode__SmoothedForwardInput                    = 0;           // <-- Eased forward input [-1, 1]
    let Na__FlyMode__SmoothedStrafeInput                     = 0;           // <-- Eased strafe input [-1, 1]
    let Na__FlyMode__SmoothedVerticalInput                   = 0;           // <-- Eased vertical input [-1, 1]
    // ------------------------------------------------------------


    // MODULE VARIABLES | Saved Pre-Fly State (Restored on Deactivate)
    // ------------------------------------------------------------
    const Na__FlyMode__SavedOrbitState                       = {
        cameraPosition   : new THREE.Vector3(),                             // <-- Camera position before fly mode
        cameraQuaternion : new THREE.Quaternion(),                          // <-- Camera quaternion before fly mode
        cameraFov        : 45,                                              // <-- Camera FOV before fly mode
        orbitTarget      : new THREE.Vector3(),                             // <-- Orbit target before fly mode
        focalPoint       : null                                             // <-- Optional 3D focal point used on entry
    };
    // ------------------------------------------------------------


    // MODULE VARIABLES | Input State (Set by Desktop/Touch Controls)
    // ------------------------------------------------------------
    let Na__FlyMode__InputForward                            = 0;           // <-- Forward/backward input [-1, 1]
    let Na__FlyMode__InputStrafe                             = 0;           // <-- Left/right strafe input [-1, 1]
    let Na__FlyMode__InputVertical                           = 0;           // <-- Up/down input [-1, 1]
    let Na__FlyMode__InputBoost                              = false;       // <-- Boost modifier active (Shift)
    let Na__FlyMode__InputSlow                               = false;       // <-- Slow modifier active (Alt)
    let Na__FlyMode__InputYawDelta                           = 0;           // <-- Mouse/touch yaw delta (per frame)
    let Na__FlyMode__InputPitchDelta                         = 0;           // <-- Mouse/touch pitch delta (per frame)
    let Na__FlyMode__InputKeyboardYawRate                    = 0;           // <-- Keyboard yaw rate (radians/sec, -1..1 sign)
    let Na__FlyMode__InputKeyboardPitchRate                  = 0;           // <-- Keyboard pitch rate (radians/sec, -1..1 sign)
    // ------------------------------------------------------------


    // MODULE VARIABLES | Reusable Scratch Vectors (Avoid Per-Frame Allocation)
    // ------------------------------------------------------------
    const Na__FlyMode__Scratch__Forward                      = new THREE.Vector3();         // <-- Reusable forward vector
    const Na__FlyMode__Scratch__Right                        = new THREE.Vector3();         // <-- Reusable right vector
    const Na__FlyMode__Scratch__UpAxis                       = new THREE.Vector3(0, 1, 0);  // <-- World-up reference axis
    const Na__FlyMode__Scratch__Euler                        = new THREE.Euler();           // <-- Reusable Euler for camera quaternion
    const Na__FlyMode__Scratch__MoveDelta                    = new THREE.Vector3();         // <-- Reusable per-frame move accumulator
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Configuration and Initialization
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Notify Camera Lens UI of Live FOV Update
    // ------------------------------------------------------------
    function Na__FlyMode__NotifyFovChanged() {
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('na-camera-fov-changed'));
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Override Fly Mode FOV (Per-Project Dev Setting)
    // ------------------------------------------------------------
    // Applied next time Fly mode activates. If Fly mode is already active the
    // live camera FOV is updated immediately so the dev sees the change at once.
    // ------------------------------------------------------------
    function Na__FlyMode__SetFovOverride(fovDeg) {
        if (!Number.isFinite(fovDeg) || fovDeg <= 0) return;             // <-- Ignore invalid values
        Na__FlyMode__Config__HorizontalFovDeg = fovDeg;                 // <-- Becomes the active Fly FOV

        if (Na__FlyMode__IsActive() && Na__FlyMode__Camera) {
            Na__FlyMode__Camera.fov = fovDeg;                          // <-- Live update while flying
            Na__FlyMode__Camera.updateProjectionMatrix();
            Na__FlyMode__NotifyFovChanged();
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Config Values From AppConfig JSON
    // ------------------------------------------------------------
    function Na__FlyMode__ApplyConfig(flyConfig) {
        if (!flyConfig) return;

        if (Number.isFinite(flyConfig.Navmode__FlyMode__HorizontalFovDeg)) {
            Na__FlyMode__Config__HorizontalFovDeg = flyConfig.Navmode__FlyMode__HorizontalFovDeg;
        }
        if (Number.isFinite(flyConfig.Navmode__FlyMode__MovementSpeedMmPerSec)) {
            Na__FlyMode__Config__MovementSpeedMmPerSec = flyConfig.Navmode__FlyMode__MovementSpeedMmPerSec;
        }
        if (Number.isFinite(flyConfig.Navmode__FlyMode__VerticalSpeedMmPerSec)) {
            Na__FlyMode__Config__VerticalSpeedMmPerSec = flyConfig.Navmode__FlyMode__VerticalSpeedMmPerSec;
        }
        if (Number.isFinite(flyConfig.Navmode__FlyMode__BoostMultiplier)) {
            Na__FlyMode__Config__BoostMultiplier = flyConfig.Navmode__FlyMode__BoostMultiplier;
        }
        if (Number.isFinite(flyConfig.Navmode__FlyMode__SlowMultiplier)) {
            Na__FlyMode__Config__SlowMultiplier = flyConfig.Navmode__FlyMode__SlowMultiplier;
        }
        if (Number.isFinite(flyConfig.Navmode__FlyMode__MouseSensitivity)) {
            Na__FlyMode__Config__MouseSensitivity = flyConfig.Navmode__FlyMode__MouseSensitivity;
        }
        if (Number.isFinite(flyConfig.Navmode__FlyMode__KeyboardRotateRadPerSec)) {
            Na__FlyMode__Config__KeyboardRotateRadPerSec = flyConfig.Navmode__FlyMode__KeyboardRotateRadPerSec;
        }
        if (Number.isFinite(flyConfig.Navmode__FlyMode__AccelerationFactor) && flyConfig.Navmode__FlyMode__AccelerationFactor > 0) {
            Na__FlyMode__Config__AccelerationFactor = flyConfig.Navmode__FlyMode__AccelerationFactor;
        }
        if (Number.isFinite(flyConfig.Navmode__FlyMode__MovementDampingFactor) && flyConfig.Navmode__FlyMode__MovementDampingFactor > 0) {
            Na__FlyMode__Config__MovementDampingFactor = flyConfig.Navmode__FlyMode__MovementDampingFactor;
        }
        if (Number.isFinite(flyConfig.Navmode__FlyMode__DoorProximityThresholdMm)) {
            Na__FlyMode__Config__DoorProximityThresholdMm = flyConfig.Navmode__FlyMode__DoorProximityThresholdMm;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Convert Configured MM Values to Three.js Units
    // ------------------------------------------------------------
    function Na__FlyMode__ConvertConfigToUnits() {
        Na__FlyMode__Units__MovementSpeedPerSec = Na__Math__ConvertMmToUnits(Na__FlyMode__Config__MovementSpeedMmPerSec);
        Na__FlyMode__Units__VerticalSpeedPerSec = Na__Math__ConvertMmToUnits(Na__FlyMode__Config__VerticalSpeedMmPerSec);
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Fly Mode System
    // ------------------------------------------------------------
    function Na__FlyMode__Initialize(scene, camera, rendererDomElement, flyConfig) {
        Na__FlyMode__Scene              = scene;
        Na__FlyMode__Camera             = camera;
        Na__FlyMode__RendererDomElement = rendererDomElement;

        Na__FlyMode__ApplyConfig(flyConfig);
        Na__FlyMode__ConvertConfigToUnits();

        Na__FlyMode__Initialized = true;
        console.log('[FlyMode] Fly mode system initialised');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Camera Look (Yaw / Pitch) and Pose Sync
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Apply Accumulated Look Deltas to Yaw / Pitch
    // ------------------------------------------------------------
    // Pointer-lock + touch deltas accumulate into Na__FlyMode__InputYawDelta
    // and Na__FlyMode__InputPitchDelta. Keyboard rotation feeds a continuous
    // rate that is multiplied by deltaSec here so it scales correctly with
    // frame time.
    // ------------------------------------------------------------
    function Na__FlyMode__ApplyCameraLook(deltaSec) {
        Na__FlyMode__CameraYaw   -= Na__FlyMode__InputYawDelta;
        Na__FlyMode__CameraPitch -= Na__FlyMode__InputPitchDelta;

        if (Na__FlyMode__InputKeyboardYawRate !== 0) {
            Na__FlyMode__CameraYaw   -= Na__FlyMode__InputKeyboardYawRate * Na__FlyMode__Config__KeyboardRotateRadPerSec * deltaSec;
        }
        if (Na__FlyMode__InputKeyboardPitchRate !== 0) {
            Na__FlyMode__CameraPitch -= Na__FlyMode__InputKeyboardPitchRate * Na__FlyMode__Config__KeyboardRotateRadPerSec * deltaSec;
        }

        Na__FlyMode__CameraPitch = Math.max(
            -Na__FlyMode__PITCH_CLAMP_RAD,
            Math.min(Na__FlyMode__PITCH_CLAMP_RAD, Na__FlyMode__CameraPitch)
        );

        Na__FlyMode__InputYawDelta   = 0;
        Na__FlyMode__InputPitchDelta = 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write Yaw / Pitch Back to Camera Quaternion
    // ------------------------------------------------------------
    function Na__FlyMode__UpdateCameraOrientation() {
        if (!Na__FlyMode__Camera) return;
        Na__FlyMode__Scratch__Euler.set(Na__FlyMode__CameraPitch, Na__FlyMode__CameraYaw, 0, 'YXZ');
        Na__FlyMode__Camera.quaternion.setFromEuler(Na__FlyMode__Scratch__Euler);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Movement Processing (Smoothed Velocity Integration)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Asymmetric Exponential Throttle Step (Gentle Start, Crisp Stop)
    // ------------------------------------------------------------
    // Uses `accelFactor` while building speed in the requested direction and
    // `decelFactor` when releasing a key, easing off, or reversing direction.
    // Snaps small release residuals cleanly to zero so progressive refinement
    // begins supersampling as soon as the camera comes to rest.
    // ------------------------------------------------------------
    function Na__FlyMode__StepThrottle(current, target, accelFactor, decelFactor, deltaSec) {
        const isBraking = Math.abs(target) < Na__FlyMode__VELOCITY_EPSILON
            || (current !== 0 && current * target < 0)
            || Math.abs(target) < Math.abs(current);
        const rate = isBraking ? decelFactor : accelFactor;
        const t    = 1 - Math.exp(-rate * deltaSec);
        const next = current + (target - current) * t;
        if (Math.abs(target) < Na__FlyMode__VELOCITY_EPSILON && Math.abs(next) < Na__FlyMode__STOP_EPSILON) {
            return 0;
        }
        return next;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Soft-Start Quadratic Throttle Response Curve
    // ------------------------------------------------------------
    // Maps smoothed [-1, 1] throttle onto [-1, 1] with gentle initial authority
    // (20% initial slope) that reaches 100% full speed at sustained full hold.
    // ------------------------------------------------------------
    function Na__FlyMode__ApplyThrottleCurve(smoothed) {
        const absVal = Math.abs(smoothed);
        if (absVal <= Na__FlyMode__VELOCITY_EPSILON) return 0;
        return smoothed * (Na__FlyMode__THROTTLE_MIN_SLOPE + (1 - Na__FlyMode__THROTTLE_MIN_SLOPE) * absVal);
    }
    // ------------------------------------------------------------


    // FUNCTION | Process Movement Input and Translate the Camera
    // ------------------------------------------------------------
    function Na__FlyMode__ProcessMovement(deltaSec) {
        const accelFactor = Na__FlyMode__Config__AccelerationFactor;
        const decelFactor = Na__FlyMode__Config__MovementDampingFactor;

        Na__FlyMode__SmoothedForwardInput  = Na__FlyMode__StepThrottle(Na__FlyMode__SmoothedForwardInput,  Na__FlyMode__InputForward,  accelFactor, decelFactor, deltaSec);
        Na__FlyMode__SmoothedStrafeInput   = Na__FlyMode__StepThrottle(Na__FlyMode__SmoothedStrafeInput,   Na__FlyMode__InputStrafe,   accelFactor, decelFactor, deltaSec);
        Na__FlyMode__SmoothedVerticalInput = Na__FlyMode__StepThrottle(Na__FlyMode__SmoothedVerticalInput, Na__FlyMode__InputVertical, accelFactor, decelFactor, deltaSec);

        let effForward    = Na__FlyMode__ApplyThrottleCurve(Na__FlyMode__SmoothedForwardInput);
        let effStrafe     = Na__FlyMode__ApplyThrottleCurve(Na__FlyMode__SmoothedStrafeInput);
        const effVertical = Na__FlyMode__ApplyThrottleCurve(Na__FlyMode__SmoothedVerticalInput);

        const movingForward  = Math.abs(effForward)  > Na__FlyMode__VELOCITY_EPSILON;
        const movingStrafe   = Math.abs(effStrafe)   > Na__FlyMode__VELOCITY_EPSILON;
        const movingVertical = Math.abs(effVertical) > Na__FlyMode__VELOCITY_EPSILON;
        if (!movingForward && !movingStrafe && !movingVertical) return;

        const horizMag = Math.hypot(effForward, effStrafe);
        if (horizMag > 1.0) {
            effForward /= horizMag;
            effStrafe  /= horizMag;
        }

        let horizontalSpeed = Na__FlyMode__Units__MovementSpeedPerSec;
        let verticalSpeed   = Na__FlyMode__Units__VerticalSpeedPerSec;
        if (Na__FlyMode__InputBoost) {
            horizontalSpeed *= Na__FlyMode__Config__BoostMultiplier;
            verticalSpeed   *= Na__FlyMode__Config__BoostMultiplier;
        } else if (Na__FlyMode__InputSlow) {
            horizontalSpeed *= Na__FlyMode__Config__SlowMultiplier;
            verticalSpeed   *= Na__FlyMode__Config__SlowMultiplier;
        }

        const forward = Na__FlyMode__Scratch__Forward.set(0, 0, -1)
            .applyEuler(Na__FlyMode__Scratch__Euler.set(Na__FlyMode__CameraPitch, Na__FlyMode__CameraYaw, 0, 'YXZ'));   // <-- Look-relative forward (includes pitch)

        const right = Na__FlyMode__Scratch__Right.copy(forward)
            .cross(Na__FlyMode__Scratch__UpAxis)
            .normalize();                                                                                              // <-- Yaw-aligned strafe axis

        const moveDelta = Na__FlyMode__Scratch__MoveDelta.set(0, 0, 0);                                                // <-- Reused scratch (no allocation)
        moveDelta.addScaledVector(forward, effForward * horizontalSpeed * deltaSec);
        moveDelta.addScaledVector(right,   effStrafe  * horizontalSpeed * deltaSec);
        moveDelta.y += effVertical * verticalSpeed * deltaSec;

        Na__FlyMode__Camera.position.add(moveDelta);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Activate / Deactivate Fly Mode
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Snapshot Current Camera + Orbit State for Restore
    // ------------------------------------------------------------
    function Na__FlyMode__CaptureSavedState(orbitControls) {
        Na__FlyMode__SavedOrbitState.cameraPosition.copy(Na__FlyMode__Camera.position);
        Na__FlyMode__SavedOrbitState.cameraQuaternion.copy(Na__FlyMode__Camera.quaternion);
        Na__FlyMode__SavedOrbitState.cameraFov = Na__FlyMode__Camera.fov;
        if (orbitControls && orbitControls.target) {
            Na__FlyMode__SavedOrbitState.orbitTarget.copy(orbitControls.target);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Reset All Input Channels to Neutral
    // ------------------------------------------------------------
    function Na__FlyMode__ResetInputs() {
        Na__FlyMode__InputForward            = 0;
        Na__FlyMode__InputStrafe             = 0;
        Na__FlyMode__InputVertical           = 0;
        Na__FlyMode__InputBoost              = false;
        Na__FlyMode__InputSlow               = false;
        Na__FlyMode__InputYawDelta           = 0;
        Na__FlyMode__InputPitchDelta         = 0;
        Na__FlyMode__InputKeyboardYawRate    = 0;
        Na__FlyMode__InputKeyboardPitchRate  = 0;

        Na__FlyMode__SmoothedForwardInput    = 0;
        Na__FlyMode__SmoothedStrafeInput     = 0;
        Na__FlyMode__SmoothedVerticalInput   = 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | Activate Fly Mode (Switch From Orbit/Walk to Fly)
    // ------------------------------------------------------------
    function Na__FlyMode__Activate(orbitControls) {
        if (!Na__FlyMode__Initialized) {
            console.warn('[FlyMode] Cannot activate: system not initialised');
            return false;
        }
        if (Na__FlyMode__Active) {
            console.warn('[FlyMode] Already active');
            return false;
        }

        Na__FlyMode__CaptureSavedState(orbitControls);

        if (orbitControls) {
            orbitControls.enabled = false;
        }

        Na__FlyMode__Camera.fov = Na__FlyMode__Config__HorizontalFovDeg;
        Na__FlyMode__Camera.updateProjectionMatrix();
        Na__FlyMode__NotifyFovChanged();

        const euler = new THREE.Euler().setFromQuaternion(Na__FlyMode__Camera.quaternion, 'YXZ');
        Na__FlyMode__CameraYaw   = euler.y;
        Na__FlyMode__CameraPitch = Math.max(
            -Na__FlyMode__PITCH_CLAMP_RAD,
            Math.min(Na__FlyMode__PITCH_CLAMP_RAD, euler.x)
        );

        Na__FlyMode__ResetInputs();
        Na__FlyMode__UpdateCameraOrientation();

        Na__FlyMode__Active = true;
        console.log('[FlyMode] Fly mode activated');
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Deactivate Fly Mode (Switch Back to Orbit)
    // ------------------------------------------------------------
    // overrideCameraPosition (optional Vector3): places the orbit camera here
    // instead of at the pre-fly snapshot position.
    // overrideFovDeg (optional number): restores this FOV instead of saved FOV
    // (for example when indoor wall-clamp keeps a wider lens).
    // overrideTarget (optional Vector3): sets controls.target here instead of
    // snapping back to the historical OrbitHelperCube target.
    // ------------------------------------------------------------
    function Na__FlyMode__Deactivate(orbitControls, overrideCameraPosition, overrideFovDeg, overrideTarget) {
        if (!Na__FlyMode__Active) return false;

        const restorePos = (overrideCameraPosition && overrideCameraPosition.isVector3)
            ? overrideCameraPosition
            : Na__FlyMode__SavedOrbitState.cameraPosition;

        const restoreFov = (Number.isFinite(overrideFovDeg) && overrideFovDeg > 0)
            ? overrideFovDeg
            : Na__FlyMode__SavedOrbitState.cameraFov;

        const restoreTarget = (overrideTarget && overrideTarget.isVector3)
            ? overrideTarget
            : Na__FlyMode__SavedOrbitState.orbitTarget;

        Na__FlyMode__Camera.position.copy(restorePos);
        Na__FlyMode__Camera.fov = restoreFov;
        Na__FlyMode__Camera.updateProjectionMatrix();
        Na__FlyMode__NotifyFovChanged();

        if (orbitControls) {
            if (orbitControls.target) {
                orbitControls.target.copy(restoreTarget);
            }
            orbitControls.enabled = true;
            orbitControls.update();
        }

        Na__FlyMode__ResetInputs();
        Na__FlyMode__Active = false;
        console.log('[FlyMode] Fly mode deactivated, orbit restored');
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Deactivate Fly Mode In Place (For Fly-to-Walk Handoff or Scene Flight)
    // ------------------------------------------------------------
    function Na__FlyMode__DeactivateInPlace() {
        if (!Na__FlyMode__Active) return null;

        const savedCopy = Na__FlyMode__GetSavedOrbitState();
        Na__FlyMode__ResetInputs();
        Na__FlyMode__Active = false;
        return savedCopy;
    }
    // ------------------------------------------------------------


    // FUNCTION | Override Saved Orbit State (Inherited Across Walk/Fly Handoffs)
    // ------------------------------------------------------------
    function Na__FlyMode__SetSavedOrbitState(savedState) {
        if (!savedState) return;
        if (savedState.cameraPosition && savedState.cameraPosition.isVector3) {
            Na__FlyMode__SavedOrbitState.cameraPosition.copy(savedState.cameraPosition);
        }
        if (savedState.cameraQuaternion && savedState.cameraQuaternion.isQuaternion) {
            Na__FlyMode__SavedOrbitState.cameraQuaternion.copy(savedState.cameraQuaternion);
        }
        if (Number.isFinite(savedState.cameraFov) && savedState.cameraFov > 0) {
            Na__FlyMode__SavedOrbitState.cameraFov = savedState.cameraFov;
        }
        if (savedState.orbitTarget && savedState.orbitTarget.isVector3) {
            Na__FlyMode__SavedOrbitState.orbitTarget.copy(savedState.orbitTarget);
        }
        Na__FlyMode__SavedOrbitState.focalPoint = (savedState.focalPoint && savedState.focalPoint.isVector3)
            ? savedState.focalPoint.clone()
            : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Sync Fly Yaw/Pitch and Optional FOV From Current Camera Pose
    // ------------------------------------------------------------
    function Na__FlyMode__SyncFromCamera(options = {}) {
        if (!Na__FlyMode__Camera) return;

        if (Number.isFinite(options.fovDeg) && options.fovDeg > 0) {
            Na__FlyMode__Camera.fov = options.fovDeg;
            Na__FlyMode__Camera.updateProjectionMatrix();
            Na__FlyMode__NotifyFovChanged();
        }

        const euler = new THREE.Euler().setFromQuaternion(Na__FlyMode__Camera.quaternion, 'YXZ');
        Na__FlyMode__CameraYaw   = euler.y;
        Na__FlyMode__CameraPitch = Math.max(
            -Na__FlyMode__PITCH_CLAMP_RAD,
            Math.min(Na__FlyMode__PITCH_CLAMP_RAD, euler.x)
        );

        Na__FlyMode__ResetInputs();
        Na__FlyMode__UpdateCameraOrientation();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Per-Frame Update
// -----------------------------------------------------------------------------

    // FUNCTION | Update Fly Mode System (Called Every Frame)
    // ------------------------------------------------------------
    function Na__FlyMode__Update(deltaMs) {
        if (!Na__FlyMode__Initialized || !Na__FlyMode__Active) return;

        const deltaSec = Math.min(deltaMs / 1000, 0.1);

        Na__FlyMode__ApplyCameraLook(deltaSec);
        Na__FlyMode__ProcessMovement(deltaSec);
        Na__FlyMode__UpdateCameraOrientation();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Input Setters (Called by Desktop/Touch Control Modules)
// -----------------------------------------------------------------------------

    // FUNCTION | Set Translational Movement Input (Normalised -1..1)
    // ------------------------------------------------------------
    function Na__FlyMode__SetMovementInput(forward, strafe, vertical) {
        Na__FlyMode__InputForward  = forward;
        Na__FlyMode__InputStrafe   = strafe;
        Na__FlyMode__InputVertical = vertical;
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Speed Modifier State (Shift / Alt)
    // ------------------------------------------------------------
    function Na__FlyMode__SetSpeedModifiers(boost, slow) {
        Na__FlyMode__InputBoost = !!boost;
        Na__FlyMode__InputSlow  = !!slow;
    }
    // ------------------------------------------------------------


    // FUNCTION | Accumulate Look Input Deltas (Mouse / Touch)
    // ------------------------------------------------------------
    function Na__FlyMode__AccumulateLookInput(yawDelta, pitchDelta) {
        Na__FlyMode__InputYawDelta   += yawDelta;
        Na__FlyMode__InputPitchDelta += pitchDelta;
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Keyboard Rotation Rate (For Arrow-Key Look When Pointer Lock Off)
    // ------------------------------------------------------------
    function Na__FlyMode__SetKeyboardRotateRate(yawRate, pitchRate) {
        Na__FlyMode__InputKeyboardYawRate   = yawRate;
        Na__FlyMode__InputKeyboardPitchRate = pitchRate;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Getters
// -----------------------------------------------------------------------------

    // FUNCTION | Check If Fly Mode Is Active
    // ------------------------------------------------------------
    function Na__FlyMode__IsActive() {
        return Na__FlyMode__Active;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Current Camera World Position (For Door Proximity)
    // ------------------------------------------------------------
    // Returns a fresh Vector3 clone so callers may mutate freely without
    // touching internal scratch values.
    // ------------------------------------------------------------
    function Na__FlyMode__GetCameraPosition() {
        if (!Na__FlyMode__Camera) return null;
        return Na__FlyMode__Camera.position.clone();
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Saved Pre-Fly Orbit State (Read-Only Copy)
    // ------------------------------------------------------------
    function Na__FlyMode__GetSavedOrbitState() {
        return {
            cameraPosition   : Na__FlyMode__SavedOrbitState.cameraPosition.clone(),
            cameraQuaternion : Na__FlyMode__SavedOrbitState.cameraQuaternion.clone(),
            cameraFov        : Na__FlyMode__SavedOrbitState.cameraFov,
            orbitTarget      : Na__FlyMode__SavedOrbitState.orbitTarget.clone(),
            focalPoint       : Na__FlyMode__SavedOrbitState.focalPoint ? Na__FlyMode__SavedOrbitState.focalPoint.clone() : null
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Fly Mode Config Values (For Downstream Modules)
    // ------------------------------------------------------------
    function Na__FlyMode__GetConfig() {
        return {
            horizontalFovDeg         : Na__FlyMode__Config__HorizontalFovDeg,
            movementSpeedMmPerSec    : Na__FlyMode__Config__MovementSpeedMmPerSec,
            verticalSpeedMmPerSec    : Na__FlyMode__Config__VerticalSpeedMmPerSec,
            boostMultiplier          : Na__FlyMode__Config__BoostMultiplier,
            slowMultiplier           : Na__FlyMode__Config__SlowMultiplier,
            mouseSensitivity         : Na__FlyMode__Config__MouseSensitivity,
            keyboardRotateRadPerSec  : Na__FlyMode__Config__KeyboardRotateRadPerSec,
            accelerationFactor       : Na__FlyMode__Config__AccelerationFactor,
            movementDampingFactor    : Na__FlyMode__Config__MovementDampingFactor,
            doorProximityThresholdMm : Na__FlyMode__Config__DoorProximityThresholdMm
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Fly Mode System Public API
    // ------------------------------------------------------------
    export {
        Na__FlyMode__Initialize,
        Na__FlyMode__Activate,
        Na__FlyMode__Deactivate,
        Na__FlyMode__DeactivateInPlace,
        Na__FlyMode__SetSavedOrbitState,
        Na__FlyMode__SyncFromCamera,
        Na__FlyMode__Update,
        Na__FlyMode__IsActive,
        Na__FlyMode__GetCameraPosition,
        Na__FlyMode__GetSavedOrbitState,
        Na__FlyMode__GetConfig,
        Na__FlyMode__SetMovementInput,
        Na__FlyMode__SetSpeedModifiers,
        Na__FlyMode__AccumulateLookInput,
        Na__FlyMode__SetKeyboardRotateRate,
        Na__FlyMode__SetFovOverride
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
