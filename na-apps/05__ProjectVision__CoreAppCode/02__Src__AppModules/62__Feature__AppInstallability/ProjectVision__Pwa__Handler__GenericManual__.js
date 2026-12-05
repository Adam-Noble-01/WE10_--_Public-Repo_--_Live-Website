// =============================================================================
// PROJECTVISION - PWA HANDLER (GENERIC MANUAL INSTALL)
// =============================================================================
//
// FILE       : ProjectVision__Pwa__Handler__GenericManual__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__Handler__GenericManual
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Catch-all install instructions where no native route exists
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - Covers the gaps the platform-specific handlers leave behind:
//     * Firefox on Android, which installs from its own menu
//     * Chromium where beforeinstallprompt never arrived (already installed,
//       criteria not yet met, or the client tapped the hub's "Install this
//       app" before the browser was ready)
//     * Anything the platform detector could not classify
// - Without this, a client on one of those browsers who taps "Install this
//   app" would get silence, which reads as a broken button. Explaining the
//   route is far better than nothing.
// - Firefox on desktop has no route for this app: on Mac and Linux it cannot
//   install web apps at all, and the taskbar pinning Firefox 143 brought to
//   Windows is reported to open a site's front page rather than the page that
//   was pinned. Clients are pointed at Chrome or Edge rather than being sent
//   on a hunt through a menu.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - Copied from TrueVision3D's TrueVision__Pwa__Handler__GenericManual__.js (version 1.0.0)
//   for the per-project Project Vision app; the iOS steps use the browser's
//   own Share menu (iOS 16.4 and later), and the Firefox note no longer says
//   Firefox cannot install web apps anywhere.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Active Platform Context
    // ------------------------------------------------------------
    let ProjectVision__Pwa__Handler__GenericManual__PlatformIdContext   = '';                                                       // <-- Active platform identifier
    let ProjectVision__Pwa__Handler__GenericManual__Descriptor          = null;                                                     // <-- Cached platform descriptor
    let ProjectVision__Pwa__Handler__GenericManual__SuppressShow        = false;                                                    // <-- Suppress flag set by the controller
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Choose the Right Instructions for This Browser
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__GenericManual__BuildInstructions() {
        const descriptor    = ProjectVision__Pwa__Handler__GenericManual__Descriptor || {};                                         // <-- Cached descriptor
        const platformIds   = (window.ProjectVision__Pwa__PlatformDetector || {}).PlatformIds || {};                                // <-- Token map
        const platformId    = ProjectVision__Pwa__Handler__GenericManual__PlatformIdContext;                                        // <-- Active platform

        if (platformId === platformIds.FirefoxAndroid) {
            return {
                stepsTitle  : 'From the Firefox menu',
                steps       : [
                    'Tap the menu button (three dots) in the Firefox toolbar.',
                    'Choose "Add to Home screen" or "Install".',
                    'Confirm. The icon appears on your Home Screen.'
                ],
                closing     : null
            };
        }

        if (platformId === platformIds.FirefoxDesktop) {
            return {
                stepsTitle  : 'A note on Firefox',
                steps       : [
                    'Firefox cannot install Project Vision as an app.',
                    'Open this same link in Chrome or Edge, or in Safari on a Mac.',
                    'The install offer appears there instead.'
                ],
                closing     : 'Everything still works in Firefox; it just cannot add the app icon.'
            };
        }

        if (platformId === platformIds.ChromiumAndroid) {
            if (descriptor.browserEngineLabel === 'samsung') {
                return {
                    stepsTitle  : 'From Samsung Internet',
                    steps       : [
                        'Tap the menu button (three lines) in the Samsung Internet toolbar.',
                        'Choose "Add page to", then "Home screen".',
                        'Tap "Install" or "Add". The icon appears on your Home Screen.'
                    ],
                    closing     : null
                };
            }
            return {
                stepsTitle  : 'From the browser menu',
                steps       : [
                    'Tap the menu button (three dots) in the browser toolbar.',
                    'Choose "Add to Home screen" or "Install app".',
                    'Confirm. The icon appears on your Home Screen.'
                ],
                closing     : null
            };
        }

        if (descriptor.isAnyIosDevice) {
            return {
                stepsTitle  : 'From the Share menu',
                steps       : [
                    'Tap the Share button - the square with an arrow pointing up.',
                    'Choose "Add to Home Screen". If it is not in the list, open this page in Safari.',
                    'Tap "Add". The icon appears on your Home Screen.'
                ],
                closing     : null
            };
        }

        return {                                                                                                                    // <-- Chromium desktop and anything unclassified
            stepsTitle      : 'From the browser menu',
            steps           : [
                'Look for the install icon at the right-hand end of the address bar.',
                'If it is not there, open the browser menu (three dots) and look for "Install" or "Apps".',
                'Confirm. The app opens in its own window from then on.'
            ],
            closing         : null
        };
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Build the Prompt Configuration
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__GenericManual__BuildPromptConfig() {
        const urlHelper     = window.ProjectVision__Pwa__Url || null;                                                               // <-- Absolute URL helper
        const contextData   = window.ProjectVision__Pwa__ProjectContext.get();                                                      // <-- Project descriptor
        const iconUrl       = urlHelper ? urlHelper.getIconUrls().icon192 : null;                                                   // <-- 192px app icon
        const instructions  = ProjectVision__Pwa__Handler__GenericManual__BuildInstructions();                                       // <-- Browser specific steps

        const leadText      = contextData.displayName
            ? `Keep ${contextData.displayName} one tap away.`                                                                        // <-- Project specific lead
            : 'Keep Project Vision one tap away.';                                                                                   // <-- Generic lead

        const bodyText      = instructions.closing
            || 'Installing gives you an icon that opens your project in its own window - the drawings, documents, '
             + '3D model and presentation board - with no browser bars in the way. Already installed it? Open it '
             + 'from your Home Screen, desktop, Start menu or Dock.';

        return {
            variant                 : 'card',                                                                                       // <-- Centred instruction card
            iconUrl                 : iconUrl,
            iconAltText             : contextData.appName,
            title                   : 'Install This App',
            lead                    : leadText,
            body                    : bodyText,
            stepsTitle              : instructions.stepsTitle,
            steps                   : instructions.steps,
            primaryActionLabel      : null,                                                                                         // <-- No programmatic trigger available
            secondaryActionLabel    : 'Got It',
            onPrimary               : null,
            onDismiss               : ProjectVision__Pwa__Handler__GenericManual__OnDismiss
        };
    }
    // ---------------------------------------------------------------


    // SUB FUNCTION | Handle the User Dismissing the Card
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__GenericManual__OnDismiss() {
        if (window.ProjectVision__Pwa__SessionState) {
            window.ProjectVision__Pwa__SessionState.recordDismissal(ProjectVision__Pwa__Handler__GenericManual__PlatformIdContext); // <-- Advance the snooze ladder
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Activate the Handler for a Platform Descriptor
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__GenericManual__Activate(platformDescriptor) {
        ProjectVision__Pwa__Handler__GenericManual__Descriptor        = platformDescriptor || null;                                 // <-- Cache the descriptor
        ProjectVision__Pwa__Handler__GenericManual__PlatformIdContext = (platformDescriptor && platformDescriptor.platformId) || 'generic-manual';
    }
    // ---------------------------------------------------------------


    // FUNCTION | Request the Card Be Displayed
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__GenericManual__RequestShow() {
        if (ProjectVision__Pwa__Handler__GenericManual__SuppressShow) return;                                                       // <-- Suppressed by the controller
        if (!window.ProjectVision__Pwa__PromptUi) return;                                                                           // <-- Prompt UI not loaded yet

        if (window.ProjectVision__Pwa__SessionState
            && window.ProjectVision__Pwa__SessionState.isSuppressed(ProjectVision__Pwa__Handler__GenericManual__PlatformIdContext)) {
            return;                                                                                                                 // <-- Snooze still running for this project
        }

        window.ProjectVision__Pwa__PromptUi.show(ProjectVision__Pwa__Handler__GenericManual__BuildPromptConfig());                  // <-- Render the instruction card
    }
    // ---------------------------------------------------------------


    // FUNCTION | Set the Suppress Flag (e.g. already running standalone)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__GenericManual__SetSuppressed(shouldSuppress) {
        ProjectVision__Pwa__Handler__GenericManual__SuppressShow = Boolean(shouldSuppress);                                         // <-- Update the suppress flag
        if (ProjectVision__Pwa__Handler__GenericManual__SuppressShow && window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.hide();                                                                             // <-- Hide if currently showing
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure
// -----------------------------------------------------------------------------

    if (typeof window !== 'undefined') {
        window.ProjectVision__Pwa__Handler__GenericManual = {                                                                       // <-- Expose the handler API
            activate        : ProjectVision__Pwa__Handler__GenericManual__Activate,
            requestShow     : ProjectVision__Pwa__Handler__GenericManual__RequestShow,
            setSuppressed   : ProjectVision__Pwa__Handler__GenericManual__SetSuppressed
        };
    }

// endregion -------------------------------------------------------------------

})();
