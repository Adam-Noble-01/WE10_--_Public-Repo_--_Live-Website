// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE RUNTIME
// =============================================================================
//
// FILE       : Na__Annotations__Runtime__.js
// NAMESPACE  : Na__AnnRun
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Make the two layers (volumes in the scene, notes over it), hand them what they
//              need of the app, and bring both into line with the project's object
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - FURNISHINGS' WAY (Na__Furnishings__Runtime__.js), with nothing to load: a volume is twelve
//   lines and twelve triangles made here, and a note is a card on the page.
// - WHAT THIS VIEWER IS SHOWN is chosen here, once, by Na__AnnData__ForViewer: staff see every
//   note and volume, and a client those ticked for clients.
// - ONE Sync FOR EVERYTHING. A tool, an undo, a save's merge and the panel all change the object
//   and call it; a volume whose corners and style are as they were is left alone.
//
// INTEGRATION:
// - Started by ../Na__Annotations__.js. context: { scene, camera, renderer, controls, modelRoot,
//   getPipeline, showToast }.
// - @delegate: ./Na__Annotations__SceneLayer__.js (the volumes)
// - @delegate: ./Na__Annotations__NoteLayer__.js (the notes)
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/03__System__SceneLayer/Na__Annotations__Runtime__.js 0.0.2 (ValeVision3D v2.99.36)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header and console prefix apart)
// - Divergences   : none in behaviour. Staff is the author (Na__DevGate__IsStaff).
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - On show is the tick AND the scene: Na__AnnRun__IsOnShow, Na__AnnRun__Refresh, and
//   Na__AnnRun__SetEditing for the open panel, which shows everything whatever the scene says.
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build, after Na__Furnishings__Runtime__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The App
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    import { Na__SceneHooks__Add } from '../../05__RenderPipeline/Na__RenderLoop__SceneRenderHooks__.js';
    import { Na__SectionClipping__GetClipList } from '../../05__RenderPipeline/Na__RenderEffect__SectionClipping__State.js';
    import { Na__DevGate__IsStaff } from '../../03__AppUtils/Na__AppUtils__DevGate__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | This System
    // ------------------------------------------------------------
    import { Na__AnnLayer__Create } from './Na__Annotations__SceneLayer__.js';
    import { Na__AnnNotes__Create } from './Na__Annotations__NoteLayer__.js';
    import {
        Na__AnnData__LoadConfig,
        Na__AnnData__ForViewer,
        Na__AnnData__BoxOf,
        Na__AnnData__TidyStyle,
        Na__AnnData__KindOf,
        Na__AnnData__Canon,
        Na__AnnData__Stamp
    } from '../02__Core__Data/Na__Annotations__SceneData__.js';
    import { Na__AnnBox__IsSolid } from '../02__Core__Data/Na__Annotations__VolumeMaths__.js';
    import { Na__Annotations__SetContentStamp, Na__Annotations__IsSceneHidden } from '../Na__Annotations__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Stylesheet Every Viewer Needs: the Note Cards
    // ------------------------------------------------------------
    const Na__AnnRun__STYLE_URL = new URL('../10__Ui__Panels/Na__Annotations__Styles__.css', import.meta.url);
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Layers and What They Draw
    // ------------------------------------------------------------
    const Na__AnnRun__State = {
        context   : null,
        config    : null,
        sceneData : null,
        layer     : null,                                                      // <-- The volumes
        notes     : null,                                                      // <-- The notes
        noteHost  : {},                                                        // <-- The panel's answers to a card picked or dragged
        shown     : true,                                                      // <-- The Show Annotations tick
        editing   : false                                                      // <-- The staff's panel is open: everything shows, whatever the scene says
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Link the Stylesheet, Once
    // ------------------------------------------------------------
    function Na__AnnRun__AddStyles() {
        if (document.querySelector('link[href="' + Na__AnnRun__STYLE_URL.href + '"]')) return;
        const link = document.createElement('link');
        link.rel  = 'stylesheet';
        link.href = Na__AnnRun__STYLE_URL.href;
        document.head.appendChild(link);
    }
    // ------------------------------------------------------------


    // FUNCTION | Start: Make the Layers, Then Draw What the Object Holds
    // ------------------------------------------------------------
    // starting: { shown } from the menu, or null for the object's own.
    // ------------------------------------------------------------
    async function Na__AnnRun__Start(context, sceneData, starting) {
        const state = Na__AnnRun__State;
        state.context   = context;
        state.sceneData = sceneData;
        state.config    = await Na__AnnData__LoadConfig();
        Na__AnnRun__AddStyles();

        if (!state.layer) {
            state.layer = Na__AnnLayer__Create({
                scene  : context.scene,
                config : state.config,
                host   : {
                    addRenderHook : (hook) => Na__SceneHooks__Add(context.scene, hook),
                    getClipList   : Na__SectionClipping__GetClipList,
                    requestFrame  : Na__RenderLoop__RequestRender
                }
            });
            state.layer.installRenderHook();
        }
        if (!state.notes) {
            state.notes = Na__AnnNotes__Create({
                context,
                config : state.config,
                kindOf : (key) => Na__AnnData__KindOf(state.config, key),
                host   : {
                    onPick      : (uid) => { if (state.noteHost.onPick) state.noteHost.onPick(uid); },
                    onDragStart : (uid) => { if (state.noteHost.onDragStart) state.noteHost.onDragStart(uid); },
                    onDrag      : (uid, labelMm) => { if (state.noteHost.onDrag) state.noteHost.onDrag(uid, labelMm); },
                    onDragEnd   : (uid) => { if (state.noteHost.onDragEnd) state.noteHost.onDragEnd(uid); }
                }
            });
        }

        Na__AnnRun__SetShown(starting ? starting.shown !== false : sceneData.Annotations__SceneData__ShowByDefault !== false);
        Na__AnnRun__Sync();
    }
    // ------------------------------------------------------------


    // FUNCTION | Redraw from the Object: After a Tool, an Undo, the Panel or a Save
    // ------------------------------------------------------------
    // Returns { notes, volumes, skipped }: how many of each are drawn, and the Uids of volumes too
    // thin or unsound to draw.
    // ------------------------------------------------------------
    function Na__AnnRun__Sync() {
        const state = Na__AnnRun__State;
        if (!state.layer || !state.sceneData) return { notes : 0, volumes : 0, skipped : [] };
        const seen    = Na__AnnData__ForViewer(state.sceneData, Na__DevGate__IsStaff());
        const skipped = [];
        const rows    = [];
        seen.volumes.forEach((volume) => {
            const box = Na__AnnData__BoxOf(volume);
            if (!Na__AnnBox__IsSolid(box, 1)) { skipped.push(volume.Annotations__Volume__Uid); return; }
            const style = Na__AnnData__TidyStyle(volume.Annotations__Volume__Style, state.config);
            rows.push({ uid : volume.Annotations__Volume__Uid, box, style, key : box.min + '|' + box.max + '|' + Na__AnnData__Canon(style) });
        });
        state.layer.sync(rows);
        state.notes.sync(seen.notes);
        Na__Annotations__SetContentStamp(Na__AnnRun__IsOnShow() ? Na__AnnData__Stamp(seen.volumes.filter((volume) => !skipped.includes(volume.Annotations__Volume__Uid))) : '');
        return { notes : seen.notes.length, volumes : rows.length, skipped };
    }
    // ------------------------------------------------------------


    // FUNCTION | Show or Hide Every Note and Volume
    // ------------------------------------------------------------
    function Na__AnnRun__SetShown(shown) {
        Na__AnnRun__State.shown = shown !== false;
        Na__AnnRun__Refresh();
    }
    // ------------------------------------------------------------


    // FUNCTION | Are They on the Screen Now?
    // ------------------------------------------------------------
    // The tick says yes, and the scene on show is not one shown clean (v2.99.36). A member of
    // staff with the panel open sees them whatever the scene says: they are there to work on them.
    // ------------------------------------------------------------
    function Na__AnnRun__IsOnShow() {
        const state = Na__AnnRun__State;
        return state.shown && (state.editing || !Na__Annotations__IsSceneHidden());
    }
    // ------------------------------------------------------------


    // FUNCTION | Bring the Layers into Line with the Tick, the Scene and the Panel
    // ------------------------------------------------------------
    function Na__AnnRun__Refresh() {
        const state  = Na__AnnRun__State;
        const onShow = Na__AnnRun__IsOnShow();
        if (state.layer) state.layer.setShown(onShow);
        if (state.notes) state.notes.setShown(onShow);
        if (state.sceneData && state.layer) {
            const seen = Na__AnnData__ForViewer(state.sceneData, Na__DevGate__IsStaff());
            Na__Annotations__SetContentStamp(onShow ? Na__AnnData__Stamp(seen.volumes) : '');
        }
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Say the Staff's Panel Is Open, or Shut
    // ------------------------------------------------------------
    function Na__AnnRun__SetEditing(isEditing) {
        Na__AnnRun__State.editing = isEditing === true;
        Na__AnnRun__Refresh();
    }
    // ------------------------------------------------------------


    // FUNCTION | Are They Shown?
    // ------------------------------------------------------------
    function Na__AnnRun__IsShown() {
        return Na__AnnRun__State.shown;
    }
    // ------------------------------------------------------------


    // FUNCTION | Say Who Answers a Note's Card Being Picked or Dragged (the Panel), or Nobody
    // ------------------------------------------------------------
    function Na__AnnRun__SetNoteHost(host) {
        Na__AnnRun__State.noteHost = host || {};
        if (Na__AnnRun__State.notes) Na__AnnRun__State.notes.setEditable(!!host);
    }
    // ------------------------------------------------------------


    // FUNCTION | Take Everything Off the Page (Switched Off)
    // ------------------------------------------------------------
    function Na__AnnRun__Stop() {
        const state = Na__AnnRun__State;
        if (state.layer) state.layer.sync([]);
        if (state.notes) state.notes.sync([]);
        Na__Annotations__SetContentStamp('');
    }
    // ------------------------------------------------------------


    // FUNCTION | The Layers, the Context, the Config and the Object, for the Tools, the Panel and Checks
    // ------------------------------------------------------------
    function Na__AnnRun__GetLayer() {
        return Na__AnnRun__State.layer;
    }
    function Na__AnnRun__GetNotes() {
        return Na__AnnRun__State.notes;
    }
    function Na__AnnRun__GetContext() {
        return Na__AnnRun__State.context;
    }
    function Na__AnnRun__GetConfig() {
        return Na__AnnRun__State.config;
    }
    function Na__AnnRun__GetSceneData() {
        return Na__AnnRun__State.sceneData;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Runtime API
    // ------------------------------------------------------------
    export {
        Na__AnnRun__Start,
        Na__AnnRun__Sync,
        Na__AnnRun__SetShown,
        Na__AnnRun__IsShown,
        Na__AnnRun__IsOnShow,
        Na__AnnRun__Refresh,
        Na__AnnRun__SetEditing,
        Na__AnnRun__SetNoteHost,
        Na__AnnRun__Stop,
        Na__AnnRun__GetLayer,
        Na__AnnRun__GetNotes,
        Na__AnnRun__GetContext,
        Na__AnnRun__GetConfig,
        Na__AnnRun__GetSceneData
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
