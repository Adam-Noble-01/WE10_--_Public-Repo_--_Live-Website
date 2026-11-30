// =============================================================================
// TRUEVISION3D - SECTION CUT ENGINE - 3D STOREY CUT SLIDER
// =============================================================================
//
// FILE       : Na__UiFeature__StoreyCutSlider__.js
// NAMESPACE  : Na__StoreyCut
// MODULE     : Section Cut Engine - Interactive 3D Storey Cut Slider
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : User-friendly vertical slider on the left of the 3D view that
//              smoothly animates a horizontal section cut between configured
//              floor plan levels and the full uncut roof
// CREATED    : 30-Nov-2026
//
// DESCRIPTION:
// - Gives clients an immediate, intuitive way to slice through a building in
//   3D (doll's house exploration, ground floor cut-away, orbiting and flying
//   around the open interior) without having to open Tools & Settings menus.
// - Reads whatever floor plan planes are configured on the project (authored
//   in Dev Tools -> Floor Plans or synced from SketchUp Scene Sync) via
//   Na__FpData__GetEnabledFloorPlans, and appends an uncut Roof stop above the
//   measured building height when no explicit Roof plan exists. Adding,
//   moving or deleting a floor plan plane is picked up automatically.
// - Pressing the "Storeys" button in the navigation toolbar toggles the
//   unobtrusive floating vertical slider on the left-hand side of the 3D
//   viewport (no heavy card chrome — only the active floor carries the rounded
//   pill box, and the whole control fades to 50% translucency when idle).
// - Stops are spaced equidistantly with per-storey architectural SVG icons
//   ahead of each label (Ground Floor, First Floor, Second Floor, Third Floor,
//   Roof Level, plus future Basement Level support).
// - Dragging the handle glides the GPU clipping plane live at 60 FPS through
//   the building and highlights the nearest floor; releasing smoothly snaps
//   onto that floor and builds crisp architectural wall caps and outlines.
//   Clicking any floor label animates smoothly straight to that floor;
//   reaching the top Roof Level stop restores the full uncut building.
// - Doll's House scene integration: CaptureSceneState / ApplySceneState let
//   Presentation Mode scenes (both authored in Dev Tools and SketchUp-synced
//   Doll's House views) capture and drive the live 3D Storey Cut Slider.
// - Stands down cleanly when a 2D Floor Plan, 2D Elevation, Layout Editor
//   sheet or Reset takes the viewport, removing only its own section plane id
//   so a drawing's active cut is never disturbed.
//
// INTEGRATION:
// - Index.html calls Na__StoreyCutSlider__Initialize({ modelRoot, canvas })
//   after Na__SectionCut__Initialize and Na__FloorPlanMode__Initialize.
// - Na__PresentationMode__Camera__SceneTransition.js calls ApplySceneState on
//   scene transitions; SceneEditor and BatchOps call CaptureSceneState.
// - Styles live in 03__Style__AppStylesheets/Na__UiFeature__Styles__StoreyCutSlider__.css.
// - Pure stop math lives in ./Na__SectionCut__StoreyStops__.js.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.1.0
// - Removed bulky card chrome/header; added per-storey SVG icons ahead of each
//   equidistant floor label, inactivity fade-out wake timer (--wake), future
//   Basement Level icon/code hooks, and Doll's House scene state capture/apply.
//
// 30-Nov-2026 - Version 1.0.0
// - Initial implementation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Section Cut Engine and Pure Stop Solver
    // ------------------------------------------------------------
    // @delegate: ./Na__SectionCut__Engine__.js
    // @delegate: ./Na__SectionCut__StoreyStops__.js
    // ------------------------------------------------------------
    import {
        Na__SectionCut__UpsertHorizontalPlane,
        Na__SectionCut__SetPlaneHeightMm,
        Na__SectionCut__SetActivePlane,
        Na__SectionCut__RemovePlane,
        Na__SectionCut__GetActivePlaneId
    } from './Na__SectionCut__Engine__.js';
    import {
        Na__StoreyStops__Build,
        Na__StoreyStops__FractionToHeightMm,
        Na__StoreyStops__FindNearestStop,
        Na__StoreyStops__FindOpeningStopIndex,
        Na__StoreyStops__FindMatchingStopIndex
    } from './Na__SectionCut__StoreyStops__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Floor Plan Data, Framing and Drawing Core Events
    // ------------------------------------------------------------
    // @delegate: ../42__System__FloorPlanViews/Na__FloorPlan__ProjectJson__Data__.js
    // @delegate: ../42__System__FloorPlanViews/Na__FloorPlan__Framing__.js
    // @delegate: ../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js
    // @delegate: ../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js
    // ------------------------------------------------------------
    import {
        Na__FpData__GetEnabledFloorPlans,
        Na__FpData__GetCutHeightMm,
        Na__FpData__GetStoreyLevel,
        Na__FpData__STOREY_CHANGED_EVENT
    } from '../42__System__FloorPlanViews/Na__FloorPlan__ProjectJson__Data__.js';
    import {
        Na__FpFrame__GetBuildingBounds
    } from '../42__System__FloorPlanViews/Na__FloorPlan__Framing__.js';
    import {
        Na__DrawData__CHANGED_EVENT
    } from '../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js';
    import {
        Na__DrawView__CHANGED_EVENT,
        Na__DrawView__IsActive
    } from '../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Viewport Geometry, Storey Visibility and Render Loop
    // ------------------------------------------------------------
    import { Na__ViewportSize__Watch } from '../01__AppCore/Na__AppCore__ViewportSize__.js';
    import { Na__RenderLoop__RequestRender } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    import {
        Na__StoreySystem__GetState,
        Na__StoreySystem__ResetEntireBuilding
    } from '../26__System__ToggleModelElements/3dObject__ViewBuildingStoreys__SystemLogic__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Dedicated Section Plane Id, Scene Key and Events
    // ------------------------------------------------------------
    const Na__StoreyCut__PLANE_ID             = 'StoreyCutSlider__LiveCut';       // <-- Dedicated id so drawings' cuts are never touched
    const Na__StoreyCut__SCENE_KEY            = 'PresentationMode__Scene__StoreyCut'; // <-- Saved/synced Doll's House scene storey-cut binding
    const Na__StoreyCut__CHANGED_EVENT        = 'na-storey-cut-slider-changed';   // <-- detail: GetState()
    const Na__StoreyCut__SCENE_READY_EVENT    = 'na-app-scene-ready';
    const Na__StoreyCut__MODEL_COMPLETE_EVENT = 'na-app-model-complete';
    const Na__StoreyCut__SCENESYNC_EVENT      = 'na-scenesync-changed';
    const Na__StoreyCut__DRAFT_CHANGED_EVENT  = 'na-drawview-draft-changed';
    const Na__StoreyCut__FLOORPLAN_MODE_EVENT = 'na-floorplan-mode-changed';
    const Na__StoreyCut__ELEVATION_MODE_EVENT = 'na-elevation-mode-changed';
    const Na__StoreyCut__LE_MODE_EVENT        = 'na-layouteditor-mode-changed';
    const Na__StoreyCut__RESET_VIEW_EVENT     = 'na-navigation-reset-view';
    const Na__StoreyCut__MODEL_GROUP_EVENT    = 'na-model-phase-library-changed';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | DOM Identifiers and Icon Assets
    // ------------------------------------------------------------
    const Na__StoreyCut__TOOLBAR_ID      = 'naNavToolbar';
    const Na__StoreyCut__TOOLBAR_BEFORE  = 'naNavToolbarResetBtn';                // <-- Sits immediately ahead of Reset (after Before / After)
    const Na__StoreyCut__BUTTON_ID       = 'naNavToolbarStoreyCutBtn';
    const Na__StoreyCut__PANEL_ID        = 'naStoreyCutSlider';
    const Na__StoreyCut__TABS_ID         = 'naLayoutEditorTabStrip';
    const Na__StoreyCut__CAROUSEL_ID     = 'naPresentationCarousel';
    const Na__StoreyCut__ICON_SRC        = '01__AppAssets__TrueVision/UiIcons__MenuIcons__NavigationMenu/Icon__NavigationMenu__StoreyCut__.svg';
    const Na__StoreyCut__STOP_ICON_DIR   = '01__AppAssets__TrueVision/UiIcons__MenuIcons__StoreyCut/';
    const Na__StoreyCut__STOP_ICON_FILES = Object.freeze({
        // FUTURE BASEMENT SUPPORT: Icon__StoreyCut__Basement__.svg is pre-wired
        // so any project adding a Basement / Lower Ground floor plan gets its
        // own subterranean elevation icon immediately with zero UI changes.
        basement : 'Icon__StoreyCut__Basement__.svg',
        ground   : 'Icon__StoreyCut__GroundFloor__.svg',
        first    : 'Icon__StoreyCut__FirstFloor__.svg',
        second   : 'Icon__StoreyCut__SecondFloor__.svg',
        third    : 'Icon__StoreyCut__ThirdFloor__.svg',
        roof     : 'Icon__StoreyCut__RoofLevel__.svg'
    });
    const Na__StoreyCut__ACTIVE_CLASS    = 'na-nav-toolbar__btn--active';
    const Na__StoreyCut__WAKE_CLASS      = 'na-storey-cut--wake';                 // <-- Mirrors .na-pm-carousel--wake / .na-nav-toolbar--wake
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Animation, Idle Fade and Layout Timings
    // ------------------------------------------------------------
    const Na__StoreyCut__OPEN_ANIM_MS         = 520;                              // <-- Smooth opening cut from Roof Level to first storey below
    const Na__StoreyCut__SCENE_ANIM_MS        = 680;                              // <-- Cinematic glide paired with Doll's House scene camera flights
    const Na__StoreyCut__STOP_ANIM_MS         = 440;                              // <-- Click-to-floor glide duration
    const Na__StoreyCut__SNAP_ANIM_MS         = 230;                              // <-- Release-to-nearest-floor magnetic snap
    const Na__StoreyCut__CLOSE_ANIM_MS        = 340;                              // <-- Closing glide back up to full Roof Level
    const Na__StoreyCut__DRAG_PAUSE_CAP_MS    = 180;                              // <-- Builds crisp caps if user pauses mid-drag
    const Na__StoreyCut__WAKE_HOLD_MS         = 1800;                             // <-- Stays opaque after interaction, then fades back to 50% idle
    const Na__StoreyCut__REVEAL_WAKE_HOLD_MS  = 2200;                             // <-- Slightly longer opaque announce when opening or entering a scene
    const Na__StoreyCut__MIN_TRACK_PX         = 176;                              // <-- Minimum vertical track height on compact screens
    const Na__StoreyCut__MAX_TRACK_PX         = 410;                              // <-- Comfortable tall travel on desktop monitors
    const Na__StoreyCut__PANEL_CHROME_PX      = 36;                               // <-- Top/bottom breathing clearance around the floating rail (no header bar)
    const Na__StoreyCut__SAFE_MARGIN_PX       = 22;                               // <-- Breathing room from header / tab strip / carousel
    const Na__StoreyCut__WHEEL_COOLDOWN_MS    = 180;                              // <-- Prevents rapid trackpad scrolls skipping multiple storeys
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Context and Availability
    // ------------------------------------------------------------
    let Na__StoreyCut__Context        = null;                                     // <-- { modelRoot, canvas }
    let Na__StoreyCut__Initialized    = false;
    let Na__StoreyCut__SceneShown     = false;                                    // <-- Wait until first model frame before showing button
    let Na__StoreyCut__LayoutActive   = false;                                    // <-- True while a Layout Editor sheet owns the screen
    let Na__StoreyCut__Stops          = [];                                       // <-- Ordered bottom (0) -> Roof Level (1)
    // ------------------------------------------------------------

    // MODULE VARIABLES | Live Slider and Animation State
    // ------------------------------------------------------------
    let Na__StoreyCut__Open           = false;                                    // <-- Control visible and feature engaged
    let Na__StoreyCut__Closing        = false;                                    // <-- Animating back up to Roof Level before hiding
    let Na__StoreyCut__ActiveIndex    = -1;                                       // <-- Settled stop index (or nearest during drag)
    let Na__StoreyCut__TargetIndex    = -1;                                       // <-- Destination stop while dragging or animating
    let Na__StoreyCut__Fraction       = 1;                                        // <-- Current thumb position (0 = bottom, 1 = Roof Level)
    let Na__StoreyCut__HeightMm       = null;                                     // <-- Current world cut height in mm
    let Na__StoreyCut__Dragging       = false;                                    // <-- Pointer currently held on the rail/thumb
    let Na__StoreyCut__AnimHandle     = null;                                     // <-- Active requestAnimationFrame handle
    let Na__StoreyCut__PauseCapTimer  = null;                                     // <-- Idle-during-drag cap build timeout
    let Na__StoreyCut__WakeTimer      = null;                                     // <-- Idle fade-out wake timer handle
    let Na__StoreyCut__LastWheelAt    = 0;                                        // <-- Wheel debounce timestamp
    // ------------------------------------------------------------

    // MODULE VARIABLES | DOM Elements
    // ------------------------------------------------------------
    let Na__StoreyCut__Button         = null;                                     // <-- Toolbar toggle button
    let Na__StoreyCut__Panel          = null;                                     // <-- Left-hand floating slider card
    let Na__StoreyCut__Stage          = null;                                     // <-- Track + stops row
    let Na__StoreyCut__RailWrap       = null;                                     // <-- Wide pointer-capture grab zone
    let Na__StoreyCut__TrackEl        = null;                                     // <-- Vertical background track
    let Na__StoreyCut__FillEl         = null;                                     // <-- Bottom-up kept-building fill bar
    let Na__StoreyCut__TicksHost      = null;                                     // <-- Container for horizontal tick marks
    let Na__StoreyCut__ThumbEl        = null;                                     // <-- Draggable circular handle + pointer
    let Na__StoreyCut__StopsHost      = null;                                     // <-- Container for clickable floor buttons
    let Na__StoreyCut__StopButtons    = [];                                       // <-- Live references parallel to Na__StoreyCut__Stops
    let Na__StoreyCut__TickElements   = [];                                       // <-- Live references parallel to Na__StoreyCut__Stops
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Create an Element With Class and Optional Text
    // ------------------------------------------------------------
    function Na__StoreyCut__El(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined && text !== null) element.textContent = text;
        return element;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Respect User Reduced-Motion Preference
    // ------------------------------------------------------------
    function Na__StoreyCut__PrefersReducedMotion() {
        return typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Measure Building Top Height in Millimetres
    // ------------------------------------------------------------
    function Na__StoreyCut__MeasureBuildingMaxYMm() {
        const modelRoot = Na__StoreyCut__Context && Na__StoreyCut__Context.modelRoot;
        if (!modelRoot) return null;

        const bounds = Na__FpFrame__GetBuildingBounds(modelRoot);
        if (!bounds || bounds.isEmpty() || !Number.isFinite(bounds.max.y)) return null;
        return Math.round(bounds.max.y * 1000);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ensure All Storeys and Roof Are Visible Before Slicing
    // ------------------------------------------------------------
    // If the user previously opened a Dollhouse scene or hid storeys via Storey
    // Toggle, upper walls or roofs would be invisible when gliding the section
    // cut up to Roof. Restoring them once on entry guarantees a complete slice.
    // ------------------------------------------------------------
    function Na__StoreyCut__EnsureWholeBuildingVisible() {
        const state = Na__StoreySystem__GetState();
        if (!state || !state.hasStoreys) return;

        let anyHidden = state.roofVisible === false;
        if (!anyHidden && state.visibleState) {
            const keys = Object.keys(state.visibleState);
            for (let i = 0; i < keys.length; i++) {
                if (state.visibleState[keys[i]] === false) {
                    anyHidden = true;
                    break;
                }
            }
        }
        if (anyHidden) {
            Na__StoreySystem__ResetEntireBuilding();
            Na__RenderLoop__RequestRender();
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Per-Storey SVG Icon Path for a Stop
    // ------------------------------------------------------------
    function Na__StoreyCut__GetStopIconSrc(stop) {
        const key  = (stop && typeof stop.iconKey === 'string') ? stop.iconKey.trim().toLowerCase() : 'ground';
        const file = Na__StoreyCut__STOP_ICON_FILES[key] || Na__StoreyCut__STOP_ICON_FILES.ground;
        return Na__StoreyCut__STOP_ICON_DIR + file;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Briefly Wake the Floating Slider to Full Opacity
    // ------------------------------------------------------------
    // Mirrors Na__PresentationMode__UI__FlashCarouselWake: keeps the floating
    // slider opaque while in use (open, floor click, drag, keyboard, wheel or
    // Doll's House scene entry), then lets CSS ease it back to 50% idle.
    // ------------------------------------------------------------
    function Na__StoreyCut__FlashWake(holdMs) {
        if (!Na__StoreyCut__Panel || !Na__StoreyCut__Open) return;
        const hold = (typeof holdMs === 'number' && holdMs > 0) ? holdMs : Na__StoreyCut__WAKE_HOLD_MS;

        Na__StoreyCut__Panel.classList.add(Na__StoreyCut__WAKE_CLASS);
        if (Na__StoreyCut__WakeTimer !== null) {
            window.clearTimeout(Na__StoreyCut__WakeTimer);
        }
        Na__StoreyCut__WakeTimer = window.setTimeout(() => {
            Na__StoreyCut__WakeTimer = null;
            if (Na__StoreyCut__Panel) {
                Na__StoreyCut__Panel.classList.remove(Na__StoreyCut__WAKE_CLASS);
            }
        }, hold);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clear Any Pending Idle-Fade Wake State
    // ------------------------------------------------------------
    function Na__StoreyCut__ClearWake() {
        if (Na__StoreyCut__WakeTimer !== null) {
            window.clearTimeout(Na__StoreyCut__WakeTimer);
            Na__StoreyCut__WakeTimer = null;
        }
        if (Na__StoreyCut__Panel) {
            Na__StoreyCut__Panel.classList.remove(Na__StoreyCut__WAKE_CLASS);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stop Any Active Glide Animation or Drag-Pause Cap Timer
    // ------------------------------------------------------------
    function Na__StoreyCut__CancelMotion() {
        if (Na__StoreyCut__AnimHandle !== null) {
            window.cancelAnimationFrame(Na__StoreyCut__AnimHandle);
            Na__StoreyCut__AnimHandle = null;
        }
        if (Na__StoreyCut__PauseCapTimer !== null) {
            window.clearTimeout(Na__StoreyCut__PauseCapTimer);
            Na__StoreyCut__PauseCapTimer = null;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Section Cut Plane Control
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Move the Live Section Cut Plane (With Optional Deferred Caps)
    // ------------------------------------------------------------
    // Creating or activating the plane with deferCaps true keeps opening and
    // dragging at a locked 60 FPS without stale caps floating behind the slice.
    // ------------------------------------------------------------
    function Na__StoreyCut__ApplyCutHeight(heightMm, mode) {
        if (!Number.isFinite(heightMm)) return;
        Na__StoreyCut__HeightMm = Math.round(heightMm);

        const activeId  = Na__SectionCut__GetActivePlaneId();
        const deferCaps = (mode === 'defer');

        if (activeId !== Na__StoreyCut__PLANE_ID) {
            Na__SectionCut__UpsertHorizontalPlane(Na__StoreyCut__PLANE_ID, Na__StoreyCut__HeightMm, null);
            Na__SectionCut__SetActivePlane(Na__StoreyCut__PLANE_ID, { deferCaps : deferCaps });
            if (!deferCaps) {
                Na__SectionCut__SetPlaneHeightMm(Na__StoreyCut__PLANE_ID, Na__StoreyCut__HeightMm, false);
            }
            return;
        }

        Na__SectionCut__SetPlaneHeightMm(
            Na__StoreyCut__PLANE_ID,
            Na__StoreyCut__HeightMm,
            deferCaps ? 'defer' : false
        );
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Release Only Our Own Section Cut Plane
    // ------------------------------------------------------------
    // Never calls SetActivePlane(null) blindly: RemovePlane(PLANE_ID) leaves
    // any 2D floor plan or elevation cut untouched if one already took over.
    // ------------------------------------------------------------
    function Na__StoreyCut__ClearOwnCut() {
        Na__SectionCut__RemovePlane(Na__StoreyCut__PLANE_ID);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Settle Cleanly Onto a Configured Floor Stop
    // ------------------------------------------------------------
    function Na__StoreyCut__SettleAtStop(stopIndex) {
        const stop = Na__StoreyCut__Stops[stopIndex];
        if (!stop) return;

        Na__StoreyCut__ActiveIndex = stopIndex;
        Na__StoreyCut__TargetIndex = stopIndex;
        Na__StoreyCut__Fraction    = stop.fraction;
        Na__StoreyCut__HeightMm    = stop.cutHeightMm;

        if (stop.isUncut) {
            Na__StoreyCut__ClearOwnCut();                                         // <-- Full untouched roof and shadows at Roof stop
        } else {
            Na__StoreyCut__ApplyCutHeight(stop.cutHeightMm, 'settle');            // <-- Build crisp wall poche caps and profile outlines
        }

        Na__StoreyCut__PaintPosition();
        Na__StoreyCut__Announce();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Smoothly Animate From Current Fraction to a Target Stop
    // ------------------------------------------------------------
    function Na__StoreyCut__AnimateToStop(targetIndex, durationMs, onComplete) {
        const stop = Na__StoreyCut__Stops[targetIndex];
        if (!stop) return;

        Na__StoreyCut__CancelMotion();
        Na__StoreyCut__TargetIndex = targetIndex;
        Na__StoreyCut__PaintStopHighlights();

        const startFraction = Na__StoreyCut__Fraction;
        const endFraction   = stop.fraction;
        const startHeightMm = Number.isFinite(Na__StoreyCut__HeightMm)
            ? Na__StoreyCut__HeightMm
            : Na__StoreyStops__FractionToHeightMm(Na__StoreyCut__Stops, startFraction);
        const endHeightMm   = stop.cutHeightMm;

        if (Na__StoreyCut__PrefersReducedMotion() || !(durationMs > 0) || Math.abs(endFraction - startFraction) < 0.0005) {
            Na__StoreyCut__SettleAtStop(targetIndex);
            if (typeof onComplete === 'function') onComplete();
            return;
        }

        const startedAt = performance.now();
        const step = (now) => {
            if (!Na__StoreyCut__Open && !Na__StoreyCut__Closing) {
                Na__StoreyCut__AnimHandle = null;
                return;
            }

            const t     = Math.min(1, (now - startedAt) / durationMs);
            const eased = (t < 0.5)
                ? (4 * t * t * t)                                                 // <-- Smooth cubic ease-in-out
                : (1 - Math.pow(-2 * t + 2, 3) / 2);

            Na__StoreyCut__Fraction = startFraction + (endFraction - startFraction) * eased;
            const currentHeightMm   = startHeightMm + (endHeightMm - startHeightMm) * eased;

            Na__StoreyCut__ApplyCutHeight(currentHeightMm, 'defer');
            Na__StoreyCut__PaintPosition();

            if (t < 1) {
                Na__StoreyCut__AnimHandle = window.requestAnimationFrame(step);
            } else {
                Na__StoreyCut__AnimHandle = null;
                Na__StoreyCut__SettleAtStop(targetIndex);
                if (typeof onComplete === 'function') onComplete();
            }
        };

        Na__StoreyCut__AnimHandle = window.requestAnimationFrame(step);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | DOM Construction and Layout
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Toolbar Button and Vertical Slider Card (once)
    // ------------------------------------------------------------
    function Na__StoreyCut__BuildDom() {
        if (Na__StoreyCut__Panel) return;

        // 1. FLOATING TOOLBAR BUTTON (between Before / After and Reset)
        const toolbar = document.getElementById(Na__StoreyCut__TOOLBAR_ID);
        if (toolbar) {
            const button = Na__StoreyCut__El('button', 'na-nav-toolbar__btn na-storey-cut__toolbar-btn');
            button.id    = Na__StoreyCut__BUTTON_ID;
            button.type  = 'button';
            button.title = 'Slice through building storeys';
            button.setAttribute('aria-pressed', 'false');
            button.style.display = 'none';

            const icon = Na__StoreyCut__El('img', 'na-nav-toolbar__icon');
            icon.src   = Na__StoreyCut__ICON_SRC;
            icon.alt   = '';
            button.appendChild(icon);
            button.appendChild(Na__StoreyCut__El('span', 'na-nav-toolbar__label', 'Storeys'));

            const anchor = document.getElementById(Na__StoreyCut__TOOLBAR_BEFORE);
            if (anchor && anchor.parentNode === toolbar) toolbar.insertBefore(button, anchor);
            else toolbar.appendChild(button);

            button.addEventListener('click', () => { Na__StoreyCutSlider__Toggle(); });
            Na__StoreyCut__Button = button;
        }

        // 2. LEFT-HAND UNOBTRUSIVE FLOATING VERTICAL SLIDER (no outer card chrome)
        const panel = Na__StoreyCut__El('aside', 'na-storey-cut');
        panel.id    = Na__StoreyCut__PANEL_ID;
        panel.setAttribute('aria-label', 'Building storey section cut slider');
        panel.setAttribute('aria-hidden', 'true');

        // Stage: left vertical rail + right floating icon/label stops
        const stage = Na__StoreyCut__El('div', 'na-storey-cut__stage');

        const railWrap  = Na__StoreyCut__El('div', 'na-storey-cut__rail-wrap');
        const trackEl   = Na__StoreyCut__El('div', 'na-storey-cut__track');
        const fillEl    = Na__StoreyCut__El('div', 'na-storey-cut__fill');
        const ticksHost = Na__StoreyCut__El('div', 'na-storey-cut__ticks');

        const thumbEl = Na__StoreyCut__El('div', 'na-storey-cut__thumb');
        thumbEl.tabIndex = 0;
        thumbEl.setAttribute('role', 'slider');
        thumbEl.setAttribute('aria-label', 'Building storey cut height');
        thumbEl.setAttribute('aria-orientation', 'vertical');
        thumbEl.setAttribute('aria-valuemin', '0');
        thumbEl.setAttribute('aria-valuemax', '100');
        thumbEl.setAttribute('aria-valuenow', '100');
        thumbEl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 9.5L12 5.5L16 9.5"/><path d="M8 14.5L12 18.5L16 14.5"/></svg>';

        trackEl.appendChild(fillEl);
        railWrap.appendChild(trackEl);
        railWrap.appendChild(ticksHost);
        railWrap.appendChild(thumbEl);

        const stopsHost = Na__StoreyCut__El('div', 'na-storey-cut__stops');

        stage.appendChild(railWrap);
        stage.appendChild(stopsHost);
        panel.appendChild(stage);

        document.body.appendChild(panel);

        Na__StoreyCut__Panel     = panel;
        Na__StoreyCut__Stage     = stage;
        Na__StoreyCut__RailWrap  = railWrap;
        Na__StoreyCut__TrackEl   = trackEl;
        Na__StoreyCut__FillEl    = fillEl;
        Na__StoreyCut__TicksHost = ticksHost;
        Na__StoreyCut__ThumbEl   = thumbEl;
        Na__StoreyCut__StopsHost = stopsHost;

        Na__StoreyCut__WireInteractions(panel, railWrap, thumbEl);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Populate Tick Marks and Floor Buttons From Current Stops
    // ------------------------------------------------------------
    function Na__StoreyCut__RenderStops() {
        if (!Na__StoreyCut__TicksHost || !Na__StoreyCut__StopsHost) return;

        Na__StoreyCut__TicksHost.innerHTML = '';
        Na__StoreyCut__StopsHost.innerHTML = '';
        Na__StoreyCut__StopButtons  = [];
        Na__StoreyCut__TickElements = [];

        for (let i = 0; i < Na__StoreyCut__Stops.length; i++) {
            const stop = Na__StoreyCut__Stops[i];
            const pct  = (stop.fraction * 100) + '%';

            // Horizontal tick mark on the rail
            const tick = Na__StoreyCut__El('span', 'na-storey-cut__tick');
            if (stop.isRoof) tick.classList.add('na-storey-cut__tick--roof');
            tick.style.bottom = pct;
            Na__StoreyCut__TicksHost.appendChild(tick);
            Na__StoreyCut__TickElements.push(tick);

            // Clickable floor icon + label aligned directly to the equidistant tick
            const btn = Na__StoreyCut__El('button', 'na-storey-cut__stop');
            btn.type  = 'button';
            btn.style.bottom = pct;
            btn.dataset.stopIndex = String(i);
            btn.dataset.stopId    = stop.id;
            btn.dataset.iconKey   = stop.iconKey || 'ground';
            btn.setAttribute('aria-pressed', 'false');
            btn.title = stop.isUncut
                ? 'Show full building at Roof Level'
                : ('Cut to ' + stop.label);

            const stopIcon = Na__StoreyCut__El('img', 'na-storey-cut__stop-icon');
            stopIcon.src   = Na__StoreyCut__GetStopIconSrc(stop);
            stopIcon.alt   = '';
            stopIcon.setAttribute('aria-hidden', 'true');
            btn.appendChild(stopIcon);
            btn.appendChild(Na__StoreyCut__El('span', 'na-storey-cut__stop-label', stop.label));

            btn.addEventListener('click', (event) => {
                event.stopPropagation();
                Na__StoreyCut__FlashWake();
                Na__StoreyCutSlider__GoToStop(i);
            });

            Na__StoreyCut__StopsHost.appendChild(btn);
            Na__StoreyCut__StopButtons.push(btn);
        }

        Na__StoreyCut__PaintPosition();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Position the Panel Cleanly Within the Live 3D View Box
    // ------------------------------------------------------------
    // Keeps the left-hand slider centred vertically in the clear space between
    // the header / tab strip / phone nav icon at the top and the presentation
    // carousel at the bottom, sizing the vertical track to match comfortably.
    // ------------------------------------------------------------
    function Na__StoreyCut__Layout() {
        if (!Na__StoreyCut__Panel || !Na__StoreyCut__Stage) return;

        const canvas  = Na__StoreyCut__Context && Na__StoreyCut__Context.canvas;
        const rect    = canvas ? canvas.getBoundingClientRect() : { top : 60, bottom : window.innerHeight, height : window.innerHeight - 60 };
        const isPhone = document.documentElement.classList.contains('na-phone-ui');

        // Top boundary: below header, tab strip, and (on phones) top-left nav icon
        const tabs    = document.getElementById(Na__StoreyCut__TABS_ID);
        const tabsBox = (tabs && getComputedStyle(tabs).display !== 'none') ? tabs.getBoundingClientRect() : null;
        let topLimit  = Math.max(rect.top, (tabsBox && tabsBox.height > 0) ? tabsBox.bottom : 0);
        if (isPhone) {
            const nav    = document.getElementById(Na__StoreyCut__TOOLBAR_ID);
            const navBox = (nav && getComputedStyle(nav).display !== 'none') ? nav.getBoundingClientRect() : null;
            if (navBox && navBox.height > 0) topLimit = Math.max(topLimit, navBox.bottom);
        }
        topLimit += Na__StoreyCut__SAFE_MARGIN_PX;

        // Bottom boundary: above presentation carousel when visible
        let bottomLimit  = rect.bottom || window.innerHeight;
        const carousel   = document.getElementById(Na__StoreyCut__CAROUSEL_ID);
        const carouselOn = carousel && carousel.classList.contains('na-pm-carousel--visible') && getComputedStyle(carousel).display !== 'none';
        if (carouselOn) {
            const cBox = carousel.getBoundingClientRect();
            if (cBox.height > 0 && cBox.top > topLimit + 120) {
                bottomLimit = Math.min(bottomLimit, cBox.top);
            }
        }
        bottomLimit -= Na__StoreyCut__SAFE_MARGIN_PX;

        const usableH     = Math.max(Na__StoreyCut__MIN_TRACK_PX + Na__StoreyCut__PANEL_CHROME_PX, bottomLimit - topLimit);
        const targetTrack = Math.round(Math.min(
            Na__StoreyCut__MAX_TRACK_PX,
            Math.max(Na__StoreyCut__MIN_TRACK_PX, (usableH - Na__StoreyCut__PANEL_CHROME_PX) * 0.78)
        ));
        const finalTrack  = Math.max(120, Math.min(targetTrack, usableH - Na__StoreyCut__PANEL_CHROME_PX));

        Na__StoreyCut__Stage.style.height = finalTrack + 'px';

        // Keep the right-hand label column wide enough for icon + gap + longest stop name
        // (since absolute-positioned stop buttons do not expand their flex container).
        if (Na__StoreyCut__StopsHost && Na__StoreyCut__StopButtons.length > 0) {
            let maxLabelWidth = isPhone ? 112 : 132;
            for (let i = 0; i < Na__StoreyCut__StopButtons.length; i++) {
                const w = Math.ceil(Na__StoreyCut__StopButtons[i].scrollWidth);
                if (w > maxLabelWidth) maxLabelWidth = w;
            }
            Na__StoreyCut__StopsHost.style.minWidth = (maxLabelWidth + 6) + 'px';
        }

        const midY = Math.round(topLimit + (bottomLimit - topLimit) / 2);
        Na__StoreyCut__Panel.style.top = midY + 'px';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint Handle Position, Fill Height and Stop States
    // ------------------------------------------------------------
    function Na__StoreyCut__PaintPosition() {
        const clamped = Math.min(1, Math.max(0, Number.isFinite(Na__StoreyCut__Fraction) ? Na__StoreyCut__Fraction : 1));
        const pct     = (clamped * 100) + '%';

        if (Na__StoreyCut__ThumbEl) {
            Na__StoreyCut__ThumbEl.style.bottom = pct;
            Na__StoreyCut__ThumbEl.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
            const activeStop = Na__StoreyCut__Stops[Na__StoreyCut__TargetIndex] || Na__StoreyCut__Stops[Na__StoreyCut__ActiveIndex];
            if (activeStop) {
                Na__StoreyCut__ThumbEl.setAttribute('aria-valuetext', activeStop.label);
            }
        }
        if (Na__StoreyCut__FillEl) {
            Na__StoreyCut__FillEl.style.height = pct;
        }

        Na__StoreyCut__PaintStopHighlights();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Highlight Active / Snapped / Magnetic-Target Stop
    // ------------------------------------------------------------
    function Na__StoreyCut__PaintStopHighlights() {
        const nearest = Na__StoreyCut__Dragging
            ? Na__StoreyStops__FindNearestStop(Na__StoreyCut__Stops, Na__StoreyCut__Fraction)
            : null;
        const targetIdx = nearest
            ? nearest.index
            : (Na__StoreyCut__TargetIndex >= 0 ? Na__StoreyCut__TargetIndex : Na__StoreyCut__ActiveIndex);

        for (let i = 0; i < Na__StoreyCut__StopButtons.length; i++) {
            const btn       = Na__StoreyCut__StopButtons[i];
            const tick      = Na__StoreyCut__TickElements[i];
            const isTarget  = (i === targetIdx);
            const isSettled = (!Na__StoreyCut__Dragging && Na__StoreyCut__AnimHandle === null && i === Na__StoreyCut__ActiveIndex);

            btn.classList.toggle('na-storey-cut__stop--active', isTarget);
            btn.classList.toggle('na-storey-cut__stop--dragging-target', Na__StoreyCut__Dragging && isTarget);
            btn.setAttribute('aria-pressed', isSettled ? 'true' : 'false');

            if (tick) {
                tick.classList.toggle('na-storey-cut__tick--active', isTarget);
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep the Storeys Button Directly Ahead of Reset (After Before / After)
    // ------------------------------------------------------------
    // Before / After is built asynchronously during model loading and also
    // inserts ahead of Reset. Re-anchoring Storeys directly before Reset on
    // chrome paint guarantees the order: Orbit | Walk | Fly | Before / After | Storeys | Reset | Help.
    // ------------------------------------------------------------
    function Na__StoreyCut__EnsureButtonOrder() {
        if (!Na__StoreyCut__Button) return;
        const toolbar  = document.getElementById(Na__StoreyCut__TOOLBAR_ID);
        const resetBtn = document.getElementById(Na__StoreyCut__TOOLBAR_BEFORE);
        if (!toolbar || !resetBtn || resetBtn.parentNode !== toolbar) return;
        if (Na__StoreyCut__Button.nextElementSibling !== resetBtn) {
            toolbar.insertBefore(Na__StoreyCut__Button, resetBtn);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint Button Visibility and Open/Closed Chrome
    // ------------------------------------------------------------
    function Na__StoreyCut__PaintChrome() {
        Na__StoreyCut__EnsureButtonOrder();
        const available = Na__StoreyCut__Stops.length >= 2 && Na__StoreyCut__SceneShown;
        const engaged   = Na__StoreyCut__Open && !Na__StoreyCut__Closing;

        if (Na__StoreyCut__Button) {
            Na__StoreyCut__Button.style.display = available ? '' : 'none';
            Na__StoreyCut__Button.classList.toggle(Na__StoreyCut__ACTIVE_CLASS, engaged);
            Na__StoreyCut__Button.setAttribute('aria-pressed', engaged ? 'true' : 'false');
        }
        if (Na__StoreyCut__Panel) {
            Na__StoreyCut__Panel.classList.toggle('na-storey-cut--open', Na__StoreyCut__Open);
            Na__StoreyCut__Panel.classList.toggle('na-storey-cut--dragging', Na__StoreyCut__Dragging);
            Na__StoreyCut__Panel.setAttribute('aria-hidden', Na__StoreyCut__Open ? 'false' : 'true');
        }
        document.body.classList.toggle('na-storey-cut-open', Na__StoreyCut__Open);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pointer, Keyboard and Wheel Interactions
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Convert Viewport ClientY to Vertical Track Fraction (0..1)
    // ------------------------------------------------------------
    function Na__StoreyCut__FractionFromClientY(clientY) {
        if (!Na__StoreyCut__TrackEl) return Na__StoreyCut__Fraction;
        const rect = Na__StoreyCut__TrackEl.getBoundingClientRect();
        if (!(rect.height > 0)) return Na__StoreyCut__Fraction;
        const raw = (rect.bottom - clientY) / rect.height;                        // <-- Bottom = 0 (lowest floor), Top = 1 (Roof)
        return Math.min(1, Math.max(0, raw));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Live Drag Fraction and Schedule Idle Cap Pass
    // ------------------------------------------------------------
    function Na__StoreyCut__ApplyDragFraction(fraction) {
        const clamped = Math.min(1, Math.max(0, fraction));
        Na__StoreyCut__Fraction = clamped;

        const nearest = Na__StoreyStops__FindNearestStop(Na__StoreyCut__Stops, clamped);
        Na__StoreyCut__TargetIndex = nearest ? nearest.index : -1;

        const heightMm = Na__StoreyStops__FractionToHeightMm(Na__StoreyCut__Stops, clamped);
        if (Number.isFinite(heightMm)) {
            Na__StoreyCut__ApplyCutHeight(heightMm, 'defer');
        }
        Na__StoreyCut__PaintPosition();

        // If the user pauses mid-drag without releasing, compute crisp caps
        // so they can inspect an intermediate height clearly before snapping.
        if (Na__StoreyCut__PauseCapTimer !== null) {
            window.clearTimeout(Na__StoreyCut__PauseCapTimer);
        }
        Na__StoreyCut__PauseCapTimer = window.setTimeout(() => {
            Na__StoreyCut__PauseCapTimer = null;
            if (!Na__StoreyCut__Dragging || !Na__StoreyCut__Open) return;
            if (Number.isFinite(Na__StoreyCut__HeightMm)) {
                Na__StoreyCut__ApplyCutHeight(Na__StoreyCut__HeightMm, 'settle');
            }
        }, Na__StoreyCut__DRAG_PAUSE_CAP_MS);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Wire Pointer Capture, Keyboard and Wheel Controls
    // ------------------------------------------------------------
    function Na__StoreyCut__WireInteractions(panel, railWrap, thumbEl) {
        // Keep clicks/drags on interactive controls from orbiting the canvas behind them.
        panel.addEventListener('pointerdown', (event) => {
            Na__StoreyCut__FlashWake();
            event.stopPropagation();
        });

        // Pointer drag anywhere along the wide rail grab zone or thumb.
        railWrap.addEventListener('pointerdown', (event) => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            if (!Na__StoreyCut__Open || Na__StoreyCut__Stops.length < 2) return;

            Na__StoreyCut__Closing = false;
            Na__StoreyCut__CancelMotion();
            Na__StoreyCut__Dragging = true;
            Na__StoreyCut__FlashWake();
            Na__StoreyCut__PaintChrome();

            try { railWrap.setPointerCapture(event.pointerId); } catch (error) { /* pointer already gone */ }
            try { thumbEl.focus({ preventScroll : true }); } catch (error) { /* focus optional */ }

            Na__StoreyCut__ApplyDragFraction(Na__StoreyCut__FractionFromClientY(event.clientY));
            event.preventDefault();
            event.stopPropagation();
        });

        railWrap.addEventListener('pointermove', (event) => {
            if (!Na__StoreyCut__Dragging) return;
            Na__StoreyCut__ApplyDragFraction(Na__StoreyCut__FractionFromClientY(event.clientY));
            event.preventDefault();
        });

        const finishDrag = (event) => {
            if (!Na__StoreyCut__Dragging) return;
            Na__StoreyCut__Dragging = false;
            if (Na__StoreyCut__PauseCapTimer !== null) {
                window.clearTimeout(Na__StoreyCut__PauseCapTimer);
                Na__StoreyCut__PauseCapTimer = null;
            }
            try { railWrap.releasePointerCapture(event.pointerId); } catch (error) { /* already released */ }
            Na__StoreyCut__FlashWake();
            Na__StoreyCut__PaintChrome();

            const nearest = Na__StoreyStops__FindNearestStop(Na__StoreyCut__Stops, Na__StoreyCut__Fraction);
            if (nearest) {
                Na__StoreyCut__AnimateToStop(nearest.index, Na__StoreyCut__SNAP_ANIM_MS);
            }
        };

        railWrap.addEventListener('pointerup', finishDrag);
        railWrap.addEventListener('pointercancel', finishDrag);
        railWrap.addEventListener('lostpointercapture', finishDrag);

        // Keyboard navigation when the handle has focus.
        thumbEl.addEventListener('keydown', (event) => {
            if (!Na__StoreyCut__Open || Na__StoreyCut__Stops.length < 2) return;

            const current = (Na__StoreyCut__TargetIndex >= 0) ? Na__StoreyCut__TargetIndex : Na__StoreyCut__ActiveIndex;
            const maxIdx  = Na__StoreyCut__Stops.length - 1;
            let   next    = null;

            if (event.key === 'ArrowUp' || event.key === 'ArrowRight')       next = Math.min(maxIdx, current + 1);
            else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') next = Math.max(0, current - 1);
            else if (event.key === 'Home')                                   next = 0;
            else if (event.key === 'End')                                    next = maxIdx;
            else if (event.key === 'Escape') {
                Na__StoreyCutSlider__Exit();
                event.preventDefault();
                event.stopPropagation();
                return;
            }

            if (next === null) return;
            Na__StoreyCut__FlashWake();
            Na__StoreyCutSlider__GoToStop(next);
            event.preventDefault();
            event.stopPropagation();
        });

        // Mouse wheel over the rail or floor stops steps cleanly floor-by-floor without zooming the 3D camera.
        panel.addEventListener('wheel', (event) => {
            if (!Na__StoreyCut__Open || Na__StoreyCut__Stops.length < 2) return;
            event.preventDefault();
            event.stopPropagation();

            const now = performance.now();
            if (now - Na__StoreyCut__LastWheelAt < Na__StoreyCut__WHEEL_COOLDOWN_MS) return;
            if (Math.abs(event.deltaY) < 4) return;
            Na__StoreyCut__LastWheelAt = now;

            const current = (Na__StoreyCut__TargetIndex >= 0) ? Na__StoreyCut__TargetIndex : Na__StoreyCut__ActiveIndex;
            const delta   = event.deltaY < 0 ? 1 : -1;                            // <-- Scroll up -> higher storey; scroll down -> lower storey
            const next    = Math.min(Na__StoreyCut__Stops.length - 1, Math.max(0, current + delta));
            Na__StoreyCut__FlashWake();
            if (next !== current) Na__StoreyCutSlider__GoToStop(next);
        }, { passive : false });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | State Refresh and Announcements
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Broadcast Current State
    // ------------------------------------------------------------
    function Na__StoreyCut__Announce() {
        Na__StoreyCut__PaintChrome();
        window.dispatchEvent(new CustomEvent(Na__StoreyCut__CHANGED_EVENT, {
            detail : Na__StoreyCutSlider__GetState()
        }));
    }
    // ------------------------------------------------------------


    // FUNCTION | Rebuild Stops From Live Floor Plan Planes and Building Bounds
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__Refresh() {
        if (!Na__StoreyCut__Initialized) return [];

        const prevActiveId = (Na__StoreyCut__ActiveIndex >= 0 && Na__StoreyCut__Stops[Na__StoreyCut__ActiveIndex])
            ? Na__StoreyCut__Stops[Na__StoreyCut__ActiveIndex].id
            : null;

        const plans          = Na__FpData__GetEnabledFloorPlans(null);
        const buildingMaxYMm = Na__StoreyCut__MeasureBuildingMaxYMm();

        Na__StoreyCut__Stops = Na__StoreyStops__Build(plans, {
            getCutHeightMm : Na__FpData__GetCutHeightMm,
            resolveStorey  : Na__FpData__GetStoreyLevel,
            buildingMaxYMm : buildingMaxYMm
        });

        if (Na__StoreyCut__Stops.length < 2) {
            if (Na__StoreyCut__Open) Na__StoreyCutSlider__Exit({ immediate : true });
            Na__StoreyCut__ActiveIndex = -1;
            Na__StoreyCut__TargetIndex = -1;
            Na__StoreyCut__RenderStops();
            Na__StoreyCut__Announce();
            return Na__StoreyCut__Stops;
        }

        // Keep selection aligned if a stop list updated while the slider is open.
        if (Na__StoreyCut__Open && prevActiveId) {
            const matchedIdx = Na__StoreyCut__Stops.findIndex((s) => s.id === prevActiveId);
            if (matchedIdx !== -1) {
                Na__StoreyCut__ActiveIndex = matchedIdx;
                Na__StoreyCut__TargetIndex = matchedIdx;
                if (!Na__StoreyCut__Dragging && Na__StoreyCut__AnimHandle === null) {
                    const stop = Na__StoreyCut__Stops[matchedIdx];
                    Na__StoreyCut__Fraction = stop.fraction;
                    if (!stop.isUncut && stop.cutHeightMm !== Na__StoreyCut__HeightMm) {
                        Na__StoreyCut__ApplyCutHeight(stop.cutHeightMm, 'settle');
                    }
                }
            } else {
                const clampedIdx = Math.min(Na__StoreyCut__Stops.length - 1, Math.max(0, Na__StoreyCut__ActiveIndex));
                Na__StoreyCut__ActiveIndex = clampedIdx;
                Na__StoreyCut__TargetIndex = clampedIdx;
            }
        }

        Na__StoreyCut__RenderStops();
        Na__StoreyCut__Layout();
        Na__StoreyCut__Announce();
        return Na__StoreyCut__Stops;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Open the Vertical Storey Slider and Glide Into the Opening Cut
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__Enter() {
        if (!Na__StoreyCut__Initialized) return false;
        if (Na__DrawView__IsActive() || Na__StoreyCut__LayoutActive) return false;

        Na__StoreyCutSlider__Refresh();
        if (Na__StoreyCut__Stops.length < 2) return false;
        if (Na__StoreyCut__Open && !Na__StoreyCut__Closing) return true;

        Na__StoreyCut__CancelMotion();
        Na__StoreyCut__EnsureWholeBuildingVisible();

        const topIndex     = Na__StoreyCut__Stops.length - 1;
        const openingIndex = Na__StoreyStops__FindOpeningStopIndex(Na__StoreyCut__Stops);

        Na__StoreyCut__Closing     = false;
        Na__StoreyCut__Open        = true;
        Na__StoreyCut__ActiveIndex = topIndex;
        Na__StoreyCut__TargetIndex = openingIndex;
        Na__StoreyCut__Fraction    = Na__StoreyCut__Stops[topIndex].fraction;
        Na__StoreyCut__HeightMm    = Na__StoreyCut__Stops[topIndex].cutHeightMm;

        Na__StoreyCut__Layout();
        Na__StoreyCut__PaintPosition();
        Na__StoreyCut__Announce();
        Na__StoreyCut__FlashWake(Na__StoreyCut__REVEAL_WAKE_HOLD_MS);

        Na__StoreyCut__AnimateToStop(openingIndex, Na__StoreyCut__OPEN_ANIM_MS);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Close the Vertical Storey Slider and Restore the Full Building
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__Exit(options) {
        if (!Na__StoreyCut__Initialized) return false;
        const immediate = Boolean(options && options.immediate === true);

        if (!Na__StoreyCut__Open && !Na__StoreyCut__Closing) {
            Na__StoreyCut__ClearOwnCut();
            Na__StoreyCut__ClearWake();
            return false;
        }

        Na__StoreyCut__Dragging = false;
        Na__StoreyCut__CancelMotion();

        const topIndex   = Na__StoreyCut__Stops.length - 1;
        const topStop    = topIndex >= 0 ? Na__StoreyCut__Stops[topIndex] : null;
        const alreadyTop = !topStop || Math.abs(Na__StoreyCut__Fraction - topStop.fraction) < 0.002;

        if (immediate || alreadyTop || Na__StoreyCut__PrefersReducedMotion()) {
            Na__StoreyCut__Open    = false;
            Na__StoreyCut__Closing = false;
            Na__StoreyCut__ClearOwnCut();
            Na__StoreyCut__ClearWake();
            if (topStop) {
                Na__StoreyCut__ActiveIndex = topIndex;
                Na__StoreyCut__TargetIndex = topIndex;
                Na__StoreyCut__Fraction    = topStop.fraction;
                Na__StoreyCut__HeightMm    = topStop.cutHeightMm;
            }
            Na__StoreyCut__PaintPosition();
            Na__StoreyCut__Announce();
            return true;
        }

        // Smoothly glide the cut back up to full Roof Level, then tuck the slider away.
        Na__StoreyCut__Closing = true;
        Na__StoreyCut__Announce();
        Na__StoreyCut__AnimateToStop(topIndex, Na__StoreyCut__CLOSE_ANIM_MS, () => {
            Na__StoreyCut__Open    = false;
            Na__StoreyCut__Closing = false;
            Na__StoreyCut__ClearOwnCut();
            Na__StoreyCut__ClearWake();
            Na__StoreyCut__Announce();
        });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Toggle the Storey Cut Slider Open or Closed
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__Toggle() {
        if (Na__StoreyCut__Open && !Na__StoreyCut__Closing) {
            Na__StoreyCutSlider__Exit();
            return false;
        }
        return Na__StoreyCutSlider__Enter();
    }
    // ------------------------------------------------------------


    // FUNCTION | Animate or Jump to a Stop by Index or Stop/Plan Id
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__GoToStop(indexOrId, options) {
        if (!Na__StoreyCut__Initialized || Na__StoreyCut__Stops.length < 2) return false;

        let targetIndex = -1;
        if (typeof indexOrId === 'number' && Number.isInteger(indexOrId)) {
            targetIndex = indexOrId;
        } else if (typeof indexOrId === 'string') {
            const needle = indexOrId.toLowerCase();
            targetIndex = Na__StoreyCut__Stops.findIndex((s) =>
                s.id === indexOrId
                || s.planId === indexOrId
                || (s.storeyKey && s.storeyKey.toLowerCase() === needle)
                || s.label.toLowerCase() === needle
            );
        }
        if (targetIndex < 0 || targetIndex >= Na__StoreyCut__Stops.length) return false;

        if (!Na__StoreyCut__Open) {
            Na__StoreyCut__EnsureWholeBuildingVisible();
            Na__StoreyCut__Open    = true;
            Na__StoreyCut__Closing = false;
            const topIndex = Na__StoreyCut__Stops.length - 1;
            Na__StoreyCut__Fraction = Na__StoreyCut__Stops[topIndex].fraction;
            Na__StoreyCut__HeightMm = Na__StoreyCut__Stops[topIndex].cutHeightMm;
            Na__StoreyCut__Layout();
            Na__StoreyCut__Announce();
        }

        Na__StoreyCut__Closing = false;
        const instant    = Boolean(options && options.instant === true);
        const durationMs = instant
            ? 0
            : (options && Number.isFinite(options.durationMs) ? options.durationMs : Na__StoreyCut__STOP_ANIM_MS);

        Na__StoreyCut__FlashWake();
        Na__StoreyCut__AnimateToStop(targetIndex, durationMs);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Move Directly to a Track Fraction (0..1) With Optional Snap
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__SetFraction(fraction, options) {
        if (!Na__StoreyCut__Open || !Number.isFinite(fraction) || Na__StoreyCut__Stops.length < 2) return false;

        Na__StoreyCut__CancelMotion();
        Na__StoreyCut__FlashWake();
        const clamped  = Math.min(1, Math.max(0, fraction));
        const heightMm = Na__StoreyStops__FractionToHeightMm(Na__StoreyCut__Stops, clamped);
        Na__StoreyCut__Fraction = clamped;
        Na__StoreyCut__HeightMm = heightMm;

        if (options && options.snap === true) {
            const nearest = Na__StoreyStops__FindNearestStop(Na__StoreyCut__Stops, clamped);
            if (nearest) {
                Na__StoreyCut__AnimateToStop(nearest.index, options.instant ? 0 : Na__StoreyCut__SNAP_ANIM_MS);
                return true;
            }
        }

        const settle = !(options && options.liveDrag === true);
        Na__StoreyCut__ApplyCutHeight(heightMm, settle ? 'settle' : 'defer');
        Na__StoreyCut__PaintPosition();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Serializable Scene Binding Block for One Cutting Stop
    // ------------------------------------------------------------
    // Used by CaptureSceneState and by Dev Tools -> Presentation Scenes when an
    // author binds a Doll's House scene to a configured storey stop directly.
    // Returns null for the uncut Roof Level stop or any unknown index/id.
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__BuildBindingForStop(indexOrId, cutHeightOverrideMm) {
        if (Na__StoreyCut__Stops.length < 2) Na__StoreyCutSlider__Refresh();
        if (Na__StoreyCut__Stops.length < 2) return null;

        let idx = -1;
        if (typeof indexOrId === 'number' && Number.isInteger(indexOrId)) {
            idx = indexOrId;
        } else if (typeof indexOrId === 'string' && indexOrId.trim() !== '') {
            const needle = indexOrId.trim().toLowerCase();
            idx = Na__StoreyCut__Stops.findIndex((s) =>
                s.id === indexOrId
                || s.planId === indexOrId
                || (s.storeyKey && s.storeyKey.toLowerCase() === needle)
                || (s.iconKey && s.iconKey.toLowerCase() === needle)
                || s.label.toLowerCase() === needle
            );
        }
        if (idx < 0 || idx >= Na__StoreyCut__Stops.length) return null;

        const stop = Na__StoreyCut__Stops[idx];
        if (!stop || stop.isUncut) return null;

        const binding = {
            StoreyCut__Enabled     : true,
            StoreyCut__StoreyKey   : stop.storeyKey || stop.iconKey || '',
            StoreyCut__StopId      : stop.id,
            StoreyCut__CutHeightMm : Number.isFinite(cutHeightOverrideMm)
                ? Math.round(cutHeightOverrideMm)
                : stop.cutHeightMm
        };
        if (stop.planId) binding.StoreyCut__PlanId = stop.planId;
        return binding;
    }
    // ------------------------------------------------------------


    // FUNCTION | Capture the Live Storey Cut Slider State for a Saved Scene
    // ------------------------------------------------------------
    // Returns a serializable PresentationMode__Scene__StoreyCut block when the
    // slider is open and cutting a storey, or null when closed / uncut at Roof
    // Level so ordinary 3D scenes stay clean and omit the key.
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__CaptureSceneState() {
        if (!Na__StoreyCut__Open || Na__StoreyCut__Closing) return null;

        const idx  = (Na__StoreyCut__TargetIndex >= 0) ? Na__StoreyCut__TargetIndex : Na__StoreyCut__ActiveIndex;
        const stop = (idx >= 0 && Na__StoreyCut__Stops[idx]) ? Na__StoreyCut__Stops[idx] : null;
        if (!stop || stop.isUncut) return null;

        return Na__StoreyCutSlider__BuildBindingForStop(idx, Na__StoreyCut__HeightMm);
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply (or Clear) a Scene's Saved Storey Cut Binding
    // ------------------------------------------------------------
    // Called by Na__PresentationMode__Camera__SceneTransition on both instant
    // snaps and smooth scene flights.
    //   - When binding.StoreyCut__Enabled is true and this project has a
    //     matching floor plan stop: opens the slider, keeps the full building
    //     visible so clients can drag up to upper storeys or Roof Level, and
    //     glides (or jumps if options.instant) to the bound storey. Returns true.
    //   - When binding is absent/disabled: exits the slider cleanly so leaving
    //     a Doll's House view restores the full uncut building. Returns false.
    //   - When a legacy project has no floor plan stops: returns false so the
    //     caller falls back to classic StoreySystem visibility hiding.
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__ApplySceneState(binding, options) {
        const opts    = options || {};
        const instant = opts.instant === true;

        if (!binding || typeof binding !== 'object' || binding.StoreyCut__Enabled !== true) {
            if (Na__StoreyCut__Open || Na__StoreyCut__Closing) {
                Na__StoreyCutSlider__Exit({ immediate : instant });
            } else {
                Na__StoreyCut__ClearOwnCut();
            }
            return false;
        }

        if (!Na__StoreyCut__Initialized || Na__StoreyCut__LayoutActive) return false;
        if (Na__StoreyCut__Stops.length < 2) Na__StoreyCutSlider__Refresh();
        if (Na__StoreyCut__Stops.length < 2) return false;

        const targetIndex = Na__StoreyStops__FindMatchingStopIndex(Na__StoreyCut__Stops, binding);
        if (targetIndex < 0 || targetIndex >= Na__StoreyCut__Stops.length) return false;
        const targetStop = Na__StoreyCut__Stops[targetIndex];
        if (!targetStop || targetStop.isUncut) return false;

        Na__StoreyCut__EnsureWholeBuildingVisible();

        // Already settled cleanly at this exact storey (e.g. Ground Front -> Ground Rear):
        // keep the live caps intact without restarting a cut glide.
        const alreadySettledHere = Na__StoreyCut__Open
            && !Na__StoreyCut__Closing
            && !Na__StoreyCut__Dragging
            && Na__StoreyCut__AnimHandle === null
            && Na__StoreyCut__ActiveIndex === targetIndex
            && Na__SectionCut__GetActivePlaneId() === Na__StoreyCut__PLANE_ID;

        if (alreadySettledHere) {
            Na__StoreyCut__FlashWake(Na__StoreyCut__WAKE_HOLD_MS);
            return true;
        }

        const wasOpen = Na__StoreyCut__Open && !Na__StoreyCut__Closing;
        Na__StoreyCut__CancelMotion();
        Na__StoreyCut__Closing = false;
        Na__StoreyCut__Open    = true;

        if (!wasOpen) {
            const topIndex = Na__StoreyCut__Stops.length - 1;
            Na__StoreyCut__ActiveIndex = topIndex;
            Na__StoreyCut__TargetIndex = targetIndex;
            Na__StoreyCut__Fraction    = Na__StoreyCut__Stops[topIndex].fraction;
            Na__StoreyCut__HeightMm    = Na__StoreyCut__Stops[topIndex].cutHeightMm;
        }

        Na__StoreyCut__Layout();

        if (instant) {
            Na__StoreyCut__SettleAtStop(targetIndex);
            Na__StoreyCut__FlashWake(Na__StoreyCut__REVEAL_WAKE_HOLD_MS);
            return true;
        }

        Na__StoreyCut__PaintPosition();
        Na__StoreyCut__Announce();
        Na__StoreyCut__FlashWake(Na__StoreyCut__REVEAL_WAKE_HOLD_MS);

        const durationMs = Number.isFinite(opts.durationMs) ? opts.durationMs : Na__StoreyCut__SCENE_ANIM_MS;
        Na__StoreyCut__AnimateToStop(targetIndex, durationMs);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read Current Slider State (For UI Inspection and Testing)
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__GetState() {
        const activeStop = (Na__StoreyCut__ActiveIndex >= 0 && Na__StoreyCut__Stops[Na__StoreyCut__ActiveIndex])
            ? Na__StoreyCut__Stops[Na__StoreyCut__ActiveIndex]
            : null;

        return {
            open        : Na__StoreyCut__Open,
            closing     : Na__StoreyCut__Closing,
            available   : Na__StoreyCut__Stops.length >= 2,
            buttonShown : Boolean(Na__StoreyCut__Button && Na__StoreyCut__Button.style.display !== 'none'),
            awake       : Boolean(Na__StoreyCut__Panel && Na__StoreyCut__Panel.classList.contains(Na__StoreyCut__WAKE_CLASS)),
            fraction    : Na__StoreyCut__Fraction,
            heightMm    : Na__StoreyCut__HeightMm,
            activeIndex : Na__StoreyCut__ActiveIndex,
            activeStop  : activeStop ? Object.assign({}, activeStop) : null,
            stops       : Na__StoreyCut__Stops.map((s) => Object.assign({}, s)),
            cutting     : Na__SectionCut__GetActivePlaneId() === Na__StoreyCut__PLANE_ID
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize the 3D Storey Cut Slider
    // ------------------------------------------------------------
    function Na__StoreyCutSlider__Initialize(context) {
        if (Na__StoreyCut__Initialized) return true;
        if (!context || !context.modelRoot) {
            console.warn('[TrueVision3D] Storey cut slider init skipped - no modelRoot supplied.');
            return false;
        }

        Na__StoreyCut__Context     = {
            modelRoot : context.modelRoot,
            canvas    : context.canvas || document.getElementById('renderCanvas')
        };
        Na__StoreyCut__Initialized = true;

        Na__StoreyCut__BuildDom();

        // Check if the canvas is already visible (late init safety).
        const canvas = Na__StoreyCut__Context.canvas;
        if (canvas && canvas.classList.contains('canvas-visible')) {
            Na__StoreyCut__SceneShown = true;
        }

        // REFRESH TRIGGERS | Model load, floor plan edits, Scene Sync, storey renames
        window.addEventListener(Na__StoreyCut__SCENE_READY_EVENT, () => {
            Na__StoreyCut__SceneShown = true;
            Na__StoreyCutSlider__Refresh();
        });
        window.addEventListener(Na__StoreyCut__MODEL_COMPLETE_EVENT, () => {
            Na__StoreyCut__SceneShown = true;
            Na__StoreyCutSlider__Refresh();
        });
        window.addEventListener(Na__DrawData__CHANGED_EVENT, () => { Na__StoreyCutSlider__Refresh(); });
        window.addEventListener(Na__FpData__STOREY_CHANGED_EVENT, () => { Na__StoreyCutSlider__Refresh(); });
        window.addEventListener(Na__StoreyCut__SCENESYNC_EVENT, () => { Na__StoreyCutSlider__Refresh(); });
        window.addEventListener(Na__StoreyCut__DRAFT_CHANGED_EVENT, () => { Na__StoreyCutSlider__Refresh(); });
        window.addEventListener(Na__StoreyCut__MODEL_GROUP_EVENT, () => { Na__StoreyCutSlider__Refresh(); });

        // STAND DOWN | 2D Floor Plan, 2D Elevation, Layout Editor and Reset View
        const standDown = () => {
            if (Na__StoreyCut__Open || Na__StoreyCut__Closing) {
                Na__StoreyCutSlider__Exit({ immediate : true });
            }
        };

        window.addEventListener(Na__DrawView__CHANGED_EVENT, (event) => {
            if (event.detail && event.detail.isActive) standDown();
        });
        window.addEventListener(Na__StoreyCut__FLOORPLAN_MODE_EVENT, (event) => {
            const state = event.detail && event.detail.state;
            if (state && state !== 'idle') standDown();
        });
        window.addEventListener(Na__StoreyCut__ELEVATION_MODE_EVENT, (event) => {
            const state = event.detail && event.detail.state;
            if (state && state !== 'idle') standDown();
        });
        window.addEventListener(Na__StoreyCut__LE_MODE_EVENT, (event) => {
            Na__StoreyCut__LayoutActive = Boolean(event.detail && event.detail.isActive);
            if (Na__StoreyCut__LayoutActive) standDown();
            else if (Na__StoreyCut__Open) Na__StoreyCut__Layout();
        });
        window.addEventListener(Na__StoreyCut__RESET_VIEW_EVENT, () => {
            standDown();
        });

        // LAYOUT WATCHERS | Follow viewport resize, tab strip and carousel
        Na__ViewportSize__Watch(() => {
            if (Na__StoreyCut__Open) Na__StoreyCut__Layout();
        });
        window.addEventListener('resize', () => {
            if (Na__StoreyCut__Open) Na__StoreyCut__Layout();
        });
        window.addEventListener('na-presentation-mode-scenes-loaded', () => {
            if (Na__StoreyCut__Open) window.requestAnimationFrame(Na__StoreyCut__Layout);
        });

        Na__StoreyCutSlider__Refresh();
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Storey Cut Slider API
    // ------------------------------------------------------------
    export {
        Na__StoreyCut__PLANE_ID,
        Na__StoreyCut__SCENE_KEY,
        Na__StoreyCut__CHANGED_EVENT,
        Na__StoreyCutSlider__Initialize,
        Na__StoreyCutSlider__Enter,
        Na__StoreyCutSlider__Exit,
        Na__StoreyCutSlider__Toggle,
        Na__StoreyCutSlider__GoToStop,
        Na__StoreyCutSlider__SetFraction,
        Na__StoreyCutSlider__Refresh,
        Na__StoreyCutSlider__GetState,
        Na__StoreyCutSlider__BuildBindingForStop,
        Na__StoreyCutSlider__CaptureSceneState,
        Na__StoreyCutSlider__ApplySceneState
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
