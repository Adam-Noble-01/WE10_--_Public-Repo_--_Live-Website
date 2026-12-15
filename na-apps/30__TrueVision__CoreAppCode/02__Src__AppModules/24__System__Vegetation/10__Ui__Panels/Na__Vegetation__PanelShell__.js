// =============================================================================
// TRUEVISION3D - VEGETATION - THE DEV PANELS' SHELL
// =============================================================================
//
// FILE       : Na__Vegetation__PanelShell__.js
// NAMESPACE  : Na__VegShell
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : What every vegetation dev panel shares: the floating panel itself, its
//              rows and sliders, Save Vegetation, Undo and Redo, and the close guard
// CREATED    : 04-Nov-2026
//
// DESCRIPTION:
// - THE DEMO'S PANELS, IN THE APP. White panels floating over the model, as the look Adam
//   agreed in the prototype. An author's only: nothing here loads for anybody else.
// - SAVE IS A BUTTON (plan, D18): "as Save Drawing: red when changed, syncing, green".
//   Every panel shows the same state, because they are all one object. Tools change the
//   object freely, and undo works, until somebody means it.
// - CLOSING WITH UNSAVED CHANGES ASKS FIRST, with the browser's own question.
// - A PANEL OPENING ON THE RIGHT SHUTS TOOLS & SETTINGS: it would sit on the menu. The panel on
//   the left is opened by unfolding Vegetation in that menu (Adam, 06-Nov-2026), so it leaves the
//   menu as it is, and says when it closes so the menu's section folds with it.
// - AN UNDONE STEP BRINGS THE PICTURE BACK INTO LINE through the runtime, whichever panel
//   the key was pressed in.
//
// INTEGRATION:
// - Styles: ./Na__Vegetation__Styles__Panels__.css, added to the page on first use.
// - Used by ./Na__Vegetation__AssetBrowser__.js, ./Na__Vegetation__LineworkPanel__.js,
//   ./Na__Vegetation__PaletteEditor__.js and the tools in ../20__System__Tools.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 24__System__Vegetation/10__Ui__Panels/Na__Vegetation__PanelShell__.js (ValeVision3D v2.99.43)
// - Ported on     : 15-Dec-2026 for TrueVision3D v2.190.36
// - Parity        : identical (header, default window title and the Entourage folder's number apart)
// - Divergences   : none in behaviour. Entourage is 28__System__Entourage in TrueVision (its 23
//                   is Scene Sync); the vegetation and entourage READMEs list what differs around it.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.9.1 (TrueVision3D v2.190.46, ValeVision3D v2.99.60)
// - Bumped default twin pop-out fallback width from 1160 px to 1260 px for the top-bar
//   tool switcher including Visual Settings.
//
// 15-Dec-2026 - Version 1.9.0 (TrueVision3D v2.190.44, ValeVision3D v2.99.52)
// - Adds a top-header tab slot (.na-veg-panel__tab-slot) and compact stacked
//   title/subtitle block (.na-veg-panel__title-stack) so twin-panel windows
//   host high-visibility tool tabs in the top bar and give the right pane full
//   vertical height; bumps default twin pop-out width to 1160 px.
//
// 15-Dec-2026 - Version 1.8.0 (TrueVision3D v2.190.43, ValeVision3D v2.99.51)
// - Persistent Save-State indicator pill in every Vegetation panel header
//   ("Saved", "Saving...", "Unsaved Changes"), always visible in both popped-out
//   and docked layouts, plus SAVE_STATE_EVENT for the Tools & Settings row.
// - Guarded Close (Na__VegShell__RequestClose), OS pop-out window close guard,
//   and Project Hub / breadcrumb leave guard using Na__Vegetation__UnsavedModal__.
//
// 15-Dec-2026 - Version 1.7.0 (ValeVision3D v2.99.43)
// - Pop-out window support via Na__DevTools__PopOutWindow__.js (popped out by
//   default for the twin-panel Vegetation browser, with Dock / Pop Out toggle,
//   subtitle, status pill, footer tally and pop-out keyboard forwarding).
//
// 02-Dec-2026 - Version 1.6.2 (TrueVision3D v2.190.12, ValeVision3D v2.99.24)
// - Undo and redo are the 3D Model tab file's Undo and Redo tool keys
//   (Na__AppUtils__ModelTabKeys__), not letters written here. Same keys:
//   Ctrl + Z, Ctrl + Y and Ctrl + Shift + Z, Cmd as Ctrl.
//
// 13-Nov-2026 - Version 1.6.1 (ValeVision3D v2.98.4)
// - Save Vegetation's hover text: it saves Show Vegetation and Transparency as everyone will open it.
//
// 11-Nov-2026 - Version 1.6.0 (ValeVision3D v2.96.0)
// - A staff save goes straight in: Save Vegetation says so. Saved before a drawing opens (Na__Vegetation__).
//
// 11-Nov-2026 - Version 1.5.0 (ValeVision3D v2.94.2)
// - Undo, Redo and Save Vegetation carry graphics (AddGlyph), in the words' own colour.
//
// 06-Nov-2026 - Version 1.4.0 (ValeVision3D v2.91.0)
// - A panel can carry an icon in its title and be the dropdown sections' panel. Only a panel on the
//   right shuts Tools & Settings. Closing a panel says so (CLOSED_EVENT).
//
// 05-Nov-2026 - Version 1.3.0 (ValeVision3D v2.89.0)
// - A save tells an Employee that it waits for an admin. AfterReplaced brings the picture, the undo steps and the panels into line when somebody else's work comes back. The right-click menu's stylesheet is added too.
//
// 05-Nov-2026 - Version 1.2.0 (ValeVision3D v2.88.0)
// - One panel a side across plants and people: each shell says when it opens one, and closes its own on that side when the other does. An undo key taken by one is not taken again by the other.
//
// 04-Nov-2026 - Version 1.1.0 (ValeVision3D v2.86.0)
// - PlantScaleSlider, the one Plant scale row every panel has, its range from the config.
//
// 04-Nov-2026 - Version 1.0.0 (ValeVision3D v2.85.0)
// - Initial build: Stage 4 of ValeVision__PLAN__VegetationSystem__.md.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Vegetation's Data and Keyboard Scope
    // ------------------------------------------------------------
    import {
        Na__VegData__DIRTY_EVENT,
        Na__VegData__IsDirty,
        Na__VegData__SetDirty,
        Na__VegData__Save,
        Na__VegData__LoadConfig
    } from '../02__Core__Data/Na__Vegetation__SceneData__.js';
    import {
        Na__VegHist__EVENT,
        Na__VegHist__Reset,
        Na__VegHist__Push,
        Na__VegHist__Undo,
        Na__VegHist__Redo,
        Na__VegHist__CanUndo,
        Na__VegHist__CanRedo
    } from '../02__Core__Data/Na__Vegetation__History__.js';
    import {
        Na__VegRun__SyncPlants,
        Na__VegRun__ApplyLineRules,
        Na__VegRun__GetSceneData
    } from '../03__System__SceneLayer/Na__Vegetation__Runtime__.js';
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__TOOL, Na__ModelKeys__Matches } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    import { Na__KeyScope__Is, Na__KeyScope__MODEL, Na__KeyScope__IsTypingTarget } from '../../03__AppUtils/Na__AppUtils__KeyScope__.js';
    import {
        Na__DevWin__Open,
        Na__DevWin__Close,
        Na__DevWin__IsOpen,
        Na__DevWin__Focus,
        Na__DevWin__GetPreference,
        Na__DevWin__SetPreference
    } from '../../70__System__DevTools/Na__DevTools__PopOutWindow__.js';
    import { Na__SceneChanges__AddStyles } from '../../22__System__SceneAssets/Na__SceneAssets__ChangesPanel__.js';
    import { Na__SceneTwin__PopOutIcon, Na__SceneTwin__DockIcon } from '../../22__System__SceneAssets/Na__SceneAssets__TwinWindow__.js';
    import { Na__VegTools__ForwardKey } from '../20__System__Tools/Na__Vegetation__ToolHost__.js';
    import { Na__VegModal__AskUnsaved, Na__VegModal__CloseActiveIn } from './Na__Vegetation__UnsavedModal__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Stylesheet, and How Long Saved Stays Green
    // ------------------------------------------------------------
    const Na__VegShell__STYLES_URL = new URL('./Na__Vegetation__Styles__Panels__.css', import.meta.url);
    const Na__VegShell__MENU_STYLES_URL = new URL('../../28__System__Entourage/10__Ui__Panels/Na__Entourage__Styles__Panels__.css', import.meta.url);   // <-- The right-click menu is the people's
    const Na__VegShell__SAVED_MS   = 2000;
    const Na__VegShell__OPENING_EVENT    = 'na-asset-panel-opening';           // <-- Entourage's shell says and hears this too: one panel a side, whoever opened it
    const Na__VegShell__CLOSED_EVENT     = 'na-vegetation-panel-closed';       // <-- detail { id, side }: the menu section folds when the panel on the left goes
    const Na__VegShell__SAVE_STATE_EVENT = 'na-vegetation-save-state';         // <-- detail { state : 'saved' | 'saving' | 'dirty' }: Tools & Settings badge listens
    const Na__VegShell__REOPEN_EVENT     = 'na-vegetation-reopen-requested';   // <-- Fired synchronously from Keep Editing after an OS pop-out window close
    const Na__VegShell__MAIN_PANEL_ID    = 'naVegetationAssetsPanel';
    const Na__VegShell__LEAVE_SELECTOR   = '#pvHubButton, #naBreadcrumbGalleryLink, #naBreadcrumbProjectLink';
    const Na__VegShell__OWNER            = 'vegetation';
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Open Panels and the Buttons Showing Save State
    // ------------------------------------------------------------
    const Na__VegShell__State = {
        context            : null,
        config             : null,
        prepared           : false,
        sceneData          : null,                                             // <-- The object the undo steps belong to
        panels             : new Map(),                                        // <-- id -> { root, onClose }
        saveButtons        : new Set(),
        saveBadges         : new Set(),                                        // <-- Persistent Saved / Saving... / Unsaved Changes header pills
        undoButtons        : new Set(),
        redoButtons        : new Set(),
        saving             : false,
        savePromise        : null,
        savedUntil         : 0,
        savedTimer         : 0,
        prompting          : false,
        bypassBeforeUnload : false,
        pageUnloading      : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Elements
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Make an Element
    // ------------------------------------------------------------
    function Na__VegShell__El(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make a Small Button
    // ------------------------------------------------------------
    function Na__VegShell__Button(text, className, onClick, title) {
        const button = Na__VegShell__El('button', 'na-veg-btn' + (className ? ' ' + className : ''), text);
        button.type = 'button';
        if (title) button.title = title;
        if (onClick) button.addEventListener('click', onClick);
        return button;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put a Graphic Before a Button's Words
    // ------------------------------------------------------------
    // Adam, 11-Nov-2026: "Undo (Add graphic)  Redo (Add graphic)   Save Vegetation (Add graphic)".
    // name: 'undo', 'redo' or 'save', a class in the panels' stylesheet that masks the Tools menu's
    // icon over the words' own colour, so it is white on the red Save and as faint as the words
    // when the button cannot be used. The words go in a span of their own, for PaintSave.
    // ------------------------------------------------------------
    function Na__VegShell__AddGlyph(button, name) {
        const label = Na__VegShell__El('span', 'na-veg-btn__label', button.textContent);
        const glyph = Na__VegShell__El('span', 'na-veg-glyph na-veg-glyph--' + name);
        glyph.setAttribute('aria-hidden', 'true');
        button.textContent = '';
        button.appendChild(glyph);
        button.appendChild(label);
        button.classList.add('na-veg-btn--glyph');
        return button;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Slider with Its Name and Value
    // ------------------------------------------------------------
    // options: { label, min, max, step, value, format, onInput, onChange, title }
    // Returns { row, input, setValue }.
    // ------------------------------------------------------------
    function Na__VegShell__Slider(options) {
        const format = options.format || ((value) => Number(value).toFixed(2));
        const row    = Na__VegShell__El('label', 'na-veg-slider');
        if (options.title) row.title = options.title;
        const top = Na__VegShell__El('div', 'na-veg-slider__top');
        top.appendChild(Na__VegShell__El('span', 'na-veg-slider__label', options.label));
        const readout = Na__VegShell__El('span', 'na-veg-slider__value');
        top.appendChild(readout);
        row.appendChild(top);

        const input = Na__VegShell__El('input', 'na-veg-slider__input');
        input.type = 'range';
        input.min  = options.min;
        input.max  = options.max;
        input.step = options.step;

        const setValue = (value) => {
            input.value = value;
            readout.textContent = format(Number(value));
        };
        setValue(options.value);

        input.addEventListener('input', () => {
            readout.textContent = format(Number(input.value));
            if (options.onInput) options.onInput(Number(input.value));
        });
        input.addEventListener('change', () => {
            if (options.onChange) options.onChange(Number(input.value));
        });
        row.appendChild(input);
        return { row, input, setValue };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Plant Scale Slider, Whichever Panel It Is In
    // ------------------------------------------------------------
    // options: { label, value, title, onInput, onChange }. The range is the config's.
    // ------------------------------------------------------------
    function Na__VegShell__PlantScaleSlider(options) {
        const config = Na__VegShell__Config().Vegetation__DevTools__Config;
        return Na__VegShell__Slider({
            label    : options.label || 'Plant scale',
            title    : options.title,
            min      : config.Vegetation__DevTools__PlantScaleMin,
            max      : config.Vegetation__DevTools__PlantScaleMax,
            step     : config.Vegetation__DevTools__PlantScaleStep,
            value    : options.value > 0 ? options.value : 1,
            format   : (value) => Number(value).toFixed(2),
            onInput  : options.onInput,
            onChange : options.onChange
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Tick Box with Its Name
    // ------------------------------------------------------------
    function Na__VegShell__Tick(label, checked, onChange, title) {
        const row = Na__VegShell__El('label', 'na-veg-tick');
        if (title) row.title = title;
        const input = Na__VegShell__El('input', 'na-veg-tick__input');
        input.type = 'checkbox';
        input.checked = checked === true;
        input.addEventListener('change', () => onChange(input.checked));
        row.appendChild(input);
        row.appendChild(Na__VegShell__El('span', '', label));
        return { row, input };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Two or Three Buttons of Which One Is Lit
    // ------------------------------------------------------------
    // choices: [[value, label]...]. Returns { row, setValue }.
    // ------------------------------------------------------------
    function Na__VegShell__Choice(choices, value, onPick) {
        const row = Na__VegShell__El('div', 'na-veg-toggle');
        const buttons = new Map();
        const setValue = (current) => {
            buttons.forEach((button, key) => button.classList.toggle('na-veg-toggle__btn--active', key === current));
        };
        choices.forEach(([key, label]) => {
            const button = Na__VegShell__El('button', 'na-veg-toggle__btn', label);
            button.type = 'button';
            button.addEventListener('click', () => {
                setValue(key);
                onPick(key);
            });
            buttons.set(key, button);
            row.appendChild(button);
        });
        setValue(value);
        return { row, setValue };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Saving
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Current High-Level Save State ('saving' | 'dirty' | 'saved')
    // ------------------------------------------------------------
    function Na__VegShell__SaveState() {
        if (Na__VegShell__State.saving) return 'saving';
        return Na__VegData__IsDirty() ? 'dirty' : 'saved';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint One Persistent Save-State Indicator Pill
    // ------------------------------------------------------------
    function Na__VegShell__PaintBadge(badge, kind) {
        badge.classList.toggle('na-veg-save-badge--saved',  kind === 'saved');
        badge.classList.toggle('na-veg-save-badge--saving', kind === 'saving');
        badge.classList.toggle('na-veg-save-badge--dirty',  kind === 'dirty');
        const label = badge.querySelector('.na-veg-save-badge__text');
        if (label) {
            label.textContent = kind === 'saving' ? 'Saving...'
                : (kind === 'dirty' ? 'Unsaved Changes' : 'Saved');
        }
        badge.title = kind === 'saving'
            ? 'Saving vegetation changes to the project'
            : (kind === 'dirty'
                ? 'You have unsaved vegetation changes. Click Save Vegetation to commit them.'
                : 'All vegetation changes are saved to this project');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make the Persistent Header Save-State Indicator Pill
    // ------------------------------------------------------------
    function Na__VegShell__MakeSaveBadge() {
        const badge = Na__VegShell__El('span', 'na-veg-save-badge');
        badge.setAttribute('role', 'status');
        badge.setAttribute('aria-live', 'polite');
        const dot = Na__VegShell__El('span', 'na-veg-save-badge__dot');
        dot.setAttribute('aria-hidden', 'true');
        const text = Na__VegShell__El('span', 'na-veg-save-badge__text', 'Saved');
        badge.appendChild(dot);
        badge.appendChild(text);
        Na__VegShell__State.saveBadges.add(badge);
        Na__VegShell__PaintBadge(badge, Na__VegShell__SaveState());
        return badge;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Say What the Save Buttons and Indicators Should Say
    // ------------------------------------------------------------
    function Na__VegShell__PaintSave() {
        const state = Na__VegShell__State;
        const dirty = Na__VegData__IsDirty();
        const saved = !dirty && Date.now() < state.savedUntil;
        const kind  = Na__VegShell__SaveState();
        state.saveButtons.forEach((button) => {
            button.classList.toggle('na-veg-save--dirty', dirty && !state.saving);
            button.classList.toggle('na-veg-save--saving', state.saving);
            button.classList.toggle('na-veg-save--saved', saved && !state.saving);
            button.disabled = state.saving || (!dirty && !saved);
            const label = button.querySelector('.na-veg-btn__label') || button;   // <-- The words only: the graphic stays
            label.textContent = state.saving ? 'Saving...' : (saved ? 'Saved' : 'Save Vegetation');
        });
        state.saveBadges.forEach((badge) => Na__VegShell__PaintBadge(badge, kind));
        window.dispatchEvent(new CustomEvent(Na__VegShell__SAVE_STATE_EVENT, { detail : { state : kind } }));
    }
    // ------------------------------------------------------------


    // FUNCTION | Save the Project's Plants
    // ------------------------------------------------------------
    async function Na__VegShell__Save() {
        const state = Na__VegShell__State;
        if (state.saving && state.savePromise) return state.savePromise;
        state.saving = true;
        Na__VegShell__PaintSave();
        state.savePromise = (async () => {
            const result = await Na__VegData__Save();
            state.saving = false;
            const saved = !!(result && result.ok);
            if (saved) {
                state.savedUntil = Date.now() + Na__VegShell__SAVED_MS;
                window.clearTimeout(state.savedTimer);
                state.savedTimer = window.setTimeout(Na__VegShell__PaintSave, Na__VegShell__SAVED_MS + 20);
                if (result.merged) await Na__VegShell__AfterReplaced();
                const counts = result.counts || {};
                if (!result.approvedNow && (counts.added || counts.changed || counts.removed)) {
                    Na__VegShell__Toast('Saved. An admin will approve it before clients see it.', false);   // <-- Only with the API's NA_STAFF_SAVES_GO_STRAIGHT_IN off
                }
            } else {
                Na__VegShell__Toast('Vegetation not saved: ' + ((result && result.error) || 'the server did not answer') + '.', true);
            }
            Na__VegShell__PaintSave();
            return saved;
        })().finally(() => {
            state.saving      = false;
            state.savePromise = null;
        });
        return state.savePromise;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Object Has Been Replaced from the Server: Bring Everything into Line
    // ------------------------------------------------------------
    // Somebody else's work came back with a save, or an approval or a put back has landed. The undo
    // steps are of something that is no longer so, and an undo would quietly undo somebody else.
    // ------------------------------------------------------------
    async function Na__VegShell__AfterReplaced() {
        const state = Na__VegShell__State;
        if (state.config) Na__VegHist__Reset(Na__VegRun__GetSceneData(), state.config.Vegetation__DevTools__Config.Vegetation__DevTools__UndoDepth);
        Na__VegRun__ApplyLineRules();
        await Na__VegRun__SyncPlants();
        window.dispatchEvent(new CustomEvent('na-vegetation-object-replaced'));
    }
    // ------------------------------------------------------------


    // FUNCTION | A Save Vegetation Button
    // ------------------------------------------------------------
    function Na__VegShell__MakeSaveButton() {
        const button = Na__VegShell__AddGlyph(Na__VegShell__Button('Save Vegetation', 'na-veg-save', Na__VegShell__Save, 'Saves your changes in this project, for everyone, clients included, with Show Vegetation and Transparency as everyone will open it. Your name and the time are kept on each plant and path you add'), 'save');
        Na__VegShell__State.saveButtons.add(button);
        Na__VegShell__PaintSave();
        return button;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Object Changed: Say So Everywhere
    // ------------------------------------------------------------
    function Na__VegShell__MarkChanged() {
        Na__VegData__SetDirty(true);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Undo and Redo
// -----------------------------------------------------------------------------

    // FUNCTION | One Step Back or Forward, and Bring the Picture into Line
    // ------------------------------------------------------------
    async function Na__VegShell__StepHistory(forward) {
        const moved = forward ? Na__VegHist__Redo() : Na__VegHist__Undo();
        if (!moved) return false;
        Na__VegShell__MarkChanged();
        Na__VegRun__ApplyLineRules();
        await Na__VegRun__SyncPlants();
        window.dispatchEvent(new CustomEvent('na-vegetation-object-replaced'));   // <-- A panel showing a value reads it again
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Grey the Buttons When There Is Nothing to Do
    // ------------------------------------------------------------
    function Na__VegShell__PaintHistory() {
        Na__VegShell__State.undoButtons.forEach((button) => { button.disabled = !Na__VegHist__CanUndo(); });
        Na__VegShell__State.redoButtons.forEach((button) => { button.disabled = !Na__VegHist__CanRedo(); });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Undo and Redo Keys, While a Panel Is Open on the 3D Model Tab
    // ------------------------------------------------------------
    function Na__VegShell__OnKeyDown(event) {
        if (Na__VegShell__State.panels.size === 0 || event.defaultPrevented) return;
        if (!Na__KeyScope__Is(Na__KeyScope__MODEL)) return;
        if (Na__KeyScope__IsTypingTarget(event.target)) return;
        const redo = Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Redo);                  // <-- The 3D Model tab file's Redo keys
        const undo = !redo && Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Undo);         // <-- and its Undo key
        if (!undo && !redo) return;
        event.preventDefault();
        event.stopPropagation();
        Na__VegShell__StepHistory(redo);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Panel
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Panel Means Work on the Model: Shut Tools & Settings
    // ------------------------------------------------------------
    function Na__VegShell__ShutToolsMenu() {
        const menu = document.getElementById('naToolsMenu');
        if (menu && menu.open) menu.open = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Panel Open?
    // ------------------------------------------------------------
    function Na__VegShell__IsOpen(id) {
        return Na__VegShell__State.panels.has(id);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Finalise Closing a Panel (docked, or after its window closed)
    // ------------------------------------------------------------
    function Na__VegShell__FinishClose(id, entry) {
        if (!entry || entry.closed) return;
        entry.closed = true;
        Na__VegShell__State.panels.delete(id);
        Na__VegShell__DetachWindowListeners(entry);
        entry.root.querySelectorAll('.na-veg-save').forEach((button) => Na__VegShell__State.saveButtons.delete(button));
        entry.root.querySelectorAll('.na-veg-save-badge').forEach((badge) => Na__VegShell__State.saveBadges.delete(badge));
        entry.root.querySelectorAll('.na-veg-undo').forEach((button) => Na__VegShell__State.undoButtons.delete(button));
        entry.root.querySelectorAll('.na-veg-redo').forEach((button) => Na__VegShell__State.redoButtons.delete(button));
        entry.root.remove();
        if (entry.onClose) entry.onClose();
        window.dispatchEvent(new CustomEvent(Na__VegShell__CLOSED_EVENT, { detail : { id, side : entry.side } }));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stop Listening to a Pop-Out Window's Keys and Resize
    // ------------------------------------------------------------
    function Na__VegShell__DetachWindowListeners(entry) {
        if (!entry || !entry.win) return;
        try {
            if (entry.winKeyHandler) entry.win.removeEventListener('keydown', entry.winKeyHandler, true);
            if (entry.winResizeHandler) entry.win.removeEventListener('resize', entry.winResizeHandler);
        } catch (error) { /* window already gone */ }
        entry.win = null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint Pop-Out vs Docked Frame State
    // ------------------------------------------------------------
    function Na__VegShell__PaintHome(entry) {
        if (!entry) return;
        entry.root.classList.toggle('na-veg-panel--window', entry.inWindow);
        entry.root.classList.toggle('na-veg-panel--docked', !entry.inWindow);
        if (entry.inWindow) entry.root.classList.remove('na-veg-panel--folded');
        if (entry.popOutBtn) entry.popOutBtn.hidden = entry.inWindow;
        if (entry.dockBtn)   entry.dockBtn.hidden   = !entry.inWindow;
        if (entry.titleBtn)  entry.titleBtn.title   = entry.inWindow ? '' : 'Fold this panel away';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Move a Panel Into Its Own Pop-Out Window
    // ------------------------------------------------------------
    function Na__VegShell__PopOutEntry(id, entry, saveChoice) {
        const pop = entry && entry.popOut;
        if (!pop || !pop.key) return false;
        if (entry.inWindow && Na__DevWin__IsOpen(pop.key)) {
            Na__DevWin__Focus(pop.key);
            return true;
        }
        entry.afterWindow = 'close';
        const win = Na__DevWin__Open({
            key      : pop.key,
            title    : pop.title || 'Vegetation - TrueVision 3D',
            width    : pop.width || 1260,
            height   : pop.height || 760,
            onReady  : (popup, doc) => {
                doc.body.appendChild(entry.root);
                entry.inWindow = true;
                entry.win      = popup;
                Na__VegShell__PaintHome(entry);
                entry.winKeyHandler = (event) => {
                    Na__VegShell__OnKeyDown(event);
                    if (!event.defaultPrevented) Na__VegTools__ForwardKey(event);
                };
                entry.winResizeHandler = () => {
                    if (entry.onHomeChanged) entry.onHomeChanged(true);
                };
                popup.addEventListener('keydown', entry.winKeyHandler, true);
                popup.addEventListener('resize', entry.winResizeHandler);
                if (entry.onHomeChanged) entry.onHomeChanged(true);
            },
            onClosed : () => {
                const popupDoc = entry.win ? entry.win.document : null;
                Na__VegModal__CloseActiveIn(popupDoc);
                Na__VegShell__DetachWindowListeners(entry);
                entry.inWindow = false;
                if (entry.afterWindow === 'dock') {
                    entry.afterWindow = 'close';
                    window.dispatchEvent(new CustomEvent(Na__VegShell__OPENING_EVENT, { detail : { side : entry.side, owner : Na__VegShell__OWNER } }));
                    document.body.appendChild(entry.root);
                    Na__VegShell__PaintHome(entry);
                    if (entry.onHomeChanged) entry.onHomeChanged(false);
                    return;
                }
                const closedViaOs = entry.afterWindow !== 'guarded-close' && !Na__VegShell__State.pageUnloading;
                entry.afterWindow = 'close';
                document.body.appendChild(entry.root);
                Na__VegShell__FinishClose(id, entry);
                if (closedViaOs && Na__VegData__IsDirty() && Na__VegShell__State.panels.size === 0) {
                    Na__VegShell__PromptAfterOsClose();
                }
            }
        });
        if (!win) {
            Na__VegShell__Toast('The browser did not open the window: allow pop-ups for this site, then press Pop Out.', true);
            if (!entry.root.parentNode) document.body.appendChild(entry.root);
            entry.inWindow = false;
            Na__VegShell__PaintHome(entry);
            return false;
        }
        if (saveChoice !== false) Na__DevWin__SetPreference(pop.key, true);
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Move a Popped-Out Panel Back Into This Page, Docked
    // ------------------------------------------------------------
    function Na__VegShell__DockEntry(entry) {
        const pop = entry && entry.popOut;
        if (!pop || !pop.key) return;
        Na__DevWin__SetPreference(pop.key, false);
        if (!entry.inWindow) return;
        entry.afterWindow = 'dock';
        Na__DevWin__Close(pop.key);
    }
    // ------------------------------------------------------------


    // FUNCTION | Close a Panel Immediately (After Any Guard Has Passed, or System Teardown)
    // ------------------------------------------------------------
    function Na__VegShell__Close(id) {
        const entry = Na__VegShell__State.panels.get(id);
        if (!entry) return;
        if (entry.inWindow && entry.popOut && entry.popOut.key) {
            entry.afterWindow = 'guarded-close';
            Na__DevWin__Close(entry.popOut.key);                               // <-- Its onClosed runs FinishClose without re-prompting
            return;
        }
        Na__VegShell__FinishClose(id, entry);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ask on the Main Page When the User Closed the OS Pop-Out Window While Dirty
    // ------------------------------------------------------------
    async function Na__VegShell__PromptAfterOsClose() {
        const state = Na__VegShell__State;
        if (state.prompting || state.pageUnloading || !Na__VegData__IsDirty()) return;
        state.prompting = true;
        try {
            await Na__VegModal__AskUnsaved({
                hostDocument  : document,
                context       : 'os-close',
                onSave        : Na__VegShell__Save,
                onCancelClick : () => {
                    window.dispatchEvent(new CustomEvent(Na__VegShell__REOPEN_EVENT));
                }
            });
        } finally {
            state.prompting = false;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Close a Panel With the Unsaved-Changes Custom Modal When Dirty
    // ------------------------------------------------------------
    // options: { hostDocument } (optional; defaults to the panel's own document).
    // Resolves true when closed, false when the user cancelled and stayed open.
    // ------------------------------------------------------------
    async function Na__VegShell__RequestClose(id, options) {
        const state = Na__VegShell__State;
        const entry = state.panels.get(id);
        if (!entry) return true;

        const needsGuard = Na__VegData__IsDirty()
            && (id === Na__VegShell__MAIN_PANEL_ID || state.panels.size <= 1);
        if (!needsGuard) {
            Na__VegShell__Close(id);
            return true;
        }

        if (state.prompting) return false;
        state.prompting = true;
        try {
            const opts    = options || {};
            const hostDoc = opts.hostDocument || (entry.root && entry.root.ownerDocument) || document;
            const choice  = await Na__VegModal__AskUnsaved({
                hostDocument : hostDoc,
                context      : 'close-menu',
                onSave       : Na__VegShell__Save
            });
            if (choice === 'cancel') return false;
            Na__VegShell__Close(id);
            return true;
        } finally {
            state.prompting = false;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Confirm Leaving the Model (Project Hub / Breadcrumb Leave Guard)
    // ------------------------------------------------------------
    // Resolves true to proceed with navigation, false to stay on the model.
    // ------------------------------------------------------------
    async function Na__VegShell__ConfirmLeaveModel() {
        const state = Na__VegShell__State;
        if (!Na__VegData__IsDirty()) return true;
        if (state.prompting) return false;
        state.prompting = true;
        try {
            const choice = await Na__VegModal__AskUnsaved({
                hostDocument : document,
                context      : 'leave-model',
                onSave       : Na__VegShell__Save
            });
            if (choice === 'cancel') return false;
            if (choice === 'discard') {
                state.bypassBeforeUnload = true;                               // <-- Already confirmed: never double-prompt with browser beforeunload
                window.setTimeout(() => { state.bypassBeforeUnload = false; }, 3000);
            }
            return true;
        } finally {
            state.prompting = false;
        }
    }
    // ------------------------------------------------------------


    // HANDLER | Intercept Project Hub / Breadcrumb Back Links When Vegetation Is Dirty
    // ------------------------------------------------------------
    function Na__VegShell__OnLeaveLinkClick(event) {
        if (!Na__VegData__IsDirty()) return;
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const link = event.target && event.target.closest ? event.target.closest(Na__VegShell__LEAVE_SELECTOR) : null;
        if (!link || !link.href || link.href.endsWith('#')) return;
        event.preventDefault();
        event.stopPropagation();
        const href = link.href;
        Na__VegShell__ConfirmLeaveModel().then((allow) => {
            if (allow) window.location.assign(href);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Close Every Panel
    // ------------------------------------------------------------
    function Na__VegShell__CloseAll() {
        Array.from(Na__VegShell__State.panels.keys()).forEach(Na__VegShell__Close);
    }
    // ------------------------------------------------------------


    // HANDLER | Another System Is Opening a Panel on a Side
    // ------------------------------------------------------------
    function Na__VegShell__OnOtherOpening(event) {
        const detail = event.detail || {};
        if (detail.owner === Na__VegShell__OWNER) return;
        Na__VegShell__State.panels.forEach((entry, id) => {
            if (entry.inWindow) return;                                        // <-- A popped-out window never overlaps a docked panel
            if (entry.side === detail.side) Na__VegShell__Close(id);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Open a Panel
    // ------------------------------------------------------------
    // options: { id, title, subtitle, side : 'left' | 'right', width, onClose, icon, hub, twin, loadingText, popOut }
    // popOut: { key, title, width, height, defaultPoppedOut, onHomeChanged(inWindow) }.
    // Calling Open on an already-open panel (such as after a synchronous pre-open on click)
    // updates onClose / onHomeChanged and returns its parts.
    // ------------------------------------------------------------
    function Na__VegShell__Open(options) {
        const state = Na__VegShell__State;
        if (state.panels.has(options.id)) {
            const existing = state.panels.get(options.id);
            if (options.onClose) existing.onClose = options.onClose;
            if (options.popOut && options.popOut.onHomeChanged) existing.onHomeChanged = options.popOut.onHomeChanged;
            if (existing.inWindow && existing.popOut && existing.popOut.key) Na__DevWin__Focus(existing.popOut.key);
            return existing.parts;
        }

        const pop = options.popOut || null;
        const wantsWindow = Boolean(pop && pop.key && Na__DevWin__GetPreference(pop.key, pop.defaultPoppedOut === true));

        // ONE PANEL A SIDE | Only when opening docked on the page
        if (!wantsWindow) {
            state.panels.forEach((entry, id) => {
                if (!entry.inWindow && entry.side === options.side) Na__VegShell__Close(id);
            });
            window.dispatchEvent(new CustomEvent(Na__VegShell__OPENING_EVENT, { detail : { side : options.side, owner : Na__VegShell__OWNER } }));
        } else {
            window.dispatchEvent(new CustomEvent(Na__VegShell__OPENING_EVENT, { detail : { side : options.side, owner : Na__VegShell__OWNER, inWindow : true } }));
        }

        const classes = ['na-veg-panel', 'na-veg-panel--' + options.side];
        if (options.hub)  classes.push('na-veg-panel--hub');
        if (options.twin) classes.push('na-veg-panel--twin');
        const root = Na__VegShell__El('aside', classes.join(' '));
        root.id = options.id;
        if (options.width && !wantsWindow) root.style.width = options.width + 'px';

        const head  = Na__VegShell__El('div', 'na-veg-panel__head');
        const title = Na__VegShell__El('button', 'na-veg-panel__title');
        if (options.icon) title.appendChild(options.icon);
        const titleStack = Na__VegShell__El('span', 'na-veg-panel__title-stack');
        titleStack.appendChild(Na__VegShell__El('span', 'na-veg-panel__title-text', options.title));
        if (options.subtitle) {
            const sub = Na__VegShell__El('span', 'na-veg-panel__subtitle', options.subtitle);
            sub.title = options.subtitle;
            titleStack.appendChild(sub);
        }
        title.appendChild(titleStack);
        title.type  = 'button';
        title.title = 'Fold this panel away';
        head.appendChild(title);

        const tabSlot = Na__VegShell__El('div', 'na-veg-panel__tab-slot');
        tabSlot.hidden = true;
        head.appendChild(tabSlot);

        const headMeta = Na__VegShell__El('div', 'na-veg-panel__head-meta');

        const statusEl = Na__VegShell__El('span', 'na-veg-panel__status');
        statusEl.hidden = true;
        headMeta.appendChild(statusEl);

        const saveBadge = Na__VegShell__MakeSaveBadge();
        headMeta.appendChild(saveBadge);

        const headActions = Na__VegShell__El('div', 'na-veg-panel__head-actions');
        let popOutBtn = null;
        let dockBtn   = null;
        if (pop && pop.key) {
            popOutBtn = Na__VegShell__El('button', 'na-veg-head-btn');
            popOutBtn.type  = 'button';
            popOutBtn.title = 'Open in its own window';
            popOutBtn.innerHTML = Na__SceneTwin__PopOutIcon() + '<span class="na-veg-head-btn__words">Pop Out</span>';
            headActions.appendChild(popOutBtn);

            dockBtn = Na__VegShell__El('button', 'na-veg-head-btn');
            dockBtn.type   = 'button';
            dockBtn.title  = 'Dock back into the main page';
            dockBtn.hidden = true;
            dockBtn.innerHTML = Na__SceneTwin__DockIcon() + '<span class="na-veg-head-btn__words">Dock</span>';
            headActions.appendChild(dockBtn);
        }

        const close = Na__VegShell__Button('Close', 'na-veg-btn--plain', () => Na__VegShell__RequestClose(options.id));
        headActions.appendChild(close);
        headMeta.appendChild(headActions);
        head.appendChild(headMeta);
        root.appendChild(head);

        const body = Na__VegShell__El('div', 'na-veg-panel__scroll');
        if (options.loadingText) {
            body.appendChild(Na__VegShell__El('div', 'na-scene-twin__loading', options.loadingText));
        }
        root.appendChild(body);

        const foot = Na__VegShell__El('div', 'na-veg-panel__foot');
        const undo = Na__VegShell__AddGlyph(Na__VegShell__Button('Undo', 'na-veg-undo', () => Na__VegShell__StepHistory(false), 'Ctrl+Z'), 'undo');
        const redo = Na__VegShell__AddGlyph(Na__VegShell__Button('Redo', 'na-veg-redo', () => Na__VegShell__StepHistory(true), 'Ctrl+Y'), 'redo');
        const footInfoEl = Na__VegShell__El('span', 'na-veg-panel__foot-info');
        state.undoButtons.add(undo);
        state.redoButtons.add(redo);
        foot.appendChild(undo);
        foot.appendChild(redo);
        foot.appendChild(footInfoEl);
        foot.appendChild(Na__VegShell__MakeSaveButton());
        root.appendChild(foot);

        const entry = {
            root,
            side             : options.side,
            onClose          : options.onClose || null,
            popOut           : pop,
            onHomeChanged    : pop && pop.onHomeChanged ? pop.onHomeChanged : null,
            inWindow         : false,
            afterWindow      : 'close',
            closed           : false,
            win              : null,
            winKeyHandler    : null,
            winResizeHandler : null,
            titleBtn         : title,
            popOutBtn,
            dockBtn,
            parts            : null
        };

        title.addEventListener('click', () => {
            if (entry.inWindow) return;                                        // <-- Folding only applies when docked on the page
            root.classList.toggle('na-veg-panel--folded');
        });
        if (popOutBtn) popOutBtn.addEventListener('click', () => Na__VegShell__PopOutEntry(options.id, entry, true));
        if (dockBtn)   dockBtn.addEventListener('click', () => Na__VegShell__DockEntry(entry));

        const parts = {
            root,
            head,
            tabSlot,
            body,
            foot,
            statusEl,
            footInfoEl,
            isInWindow  : () => entry.inWindow,
            popOut      : () => Na__VegShell__PopOutEntry(options.id, entry, true),
            dock        : () => Na__VegShell__DockEntry(entry),
            setStatus   : (text, onStop) => {
                statusEl.textContent = '';
                if (!text) {
                    statusEl.hidden = true;
                    return;
                }
                statusEl.appendChild(Na__VegShell__El('span', '', text));
                if (typeof onStop === 'function') {
                    const stop = Na__VegShell__El('button', 'na-veg-panel__status-stop', '×');
                    stop.type  = 'button';
                    stop.title = 'Stop';
                    stop.addEventListener('click', onStop);
                    statusEl.appendChild(stop);
                }
                statusEl.hidden = false;
            },
            setFootInfo : (text) => {
                footInfoEl.textContent = text || '';
            }
        };
        entry.parts = parts;
        state.panels.set(options.id, entry);

        if (wantsWindow) {
            const opened = Na__VegShell__PopOutEntry(options.id, entry, false);
            if (!opened && !root.parentNode) document.body.appendChild(root);
        } else {
            document.body.appendChild(root);
            Na__VegShell__PaintHome(entry);
        }

        if (options.side === 'right' && !entry.inWindow) Na__VegShell__ShutToolsMenu();
        Na__VegShell__PaintHistory();
        return parts;
    }
    // ------------------------------------------------------------


    // FUNCTION | Say Something to Whoever Is Working
    // ------------------------------------------------------------
    function Na__VegShell__Toast(message, isError) {
        const context = Na__VegShell__State.context;
        if (context && typeof context.showToast === 'function') context.showToast(message, isError === true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Remember How Things Stand, Just Before a Change
    // ------------------------------------------------------------
    function Na__VegShell__BeforeChange(label) {
        Na__VegHist__Push(label);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Config, Once Prepared
    // ------------------------------------------------------------
    function Na__VegShell__Config() {
        return Na__VegShell__State.config;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Everything Ready, Once
    // ------------------------------------------------------------
    async function Na__VegShell__Prepare(context) {
        const state = Na__VegShell__State;
        state.context = context;
        if (!state.config) state.config = await Na__VegData__LoadConfig();

        // A NEW OBJECT, A NEW HISTORY | After Remove All and Switch On, the old steps belong to nothing
        const sceneData = Na__VegRun__GetSceneData();
        if (state.prepared && sceneData !== state.sceneData) {
            state.sceneData = sceneData;
            Na__VegHist__Reset(sceneData, state.config.Vegetation__DevTools__Config.Vegetation__DevTools__UndoDepth);
        }
        if (state.prepared) return;
        state.prepared  = true;
        state.sceneData = sceneData;

        Na__SceneChanges__AddStyles();
        [Na__VegShell__STYLES_URL, Na__VegShell__MENU_STYLES_URL].forEach((url) => {
            if (document.querySelector('link[href="' + url.href + '"]')) return;
            const link = document.createElement('link');
            link.rel  = 'stylesheet';
            link.href = url.href;
            document.head.appendChild(link);
        });

        Na__VegHist__Reset(sceneData, state.config.Vegetation__DevTools__Config.Vegetation__DevTools__UndoDepth);

        window.addEventListener(Na__VegData__DIRTY_EVENT, Na__VegShell__PaintSave);
        window.addEventListener(Na__VegHist__EVENT, Na__VegShell__PaintHistory);
        window.addEventListener(Na__VegShell__OPENING_EVENT, Na__VegShell__OnOtherOpening);
        window.addEventListener('keydown', Na__VegShell__OnKeyDown, true);     // <-- Capture: before the 3D tab's own keys
        document.addEventListener('click', Na__VegShell__OnLeaveLinkClick, true);
        window.addEventListener('pagehide', () => {
            Na__VegShell__State.pageUnloading = true;
        });
        window.addEventListener('beforeunload', (event) => {
            if (Na__VegShell__State.bypassBeforeUnload || !Na__VegData__IsDirty()) return;
            event.preventDefault();
            event.returnValue = '';                                            // <-- The browser's own leave-site question
        });
        Na__VegShell__PaintSave();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Panel Shell API
    // ------------------------------------------------------------
    export {
        Na__VegShell__OPENING_EVENT,
        Na__VegShell__CLOSED_EVENT,
        Na__VegShell__SAVE_STATE_EVENT,
        Na__VegShell__REOPEN_EVENT,
        Na__VegShell__El,
        Na__VegShell__Button,
        Na__VegShell__Slider,
        Na__VegShell__PlantScaleSlider,
        Na__VegShell__Tick,
        Na__VegShell__Choice,
        Na__VegShell__Save,
        Na__VegShell__SaveState,
        Na__VegShell__MakeSaveButton,
        Na__VegShell__AfterReplaced,
        Na__VegShell__MarkChanged,
        Na__VegShell__StepHistory,
        Na__VegShell__IsOpen,
        Na__VegShell__Close,
        Na__VegShell__RequestClose,
        Na__VegShell__ConfirmLeaveModel,
        Na__VegShell__CloseAll,
        Na__VegShell__Open,
        Na__VegShell__Toast,
        Na__VegShell__BeforeChange,
        Na__VegShell__Config,
        Na__VegShell__Prepare
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
