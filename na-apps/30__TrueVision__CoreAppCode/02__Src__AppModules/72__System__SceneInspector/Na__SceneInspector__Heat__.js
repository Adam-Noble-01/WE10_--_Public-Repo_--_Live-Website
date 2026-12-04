// =============================================================================
// SCENE INSPECTOR - HEAT IN 3D
// =============================================================================
//
// FILE       : Na__SceneInspector__Heat__.js
// NAMESPACE  : Na__SiHeat
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Paint the 3D view by density, so the weight shows in the building
//              itself, and put every material and every line back exactly
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Design contract section 3.9 (mock-up M14), the Designer's reference script's
//   rules: each mesh's Size by measure per m² of its own footprint (the snapshot's
//   footprint, X by Z in world metres, floored at 0.01 m²). Five classes on the
//   blue ramp from quantiles (20, 40, 60, 80 %) of log10 density over the DISTINCT
//   values (rounded to 0.05) of the shown, non-shell meshes, so thousands of tiny
//   boxes at the floor cannot collapse the classes. Fat lines are never classed.
// - The paint: one class material for each own material and colour it needs (shared
//   between meshes that shared the material), made new of the same kind with the
//   look-giving settings copied (never a clone: no userData, no textures, emissive
//   off), so the app's lighting stays and the colour is the message. It carries the
//   clippingPlanes array of the material it covers (the same array), so a section
//   cut stays cut. The shell (Walls, Roofs, Floors, the main building model, Stairs,
//   Windows, Doors, landscape, site boundaries) is glass: #d9d9d9 at 0.12, depth
//   writes off. Linework is hidden by a hidden material (visible false) of its own
//   kind: Heat never sets an object's visible flag, so distance culling and Heat
//   never fight over one.
// - Materials only: no geometry, attribute, flag or userData is changed. Each object
//   Heat paints is kept in a Map with its own material object (or array); Off puts
//   that exact object back where Heat's material is still on, and disposes Heat's.
//   Off comes from the legend, the toolbar, Close (the shell calls Off), a design
//   phase switch and a render engine switch (Na__SiSeam__ENGINE_EVENT, heard on
//   window with capture, so it runs before the app swaps materials).
// - While on, the snapshot reads each object's own material through
//   Na__SiSnap__SetStandIn, so the inspector's figures are of the model, never of
//   the paint.
// - It reads the scene only through the snapshot (Na__SiSnap__ObjectAt), and asks
//   the app for a frame and for the 3D view's box only through the seams.
// - The legend card sits over the 3D view's bottom-left corner in the main page
//   (popped out or not), 16 px in, 300 px wide; Off at its right. Anything already
//   at that corner (the presentation carousel) keeps it clear: the card stands
//   16 px above it, checked again each second while on.
//
// INTEGRATION:
// - Loaded by Na__SceneInspector__Shell__.js on the first press of the toolbar
//   toggle (Coding Monkey 01's): Na__SiHeat__Toggle, Na__SiHeat__IsOn,
//   Na__SiHeat__Off (on Close), and 'na-si-heat-change' on document ({ on }).
// - Na__SiHeat__Refresh: Size by changed (heard here too) or the scene was read
//   again. Na__SiHeat__Info: its classes and counts, for tests and the twin.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version, to the design contract 3.9 and the MANAGER's board post 2.
// - Round 4 (board posts 4 and 6): H1, the snapshot reads own materials through
//   Na__SiSnap__SetStandIn while on; H2, the legend stands clear of the carousel;
//   H3, off on a render engine switch (capture), class materials made new (no
//   userData copied) carrying the covered material's clippingPlanes, linework
//   hidden by material, never by its visible flag.
// - Round 4 (the twin): which categories are shell (glass) is the app's word: the
//   seam Na__SiSeam__SHELL_PATTERN when the app gives it, else Tunables.ShellPattern.
//   ValeVision splits its main building by sub-category, so "MainBuildingModel" made
//   every one of them glass there, the sofas too.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Snapshot, the Options and the Seams
    // ------------------------------------------------------------
    import * as Na__SiSnap from './Na__SceneInspector__Snapshot__.js';
    import { Na__SiSel__GetOption, Na__SiSel__OnOption } from './Na__SceneInspector__Selection__.js';
    import * as Na__SiSeams from './Na__SceneInspector__AppSeams__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Tunables and Looks (design 3.9)
    // ------------------------------------------------------------
    const Na__SiHeat__Tunables = {
        Ramp          : ['#84b9f3', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'],   // <-- The sequential blue ramp, light to dark
        Quantiles     : [0.2, 0.4, 0.6, 0.8],
        LogStep       : 20,                                                      // <-- Distinct values rounded to 1/20 (0.05) in log10
        FootprintMinM2: 0.01,
        ShellColour   : '#d9d9d9',
        ShellOpacity  : 0.12,
        ShellPattern  : /(Walls|Roofs|Floors|MainBuildingModel|Stairs|Windows|Doors|LandscapeEnvironment|SiteBoundaries)/,   // <-- Category keys drawn as glass, unless the app's seam Na__SiSeam__SHELL_PATTERN says
        LegendInsetPx : 16,
        LegendWidthPx : 300,
        LegendZ       : 1005,                                                    // <-- Above the carousel's bar (1004) if they ever meet
        KeepClearMs   : 1000,                                                    // <-- How often the corner is checked for something new (the carousel shown or hidden)
        KeepClearMaxShare : 0.5,                                                 // <-- An element taller than half the 3D view is a layer, not something to stand above
        Event         : 'na-si-heat-change'
    };
    const Na__SiHeat__CopiedSettings = ['side', 'flatShading', 'roughness', 'metalness', 'shininess', 'reflectivity',
        'alphaTest', 'depthTest', 'depthWrite', 'transparent', 'opacity', 'polygonOffset', 'polygonOffsetFactor',
        'polygonOffsetUnits', 'wireframe', 'fog', 'toneMapped', 'forceSinglePass', 'clippingPlanes', 'clipIntersection',
        'clipShadows'];                                                          // <-- clippingPlanes by reference: the app moves the planes in place
    const Na__SiHeat__MeasureWords = {
        tris : 'triangles', drawn : 'triangles drawn', verts : 'vertices', draws : 'draw calls',
        mats : 'materials', memMb : 'MB', lines : 'line segments'
    };
    // ------------------------------------------------------------


    // MODULE VARIABLES | What Heat Has Changed, to Put Back
    // ------------------------------------------------------------
    const Na__SiHeat__State = {
        on       : false,
        own      : new Map(),                                                    // <-- object -> [its own material (or array), Heat's material]
        made     : new Set(),                                                    // <-- Every material Heat made, disposed on Off
        legend   : null,
        clearTimer : 0,
        offs     : [],                                                           // <-- Listeners to remove on Off
        info     : null                                                          // <-- { sizeBy, breaks, classes, shell, painted, materials, linesHidden }
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Seam if the App Gives It (Coding Monkey 01's file)
    // ------------------------------------------------------------
    function Na__SiHeat__Seam(name) {
        const fn = Na__SiSeams[name];
        return typeof fn === 'function' ? fn : null;
    }
    function Na__SiHeat__ShellPattern() {
        const seam = Na__SiSeams['Na__SiSeam__' + 'SHELL_PATTERN'];
        return seam instanceof RegExp ? seam : Na__SiHeat__Tunables.ShellPattern;   // <-- The app's word on its shell categories first
    }
    function Na__SiHeat__RequestFrame() {
        const ask = Na__SiHeat__Seam('Na__SiSeam__' + 'RequestRender');
        if (ask) { try { ask(); return; } catch (error) { /* fall through */ } }
        window.dispatchEvent(new Event('resize'));                               // <-- Until the seam exists: the app draws on a resize
    }
    function Na__SiHeat__ViewHost() {
        const host = Na__SiHeat__Seam('Na__SiSeam__' + 'ViewHost');
        if (host) { try { const el = host(); if (el) return el; } catch (error) { /* fall through */ } }
        let best = null, area = 0;                                               // <-- Until the seam exists: the largest canvas outside the inspector
        for (const canvas of document.querySelectorAll('canvas')) {
            if (canvas.closest('#naSceneInspector')) continue;
            const r = canvas.getBoundingClientRect();
            if (r.width * r.height > area) { area = r.width * r.height; best = canvas; }
        }
        return best ? best.parentElement : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Mesh's Own Footprint in m² (an Instanced Mesh: One Instance's, Design 3.9 "times their count")
    // ------------------------------------------------------------
    // The snapshot's footprint of an instanced mesh spans every instance; Heat divides all
    // the instances' measure by ONE instance's footprint, as the design's reference does.
    // ------------------------------------------------------------
    function Na__SiHeat__FootprintOf(node, object) {
        if (node.family !== 'instanced' || !object.geometry) return node.footprintM2 || 0;
        const geometry = object.geometry;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        if (!geometry.boundingBox) return node.footprintM2 || 0;
        const box = geometry.boundingBox.clone().applyMatrix4(object.matrixWorld);
        return (box.max.x - box.min.x) * (box.max.z - box.min.z);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Break as the Legend Reads It ("224", "2.8 k", "15.8 k", "100 k")
    // ------------------------------------------------------------
    function Na__SiHeat__Short(value) {
        if (!Number.isFinite(value)) return '';
        if (value < 10) return value.toFixed(value < 1 ? 2 : 1);
        if (value < 1000) return String(Math.round(value));
        if (value < 1e6) { const k = value / 1000; return (k < 100 ? k.toFixed(1) : String(Math.round(k))) + ' k'; }
        const m = value / 1e6;
        return (m < 100 ? m.toFixed(1) : String(Math.round(m))) + ' M';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell the Shell (and Anyone Else) That Heat Went On or Off
    // ------------------------------------------------------------
    function Na__SiHeat__Tell() {
        document.dispatchEvent(new CustomEvent(Na__SiHeat__Tunables.Event, { detail : { on : Na__SiHeat__State.on } }));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Paint and Restore
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Class Every Mesh and Paint It; Hide the Linework
    // ------------------------------------------------------------
    function Na__SiHeat__Paint(snapshot) {
        const T = Na__SiHeat__Tunables;
        const state = Na__SiHeat__State;
        const sizeBy = Na__SiSel__GetOption('sizeBy') || 'tris';
        const key = Na__SiHeat__MeasureWords[sizeBy] ? sizeBy : 'tris';

        // 1. Every mesh with its density (fat lines are meshes in three.js: never classed)
        const rows = [];
        const shellPattern = Na__SiHeat__ShellPattern();
        snapshot.Nodes.forEach((node, index) => {
            if (!node.own || !node.own.meshCount || (node.family !== 'mesh' && node.family !== 'instanced')) return;
            const object = Na__SiSnap.Na__SiSnap__ObjectAt(snapshot, index);
            if (!object || !object.isMesh || !object.material || object.isLineSegments2 || object.isLine2) return;
            const density = Na__SiSnap.Na__SiSnap__MeasureOf(node, key, 'own') / Math.max(T.FootprintMinM2, Na__SiHeat__FootprintOf(node, object));
            rows.push({ object, density, shell : shellPattern.test(node.categoryKey || ''), shown : node.visibleEffective !== false });
        });

        // 2. Breaks from the distinct log10 densities of the shown, non-shell meshes
        const logs = [...new Set(rows.filter((r) => !r.shell && r.shown && r.density > 0).map((r) => Math.round(Math.log10(r.density) * T.LogStep) / T.LogStep))].sort((a, b) => a - b);
        const breaks = logs.length ? T.Quantiles.map((q) => Math.pow(10, logs[Math.floor(q * (logs.length - 1))])) : [];
        const classOf = (d) => breaks.filter((b) => d > b).length;

        // 3. The paint: one class material per own material and colour
        const made = new Map();
        const classes = [0, 0, 0, 0, 0];
        let shell = 0, painted = 0;
        for (const row of rows) {
            const own = row.object.material;
            const first = Array.isArray(own) ? own[0] : own;
            if (!first || !first.color) continue;                                // <-- A material with no colour (a shader) keeps its look
            const colour = row.shell ? T.ShellColour : T.Ramp[classOf(row.density)];
            const madeKey = first.uuid + '|' + colour;
            let heat = made.get(madeKey);
            if (!heat) {
                heat = Na__SiHeat__MakeLike(first, colour, row.shell);
                made.set(madeKey, heat);
            }
            Na__SiHeat__Wear(row.object, heat);
            painted += 1;
            if (row.shell) shell += 1;
            else if (row.shown) classes[classOf(row.density)] += 1;
        }

        // 4. Linework hidden while on: a hidden material of its own kind, never its visible flag
        const hiders = new Map();
        let linesHidden = 0;
        snapshot.Nodes.forEach((node, index) => {
            if (node.family !== 'line') return;
            const object = Na__SiSnap.Na__SiSnap__ObjectAt(snapshot, index);
            if (!object || !object.material || state.own.has(object)) return;
            const own = object.material;
            const hide = (material) => {
                if (!material) return material;
                let hider = hiders.get(material.constructor);
                if (!hider) { hider = Na__SiHeat__MakeHider(material); hiders.set(material.constructor, hider); }
                return hider;
            };
            Na__SiHeat__Wear(object, Array.isArray(own) ? own.map(hide) : hide(own));
            linesHidden += 1;
        });

        state.info = { sizeBy : key, breaks, classes, shell, painted, materials : made.size, linesHidden };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put Back Every Material and Line Exactly
    // ------------------------------------------------------------
    function Na__SiHeat__Restore() {
        const state = Na__SiHeat__State;
        for (const [object, [own, heat]] of state.own) {
            if (object.material === heat) object.material = own;                 // <-- The exact object back, only where Heat's is still on: a later change by the app stands
        }
        for (const material of state.made) material.dispose();
        state.own = new Map(); state.made = new Set();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put Heat's Material on an Object, Its Own Kept in the Map
    // ------------------------------------------------------------
    function Na__SiHeat__Wear(object, heat) {
        const state = Na__SiHeat__State;
        state.own.set(object, [object.material, heat]);
        if (Array.isArray(heat)) heat.forEach((m) => m && state.made.add(m)); else state.made.add(heat);
        object.material = heat;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Class Material: New, of the Same Kind, the Look Copied, the Colour Set
    // ------------------------------------------------------------
    function Na__SiHeat__MakeLike(first, colour, shell) {
        const T = Na__SiHeat__Tunables;
        let made = null;
        try { made = new first.constructor(); } catch (error) { made = null; }
        if (!made || !made.color || !made.color.isColor) {                       // <-- A kind that cannot be made bare: a copy, its textures off
            made = first.clone();
            made.map = null;
            if ('emissiveMap' in made) made.emissiveMap = null;
        }
        for (const key of Na__SiHeat__CopiedSettings) if (key in first && key in made) made[key] = first[key];
        made.color.set(colour);
        if (made.emissive && made.emissive.isColor) made.emissive.set('#000000');
        made.vertexColors = false;
        if (shell) { made.transparent = true; made.opacity = T.ShellOpacity; made.depthWrite = false; }
        made.name = 'Na__SiHeat__' + (shell ? 'Shell' : colour.slice(1));
        made.userData = { Na__SceneInspectorOwned : true };
        made.needsUpdate = true;
        return made;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Hidden Material of a Line's Own Kind (three.js draws nothing with it)
    // ------------------------------------------------------------
    function Na__SiHeat__MakeHider(material) {
        let hider = null;
        try { hider = new material.constructor(); } catch (error) { hider = null; }
        if (!hider || !hider.isMaterial) hider = material.clone();
        hider.visible  = false;
        hider.name     = 'Na__SiHeat__Hidden';
        hider.userData = { Na__SceneInspectorOwned : true };
        return hider;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What an Object Really Wears, for the Snapshot (H1)
    // ------------------------------------------------------------
    function Na__SiHeat__StandIn(object) {
        const entry = Na__SiHeat__State.own.get(object);
        return entry && object.material === entry[1] ? entry[0] : undefined;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Legend Card (design 3.9, M14)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build or Rebuild the Card From the Current Info
    // ------------------------------------------------------------
    function Na__SiHeat__Legend() {
        const T = Na__SiHeat__Tunables;
        const state = Na__SiHeat__State;
        const info = state.info;
        if (!info) return;
        const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text !== undefined) e.textContent = text; return e; };
        const card = state.legend || el('div', '');
        card.textContent = '';
        card.className = 'na-si-heat-legend';
        card.setAttribute('role', 'group');
        card.setAttribute('aria-label', 'Heat in 3D legend');
        card.style.cssText = 'position:fixed;z-index:' + T.LegendZ + ';width:' + T.LegendWidthPx + 'px;box-sizing:border-box;padding:10px 12px 10px;' +
            'background:#ffffff;border:1px solid rgba(23,43,58,0.12);border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.14);' +
            'font-family:"Open Sans",sans-serif;font-size:11.5px;color:#172b3a;pointer-events:auto;';

        // Title row: HEAT IN 3D, what it measures, Off
        const head = el('div', 'display:flex;align-items:baseline;gap:6px;margin-bottom:8px;');
        head.append(el('span', 'font-size:11px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;color:#5c6b78;white-space:nowrap;', 'Heat in 3D'),
                    el('span', 'color:#8995a0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;', Na__SiHeat__MeasureWords[info.sizeBy] + ' per m² of footprint'));
        const off = el('button', 'margin-left:auto;border:none;background:none;padding:0 2px;font:inherit;color:#2370cd;cursor:pointer;', 'Off');
        off.type = 'button';
        off.addEventListener('click', () => Na__SiHeat__Off());
        head.append(off);

        // The five steps, the four breaks under the joins
        const bar = el('div', 'display:flex;gap:2px;height:10px;');
        T.Ramp.forEach((colour, i) => {
            const step = el('span', 'flex:1 1 0;background:' + colour + ';' + (i === 0 ? 'border-radius:2px 0 0 2px;' : i === T.Ramp.length - 1 ? 'border-radius:0 2px 2px 0;' : ''));
            step.title = info.classes[i] + (info.classes[i] === 1 ? ' object' : ' objects');
            bar.append(step);
        });
        const marks = el('div', 'position:relative;height:16px;margin-top:3px;color:#5c6b78;font-variant-numeric:tabular-nums;');
        info.breaks.forEach((b, i) => {
            const at = ((i + 1) / T.Ramp.length) * 100;
            marks.append(el('span', 'position:absolute;top:0;right:calc(' + (100 - at).toFixed(2) + '% + 2px);white-space:nowrap;', Na__SiHeat__Short(b)));
        });

        // Shell and linework
        const foot = el('div', 'display:flex;align-items:center;gap:6px;margin-top:6px;color:#5c6b78;');
        foot.append(el('span', 'width:14px;height:10px;border-radius:2px;border:1px solid rgba(23,43,58,0.18);background:rgba(217,217,217,0.45);flex:0 0 auto;'),
                    el('span', '', 'Shell, shown as glass'),
                    el('span', 'margin-left:auto;color:#8995a0;', 'Linework hidden'));

        card.append(head, bar, marks, foot);
        if (!state.legend) { document.body.appendChild(card); state.legend = card; }
        Na__SiHeat__PlaceLegend();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Over the 3D View's Bottom-left Corner, 16 px In
    // ------------------------------------------------------------
    function Na__SiHeat__PlaceLegend() {
        const T = Na__SiHeat__Tunables;
        const card = Na__SiHeat__State.legend;
        if (!card) return;
        const host = Na__SiHeat__ViewHost();
        const r = host ? host.getBoundingClientRect() : { left : 0, top : 0, bottom : window.innerHeight, height : window.innerHeight };
        const left = Math.round(r.left + T.LegendInsetPx);
        let bottom = Math.round(window.innerHeight - r.bottom + T.LegendInsetPx);
        card.style.left = left + 'px';
        card.style.bottom = bottom + 'px';

        // Anything already at the corner (the carousel's cards): stand 16 px above it
        const tall = (r.height || window.innerHeight) * T.KeepClearMaxShare;
        for (let pass = 0; pass < 3; pass++) {
            const height = card.offsetHeight || 90;
            const top = window.innerHeight - bottom - height;
            let lift = 0;
            const xs = [left + 2, left + T.LegendWidthPx / 2, left + T.LegendWidthPx - 2];
            const ys = [top + 2, top + height / 2, top + height - 2];
            for (const x of xs) for (const y of ys) {
                for (const hit of document.elementsFromPoint(x, y)) {
                    if (hit === card || card.contains(hit) || hit === document.body || hit === document.documentElement) continue;
                    if (hit.tagName === 'CANVAS' || (host && (hit === host || hit.contains(host))) || hit.closest('#naSceneInspector')) continue;
                    const box = hit.getBoundingClientRect();
                    if (box.height <= 0 || box.height > tall) continue;            // <-- A whole-view layer is not something to stand above
                    lift = Math.max(lift, Math.round(window.innerHeight - box.top + T.LegendInsetPx));
                }
            }
            if (lift <= bottom) break;
            bottom = lift;
            card.style.bottom = bottom + 'px';
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Is Heat On?
    // ------------------------------------------------------------
    function Na__SiHeat__IsOn() {
        return Na__SiHeat__State.on;
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn Heat On (from the latest snapshot); false when there is none yet
    // ------------------------------------------------------------
    function Na__SiHeat__On() {
        const state = Na__SiHeat__State;
        if (state.on) return true;
        const snapshot = Na__SiSnap.Na__SiSnap__GetLast();
        if (!snapshot) return false;
        Na__SiHeat__Paint(snapshot);
        state.on = true;
        if (typeof Na__SiSnap.Na__SiSnap__SetStandIn === 'function') {          // <-- H1: a read while on is of the model
            Na__SiSnap.Na__SiSnap__SetStandIn(Na__SiHeat__StandIn);
            state.offs.push(() => Na__SiSnap.Na__SiSnap__SetStandIn(null));
        }
        Na__SiHeat__Legend();
        const onSwitch = () => Na__SiHeat__Off();                                // <-- A design phase or render engine switch: Heat turns itself off first
        [Na__SiSeams.Na__SiSeam__PHASE_EVENT, Na__SiSeams['Na__SiSeam__' + 'ENGINE_EVENT']].forEach((name) => {
            if (!name) return;
            window.addEventListener(name, onSwitch, true);                       // <-- Capture: before the app's own listener swaps materials
            state.offs.push(() => window.removeEventListener(name, onSwitch, true));
        });
        state.clearTimer = window.setInterval(() => Na__SiHeat__PlaceLegend(), Na__SiHeat__Tunables.KeepClearMs);
        state.offs.push(() => { window.clearInterval(state.clearTimer); state.clearTimer = 0; });
        const onResize = () => Na__SiHeat__PlaceLegend();
        window.addEventListener('resize', onResize);
        state.offs.push(() => window.removeEventListener('resize', onResize));
        state.offs.push(Na__SiSel__OnOption((key) => { if (key === 'sizeBy') Na__SiHeat__Refresh(); }));
        Na__SiHeat__RequestFrame();
        Na__SiHeat__Tell();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn Heat Off: Everything Back
    // ------------------------------------------------------------
    function Na__SiHeat__Off() {
        const state = Na__SiHeat__State;
        if (!state.on) return;
        Na__SiHeat__Restore();
        for (const off of state.offs.splice(0)) { try { off(); } catch (error) { /* already gone */ } }
        if (state.legend) { state.legend.remove(); state.legend = null; }
        state.on = false;
        state.info = null;
        Na__SiHeat__RequestFrame();
        Na__SiHeat__Tell();
    }
    // ------------------------------------------------------------


    // FUNCTION | Toggle (the toolbar button); returns whether Heat is on
    // ------------------------------------------------------------
    function Na__SiHeat__Toggle() {
        if (Na__SiHeat__State.on) Na__SiHeat__Off();
        else Na__SiHeat__On();
        return Na__SiHeat__State.on;
    }
    // ------------------------------------------------------------


    // FUNCTION | Paint Again: Size by Changed, or the Scene Was Read Again
    // ------------------------------------------------------------
    function Na__SiHeat__Refresh() {
        const state = Na__SiHeat__State;
        if (!state.on) return;
        const snapshot = Na__SiSnap.Na__SiSnap__GetLast();
        Na__SiHeat__Restore();
        if (!snapshot) { Na__SiHeat__Off(); return; }
        Na__SiHeat__Paint(snapshot);
        Na__SiHeat__Legend();
        Na__SiHeat__RequestFrame();
    }
    // ------------------------------------------------------------


    // FUNCTION | What Heat Painted (tests, the twin)
    // ------------------------------------------------------------
    function Na__SiHeat__Info() {
        const info = Na__SiHeat__State.info;
        return info ? Object.assign({ on : Na__SiHeat__State.on }, info, { breaks : info.breaks.slice(), classes : info.classes.slice() }) : { on : false };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Heat in 3D
    // ------------------------------------------------------------
    export {
        Na__SiHeat__IsOn,
        Na__SiHeat__On,
        Na__SiHeat__Off,
        Na__SiHeat__Toggle,
        Na__SiHeat__Refresh,
        Na__SiHeat__Info
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
