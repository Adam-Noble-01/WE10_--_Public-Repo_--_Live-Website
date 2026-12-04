// =============================================================================
// SCENE INSPECTOR - VIEW - RESOURCES
// =============================================================================
//
// FILE       : Na__SceneInspector__View__Resources__.js
// NAMESPACE  : Na__SiViewResources
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Which materials, textures and geometries cost most, and who uses them
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Design contract 3.5: three sub-tabs, each a sortable table, heaviest first.
//   A yes or no fact is a flag after the name (Duplicate, No mips, Not indexed),
//   never a column. Fixed column widths: the name ellipses, its flags never do.
// - Materials: swatch, name, type, maps, users, triangles drawn with it, memory of
//   its textures. Textures: thumbnail, name, size (2048 squared, or 512 x 256),
//   format, users, memory (estimate). Geometries: name, triangles, vertices, users,
//   memory.
// - SK02 holds 4,698 materials and 4,505 geometries: the first 200 rows draw, Show
//   more adds 200 at a time, so the table never builds thousands of rows at once.
// - Click a row: every object that uses it is selected (the Tree highlights them,
//   the 3D view outlines them).
// - Materials list one row for each distinct look (the MANAGER's F14: SK02 has 4,698
//   materials, 4,651 of them copies): "x N copies" with the figures of all of them,
//   and the chip opens the row to its copies.
// - Names are read and cut in the middle (design 3.3.1, Coding Monkey 01's
//   Na__SceneInspector__Names__.js), never by the browser's end ellipsis.
//
// INTEGRATION:
// - Registers with Na__SiViews__Register (id 'resources', order 40). Options:
//   resources.tab, resources.sort (kept between sessions by the shell).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version.
// - One row per distinct material look, opening to its copies (F14); names cut by
//   the shared names rule (F12).
// - Unnamed materials named from their first user ("Furniture · default material",
//   "Linework material"); unnamed geometries by their first user with "N users" (F17);
//   Duplicate only where it marks under 1 row in 10; TYPE left out when docked (F24).
// - A table under 640 px drops its wide-only columns in the window too, and the
//   names are cut again when its width changes; docked, the copies chip reads "x 6".
// - Round 3 (D8, F28): a number is never cut (each column as wide as its widest figure);
//   wide-only columns go under 600 px; the Materials pill keeps the strip's count with
//   "47 kinds, copies grouped" over the table; app objects' materials named from their
//   user ("Vegetation · Fill material"); the standing note is the (i) tip by the pills.
// - Round 4 (the Designer's D11): a look whose copies span categories reads "default
//   material", "in N categories", beside its "x N copies" chip, never its first user's.
// - Round 4 (VALIDATOR gate 4): figures were cut docked ("1....") once Resources had
//   first been drawn in the popped-out window: its measuring canvas belonged to that
//   window and measured every text as 0 px once it closed. One canvas per window now,
//   and the width observer is made again on Pop Out and Dock.
// - Round 4 (D11's fit, N2): the name wins: its context ("in 23 categories") gives way
//   whole before the name is cut, never cut itself; a figure column fits its head with
//   the sort mark as well as its figures (measured in the page). Unnamed materials are
//   named by Chart Core's Na__SiChartCore__MaterialName, the Selection's reader too (V6).
// - Round 4 (board post 12, N2 on JW02): a head is estimated in its own font (the figure
//   heads are 12 px, not 11), with its tracking and, when sorted, the mark plus a slack
//   (the mark draws wider than a canvas measures it); the in-page head check runs again
//   when Resources is shown or resized, since a table painted while hidden reads 0 over.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Registry, Data, Chart Core
    // ------------------------------------------------------------
    import { Na__SiViews__Register } from './Na__SceneInspector__ViewRegistry__.js';
    import { Na__SiSnap__TextureAt, Na__SiSnap__MaterialAt } from './Na__SceneInspector__Snapshot__.js';
    import { Na__SiName__Read, Na__SiName__Html } from './Na__SceneInspector__Names__.js';
    import { Na__SiIcon__Get } from './Na__SceneInspector__Icons__.js';
    import {
        Na__SiChartCore__El,
        Na__SiChartCore__Count,
        Na__SiChartCore__Mb,
        Na__SiChartCore__CategoryWords,
        Na__SiChartCore__MaterialName,
        Na__SiChartCore__UserName
    } from './Na__SceneInspector__Chart__Core__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Tunables
    // ------------------------------------------------------------
    const Na__SiViewResources__Tunables = {
        PageRows     : 200,                                                      // <-- Rows drawn at a time
        ThumbPx      : 52,                                                       // <-- Thumbnail canvas size (drawn at 26 px, sharp at 2x)
        NarrowTablePx    : 600,                                                  // <-- Design 3.5: under 600 px of pane the wide-only columns (TYPE first) go, docked or in the window
        MinNumberPx      : 34,                                                   // <-- A figure column is never narrower than this; otherwise as wide as its widest figure
        SortMarkSlackPx  : 4                                                     // <-- The sort mark draws wider than a canvas measures it (" ▾" 15.4 px in the page, 13.4 on canvas)
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Tables: columns as [key, header, width px or null (the name), align right, value(row), text(row)]
    // ------------------------------------------------------------
    const Na__SiViewResources__Tables = {
        materials : {
            label   : 'Materials',
            rowsOf  : (s) => Na__SiViewResources__Looks(s),
            countOf : (s) => s.Materials.length,                                 // <-- D8: the pill keeps the strip's count; the rows are kinds
            idOf    : (r) => r.materialId,
            usersOf : (s, r) => r.userNodeIndices,
            defaultSort : 'tris',
            columns : [
                { key : 'swatch', header : '',          width : 40 },
                { key : 'name',   header : 'Name',      width : null, sort : (r) => (r.name || '').toLowerCase() },
                { key : 'type',   header : 'Type',      width : 92,   wideOnly : true, sort : (r) => r.type, text : (r) => r.type.replace(/^Mesh|Material$/g, '') || r.type },   // <-- F24: wide only; docked, the name needs the room (the type is in the tip)
                { key : 'maps',   header : 'Maps',      width : 52,   right : true, wideOnly : true, sort : (r) => r.textureIds.length, text : (r) => String(r.textureIds.length) },
                { key : 'users',  header : 'Users',     width : 60,   right : true, sort : (r) => r.userNodeCount, text : (r) => Na__SiChartCore__Count(r.userNodeCount) },
                { key : 'tris',   header : 'Tris',      width : 70,   right : true, sort : (r) => r.meshTrianglesUsing, text : (r) => Na__SiChartCore__Count(r.meshTrianglesUsing) },
                { key : 'lines',  header : 'Lines',     width : 64,   right : true, wideOnly : true, sort : (r) => r.lineSegmentsUsing, text : (r) => Na__SiChartCore__Count(r.lineSegmentsUsing) },
                { key : 'mem',    header : 'MB',        width : 64,   right : true, sort : (r, s) => r.textureIds.reduce((a, t) => a + s.Textures[t].bytesEst, 0),
                  text : (r, s) => Na__SiChartCore__Mb(r.textureIds.reduce((a, t) => a + s.Textures[t].bytesEst, 0), false) }
            ],
            flags   : (r) => [r.copies && r.copies.length > 1 ? null : r.duplicateOfId >= 0 ? ['Duplicate', true] : null, !r.visible ? ['Hidden', false] : null, r.isWater ? ['Water', false] : null].filter(Boolean)
        },
        textures : {
            label   : 'Textures',
            rowsOf  : (s) => s.Textures,
            idOf    : (r) => r.textureId,
            usersOf : (s, r) => { const out = new Set(); for (const m of r.materialIds) for (const n of s.Materials[m].userNodeIndices) out.add(n); return [...out]; },
            defaultSort : 'mem',
            columns : [
                { key : 'swatch', header : '',          width : 40 },
                { key : 'name',   header : 'Name',      width : null, sort : (r) => (r.name || '').toLowerCase() },
                { key : 'size',   header : 'Size',      width : 92,   right : true, sort : (r) => r.widthPx * r.heightPx,
                  text : (r) => !r.sizeKnown ? '–' : r.widthPx === r.heightPx ? r.widthPx + '²' : r.widthPx + ' x ' + r.heightPx },
                { key : 'format', header : 'Format',    width : 96,   wideOnly : true, sort : (r) => r.formatName, text : (r) => r.isCompressed ? 'Compressed' : r.formatName + (r.typeName === 'UnsignedByte' ? '' : ' ' + r.typeName) },
                { key : 'users',  header : 'Users',     width : 60,   right : true, sort : (r) => r.userNodeCount, text : (r) => Na__SiChartCore__Count(r.userNodeCount) },
                { key : 'mem',    header : 'MB',        width : 64,   right : true, sort : (r) => r.bytesEst, text : (r) => Na__SiChartCore__Mb(r.bytesEst, false) }
            ],
            flags   : (r) => [r.duplicateOfId >= 0 ? ['Duplicate', true] : null, !r.hasMipmaps && !r.isCubeOrPmrem && !r.isRenderTarget ? ['No mips', true] : null,
                              r.isRenderTarget ? ['Render target', false] : null, r.isCubeOrPmrem ? ['Environment', false] : null].filter(Boolean)
        },
        geometries : {
            label   : 'Geometries',
            rowsOf  : (s) => s.Geometries,
            idOf    : (r) => r.geometryId,
            usersOf : (s, r) => r.userNodeIndices,
            defaultSort : 'mem',
            columns : [
                { key : 'name',   header : 'Name',      width : null, sort : (r) => (r.name || '').toLowerCase() },
                { key : 'tris',   header : 'Tris',      width : 70,   right : true, sort : (r) => r.triangles, text : (r) => Na__SiChartCore__Count(r.triangles) },
                { key : 'verts',  header : 'Verts',     width : 70,   right : true, wideOnly : true, sort : (r) => r.vertices, text : (r) => Na__SiChartCore__Count(r.vertices) },
                { key : 'users',  header : 'Users',     width : 60,   right : true, sort : (r) => r.userNodeCount, text : (r) => Na__SiChartCore__Count(r.userNodeCount) },
                { key : 'mem',    header : 'MB',        width : 64,   right : true, sort : (r) => r.bytes, text : (r) => Na__SiChartCore__Mb(r.bytes, false) }
            ],
            flags   : (r) => [r.duplicateOfId >= 0 ? ['Duplicate', true] : null, !r.isIndexed && !r.isInstanced ? ['Not indexed', false] : null,
                              r.isInstanced ? ['Instanced', false] : null].filter(Boolean)
        }
    };
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Mounted View
    // ------------------------------------------------------------
    const Na__SiViewResources__State = {
        ctx      : null,
        root     : null,
        parts    : {},
        snapshot : null,
        shown    : 0,                                                            // <-- Rows drawn in the current table
        sorted   : [],                                                           // <-- The current table's rows, sorted
        selected : null,                                                         // <-- 'tab:id' of the pressed row
        open     : new Set(),                                                    // <-- Material looks opened to their copies (by first material id)
        byKey    : new Map(),                                                    // <-- 'tab:id' to the row drawn under it
        looks    : null, looksOf : null,                                         // <-- The looks of the current snapshot, made once
        visible  : false,
        dirty    : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An Option With Its Default
    // ------------------------------------------------------------
    function Na__SiViewResources__Option(key, fallback) {
        const ctx = Na__SiViewResources__State.ctx;
        const value = ctx && ctx.options ? ctx.options.get(key) : undefined;
        return value === undefined || value === null || value === '' ? fallback : value;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Current Tab and Sort ({ key, up })
    // ------------------------------------------------------------
    function Na__SiViewResources__Tab() {
        const tab = Na__SiViewResources__Option('resources.tab', 'materials');
        return Na__SiViewResources__Tables[tab] ? tab : 'materials';
    }
    function Na__SiViewResources__Sort(tab) {
        const saved = Na__SiViewResources__Option('resources.sort', null);
        const table = Na__SiViewResources__Tables[tab];
        if (saved && saved.tab === tab && table.columns.some((c) => c.key === saved.key && c.sort)) return saved;
        return { tab, key : table.defaultSort, up : false };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Row for Each Distinct Material Look (F14)
    // ------------------------------------------------------------
    // A look is the first material with its duplicateKey; its row carries the sums of
    // every copy (users, triangles, segments, textures) and the copies' ids.
    // ------------------------------------------------------------
    function Na__SiViewResources__Looks(snapshot) {
        const state = Na__SiViewResources__State;
        if (state.looksOf === snapshot && state.looks) return state.looks;
        const byFirst = new Map();
        for (const material of snapshot.Materials) {
            const first = material.duplicateOfId >= 0 ? material.duplicateOfId : material.materialId;
            let look = byFirst.get(first);
            if (!look) {
                const head = snapshot.Materials[first];
                look = Object.assign({}, head, { copies : [], userNodeIndices : [], userNodeCount : 0, meshTrianglesUsing : 0, lineSegmentsUsing : 0, textureIds : [], isLook : true });
                byFirst.set(first, look);
            }
            look.copies.push(material.materialId);
            for (const i of material.userNodeIndices) look.userNodeIndices.push(i);
            look.userNodeCount      += material.userNodeCount;
            look.meshTrianglesUsing += material.meshTrianglesUsing;
            look.lineSegmentsUsing  += material.lineSegmentsUsing;
            for (const t of material.textureIds) if (!look.textureIds.includes(t)) look.textureIds.push(t);
            if (material.visible) look.visible = true;
        }
        state.looks = [...byFirst.values()];
        state.looksOf = snapshot;
        return state.looks;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cut Every Drawn Name to Its Cell (all reads first, then all writes)
    // ------------------------------------------------------------
    function Na__SiViewResources__FitNames(trs) {
        const state = Na__SiViewResources__State;
        if (!trs.length || !state.visible) return;
        const doc = state.root.ownerDocument;
        const first = trs[0].querySelector('.na-si-view-resources__name-text');
        if (!first) return;
        const style = doc.defaultView.getComputedStyle(first);
        const font  = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
        const mode  = Na__SiViewResources__Option('names', 'readable');
        const jobs  = [];
        for (const tr of trs) {
            const text = tr.querySelector('.na-si-view-resources__name-text');
            const wrap = text ? text.parentElement : null;
            if (!wrap || !text.dataset.saved) continue;
            let others = 0;
            const context = wrap.querySelector('.na-si-view-resources__context');
            if (context) context.hidden = false;                                 // <-- Measured whole each time; it gives way again below if it must
            for (const child of wrap.children) if (child !== text && child !== context) others += child.offsetWidth + 6;
            jobs.push([text, wrap.clientWidth - others - 2]);
        }
        for (const [text, room] of jobs) {
            const saved = text.dataset.saved;
            const read = text.dataset.read === 'name' && mode !== 'saved' ? Na__SiName__Read(saved, '')
                       : text.dataset.read === 'name' ? { parts : [saved], context : '' }
                       : { parts : saved.split(' · '), context : '' };
            const context = text.parentElement.querySelector('.na-si-view-resources__context');
            const contextPx = context ? context.scrollWidth + 6 : 0;
            let html = Na__SiName__Html(read, { doc, font, widthPx : Math.max(24, room - contextPx) });
            if (context) {
                context.hidden = html !== Na__SiName__Html(read, null);          // <-- D11's fit: the context gives way whole before the name is cut
                if (context.hidden) html = Na__SiName__Html(read, { doc, font, widthPx : Math.max(24, room) });
            }
            text.innerHTML = html;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Swatch: the Material's Colour, or a Texture's Thumbnail
    // ------------------------------------------------------------
    function Na__SiViewResources__Swatch(doc, tab, row, snapshot) {
        const holder = Na__SiChartCore__El(doc, 'span', 'na-si-view-resources__swatch');
        let texture = null;
        if (tab === 'textures') texture = Na__SiSnap__TextureAt(snapshot, row.textureId);
        else if (tab === 'materials' && row.textureIds.length) texture = Na__SiSnap__TextureAt(snapshot, row.textureIds[0]);
        const image = texture && texture.image;
        const drawable = image && (image.width > 0) && (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap || image.tagName === 'IMG' || image.tagName === 'CANVAS' || (image.close && image.width));
        if (drawable) {
            try {
                const px = Na__SiViewResources__Tunables.ThumbPx;
                const canvas = doc.createElement('canvas');
                canvas.width = px; canvas.height = px;
                canvas.className = 'na-si-view-resources__swatch';
                canvas.getContext('2d').drawImage(image, 0, 0, px, px);
                return canvas;
            } catch (error) { /* a tainted or closed image: fall back to the colour */ }
        }
        if (tab === 'materials' && row.colourHex) holder.style.background = row.colourHex;
        return holder;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Paint
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Draw the Sub-tabs and the Current Table
    // ------------------------------------------------------------
    function Na__SiViewResources__Paint() {
        const state = Na__SiViewResources__State;
        if (!state.root) return;
        if (!state.visible) { state.dirty = true; return; }
        state.dirty = false;
        const snapshot = state.snapshot;
        const p = state.parts;
        const doc = state.root.ownerDocument;
        if (!snapshot) { p.empty.hidden = false; p.tableWrap.hidden = true; return; }
        p.empty.hidden = true; p.tableWrap.hidden = false;

        const tab = Na__SiViewResources__Tab();
        const table = Na__SiViewResources__Tables[tab];

        // Sub-tabs with their counts
        p.pills.textContent = '';
        for (const key of Object.keys(Na__SiViewResources__Tables)) {
            const t = Na__SiViewResources__Tables[key];
            const pill = Na__SiChartCore__El(doc, 'button', 'na-si-view__pill' + (key === tab ? ' is-active' : ''), t.label);
            pill.type = 'button';
            pill.setAttribute('aria-pressed', key === tab ? 'true' : 'false');
            pill.appendChild(Na__SiChartCore__El(doc, 'small', '', Na__SiChartCore__Count(t.countOf ? t.countOf(snapshot) : t.rowsOf(snapshot).length)));
            pill.addEventListener('click', () => state.ctx.options.set('resources.tab', key));
            p.pills.appendChild(pill);
        }
        p.pills.appendChild(p.info);                                             // <-- F28: the help in the (i) tip, never a standing note

        // Materials: one line over the table says the rows are kinds (design 3.5, D8)
        const kinds = tab === 'materials' ? Na__SiViewResources__Looks(snapshot).length : 0;
        p.kinds.hidden = !(tab === 'materials' && kinds < snapshot.Materials.length);
        p.kinds.textContent = p.kinds.hidden ? '' : Na__SiChartCore__Count(kinds) + (kinds === 1 ? ' kind' : ' kinds') + ', copies grouped';

        // Sort
        const sort = Na__SiViewResources__Sort(tab);
        const column = table.columns.find((c) => c.key === sort.key) || table.columns.find((c) => c.sort);
        const rows = table.rowsOf(snapshot).slice();
        const keyed = rows.map((r) => ({ r, k : column.sort(r, snapshot) }));
        keyed.sort((a, b) => {
            const d = typeof a.k === 'string' ? a.k.localeCompare(b.k) : a.k - b.k;
            return sort.up ? d : -d;
        });
        // A Duplicate flag shows only when it marks fewer than 1 row in 10 (design 3.5): otherwise it is noise
        const flagged = rows.filter((r) => !r.isLook && r.duplicateOfId >= 0).length;
        state.showDuplicate = flagged * 10 < rows.length;
        state.sorted = [];
        for (const x of keyed) {
            state.sorted.push(x.r);
            if (x.r.isLook && x.r.copies.length > 1 && state.open.has(x.r.materialId)) {
                for (const id of x.r.copies) state.sorted.push(Object.assign({ isCopy : true }, snapshot.Materials[id]));
            }
        }
        state.shown = 0;
        state.byKey.clear();

        // Head
        p.colgroup.textContent = ''; p.head.textContent = ''; p.body.textContent = '';
        const headRow = doc.createElement('tr');
        const columns = Na__SiViewResources__Columns(table);
        for (const col of columns) {
            const c = doc.createElement('col');
            if (col.width) c.style.width = col.width + 'px';
            p.colgroup.appendChild(c);
            const th = Na__SiChartCore__El(doc, 'th', col.right ? 'r' : '', col.header);
            if (col.sort) {
                if (col.key === column.key) th.classList.add('is-sorted');
                if (col.key === column.key && sort.up) th.classList.add('is-up');
                th.addEventListener('click', () => {
                    const same = col.key === column.key;
                    state.ctx.options.set('resources.sort', { tab, key : col.key, up : same ? !sort.up : col.key === 'name' });
                });
                th.setAttribute('aria-sort', col.key === column.key ? (sort.up ? 'ascending' : 'descending') : 'none');
            }
            headRow.appendChild(th);
        }
        p.head.appendChild(headRow);
        Na__SiViewResources__FitColumns(columns);
        Na__SiViewResources__MoreRows();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Columns Shown Here (docked: the wide-only ones dropped, the rest narrower)
    // ------------------------------------------------------------
    function Na__SiViewResources__Columns(table) {
        const ctx = Na__SiViewResources__State.ctx;
        const wrap = Na__SiViewResources__State.parts.tableWrap;
        const narrow = !!wrap && wrap.clientWidth > 0 && wrap.clientWidth < Na__SiViewResources__Tunables.NarrowTablePx;
        const docked = !(ctx && ctx.inWindow && ctx.inWindow()) || narrow;      // <-- Docked, or a narrow middle in the window
        Na__SiViewResources__State.narrow = docked;
        if (!docked) return table.columns;
        return table.columns.filter((col) => !col.wideOnly).map((col) => col.key === 'swatch' ? Object.assign({}, col, { width : 30 }) : col);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Each Figure Column as Wide as Its Widest Text (design 3.5: a number is never cut)
    // ------------------------------------------------------------
    // Measured in the cells' own font over every row of the table (each distinct text once),
    // and the header with its tracking and sort arrow; the name column takes what is left.
    // ------------------------------------------------------------
    function Na__SiViewResources__FitColumns(columns) {
        const state = Na__SiViewResources__State;
        const p = state.parts;
        const doc = state.root.ownerDocument;
        const view = doc.defaultView;
        const th = p.head.querySelector('th');
        if (!th || !view) return;
        const thStyle = view.getComputedStyle(th);
        const pad = (parseFloat(thStyle.paddingLeft) || 0) + (parseFloat(thStyle.paddingRight) || 0);
        const family = view.getComputedStyle(p.body.parentElement).fontFamily;
        const canvas = state.measure && state.measure.ownerDocument === doc ? state.measure : (state.measure = doc.createElement('canvas'));   // <-- One per window: a closed window's canvas measures 0
        const pen = canvas.getContext('2d');
        const widthOf = (font, text) => { pen.font = font; return pen.measureText(text).width; };
        const cols = [...p.colgroup.children];
        const ths  = [...p.head.querySelectorAll('th')];
        const headNeed = (cell, col) => {                                        // <-- N2: in the head's own font, tracking and sort mark
            const s = view.getComputedStyle(cell);
            const font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily;
            const track = parseFloat(s.letterSpacing) || 0;
            const text = col.header.toUpperCase();
            let need = widthOf(font, text) + text.length * track;
            if (cell.classList.contains('is-sorted')) need += widthOf(font, ' \u25BE') + 2 * track + Na__SiViewResources__Tunables.SortMarkSlackPx;
            return need + (parseFloat(s.paddingLeft) || 0) + (parseFloat(s.paddingRight) || 0) + 1;
        };
        columns.forEach((col, i) => {
            if (!col.width || !col.text || !cols[i]) return;
            let need = 0;
            const seen = new Set();
            for (const row of state.sorted) {
                const text = col.text(row, state.snapshot);
                if (seen.has(text)) continue;
                seen.add(text);
                need = Math.max(need, widthOf('400 12px ' + family, text));
            }
            const head = ths[i] ? headNeed(ths[i], col) : 0;
            cols[i].style.width = Math.ceil(Math.max(Na__SiViewResources__Tunables.MinNumberPx, need + pad + 3, head)) + 'px';
        });
        Na__SiViewResources__FitHeads();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Widen a Figure Column Whose Head Is Cut, Measured in the Page (N2)
    // ------------------------------------------------------------
    // Reads 0 over while the table is hidden: run again on show and on a width change.
    // ------------------------------------------------------------
    function Na__SiViewResources__FitHeads() {
        const p = Na__SiViewResources__State.parts;
        if (!p.head || !p.colgroup) return;
        const cols = [...p.colgroup.children];
        [...p.head.querySelectorAll('th')].forEach((cell, i) => {
            if (!cols[i] || !cols[i].style.width || !cell.clientWidth) return;   // <-- The name column and a hidden table are left alone
            const over = cell.scrollWidth - cell.clientWidth;
            if (over > 0) cols[i].style.width = Math.ceil(parseFloat(cols[i].style.width) + over + 1) + 'px';
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Name for an Unnamed Texture, From Where It Is Used (design 3.5)
    // ------------------------------------------------------------
    // "<first material that uses it> · <the slot it fills>", with the first user's
    // category as context; an environment map reads "Environment light (PMREM)".
    // ------------------------------------------------------------
    const Na__SiViewResources__SlotWords = {
        map : 'colour', normalMap : 'normal', roughnessMap : 'roughness', metalnessMap : 'metalness', aoMap : 'ambient occlusion',
        emissiveMap : 'emissive', alphaMap : 'alpha', bumpMap : 'bump', displacementMap : 'displacement', lightMap : 'light map',
        envMap : 'reflection', specularMap : 'specular', clearcoatNormalMap : 'clearcoat normal', transmissionMap : 'transmission'
    };
    function Na__SiViewResources__TextureName(snapshot, row) {
        if (!row.materialIds.length) return { name : row.isCubeOrPmrem ? 'Environment light (PMREM)' : row.isRenderTarget ? 'Render target' : '[not used by a material]', context : '' };
        const material = snapshot.Materials[row.materialIds[0]];
        const object   = Na__SiSnap__MaterialAt(snapshot, material.materialId);
        const texture  = Na__SiSnap__TextureAt(snapshot, row.textureId);
        let slot = '';
        if (object && texture) for (const key in Na__SiViewResources__SlotWords) if (object[key] === texture) { slot = Na__SiViewResources__SlotWords[key]; break; }
        const materialName = (material.name || '[' + material.type + ']').replace(/^MAT\d+__/, '').replace(/__/g, ' ');
        const name = row.isCubeOrPmrem && slot === 'reflection' ? 'Environment light (PMREM)' : materialName + (slot ? ' · ' + slot : '');
        const firstUser = material.userNodeIndices.length ? snapshot.Nodes[material.userNodeIndices[0]] : null;
        const entry = firstUser ? snapshot.Groups.byCategory[firstUser.categoryKey || (firstUser.isAppObject ? '__AppObjects' : '__Uncategorised')] : null;
        const more = row.materialIds.length > 1 ? ', ' + row.materialIds.length + ' materials' : '';
        return { name, context : (entry ? entry.label.toLowerCase() : '') + more };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Name for an Unnamed Material or Geometry, From Its First User (F14, F17, design 3.5)
    // ------------------------------------------------------------
    // Material: "<category words> · default material" ("Furniture · default material"); a line material
    // reads "Linework material". Geometry: its first user's name (or that object's parent's), and
    // "76 users" as context.
    // ------------------------------------------------------------
    function Na__SiViewResources__UserName(snapshot, nodeIndex) {
        return Na__SiChartCore__UserName(snapshot, nodeIndex);
    }
    function Na__SiViewResources__MaterialName(snapshot, row) {
        return Na__SiChartCore__MaterialName(snapshot, row.materialId, row.isLook ? row : null);   // <-- V6: one reader, the Selection's too
    }
    function Na__SiViewResources__GeometryName(snapshot, row) {
        if (!row.userNodeIndices.length) return null;
        const name = Na__SiViewResources__UserName(snapshot, row.userNodeIndices[0]);
        if (!name) return null;
        return { name, context : Na__SiChartCore__Count(row.userNodeCount) + (row.userNodeCount === 1 ? ' user' : ' users'), read : 'name' };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Draw the Next Page of Rows
    // ------------------------------------------------------------
    function Na__SiViewResources__MoreRows() {
        const state = Na__SiViewResources__State;
        const snapshot = state.snapshot;
        const p = state.parts;
        const doc = state.root.ownerDocument;
        const tab = Na__SiViewResources__Tab();
        const table = Na__SiViewResources__Tables[tab];
        const end = Math.min(state.sorted.length, state.shown + Na__SiViewResources__Tunables.PageRows);
        const fragment = doc.createDocumentFragment();
        const columns = Na__SiViewResources__Columns(table);
        for (let i = state.shown; i < end; i++) {
            const row = state.sorted[i];
            const tr = doc.createElement('tr');
            const rowKey = tab + ':' + table.idOf(row) + (row.isCopy ? ':copy' : '');
            tr.dataset.key = rowKey;
            state.byKey.set(rowKey, row);
            if (row.isCopy) tr.classList.add('is-copy');
            if (rowKey === state.selected) tr.classList.add('is-selected');
            for (const col of columns) {
                const td = Na__SiChartCore__El(doc, 'td', col.right ? 'r' : '');
                if (col.key === 'swatch') td.appendChild(Na__SiViewResources__Swatch(doc, tab, row, snapshot));
                else if (col.key === 'name') {
                    const wrap = Na__SiChartCore__El(doc, 'div', 'na-si-view-resources__name');
                    let told = null;
                    if (!row.name && tab === 'textures') told = Object.assign({ read : 'told' }, Na__SiViewResources__TextureName(snapshot, row));
                    else if (tab === 'materials' && (!row.name || row.name === 'Default')) told = Na__SiViewResources__MaterialName(snapshot, row);
                    else if (tab === 'geometries' && !row.name) told = Na__SiViewResources__GeometryName(snapshot, row);
                    const name = told ? told.name : row.name || (tab === 'materials' ? '[' + row.type + ']' : '[unnamed geometry]');
                    const text = Na__SiChartCore__El(doc, 'span', 'na-si-view-resources__name-text' + (row.name || told ? '' : ' is-faint'), name);
                    if (row.name || told) { text.dataset.saved = name; text.dataset.read = told ? told.read : 'name'; }
                    wrap.title = (told && told.context ? name + ' (' + told.context + ')' : name) + (row.name && told ? '\nSaved as ' + row.name : '') + (tab === 'materials' ? '\n' + row.type : '');
                    wrap.appendChild(text);
                    if (row.isLook && row.copies.length > 1) {
                        const opened = state.open.has(row.materialId);
                        const chip = Na__SiChartCore__El(doc, 'button', 'na-si-view-resources__copies' + (opened ? ' is-open' : ''), 'x ' + Na__SiChartCore__Count(row.copies.length) + (state.ctx && state.ctx.inWindow && state.ctx.inWindow() ? ' copies' : ''));   // <-- Docked: "x 6", the name needs the room
                        chip.type = 'button';
                        chip.dataset.look = String(row.materialId);
                        chip.title = (opened ? 'Close' : 'Open') + ': ' + row.copies.length + ' materials look the same';
                        wrap.appendChild(chip);
                    }
                    if (told && told.context) wrap.appendChild(Na__SiChartCore__El(doc, 'span', 'na-si-view-resources__context', told.context));
                    for (const [word, problem] of table.flags(row)) if (word !== 'Duplicate' || state.showDuplicate) wrap.appendChild(Na__SiChartCore__El(doc, 'span', 'na-si-view__flag' + (problem ? ' is-problem' : ''), word));
                    td.appendChild(wrap);
                } else {
                    const value = col.sort ? col.sort(row, snapshot) : null;
                    td.textContent = value === 0 && col.key === 'mem' ? '\u2013' : col.text(row, snapshot);   // <-- No textures: a dash, not 0
                    if (value === 0) td.classList.add('is-zero');
                }
                tr.appendChild(td);
            }
            fragment.appendChild(tr);
        }
        const drawn = [...fragment.children];
        p.body.appendChild(fragment);
        Na__SiViewResources__FitNames(drawn);
        state.shown = end;
        const left = state.sorted.length - end;
        p.more.hidden = left <= 0 && state.sorted.length <= Na__SiViewResources__Tunables.PageRows;
        p.moreText.textContent = 'Showing ' + Na__SiChartCore__Count(end) + ' of ' + Na__SiChartCore__Count(state.sorted.length);
        p.moreButton.hidden = left <= 0;
        p.moreButton.textContent = 'Show ' + Math.min(left, Na__SiViewResources__Tunables.PageRows) + ' more';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Row Was Pressed: Select Every Object That Uses It
    // ------------------------------------------------------------
    function Na__SiViewResources__OnRow(event) {
        const state = Na__SiViewResources__State;
        const chip = event.target && event.target.closest ? event.target.closest('.na-si-view-resources__copies') : null;
        if (chip) {                                                              // <-- "x N copies" opens and closes the look
            const id = Number(chip.dataset.look);
            if (state.open.has(id)) state.open.delete(id); else state.open.add(id);
            Na__SiViewResources__Paint();
            return;
        }
        const tr = event.target && event.target.closest ? event.target.closest('tr') : null;
        if (!tr || !tr.dataset.key || !state.snapshot) return;
        const tab = tr.dataset.key.split(':')[0];
        const table = Na__SiViewResources__Tables[tab];
        const row = state.byKey.get(tr.dataset.key);
        if (!row) return;
        state.selected = tr.dataset.key;
        for (const other of state.parts.body.querySelectorAll('tr.is-selected')) other.classList.remove('is-selected');
        tr.classList.add('is-selected');
        const users = table.usersOf(state.snapshot, row).map((i) => state.snapshot.Nodes[i].uuid);
        state.ctx.selection.set(users, 'view');
        state.ctx.say(Na__SiChartCore__Count(users.length) + (users.length === 1 ? ' object uses ' : ' objects use ') + (row.name || 'it'));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | View Lifecycle
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Watch the Table's Width in the Window It Is In
    // ------------------------------------------------------------
    // An observer belongs to one window: made again on Pop Out and Dock (onMove).
    // ------------------------------------------------------------
    function Na__SiViewResources__Watch() {
        const state = Na__SiViewResources__State;
        const p = state.parts;
        if (state.sizer) { state.sizer.disconnect(); state.sizer = null; }
        if (!p.tableWrap) return;
        const view = p.tableWrap.ownerDocument.defaultView;
        let lastWidth = 0;
        state.sizer = view && view.ResizeObserver ? new view.ResizeObserver(() => {
            const w = p.tableWrap.clientWidth;
            if (!w || w === lastWidth || !state.visible) return;
            lastWidth = w;
            Na__SiViewResources__FitHeads();                                     // <-- N2: a head checked in the page once it has a width
            const narrow = w < Na__SiViewResources__Tunables.NarrowTablePx || !(state.ctx && state.ctx.inWindow && state.ctx.inWindow());
            if (narrow !== state.narrow) Na__SiViewResources__Paint();
            else Na__SiViewResources__FitNames([...p.body.children]);
        }) : null;
        if (state.sizer) state.sizer.observe(p.tableWrap);
    }
    // ------------------------------------------------------------


    // FUNCTION | Mount
    // ------------------------------------------------------------
    function Na__SiViewResources__Mount(container, ctx) {
        const state = Na__SiViewResources__State;
        const doc = container.ownerDocument;
        const El = (tag, cls, text) => Na__SiChartCore__El(doc, tag, cls, text);
        state.ctx = ctx;
        state.root = El('div', 'na-si-view na-si-view-resources');
        container.appendChild(state.root);
        const p = state.parts = {};
        p.pills = El('div', 'na-si-view__pills');
        p.pills.setAttribute('role', 'group');
        p.pills.setAttribute('aria-label', 'Resource kind');
        p.empty = El('div', 'na-si-view__empty', 'Reading the scene…');
        p.tableWrap = El('div', 'na-si-view-resources__wrap');
        const table = El('table', 'na-si-view-resources__table');
        p.colgroup = El('colgroup'); p.head = El('thead'); p.body = El('tbody');
        table.append(p.colgroup, p.head, p.body);
        p.more = El('div', 'na-si-view-resources__more');
        p.moreText = El('span');
        p.moreButton = El('button', 'na-si-view__btn');
        p.moreButton.type = 'button';
        p.moreButton.addEventListener('click', () => Na__SiViewResources__MoreRows());
        p.more.append(p.moreText, p.moreButton);
        p.tableWrap.append(table, p.more);
        p.info = El('span', 'na-si-view__info na-si-view-resources__info');    // <-- F28: Adam, 26-Nov-2026: help in (i) tips, never a standing note
        p.info.innerHTML = Na__SiIcon__Get('Info', 13);
        p.info.tabIndex = 0;
        p.info.setAttribute('role', 'img');
        p.info.setAttribute('aria-label', 'About these tables');
        p.info.title = 'Texture memory is an estimate from size and format (x 4/3 with mipmaps).\nDuplicate: the same size, format and name.\nMaterials that look the same are one row: x N copies opens it.';
        p.kinds = El('div', 'na-si-view-resources__kinds');
        p.kinds.hidden = true;
        state.root.append(p.pills, p.kinds, p.empty, p.tableWrap);
        p.body.addEventListener('click', Na__SiViewResources__OnRow);
        Na__SiViewResources__Watch();                                            // <-- A width change: the columns may change (narrow or not), else the names are cut again
        state.visible = true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Update: a New Snapshot
    // ------------------------------------------------------------
    function Na__SiViewResources__Update(snapshot, ctx) {
        const state = Na__SiViewResources__State;
        if (ctx) state.ctx = ctx;
        state.snapshot = snapshot || null;
        Na__SiViewResources__Paint();
    }
    // ------------------------------------------------------------


    // FUNCTION | Unmount
    // ------------------------------------------------------------
    function Na__SiViewResources__Unmount() {
        const state = Na__SiViewResources__State;
        if (state.parts.body) state.parts.body.removeEventListener('click', Na__SiViewResources__OnRow);
        if (state.sizer) { state.sizer.disconnect(); state.sizer = null; }
        if (state.root) state.root.remove();
        state.root = null; state.ctx = null; state.parts = {}; state.snapshot = null; state.sorted = []; state.shown = 0; state.visible = false;
        state.byKey.clear(); state.looks = null; state.looksOf = null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Registration
// -----------------------------------------------------------------------------

    // REGISTRATION | The Resources View
    // ------------------------------------------------------------
    Na__SiViews__Register({
        id          : 'resources',
        title       : 'Resources',
        icon        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l8 4.5-8 4.5-8-4.5z"/><path d="M4 12l8 4.5 8-4.5M4 16.5l8 4.5 8-4.5"/></svg>',
        order       : 40,
        wantsLive   : false,
        mount       : Na__SiViewResources__Mount,
        update      : Na__SiViewResources__Update,
        onOptions   : (key) => { if (key === 'resources.tab' || key === 'resources.sort' || key === 'names') Na__SiViewResources__Paint(); },
        show        : () => { const s = Na__SiViewResources__State; s.visible = true; if (s.dirty) Na__SiViewResources__Paint(); else Na__SiViewResources__FitHeads(); },   // <-- N2: painted while hidden, its heads are checked now
        hide        : () => { Na__SiViewResources__State.visible = false; },
        onMove      : () => { const s = Na__SiViewResources__State; Na__SiViewResources__Watch(); if (s.visible) Na__SiViewResources__Paint(); else s.dirty = true; },   // <-- Docked and window columns differ; the observer follows the window
        unmount     : Na__SiViewResources__Unmount
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
