// =============================================================================
// IDEASPACE - MODE CONTROLLER - THE APP-WIDE HOTKEY CONFIG
// =============================================================================
//
// FILE       : Ids__ModeController__Hotkeys__.js
// NAMESPACE  : Ids__Hotkeys
// MODULE     : ModeController
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The one reader of Ids__AppConfig__Hotkeys__.json: which key a
//              target is on, whether a key event is a target, and the key's
//              name for menus, tooltips and hints
// CREATED    : 03-Dec-2026
//
// DESCRIPTION:
// - Adam, 03-Dec-2026: "Ensure hotkeys do not exist in mulple place or
//   hyardcoded instead use an app wide hotkey config json file, never
//   hardcode, this is so in the future users can change the configs and only
//   the json is updated."
// - ONE FILE, EVERY KEY: 02__AppData/Ids__AppConfig__Hotkeys__.json. Code
//   never names a key. It names a TARGET ("command:ids.edit.undo",
//   "pointer:ids.select.addToSelection", "key:ids.tool.cancel") and asks here:
//   - Ids__Hotkeys__Is(event, target)        this key press is that target;
//   - Ids__Hotkeys__Held(event, target)      the key held with this mouse event
//                                            is that target's (Shift+click);
//   - Ids__Hotkeys__IsModifierOf(event, t)   this press or release is that
//                                            target's modifier itself;
//   - Ids__Hotkeys__Display(target)          "Ctrl+Z", for a menu or a tooltip;
//   - Ids__Hotkeys__Fill(text)               "Undo ({command:ids.edit.undo})"
//                                            reads "Undo (Ctrl+Z)".
// - LOADED BEFORE ANYTHING USES IT: the file is read at the top of this module
//   (a top-level await), so every module that imports it finds the keys there
//   when it runs, its tooltips included. A missing file leaves no keys, and
//   says so in the console: there is no second copy of the keys to fall back
//   on.
// - NO IMPORTS: the client view (79__Viewer__ClientPresentation) loads this
//   module too, through /present/app/, which serves only listed files.
//
// INTEGRATION:
// - The control mapper (Ids__ModeController__ControlMapper__.js) is the only
//   keyboard listener and reads the modes' keys and the held keys from here.
// - The server reads the same file for GET /api/ideaspace/config/hotkeys and
//   hotkeys-<Mode> (the MCP's ids_hotkeys).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 03-Dec-2026 - Version 0.0.1 (IdeaSpace v0.0.60)
// - First build: one config for every key in the app.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The File, the Sections, the Modifiers
    // ------------------------------------------------------------
    const Ids__Hotkeys__URL          = new URL('../02__AppData/Ids__AppConfig__Hotkeys__.json', import.meta.url).href;
    const Ids__Hotkeys__TIMEOUT_MS   = 8000;
    const Ids__Hotkeys__SECTIONS     = ['Board', 'TextEditing', 'CanvasEditor', 'DocumentEditor', 'Held', 'Pointer', 'Tool', 'Field', 'Viewer', 'TrueVision'];   // <-- Display() looks in this order
    const Ids__Hotkeys__MODIFIERS    = { Ctrl : (event) => !!(event.ctrlKey || event.metaKey), Alt : (event) => !!event.altKey, Shift : (event) => !!event.shiftKey };
    const Ids__Hotkeys__MODIFIER_OF  = { Control : 'Ctrl', Meta : 'Ctrl', Alt : 'Alt', AltGraph : 'Alt', Shift : 'Shift' };   // <-- event.key of a modifier pressed alone, as the file names it
    const Ids__Hotkeys__TOKEN        = /\{((?:tool|command|mode|hold|pointer|key|field|viewer|truevision):[A-Za-z0-9._-]+)\}/g;
    // ------------------------------------------------------------

    // MODULE VARIABLES | The File, Indexed
    // ------------------------------------------------------------
    const Ids__Hotkeys__State = {
        Document : {},
        Sections : new Map(),                                                  // <-- 'Board' -> [rows]
        ByKey    : new Map(),                                                  // <-- 'Board' -> Map('Ctrl+Z' -> row)
        Held     : new Set()                                                   // <-- Keys held down now, as the file names them ('Space', 'Alt'): the control mapper keeps it
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Reading the File
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Fetch the File Once (an empty document if it cannot be read)
    // ------------------------------------------------------------
    async function Ids__Hotkeys__Fetch() {
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), Ids__Hotkeys__TIMEOUT_MS) : 0;
        try {
            const reply = await fetch(Ids__Hotkeys__URL, { cache : 'no-store', credentials : 'same-origin', signal : controller ? controller.signal : undefined });
            if (!reply.ok) throw new Error('HTTP ' + reply.status);
            return await reply.json();
        } catch (error) {
            console.warn(`[IdeaSpace Keys] The app-wide hotkey config (${Ids__Hotkeys__URL}) could not be read, so no key does anything: ${error.message}`);
            return {};
        } finally {
            if (timer) clearTimeout(timer);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Take a Hotkey Document (the file, or a test's own)
    // ------------------------------------------------------------
    function Ids__Hotkeys__Install(document) {
        const state = Ids__Hotkeys__State;
        state.Document = document && typeof document === 'object' ? document : {};
        state.Sections.clear();
        state.ByKey.clear();
        Object.keys(state.Document).forEach((block) => {
            const match = /^Hotkeys__([A-Za-z]+)__Bindings$/.exec(block);
            if (!match || !Array.isArray(state.Document[block])) return;
            const rows = state.Document[block].filter((row) => row && row.Hotkeys__Binding__Key && row.Hotkeys__Binding__Target);
            const byKey = new Map();
            rows.forEach((row) => { if (!byKey.has(row.Hotkeys__Binding__Key)) byKey.set(row.Hotkeys__Binding__Key, row); });
            state.Sections.set(match[1], rows);
            state.ByKey.set(match[1], byKey);
        });
    }
    // ------------------------------------------------------------

    Ids__Hotkeys__Install(await Ids__Hotkeys__Fetch());                        // <-- Every importer runs after this line: its keys are here

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Key Names
// -----------------------------------------------------------------------------

    // FUNCTION | The Key Without Its Modifiers, as the File Spells It ("R", "Enter", "Space", "Alt")
    // ------------------------------------------------------------
    // Letters and digits come from event.code, so Shift+1 is "Shift+1" on any
    // keyboard. A modifier pressed alone is its own name.
    // ------------------------------------------------------------
    function Ids__Hotkeys__BaseKey(event) {
        if (!event) return '';
        let key = event.key;
        const code = event.code || '';
        if (Ids__Hotkeys__MODIFIER_OF[key]) return Ids__Hotkeys__MODIFIER_OF[key];
        if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
        else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
        else if (code === 'BracketLeft') key = '[';
        else if (code === 'BracketRight') key = ']';
        else if (code === 'Space') key = 'Space';
        else if (key === ' ') key = 'Space';
        else if (key && key.length === 1) key = key.toUpperCase();
        return key || '';
    }
    // ------------------------------------------------------------


    // FUNCTION | A Key Event as the File Spells It: Ctrl+Alt+Shift+Key
    // ------------------------------------------------------------
    function Ids__Hotkeys__KeyName(event) {
        const key = Ids__Hotkeys__BaseKey(event);
        if (!key) return '';
        if (Ids__Hotkeys__MODIFIERS[key]) return key;                          // <-- Alt held alone is "Alt", not "Alt+Alt"
        const parts = [];
        if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
        if (event.altKey) parts.push('Alt');
        if (event.shiftKey) parts.push('Shift');
        parts.push(key);
        return parts.join('+');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Written Key's Last Part ("Shift+R" -> "R"; "Ctrl++" -> "+")
    // ------------------------------------------------------------
    function Ids__Hotkeys__LastPart(written) {
        const text = String(written || '');
        if (text.endsWith('++')) return '+';
        const parts = text.split('+');
        return parts[parts.length - 1];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Looking Up
// -----------------------------------------------------------------------------

    // FUNCTION | A Section's Rows ('Board', 'Held', 'Pointer' ...), [] When It Has None
    // ------------------------------------------------------------
    function Ids__Hotkeys__Rows(section) {
        return (Ids__Hotkeys__State.Sections.get(section) || []).slice();
    }
    function Ids__Hotkeys__SectionNames() { return Array.from(Ids__Hotkeys__State.Sections.keys()); }
    function Ids__Hotkeys__Document()     { return Ids__Hotkeys__State.Document; }
    // ------------------------------------------------------------


    // FUNCTION | The Row a Key Event Is Bound To in a Section, or null
    // ------------------------------------------------------------
    function Ids__Hotkeys__Find(event, section) {
        const byKey = Ids__Hotkeys__State.ByKey.get(section);
        return byKey ? (byKey.get(Ids__Hotkeys__KeyName(event)) || null) : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Rows of a Target, in One Section or in All
    // ------------------------------------------------------------
    function Ids__Hotkeys__RowsFor(target, section) {
        const sections = section ? [section] : Ids__Hotkeys__SECTIONS.concat(Ids__Hotkeys__SectionNames().filter((name) => !Ids__Hotkeys__SECTIONS.includes(name)));
        const found = [];
        sections.forEach((name) => (Ids__Hotkeys__State.Sections.get(name) || []).forEach((row) => { if (row.Hotkeys__Binding__Target === target) found.push(row); }));
        return found;
    }
    // ------------------------------------------------------------


    // FUNCTION | Every Key of a Target (["Delete", "Backspace"]), and the First
    // ------------------------------------------------------------
    function Ids__Hotkeys__KeysFor(target, section) {
        return Ids__Hotkeys__RowsFor(target, section).map((row) => row.Hotkeys__Binding__Key);
    }
    function Ids__Hotkeys__KeyFor(target, section) {
        return Ids__Hotkeys__KeysFor(target, section)[0] || '';
    }
    // ------------------------------------------------------------


    // FUNCTION | A Target's Key as a Person Reads It ("Ctrl+Z", "Shift+="), '' When It Has None
    // ------------------------------------------------------------
    function Ids__Hotkeys__Display(target, section) {
        const row = Ids__Hotkeys__RowsFor(target, section)[0];
        return row ? String(row.Hotkeys__Binding__Display || row.Hotkeys__Binding__Key) : '';
    }
    // ------------------------------------------------------------


    // FUNCTION | Words With Their Keys Filled In: "Undo ({command:ids.edit.undo})" -> "Undo (Ctrl+Z)"
    // ------------------------------------------------------------
    function Ids__Hotkeys__Fill(text) {
        return String(text == null ? '' : text).replace(Ids__Hotkeys__TOKEN, (whole, target) => Ids__Hotkeys__Display(target) || 'no key');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Asking About a Key Event
// -----------------------------------------------------------------------------

    // FUNCTION | Is This Key Press the Target? (exact: Shift+Enter is not Enter)
    // ------------------------------------------------------------
    function Ids__Hotkeys__Is(event, target, section) {
        if (!event) return false;
        const name = Ids__Hotkeys__KeyName(event);
        return name !== '' && Ids__Hotkeys__KeysFor(target, section).includes(name);
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Key the Target's, Whatever Modifiers Are Held? (an arrow while Shift holds a move)
    // ------------------------------------------------------------
    function Ids__Hotkeys__IsBase(event, target, section) {
        if (!event) return false;
        const base = Ids__Hotkeys__BaseKey(event);
        return base !== '' && Ids__Hotkeys__KeysFor(target, section).some((written) => Ids__Hotkeys__LastPart(written) === base);
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Target's Key Held With This Event? (a mouse event's Shift, Alt, Ctrl; or a held Space)
    // ------------------------------------------------------------
    function Ids__Hotkeys__Held(event, target, section) {
        if (!event) return false;
        return Ids__Hotkeys__KeysFor(target, section).some((written) => String(written).split('+').every((part) => {
            const flag = Ids__Hotkeys__MODIFIERS[part];
            return flag ? flag(event) : Ids__Hotkeys__State.Held.has(part);
        }));
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Press or Release the Target's Own Modifier? (Shift pressed while a move is held to an axis)
    // ------------------------------------------------------------
    function Ids__Hotkeys__IsModifierOf(event, target, section) {
        if (!event) return false;
        const pressed = Ids__Hotkeys__MODIFIER_OF[event.key];
        return !!pressed && Ids__Hotkeys__KeysFor(target, section).includes(pressed);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Held-Key Row This Event's Key Is ('Space', 'Alt'), or null
    // ------------------------------------------------------------
    function Ids__Hotkeys__HoldRowOf(event) {
        const base = Ids__Hotkeys__BaseKey(event);
        return Ids__Hotkeys__Rows('Held').find((row) => row.Hotkeys__Binding__Key === base) || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Event the Press or Release of the Key Held for a Target (Space for hold:ids.view.pan)
    // ------------------------------------------------------------
    function Ids__Hotkeys__IsHoldKey(event, target) {
        const row = Ids__Hotkeys__HoldRowOf(event);
        return !!row && row.Hotkeys__Binding__Target === target;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Held Target's Key Down Now (kept by the control mapper)
    // ------------------------------------------------------------
    function Ids__Hotkeys__IsHeldNow(target) {
        return Ids__Hotkeys__KeysFor(target, 'Held').some((key) => Ids__Hotkeys__State.Held.has(key));
    }
    function Ids__Hotkeys__SetHeld(key, held) {
        if (held) Ids__Hotkeys__State.Held.add(key);
        else Ids__Hotkeys__State.Held.delete(key);
    }
    function Ids__Hotkeys__ClearHeld() { Ids__Hotkeys__State.Held.clear(); }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The App-Wide Hotkey Config
    // ------------------------------------------------------------
    export {
        Ids__Hotkeys__URL,
        Ids__Hotkeys__Install,
        Ids__Hotkeys__Document,
        Ids__Hotkeys__SectionNames,
        Ids__Hotkeys__Rows,
        Ids__Hotkeys__BaseKey,
        Ids__Hotkeys__KeyName,
        Ids__Hotkeys__Find,
        Ids__Hotkeys__KeysFor,
        Ids__Hotkeys__KeyFor,
        Ids__Hotkeys__Display,
        Ids__Hotkeys__Fill,
        Ids__Hotkeys__Is,
        Ids__Hotkeys__IsBase,
        Ids__Hotkeys__Held,
        Ids__Hotkeys__IsModifierOf,
        Ids__Hotkeys__HoldRowOf,
        Ids__Hotkeys__IsHoldKey,
        Ids__Hotkeys__IsHeldNow,
        Ids__Hotkeys__SetHeld,
        Ids__Hotkeys__ClearHeld
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
