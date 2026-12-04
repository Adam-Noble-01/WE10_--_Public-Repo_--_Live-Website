// =============================================================================
// SCENE INSPECTOR - CHART - TIME SERIES
// =============================================================================
//
// FILE       : Na__SceneInspector__Chart__TimeSeries__.js
// NAMESPACE  : Na__SiChartTimeSeries
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : One small-multiple line chart of a live series on a canvas: frame time,
//              draw calls, triangles, memory
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Design contract 3.6 and 11.4: a 2 px line, its own y-axis with 3 to 5 nice ticks
//   (labels in a 52 px gutter), a hairline grid, a baseline, the x-axis "-30 s ...
//   now". Optional: a p50 to p95 band at 10 %, a dashed budget line labelled at the
//   plot's left end, a critical triangle above the plot over each frame past a
//   threshold, a fixed floor for the y-axis top so the budget line never moves.
// - Thousands of samples in a few hundred pixels: each pixel column draws its
//   minimum to maximum, so no spike is lost and the cost is per pixel, not per frame.
// - TrueVision draws on demand: a gap between samples longer than gapMs breaks the
//   line (a gap, never a zero or a slow frame). NaN values break it too.
// - The crosshair is set from outside (SetCrosshair), so one crosshair runs through
//   all four charts; the chart reports the time under the pointer (onHover).
// - Canvas at its own window's pixel ratio; observers re-made with Rebind after Pop
//   Out or Dock.
//
// INTEGRATION:
// - Used by Na__SceneInspector__View__Performance__.js. Classes in
//   Na__SceneInspector__Styles__Views__.css (na-si-chart__series).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version.
// - The empty plot says "No frames drawn in the last 30 s", clear of the budget label
//   ("this window" read as the popped-out window).
// - Round 4 (the Designer's D12): "idle" is centred in its gap at the plot's half
//   height, clear of the budget line and its label at the foot.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Chart Core
    // ------------------------------------------------------------
    import {
        Na__SiChartCore__El,
        Na__SiChartCore__FitCanvas,
        Na__SiChartCore__WatchSize,
        Na__SiChartCore__ColoursFor,
        Na__SiChartCore__Alpha,
        Na__SiChartCore__NiceTicks
    } from './Na__SceneInspector__Chart__Core__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Tunables
    // ------------------------------------------------------------
    const Na__SiChartTimeSeries__Tunables = {
        GutterLeftPx   : 52,                                                     // <-- The y labels
        GutterRightPx  : 8,
        TopPx          : 12,                                                     // <-- Room for the critical triangles
        BottomPx       : 20,                                                     // <-- The x labels
        LineWidthPx    : 2,
        TrianglePx     : 6,
        BandAlpha      : 0.10,
        DefaultGapMs   : 250,                                                    // <-- A longer wait between frames is a gap in the line
        IdleLabelMinPx : 30                                                      // <-- A gap this wide or wider is labelled "idle"
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The x-Axis Step for a Window
    // ------------------------------------------------------------
    function Na__SiChartTimeSeries__XStep(windowMs) {
        if (windowMs <= 30000)  return 10000;
        if (windowMs <= 120000) return 30000;
        return 120000;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An x-Axis Label: "-30 s", "-2 min", "now"
    // ------------------------------------------------------------
    function Na__SiChartTimeSeries__XLabel(msBeforeNow) {
        if (msBeforeNow <= 0) return 'now';
        const s = Math.round(msBeforeNow / 1000);
        return s < 120 ? '-' + s + ' s' : '-' + Math.round(s / 60) + ' min';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Make a Time Series Chart in a Host Element
    // ------------------------------------------------------------
    // options: { ariaLabel, format(value) for the y labels, onHover(timeMs|null, event),
    //            onClick(timeMs, event) }.
    // Returns { Update(series), SetCrosshair(timeMs|null), ValueAt(timeMs), Redraw(),
    //           Rebind(), Destroy() }.
    // series: { timesMs, values, nowMs, windowMs, gapMs, topFloor, band: {low, high},
    //           budget: {value, label}, critical: threshold }.
    // ------------------------------------------------------------
    function Na__SiChartTimeSeries__Create(host, options) {
        const settings = options || {};
        const T        = Na__SiChartTimeSeries__Tunables;
        const doc      = host.ownerDocument;
        const canvas   = Na__SiChartCore__El(doc, 'canvas', 'na-si-chart__series');
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', settings.ariaLabel || 'Chart');
        host.appendChild(canvas);
        const format = settings.format || ((v) => String(v));

        let series    = null;
        let crossMs   = null;
        let plot      = null;                                                    // <-- { x, y, w, h, fromMs, toMs, top }
        let stopWatch = Na__SiChartCore__WatchSize(canvas, () => draw());
        let frame     = 0;

        // The sample nearest a time (index, or -1)
        const indexNear = (timeMs) => {
            if (!series || !series.timesMs || !series.timesMs.length) return -1;
            const t = series.timesMs;
            let lo = 0, hi = t.length - 1;
            while (lo < hi) { const mid = (lo + hi) >> 1; if (t[mid] < timeMs) lo = mid + 1; else hi = mid; }
            if (lo > 0 && Math.abs(t[lo - 1] - timeMs) < Math.abs(t[lo] - timeMs)) lo -= 1;
            return lo;
        };

        const draw = () => {
            frame = 0;
            const fit = Na__SiChartCore__FitCanvas(canvas);
            if (!fit) return;
            const { ctx, width, height } = fit;
            const colours = Na__SiChartCore__ColoursFor(host);
            ctx.clearRect(0, 0, width, height);
            if (!series) return;

            const px = T.GutterLeftPx, py = T.TopPx;
            const pw = Math.max(10, width - T.GutterLeftPx - T.GutterRightPx);
            const ph = Math.max(10, height - T.TopPx - T.BottomPx);
            const toMs   = series.nowMs;
            const fromMs = toMs - series.windowMs;
            const times  = series.timesMs || [], values = series.values || [];
            const gapMs  = series.gapMs > 0 ? series.gapMs : T.DefaultGapMs;

            // The y-axis top: the data's max, the floor, the band and the budget
            let dataMax = 0;
            for (let i = 0; i < values.length; i++) { const v = values[i]; if (Number.isFinite(v) && v > dataMax && times[i] >= fromMs) dataMax = v; }
            const wantTop = Number.isFinite(series.topFloor) ? Math.max(series.topFloor, series.fixedTop ? 0 : dataMax) : dataMax;
            const axis = Na__SiChartCore__NiceTicks(Math.max(wantTop, series.budget ? series.budget.value : 0, 1e-9), 4);
            const top  = axis.top;
            const yOf  = (v) => py + ph - (Math.min(v, top) / top) * ph;
            const xOf  = (t) => px + ((t - fromMs) / series.windowMs) * pw;
            plot = { x : px, y : py, w : pw, h : ph, fromMs, toMs, top };

            const font = (size) => '400 ' + size + 'px "Open Sans", sans-serif';

            // Grid and y labels
            ctx.font = font(11); ctx.fillStyle = colours.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
            for (const tick of axis.ticks) {
                const y = Math.round(yOf(tick)) + 0.5;
                ctx.strokeStyle = tick === 0 ? colours.axis : colours.grid; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px + pw, y); ctx.stroke();
                ctx.fillText(format(tick), px - 6, y);
            }

            // x labels
            ctx.textAlign = 'center'; ctx.textBaseline = 'top';
            const step = Na__SiChartTimeSeries__XStep(series.windowMs);
            for (let back = series.windowMs; back >= 0; back -= step) {
                const x = xOf(toMs - back);
                ctx.textAlign = back === series.windowMs ? 'left' : back === 0 ? 'right' : 'center';
                ctx.fillText(Na__SiChartTimeSeries__XLabel(back), back === series.windowMs ? px : back === 0 ? px + pw : x, py + ph + 5);
            }

            // The drawn stretches: runs of frames no further apart than gapMs (design 3.6:
            // an idle stretch is a gap in every line and band, labelled "idle")
            const runs = [];
            for (let i = 0; i < times.length; i++) {
                const t = times[i];
                if (t < fromMs || !Number.isFinite(values[i])) continue;
                const run = runs[runs.length - 1];
                if (run && t - run.to <= gapMs) run.to = t; else runs.push({ from : t, to : t });
            }

            // The p50 to p95 band, over the drawn stretches only
            if (series.band && Number.isFinite(series.band.low) && Number.isFinite(series.band.high)) {
                const y1 = yOf(series.band.high), y2 = yOf(series.band.low);
                ctx.fillStyle = Na__SiChartCore__Alpha(colours.series, T.BandAlpha);
                for (const run of runs) {
                    const x1 = Math.max(px, xOf(run.from) - 1), x2 = Math.min(px + pw, xOf(run.to) + 1);
                    ctx.fillRect(x1, y1, Math.max(1, x2 - x1), Math.max(1, y2 - y1));
                }
            }

            // "idle" centred in every gap wide enough to hold the word, at the plot's half
            // height (D12: at the foot it ran into the budget line and its label)
            if (runs.length) {
                ctx.font = font(10.5); ctx.fillStyle = colours.faint; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                let edge = px;
                const gaps = [];
                for (const run of runs) { gaps.push([edge, xOf(run.from)]); edge = xOf(run.to); }
                if (toMs - runs[runs.length - 1].to > gapMs) gaps.push([edge, px + pw]);
                for (const [a, b] of gaps) if (b - a >= T.IdleLabelMinPx) ctx.fillText('idle', (a + b) / 2, py + ph / 2);
            }

            // The budget line, dashed, labelled at the left end
            if (series.budget && Number.isFinite(series.budget.value)) {
                const y = Math.round(yOf(series.budget.value)) + 0.5;
                ctx.save();
                ctx.setLineDash([4, 3]); ctx.strokeStyle = colours.ink; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px + pw, y); ctx.stroke();
                ctx.restore();
                ctx.font = font(11); ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
                const label = series.budget.label || '';
                const lw = ctx.measureText(label).width;
                ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(px + 2, y - 15, lw + 6, 13);
                ctx.fillStyle = colours.ink; ctx.fillText(label, px + 5, y - 2);
            }

            // The line: per pixel column, min to max; broken at gaps and NaN
            ctx.save();
            ctx.beginPath(); ctx.rect(px, py - 1, pw, ph + 2); ctx.clip();
            ctx.strokeStyle = colours.series; ctx.lineWidth = T.LineWidthPx; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
            ctx.beginPath();
            let col = null, colMin = 0, colMax = 0, colLast = 0, penDown = false, lastT = -Infinity;
            const flush = () => {
                if (col === null) return;
                const x = col + 0.5;
                if (!penDown) { ctx.moveTo(x, yOf(colMin)); penDown = true; }
                else ctx.lineTo(x, yOf(colMin));
                if (colMax !== colMin) { ctx.lineTo(x, yOf(colMax)); }
                ctx.lineTo(x, yOf(colLast));
            };
            const spikes = [];
            for (let i = 0; i < times.length; i++) {
                const t = times[i], v = values[i];
                if (t < fromMs) { lastT = t; continue; }
                if (!Number.isFinite(v) || t - lastT > gapMs) {                  // <-- A gap: end the stroke here
                    flush(); col = null; penDown = false;
                    lastT = t;
                    if (!Number.isFinite(v)) continue;
                }
                lastT = t;
                if (Number.isFinite(series.critical) && v > series.critical) spikes.push(t);
                const c = Math.floor(xOf(t));
                if (c !== col) { flush(); col = c; colMin = v; colMax = v; }
                else { if (v < colMin) colMin = v; if (v > colMax) colMax = v; }
                colLast = v;
            }
            flush();
            ctx.stroke();
            if (!times.length || times[times.length - 1] < fromMs) {
                ctx.font = font(12); ctx.fillStyle = colours.faint; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                const span = series.windowMs >= 60000 ? Math.round(series.windowMs / 60000) + " min" : Math.round(series.windowMs / 1000) + " s";   // <-- "window" read as the popped-out window: say the span
                ctx.fillText('No frames drawn in the last ' + span, px + pw / 2, py + ph * (series.budget ? 0.72 : 0.5));
            }
            ctx.restore();

            // Critical triangles above the plot, one per pixel column at most
            if (spikes.length) {
                ctx.fillStyle = colours.critical;
                let lastX = -Infinity;
                for (const t of spikes) {
                    const x = xOf(t);
                    if (x - lastX < T.TrianglePx) continue;
                    lastX = x;
                    ctx.beginPath(); ctx.moveTo(x - T.TrianglePx / 2, py - T.TrianglePx - 2); ctx.lineTo(x + T.TrianglePx / 2, py - T.TrianglePx - 2); ctx.lineTo(x, py - 2); ctx.closePath(); ctx.fill();
                }
            }

            // The crosshair and its dot
            if (Number.isFinite(crossMs) && crossMs >= fromMs && crossMs <= toMs) {
                const x = Math.round(xOf(crossMs)) + 0.5;
                ctx.strokeStyle = colours.muted; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x, py + ph); ctx.stroke();
                const i = indexNear(crossMs);
                if (i >= 0 && Number.isFinite(values[i]) && Math.abs(times[i] - crossMs) <= gapMs) {
                    ctx.fillStyle = colours.series;
                    ctx.beginPath(); ctx.arc(xOf(times[i]), yOf(values[i]), 3.5, 0, Math.PI * 2); ctx.fill();
                }
            }
        };
        const schedule = () => {
            if (frame) return;
            const win = canvas.ownerDocument.defaultView;
            if (win) frame = win.requestAnimationFrame(draw); else draw();
        };

        // The time under the pointer (null outside the plot)
        const timeAt = (event) => {
            if (!plot) return null;
            const box = canvas.getBoundingClientRect();
            const x = event.clientX - box.left;
            if (x < plot.x || x > plot.x + plot.w) return null;
            return plot.fromMs + ((x - plot.x) / plot.w) * (plot.toMs - plot.fromMs);
        };
        const onMove  = (event) => { if (settings.onHover) settings.onHover(timeAt(event), event); };
        const onLeave = (event) => { if (settings.onHover) settings.onHover(null, event); };
        const onClick = (event) => { const t = timeAt(event); if (t !== null && settings.onClick) settings.onClick(t, event); };
        canvas.addEventListener('mousemove', onMove);
        canvas.addEventListener('mouseleave', onLeave);
        canvas.addEventListener('click', onClick);

        return {
            Update       : (next) => { series = next; schedule(); },
            SetCrosshair : (timeMs) => { crossMs = Number.isFinite(timeMs) ? timeMs : null; schedule(); },
            ValueAt      : (timeMs) => {
                const i = indexNear(timeMs);
                const gapMs = series && series.gapMs > 0 ? series.gapMs : T.DefaultGapMs;
                return i >= 0 && Math.abs(series.timesMs[i] - timeMs) <= gapMs ? series.values[i] : NaN;
            },
            PlotRight    : () => { const box = canvas.getBoundingClientRect(); return plot ? box.left + plot.x + plot.w : box.right; },
            Redraw       : () => schedule(),
            Rebind       : () => { stopWatch(); stopWatch = Na__SiChartCore__WatchSize(canvas, () => draw()); schedule(); },
            Destroy      : () => {
                stopWatch();
                const win = canvas.ownerDocument.defaultView;
                if (frame && win) win.cancelAnimationFrame(frame);
                canvas.removeEventListener('mousemove', onMove);
                canvas.removeEventListener('mouseleave', onLeave);
                canvas.removeEventListener('click', onClick);
                canvas.remove();
                series = null;
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Time Series API
    // ------------------------------------------------------------
    export {
        Na__SiChartTimeSeries__Create
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
