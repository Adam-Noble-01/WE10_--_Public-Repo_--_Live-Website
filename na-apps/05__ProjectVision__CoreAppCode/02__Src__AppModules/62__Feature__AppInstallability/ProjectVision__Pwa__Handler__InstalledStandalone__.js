// =============================================================================
// PROJECTVISION - PWA HANDLER (ALREADY INSTALLED, RUNNING STANDALONE)
// =============================================================================
//
// FILE       : ProjectVision__Pwa__Handler__InstalledStandalone__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__Handler__InstalledStandalone
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Handler used when the hub is already running inside an app
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - Keeps every offer hidden while the hub runs inside an installed app, so
//   the controller can treat every platform the same way.
// - IT RECORDS NOTHING. Running inside an app window does not prove it is this
//   project's app: the hub opened from an older TrueVision icon (outside that
//   icon's scope) runs in a standalone window too. Recording "installed" there
//   would silence the real offer in the browser for good. A real install is
//   recorded where it is certain: Chromium's appinstalled event, and the
//   moment a browser tab becomes the app window (the controller's watch).
// - TrueVision's handler also carries a notice for Safari icons that lost
//   their project (a fault fixed on 19-Sep-2026). The hub never had that
//   fault, and opens its own "No Project Selected" page without a project, so
//   the notice is not carried over.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - From TrueVision3D's TrueVision__Pwa__Handler__InstalledStandalone__.js
//   (version 1.1.0): stays quiet, records nothing, no lost-project notice.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Activate the Handler (Hide Any Prompt)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__InstalledStandalone__Activate() {
        if (window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.hide();                                                                             // <-- Tear down any visible prompt
        }
    }
    // ---------------------------------------------------------------


    // FUNCTION | Request Display (Stays Hidden)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__InstalledStandalone__RequestShow() {
        if (window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.hide();                                                                             // <-- Always keep the prompt hidden
        }
    }
    // ---------------------------------------------------------------


    // FUNCTION | Set the Suppress Flag (Stays Hidden)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__InstalledStandalone__SetSuppressed() {
        if (window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.hide();                                                                             // <-- Hide unconditionally
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure
// -----------------------------------------------------------------------------

    if (typeof window !== 'undefined') {
        window.ProjectVision__Pwa__Handler__InstalledStandalone = {                                                                 // <-- Expose the handler API
            activate        : ProjectVision__Pwa__Handler__InstalledStandalone__Activate,
            requestShow     : ProjectVision__Pwa__Handler__InstalledStandalone__RequestShow,
            setSuppressed   : ProjectVision__Pwa__Handler__InstalledStandalone__SetSuppressed
        };
    }

// endregion -------------------------------------------------------------------

})();
