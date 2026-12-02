// =============================================================================
// TRUEVISION3D - TEST - THE 3D MODEL TAB'S KEYS COME FROM ITS HOTKEY FILE
// =============================================================================
//
// FILE       : Na__Test__ModelTabKeys__.test.mjs
// NAMESPACE  : Na__Test
// MODULE     : Model Tab Keys Test
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Prove the built-in fallback and the file answer every key alike,
//              that the matching rules hold, and that Shift + 1 / 2 / 3 pick
//              Orbit, Walk and Fly on any layout
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - THE FALLBACK IS THE FILE. Na__AppUtils__ModelTabKeys__ answers from its
//   built-in lists until the file is handed in. Two instances are loaded, one
//   given the file and one left on the fallback, and every held key of every
//   mode, and every tool key against a battery of key events, must answer the
//   same in both. Editing the file without the fallback (or the other way
//   round) fails here.
// - THE RULES. A letter matches either case; a named key exactly; Ctrl is
//   Ctrl or Cmd; Shift and Alt exactly; a hold (Alt, Shift) reads its flag
//   off any event or context.
// - THE SHIFT DIGITS. The 3D Model tab's one-press dictionary, through the
//   real Na__Hotkeys__Manager, turns Shift + 1 / 2 / 3 into Orbit, Walk and
//   Fly whatever character the layout reports ('!', '"' or '@', '£' or '#'),
//   and leaves the unshifted 1-9 to the scene jumps.
// - Both apps carry this test and the module unchanged: the lists are found
//   by suffix, so it reads TrueVision's file here and ValeVision's there.
//
// USAGE:
//     node 80__Testing__PrototypeEnvironment/Na__Test__ModelTabKeys__.test.mjs
//
//   Exit 0 = every check passed. Exit 1 = at least one did not.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 0.0.1
// - Written with Na__AppUtils__ModelTabKeys__ 0.0.1 (TrueVision3D v2.190.12,
//   ValeVision3D v2.99.24).
//
// =============================================================================

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';


