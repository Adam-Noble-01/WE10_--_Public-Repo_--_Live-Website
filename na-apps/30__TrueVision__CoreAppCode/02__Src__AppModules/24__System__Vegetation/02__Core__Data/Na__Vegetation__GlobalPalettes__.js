// =============================================================================
// TRUEVISION3D - VEGETATION - GLOBAL PALETTES CLIENT
// =============================================================================
//
// FILE       : Na__Vegetation__GlobalPalettes__.js
// NAMESPACE  : Na__VegGlobalPal
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Read, save, update and retire permanent global vegetation palettes
//              and palette categories through TrueVision's local UserConfig API,
//              falling back gracefully to the static library palettes when offline
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Ported from ValeVision 3D's Na__Vegetation__GlobalPalettes__.js for full
//   vegetation parity between TrueVision 3D and ValeVision 3D.
// - LOCALHOST AUTHORING: On localhost (ProjectVision local server), GET / POST
//   /api/truevision/user-config/vegetation-palettes reads and writes
//   50__TrueVision__UserConfig/TrueVision__VegetationPalettes__Global__.json,
//   seeded automatically from 53__Vegetation__AssetLibrary/VegetationLibrary__StandardPalettes__.json.
// - STATIC FALLBACK: On GitHub Pages or when the local server is absent, reads
//   the static palettes JSON read-only so tools never break.
// - LIVE SYNC: After any save or delete, updates the in-memory cache and
//   dispatches na-vegetation-global-palettes-changed so every mounted Palette
//   Editor refreshes immediately.
//
// INTEGRATION:
// - Called by ../10__Ui__Panels/Na__Vegetation__PaletteEditor__.js.
// - Local server blueprint: na-apps/ProjectVision__TrueVisionUserConfig__Api__.py.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 24__System__Vegetation/02__Core__Data/Na__Vegetation__GlobalPalettes__.js 1.0.0 (ValeVision3D v2.99.46)
// - Ported on     : 15-Dec-2026 for TrueVision3D v2.190.34
// - Parity        : adapted (TrueVision localhost UserConfig API + static JSON fallback)
// - Divergences   : Uses /api/truevision/user-config/vegetation-palettes on localhost
//                   (gated by Na__AppUtils__IsRunningOnLocalhost and Na__DevGate__IsAuthoringEnabled)
//                   in place of ValeVision's /api/valevision/vegetation/palettes and ValeUserLogin.
// - Back-port     : none.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.0.2-tv.1 (TrueVision3D v2.190.41, ValeVision3D v2.99.53)
// - Combined Small Shrubs and Medium Shrubs into a single Shrubs palette category.
//
// 15-Dec-2026 - Version 1.0.1-tv.1 (TrueVision3D v2.190.40, ValeVision3D v2.99.51)
// - Ordered starter palette categories to put Bedding Plants, Small Shrubs and
//   Medium Shrubs first and Trees last, matching Vegetation__Categories__Config.
//
// 15-Dec-2026 - Version 1.0.0-tv.1 (TrueVision3D v2.190.34, ValeVision3D v2.99.46)
// - Initial port: global palettes load, save/update, delete/retire, localhost
//   authoring write gate and live change event.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Localhost Detection, Dev Gate and Static Fallback Library
    // ------------------------------------------------------------
    import { Na__AppUtils__IsRunningOnLocalhost } from '../../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    import { Na__DevGate__IsAuthoringEnabled } from '../../03__AppUtils/Na__AppUtils__DevGate__.js';
    import { Na__VegLib__LoadStandardPalettes } from './Na__Vegetation__Library__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Endpoints, Static Fallback, Event and Starter Categories
    // ------------------------------------------------------------
    const Na__VegGlobalPal__CHANGED_EVENT      = 'na-vegetation-global-palettes-changed';
    const Na__VegGlobalPal__API_BASE           = '/api/truevision/user-config/vegetation-palettes';
    const Na__VegGlobalPal__STATIC_URL         = new URL('../../../50__TrueVision__UserConfig/TrueVision__VegetationPalettes__Global__.json', import.meta.url).href;
    const Na__VegGlobalPal__DEFAULT_CATEGORY   = 'Mixed Borders';
    const Na__VegGlobalPal__STARTER_CATEGORIES = [
        'Bedding Plants',
        'Shrubs',
        'Mixed Borders',
        'Hedges',
        'Topiary & Accents',
        'Trees',
        'Wall Vines'
    ];
    // ------------------------------------------------------------

    // MODULE VARIABLES | Cached Global Store State
    // ------------------------------------------------------------
    const Na__VegGlobalPal__State = {
        loaded        : false,
        loading       : null,
        loadedFromApi : false,
        writable      : false,
        categories    : Na__VegGlobalPal__STARTER_CATEGORIES.slice(),
        palettes      : [],
        updatedIso    : ''
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | May This Page Save Global Palettes? (Authoring on Localhost)
    // ------------------------------------------------------------
    function Na__VegGlobalPal__UserMayWrite() {
        try {
            return Na__AppUtils__IsRunningOnLocalhost() && Na__DevGate__IsAuthoringEnabled();
        } catch (error) {
            return false;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Localhost API URL
    // ------------------------------------------------------------
    function Na__VegGlobalPal__ApiUrl(suffix) {
        return window.location.origin + Na__VegGlobalPal__API_BASE + (suffix || '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Normalise Category List (Unique, Ordered)
    // ------------------------------------------------------------
    function Na__VegGlobalPal__MergeCategories(categories, palettes) {
        const seen = new Set();
        const out  = [];
        const add  = (raw) => {
            const clean = typeof raw === 'string' ? raw.trim() : '';
            if (!clean) return;
            const key = clean.toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            out.push(clean);
        };
        (categories || []).forEach(add);
        (palettes || []).forEach((row) => { if (row) add(row.Palette__Category); });
        Na__VegGlobalPal__STARTER_CATEGORIES.forEach(add);
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ensure Every Palette Carries a Category Label
    // ------------------------------------------------------------
    function Na__VegGlobalPal__NormalisePalettes(rows) {
        return (rows || []).filter(Boolean).map((row) => {
            const copy = Object.assign({}, row);
            if (!copy.Palette__Category || !String(copy.Palette__Category).trim()) {
                copy.Palette__Category = Na__VegGlobalPal__DEFAULT_CATEGORY;
            }
            return copy;
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Notify Mounted Palette Editors That Global Palettes Changed
    // ------------------------------------------------------------
    function Na__VegGlobalPal__Notify() {
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(Na__VegGlobalPal__CHANGED_EVENT));
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply One API Response Into the Cache
    // ------------------------------------------------------------
    function Na__VegGlobalPal__ApplyAnswer(answer, writableOverride) {
        const state    = Na__VegGlobalPal__State;
        const palettes = Na__VegGlobalPal__NormalisePalettes(answer.palettes);
        state.loaded        = true;
        state.loadedFromApi = true;
        state.writable      = writableOverride !== undefined ? (writableOverride === true) : (answer.writable === true);
        state.palettes      = palettes;
        state.categories    = Na__VegGlobalPal__MergeCategories(answer.categories, palettes);
        state.updatedIso    = answer.updatedIso || '';
        return Na__VegGlobalPal__Snapshot();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Shallow Snapshot of Cached State
    // ------------------------------------------------------------
    function Na__VegGlobalPal__Snapshot() {
        const state = Na__VegGlobalPal__State;
        return {
            loaded        : state.loaded,
            loadedFromApi : state.loadedFromApi,
            writable      : state.writable && Na__VegGlobalPal__UserMayWrite(),
            categories    : state.categories.slice(),
            palettes      : state.palettes.slice(),
            updatedIso    : state.updatedIso
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Current Cached Global Palettes Snapshot (Synchronous)
    // ------------------------------------------------------------
    function Na__VegGlobalPal__Get() {
        return Na__VegGlobalPal__Snapshot();
    }
    // ------------------------------------------------------------


    // FUNCTION | May This Authoring Session Save and Manage Global Palettes?
    // ------------------------------------------------------------
    function Na__VegGlobalPal__CanWrite() {
        return Na__VegGlobalPal__State.writable === true && Na__VegGlobalPal__UserMayWrite();
    }
    // ------------------------------------------------------------


    // FUNCTION | Load Global Palettes From Local Server (With Static Fallback)
    // ------------------------------------------------------------
    async function Na__VegGlobalPal__Load(forceReload) {
        const state = Na__VegGlobalPal__State;
        if (state.loaded && !forceReload) return Na__VegGlobalPal__Snapshot();
        if (state.loading && !forceReload) return state.loading;

        const work = (async () => {
            if (Na__AppUtils__IsRunningOnLocalhost()) {
                try {
                    const response = await fetch(Na__VegGlobalPal__ApiUrl(''), { cache : 'no-store' });
                    const answer   = await response.json().catch(() => null);
                    if (response.ok && answer && answer.status === 'ok' && Array.isArray(answer.palettes)) {
                        return Na__VegGlobalPal__ApplyAnswer(answer);
                    }
                } catch (error) {
                    /* Fall back to static files below */
                }
            }

            // STATIC FALLBACK 1 | Global file committed in 50__TrueVision__UserConfig (read-only)
            try {
                const res = await fetch(Na__VegGlobalPal__STATIC_URL, { cache : 'no-store' });
                if (res.ok) {
                    const doc = await res.json();
                    const rows = doc && doc.VegetationPalettes__Global__Palettes;
                    if (Array.isArray(rows)) {
                        state.loaded        = true;
                        state.loadedFromApi = false;
                        state.writable      = false;
                        state.palettes      = Na__VegGlobalPal__NormalisePalettes(rows);
                        state.categories    = Na__VegGlobalPal__MergeCategories(doc.VegetationPalettes__Global__Categories, state.palettes);
                        state.updatedIso    = doc.VegetationPalettes__Global__UpdatedIso || '';
                        return Na__VegGlobalPal__Snapshot();
                    }
                }
            } catch (error) {
                /* Fall back to built-in standard palettes */
            }

            // STATIC FALLBACK 2 | Built-in standard palettes file (read-only)
            const fallback = await Na__VegLib__LoadStandardPalettes();
            state.loaded        = true;
            state.loadedFromApi = false;
            state.writable      = false;
            state.palettes      = Na__VegGlobalPal__NormalisePalettes(fallback);
            state.categories    = Na__VegGlobalPal__MergeCategories(Na__VegGlobalPal__STARTER_CATEGORIES, state.palettes);
            state.updatedIso    = '';
            return Na__VegGlobalPal__Snapshot();
        })().finally(() => {
            state.loading = null;
        });

        state.loading = work;
        return work;
    }
    // ------------------------------------------------------------


    // FUNCTION | Save a New Global Palette or Update an Existing One
    // ------------------------------------------------------------
    // Never rejects. Resolves to { ok, created, palette, error }.
    // ------------------------------------------------------------
    async function Na__VegGlobalPal__Save(palettePayload) {
        if (!Na__VegGlobalPal__UserMayWrite()) {
            return { ok : false, error : 'Global palettes can only be saved while authoring on localhost' };
        }
        try {
            const response = await fetch(Na__VegGlobalPal__ApiUrl('/save'), {
                method  : 'POST',
                cache   : 'no-store',
                headers : { 'Content-Type' : 'application/json' },
                body    : JSON.stringify({ palette : palettePayload })
            });
            const answer = await response.json().catch(() => null);
            if (response.ok && answer && answer.status === 'ok') {
                Na__VegGlobalPal__ApplyAnswer(answer, true);
                Na__VegGlobalPal__Notify();
                return {
                    ok      : true,
                    created : answer.created === true,
                    palette : answer.palette
                };
            }
            if (response.status === 404) {
                return { ok : false, error : 'Restart the local ProjectVision server to enable global palette saving' };
            }
            return { ok : false, error : (answer && answer.error) || ('Server refused (' + response.status + ')') };
        } catch (error) {
            return { ok : false, error : 'The server did not answer (' + ((error && error.message) || 'network error') + ')' };
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Retire (Remove) a Global Palette Permanently From the Global List
    // ------------------------------------------------------------
    // Never rejects. Resolves to { ok, removed, error }.
    // ------------------------------------------------------------
    async function Na__VegGlobalPal__Delete(paletteId) {
        if (!Na__VegGlobalPal__UserMayWrite()) {
            return { ok : false, error : 'Global palettes can only be removed while authoring on localhost' };
        }
        try {
            const response = await fetch(Na__VegGlobalPal__ApiUrl('/delete'), {
                method  : 'POST',
                cache   : 'no-store',
                headers : { 'Content-Type' : 'application/json' },
                body    : JSON.stringify({ id : paletteId })
            });
            const answer = await response.json().catch(() => null);
            if (response.ok && answer && answer.status === 'ok') {
                Na__VegGlobalPal__ApplyAnswer(answer, true);
                Na__VegGlobalPal__Notify();
                return { ok : true, removed : answer.removed };
            }
            return { ok : false, error : (answer && answer.error) || ('Server refused (' + response.status + ')') };
        } catch (error) {
            return { ok : false, error : 'The server did not answer (' + ((error && error.message) || 'network error') + ')' };
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Global Vegetation Palettes API
    // ------------------------------------------------------------
    export {
        Na__VegGlobalPal__CHANGED_EVENT,
        Na__VegGlobalPal__DEFAULT_CATEGORY,
        Na__VegGlobalPal__STARTER_CATEGORIES,
        Na__VegGlobalPal__Get,
        Na__VegGlobalPal__CanWrite,
        Na__VegGlobalPal__Load,
        Na__VegGlobalPal__Save,
        Na__VegGlobalPal__Delete
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
