// =============================================================================
// TRUEVISION3D - ANNOTATIONS - UNDO AND REDO
// =============================================================================
//
// FILE       : Na__Annotations__History__.js
// NAMESPACE  : Na__AnnHist
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Take a step back, or forward again, through what the tools change
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - WHOLE PICTURES OF THE EDITABLE PARTS, as furnishings' undo is (Na__Furnishings__History__.js):
//   far simpler than a command for each kind of edit, and it cannot drift. The notes and the
//   volumes are both in the picture, so one Undo takes back whichever was changed last.
// - TAKEN BEFORE THE CHANGE. Push, then change. A drag is one step: pushes with the same label
//   close together are one.
// - RESTORING ONLY CHANGES THE DATA. The caller then asks the runtime to bring the picture into line.
//
// INTEGRATION:
// - Used by ../10__Ui__Panels/Na__Annotations__PanelShell__.js and what it opens.
// - No static imports, so it runs in Node for checks.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/02__Core__Data/Na__Annotations__History__.js 0.0.1 (ValeVision3D v2.99.35)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header and console prefix apart)
// - Divergences   : none in behaviour.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build, after Na__Furnishings__History__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | What Is Kept, and for How Long a Label Runs On
    // ------------------------------------------------------------
    const Na__AnnHist__EVENT    = 'na-annotations-history-changed';
    const Na__AnnHist__MERGE_MS = 900;
    const Na__AnnHist__KEYS     = [
        'Annotations__SceneData__Notes',
        'Annotations__SceneData__Volumes'
    ];
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Two Stacks
    // ------------------------------------------------------------
    const Na__AnnHist__State = {
        sceneData : null,
        undo      : [],
        redo      : [],
        depth     : 60,
        lastLabel : '',
        lastAt    : 0
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Editable Parts as Text
    // ------------------------------------------------------------
    function Na__AnnHist__Picture(sceneData) {
        const parts = {};
        Na__AnnHist__KEYS.forEach((key) => { parts[key] = sceneData[key]; });
        return JSON.stringify(parts);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put a Picture Back
    // ------------------------------------------------------------
    function Na__AnnHist__PutBack(sceneData, picture) {
        const parts = JSON.parse(picture);
        Na__AnnHist__KEYS.forEach((key) => {
            if (parts[key] !== undefined) sceneData[key] = parts[key];
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell the Panels
    // ------------------------------------------------------------
    function Na__AnnHist__Say() {
        if (typeof window === 'undefined') return;
        window.dispatchEvent(new CustomEvent(Na__AnnHist__EVENT, {
            detail : { canUndo : Na__AnnHist__State.undo.length > 0, canRedo : Na__AnnHist__State.redo.length > 0 }
        }));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Start Again on a Project's Object
    // ------------------------------------------------------------
    function Na__AnnHist__Reset(sceneData, depth) {
        Na__AnnHist__State.sceneData = sceneData;
        Na__AnnHist__State.undo      = [];
        Na__AnnHist__State.redo      = [];
        Na__AnnHist__State.lastLabel = '';
        if (Number.isFinite(depth) && depth > 0) Na__AnnHist__State.depth = depth;
        Na__AnnHist__Say();
    }
    // ------------------------------------------------------------


    // FUNCTION | Remember How Things Stand, Just Before Changing Them
    // ------------------------------------------------------------
    function Na__AnnHist__Push(label, nowMs) {
        const state = Na__AnnHist__State;
        if (!state.sceneData) return;
        const now = Number.isFinite(nowMs) ? nowMs : Date.now();
        const sameDrag = label && label === state.lastLabel && (now - state.lastAt) < Na__AnnHist__MERGE_MS;
        state.lastLabel = label || '';
        state.lastAt    = now;
        if (sameDrag) return;
        state.undo.push(Na__AnnHist__Picture(state.sceneData));
        if (state.undo.length > state.depth) state.undo.shift();
        state.redo = [];
        Na__AnnHist__Say();
    }
    // ------------------------------------------------------------


    // FUNCTION | Take One Step Back. True If There Was One
    // ------------------------------------------------------------
    function Na__AnnHist__Undo() {
        const state = Na__AnnHist__State;
        if (!state.sceneData || state.undo.length === 0) return false;
        state.redo.push(Na__AnnHist__Picture(state.sceneData));
        Na__AnnHist__PutBack(state.sceneData, state.undo.pop());
        state.lastLabel = '';
        Na__AnnHist__Say();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Take One Step Forward Again. True If There Was One
    // ------------------------------------------------------------
    function Na__AnnHist__Redo() {
        const state = Na__AnnHist__State;
        if (!state.sceneData || state.redo.length === 0) return false;
        state.undo.push(Na__AnnHist__Picture(state.sceneData));
        Na__AnnHist__PutBack(state.sceneData, state.redo.pop());
        state.lastLabel = '';
        Na__AnnHist__Say();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is There Anything to Take Back, or to Bring Forward?
    // ------------------------------------------------------------
    function Na__AnnHist__CanUndo() {
        return Na__AnnHist__State.undo.length > 0;
    }
    function Na__AnnHist__CanRedo() {
        return Na__AnnHist__State.redo.length > 0;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | History API
    // ------------------------------------------------------------
    export {
        Na__AnnHist__EVENT,
        Na__AnnHist__Reset,
        Na__AnnHist__Push,
        Na__AnnHist__Undo,
        Na__AnnHist__Redo,
        Na__AnnHist__CanUndo,
        Na__AnnHist__CanRedo
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
