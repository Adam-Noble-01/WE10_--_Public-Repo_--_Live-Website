// =============================================================================
// PROJECTVISION - PWA HANDLER (IOS SAFARI - IPHONE AND IPAD)
// =============================================================================
//
// FILE       : ProjectVision__Pwa__Handler__IosSafari__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__Handler__IosSafari
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Walk iPhone and iPad clients through Add to Home Screen
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - Apple does not implement beforeinstallprompt, so installing on iOS is a
//   manual trip through the Safari Share menu. This handler renders the
//   Noble Architecture instruction card that talks the client through it.
// - The Share button sits in a different place on each device, so the copy is
//   device aware:
//       iPhone -> Share button at the BOTTOM of the screen
//       iPad   -> Share button at the TOP of the toolbar
//   Getting this wrong is the single most common reason a client gives up, so
//   it is worth the branch.
// - WHAT THE ICON OPENS IS DECIDED BY THE MANIFEST, NOT BY THE PAGE. Safari
//   launches the manifest's start_url, and only bookmarks the page the client
//   is standing on when there is no manifest at all. The per-project start_url
//   is the manifest builder's job; this handler only gives the directions.
//   See the SAFARI note in ProjectVision__Pwa__Manifest__Builder__.js before
//   changing anything about how the manifest reaches the page.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - Copied from TrueVision3D's TrueVision__Pwa__Handler__IosSafari__.js (version 1.0.1)
//   for the per-project Project Vision app; the words describe the project,
//   not the model, and drop "loads faster" (the hub caches nothing).
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Active Platform Context
    // ------------------------------------------------------------
    let ProjectVision__Pwa__Handler__IosSafari__PlatformIdContext   = '';                                                           // <-- Active platform identifier
    let ProjectVision__Pwa__Handler__IosSafari__SuppressShow        = false;                                                        // <-- Suppress flag set by the controller
    let ProjectVision__Pwa__Handler__IosSafari__IsIpadDevice        = false;                                                        // <-- Cached iPad flag
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Prompt Configuration
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosSafari__BuildPromptConfig() {
        const urlHelper     = window.ProjectVision__Pwa__Url || null;                                                               // <-- Absolute URL helper
        const contextData   = window.ProjectVision__Pwa__ProjectContext.get();                                                      // <-- Project descriptor
        const iconUrl       = urlHelper ? urlHelper.getIconUrls().icon192 : null;                                                   // <-- 192px app icon

        const isIpad        = ProjectVision__Pwa__Handler__IosSafari__IsIpadDevice;                                                 // <-- Device branch
        const deviceLabel   = isIpad ? 'iPad' : 'iPhone';                                                                           // <-- Used in the copy
        const shareStepText = isIpad
            ? 'Tap the Share button (the square with an arrow pointing up) at the top right of the Safari toolbar.'
            : 'Tap the Share button (the square with an arrow pointing up) at the bottom of the screen. On newer iPhones, tap "..." first, then "Share".';

        const leadText      = contextData.displayName
            ? `Keep ${contextData.displayName} one tap away.`                                                                        // <-- Project specific lead
            : 'Keep Project Vision one tap away.';                                                                                   // <-- Generic lead

        return {
            variant                 : 'card',                                                                                       // <-- Centred instruction card
            iconUrl                 : iconUrl,
            iconAltText             : contextData.appName,
            title                   : 'Add to Home Screen',
            lead                    : leadText,
            body                    : `Adding this to your ${deviceLabel} Home Screen gives you an icon that opens your `
                                    + 'project full screen - the drawings, documents, 3D model and presentation board - '
                                    + 'with no browser bars in the way.',
            stepsTitle              : `From Safari on your ${deviceLabel}`,
            steps                   : [
                shareStepText,
                'Scroll down the share list and tap "Add to Home Screen".',
                'Tap "Add". The icon appears on your Home Screen straight away.'
            ],
            primaryActionLabel      : null,                                                                                         // <-- Apple exposes no programmatic trigger
            secondaryActionLabel    : 'Got It',
            onPrimary               : null,
            onDismiss               : ProjectVision__Pwa__Handler__IosSafari__OnDismiss
        };
    }
    // ---------------------------------------------------------------


    // SUB FUNCTION | Handle the User Dismissing the Card
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosSafari__OnDismiss() {
        if (window.ProjectVision__Pwa__SessionState) {
            window.ProjectVision__Pwa__SessionState.recordDismissal(ProjectVision__Pwa__Handler__IosSafari__PlatformIdContext);     // <-- Advance the snooze ladder
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Activate the Handler for a Platform Descriptor
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosSafari__Activate(platformDescriptor) {
        ProjectVision__Pwa__Handler__IosSafari__PlatformIdContext = (platformDescriptor && platformDescriptor.platformId) || 'ios-safari';
        ProjectVision__Pwa__Handler__IosSafari__IsIpadDevice      = Boolean(platformDescriptor && platformDescriptor.isIpadDevice); // <-- Cache the iPad flag
    }
    // ---------------------------------------------------------------


    // FUNCTION | Request the Card Be Displayed
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosSafari__RequestShow() {
        if (ProjectVision__Pwa__Handler__IosSafari__SuppressShow) return;                                                           // <-- Suppressed by the controller
        if (!window.ProjectVision__Pwa__PromptUi) return;                                                                           // <-- Prompt UI not loaded yet

        if (window.ProjectVision__Pwa__SessionState
            && window.ProjectVision__Pwa__SessionState.isSuppressed(ProjectVision__Pwa__Handler__IosSafari__PlatformIdContext)) {
            return;                                                                                                                 // <-- Snooze still running for this project
        }

        window.ProjectVision__Pwa__PromptUi.show(ProjectVision__Pwa__Handler__IosSafari__BuildPromptConfig());                      // <-- Render the instruction card
    }
    // ---------------------------------------------------------------


    // FUNCTION | Set the Suppress Flag (e.g. already running standalone)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosSafari__SetSuppressed(shouldSuppress) {
        ProjectVision__Pwa__Handler__IosSafari__SuppressShow = Boolean(shouldSuppress);                                             // <-- Update the suppress flag
        if (ProjectVision__Pwa__Handler__IosSafari__SuppressShow && window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.hide();                                                                             // <-- Hide if currently showing
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure
// -----------------------------------------------------------------------------

    if (typeof window !== 'undefined') {
        window.ProjectVision__Pwa__Handler__IosSafari = {                                                                           // <-- Expose the handler API
            activate        : ProjectVision__Pwa__Handler__IosSafari__Activate,
            requestShow     : ProjectVision__Pwa__Handler__IosSafari__RequestShow,
            setSuppressed   : ProjectVision__Pwa__Handler__IosSafari__SetSuppressed
        };
    }

// endregion -------------------------------------------------------------------

})();
