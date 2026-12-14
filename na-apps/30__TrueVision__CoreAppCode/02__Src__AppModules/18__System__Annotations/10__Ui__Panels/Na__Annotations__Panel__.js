// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE ANNOTATIONS PANEL
// =============================================================================
//
// FILE       : Na__Annotations__Panel__.js
// NAMESPACE  : Na__AnnPanel
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The staff's panel on the left: Notes, Modelling Tools, In This Project and
//              Changes, and everything that writes a note or a volume to the project
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - FOUR SECTIONS, one open at a time, as the Furnishings panel (the placed-assets hub).
//     Notes            add a note by clicking the point it is about, then its kind, title and
//                      words; drag a card on the model to move it; move its pin; delete it.
//     Modelling Tools  Draw Volume (three clicks) and Push/Pull, the volumes drawn, and for the
//                      one picked its name, sizes and style: edge colour, solid, dashed or dotted
//                      edges, edge width, face colour and how see-through the faces are.
//     In This Project  every note and volume, with who added it. "Only mine" narrows it.
//     Changes          who has added, changed or deleted what, and taking a change back.
//                      (Not in TrueVision, nor Only mine: PORT NOTE.)
// - P ARMS PUSH/PULL WHILE MODELLING TOOLS IS OPEN, and only then (Adam, 11-Dec-2026: "when the
//   modeling tools devmenmu section is open the p key on keyboard allows ytou to push pull faces").
//   P again puts it down.
// - ONE WAY IN FOR EVERY CHANGE: the undo step is taken first, the record written, the picture
//   brought into line and Save turned red. Typing and sliders take one undo step a run.
// - A NEW VOLUME TAKES THE STYLE LAST USED, so a second nib matches the first without a click.
// - WHO ADDED WHAT is the server's (the placed-assets ledger): shown, never written, here.
//
// INTEGRATION:
// - Opened by ./Na__Annotations__MenuSection__.js when its section unfolds.
// - Arms ../20__System__Tools/ and writes through ../02__Core__Data/Na__Annotations__SceneData__.js.
// - Na__AnnPanel__Status is for checks in the page (the truevision3d MCP's tv3d_eval).
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/10__Ui__Panels/Na__Annotations__Panel__.js 0.0.2 (ValeVision3D v2.99.36)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : diverged (one section fewer)
// - Divergences   : No Changes section: TrueVision keeps no list of who did what (one author, every
//                   save straight in), so it would only ever say that list could not be read. Its
//                   drawing code stays, unused, so a later port from ValeVision still lines up. Only
//                   mine is offered only with such a list: without one it would hide everything. The
//                   Clients see this tick says what TrueVision does with an unticked item. Push/Pull's
//                   key is the 3D Model tab file's TrueVision__ToolKeys__PushPull. Header and console prefix.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 0.0.2-tv.1 (TrueVision3D v2.190.21)
// - Ported from ValeVision 3D: three sections, Only mine only with a list of who did
//   what, and the client tick's words (PORT NOTE).
//
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - A Snap To row in Modelling Tools: Vertex, Edge and Face, each on or off (Adam, 11-Dec-2026:
//   "toggle all on and off independently within that drawing menu").
// - The runtime is told when the panel opens and shuts, so staff see every note and volume
//   while they work, whatever the scene on show says.
// - A list row follows its name or words as they are typed (Na__AnnPanel__RenameRow).
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Shell, the Data and the Runtime
    // ------------------------------------------------------------
    import {
        Na__AnnShell__REPLACED_EVENT,
        Na__AnnShell__El,
        Na__AnnShell__Button,
        Na__AnnShell__Save,
        Na__AnnShell__AfterReplaced,
        Na__AnnShell__MarkChanged,
        Na__AnnShell__IsOpen,
        Na__AnnShell__Close,
        Na__AnnShell__Open,
        Na__AnnShell__Toast,
        Na__AnnShell__BeforeChange,
        Na__AnnShell__Config,
        Na__AnnShell__Prepare
    } from './Na__Annotations__PanelShell__.js';
    import {
        Na__AnnData__K_NOTES,
        Na__AnnData__K_VOLUMES,
        Na__AnnData__SYSTEM,
        Na__AnnData__WORK_EVENT,
        Na__AnnData__NoteKinds,
        Na__AnnData__KindOf,
        Na__AnnData__TidyStyle,
        Na__AnnData__TidyPoint,
        Na__AnnData__NewNote,
        Na__AnnData__NewVolume,
        Na__AnnData__BoxOf,
        Na__AnnData__SetBox,
        Na__AnnData__FindNote,
        Na__AnnData__FindVolume,
        Na__AnnData__Work,
        Na__AnnData__IsOnServer,
        Na__AnnData__IsDirty,
        Na__AnnData__TakeAnswer
    } from '../02__Core__Data/Na__Annotations__SceneData__.js';
    import { Na__AnnBox__Size } from '../02__Core__Data/Na__Annotations__VolumeMaths__.js';
    import {
        Na__AnnRun__Sync,
        Na__AnnRun__SetNoteHost,
        Na__AnnRun__GetLayer,
        Na__AnnRun__GetNotes,
        Na__AnnRun__SetEditing,
        Na__AnnRun__GetSceneData
    } from '../03__System__SceneLayer/Na__Annotations__Runtime__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Tools
    // ------------------------------------------------------------
    import { Na__VegTools__Prepare, Na__VegTools__Repaint } from '../../24__System__Vegetation/20__System__Tools/Na__Vegetation__ToolHost__.js';
    import { Na__AnnSnap__Prepare, Na__AnnSnap__GetModes, Na__AnnSnap__SetMode } from '../20__System__Tools/Na__Annotations__SnapPick__.js';
    import { Na__AnnDims__Prepare, Na__AnnDims__Read } from '../20__System__Tools/Na__Annotations__DimensionLabels__.js';
    import { Na__AnnVolTool__Prepare, Na__AnnVolTool__Arm, Na__AnnVolTool__Disarm, Na__AnnVolTool__IsArmed, Na__AnnVolTool__Status } from '../20__System__Tools/Na__Annotations__VolumeTool__.js';
    import { Na__AnnPush__Prepare, Na__AnnPush__Arm, Na__AnnPush__Disarm, Na__AnnPush__IsArmed, Na__AnnPush__Status } from '../20__System__Tools/Na__Annotations__PushPullTool__.js';
    import { Na__AnnPoint__Prepare, Na__AnnPoint__ArmPin, Na__AnnPoint__DisarmPin, Na__AnnPoint__PinIsArmed, Na__AnnPoint__SetSelect } from '../20__System__Tools/Na__Annotations__PointTools__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Placed-Assets Family: the Hub, Who Did What and the (i)
    // ------------------------------------------------------------
    import {
        Na__SceneChanges__AddStyles,
        Na__SceneChanges__Icon,
        Na__SceneChanges__CountWaiting,
        Na__SceneChanges__WhoDid,
        Na__SceneChanges__OwnerLines,
        Na__SceneChanges__WhoLine,
        Na__SceneChanges__Draw
    } from '../../22__System__SceneAssets/Na__SceneAssets__ChangesPanel__.js';
    import { Na__SceneHub__Create } from '../../22__System__SceneAssets/Na__SceneAssets__Hub__.js';
    import { Na__SceneInfo__Tip } from '../../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js';
    import { Na__KeyScope__Is, Na__KeyScope__MODEL, Na__KeyScope__IsTypingTarget } from '../../03__AppUtils/Na__AppUtils__KeyScope__.js';
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__Matches } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Panel's Id, the Push/Pull Key and the Standing Help
    // ------------------------------------------------------------
    const Na__AnnPanel__PANEL_ID      = 'naAnnotationsHubPanel';               // <-- Na__AnnMenu__HUB_ID is the same words
    const Na__AnnPanel__PUSH_KEY      = 'TrueVision__ToolKeys__PushPull';      // <-- P, in Na__Hotkeys__3dModelTab__.json
    const Na__AnnPanel__HOW_NOTES     = 'Add Note, then click the point of the model the note is about. Write its words here. Drag a note on the model to move its card, and use Move Pin to point it somewhere else. Notes ticked for clients show on a client link.';
    const Na__AnnPanel__HOW_MODELLING = 'Draw Volume: click one corner of the base, click the opposite corner, then click the depth. Every click lands on the 5 mm world grid, or on what Snap To has ticked: a vertex (a corner of the model), an edge, or a face (exactly on it, and a pushed face stops level with a parallel one). Ctrl held always reaches for a vertex. Tab changes the base plane before the first click. Type a size in mm and press Enter at any step: 2400 then Enter, or 2400,1200,300. Push/Pull (P): click a face, move, click again, or type a distance. Escape steps back.';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Snap To Buttons
    // ------------------------------------------------------------
    const Na__AnnPanel__SNAP_BUTTONS = [
        { name : 'Vertex', title : 'Corners of the model and of other volumes. The dot turns green' },
        { name : 'Edge',   title : 'Edges of the model and of other volumes. The dot turns brown' },
        { name : 'Face',   title : 'Exactly on the face under the pointer; a pushed face stops level with a parallel face. The dot turns blue' }
    ];
    // ------------------------------------------------------------

    // MODULE VARIABLES | What the Panel Holds
    // ------------------------------------------------------------
    const Na__AnnPanel__State = {
        context   : null,
        hub       : null,
        opening   : null,
        tab       : '',
        listEl    : null,
        noteUid   : '',                                                        // <-- The note picked
        volumeUid : '',                                                        // <-- The volume picked
        onlyMine  : false,
        liveKey   : '',                                                        // <-- The run of typing or sliding that has its undo step
        nextStyle : null,                                                      // <-- What a new volume looks like: the style last used
        keyWired  : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Writing a Change
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Record's Two Lists
    // ------------------------------------------------------------
    function Na__AnnPanel__Notes() {
        return Na__AnnRun__GetSceneData()[Na__AnnData__K_NOTES];
    }
    function Na__AnnPanel__Volumes() {
        return Na__AnnRun__GetSceneData()[Na__AnnData__K_VOLUMES];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Change: Its Undo Step, the Record, the Picture, Save Turned Red
    // ------------------------------------------------------------
    function Na__AnnPanel__Change(label, apply) {
        Na__AnnPanel__State.liveKey = '';
        Na__AnnShell__BeforeChange(label);
        apply();
        Na__AnnRun__Sync();
        Na__AnnShell__MarkChanged();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Run of Typing or Sliding: One Undo Step for the Whole Run
    // ------------------------------------------------------------
    function Na__AnnPanel__Live(key, label, apply) {
        const state = Na__AnnPanel__State;
        if (state.liveKey !== key) {
            Na__AnnShell__BeforeChange(label);
            state.liveKey = key;
        }
        apply();
        Na__AnnRun__Sync();
        Na__AnnShell__MarkChanged();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write a List Row's Name Again While Its Field Is Typed In
    // ------------------------------------------------------------
    // The list is not drawn again mid-word: that would take the focus from the field.
    // ------------------------------------------------------------
    function Na__AnnPanel__RenameRow(uid, words) {
        const list = Na__AnnPanel__State.listEl;
        const name = list ? list.querySelector('.na-scene-list-row[data-uid="' + uid + '"] .na-ann-row-name') : null;
        if (name && name.lastChild && name.lastChild.nodeType === 3) name.lastChild.nodeValue = words;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Draw the Open Section Again
    // ------------------------------------------------------------
    function Na__AnnPanel__Redraw() {
        const state = Na__AnnPanel__State;
        if (!state.listEl) return;
        if (state.tab === 'notes') Na__AnnPanel__DrawNotes();
        if (state.tab === 'modelling') Na__AnnPanel__DrawModelling();
        if (state.tab === 'project') Na__AnnPanel__DrawProject();
        if (state.tab === 'changes') Na__AnnPanel__DrawChanges();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Who Added This, as Small Lines Under Its Editor
    // ------------------------------------------------------------
    function Na__AnnPanel__AppendOwner(holder, kind, uid) {
        const work = Na__AnnData__Work();
        const lines = Na__SceneChanges__OwnerLines(work.summary, kind + ':' + uid, work.me ? work.me.code : '', Na__AnnData__IsOnServer(kind, uid));
        lines.forEach((line) => holder.appendChild(Na__AnnShell__El('p', 'na-veg-panel__hint na-ann-owner', line)));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Labelled Row: Words on the Left, a Control on the Right
    // ------------------------------------------------------------
    function Na__AnnPanel__Row(label, control) {
        const row = Na__AnnShell__El('label', 'na-ann-field');
        row.appendChild(Na__AnnShell__El('span', 'na-ann-field__label', label));
        row.appendChild(control);
        return row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Clients See This Tick
    // ------------------------------------------------------------
    function Na__AnnPanel__ClientTick(checked, onChange) {
        const row = Na__AnnShell__El('label', 'na-veg-tick');
        const input = Na__AnnShell__El('input', 'na-veg-tick__input');
        input.type = 'checkbox';
        input.checked = checked;
        input.addEventListener('change', () => onChange(input.checked));
        row.appendChild(input);
        row.appendChild(Na__AnnShell__El('span', '', 'Clients see this'));
        row.title = 'Unticked, only you see it while authoring. A client is never shown it, but its words are in the project data';
        return row;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Notes
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Pick a Note, on the Model and in the Panel
    // ------------------------------------------------------------
    function Na__AnnPanel__SelectNote(uid) {
        const state = Na__AnnPanel__State;
        state.noteUid = uid && Na__AnnData__FindNote(Na__AnnRun__GetSceneData(), uid) ? uid : '';
        state.liveKey = '';
        const notes = Na__AnnRun__GetNotes();
        if (notes) notes.setSelected(state.noteUid);
        if (state.tab === 'notes') Na__AnnPanel__DrawNotes();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Add Note: the Next Click on the Model Pins It
    // ------------------------------------------------------------
    function Na__AnnPanel__AddNote() {
        if (Na__AnnPoint__PinIsArmed()) { Na__AnnPoint__DisarmPin(); return; }
        Na__AnnPoint__ArmPin('Click the point of the model the note is about', {
            onPinned : (pointMm) => {
                const sceneData = Na__AnnRun__GetSceneData();
                const config = Na__AnnShell__Config();
                let made = null;
                Na__AnnPanel__Change('Add note', () => {
                    made = Na__AnnData__NewNote(sceneData, config, { anchorMm : pointMm });
                    Na__AnnPanel__Notes().push(made);
                });
                Na__AnnPanel__SelectNote(made.Annotations__Note__Uid);
                const words = document.getElementById('naAnnotationsNoteText');
                if (words) words.focus();
            },
            onDisarmed : () => { if (Na__AnnPanel__State.tab === 'notes') Na__AnnPanel__DrawNotes(); }
        });
        Na__AnnPanel__DrawNotes();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Move Pin: the Next Click Is What the Picked Note Points at
    // ------------------------------------------------------------
    function Na__AnnPanel__MovePin(note) {
        Na__AnnPoint__ArmPin('Click the point this note should point at', {
            onPinned : (pointMm) => {
                Na__AnnPanel__Change('Move note pin', () => {
                    const was = note.Annotations__Note__AnchorMm;
                    const label = note.Annotations__Note__LabelMm;
                    const anchor = Na__AnnData__TidyPoint(pointMm);
                    note.Annotations__Note__LabelMm  = [label[0] + anchor[0] - was[0], label[1] + anchor[1] - was[1], label[2] + anchor[2] - was[2]];   // <-- The card keeps its place beside the pin
                    note.Annotations__Note__AnchorMm = anchor;
                });
            },
            onDisarmed : () => { if (Na__AnnPanel__State.tab === 'notes') Na__AnnPanel__DrawNotes(); }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Take a Note or a Volume Out
    // ------------------------------------------------------------
    function Na__AnnPanel__DeleteNote(uid) {
        Na__AnnPanel__Change('Delete note', () => {
            const notes = Na__AnnPanel__Notes();
            const at = notes.findIndex((note) => note.Annotations__Note__Uid === uid);
            if (at !== -1) notes.splice(at, 1);
        });
        Na__AnnPanel__SelectNote('');
        Na__AnnPanel__Redraw();
    }
    function Na__AnnPanel__DeleteVolume(uid) {
        Na__AnnPanel__Change('Delete volume', () => {
            const volumes = Na__AnnPanel__Volumes();
            const at = volumes.findIndex((volume) => volume.Annotations__Volume__Uid === uid);
            if (at !== -1) volumes.splice(at, 1);
        });
        Na__AnnPanel__SelectVolume('');
        Na__AnnPanel__Redraw();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What a Note Is Called in a List: Its Title, or Its First Words
    // ------------------------------------------------------------
    function Na__AnnPanel__NoteName(note) {
        const words = String(note.Annotations__Note__Title || note.Annotations__Note__Text || '').trim();
        if (!words) return 'Empty note';
        return words.length > 48 ? words.slice(0, 46) + '...' : words;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Picked Note's Editor
    // ------------------------------------------------------------
    function Na__AnnPanel__AppendNoteEditor(holder, note) {
        const config = Na__AnnShell__Config();
        const limits = config.Annotations__Notes__Config;
        const uid    = note.Annotations__Note__Uid;
        holder.appendChild(Na__AnnShell__El('div', 'na-veg-panel__section', 'Note ' + uid));

        const kind = Na__AnnShell__El('select', 'na-veg-field');
        Na__AnnData__NoteKinds(config).forEach((row) => {
            const option = Na__AnnShell__El('option', '', row.label);
            option.value = row.key;
            option.selected = row.key === note.Annotations__Note__Kind;
            kind.appendChild(option);
        });
        kind.addEventListener('change', () => {
            Na__AnnPanel__Change('Change note kind', () => { note.Annotations__Note__Kind = Na__AnnData__KindOf(config, kind.value).key; });
            Na__AnnPanel__DrawNotes();
        });
        holder.appendChild(Na__AnnPanel__Row('Kind', kind));

        const title = Na__AnnShell__El('input', 'na-veg-field');
        title.type = 'text';
        title.maxLength = limits.Annotations__Notes__MaxTitleLength;
        title.placeholder = 'Title (optional)';
        title.value = note.Annotations__Note__Title || '';
        title.addEventListener('input', () => Na__AnnPanel__Live('title:' + uid, 'Edit note', () => { note.Annotations__Note__Title = title.value; Na__AnnPanel__RenameRow(uid, Na__AnnPanel__NoteName(note)); }));
        title.addEventListener('blur', () => { Na__AnnPanel__State.liveKey = ''; });
        holder.appendChild(Na__AnnPanel__Row('Title', title));

        const words = Na__AnnShell__El('textarea', 'na-veg-field na-ann-words');
        words.id = 'naAnnotationsNoteText';
        words.rows = 5;
        words.maxLength = limits.Annotations__Notes__MaxTextLength;
        words.placeholder = 'What the note says';
        words.value = note.Annotations__Note__Text || '';
        words.addEventListener('input', () => Na__AnnPanel__Live('text:' + uid, 'Edit note', () => { note.Annotations__Note__Text = words.value; Na__AnnPanel__RenameRow(uid, Na__AnnPanel__NoteName(note)); }));
        words.addEventListener('blur', () => { Na__AnnPanel__State.liveKey = ''; });
        holder.appendChild(words);

        holder.appendChild(Na__AnnPanel__ClientTick(note.Annotations__Note__ClientVisible !== false, (checked) => {
            Na__AnnPanel__Change('Change who sees a note', () => { note.Annotations__Note__ClientVisible = checked; });
        }));

        const actions = Na__AnnShell__El('div', 'na-veg-row');
        actions.style.flexWrap = 'wrap';
        actions.appendChild(Na__AnnShell__Button('Move Pin', '', () => Na__AnnPanel__MovePin(note), 'Then click the point of the model the note should point at'));
        actions.appendChild(Na__AnnShell__Button('Delete', 'na-veg-btn--danger', () => Na__AnnPanel__DeleteNote(uid)));
        holder.appendChild(actions);
        Na__AnnPanel__AppendOwner(holder, 'note', uid);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Notes Section
    // ------------------------------------------------------------
    function Na__AnnPanel__DrawNotes() {
        const state  = Na__AnnPanel__State;
        const holder = state.listEl;
        if (!holder || state.tab !== 'notes') return;
        const keepFocus = document.activeElement && holder.contains(document.activeElement) ? document.activeElement.id : '';
        holder.textContent = '';
        const config = Na__AnnShell__Config();
        const work   = Na__AnnData__Work();
        const myCode = work.me ? work.me.code : '';

        const top = Na__AnnShell__El('div', 'na-veg-row na-scene-info-row');
        const add = Na__AnnShell__Button(Na__AnnPoint__PinIsArmed() ? 'Click the Model...' : 'Add Note', 'na-veg-btn--strong', Na__AnnPanel__AddNote, 'Then click the point of the model the note is about');
        add.id = 'naAnnotationsAddNote';
        top.appendChild(add);
        top.appendChild(Na__SceneInfo__Tip(Na__AnnPanel__HOW_NOTES, 'How to add notes'));
        holder.appendChild(top);

        const notes = Na__AnnPanel__Notes();
        if (notes.length === 0) {
            holder.appendChild(Na__AnnShell__El('p', 'na-veg-panel__hint', 'No notes yet.'));
        } else {
            holder.appendChild(Na__AnnShell__El('div', 'na-veg-panel__section', 'Notes'));
            notes.forEach((note) => {
                const uid  = note.Annotations__Note__Uid;
                const kind = Na__AnnData__KindOf(config, note.Annotations__Note__Kind);
                const who  = Na__SceneChanges__WhoDid(work.summary, 'note:' + uid, myCode);
                const isSelected = state.noteUid === uid;
                const row = Na__AnnShell__El('button', 'na-veg-list-row na-scene-list-row' + (isSelected ? ' na-veg-list-row--selected' : ''));
                row.type = 'button';
                row.dataset.uid = uid;
                const name = Na__AnnShell__El('span', 'na-ann-row-name');
                const chip = Na__AnnShell__El('i', 'na-ann-kind-chip');
                chip.style.background = kind.colour;
                name.appendChild(chip);
                name.appendChild(document.createTextNode(Na__AnnPanel__NoteName(note)));
                row.appendChild(name);
                row.appendChild(Na__AnnShell__El('span', 'na-veg-list-row__meta', kind.label + (note.Annotations__Note__ClientVisible === false ? ', staff only' : '')));
                if (who.name || who.waiting) row.appendChild(Na__SceneChanges__WhoLine(who));
                row.addEventListener('click', () => Na__AnnPanel__SelectNote(isSelected ? '' : uid));
                holder.appendChild(row);
            });
        }
        const picked = Na__AnnData__FindNote(Na__AnnRun__GetSceneData(), state.noteUid);
        if (picked) Na__AnnPanel__AppendNoteEditor(holder, picked);
        if (keepFocus) {
            const again = document.getElementById(keepFocus);
            if (again) again.focus();
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Modelling Tools
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Pick a Volume, in the Panel and on the Model
    // ------------------------------------------------------------
    function Na__AnnPanel__SelectVolume(uid) {
        const state = Na__AnnPanel__State;
        const volume = uid ? Na__AnnData__FindVolume(Na__AnnRun__GetSceneData(), uid) : null;
        state.volumeUid = volume ? uid : '';
        state.liveKey = '';
        if (volume) state.nextStyle = Na__AnnData__TidyStyle(volume.Annotations__Volume__Style, Na__AnnShell__Config());
        if (state.tab === 'modelling') Na__AnnPanel__DrawModelling();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Picked Volume as the Select Tool Wants It: { uid, box }, or Null
    // ------------------------------------------------------------
    function Na__AnnPanel__PickedVolume() {
        const volume = Na__AnnData__FindVolume(Na__AnnRun__GetSceneData(), Na__AnnPanel__State.volumeUid);
        return volume ? { uid : volume.Annotations__Volume__Uid, box : Na__AnnData__BoxOf(volume) } : null;
    }
    // ------------------------------------------------------------


    // HANDLER | The Draw Volume Tool Has Finished a Box
    // ------------------------------------------------------------
    function Na__AnnPanel__OnVolumePlaced(box) {
        const state = Na__AnnPanel__State;
        const sceneData = Na__AnnRun__GetSceneData();
        const config = Na__AnnShell__Config();
        let made = null;
        Na__AnnPanel__Change('Draw volume', () => {
            made = Na__AnnData__NewVolume(sceneData, config, { minMm : box.min, maxMm : box.max, style : state.nextStyle });
            Na__AnnPanel__Volumes().push(made);
        });
        state.volumeUid = made.Annotations__Volume__Uid;
        if (state.tab === 'modelling') Na__AnnPanel__DrawModelling();
    }
    // ------------------------------------------------------------


    // HANDLER | Push/Pull Has Left a Face Somewhere New
    // ------------------------------------------------------------
    function Na__AnnPanel__OnPushed(uid, box) {
        const volume = Na__AnnData__FindVolume(Na__AnnRun__GetSceneData(), uid);
        if (!volume) return;
        Na__AnnPanel__Change('Push/Pull', () => Na__AnnData__SetBox(volume, box));
        Na__AnnPanel__State.volumeUid = uid;
        if (Na__AnnPanel__State.tab === 'modelling') Na__AnnPanel__DrawModelling();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Two Tool Buttons' Clicks, and P
    // ------------------------------------------------------------
    function Na__AnnPanel__ToggleDraw() {
        if (Na__AnnVolTool__IsArmed()) Na__AnnVolTool__Disarm();
        else Na__AnnVolTool__Arm();
        Na__AnnPanel__PaintTools();
    }
    function Na__AnnPanel__TogglePush() {
        if (Na__AnnPush__IsArmed()) Na__AnnPush__Disarm();
        else Na__AnnPush__Arm();
        Na__AnnPanel__PaintTools();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show Which Tool Is Up
    // ------------------------------------------------------------
    function Na__AnnPanel__PaintTools() {
        const draw = document.getElementById('naAnnotationsDrawVolume');
        const push = document.getElementById('naAnnotationsPushPull');
        if (draw) {
            draw.classList.toggle('na-veg-btn--strong', Na__AnnVolTool__IsArmed());
            draw.setAttribute('aria-pressed', Na__AnnVolTool__IsArmed() ? 'true' : 'false');
        }
        if (push) {
            push.classList.toggle('na-veg-btn--strong', Na__AnnPush__IsArmed());
            push.setAttribute('aria-pressed', Na__AnnPush__IsArmed() ? 'true' : 'false');
        }
    }
    // ------------------------------------------------------------


    // HANDLER | P, While Modelling Tools Is Open on the 3D Model Tab
    // ------------------------------------------------------------
    function Na__AnnPanel__OnKeyDown(event) {
        if (Na__AnnPanel__State.tab !== 'modelling' || event.defaultPrevented) return;
        if (!Na__KeyScope__Is(Na__KeyScope__MODEL) || Na__KeyScope__IsTypingTarget(event.target)) return;
        if (!Na__ModelKeys__Matches(event, Na__AnnPanel__PUSH_KEY)) return;
        event.preventDefault();
        event.stopPropagation();
        Na__AnnPanel__TogglePush();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Row of Colour Swatches, and a Box for Any Other Colour
    // ------------------------------------------------------------
    function Na__AnnPanel__Swatches(current, onPick) {
        const styles = Na__AnnShell__Config().Annotations__VolumeStyle__Config;
        const row = Na__AnnShell__El('div', 'na-ann-swatches');
        styles.Annotations__VolumeStyle__Swatches.forEach((colour) => {
            const swatch = Na__AnnShell__El('button', 'na-ann-swatch' + (colour.toLowerCase() === String(current).toLowerCase() ? ' na-ann-swatch--on' : ''));
            swatch.type = 'button';
            swatch.title = colour;
            swatch.style.background = colour;
            swatch.addEventListener('click', () => onPick(colour, false));
            row.appendChild(swatch);
        });
        const other = Na__AnnShell__El('input', 'na-ann-swatch na-ann-swatch--other');
        other.type = 'color';
        other.value = /^#[0-9a-f]{6}$/i.test(current) ? current : '#d9281c';
        other.title = 'Another colour';
        other.addEventListener('input', () => onPick(other.value, true));
        row.appendChild(other);
        return row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Slider with Its Number
    // ------------------------------------------------------------
    function Na__AnnPanel__Slider(label, value, min, max, unit, onInput) {
        const row = Na__AnnShell__El('label', 'na-veg-slider');
        const top = Na__AnnShell__El('div', 'na-veg-slider__top');
        top.appendChild(Na__AnnShell__El('span', 'na-veg-slider__label', label));
        const readout = Na__AnnShell__El('span', 'na-veg-slider__value', value + unit);
        top.appendChild(readout);
        row.appendChild(top);
        const input = Na__AnnShell__El('input', 'na-veg-slider__input');
        input.type = 'range';
        input.min = String(min);
        input.max = String(max);
        input.step = '1';
        input.value = String(value);
        input.addEventListener('input', () => {
            readout.textContent = input.value + unit;
            onInput(Number(input.value));
        });
        input.addEventListener('change', () => { Na__AnnPanel__State.liveKey = ''; });
        row.appendChild(input);
        return row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Change One Thing About the Picked Volume's Style
    // ------------------------------------------------------------
    // live: a run of sliding or of the colour box, which takes one undo step for the run.
    // ------------------------------------------------------------
    function Na__AnnPanel__SetStyle(volume, key, value, live) {
        const state = Na__AnnPanel__State;
        const config = Na__AnnShell__Config();
        const apply = () => {
            const style = Object.assign({}, volume.Annotations__Volume__Style);
            if (key) style[key] = value;
            else Object.assign(style, value);                                  // <-- A whole preset
            volume.Annotations__Volume__Style = Na__AnnData__TidyStyle(style, config);
            state.nextStyle = volume.Annotations__Volume__Style;
        };
        if (live) Na__AnnPanel__Live('style:' + key + ':' + volume.Annotations__Volume__Uid, 'Change volume style', apply);
        else {
            Na__AnnPanel__Change('Change volume style', apply);
            Na__AnnPanel__DrawModelling();
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Picked Volume's Editor: Name, Sizes, Style
    // ------------------------------------------------------------
    function Na__AnnPanel__AppendVolumeEditor(holder, volume) {
        const config = Na__AnnShell__Config();
        const styles = config.Annotations__VolumeStyle__Config;
        const tools  = config.Annotations__ModellingTools__Config;
        const uid    = volume.Annotations__Volume__Uid;
        const style  = Na__AnnData__TidyStyle(volume.Annotations__Volume__Style, config);
        holder.appendChild(Na__AnnShell__El('div', 'na-veg-panel__section', 'Volume ' + uid));

        const name = Na__AnnShell__El('input', 'na-veg-field');
        name.type = 'text';
        name.maxLength = 80;
        name.value = volume.Annotations__Volume__Name || '';
        name.addEventListener('input', () => Na__AnnPanel__Live('name:' + uid, 'Rename volume', () => { volume.Annotations__Volume__Name = name.value; Na__AnnPanel__RenameRow(uid, name.value || uid); }));
        name.addEventListener('blur', () => { Na__AnnPanel__State.liveKey = ''; Na__AnnPanel__DrawModelling(); });
        holder.appendChild(Na__AnnPanel__Row('Name', name));

        // SIZES | In mm, measured from the corner nearest the world's origin side, so a typed size moves the far face
        const size  = Na__AnnBox__Size(Na__AnnData__BoxOf(volume));
        const sizes = Na__AnnShell__El('div', 'na-ann-sizes');
        [['Width', 0], ['Height', 1], ['Depth', 2]].forEach(([label, axis]) => {
            const input = Na__AnnShell__El('input', 'na-veg-field na-veg-field--number');
            input.type = 'number';
            input.min = String(tools.Annotations__ModellingTools__MinSizeMm);
            input.step = String(tools.Annotations__ModellingTools__GridMm);
            input.value = String(size[axis]);
            input.title = label + ' in mm, along the world ' + ['left to right', 'up', 'front to back'][axis] + ' axis';
            input.addEventListener('change', () => {
                const wanted = Math.round(Number(input.value));
                if (!(wanted >= tools.Annotations__ModellingTools__MinSizeMm)) { Na__AnnPanel__DrawModelling(); return; }
                const box = Na__AnnData__BoxOf(volume);
                box.max[axis] = box.min[axis] + wanted;
                Na__AnnPanel__Change('Resize volume', () => Na__AnnData__SetBox(volume, box));
                Na__AnnPanel__DrawModelling();
                Na__VegTools__Repaint();
            });
            const cell = Na__AnnShell__El('label', 'na-ann-size');
            cell.appendChild(Na__AnnShell__El('span', 'na-ann-field__label', label));
            cell.appendChild(input);
            sizes.appendChild(cell);
        });
        holder.appendChild(sizes);

        // STYLE | Presets first, then each part of it
        holder.appendChild(Na__AnnShell__El('div', 'na-veg-panel__section', 'Style'));
        const presets = Na__AnnShell__El('div', 'na-veg-chips');
        styles.Annotations__VolumeStyle__Presets.forEach((preset) => {
            const chip = Na__AnnShell__El('button', 'na-veg-chip', preset.Preset__Label);
            chip.type = 'button';
            chip.addEventListener('click', () => Na__AnnPanel__SetStyle(volume, '', preset.Preset__Style, false));
            presets.appendChild(chip);
        });
        holder.appendChild(presets);

        holder.appendChild(Na__AnnShell__El('p', 'na-veg-panel__hint na-veg-panel__hint--strong', 'Edges'));
        holder.appendChild(Na__AnnPanel__Swatches(style.Annotations__Style__EdgeColour, (colour, live) => Na__AnnPanel__SetStyle(volume, 'Annotations__Style__EdgeColour', colour, live)));
        const lines = Na__AnnShell__El('div', 'na-veg-toggle');
        styles.Annotations__VolumeStyle__EdgeLines.forEach((line) => {
            const button = Na__AnnShell__El('button', 'na-veg-toggle__btn' + (line === style.Annotations__Style__EdgeLine ? ' na-veg-toggle__btn--active' : ''), line);
            button.type = 'button';
            button.addEventListener('click', () => Na__AnnPanel__SetStyle(volume, 'Annotations__Style__EdgeLine', line, false));
            lines.appendChild(button);
        });
        holder.appendChild(lines);
        holder.appendChild(Na__AnnPanel__Slider('Edge width', style.Annotations__Style__EdgeWidthPx, styles.Annotations__VolumeStyle__EdgeWidthMinPx, styles.Annotations__VolumeStyle__EdgeWidthMaxPx, ' px',
            (value) => Na__AnnPanel__SetStyle(volume, 'Annotations__Style__EdgeWidthPx', value, true)));

        holder.appendChild(Na__AnnShell__El('p', 'na-veg-panel__hint na-veg-panel__hint--strong', 'Faces'));
        holder.appendChild(Na__AnnPanel__Swatches(style.Annotations__Style__FaceColour, (colour, live) => Na__AnnPanel__SetStyle(volume, 'Annotations__Style__FaceColour', colour, live)));
        holder.appendChild(Na__AnnPanel__Slider('Face opacity', style.Annotations__Style__FaceOpacityPercent, 0, 100, '%',
            (value) => Na__AnnPanel__SetStyle(volume, 'Annotations__Style__FaceOpacityPercent', value, true)));

        holder.appendChild(Na__AnnPanel__ClientTick(volume.Annotations__Volume__ClientVisible !== false, (checked) => {
            Na__AnnPanel__Change('Change who sees a volume', () => { volume.Annotations__Volume__ClientVisible = checked; });
        }));

        const actions = Na__AnnShell__El('div', 'na-veg-row');
        actions.appendChild(Na__AnnShell__Button('Delete', 'na-veg-btn--danger', () => Na__AnnPanel__DeleteVolume(uid), 'Delete does the same'));
        holder.appendChild(actions);
        Na__AnnPanel__AppendOwner(holder, 'volume', uid);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Snap To Row: Vertex, Edge and Face, Each On or Off
    // ------------------------------------------------------------
    // Adam, 11-Dec-2026: "add different snap modes (vertex, edge, and face mode) and then the
    // ability to toggle all on and off independently within that drawing menu".
    // ------------------------------------------------------------
    function Na__AnnPanel__SnapRow() {
        const row = Na__AnnShell__El('div', 'na-veg-row na-scene-info-row na-ann-snap-row');
        row.appendChild(Na__AnnShell__El('span', 'na-ann-snap-row__label', 'Snap to'));
        const modes = Na__AnnSnap__GetModes();
        Na__AnnPanel__SNAP_BUTTONS.forEach((spec) => {
            const button = Na__AnnShell__Button(spec.name, modes[spec.name] ? 'na-veg-btn--strong' : '', () => {
                const now = Na__AnnSnap__SetMode(spec.name, !Na__AnnSnap__GetModes()[spec.name]);
                button.classList.toggle('na-veg-btn--strong', now[spec.name]);
                button.setAttribute('aria-pressed', now[spec.name] ? 'true' : 'false');
            }, spec.title);
            button.id = 'naAnnotationsSnap' + spec.name;
            button.setAttribute('aria-pressed', modes[spec.name] ? 'true' : 'false');
            row.appendChild(button);
        });
        return row;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Modelling Tools Section
    // ------------------------------------------------------------
    function Na__AnnPanel__DrawModelling() {
        const state  = Na__AnnPanel__State;
        const holder = state.listEl;
        if (!holder || state.tab !== 'modelling') return;
        holder.textContent = '';
        const work   = Na__AnnData__Work();
        const myCode = work.me ? work.me.code : '';

        const top = Na__AnnShell__El('div', 'na-veg-row na-scene-info-row');
        const draw = Na__AnnShell__Button('Draw Volume', '', Na__AnnPanel__ToggleDraw, 'Three clicks on the 5 mm world grid: corner, opposite corner, depth');
        draw.id = 'naAnnotationsDrawVolume';
        const push = Na__AnnShell__Button('Push/Pull (P)', '', Na__AnnPanel__TogglePush, 'Click a face of a volume, move, click again. P does the same');
        push.id = 'naAnnotationsPushPull';
        top.appendChild(draw);
        top.appendChild(push);
        top.appendChild(Na__SceneInfo__Tip(Na__AnnPanel__HOW_MODELLING, 'How to draw and push volumes'));
        holder.appendChild(top);
        holder.appendChild(Na__AnnPanel__SnapRow());
        Na__AnnPanel__PaintTools();

        const volumes = Na__AnnPanel__Volumes();
        if (volumes.length === 0) {
            holder.appendChild(Na__AnnShell__El('p', 'na-veg-panel__hint', 'No volumes yet.'));
        } else {
            holder.appendChild(Na__AnnShell__El('div', 'na-veg-panel__section', 'Volumes'));
            volumes.forEach((volume) => {
                const uid  = volume.Annotations__Volume__Uid;
                const size = Na__AnnBox__Size(Na__AnnData__BoxOf(volume));
                const who  = Na__SceneChanges__WhoDid(work.summary, 'volume:' + uid, myCode);
                const isSelected = state.volumeUid === uid;
                const row = Na__AnnShell__El('button', 'na-veg-list-row na-scene-list-row' + (isSelected ? ' na-veg-list-row--selected' : ''));
                row.type = 'button';
                row.dataset.uid = uid;
                row.appendChild(Na__AnnShell__El('span', 'na-ann-row-name', volume.Annotations__Volume__Name || uid));
                row.appendChild(Na__AnnShell__El('span', 'na-veg-list-row__meta', size[0] + ' x ' + size[1] + ' x ' + size[2] + ' mm'));
                if (who.name || who.waiting) row.appendChild(Na__SceneChanges__WhoLine(who));
                row.addEventListener('click', () => Na__AnnPanel__SelectVolume(isSelected ? '' : uid));
                holder.appendChild(row);
            });
        }
        const picked = Na__AnnData__FindVolume(Na__AnnRun__GetSceneData(), state.volumeUid);
        if (picked) Na__AnnPanel__AppendVolumeEditor(holder, picked);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | In This Project, and Changes
// -----------------------------------------------------------------------------

    // SUB FUNCTION | The In This Project Section
    // ------------------------------------------------------------
    function Na__AnnPanel__DrawProject() {
        const state  = Na__AnnPanel__State;
        const holder = state.listEl;
        if (!holder || state.tab !== 'project') return;
        holder.textContent = '';
        const config  = Na__AnnShell__Config();
        const work    = Na__AnnData__Work();
        const myCode  = work.me ? work.me.code : '';
        const notes   = Na__AnnPanel__Notes();
        const volumes = Na__AnnPanel__Volumes();

        if (notes.length + volumes.length === 0) {
            holder.appendChild(Na__AnnShell__El('p', 'na-veg-panel__hint', 'Nothing here yet. Open Notes or Modelling Tools above to add the first.'));
            return;
        }
        if (work.summary) {                                                    // <-- TrueVision: no list of who did what, so Only mine would hide everything (PORT NOTE)
            const mine = Na__AnnShell__El('label', 'na-scene-mine');
            const tick = Na__AnnShell__El('input', 'na-veg-tick__input');
            tick.type = 'checkbox';
            tick.id = 'naAnnotationsOnlyMine';
            tick.checked = state.onlyMine;
            tick.addEventListener('change', () => {
                state.onlyMine = tick.checked;
                Na__AnnPanel__DrawProject();
            });
            mine.appendChild(tick);
            mine.appendChild(Na__AnnShell__El('span', '', 'Only mine'));
            holder.appendChild(mine);
        }

        const list = (title, rows, kindWord, nameOf, metaOf, uidKey, go) => {
            const shown = rows.filter((row) => !state.onlyMine || Na__SceneChanges__WhoDid(work.summary, kindWord + ':' + row[uidKey], myCode).mine);
            if (shown.length === 0) return;
            holder.appendChild(Na__AnnShell__El('div', 'na-veg-panel__section', title));
            shown.forEach((item) => {
                const who = Na__SceneChanges__WhoDid(work.summary, kindWord + ':' + item[uidKey], myCode);
                const row = Na__AnnShell__El('button', 'na-veg-list-row na-scene-list-row');
                row.type = 'button';
                row.appendChild(Na__AnnShell__El('span', '', nameOf(item)));
                row.appendChild(Na__AnnShell__El('span', 'na-veg-list-row__meta', metaOf(item)));
                if (who.name || who.waiting) row.appendChild(Na__SceneChanges__WhoLine(who));
                row.addEventListener('click', () => go(item[uidKey]));
                holder.appendChild(row);
            });
        };
        list('Notes', notes, 'note', Na__AnnPanel__NoteName, (note) => Na__AnnData__KindOf(config, note.Annotations__Note__Kind).label, 'Annotations__Note__Uid', (uid) => Na__AnnPanel__GoTo('note', uid));
        list('Volumes', volumes, 'volume', (volume) => volume.Annotations__Volume__Name || volume.Annotations__Volume__Uid, (volume) => {
            const size = Na__AnnBox__Size(Na__AnnData__BoxOf(volume));
            return size[0] + ' x ' + size[1] + ' x ' + size[2] + ' mm';
        }, 'Annotations__Volume__Uid', (uid) => Na__AnnPanel__GoTo('volume', uid));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open the Section an Item Is Edited in, with It Picked
    // ------------------------------------------------------------
    async function Na__AnnPanel__GoTo(kind, uid) {
        const state = Na__AnnPanel__State;
        if (!state.hub) return;
        if (kind === 'note') {
            await state.hub.open('notes');
            Na__AnnPanel__SelectNote(uid);
        } else {
            await state.hub.open('modelling');
            Na__AnnPanel__SelectVolume(uid);
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Changes Section
    // ------------------------------------------------------------
    function Na__AnnPanel__DrawChanges() {
        const state = Na__AnnPanel__State;
        if (!state.listEl || state.tab !== 'changes') return;
        const work = Na__AnnData__Work();
        Na__SceneChanges__Draw(state.listEl, {
            system    : Na__AnnData__SYSTEM,
            summary   : work.summary,
            isAdmin   : work.isAdmin,
            nameOf    : (what) => {
                const words = String(what || '').trim();
                return words.length > 40 ? words.slice(0, 38) + '...' : words;
            },
            saveFirst : async () => (Na__AnnData__IsDirty() ? Na__AnnShell__Save() : true),
            onAnswer  : async (answer) => {
                state.noteUid = '';
                state.volumeUid = '';
                await Na__AnnData__TakeAnswer(answer);
                await Na__AnnShell__AfterReplaced();
            },
            onItem    : (item) => Na__AnnPanel__GoTo(String(item.Uid || '').charAt(0) === 'N' ? 'note' : 'volume', item.Uid),
            toast     : Na__AnnShell__Toast,
            redraw    : Na__AnnPanel__DrawChanges
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Changes Row Says How Many Are Waiting
    // ------------------------------------------------------------
    function Na__AnnPanel__PaintCount() {
        const hub = Na__AnnPanel__State.hub;
        if (!hub) return;
        const work = Na__AnnData__Work();
        hub.setCount('changes', Na__SceneChanges__CountWaiting(work.summary, work.isAdmin ? '' : (work.me && work.me.code)));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Panel
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Section That Is One Drawn List
    // ------------------------------------------------------------
    // Returns the section's mount: it draws into the body, and its unmount lets go of it.
    // ------------------------------------------------------------
    function Na__AnnPanel__ListSection(tab, draw, onMount, onUnmount) {
        return (body) => {
            const state = Na__AnnPanel__State;
            state.tab = tab;
            state.listEl = body;
            state.liveKey = '';
            if (onMount) onMount();
            draw();
            return () => {
                if (onUnmount) onUnmount();
                if (state.listEl === body) {
                    state.listEl = null;
                    state.tab = '';
                }
            };
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Sections (Three in TrueVision)
    // ------------------------------------------------------------
    function Na__AnnPanel__Sections() {
        return [
            {
                key   : 'notes',
                label : 'Notes',
                icon  : 'Annotations',
                title : 'General Notes and the rest: words pinned to a point of the model',
                mount : Na__AnnPanel__ListSection('notes', Na__AnnPanel__DrawNotes, null, () => Na__AnnPoint__DisarmPin())
            },
            {
                key   : 'modelling',
                label : 'Modelling Tools',
                icon  : 'ModellingTools',
                title : 'Draw volumes on the 5 mm world grid, push and pull their faces, and style them',
                mount : Na__AnnPanel__ListSection('modelling', Na__AnnPanel__DrawModelling,
                    () => Na__AnnPoint__SetSelect({
                        selected : Na__AnnPanel__PickedVolume,
                        onPicked : Na__AnnPanel__SelectVolume,
                        onDelete : Na__AnnPanel__DeleteVolume
                    }),
                    () => {
                        Na__AnnVolTool__Disarm();
                        Na__AnnPush__Disarm();
                        Na__AnnPoint__SetSelect(null);
                    })
            },
            {
                key   : 'project',
                label : 'In This Project',
                icon  : 'InThisProject',
                title : 'Every note and volume here',
                mount : Na__AnnPanel__ListSection('project', Na__AnnPanel__DrawProject)
            }
            // TRUEVISION | No Changes section: there is no list of who did what (PORT NOTE)
        ];
    }
    // ------------------------------------------------------------


    // HANDLER | The Object Was Replaced: an Undo, a Save's Merge or a Put Back
    // ------------------------------------------------------------
    function Na__AnnPanel__OnReplaced() {
        const state = Na__AnnPanel__State;
        const sceneData = Na__AnnRun__GetSceneData();
        if (state.noteUid && !Na__AnnData__FindNote(sceneData, state.noteUid)) state.noteUid = '';
        if (state.volumeUid && !Na__AnnData__FindVolume(sceneData, state.volumeUid)) state.volumeUid = '';
        state.liveKey = '';
        const notes = Na__AnnRun__GetNotes();
        if (notes) notes.setSelected(state.noteUid);
        Na__AnnPanel__Redraw();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HANDLER | Who Did What Has Changed
    // ------------------------------------------------------------
    function Na__AnnPanel__OnWorkChanged() {
        Na__AnnPanel__PaintCount();
        const active = document.activeElement;
        if (active && Na__AnnPanel__State.listEl && Na__AnnPanel__State.listEl.contains(active) && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;   // <-- Never under somebody's typing
        Na__AnnPanel__Redraw();
    }
    // ------------------------------------------------------------


    // HANDLER | The Panel Has Closed
    // ------------------------------------------------------------
    function Na__AnnPanel__OnClose() {
        Na__AnnRun__SetEditing(false);
        const state = Na__AnnPanel__State;
        if (state.hub) {
            const hub = state.hub;
            state.hub = null;
            hub.destroy();
        }
        Na__AnnPoint__DisarmPin();
        Na__AnnVolTool__Disarm();
        Na__AnnPush__Disarm();
        Na__AnnPoint__SetSelect(null);
        Na__AnnRun__SetNoteHost(null);
        const notes = Na__AnnRun__GetNotes();
        if (notes) notes.setSelected('');
        state.listEl = null;
        state.tab = '';
        window.removeEventListener(Na__AnnShell__REPLACED_EVENT, Na__AnnPanel__OnReplaced);
        window.removeEventListener(Na__AnnData__WORK_EVENT, Na__AnnPanel__OnWorkChanged);
        window.removeEventListener('keydown', Na__AnnPanel__OnKeyDown, true);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build It Now
    // ------------------------------------------------------------
    async function Na__AnnPanel__BuildNow(context, tab) {
        await Na__AnnShell__Prepare(context);
        const state  = Na__AnnPanel__State;
        const config = Na__AnnShell__Config();
        state.context = context;
        if (!state.nextStyle) state.nextStyle = Na__AnnData__TidyStyle(null, config);
        Na__SceneChanges__AddStyles();

        // THE TOOLS | On the plants' tool host, told where the volumes are
        await Na__VegTools__Prepare(context);
        Na__AnnSnap__Prepare(context, config, () => {
            const layer = Na__AnnRun__GetLayer();
            return layer ? layer.boxes() : [];
        });
        Na__AnnDims__Prepare(context);
        Na__AnnPoint__Prepare(config);
        Na__AnnVolTool__Prepare(config, {
            onPlaced   : Na__AnnPanel__OnVolumePlaced,
            onStop     : () => Na__AnnVolTool__Disarm(),
            onDisarmed : Na__AnnPanel__PaintTools
        });
        Na__AnnPush__Prepare(config, {
            preview    : (uid, box) => { const layer = Na__AnnRun__GetLayer(); if (layer) layer.previewBox(uid, box); },
            onPushed   : Na__AnnPanel__OnPushed,
            onPicked   : (uid) => { if (uid !== Na__AnnPanel__State.volumeUid) Na__AnnPanel__SelectVolume(uid); },
            onStop     : () => Na__AnnPush__Disarm(),
            onDisarmed : Na__AnnPanel__PaintTools
        });

        Na__AnnRun__SetEditing(true);                                          // <-- Everything shows while staff work, whatever the scene on show says
        const panel = Na__AnnShell__Open({
            id      : Na__AnnPanel__PANEL_ID,
            title   : 'Annotations',
            side    : 'left',
            hub     : true,
            icon    : Na__SceneChanges__Icon('Annotations', 'na-scene-hub__title-icon'),
            onClose : Na__AnnPanel__OnClose
        });
        state.hub = Na__SceneHub__Create(panel.body, {
            sections : Na__AnnPanel__Sections(),
            onOpened : (key) => { if (!key) state.tab = ''; }
        });
        state.listEl = null;

        // NOTES ON THE MODEL | A click picks one, a drag moves its card
        Na__AnnRun__SetNoteHost({
            onPick      : (uid) => Na__AnnPanel__GoTo('note', uid),
            onDragStart : () => { state.liveKey = ''; Na__AnnShell__BeforeChange('Move note'); },
            onDrag      : (uid, labelMm) => {
                const note = Na__AnnData__FindNote(Na__AnnRun__GetSceneData(), uid);
                if (!note) return;
                note.Annotations__Note__LabelMm = Na__AnnData__TidyPoint(labelMm);
                Na__AnnRun__GetNotes().refresh();                              // <-- The layer holds the record's own note: it only needs placing again
            },
            onDragEnd   : () => Na__AnnShell__MarkChanged()
        });

        window.addEventListener(Na__AnnShell__REPLACED_EVENT, Na__AnnPanel__OnReplaced);
        window.addEventListener(Na__AnnData__WORK_EVENT, Na__AnnPanel__OnWorkChanged);
        window.addEventListener('keydown', Na__AnnPanel__OnKeyDown, true);     // <-- Capture: before the 3D tab's own keys
        Na__AnnPanel__PaintCount();
        await state.hub.open(tab || 'notes');
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Panel, If It Is Not Open
    // ------------------------------------------------------------
    // A second ask while the first is still loading waits for it: one panel, one set of sections.
    // ------------------------------------------------------------
    async function Na__AnnPanel__Open(context, tab) {
        const state = Na__AnnPanel__State;
        if (!Na__AnnShell__IsOpen(Na__AnnPanel__PANEL_ID)) {
            if (!state.opening) state.opening = Na__AnnPanel__BuildNow(context, tab).finally(() => { state.opening = null; });
            await state.opening;
        } else if (tab && state.hub) {
            await state.hub.open(tab);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Close the Panel, If It Is Open
    // ------------------------------------------------------------
    function Na__AnnPanel__Close() {
        Na__AnnShell__Close(Na__AnnPanel__PANEL_ID);
    }
    // ------------------------------------------------------------


    // FUNCTION | Where the Panel and Its Tools Stand, for a Check
    // ------------------------------------------------------------
    function Na__AnnPanel__Status() {
        const state = Na__AnnPanel__State;
        return {
            open      : Na__AnnShell__IsOpen(Na__AnnPanel__PANEL_ID),
            tab       : state.tab,
            noteUid   : state.noteUid,
            volumeUid : state.volumeUid,
            dirty     : Na__AnnData__IsDirty(),
            draw      : Na__AnnVolTool__Status(),
            push      : Na__AnnPush__Status(),
            pin       : Na__AnnPoint__PinIsArmed(),
            dims      : Na__AnnDims__Read()
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Annotations Panel API
    // ------------------------------------------------------------
    export {
        Na__AnnPanel__PANEL_ID,
        Na__AnnPanel__Open,
        Na__AnnPanel__Close,
        Na__AnnPanel__Status,
        Na__AnnPanel__SelectNote,
        Na__AnnPanel__SelectVolume
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
