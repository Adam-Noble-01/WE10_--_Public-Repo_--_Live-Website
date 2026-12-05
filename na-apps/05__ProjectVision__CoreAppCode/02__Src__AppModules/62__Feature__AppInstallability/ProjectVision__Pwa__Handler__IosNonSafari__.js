// =============================================================================
// PROJECTVISION - PWA HANDLER (IOS NON-SAFARI BROWSERS)
// =============================================================================
//
// FILE       : ProjectVision__Pwa__Handler__IosNonSafari__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__Handler__IosNonSafari
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Walk iOS Chrome / Edge / Firefox clients through Add to Home Screen
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - Since iOS 16.4, Chrome, Edge and Firefox on iPhone and iPad can add a web
//   app to the Home Screen from their own Share menu, and the icon opens as a
//   full screen web app, exactly like one added from Safari. Before 16.4 only
//   Safari could, so TrueVision's copy of this handler sent every client to
//   Safari; that is no longer needed on any iPhone still being updated.
// - The Share entry sits in a different place in each browser: Chrome shows a
//   Share button in the address bar, Edge and Firefox keep Share in their main
//   menu. The first step names the right one where the browser is known.
// - Older iOS, or a browser that hides the entry, still has a way through:
//   the card's Copy Link button copies the project link to paste into Safari,
//   where Add to Home Screen always works.
// - The link copied is the project's launch URL (the hub with this project),
//   so pasting it into Safari lands on exactly the right project.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - From TrueVision3D's TrueVision__Pwa__Handler__IosNonSafari__.js
//   (version 1.0.0). The steps now use the browser's own Share menu (iOS
//   16.4 and later); Copy Link and Safari stay as the fallback.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Active Platform Context
    // ------------------------------------------------------------
    let ProjectVision__Pwa__Handler__IosNonSafari__PlatformIdContext    = '';                                                       // <-- Active platform identifier
    let ProjectVision__Pwa__Handler__IosNonSafari__Descriptor           = null;                                                     // <-- Cached platform descriptor
    let ProjectVision__Pwa__Handler__IosNonSafari__SuppressShow         = false;                                                    // <-- Suppress flag set by the controller
    let ProjectVision__Pwa__Handler__IosNonSafari__LinkWasCopied        = false;                                                    // <-- Drives the confirmation re-render
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Resolve the Canonical Project Link to Copy
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosNonSafari__GetLinkToCopy() {
        const contextModule = window.ProjectVision__Pwa__ProjectContext || null;                                                    // <-- Project context helper
        const launchUrl     = contextModule && contextModule.getLaunchUrl ? contextModule.getLaunchUrl() : '';                     // <-- Canonical project URL
        return launchUrl || window.location.href;                                                                                   // <-- Degrade to the current URL
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Name Where This Browser Keeps Its Share Menu
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosNonSafari__GetShareStep() {
        const descriptor    = ProjectVision__Pwa__Handler__IosNonSafari__Descriptor || {};                                          // <-- Cached descriptor
        const browserLabel  = descriptor.browserEngineLabel || '';                                                                  // <-- chrome, edge, firefox

        if (browserLabel === 'chrome') {
            return 'Tap the Share button in the address bar - the square with an arrow pointing up.';                               // <-- Chrome: Share in the address bar
        }
        if (browserLabel === 'edge' || browserLabel === 'firefox') {
            return 'Open the browser menu and tap "Share".';                                                                        // <-- Edge and Firefox: Share in the menu
        }
        return 'Open the browser\'s Share menu - the square with an arrow pointing up.';                                            // <-- Any other iOS browser
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Build the Prompt Configuration
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosNonSafari__BuildPromptConfig() {
        const urlHelper     = window.ProjectVision__Pwa__Url || null;                                                               // <-- Absolute URL helper
        const contextData   = window.ProjectVision__Pwa__ProjectContext.get();                                                      // <-- Project descriptor
        const descriptor    = ProjectVision__Pwa__Handler__IosNonSafari__Descriptor || {};                                          // <-- Cached descriptor
        const iconUrl       = urlHelper ? urlHelper.getIconUrls().icon192 : null;                                                   // <-- 192px app icon
        const wasCopied     = ProjectVision__Pwa__Handler__IosNonSafari__LinkWasCopied;                                             // <-- Confirmation state
        const deviceLabel   = descriptor.isIpadDevice ? 'iPad' : 'iPhone';                                                          // <-- Used in the copy

        const projectLead   = contextData.displayName
            ? `Keep ${contextData.displayName} one tap away.`                                                                        // <-- Project specific lead
            : 'Keep Project Vision one tap away.';                                                                                   // <-- Generic lead

        const leadText      = wasCopied
            ? 'Link copied. Open Safari, paste it into the address bar, then tap Share and "Add to Home Screen".'                   // <-- Post-copy confirmation
            : projectLead;                                                                                                          // <-- Opening line

        return {
            variant                 : 'card',                                                                                       // <-- Centred instruction card
            iconUrl                 : iconUrl,
            iconAltText             : contextData.appName,
            title                   : 'Add to Home Screen',
            lead                    : leadText,
            body                    : `Adding this to your ${deviceLabel} Home Screen gives you an icon that opens your `
                                    + 'project full screen, with no browser bars in the way. If "Add to Home Screen" is '
                                    + 'not in the list, tap "Copy Link" and open the link in Safari instead.',
            stepsTitle              : 'From this browser',
            steps                   : [
                ProjectVision__Pwa__Handler__IosNonSafari__GetShareStep(),
                'Choose "Add to Home Screen" - scroll down the list if you cannot see it.',
                'Tap "Add". The icon appears on your Home Screen straight away.'
            ],
            primaryActionLabel      : wasCopied ? 'Link Copied' : 'Copy Link',
            secondaryActionLabel    : 'Got It',
            onPrimary               : ProjectVision__Pwa__Handler__IosNonSafari__CopyProjectLink,
            onDismiss               : ProjectVision__Pwa__Handler__IosNonSafari__OnDismiss
        };
    }
    // ---------------------------------------------------------------


    // FUNCTION | Copy the Project Link to the Clipboard
    // ------------------------------------------------------------
    async function ProjectVision__Pwa__Handler__IosNonSafari__CopyProjectLink() {
        const linkValue     = ProjectVision__Pwa__Handler__IosNonSafari__GetLinkToCopy();                                           // <-- Canonical project URL

        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(linkValue);                                                                     // <-- Modern Clipboard API
            } else {
                ProjectVision__Pwa__Handler__IosNonSafari__CopyLinkLegacyFallback(linkValue);                                       // <-- Legacy textarea fallback
            }
        } catch (error) {
            ProjectVision__Pwa__Handler__IosNonSafari__CopyLinkLegacyFallback(linkValue);                                           // <-- Fallback when permission is denied
        }

        ProjectVision__Pwa__Handler__IosNonSafari__LinkWasCopied = true;                                                            // <-- Flip into the confirmation state

        if (window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.show(ProjectVision__Pwa__Handler__IosNonSafari__BuildPromptConfig());               // <-- Re-render with the confirmation copy
        }
    }
    // ---------------------------------------------------------------


    // SUB FUNCTION | Legacy Copy Link Fallback (execCommand)
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosNonSafari__CopyLinkLegacyFallback(linkValue) {
        try {
            const tempInput             = document.createElement('textarea');                                                       // <-- Create an offscreen textarea
            tempInput.value             = linkValue;                                                                                // <-- Seed the value
            tempInput.setAttribute('readonly', '');                                                                                 // <-- Prevent the virtual keyboard
            tempInput.style.position    = 'fixed';                                                                                  // <-- Keep it offscreen
            tempInput.style.opacity     = '0';
            tempInput.style.pointerEvents = 'none';
            document.body.appendChild(tempInput);                                                                                   // <-- Mount
            tempInput.select();                                                                                                     // <-- Select the content
            tempInput.setSelectionRange(0, linkValue.length);                                                                       // <-- iOS-specific selection
            document.execCommand('copy');                                                                                           // <-- Legacy copy command
            document.body.removeChild(tempInput);                                                                                   // <-- Clean up
        } catch (error) {
            console.warn('[ProjectVision PWA] Clipboard fallback failed:', error);                                                   // <-- Log, never throw
        }
    }
    // ---------------------------------------------------------------


    // SUB FUNCTION | Handle the User Dismissing the Card
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosNonSafari__OnDismiss() {
        ProjectVision__Pwa__Handler__IosNonSafari__LinkWasCopied = false;                                                           // <-- Reset for the next showing
        if (window.ProjectVision__Pwa__SessionState) {
            window.ProjectVision__Pwa__SessionState.recordDismissal(ProjectVision__Pwa__Handler__IosNonSafari__PlatformIdContext);  // <-- Advance the snooze ladder
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Activate the Handler for a Platform Descriptor
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosNonSafari__Activate(platformDescriptor) {
        ProjectVision__Pwa__Handler__IosNonSafari__Descriptor        = platformDescriptor || null;                                  // <-- Cache the descriptor
        ProjectVision__Pwa__Handler__IosNonSafari__PlatformIdContext = (platformDescriptor && platformDescriptor.platformId) || 'ios-non-safari';
    }
    // ---------------------------------------------------------------


    // FUNCTION | Request the Card Be Displayed
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosNonSafari__RequestShow() {
        if (ProjectVision__Pwa__Handler__IosNonSafari__SuppressShow) return;                                                        // <-- Suppressed by the controller
        if (!window.ProjectVision__Pwa__PromptUi) return;                                                                           // <-- Prompt UI not loaded yet

        if (window.ProjectVision__Pwa__SessionState
            && window.ProjectVision__Pwa__SessionState.isSuppressed(ProjectVision__Pwa__Handler__IosNonSafari__PlatformIdContext)) {
            return;                                                                                                                 // <-- Snooze still running for this project
        }

        ProjectVision__Pwa__Handler__IosNonSafari__LinkWasCopied = false;                                                           // <-- Always open in the pre-copy state
        window.ProjectVision__Pwa__PromptUi.show(ProjectVision__Pwa__Handler__IosNonSafari__BuildPromptConfig());                   // <-- Render the instruction card
    }
    // ---------------------------------------------------------------


    // FUNCTION | Set the Suppress Flag (e.g. already running standalone)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Handler__IosNonSafari__SetSuppressed(shouldSuppress) {
        ProjectVision__Pwa__Handler__IosNonSafari__SuppressShow = Boolean(shouldSuppress);                                          // <-- Update the suppress flag
        if (ProjectVision__Pwa__Handler__IosNonSafari__SuppressShow && window.ProjectVision__Pwa__PromptUi) {
            window.ProjectVision__Pwa__PromptUi.hide();                                                                             // <-- Hide if currently showing
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure
// -----------------------------------------------------------------------------

    if (typeof window !== 'undefined') {
        window.ProjectVision__Pwa__Handler__IosNonSafari = {                                                                        // <-- Expose the handler API
            activate        : ProjectVision__Pwa__Handler__IosNonSafari__Activate,
            requestShow     : ProjectVision__Pwa__Handler__IosNonSafari__RequestShow,
            setSuppressed   : ProjectVision__Pwa__Handler__IosNonSafari__SetSuppressed
        };
    }

// endregion -------------------------------------------------------------------

})();
