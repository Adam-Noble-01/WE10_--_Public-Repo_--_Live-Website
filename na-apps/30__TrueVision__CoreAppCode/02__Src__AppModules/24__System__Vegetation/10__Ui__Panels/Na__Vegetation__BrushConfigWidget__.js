// =============================================================================
// TRUEVISION3D - VEGETATION - GRAPHIC BRUSH CONFIGURATION WIDGET
// =============================================================================
//
// FILE       : Na__Vegetation__BrushConfigWidget__.js
// NAMESPACE  : Na__VegBrushUi
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Interactive graphic preview and quick-config card for the Brush Tool:
//              real-scale top-down brush footprint with simulated palette plants,
//              interactive falloff cross-section curve, live metric readout and presets
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "Add a more graphic brush configuration system as its hard to
//   understand brush size etc / Add brush size adjustment and falloff with graphics
//   overlays like photoshot so you can see bruish adjustment".
// - TOP-DOWN SCALE PREVIEW: draws the brush disc on a real architectural metre grid
//   with a dynamic scale bar, diameter callout, inner solid core ring, dashed outer
//   edge, cosine radial falloff fill and deterministic sample plants sized from the
//   active palette's real Asset__Size and PlantScale.
// - FALLOFF PROFILE STRIP: draws the cross-section density curve (100% plateau across
//   the core tapering smoothly to 0% at the edge). Dragging left/right on the disc
//   adjusts brush radius; dragging on the falloff strip (or Shift-dragging the disc)
//   adjusts falloff live.
// - ONE SOURCE OF TRUTH: plant spots and effective counts come from BrushModel, so the
//   graphic card always matches what painting on the 3D model actually places.
//
// INTEGRATION:
// - Mounted inside ../20__System__Tools/Na__Vegetation__BushTool__.js.
// - Styled by ./Na__Vegetation__Styles__Panels__.css.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 24__System__Vegetation/10__Ui__Panels/Na__Vegetation__BrushConfigWidget__.js (ValeVision3D v2.99.46)
// - Ported on     : 15-Dec-2026 for TrueVision3D v2.190.36
// - Parity        : identical (header banner apart)
// - Divergences   : none in behaviour.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.1.0 (ValeVision3D v2.99.46)
// - Wide twin-panel layout (.na-veg-brush-stage): places the Falloff Profile
//   curve, metric cells and Size/Edge presets beside the top-down brush disc
//   so the right side of the card is filled cleanly, with ResizeObserver canvas
//   redrawing and automatic stacked fallback when narrow or docked.
//
// 15-Dec-2026 - Version 1.0.0 (ValeVision3D v2.99.45)
// - Initial build: graphic brush footprint canvas, interactive falloff profile curve,
//   live metric cells, size/falloff quick presets and middle-mouse shortcut pills.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Pure Brush Maths, Seeded RNG and Panel Elements
    // ------------------------------------------------------------
    import { Na__VegRand__Create } from '../01__Core__Engine/Na__Vegetation__Random__.js';
    import {
        Na__VegBrush__ClampFalloff,
        Na__VegBrush__FalloffWeight,
        Na__VegBrush__ExpectedCountPerStamp,
        Na__VegBrush__PreviewSpots
    } from '../01__Core__Engine/Na__Vegetation__BrushModel__.js';
    import { Na__VegShell__El } from './Na__Vegetation__PanelShell__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Preview Dimensions, Seed and Presets
    // ------------------------------------------------------------
    const Na__VegBrushUi__DISC_W_PX     = 264;
    const Na__VegBrushUi__DISC_H_PX     = 160;
    const Na__VegBrushUi__CURVE_W_PX    = 264;
    const Na__VegBrushUi__CURVE_H_PX    = 44;
    const Na__VegBrushUi__PREVIEW_SEED  = 240915;                              // <-- Fixed seed so changing radius/falloff feels smooth, never jittering
    const Na__VegBrushUi__SIZE_PRESETS  = [
        { label : '0.8 m', radiusMm : 400 },
        { label : '1.8 m', radiusMm : 900 },
        { label : '3.2 m', radiusMm : 1600 },
        { label : '6.0 m', radiusMm : 3000 }
    ];
    const Na__VegBrushUi__FALLOFF_PRESETS = [
        { label : 'Hard 0%',    falloff : 0 },
        { label : 'Soft 35%',   falloff : 35 },
        { label : 'Feather 75%', falloff : 75 }
    ];
    const Na__VegBrushUi__PLANT_TINTS   = [
        'rgba(110, 152, 118, 0.34)',
        'rgba(130, 166, 114, 0.34)',
        'rgba(94, 146, 132, 0.34)',
        'rgba(148, 168, 122, 0.34)'
    ];
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Formatting and Canvas Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Format a Length in Metres or Millimetres
    // ------------------------------------------------------------
    function Na__VegBrushUi__FormatLength(mm) {
        const value = Math.round(mm || 0);
        if (value >= 1000) return (value / 1000).toFixed(2) + ' m';
        return value + ' mm';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Plain Word for a Falloff Percentage
    // ------------------------------------------------------------
    function Na__VegBrushUi__FalloffWord(falloff) {
        if (falloff <= 0)  return 'Hard';
        if (falloff <= 25) return 'Crisp';
        if (falloff <= 60) return 'Soft';
        return 'Feather';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Pick a Clean Architectural Scale Bar Length in Mm
    // ------------------------------------------------------------
    function Na__VegBrushUi__ChooseScaleBarMm(pxPerMm) {
        const choices = [250, 500, 1000, 2000, 4000];
        for (let i = 0; i < choices.length; i++) {
            const px = choices[i] * pxPerMm;
            if (px >= 34 && px <= 82) return choices[i];
        }
        return choices[choices.length - 1];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Prepare a HiDPI Canvas Context for Crisp CAD Lines
    // ------------------------------------------------------------
    function Na__VegBrushUi__PrepCanvas(canvas, cssW, cssH) {
        const hostWin = (canvas.ownerDocument && canvas.ownerDocument.defaultView) || window;
        const dpr = Math.min(hostWin.devicePixelRatio || 1, 2);
        const w = Math.round(cssW * dpr);
        const h = Math.round(cssH * dpr);
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width  = w;
            canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);
        return ctx;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Draw One Architectural Plan Plant Symbol (Scalloped Crown)
    // ------------------------------------------------------------
    function Na__VegBrushUi__DrawPlantPlan(ctx, x, y, rPx, index, alpha) {
        const r     = Math.max(3, Math.min(36, rPx));
        const lobes = 7;
        const tint  = Na__VegBrushUi__PLANT_TINTS[index % Na__VegBrushUi__PLANT_TINTS.length];
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let i = 0; i <= lobes * 4; i++) {
            const a = (i / (lobes * 4)) * Math.PI * 2;
            const bump = 1 + (0.09 * Math.sin(a * lobes + (index * 1.7)));
            const px = x + (Math.cos(a) * r * bump);
            const py = y + (Math.sin(a) * r * bump);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle   = tint;
        ctx.fill();
        ctx.strokeStyle = 'rgba(35, 78, 54, 0.72)';
        ctx.lineWidth   = 1;
        ctx.stroke();

        // TINY STEM MARK AT CENTRE
        ctx.fillStyle = 'rgba(23, 43, 58, 0.55)';
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint the Top-Down Real-Scale Brush Disc Preview
    // ------------------------------------------------------------
    function Na__VegBrushUi__PaintDisc(canvas, snap) {
        const w       = Math.max(180, Math.round(canvas.clientWidth)  || Na__VegBrushUi__DISC_W_PX);
        const h       = Math.max(140, Math.round(canvas.clientHeight) || Na__VegBrushUi__DISC_H_PX);
        const ctx     = Na__VegBrushUi__PrepCanvas(canvas, w, h);
        const cx      = w * 0.5;
        const cy      = (h * 0.5) + 4;
        const erasing = snap.erasing === true;
        const stroke  = erasing ? '#a3322a' : '#2f7d4f';
        const rgb     = erasing ? '178, 52, 44' : '47, 125, 79';
        const radiusMm = Math.max(200, snap.radiusMm || 900);
        const falloff  = Na__VegBrush__ClampFalloff(snap.falloffPercent);

        // SCALE TO FIT | Keep the disc comfortably framed with room for canopy overhangs and labels
        const targetRadiusPx = Math.min(54, Math.floor(Math.min(w, h) * 0.31));
        const pxPerMm        = targetRadiusPx / radiusMm;
        const discR          = radiusMm * pxPerMm;
        const coreR          = discR * (1 - (falloff / 100));

        // BACKGROUND PAPER
        ctx.fillStyle = '#fafbfd';
        ctx.fillRect(0, 0, w, h);

        // ARCHITECTURAL SCALE GRID (500 mm minor, 1000 mm major)
        const minorMm = radiusMm > 2200 ? 1000 : 500;
        const majorMm = minorMm * 2;
        const stepPx  = minorMm * pxPerMm;
        if (stepPx >= 7) {
            ctx.lineWidth = 1;
            for (let side = -1; side <= 1; side += 2) {
                for (let k = 1; ; k++) {
                    const offset = k * stepPx * side;
                    const xLine  = cx + offset;
                    if (xLine < -2 || xLine > w + 2) break;
                    const isMajor = (k * minorMm) % majorMm === 0;
                    ctx.strokeStyle = isMajor ? 'rgba(23, 43, 58, 0.09)' : 'rgba(23, 43, 58, 0.04)';
                    ctx.beginPath();
                    ctx.moveTo(Math.round(xLine) + 0.5, 0);
                    ctx.lineTo(Math.round(xLine) + 0.5, h);
                    ctx.stroke();
                }
                for (let k = 1; ; k++) {
                    const offset = k * stepPx * side;
                    const yLine  = cy + offset;
                    if (yLine < -2 || yLine > h + 2) break;
                    const isMajor = (k * minorMm) % majorMm === 0;
                    ctx.strokeStyle = isMajor ? 'rgba(23, 43, 58, 0.09)' : 'rgba(23, 43, 58, 0.04)';
                    ctx.beginPath();
                    ctx.moveTo(0, Math.round(yLine) + 0.5);
                    ctx.lineTo(w, Math.round(yLine) + 0.5);
                    ctx.stroke();
                }
            }
            ctx.strokeStyle = 'rgba(23, 43, 58, 0.11)';
            ctx.beginPath();
            ctx.moveTo(Math.round(cx) + 0.5, 0);
            ctx.lineTo(Math.round(cx) + 0.5, h);
            ctx.moveTo(0, Math.round(cy) + 0.5);
            ctx.lineTo(w, Math.round(cy) + 0.5);
            ctx.stroke();
        }

        // RADIAL FALLOFF GRADIENT FILL
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, discR);
        const peak = erasing ? 0.30 : 0.28;
        const fShare = falloff / 100;
        const cShare = 1 - fShare;
        grad.addColorStop(0, 'rgba(' + rgb + ', ' + peak.toFixed(3) + ')');
        if (fShare <= 0.001) {
            grad.addColorStop(0.98, 'rgba(' + rgb + ', ' + (peak * 0.85).toFixed(3) + ')');
            grad.addColorStop(1, 'rgba(' + rgb + ', ' + (peak * 0.55).toFixed(3) + ')');
        } else {
            if (cShare > 0.01) grad.addColorStop(cShare, 'rgba(' + rgb + ', ' + peak.toFixed(3) + ')');
            for (let i = 1; i <= 8; i++) {
                const t = i / 8;
                const u = cShare + (fShare * t);
                const weight = 0.5 * (1 + Math.cos(Math.PI * t));
                grad.addColorStop(Math.min(1, u), 'rgba(' + rgb + ', ' + (peak * weight).toFixed(3) + ')');
            }
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, discR, 0, Math.PI * 2);
        ctx.fill();

        // SIMULATED SAMPLE PLANTS AT REAL PALETTE SCALE
        const rng = Na__VegRand__Create(Na__VegBrushUi__PREVIEW_SEED);
        const layout = Na__VegBrush__PreviewSpots({
            rng               : rng,
            radiusMm          : radiusMm,
            falloffPercent    : erasing ? 0 : falloff,
            densityPerSquareM : snap.densityPerSquareM,
            minSpacingMm      : snap.minSpacingMm,
            plantScale        : snap.plantScale,
            items             : snap.paletteItems,
            maxSpots          : 44
        });

        layout.spots.forEach((spot) => {
            const px = cx + (spot.dxMm * pxPerMm);
            const py = cy + (spot.dzMm * pxPerMm);
            const pr = spot.canopyRadiusMm * pxPerMm;
            const alpha = erasing
                ? (1 - (Na__VegBrush__FalloffWeight(spot.normDist, falloff) * 0.78))
                : 0.92;
            Na__VegBrushUi__DrawPlantPlan(ctx, px, py, pr, spot.assetIndex, alpha);
        });

        // OUTER BOUNDARY RING (DASHED WHEN FEATHERED)
        ctx.strokeStyle = stroke;
        ctx.lineWidth   = 1.75;
        ctx.setLineDash(falloff > 0 ? [5, 3] : []);
        ctx.beginPath();
        ctx.arc(cx, cy, discR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // INNER FULL-DENSITY CORE RING
        if (falloff > 0 && falloff < 100 && coreR > 3) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth   = 2.5;
            ctx.beginPath();
            ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = stroke;
            ctx.lineWidth   = 1.25;
            ctx.beginPath();
            ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
            ctx.stroke();
        }

        // DIAMETER CALLOUT ACROSS THE TOP OF THE DISC
        const dimY = Math.max(12, cy - discR - 14);
        ctx.strokeStyle = 'rgba(23, 43, 58, 0.45)';
        ctx.lineWidth   = 1;
        ctx.beginPath();
        ctx.moveTo(cx - discR, dimY);
        ctx.lineTo(cx + discR, dimY);
        ctx.moveTo(cx - discR, dimY - 3);
        ctx.lineTo(cx - discR, dimY + 3);
        ctx.moveTo(cx + discR, dimY - 3);
        ctx.lineTo(cx + discR, dimY + 3);
        ctx.stroke();

        const diaLabel = Na__VegBrushUi__FormatLength(radiusMm * 2) + ' dia';
        ctx.font = '600 10.5px "Open Sans", "Segoe UI", sans-serif';
        const tw = ctx.measureText(diaLabel).width;
        ctx.fillStyle = '#fafbfd';
        ctx.fillRect(cx - (tw * 0.5) - 4, dimY - 7, tw + 8, 13);
        ctx.fillStyle    = '#172b3a';
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(diaLabel, cx, dimY);

        // ARCHITECTURAL SCALE BAR (BOTTOM LEFT)
        const barMm = Na__VegBrushUi__ChooseScaleBarMm(pxPerMm);
        const barPx = barMm * pxPerMm;
        const bx = 9, by = h - 10;
        ctx.strokeStyle = '#172b3a';
        ctx.lineWidth   = 1.4;
        ctx.beginPath();
        ctx.moveTo(bx, by - 3);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + barPx, by);
        ctx.lineTo(bx + barPx, by - 3);
        ctx.stroke();
        ctx.font         = '600 9.5px "Open Sans", "Segoe UI", sans-serif';
        ctx.fillStyle    = '#5c6b78';
        ctx.textAlign    = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(Na__VegBrushUi__FormatLength(barMm), bx, by - 4);

        // MODE TAG (BOTTOM RIGHT)
        ctx.font         = '600 9.5px "Open Sans", "Segoe UI", sans-serif';
        ctx.fillStyle    = stroke;
        ctx.textAlign    = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(erasing ? 'ERASE' : 'DRAG TO SIZE', w - 8, h - 6);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint the Interactive Falloff Cross-Section Profile Curve
    // ------------------------------------------------------------
    function Na__VegBrushUi__PaintCurve(canvas, snap) {
        const w       = Math.max(160, Math.round(canvas.clientWidth)  || Na__VegBrushUi__CURVE_W_PX);
        const h       = Math.max(44,  Math.round(canvas.clientHeight) || Na__VegBrushUi__CURVE_H_PX);
        const ctx     = Na__VegBrushUi__PrepCanvas(canvas, w, h);
        const falloff = Na__VegBrush__ClampFalloff(snap.falloffPercent);
        const erasing = snap.erasing === true;
        const stroke  = erasing ? '#a3322a' : '#2f7d4f';
        const rgb     = erasing ? '178, 52, 44' : '47, 125, 79';

        ctx.fillStyle = '#f3f6f9';
        ctx.fillRect(0, 0, w, h);

        const padX = 12;
        const topY = 16;
        const botY = h - 6;
        const spanW = w - (padX * 2);
        const spanH = botY - topY;
        const fShare = falloff / 100;
        const core   = 1 - fShare;

        // BASELINE
        ctx.strokeStyle = 'rgba(23, 43, 58, 0.14)';
        ctx.lineWidth   = 1;
        ctx.beginPath();
        ctx.moveTo(padX, botY + 0.5);
        ctx.lineTo(w - padX, botY + 0.5);
        ctx.stroke();

        // BELL / PLATEAU PROFILE CURVE
        const samples = 64;
        ctx.beginPath();
        ctx.moveTo(padX, botY);
        for (let i = 0; i <= samples; i++) {
            const s = i / samples;
            const u = Math.abs((s * 2) - 1);
            const weight = Na__VegBrush__FalloffWeight(u, falloff);
            const px = padX + (s * spanW);
            const py = botY - (weight * spanH);
            ctx.lineTo(px, py);
        }
        ctx.lineTo(w - padX, botY);
        ctx.closePath();
        ctx.fillStyle = 'rgba(' + rgb + ', 0.22)';
        ctx.fill();

        ctx.strokeStyle = stroke;
        ctx.lineWidth   = 1.6;
        ctx.stroke();

        // CORE SHOULDER TICKS (WHERE SOLID CORE MEETS FEATHERED SKIRT)
        if (falloff > 0 && falloff < 100) {
            const leftX  = padX + ((0.5 - (core * 0.5)) * spanW);
            const rightX = padX + ((0.5 + (core * 0.5)) * spanW);
            ctx.strokeStyle = 'rgba(23, 43, 58, 0.30)';
            ctx.lineWidth   = 1;
            ctx.setLineDash([2, 2]);
            ctx.beginPath();
            ctx.moveTo(leftX, topY);
            ctx.lineTo(leftX, botY);
            ctx.moveTo(rightX, topY);
            ctx.lineTo(rightX, botY);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // LABELS
        ctx.font         = '600 9.5px "Open Sans", "Segoe UI", sans-serif';
        ctx.fillStyle    = '#5c6b78';
        ctx.textAlign    = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('FALLOFF PROFILE', 8, 3);

        ctx.fillStyle = stroke;
        ctx.textAlign = 'right';
        ctx.fillText(falloff + '% ' + Na__VegBrushUi__FalloffWord(falloff), w - 8, 3);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Mount the Graphic Brush Configuration Card into a Holder
    // ------------------------------------------------------------
    // options: {
    //   holder, getState() -> { radiusMm, falloffPercent, densityPerSquareM, minSpacingMm,
    //     plantScale, erasing, paletteItems, radiusMinMm, radiusMaxMm, radiusStepMm },
    //   onRadiusChange(radiusMm, live), onFalloffChange(falloffPercent, live), onEndDrag()
    // }
    // Returns { root, update }.
    // ------------------------------------------------------------
    function Na__VegBrushUi__Mount(options) {
        const card  = Na__VegShell__El('div', 'na-veg-brush-card');
        const stage = Na__VegShell__El('div', 'na-veg-brush-stage');
        const side  = Na__VegShell__El('div', 'na-veg-brush-side');

        // TOP-DOWN GRAPHIC PREVIEW CANVAS (left column in wide view, top in narrow view)
        const discCanvas = Na__VegShell__El('canvas', 'na-veg-brush-preview');
        discCanvas.title = 'Drag left or right to resize brush area. Hold Shift while dragging to adjust falloff.';
        stage.appendChild(discCanvas);

        // CROSS-SECTION FALLOFF PROFILE STRIP (top of right column in wide view)
        const curveCanvas = Na__VegShell__El('canvas', 'na-veg-brush-curve');
        curveCanvas.title = 'Drag left or right to adjust brush falloff from hard (0%) to feathered (100%).';
        side.appendChild(curveCanvas);

        // COMPACT METRIC READOUT STRIP
        const metrics = Na__VegShell__El('div', 'na-veg-brush-metrics');
        const makeMetric = (caption) => {
            const cell = Na__VegShell__El('div', 'na-veg-brush-metric');
            cell.appendChild(Na__VegShell__El('span', 'na-veg-brush-metric__label', caption));
            const value = Na__VegShell__El('span', 'na-veg-brush-metric__value', '');
            cell.appendChild(value);
            metrics.appendChild(cell);
            return value;
        };
        const diaVal     = makeMetric('Area');
        const falloffVal = makeMetric('Falloff');
        const stampVal   = makeMetric('Per stamp');
        side.appendChild(metrics);

        // QUICK SIZE AND FALLOFF PRESET CHIPS
        const presets = Na__VegShell__El('div', 'na-veg-brush-presets');
        const sizeRow = Na__VegShell__El('div', 'na-veg-brush-presets__row');
        sizeRow.appendChild(Na__VegShell__El('span', 'na-veg-brush-presets__tag', 'Size'));
        const sizeButtons = Na__VegBrushUi__SIZE_PRESETS.map((preset) => {
            const btn = Na__VegShell__El('button', 'na-veg-chip', preset.label);
            btn.type  = 'button';
            btn.title = 'Set brush diameter to ' + preset.label + ' (radius ' + preset.radiusMm + ' mm)';
            btn.addEventListener('click', () => {
                if (options.onRadiusChange) options.onRadiusChange(preset.radiusMm, false);
                if (options.onEndDrag) options.onEndDrag();
            });
            sizeRow.appendChild(btn);
            return { btn, preset };
        });
        presets.appendChild(sizeRow);

        const edgeRow = Na__VegShell__El('div', 'na-veg-brush-presets__row');
        edgeRow.appendChild(Na__VegShell__El('span', 'na-veg-brush-presets__tag', 'Edge'));
        const edgeButtons = Na__VegBrushUi__FALLOFF_PRESETS.map((preset) => {
            const btn = Na__VegShell__El('button', 'na-veg-chip', preset.label);
            btn.type  = 'button';
            btn.title = 'Set brush falloff to ' + preset.falloff + '%';
            btn.addEventListener('click', () => {
                if (options.onFalloffChange) options.onFalloffChange(preset.falloff, false);
                if (options.onEndDrag) options.onEndDrag();
            });
            edgeRow.appendChild(btn);
            return { btn, preset };
        });
        presets.appendChild(edgeRow);
        side.appendChild(presets);

        stage.appendChild(side);
        card.appendChild(stage);

        // COMPACT SHORTCUT LEGEND
        const shortcuts = Na__VegShell__El('div', 'na-veg-brush-shortcuts');
        const addKey = (keys, text) => {
            const item = Na__VegShell__El('span', 'na-veg-brush-shortcut');
            item.appendChild(Na__VegShell__El('kbd', 'na-veg-brush-kbd', keys));
            item.appendChild(Na__VegShell__El('span', '', ' ' + text));
            shortcuts.appendChild(item);
        };
        addKey('Shift + MMB', 'Size');
        addKey('Ctrl + Shift + MMB', 'Falloff');
        card.appendChild(shortcuts);

        // DIRECT SCRUBBING ON THE DISC AND CURVE CANVASES
        const startScrub = (event, defaultKind) => {
            if (event.button !== 0) return;
            event.preventDefault();
            const hostWin   = (card.ownerDocument && card.ownerDocument.defaultView) || window;
            const startSnap = options.getState();
            const kind      = (defaultKind === 'falloff' || event.shiftKey) ? 'falloff' : 'size';
            const startX    = event.clientX;
            const startRad  = startSnap.radiusMm || 900;
            const startFall = Na__VegBrush__ClampFalloff(startSnap.falloffPercent);
            const minR      = startSnap.radiusMinMm || 200;
            const maxR      = startSnap.radiusMaxMm || 4000;
            const stepR     = startSnap.radiusStepMm || 50;

            const onMove = (moveEvent) => {
                const dx = moveEvent.clientX - startX;
                if (kind === 'falloff') {
                    const next = Na__VegBrush__ClampFalloff(startFall + Math.round(dx * 0.6));
                    if (options.onFalloffChange) options.onFalloffChange(next, true);
                } else {
                    const scaled = startRad * Math.pow(2, dx / 130);
                    const snapped = Math.round(scaled / stepR) * stepR;
                    const clamped = Math.max(minR, Math.min(maxR, snapped));
                    if (options.onRadiusChange) options.onRadiusChange(clamped, true);
                }
            };
            const onUp = () => {
                hostWin.removeEventListener('pointermove', onMove);
                hostWin.removeEventListener('pointerup', onUp);
                hostWin.removeEventListener('pointercancel', onUp);
                if (options.onEndDrag) options.onEndDrag();
            };
            hostWin.addEventListener('pointermove', onMove);
            hostWin.addEventListener('pointerup', onUp);
            hostWin.addEventListener('pointercancel', onUp);
        };
        discCanvas.addEventListener('pointerdown', (event) => startScrub(event, 'size'));
        curveCanvas.addEventListener('pointerdown', (event) => startScrub(event, 'falloff'));

        const update = () => {
            const snap    = options.getState();
            const falloff = Na__VegBrush__ClampFalloff(snap.falloffPercent);
            const diaMm   = Math.round((snap.radiusMm || 900) * 2);
            const expected = Na__VegBrush__ExpectedCountPerStamp(snap.radiusMm, snap.densityPerSquareM, falloff);

            Na__VegBrushUi__PaintDisc(discCanvas, snap);
            Na__VegBrushUi__PaintCurve(curveCanvas, snap);

            diaVal.textContent     = Na__VegBrushUi__FormatLength(diaMm) + ' dia';
            falloffVal.textContent = falloff + '% ' + Na__VegBrushUi__FalloffWord(falloff);
            if (snap.erasing) {
                const coreDia = Math.round(diaMm * (1 - (falloff / 100)));
                stampVal.textContent = 'Core ' + Na__VegBrushUi__FormatLength(coreDia);
            } else {
                const rounded = Math.round(expected);
                stampVal.textContent = expected < 0.5 ? '< 1 plant' : ('~' + rounded + (rounded === 1 ? ' plant' : ' plants'));
            }

            sizeButtons.forEach(({ btn, preset }) => {
                btn.classList.toggle('na-veg-chip--on', Math.abs((snap.radiusMm || 0) - preset.radiusMm) <= 50);
            });
            edgeButtons.forEach(({ btn, preset }) => {
                btn.classList.toggle('na-veg-chip--on', Math.abs(falloff - preset.falloff) <= 4);
            });
        };

        if (options.holder) options.holder.appendChild(card);
        if (typeof ResizeObserver === 'function') {
            const ro = new ResizeObserver(() => {
                if (!card.isConnected) { ro.disconnect(); return; }
                update();
            });
            ro.observe(card);
            ro.observe(discCanvas);
            ro.observe(curveCanvas);
        }
        const hostWin = (card.ownerDocument && card.ownerDocument.defaultView) || window;
        hostWin.requestAnimationFrame(() => { if (card.isConnected) update(); });
        update();
        return { root : card, update };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Graphic Brush Config Widget API
    // ------------------------------------------------------------
    export {
        Na__VegBrushUi__Mount
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
