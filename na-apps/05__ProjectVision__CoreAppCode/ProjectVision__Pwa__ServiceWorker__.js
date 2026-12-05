// =============================================================================
// PROJECTVISION - PWA SERVICE WORKER (THE PROJECT HUB)
// =============================================================================
//
// FILE       : ProjectVision__Pwa__ServiceWorker__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__ServiceWorker
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Make each project's app installable on Chromium, and show a
//              Noble Architecture page instead of the browser's own when the
//              installed app is opened with no connection
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - SCOPE: the hub's folder only (05__ProjectVision__CoreAppCode/). It sits at
//   the hub's root so that scope needs no special header from GitHub Pages.
// - WHY IT EXISTS: Chromium (Chrome, Edge, Samsung Internet, Opera) shows its
//   one-tap install offer only when a worker with a working fetch handler
//   covers the manifest's start address, and every project app starts on this
//   hub. TrueVision registers this same worker for the same reason, because
//   its install offer installs the project app too.
// - NETWORK FIRST, AND IT CACHES NOTHING. The hub shows a project's live cards
//   and invoice notices: a cached copy could show a client yesterday's
//   invoice. Navigations go to the network (through navigation preload where
//   the browser has it); only when the network fails does the worker answer,
//   with the small offline page below. Every other request (scripts, styles,
//   the project index, images) is left to the browser untouched.
// - Hands over at once (skipWaiting and clients.claim): with nothing cached
//   an old and a new worker behave alike, so there is no reload to manage.
// - CHANGE THE VERSION TOKEN with any change to this file, so the change is
//   easy to see in DevTools. The registrars ask for updateViaCache 'none', so
//   browsers check this file against the network on every registration.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - First build: network first, navigation preload, offline page, no cache.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Version
    // ------------------------------------------------------------
    const PV_SW_VERSION_TOKEN           = '2026-12-05-01';                                                                          // <-- Change with every edit to this file
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Offline Page
    // ------------------------------------------------------------
    // System fonts and no images: nothing remote can load without a connection.
    // The "Try Again" link has an empty href, which reloads the same address,
    // so the page needs no script.
    // ------------------------------------------------------------
    const PV_SW_OFFLINE_HTML            = ''
        + '<!DOCTYPE html>'
        + '<html lang="en-GB">'
        + '<head>'
        + '<meta charset="UTF-8">'
        + '<meta name="viewport" content="width=device-width, initial-scale=1.0">'
        + '<meta name="theme-color" content="#172b3a">'
        + '<title>Offline | Project Vision</title>'
        + '<style>'
        + 'html,body{margin:0;height:100%;}'
        + 'body{display:flex;flex-direction:column;background:#f7f9fb;color:#333333;'
        + 'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;}'
        + 'header{background:#172b3a;color:#ffffff;padding:18px 24px;font-size:18px;font-weight:600;letter-spacing:0.02em;}'
        + 'main{flex:1;display:flex;align-items:center;justify-content:center;padding:24px;}'
        + '.card{max-width:420px;background:#ffffff;border:1px solid #dce3e8;border-radius:12px;padding:32px 28px;text-align:center;}'
        + 'h1{margin:0 0 12px;color:#172b3a;font-size:22px;font-weight:600;}'
        + 'p{margin:0 0 24px;line-height:1.6;color:#666666;font-size:15px;}'
        + 'a{display:inline-block;background:#172b3a;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:600;font-size:15px;}'
        + '</style>'
        + '</head>'
        + '<body>'
        + '<header>Noble Architecture | Project Vision</header>'
        + '<main><div class="card">'
        + '<h1>You are offline</h1>'
        + '<p>Project Vision needs an internet connection to show your project. Check your connection, then try again.</p>'
        + '<a href="">Try Again</a>'
        + '</div></main>'
        + '</body>'
        + '</html>';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Lifecycle
// -----------------------------------------------------------------------------

    // EVENT | Install: Take Over Without Waiting
    // ------------------------------------------------------------
    self.addEventListener('install', () => {
        self.skipWaiting();                                                                                                         // <-- Nothing cached, nothing to stage
    });
    // ------------------------------------------------------------


    // EVENT | Activate: Claim Open Pages and Turn On Navigation Preload
    // ------------------------------------------------------------
    self.addEventListener('activate', (activateEvent) => {
        activateEvent.waitUntil((async () => {
            if (self.registration.navigationPreload) {
                try {
                    await self.registration.navigationPreload.enable();                                                             // <-- Page request starts while the worker boots
                } catch (error) { /* preload is an optimisation, never a requirement */ }
            }
            await self.clients.claim();                                                                                             // <-- Control the hub tabs already open
        })());
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Fetch
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Offline Page as a Response
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__ServiceWorker__OfflineResponse() {
        return new Response(PV_SW_OFFLINE_HTML, {
            status      : 200,                                                                                                      // <-- A page, not an error, for the app window
            headers     : {
                'Content-Type'              : 'text/html; charset=utf-8',
                'Cache-Control'             : 'no-store',
                'X-ProjectVision-Worker'    : PV_SW_VERSION_TOKEN                                                                   // <-- Which worker answered, for DevTools
            }
        });
    }
    // ---------------------------------------------------------------


    // EVENT | Fetch: Navigations Network First, Everything Else Untouched
    // ------------------------------------------------------------
    self.addEventListener('fetch', (fetchEvent) => {
        const request       = fetchEvent.request;                                                                                   // <-- The request being made
        if (request.mode !== 'navigate' || request.method !== 'GET') return;                                                        // <-- Not a page load: leave it to the browser

        fetchEvent.respondWith((async () => {
            try {
                const preloaded = await fetchEvent.preloadResponse;                                                                 // <-- Navigation preload, where enabled
                if (preloaded) return preloaded;
                return await fetch(request);                                                                                        // <-- Straight to the network
            } catch (error) {
                return ProjectVision__Pwa__ServiceWorker__OfflineResponse();                                                        // <-- No connection: the branded page
            }
        })());
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
