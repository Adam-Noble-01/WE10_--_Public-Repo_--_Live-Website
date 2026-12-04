// =============================================================================
// SCENE INSPECTOR - VIEW - PERFORMANCE
// =============================================================================
//
// FILE       : Na__SceneInspector__View__Performance__.js
// NAMESPACE  : Na__SiViewPerformance
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : What a frame costs and whether it is steady: four live small multiples
//              on one time axis
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Design contract 3.6 and 11.4: Frame time (the 16.7 ms budget line, a p50 to p95
//   band, a critical triangle over each frame past twice the budget, its top fixed at
//   max(40 ms, p99) so the budget never moves), Draw calls per frame, Triangles
//   drawn per frame, Memory (the JS heap where the browser gives it). Each its own
//   y-axis; now, p95 and max on the right. Window 30 s, 2 min or 10 min.
// - One crosshair through all four, with one tip that lists the time and the four
//   values and flips left at the plot's right edge. Pause freezes the charts (the
//   record goes on) so the crosshair can scrub; click pins it.
// - TrueVision draws on demand (frozen contract 0.0.2 section 6): a still view
//   draws no frames, so an idle gap is a gap in the line, never a zero or a slow
//   frame. KEEP DRAWING asks the render loop for a frame every frame, so a steady
//   frame cost can be read; off by default, off again when the view hides or the
//   inspector closes.
// - The live sampler (Na__SceneInspector__Sampler__.js) starts on the view's first
//   show and stops when the inspector closes; it costs nothing after that. The
//   charts redraw at the sampler's 4 Hz and not at all while hidden.
//
// INTEGRATION:
// - Registers with Na__SiViews__Register (id 'performance', order 50). Options:
//   performance.windowMs (kept), performance.keepDrawing (never kept: off at open).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version.
// - Design contract 0.0.3: the "frames over 33 ms" flag sits at the right of the Frame
//   time title; idle stretches are labelled in the charts; Keep drawing beside Pause.
// - The frames-over flag hides at 0; the heap says "not measured in this browser"
//   only where the browser has no performance.memory; the memory note on two lines.
// - MANAGER round 2: an (i) tip on each chart title with the live pass figures (F18);
//   the GPU memory note on three lines (F19); "Idle: no frames drawn" (F20); Keep
//   drawing as a switch with its word.
// - Round 3 (D6 ruled, design v0.0.8): the titles read "per frame, all passes".
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Registry, Sampler, Charts
    // ------------------------------------------------------------
    import { Na__SiViews__Register } from './Na__SceneInspector__ViewRegistry__.js';
    import * as Na__SiSampler from './Na__SceneInspector__Sampler__.js';
    import { Na__SiChartTimeSeries__Create } from './Na__SceneInspector__Chart__TimeSeries__.js';
    import {
        Na__SiChartCore__El,
        Na__SiChartCore__Count,
        Na__SiChartCore__Mb,
        Na__SiChartCore__Ms,
        Na__SiChartCore__Clock,
        Na__SiChartCore__Tip
    } from './Na__SceneInspector__Chart__Core__.js';
    import { Na__SiIcon__Get } from './Na__SceneInspector__Icons__.js';
    import { Na__SiSnap__GetLast } from './Na__SceneInspector__Snapshot__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Tunables
    // ------------------------------------------------------------
    const Na__SiViewPerformance__Tunables = {
        BudgetMs          : 16.7,                                                // <-- One frame at 60 fps
        FrameTopFloorMs   : 40,                                                  // <-- The frame chart's top is at least this
        CriticalFactor    : 2,                                                   // <-- Frames past twice the budget are marked
        GapMs             : 250,                                                 // <-- A longer wait between frames breaks the line
        IdleAfterMs       : 2000,                                                // <-- No frame for this long: say the view is idle (a 1 s stall is not idle)
        Windows           : [[30000, '30 s'], [120000, '2 min'], [600000, '10 min']]
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Four Charts
    // ------------------------------------------------------------
    const Na__SiViewPerformance__Charts = [
        { key : 'frame', field : 'frameTimeMs', title : 'Frame time',           tipLabel : 'Frame',      format : (v) => Na__SiChartCore__Ms(v), axis : (v) => v + ' ms' },
        { key : 'draws', field : 'drawCalls',   title : 'Draw calls per frame, all passes', tipLabel : 'Draw calls', format : (v) => Na__SiChartCore__Count(v), axis : (v) => Na__SiChartCore__Count(v) },
        { key : 'tris',  field : 'triangles',   title : 'Triangles drawn per frame, all passes', tipLabel : 'Triangles', format : (v) => Na__SiChartCore__Count(v), axis : (v) => Na__SiChartCore__Count(v) },
        { key : 'heap',  field : 'jsHeapUsedBytes', title : 'Memory (JS heap)', tipLabel : 'JS heap',    format : (v) => Na__SiChartCore__Mb(v), axis : (v) => Na__SiChartCore__Mb(v) }
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | What Each Chart Counts: the (i) Tips (F18, F19; Adam's rule: help in hover tips)
    // ------------------------------------------------------------
    function Na__SiViewPerformance__InfoOf(key, latest, snapshot) {
        const T = snapshot ? snapshot.Totals : null;
        const passes = (perFrame, onePass) => (Number.isFinite(perFrame) && onePass > 0 ? ' This frame: ' + Na__SiChartCore__Count(perFrame) + ' against ' + Na__SiChartCore__Count(onePass) + ' for one pass of what is shown, so about ' + (perFrame / onePass).toFixed(1) + ' passes.' : '');
        if (key === 'frame') return 'The time between two drawn frames. The dashed line is 16.7 ms (60 frames a second); a red mark is a frame over 33 ms. Gaps are idle: the 3D view draws only when something changes.';
        if (key === 'draws') return 'Draw calls the graphics card was asked for in one frame. A frame draws the scene more than once (the picture, then the app\'s own passes: outlines, depth, effects), so this is more than the Draw calls figure above, which counts one pass.' + (latest && T ? passes(latest.drawCalls, T.drawCallsEstVisible) : '');
        if (key === 'tris') return 'Triangles the graphics card drew in one frame, linework included (six to a segment), over every pass of the frame. The Triangles figure above counts the model\'s mesh triangles once.' + (latest && T ? passes(latest.triangles, T.trianglesVisible) : '');
        return 'Memory of this page\'s JavaScript (where the browser gives it). Under it, what the graphics card holds: every geometry and texture the renderer has, the app\'s own included (render targets, shadow and environment maps), so there are more textures here than the model\'s own in Resources.';
    }
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Mounted View
    // ------------------------------------------------------------
    const Na__SiViewPerformance__State = {
        ctx         : null,
        root        : null,
        parts       : {},
        charts      : [],                                                        // <-- { spec, chart, now, p95, max }
        tip         : null,
        unsubscribe : null,
        visible     : false,
        paused      : false,
        frozenEndMs : NaN,                                                       // <-- The paused window's right end
        crossMs     : NaN,
        pinned      : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Window Length in ms
    // ------------------------------------------------------------
    function Na__SiViewPerformance__WindowMs() {
        const ctx = Na__SiViewPerformance__State.ctx;
        const value = Number(ctx && ctx.options ? ctx.options.get('performance.windowMs') : NaN);
        return Na__SiViewPerformance__Tunables.Windows.some(([ms]) => ms === value) ? value : 30000;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Scene the Sampler Watches (the shell's)
    // ------------------------------------------------------------
    function Na__SiViewPerformance__Scene() {
        const ctx = Na__SiViewPerformance__State.ctx;
        let scene = ctx ? ctx.scene : null;
        while (scene && scene.parent) scene = scene.parent;
        return scene && scene.isScene ? scene : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Start the Sampler (first show; it stays on until the inspector closes)
    // ------------------------------------------------------------
    function Na__SiViewPerformance__EnsureSampler() {
        const state = Na__SiViewPerformance__State;
        if (!Na__SiSampler.Na__SiSampler__IsRunning()) {
            const scene = Na__SiViewPerformance__Scene();
            if (!scene) { state.ctx.say('Performance: no scene to watch', true); return; }
            Na__SiSampler.Na__SiSampler__Start(scene);
        }
        if (!state.unsubscribe) state.unsubscribe = Na__SiSampler.Na__SiSampler__Subscribe(() => Na__SiViewPerformance__Paint());
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep Drawing On or Off (always off when hidden)
    // ------------------------------------------------------------
    function Na__SiViewPerformance__SetKeepDrawing(on) {
        const state = Na__SiViewPerformance__State;
        const now = Na__SiSampler.Na__SiSampler__SetKeepDrawing(!!on && state.visible);
        if (state.parts.keep) {
            state.parts.keep.classList.toggle('is-on', now);
            state.parts.keep.setAttribute('aria-checked', now ? 'true' : 'false');
        }
        return now;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Paint
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Draw the Four Charts and Their Figures (at the sampler's 4 Hz)
    // ------------------------------------------------------------
    function Na__SiViewPerformance__Paint() {
        const state = Na__SiViewPerformance__State;
        if (!state.root || !state.visible) return;
        if (state.paused && state.painted) return;                               // <-- Paused: the charts hold still
        state.painted = true;
        const T = Na__SiViewPerformance__Tunables;
        const windowMs = Na__SiViewPerformance__WindowMs();
        const endMs = state.paused ? state.frozenEndMs : NaN;
        const p = state.parts;

        for (const item of state.charts) {
            const series = Na__SiSampler.Na__SiSampler__GetSeries(item.spec.field, windowMs, endMs);
            const stats  = Na__SiSampler.Na__SiSampler__GetStats(item.spec.field, windowMs, endMs);
            const update = { timesMs : series.timesMs, values : series.values, nowMs : series.nowMs, windowMs, gapMs : T.GapMs };
            if (item.spec.key === 'frame') {
                const p99 = Na__SiViewPerformance__Percentile(series.values, 0.99);
                update.topFloor = Math.max(T.FrameTopFloorMs, Number.isFinite(p99) ? Math.ceil(p99 / 10) * 10 : 0);
                update.fixedTop = true;
                update.budget   = { value : T.BudgetMs, label : 'budget ' + T.BudgetMs + ' ms' };
                update.band     = { low : stats.p50, high : stats.p95 };
                update.critical = T.BudgetMs * T.CriticalFactor;
                let over = 0;
                for (let i = 0; i < series.count; i++) if (series.values[i] > update.critical) over += 1;
                p.critical.hidden = over === 0;
                p.critical.textContent = '▲ ' + over + (over === 1 ? ' frame' : ' frames') + ' over ' + Math.round(update.critical) + ' ms';
            }
            item.chart.Update(update);
            item.now.textContent = Number.isFinite(stats.latest) ? item.spec.format(stats.latest) : '–';
            item.now.classList.toggle('is-faint', !Number.isFinite(stats.latest));
            item.p95.textContent = Number.isFinite(stats.p95) ? 'p95 ' + item.spec.format(stats.p95) : (item.spec.key === 'heap' && !(performance && performance.memory) ? 'not measured in this browser' : '');
            item.max.textContent = Number.isFinite(stats.max) ? 'max ' + item.spec.format(stats.max) : '';
            if (item.spec.key === 'heap') {
                const latest = Na__SiSampler.Na__SiSampler__GetLatest();
                item.extra.textContent = latest ? 'GPU holds\n' + Na__SiChartCore__Count(latest.geometriesInMemory) + ' geom.\n' + Na__SiChartCore__Count(latest.texturesInMemory) + ' textures' : '';   // <-- F19: says what it counts; the (i) says why it differs from Resources
            }
            if (item.info) {
                const words = Na__SiViewPerformance__InfoOf(item.spec.key, Na__SiSampler.Na__SiSampler__GetLatest(), Na__SiSnap__GetLast());
                if (item.info.title !== words) { item.info.title = words; item.info.setAttribute('aria-label', words); }
            }
        }

        // Idle and paused words
        const latest = Na__SiSampler.Na__SiSampler__GetLatest();
        const idle = !latest || performance.now() - latest.timeMs > T.IdleAfterMs;
        if (state.paused) p.state.textContent = 'Paused at ' + Na__SiChartCore__Clock(Date.now() - (performance.now() - state.frozenEndMs)) + ': move over a chart to read it, click to pin';
        else if (idle) p.state.textContent = 'Idle: no frames drawn';                // <-- F20: the rest is Keep drawing's tip
        else p.state.textContent = '';
        if (Number.isFinite(state.crossMs)) Na__SiViewPerformance__Cross(state.crossMs, null);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Percentile of the Finite Values
    // ------------------------------------------------------------
    function Na__SiViewPerformance__Percentile(values, q) {
        const finite = [];
        for (let i = 0; i < values.length; i++) if (Number.isFinite(values[i])) finite.push(values[i]);
        if (!finite.length) return NaN;
        finite.sort((a, b) => a - b);
        return finite[Math.min(finite.length - 1, Math.floor(q * (finite.length - 1) + 0.5))];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Set the Crosshair on Every Chart and Fill the One Tip
    // ------------------------------------------------------------
    function Na__SiViewPerformance__Cross(timeMs, event) {
        const state = Na__SiViewPerformance__State;
        if (!state.root) return;
        state.crossMs = Number.isFinite(timeMs) ? timeMs : NaN;
        for (const item of state.charts) item.chart.SetCrosshair(state.crossMs);
        if (!Number.isFinite(state.crossMs)) { state.tip.hide(); return; }
        const rows = [{ title : Na__SiChartCore__Clock(Date.now() - (performance.now() - state.crossMs), true) }];
        for (const item of state.charts) {
            const v = item.chart.ValueAt(state.crossMs);
            rows.push({ label : item.spec.tipLabel, value : Number.isFinite(v) ? item.spec.format(v) : 'no frame' });
        }
        const first = state.charts[0];
        if (event) state.lastPointer = { x : event.clientX, y : event.clientY };
        const at = state.lastPointer;
        if (at) state.tip.show(rows, at.x, at.y, first.chart.PlotRight());
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | View Lifecycle
// -----------------------------------------------------------------------------

    // FUNCTION | Mount
    // ------------------------------------------------------------
    function Na__SiViewPerformance__Mount(container, ctx) {
        const state = Na__SiViewPerformance__State;
        const doc = container.ownerDocument;
        const El = (tag, cls, text) => Na__SiChartCore__El(doc, tag, cls, text);
        state.ctx = ctx;
        state.root = El('div', 'na-si-view na-si-view-performance');
        container.appendChild(state.root);
        const p = state.parts = {};

        // The bar: window, critical words, Keep drawing, Pause
        p.bar = El('div', 'na-si-view-performance__bar');
        p.windows = El('div', 'na-si-view__seg');
        p.windows.setAttribute('role', 'group');
        p.windows.setAttribute('aria-label', 'Window');
        for (const [ms, words] of Na__SiViewPerformance__Tunables.Windows) {
            const button = El('button', '', words);
            button.type = 'button'; button.dataset.ms = String(ms);
            button.addEventListener('click', () => ctx.options.set('performance.windowMs', ms));
            p.windows.appendChild(button);
        }
        p.critical = El('span', 'na-si-view__flag is-critical', '');
        p.critical.hidden = true;
        p.keep = El('button', 'na-si-view__switch');                             // <-- Design: a switch with its word, not a button
        p.keep.type = 'button';
        p.keep.setAttribute('role', 'switch');
        p.keep.setAttribute('aria-checked', 'false');
        p.keep.append(El('i', 'na-si-view__switch-track'), doc.createTextNode('Keep drawing'));
        p.keep.title = 'The 3D view draws only when something changes, so a still view shows idle gaps. Keep drawing asks for a full frame every frame, so a steady frame cost can be read. The picture does not refine while it is on. Turns itself off when you leave this view.';
        p.keep.addEventListener('click', () => Na__SiViewPerformance__SetKeepDrawing(!Na__SiSampler.Na__SiSampler__IsKeepDrawing()));
        p.pause = El('button', 'na-si-view__btn', 'Pause');
        p.pause.type = 'button';
        p.pause.setAttribute('aria-pressed', 'false');
        p.pause.addEventListener('click', () => {
            state.paused = !state.paused;
            state.pinned = false;
            state.frozenEndMs = state.paused ? performance.now() : NaN;
            p.pause.textContent = state.paused ? 'Resume' : 'Pause';
            p.pause.classList.toggle('is-on', state.paused);
            p.pause.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
            state.painted = false;
            Na__SiViewPerformance__Paint();
        });
        p.bar.append(p.windows, El('span', 'na-si-view__spacer'), p.keep, p.pause);   // <-- Design 0.0.3: Keep drawing beside Pause
        p.state = El('div', 'na-si-view__note', '');

        // The four charts
        p.charts = El('div', 'na-si-view-performance__charts');
        state.charts = [];
        for (const spec of Na__SiViewPerformance__Charts) {
            const row   = El('div', 'na-si-view-performance__row');
            const title = El('div', 'na-si-view-performance__title', spec.title);
            const info  = El('span', 'na-si-view__info');                       // <-- F18: (i) says what the chart counts and why it differs from the totals
            info.innerHTML = Na__SiIcon__Get('Info', 13);
            info.tabIndex = 0;
            title.appendChild(info);
            if (spec.key === 'frame') title.appendChild(p.critical);              // <-- Design 0.0.3: the "frames over" flag at the right of the Frame time title
            const plot  = El('div', 'na-si-view-performance__plot');
            const side  = El('div', 'na-si-view-performance__side');
            const now = El('div', 'na-si-view-performance__now', '–');
            const p95 = El('div', 'na-si-view-performance__stat', '');
            const max = El('div', 'na-si-view-performance__stat', '');
            const extra = El('div', 'na-si-view-performance__stat', '');
            side.append(now, p95, max, extra);
            row.append(title, plot, side);
            p.charts.appendChild(row);
            const chart = Na__SiChartTimeSeries__Create(plot, {
                ariaLabel : spec.title,
                format    : spec.axis,
                onHover   : (timeMs, event) => {
                    if (state.pinned) return;
                    if (timeMs === null) { Na__SiViewPerformance__Cross(NaN, event); return; }
                    Na__SiViewPerformance__Cross(timeMs, event);
                },
                onClick   : (timeMs, event) => { if (state.paused) { state.pinned = !state.pinned; Na__SiViewPerformance__Cross(timeMs, event); } }
            });
            state.charts.push({ spec, chart, now, p95, max, extra, info });
        }
        state.tip = Na__SiChartCore__Tip(p.charts);
        state.root.append(p.bar, p.state, p.charts);
        state.visible = true;
        Na__SiViewPerformance__PaintWindowButtons();
        Na__SiViewPerformance__EnsureSampler();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Light the Chosen Window Button
    // ------------------------------------------------------------
    function Na__SiViewPerformance__PaintWindowButtons() {
        const state = Na__SiViewPerformance__State;
        if (!state.parts.windows) return;
        const ms = Na__SiViewPerformance__WindowMs();
        for (const button of state.parts.windows.children) button.classList.toggle('is-active', Number(button.dataset.ms) === ms);
    }
    // ------------------------------------------------------------


    // FUNCTION | Show and Hide (no drawing and no Keep drawing while hidden)
    // ------------------------------------------------------------
    function Na__SiViewPerformance__Show() {
        const state = Na__SiViewPerformance__State;
        state.visible = true;
        state.painted = false;
        Na__SiViewPerformance__EnsureSampler();
        for (const item of state.charts) item.chart.Redraw();
        Na__SiViewPerformance__Paint();
    }
    function Na__SiViewPerformance__Hide() {
        const state = Na__SiViewPerformance__State;
        state.visible = false;
        Na__SiViewPerformance__SetKeepDrawing(false);
        if (state.tip) state.tip.hide();
    }
    // ------------------------------------------------------------


    // FUNCTION | Unmount: the Inspector Closed; the Sampler Stops (nothing runs after this)
    // ------------------------------------------------------------
    function Na__SiViewPerformance__Unmount() {
        const state = Na__SiViewPerformance__State;
        if (state.unsubscribe) state.unsubscribe();
        state.unsubscribe = null;
        Na__SiSampler.Na__SiSampler__Stop();                                     // <-- Keep drawing goes off with it
        for (const item of state.charts) item.chart.Destroy();
        if (state.tip) state.tip.el.remove();
        if (state.root) state.root.remove();
        state.root = null; state.ctx = null; state.parts = {}; state.charts = []; state.tip = null;
        state.visible = false; state.paused = false; state.pinned = false; state.crossMs = NaN; state.painted = false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Registration
// -----------------------------------------------------------------------------

    // REGISTRATION | The Performance View
    // ------------------------------------------------------------
    Na__SiViews__Register({
        id          : 'performance',
        title       : 'Performance',
        icon        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l5-6 4 4 4-7 5 6"/></svg>',
        order       : 50,
        wantsLive   : false,                                                     // <-- It runs the sampler itself (start on first show, stop on close)
        mount       : Na__SiViewPerformance__Mount,
        update      : () => {},                                                  // <-- Live data, not the snapshot
        onOptions   : (key) => { if (key === 'performance.windowMs') { Na__SiViewPerformance__PaintWindowButtons(); Na__SiViewPerformance__State.painted = false; Na__SiViewPerformance__Paint(); } },
        show        : Na__SiViewPerformance__Show,
        hide        : Na__SiViewPerformance__Hide,
        onMove      : () => { for (const item of Na__SiViewPerformance__State.charts) item.chart.Rebind(); },
        unmount     : Na__SiViewPerformance__Unmount
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
