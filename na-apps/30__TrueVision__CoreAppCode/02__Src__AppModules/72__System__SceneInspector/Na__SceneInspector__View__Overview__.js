// =============================================================================
// SCENE INSPECTOR - VIEW - OVERVIEW
// =============================================================================
//
// FILE       : Na__SceneInspector__View__Overview__.js
// NAMESPACE  : Na__SiViewOverview
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : What is heavy, at a glance: the ten heaviest, the weight by category,
//              and up to three findings worth a look
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Design contract 3.2 and 11.4. HEAVIEST: the ten heaviest by Size by, at the
//   chosen Level (Objects: every drawn mesh, instanced mesh and line; Categories;
//   Materials). BY CATEGORY: one bar per category, heaviest first, with the Colour
//   by legend. WORTH A LOOK: duplicate textures, the densest mesh, materials that
//   repeat another's look; no finding, no block.
// - Every figure is read through Na__SiSnap__MeasureOf, so the Tree, the bars and
//   the map never disagree. Colours come from Na__SiChartCore__NodeColourer (fixed
//   by the scene's own category order, never by weight).
// - Click a bar: select it (selection ids are Object3D uuids). Double-click: frame
//   it in 3D. A material selects every object that uses it.
//
// INTEGRATION:
// - Registers with Na__SiViews__Register (id 'overview', order 10). Options:
//   sizeBy, colourBy (shared with the Treemap), overview.level.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version.
// - Colour by opens on Storey; names read and cut by the shared names rule, the
//   instance count a chip; category rows drop a leading "Proposed" (F11, F12).
// - Category words by design 3.3.2 ("Proposed" kept when the scene has Existing);
//   lines never in Heaviest; the density legend's breaks on one line (F23).
// - F22 (design v0.0.6): Heaviest is Objects or Materials; By type's bars are slate
//   unless Colour by is Type.
// - Round 3 (D4): Heaviest's where words read "in Furniture, ground floor".
// - Round 3 (F34): Worth a look names objects by the names rule and its lines wrap,
//   never cut.
// - Round 4 (board post 5, V3): with no storeys Colour by offers Category, Type and
//   Density, and opens on Category; Storey comes back with a model that has them.
// - Round 4 (VALIDATOR gate 4): on Pop Out and Dock its bars watch their width in
//   the new window (onMove).
// - Round 4 (board post 9, N1): Worth a look's Instances finding is never a line
//   ("Linework x 3998: 0 triangles": a fat line's segments are not copies) and never
//   reads 0 triangles.
// - Round 4 (F38, contract v0.0.12): a Heaviest name that already leads with its
//   category ("Fixtures · default material") has no "in" words after it: only the
//   storey, muted ("ground floor"), and any further words of its category.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Registry, Data, Charts
    // ------------------------------------------------------------
    import { Na__SiViews__Register } from './Na__SceneInspector__ViewRegistry__.js';
    import { Na__SiSnap__MeasureOf, Na__SiSnap__CategoryKeys, Na__SiSnap__IndexOfUuid } from './Na__SceneInspector__Snapshot__.js';
    import { Na__SiChartBars__Create } from './Na__SceneInspector__Chart__Bars__.js';
    import { Na__SiName__Read, Na__SiName__Text } from './Na__SceneInspector__Names__.js';
    import {
        Na__SiChartCore__El,
        Na__SiChartCore__Measure,
        Na__SiChartCore__MeasureName,
        Na__SiChartCore__ColoursFor,
        Na__SiChartCore__NodeColourer,
        Na__SiChartCore__Legend,
        Na__SiChartCore__Mb,
        Na__SiChartCore__Count,
        Na__SiChartCore__Pct,
        Na__SiChartCore__CategoryWords,
        Na__SiChartCore__HasStoreys
    } from './Na__SceneInspector__Chart__Core__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Tunables and the View's Options
    // ------------------------------------------------------------
    const Na__SiViewOverview__Tunables = {
        HeaviestCount       : 10,
        CategoryRows        : 8,                                                 // <-- Design 0.0.3: the eight heaviest, then one grey "N more categories"
        DenseMinTriangles   : 10000                                              // <-- A mesh must be at least this heavy to be called dense
    };
    const Na__SiViewOverview__SizeChoices   = [['tris', 'Triangles'], ['lines', 'Line segments'], ['verts', 'Vertices'], ['draws', 'Draw calls'], ['memMb', 'Memory']];
    const Na__SiViewOverview__ColourChoices = [['category', 'Category'], ['storey', 'Storey'], ['type', 'Type'], ['density', 'Density']];   // <-- Storey taken out in place for a model with none (V3)
    const Na__SiViewOverview__ColourOption  = { key : 'colourBy', label : 'Colour by', type : 'select', choices : Na__SiViewOverview__ColourChoices, value : 'storey' };
    const Na__SiViewOverview__FamilyWords   = { mesh : 'Meshes', instanced : 'Instanced meshes', line : 'Linework', points : 'Points', sprite : 'Sprites' };
    const Na__SiViewOverview__Levels        = [['objects', 'Objects'], ['materials', 'Materials']];   // <-- F22 (design v0.0.6): no Categories, By category is the block below
    // ------------------------------------------------------------


    // MODULE CONSTANTS | By Type's Neutral Bars (design v0.0.6, F22: one colour means one thing in the panel)
    // ------------------------------------------------------------
    const Na__SiViewOverview__Slate = '#7a8794';
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Mounted View
    // ------------------------------------------------------------
    const Na__SiViewOverview__State = {
        ctx       : null,
        root      : null,
        parts     : {},
        heaviest  : null,
        byCat     : null,
        byType    : null,
        snapshot  : null,
        visible   : false,
        dirty     : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An Option With Its Default
    // ------------------------------------------------------------
    function Na__SiViewOverview__Option(key, fallback) {
        const ctx = Na__SiViewOverview__State.ctx;
        const value = ctx && ctx.options ? ctx.options.get(key) : undefined;
        return value === undefined || value === null || value === '' ? fallback : value;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Node's Readable Name (its parent's when it has none)
    // ------------------------------------------------------------
    function Na__SiViewOverview__NameOf(snapshot, node) {
        if (node.name) return node.name;
        const parent = node.parentIndex >= 0 ? snapshot.Nodes[node.parentIndex] : null;
        return parent && parent.name ? parent.name + ' (' + node.type + ')' : '[' + node.type + ']';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Object's Name for a Sentence: Read by the Names Rule Unless "As saved" (F34)
    // ------------------------------------------------------------
    function Na__SiViewOverview__SayName(snapshot, node) {
        const raw = Na__SiViewOverview__NameOf(snapshot, node);
        if (!node.name || Na__SiViewOverview__Option('names', 'readable') === 'saved') return raw;
        const where = Na__SiChartCore__CategoryWords(snapshot, Na__SiViewOverview__CategoryLabel(snapshot, node));
        return Na__SiName__Text(Na__SiName__Read(node.name, where.words)).trim();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Category's Label
    // ------------------------------------------------------------
    function Na__SiViewOverview__CategoryLabel(snapshot, node) {
        const key = node.categoryKey || (node.isAppObject ? '__AppObjects' : '__Uncategorised');
        const entry = snapshot.Groups.byCategory[key];
        return entry ? entry.label : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Measure Over Many Nodes' Own Figures (unique materials for mats)
    // ------------------------------------------------------------
    function Na__SiViewOverview__SumOwn(snapshot, nodeIndices, measure) {
        if (measure === 'mats') {
            const ids = new Set();
            for (const i of nodeIndices) for (const id of snapshot.Nodes[i].materialIds) ids.add(id);
            return ids.size;
        }
        let sum = 0;
        for (const i of nodeIndices) sum += Na__SiSnap__MeasureOf(snapshot.Nodes[i], measure, 'own');
        return sum;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Material's Figure by the Measure (over the objects that use it)
    // ------------------------------------------------------------
    function Na__SiViewOverview__MaterialValue(snapshot, material, measure) {
        if (measure === 'memMb') {
            let bytes = 0;
            for (const id of material.textureIds) bytes += snapshot.Textures[id].bytesEst;
            return bytes;
        }
        if (measure === 'tris')  return material.meshTrianglesUsing;
        if (measure === 'lines') return material.lineSegmentsUsing;
        return Na__SiViewOverview__SumOwn(snapshot, material.userNodeIndices, measure);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building the Blocks
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Heaviest Rows at the Chosen Level
    // ------------------------------------------------------------
    function Na__SiViewOverview__HeaviestRows(snapshot, measure, level, colourer) {
        const N = Na__SiViewOverview__Tunables.HeaviestCount;
        const rows = [];
        if (level === 'materials') {
            for (const material of snapshot.Materials) {
                const value = Na__SiViewOverview__MaterialValue(snapshot, material, measure);
                if (value > 0) rows.push({ id : 'mat:' + material.materialId, label : material.name || material.type, name : material.name || '', parent : material.userNodeCount + ' objects', value,
                                           colour : material.colourHex || '' });
            }
        } else if (level === 'categories') {
            for (const entry of Object.values(snapshot.Groups.byCategory)) {
                const value = Na__SiViewOverview__SumOwn(snapshot, entry.nodeIndices, measure);
                const groupNode = entry.groupNodeIndex >= 0 ? snapshot.Nodes[entry.groupNodeIndex] : null;
                if (value > 0) rows.push({ id : groupNode ? groupNode.uuid : 'cat:' + entry.key, label : entry.label, parent : '', value,
                                           colour : groupNode ? colourer.colourOf(groupNode) : '' });
            }
        } else {
            for (const node of snapshot.Nodes) {
                if (!node.own.meshCount || node.family === 'line') continue;      // <-- Design 3.2: lines never appear in Heaviest (By type carries them)
                const value = Na__SiSnap__MeasureOf(node, measure, 'own');
                if (value > 0) rows.push({ id : node.uuid, node, value });
            }
            rows.sort((a, b) => b.value - a.value);
            rows.length = Math.min(rows.length, N);
            for (const row of rows) {
                const node = row.node;
                row.label  = Na__SiViewOverview__NameOf(snapshot, node);
                row.name   = node.name || '';                                    // <-- Read and cut by the names rule (design 3.3.1)
                row.chip   = node.instanceCount > 1 ? 'x ' + node.instanceCount : '';
                const where = Na__SiChartCore__CategoryWords(snapshot, Na__SiViewOverview__CategoryLabel(snapshot, node));
                const lead  = row.name ? Na__SiName__Read(row.name, '') : null;
                const first = lead && lead.parts.length > 1 ? String(lead.parts[0]).toLowerCase() : '';
                const words = where.words.split(' · ');
                if (first && words[0].toLowerCase() === first) {                // <-- F38: it leads with its category: the storey only, muted, no "in"
                    row.parent = [words.slice(1).join(' · '), where.storey].filter(Boolean).join(', ');
                    row.parentBare = true;
                    row.parentCategory = '';                                    // <-- Read whole, the category kept in front
                } else {
                    row.parent = where.words + (where.storey ? ', ' + where.storey : '');   // <-- D4: "in Furniture, ground floor"
                    row.parentCategory = where.words;
                }
                row.colour = colourer.colourOf(node);
                delete row.node;
            }
        }
        rows.sort((a, b) => b.value - a.value);
        rows.length = Math.min(rows.length, N);
        for (const row of rows) row.valueText = Na__SiChartCore__Measure(measure, row.value);
        return rows;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Bar per Category
    // ------------------------------------------------------------
    function Na__SiViewOverview__CategoryRows(snapshot, measure, colourer, colours) {
        const rows = [];
        for (const entry of Object.values(snapshot.Groups.byCategory)) {
            const value = Na__SiViewOverview__SumOwn(snapshot, entry.nodeIndices, measure);
            const groupNode = entry.groupNodeIndex >= 0 ? snapshot.Nodes[entry.groupNodeIndex] : null;
            const firstNode = snapshot.Nodes[entry.nodeIndices[0]];
            const split = Na__SiViewOverview__SplitStorey(snapshot, entry, firstNode);
            rows.push({ id : groupNode ? groupNode.uuid : 'cat:' + entry.key, label : split.label, parent : split.storey, parentBare : true, value,
                        valueText : Na__SiChartCore__Measure(measure, value), colour : colourer.colourOf(groupNode || firstNode) });
        }
        rows.sort((a, b) => b.value - a.value);
        const keep = Na__SiViewOverview__Tunables.CategoryRows;
        if (rows.length > keep + 1) {
            const rest = rows.splice(keep);
            const value = rest.reduce((a, r) => a + r.value, 0);
            rows.push({ id : 'more:categories', label : rest.length + ' more categories', parent : '', value,
                        valueText : Na__SiChartCore__Measure(measure, value), colour : colours.other, isMore : true });
        }
        return rows;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Category Label Without Its Storey, and the Storey Apart (shown muted)
    // ------------------------------------------------------------
    function Na__SiViewOverview__SplitStorey(snapshot, entry, firstNode) {
        const read = Na__SiChartCore__CategoryWords(snapshot, entry.label);   // <-- Design 3.3.2: "Furniture" with "ground floor" muted
        return { label : read.words, storey : read.storey };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | By Type: What the Card Draws, Meshes Against Linework (triangles drawn)
    // ------------------------------------------------------------
    function Na__SiViewOverview__TypeRows(snapshot, colourer, colours) {
        const rows = [];
        const whole = snapshot.Totals.triangles;
        const typeColour = Na__SiChartCore__NodeColourer(snapshot, 'type', colours, []);
        for (const entry of Object.values(snapshot.Groups.byFamily)) {
            if (!entry.triangles) continue;
            const words = Na__SiViewOverview__FamilyWords[entry.key] || entry.key;
            const share = Na__SiChartCore__Pct(entry.triangles, whole);
            const parent = entry.key === 'line' ? Na__SiChartCore__Count(entry.lineSegments) + ' segments at 6 triangles, ' + share
                                                : Na__SiChartCore__Count(entry.meshCount) + ' objects, ' + share;
            rows.push({ id : 'fam:' + entry.key, label : words, parent, parentBare : true, value : entry.triangles,
                        valueText : Na__SiChartCore__Count(entry.triangles),
                        colour : colourer.kind === 'type' ? typeColour.colourOf(snapshot.Nodes[entry.nodeIndices[0]]) : Na__SiViewOverview__Slate });   // <-- F22: neutral slate unless Colour by is Type
        }
        rows.sort((a, b) => b.value - a.value);
        return rows;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Up to Three Findings (each selects what it names)
    // ------------------------------------------------------------
    function Na__SiViewOverview__Findings(snapshot) {
        const out = [];
        const T = snapshot.Totals;
        if (T.duplicateGeometryBytes > 0) {
            const groups = new Set();
            for (const g of snapshot.Geometries) if (g.duplicateOfId >= 0) groups.add(g.duplicateOfId);
            out.push({ flag : 'Duplicate', problem : true, text : Na__SiChartCore__Mb(T.duplicateGeometryBytes) + ' to save: ' + Na__SiChartCore__Count(groups.size) +
                       ' geometries loaded more than once (of ' + Na__SiChartCore__Mb(T.geometryBytes) + ' in all)', ids : null, resources : 'geometries' });
        }
        if (T.duplicateMaterialCount > 0) {
            out.push({ flag : 'Materials', problem : false, text : Na__SiChartCore__Count(T.duplicateMaterialCount) + ' of ' + Na__SiChartCore__Count(T.materialsUnique) +
                       ' materials repeat another: ' + Na__SiChartCore__Count(T.materialsUnique - T.duplicateMaterialCount) + ' kinds in all', ids : null, resources : 'materials' });
        }
        let repeated = null;
        for (const node of snapshot.Nodes) {
            if (!node.own.meshCount || node.instanceCount < 2 || node.family === 'line' || !(node.own.meshTriangles > 0)) continue;   // <-- N1: a fat line's segments are not copies; never "0 triangles"
            if (!repeated || node.own.meshTriangles > repeated.own.meshTriangles) repeated = node;
        }
        if (repeated) {
            out.push({ flag : 'Instances', problem : false, text : Na__SiViewOverview__SayName(snapshot, repeated) + ' x ' + repeated.instanceCount + ': ' +
                       Na__SiChartCore__Count(repeated.own.meshTriangles) + ' triangles', ids : [repeated.uuid] });
        }
        const dupTextures = snapshot.Textures.filter((t) => t.duplicateOfId >= 0);
        if (dupTextures.length) {
            const users = [];
            for (const t of dupTextures) for (const m of t.materialIds) for (const n of snapshot.Materials[m].userNodeIndices) users.push(snapshot.Nodes[n].uuid);
            out.push({ flag : 'Duplicate', problem : true, text : dupTextures.length + ' textures loaded twice: ' + Na__SiChartCore__Mb(T.duplicateTextureBytesEst) + ' to save', ids : users, resources : 'textures' });
        }
        let dense = null;
        for (const node of snapshot.Nodes) {
            if (!node.own.meshCount || node.own.meshTriangles < Na__SiViewOverview__Tunables.DenseMinTriangles) continue;
            if (!dense || node.densityTrisPerM2 > dense.densityTrisPerM2) dense = node;
        }
        if (dense) {
            out.push({ flag : 'Dense', problem : false, text : Na__SiViewOverview__SayName(snapshot, dense) + ': ' + Na__SiChartCore__Count(dense.own.meshTriangles) + ' triangles on ' +
                       (dense.footprintM2 < 10 ? dense.footprintM2.toFixed(1) : Math.round(dense.footprintM2)) + ' m²', ids : [dense.uuid] });
        }
        return out.slice(0, 3);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Paint
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Draw Every Block From the Snapshot
    // ------------------------------------------------------------
    function Na__SiViewOverview__Paint() {
        const state = Na__SiViewOverview__State;
        if (!state.root) return;
        if (!state.visible) { state.dirty = true; return; }
        state.dirty = false;
        const snapshot = state.snapshot;
        const p = state.parts;
        const doc = state.root.ownerDocument;
        if (!snapshot) { p.empty.hidden = false; p.grid.hidden = true; return; }
        p.empty.hidden = true; p.grid.hidden = false;

        const measure  = Na__SiViewOverview__Option('sizeBy', 'tris');
        const colourBy = Na__SiViewOverview__Option('colourBy', 'storey');                    // <-- The MANAGER's F11: opens on Storey (Category when the model has none)
        const asked    = Na__SiViewOverview__Option('overview.level', 'objects');
        const level    = asked === 'materials' ? 'materials' : 'objects';                // <-- A kept "categories" from before F22 reads as Objects
        const colours  = Na__SiChartCore__ColoursFor(state.root);
        const colourer = Na__SiChartCore__NodeColourer(snapshot, colourBy, colours, Na__SiSnap__CategoryKeys(snapshot));
        const word     = Na__SiChartCore__MeasureName(measure).toLowerCase();

        p.heavySub.textContent = 'by ' + word;
        p.catSub.textContent   = 'by ' + word;
        for (const button of p.levelSeg.children) button.classList.toggle('is-active', button.dataset.value === level);

        state.heaviest.Update(Na__SiViewOverview__HeaviestRows(snapshot, measure, level, colourer));
        state.byCat.Update(Na__SiViewOverview__CategoryRows(snapshot, measure, colourer, colours));
        state.byType.Update(Na__SiViewOverview__TypeRows(snapshot, colourer, colours));
        const lineEntry = snapshot.Groups.byFamily.line;
        p.typeSub.textContent = 'triangles drawn, ' + Na__SiChartCore__Count(snapshot.Totals.triangles) +
            (lineEntry && lineEntry.triangles ? ', ' + Na__SiChartCore__Pct(lineEntry.triangles, snapshot.Totals.triangles) + ' of it linework' : '');
        Na__SiChartCore__Legend(p.legend, colourer, (b) => Na__SiChartCore__Count(b));
        p.heavyLegend.hidden = level === 'materials';
        if (level !== 'materials') Na__SiChartCore__Legend(p.heavyLegend, colourer, (b) => Na__SiChartCore__Count(b));

        // Worth a look
        const findings = Na__SiViewOverview__Findings(snapshot);
        p.findings.textContent = '';
        p.findBlock.hidden = findings.length === 0;
        for (const finding of findings) {
            const line = Na__SiChartCore__El(doc, 'div', 'na-si-view-overview__finding');
            line.appendChild(Na__SiChartCore__El(doc, 'span', 'na-si-view__flag' + (finding.problem ? ' is-problem' : ''), finding.flag));
            const link = Na__SiChartCore__El(doc, 'button', '', finding.text);
            link.type = 'button';
            link.addEventListener('click', () => {
                const ctx = state.ctx;
                if (finding.ids && finding.ids.length) { ctx.selection.set(finding.ids, 'view'); return; }
                if (finding.resources && ctx.options) ctx.options.set('resources.tab', finding.resources);
                ctx.say('Open Resources to see them: the ' + finding.resources + ' tab is ready');
            });
            line.appendChild(link);
            p.findings.appendChild(line);
        }
        Na__SiViewOverview__PaintSelection();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show the Shared Selection on the Bars
    // ------------------------------------------------------------
    function Na__SiViewOverview__PaintSelection() {
        const state = Na__SiViewOverview__State;
        if (!state.heaviest || !state.ctx) return;
        const ids = state.ctx.selection.get();
        state.heaviest.SetSelected(ids);
        state.byCat.SetSelected(ids);
        state.byType.SetSelected(ids);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Bar Was Pressed: Select It (a material selects its users)
    // ------------------------------------------------------------
    function Na__SiViewOverview__OnSelect(id) {
        const state = Na__SiViewOverview__State;
        const snapshot = state.snapshot;
        if (!snapshot || !state.ctx) return;
        if (id.startsWith('mat:')) {
            const material = snapshot.Materials[Number(id.slice(4))];
            if (material) state.ctx.selection.set(material.userNodeIndices.map((i) => snapshot.Nodes[i].uuid), 'view');
            return;
        }
        if (id.startsWith('more:')) return;                                     // <-- The grey "N more" row selects nothing
        if (id.startsWith('fam:')) {
            const entry = snapshot.Groups.byFamily[id.slice(4)];
            if (entry) state.ctx.selection.set(entry.nodeIndices.map((i) => snapshot.Nodes[i].uuid), 'view');
            return;
        }
        if (id.startsWith('cat:')) {
            const entry = snapshot.Groups.byCategory[id.slice(4)];
            if (entry) state.ctx.selection.set(entry.nodeIndices.map((i) => snapshot.Nodes[i].uuid), 'view');
            return;
        }
        if (Na__SiSnap__IndexOfUuid(snapshot, id) >= 0) state.ctx.selection.set([id], 'view');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Bar Was Double-Pressed: Frame It in 3D
    // ------------------------------------------------------------
    function Na__SiViewOverview__OnFrame(id) {
        const state = Na__SiViewOverview__State;
        Na__SiViewOverview__OnSelect(id);
        const ids = state.ctx.selection.get();
        if (ids.length && state.ctx.link && state.ctx.link.frame) state.ctx.link.frame(ids);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | View Lifecycle
// -----------------------------------------------------------------------------

    // FUNCTION | Mount: Build the Blocks Once
    // ------------------------------------------------------------
    function Na__SiViewOverview__Mount(container, ctx) {
        const state = Na__SiViewOverview__State;
        const doc = container.ownerDocument;
        const El = (tag, cls, text) => Na__SiChartCore__El(doc, tag, cls, text);
        state.ctx = ctx;
        state.root = El('div', 'na-si-view na-si-view-overview');
        container.appendChild(state.root);
        const p = state.parts = {};

        p.empty = El('div', 'na-si-view__empty', 'Reading the scene…');
        p.grid  = El('div', 'na-si-view-overview__grid');
        state.root.append(p.empty, p.grid);

        // Heaviest
        const heavy = El('section', 'na-si-view-overview__block');
        const heavyHead = El('div', 'na-si-view__section', 'Heaviest');
        p.heavySub = El('span', 'na-si-view__sub', '');
        p.levelSeg = El('div', 'na-si-view__seg');
        p.levelSeg.setAttribute('role', 'group');
        p.levelSeg.setAttribute('aria-label', 'Level');
        for (const [value, words] of Na__SiViewOverview__Levels) {
            const button = El('button', '', words);
            button.type = 'button'; button.dataset.value = value;
            button.addEventListener('click', () => ctx.options.set('overview.level', value));
            p.levelSeg.appendChild(button);
        }
        heavyHead.append(p.heavySub, El('span', 'na-si-view__spacer'), p.levelSeg);
        const heavyHost = El('div', 'na-si-view-overview__bars');
        p.heavyLegend = El('div', 'na-si-chart__legend');
        heavy.append(heavyHead, heavyHost, p.heavyLegend);

        // By category
        const cats = El('section', 'na-si-view-overview__block');
        const catHead = El('div', 'na-si-view__section', 'By category');
        p.catSub = El('span', 'na-si-view__sub', '');
        catHead.append(p.catSub);
        const catHost = El('div', 'na-si-view-overview__bars');
        p.legend = El('div', 'na-si-chart__legend');
        cats.append(catHead, catHost, p.legend);

        // By type: what the card draws (the contract 0.0.3 makes linework's share impossible to miss)
        const types = El('section', 'na-si-view-overview__block');
        const typeHead = El('div', 'na-si-view__section', 'By type');
        p.typeSub = El('span', 'na-si-view__sub', '');
        typeHead.append(p.typeSub);
        const typeHost = El('div', 'na-si-view-overview__bars');
        types.append(typeHead, typeHost);

        // Worth a look
        p.findBlock = El('section', 'na-si-view-overview__block');
        p.findBlock.append(El('div', 'na-si-view__section', 'Worth a look'));
        p.findings = El('div', 'na-si-view-overview__findings');
        p.findBlock.append(p.findings);

        p.grid.append(heavy, cats, types, p.findBlock);
        state.heaviest = Na__SiChartBars__Create(heavyHost, { ariaLabel : 'Heaviest', namesMode : () => Na__SiViewOverview__Option('names', 'readable'), onSelect : Na__SiViewOverview__OnSelect, onFrame : Na__SiViewOverview__OnFrame });
        state.byCat    = Na__SiChartBars__Create(catHost,   { ariaLabel : 'By category', namesMode : () => Na__SiViewOverview__Option('names', 'readable'), onSelect : Na__SiViewOverview__OnSelect, onFrame : Na__SiViewOverview__OnFrame });
        state.byType   = Na__SiChartBars__Create(typeHost,  { ariaLabel : 'By type', onSelect : Na__SiViewOverview__OnSelect, onFrame : Na__SiViewOverview__OnFrame });
        state.visible = true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Update: a New Snapshot
    // ------------------------------------------------------------
    function Na__SiViewOverview__Update(snapshot, ctx) {
        const state = Na__SiViewOverview__State;
        if (ctx) state.ctx = ctx;
        state.snapshot = snapshot || null;
        Na__SiViewOverview__FitColourChoices(state.snapshot);
        Na__SiViewOverview__Paint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Colour by Offers Storey Only When the Model Has Storeys (V3)
    // ------------------------------------------------------------
    // The choices list and the declared option are the ones the shell reads for its
    // select and its chips: changed in place, so the shell's next paint follows.
    // ------------------------------------------------------------
    function Na__SiViewOverview__FitColourChoices(snapshot) {
        const list = Na__SiViewOverview__ColourChoices;
        const has  = !snapshot || Na__SiChartCore__HasStoreys(snapshot);
        const at   = list.findIndex((choice) => choice[0] === 'storey');
        if (has && at < 0) list.splice(1, 0, ['storey', 'Storey']);
        if (!has && at >= 0) list.splice(at, 1);
        Na__SiViewOverview__ColourOption.value = has ? 'storey' : 'category';
    }
    // ------------------------------------------------------------


    // FUNCTION | Unmount: the Inspector Closed
    // ------------------------------------------------------------
    function Na__SiViewOverview__Unmount() {
        const state = Na__SiViewOverview__State;
        if (state.heaviest) state.heaviest.Destroy();
        if (state.byCat) state.byCat.Destroy();
        if (state.byType) state.byType.Destroy();
        if (state.root) state.root.remove();
        state.root = null; state.ctx = null; state.parts = {}; state.heaviest = null; state.byCat = null; state.byType = null; state.snapshot = null; state.visible = false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Registration
// -----------------------------------------------------------------------------

    // REGISTRATION | The Overview View
    // ------------------------------------------------------------
    Na__SiViews__Register({
        id          : 'overview',
        title       : 'Overview',
        icon        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h12M4 12h16M4 18h8"/></svg>',
        order       : 10,
        options     : [
            { key : 'sizeBy',   label : 'Size by',   type : 'select', choices : Na__SiViewOverview__SizeChoices,   value : 'tris' },
            Na__SiViewOverview__ColourOption,
            { key : 'overview.level', label : 'Heaviest level', type : 'select', choices : Na__SiViewOverview__Levels, value : 'objects' }
        ],
        wantsLive   : false,
        mount       : Na__SiViewOverview__Mount,
        update      : Na__SiViewOverview__Update,
        onSelection : () => Na__SiViewOverview__PaintSelection(),
        onOptions   : (key) => { if (key === 'sizeBy' || key === 'colourBy' || key === 'overview.level' || key === 'names') Na__SiViewOverview__Paint(); },
        show        : () => { Na__SiViewOverview__State.visible = true; if (Na__SiViewOverview__State.dirty) Na__SiViewOverview__Paint(); },
        hide        : () => { Na__SiViewOverview__State.visible = false; },
        onMove      : () => { const s = Na__SiViewOverview__State; for (const bars of [s.heaviest, s.byCat, s.byType]) if (bars && bars.Rebind) bars.Rebind(); },   // <-- An observer belongs to one window
        unmount     : Na__SiViewOverview__Unmount
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
