// =============================================================================
// PROJECTVISION - PWA SERVICE WORKER REGISTRAR
// =============================================================================
//
// FILE       : ProjectVision__Pwa__ServiceWorker__Registrar__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__ServiceWorker__Registrar
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Register the hub's service worker where the installer runs
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - Registers ProjectVision__Pwa__ServiceWorker__.js (the hub's root, scope the
//   hub's folder) once the page has loaded, so it never competes with the
//   hub's own requests.
// - Only where the installer may run (ProjectVision__Pwa__Url's run policy)
//   and only on a page with a project: on this PC's local server and inside
//   the Studio's frame nothing is registered unless the test switch is on.
// - updateViaCache 'none': the browser checks the worker script against the
//   network on every registration, whatever GitHub Pages' cache headers say,
//   so a change to the worker reaches the next page load.
// - There is no update reload: the worker caches nothing, so an old and a new
//   worker behave the same, and the new one takes over by itself.
// - Never throws: a refused registration (private browsing, blocked storage)
//   costs only Chromium's one-tap offer; the hub's own button still explains
//   the manual route.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - First build, after TrueVision3D's TrueVision__Pwa__ServiceWorker__Registrar__.js,
//   without its precache and update reload.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Registration
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Should This Page Register the Hub's Worker
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__ServiceWorker__Registrar__IsWanted() {
        if (!('serviceWorker' in navigator)) return false;                                                                          // <-- Browser without workers
        if (!window.isSecureContext) return false;                                                                                  // <-- Workers need https (or localhost)
        const urlHelper     = window.ProjectVision__Pwa__Url || null;                                                               // <-- Run policy owner
        const contextModule = window.ProjectVision__Pwa__ProjectContext || null;                                                    // <-- Project context helper
        if (!urlHelper || !contextModule) return false;                                                                             // <-- Modules missing
        if (!urlHelper.isInstallerAllowedHere()) return false;                                                                      // <-- Localhost or framed
        return Boolean(contextModule.get().hasProject);                                                                             // <-- No project, no app to install
    }
    // ---------------------------------------------------------------


    // FUNCTION | Register the Hub's Worker
    // ------------------------------------------------------------
    async function ProjectVision__Pwa__ServiceWorker__Registrar__Register() {
        if (!ProjectVision__Pwa__ServiceWorker__Registrar__IsWanted()) return null;                                                 // <-- Not here

        const urlHelper     = window.ProjectVision__Pwa__Url;                                                                       // <-- Absolute addresses
        const workerUrl     = urlHelper.getServiceWorkerUrl();                                                                      // <-- The hub's worker
        const workerScope   = urlHelper.getServiceWorkerScope();                                                                    // <-- The hub's folder
        if (!workerUrl || !workerScope) return null;                                                                                // <-- Cannot resolve, skip quietly

        try {
            return await navigator.serviceWorker.register(workerUrl, {
                scope           : workerScope,
                updateViaCache  : 'none'                                                                                            // <-- Always check the script against the network
            });
        } catch (error) {
            console.warn('[ProjectVision PWA] Service worker registration failed:', error);                                          // <-- Log, never throw
            return null;
        }
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Bootstrap
// -----------------------------------------------------------------------------

    window.ProjectVision__Pwa__ServiceWorker__Registrar = {
        register    : ProjectVision__Pwa__ServiceWorker__Registrar__Register,
        isWanted    : ProjectVision__Pwa__ServiceWorker__Registrar__IsWanted
    };

    if (document.readyState === 'complete') {
        ProjectVision__Pwa__ServiceWorker__Registrar__Register();                                                                   // <-- Page already loaded
    } else {
        window.addEventListener('load', () => ProjectVision__Pwa__ServiceWorker__Registrar__Register(), { once: true });            // <-- After the hub's own requests
    }

// endregion -------------------------------------------------------------------

})();
