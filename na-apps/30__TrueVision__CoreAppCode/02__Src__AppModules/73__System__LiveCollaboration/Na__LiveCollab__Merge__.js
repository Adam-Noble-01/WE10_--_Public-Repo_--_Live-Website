// =============================================================================
// TRUEVISION3D - LIVE COLLABORATION - THE DRAWINGS MERGE
// =============================================================================
//
// FILE       : Na__LiveCollab__Merge__.js
// NAMESPACE  : Na__LiveMerge
// MODULE     : System - Live Collaboration - Merge
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Merge two changed copies of the drawings block record by record (sheets, plans,
//              elevations) against the copy both grew from
// CREATED    : 14-Dec-2026
//
// DESCRIPTION:
// - THREE COPIES. base: the block as this window last saw it on R2. mine: this window's.
//   theirs: R2's now (an agent's save, or another window's).
// - RECORD BY RECORD. A list whose records all carry one id (Sheet__Id, FloorPlan__Id,
//   Elevation__Id, or any one field ending __Id) is merged by id:
//     1. a record only one side changed takes that side's copy;
//     2. a record both changed the same way is that copy;
//     3. a record both changed differently is a CLASH;
//     4. a record one side added is kept; one side's removal stands unless the other side
//        changed the record (a clash).
//   The list keeps theirs' order with mine's own additions after it, unless theirs left the
//   order alone, when mine's order is kept.
// - Anything else in the block (single values, objects, lists without ids) is merged as a
//   whole value, the same three ways. The saved stamp is always mine's: it is the stamp of
//   the save being written.
// - CLASHES. prefer 'theirs' is a save (Adam, 14-Dec-2026: "the live version should always
//   win"): theirs' copy is kept and mine's is set aside, for Put mine back. prefer 'mine' is
//   a live change arriving while this window has unsaved edits: mine's copy is kept for now,
//   and the answer's seen keeps the old base copy of that record, so the save that follows
//   meets the clash again and lets the live copy win then.
// - options.normalise: { listKey: fn(record, index) }, for records this window fills in
//   place (the Layout Editor's sheets gain their defaults when first read). Copies are
//   compared normalised, on clones; the copies kept are the records as they were.
// - PURE. No window, no page: proved in node.
//
// INTEGRATION:
// - Na__LiveCollab__.js registers it with the R2 client for the drawings block
//   (Na__CfApi__RegisterKeyMerge), prefer 'theirs'.
// - Na__LiveCollab__Apply__.js runs it with prefer 'mine' when a live change meets a window
//   holding unsaved sheet edits.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 1.0.0 (TrueVision3D v2.190.23)
// - Initial implementation (live collaboration, Adam, 14-Dec-2026: "in this local version,
//   when I'm working on it, agents can update stuff in real time alongside me").
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Drawings Block's Lists and Their Ids
    // ------------------------------------------------------------
    const Na__LiveMerge__ID_FIELDS = {
        'LayoutEditor__DrawingsData__Sheets'     : 'Sheet__Id',
        'LayoutEditor__DrawingsData__FloorPlans' : 'FloorPlan__Id',
        'LayoutEditor__DrawingsData__Elevations' : 'Elevation__Id'
    };
    const Na__LiveMerge__STAMP_KEY = 'LayoutEditor__DrawingsData__SavedIso';   // <-- The save's own stamp: always mine's
    const Na__LiveMerge__ABSENT    = '#absent';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Canonical JSON: Keys Sorted, So Two Copies of One Value Read Alike
    // ------------------------------------------------------------
    function Na__LiveMerge__Canon(value) {
        if (value === undefined) return Na__LiveMerge__ABSENT;
        const sortKeys = (node) => {
            if (Array.isArray(node)) return node.map(sortKeys);
            if (!node || typeof node !== 'object') return node;
            const out = {};
            Object.keys(node).sort().forEach((name) => { if (node[name] !== undefined) out[name] = sortKeys(node[name]); });
            return out;
        };
        return JSON.stringify(sortKeys(value));
    }
    function Na__LiveMerge__Clone(value) { return (value === undefined) ? undefined : JSON.parse(JSON.stringify(value)); }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Id Field of a List, or Null When It Is Not Merged by Id
    // ------------------------------------------------------------
    // Every record of every copy is an object carrying the field as a string or a number,
    // and no id comes twice in one copy.
    // ------------------------------------------------------------
    function Na__LiveMerge__IdField(listKey, lists) {
        const present = lists.filter((list) => Array.isArray(list));
        if (!present.length) return null;
        let field = Na__LiveMerge__ID_FIELDS[listKey] || null;
        if (!field) {
            const first = present.find((list) => list.length);
            if (!first) return null;
            const record = first[0];
            if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
            const names = Object.keys(record).filter((name) => /__Id$/.test(name));
            if (names.length !== 1) return null;
            field = names[0];
        }
        for (const list of present) {
            const ids = new Set();
            for (const record of list) {
                if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
                const id = record[field];
                if (typeof id !== 'string' && typeof id !== 'number') return null;
                if (ids.has(String(id))) return null;
                ids.add(String(id));
            }
        }
        return field;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Record's Comparable Form
    // ------------------------------------------------------------
    function Na__LiveMerge__RecordCanon(entry, normalise) {
        if (!entry) return Na__LiveMerge__ABSENT;
        if (typeof normalise !== 'function') return Na__LiveMerge__Canon(entry.record);
        try {
            const copy = Na__LiveMerge__Clone(entry.record);
            const out  = normalise(copy, entry.position);
            return Na__LiveMerge__Canon(out === undefined ? copy : out);
        } catch (error) {
            return Na__LiveMerge__Canon(entry.record);                        // <-- A normaliser that throws: compare as stored
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A List by Id: Map id -> { record, position }, and the Ids in Order
    // ------------------------------------------------------------
    function Na__LiveMerge__Index(list, field) {
        const map   = new Map();
        const order = [];
        (Array.isArray(list) ? list : []).forEach((record, position) => {
            const id = String(record[field]);
            map.set(id, { record, position });
            order.push(id);
        });
        return { map, order };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Merge
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Decide One Thing From Its Three Comparable Forms
    // ------------------------------------------------------------
    // Answers 'same' (mine and theirs agree), 'theirs' (only theirs changed),
    // 'mine' (only mine changed) or 'clash' (both changed, differently).
    // ------------------------------------------------------------
    function Na__LiveMerge__Decide(baseCanon, mineCanon, theirsCanon) {
        if (mineCanon === theirsCanon) return 'same';
        if (mineCanon === baseCanon)   return 'theirs';
        if (theirsCanon === baseCanon) return 'mine';
        return 'clash';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Merge One List by Id
    // ------------------------------------------------------------
    // Answers null when the list is not merged by id, else { value, seen, clashes, adopted }:
    // adopted lists the ids whose copy in value is theirs and differs from mine's.
    // ------------------------------------------------------------
    function Na__LiveMerge__List(listKey, base, mine, theirs, options) {
        const field = Na__LiveMerge__IdField(listKey, [ base, mine, theirs ]);
        if (!field) return null;
        const normalise = options.normalise ? options.normalise[listKey] : null;
        const labelOf   = (typeof options.labelOf === 'function') ? options.labelOf : null;
        const b = Na__LiveMerge__Index(base, field);
        const m = Na__LiveMerge__Index(mine, field);
        const t = Na__LiveMerge__Index(theirs, field);

        const pick     = new Map();                                            // <-- id -> the record kept (or undefined: gone)
        const seenPick = new Map();                                            // <-- id -> the record the seen copy holds
        const clashes  = [];
        const adopted  = [];
        const ids      = new Set([ ...b.order, ...m.order, ...t.order ]);
        ids.forEach((id) => {
            const be = b.map.get(id), me = m.map.get(id), te = t.map.get(id);
            const verdict = Na__LiveMerge__Decide(
                Na__LiveMerge__RecordCanon(be, normalise),
                Na__LiveMerge__RecordCanon(me, normalise),
                Na__LiveMerge__RecordCanon(te, normalise));
            const mineRec   = me ? me.record : undefined;
            const theirsRec = te ? te.record : undefined;
            if (verdict === 'same' || verdict === 'mine') { pick.set(id, mineRec); seenPick.set(id, theirsRec); return; }
            if (verdict === 'theirs') {
                pick.set(id, Na__LiveMerge__Clone(theirsRec));
                seenPick.set(id, theirsRec);
                adopted.push(id);
                return;
            }
            const label = labelOf ? labelOf(listKey, mineRec || theirsRec || (be ? be.record : null)) : id;
            clashes.push({ list : listKey, kind : 'record', id : id, label : label || id, mine : Na__LiveMerge__Clone(mineRec), theirs : Na__LiveMerge__Clone(theirsRec) });
            if (options.prefer === 'mine') {
                pick.set(id, mineRec);
                seenPick.set(id, be ? be.record : undefined);                  // <-- The base copy stays: the save meets this clash again
            } else {
                pick.set(id, Na__LiveMerge__Clone(theirsRec));
                seenPick.set(id, theirsRec);
                adopted.push(id);
            }
        });

        // ORDER | theirs' order with mine's additions after it, or mine's when theirs kept the base order
        const theirsMoved = t.order.filter((id) => b.map.has(id)).join('\n') !== b.order.filter((id) => t.map.has(id)).join('\n');
        const lead  = theirsMoved ? t.order : m.order;
        const trail = theirsMoved ? m.order : t.order;
        const order = lead.concat(trail.filter((id) => lead.indexOf(id) === -1));
        b.order.forEach((id) => { if (order.indexOf(id) === -1) order.push(id); });
        const value = order.filter((id) => pick.get(id) !== undefined).map((id) => pick.get(id));
        const seenOrder = t.order.concat(b.order.filter((id) => t.order.indexOf(id) === -1));
        const seen  = seenOrder.filter((id) => seenPick.get(id) !== undefined).map((id) => Na__LiveMerge__Clone(seenPick.get(id)));
        return { value, seen, clashes, adopted };
    }
    // ------------------------------------------------------------


    // FUNCTION | Merge a Drawings Block: Base, Mine and Theirs
    // ------------------------------------------------------------
    // options: { prefer : 'theirs' | 'mine', normalise : { listKey : fn }, labelOf : fn(listKey, record) }.
    // Answers { value, seen, clashes, adopted }:
    //   value   - the merged block (mine's own records kept by reference, theirs' cloned)
    //   seen    - what this window may take R2's copy to be after the merge: theirs, with
    //             the base copy back for each clash kept as mine's (prefer 'mine')
    //   clashes - [{ list, kind, id, label, mine, theirs }]: list null for a whole value
    //   adopted - { listKey : [ids] }: records value took from theirs
    // ------------------------------------------------------------
    function Na__LiveMerge__MergeBlock(base, mine, theirs, options) {
        const opts  = Object.assign({ prefer : 'theirs', normalise : null, labelOf : null }, options || {});
        const b = (base   && typeof base   === 'object' && !Array.isArray(base))   ? base   : {};
        const m = (mine   && typeof mine   === 'object' && !Array.isArray(mine))   ? mine   : {};
        const t = (theirs && typeof theirs === 'object' && !Array.isArray(theirs)) ? theirs : {};
        const value   = {};
        const seen    = {};
        const clashes = [];
        const adopted = {};
        const keys = [];
        [ t, m, b ].forEach((block) => Object.keys(block).forEach((key) => { if (keys.indexOf(key) === -1) keys.push(key); }));
        keys.forEach((key) => {
            if (key === Na__LiveMerge__STAMP_KEY) {                            // <-- The save's own stamp, whatever either side said
                const stamp = (m[key] !== undefined) ? m[key] : t[key];
                if (stamp !== undefined) value[key] = stamp;
                if (t[key] !== undefined) seen[key] = Na__LiveMerge__Clone(t[key]);
                return;
            }
            const listResult = (Array.isArray(b[key]) || Array.isArray(m[key]) || Array.isArray(t[key]))
                ? Na__LiveMerge__List(key, b[key], m[key], t[key], opts)
                : null;
            if (listResult) {
                value[key] = listResult.value;
                seen[key]  = listResult.seen;
                clashes.push(...listResult.clashes);
                if (listResult.adopted.length) adopted[key] = listResult.adopted;
                return;
            }
            const verdict = Na__LiveMerge__Decide(Na__LiveMerge__Canon(b[key]), Na__LiveMerge__Canon(m[key]), Na__LiveMerge__Canon(t[key]));
            let kept = m[key];
            let seenValue = t[key];
            if (verdict === 'theirs') kept = Na__LiveMerge__Clone(t[key]);
            if (verdict === 'clash') {
                clashes.push({ list : null, kind : 'value', id : key, label : key, mine : Na__LiveMerge__Clone(m[key]), theirs : Na__LiveMerge__Clone(t[key]) });
                if (opts.prefer === 'mine') seenValue = b[key];
                else kept = Na__LiveMerge__Clone(t[key]);
            }
            if (kept !== undefined) value[key] = kept;
            if (seenValue !== undefined) seen[key] = Na__LiveMerge__Clone(seenValue);
        });
        return { value, seen, clashes, adopted };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Drawings Merge
    // ------------------------------------------------------------
    export {
        Na__LiveMerge__ID_FIELDS,
        Na__LiveMerge__Canon,
        Na__LiveMerge__MergeBlock
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
