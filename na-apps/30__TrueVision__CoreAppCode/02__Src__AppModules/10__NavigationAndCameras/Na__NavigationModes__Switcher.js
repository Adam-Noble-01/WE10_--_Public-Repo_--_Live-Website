// =============================================================================
// TRUEVISION3D - NAVIGATION MODES - PROGRAMMATIC MODE SWITCHER
// =============================================================================
//
// FILE       : Na__NavigationModes__Switcher.js
// NAMESPACE  : Na__NavigationModes
// MODULE     : Navigation Modes - Programmatic Mode Switcher
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Single shared entry point for switching navigation mode from
//              anywhere in the app without importing the toolbar internals
// CREATED    : 27-Aug-2026
//
// DESCRIPTION:
// - Index.html owns the walk/fly mutual-exclusivity toggle wrappers because
//   only it holds the live camera, controls and toolbar references.
// - Those wrappers were previously reachable only by the Hotkeys Manager.
//   Presentation Mode now needs the same capability so a saved scene can
//   declare the navigation mode it should be viewed in.
// - Index.html registers its wrappers here once during boot; any module can
//   then call Na__NavigationModes__SwitchToMode with orbit, walk or fly.
// - Requests for a mode the current model does not enable are ignored, as
//   are requests for the mode already active - matching hotkey behaviour.
//
// INTEGRATION:
// - Registered from Index.html after the toggle wrappers are defined.
// - Consumed by Na__PresentationMode__Camera__SceneTransition.js.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 27-Aug-2026 - Version 1.0.0
// - Initial implementation to support per-scene navigation modes in
//   Presentation Mode.
//
// 30-Nov-2026 - Version 1.0.1
// - Added ReleaseForSceneTransition and EnterSceneModeAtCurrentPose so saved
//   scenes release Walk/Fly in place before moving and enter their target mode
//   on arrival without overwriting the scene's saved lens or pose.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Enabled Mode Availability Checks
    // ------------------------------------------------------------
    import {
        Na__NavigationModes__IsWalkEnabled,
        Na__NavigationModes__IsFlyEnabled
    } from './Na__NavigationModes__State.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Recognised Navigation Mode Names
    // ------------------------------------------------------------
    const Na__NavModeSwitch__VALID_MODES = ['orbit', 'walk', 'fly'];  // <-- Anything else is rejected
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Registered Switch Handlers
    // ------------------------------------------------------------
    let Na__NavModeSwitch__Handlers = null;   // <-- Handler set supplied by Index.html during boot
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Registration
// -----------------------------------------------------------------------------

    // FUNCTION | Register the Host Application's Mode Switch Handlers
    // ------------------------------------------------------------
    function Na__NavigationModes__RegisterModeSwitcher(handlers) {
        if (!handlers
            || typeof handlers.getActiveMode !== 'function'
            || typeof handlers.toOrbit       !== 'function'
            || typeof handlers.toWalk        !== 'function'
            || typeof handlers.toFly         !== 'function') {
            console.warn('[TrueVision3D] Mode switcher registration ignored - incomplete handler set.');
            return;
        }
        Na__NavModeSwitch__Handlers = handlers;                              // <-- Store for later programmatic use
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mode Queries
// -----------------------------------------------------------------------------

    // FUNCTION | Read the Currently Active Navigation Mode
    // ------------------------------------------------------------
    function Na__NavigationModes__GetActiveMode() {
        if (!Na__NavModeSwitch__Handlers) return null;                       // <-- Not registered yet
        return Na__NavModeSwitch__Handlers.getActiveMode();
    }
    // ------------------------------------------------------------


    // FUNCTION | Check Whether a Mode Name Is Valid and Available on This Model
    // ------------------------------------------------------------
    function Na__NavigationModes__IsModeAvailable(mode) {
        if (!Na__NavModeSwitch__VALID_MODES.includes(mode)) return false;    // <-- Unknown name
        if (mode === 'walk') return Na__NavigationModes__IsWalkEnabled();    // <-- Gated by project config
        if (mode === 'fly')  return Na__NavigationModes__IsFlyEnabled();     // <-- Gated by project config
        return true;                                                         // <-- Orbit is always available
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mode Switching
// -----------------------------------------------------------------------------

    // FUNCTION | Switch the Application to a Named Navigation Mode
    // ------------------------------------------------------------
    // Returns true only when a mode change was actually performed, so callers
    // can tell "already there" and "not permitted" apart from a real switch.
    // ------------------------------------------------------------
    function Na__NavigationModes__SwitchToMode(mode) {
        if (!Na__NavModeSwitch__Handlers) return false;                         // <-- Boot not finished / never registered
        if (!Na__NavigationModes__IsModeAvailable(mode)) return false;          // <-- Unknown or disabled for this model
        if (Na__NavModeSwitch__Handlers.getActiveMode() === mode) return false; // <-- Already active, no-op

        if (mode === 'orbit') {
            Na__NavModeSwitch__Handlers.toOrbit();                           // <-- Exits whichever of walk/fly is active
        } else if (mode === 'walk') {
            Na__NavModeSwitch__Handlers.toWalk();                            // <-- Silently exits fly, then activates walk
        } else {
            Na__NavModeSwitch__Handlers.toFly();                             // <-- Silently exits walk, then activates fly
        }

        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Release Walk/Fly In Place Ahead of a Saved Scene Transition
    // ------------------------------------------------------------
    // Returns the navigation mode that was active immediately before release so
    // EnterSceneModeAtCurrentPose knows whether the viewer's mode changed.
    // ------------------------------------------------------------
    function Na__NavigationModes__ReleaseForSceneTransition() {
        if (!Na__NavModeSwitch__Handlers) return 'orbit';
        const previousMode = Na__NavModeSwitch__Handlers.getActiveMode() || 'orbit';
        if (previousMode === 'orbit') return 'orbit';

        if (typeof Na__NavModeSwitch__Handlers.releaseInPlace === 'function') {
            Na__NavModeSwitch__Handlers.releaseInPlace();
        } else {
            Na__NavModeSwitch__Handlers.toOrbit();
        }
        return previousMode;
    }
    // ------------------------------------------------------------


    // FUNCTION | Enter a Scene's Authored Navigation Mode Without Altering Pose or Lens
    // ------------------------------------------------------------
    function Na__NavigationModes__EnterSceneModeAtCurrentPose(targetMode, previousMode = 'orbit') {
        if (!Na__NavModeSwitch__Handlers) return false;
        const effectiveMode = Na__NavigationModes__IsModeAvailable(targetMode) ? targetMode : 'orbit';

        if (typeof Na__NavModeSwitch__Handlers.enterAtPose === 'function') {
            Na__NavModeSwitch__Handlers.enterAtPose(effectiveMode, previousMode);
            return effectiveMode !== previousMode;
        }
        return Na__NavigationModes__SwitchToMode(effectiveMode);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Programmatic Mode Switcher API
    // ------------------------------------------------------------
    export {
        Na__NavigationModes__RegisterModeSwitcher,
        Na__NavigationModes__GetActiveMode,
        Na__NavigationModes__IsModeAvailable,
        Na__NavigationModes__SwitchToMode,
        Na__NavigationModes__ReleaseForSceneTransition,
        Na__NavigationModes__EnterSceneModeAtCurrentPose
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
