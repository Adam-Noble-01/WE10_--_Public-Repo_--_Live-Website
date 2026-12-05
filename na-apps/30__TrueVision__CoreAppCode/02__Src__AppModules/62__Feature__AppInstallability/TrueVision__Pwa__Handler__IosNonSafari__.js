// =============================================================================
// TRUEVISION3D - PWA HANDLER (IOS NON-SAFARI BROWSERS)
// =============================================================================
//
// FILE       : TrueVision__Pwa__Handler__IosNonSafari__.js
// NAMESPACE  : TrueVision3D
// MODULE     : TrueVision__Pwa__Handler__IosNonSafari
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Install steps for iOS Chrome / Edge / Firefox clients
// CREATED    : 27-Aug-2026
//
// DESCRIPTION:
// - Since iOS 16.4, Chrome, Edge and Firefox on iPhone and iPad can add a web
//   app to the Home Screen from their own Share menu, the same WebKit route
//   Safari uses. Chrome keeps its Share button in the address bar; Edge and
//   Firefox keep Share in their browser menu. The card gives this browser's
//   own steps.
// - An older iPhone or iPad has no such entry, so the card still offers Copy
//   Link: the link is the canonical project launch URL, so pasting it into
//   Safari lands on exactly the right project.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.1.0 (TrueVision3D v2.190.16)
// - Rewritten for iOS 16.4 and later, as the Project Hub's copy: this
//   browser's own Share steps first, Copy Link and Safari as the fallback.
//   The card used to say only Safari could install.
// - On the live site the card offers the project app, named from it.
//
// 27-Aug-2026 - Version 1.0.0
// - Initial release, ported from the ValeVision3D / Whitecardopedia PWA stack.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Active Platform Context
    // ------------------------------------------------------------
    let TrueVision__Pwa__Handler__IosNonSafari__PlatformIdContext    = '';                                                          // <-- Active platform identifier
    let TrueVision__Pwa__Handler__IosNonSafari__Descriptor           = null;                                                        // <-- Cached platform descriptor
    let TrueVision__Pwa__Handler__IosNonSafari__SuppressShow         = false;                                                       // <-- Suppress flag set by the controller
    let TrueVision__Pwa__Handler__IosNonSafari__LinkWasCopied        = false;                                                       // <-- Drives the confirmation re-render
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Resolve the Canonical Project Link to Copy
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosNonSafari__GetLinkToCopy() {
        const contextModule = window.TrueVision__Pwa__ProjectContext || null;                                                       // <-- Project context helper
        if (contextModule && contextModule.getLaunchUrl) return contextModule.getLaunchUrl();                                       // <-- Canonical project URL
        return window.location.href;                                                                                                // <-- Degrade to the current URL
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Name Where This Browser Keeps Its Share Menu
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosNonSafari__GetShareStep() {
        const descriptor    = TrueVision__Pwa__Handler__IosNonSafari__Descriptor || {};                                             // <-- Cached descriptor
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
    function TrueVision__Pwa__Handler__IosNonSafari__BuildPromptConfig() {
        const urlHelper     = window.TrueVision__Pwa__Url || null;                                                                  // <-- Absolute URL helper
        const offer         = window.TrueVision__Pwa__Manifest.describeOffer();                                                     // <-- Which app, and its name
        const descriptor    = TrueVision__Pwa__Handler__IosNonSafari__Descriptor || {};                                             // <-- Cached descriptor
        const iconUrl       = urlHelper ? urlHelper.getIconUrls().icon192 : null;                                                   // <-- 192px app icon
        const wasCopied     = TrueVision__Pwa__Handler__IosNonSafari__LinkWasCopied;                                                // <-- Confirmation state
        const deviceLabel   = descriptor.isIpadDevice ? 'iPad' : 'iPhone';                                                          // <-- Used in the copy

        const projectLead   = offer.displayName
            ? `Keep ${offer.displayName} one tap away.`                                                                              // <-- Project specific lead
            : `Keep ${offer.productName} one tap away.`;                                                                             // <-- Generic lead

        const leadText      = wasCopied
            ? 'Link copied. Open Safari, paste it into the address bar, then tap Share and "Add to Home Screen".'                   // <-- Post-copy confirmation
            : projectLead;                                                                                                          // <-- Opening line

        const opensWhat     = offer.isProjectApp ? 'your project' : 'your model';                                                   // <-- The hub or the model

        return {
            variant                 : 'card',                                                                                       // <-- Centred instruction card
            iconUrl                 : iconUrl,
            iconAltText             : offer.appName,
            title                   : 'Add to Home Screen',
            lead                    : leadText,
            body                    : `Adding this to your ${deviceLabel} Home Screen gives you an icon that opens ${opensWhat} `
                                    + 'full screen, with no browser bars in the way. If "Add to Home Screen" is not in the '
                                    + 'list, tap "Copy Link" and open the link in Safari instead.',
            stepsTitle              : 'From this browser',
            steps                   : [
                TrueVision__Pwa__Handler__IosNonSafari__GetShareStep(),
                'Choose "Add to Home Screen" - scroll down the list if you cannot see it.',
                'Tap "Add". The icon appears on your Home Screen straight away.'
            ],
            primaryActionLabel      : wasCopied ? 'Link Copied' : 'Copy Link',
            secondaryActionLabel    : 'Got It',
            onPrimary               : TrueVision__Pwa__Handler__IosNonSafari__CopyProjectLink,
            onDismiss               : TrueVision__Pwa__Handler__IosNonSafari__OnDismiss
        };
    }
    // ---------------------------------------------------------------


    // FUNCTION | Copy the Project Link to the Clipboard
    // ------------------------------------------------------------
    async function TrueVision__Pwa__Handler__IosNonSafari__CopyProjectLink() {
        const linkValue     = TrueVision__Pwa__Handler__IosNonSafari__GetLinkToCopy();                                              // <-- Canonical project URL

        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(linkValue);                                                                     // <-- Modern Clipboard API
            } else {
                TrueVision__Pwa__Handler__IosNonSafari__CopyLinkLegacyFallback(linkValue);                                          // <-- Legacy textarea fallback
            }
        } catch (error) {
            TrueVision__Pwa__Handler__IosNonSafari__CopyLinkLegacyFallback(linkValue);                                              // <-- Fallback when permission is denied
        }

        TrueVision__Pwa__Handler__IosNonSafari__LinkWasCopied = true;                                                               // <-- Flip into the confirmation state

        if (window.TrueVision__Pwa__PromptUi) {
            window.TrueVision__Pwa__PromptUi.show(TrueVision__Pwa__Handler__IosNonSafari__BuildPromptConfig());                     // <-- Re-render with the confirmation copy
        }
    }
    // ---------------------------------------------------------------


    // SUB FUNCTION | Legacy Copy Link Fallback (execCommand)
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosNonSafari__CopyLinkLegacyFallback(linkValue) {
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
            console.warn('[TrueVision3D PWA] Clipboard fallback failed:', error);                                                   // <-- Log, never throw
        }
    }
    // ---------------------------------------------------------------


    // SUB FUNCTION | Handle the User Dismissing the Card
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosNonSafari__OnDismiss() {
        TrueVision__Pwa__Handler__IosNonSafari__LinkWasCopied = false;                                                              // <-- Reset for the next showing
        if (window.TrueVision__Pwa__SessionState) {
            window.TrueVision__Pwa__SessionState.recordDismissal(TrueVision__Pwa__Handler__IosNonSafari__PlatformIdContext);        // <-- Advance the snooze ladder
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Activate the Handler for a Platform Descriptor
    // ------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosNonSafari__Activate(platformDescriptor) {
        TrueVision__Pwa__Handler__IosNonSafari__PlatformIdContext = (platformDescriptor && platformDescriptor.platformId) || 'ios-non-safari';
        TrueVision__Pwa__Handler__IosNonSafari__Descriptor        = platformDescriptor || null;                                     // <-- Cache the descriptor for the steps
    }
    // ---------------------------------------------------------------


    // FUNCTION | Request the Card Be Displayed
    // ------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosNonSafari__RequestShow() {
        if (TrueVision__Pwa__Handler__IosNonSafari__SuppressShow) return;                                                           // <-- Suppressed by the controller
        if (!window.TrueVision__Pwa__PromptUi) return;                                                                              // <-- Prompt UI not loaded yet

        if (window.TrueVision__Pwa__SessionState
            && window.TrueVision__Pwa__SessionState.isSuppressed(TrueVision__Pwa__Handler__IosNonSafari__PlatformIdContext)) {
            return;                                                                                                                 // <-- Snooze still running for this project
        }

        TrueVision__Pwa__Handler__IosNonSafari__LinkWasCopied = false;                                                              // <-- Always open in the pre-copy state
        window.TrueVision__Pwa__PromptUi.show(TrueVision__Pwa__Handler__IosNonSafari__BuildPromptConfig());                         // <-- Render the instruction card
    }
    // ---------------------------------------------------------------


    // FUNCTION | Set the Suppress Flag (e.g. already running standalone)
    // ------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosNonSafari__SetSuppressed(shouldSuppress) {
        TrueVision__Pwa__Handler__IosNonSafari__SuppressShow = Boolean(shouldSuppress);                                             // <-- Update the suppress flag
        if (TrueVision__Pwa__Handler__IosNonSafari__SuppressShow && window.TrueVision__Pwa__PromptUi) {
            window.TrueVision__Pwa__PromptUi.hide();                                                                                // <-- Hide if currently showing
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure
// -----------------------------------------------------------------------------

    if (typeof window !== 'undefined') {
        window.TrueVision__Pwa__Handler__IosNonSafari = {                                                                           // <-- Expose the handler API
            activate        : TrueVision__Pwa__Handler__IosNonSafari__Activate,
            requestShow     : TrueVision__Pwa__Handler__IosNonSafari__RequestShow,
            setSuppressed   : TrueVision__Pwa__Handler__IosNonSafari__SetSuppressed
        };
    }

// endregion -------------------------------------------------------------------

})();
