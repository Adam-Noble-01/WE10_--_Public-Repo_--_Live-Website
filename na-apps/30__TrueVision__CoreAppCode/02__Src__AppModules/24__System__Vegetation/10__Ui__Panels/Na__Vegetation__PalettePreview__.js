// =============================================================================
// TRUEVISION3D - VEGETATION - HORIZONTAL PALETTE FOLIAGE PREVIEW
// =============================================================================
//
// FILE       : Na__Vegetation__PalettePreview__.js
// NAMESPACE  : Na__VegPalPrev
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Render a live horizontal left-to-right elevation preview of a
//              vegetation palette's foliage mix using the real plant linework
//              engine, showing relative heights, scales and probability weights
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "Improve the vegeatation pallets so it shows you an actual
//   preview of the vegetation collection so horintonally left to right it renders
//   a rough space showing the foliage."
// - HORIZONTAL ELEVATION STRIP: draws a deterministic seeded run of plants along
//   an architectural ground line from left to right. Species counts follow the
//   palette's exact probability shares (largest-remainder stratification), so
//   dragging any slider immediately rebalances the foliage strip.
// - TRUE RELATIVE SCALE: every plant builds through Na__VegBuild__BuildPlant and
//   Na__VegContour__DrawBush at its real Asset__Size multiplied by its per-item
//   scale and the tool's Plant scale, framed against clean horizontal metre
//   height reference lines so a bed of small shrubs reads very differently from
//   a tall flowering border or orchard trees.
// - PAINTER'S ORDER DEPTH: taller species sit slightly toward the back and lower
//   plants slightly forward; each plant paints its white fill before its crisp
//   linework (and lighter fine grass strokes), so overlapping foliage occludes
//   cleanly just as in the 3D whitecard view.
//
// INTEGRATION:
// - Mounted inside ./Na__Vegetation__PaletteEditor__.js and painted into visual
//   cards inside ./Na__Vegetation__PaletteBrowser__.js.
// - Styled by ./Na__Vegetation__Styles__Panels__.css (.na-veg-pal-preview*).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.1.0 (ValeVision3D v2.99.57)
// - Exported Na__VegPalPrev__PaintCanvas for visual Palette Browser cards
//   (supporting custom width/height, deterministic per-palette seeds and bounded
//   card plant counts, returning whether real plants were painted so cache writes
//   never store loading placeholders).
// - Scaled architectural height tick intervals cleanly up through 4 m orchard
//   trees and 14.5 m woodland / conifer forest palettes without label overlap.
//
// 15-Dec-2026 - Version 1.0.2 (ValeVision3D v2.99.55)
// - Wall Vine recipes always render front-facing (yawDeg = 0) in the horizontal foliage
//   strip so flat climbers read cleanly instead of turning edge-on.
//
// 15-Dec-2026 - Version 1.0.1 (ValeVision3D v2.99.49)
// - Full-width twin-panel responsiveness: canvas spans 100% width immediately,
//   ResizeObserver watches both root and canvas so pop-out stylesheet load and
//   split-pane drags always repaint at full width, and MAX_PLANTS scales up to
//   24 across wider horizontal beds.
//
// 15-Dec-2026 - Version 1.0.0 (ValeVision3D v2.99.49)
// - Initial build: horizontal left-to-right linework foliage collection preview
//   with height reference ticks, stratified probability layout, painter's order
//   occlusion, and Shuffle control.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Plant Engine, Seeded RNG, Runtime and Panel Elements
    // ------------------------------------------------------------
    import { Na__VegBuild__BuildPlant } from '../01__Core__Engine/Na__Vegetation__BushBuilder__.js';
    import { Na__VegContour__CreateOut, Na__VegContour__ResetOut, Na__VegContour__DrawBush } from '../01__Core__Engine/Na__Vegetation__Contour__.js';
    import { Na__VegRand__Create } from '../01__Core__Engine/Na__Vegetation__Random__.js';
    import { Na__VegBrush__SharesOf } from '../01__Core__Engine/Na__Vegetation__BrushModel__.js';
    import { Na__VegData__IsWallRecipe } from '../02__Core__Data/Na__Vegetation__SceneData__.js';
    import { Na__VegRun__GetLayer } from '../03__System__SceneLayer/Na__Vegetation__Runtime__.js';
    import { Na__VegShell__El } from './Na__Vegetation__PanelShell__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Shared Scratch Buffer
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Canvas Framing and Layout Bounds
    // ------------------------------------------------------------
    const Na__VegPalPrev__DEFAULT_W_PX    = 288;
    const Na__VegPalPrev__CANVAS_H_PX     = 126;
    const Na__VegPalPrev__GROUND_BAND_PX  = 16;                                // <-- Soil band under the ground line
    const Na__VegPalPrev__TOP_PAD_PX      = 12;
    const Na__VegPalPrev__LEFT_PAD_PX     = 30;                                // <-- Room for left-hand metre ticks
    const Na__VegPalPrev__RIGHT_PAD_PX    = 10;
    const Na__VegPalPrev__MIN_PLANTS      = 5;
    const Na__VegPalPrev__MAX_PLANTS      = 24;                                // <-- Fills wide twin-panel horizontal beds evenly edge to edge
    const Na__VegPalPrev__DEFAULT_SEED    = 40715;
    const Na__VegPalPrev__DEBOUNCE_MS     = 55;
    // ------------------------------------------------------------

    // MODULE VARIABLES | Shared Contour Scratch Buffer (zero per-frame alloc)
    // ------------------------------------------------------------
    let Na__VegPalPrev__ScratchOut = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Layout and Framing Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Shared Contour Output Buffer
    // ------------------------------------------------------------
    function Na__VegPalPrev__Out() {
        if (!Na__VegPalPrev__ScratchOut) {
            Na__VegPalPrev__ScratchOut = Na__VegContour__CreateOut(60000, 30000, 60000, 30000);
        }
        return Na__VegPalPrev__ScratchOut;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clean Architectural Height Tick Interval in Metres
    // ------------------------------------------------------------
    function Na__VegPalPrev__HeightStepM(maxHeightM) {
        if (maxHeightM <= 0.7)  return 0.25;
        if (maxHeightM <= 1.6)  return 0.5;
        if (maxHeightM <= 3.6)  return 1.0;
        if (maxHeightM <= 6.5)  return 2.0;
        if (maxHeightM <= 12.0) return 3.0;
        if (maxHeightM <= 22.0) return 5.0;
        return 10.0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a Height Tick Label
    // ------------------------------------------------------------
    function Na__VegPalPrev__FormatHeight(metres) {
        if (metres >= 1 && Math.abs(metres - Math.round(metres)) < 0.01) return Math.round(metres) + 'm';
        if (metres < 1) return metres.toFixed(metres === 0.25 || metres === 0.75 ? 2 : 1) + 'm';
        return metres.toFixed(1) + 'm';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Pick Species Sequence Using Largest-Remainder Stratification
    // ------------------------------------------------------------
    // Guarantees the horizontal strip mirrors the probability sliders faithfully
    // even with 7-11 plants, then shuffles the left-to-right order deterministically.
    // ------------------------------------------------------------
    function Na__VegPalPrev__SelectSpecies(activeItems, count, rng) {
        const shares = Na__VegBrush__SharesOf(activeItems.map((entry) => ({ weight : entry.weight })));
        const exact  = shares.map((pct) => (pct / 100) * count);
        const counts = exact.map((val) => Math.floor(val));
        let assigned = counts.reduce((acc, n) => acc + n, 0);

        // Give at least one spot to any visible species with >= 6% share if room allows
        for (let i = 0; i < activeItems.length && assigned < count; i++) {
            if (counts[i] === 0 && shares[i] >= 6) {
                counts[i] = 1;
                assigned++;
            }
        }

        const remainders = exact.map((val, idx) => ({ idx, rem : val - counts[idx] }));
        remainders.sort((a, b) => b.rem - a.rem);
        let cursor = 0;
        while (assigned < count && cursor < remainders.length) {
            counts[remainders[cursor].idx]++;
            assigned++;
            cursor++;
        }

        const list = [];
        counts.forEach((n, idx) => {
            for (let k = 0; k < n; k++) list.push(activeItems[idx]);
        });

        // Deterministic Fisher-Yates shuffle
        for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(rng.next() * (i + 1));
            const tmp = list[i];
            list[i] = list[j];
            list[j] = tmp;
        }
        return list;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Plan the Horizontal Bed Run From Palette Snapshot
    // ------------------------------------------------------------
    function Na__VegPalPrev__PlanRun(snapshot, canvasW, canvasH, seed, maxPlants) {
        const toolScale = snapshot.plantScale > 0 ? snapshot.plantScale : 1;
        const rawItems  = snapshot.items || [];
        const active    = [];

        rawItems.forEach((entry) => {
            if (!entry || !(entry.weight > 0) || !entry.recipe || !entry.recipe.Asset__Size) return;
            const itemScale = entry.scale > 0 ? entry.scale : 1;
            const totalScale = itemScale * toolScale;
            const size = entry.recipe.Asset__Size;
            active.push({
                assetId    : entry.assetId,
                weight     : entry.weight,
                recipe     : entry.recipe,
                totalScale : totalScale,
                widthM     : (size.Size__WidthMm * totalScale) / 1000,
                heightM    : (size.Size__HeightMm * totalScale) / 1000
            });
        });

        if (active.length === 0) return null;

        const shares = Na__VegBrush__SharesOf(active.map((e) => ({ weight : e.weight })));
        let avgW = 0;
        let maxH = 0;
        let maxW = 0;
        active.forEach((entry, i) => {
            const wShare = shares[i] / 100;
            avgW += entry.widthM * wShare;
            if (entry.heightM > maxH) maxH = entry.heightM;
            if (entry.widthM > maxW)  maxW = entry.widthM;
        });
        avgW = Math.max(0.25, avgW);
        maxH = Math.max(0.25, maxH);

        const plotW   = Math.max(120, canvasW - Na__VegPalPrev__LEFT_PAD_PX - Na__VegPalPrev__RIGHT_PAD_PX);
        const plotH   = Math.max(54, canvasH - Na__VegPalPrev__TOP_PAD_PX - Na__VegPalPrev__GROUND_BAND_PX);
        const aspect  = plotW / plotH;

        const spacingM = snapshot.spacingMm > 0
            ? Math.max(0.18, snapshot.spacingMm / 1000)
            : Math.max(0.25, avgW * 0.72);

        // Choose a clean real-world bed width that frames the tallest plant comfortably
        const minBedForHeight = maxH * 1.18 * aspect;
        const targetBedM      = Math.max(minBedForHeight, Math.min(28, Math.max(2.0, spacingM * 6.8, avgW * 4.8)));
        const pxPerM          = Math.min(plotW / targetBedM, plotH / (maxH * 1.14));
        const visibleSpanM    = plotW / pxPerM;

        const usableSpanM     = Math.max(avgW * 1.2, visibleSpanM - Math.min(maxW * 0.55, visibleSpanM * 0.18));
        const rawCount        = Math.round((usableSpanM / Math.max(0.18, spacingM)) + 1);
        const cap             = maxPlants > 0 ? maxPlants : Na__VegPalPrev__MAX_PLANTS;
        const plantCount      = Math.max(Na__VegPalPrev__MIN_PLANTS, Math.min(cap, rawCount));

        const rng     = Na__VegRand__Create(seed);
        const species = Na__VegPalPrev__SelectSpecies(active, plantCount, rng);

        const placements = [];
        const stepM = plantCount > 1 ? (usableSpanM / (plantCount - 1)) : 0;
        const startX = -(usableSpanM * 0.5);

        species.forEach((entry, idx) => {
            const jitterX  = (rng.next() - 0.5) * stepM * 0.34;
            const xM       = startX + (idx * stepM) + jitterX;
            const scaleVar = 0.92 + (rng.next() * 0.16);
            const rawYaw   = Math.round((rng.next() - 0.5) * 360);
            const yawDeg   = Na__VegData__IsWallRecipe(entry.recipe) ? 0 : rawYaw;   // <-- Wall vines always face forward in the elevation strip
            const pSeed    = Math.floor(rng.next() * 900000) + 101;
            // Taller plants sit gently behind shorter plants so foreground foliage reads clearly
            const heightNorm = entry.heightM / maxH;
            const depthOrder = (heightNorm * 0.65) + (rng.next() * 0.35);           // <-- Higher = further back (drawn earlier)
            placements.push({
                entry,
                xM,
                scale      : entry.totalScale * scaleVar,
                yawDeg,
                seed       : pSeed,
                depthOrder : depthOrder
            });
        });

        // Sort back-to-front so foreground plants occlude background plants cleanly
        placements.sort((a, b) => b.depthOrder - a.depthOrder);

        return {
            placements,
            pxPerM,
            visibleSpanM,
            maxH,
            toolScale,
            allWall : active.every((e) => Na__VegData__IsWallRecipe(e.recipe))
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Canvas Drawing
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Paint One Plant Using the Real Contour Engine
    // ------------------------------------------------------------
    function Na__VegPalPrev__PaintPlant(ctx, placement, originX, groundY, pxPerM, layer) {
        const factors = (layer && layer.factors) ? layer.factors : { scallop : 1, nubs : 1 };
        const style   = (layer && layer.style) ? layer.style : {
            segmentPx : 4.0, lodSkipPx : 1.0, lodInteriorPx : 6.0, lodTailPx : 3.0,
            lodCurlPx : 5.0, lodBladePx : 7.0, interiorFactor : 1, tailFactor : 1,
            curlFactor : 1, breakFactor : 1
        };
        const fineColour = (layer && layer.fineStyle && layer.fineStyle.colour) ? layer.fineStyle.colour : '#727272';
        const fineWidth  = 0.85 * ((layer && layer.fineStyle && Number.isFinite(layer.fineStyle.weightShare)) ? layer.fineStyle.weightShare : 0.55);

        const bush = Na__VegBuild__BuildPlant(placement.entry.recipe, {
            seed       : placement.seed,
            positionMm : [0, 0, 0],
            yawDeg     : placement.yawDeg,
            sizeMm     : null,
            scale      : placement.scale
        }, factors);
        if (!bush) return;

        const allBlades   = bush.blades;
        const frontBlades = bush.blades.filter((blade) => blade.p[2] >= 0);
        bush.blades = [];
        bush.core   = null;

        const out  = Na__VegPalPrev__Out();
        const view = {
            eyeX : 0, eyeY : 0, eyeZ : 30, fwdX : 0, fwdY : 0, fwdZ : -1,
            upX : 0, upY : 1, upZ : 0, rightX : 1, rightY : 0, rightZ : 0,
            isOrtho : true, focalPx : pxPerM, halfWidthPx : 1e5, halfHeightPx : 1e5
        };

        const ox = originX + (placement.xM * pxPerM);
        const oy = groundY;

        const stroke = (buffer, count) => {
            if (count <= 0) return;
            ctx.beginPath();
            for (let k = 0; k < count; k++) {
                const b = k * 6;
                ctx.moveTo(ox + (buffer[b] * pxPerM),     oy - (buffer[b + 1] * pxPerM));
                ctx.lineTo(ox + (buffer[b + 3] * pxPerM), oy - (buffer[b + 4] * pxPerM));
            }
            ctx.stroke();
        };

        const fill = () => {
            if (out.fillCount < 3) return;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            for (let v = 0; v + 2 < out.fillCount; v += 3) {
                ctx.moveTo(ox + (out.fill[v * 3] * pxPerM),     oy - (out.fill[v * 3 + 1] * pxPerM));
                ctx.lineTo(ox + (out.fill[v * 3 + 3] * pxPerM), oy - (out.fill[v * 3 + 4] * pxPerM));
                ctx.lineTo(ox + (out.fill[v * 3 + 6] * pxPerM), oy - (out.fill[v * 3 + 7] * pxPerM));
                ctx.closePath();
            }
            ctx.fill();
        };

        if (bush.bladesUnder) {
            const blades = allBlades.slice().sort((p, q) => (p.p[2] + p.p[5] + p.p[8] + p.p[11]) - (q.p[2] + q.p[5] + q.p[8] + q.p[11]));
            const balls  = bush.count;
            bush.count = 0;
            blades.forEach((blade) => {
                bush.blades = [blade];
                Na__VegContour__ResetOut(out);
                Na__VegContour__DrawBush(bush, view, style, out);
                fill();
                if (out.outerCount > 0) {
                    ctx.strokeStyle = '#141414';
                    ctx.lineWidth   = 0.85;
                    stroke(out.outer, out.outerCount);
                }
                if (out.innerCount > 0) {
                    ctx.strokeStyle = '#141414';
                    ctx.lineWidth   = 0.68;
                    stroke(out.inner, out.innerCount);
                }
                if (out.fineCount > 0) {
                    ctx.strokeStyle = fineColour;
                    ctx.lineWidth   = fineWidth;
                    stroke(out.fine, out.fineCount);
                }
            });
            bush.count  = balls;
            bush.blades = [];
            Na__VegContour__ResetOut(out);
            Na__VegContour__DrawBush(bush, view, style, out);
            fill();
            ctx.strokeStyle = '#141414';
            ctx.lineWidth   = 0.85;
            stroke(out.outer, out.outerCount);
            ctx.lineWidth   = 0.68;
            stroke(out.inner, out.innerCount);
        } else {
            Na__VegContour__ResetOut(out);
            Na__VegContour__DrawBush(bush, view, style, out);
            fill();                                                            // <-- Occludes plants standing behind in the bed
            ctx.strokeStyle = '#141414';
            ctx.lineWidth   = 0.85;
            stroke(out.outer, out.outerCount);
            ctx.lineWidth   = 0.68;
            stroke(out.inner, out.innerCount);

            if (frontBlades.length > 0) {
                bush.count  = 0;
                bush.blades = frontBlades;
                Na__VegContour__ResetOut(out);
                Na__VegContour__DrawBush(bush, view, style, out);
                fill();
                ctx.strokeStyle = '#141414';
                ctx.lineWidth   = 0.85;
                stroke(out.outer, out.outerCount);
                ctx.lineWidth   = 0.68;
                stroke(out.inner, out.innerCount);
                if (out.fineCount > 0) {
                    ctx.strokeStyle = fineColour;
                    ctx.lineWidth   = fineWidth;
                    stroke(out.fine, out.fineCount);
                }
            }
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Paint a Horizontal Foliage Elevation Strip Into Any Canvas
    // ------------------------------------------------------------
    // Shared by the live Palette Editor preview and visual Palette Browser cards.
    // options: { metaEl?, seed?, widthPx?, heightPx?, maxPlants? }
    // Returns the planned run metadata when plants were painted, or null if recipes
    // are not ready yet (so callers know not to cache a loading placeholder).
    // ------------------------------------------------------------
    function Na__VegPalPrev__PaintCanvas(canvas, snapshot, options) {
        if (!canvas || !snapshot) return null;
        const opts     = options || {};
        const metaEl   = opts.metaEl || null;
        const seed     = Number.isFinite(opts.seed) ? opts.seed : Na__VegPalPrev__DEFAULT_SEED;
        const ownerWin = (canvas.ownerDocument && canvas.ownerDocument.defaultView) || window;
        const dpr      = Math.min(ownerWin.devicePixelRatio || 1, 2);
        const cssW     = Math.max(200, Math.round((opts.widthPx > 0 ? opts.widthPx : canvas.clientWidth) || Na__VegPalPrev__DEFAULT_W_PX));
        const cssH     = opts.heightPx > 0 ? Math.round(opts.heightPx) : Na__VegPalPrev__CANVAS_H_PX;

        const targetW  = Math.round(cssW * dpr);
        const targetH  = Math.round(cssH * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width  = targetW;
            canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);
        ctx.lineCap  = 'round';
        ctx.lineJoin = 'round';

        const groundY = cssH - Na__VegPalPrev__GROUND_BAND_PX;

        // PAPER BACKGROUND & SUBTLE SOIL BAND
        ctx.fillStyle = '#fafbfd';
        ctx.fillRect(0, 0, cssW, groundY);
        ctx.fillStyle = '#f1f5f1';
        ctx.fillRect(0, groundY, cssW, Na__VegPalPrev__GROUND_BAND_PX);

        const plan = Na__VegPalPrev__PlanRun(snapshot, cssW, cssH, seed, opts.maxPlants);
        if (!plan) {
            ctx.fillStyle = '#5c6b78';
            ctx.font      = '11px "Open Sans", "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Loading foliage preview...', cssW * 0.5, groundY * 0.54);
            if (metaEl) metaEl.textContent = '';
        } else {
            // HORIZONTAL HEIGHT REFERENCE LINES ON LEFT
            const stepM = Na__VegPalPrev__HeightStepM(plan.maxH);
            ctx.font          = '9.5px "Open Sans", "Segoe UI", sans-serif';
            ctx.textAlign     = 'right';
            ctx.textBaseline  = 'middle';
            for (let hM = stepM; ; hM += stepM) {
                const yLine = groundY - (hM * plan.pxPerM);
                if (yLine < Na__VegPalPrev__TOP_PAD_PX - 2) break;
                ctx.save();
                ctx.strokeStyle = 'rgba(23, 43, 58, 0.08)';
                ctx.lineWidth   = 1;
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.moveTo(Na__VegPalPrev__LEFT_PAD_PX, Math.round(yLine) + 0.5);
                ctx.lineTo(cssW - 4, Math.round(yLine) + 0.5);
                ctx.stroke();
                ctx.restore();

                ctx.fillStyle = 'rgba(92, 107, 120, 0.85)';
                ctx.fillText(Na__VegPalPrev__FormatHeight(hM), Na__VegPalPrev__LEFT_PAD_PX - 4, yLine);
            }

            // CLIP TO ABOVE-GROUND PLOT SO ROOTS/OVERHANGS STAY TIDY ABOVE SOIL LINE
            ctx.save();
            ctx.beginPath();
            ctx.rect(Na__VegPalPrev__LEFT_PAD_PX - 2, 0, cssW - Na__VegPalPrev__LEFT_PAD_PX + 2, groundY + 1);
            ctx.clip();

            const originX = Na__VegPalPrev__LEFT_PAD_PX + ((cssW - Na__VegPalPrev__LEFT_PAD_PX - Na__VegPalPrev__RIGHT_PAD_PX) * 0.5);
            const layer   = Na__VegRun__GetLayer();
            plan.placements.forEach((placement) => {
                Na__VegPalPrev__PaintPlant(ctx, placement, originX, groundY, plan.pxPerM, layer);
            });
            ctx.restore();

            if (metaEl) {
                metaEl.textContent = '~' + plan.visibleSpanM.toFixed(1) + (plan.allWall ? ' m wall  |  scale ' : ' m bed  |  scale ') + Number(plan.toolScale).toFixed(2);
            }
        }

        // CRISP ARCHITECTURAL GROUND LINE & SUBTLE EARTH HATCHING
        ctx.strokeStyle = '#172b3a';
        ctx.lineWidth   = 1.1;
        ctx.beginPath();
        ctx.moveTo(Na__VegPalPrev__LEFT_PAD_PX - 4, Math.round(groundY) + 0.5);
        ctx.lineTo(cssW - 4, Math.round(groundY) + 0.5);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(23, 43, 58, 0.16)';
        ctx.lineWidth   = 0.8;
        ctx.beginPath();
        for (let hx = Na__VegPalPrev__LEFT_PAD_PX; hx < cssW - 6; hx += 12) {
            ctx.moveTo(hx, groundY + 1);
            ctx.lineTo(hx - 5, groundY + 7);
        }
        ctx.stroke();

        ctx.fillStyle    = 'rgba(92, 107, 120, 0.78)';
        ctx.font         = '9px "Open Sans", "Segoe UI", sans-serif';
        ctx.textAlign    = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('0m', Na__VegPalPrev__LEFT_PAD_PX - 4, groundY + 1);

        return plan;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint the Complete Horizontal Elevation Strip (Mount Wrapper)
    // ------------------------------------------------------------
    function Na__VegPalPrev__Paint(canvas, metaEl, snapshot, seed) {
        return Na__VegPalPrev__PaintCanvas(canvas, snapshot, { metaEl, seed });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Mount API
// -----------------------------------------------------------------------------

    // FUNCTION | Mount the Horizontal Foliage Preview Card Into a Holder
    // ------------------------------------------------------------
    // options: { holder, getSnapshot() }
    // Returns { root, update(immediate), destroy() }.
    // ------------------------------------------------------------
    function Na__VegPalPrev__Mount(options) {
        const holder      = options.holder;
        const getSnapshot = options.getSnapshot;
        let seed          = Na__VegPalPrev__DEFAULT_SEED;
        let timer         = 0;
        let destroyed     = false;

        const root = Na__VegShell__El('div', 'na-veg-pal-preview');
        const head = Na__VegShell__El('div', 'na-veg-pal-preview__head');
        head.appendChild(Na__VegShell__El('span', 'na-veg-pal-preview__title', 'Foliage Preview'));
        const meta = Na__VegShell__El('span', 'na-veg-pal-preview__meta', '');
        head.appendChild(meta);

        const shuffle = Na__VegShell__El('button', 'na-veg-pal-preview__shuffle', 'Shuffle');
        shuffle.type  = 'button';
        shuffle.title = 'Shuffle the sample arrangement left to right';
        shuffle.addEventListener('click', () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            paintNow();
        });
        head.appendChild(shuffle);
        root.appendChild(head);

        const canvas = Na__VegShell__El('canvas', 'na-veg-pal-preview__canvas');
        canvas.style.display = 'block';
        canvas.style.width   = '100%';
        canvas.style.height  = Na__VegPalPrev__CANVAS_H_PX + 'px';
        canvas.setAttribute('aria-label', 'Horizontal left-to-right foliage preview of this palette');
        root.appendChild(canvas);

        holder.appendChild(root);

        function paintNow() {
            if (destroyed) return;
            timer = 0;
            const snapshot = typeof getSnapshot === 'function' ? getSnapshot() : null;
            if (!snapshot) return;
            Na__VegPalPrev__Paint(canvas, meta, snapshot, seed);
        }

        function update(immediate) {
            if (destroyed) return;
            if (immediate === true) {
                if (timer) { window.clearTimeout(timer); timer = 0; }
                paintNow();
                return;
            }
            if (timer) window.clearTimeout(timer);
            timer = window.setTimeout(paintNow, Na__VegPalPrev__DEBOUNCE_MS);
        }

        const hostWin = (root.ownerDocument && root.ownerDocument.defaultView) || window;
        let resizeObserver = null;
        if (typeof hostWin.ResizeObserver === 'function') {
            resizeObserver = new hostWin.ResizeObserver(() => update(false));
            resizeObserver.observe(root);
            resizeObserver.observe(canvas);
        }

        // Paint immediately (zero blank flash), then re-fit once layout settles
        paintNow();
        if (typeof hostWin.requestAnimationFrame === 'function') {
            hostWin.requestAnimationFrame(() => paintNow());
        }

        return {
            root,
            update,
            destroy : () => {
                destroyed = true;
                if (timer) { window.clearTimeout(timer); timer = 0; }
                if (resizeObserver) resizeObserver.disconnect();
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Horizontal Palette Preview API
    // ------------------------------------------------------------
    export {
        Na__VegPalPrev__Mount,
        Na__VegPalPrev__PaintCanvas
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
