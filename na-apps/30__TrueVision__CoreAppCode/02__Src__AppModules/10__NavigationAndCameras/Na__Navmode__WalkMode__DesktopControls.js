// =============================================================================
// TRUEVISION3D - WALK MODE DESKTOP CONTROLS
// =============================================================================
//
// FILE       : Na__Navmode__WalkMode__DesktopControls.js
// NAMESPACE  : TrueVision3D
// MODULE     : Walk Mode Navigation - Desktop Controls (Mouse + Keyboard)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : First-person keyboard and mouse input for walk mode on desktop
// CREATED    : 23-Feb-2026
//
// DESCRIPTION:
// - Handles directional movement input and the sprint hold. The keys are
//   the 3D Model tab file's Walk held keys (Na__Hotkeys__3dModelTab__.json,
//   Na__TrueVision__HeldKeysDictionary, through Na__AppUtils__ModelTabKeys__):
//   W A S D and the arrows, Shift to sprint, as shipped.
// - Manages Pointer Lock API for mouse look (yaw + pitch).
// - Feeds input values to the WalkMode SystemLogic module via setters.
// - Completely independent from orbit mode mouse/keyboard controls.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.1.0 (TrueVision3D v2.190.50)
// - Added middle-mouse drag look (button 1) with Windows autoscroll/auxclick
//   suppression, window blur release, and Na__WalkModeDesktop__SetLeftDragLookBlocked
//   matching Fly mode so left-painting tools (Vegetation Brush) work smoothly.
//
// 14-Dec-2026 - Version 1.0.2
// - Added input-field focus guard so typing in panel inputs does not move the
//   walker, and suppressed default browser scrolling on held Walk arrow keys.
//
// 02-Dec-2026 - Version 1.0.1 (TrueVision3D v2.190.12)
// - THE KEYS COME FROM THE HOTKEY FILE (Adam, 02-Dec-2026). The key state
//   records only keys the file binds to Walk, and forward, back, left, right
//   and sprint are read through Na__ModelKeys__IsHeld. Same keys as before.
//
// 23-Feb-2026 - Version 1.0.0
// - Initial implementation of desktop walk mode controls.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Walk Mode System Logic Imports
    // ------------------------------------------------------------
    import {
        Na__WalkMode__SetMovementInput,
        Na__WalkMode__AccumulateLookInput
    } from './Na__Navmode__WalkMode__SystemLogic.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Walk's Held Keys, From the 3D Model Tab's Hotkey File
    // ------------------------------------------------------------
    // @delegate: ../03__AppUtils/Na__AppUtils__ModelTabKeys__.js
    // ------------------------------------------------------------
    import {
        Na__ModelKeys__MODE_WALK,
        Na__ModelKeys__HeldKeyName,
        Na__ModelKeys__IsHeldKey,
        Na__ModelKeys__IsHeld
    } from '../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State Variables
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Configuration
    // ------------------------------------------------------------
    let Na__WalkModeDesktop__MouseSensitivity              = 0.002;      // <-- Mouse look sensitivity (overridden by config)
    let Na__WalkModeDesktop__Active                        = false;      // <-- Desktop controls active flag
    let Na__WalkModeDesktop__DomElement                    = null;       // <-- Canvas DOM element for pointer lock
    // ------------------------------------------------------------


    // MODULE VARIABLES | Keyboard State
    // ------------------------------------------------------------
    // Lower-case event.key names ('w', 'arrowup', 'shift'), true while held.
    // Only keys the hotkey file binds to Walk are ever recorded.
    // ------------------------------------------------------------
    const Na__WalkModeDesktop__KeyState = {};
    // ------------------------------------------------------------


    // MODULE VARIABLES | Pointer Lock State
    // ------------------------------------------------------------
    let Na__WalkModeDesktop__PointerLocked                 = false;      // <-- Pointer lock active

    // ------------------------------------------------------------
    // LOOK MODE DEFAULT | Changed 14-Aug-2026 - Adam Noble
    // ------------------------------------------------------------
    // TEMPORARY ROLLOUT. On trial as the new default rather than settled, and
    // deliberately written so it can be put back in one line.
    //
    // Ported across from ValeVision3D, which shares this navigation system.
    //
    // Walk mode originally held Pointer Lock: the cursor vanished and every
    // scrap of mouse movement turned the camera. That is the right feel for a
    // game, but it fights this app the moment anything shares the screen with
    // the viewport. Reaching for the Image Export panel, the Tools menu or the
    // Dev menu dragged the view on the way there, so the shot you had framed
    // was gone before the pointer reached the button.
    //
    // Drag look turns the camera only while the left mouse button is held. The
    // cursor stays visible and usable, which is what makes walk and fly based
    // image exports genuinely practical: frame the viewpoint, then reach for
    // the export controls without the framing shifting between composing the
    // shot and clicking Download. That was the deciding reason for making it
    // the default.
    //
    // TO REVERT: swap the two declarations below. Nothing else needs touching.
    // Every pointer-lock path is still present and gated on this one flag.
    // ------------------------------------------------------------
    // let Na__WalkModeDesktop__DragLookEnabled            = false;      // <-- ORIGINAL: pointer lock, hidden cursor, free look
    let Na__WalkModeDesktop__DragLookEnabled               = true;       // <-- CURRENT : left-click or middle-click drag to look
    let Na__WalkModeDesktop__IsDragLooking                 = false;      // <-- Look drag currently held
    let Na__WalkModeDesktop__DragPointerId                 = null;       // <-- Pointer that owns the look drag
    let Na__WalkModeDesktop__DragButton                    = null;       // <-- Mouse button (0 = left, 1 = middle) owning the drag
    let Na__WalkModeDesktop__LeftDragLookBlocked           = false;      // <-- True while a left-painting tool (e.g. Vegetation Brush) owns LMB
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Keyboard Input Handlers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Should This Key Trigger Browser Default Suppression?
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__ShouldPreventDefault(key) {
        return key === 'arrowup'
            || key === 'arrowdown'
            || key === 'arrowleft'
            || key === 'arrowright';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Keyboard Event Landing in a Text Field?
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__IsTyping(event) {
        const target = event && event.target;
        if (!target) return false;
        return target.tagName === 'INPUT'
            || target.tagName === 'TEXTAREA'
            || target.tagName === 'SELECT'
            || target.isContentEditable === true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Handle Key Down Event
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__OnKeyDown(event) {
        if (Na__WalkModeDesktop__IsTyping(event)) return;                   // <-- Leave the keyboard to the focused input field

        const key = Na__ModelKeys__HeldKeyName(event);

        if (Na__ModelKeys__IsHeldKey(Na__ModelKeys__MODE_WALK, key)) {
            if (Na__WalkModeDesktop__ShouldPreventDefault(key) && typeof event.preventDefault === 'function') {
                event.preventDefault();
            }
            Na__WalkModeDesktop__KeyState[key] = true;
        }

        Na__WalkModeDesktop__UpdateMovementInput();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Handle Key Up Event
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__OnKeyUp(event) {
        const key = Na__ModelKeys__HeldKeyName(event);

        if (Na__WalkModeDesktop__KeyState.hasOwnProperty(key)) {
            Na__WalkModeDesktop__KeyState[key] = false;                      // <-- Any key once recorded, so a key the file dropped mid-hold still lets go
        }

        Na__WalkModeDesktop__UpdateMovementInput();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Compute and Push Movement Input to System Logic
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__UpdateMovementInput() {
        const ks   = Na__WalkModeDesktop__KeyState;
        const mode = Na__ModelKeys__MODE_WALK;
        let forward = 0;
        let strafe  = 0;

        if (Na__ModelKeys__IsHeld(ks, mode, 'Forward'))  forward += 1;
        if (Na__ModelKeys__IsHeld(ks, mode, 'Backward')) forward -= 1;
        if (Na__ModelKeys__IsHeld(ks, mode, 'Right'))    strafe  += 1;
        if (Na__ModelKeys__IsHeld(ks, mode, 'Left'))     strafe  -= 1;

        const sprint = Na__ModelKeys__IsHeld(ks, mode, 'Sprint');

        Na__WalkMode__SetMovementInput(forward, strafe, sprint);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mouse Look via Pointer Lock
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Handle Mouse Movement (Pointer Lock Active)
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__OnMouseMove(event) {
        // Which gate applies depends on the look mode. movementX/Y is a plain
        // MouseEvent property and is populated with or without pointer lock, so
        // the delta maths below is identical either way.
        const shouldLook = Na__WalkModeDesktop__DragLookEnabled
            ? Na__WalkModeDesktop__IsDragLooking
            : Na__WalkModeDesktop__PointerLocked;

        if (!shouldLook) return;

        const yawDelta   = event.movementX * Na__WalkModeDesktop__MouseSensitivity;
        const pitchDelta = event.movementY * Na__WalkModeDesktop__MouseSensitivity;

        Na__WalkMode__AccumulateLookInput(yawDelta, pitchDelta);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Handle Pointer Lock Change
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__OnPointerLockChange() {
        Na__WalkModeDesktop__PointerLocked = (document.pointerLockElement === Na__WalkModeDesktop__DomElement);

        if (!Na__WalkModeDesktop__PointerLocked && Na__WalkModeDesktop__Active) {
            console.log('[WalkMode Desktop] Pointer lock released');
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Request Pointer Lock on Canvas Click
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__OnCanvasClick() {
        if (!Na__WalkModeDesktop__Active) return;
        if (Na__WalkModeDesktop__DragLookEnabled) return;                 // <-- Drag look never grabs the pointer
        if (Na__WalkModeDesktop__LeftDragLookBlocked) return;             // <-- Painting tool owns canvas clicks
        if (Na__WalkModeDesktop__PointerLocked) return;

        if (Na__WalkModeDesktop__DomElement && Na__WalkModeDesktop__DomElement.requestPointerLock) {
            Na__WalkModeDesktop__DomElement.requestPointerLock();
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Suppress Browser Middle-Click Autoscroll on Drag Look
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__OnMouseDown(event) {
        if (!Na__WalkModeDesktop__Active)          return;
        if (!Na__WalkModeDesktop__DragLookEnabled) return;
        if (event.button !== 1)                    return;
        event.preventDefault();                                           // <-- Stops Windows middle-click autoscroll circle
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Suppress Middle-Click Auxclick After a Middle-Drag Look
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__OnAuxClick(event) {
        if (!Na__WalkModeDesktop__Active)          return;
        if (!Na__WalkModeDesktop__DragLookEnabled) return;
        if (event.button !== 1)                    return;
        event.preventDefault();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Begin a Look Drag (Left Button, or Middle Button Always)
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__OnDragLookStart(event) {
        if (!Na__WalkModeDesktop__Active)          return;
        if (!Na__WalkModeDesktop__DragLookEnabled) return;

        const isLeft   = (event.button === 0);
        const isMiddle = (event.button === 1);
        if (!isLeft && !isMiddle) return;
        if (isLeft && Na__WalkModeDesktop__LeftDragLookBlocked) return;   // <-- Left button owned by an active painting tool

        if (isMiddle) {
            event.preventDefault();                                       // <-- Keep middle drag from triggering browser autoscroll
        }

        Na__WalkModeDesktop__IsDragLooking = true;
        Na__WalkModeDesktop__DragPointerId = event.pointerId;
        Na__WalkModeDesktop__DragButton    = event.button;

        // Capture so a fast drag that leaves the canvas keeps turning the view
        // rather than stopping dead at the edge.
        if (Na__WalkModeDesktop__DomElement && Na__WalkModeDesktop__DomElement.setPointerCapture) {
            try { Na__WalkModeDesktop__DomElement.setPointerCapture(event.pointerId); } catch (captureError) { /* not capturable */ }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | End a Look Drag
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__OnDragLookEnd(event) {
        if (!Na__WalkModeDesktop__IsDragLooking) return;
        const isPointerEvent = Boolean(event && typeof event.pointerId === 'number');
        if (isPointerEvent && Na__WalkModeDesktop__DragPointerId !== null
            && event.pointerId !== Na__WalkModeDesktop__DragPointerId) return;

        const pointerId = isPointerEvent ? event.pointerId : Na__WalkModeDesktop__DragPointerId;
        Na__WalkModeDesktop__IsDragLooking = false;

        if (pointerId !== null && Na__WalkModeDesktop__DomElement && Na__WalkModeDesktop__DomElement.releasePointerCapture) {
            try { Na__WalkModeDesktop__DomElement.releasePointerCapture(pointerId); } catch (releaseError) { /* already released */ }
        }
        Na__WalkModeDesktop__DragPointerId = null;
        Na__WalkModeDesktop__DragButton    = null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Block or Restore Left-Button Drag Look While a Painting Tool Owns LMB
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__SetLeftDragLookBlocked(blocked) {
        Na__WalkModeDesktop__LeftDragLookBlocked = Boolean(blocked);
        if (Na__WalkModeDesktop__LeftDragLookBlocked
            && Na__WalkModeDesktop__IsDragLooking
            && Na__WalkModeDesktop__DragButton === 0) {
            Na__WalkModeDesktop__OnDragLookEnd();
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Switch Between Pointer Lock and Drag Look
    // ------------------------------------------------------------
    // Kept so the look mode can be driven at runtime if a panel ever needs it.
    // Safe to call whether or not walk mode is active, and safe to repeat.
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__SetDragLookEnabled(enabled) {
        const next = !!enabled;
        if (next === Na__WalkModeDesktop__DragLookEnabled) return;

        Na__WalkModeDesktop__DragLookEnabled = next;

        if (next) {
            if (document.pointerLockElement) document.exitPointerLock();
            Na__WalkModeDesktop__PointerLocked = false;
        } else {
            // Going back to pointer lock needs a user gesture, so the existing
            // click-to-lock handler re-acquires it on the next canvas click.
            Na__WalkModeDesktop__IsDragLooking = false;
            Na__WalkModeDesktop__DragPointerId = null;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Activate / Deactivate
// -----------------------------------------------------------------------------

    // FUNCTION | Activate Desktop Controls
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__Activate(domElement, config) {
        if (Na__WalkModeDesktop__Active) return;

        Na__WalkModeDesktop__DomElement = domElement;

        if (config && Number.isFinite(config.mouseSensitivity)) {
            Na__WalkModeDesktop__MouseSensitivity = config.mouseSensitivity;
        }

        Object.keys(Na__WalkModeDesktop__KeyState).forEach((key) => {
            Na__WalkModeDesktop__KeyState[key] = false;
        });

        window.addEventListener('keydown', Na__WalkModeDesktop__OnKeyDown);
        window.addEventListener('keyup', Na__WalkModeDesktop__OnKeyUp);
        document.addEventListener('mousemove', Na__WalkModeDesktop__OnMouseMove);
        document.addEventListener('pointerlockchange', Na__WalkModeDesktop__OnPointerLockChange);
        domElement.addEventListener('click', Na__WalkModeDesktop__OnCanvasClick);

        domElement.addEventListener('mousedown',     Na__WalkModeDesktop__OnMouseDown);
        domElement.addEventListener('auxclick',      Na__WalkModeDesktop__OnAuxClick);
        domElement.addEventListener('pointerdown',   Na__WalkModeDesktop__OnDragLookStart);
        window.addEventListener('pointerup',         Na__WalkModeDesktop__OnDragLookEnd);
        window.addEventListener('pointercancel',     Na__WalkModeDesktop__OnDragLookEnd);
        window.addEventListener('blur',              Na__WalkModeDesktop__OnDragLookEnd);

        if (!Na__WalkModeDesktop__DragLookEnabled && domElement.requestPointerLock) {
            domElement.requestPointerLock();
        }

        Na__WalkModeDesktop__Active = true;
        console.log('[WalkMode Desktop] Desktop controls activated');
    }
    // ------------------------------------------------------------


    // FUNCTION | Deactivate Desktop Controls
    // ------------------------------------------------------------
    function Na__WalkModeDesktop__Deactivate() {
        if (!Na__WalkModeDesktop__Active) return;

        window.removeEventListener('keydown', Na__WalkModeDesktop__OnKeyDown);
        window.removeEventListener('keyup', Na__WalkModeDesktop__OnKeyUp);
        document.removeEventListener('mousemove', Na__WalkModeDesktop__OnMouseMove);
        document.removeEventListener('pointerlockchange', Na__WalkModeDesktop__OnPointerLockChange);

        if (Na__WalkModeDesktop__DomElement) {
            Na__WalkModeDesktop__DomElement.removeEventListener('click', Na__WalkModeDesktop__OnCanvasClick);
            Na__WalkModeDesktop__DomElement.removeEventListener('mousedown', Na__WalkModeDesktop__OnMouseDown);
            Na__WalkModeDesktop__DomElement.removeEventListener('auxclick', Na__WalkModeDesktop__OnAuxClick);
            Na__WalkModeDesktop__DomElement.removeEventListener('pointerdown', Na__WalkModeDesktop__OnDragLookStart);
        }
        window.removeEventListener('pointerup',     Na__WalkModeDesktop__OnDragLookEnd);
        window.removeEventListener('pointercancel', Na__WalkModeDesktop__OnDragLookEnd);
        window.removeEventListener('blur',          Na__WalkModeDesktop__OnDragLookEnd);

        Na__WalkModeDesktop__IsDragLooking = false;
        Na__WalkModeDesktop__DragPointerId = null;
        Na__WalkModeDesktop__DragButton    = null;

        if (document.pointerLockElement) {
            document.exitPointerLock();
        }

        Object.keys(Na__WalkModeDesktop__KeyState).forEach((key) => {
            Na__WalkModeDesktop__KeyState[key] = false;
        });
        Na__WalkMode__SetMovementInput(0, 0, false);

        Na__WalkModeDesktop__PointerLocked = false;
        Na__WalkModeDesktop__Active = false;
        console.log('[WalkMode Desktop] Desktop controls deactivated');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Desktop Controls Public API
    // ------------------------------------------------------------
    export {
        Na__WalkModeDesktop__Activate,
        Na__WalkModeDesktop__Deactivate,
        Na__WalkModeDesktop__SetDragLookEnabled,
        Na__WalkModeDesktop__SetLeftDragLookBlocked
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