// -----------------------------------------------------------------------------
// REGION | Paths and a Browser Just Big Enough
// -----------------------------------------------------------------------------

    const HERE     = dirname(fileURLToPath(import.meta.url));
    const APP      = resolve(HERE, '..');
    const MODULES  = resolve(APP, '02__Src__AppModules');
    const KEYS_URL = pathToFileURL(resolve(MODULES, '03__AppUtils/Na__AppUtils__ModelTabKeys__.js')).href;
    const FILE     = resolve(MODULES, '02__AppData/Na__Hotkeys__3dModelTab__.json');

    const listeners = [];
    globalThis.window   = { addEventListener(type, fn) { if (type === 'keydown') listeners.push(fn); }, removeEventListener() {}, dispatchEvent() {} };
    globalThis.document = { activeElement : null, getElementById : () => null, querySelectorAll : () => [] };
    globalThis.fetch    = async () => ({ ok : true, json : async () => JSON.parse(readFileSync(FILE, 'utf-8')) });

    function ev(key, opts = {}) {
        return { key, code : opts.code || '', ctrlKey : !!opts.ctrl, metaKey : !!opts.meta, shiftKey : !!opts.shift, altKey : !!opts.alt, preventDefault() {}, stopPropagation() {} };
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Checks
// -----------------------------------------------------------------------------

    let failures = 0;
    function check(name, got, want) {
        const ok = JSON.stringify(got) === JSON.stringify(want);
        if (!ok) failures++;
        console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}`);
    }

    const config   = JSON.parse(readFileSync(FILE, 'utf-8'));
    const fromFile = await import(KEYS_URL + '?file');
    const fallback = await import(KEYS_URL + '?fallback');
    const applied  = fromFile.Na__ModelKeys__ApplyConfig(config);

    console.log('THE FILE CARRIES BOTH LISTS');
    check('held keys list found', applied.held, true);
    check('tool keys list found', applied.tool, true);
    check('source is the file', fromFile.Na__ModelKeys__GetSource(), 'file');
    check('the other instance is on its fallback', fallback.Na__ModelKeys__GetSource(), 'fallback');

    console.log('HELD KEYS: FILE AND FALLBACK AGREE');
    // Every motion the built-in list holds (what both apps bind) must have the
    // file's keys exactly. A motion only this app's file lists is allowed and
    // named (ValeVision's Orbit Fine and Dolly holds).
    const heldRows   = config[Object.keys(config).find((k) => k.endsWith('__HeldKeysDictionary'))];
    const shared     = new Set(fromFile.Na__ModelKeys__FALLBACK_HELD.map(([m, n]) => m + '/' + n));
    const fileOnly   = [...new Set(heldRows.map((r) => r.Na__HeldKey__Mode + '/' + r.Na__HeldKey__Motion))].filter((k) => !shared.has(k));
    const heldDiffs  = [...shared].filter((k) => {
        const [mode, motion] = k.split('/');
        return JSON.stringify(fromFile.Na__ModelKeys__HeldKeysOf(mode, motion)) !== JSON.stringify(fallback.Na__ModelKeys__HeldKeysOf(mode, motion));
    });
    check(`every shared motion (${shared.size}) has the same keys in both`, heldDiffs, []);
    console.log(`  info  motions only this app's file lists: ${fileOnly.length ? fileOnly.join(', ') : 'none'}`);
    check('a file-only motion is a modifier hold, read off the event', fileOnly.every((k) => { const [m, n] = k.split('/'); return fromFile.Na__ModelKeys__HeldKeysOf(m, n).every(fromFile.Na__ModelKeys__IsModifierKeyName); }), true);
    check('Fly ascends on Space', fromFile.Na__ModelKeys__IsHeld({ ' ' : true }, 'Fly', 'Ascend'), true);
    check('Walk sprints on Shift', fromFile.Na__ModelKeys__IsHeld({ shift : true }, 'Walk', 'Sprint'), true);
    check('Orbit has no Sprint', fromFile.Na__ModelKeys__IsHeld({ shift : true }, 'Orbit', 'Sprint'), false);
    check('AnyHeld sees arrow up in Orbit', fromFile.Na__ModelKeys__AnyHeld({ arrowup : true }, 'Orbit'), true);

    console.log('TOOL KEYS: FILE AND FALLBACK AGREE');
    const NAMES  = Object.values(fromFile.Na__ModelKeys__TOOL);
    const EVENTS = [];
    for (const key of ['Escape', 'Enter', 'Delete', 'Backspace', 'z', 'Z', 'y', 'c', 'v', 'd', 'D', 'm', 'M', 'o', 'Alt', 'Shift', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'x', 'Tab']) {
        for (const ctrl of [false, true]) for (const shift of [false, true]) for (const alt of [false, true]) EVENTS.push(ev(key, { ctrl, shift, alt }));
        EVENTS.push(ev(key, { meta : true }));
    }
    let toolDiffs = 0;
    for (const name of NAMES) for (const e of EVENTS) {
        if (fromFile.Na__ModelKeys__Matches(e, name) !== fallback.Na__ModelKeys__Matches(e, name)) toolDiffs++;
        if (fromFile.Na__ModelKeys__IsModifierHeld(e, name) !== fallback.Na__ModelKeys__IsModifierHeld(e, name)) toolDiffs++;
    }
    check(`${NAMES.length} tool keys over ${EVENTS.length} key events answer alike`, toolDiffs, 0);
    const fileNames = new Set(config[Object.keys(config).find((k) => k.endsWith('__ToolKeysDictionary'))].map((r) => r.Na__Hotkey__Action.split('__').pop()));
    console.log(`  info  tool keys only this app's file lists: ${[...fileNames].filter((n) => !NAMES.includes(n)).join(', ') || 'none'}`);
    check('every shared tool key name is in the file', NAMES.filter((n) => !fileNames.has(n)), []);

    console.log('THE RULES');
    const K = fromFile;
    const T = K.Na__ModelKeys__TOOL;
    check('Escape cancels', K.Na__ModelKeys__Matches(ev('Escape'), T.Cancel), true);
    check('Shift + Escape does not', K.Na__ModelKeys__Matches(ev('Escape', { shift : true }), T.Cancel), false);
    check('Ctrl + Z undoes', K.Na__ModelKeys__Matches(ev('z', { ctrl : true }), T.Undo), true);
    check('Cmd + Z undoes', K.Na__ModelKeys__Matches(ev('z', { meta : true }), T.Undo), true);
    check('Ctrl + Shift + Z redoes, never undoes', [K.Na__ModelKeys__Matches(ev('Z', { ctrl : true, shift : true }), T.Redo), K.Na__ModelKeys__Matches(ev('Z', { ctrl : true, shift : true }), T.Undo)], [true, false]);
    check('Ctrl + Alt + Z is neither (AltGr)', K.Na__ModelKeys__Matches(ev('z', { ctrl : true, alt : true }), T.Undo), false);
    check('M and m move; Ctrl + M does not', [K.Na__ModelKeys__Matches(ev('M'), T.Move), K.Na__ModelKeys__Matches(ev('m'), T.Move), K.Na__ModelKeys__Matches(ev('m', { ctrl : true }), T.Move)], [true, true, false]);
    check('D places a dimension, Ctrl + D duplicates', [K.Na__ModelKeys__Matches(ev('d'), T.PlaceDimension), K.Na__ModelKeys__Matches(ev('d'), T.Duplicate), K.Na__ModelKeys__Matches(ev('d', { ctrl : true }), T.Duplicate)], [true, false, true]);
    check('Delete and Backspace both delete', [K.Na__ModelKeys__Matches(ev('Delete'), T.Delete), K.Na__ModelKeys__Matches(ev('Backspace'), T.Delete)], [true, true]);
    check('the Alt press is the erase hold', K.Na__ModelKeys__Matches(ev('Alt', { alt : true }), T.EraseHold), true);
    check('a pointer with Alt down erases', K.Na__ModelKeys__IsModifierHeld({ altKey : true }, T.EraseHold), true);
    check('a drag with Shift down constrains', K.Na__ModelKeys__IsModifierHeld({ shiftKey : true }, T.AxisConstrainHold), true);
    check('a drag with Alt down is free', K.Na__ModelKeys__IsModifierHeld({ altKey : true }, T.AxisFreeHold), true);
    check('labels read as the help panel writes them', K.Na__ModelKeys__LabelsOf(T.Redo), ['Ctrl + Y', 'Ctrl + Shift + Z']);
    check('a whole action string works too', K.Na__ModelKeys__Matches(ev('Escape'), 'AnyApp__ToolKeys__Cancel'), true);

    console.log('SHIFT + 1 / 2 / 3 PICK ORBIT, WALK AND FLY');
    const managerPath = existsSync(resolve(MODULES, '10__NavigationAndCameras/Na__Hotkeys__Manager.js'))
        ? resolve(MODULES, '10__NavigationAndCameras/Na__Hotkeys__Manager.js')
        : resolve(MODULES, '03__AppUtils/Na__AppUtils__ValeVision__HotkeyHandler__.js');
    const manager = await import(pathToFileURL(managerPath).href);
    const dictKey = Object.keys(config).find((k) => k.endsWith('__HotkeysDictionary'));
    const fired   = [];
    const actions = {};
    config[dictKey].forEach((b) => { actions[b.Na__Hotkey__Action] = () => fired.push(b.Na__Hotkey__Action.split('__').pop()); });
    if (manager.Na__Hotkeys__Initialize) manager.Na__Hotkeys__Initialize(actions, config);
    else { manager.Na__ValeVision__HotkeyHandler__Initialize(actions); await new Promise((r) => setTimeout(r, 30)); }
    const press = (e) => { fired.length = 0; listeners[listeners.length - 1](e); return fired[0] || null; };
    check('UK Shift + 1 (!) is Orbit',  press(ev('!', { code : 'Digit1', shift : true })), 'SetOrbitMode');
    check('UK Shift + 2 (") is Walk',   press(ev('"', { code : 'Digit2', shift : true })), 'SetWalkMode');
    check('US Shift + 2 (@) is Walk',   press(ev('@', { code : 'Digit2', shift : true })), 'SetWalkMode');
    check('UK Shift + 3 (£) is Fly',    press(ev('£', { code : 'Digit3', shift : true })), 'SetFlyMode');
    check('US Shift + 3 (#) is Fly',    press(ev('#', { code : 'Digit3', shift : true })), 'SetFlyMode');
    check('1 is still scene 1',         press(ev('1', { code : 'Digit1' })), 'GoToScene1');
    check('B, T and Y still switch',    [press(ev('b', { code : 'KeyB' })), press(ev('t', { code : 'KeyT' })), press(ev('y', { code : 'KeyY' }))], ['SetOrbitMode', 'SetWalkMode', 'SetFlyMode']);
    check('Shift + 4 does nothing',     press(ev('$', { code : 'Digit4', shift : true })), null);

// endregion -------------------------------------------------------------------


    if (failures) { console.log('  ' + failures + ' check(s) FAILED'); process.exit(1); }
    console.log('  Every check passed.');
    process.exit(0);
