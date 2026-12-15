// =============================================================================
// TRUEVISION3D - PLACED ASSETS - PROGRESSIVE ASSET BROWSER FEED
// =============================================================================
//
// FILE       : Na__SceneAssets__ProgressiveFeed__.js
// NAMESPACE  : Na__SceneFeed
// MODULE     : System - Placed Assets
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Shared progressive loader and chunked DOM builder for every
//              placed-asset browser (Vegetation, Entourage and future
//              libraries): loads and shows the first 10 assets right away,
//              then continues building out the remaining assets without
//              freezing the window
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "Secondly the menu takes too long to load, once the
//   first 10 Assets are loaded then the browser continue building out the
//   assets ... AIM : Speed up window opening on both apps. this will become
//   common for all asset types too: vegetation, entorage, furniture etc."
// - TWO PHASES PER BROWSER PASS:
//   1. Priority First Batch (default 10 assets): prepared in parallel with a
//      bounded concurrency pool and mounted immediately so the window opens
//      with real, interactive cards at the top of the list.
//   2. Non-Blocking Background Continuation (remaining assets): fetched and
//      mounted in small chunks across animation frames (respecting a frame
//      time budget so scrolling, clicking, orbiting and pop-out windows stay
//      responsive).
// - POP-OUT WINDOW SAFE YIELDING: races ownerWindow.requestAnimationFrame with
//   a short setTimeout fallback so background building never stalls if the
//   user moves focus between the main 3D window and a popped-out browser window.
// - INSTANT CANCELLATION: starting a new search, clicking a category pill,
//   toggling filters or closing the window cancels any in-flight build token
//   cleanly while leaving already-cached recipes and thumbnails intact.
//
// INTEGRATION:
// - Used by Vegetation, Entourage and future asset browsers alongside
//   ./Na__SceneAssets__BrowserCache__.js.
// - Zero Three.js or DOM globals at module load, so it runs cleanly in Node
//   unit tests.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 22__System__SceneAssets/Na__SceneAssets__ProgressiveFeed__.js 0.0.1 (ValeVision3D v2.99.51)
// - Ported on     : 15-Dec-2026 for TrueVision3D v2.190.40
// - Parity        : verbatim (header only)
// - Divergences   : Banner only.
// - Back-port     : n/a (authored in lockstep).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.40)
// - Initial build: shared progressive first-10 + chunked background builder
//   controller with bounded parallel prefetch and pop-out safe yielding.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports and Constants
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Shared Progressive Defaults From Browser Cache Config
    // ------------------------------------------------------------
    import { Na__SceneCache__GetConfig } from './Na__SceneAssets__BrowserCache__.js';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Safe Fallbacks
    // ------------------------------------------------------------
    const Na__SceneFeed__DEFAULT_INITIAL      = 10;
    const Na__SceneFeed__DEFAULT_CHUNK        = 4;
    const Na__SceneFeed__DEFAULT_CONCURRENCY  = 6;
    const Na__SceneFeed__DEFAULT_BUDGET_MS    = 8;
    const Na__SceneFeed__DEFAULT_YIELD_MS     = 32;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Timing and Parallel Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | High-Resolution Timestamp in Milliseconds
    // ------------------------------------------------------------
    function Na__SceneFeed__Now() {
        if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
            return performance.now();
        }
        return Date.now();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Yield to the Browser Without Stalling Unfocused Pop-Outs
    // ------------------------------------------------------------
    // Uses requestAnimationFrame on the host window when active, raced against
    // a short setTimeout so an occluded or unfocused OS window never pauses the
    // background asset build.
    // ------------------------------------------------------------
    function Na__SceneFeed__NextSlice(ownerWindow, fallbackMs) {
        const waitMs = fallbackMs > 0 ? fallbackMs : Na__SceneFeed__DEFAULT_YIELD_MS;
        return new Promise((resolve) => {
            let done = false;
            let rafId = 0;
            const win = ownerWindow || (typeof window !== 'undefined' ? window : null);
            const hasRaf = !!(win && typeof win.requestAnimationFrame === 'function');
            const finish = () => {
                if (done) return;
                done = true;
                if (timerId) clearTimeout(timerId);
                if (rafId && hasRaf && typeof win.cancelAnimationFrame === 'function') {
                    try { win.cancelAnimationFrame(rafId); } catch (error) { /* window gone */ }
                }
                resolve();
            };
            const timerId = setTimeout(finish, waitMs);
            if (hasRaf) {
                try {
                    rafId = win.requestAnimationFrame(finish);
                } catch (error) {
                    /* timer fallback resolves */
                }
            }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Run an Async Task Over a Slice With Bounded Concurrency
    // ------------------------------------------------------------
    // Preserves input order in the returned array and stops starting new items
    // immediately if isCancelled() returns true.
    // ------------------------------------------------------------
    async function Na__SceneFeed__MapPool(items, concurrency, task, isCancelled) {
        const total = items.length;
        const out   = new Array(total);
        if (total === 0) return out;

        const limit = Math.max(1, Math.min(concurrency || Na__SceneFeed__DEFAULT_CONCURRENCY, total));
        let cursor  = 0;

        async function worker() {
            while (cursor < total) {
                if (isCancelled && isCancelled()) return;
                const index = cursor++;
                try {
                    out[index] = await task(items[index], index);
                } catch (error) {
                    out[index] = null;
                }
            }
        }

        const workers = [];
        for (let i = 0; i < limit; i++) workers.push(worker());
        await Promise.all(workers);
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Progressive Feed Controller
// -----------------------------------------------------------------------------

    // FUNCTION | Create a Reusable Progressive Asset Browser Controller
    // ------------------------------------------------------------
    // One controller per asset browser. Calling start() automatically cancels
    // any earlier pass so rapid search typing or category switching never races.
    //
    // start(options) options:
    //   items              : Array<T>  Ordered rows to load and mount
    //   initialCount?      : number    Default 10 (first interactive batch)
    //   chunkSize?         : number    Default 4 (remaining background chunks)
    //   concurrency?       : number    Default 6 (parallel prepare cap)
    //   frameBudgetMs?     : number    Default 8 (max ms painting per slice)
    //   ownerWindow?       : Window    Host window (main or pop-out)
    //   prepareItem(item, index)            -> Promise<prepared>
    //   mountItem(item, prepared, index)    -> void
    //   onFirstBatchReady?(built, total)    -> void
    //   onProgress?(built, total, phase)    -> void ('initial' | 'chunk' | 'done')
    //
    // Returns { token, initialReady: Promise, allReady: Promise, cancel() }.
    // ------------------------------------------------------------
    function Na__SceneFeed__CreateController() {
        let activeToken = 0;
        let running     = false;

        function cancel() {
            activeToken++;
            running = false;
        }

        function start(options) {
            const opts         = options || {};
            const cfg          = Na__SceneCache__GetConfig();
            const items        = Array.isArray(opts.items) ? opts.items : [];
            const total        = items.length;
            const initialCount = Math.max(1, Number.isFinite(opts.initialCount) ? Math.round(opts.initialCount) : (cfg.initialBatchCount || Na__SceneFeed__DEFAULT_INITIAL));
            const chunkSize    = Math.max(1, Number.isFinite(opts.chunkSize) ? Math.round(opts.chunkSize) : (cfg.chunkSize || Na__SceneFeed__DEFAULT_CHUNK));
            const concurrency  = Math.max(1, Number.isFinite(opts.concurrency) ? Math.round(opts.concurrency) : (cfg.fetchConcurrency || Na__SceneFeed__DEFAULT_CONCURRENCY));
            const budgetMs     = Number.isFinite(opts.frameBudgetMs) && opts.frameBudgetMs > 0 ? opts.frameBudgetMs : (cfg.frameBudgetMs || Na__SceneFeed__DEFAULT_BUDGET_MS);
            const yieldMs      = Number.isFinite(opts.yieldFallbackMs) && opts.yieldFallbackMs > 0 ? opts.yieldFallbackMs : (cfg.yieldFallbackMs || Na__SceneFeed__DEFAULT_YIELD_MS);
            const ownerWindow  = opts.ownerWindow || null;
            const prepareItem  = typeof opts.prepareItem === 'function' ? opts.prepareItem : (item) => Promise.resolve(item);
            const mountItem    = typeof opts.mountItem === 'function' ? opts.mountItem : () => {};
            const onFirstReady = typeof opts.onFirstBatchReady === 'function' ? opts.onFirstBatchReady : null;
            const onProgress   = typeof opts.onProgress === 'function' ? opts.onProgress : null;

            const mine        = ++activeToken;
            const isCancelled = () => mine !== activeToken;
            running = total > 0;

            let resolveInitial = null;
            const initialReady = new Promise((resolve) => { resolveInitial = resolve; });

            const allReady = (async () => {
                if (total === 0) {
                    running = false;
                    if (onFirstReady) onFirstReady(0, 0);
                    if (onProgress) onProgress(0, 0, 'done');
                    resolveInitial({ cancelled : false, built : 0, total : 0 });
                    return { cancelled : false, built : 0, total : 0 };
                }

                // PHASE 1 | First 10 Assets Loaded in Parallel and Mounted Immediately
                const firstEnd   = Math.min(initialCount, total);
                const firstSlice = items.slice(0, firstEnd);
                const firstPrep  = await Na__SceneFeed__MapPool(
                    firstSlice,
                    concurrency,
                    (item, localIdx) => prepareItem(item, localIdx),
                    isCancelled
                );
                if (isCancelled()) {
                    resolveInitial({ cancelled : true, built : 0, total });
                    return { cancelled : true, built : 0, total };
                }

                let built = 0;
                for (let i = 0; i < firstSlice.length; i++) {
                    if (isCancelled()) {
                        resolveInitial({ cancelled : true, built, total });
                        return { cancelled : true, built, total };
                    }
                    mountItem(firstSlice[i], firstPrep[i], i);
                    built++;
                }

                const doneAfterInitial = built >= total;
                if (doneAfterInitial) running = false;
                if (onFirstReady) onFirstReady(built, total);
                if (onProgress) onProgress(built, total, doneAfterInitial ? 'done' : 'initial');
                resolveInitial({ cancelled : false, built, total });

                if (doneAfterInitial) {
                    return { cancelled : false, built, total };
                }

                // PHASE 2 | Remaining Assets Built Progressively in Non-Blocking Chunks
                for (let offset = firstEnd; offset < total; offset += chunkSize) {
                    if (isCancelled()) return { cancelled : true, built, total };
                    const end   = Math.min(offset + chunkSize, total);
                    const slice = items.slice(offset, end);

                    // Prepare the chunk asynchronously while the browser stays interactive
                    const prepared = await Na__SceneFeed__MapPool(
                        slice,
                        concurrency,
                        (item, localIdx) => prepareItem(item, offset + localIdx),
                        isCancelled
                    );
                    if (isCancelled()) return { cancelled : true, built, total };

                    await Na__SceneFeed__NextSlice(ownerWindow, yieldMs);
                    if (isCancelled()) return { cancelled : true, built, total };

                    let sliceStart = Na__SceneFeed__Now();
                    for (let i = 0; i < slice.length; i++) {
                        if (isCancelled()) return { cancelled : true, built, total };
                        mountItem(slice[i], prepared[i], offset + i);
                        built++;

                        // If an individual procedural render exceeded the frame budget, yield before the next card
                        if (i + 1 < slice.length && (Na__SceneFeed__Now() - sliceStart) >= budgetMs) {
                            await Na__SceneFeed__NextSlice(ownerWindow, yieldMs);
                            if (isCancelled()) return { cancelled : true, built, total };
                            sliceStart = Na__SceneFeed__Now();
                        }
                    }

                    if (onProgress && built < total) {
                        onProgress(built, total, 'chunk');
                    }
                }

                if (isCancelled()) return { cancelled : true, built, total };
                running = false;
                if (onProgress) onProgress(built, total, 'done');
                return { cancelled : false, built, total };
            })();

            return {
                token : mine,
                initialReady,
                allReady,
                cancel : () => {
                    if (mine === activeToken) cancel();
                }
            };
        }

        return {
            start,
            cancel,
            isActive : () => running
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Progressive Asset Browser Feed API
    // ------------------------------------------------------------
    export {
        Na__SceneFeed__MapPool,
        Na__SceneFeed__CreateController
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
