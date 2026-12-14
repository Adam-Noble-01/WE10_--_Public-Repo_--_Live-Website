// =============================================================================
// TRUEVISION3D - ANNOTATIONS - PANEL SHELL
// =============================================================================
//
// FILE       : Na__Annotations__PanelShell__.js
// NAMESPACE  : Na__AnnShell
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The Annotations panel's frame: Save, Undo and Redo, one panel a side, and the
//              question before leaving with unsaved work
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - FURNISHINGS' PANELS (Na__Furnishings__PanelShell__.js), with the plants' classes, so the four
//   systems read as one family. Staff's only: nothing here loads for a client.
// - SAVE IS A BUTTON: red when changed, syncing, green. Every panel shows the same state.
// - CLOSING WITH UNSAVED CHANGES ASKS FIRST, with the browser's own question.
// - ONE PANEL A SIDE, WHOEVER OPENED IT. Every system's shell says when it opens a panel, so
//   plants', people's, furniture's and annotations' panels never sit on top of each other.
//
// INTEGRATION:
// - Styles: the plants' stylesheet, for the shared classes, added to the page on first use.
//   This system's own (./Na__Annotations__Styles__.css) is added by the runtime, because a client
//   needs the note cards too.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/10__Ui__Panels/Na__Annotations__PanelShell__.js 0.0.1 (ValeVision3D v2.99.35)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical in behaviour (header, console prefix and the Save button's words apart)
// - Divergences   : The Save button says what TrueVision does: into the project, R2 first. TrueVision
//                   keeps no name or time on a note or volume.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 0.0.1-tv.1 (TrueVision3D v2.190.21)
// - Ported from ValeVision 3D: the Save button's words (PORT NOTE).
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build, after Na__Furnishings__PanelShell__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Annotations' Data and Keyboard Scope
    // ------------------------------------------------------------
    import {
        Na__AnnData__DIRTY_EVENT,
        Na__AnnData__IsDirty,
        Na__AnnData__SetDirty,
        Na__AnnData__Save,
        Na__AnnData__LoadConfig
    } from '../02__Core__Data/Na__Annotations__SceneData__.js';
    import {
        Na__AnnHist__EVENT,
        Na__AnnHist__Reset,
        Na__AnnHist__Push,
        Na__AnnHist__Undo,
        Na__AnnHist__Redo,
        Na__AnnHist__CanUndo,
        Na__AnnHist__CanRedo
    } from '../02__Core__Data/Na__Annotations__History__.js';
    import { Na__AnnRun__Sync, Na__AnnRun__GetSceneData } from '../03__System__SceneLayer/Na__Annotations__Runtime__.js';
    import { Na__KeyScope__Is, Na__KeyScope__MODEL, Na__KeyScope__IsTypingTarget } from '../../03__AppUtils/Na__AppUtils__KeyScope__.js';
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__TOOL, Na__ModelKeys__Matches } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Stylesheets, and How Long Saved Stays Green
    // ------------------------------------------------------------
    const Na__AnnShell__STYLE_URLS = [
        new URL('../../24__System__Vegetation/10__Ui__Panels/Na__Vegetation__Styles__Panels__.css', import.meta.url)
    ];
    const Na__AnnShell__SAVED_MS       = 2000;
    const Na__AnnShell__OPENING_EVENT  = 'na-asset-panel-opening';            // <-- Every system's shell says and hears this: one panel a side
    const Na__AnnShell__CLOSED_EVENT   = 'na-annotations-panel-closed';       // <-- detail { id, side }: the menu section folds when the panel on the left goes
    const Na__AnnShell__REPLACED_EVENT = 'na-annotations-object-replaced';    // <-- An undo, a save's merge or a put back: a panel reads the object again
    const Na__AnnShell__OWNER          = 'annotations';
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Open Panels and the Buttons Showing Save State
    // ------------------------------------------------------------
    const Na__AnnShell__State = {
        context     : null,
        config      : null,
        prepared    : false,
        sceneData   : null,                                                    // <-- The object the undo steps belong to
        panels      : new Map(),                                               // <-- id -> { root, side, onClose, parts }
        saveButtons : new Set(),
        undoButtons : new Set(),
        redoButtons : new Set(),
        saving      : false,
        savedUntil  : 0,
        savedTimer  : 0
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Elements
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Make an Element
    // ------------------------------------------------------------
    function Na__AnnShell__El(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make a Small Button
    // ------------------------------------------------------------
    function Na__AnnShell__Button(text, className, onClick, title) {
        const button = Na__AnnShell__El('button', 'na-veg-btn' + (className ? ' ' + className : ''), text);
        button.type = 'button';
        if (title) button.title = title;
        if (onClick) button.addEventListener('click', onClick);
        return button;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Saving
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Say What the Save Buttons Should Say
    // ------------------------------------------------------------
    function Na__AnnShell__PaintSave() {
        const state = Na__AnnShell__State;
        const dirty = Na__AnnData__IsDirty();
        const saved = !dirty && Date.now() < state.savedUntil;
        state.saveButtons.forEach((button) => {
            button.classList.toggle('na-veg-save--dirty', dirty && !state.saving);
            button.classList.toggle('na-veg-save--saving', state.saving);
            button.classList.toggle('na-veg-save--saved', saved && !state.saving);
            button.disabled = state.saving || (!dirty && !saved);
            button.textContent = state.saving ? 'Saving...' : (saved ? 'Saved' : 'Save Annotations');
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Save the Project's Annotations
    // ------------------------------------------------------------
    async function Na__AnnShell__Save() {
        const state = Na__AnnShell__State;
        if (state.saving) return false;
        state.saving = true;
        Na__AnnShell__PaintSave();
        const result = await Na__AnnData__Save();
        state.saving = false;
        const saved = !!(result && result.ok);
        if (saved) {
            state.savedUntil = Date.now() + Na__AnnShell__SAVED_MS;
            window.clearTimeout(state.savedTimer);
            state.savedTimer = window.setTimeout(Na__AnnShell__PaintSave, Na__AnnShell__SAVED_MS + 20);
            if (result.merged) await Na__AnnShell__AfterReplaced();
            const counts = result.counts || {};
            if (!result.approvedNow && (counts.added || counts.changed || counts.removed)) {
                Na__AnnShell__Toast('Saved. An admin will approve it before clients see it.', false);   // <-- Only with the API's NA_STAFF_SAVES_GO_STRAIGHT_IN off
            }
        } else {
            Na__AnnShell__Toast('Annotations not saved: ' + ((result && result.error) || 'the server did not answer') + '.', true);
        }
        Na__AnnShell__PaintSave();
        return saved;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Object Has Been Replaced from the Server: Bring Everything into Line
    // ------------------------------------------------------------
    // Somebody else's work came back with a save, or a put back has landed. The undo steps are of
    // something that is no longer so, and an undo would quietly undo somebody else.
    // ------------------------------------------------------------
    async function Na__AnnShell__AfterReplaced() {
        const state = Na__AnnShell__State;
        if (state.config) Na__AnnHist__Reset(Na__AnnRun__GetSceneData(), state.config.Annotations__ModellingTools__Config.Annotations__ModellingTools__UndoDepth);
        await Na__AnnRun__Sync();
        window.dispatchEvent(new CustomEvent(Na__AnnShell__REPLACED_EVENT));
    }
    // ------------------------------------------------------------


    // FUNCTION | A Save Annotations Button
    // ------------------------------------------------------------
    function Na__AnnShell__MakeSaveButton() {
        const button = Na__AnnShell__Button('Save Annotations', 'na-veg-save', Na__AnnShell__Save, 'Saves your notes and volumes into this project, R2 first, with Show Annotations as everyone will open it');
        Na__AnnShell__State.saveButtons.add(button);
        Na__AnnShell__PaintSave();
        return button;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Object Changed: Say So Everywhere
    // ------------------------------------------------------------
    function Na__AnnShell__MarkChanged() {
        Na__AnnData__SetDirty(true);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Undo and Redo
// -----------------------------------------------------------------------------

    // FUNCTION | One Step Back or Forward, and Bring the Picture into Line
    // ------------------------------------------------------------
    async function Na__AnnShell__StepHistory(forward) {
        const moved = forward ? Na__AnnHist__Redo() : Na__AnnHist__Undo();
        if (!moved) return false;
        Na__AnnShell__MarkChanged();
        await Na__AnnRun__Sync();
        window.dispatchEvent(new CustomEvent(Na__AnnShell__REPLACED_EVENT));
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Grey the Buttons When There Is Nothing to Do
    // ------------------------------------------------------------
    function Na__AnnShell__PaintHistory() {
        Na__AnnShell__State.undoButtons.forEach((button) => { button.disabled = !Na__AnnHist__CanUndo(); });
        Na__AnnShell__State.redoButtons.forEach((button) => { button.disabled = !Na__AnnHist__CanRedo(); });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Undo and Redo Keys, While a Panel Is Open on the 3D Model Tab
    // ------------------------------------------------------------
    function Na__AnnShell__OnKeyDown(event) {
        if (Na__AnnShell__State.panels.size === 0 || event.defaultPrevented) return;
        if (!Na__KeyScope__Is(Na__KeyScope__MODEL)) return;
        if (Na__KeyScope__IsTypingTarget(event.target)) return;
        const redo = Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Redo);                  // <-- The 3D Model tab file's Redo keys
        const undo = !redo && Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Undo);         // <-- and its Undo key
        if (!undo && !redo) return;
        event.preventDefault();
        event.stopPropagation();
        Na__AnnShell__StepHistory(redo);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Panel
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Panel on the Right Means Work on the Model: Shut Tools & Settings
    // ------------------------------------------------------------
    function Na__AnnShell__ShutToolsMenu() {
        const menu = document.getElementById('naToolsMenu');
        if (menu && menu.open) menu.open = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Panel Open?
    // ------------------------------------------------------------
    function Na__AnnShell__IsOpen(id) {
        return Na__AnnShell__State.panels.has(id);
    }
    // ------------------------------------------------------------


    // FUNCTION | Close a Panel
    // ------------------------------------------------------------
    function Na__AnnShell__Close(id) {
        const entry = Na__AnnShell__State.panels.get(id);
        if (!entry) return;
        Na__AnnShell__State.panels.delete(id);
        entry.root.querySelectorAll('.na-veg-save').forEach((button) => Na__AnnShell__State.saveButtons.delete(button));
        entry.root.querySelectorAll('.na-veg-undo').forEach((button) => Na__AnnShell__State.undoButtons.delete(button));
        entry.root.querySelectorAll('.na-veg-redo').forEach((button) => Na__AnnShell__State.redoButtons.delete(button));
        entry.root.remove();
        if (entry.onClose) entry.onClose();
        window.dispatchEvent(new CustomEvent(Na__AnnShell__CLOSED_EVENT, { detail : { id, side : entry.side } }));
    }
    // ------------------------------------------------------------


    // FUNCTION | Close Every Panel
    // ------------------------------------------------------------
    function Na__AnnShell__CloseAll() {
        Array.from(Na__AnnShell__State.panels.keys()).forEach(Na__AnnShell__Close);
    }
    // ------------------------------------------------------------


    // HANDLER | Another System Is Opening a Panel on a Side
    // ------------------------------------------------------------
    function Na__AnnShell__OnOtherOpening(event) {
        const detail = event.detail || {};
        if (detail.owner === Na__AnnShell__OWNER) return;
        Na__AnnShell__State.panels.forEach((entry, id) => {
            if (entry.side === detail.side) Na__AnnShell__Close(id);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Open a Panel
    // ------------------------------------------------------------
    // options: { id, title, side : 'left' | 'right', width, onClose, icon, hub }
    // Returns { root, head, body, foot }, or the open one's if it is already up.
    // ------------------------------------------------------------
    function Na__AnnShell__Open(options) {
        const state = Na__AnnShell__State;
        if (state.panels.has(options.id)) return state.panels.get(options.id).parts;

        // ONE PANEL A SIDE | They would sit on top of each other
        state.panels.forEach((entry, id) => {
            if (entry.side === options.side) Na__AnnShell__Close(id);
        });
        window.dispatchEvent(new CustomEvent(Na__AnnShell__OPENING_EVENT, { detail : { side : options.side, owner : Na__AnnShell__OWNER } }));

        const root = Na__AnnShell__El('aside', 'na-veg-panel na-veg-panel--' + options.side + (options.hub ? ' na-veg-panel--hub' : ''));
        root.id = options.id;
        if (options.width) root.style.width = options.width + 'px';

        const head  = Na__AnnShell__El('div', 'na-veg-panel__head');
        const title = Na__AnnShell__El('button', 'na-veg-panel__title');
        if (options.icon) title.appendChild(options.icon);
        title.appendChild(Na__AnnShell__El('span', '', options.title));
        title.type  = 'button';
        title.title = 'Fold this panel away';
        title.addEventListener('click', () => root.classList.toggle('na-veg-panel--folded'));
        head.appendChild(title);
        head.appendChild(Na__AnnShell__Button('Close', 'na-veg-btn--plain', () => Na__AnnShell__Close(options.id)));
        root.appendChild(head);

        const body = Na__AnnShell__El('div', 'na-veg-panel__scroll');
        root.appendChild(body);

        const foot = Na__AnnShell__El('div', 'na-veg-panel__foot');
        const undo = Na__AnnShell__Button('Undo', 'na-veg-undo', () => Na__AnnShell__StepHistory(false), 'Ctrl+Z');
        const redo = Na__AnnShell__Button('Redo', 'na-veg-redo', () => Na__AnnShell__StepHistory(true), 'Ctrl+Y');
        state.undoButtons.add(undo);
        state.redoButtons.add(redo);
        foot.appendChild(undo);
        foot.appendChild(redo);
        foot.appendChild(Na__AnnShell__MakeSaveButton());
        root.appendChild(foot);

        document.body.appendChild(root);
        const parts = { root, head, body, foot };
        state.panels.set(options.id, { root, side : options.side, onClose : options.onClose, parts });
        if (options.side === 'right') Na__AnnShell__ShutToolsMenu();            // <-- The left one came from the menu, which stays as it is
        Na__AnnShell__PaintHistory();
        return parts;
    }
    // ------------------------------------------------------------


    // FUNCTION | Say Something to Whoever Is Working
    // ------------------------------------------------------------
    function Na__AnnShell__Toast(message, isError) {
        const context = Na__AnnShell__State.context;
        if (context && typeof context.showToast === 'function') context.showToast(message, isError === true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Remember How Things Stand, Just Before a Change
    // ------------------------------------------------------------
    function Na__AnnShell__BeforeChange(label) {
        Na__AnnHist__Push(label);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Config, Once Prepared
    // ------------------------------------------------------------
    function Na__AnnShell__Config() {
        return Na__AnnShell__State.config;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Everything Ready, Once
    // ------------------------------------------------------------
    async function Na__AnnShell__Prepare(context) {
        const state = Na__AnnShell__State;
        state.context = context;
        if (!state.config) state.config = await Na__AnnData__LoadConfig();

        // A NEW OBJECT, A NEW HISTORY | The old steps belong to nothing
        const sceneData = Na__AnnRun__GetSceneData();
        if (state.prepared && sceneData !== state.sceneData) {
            state.sceneData = sceneData;
            Na__AnnHist__Reset(sceneData, state.config.Annotations__ModellingTools__Config.Annotations__ModellingTools__UndoDepth);
        }
        if (state.prepared) return;
        state.prepared  = true;
        state.sceneData = sceneData;

        Na__AnnShell__STYLE_URLS.forEach((url) => {
            if (document.querySelector('link[href="' + url.href + '"]')) return;
            const link = document.createElement('link');
            link.rel  = 'stylesheet';
            link.href = url.href;
            document.head.appendChild(link);
        });

        Na__AnnHist__Reset(sceneData, state.config.Annotations__ModellingTools__Config.Annotations__ModellingTools__UndoDepth);

        window.addEventListener(Na__AnnData__DIRTY_EVENT, Na__AnnShell__PaintSave);
        window.addEventListener(Na__AnnHist__EVENT, Na__AnnShell__PaintHistory);
        window.addEventListener(Na__AnnShell__OPENING_EVENT, Na__AnnShell__OnOtherOpening);
        window.addEventListener('keydown', Na__AnnShell__OnKeyDown, true);    // <-- Capture: before the 3D tab's own keys
        window.addEventListener('beforeunload', (event) => {
            if (!Na__AnnData__IsDirty()) return;
            event.preventDefault();
            event.returnValue = '';                                            // <-- The browser's own leave-site question
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Panel Shell API
    // ------------------------------------------------------------
    export {
        Na__AnnShell__OPENING_EVENT,
        Na__AnnShell__CLOSED_EVENT,
        Na__AnnShell__REPLACED_EVENT,
        Na__AnnShell__El,
        Na__AnnShell__Button,
        Na__AnnShell__MakeSaveButton,
        Na__AnnShell__Save,
        Na__AnnShell__AfterReplaced,
        Na__AnnShell__MarkChanged,
        Na__AnnShell__StepHistory,
        Na__AnnShell__IsOpen,
        Na__AnnShell__Close,
        Na__AnnShell__CloseAll,
        Na__AnnShell__Open,
        Na__AnnShell__Toast,
        Na__AnnShell__BeforeChange,
        Na__AnnShell__Config,
        Na__AnnShell__Prepare
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
