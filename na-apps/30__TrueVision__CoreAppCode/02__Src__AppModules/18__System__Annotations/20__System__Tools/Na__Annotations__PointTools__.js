// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE PIN TOOL AND THE SELECT TOOL
// =============================================================================
//
// FILE       : Na__Annotations__PointTools__.js
// NAMESPACE  : Na__AnnPoint
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The two one-click tools: pin a note to a point of the model, and pick a drawn
//              volume by clicking it
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - THE PIN TOOL takes one click on the model and hands over the point: a new note is pinned
//   there, or a note that exists is moved to it. The point is the surface under the pointer to
//   the mm, since a note points at a thing, not at the grid. Holding Control takes a vertex.
//   Open space is refused: a note pinned to nothing points at nothing.
// - THE SELECT TOOL is what the model answers to while the Modelling Tools section is open and no
//   other tool is up: hover lights a volume, a click picks it for the panel (or picks nothing),
//   and Delete removes the one picked. The picked volume has its sizes written on it.
//
// FRAMES:
// - Every point here is mm in three.js axes.
//
// INTEGRATION:
// - Both are armed by ../10__Ui__Panels/Na__Annotations__Panel__.js, on the plants' tool host.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/20__System__Tools/Na__Annotations__PointTools__.js 0.0.2 (ValeVision3D v2.99.36)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header and console prefix apart)
// - Divergences   : none in behaviour.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - A note may be pinned to an edge as well as a vertex.
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Shared Tool Host and the Tool Keys
    // ------------------------------------------------------------
    import { Na__VegTools__Arm, Na__VegTools__Disarm, Na__VegTools__Current, Na__VegTools__SetFallback, Na__VegTools__Repaint } from '../../24__System__Vegetation/20__System__Tools/Na__Vegetation__ToolHost__.js';
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__TOOL, Na__ModelKeys__Matches } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | This System
    // ------------------------------------------------------------
    import { Na__AnnSnap__Pick, Na__AnnSnap__FaceUnder } from './Na__Annotations__SnapPick__.js';
    import { Na__AnnVcbBox__Paint, Na__AnnVcbBox__Wrong, Na__AnnVcbBox__Hide } from './Na__Annotations__VcbBox__.js';
    import { Na__AnnDims__Begin, Na__AnnDims__End, Na__AnnDims__Clear, Na__AnnDims__Box } from './Na__Annotations__DimensionLabels__.js';
    import { Na__AnnPaint__Edges, Na__AnnPaint__SnapDot } from './Na__Annotations__BoxPaint__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Tools' Names
    // ------------------------------------------------------------
    const Na__AnnPoint__PIN_NAME    = 'annotations-pin';
    const Na__AnnPoint__SELECT_NAME = 'annotations-select';
    // ------------------------------------------------------------

    // MODULE VARIABLES | What the Two Tools Hold
    // ------------------------------------------------------------
    const Na__AnnPoint__State = {
        config      : null,                                                    // <-- Annotations__ModellingTools__Config
        pinHooks    : {},
        pinWords    : '',
        pinLive     : { pointMm : null, kind : '' },
        selectHooks : {},
        hover       : null                                                     // <-- The volume under the pointer: { uid, box }
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Pin Tool
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Point a Note Would Be Pinned to: { pointMm, kind }, pointMm Null off the Model
    // ------------------------------------------------------------
    function Na__AnnPoint__PinAt(event) {
        const pick = Na__AnnSnap__Pick(event);
        if (!pick || !pick.surface) return { pointMm : null, kind : '' };
        if (pick.kind === 'vertex' || pick.kind === 'edge') return { pointMm : pick.pointMm, kind : pick.kind };
        return { pointMm : pick.surface.pointMm.map((value) => Math.round(value)), kind : 'grid' };
    }
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Pin Tool, as the Tool Host Takes It
    // ------------------------------------------------------------
    const Na__AnnPoint__PinTool = {
        name     : Na__AnnPoint__PIN_NAME,
        cursor   : 'crosshair',
        onHover  : (event) => { Na__AnnPoint__State.pinLive = Na__AnnPoint__PinAt(event); Na__VegTools__Repaint(); },
        onClick  : (event) => {
            const state = Na__AnnPoint__State;
            const at = Na__AnnPoint__PinAt(event);
            if (!at.pointMm) { Na__AnnVcbBox__Wrong('Click on the model: a note is pinned to a surface'); return; }
            const hooks = state.pinHooks;
            Na__VegTools__Disarm();                                            // <-- One click, one pin
            if (hooks.onPinned) hooks.onPinned(at.pointMm);
        },
        onKey    : (event) => {
            if (!Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Cancel)) return false;
            Na__VegTools__Disarm();
            return true;
        },
        paint    : (pen) => {
            const state = Na__AnnPoint__State;
            Na__AnnPaint__SnapDot(pen, state.pinLive.pointMm, state.pinLive.kind, state.config);
            Na__AnnVcbBox__Paint({ label : 'Note', live : '', typed : '', hint : state.pinWords });
        },
        onDisarm : () => {
            const state = Na__AnnPoint__State;
            const hooks = state.pinHooks;
            state.pinLive = { pointMm : null, kind : '' };
            Na__AnnVcbBox__Hide();
            if (hooks.onDisarmed) hooks.onDisarmed();
        }
    };
    // ------------------------------------------------------------


    // FUNCTION | Put the Pin Tool on the Model for One Click
    // ------------------------------------------------------------
    // words: what the click will do, shown while it waits. hooks: { onPinned(pointMm), onDisarmed() }.
    // ------------------------------------------------------------
    function Na__AnnPoint__ArmPin(words, hooks) {
        const state = Na__AnnPoint__State;
        if (Na__AnnPoint__PinIsArmed()) Na__VegTools__Disarm();
        state.pinHooks = hooks || {};
        state.pinWords = words || 'Click the point of the model the note is about';
        Na__VegTools__Arm(Na__AnnPoint__PinTool);
    }
    function Na__AnnPoint__DisarmPin() {
        if (Na__AnnPoint__PinIsArmed()) Na__VegTools__Disarm();
    }
    function Na__AnnPoint__PinIsArmed() {
        return Na__VegTools__Current() === Na__AnnPoint__PinTool;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Select Tool
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Select Tool, as the Tool Host Takes It
    // ------------------------------------------------------------
    const Na__AnnPoint__SelectTool = {
        name     : Na__AnnPoint__SELECT_NAME,
        cursor   : '',
        onHover  : (event) => {
            const state = Na__AnnPoint__State;
            const face  = Na__AnnSnap__FaceUnder(event);
            const was   = state.hover ? state.hover.uid : '';
            state.hover = face ? { uid : face.uid, box : face.box } : null;
            if (was !== (face ? face.uid : '')) Na__VegTools__Repaint();
        },
        onClick  : (event) => {
            const hooks = Na__AnnPoint__State.selectHooks;
            const face  = Na__AnnSnap__FaceUnder(event);
            if (hooks.onPicked) hooks.onPicked(face ? face.uid : '');
            Na__VegTools__Repaint();
        },
        onKey    : (event) => {
            const hooks = Na__AnnPoint__State.selectHooks;
            const picked = hooks.selected ? hooks.selected() : null;
            if (!picked) return false;
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Delete)) {
                if (hooks.onDelete) hooks.onDelete(picked.uid);
                return true;
            }
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Cancel)) {
                if (hooks.onPicked) hooks.onPicked('');
                Na__VegTools__Repaint();
                return true;
            }
            return false;
        },
        paint    : (pen) => {
            const state  = Na__AnnPoint__State;
            const config = state.config;
            const picked = state.selectHooks.selected ? state.selectHooks.selected() : null;
            Na__AnnDims__Begin();
            if (state.hover && (!picked || picked.uid !== state.hover.uid)) {
                Na__AnnPaint__Edges(pen, state.hover.box, { colour : config.Annotations__ModellingTools__HoverStroke, width : 1, dash : [4, 4] });
            }
            if (picked && picked.box) {
                Na__AnnPaint__Edges(pen, picked.box, { colour : config.Annotations__ModellingTools__HoverStroke, width : 2 });
                Na__AnnDims__Box(pen, picked.box);
            }
            Na__AnnDims__End();
        },
        onDisarm : () => {
            Na__AnnPoint__State.hover = null;
            Na__AnnDims__Clear();
        }
    };
    // ------------------------------------------------------------


    // FUNCTION | Make the Select Tool What the Model Answers to When No Other Tool Is Up, or Stop
    // ------------------------------------------------------------
    // hooks: { selected() -> { uid, box } or null, onPicked(uid), onDelete(uid) }. Null stops it.
    // ------------------------------------------------------------
    function Na__AnnPoint__SetSelect(hooks) {
        const state = Na__AnnPoint__State;
        state.selectHooks = hooks || {};
        if (hooks) {
            Na__VegTools__SetFallback(Na__AnnPoint__SelectTool);
            if (!Na__VegTools__Current()) Na__VegTools__Arm(Na__AnnPoint__SelectTool);
        } else {
            Na__VegTools__SetFallback(null);
            if (Na__VegTools__Current() === Na__AnnPoint__SelectTool) Na__VegTools__Disarm();
        }
    }
    function Na__AnnPoint__SelectIsArmed() {
        return Na__VegTools__Current() === Na__AnnPoint__SelectTool;
    }
    // ------------------------------------------------------------


    // FUNCTION | Say What the Tools Work With
    // ------------------------------------------------------------
    // config: Na__Annotations__AppConfig__.json.
    // ------------------------------------------------------------
    function Na__AnnPoint__Prepare(config) {
        Na__AnnPoint__State.config = config.Annotations__ModellingTools__Config;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Point Tools API
    // ------------------------------------------------------------
    export {
        Na__AnnPoint__PIN_NAME,
        Na__AnnPoint__SELECT_NAME,
        Na__AnnPoint__Prepare,
        Na__AnnPoint__ArmPin,
        Na__AnnPoint__DisarmPin,
        Na__AnnPoint__PinIsArmed,
        Na__AnnPoint__SetSelect,
        Na__AnnPoint__SelectIsArmed
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
