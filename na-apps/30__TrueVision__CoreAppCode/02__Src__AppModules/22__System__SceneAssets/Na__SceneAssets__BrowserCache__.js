// =============================================================================
// TRUEVISION3D - PLACED ASSETS - TEMPORARY ASSET BROWSER CACHE
// =============================================================================
//
// FILE       : Na__SceneAssets__BrowserCache__.js
// NAMESPACE  : Na__SceneCache
// MODULE     : System - Placed Assets
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Shared two-tier temporary cache (L1 in-memory + L2 IndexedDB) for
//              asset recipes, rendered card thumbnails and preview images across
//              Vegetation, Entourage and future asset libraries, automatically
//              purged whenever a new model or app version loads
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "Add a caching system too so it dosnt have to load
//   literally every time, though when a new model / app version is loaded this
//   temp cache is purged in leiue of new assets. AIM : Speed up window opening
//   on both apps. this will become common for all asset types too: vegetation,
//   entorage, furniture etc."
// - TWO TIERS:
//   1. L1 Memory (Maps): instant synchronous lookup (< 0.1 ms) for reopening
//      windows, switching categories, typing in search, toggling filters and
//      moving between docked and popped-out windows in the same visit.
//   2. L2 IndexedDB (TrueVision3D__SceneAssets__TempCache): persists fetched
//      asset recipes and compact WebP/PNG card thumbnails across reloads of the
//      same model and app version so windows open with zero network storm and
//      zero procedural canvas rebuild pause.
// - AUTOMATIC PURGE ON NEW MODEL OR APP VERSION:
//   - Scope combines schema version, app version stamp, active service-worker
//     shell bucket token (tv-shell-*), URL project identifier and loaded 3D
//     model content stamps (Na__ModelLoader__ContentStamp__).
//   - Any mismatch against the stored scope purges BOTH L1 and L2 before any
//     asset reads from cache, ensuring stale data never survives a new model or
//     a new app release.
//   - Per-library index signatures (SyncLibrary) also purge a library's own
//     entries whenever its Index__.json changes, even during local authoring on
//     the same model.
// - SAFE DEGRADATION: if IndexedDB, ImageBitmap or canvas encoding is unavailable
//   (private mode, Node checks, headless contexts), L1 memory continues cleanly
//   without throwing.
//
// INTEGRATION:
// - Used by Vegetation, Entourage and future asset browsers.
// - Config: ./Na__SceneAssets__BrowserCache__Config__.json (loaded once, with
//   matching synchronous defaults so it never blocks window opening).
// - Only imports Na__ModelStamp__Read (pure JS, zero Three.js or DOM imports)
//   so this module runs cleanly in Node unit tests.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 22__System__SceneAssets/Na__SceneAssets__BrowserCache__.js 0.0.1 (ValeVision3D v2.99.51)
// - Ported on     : 15-Dec-2026 for TrueVision3D v2.190.40
// - Parity        : adapted (TrueVision IndexedDB name, console prefix, app version stamp, and tv-shell-* SW bucket signal)
// - Divergences   : Database name TrueVision3D__SceneAssets__TempCache; live app
//                   deploy signal reads TrueVision's active tv-shell-* CacheStorage
//                   bucket name instead of ValeAppUpdate's localStorage stamp.
// - Back-port     : n/a (authored in lockstep).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.40)
// - Initial build: shared L1/L2 temporary asset cache with automatic purge on
//   new model, project, app version, service worker shell token or library
//   index change.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports and Constants
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Model Content Stamp Reader (Pure JS)
    // ------------------------------------------------------------
    import { Na__ModelStamp__Read } from '../15__ModelLoader/Na__ModelLoader__ContentStamp__.js';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Database Name, Stores, Config and Defaults
    // ------------------------------------------------------------
    const Na__SceneCache__DB_NAME          = 'TrueVision3D__SceneAssets__TempCache';
    const Na__SceneCache__DB_VERSION       = 1;
    const Na__SceneCache__STORE_META       = 'meta';
    const Na__SceneCache__STORE_RECIPES    = 'recipes';
    const Na__SceneCache__STORE_THUMBS     = 'thumbnails';
    const Na__SceneCache__META_SCOPE_KEY   = 'activeScope';
    const Na__SceneCache__SW_SHELL_PREFIX  = 'tv-shell-';
    const Na__SceneCache__LOG_PREFIX       = '[TrueVision3D SceneAssetsCache]';
    const Na__SceneCache__CONFIG_URL       = new URL('./Na__SceneAssets__BrowserCache__Config__.json', import.meta.url);
    const Na__SceneCache__FNV_OFFSET       = 0x811c9dc5;
    const Na__SceneCache__FNV_PRIME        = 0x01000193;

    const Na__SceneCache__DEFAULTS = {
        schemaVersion     : 1,
        appVersionStamp   : 'v2.190.41',
        initialBatchCount : 10,
        chunkSize         : 4,
        fetchConcurrency  : 6,
        frameBudgetMs     : 8,
        yieldFallbackMs   : 32,
        maxEntries        : 600,
        imageFormat       : 'image/webp',
        imageQuality      : 0.92
    };
    // ------------------------------------------------------------

    // MODULE VARIABLES | Runtime State, L1 Caches and Stats
    // ------------------------------------------------------------
    const Na__SceneCache__State = {
        config           : Object.assign({}, Na__SceneCache__DEFAULTS),
        configPromise    : null,
        dbPromise        : null,
        idbUnavailable   : false,
        activeScope      : '',
        scopePromise     : null,
        watchedModelRoot : null,
        modelListenerSet : false,
        librarySigs      : new Map(),                                          // <-- libraryKey -> indexSignature
        recipes          : new Map(),                                          // <-- 'lib|id' -> { version, data }
        recipeInFlight   : new Map(),                                          // <-- 'lib|id|ver' -> Promise
        thumbs           : new Map(),                                          // <-- thumbKey -> { source, width, height }
        thumbInFlight    : new Map(),                                          // <-- thumbKey -> Promise
        imageUrls        : new Map(),                                          // <-- 'lib|key' -> blobUrl
        imageInFlight    : new Map(),                                          // <-- 'lib|key' -> Promise
        stats            : {
            purgeCount : 0,
            hitsL1     : 0,
            hitsL2     : 0,
            misses     : 0
        }
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Deterministic Hashing and Signatures (Pure)
// -----------------------------------------------------------------------------

    // FUNCTION | Fast Deterministic 32-Bit FNV-1a Hash as Base36
    // ------------------------------------------------------------
    function Na__SceneCache__HashText(text) {
        const value = String(text || '');
        let hash = Na__SceneCache__FNV_OFFSET;
        for (let i = 0; i < value.length; i++) {
            hash = Math.imul(hash ^ value.charCodeAt(i), Na__SceneCache__FNV_PRIME);
        }
        return (hash >>> 0).toString(36);
    }
    // ------------------------------------------------------------


    // FUNCTION | Deterministic Stamp of the Loaded 3D Model Under modelRoot
    // ------------------------------------------------------------
    // Reads the parse-time GLB content stamps (Na__ModelLoader__ContentStamp__)
    // off every category group, sorted by name so category load order never
    // jitters the stamp. Re-exporting a model or switching projects changes it.
    // ------------------------------------------------------------
    function Na__SceneCache__ModelStamp(modelRoot) {
        if (!modelRoot || !Array.isArray(modelRoot.children) || modelRoot.children.length === 0) {
            return 'no-model';
        }
        const parts = [];
        for (let i = 0; i < modelRoot.children.length; i++) {
            const category = modelRoot.children[i];
            if (!category) continue;
            const name  = String(category.name || ('child_' + i));
            const stamp = Na__ModelStamp__Read(category);
            parts.push(name + ':' + stamp);
        }
        parts.sort();
        return Na__SceneCache__HashText(parts.join('|'));
    }
    // ------------------------------------------------------------


    // FUNCTION | Deterministic Signature of a Catalogue Index
    // ------------------------------------------------------------
    // Any added, removed, renamed, recategorised or version-bumped asset flips
    // this hash so SyncLibrary purges stale cached entries for that library.
    // ------------------------------------------------------------
    function Na__SceneCache__LibrarySignature(rows, extra) {
        const list = Array.isArray(rows) ? rows : [];
        const parts = list.map((row) => {
            if (!row) return '';
            const id      = row.Asset__Id || '';
            const ver     = row.Asset__Version || row.Asset__LatestVersion || '';
            const file    = row.Asset__File || row.Asset__DataFile || '';
            const cat     = row.Asset__Category || row.Asset__TypeLabel || '';
            const name    = row.Asset__Name || '';
            const status  = row.Asset__Status || '';
            const width   = row.Asset__WidthMm || 0;
            const height  = row.Asset__HeightMm || 0;
            return [id, ver, file, cat, name, status, width, height].join('~');
        });
        if (extra !== undefined && extra !== null) {
            parts.push('EXTRA:' + (typeof extra === 'string' ? extra : JSON.stringify(extra)));
        }
        return Na__SceneCache__HashText(parts.join('|'));
    }
    // ------------------------------------------------------------


    // FUNCTION | Deterministic Signature of a Rendering Style Object
    // ------------------------------------------------------------
    function Na__SceneCache__StyleSignature(styleObj) {
        if (!styleObj) return 'default';
        try {
            return Na__SceneCache__HashText(JSON.stringify(styleObj));
        } catch (error) {
            return 'default';
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Current Project Identifier From the Page URL
    // ------------------------------------------------------------
    function Na__SceneCache__ProjectKey() {
        if (typeof window === 'undefined' || !window.location) return 'node';
        try {
            const params  = new URLSearchParams(window.location.search || '');
            const project = params.get('project') || '';
            const folder  = params.get('project-folder') || '';
            const year    = params.get('year') || '';
            const path    = window.location.pathname || '';
            return [path, year, project, folder].join('|');
        } catch (error) {
            return 'unknown';
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Active TrueVision Service Worker Shell Token (Best Effort)
    // ------------------------------------------------------------
    async function Na__SceneCache__ReadShellToken() {
        if (typeof caches === 'undefined' || !caches || typeof caches.keys !== 'function') return '';
        try {
            const keys = await caches.keys();
            const shells = keys.filter((key) => key.indexOf(Na__SceneCache__SW_SHELL_PREFIX) === 0).sort();
            return shells.length > 0 ? shells[shells.length - 1] : '';
        } catch (error) {
            return '';
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Combined Version + Model Scope Key
    // ------------------------------------------------------------
    function Na__SceneCache__BuildScopeKey(options) {
        const opts = options || {};
        const cfg  = Na__SceneCache__State.config;
        const parts = [
            's:' + String(opts.schemaVersion !== undefined ? opts.schemaVersion : cfg.schemaVersion),
            'a:' + String(opts.appVersionStamp !== undefined ? opts.appVersionStamp : cfg.appVersionStamp),
            'd:' + String(opts.deployStamp !== undefined ? opts.deployStamp : ''),
            'p:' + String(opts.projectKey !== undefined ? opts.projectKey : Na__SceneCache__ProjectKey()),
            'm:' + String(opts.modelStamp !== undefined ? opts.modelStamp : Na__SceneCache__ModelStamp(opts.modelRoot))
        ];
        return parts.join('|');
    }
    // ------------------------------------------------------------


    // FUNCTION | Key for One Cached Thumbnail Entry
    // ------------------------------------------------------------
    function Na__SceneCache__ThumbKey(libraryKey, assetId, assetVersion, width, height, dpr, styleSig) {
        return [
            String(libraryKey || 'assets'),
            String(assetId || ''),
            String(assetVersion || '0'),
            Math.round(width || 0) + 'x' + Math.round(height || 0),
            String(dpr || 1),
            String(styleSig || 'default')
        ].join('|');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Configuration
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Apply Parsed JSON Config Over Safe Defaults
    // ------------------------------------------------------------
    function Na__SceneCache__ApplyConfigJson(raw) {
        if (!raw || typeof raw !== 'object') return Na__SceneCache__State.config;
        const ver  = raw.BrowserCache__Version__Config || {};
        const prog = raw.BrowserCache__Progressive__Config || {};
        const stor = raw.BrowserCache__Storage__Config || {};
        const next = Object.assign({}, Na__SceneCache__DEFAULTS);

        if (Number.isFinite(ver.BrowserCache__Version__SchemaVersion))         next.schemaVersion     = ver.BrowserCache__Version__SchemaVersion;
        if (typeof ver.BrowserCache__Version__AppStamp === 'string' && ver.BrowserCache__Version__AppStamp) {
            next.appVersionStamp = ver.BrowserCache__Version__AppStamp;
        }
        if (Number.isFinite(prog.BrowserCache__Progressive__InitialBatchCount) && prog.BrowserCache__Progressive__InitialBatchCount > 0) {
            next.initialBatchCount = Math.round(prog.BrowserCache__Progressive__InitialBatchCount);
        }
        if (Number.isFinite(prog.BrowserCache__Progressive__ChunkSize) && prog.BrowserCache__Progressive__ChunkSize > 0) {
            next.chunkSize = Math.round(prog.BrowserCache__Progressive__ChunkSize);
        }
        if (Number.isFinite(prog.BrowserCache__Progressive__FetchConcurrency) && prog.BrowserCache__Progressive__FetchConcurrency > 0) {
            next.fetchConcurrency = Math.round(prog.BrowserCache__Progressive__FetchConcurrency);
        }
        if (Number.isFinite(prog.BrowserCache__Progressive__FrameBudgetMs) && prog.BrowserCache__Progressive__FrameBudgetMs > 0) {
            next.frameBudgetMs = prog.BrowserCache__Progressive__FrameBudgetMs;
        }
        if (Number.isFinite(prog.BrowserCache__Progressive__YieldFallbackMs) && prog.BrowserCache__Progressive__YieldFallbackMs > 0) {
            next.yieldFallbackMs = prog.BrowserCache__Progressive__YieldFallbackMs;
        }
        if (Number.isFinite(stor.BrowserCache__Storage__MaxEntries) && stor.BrowserCache__Storage__MaxEntries > 0) {
            next.maxEntries = Math.round(stor.BrowserCache__Storage__MaxEntries);
        }
        if (typeof stor.BrowserCache__Storage__ImageFormat === 'string' && stor.BrowserCache__Storage__ImageFormat) {
            next.imageFormat = stor.BrowserCache__Storage__ImageFormat;
        }
        if (Number.isFinite(stor.BrowserCache__Storage__ImageQuality)) {
            next.imageQuality = stor.BrowserCache__Storage__ImageQuality;
        }

        Na__SceneCache__State.config = next;
        return next;
    }
    // ------------------------------------------------------------


    // FUNCTION | Load Shared Cache & Progressive Config Once (Never Rejects)
    // ------------------------------------------------------------
    function Na__SceneCache__LoadConfig() {
        const state = Na__SceneCache__State;
        if (!state.configPromise) {
            if (typeof fetch !== 'function') {
                state.configPromise = Promise.resolve(state.config);
            } else {
                state.configPromise = fetch(Na__SceneCache__CONFIG_URL)
                    .then((response) => (response.ok ? response.json() : null))
                    .then((json) => Na__SceneCache__ApplyConfigJson(json))
                    .catch(() => state.config);
            }
        }
        return state.configPromise;
    }
    // ------------------------------------------------------------


    // FUNCTION | Current Active Configuration Snapshot (Synchronous)
    // ------------------------------------------------------------
    function Na__SceneCache__GetConfig() {
        return Na__SceneCache__State.config;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | IndexedDB Storage Helpers (L2 Persistent Temp Cache)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Open the IndexedDB Database Once (Null When Unavailable)
    // ------------------------------------------------------------
    function Na__SceneCache__OpenDb() {
        const state = Na__SceneCache__State;
        if (state.idbUnavailable) return Promise.resolve(null);
        if (typeof indexedDB === 'undefined' || !indexedDB || typeof indexedDB.open !== 'function') {
            state.idbUnavailable = true;
            return Promise.resolve(null);
        }
        if (!state.dbPromise) {
            state.dbPromise = new Promise((resolve) => {
                try {
                    const request = indexedDB.open(Na__SceneCache__DB_NAME, Na__SceneCache__DB_VERSION);
                    request.onupgradeneeded = (event) => {
                        const db = event.target.result;
                        if (!db.objectStoreNames.contains(Na__SceneCache__STORE_META)) {
                            db.createObjectStore(Na__SceneCache__STORE_META, { keyPath : 'key' });
                        }
                        if (!db.objectStoreNames.contains(Na__SceneCache__STORE_RECIPES)) {
                            db.createObjectStore(Na__SceneCache__STORE_RECIPES, { keyPath : 'key' });
                        }
                        if (!db.objectStoreNames.contains(Na__SceneCache__STORE_THUMBS)) {
                            db.createObjectStore(Na__SceneCache__STORE_THUMBS, { keyPath : 'key' });
                        }
                    };
                    request.onsuccess = () => {
                        const db = request.result;
                        db.onversionchange = () => {
                            try { db.close(); } catch (error) { /* ignore */ }
                            state.dbPromise = null;
                        };
                        resolve(db);
                    };
                    request.onerror = () => {
                        state.idbUnavailable = true;
                        state.dbPromise = null;
                        resolve(null);
                    };
                    request.onblocked = () => {
                        state.dbPromise = null;
                        resolve(null);
                    };
                } catch (error) {
                    state.idbUnavailable = true;
                    state.dbPromise = null;
                    resolve(null);
                }
            });
        }
        return state.dbPromise;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read One Record From a Store
    // ------------------------------------------------------------
    async function Na__SceneCache__IdbGet(storeName, key) {
        const db = await Na__SceneCache__OpenDb();
        if (!db) return null;
        return new Promise((resolve) => {
            try {
                const tx  = db.transaction(storeName, 'readonly');
                const req = tx.objectStore(storeName).get(key);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror   = () => resolve(null);
            } catch (error) {
                resolve(null);
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write One Record to a Store
    // ------------------------------------------------------------
    async function Na__SceneCache__IdbPut(storeName, record) {
        const db = await Na__SceneCache__OpenDb();
        if (!db) return false;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(storeName, 'readwrite');
                tx.objectStore(storeName).put(record);
                tx.oncomplete = () => resolve(true);
                tx.onerror    = () => resolve(false);
                tx.onabort    = () => resolve(false);
            } catch (error) {
                resolve(false);
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clear One or More Stores in One Transaction
    // ------------------------------------------------------------
    async function Na__SceneCache__IdbClearStores(storeNames) {
        const db = await Na__SceneCache__OpenDb();
        if (!db) return false;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(storeNames, 'readwrite');
                storeNames.forEach((name) => tx.objectStore(name).clear());
                tx.oncomplete = () => resolve(true);
                tx.onerror    = () => resolve(false);
                tx.onabort    = () => resolve(false);
            } catch (error) {
                resolve(false);
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Delete Every Key Starting With a Prefix From a Store
    // ------------------------------------------------------------
    async function Na__SceneCache__IdbDeletePrefix(storeName, prefix) {
        const db = await Na__SceneCache__OpenDb();
        if (!db) return false;
        return new Promise((resolve) => {
            try {
                const tx    = db.transaction(storeName, 'readwrite');
                const store = tx.objectStore(storeName);
                const req   = store.openCursor();
                req.onsuccess = (event) => {
                    const cursor = event.target.result;
                    if (!cursor) return;
                    if (typeof cursor.key === 'string' && cursor.key.indexOf(prefix) === 0) {
                        cursor.delete();
                    }
                    cursor.continue();
                };
                tx.oncomplete = () => resolve(true);
                tx.onerror    = () => resolve(false);
                tx.onabort    = () => resolve(false);
            } catch (error) {
                resolve(false);
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Trim Oldest Entries If a Store Exceeds MaxEntries
    // ------------------------------------------------------------
    async function Na__SceneCache__IdbTrimIfOver(storeName) {
        const maxEntries = Na__SceneCache__State.config.maxEntries || 600;
        const db = await Na__SceneCache__OpenDb();
        if (!db) return;
        return new Promise((resolve) => {
            try {
                const tx    = db.transaction(storeName, 'readwrite');
                const store = tx.objectStore(storeName);
                const countReq = store.count();
                countReq.onsuccess = () => {
                    const total = countReq.result || 0;
                    if (total <= maxEntries) return;
                    const toDrop = total - Math.floor(maxEntries * 0.85);
                    const entries = [];
                    const cursorReq = store.openCursor();
                    cursorReq.onsuccess = (event) => {
                        const cursor = event.target.result;
                        if (cursor) {
                            entries.push({ key : cursor.key, savedAt : (cursor.value && cursor.value.savedAt) || 0 });
                            cursor.continue();
                            return;
                        }
                        entries.sort((a, b) => a.savedAt - b.savedAt);
                        for (let i = 0; i < toDrop && i < entries.length; i++) {
                            store.delete(entries[i].key);
                        }
                    };
                };
                tx.oncomplete = () => resolve();
                tx.onerror    = () => resolve();
                tx.onabort    = () => resolve();
            } catch (error) {
                resolve();
            }
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | L1 Memory Teardown and Purge
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Close or Revoke One L1 Entry Safely
    // ------------------------------------------------------------
    function Na__SceneCache__ReleaseImageUrl(url) {
        if (!url || typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
        try { URL.revokeObjectURL(url); } catch (error) { /* already revoked */ }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clear All L1 In-Memory Maps
    // ------------------------------------------------------------
    function Na__SceneCache__ClearMemoryAll() {
        const state = Na__SceneCache__State;
        state.recipes.clear();
        state.recipeInFlight.clear();
        state.thumbs.clear();
        state.thumbInFlight.clear();
        state.imageUrls.forEach((url) => Na__SceneCache__ReleaseImageUrl(url));
        state.imageUrls.clear();
        state.imageInFlight.clear();
        state.librarySigs.clear();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clear One Library From L1 Memory
    // ------------------------------------------------------------
    function Na__SceneCache__ClearMemoryLibrary(libraryKey) {
        const state  = Na__SceneCache__State;
        const prefix = String(libraryKey || '') + '|';
        Array.from(state.recipes.keys()).forEach((k) => { if (k.indexOf(prefix) === 0) state.recipes.delete(k); });
        Array.from(state.recipeInFlight.keys()).forEach((k) => { if (k.indexOf(prefix) === 0) state.recipeInFlight.delete(k); });
        Array.from(state.thumbs.keys()).forEach((k) => { if (k.indexOf(prefix) === 0) state.thumbs.delete(k); });
        Array.from(state.thumbInFlight.keys()).forEach((k) => { if (k.indexOf(prefix) === 0) state.thumbInFlight.delete(k); });
        Array.from(state.imageUrls.keys()).forEach((k) => {
            if (k.indexOf(prefix) === 0) {
                Na__SceneCache__ReleaseImageUrl(state.imageUrls.get(k));
                state.imageUrls.delete(k);
            }
        });
        Array.from(state.imageInFlight.keys()).forEach((k) => { if (k.indexOf(prefix) === 0) state.imageInFlight.delete(k); });
        state.librarySigs.delete(libraryKey);
    }
    // ------------------------------------------------------------


    // FUNCTION | Purge the Entire Temporary Asset Cache (L1 + IndexedDB)
    // ------------------------------------------------------------
    async function Na__SceneCache__PurgeAll() {
        const state = Na__SceneCache__State;
        Na__SceneCache__ClearMemoryAll();
        state.activeScope = '';
        state.stats.purgeCount++;
        await Na__SceneCache__IdbClearStores([
            Na__SceneCache__STORE_META,
            Na__SceneCache__STORE_RECIPES,
            Na__SceneCache__STORE_THUMBS
        ]);
    }
    // ------------------------------------------------------------


    // FUNCTION | Purge One Asset Library From the Temp Cache (L1 + IndexedDB)
    // ------------------------------------------------------------
    async function Na__SceneCache__PurgeLibrary(libraryKey) {
        const prefix = String(libraryKey || '') + '|';
        Na__SceneCache__ClearMemoryLibrary(libraryKey);
        Na__SceneCache__State.stats.purgeCount++;
        await Promise.all([
            Na__SceneCache__IdbDeletePrefix(Na__SceneCache__STORE_RECIPES, prefix),
            Na__SceneCache__IdbDeletePrefix(Na__SceneCache__STORE_THUMBS, prefix)
        ]);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scope Validation (Auto-Purge on New Model or App Version)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Watch for Model Completion Events So Late Loads Re-Check
    // ------------------------------------------------------------
    function Na__SceneCache__InstallModelWatcher(context) {
        const state = Na__SceneCache__State;
        if (context && context.modelRoot) state.watchedModelRoot = context.modelRoot;
        if (state.modelListenerSet || typeof window === 'undefined') return;
        state.modelListenerSet = true;
        const recheck = () => {
            if (!state.watchedModelRoot) return;
            Na__SceneCache__EnsureScope({ modelRoot : state.watchedModelRoot }).catch(() => {});
        };
        window.addEventListener('na-app-model-complete', recheck);
        window.addEventListener('na-app-scene-ready', recheck);
    }
    // ------------------------------------------------------------


    // FUNCTION | Ensure the Temp Cache Belongs to This Model and App Version
    // ------------------------------------------------------------
    // If a new model, project or app version has loaded since the temp cache
    // was written, purges every cached recipe and thumbnail automatically.
    // optionsOrContext: { modelRoot?, appVersionStamp?, deployStamp?, projectKey?, modelStamp? }
    // Resolves to { scopeKey, purged }.
    // ------------------------------------------------------------
    async function Na__SceneCache__EnsureScope(optionsOrContext) {
        const state = Na__SceneCache__State;
        const [ , shellToken ] = await Promise.all([
            Na__SceneCache__LoadConfig(),
            Na__SceneCache__ReadShellToken()
        ]);
        Na__SceneCache__InstallModelWatcher(optionsOrContext);

        const opts = Object.assign({}, optionsOrContext || {});
        if (opts.deployStamp === undefined) opts.deployStamp = shellToken;

        const nextScope = Na__SceneCache__BuildScopeKey(opts);
        if (state.activeScope && state.activeScope === nextScope) {
            return { scopeKey : nextScope, purged : false };
        }

        const run = (async () => {
            const stored = await Na__SceneCache__IdbGet(Na__SceneCache__STORE_META, Na__SceneCache__META_SCOPE_KEY);
            const storedScope = stored && typeof stored.value === 'string' ? stored.value : '';
            let purged = false;

            if ((storedScope && storedScope !== nextScope) || (state.activeScope && state.activeScope !== nextScope)) {
                Na__SceneCache__ClearMemoryAll();
                await Na__SceneCache__IdbClearStores([
                    Na__SceneCache__STORE_META,
                    Na__SceneCache__STORE_RECIPES,
                    Na__SceneCache__STORE_THUMBS
                ]);
                state.stats.purgeCount++;
                purged = true;
                if (typeof console !== 'undefined' && typeof console.info === 'function') {
                    console.info(Na__SceneCache__LOG_PREFIX + ' New model or app version detected; temporary asset cache purged.');
                }
            }

            state.activeScope = nextScope;
            await Na__SceneCache__IdbPut(Na__SceneCache__STORE_META, {
                key     : Na__SceneCache__META_SCOPE_KEY,
                value   : nextScope,
                savedAt : Date.now()
            });
            return { scopeKey : nextScope, purged };
        })();

        state.scopePromise = run;
        try {
            return await run;
        } finally {
            if (state.scopePromise === run) state.scopePromise = null;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Sync One Library's Index Signature (Auto-Purges Stale Library)
    // ------------------------------------------------------------
    // Call right after fetching a library's small Index__.json. If assets were
    // added, removed or bumped in version, only that library's temp cache clears.
    // ------------------------------------------------------------
    async function Na__SceneCache__SyncLibrary(libraryKey, indexSignature) {
        const state   = Na__SceneCache__State;
        const sig     = String(indexSignature || '');
        const metaKey = 'lib:' + String(libraryKey || '');
        if (!libraryKey || !sig) return { libraryKey, purged : false };

        if (state.librarySigs.get(libraryKey) === sig) {
            return { libraryKey, purged : false };
        }

        const stored = await Na__SceneCache__IdbGet(Na__SceneCache__STORE_META, metaKey);
        const storedSig = stored && typeof stored.value === 'string' ? stored.value : '';
        let purged = false;

        if ((storedSig && storedSig !== sig) || (state.librarySigs.has(libraryKey) && state.librarySigs.get(libraryKey) !== sig)) {
            await Na__SceneCache__PurgeLibrary(libraryKey);
            purged = true;
            if (typeof console !== 'undefined' && typeof console.info === 'function') {
                console.info(Na__SceneCache__LOG_PREFIX + ' Library index changed for "' + libraryKey + '"; cached entries refreshed.');
            }
        }

        state.librarySigs.set(libraryKey, sig);
        await Na__SceneCache__IdbPut(Na__SceneCache__STORE_META, {
            key     : metaKey,
            value   : sig,
            savedAt : Date.now()
        });
        return { libraryKey, purged };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Asset Recipe Caching (L1 Memory + L2 IndexedDB)
// -----------------------------------------------------------------------------

    // FUNCTION | Instant Synchronous L1 Recipe Read, or Null
    // ------------------------------------------------------------
    function Na__SceneCache__GetRecipeSync(libraryKey, assetId, assetVersion) {
        const key   = String(libraryKey || '') + '|' + String(assetId || '');
        const entry = Na__SceneCache__State.recipes.get(key);
        if (!entry) return null;
        if (assetVersion && entry.version && entry.version !== String(assetVersion)) return null;
        return entry.data;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get a Cached Asset Recipe, or Load and Cache It
    // ------------------------------------------------------------
    async function Na__SceneCache__GetRecipe(libraryKey, assetId, assetVersion, loaderFn) {
        const state    = Na__SceneCache__State;
        const ver      = String(assetVersion || '');
        const storeKey = String(libraryKey || '') + '|' + String(assetId || '');
        const flightKey = storeKey + '|' + ver;

        const mem = Na__SceneCache__GetRecipeSync(libraryKey, assetId, ver);
        if (mem) {
            state.stats.hitsL1++;
            return mem;
        }

        if (state.recipeInFlight.has(flightKey)) {
            return state.recipeInFlight.get(flightKey);
        }

        const promise = (async () => {
            const record = await Na__SceneCache__IdbGet(Na__SceneCache__STORE_RECIPES, storeKey);
            if (record && record.data && (!ver || record.version === ver)) {
                state.recipes.set(storeKey, { version : record.version || ver, data : record.data });
                state.stats.hitsL2++;
                return record.data;
            }

            state.stats.misses++;
            if (typeof loaderFn !== 'function') return null;
            const loaded = await loaderFn();
            if (loaded) {
                state.recipes.set(storeKey, { version : ver, data : loaded });
                Na__SceneCache__IdbPut(Na__SceneCache__STORE_RECIPES, {
                    key     : storeKey,
                    version : ver,
                    data    : loaded,
                    savedAt : Date.now()
                }).catch(() => {});
            }
            return loaded;
        })().finally(() => {
            state.recipeInFlight.delete(flightKey);
        });

        state.recipeInFlight.set(flightKey, promise);
        return promise;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Card Thumbnail Caching (Canvas Bitmaps + Compact Blobs)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Decode a Stored Blob Into a Drawable Source
    // ------------------------------------------------------------
    async function Na__SceneCache__DecodeBlob(blob) {
        if (!blob) return null;
        if (typeof createImageBitmap === 'function') {
            try {
                return await createImageBitmap(blob);
            } catch (error) { /* fall through to Image */ }
        }
        if (typeof Image === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            return new Promise((resolve) => {
                const url = URL.createObjectURL(blob);
                const img = new Image();
                img.onload = () => {
                    Na__SceneCache__ReleaseImageUrl(url);
                    resolve(img);
                };
                img.onerror = () => {
                    Na__SceneCache__ReleaseImageUrl(url);
                    resolve(null);
                };
                img.src = url;
            });
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Encode a Canvas to a Compact Image Blob Asynchronously
    // ------------------------------------------------------------
    function Na__SceneCache__CanvasToBlob(canvas) {
        if (!canvas || typeof canvas.toBlob !== 'function') return Promise.resolve(null);
        const cfg = Na__SceneCache__State.config;
        return new Promise((resolve) => {
            try {
                canvas.toBlob((blob) => {
                    if (blob) {
                        resolve(blob);
                        return;
                    }
                    if (cfg.imageFormat !== 'image/png') {
                        canvas.toBlob((fallback) => resolve(fallback || null), 'image/png');
                    } else {
                        resolve(null);
                    }
                }, cfg.imageFormat, cfg.imageQuality);
            } catch (error) {
                resolve(null);
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Snapshot a Drawn Canvas Onto a Detached Offscreen Canvas
    // ------------------------------------------------------------
    // Stored in L1 so painting into a docked panel OR a popped-out OS window
    // works reliably without touching a canvas that might later be removed.
    // ------------------------------------------------------------
    function Na__SceneCache__CloneCanvas(sourceCanvas) {
        if (!sourceCanvas || !(sourceCanvas.width > 0) || !(sourceCanvas.height > 0)) return null;
        if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
        const copy = document.createElement('canvas');
        copy.width  = sourceCanvas.width;
        copy.height = sourceCanvas.height;
        const ctx = copy.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(sourceCanvas, 0, 0);
        return copy;
    }
    // ------------------------------------------------------------


    // FUNCTION | Blit a Drawable Source (Canvas, ImageBitmap or Image) Onto a Target Canvas
    // ------------------------------------------------------------
    function Na__SceneCache__BlitToCanvas(targetCanvas, cached, cssWidth, cssHeight) {
        if (!targetCanvas || !cached || !cached.source) return false;
        const w = cached.width || targetCanvas.width;
        const h = cached.height || targetCanvas.height;
        if (!(w > 0) || !(h > 0)) return false;
        targetCanvas.width  = w;
        targetCanvas.height = h;
        if (cssWidth && cssHeight) {
            targetCanvas.style.width  = cssWidth + 'px';
            targetCanvas.style.height = cssHeight + 'px';
        } else {
            targetCanvas.style.height = '';
        }
        const ctx = targetCanvas.getContext('2d');
        if (!ctx) return false;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(cached.source, 0, 0, w, h);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Synchronous L1 Thumbnail Paint (Returns True on Instant Hit)
    // ------------------------------------------------------------
    function Na__SceneCache__PaintThumbSync(targetCanvas, thumbKey, cssWidth, cssHeight) {
        const cached = Na__SceneCache__State.thumbs.get(thumbKey);
        if (!cached) return false;
        Na__SceneCache__State.stats.hitsL1++;
        return Na__SceneCache__BlitToCanvas(targetCanvas, cached, cssWidth, cssHeight);
    }
    // ------------------------------------------------------------


    // FUNCTION | Load a Cached Thumbnail From L1 or L2 IndexedDB (Null on Miss)
    // ------------------------------------------------------------
    async function Na__SceneCache__LoadThumb(thumbKey) {
        const state = Na__SceneCache__State;
        if (state.thumbs.has(thumbKey)) {
            state.stats.hitsL1++;
            return state.thumbs.get(thumbKey);
        }
        if (state.thumbInFlight.has(thumbKey)) {
            return state.thumbInFlight.get(thumbKey);
        }

        const promise = (async () => {
            const record = await Na__SceneCache__IdbGet(Na__SceneCache__STORE_THUMBS, thumbKey);
            if (!record || !record.blob) return null;
            const decoded = await Na__SceneCache__DecodeBlob(record.blob);
            if (!decoded) return null;
            const entry = {
                source : decoded,
                width  : record.width || decoded.width || 0,
                height : record.height || decoded.height || 0
            };
            state.thumbs.set(thumbKey, entry);
            state.stats.hitsL2++;
            return entry;
        })().finally(() => {
            state.thumbInFlight.delete(thumbKey);
        });

        state.thumbInFlight.set(thumbKey, promise);
        return promise;
    }
    // ------------------------------------------------------------


    // FUNCTION | Store a Rendered Card Canvas Into L1 Immediately and L2 Async
    // ------------------------------------------------------------
    function Na__SceneCache__SaveThumb(thumbKey, renderedCanvas) {
        const state = Na__SceneCache__State;
        const copy  = Na__SceneCache__CloneCanvas(renderedCanvas);
        if (!copy) return;
        state.thumbs.set(thumbKey, {
            source : copy,
            width  : copy.width,
            height : copy.height
        });

        // Encode and persist off the critical paint path
        const persist = () => {
            Na__SceneCache__CanvasToBlob(copy).then((blob) => {
                if (!blob) return;
                return Na__SceneCache__IdbPut(Na__SceneCache__STORE_THUMBS, {
                    key     : thumbKey,
                    blob    : blob,
                    width   : copy.width,
                    height  : copy.height,
                    savedAt : Date.now()
                }).then(() => Na__SceneCache__IdbTrimIfOver(Na__SceneCache__STORE_THUMBS));
            }).catch(() => {});
        };
        if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(persist, { timeout : 1200 });
        } else {
            setTimeout(persist, 25);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Static Image Blob Caching (Image-Backed Asset Libraries)
// -----------------------------------------------------------------------------

    // FUNCTION | Synchronous L1 Cached Blob URL for a Static Thumbnail, or Null
    // ------------------------------------------------------------
    function Na__SceneCache__GetImageUrlSync(libraryKey, itemKey) {
        const key = String(libraryKey || '') + '|img|' + String(itemKey || '');
        return Na__SceneCache__State.imageUrls.get(key) || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get a Cached Blob URL for an Image Asset, or Fetch and Cache It
    // ------------------------------------------------------------
    // Always resolves to a usable image URL (cached blob: URL when possible,
    // original fetchUrl as safe fallback).
    // ------------------------------------------------------------
    async function Na__SceneCache__GetImageUrl(libraryKey, itemKey, fetchUrl) {
        if (!fetchUrl) return '';
        const state    = Na__SceneCache__State;
        const storeKey = String(libraryKey || '') + '|img|' + String(itemKey || '');

        if (state.imageUrls.has(storeKey)) {
            state.stats.hitsL1++;
            return state.imageUrls.get(storeKey);
        }
        if (state.imageInFlight.has(storeKey)) {
            return state.imageInFlight.get(storeKey);
        }

        const canBlobUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
        if (!canBlobUrl || typeof fetch !== 'function') return fetchUrl;

        const promise = (async () => {
            try {
                const record = await Na__SceneCache__IdbGet(Na__SceneCache__STORE_THUMBS, storeKey);
                if (record && record.blob) {
                    const blobUrl = URL.createObjectURL(record.blob);
                    state.imageUrls.set(storeKey, blobUrl);
                    state.stats.hitsL2++;
                    return blobUrl;
                }
                state.stats.misses++;
                const response = await fetch(fetchUrl);
                if (!response.ok) return fetchUrl;
                const blob = await response.blob();
                if (!blob || !(blob.size > 0)) return fetchUrl;
                const blobUrl = URL.createObjectURL(blob);
                state.imageUrls.set(storeKey, blobUrl);
                Na__SceneCache__IdbPut(Na__SceneCache__STORE_THUMBS, {
                    key     : storeKey,
                    blob    : blob,
                    width   : 0,
                    height  : 0,
                    savedAt : Date.now()
                }).then(() => Na__SceneCache__IdbTrimIfOver(Na__SceneCache__STORE_THUMBS)).catch(() => {});
                return blobUrl;
            } catch (error) {
                return fetchUrl;
            }
        })().finally(() => {
            state.imageInFlight.delete(storeKey);
        });

        state.imageInFlight.set(storeKey, promise);
        return promise;
    }
    // ------------------------------------------------------------


    // FUNCTION | Diagnostics Snapshot for Checks and Profiling
    // ------------------------------------------------------------
    function Na__SceneCache__Stats() {
        const state = Na__SceneCache__State;
        return {
            dbName      : Na__SceneCache__DB_NAME,
            activeScope : state.activeScope,
            purgeCount  : state.stats.purgeCount,
            hitsL1      : state.stats.hitsL1,
            hitsL2      : state.stats.hitsL2,
            misses      : state.stats.misses,
            l1Recipes   : state.recipes.size,
            l1Thumbs    : state.thumbs.size,
            l1ImageUrls : state.imageUrls.size
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Temporary Asset Browser Cache API
    // ------------------------------------------------------------
    export {
        Na__SceneCache__DB_NAME,
        Na__SceneCache__HashText,
        Na__SceneCache__ModelStamp,
        Na__SceneCache__LibrarySignature,
        Na__SceneCache__StyleSignature,
        Na__SceneCache__BuildScopeKey,
        Na__SceneCache__ThumbKey,
        Na__SceneCache__LoadConfig,
        Na__SceneCache__GetConfig,
        Na__SceneCache__EnsureScope,
        Na__SceneCache__SyncLibrary,
        Na__SceneCache__PurgeAll,
        Na__SceneCache__PurgeLibrary,
        Na__SceneCache__GetRecipeSync,
        Na__SceneCache__GetRecipe,
        Na__SceneCache__BlitToCanvas,
        Na__SceneCache__PaintThumbSync,
        Na__SceneCache__LoadThumb,
        Na__SceneCache__SaveThumb,
        Na__SceneCache__GetImageUrlSync,
        Na__SceneCache__GetImageUrl,
        Na__SceneCache__Stats
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
