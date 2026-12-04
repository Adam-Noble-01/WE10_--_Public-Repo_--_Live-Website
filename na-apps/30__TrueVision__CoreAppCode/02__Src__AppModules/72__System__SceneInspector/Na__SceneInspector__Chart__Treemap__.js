// =============================================================================
// SCENE INSPECTOR - CHART - TREEMAP
// =============================================================================
//
// FILE       : Na__SceneInspector__Chart__Treemap__.js
// NAMESPACE  : Na__SiChartTreemap
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : A squarified treemap, two levels deep, on a canvas: where the weight sits
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Squarified layout (Bruls, Huizing and van Wijk): blocks kept near square, so
//   areas can be compared. Two levels from the focus: each first-level block gets a
//   20 px header strip (a 3 px bar of its colour, its name and figure), its own
//   children laid out inside it. Design contract sections 3.4, 11.3 and 11.4.
// - Blocks under the fold share (0.2 % of the view) go into one "Other (n)" block
//   per level, so thousands of slivers never draw.
// - Fills at 30 % of the block's colour with a 1 px stroke at 55 %; labels in ink
//   only when the block is at least 70 x 34 px. The selection is a 2 px ink ring
//   inset 1 px; the fill never changes.
// - Drawn on a canvas at the pixel ratio of the window it is in; hit-tested from a
//   flat list of the drawn rectangles. Redraws only when asked (data, size,
//   selection, hover), never on a timer.
// - The chart knows nothing of the scene: the view hands it accessors.
//
// INTEGRATION:
// - Used by Na__SceneInspector__View__Treemap__.js. Classes in
//   Na__SceneInspector__Styles__Views__.css (na-si-chart__treemap*).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version.
// - Names cut in the middle with Coding Monkey 01's Na__SiName__Levels (data.readOf);
//   a folded block never holds more than a quarter of its level (the MANAGER's F12, F13).
// - Round 3 (D10): a cut that leaves fewer than four letters of the last part, or cuts
//   inside it, draws the figure alone (the name is in the tip); a fold reads whole or "+ 13";
//   a figure is never cut (a header keeps its room before the name is fitted).
// - Round 4 (board post 7, T2): a name is never drawn cut inside a word ("Veg…tion"),
//   whatever the names module offers: the figure alone, the name in the tip.
// - Round 4 (T6, contract v0.0.14): a library item's name is cut item first, as in the
//   names module (read.itemFirst passed to its levels).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Chart Core
    // ------------------------------------------------------------
    import {
        Na__SiChartCore__El,
        Na__SiChartCore__Tip,
        Na__SiChartCore__FitCanvas,
        Na__SiChartCore__WatchSize,
        Na__SiChartCore__ColoursFor,
        Na__SiChartCore__Alpha
    } from './Na__SceneInspector__Chart__Core__.js';
    import { Na__SiName__Levels } from './Na__SceneInspector__Names__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Tunables
    // ------------------------------------------------------------
    const Na__SiChartTreemap__Tunables = {
        GapPx            : 2,                                                    // <-- White gap between blocks
        HeaderPx         : 20,                                                   // <-- A first-level block's header strip
        HeaderBarPx      : 3,                                                    // <-- Its colour bar along the top
        HeaderMinHeightPx: 44,                                                   // <-- Smaller blocks get no header or children
        HeaderMinWidthPx : 48,
        LabelMinWidthPx  : 70,                                                   // <-- A block's name and figure show only from 70 x 34
        LabelMinHeightPx : 34,
        FoldShare        : 0.002,                                                // <-- Blocks under 0.2 % of the view fold into Other
        MaxBlocksPerLevel: 160,                                                  // <-- More than this fold into Other too
        FoldMaxShare     : 0.25,                                                 // <-- A folded block never holds more than a quarter of its level (F13)
        CtxGapPx         : 6,                                                    // <-- Between a name and its context
        MinLastLetters   : 4,                                                    // <-- D10: a cut that leaves fewer letters of the last part shows the figure alone
        FillAlpha        : 0.30,
        StrokeAlpha      : 0.55,
        RadiusPx         : 2
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Layout
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Squarify: Lay Out Weighted Items in a Rectangle
    // ------------------------------------------------------------
    // items: [{ weight }] sorted heaviest first. Returns [{ item, x, y, w, h }].
    // ------------------------------------------------------------
    function Na__SiChartTreemap__Squarify(items, x, y, w, h) {
        const out   = [];
        const total = items.reduce((sum, item) => sum + item.weight, 0);
        if (!(total > 0) || w <= 0 || h <= 0) return out;
        const scale = (w * h) / total;
        const areas = items.map((item) => item.weight * scale);

        let rx = x, ry = y, rw = w, rh = h;
        let start = 0;
        const worst = (from, to, side) => {
            let sum = 0, max = 0, min = Infinity;
            for (let i = from; i < to; i++) { sum += areas[i]; if (areas[i] > max) max = areas[i]; if (areas[i] < min) min = areas[i]; }
            const s2 = side * side, sum2 = sum * sum;
            return Math.max((s2 * max) / sum2, sum2 / (s2 * min));
        };
        while (start < items.length) {
            const side = Math.min(rw, rh);
            let end = start + 1;
            while (end < items.length && worst(start, end + 1, side) <= worst(start, end, side)) end += 1;
            let rowArea = 0;
            for (let i = start; i < end; i++) rowArea += areas[i];
            if (rw >= rh) {                                                      // <-- A column on the left
                const colW = rowArea / rh;
                let cy = ry;
                for (let i = start; i < end; i++) { const ih = areas[i] / colW; out.push({ item : items[i], x : rx, y : cy, w : colW, h : ih }); cy += ih; }
                rx += colW; rw -= colW;
            } else {                                                             // <-- A row along the top
                const rowH = rowArea / rw;
                let cx = rx;
                for (let i = start; i < end; i++) { const iw = areas[i] / rowH; out.push({ item : items[i], x : cx, y : ry, w : iw, h : rowH }); cx += iw; }
                ry += rowH; rh -= rowH;
            }
            start = end;
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Level's Items: Weighed, Sorted, the Small Ones Folded into Other
    // ------------------------------------------------------------
    function Na__SiChartTreemap__Items(ids, data, viewTotal, parentId) {
        const most = Math.min(Na__SiChartTreemap__Tunables.MaxBlocksPerLevel, data.keepAtMost ? data.keepAtMost(parentId) : Infinity);
        const items = [];
        for (const id of ids) {
            const weight = data.valueOf(id);
            if (weight > 0) items.push({ id, weight, other : 0 });
        }
        items.sort((a, b) => b.weight - a.weight);
        const keep = [];
        let foldWeight = 0, foldCount = 0;
        const folded = [];
        const floor = viewTotal * Na__SiChartTreemap__Tunables.FoldShare;
        for (const item of items) {
            if (item.weight < floor || keep.length >= most) { foldWeight += item.weight; foldCount += 1; folded.push(item.id); }
            else keep.push(item);
        }
        // A folded block that would hold more than a quarter of its level gives back its heaviest (F13: "most of the
        // area is unnamed lumps"); the root's twelve categories are the design's rule and stay
        if (!data.keepAtMost || data.keepAtMost(parentId) === Infinity) {
            const levelTotal = items.reduce((a, item) => a + item.weight, 0);
            while (folded.length > 1 && keep.length < Na__SiChartTreemap__Tunables.MaxBlocksPerLevel && foldWeight > levelTotal * Na__SiChartTreemap__Tunables.FoldMaxShare) {
                const back = items.find((item) => item.id === folded[0]);
                folded.shift(); foldCount -= 1; foldWeight -= back.weight;
                keep.push(back);
            }
        }
        if (foldCount === 1 && keep.length < most) {
            keep.push(items.find((item) => !keep.includes(item)));               // <-- One small block is drawn, not called Other
        } else if (foldCount > 0) {
            keep.push({ id : null, weight : foldWeight, other : foldCount, folded,      // <-- The ids it holds: options.onZoomOther opens them
                        label : data.foldLabel ? data.foldLabel(foldCount, parentId) : 'Other (' + foldCount + ')' });
        }
        return keep;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Make a Treemap in a Host Element
    // ------------------------------------------------------------
    // options: { onSelect(id), onZoom(id), onZoomOther(parentId, foldedIds), ariaLabel }.
    // Returns { Update(data), SetSelected(ids), Redraw(), Rebind(), Destroy() }.
    // data: { rootId, childrenOf(id) -> ids, valueOf(id), labelOf(id), figureOf(id),
    //         colourOf(id, depth, parentId), tipOf(id) -> [{title}|{label,value}],
    //         otherTip(count, weight) -> rows, readOf(id) -> { parts, context, dropContext } }.
    //         Other blocks have id null. Names are cut in the middle (design 3.3.1).
    // ------------------------------------------------------------
    function Na__SiChartTreemap__Create(host, options) {
        const settings = options || {};
        const T        = Na__SiChartTreemap__Tunables;
        const doc      = host.ownerDocument;
        const canvas   = Na__SiChartCore__El(doc, 'canvas', 'na-si-chart__treemap');
        canvas.tabIndex = 0;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', settings.ariaLabel || 'Treemap');
        host.appendChild(canvas);
        const tip = Na__SiChartCore__Tip(host);

        let data      = null;
        let selected  = new Set();
        let hovered   = null;                                                    // <-- The hit under the pointer
        let hits      = [];                                                      // <-- Drawn rectangles, drawing order
        let stopWatch = Na__SiChartCore__WatchSize(canvas, () => draw());
        let frame     = 0;

        // Draw everything (cheap: a few hundred rectangles at most)
        const draw = () => {
            frame = 0;
            const fit = Na__SiChartCore__FitCanvas(canvas);
            if (!fit) return;
            const { ctx, width, height } = fit;
            const colours = Na__SiChartCore__ColoursFor(host);
            ctx.clearRect(0, 0, width, height);
            hits = [];
            if (!data || data.rootId === undefined || data.rootId === null) return;

            const viewTotal = data.valueOf(data.rootId);
            if (!(viewTotal > 0)) {
                ctx.fillStyle = colours.faint; ctx.font = '12.5px "Open Sans", sans-serif'; ctx.textBaseline = 'middle';
                ctx.fillText('Nothing here weighs anything by this measure.', 8, 16);
                return;
            }

            const font = (size, weight) => (weight || 400) + ' ' + size + 'px "Open Sans", sans-serif';
            const roundRect = (x, y, w, h, r) => {
                ctx.beginPath();
                if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
                else ctx.rect(x, y, w, h);
            };
            // A name cut in the middle to fit (design 3.3.1): data.readOf(id) gives { parts, context, dropContext };
            // the context is drawn muted after it. Returns the width drawn.
            const drawName = (id, label, x, y, maxW, nameFont, ctxFont, inkColour) => {
                const read = id !== null && data.readOf ? data.readOf(id) : null;
                const parts = read && read.parts && read.parts.length ? read.parts : [String(label || '')];
                const context = read ? read.context || '' : '';
                const itemFirst = !!(read && read.itemFirst);                    // <-- T6: a library item's variant gives way first
                let steps = Na__SiName__Levels(parts, context, itemFirst);
                if (context && read.dropContext) steps = [steps[0]].concat(Na__SiName__Levels(parts, '', itemFirst));
                if (id === null) {                                               // <-- D10: a fold's words are never cut ("13 mor...gories"): whole, or "+ 13"
                    const count = String(label || '').match(/[0-9][0-9,]*/);
                    steps = [{ text : String(label || ''), context : '' }].concat(count ? [{ text : '+ ' + count[0], context : '' }] : []);
                }
                const widthOf = (step) => { ctx.font = nameFont; let w = ctx.measureText(step.text).width; if (step.context) { ctx.font = ctxFont; w += T.CtxGapPx + ctx.measureText(step.context).width; } return w; };
                let chosen = null;
                for (const step of steps) if (widthOf(step) <= maxW) { chosen = step; break; }
                if (!chosen) return 0;
                if (chosen.lastCut) return 0;                                    // <-- D10: no cut inside the last part on a block ("Pro...sed"): the figure alone
                if (chosen !== steps[0] && chosen.text.startsWith('…')
                    && chosen.text.replace(/[^A-Za-z]/g, '').length < T.MinLastLetters) return 0;   // <-- D10: "... 01 x 2" says nothing; the name is in the tip
                if (chosen !== steps[0] && /[A-Za-z0-9]…[A-Za-z0-9]/.test(chosen.text)) return 0;   // <-- T2: never cut inside a word ("Veg…tion"): the figure alone
                ctx.font = nameFont; ctx.fillStyle = inkColour;
                ctx.fillText(chosen.text, x, y);
                let w = ctx.measureText(chosen.text).width;
                if (chosen.context) {
                    ctx.font = ctxFont; ctx.fillStyle = colours.muted;
                    ctx.fillText(chosen.context, x + w + T.CtxGapPx, y);
                    w += T.CtxGapPx + ctx.measureText(chosen.context).width;
                }
                return w;
            };
            const block = (hit, colour) => {
                const g = T.GapPx / 2;
                const x = hit.x + g, y = hit.y + g, w = hit.w - T.GapPx, h = hit.h - T.GapPx;
                if (w < 1 || h < 1) return;
                roundRect(x, y, w, h, T.RadiusPx);
                ctx.fillStyle = Na__SiChartCore__Alpha(colour, T.FillAlpha); ctx.fill();
                if (hit.id === null) {                                           // <-- A folded block is hatched (design 3.4)
                    ctx.save(); ctx.clip();
                    ctx.strokeStyle = Na__SiChartCore__Alpha(colours.faint || '#9aa4ab', 0.35); ctx.lineWidth = 1;
                    ctx.beginPath();
                    for (let d = -h; d < w; d += 6) { ctx.moveTo(x + d, y + h); ctx.lineTo(x + d + h, y); }
                    ctx.stroke(); ctx.restore();
                    roundRect(x, y, w, h, T.RadiusPx);
                }
                ctx.strokeStyle = Na__SiChartCore__Alpha(colour, T.StrokeAlpha); ctx.lineWidth = 1;
                roundRect(x + 0.5, y + 0.5, w - 1, h - 1, T.RadiusPx); ctx.stroke();
                if (w >= T.LabelMinWidthPx && h >= T.LabelMinHeightPx) {
                    ctx.textBaseline = 'top';
                    const named = drawName(hit.id, hit.label, x + 6, y + 6, w - 12, font(11.5), font(11), colours.ink);
                    ctx.fillStyle = named ? colours.muted : colours.ink; ctx.font = font(11);
                    const figure = ctx.measureText(hit.figure || '').width <= w - 12 ? hit.figure || '' : '';   // <-- A number is never cut: whole or not at all
                    ctx.fillText(figure, x + 6, named ? y + 21 : y + 6);           // <-- No name: the figure alone, on the first line
                }
                hit.inner = { x, y, w, h };
                hits.push(hit);
            };

            const level1 = Na__SiChartTreemap__Items(data.childrenOf(data.rootId), data, viewTotal, data.rootId);
            for (const cell of Na__SiChartTreemap__Squarify(level1, 0, 0, width, height)) {
                const item   = cell.item;
                const colour = item.id === null ? colours.other : data.colourOf(item.id, 1, data.rootId);
                const label  = item.id === null ? item.label : data.labelOf(item.id);
                const figure = item.id === null ? '' : data.figureOf(item.id);
                const kids   = item.id === null ? [] : data.childrenOf(item.id);
                const roomy  = cell.h >= T.HeaderMinHeightPx && cell.w >= T.HeaderMinWidthPx && kids.length > 0;
                if (!roomy) { block({ id : item.id, other : item.other, folded : item.folded, parentId : data.rootId, weight : item.weight, depth : 1, x : cell.x, y : cell.y, w : cell.w, h : cell.h, label, figure }, colour); continue; }

                // Header strip: colour bar, name, figure
                const g = T.GapPx / 2;
                const hx = cell.x + g, hy = cell.y + g, hw = cell.w - T.GapPx;
                ctx.fillStyle = colour; ctx.fillRect(hx, hy, hw, T.HeaderBarPx);
                ctx.textBaseline = 'middle';
                ctx.font = font(11);
                const figureW = figure ? ctx.measureText(figure).width : 0;          // <-- A number is never cut: its room is kept before the name is fitted
                const nameW = drawName(item.id, label, hx + 2, hy + T.HeaderBarPx + (T.HeaderPx - T.HeaderBarPx) / 2, hw - 8 - (figureW ? figureW + 6 : 0), font(11.5, 600), font(11), colours.ink);
                ctx.font = font(11); ctx.fillStyle = colours.muted;
                const fig = figureW <= hw - nameW - 14 ? figure : '';
                if (fig) ctx.fillText(fig, hx + 2 + (nameW ? nameW + 6 : 0), hy + T.HeaderBarPx + (T.HeaderPx - T.HeaderBarPx) / 2);
                const header = { id : item.id, other : 0, weight : item.weight, depth : 1, isHeader : true, x : cell.x, y : cell.y, w : cell.w, h : T.HeaderPx + g, label, figure,
                                 inner : { x : hx, y : hy, w : hw, h : T.HeaderPx } };
                hits.push(header);

                // Its children inside
                const level2 = Na__SiChartTreemap__Items(kids, data, viewTotal, item.id);
                const top = cell.y + T.HeaderPx + g;
                for (const sub of Na__SiChartTreemap__Squarify(level2, cell.x, top, cell.w, cell.y + cell.h - top)) {
                    const s = sub.item;
                    block({ id : s.id, other : s.other, folded : s.folded, weight : s.weight, depth : 2, parentId : item.id, x : sub.x, y : sub.y, w : sub.w, h : sub.h,
                            label : s.id === null ? s.label : data.labelOf(s.id), figure : s.id === null ? '' : data.figureOf(s.id) },
                          s.id === null ? colours.other : data.colourOf(s.id, 2, item.id));
                }
            }

            // The selection ring and the hover edge, over everything
            for (const hit of hits) {
                if (hit.id === null || !hit.inner) continue;
                const isSel = selected.has(hit.id) && !hit.isHeader;
                const isHov = hovered && hovered.id === hit.id && hovered.depth === hit.depth && !hit.isHeader;
                if (!isSel && !isHov) continue;
                const r = hit.inner;
                ctx.strokeStyle = colours.ink; ctx.lineWidth = isSel ? 2 : 1;
                const inset = isSel ? 2 : 1.5;
                roundRect(r.x + inset, r.y + inset, r.w - inset * 2, r.h - inset * 2, T.RadiusPx); ctx.stroke();
            }
        };
        const schedule = () => {
            if (frame) return;
            const win = canvas.ownerDocument.defaultView;
            frame = win ? win.requestAnimationFrame(draw) : 0;
            if (!win) draw();
        };

        // The hit under a point (the deepest drawn block wins over its header's group)
        const hitAt = (event) => {
            const box = canvas.getBoundingClientRect();
            const x = event.clientX - box.left, y = event.clientY - box.top;
            for (let i = hits.length - 1; i >= 0; i--) {
                const r = hits[i].inner;
                if (r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return hits[i];
            }
            return null;
        };

        const onMove = (event) => {
            const hit = hitAt(event);
            const same = (hit && hovered && hit.id === hovered.id && hit.depth === hovered.depth) || (!hit && !hovered);
            hovered = hit;
            if (!same) schedule();
            if (!hit || !data) { tip.hide(); canvas.style.cursor = ''; return; }
            canvas.style.cursor = hit.id === null && !(hit.folded && settings.onZoomOther) ? 'default' : 'pointer';
            const rows = hit.id === null ? (data.otherTip ? data.otherTip(hit.other, hit.weight, hit.label) : [{ title : hit.label }]) : data.tipOf(hit.id);
            tip.show(rows, event.clientX, event.clientY);
        };
        const onLeave = () => { hovered = null; tip.hide(); schedule(); };
        const onClick = (event) => {
            const hit = hitAt(event);
            if (hit && hit.id !== null && settings.onSelect) settings.onSelect(hit.id, event);
        };
        const onDouble = (event) => {
            const hit = hitAt(event);
            if (hit && hit.id !== null && settings.onZoom) settings.onZoom(hit.id, event);
            else if (hit && hit.id === null && hit.folded && settings.onZoomOther) settings.onZoomOther(hit.parentId, hit.folded, event);
        };
        canvas.addEventListener('mousemove', onMove);
        canvas.addEventListener('mouseleave', onLeave);
        canvas.addEventListener('click', onClick);
        canvas.addEventListener('dblclick', onDouble);

        return {
            Update      : (next) => { data = next; hovered = null; tip.hide(); schedule(); },
            SetSelected : (ids) => { selected = new Set(ids || []); schedule(); },
            Redraw      : () => schedule(),
            Rebind      : () => { stopWatch(); stopWatch = Na__SiChartCore__WatchSize(canvas, () => draw()); schedule(); },   // <-- After Pop Out or Dock
            Destroy     : () => {
                stopWatch();
                const win = canvas.ownerDocument.defaultView;
                if (frame && win) win.cancelAnimationFrame(frame);
                canvas.removeEventListener('mousemove', onMove);
                canvas.removeEventListener('mouseleave', onLeave);
                canvas.removeEventListener('click', onClick);
                canvas.removeEventListener('dblclick', onDouble);
                canvas.remove(); tip.el.remove();
                data = null; hits = [];
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Treemap API
    // ------------------------------------------------------------
    export {
        Na__SiChartTreemap__Create,
        Na__SiChartTreemap__Squarify
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
