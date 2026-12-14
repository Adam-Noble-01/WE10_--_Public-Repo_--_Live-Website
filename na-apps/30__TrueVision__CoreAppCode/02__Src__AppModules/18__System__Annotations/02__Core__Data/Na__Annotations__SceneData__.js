// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE PROJECT'S SCENE DATA
// =============================================================================
//
// FILE       : Na__Annotations__SceneData__.js
// NAMESPACE  : Na__AnnData
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The one object a project holds for its annotations (notes pinned to the model
//              and drawn volumes): what a new one contains, reading one safely, saving it back
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - FURNISHINGS' WAY (Na__Furnishings__SceneData__.js), line for line where the job is the same.
//   One key, Annotations__SceneData, in that project's TrueVision__ProjectData__.json, Record dialect:
//   lists take the singular (Annotations__SceneData__Notes holds Annotations__Note__Uid).
// - TWO LISTS. A NOTE is words pinned to a point of the model, with a card that stands off it on
//   a leader. A VOLUME is a box square to the world, drawn with three clicks, with its own line
//   and face style. Each has its own Uid (N0001, V0001), so each is saved, owned and put back on
//   its own.
// - EVERY PARAMETER IS WRITTEN, not only what differs from a default, so a later change of default
//   never alters a finished project. A key this version does not know is kept.
// - THE RECORD IS ALL ANYONE READS (TrueVision). An author opens it as R2 holds it, read fresh
//   when the project opens, and a save goes straight in: R2 first, then the local copy, through
//   22__System__SceneAssets/Na__SceneAssets__Api__.js. TrueVision has one author and keeps no
//   list of who did what, so nothing waits for an approval.
// - A NOTE OR VOLUME NOT TICKED FOR CLIENTS IS STILL IN THE FILE. TrueVision has no server to
//   leave it out of what a client downloads: Na__AnnData__ForViewer keeps it off a client's page,
//   but its words are in the project data. Never write in one what a client must not read.
// - A SAVE REPLACES THE WHOLE KEY, after asking whether R2 still holds what this window read. If
//   another window, the other computer or a script has saved since, it is refused and nothing
//   is written: a reload picks the newer annotations up.
//
// FRAMES:
// - Every saved position is integer mm in three.js axes (X right, Y up). A volume is two
//   corners, MinMm and MaxMm, each on the world grid.
//
// INTEGRATION:
// - Opened by ../Na__Annotations__.js when a project is enabled.
// - Defaults from ../Na__Annotations__AppConfig__.json, whose keys are the same keys.
// - No static imports, so it costs nothing until needed and runs in Node for checks.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/02__Core__Data/Na__Annotations__SceneData__.js 0.0.1 (ValeVision3D v2.99.35)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : diverged (the words of the save path only)
// - Divergences   : Opens from R2 and saves into TrueVision__ProjectData__.json through
//                   ../../22__System__SceneAssets/Na__SceneAssets__Api__.js, TrueVision's version of the
//                   placed-assets routes, which takes 'Annotations' too: the whole key, R2 first, then
//                   the local copy, refused if R2 changed since this window read it. Staff is an author
//                   here (Na__DevGate__IsStaff). No server leaves the notes and volumes not ticked for
//                   clients out of what a client downloads: Na__AnnData__ForViewer is the only filter.
//                   Header, console prefix, comments and two refusals' words.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 0.0.1-tv.1 (TrueVision3D v2.190.21)
// - Ported from ValeVision 3D: saved into TrueVision's project data (PORT NOTE).
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build, after Na__Furnishings__SceneData__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Record's Key, the Config, the Events
    // ------------------------------------------------------------
    const Na__AnnData__K_ROOT      = 'Annotations__SceneData';                 // <-- On all three keep-lists (Na__DevSavedKeys, TRUEVISION_DEV_OWNED_KEYS, DEV_OWNED_PROJECT_DATA_KEYS), so a push from SketchUp keeps it
    const Na__AnnData__K_NOTES     = 'Annotations__SceneData__Notes';
    const Na__AnnData__K_VOLUMES   = 'Annotations__SceneData__Volumes';
    const Na__AnnData__CONFIG_URL  = new URL('../Na__Annotations__AppConfig__.json', import.meta.url);
    const Na__AnnData__DIRTY_EVENT = 'na-annotations-dirty-changed';
    const Na__AnnData__WORK_EVENT  = 'na-annotations-work-changed';            // <-- Who did what has changed: a panel reads it again
    const Na__AnnData__SYSTEM      = 'Annotations';                            // <-- What the placed-assets routes call this system
    const Na__AnnData__COLOUR      = /^#[0-9a-f]{6}$/i;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Variables
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | The Open Project's Object
    // ------------------------------------------------------------
    const Na__AnnData__State = {
        configPromise : null,
        current       : null,
        dirty         : false,
        base          : 'null',                                                // <-- The object as this window last read it, as one string: what a save is measured against
        summary       : null,                                                  // <-- Who did what, as the server last said
        me            : null,                                                  // <-- { code, name }
        isAdmin       : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pure Functions (no page needed)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is This a Plain Object? (Not a List, Not Null)
    // ------------------------------------------------------------
    function Na__AnnData__IsPlain(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Object as One String, Whatever Order Its Keys Came In
    // ------------------------------------------------------------
    function Na__AnnData__Canon(value) {
        const tidy = (item) => {
            if (Array.isArray(item)) return item.map(tidy);
            if (!Na__AnnData__IsPlain(item)) return item;
            const sorted = {};
            Object.keys(item).sort().forEach((key) => { sorted[key] = tidy(item[key]); });
            return sorted;
        };
        return JSON.stringify(value === undefined ? null : tidy(value));
    }
    // ------------------------------------------------------------


    // FUNCTION | A Whole New Object from the App's Config, Every Parameter Present
    // ------------------------------------------------------------
    function Na__AnnData__DefaultsFromConfig(config) {
        const scene = config.Annotations__SceneData__Config;
        return {
            Annotations__SceneData__SchemaVersion : scene.Annotations__SceneData__SchemaVersion,
            Annotations__SceneData__Enabled       : scene.Annotations__SceneData__EnabledByDefault !== false,
            Annotations__SceneData__ShowByDefault : scene.Annotations__SceneData__ShowByDefault,
            Annotations__SceneData__Assets        : {},                        // <-- Nothing is pinned here: the placed-assets routes expect the key
            Annotations__SceneData__Notes         : [],
            Annotations__SceneData__Volumes       : []
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Saved Object Laid Over the Defaults
    // ------------------------------------------------------------
    // Returns a new object. A saved value always wins, false and 0 included. A saved list or map is
    // taken whole. An unknown key is kept.
    // ------------------------------------------------------------
    function Na__AnnData__Normalise(raw, config) {
        const defaults = Na__AnnData__DefaultsFromConfig(config);
        const merged = {};
        Object.keys(defaults).forEach((key) => {
            merged[key] = (Na__AnnData__IsPlain(raw) && raw[key] !== undefined) ? raw[key] : defaults[key];
        });
        if (Na__AnnData__IsPlain(raw)) {
            Object.keys(raw).forEach((key) => {
                if (merged[key] === undefined) merged[key] = raw[key];         // <-- From a later version: never stripped
            });
        }
        if (!Array.isArray(merged[Na__AnnData__K_NOTES])) merged[Na__AnnData__K_NOTES] = [];
        if (!Array.isArray(merged[Na__AnnData__K_VOLUMES])) merged[Na__AnnData__K_VOLUMES] = [];
        return JSON.parse(JSON.stringify(merged));
    }
    // ------------------------------------------------------------


    // FUNCTION | The Next Free Uid in a List, Such as N0007 or V0003
    // ------------------------------------------------------------
    function Na__AnnData__NextUid(rows, uidKey, prefix) {
        let highest = 0;
        (rows || []).forEach((row) => {
            const text = String((row && row[uidKey]) || '');
            if (!text.startsWith(prefix)) return;
            const number = parseInt(text.slice(prefix.length), 10);
            if (number > highest) highest = number;
        });
        return prefix + String(highest + 1).padStart(4, '0');
    }
    // ------------------------------------------------------------


    // FUNCTION | A Point as the Record Keeps It: Three Whole mm
    // ------------------------------------------------------------
    function Na__AnnData__TidyPoint(pointMm) {
        const point = Array.isArray(pointMm) ? pointMm : [0, 0, 0];
        return [0, 1, 2].map((k) => {
            const value = Math.round(Number(point[k]));
            return Number.isFinite(value) ? (value === 0 ? 0 : value) : 0;
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | The Note Kinds the Config Offers: [{ key, label, colour, clientVisible }]
    // ------------------------------------------------------------
    function Na__AnnData__NoteKinds(config) {
        const block = config.Annotations__NoteKinds__Config;
        return (block.Annotations__NoteKinds__List || []).map((row) => ({
            key           : row.NoteKind__Key,
            label         : row.NoteKind__Label,
            colour        : row.NoteKind__Colour,
            clientVisible : row.NoteKind__ClientVisibleByDefault !== false
        }));
    }
    // ------------------------------------------------------------


    // FUNCTION | One Note Kind by Its Key, or the Default Kind
    // ------------------------------------------------------------
    // A kind saved by a later version, or since taken out of the config, reads as its own key in
    // the default's colour: a note is never lost for want of a row.
    // ------------------------------------------------------------
    function Na__AnnData__KindOf(config, key) {
        const kinds = Na__AnnData__NoteKinds(config);
        const found = kinds.find((kind) => kind.key === key);
        if (found) return found;
        const fallback = kinds.find((kind) => kind.key === config.Annotations__NoteKinds__Config.Annotations__NoteKinds__Default) || kinds[0];
        return key ? { key, label : key, colour : fallback.colour, clientVisible : fallback.clientVisible } : fallback;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Style with Every Parameter Present and Sound
    // ------------------------------------------------------------
    // style: whatever was saved or sent. Anything missing or unsound takes the config's default.
    // ------------------------------------------------------------
    function Na__AnnData__TidyStyle(style, config) {
        const block    = config.Annotations__VolumeStyle__Config;
        const defaults = block.Annotations__VolumeStyle__Default;
        const given    = Na__AnnData__IsPlain(style) ? style : {};
        const colour   = (value, fallback) => (typeof value === 'string' && Na__AnnData__COLOUR.test(value) ? value.toLowerCase() : fallback);
        const lines    = block.Annotations__VolumeStyle__EdgeLines;
        const line     = lines.find((name) => name.toLowerCase() === String(given.Annotations__Style__EdgeLine || '').toLowerCase());
        const width    = Number(given.Annotations__Style__EdgeWidthPx);
        const opacity  = Number(given.Annotations__Style__FaceOpacityPercent);
        const tidy     = Object.assign({}, given);                             // <-- An unknown key is kept
        tidy.Annotations__Style__EdgeColour         = colour(given.Annotations__Style__EdgeColour, defaults.Annotations__Style__EdgeColour);
        tidy.Annotations__Style__EdgeLine           = line || defaults.Annotations__Style__EdgeLine;
        tidy.Annotations__Style__EdgeWidthPx        = Number.isFinite(width)
            ? Math.min(block.Annotations__VolumeStyle__EdgeWidthMaxPx, Math.max(block.Annotations__VolumeStyle__EdgeWidthMinPx, Math.round(width * 2) / 2))
            : defaults.Annotations__Style__EdgeWidthPx;
        tidy.Annotations__Style__FaceColour         = colour(given.Annotations__Style__FaceColour, defaults.Annotations__Style__FaceColour);
        tidy.Annotations__Style__FaceOpacityPercent = Number.isFinite(opacity) && given.Annotations__Style__FaceOpacityPercent !== null && given.Annotations__Style__FaceOpacityPercent !== ''
            ? Math.min(100, Math.max(0, Math.round(opacity)))
            : defaults.Annotations__Style__FaceOpacityPercent;
        return tidy;
    }
    // ------------------------------------------------------------


    // FUNCTION | A New Note, Every Parameter Present
    // ------------------------------------------------------------
    // options: { kind, title, text, anchorMm, labelMm, clientVisible }. labelMm absent: the card
    // starts the config's lift above the anchor.
    // ------------------------------------------------------------
    function Na__AnnData__NewNote(sceneData, config, options) {
        const notes   = config.Annotations__Notes__Config;
        const kind    = Na__AnnData__KindOf(config, options.kind || config.Annotations__NoteKinds__Config.Annotations__NoteKinds__Default);
        const anchor  = Na__AnnData__TidyPoint(options.anchorMm);
        const label   = options.labelMm ? Na__AnnData__TidyPoint(options.labelMm) : [anchor[0], anchor[1] + notes.Annotations__Notes__LabelLiftMm, anchor[2]];
        return {
            Annotations__Note__Uid           : Na__AnnData__NextUid(sceneData[Na__AnnData__K_NOTES], 'Annotations__Note__Uid', 'N'),
            Annotations__Note__Kind          : kind.key,
            Annotations__Note__Title         : String(options.title || '').slice(0, notes.Annotations__Notes__MaxTitleLength),
            Annotations__Note__Text          : String(options.text || '').slice(0, notes.Annotations__Notes__MaxTextLength),
            Annotations__Note__AnchorMm      : anchor,
            Annotations__Note__LabelMm       : label,
            Annotations__Note__ClientVisible : options.clientVisible === undefined ? kind.clientVisible : options.clientVisible === true
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | A New Volume, Every Parameter Present
    // ------------------------------------------------------------
    // options: { name, minMm, maxMm, style, clientVisible }. The corners may come either way round.
    // ------------------------------------------------------------
    function Na__AnnData__NewVolume(sceneData, config, options) {
        const a = Na__AnnData__TidyPoint(options.minMm), b = Na__AnnData__TidyPoint(options.maxMm);
        const uid = Na__AnnData__NextUid(sceneData[Na__AnnData__K_VOLUMES], 'Annotations__Volume__Uid', 'V');
        return {
            Annotations__Volume__Uid           : uid,
            Annotations__Volume__Name          : String(options.name || ('Volume ' + parseInt(uid.slice(1), 10))).slice(0, 80),
            Annotations__Volume__MinMm         : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])],
            Annotations__Volume__MaxMm         : [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])],
            Annotations__Volume__ClientVisible : options.clientVisible !== false,
            Annotations__Volume__Style         : Na__AnnData__TidyStyle(options.style, config)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Saved Volume as a Box: { min, max }
    // ------------------------------------------------------------
    function Na__AnnData__BoxOf(volume) {
        return { min : Na__AnnData__TidyPoint(volume.Annotations__Volume__MinMm), max : Na__AnnData__TidyPoint(volume.Annotations__Volume__MaxMm) };
    }
    // ------------------------------------------------------------


    // FUNCTION | Put a Box into a Saved Volume
    // ------------------------------------------------------------
    function Na__AnnData__SetBox(volume, box) {
        volume.Annotations__Volume__MinMm = Na__AnnData__TidyPoint(box.min);
        volume.Annotations__Volume__MaxMm = Na__AnnData__TidyPoint(box.max);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Note or a Volume by Its Uid, or Null
    // ------------------------------------------------------------
    function Na__AnnData__FindNote(sceneData, uid) {
        return (sceneData[Na__AnnData__K_NOTES] || []).find((note) => note.Annotations__Note__Uid === uid) || null;
    }
    function Na__AnnData__FindVolume(sceneData, uid) {
        return (sceneData[Na__AnnData__K_VOLUMES] || []).find((volume) => volume.Annotations__Volume__Uid === uid) || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | What This Viewer Is Shown: { notes, volumes }
    // ------------------------------------------------------------
    // Staff see everything. A client sees what is ticked for clients. TrueVision has no server to
    // leave the rest out of what a client downloads, so this is the one filter (PORT NOTE).
    // ------------------------------------------------------------
    function Na__AnnData__ForViewer(sceneData, isStaff) {
        const notes   = (sceneData && sceneData[Na__AnnData__K_NOTES]) || [];
        const volumes = (sceneData && sceneData[Na__AnnData__K_VOLUMES]) || [];
        if (isStaff) return { notes, volumes };
        return {
            notes   : notes.filter((note) => note.Annotations__Note__ClientVisible !== false),
            volumes : volumes.filter((volume) => volume.Annotations__Volume__ClientVisible !== false)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | What the Volumes Shown Add Up To, as One String
    // ------------------------------------------------------------
    // A sheet keeps a picture of a 3D view until the model changes, and volumes are in that
    // picture. Empty with none, so a project without them has the fingerprint it always had.
    // ------------------------------------------------------------
    function Na__AnnData__Stamp(volumes) {
        return (volumes || []).map((volume) => [
            volume.Annotations__Volume__Uid,
            volume.Annotations__Volume__MinMm,
            volume.Annotations__Volume__MaxMm,
            Na__AnnData__Canon(volume.Annotations__Volume__Style)
        ].join(':')).join(';');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Open Project
// -----------------------------------------------------------------------------

    // FUNCTION | Read the App's Config, Once
    // ------------------------------------------------------------
    function Na__AnnData__LoadConfig() {
        if (!Na__AnnData__State.configPromise) {
            Na__AnnData__State.configPromise = fetch(Na__AnnData__CONFIG_URL)
                .then((response) => {
                    if (!response.ok) throw new Error('the annotations config answered ' + response.status);
                    return response.json();
                })
                .catch((error) => {
                    Na__AnnData__State.configPromise = null;                   // <-- A later call may retry
                    throw error;
                });
        }
        return Na__AnnData__State.configPromise;
    }
    // ------------------------------------------------------------


    // FUNCTION | Open a Project's Object
    // ------------------------------------------------------------
    // raw: the record's own object, or null with no key. Staff read what they work on from R2
    // (TrueVision), and if that cannot be read they work from the record this page loaded.
    // ------------------------------------------------------------
    async function Na__AnnData__Open(raw) {
        const state  = Na__AnnData__State;
        const config = await Na__AnnData__LoadConfig();
        let source = raw;
        const gate = await import('../../03__AppUtils/Na__AppUtils__DevGate__.js');
        if (gate.Na__DevGate__IsStaff()) {
            const api = await import('../../22__System__SceneAssets/Na__SceneAssets__Api__.js');
            const answer = await api.Na__SceneApi__ReadWorking(Na__AnnData__SYSTEM);
            if (answer.ok) {
                if (answer.object) source = answer.object;
                Na__AnnData__KeepWork(answer);
            } else {
                console.warn('[TrueVision3D Annotations] R2 could not be read, so this shows the project data this page loaded:', answer.error);
            }
        }
        state.current = Na__AnnData__Normalise(source, config);
        state.dirty   = false;
        state.base    = Na__AnnData__Canon(state.current);
        return state.current;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep What the Server Says About Who Did What
    // ------------------------------------------------------------
    function Na__AnnData__KeepWork(answer) {
        const state = Na__AnnData__State;
        state.summary = answer.summary || null;
        state.me      = answer.me || null;
        state.isAdmin = answer.isAdmin === true;
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(Na__AnnData__WORK_EVENT));
    }
    // ------------------------------------------------------------


    // FUNCTION | Who Did What, as the Server Last Said: { summary, me, isAdmin }
    // ------------------------------------------------------------
    function Na__AnnData__Work() {
        const state = Na__AnnData__State;
        return { summary : state.summary, me : state.me, isAdmin : state.isAdmin };
    }
    // ------------------------------------------------------------


    // FUNCTION | Has the Server Got This Item? (It Is in What This Window Last Read)
    // ------------------------------------------------------------
    // kind: 'note' or 'volume'.
    // ------------------------------------------------------------
    function Na__AnnData__IsOnServer(kind, uid) {
        let read = null;
        try { read = JSON.parse(Na__AnnData__State.base || 'null'); } catch (error) { return false; }
        if (!read) return false;
        if (kind === 'note') return (read[Na__AnnData__K_NOTES] || []).some((row) => row && row.Annotations__Note__Uid === uid);
        return (read[Na__AnnData__K_VOLUMES] || []).some((row) => row && row.Annotations__Volume__Uid === uid);
    }
    // ------------------------------------------------------------


    // FUNCTION | Take What the Server Now Says Is True
    // ------------------------------------------------------------
    // answer: from any of the placed-assets routes. sent: what a save sent, as one string, or
    // nothing after an approval or a put back. True if the object changed, so the caller can bring
    // the picture and the panels into line. It stays the one object: everything holds it.
    // ------------------------------------------------------------
    async function Na__AnnData__TakeAnswer(answer, sent) {
        const state  = Na__AnnData__State;
        const config = await Na__AnnData__LoadConfig();
        Na__AnnData__KeepWork(answer);
        if (!state.current) return false;

        // CHANGED DURING THE SAVE | What was sent is what the server knows, and the rest stays unsaved
        if (sent !== undefined && Na__AnnData__Canon(state.current) !== sent) {
            state.base = sent;
            return false;
        }

        const fresh     = Na__AnnData__Normalise(answer.object, config);
        const freshText = Na__AnnData__Canon(fresh);
        const differs   = freshText !== Na__AnnData__Canon(state.current);
        if (differs) {
            Object.keys(state.current).forEach((key) => { delete state.current[key]; });
            Object.assign(state.current, fresh);
        }
        state.base = freshText;
        Na__AnnData__SetDirty(false);
        return differs;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Open Project's Object, or Null
    // ------------------------------------------------------------
    function Na__AnnData__Current() {
        return Na__AnnData__State.current;
    }
    // ------------------------------------------------------------


    // FUNCTION | Has It Changed Since It Was Last Saved?
    // ------------------------------------------------------------
    function Na__AnnData__IsDirty() {
        return Na__AnnData__State.dirty;
    }
    // ------------------------------------------------------------


    // FUNCTION | Say Whether It Has Changed Since It Was Last Saved
    // ------------------------------------------------------------
    function Na__AnnData__SetDirty(dirty) {
        const state = Na__AnnData__State;
        if (dirty && state.current && state.base && Na__AnnData__Canon(state.current) === state.base) dirty = false;   // <-- Undone back to what was saved: nothing to save
        if (Na__AnnData__State.dirty === !!dirty) return;
        Na__AnnData__State.dirty = !!dirty;
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(Na__AnnData__DIRTY_EVENT, { detail : { dirty : Na__AnnData__State.dirty } }));
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Save the Object into the Project's File
    // ------------------------------------------------------------
    // Resolves to { ok, error, merged, approvedNow, counts }, and never rejects. merged: the object
    // changed, because somebody else's work came back with it. The gate only decides what the page
    // offers: the placed-assets file asks it again, and refuses a save R2 has moved on from.
    // ------------------------------------------------------------
    async function Na__AnnData__Save() {
        const state = Na__AnnData__State;
        if (!state.current) return { ok : false, error : 'this project has no annotations to save' };
        try {
            const gate = await import('../../03__AppUtils/Na__AppUtils__DevGate__.js');
            if (!gate.Na__DevGate__IsStaff()) return { ok : false, error : 'saving annotations is for an author' };

            const api    = await import('../../22__System__SceneAssets/Na__SceneAssets__Api__.js');
            const sent   = Na__AnnData__Canon(state.current);
            const answer = await api.Na__SceneApi__Save(Na__AnnData__SYSTEM, JSON.parse(state.base), state.current);
            if (!answer.ok) return answer;
            const merged = await Na__AnnData__TakeAnswer(answer, sent);
            return { ok : true, error : null, merged, approvedNow : answer.approvedNow === true, counts : answer.counts || null };
        } catch (error) {
            return { ok : false, error : (error && error.message) || 'the annotations were not saved' };
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Data API
    // ------------------------------------------------------------
    export {
        Na__AnnData__K_ROOT,
        Na__AnnData__K_NOTES,
        Na__AnnData__K_VOLUMES,
        Na__AnnData__DIRTY_EVENT,
        Na__AnnData__WORK_EVENT,
        Na__AnnData__SYSTEM,
        Na__AnnData__Canon,
        Na__AnnData__DefaultsFromConfig,
        Na__AnnData__Normalise,
        Na__AnnData__NextUid,
        Na__AnnData__TidyPoint,
        Na__AnnData__NoteKinds,
        Na__AnnData__KindOf,
        Na__AnnData__TidyStyle,
        Na__AnnData__NewNote,
        Na__AnnData__NewVolume,
        Na__AnnData__BoxOf,
        Na__AnnData__SetBox,
        Na__AnnData__FindNote,
        Na__AnnData__FindVolume,
        Na__AnnData__ForViewer,
        Na__AnnData__Stamp,
        Na__AnnData__LoadConfig,
        Na__AnnData__Open,
        Na__AnnData__Current,
        Na__AnnData__IsDirty,
        Na__AnnData__SetDirty,
        Na__AnnData__Work,
        Na__AnnData__IsOnServer,
        Na__AnnData__TakeAnswer,
        Na__AnnData__Save
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
