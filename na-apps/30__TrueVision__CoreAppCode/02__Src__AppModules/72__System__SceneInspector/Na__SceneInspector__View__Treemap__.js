// =============================================================================
// SCENE INSPECTOR - VIEW - TREEMAP
// =============================================================================
//
// FILE       : Na__SceneInspector__View__Treemap__.js
// NAMESPACE  : Na__SiViewTreemap
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Where the weight sits in the model's own structure: a squarified
//              treemap sized by Size by, coloured by Colour by, with zoom and a breadcrumb
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Design contract 3.4. It opens on All categories: each category a block, its
//   objects inside it. Double-click zooms into a block, the breadcrumb or Esc goes
//   back up. Click selects.
// - What a block's children are: its child nodes with weight, with two steps that
//   make the map say something: a category's mesh and linework roots are opened
//   (their children stand directly under the category), and a chain of single
//   children is followed down to the first node that branches. A lone wrapper is
//   opened, never drawn: when a block's children come to one group (ValeVision's
//   unnamed roots, a SketchUp wrapper), its own children stand there instead.
// - Copies of one component share a block: siblings whose names differ only by an
//   _ID<n>, #<n>, (n) or .nnn ending become one "Name x n" block, which zooms into
//   its copies and selects them all. Without it a category is hundreds of slivers
//   and the map is mostly "Other".
// - Figures through Na__SiSnap__MeasureOf (total); colours through
//   Na__SiChartCore__NodeColourer, so the map matches the Overview's bars.
//
// INTEGRATION:
// - Registers with Na__SiViews__Register (id 'treemap', order 30). Options:
//   sizeBy and colourBy (shared with the Overview).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version.
// - Colour by opens on Storey; every block read as a name (categories "Furniture"
//   with the storey as context, copies "x N" never cut) (F11, F12, F13).
// - "Double-click to zoom in" only on a block with something inside (F21).
// - Round 4 (board post 5, V1): a lone wrapper is opened, never drawn ("[Group]
//   2.08 M" in ValeVision's Proposed furniture becomes its six sofas).
// - Round 4 (board post 7, T1): one reader for every label: the tip's title, the
//   breadcrumb, a "Smaller in ..." level and the tip's Category row read by the
//   names rule, as the blocks do ("Main lounge · Bay console sideboard", "Smaller in
//   Furniture, ground floor (141)"); As saved still reads the saved names.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Registry, Data, Charts
    // ------------------------------------------------------------
    import { Na__SiName__Read, Na__SiName__Text } from './Na__SceneInspector__Names__.js';
    import { Na__SiViews__Register } from './Na__SceneInspector__ViewRegistry__.js';
    import { Na__SiSnap__MeasureOf, Na__SiSnap__CategoryKeys, Na__SiSnap__IndexOfUuid } from './Na__SceneInspector__Snapshot__.js';
    import { Na__SiChartTreemap__Create } from './Na__SceneInspector__Chart__Treemap__.js';
    import {
        Na__SiChartCore__CategoryWords,
        Na__SiChartCore__El,
        Na__SiChartCore__Measure,
        Na__SiChartCore__MeasureName,
        Na__SiChartCore__Pct,
        Na__SiChartCore__Count,
        Na__SiChartCore__ColoursFor,
        Na__SiChartCore__NodeColourer,
        Na__SiChartCore__Legend
    } from './Na__SceneInspector__Chart__Core__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Synthetic Top and Category Ids
    // ------------------------------------------------------------
    const Na__SiViewTreemap__ROOT = 'root:categories';                          // <-- All categories
    const Na__SiViewTreemap__CAT  = 'cat:';                                     // <-- A category without a group node (App objects)
    const Na__SiViewTreemap__GRP  = 'grp:';                                     // <-- Copies of one component under one parent
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Mounted View
    // ------------------------------------------------------------
    const Na__SiViewTreemap__State = {
        ctx       : null,
        root      : null,
        parts     : {},
        map       : null,
        snapshot  : null,
        path      : [Na__SiViewTreemap__ROOT],                                   // <-- The breadcrumb: ids from the top to the focus
        cache     : new Map(),                                                   // <-- id -> children ids, per snapshot
        groups    : new Map(),                                                   // <-- group id -> { label, members }, per snapshot
        visible   : false,
        dirty     : false,
        onKey     : null
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Tree the Map Shows
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An Option With Its Default
    // ------------------------------------------------------------
    function Na__SiViewTreemap__Option(key, fallback) {
        const ctx = Na__SiViewTreemap__State.ctx;
        const value = ctx && ctx.options ? ctx.options.get(key) : undefined;
        return value === undefined || value === null || value === '' ? fallback : value;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Node Record for an Id (null for the synthetic ones)
    // ------------------------------------------------------------
    function Na__SiViewTreemap__Node(id) {
        const snapshot = Na__SiViewTreemap__State.snapshot;
        if (!snapshot || typeof id !== 'string' || id === Na__SiViewTreemap__ROOT || id.startsWith(Na__SiViewTreemap__CAT) || id.startsWith(Na__SiViewTreemap__GRP)) return null;
        const index = Na__SiSnap__IndexOfUuid(snapshot, id);
        return index >= 0 ? snapshot.Nodes[index] : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Node's Children as the Map Shows Them
    // ------------------------------------------------------------
    function Na__SiViewTreemap__ChildIndicesOf(snapshot, node) {
        const out = [];
        const measure = Na__SiViewTreemap__Option('sizeBy', 'tris');
        const weighs = (n) => Na__SiSnap__MeasureOf(n, measure, 'total') > 0;
        const isCategoryGroup = node.categoryGroupIndex === node.nodeIndex;
        for (const childIndex of node.childIndices) {
            const child = snapshot.Nodes[childIndex];
            if (!weighs(child)) continue;
            if (isCategoryGroup && child.modelRole && child.categoryKey === node.categoryKey && child.childIndices.length) {
                for (const grand of child.childIndices) if (weighs(snapshot.Nodes[grand])) out.push(grand);   // <-- Open the mesh and linework roots
            } else out.push(childIndex);
        }
        // Follow a chain of single children down to the first node that branches
        return out.map((index) => {
            let current = snapshot.Nodes[index];
            for (let guard = 0; guard < 64; guard++) {
                const kids = current.childIndices.filter((i) => weighs(snapshot.Nodes[i]));
                if (kids.length !== 1 || current.own.meshCount) break;
                current = snapshot.Nodes[kids[0]];
            }
            return current.nodeIndex;
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Name Without Its Copy Number (Leg__01_ID38314811 -> Leg__01)
    // ------------------------------------------------------------
    function Na__SiViewTreemap__Stem(node) {
        const name = node.name || '[' + node.type + ']';
        return name.replace(/_ID\d+$/, '').replace(/\s*#\d+$/, '').replace(/\s*\(\d+\)$/, '').replace(/\.\d{3}$/, '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put Copies of One Component Into One Block
    // ------------------------------------------------------------
    function Na__SiViewTreemap__GroupByStem(parentId, ids) {
        const state = Na__SiViewTreemap__State;
        const byStem = new Map();
        for (const id of ids) {
            const node = Na__SiViewTreemap__Node(id);
            const stem = node ? Na__SiViewTreemap__Stem(node) : id;
            if (!byStem.has(stem)) byStem.set(stem, []);
            byStem.get(stem).push(id);
        }
        const out = [];
        for (const [stem, members] of byStem) {
            if (members.length < 2) { out.push(members[0]); continue; }
            const groupId = Na__SiViewTreemap__GRP + parentId + '|' + stem;
            state.groups.set(groupId, { label : stem + ' x ' + members.length, stem, members });
            state.cache.set(groupId, members);
            out.push(groupId);
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Lone Wrapper Is Opened, Never Drawn (V1)
    // ------------------------------------------------------------
    // Children that come to one group with no mesh of its own: that group's children
    // stand there instead, again while it is so (a mesh is never opened).
    // ------------------------------------------------------------
    function Na__SiViewTreemap__OpenLone(snapshot, ids) {
        let list = ids;
        for (let guard = 0; guard < 64 && list.length === 1; guard++) {
            const only = Na__SiViewTreemap__Node(list[0]);
            if (!only || only.own.meshCount) break;
            const kids = Na__SiViewTreemap__ChildIndicesOf(snapshot, only);
            if (!kids.length) break;
            list = kids.map((i) => snapshot.Nodes[i].uuid);
        }
        return list;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Children of Any Id (cached per snapshot and measure)
    // ------------------------------------------------------------
    function Na__SiViewTreemap__ChildrenOf(id) {
        const state = Na__SiViewTreemap__State;
        const snapshot = state.snapshot;
        if (!snapshot) return [];
        if (state.cache.has(id)) return state.cache.get(id);
        if (id.startsWith(Na__SiViewTreemap__GRP)) return [];                   // <-- Built with its parent: a stale group id has none
        let ids = [];
        if (id === Na__SiViewTreemap__ROOT) {
            for (const key of Na__SiSnap__CategoryKeys(snapshot)) {
                const entry = snapshot.Groups.byCategory[key];
                ids.push(entry.groupNodeIndex >= 0 ? snapshot.Nodes[entry.groupNodeIndex].uuid : Na__SiViewTreemap__CAT + key);
            }
        } else if (id.startsWith(Na__SiViewTreemap__CAT)) {
            const entry = snapshot.Groups.byCategory[id.slice(Na__SiViewTreemap__CAT.length)];
            ids = Na__SiViewTreemap__GroupByStem(id, Na__SiViewTreemap__OpenLone(snapshot, entry ? entry.nodeIndices.map((i) => snapshot.Nodes[i].uuid) : []));
        } else {
            const node = Na__SiViewTreemap__Node(id);
            ids = Na__SiViewTreemap__GroupByStem(id, Na__SiViewTreemap__OpenLone(snapshot, node ? Na__SiViewTreemap__ChildIndicesOf(snapshot, node).map((i) => snapshot.Nodes[i].uuid) : []));
        }
        state.cache.set(id, ids);
        return ids;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Weight of Any Id by Size by
    // ------------------------------------------------------------
    function Na__SiViewTreemap__ValueOf(id) {
        const snapshot = Na__SiViewTreemap__State.snapshot;
        const measure  = Na__SiViewTreemap__Option('sizeBy', 'tris');
        if (!snapshot) return 0;
        if (id === Na__SiViewTreemap__ROOT || (typeof id === 'string' && (id.startsWith(Na__SiViewTreemap__CAT) || id.startsWith(Na__SiViewTreemap__GRP)))) {
            let sum = 0;
            for (const child of Na__SiViewTreemap__ChildrenOf(id)) sum += Na__SiViewTreemap__ValueOf(child);
            return sum;
        }
        const node = Na__SiViewTreemap__Node(id);
        return node ? Na__SiSnap__MeasureOf(node, measure, 'total') : 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Category Label Read as a Name: "Furniture" with its storey as context
    // ------------------------------------------------------------
    function Na__SiViewTreemap__CategoryRead(label) {
        const read = Na__SiChartCore__CategoryWords(Na__SiViewTreemap__State.snapshot, label);   // <-- Design 3.3.2
        return { parts : [read.words], context : read.storey, dropContext : !!read.storey };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Any Id Read as a Name (design 3.3.1, F12 and F13)
    // ------------------------------------------------------------
    function Na__SiViewTreemap__ReadOf(id) {
        const state = Na__SiViewTreemap__State;
        const snapshot = state.snapshot;
        if (!snapshot) return null;
        const saved = Na__SiViewTreemap__Option('names', 'readable') === 'saved';
        if (id === Na__SiViewTreemap__ROOT) return { parts : ['All categories'], context : '' };
        if (id.startsWith(Na__SiViewTreemap__CAT)) return Na__SiViewTreemap__CategoryRead(Na__SiViewTreemap__SavedLabelOf(id));
        if (id.startsWith(Na__SiViewTreemap__GRP)) {
            const group = state.groups.get(id);
            if (!group) return null;
            if (!group.stem) return { parts : [group.label], context : '' };
            const read = saved ? { parts : [group.stem], context : '' } : Na__SiName__Read(group.stem, '');
            return { parts : read.parts, context : ((read.context ? read.context + ' ' : '') + 'x ' + group.members.length) };   // <-- "x 24" is never cut
        }
        const node = Na__SiViewTreemap__Node(id);
        if (!node) return null;
        if (node.categoryGroupIndex === node.nodeIndex && snapshot.Groups.byCategory[node.categoryKey]) return Na__SiViewTreemap__CategoryRead(snapshot.Groups.byCategory[node.categoryKey].label);
        if (!node.name) return { parts : [Na__SiViewTreemap__SavedLabelOf(id)], context : '' };
        const entry = snapshot.Groups.byCategory[node.categoryKey || ''];
        const read = saved ? { parts : [node.name], context : '' } : Na__SiName__Read(node.name, entry ? Na__SiViewTreemap__CategoryRead(entry.label).parts[0] : '');
        const copies = node.instanceCount > 1 ? 'x ' + node.instanceCount : '';
        return { parts : read.parts, context : [read.context, copies].filter(Boolean).join(' ') };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Label of Any Id, by the Names Rule (T1: tips, breadcrumb, levels)
    // ------------------------------------------------------------
    function Na__SiViewTreemap__LabelOf(id) {
        if (Na__SiViewTreemap__Option('names', 'readable') === 'saved') return Na__SiViewTreemap__SavedLabelOf(id);
        const read = Na__SiViewTreemap__ReadOf(id);
        if (!read || !read.parts || !read.parts.length) return Na__SiViewTreemap__SavedLabelOf(id);
        if (read.dropContext) return read.parts.join(' · ') + (read.context ? ', ' + read.context : '');   // <-- A category: "Furniture, ground floor"
        return Na__SiName__Text(read);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Category's Words for a Tip Row ("Furniture, ground floor", V4)
    // ------------------------------------------------------------
    function Na__SiViewTreemap__CategoryText(label) {
        const read = Na__SiViewTreemap__CategoryRead(label);
        return read.parts.join(' · ') + (read.context ? ', ' + read.context : '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Label of Any Id as Saved
    // ------------------------------------------------------------
    function Na__SiViewTreemap__SavedLabelOf(id) {
        const snapshot = Na__SiViewTreemap__State.snapshot;
        if (id === Na__SiViewTreemap__ROOT) return 'All categories';
        if (id.startsWith(Na__SiViewTreemap__CAT)) {
            const entry = snapshot.Groups.byCategory[id.slice(Na__SiViewTreemap__CAT.length)];
            return entry ? entry.label : id;
        }
        if (id.startsWith(Na__SiViewTreemap__GRP)) {
            const group = Na__SiViewTreemap__State.groups.get(id);
            return group ? group.label : '';
        }
        const node = Na__SiViewTreemap__Node(id);
        if (!node) return '';
        if (node.categoryGroupIndex === node.nodeIndex && snapshot.Groups.byCategory[node.categoryKey]) return snapshot.Groups.byCategory[node.categoryKey].label;
        const name = node.name || '[' + node.type + ']';
        return node.instanceCount > 1 ? name + ' x ' + node.instanceCount : name;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Paint
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Draw the Breadcrumb, the Map and the Legend
    // ------------------------------------------------------------
    function Na__SiViewTreemap__Paint() {
        const state = Na__SiViewTreemap__State;
        if (!state.root) return;
        if (!state.visible) { state.dirty = true; return; }
        state.dirty = false;
        const snapshot = state.snapshot;
        const p = state.parts;
        const doc = state.root.ownerDocument;
        if (!snapshot) { p.empty.hidden = false; return; }
        p.empty.hidden = true;

        // The path may hold ids a new snapshot no longer has: cut it there
        const kept = [Na__SiViewTreemap__ROOT];
        for (const id of state.path.slice(1)) {
            if (id.startsWith(Na__SiViewTreemap__GRP)) Na__SiViewTreemap__ChildrenOf(kept[kept.length - 1]);   // <-- Rebuilds its parent's groups
            if (Na__SiViewTreemap__Node(id) || id.startsWith(Na__SiViewTreemap__CAT) || state.groups.has(id)) kept.push(id); else break;
        }
        state.path = kept;
        const focus = state.path[state.path.length - 1];

        const measure  = Na__SiViewTreemap__Option('sizeBy', 'tris');
        const colourBy = Na__SiViewTreemap__Option('colourBy', 'storey');                    // <-- The MANAGER's F11: opens on Storey (Category when the model has none)
        const colours  = Na__SiChartCore__ColoursFor(state.root);
        const colourer = Na__SiChartCore__NodeColourer(snapshot, colourBy, colours, Na__SiSnap__CategoryKeys(snapshot));
        const sceneTotal = Na__SiSnap__MeasureOf(snapshot.Nodes[0], measure, 'total');

        // Breadcrumb: Scene / All categories / ... / focus
        p.crumbs.textContent = '';
        state.path.forEach((id, i) => {
            if (i > 0) p.crumbs.appendChild(Na__SiChartCore__El(doc, 'span', 'na-si-view-treemap__sep', '/'));
            const label = (i === 0 ? 'Scene' : Na__SiViewTreemap__LabelOf(id));
            if (i === state.path.length - 1) {
                if (i === 0) {
                    const scene = Na__SiChartCore__El(doc, 'span', 'is-here', 'Scene / All categories');
                    p.crumbs.appendChild(scene);
                } else p.crumbs.appendChild(Na__SiChartCore__El(doc, 'span', 'is-here', label));
                return;
            }
            const button = Na__SiChartCore__El(doc, 'button', '', i === 0 ? 'Scene / All categories' : label);
            button.type = 'button';
            button.addEventListener('click', () => { state.path = state.path.slice(0, i + 1); Na__SiViewTreemap__Paint(); });
            p.crumbs.appendChild(button);
        });
        p.crumbs.appendChild(Na__SiChartCore__El(doc, 'span', 'na-si-view__sub', ' sized by ' + Na__SiChartCore__MeasureName(measure).toLowerCase()));

        const colourOfId = (id) => {
            if (id.startsWith(Na__SiViewTreemap__CAT)) {
                const entry = snapshot.Groups.byCategory[id.slice(Na__SiViewTreemap__CAT.length)];
                return entry ? colourer.colourOf(snapshot.Nodes[entry.nodeIndices[0]]) : colours.other;
            }
            if (id.startsWith(Na__SiViewTreemap__GRP)) {
                const group = state.groups.get(id);
                return group ? colourOfId(group.members[0]) : colours.other;
            }
            const node = Na__SiViewTreemap__Node(id);
            return node ? colourer.colourOf(node) : colours.other;
        };
        state.map.Update({
            rootId     : focus,
            childrenOf : Na__SiViewTreemap__ChildrenOf,
            valueOf    : Na__SiViewTreemap__ValueOf,
            labelOf    : Na__SiViewTreemap__LabelOf,
            readOf     : Na__SiViewTreemap__ReadOf,
            figureOf   : (id) => Na__SiChartCore__Measure(measure, Na__SiViewTreemap__ValueOf(id)),
            colourOf   : (id) => colourOfId(id),
            tipOf      : (id) => {
                const node = Na__SiViewTreemap__Node(id);
                const value = Na__SiViewTreemap__ValueOf(id);
                const rows = [{ title : Na__SiViewTreemap__LabelOf(id) },
                              { label : Na__SiChartCore__MeasureName(measure), value : Na__SiChartCore__Measure(measure, value) + ' (' + Na__SiChartCore__Pct(value, sceneTotal) + ')' }];
                if (id.startsWith(Na__SiViewTreemap__GRP)) {
                    const group = state.groups.get(id);
                    if (group) rows.push({ label : 'Copies', value : Na__SiChartCore__Count(group.members.length) });
                }
                if (node) {
                    const entry = snapshot.Groups.byCategory[node.categoryKey || ''];
                    if (entry) rows.push({ label : 'Category', value : Na__SiViewTreemap__Option('names', 'readable') === 'saved' ? entry.label : Na__SiViewTreemap__CategoryText(entry.label) });
                    rows.push({ label : 'Draw calls', value : Na__SiChartCore__Count(node.total.drawCallsEst) });
                    if (colourBy === 'density') rows.push({ label : 'Density', value : Na__SiChartCore__Count(node.densityTrisPerM2) + ' per m²' });
                }
                if (Na__SiViewTreemap__ChildrenOf(id).length) rows.push({ label : '', value : 'Double-click to zoom in' });   // <-- F21: offered only where there is something inside
                return rows;
            },
            keepAtMost : (parentId) => parentId === Na__SiViewTreemap__ROOT ? 12 : Infinity,   // <-- Design 3.4: categories past the twelfth are one block
            foldLabel  : (count, parentId) => parentId === Na__SiViewTreemap__ROOT ? count + ' more categories' : '+ ' + count + ' smaller',
            otherTip   : (count, weight, label) => [{ title : label },
                                             { label : 'Together', value : Na__SiChartCore__Measure(measure, weight) + ' (' + Na__SiChartCore__Pct(weight, sceneTotal) + ')' },
                                             { label : '', value : 'Double-click to open them' }]
        });
        state.map.SetSelected(state.ctx ? state.ctx.selection.get() : []);
        Na__SiChartCore__Legend(p.legend, colourer, (b) => Na__SiChartCore__Count(b));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Zoom Into a Block (it must have children to show)
    // ------------------------------------------------------------
    function Na__SiViewTreemap__ZoomInto(id) {
        const state = Na__SiViewTreemap__State;
        if (!Na__SiViewTreemap__ChildrenOf(id).length) { if (state.ctx) state.ctx.say('Nothing inside to zoom into'); return; }
        state.path = state.path.concat([id]);
        Na__SiViewTreemap__Paint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open an Other Block: the Folded Blocks Become a Level of Their Own
    // ------------------------------------------------------------
    function Na__SiViewTreemap__ZoomIntoOther(parentId, foldedIds) {
        const state = Na__SiViewTreemap__State;
        if (!foldedIds || !foldedIds.length) return;
        const groupId = Na__SiViewTreemap__GRP + parentId + '|*other';
        const label = parentId === Na__SiViewTreemap__ROOT ? foldedIds.length + ' more categories'
                                                           : 'Smaller in ' + Na__SiViewTreemap__LabelOf(parentId) + ' (' + foldedIds.length + ')';
        state.groups.set(groupId, { label, members : foldedIds.slice() });
        state.cache.set(groupId, foldedIds.slice());
        Na__SiViewTreemap__ZoomInto(groupId);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Select a Block (a category without a node selects its objects)
    // ------------------------------------------------------------
    function Na__SiViewTreemap__Select(id) {
        const state = Na__SiViewTreemap__State;
        if (!state.ctx || !state.snapshot) return;
        if (id.startsWith(Na__SiViewTreemap__CAT) || id.startsWith(Na__SiViewTreemap__GRP)) {
            const ids = [];                                                      // <-- Real objects only: a group inside expands to its copies
            for (const child of Na__SiViewTreemap__ChildrenOf(id)) {
                if (child.startsWith(Na__SiViewTreemap__GRP)) ids.push(...Na__SiViewTreemap__ChildrenOf(child)); else ids.push(child);
            }
            state.ctx.selection.set(ids, 'view');
            return;
        }
        state.ctx.selection.set([id], 'view');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | View Lifecycle
// -----------------------------------------------------------------------------

    // FUNCTION | Mount
    // ------------------------------------------------------------
    function Na__SiViewTreemap__Mount(container, ctx) {
        const state = Na__SiViewTreemap__State;
        const doc = container.ownerDocument;
        const El = (tag, cls, text) => Na__SiChartCore__El(doc, tag, cls, text);
        state.ctx = ctx;
        state.root = El('div', 'na-si-view na-si-view-treemap');
        container.appendChild(state.root);
        const p = state.parts = {};
        p.crumbs = El('div', 'na-si-view-treemap__crumbs');
        p.crumbs.setAttribute('aria-label', 'Where the map is');
        p.empty  = El('div', 'na-si-view__empty', 'Reading the scene…');
        p.host   = El('div', 'na-si-view-treemap__map');
        p.legend = El('div', 'na-si-chart__legend');
        state.root.append(p.crumbs, p.empty, p.host, p.legend);
        state.map = Na__SiChartTreemap__Create(p.host, {
            ariaLabel : 'Treemap of the scene',
            onSelect  : Na__SiViewTreemap__Select,
            onZoom    : Na__SiViewTreemap__ZoomInto,
            onZoomOther : Na__SiViewTreemap__ZoomIntoOther
        });
        state.onKey = (event) => {
            if (event.key !== 'Escape' || state.path.length <= 1) return;
            event.stopPropagation();
            state.path = state.path.slice(0, -1);
            Na__SiViewTreemap__Paint();
        };
        state.root.addEventListener('keydown', state.onKey);
        state.visible = true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Update: a New Snapshot
    // ------------------------------------------------------------
    function Na__SiViewTreemap__Update(snapshot, ctx) {
        const state = Na__SiViewTreemap__State;
        if (ctx) state.ctx = ctx;
        state.snapshot = snapshot || null;
        state.cache.clear(); state.groups.clear();
        Na__SiViewTreemap__Paint();
    }
    // ------------------------------------------------------------


    // FUNCTION | Unmount
    // ------------------------------------------------------------
    function Na__SiViewTreemap__Unmount() {
        const state = Na__SiViewTreemap__State;
        if (state.map) state.map.Destroy();
        if (state.root && state.onKey) state.root.removeEventListener('keydown', state.onKey);
        if (state.root) state.root.remove();
        state.root = null; state.ctx = null; state.parts = {}; state.map = null; state.snapshot = null;
        state.cache.clear(); state.groups.clear(); state.path = [Na__SiViewTreemap__ROOT]; state.visible = false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Registration
// -----------------------------------------------------------------------------

    // REGISTRATION | The Treemap View
    // ------------------------------------------------------------
    Na__SiViews__Register({
        id          : 'treemap',
        title       : 'Treemap',
        icon        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M12 4v16M12 11h9M3 14h9"/></svg>',
        order       : 30,
        wantsLive   : false,
        mount       : Na__SiViewTreemap__Mount,
        update      : Na__SiViewTreemap__Update,
        onSelection : () => { const s = Na__SiViewTreemap__State; if (s.map && s.ctx) s.map.SetSelected(s.ctx.selection.get()); },
        onOptions   : (key) => { if (key === 'names') Na__SiViewTreemap__Paint(); else if (key === 'sizeBy' || key === 'colourBy') { Na__SiViewTreemap__State.cache.clear(); Na__SiViewTreemap__State.groups.clear(); Na__SiViewTreemap__Paint(); } },
        show        : () => { const s = Na__SiViewTreemap__State; s.visible = true; if (s.dirty) Na__SiViewTreemap__Paint(); else if (s.map) s.map.Redraw(); },
        hide        : () => { Na__SiViewTreemap__State.visible = false; },
        onMove      : () => { const s = Na__SiViewTreemap__State; if (s.map) s.map.Rebind(); },
        unmount     : Na__SiViewTreemap__Unmount
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
