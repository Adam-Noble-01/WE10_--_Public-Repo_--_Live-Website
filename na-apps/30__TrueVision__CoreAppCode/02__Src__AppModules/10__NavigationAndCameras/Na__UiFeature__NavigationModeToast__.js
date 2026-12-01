// =============================================================================
// TRUEVISION3D - NAVIGATION MODE CONFIRMATION BANNER
// =============================================================================
//
// FILE       : Na__UiFeature__NavigationModeToast__.js
// NAMESPACE  : Na__UiFeature
// MODULE     : Navigation Mode Confirmation Banner
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Secondary on-screen visual pill confirming active navigation mode
//              ("You are now in Walk mode" / Fly / Orbit) with a concise hint
// CREATED    : 30-Nov-2026
//
// DESCRIPTION:
// - Builds a lightweight non-blocking confirmation pill (#naNavModeToast) on
//   first use so users receive clear visual feedback whenever they switch
//   navigation mode via toolbar click, keyboard shortcut, or scene arrival.
// - Displays the mode's matching icon, a clear confirmation line ("You are now
//   in Orbit mode" / Walk / Fly), and a short device-aware control hint.
// - Positioned clear of both the floating navigation toolbar and the bottom
//   Presentation Mode scene carousel, with pointer-events disabled so it never
//   blocks model interaction.
// - Suppresses display while any 2D drawing holds the viewport.
//
// INTEGRATION:
// - Called automatically by Na__NavToolbar__SetActiveMode in
//   Na__UiFeature__NavigationToolbar__Controls.js when mode changes after boot.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 0.0.2 (v2.190.7)
// - The hints say what the controls really do. Walk and Fly look by DRAGGING
//   (the default since 14-Aug-2026), not "Click view to look"; on a touch screen
//   one finger moves and two fingers look (Na__Navmode__*__TouchScreenControls),
//   not "Left side drag ... Right side drag". Checked with a real mouse and real
//   touch in the sandbox (TV05). Fly's pinch is not offered: a real pinch moved
//   the camera 0 mm (its input is scaled by 0.02 x 0.004 per touch move).
// - Touch or mouse is the device decision the navigation controls were built
//   from (Index.html marks <html data-na-controls="touch|mouse">), so the hint
//   always describes the controls a person has; the pointer media query is only
//   the fallback where the mark is missing.
//
// 30-Nov-2026 - Version 0.0.1
// - Initial release of the navigation mode confirmation pill.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Timing and Element IDs
    // ------------------------------------------------------------
    const Na__NavModeToast__CONTAINER_ID = 'naNavModeToast';
    const Na__NavModeToast__VISIBLE_CLS  = 'na-nav-mode-toast--visible';
    const Na__NavModeToast__HOLD_MS      = 2400;
    const Na__NavModeToast__ICON_BASE    = '01__AppAssets__TrueVision/UiIcons__MenuIcons__NavigationMenu/';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Per-Mode Copy and Icons
    // ------------------------------------------------------------
    const Na__NavModeToast__MODES = {
        orbit : {
            title       : 'You are now in Orbit mode',
            icon        : `${Na__NavModeToast__ICON_BASE}Icon__NavigationMenu__OrbitMode__.svg`,
            desktopHint : 'Left-drag to rotate  \u00b7  Right-drag to pan  \u00b7  Scroll to zoom',
            touchHint   : '1 finger to rotate  \u00b7  2 fingers to pan  \u00b7  Pinch to zoom'
        },
        walk : {
            title       : 'You are now in Walk mode',
            icon        : `${Na__NavModeToast__ICON_BASE}Icon__NavigationMenu__WalkMode__.svg`,
            desktopHint : 'W A S D or Arrows to walk  \u00b7  Drag to look around',
            touchHint   : '1 finger to walk  \u00b7  2 fingers to look around'
        },
        fly : {
            title       : 'You are now in Fly mode',
            icon        : `${Na__NavModeToast__ICON_BASE}Icon__NavigationMenu__FlyMode__.svg`,
            desktopHint : 'W A S D to fly  \u00b7  Q and E down or up  \u00b7  Drag to look',
            touchHint   : '1 finger to fly  \u00b7  2 fingers to look'
        }
    };
    // ------------------------------------------------------------

    // MODULE VARIABLES | DOM References and Timer Handle
    // ------------------------------------------------------------
    let Na__NavModeToast__ContainerEl = null;
    let Na__NavModeToast__IconEl      = null;
    let Na__NavModeToast__TitleEl     = null;
    let Na__NavModeToast__HintEl      = null;
    let Na__NavModeToast__HideTimer   = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | DOM Construction and Device Hint Selection
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Detect Touch-Primary Input Device
    // ------------------------------------------------------------
    // The controls running decide: Index.html marks <html data-na-controls>
    // with the device decision the navigation controls were built from. The
    // pointer media query is the fallback where nothing has marked it.
    // ------------------------------------------------------------
    function Na__NavModeToast__IsTouchPrimary() {
        const root     = (typeof document !== 'undefined') ? document.documentElement : null;
        const controls = (root && typeof root.getAttribute === 'function') ? root.getAttribute('data-na-controls') : null;
        if (controls === 'touch') return true;
        if (controls === 'mouse') return false;

        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return false;
        }
        const coarse = window.matchMedia('(pointer: coarse)').matches;
        const fine   = window.matchMedia('(pointer: fine)').matches;
        return coarse && !fine;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Lazily Create Confirmation Pill in Document Body
    // ------------------------------------------------------------
    function Na__NavModeToast__EnsureElement() {
        if (Na__NavModeToast__ContainerEl) return Na__NavModeToast__ContainerEl;
        if (typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') {
            return null;
        }

        const existing = document.getElementById(Na__NavModeToast__CONTAINER_ID);
        if (existing) {
            Na__NavModeToast__ContainerEl = existing;
            Na__NavModeToast__IconEl      = existing.querySelector('.na-nav-mode-toast__icon');
            Na__NavModeToast__TitleEl     = existing.querySelector('.na-nav-mode-toast__title');
            Na__NavModeToast__HintEl      = existing.querySelector('.na-nav-mode-toast__hint');
            return existing;
        }

        const container = document.createElement('div');
        container.id        = Na__NavModeToast__CONTAINER_ID;
        container.className = 'na-nav-mode-toast';
        container.setAttribute('role', 'status');
        container.setAttribute('aria-live', 'polite');
        container.setAttribute('aria-atomic', 'true');

        const badge = document.createElement('div');
        badge.className = 'na-nav-mode-toast__badge';

        const icon = document.createElement('img');
        icon.className = 'na-nav-mode-toast__icon';
        icon.alt       = '';
        badge.appendChild(icon);

        const body = document.createElement('div');
        body.className = 'na-nav-mode-toast__body';

        const title = document.createElement('div');
        title.className = 'na-nav-mode-toast__title';

        const hint = document.createElement('div');
        hint.className = 'na-nav-mode-toast__hint';

        body.appendChild(title);
        body.appendChild(hint);

        container.appendChild(badge);
        container.appendChild(body);
        document.body.appendChild(container);

        Na__NavModeToast__ContainerEl = container;
        Na__NavModeToast__IconEl      = icon;
        Na__NavModeToast__TitleEl     = title;
        Na__NavModeToast__HintEl      = hint;

        return container;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Show / Hide API
// -----------------------------------------------------------------------------

    // FUNCTION | Show Confirmation Pill for the Given Navigation Mode
    // ------------------------------------------------------------
    function Na__NavModeToast__Show(mode) {
        const entry = Na__NavModeToast__MODES[mode];
        if (!entry) return;

        const container = Na__NavModeToast__EnsureElement();
        if (!container) return;

        // Do not display over 2D drawings when the navigation toolbar is withdrawn
        const navToolbar = document.getElementById('naNavToolbar');
        if (navToolbar && navToolbar.classList.contains('na-nav-toolbar--hidden')) {
            return;
        }

        if (Na__NavModeToast__IconEl)  Na__NavModeToast__IconEl.src          = entry.icon;
        if (Na__NavModeToast__TitleEl) Na__NavModeToast__TitleEl.textContent = entry.title;
        if (Na__NavModeToast__HintEl) {
            Na__NavModeToast__HintEl.textContent = Na__NavModeToast__IsTouchPrimary()
                ? entry.touchHint
                : entry.desktopHint;
        }

        container.dataset.mode = mode;
        container.classList.add(Na__NavModeToast__VISIBLE_CLS);

        if (Na__NavModeToast__HideTimer !== null) {
            clearTimeout(Na__NavModeToast__HideTimer);
        }

        Na__NavModeToast__HideTimer = setTimeout(() => {
            Na__NavModeToast__HideTimer = null;
            container.classList.remove(Na__NavModeToast__VISIBLE_CLS);
        }, Na__NavModeToast__HOLD_MS);
    }
    // ------------------------------------------------------------


    // FUNCTION | Immediately Dismiss Confirmation Pill
    // ------------------------------------------------------------
    function Na__NavModeToast__Hide() {
        if (Na__NavModeToast__HideTimer !== null) {
            clearTimeout(Na__NavModeToast__HideTimer);
            Na__NavModeToast__HideTimer = null;
        }
        if (Na__NavModeToast__ContainerEl) {
            Na__NavModeToast__ContainerEl.classList.remove(Na__NavModeToast__VISIBLE_CLS);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Navigation Mode Confirmation Pill API
    // ------------------------------------------------------------
    export {
        Na__NavModeToast__Show,
        Na__NavModeToast__Hide
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
