// =============================================================================
// PROJECTVISION - PWA HANDLER (CHROMIUM FAMILY)
// =============================================================================
//
// FILE       : ProjectVision__Pwa__Handler__Chromium__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__Handler__Chromium
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Drive the native install flow on Chromium desktop and Android
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - Captures the beforeinstallprompt event and defers the browser's own
//   mini-infobar so a Noble Architecture styled card can be shown instead:
//   a modal over the dimmed hub, so the cards cannot be clicked round it.
// - Calls prompt() from inside the user's click on the primary action, which
//   is the only place the browser will accept it.
// - Reacts to appinstalled by permanently suppressing the prompt for THIS
//   project. Other projects remain free to offer their own install.
// - Covers Chrome, Edge (Chromium), Opera and Samsung Internet on Windows,
//   macOS, Linux and Android, which is every Android phone and Samsung tablet
//   a client is likely to open their project on.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - Copied from TrueVision3D's TrueVision__Pwa__Handler__Chromium__.js (version 1.0.0)
//   for the per-project Project Vision app. See this folder's README.
//
// 05-Dec-2026 - Version 1.0.1 (ProjectVision v0.5.8)
// - The card layout (a modal over a dimmed backdrop) in place of the bottom
//   bar. Adam: "This isn't obstructive enough. You can still click on the
//   buttons. It should grey out and put a proper modal over."
//
// 05-Dec-2026 - Version 1.0.2 (ProjectVision v0.5.10)
// - beforeinstallprompt clears a stored install: Chromium only fires it when
//   the app is not installed, so an uninstalled app is offered again.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Cached Prompt Event and Flags
    // ------------------------------------------------------------
    let ProjectVision__Pwa__Handler__Chromium__DeferredPromptEvent  = null;                                                         // <-- Cached BeforeInstallPromptEvent
    let ProjectVision__Pwa__Handler__Chromium__PendingShowRequested = false;                                                        // <-- Show asked for before the event arrived
    let ProjectVision__Pwa__Handler__Chromium__SuppressShow         = false;                                                        // <-- Suppress flag set by the controller
    let ProjectVision__Pwa__Handler__Chromium__PlatformIdContext    = '';                                                           // <-- Active platform identifier
    let ProjectVision__Pwa__Handler__Chromium__ListenersBound       = false;                                                        // <-- Guard against double binding
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Prompt Configuration
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__Chromium__BuildPromptConfig() {
        const urlHelper     = window.ProjectVision__Pwa__Url || null;                                                               // <-- Absolute URL helper
        const contextData   = window.ProjectVision__Pwa__ProjectContext.get();                                                      // <-- Project descriptor
        const iconUrl       = urlHelper ? urlHelper.getIconUrls().icon192 : null;                                                   // <-- 192px app icon

        const titleText     = contextData.displayName
            ? `Install ${contextData.displayName}`                                                                                  // <-- "Install Juggles Joint"
            : 'Install Project Vision';                                                                                             // <-- Generic install

        const leadText      = contextData.displayName
            ? 'Adds an icon that opens your project in its own window, with no browser bars in the way.'
            : 'Adds an icon that opens Project Vision straight from your home screen or desktop.';

        return {
            variant                 : 'card',                                                                                       // <-- v1.0.1: a modal over a dimmed hub, not a bar
            iconUrl                 : iconUrl,
            iconAltText             : contextData.appName,
            title                   : titleText,
            lead                    : leadText,
            primaryActionLabel      : 'Install',
            secondaryActionLabel    : 'Not Now',
            onPrimary               : ProjectVision__Pwa__Handler__Chromium__TriggerNativePrompt,
            onDismiss               : ProjectVision__Pwa__Handler__Chromium__OnDismiss
        };
    }
    // ---------------------------------------------------------------


    // FUNCTION | Trigger the Native Browser Install Dialog
    // ------------------------------------------------------------
    async function ProjectVision__Pwa__Handler__Chromium__TriggerNativePrompt() {
        const promptEvent   = ProjectVision__Pwa__Handler__Chromium__DeferredPromptEvent;                                           // <-- Snapshot the stored event
        if (!promptEvent) return;                                                                                                   // <-- Nothing captured, bail

        try {
            promptEvent.prompt();                                                                                                   // <-- Show the native install dialog
            const userChoice    = await promptEvent.userChoice;                                                                     // <-- Wait for the user's decision

            if (userChoice && userChoice.outcome === 'accepted') {
                if (window.ProjectVision__Pwa__SessionState) {
                    window.ProjectVision__Pwa__SessionState.markInstalled();                                                        // <-- Persist accepted state for this project
                }
            } else {
                ProjectVision__Pwa__Handler__Chromium__OnDismiss();                                                                 // <-- Treat a decline as a dismissal
            }
        } catch (error) {
            console.warn('[ProjectVision PWA] Chromium install prompt failed:', error);                                              // <-- Log, never throw
        } finally {
            ProjectVision__Pwa__Handler__Chromium__DeferredPromptEvent = null;                                                      // <-- The event is single-use
            if (window.ProjectVision__Pwa__PromptUi) {
                window.ProjectVision__Pwa__PromptUi.hide();                                                                         // <-- Tear down the bar
            }
        }
    }
    // ---------------------------------------------------------------


    // SUB FUNCTION | Handle the User Dismissing the Bar
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__Chromium__OnDismiss() {
        if (window.ProjectVision__Pwa__SessionState) {
            window.ProjectVision__Pwa__SessionState.recordDismissal(ProjectVision__Pwa__Handler__Chromium__PlatformIdContext);      // <-- Advance the snooze ladder
        }
    }
    // ---------------------------------------------------------------


    // SUB FUNCTION | Show the Install Bar When Every Condition Is Met
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__Chromium__MaybeShowBar() {
        if (ProjectVision__Pwa__Handler__Chromium__SuppressShow) return;                                                            // <-- Suppressed by the controller
        if (!ProjectVision__Pwa__Handler__Chromium__DeferredPromptEvent) return;                                                    // <-- No captured event yet
        if (!window.ProjectVision__Pwa__PromptUi) return;                                                                           // <-- Prompt UI not loaded yet

        if (window.ProjectVision__Pwa__SessionState
            && window.ProjectVision__Pwa__SessionState.isSuppressed(ProjectVision__Pwa__Handler__Chromium__PlatformIdContext)) {
            return;                                                                                                                 // <-- Snooze still running for this project
        }

        window.ProjectVision__Pwa__PromptUi.show(ProjectVision__Pwa__Handler__Chromium__BuildPromptConfig());                       // <-- Render the branded bar
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Activate the Handler for a Platform Descriptor
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__Chromium__Activate(platformDescriptor) {
        ProjectVision__Pwa__Handler__Chromium__PlatformIdContext = (platformDescriptor && platformDescriptor.platformId) || 'chromium-generic';

        if (ProjectVision__Pwa__Handler__Chromium__ListenersBound) return;                                                          // <-- Only bind once
        ProjectVision__Pwa__Handler__Chromium__ListenersBound = true;

        window.addEventListener('beforeinstallprompt', (installPromptEvent) => {
            installPromptEvent.preventDefault();                                                                                    // <-- Suppress the browser mini-infobar
            ProjectVision__Pwa__Handler__Chromium__DeferredPromptEvent = installPromptEvent;                                        // <-- Cache the event for later
            if (window.ProjectVision__Pwa__SessionState && window.ProjectVision__Pwa__SessionState.clearInstalled) {
                window.ProjectVision__Pwa__SessionState.clearInstalled();                                                           // <-- Not installed now, whatever was stored
            }

            if (ProjectVision__Pwa__Handler__Chromium__PendingShowRequested) {
                ProjectVision__Pwa__Handler__Chromium__PendingShowRequested = false;                                                 // <-- Consume the pending request
                ProjectVision__Pwa__Handler__Chromium__MaybeShowBar();                                                              // <-- Render now the event exists
            }
        });

        window.addEventListener('appinstalled', () => {
            ProjectVision__Pwa__Handler__Chromium__DeferredPromptEvent = null;                                                      // <-- Clear the cached event
            if (window.ProjectVision__Pwa__SessionState) {
                window.ProjectVision__Pwa__SessionState.markInstalled();                                                            // <-- Persist install state for this project
            }
            if (window.ProjectVision__Pwa__PromptUi) {
                window.ProjectVision__Pwa__PromptUi.hide();                                                                         // <-- Hide any visible bar
            }
        });
    }
    // ---------------------------------------------------------------


    // FUNCTION | Request the Bar Be Displayed
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__Chromium__RequestShow() {
        if (ProjectVision__Pwa__Handler__Chromium__DeferredPromptEvent) {
            ProjectVision__Pwa__Handler__Chromium__MaybeShowBar();                                                                  // <-- Render right away
            return;
        }
        ProjectVision__Pwa__Handler__Chromium__PendingShowRequested = true;                                                         // <-- Defer until the event arrives
    }
    // ---------------------------------------------------------------


    // FUNCTION | Report Whether a Native Install Is Currently Available
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__Chromium__CanInstallNow() {
        return Boolean(ProjectVision__Pwa__Handler__Chromium__DeferredPromptEvent);                                                 // <-- True once the event is captured
    }
    // ---------------------------------------------------------------


    // FUNCTION | Set the Suppress Flag (e.g. already running standalone)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__Chromium__SetSuppressed(shouldSuppress) {
        ProjectVision__Pwa__Handler__Chromium__SuppressShow = Boolean(shouldSuppress);                                              // <-- Update the suppress flag
        if (ProjectVision__Pwa__Handler__Chromium__SuppressShow && window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.hide();                                                                             // <-- Hide if currently showing
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure
// -----------------------------------------------------------------------------

    if (typeof window !== 'undefined') {
        window.ProjectVision__Pwa__Handler__Chromium = {                                                                            // <-- Expose the handler API
            activate        : ProjectVision__Pwa__Handler__Chromium__Activate,
            requestShow     : ProjectVision__Pwa__Handler__Chromium__RequestShow,
            setSuppressed   : ProjectVision__Pwa__Handler__Chromium__SetSuppressed,
            canInstallNow   : ProjectVision__Pwa__Handler__Chromium__CanInstallNow
        };
    }

// endregion -------------------------------------------------------------------

})();
