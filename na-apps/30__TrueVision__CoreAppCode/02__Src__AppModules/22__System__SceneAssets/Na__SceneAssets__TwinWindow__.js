// =============================================================================
// TRUEVISION3D - PLACED ASSETS - TWIN-PANEL BROWSER AND CONFIGURATIONS
// =============================================================================
//
// FILE       : Na__SceneAssets__TwinWindow__.js
// NAMESPACE  : Na__SceneTwin
// MODULE     : System - Placed Assets
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Shared twin-panel layout (Asset Browser on the left, tabbed
//              Configurations on the right, with a draggable divider and a
//              narrow docked fallback) for Vegetation, Entourage and Furnishings
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "Look at the vegetation / entourage / furniture assets
//   menus, make them popout windows by default like with the dev tools scene
//   inspector, because they are assset browser type menus this will benefit
//   from a better layout and more space ... create a twin panel Browser /
//   Configurations window for all 3, start with the vegetation and present
//   back to me for approval".
// - TWO PANES SIDE BY SIDE IN A WINDOW. The Asset Browser stays visible on the
//   left while tools, palettes, placement settings, In This Project and the
//   Change Log live in the tabbed Configurations pane on the right. A dragged
//   divider sets the split (remembered per system; double-click resets it).
// - DOCKED OR NARROW FALLBACK. When docked on the page, or resized narrower
//   than the twin breakpoint, an Assets tab joins the strip so both panes stay
//   easy to reach in a single column without horizontal crowding.
// - ONE TOOL MOUNTED AT A TIME, as Na__SceneAssets__Hub__.js: opening a tab
//   unmounts the previous one first (disarming any tool on the 3D model), and
//   a later open always wins over an older async mount.
//
// INTEGRATION:
// - Used by ../24__System__Vegetation/10__Ui__Panels/Na__Vegetation__AssetBrowser__.js,
//   and ready for Entourage and Furnishings once Vegetation is approved.
// - Styles: ./Na__SceneAssets__Styles__.css, added by Na__SceneChanges__AddStyles.
// - Staff only: nothing on a client's path imports this file.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.2.0 (TrueVision3D v2.190.47)
// - Optional browserTabs support on the left pane header (Asset Browser |
//   Palette Browser) with per-tab count pills, setBrowserTab(key, { reveal }),
//   currentBrowserTab, setBrowserTabCount and showConfigInNarrow for seamless
//   docked/narrow switching.
//
// 15-Dec-2026 - Version 0.1.0 (TrueVision3D v2.190.44, ValeVision3D v2.99.52)
// - Optional headerTabSlot mounts the tool tab strip in the top window bar when
//   wide (freeing vertical space in the right pane and letting each tool occupy
//   more horizontal room), returning it cleanly to the pane top when docked or
//   narrow; supports optional section.dividerBefore visual grouping.
//
// 15-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.34, ValeVision3D v2.99.43)
// - Initial build: shared twin-panel Browser / Configurations host, draggable
//   split divider, narrow/docked single-column fallback, and Pop Out / Dock
//   button icons matching the Scene Inspector family.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports and Constants
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Shared Icons and Stylesheet
    // ------------------------------------------------------------
    import { Na__SceneChanges__AddStyles, Na__SceneChanges__Icon } from './Na__SceneAssets__ChangesPanel__.js';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Split Persistence and Responsive Threshold
    // ------------------------------------------------------------
    const Na__SceneTwin__STORE_PREFIX  = 'TrueVision3D__TwinWindow__';         // <-- Followed by <key>__SplitPercent
    const Na__SceneTwin__DEFAULT_SPLIT = 54;                                   // <-- Left Browser share in percent
    const Na__SceneTwin__MIN_SPLIT     = 32;
    const Na__SceneTwin__MAX_SPLIT     = 72;
    const Na__SceneTwin__NARROW_PX     = 660;                                  // <-- Below this width (or docked), collapse to single column with Assets tab
    const Na__SceneTwin__BROWSER_KEY   = 'assets';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers and Shared Icons
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Make an Element
    // ------------------------------------------------------------
    function Na__SceneTwin__El(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined && text !== null) el.textContent = text;
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read a Saved Split Percentage, or Default
    // ------------------------------------------------------------
    function Na__SceneTwin__ReadSplit(key, fallback) {
        const def = Number.isFinite(fallback) ? fallback : Na__SceneTwin__DEFAULT_SPLIT;
        if (!key) return def;
        try {
            const raw = window.localStorage.getItem(Na__SceneTwin__STORE_PREFIX + key + '__SplitPercent');
            const val = Number(raw);
            if (Number.isFinite(val) && val >= Na__SceneTwin__MIN_SPLIT && val <= Na__SceneTwin__MAX_SPLIT) return val;
        } catch (error) { /* storage unavailable */ }
        return def;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Remember the Split Percentage
    // ------------------------------------------------------------
    function Na__SceneTwin__WriteSplit(key, percent) {
        if (!key) return;
        try {
            window.localStorage.setItem(Na__SceneTwin__STORE_PREFIX + key + '__SplitPercent', String(Math.round(percent * 10) / 10));
        } catch (error) { /* storage unavailable */ }
    }
    // ------------------------------------------------------------


    // FUNCTION | Pop Out Icon SVG (matches Scene Inspector head button family)
    // ------------------------------------------------------------
    function Na__SceneTwin__PopOutIcon() {
        return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">'
            + '<path d="M14 4h6v6M20 4l-9 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
            + '<path d="M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
            + '</svg>';
    }
    // ------------------------------------------------------------


    // FUNCTION | Dock Icon SVG (matches Scene Inspector head button family)
    // ------------------------------------------------------------
    function Na__SceneTwin__DockIcon() {
        return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">'
            + '<rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/>'
            + '<line x1="9" y1="4" x2="9" y2="20" stroke="currentColor" stroke-width="1.8"/>'
            + '<path d="M15 9l-3 3 3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
            + '</svg>';
    }
    // ------------------------------------------------------------


    // FUNCTION | Project Code for the Window Subtitle ("64135__Washington")
    // ------------------------------------------------------------
    function Na__SceneTwin__ProjectSubtitle() {
        try {
            const params = new URLSearchParams(window.location.search);
            return params.get('project') || params.get('project-folder') || '';
        } catch (error) {
            return '';
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Twin-Panel Host
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One Tab Button in the Configurations Strip
    // ------------------------------------------------------------
    function Na__SceneTwin__MakeTab(spec) {
        const button = Na__SceneTwin__El('button', 'na-scene-twin__tab');
        button.type = 'button';
        button.dataset.section = spec.key;
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-selected', 'false');
        if (spec.title) button.title = spec.title;
        if (spec.icon) button.appendChild(Na__SceneChanges__Icon(spec.icon, 'na-scene-twin__tab-icon'));
        button.appendChild(Na__SceneTwin__El('span', 'na-scene-twin__tab-label', spec.label));
        return button;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Twin-Panel Browser / Configurations Host into a Panel Body
    // ------------------------------------------------------------
    // options: {
    //     key               : string,
    //     browserTitle      : string,
    //     browserTabLabel   : string,
    //     browserTabIcon    : string,
    //     browserTabs       : [{ key, label, title }] | null,
    //     defaultBrowserTab : string,
    //     onBrowserTabChange: (key) => {},
    //     defaultTab        : string,
    //     defaultSplitPct   : number,
    //     headerTabSlot     : HTMLElement | null,
    //     sections          : [{ key, label, icon, title, dividerBefore, mount(body, controls) }],
    //     onOpened          : (key) => {}
    // }
    // ------------------------------------------------------------
    function Na__SceneTwin__Create(holder, options) {
        const opts = options || {};
        Na__SceneChanges__AddStyles();
        holder.classList.add('na-scene-twin-host');
        holder.textContent = '';

        const defaultSplit = Number.isFinite(opts.defaultSplitPct) ? opts.defaultSplitPct : Na__SceneTwin__DEFAULT_SPLIT;
        let splitPct       = Na__SceneTwin__ReadSplit(opts.key, defaultSplit);
        let narrow         = false;
        let narrowShowBrowser = false;
        let current        = '';
        let unmount        = null;
        let token          = 0;
        let destroyed      = false;

        const browserTabsSpec = Array.isArray(opts.browserTabs) && opts.browserTabs.length > 0 ? opts.browserTabs : null;
        let activeBrowserTab  = browserTabsSpec
            ? (opts.defaultBrowserTab || browserTabsSpec[0].key)
            : '';
        const browserTabEntries = new Map();

        const root = Na__SceneTwin__El('div', 'na-scene-twin');

        // LEFT PANE | Asset Browser (or tabbed Asset Browser / Palette Browser)
        const browserPane = Na__SceneTwin__El('section', 'na-scene-twin__browser');
        browserPane.setAttribute('aria-label', opts.browserTitle || 'Asset Browser');

        const browserHead = Na__SceneTwin__El('div', 'na-scene-twin__pane-head');
        const browserTitleWrap = Na__SceneTwin__El('div', 'na-scene-twin__pane-title-wrap');
        if (browserTabsSpec) {
            browserHead.classList.add('na-scene-twin__pane-head--tabbed');
            const bTabs = Na__SceneTwin__El('div', 'na-scene-twin__browser-tabs');
            bTabs.setAttribute('role', 'tablist');
            bTabs.setAttribute('aria-label', 'Browser views');
            browserTabsSpec.forEach((spec) => {
                const btn = Na__SceneTwin__El('button', 'na-scene-twin__browser-tab');
                btn.type = 'button';
                btn.dataset.browserTab = spec.key;
                btn.setAttribute('role', 'tab');
                btn.setAttribute('aria-selected', spec.key === activeBrowserTab ? 'true' : 'false');
                if (spec.title) btn.title = spec.title;
                btn.appendChild(Na__SceneTwin__El('span', 'na-scene-twin__browser-tab-label', spec.label));
                const countEl = Na__SceneTwin__El('span', 'na-scene-twin__browser-tab-count');
                countEl.hidden = true;
                btn.appendChild(countEl);
                btn.addEventListener('click', () => {
                    twin.setBrowserTab(spec.key);
                });
                bTabs.appendChild(btn);
                browserTabEntries.set(spec.key, { spec, button : btn, countEl });
            });
            browserTitleWrap.appendChild(bTabs);
        } else {
            browserTitleWrap.appendChild(Na__SceneTwin__El('span', 'na-scene-twin__pane-title', opts.browserTitle || 'Asset Browser'));
        }
        const browserCount = Na__SceneTwin__El('span', 'na-scene-twin__pane-count');
        browserCount.hidden = true;
        browserTitleWrap.appendChild(browserCount);
        browserHead.appendChild(browserTitleWrap);

        const browserHeadActions = Na__SceneTwin__El('div', 'na-scene-twin__pane-actions');
        browserHead.appendChild(browserHeadActions);
        browserPane.appendChild(browserHead);

        const browserBar = Na__SceneTwin__El('div', 'na-scene-twin__browser-bar');
        browserPane.appendChild(browserBar);

        const browserBody = Na__SceneTwin__El('div', 'na-scene-twin__browser-scroll');
        browserPane.appendChild(browserBody);

        // DRAGGABLE SPLIT DIVIDER | Resizes Left Browser vs Right Configurations
        const split = Na__SceneTwin__El('div', 'na-scene-twin__split');
        split.setAttribute('role', 'separator');
        split.setAttribute('aria-orientation', 'vertical');
        split.setAttribute('aria-label', 'Resize Browser and Configurations panes');
        split.title = 'Drag to resize panes. Double-click to reset.';

        // RIGHT PANE | Tabbed Configurations
        const configPane = Na__SceneTwin__El('section', 'na-scene-twin__config');
        configPane.setAttribute('aria-label', 'Configurations');

        const tabStrip = Na__SceneTwin__El('div', 'na-scene-twin__tabs');
        tabStrip.setAttribute('role', 'tablist');
        configPane.appendChild(tabStrip);

        const configBody = Na__SceneTwin__El('div', 'na-scene-twin__config-scroll');
        configPane.appendChild(configBody);

        root.appendChild(browserPane);
        root.appendChild(split);
        root.appendChild(configPane);
        holder.appendChild(root);

        // APPLY SPLIT WIDTH | Percentage on Browser, flex 1 on Configurations
        const applySplit = (pct) => {
            splitPct = Math.max(Na__SceneTwin__MIN_SPLIT, Math.min(Na__SceneTwin__MAX_SPLIT, pct));
            root.style.setProperty('--na-twin-browser-w', splitPct + '%');
        };
        applySplit(splitPct);

        // DRAG HANDLER | Runs against ownerDocument.defaultView so pop-out windows drag smoothly
        let activeDragClean = null;
        split.addEventListener('pointerdown', (event) => {
            if (narrow || event.button !== 0) return;
            event.preventDefault();
            const ownerWin = (split.ownerDocument && split.ownerDocument.defaultView) || window;
            const rect = root.getBoundingClientRect();
            if (!(rect.width > 0)) return;
            root.classList.add('is-resizing');
            const onMove = (moveEvent) => {
                const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
                applySplit(pct);
            };
            const onUp = () => {
                root.classList.remove('is-resizing');
                ownerWin.removeEventListener('pointermove', onMove);
                ownerWin.removeEventListener('pointerup', onUp);
                ownerWin.removeEventListener('pointercancel', onUp);
                activeDragClean = null;
                Na__SceneTwin__WriteSplit(opts.key, splitPct);
            };
            activeDragClean = onUp;
            ownerWin.addEventListener('pointermove', onMove);
            ownerWin.addEventListener('pointerup', onUp);
            ownerWin.addEventListener('pointercancel', onUp);
        });
        split.addEventListener('dblclick', () => {
            if (narrow) return;
            applySplit(defaultSplit);
            Na__SceneTwin__WriteSplit(opts.key, splitPct);
        });

        // TABS | Narrow-only Assets tab first, then every configuration section
        const entries = new Map();
        const browserTab = Na__SceneTwin__MakeTab({
            key   : Na__SceneTwin__BROWSER_KEY,
            label : opts.browserTabLabel || 'Assets',
            icon  : opts.browserTabIcon || '',
            title : 'Show the Asset Browser'
        });
        browserTab.classList.add('na-scene-twin__tab--narrow-only');
        browserTab.addEventListener('click', () => {
            if (!narrow) return;
            narrowShowBrowser = true;
            paintTabs();
        });
        tabStrip.appendChild(browserTab);

        const headerTabSlot = opts.headerTabSlot || null;
        const defaultTab = opts.defaultTab || (opts.sections && opts.sections[0] ? opts.sections[0].key : '');

        const placeTabs = () => {
            const panel = holder.closest('.na-veg-panel');
            const useHeader = Boolean(headerTabSlot && !narrow);
            if (useHeader) {
                if (tabStrip.parentNode !== headerTabSlot) {
                    headerTabSlot.textContent = '';
                    headerTabSlot.appendChild(tabStrip);
                }
                headerTabSlot.hidden = false;
                tabStrip.classList.add('na-scene-twin__tabs--header');
                if (panel) panel.classList.add('na-veg-panel--header-tabs');
            } else {
                if (tabStrip.parentNode !== configPane) {
                    configPane.insertBefore(tabStrip, configBody);
                }
                if (headerTabSlot) headerTabSlot.hidden = true;
                tabStrip.classList.remove('na-scene-twin__tabs--header');
                if (panel) panel.classList.remove('na-veg-panel--header-tabs');
            }
        };

        const paintBrowserTabs = () => {
            if (!browserTabsSpec) return;
            browserTabEntries.forEach((entry, key) => {
                const active = key === activeBrowserTab;
                entry.button.classList.toggle('na-scene-twin__browser-tab--active', active);
                entry.button.setAttribute('aria-selected', active ? 'true' : 'false');
                if (active) browserPane.setAttribute('aria-label', entry.spec.label || opts.browserTitle || 'Asset Browser');
            });
        };

        const paintTabs = () => {
            const showBrowserInNarrow = narrow && narrowShowBrowser;
            root.classList.toggle('na-scene-twin--narrow', narrow);
            root.classList.toggle('na-scene-twin--narrow-browser', showBrowserInNarrow);
            browserTab.classList.toggle('na-scene-twin__tab--active', showBrowserInNarrow);
            browserTab.setAttribute('aria-selected', showBrowserInNarrow ? 'true' : 'false');
            entries.forEach((entry, key) => {
                const active = !showBrowserInNarrow && current === key;
                entry.tab.classList.toggle('na-scene-twin__tab--active', active);
                entry.tab.setAttribute('aria-selected', active ? 'true' : 'false');
            });
            placeTabs();
        };

        // TAKE DOWN ACTIVE CONFIG SECTION | Always unmounts so tools release the model cleanly
        const takeDown = () => {
            const stop = unmount;
            unmount = null;
            if (stop) {
                try {
                    stop();
                } catch (error) {
                    console.warn('[TrueVision3D Placed Assets] A configuration tab did not stop cleanly:', error);
                }
            }
            configBody.textContent = '';
            current = '';
        };

        const twin = {
            root,
            browserHeadActions,
            browserBar,
            browserBody,
            configBody,

            async open(key) {
                if (destroyed) return;
                if (key === Na__SceneTwin__BROWSER_KEY) {
                    if (narrow) {
                        narrowShowBrowser = true;
                        paintTabs();
                        return;
                    }
                    key = defaultTab;
                }
                const entry = entries.get(key);
                if (!entry) return;
                narrowShowBrowser = false;
                if (current === key) {
                    paintTabs();
                    return;
                }
                takeDown();
                const mine = ++token;
                current = key;
                paintTabs();

                let result = null;
                try {
                    result = await entry.section.mount(configBody, {
                        fold : () => {
                            if (current === key) twin.fold();
                        }
                    });
                } catch (error) {
                    console.warn('[TrueVision3D Placed Assets] ' + entry.section.label + ' could not open:', error);
                }
                if (mine !== token || destroyed) {
                    if (typeof result === 'function') result();
                    return;
                }
                unmount = typeof result === 'function' ? result : null;
                if (opts.onOpened) opts.onOpened(key);
            },

            fold() {
                if (destroyed) return;
                if (defaultTab && entries.has(defaultTab) && current !== defaultTab) {
                    twin.open(defaultTab);
                    return;
                }
                token++;
                takeDown();
                paintTabs();
                if (opts.onOpened) opts.onOpened('');
            },

            current() {
                if (narrow && narrowShowBrowser) return Na__SceneTwin__BROWSER_KEY;
                return current;
            },

            setCount(key, count) {
                const entry = entries.get(key);
                if (!entry) return;
                let badge = entry.tab.querySelector('.na-scene-count');
                if (!(count > 0)) {
                    if (badge) badge.remove();
                    return;
                }
                if (!badge) {
                    badge = Na__SceneTwin__El('span', 'na-scene-count');
                    entry.tab.appendChild(badge);
                }
                badge.textContent = String(count);
            },

            setBrowserCount(text) {
                browserCount.textContent = text || '';
                browserCount.hidden = !text;
            },

            setBrowserTab(key, tabOptions) {
                if (destroyed || !browserTabsSpec || !browserTabEntries.has(key)) return;
                const tabOpts = tabOptions || {};
                const changed = activeBrowserTab !== key;
                activeBrowserTab = key;
                paintBrowserTabs();
                if (tabOpts.reveal === true && narrow) {
                    narrowShowBrowser = true;
                    paintTabs();
                }
                if ((changed || tabOpts.force === true) && typeof opts.onBrowserTabChange === 'function') {
                    opts.onBrowserTabChange(key);
                }
            },

            currentBrowserTab() {
                return activeBrowserTab;
            },

            setBrowserTabCount(key, count) {
                const entry = browserTabEntries.get(key);
                if (!entry) return;
                if (count === undefined || count === null || count === '') {
                    entry.countEl.textContent = '';
                    entry.countEl.hidden = true;
                    return;
                }
                entry.countEl.textContent = String(count);
                entry.countEl.hidden = false;
            },

            showConfigInNarrow() {
                if (destroyed || !narrow || !narrowShowBrowser) return;
                narrowShowBrowser = false;
                paintTabs();
            },

            isNarrow() {
                return narrow;
            },

            syncLayout() {
                if (destroyed) return;
                const panel = holder.closest('.na-veg-panel');
                const docked = Boolean(panel && !panel.classList.contains('na-veg-panel--window'));
                const width  = root.getBoundingClientRect().width;
                const nextNarrow = docked || (width > 0 && width < Na__SceneTwin__NARROW_PX);
                if (nextNarrow !== narrow) {
                    narrow = nextNarrow;
                    if (!narrow) narrowShowBrowser = false;
                    paintTabs();
                }
            },

            destroy() {
                destroyed = true;
                token++;
                if (activeDragClean) activeDragClean();
                if (observer) {
                    try { observer.disconnect(); } catch (error) { /* already gone */ }
                }
                takeDown();
                entries.clear();
                const panel = holder.closest('.na-veg-panel');
                if (panel) panel.classList.remove('na-veg-panel--header-tabs');
                tabStrip.remove();
                if (headerTabSlot) {
                    headerTabSlot.textContent = '';
                    headerTabSlot.hidden = true;
                }
                holder.textContent = '';
                holder.classList.remove('na-scene-twin-host');
            }
        };

        (opts.sections || []).forEach((section) => {
            if (section.dividerBefore) {
                const divider = Na__SceneTwin__El('span', 'na-scene-twin__tab-divider');
                divider.setAttribute('aria-hidden', 'true');
                tabStrip.appendChild(divider);
            }
            const tab = Na__SceneTwin__MakeTab(section);
            tab.addEventListener('click', () => {
                twin.open(section.key);
            });
            tabStrip.appendChild(tab);
            entries.set(section.key, { section, tab });
        });

        // RESPONSIVE OBSERVER | Adapts smoothly when the pop-out window resizes
        let observer = null;
        if (typeof ResizeObserver === 'function') {
            observer = new ResizeObserver(() => twin.syncLayout());
            observer.observe(root);
        }
        twin.syncLayout();
        paintBrowserTabs();
        paintTabs();

        return twin;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Twin-Panel Host API
    // ------------------------------------------------------------
    export {
        Na__SceneTwin__Create,
        Na__SceneTwin__PopOutIcon,
        Na__SceneTwin__DockIcon,
        Na__SceneTwin__ProjectSubtitle
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
