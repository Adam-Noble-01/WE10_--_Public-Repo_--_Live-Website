// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - VIEW REGISTRY
// =============================================================================
//
// FILE       : Na__SceneInspector__ViewRegistry__.js
// NAMESPACE  : Na__SiViews
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The one small interface every Scene Inspector view is written
//              to: a view registers itself here, and the shell shows it as a
//              tab, mounts it the first time it is chosen, hands it each new
//              snapshot and tells it when the selection, the options or the
//              panel's home change
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - Adam, 04-Dec-2026: "deliver a vastly nicer and more functional scene
//   inspector system which improved graphs and view options for easy and
//   dynamic visualisation of scenes easily by humans". The inspector is one
//   shell and several views (the tree, graphs, live performance, materials),
//   written by two people; this file is where they meet.
// - A VIEW IS A PLAIN OBJECT:
//     {
//       id        : 'graphs',               unique, lower case ('tree' is the shell's own)
//       title     : 'Graphs',               the switcher's word (its tip and aria-label)
//       icon      : '<svg ...>',            an SVG string, stroked in currentColor
//       order     : 20,                     the switcher's position (tree is 10)
//       options   : [ { key, label, type, choices, min, max, step, value } ],
//                                            drawn by the shell's options strip; type is
//                                            'select', 'number', 'toggle' or 'multi'
//       wantsLive : false,                  true: the live sampler runs while it shows
//       mount       (container, context)    once, the first time it is shown
//       update      (snapshot, context)     each new snapshot, and once after mount
//       onSelection (ids, context)          optional
//       onOptions   (changedKey, context)   optional
//       show (context), hide (context)      optional: pause timers in hide
//       onMove      (context)               optional: the panel moved page <-> window
//       unmount     ()                      the inspector closed: drop everything
//     }
// - THE CONTEXT (built by the shell, the same object for every view):
//     doc, win          the document and window the panel is in NOW
//     el(tag, cls, txt) an element made in that document
//     getSnapshot()     the last snapshot, or null; refresh() asks for a new one
//     selection         get(), set(ids, source), on(fn) -> off
//     options           get(key), set(key, value), on(fn) -> off
//     link              frame(id), highlight(ids), hide(ids), show(ids), isolate(ids),
//                       showAll(), object(id): every change undone when it closes
//     say(msg, isErr)   the status line
//     format            count(n), bytes(n), ms(n)
// - Rules for a view: no work while hidden or closed; no writes to the
//   project or R2; nothing left on window after unmount; numbers from the
//   snapshot, never a second traverse.
//
// INTEGRATION:
// - Read by Na__SceneInspector__Shell__.js. Views import Na__SiViews__Register.
// - Authoring only: nothing on a reader's path imports this file.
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

    // MODULE IMPORTS | The App's Console Prefix
    // ------------------------------------------------------------
    import { Na__SiSeam__LOG_PREFIX } from './Na__SceneInspector__AppSeams__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Registered Views and Who Listens
    // ------------------------------------------------------------
    const Na__SiViews__State = {
        views     : new Map(),                                                 // <-- id -> view
        listeners : new Set()                                                  // <-- told when a view registers (the shell redraws its tabs)
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Registering and Listing
// -----------------------------------------------------------------------------

    // FUNCTION | Register a View (a second register with the same id replaces it)
    // ------------------------------------------------------------
    function Na__SiViews__Register(view) {
        if (!view || typeof view.id !== 'string' || !view.id) {
            console.warn(Na__SiSeam__LOG_PREFIX, 'a view without an id was not registered.');
            return false;
        }
        if (typeof view.mount !== 'function' || typeof view.update !== 'function') {
            console.warn(Na__SiSeam__LOG_PREFIX, 'view "' + view.id + '" needs mount and update.');
            return false;
        }
        Na__SiViews__State.views.set(view.id, view);
        Na__SiViews__State.listeners.forEach((fn) => {
            try { fn(view.id); } catch (error) { console.error(Na__SiSeam__LOG_PREFIX, 'view listener failed:', error); }
        });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Every View, in Switcher Order
    // ------------------------------------------------------------
    function Na__SiViews__List() {
        return Array.from(Na__SiViews__State.views.values())
            .sort((a, b) => (Number(a.order) || 100) - (Number(b.order) || 100));
    }
    // ------------------------------------------------------------


    // FUNCTION | One View by Id, or Null
    // ------------------------------------------------------------
    function Na__SiViews__Get(id) {
        return Na__SiViews__State.views.get(id) || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Hear When a View Registers (returns the function that stops it)
    // ------------------------------------------------------------
    function Na__SiViews__OnRegister(fn) {
        Na__SiViews__State.listeners.add(fn);
        return () => Na__SiViews__State.listeners.delete(fn);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | View Registry API
    // ------------------------------------------------------------
    export {
        Na__SiViews__Register,
        Na__SiViews__List,
        Na__SiViews__Get,
        Na__SiViews__OnRegister
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
