// =============================================================================
// TRUEVISION3D - LIVE COLLABORATION - TAKING A LIVE CHANGE IN
// =============================================================================
//
// FILE       : Na__LiveCollab__Apply__.js
// NAMESPACE  : Na__LiveApply
// MODULE     : System - Live Collaboration - Apply
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : When the feed says the project changed, read R2 and take the change into this
//              window: the drawings and the drawing notes live, everything else named on the
//              chip with a Reload button
// CREATED    : 14-Dec-2026
//
// DESCRIPTION:
// - ADAM, 14-Dec-2026: "Nothing has changed on the live drawing. It's really annoying when I
//   have agents working on stuff ... If I say to do something, update it in the live
//   version, and the live version should always win." And: "I have to go back to the
//   drawing, and then I can see now you haven't done the updates."
// - READ, THEN COMPARE. An event is only a trigger: R2 is read (a quarter of a second after
//   the last event, so a burst is one read) and each key is compared with the copy this
//   window last saw (Na__CfApi__GetSeen). Nothing is taken from the event itself.
// - THE DRAWINGS, LIVE. R2's drawings block is merged into this window's (the merge unit,
//   prefer 'mine') and loaded as a live adopt (Na__DrawData__Load with remote): sheets,
//   plans and elevations the agent changed appear at once; this window's unsaved edits stay
//   unsaved and in place; a sheet both changed waits for this window's save, where the live
//   copy wins and this window's is set aside. The zoom stays, the picked items stay when
//   the sheet on show was not changed, and the undo steps go only for the sheets the agent
//   changed (an undo there would put back what it saved).
// - NOT IN THE MIDDLE OF SOMETHING. A drag, a text field being typed in, a plan or elevation
//   row open in the Dev menu, or a save on its way: the change waits, checked again every
//   1.5 seconds and the moment the pointer lifts or the row closes.
// - THE DRAWING NOTES, LIVE. A changed TrueVision__DrawingNotes__.json is taken in by the
//   notes' own AdoptLive; unsynced notes are set aside behind Put mine back.
// - EVERYTHING ELSE (scenes, lighting, plants, people, sections) is named on the chip with
//   Reload: this round takes only the drawings and the notes in live. A save from this
//   window can no longer put any of them back (the R2 client's checked save).
//
// INTEGRATION:
// - Started by Na__LiveCollab__.js; events from Na__LiveCollab__Feed__.js.
// - @delegate: ./Na__LiveCollab__Merge__.js
// - @delegate: ./Na__LiveCollab__Chip__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 1.1.0 (TrueVision3D v2.190.28)
// - Presence shows what the agent is doing (its note) beside its name, from the time the
//   local server heard it; the local server now sends it for every agent's tool calls.
//
// 14-Dec-2026 - Version 1.0.0 (TrueVision3D v2.190.23)
// - Initial implementation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | R2, the Drawings, the Sheets and the Notes
    // ------------------------------------------------------------
    import {
        Na__CfApi__ReadProjectData,
        Na__CfApi__GetSeen,
        Na__CfApi__AdoptKey,
        Na__CfApi__Canon,
        Na__CfApi__GetR2OwnedKeys,
        Na__CfApi__MergeAndSaveKeys,
        Na__CfApi__DeleteProjectKeys
    } from '../80__CloudflareIntegration/Na__CloudflareIntegration__ApiClient__.js';
    import {
        Na__DrawData__BLOCK_KEY,
        Na__DrawData__SHEETS_KEY,
        Na__DrawData__FLOOR_PLANS_KEY,
        Na__DrawData__ELEVATIONS_KEY,
        Na__DrawData__GetBlock,
        Na__DrawData__GetProjectCode,
        Na__DrawData__IsLoaded,
        Na__DrawData__IsSaving,
        Na__DrawData__Load,
        Na__DrawData__Save
    } from '../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js';
    import { Na__DrawDraft__IsActive, Na__DrawDraft__CHANGED_EVENT } from '../40__System__DrawingViewCore/Na__DrawView__DraftGuard__.js';
    import { Na__LeModel__IsDirty } from '../51__System__LayoutEditor/07__Core__SheetData/Na__LayoutEditor__SheetModel__.js';
    import { Na__LeRec__NormaliseSheet } from '../51__System__LayoutEditor/07__Core__SheetData/Na__LayoutEditor__SheetRecords__.js';
    import { Na__FpData__NormalisePlan } from '../42__System__FloorPlanViews/Na__FloorPlan__ProjectJson__Data__.js';
    import { Na__ElevData__Normalise } from '../45__System__ElevationViews/Na__Elevation__ProjectJson__Data__.js';
    import { Na__SceneSync__StripDoc } from '../23__System__SceneSync/Na__SceneSync__Records__.js';
    import { Na__LeSpec__AdoptLive, Na__LeSpec__PutBackLive, Na__LeSpec__Sync } from '../51__System__LayoutEditor/50__Feature__Specification/Na__LayoutEditor__SpecData__.js';
    import { Na__LocalMirror__MergeKeys, Na__LocalMirror__DeleteKeys } from '../03__AppUtils/Na__AppUtils__LocalProjectMirror__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | This System's Own Units
    // ------------------------------------------------------------
    import { Na__LiveMerge__MergeBlock, Na__LiveMerge__ID_FIELDS } from './Na__LiveCollab__Merge__.js';
    import { Na__LiveChip__Touch, Na__LiveChip__Notice, Na__LiveChip__Remove } from './Na__LiveCollab__Chip__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Timings, Files and Words
    // ------------------------------------------------------------
    const Na__LiveApply__DEBOUNCE_MS  = 250;                                    // <-- A burst of events is one read of R2
    const Na__LiveApply__WAIT_MS      = 1500;                                   // <-- A change waiting for the window to be free is tried again this often
    const Na__LiveApply__NOTES_FILE   = 'TrueVision__DrawingNotes__.json';
    const Na__LiveApply__E            = 'LiveEvent__Envelope__';
    const Na__LiveApply__KEY_WORDS    = [                                       // <-- A key's first words, for people
        [ 'PresentationMode__', 'scenes' ],
        [ 'CrossSection__', 'sections' ],
        [ 'Vegetation__', 'plants' ],
        [ 'Entourage__', 'people' ],
        [ 'Annotations__', 'annotations' ],
        [ 'Furnishings__', 'furnishings' ],
        [ 'Lighting', 'lighting' ],
        [ 'SceneLighting', 'lighting' ],
        [ 'NorthDirection', 'north' ],
        [ 'Navmode__', 'navigation' ],
        [ 'Camera__', 'the opening view' ],
        [ 'OrbitHelperCube__', 'the orbit point' ],
        [ 'LayoutEditor__DrawingRegister', 'the drawing register' ],
        [ 'SceneSync__', 'SketchUp scenes' ],
        [ 'PointCloud__', 'point clouds' ]
    ];
    // ------------------------------------------------------------

    // MODULE STATE | One Read at a Time, and What Waits
    // ------------------------------------------------------------
    const Na__LiveApply__State = {
        ShowToast   : null,
        Timer       : 0,
        Running     : false,
        Again       : false,
        Actor       : null,                                                     // <-- Who the latest event named
        LastEtag    : null,                                                     // <-- R2's copy last taken in whole
        Waiting     : false,                                                    // <-- The drawings wait for the window to be free
        WaitTimer   : 0,
        PointerDown : false,
        Announced   : new Map(),                                                // <-- key -> the copy already named on a Reload notice
        Log         : []                                                        // <-- The last few things done, for checks and the MCP
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Who Did It, in Words: an Agent's Name, or "another window"
    // ------------------------------------------------------------
    function Na__LiveApply__Who(actor) {
        const text = String(actor || '');
        if (text.startsWith('agent:')) return text.slice(6);
        return 'another window';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Remember What Was Done (the last 20)
    // ------------------------------------------------------------
    function Na__LiveApply__Note(entry) {
        Na__LiveApply__State.Log.push(Object.assign({ iso : new Date().toISOString() }, entry));
        while (Na__LiveApply__State.Log.length > 20) Na__LiveApply__State.Log.shift();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Record's Label: "D02 Front Elevation", a Plan's or an Elevation's Name
    // ------------------------------------------------------------
    function Na__LiveApply__LabelOf(listKey, record) {
        if (!record || typeof record !== 'object') return null;
        if (listKey === Na__DrawData__SHEETS_KEY) {
            const fields = (record.Sheet__Fields && typeof record.Sheet__Fields === 'object') ? record.Sheet__Fields : {};
            return [ fields.Sheet__Fields__DrawingNumber, record.Sheet__Name ].filter(Boolean).join(' ') || record.Sheet__Id || null;
        }
        if (listKey === Na__DrawData__FLOOR_PLANS_KEY) return record.FloorPlan__Name || record.FloorPlan__Id || null;
        if (listKey === Na__DrawData__ELEVATIONS_KEY)  return record.Elevation__Name || record.Elevation__Id || null;
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Record's Short Label, for the Chip: "D02", or a Plan's or an Elevation's Name
    // ------------------------------------------------------------
    function Na__LiveApply__ShortOf(listKey, record) {
        if (!record || typeof record !== 'object') return null;
        if (listKey === Na__DrawData__SHEETS_KEY) {
            const fields = (record.Sheet__Fields && typeof record.Sheet__Fields === 'object') ? record.Sheet__Fields : {};
            return fields.Sheet__Fields__DrawingNumber || record.Sheet__Name || record.Sheet__Id || null;
        }
        return Na__LiveApply__LabelOf(listKey, record);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Merge's Options for the Drawings Block
    // ------------------------------------------------------------
    // The window fills defaults into sheets, plans and elevations when it reads them, so
    // every copy is compared normalised by the same functions.
    // ------------------------------------------------------------
    function Na__LiveApply__MergeOptions(prefer) {
        return {
            prefer    : prefer,
            normalise : {
                [Na__DrawData__SHEETS_KEY]      : Na__LeRec__NormaliseSheet,
                [Na__DrawData__FLOOR_PLANS_KEY] : Na__FpData__NormalisePlan,
                [Na__DrawData__ELEVATIONS_KEY]  : Na__ElevData__Normalise
            },
            labelOf   : Na__LiveApply__LabelOf
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Drawings Block Without the Records Scene Sync Builds on Every Load
    // ------------------------------------------------------------
    function Na__LiveApply__Stripped(block) {
        const doc = { [Na__DrawData__BLOCK_KEY] : JSON.parse(JSON.stringify(block || {})) };
        Na__SceneSync__StripDoc(doc);
        return doc[Na__DrawData__BLOCK_KEY];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Window in the Middle of Something a Reload Would Spoil
    // ------------------------------------------------------------
    function Na__LiveApply__Busy() {
        if (Na__LiveApply__State.PointerDown) return 'a drag';
        if (Na__DrawData__IsSaving()) return 'a save';
        if (Na__DrawDraft__IsActive()) return 'a drawing open in the Dev menu';
        const active = (typeof document !== 'undefined') ? document.activeElement : null;
        if (active && active !== document.body && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) {
            const type = String(active.type || '').toLowerCase();
            if (active.tagName !== 'INPUT' || [ 'checkbox', 'radio', 'button', 'range', 'color', 'submit' ].indexOf(type) === -1) return 'typing';
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keys in Words
    // ------------------------------------------------------------
    function Na__LiveApply__KeyWords(keys) {
        const words = [];
        keys.forEach((key) => {
            const hit  = Na__LiveApply__KEY_WORDS.find(([ prefix ]) => key.indexOf(prefix) === 0);
            const word = hit ? hit[1] : (key === Na__DrawData__BLOCK_KEY ? 'drawings' : key);
            if (words.indexOf(word) === -1) words.push(word);
        });
        return words.join(', ');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Drawings
// -----------------------------------------------------------------------------

    // FUNCTION | Take R2's Drawings Into This Window
    // ------------------------------------------------------------
    // Answers 'same', 'waiting', 'adopted' (loaded) or 'kept' (only clashes: nothing to show).
    // ------------------------------------------------------------
    function Na__LiveApply__Drawings(theirsBlock, actor) {
        if (!Na__DrawData__IsLoaded() || !theirsBlock || typeof theirsBlock !== 'object') return 'same';
        const seenCanon = Na__CfApi__GetSeen(Na__DrawData__BLOCK_KEY);
        if (Na__CfApi__Canon(theirsBlock) === seenCanon) return 'same';         // <-- This window is in step with R2's drawings
        const busy = Na__LiveApply__Busy();
        if (busy) {
            if (!Na__LiveApply__State.Waiting) console.log('[TrueVision3D] Live: ' + Na__LiveApply__Who(actor) + ' changed the drawings; they come in when ' + busy + ' ends.');
            Na__LiveApply__State.Waiting = true;
            Na__LiveChip__Touch(actor, 'drawings waiting for you');
            window.clearTimeout(Na__LiveApply__State.WaitTimer);
            Na__LiveApply__State.WaitTimer = window.setTimeout(() => Na__LiveApply__Schedule(null), Na__LiveApply__WAIT_MS);
            return 'waiting';
        }
        Na__LiveApply__State.Waiting = false;

        const base   = (seenCanon && seenCanon !== '#absent') ? JSON.parse(seenCanon) : {};
        const mine   = Na__LiveApply__Stripped(Na__DrawData__GetBlock());
        const dirty  = Na__LeModel__IsDirty();
        const merge  = Na__LiveMerge__MergeBlock(base, mine, theirsBlock, Na__LiveApply__MergeOptions('mine'));
        const sheets = merge.adopted[Na__DrawData__SHEETS_KEY] || [];
        const lists  = Object.keys(merge.adopted);
        const show   = Na__CfApi__Canon(merge.value) !== Na__CfApi__Canon(mine);
        if (show) {
            Na__DrawData__Load(JSON.parse(JSON.stringify(merge.value)), Na__DrawData__GetProjectCode(), undefined, {
                remote    : true,
                actor     : actor || null,
                adopted   : sheets,
                keepDirty : dirty
            });
        }
        Na__CfApi__AdoptKey(Na__DrawData__BLOCK_KEY, merge.seen);               // <-- What this window now takes R2's drawings to be

        const names = [];
        const short = [];
        lists.forEach((listKey) => (merge.adopted[listKey] || []).forEach((id) => {
            const record = (theirsBlock[listKey] || []).find((item) => item && String(item[Na__LiveMerge__ID_FIELDS[listKey]]) === id);
            names.push(Na__LiveApply__LabelOf(listKey, record) || id);
            short.push(Na__LiveApply__ShortOf(listKey, record) || id);
        }));
        merge.clashes.forEach((clash) => { if (clash.list) short.push(Na__LiveApply__ShortOf(clash.list, clash.theirs || clash.mine) || clash.id); });   // <-- A sheet kept as this window has it still names what the agent changed
        const act = short.length ? 'changed ' + short.slice(0, 3).join(', ') + (short.length > 3 ? ' and ' + (short.length - 3) + ' more' : '') : 'changed the drawings';
        Na__LiveChip__Touch(actor, act);
        Na__LiveApply__Note({ what : 'drawings', actor, adopted : merge.adopted, clashes : merge.clashes.map((c) => c.label), kept : dirty });
        console.log('[TrueVision3D] Live: took in ' + Na__LiveApply__Who(actor) + '\'s drawings' + (names.length ? ' (' + names.join(', ') + ')' : '') + (dirty ? '; this window\'s unsaved sheet edits are kept.' : '.'));

        if (merge.clashes.length) {
            const labels = merge.clashes.map((clash) => Na__LiveApply__ShortOf(clash.list, clash.theirs || clash.mine) || clash.label || clash.id);
            Na__LiveChip__Notice({
                id     : 'drawings-clash',
                tone   : 'warn',
                text   : Na__LiveApply__Who(actor) + ' changed ' + labels.join(', ') + ', which you have unsaved edits on.',
                detail : 'Your edits stay on screen for now. When you save, the live version is kept and yours is set aside, with Put mine back to bring it back.'
            });
        }
        return show ? 'adopted' : 'kept';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Everything Else: Named With Reload
// -----------------------------------------------------------------------------

    // FUNCTION | Name the Keys R2 Changed That This Window Has Not Taken In
    // ------------------------------------------------------------
    function Na__LiveApply__OtherKeys(theirsDoc, actor) {
        const changed = Na__CfApi__GetR2OwnedKeys().filter((key) => {
            if (key === Na__DrawData__BLOCK_KEY) return false;
            const seen   = Na__CfApi__GetSeen(key);
            const theirs = Na__CfApi__Canon(theirsDoc[key]);
            if (theirs === (seen === undefined ? '#absent' : seen)) { Na__LiveApply__State.Announced.delete(key); return false; }
            return Na__LiveApply__State.Announced.get(key) !== theirs;          // <-- Named once per copy
        });
        if (!changed.length) return [];
        changed.forEach((key) => Na__LiveApply__State.Announced.set(key, Na__CfApi__Canon(theirsDoc[key])));
        const all = [ ...Na__LiveApply__State.Announced.keys() ];
        Na__LiveChip__Touch(actor, 'changed ' + Na__LiveApply__KeyWords(changed));
        Na__LiveChip__Notice({
            id      : 'other-keys',
            text    : Na__LiveApply__Who(actor) + ' changed ' + Na__LiveApply__KeyWords(all) + ' on this project.',
            detail  : 'Reload to see the change here. Saving in this window will not undo it.',
            actions : [ { label : 'Reload', primary : true, run : () => { window.location.reload(); return true; } } ]
        });
        Na__LiveApply__Note({ what : 'other keys', actor, keys : changed });
        return changed;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Drawing Notes
// -----------------------------------------------------------------------------

    // FUNCTION | Take the Cloud Copy of the Drawing Notes In
    // ------------------------------------------------------------
    async function Na__LiveApply__Notes(actor) {
        if (Na__LiveApply__Busy() === 'typing') {                               // <-- A note being typed: try again shortly
            window.setTimeout(() => { void Na__LiveApply__Notes(actor); }, Na__LiveApply__WAIT_MS);
            return 'waiting';
        }
        const result = await Na__LeSpec__AdoptLive({ actor });
        if (!result || !result.adopted) return result && result.unchanged ? 'same' : 'skipped';
        Na__LiveChip__Touch(actor, 'changed the drawing notes');
        Na__LiveApply__Note({ what : 'notes', actor, setAside : !!result.setAside });
        if (result.setAside) {
            const mine = result.setAside;
            Na__LiveChip__Notice({
                id      : 'notes-set-aside',
                tone    : 'warn',
                text    : 'Kept ' + Na__LiveApply__Who(actor) + '\'s drawing notes. Your unsynced notes are set aside.',
                detail  : 'Put mine back makes yours the notes again and syncs them over the live copy.',
                actions : [ { label : 'Put mine back', primary : true, run : async () => {
                    if (!Na__LeSpec__PutBackLive(mine)) return false;
                    await Na__LeSpec__Sync({ showToast : Na__LiveApply__State.ShowToast });
                    return true;
                } } ]
            });
        }
        return 'adopted';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Put Mine Back (a save that kept the live copy)
// -----------------------------------------------------------------------------

    // FUNCTION | Put This Window's Set-Aside Copy Back, Over the Live One
    // ------------------------------------------------------------
    // entry: from the R2 client's set-aside event: { key, kind, list, id, label, mine }.
    // A drawings record or value goes back into the block, is saved (a checked save that
    // finds only this window changed it) and is shown. A whole key is written over R2 and
    // the local copy as it was.
    // ------------------------------------------------------------
    async function Na__LiveApply__PutBack(entry) {
        const toast = Na__LiveApply__State.ShowToast || (() => {});
        if (entry.key === Na__DrawData__BLOCK_KEY && (entry.kind === 'record' || entry.kind === 'value')) {
            const block = Na__DrawData__GetBlock();
            if (!block) return false;
            if (entry.kind === 'value') {
                if (entry.mine === undefined) delete block[entry.id];
                else block[entry.id] = JSON.parse(JSON.stringify(entry.mine));
            } else {
                const field = Na__LiveMerge__ID_FIELDS[entry.list];
                if (!field) return false;
                if (!Array.isArray(block[entry.list])) block[entry.list] = [];
                const list  = block[entry.list];
                const index = list.findIndex((record) => record && String(record[field]) === String(entry.id));
                if (entry.mine === undefined) { if (index >= 0) list.splice(index, 1); }
                else if (index >= 0) list[index] = JSON.parse(JSON.stringify(entry.mine));
                else list.push(JSON.parse(JSON.stringify(entry.mine)));
            }
            const saved = await Na__DrawData__Save(toast);
            if (!saved) return false;
            Na__DrawData__Load(Na__LiveApply__Stripped(Na__DrawData__GetBlock()), Na__DrawData__GetProjectCode(), undefined, {
                remote  : true,
                adopted : entry.list === Na__DrawData__SHEETS_KEY ? [ String(entry.id) ] : []
            });
            toast((entry.label || entry.id) + ': your copy is back and saved.', false);
            return true;
        }
        if (entry.kind === 'delete') {
            const result = await Na__CfApi__DeleteProjectKeys([ entry.key ], { overwrite : true });
            if (!result.ok) { toast('Put mine back failed: ' + result.error, true); return false; }
            await Na__LocalMirror__DeleteKeys([ entry.key ]);
            toast(entry.key + ': your reset is back.', false);
            return true;
        }
        const result = await Na__CfApi__MergeAndSaveKeys({ [entry.key] : entry.mine }, { overwrite : true });
        if (!result.ok) { toast('Put mine back failed: ' + result.error, true); return false; }
        await Na__LocalMirror__MergeKeys({ [entry.key] : entry.mine });
        toast(entry.key + ': your copy is back on R2 and the local copy.', false);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Save Kept the Live Copy: Say So, With Put Mine Back
    // ------------------------------------------------------------
    function Na__LiveApply__OnSetAside(entries, liveActor) {
        (entries || []).forEach((entry, index) => {
            const label = entry.label || entry.id || entry.key;
            const id    = 'set-aside-' + (entry.key || '') + '-' + (entry.list || '') + '-' + (entry.id || index);
            const whole = !(entry.key === Na__DrawData__BLOCK_KEY && (entry.kind === 'record' || entry.kind === 'value'));
            const short = entry.list ? (Na__LiveApply__ShortOf(entry.list, entry.mine) || label)              // <-- "D02": the set-aside copy's own title goes in the detail
                                     : (entry.kind === 'value' ? label : Na__LiveApply__KeyWords([ entry.key ]));
            const yours = (entry.list && label !== short) ? 'Yours: ' + label + '. ' : '';
            Na__LiveChip__Notice({
                id      : id,
                tone    : 'warn',
                text    : Na__LiveApply__Who(liveActor) + ' changed ' + short + ' while you had it open. The live version stays; yours is set aside.',
                detail  : whole ? 'This window still shows yours; Reload shows the live version, Put mine back writes yours over it.' : yours + 'Put mine back puts yours back and saves it over the live version.',
                actions : [ { label : 'Put mine back', primary : true, run : () => Na__LiveApply__PutBack(entry) } ]
                    .concat(whole ? [ { label : 'Reload', run : () => { window.location.reload(); return true; } } ] : [])
            });
        });
        Na__LiveApply__Note({ what : 'set aside', actor : liveActor, entries : (entries || []).map((entry) => entry.label || entry.id) });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Read
// -----------------------------------------------------------------------------

    // FUNCTION | Read R2 a Moment After the Last Event
    // ------------------------------------------------------------
    function Na__LiveApply__Schedule(actor) {
        if (actor) Na__LiveApply__State.Actor = actor;
        window.clearTimeout(Na__LiveApply__State.Timer);
        Na__LiveApply__State.Timer = window.setTimeout(() => { void Na__LiveApply__Run(); }, Na__LiveApply__DEBOUNCE_MS);
    }
    async function Na__LiveApply__Run() {
        if (Na__LiveApply__State.Running) { Na__LiveApply__State.Again = true; return; }
        Na__LiveApply__State.Running = true;
        try {
            const read = await Na__CfApi__ReadProjectData();
            if (!read.ok) { console.warn('[TrueVision3D] Live: R2 could not be read (' + (read.error || 'no answer') + '); the next change tries again.'); return; }
            if (read.etag && read.etag === Na__LiveApply__State.LastEtag && !Na__LiveApply__State.Waiting) return;   // <-- Nothing new since the last read
            const theirs = read.missing ? {} : (read.data || {});
            const actor  = (read.metadata && read.metadata.actor) || Na__LiveApply__State.Actor || null;   // <-- R2 says who wrote its copy
            const drawn  = Na__LiveApply__Drawings(theirs[Na__DrawData__BLOCK_KEY], actor);
            Na__LiveApply__OtherKeys(theirs, actor);
            if (drawn !== 'waiting') Na__LiveApply__State.LastEtag = read.etag || null;
        } catch (error) {
            console.warn('[TrueVision3D] Live: a change could not be taken in.', error);
        } finally {
            Na__LiveApply__State.Running = false;
            if (Na__LiveApply__State.Again) { Na__LiveApply__State.Again = false; Na__LiveApply__Schedule(null); }
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Listen for the Moments a Waiting Change Can Come In (once)
    // ------------------------------------------------------------
    let Na__LiveApply__Ready = false;
    function Na__LiveApply__Initialize(options) {
        Na__LiveApply__State.ShowToast = (options && typeof options.showToast === 'function') ? options.showToast : null;
        if (Na__LiveApply__Ready) return true;
        Na__LiveApply__Ready = true;
        const retry = () => { if (Na__LiveApply__State.Waiting) Na__LiveApply__Schedule(null); };
        window.addEventListener('pointerdown', () => { Na__LiveApply__State.PointerDown = true; }, true);
        window.addEventListener('pointerup', () => { Na__LiveApply__State.PointerDown = false; retry(); }, true);
        window.addEventListener('pointercancel', () => { Na__LiveApply__State.PointerDown = false; retry(); }, true);
        window.addEventListener('blur', () => { Na__LiveApply__State.PointerDown = false; });
        window.addEventListener('focusout', () => window.setTimeout(retry, 0), true);
        window.addEventListener(Na__DrawDraft__CHANGED_EVENT, retry);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | An Event From the Feed
    // ------------------------------------------------------------
    function Na__LiveApply__OnEvent(type, envelope) {
        const actor = envelope[Na__LiveApply__E + 'Actor'] || null;
        if (type === 'Presence') {                                              // <-- Its note says what it is doing ("editing D11 on the sandbox")
            const note  = String(envelope[Na__LiveApply__E + 'Note'] || '').trim();
            const heard = Date.parse(envelope[Na__LiveApply__E + 'Iso'] || '');   // <-- A tab that has just opened hears who was at work, and when
            Na__LiveChip__Touch(actor, note || 'working', note, Number.isFinite(heard) ? heard : undefined);
            return;
        }
        if (type === 'ProjectChanged') {
            const keys = Array.isArray(envelope[Na__LiveApply__E + 'Keys']) ? envelope[Na__LiveApply__E + 'Keys'] : [];
            Na__LiveChip__Touch(actor, keys.length ? 'saved ' + Na__LiveApply__KeyWords(keys) : 'saved');
            Na__LiveApply__Schedule(actor);
            return;
        }
        if (type === 'FileChanged') {
            if (envelope[Na__LiveApply__E + 'File'] === Na__LiveApply__NOTES_FILE) void Na__LiveApply__Notes(actor);
            return;
        }
        if (type === 'Resync' || type === 'Hello') {                            // <-- Whatever was missed is read from R2
            Na__LiveApply__Schedule(null);
            if (type === 'Resync') void Na__LiveApply__Notes(null);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | This Window Saved: Its Own Copy Is R2's Now
    // ------------------------------------------------------------
    function Na__LiveApply__OwnSave(etag) {
        if (etag && !Na__LiveApply__State.Waiting) Na__LiveApply__State.LastEtag = etag;
        Na__LiveChip__Remove('drawings-clash');                                 // <-- The save met the clash: the set-aside notice says the rest
    }
    // ------------------------------------------------------------


    // FUNCTION | What This Unit Has Done and Holds (for checks and the MCP)
    // ------------------------------------------------------------
    function Na__LiveApply__GetState() {
        return {
            waiting  : Na__LiveApply__State.Waiting,
            busy     : Na__LiveApply__Busy(),
            lastEtag : Na__LiveApply__State.LastEtag,
            log      : Na__LiveApply__State.Log.slice()
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Taking a Live Change In
    // ------------------------------------------------------------
    export {
        Na__LiveApply__Initialize,
        Na__LiveApply__OnEvent,
        Na__LiveApply__OnSetAside,
        Na__LiveApply__OwnSave,
        Na__LiveApply__Schedule,
        Na__LiveApply__PutBack,
        Na__LiveApply__MergeOptions,
        Na__LiveApply__GetState
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
