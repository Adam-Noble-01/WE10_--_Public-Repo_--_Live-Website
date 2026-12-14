// -----------------------------------------------------------------------------
// REGION | Default Navmode - Mouse Controls (Normalized)
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Controls and Math
    // ------------------------------------------------------------
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { Na__Math__ConvertMmToUnits } from '../04__MathUtils/Na__Math__Units.js';
    import { Na__Navmode__ApplyOrbitControlsDamping } from './Na__Navmode__OrbitControls__Damping.js';
    // @delegate: ../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (Orbit's held keys, from the 3D Model tab's hotkey file, 02-Dec-2026)
    import { Na__ModelKeys__MODE_ORBIT, Na__ModelKeys__HeldKeyName, Na__ModelKeys__IsHeldKey, Na__ModelKeys__IsHeld, Na__ModelKeys__AnyHeld } from '../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    // ------------------------------------------------------------


    // MODULE VARIABLES | Keyboard State
    // ------------------------------------------------------------
    // Lower-case event.key names, true while held. Only keys the 3D Model tab's
    // hotkey file binds to Orbit (Na__TrueVision__HeldKeysDictionary) are recorded.
    const Na__DefaultNavmode__KeyState = {};
    // ------------------------------------------------------------


    // HELPER FUNCTION | Merge Navigation Config
    // ------------------------------------------------------------
    function Na__DefaultNavmode__MergeConfig(customConfig) {
        return { ...(customConfig || {}) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Normalize Wheel Delta Direction
    // ------------------------------------------------------------
    function Na__DefaultNavmode__NormalizeWheelDeltaDirection(event) {
        let delta = Number.isFinite(event.deltaY) ? event.deltaY : 0;
        
        if (event.deltaMode === 1) {
            delta *= 16;                                               // <-- Normalize line-based delta
        } else if (event.deltaMode === 2) {
            delta *= 100;                                              // <-- Normalize page-based delta
        }
        
        if (!Number.isFinite(delta) || delta === 0) return 0;
        return delta > 0 ? -1 : 1;                                     // <-- Invert direction for wheel zoom
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clamp Zoom Distance
    // ------------------------------------------------------------
    function Na__DefaultNavmode__ClampDistance(distanceUnits, minDistanceUnits, maxDistanceUnits) {
        let clampedDistance = distanceUnits;
        
        if (Number.isFinite(minDistanceUnits) && clampedDistance < minDistanceUnits) {
            clampedDistance = minDistanceUnits;
        }
        
        if (Number.isFinite(maxDistanceUnits) && clampedDistance > maxDistanceUnits) {
            clampedDistance = maxDistanceUnits;
        }
        
        return clampedDistance;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Normalized Zoom Step
    // ------------------------------------------------------------
    function Na__DefaultNavmode__ApplyZoomStep(camera, controls, zoomDirection, zoomStepUnits, minDistanceUnits, maxDistanceUnits) {
        if (!zoomDirection || !Number.isFinite(zoomStepUnits) || zoomStepUnits <= 0) return;
        
        const target = controls.target.clone();
        const cameraOffset = new THREE.Vector3().subVectors(camera.position, target);
        const currentDistance = cameraOffset.length();
        
        if (!Number.isFinite(currentDistance) || currentDistance === 0) return;
        
        const desiredDistance = Na__DefaultNavmode__ClampDistance(
            currentDistance + (zoomDirection < 0 ? zoomStepUnits : -zoomStepUnits),
            minDistanceUnits,
            maxDistanceUnits
        );
        
        if (!Number.isFinite(desiredDistance)) return;
        
        const direction = cameraOffset.normalize();
        camera.position.copy(target.clone().add(direction.multiplyScalar(desiredDistance)));
        controls.update();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check if Focus is on an Interactive Input Element
    // ------------------------------------------------------------
    // As ValeVision 3D's (14-Dec-2026, v2.190.21): without it, typing a note in
    // the Annotations panel, or any words in a box, moved the camera by its letters.
    // ------------------------------------------------------------
    function Na__DefaultNavmode__IsInputFocused() {
        const tag = document.activeElement && document.activeElement.tagName.toLowerCase(); // <-- Get focused element tag
        return tag === 'input' || tag === 'textarea' || tag === 'select';                   // <-- True if typing context is active
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Bind WASD Keyboard Listeners
    // ------------------------------------------------------------
    function Na__DefaultNavmode__BindWASDListeners() {
        const Na__DefaultNavmode__OnKeyDown = (event) => {
            if (Na__DefaultNavmode__IsInputFocused()) return;              // <-- Ignore keys while typing in UI inputs (as ValeVision 3D)
            const key = Na__ModelKeys__HeldKeyName(event);
            if (Na__ModelKeys__IsHeldKey(Na__ModelKeys__MODE_ORBIT, key)) {
                Na__DefaultNavmode__KeyState[key] = true;
            }
        };
        
        const Na__DefaultNavmode__OnKeyUp = (event) => {
            const key = Na__ModelKeys__HeldKeyName(event);
            if (Na__DefaultNavmode__KeyState.hasOwnProperty(key)) {
                Na__DefaultNavmode__KeyState[key] = false;
            }
        };
        
        window.addEventListener('keydown', Na__DefaultNavmode__OnKeyDown);
        window.addEventListener('keyup', Na__DefaultNavmode__OnKeyUp);
        
        return () => {
            window.removeEventListener('keydown', Na__DefaultNavmode__OnKeyDown);
            window.removeEventListener('keyup', Na__DefaultNavmode__OnKeyUp);
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Default Mouse Controls
    // ------------------------------------------------------------
    function Na__DefaultNavmode__InitializeMouseControls(camera, domElement, customConfig) {
        // SUB SECTION | Base Config & Orbit Controls Setup
        // ------------------------------------------------------------
        const config = Na__DefaultNavmode__MergeConfig(customConfig);
        
        const controls = new OrbitControls(camera, domElement);
        // @delegate: ./Na__Navmode__OrbitControls__Damping.js
        Na__Navmode__ApplyOrbitControlsDamping(controls, config.damping);
        controls.enableZoom = false;                                  // <-- Disable native wheel zoom
        // ------------------------------------------------------------
        
        // SUB SECTION | Speed, Zoom, and Distance Settings
        // ------------------------------------------------------------
        const movementSpeedUnits = Na__Math__ConvertMmToUnits(config.movementSpeedMm);
        const elevationSpeedUnits = Na__Math__ConvertMmToUnits(config.elevationSpeedMm);
        const minDistanceUnits = Number.isFinite(config.minDistanceMm) ? Na__Math__ConvertMmToUnits(config.minDistanceMm) : null;
        const maxDistanceUnits = Number.isFinite(config.maxDistanceMm) ? Na__Math__ConvertMmToUnits(config.maxDistanceMm) : null;
        const minCameraYUnits  = Number.isFinite(config.minCameraYMm)  ? Na__Math__ConvertMmToUnits(config.minCameraYMm)  : null;
        const zoomStepUnits = Na__Math__ConvertMmToUnits(config.zoomStepMm);
        let wheelTickCount = 0;                                       // <-- Consecutive wheel ticks
        let lastWheelTimestamp = 0;                                   // <-- Last wheel time (ms)
        
        if (Number.isFinite(minDistanceUnits)) {
            controls.minDistance = minDistanceUnits;                 // <-- Clamp orbit zoom in
        }
        
        if (Number.isFinite(maxDistanceUnits)) {
            controls.maxDistance = maxDistanceUnits;                 // <-- Clamp orbit zoom out
        }
        // ------------------------------------------------------------
        
        // SUB SECTION | Wheel Zoom Handler (Accelerated)
        // ------------------------------------------------------------
        const Na__DefaultNavmode__OnWheel = (event) => {
            event.preventDefault();
            const zoomDirection = Na__DefaultNavmode__NormalizeWheelDeltaDirection(event);
            
            const now = performance.now();
            if ((now - lastWheelTimestamp) > 250) {
                wheelTickCount = 0;                                   // <-- Reset streak after idle
            }
            lastWheelTimestamp = now;
            wheelTickCount += 1;
            
            const extraTicks = Math.max(0, wheelTickCount - 3);
            const accelerationFactor = extraTicks > 0 ? Math.pow(1.05, extraTicks) : 1;
            const acceleratedZoomStep = zoomStepUnits * accelerationFactor;
            
            // Read the LIVE control limits rather than the boot-time consts, so that
            // per-project R2 overrides and the Dev Tools "Apply Live" button actually
            // move the wheel-zoom cap. Unset limits stay Infinity and are ignored.
            Na__DefaultNavmode__ApplyZoomStep(camera, controls, zoomDirection, acceleratedZoomStep, controls.minDistance, controls.maxDistance);
        };
        // ------------------------------------------------------------
        
        // SUB SECTION | Event Binding & Movement Wiring
        // ------------------------------------------------------------
        domElement.addEventListener('wheel', Na__DefaultNavmode__OnWheel, { passive: false });
        
        let removeListeners = () => {};
        let updateMovement = () => {};
        
        if (config.enableWASD) {
            removeListeners = Na__DefaultNavmode__BindWASDListeners();
            
            updateMovement = () => {
                if (!Na__ModelKeys__AnyHeld(Na__DefaultNavmode__KeyState, Na__ModelKeys__MODE_ORBIT)) {
                    return false;
                }
                
                const forward = new THREE.Vector3();
                camera.getWorldDirection(forward);
                forward.y = 0;
                forward.normalize();
                
                const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
                
                if (Na__ModelKeys__IsHeld(Na__DefaultNavmode__KeyState, Na__ModelKeys__MODE_ORBIT, 'Forward')) {
                    camera.position.add(forward.clone().multiplyScalar(movementSpeedUnits));
                }
                if (Na__ModelKeys__IsHeld(Na__DefaultNavmode__KeyState, Na__ModelKeys__MODE_ORBIT, 'Backward')) {
                    camera.position.sub(forward.clone().multiplyScalar(movementSpeedUnits));
                }
                if (Na__ModelKeys__IsHeld(Na__DefaultNavmode__KeyState, Na__ModelKeys__MODE_ORBIT, 'Right')) {
                    camera.position.add(right.clone().multiplyScalar(movementSpeedUnits));
                }
                if (Na__ModelKeys__IsHeld(Na__DefaultNavmode__KeyState, Na__ModelKeys__MODE_ORBIT, 'Left')) {
                    camera.position.sub(right.clone().multiplyScalar(movementSpeedUnits));
                }
                if (Na__ModelKeys__IsHeld(Na__DefaultNavmode__KeyState, Na__ModelKeys__MODE_ORBIT, 'Up')) {
                    camera.position.y += elevationSpeedUnits;
                }
                if (Na__ModelKeys__IsHeld(Na__DefaultNavmode__KeyState, Na__ModelKeys__MODE_ORBIT, 'Down')) {
                    camera.position.y -= elevationSpeedUnits;
                }

                return true;
            };
        }
        // ------------------------------------------------------------
        
        // SUB SECTION | Update Loop & Cleanup
        // ------------------------------------------------------------
        const updateNavigation = () => {
            const moved = updateMovement() === true;
            const controlsChanged = controls.update() === true;
            let clamped = false;
            if (Number.isFinite(minCameraYUnits) && camera.position.y < minCameraYUnits) {
                camera.position.y = minCameraYUnits;                 // <-- World-space floor guard
                controls.update();
                clamped = true;
            }

            return moved || controlsChanged || clamped;
        };
        
        const dispose = () => {
            domElement.removeEventListener('wheel', Na__DefaultNavmode__OnWheel);
            removeListeners();
            controls.dispose();
        };
        
        return {
            controls,
            updateNavigation,
            dispose
        };
        // ------------------------------------------------------------
    }
    // ------------------------------------------------------------


    // MODULE EXPORTS | Default Mouse Controls API
    // ------------------------------------------------------------
    export {
        Na__DefaultNavmode__InitializeMouseControls
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
