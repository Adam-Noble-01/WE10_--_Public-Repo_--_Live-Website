// =============================================================================
// TRUEVISION3D - PWA PER-PROJECT MANIFEST BUILDER
// =============================================================================
//
// FILE       : TrueVision__Pwa__Manifest__Builder__.js
// NAMESPACE  : TrueVision3D
// MODULE     : TrueVision__Pwa__Manifest
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Generate a unique web app manifest for the project in the URL
// CREATED    : 27-Aug-2026
//
// DESCRIPTION:
// - ON THE LIVE SITE THE INSTALL IS THE PROJECT APP (v2.190.16, Adam's plan,
//   05-Dec-2026). Installing from TrueVision installs the same app the Project
//   Hub installs: one app per project that opens on the hub, with TrueVision,
//   the drawings and documents inside it. That manifest comes whole from
//   ProjectVision__Pwa__ProjectApp (the hub's folder, loaded before this
//   script in <head>), so both pages offer the identical app.
//       id          -> .../05__ProjectVision__CoreAppCode/index.html?project=RB05
//       start_url   -> the project's hub
//       scope       -> .../na-apps/
//       name        -> "West Farm - Project Vision"
//   It applies where the project app's run policy allows an offer: the web,
//   outside a frame, with a valid project code (or the test switch
//   ?pwa-test=on). On this PC's servers and inside the Studio's frame, and if
//   that module fails to load, TrueVision keeps its own per-project manifest
//   below, exactly as before. Icons installed before v2.190.16 keep their own
//   identity and still open the model.
//
// - THIS IS THE MODULE THAT MAKES EACH CLIENT'S INSTALL UNIQUE.
//
//   TrueVision is one static app serving every project, selected by query
//   string. A single static .webmanifest file would therefore install ONE
//   generic app for everybody, launching at a project-less URL. Instead this
//   module builds the manifest in memory at boot, stamps it with the project
//   from the URL, and injects it as a data: URL manifest link.
//
//   The result, per project:
//       id          -> .../Index.html?project=RB05&project-folder=RB05__WestFarm&year=26
//       start_url   -> the same absolute URL, so the icon opens THAT model
//       name        -> "West Farm - TrueVision 3D"
//       short_name  -> "West Farm"          (the home-screen label)
//
//   Because the manifest id differs per project, a device can hold several
//   TrueVision installs side by side - one per project - without them
//   colliding or overwriting each other.
//
// - Every URL inside the manifest MUST be absolute. A data: URL has no base,
//   so relative paths would fail to resolve. TrueVision__Pwa__Url supplies the
//   absolute forms.
//
// - SAFARI READS THE FIRST MANIFEST LINK AND NEVER LOOKS AGAIN. Since Safari
//   15.4 (WebKit bug 229059) the manifest is fetched the moment the first
//   <link rel="manifest"> with a valid href is parsed, and the result is kept
//   for the life of the page - changing the href afterwards does nothing.
//   Add to Home Screen then launches THAT manifest's start_url; it does not
//   bookmark the page the client is standing on unless there is no manifest
//   at all. Two consequences this module is built around:
//       * Index.html carries NO static manifest link. This module creates the
//         link with its href already set, so the first manifest WebKit meets
//         is the per-project one.
//       * refresh() reaches Chromium only. On Safari the name derived from
//         the project folder at boot is the name that is kept; the launch URL
//         is the same either way, which is the part that matters.
//   The Apple meta tags injected below carry the per-project home-screen label.
//
// - This script is loaded as a BLOCKING classic script in <head> so the
//   manifest link is in the DOM before the browser evaluates installability.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.2.0 (TrueVision3D v2.190.16)
// - On the live site the manifest is the project app's, built by
//   ProjectVision__Pwa__ProjectApp from the project, folder and year in the
//   address: the install opens the Project Hub. TrueVision's own manifest is
//   kept for this PC's servers, the Studio's frame and a missing module.
// - isProjectApp() and describeOffer() tell the install cards which app they
//   are offering and its name.
// - The Home Screen meta tags take the label from the manifest built, so they
//   always match it.
//
// 19-Sep-2026 - Version 1.1.0
// - Fixed every iPhone, iPad and Mac Safari install opening an empty app.
//   Index.html shipped a static link to the fallback manifest, this module
//   then swapped its href for the per-project data: URL - and WebKit had
//   already latched on to the static file, whose start_url is a bare
//   Index.html with no project in it. The static link is gone, and a new link
//   is now given its href BEFORE it joins the document so there is only ever
//   one manifest for WebKit to find.
// - A manifest link that was in the page before this module ran is reported
//   in the console, because on Safari it has already won.
//
// 27-Aug-2026 - Version 1.0.0
// - Initial release.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Manifest Branding Values
    // ------------------------------------------------------------
    const MANIFEST_THEME_COLOUR         = '#172b3a';                                                                                // <-- Noble Architecture brand blue (matches app header)
    const MANIFEST_BACKGROUND_COLOUR    = '#ffffff';                                                                                // <-- Splash background, matches the app canvas
    const MANIFEST_LANGUAGE             = 'en-GB';                                                                                  // <-- UK English
    const MANIFEST_CATEGORIES           = ['business', 'productivity', 'utilities'];                                                // <-- Store category hints
    const MANIFEST_MIME_TYPE            = 'data:application/manifest+json,';                                                        // <-- Data URL prefix for an inline manifest
    const MANIFEST_PRODUCT_NAME         = 'TrueVision 3D';                                                                          // <-- TrueVision's own app, where it is still offered
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Injected Meta Tag Values
    // ------------------------------------------------------------
    const MANIFEST_APPLE_STATUS_BAR     = 'default';                                                                                // <-- Opaque status bar; app header must not slide under it
    const MANIFEST_ELEMENT_ID_PREFIX    = 'TrueVision__Pwa__Manifest__';                                                            // <-- Prefix for every element this module owns
    // ------------------------------------------------------------


    // MODULE VARIABLES | Injection State
    // ------------------------------------------------------------
    let TrueVision__Pwa__Manifest__LastBuiltObject   = null;                                                                        // <-- Last manifest object, kept for diagnostics
    let TrueVision__Pwa__Manifest__UsingFallbackFile = false;                                                                       // <-- True once we have degraded to the static file
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Manifest Construction
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Description Line for This Project
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Manifest__BuildDescription(contextData) {
        if (contextData.displayName) {
            return `Explore the ${contextData.displayName} design in full 3D. `                                                     // <-- Project specific description
                 + 'Walk through the model, look around from any angle and see the scheme as it will be built.';
        }

        return 'Explore Noble Architecture designs in full 3D. '                                                                    // <-- Generic description
             + 'Walk through the model, look around from any angle and see the scheme as it will be built.';
    }
    // ---------------------------------------------------------------


    // FUNCTION | Is This Page Offering the Project App?
    // ------------------------------------------------------------
    // True on the live site with a valid project code; false on this PC's
    // servers, inside the Studio's frame, or when the project app module did
    // not load. The install cards read it to word their offer.
    function TrueVision__Pwa__Manifest__IsProjectApp() {
        const projectApp    = window.ProjectVision__Pwa__ProjectApp || null;                                                        // <-- Loaded from the hub's folder in <head>
        if (!projectApp) return false;                                                                                              // <-- Module missing: TrueVision's own app
        if (!projectApp.isInstallAllowedHere()) return false;                                                                       // <-- Local server or the Studio's frame
        return Boolean(projectApp.readProjectFromLocation().projectCode);                                                           // <-- A real XX00 code in the address
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | The Project App's Input, Read as the Hub Reads It
    // ---------------------------------------------------------------
    // The project, folder and year come from the address alone: no default
    // year is guessed into the start address. The project data's name is used
    // only when the address has no folder.
    function TrueVision__Pwa__Manifest__ProjectAppInput(contextData) {
        const fromAddress   = window.ProjectVision__Pwa__ProjectApp.readProjectFromLocation();                                      // <-- project, project-folder, year
        return {
            projectCode     : fromAddress.projectCode,
            projectFolder   : fromAddress.projectFolder,
            yearCode        : fromAddress.yearCode,
            displayName     : (contextData && contextData.displayName) || null                                                      // <-- Only without a folder
        };
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Build the Project App's Manifest
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Manifest__BuildProjectAppObject(contextData) {
        const projectApp    = window.ProjectVision__Pwa__ProjectApp;                                                                // <-- Checked by IsProjectApp
        return projectApp.buildManifest(TrueVision__Pwa__Manifest__ProjectAppInput(contextData));                                   // <-- The same app the hub offers
    }
    // ---------------------------------------------------------------


    // FUNCTION | Describe the App This Page Offers (for the Install Cards)
    // ------------------------------------------------------------
    // The cards name the app the manifest installs: the project app's name
    // (from the project folder) on the live site, TrueVision's own elsewhere.
    function TrueVision__Pwa__Manifest__DescribeOffer() {
        const contextModule = window.TrueVision__Pwa__ProjectContext || null;                                                       // <-- Project context helper
        const contextData   = contextModule ? contextModule.get() : {};                                                             // <-- Project descriptor

        if (TrueVision__Pwa__Manifest__IsProjectApp()) {
            const projectApp    = window.ProjectVision__Pwa__ProjectApp;                                                            // <-- Checked by IsProjectApp
            const identity      = projectApp.buildIdentity(TrueVision__Pwa__Manifest__ProjectAppInput(contextData));                // <-- The project app's identity
            if (identity) {
                return {
                    isProjectApp    : true,
                    productName     : projectApp.PRODUCT_NAME,                                                                      // <-- "Project Vision"
                    displayName     : identity.displayName,                                                                         // <-- "West Farm"
                    appName         : identity.appName                                                                              // <-- "West Farm - Project Vision"
                };
            }
        }

        return {
            isProjectApp    : false,
            productName     : MANIFEST_PRODUCT_NAME,                                                                                // <-- "TrueVision 3D"
            displayName     : contextData.displayName || null,                                                                      // <-- "West Farm"
            appName         : contextData.appName || MANIFEST_PRODUCT_NAME                                                          // <-- "West Farm - TrueVision 3D"
        };
    }
    // ---------------------------------------------------------------


    // FUNCTION | Build the Complete Manifest Object for the Current Project
    // ------------------------------------------------------------
    function TrueVision__Pwa__Manifest__BuildObject() {
        const urlHelper     = window.TrueVision__Pwa__Url || null;                                                                  // <-- Absolute URL helper
        const contextModule = window.TrueVision__Pwa__ProjectContext || null;                                                       // <-- Project context helper
        if (!urlHelper || !contextModule) return null;                                                                              // <-- Dependencies missing, caller falls back

        const contextData   = contextModule.get();                                                                                  // <-- Project descriptor
        if (TrueVision__Pwa__Manifest__IsProjectApp()) {
            return TrueVision__Pwa__Manifest__BuildProjectAppObject(contextData);                                                   // <-- The live site: the project app
        }

        const launchUrl     = contextModule.getLaunchUrl();                                                                         // <-- Absolute Index.html plus launch query
        const scopeUrl      = urlHelper.getAppRoot();                                                                               // <-- Absolute app root
        const iconUrls      = urlHelper.getIconUrls();                                                                              // <-- Absolute shared icon URLs

        return {
            id                  : launchUrl,                                                                                        // <-- PER-PROJECT IDENTITY (this is the key line)
            name                : contextData.appName,                                                                              // <-- "West Farm - TrueVision 3D"
            short_name          : contextData.shortName,                                                                            // <-- Home-screen label, e.g. "West Farm"
            description         : TrueVision__Pwa__Manifest__BuildDescription(contextData),
            start_url           : launchUrl,                                                                                        // <-- Icon opens straight into this project
            scope               : scopeUrl,                                                                                         // <-- Whole TrueVision app stays in-app
            display             : 'standalone',                                                                                     // <-- No browser chrome
            display_override    : ['standalone', 'minimal-ui', 'browser'],                                                           // <-- Graceful degradation order
            orientation         : 'any',                                                                                            // <-- 3D viewer works in both orientations
            lang                : MANIFEST_LANGUAGE,
            dir                 : 'ltr',
            categories          : MANIFEST_CATEGORIES,
            theme_color         : MANIFEST_THEME_COLOUR,
            background_color    : MANIFEST_BACKGROUND_COLOUR,
            prefer_related_applications : false,
            launch_handler      : {
                client_mode     : 'navigate-existing'                                                                               // <-- Re-use an already open window
            },
            icons               : [
                { src: iconUrls.icon192, sizes: '192x192', type: 'image/png', purpose: 'any'      },
                { src: iconUrls.icon192, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
                { src: iconUrls.icon512, sizes: '512x512', type: 'image/png', purpose: 'any'      },
                { src: iconUrls.icon512, sizes: '512x512', type: 'image/png', purpose: 'maskable' }
            ]
        };
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Encode a Manifest Object as a Data URL
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Manifest__EncodeAsDataUrl(manifestObject) {
        const jsonText      = JSON.stringify(manifestObject);                                                                       // <-- Serialise to JSON
        return `${MANIFEST_MIME_TYPE}${encodeURIComponent(jsonText)}`;                                                              // <-- Percent-encode into a data URL
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | DOM Injection
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Upsert a Meta Tag by Name
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Manifest__UpsertMetaTag(metaName, metaContent) {
        if (!metaContent) return;                                                                                                   // <-- Never write an empty tag

        let metaElement     = document.querySelector(`meta[name="${metaName}"]`);                                                   // <-- Look for an existing tag

        if (!metaElement) {
            metaElement     = document.createElement('meta');                                                                       // <-- Create when absent
            metaElement.setAttribute('name', metaName);
            document.head.appendChild(metaElement);
        }

        metaElement.setAttribute('content', metaContent);                                                                           // <-- Write or overwrite the value
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Upsert the Apple Touch Icon Link
    // ---------------------------------------------------------------
    // iOS ignores SVG apple-touch-icons. The static markup points at the NA
    // SVG favicon, which would leave an installed iPhone icon blank, so this
    // rewrites it to the 192px PNG.
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Manifest__UpsertAppleTouchIcon(iconUrl) {
        if (!iconUrl) return;                                                                                                       // <-- Nothing to point at

        let linkElement     = document.querySelector('link[rel="apple-touch-icon"]');                                               // <-- Look for an existing link

        if (!linkElement) {
            linkElement     = document.createElement('link');                                                                       // <-- Create when absent
            linkElement.setAttribute('rel', 'apple-touch-icon');
            document.head.appendChild(linkElement);
        }

        linkElement.setAttribute('sizes', '192x192');                                                                               // <-- Declare the size explicitly
        linkElement.setAttribute('href', iconUrl);                                                                                  // <-- PNG, not SVG
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Upsert the Manifest Link Element
    // ---------------------------------------------------------------
    // ORDER MATTERS HERE. WebKit fetches a manifest the instant a link with a
    // valid href joins the document, and keeps that one for the life of the
    // page. A new link therefore gets its href BEFORE it is appended, so the
    // only manifest Safari ever meets is the finished per-project one.
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Manifest__UpsertManifestLink(manifestHref) {
        const ownLinkId     = `${MANIFEST_ELEMENT_ID_PREFIX}Link`;                                                                  // <-- Id of the link this module owns
        let linkElement     = document.querySelector('link[rel="manifest"]');                                                       // <-- Look for an existing link

        if (linkElement && linkElement.id !== ownLinkId && linkElement.getAttribute('href')) {
            console.warn('[TrueVision3D PWA] A manifest link was already in the page before the builder ran. '                      // <-- Somebody put a static link back
                       + 'Safari has latched on to it and will ignore the per-project manifest - remove it from Index.html.');
        }

        if (!linkElement) {
            linkElement     = document.createElement('link');                                                                       // <-- Create when absent
            linkElement.setAttribute('rel', 'manifest');
            linkElement.id  = ownLinkId;
            linkElement.setAttribute('href', manifestHref);                                                                         // <-- href first...
            document.head.appendChild(linkElement);                                                                                 // <-- ...then into the document, complete
            return linkElement;
        }

        linkElement.setAttribute('href', manifestHref);                                                                             // <-- Rebuild: Chromium re-reads, Safari does not
        return linkElement;                                                                                                         // <-- Return for callers that need the handle
    }
    // ---------------------------------------------------------------


    // FUNCTION | Fall Back to the Static Manifest File
    // ------------------------------------------------------------
    // Used when the data: URL manifest cannot be built or is blocked by a
    // Content Security Policy manifest-src directive. The generic manifest
    // loses the per-project NAME, but not the project: the static file
    // deliberately carries no start_url, and a manifest without one launches
    // the page it was installed from - query string and all. It used to say
    // "../../Index.html", which installed an app that opened on nothing.
    // Chromium will not raise its own install prompt without a start_url, so
    // on this path the install is by the browser menu only. That is the right
    // way round: a rare missing prompt beats an icon that opens an empty app.
    // ------------------------------------------------------------
    function TrueVision__Pwa__Manifest__UseFallbackFile() {
        if (TrueVision__Pwa__Manifest__UsingFallbackFile) return;                                                                   // <-- Already degraded, nothing to do

        const urlHelper     = window.TrueVision__Pwa__Url || null;                                                                  // <-- Absolute URL helper
        if (!urlHelper) return;                                                                                                     // <-- Cannot resolve the file path

        TrueVision__Pwa__Manifest__UsingFallbackFile = true;                                                                        // <-- Latch so we never bounce back and forth
        TrueVision__Pwa__Manifest__UpsertManifestLink(urlHelper.getFallbackManifestUrl());                                          // <-- Swap the link to the static file
        console.warn('[TrueVision3D PWA] Inline manifest unavailable - using the static fallback manifest.');
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Watch for a CSP Block on the Inline Manifest
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Manifest__WatchForCspBlock() {
        if (typeof document === 'undefined' || !document.addEventListener) return;                                                  // <-- Guard non-DOM contexts

        document.addEventListener('securitypolicyviolation', (violationEvent) => {
            if (violationEvent.violatedDirective !== 'manifest-src') return;                                                        // <-- Only care about manifest blocks
            TrueVision__Pwa__Manifest__UseFallbackFile();                                                                           // <-- Degrade to the static file
        });
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Build and Inject the Per-Project Manifest
    // ------------------------------------------------------------
    function TrueVision__Pwa__Manifest__Apply() {
        if (typeof document === 'undefined') return false;                                                                          // <-- Guard non-DOM contexts

        try {
            const manifestObject = TrueVision__Pwa__Manifest__BuildObject();                                                        // <-- Build for the current project
            if (!manifestObject) {
                TrueVision__Pwa__Manifest__UseFallbackFile();                                                                       // <-- Dependencies missing
                return false;
            }

            if (TrueVision__Pwa__Manifest__UsingFallbackFile) return false;                                                         // <-- Already latched to the static file

            TrueVision__Pwa__Manifest__LastBuiltObject = manifestObject;                                                            // <-- Retain for diagnostics
            TrueVision__Pwa__Manifest__UpsertManifestLink(TrueVision__Pwa__Manifest__EncodeAsDataUrl(manifestObject));              // <-- Inject the inline manifest

            const iconUrls       = window.TrueVision__Pwa__Url.getIconUrls();                                                       // <-- Absolute icon URLs

            TrueVision__Pwa__Manifest__UpsertAppleTouchIcon(iconUrls.icon192);                                                       // <-- iOS home-screen artwork
            TrueVision__Pwa__Manifest__UpsertMetaTag('apple-mobile-web-app-capable', 'yes');                                         // <-- iOS standalone launch
            TrueVision__Pwa__Manifest__UpsertMetaTag('mobile-web-app-capable', 'yes');                                               // <-- Modern equivalent
            TrueVision__Pwa__Manifest__UpsertMetaTag('apple-mobile-web-app-status-bar-style', MANIFEST_APPLE_STATUS_BAR);
            TrueVision__Pwa__Manifest__UpsertMetaTag('apple-mobile-web-app-title', manifestObject.short_name);                        // <-- PER-PROJECT iOS home-screen label, as the manifest
            TrueVision__Pwa__Manifest__UpsertMetaTag('application-name', manifestObject.short_name);                                  // <-- PER-PROJECT Windows / Android label, as the manifest

            return true;                                                                                                            // <-- Inline manifest is live
        } catch (error) {
            console.warn('[TrueVision3D PWA] Manifest injection failed:', error);                                                    // <-- Never break app boot
            TrueVision__Pwa__Manifest__UseFallbackFile();                                                                           // <-- Degrade to the static file
            return false;
        }
    }
    // ---------------------------------------------------------------


    // FUNCTION | Rebuild the Manifest After a Late Project Name Refinement
    // ------------------------------------------------------------
    function TrueVision__Pwa__Manifest__Refresh() {
        if (TrueVision__Pwa__Manifest__UsingFallbackFile) return false;                                                             // <-- Static file in force, nothing to rebuild
        return TrueVision__Pwa__Manifest__Apply();                                                                                  // <-- Rebuild with the current context
    }
    // ---------------------------------------------------------------


    // FUNCTION | Read the Last Built Manifest Object (Diagnostic)
    // ------------------------------------------------------------
    function TrueVision__Pwa__Manifest__GetLastBuilt() {
        return TrueVision__Pwa__Manifest__LastBuiltObject;                                                                          // <-- Expose for console inspection
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure and Bootstrap
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Bootstrap Manifest Injection
    // ---------------------------------------------------------------
    function TrueVision__Pwa__Manifest__Bootstrap() {
        if (typeof window === 'undefined') return;                                                                                  // <-- Guard non-window contexts

        window.TrueVision__Pwa__Manifest = {                                                                                        // <-- Public API surface
            apply           : TrueVision__Pwa__Manifest__Apply,
            refresh         : TrueVision__Pwa__Manifest__Refresh,
            buildObject     : TrueVision__Pwa__Manifest__BuildObject,
            getLastBuilt    : TrueVision__Pwa__Manifest__GetLastBuilt,
            useFallbackFile : TrueVision__Pwa__Manifest__UseFallbackFile,
            isProjectApp    : TrueVision__Pwa__Manifest__IsProjectApp,
            describeOffer   : TrueVision__Pwa__Manifest__DescribeOffer
        };

        TrueVision__Pwa__Manifest__WatchForCspBlock();                                                                              // <-- Arm the CSP degrade path first

        if (document.head) {
            TrueVision__Pwa__Manifest__Apply();                                                                                     // <-- Head already parsed, inject now
            return;
        }

        document.addEventListener('DOMContentLoaded', TrueVision__Pwa__Manifest__Apply, { once: true });                             // <-- Otherwise wait for the DOM
    }
    // ---------------------------------------------------------------


    TrueVision__Pwa__Manifest__Bootstrap();                                                                                          // <-- Kick off bootstrap

// endregion -------------------------------------------------------------------

})();
