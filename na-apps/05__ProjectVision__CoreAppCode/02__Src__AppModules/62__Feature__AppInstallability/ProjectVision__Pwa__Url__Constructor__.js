// =============================================================================
// PROJECTVISION - PWA URL CONSTRUCTOR
// =============================================================================
//
// FILE       : ProjectVision__Pwa__Url__Constructor__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__Url
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Every absolute address the hub's installer needs, and whether
//              the installer may run on this page at all
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - The project app's own addresses (the hub, its scope, its worker, the icons)
//   come from ProjectVision__Pwa__ProjectApp__.js, their one home; this module
//   adds the installer's files and the run policy, and gives the copied modules
//   the same surface TrueVision's URL constructor gives its own.
// - THE RUN POLICY (Adam's plan, 05-Dec-2026) lives in the project app module
//   too, because TrueVision asks the same question: no offer on this PC's local
//   server or inside the Studio's frame; ?pwa-test=on or localStorage
//   ProjectVision__Pwa__TestSwitch = 'on' turns it on. This module only passes
//   the answers on, and answers "no offer" if that module failed to load.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - First build, after TrueVision3D's TrueVision__Pwa__Url__Constructor__.js
//   (version 1.0.0).
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Installer's Own Files
    // ------------------------------------------------------------
    const PWA_URL_MODULE_PATH           = '02__Src__AppModules/62__Feature__AppInstallability/';                                    // <-- This folder, under the hub's root
    const PWA_URL_FALLBACK_MANIFEST     = 'ProjectVision__Pwa__Manifest__Fallback__.webmanifest';                                   // <-- Static manifest used when the builder cannot run
    // ------------------------------------------------------------


// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Addresses
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Shared Project App Module, or Null
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__Url__ProjectApp() {
        return window.ProjectVision__Pwa__ProjectApp || null;                                                                       // <-- Loaded first in <head>
    }
    // ---------------------------------------------------------------


    // FUNCTION | The Hub's Root Folder and Page
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Url__GetAppRoot() {
        const projectApp    = ProjectVision__Pwa__Url__ProjectApp();                                                                // <-- Shared module
        if (projectApp) return projectApp.getHubRoot();                                                                             // <-- Its one home
        return new URL('./', window.location.href).href;                                                                            // <-- The page's own folder
    }

    function ProjectVision__Pwa__Url__GetAppEntryUrl() {
        const projectApp    = ProjectVision__Pwa__Url__ProjectApp();                                                                // <-- Shared module
        if (projectApp) return projectApp.getHubEntryUrl();                                                                         // <-- Its one home
        return `${ProjectVision__Pwa__Url__GetAppRoot()}index.html`;                                                                // <-- Same file, found locally
    }
    // ---------------------------------------------------------------


    // FUNCTION | The Installer's Folder and Files
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Url__GetModuleRoot() {
        return `${ProjectVision__Pwa__Url__GetAppRoot()}${PWA_URL_MODULE_PATH}`;                                                     // <-- Absolute module folder
    }

    function ProjectVision__Pwa__Url__BuildModuleUrl(relativePath) {
        const cleanRelative = String(relativePath || '').replace(/^\/+/, '');                                                       // <-- Strip leading slashes
        return `${ProjectVision__Pwa__Url__GetModuleRoot()}${cleanRelative}`;                                                       // <-- Onto the module folder
    }

    function ProjectVision__Pwa__Url__GetFallbackManifestUrl() {
        return ProjectVision__Pwa__Url__BuildModuleUrl(PWA_URL_FALLBACK_MANIFEST);                                                  // <-- Static manifest in this folder
    }

    function ProjectVision__Pwa__Url__GetInstallHelpUrl(project, options) {
        const projectApp    = ProjectVision__Pwa__Url__ProjectApp();                                                                // <-- Shared module
        if (projectApp && projectApp.buildInstallHelpUrl) return projectApp.buildInstallHelpUrl(project, options);                  // <-- Per-project, per-device guide URL
        return `${ProjectVision__Pwa__Url__GetAppRoot()}install-app/index.html`;                                                    // <-- Local fallback
    }
    // ---------------------------------------------------------------


    // FUNCTION | The Hub's Service Worker
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Url__GetServiceWorker() {
        const projectApp    = ProjectVision__Pwa__Url__ProjectApp();                                                                // <-- Shared module
        if (!projectApp) return null;                                                                                               // <-- Cannot resolve without it
        return projectApp.getHubServiceWorker();                                                                                    // <-- { url, scope }
    }

    function ProjectVision__Pwa__Url__GetServiceWorkerUrl() {
        const worker        = ProjectVision__Pwa__Url__GetServiceWorker();                                                          // <-- { url, scope } or null
        return worker ? worker.url : null;
    }

    function ProjectVision__Pwa__Url__GetServiceWorkerScope() {
        const worker        = ProjectVision__Pwa__Url__GetServiceWorker();                                                          // <-- { url, scope } or null
        return worker ? worker.scope : null;
    }
    // ---------------------------------------------------------------


    // FUNCTION | The Icons
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Url__GetIconUrls() {
        const projectApp    = ProjectVision__Pwa__Url__ProjectApp();                                                                // <-- Shared module
        if (projectApp) return projectApp.getIconUrls();                                                                            // <-- Its one home
        const iconFolder    = new URL('../01__Assets__NaApps__CommonAssets/NaApps__CommonIcons/', ProjectVision__Pwa__Url__GetAppRoot()).href;
        return {
            icon192         : `${iconFolder}CommonIcon__NaLogoFavicon__PNG-h192px.png`,                                             // <-- 192 x 192 absolute URL
            icon512         : `${iconFolder}CommonIcon__NaLogoFavicon__PNG-h512px.png`                                              // <-- 512 x 512 absolute URL
        };
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Run Policy
// -----------------------------------------------------------------------------

    // FUNCTION | Is This Page on This PC's Own Server?
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Url__IsLocalhost() {
        const projectApp    = ProjectVision__Pwa__Url__ProjectApp();                                                                // <-- Shared module
        return projectApp ? projectApp.isLocalServer() : true;                                                                      // <-- Without it, treat the page as local: no offer
    }
    // ---------------------------------------------------------------


    // FUNCTION | Is This Page Inside Another Page (the Studio's Frame)?
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Url__IsFramed() {
        const projectApp    = ProjectVision__Pwa__Url__ProjectApp();                                                                // <-- Shared module
        if (projectApp) return projectApp.isFramed();                                                                               // <-- Its one home
        try {
            return window.self !== window.top;                                                                                      // <-- Framed when the top is another window
        } catch (error) {
            return true;                                                                                                            // <-- A cross-origin top refuses access
        }
    }
    // ---------------------------------------------------------------


    // FUNCTION | Is the Test Switch On?
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Url__IsTestSwitchOn() {
        const projectApp    = ProjectVision__Pwa__Url__ProjectApp();                                                                // <-- Shared module
        return projectApp ? projectApp.isTestSwitchOn() : false;                                                                    // <-- ?pwa-test=on, or the stored switch
    }
    // ---------------------------------------------------------------


    // FUNCTION | May the Installer Run on This Page?
    // ------------------------------------------------------------
    function ProjectVision__Pwa__Url__IsInstallerAllowedHere() {
        const projectApp    = ProjectVision__Pwa__Url__ProjectApp();                                                                // <-- Shared module
        return projectApp ? projectApp.isInstallAllowedHere() : false;                                                              // <-- No module, no app to offer
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Surface
// -----------------------------------------------------------------------------

    window.ProjectVision__Pwa__Url = {
        getAppRoot              : ProjectVision__Pwa__Url__GetAppRoot,
        getAppEntryUrl          : ProjectVision__Pwa__Url__GetAppEntryUrl,
        getModuleRoot           : ProjectVision__Pwa__Url__GetModuleRoot,
        buildModuleUrl          : ProjectVision__Pwa__Url__BuildModuleUrl,
        getFallbackManifestUrl  : ProjectVision__Pwa__Url__GetFallbackManifestUrl,
        getInstallHelpUrl       : ProjectVision__Pwa__Url__GetInstallHelpUrl,
        getServiceWorkerUrl     : ProjectVision__Pwa__Url__GetServiceWorkerUrl,
        getServiceWorkerScope   : ProjectVision__Pwa__Url__GetServiceWorkerScope,
        getIconUrls             : ProjectVision__Pwa__Url__GetIconUrls,
        isLocalhost             : ProjectVision__Pwa__Url__IsLocalhost,
        isFramed                : ProjectVision__Pwa__Url__IsFramed,
        isTestSwitchOn          : ProjectVision__Pwa__Url__IsTestSwitchOn,
        isInstallerAllowedHere  : ProjectVision__Pwa__Url__IsInstallerAllowedHere
    };

// endregion -------------------------------------------------------------------

})();
