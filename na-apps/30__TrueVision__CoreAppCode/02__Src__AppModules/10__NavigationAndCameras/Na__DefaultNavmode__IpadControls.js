// -----------------------------------------------------------------------------
// REGION | Default Navmode - Touch Controls (iPad / Mobile)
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


    // HELPER FUNCTION | Bind WASD Keyboard Listeners
    // ------------------------------------------------------------
    function Na__DefaultNavmode__BindWASDListeners() {
        const Na__DefaultNavmode__OnKeyDown = (event) => {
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


    // FUNCTION | Initialize Default Touch Controls
    // ------------------------------------------------------------
    function Na__DefaultNavmode__InitializeIpadControls(camera, domElement, customConfig) {
        const config = Na__DefaultNavmode__MergeConfig(customConfig);
        
        const controls = new OrbitControls(camera, domElement);
        // @delegate: ./Na__Navmode__OrbitControls__Damping.js
        Na__Navmode__ApplyOrbitControlsDamping(controls, config.damping);
        controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
        
        const movementSpeedUnits = Na__Math__ConvertMmToUnits(config.movementSpeedMm);
        const elevationSpeedUnits = Na__Math__ConvertMmToUnits(config.elevationSpeedMm);
        const minDistanceUnits = Number.isFinite(config.minDistanceMm) ? Na__Math__ConvertMmToUnits(config.minDistanceMm) : null;

        // TOUCH BONUS MULTIPLIER | Extra orbit zoom-out allowance on touch devices
        // so portrait phone/tablet screens can pull back far enough to frame the
        // whole model. Matches ValeVision3D (default 1.0 = no bonus).
        const maxDistanceMultiplier = (Number.isFinite(config.maxDistanceMultiplier) && config.maxDistanceMultiplier > 0)
            ? config.maxDistanceMultiplier
            : 1;
        const effectiveMaxDistanceMm = Number.isFinite(config.maxDistanceMm)
            ? config.maxDistanceMm * maxDistanceMultiplier
            : null;

        const maxDistanceUnits = Number.isFinite(effectiveMaxDistanceMm) ? Na__Math__ConvertMmToUnits(effectiveMaxDistanceMm) : null;
        const minCameraYUnits  = Number.isFinite(config.minCameraYMm)  ? Na__Math__ConvertMmToUnits(config.minCameraYMm)  : null;
        
        if (Number.isFinite(minDistanceUnits)) {
            controls.minDistance = minDistanceUnits;                 // <-- Clamp orbit zoom in
        }
        
        if (Number.isFinite(maxDistanceUnits)) {
            controls.maxDistance = maxDistanceUnits;                 // <-- Clamp orbit zoom out
        }
        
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
            removeListeners();
            controls.dispose();
        };
        
        return {
            controls,
            updateNavigation,
            dispose
        };
    }
    // ------------------------------------------------------------


    // MODULE EXPORTS | Default Touch Controls API
    // ------------------------------------------------------------
    export {
        Na__DefaultNavmode__InitializeIpadControls
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
