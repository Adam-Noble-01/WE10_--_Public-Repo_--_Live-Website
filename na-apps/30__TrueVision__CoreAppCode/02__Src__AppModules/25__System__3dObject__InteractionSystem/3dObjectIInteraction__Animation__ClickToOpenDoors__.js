// =============================================================================
// TRUEVISION3D - CLICK TO OPEN DOORS ANIMATION
// =============================================================================
//
// FILE       : 3dObjectIInteraction__Animation__ClickToOpenDoors__.js
// NAMESPACE  : TrueVision3D
// MODULE     : 3D Object Interactions - Door Animation (Click to Open/Close)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Animate doors open/closed on click via scene graph naming convention
// CREATED    : 14-Feb-2026
//
// DESCRIPTION:
// - Scans the loaded GLB scene graph for door assemblies (ADR prefix).
// - Classifies each MOD child as ROT_ONLY, ROT_MVE, MVE_ONLY, or FIXED.
// - Builds a per-ADR panels[] array so single, bifold, and sliding doors share
//   one animation pipeline.
// - Locates ROT rotation point objects to determine hinge pivot positions
//   (one ROT marker per rotating MOD, paired by index for bifold cascades).
// - Resolves MVE axis (X/Y/Z) and signed mm magnitude to a local axis-aligned
//   translation vector for sliding panels and bifold slave panels.
// - Registers pointer event handlers that tell a deliberate press from navigation:
//   in Orbit a mouse click opens or shuts a door; in Walk and Fly a double-click
//   does, and the door then stays as it was set (manual) until handed back; on a
//   touch screen, in every mode, a tap shows the door and a double-tap acts.
// - Picks the door a person can SEE (Na__DoorInteraction__Picking__.js): never one
//   behind a wall, always one behind glass, never through a section's cut.
// - Smoothly animates every lockstep door using a unified [0..1] progress value
//   while explicitly configured ExteriorDoubleDoor ADRs use per-panel progress.
// - Supports mid-animation reversal at door or independent-panel level.
// - Dual model support: animates both mesh and linework models simultaneously.
//
// NAMING CONVENTION (Scene Graph):
// - ADR = Door Assembly (e.g. ADR002__InternalDoor or ADR007__BifoldDoor or ADR009__SlidingDoor)
// - MOD = Modifier object, classified by tags inside the name:
//     * MOD###__ROT__<deg>-Deg__<tag>                                     -> ROT_ONLY (interior + bifold master)
//     * MOD###__ROT__<deg>-Deg__MVE__<axis><signed-mm>-mm__<tag>         -> ROT_MVE  (bifold slave panels)
//     * MOD###__MVE__<axis><signed-mm>-mm__<tag>                         -> MVE_ONLY (sliding moving leaves)
//     * MOD###__FIXED__<tag>                                              -> FIXED   (sliding fixed leaves, never animated)
// - ROT = Rotation/Hinge Point marker (e.g. ROT001__RotationPoint__DoorHingeCentre)
// - MVE = Movement Track marker (e.g. MVE001__MovementPoint__SlidingPanelTrack) - informational only,
//         the canonical MVE axis + magnitude is parsed from the MOD name.
//
// INTEGRATION:
// - Requires door models exported with hierarchy preservation from SketchUp
//   GLB Builder Utility (v1.5.0+) with door handler module.
// - Expects glTF nodes in Y-up coordinate space with conjugated transforms.
// - Call Na__DoorAnimation__Initialize() after GLB models are loaded.
// - Call Na__DoorAnimation__Update(deltaMs) every frame in render loop.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.11.1 (v2.190.8)
// - The press raycaster sees layer 1 too: MaterialSwap moves AO-excluded meshes
//   (glass, water) there, and a default raycaster tests layer 0 only, so a
//   glazed door's pane could not be pointed at. The occlusion test calls each
//   mesh's raycast directly and already met them (glass counts as see-through).
//
// 30-Nov-2026 - Version 1.11.0 (v2.190.6)
// - Doors answer a deliberate press in every mode, and a press is told apart from
//   navigation (Adam: double-press a door in Walk and Fly to open and close it,
//   without taking anything from how smooth the navigation feels):
//   * Orbit, mouse or pen: one click opens or shuts a door at once, as before.
//     The second click of a double-click no longer swings it straight back.
//   * Walk and Fly, mouse or pen: a DOUBLE-CLICK opens or shuts a door. A single
//     click is left to the look drag (before, it swung the door and the proximity
//     trigger swung it back the next frame, so nothing a person did stuck).
//   * A touch screen, every mode: a TAP shows the door (the hint module lights it
//     up and says what to do) and a DOUBLE-TAP acts.
//   * A press that travels, is held, or meets a second finger is navigation.
//     Nothing here stops an event or captures a pointer.
// - A door opened or shut in Walk or Fly becomes MANUAL (doorRecord.isManual): the
//   proximity trigger leaves it as it was set, and every other door goes on opening
//   as you approach. SetManual / IsManual; the right-click menu hands one back.
// - PickDoorAt: the door a person can SEE under the pointer (Picking module): a click
//   on a wall no longer swings the door behind it, glass still lets one through, a
//   face a section has cut away never hides one, and linework is no longer raycast.
// - OnInteraction (taps, toggles from any source, manual changes, a new registry)
//   and OnFrame (each 3D frame, after the doors move) for the hint module. The
//   registry announces itself on window ('na-door-registry-changed') and on
//   <html data-na-door-count>. ToggleDoor and TogglePanel take an optional source.
// - Doors swing in Orbit rather than snap: the frame that wakes an idle view brought the
//   whole idle gap as its delta, so a 600 ms swing ended in one frame (measured:
//   "Opening" then "Opened" 1 ms later). Each animation's first step is capped
//   at one frame (FIRST_STEP_MAX_MS); Walk and Fly, drawn every frame, see no change.
//
// 15-Nov-2026 - Version 1.10.0 (v2.185.0)
// - Na__DoorAnim__SetClickHold, from ValeVision 3D v2.85.0: a tool taking clicks on
//   the model holds door clicks by name, so a click meant for it no longer swings the
//   door behind it. The vegetation and entourage tools use it.
//
// 14-Sep-2026 - Version 1.9.0
// - A door's pose can be read and set without animating it. ComputePanelLocalPose
//   answers a panel's local position and quaternion at any progress and touches
//   nothing; ApplyPanelTransform (now exported) writes that pose onto a MOD, and
//   GetLiveProgress says where the 3D view holds a panel.
// - DescribeDoors builds door records for any mesh and linework groups without
//   registering them or adding a listener. A door the registry holds comes back
//   as the registry's own record; any other is built once, at rest, and kept by
//   its assembly object. The Layout Editor uses them to draw plan doors open.
// - ScanForDoors now scans through ScanGroupsInto, which fills any record map;
//   the registry scan, its warnings and its log lines are unchanged. The MOD
//   type constants are exported.
//
// 30-Aug-2026 - Version 1.8.0
// - Click detection is now LEFT BUTTON ONLY. The handlers previously bound
//   pointerdown/pointerup with no button check, so a stationary right-click
//   toggled a door as well. The right button belongs to the Orbit pan gesture
//   and now to the Context Menu System, which surfaces Open / Close Door as a
//   menu row instead. Left-click behaviour is unchanged.
// - Exported Na__DoorAnim__FindAdrAncestor and Na__DoorAnim__ResolveHitPanel so
//   the Context Menu System can resolve a hit to a door without duplicating the
//   ancestor-walk logic, plus a new read-only Na__DoorAnim__IsDoorOpen() used to
//   label the menu row Open or Close. No behavioural change to animation.
//
// 10-Jul-2026 - Version 1.7.0
// - Added config-gated independent panel animation for ADR names containing an
//   approved token (default: ExteriorDoubleDoor). Existing interior, bifold,
//   sliding, and unknown ADRs remain lockstep.
// - Added nearest-MOD hit resolution, per-panel animation state/reversal, and
//   ADR-level compatibility aliases sourced from the primary panel.
//
// 06-Jun-2026 - Version 1.6.0
// - Fixed interior doors swinging inverted in TV. The interior door system
//   (Element Assembly Studio) predates the bifold system and derives its MOD
//   rotation sign from pure SketchUp geometric logic. The bifold/sliding sign
//   convention was later calibrated empirically against TrueVision's actual
//   rendered swing (see ExtFold AllOneWay devlog v1.7.2 "now swings OUTWARD
//   +90 instead of into the room -90"). Interior doors never got that
//   calibration, so they animate 180deg inverted in TV while bifold is correct.
//   Added Na__DoorAnim__ResolveInteriorInversionSign(): when AppConfig flag
//   `InteriorRotationInverted` is true (default), doors whose ADR name contains
//   'InteriorDoor' get a -1 rotation sign so they match the TV-correct bifold
//   convention. Folded into panel.rotationSign alongside the mirror sign.
//   Reversible via AppConfig; no GLB re-export required.
//
// 06-Jun-2026 - Version 1.5.0
// - Fixed mirrored doors swinging 180 degrees the wrong way. Doors that are
//   mirror-copied (or sit under a mirrored storey container) carry a negative-
//   determinant world transform; the fixed local +Y rotation then reverses in
//   world space. Added Na__DoorAnim__ResolveMirrorSign() which inspects the
//   ADR world-matrix determinant and stores panel.rotationSign (-1 when
//   mirrored). ApplyPanelTransform multiplies the swing angle by this sign.
//   Non-mirrored doors are unchanged (+1). MVE translation is deliberately not
//   sign-corrected (panel + track are mirrored together and stay consistent).
//
// 06-Jun-2026 - Version 1.4.0
// - Removed dead legacy exports Na__DoorAnim__FindModRotChild and
//   Na__DoorAnim__ApplyPivotRotation. Both were superseded in v1.2.0 by
//   FindAllAnimatableMods and the progress-based ApplyAllPanels path, but
//   were retained as "backward compat" exports with no known callers.
//
// 17-May-2026 - Version 1.3.0
// - Bifold doors now animate at a slowed-down speed proportional to the new
//   AppConfig key `BifoldDurationMultiplier` (default 3.0). The effective
//   per-door duration is resolved at scan time by sniffing for ROT_MVE
//   panels (the unambiguous bifold-slave signature) and applied for both
//   forward and reversed animations. Single hinged doors and sliding doors
//   retain the base AnimationDurationMs unchanged.
//
// 17-May-2026 - Version 1.2.0
// - Multi-panel door support added: bifold (multi-MOD with rotation+translation
//   cascades) and sliding (MVE-only moving leaves + FIXED leaves) now animate
//   alongside the legacy single ROT-only interior door behaviour.
// - Replaced angle-based animation state (currentAngleRad / animStartAngleRad)
//   with a unified [0..1] progress so mixed ROT/MVE cascades stay synchronised.
// - Introduced AppConfig kill-switch `MultiPanelEnabled` (default true).
//
// 28-Feb-2026 - Version 1.1.0
// - Added Na__DoorAnimation__RebindModelGroups() for safe model-group switching.
// - Door registry now refreshes against newly loaded model roots without
//   duplicating pointer listeners.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Three.js Core Imports
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Loop Invalidation
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------


    // MODULE IMPORTS | Math / Unit Conversion (mm -> Three.js units)
    // ------------------------------------------------------------
    import { Na__Math__ConvertMmToUnits } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------


    // MODULE IMPORTS | Which Way the Viewer Is Moving (Walk and Fly ask for a double press)
    // ------------------------------------------------------------
    import { Na__WalkMode__IsActive } from '../10__NavigationAndCameras/Na__Navmode__WalkMode__SystemLogic.js';
    import { Na__FlyMode__IsActive }  from '../10__NavigationAndCameras/Na__Navmode__FlyMode__SystemLogic.js';
    // ------------------------------------------------------------


    // MODULE IMPORTS | A 2D Drawing Owns the View (no door under a plan's press)
    // ------------------------------------------------------------
    import { Na__DrawView__GetCamera } from '../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js';
    // ------------------------------------------------------------


    // MODULE IMPORTS | The Door a Person Can See
    // @delegate: ./Na__DoorInteraction__Picking__.js
    // ------------------------------------------------------------
    import {
        Na__DoorPick__CollectDoorMeshes,
        Na__DoorPick__FindModelRoot,
        Na__DoorPick__FirstDoorHit,
        Na__DoorPick__IsOccluded,
        Na__DoorPick__ForgetSurfaces
    } from './Na__DoorInteraction__Picking__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Configuration
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Naming Convention Prefixes
    // ------------------------------------------------------------
    const Na__DoorAnim__PREFIX_ADR             = 'ADR';                          // <-- Door assembly prefix
    const Na__DoorAnim__PREFIX_MOD             = 'MOD';                          // <-- Modifier object prefix
    const Na__DoorAnim__PREFIX_ROT             = 'ROT';                          // <-- Rotation point prefix
    const Na__DoorAnim__MOD_ROT_TAG            = '__ROT__';                      // <-- Rotation modifier tag in MOD name
    const Na__DoorAnim__MOD_MVE_TAG            = '__MVE__';                      // <-- Translation modifier tag in MOD name
    const Na__DoorAnim__MOD_FIXED_TAG          = '__FIXED__';                    // <-- Fixed (non-animated) modifier tag in MOD name
    const Na__DoorAnim__DEG_REGEX              = /(-?\d+)-Deg/i;                  // <-- Regex to extract degrees from MOD name (supports negative)
    const Na__DoorAnim__MVE_REGEX              = /__MVE__([XYZ])([+\-]\d+)-mm/i; // <-- Regex to extract MVE axis + signed mm magnitude
    const Na__DoorAnim__Y_AXIS                 = new THREE.Vector3(0, 1, 0);     // <-- Vertical rotation axis (Y-up from GLB Builder export)
    const Na__DoorAnim__X_AXIS                 = new THREE.Vector3(1, 0, 0);     // <-- Local X axis (panel slide direction in SketchUp authoring)
    const Na__DoorAnim__Z_AXIS                 = new THREE.Vector3(0, 0, 1);     // <-- Local Z axis (depth axis after Z-up -> Y-up conjugation)
    const Na__DoorAnim__PoseQuaternion         = new THREE.Quaternion();         // <-- Scratch rotation for ComputePanelLocalPose (never held)
    // ------------------------------------------------------------


    // MODULE CONSTANTS | MOD Animation Type Tags
    // ------------------------------------------------------------
    const Na__DoorAnim__MOD_TYPE_ROT_ONLY      = 'ROT_ONLY';                     // <-- MOD###__ROT__<deg>-Deg__<tag>
    const Na__DoorAnim__MOD_TYPE_ROT_MVE       = 'ROT_MVE';                      // <-- MOD###__ROT__<deg>-Deg__MVE__<axis><signed-mm>-mm__<tag>
    const Na__DoorAnim__MOD_TYPE_MVE_ONLY      = 'MVE_ONLY';                     // <-- MOD###__MVE__<axis><signed-mm>-mm__<tag>
    const Na__DoorAnim__MOD_TYPE_FIXED         = 'FIXED';                        // <-- MOD###__FIXED__<tag>
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Door State Enum
    // ------------------------------------------------------------
    const Na__DoorAnim__STATE_CLOSED           = 'CLOSED';                       // <-- Door is fully closed
    const Na__DoorAnim__STATE_OPENING          = 'OPENING';                      // <-- Door is animating open
    const Na__DoorAnim__STATE_OPEN             = 'OPEN';                         // <-- Door is fully open
    const Na__DoorAnim__STATE_CLOSING          = 'CLOSING';                      // <-- Door is animating closed
    // ------------------------------------------------------------


    // MODULE VARIABLES | Configuration Defaults (overridden by config)
    // ------------------------------------------------------------
    let Na__DoorAnim__Config__AnimationDurationMs       = 600;                   // <-- Base animation duration (single hinged + sliding doors)
    let Na__DoorAnim__Config__BifoldDurationMultiplier  = 3.0;                   // <-- Bifold-only duration scaler (V1.3.0); detected via ROT_MVE panel
    let Na__DoorAnim__Config__DefaultRotationDeg        = 90;                    // <-- Default rotation if parse fails
    let Na__DoorAnim__Config__ClickThresholdPx          = 4;                     // <-- Max pointer movement for click
    let Na__DoorAnim__Config__MultiPanelEnabled         = true;                  // <-- Bifold/sliding kill-switch (AppConfig source-of-truth)
    let Na__DoorAnim__Config__InteriorRotationInverted  = true;                  // <-- V1.6.0: interior doors use legacy SU-logic sign; invert to match TV (bifold-calibrated) convention
    let Na__DoorAnim__Config__IndependentPanelsEnabled  = true;                  // <-- Exterior-double independent-panel kill-switch
    let Na__DoorAnim__Config__IndependentPanelAdrNameTokens = ['ExteriorDoubleDoor']; // <-- Explicit ADR tokens allowed to animate independently
    // ------------------------------------------------------------


    // MODULE VARIABLES | What Makes a Press, and a Double Press (overridden by config, v1.11.0)
    // ------------------------------------------------------------
    let Na__DoorAnim__Config__DoublePressMs        = 450;                       // <-- The second press must land within this of the first
    let Na__DoorAnim__Config__DoublePressMaxPx     = 12;                        // <-- Mouse or pen: and this close to it
    let Na__DoorAnim__Config__DoubleTapMaxPx       = 40;                        // <-- A finger lands less exactly
    let Na__DoorAnim__Config__TouchSlopPx          = 8;                         // <-- A finger that travels further is walking or looking (the walk and fly touch dead zone)
    let Na__DoorAnim__Config__PressMaxMs           = 600;                       // <-- A tap, or a click in Walk or Fly, held longer is not one
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Occlusion Margin
    // ------------------------------------------------------------
    const Na__DoorAnim__OCCLUSION_MARGIN_UNITS     = 0.005;                     // <-- 5 mm: a face this close in front of the door's own hit is the door's surround
    const Na__DoorAnim__FIRST_STEP_MAX_MS          = 17;                        // <-- One 60 fps frame: an idle gap never ends a swing in one frame
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Interior Door Name Token (for rotation-inversion targeting)
    // ------------------------------------------------------------
    // The interior door system (Element Assembly Studio) predates the bifold
    // system and derives its MOD rotation sign from pure SketchUp geometric
    // logic. The bifold sign convention was later calibrated empirically
    // against what TrueVision actually renders (see ExtFold AllOneWay devlog
    // v1.7.2). Interior doors therefore animate inverted in TV. We detect them
    // by the ADR name token and flip their rotation sign to land on the same
    // TV-correct convention. Exterior/bifold/sliding doors are unaffected.
    const Na__DoorAnim__INTERIOR_DOOR_NAME_TOKEN = 'InteriorDoor';               // <-- ADR name substring identifying interior doors
    const Na__DoorAnim__BIFOLD_DOOR_NAME_TOKEN   = 'BifoldDoor';                 // <-- Explicit lockstep product token
    const Na__DoorAnim__SLIDING_DOOR_NAME_TOKEN  = 'SlidingDoor';                // <-- Explicit lockstep product token
    const Na__DoorAnim__COUPLING_LOCKSTEP        = 'LOCKSTEP';                   // <-- Whole ADR shares one state/progress
    const Na__DoorAnim__COUPLING_INDEPENDENT     = 'INDEPENDENT';                // <-- Each animatable MOD owns state/progress
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State Variables
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Core References
    // ------------------------------------------------------------
    let Na__DoorAnim__Scene               = null;                                // <-- Three.js scene reference
    let Na__DoorAnim__Camera              = null;                                // <-- Three.js camera reference
    let Na__DoorAnim__RendererDomElement  = null;                                // <-- Renderer canvas DOM element
    let Na__DoorAnim__ModelGroupsMesh     = [];                                  // <-- Array of mesh model groups (solid geometry)
    let Na__DoorAnim__ModelGroupsLinework = [];                                  // <-- Array of linework model groups (edges)
    let Na__DoorAnim__Initialized         = false;                               // <-- Module initialization flag
    // ------------------------------------------------------------


    // MODULE VARIABLES | Raycaster and Pointer State
    // ------------------------------------------------------------
    const Na__DoorAnim__Raycaster        = new THREE.Raycaster();                // <-- Reusable raycaster
    Na__DoorAnim__Raycaster.layers.enable(1);                                    // <-- Layer 1 = AO-excluded meshes (glass, water: MaterialSwap): a glazed door's pane is still the door
    const Na__DoorAnim__PointerNDC       = new THREE.Vector2();                  // <-- Normalized device coordinates
    let Na__DoorAnim__Press              = null;                                 // <-- The press under way: { id, type, x, y, t, travel, multi }
    let Na__DoorAnim__LastPress          = null;                                 // <-- The last press that stayed still: { type, x, y, t, hit }
    const Na__DoorAnim__TouchPointers    = new Set();                            // <-- Fingers on the glass: a second one is a pinch or a look
    // ------------------------------------------------------------


    // MODULE VARIABLES | What Can Be Pointed At (rebuilt with the registry)
    // ------------------------------------------------------------
    let Na__DoorAnim__RegistryGeneration = 0;                                    // <-- Bumped on every scan
    let Na__DoorAnim__PickMeshes         = [];                                   // <-- Every mesh of every registered door
    let Na__DoorAnim__PickMeshesFor      = -1;                                   // <-- The generation PickMeshes was built for
    let Na__DoorAnim__ModelRoot          = null;                                 // <-- The whole model, for "is anything in front?"
    // ------------------------------------------------------------


    // MODULE VARIABLES | Who Listens (the hint module)
    // ------------------------------------------------------------
    const Na__DoorAnim__Listeners        = new Set();                            // <-- (detail) => void: taps, toggles, manual changes, a new registry
    const Na__DoorAnim__FrameHooks       = new Set();                            // <-- (deltaMs) => void: each 3D frame, after the doors move
    // ------------------------------------------------------------


    // MODULE VARIABLES | Door Registry
    // ------------------------------------------------------------
    const Na__DoorAnim__DoorRegistry     = new Map();                            // <-- Map<adrName, doorRecord>
    const Na__DoorAnim__DescribedRecords = new WeakMap();                        // <-- adrObjectMesh -> record DescribeDoors built outside the registry
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scene Graph Scanning and Name Parsing
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Parse Rotation Degrees from MOD Object Name
    // ------------------------------------------------------------
    function Na__DoorAnim__ParseDegreesFromName(modName) {
        const match = Na__DoorAnim__DEG_REGEX.exec(modName);                     // <-- Match XX-Deg pattern

        if (match && match[1]) {
            const degrees = parseInt(match[1], 10);                              // <-- Parse integer degrees
            if (Number.isFinite(degrees) && degrees !== 0) {
                return degrees;                                                  // <-- Return parsed value (positive or negative)
            }
        }

        console.warn(`[DoorAnimation] Could not parse degrees from MOD name: "${modName}", using default ${Na__DoorAnim__Config__DefaultRotationDeg}`);
        return Na__DoorAnim__Config__DefaultRotationDeg;                         // <-- Fallback to config default
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check if Object Name Starts with Prefix
    // ------------------------------------------------------------
    function Na__DoorAnim__NameStartsWith(object, prefix) {
        return object.name && object.name.startsWith(prefix);                    // <-- Simple prefix check
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find Child Object by Name Prefix
    // ------------------------------------------------------------
    function Na__DoorAnim__FindChildByPrefix(parentObject, prefix) {
        for (const child of parentObject.children) {
            if (Na__DoorAnim__NameStartsWith(child, prefix)) {
                return child;                                                    // <-- Return first match
            }
        }
        return null;                                                             // <-- No match found
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Readable Scene Path for Diagnostics
    // ------------------------------------------------------------
    function Na__DoorAnim__BuildDiagnosticPath(object, stopRoot) {
        const pathParts = [];
        let current = object;

        while (current) {
            pathParts.unshift(current.name || current.type || '[unnamed]');
            if (current === stopRoot) break;
            current = current.parent;
        }

        return pathParts.join(' > ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | List Direct Child Names for Diagnostics
    // ------------------------------------------------------------
    function Na__DoorAnim__ListDirectChildNames(object) {
        if (!object || !Array.isArray(object.children)) return '(no children)';

        return object.children
            .map((child) => child.name || child.type || '[unnamed]')
            .join(', ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Classify a MOD Object by its Name
    // ------------------------------------------------------------
    // Returns one of MOD_TYPE_ROT_ONLY | ROT_MVE | MVE_ONLY | FIXED, or null if unrecognised.
    // Order matters: __ROT__ + __MVE__ must be checked before plain __ROT__.
    function Na__DoorAnim__ClassifyMod(modName) {
        if (!modName) return null;
        const hasRot   = modName.indexOf(Na__DoorAnim__MOD_ROT_TAG)   !== -1;
        const hasMve   = modName.indexOf(Na__DoorAnim__MOD_MVE_TAG)   !== -1;
        const hasFixed = modName.indexOf(Na__DoorAnim__MOD_FIXED_TAG) !== -1;

        if (hasRot && hasMve) return Na__DoorAnim__MOD_TYPE_ROT_MVE;             // <-- Bifold slave: rotates + slides
        if (hasRot)           return Na__DoorAnim__MOD_TYPE_ROT_ONLY;            // <-- Interior / bifold master / hinged
        if (hasMve)           return Na__DoorAnim__MOD_TYPE_MVE_ONLY;            // <-- Sliding moving leaf
        if (hasFixed)         return Na__DoorAnim__MOD_TYPE_FIXED;               // <-- Sliding fixed leaf (no animation)
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Parse MVE Axis + Signed Magnitude from MOD Name
    // ------------------------------------------------------------
    // Returns { axis: 'X'|'Y'|'Z', signedMm: <signed integer> } or null if not present.
    function Na__DoorAnim__ParseMveFromName(modName) {
        const match = Na__DoorAnim__MVE_REGEX.exec(modName);
        if (!match) return null;

        const axis     = match[1].toUpperCase();                                 // <-- X | Y | Z
        const signedMm = parseInt(match[2], 10);                                 // <-- Signed integer mm (e.g. +1200, -600)
        if (!Number.isFinite(signedMm)) return null;
        return { axis: axis, signedMm: signedMm };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve SketchUp Axis Letter to Three.js Local Axis Vector
    // ------------------------------------------------------------
    // GLB exporter conjugates SketchUp Z-up to Three.js Y-up. SketchUp local X
    // remains Three.js local X. SketchUp local Z (vertical) becomes Three.js Y.
    // SketchUp local Y becomes Three.js -Z (handedness flip is absorbed in the
    // node's local quaternion). For our axis-letter parsing we use the *local*
    // axes of the parent ADR component, which the engine has already aligned.
    function Na__DoorAnim__ResolveAxisVector(axisLetter) {
        switch (axisLetter) {
            case 'X': return Na__DoorAnim__X_AXIS;                               // <-- Panel slide direction (along door head)
            case 'Y': return Na__DoorAnim__Y_AXIS;                               // <-- Vertical (rare for translation)
            case 'Z': return Na__DoorAnim__Z_AXIS;                               // <-- Front/back depth
            default:
                console.warn(`[DoorAnimation] Unknown axis letter "${axisLetter}", defaulting to X`);
                return Na__DoorAnim__X_AXIS;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find All Animatable MOD Children of an ADR Object
    // ------------------------------------------------------------
    // Returns an ordered array of { mod, type } descriptors. Used in place of
    // the legacy Na__DoorAnim__FindModRotChild() which only ever returned the
    // first ROT-tagged MOD. Multi-panel doors (bifold + sliding) require us to
    // collect every MOD child so each can be animated independently.
    //
    // When the AppConfig kill-switch `MultiPanelEnabled` is false, only the
    // first ROT-only MOD is returned, mirroring the pre-multi-panel behaviour.
    function Na__DoorAnim__FindAllAnimatableMods(adrObject) {
        const descriptors = [];
        for (const child of adrObject.children) {
            if (!Na__DoorAnim__NameStartsWith(child, Na__DoorAnim__PREFIX_MOD)) continue;
            const type = Na__DoorAnim__ClassifyMod(child.name);
            if (!type) continue;                                                 // <-- Unknown / legacy MOD pattern
            descriptors.push({ mod: child, type: type });
        }

        if (Na__DoorAnim__Config__MultiPanelEnabled !== true) {
            const firstRotOnly = descriptors.find((d) => d.type === Na__DoorAnim__MOD_TYPE_ROT_ONLY);
            return firstRotOnly ? [firstRotOnly] : [];
        }

        return descriptors;
    }
    // ------------------------------------------------------------




    // HELPER FUNCTION | Detect Whether a Panel Set Belongs to a Bifold Door
    // ------------------------------------------------------------
    // Bifold doors are the only door type that emits ROT_MVE panels (slave
    // leaves that simultaneously rotate AND translate along the head track).
    // Single hinged doors emit ROT_ONLY only; sliding doors emit MVE_ONLY +
    // FIXED only. A ROT_MVE sighting therefore unambiguously identifies a
    // bifold assembly. V1.3.0 uses this to stretch the animation duration so
    // the user can follow the cascade as the panels accordion-fold.
    function Na__DoorAnim__IsBifoldDoor(panels) {
        if (!Array.isArray(panels)) return false;
        for (let i = 0; i < panels.length; i++) {
            if (panels[i].type === Na__DoorAnim__MOD_TYPE_ROT_MVE) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check ADR Name for a Configured Token
    // ------------------------------------------------------------
    function Na__DoorAnim__AdrNameContainsToken(adrName, tokens) {
        if (typeof adrName !== 'string' || !Array.isArray(tokens)) return false;
        return tokens.some((token) => typeof token === 'string' && token.length > 0 && adrName.indexOf(token) !== -1);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Door Panel Coupling Mode
    // ------------------------------------------------------------
    // Classification is deliberately explicit and backward compatible:
    // configured exterior-double token first, then every known/legacy shape
    // falls back to lockstep. Two ROT_ONLY panels alone never imply independence.
    function Na__DoorAnim__ResolveCouplingMode(adrName, panels) {
        const hasIndependentToken = Na__DoorAnim__AdrNameContainsToken(
            adrName,
            Na__DoorAnim__Config__IndependentPanelAdrNameTokens
        );

        if (Na__DoorAnim__Config__IndependentPanelsEnabled === true && hasIndependentToken) {
            return Na__DoorAnim__COUPLING_INDEPENDENT;
        }
        if (Na__DoorAnim__IsBifoldDoor(panels)) return Na__DoorAnim__COUPLING_LOCKSTEP;
        if (Na__DoorAnim__AdrNameContainsToken(adrName, [Na__DoorAnim__INTERIOR_DOOR_NAME_TOKEN])) {
            return Na__DoorAnim__COUPLING_LOCKSTEP;
        }
        if (Na__DoorAnim__AdrNameContainsToken(adrName, [Na__DoorAnim__BIFOLD_DOOR_NAME_TOKEN])) {
            return Na__DoorAnim__COUPLING_LOCKSTEP;
        }
        if (Na__DoorAnim__AdrNameContainsToken(adrName, [Na__DoorAnim__SLIDING_DOOR_NAME_TOKEN])) {
            return Na__DoorAnim__COUPLING_LOCKSTEP;
        }
        return Na__DoorAnim__COUPLING_LOCKSTEP;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve the Effective Animation Duration for a Door Type
    // ------------------------------------------------------------
    // Bifold cascades animate at AnimationDurationMs * BifoldDurationMultiplier
    // (V1.3.0 default 3.0). Everything else uses the base AnimationDurationMs.
    function Na__DoorAnim__ResolveEffectiveDurationMs(panels) {
        if (!Na__DoorAnim__IsBifoldDoor(panels)) return Na__DoorAnim__Config__AnimationDurationMs;
        const multiplier = Number.isFinite(Na__DoorAnim__Config__BifoldDurationMultiplier) && Na__DoorAnim__Config__BifoldDurationMultiplier > 0
            ? Na__DoorAnim__Config__BifoldDurationMultiplier
            : 1.0;
        return Math.round(Na__DoorAnim__Config__AnimationDurationMs * multiplier);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Mirror Sign From a Door's World Transform
    // ------------------------------------------------------------
    // The animation rotates each MOD about the door's LOCAL +Y axis. That
    // local rotation only maps to the intended WORLD swing direction when the
    // ADR's accumulated world matrix is a proper rotation (determinant > 0).
    //
    // Mirrored door instances (e.g. a door modelled once and mirror-copied to
    // the opposite room, or a mirrored storey container) carry a NEGATIVE
    // determinant. A mirror turns right-handed rotations into left-handed ones
    // (M · R(theta) · M^-1 = R(-theta) when the mirror plane contains the up
    // axis), so the fixed local +Y rotation appears reversed in world space and
    // the door swings 180 degrees the wrong way.
    //
    // We compensate by returning -1 for mirrored doors so the caller negates the
    // rotation angle, restoring the intended world swing. Non-mirrored doors
    // (determinant >= 0) return +1 and are unaffected. The determinant sign is
    // static for the life of the door (animation never changes scale), so this
    // is resolved once at scan time. MVE translation is intentionally NOT sign-
    // corrected: the panel and its track are mirrored together, so the local
    // translation already lands on the correct (mirrored) side.
    function Na__DoorAnim__ResolveMirrorSign(adrObject) {
        if (!adrObject) return 1;
        adrObject.updateWorldMatrix(true, false);                                // <-- Ensure ancestor + self world matrix current
        const determinant = adrObject.matrixWorld.determinant();                 // <-- Sign of 4x4 == sign of upper-left 3x3 for affine
        return determinant < 0 ? -1 : 1;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Interior-Door Rotation Inversion Sign
    // ------------------------------------------------------------
    // Interior doors (older Element Assembly Studio system) encode their MOD
    // rotation sign from pure SketchUp geometric logic, which renders inverted
    // in TrueVision. The bifold/sliding systems were calibrated against TV and
    // render correctly. When the AppConfig flag is enabled (default), interior
    // doors get a -1 sign so they swing the correct way, matching bifold.
    // Detection is by ADR name token so only interior doors are affected.
    function Na__DoorAnim__ResolveInteriorInversionSign(adrObject) {
        if (Na__DoorAnim__Config__InteriorRotationInverted !== true) return 1;
        if (!adrObject || !adrObject.name) return 1;
        return adrObject.name.indexOf(Na__DoorAnim__INTERIOR_DOOR_NAME_TOKEN) !== -1 ? -1 : 1;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build a Single Panel Descriptor From a MOD Object
    // ------------------------------------------------------------
    // Captures everything needed to animate one panel back and forth in the
    // 0..1 progress space used by the multi-panel applier. Type-specific
    // fields (targetAngleRad / pivotLocalPosition / mveAxisVector / mveDistanceUnits)
    // are populated only when relevant for the descriptor's animation type.
    function Na__DoorAnim__BuildPanelDescriptor(adrObject, descriptor) {
        const modObject  = descriptor.mod;
        const type       = descriptor.type;

        const panel = {
            type               : type,
            modObjectMesh      : modObject,
            modObjectLinework  : null,                                           // <-- Linked later by linework scan
            rotObjectMesh      : null,                                           // <-- Matching ROT marker used by independent proximity
            rotObjectLinework  : null,                                           // <-- Matching linework ROT marker
            initialPosition    : modObject.position.clone(),                     // <-- MOD initial local position
            initialQuaternion  : modObject.quaternion.clone(),                   // <-- MOD initial local quaternion
            targetAngleRad     : 0,                                              // <-- Populated for ROT_ONLY / ROT_MVE
            pivotLocalPosition : null,                                           // <-- Populated for ROT_ONLY / ROT_MVE
            rotationSign       : 1,                                              // <-- -1 for mirrored doors (corrects reversed swing)
            mveAxisVector      : null,                                           // <-- Populated for ROT_MVE / MVE_ONLY
            mveDistanceUnits   : 0,                                              // <-- Signed distance in Three.js scene units
            state              : Na__DoorAnim__STATE_CLOSED,                    // <-- Independent-panel state
            currentProgress    : 0,                                              // <-- Independent open fraction [0..1]
            animStartProgress  : 0,                                              // <-- Independent animation start
            animEndProgress    : 0,                                              // <-- Independent animation target
            animElapsedMs      : 0,                                              // <-- Independent elapsed animation time
            animDurationMs     : Na__DoorAnim__Config__AnimationDurationMs,      // <-- Independent effective duration
            proximityIsNear    : false                                           // <-- Per-panel Walk/Fly proximity state
        };

        if (type === Na__DoorAnim__MOD_TYPE_ROT_ONLY || type === Na__DoorAnim__MOD_TYPE_ROT_MVE) {
            const targetAngleDeg = Na__DoorAnim__ParseDegreesFromName(modObject.name);
            panel.targetAngleRad = THREE.MathUtils.degToRad(targetAngleDeg);
            // Combine mirror compensation (geometry handedness) with interior-door
            // inversion (legacy SU-logic sign vs TV-calibrated bifold convention).
            panel.rotationSign   = Na__DoorAnim__ResolveMirrorSign(adrObject)
                                 * Na__DoorAnim__ResolveInteriorInversionSign(adrObject);

            // Each rotating MOD is paired with the next ROT### sibling under the ADR.
            // We search the ADR's children index-by-index so multi-MOD doors
            // (bifold) get one ROT pivot per MOD in declaration order.
            const rotSibling = Na__DoorAnim__FindMatchingRotSibling(adrObject, modObject);
            if (rotSibling) {
                panel.rotObjectMesh = rotSibling;
                panel.pivotLocalPosition = rotSibling.position.clone();
            } else {
                console.warn(`[DoorAnimation] No ROT sibling found for MOD "${modObject.name}" - falling back to MOD origin`);
                panel.pivotLocalPosition = new THREE.Vector3(0, 0, 0);
            }
        }

        if (type === Na__DoorAnim__MOD_TYPE_ROT_MVE || type === Na__DoorAnim__MOD_TYPE_MVE_ONLY) {
            const mve = Na__DoorAnim__ParseMveFromName(modObject.name);
            if (mve) {
                panel.mveAxisVector    = Na__DoorAnim__ResolveAxisVector(mve.axis);
                panel.mveDistanceUnits = Na__Math__ConvertMmToUnits(mve.signedMm);
            } else {
                console.warn(`[DoorAnimation] Could not parse MVE from MOD name "${modObject.name}"`);
            }
        }

        return panel;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Find the Nth ROT### Marker Sibling for the Nth Rotating MOD
    // ------------------------------------------------------------
    // Bifold doors place ROT001, ROT002... markers as flat siblings of the
    // MOD001, MOD003 (rotating) panels. Sliding doors only have a placeholder
    // ROT001 (which is unused). This function finds the ROT marker whose
    // *position index* among ROT siblings matches the rotating-MOD position
    // index. That keeps the pairing deterministic regardless of authoring order.
    function Na__DoorAnim__FindMatchingRotSibling(adrObject, modObject) {
        const allRotSiblings    = [];
        const rotatingModSiblings = [];
        for (const child of adrObject.children) {
            if (Na__DoorAnim__NameStartsWith(child, Na__DoorAnim__PREFIX_ROT)) {
                allRotSiblings.push(child);
                continue;
            }
            if (Na__DoorAnim__NameStartsWith(child, Na__DoorAnim__PREFIX_MOD)) {
                const t = Na__DoorAnim__ClassifyMod(child.name);
                if (t === Na__DoorAnim__MOD_TYPE_ROT_ONLY || t === Na__DoorAnim__MOD_TYPE_ROT_MVE) {
                    rotatingModSiblings.push(child);
                }
            }
        }

        const modIndex = rotatingModSiblings.indexOf(modObject);
        if (modIndex === -1) return null;

        // Prefer a 1:1 positional pairing
        if (modIndex < allRotSiblings.length) {
            return allRotSiblings[modIndex];
        }

        // Fallback: re-use the first available ROT sibling
        return allRotSiblings.length > 0 ? allRotSiblings[0] : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Scan Door Groups Into Any Record Map
    // ------------------------------------------------------------
    // The body ScanForDoors always had, pointed at a map and groups of the
    // caller's choosing, so doors can be described without touching the
    // registry. options:
    //   quiet  true drops the per-door log and warning lines
    //   reuse  (adrObject) => a record to take as it is, or null. A reused
    //          record is neither rebuilt nor relinked to its linework.
    // ------------------------------------------------------------
    function Na__DoorAnim__ScanGroupsInto(target, meshGroups, lineworkGroups, options) {
        const quiet  = !!(options && options.quiet === true);
        const reuse  = (options && typeof options.reuse === 'function') ? options.reuse : null;
        const reused = new Set();

        // Scan all mesh model groups for ADR assemblies
        for (const meshGroup of meshGroups) {
            meshGroup.traverse((object) => {
                if (!Na__DoorAnim__NameStartsWith(object, Na__DoorAnim__PREFIX_ADR)) {
                    return;                                                      // <-- Skip non-ADR objects
                }

                const adrName = object.name;                                     // <-- Door assembly identifier

                const existing = reuse ? reuse(object) : null;
                if (existing) {
                    target.set(adrName, existing);                               // <-- Already described: taken as it is
                    reused.add(adrName);
                    return;
                }

                // Collect every animatable MOD child (multi-panel ready)
                const modDescriptors = Na__DoorAnim__FindAllAnimatableMods(object);
                if (modDescriptors.length === 0) {
                    if (quiet) return;
                    const diagnosticPath = Na__DoorAnim__BuildDiagnosticPath(object, meshGroup);
                    const childNames     = Na__DoorAnim__ListDirectChildNames(object);
                    console.warn(`[DoorAnimation] ADR "${adrName}" (mesh) has no animatable MOD children, skipping. Path="${diagnosticPath}". Direct children=[${childNames}]`);
                    return;
                }

                // Build panel descriptors (one per MOD, including FIXED leaves)
                const panels = modDescriptors.map((d) => Na__DoorAnim__BuildPanelDescriptor(object, d));

                // Find the *first* ROT child (used by Walk Mode proximity for distance checks).
                // For bifold doors this is ROT001, for interior doors it is the only ROT marker.
                const firstRotObject = Na__DoorAnim__FindChildByPrefix(object, Na__DoorAnim__PREFIX_ROT);

                // Resolve the primary rotating panel for backward-compat fields.
                // (Walk Mode reads doorRecord.targetAngleRad on legacy single-door records.)
                const primaryRotPanel = panels.find((p) =>
                    p.type === Na__DoorAnim__MOD_TYPE_ROT_ONLY || p.type === Na__DoorAnim__MOD_TYPE_ROT_MVE
                );
                const targetAngleRad = primaryRotPanel ? primaryRotPanel.targetAngleRad : 0;

                // Resolve per-door effective duration. Bifolds are slowed down
                // by `BifoldDurationMultiplier` (V1.3.0); all other doors use
                // the base AnimationDurationMs verbatim.
                const isBifold              = Na__DoorAnim__IsBifoldDoor(panels);
                const effectiveDurationMs   = Na__DoorAnim__ResolveEffectiveDurationMs(panels);
                const couplingMode          = Na__DoorAnim__ResolveCouplingMode(adrName, panels);
                const isIndependentPanels   = couplingMode === Na__DoorAnim__COUPLING_INDEPENDENT;

                panels.forEach((panel) => {
                    panel.animDurationMs = effectiveDurationMs;
                });

                // Build door record
                const doorRecord = {
                    adrObjectMesh      : object,                                 // <-- Door assembly Object3D (mesh)
                    adrObjectLinework  : null,                                   // <-- Door assembly Object3D (linework) - found later
                    adrName            : adrName,                                // <-- Door assembly name
                    panels             : panels,                                 // <-- NEW: multi-panel descriptor array
                    rotObjectMesh      : firstRotObject,                         // <-- First ROT (for Walk Mode proximity world position)
                    rotObjectLinework  : null,                                   // <-- Linework first ROT (linked later)
                    isBifold           : isBifold,                               // <-- True when any panel is ROT_MVE (V1.3.0)
                    effectiveDurationMs: effectiveDurationMs,                    // <-- Bifold-aware base duration (V1.3.0)
                    couplingMode       : couplingMode,                           // <-- LOCKSTEP unless explicit configured ADR token matches
                    isIndependentPanels: isIndependentPanels,                   // <-- Compatibility-friendly boolean alias
                    legacyPrimaryPanel : primaryRotPanel || panels[0],           // <-- Source for ADR-level compatibility state aliases
                    isManual           : false,                                  // <-- v1.11.0: set in Walk or Fly by a person; proximity leaves it alone

                    // Backward-compat fields (legacy single-door consumers)
                    modObjectMesh      : primaryRotPanel ? primaryRotPanel.modObjectMesh : panels[0].modObjectMesh,
                    modObjectLinework  : null,
                    targetAngleRad     : targetAngleRad,
                    initialPosition    : primaryRotPanel ? primaryRotPanel.initialPosition.clone() : panels[0].initialPosition.clone(),
                    initialQuaternion  : primaryRotPanel ? primaryRotPanel.initialQuaternion.clone() : panels[0].initialQuaternion.clone(),
                    pivotLocalPosition : primaryRotPanel ? primaryRotPanel.pivotLocalPosition.clone() : new THREE.Vector3(0, 0, 0),

                    // Animation state (progress 0..1 across all panels)
                    state              : Na__DoorAnim__STATE_CLOSED,             // <-- Current door state
                    currentProgress    : 0,                                      // <-- Current open fraction [0..1]
                    animStartProgress  : 0,                                      // <-- Progress at animation start
                    animEndProgress    : 0,                                      // <-- Target progress for current anim
                    currentAngleRad    : 0,                                      // <-- Backward-compat (mirrors progress * targetAngleRad)
                    animStartAngleRad  : 0,                                      // <-- Backward-compat
                    animEndAngleRad    : 0,                                      // <-- Backward-compat
                    animElapsedMs      : 0,                                      // <-- Elapsed animation time
                    animDurationMs     : effectiveDurationMs                     // <-- Per-door effective duration (V1.3.0)
                };

                target.set(adrName, doorRecord);                                 // <-- Register door

                if (quiet) return;
                const summary = panels.map((p) => p.type).join('+');
                const tag     = isBifold ? `BIFOLD ${effectiveDurationMs}ms` : `${effectiveDurationMs}ms`;
                console.log(`[DoorAnimation] Registered door (mesh): "${adrName}" panels=[${summary}] coupling=${couplingMode} primary=${THREE.MathUtils.radToDeg(targetAngleRad).toFixed(0)}deg duration=${tag}`);
            });
        }

        // Scan all linework model groups and link to existing door records
        for (const lineworkGroup of lineworkGroups) {
            lineworkGroup.traverse((object) => {
                if (!Na__DoorAnim__NameStartsWith(object, Na__DoorAnim__PREFIX_ADR)) {
                    return;                                                      // <-- Skip non-ADR objects
                }

                const adrName    = object.name;                                  // <-- Door assembly identifier
                if (reused.has(adrName)) return;                                 // <-- A reused record keeps the linework it has
                const doorRecord = target.get(adrName);                          // <-- Look up existing record

                if (!doorRecord) {
                    if (!quiet) console.warn(`[DoorAnimation] Linework door "${adrName}" has no mesh counterpart, skipping`);
                    return;
                }

                // Pair each linework MOD to a panel descriptor by exact name match
                const lineworkDescriptors = Na__DoorAnim__FindAllAnimatableMods(object);
                lineworkDescriptors.forEach((d) => {
                    const matchingPanel = doorRecord.panels.find((p) => p.modObjectMesh.name === d.mod.name);
                    if (matchingPanel) {
                        matchingPanel.modObjectLinework = d.mod;
                        matchingPanel.rotObjectLinework = Na__DoorAnim__FindMatchingRotSibling(object, d.mod);
                    }
                });

                // First ROT linework (used by Walk Mode proximity reads via rotObjectLinework if mesh missing)
                doorRecord.adrObjectLinework  = object;                          // <-- Linework ADR
                doorRecord.rotObjectLinework  = Na__DoorAnim__FindChildByPrefix(object, Na__DoorAnim__PREFIX_ROT);

                // Backward-compat: link the legacy single MOD pointer if the primary
                // rotating panel got a linework counterpart.
                const primaryPanel = doorRecord.panels.find((p) =>
                    p.type === Na__DoorAnim__MOD_TYPE_ROT_ONLY || p.type === Na__DoorAnim__MOD_TYPE_ROT_MVE
                ) || doorRecord.panels[0];
                doorRecord.modObjectLinework = primaryPanel ? primaryPanel.modObjectLinework : null;

                if (!quiet) console.log(`[DoorAnimation] Linked linework for door: "${adrName}" (${lineworkDescriptors.length} panel(s))`);
            });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Scan Scene Graph and Build Door Registry
    // ------------------------------------------------------------
    function Na__DoorAnimation__ScanForDoors() {
        Na__DoorAnim__DoorRegistry.clear();                                      // <-- Clear previous registry

        if (Na__DoorAnim__ModelGroupsMesh.length === 0 && Na__DoorAnim__ModelGroupsLinework.length === 0) {
            console.warn('[DoorAnimation] No model groups set, cannot scan for doors');
            Na__DoorAnim__AnnounceRegistry();
            return;
        }

        Na__DoorAnim__ScanGroupsInto(Na__DoorAnim__DoorRegistry, Na__DoorAnim__ModelGroupsMesh, Na__DoorAnim__ModelGroupsLinework, null);

        console.log(`[DoorAnimation] Scan complete. ${Na__DoorAnim__DoorRegistry.size} door(s) found.`);
        Na__DoorAnim__AnnounceRegistry();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell Everyone the Doors Have Changed
    // ------------------------------------------------------------
    // A new registry is new door records: whatever was pointed at, pressed or set
    // by hand belonged to the old ones. The help panel shows its Interactive
    // Features section by the count on <html data-na-door-count>.
    // ------------------------------------------------------------
    function Na__DoorAnim__AnnounceRegistry() {
        Na__DoorAnim__RegistryGeneration++;
        Na__DoorAnim__Press     = null;
        Na__DoorAnim__LastPress = null;
        Na__DoorPick__ForgetSurfaces();

        const firstRecord = Na__DoorAnim__DoorRegistry.values().next().value;
        Na__DoorAnim__ModelRoot = firstRecord ? Na__DoorPick__FindModelRoot(firstRecord.adrObjectMesh) : null;

        const count = Na__DoorAnim__DoorRegistry.size;
        if (typeof document !== 'undefined' && document.documentElement) {
            document.documentElement.dataset.naDoorCount = String(count);
        }
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('na-door-registry-changed', { detail : { count : count } }));
        }
        Na__DoorAnim__Notify({ kind : 'registry', count : count });
    }
    // ------------------------------------------------------------


    // FUNCTION | Describe the Doors Under Some Groups Without Registering Them
    // ------------------------------------------------------------
    // Returns an array of door records for the mesh and linework groups given.
    // A door the registry holds (the same Object3D) comes back as the registry's
    // own record, so its progress is what the 3D view shows. Any other door - a
    // design phase held off-scene, or a model whose door animation never started
    // - is built at rest, once, and kept by its assembly object. Nothing is
    // registered and no listener is added.
    // ------------------------------------------------------------
    function Na__DoorAnim__DescribeDoors(meshGroups, lineworkGroups) {
        const found = new Map();
        Na__DoorAnim__ScanGroupsInto(found, Array.isArray(meshGroups) ? meshGroups : [], Array.isArray(lineworkGroups) ? lineworkGroups : [], {
            quiet : true,
            reuse : (adrObject) => {
                const live = Na__DoorAnim__DoorRegistry.get(adrObject.name);
                if (live && live.adrObjectMesh === adrObject) return live;
                return Na__DoorAnim__DescribedRecords.get(adrObject) || null;
            }
        });

        const records = [];
        found.forEach((record) => {
            if (Na__DoorAnim__DoorRegistry.get(record.adrName) !== record) Na__DoorAnim__DescribedRecords.set(record.adrObjectMesh, record);
            records.push(record);
        });
        return records;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Raycaster Click Detection
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Walk Up Scene Graph to Find ADR Ancestor
    // ------------------------------------------------------------
    function Na__DoorAnim__FindAdrAncestor(object) {
        let current = object;                                                    // <-- Start from clicked mesh

        while (current) {
            if (Na__DoorAnim__NameStartsWith(current, Na__DoorAnim__PREFIX_ADR)) {
                return current;                                                  // <-- Found ADR ancestor
            }
            current = current.parent;                                            // <-- Walk up the tree
        }

        return null;                                                             // <-- No ADR ancestor found
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Walk Up Scene Graph to Find Nearest MOD Ancestor
    // ------------------------------------------------------------
    function Na__DoorAnim__FindNearestModAncestor(object) {
        let current = object;

        while (current) {
            if (Na__DoorAnim__NameStartsWith(current, Na__DoorAnim__PREFIX_MOD)) {
                return current;
            }
            if (Na__DoorAnim__NameStartsWith(current, Na__DoorAnim__PREFIX_ADR)) {
                return null;
            }
            current = current.parent;
        }

        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Raycast Hit to a Registered Panel Descriptor
    // ------------------------------------------------------------
    function Na__DoorAnim__ResolveHitPanel(doorRecord, hitObject) {
        if (!doorRecord || !Array.isArray(doorRecord.panels)) return null;

        const modAncestor = Na__DoorAnim__FindNearestModAncestor(hitObject);
        if (!modAncestor) return null;

        return doorRecord.panels.find((panel) =>
            panel.modObjectMesh === modAncestor
            || panel.modObjectLinework === modAncestor
            || (panel.modObjectMesh && panel.modObjectMesh.name === modAncestor.name)
            || (panel.modObjectLinework && panel.modObjectLinework.name === modAncestor.name)
        ) || null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read Whether a Door (or One Panel) Reads as Open
    // ------------------------------------------------------------
    // Progress-based rather than state-based so a door caught mid-animation
    // still answers sensibly. Used by the Context Menu System to label its
    // Open / Close row. Read-only - it never mutates the record.
    // ------------------------------------------------------------
    function Na__DoorAnim__IsDoorOpen(doorRecordOrPanel) {
        if (!doorRecordOrPanel) return false;

        const progress = doorRecordOrPanel.currentProgress;
        if (Number.isFinite(progress)) return progress > 0.5;                    // <-- Past halfway counts as open

        return doorRecordOrPanel.state === Na__DoorAnim__STATE_OPEN
            || doorRecordOrPanel.state === Na__DoorAnim__STATE_OPENING;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Viewer Walking or Flying?
    // ------------------------------------------------------------
    function Na__DoorAnim__IsFreeMode() {
        return Na__WalkMode__IsActive() || Na__FlyMode__IsActive();
    }
    // ------------------------------------------------------------


    // FUNCTION | Listen to What People Do With Doors
    // ------------------------------------------------------------
    // listener(detail), detail.kind one of:
    //   'tap'      a finger tapped once: { hit (or null), clientX, clientY, pointerType, freeMode }
    //   'toggled'  a person opened or shut a door: { hit, gesture, clientX, clientY, pointerType, freeMode, manual }
    //   'animated' any door was set moving: { doorRecord, panel, opening, source }
    //   'manual'   a door was set by hand or handed back: { doorRecord, manual }
    //   'registry' the doors were scanned again: { count }
    // Returns a function that stops listening.
    // ------------------------------------------------------------
    function Na__DoorAnim__OnInteraction(listener) {
        if (typeof listener !== 'function') return () => {};
        Na__DoorAnim__Listeners.add(listener);
        return () => { Na__DoorAnim__Listeners.delete(listener); };
    }
    // ------------------------------------------------------------


    // FUNCTION | Be Called Each 3D Frame, After the Doors Move
    // ------------------------------------------------------------
    // Called from Na__DoorAnimation__Update, which the render loop runs on every
    // interactive 3D frame (never under a 2D drawing). Returns a function that
    // stops it.
    // ------------------------------------------------------------
    function Na__DoorAnim__OnFrame(hook) {
        if (typeof hook !== 'function') return () => {};
        Na__DoorAnim__FrameHooks.add(hook);
        return () => { Na__DoorAnim__FrameHooks.delete(hook); };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell the Listeners
    // ------------------------------------------------------------
    function Na__DoorAnim__Notify(detail) {
        if (Na__DoorAnim__Listeners.size === 0) return;
        Na__DoorAnim__Listeners.forEach((listener) => {
            try {
                listener(detail);
            } catch (error) {
                console.warn('[DoorAnimation] A door interaction listener failed:', error);
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Every Mesh a Door Is Made Of, Built Once per Scan
    // ------------------------------------------------------------
    // Frames, leaves and handles of the mesh model, FIXED leaves included, so a
    // press on any part of a door is a press on the door. Linework is left out:
    // a fat line is isMesh, and an edge must never beat the face it outlines.
    // ------------------------------------------------------------
    function Na__DoorAnim__GetPickMeshes() {
        if (Na__DoorAnim__PickMeshesFor !== Na__DoorAnim__RegistryGeneration) {
            Na__DoorAnim__PickMeshes    = Na__DoorPick__CollectDoorMeshes(Na__DoorAnim__DoorRegistry);
            Na__DoorAnim__PickMeshesFor = Na__DoorAnim__RegistryGeneration;
        }
        return Na__DoorAnim__PickMeshes;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Door a Person Is Pointing At, or Null
    // ------------------------------------------------------------
    // The door they can SEE at that point of the canvas: the nearest door face
    // that is switched on and not cut away by a section, with nothing solid in
    // front of it (glass does not count). Picks what was last drawn: the camera
    // is read as the last frame left it.
    //
    // options.skipOcclusion true asks the door meshes alone (a hundredth of a
    // millisecond): the hover tip's quick "still over a door?" between rests.
    //
    // Returns { doorRecord, panel, distance, point, occlusionChecked }. panel is
    // the leaf that was hit on an independently coupled door, otherwise null.
    // ------------------------------------------------------------
    function Na__DoorAnim__PickDoorAt(clientX, clientY, options) {
        if (!Na__DoorAnim__Initialized || !Na__DoorAnim__Camera || !Na__DoorAnim__RendererDomElement) return null;
        if (Na__DoorAnim__DoorRegistry.size === 0) return null;
        if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;

        const rect = Na__DoorAnim__RendererDomElement.getBoundingClientRect();   // <-- Canvas bounds
        if (!rect.width || !rect.height) return null;

        Na__DoorAnim__PointerNDC.x =  ((clientX - rect.left) / rect.width)  * 2 - 1;    // <-- NDC X [-1, 1]
        Na__DoorAnim__PointerNDC.y = -((clientY - rect.top)  / rect.height) * 2 + 1;    // <-- NDC Y [-1, 1]
        Na__DoorAnim__Raycaster.setFromCamera(Na__DoorAnim__PointerNDC, Na__DoorAnim__Camera);
        Na__DoorAnim__Raycaster.near = 0;
        Na__DoorAnim__Raycaster.far  = Infinity;

        // DOOR FIRST | The door meshes alone
        const doorHit = Na__DoorPick__FirstDoorHit(Na__DoorAnim__Raycaster, Na__DoorAnim__GetPickMeshes());
        if (!doorHit) return null;

        const adrObject  = Na__DoorAnim__FindAdrAncestor(doorHit.object);
        const doorRecord = adrObject ? Na__DoorAnim__DoorRegistry.get(adrObject.name) : null;
        if (!doorRecord) return null;                                            // <-- Not a registered door

        // NOTHING IN FRONT | A wall, a sofa, a door frame that is not this door's
        const skipOcclusion = !!(options && options.skipOcclusion === true);
        if (!skipOcclusion) {
            const reach = doorHit.distance - Na__DoorAnim__OCCLUSION_MARGIN_UNITS;
            if (Na__DoorPick__IsOccluded(Na__DoorAnim__Raycaster, Na__DoorAnim__ModelRoot, reach)) return null;
        }

        const panel = doorRecord.isIndependentPanels === true
            ? Na__DoorAnim__ResolveHitPanel(doorRecord, doorHit.object)
            : null;

        return {
            doorRecord       : doorRecord,
            panel            : panel,
            distance         : doorHit.distance,
            point            : doorHit.point.clone(),
            occlusionChecked : !skipOcclusion
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Handle Pointer Down Event
    // ------------------------------------------------------------
    // LEFT BUTTON ONLY for a mouse or pen (v1.5.0). The right button is the Orbit
    // pan gesture and is owned by the Context Menu System, which offers Open/Close
    // Door as a menu row instead. Without this gate a stationary right-click would
    // both toggle the door AND open a menu already labelled for the opposite state.
    // A finger is any touch; a second finger on the glass is a pinch or a look, so
    // it ends any tap. Nothing here stops the event or captures the pointer:
    // navigation sees every press exactly as it did.
    // ------------------------------------------------------------
    function Na__DoorAnim__OnPointerDown(event) {
        const isTouch = event.pointerType === 'touch';

        if (isTouch) {
            if (event.isPrimary) Na__DoorAnim__TouchPointers.clear();            // <-- A new first finger: any old ones have gone
            Na__DoorAnim__TouchPointers.add(event.pointerId);
            if (Na__DoorAnim__TouchPointers.size > 1) {                          // <-- A second finger: never a tap
                if (Na__DoorAnim__Press) Na__DoorAnim__Press.multi = true;
                Na__DoorAnim__LastPress = null;
                return;
            }
        } else if (event.button !== 0) {                                         // <-- Non-left press cancels any pending click
            Na__DoorAnim__Press     = null;
            Na__DoorAnim__LastPress = null;
            return;
        }

        Na__DoorAnim__Press = {
            id     : event.pointerId,
            type   : isTouch ? 'touch' : 'mouse',                                // <-- A pen presses like a mouse
            x      : event.clientX,
            y      : event.clientY,
            t      : performance.now(),
            travel : 0,                                                          // <-- Furthest the pointer has been from where it went down
            multi  : false
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Handle Pointer Move Event (How Far a Press Has Travelled)
    // ------------------------------------------------------------
    // A drag that comes back to where it began is still a drag: the look or the
    // orbit moved the view on the way.
    // ------------------------------------------------------------
    function Na__DoorAnim__OnPointerMove(event) {
        const press = Na__DoorAnim__Press;
        if (!press || press.id !== event.pointerId) return;
        const travel = Math.hypot(event.clientX - press.x, event.clientY - press.y);
        if (travel > press.travel) press.travel = travel;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Handle Pointer Cancel Event
    // ------------------------------------------------------------
    function Na__DoorAnim__OnPointerCancel(event) {
        if (event.pointerType === 'touch') Na__DoorAnim__TouchPointers.delete(event.pointerId);
        if (Na__DoorAnim__Press && Na__DoorAnim__Press.id === event.pointerId) Na__DoorAnim__Press = null;
        Na__DoorAnim__LastPress = null;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Tool Takes Clicks on the Model, or Gives Them Back
    // ------------------------------------------------------------
    // Holds are named, so two tools can never let go for each other: a click
    // meant for a tool also swung whatever door was under it.
    // ------------------------------------------------------------
    const Na__DoorAnim__Holds = new Set();
    function Na__DoorAnim__SetClickHold(reason, held) {
        if (held) Na__DoorAnim__Holds.add(String(reason));
        else Na__DoorAnim__Holds.delete(String(reason));
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Tool Taking Clicks on the Model?
    // ------------------------------------------------------------
    // The hint module stays quiet while one is: a tip offering to open a door
    // under a planting brush would be a lie.
    // ------------------------------------------------------------
    function Na__DoorAnim__IsClickHeld() {
        return Na__DoorAnim__Holds.size > 0;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Handle Pointer Up Event (Click, Double-Click, Tap, Double-Tap)
    // ------------------------------------------------------------
    // A press counts only if it stayed still (ClickThresholdPx for a mouse,
    // TouchSlopPx for a finger), had one finger, and - for a tap, or a click in
    // Walk or Fly - was not held past PressMaxMs. Then:
    //   Orbit, mouse or pen  one click opens or shuts the door at once, as it
    //                        always has; the second click of a double-click is
    //                        swallowed, so a double-click is one swing.
    //   Walk or Fly, mouse   a single click is the look's; a double-click opens or
    //                        shuts the door and keeps it that way (manual).
    //   Touch, any mode      a tap shows the door (the hint module); a double-tap
    //                        opens or shuts it, and in Walk or Fly keeps it so.
    // ------------------------------------------------------------
    function Na__DoorAnim__OnPointerUp(event) {
        const isTouch = event.pointerType === 'touch';
        if (isTouch) Na__DoorAnim__TouchPointers.delete(event.pointerId);
        else if (event.button !== 0) return;                                     // <-- Left button only (see OnPointerDown)

        const press = Na__DoorAnim__Press;
        if (!press || press.id !== event.pointerId) return;                      // <-- Ignore if no prior pointerdown
        Na__DoorAnim__Press = null;                                              // <-- Reset pointer state

        // A PRESS, NOT NAVIGATION | Still, one finger, and (where it matters) short
        const now      = performance.now();
        const travel   = Math.max(press.travel, Math.hypot(event.clientX - press.x, event.clientY - press.y));
        const slopPx   = isTouch ? Na__DoorAnim__Config__TouchSlopPx : Na__DoorAnim__Config__ClickThresholdPx;
        const freeMode = Na__DoorAnim__IsFreeMode();
        const timed    = isTouch || freeMode;                                    // <-- An Orbit click was never timed, and still is not
        if (press.multi || travel > slopPx || (timed && (now - press.t) > Na__DoorAnim__Config__PressMaxMs)) {
            Na__DoorAnim__LastPress = null;                                      // <-- A drag between two presses is never a double press
            return;
        }
        if (Na__DoorAnim__Holds.size > 0 || Na__DrawView__GetCamera()) {        // <-- A tool is taking clicks on the model, or a 2D drawing owns the view
            Na__DoorAnim__LastPress = null;
            return;
        }

        const pointer  = { type : press.type, x : event.clientX, y : event.clientY };
        const last     = Na__DoorAnim__LastPress;
        const reachPx  = isTouch ? Na__DoorAnim__Config__DoubleTapMaxPx : Na__DoorAnim__Config__DoublePressMaxPx;
        const isSecond = !!(last
            && last.type === press.type
            && (now - last.t) <= Na__DoorAnim__Config__DoublePressMs
            && Math.hypot(pointer.x - last.x, pointer.y - last.y) <= reachPx);

        // ORBIT WITH A MOUSE OR PEN | One click acts at once
        if (!isTouch && !freeMode) {
            if (isSecond && last.hit) {                                          // <-- The first click already swung the door: do not swing it back
                Na__DoorAnim__LastPress = null;
                return;
            }
            const hit = Na__DoorAnim__PickDoorAt(pointer.x, pointer.y);
            Na__DoorAnim__LastPress = { type : press.type, x : pointer.x, y : pointer.y, t : now, hit : hit };
            if (hit) Na__DoorAnim__ToggleHit(hit, 'click', pointer);
            return;
        }

        // WALK OR FLY, OR A FINGER | The second press of a double press acts
        if (isSecond) {
            Na__DoorAnim__LastPress = null;
            let hit = Na__DoorAnim__PickDoorAt(pointer.x, pointer.y);
            if (!hit && last.hit && Na__DoorAnim__DoorRegistry.get(last.hit.doorRecord.adrName) === last.hit.doorRecord) {
                hit = last.hit;                                                  // <-- The second tap landed on the frame's edge: the first one's door
            }
            if (hit) Na__DoorAnim__ToggleHit(hit, isTouch ? 'double-tap' : 'double-click', pointer);
            return;
        }

        // THE FIRST PRESS | A tap shows the door; a single click in Walk or Fly is the look's
        const hit = isTouch ? Na__DoorAnim__PickDoorAt(pointer.x, pointer.y) : null;
        Na__DoorAnim__LastPress = { type : press.type, x : pointer.x, y : pointer.y, t : now, hit : hit };
        if (isTouch) {
            Na__DoorAnim__Notify({
                kind        : 'tap',
                hit         : hit,
                clientX     : pointer.x,
                clientY     : pointer.y,
                pointerType : 'touch',
                freeMode    : freeMode
            });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Open or Shut the Door a Press Landed On
    // ------------------------------------------------------------
    // In Walk and Fly the door then stays as it was set (MANUAL): the proximity
    // trigger leaves it alone while every other door goes on opening as you
    // approach. In Orbit a door stays automatic, as it always was, so walking in
    // later still opens it. The manual flag is set BEFORE the toggle, so the
    // 'animated' notice the toggle sends already reads it.
    // ------------------------------------------------------------
    function Na__DoorAnim__ToggleHit(hit, gesture, pointer) {
        if (!hit || !hit.doorRecord) return false;

        const doorRecord = hit.doorRecord;
        const freeMode   = Na__DoorAnim__IsFreeMode();
        if (freeMode) doorRecord.isManual = true;

        let toggled = false;
        if (doorRecord.isIndependentPanels === true && hit.panel) {
            toggled = Na__DoorAnim__TogglePanel(doorRecord, hit.panel, gesture); // <-- Exterior double: only the pressed leaf
        }
        if (!toggled) {
            Na__DoorAnim__ToggleDoor(doorRecord, gesture);                       // <-- Lockstep fallback / legacy toggle
        }

        Na__DoorAnim__Notify({
            kind        : 'toggled',
            hit         : hit,
            gesture     : gesture,
            clientX     : pointer ? pointer.x : NaN,
            clientY     : pointer ? pointer.y : NaN,
            pointerType : pointer ? pointer.type : 'mouse',
            freeMode    : freeMode,
            manual      : doorRecord.isManual === true
        });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Whether a Door Stays as a Person Set It
    // ------------------------------------------------------------
    // manual true: the Walk and Fly proximity trigger leaves the door alone.
    // manual false: it goes back to opening as you approach and shutting behind
    // you (the right-click menu's "Let It Open as You Approach"). Returns true
    // when anything changed.
    // ------------------------------------------------------------
    function Na__DoorAnim__SetManual(doorRecord, manual) {
        if (!doorRecord || Na__DoorAnim__DoorRegistry.get(doorRecord.adrName) !== doorRecord) return false;

        const next = manual === true;
        if ((doorRecord.isManual === true) === next) return false;

        doorRecord.isManual = next;
        Na__RenderLoop__RequestRender();                                         // <-- Walk and Fly pick it up on their next frame
        Na__DoorAnim__Notify({ kind : 'manual', doorRecord : doorRecord, manual : next });
        console.log(`[DoorAnimation] ${next ? 'Kept as set' : 'Opens as you approach again'}: "${doorRecord.adrName}"`);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does a Door Stay as a Person Set It?
    // ------------------------------------------------------------
    function Na__DoorAnim__IsManual(doorRecord) {
        return !!(doorRecord && doorRecord.isManual === true);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Animation Engine
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Ease In-Out Cubic
    // ------------------------------------------------------------
    function Na__DoorAnim__EaseInOutCubic(t) {
        return t < 0.5
            ? 4 * t * t * t                                                     // <-- Ease in (accelerate)
            : 1 - Math.pow(-2 * t + 2, 3) / 2;                                 // <-- Ease out (decelerate)
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Whether an Animation State Is Active
    // ------------------------------------------------------------
    function Na__DoorAnim__IsAnimatingState(state) {
        return state === Na__DoorAnim__STATE_OPENING || state === Na__DoorAnim__STATE_CLOSING;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Opposite Target Progress for a Toggle
    // ------------------------------------------------------------
    function Na__DoorAnim__ResolveToggleEndProgress(animationTarget) {
        if (animationTarget.state === Na__DoorAnim__STATE_CLOSED) return 1;
        if (animationTarget.state === Na__DoorAnim__STATE_OPEN) return 0;
        if (animationTarget.state === Na__DoorAnim__STATE_OPENING) return 0;
        if (animationTarget.state === Na__DoorAnim__STATE_CLOSING) return 1;
        return animationTarget.currentProgress >= 0.5 ? 0 : 1;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Start or Reverse One Animation State Target
    // ------------------------------------------------------------
    function Na__DoorAnim__AnimateTargetToProgress(animationTarget, endProgress, baseDurationMs) {
        const startProgress = Number.isFinite(animationTarget.currentProgress)
            ? animationTarget.currentProgress
            : 0;
        const remainingTravel = Math.abs(endProgress - startProgress);

        animationTarget.animStartProgress = startProgress;
        animationTarget.animEndProgress   = endProgress;
        animationTarget.animElapsedMs     = 0;
        animationTarget.animFreshStart    = true;                                // <-- v1.11.0: the first frame's step is capped (see AdvanceAnimationState)
        animationTarget.animDurationMs    = baseDurationMs * remainingTravel;
        animationTarget.state             = endProgress === 1
            ? Na__DoorAnim__STATE_OPENING
            : Na__DoorAnim__STATE_CLOSING;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Toggle One Animation State Target
    // ------------------------------------------------------------
    function Na__DoorAnim__ToggleAnimationTarget(animationTarget, baseDurationMs) {
        const endProgress = Na__DoorAnim__ResolveToggleEndProgress(animationTarget);
        Na__DoorAnim__AnimateTargetToProgress(animationTarget, endProgress, baseDurationMs);
        return endProgress;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Synchronize ADR-Level Legacy State Aliases
    // ------------------------------------------------------------
    function Na__DoorAnim__SyncLegacyDoorState(doorRecord) {
        if (!doorRecord || doorRecord.isIndependentPanels !== true) return;

        const primaryPanel = doorRecord.legacyPrimaryPanel || doorRecord.panels[0];
        if (!primaryPanel) return;

        doorRecord.state             = primaryPanel.state;
        doorRecord.currentProgress   = primaryPanel.currentProgress;
        doorRecord.animStartProgress = primaryPanel.animStartProgress;
        doorRecord.animEndProgress   = primaryPanel.animEndProgress;
        doorRecord.animElapsedMs     = primaryPanel.animElapsedMs;
        doorRecord.animDurationMs    = primaryPanel.animDurationMs;
        doorRecord.currentAngleRad   = doorRecord.targetAngleRad * primaryPanel.currentProgress;
        doorRecord.animStartAngleRad = doorRecord.targetAngleRad * primaryPanel.animStartProgress;
        doorRecord.animEndAngleRad   = doorRecord.targetAngleRad * primaryPanel.animEndProgress;
    }
    // ------------------------------------------------------------


    // FUNCTION | Toggle Door Open or Closed
    // ------------------------------------------------------------
    // Animation is driven by a unified [0..1] progress value that scales every
    // panel's targetAngleRad / mveDistanceUnits in lockstep. This means a
    // bifold cascade with mixed ROT-only + ROT+MVE panels still finishes its
    // travel at exactly the same instant.
    //
    // V1.3.0: bifolds use `doorRecord.effectiveDurationMs` (the base duration
    // multiplied by `BifoldDurationMultiplier`) so the cascade reads as a slow
    // accordion fold; everything else uses the base AnimationDurationMs.
    //
    // V1.11.0: source (optional) says who asked - 'proximity', 'menu', 'click',
    // 'double-click', 'double-tap' - and reaches the listeners with the door.
    function Na__DoorAnim__ToggleDoor(doorRecord, source) {
        const baseDurationMs = Number.isFinite(doorRecord.effectiveDurationMs) && doorRecord.effectiveDurationMs > 0
            ? doorRecord.effectiveDurationMs
            : Na__DoorAnim__Config__AnimationDurationMs;

        let opening = false;
        if (doorRecord.isIndependentPanels === true) {
            const endProgress = Na__DoorAnim__ResolveToggleEndProgress(doorRecord);
            doorRecord.panels.forEach((panel) => {
                if (panel.type !== Na__DoorAnim__MOD_TYPE_FIXED) {
                    Na__DoorAnim__AnimateTargetToProgress(panel, endProgress, baseDurationMs);
                }
            });
            Na__DoorAnim__SyncLegacyDoorState(doorRecord);
            opening = endProgress === 1;
            console.log(`[DoorAnimation] ${endProgress === 1 ? 'Opening' : 'Closing'} all independent panels: "${doorRecord.adrName}"`);
        } else {
            const wasAnimating = Na__DoorAnim__IsAnimatingState(doorRecord.state);
            const endProgress  = Na__DoorAnim__ToggleAnimationTarget(doorRecord, baseDurationMs);
            const actionLabel  = wasAnimating
                ? 'Reversed mid-animation'
                : (endProgress === 1 ? 'Opening' : 'Closing');
            opening = endProgress === 1;
            console.log(`[DoorAnimation] ${actionLabel}: "${doorRecord.adrName}" (${baseDurationMs}ms)`);
        }

        Na__RenderLoop__RequestRender();                                         // <-- Wake render loop so door animation can begin
        Na__DoorAnim__Notify({ kind : 'animated', doorRecord : doorRecord, panel : null, opening : opening, source : source || 'api' });
    }
    // ------------------------------------------------------------


    // FUNCTION | Toggle One Independently Coupled Door Panel
    // ------------------------------------------------------------
    function Na__DoorAnim__TogglePanel(doorRecord, panel, source) {
        if (!doorRecord || !panel || doorRecord.isIndependentPanels !== true) return false;
        if (!doorRecord.panels.includes(panel) || panel.type === Na__DoorAnim__MOD_TYPE_FIXED) return false;

        const baseDurationMs = Number.isFinite(doorRecord.effectiveDurationMs) && doorRecord.effectiveDurationMs > 0
            ? doorRecord.effectiveDurationMs
            : Na__DoorAnim__Config__AnimationDurationMs;
        const wasAnimating = Na__DoorAnim__IsAnimatingState(panel.state);
        const endProgress  = Na__DoorAnim__ToggleAnimationTarget(panel, baseDurationMs);
        const actionLabel  = wasAnimating
            ? 'Reversed panel mid-animation'
            : (endProgress === 1 ? 'Opening panel' : 'Closing panel');

        Na__DoorAnim__SyncLegacyDoorState(doorRecord);
        Na__RenderLoop__RequestRender();
        console.log(`[DoorAnimation] ${actionLabel}: "${doorRecord.adrName}" / "${panel.modObjectMesh.name}"`);
        Na__DoorAnim__Notify({ kind : 'animated', doorRecord : doorRecord, panel : panel, opening : endProgress === 1, source : source || 'api' });
        return true;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Apply Rotation+Translation to a Single MOD Object
    // ------------------------------------------------------------
    // Panel-aware applier. Resets the MOD to its initial transform and then
    // composes the rotation (around Y, around the hinge pivot) and translation
    // (along the resolved local axis) determined by the panel descriptor.
    function Na__DoorAnim__ApplyPanelTransform(modObject, panel, progress) {
        if (!modObject) return;
        Na__DoorAnim__ComputePanelLocalPose(panel, progress, modObject.position, modObject.quaternion);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Local Pose of One Panel at a Progress, Touching Nothing
    // ------------------------------------------------------------
    // Writes the MOD's local position and quaternion at progress [0..1] into
    // outPosition and outQuaternion: the initial transform, turned about the
    // hinge pivot for ROT_* panels and slid along the track for MVE_* panels.
    // FIXED panels answer their initial transform. ApplyPanelTransform writes
    // the answer straight onto the MOD; the Layout Editor reads it to draw a
    // door open on a plan and to trace its swing.
    // ------------------------------------------------------------
    function Na__DoorAnim__ComputePanelLocalPose(panel, progress, outPosition, outQuaternion) {
        // Step 1: Start from the initial transform of the MOD node
        outPosition.copy(panel.initialPosition);
        outQuaternion.copy(panel.initialQuaternion);

        // Step 2: Apply rotation about the hinge pivot for ROT_* panels
        if (panel.type === Na__DoorAnim__MOD_TYPE_ROT_ONLY || panel.type === Na__DoorAnim__MOD_TYPE_ROT_MVE) {
            // rotationSign is -1 for mirrored door instances so the local +Y
            // rotation maps to the intended world swing (see ResolveMirrorSign).
            const angleRad = panel.targetAngleRad * progress * panel.rotationSign;
            const rotQuat  = Na__DoorAnim__PoseQuaternion.setFromAxisAngle(Na__DoorAnim__Y_AXIS, angleRad);
            const pivot    = panel.pivotLocalPosition;

            // Pivot rotation: shift to pivot-origin, rotate, shift back, then post-multiply orientation.
            outPosition.sub(pivot);
            outPosition.applyQuaternion(rotQuat);
            outPosition.add(pivot);
            outQuaternion.premultiply(rotQuat);
        }

        // Step 3: Apply linear translation for MVE_* panels (additive on top of any rotation)
        if (panel.type === Na__DoorAnim__MOD_TYPE_ROT_MVE || panel.type === Na__DoorAnim__MOD_TYPE_MVE_ONLY) {
            if (panel.mveAxisVector) {
                const distance = panel.mveDistanceUnits * progress;
                outPosition.addScaledVector(panel.mveAxisVector, distance);
            }
        }

        // FIXED panels: no transform change (intentionally untouched).
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Progress the 3D View Holds a Panel At
    // ------------------------------------------------------------
    // Independent panels keep their own progress; every other panel shares its
    // door's. A record built outside the registry was never animated and reads 0.
    // ------------------------------------------------------------
    function Na__DoorAnim__GetLiveProgress(doorRecord, panel) {
        const source = (doorRecord && doorRecord.isIndependentPanels === true && panel) ? panel : doorRecord;
        const value  = source ? source.currentProgress : 0;
        return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Animation Progress to All Panels (Mesh + Linework)
    // ------------------------------------------------------------
    function Na__DoorAnim__ApplyAllPanels(doorRecord, progress) {
        for (const panel of doorRecord.panels) {
            Na__DoorAnim__ApplyPanelTransform(panel.modObjectMesh,     panel, progress);
            Na__DoorAnim__ApplyPanelTransform(panel.modObjectLinework, panel, progress);
        }

        // Update progress + backward-compat angle for legacy Walk Mode reads
        doorRecord.currentProgress = progress;
        doorRecord.currentAngleRad = doorRecord.targetAngleRad * progress;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Advance One Animation State by a Frame Delta
    // ------------------------------------------------------------
    // v1.11.0: an Orbit view at rest draws no frames, so the frame that wakes for
    // a door brings the whole idle gap as its delta, and the 600 ms swing ended in
    // that one frame: doors snapped open in Orbit. The first step of each
    // animation is capped at one frame; every later step is real time, so a slow
    // device still swings a door in its proper time.
    function Na__DoorAnim__AdvanceAnimationState(animationTarget, deltaMs) {
        const elapsedStep = Math.max(0, Number.isFinite(deltaMs) ? deltaMs : 0);
        animationTarget.animElapsedMs += animationTarget.animFreshStart === true
            ? Math.min(elapsedStep, Na__DoorAnim__FIRST_STEP_MAX_MS)
            : elapsedStep;
        animationTarget.animFreshStart = false;

        const durationMs = Number.isFinite(animationTarget.animDurationMs) && animationTarget.animDurationMs > 0
            ? animationTarget.animDurationMs
            : 0;
        const rawT   = durationMs > 0 ? Math.min(animationTarget.animElapsedMs / durationMs, 1.0) : 1.0;
        const easedT = Na__DoorAnim__EaseInOutCubic(rawT);
        const progress = animationTarget.animStartProgress
            + (animationTarget.animEndProgress - animationTarget.animStartProgress) * easedT;

        animationTarget.currentProgress = progress;
        return { rawT: rawT, progress: progress };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Complete One Animation State
    // ------------------------------------------------------------
    function Na__DoorAnim__CompleteAnimationState(animationTarget, restDurationMs) {
        if (animationTarget.state === Na__DoorAnim__STATE_OPENING) {
            animationTarget.state = Na__DoorAnim__STATE_OPEN;
        } else if (animationTarget.state === Na__DoorAnim__STATE_CLOSING) {
            animationTarget.state = Na__DoorAnim__STATE_CLOSED;
        }
        animationTarget.currentProgress = animationTarget.animEndProgress;
        animationTarget.animDurationMs  = restDurationMs;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Update Independently Coupled Panels for One Door
    // ------------------------------------------------------------
    function Na__DoorAnim__UpdateIndependentPanels(doorRecord, deltaMs) {
        let updatedPanelCount = 0;
        const restDurationMs = Number.isFinite(doorRecord.effectiveDurationMs) && doorRecord.effectiveDurationMs > 0
            ? doorRecord.effectiveDurationMs
            : Na__DoorAnim__Config__AnimationDurationMs;

        doorRecord.panels.forEach((panel) => {
            if (!Na__DoorAnim__IsAnimatingState(panel.state)) return;

            const frame = Na__DoorAnim__AdvanceAnimationState(panel, deltaMs);
            Na__DoorAnim__ApplyPanelTransform(panel.modObjectMesh, panel, frame.progress);
            Na__DoorAnim__ApplyPanelTransform(panel.modObjectLinework, panel, frame.progress);
            updatedPanelCount++;

            if (frame.rawT >= 1.0) {
                Na__DoorAnim__CompleteAnimationState(panel, restDurationMs);
                console.log(`[DoorAnimation] Panel ${panel.state === Na__DoorAnim__STATE_OPEN ? 'opened' : 'closed'}: "${doorRecord.adrName}" / "${panel.modObjectMesh.name}"`);
            }
        });

        if (updatedPanelCount > 0) {
            Na__DoorAnim__SyncLegacyDoorState(doorRecord);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Update All Door Animations (called per frame)
    // ------------------------------------------------------------
    function Na__DoorAnimation__Update(deltaMs) {
        if (!Na__DoorAnim__Initialized) return;                                  // <-- Skip if not initialized
        if (Na__DoorAnim__DoorRegistry.size === 0) return;                       // <-- No doors to animate

        Na__DoorAnim__DoorRegistry.forEach((doorRecord) => {
            if (doorRecord.isIndependentPanels === true) {
                Na__DoorAnim__UpdateIndependentPanels(doorRecord, deltaMs);
                return;
            }

            if (!Na__DoorAnim__IsAnimatingState(doorRecord.state)) {
                return;                                                          // <-- Skip idle doors
            }

            const frame = Na__DoorAnim__AdvanceAnimationState(doorRecord, deltaMs);
            Na__DoorAnim__ApplyAllPanels(doorRecord, frame.progress);             // <-- Cascade transform across every panel

            if (frame.rawT >= 1.0) {
                const restDurationMs = Number.isFinite(doorRecord.effectiveDurationMs) && doorRecord.effectiveDurationMs > 0
                    ? doorRecord.effectiveDurationMs
                    : Na__DoorAnim__Config__AnimationDurationMs;
                Na__DoorAnim__CompleteAnimationState(doorRecord, restDurationMs);
                console.log(`[DoorAnimation] ${doorRecord.state === Na__DoorAnim__STATE_OPEN ? 'Opened' : 'Closed'}: "${doorRecord.adrName}"`);
            }
        });

        // FRAME HOOKS | After every door has moved this frame (the hint outline follows a swinging leaf)
        if (Na__DoorAnim__FrameHooks.size > 0) {
            Na__DoorAnim__FrameHooks.forEach((hook) => {
                try {
                    hook(deltaMs);
                } catch (error) {
                    console.warn('[DoorAnimation] A door frame hook failed:', error);
                }
            });
        }
    }
    // ------------------------------------------------------------




    // FUNCTION | Check Whether Any Door Is Currently Animating
    // ------------------------------------------------------------
    function Na__DoorAnimation__HasActiveAnimations() {
        let hasActiveAnimations = false;

        Na__DoorAnim__DoorRegistry.forEach((doorRecord) => {
            if (doorRecord.isIndependentPanels === true) {
                if (doorRecord.panels.some((panel) => Na__DoorAnim__IsAnimatingState(panel.state))) {
                    hasActiveAnimations = true;
                }
            } else if (Na__DoorAnim__IsAnimatingState(doorRecord.state)) {
                hasActiveAnimations = true;
            }
        });

        return hasActiveAnimations;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Door Animation System
    // ------------------------------------------------------------
    // Accepts arrays of model groups for multi-storey support.
    // Backward-compatible: a single Group passed for meshGroups or lineworkGroups
    // is automatically wrapped in an array.
    // ------------------------------------------------------------
    function Na__DoorAnimation__Initialize(scene, camera, rendererDomElement, meshGroups, lineworkGroups, config) {
        if (Na__DoorAnim__Initialized) {
            console.warn('[DoorAnimation] Already initialized, skipping');
            return;
        }

        // Store references
        Na__DoorAnim__Scene               = scene;                               // <-- Scene reference
        Na__DoorAnim__Camera              = camera;                              // <-- Camera reference
        Na__DoorAnim__RendererDomElement  = rendererDomElement;                  // <-- Canvas DOM element

        // Normalize inputs: wrap single groups in arrays for backward compatibility
        Na__DoorAnim__ModelGroupsMesh     = Array.isArray(meshGroups)     ? meshGroups     : (meshGroups     ? [meshGroups]     : []);
        Na__DoorAnim__ModelGroupsLinework = Array.isArray(lineworkGroups) ? lineworkGroups  : (lineworkGroups ? [lineworkGroups] : []);

        // Apply config overrides
        if (config) {
            if (Number.isFinite(config['3dObject__Interaction__DoorAnimation__AnimationDurationMs'])) {
                Na__DoorAnim__Config__AnimationDurationMs = config['3dObject__Interaction__DoorAnimation__AnimationDurationMs'];
            }
            if (Number.isFinite(config['3dObject__Interaction__DoorAnimation__BifoldDurationMultiplier'])
                && config['3dObject__Interaction__DoorAnimation__BifoldDurationMultiplier'] > 0) {
                Na__DoorAnim__Config__BifoldDurationMultiplier = config['3dObject__Interaction__DoorAnimation__BifoldDurationMultiplier'];
            }
            if (Number.isFinite(config['3dObject__Interaction__DoorAnimation__DefaultRotationDeg'])) {
                Na__DoorAnim__Config__DefaultRotationDeg = config['3dObject__Interaction__DoorAnimation__DefaultRotationDeg'];
            }
            if (Number.isFinite(config['3dObject__Interaction__DoorAnimation__ClickThresholdPx'])) {
                Na__DoorAnim__Config__ClickThresholdPx = config['3dObject__Interaction__DoorAnimation__ClickThresholdPx'];
            }
            if (typeof config['3dObject__Interaction__DoorAnimation__MultiPanelEnabled'] === 'boolean') {
                Na__DoorAnim__Config__MultiPanelEnabled = config['3dObject__Interaction__DoorAnimation__MultiPanelEnabled'];
            }
            if (typeof config['3dObject__Interaction__DoorAnimation__InteriorRotationInverted'] === 'boolean') {
                Na__DoorAnim__Config__InteriorRotationInverted = config['3dObject__Interaction__DoorAnimation__InteriorRotationInverted'];
            }
            if (typeof config['3dObject__Interaction__DoorAnimation__IndependentPanelsEnabled'] === 'boolean') {
                Na__DoorAnim__Config__IndependentPanelsEnabled = config['3dObject__Interaction__DoorAnimation__IndependentPanelsEnabled'];
            }
            if (Array.isArray(config['3dObject__Interaction__DoorAnimation__IndependentPanelAdrNameTokens'])) {
                const normalizedTokens = config['3dObject__Interaction__DoorAnimation__IndependentPanelAdrNameTokens']
                    .filter((token) => typeof token === 'string')
                    .map((token) => token.trim())
                    .filter((token) => token.length > 0);
                if (normalizedTokens.length > 0) {
                    Na__DoorAnim__Config__IndependentPanelAdrNameTokens = normalizedTokens;
                }
            }

            // v1.11.0 | What makes a press, and a double press
            const readPositive = (key, fallback) => {
                const value = config[key];
                return (Number.isFinite(value) && value > 0) ? value : fallback;
            };
            Na__DoorAnim__Config__DoublePressMs    = readPositive('3dObject__Interaction__DoorAnimation__DoublePressMs',    Na__DoorAnim__Config__DoublePressMs);
            Na__DoorAnim__Config__DoublePressMaxPx = readPositive('3dObject__Interaction__DoorAnimation__DoublePressMaxPx', Na__DoorAnim__Config__DoublePressMaxPx);
            Na__DoorAnim__Config__DoubleTapMaxPx   = readPositive('3dObject__Interaction__DoorAnimation__DoubleTapMaxPx',   Na__DoorAnim__Config__DoubleTapMaxPx);
            Na__DoorAnim__Config__TouchSlopPx      = readPositive('3dObject__Interaction__DoorAnimation__TouchSlopPx',      Na__DoorAnim__Config__TouchSlopPx);
            Na__DoorAnim__Config__PressMaxMs       = readPositive('3dObject__Interaction__DoorAnimation__PressMaxMs',       Na__DoorAnim__Config__PressMaxMs);
        }

        // Initialized first: the scan's announcement reaches listeners that ask for a pick at once
        Na__DoorAnim__Initialized = true;                                        // <-- Mark as initialized

        // Scan scene graph for door assemblies (both mesh and linework)
        Na__DoorAnimation__ScanForDoors();                                       // <-- Build door registry

        // Register pointer event handlers for press detection. Passive and never
        // captured: navigation sees every event as before.
        const passive = { passive : true };
        rendererDomElement.addEventListener('pointerdown',   Na__DoorAnim__OnPointerDown,   passive);  // <-- Pointer down
        rendererDomElement.addEventListener('pointermove',   Na__DoorAnim__OnPointerMove,   passive);  // <-- How far a press travels
        rendererDomElement.addEventListener('pointerup',     Na__DoorAnim__OnPointerUp,     passive);  // <-- Pointer up
        rendererDomElement.addEventListener('pointercancel', Na__DoorAnim__OnPointerCancel, passive);  // <-- A browser took the pointer

        Na__RenderLoop__RequestRender();                                         // <-- Ensure first door-ready frame is shown
        console.log('[DoorAnimation] Door animation system initialized');
    }
    // ------------------------------------------------------------


    // FUNCTION | Rebind Door Model Groups After Scene Reload
    // ------------------------------------------------------------
    function Na__DoorAnimation__RebindModelGroups(meshGroups, lineworkGroups) {
        if (!Na__DoorAnim__Initialized) {
            console.warn('[DoorAnimation] Cannot rebind before initialization');
            return false;
        }

        Na__DoorAnim__ModelGroupsMesh     = Array.isArray(meshGroups)     ? meshGroups     : (meshGroups     ? [meshGroups]     : []);
        Na__DoorAnim__ModelGroupsLinework = Array.isArray(lineworkGroups) ? lineworkGroups : (lineworkGroups ? [lineworkGroups] : []);

        Na__DoorAnimation__ScanForDoors();
        Na__RenderLoop__RequestRender();                                         // <-- Redraw after swapping model groups
        console.log(`[DoorAnimation] Rebound model groups (${Na__DoorAnim__ModelGroupsMesh.length} mesh, ${Na__DoorAnim__ModelGroupsLinework.length} linework)`);
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Door Animation Public API
    // ------------------------------------------------------------
    export {
        Na__DoorAnimation__Initialize,                                           // <-- Initialize system
        Na__DoorAnimation__RebindModelGroups,                                    // <-- Rebind loaded model groups after group switch
        Na__DoorAnimation__Update,                                               // <-- Per-frame update
        Na__DoorAnimation__HasActiveAnimations,                                  // <-- True while any door animation is running
        Na__DoorAnimation__ScanForDoors,                                         // <-- Re-scan scene graph
        Na__DoorAnim__DoorRegistry,                                              // <-- Door registry Map (for proximity system)
        Na__DoorAnim__SetClickHold,                                              // <-- A tool takes clicks on the model (vegetation and entourage tools)
        Na__DoorAnim__IsClickHeld,                                               // <-- Is a tool taking clicks? (the hint module stays quiet)
        Na__DoorAnim__ToggleDoor,                                                // <-- Toggle whole door open/close (legacy + external callers)
        Na__DoorAnim__TogglePanel,                                               // <-- Toggle one panel on explicitly independent ADRs
        Na__DoorAnim__ToggleHit,                                                 // <-- Open or shut a picked door as a person's press would (v1.11.0)
        Na__DoorAnim__PickDoorAt,                                                // <-- The door a person can see at a point on the canvas (v1.11.0)
        Na__DoorAnim__SetManual,                                                 // <-- Keep a door as set, or hand it back to proximity (v1.11.0)
        Na__DoorAnim__IsManual,                                                  // <-- Does a door stay as a person set it? (v1.11.0)
        Na__DoorAnim__OnInteraction,                                             // <-- Taps, toggles, manual changes, a new registry (v1.11.0)
        Na__DoorAnim__OnFrame,                                                   // <-- Each 3D frame after the doors move (v1.11.0)
        Na__DoorAnim__FindAdrAncestor,                                           // <-- Walk a raycast hit up to its ADR (Context Menu System)
        Na__DoorAnim__ResolveHitPanel,                                           // <-- Resolve a raycast hit to one panel (Context Menu System)
        Na__DoorAnim__IsDoorOpen,                                                // <-- Read-only open/closed query for menu labelling
        Na__DoorAnim__DescribeDoors,                                             // <-- Door records for any groups, never registered (Layout Editor plans)
        Na__DoorAnim__ComputePanelLocalPose,                                     // <-- A panel's local pose at a progress, touching nothing
        Na__DoorAnim__ApplyPanelTransform,                                       // <-- Write that pose onto a MOD
        Na__DoorAnim__GetLiveProgress,                                           // <-- The progress the 3D view holds a panel at
        Na__DoorAnim__MOD_TYPE_ROT_ONLY,                                         // <-- Panel type names, for readers of a record's panels
        Na__DoorAnim__MOD_TYPE_ROT_MVE,
        Na__DoorAnim__MOD_TYPE_MVE_ONLY,
        Na__DoorAnim__MOD_TYPE_FIXED
        // Removed (v1.4.0): Na__DoorAnim__FindModRotChild — superseded by FindAllAnimatableMods
        // Removed (v1.4.0): Na__DoorAnim__ApplyPivotRotation — superseded by ApplyAllPanels progress path
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

