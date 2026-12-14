// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE DOOR
// =============================================================================
//
// FILE       : Na__Annotations__.js
// NAMESPACE  : Na__Annotations
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The one small file the app always loads for annotations: it waits for a
//              project's record and loads everything else only when there is something to do
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - ANNOTATIONS ARE NOTES AND VOLUMES ON THE MODEL (Adam, 11-Dec-2026: "Add a 3d annotations
//   system similar to the system used in Vale Detail library so Vale Feeling Notes etc that
//   employees, managers, devs can add, edit and delete with a simlaar user tracking system to the
//   entourage / vegetation systems", and "a system allowing you to draw volumes in the same
//   manner as my noble drawing tools sSketchuUp plugin and also a push pull tool").
// - A NOTE is words pinned to a point of the model, its card standing off it on a leader. A
//   VOLUME is a box square to the world, drawn with three clicks on the 5 mm world grid, with red,
//   dashed or dotted edges and see-through coloured faces: a structural nib, a zone, a clearance.
// - FURNISHINGS' WAY (Na__Furnishings__.js), file for file: this door, the data, the runtime, the
//   panel and the tools, saved item by item through the placed-assets routes so each note and
//   volume carries who added it and who changed it last.
// - A CLIENT WITH NOTHING TO SEE LOADS NOTHING: one test of the record. Staff on a computer or
//   tablet get the menu on every project, because they may add the first note.
//
// INTEGRATION:
// - Initialized from index.html, beside the furnishings door, with the scene and friends.
// - Dispatched to from Na__AppFlow__LoadingSequence.js, for every project.
// - @delegate: ./03__System__SceneLayer/Na__Annotations__Runtime__.js
// - @delegate: ./02__Core__Data/Na__Annotations__SceneData__.js
// - @delegate: ./10__Ui__Panels/Na__Annotations__MenuSection__.js
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/Na__Annotations__.js 0.0.2 (ValeVision3D v2.99.36)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : diverged (loads last, TrueVision's scene events, a reader's own test)
// - Divergences   : Loads last, as the plants and people do: nothing beyond this file loads until
//                   the model is whole ('na-app-model-complete', or Na__PhaseLib__IsLiveReady()
//                   already true). A changed content stamp is announced as 'na-placed-assets-changed',
//                   so an open sheet fills its frames again. The scene on show is heard from
//                   TrueVision's carousel ('na-presentation-mode-scene-activated', its id already
//                   stored) and from the scenes being saved or cleared: TrueVision has no
//                   'na-pm-scene-activated' or 'na-pm-scene-selected'. The scene data is read through
//                   a namespace import, so a page whose cached scene data is older still starts. No
//                   server leaves out of a client's copy the notes and volumes not ticked for clients,
//                   so a reader's test of the record counts only those ticked. Header and console prefix.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 0.0.2-tv.1 (TrueVision3D v2.190.21)
// - Ported from ValeVision 3D (PORT NOTE): loads after the model, hears TrueVision's
//   scene events, and a reader with nothing ticked for clients loads nothing.
//
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - Per scene (Adam, 11-Dec-2026: "per project per scene control would be ideal"): a saved scene
//   may be shown clean (PresentationMode__Scene__HideAnnotations, unticked in the scene's
//   Advanced section). The door hears a scene being applied and the scenes being saved, and
//   Na__Annotations__IsSceneHidden says whether the scene on show goes without them.
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build, after Na__Furnishings__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Saved Scenes: Which One Is on Show, and Whether It Is Shown Clean
    // ------------------------------------------------------------
    // TrueVision: a namespace import, because this file is on every viewer's start-up path. A
    // named import of an export the cached scene data does not have yet would stop the whole
    // app starting; this way an older copy only means no scene is ever shown clean.
    // @delegate: ../21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js
    import * as Na__Annotations__Scenes from '../21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Saved Scenes' Events
    // ------------------------------------------------------------
    // TrueVision: its carousel says which scene was chosen, with the id already stored. It has
    // no 'na-pm-scene-activated' or 'na-pm-scene-selected' (PORT NOTE).
    // ------------------------------------------------------------
    const Na__Annotations__SCENE_APPLIED_EVENT = 'na-presentation-mode-scene-activated';   // <-- Na__PresentationMode__UI__SceneCarousel: { sceneId }
    const Na__Annotations__SCENES_EVENTS       = ['na-presentation-mode-scenes-loaded', 'na-presentation-mode-scenes-cleared'];
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Loading Sequence's Event, the Whole Model, a Changed Stamp
    // ------------------------------------------------------------
    const Na__Annotations__LOADED_EVENT         = 'na-annotations-scenedata-loaded';
    const Na__Annotations__MODEL_COMPLETE_EVENT = 'na-app-model-complete';          // <-- TrueVision v2.186.0: every category of the model is in
    const Na__Annotations__CHANGED_EVENT        = 'na-placed-assets-changed';       // <-- TrueVision: the content stamp changed, so an open sheet fills its frames again
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Drawing Pages' Events: Unsaved Work Is Saved as They Open
    // ------------------------------------------------------------
    const Na__Annotations__PAGE_EVENT   = 'na-app-page-changed';               // <-- Na__AppPages__Navigation__: { page, previous }
    const Na__Annotations__MODEL_PAGE   = 'model';
    const Na__Annotations__LAYOUT_EVENT = 'na-layouteditor-mode-changed';      // <-- Na__LayoutEditor__ModeController__: { isActive, sheetId, view }
    // ------------------------------------------------------------

    // MODULE VARIABLES | Where the System Stands on This Page
    // ------------------------------------------------------------
    const Na__Annotations__State = {
        armed        : false,
        active       : false,                                                  // <-- The menu is up
        started      : false,                                                  // <-- The layers have been made and hold what is placed
        startPromise : null,
        raw          : null,                                                   // <-- The record's own object
        context      : null,
        sceneHidden  : false,                                                  // <-- The scene on show is one shown clean
        stamp        : ''                                                      // <-- What the volumes on the page add up to, or nothing with none
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Door
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is Anything Placed in This Object?
    // ------------------------------------------------------------
    function Na__Annotations__HasSomething(sceneData) {
        if (!sceneData) return false;
        const notes   = sceneData.Annotations__SceneData__Notes;
        const volumes = sceneData.Annotations__SceneData__Volumes;
        return (Array.isArray(notes) && notes.length > 0) || (Array.isArray(volumes) && volumes.length > 0);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What a Client May See of This Object (TrueVision)
    // ------------------------------------------------------------
    // ValeVision's server leaves out of a client link's copy every note and volume not ticked for
    // clients. TrueVision has no server, so a reader's record still holds them: this counts only
    // those ticked, or a project with nothing but notes for the author would give a client an
    // empty Annotations row. The same rule as Na__AnnData__ForViewer.
    // ------------------------------------------------------------
    function Na__Annotations__ForReader(sceneData) {
        if (!sceneData) return null;
        const ticked = (list, key) => (Array.isArray(list) ? list.filter((item) => item && item[key] !== false) : []);
        return {
            Annotations__SceneData__Notes   : ticked(sceneData.Annotations__SceneData__Notes, 'Annotations__Note__ClientVisible'),
            Annotations__SceneData__Volumes : ticked(sceneData.Annotations__SceneData__Volumes, 'Annotations__Volume__ClientVisible')
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does the Scene on Show (or the One Named) Go Without Them?
    // ------------------------------------------------------------
    // Through the namespace import: an older cached scene data without the answer says no.
    // ------------------------------------------------------------
    function Na__Annotations__SceneHides(sceneId) {
        const ask = Na__Annotations__Scenes.Na__PresentationMode__ProjectJson__SceneHidesAnnotations;
        return typeof ask === 'function' ? ask(sceneId) : false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Load the Rest, Draw What Is Placed and Put the Menu Up
    // ------------------------------------------------------------
    async function Na__Annotations__StartFrom(raw) {
        const data = await import('./02__Core__Data/Na__Annotations__SceneData__.js');
        const sceneData = data.Na__AnnData__Current() || await data.Na__AnnData__Open(raw);
        const menu = await import('./10__Ui__Panels/Na__Annotations__MenuSection__.js');
        if (Na__Annotations__HasSomething(sceneData)) await Na__Annotations__EnsureStarted();
        Na__Annotations__State.active = true;
        menu.Na__AnnMenu__Show(Na__Annotations__State.context, menu.Na__AnnMenu__StartingState(sceneData));
        return sceneData;
    }
    // ------------------------------------------------------------


    // FUNCTION | Make the Layers and Draw What Is Placed, If That Has Not Been Done
    // ------------------------------------------------------------
    // Asked by the menu before it opens the panel. A panel needs the layers, even with nothing placed.
    // ------------------------------------------------------------
    function Na__Annotations__EnsureStarted() {
        const state = Na__Annotations__State;
        if (state.started) return Promise.resolve();
        if (!state.startPromise) {
            state.startPromise = (async () => {
                const data = await import('./02__Core__Data/Na__Annotations__SceneData__.js');
                const menu = await import('./10__Ui__Panels/Na__Annotations__MenuSection__.js');
                const runtime = await import('./03__System__SceneLayer/Na__Annotations__Runtime__.js');
                const sceneData = data.Na__AnnData__Current() || await data.Na__AnnData__Open(state.raw);
                state.sceneHidden = Na__Annotations__SceneHides(null);
                await runtime.Na__AnnRun__Start(state.context, sceneData, menu.Na__AnnMenu__StartingState(sceneData));
                state.started = true;
            })().finally(() => { state.startPromise = null; });
        }
        return state.startPromise;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Wait Until the Model Is Whole (TrueVision: Annotations Load Last)
    // ------------------------------------------------------------
    // As the plants and people (Adam, 15-Nov-2026, TrueVision v2.186.0: "They will be the last
    // things to be loaded"). A reader's model arrives in tiers; this resolves once every category
    // is in. The check and the listener sit in one synchronous step, so the event cannot slip
    // between them. Without Na__PhaseLib__IsLiveReady it resolves at once.
    // ------------------------------------------------------------
    function Na__Annotations__AfterModel() {
        return import('../26__System__ToggleModelElements/Na__ModelGroup__PhaseLibrary__.js')
            .catch(() => null)
            .then((library) => new Promise((resolve) => {
                if (!library || typeof library.Na__PhaseLib__IsLiveReady !== 'function') { resolve(); return; }   // <-- An app with no staged model load: start as before
                if (library.Na__PhaseLib__IsLiveReady()) { resolve(); return; }
                window.addEventListener(Na__Annotations__MODEL_COMPLETE_EVENT, () => resolve(), { once : true });
            }));
    }
    // ------------------------------------------------------------


    // HANDLER | The Loading Sequence Has Read the Record
    // ------------------------------------------------------------
    // Told for every project: raw is null with no key.
    // ------------------------------------------------------------
    async function Na__Annotations__OnDataLoaded(event) {
        const raw = event && event.detail ? event.detail.sceneData : null;
        Na__Annotations__State.raw = raw;
        if (raw && raw.Annotations__SceneData__Enabled === false) return;      // <-- An admin's switch in the record: as if it were not there
        await Na__Annotations__AfterModel();                                   // <-- TrueVision: nothing of this loads until the model is whole

        try {
            const gate = await import('../03__AppUtils/Na__AppUtils__DevGate__.js');
            if (!Na__Annotations__HasSomething(Na__Annotations__ForReader(raw)) && !gate.Na__DevGate__IsStaff()) return;   // <-- Nothing a client may see, and no way of adding any (TrueVision: counted here)
            if (gate.Na__DevGate__IsStaff()) {
                const data = await import('./02__Core__Data/Na__Annotations__SceneData__.js');
                const working = await data.Na__AnnData__Open(raw);
                if (!Na__Annotations__HasSomething(working) && !gate.Na__DevGate__CanCreateAssets()) return;   // <-- Staff on a phone only look
            }
            await Na__Annotations__StartFrom(raw);
        } catch (error) {
            console.warn('[TrueVision3D Annotations] Could not start, and the model is unaffected:', error && error.message);
        }
    }
    // ------------------------------------------------------------


    // HANDLER | A Saved Scene Is Being Applied, or the Scenes Were Saved
    // ------------------------------------------------------------
    // The scene on show may be one shown clean. A drawing's approach pose is nobody's saved scene.
    // ------------------------------------------------------------
    function Na__Annotations__OnSceneChanged(event) {
        const state  = Na__Annotations__State;
        const detail = (event && event.detail) || {};
        if (detail.isDrawingApproach === true) return;
        const applied = event && event.type === Na__Annotations__SCENE_APPLIED_EVENT ? detail.sceneId : null;
        const hidden  = Na__Annotations__SceneHides(applied);
        if (hidden === state.sceneHidden) return;
        state.sceneHidden = hidden;
        if (!state.started) return;
        import('./03__System__SceneLayer/Na__Annotations__Runtime__.js')
            .then((runtime) => runtime.Na__AnnRun__Refresh())
            .catch((error) => console.warn('[TrueVision3D Annotations] The scene\'s own setting was not applied:', error && error.message));
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Scene on Show One That Goes Without the Annotations?
    // ------------------------------------------------------------
    function Na__Annotations__IsSceneHidden() {
        return Na__Annotations__State.sceneHidden;
    }
    // ------------------------------------------------------------


    // HANDLER | A Drawing Is Being Made: Save Unsaved Annotations First
    // ------------------------------------------------------------
    // As people, plants and furnishings (Adam, 11-Nov-2026: "to stop people losing their entorage
    // and vegetation when they make drawings"). Nothing unsaved costs one test.
    // ------------------------------------------------------------
    async function Na__Annotations__SaveForDrawing(event) {
        const detail = (event && event.detail) || {};
        const drawing = event.type === Na__Annotations__LAYOUT_EVENT ? detail.isActive === true : (detail.page && detail.page !== Na__Annotations__MODEL_PAGE);
        if (!drawing || !Na__Annotations__State.active) return;
        try {
            const data = await import('./02__Core__Data/Na__Annotations__SceneData__.js');
            if (!data.Na__AnnData__IsDirty()) return;
            const shell = await import('./10__Ui__Panels/Na__Annotations__PanelShell__.js');
            await shell.Na__AnnShell__Save();
        } catch (error) {
            console.warn('[TrueVision3D Annotations] Not saved before the drawing opened:', error && error.message);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Arm the Door
    // ------------------------------------------------------------
    // Called once from index.html, before any project event can fire.
    // ------------------------------------------------------------
    function Na__Annotations__Initialize(context) {
        if (Na__Annotations__State.armed) return;
        Na__Annotations__State.armed   = true;
        Na__Annotations__State.context = context || null;
        window.addEventListener(Na__Annotations__LOADED_EVENT, Na__Annotations__OnDataLoaded, { once : true });
        window.addEventListener(Na__Annotations__PAGE_EVENT, Na__Annotations__SaveForDrawing);
        window.addEventListener(Na__Annotations__LAYOUT_EVENT, Na__Annotations__SaveForDrawing);
        window.addEventListener(Na__Annotations__SCENE_APPLIED_EVENT, Na__Annotations__OnSceneChanged);
        Na__Annotations__SCENES_EVENTS.forEach((name) => window.addEventListener(name, Na__Annotations__OnSceneChanged));
    }
    // ------------------------------------------------------------


    // FUNCTION | What the Volumes on the Page Add Up To
    // ------------------------------------------------------------
    // A sheet keeps a picture of a 3D view until the model changes, and volumes are in that picture.
    // Empty with none, so a project without them has exactly the fingerprint it always had.
    // ------------------------------------------------------------
    function Na__Annotations__GetContentStamp() {
        return Na__Annotations__State.stamp;
    }
    function Na__Annotations__SetContentStamp(stamp) {
        const next = stamp || '';
        if (next === Na__Annotations__State.stamp) return;
        Na__Annotations__State.stamp = next;
        window.dispatchEvent(new CustomEvent(Na__Annotations__CHANGED_EVENT, { detail : { system : 'Annotations' } }));   // <-- TrueVision: an open sheet refills its frames
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Annotations System Running on This Page?
    // ------------------------------------------------------------
    function Na__Annotations__IsActive() {
        return Na__Annotations__State.active;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Door's API
    // ------------------------------------------------------------
    export {
        Na__Annotations__LOADED_EVENT,
        Na__Annotations__Initialize,
        Na__Annotations__IsActive,
        Na__Annotations__IsSceneHidden,
        Na__Annotations__EnsureStarted,
        Na__Annotations__GetContentStamp,
        Na__Annotations__SetContentStamp
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
