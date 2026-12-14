// =============================================================================
// TRUEVISION3D - LAYOUT EDITOR - SHEET MODEL - STATE
// =============================================================================
//
// FILE       : Na__LayoutEditor__SheetModel__State__.js
// NAMESPACE  : Na__LeModel
// MODULE     : Layout Editor - Sheet Model - State
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Hold the sheet model constants, the session state and the change announcement every unit writes through
// CREATED    : 15-Sep-2026
//
// DESCRIPTION:
// - Holds the constants (the change event, the viewport kinds, the layer
//   types, the scenes key, the style keys and the drawing types) and the
//   session state: the active sheet id, the selection items and the dirty
//   flag. TrueVision only: DRAWING_ARCHITECTURAL and DRAWING_SITEPLAN, the
//   two drawing types a sheet can be.
// - Holds the helpers every write goes through: Dispatch announces a change,
//   Touch marks the model dirty and announces, Array finds the sheets array in
//   the drawings block, and Unselect drops a deleted item from the selection.
//   Dispatch and Touch pass an optional restore through to the event detail
//   (an undo or redo from AnnounceRestore; null on every other change).
// - Dispatch also moves the Revision on, a count of announcements. The Sheets
//   unit reads it to know whether what it last normalised is still good.
// - The state is exported as live bindings to read. An imported let cannot
//   be assigned, so the units that write it call AssignActiveSheetId,
//   AssignSelectionItems and AssignDirty: each does that one assignment and
//   nothing else (no announcement).
// - Imports no other sheet model unit, so every unit can import it without a
//   cycle.
//
// INTEGRATION:
// - Imported by Na__LayoutEditor__SheetModel__ and by its Sheets, Layers,
//   DrawOrder, Viewports, TextAndDimensions, Shapes, Leaders and Groups
//   units. Every other module imports Na__LayoutEditor__SheetModel__.js,
//   which re-exports the public constants, never this unit.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : the ValeVision3D v2.47.0 split of the same module (same unit, same functions)
// - Parity        : verbatim (moved code)
// - Divergences   : header and folder numbers; DRAWING_ARCHITECTURAL and DRAWING_SITEPLAN are TrueVision only, Dispatch and Touch carry the restore detail (TrueVision's AnnounceRestore), RegisterBeforeAnnounce is TrueVision first (19-Sep-2026), and so is Revision (21-Sep-2026), and Dispatch's extra detail for a live adopt (14-Dec-2026).
// - Back-port     : n/a (this IS the back-port)
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 1.3.0 (TrueVision3D v2.190.23)
// - Dispatch takes an optional fifth argument, extra: names laid onto the
//   event's detail beside the usual four (never over them). The live adopt
//   of the drawings (73__System__LiveCollaboration) announces its 'loaded'
//   with remote, actor, adopted and keepDirty, so the history and the
//   draft can tell it from a project load.
//
// 21-Sep-2026 - Version 1.2.0
// - Revision: a count that goes up with every announcement (Dispatch), read
//   live by the Sheets unit. GetSheets keeps what it has normalised until the
//   count moves, where it used to normalise every sheet of the pack on every
//   read - 1.3 ms a read on RB05's fifteen sheets, and a pointer move with the
//   Dimension tool up made eight of them. TrueVision first; not yet in
//   ValeVision.
//
// 19-Sep-2026 - Version 1.1.0
// - RegisterBeforeAnnounce: a feature can bring what it derives from a sheet
//   up to date, silently, BEFORE a change is announced, so the one
//   announcement - and the history's one snapshot of it - already holds it.
//   The Parametric Scrapbook's viewport link uses it: a scale bar follows
//   its viewport's scale inside the same undo step. It replaces a
//   capture-phase window listener that did not work: the change event is
//   dispatched ON window, and for an event whose target is window the
//   listeners fire in the order they were added, whatever their phase, so
//   the history - added first - had already taken its snapshot. Undo looked
//   right and redo brought back a stale bar. TrueVision first; not yet in
//   ValeVision.
//
// 15-Sep-2026 - Version 1.0.0
// - Split out of Na__LayoutEditor__SheetModel__.js; the code moved verbatim.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Drawings Block
    // ------------------------------------------------------------
    import { Na__DrawData__SHEETS_KEY, Na__DrawData__GetBlock } from '../../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Record Kinds, Layer Types, Style Keys and Drawing Types
    // ------------------------------------------------------------
    import {
        Na__LeRec__KIND_2D,
        Na__LeRec__KIND_3D,
        Na__LeRec__LAYER_TYPES,
        Na__LeRec__STYLE_KEYS,
        Na__LeRec__DRAWING_ARCHITECTURAL,
        Na__LeRec__DRAWING_SITEPLAN
    } from './Na__LayoutEditor__SheetRecords__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Events, Kinds and Id Prefixes
    // ------------------------------------------------------------
    const Na__LeModel__CHANGED_EVENT   = 'na-layouteditor-sheets-changed';
    const Na__LeModel__KIND_2D         = Na__LeRec__KIND_2D;
    const Na__LeModel__KIND_3D         = Na__LeRec__KIND_3D;
    const Na__LeModel__LAYER_TYPES     = Na__LeRec__LAYER_TYPES;
    const Na__LeModel__SCENES_KEY      = 'PresentationMode__SavedCameraScenes__Scenes';
    const Na__LeModel__STYLE_KEYS      = Na__LeRec__STYLE_KEYS;
    const Na__LeModel__DRAWING_ARCHITECTURAL = Na__LeRec__DRAWING_ARCHITECTURAL;
    const Na__LeModel__DRAWING_SITEPLAN      = Na__LeRec__DRAWING_SITEPLAN;
    // ------------------------------------------------------------

    // MODULE VARIABLES | Session State
    // ------------------------------------------------------------
    let Na__LeModel__ActiveSheetId  = null;
    let Na__LeModel__SelectionItems = [];      // <-- [{ kind : 'viewport' | 'annotation' | 'dimension' | 'shape' | 'leader', id }], in the order chosen
    let Na__LeModel__Dirty         = false;
    let Na__LeModel__Revision      = 0;        // <-- Goes up with every announcement: what GetSheets has normalised stays good until it moves
    // ------------------------------------------------------------

    // MODULE VARIABLES | What Runs Before a Change Is Announced
    // ------------------------------------------------------------
    const Na__LeModel__BeforeAnnounce = [];    // <-- hook(reason, sheetId, itemId): silent edits only
    let   Na__LeModel__RunningHooks   = false;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Announce a Change
    // ------------------------------------------------------------
    // restore is null except when undo or redo put a snapshot back:
    // { direction : 'undo' | 'redo', stepReason } - see AnnounceRestore.
    //
    // THE REVISION MOVES FIRST, before any listener runs: the first of them
    // to read the sheets (GetSheets) gets them normalised afresh, and every
    // read after that, until the next announcement, gets them as they are.
    // ------------------------------------------------------------
    function Na__LeModel__Dispatch(reason, sheetId, itemId, restore, extra) {
        Na__LeModel__Revision += 1;
        const detail = { reason : reason || 'change', sheetId : sheetId || Na__LeModel__ActiveSheetId, itemId : itemId || null, restore : restore || null };
        if (extra && typeof extra === 'object') Object.keys(extra).forEach((name) => { if (!(name in detail)) detail[name] = extra[name]; });   // <-- A live adopt's remote, actor, adopted, keepDirty
        window.dispatchEvent(new CustomEvent(Na__LeModel__CHANGED_EVENT, { detail : detail }));
    }
    // ------------------------------------------------------------


    // FUNCTION | Have Something Run Just Before Every Change Is Announced (once per hook)
    // ------------------------------------------------------------
    // hook(reason, sheetId, itemId). For data DERIVED from a sheet that must
    // never be seen out of step with it - a scale bar that reads its
    // viewport's scale. The hook edits SILENTLY and announces nothing: the
    // announcement it is running ahead of is the one that carries its work,
    // so the history's single snapshot of the change holds both halves, and
    // undo AND redo move them together.
    //
    // THIS IS NOT DONE WITH A LISTENER, AND CANNOT BE. The change event is
    // dispatched on window, and an event whose target IS window calls its
    // listeners in the order they were added, capture flag or no. Whoever
    // listens first - the history - has taken its snapshot before any other
    // listener can put anything right.
    // ------------------------------------------------------------
    function Na__LeModel__RegisterBeforeAnnounce(hook) {
        if (typeof hook !== 'function' || Na__LeModel__BeforeAnnounce.indexOf(hook) !== -1) return false;
        Na__LeModel__BeforeAnnounce.push(hook);
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Touch: Mark Dirty, Run the Hooks, Then Announce
    // ------------------------------------------------------------
    // A restore runs no hooks: an undo or a redo puts a whole sheet back,
    // derived data and all, and rebuilding on top of it would change what was
    // restored. A hook that announces would come back here; the flag stops it
    // running the hooks a second time. A hook that throws costs that hook's
    // work, never the announcement.
    // ------------------------------------------------------------
    function Na__LeModel__Touch(reason, sheetId, itemId, restore) {
        Na__LeModel__Dirty = true;
        if (!restore && !Na__LeModel__RunningHooks && Na__LeModel__BeforeAnnounce.length) {
            Na__LeModel__RunningHooks = true;
            try {
                Na__LeModel__BeforeAnnounce.forEach((hook) => {
                    try { hook(reason, sheetId || Na__LeModel__ActiveSheetId, itemId || null); }
                    catch (error) { console.warn('[TrueVision3D LayoutEditor] A before-announce hook failed.', error); }
                });
            } finally { Na__LeModel__RunningHooks = false; }
        }
        Na__LeModel__Dispatch(reason, sheetId, itemId, restore);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Sheets Array in the Drawings Block (created on demand)
    // ------------------------------------------------------------
    function Na__LeModel__Array() {
        const block = Na__DrawData__GetBlock();
        if (!block) return [];
        if (!Array.isArray(block[Na__DrawData__SHEETS_KEY])) block[Na__DrawData__SHEETS_KEY] = [];
        return block[Na__DrawData__SHEETS_KEY];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Drop a Deleted Item From the Selection (silent: its delete announces)
    // ------------------------------------------------------------
    function Na__LeModel__Unselect(itemId) {
        Na__LeModel__SelectionItems = Na__LeModel__SelectionItems.filter((item) => item.id !== itemId);
    }
    // ------------------------------------------------------------


// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | State Accessors
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Assign the Session State From Another Unit
    // ------------------------------------------------------------
    // An imported let reads live but cannot be assigned. The units that
    // write the active sheet, the selection or the dirty flag call these,
    // and each does that one assignment and nothing more: no announcement.
    // ------------------------------------------------------------
    function Na__LeModel__AssignActiveSheetId(sheetId) { Na__LeModel__ActiveSheetId = sheetId; }
    function Na__LeModel__AssignSelectionItems(items) { Na__LeModel__SelectionItems = items; }
    function Na__LeModel__AssignDirty(dirty) { Na__LeModel__Dirty = dirty; }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Layout Editor Sheet Model State
    // ------------------------------------------------------------
    export {
        Na__LeModel__CHANGED_EVENT,
        Na__LeModel__KIND_2D,
        Na__LeModel__KIND_3D,
        Na__LeModel__LAYER_TYPES,
        Na__LeModel__SCENES_KEY,
        Na__LeModel__STYLE_KEYS,
        Na__LeModel__DRAWING_ARCHITECTURAL,
        Na__LeModel__DRAWING_SITEPLAN,
        Na__LeModel__ActiveSheetId,
        Na__LeModel__SelectionItems,
        Na__LeModel__Dirty,
        Na__LeModel__Revision,
        Na__LeModel__Dispatch,
        Na__LeModel__RegisterBeforeAnnounce,
        Na__LeModel__Touch,
        Na__LeModel__Array,
        Na__LeModel__Unselect,
        Na__LeModel__AssignActiveSheetId,
        Na__LeModel__AssignSelectionItems,
        Na__LeModel__AssignDirty
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
