// =============================================================================
// PROJECTVISION - PWA THE PROJECT APP (ONE INSTALLED APP PER PROJECT)
// =============================================================================
//
// FILE       : ProjectVision__Pwa__ProjectApp__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__ProjectApp
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The one home of the per-project app a client installs: its
//              identity, its start address, its scope and its whole manifest
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - Adam, 05-Dec-2026: the install is ProjectVision, "sort of the level above
//   rather than the individual apps". Every page that offers an install builds
//   its manifest here - the Project Hub and TrueVision alike - so a project
//   installs as ONE app whichever page the client installs it from.
// - The identity is keyed on the project CODE alone, as the master index is.
//   The invite email and the per-project redirect page carry no year, a QR code
//   lands in TrueVision with all three: one code, one app, every time.
// - THE NAME COMES FROM THE PROJECT FOLDER. The hub knows the master index's
//   name, TrueVision its project data's, and they differ (JW02 is "Jaws Joint"
//   in the index and "JugglesJoint" in its folder; JH03's index name is just
//   "JH03"). Chromium asks the client to approve any change to an installed
//   app's name, so two pages naming one app differently would ask again and
//   again. The folder is the one name every page has, so it wins; a page's own
//   name is used only when no folder is known.
// - The app opens on the project's hub and covers the whole na-apps folder (its
//   scope), so Project Admin, IdeaVision, PlanVision and TrueVision all open
//   inside the app's window. The rest of the website stays outside it.
// - THE RUN POLICY lives here too, so the hub and TrueVision decide alike:
//   no install offer on this PC's own server or inside the Studio's frame, so
//   it never clashes with the installed Noble Architecture Studio app. The test
//   switch turns it on: ?pwa-test=on for one page load, or localStorage
//   ProjectVision__Pwa__TestSwitch = 'on' until it is removed. *.localhost (the
//   TrueVision MCP's web-path sandbox) counts as the web.
// - Every address is absolute: a data: URL manifest has no base to resolve
//   against. The na-apps root is read from this script's own address, so it is
//   right on any page that loads it.
// - Loaded by the hub (in <head>, blocking), by TrueVision's Index.html (in
//   <head>, blocking, before its manifest builder) and by
//   ProjectVision__ProjectApp__HubButton__.js in the sub-apps. It lives in the
//   hub's folder, outside TrueVision's service worker, so a change here reaches
//   TrueVision on its next page load.
// - NEVER CHANGE THE FORM OF THE ID LIGHTLY. Chromium knows an installed app by
//   its id: a new form makes every page offer a second app, and the icons
//   already installed stop taking manifest updates.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - First build.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Where the Hub Lives
    // ------------------------------------------------------------
    const PROJECT_APP_SCRIPT_URL        = (document.currentScript && document.currentScript.src) || '';                            // <-- This file's own address, read once at load
    const PROJECT_APP_NA_APPS_TOKEN     = 'na-apps';                                                                                // <-- Folder that anchors every Noble app
    const PROJECT_APP_HUB_FOLDER        = '05__ProjectVision__CoreAppCode';                                                         // <-- The hub's folder under na-apps
    const PROJECT_APP_HUB_ENTRY         = 'index.html';                                                                             // <-- The hub's page (lower case on GitHub Pages)
    const PROJECT_APP_HELP_FOLDER       = 'install-app';                                                                            // <-- Illustrated device-by-device install guide folder
    const PROJECT_APP_HELP_ENTRY        = 'index.html';                                                                             // <-- Install guide entry page
    const PROJECT_APP_HUB_WORKER_FILE   = 'ProjectVision__Pwa__ServiceWorker__.js';                                                 // <-- The hub's service worker, at the hub's root
    const PROJECT_APP_ICON_FOLDER       = '01__Assets__NaApps__CommonAssets/NaApps__CommonIcons/';                                  // <-- Shared icon folder under na-apps
    const PROJECT_APP_ICON_192          = 'CommonIcon__NaLogoFavicon__PNG-h192px.png';                                              // <-- 192 x 192 square PNG
    const PROJECT_APP_ICON_512          = 'CommonIcon__NaLogoFavicon__PNG-h512px.png';                                              // <-- 512 x 512 square PNG
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The App's Name and Look
    // ------------------------------------------------------------
    const PROJECT_APP_PRODUCT_NAME      = 'Project Vision';                                                                         // <-- The product, as the hub's header writes it
    const PROJECT_APP_SHORT_NAME_MAX    = 12;                                                                                       // <-- Home Screen labels cut off at about this length
    const PROJECT_APP_THEME_COLOUR      = '#172b3a';                                                                                // <-- Noble Architecture blue, the hub's header
    const PROJECT_APP_BACKGROUND_COLOUR = '#f7f9fb';                                                                                // <-- The hub's page colour, for the splash screen
    const PROJECT_APP_LANGUAGE          = 'en-GB';                                                                                  // <-- UK English
    const PROJECT_APP_CATEGORIES        = ['business', 'productivity'];                                                             // <-- Store category hints
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Query Keys and Their Shapes
    // ------------------------------------------------------------
    const PROJECT_APP_PARAM_CODE        = 'project';                                                                                // <-- ?project=JW02
    const PROJECT_APP_PARAM_FOLDER      = 'project-folder';                                                                         // <-- &project-folder=JW02__JugglesJoint
    const PROJECT_APP_PARAM_YEAR        = 'year';                                                                                   // <-- &year=26
    const PROJECT_APP_CODE_PATTERN      = /^[A-Z]{2}[0-9]{2}$/;                                                                     // <-- XX00, as the hub's own URL system checks it
    const PROJECT_APP_YEAR_PATTERN      = /^[0-9]{2}$/;                                                                             // <-- Two digit year folder
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Run Policy
    // ------------------------------------------------------------
    const PROJECT_APP_LOCAL_HOSTNAMES   = ['localhost', '127.0.0.1', '0.0.0.0'];                                                    // <-- This PC's own servers
    const PROJECT_APP_TEST_PARAM        = 'pwa-test';                                                                               // <-- ?pwa-test=on
    const PROJECT_APP_TEST_STORAGE_KEY  = 'ProjectVision__Pwa__TestSwitch';                                                         // <-- localStorage key, value 'on'
    const PROJECT_APP_TEST_ON           = 'on';                                                                                     // <-- The one value that counts
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    let ProjectVision__Pwa__ProjectApp__NaAppsRoot = null;                                                                          // <-- Resolved once, on first use

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Addresses
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Resolve the na-apps Root from This Script's Address
    // ---------------------------------------------------------------
    // The script sits at <na-apps>/05__ProjectVision__CoreAppCode/02__.../62__.../
    // so everything before the hub's folder is the na-apps root, whichever page
    // loaded it and wherever the site is served.
    function ProjectVision__Pwa__ProjectApp__RootFromScript() {
        if (!PROJECT_APP_SCRIPT_URL) return null;                                                                                   // <-- Inline or unknown script address
        try {
            const scriptUrl     = new URL(PROJECT_APP_SCRIPT_URL, window.location.href);                                            // <-- Absolute script address
            const segments      = scriptUrl.pathname.split('/').filter(Boolean);                                                    // <-- Path segments
            const hubIndex      = segments.indexOf(PROJECT_APP_HUB_FOLDER);                                                         // <-- Where the hub's folder sits
            if (hubIndex < 0) return null;                                                                                          // <-- Not where it should be
            const prefix        = segments.slice(0, hubIndex).join('/');                                                            // <-- Everything above the hub's folder
            return `${scriptUrl.origin}/${prefix ? `${prefix}/` : ''}`;                                                             // <-- Absolute na-apps root with trailing slash
        } catch (error) {
            return null;                                                                                                            // <-- Malformed address, caller falls back
        }
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Resolve the na-apps Root from the Page's Address
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__RootFromPage() {
        const segments      = (window.location.pathname || '/').split('/').filter(Boolean);                                         // <-- Page path segments
        const tokenIndex    = segments.indexOf(PROJECT_APP_NA_APPS_TOKEN);                                                          // <-- The na-apps folder, if in the path
        if (tokenIndex < 0) return `${window.location.origin}/${PROJECT_APP_NA_APPS_TOKEN}/`;                                      // <-- Assume the site's own layout
        return `${window.location.origin}/${segments.slice(0, tokenIndex + 1).join('/')}/`;                                        // <-- Absolute na-apps root with trailing slash
    }
    // ---------------------------------------------------------------


    // FUNCTION | The na-apps Root, Absolute, with a Trailing Slash
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__GetNaAppsRoot() {
        if (!ProjectVision__Pwa__ProjectApp__NaAppsRoot) {
            ProjectVision__Pwa__ProjectApp__NaAppsRoot = ProjectVision__Pwa__ProjectApp__RootFromScript()                           // <-- This script's own address first
                                                      || ProjectVision__Pwa__ProjectApp__RootFromPage();                            // <-- Otherwise the page's address
        }
        return ProjectVision__Pwa__ProjectApp__NaAppsRoot;
    }
    // ---------------------------------------------------------------


    // FUNCTION | The Hub's Folder, Its Page and Its Service Worker
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__GetHubRoot() {
        return `${ProjectVision__Pwa__ProjectApp__GetNaAppsRoot()}${PROJECT_APP_HUB_FOLDER}/`;                                      // <-- Absolute hub folder
    }

    function ProjectVision__Pwa__ProjectApp__GetHubEntryUrl() {
        return `${ProjectVision__Pwa__ProjectApp__GetHubRoot()}${PROJECT_APP_HUB_ENTRY}`;                                           // <-- Absolute hub page
    }

    function ProjectVision__Pwa__ProjectApp__GetInstallHelpEntryUrl() {
        return `${ProjectVision__Pwa__ProjectApp__GetHubRoot()}${PROJECT_APP_HELP_FOLDER}/${PROJECT_APP_HELP_ENTRY}`;               // <-- Absolute install guide page
    }

    function ProjectVision__Pwa__ProjectApp__GetScopeUrl() {
        return ProjectVision__Pwa__ProjectApp__GetNaAppsRoot();                                                                     // <-- Every Noble app stays inside the window
    }

    // A page outside the hub may register this worker too (TrueVision does):
    // Chromium shows its install offer only when a worker with a fetch handler
    // covers the manifest's start address, and the start address is the hub.
    function ProjectVision__Pwa__ProjectApp__GetHubServiceWorker() {
        const hubRoot       = ProjectVision__Pwa__ProjectApp__GetHubRoot();                                                         // <-- Absolute hub folder
        return {
            url             : `${hubRoot}${PROJECT_APP_HUB_WORKER_FILE}`,                                                           // <-- The worker script at the hub's root
            scope           : hubRoot                                                                                               // <-- Its scope: the hub's folder, no wider
        };
    }

    function ProjectVision__Pwa__ProjectApp__GetIconUrls() {
        const iconFolder    = `${ProjectVision__Pwa__ProjectApp__GetNaAppsRoot()}${PROJECT_APP_ICON_FOLDER}`;                       // <-- Shared icon folder
        return {
            icon192         : `${iconFolder}${PROJECT_APP_ICON_192}`,                                                               // <-- 192 x 192 absolute URL
            icon512         : `${iconFolder}${PROJECT_APP_ICON_512}`                                                                // <-- 512 x 512 absolute URL
        };
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Project Values
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Normalise a Project Code, Folder and Year
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__NormaliseCode(value) {
        const trimmed       = String(value || '').trim().toUpperCase();                                                             // <-- jw02 and JW02 are one project
        return PROJECT_APP_CODE_PATTERN.test(trimmed) ? trimmed : null;                                                             // <-- Only a real XX00 code
    }

    function ProjectVision__Pwa__ProjectApp__NormaliseFolder(value) {
        const trimmed       = String(value || '').trim();                                                                           // <-- Folder names are case-sensitive: keep as given
        return trimmed || null;
    }

    function ProjectVision__Pwa__ProjectApp__NormaliseYear(value) {
        const trimmed       = String(value || '').trim();                                                                           // <-- Two digits or nothing
        return PROJECT_APP_YEAR_PATTERN.test(trimmed) ? trimmed : null;
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Turn a Project Folder into a Readable Name
    // ---------------------------------------------------------------
    // "JW02__JugglesJoint" becomes "Juggles Joint", the same rule TrueVision's
    // own project context uses, so both pages name the app alike.
    function ProjectVision__Pwa__ProjectApp__HumaniseFolderName(folderName) {
        if (!folderName) return null;                                                                                               // <-- Nothing to humanise
        let workingText     = String(folderName);                                                                                   // <-- Local copy
        workingText         = workingText.replace(/^[A-Z]{2}\d{2}[_\-\s]*/i, '');                                                   // <-- Strip the leading XX00 code
        workingText         = workingText.replace(/[_\-]+/g, ' ');                                                                  // <-- Underscores and hyphens become spaces
        workingText         = workingText.replace(/([a-z0-9])([A-Z])/g, '$1 $2');                                                   // <-- Split lowerUpper boundaries
        workingText         = workingText.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');                                                // <-- Split ACRONYMWord boundaries
        workingText         = workingText.replace(/\s+/g, ' ').trim();                                                              // <-- Collapse runs of spaces
        return workingText || null;                                                                                                 // <-- Null when only a code was given
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | A Home Screen Label That Fits
    // ---------------------------------------------------------------
    // Strips a leading "The " when needed so "The Demo House" becomes
    // "Demo House" rather than "The".
    function ProjectVision__Pwa__ProjectApp__BuildShortName(displayName) {
        if (!displayName) return PROJECT_APP_PRODUCT_NAME;                                                                          // <-- No project name at all
        if (displayName.length <= PROJECT_APP_SHORT_NAME_MAX) return displayName;                                                   // <-- Fits as it is
        const withoutArticle = displayName.replace(/^The\s+/i, '').trim();                                                          // <-- Drop leading "The " before truncating
        const candidateText  = withoutArticle || displayName;                                                                       // <-- Keep original if only "The"
        if (candidateText.length <= PROJECT_APP_SHORT_NAME_MAX) return candidateText;                                               // <-- Fits without "The "
        const firstWord      = candidateText.split(' ')[0];                                                                         // <-- Prefer one clean word
        if (firstWord.length <= PROJECT_APP_SHORT_NAME_MAX) return firstWord;                                                       // <-- First word fits
        return candidateText.slice(0, PROJECT_APP_SHORT_NAME_MAX).trim();                                                           // <-- Cut as a last resort
    }
    // ---------------------------------------------------------------


    // FUNCTION | Read the Project from the Page's Own Address
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__ReadProjectFromLocation() {
        let searchParams    = null;                                                                                                 // <-- Parsed query
        try {
            searchParams    = new URLSearchParams(window.location.search);                                                          // <-- The page's query string
        } catch (error) {
            searchParams    = new URLSearchParams('');                                                                              // <-- A malformed query must not break boot
        }
        return {
            projectCode     : ProjectVision__Pwa__ProjectApp__NormaliseCode(searchParams.get(PROJECT_APP_PARAM_CODE)),
            projectFolder   : ProjectVision__Pwa__ProjectApp__NormaliseFolder(searchParams.get(PROJECT_APP_PARAM_FOLDER)),
            yearCode        : ProjectVision__Pwa__ProjectApp__NormaliseYear(searchParams.get(PROJECT_APP_PARAM_YEAR))
        };
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Identity and the Manifest
// -----------------------------------------------------------------------------

    // FUNCTION | The Hub's Address for a Project
    // ------------------------------------------------------------
    // The order is fixed (project, project-folder, year) and only what is known
    // is written: the hub finds the rest in the master index.
    function ProjectVision__Pwa__ProjectApp__BuildHubUrl(project) {
        const projectCode   = ProjectVision__Pwa__ProjectApp__NormaliseCode(project && project.projectCode);                        // <-- Required
        if (!projectCode) return null;                                                                                              // <-- No project, no hub address
        const projectFolder = ProjectVision__Pwa__ProjectApp__NormaliseFolder(project.projectFolder);                               // <-- Optional
        const yearCode      = ProjectVision__Pwa__ProjectApp__NormaliseYear(project.yearCode);                                      // <-- Optional

        const queryParts    = [`${PROJECT_APP_PARAM_CODE}=${encodeURIComponent(projectCode)}`];                                     // <-- ?project=
        if (projectFolder) queryParts.push(`${PROJECT_APP_PARAM_FOLDER}=${encodeURIComponent(projectFolder)}`);                     // <-- &project-folder=
        if (yearCode)      queryParts.push(`${PROJECT_APP_PARAM_YEAR}=${encodeURIComponent(yearCode)}`);                            // <-- &year=
        return `${ProjectVision__Pwa__ProjectApp__GetHubEntryUrl()}?${queryParts.join('&')}`;                                      // <-- Absolute hub address
    }
    // ---------------------------------------------------------------


    // FUNCTION | Detect Which Guide Platform and Sub-Device Fit This Visitor
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__DetectGuideTarget() {
        const ua            = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
        const platformStr   = (typeof navigator !== 'undefined' && navigator.platform) || '';
        const touchPoints   = Number((typeof navigator !== 'undefined' && navigator.maxTouchPoints) || 0);
        const isIpadAsMac   = (platformStr === 'MacIntel' || /Macintosh/.test(ua)) && touchPoints > 1;
        const isIpad        = /iPad/.test(ua) || isIpadAsMac;
        const isIos         = isIpad || /iPhone|iPod/.test(ua);

        if (isIos) {
            return { device: 'ios', sub: isIpad ? 'ipad' : 'iphone' };
        }

        if (/Android/i.test(ua)) {
            const uaDataMobile  = (typeof navigator !== 'undefined' && navigator.userAgentData && typeof navigator.userAgentData.mobile === 'boolean')
                ? navigator.userAgentData.mobile
                : null;
            const minScreenSide = (typeof window !== 'undefined' && window.screen)
                ? Math.min(Number(window.screen.width || 0), Number(window.screen.height || 0))
                : 0;
            const isAndroidTab  = !/Mobile/i.test(ua) || /Tablet/i.test(ua) || uaDataMobile === false || minScreenSide >= 600;
            return { device: 'android', sub: isAndroidTab ? 'tablet' : 'phone' };
        }

        if (/Macintosh/.test(ua) && !isIpadAsMac) {
            const isChromiumMac = /(Chrome|Chromium)\/\d|Edg\/|OPR\//.test(ua);
            return { device: 'mac', sub: isChromiumMac ? 'chrome' : 'safari' };
        }

        return { device: 'windows', sub: 'win11' };
    }
    // ---------------------------------------------------------------


    // FUNCTION | The Illustrated Install Guide Address for This Project & Device
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__BuildInstallHelpUrl(project, options) {
        const fromAddress   = ProjectVision__Pwa__ProjectApp__ReadProjectFromLocation();
        const source        = project || {};
        const opts          = options || {};
        const projectCode   = ProjectVision__Pwa__ProjectApp__NormaliseCode(source.projectCode || fromAddress.projectCode);
        const projectFolder = ProjectVision__Pwa__ProjectApp__NormaliseFolder(source.projectFolder || fromAddress.projectFolder);
        const yearCode      = ProjectVision__Pwa__ProjectApp__NormaliseYear(source.yearCode || fromAddress.yearCode);
        const detected      = ProjectVision__Pwa__ProjectApp__DetectGuideTarget();
        const deviceToken   = String(opts.device || detected.device || '').trim();
        const subToken      = String(opts.sub || detected.sub || '').trim();

        const queryParts    = [];
        if (projectCode)   queryParts.push(`${PROJECT_APP_PARAM_CODE}=${encodeURIComponent(projectCode)}`);
        if (projectFolder) queryParts.push(`${PROJECT_APP_PARAM_FOLDER}=${encodeURIComponent(projectFolder)}`);
        if (yearCode)      queryParts.push(`${PROJECT_APP_PARAM_YEAR}=${encodeURIComponent(yearCode)}`);
        if (deviceToken)   queryParts.push(`device=${encodeURIComponent(deviceToken)}`);
        if (subToken)      queryParts.push(`sub=${encodeURIComponent(subToken)}`);

        const baseHelpUrl   = ProjectVision__Pwa__ProjectApp__GetInstallHelpEntryUrl();
        return queryParts.length > 0 ? `${baseHelpUrl}?${queryParts.join('&')}` : baseHelpUrl;
    }
    // ---------------------------------------------------------------


    // FUNCTION | The Project App's Identity
    // ------------------------------------------------------------
    // Returns null when there is no valid project code: a page with no project
    // has no app to offer.
    function ProjectVision__Pwa__ProjectApp__BuildIdentity(project) {
        const projectCode   = ProjectVision__Pwa__ProjectApp__NormaliseCode(project && project.projectCode);                        // <-- The key of the whole identity
        if (!projectCode) return null;                                                                                              // <-- No project, no app

        const projectFolder = ProjectVision__Pwa__ProjectApp__NormaliseFolder(project.projectFolder);                               // <-- Optional
        const yearCode      = ProjectVision__Pwa__ProjectApp__NormaliseYear(project.yearCode);                                      // <-- Optional
        const givenName     = String(project.displayName || '').trim();                                                             // <-- A name the page already knows
        const displayName   = ProjectVision__Pwa__ProjectApp__HumaniseFolderName(projectFolder)                                     // <-- The folder first: every page names the app alike
                           || givenName                                                                                             // <-- Then the page's own name
                           || projectCode;                                                                                          // <-- Then the bare code

        return {
            projectCode     : projectCode,
            id              : `${ProjectVision__Pwa__ProjectApp__GetHubEntryUrl()}?${PROJECT_APP_PARAM_CODE}=${encodeURIComponent(projectCode)}`,   // <-- ONE APP PER PROJECT CODE (the key line)
            startUrl        : ProjectVision__Pwa__ProjectApp__BuildHubUrl({ projectCode, projectFolder, yearCode }),                // <-- The icon opens the project's hub
            scopeUrl        : ProjectVision__Pwa__ProjectApp__GetScopeUrl(),                                                        // <-- Every Noble app inside the window
            displayName     : displayName,                                                                                          // <-- "Juggles Joint"
            appName         : `${displayName} - ${PROJECT_APP_PRODUCT_NAME}`,                                                       // <-- "Juggles Joint - Project Vision"
            shortName       : ProjectVision__Pwa__ProjectApp__BuildShortName(displayName),                                          // <-- Home Screen label
            description     : `${displayName} with Noble Architecture: your drawings, documents, 3D model and presentation board in one place.`
        };
    }
    // ---------------------------------------------------------------


    // FUNCTION | The Whole Manifest for a Project
    // ------------------------------------------------------------
    // The hub's manifest builder and TrueVision's both inject exactly this, so
    // the app a client gets is the same whichever page they installed it from.
    function ProjectVision__Pwa__ProjectApp__BuildManifest(project) {
        const identity      = ProjectVision__Pwa__ProjectApp__BuildIdentity(project);                                               // <-- The identity, or null
        if (!identity) return null;                                                                                                 // <-- No project, no manifest
        const iconUrls      = ProjectVision__Pwa__ProjectApp__GetIconUrls();                                                        // <-- Absolute icon addresses

        return {
            id                  : identity.id,                                                                                      // <-- Per-project identity
            name                : identity.appName,
            short_name          : identity.shortName,
            description         : identity.description,
            start_url           : identity.startUrl,                                                                                // <-- Opens on the project's hub
            scope               : identity.scopeUrl,                                                                                // <-- The whole na-apps folder
            display             : 'standalone',                                                                                     // <-- No browser bars
            display_override    : ['standalone', 'minimal-ui', 'browser'],                                                          // <-- Graceful degradation order
            orientation         : 'any',
            lang                : PROJECT_APP_LANGUAGE,
            dir                 : 'ltr',
            categories          : PROJECT_APP_CATEGORIES,
            theme_color         : PROJECT_APP_THEME_COLOUR,
            background_color    : PROJECT_APP_BACKGROUND_COLOUR,
            prefer_related_applications : false,
            launch_handler      : {
                client_mode     : 'navigate-existing'                                                                               // <-- Re-use an open window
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

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Where the Page Is Running
// -----------------------------------------------------------------------------

    // FUNCTION | Is This Page Running Inside an Installed App?
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__IsRunningInstalled() {
        if (typeof window === 'undefined') return false;                                                                            // <-- Guard non-window contexts
        const matches       = (query) => Boolean(window.matchMedia && window.matchMedia(query).matches);                            // <-- Media query probe
        return matches('(display-mode: standalone)')                                                                                // <-- Installed app window
            || matches('(display-mode: minimal-ui)')                                                                                // <-- Standalone-like
            || matches('(display-mode: fullscreen)')                                                                                // <-- Standalone-like
            || matches('(display-mode: window-controls-overlay)')                                                                   // <-- Windows and macOS desktop app shell
            || (window.navigator && window.navigator.standalone === true);                                                          // <-- iPhone and iPad Home Screen app
    }
    // ---------------------------------------------------------------


    // FUNCTION | Is This Page Inside Another Page (the Local Studio's Frame)?
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__IsFramed() {
        try {
            return window.self !== window.top;                                                                                      // <-- Framed when the top is another window
        } catch (error) {
            return true;                                                                                                            // <-- A cross-origin top refuses access: framed
        }
    }
    // ---------------------------------------------------------------


    // FUNCTION | Is This Page on This PC's Own Server?
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__IsLocalServer() {
        if (typeof window === 'undefined') return false;                                                                            // <-- Guard non-window contexts
        if (window.location.protocol === 'file:') return true;                                                                      // <-- Opened from disk
        return PROJECT_APP_LOCAL_HOSTNAMES.indexOf(window.location.hostname || '') !== -1;                                          // <-- localhost, 127.0.0.1, 0.0.0.0
    }
    // ---------------------------------------------------------------


    // FUNCTION | Is the Install Test Switch On?
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectApp__IsTestSwitchOn() {
        try {
            const fromQuery = new URLSearchParams(window.location.search).get(PROJECT_APP_TEST_PARAM);                              // <-- ?pwa-test=on
            if (fromQuery === PROJECT_APP_TEST_ON) return true;
        } catch (error) { /* a malformed query is not a switch */ }
        try {
            return window.localStorage.getItem(PROJECT_APP_TEST_STORAGE_KEY) === PROJECT_APP_TEST_ON;                               // <-- Kept until removed
        } catch (error) {
            return false;                                                                                                           // <-- Storage blocked: switch off
        }
    }
    // ---------------------------------------------------------------


    // FUNCTION | May This Page Offer the Project App?
    // ------------------------------------------------------------
    // The hub's installer and TrueVision's both ask this before they build the
    // project app's manifest or register the hub's worker.
    function ProjectVision__Pwa__ProjectApp__IsInstallAllowedHere() {
        if (ProjectVision__Pwa__ProjectApp__IsTestSwitchOn()) return true;                                                          // <-- Testing, anywhere
        if (ProjectVision__Pwa__ProjectApp__IsFramed()) return false;                                                               // <-- Inside the Studio's frame
        if (ProjectVision__Pwa__ProjectApp__IsLocalServer()) return false;                                                          // <-- Adam's own server: the Studio app is installed there
        return true;                                                                                                                // <-- The live site
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Surface
// -----------------------------------------------------------------------------

    window.ProjectVision__Pwa__ProjectApp = Object.freeze({
        PRODUCT_NAME            : PROJECT_APP_PRODUCT_NAME,
        getNaAppsRoot           : ProjectVision__Pwa__ProjectApp__GetNaAppsRoot,
        getHubRoot              : ProjectVision__Pwa__ProjectApp__GetHubRoot,
        getHubEntryUrl          : ProjectVision__Pwa__ProjectApp__GetHubEntryUrl,
        getInstallHelpEntryUrl  : ProjectVision__Pwa__ProjectApp__GetInstallHelpEntryUrl,
        getScopeUrl             : ProjectVision__Pwa__ProjectApp__GetScopeUrl,
        getHubServiceWorker     : ProjectVision__Pwa__ProjectApp__GetHubServiceWorker,
        getIconUrls             : ProjectVision__Pwa__ProjectApp__GetIconUrls,
        normaliseProjectCode    : ProjectVision__Pwa__ProjectApp__NormaliseCode,
        humaniseFolderName      : ProjectVision__Pwa__ProjectApp__HumaniseFolderName,
        readProjectFromLocation : ProjectVision__Pwa__ProjectApp__ReadProjectFromLocation,
        detectGuideTarget       : ProjectVision__Pwa__ProjectApp__DetectGuideTarget,
        buildHubUrl             : ProjectVision__Pwa__ProjectApp__BuildHubUrl,
        buildInstallHelpUrl     : ProjectVision__Pwa__ProjectApp__BuildInstallHelpUrl,
        buildIdentity           : ProjectVision__Pwa__ProjectApp__BuildIdentity,
        buildManifest           : ProjectVision__Pwa__ProjectApp__BuildManifest,
        isRunningInstalled      : ProjectVision__Pwa__ProjectApp__IsRunningInstalled,
        isFramed                : ProjectVision__Pwa__ProjectApp__IsFramed,
        isLocalServer           : ProjectVision__Pwa__ProjectApp__IsLocalServer,
        isTestSwitchOn          : ProjectVision__Pwa__ProjectApp__IsTestSwitchOn,
        isInstallAllowedHere    : ProjectVision__Pwa__ProjectApp__IsInstallAllowedHere
    });

// endregion -------------------------------------------------------------------

})();
