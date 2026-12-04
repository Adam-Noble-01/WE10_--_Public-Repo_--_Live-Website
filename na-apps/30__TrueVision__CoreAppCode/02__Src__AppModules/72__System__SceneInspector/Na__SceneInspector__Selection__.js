// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - SHARED SELECTION AND VIEW OPTIONS
// =============================================================================
//
// FILE       : Na__SceneInspector__Selection__.js
// NAMESPACE  : Na__SiSel
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : What every view of the Scene Inspector shares: the selected
//              nodes, and the view options, remembered in this browser
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - THE SELECTION is a list of snapshot node ids (Object3D uuids). Any view
//   may set it (a tree row, a treemap block, a pick in 3D); every view hears
//   the change with the source that made it, so the one that set it need not
//   redraw.
// - THE OPTIONS are a flat map of keys ('units', 'density', 'tree.sortBy',
//   'graphs.sizeBy'...). Each view declares its own with their first values;
//   a value the person chose is kept in this browser under ONE key,
//   TrueVision3D__SceneInspector__ViewState, with the active view and the
//   panel's own layout. Every read and write is in a try: a refused store
//   just forgets.
// - Nothing here touches the project, R2 or the scene.
//
// INTEGRATION:
// - Owned by Na__SceneInspector__Shell__.js, which hands its selection and
//   options to the views through their context.
// - Authoring only.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.14)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The App's Storage Prefix and Console Prefix
    // ------------------------------------------------------------
    import { Na__SiSeam__STORAGE_PREFIX, Na__SiSeam__LOG_PREFIX } from './Na__SceneInspector__AppSeams__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The One Storage Key
    // ------------------------------------------------------------
    const Na__SiSel__STORE_KEY = Na__SiSeam__STORAGE_PREFIX + 'ViewState';  // <-- TrueVision3D__SceneInspector__ViewState
    const Na__SiSel__NOT_KEPT  = new Set(['search', 'visibility']);            // <-- Options that never outlive the page
    // ------------------------------------------------------------

    // MODULE VARIABLES | Selection, Options and Listeners
    // ------------------------------------------------------------
    const Na__SiSel__State = {
        ids             : [],
        selListeners    : new Set(),
        options         : {},                                                  // <-- key -> value (defaults, then the person's)
        chosen          : {},                                                  // <-- only what the person changed: what is stored
        optListeners    : new Set(),
        layout          : {},                                                  // <-- the shell's own: active view, details split
        loaded          : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Remembering
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read What This Browser Kept, Once
    // ------------------------------------------------------------
    function Na__SiSel__Load() {
        const state = Na__SiSel__State;
        if (state.loaded) return;
        state.loaded = true;
        try {
            const raw  = window.localStorage.getItem(Na__SiSel__STORE_KEY);
            const kept = raw ? JSON.parse(raw) : null;
            if (kept && typeof kept === 'object') {
                if (kept.options && typeof kept.options === 'object') state.chosen = { ...kept.options };
                if (kept.layout  && typeof kept.layout  === 'object') state.layout = { ...kept.layout };
            }
        } catch (error) {
            /* a refused or broken store: start fresh */
        }
        Object.assign(state.options, state.chosen);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep What the Person Chose
    // ------------------------------------------------------------
    function Na__SiSel__Save() {
        const state = Na__SiSel__State;
        try {
            window.localStorage.setItem(Na__SiSel__STORE_KEY, JSON.stringify({ options : state.chosen, layout : state.layout }));
        } catch (error) {
            /* storage full or refused: it simply forgets */
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Selection
// -----------------------------------------------------------------------------

    // FUNCTION | The Selected Node Ids (a copy)
    // ------------------------------------------------------------
    function Na__SiSel__Get() {
        return Na__SiSel__State.ids.slice();
    }
    // ------------------------------------------------------------


    // FUNCTION | Set the Selection; source names who set it ('tree', 'view', '3d', 'shell')
    // ------------------------------------------------------------
    function Na__SiSel__Set(ids, source) {
        const next = Array.isArray(ids) ? Array.from(new Set(ids.filter(Boolean))) : (ids ? [ids] : []);
        const prev = Na__SiSel__State.ids;
        if (next.length === prev.length && next.every((id, i) => id === prev[i])) return;
        Na__SiSel__State.ids = next;
        Na__SiSel__State.selListeners.forEach((fn) => {
            try { fn(next.slice(), source || 'view'); } catch (error) { console.error(Na__SiSeam__LOG_PREFIX, 'selection listener failed:', error); }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Hear Selection Changes (returns the function that stops it)
    // ------------------------------------------------------------
    function Na__SiSel__On(fn) {
        Na__SiSel__State.selListeners.add(fn);
        return () => Na__SiSel__State.selListeners.delete(fn);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The View Options
// -----------------------------------------------------------------------------

    // FUNCTION | Give an Option Its First Value (a value the person chose wins)
    // ------------------------------------------------------------
    function Na__SiSel__Default(key, value) {
        Na__SiSel__Load();
        const state = Na__SiSel__State;
        if (!Object.prototype.hasOwnProperty.call(state.chosen, key)) state.options[key] = value;
    }
    // ------------------------------------------------------------


    // FUNCTION | An Option's Value
    // ------------------------------------------------------------
    function Na__SiSel__GetOption(key) {
        Na__SiSel__Load();
        return Na__SiSel__State.options[key];
    }
    // ------------------------------------------------------------


    // FUNCTION | Set an Option (kept in this browser) and Tell Every Listener
    // ------------------------------------------------------------
    function Na__SiSel__SetOption(key, value) {
        Na__SiSel__Load();
        const state = Na__SiSel__State;
        if (state.options[key] === value) return;
        state.options[key] = value;
        if (!Na__SiSel__NOT_KEPT.has(key)) {                                   // <-- The search and visibility pings are for now only
            state.chosen[key] = value;
            Na__SiSel__Save();
        }
        state.optListeners.forEach((fn) => {
            try { fn(key, value); } catch (error) { console.error(Na__SiSeam__LOG_PREFIX, 'option listener failed:', error); }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Hear Option Changes (returns the function that stops it)
    // ------------------------------------------------------------
    function Na__SiSel__OnOption(fn) {
        Na__SiSel__State.optListeners.add(fn);
        return () => Na__SiSel__State.optListeners.delete(fn);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Shell's Own Layout Value (active view, details split)
    // ------------------------------------------------------------
    function Na__SiSel__GetLayout(key) {
        Na__SiSel__Load();
        return Na__SiSel__State.layout[key];
    }
    // ------------------------------------------------------------


    // FUNCTION | Keep a Layout Value
    // ------------------------------------------------------------
    function Na__SiSel__SetLayout(key, value) {
        Na__SiSel__Load();
        if (Na__SiSel__State.layout[key] === value) return;
        Na__SiSel__State.layout[key] = value;
        Na__SiSel__Save();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Selection and Options API
    // ------------------------------------------------------------
    export {
        Na__SiSel__Get,
        Na__SiSel__Set,
        Na__SiSel__On,
        Na__SiSel__Default,
        Na__SiSel__GetOption,
        Na__SiSel__SetOption,
        Na__SiSel__OnOption,
        Na__SiSel__GetLayout,
        Na__SiSel__SetLayout
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
