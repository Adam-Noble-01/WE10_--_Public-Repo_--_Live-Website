// =============================================================================
// TRUEVISION3D - PWA SERVICE WORKER REGISTRAR
// =============================================================================
//
// FILE       : TrueVision__Pwa__ServiceWorker__Registrar__.js
// NAMESPACE  : TrueVision3D
// MODULE     : TrueVision__Pwa__ServiceWorker__Registrar
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Register the TrueVision service worker and manage its updates
// CREATED    : 27-Aug-2026
//
// DESCRIPTION:
// - A service worker with a fetch handler is a hard requirement for Chromium
//   to fire beforeinstallprompt, so without this module there is no install
//   offer on Android or on the desktop at all.
// - Reads the script URL and scope from TrueVision__Pwa__Url so all path
//   resolution stays in one place.
// - Skips registration on non-secure origins (file://, remote http://) to
//   avoid the well-known browser warning.
// - Bridges the controllerchange event to a guarded, idle-aware reload: when a
//   NEWER worker replaces the one already running the page, the page reloads
//   exactly once (sessionStorage guard) so the module graph stays consistent.
//   The very first worker claiming an uncontrolled page is not an update and
//   does not reload - see BridgeControllerChange. The reload is
//   held back while a model load is in flight, because yanking the page out
//   from under a client watching a 200 MB model download would be brutal, and
//   while the Layout Editor holds unsaved work, because it would take that
//   work with it.
// - When the page offers the project app (v2.190.16, TrueVision__Pwa__Manifest
//   .isProjectApp()), it also registers the Project Hub's own service worker.
//   That app's start address is the hub, and Chromium offers an install only
//   when a worker with a fetch handler covers the start address. The hub's
//   worker caches nothing; registering it from here is allowed because its
//   scope, the hub's folder, sits inside its own script's folder.
// - Ships two recovery routes for a stale install:
//       window.TrueVision__Pwa__ClearCache()   - wipe caches and workers
//       window.TrueVision__Pwa__PurgeApp()     - the above plus local storage
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.4.1 (TrueVision3D v2.190.40)
// - ClearCacheAndReload also deletes TrueVision3D__SceneAssets__TempCache
//   IndexedDB so Purge App Cache and Bust Caches clear the temporary asset
//   browser cache cleanly.
//
// 05-Dec-2026 - Version 1.4.0 (TrueVision3D v2.190.16)
// - Registers the Project Hub's service worker as well when the page offers
//   the project app, so Chromium can offer the install from TrueVision. Best
//   effort: a failure is logged and TrueVision's own worker is unaffected.
//
// 29-Sep-2026 - Version 1.3.0
// - The worker is registered with updateViaCache 'none'. Its logic lives in
//   an imported script, and with the default ('imports') the update check
//   took that script from the HTTP cache, fresh for four hours on the live
//   site (Cloudflare's max-age=14400) - so a PWA_SW_VERSION_TOKEN bump could
//   go unseen for up to four hours, and so could the stale-while-revalidate
//   fix in worker logic 1.9.54. Now each check revalidates the logic with the
//   server. Seen on a test origin: the logic changed on the server, and ten
//   minutes of loads later the update checks had asked only for the stub.
//
// 19-Sep-2026 - Version 1.2.0
// - The update reload no longer fires on a FIRST install. clients.claim()
//   raises controllerchange on a page nothing was controlling, and the bridge
//   treated that as an update: every first visit loaded the model, then
//   reloaded and loaded it again. A Home Screen icon on iOS has its own empty
//   storage, so for an installed iPad app that was every first launch. The
//   bridge now samples navigator.serviceWorker.controller before registering
//   and lets the first claim through; any change after that is a real update
//   and reloads as before.
//
// 19-Sep-2026 - Version 1.1.0
// - The idle check now also holds the update reload back while the Layout
//   Editor has unsaved sheets or an unsynced specification, read through
//   window.TrueVision__Pwa__HasUnsavedWork. This reload asks nothing before it
//   happens, and the editor's new close guard would have raised the browser's
//   leave-site question over the top of it - an unexplained dialog mid-session.
//   The poll still gives up after its timeout; the update lands on the next
//   fresh load.
//
// 27-Aug-2026 - Version 1.0.0
// - Initial release, ported from the ValeVision3D / Whitecardopedia PWA stack.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module State and Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Reload Guard Timings
    // ------------------------------------------------------------
    const REGISTRAR_RELOAD_SESSION_KEY      = 'naTrueVision__Pwa__SwReloadDone';                                                    // <-- sessionStorage guard key
    const REGISTRAR_RELOAD_POLL_MAX_MS      = 45000;                                                                                // <-- Give up waiting for idle after this
    const REGISTRAR_RELOAD_POLL_INTERVAL_MS = 750;                                                                                  // <-- Idle poll interval
    // ------------------------------------------------------------


    // MODULE VARIABLES | Registration State Cache
    // ------------------------------------------------------------
    let TrueVision__Pwa__ServiceWorker__Registrar__Started      = false;                                                            // <-- Idempotent boot flag
    let TrueVision__Pwa__ServiceWorker__Registrar__Registration = null;                                                             // <-- Active ServiceWorkerRegistration
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Determine Whether Registration Is Allowed Here
    // ---------------------------------------------------------------
    function TrueVision__Pwa__ServiceWorker__Registrar__IsRegistrationAllowed() {
        if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;                                      // <-- API unavailable
        if (typeof window === 'undefined') return false;                                                                            // <-- Non-window context

        const protocol      = window.location.protocol;                                                                             // <-- Page protocol
        const hostname      = window.location.hostname;                                                                             // <-- Page hostname

        if (protocol === 'https:') return true;                                                                                     // <-- HTTPS is always allowed
        if (protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0')) return true;  // <-- Localhost dev is allowed
        return false;                                                                                                               // <-- Block file:// and remote http://
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Resolve the Service Worker URL and Scope
    // ---------------------------------------------------------------
    function TrueVision__Pwa__ServiceWorker__Registrar__ResolveTargets() {
        const urlHelper     = window.TrueVision__Pwa__Url || null;                                                                  // <-- Absolute URL helper
        if (!urlHelper) return null;                                                                                                // <-- No helper available, bail

        const scriptUrl     = urlHelper.getServiceWorkerUrl();                                                                      // <-- Absolute SW script URL
        const scopeUrl      = urlHelper.getServiceWorkerScope();                                                                    // <-- Scope URL

        if (!scriptUrl || !scopeUrl) return null;                                                                                   // <-- Validate the output
        return { url: scriptUrl, scope: scopeUrl };                                                                                 // <-- Composite descriptor
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Is There Unsaved Editor Work
    // ---------------------------------------------------------------
    // The Layout Editor's auto save publishes this once it knows whether the
    // session may edit at all. Sheets and the project specification both count.
    // ---------------------------------------------------------------
    function TrueVision__Pwa__ServiceWorker__Registrar__HasUnsavedWork() {
        const probe = window.TrueVision__Pwa__HasUnsavedWork;                                                                       // <-- Published by the Layout Editor auto save
        if (typeof probe !== 'function') return false;                                                                              // <-- Editor not initialised: nothing to protect

        try { return probe() === true; } catch (error) { return false; }                                                            // <-- A broken probe must not wedge updates forever
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Is a Model Load Currently In Flight
    // ---------------------------------------------------------------
    // Three signals, any of which means "do not reload right now":
    //   * an explicit flag any module can raise
    //   * the boot loading overlay still being on screen
    //   * unsaved work open in the Layout Editor
    //
    // The third joined the other two because this reload asks nothing before
    // it happens. Yanking the page out from under a client watching a 200 MB
    // model download would be brutal; doing it to an architect halfway through
    // laying out a sheet would take the work with it. The close guard would
    // raise the browser's leave-site question over the top of it, which is an
    // unexplained dialog in the middle of a drawing session - worse than the
    // update simply waiting. The poll gives up after its timeout either way,
    // and the new worker takes over on the next fresh load.
    // ---------------------------------------------------------------
    function TrueVision__Pwa__ServiceWorker__Registrar__IsLoadInFlight() {
        if (window.TrueVision__Pwa__IsLoadingActive === true) return true;                                                          // <-- Explicit flag raised by the app

        const loadingOverlay = document.getElementById('loadingOverlay');                                                           // <-- Boot loading overlay
        if (loadingOverlay && !loadingOverlay.classList.contains('hidden')
            && loadingOverlay.style.display !== 'none') {
            return true;                                                                                                            // <-- Still booting
        }

        if (TrueVision__Pwa__ServiceWorker__Registrar__HasUnsavedWork()) return true;                                               // <-- Drawing work the project has not been told about

        return false;                                                                                                               // <-- Safe to reload
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Bridge controllerchange to a Guarded Idle Reload
    // ---------------------------------------------------------------
    // controllerchange fires for TWO different reasons and only one of them
    // wants a reload:
    //   UPDATE        - a worker was already running this page and a newer one
    //                   has taken over. The page may be holding modules from
    //                   the old cache, so reload for a consistent graph.
    //   FIRST INSTALL - nothing was controlling the page; the very first
    //                   worker has just claimed it. Every module on screen
    //                   came straight off the network in one go, so there is
    //                   nothing stale to replace and a reload only throws away
    //                   a model the client has just finished downloading.
    // A Home Screen icon on iOS starts with storage of its own, empty, so its
    // first launch is ALWAYS a first install - which made the first thing an
    // installed app did, once the model was up, restart itself.
    // ---------------------------------------------------------------
    function TrueVision__Pwa__ServiceWorker__Registrar__BridgeControllerChange() {
        if (!navigator.serviceWorker) return;                                                                                       // <-- Guard: SW not available

        let pageIsControlled = Boolean(navigator.serviceWorker.controller);                                                         // <-- Sampled before registration can change it

        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (!pageIsControlled) {
                pageIsControlled = true;                                                                                            // <-- Any later change on this page IS an update
                console.log('[TrueVision3D PWA] First service worker has taken control - no reload needed.');
                return;                                                                                                             // <-- First install, not an update
            }

            try {
                if (sessionStorage.getItem(REGISTRAR_RELOAD_SESSION_KEY)) return;                                                   // <-- Already reloaded this session
                sessionStorage.setItem(REGISTRAR_RELOAD_SESSION_KEY, '1');                                                          // <-- Mark before any async work
            } catch (error) {
                // Storage blocked; the in-page flag below still prevents a loop within this page load
            }

            let elapsedMs   = 0;                                                                                                    // <-- Accumulated polling time

            function TrueVision__Pwa__ServiceWorker__Registrar__AttemptReload() {
                if (!TrueVision__Pwa__ServiceWorker__Registrar__IsLoadInFlight()) {
                    console.log('[TrueVision3D PWA] New service worker active - reloading for a consistent module graph.');
                    window.location.reload();                                                                                       // <-- Safe to reload now
                    return;
                }

                elapsedMs += REGISTRAR_RELOAD_POLL_INTERVAL_MS;
                if (elapsedMs >= REGISTRAR_RELOAD_POLL_MAX_MS) {
                    console.warn('[TrueVision3D PWA] Page still busy or holding unsaved work after 45s - skipping the update reload.');
                    return;                                                                                                         // <-- Give up rather than interrupt a load
                }

                setTimeout(TrueVision__Pwa__ServiceWorker__Registrar__AttemptReload, REGISTRAR_RELOAD_POLL_INTERVAL_MS);            // <-- Poll again
            }

            TrueVision__Pwa__ServiceWorker__Registrar__AttemptReload();                                                             // <-- Start the poll loop immediately
        });
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Recovery Helpers
// -----------------------------------------------------------------------------

    // FUNCTION | Wipe Every Cache and Service Worker, Then Reload
    // ------------------------------------------------------------
    async function TrueVision__Pwa__ServiceWorker__Registrar__ClearCacheAndReload() {
        try {
            if (typeof caches !== 'undefined') {
                const cacheNames = await caches.keys();                                                                             // <-- Enumerate every cache bucket
                await Promise.all(cacheNames.map(cacheName => caches.delete(cacheName)));                                           // <-- Drop them all
            }

            if (navigator.serviceWorker) {
                const registrations = await navigator.serviceWorker.getRegistrations();                                             // <-- Enumerate every worker
                await Promise.all(registrations.map(registration => registration.unregister()));                                    // <-- Unregister them all
            }

            if (typeof indexedDB !== 'undefined' && indexedDB && typeof indexedDB.deleteDatabase === 'function') {
                await new Promise((resolve) => {
                    const req = indexedDB.deleteDatabase('TrueVision3D__SceneAssets__TempCache');
                    req.onsuccess = () => resolve();
                    req.onerror   = () => resolve();
                    req.onblocked = () => resolve();
                });
            }

            try { sessionStorage.removeItem(REGISTRAR_RELOAD_SESSION_KEY); } catch (error) { /* storage blocked */ }                 // <-- Allow one reload after the reset

            console.log('[TrueVision3D PWA] Caches and service workers cleared - reloading.');
        } catch (error) {
            console.warn('[TrueVision3D PWA] Cache clear failed:', error);                                                          // <-- Log, then reload anyway
        }

        window.location.reload();                                                                                                   // <-- Fresh start
    }
    // ---------------------------------------------------------------


    // FUNCTION | Full App Purge Including Local Storage, Then Reload
    // ------------------------------------------------------------
    async function TrueVision__Pwa__ServiceWorker__Registrar__PurgeAppAndReload() {
        try {
            if (typeof window.localStorage !== 'undefined') window.localStorage.clear();                                            // <-- Drop saved app state
            if (typeof window.sessionStorage !== 'undefined') window.sessionStorage.clear();                                        // <-- Drop session flags
        } catch (error) {
            console.warn('[TrueVision3D PWA] Storage purge failed:', error);                                                        // <-- Log, continue to the cache wipe
        }

        await TrueVision__Pwa__ServiceWorker__Registrar__ClearCacheAndReload();                                                     // <-- Then wipe caches and reload
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Register the Service Worker
    // ------------------------------------------------------------
    function TrueVision__Pwa__ServiceWorker__Registrar__Register() {
        if (TrueVision__Pwa__ServiceWorker__Registrar__Started) return;                                                             // <-- Idempotent guard
        TrueVision__Pwa__ServiceWorker__Registrar__Started = true;

        if (!TrueVision__Pwa__ServiceWorker__Registrar__IsRegistrationAllowed()) {
            console.log('[TrueVision3D PWA] Service worker not registered - insecure origin or unsupported browser.');
            return;
        }

        const targets   = TrueVision__Pwa__ServiceWorker__Registrar__ResolveTargets();                                              // <-- Resolve the script URL and scope
        if (!targets) {
            console.warn('[TrueVision3D PWA] Service worker targets could not be resolved.');
            return;
        }

        TrueVision__Pwa__ServiceWorker__Registrar__BridgeControllerChange();                                                        // <-- Arm the update reload bridge

        // updateViaCache 'none'. The worker's logic is a script the stub imports,
        // and by default ('imports') the browser's update check - and a new
        // worker's install - take imported scripts from the HTTP cache, which
        // the live site marks fresh for four hours (max-age=14400). A token bump
        // in the logic file then went unseen for up to four hours: the check
        // compared the unchanged stub and the cached logic and found nothing new.
        // With 'none' the logic is revalidated with the server on every check, a
        // 304 when it has not changed. A registration made with the default is
        // switched over, and checked, the next time this runs.
        navigator.serviceWorker.register(targets.url, { scope: targets.scope, updateViaCache: 'none' })
            .then((registration) => {
                TrueVision__Pwa__ServiceWorker__Registrar__Registration = registration;                                             // <-- Retain the registration
                console.log(`[TrueVision3D PWA] Service worker registered. Scope: ${registration.scope}`);
                registration.update();                                                                                              // <-- Ask for a freshness check on every boot
            })
            .catch((error) => {
                console.warn('[TrueVision3D PWA] Service worker registration failed:', error);                                       // <-- Never break app boot
            });

        TrueVision__Pwa__ServiceWorker__Registrar__RegisterHubWorker();                                                             // <-- The project app's start address too
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Register the Project Hub's Worker for the Project App
    // ---------------------------------------------------------------
    function TrueVision__Pwa__ServiceWorker__Registrar__RegisterHubWorker() {
        const manifestModule = window.TrueVision__Pwa__Manifest || null;                                                            // <-- Knows which app this page offers
        const projectApp     = window.ProjectVision__Pwa__ProjectApp || null;                                                       // <-- The hub worker's address
        if (!manifestModule || typeof manifestModule.isProjectApp !== 'function') return;                                           // <-- Older builder: nothing to do
        if (!projectApp || !manifestModule.isProjectApp()) return;                                                                  // <-- TrueVision's own app here

        const hubWorker      = projectApp.getHubServiceWorker();                                                                    // <-- { url, scope }
        navigator.serviceWorker.register(hubWorker.url, { scope: hubWorker.scope, updateViaCache: 'none' })
            .then((registration) => {
                console.log(`[TrueVision3D PWA] Project Hub worker registered for the project app. Scope: ${registration.scope}`);
            })
            .catch((error) => {
                console.warn('[TrueVision3D PWA] Project Hub worker registration failed:', error);                                   // <-- The install falls back to the browser menu
            });
    }
    // ---------------------------------------------------------------


    // FUNCTION | Get the Active Registration (Diagnostic)
    // ------------------------------------------------------------
    function TrueVision__Pwa__ServiceWorker__Registrar__GetRegistration() {
        return TrueVision__Pwa__ServiceWorker__Registrar__Registration;                                                             // <-- Expose for console inspection
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Global Exposure and Bootstrap
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Bootstrap Registrar Initialization
    // ---------------------------------------------------------------
    function TrueVision__Pwa__ServiceWorker__Registrar__Bootstrap() {
        if (typeof window === 'undefined') return;                                                                                  // <-- Guard non-window contexts

        window.TrueVision__Pwa__ServiceWorker__Registrar = {                                                                        // <-- Public API surface
            register        : TrueVision__Pwa__ServiceWorker__Registrar__Register,
            getRegistration : TrueVision__Pwa__ServiceWorker__Registrar__GetRegistration,
            clearCache      : TrueVision__Pwa__ServiceWorker__Registrar__ClearCacheAndReload,
            purgeApp        : TrueVision__Pwa__ServiceWorker__Registrar__PurgeAppAndReload
        };

        window.TrueVision__Pwa__ClearCache = TrueVision__Pwa__ServiceWorker__Registrar__ClearCacheAndReload;                        // <-- One-liner console recovery
        window.TrueVision__Pwa__PurgeApp   = TrueVision__Pwa__ServiceWorker__Registrar__PurgeAppAndReload;                          // <-- Nuclear console recovery

        if (document.readyState === 'complete') {
            TrueVision__Pwa__ServiceWorker__Registrar__Register();                                                                  // <-- Page already loaded, register now
            return;
        }

        window.addEventListener('load', TrueVision__Pwa__ServiceWorker__Registrar__Register, { once: true });                        // <-- Register after first paint
    }
    // ---------------------------------------------------------------


    TrueVision__Pwa__ServiceWorker__Registrar__Bootstrap();                                                                          // <-- Kick off bootstrap

// endregion -------------------------------------------------------------------

})();
