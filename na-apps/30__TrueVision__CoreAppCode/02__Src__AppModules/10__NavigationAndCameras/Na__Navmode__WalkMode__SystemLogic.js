// =============================================================================
// TRUEVISION3D - WALK MODE NAVIGATION SYSTEM LOGIC
// =============================================================================
//
// FILE       : Na__Navmode__WalkMode__SystemLogic.js
// NAMESPACE  : TrueVision3D
// MODULE     : Walk Mode Navigation - System Logic
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : First-person walk mode with capsule collision, gravity, and stair stepping
// CREATED    : 23-Feb-2026
//
// DESCRIPTION:
// - Provides a first-person walking navigation mode for architectural model viewing.
// - Uses an invisible capsule (pill-shaped) constraint for realistic collision.
// - Implements gravity with ground detection via downward raycasting.
// - Supports stair ascending up to a configurable step height threshold.
// - All config values are integer millimeters, converted to Three.js units on init.
// - Completely separate from the orbit mode system with its own state management.
// - Delegates input handling to DesktopControls and TouchScreenControls modules.
//
// INTEGRATION:
// - Call Na__WalkMode__Initialize() after scene and camera are ready.
// - Call Na__WalkMode__SetCollisionMeshes() after GLB models are loaded.
// - Call Na__WalkMode__Update(deltaMs) every frame in the render loop.
// - Toggle with Na__WalkMode__Activate() / Na__WalkMode__Deactivate().
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 23-Feb-2026 - Version 1.0.0
// - Initial implementation of walk mode navigation system.
//
// 23-Feb-2026 - Version 1.0.1
// - Added Na__WalkMode__CollisionExemptNames and Na__WalkMode__IsCollisionExempt.
// - Dev__DefaultCube and OrbitHelperCube are permanently ghostable in walk mode.
//
// 30-Nov-2026 - Version 1.0.2
// - Added fallback ground datum so stepping into Walk outside the site plinth
//   never free-falls into empty space, wall-clamped forward nudges, in-place
//   deactivation and camera sync for Walk/Fly handoffs and scene arrivals,
//   optional target/FOV overrides on Deactivate, and lens UI sync events.
//
// 14-Dec-2026 - Version 1.1.0
// - Added lazy three-mesh-bvh acceleration, cached world-AABB broadphase,
//   dynamic ancestor/material visibility filtering, layer-1 glass inclusion,
//   ghostable foliage/decor/entourage filtering, downward ground height and
//   slope clamps, parallel shoulder feelers, world-space wall-slide normals
//   with corner verification, smooth stair eye interpolation, asymmetric
//   soft-start acceleration, and 20% slower default walk touring speed.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Three.js Core and BVH Acceleration Imports
    // ------------------------------------------------------------
    import * as THREE from 'three';
    import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
    // ------------------------------------------------------------


    // MODULE VARIABLES | TrueVision3D Engine Imports
    // ------------------------------------------------------------
    import { Na__Math__ConvertMmToUnits } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Configuration (Defaults - Overridden by AppConfig)
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Walk Mode Default Configuration (Millimeters + Scalars)
    // ------------------------------------------------------------
    let Na__WalkMode__Config__EyeHeightMm                  = 1620;       // <-- Eye height above ground (mm)
    let Na__WalkMode__Config__CapsuleHeightMm              = 1750;       // <-- Full capsule height (mm)
    let Na__WalkMode__Config__CapsuleRadiusMm              = 280;        // <-- Capsule radius (mm)
    let Na__WalkMode__Config__HorizontalFovDeg             = 75;         // <-- Walk mode camera FOV (degrees)
    let Na__WalkMode__Config__MovementSpeedMmPerSec        = 2800;       // <-- Walk speed (mm per second, 20% slower touring)
    let Na__WalkMode__Config__SprintMultiplier             = 1.8;        // <-- Sprint speed multiplier
    let Na__WalkMode__Config__AccelerationFactor           = 4.0;        // <-- Gentle ramp-up rate for fine indoor taps
    let Na__WalkMode__Config__DecelerationFactor           = 16.0;       // <-- Crisp braking rate when input is released
    let Na__WalkMode__Config__StepUpSmoothingFactor        = 18.0;       // <-- Eye-height smoothing rate across stair risers
    let Na__WalkMode__Config__GravityMmPerSecSq            = 9810;       // <-- Gravity acceleration (mm/s^2)
    let Na__WalkMode__Config__MaxStepHeightMm              = 350;        // <-- Max climbable step height (mm)
    let Na__WalkMode__Config__MouseSensitivity             = 0.002;      // <-- Mouse look sensitivity
    let Na__WalkMode__Config__DoorProximityThresholdMm     = 3000;       // <-- Door proximity trigger distance (mm)
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Converted Units (Populated on Initialize)
    // ------------------------------------------------------------
    let Na__WalkMode__Units__EyeHeight                     = 0;          // <-- Eye height in Three.js units
    let Na__WalkMode__Units__CapsuleHeight                 = 0;          // <-- Capsule height in Three.js units
    let Na__WalkMode__Units__CapsuleRadius                 = 0;          // <-- Capsule radius in Three.js units
    let Na__WalkMode__Units__MovementSpeedPerSec           = 0;          // <-- Walk speed in units/sec
    let Na__WalkMode__Units__GravityPerSecSq               = 0;          // <-- Gravity in units/s^2
    let Na__WalkMode__Units__MaxStepHeight                 = 0;          // <-- Step height in Three.js units
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Raycaster and Throttle Response Configuration
    // ------------------------------------------------------------
    const Na__WalkMode__RAYCAST_DOWN_OFFSET                = 0.05;       // <-- Small offset above step threshold for downward ray
    const Na__WalkMode__MIN_FLOOR_NORMAL_Y                 = 0.45;       // <-- Minimum |normal.y| (~63 deg max slope) to count as walkable floor
    const Na__WalkMode__WHISKER_TAN_RATIO                  = 0.70;       // <-- Lateral tangent (~35 deg) of angled waist whisker feelers
    const Na__WalkMode__DYNAMIC_DOOR_BOX_PAD               = 1.50;       // <-- World-AABB padding (units) around swinging door assemblies
    const Na__WalkMode__BVH_MIN_TRIANGLES                  = 48;         // <-- Minimum triangle count before building a lazy MeshBVH
    const Na__WalkMode__PITCH_CLAMP_RAD                    = 1.483;      // <-- ~85 degrees pitch clamp (radians)
    const Na__WalkMode__TERMINAL_VELOCITY                  = 50;         // <-- Max fall speed in units/sec
    const Na__WalkMode__VELOCITY_EPSILON                   = 1e-6;       // <-- Threshold to treat active throttle as zero
    const Na__WalkMode__STOP_EPSILON                       = 1e-3;       // <-- Residual cut-off on release so stillness settles promptly
    const Na__WalkMode__THROTTLE_MIN_SLOPE                 = 0.20;       // <-- Initial quadratic throttle slope for micro-nudges
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State Variables
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Core References
    // ------------------------------------------------------------
    let Na__WalkMode__Scene                                = null;       // <-- Three.js scene reference
    let Na__WalkMode__Camera                               = null;       // <-- Three.js camera reference
    let Na__WalkMode__RendererDomElement                   = null;       // <-- Canvas DOM element
    let Na__WalkMode__Initialized                          = false;      // <-- Module initialization flag
    let Na__WalkMode__Active                               = false;      // <-- Walk mode currently active
    // ------------------------------------------------------------


    // MODULE VARIABLES | Capsule Physics State
    // ------------------------------------------------------------
    const Na__WalkMode__CapsulePosition                    = new THREE.Vector3(0, 0, 0);  // <-- Capsule base position (feet)
    let Na__WalkMode__SmoothedFootY                        = 0;          // <-- Eased foot height for smooth stair step-up eye motion
    let Na__WalkMode__VelocityY                            = 0;          // <-- Vertical velocity (units/sec)
    let Na__WalkMode__IsGrounded                           = false;      // <-- Currently touching ground
    let Na__WalkMode__CameraYaw                            = 0;          // <-- Horizontal rotation (radians)
    let Na__WalkMode__CameraPitch                          = 0;          // <-- Vertical rotation (radians)
    let Na__WalkMode__SmoothedForwardInput                 = 0;          // <-- Eased forward throttle [-1, 1]
    let Na__WalkMode__SmoothedStrafeInput                  = 0;          // <-- Eased strafe throttle [-1, 1]
    // ------------------------------------------------------------


    // MODULE VARIABLES | Saved Orbit State (Restored on Deactivate)
    // ------------------------------------------------------------
    const Na__WalkMode__SavedOrbitState                    = {
        cameraPosition   : new THREE.Vector3(),                          // <-- Camera position before walk mode
        cameraQuaternion : new THREE.Quaternion(),                       // <-- Camera quaternion before walk mode
        cameraFov        : 45,                                           // <-- Camera FOV before walk mode
        orbitTarget      : new THREE.Vector3(),                          // <-- Orbit target before walk mode
        focalPoint       : null                                          // <-- Optional 3D focal point used on entry
    };
    // ------------------------------------------------------------


    // MODULE VARIABLES | Collision Data and Broadphase Entries
    // ------------------------------------------------------------
    let Na__WalkMode__CollisionMeshes                      = [];         // <-- Horizontal obstacle meshes (excludes linework, helpers, foliage/decor)
    let Na__WalkMode__GroundMeshes                         = [];         // <-- Downward floor/stair/ground meshes
    let Na__WalkMode__CollisionEntries                     = [];         // <-- Cached broadphase entries: [{ mesh, box, hasBox }]
    let Na__WalkMode__GroundEntries                        = [];         // <-- Cached ground broadphase entries: [{ mesh, box, hasBox }]
    let Na__WalkMode__FallbackGroundY                      = 0;          // <-- Safe datum height used when player is outside finite site plinth
    let Na__WalkMode__BvhHookInstalled                     = false;      // <-- Ensures THREE.Mesh.prototype.raycast is hooked once
    const Na__WalkMode__Raycaster                          = new THREE.Raycaster();  // <-- Reusable raycaster
    if (Na__WalkMode__Raycaster.layers && typeof Na__WalkMode__Raycaster.layers.enable === 'function') {
        Na__WalkMode__Raycaster.layers.enable(1);                        // <-- Include layer-1 architectural glass panes in walk collision
    }
    const Na__WalkMode__RayDirection__Down                 = new THREE.Vector3(0, -1, 0);  // <-- Downward ray direction
    // ------------------------------------------------------------


    // MODULE VARIABLES | Reusable Scratch Objects (Avoid Per-Frame Allocation in Hot Paths)
    // ------------------------------------------------------------
    const Na__WalkMode__Scratch__RayOrigin                 = new THREE.Vector3();         // <-- Reusable raycast origin
    const Na__WalkMode__Scratch__MoveDelta                 = new THREE.Vector3();         // <-- Reusable horizontal move delta
    const Na__WalkMode__Scratch__MoveDirection             = new THREE.Vector3();         // <-- Reusable normalised move direction
    const Na__WalkMode__Scratch__RightPerp                 = new THREE.Vector3();         // <-- Reusable lateral shoulder offset axis
    const Na__WalkMode__Scratch__HitNormal                 = new THREE.Vector3();         // <-- Reusable world-space face-normal scratch
    const Na__WalkMode__Scratch__FloorNormal               = new THREE.Vector3();         // <-- Reusable world-space floor-normal scratch
    const Na__WalkMode__Scratch__SlideVelocity             = new THREE.Vector3();         // <-- Reusable wall-slide velocity
    const Na__WalkMode__Scratch__SlideDirection            = new THREE.Vector3();         // <-- Reusable normalised wall-slide direction
    const Na__WalkMode__Scratch__ResolvedPosition          = new THREE.Vector3();         // <-- Reusable resolved position return value
    const Na__WalkMode__Scratch__Forward                   = new THREE.Vector3();         // <-- Reusable forward vector
    const Na__WalkMode__Scratch__Right                     = new THREE.Vector3();         // <-- Reusable right vector
    const Na__WalkMode__Scratch__MoveVector                = new THREE.Vector3();         // <-- Reusable per-frame movement accumulator
    const Na__WalkMode__Scratch__PreviousPosition          = new THREE.Vector3();         // <-- Reusable snapshot of capsule position before move
    const Na__WalkMode__Scratch__ProposedPosition          = new THREE.Vector3();         // <-- Reusable proposed (unresolved) position
    const Na__WalkMode__Scratch__UpAxis                    = new THREE.Vector3(0, 1, 0);  // <-- World-up reference axis (immutable)
    const Na__WalkMode__Scratch__Euler                     = new THREE.Euler();           // <-- Reusable Euler for camera quaternion
    const Na__WalkMode__Scratch__NormalMatrix              = typeof THREE.Matrix3 === 'function' ? new THREE.Matrix3() : null;
    const Na__WalkMode__Scratch__InstanceMatrix            = typeof THREE.Matrix4 === 'function' ? new THREE.Matrix4() : null;
    const Na__WalkMode__Scratch__Candidates                = [];                          // <-- Reusable broadphase candidate buffer
    const Na__WalkMode__Scratch__HorizCandidates           = [];                          // <-- Reusable swept-capsule candidate buffer
    // ------------------------------------------------------------


    // MODULE VARIABLES | Input State (Set by Desktop/Touch Controls)
    // ------------------------------------------------------------
    let Na__WalkMode__InputForward                         = 0;          // <-- Forward/backward input [-1, 1]
    let Na__WalkMode__InputStrafe                          = 0;          // <-- Left/right strafe input [-1, 1]
    let Na__WalkMode__InputSprint                          = false;      // <-- Sprint modifier active
    let Na__WalkMode__InputYawDelta                        = 0;          // <-- Mouse/touch yaw delta (accumulated per frame)
    let Na__WalkMode__InputPitchDelta                      = 0;          // <-- Mouse/touch pitch delta (accumulated per frame)
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Configuration and Initialization
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Apply Config Values from AppConfig JSON
    // ------------------------------------------------------------
    function Na__WalkMode__ApplyConfig(walkModeConfig) {
        if (!walkModeConfig) return;

        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__EyeHeightMm)) {
            Na__WalkMode__Config__EyeHeightMm = walkModeConfig.Navmode__WalkMode__EyeHeightMm;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__CapsuleHeightMm)) {
            Na__WalkMode__Config__CapsuleHeightMm = walkModeConfig.Navmode__WalkMode__CapsuleHeightMm;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__CapsuleRadiusMm)) {
            Na__WalkMode__Config__CapsuleRadiusMm = walkModeConfig.Navmode__WalkMode__CapsuleRadiusMm;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__HorizontalFovDeg)) {
            Na__WalkMode__Config__HorizontalFovDeg = walkModeConfig.Navmode__WalkMode__HorizontalFovDeg;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__MovementSpeedMmPerSec)) {
            Na__WalkMode__Config__MovementSpeedMmPerSec = walkModeConfig.Navmode__WalkMode__MovementSpeedMmPerSec;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__SprintMultiplier)) {
            Na__WalkMode__Config__SprintMultiplier = walkModeConfig.Navmode__WalkMode__SprintMultiplier;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__AccelerationFactor) && walkModeConfig.Navmode__WalkMode__AccelerationFactor > 0) {
            Na__WalkMode__Config__AccelerationFactor = walkModeConfig.Navmode__WalkMode__AccelerationFactor;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__DecelerationFactor) && walkModeConfig.Navmode__WalkMode__DecelerationFactor > 0) {
            Na__WalkMode__Config__DecelerationFactor = walkModeConfig.Navmode__WalkMode__DecelerationFactor;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__StepUpSmoothingFactor) && walkModeConfig.Navmode__WalkMode__StepUpSmoothingFactor > 0) {
            Na__WalkMode__Config__StepUpSmoothingFactor = walkModeConfig.Navmode__WalkMode__StepUpSmoothingFactor;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__GravityMmPerSecSq)) {
            Na__WalkMode__Config__GravityMmPerSecSq = walkModeConfig.Navmode__WalkMode__GravityMmPerSecSq;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__MaxStepHeightMm)) {
            Na__WalkMode__Config__MaxStepHeightMm = walkModeConfig.Navmode__WalkMode__MaxStepHeightMm;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__MouseSensitivity)) {
            Na__WalkMode__Config__MouseSensitivity = walkModeConfig.Navmode__WalkMode__MouseSensitivity;
        }
        if (Number.isFinite(walkModeConfig.Navmode__WalkMode__DoorProximityThresholdMm)) {
            Na__WalkMode__Config__DoorProximityThresholdMm = walkModeConfig.Navmode__WalkMode__DoorProximityThresholdMm;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Notify Camera Lens UI of Live FOV Update
    // ------------------------------------------------------------
    function Na__WalkMode__NotifyFovChanged() {
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('na-camera-fov-changed'));
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Override Walk Mode FOV (Per-Project Dev Setting)
    // ------------------------------------------------------------
    // Applied next time Walk mode activates. If Walk mode is already active the
    // live camera FOV is updated immediately so the dev sees the change at once.
    // ------------------------------------------------------------
    function Na__WalkMode__SetFovOverride(fovDeg) {
        if (!Number.isFinite(fovDeg) || fovDeg <= 0) return;             // <-- Ignore invalid values
        Na__WalkMode__Config__HorizontalFovDeg = fovDeg;                 // <-- Becomes the active Walk FOV

        if (Na__WalkMode__IsActive() && Na__WalkMode__Camera) {
            Na__WalkMode__Camera.fov = fovDeg;                          // <-- Live update while walking
            Na__WalkMode__Camera.updateProjectionMatrix();
            Na__WalkMode__NotifyFovChanged();
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Convert All Config MM Values to Three.js Units
    // ------------------------------------------------------------
    function Na__WalkMode__ConvertConfigToUnits() {
        Na__WalkMode__Units__EyeHeight           = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__EyeHeightMm);
        Na__WalkMode__Units__CapsuleHeight       = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__CapsuleHeightMm);
        Na__WalkMode__Units__CapsuleRadius       = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__CapsuleRadiusMm);
        Na__WalkMode__Units__MovementSpeedPerSec = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__MovementSpeedMmPerSec);
        Na__WalkMode__Units__GravityPerSecSq     = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__GravityMmPerSecSq);
        Na__WalkMode__Units__MaxStepHeight       = Na__Math__ConvertMmToUnits(Na__WalkMode__Config__MaxStepHeightMm);
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Walk Mode System
    // ------------------------------------------------------------
    function Na__WalkMode__Initialize(scene, camera, rendererDomElement, walkModeConfig) {
        Na__WalkMode__Scene              = scene;
        Na__WalkMode__Camera             = camera;
        Na__WalkMode__RendererDomElement = rendererDomElement;
        Na__WalkMode__Raycaster.camera   = camera;

        Na__WalkMode__ApplyConfig(walkModeConfig);
        Na__WalkMode__ConvertConfigToUnits();
        Na__WalkMode__InstallBvhHook();

        Na__WalkMode__Initialized = true;
        console.log('[WalkMode] Walk mode system initialized');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Collision Mesh Management
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Keyword Substrings That Flag an Object as Collision-Exempt
    // ------------------------------------------------------------
    // Exact match is NOT used because GLB files exported with a project prefix
    // produce names like "NP03__01__OrbitHelperCube__MeshModel__" where the
    // keyword sits in the middle.  Substring matching catches all variants.
    //
    // Dev__DefaultCube  : Programmatic reference/pivot cube created from AppConfig.
    // OrbitHelperCube   : GLB orbit-target cube (may be prefixed e.g. NP03__01__OrbitHelperCube__MeshModel__).
    // ------------------------------------------------------------
    const Na__WalkMode__CollisionExemptKeywords = [
        'Dev__DefaultCube',    // <-- Programmatic dev/pivot reference cube
        'OrbitHelperCube',     // <-- GLB orbit helper cube (handles project-prefixed names)
        'Linetype__'           // <-- Linetype linework: 2D drawing annotation, not rendered in 3D at all
    ];

    // Soft foliage, small interior ornaments, and scale figures: never block walking
    const Na__WalkMode__GhostablePropKeywords = [
        'Decor',               // <-- Rugs, cushions, vases, tableware (52__Proposed__InteriorDecor)
        'Vegetation',          // <-- Trees, shrubs, plant pots, 2D vegetation cards
        'Planting',            // <-- Soft landscaping planting groups
        'Entourage',           // <-- Scale figures and vehicles
        'People'               // <-- Human scale figures
    ];

    // Non-walkable surfaces excluded from downward floor/stair raycasts
    const Na__WalkMode__NonFloorSurfaceKeywords = [
        'Furniture',           // <-- Sofas, chairs, tables, beds (block horizontal walk, never stand on top)
        'Decor',               // <-- Rugs/cushions/ornaments
        'Fixtures',            // <-- Sanitaryware, appliances, kitchen units, light fittings
        'Vegetation',          // <-- Plant pots and foliage
        'Planting',            // <-- Planting beds
        'Entourage',           // <-- Scale figures
        'People',              // <-- Scale figures
        'Roofs',               // <-- Pitched roofs, tiles, ridges (prevents roof-snapping and cuts 40k+ tris)
        'Windows',             // <-- Window sills, mullions, transoms, glazing
        'SiteBoundaries'       // <-- Fences and boundary walls
    ];

    const Na__WalkMode__DynamicInteractiveKeywords = [
        'ADR',
        'MOD',
        'ROT',
        'Door'
    ];
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hook acceleratedRaycast Onto THREE.Mesh Once
    // ------------------------------------------------------------
    function Na__WalkMode__InstallBvhHook() {
        if (Na__WalkMode__BvhHookInstalled) return;
        if (typeof acceleratedRaycast === 'function' && THREE && THREE.Mesh && THREE.Mesh.prototype) {
            THREE.Mesh.prototype.raycast = acceleratedRaycast;
            Na__WalkMode__BvhHookInstalled = true;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Lazily Build MeshBVH on First Nearby Candidate Encounter
    // ------------------------------------------------------------
    function Na__WalkMode__EnsureMeshBvh(mesh) {
        if (typeof MeshBVH !== 'function' || !mesh || !mesh.geometry) return;
        const geometry = mesh.geometry;
        if (geometry.boundsTree) return;
        if (geometry.userData && geometry.userData.na_walkBvhSkipped === true) return;

        // Leave multi-material draw-group geometries untouched (matches ProjectedLinework rule)
        if (!geometry.attributes || !geometry.attributes.position || (geometry.groups && geometry.groups.length > 1)) {
            if (geometry.userData) geometry.userData.na_walkBvhSkipped = true;
            return;
        }

        const triCount = geometry.index
            ? (geometry.index.count / 3)
            : (geometry.attributes.position.count / 3);
        if (triCount < Na__WalkMode__BVH_MIN_TRIANGLES) {
            if (geometry.userData) geometry.userData.na_walkBvhSkipped = true;
            return;
        }

        try {
            geometry.boundsTree = new MeshBVH(geometry);
        } catch {
            if (geometry.userData) geometry.userData.na_walkBvhSkipped = true;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Test Ancestor Chain Against a Keyword List
    // ------------------------------------------------------------
    function Na__WalkMode__HasAncestorKeyword(object, keywords) {
        let current = object;
        while (current) {
            if (typeof current.name === 'string' && current.name.length > 0) {
                for (let i = 0; i < keywords.length; i++) {
                    if (current.name.includes(keywords[i])) return true;
                }
            }
            current = current.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Mesh Is Soft Foliage, Decor, or Billboard
    // ------------------------------------------------------------
    function Na__WalkMode__IsGhostableProp(object) {
        let current = object;
        while (current) {
            if (current.userData && (current.userData.type === 'CameraFollowBillboard' || current.userData.cameraFollow === true)) {
                return true;
            }
            if (typeof current.name === 'string' && current.name.length > 0) {
                for (let i = 0; i < Na__WalkMode__GhostablePropKeywords.length; i++) {
                    if (current.name.includes(Na__WalkMode__GhostablePropKeywords[i])) return true;
                }
            }
            current = current.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Mesh Sits Inside a Dynamic Door Subtree
    // ------------------------------------------------------------
    function Na__WalkMode__IsDynamicSubtree(object) {
        let current = object;
        while (current) {
            if (current.userData && (current.userData.na_interactive === true || current.userData.Na__DoorAssembly === true)) {
                return true;
            }
            if (typeof current.name === 'string' && current.name.length > 0) {
                for (let i = 0; i < Na__WalkMode__DynamicInteractiveKeywords.length; i++) {
                    if (current.name.includes(Na__WalkMode__DynamicInteractiveKeywords[i])) return true;
                }
            }
            current = current.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Mesh Belongs to Non-Floor Props/Surfaces
    // ------------------------------------------------------------
    function Na__WalkMode__IsNonFloorProp(object) {
        return Na__WalkMode__HasAncestorKeyword(object, Na__WalkMode__NonFloorSurfaceKeywords);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether a Mesh Is Exempt from Collision
    // ------------------------------------------------------------
    function Na__WalkMode__IsCollisionExempt(object) {
        return Na__WalkMode__HasAncestorKeyword(object, Na__WalkMode__CollisionExemptKeywords);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Live Ancestor Chain and Material Visibility
    // ------------------------------------------------------------
    function Na__WalkMode__IsMeshCurrentlyCollidable(mesh) {
        let node = mesh;
        while (node) {
            if (node.visible === false) return false;
            node = node.parent;
        }
        const mat = mesh.material;
        if (Array.isArray(mat)) {
            if (mat.length > 0 && mat.every((m) => m && m.visible === false)) return false;
        } else if (mat && mat.visible === false) {
            return false;
        }
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Gather Visible Broadphase Candidates Overlapping a World Box
    // ------------------------------------------------------------
    function Na__WalkMode__GatherBoxCandidates(entries, minX, minY, minZ, maxX, maxY, maxZ, outArray) {
        outArray.length = 0;
        for (let i = 0, len = entries.length; i < len; i++) {
            const entry = entries[i];
            if (entry.hasBox) {
                const b = entry.box;
                if (maxX < b.min.x || minX > b.max.x) continue;
                if (maxZ < b.min.z || minZ > b.max.z) continue;
                if (maxY < b.min.y || minY > b.max.y) continue;
            }
            const mesh = entry.mesh;
            if (!Na__WalkMode__IsMeshCurrentlyCollidable(mesh)) continue;
            Na__WalkMode__EnsureMeshBvh(mesh);
            outArray.push(mesh);
        }
        return outArray;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Extract World-Space Face Normal From a Raycast Hit
    // ------------------------------------------------------------
    function Na__WalkMode__ExtractWorldNormal(hit, outNormal) {
        if (!hit || !hit.face || !hit.face.normal) return null;
        outNormal.copy(hit.face.normal);
        const obj = hit.object;
        if (obj && obj.matrixWorld && Na__WalkMode__Scratch__NormalMatrix && typeof outNormal.applyMatrix3 === 'function') {
            if (obj.isInstancedMesh && typeof hit.instanceId === 'number' && typeof obj.getMatrixAt === 'function' && Na__WalkMode__Scratch__InstanceMatrix) {
                obj.getMatrixAt(hit.instanceId, Na__WalkMode__Scratch__InstanceMatrix);
                Na__WalkMode__Scratch__InstanceMatrix.premultiply(obj.matrixWorld);
                Na__WalkMode__Scratch__NormalMatrix.getNormalMatrix(Na__WalkMode__Scratch__InstanceMatrix);
            } else {
                Na__WalkMode__Scratch__NormalMatrix.getNormalMatrix(obj.matrixWorld);
            }
            outNormal.applyMatrix3(Na__WalkMode__Scratch__NormalMatrix).normalize();
        }
        return outNormal;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Walk Parent Chain to Detect Linework Group Membership
    // ------------------------------------------------------------
    // Mirrors the same defensive guard used in Na__RenderEffect__ProfileLines__.js
    // so the collision system never raycasts against any object that belongs to
    // a linework GLB (visual decoration only - has no physical collision meaning).
    // The tag is set in Na__ModelLoader__MultiModel.js when each linework root is
    // attached to its category group (userData.Na__ModelType = 'linework').
    // ------------------------------------------------------------
    function Na__WalkMode__IsInsideLineworkGroup(object) {
        let node = object;
        while (node) {
            if (node.userData && node.userData.Na__ModelType === 'linework') return true; // <-- Tagged linework root
            node = node.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Collision Meshes from Loaded Model Groups
    // ------------------------------------------------------------
    function Na__WalkMode__SetCollisionMeshes(modelGroupRoot) {
        Na__WalkMode__CollisionMeshes  = [];
        Na__WalkMode__GroundMeshes     = [];
        Na__WalkMode__CollisionEntries = [];
        Na__WalkMode__GroundEntries    = [];

        if (!modelGroupRoot) return;

        Na__WalkMode__InstallBvhHook();
        if (typeof modelGroupRoot.updateMatrixWorld === 'function') {
            modelGroupRoot.updateMatrixWorld(true);
        }

        let rejectedFatLine     = 0;
        let rejectedLineworkGrp = 0;
        let rejectedExempt      = 0;
        let rejectedGhostProps  = 0;

        modelGroupRoot.traverse((child) => {
            if (!child.isMesh) return;                                        // <-- Skip non-mesh nodes
            if (child.isLine2 || child.isLineSegments2) { rejectedFatLine++; return; }     // <-- LineSegments2 sets isMesh=true; their template quad has no collision meaning
            if (Na__WalkMode__IsInsideLineworkGroup(child)) { rejectedLineworkGrp++; return; } // <-- Defensive: any mesh nested inside a linework GLB root
            if (Na__WalkMode__IsCollisionExempt(child)) { rejectedExempt++; return; }      // <-- Skip exempted helper objects (Dev cube, OrbitHelperCube)
            if (Na__WalkMode__IsGhostableProp(child)) { rejectedGhostProps++; return; }    // <-- Skip soft foliage, small decor, and scale figures

            const box = new THREE.Box3();
            let hasBox = false;
            try {
                box.setFromObject(child);
                hasBox = !box.isEmpty() && Number.isFinite(box.min.x);
            } catch {
                hasBox = false;
            }

            if (hasBox && Na__WalkMode__IsDynamicSubtree(child)) {
                box.min.x -= Na__WalkMode__DYNAMIC_DOOR_BOX_PAD;
                box.min.y -= 0.10;
                box.min.z -= Na__WalkMode__DYNAMIC_DOOR_BOX_PAD;
                box.max.x += Na__WalkMode__DYNAMIC_DOOR_BOX_PAD;
                box.max.y += 0.10;
                box.max.z += Na__WalkMode__DYNAMIC_DOOR_BOX_PAD;
            }

            const entry = { mesh : child, box : box, hasBox : hasBox };
            Na__WalkMode__CollisionMeshes.push(child);
            Na__WalkMode__CollisionEntries.push(entry);

            if (!Na__WalkMode__IsNonFloorProp(child)) {
                Na__WalkMode__GroundMeshes.push(child);
                Na__WalkMode__GroundEntries.push(entry);
            }
        });

        if (Na__WalkMode__GroundEntries.length === 0 && Na__WalkMode__CollisionEntries.length > 0) {
            Na__WalkMode__GroundMeshes  = Na__WalkMode__CollisionMeshes.slice();
            Na__WalkMode__GroundEntries = Na__WalkMode__CollisionEntries.slice();
        }

        // Probe ground near model origin for safe fallback outside finite site plinths
        const originGroundY = Na__WalkMode__RaycastGround(0, 0, 2.2);
        Na__WalkMode__FallbackGroundY = (originGroundY !== null && originGroundY >= -3 && originGroundY <= 3)
            ? originGroundY
            : 0;

        console.log(
            `[WalkMode] Collision meshes set: ${Na__WalkMode__CollisionMeshes.length} obstacle / ${Na__WalkMode__GroundMeshes.length} ground `
            + `(rejected: ${rejectedFatLine} fat-lines, ${rejectedLineworkGrp} linework-grouped, ${rejectedExempt} exempt, ${rejectedGhostProps} soft-props)`
        );
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Ground Detection and Gravity
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Raycast Downward to Find Ground Height
    // ------------------------------------------------------------
    function Na__WalkMode__RaycastGround(positionX, positionZ, startHeight) {
        const groundEntries = Na__WalkMode__GroundEntries.length > 0
            ? Na__WalkMode__GroundEntries
            : Na__WalkMode__CollisionEntries;
        if (groundEntries.length === 0) return null;

        const rayFar = Math.max(50, Math.abs(startHeight) + 50);
        const candidates = Na__WalkMode__GatherBoxCandidates(
            groundEntries,
            positionX - 0.05,
            startHeight - rayFar,
            positionZ - 0.05,
            positionX + 0.05,
            startHeight + 0.05,
            positionZ + 0.05,
            Na__WalkMode__Scratch__Candidates
        );
        if (candidates.length === 0) return null;

        Na__WalkMode__Scratch__RayOrigin.set(positionX, startHeight, positionZ);                         // <-- Reused scratch (no allocation)
        Na__WalkMode__Raycaster.set(Na__WalkMode__Scratch__RayOrigin, Na__WalkMode__RayDirection__Down); // <-- Raycaster internally copies origin/direction
        Na__WalkMode__Raycaster.far = rayFar;
        Na__WalkMode__Raycaster.firstHitOnly = false;                                                    // <-- Inspect hits along vertical line so grazed walls never mask floors

        const intersections = Na__WalkMode__Raycaster.intersectObjects(candidates, false);

        for (let i = 0; i < intersections.length; i++) {
            const hit = intersections[i];
            if (hit.object && hit.object.geometry && hit.face) {
                const worldNormal = Na__WalkMode__ExtractWorldNormal(hit, Na__WalkMode__Scratch__FloorNormal);
                if (worldNormal && Math.abs(worldNormal.y) < Na__WalkMode__MIN_FLOOR_NORMAL_Y) {
                    continue;                                                                            // <-- Reject steep/vertical wall faces
                }
            }
            return hit.point.y;
        }

        return null;
    }
    // ------------------------------------------------------------


    // MODULE VARIABLES | Pre-Computed Ground Probe Offsets (Cross Pattern)
    // ------------------------------------------------------------
    // Lazily populated on first DetectGroundHeight call (after units are known).
    // Flat numeric pairs to avoid per-call object literal allocation.
    // ------------------------------------------------------------
    let Na__WalkMode__GroundProbeOffsetsX = null;
    let Na__WalkMode__GroundProbeOffsetsZ = null;
    // ------------------------------------------------------------


    // HELPER FUNCTION | Multi-Ray Ground Detection (Cross Pattern for Ledge Stability)
    // ------------------------------------------------------------
    // During active walking (centerOnly === false), starts the downward ray at
    // currentFootY + MaxStepHeight + RAYCAST_DOWN_OFFSET so overhangs, window
    // sills, upper stair flights, and door heads above step height are invisible
    // to ground detection. Peripheral cross-probes run only when the centre ray
    // misses or drops below the current floor plane (stair edge / threshold gap).
    // ------------------------------------------------------------
    function Na__WalkMode__DetectGroundHeight(capsuleX, capsuleZ, currentFootY, centerOnly = false) {
        if (Na__WalkMode__GroundProbeOffsetsX === null) {
            const r = Na__WalkMode__Units__CapsuleRadius * 0.5;
            Na__WalkMode__GroundProbeOffsetsX = [ 0,  r, -r,  0,  0 ];                                   // <-- Cross pattern: center + 4 cardinals
            Na__WalkMode__GroundProbeOffsetsZ = [ 0,  0,  0,  r, -r ];
        }

        const rayStartY = centerOnly
            ? (currentFootY + Math.min(Math.max(Na__WalkMode__Units__EyeHeight, 1.0), 1.65))
            : (currentFootY + Na__WalkMode__Units__MaxStepHeight + Na__WalkMode__RAYCAST_DOWN_OFFSET);

        const centerY = Na__WalkMode__RaycastGround(capsuleX, capsuleZ, rayStartY);

        if (centerY !== null) {
            if (centerOnly || centerY >= currentFootY - Na__WalkMode__RAYCAST_DOWN_OFFSET) {
                return centerY;                                                                          // <-- Solid floor directly beneath centre foot
            }
        }

        const offsetsX       = Na__WalkMode__GroundProbeOffsetsX;
        const offsetsZ       = Na__WalkMode__GroundProbeOffsetsZ;
        const maxPeripheralY = (centerY !== null)
            ? centerY + Na__WalkMode__Units__MaxStepHeight
            : (currentFootY + Na__WalkMode__Units__MaxStepHeight + Na__WalkMode__RAYCAST_DOWN_OFFSET);
        let bestGroundY      = centerY;

        for (let i = 1; i < 5; i++) {
            const groundY = Na__WalkMode__RaycastGround(capsuleX + offsetsX[i], capsuleZ + offsetsZ[i], rayStartY);
            if (groundY !== null && groundY <= maxPeripheralY && (bestGroundY === null || groundY > bestGroundY)) {
                bestGroundY = groundY;
            }
        }

        if (bestGroundY === null && Na__WalkMode__CollisionMeshes.length > 0) {
            return Na__WalkMode__FallbackGroundY;                                                        // <-- Prevent void free-fall outside site plinth
        }

        return bestGroundY;
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply Gravity and Ground Snapping
    // ------------------------------------------------------------
    function Na__WalkMode__ApplyGravity(deltaSec) {
        if (Na__WalkMode__CollisionMeshes.length === 0) {
            Na__WalkMode__IsGrounded = true;
            return;
        }

        const isHorizontallyIdle = Na__WalkMode__InputForward === 0
            && Na__WalkMode__InputStrafe === 0
            && Math.abs(Na__WalkMode__SmoothedForwardInput) <= Na__WalkMode__STOP_EPSILON
            && Math.abs(Na__WalkMode__SmoothedStrafeInput) <= Na__WalkMode__STOP_EPSILON;

        if (Na__WalkMode__IsGrounded
            && Na__WalkMode__VelocityY === 0
            && isHorizontallyIdle) {
            return;
        }

        const groundY = Na__WalkMode__DetectGroundHeight(
            Na__WalkMode__CapsulePosition.x,
            Na__WalkMode__CapsulePosition.z,
            Na__WalkMode__CapsulePosition.y,
            false
        );

        if (groundY !== null) {
            const feetAboveGround = Na__WalkMode__CapsulePosition.y - groundY;
            const maxSnapDown     = Na__WalkMode__IsGrounded
                ? Math.min(Na__WalkMode__Units__MaxStepHeight * 0.65, 0.26)
                : Na__WalkMode__RAYCAST_DOWN_OFFSET;

            if (feetAboveGround >= -Na__WalkMode__Units__MaxStepHeight
                && feetAboveGround <= maxSnapDown
                && Na__WalkMode__VelocityY <= 0) {
                Na__WalkMode__CapsulePosition.y = groundY;
                Na__WalkMode__VelocityY         = 0;
                Na__WalkMode__IsGrounded        = true;
                return;
            }
        }

        Na__WalkMode__VelocityY -= Na__WalkMode__Units__GravityPerSecSq * deltaSec;
        Na__WalkMode__VelocityY = Math.max(Na__WalkMode__VelocityY, -Na__WalkMode__TERMINAL_VELOCITY);
        Na__WalkMode__CapsulePosition.y += Na__WalkMode__VelocityY * deltaSec;

        if (groundY !== null && Na__WalkMode__CapsulePosition.y < groundY) {
            Na__WalkMode__CapsulePosition.y = groundY;
            Na__WalkMode__VelocityY         = 0;
            Na__WalkMode__IsGrounded        = true;
        } else {
            Na__WalkMode__IsGrounded = false;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Horizontal Collision Detection (Wall + Stair Stepping)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Raycast Horizontal Collision at Given Height
    // ------------------------------------------------------------
    function Na__WalkMode__RaycastHorizontal(origin, direction, maxDistance, prefilteredCandidates = null) {
        if (Na__WalkMode__CollisionEntries.length === 0) return null;

        let candidates = prefilteredCandidates;
        if (!candidates) {
            const endX = origin.x + direction.x * maxDistance;
            const endY = origin.y + direction.y * maxDistance;
            const endZ = origin.z + direction.z * maxDistance;
            candidates = Na__WalkMode__GatherBoxCandidates(
                Na__WalkMode__CollisionEntries,
                Math.min(origin.x, endX) - 0.05,
                Math.min(origin.y, endY) - 0.05,
                Math.min(origin.z, endZ) - 0.05,
                Math.max(origin.x, endX) + 0.05,
                Math.max(origin.y, endY) + 0.05,
                Math.max(origin.z, endZ) + 0.05,
                Na__WalkMode__Scratch__Candidates
            );
        }
        if (candidates.length === 0) return null;

        Na__WalkMode__Raycaster.set(origin, direction);
        Na__WalkMode__Raycaster.far = maxDistance;
        Na__WalkMode__Raycaster.firstHitOnly = true;

        const intersections = Na__WalkMode__Raycaster.intersectObjects(candidates, false);

        if (intersections.length > 0) {
            return intersections[0];
        }

        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Verify Whether a Low Obstacle Hit Is a Climbable Architectural Step
    // ------------------------------------------------------------
    // Because capsuleRadius (240 to 280 mm) is wider than a standard stair tread
    // going (220 to 250 mm), horizontal foot/shin rays hit the next riser up to
    // one full capsuleRadius before proposedPosition crosses onto that tread.
    // Probing walkable GroundEntries 60 mm and 160 mm past the hit point finds
    // the raised stair tread while still rejecting walls, sofas, and low tables
    // (excluded from GroundEntries, where ground past the hit remains at footY).
    // Returns the resolved footY for (targetX, targetZ), or null if not a step.
    // ------------------------------------------------------------
    function Na__WalkMode__TryResolveStepUp(lowHit, startX, startZ, targetX, targetZ, dir, footY, capsuleRadius, capsuleHeight, horizCandidates) {
        const maxStep       = Na__WalkMode__Units__MaxStepHeight;
        const stepProbeTopY = footY + maxStep + 0.12;

        let treadY = Na__WalkMode__RaycastGround(targetX, targetZ, stepProbeTopY);
        if (treadY === null || treadY <= footY + 0.008 || (treadY - footY) > maxStep) {
            const lookDist1 = lowHit.distance + 0.06;
            treadY = Na__WalkMode__RaycastGround(
                startX + dir.x * lookDist1,
                startZ + dir.z * lookDist1,
                stepProbeTopY
            );
        }
        if (treadY === null || treadY <= footY + 0.008 || (treadY - footY) > maxStep) {
            const lookDist2 = lowHit.distance + 0.16;
            treadY = Na__WalkMode__RaycastGround(
                startX + dir.x * lookDist2,
                startZ + dir.z * lookDist2,
                stepProbeTopY
            );
        }

        if (treadY === null || treadY <= footY + 0.008 || (treadY - footY) > maxStep) {
            return null;                                                                                 // <-- Not a climbable floor/stair step
        }

        // Verify upper-body clearance at the stepped height so we never step into a wall or low soffit
        const rayOrigin       = Na__WalkMode__Scratch__RayOrigin;
        const steppedMidY     = treadY + Math.max(capsuleHeight * 0.5, maxStep + 0.25);
        const steppedHeadY    = treadY + capsuleHeight * 0.9;

        rayOrigin.set(targetX, steppedMidY, targetZ);
        const midClearHit = Na__WalkMode__RaycastHorizontal(rayOrigin, dir, capsuleRadius, horizCandidates);
        if (midClearHit && midClearHit.distance < capsuleRadius) return null;

        rayOrigin.set(targetX, steppedHeadY, targetZ);
        const headClearHit = Na__WalkMode__RaycastHorizontal(rayOrigin, dir, capsuleRadius, horizCandidates);
        if (headClearHit && headClearHit.distance < capsuleRadius) return null;

        // Lift capsule base as soon as targetX/targetZ crosses onto the raised tread;
        // while still crossing the capsuleRadius approach gap, keep footY and allow forward progress.
        const groundAtTarget = Na__WalkMode__RaycastGround(targetX, targetZ, stepProbeTopY);
        if (groundAtTarget !== null
            && groundAtTarget > footY + 0.008
            && (groundAtTarget - footY) <= maxStep) {
            return groundAtTarget;
        }

        return footY;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Attempt Verified Horizontal Wall Slide Against a Candidate XZ Normal
    // ------------------------------------------------------------
    // Projects moveDelta onto the tangent plane of candidateNormal, verifies
    // waist, head, and low step-zone clearance along the resulting slide
    // direction (allowing stair step-up when sliding along a stairwell wall or
    // balustrade), and writes the valid target into Scratch__ResolvedPosition.
    // Returns Scratch__ResolvedPosition on success, or null if blocked.
    // ------------------------------------------------------------
    function Na__WalkMode__TrySlideWithNormal(
        candidateNormal,
        moveDelta,
        moveDirection,
        previousPosition,
        proposedY,
        footY,
        ankleHeight,
        shinHeight,
        waistHeight,
        headHeight,
        capsuleRadius,
        capsuleHeight,
        horizCandidates
    ) {
        candidateNormal.y = 0;
        const normalLen = candidateNormal.length();
        if (normalLen <= 1e-5) return null;

        candidateNormal.multiplyScalar(1 / normalLen);
        if (candidateNormal.dot(moveDirection) > 0) {
            candidateNormal.negate();                                                                    // <-- Ensure normal faces outward toward walker
        }

        const intoWall      = moveDelta.dot(candidateNormal);
        const slideVelocity = Na__WalkMode__Scratch__SlideVelocity.copy(moveDelta);
        if (intoWall < 0) {
            slideVelocity.addScaledVector(candidateNormal, -intoWall);
        }

        const slideDist = Math.hypot(slideVelocity.x, slideVelocity.z);
        if (slideDist <= 0.0001) return null;

        const slideDir     = Na__WalkMode__Scratch__SlideDirection.set(slideVelocity.x, 0, slideVelocity.z).normalize();
        const slideRayDist = slideDist + capsuleRadius;
        const rayOrigin    = Na__WalkMode__Scratch__RayOrigin;

        rayOrigin.set(previousPosition.x, waistHeight, previousPosition.z);
        const slideWaistHit = Na__WalkMode__RaycastHorizontal(rayOrigin, slideDir, slideRayDist, horizCandidates);
        rayOrigin.set(previousPosition.x, headHeight, previousPosition.z);
        const slideHeadHit  = Na__WalkMode__RaycastHorizontal(rayOrigin, slideDir, slideRayDist, horizCandidates);

        let allowedSlide = slideDist;
        if (slideWaistHit && slideWaistHit.distance < slideRayDist) {
            allowedSlide = Math.min(allowedSlide, Math.max(0, slideWaistHit.distance - capsuleRadius));
        }
        if (slideHeadHit && slideHeadHit.distance < slideRayDist) {
            allowedSlide = Math.min(allowedSlide, Math.max(0, slideHeadHit.distance - capsuleRadius));
        }
        if (allowedSlide <= 0.0001) return null;

        const slideTargetX    = previousPosition.x + slideDir.x * allowedSlide;
        const slideTargetZ    = previousPosition.z + slideDir.z * allowedSlide;
        const lowSlideRayDist = allowedSlide + capsuleRadius;

        rayOrigin.set(previousPosition.x, ankleHeight, previousPosition.z);
        let slideLowHit = Na__WalkMode__RaycastHorizontal(rayOrigin, slideDir, lowSlideRayDist, horizCandidates);
        if (!slideLowHit) {
            rayOrigin.set(previousPosition.x, shinHeight, previousPosition.z);
            slideLowHit = Na__WalkMode__RaycastHorizontal(rayOrigin, slideDir, lowSlideRayDist, horizCandidates);
        }

        if (!slideLowHit || slideLowHit.distance >= lowSlideRayDist) {
            return Na__WalkMode__Scratch__ResolvedPosition.set(slideTargetX, proposedY, slideTargetZ);
        }

        // Sliding along a stairwell wall or balustrade into a stair riser: allow step-up along slideDir
        const slideStepFootY = Na__WalkMode__TryResolveStepUp(
            slideLowHit,
            previousPosition.x,
            previousPosition.z,
            slideTargetX,
            slideTargetZ,
            slideDir,
            footY,
            capsuleRadius,
            capsuleHeight,
            horizCandidates
        );
        if (slideStepFootY !== null) {
            Na__WalkMode__CapsulePosition.y = slideStepFootY;
            return Na__WalkMode__Scratch__ResolvedPosition.set(slideTargetX, slideStepFootY, slideTargetZ);
        }

        const clampedLowSlide = Math.max(0, slideLowHit.distance - capsuleRadius);
        if (clampedLowSlide > 0.0001) {
            return Na__WalkMode__Scratch__ResolvedPosition.set(
                previousPosition.x + slideDir.x * clampedLowSlide,
                proposedY,
                previousPosition.z + slideDir.z * clampedLowSlide
            );
        }

        return null;
    }
    // ------------------------------------------------------------
    // FUNCTION | Resolve Horizontal Collisions with Stair Stepping and Verified Wall Slide
    // ------------------------------------------------------------
    function Na__WalkMode__ResolveHorizontalCollisions(proposedPosition, previousPosition) {
        const moveDelta = Na__WalkMode__Scratch__MoveDelta.subVectors(proposedPosition, previousPosition); // <-- Reused scratch (no allocation)
        moveDelta.y = 0;
        const moveDistance = moveDelta.length();

        if (moveDistance < 0.0001) return proposedPosition;
        if (Na__WalkMode__CollisionEntries.length === 0) return proposedPosition;

        const moveDirection = Na__WalkMode__Scratch__MoveDirection.copy(moveDelta).normalize();           // <-- Reused scratch (no allocation)
        const capsuleRadius = Na__WalkMode__Units__CapsuleRadius;
        const capsuleHeight = Na__WalkMode__Units__CapsuleHeight;
        const maxStep       = Na__WalkMode__Units__MaxStepHeight;
        const rayDistance   = moveDistance + capsuleRadius;
        const footY         = Na__WalkMode__CapsulePosition.y;

        // Broadphase pass once for the swept capsule volume (including look-ahead step probe range)
        const reachPad = rayDistance + capsuleRadius + 0.20;
        const horizCandidates = Na__WalkMode__GatherBoxCandidates(
            Na__WalkMode__CollisionEntries,
            Math.min(previousPosition.x, proposedPosition.x) - reachPad,
            footY - 0.05,
            Math.min(previousPosition.z, proposedPosition.z) - reachPad,
            Math.max(previousPosition.x, proposedPosition.x) + reachPad,
            footY + capsuleHeight + maxStep + 0.15,
            Math.max(previousPosition.z, proposedPosition.z) + reachPad,
            Na__WalkMode__Scratch__HorizCandidates
        );

        if (horizCandidates.length === 0) return proposedPosition;

        const ankleHeight = footY + 0.06;
        const shinHeight  = footY + Math.min(0.22, maxStep * 0.6);
        const waistHeight = footY + Math.max(capsuleHeight * 0.5, maxStep + 0.25);
        const headHeight  = footY + capsuleHeight * 0.9;

        const rayOrigin           = Na__WalkMode__Scratch__RayOrigin;
        let lowBlockingHit        = null;
        let closestLowClearance   = Infinity;
        let upperBlockingHit      = null;
        let closestUpperClearance = Infinity;

        // 1. Low step-zone probes (ankle + shin, catching both closed risers and open-riser floating treads)
        for (let i = 0; i < 2; i++) {
            const rayHeight = (i === 0) ? ankleHeight : shinHeight;
            rayOrigin.set(previousPosition.x, rayHeight, previousPosition.z);
            const hit = Na__WalkMode__RaycastHorizontal(rayOrigin, moveDirection, rayDistance, horizCandidates);
            if (hit && hit.distance < rayDistance) {
                const clearance = hit.distance - capsuleRadius;
                if (clearance < closestLowClearance) {
                    closestLowClearance = clearance;
                    lowBlockingHit      = hit;
                }
            }
        }

        // 2. Upper-body centre probes (waist + head)
        for (let i = 0; i < 2; i++) {
            const rayHeight = (i === 0) ? waistHeight : headHeight;
            rayOrigin.set(previousPosition.x, rayHeight, previousPosition.z);
            const hit = Na__WalkMode__RaycastHorizontal(rayOrigin, moveDirection, rayDistance, horizCandidates);
            if (hit && hit.distance < rayDistance) {
                const clearance = hit.distance - capsuleRadius;
                if (clearance < closestUpperClearance) {
                    closestUpperClearance = clearance;
                    upperBlockingHit      = hit;
                }
            }
        }

        // 3. Angled left/right whisker feelers (+/- 35 deg at waist height) gated by inward normal dot-product
        // Keeps full capsuleRadius clearance on shallow grazing approaches to walls/balustrades without ever snagging parallel slides
        const rightPerp = Na__WalkMode__Scratch__RightPerp.set(-moveDirection.z, 0, moveDirection.x);
        const whiskerDir = Na__WalkMode__Scratch__SlideDirection;

        for (let side = -1; side <= 1; side += 2) {
            whiskerDir.set(
                moveDirection.x + rightPerp.x * (Na__WalkMode__WHISKER_TAN_RATIO * side),
                0,
                moveDirection.z + rightPerp.z * (Na__WalkMode__WHISKER_TAN_RATIO * side)
            ).normalize();
            rayOrigin.set(previousPosition.x, waistHeight, previousPosition.z);
            const hit = Na__WalkMode__RaycastHorizontal(rayOrigin, whiskerDir, rayDistance, horizCandidates);
            if (hit && hit.distance < rayDistance) {
                const hitNormal = Na__WalkMode__ExtractWorldNormal(hit, Na__WalkMode__Scratch__HitNormal);
                if (hitNormal) {
                    hitNormal.y = 0;
                    if (hitNormal.lengthSq() > 1e-8) {
                        hitNormal.normalize();
                        if (hitNormal.dot(whiskerDir) > 0) hitNormal.negate();
                        if (moveDirection.dot(hitNormal) >= -0.02) {
                            continue;                                                                    // <-- Moving parallel or away from side wall: never snag
                        }
                    }
                }
                const clearance = hit.distance - capsuleRadius;
                if (clearance < closestUpperClearance) {
                    closestUpperClearance = clearance;
                    upperBlockingHit      = hit;
                }
            }
        }

        if (!lowBlockingHit && !upperBlockingHit) return proposedPosition;

        // 4. Direct stair / threshold step-up when only low step-zone rays were hit
        if (lowBlockingHit && !upperBlockingHit) {
            const steppedFootY = Na__WalkMode__TryResolveStepUp(
                lowBlockingHit,
                previousPosition.x,
                previousPosition.z,
                proposedPosition.x,
                proposedPosition.z,
                moveDirection,
                footY,
                capsuleRadius,
                capsuleHeight,
                horizCandidates
            );
            if (steppedFootY !== null) {
                proposedPosition.y              = steppedFootY;
                Na__WalkMode__CapsulePosition.y = steppedFootY;
                return proposedPosition;
            }
        }

        // 5. World-space wall slide (prefers upper-body wall/handrail normal, with radial post/spindle fallback)
        const primaryWallHit = upperBlockingHit || lowBlockingHit;
        const worldNormal    = Na__WalkMode__ExtractWorldNormal(primaryWallHit, Na__WalkMode__Scratch__HitNormal);
        if (worldNormal) {
            const slidByFace = Na__WalkMode__TrySlideWithNormal(
                worldNormal,
                moveDelta,
                moveDirection,
                previousPosition,
                proposedPosition.y,
                footY,
                ankleHeight,
                shinHeight,
                waistHeight,
                headHeight,
                capsuleRadius,
                capsuleHeight,
                horizCandidates
            );
            if (slidByFace) return slidByFace;
        }

        // Fallback for thin balusters/spindles, columns, and door-jamb edges where ray hit the narrow front face
        if (primaryWallHit && primaryWallHit.point) {
            const radialNormal = Na__WalkMode__Scratch__HitNormal.set(
                previousPosition.x - primaryWallHit.point.x,
                0,
                previousPosition.z - primaryWallHit.point.z
            );
            const slidByRadial = Na__WalkMode__TrySlideWithNormal(
                radialNormal,
                moveDelta,
                moveDirection,
                previousPosition,
                proposedPosition.y,
                footY,
                ankleHeight,
                shinHeight,
                waistHeight,
                headHeight,
                capsuleRadius,
                capsuleHeight,
                horizCandidates
            );
            if (slidByRadial) return slidByRadial;
        }

        return Na__WalkMode__Scratch__ResolvedPosition.set(previousPosition.x, proposedPosition.y, previousPosition.z);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Camera Look (Yaw / Pitch)
// -----------------------------------------------------------------------------

    // FUNCTION | Apply Camera Look Rotation from Input Deltas
    // ------------------------------------------------------------
    function Na__WalkMode__ApplyCameraLook() {
        Na__WalkMode__CameraYaw   -= Na__WalkMode__InputYawDelta;
        Na__WalkMode__CameraPitch -= Na__WalkMode__InputPitchDelta;

        Na__WalkMode__CameraPitch = Math.max(
            -Na__WalkMode__PITCH_CLAMP_RAD,
            Math.min(Na__WalkMode__PITCH_CLAMP_RAD, Na__WalkMode__CameraPitch)
        );

        Na__WalkMode__InputYawDelta   = 0;
        Na__WalkMode__InputPitchDelta = 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Smooth Foot Height Towards Physics Capsule Base
    // ------------------------------------------------------------
    function Na__WalkMode__UpdateSmoothedFootHeight(deltaSec) {
        const targetY   = Na__WalkMode__CapsulePosition.y;
        const footDelta = targetY - Na__WalkMode__SmoothedFootY;

        if (Math.abs(footDelta) <= 1e-5) {
            Na__WalkMode__SmoothedFootY = targetY;
            return;
        }

        const maxSmoothRange = Na__WalkMode__Units__MaxStepHeight + 0.06;
        const shouldSmooth   = (footDelta > 0 && footDelta <= maxSmoothRange)
            || (footDelta < 0 && Na__WalkMode__IsGrounded && -footDelta <= maxSmoothRange);

        if (shouldSmooth && deltaSec > 0) {
            const t = 1 - Math.exp(-Na__WalkMode__Config__StepUpSmoothingFactor * deltaSec);
            Na__WalkMode__SmoothedFootY += footDelta * t;
            if (Math.abs(targetY - Na__WalkMode__SmoothedFootY) < 0.0005) {
                Na__WalkMode__SmoothedFootY = targetY;
            }
        } else {
            Na__WalkMode__SmoothedFootY = targetY;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Update Camera Position and Rotation from Capsule State
    // ------------------------------------------------------------
    function Na__WalkMode__UpdateCameraFromCapsule() {
        if (!Na__WalkMode__Camera) return;

        Na__WalkMode__Camera.position.set(
            Na__WalkMode__CapsulePosition.x,
            Na__WalkMode__SmoothedFootY + Na__WalkMode__Units__EyeHeight,
            Na__WalkMode__CapsulePosition.z
        );

        Na__WalkMode__Scratch__Euler.set(Na__WalkMode__CameraPitch, Na__WalkMode__CameraYaw, 0, 'YXZ');  // <-- Reused scratch Euler (no allocation)
        Na__WalkMode__Camera.quaternion.setFromEuler(Na__WalkMode__Scratch__Euler);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Movement Processing
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Asymmetric Exponential Throttle Step (Gentle Start, Crisp Stop)
    // ------------------------------------------------------------
    function Na__WalkMode__StepThrottle(current, target, accelFactor, decelFactor, deltaSec) {
        const isBraking = Math.abs(target) < Na__WalkMode__VELOCITY_EPSILON
            || (current !== 0 && current * target < 0)
            || Math.abs(target) < Math.abs(current);
        const rate = isBraking ? decelFactor : accelFactor;
        const t    = 1 - Math.exp(-rate * deltaSec);
        const next = current + (target - current) * t;
        if (Math.abs(target) < Na__WalkMode__VELOCITY_EPSILON && Math.abs(next) < Na__WalkMode__STOP_EPSILON) {
            return 0;
        }
        return next;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Soft-Start Quadratic Throttle Response Curve
    // ------------------------------------------------------------
    function Na__WalkMode__ApplyThrottleCurve(smoothed) {
        const absVal = Math.abs(smoothed);
        if (absVal <= Na__WalkMode__VELOCITY_EPSILON) return 0;
        return smoothed * (Na__WalkMode__THROTTLE_MIN_SLOPE + (1 - Na__WalkMode__THROTTLE_MIN_SLOPE) * absVal);
    }
    // ------------------------------------------------------------


    // FUNCTION | Process Movement Input and Apply Physics
    // ------------------------------------------------------------
    function Na__WalkMode__ProcessMovement(deltaSec) {
        const accelFactor = Na__WalkMode__Config__AccelerationFactor;
        const decelFactor = Na__WalkMode__Config__DecelerationFactor;

        Na__WalkMode__SmoothedForwardInput = Na__WalkMode__StepThrottle(
            Na__WalkMode__SmoothedForwardInput,
            Na__WalkMode__InputForward,
            accelFactor,
            decelFactor,
            deltaSec
        );
        Na__WalkMode__SmoothedStrafeInput = Na__WalkMode__StepThrottle(
            Na__WalkMode__SmoothedStrafeInput,
            Na__WalkMode__InputStrafe,
            accelFactor,
            decelFactor,
            deltaSec
        );

        let effForward = Na__WalkMode__ApplyThrottleCurve(Na__WalkMode__SmoothedForwardInput);
        let effStrafe  = Na__WalkMode__ApplyThrottleCurve(Na__WalkMode__SmoothedStrafeInput);

        // FAST PATH | No active or decaying movement -> no collision work
        if (Math.abs(effForward) <= Na__WalkMode__VELOCITY_EPSILON && Math.abs(effStrafe) <= Na__WalkMode__VELOCITY_EPSILON) {
            return;
        }

        const horizMag = Math.hypot(effForward, effStrafe);
        if (horizMag > 1.0) {
            effForward /= horizMag;
            effStrafe  /= horizMag;
        }

        const forward = Na__WalkMode__Scratch__Forward.set(0, 0, -1)
            .applyAxisAngle(Na__WalkMode__Scratch__UpAxis, Na__WalkMode__CameraYaw);                     // <-- Reused scratch

        const right = Na__WalkMode__Scratch__Right.copy(forward)
            .cross(Na__WalkMode__Scratch__UpAxis)
            .normalize();                                                                                // <-- Reused scratch

        let speed = Na__WalkMode__Units__MovementSpeedPerSec;
        if (Na__WalkMode__InputSprint) {
            speed *= Na__WalkMode__Config__SprintMultiplier;
        }

        const moveVector = Na__WalkMode__Scratch__MoveVector.set(0, 0, 0);                               // <-- Reused scratch (zeroed every frame)
        moveVector.x = forward.x * effForward * speed * deltaSec
                     + right.x   * effStrafe  * speed * deltaSec;
        moveVector.z = forward.z * effForward * speed * deltaSec
                     + right.z   * effStrafe  * speed * deltaSec;

        if (moveVector.x !== 0 || moveVector.z !== 0) {
            const previousPosition = Na__WalkMode__Scratch__PreviousPosition.copy(Na__WalkMode__CapsulePosition);   // <-- Reused scratch
            const proposedPosition = Na__WalkMode__Scratch__ProposedPosition.set(                                  // <-- Reused scratch
                Na__WalkMode__CapsulePosition.x + moveVector.x,
                Na__WalkMode__CapsulePosition.y,
                Na__WalkMode__CapsulePosition.z + moveVector.z
            );

            const resolvedPosition = Na__WalkMode__ResolveHorizontalCollisions(proposedPosition, previousPosition);

            Na__WalkMode__CapsulePosition.x = resolvedPosition.x;
            Na__WalkMode__CapsulePosition.y = resolvedPosition.y;
            Na__WalkMode__CapsulePosition.z = resolvedPosition.z;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Activate / Deactivate Walk Mode
// -----------------------------------------------------------------------------

    // FUNCTION | Activate Walk Mode (Switch from Orbit to Walk)
    // ------------------------------------------------------------
    function Na__WalkMode__Activate(orbitControls) {
        if (!Na__WalkMode__Initialized) {
            console.warn('[WalkMode] Cannot activate: system not initialized');
            return false;
        }
        if (Na__WalkMode__Active) {
            console.warn('[WalkMode] Already active');
            return false;
        }

        Na__WalkMode__SavedOrbitState.cameraPosition.copy(Na__WalkMode__Camera.position);
        Na__WalkMode__SavedOrbitState.cameraQuaternion.copy(Na__WalkMode__Camera.quaternion);
        Na__WalkMode__SavedOrbitState.cameraFov = Na__WalkMode__Camera.fov;
        if (orbitControls && orbitControls.target) {
            Na__WalkMode__SavedOrbitState.orbitTarget.copy(orbitControls.target);
        }

        if (orbitControls) {
            orbitControls.enabled = false;
        }

        Na__WalkMode__Camera.fov = Na__WalkMode__Config__HorizontalFovDeg;
        Na__WalkMode__Camera.updateProjectionMatrix();
        Na__WalkMode__NotifyFovChanged();

        Na__WalkMode__CapsulePosition.set(
            Na__WalkMode__Camera.position.x,
            Na__WalkMode__Camera.position.y - Na__WalkMode__Units__EyeHeight,
            Na__WalkMode__Camera.position.z
        );

        const groundY = Na__WalkMode__DetectGroundHeight(
            Na__WalkMode__CapsulePosition.x,
            Na__WalkMode__CapsulePosition.z,
            Na__WalkMode__CapsulePosition.y,
            true
        );

        if (groundY !== null) {
            Na__WalkMode__CapsulePosition.y = groundY;
        }

        const euler = new THREE.Euler().setFromQuaternion(Na__WalkMode__Camera.quaternion, 'YXZ');
        Na__WalkMode__CameraYaw   = euler.y;
        Na__WalkMode__CameraPitch = Math.max(
            -Na__WalkMode__PITCH_CLAMP_RAD,
            Math.min(Na__WalkMode__PITCH_CLAMP_RAD, euler.x)
        );

        Na__WalkMode__VelocityY            = 0;
        Na__WalkMode__IsGrounded           = (groundY !== null);
        Na__WalkMode__SmoothedFootY        = Na__WalkMode__CapsulePosition.y;

        Na__WalkMode__InputForward         = 0;
        Na__WalkMode__InputStrafe          = 0;
        Na__WalkMode__InputSprint          = false;
        Na__WalkMode__InputYawDelta        = 0;
        Na__WalkMode__InputPitchDelta      = 0;
        Na__WalkMode__SmoothedForwardInput = 0;
        Na__WalkMode__SmoothedStrafeInput  = 0;

        Na__WalkMode__UpdateCameraFromCapsule();

        Na__WalkMode__Active = true;
        console.log('[WalkMode] Walk mode activated');
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Deactivate Walk Mode (Switch Back to Orbit)
    // ------------------------------------------------------------
    // overrideCameraPosition (optional Vector3): places the orbit camera here
    // instead of at the pre-walk snapshot position.
    // overrideFovDeg (optional number): restores this FOV instead of saved FOV
    // (for example when indoor wall-clamp keeps a wider lens).
    // overrideTarget (optional Vector3): sets controls.target here instead of
    // snapping back to the historical OrbitHelperCube target.
    // ------------------------------------------------------------
    function Na__WalkMode__Deactivate(orbitControls, overrideCameraPosition, overrideFovDeg, overrideTarget) {
        if (!Na__WalkMode__Active) return false;

        const restorePos = (overrideCameraPosition && overrideCameraPosition.isVector3)
            ? overrideCameraPosition
            : Na__WalkMode__SavedOrbitState.cameraPosition;

        const restoreFov = (Number.isFinite(overrideFovDeg) && overrideFovDeg > 0)
            ? overrideFovDeg
            : Na__WalkMode__SavedOrbitState.cameraFov;

        const restoreTarget = (overrideTarget && overrideTarget.isVector3)
            ? overrideTarget
            : Na__WalkMode__SavedOrbitState.orbitTarget;

        Na__WalkMode__Camera.position.copy(restorePos);
        Na__WalkMode__Camera.fov = restoreFov;
        Na__WalkMode__Camera.updateProjectionMatrix();
        Na__WalkMode__NotifyFovChanged();

        if (orbitControls) {
            if (orbitControls.target) {
                orbitControls.target.copy(restoreTarget);
            }
            orbitControls.enabled = true;
            orbitControls.update();
        }

        Na__WalkMode__InputForward         = 0;
        Na__WalkMode__InputStrafe          = 0;
        Na__WalkMode__InputSprint          = false;
        Na__WalkMode__InputYawDelta        = 0;
        Na__WalkMode__InputPitchDelta      = 0;
        Na__WalkMode__SmoothedForwardInput = 0;
        Na__WalkMode__SmoothedStrafeInput  = 0;
        Na__WalkMode__VelocityY            = 0;

        Na__WalkMode__Active = false;
        console.log('[WalkMode] Walk mode deactivated, orbit restored');
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Deactivate Walk Mode In Place (For Walk-to-Fly Handoff or Scene Flight)
    // ------------------------------------------------------------
    // Releases Walk ownership without altering camera position, rotation, FOV,
    // or OrbitControls state, and returns a copy of the saved Orbit state so
    // the receiving mode can inherit the original pre-free-look Orbit lens.
    // ------------------------------------------------------------
    function Na__WalkMode__DeactivateInPlace() {
        if (!Na__WalkMode__Active) return null;

        const savedCopy = Na__WalkMode__GetSavedOrbitState();

        Na__WalkMode__InputForward         = 0;
        Na__WalkMode__InputStrafe          = 0;
        Na__WalkMode__InputSprint          = false;
        Na__WalkMode__InputYawDelta        = 0;
        Na__WalkMode__InputPitchDelta      = 0;
        Na__WalkMode__SmoothedForwardInput = 0;
        Na__WalkMode__SmoothedStrafeInput  = 0;
        Na__WalkMode__VelocityY            = 0;

        Na__WalkMode__Active = false;
        return savedCopy;
    }
    // ------------------------------------------------------------


    // FUNCTION | Override Saved Orbit State (Inherited Across Walk/Fly Handoffs)
    // ------------------------------------------------------------
    function Na__WalkMode__SetSavedOrbitState(savedState) {
        if (!savedState) return;
        if (savedState.cameraPosition && savedState.cameraPosition.isVector3) {
            Na__WalkMode__SavedOrbitState.cameraPosition.copy(savedState.cameraPosition);
        }
        if (savedState.cameraQuaternion && savedState.cameraQuaternion.isQuaternion) {
            Na__WalkMode__SavedOrbitState.cameraQuaternion.copy(savedState.cameraQuaternion);
        }
        if (Number.isFinite(savedState.cameraFov) && savedState.cameraFov > 0) {
            Na__WalkMode__SavedOrbitState.cameraFov = savedState.cameraFov;
        }
        if (savedState.orbitTarget && savedState.orbitTarget.isVector3) {
            Na__WalkMode__SavedOrbitState.orbitTarget.copy(savedState.orbitTarget);
        }
        Na__WalkMode__SavedOrbitState.focalPoint = (savedState.focalPoint && savedState.focalPoint.isVector3)
            ? savedState.focalPoint.clone()
            : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Sync Capsule and Yaw/Pitch From Current Camera Pose
    // ------------------------------------------------------------
    function Na__WalkMode__SyncFromCamera(options = {}) {
        if (!Na__WalkMode__Camera) return;

        if (Number.isFinite(options.fovDeg) && options.fovDeg > 0) {
            Na__WalkMode__Camera.fov = options.fovDeg;
            Na__WalkMode__Camera.updateProjectionMatrix();
            Na__WalkMode__NotifyFovChanged();
        }

        Na__WalkMode__CapsulePosition.set(
            Na__WalkMode__Camera.position.x,
            Na__WalkMode__Camera.position.y - Na__WalkMode__Units__EyeHeight,
            Na__WalkMode__Camera.position.z
        );

        if (options.keepEyeHeight !== true) {
            const probeFootY = Number.isFinite(options.probeFootY)
                ? options.probeFootY
                : Na__WalkMode__CapsulePosition.y;
            const groundY = Na__WalkMode__DetectGroundHeight(
                Na__WalkMode__CapsulePosition.x,
                Na__WalkMode__CapsulePosition.z,
                probeFootY,
                true
            );
            if (groundY !== null) {
                Na__WalkMode__CapsulePosition.y = groundY;
                Na__WalkMode__IsGrounded = true;
            }
        }

        const euler = new THREE.Euler().setFromQuaternion(Na__WalkMode__Camera.quaternion, 'YXZ');
        Na__WalkMode__CameraYaw   = euler.y;
        Na__WalkMode__CameraPitch = Math.max(
            -Na__WalkMode__PITCH_CLAMP_RAD,
            Math.min(Na__WalkMode__PITCH_CLAMP_RAD, euler.x)
        );

        Na__WalkMode__VelocityY            = 0;
        Na__WalkMode__SmoothedFootY        = Na__WalkMode__CapsulePosition.y;
        Na__WalkMode__InputForward         = 0;
        Na__WalkMode__InputStrafe          = 0;
        Na__WalkMode__InputYawDelta        = 0;
        Na__WalkMode__InputPitchDelta      = 0;
        Na__WalkMode__SmoothedForwardInput = 0;
        Na__WalkMode__SmoothedStrafeInput  = 0;

        Na__WalkMode__UpdateCameraFromCapsule();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Per-Frame Update
// -----------------------------------------------------------------------------

    // FUNCTION | Update Walk Mode System (Called Every Frame)
    // ------------------------------------------------------------
    function Na__WalkMode__Update(deltaMs) {
        if (!Na__WalkMode__Initialized || !Na__WalkMode__Active) return;

        const deltaSec = Math.min(deltaMs / 1000, 0.1);

        Na__WalkMode__ApplyCameraLook();
        Na__WalkMode__ProcessMovement(deltaSec);
        Na__WalkMode__ApplyGravity(deltaSec);
        Na__WalkMode__UpdateSmoothedFootHeight(deltaSec);
        Na__WalkMode__UpdateCameraFromCapsule();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Input Setters (Called by Desktop/Touch Control Modules)
// -----------------------------------------------------------------------------

    // FUNCTION | Set Movement Input Values
    // ------------------------------------------------------------
    function Na__WalkMode__SetMovementInput(forward, strafe, sprint) {
        Na__WalkMode__InputForward = forward;
        Na__WalkMode__InputStrafe  = strafe;
        Na__WalkMode__InputSprint  = sprint;
    }
    // ------------------------------------------------------------


    // FUNCTION | Accumulate Look Input Deltas
    // ------------------------------------------------------------
    function Na__WalkMode__AccumulateLookInput(yawDelta, pitchDelta) {
        Na__WalkMode__InputYawDelta   += yawDelta;
        Na__WalkMode__InputPitchDelta += pitchDelta;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Getters
// -----------------------------------------------------------------------------

    // FUNCTION | Clamp Entry Pitch After Activation
    // ------------------------------------------------------------
    // Called by the transition module immediately after Activate to
    // prevent the inherited orbit pitch from pointing the walk camera
    // at the floor or sky.  Clamps to +/- maxRad and updates the
    // camera quaternion so the very first rendered frame is correct.
    // ------------------------------------------------------------
    function Na__WalkMode__ClampEntryPitch(maxRad) {
        if (!Na__WalkMode__Active || !Na__WalkMode__Camera) return;

        Na__WalkMode__CameraPitch = Math.max(-maxRad, Math.min(maxRad, Na__WalkMode__CameraPitch));

        const euler = new THREE.Euler(Na__WalkMode__CameraPitch, Na__WalkMode__CameraYaw, 0, 'YXZ');
        Na__WalkMode__Camera.quaternion.setFromEuler(euler);
    }
    // ------------------------------------------------------------


    // FUNCTION | Nudge Capsule Forward After Activation
    // ------------------------------------------------------------
    // Pushes the capsule forward along the current yaw direction by
    // distanceUnits (Three.js world units), clamped against horizontal
    // collision meshes so a nudge can never pass through an interior wall.
    // ------------------------------------------------------------
    function Na__WalkMode__NudgeCapsuleForward(distanceUnits) {
        if (!Na__WalkMode__Active || !Na__WalkMode__Camera || distanceUnits <= 0) return;

        const forward = new THREE.Vector3(0, 0, -1);
        forward.applyAxisAngle(new THREE.Vector3(0, 1, 0), Na__WalkMode__CameraYaw);

        let safeDistance = distanceUnits;
        if (Na__WalkMode__CollisionMeshes.length > 0) {
            const clearance = Na__WalkMode__Units__CapsuleRadius + 0.15;
            const heights = [
                Na__WalkMode__CapsulePosition.y + 0.15,
                Na__WalkMode__CapsulePosition.y + Na__WalkMode__Units__CapsuleHeight * 0.5,
                Na__WalkMode__CapsulePosition.y + Na__WalkMode__Units__EyeHeight
            ];
            const rayOrigin = new THREE.Vector3();
            for (let i = 0; i < heights.length; i++) {
                rayOrigin.set(Na__WalkMode__CapsulePosition.x, heights[i], Na__WalkMode__CapsulePosition.z);
                const hit = Na__WalkMode__RaycastHorizontal(rayOrigin, forward, safeDistance + clearance);
                if (hit && hit.distance < safeDistance + clearance) {
                    safeDistance = Math.max(0, hit.distance - clearance);
                }
            }
        }

        if (safeDistance <= 0.0001) {
            Na__WalkMode__UpdateCameraFromCapsule();
            return;
        }

        Na__WalkMode__CapsulePosition.x += forward.x * safeDistance;
        Na__WalkMode__CapsulePosition.z += forward.z * safeDistance;

        const groundY = Na__WalkMode__DetectGroundHeight(
            Na__WalkMode__CapsulePosition.x,
            Na__WalkMode__CapsulePosition.z,
            Na__WalkMode__CapsulePosition.y,
            true
        );

        if (groundY !== null) {
            Na__WalkMode__CapsulePosition.y = groundY;
        }
        Na__WalkMode__SmoothedFootY = Na__WalkMode__CapsulePosition.y;

        Na__WalkMode__UpdateCameraFromCapsule();
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Saved Orbit State (Read-Only Copy)
    // ------------------------------------------------------------
    // Returns a snapshot of the orbit state captured at activation time
    // so the transition module can compute a repositioned orbit camera
    // without reaching into private module state.
    // ------------------------------------------------------------
    function Na__WalkMode__GetSavedOrbitState() {
        return {
            cameraPosition   : Na__WalkMode__SavedOrbitState.cameraPosition.clone(),
            cameraQuaternion : Na__WalkMode__SavedOrbitState.cameraQuaternion.clone(),
            cameraFov        : Na__WalkMode__SavedOrbitState.cameraFov,
            orbitTarget      : Na__WalkMode__SavedOrbitState.orbitTarget.clone(),
            focalPoint       : Na__WalkMode__SavedOrbitState.focalPoint ? Na__WalkMode__SavedOrbitState.focalPoint.clone() : null
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Fallback Ground Height (Units)
    // ------------------------------------------------------------
    function Na__WalkMode__GetFallbackGroundY() {
        return Na__WalkMode__FallbackGroundY;
    }
    // ------------------------------------------------------------


    // FUNCTION | Check If Walk Mode Is Active
    // ------------------------------------------------------------
    function Na__WalkMode__IsActive() {
        return Na__WalkMode__Active;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Current Capsule World Position
    // ------------------------------------------------------------
    function Na__WalkMode__GetCapsulePosition() {
        return Na__WalkMode__CapsulePosition.clone();
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Walk Mode Config Values (for downstream modules)
    // ------------------------------------------------------------
    function Na__WalkMode__GetConfig() {
        return {
            eyeHeightMm              : Na__WalkMode__Config__EyeHeightMm,
            capsuleHeightMm          : Na__WalkMode__Config__CapsuleHeightMm,
            capsuleRadiusMm          : Na__WalkMode__Config__CapsuleRadiusMm,
            horizontalFovDeg         : Na__WalkMode__Config__HorizontalFovDeg,
            movementSpeedMmPerSec    : Na__WalkMode__Config__MovementSpeedMmPerSec,
            sprintMultiplier         : Na__WalkMode__Config__SprintMultiplier,
            accelerationFactor       : Na__WalkMode__Config__AccelerationFactor,
            decelerationFactor       : Na__WalkMode__Config__DecelerationFactor,
            stepUpSmoothingFactor    : Na__WalkMode__Config__StepUpSmoothingFactor,
            maxStepHeightMm          : Na__WalkMode__Config__MaxStepHeightMm,
            mouseSensitivity         : Na__WalkMode__Config__MouseSensitivity,
            doorProximityThresholdMm : Na__WalkMode__Config__DoorProximityThresholdMm
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Walk Mode System Public API
    // ------------------------------------------------------------
    export {
        Na__WalkMode__Initialize,
        Na__WalkMode__SetCollisionMeshes,
        Na__WalkMode__Activate,
        Na__WalkMode__Deactivate,
        Na__WalkMode__DeactivateInPlace,
        Na__WalkMode__SetSavedOrbitState,
        Na__WalkMode__SyncFromCamera,
        Na__WalkMode__Update,
        Na__WalkMode__IsActive,
        Na__WalkMode__GetCapsulePosition,
        Na__WalkMode__GetFallbackGroundY,
        Na__WalkMode__GetConfig,
        Na__WalkMode__SetMovementInput,
        Na__WalkMode__AccumulateLookInput,
        Na__WalkMode__ClampEntryPitch,
        Na__WalkMode__NudgeCapsuleForward,
        Na__WalkMode__GetSavedOrbitState,
        Na__WalkMode__SetFovOverride
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

