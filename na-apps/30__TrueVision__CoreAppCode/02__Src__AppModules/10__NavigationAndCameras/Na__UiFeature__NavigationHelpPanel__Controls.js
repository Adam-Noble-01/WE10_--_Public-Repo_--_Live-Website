// =============================================================================
// TRUEVISION3D - NAVIGATION HELP PANEL CONTROLS
// =============================================================================
//
// FILE       : Na__UiFeature__NavigationHelpPanel__Controls.js
// NAMESPACE  : Na__UiFeature
// MODULE     : Navigation Help Panel Controls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Floating help panel explaining how to navigate the 3D model
// CREATED    : 21-Jun-2026
//
// DESCRIPTION:
// - Manages the navigation help pop-up panel triggered by the Help button
//   on the floating navigation toolbar.
// - The panel markup lives in Index.html (#naNavHelpPanel) following the
//   established stable-element-ID pattern; this module owns its behaviour.
// - Closes via the close button, clicking the backdrop, or pressing Escape.
// - Walk and Fly instruction sections show only when those modes are enabled
//   for the current model (Navmode__EnabledModes).
// - The Interactive Features section shows only when the model has doors (the
//   door system's 'na-door-registry-changed', or <html data-na-door-count> when
//   the panel opens); its Walk and Fly rows only when one of those modes is on.
//
// INTEGRATION:
// - Call Na__UiFeature__InitializeNavigationHelpPanel() from Index.html.
// - Pass Na__UiFeature__OpenNavigationHelpPanel as the toolbar's openHelp
//   callback.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 01-Dec-2026 - Version 1.2.0 (v2.190.11)
// - Interactive Features shows for openable cupboards and drawers too
//   (fixtures: the door system's count includes them). Its door rows
//   ([data-na-nav-help-doors]) show only when the model has doors, and the
//   Cupboards and Drawers row ([data-na-nav-help-fixtures]) only when it has
//   fixtures (<html data-na-fixture-count>, the event's detail.fixtures). One
//   function decides every marked row from the three facts, so the Walk and
//   Fly rule and the door rule never undo each other.
//
// 30-Nov-2026 - Version 1.1.0 (v2.190.6)
// - Interactive Features: a section on opening and closing doors (hover or tap,
//   click in Orbit, double-click or double-tap in Walk and Fly, walking past,
//   the right-click menu), shown when the model has doors. Its Walk and Fly
//   rows ([data-na-nav-help-freemode]) follow the model's enabled modes.
//
// 21-Jun-2026 - Version 1.0.0
// - Ported from ValeVision3D as part of the navigation toolbar transplant.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Element IDs
    // ------------------------------------------------------------
    const Na__NavHelp__PanelId        = 'naNavHelpPanel';           // <-- Modal overlay container
    const Na__NavHelp__BackdropId     = 'naNavHelpBackdrop';        // <-- Click-outside-to-close backdrop
    const Na__NavHelp__CloseBtnId     = 'naNavHelpCloseBtn';        // <-- Close (X) button
    const Na__NavHelp__WalkSectionId  = 'naNavHelpWalkSection';     // <-- Walk instructions section
    const Na__NavHelp__FlySectionId   = 'naNavHelpFlySection';      // <-- Fly instructions section
    const Na__NavHelp__InteractiveSectionId = 'naNavHelpInteractiveSection';  // <-- Interactive Features (doors) section
    const Na__NavHelp__FreeModeRowSelector  = '[data-na-nav-help-freemode]';  // <-- Rows about Walk and Fly only
    const Na__NavHelp__MarkedRowSelector    = '[data-na-nav-help-freemode], [data-na-nav-help-doors], [data-na-nav-help-fixtures]';   // <-- v1.2.0: rows this module shows and hides
    // ------------------------------------------------------------

    // MODULE STATE | What the Marked Rows Depend On (v1.2.0)
    // ------------------------------------------------------------
    const Na__NavHelp__RowFacts = { freeMode : true, doors : 0, fixtures : 0 };   // <-- freeMode true until the project's modes are known, as before
    // ------------------------------------------------------------

    // MODULE CONSTANTS | CSS Classes
    // ------------------------------------------------------------
    const Na__NavHelp__OpenClass      = 'na-nav-help--open';        // <-- Visible state class
    const Na__NavHelp__CollapsedClass = 'na-nav-help__section--collapsed';  // <-- Folded section state
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Open and Close Behaviour
// -----------------------------------------------------------------------------

    // FUNCTION | Open the Navigation Help Panel
    // ------------------------------------------------------------
    function Na__UiFeature__OpenNavigationHelpPanel() {
        const panel = document.getElementById(Na__NavHelp__PanelId);
        if (!panel) return;
        Na__NavHelp__RevealInteractiveSection(Number(document.documentElement.dataset.naDoorCount || 0));  // <-- Doors counted before this panel was ready
        panel.classList.add(Na__NavHelp__OpenClass);                         // <-- Reveal modal overlay
        panel.setAttribute('aria-hidden', 'false');
    }
    // ------------------------------------------------------------


    // FUNCTION | Close the Navigation Help Panel
    // ------------------------------------------------------------
    function Na__UiFeature__CloseNavigationHelpPanel() {
        const panel = document.getElementById(Na__NavHelp__PanelId);
        if (!panel) return;
        panel.classList.remove(Na__NavHelp__OpenClass);                      // <-- Hide modal overlay
        panel.setAttribute('aria-hidden', 'true');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Help Panel Currently Open?
    // ------------------------------------------------------------
    function Na__NavHelp__IsOpen() {
        const panel = document.getElementById(Na__NavHelp__PanelId);
        return Boolean(panel && panel.classList.contains(Na__NavHelp__OpenClass));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Section Fold / Unfold
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Toggle One Section Between Open and Collapsed
    // ------------------------------------------------------------
    function Na__NavHelp__ToggleSection(sectionEl) {
        const isCollapsed = sectionEl.classList.contains(Na__NavHelp__CollapsedClass);
        const headerBtn   = sectionEl.querySelector('[data-nav-help-section]');

        sectionEl.classList.toggle(Na__NavHelp__CollapsedClass, !isCollapsed);         // <-- Flip collapsed state
        if (headerBtn) headerBtn.setAttribute('aria-expanded', isCollapsed ? 'true' : 'false');
    }
    // ------------------------------------------------------------


    // FUNCTION | Wire Click Handlers onto All Collapsible Section Headers
    // ------------------------------------------------------------
    function Na__NavHelp__InitializeSectionToggles() {
        const content = document.getElementById(Na__NavHelp__PanelId);
        if (!content) return;

        const headers = content.querySelectorAll('[data-nav-help-section]');
        headers.forEach((header) => {
            header.addEventListener('click', () => {
                const section = header.closest('.na-nav-help__section');    // <-- Get parent section element
                if (section) Na__NavHelp__ToggleSection(section);
            });
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mode Section Visibility
// -----------------------------------------------------------------------------

    // FUNCTION | Show or Hide Walk and Fly Instruction Sections
    // ------------------------------------------------------------
    function Na__NavHelp__RevealModeSections(walkEnabled, flyEnabled) {
        const walkSection = document.getElementById(Na__NavHelp__WalkSectionId);
        const flySection  = document.getElementById(Na__NavHelp__FlySectionId);

        if (walkSection) walkSection.style.display = walkEnabled ? '' : 'none';   // <-- Walk instructions only when relevant
        if (flySection)  flySection.style.display  = flyEnabled  ? '' : 'none';   // <-- Fly instructions only when relevant

        Na__NavHelp__RowFacts.freeMode = Boolean(walkEnabled || flyEnabled);        // <-- Double-click doors and walking past: Walk and Fly only
        Na__NavHelp__ApplyRowVisibility();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show Each Marked Row by the Facts It Depends On (v1.2.0)
    // ------------------------------------------------------------
    // A row may carry several marks (a Walk and Fly row about doors): it shows
    // only when every one of them holds. Unmarked rows are never touched.
    // ------------------------------------------------------------
    function Na__NavHelp__ApplyRowVisibility() {
        const facts = Na__NavHelp__RowFacts;
        const rows  = document.querySelectorAll(Na__NavHelp__MarkedRowSelector.split(',').map((part) => `#${Na__NavHelp__PanelId} ${part.trim()}`).join(', '));
        rows.forEach((row) => {
            let shown = true;
            if (row.hasAttribute('data-na-nav-help-freemode') && !facts.freeMode)    shown = false;
            if (row.hasAttribute('data-na-nav-help-doors')    && !(facts.doors > 0))    shown = false;
            if (row.hasAttribute('data-na-nav-help-fixtures') && !(facts.fixtures > 0)) shown = false;
            row.style.display = shown ? '' : 'none';
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Show the Interactive Features Section When the Model Has Doors or Fixtures
    // ------------------------------------------------------------
    // doorCount is every registered door AND fixture (the registry's count);
    // fixtureCount (v1.2.0) the fixtures among them, read from <html
    // data-na-fixture-count> when not given.
    // ------------------------------------------------------------
    function Na__NavHelp__RevealInteractiveSection(doorCount, fixtureCount) {
        const total    = Number.isFinite(doorCount) && doorCount > 0 ? doorCount : 0;
        const fixtures = Number.isFinite(fixtureCount) ? fixtureCount : Number(document.documentElement.dataset.naFixtureCount || 0);
        Na__NavHelp__RowFacts.fixtures = Number.isFinite(fixtures) && fixtures > 0 ? fixtures : 0;
        Na__NavHelp__RowFacts.doors    = Math.max(0, total - Na__NavHelp__RowFacts.fixtures);

        const section = document.getElementById(Na__NavHelp__InteractiveSectionId);
        if (section) section.style.display = total > 0 ? '' : 'none';
        Na__NavHelp__ApplyRowVisibility();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Navigation Help Panel
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeNavigationHelpPanel() {
        const closeBtn = document.getElementById(Na__NavHelp__CloseBtnId);
        const backdrop = document.getElementById(Na__NavHelp__BackdropId);

        if (closeBtn) closeBtn.addEventListener('click', Na__UiFeature__CloseNavigationHelpPanel);   // <-- Close (X) button
        if (backdrop) backdrop.addEventListener('click', Na__UiFeature__CloseNavigationHelpPanel);   // <-- Click outside to close

        Na__NavHelp__InitializeSectionToggles();                                     // <-- Wire fold/unfold on all section headers

        // CLOSE ON ESCAPE KEY (only while open)
        window.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && Na__NavHelp__IsOpen()) {
                Na__UiFeature__CloseNavigationHelpPanel();
            }
        });

        // SHOW WALK/FLY SECTIONS ONCE PROJECT MODES ARE KNOWN (async load)
        window.addEventListener('na-navigation-modes-loaded', (event) => {
            const modes = event.detail && event.detail.enabledModes;
            if (!modes) return;
            Na__NavHelp__RevealModeSections(
                Boolean(modes.Navmode__EnabledModes__Walk),                  // <-- Walk enabled for this model
                Boolean(modes.Navmode__EnabledModes__Fly)                    // <-- Fly enabled for this model
            );
        }, { once: true });

        // SHOW INTERACTIVE FEATURES WHEN THE MODEL HAS DOORS OR FIXTURES (every scan: a design phase may have none)
        window.addEventListener('na-door-registry-changed', (event) => {
            const count    = event.detail && Number(event.detail.count);
            const fixtures = event.detail && Number(event.detail.fixtures);
            Na__NavHelp__RevealInteractiveSection(Number.isFinite(count) ? count : 0, Number.isFinite(fixtures) ? fixtures : undefined);
        });
        Na__NavHelp__RevealInteractiveSection(Number(document.documentElement.dataset.naDoorCount || 0));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Navigation Help Panel API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeNavigationHelpPanel,
        Na__UiFeature__OpenNavigationHelpPanel,
        Na__UiFeature__CloseNavigationHelpPanel
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
