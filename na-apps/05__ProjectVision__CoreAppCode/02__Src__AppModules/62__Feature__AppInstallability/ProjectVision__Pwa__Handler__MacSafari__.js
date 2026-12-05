// =============================================================================
// PROJECTVISION - PWA HANDLER (MACOS SAFARI)
// =============================================================================
//
// FILE       : ProjectVision__Pwa__Handler__MacSafari__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__Handler__MacSafari
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Surface Add to Dock instructions for macOS Safari clients
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - Safari 17 and later on macOS installs web apps through File > Add to Dock.
//   There is no programmatic API, so this handler renders the Noble
//   Architecture instruction card with a clear three step explanation.
// - Safari on macOS installs the page the client is standing on, so following
//   these steps from a project link produces a Dock icon for that project.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - Copied from TrueVision3D's TrueVision__Pwa__Handler__MacSafari__.js (version 1.0.0)
//   for the per-project Project Vision app; the words describe the project,
//   and say Add to Dock needs macOS Sonoma (Safari 17) or later.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Active Platform Context
    // ------------------------------------------------------------
    let ProjectVision__Pwa__Handler__MacSafari__PlatformIdContext   = '';                                                           // <-- Active platform identifier
    let ProjectVision__Pwa__Handler__MacSafari__SuppressShow        = false;                                                        // <-- Suppress flag set by the controller
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Prompt Configuration
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__MacSafari__BuildPromptConfig() {
        const urlHelper     = window.ProjectVision__Pwa__Url || null;                                                               // <-- Absolute URL helper
        const contextData   = window.ProjectVision__Pwa__ProjectContext.get();                                                      // <-- Project descriptor
        const iconUrl       = urlHelper ? urlHelper.getIconUrls().icon192 : null;                                                   // <-- 192px app icon

        const leadText      = contextData.displayName
            ? `Keep ${contextData.displayName} in your Dock.`                                                                        // <-- Project specific lead
            : 'Keep Project Vision in your Dock.';                                                                                   // <-- Generic lead

        return {
            variant                 : 'card',                                                                                       // <-- Centred instruction card
            iconUrl                 : iconUrl,
            iconAltText             : contextData.appName,
            title                   : 'Add to Your Dock',
            lead                    : leadText,
            body                    : 'Safari can add this to your Dock as its own app window - no tabs, no address bar - '
                                    + 'that opens this project every time. Add to Dock needs macOS Sonoma or later; on an '
                                    + 'older Mac, open this link in Chrome or Edge to install it.',
            stepsTitle              : 'From the Safari menu bar',
            steps                   : [
                'Click "File" in the menu bar at the top of the screen.',
                'Choose "Add to Dock..." from the menu.',
                'Click "Add". The icon appears in your Dock straight away.'
            ],
            primaryActionLabel      : null,                                                                                         // <-- Apple exposes no programmatic trigger
            secondaryActionLabel    : 'Got It',
            onPrimary               : null,
            onDismiss               : ProjectVision__Pwa__Handler__MacSafari__OnDismiss
        };
    }
    // ---------------------------------------------------------------


    // SUB FUNCTION | Handle the User Dismissing the Card
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__MacSafari__OnDismiss() {
        if (window.ProjectVision__Pwa__SessionState) {
            window.ProjectVision__Pwa__SessionState.recordDismissal(ProjectVision__Pwa__Handler__MacSafari__PlatformIdContext);     // <-- Advance the snooze ladder
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Activate the Handler for a Platform Descriptor
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__MacSafari__Activate(platformDescriptor) {
        ProjectVision__Pwa__Handler__MacSafari__PlatformIdContext = (platformDescriptor && platformDescriptor.platformId) || 'mac-safari';
    }
    // ---------------------------------------------------------------


    // FUNCTION | Request the Card Be Displayed
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__MacSafari__RequestShow() {
        if (ProjectVision__Pwa__Handler__MacSafari__SuppressShow) return;                                                           // <-- Suppressed by the controller
        if (!window.ProjectVision__Pwa__PromptUi) return;                                                                           // <-- Prompt UI not loaded yet

        if (window.ProjectVision__Pwa__SessionState
            && window.ProjectVision__Pwa__SessionState.isSuppressed(ProjectVision__Pwa__Handler__MacSafari__PlatformIdContext)) {
            return;                                                                                                                 // <-- Snooze still running for this project
        }

        window.ProjectVision__Pwa__PromptUi.show(ProjectVision__Pwa__Handler__MacSafari__BuildPromptConfig());                      // <-- Render the instruction card
    }
    // ---------------------------------------------------------------


    // FUNCTION | Set the Suppress Flag (e.g. already running standalone)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__MacSafari__SetSuppressed(shouldSuppress) {
        ProjectVision__Pwa__Handler__MacSafari__SuppressShow = Boolean(shouldSuppress);                                             // <-- Update the suppress flag
        if (ProjectVision__Pwa__Handler__MacSafari__SuppressShow && window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.hide();                                                                             // <-- Hide if currently showing
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure
// -----------------------------------------------------------------------------

    if (typeof window !== 'undefined') {
        window.ProjectVision__Pwa__Handler__MacSafari = {                                                                           // <-- Expose the handler API
            activate        : ProjectVision__Pwa__Handler__MacSafari__Activate,
            requestShow     : ProjectVision__Pwa__Handler__MacSafari__RequestShow,
            setSuppressed   : ProjectVision__Pwa__Handler__MacSafari__SetSuppressed
        };
    }

// endregion -------------------------------------------------------------------

})();
