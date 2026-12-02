// =============================================================================
// TRUEVISION3D - THE 3D MODEL TAB'S HELD KEYS AND TOOL KEYS
// =============================================================================
//
// FILE       : Na__AppUtils__ModelTabKeys__.js
// NAMESPACE  : Na__ModelKeys
// MODULE     : ModelTabKeys
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Answer, from Na__Hotkeys__3dModelTab__.json, which keys move
//              the camera in Orbit, Walk and Fly, and which keys a 3D tool,
//              panel or plan markup editor answers
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - ONE HOME FOR EVERY 3D MODEL TAB KEY (Adam, 02-Dec-2026: "Ensure all
//   hotkey bindings for ALL hotkyes are with a central keybindings Json").
//   The 3D Model tab's file has three live lists:
//     Na__<App>__HotkeysDictionary   - one-press shortcuts (R, B, T, Y, Shift +
//                                      1-3, 1-9, Page Up / Down), dispatched by
//                                      Na__Hotkeys__Manager / the HotkeyHandler.
//     Na__<App>__HeldKeysDictionary  - keys held to move: Orbit's WASD option,
//                                      Walk and Fly (this module).
//     Na__<App>__ToolKeysDictionary  - keys a tool asks about while it is up:
//                                      Escape, Enter, Delete, undo and redo,
//                                      copy and paste, M, Ctrl + D, the plan
//                                      dimension keys and the Alt / Shift holds
//                                      (this module).
//   Editing a key in the file changes what the app does; nothing here or in
//   the modules that ask holds a key of its own except the fallback below.
// - THE SAME MODULE IN BOTH APPS. TrueVision3D and ValeVision3D carry this
//   file byte for byte: the lists are found by their suffix whatever the app
//   prefix, and a tool asks for a tool key by its bare name ('Cancel'), which
//   matches TrueVision__ToolKeys__Cancel and ValeVision__ToolKeys__Cancel alike.
// - THE FALLBACK IS THE FILE. Until the file is handed in, or if it cannot
//   be read, the built-in lists below answer, so a failed fetch changes
//   nothing a person can feel. Na__Test__ModelTabKeys__ fails if the two ever
//   resolve any key differently. The built-in lists hold what BOTH apps
//   bind; a motion only one app has (ValeVision's Orbit Fine and Dolly
//   holds) is in that app's file alone.
// - Dialog keys (Escape and Enter in a dialog or a menu, Tab) and the arrow
//   keys of a slider stay in their own modules, by Adam's choice: the file
//   lists them under Na__Hotkeys__Ui__Reference for reference only.
//
// MATCHING:
// - A one-character key matches either case ('m' and 'M'); a named key
//   (Escape, Delete, ArrowLeft) matches exactly. "Space" is the space bar.
// - A tool key only one app binds (ValeVision's furniture Turn, the Video
//   Studio's CaptureKeyframe and PlayPreview) is in that app's file alone and
//   asked for by its bare name; until the file lands it answers false.
// - CtrlKey true is Ctrl OR Cmd (metaKey), as every tool has always read it.
//   Alt and Shift must be exactly as the record says.
// - A record whose key is itself a modifier (Alt, Shift, Control) is a HOLD:
//   Na__ModelKeys__IsModifierHeld reads it off any event or context carrying
//   altKey / shiftKey / ctrlKey, and Na__ModelKeys__Matches matches its own
//   key press.
// - Held keys are compared as event.key.toLowerCase(), the form the
//   navigation modes have always stored ('w', 'arrowup', ' ', 'shift').
//   The file writes Space as "Space".
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.12, ValeVision3D v2.99.24)
// - Initial release. The held keys of the navigation modes and the tool keys
//   of vegetation, entourage, furnishings, plan labels, plan dimensions and
//   the face, north and drawing-plane picks, read from the 3D Model tab's
//   hotkey file instead of written in each module.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Navigation Modes and Motions
    // ------------------------------------------------------------
    const Na__ModelKeys__MODE_ORBIT = 'Orbit';
    const Na__ModelKeys__MODE_WALK  = 'Walk';
    const Na__ModelKeys__MODE_FLY   = 'Fly';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Tool Key Names (the last stage of each action)
    // ------------------------------------------------------------
    const Na__ModelKeys__TOOL = Object.freeze({
        Cancel            : 'Cancel',                                        // <-- Escape: stop, put down, deselect
        Finish            : 'Finish',                                        // <-- Enter: finish a path
        RemoveLastPoint   : 'RemoveLastPoint',                               // <-- Backspace while a path is drawn
        Delete            : 'Delete',                                        // <-- Delete / Backspace
        Undo              : 'Undo',                                          // <-- Ctrl + Z
        Redo              : 'Redo',                                          // <-- Ctrl + Y / Ctrl + Shift + Z
        Copy              : 'Copy',                                          // <-- Ctrl + C (plan labels)
        Paste             : 'Paste',                                         // <-- Ctrl + V (plan labels)
        Duplicate         : 'Duplicate',                                     // <-- Ctrl + D (people)
        Move              : 'Move',                                          // <-- M (people)
        EraseHold         : 'EraseHold',                                     // <-- Alt held (Bush Tool)
        PlaceDimension    : 'PlaceDimension',                                // <-- D (plan dimensions)
        OrthoToggle       : 'OrthoToggle',                                   // <-- O (plan dimensions)
        AxisLockAcross    : 'AxisLockAcross',                                // <-- Left / Right arrow (plan dimensions)
        AxisLockUp        : 'AxisLockUp',                                    // <-- Up / Down arrow (plan dimensions)
        AxisConstrainHold : 'AxisConstrainHold',                             // <-- Shift held (plan dimensions)
        AxisFreeHold      : 'AxisFreeHold'                                   // <-- Alt held (plan dimensions)
    });
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Built-In Fallback: Held Keys (the file's own list)
    // ------------------------------------------------------------
    const Na__ModelKeys__FALLBACK_HELD = [
        ['Orbit', 'Forward',  ['W', 'ArrowUp']],
        ['Orbit', 'Backward', ['S', 'ArrowDown']],
        ['Orbit', 'Left',     ['A', 'ArrowLeft']],
        ['Orbit', 'Right',    ['D', 'ArrowRight']],
        ['Orbit', 'Up',       ['E']],
        ['Orbit', 'Down',     ['Q']],
        ['Walk',  'Forward',  ['W', 'ArrowUp']],
        ['Walk',  'Backward', ['S', 'ArrowDown']],
        ['Walk',  'Left',     ['A', 'ArrowLeft']],
        ['Walk',  'Right',    ['D', 'ArrowRight']],
        ['Walk',  'Sprint',   ['Shift']],
        ['Fly',   'Forward',  ['W', 'ArrowUp']],
        ['Fly',   'Backward', ['S', 'ArrowDown']],
        ['Fly',   'Left',     ['A', 'ArrowLeft']],
        ['Fly',   'Right',    ['D', 'ArrowRight']],
        ['Fly',   'Ascend',   ['E', 'PageUp', 'Space']],
        ['Fly',   'Descend',  ['Q', 'PageDown', 'C']],
        ['Fly',   'Boost',    ['Shift']],
        ['Fly',   'Slow',     ['Alt']]
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Built-In Fallback: Tool Keys (the file's own list)
    // ------------------------------------------------------------
    // [name, key, ctrl, shift, alt]
    // ------------------------------------------------------------
    const Na__ModelKeys__FALLBACK_TOOL = [
        ['Cancel',            'Escape',     false, false, false],
        ['Finish',            'Enter',      false, false, false],
        ['RemoveLastPoint',   'Backspace',  false, false, false],
        ['Delete',            'Delete',     false, false, false],
        ['Delete',            'Backspace',  false, false, false],
        ['Undo',              'Z',          true,  false, false],
        ['Redo',              'Y',          true,  false, false],
        ['Redo',              'Z',          true,  true,  false],
        ['Copy',              'C',          true,  false, false],
        ['Paste',             'V',          true,  false, false],
        ['Duplicate',         'D',          true,  false, false],
        ['Move',              'M',          false, false, false],
        ['EraseHold',         'Alt',        false, false, false],
        ['PlaceDimension',    'D',          false, false, false],
        ['OrthoToggle',       'O',          false, false, false],
        ['AxisLockAcross',    'ArrowLeft',  false, false, false],
        ['AxisLockAcross',    'ArrowRight', false, false, false],
        ['AxisLockUp',        'ArrowUp',    false, false, false],
        ['AxisLockUp',        'ArrowDown',  false, false, false],
        ['AxisConstrainHold', 'Shift',      false, false, false],
        ['AxisFreeHold',      'Alt',        false, false, false]
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Modifier Key Names
    // ------------------------------------------------------------
    const Na__ModelKeys__MODIFIER_FLAGS = {
        'alt'     : (e) => e.altKey   === true,
        'shift'   : (e) => e.shiftKey === true,
        'control' : (e) => e.ctrlKey  === true || e.metaKey === true,
        'meta'    : (e) => e.metaKey  === true || e.ctrlKey === true
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | The Lists in Force
    // ------------------------------------------------------------
    let Na__ModelKeys__Held   = null;    // <-- Map 'Mode' -> Map 'Motion' -> [lower-case key names]
    let Na__ModelKeys__Tool   = null;    // <-- Map 'Name' -> [{ key, ctrl, shift, alt }]
    let Na__ModelKeys__Source = 'fallback';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building the Lists
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A File Key Name as event.key.toLowerCase() Gives It
    // ------------------------------------------------------------
    function Na__ModelKeys__NormaliseHeldKey(name) {
        const text = String(name || '');
        if (text.toLowerCase() === 'space') return ' ';                      // <-- event.key for the space bar is ' '
        return text.toLowerCase();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Held Key Map From [mode, motion, keys] Rows
    // ------------------------------------------------------------
    function Na__ModelKeys__BuildHeld(rows) {
        const held = new Map();
        rows.forEach(([mode, motion, keys]) => {
            if (!held.has(mode)) held.set(mode, new Map());
            const motions = held.get(mode);
            const list    = motions.get(motion) || [];
            (keys || []).forEach((k) => {
                const name = Na__ModelKeys__NormaliseHeldKey(k);
                if (name && list.indexOf(name) === -1) list.push(name);
            });
            motions.set(motion, list);
        });
        return held;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Tool Key Map From [name, key, ctrl, shift, alt] Rows
    // ------------------------------------------------------------
    function Na__ModelKeys__BuildTool(rows) {
        const tool = new Map();
        rows.forEach(([name, key, ctrl, shift, alt]) => {
            if (!name || !key) return;
            if (!tool.has(name)) tool.set(name, []);
            const k = String(key).toLowerCase() === 'space' ? ' ' : String(key);   // <-- The file writes the space bar as "Space"
            tool.get(name).push({ key : k, ctrl : !!ctrl, shift : !!shift, alt : !!alt });
        });
        return tool;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find a List in the File by Its Suffix
    // ------------------------------------------------------------
    function Na__ModelKeys__FindList(config, suffix) {
        if (!config || typeof config !== 'object') return null;
        const name = Object.keys(config).find((k) => k.endsWith(suffix));
        return (name && Array.isArray(config[name])) ? config[name] : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Last Stage of an Action ('TrueVision__ToolKeys__Cancel' -> 'Cancel')
    // ------------------------------------------------------------
    function Na__ModelKeys__ToolName(action) {
        const parts = String(action || '').split('__');
        return parts[parts.length - 1];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make Sure Something Answers
    // ------------------------------------------------------------
    function Na__ModelKeys__Ensure() {
        if (!Na__ModelKeys__Held) Na__ModelKeys__Held = Na__ModelKeys__BuildHeld(Na__ModelKeys__FALLBACK_HELD);
        if (!Na__ModelKeys__Tool) Na__ModelKeys__Tool = Na__ModelKeys__BuildTool(Na__ModelKeys__FALLBACK_TOOL);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Loading
// -----------------------------------------------------------------------------

    // FUNCTION | Take the 3D Model Tab's Hotkey File
    // ------------------------------------------------------------
    // config: the parsed Na__Hotkeys__3dModelTab__.json. A list the file does
    // not carry keeps what was in force (the fallback at first).
    // ------------------------------------------------------------
    function Na__ModelKeys__ApplyConfig(config) {
        Na__ModelKeys__Ensure();
        const heldRows = Na__ModelKeys__FindList(config, '__HeldKeysDictionary');
        const toolRows = Na__ModelKeys__FindList(config, '__ToolKeysDictionary');

        if (heldRows) {
            Na__ModelKeys__Held = Na__ModelKeys__BuildHeld(heldRows.map((r) => [
                r.Na__HeldKey__Mode, r.Na__HeldKey__Motion, r.Na__HeldKey__Keys
            ]));
        }
        if (toolRows) {
            Na__ModelKeys__Tool = Na__ModelKeys__BuildTool(toolRows.map((r) => [
                Na__ModelKeys__ToolName(r.Na__Hotkey__Action), r.Na__Hotkey__Key,
                r.Na__Hotkey__CtrlKey, r.Na__Hotkey__ShiftKey, r.Na__Hotkey__AltKey
            ]));
        }
        Na__ModelKeys__Source = (heldRows || toolRows) ? 'file' : Na__ModelKeys__Source;
        return { held : !!heldRows, tool : !!toolRows };
    }
    // ------------------------------------------------------------


    // FUNCTION | Fetch the File and Take It (for an app that does not hold it already)
    // ------------------------------------------------------------
    async function Na__ModelKeys__Load(url) {
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return Na__ModelKeys__ApplyConfig(await response.json());
        } catch (error) {
            console.warn('[ModelTabKeys] The 3D Model tab key file could not be read; the built-in keys answer -', error);
            Na__ModelKeys__Ensure();
            return { held : false, tool : false };
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Where the Lists in Force Came From ('file' or 'fallback')
    // ------------------------------------------------------------
    function Na__ModelKeys__GetSource() {
        return Na__ModelKeys__Source;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Held Keys (Orbit, Walk, Fly)
// -----------------------------------------------------------------------------

    // FUNCTION | A Key Event's Name as the Held Keys Store It
    // ------------------------------------------------------------
    function Na__ModelKeys__HeldKeyName(event) {
        return String((event && event.key) || '').toLowerCase();
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Key Bound to Any Motion of the Mode?
    // ------------------------------------------------------------
    function Na__ModelKeys__IsHeldKey(mode, keyName) {
        Na__ModelKeys__Ensure();
        const motions = Na__ModelKeys__Held.get(mode);
        if (!motions) return false;
        for (const keys of motions.values()) {
            if (keys.indexOf(keyName) !== -1) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Key of This Motion Down in the Key State?
    // ------------------------------------------------------------
    // keyState: the mode's own { 'w': true, 'arrowup': false, ... }
    // ------------------------------------------------------------
    function Na__ModelKeys__IsHeld(keyState, mode, motion) {
        Na__ModelKeys__Ensure();
        const motions = Na__ModelKeys__Held.get(mode);
        const keys    = motions ? motions.get(motion) : null;
        if (!keys || !keyState) return false;
        return keys.some((k) => keyState[k] === true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Is Any Key of the Mode Down?
    // ------------------------------------------------------------
    function Na__ModelKeys__AnyHeld(keyState, mode) {
        Na__ModelKeys__Ensure();
        const motions = Na__ModelKeys__Held.get(mode);
        if (!motions || !keyState) return false;
        for (const keys of motions.values()) {
            if (keys.some((k) => keyState[k] === true)) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Keys of One Motion, as Stored ('w', 'arrowup')
    // ------------------------------------------------------------
    function Na__ModelKeys__HeldKeysOf(mode, motion) {
        Na__ModelKeys__Ensure();
        const motions = Na__ModelKeys__Held.get(mode);
        return motions && motions.get(motion) ? motions.get(motion).slice() : [];
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Stored Key Name a Modifier ('alt', 'shift', 'control', 'meta')?
    // ------------------------------------------------------------
    function Na__ModelKeys__IsModifierKeyName(keyName) {
        return !!Na__ModelKeys__MODIFIER_FLAGS[String(keyName || '').toLowerCase()];
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Modifier Key of This Motion Down, by the Event's Own Flags?
    // ------------------------------------------------------------
    // For a motion held on a modifier and read off altKey / shiftKey / ctrlKey
    // on every key event (ValeVision's Orbit: Fine on Alt, Dolly on Shift), so
    // a modifier pressed while the window had no focus still counts. A motion
    // only one app's file lists (as those two) is not in the built-in lists:
    // until the file lands it answers false.
    // ------------------------------------------------------------
    function Na__ModelKeys__IsMotionModifierDown(source, mode, motion) {
        if (!source) return false;
        return Na__ModelKeys__HeldKeysOf(mode, motion).some((k) => {
            const flag = Na__ModelKeys__MODIFIER_FLAGS[k];
            return flag ? flag(source) : false;
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Tool Keys
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Does One Record Match the Event?
    // ------------------------------------------------------------
    function Na__ModelKeys__RecordMatches(event, record) {
        const eventKey = String(event.key || '');
        const want     = record.key;
        const flag     = Na__ModelKeys__MODIFIER_FLAGS[want.toLowerCase()];
        if (flag) return eventKey.toLowerCase() === want.toLowerCase();      // <-- A hold: its own press, whatever the flags say

        const keyMatch = (want.length === 1 && eventKey.length === 1)
            ? eventKey.toLowerCase() === want.toLowerCase()
            : eventKey === want;
        if (!keyMatch) return false;

        const ctrl = event.ctrlKey === true || event.metaKey === true;       // <-- Cmd counts as Ctrl
        return ctrl === record.ctrl
            && (event.shiftKey === true) === record.shift
            && (event.altKey   === true) === record.alt;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Key Event the Named Tool Key?
    // ------------------------------------------------------------
    // name: a Na__ModelKeys__TOOL value ('Cancel'), or a whole action string.
    // ------------------------------------------------------------
    function Na__ModelKeys__Matches(event, name) {
        if (!event) return false;
        Na__ModelKeys__Ensure();
        const records = Na__ModelKeys__Tool.get(Na__ModelKeys__ToolName(name));
        return !!records && records.some((r) => Na__ModelKeys__RecordMatches(event, r));
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Named Hold's Modifier Down?
    // ------------------------------------------------------------
    // source: a key or pointer event, or any { altKey, shiftKey, ctrlKey }.
    // ------------------------------------------------------------
    function Na__ModelKeys__IsModifierHeld(source, name) {
        if (!source) return false;
        Na__ModelKeys__Ensure();
        const records = Na__ModelKeys__Tool.get(Na__ModelKeys__ToolName(name)) || [];
        return records.some((r) => {
            const flag = Na__ModelKeys__MODIFIER_FLAGS[r.key.toLowerCase()];
            return flag ? flag(source) : false;
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | The Keys Bound to a Tool Key, as Labels ('Ctrl + Z')
    // ------------------------------------------------------------
    function Na__ModelKeys__LabelsOf(name) {
        Na__ModelKeys__Ensure();
        const records = Na__ModelKeys__Tool.get(Na__ModelKeys__ToolName(name)) || [];
        return records.map((r) => {
            const parts = [];
            if (r.ctrl)  parts.push('Ctrl');
            if (r.alt)   parts.push('Alt');
            if (r.shift) parts.push('Shift');
            parts.push(r.key === ' ' ? 'Space' : (r.key.length === 1 ? r.key.toUpperCase() : r.key));
            return parts.join(' + ');
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Model Tab Keys API
    // ------------------------------------------------------------
    export {
        Na__ModelKeys__MODE_ORBIT,
        Na__ModelKeys__MODE_WALK,
        Na__ModelKeys__MODE_FLY,
        Na__ModelKeys__TOOL,
        Na__ModelKeys__FALLBACK_HELD,
        Na__ModelKeys__FALLBACK_TOOL,
        Na__ModelKeys__ApplyConfig,
        Na__ModelKeys__Load,
        Na__ModelKeys__GetSource,
        Na__ModelKeys__HeldKeyName,
        Na__ModelKeys__IsHeldKey,
        Na__ModelKeys__IsHeld,
        Na__ModelKeys__AnyHeld,
        Na__ModelKeys__HeldKeysOf,
        Na__ModelKeys__IsModifierKeyName,
        Na__ModelKeys__IsMotionModifierDown,
        Na__ModelKeys__Matches,
        Na__ModelKeys__IsModifierHeld,
        Na__ModelKeys__LabelsOf
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
