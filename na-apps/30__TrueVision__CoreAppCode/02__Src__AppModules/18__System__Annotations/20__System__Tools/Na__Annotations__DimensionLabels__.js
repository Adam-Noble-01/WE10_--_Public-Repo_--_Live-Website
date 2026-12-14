// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE SIZES WRITTEN ON A VOLUME
// =============================================================================
//
// FILE       : Na__Annotations__DimensionLabels__.js
// NAMESPACE  : Na__AnnDims
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Write a volume's width, depth and height on its edges while it is drawn, pushed
//              or selected, and how far a pushed face has travelled
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - Adam, 11-Dec-2026: "add dimensions to the objects qwhen your push poulling so you can see the
//   size of each volume". As Noble Drawing Tools' live dimension labels in SketchUp.
// - ONE LABEL AN AXIS, on the edge of that axis nearest whoever is looking, at its middle, so the
//   three sizes sit on the three edges that meet at the near corner and never behind the box.
// - PAGE ELEMENTS OVER THE TOOL OVERLAY. The overlay's pen draws lines and has no words, so each
//   size is a small chip placed from the pen's own toScreen. Nothing here can print.
// - PLACED FROM A TOOL'S PAINT, which the overlay calls when the camera or the tool has moved, so
//   a chip is never placed twice for one picture.
//
// FRAMES:
// - A box is two corners in mm, three.js axes. The pen takes metres.
//
// INTEGRATION:
// - Used by the three tools in this folder. Styled by ../10__Ui__Panels/Na__Annotations__Styles__.css.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/20__System__Tools/Na__Annotations__DimensionLabels__.js 0.0.2 (ValeVision3D v2.99.36)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header and console prefix apart)
// - Divergences   : none in behaviour.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - The travel chip stands half way along the travel, clear of the size chips.
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | This System's Sums and Words
    // ------------------------------------------------------------
    import { Na__AnnBox__Edges, Na__AnnBox__Size, Na__AnnBox__FaceCentre } from '../02__Core__Data/Na__Annotations__VolumeMaths__.js';
    import { Na__AnnVcb__Words } from '../02__Core__Data/Na__Annotations__VcbParse__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup
    // ------------------------------------------------------------
    const Na__AnnDims__HOLDER_CLASS = 'na-ann-dims';
    const Na__AnnDims__CHIP_CLASS   = 'na-ann-dim';
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Holder and Its Chips
    // ------------------------------------------------------------
    const Na__AnnDims__State = {
        context : null,
        holder  : null,
        chips   : [],                                                          // <-- A pool: chips are reused from one picture to the next
        used    : 0
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Chips
// -----------------------------------------------------------------------------

    // FUNCTION | Say Where the Model's Canvas Is
    // ------------------------------------------------------------
    function Na__AnnDims__Prepare(context) {
        Na__AnnDims__State.context = context;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put the Holder on the Page, Exactly Over the Model's Canvas
    // ------------------------------------------------------------
    function Na__AnnDims__Fit() {
        const state = Na__AnnDims__State;
        const model = state.context.renderer.domElement;
        if (!state.holder) {
            const holder = document.createElement('div');
            holder.className = Na__AnnDims__HOLDER_CLASS;
            const zIndex = window.getComputedStyle(model).zIndex;
            if (zIndex && zIndex !== 'auto') holder.style.zIndex = zIndex;     // <-- Later in the page at the same level: over the model and the overlay, under every panel
            (document.querySelector('.na-veg-overlay') || model).insertAdjacentElement('afterend', holder);
            state.holder = holder;
        }
        const rect = model.getBoundingClientRect();
        state.holder.style.left   = model.offsetLeft + 'px';
        state.holder.style.top    = model.offsetTop + 'px';
        state.holder.style.width  = rect.width + 'px';
        state.holder.style.height = rect.height + 'px';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Chip at a Point of the Screen
    // ------------------------------------------------------------
    function Na__AnnDims__Chip(screen, words, kind) {
        const state = Na__AnnDims__State;
        let chip = state.chips[state.used];
        if (!chip) {
            chip = document.createElement('span');
            state.holder.appendChild(chip);
            state.chips.push(chip);
        }
        state.used++;
        chip.className   = Na__AnnDims__CHIP_CLASS + (kind ? ' ' + Na__AnnDims__CHIP_CLASS + '--' + kind : '');
        chip.textContent = words;
        chip.hidden      = false;
        chip.style.transform = 'translate(' + screen.x.toFixed(1) + 'px, ' + screen.y.toFixed(1) + 'px) translate(-50%, -50%)';
    }
    // ------------------------------------------------------------


    // FUNCTION | Start a Picture: Every Chip Is Free Again
    // ------------------------------------------------------------
    // A tool's paint calls this first, then the functions below, then Na__AnnDims__End.
    // ------------------------------------------------------------
    function Na__AnnDims__Begin() {
        if (!Na__AnnDims__State.context) return;
        Na__AnnDims__Fit();
        Na__AnnDims__State.used = 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | End a Picture: Hide the Chips It Did Not Use
    // ------------------------------------------------------------
    function Na__AnnDims__End() {
        const state = Na__AnnDims__State;
        for (let k = state.used; k < state.chips.length; k++) state.chips[k].hidden = true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Take Every Chip Away: No Tool Is Painting
    // ------------------------------------------------------------
    function Na__AnnDims__Clear() {
        Na__AnnDims__State.used = 0;
        Na__AnnDims__End();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | What Is Written
// -----------------------------------------------------------------------------

    // FUNCTION | A Box's Sizes on Its Edges
    // ------------------------------------------------------------
    // pen: the overlay's. box: { min, max } in mm. axes: which sizes to write, [x, y, z] of true
    // or false, absent for all three. A size of nothing is not written (a base rectangle has no
    // height yet).
    // ------------------------------------------------------------
    function Na__AnnDims__Box(pen, box, axes) {
        const state = Na__AnnDims__State;
        if (!state.context || !state.holder) return;
        const eye   = state.context.camera.position;
        const eyeMm = [eye.x * 1000, eye.y * 1000, eye.z * 1000];
        const size  = Na__AnnBox__Size(box);
        const edges = Na__AnnBox__Edges(box);
        for (let axis = 0; axis < 3; axis++) {
            if (axes && !axes[axis]) continue;
            if (!(size[axis] > 0)) continue;
            let best = null, bestDistance = Infinity;
            edges.forEach((edge) => {
                if (edge.axis !== axis) return;
                const mid = [(edge.a[0] + edge.b[0]) / 2, (edge.a[1] + edge.b[1]) / 2, (edge.a[2] + edge.b[2]) / 2];
                const distance = Math.hypot(mid[0] - eyeMm[0], mid[1] - eyeMm[1], mid[2] - eyeMm[2]);
                if (distance < bestDistance) { bestDistance = distance; best = mid; }
            });
            if (!best) continue;
            const screen = pen.toScreen(best[0] / 1000, best[1] / 1000, best[2] / 1000);
            if (screen) Na__AnnDims__Chip(screen, Na__AnnVcb__Words(size[axis]), 'size');
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | How Far a Face Has Travelled, Half Way Along Its Travel
    // ------------------------------------------------------------
    // travelMm: out is positive. Nothing is written for no travel.
    // Half way between where the face was and where it is, not on the face: the face's own
    // edges carry the size chips, and from most views its middle lands on one of them.
    // ------------------------------------------------------------
    function Na__AnnDims__Travel(pen, box, axis, side, travelMm) {
        if (!Na__AnnDims__State.holder || !travelMm) return;
        const centre = Na__AnnBox__FaceCentre(box, axis, side);
        centre[axis] -= side * travelMm / 2;
        const screen = pen.toScreen(centre[0] / 1000, centre[1] / 1000, centre[2] / 1000);
        if (screen) Na__AnnDims__Chip(screen, (travelMm > 0 ? '+' : '-') + Na__AnnVcb__Words(travelMm), 'travel');
    }
    // ------------------------------------------------------------


    // FUNCTION | What Is Written Now, for a Check: the Words of Every Chip Showing
    // ------------------------------------------------------------
    function Na__AnnDims__Read() {
        return Na__AnnDims__State.chips.filter((chip) => !chip.hidden).map((chip) => chip.textContent);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Dimension Labels API
    // ------------------------------------------------------------
    export {
        Na__AnnDims__Prepare,
        Na__AnnDims__Begin,
        Na__AnnDims__End,
        Na__AnnDims__Clear,
        Na__AnnDims__Box,
        Na__AnnDims__Travel,
        Na__AnnDims__Read
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
