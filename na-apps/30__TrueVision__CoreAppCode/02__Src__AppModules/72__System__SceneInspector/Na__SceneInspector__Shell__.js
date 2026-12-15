// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - SHELL
// =============================================================================
//
// FILE       : Na__SceneInspector__Shell__.js
// NAMESPACE  : Na__SiShell
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The Scene Inspector's frame: docked on the right of the page, or
//              popped out into a window of its own, with its head, toolbar,
//              totals strip, view tabs, body and status line; it reads the
//              scene, hands the snapshot to its views and keeps the selection,
//              the tree and the 3D view in step
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - TWO HOMES, ONE ELEMENT. The <aside> is built once and moved, never copied:
//   docked it floats on the right of the model (its left edge drags from 380
//   to 720 px); popped out it fills a window of its own (Na__DevWin__*), where
//   the tree sits on the left, the chosen view in the middle and the
//   Selection on the right. Pop Out and Dock keep everything: the selection,
//   what is unfolded, the scroll. The window's size and place, and whether it
//   was popped out, are remembered; the Dev Tools row opens it where it was.
// - IT READS THE SCENE ITSELF when it opens (no Scan button), in slices so a
//   big scene never freezes the page. While open it checks a cheap signature
//   of the scene about once a second; with Auto refresh on (the default) it
//   re-reads when that changes, never while a press is held or a field typed
//   in; off, the status line says "Out of date" and Refresh pulses amber.
// - CLOSED, IT COSTS NOTHING: no listener on a frame, no timer, nothing in the
//   scene. Closing puts back every hide and isolate it made, takes its outline
//   out of the scene and turns Pick in 3D off.
// - THE KEYBOARD stays in the panel (the app's own shortcuts do not fire while
//   it has focus): R refresh, / or Ctrl+F search, F or Enter frame, H hide or
//   show, I isolate, P pick in 3D, 1 to 5 the views, Esc leaves isolate, then
//   pick, then clears the selection.
// - Views register with Na__SceneInspector__ViewRegistry__.js and are handed a
//   context (the view interface in the job's M1 note): the tree is one of them.
//
// INTEGRATION:
// - Started by Na__UiFeature__SceneInspector__Controls.js (the Dev Tools row),
//   on authoring pages only. A reader never loads this file.
// - Reads the scene through the data layer (Na__SceneInspector__Snapshot__.js).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.14)
// - Initial build.
// - Two homes (docked, Pop Out); the tabs sit over the view pane in the window.
// - Keys 1 to 5 and / stay in the panel; the focus goes to the active tab.
// - Size by and Colour by follow each view's choices (Na__SiShell__ChoiceNow).
// - In a window 1240 px and wider, Pick in 3D, Isolate and Heat in 3D carry
//   their words after Colour by, behind a 1 px rule (U1, contract v0.0.21).
// 04-Dec-2026 - Version 0.0.2 (TrueVision3D v2.190.15)
// - The window's panes are divided by two edges that drag: the tree's width
//   and the Selection's (Na__SiShell__BuildSplit). Each is remembered, held
//   to what the window can give, and put back by a double-click.
// 15-Dec-2026 - Version 0.0.3 (TrueVision3D v2.190.31)
// - Opens popped out in its own window by default on first use (passing true
//   to Na__DevWin__GetPreference); pressing Dock still saves docked as the
//   choice, and a refused pop-up still falls back to docked.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Pop-Out Window
    // ------------------------------------------------------------
    import {
        Na__DevWin__Open,
        Na__DevWin__Close,
        Na__DevWin__IsOpen,
        Na__DevWin__Focus,
        Na__DevWin__GetPreference,
        Na__DevWin__SetPreference
    } from '../70__System__DevTools/Na__DevTools__PopOutWindow__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Reading the Scene (the data layer)
    // ------------------------------------------------------------
    // A namespace import: a newer data layer's extras (Signature) are read when
    // present, and an older one never breaks this module's loading.
    import * as Na__SiSnap from './Na__SceneInspector__Snapshot__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Inspector's Own Parts
    // ------------------------------------------------------------
    import { Na__SiViews__List, Na__SiViews__Get, Na__SiViews__OnRegister } from './Na__SceneInspector__ViewRegistry__.js';
    import {
        Na__SiSel__Get, Na__SiSel__Set, Na__SiSel__On,
        Na__SiSel__Default, Na__SiSel__GetOption, Na__SiSel__SetOption, Na__SiSel__OnOption,
        Na__SiSel__GetLayout, Na__SiSel__SetLayout
    } from './Na__SceneInspector__Selection__.js';
    import * as Na__SiLink from './Na__SceneInspector__SceneLink__.js';
    import { Na__SiIndex__Build } from './Na__SceneInspector__SnapshotIndex__.js';
    import * as Na__SiSampler from './Na__SceneInspector__Sampler__.js';
    import { Na__SiIcon__Get } from './Na__SceneInspector__Icons__.js';
    import { Na__SiSeam__LOG_PREFIX, Na__SiSeam__ProjectLine, Na__SiSeam__PHASE_EVENT, Na__SiSeam__APP_NAME, Na__SiSeam__FILE_PREFIX } from './Na__SceneInspector__AppSeams__.js';
    import { Na__SiDetails__Mount, Na__SiDetails__Refresh, Na__SiDetails__Unmount } from './Na__SceneInspector__DetailsPane__.js';
    import { Na__SiTree__Focus, Na__SiTree__VisibleRecords } from './Na__SceneInspector__View__Tree__.js';
    import { Na__SiReport__TreeText, Na__SiReport__TreeCsv, Na__SiReport__Stamp, Na__SiReport__Download, Na__SiReport__Copy } from './Na__SceneInspector__Report__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Other Views (each registers itself as it loads)
    // ------------------------------------------------------------
    import './Na__SceneInspector__View__Overview__.js';
    import './Na__SceneInspector__View__Treemap__.js';
    import './Na__SceneInspector__View__Resources__.js';
    import './Na__SceneInspector__View__Performance__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The (i) Tip
    // ------------------------------------------------------------
    import { Na__SceneInfo__Tip } from '../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Names in the Page
    // ------------------------------------------------------------
    const Na__SiShell__ROOT_ID        = 'naSceneInspector';
    const Na__SiShell__WINDOW_KEY     = 'SceneInspector';
    const Na__SiShell__TITLE          = 'Scene Inspector';
    const Na__SiShell__SIDE           = 'right';
    const Na__SiShell__OWNER          = 'SceneInspector';
    const Na__SiShell__OPENING_EVENT  = 'na-asset-panel-opening';
    const Na__SiShell__DEV_MENU_ID    = 'naDevToolsMenu';
    const Na__SiShell__OPENED_EVENT   = 'na-scene-inspector-opened';
    const Na__SiShell__CLOSED_EVENT   = 'na-scene-inspector-closed';
    const Na__SiShell__LOG            = Na__SiSeam__LOG_PREFIX;
    const Na__SiShell__STYLE_URLS     = [
        new URL('./Na__SceneInspector__Styles__Shell__.css', import.meta.url).href,
        new URL('./Na__SceneInspector__Styles__Tree__.css',  import.meta.url).href,
        new URL('./Na__SceneInspector__Styles__Views__.css', import.meta.url).href
    ];
    const Na__SiShell__CONFIG_URL     = new URL('./Na__SceneInspector__AppConfig__.json', import.meta.url).href;
    const Na__SiShell__YIELD_GAP_PX   = 16;                                    // <-- Between the 3D view's centred overlays and the docked panel (contract 2.3)
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Scene Changed (structure, not visibility): the snapshot is out of date
    // ------------------------------------------------------------
    const Na__SiShell__STALE_EVENTS = [
        'na-model-phase-library-changed', 'na-app-model-complete', 'na-placed-assets-changed',
        'na-vegetation-object-replaced', 'na-entourage-object-replaced', 'na-scenesync-changed'
    ];
    // MODULE CONSTANTS | Only What Is Shown Changed: repaint, nothing to read
    const Na__SiShell__VISIBILITY_EVENTS = [
        'na-model-visibility-changed', 'na-storey-cut-slider-changed', 'na-phase-compare-changed', 'na-floorplan-storey-changed'
    ];
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Fallback Tunables (the AppConfig JSON wins)
    // ------------------------------------------------------------
    const Na__SiShell__DEFAULT_CONFIG = {
        SceneInspector__Shell__DockedWidthPx      : 440,
        SceneInspector__Shell__DockedMinWidthPx   : 380,
        SceneInspector__Shell__DockedMaxWidthPx   : 720,
        SceneInspector__Shell__WindowWidthPx      : 1280,
        SceneInspector__Shell__WindowHeightPx     : 900,
        SceneInspector__Shell__SayMs              : 4500,
        SceneInspector__Shell__SkeletonAfterMs    : 300,
        SceneInspector__Shell__WatchIntervalMs    : 1000,
        SceneInspector__Tree__RowHeightPx         : 26,
        SceneInspector__Tree__RowHeightCompactPx  : 20,
        SceneInspector__Tree__OverscanRows        : 12,
        SceneInspector__Tree__DefaultExpandDepth  : 3,
        SceneInspector__Tree__InstanceMinCount    : 2,
        SceneInspector__Tree__SearchDebounceMs    : 120,
        SceneInspector__Link__FramePaddingFactor  : 1.35,
        SceneInspector__Link__FrameDurationMs     : 450,
        SceneInspector__Link__HighlightColourHex  : '#1a7fc4'
    };
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Totals Strip's Cells
    // ------------------------------------------------------------
    // docked: true keeps the cell in the docked strip (four cells); the rest are
    // in the window only, and in the docked strip's tip.
    const Na__SiShell__TOTALS = [
        { key : 'objects',     words : 'Objects',       field : 'nodes',         kind : 'count' },
        { key : 'meshes',      words : 'Meshes',        field : 'meshes',        kind : 'count', tip : 'Drawable objects; an instanced mesh counts once' },
        { key : 'triangles',   words : 'Triangles',     field : 'meshTriangles', kind : 'count', docked : true, tip : 'Mesh triangles, instanced ones times their count. The fat lines\' six a segment are not in it' },
        { key : 'lines',       words : 'Line segments', field : 'lineSegments',  kind : 'count', docked : true, tip : 'Linework, in segments' },
        { key : 'drawCalls',   words : 'Draw calls',    field : 'drawCalls',     kind : 'count', docked : true, tip : 'Estimated: one a material group of every drawn object, before culling' },
        { key : 'materials',   words : 'Materials',     field : null,            kind : 'count', tip : 'Unique materials' },
        { key : 'textures',    words : 'Textures',      field : null,            kind : 'count', tip : 'Unique textures' },
        { key : 'memoryBytes', words : 'GPU memory',    field : 'memoryBytes',   kind : 'bytes', docked : true, tip : 'An estimate: geometry buffers exactly, textures from size and format with mipmaps' },
        { key : 'frame',       words : 'Frame',         field : null,            kind : 'ms',    live : true, tip : 'Frame time, the median of the last second' }
    ];
    const Na__SiShell__FILTER_TYPES = [['mesh', 'Mesh'], ['instanced', 'Instanced'], ['line', 'Line'], ['points', 'Points'], ['light', 'Light'], ['camera', 'Camera'], ['group', 'Group'], ['other', 'Other']];
    const Na__SiShell__HOW_TO =
        'Shows what the scene holds and what each part costs. A row\'s figures are everything under it. ' +
        'Press a row to select it and outline it in 3D; double-press, Enter or F frames it. ' +
        'Pick in 3D (P), then press the model, to find a part in the tree. H hides, I isolates, Esc leaves isolate. ' +
        'Restore, or closing the inspector, shows again what it hid (never what the app hid); linework follows its mesh. ' +
        'It re-reads the scene by itself when it changes (View options: Auto refresh). Pop Out moves it into a window of its own.';
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Shell
    // ------------------------------------------------------------
    const Na__SiShell__HEAT_EVENT = 'na-si-heat-change';               // <-- Fired on document by the Heat module
    const Na__SiShell__THREE_PANES_FROM_PX = 1240;                     // <-- Matches the stylesheet's narrow window (max-width: 1239px)
    const Na__SiShell__State = {
        // Given at Initialize
        heat        : null,                                                // <-- The Heat in 3D module, once pressed
        dockedView  : null,                                                // <-- The view shown docked when it popped out
        keyOffs     : [],                                                  // <-- The key owner's listeners (page and the panel's window)
        pressInside : false,                                               // <-- The last press was in the panel: 1 to 5 and / are its
        scene       : null,
        camera      : null,
        controls    : null,
        renderer    : null,
        toggle      : null,
        toast       : null,
        config      : { ...Na__SiShell__DEFAULT_CONFIG },
        configRead  : null,
        // Built on first open
        root        : null,
        parts       : {},
        ctx         : null,
        // Where it is
        inWindow    : false,
        afterWindow : 'hide',
        open        : false,
        // What it shows
        snapshot    : null,
        index       : null,
        reading     : null,
        stale       : false,
        activeView  : null,
        mounted     : new Map(),                                               // <-- view id -> its slot element
        sessionOffs : [],                                                      // <-- listeners for one opening, dropped on close
        sayTimer    : 0,
        searchTimer : 0,
        skeletonTimer : 0,
        statusText  : '',
        watchTimer  : 0,                                                       // <-- The once-a-second signature check, only while open
        signature   : null,
        pointerDown : false,
        visibleFor  : null,
        visibleCount: 0,
        frameOff    : null,                                                    // <-- The Frame cell's sampler listener, window only
        startedSampler : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Document and Window the Panel Is In Now
    // ------------------------------------------------------------
    function Na__SiShell__Doc() {
        const root = Na__SiShell__State.root;
        return root && root.ownerDocument ? root.ownerDocument : document;
    }
    function Na__SiShell__Win() {
        return Na__SiShell__Doc().defaultView || window;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make an Element in the Panel's Document
    // ------------------------------------------------------------
    function Na__SiShell__El(tag, className, text) {
        const el = Na__SiShell__Doc().createElement(tag);
        if (className) el.className = className;
        if (text !== undefined && text !== null) el.textContent = text;
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Icon Button (words beside the icon when given)
    // ------------------------------------------------------------
    function Na__SiShell__IconButton(icon, label, title, className, onPress, words) {
        const button = Na__SiShell__El('button', 'na-si-shell__btn' + (className ? ' ' + className : ''));
        button.type = 'button';
        button.setAttribute('aria-label', label);
        button.title = title || label;
        button.innerHTML = Na__SiIcon__Get(icon, 18);
        if (words) button.appendChild(Na__SiShell__El('span', 'na-si-shell__btn-words', words));
        button.addEventListener('click', onPress);
        return button;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Number Formats Every View Shares
    // ------------------------------------------------------------
    // The design contract's section 11.5: counts under 10,000 in full, then
    // "64.2 k", "412 k", "4.67 M"; memory in MB; a space before every unit.
    const Na__SiShell__Format = {
        count : (n) => {
            const v = Math.round(Number(n) || 0);
            const a = Math.abs(v);
            if (a < 10000)   return v.toLocaleString('en-GB');
            if (a < 100000)  return (v / 1000).toFixed(1) + ' k';
            if (a < 999500)  return Math.round(v / 1000) + ' k';
            const m = v / 1e6;
            return (Math.abs(m) < 10 ? m.toFixed(2) : Math.abs(m) < 100 ? m.toFixed(1) : Math.round(m).toLocaleString('en-GB')) + ' M';
        },
        full  : (n) => Math.round(Number(n) || 0).toLocaleString('en-GB'),
        mbNumber : (n) => {
            const mb = (Number(n) || 0) / 1048576;
            if (mb === 0)  return '0';
            if (mb < 0.1)  return '< 0.1';
            return mb < 100 ? mb.toFixed(1) : Math.round(mb).toLocaleString('en-GB');
        },
        bytes : (n) => Na__SiShell__Format.mbNumber(n) + ' MB',
        share : (fraction) => {
            const p = 100 * (Number(fraction) || 0);
            if (p === 0) return '0%';
            return (p < 10 ? p.toFixed(1) : String(Math.round(p))) + '%';
        },
        ms    : (n) => (Number(n) || 0).toFixed(1) + ' ms'
    };
    // ------------------------------------------------------------


    // HELPER FUNCTION | Add the Inspector's Stylesheets to This Page, Once
    // ------------------------------------------------------------
    // At the first open (Build), before any Pop Out: the window copies this
    // page's stylesheets as it opens. A page that never opens it loads none.
    // ------------------------------------------------------------
    function Na__SiShell__AddStyles() {
        Na__SiShell__STYLE_URLS.forEach((href) => {
            if (document.querySelector('link[href="' + href + '"]')) return;
            const link = document.createElement('link');
            link.rel  = 'stylesheet';
            link.href = href;
            document.head.appendChild(link);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read the Tunables (once; the fallback copy serves until then)
    // ------------------------------------------------------------
    function Na__SiShell__ReadConfig() {
        const state = Na__SiShell__State;
        if (state.configRead) return state.configRead;
        state.configRead = fetch(Na__SiShell__CONFIG_URL, { cache : 'no-cache' })
            .then((response) => (response.ok ? response.json() : null))
            .then((json) => {
                if (json && typeof json === 'object') {
                    Object.keys(json).forEach((key) => { if (key.startsWith('SceneInspector__')) state.config[key] = json[key]; });
                }
                Na__SiLink.Na__SiLink__Initialize({ config : state.config });
                if (state.root && !state.inWindow) Na__SiShell__PaintHome();
                return state.config;
            })
            .catch(() => state.config);
        return state.configRead;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Status Line
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Paint the Status Line's Standing Words
    // ------------------------------------------------------------
    function Na__SiShell__PaintStatus() {
        const state = Na__SiShell__State;
        const p     = state.parts;
        if (!p.status) return;
        const F = Na__SiShell__Format;

        // LEFT | The live dot and "Auto refresh", then when it was read and what it found
        const auto = Na__SiSel__GetOption('autoRefresh') !== false;
        p.statusDot.classList.toggle('is-live', auto && !state.stale);
        p.statusAuto.hidden = !auto;
        let read = '';
        let short = '';                                                        // <-- Docked at 380: the time and the objects; the rest is in the tip
        if (state.reading && !state.snapshot) read = 'Reading the scene...';
        else if (!state.index)                read = 'No model yet';
        else if (state.stale)                 read = auto ? 'The scene has changed: reading it again shortly' : 'Out of date: press Refresh (R)';
        else if (state.snapshot) {
            const meta = state.snapshot.Meta || {};
            const at   = meta.takenAtIso ? new Date(meta.takenAtIso).toLocaleTimeString('en-GB', { hour12 : false }) : '';
            read = 'Read ' + (at ? at + ', ' : '') + F.full(state.index.nodes.size) + ' objects, '
                + F.full(Na__SiShell__VisibleCount()) + ' visible, in ' + Math.round(meta.durationMs || 0) + ' ms';
            short = 'Read ' + (at ? at + ', ' : '') + F.full(state.index.nodes.size) + ' objects';
        }
        p.statusRead.textContent = short && state.root.classList.contains('is-narrow') && !state.inWindow ? short : read;
        p.statusRead.classList.toggle('is-stale', state.stale);

        // RIGHT | What is happening now (a said message wins for a few seconds)
        if (!state.sayTimer) {
            const now = [];
            if (state.reading && state.snapshot)            now.push('Reading the scene...');
            if (state.statusText)                           now.push(state.statusText);
            if (Na__SiLink.Na__SiLink__IsIsolated())         now.push('Isolated: Esc shows the rest');
            else if (Na__SiLink.Na__SiLink__ChangedCount() > 0) now.push(F.full(Na__SiLink.Na__SiLink__ChangedCount()) + ' hidden here: Restore shows them');
            if (Na__SiLink.Na__SiLink__IsPicking())          now.push('Pick in 3D: press the model');
            if (!state.inWindow) {
                const frame = Na__SiShell__LastMeasured('frameTimeMs');
                if (frame !== null) now.push('Frame ' + F.ms(frame));
            }
            p.statusNow.textContent = now.join('  ·  ');
            p.statusNow.classList.remove('is-said', 'is-failed');
        }
        p.status.title = [p.statusAuto.hidden ? '' : 'Auto refresh', read, p.statusNow.textContent].filter(Boolean).join('\n');
        if (p.refresh) p.refresh.classList.toggle('is-stale', state.stale);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | How Many Objects Are Visible in the Snapshot (counted once a snapshot)
    // ------------------------------------------------------------
    function Na__SiShell__VisibleCount() {
        const state = Na__SiShell__State;
        if (!state.snapshot) return 0;
        if (state.visibleFor !== state.snapshot) {
            let n = 0;
            (state.snapshot.Nodes || []).forEach((record) => { if (record.visibleEffective) n++; });
            state.visibleFor   = state.snapshot;
            state.visibleCount = n;
        }
        return state.visibleCount;
    }
    // ------------------------------------------------------------


    // FUNCTION | Say Something in the Status Line for a Few Seconds (on the right)
    // ------------------------------------------------------------
    function Na__SiShell__Say(message, isError) {
        const state = Na__SiShell__State;
        const now   = state.parts.statusNow;
        if (!now || !message) return;
        window.clearTimeout(state.sayTimer);
        now.textContent = message;
        now.classList.toggle('is-failed', isError === true);
        now.classList.toggle('is-said', isError !== true);
        state.sayTimer = window.setTimeout(() => { state.sayTimer = 0; Na__SiShell__PaintStatus(); }, state.config.SceneInspector__Shell__SayMs || 4500);
        if (isError) console.warn(Na__SiShell__LOG, message);
    }
    // ------------------------------------------------------------


    // FUNCTION | A View's Standing Words in the Status Line ("12 of 6,412")
    // ------------------------------------------------------------
    function Na__SiShell__SetStatusText(text) {
        Na__SiShell__State.statusText = text || '';
        Na__SiShell__PaintStatus();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Totals Strip
// -----------------------------------------------------------------------------

    // FUNCTION | Paint the Totals: the Scene's, and the Selection's Share When There Is One
    // ------------------------------------------------------------
    function Na__SiShell__PaintTotals() {
        const state = Na__SiShell__State;
        const cells = state.parts.totalCells;
        if (!cells) return;
        const F      = Na__SiShell__Format;
        const index  = state.index;
        const snapT  = state.snapshot && state.snapshot.Totals ? state.snapshot.Totals : {};
        const root   = index ? index.nodes.get(index.rootId) : null;
        const ids    = Na__SiSel__Get().filter((id) => index && index.nodes.has(id) && id !== index.rootId);

        // SELECTION | Summed over the chosen nodes, none counted twice
        let sel = null;
        if (index && ids.length) {
            const idSet = new Set(ids);
            sel = {};
            ids.forEach((id) => {
                let p = index.nodes.get(id).parentId;
                while (p) { if (idSet.has(p)) return; p = index.nodes.get(p) ? index.nodes.get(p).parentId : null; }
                const sub = index.nodes.get(id).sub;
                Object.keys(sub).forEach((k) => { sel[k] = (sel[k] || 0) + sub[k]; });
            });
        }

        const totalOf = (def) => {
            if (!index)                       return null;
            if (def.key === 'materials')      return snapT.materialsUnique != null ? snapT.materialsUnique : index.totals.materials;
            if (def.key === 'textures')       return snapT.texturesUnique != null ? snapT.texturesUnique : index.totals.textures;
            if (def.key === 'memoryBytes')    return (snapT.geometryBytes || 0) + (snapT.textureBytesEst || 0) || (root ? root.sub.memoryBytes : 0);
            return root ? root.sub[def.field] || 0 : 0;
        };
        const fmtOf = (def) => (def.kind === 'bytes' ? F.bytes : F.count);
        const extra = {
            drawn    : root ? root.sub.triangles || 0 : 0,
            vertices : root ? root.sub.vertices || 0 : 0
        };

        Na__SiShell__TOTALS.forEach((def) => {
            const cell = cells[def.key];
            if (!cell || def.live) return;
            const total    = totalOf(def);
            const fmt      = fmtOf(def);
            const selValue = sel && def.field ? sel[def.field] || 0 : null;
            const share    = selValue !== null && total > 0 ? Math.min(1, selValue / total) : 0;

            cell.value.textContent = '';
            if (total === null) {
                cell.value.textContent = '–';
            } else if (selValue !== null) {
                cell.value.appendChild(Na__SiShell__El('b', 'na-si-shell__total-sel', def.kind === 'bytes' ? F.mbNumber(selValue) : fmt(selValue)));   // <-- "0.3 / 0.6 MB": one unit
                cell.value.appendChild(Na__SiShell__El('span', 'na-si-shell__total-of', ' / ' + fmt(total)));
            } else {
                cell.value.textContent = fmt(total);
            }
            cell.value.classList.toggle('is-zero', total === 0 && selValue === null);
            cell.bar.style.width = (100 * share).toFixed(1) + '%';
            cell.root.classList.toggle('has-share', selValue !== null);

            // TIP | The exact figure, what it means, and the share
            const lines = [def.words + ': ' + (total === null ? 'not read yet' : (def.kind === 'bytes' ? F.bytes(total) : F.full(total)))];
            if (def.tip) lines.push(def.tip);
            if (def.key === 'triangles' && index) {
                lines.push('Triangles drawn (fat lines too, as the GPU draws them): ' + F.full(extra.drawn));
                lines.push('Vertices: ' + F.full(extra.vertices));
            }
            if (def.key === 'drawCalls') {
                const measured = Na__SiShell__LastMeasured('drawCalls');
                if (measured !== null) lines.push('Last measured frame: ' + F.full(measured));
            }
            if (selValue !== null) lines.push('The selection: ' + (def.kind === 'bytes' ? F.bytes(selValue) : F.full(selValue)) + ', ' + F.share(share) + ' of the scene');
            cell.root.title = lines.join('\n');
        });

        // DOCKED | The strip's own tip carries the cells docked leaves out
        if (state.parts.totals) {
            state.parts.totals.title = index ? [
                'Objects: ' + F.full(totalOf(Na__SiShell__TOTALS[0])),
                'Meshes: ' + F.full(totalOf(Na__SiShell__TOTALS[1])),
                'Vertices: ' + F.full(extra.vertices),
                'Materials: ' + F.full(totalOf(Na__SiShell__TOTALS[5])),
                'Textures: ' + F.full(totalOf(Na__SiShell__TOTALS[6]))
            ].join('\n') : '';
        }
        Na__SiShell__PaintFrame();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Sampler's Newest Value of a Field, or null
    // ------------------------------------------------------------
    function Na__SiShell__LastMeasured(field) {
        if (!Na__SiSampler.Na__SiSampler__IsRunning()) return null;
        const latest = Na__SiSampler.Na__SiSampler__GetLatest();
        return latest && Number.isFinite(latest[field]) ? latest[field] : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint the Live Frame Cell (the window only)
    // ------------------------------------------------------------
    function Na__SiShell__PaintFrame() {
        const state = Na__SiShell__State;
        const cell  = state.parts.totalCells ? state.parts.totalCells.frame : null;
        if (!cell) return;
        const stats = Na__SiSampler.Na__SiSampler__IsRunning() ? Na__SiSampler.Na__SiSampler__GetStats('frameTimeMs', 1000) : null;
        const ms    = stats && stats.count ? stats.p50 : NaN;
        cell.value.textContent = Number.isFinite(ms) ? Na__SiShell__Format.ms(ms) : 'idle';
        cell.value.classList.toggle('is-zero', !Number.isFinite(ms));
        cell.root.title = 'Frame: ' + (Number.isFinite(ms) ? Na__SiShell__Format.ms(ms) : 'no frame drawn in the last second (the app draws only when something moves)') +
            '\nThe median of the last second, measured while the inspector is in its window';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Frame Cell Listens Only in the Window; Docked, Nothing Runs for It
    // ------------------------------------------------------------
    function Na__SiShell__WatchFrames(on) {
        const state = Na__SiShell__State;
        if (on && state.open && state.inWindow && state.scene) {
            if (!Na__SiSampler.Na__SiSampler__IsRunning()) {
                if (Na__SiSampler.Na__SiSampler__Start(state.scene)) state.startedSampler = true;
            }
            if (!state.frameOff) {
                let last = 0;
                state.frameOff = Na__SiSampler.Na__SiSampler__Subscribe(() => {
                    const now = performance.now();
                    if (now - last < 500) return;                              // <-- Twice a second is plenty for a number
                    last = now;
                    Na__SiShell__PaintFrame();
                });
            }
            Na__SiShell__PaintFrame();
            return;
        }
        if (state.frameOff) { state.frameOff(); state.frameOff = null; }
        // The sampler stops only if the shell started it and Performance never took it on
        if (state.startedSampler && !state.mounted.has('performance')) Na__SiSampler.Na__SiSampler__Stop();
        if (!state.open || !state.mounted.has('performance')) state.startedSampler = false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Reading the Scene
// -----------------------------------------------------------------------------

    // FUNCTION | Read the Scene Again and Hand the Snapshot to Every View
    // ------------------------------------------------------------
    function Na__SiShell__Refresh() {
        const state = Na__SiShell__State;
        if (!state.scene || !state.open) return Promise.resolve(null);
        if (state.reading) return state.reading;

        const root = state.root;
        state.skeletonTimer = window.setTimeout(() => { if (state.reading && root) root.classList.add('is-reading'); }, state.config.SceneInspector__Shell__SkeletonAfterMs || 300);
        Na__SiLink.Na__SiLink__Highlight([]);                                  // <-- Its outline is not part of the scene being read

        state.reading = Na__SiSnap.Na__SiSnap__Take(state.scene, { renderer : state.renderer })
            .then((snapshot) => {
                if (!state.open) return null;                                  // <-- Closed while it read
                const index = Na__SiIndex__Build(snapshot, (i) => Na__SiSnap.Na__SiSnap__ObjectAt(snapshot, i));
                state.snapshot  = snapshot;
                state.index     = index;
                state.stale     = false;
                state.signature = Na__SiShell__Signature();
                Na__SiLink.Na__SiLink__SetResolver(
                    (id) => { const node = index && index.nodes.get(id); return node ? Na__SiSnap.Na__SiSnap__ObjectAt(snapshot, node.nodeIndex) : null; },
                    (object) => (index && index.nodes.has(object.uuid) ? object.uuid : null)
                );
                const keep = Na__SiSel__Get().filter((id) => index && index.nodes.has(id));   // <-- What is gone leaves the selection
                if (keep.length !== Na__SiSel__Get().length) Na__SiSel__Set(keep, 'shell');
                return snapshot;
            })
            .catch((error) => {
                console.error(Na__SiShell__LOG, 'reading the scene failed:', error);
                Na__SiShell__Say('Reading the scene failed: ' + (error && error.message ? error.message : error), true);
                return null;
            })
            .finally(() => {
                window.clearTimeout(state.skeletonTimer);
                state.reading = null;
                if (root) root.classList.remove('is-reading');
                if (!state.open) return;
                Na__SiShell__PaintTotals();
                Na__SiShell__PaintStatus();
                Na__SiShell__UpdateViews();
                Na__SiShell__PaintMeasureSelects();                            // <-- A view may change its choices with the scene (no storeys: no Colour by Storey, V3)
                Na__SiLink.Na__SiLink__Highlight(Na__SiShell__HighlightIds(Na__SiSel__Get()));
                Na__SiDetails__Refresh();
                if (Na__SiShell__HeatIsOn() && typeof state.heat.Na__SiHeat__Refresh === 'function') state.heat.Na__SiHeat__Refresh();   // <-- The scene was read again: its classes follow
            });
        Na__SiShell__PaintStatus();
        return state.reading;
    }
    // ------------------------------------------------------------


    // HANDLER | The Scene Changed While the Inspector Is Open
    // ------------------------------------------------------------
    function Na__SiShell__OnSceneChanged() {
        const state = Na__SiShell__State;
        if (!state.open || state.stale) return;
        state.stale = true;
        Na__SiShell__PaintStatus();                                            // <-- Auto refresh picks it up on its next check
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Cheap Fingerprint of the Scene (the data layer's, or a count of objects and visible objects)
    // ------------------------------------------------------------
    function Na__SiShell__Signature() {
        const state = Na__SiShell__State;
        if (!state.scene) return null;
        if (typeof Na__SiSnap.Na__SiSnap__Signature === 'function') {
            try { return String(Na__SiSnap.Na__SiSnap__Signature(state.scene)); } catch (error) { /* falls back below */ }
        }
        let all = 0;
        let shown = 0;
        state.scene.traverse((object) => {
            if (object.userData && object.userData.Na__SceneInspectorOwned) return;
            all++;
        });
        state.scene.traverseVisible((object) => {
            if (object.userData && object.userData.Na__SceneInspectorOwned) return;
            shown++;
        });
        return all + ':' + shown;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Person in the Middle of Something (a press held, a field typed in)?
    // ------------------------------------------------------------
    function Na__SiShell__IsBusy() {
        const state = Na__SiShell__State;
        if (state.pointerDown) return true;
        const active = Na__SiShell__Doc().activeElement;
        return Boolean(active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT'));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Check: Has the Scene Changed Since It Was Read?
    // ------------------------------------------------------------
    // Auto refresh on: re-read (the selection, what is unfolded and the
    // scroll are kept). Off: say it is out of date and let Refresh pulse.
    // ------------------------------------------------------------
    function Na__SiShell__WatchTick() {
        const state = Na__SiShell__State;
        if (!state.open || state.reading || !state.index) return;
        const now = Na__SiShell__Signature();
        const changed = state.stale || (now !== null && state.signature !== null && now !== state.signature);
        if (!changed) return;
        if (Na__SiSel__GetOption('autoRefresh') !== false) {
            if (!Na__SiShell__IsBusy()) Na__SiShell__Refresh();
            return;
        }
        if (!state.stale) { state.stale = true; Na__SiShell__PaintStatus(); }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Start and Stop the Check (only while open: nothing runs when shut)
    // ------------------------------------------------------------
    function Na__SiShell__StartWatch() {
        const state = Na__SiShell__State;
        if (!state.open || state.watchTimer) return;
        const down = () => { state.pointerDown = true; };
        const up   = () => { state.pointerDown = false; };
        window.addEventListener('pointerdown', down, true);
        window.addEventListener('pointerup', up, true);
        window.addEventListener('pointercancel', up, true);
        state.watchOffs = [
            () => window.removeEventListener('pointerdown', down, true),
            () => window.removeEventListener('pointerup', up, true),
            () => window.removeEventListener('pointercancel', up, true)
        ];
        state.watchTimer = window.setInterval(Na__SiShell__WatchTick, state.config.SceneInspector__Shell__WatchIntervalMs || 1000);
    }
    function Na__SiShell__StopWatch() {
        const state = Na__SiShell__State;
        window.clearInterval(state.watchTimer);
        state.watchTimer = 0;
        (state.watchOffs || []).forEach((off) => off());
        state.watchOffs = [];
        state.pointerDown = false;
        state.signature = null;
    }
    // ------------------------------------------------------------


    // HANDLER | Only What Is Shown Changed: Repaint Eyes and the Selection Pane
    // ------------------------------------------------------------
    function Na__SiShell__OnVisibilityChanged() {
        if (!Na__SiShell__State.open) return;
        Na__SiSel__SetOption('visibility', Date.now());
        Na__SiDetails__Refresh();
        Na__SiShell__PaintStatus();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Views
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Call a View's Hook, Never Letting One View Break the Rest
    // ------------------------------------------------------------
    function Na__SiShell__Call(view, hook, ...args) {
        if (!view || typeof view[hook] !== 'function') return;
        try { view[hook](...args); }
        catch (error) { console.error(Na__SiShell__LOG, 'view "' + view.id + '" failed in ' + hook + ':', error); }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Views the Tabs Offer Here (the window keeps the tree on the left)
    // ------------------------------------------------------------
    function Na__SiShell__TabViews() {
        const all = Na__SiViews__List();
        return Na__SiShell__State.inWindow ? all.filter((v) => v.id !== 'tree') : all;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Mount a View Into Its Slot (once)
    // ------------------------------------------------------------
    function Na__SiShell__EnsureMounted(view) {
        const state = Na__SiShell__State;
        if (state.mounted.has(view.id)) return state.mounted.get(view.id);
        const host = view.id === 'tree' ? state.parts.treeSlot : state.parts.viewHost;
        const slot = Na__SiShell__El('div', 'na-si-shell__slot na-si-shell__slot--' + view.id);
        slot.setAttribute('role', 'tabpanel');
        host.appendChild(slot);
        state.mounted.set(view.id, slot);
        (view.options || []).forEach((option) => Na__SiSel__Default(option.key, option.value));
        Na__SiShell__Call(view, 'mount', slot, state.ctx);
        if (state.snapshot) Na__SiShell__Call(view, 'update', state.snapshot, state.ctx);
        return slot;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hand the New Snapshot to Every Mounted View
    // ------------------------------------------------------------
    function Na__SiShell__UpdateViews() {
        const state = Na__SiShell__State;
        state.mounted.forEach((slot, id) => Na__SiShell__Call(Na__SiViews__Get(id), 'update', state.snapshot, state.ctx));
    }
    // ------------------------------------------------------------


    // FUNCTION | Show a View (by id)
    // ------------------------------------------------------------
    function Na__SiShell__ShowView(id) {
        const state = Na__SiShell__State;
        if (!state.root) return;
        const tabs  = Na__SiShell__TabViews();
        let view    = tabs.find((v) => v.id === id) || tabs[0] || null;
        const prev  = state.activeView;
        state.activeView = view ? view.id : null;
        if (view) Na__SiSel__SetLayout('view', view.id);

        // The tree is always mounted: it is the left pane in a window, the first tab docked
        const tree = Na__SiViews__Get('tree');
        if (tree) Na__SiShell__EnsureMounted(tree);
        if (view) Na__SiShell__EnsureMounted(view);

        state.mounted.forEach((slot, slotId) => {
            const shownNow = slotId === 'tree' ? (state.inWindow || state.activeView === 'tree') : slotId === state.activeView;
            slot.hidden = !shownNow;
        });
        if (prev && prev !== state.activeView && (prev !== 'tree' || !state.inWindow)) Na__SiShell__Call(Na__SiViews__Get(prev), 'hide', state.ctx);
        if (view && prev !== state.activeView) Na__SiShell__Call(view, 'show', state.ctx);

        state.root.classList.toggle('is-tree-view', state.activeView === 'tree');
        state.root.classList.toggle('has-views', Na__SiViews__List().some((v) => v.id !== 'tree'));
        Na__SiShell__PaintTabs();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint the View Tabs
    // ------------------------------------------------------------
    function Na__SiShell__PaintTabs() {
        const state = Na__SiShell__State;
        const bar   = state.parts.tabs;
        if (!bar) return;
        bar.innerHTML = '';
        const tabs = Na__SiShell__TabViews();
        bar.hidden = tabs.length < 2;                                          // <-- One view needs no tabs, in either home
        tabs.forEach((view, i) => {
            const tab = Na__SiShell__El('button', 'na-si-shell__tab' + (view.id === state.activeView ? ' is-active' : ''));
            tab.type = 'button';
            tab.setAttribute('role', 'tab');
            tab.setAttribute('aria-selected', String(view.id === state.activeView));
            tab.title = view.title + (i < 5 ? ' (' + (i + 1) + ')' : '');
            if (view.icon) tab.innerHTML = view.icon;
            tab.appendChild(Na__SiShell__El('span', null, view.title));
            tab.addEventListener('click', () => Na__SiShell__ShowView(view.id));
            bar.appendChild(tab);
        });
    }
    // ------------------------------------------------------------


    // HANDLER | A View Registered While the Inspector Is Built
    // ------------------------------------------------------------
    function Na__SiShell__OnViewRegistered() {
        const state = Na__SiShell__State;
        if (!state.open) return;
        Na__SiShell__ShowView(state.activeView || Na__SiSel__GetLayout('view'));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Selection and the 3D Link
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Ids to Outline (the whole scene needs no box)
    // ------------------------------------------------------------
    function Na__SiShell__HighlightIds(ids) {
        const index = Na__SiShell__State.index;
        return (ids || []).filter((id) => !index || id !== index.rootId);
    }
    // ------------------------------------------------------------


    // HANDLER | The Shared Selection Changed
    // ------------------------------------------------------------
    function Na__SiShell__OnSelection(ids, source) {
        const state = Na__SiShell__State;
        if (!state.open) return;
        Na__SiLink.Na__SiLink__Highlight(Na__SiShell__HighlightIds(ids));
        state.root.classList.toggle('has-selection', ids.length > 0);          // <-- Docked, the Selection is its short line until asked (M11)
        state.mounted.forEach((slot, id) => Na__SiShell__Call(Na__SiViews__Get(id), 'onSelection', ids, state.ctx, source));
        Na__SiDetails__Refresh();
        Na__SiShell__PaintTotals();
    }
    // ------------------------------------------------------------


    // HANDLER | An Option Changed: Tell the Views, Keep the Toolbar in Step
    // ------------------------------------------------------------
    function Na__SiShell__OnOption(key) {
        const state = Na__SiShell__State;
        if (!state.open) return;
        if (key === 'search' && state.parts.search && state.parts.search.value !== (Na__SiSel__GetOption('search') || '')) {
            state.parts.search.value = Na__SiSel__GetOption('search') || '';
        }
        if (key === 'density') state.root.classList.toggle('is-compact', Na__SiSel__GetOption('density') === 'compact');
        if (key && key.startsWith('filter.')) Na__SiShell__PaintFilterButton();
        if (key === 'linesFollowMesh') Na__SiLink.Na__SiLink__SetPairLinework(Na__SiSel__GetOption('linesFollowMesh') !== false);
        if (key === 'sizeBy' || key === 'colourBy') Na__SiShell__PaintMeasureSelects();
        if (key === 'autoRefresh' && Na__SiSel__GetOption('autoRefresh') !== false && state.stale) Na__SiShell__Refresh();
        if (key === 'autoRefresh') Na__SiShell__PaintStatus();
        state.mounted.forEach((slot, id) => Na__SiShell__Call(Na__SiViews__Get(id), 'onOptions', key, state.ctx));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Selection Now, or Say There Is None
    // ------------------------------------------------------------
    function Na__SiShell__Chosen() {
        const ids = Na__SiShell__HighlightIds(Na__SiSel__Get());
        if (ids.length === 0) Na__SiShell__Say('Select something first');
        return ids;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Actions (toolbar, keys and the Selection pane all come here)
    // ------------------------------------------------------------
    function Na__SiShell__FrameSelection() {
        const ids = Na__SiShell__Chosen();
        if (ids.length && !Na__SiLink.Na__SiLink__Frame(ids)) Na__SiShell__Say('That has no size to frame');
    }
    function Na__SiShell__ToggleHide() {
        const ids = Na__SiShell__Chosen();
        if (!ids.length) return;
        if (ids.some((id) => Na__SiLink.Na__SiLink__IsVisible(id))) Na__SiLink.Na__SiLink__Hide(ids); else Na__SiLink.Na__SiLink__Show(ids);
        Na__SiShell__OnVisibilityChanged();
    }
    function Na__SiShell__ToggleIsolate() {
        if (Na__SiLink.Na__SiLink__IsIsolated()) { Na__SiLink.Na__SiLink__ExitIsolate(); Na__SiShell__OnVisibilityChanged(); Na__SiShell__PaintToolbar(); return; }
        const ids = Na__SiShell__Chosen();
        if (!ids.length) return;
        Na__SiLink.Na__SiLink__Isolate(ids);
        Na__SiShell__OnVisibilityChanged();
        Na__SiShell__PaintToolbar();
    }
    function Na__SiShell__Restore() {
        const n = Na__SiLink.Na__SiLink__ShowAll();                           // <-- Only what the inspector hid: never what the app hid
        Na__SiShell__OnVisibilityChanged();
        Na__SiShell__PaintToolbar();
        Na__SiShell__Say(n ? 'Restored: showing again what the inspector hid' : 'The inspector has hidden nothing');
    }
    // Heat in 3D is its own module (Na__SceneInspector__Heat__.js), loaded at
    // its first press so a closed or never-used inspector costs nothing.
    async function Na__SiShell__LoadHeat() {
        const state = Na__SiShell__State;
        if (state.heat) return state.heat;
        try {
            state.heat = await import('./Na__SceneInspector__Heat__.js');
        } catch (error) {
            console.warn(Na__SiSeam__LOG_PREFIX + 'Heat in 3D did not load', error);
            state.heat = null;
        }
        return state.heat;
    }
    async function Na__SiShell__ToggleHeat() {
        const heat = await Na__SiShell__LoadHeat();
        if (!heat || typeof heat.Na__SiHeat__Toggle !== 'function') { Na__SiShell__Say('Heat in 3D is not ready', true); return; }
        heat.Na__SiHeat__Toggle();
        Na__SiShell__PaintToolbar();
    }
    function Na__SiShell__HeatIsOn() {
        const heat = Na__SiShell__State.heat;
        return !!(heat && typeof heat.Na__SiHeat__IsOn === 'function' && heat.Na__SiHeat__IsOn());
    }
    function Na__SiShell__TogglePick() {
        const on = !Na__SiLink.Na__SiLink__IsPicking();
        Na__SiLink.Na__SiLink__SetPickMode(on, (id) => {
            if (!id) { Na__SiShell__Say('Nothing the inspector knows is there'); return; }
            Na__SiSel__Set([id], '3d');
            if (Na__SiShell__State.inWindow) Na__DevWin__Focus(Na__SiShell__WINDOW_KEY);
        });
        Na__SiShell__PaintToolbar();
        Na__SiShell__PaintStatus();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Pressed States on the Toolbar
    // ------------------------------------------------------------
    function Na__SiShell__PaintToolbar() {
        const p = Na__SiShell__State.parts;
        if (p.pick)    { p.pick.classList.toggle('is-on', Na__SiLink.Na__SiLink__IsPicking()); p.pick.setAttribute('aria-pressed', String(Na__SiLink.Na__SiLink__IsPicking())); }
        if (p.isolate) { p.isolate.classList.toggle('is-on', Na__SiLink.Na__SiLink__IsIsolated()); p.isolate.setAttribute('aria-pressed', String(Na__SiLink.Na__SiLink__IsIsolated())); }
        if (p.density) p.density.classList.toggle('is-on', Na__SiSel__GetOption('density') === 'compact');
        if (p.heat)    { p.heat.classList.toggle('is-on', Na__SiShell__HeatIsOn()); p.heat.setAttribute('aria-pressed', String(Na__SiShell__HeatIsOn())); }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Popovers: Filter, View Options, Export
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Close Every Open Popover
    // ------------------------------------------------------------
    function Na__SiShell__ClosePopovers(except) {
        const pops = Na__SiShell__State.parts.popovers || [];
        pops.forEach((pop) => { if (pop !== except) pop.hidden = true; });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Toolbar Button That Opens a Popover Under It
    // ------------------------------------------------------------
    function Na__SiShell__PopoverButton(icon, label, title, fill, words) {
        const wrap = Na__SiShell__El('div', 'na-si-shell__pop-wrap');
        const pop  = Na__SiShell__El('div', 'na-si-shell__popover');
        pop.hidden = true;
        pop.addEventListener('click', (event) => event.stopPropagation());
        const button = Na__SiShell__IconButton(icon, label, title, null, (event) => {
            event.stopPropagation();
            const opening = pop.hidden;
            Na__SiShell__ClosePopovers(pop);
            if (opening) { pop.innerHTML = ''; fill(pop); }
            pop.hidden = !opening;
        }, words);
        button.setAttribute('aria-haspopup', 'true');
        wrap.appendChild(button);
        wrap.appendChild(pop);
        Na__SiShell__State.parts.popovers.push(pop);
        return { wrap, button, pop };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Row of Choice Chips (one value, or several)
    // ------------------------------------------------------------
    function Na__SiShell__Chips(pop, heading, choices, isOn, onPress) {
        pop.appendChild(Na__SiShell__El('div', 'na-si-shell__pop-heading', heading));
        const row = Na__SiShell__El('div', 'na-si-shell__chips');
        choices.forEach(([value, words]) => {
            const chip = Na__SiShell__El('button', 'na-si-shell__chip' + (isOn(value) ? ' is-on' : ''), words);
            chip.type = 'button';
            chip.setAttribute('aria-pressed', String(isOn(value)));
            chip.addEventListener('click', () => {
                onPress(value);
                row.querySelectorAll('.na-si-shell__chip').forEach((c, i) => {
                    const on = isOn(choices[i][0]);
                    c.classList.toggle('is-on', on);
                    c.setAttribute('aria-pressed', String(on));
                });
            });
            row.appendChild(chip);
        });
        pop.appendChild(row);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fill the Filter Popover
    // ------------------------------------------------------------
    function Na__SiShell__FillFilter(pop) {
        const types = () => (Array.isArray(Na__SiSel__GetOption('filter.types')) ? Na__SiSel__GetOption('filter.types') : []);
        Na__SiShell__Chips(pop, 'Types (none chosen shows all)', Na__SiShell__FILTER_TYPES, (v) => types().includes(v), (v) => {
            const now = types();
            Na__SiSel__SetOption('filter.types', now.includes(v) ? now.filter((t) => t !== v) : [...now, v]);
        });
        Na__SiShell__Chips(pop, 'Hidden objects', [['show', 'Show'], ['dim', 'Dim'], ['hide', 'Leave out']],
            (v) => (Na__SiSel__GetOption('filter.hidden') || 'show') === v, (v) => Na__SiSel__SetOption('filter.hidden', v));
        Na__SiShell__Chips(pop, 'Empty groups', [['show', 'Show'], ['hide', 'Leave out']],
            (v) => (Na__SiSel__GetOption('filter.emptyGroups') || 'show') === v, (v) => Na__SiSel__SetOption('filter.emptyGroups', v));
        const clear = Na__SiShell__El('button', 'na-si-shell__pop-link', 'Clear the filter');
        clear.type = 'button';
        clear.addEventListener('click', () => {
            Na__SiSel__SetOption('filter.types', []);
            Na__SiSel__SetOption('filter.hidden', 'show');
            Na__SiSel__SetOption('filter.emptyGroups', 'show');
            pop.innerHTML = '';
            Na__SiShell__FillFilter(pop);
        });
        pop.appendChild(clear);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show When a Filter Is On
    // ------------------------------------------------------------
    function Na__SiShell__PaintFilterButton() {
        const button = Na__SiShell__State.parts.filter;
        if (!button) return;
        const types = Na__SiSel__GetOption('filter.types');
        const on = (Array.isArray(types) && types.length > 0) || (Na__SiSel__GetOption('filter.hidden') || 'show') !== 'show' || (Na__SiSel__GetOption('filter.emptyGroups') || 'show') !== 'show';
        button.classList.toggle('is-on', on);
        button.title = on ? 'Filter: on' : 'Filter by type and visibility';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Choices a View Declares for a Shared Option (Size by, Colour by)
    // ------------------------------------------------------------
    function Na__SiShell__ChoicesOf(key) {
        for (const view of Na__SiViews__List()) {
            const option = (view.options || []).find((o) => o.key === key && Array.isArray(o.choices));
            if (option) return { choices : option.choices, value : option.value };
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fill and Set the Window's Size By and Colour By
    // ------------------------------------------------------------
    function Na__SiShell__PaintMeasureSelects() {
        const selects = Na__SiShell__State.parts.measureSelects || {};
        Object.keys(selects).forEach((key) => {
            const select = selects[key];
            const found  = Na__SiShell__ChoicesOf(key);
            select.closest('label').hidden = !found;
            if (!found) return;
            const signature = found.choices.map((c) => c[0]).join('|');
            if (select.dataset.choices !== signature) {
                select.innerHTML = '';
                found.choices.forEach(([value, words]) => {
                    const option = Na__SiShell__El('option', null, words);
                    option.value = value;
                    select.appendChild(option);
                });
                select.dataset.choices = signature;
            }
            select.value = Na__SiShell__ChoiceNow(key, found);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A View Option's Choice Now: the Kept One if the View Still Offers It, Else the View's Own (V3)
    // ------------------------------------------------------------
    // A kept "storey" on a model with no storeys would leave the select blank.
    // ------------------------------------------------------------
    function Na__SiShell__ChoiceNow(key, found) {
        const now = Na__SiSel__GetOption(key);
        return now != null && found.choices.some((c) => c[0] === now) ? now : found.value;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An On / Off Switch Row in a Popover
    // ------------------------------------------------------------
    function Na__SiShell__Switch(pop, words, title, key) {
        const row  = Na__SiShell__El('label', 'na-si-shell__switch-row');
        row.title  = title;
        row.appendChild(Na__SiShell__El('span', 'na-si-shell__switch-words', words));
        const box  = Na__SiShell__El('input', 'na-si-shell__switch');
        box.type   = 'checkbox';
        box.setAttribute('role', 'switch');
        box.checked = Na__SiSel__GetOption(key) !== false;
        box.addEventListener('change', () => Na__SiSel__SetOption(key, box.checked));
        row.appendChild(box);
        pop.appendChild(row);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fill the View Options Popover (the design contract's section 4)
    // ------------------------------------------------------------
    function Na__SiShell__FillViewOptions(pop) {
        const state = Na__SiShell__State;
        if (!state.inWindow) {
            [['sizeBy', 'Size by'], ['colourBy', 'Colour by']].forEach(([key, words]) => {
                const found = Na__SiShell__ChoicesOf(key);
                if (!found) return;
                Na__SiShell__Chips(pop, words, found.choices,
                    (v) => Na__SiShell__ChoiceNow(key, found) === v, (v) => Na__SiSel__SetOption(key, v));
            });
        }
        Na__SiShell__Chips(pop, 'Names', [['readable', 'Readable'], ['saved', 'As saved']],
            (v) => (Na__SiSel__GetOption('names') || 'readable') === v, (v) => Na__SiSel__SetOption('names', v));
        Na__SiShell__Chips(pop, 'Rows', [['comfortable', 'Comfortable'], ['compact', 'Compact']],
            (v) => (Na__SiSel__GetOption('density') || 'comfortable') === v, (v) => { Na__SiSel__SetOption('density', v); Na__SiShell__PaintToolbar(); });
        Na__SiShell__Switch(pop, 'Auto refresh', 'Read the scene again by itself when it changes', 'autoRefresh');
        Na__SiShell__Switch(pop, 'Linework follows its mesh', 'Hide, show and isolate take a mesh\'s linework with it', 'linesFollowMesh');
        Na__SiShell__Switch(pop, 'Include app objects', 'Vegetation fill, outlines and the like: objects the app adds, not the model', 'includeAppObjects');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fill the Export Menu
    // ------------------------------------------------------------
    function Na__SiShell__FillExport(pop) {
        const state = Na__SiShell__State;
        const item = (words, title, run) => {
            const button = Na__SiShell__El('button', 'na-si-shell__menu-item', words);
            button.type  = 'button';
            button.title = title;
            button.addEventListener('click', () => {
                Na__SiShell__ClosePopovers();
                if (!state.index) { Na__SiShell__Say('Nothing read yet'); return; }
                try { run(); } catch (error) { Na__SiShell__Say('Export failed: ' + error.message, true); }
            });
            pop.appendChild(button);
        };
        const doc = Na__SiShell__Doc();
        const win = Na__SiShell__Win();
        const text = () => Na__SiReport__TreeText(state.index, (id) => Na__SiLink.Na__SiLink__IsVisible(id), state.config.SceneInspector__Tree__InstanceMinCount);
        item('Copy the tree as text', 'The old inspector\'s report: concise, then full with states and figures', () => {
            Na__SiReport__Copy(doc, win, text()).then((ok) => Na__SiShell__Say(ok ? 'Copied the tree as text' : 'The browser refused to copy', !ok));
        });
        item('Download the tree as text (.txt)', Na__SiSeam__FILE_PREFIX + '_SceneLog_<time>.txt', () => {
            Na__SiReport__Download(doc, win, Na__SiSeam__FILE_PREFIX + '_SceneLog_' + Na__SiReport__Stamp() + '.txt', text(), 'text/plain');
            Na__SiShell__Say('Downloaded the tree as text');
        });
        item('CSV of the tree as shown', 'The rows the tree shows now, with their figures, for a spreadsheet', () => {
            Na__SiReport__Download(doc, win, Na__SiSeam__FILE_PREFIX + '_SceneTree_' + Na__SiReport__Stamp() + '.csv', Na__SiReport__TreeCsv(Na__SiTree__VisibleRecords()), 'text/csv');
            Na__SiShell__Say('Downloaded the tree as CSV');
        });
        item('CSV of every object', 'One row an object, with its path and its figures', () => {
            Na__SiReport__Download(doc, win, Na__SiSeam__FILE_PREFIX + '_SceneObjects_' + Na__SiReport__Stamp() + '.csv', Na__SiSnap.Na__SiSnap__ToCsv(state.snapshot), 'text/csv');
            Na__SiShell__Say('Downloaded every object as CSV');
        });
        item('JSON snapshot', 'Everything read: objects, materials, textures, geometries, totals', () => {
            Na__SiReport__Download(doc, win, Na__SiSeam__FILE_PREFIX + '_SceneSnapshot_' + Na__SiReport__Stamp() + '.json', Na__SiSnap.Na__SiSnap__ToJson(state.snapshot), 'application/json');
            Na__SiShell__Say('Downloaded the snapshot as JSON');
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Keyboard
// -----------------------------------------------------------------------------

    // HANDLER | A Key in the Panel: the Panel's, Never the App's
    // ------------------------------------------------------------
    function Na__SiShell__OnKeyDown(event) {
        const state  = Na__SiShell__State;
        event.stopPropagation();                                               // <-- The app's shortcuts listen on the page's window
        const target = event.target;
        const typing = target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA');
        const key    = event.key;

        if ((event.ctrlKey || event.metaKey) && (key === 'f' || key === 'F')) { event.preventDefault(); Na__SiShell__FocusSearch(); return; }
        if (event.ctrlKey || event.metaKey || event.altKey) return;

        if (typing) {
            if (key === 'Escape' && target === state.parts.search) {
                if (target.value) { target.value = ''; Na__SiSel__SetOption('search', ''); } else Na__SiTree__Focus();
                event.preventDefault();
            } else if (key === 'Enter' && target === state.parts.search) {
                Na__SiTree__Focus();
                event.preventDefault();
            }
            return;
        }

        let handled = true;
        switch (key) {
            case '/'      : Na__SiShell__FocusSearch(); break;
            case 'f': case 'F': case 'Enter': Na__SiShell__FrameSelection(); break;
            case 'h': case 'H': Na__SiShell__ToggleHide(); break;
            case 'i': case 'I': Na__SiShell__ToggleIsolate(); break;
            case 'p': case 'P': Na__SiShell__TogglePick(); break;
            case 'r': case 'R': Na__SiShell__Refresh(); break;
            case 'Escape':
                if (!Na__SiShell__ClosePopoversIfOpen()) {
                    if (Na__SiLink.Na__SiLink__IsIsolated())     { Na__SiLink.Na__SiLink__ExitIsolate(); Na__SiShell__OnVisibilityChanged(); Na__SiShell__PaintToolbar(); }
                    else if (Na__SiLink.Na__SiLink__IsPicking()) { Na__SiShell__TogglePick(); }
                    else                                         { Na__SiSel__Set([], 'shell'); }
                }
                break;
            default:
                if (/^[1-5]$/.test(key)) {
                    const view = Na__SiShell__TabViews()[Number(key) - 1];
                    if (view) {
                        Na__SiShell__ShowView(view.id);
                        const active = state.root.ownerDocument.activeElement;
                        const gone   = !active || !state.root.contains(active) || (active !== state.root && !active.getClientRects().length);   // <-- A row in a slot just hidden still holds the focus until the next paint
                        if (gone) {                                            // <-- The focused row went with its view, or the focus was on the page: keep the keys in the panel
                            const tab = state.root.querySelector('.na-si-shell__tab.is-active');
                            (tab || state.root).focus({ preventScroll : true });
                        }
                    } else handled = false;
                } else {
                    handled = false;
                }
        }
        if (handled) event.preventDefault();
    }
    // ------------------------------------------------------------


    // FUNCTION | Whose Keys: While the Last Press Was in the Panel, 1 to 5 and / Are the Panel's
    // ------------------------------------------------------------
    // A tab pressed with the mouse can leave the focus on the page (the tab is
    // painted again), and the app's own 1 to 5 fly the camera between scenes.
    // So a press is watched on the page and on the panel's window: inside the
    // panel (or anywhere in its own window) the keys are the panel's, whatever
    // holds the focus; a press in the 3D view gives them back.
    // ------------------------------------------------------------
    function Na__SiShell__BindKeyOwner() {
        const state = Na__SiShell__State;
        state.keyOffs.forEach((off) => off());
        state.keyOffs = [];
        if (!state.open || !state.root) return;
        const wins = Array.from(new Set([window, Na__SiShell__Win()]));
        wins.forEach((win) => {
            const onPress = (event) => {
                state.pressInside = state.inWindow ? win !== window : state.root.contains(event.target);
            };
            if (win !== window) {                                              // <-- Its own window: the one-line Selection follows that window's width
                const onResize = () => Na__SiShell__PaintShortSelection();
                win.addEventListener('resize', onResize);
                state.keyOffs.push(() => win.removeEventListener('resize', onResize));
            }
            const onKey = (event) => {
                if (!state.pressInside || !state.open) return;
                if (event.ctrlKey || event.metaKey || event.altKey) return;
                if (!/^[1-5]$/.test(event.key) && event.key !== '/') return;
                const target = event.target;
                if (target && state.root.contains(target)) return;             // <-- The panel's own handler has it
                if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
                event.preventDefault();
                event.stopImmediatePropagation();                              // <-- Before the app's scene keys
                Na__SiShell__OnKeyDown(event);
            };
            win.addEventListener('pointerdown', onPress, true);
            win.addEventListener('keydown', onKey, true);
            state.keyOffs.push(() => { win.removeEventListener('pointerdown', onPress, true); win.removeEventListener('keydown', onKey, true); });
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Close an Open Popover; True When There Was One
    // ------------------------------------------------------------
    function Na__SiShell__ClosePopoversIfOpen() {
        const pops = Na__SiShell__State.parts.popovers || [];
        const open = pops.some((p) => !p.hidden);
        if (open) Na__SiShell__ClosePopovers();
        return open;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put the Cursor in the Search Box
    // ------------------------------------------------------------
    function Na__SiShell__FocusSearch() {
        const search = Na__SiShell__State.parts.search;
        if (!search) return;
        if (!Na__SiShell__State.inWindow && Na__SiShell__State.activeView !== 'tree') Na__SiShell__ShowView('tree');
        search.focus();
        search.select();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building the Panel
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Head: Title (folds when docked), Pop Out or Dock, Close
    // ------------------------------------------------------------
    function Na__SiShell__BuildHead(root) {
        const state = Na__SiShell__State;
        const head  = Na__SiShell__El('div', 'na-si-shell__head');
        const title = Na__SiShell__El('button', 'na-si-shell__title', Na__SiShell__TITLE);
        title.type  = 'button';
        title.title = 'Fold the inspector to its title';
        title.addEventListener('click', () => { if (!state.inWindow) root.classList.toggle('is-folded'); });
        head.appendChild(title);
        state.parts.subtitle = Na__SiShell__El('span', 'na-si-shell__subtitle');
        head.appendChild(state.parts.subtitle);
        head.appendChild(Na__SiShell__El('span', 'na-si-shell__spacer'));

        state.parts.popOut = Na__SiShell__IconButton('PopOut', 'Pop Out',
            'Move the inspector into a window of its own, on another screen. It opens there from the Dev Tools menu until you press Dock.',
            'na-si-shell__head-btn', () => Na__SiShell__PopOut(), 'Pop Out');
        state.parts.dock = Na__SiShell__IconButton('Dock', 'Dock', 'Bring the inspector back into the ' + Na__SiSeam__APP_NAME + ' window, on the right',
            'na-si-shell__head-btn', () => Na__SiShell__Dock(), 'Dock');
        const close = Na__SiShell__IconButton('Close', 'Close', 'Close the inspector. Everything it hid comes back.',
            'na-si-shell__head-btn na-si-shell__head-btn--close', () => Na__SiShell__Close());
        head.appendChild(state.parts.popOut);
        head.appendChild(state.parts.dock);
        head.appendChild(close);
        return head;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Toolbar
    // ------------------------------------------------------------
    function Na__SiShell__BuildToolbar() {
        const state = Na__SiShell__State;
        const bar   = Na__SiShell__El('div', 'na-si-shell__toolbar');
        bar.setAttribute('role', 'toolbar');
        bar.setAttribute('aria-label', 'Scene Inspector tools');

        state.parts.refresh = Na__SiShell__IconButton('Refresh', 'Refresh', 'Read the scene again (R)', 'na-si-shell__refresh', () => Na__SiShell__Refresh());
        bar.appendChild(state.parts.refresh);

        // SEARCH | Name or path; ancestors stay so the match has a place
        const searchWrap = Na__SiShell__El('label', 'na-si-shell__search');
        const glass = Na__SiShell__El('span', 'na-si-shell__search-icon');
        glass.innerHTML = Na__SiIcon__Get('Search', 16);
        searchWrap.appendChild(glass);
        const search = Na__SiShell__El('input', 'na-si-shell__search-input');
        search.type = 'search';
        search.placeholder = 'Search names (/)';
        search.title = 'Search names (/): a name or a path; the rows that match are marked';
        search.setAttribute('aria-label', 'Search the scene by name');
        search.value = Na__SiSel__GetOption('search') || '';
        search.addEventListener('input', () => {
            window.clearTimeout(state.searchTimer);
            state.searchTimer = window.setTimeout(() => Na__SiSel__SetOption('search', search.value), state.config.SceneInspector__Tree__SearchDebounceMs || 120);
        });
        searchWrap.appendChild(search);
        bar.appendChild(searchWrap);
        state.parts.search = search;

        const filter = Na__SiShell__PopoverButton('Filter', 'Filter', 'Filter by type and visibility', Na__SiShell__FillFilter);
        state.parts.filter = filter.button;
        bar.appendChild(filter.wrap);

        // SIZE BY, COLOUR BY | In the window's toolbar; docked they are in View options
        state.parts.measureSelects = {};
        [['sizeBy', 'Size by', 'What the bars, the treemap and the sort bar measure'],
         ['colourBy', 'Colour by', 'How the treemap and the bars are coloured']].forEach(([key, words, title]) => {
            const wrap   = Na__SiShell__El('label', 'na-si-shell__select is-window-only');
            wrap.title   = title;
            wrap.appendChild(Na__SiShell__El('span', 'na-si-shell__select-words', words));
            const select = Na__SiShell__El('select', 'na-si-shell__select-input');
            select.setAttribute('aria-label', words);
            select.addEventListener('change', () => Na__SiSel__SetOption(key, select.value));
            wrap.appendChild(select);
            bar.appendChild(wrap);
            state.parts.measureSelects[key] = select;
        });

        bar.appendChild(Na__SiShell__El('span', 'na-si-shell__spacer'));

        state.parts.pick = Na__SiShell__IconButton('PickIn3d', 'Pick in 3D', 'Pick in 3D (P): press the model to find that part here', 'na-si-shell__toggle', () => Na__SiShell__TogglePick(), 'Pick in 3D');   // <-- Words shown in a window 1240 px and wider (U1)
        state.parts.isolate = Na__SiShell__IconButton('Isolate', 'Isolate', 'Show only the selection in 3D (I); Esc leaves', 'na-si-shell__toggle', () => Na__SiShell__ToggleIsolate(), 'Isolate');
        state.parts.heat = Na__SiShell__IconButton('HeatIn3d', 'Heat in 3D', 'Heat in 3D: colour the model by how dense each part is', 'na-si-shell__toggle', () => Na__SiShell__ToggleHeat(), 'Heat in 3D');
        state.parts.heat.setAttribute('aria-pressed', 'false');
        bar.appendChild(Na__SiShell__El('span', 'na-si-shell__toggle-rule'));         // <-- The 1 px rule after Colour by, in a window 1240 px and wider (U1)
        bar.appendChild(state.parts.pick);
        bar.appendChild(state.parts.isolate);
        bar.appendChild(state.parts.heat);
        bar.appendChild(Na__SiShell__IconButton('Restore', 'Restore', 'Restore: show again what the inspector hid', null, () => Na__SiShell__Restore()));
        bar.appendChild(Na__SiShell__PopoverButton('ViewOptions', 'View options', 'Names, rows, auto refresh, linework, app objects', Na__SiShell__FillViewOptions).wrap);
        bar.appendChild(Na__SiShell__PopoverButton('Export', 'Export', 'Copy or download the tree and the snapshot', Na__SiShell__FillExport).wrap);
        bar.appendChild(Na__SceneInfo__Tip(Na__SiShell__HOW_TO, 'How the Scene Inspector works'));
        return bar;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Totals Strip
    // ------------------------------------------------------------
    function Na__SiShell__BuildTotals() {
        const state = Na__SiShell__State;
        const strip = Na__SiShell__El('div', 'na-si-shell__totals');
        state.parts.totalCells = {};
        Na__SiShell__TOTALS.forEach((def) => {
            const cell  = Na__SiShell__El('div', 'na-si-shell__total na-si-shell__total--' + def.key + (def.docked ? '' : ' is-window-only'));
            const value = Na__SiShell__El('span', 'na-si-shell__total-value', '–');
            const words = Na__SiShell__El('span', 'na-si-shell__total-words', def.words);
            const track = Na__SiShell__El('span', 'na-si-shell__total-track');
            const bar   = Na__SiShell__El('i', 'na-si-shell__total-bar');
            track.appendChild(bar);
            cell.appendChild(words);
            cell.appendChild(value);
            cell.appendChild(track);
            strip.appendChild(cell);
            state.parts.totalCells[def.key] = { root : cell, value, bar };
        });
        state.parts.totals = strip;
        return strip;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Body: Tree Pane, View Pane, Selection Pane
    // ------------------------------------------------------------
    function Na__SiShell__BuildBody() {
        const state = Na__SiShell__State;
        const body  = Na__SiShell__El('div', 'na-si-shell__body');

        const treePane = Na__SiShell__El('section', 'na-si-shell__pane na-si-shell__pane--tree');
        treePane.setAttribute('aria-label', 'Tree');
        state.parts.treeSlot = treePane;

        const viewPane = Na__SiShell__El('section', 'na-si-shell__pane na-si-shell__pane--view');
        state.parts.viewHost = viewPane;

        const detailsPane = Na__SiShell__El('section', 'na-si-shell__pane na-si-shell__pane--details');
        const detailsHead = Na__SiShell__El('button', 'na-si-shell__details-head', 'Selection');
        detailsHead.type = 'button';
        detailsHead.title = 'Fold the Selection';
        detailsHead.addEventListener('click', () => {
            const shell = state.root;
            if (shell && shell.classList.contains('is-short-selection') && shell.classList.contains('has-selection') && detailsPane.classList.contains('is-expanded')) { Na__SiShell__ExpandDetails(false); return; }   // <-- Docked or a narrow window: back to the short line
            const folded = !detailsPane.classList.contains('is-folded');
            detailsPane.classList.toggle('is-folded', folded);
            Na__SiSel__SetLayout('detailsFolded', folded);
        });
        detailsPane.classList.toggle('is-folded', Na__SiSel__GetLayout('detailsFolded') === true);
        detailsPane.classList.toggle('is-expanded', Na__SiSel__GetLayout('detailsExpanded') === true);
        state.parts.detailsPane = detailsPane;
        const detailsScroll = Na__SiShell__El('div', 'na-si-shell__details-scroll');
        detailsPane.appendChild(detailsHead);
        detailsPane.appendChild(detailsScroll);
        state.parts.detailsScroll = detailsScroll;

        body.appendChild(treePane);
        body.appendChild(viewPane);
        body.appendChild(detailsPane);
        body.appendChild(Na__SiShell__BuildSplit('tree'));                     // <-- In its own window: drag the tree wider or narrower
        body.appendChild(Na__SiShell__BuildSplit('details'));                  // <-- And the Selection
        return body;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Set One Divider's Width (the tree's or the Selection's), Held to What the Window Can Give
    // ------------------------------------------------------------
    function Na__SiShell__ApplySplit(kind, widthPx) {
        const state = Na__SiShell__State;
        const root  = state.root;
        if (!root) return;
        const cfg  = state.config || {};
        const win  = root.ownerDocument.defaultView || window;
        const name = kind === 'tree' ? '--na-si-tree-w' : '--na-si-details-w';
        if (!Number.isFinite(widthPx)) { root.style.removeProperty(name); return; }   // <-- Back to the stylesheet's own width
        const viewMin = cfg.SceneInspector__Shell__SplitViewMinPx || 420;
        const beside  = win.innerWidth >= 1240;                                 // <-- Below 1240 the Selection sits under the tree
        let min, max;
        if (kind === 'tree') {
            const details = beside && state.parts.detailsPane ? state.parts.detailsPane.getBoundingClientRect().width : 0;
            min = cfg.SceneInspector__Shell__SplitTreeMinPx || 360;
            max = win.innerWidth - viewMin - details;
        } else {
            const treeMin = cfg.SceneInspector__Shell__SplitTreeMinPx || 360;   // <-- The view gives way first, then the tree, down to its least
            min = cfg.SceneInspector__Shell__SplitDetailsMinPx || 240;
            max = Math.min(cfg.SceneInspector__Shell__SplitDetailsMaxPx || 640, win.innerWidth - viewMin - treeMin);
        }
        root.style.setProperty(name, Math.round(Math.max(min, Math.min(Math.max(min, max), widthPx))) + 'px');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Divider Between Two Panes of the Window: Drag It, Double-Click to Put It Back
    // ------------------------------------------------------------
    function Na__SiShell__BuildSplit(kind) {
        const state = Na__SiShell__State;
        const key   = kind === 'tree' ? 'windowTreeWidthPx' : 'windowDetailsWidthPx';
        const pane  = () => (kind === 'tree' ? state.parts.treeSlot : state.parts.detailsPane);
        const split = Na__SiShell__El('div', 'na-si-shell__split na-si-shell__split--' + kind);
        split.setAttribute('role', 'separator');
        split.setAttribute('aria-orientation', 'vertical');
        split.title = kind === 'tree'
            ? 'Drag to make the tree wider or narrower. Double-click to put it back'
            : 'Drag to make the Selection wider or narrower. Double-click to put it back';
        split.addEventListener('pointerdown', (event) => {
            if (!state.inWindow || event.button !== 0) return;
            event.preventDefault();
            split.setPointerCapture(event.pointerId);
            const startX = event.clientX;
            const startW = pane().getBoundingClientRect().width;
            const sign   = kind === 'tree' ? 1 : -1;                            // <-- The Selection grows as its left edge goes left
            state.root.classList.add('is-splitting');
            const onMove = (e) => Na__SiShell__ApplySplit(kind, startW + sign * (e.clientX - startX));
            const onUp = () => {
                split.removeEventListener('pointermove', onMove);
                split.removeEventListener('pointerup', onUp);
                split.removeEventListener('pointercancel', onUp);
                state.root.classList.remove('is-splitting');
                Na__SiSel__SetLayout(key, Math.round(pane().getBoundingClientRect().width));
                Na__SiShell__CallMoved();
            };
            split.addEventListener('pointermove', onMove);
            split.addEventListener('pointerup', onUp);
            split.addEventListener('pointercancel', onUp);
        });
        split.addEventListener('dblclick', () => {
            Na__SiShell__ApplySplit(kind, NaN);
            Na__SiSel__SetLayout(key, null);
            Na__SiShell__CallMoved();
        });
        return split;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Widths the Dividers Were Last Left At
    // ------------------------------------------------------------
    function Na__SiShell__ApplyKeptSplits() {
        [['tree', 'windowTreeWidthPx'], ['details', 'windowDetailsWidthPx']].forEach(([kind, key]) => {
            const kept = Na__SiSel__GetLayout(key);
            if (Number.isFinite(kept)) Na__SiShell__ApplySplit(kind, kept);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Docked Panel's Left Edge Drags Its Width
    // ------------------------------------------------------------
    function Na__SiShell__BuildResizeEdge(root) {
        const state = Na__SiShell__State;
        const edge  = Na__SiShell__El('div', 'na-si-shell__resize');
        edge.title  = 'Drag to make the inspector wider or narrower';
        edge.addEventListener('pointerdown', (event) => {
            if (state.inWindow || event.button !== 0) return;
            event.preventDefault();
            edge.setPointerCapture(event.pointerId);
            const startX = event.clientX;
            const startW = root.getBoundingClientRect().width;
            const min = state.config.SceneInspector__Shell__DockedMinWidthPx || 380;
            const max = state.config.SceneInspector__Shell__DockedMaxWidthPx || 720;
            const onMove = (e) => {
                const width = Math.max(min, Math.min(max, startW + (startX - e.clientX)));
                root.style.width = Math.round(width) + 'px';
                root.classList.toggle('is-narrow', width < 420);
            };
            const onUp = () => {
                edge.removeEventListener('pointermove', onMove);
                edge.removeEventListener('pointerup', onUp);
                edge.removeEventListener('pointercancel', onUp);
                Na__SiSel__SetLayout('dockedWidthPx', Math.round(root.getBoundingClientRect().width));
                Na__SiShell__CallMoved();
            };
            edge.addEventListener('pointermove', onMove);
            edge.addEventListener('pointerup', onUp);
            edge.addEventListener('pointercancel', onUp);
        });
        return edge;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Docked Width: Remembered, Else 440 on a Wide App and 380 Below 1440 px
    // ------------------------------------------------------------
    function Na__SiShell__DockedWidth() {
        const cfg = Na__SiShell__State.config;
        const min = cfg.SceneInspector__Shell__DockedMinWidthPx || 380;
        const max = cfg.SceneInspector__Shell__DockedMaxWidthPx || 720;
        const kept = Na__SiSel__GetLayout('dockedWidthPx');
        if (Number.isFinite(kept)) return Math.max(min, Math.min(max, kept));
        const wideFrom = cfg.SceneInspector__Shell__DockedWideFromAppPx || 1440;
        return window.innerWidth >= wideFrom ? (cfg.SceneInspector__Shell__DockedWidthPx || 440) : min;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint the Head's Subtitle (project code and design phase)
    // ------------------------------------------------------------
    function Na__SiShell__PaintSubtitle() {
        const el = Na__SiShell__State.parts.subtitle;
        if (!el) return;
        const line = Na__SiSeam__ProjectLine();
        el.textContent = line;
        el.hidden = !line;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Whole Panel (once, on the first open)
    // ------------------------------------------------------------
    function Na__SiShell__Build() {
        Na__SiShell__AddStyles();                                              // <-- At first open, never at start (zero cost while shut)
        const state = Na__SiShell__State;
        if (state.root) return state.root;
        state.parts = { popovers : [] };

        const root = document.createElement('aside');
        root.id = Na__SiShell__ROOT_ID;
        root.tabIndex = -1;                                                    // <-- Focusable by code alone, so the panel's keys stay its own
        root.className = 'na-si-shell';
        root.hidden = true;
        root.setAttribute('aria-label', Na__SiShell__TITLE);
        state.root = root;                                                     // <-- El() reads its document from here

        root.appendChild(Na__SiShell__BuildResizeEdge(root));
        root.appendChild(Na__SiShell__BuildHead(root));
        root.appendChild(Na__SiShell__BuildToolbar());
        root.appendChild(Na__SiShell__BuildTotals());
        const tabs = Na__SiShell__El('div', 'na-si-shell__tabs');
        tabs.setAttribute('role', 'tablist');
        tabs.setAttribute('aria-label', 'Views');
        state.parts.tabs = tabs;
        root.appendChild(tabs);
        state.parts.body = Na__SiShell__BuildBody();
        Na__SiShell__ApplyKeptSplits();                                        // <-- The dividers where they were last left
        root.appendChild(state.parts.body);
        const status = Na__SiShell__El('div', 'na-si-shell__status');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        const left = Na__SiShell__El('span', 'na-si-shell__status-left');
        state.parts.statusDot  = Na__SiShell__El('i', 'na-si-shell__status-dot');
        state.parts.statusAuto = Na__SiShell__El('span', 'na-si-shell__status-auto', 'Auto refresh');
        state.parts.statusRead = Na__SiShell__El('span', 'na-si-shell__status-read');
        left.appendChild(state.parts.statusDot);
        left.appendChild(state.parts.statusAuto);
        left.appendChild(state.parts.statusRead);
        state.parts.statusNow  = Na__SiShell__El('span', 'na-si-shell__status-now');
        status.appendChild(left);
        status.appendChild(state.parts.statusNow);
        state.parts.status = status;
        root.appendChild(status);

        root.addEventListener('keydown', Na__SiShell__OnKeyDown);
        root.addEventListener('click', () => Na__SiShell__ClosePopovers());

        root.style.width = Na__SiShell__DockedWidth() + 'px';
        root.classList.toggle('is-narrow', Na__SiShell__DockedWidth() < 420);   // <-- Pop Out shows its icon alone

        document.body.appendChild(root);
        return root;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Context Every View Is Handed
    // ------------------------------------------------------------
    // FUNCTION | Docked: the Selection's Full Details (true) or Its Short Line (false)
    // ------------------------------------------------------------
    function Na__SiShell__ExpandDetails(on) {
        const state = Na__SiShell__State;
        if (!state.parts.detailsPane) return;
        state.parts.detailsPane.classList.toggle('is-expanded', Boolean(on));
        if (on) state.parts.detailsPane.classList.remove('is-folded');
        Na__SiSel__SetLayout('detailsExpanded', Boolean(on));
        Na__SiDetails__Refresh();
    }
    // ------------------------------------------------------------


    function Na__SiShell__BuildContext() {
        const state = Na__SiShell__State;
        const L = Na__SiLink;
        const touched = () => Na__SiShell__OnVisibilityChanged();
        return {
            get doc() { return Na__SiShell__Doc(); },
            get win() { return Na__SiShell__Win(); },
            get scene() { return state.scene; },
            get config() { return state.config; },
            el          : Na__SiShell__El,
            expandDetails : Na__SiShell__ExpandDetails,
            get docked() { return !state.inWindow; },
            get shortSelection() { return Boolean(state.root && state.root.classList.contains('is-short-selection')); },
            inWindow    : () => state.inWindow,
            getSnapshot : () => state.snapshot,
            getIndex    : () => state.index,
            refresh     : () => Na__SiShell__Refresh(),
            selection   : { get : Na__SiSel__Get, set : Na__SiSel__Set, on : (fn) => { const off = Na__SiSel__On(fn); state.sessionOffs.push(off); return off; } },
            options     : { get : Na__SiSel__GetOption, set : Na__SiSel__SetOption, on : (fn) => { const off = Na__SiSel__OnOption(fn); state.sessionOffs.push(off); return off; } },
            link        : {
                object      : L.Na__SiLink__Object,
                frame       : (ids) => L.Na__SiLink__Frame(ids),
                highlight   : (ids) => L.Na__SiLink__Highlight(ids),
                hide        : (ids) => { L.Na__SiLink__Hide(ids); touched(); },
                show        : (ids) => { L.Na__SiLink__Show(ids); touched(); },
                isolate     : (ids) => { L.Na__SiLink__Isolate(ids); touched(); Na__SiShell__PaintToolbar(); },
                exitIsolate : () => { L.Na__SiLink__ExitIsolate(); touched(); Na__SiShell__PaintToolbar(); },
                isIsolated  : L.Na__SiLink__IsIsolated,
                showAll     : () => { L.Na__SiLink__ShowAll(); touched(); Na__SiShell__PaintToolbar(); },
                restore     : () => { L.Na__SiLink__ShowAll(); touched(); Na__SiShell__PaintToolbar(); },
                hideEverything     : () => { L.Na__SiLink__HideEverything(); touched(); },
                isEverythingHidden : L.Na__SiLink__IsEverythingHidden,
                isVisible   : L.Na__SiLink__IsVisible,
                isShown     : L.Na__SiLink__IsShown,
                boxMm       : L.Na__SiLink__BoxMm
            },
            say         : Na__SiShell__Say,
            status      : Na__SiShell__SetStatusText,
            format      : Na__SiShell__Format
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Open, Close, Pop Out and Dock
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Paint Where It Is: Pop Out or Dock, the Layout Class
    // ------------------------------------------------------------
    function Na__SiShell__PaintHome() {
        const state = Na__SiShell__State;
        if (!state.root) return;
        state.parts.popOut.hidden = state.inWindow;
        state.parts.dock.hidden   = !state.inWindow;
        state.root.classList.toggle('na-si-shell--window', state.inWindow);
        state.root.classList.toggle('na-si-shell--docked', !state.inWindow);
        if (state.inWindow) state.root.classList.remove('is-folded');
        // WIDTH | The window fills itself; docked takes its remembered or default width
        state.root.style.width = state.inWindow ? '' : Na__SiShell__DockedWidth() + 'px';
        state.root.classList.toggle('is-narrow', !state.inWindow && Na__SiShell__DockedWidth() < 420);
        if (state.parts.search) state.parts.search.placeholder = state.inWindow ? 'Search names (/)' : 'Search';   // <-- Never cut: docked the field is short (its tip has the rest)
        Na__SiShell__PlaceTabs();
        Na__SiShell__WatchFrames(state.inWindow);
        Na__SiShell__PaintMeasureSelects();
        Na__SiShell__PublishFreeWidth();
        if (state.open && state.index) Na__SiShell__PaintStatus();             // <-- Its words follow the width (short at 380)
        Na__SiShell__PaintShortSelection();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Where the View Tabs Sit: Over the View Pane Alone in a Window (M01, F36), Above the Body Docked
    // ------------------------------------------------------------
    function Na__SiShell__PlaceTabs() {
        const state = Na__SiShell__State;
        const tabs  = state.parts.tabs;
        const pane  = state.parts.viewHost;
        if (!tabs || !pane || !state.parts.body) return;
        if (state.inWindow) {
            if (tabs.parentNode !== pane || pane.firstChild !== tabs) pane.insertBefore(tabs, pane.firstChild);
        } else if (tabs.nextSibling !== state.parts.body) {
            state.root.insertBefore(tabs, state.parts.body);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The One-Line Selection: Docked, and in a Window Too Narrow for Three Panes (F30)
    // ------------------------------------------------------------
    function Na__SiShell__PaintShortSelection() {
        const state = Na__SiShell__State;
        if (!state.root) return;
        const narrowWindow = state.inWindow && state.root.classList.contains('has-views') && Na__SiShell__Win().innerWidth < Na__SiShell__THREE_PANES_FROM_PX;
        const short = !state.inWindow || narrowWindow;
        if (short === state.root.classList.contains('is-short-selection')) return;
        state.root.classList.toggle('is-short-selection', short);
        if (state.open) Na__SiDetails__Refresh();
    }
    // ------------------------------------------------------------


    // FUNCTION | The 3D View's Free Width, for the Overlays That Centre in It (design contract 2.3)
    // ------------------------------------------------------------
    // Docked and open: the window's width up to the panel, less a 16 px gap,
    // as --na-si-free-width on the page, with the class na-si-yield; the
    // stylesheet centres the scene carousel (its group label rides with it)
    // and the toasts in it, and the top bar too (na-si-yield-nav) when it
    // would reach the panel. Popped out or shut: both gone, full width again.
    // ------------------------------------------------------------
    function Na__SiShell__PublishFreeWidth() {
        const state  = Na__SiShell__State;
        const html   = document.documentElement;
        const docked = state.open && state.root && !state.inWindow && !state.root.hidden && state.root.ownerDocument === document;
        if (!docked) {
            html.classList.remove('na-si-yield', 'na-si-yield-nav');
            html.style.removeProperty('--na-si-free-width');
            return;
        }
        const free = Math.max(0, Math.round(state.root.getBoundingClientRect().left - Na__SiShell__YIELD_GAP_PX));
        html.style.setProperty('--na-si-free-width', free + 'px');
        html.classList.add('na-si-yield');
        const bar  = document.querySelector('.na-nav-toolbar');
        const half = bar ? bar.getBoundingClientRect().width / 2 : 0;
        html.classList.toggle('na-si-yield-nav', half > 0 && window.innerWidth / 2 + half > free);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell the Views the Panel Moved (re-bind their observers)
    // ------------------------------------------------------------
    function Na__SiShell__CallMoved() {
        const state = Na__SiShell__State;
        Na__SiShell__BindKeyOwner();                                           // <-- Its window changed: watch the presses there
        state.mounted.forEach((slot, id) => Na__SiShell__Call(Na__SiViews__Get(id), 'onMove', state.ctx));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Everything One Opening Needs (listeners, the views, the first read)
    // ------------------------------------------------------------
    function Na__SiShell__StartSession() {
        const state = Na__SiShell__State;
        if (state.open) return;
        state.open = true;
        state.ctx  = Na__SiShell__BuildContext();
        Na__SiLink.Na__SiLink__Initialize({ scene : state.scene, camera : state.camera, controls : state.controls, canvas : state.renderer ? state.renderer.domElement : null, config : state.config });

        Na__SiSel__Default('density', 'comfortable');
        Na__SiSel__Default('filter.types', []);
        Na__SiSel__Default('filter.hidden', 'show');
        Na__SiSel__Default('filter.emptyGroups', 'show');
        Na__SiSel__Default('tree.groupBy', 'hierarchy');
        Na__SiSel__Default('tree.sort', '');
        Na__SiSel__Default('autoRefresh', true);
        Na__SiSel__Default('linesFollowMesh', true);
        Na__SiSel__Default('includeAppObjects', true);
        Na__SiSel__Default('names', 'readable');
        Na__SiLink.Na__SiLink__SetPairLinework(Na__SiSel__GetOption('linesFollowMesh') !== false);
        Na__SiSel__SetOption('search', '');
        state.root.classList.toggle('is-compact', Na__SiSel__GetOption('density') === 'compact');

        state.pressInside = false;
        Na__SiShell__BindKeyOwner();
        state.sessionOffs.push(() => { state.keyOffs.forEach((off) => off()); state.keyOffs = []; });
        state.sessionOffs.push(Na__SiSel__On(Na__SiShell__OnSelection));
        state.sessionOffs.push(Na__SiSel__OnOption(Na__SiShell__OnOption));
        state.sessionOffs.push(Na__SiViews__OnRegister(Na__SiShell__OnViewRegistered));
        Na__SiShell__STALE_EVENTS.forEach((name) => {
            window.addEventListener(name, Na__SiShell__OnSceneChanged);
            state.sessionOffs.push(() => window.removeEventListener(name, Na__SiShell__OnSceneChanged));
        });
        document.addEventListener(Na__SiShell__HEAT_EVENT, Na__SiShell__PaintToolbar);   // <-- Heat says when it goes on or off (a phase switch turns it off)
        state.sessionOffs.push(() => document.removeEventListener(Na__SiShell__HEAT_EVENT, Na__SiShell__PaintToolbar));
        Na__SiShell__VISIBILITY_EVENTS.forEach((name) => {
            window.addEventListener(name, Na__SiShell__OnVisibilityChanged);
            state.sessionOffs.push(() => window.removeEventListener(name, Na__SiShell__OnVisibilityChanged));
        });
        const onResize = () => { if (!state.inWindow) Na__SiShell__PaintHome(); };   // <-- Docked width steps at 1440; the free width follows the window
        window.addEventListener('resize', onResize);
        state.sessionOffs.push(() => window.removeEventListener('resize', onResize));
        if (Na__SiSeam__PHASE_EVENT) {
            window.addEventListener(Na__SiSeam__PHASE_EVENT, Na__SiShell__PaintSubtitle);
            state.sessionOffs.push(() => window.removeEventListener(Na__SiSeam__PHASE_EVENT, Na__SiShell__PaintSubtitle));
        }
        Na__SiShell__PaintSubtitle();

        Na__SiDetails__Mount(state.parts.detailsScroll, state.ctx);
        state.root.classList.toggle('has-selection', Na__SiSel__Get().length > 0);
        Na__SiShell__ShowView(Na__SiSel__GetLayout('view') || 'overview');      // <-- Overview first (design contract, section 2)
        Na__SiShell__PaintMeasureSelects();
        Na__SiShell__WatchFrames(true);
        Na__SiShell__PaintFilterButton();
        Na__SiShell__PaintToolbar();
        Na__SiShell__PaintTotals();
        Na__SiShell__PaintStatus();
        if (state.toggle) state.toggle.setAttribute('aria-expanded', 'true');
        window.dispatchEvent(new CustomEvent(Na__SiShell__OPENED_EVENT, { detail : { inWindow : state.inWindow } }));
        Na__SiShell__PublishFreeWidth();

        Na__SiShell__ReadConfig().then(() => { if (state.open) Na__SiShell__Refresh().then(() => Na__SiShell__StartWatch()); });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Everything Closing Owes: the Scene Put Back, Nothing Left Running
    // ------------------------------------------------------------
    function Na__SiShell__EndSession() {
        const state = Na__SiShell__State;
        if (!state.open) return;
        state.open = false;
        Na__SiShell__StopWatch();
        Na__SiShell__WatchFrames(false);
        if (Na__SiShell__HeatIsOn()) { try { state.heat.Na__SiHeat__Off(); } catch (error) { console.warn(Na__SiSeam__LOG_PREFIX + 'Heat in 3D did not turn off', error); } }   // <-- Its materials back before the visibility
        Na__SiLink.Na__SiLink__RestoreAll();
        state.sessionOffs.forEach((off) => { try { off(); } catch (error) { /* already gone */ } });
        state.sessionOffs = [];
        state.mounted.forEach((slot, id) => { Na__SiShell__Call(Na__SiViews__Get(id), 'unmount'); slot.remove(); });
        state.mounted.clear();
        Na__SiDetails__Unmount();
        window.clearTimeout(state.sayTimer);
        window.clearTimeout(state.searchTimer);
        window.clearTimeout(state.skeletonTimer);
        state.sayTimer = 0;
        state.snapshot = null;                                                 // <-- Nothing of the scene is held while shut
        if (typeof Na__SiSnap.Na__SiSnap__Clear === 'function') Na__SiSnap.Na__SiSnap__Clear();   // <-- Nor by the data layer
        state.index    = null;
        state.stale    = false;
        Na__SiShell__PublishFreeWidth();                                       // <-- Shut: the overlays have the full width again
        state.statusText = '';
        state.activeView = null;
        state.ctx = null;
        Na__SiSel__Set([], 'shell');
        Na__SiShell__ClosePopovers();
        if (state.toggle) state.toggle.setAttribute('aria-expanded', 'false');
        window.dispatchEvent(new CustomEvent(Na__SiShell__CLOSED_EVENT));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show It Docked on the Right of This Page
    // ------------------------------------------------------------
    function Na__SiShell__ShowDocked() {
        const state = Na__SiShell__State;
        window.dispatchEvent(new CustomEvent(Na__SiShell__OPENING_EVENT, { detail : { side : Na__SiShell__SIDE, owner : Na__SiShell__OWNER } }));
        state.inWindow = false;
        Na__SiShell__PaintHome();
        state.root.hidden = false;
        state.root.classList.remove('is-folded');
        Na__SiShell__CloseDevMenu();
        Na__SiShell__StartSession();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Shut the Dev Tools List That Opened It
    // ------------------------------------------------------------
    function Na__SiShell__CloseDevMenu() {
        const devMenu = document.getElementById(Na__SiShell__DEV_MENU_ID);
        if (devMenu && devMenu.open) devMenu.open = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is It Open (docked, or in its own window)?
    // ------------------------------------------------------------
    function Na__SiShell__IsOpen() {
        const state = Na__SiShell__State;
        if (!state.root) return false;
        if (state.inWindow) return Na__DevWin__IsOpen(Na__SiShell__WINDOW_KEY);
        return !state.root.hidden;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is It in Its Own Window Just Now?
    // ------------------------------------------------------------
    function Na__SiShell__IsInWindow() {
        return Na__SiShell__State.inWindow && Na__DevWin__IsOpen(Na__SiShell__WINDOW_KEY);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open It: Popped Out by Default, or Where It Was Last Left
    // ------------------------------------------------------------
    // Called from a click (the Dev Tools row): a browser opens a window only
    // then, so nothing here waits first. A refused window opens it docked.
    // ------------------------------------------------------------
    function Na__SiShell__Open() {
        Na__SiShell__Build();
        if (Na__SiShell__IsOpen()) return;
        if (Na__DevWin__GetPreference(Na__SiShell__WINDOW_KEY, true)) { Na__SiShell__PopOut(); return; }
        Na__SiShell__ShowDocked();
    }
    // ------------------------------------------------------------


    // FUNCTION | Close It (and its window, when it has one)
    // ------------------------------------------------------------
    function Na__SiShell__Close() {
        const state = Na__SiShell__State;
        if (!Na__SiShell__IsOpen()) return;
        if (state.inWindow) {
            state.afterWindow = 'hide';
            Na__DevWin__Close(Na__SiShell__WINDOW_KEY);                       // <-- Its onClosed brings the aside home, shut
            return;
        }
        state.root.hidden = true;
        Na__SiShell__EndSession();
    }
    // ------------------------------------------------------------


    // FUNCTION | The Dev Tools Row: Open, Bring Its Window Forward, or Close When Docked
    // ------------------------------------------------------------
    function Na__SiShell__Toggle() {
        if (Na__SiShell__IsOpen()) {
            if (Na__SiShell__IsInWindow()) { Na__DevWin__Focus(Na__SiShell__WINDOW_KEY); return; }   // <-- On another screen: never shut it from here
            Na__SiShell__Close();
            return;
        }
        Na__SiShell__Open();
    }
    // ------------------------------------------------------------


    // FUNCTION | Move It Into a Window of Its Own
    // ------------------------------------------------------------
    function Na__SiShell__PopOut() {
        const state = Na__SiShell__State;
        Na__SiShell__Build();
        if (Na__SiShell__IsInWindow()) { Na__DevWin__Focus(Na__SiShell__WINDOW_KEY); return true; }

        const wasOpen = Na__SiShell__IsOpen();
        Na__SiShell__ClosePopovers();
        state.afterWindow = 'hide';
        state.dockedView  = wasOpen ? state.activeView : null;                 // <-- Docked on the Tree: Dock brings it back to the Tree

        const win = Na__DevWin__Open({
            key      : Na__SiShell__WINDOW_KEY,
            title    : Na__SiShell__TITLE + ' - ' + Na__SiSeam__APP_NAME,
            width    : state.config.SceneInspector__Shell__WindowWidthPx || 1280,
            height   : state.config.SceneInspector__Shell__WindowHeightPx || 900,
            onReady  : (popup, doc) => {
                doc.body.appendChild(state.root);                              // <-- The same element, adopted: every listener stays
                state.inWindow    = true;
                state.root.hidden = false;
                Na__SiShell__PaintHome();
                Na__SiShell__CloseDevMenu();
                if (state.open) Na__SiShell__CallMoved();                      // <-- Adopted now: the views re-bind and the tree finds its selected row again
            },
            onClosed : Na__SiShell__OnWindowClosed
        });

        if (!win) {
            Na__SiShell__ToastHere('The browser did not open the window: allow pop-ups for this site, then press Pop Out again.', true);
            if (!wasOpen) Na__SiShell__ShowDocked();                           // <-- Asked for from the menu: docked instead
            return false;
        }

        Na__DevWin__SetPreference(Na__SiShell__WINDOW_KEY, true);
        if (wasOpen) {
            Na__SiShell__ShowView(state.activeView === 'tree' ? null : state.activeView);
            Na__SiShell__CallMoved();
        } else {
            Na__SiShell__StartSession();
        }
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Bring It Back Into This Page, Docked and Open
    // ------------------------------------------------------------
    function Na__SiShell__Dock() {
        const state = Na__SiShell__State;
        Na__DevWin__SetPreference(Na__SiShell__WINDOW_KEY, false);
        if (!state.inWindow) return;
        state.afterWindow = 'dock';
        Na__DevWin__Close(Na__SiShell__WINDOW_KEY);                           // <-- Its onClosed docks it
    }
    // ------------------------------------------------------------


    // HANDLER | Its Window Has Gone: the Aside Comes Home First
    // ------------------------------------------------------------
    // Dock leaves it open here; Close, the window's own close box and a reload
    // leave it shut (and the scene put back). The choice of window is kept for
    // the last two, so the Dev Tools row opens it there again.
    // ------------------------------------------------------------
    function Na__SiShell__OnWindowClosed() {
        const state = Na__SiShell__State;
        if (!state.root) return;
        document.body.appendChild(state.root);                                 // <-- Adopted back before its window goes
        state.inWindow = false;
        Na__SiShell__PaintHome();

        if (state.afterWindow === 'dock') {
            state.afterWindow = 'hide';
            window.dispatchEvent(new CustomEvent(Na__SiShell__OPENING_EVENT, { detail : { side : Na__SiShell__SIDE, owner : Na__SiShell__OWNER } }));
            state.root.hidden = false;
            Na__SiShell__ShowView(state.dockedView === 'tree' ? 'tree' : state.activeView);
            state.dockedView = null;
            Na__SiShell__CallMoved();
            return;
        }
        state.root.hidden = true;
        Na__SiShell__EndSession();
    }
    // ------------------------------------------------------------


    // HANDLER | Another Panel Is Opening on the Right of the Page
    // ------------------------------------------------------------
    function Na__SiShell__OnOtherOpening(event) {
        const detail = event.detail || {};
        if (detail.owner === Na__SiShell__OWNER || Na__SiShell__State.inWindow) return;
        if (detail.side === Na__SiShell__SIDE) Na__SiShell__Close();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Toast in This Page (the app's own)
    // ------------------------------------------------------------
    function Na__SiShell__ToastHere(message, isError) {
        const toast = Na__SiShell__State.toast;
        if (typeof toast === 'function') { toast(message, isError === true); return; }
        window.dispatchEvent(new CustomEvent('na-show-toast', { detail : { message, isError : isError === true } }));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Hand the Shell the App's Scene, Camera, Controls and Renderer
    // ------------------------------------------------------------
    // options : { scene, camera, controls, renderer, toggleButton, toast }
    // Builds nothing until the first open; links its stylesheets now, so a
    // Pop Out has them to copy.
    // ------------------------------------------------------------
    function Na__SiShell__Initialize(options) {
        const state = Na__SiShell__State;
        const opts  = options || {};
        state.scene    = opts.scene    || state.scene;
        state.camera   = opts.camera   || state.camera;
        state.controls = opts.controls || state.controls;
        state.renderer = opts.renderer || state.renderer;
        state.toggle   = opts.toggleButton || state.toggle;
        state.toast    = opts.toast || state.toast;
        window.removeEventListener(Na__SiShell__OPENING_EVENT, Na__SiShell__OnOtherOpening);
        window.addEventListener(Na__SiShell__OPENING_EVENT, Na__SiShell__OnOtherOpening);
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Shell API
    // ------------------------------------------------------------
    export {
        Na__SiShell__Initialize,
        Na__SiShell__Open,
        Na__SiShell__Close,
        Na__SiShell__Toggle,
        Na__SiShell__PopOut,
        Na__SiShell__Dock,
        Na__SiShell__IsOpen,
        Na__SiShell__IsInWindow,
        Na__SiShell__Refresh
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
