// =============================================================================
// SCENE INSPECTOR - CHART - CORE
// =============================================================================
//
// FILE       : Na__SceneInspector__Chart__Core__.js
// NAMESPACE  : Na__SiChartCore
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : What every Scene Inspector chart shares: number formats, colours, nice ticks,
//              a canvas sized for the window it is in, the hover tip
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Number formats are the design contract's section 11.5: counts in full under
//   10,000, then k and M; MB with one decimal under 100; ms with one decimal;
//   shares with one decimal under 10 %.
// - Colours are section 11.3: three named categorical slots then grey Other, five
//   sequential heat classes, the critical red. Read from the panel's CSS tokens
//   when present (one home for a colour), with the same values as a fallback.
// - Everything that touches a window takes the element's own window
//   (ownerDocument.defaultView): the panel may be popped out into its own window,
//   on a screen with another pixel ratio.
// - No dependencies; no state of its own.
//
// INTEGRATION:
// - Imported by the chart modules (Bars, Treemap, TimeSeries) and the views.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version.
// - The colour slots go to the heaviest categories, not the first in tree order;
//   Storey reads as Category when the model has none; HasStoreys (the MANAGER's F11).
// - MANAGER round 2: the tip's showAbove (F16); CategoryWords, labels as words with a
//   muted storey and "Proposed" kept only beside Existing; density legend kept on one
//   line per bound (F23).
// - Round 3 (D4): category words in sentence case ("Interior decor", "Main building model");
//   a storey is split off only for Storey__ categories ("Main building model · Doors").
// - Round 4 (board posts 5 and 6, V4): the legends read as the bars do: a storey
//   "First floor", a category "Furniture, ground floor" (Na__SiChartCore__CategoryWords).
// - Round 4 (board post 7, T4): the three named colours go to the three heaviest
//   storeys or categories by TRIS (mesh triangles), heaviest first.
// - Round 4 (VALIDATOR gate 4): a tip's lines are made in the window the tip is in
//   now, never the one it was made in.
// - Round 4 (V6): Na__SiChartCore__MaterialName(snapshot, materialId, look) names an
//   unnamed material from where it is used, one reader for Resources and the Selection.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    import { Na__SiName__Read } from './Na__SceneInspector__Names__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Colours (fallbacks; the panel's CSS tokens win)
    // ------------------------------------------------------------
    const Na__SiChartCore__Colours = {
        ink        : '#172b3a',
        muted      : '#5c6b78',
        faint      : '#8995a0',
        grid       : '#e7e7e7',
        axis       : '#c2c2c2',
        blue       : '#1a7fc4',
        share      : '#9dc8f7',
        critical   : '#dc3c3d',
        series     : '#257de0',
        categories : ['#257de0', '#f47230', '#00b894'],                          // <-- Slots 1 to 3: never more than three named
        other      : '#bdbdbd',
        heat       : ['#84b9f3', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'],
        heatZero   : '#d9d9d9'
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The CSS Tokens Read for Each Colour
    // ------------------------------------------------------------
    const Na__SiChartCore__Tokens = {
        ink : '--na-si-ink', muted : '--na-si-muted', faint : '--na-si-faint', grid : '--na-si-grid', axis : '--na-si-axis',
        blue : '--na-si-blue', share : '--na-si-share', critical : '--na-si-critical', series : '--na-si-cat-1', other : '--na-si-cat-other',
        heatZero : '--na-si-heat-zero'
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Number Formats (design contract section 11.5)
// -----------------------------------------------------------------------------

    // FUNCTION | A Count: 7,534; 64.2 k; 412 k; 4.67 M
    // ------------------------------------------------------------
    function Na__SiChartCore__Count(value) {
        const n = Number(value);
        if (!Number.isFinite(n)) return '–';                                // <-- An en rule: not measured
        const a = Math.abs(n);
        if (a < 10000)     return Math.round(n).toLocaleString('en-GB');
        if (a < 100000)    return (n / 1000).toFixed(1) + ' k';
        if (a < 1000000)   return Math.round(n / 1000) + ' k';
        const m = n / 1000000;
        return (Math.abs(m) < 10 ? m.toFixed(2) : Math.abs(m) < 100 ? m.toFixed(1) : Math.round(m).toString()) + ' M';
    }
    // ------------------------------------------------------------


    // FUNCTION | Bytes as MB: 12.9 MB; 412 MB; < 0.1 MB (withUnit false: the number only)
    // ------------------------------------------------------------
    function Na__SiChartCore__Mb(bytes, withUnit) {
        const n = Number(bytes);
        if (!Number.isFinite(n)) return '–';
        const mb   = n / 1048576;
        const unit = withUnit === false ? '' : ' MB';
        if (n === 0)  return '0' + unit;
        if (mb < 0.1) return '< 0.1' + unit;
        return (mb < 100 ? mb.toFixed(1) : Math.round(mb).toLocaleString('en-GB')) + unit;
    }
    // ------------------------------------------------------------


    // FUNCTION | Milliseconds: 9.8 ms
    // ------------------------------------------------------------
    function Na__SiChartCore__Ms(value) {
        const n = Number(value);
        return Number.isFinite(n) ? n.toFixed(1) + ' ms' : '–';
    }
    // ------------------------------------------------------------


    // FUNCTION | A Share: 8.3%; 38%
    // ------------------------------------------------------------
    function Na__SiChartCore__Pct(part, whole) {
        if (!(whole > 0) || !Number.isFinite(part)) return '–';
        const p = 100 * part / whole;
        return (p < 10 ? p.toFixed(1) : Math.round(p).toString()) + '%';
    }
    // ------------------------------------------------------------


    // FUNCTION | A Clock Time: 12:24:51 (tenths: 12:24:51.4)
    // ------------------------------------------------------------
    function Na__SiChartCore__Clock(date, tenths) {
        const d = date instanceof Date ? date : new Date(date);
        const two = (v) => String(v).padStart(2, '0');
        let text = two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds());
        if (tenths) text += '.' + Math.floor(d.getMilliseconds() / 100);
        return text;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Measure's Value in Its Own Words (key: tris, verts, draws, mats, memMb, lines)
    // ------------------------------------------------------------
    function Na__SiChartCore__Measure(key, value) {
        return key === 'memMb' ? Na__SiChartCore__Mb(value) : Na__SiChartCore__Count(value);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Measure's Name (Size by's words)
    // ------------------------------------------------------------
    const Na__SiChartCore__MeasureNames = {
        tris : 'Triangles', drawn : 'Triangles drawn', verts : 'Vertices', draws : 'Draw calls', mats : 'Materials', memMb : 'Memory', lines : 'Line segments'
    };
    function Na__SiChartCore__MeasureName(key) {
        return Na__SiChartCore__MeasureNames[key] || key;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Colours
// -----------------------------------------------------------------------------

    // FUNCTION | The Chart Colours, Read From the Panel's CSS Tokens Where Set
    // ------------------------------------------------------------
    function Na__SiChartCore__ColoursFor(element) {
        const out = Object.assign({}, Na__SiChartCore__Colours, {
            categories : Na__SiChartCore__Colours.categories.slice(),
            heat       : Na__SiChartCore__Colours.heat.slice()
        });
        const win = element && element.ownerDocument && element.ownerDocument.defaultView;
        if (!win || !element.isConnected) return out;
        const style = win.getComputedStyle(element);
        const read  = (name) => (style.getPropertyValue(name) || '').trim();
        for (const key in Na__SiChartCore__Tokens) {
            const value = read(Na__SiChartCore__Tokens[key]);
            if (value) out[key] = value;
        }
        for (let i = 0; i < 3; i++) { const value = read('--na-si-cat-' + (i + 1)); if (value) out.categories[i] = value; }
        for (let i = 0; i < 5; i++) { const value = read('--na-si-heat-' + (i + 1)); if (value) out.heat[i] = value; }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Fixed Colour for Each Key, by Its Order of First Appearance
    // ------------------------------------------------------------
    // orderedKeys: every key in a fixed order (the scene's own order), never sorted by
    // weight, so a colour does not jump on Refresh. The first three get the named
    // slots, the rest Other. Returns { colourOf(key), named: [{key, colour}], otherCount }.
    // ------------------------------------------------------------
    function Na__SiChartCore__Categorical(orderedKeys, colours) {
        const c   = colours || Na__SiChartCore__Colours;
        const map = new Map();
        const named = [];
        let otherCount = 0;
        for (const key of orderedKeys) {
            if (map.has(key)) continue;
            if (named.length < c.categories.length) { const colour = c.categories[named.length]; map.set(key, colour); named.push({ key, colour }); }
            else { map.set(key, c.other); otherCount += 1; }
        }
        return { colourOf : (key) => map.get(key) || c.other, named, otherCount };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Type Colours (Mesh slot 1, Instanced slot 2, Line and Points slot 3)
    // ------------------------------------------------------------
    function Na__SiChartCore__TypeColour(family, colours) {
        const c = colours || Na__SiChartCore__Colours;
        if (family === 'mesh')                         return c.categories[0];
        if (family === 'instanced')                    return c.categories[1];
        if (family === 'line' || family === 'points')  return c.categories[2];
        return c.other;
    }
    // ------------------------------------------------------------


    // FUNCTION | Quantile Class Bounds (five classes over the positive values)
    // ------------------------------------------------------------
    // Returns { bounds: [b1..b4], classOf(value) -> -1 (zero) or 0..4 }.
    // ------------------------------------------------------------
    function Na__SiChartCore__Quantiles(values, classes) {
        const k = classes || 5;
        const sorted = values.filter((v) => v > 0 && Number.isFinite(v)).sort((a, b) => a - b);
        const bounds = [];
        for (let i = 1; i < k; i++) bounds.push(sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * i / k))] : 0);
        const classOf = (value) => {
            if (!(value > 0)) return -1;
            let c = 0;
            while (c < bounds.length && value >= bounds[c]) c += 1;
            return c;
        };
        return { bounds, classOf };
    }
    // ------------------------------------------------------------


    // FUNCTION | Colour Scene Nodes by Colour by (category, type or density)
    // ------------------------------------------------------------
    // One rule for every view, so a node is the same colour in the bars and the map.
    // snapshot: the data layer's; categoryKeys: Na__SiSnap__CategoryKeys(snapshot).
    // Returns { kind, colourOf(node), legend: [{label, colour}], ramp: {colours, bounds} | null }.
    // ------------------------------------------------------------
    function Na__SiChartCore__NodeColourer(snapshot, colourBy, colours, categoryKeys) {
        const c = colours || Na__SiChartCore__Colours;
        if (colourBy === 'storey' && !Na__SiChartCore__HasStoreys(snapshot)) colourBy = 'category';   // <-- No storeys: Storey reads as Category
        const familyOf = (node) => {
            if (node.own && node.own.meshCount) return node.family;
            const t = node.total || {};
            return (t.lineSegments || 0) * 6 > (t.meshTriangles || 0) ? 'line' : 'mesh';   // <-- A group: what most of what it draws is
        };
        if (colourBy === 'type') {
            return {
                kind     : 'type',
                colourOf : (node) => Na__SiChartCore__TypeColour(familyOf(node), c),
                legend   : [{ label : 'Mesh', colour : c.categories[0] }, { label : 'Instanced', colour : c.categories[1] },
                            { label : 'Line and points', colour : c.categories[2] }, { label : 'Other', colour : c.other }],
                ramp     : null
            };
        }
        if (colourBy === 'density') {
            const values = [];
            for (const node of snapshot.Nodes) if (node.total && node.total.meshTriangles > 0) values.push(node.densityTrisPerM2);
            const q = Na__SiChartCore__Quantiles(values, 5);
            return {
                kind     : 'density',
                colourOf : (node) => { const k = q.classOf(node.densityTrisPerM2); return k < 0 ? c.heatZero : c.heat[k]; },
                legend   : [],
                ramp     : { colours : c.heat.slice(), bounds : q.bounds, zero : c.heatZero }
            };
        }
        if (colourBy === 'storey') {                                             // <-- Contract 0.0.3: storeys in scene order, three named
            const storeyOf = (node) => node.storey || '__NoStorey';
            const storeys  = snapshot.Groups ? snapshot.Groups.byStorey : {};
            const tris     = (k) => (storeys[k] ? (Number.isFinite(storeys[k].meshTriangles) ? storeys[k].meshTriangles : storeys[k].triangles) || 0 : 0);
            const keys     = Object.keys(storeys).filter((k) => k !== '__NoStorey').sort((a, b) => tris(b) - tris(a));   // <-- T4: the three heaviest by TRIS, heaviest first
            if (storeys.__NoStorey) keys.push('__NoStorey');
            const namedS   = Na__SiChartCore__Categorical(keys, c);
            const legendS  = namedS.named.map((entry) => ({ label : Na__SiChartCore__Sentence(storeys[entry.key] ? storeys[entry.key].label : entry.key), colour : entry.colour }));   // <-- V4: "First floor", as the bars read it
            if (namedS.otherCount) legendS.push({ label : 'Other storeys (' + namedS.otherCount + ')', colour : c.other });
            return { kind : 'storey', colourOf : (node) => namedS.colourOf(storeyOf(node)), legend : legendS, ramp : null, keyOf : storeyOf };
        }
        const keyOf = (node) => node.categoryKey || (node.isAppObject ? '__AppObjects' : '__Uncategorised');
        const groups = snapshot.Groups ? snapshot.Groups.byCategory : {};
        const trisOf = (k) => (groups[k] ? (Number.isFinite(groups[k].meshTriangles) ? groups[k].meshTriangles : groups[k].triangles) || 0 : 0);
        const heaviest = (categoryKeys || []).slice().sort((a, b) => trisOf(b) - trisOf(a));   // <-- T4: by TRIS (mesh triangles), heaviest first
        const named = Na__SiChartCore__Categorical(heaviest, c);                 // <-- The MANAGER's F11: the three slots go to the heaviest categories
        const legend = named.named.map((entry) => {                              // <-- V4: the bars' words, "Furniture, ground floor"
            const where = Na__SiChartCore__CategoryWords(snapshot, groups[entry.key] ? groups[entry.key].label : entry.key);
            return { label : where.words + (where.storey ? ', ' + where.storey : ''), colour : entry.colour };
        });
        if (named.otherCount) legend.push({ label : 'Other categories (' + named.otherCount + ')', colour : c.other });
        return { kind : 'category', colourOf : (node) => named.colourOf(keyOf(node)), legend, ramp : null, keyOf };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Label in Sentence Case ("First Floor" -> "First floor"; codes kept)
    // ------------------------------------------------------------
    function Na__SiChartCore__Sentence(text) {
        const words = String(text || '').split(' ').map((word, i) => {
            if (/[0-9]/.test(word) || /^[A-Z]{2,}$/.test(word)) return word;      // <-- AWN025, SK02, MAT101 stay as they are
            const lower = word.toLowerCase();
            return i === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
        });
        return words.join(' ');
    }
    // ------------------------------------------------------------


    // FUNCTION | Does the Model Have Storeys (Colour by opens on Storey when it does)
    // ------------------------------------------------------------
    function Na__SiChartCore__HasStoreys(snapshot) {
        const storeys = snapshot && snapshot.Groups ? snapshot.Groups.byStorey : null;
        return !!storeys && Object.keys(storeys).some((k) => k !== '__NoStorey');
    }
    // ------------------------------------------------------------


    // FUNCTION | A Category's Words and Its Storey ("Ground Floor, Proposed Furniture" to "Furniture", "ground floor")
    // ------------------------------------------------------------
    // Design 3.3.2: "Proposed" is dropped unless the scene also has Existing categories.
    // ------------------------------------------------------------
    const Na__SiChartCore__ExistingOf = new WeakMap();
    const Na__SiChartCore__StoreyLabelsOf = new WeakMap();                       // <-- snapshot to the Set of labels whose key is Storey__<Storey>__<Cat>
    function Na__SiChartCore__CategoryWords(snapshot, label) {
        let hasExisting = snapshot ? Na__SiChartCore__ExistingOf.get(snapshot) : false;
        if (snapshot && hasExisting === undefined) {
            hasExisting = Object.values(snapshot.Groups.byCategory).some((e) => /(^|, )Existing/.test(e.label));
            Na__SiChartCore__ExistingOf.set(snapshot, hasExisting);
        }
        let storeyLabels = snapshot ? Na__SiChartCore__StoreyLabelsOf.get(snapshot) : null;
        if (snapshot && !storeyLabels) {
            storeyLabels = new Set(Object.values(snapshot.Groups.byCategory).filter((e) => /^Storey__/.test(e.key)).map((e) => e.label));
            Na__SiChartCore__StoreyLabelsOf.set(snapshot, storeyLabels);
        }
        const sentence = (part) => part.split(' ').map((word, i) => i === 0 || /^[A-Z0-9]{2,}$/.test(word) ? word : word.toLowerCase()).join(' ');   // <-- D4: "Interior decor", codes kept
        const unproposed = (part) => hasExisting ? part : part.replace(/^Proposed( |$)/, '');
        const text = String(label || '');
        const at = text.indexOf(', ');
        const isStorey = at >= 0 && (storeyLabels ? storeyLabels.has(text) : /Floor|Storey|Basement|Level/.test(text.slice(0, at)));
        if (isStorey) return { words : sentence(unproposed(text.slice(at + 2))), storey : text.slice(0, at).toLowerCase() };
        // Not a storey: each part of the label in words ("Main Building Model, Proposed Doors" to "Main building model · Doors")
        const parts = text.split(', ').map(unproposed).filter(Boolean).map(sentence);
        return { words : parts.join(' · ') || sentence(text), storey : '' };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Name for an Unnamed Material, From Where It Is Used (V6, design 3.5)
    // ------------------------------------------------------------
    // One reader for Resources and the Selection. Returns { name, context, read : 'told' },
    // or null when nothing names it. look (optional): Resources' row for materials that
    // look the same, { userNodeIndices, copies }: copies used in several categories are
    // named for none of them (D11).
    // ------------------------------------------------------------
    function Na__SiChartCore__UserName(snapshot, nodeIndex) {
        const node = snapshot.Nodes[nodeIndex];
        if (!node) return '';
        let at = node, steps = 0;
        while (at && !at.name && at.parentIndex >= 0 && steps < 4) { at = snapshot.Nodes[at.parentIndex]; steps += 1; }   // <-- The nearest named ancestor
        return at && at.name ? at.name : '';
    }
    function Na__SiChartCore__MaterialName(snapshot, materialId, look) {
        const material = snapshot && snapshot.Materials ? snapshot.Materials[materialId] : null;
        if (!material) return null;
        if (/Line/.test(material.type || '')) return { name : 'Linework material', context : '', read : 'told' };
        const users = (look && look.userNodeIndices) || material.userNodeIndices || [];
        const first = users.length ? snapshot.Nodes[users[0]] : null;
        if (first && first.isAppObject && !first.categoryKey) {                  // <-- D8: an app object's material is named from that object ("Vegetation · Fill material")
            const user = Na__SiChartCore__UserName(snapshot, first.nodeIndex);
            const parts = user ? Na__SiName__Read(user, '').parts.filter(Boolean) : [];
            if (parts.length) {
                const words = parts.join(' · ');
                return { name : /material$/i.test(words) ? words : words + ' material', context : '', read : 'told' };
            }
        }
        const keyOf = (node) => node.categoryKey || (node.isAppObject ? '__AppObjects' : '__Uncategorised');
        if (look && look.copies && look.copies.length > 1) {                     // <-- D11: copies over many categories are named for none of them
            const keys = new Set();
            for (const i of users) { const node = snapshot.Nodes[i]; if (node) keys.add(keyOf(node)); }
            if (keys.size > 1) return { name : 'default material', context : 'in ' + Na__SiChartCore__Count(keys.size) + ' categories', read : 'told' };
        }
        const entry = first ? snapshot.Groups.byCategory[keyOf(first)] : null;
        if (!entry) return null;
        const words = Na__SiChartCore__CategoryWords(snapshot, entry.label).words;
        return { name : words + ' · default material', context : '', read : 'told' };
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw a Legend for a Colourer into an Element
    // ------------------------------------------------------------
    function Na__SiChartCore__Legend(element, colourer, formatBound) {
        const doc = element.ownerDocument;
        element.textContent = '';
        element.className = 'na-si-chart__legend';
        if (colourer.ramp) {
            const item = doc.createElement('span');
            const ramp = doc.createElement('span'); ramp.className = 'na-si-chart__ramp';
            for (const colour of colourer.ramp.colours) { const i = doc.createElement('i'); i.style.background = colour; ramp.appendChild(i); }
            item.appendChild(ramp);
            const bounds = colourer.ramp.bounds.map((b) => (formatBound ? formatBound(b) : String(Math.round(b))));
            item.appendChild(doc.createTextNode('Triangles per m²: ' + bounds.map((b) => b.split(' ').join(String.fromCharCode(160))).join(' · ')));   // <-- F23: no comma lists of numbers with commas, no lone "k" on the next line
            const zero = doc.createElement('span');
            const key = doc.createElement('i'); key.className = 'na-si-chart__key'; key.style.background = colourer.ramp.zero;
            zero.append(key, doc.createTextNode('None'));
            element.append(item, zero);
            return;
        }
        for (const entry of colourer.legend) {
            const item = doc.createElement('span');
            const key  = doc.createElement('i'); key.className = 'na-si-chart__key'; key.style.background = entry.colour;
            item.append(key, doc.createTextNode(entry.label));
            element.appendChild(item);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | A Colour With an Alpha (hex in, rgba out)
    // ------------------------------------------------------------
    function Na__SiChartCore__Alpha(hex, alpha) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
        if (!m) return hex;
        const v = parseInt(m[1], 16);
        return 'rgba(' + ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + alpha + ')';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Axes
// -----------------------------------------------------------------------------

    // FUNCTION | Nice Ticks (Heckbert): 3 to 5 round steps from 0 to at least max
    // ------------------------------------------------------------
    function Na__SiChartCore__NiceTicks(max, wanted) {
        const top = max > 0 && Number.isFinite(max) ? max : 1;
        const nice = (x, round) => {
            const exp = Math.floor(Math.log10(x)), f = x / Math.pow(10, exp);
            let nf;
            if (round) nf = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
            else       nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
            return nf * Math.pow(10, exp);
        };
        const step  = nice(nice(top, false) / Math.max(1, (wanted || 4) - 1), true);
        const ticks = [];
        for (let v = 0; v < top + step * 0.999; v += step) ticks.push(+v.toPrecision(12));
        return { ticks, top : ticks[ticks.length - 1], step };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Canvas and Tip
// -----------------------------------------------------------------------------

    // FUNCTION | Size a Canvas to Its Box at Its Own Window's Pixel Ratio
    // ------------------------------------------------------------
    // Returns { ctx, width, height, ratio } in CSS pixels, the context scaled, or null
    // when the canvas has no size (hidden).
    // ------------------------------------------------------------
    function Na__SiChartCore__FitCanvas(canvas) {
        const win    = canvas.ownerDocument.defaultView;
        const width  = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!win || width < 2 || height < 2) return null;
        const ratio = win.devicePixelRatio || 1;
        const w = Math.round(width * ratio), h = Math.round(height * ratio);
        if (canvas.width !== w)  canvas.width  = w;
        if (canvas.height !== h) canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        return { ctx, width, height, ratio };
    }
    // ------------------------------------------------------------


    // FUNCTION | Watch an Element's Size in Its Own Window (returns the stop)
    // ------------------------------------------------------------
    // Re-made by the caller on Pop Out and Dock: an observer belongs to one window.
    // ------------------------------------------------------------
    function Na__SiChartCore__WatchSize(element, onResize) {
        const win = element.ownerDocument.defaultView;
        if (!win || typeof win.ResizeObserver !== 'function') return () => {};
        const observer = new win.ResizeObserver(() => onResize());
        observer.observe(element);
        let media = null;
        const onRatio = () => { onResize(); listenRatio(); };
        const listenRatio = () => {
            if (media) media.removeEventListener('change', onRatio);
            media = win.matchMedia ? win.matchMedia('(resolution: ' + (win.devicePixelRatio || 1) + 'dppx)') : null;
            if (media) media.addEventListener('change', onRatio);
        };
        listenRatio();
        return () => { observer.disconnect(); if (media) media.removeEventListener('change', onRatio); };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Dark Hover Tip (one per chart host)
    // ------------------------------------------------------------
    // Returns { show(html, clientX, clientY, flipAtRight), hide(), el }. Placed in its
    // host's own document, kept inside the host's box.
    // ------------------------------------------------------------
    function Na__SiChartCore__Tip(host) {
        const doc = host.ownerDocument;
        const tip = doc.createElement('div');
        tip.className = 'na-si-chart__tip';
        tip.hidden = true;
        host.appendChild(tip);
        return {
            el   : tip,
            show : (rows, x, y, rightEdge) => {
                const doc = tip.ownerDocument;                                   // <-- The window it is in now (Pop Out, Dock)
                tip.textContent = '';
                for (const row of rows) {
                    const line = doc.createElement('div');
                    line.className = row.title ? 'na-si-chart__tip-title' : 'na-si-chart__tip-row';
                    if (row.title) line.textContent = row.title;
                    else {
                        const a = doc.createElement('span'); a.textContent = row.label;
                        const b = doc.createElement('b');    b.textContent = row.value;
                        line.append(a, b);
                    }
                    tip.appendChild(line);
                }
                tip.hidden = false;
                const box  = host.getBoundingClientRect();
                const tw   = tip.offsetWidth, th = tip.offsetHeight;
                const edge = Number.isFinite(rightEdge) ? rightEdge : box.right;
                let left = x - box.left + 12;
                if (x + 12 + tw > edge) left = x - box.left - 12 - tw;           // <-- Flip left at the right edge
                let top = y - box.top + 12;
                if (top + th > box.height) top = Math.max(0, y - box.top - 12 - th);
                tip.style.left = Math.max(0, left) + 'px';
                tip.style.top  = Math.max(0, top) + 'px';
            },
            // Above a row (never over it): below it only when there is no room above (the MANAGER's F16)
            showAbove : (rows, x, anchorRect) => {
                tip.textContent = '';
                for (const row of rows) {
                    const line = doc.createElement('div');
                    line.className = row.title ? 'na-si-chart__tip-title' : 'na-si-chart__tip-row';
                    if (row.title) line.textContent = row.title;
                    else { const a = doc.createElement('span'); a.textContent = row.label; const b = doc.createElement('b'); b.textContent = row.value; line.append(a, b); }
                    tip.appendChild(line);
                }
                tip.hidden = false;
                const box = host.getBoundingClientRect();
                const tw = tip.offsetWidth, th = tip.offsetHeight;
                let left = Math.min(x - box.left - tw / 2, box.width - tw);
                let top  = anchorRect.top - box.top - th - 4;
                if (anchorRect.top - th - 4 < 0) top = anchorRect.bottom - box.top + 4;
                tip.style.left = Math.max(0, left) + 'px';
                tip.style.top  = top + 'px';
            },
            hide : () => { tip.hidden = true; }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Make an Element in a Document
    // ------------------------------------------------------------
    function Na__SiChartCore__El(doc, tag, className, text) {
        const el = doc.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined && text !== null) el.textContent = text;
        return el;
    }
    // ------------------------------------------------------------


    // FUNCTION | Cut a Long Name in the Middle (keeps both ends readable)
    // ------------------------------------------------------------
    function Na__SiChartCore__MiddleCut(text, maxChars) {
        const s = String(text || '');
        if (s.length <= maxChars) return s;
        const keep = Math.max(2, maxChars - 1);
        const head = Math.ceil(keep * 0.55), tail = keep - head;
        return s.slice(0, head) + '…' + s.slice(s.length - tail);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Chart Core API
    // ------------------------------------------------------------
    export {
        Na__SiChartCore__Count,
        Na__SiChartCore__Mb,
        Na__SiChartCore__Ms,
        Na__SiChartCore__Pct,
        Na__SiChartCore__Clock,
        Na__SiChartCore__Measure,
        Na__SiChartCore__MeasureName,
        Na__SiChartCore__ColoursFor,
        Na__SiChartCore__Categorical,
        Na__SiChartCore__TypeColour,
        Na__SiChartCore__Quantiles,
        Na__SiChartCore__CategoryWords,
        Na__SiChartCore__MaterialName,
        Na__SiChartCore__UserName,
        Na__SiChartCore__HasStoreys,
        Na__SiChartCore__NodeColourer,
        Na__SiChartCore__Legend,
        Na__SiChartCore__Alpha,
        Na__SiChartCore__NiceTicks,
        Na__SiChartCore__FitCanvas,
        Na__SiChartCore__WatchSize,
        Na__SiChartCore__Tip,
        Na__SiChartCore__El,
        Na__SiChartCore__MiddleCut
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
