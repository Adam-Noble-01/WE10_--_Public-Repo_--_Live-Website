// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - SELECTION PANE
// =============================================================================
//
// FILE       : Na__SceneInspector__DetailsPane__.js
// NAMESPACE  : Na__SiDetails
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : "What is this thing, what does it cost, and what can I do with
//              it?" Everything about the selected object, and its actions
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - ONE OBJECT: its name, the path to it as a breadcrumb (a press on a part
//   selects that ancestor), the facts (type, model group, storey, role,
//   instances, library asset, visibility), its figures on its own and with
//   everything under it with the share of the scene, its box W x D x H and
//   centre in mm, its materials with swatches, then the actions: Frame,
//   Isolate, Hide or Show, Select parent, Copy path. "More" unfolds its
//   transform and userData.
// - SEVERAL OBJECTS: how many, their figures summed, and the same actions on
//   all of them.
// - NOTHING: a line saying how to choose something.
// - Repainted only when the selection or the snapshot changes; it costs
//   nothing in between.
//
// INTEGRATION:
// - Built by Na__SceneInspector__Shell__.js into its Selection slot (the
//   window's right pane; a fold under the tree when docked).
// - Authoring only.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.14)
// - Initial build.
// - With nothing selected, one column of the scene's figures (D3w).
// - Asset and Asset size from the names module's read (T6).
// - Materials are named as Resources names them: a saved name is read, and
//   an unnamed or "Default" one goes to Na__SiChartCore__MaterialName (V6).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Icons
    // ------------------------------------------------------------
    import { Na__SiIcon__Get, Na__SiIcon__ForFamily } from './Na__SceneInspector__Icons__.js';
    import { Na__SiName__Read, Na__SiName__Html, Na__SiName__Text, Na__SiName__Fit, Na__SiName__Unnamed, Na__SiName__RoleRead, Na__SiName__LiveRootRead } from './Na__SceneInspector__Names__.js';
    import { Na__SiSeam__PhaseLabel, Na__SiSeam__PhaseRootUuid } from './Na__SceneInspector__AppSeams__.js';
    import * as Na__SiChartCore from './Na__SceneInspector__Chart__Core__.js';   // <-- One reader for a category's words (V4) and a material's name (V6)
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Figures Table's Rows
    // ------------------------------------------------------------
    const Na__SiDetails__ROWS = [
        ['meshTriangles', 'Triangles',     'count'],
        ['lineSegments',  'Line segments', 'count'],
        ['drawCalls',     'Draw calls',    'count'],
        ['materials',     'Materials',     'count'],
        ['memoryBytes',   'Memory',        'bytes']
    ];
    const Na__SiDetails__MATERIALS_MAX = 400;                          // <-- Unique materials gathered (grouped by name after)
    const Na__SiDetails__MATERIALS_SHOWN = 5;                          // <-- Rows shown before More
    const Na__SiDetails__USERDATA_MAX_CHARS = 4000;
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Pane
    // ------------------------------------------------------------
    const Na__SiDetails__State = {
        ctx     : null,
        root    : null,
        moreOpen: false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Make an Element with Optional Class and Text
    // ------------------------------------------------------------
    function Na__SiDetails__El(tag, className, text) {
        return Na__SiDetails__State.ctx.el(tag, className, text);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Button with an Icon and a Word
    // ------------------------------------------------------------
    function Na__SiDetails__Button(icon, words, title, onPress) {
        const button = Na__SiDetails__El('button', 'na-si-details__action');
        button.type = 'button';
        button.title = title;
        button.innerHTML = Na__SiIcon__Get(icon, 16);
        button.appendChild(Na__SiDetails__El('span', null, words));
        button.addEventListener('click', onPress);
        return button;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Heading for a Section
    // ------------------------------------------------------------
    function Na__SiDetails__Heading(words) {
        return Na__SiDetails__El('h4', 'na-si-details__heading', words);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Name and Value Row in the Facts List
    // ------------------------------------------------------------
    function Na__SiDetails__Fact(list, key, value) {
        if (value === null || value === undefined || value === '') return;
        list.appendChild(Na__SiDetails__El('dt', 'na-si-details__key', key));
        list.appendChild(Na__SiDetails__El('dd', 'na-si-details__value', String(value)));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a Figure
    // ------------------------------------------------------------
    function Na__SiDetails__Format(kind, value) {
        const f = Na__SiDetails__State.ctx.format;
        return kind === 'bytes' ? f.bytes(value || 0) : f.count(value || 0);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Node's Shown Name
    // ------------------------------------------------------------
    function Na__SiDetails__NameOf(node) {
        return node.name || ('(' + (node.type || 'unnamed') + ')');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Node's Readable Name (or as saved, by the Names option)
    // ------------------------------------------------------------
    function Na__SiDetails__ReadOf(node) {
        const ctx = Na__SiDetails__State.ctx;
        const saved = (ctx.options.get('names') || 'readable') === 'saved';
        const role  = saved ? null : Na__SiName__RoleRead(ctx.link.object(node.id));   // <-- A model root reads as its role, named or not (V1)
        if (role) return role;
        if (!node.name && !saved) { const live = Na__SiName__LiveRootRead(node.id); if (live) return live; }   // <-- As the tree reads it (V2)
        if (!node.name && !saved) return Na__SiName__Unnamed(node.type);       // <-- "Scene"; "(no name)" with its type, as the tree reads it
        if (!node.name || saved) return { parts : [Na__SiDetails__NameOf(node)], context : '' };
        const category = node.category ? Na__SiName__Read(node.category, '') : null;
        return Na__SiName__Read(node.name, node.depth > 3 && category ? category.parts[category.parts.length - 1] : '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Chain from the Scene Down to a Node
    // ------------------------------------------------------------
    function Na__SiDetails__Chain(index, node) {
        const chain = [];
        let current = node;
        while (current) {
            chain.unshift(current);
            current = current.parentId ? index.nodes.get(current.parentId) : null;
        }
        return chain;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Copy Text Through the Panel's Own Window
    // ------------------------------------------------------------
    function Na__SiDetails__Copy(text) {
        const ctx = Na__SiDetails__State.ctx;
        const win = ctx.win || window;
        const done = () => ctx.say('Copied the path');
        const fail = () => ctx.say('The browser refused to copy', true);
        try {
            if (win.navigator && win.navigator.clipboard && win.navigator.clipboard.writeText) {
                win.navigator.clipboard.writeText(text).then(done, fail);
                return;
            }
        } catch (error) { /* falls through to the old way */ }
        const area = ctx.el('textarea');
        area.value = text;
        ctx.doc.body.appendChild(area);
        area.select();
        try { ctx.doc.execCommand('copy'); done(); } catch (error) { fail(); }
        area.remove();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Category in Words, as Every View Reads It ("Main building model · Furniture, first floor")
    // ------------------------------------------------------------
    function Na__SiDetails__CategoryText(node) {
        if (!node.category) return node.categoryLabel;
        const snap  = Na__SiDetails__State.ctx.getSnapshot ? Na__SiDetails__State.ctx.getSnapshot() : null;
        const entry = snap && snap.Groups && snap.Groups.byCategory ? snap.Groups.byCategory[node.category] : null;
        const label = entry ? entry.label : node.categoryLabel;
        if (!snap || !label || typeof Na__SiChartCore.Na__SiChartCore__CategoryWords !== 'function') return label;
        const read = Na__SiChartCore.Na__SiChartCore__CategoryWords(snap, label);
        return read.words + (read.storey ? ', ' + read.storey : '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Material With No Name, Named as Resources Names It (V6)
    // ------------------------------------------------------------
    // Resources' own reader when Chart Core offers it; else the same rule: a
    // line material is "Linework material", an app object's is named from
    // that object, any other is "<its first user's category> · default material".
    // ------------------------------------------------------------
    function Na__SiDetails__MaterialNameOf(m) {
        if (m.name && m.name !== 'Default') return Na__SiName__Text(Na__SiName__Read(m.name, '')) || m.name;   // <-- "Default" is no name: Resources asks Chart Core for it too   // <-- Read as Resources reads it ("MAT101 · Glass · Clear default"), never as saved (V6)
        const snap = Na__SiDetails__State.ctx.getSnapshot ? Na__SiDetails__State.ctx.getSnapshot() : null;
        if (snap && Number.isInteger(m.id) && typeof Na__SiChartCore.Na__SiChartCore__MaterialName === 'function') {   // <-- Material 0 is a real id
            const told = Na__SiChartCore.Na__SiChartCore__MaterialName(snap, m.id);
            if (told) return typeof told === 'string' ? told : told.name;
        }
        if (/Line/i.test(m.type || '')) return 'Linework material';
        const user = m.user;
        if (user && user.isAppObject && !user.category && user.name) {
            const parts = Na__SiName__Read(user.name, '').parts.filter(Boolean);
            if (parts.length) { const words = parts.join(' · '); return /material$/i.test(words) ? words : words + ' material'; }
        }
        if (user && user.category) {
            const where = Na__SiDetails__CategoryText(user);
            if (where) return where.split(', ')[0] + ' · default material';
        }
        return 'Unnamed material';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Unique Materials Under a Set of Nodes (the first few)
    // ------------------------------------------------------------
    function Na__SiDetails__MaterialsUnder(index, ids) {
        const seen = new Map();
        const stack = ids.slice();
        let guard = 0;
        while (stack.length && seen.size < Na__SiDetails__MATERIALS_MAX && guard < 200000) {
            guard++;
            const node = index.nodes.get(stack.pop());
            if (!node) continue;
            node.materialIds.forEach((id) => {
                if (!seen.has(id) && seen.size < Na__SiDetails__MATERIALS_MAX) seen.set(id, Object.assign({ id, user : node }, index.materials.get(id) || { name : '' }));   // <-- Its first user here names it when it has no name
            });
            node.childIds.forEach((c) => stack.push(c));
        }
        return Array.from(seen.values());
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Painting
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Scene's Figures, One Column (Nothing Selected)
    // ------------------------------------------------------------
    function Na__SiDetails__SceneTable(totals) {
        const table = Na__SiDetails__El('table', 'na-si-details__figures na-si-details__figures--scene');
        Na__SiDetails__ROWS.forEach(([key, words, kind]) => {
            const value = totals[key] || 0;
            const row = Na__SiDetails__El('tr');
            row.appendChild(Na__SiDetails__El('th', null, words));
            row.appendChild(Na__SiDetails__El('td', value ? null : 'is-zero', Na__SiDetails__Format(kind, value)));
            table.appendChild(row);
        });
        return table;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Figures Table: Own, With Children, Share of the Scene
    // ------------------------------------------------------------
    function Na__SiDetails__FiguresTable(own, sub, totals, ownWord) {
        const table = Na__SiDetails__El('table', 'na-si-details__figures');
        const head  = Na__SiDetails__El('tr');
        ['', ownWord, 'With children', 'Share'].forEach((word) => head.appendChild(Na__SiDetails__El('th', null, word)));
        table.appendChild(head);
        Na__SiDetails__ROWS.forEach(([key, words, kind]) => {
            const ownValue = own ? own[key] || 0 : null;
            const subValue = sub[key] || 0;
            const total = totals ? totals[key] || 0 : 0;
            const share = total > 0 ? (100 * subValue / total) : 0;
            const row = Na__SiDetails__El('tr');
            row.appendChild(Na__SiDetails__El('th', null, words));
            row.appendChild(Na__SiDetails__El('td', own && !ownValue ? 'is-zero' : null, own ? Na__SiDetails__Format(kind, ownValue) : '–'));
            row.appendChild(Na__SiDetails__El('td', subValue ? null : 'is-zero', Na__SiDetails__Format(kind, subValue)));
            const cell = Na__SiDetails__El('td', 'na-si-details__share');
            const bar  = Na__SiDetails__El('i', 'na-si-details__share-bar');
            bar.style.width = Math.min(100, share).toFixed(1) + '%';
            cell.appendChild(bar);
            cell.appendChild(Na__SiDetails__El('span', null, Na__SiDetails__State.ctx.format.share ? Na__SiDetails__State.ctx.format.share(share / 100) : share.toFixed(1) + '%'));
            row.appendChild(cell);
            table.appendChild(row);
        });
        return table;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Materials with Swatches
    // ------------------------------------------------------------
    // Equal names are one row with a count ("Line material x 56"); a line
    // material with no name is named as one; the five most used show, the
    // rest fold under More.
    // ------------------------------------------------------------
    function Na__SiDetails__MaterialsList(list) {
        const groups = new Map();
        list.forEach((m) => {
            const name   = Na__SiDetails__MaterialNameOf(m);
            const key    = name + ' | ' + (m.colourHex || '');
            const group  = groups.get(key) || { name, colourHex : m.colourHex, types : new Set(), count : 0 };
            group.count++;
            if (m.type) group.types.add(m.type);
            groups.set(key, group);
        });
        const rows = Array.from(groups.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
        const row  = (g) => {
            const item = Na__SiDetails__El('li', 'na-si-details__material');
            const swatch = Na__SiDetails__El('i', 'na-si-details__swatch');
            if (g.colourHex) swatch.style.background = g.colourHex;
            else swatch.classList.add('is-unknown');
            item.appendChild(swatch);
            item.appendChild(Na__SiDetails__El('span', null, g.name));
            if (g.count > 1) item.appendChild(Na__SiDetails__El('span', 'na-si-details__material-count', 'x ' + g.count.toLocaleString('en-GB')));
            item.title = g.name + (g.types.size ? ' (' + Array.from(g.types).join(', ') + ')' : '') + (g.count > 1 ? ': ' + g.count + ' materials' : '');
            return item;
        };
        const wrap = Na__SiDetails__El('ul', 'na-si-details__materials');
        rows.slice(0, Na__SiDetails__MATERIALS_SHOWN).forEach((g) => wrap.appendChild(row(g)));
        if (rows.length <= Na__SiDetails__MATERIALS_SHOWN) return wrap;
        const box  = Na__SiDetails__El('div', 'na-si-details__materials-box');
        box.appendChild(wrap);
        const more = Na__SiDetails__El('details', 'na-si-details__more');
        more.appendChild(Na__SiDetails__El('summary', null, 'More (' + (rows.length - Na__SiDetails__MATERIALS_SHOWN) + ')'));
        const rest = Na__SiDetails__El('ul', 'na-si-details__materials');
        rows.slice(Na__SiDetails__MATERIALS_SHOWN).forEach((g) => rest.appendChild(row(g)));
        more.appendChild(rest);
        box.appendChild(more);
        return box;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Box in mm
    // ------------------------------------------------------------
    function Na__SiDetails__BoxBlock(ids) {
        const ctx = Na__SiDetails__State.ctx;
        if (ids.length !== 1) return null;
        const box = ctx.link.boxMm(ids[0]);
        if (!box) return null;
        const list = Na__SiDetails__El('dl', 'na-si-details__facts');
        const n = (v) => v.toLocaleString('en-GB');
        Na__SiDetails__Fact(list, 'W x D x H', n(box.size.x) + ' x ' + n(box.size.z) + ' x ' + n(box.size.y) + ' mm');
        Na__SiDetails__Fact(list, 'Centre', n(box.centre.x) + ', ' + n(box.centre.y) + ', ' + n(box.centre.z) + ' mm');
        return list;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Actions Row
    // ------------------------------------------------------------
    function Na__SiDetails__Actions(ids, node) {
        const ctx  = Na__SiDetails__State.ctx;
        const row  = Na__SiDetails__El('div', 'na-si-details__actions');           // <-- Four equal buttons, two rows (one row of icons at 380 px)
        const anyOn = ids.some((id) => ctx.link.isVisible(id));
        row.appendChild(Na__SiDetails__Button('Frame', 'Frame', 'Frame in 3D (F)', () => ctx.link.frame(ids)));
        row.appendChild(Na__SiDetails__Button('Isolate', ctx.link.isIsolated() ? 'Leave isolate' : 'Isolate',
            'Show only this in 3D (I); Esc leaves', () => { if (ctx.link.isIsolated()) ctx.link.exitIsolate(); else ctx.link.isolate(ids); ctx.options.set('visibility', Date.now()); }));
        row.appendChild(Na__SiDetails__Button(anyOn ? 'Hidden' : 'Visible', anyOn ? 'Hide' : 'Show', 'Hide or show in 3D (H)',
            () => { if (anyOn) ctx.link.hide(ids); else ctx.link.show(ids); ctx.options.set('visibility', Date.now()); }));
        const parent = Na__SiDetails__Button('SelectParent', 'Select parent', 'Select the parent',
            () => { if (node && node.parentId) ctx.selection.set([node.parentId], 'view'); });
        parent.disabled = !(node && node.parentId);
        row.appendChild(parent);
        if (ctx.expandDetails) {                                               // <-- Docked short line only (CSS): open the full details
            const more = Na__SiDetails__Button('Chevron', 'Details', 'Show the full details', () => ctx.expandDetails(true));
            more.classList.add('na-si-details__expand');
            row.appendChild(more);
        }
        return row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The "More" Fold: Transform and userData
    // ------------------------------------------------------------
    function Na__SiDetails__More(node) {
        const ctx    = Na__SiDetails__State.ctx;
        const object = ctx.link.object(node.id);
        const fold   = Na__SiDetails__El('details', 'na-si-details__more');
        fold.open    = Na__SiDetails__State.moreOpen;
        fold.addEventListener('toggle', () => { Na__SiDetails__State.moreOpen = fold.open; });
        fold.appendChild(Na__SiDetails__El('summary', null, 'More'));
        if (!object) return fold;

        const list = Na__SiDetails__El('dl', 'na-si-details__facts');
        const r = (v) => Math.round(v * 1000) / 1000;
        const deg = (v) => Math.round(v * 1800 / Math.PI) / 10;
        Na__SiDetails__Fact(list, 'Position', [object.position.x, object.position.y, object.position.z].map(r).join(', ') + ' (scene units, its parent)');
        Na__SiDetails__Fact(list, 'Rotation', [object.rotation.x, object.rotation.y, object.rotation.z].map(deg).join(', ') + ' deg');
        Na__SiDetails__Fact(list, 'Scale',    [object.scale.x, object.scale.y, object.scale.z].map(r).join(', '));
        Na__SiDetails__Fact(list, 'Render order', object.renderOrder || 0);
        Na__SiDetails__Fact(list, 'Layers mask', (object.layers ? object.layers.mask >>> 0 : 1).toString(2));
        Na__SiDetails__Fact(list, 'uuid', object.uuid);
        fold.appendChild(list);

        let text = '';
        try { text = JSON.stringify(object.userData || {}, null, 2); } catch (error) { text = '(userData cannot be shown)'; }
        if (text && text !== '{}') {
            if (text.length > Na__SiDetails__USERDATA_MAX_CHARS) text = text.slice(0, Na__SiDetails__USERDATA_MAX_CHARS) + '\n...';
            fold.appendChild(Na__SiDetails__El('h4', 'na-si-details__heading', 'userData'));
            fold.appendChild(Na__SiDetails__El('pre', 'na-si-details__pre', text));
        }
        return fold;
    }
    // ------------------------------------------------------------


    // FUNCTION | Paint the Pane for the Selection Now
    // ------------------------------------------------------------
    function Na__SiDetails__Paint() {
        const state = Na__SiDetails__State;
        const ctx   = state.ctx;
        if (!ctx || !state.root) return;
        const root  = state.root;
        root.innerHTML = '';
        const index = ctx.getIndex();
        const ids   = ctx.selection.get().filter((id) => index && index.nodes.has(id));
        const totals = index && index.nodes.get(index.rootId) ? index.nodes.get(index.rootId).sub : null;

        if (!index) {
            root.appendChild(Na__SiDetails__El('p', 'na-si-details__none', 'Reading the scene...'));
            return;
        }
        if (ids.length === 0) {
            root.appendChild(Na__SiDetails__El('p', 'na-si-details__none', 'Select a row, a block or press P to pick in 3D'));
            if (totals) {
                root.appendChild(Na__SiDetails__Heading('The scene'));
                root.appendChild(Na__SiDetails__SceneTable(totals));           // <-- One column of the scene's figures: no Own dashes, no 100% bars (D3w, contract 3.8)
            }
            return;
        }

        if (ids.length === 1) {
            const node = index.nodes.get(ids[0]);

            // NAME | Glyph and full name, never cut
            const title = Na__SiDetails__El('div', 'na-si-details__title');
            const glyph = Na__SiDetails__El('span', 'na-si-details__glyph');
            glyph.innerHTML = Na__SiIcon__ForFamily(node.family, 18);
            title.appendChild(glyph);
            const read = Na__SiDetails__ReadOf(node);
            const name = Na__SiDetails__El('span', 'na-si-details__name');
            name.innerHTML = Na__SiName__Html(read, null);                      // <-- Never cut here: it wraps
            name.title = Na__SiDetails__NameOf(node);
            title.appendChild(name);
            root.appendChild(title);
            const fitShort = () => {                                           // <-- The short line (docked): cut in the middle, never clipped at the end
                if (!(ctx.shortSelection || ctx.docked) || name.scrollWidth <= name.clientWidth + 0.5) return;
                const win = root.ownerDocument.defaultView || window;
                name.innerHTML = Na__SiName__Fit(read, { doc : root.ownerDocument, font : win.getComputedStyle(name).font, widthPx : name.clientWidth - 6 }).html;
            };
            if (node.name && Na__SiName__Text(read) !== node.name) {
                root.appendChild(Na__SiDetails__El('div', 'na-si-details__saved', node.name));   // <-- The name as saved: muted, selectable
            }

            // PATH | A breadcrumb; a press selects that ancestor
            const crumbs = Na__SiDetails__El('nav', 'na-si-details__path');
            crumbs.setAttribute('aria-label', 'Path');
            crumbs.title = 'Right-click to copy the path';
            const chain = Na__SiDetails__Chain(index, node);
            crumbs.addEventListener('contextmenu', (event) => {                 // <-- Copy path lives here now
                event.preventDefault();
                Na__SiDetails__Copy(chain.map(Na__SiDetails__NameOf).join(' / '));
            });
            chain.slice(0, -1).forEach((part) => {
                const link = Na__SiDetails__El('button', 'na-si-details__crumb', Na__SiName__Text(Na__SiDetails__ReadOf(part)));
                link.type = 'button';
                link.title = 'Select ' + Na__SiDetails__NameOf(part);
                link.addEventListener('click', () => ctx.selection.set([part.id], 'view'));
                crumbs.appendChild(link);
                crumbs.appendChild(Na__SiDetails__El('span', 'na-si-details__crumb-sep', '/'));
            });
            if (chain.length > 1) root.appendChild(crumbs);

            root.appendChild(Na__SiDetails__Actions(ids, node));

            // FACTS
            const facts = Na__SiDetails__El('dl', 'na-si-details__facts');
            Na__SiDetails__Fact(facts, 'Type', node.type + (node.isConsolidated ? ' (consolidated)' : ''));
            const category = Na__SiDetails__CategoryText(node);
            Na__SiDetails__Fact(facts, 'Category', category);
            Na__SiDetails__Fact(facts, 'Design phase', node.isAppObject ? null : Na__SiSeam__PhaseLabel());
            const storeySaid = node.storey && String(category || '').toLowerCase().includes(String(node.storey).toLowerCase());
            Na__SiDetails__Fact(facts, 'Storey', storeySaid ? null : node.storey);   // <-- Said once: the category already reads "Doors, first floor" (V4)
            Na__SiDetails__Fact(facts, 'Role', node.modelRole === 'MeshRoot' ? 'Meshes' : (node.modelRole === 'LineworkRoot' ? 'Linework' : node.modelRole));
            if (node.instances > 1) Na__SiDetails__Fact(facts, node.family === 'line' ? 'Segments' : 'Instances', ctx.format.count(node.instances));
            if (node.libraryAsset) Na__SiDetails__Fact(facts, 'Library asset', [node.libraryAsset.code, node.libraryAsset.name].filter(Boolean).join(' '));
            const asRead = node.name ? Na__SiName__Read(node.name, '') : null;         // <-- What a name keeps out of its parts (T6): the asset's words and its size
            if (asRead && asRead.asset && asRead.asset !== asRead.parts[0]) Na__SiDetails__Fact(facts, 'Asset', asRead.asset);
            if (asRead && asRead.size) Na__SiDetails__Fact(facts, 'Asset size', asRead.size);
            Na__SiDetails__Fact(facts, 'Children', node.childIds.length ? ctx.format.count(node.childIds.length) : null);
            Na__SiDetails__Fact(facts, 'Visible', ctx.link.isVisible(node.id) ? (ctx.link.isShown(node.id) ? 'Yes' : 'Yes, but a parent is hidden') : 'No');
            root.appendChild(facts);

            root.appendChild(Na__SiDetails__Heading('Cost'));
            root.appendChild(Na__SiDetails__FiguresTable(node.own, node.sub, totals, 'Own'));

            const box = Na__SiDetails__BoxBlock(ids);
            if (box) { root.appendChild(Na__SiDetails__Heading('Size')); root.appendChild(box); }

            const materials = Na__SiDetails__MaterialsUnder(index, [node.id]);
            if (materials.length) {
                root.appendChild(Na__SiDetails__Heading(node.childIds.length ? 'Materials under it' : 'Materials'));
                root.appendChild(Na__SiDetails__MaterialsList(materials));
            }
            root.appendChild(Na__SiDetails__More(node));
            fitShort();                                                        // <-- After the actions are in: they take their room first
            return;
        }

        // SEVERAL | Summed, with the same actions
        const nodes = ids.map((id) => index.nodes.get(id));
        const idSet = new Set(ids);
        const tops  = nodes.filter((n) => {                                    // <-- A node under another chosen one is not counted twice
            let p = n.parentId;
            while (p) { if (idSet.has(p)) return false; p = index.nodes.get(p) ? index.nodes.get(p).parentId : null; }
            return true;
        });
        const sub = {};
        tops.forEach((n) => Object.keys(n.sub).forEach((k) => { sub[k] = (sub[k] || 0) + n.sub[k]; }));

        const title = Na__SiDetails__El('div', 'na-si-details__title');
        title.appendChild(Na__SiDetails__El('span', 'na-si-details__name', ctx.format.count(ids.length) + ' objects selected'));
        root.appendChild(title);
        root.appendChild(Na__SiDetails__Actions(ids, null));
        root.appendChild(Na__SiDetails__Heading('Cost together'));
        root.appendChild(Na__SiDetails__FiguresTable(null, sub, totals, 'Own'));
        const materials = Na__SiDetails__MaterialsUnder(index, tops.map((n) => n.id));
        if (materials.length) {
            root.appendChild(Na__SiDetails__Heading('Materials under them'));
            root.appendChild(Na__SiDetails__MaterialsList(materials));
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Pane Into Its Container
    // ------------------------------------------------------------
    function Na__SiDetails__Mount(container, ctx) {
        const state = Na__SiDetails__State;
        state.ctx  = ctx;
        state.root = ctx.el('div', 'na-si-details');
        state.root.setAttribute('aria-live', 'polite');
        container.appendChild(state.root);
        Na__SiDetails__Paint();
    }
    // ------------------------------------------------------------


    // FUNCTION | Repaint (the selection, the snapshot or a visibility changed)
    // ------------------------------------------------------------
    function Na__SiDetails__Refresh() {
        Na__SiDetails__Paint();
    }
    // ------------------------------------------------------------


    // FUNCTION | The Inspector Closed
    // ------------------------------------------------------------
    function Na__SiDetails__Unmount() {
        const state = Na__SiDetails__State;
        if (state.root && state.root.parentNode) state.root.parentNode.removeChild(state.root);
        state.root = null;
        state.ctx  = null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Selection Pane API
    // ------------------------------------------------------------
    export {
        Na__SiDetails__Mount,
        Na__SiDetails__Refresh,
        Na__SiDetails__Unmount
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
