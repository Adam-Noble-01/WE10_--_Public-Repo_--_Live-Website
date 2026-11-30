// =============================================================================
// TRUEVISION3D - FLOATING NAVIGATION TOOLBAR CONTROLS
// =============================================================================
//
// FILE       : Na__UiFeature__NavigationToolbar__Controls.js
// NAMESPACE  : Na__UiFeature
// MODULE     : Navigation Toolbar Controls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Bottom-centre floating navigation toolbar (Orbit / Walk / Fly / Reset / Help)
// CREATED    : 21-Jun-2026
//
// DESCRIPTION:
// - Manages the always-visible floating navigation toolbar fixed to the
//   bottom centre of the 3D viewer canvas.
// - Navigation is the PRIMARY way users interact with the model, so these
//   controls live in their own pill toolbar rather than being buried in the
//   right-hand Tools & Settings menu (which stays focused on technical and
//   configuration tools).
// - Button order: Orbit | Walk | Fly | Reset View | Help | [Menu].
// - The Menu (hamburger) button swaps the toolbar out for the Tools & Settings
//   dropdown; folding that menu back up swaps the toolbar back in. It shows
//   on a narrow or upright window (<=768px, CSS-gated) AND whenever the
//   toolbar would otherwise run under the Tools & Settings button
//   (Na__NavToolbar__CheckRoom, v2.187.0): a landscape tablet, a small laptop
//   window, a job whose bar carries Walk, Fly and Before / After. If the bar
//   is still wider than the window its labels drop, leaving the icons. The
//   saved-scene carousel needs no toggle - it always shows whenever a project
//   has valid saved scenes.
// - A phone has its own layout (65__Feature__PhoneUi): none of the above
//   applies there.
// - Idle fade: the toolbar rests at 50% opacity and wakes to full opacity on
//   hover/focus (pure CSS) or via a short JS wake flash for hotkey-driven
//   mode changes CSS cannot see. Recipe ported verbatim from ValeVision3D.
// - Orbit is always available; Walk and Fly buttons reveal only when enabled
//   for the current model (Navmode__EnabledModes), matching the gating
//   previously used by the retired Tools-menu Navigation Mode buttons.
// - Enforces Walk/Fly mutual exclusivity via the same toggle wrappers the
//   old menu used ('silent-off' / 'return-to-orbit' hints).
// - Na__NavToolbar__SetActiveMode is the single UI entry point for active
//   mode highlighting - hotkeys and any other mode-changing code path call
//   it, so the toolbar always reflects the true mode. It also dispatches the
//   'na-navigation-mode-changed' CustomEvent for other interested modules.
// - Reset View exits Walk/Fly (return-to-orbit) then restores the canonical
//   project start state via Na__Camera__ProjectStartState.js.
// - The whole toolbar hides for the duration of ANY 2D drawing - a floor plan
//   or an elevation - driven by the 'na-floorplan-mode-changed' and
//   'na-elevation-mode-changed' broadcasts. Orbit / Walk / Fly are meaningless
//   in an orthographic drawing, and the toolbar would otherwise sit on top of
//   the annotation and measuring bar.
//
// INTEGRATION:
// - Call Na__UiFeature__InitializeNavigationToolbar(options) from Index.html.
// - options: { walkEnabled, flyEnabled, toggleWalk, toggleFly, openHelp }
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.3.1
// - Show the secondary navigation mode confirmation banner (#naNavModeToast)
//   whenever the active mode changes after boot (unless options.silent is set),
//   and route Walk-to-Fly / Fly-to-Walk clicks through direct in-place handoff.
//
// 16-Nov-2026 - Version 1.3.0 (TrueVision3D v2.187.0)
// - Room on the top row: the bar and the Tools & Settings button are measured
//   whenever the window, the bar's buttons or the page's mode change, and when
//   they would touch the menu folds into the bar's hamburger (<html> class
//   na-nav-crowded), as below 768px; a bar still wider than the window drops
//   its labels (na-nav-icons-only). Before, a phone on its side (Adam's NP03
//   shot) or any window from 769 to about 1,280px wide drew the bar's Reset
//   View and Help under Tools & Settings.
//
// 07-Sep-2026 - Version 1.2.0
// - Elevations hide the toolbar exactly as floor plans already did. The two
//   sources are tracked separately and OR-ed, because handing over from a plan
//   to an elevation takes the plan to idle BEFORE the elevation leaves it - a
//   single flag would flash the toolbar back over the markup bar mid-handover.
//
// 31-Aug-2026 - Version 1.1.0
// - Toolbar now hides itself for the whole of 2D floor plan mode, so the Plan
//   Annotations bar has the top of the canvas to itself.
//
// 21-Jun-2026 - Version 1.0.0
// - Ported from ValeVision3D. Supersedes the Tools-menu Walk/Fly/Orbit buttons.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Camera Project Start State (Reset View)
    // ------------------------------------------------------------
    import { Na__CameraStartState__ResetView } from './Na__Camera__ProjectStartState.js';
    import { Na__NavModeToast__Show, Na__NavModeToast__Hide } from './Na__UiFeature__NavigationModeToast__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Element IDs
    // ------------------------------------------------------------
    const Na__NavToolbar__ContainerId  = 'naNavToolbar';            // <-- Toolbar pill container
    const Na__NavToolbar__OrbitBtnId   = 'naNavToolbarOrbitBtn';    // <-- Orbit mode button
    const Na__NavToolbar__WalkBtnId    = 'naNavToolbarWalkBtn';     // <-- Walk mode button
    const Na__NavToolbar__FlyBtnId     = 'naNavToolbarFlyBtn';      // <-- Fly mode button
    const Na__NavToolbar__ResetBtnId   = 'naNavToolbarResetBtn';    // <-- Reset view button
    const Na__NavToolbar__HelpBtnId    = 'naNavToolbarHelpBtn';     // <-- Help panel button
    const Na__NavToolbar__MenuBtnId    = 'naNavToolbarMenuBtn';     // <-- Mobile hamburger (swaps in the Tools & Settings menu)
    const Na__NavToolbar__ToolsMenuId  = 'naToolsMenu';             // <-- Tools & Settings <details> element
    // ------------------------------------------------------------

    // MODULE CONSTANTS | CSS Classes and Events
    // ------------------------------------------------------------
    const Na__NavToolbar__ActiveClass  = 'na-nav-toolbar__btn--active';      // <-- Pale blue active highlight
    const Na__NavToolbar__WakeClass    = 'na-nav-toolbar--wake';             // <-- Short-lived opaque flash (hotkey mode changes)
    const Na__NavToolbar__MobileToolsOpenClass = 'na-mobile-tools-open';     // <-- Body class: toolbar swapped out for the Tools menu
    const Na__NavToolbar__HiddenClass  = 'na-nav-toolbar--hidden';           // <-- Toolbar withdrawn entirely (any 2D drawing)
    const NA__NAV_MODE_CHANGED_EVENT   = 'na-navigation-mode-changed';       // <-- Dispatched on every mode change
    const NA__FLOORPLAN_MODE_CHANGED_EVENT = 'na-floorplan-mode-changed';    // <-- Broadcast by the floor plan mode controller
    const NA__ELEVATION_MODE_CHANGED_EVENT = 'na-elevation-mode-changed';    // <-- Broadcast by the elevation mode controller
    const Na__NavToolbar__DrawingIdleState  = 'idle';                        // <-- Drawing state meaning "ordinary 3D"
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Wake Flash Tuning
    // ------------------------------------------------------------
    const Na__NavToolbar__WakeFlashMs = 1000;                                // <-- How long a hotkey wake stays opaque before fading back
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Room on the Top Row
    // ------------------------------------------------------------
    const Na__NavToolbar__CrowdedClass   = 'na-nav-crowded';                 // <-- <html>: no room beside Tools & Settings, so the menu folds into the bar's hamburger
    const Na__NavToolbar__IconsOnlyClass = 'na-nav-icons-only';              // <-- <html>: no room for the labels across the window
    const Na__NavToolbar__PhoneClass     = 'na-phone-ui';                    // <-- <html>: the phone layout owns the bar (65__Feature__PhoneUi)
    const Na__NavToolbar__RoomGapPx      = 16;                               // <-- Clear space kept between the bar and the menu, and from the window's edges
    const Na__NavToolbar__ToolsSelector  = '.na-dropdown-menu:not(.na-dropdown-menu--dev-localhost) .na-dropdown-menu__summary';   // <-- The Tools & Settings button
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Runtime References
    // ------------------------------------------------------------
    let Na__NavToolbar__ToggleWalkFn   = null;     // <-- Walk mode toggle wrapper (mutual exclusivity hints)
    let Na__NavToolbar__ToggleFlyFn    = null;     // <-- Fly mode toggle wrapper (mutual exclusivity hints)
    let Na__NavToolbar__OpenHelpFn     = null;     // <-- Help panel open callback
    let Na__NavToolbar__ActiveMode     = 'orbit';  // <-- Currently active mode ('orbit' | 'walk' | 'fly')
    let Na__NavToolbar__WakeTimerHandle = null;    // <-- Pending wake-flash timeout (or null)
    let Na__NavToolbar__PlanEngaged      = false;  // <-- A floor plan holds the view (including its transitions)
    let Na__NavToolbar__ElevationEngaged = false;  // <-- An elevation holds the view (including its transitions)
    let Na__NavToolbar__ShowPending      = false;  // <-- A deferred re-check is queued; see ApplyDrawingHidden
    let Na__NavToolbar__WakeEnabled     = false;   // <-- False during boot so init does not flash the toolbar
    let Na__NavToolbar__RoomQueued      = false;   // <-- A room check is waiting for the next frame
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Active Mode Display
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read "Is a Drawing Engaged" Out of a Mode Broadcast
    // ------------------------------------------------------------
    // The state string is the authority, because it covers the transitions as
    // well as the settled view. The boolean is the fallback for a broadcast
    // whose shape changes, and is named per source since the two controllers
    // spell their settled flag differently.
    // ------------------------------------------------------------
    function Na__NavToolbar__ReadDrawingEngaged(event, settledFlagName) {
        const detail = (event && event.detail) || {};
        if (typeof detail.state === 'string') {
            return detail.state !== Na__NavToolbar__DrawingIdleState;        // <-- entering / shown / leaving all hide
        }
        return detail[settledFlagName] === true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hide the Toolbar While Any 2D Drawing Holds the View
    // ------------------------------------------------------------
    // HIDING IS IMMEDIATE; SHOWING WAITS A MICROTASK. Handing over from one
    // drawing to another is a single synchronous stack: the outgoing drawing
    // broadcasts idle and only then does the incoming one broadcast entering.
    // Acting on the idle at once would un-hide the toolbar in the middle of a
    // handover it is not actually leaving - so a show is deferred until that
    // stack has finished, by which point the incoming drawing has already put
    // its flag up and the show simply never happens.
    //
    // Tracking the two sources separately is what makes the deferred re-check
    // correct rather than merely late: it re-reads BOTH flags, so whichever
    // drawing ends up holding the view wins.
    // ------------------------------------------------------------
    function Na__NavToolbar__ApplyDrawingHidden() {
        if (Na__NavToolbar__PlanEngaged || Na__NavToolbar__ElevationEngaged) {
            Na__NavToolbar__ShowPending = false;                              // <-- Cancel any show queued a moment ago
            Na__NavToolbar__SetHidden(true);
            return;
        }

        if (Na__NavToolbar__ShowPending) return;                             // <-- One re-check per stack is enough
        Na__NavToolbar__ShowPending = true;

        queueMicrotask(() => {
            if (!Na__NavToolbar__ShowPending) return;                        // <-- A drawing claimed the view after all
            Na__NavToolbar__ShowPending = false;
            Na__NavToolbar__SetHidden(Na__NavToolbar__PlanEngaged || Na__NavToolbar__ElevationEngaged);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Withdraw or Restore the Whole Toolbar
    // ------------------------------------------------------------
    // Used by 2D drawing mode, which needs the top of the canvas for its own
    // annotation and measuring bar. Distinct from the mobile Tools swap, which
    // hides the toolbar via a body class so the menu can take the same row.
    // ------------------------------------------------------------
    function Na__NavToolbar__SetHidden(hidden) {
        const toolbar = document.getElementById(Na__NavToolbar__ContainerId);
        if (!toolbar) return;
        toolbar.classList.toggle(Na__NavToolbar__HiddenClass, hidden === true);
        if (hidden === true) {
            Na__NavModeToast__Hide();
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Briefly Wake the Toolbar so a Mode Change is Visible
    // ------------------------------------------------------------
    // Pointer hover and keyboard focus are handled purely by CSS (instant,
    // matching the other menus). This flash exists only for hotkey-driven
    // mode changes, which CSS cannot see: it holds the toolbar opaque for
    // a moment so the moved highlight registers, then lets it fade back.
    // ------------------------------------------------------------
    function Na__NavToolbar__FlashWake() {
        if (!Na__NavToolbar__WakeEnabled) return;                            // <-- Stay faded during boot

        const toolbar = document.getElementById(Na__NavToolbar__ContainerId);
        if (!toolbar) return;

        toolbar.classList.add(Na__NavToolbar__WakeClass);                    // <-- Opaque + shadow via CSS

        if (Na__NavToolbar__WakeTimerHandle !== null) {
            clearTimeout(Na__NavToolbar__WakeTimerHandle);                   // <-- Restart any pending flash
        }

        Na__NavToolbar__WakeTimerHandle = setTimeout(() => {
            Na__NavToolbar__WakeTimerHandle = null;
            toolbar.classList.remove(Na__NavToolbar__WakeClass);             // <-- Fade back to idle (0.3s CSS)
        }, Na__NavToolbar__WakeFlashMs);
    }
    // ------------------------------------------------------------


    // FUNCTION | Update Active Mode Highlight on the Toolbar
    // ------------------------------------------------------------
    function Na__NavToolbar__SetActiveMode(activeMode, options = {}) {
        const prevMode = Na__NavToolbar__ActiveMode;
        Na__NavToolbar__ActiveMode = activeMode;

        const setActive = (btnId, isActive) => {
            const btn = document.getElementById(btnId);
            if (!btn) return;
            btn.classList.toggle(Na__NavToolbar__ActiveClass, isActive);     // <-- Pale blue highlight on active mode
            btn.setAttribute('aria-pressed', String(isActive));
        };

        setActive(Na__NavToolbar__OrbitBtnId, activeMode === 'orbit');
        setActive(Na__NavToolbar__WalkBtnId,  activeMode === 'walk');
        setActive(Na__NavToolbar__FlyBtnId,   activeMode === 'fly');

        if (!(options && options.silent)) {
            Na__NavToolbar__FlashWake();                                     // <-- Hold the toolbar opaque so the change registers
            if (Na__NavToolbar__WakeEnabled && activeMode !== prevMode) {
                Na__NavModeToast__Show(activeMode);                          // <-- Secondary confirmation pill for user clarity
            }
        }

        window.dispatchEvent(new CustomEvent(NA__NAV_MODE_CHANGED_EVENT, {
            detail: { mode: activeMode }                                     // <-- Notify other modules of the mode change
        }));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Get Currently Active Navigation Mode
    // ------------------------------------------------------------
    function Na__NavToolbar__GetActiveMode() {
        return Na__NavToolbar__ActiveMode;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Walk and Fly Button Visibility
// -----------------------------------------------------------------------------

    // FUNCTION | Reveal or Hide Walk and Fly Buttons Based on Enabled Flags
    // ------------------------------------------------------------
    function Na__UiFeature__RevealNavigationToolbarModes(walkEnabled, flyEnabled) {
        const walkBtn = document.getElementById(Na__NavToolbar__WalkBtnId);
        const flyBtn  = document.getElementById(Na__NavToolbar__FlyBtnId);

        if (walkBtn) walkBtn.style.display = walkEnabled ? '' : 'none';      // <-- Show Walk button only if enabled
        if (flyBtn)  flyBtn.style.display  = flyEnabled  ? '' : 'none';      // <-- Show Fly button only if enabled
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Button Click Handlers
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Return to Orbit Mode from Any Active Mode
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleOrbitClick() {
        if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn('return-to-orbit');  // <-- Exit walk if active
        if (Na__NavToolbar__ToggleFlyFn)  Na__NavToolbar__ToggleFlyFn('return-to-orbit');   // <-- Exit fly if active
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Toggle Walk Mode (Hands Off Directly From Fly If Active)
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleWalkClick() {
        if (Na__NavToolbar__ActiveMode === 'fly') {
            if (Na__NavToolbar__ToggleFlyFn)  Na__NavToolbar__ToggleFlyFn('handoff');       // <-- Release Fly in place without snapping to Orbit
            if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn('from-fly');     // <-- Enter Walk inheriting pre-free-look Orbit lens
            return;
        }
        if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn();                   // <-- Standard Orbit <-> Walk toggle
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Toggle Fly Mode (Hands Off Directly From Walk If Active)
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleFlyClick() {
        if (Na__NavToolbar__ActiveMode === 'walk') {
            if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn('handoff');      // <-- Release Walk in place without snapping to Orbit
            if (Na__NavToolbar__ToggleFlyFn)  Na__NavToolbar__ToggleFlyFn('from-walk');     // <-- Enter Fly inheriting pre-free-look Orbit lens
            return;
        }
        if (Na__NavToolbar__ToggleFlyFn)  Na__NavToolbar__ToggleFlyFn();                    // <-- Standard Orbit <-> Fly toggle
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Reset View to the Project Start State
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleResetClick() {
        Na__NavToolbar__HandleOrbitClick();                                  // <-- Safely return to orbit before restoring state
        Na__CameraStartState__ResetView();                                   // <-- Restore project start position/target/FOV
        window.dispatchEvent(new CustomEvent('na-navigation-reset-view'));   // <-- Let 3D view overlays (e.g. Storey Cut Slider) stand down cleanly
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Open the Navigation Help Panel
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleHelpClick() {
        if (Na__NavToolbar__OpenHelpFn) Na__NavToolbar__OpenHelpFn();        // <-- Delegate to the help panel module
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Swap the Toolbar Out for the Tools & Settings Menu (Mobile)
    // ------------------------------------------------------------
    // Narrow windows (<=768px) and a crowded row (na-nav-crowded): CSS hides
    // the standalone Tools & Settings trigger there and reveals this
    // hamburger instead. Adding the body
    // class hides the toolbar and displays the dropdown in the same row;
    // opening the <details> AFTER a forced reflow lets the menu list play
    // its normal drop-down animation from the freshly displayed state.
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleMenuClick() {
        const toolsMenu = document.getElementById(Na__NavToolbar__ToolsMenuId);
        if (!toolsMenu) return;

        document.body.classList.add(Na__NavToolbar__MobileToolsOpenClass);   // <-- Toolbar out, dropdown in (CSS swap)

        const menuBtn = document.getElementById(Na__NavToolbar__MenuBtnId);
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');

        void toolsMenu.offsetWidth;                                          // <-- Commit display change so the open animation runs
        toolsMenu.setAttribute('open', 'open');                              // <-- Drop the regular menu down
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Room on the Top Row (Computers and Tablets)
// -----------------------------------------------------------------------------

    // FUNCTION | Fold the Menu into the Bar, and Drop the Labels, When There Is No Room
    // ------------------------------------------------------------
    // Measured, not guessed from the window's width: the bar's width depends
    // on the job (Walk, Fly and Before / After come and go), and whether it is
    // on the menu's row at all depends on the page (it rises beside the menu
    // once a project's scenes load). The two classes come off first so the
    // bar and the menu are measured as they would stand; nothing is painted
    // between that and the answer.
    // ------------------------------------------------------------
    function Na__NavToolbar__CheckRoom() {
        Na__NavToolbar__RoomQueued = false;
        const html    = document.documentElement;
        const toolbar = document.getElementById(Na__NavToolbar__ContainerId);
        if (!toolbar || html.classList.contains(Na__NavToolbar__PhoneClass)) return;
        if (toolbar.getClientRects().length === 0) return;                   // <-- Withdrawn (a drawing, a sheet, the swapped-in menu): checked again when it is back

        html.classList.remove(Na__NavToolbar__CrowdedClass, Na__NavToolbar__IconsOnlyClass);
        const gap     = Na__NavToolbar__RoomGapPx;
        let bar       = toolbar.getBoundingClientRect();
        const summary = document.querySelector(Na__NavToolbar__ToolsSelector);
        const tools   = (summary && summary.getClientRects().length > 0) ? summary.getBoundingClientRect() : null;
        const crowded = !!tools && tools.width > 0
            && bar.top < tools.bottom && tools.top < bar.bottom              // <-- On the same row
            && bar.right + gap > tools.left && bar.left < tools.right + gap; // <-- And touching, or nearly
        if (crowded) {
            html.classList.add(Na__NavToolbar__CrowdedClass);                // <-- The menu folds into the hamburger, as below 768px
            bar = toolbar.getBoundingClientRect();                           // <-- Measured again with its hamburger
        }
        if (bar.width > window.innerWidth - 2 * gap) {
            html.classList.add(Na__NavToolbar__IconsOnlyClass);              // <-- Still wider than the window: the icons alone
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check on the Next Frame (many triggers, one measurement)
    // ------------------------------------------------------------
    function Na__NavToolbar__QueueRoomCheck() {
        if (Na__NavToolbar__RoomQueued) return;
        Na__NavToolbar__RoomQueued = true;
        requestAnimationFrame(Na__NavToolbar__CheckRoom);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Check Again Whenever the Row Can Change
    // ------------------------------------------------------------
    // The window or the 3D view changing size; a button shown, hidden or
    // added (Walk and Fly once the modes load, Before / After on a job with
    // both phases); the body's mode classes (presentation mode lifts the bar
    // to the menu's row, a sheet or the swapped-in menu withdraws it); the
    // fonts arriving (the labels' widths). The classes this writes are on
    // <html>, which is not watched, so a check never sets off another.
    // ------------------------------------------------------------
    function Na__NavToolbar__WatchRoom(toolbar) {
        if (!toolbar || document.documentElement.classList.contains(Na__NavToolbar__PhoneClass)) return;
        window.addEventListener('resize', Na__NavToolbar__QueueRoomCheck);
        window.addEventListener('na-viewport-size-changed', Na__NavToolbar__QueueRoomCheck);
        if (typeof MutationObserver === 'function') {
            const watcher = new MutationObserver(Na__NavToolbar__QueueRoomCheck);
            watcher.observe(toolbar, { childList : true, subtree : true, attributes : true, attributeFilter : ['style', 'class', 'hidden'] });
            watcher.observe(document.body, { attributes : true, attributeFilter : ['class'] });
        }
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(Na__NavToolbar__QueueRoomCheck);
        Na__NavToolbar__QueueRoomCheck();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Floating Navigation Toolbar
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeNavigationToolbar({ walkEnabled, flyEnabled, toggleWalk, toggleFly, openHelp } = {}) {
        Na__NavToolbar__ToggleWalkFn = toggleWalk;
        Na__NavToolbar__ToggleFlyFn  = toggleFly;
        Na__NavToolbar__OpenHelpFn   = openHelp;

        // REVEAL/HIDE WALK AND FLY BUTTONS
        Na__UiFeature__RevealNavigationToolbarModes(walkEnabled, flyEnabled);

        // WIRE TOOLBAR BUTTONS
        const wireButton = (btnId, handler) => {
            const btn = document.getElementById(btnId);
            if (btn) btn.addEventListener('click', handler);
        };

        wireButton(Na__NavToolbar__OrbitBtnId, Na__NavToolbar__HandleOrbitClick);
        wireButton(Na__NavToolbar__WalkBtnId,  Na__NavToolbar__HandleWalkClick);
        wireButton(Na__NavToolbar__FlyBtnId,   Na__NavToolbar__HandleFlyClick);
        wireButton(Na__NavToolbar__ResetBtnId, Na__NavToolbar__HandleResetClick);
        wireButton(Na__NavToolbar__HelpBtnId,  Na__NavToolbar__HandleHelpClick);
        wireButton(Na__NavToolbar__MenuBtnId,  Na__NavToolbar__HandleMenuClick);

        // MOBILE MENU SWAP | Folding the Tools menu back up restores the toolbar
        // ------------------------------------------------------------
        // The <details> toggle event fires however the menu is closed (its
        // summary, the boot teaser, or a menu item closing it), so this one
        // listener is the single point that swaps the toolbar back in.
        // ------------------------------------------------------------
        const toolsMenu = document.getElementById(Na__NavToolbar__ToolsMenuId);
        if (toolsMenu) {
            toolsMenu.addEventListener('toggle', () => {
                if (toolsMenu.open) return;                                  // <-- Only act when the menu folds up
                document.body.classList.remove(Na__NavToolbar__MobileToolsOpenClass); // <-- Toolbar back in its row
                const menuBtn = document.getElementById(Na__NavToolbar__MenuBtnId);
                if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
            });
        }

        // SET INITIAL ACTIVE STATE (Orbit is the default mode on load)
        Na__NavToolbar__SetActiveMode('orbit');

        // LISTEN FOR PROJECT DATA LOAD EVENT (async - reveals Walk/Fly once modes are known)
        window.addEventListener('na-navigation-modes-loaded', (event) => {
            const modes = event.detail && event.detail.enabledModes;
            if (!modes) return;
            Na__UiFeature__RevealNavigationToolbarModes(
                Boolean(modes.Navmode__EnabledModes__Walk),                  // <-- Walk enabled for this model
                Boolean(modes.Navmode__EnabledModes__Fly)                    // <-- Fly enabled for this model
            );
        }, { once: true });

        // 2D DRAWING MODE | Toolbar yields the canvas to the markup bar
        // ------------------------------------------------------------
        // Floor plans and elevations are presentation-mode scenes, so by the
        // time one opens body.na-presentation-mode-active has already moved
        // this toolbar from the bottom of the canvas to the top - landing it
        // directly over the annotation and measuring bar, and above it in the
        // stacking order.
        // Orbit / Walk / Fly mean nothing in an orthographic drawing, so the
        // toolbar withdraws for the whole of it rather than being nudged
        // aside. Any non-idle state counts, so it goes as the transition
        // starts instead of flashing over the markup bar while a drawing
        // loads, and comes back only once the view is fully returned to 3D.
        //
        // BOTH SOURCES ARE TRACKED SEPARATELY AND OR-ED, because a handover
        // takes the outgoing drawing to idle before the incoming one leaves
        // it. A single shared flag would end the handover in the wrong state
        // entirely; separate flags plus the deferred show in
        // ApplyDrawingHidden also stop the toolbar reappearing in between.
        // ------------------------------------------------------------
        window.addEventListener(NA__FLOORPLAN_MODE_CHANGED_EVENT, (event) => {
            Na__NavToolbar__PlanEngaged = Na__NavToolbar__ReadDrawingEngaged(event, 'isPlan');
            Na__NavToolbar__ApplyDrawingHidden();
        });

        window.addEventListener(NA__ELEVATION_MODE_CHANGED_EVENT, (event) => {
            Na__NavToolbar__ElevationEngaged = Na__NavToolbar__ReadDrawingEngaged(event, 'isDrawing');
            Na__NavToolbar__ApplyDrawingHidden();
        });

        // ROOM ON THE TOP ROW | The menu folds into the bar when the two would touch
        Na__NavToolbar__WatchRoom(document.getElementById(Na__NavToolbar__ContainerId));

        // Pointer hover / keyboard focus wake is pure CSS - no listeners needed.
        // WakeEnabled stays false until after this call so boot never flashes.
        Na__NavToolbar__WakeEnabled = true;                                  // <-- Hotkey wake flashes allowed from here on
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Navigation Toolbar API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeNavigationToolbar,
        Na__UiFeature__RevealNavigationToolbarModes,
        Na__NavToolbar__SetActiveMode,
        Na__NavToolbar__GetActiveMode,
        NA__NAV_MODE_CHANGED_EVENT
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
