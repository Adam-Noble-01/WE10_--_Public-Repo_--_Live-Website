// =============================================================================
// SCENE INSPECTOR - CHART - BARS
// =============================================================================
//
// FILE       : Na__SceneInspector__Chart__Bars__.js
// NAMESPACE  : Na__SiChartBars
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Horizontal bars with a label, a value and a selection: the Overview's
//              Heaviest and By category blocks
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - One row per item: label (name, then " in <parent>" muted), the bar (its length
//   the item's share of the longest), the value on the right. Design contract 11.2
//   and 11.4: rows 26 high, bar 12 high, square at the baseline, round at its end.
// - Built from elements, not a canvas: ten rows need no canvas, and elements give
//   the hover wash, the selection edge, keyboard focus and real text for free.
// - Click selects (onSelect(id)); double-click asks for a frame (onFrame(id)). A
//   tip shows the whole name only when the label is cut.
// - Every element is made in the host's own document (the panel may be popped out).
// - Names follow design 3.3.1 (Coding Monkey 01's Na__SceneInspector__Names__.js): a row with a saved
//   name is read into parts and cut in the middle to fit; only the muted words after
//   it take the end ellipsis. Refitted when the list's width changes.
//
// INTEGRATION:
// - Used by Na__SceneInspector__View__Overview__.js. Classes in
//   Na__SceneInspector__Styles__Views__.css (na-si-chart__bar*).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version.
// - Names cut in the middle to fit (the MANAGER's F12), refitted on a width change.
// - The tip sits above its row and goes on a press (F16).
// - Round 3 (F33): rows drawn while hidden are fitted when they show, even at the
//   width they had before.
// - Round 4 (board post 6, F37): the where words give way first: a name that must be
//   cut to fit the label has no where words beside it (the tip holds them).
// - Round 4 (VALIDATOR gate 4): rows, fitting and the width observer use the window
//   the list is in now, never the one it was made in (a closed window's canvas
//   measures 0 px); Rebind makes the observer again after Pop Out or Dock.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Chart Core
    // ------------------------------------------------------------
    import { Na__SiChartCore__El, Na__SiChartCore__Tip } from './Na__SceneInspector__Chart__Core__.js';
    import { Na__SiName__Read, Na__SiName__Html } from './Na__SceneInspector__Names__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Make a Bars Chart in a Host Element
    // ------------------------------------------------------------
    // options: { onSelect(id), onFrame(id), ariaLabel }.
    // Returns { Update(rows), SetSelected(ids), Destroy() }.
    // rows: [{ id, label, name, parentCategory, parent, value, valueText, colour }], drawn in the given order.
    // name: a saved name, read and cut by the names rule (label is then only its fallback).
    // options.namesMode(): 'readable' (default) or 'saved'.
    // ------------------------------------------------------------
    function Na__SiChartBars__Create(host, options) {
        const settings = options || {};
        const doc      = host.ownerDocument;
        const list     = Na__SiChartCore__El(doc, 'div', 'na-si-chart__bars');
        list.setAttribute('role', 'list');
        if (settings.ariaLabel) list.setAttribute('aria-label', settings.ariaLabel);
        host.appendChild(list);
        const tip      = Na__SiChartCore__Tip(host);
        const rowsById = new Map();
        let selected   = new Set();

        // Clicks and hovers on the list, one listener each (rows are rebuilt on update)
        const rowOf = (target) => {
            const row = target && target.closest ? target.closest('.na-si-chart__bar-row') : null;
            return row && list.contains(row) ? row : null;
        };
        const onClick = (event) => {
            const row = rowOf(event.target);
            tip.hide();                                                          // <-- F16: a press clears the tip
            if (row && settings.onSelect) settings.onSelect(row.dataset.id, event);
        };
        const onDouble = (event) => {
            const row = rowOf(event.target);
            if (row && settings.onFrame) settings.onFrame(row.dataset.id, event);
        };
        const onKey = (event) => {
            const row = rowOf(event.target);
            if (!row) return;
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (settings.onSelect) settings.onSelect(row.dataset.id, event); }
            else if (event.key === 'ArrowDown' && row.nextElementSibling) { event.preventDefault(); row.nextElementSibling.focus(); }
            else if (event.key === 'ArrowUp' && row.previousElementSibling) { event.preventDefault(); row.previousElementSibling.focus(); }
        };
        const onMove = (event) => {
            const row = rowOf(event.target);
            const where = row ? row.querySelector('.na-si-chart__bar-in') : null;
            const cutWhere = where && where.scrollWidth > where.clientWidth + 1;
            if (!row || (row.dataset.cut !== '1' && !cutWhere)) { tip.hide(); return; }
            tip.showAbove([{ title : row.dataset.fullLabel }], event.clientX, row.getBoundingClientRect());   // <-- F16: above its row, never over it
        };
        const onLeave = () => tip.hide();
        list.addEventListener('click', onClick);
        list.addEventListener('dblclick', onDouble);
        list.addEventListener('keydown', onKey);
        list.addEventListener('mousemove', onMove);
        list.addEventListener('mouseleave', onLeave);

        // Fit every row's name to its label's width (design 3.3.1)
        let measurer = null;
        let unfitted = false;                                                    // <-- Rows drawn while hidden wait for their width
        const fit = () => {
            const first = list.querySelector('.na-si-chart__bar-name');
            if (!first) { unfitted = false; return; }
            if (!first.parentElement.clientWidth) { unfitted = true; return; }   // <-- Hidden: fitted when it shows
            unfitted = false;
            const doc   = list.ownerDocument;                                    // <-- The window it is in now (Pop Out, Dock)
            const style = doc.defaultView.getComputedStyle(first);
            const font  = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
            if (!measurer || measurer.canvas.ownerDocument !== doc) measurer = doc.createElement('canvas').getContext('2d');
            measurer.font = font;
            const measure = (text) => measurer.measureText(text).width;
            const mode = settings.namesMode ? settings.namesMode() : 'readable';
            rowsById.forEach((row) => {
                const item = row.naItem;
                const span = row.querySelector('.na-si-chart__bar-name');
                if (!item || !span) return;
                const room = span.parentElement.clientWidth - 2 - (item.chip ? measure(item.chip) + 10 : 0);
                const where = row.querySelector('.na-si-chart__bar-in');
                let read;
                if (item.name && mode !== 'saved') read = Na__SiName__Read(item.name, item.parentCategory || '');
                else if (item.name) read = { parts : [item.name], context : '' };          // <-- As saved: still cut in the middle
                else if (measure(item.label) <= room) { span.textContent = item.label; row.dataset.cut = '0'; if (where) where.hidden = false; return; }
                else read = { parts : String(item.label).split(', '), context : '' };
                const whole = Na__SiName__Html(read, null);
                const html  = Na__SiName__Html(read, { doc, font, widthPx : room });
                span.innerHTML = html;
                if (where) where.hidden = html !== whole;                        // <-- F37: the where words give way before the name is cut
                row.dataset.cut = html !== whole || (item.name && mode !== 'saved') ? '1' : '0';   // <-- A read name differs from the saved one: the tip shows it
            });
        };
        let lastWidth = 0;
        let sizer = null;
        const watch = () => {                                                    // <-- An observer belongs to one window: made again by Rebind
            if (sizer) sizer.disconnect();
            const view = list.ownerDocument.defaultView;
            lastWidth = 0;
            sizer = view && view.ResizeObserver ? new view.ResizeObserver(() => {
                const w = list.clientWidth;
                if (!w) { lastWidth = 0; return; }                               // <-- F33: hidden; the same width on showing again still refits
                if (w !== lastWidth || unfitted) { lastWidth = w; fit(); }
            }) : null;
            if (sizer) sizer.observe(list);
        };
        watch();

        // Draw the rows
        const update = (rows) => {
            const doc = list.ownerDocument;                                      // <-- The window it is in now
            list.textContent = '';
            rowsById.clear();
            const items = Array.isArray(rows) ? rows : [];
            let longest = 0;
            for (const item of items) if (!item.isMore && item.value > longest) longest = item.value;   // <-- A grey "N more" row never sets the scale
            for (const item of items) {
                const row = Na__SiChartCore__El(doc, 'div', 'na-si-chart__bar-row' + (item.isMore ? ' is-more' : ''));
                row.setAttribute('role', 'listitem');
                row.tabIndex = 0;
                row.dataset.id        = item.id;
                const joiner = item.parentBare ? ' ' : ' in ';                   // <-- A storey or a share reads after the name, muted, without "in"
                row.dataset.fullLabel = (item.name || item.label) + (item.chip ? ' ' + item.chip : '') + (item.parent ? joiner + item.parent : '');
                row.naItem = item;

                const label = Na__SiChartCore__El(doc, 'div', 'na-si-chart__bar-label');
                label.appendChild(Na__SiChartCore__El(doc, 'span', 'na-si-chart__bar-name', item.label));
                if (item.chip) label.appendChild(Na__SiChartCore__El(doc, 'span', 'na-si-chart__bar-chip', item.chip));   // <-- "x 24": never cut
                if (item.parent) label.appendChild(Na__SiChartCore__El(doc, 'span', 'na-si-chart__bar-in', joiner + item.parent));

                const track = Na__SiChartCore__El(doc, 'div', 'na-si-chart__bar-track');
                const bar   = Na__SiChartCore__El(doc, 'div', 'na-si-chart__bar');
                const share = longest > 0 ? Math.min(1, Math.max(0, item.value) / longest) : 0;
                bar.style.width      = (share * 100).toFixed(2) + '%';
                bar.style.minWidth   = item.value > 0 ? '2px' : '0';
                bar.style.background = item.colour || '';
                track.appendChild(bar);

                const value = Na__SiChartCore__El(doc, 'div', 'na-si-chart__bar-value' + (item.value ? '' : ' is-zero'), item.valueText);
                row.append(label, track, value);
                row.setAttribute('aria-label', row.dataset.fullLabel + ': ' + item.valueText);
                if (selected.has(item.id)) row.classList.add('is-selected');
                rowsById.set(item.id, row);
                list.appendChild(row);
            }
            fit();
        };

        // Show the selection (a wash and an edge; the bar's own fill never changes)
        const setSelected = (ids) => {
            selected = new Set(ids || []);
            rowsById.forEach((row, id) => row.classList.toggle('is-selected', selected.has(id)));
        };

        const destroy = () => {
            list.removeEventListener('click', onClick);
            list.removeEventListener('dblclick', onDouble);
            list.removeEventListener('keydown', onKey);
            list.removeEventListener('mousemove', onMove);
            list.removeEventListener('mouseleave', onLeave);
            if (sizer) sizer.disconnect();
            list.remove();
            tip.el.remove();
            rowsById.clear();
        };

        return { Update : update, SetSelected : setSelected, Refit : fit, Rebind : () => { watch(); fit(); }, Destroy : destroy };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Bars API
    // ------------------------------------------------------------
    export {
        Na__SiChartBars__Create
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
