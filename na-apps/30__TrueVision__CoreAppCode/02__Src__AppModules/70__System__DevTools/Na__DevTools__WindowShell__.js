// =============================================================================
// TRUEVISION3D - DEV TOOLS - WINDOW SHELL
// =============================================================================
//
// FILE       : Na__DevTools__WindowShell__.js
// NAMESPACE  : Na__DevShell
// MODULE     : System - Dev Tools
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Reusable pop-out / docked tool window frame for Dev Tools panels
//              (Scene Environment, Floor Plans, Elevations, Cross Sections, and
//              future tool windows): opens popped out by default, remembers per-
//              machine screen position via Na__DevTools__PopOutWindow__, mirrors
//              toasts in its footer, and supports async close guards
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - ONE ELEMENT, TWO HOMES. Like Scene Inspector and Presentation Scenes, the
//   <aside> is created once in this page and adopted into its popped-out window
//   (never cloned), so every listener, draft, Three.js reference and R2 save
//   works identically whether popped out on another monitor or docked.
// - POPPED OUT BY DEFAULT. Passes defaultPoppedOut (default true) to
//   Na__DevWin__GetPreference so new tool windows launch straight into their
//   own movable OS window; pressing Dock saves docked for that tool, and a
//   refused pop-up falls back cleanly to docked.
// - PER-MACHINE SCREEN MEMORY. All window bounds and popped-out choices flow
//   through Na__DevTools__PopOutWindow__.js, which persists them to this PC's
//   user config JSON on the ProjectVision local server.
// - ASYNC CLOSE GUARDS. Tools with unsaved drafts (Floor Plans, Elevations)
//   pass onBeforeClose(shell) which resolves false to cancel closing when the
//   author clicks Keep Editing in the confirmation dialog.
//
// INTEGRATION:
// - Used by Na__UiFeature__SceneEnvironment__Controls__.js,
//   Na__FloorPlan__DevMenu__Editor__.js, Na__Elevation__DevMenu__Editor__.js,
//   and Na__CrossSection__DevMenu__Editor__.js.
// - Authoring only: never loaded or opened for client links.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.36)
// - Initial build of the shared Dev Tool Window Shell.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Pop-Out Window Helper
    // @delegate: ./Na__DevTools__PopOutWindow__.js
    // ------------------------------------------------------------
    import {
        Na__DevWin__Open,
        Na__DevWin__Close,
        Na__DevWin__IsOpen,
        Na__DevWin__Focus,
        Na__DevWin__GetPreference,
        Na__DevWin__SetPreference
    } from './Na__DevTools__PopOutWindow__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Active Modal Cleanup & Info Tip
    // ------------------------------------------------------------
    import { Na__PresentationMode__DevMenu__CloseActiveDialog } from '../21__System__PresentationMode/Na__PresentationMode__DevMenu__Modal__.js';
    import { Na__SceneInfo__Tip } from '../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Names, Defaults and Icons
    // ------------------------------------------------------------
    const Na__DevShell__APP_NAME      = 'TrueVision 3D';
    const Na__DevShell__DEV_MENU_ID   = 'naDevToolsMenu';
    const Na__DevShell__OPENING_EVENT = 'na-asset-panel-opening';
    const Na__DevShell__STYLE_URL     = new URL('./Na__DevTools__Styles__WindowShell__.css', import.meta.url).href;
    const Na__DevShell__STORE_PREFIX  = 'TrueVision3D__DevWindow__';
    const Na__DevShell__MIN_DOCK_W    = 340;
    const Na__DevShell__MAX_DOCK_W    = 680;
    const Na__DevShell__SAY_MS        = 4500;

    // SVG ICONS | Matching Scene Inspector's 1.5 px stroke weight
    const Na__DevShell__ICON_POPOUT = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 3.5h4v4"/><path d="M14.5 3.5L8.5 9.5"/><path d="M13 10.5v3a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3"/></svg>';
    const Na__DevShell__ICON_DOCK   = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3.5" width="13" height="11" rx="1.5"/><path d="M10.5 3.5v11"/></svg>';
    const Na__DevShell__ICON_CLOSE  = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l9 9M13.5 4.5l-9 9"/></svg>';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Shared Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Link the Shared Window Shell Stylesheet Once
    // ------------------------------------------------------------
    function Na__DevShell__AddStyles() {
        if (document.querySelector('link[href="' + Na__DevShell__STYLE_URL + '"]')) return;
        const link = document.createElement('link');
        link.rel  = 'stylesheet';
        link.href = Na__DevShell__STYLE_URL;
        document.head.appendChild(link);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Close the Dev Tools Dropdown That Opened a Window
    // ------------------------------------------------------------
    function Na__DevShell__CloseDevMenu() {
        const devMenu = document.getElementById(Na__DevShell__DEV_MENU_ID);
        if (devMenu && devMenu.open) devMenu.open = false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read / Save Docked Width in localStorage
    // ------------------------------------------------------------
    function Na__DevShell__ReadDockedWidth(windowKey, fallbackPx) {
        const def = Math.max(Na__DevShell__MIN_DOCK_W, Math.min(Na__DevShell__MAX_DOCK_W, fallbackPx || 440));
        try {
            const raw = window.localStorage.getItem(Na__DevShell__STORE_PREFIX + windowKey + '__DockedWidthPx');
            const num = Number(raw);
            if (Number.isFinite(num) && num >= Na__DevShell__MIN_DOCK_W && num <= Na__DevShell__MAX_DOCK_W) return Math.round(num);
        } catch (error) { /* ignore */ }
        return def;
    }
    function Na__DevShell__SaveDockedWidth(windowKey, widthPx) {
        try {
            window.localStorage.setItem(Na__DevShell__STORE_PREFIX + windowKey + '__DockedWidthPx', String(Math.round(widthPx)));
        } catch (error) { /* ignore */ }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Small Head Icon Button
    // ------------------------------------------------------------
    function Na__DevShell__HeadButton(iconSvg, label, title, className, onClick, words) {
        const btn = document.createElement('button');
        btn.type  = 'button';
        btn.className = 'na-dev-win__head-btn' + (className ? ' ' + className : '');
        btn.setAttribute('aria-label', label);
        btn.title = title || label;
        btn.innerHTML = iconSvg;
        if (words) {
            const span = document.createElement('span');
            span.textContent = words;
            btn.appendChild(span);
        }
        btn.addEventListener('click', onClick);
        return btn;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Window Shell Factory
// -----------------------------------------------------------------------------

    // FUNCTION | Create One Reusable Windowed Dev Tool Shell
    // ------------------------------------------------------------
    // options: {
    //   id, windowKey, title, side ('right'|'left'),
    //   dockedWidthPx, windowWidthPx, windowHeightPx,
    //   defaultPoppedOut (default true),
    //   wideGrid (boolean),
    //   infoText, toggleButton, showToast,
    //   getSubtitle(),
    //   onOpen(body, shell),
    //   onBeforeClose(shell) -> Promise<boolean>|boolean,
    //   onClose(shell),
    //   onMove(inWindow, shell)
    // }
    // ------------------------------------------------------------
    function Na__DevShell__Create(options) {
        const opts             = options || {};
        const windowKey        = opts.windowKey;
        const titleText        = opts.title || windowKey || 'Tool Window';
        const side             = opts.side === 'left' ? 'left' : 'right';
        const owner            = 'dev-window:' + windowKey;
        const defaultPoppedOut = opts.defaultPoppedOut !== false;

        Na__DevShell__AddStyles();

        const state = {
            open        : false,
            inWindow    : false,
            afterWindow : 'hide',
            closing     : false,
            sayTimer    : 0,
            defaultStatus : 'Popped-out position is remembered for this PC'
        };

        // FRAME | Built once in this page, adopted into its own window on Pop Out
        const root = document.createElement('aside');
        if (opts.id) root.id = opts.id;
        root.className = 'na-dev-win na-dev-win--' + side + (opts.wideGrid ? ' na-dev-win--wide-grid' : '');
        root.hidden    = true;
        root.setAttribute('aria-label', titleText);

        // RESIZE EDGE | Docked width drag
        const resize = document.createElement('div');
        resize.className = 'na-dev-win__resize';
        resize.title     = 'Drag to make this panel wider or narrower';
        resize.addEventListener('pointerdown', (event) => {
            if (state.inWindow || event.button !== 0) return;
            event.preventDefault();
            try { resize.setPointerCapture(event.pointerId); } catch (e) { /* optional */ }
            const startX = event.clientX;
            const startW = root.getBoundingClientRect().width;
            const sign   = side === 'right' ? -1 : 1;
            const onMove = (e) => {
                const width = Math.max(Na__DevShell__MIN_DOCK_W, Math.min(Na__DevShell__MAX_DOCK_W, startW + sign * (e.clientX - startX)));
                root.style.width = Math.round(width) + 'px';
            };
            const onEnd = () => {
                resize.removeEventListener('pointermove', onMove);
                resize.removeEventListener('pointerup', onEnd);
                resize.removeEventListener('pointercancel', onEnd);
                resize.removeEventListener('lostpointercapture', onEnd);
                Na__DevShell__SaveDockedWidth(windowKey, root.getBoundingClientRect().width);
            };
            resize.addEventListener('pointermove', onMove);
            resize.addEventListener('pointerup', onEnd);
            resize.addEventListener('pointercancel', onEnd);
            resize.addEventListener('lostpointercapture', onEnd);
        });
        root.appendChild(resize);

        // HEAD | Title (folds docked), subtitle, optional (i), Pop Out / Dock, Close
        const head = document.createElement('div');
        head.className = 'na-dev-win__head';

        const titleBtn = document.createElement('button');
        titleBtn.type        = 'button';
        titleBtn.className   = 'na-dev-win__title';
        titleBtn.textContent = titleText;
        titleBtn.title       = 'Fold this panel to its title';
        titleBtn.addEventListener('click', () => {
            if (!state.inWindow) root.classList.toggle('is-folded');
        });
        head.appendChild(titleBtn);

        const subtitleEl = document.createElement('span');
        subtitleEl.className = 'na-dev-win__subtitle';
        subtitleEl.hidden    = true;
        head.appendChild(subtitleEl);

        const spacer = document.createElement('span');
        spacer.className = 'na-dev-win__spacer';
        head.appendChild(spacer);

        if (opts.infoText) {
            head.appendChild(Na__SceneInfo__Tip(opts.infoText, 'How ' + titleText + ' works'));
        }

        const popOutBtn = Na__DevShell__HeadButton(
            Na__DevShell__ICON_POPOUT, 'Pop Out',
            'Move ' + titleText + ' into a window of its own on another screen. Position is remembered per PC.',
            '', () => shell.popOut(), 'Pop Out'
        );
        const dockBtn = Na__DevShell__HeadButton(
            Na__DevShell__ICON_DOCK, 'Dock',
            'Dock ' + titleText + ' back inside the ' + Na__DevShell__APP_NAME + ' window',
            '', () => shell.dock(), 'Dock'
        );
        const closeBtn = Na__DevShell__HeadButton(
            Na__DevShell__ICON_CLOSE, 'Close',
            'Close ' + titleText,
            'na-dev-win__head-btn--close', () => { void shell.close(); }
        );
        head.appendChild(popOutBtn);
        head.appendChild(dockBtn);
        head.appendChild(closeBtn);
        root.appendChild(head);

        // BODY | Scrollable container for the tool's controls
        const body = document.createElement('div');
        body.className = 'na-dev-win__body';
        root.appendChild(body);

        // FOOTER | Mirrors toasts when popped out on another monitor
        const statusBar  = document.createElement('div');
        statusBar.className = 'na-dev-win__status';
        statusBar.setAttribute('role', 'status');
        statusBar.setAttribute('aria-live', 'polite');
        const statusText = document.createElement('span');
        statusText.className   = 'na-dev-win__status-text';
        statusText.textContent = state.defaultStatus;
        statusBar.appendChild(statusText);
        root.appendChild(statusBar);

        document.body.appendChild(root);

        // HELPERS
        function paintHome() {
            popOutBtn.hidden = state.inWindow;
            dockBtn.hidden   = !state.inWindow;
            root.classList.toggle('na-dev-win--window', state.inWindow);
            root.classList.toggle('na-dev-win--docked', !state.inWindow);
            if (state.inWindow) {
                root.classList.remove('is-folded');
                root.style.width = '';
            } else {
                root.style.width = Na__DevShell__ReadDockedWidth(windowKey, opts.dockedWidthPx) + 'px';
            }
            if (opts.toggleButton) opts.toggleButton.setAttribute('aria-expanded', String(state.open));
        }

        function refreshSubtitle() {
            if (typeof opts.getSubtitle !== 'function') return;
            const line = String(opts.getSubtitle() || '').trim();
            subtitleEl.textContent = line;
            subtitleEl.hidden      = !line;
        }

        function toastHere(message, isError) {
            if (typeof opts.showToast === 'function') { opts.showToast(message, isError === true); return; }
            window.dispatchEvent(new CustomEvent('na-show-toast', { detail : { message, isError : isError === true } }));
        }

        function finishClose() {
            if (!state.open) return;
            state.open = false;
            root.hidden = true;
            paintHome();
            if (typeof opts.onClose === 'function') opts.onClose(shell);
        }

        function onWindowClosed() {
            Na__PresentationMode__DevMenu__CloseActiveDialog(root.ownerDocument);
            document.body.appendChild(root);                                   // <-- Adopt back before popup dies
            state.inWindow = false;
            paintHome();

            if (state.afterWindow === 'dock') {
                state.afterWindow = 'hide';
                window.dispatchEvent(new CustomEvent(Na__DevShell__OPENING_EVENT, { detail : { side, owner } }));
                root.hidden = false;
                root.classList.remove('is-folded');
                if (typeof opts.onMove === 'function') opts.onMove(false, shell);
                return;
            }
            finishClose();
        }

        function showDocked() {
            window.dispatchEvent(new CustomEvent(Na__DevShell__OPENING_EVENT, { detail : { side, owner } }));
            const wasOpen = state.open;
            state.inWindow = false;
            state.open     = true;
            root.hidden    = false;
            root.classList.remove('is-folded');
            paintHome();
            refreshSubtitle();
            Na__DevShell__CloseDevMenu();
            if (!wasOpen && typeof opts.onOpen === 'function') opts.onOpen(body, shell);
        }

        // Another docked panel opening on the same side shuts this one (never when popped out)
        window.addEventListener(Na__DevShell__OPENING_EVENT, (event) => {
            const detail = event.detail || {};
            if (detail.owner === owner || state.inWindow || !state.open) return;
            if (detail.side === side) { void shell.close(); }
        });

        const shell = {
            root,
            body,
            isOpen     : () => (state.inWindow ? Na__DevWin__IsOpen(windowKey) : (state.open && !root.hidden)),
            isInWindow : () => state.inWindow && Na__DevWin__IsOpen(windowKey),
            getDocument : () => (root && root.ownerDocument ? root.ownerDocument : document),
            refreshSubtitle,
            setSubtitle : (text) => {
                const line = String(text || '').trim();
                subtitleEl.textContent = line;
                subtitleEl.hidden      = !line;
            },
            say : (message, isError) => {
                if (!message) return;
                window.clearTimeout(state.sayTimer);
                statusText.textContent = message;
                statusText.title       = message;
                statusText.classList.toggle('is-failed', isError === true);
                statusText.classList.toggle('is-said', isError !== true);
                state.sayTimer = window.setTimeout(() => {
                    state.sayTimer = 0;
                    statusText.textContent = state.defaultStatus;
                    statusText.title       = '';
                    statusText.classList.remove('is-said', 'is-failed');
                }, Na__DevShell__SAY_MS);
            },
            open : () => {
                if (shell.isOpen()) {
                    if (shell.isInWindow()) Na__DevWin__Focus(windowKey);
                    Na__DevShell__CloseDevMenu();
                    return;
                }
                if (Na__DevWin__GetPreference(windowKey, defaultPoppedOut)) {
                    shell.popOut();
                    return;
                }
                showDocked();
            },
            popOut : () => {
                if (shell.isInWindow()) { Na__DevWin__Focus(windowKey); return true; }
                const wasOpen = shell.isOpen();
                state.afterWindow = 'hide';

                const win = Na__DevWin__Open({
                    key      : windowKey,
                    title    : titleText + ' - ' + Na__DevShell__APP_NAME,
                    width    : opts.windowWidthPx || 480,
                    height   : opts.windowHeightPx || 820,
                    onReady  : (popup, doc) => {
                        doc.body.appendChild(root);                            // <-- Same element adopted: listeners stay
                        state.inWindow = true;
                        state.open     = true;
                        root.hidden    = false;
                        paintHome();
                        refreshSubtitle();
                        Na__DevShell__CloseDevMenu();
                    },
                    onClosed : onWindowClosed
                });

                if (!win) {
                    toastHere('The browser did not open the window: allow pop-ups for this site, then press Pop Out again.', true);
                    if (!wasOpen) showDocked();
                    return false;
                }

                Na__DevWin__SetPreference(windowKey, true);
                if (!wasOpen && typeof opts.onOpen === 'function') opts.onOpen(body, shell);
                else if (wasOpen && typeof opts.onMove === 'function') opts.onMove(true, shell);
                return true;
            },
            dock : () => {
                Na__DevWin__SetPreference(windowKey, false);
                if (!state.inWindow) return;
                state.afterWindow = 'dock';
                Na__DevWin__Close(windowKey);
            },
            close : async () => {
                if (!shell.isOpen() || state.closing) return true;
                state.closing = true;
                try {
                    if (typeof opts.onBeforeClose === 'function') {
                        const allowed = await opts.onBeforeClose(shell);
                        if (allowed === false) return false;
                    }
                    if (state.inWindow) {
                        state.afterWindow = 'hide';
                        Na__DevWin__Close(windowKey);
                        return true;
                    }
                    finishClose();
                    return true;
                } finally {
                    state.closing = false;
                }
            },
            toggle : () => {
                if (shell.isOpen()) {
                    if (shell.isInWindow()) {
                        Na__DevWin__Focus(windowKey);
                        Na__DevShell__CloseDevMenu();
                        return;
                    }
                    void shell.close();
                    return;
                }
                shell.open();
            }
        };

        paintHome();
        return shell;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Dev Tool Window Shell API
    // ------------------------------------------------------------
    export {
        Na__DevShell__Create
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
