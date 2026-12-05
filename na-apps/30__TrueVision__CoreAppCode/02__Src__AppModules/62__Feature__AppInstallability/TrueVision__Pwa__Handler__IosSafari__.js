// =============================================================================
// TRUEVISION3D - PWA HANDLER (IOS SAFARI - IPHONE AND IPAD)
// =============================================================================
//
// FILE       : TrueVision__Pwa__Handler__IosSafari__.js
// NAMESPACE  : TrueVision3D
// MODULE     : TrueVision__Pwa__Handler__IosSafari
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Walk iPhone and iPad clients through Add to Home Screen
// CREATED    : 27-Aug-2026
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
//   See the SAFARI note in TrueVision__Pwa__Manifest__Builder__.js before
//   changing anything about how the manifest reaches the page.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.2 (TrueVision3D v2.190.16)
// - On the live site the card offers the project app, named from it, whose
//   icon opens the project: drawings, documents, 3D model and board.
//
// 19-Sep-2026 - Version 1.0.1
// - Header corrected. It said iOS bookmarks the page the client is standing
//   on, which is only true with no manifest, and that belief is how every
//   iPhone and iPad install came to open an empty app. No code change here.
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
    let TrueVision__Pwa__Handler__IosSafari__PlatformIdContext   = '';                                                              // <-- Active platform identifier
    let TrueVision__Pwa__Handler__IosSafari__SuppressShow        = false;                                                           // <-- Suppress flag set by the controller
    let TrueVision__Pwa__Handler__IosSafari__IsIpadDevice        = false;                                                           // <-- Cached iPad flag
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Prompt Configuration
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosSafari__BuildPromptConfig() {
        const urlHelper     = window.TrueVision__Pwa__Url || null;                                                                  // <-- Absolute URL helper
        const offer         = window.TrueVision__Pwa__Manifest.describeOffer();                                                     // <-- Which app, and its name
        const iconUrl       = urlHelper ? urlHelper.getIconUrls().icon192 : null;                                                   // <-- 192px app icon

        const isIpad        = TrueVision__Pwa__Handler__IosSafari__IsIpadDevice;                                                    // <-- Device branch
        const deviceLabel   = isIpad ? 'iPad' : 'iPhone';                                                                           // <-- Used in the copy
        const shareStepText = isIpad
            ? 'Tap the Share button (the square with an arrow pointing up) at the top right of the Safari toolbar.'
            : 'Tap the Share button (the square with an arrow pointing up) at the bottom of the screen. On newer iPhones, tap "..." first, then "Share".';

        const leadText      = offer.displayName
            ? `Keep ${offer.displayName} one tap away.`                                                                              // <-- Project specific lead
            : `Keep ${offer.productName} one tap away.`;                                                                             // <-- Generic lead

        const bodyText      = offer.isProjectApp
            ? `Adding this to your ${deviceLabel} Home Screen gives you an icon that opens your `                                    // <-- The project app (v2.190.16)
              + 'project full screen - the drawings, documents, 3D model and presentation board - '
              + 'with no browser bars in the way.'
            : `Adding this to your ${deviceLabel} Home Screen gives you an icon that opens straight `
              + 'into your model, full screen, with no browser bars in the way. It also loads faster '
              + 'every time after the first.';

        return {
            variant                 : 'card',                                                                                       // <-- Centred instruction card
            iconUrl                 : iconUrl,
            iconAltText             : offer.appName,
            title                   : 'Add to Home Screen',
            lead                    : leadText,
            body                    : bodyText,
            stepsTitle              : `From Safari on your ${deviceLabel}`,
            steps                   : [
                shareStepText,
                'Scroll down the share list and tap "Add to Home Screen".',
                'Tap "Add". The icon appears on your Home Screen straight away.'
            ],
            primaryActionLabel      : null,                                                                                         // <-- Apple exposes no programmatic trigger
            secondaryActionLabel    : 'Got It',
            onPrimary               : null,
            onDismiss               : TrueVision__Pwa__Handler__IosSafari__OnDismiss
        };
    }
    // ---------------------------------------------------------------


    // SUB FUNCTION | Handle the User Dismissing the Card
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosSafari__OnDismiss() {
        if (window.TrueVision__Pwa__SessionState) {
            window.TrueVision__Pwa__SessionState.recordDismissal(TrueVision__Pwa__Handler__IosSafari__PlatformIdContext);           // <-- Advance the snooze ladder
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Activate the Handler for a Platform Descriptor
    // ------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosSafari__Activate(platformDescriptor) {
        TrueVision__Pwa__Handler__IosSafari__PlatformIdContext = (platformDescriptor && platformDescriptor.platformId) || 'ios-safari';
        TrueVision__Pwa__Handler__IosSafari__IsIpadDevice      = Boolean(platformDescriptor && platformDescriptor.isIpadDevice);    // <-- Cache the iPad flag
    }
    // ---------------------------------------------------------------


    // FUNCTION | Request the Card Be Displayed
    // ------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosSafari__RequestShow() {
        if (TrueVision__Pwa__Handler__IosSafari__SuppressShow) return;                                                              // <-- Suppressed by the controller
        if (!window.TrueVision__Pwa__PromptUi) return;                                                                              // <-- Prompt UI not loaded yet

        if (window.TrueVision__Pwa__SessionState
            && window.TrueVision__Pwa__SessionState.isSuppressed(TrueVision__Pwa__Handler__IosSafari__PlatformIdContext)) {
            return;                                                                                                                 // <-- Snooze still running for this project
        }

        window.TrueVision__Pwa__PromptUi.show(TrueVision__Pwa__Handler__IosSafari__BuildPromptConfig());                            // <-- Render the instruction card
    }
    // ---------------------------------------------------------------


    // FUNCTION | Set the Suppress Flag (e.g. already running standalone)
    // ------------------------------------------------------------
    function TrueVision__Pwa__Handler__IosSafari__SetSuppressed(shouldSuppress) {
        TrueVision__Pwa__Handler__IosSafari__SuppressShow = Boolean(shouldSuppress);                                                // <-- Update the suppress flag
        if (TrueVision__Pwa__Handler__IosSafari__SuppressShow && window.TrueVision__Pwa__PromptUi) {
            window.TrueVision__Pwa__PromptUi.hide();                                                                                // <-- Hide if currently showing
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure
// -----------------------------------------------------------------------------

    if (typeof window !== 'undefined') {
        window.TrueVision__Pwa__Handler__IosSafari = {                                                                              // <-- Expose the handler API
            activate        : TrueVision__Pwa__Handler__IosSafari__Activate,
            requestShow     : TrueVision__Pwa__Handler__IosSafari__RequestShow,
            setSuppressed   : TrueVision__Pwa__Handler__IosSafari__SetSuppressed
        };
    }

// endregion -------------------------------------------------------------------

})();
