// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - TREE VIEW
// =============================================================================
//
// FILE       : Na__SceneInspector__View__Tree__.js
// NAMESPACE  : Na__SiTree
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : "What is in the scene, and where is this thing?" The scene's
//              hierarchy as a virtualised, sortable, filterable tree with each
//              node's figures rolled up, search that keeps the ancestors,
//              group-by, expand to a depth, and the keyboard
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - ONLY THE ROWS IN VIEW EXIST. The visible rows are a flat list worked out
//   from the snapshot (what is folded, the search, the filter, the sort, the
//   grouping); the scroll draws the few dozen in view, at a fixed height, so
//   SK02's tens of thousands of nodes cost what JW02's few hundred do. The
//   old inspector built every row, folded ones included.
// - A ROW: fold chevron, eye, type glyph, name (the match in bold), an
//   instances chip "x 24", then the chosen figures right-aligned. A parent's
//   figures are its whole subtree. The sort column carries a thin bar, its
//   length the row's share of the scene.
// - INSTANCES ROLL UP, as the old inspector did: siblings named <base>_ID<n>
//   (the GLB Builder's instances) or unnamed leaves, two or more of the same
//   type, become one row "x N", which unfolds to the instances.
// - GROUP BY Hierarchy (the model's own), Category, Storey, Material, Type or
//   Library asset: a group row carries its members' sum; its children are
//   the meshes and lines in it.
// - THE EYE IN THE HEADER is the old Hide All: one press hides every branch
//   under the scene, the next brings them back (both through the 3D link, so
//   closing puts everything back too).
// - THE SELECTION is the inspector's shared one: a click selects, Ctrl+click
//   adds, Shift+click takes the range; double-click frames. A selection made
//   elsewhere (a chart, a pick in 3D) unfolds the ancestors and brings the
//   row to the middle; from 3D it flashes once.
// - THE KEYBOARD (the tree has focus): Up, Down, Home, End, Page Up and Down
//   move; Left folds or goes to the parent; Right unfolds or goes to the
//   first child. The shell keeps the keys for the whole panel (F, H, I, P).
// - The eye shows the object's own visible flag, live; it is greyed when an
//   ancestor hides it. A press hides or shows it through the 3D link, which
//   puts it back when the inspector closes.
//
// INTEGRATION:
// - Registers itself as the view 'tree' (Na__SceneInspector__ViewRegistry__).
//   The shell keeps it on the left of its own window and as the first tab
//   when docked.
// - Authoring only.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.14)
// - Initial build.
// - The model's own root reads through Na__SiName__LiveRootRead, in the row,
//   the search and the Selection alike (V2). Unfold to's empty choice: "Level".
// 04-Dec-2026 - Version 0.0.2 (TrueVision3D v2.190.15)
// - The header follows the columns the rows draw: a window made 1900 px wide
//   drew four figures a row under a two-column header, one over another.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Registering as a View
    // ------------------------------------------------------------
    import { Na__SiViews__Register } from './Na__SceneInspector__ViewRegistry__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Icons
    // ------------------------------------------------------------
    import { Na__SiIcon__Get, Na__SiIcon__ForFamily } from './Na__SceneInspector__Icons__.js';
    import { Na__SiName__Read, Na__SiName__Html, Na__SiName__Fit, Na__SiName__FitMatch, Na__SiName__MatchHtml, Na__SiName__Text, Na__SiName__Unnamed, Na__SiName__RoleRead, Na__SiName__LiveRootRead } from './Na__SceneInspector__Names__.js';
    import { Na__SiSeam__PhaseLabel, Na__SiSeam__PhaseRootUuid } from './Na__SceneInspector__AppSeams__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Columns (the design contract's measure keys)
    // ------------------------------------------------------------
    // TRIS is mesh triangles (a fat line's six a segment are in LINES, as segments)
    const Na__SiTree__COLUMNS = [
        { key : 'tris',  field : 'meshTriangles', label : 'Triangles (mesh)', short : 'TRIS',  kind : 'count' },
        { key : 'lines', field : 'lineSegments',  label : 'Line segments',    short : 'LINES', kind : 'count' },
        { key : 'verts', field : 'vertices',      label : 'Vertices',         short : 'VERTS', kind : 'count' },
        { key : 'draws', field : 'drawCalls',     label : 'Draw calls',       short : 'DRAWS', kind : 'count' },
        { key : 'mats',  field : 'materials',     label : 'Materials',        short : 'MATS',  kind : 'count' },
        { key : 'memMb', field : 'memoryBytes',   label : 'Memory (MB)',      short : 'MB',    kind : 'bytes' }
    ];
    const Na__SiTree__DEFAULT_COLUMNS = { docked : ['tris', 'lines'], window : ['tris', 'lines'], wide : ['tris', 'lines', 'draws', 'memMb'] };
    const Na__SiTree__WIDE_FROM_PX    = 1900;                                    // <-- A window this wide shows four columns by default
    const Na__SiTree__DOCKED_MAX_COLS = 4;
    const Na__SiTree__GROUP_BY = [
        ['hierarchy', 'Hierarchy'], ['category', 'Category'], ['storey', 'Storey'], ['material', 'Material'], ['type', 'Type'], ['libraryAsset', 'Library asset']
    ];
    const Na__SiTree__FAMILY_WORDS = {
        mesh : 'Mesh', instanced : 'Instanced', line : 'Line', points : 'Points', light : 'Light', camera : 'Camera', group : 'Group', other : 'Other'
    };
    const Na__SiTree__RENDERABLE  = new Set(['mesh', 'instanced', 'line', 'points']);
    const Na__SiTree__INSTANCE_RE = /_ID\d+$/;
    const Na__SiTree__INDENT_PX   = 14;
    const Na__SiTree__FLASH_MS    = 300;
    // ------------------------------------------------------------

    // MODULE VARIABLES | The View's Parts and What It Shows
    // ------------------------------------------------------------
    const Na__SiTree__State = {
        ctx        : null,
        root       : null,
        header     : null,
        headCols   : null,
        scroll     : null,
        spacer     : null,
        rowsHost   : null,
        empty      : null,
        groupSel   : null,
        expandSel  : null,
        colsBtn    : null,
        colsMenu   : null,
        snapshot   : null,
        expanded   : new Set(),                                                // <-- ids (nodes, rolled-up rows, group rows) shown unfolded
        rows       : [],                                                       // <-- the visible rows, in order
        rowIndex   : new Map(),                                                // <-- row id -> index in rows
        aggs       : new Map(),                                                // <-- rolled-up row id -> { members, name, type, family, figures }
        groups     : new Map(),                                                // <-- group row id -> { label, members, figures }
        matches    : null,                                                     // <-- Set of node ids matching the search, or null
        cursor     : null,                                                     // <-- the row the keyboard is on
        anchor     : null,                                                     // <-- where a Shift+click range starts
        flashId    : null,
        flashTimer : 0,
        paintQueued: false,
        offs       : [],                                                       // <-- listeners to drop on unmount
        winOffs    : [],                                                       // <-- listeners on the panel's window, re-bound on a move
        seenSnapshot : null,
        paintReads : {}                                                        // <-- row index -> its read name, for the fit after painting
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Escape Text for innerHTML
    // ------------------------------------------------------------
    function Na__SiTree__Esc(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Option Values the Tree Reads
    // ------------------------------------------------------------
    function Na__SiTree__Opt(key) {
        const ctx = Na__SiTree__State.ctx;
        return ctx ? ctx.options.get(key) : undefined;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Which Home Decides the Default Columns
    // ------------------------------------------------------------
    function Na__SiTree__HomeKey() {
        const ctx = Na__SiTree__State.ctx;
        return ctx && ctx.inWindow && ctx.inWindow() ? 'window' : 'docked';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Columns Shown Now
    // ------------------------------------------------------------
    function Na__SiTree__Columns() {
        const home   = Na__SiTree__HomeKey();
        const chosen = Na__SiTree__Opt('tree.columns.' + home);
        const ctx    = Na__SiTree__State.ctx;
        const wide   = home === 'window' && ctx && ctx.win && ctx.win.innerWidth >= Na__SiTree__WIDE_FROM_PX;
        const keys   = Array.isArray(chosen) ? chosen : Na__SiTree__DEFAULT_COLUMNS[wide ? 'wide' : home];
        return Na__SiTree__COLUMNS.filter((c) => keys.includes(c.key));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Row Height for the Density Chosen
    // ------------------------------------------------------------
    function Na__SiTree__RowHeight() {
        const ctx = Na__SiTree__State.ctx;
        const cfg = (ctx && ctx.config) || {};
        return Na__SiTree__Opt('density') === 'compact'
            ? (cfg.SceneInspector__Tree__RowHeightCompactPx || 20)
            : (cfg.SceneInspector__Tree__RowHeightPx || 26);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Node by Id
    // ------------------------------------------------------------
    function Na__SiTree__Node(id) {
        const snap = Na__SiTree__State.snapshot;
        return snap && snap.nodes ? snap.nodes.get(id) || null : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Node's Shown Name
    // ------------------------------------------------------------
    function Na__SiTree__NameOf(node) {
        return node.name || ('(' + (node.type || 'unnamed') + ')');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Category's Plain Words ("Storey__FirstFloor__ProposedFurniture" -> "Furniture"), Remembered
    // ------------------------------------------------------------
    const Na__SiTree__CategoryWords = new Map();
    function Na__SiTree__CategoryWordsOf(key) {
        if (!key) return '';
        if (!Na__SiTree__CategoryWords.has(key)) {
            const read = Na__SiName__Read(key, '');
            Na__SiTree__CategoryWords.set(key, read.parts[read.parts.length - 1] || '');
        }
        return Na__SiTree__CategoryWords.get(key);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Row's Name Read Into Parts ({ parts, context, library, id }), or null As Saved
    // ------------------------------------------------------------
    // HELPER FUNCTION | The Text a Node's Row Shows (what the search looks in, with the saved name)
    // ------------------------------------------------------------
    const Na__SiTree__ShownTexts = new Map();
    function Na__SiTree__ShownText(node) {
        let text = Na__SiTree__ShownTexts.get(node.id);
        if (text !== undefined) return text;
        let read = Na__SiTree__RoleRead(node) || (node.name ? Na__SiTree__ReadName(node.name, node) : null);
        if (!read && !node.name && (Na__SiTree__Opt('names') || 'readable') !== 'saved') read = Na__SiName__LiveRootRead(node.id);   // <-- "Scheme-01 design phase", or "Model" with no phase (V2)
        if (!read && !node.name && (Na__SiTree__Opt('names') || 'readable') !== 'saved') read = Na__SiName__Unnamed(node.type);
        text = read ? Na__SiName__Text(read) : Na__SiTree__NameOf(node);
        Na__SiTree__ShownTexts.set(node.id, text);
        return text;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Which Column Carries the Share Bar (F29)
    // ------------------------------------------------------------
    // The sort column; in the model's own order (or sorted by name) the Size by
    // column when it is shown, else TRIS, so the weight always shows at a glance.
    // ------------------------------------------------------------
    function Na__SiTree__BarKey(columns) {
        const sortKey = String(Na__SiTree__Opt('tree.sort') || '').split(':')[0];
        if (columns.some((c) => c.key === sortKey)) return sortKey;
        const sizeBy = Na__SiTree__Opt('sizeBy');
        const bySize = columns.find((c) => c.field === sizeBy || c.key === sizeBy || (sizeBy === 'triangles' && c.key === 'tris'));
        if (bySize) return bySize.key;
        return columns.some((c) => c.key === 'tris') ? 'tris' : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Model Root Reads as Its Role (V1: ValeVision's roots have no name)
    // ------------------------------------------------------------
    function Na__SiTree__RoleRead(node) {
        if (!node || (Na__SiTree__Opt('names') || 'readable') === 'saved') return null;
        const ctx = Na__SiTree__State.ctx;
        return ctx && ctx.link ? Na__SiName__RoleRead(ctx.link.object(node.id)) : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does the Saved Name Hold the Term in Its Own Words (not only its category's)?
    // ------------------------------------------------------------
    // "TrueVision__MainBuildingModel__Existing__MeshRoot" holds "existing"
    // only because its parent does: searching "existing" finds the parent,
    // not every root under it. As saved, the saved name is all there is.
    // ------------------------------------------------------------
    function Na__SiTree__OwnSavedMatch(node, term) {
        const saved = Na__SiTree__NameOf(node).toLowerCase();
        if (!saved.includes(term)) return false;
        if ((Na__SiTree__Opt('names') || 'readable') === 'saved') return true;
        const parent = node.parentId ? Na__SiTree__Node(node.parentId) : null;
        return !(parent && parent.name && parent.name.toLowerCase().includes(term));
    }
    // ------------------------------------------------------------


    function Na__SiTree__ReadName(rawName, node) {
        if ((Na__SiTree__Opt('names') || 'readable') === 'saved') return null;
        if (!rawName) return null;
        return Na__SiName__Read(rawName, node && node.depth > 3 ? Na__SiTree__CategoryWordsOf(node.category) : '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Figures a Row Shows (subtree, rolled up, or a group's sum)
    // ------------------------------------------------------------
    function Na__SiTree__Figures(rowId) {
        const state = Na__SiTree__State;
        if (state.aggs.has(rowId))   return state.aggs.get(rowId).figures;
        if (state.groups.has(rowId)) return state.groups.get(rowId).figures;
        const node = Na__SiTree__Node(rowId);
        return node ? (node.sub || node.own || {}) : {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Sum Figures
    // ------------------------------------------------------------
    function Na__SiTree__Sum(list, pick) {
        const out = {};
        list.forEach((item) => {
            const f = pick(item) || {};
            Object.keys(f).forEach((k) => { if (typeof f[k] === 'number') out[k] = (out[k] || 0) + f[k]; });
        });
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Node Ids a Row Stands For
    // ------------------------------------------------------------
    function Na__SiTree__IdsOfRow(rowId) {
        const state = Na__SiTree__State;
        if (state.aggs.has(rowId))   return state.aggs.get(rowId).members.slice();
        if (state.groups.has(rowId)) return state.groups.get(rowId).members.slice();
        return [rowId];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Node's Material Names
    // ------------------------------------------------------------
    function Na__SiTree__MaterialNames(node) {
        const snap = Na__SiTree__State.snapshot;
        const ids  = node.materialIds || [];
        if (snap && snap.materials && typeof snap.materials.get === 'function') {
            return ids.map((id) => { const m = snap.materials.get(id); return (m && m.name) || 'Unnamed material'; });
        }
        const ctx    = Na__SiTree__State.ctx;
        const object = ctx ? ctx.link.object(node.id) : null;
        const list   = object ? (Array.isArray(object.material) ? object.material : [object.material]) : [];
        return list.filter(Boolean).map((m) => m.name || 'Unnamed material');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Node's Storey in Plain Words, or Null (the data layer reads it from the category)
    // ------------------------------------------------------------
    function Na__SiTree__StoreyOf(node) {
        return node.storey || null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Which Nodes Pass the Search and the Filter
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Does a Node Pass the Filter Itself?
    // ------------------------------------------------------------
    function Na__SiTree__PassesFilter(node) {
        const ctx    = Na__SiTree__State.ctx;
        const types  = Na__SiTree__Opt('filter.types');
        const hidden = Na__SiTree__Opt('filter.hidden') || 'show';
        const empty  = Na__SiTree__Opt('filter.emptyGroups') || 'show';
        if (Array.isArray(types) && types.length > 0 && !types.includes(node.family)) return false;
        if (Na__SiTree__Opt('includeAppObjects') === false && node.isAppObject) return false;
        if (hidden === 'hide' && ctx && !ctx.link.isVisible(node.id)) return false;
        if (empty === 'hide' && node.family === 'group' && (!node.childIds || node.childIds.length === 0)) return false;
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is Any Filter On?
    // ------------------------------------------------------------
    function Na__SiTree__FilterOn() {
        const types = Na__SiTree__Opt('filter.types');
        return (Array.isArray(types) && types.length > 0)
            || (Na__SiTree__Opt('filter.hidden') || 'show') === 'hide'
            || (Na__SiTree__Opt('filter.emptyGroups') || 'show') === 'hide'
            || Na__SiTree__Opt('includeAppObjects') === false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Work Out Which Nodes Show: the Passing Ones and Their Ancestors
    // ------------------------------------------------------------
    // Returns { show: Set|null, matches: Set|null }. null means everything.
    // A hidden node (filter 'hide') takes its subtree with it.
    // ------------------------------------------------------------
    function Na__SiTree__WorkOutShown() {
        const state  = Na__SiTree__State;
        const snap   = state.snapshot;
        const term   = String(Na__SiTree__Opt('search') || '').trim().toLowerCase();
        const filter = Na__SiTree__FilterOn();
        if (!snap || (!term && !filter)) return { show : null, matches : null };

        const hiddenMode = (Na__SiTree__Opt('filter.hidden') || 'show') === 'hide';
        const ctx        = state.ctx;
        const blocked    = new Set();                                          // <-- hidden subtrees under filter 'hide'
        const show       = new Set();
        const matches    = term ? new Set() : null;

        snap.order.forEach((id) => {
            const node = snap.nodes.get(id);
            if (!node) return;
            if (node.parentId && blocked.has(node.parentId)) { blocked.add(id); return; }
            if (hiddenMode && ctx && !ctx.link.isVisible(id) && id !== snap.rootId) { blocked.add(id); return; }
            if (!Na__SiTree__PassesFilter(node) && id !== snap.rootId) return;
            if (term && !Na__SiTree__ShownText(node).toLowerCase().includes(term) && !Na__SiTree__OwnSavedMatch(node, term)) return;   // <-- What the row shows, or its own words in the saved name
            if (matches) matches.add(id);
            let current = node;
            while (current && !show.has(current.id)) {
                show.add(current.id);
                current = current.parentId ? snap.nodes.get(current.parentId) : null;
            }
        });
        return { show, matches };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Visible Rows
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Sort Row Items by the Sort Column (or Keep the Model's Order)
    // ------------------------------------------------------------
    function Na__SiTree__SortItems(items) {
        const sort = String(Na__SiTree__Opt('tree.sort') || '');
        if (!sort) return items;
        const [key, dir] = sort.split(':');
        const sign = dir === 'asc' ? 1 : -1;
        if (key === 'name') {
            return items.slice().sort((a, b) => sign * -1 * String(a.name).localeCompare(String(b.name), 'en-GB', { numeric : true }));
        }
        const column = Na__SiTree__COLUMNS.find((c) => c.key === key);
        if (!column) return items;
        return items.slice().sort((a, b) => sign * ((Na__SiTree__Figures(a.id)[column.field] || 0) - (Na__SiTree__Figures(b.id)[column.field] || 0)));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Node's Children as Row Items, Instances Rolled Up
    // ------------------------------------------------------------
    function Na__SiTree__ChildItems(node, shown) {
        const state    = Na__SiTree__State;
        const rollUp   = Na__SiTree__Opt('tree.rollUpInstances') !== false;
        const minCount = (state.ctx && state.ctx.config && state.ctx.config.SceneInspector__Tree__InstanceMinCount) || 2;
        const items    = [];
        const buckets  = new Map();

        (node.childIds || []).forEach((childId) => {
            if (shown && !shown.has(childId)) return;
            const child = Na__SiTree__Node(childId);
            if (!child) return;
            const instanceLike = Na__SiTree__INSTANCE_RE.test(child.name || '') || (!child.name && child.family !== 'group');
            if (!rollUp || !instanceLike) { items.push({ id : childId, name : Na__SiTree__NameOf(child), kind : 'node' }); return; }
            const base = (child.name || '').replace(Na__SiTree__INSTANCE_RE, '').replace(/_+$/, '');
            const key  = base + '\u0000' + child.type;
            if (!buckets.has(key)) {
                const item = { id : 'agg:' + node.id + ':' + key, name : base || ('(' + child.type + ')'), kind : 'agg', members : [], type : child.type, family : child.family };
                buckets.set(key, item);
                items.push(item);
            }
            buckets.get(key).members.push(childId);
        });

        const out = [];
        items.forEach((item) => {
            if (item.kind !== 'agg') { out.push(item); return; }
            if (item.members.length < minCount) {
                item.members.forEach((id) => out.push({ id, name : Na__SiTree__NameOf(Na__SiTree__Node(id)), kind : 'node' }));
                return;
            }
            state.aggs.set(item.id, {
                members : item.members,
                name    : item.name,
                type    : item.type,
                family  : item.family,
                figures : Na__SiTree__Sum(item.members, (id) => { const n = Na__SiTree__Node(id); return n && (n.sub || n.own); })
            });
            out.push(item);
        });
        return Na__SiTree__SortItems(out);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Walk the Hierarchy Into Rows
    // ------------------------------------------------------------
    function Na__SiTree__WalkHierarchy(rows, nodeId, depth, shown, searching) {
        const state = Na__SiTree__State;
        const node  = Na__SiTree__Node(nodeId);
        if (!node) return;
        const items    = Na__SiTree__ChildItems(node, shown);
        const hasKids  = items.length > 0;
        const forced   = searching && hasKids && shown && items.some((it) => it.kind === 'node' ? shown.has(it.id) : true) && !(state.matches && state.matches.has(nodeId));
        const expanded = hasKids && (state.expanded.has(nodeId) || forced);
        rows.push({ id : nodeId, depth, kind : 'node', hasKids, expanded });
        if (!expanded) return;

        items.forEach((item) => {
            if (item.kind === 'node') {
                Na__SiTree__WalkHierarchy(rows, item.id, depth + 1, shown, searching);
                return;
            }
            const aggExpanded = state.expanded.has(item.id);
            rows.push({ id : item.id, depth : depth + 1, kind : 'agg', hasKids : true, expanded : aggExpanded });
            if (aggExpanded) item.members.forEach((memberId) => Na__SiTree__WalkHierarchy(rows, memberId, depth + 2, shown, searching));
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Key a Node Is Grouped Under (one or several)
    // ------------------------------------------------------------
    function Na__SiTree__GroupKeys(node, mode) {
        if (mode === 'type')       return [Na__SiTree__FAMILY_WORDS[node.family] || node.type];
        if (mode === 'category')   return [node.categoryLabel || 'Outside any category'];
        if (mode === 'storey')     return [Na__SiTree__StoreyOf(node) || 'No storey'];
        if (mode === 'libraryAsset') return [node.libraryAssetLabel || 'Not a library asset'];
        if (mode === 'material')   { const names = Na__SiTree__MaterialNames(node); return names.length ? Array.from(new Set(names)) : ['No material']; }
        return ['All'];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Group the Meshes and Lines Into Rows
    // ------------------------------------------------------------
    function Na__SiTree__WalkGroups(rows, mode, shown) {
        const state = Na__SiTree__State;
        const snap  = state.snapshot;
        const byKey = new Map();
        snap.order.forEach((id) => {
            const node = snap.nodes.get(id);
            if (!node || !Na__SiTree__RENDERABLE.has(node.family)) return;
            if (shown && !shown.has(id)) return;
            Na__SiTree__GroupKeys(node, mode).forEach((key) => {
                if (!byKey.has(key)) byKey.set(key, []);
                byKey.get(key).push(id);
            });
        });

        const items = Array.from(byKey.entries()).map(([key, members]) => {
            const id = 'grp:' + mode + ':' + key;
            state.groups.set(id, {
                label   : key,
                members,
                figures : Na__SiTree__Sum(members, (m) => { const n = Na__SiTree__Node(m); return n && n.own; })
            });
            return { id, name : key, kind : 'group', members };
        });
        const sorted = String(Na__SiTree__Opt('tree.sort') || '') ? Na__SiTree__SortItems(items)
            : items.sort((a, b) => (Na__SiTree__Figures(b.id).triangles || 0) - (Na__SiTree__Figures(a.id).triangles || 0));

        sorted.forEach((item) => {
            const expanded = state.expanded.has(item.id);
            rows.push({ id : item.id, depth : 0, kind : 'group', hasKids : item.members.length > 0, expanded });
            if (!expanded) return;
            const members = Na__SiTree__SortItems(item.members.map((m) => ({ id : m, name : Na__SiTree__NameOf(Na__SiTree__Node(m)), kind : 'node' })));
            members.forEach((m) => rows.push({ id : m.id, depth : 1, kind : 'node', hasKids : false, expanded : false, inGroup : item.id }));
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Work Out Every Visible Row Again, Then Paint
    // ------------------------------------------------------------
    function Na__SiTree__Rebuild() {
        const state = Na__SiTree__State;
        state.aggs.clear();
        state.groups.clear();
        const rows = [];
        if (state.snapshot && state.snapshot.nodes) {
            const { show, matches } = Na__SiTree__WorkOutShown();
            state.matches = matches;
            const mode = Na__SiTree__Opt('tree.groupBy') || 'hierarchy';
            if (mode === 'hierarchy') Na__SiTree__WalkHierarchy(rows, state.snapshot.rootId, 0, show, Boolean(matches));
            else                      Na__SiTree__WalkGroups(rows, mode, show);
            if (state.ctx) {
                const total = state.snapshot.nodes.size;
                state.ctx.status(matches ? (matches.size.toLocaleString('en-GB') + ' of ' + total.toLocaleString('en-GB')) : '');
            }
        }
        state.rows = rows;
        state.rowIndex = new Map(rows.map((row, i) => [row.id + (row.inGroup ? '@' + row.inGroup : ''), i]));
        Na__SiTree__PaintEmpty();
        Na__SiTree__SchedulePaint(true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Index of a Row by Node Id (first place it shows)
    // ------------------------------------------------------------
    function Na__SiTree__IndexOf(id) {
        const state = Na__SiTree__State;
        if (state.rowIndex.has(id)) return state.rowIndex.get(id);
        for (let i = 0; i < state.rows.length; i++) if (state.rows[i].id === id) return i;
        return -1;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Painting (only the rows in view)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Format a Figure for a Column
    // ------------------------------------------------------------
    function Na__SiTree__Format(column, value) {
        const ctx = Na__SiTree__State.ctx;
        if (!ctx) return String(value || 0);
        if (column.kind === 'bytes') return ctx.format.mbNumber ? ctx.format.mbNumber(value || 0) : ctx.format.bytes(value || 0);   // <-- The unit is in the header
        return ctx.format.count(value || 0);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Row's HTML
    // ------------------------------------------------------------
    function Na__SiTree__RowHtml(row, index, top, columns, selected, totals, sortKey) {
        const state = Na__SiTree__State;
        let name, family, chip = '', glyph, eye = '', title, read = null, node = null, lib = '', app = '';

        if (row.kind === 'group') {
            const g = state.groups.get(row.id);
            name   = g ? g.label : row.id;
            family = 'group';
            chip   = g ? '<span class="na-si-tree__chip">' + g.members.length.toLocaleString('en-GB') + '</span>' : '';
            title  = name;
        } else if (row.kind === 'agg') {
            const a = state.aggs.get(row.id);
            name   = a ? a.name : row.id;
            family = a ? a.family : 'other';
            chip   = a ? '<span class="na-si-tree__chip">x ' + a.members.length.toLocaleString('en-GB') + '</span>' : '';
            title  = name + ' (' + (a ? a.members.length : 0) + ' instances)';
            read   = Na__SiTree__ReadName(name, a ? Na__SiTree__Node(a.members[0]) : null);
        } else {
            node   = Na__SiTree__Node(row.id);
            name   = node ? Na__SiTree__NameOf(node) : row.id;
            family = node ? node.family : 'other';
            if (node && node.family === 'instanced' && node.instances > 1) chip = '<span class="na-si-tree__chip">x ' + node.instances.toLocaleString('en-GB') + '</span>';
            title  = name + (node ? ' (' + node.type + ')' : '');
            read   = Na__SiTree__RoleRead(node) || (node && node.name ? Na__SiTree__ReadName(node.name, node) : null);
            if (read && node && !node.name) {
                name = read.parts[0];                                          // <-- A root read by its role
            } else if (node && !node.name && Na__SiName__LiveRootRead(node.id)) {
                read = Na__SiName__LiveRootRead(node.id);                      // <-- The model's own root: "Scheme-01 design phase", or "Model" (V2)
                name = read.parts[0];
            } else if (node && !node.name && (Na__SiTree__Opt('names') || 'readable') !== 'saved') {
                read = Na__SiName__Unnamed(node.type);                         // <-- "Scene"; "(no name)" with its type, muted
            }
            const code = node && node.libraryAsset && node.libraryAsset.code ? node.libraryAsset.code : (read && read.library);
            const parent = node && node.parentId ? Na__SiTree__Node(node.parentId) : null;
            const parentCode = parent && parent.libraryAsset ? parent.libraryAsset.code : null;
            if (code && code !== parentCode) lib = '<span class="na-si-tree__lib" title="Library asset ' + Na__SiTree__Esc(code) + '">' + Na__SiTree__Esc(code) + '</span>';
            if (node && node.isAppObject && !(parent && parent.isAppObject)) app = '<span class="na-si-tree__chip na-si-tree__chip--app" title="An object the app adds, not part of the model">App</span>';
        }
        if (read && row.dupId) read = { ...read, context : (read.context ? read.context + ' ' : '') + '#' + row.dupId };

        // THE EYE | Own flag, greyed when an ancestor hides it
        if (row.kind === 'node' && state.ctx) {
            const own   = state.ctx.link.isVisible(row.id);
            const shown = own && state.ctx.link.isShown(row.id);
            eye = '<button type="button" class="na-si-tree__eye' + (own ? '' : ' is-off') + (own && !shown ? ' is-inherited' : '') + '" data-act="eye" tabindex="-1" aria-label="' + (own ? 'Hide' : 'Show') + '">'
                + Na__SiIcon__Get(own ? 'Visible' : 'Hidden', 14) + '</button>';
        } else if (row.kind === 'agg' && state.ctx) {
            const a  = state.aggs.get(row.id);
            const on = a ? a.members.some((id) => state.ctx.link.isVisible(id)) : true;
            eye = '<button type="button" class="na-si-tree__eye' + (on ? '' : ' is-off') + '" data-act="eye" tabindex="-1" aria-label="' + (on ? 'Hide all' : 'Show all') + '">'
                + Na__SiIcon__Get(on ? 'Visible' : 'Hidden', 14) + '</button>';
        } else {
            eye = '<span class="na-si-tree__eye-space"></span>';
        }

        let label = Na__SiTree__Esc(name);
        const term = String(Na__SiTree__Opt('search') || '').trim();
        const shown = term && row.kind === 'node' && node && state.matches && state.matches.has(row.id) ? Na__SiTree__ShownText(node) : '';
        const shownAt = shown ? shown.toLowerCase().indexOf(term.toLowerCase()) : -1;
        const savedAt = shown && shownAt < 0 ? name.toLowerCase().indexOf(term.toLowerCase()) : -1;
        if (shownAt >= 0 || savedAt >= 0) {                                    // <-- The readable name when the match is in it; else the saved one; marked, cut round the match
            const match = shownAt >= 0 ? { text : shown, at : shownAt, length : term.length, term, read } : { text : name, at : savedAt, length : term.length };
            label = match.read ? Na__SiName__FitMatch(match.read, term, null) : Na__SiName__MatchHtml(match.text, match.at, match.length, null);
            state.paintReads[index] = { match };
        } else if (read) {
            label = Na__SiName__Html(read, null);                               // <-- Whole first; Paint cuts it in the middle if it does not fit
            state.paintReads[index] = read;
        } else {
            state.paintReads[index] = { parts : [name], context : '' };
        }

        const fold = row.hasKids
            ? '<button type="button" class="na-si-tree__fold' + (row.expanded ? ' is-open' : '') + '" data-act="fold" tabindex="-1" aria-label="' + (row.expanded ? 'Fold' : 'Unfold') + '">' + Na__SiIcon__Get('Chevron', 12) + '</button>'
            : '<span class="na-si-tree__fold-space"></span>';

        const figures = Na__SiTree__Figures(row.id);
        const cells = columns.map((column) => {
            const value = figures[column.field] || 0;
            let bar = '';
            if (column.key === sortKey && totals && totals[column.field] > 0) {
                const pct = Math.max(0, Math.min(100, 100 * value / totals[column.field]));
                bar = '<i class="na-si-tree__bar" style="width:' + pct.toFixed(1) + '%"></i>';
            }
            return '<span class="na-si-tree__num' + (value ? '' : ' is-zero') + '">' + Na__SiTree__Format(column, value) + bar + '</span>';
        }).join('');

        const dim = state.ctx && row.kind === 'node' && (Na__SiTree__Opt('filter.hidden') || 'show') === 'dim' && !state.ctx.link.isShown(row.id);
        const cls = 'na-si-tree__row na-si-tree__row--' + row.kind
            + (selected ? ' is-selected' : '')
            + (state.cursor === row.id ? ' is-cursor' : '')
            + (dim ? ' is-dim' : '')
            + (state.flashId === row.id ? ' is-flash' : '');

        return '<div class="' + cls + '" role="treeitem" aria-level="' + (row.depth + 1) + '"'
            + (row.hasKids ? ' aria-expanded="' + row.expanded + '"' : '')
            + ' aria-selected="' + selected + '" data-i="' + index + '" style="top:' + top + 'px" title="' + Na__SiTree__Esc(read ? Na__SiName__Text(read) + '\n' + title : title) + '">'
            + '<span class="na-si-tree__name" style="padding-left:' + (4 + row.depth * Na__SiTree__INDENT_PX) + 'px">'
            + fold + eye + '<span class="na-si-tree__glyph na-si-tree__glyph--' + family + '">' + Na__SiIcon__ForFamily(family, 14) + '</span>'
            + lib + '<span class="na-si-tree__label" data-i="' + index + '">' + label + '</span>' + chip + app + '</span>'
            + cells + '</div>';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint the Header (columns, the sort arrow)
    // ------------------------------------------------------------
    function Na__SiTree__PaintHeader() {
        const state = Na__SiTree__State;
        if (!state.headCols) return;
        const columns = Na__SiTree__Columns();
        const [sortKey, sortDir] = String(Na__SiTree__Opt('tree.sort') || '').split(':');
        state.headKeys = columns.map((c) => c.key).join(',');                  // <-- What the header shows, for the rows to check
        state.root.style.setProperty('--na-si-tree-cols', columns.length);
        const shell = state.root.closest('#naSceneInspector');                  // <-- The window's tree pane grows with its columns (F31)
        if (shell) shell.style.setProperty('--na-si-tree-extra-cols', Math.max(0, columns.length - 2));
        const allHidden = state.ctx && state.ctx.link.isEverythingHidden ? state.ctx.link.isEverythingHidden() : false;
        state.headCols.innerHTML = '<button type="button" class="na-si-tree__eye na-si-tree__eye--all' + (allHidden ? ' is-off' : '') + '" data-act="eyeAll" aria-label="'
            + (allHidden ? 'Show everything again' : 'Hide everything') + '" title="' + (allHidden ? 'Show everything again' : 'Hide everything') + '">'
            + Na__SiIcon__Get(allHidden ? 'Hidden' : 'Visible', 14) + '</button>'
            + '<button type="button" class="na-si-tree__head-cell na-si-tree__head-cell--name' + (sortKey === 'name' ? ' is-sorted' : '') + '" data-sort="name">Name'
            + (sortKey === 'name' ? (sortDir === 'asc' ? ' ↓' : ' ↑') : '') + '</button>'
            + columns.map((c) => '<button type="button" class="na-si-tree__head-cell' + (sortKey === c.key ? ' is-sorted' : '') + '" data-sort="' + c.key + '" title="' + c.label + ': press to sort">'
                + c.short + (sortKey === c.key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '') + '</button>').join('');
    }
    // ------------------------------------------------------------


    // FUNCTION | Paint the Rows in View
    // ------------------------------------------------------------
    function Na__SiTree__Paint() {
        const state = Na__SiTree__State;
        state.paintQueued = false;
        if (!state.scroll || !state.ctx) return;
        const rowH     = Na__SiTree__RowHeight();
        const total    = state.rows.length;
        const win      = state.ctx.win || window;
        const scroller = state.scroll.clientHeight > 0 && /auto|scroll/.test(win.getComputedStyle(state.scroll).overflowY);   // <-- Unstyled (a new window's sheets still loading) it is not one yet
        const height   = scroller ? state.scroll.clientHeight : Math.min(state.scroll.clientHeight || 400, win.innerHeight || 900);
        const overscan = (state.ctx.config && state.ctx.config.SceneInspector__Tree__OverscanRows) || 12;
        state.spacer.style.height = (total * rowH) + 'px';
        if (state.revealOnPaint && scroller) {                                 // <-- Moved between homes: the scroll was lost, the selected row comes back into view
            state.revealOnPaint = false;
            const chosen = new Set(state.ctx.selection.get());
            const at = chosen.size ? state.rows.findIndex((row) => chosen.has(row.id)) : -1;
            if (at >= 0) Na__SiTree__ScrollTo(at, true); else state.scroll.scrollTop = state.lastScrollTop || 0;
        }
        state.lastScrollTop = state.scroll.scrollTop;
        const first    = Math.max(0, Math.floor(state.scroll.scrollTop / rowH) - overscan);
        const last     = Math.min(total, Math.ceil((state.scroll.scrollTop + height) / rowH) + overscan);

        state.root.style.setProperty('--na-si-tree-row-h', rowH + 'px');

        const columns  = Na__SiTree__Columns();
        if (state.headKeys !== columns.map((c) => c.key).join(',')) Na__SiTree__PaintHeader();   // <-- The window's width changes the default columns: the header follows the rows
        const selected = new Set(state.ctx.selection.get());
        const snap     = state.snapshot;
        const rootNode = snap ? snap.nodes.get(snap.rootId) : null;
        const totals   = rootNode ? rootNode.sub : null;
        const sortKey  = Na__SiTree__BarKey(columns);

        state.phaseRootId = Na__SiSeam__PhaseRootUuid();
        state.phaseLabel  = Na__SiSeam__PhaseLabel();

        // SAME READING | Sibling rows in view that read the same get their id ("#38314811")
        Na__SiTree__MarkDuplicates(first, last);

        let html = '';
        state.paintReads = {};
        for (let i = first; i < last; i++) {
            const row = state.rows[i];
            const ids = Na__SiTree__IdsOfRow(row.id);
            const isSel = ids.length > 0 && ids.every((id) => selected.has(id));
            html += Na__SiTree__RowHtml(row, i, i * rowH, columns, isSel, totals, sortKey);
        }
        state.rowsHost.innerHTML = html;
        Na__SiTree__FitNames();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Mark Rows in View That Read the Same as a Sibling
    // ------------------------------------------------------------
    function Na__SiTree__MarkDuplicates(first, last) {
        const state = Na__SiTree__State;
        const seen  = new Map();                                               // <-- parent + reading -> rows
        for (let i = first; i < last; i++) {
            const row = state.rows[i];
            row.dupId = null;
            if (row.kind !== 'node') continue;
            const node = Na__SiTree__Node(row.id);
            const read = node && node.name ? Na__SiTree__ReadName(node.name, node) : null;
            if (!read) continue;
            const key = (node.parentId || '') + '\u0000' + Na__SiName__Text(read);
            if (!seen.has(key)) seen.set(key, []);
            seen.get(key).push({ row, node, read });
        }
        seen.forEach((list) => {
            if (list.length < 2) return;
            list.forEach(({ row, node, read }) => { row.dupId = read.id || String(node.id).slice(0, 8); });
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cut the Names That Do Not Fit, in the Middle (one layout read for them all)
    // ------------------------------------------------------------
    function Na__SiTree__FitNames() {
        const state  = Na__SiTree__State;
        const labels = state.rowsHost.querySelectorAll('.na-si-tree__label[data-i]');
        if (!labels.length) return;
        const doc   = state.rowsHost.ownerDocument;
        const win   = doc.defaultView || window;
        const font  = win.getComputedStyle(labels[0]).font;
        const chipOf = (el) => { const c = el.previousElementSibling; return c && c.classList.contains('na-si-tree__lib') ? c : null; };
        const sizes = Array.from(labels, (el) => { const c = chipOf(el); return [el.clientWidth, el.scrollWidth, c ? c.offsetWidth + 4 : 0]; });   // <-- Reads only: one layout
        labels.forEach((el, k) => {
            const [width, needed, chipPx] = sizes[k];
            if (needed <= width + 0.5) return;
            const read = state.paintReads[el.dataset.i];
            if (!read) return;
            if (read.match) {
                const m = read.match;
                el.innerHTML = m.read ? Na__SiName__FitMatch(m.read, m.term, { doc, font, widthPx : width - 6 }) : Na__SiName__MatchHtml(m.text, m.at, m.length, { doc, font, widthPx : width - 2 });
                return;
            }
            let cut = Na__SiName__Fit(read, { doc, font, widthPx : width - 6 }); // <-- 6 px for the separators' margins against the measured spaces
            if (cut.lastCut && chipPx) {                                       // <-- The library chip gives way before the last part is cut (its code stays in the tip)
                chipOf(el).hidden = true;
                cut = Na__SiName__Fit(read, { doc, font, widthPx : width + chipPx - 6 });
            }
            el.innerHTML = cut.html;
        });
        // A SECOND PASS | A row the measure misjudged (a font not yet in) is cut again by what it overflows
        const still = Array.from(labels).filter((el) => !state.paintReads[el.dataset.i] || state.paintReads[el.dataset.i].match ? false : el.scrollWidth > el.clientWidth + 0.5)
            .map((el) => [el, el.clientWidth - (el.scrollWidth - el.clientWidth) - 8]);
        still.forEach(([el, widthPx]) => { el.innerHTML = Na__SiName__Fit(state.paintReads[el.dataset.i], { doc, font, widthPx }).html; });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint on the Panel's Next Frame (once, however many ask)
    // ------------------------------------------------------------
    function Na__SiTree__SchedulePaint(withHeader) {
        const state = Na__SiTree__State;
        if (withHeader) Na__SiTree__PaintHeader();
        if (state.paintQueued || !state.ctx) return;
        state.paintQueued = true;
        const win = state.ctx.win || window;
        win.requestAnimationFrame(Na__SiTree__Paint);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show "Nothing Matches" When the Search or Filter Leaves Nothing
    // ------------------------------------------------------------
    function Na__SiTree__PaintEmpty() {
        const state = Na__SiTree__State;
        if (!state.empty) return;
        const term    = String(Na__SiTree__Opt('search') || '').trim();
        const nothing = state.snapshot && (state.rows.length === 0 || (state.matches && state.matches.size === 0));
        state.empty.hidden = !nothing;
        if (!nothing) return;
        state.empty.innerHTML = '';
        const ctx  = state.ctx;
        const text = ctx.el('span', null, term ? 'Nothing matches ‘' + term + '’' : 'Nothing passes the filter');
        const clear = ctx.el('button', 'na-si-tree__empty-clear', 'Clear');
        clear.type = 'button';
        clear.addEventListener('click', () => {
            ctx.options.set('search', '');
            ctx.options.set('filter.types', []);
            ctx.options.set('filter.hidden', 'show');
            ctx.options.set('filter.emptyGroups', 'show');
        });
        state.empty.appendChild(text);
        state.empty.appendChild(clear);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Bring a Row Into View (to the middle when it was out of sight)
    // ------------------------------------------------------------
    function Na__SiTree__ScrollTo(index, centre) {
        const state = Na__SiTree__State;
        if (index < 0 || !state.scroll) return;
        const rowH   = Na__SiTree__RowHeight();
        const top    = index * rowH;
        const height = state.scroll.clientHeight || 400;
        const view   = state.scroll.scrollTop;
        if (centre && (top < view || top + rowH > view + height)) {
            state.scroll.scrollTop = Math.max(0, top - height / 2 + rowH / 2);
        } else if (top < view) {
            state.scroll.scrollTop = top;
        } else if (top + rowH > view + height) {
            state.scroll.scrollTop = top + rowH - height;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Folding, Selecting, the Eye
// -----------------------------------------------------------------------------

    // FUNCTION | Fold or Unfold a Row
    // ------------------------------------------------------------
    function Na__SiTree__Toggle(rowId, open) {
        const state = Na__SiTree__State;
        const want  = typeof open === 'boolean' ? open : !state.expanded.has(rowId);
        if (want) state.expanded.add(rowId); else state.expanded.delete(rowId);
        Na__SiTree__Rebuild();
    }
    // ------------------------------------------------------------


    // FUNCTION | Unfold Every Node Down to a Depth (0 folds all; Infinity unfolds all)
    // ------------------------------------------------------------
    function Na__SiTree__ExpandToDepth(depth) {
        const state = Na__SiTree__State;
        const snap  = state.snapshot;
        state.expanded.clear();
        if (snap && snap.nodes) {
            snap.nodes.forEach((node) => {
                if (node.depth < depth && node.childIds && node.childIds.length) state.expanded.add(node.id);
            });
        }
        Na__SiTree__Rebuild();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Unfold the Ancestors of a Node So Its Row Exists
    // ------------------------------------------------------------
    function Na__SiTree__Reveal(id) {
        const state = Na__SiTree__State;
        let node = Na__SiTree__Node(id);
        let changed = false;
        while (node && node.parentId) {
            if (!state.expanded.has(node.parentId)) { state.expanded.add(node.parentId); changed = true; }
            node = Na__SiTree__Node(node.parentId);
        }
        // A rolled-up row hides its instances: unfold it too
        const child = Na__SiTree__Node(id);
        if (child && child.parentId && (Na__SiTree__INSTANCE_RE.test(child.name || '') || !child.name)) {
            const base = (child.name || '').replace(Na__SiTree__INSTANCE_RE, '').replace(/_+$/, '');
            const aggId = 'agg:' + child.parentId + ':' + base + '\u0000' + child.type;
            if (!state.expanded.has(aggId)) { state.expanded.add(aggId); changed = true; }
        }
        return changed;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Select a Row from a Click (Ctrl adds, Shift takes the range)
    // ------------------------------------------------------------
    function Na__SiTree__SelectFromRow(index, event) {
        const state = Na__SiTree__State;
        const row   = state.rows[index];
        if (!row || !state.ctx) return;
        const ids   = Na__SiTree__IdsOfRow(row.id);
        const ctx   = state.ctx;

        if (event && event.shiftKey && state.anchor) {
            const from = Na__SiTree__IndexOf(state.anchor);
            if (from >= 0) {
                const [a, b] = from < index ? [from, index] : [index, from];
                const range = [];
                for (let i = a; i <= b; i++) range.push(...Na__SiTree__IdsOfRow(state.rows[i].id));
                state.cursor = row.id;
                ctx.selection.set(range, 'tree');
                return;
            }
        }
        if (event && (event.ctrlKey || event.metaKey)) {
            const current = new Set(ctx.selection.get());
            const allIn   = ids.every((id) => current.has(id));
            ids.forEach((id) => { if (allIn) current.delete(id); else current.add(id); });
            state.cursor = row.id;
            state.anchor = row.id;
            ctx.selection.set(Array.from(current), 'tree');
            return;
        }
        state.cursor = row.id;
        state.anchor = row.id;
        ctx.selection.set(ids, 'tree');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Eye: Hide or Show What a Row Stands For
    // ------------------------------------------------------------
    function Na__SiTree__ToggleEye(index) {
        const state = Na__SiTree__State;
        const row   = state.rows[index];
        if (!row || !state.ctx) return;
        const ids = Na__SiTree__IdsOfRow(row.id);
        const anyOn = ids.some((id) => state.ctx.link.isVisible(id));
        if (anyOn) state.ctx.link.hide(ids); else state.ctx.link.show(ids);
        if ((Na__SiTree__Opt('filter.hidden') || 'show') === 'hide') Na__SiTree__Rebuild();
        else Na__SiTree__SchedulePaint(false);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Move the Keyboard Cursor (and the Selection) by a Number of Rows
    // ------------------------------------------------------------
    function Na__SiTree__MoveCursor(delta, absolute) {
        const state = Na__SiTree__State;
        if (state.rows.length === 0) return;
        const from  = state.cursor ? Na__SiTree__IndexOf(state.cursor) : -1;
        let index   = typeof absolute === 'number' ? absolute : (from < 0 ? 0 : from + delta);
        index = Math.max(0, Math.min(state.rows.length - 1, index));
        Na__SiTree__SelectFromRow(index, null);
        Na__SiTree__ScrollTo(index, false);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Events
// -----------------------------------------------------------------------------

    // HANDLER | A Press on a Row
    // ------------------------------------------------------------
    function Na__SiTree__OnRowsClick(event) {
        const state  = Na__SiTree__State;
        const rowEl  = event.target.closest ? event.target.closest('.na-si-tree__row') : null;
        if (!rowEl) return;
        const index  = Number(rowEl.getAttribute('data-i'));
        const action = event.target.closest('[data-act]');
        const row    = state.rows[index];
        if (!row) return;
        if (action && action.getAttribute('data-act') === 'fold') { Na__SiTree__Toggle(row.id); return; }
        if (action && action.getAttribute('data-act') === 'eye')  { Na__SiTree__ToggleEye(index); return; }
        Na__SiTree__SelectFromRow(index, event);
        state.scroll.focus({ preventScroll : true });
    }
    // ------------------------------------------------------------


    // HANDLER | A Double Press Frames the Row in 3D
    // ------------------------------------------------------------
    function Na__SiTree__OnRowsDblClick(event) {
        const state = Na__SiTree__State;
        const rowEl = event.target.closest ? event.target.closest('.na-si-tree__row') : null;
        if (!rowEl || event.target.closest('[data-act]')) return;
        const row = state.rows[Number(rowEl.getAttribute('data-i'))];
        if (row && state.ctx) state.ctx.link.frame(Na__SiTree__IdsOfRow(row.id));
    }
    // ------------------------------------------------------------


    // HANDLER | The Tree's Own Keys
    // ------------------------------------------------------------
    function Na__SiTree__OnKeyDown(event) {
        const state = Na__SiTree__State;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const pageRows = Math.max(1, Math.floor((state.scroll.clientHeight || 400) / Na__SiTree__RowHeight()) - 1);
        const index    = state.cursor ? Na__SiTree__IndexOf(state.cursor) : -1;
        const row      = index >= 0 ? state.rows[index] : null;
        let handled    = true;

        switch (event.key) {
            case 'ArrowDown' : Na__SiTree__MoveCursor(1);  break;
            case 'ArrowUp'   : Na__SiTree__MoveCursor(-1); break;
            case 'PageDown'  : Na__SiTree__MoveCursor(pageRows);  break;
            case 'PageUp'    : Na__SiTree__MoveCursor(-pageRows); break;
            case 'Home'      : Na__SiTree__MoveCursor(0, 0); break;
            case 'End'       : Na__SiTree__MoveCursor(0, state.rows.length - 1); break;
            case 'ArrowRight':
                if (!row) { Na__SiTree__MoveCursor(0, 0); break; }
                if (row.hasKids && !row.expanded) Na__SiTree__Toggle(row.id, true);
                else if (row.hasKids) Na__SiTree__MoveCursor(1);
                break;
            case 'ArrowLeft':
                if (!row) break;
                if (row.hasKids && row.expanded) { Na__SiTree__Toggle(row.id, false); break; }
                for (let i = index - 1; i >= 0; i--) {
                    if (state.rows[i].depth < row.depth) { Na__SiTree__MoveCursor(0, i); break; }
                }
                break;
            default: handled = false;
        }
        if (handled) { event.preventDefault(); event.stopPropagation(); }
    }
    // ------------------------------------------------------------


    // HANDLER | A Press on a Column Header Sorts (descending, ascending, the model's order)
    // ------------------------------------------------------------
    function Na__SiTree__OnHeaderClick(event) {
        const state = Na__SiTree__State;
        if (!state.ctx || !event.target.closest) return;
        if (event.target.closest('[data-act="eyeAll"]')) {
            if (state.ctx.link.isEverythingHidden()) state.ctx.link.showAll(); else state.ctx.link.hideEverything();
            Na__SiTree__SchedulePaint(true);
            return;
        }
        const cell  = event.target.closest('[data-sort]');
        if (!cell) return;
        const key = cell.getAttribute('data-sort');
        const [current, dir] = String(Na__SiTree__Opt('tree.sort') || '').split(':');
        let next = key + ':desc';
        if (current === key && dir === 'desc') next = key + ':asc';
        else if (current === key && dir === 'asc') next = '';
        state.ctx.options.set('tree.sort', next);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Listen on the Panel's Window (re-bound when the panel moves)
    // ------------------------------------------------------------
    function Na__SiTree__BindWindow() {
        const state = Na__SiTree__State;
        state.winOffs.forEach((off) => off());
        state.winOffs = [];
        const win = state.ctx && state.ctx.win;
        if (!win) return;
        const onResize = () => Na__SiTree__SchedulePaint(false);
        win.addEventListener('resize', onResize);
        state.winOffs.push(() => win.removeEventListener('resize', onResize));
        const fonts = win.document && win.document.fonts;                     // <-- A new window's web font arrives late: cut the names again when it has
        if (fonts && fonts.status !== 'loaded') {
            let live = true;
            fonts.ready.then(() => { if (live) Na__SiTree__SchedulePaint(false); });
            state.winOffs.push(() => { live = false; });
        }
        if (state.scroll && typeof win.ResizeObserver === 'function') {       // <-- A new window's stylesheets arrive late too: the list takes its real height then
            const watch = new win.ResizeObserver(() => Na__SiTree__SchedulePaint(false));
            watch.observe(state.scroll);
            state.winOffs.push(() => watch.disconnect());
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Columns Menu and the Header Controls
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Columns Menu (a checkbox per measure)
    // ------------------------------------------------------------
    function Na__SiTree__OpenColumnsMenu() {
        const state = Na__SiTree__State;
        const ctx   = state.ctx;
        if (!state.colsMenu) return;
        if (!state.colsMenu.hidden) { state.colsMenu.hidden = true; return; }
        state.colsMenu.innerHTML = '';
        const home  = Na__SiTree__HomeKey();
        const shown = Na__SiTree__Columns().map((c) => c.key);
        Na__SiTree__COLUMNS.forEach((column) => {
            const label = ctx.el('label', 'na-si-tree__cols-item');
            const box   = ctx.el('input');
            box.type    = 'checkbox';
            box.checked = shown.includes(column.key);
            box.disabled = home === 'docked' && !box.checked && shown.length >= Na__SiTree__DOCKED_MAX_COLS;   // <-- Four at most docked
            box.addEventListener('change', () => {
                const now = Na__SiTree__Columns().map((c) => c.key);
                const next = box.checked ? Array.from(new Set([...now, column.key])) : now.filter((k) => k !== column.key);
                ctx.options.set('tree.columns.' + home, Na__SiTree__COLUMNS.map((c) => c.key).filter((k) => next.includes(k)));
                state.colsMenu.hidden = true;
                Na__SiTree__OpenColumnsMenu();                                  // <-- Repaint the menu: the four-column limit moves
            });
            label.appendChild(box);
            label.appendChild(ctx.el('span', null, column.label));
            state.colsMenu.appendChild(label);
        });
        const rollUp = ctx.el('label', 'na-si-tree__cols-item na-si-tree__cols-item--rule');
        const rbox   = ctx.el('input');
        rbox.type    = 'checkbox';
        rbox.checked = Na__SiTree__Opt('tree.rollUpInstances') !== false;
        rbox.addEventListener('change', () => ctx.options.set('tree.rollUpInstances', rbox.checked));
        rollUp.appendChild(rbox);
        rollUp.appendChild(ctx.el('span', null, 'Roll up instances'));
        state.colsMenu.appendChild(rollUp);
        state.colsMenu.hidden = false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Tree's Own Header Row (Group by, Unfold to, Columns)
    // ------------------------------------------------------------
    function Na__SiTree__BuildControls(ctx) {
        const state = Na__SiTree__State;
        const bar   = ctx.el('div', 'na-si-tree__controls');

        const groupLabel = ctx.el('label', 'na-si-tree__control');
        groupLabel.appendChild(ctx.el('span', 'na-si-tree__control-word', 'Group by'));
        const groupSel = ctx.el('select', 'na-si-tree__select');
        groupSel.setAttribute('aria-label', 'Group by');
        Na__SiTree__GROUP_BY.forEach(([value, words]) => {
            const option = ctx.el('option', null, words);
            option.value = value;
            groupSel.appendChild(option);
        });
        groupSel.value = Na__SiTree__Opt('tree.groupBy') || 'hierarchy';
        groupSel.addEventListener('change', () => ctx.options.set('tree.groupBy', groupSel.value));
        bar.appendChild(ctx.el('span', 'na-si-tree__control-title', 'Tree'));
        groupLabel.appendChild(groupSel);
        bar.appendChild(groupLabel);
        state.groupSel = groupSel;

        const expandLabel = ctx.el('label', 'na-si-tree__control');
        expandLabel.appendChild(ctx.el('span', 'na-si-tree__control-word', 'Unfold to'));
        const expandSel = ctx.el('select', 'na-si-tree__select');
        expandSel.setAttribute('aria-label', 'Unfold to a depth');
        [['', 'Level'], ['1', 'Level 1'], ['2', 'Level 2'], ['3', 'Level 3'], ['4', 'Level 4'], ['5', 'Level 5'], ['6', 'Level 6'], ['all', 'Everything'], ['0', 'Fold all']].forEach(([value, words]) => {
            const option = ctx.el('option', null, words);
            option.value = value;
            expandSel.appendChild(option);
        });
        expandSel.addEventListener('change', () => {
            const v = expandSel.value;
            if (v === '') return;
            Na__SiTree__ExpandToDepth(v === 'all' ? Infinity : Number(v));
            expandSel.value = '';
        });
        expandLabel.appendChild(expandSel);
        bar.appendChild(expandLabel);
        state.expandSel = expandSel;

        const spacer = ctx.el('span', 'na-si-tree__control-spacer');
        bar.appendChild(spacer);

        const colsBtn = ctx.el('button', 'na-si-tree__cols-btn');
        colsBtn.type = 'button';
        colsBtn.setAttribute('aria-label', 'Columns');
        colsBtn.title = 'Columns: choose the figures each row shows';
        colsBtn.innerHTML = Na__SiIcon__Get('Columns', 16) + '<span>Columns</span>';
        colsBtn.addEventListener('click', (event) => { event.stopPropagation(); Na__SiTree__OpenColumnsMenu(); });
        bar.appendChild(colsBtn);
        state.colsBtn = colsBtn;

        const colsMenu = ctx.el('div', 'na-si-tree__cols-menu');
        colsMenu.hidden = true;
        colsMenu.addEventListener('click', (event) => event.stopPropagation());
        bar.appendChild(colsMenu);
        state.colsMenu = colsMenu;

        return bar;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The View
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Tree Into Its Container (once)
    // ------------------------------------------------------------
    function Na__SiTree__Mount(container, ctx) {
        const state = Na__SiTree__State;
        state.ctx   = ctx;

        const root = ctx.el('div', 'na-si-tree');
        root.appendChild(Na__SiTree__BuildControls(ctx));

        const header   = ctx.el('div', 'na-si-tree__header');
        const headCols = ctx.el('div', 'na-si-tree__head-row');
        header.appendChild(headCols);
        headCols.addEventListener('click', Na__SiTree__OnHeaderClick);
        root.appendChild(header);

        const scroll = ctx.el('div', 'na-si-tree__scroll');
        scroll.tabIndex = 0;
        scroll.setAttribute('role', 'tree');
        scroll.setAttribute('aria-label', 'Scene tree');
        scroll.setAttribute('aria-multiselectable', 'true');
        const spacer   = ctx.el('div', 'na-si-tree__spacer');
        const rowsHost = ctx.el('div', 'na-si-tree__rows');
        spacer.appendChild(rowsHost);
        scroll.appendChild(spacer);
        root.appendChild(scroll);

        const empty = ctx.el('div', 'na-si-tree__empty');
        empty.hidden = true;
        root.appendChild(empty);

        scroll.addEventListener('scroll', () => Na__SiTree__SchedulePaint(false), { passive : true });
        scroll.addEventListener('keydown', Na__SiTree__OnKeyDown);
        rowsHost.addEventListener('click', Na__SiTree__OnRowsClick);
        rowsHost.addEventListener('dblclick', Na__SiTree__OnRowsDblClick);
        root.addEventListener('click', () => { if (state.colsMenu) state.colsMenu.hidden = true; });

        container.appendChild(root);
        Object.assign(state, { root, header, headCols, scroll, spacer, rowsHost, empty });

        const depth = (ctx.config && ctx.config.SceneInspector__Tree__DefaultExpandDepth) || 3;
        state.defaultDepth = depth;
        Na__SiTree__BindWindow();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Offer Storey and Library Asset Only When the Model Has Them
    // ------------------------------------------------------------
    function Na__SiTree__PaintGroupChoices(snapshot) {
        const state = Na__SiTree__State;
        if (!state.groupSel || !snapshot || !snapshot.nodes) return;
        let storeys = false, library = false;
        for (const node of snapshot.nodes.values()) {
            if (node.storey) storeys = true;
            if (node.libraryAsset) library = true;
            if (storeys && library) break;
        }
        Array.from(state.groupSel.options).forEach((option) => {
            if (option.value === 'storey')       option.hidden = option.disabled = !storeys;
            if (option.value === 'libraryAsset') option.hidden = option.disabled = !library;
        });
        const now = Na__SiTree__Opt('tree.groupBy') || 'hierarchy';
        if ((now === 'storey' && !storeys) || (now === 'libraryAsset' && !library)) state.ctx.options.set('tree.groupBy', 'hierarchy');
    }
    // ------------------------------------------------------------


    // FUNCTION | A New Snapshot: Keep What Was Unfolded That Still Exists
    // ------------------------------------------------------------
    function Na__SiTree__Update(snapshot) {
        const state = Na__SiTree__State;
        Na__SiTree__CategoryWords.clear();
        Na__SiTree__ShownTexts.clear();
        Na__SiTree__PaintGroupChoices(snapshot);
        const first = !state.seenSnapshot;
        state.snapshot = snapshot || null;
        state.seenSnapshot = Boolean(snapshot) || state.seenSnapshot;
        if (snapshot && first) {
            state.expanded.clear();
            snapshot.nodes.forEach((node) => {
                if (node.depth < state.defaultDepth && node.childIds && node.childIds.length) state.expanded.add(node.id);
            });
        } else if (snapshot) {
            Array.from(state.expanded).forEach((id) => {
                if (!id.startsWith('agg:') && !id.startsWith('grp:') && !snapshot.nodes.has(id)) state.expanded.delete(id);
            });
        }
        Na__SiTree__Rebuild();
    }
    // ------------------------------------------------------------


    // FUNCTION | The Selection Changed: Repaint, and Bring a Row Chosen Elsewhere Into View
    // ------------------------------------------------------------
    function Na__SiTree__OnSelection(ids, ctx, source) {
        const state = Na__SiTree__State;
        if (source !== 'tree' && ids && ids.length) {
            const first = ids[0];
            const mode  = Na__SiTree__Opt('tree.groupBy') || 'hierarchy';
            if (mode === 'hierarchy' && Na__SiTree__Reveal(first)) Na__SiTree__Rebuild();
            const index = Na__SiTree__IndexOf(first);
            if (index >= 0) {
                state.cursor = state.rows[index].id;
                state.anchor = state.cursor;
                if (state.spacer) state.spacer.style.height = (state.rows.length * Na__SiTree__RowHeight()) + 'px';   // <-- Unfolded rows first: else the scroll is clamped to the old height
                Na__SiTree__ScrollTo(index, true);
                if (!state.scroll || !state.scroll.clientHeight) state.revealOnPaint = true;   // <-- Not shown yet (another view): bring it in at the next paint
            }
            if (source === '3d') {
                state.flashId = first;
                const win = (ctx && ctx.win) || window;
                win.clearTimeout(state.flashTimer);
                state.flashTimer = win.setTimeout(() => { state.flashId = null; Na__SiTree__SchedulePaint(false); }, Na__SiTree__FLASH_MS);
            }
        }
        Na__SiTree__SchedulePaint(false);
    }
    // ------------------------------------------------------------


    // FUNCTION | An Option Changed
    // ------------------------------------------------------------
    function Na__SiTree__OnOptions(key) {
        const state = Na__SiTree__State;
        if (key === 'tree.groupBy' && state.groupSel) state.groupSel.value = Na__SiTree__Opt('tree.groupBy') || 'hierarchy';
        const rebuild = ['search', 'filter.types', 'filter.hidden', 'filter.emptyGroups', 'tree.sort', 'tree.groupBy', 'tree.rollUpInstances', 'includeAppObjects', 'names'];
        if (key === 'names') Na__SiTree__ShownTexts.clear();
        if (rebuild.includes(key)) { Na__SiTree__Rebuild(); return; }
        if (key && (key.startsWith('tree.columns') || key === 'density')) { Na__SiTree__SchedulePaint(true); return; }
        if (key === 'visibility' || key === 'sizeBy') { Na__SiTree__SchedulePaint(true); return; }   // <-- Size by moves the share bar in the model's order (F29)
    }
    // ------------------------------------------------------------


    // FUNCTION | The Panel Moved Between the Page and Its Own Window
    // ------------------------------------------------------------
    function Na__SiTree__OnMove() {
        Na__SiTree__State.revealOnPaint = true;                                // <-- An adopted element loses its scroll position
        Na__SiTree__BindWindow();
        Na__SiTree__SchedulePaint(true);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Inspector Closed: Drop Everything
    // ------------------------------------------------------------
    function Na__SiTree__Unmount() {
        const state = Na__SiTree__State;
        state.winOffs.forEach((off) => off());
        state.winOffs = [];
        if (state.ctx && state.ctx.win) state.ctx.win.clearTimeout(state.flashTimer);
        if (state.root && state.root.parentNode) state.root.parentNode.removeChild(state.root);
        Object.assign(state, {
            ctx : null, root : null, header : null, headCols : null, scroll : null, spacer : null, rowsHost : null, empty : null,
            groupSel : null, expandSel : null, colsBtn : null, colsMenu : null, snapshot : null, rows : [], matches : null,
            cursor : null, anchor : null, flashId : null, paintQueued : false, seenSnapshot : null
        });
        state.rowIndex = new Map();
        state.aggs.clear();
        state.groups.clear();
        state.expanded.clear();
    }
    // ------------------------------------------------------------


    // FUNCTION | Give the Tree the Keyboard
    // ------------------------------------------------------------
    function Na__SiTree__Focus() {
        const state = Na__SiTree__State;
        if (state.scroll) state.scroll.focus({ preventScroll : true });
    }
    // ------------------------------------------------------------


    // FUNCTION | The Visible Rows as Plain Records (for Export: CSV of the tree)
    // ------------------------------------------------------------
    function Na__SiTree__VisibleRecords() {
        const state = Na__SiTree__State;
        return state.rows.map((row) => {
            const node = row.kind === 'node' ? Na__SiTree__Node(row.id) : null;
            const agg  = state.aggs.get(row.id);
            const grp  = state.groups.get(row.id);
            return {
                depth   : row.depth,
                kind    : row.kind,
                name    : node ? Na__SiTree__NameOf(node) : (agg ? agg.name + ' x ' + agg.members.length : (grp ? grp.label : row.id)),
                type    : node ? node.type : (agg ? agg.type : 'Group'),
                id      : node ? node.id : row.id,
                figures : Na__SiTree__Figures(row.id)
            };
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Registration
// -----------------------------------------------------------------------------

    // REGISTER | The Tree View
    // ------------------------------------------------------------
    Na__SiViews__Register({
        id          : 'tree',
        title       : 'Tree',
        icon        : Na__SiIcon__Get('TypeGroup', 18),
        order       : 20,
        mount       : Na__SiTree__Mount,
        update      : (snapshot, ctx) => Na__SiTree__Update(ctx && ctx.getIndex ? ctx.getIndex() : null),
        onSelection : (ids, ctx, source) => Na__SiTree__OnSelection(ids, ctx, source),
        onOptions   : (key) => Na__SiTree__OnOptions(key),
        show        : () => Na__SiTree__SchedulePaint(true),
        onMove      : Na__SiTree__OnMove,
        unmount     : Na__SiTree__Unmount
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Tree View API (the shell's)
    // ------------------------------------------------------------
    export {
        Na__SiTree__Focus,
        Na__SiTree__ExpandToDepth,
        Na__SiTree__VisibleRecords
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
