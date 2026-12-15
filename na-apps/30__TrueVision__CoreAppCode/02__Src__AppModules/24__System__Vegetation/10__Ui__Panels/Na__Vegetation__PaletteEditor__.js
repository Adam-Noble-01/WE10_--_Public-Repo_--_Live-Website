// =============================================================================
// TRUEVISION3D - VEGETATION - THE PALETTE EDITOR
// =============================================================================
//
// FILE       : Na__Vegetation__PaletteEditor__.js
// NAMESPACE  : Na__VegPalUi
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Named mixes of plants, each with a probability slider, live
//              horizontal foliage preview, palette categories, and permanent
//              global palette saving for Managers and App Admins
// CREATED    : 04-Nov-2026
//
// DESCRIPTION:
// - Adam, 04-Nov-2026: "creates a pallette and you can assign proibability for the items in
//   the selection so you can mix and match". Named, several per project (plan, D22), saved
//   in the project's object. The percentages shown are each weight's share, live.
// - ONE PROJECT, ONE LIST OF PALETTES. A new project gets one, Mixed Planting, with every
//   asset at its own default weight, so a tool is ready as soon as it opens.
// - A PATH OR PATCH IS DRAWN FROM ITS PALETTE, so moving a slider redraws what uses it, and
//   a palette in use cannot be deleted out from under them.
// - EACH ITEM HAS A SCALE, on top of the tool's own, for the one plant in a mix that is too big.
// - HORIZONTAL FOLIAGE PREVIEW (Adam, 15-Dec-2026): mounts Na__Vegetation__PalettePreview__.js
//   at the top of the editor so the user sees a live left-to-right architectural elevation
//   of the actual rendered foliage collection at true relative scale and weight shares.
// - GLOBAL SAVED PALETTES AND CATEGORIES (Adam, 15-Dec-2026): permanent company palettes live
//   on the server (56__UserData__VegetationPalettes/VegetationPalettes__Global__.json via
//   Na__Vegetation__GlobalPalettes__.js), grouped by category. Every staff member can load
//   any global palette into a project (copying it in with its proven scale, spacing and brush
//   settings so later global edits never alter existing projects). Managers and App Admins can
//   save new permanent global palettes, update existing ones, assign or create categories, and
//   retire unused global palettes.
// - A PICTURE OF EVERY PLANT (Adam, 12-Nov-2026): each item has its plant drawn small beside
//   its name, by the same code as the cards (handed in by the asset browser).
//
// INTEGRATION:
// - Used by ../20__System__Tools/Na__Vegetation__LinearTool__.js and
//   ../20__System__Tools/Na__Vegetation__BushTool__.js. The + Mix on a card in
//   ./Na__Vegetation__AssetBrowser__.js adds to the palette last worked on.
// - @delegate: ./Na__Vegetation__PalettePreview__.js
// - @delegate: ../02__Core__Data/Na__Vegetation__GlobalPalettes__.js
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 24__System__Vegetation/10__Ui__Panels/Na__Vegetation__PaletteEditor__.js (ValeVision3D v2.99.46)
// - Ported on     : 15-Dec-2026 for TrueVision3D v2.190.36
// - Parity        : identical (header and localhost global-palette hint wording apart)
// - Divergences   : Global palette saving goes through TrueVision's localhost UserConfig API
//                   (Na__Vegetation__GlobalPalettes__.js -> ProjectVision__TrueVisionUserConfig__Api__.py).
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.6.0 (TrueVision3D v2.190.47)
// - Replaced the cramped palette picker dropdown and duplicate category pills in
//   the right pane with a clean Active Palette header banner and Browse Palettes
//   button pointing straight to the new visual Palette Browser tab.
// - Added micro-labels to Name and Category, exported CategoryOf, LayoutOf,
//   BrushWords, CreateNew and SetBrowseHandler for the Palette Browser, formats
//   sub-1.0 brush densities to 2 decimal places, and emits meta change events.
//
// 15-Dec-2026 - Version 1.5.0 (ValeVision3D v2.99.49)
// - Horizontal left-to-right foliage preview strip (Na__Vegetation__PalettePreview__.js),
//   updating live as weights, item scales or tool scale/spacing change.
// - Global permanent palettes backed by /api/valevision/vegetation/palettes for Managers
//   and App Admins (save new, update existing, retire with confirmation, include tool layout,
//   preserve per-item plant scales).
// - Palette category grouping in the picker, category filter pills, per-palette category
//   assignment, and on-the-fly custom palette category creation.
//
// 15-Dec-2026 - Version 1.4.1 (ValeVision3D v2.99.43)
// - Add a Plant starts folded by default (the twin-panel Asset Browser sits
//   beside the palette with + Mix on every card), and switching, creating or
//   deleting palettes dispatches na-vegetation-palette-changed so Browser cards
//   update their In Mix badges live.
//
// 15-Dec-2026 - Version 1.4.0 (ValeVision3D v2.99.46)
// - A palette used by a saved painted brush patch cannot be deleted out from under it,
//   as with paths. Dispatches na-vegetation-palette-changed when items, item scales or
//   probability weights change so an active edited brush patch updates live.
//
// 17-Nov-2026 - Version 1.3.0 (ValeVision3D v2.99.0, TrueVision3D v2.189.0)
// - A standard palette's own brush (Palette__BrushDensityPerSquareM, __BrushMinSpacingMm) goes
//   to the tool with its layout, and the toast and the hint say it.
//
// 12-Nov-2026 - Version 1.2.0 (ValeVision3D v2.97.0)
// - Standard palettes in the palette list, copied in on choice with their plant scale and spacing.
//   A picture beside each plant, and Add a Plant as picture tiles in place of a list of names.
//
// 04-Nov-2026 - Version 1.1.0 (ValeVision3D v2.86.0)
// - A scale on each item. A palette of one plant, for a card's Draw Path. A default weight of 0.
//
// 04-Nov-2026 - Version 1.0.0 (ValeVision3D v2.85.0)
// - Initial build: Stage 6 of ValeVision__PLAN__VegetationSystem__.md.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Shell, Runtime, Data, Global Palettes and Preview
    // ------------------------------------------------------------
    import {
        Na__VegShell__El,
        Na__VegShell__Button,
        Na__VegShell__Choice,
        Na__VegShell__Tick,
        Na__VegShell__MarkChanged,
        Na__VegShell__BeforeChange,
        Na__VegShell__Toast,
        Na__VegShell__Config
    } from './Na__Vegetation__PanelShell__.js';
    import { Na__VegPalPrev__Mount } from './Na__Vegetation__PalettePreview__.js';
    import {
        Na__VegRun__GetSceneData,
        Na__VegRun__SyncPlants,
        Na__VegRun__EnsureRecipe,
        Na__VegRun__RecipeFor
    } from '../03__System__SceneLayer/Na__Vegetation__Runtime__.js';
    import { Na__VegData__NextUid, Na__VegData__FindPalette, Na__VegData__IsWallRecipe } from '../02__Core__Data/Na__Vegetation__SceneData__.js';
    import { Na__VegLib__LoadCatalogue, Na__VegLib__LoadAsset } from '../02__Core__Data/Na__Vegetation__Library__.js';
    import {
        Na__SceneCache__GetConfig,
        Na__SceneCache__GetRecipe
    } from '../../22__System__SceneAssets/Na__SceneAssets__BrowserCache__.js';
    import { Na__SceneFeed__MapPool } from '../../22__System__SceneAssets/Na__SceneAssets__ProgressiveFeed__.js';
    import {
        Na__VegGlobalPal__CHANGED_EVENT,
        Na__VegGlobalPal__DEFAULT_CATEGORY,
        Na__VegGlobalPal__Get,
        Na__VegGlobalPal__CanWrite,
        Na__VegGlobalPal__Load,
        Na__VegGlobalPal__Save,
        Na__VegGlobalPal__Delete
    } from '../02__Core__Data/Na__Vegetation__GlobalPalettes__.js';
    import { Na__VegBrush__SharesOf } from '../01__Core__Engine/Na__Vegetation__BrushModel__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Slider Range and Picture Sizes
    // ------------------------------------------------------------
    const Na__VegPalUi__WEIGHT_MAX       = 100;
    const Na__VegPalUi__FIRST_NAME       = 'Mixed Planting';
    const Na__VegPalUi__ADDED_WEIGHT     = 25;
    const Na__VegPalUi__ONLY_WEIGHT      = 100;
    const Na__VegPalUi__CUSTOM_CATEGORY  = '__custom__';
    const Na__VegPalUi__ITEM_PIC         = { w : 58, h : 50 };                 // <-- Beside a plant in the mix
    const Na__VegPalUi__TILE_PIC         = { w : 78, h : 52 };                 // <-- A tile of Add a Plant
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Palette Last Worked On, and Mounted Editors
    // ------------------------------------------------------------
    const Na__VegPalUi__State = {
        currentUid     : '',
        editors        : new Set(),                                            // <-- Each is { draw, refreshPreview }
        onOpenBrowser  : null,                                                 // <-- Registered by AssetBrowser to flip left pane to Palette Browser
        drawPicture    : null,                                                 // <-- (canvas, recipe, size), handed in by the asset browser
        pictures       : new Map(),                                            // <-- 'assetId|wxh' -> drawn canvas
        addOpen        : false,                                                // <-- Folded by default: Browser sits right beside with + Mix
        globalListener : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Data
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Tell Every Mounted Editor to Draw Itself Again
    // ------------------------------------------------------------
    function Na__VegPalUi__RefreshAll() {
        Na__VegPalUi__State.editors.forEach((entry) => entry.draw());
    }
    // ------------------------------------------------------------


    // FUNCTION | Redraw Every Mounted Horizontal Foliage Preview (e.g. Tool Scale Changed)
    // ------------------------------------------------------------
    function Na__VegPalUi__RefreshPreviews(immediate) {
        Na__VegPalUi__State.editors.forEach((entry) => {
            if (entry.refreshPreview) entry.refreshPreview(immediate === true);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell Listening Tools That a Palette's Mix or Selection Changed
    // ------------------------------------------------------------
    function Na__VegPalUi__NotifyChanged(paletteUid, kind) {
        if (typeof window !== 'undefined' && paletteUid) {
            window.dispatchEvent(new CustomEvent('na-vegetation-palette-changed', {
                detail : { paletteUid, kind : kind || 'mix' }
            }));
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ordered Unique List of Known Palette Categories
    // ------------------------------------------------------------
    function Na__VegPalUi__AllCategories(sceneData) {
        const seen = new Set();
        const out  = [];
        const add  = (raw) => {
            const clean = typeof raw === 'string' ? raw.trim() : '';
            if (!clean) return;
            const key = clean.toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            out.push(clean);
        };
        const cfg = Na__VegShell__Config();
        const starters = cfg && cfg.Vegetation__Categories__Config
            ? cfg.Vegetation__Categories__Config.Vegetation__Categories__PaletteStarterGroups
            : null;
        (Na__VegGlobalPal__Get().categories || []).forEach(add);
        (starters || []).forEach(add);
        if (sceneData && Array.isArray(sceneData.Vegetation__SceneData__Palettes)) {
            sceneData.Vegetation__SceneData__Palettes.forEach((row) => {
                if (row) add(row.Vegetation__Palette__Category);
            });
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve a Project Palette's Category Label
    // ------------------------------------------------------------
    function Na__VegPalUi__CategoryOf(palette, globals) {
        if (palette && palette.Vegetation__Palette__Category && String(palette.Vegetation__Palette__Category).trim()) {
            return String(palette.Vegetation__Palette__Category).trim();
        }
        if (palette && palette.Vegetation__Palette__StandardId) {
            const match = (globals || []).find((row) => row.Palette__Id === palette.Vegetation__Palette__StandardId);
            if (match && match.Palette__Category) return match.Palette__Category;
        }
        return Na__VegGlobalPal__DEFAULT_CATEGORY;
    }
    // ------------------------------------------------------------


    // FUNCTION | Make Sure the Project Has a Palette, and Say Which Is Current
    // ------------------------------------------------------------
    async function Na__VegPalUi__Ensure() {
        const sceneData = Na__VegRun__GetSceneData();
        const palettes  = sceneData.Vegetation__SceneData__Palettes;
        if (palettes.length === 0) {
            const catalogue = await Na__VegLib__LoadCatalogue();
            const cfg       = Na__SceneCache__GetConfig();
            const loaded    = await Na__SceneFeed__MapPool(
                catalogue || [],
                cfg.fetchConcurrency,
                (row) => Na__SceneCache__GetRecipe(
                    'vegetation',
                    row.Asset__Id,
                    row.Asset__Version || '',
                    () => Na__VegLib__LoadAsset(row.Asset__Id)
                )
            );
            const assets = loaded.filter(Boolean);
            palettes.push({
                Vegetation__Palette__Uid      : Na__VegData__NextUid('PAL', palettes, 'Vegetation__Palette__Uid'),
                Vegetation__Palette__Name     : Na__VegPalUi__FIRST_NAME,
                Vegetation__Palette__Category : Na__VegGlobalPal__DEFAULT_CATEGORY,
                Vegetation__Palette__Items    : assets
                    .filter((asset) => !Na__VegData__IsWallRecipe(asset) && (!asset.Asset__Placement || asset.Asset__Placement.Placement__DefaultWeight !== 0))
                    .map((asset) => ({
                        Vegetation__PaletteItem__AssetId : asset.Asset__Id,
                        Vegetation__PaletteItem__Weight  : (asset.Asset__Placement && asset.Asset__Placement.Placement__DefaultWeight) || Na__VegPalUi__ADDED_WEIGHT
                    }))
            });                                                                // <-- Not marked as a change: only looking at a tool asks no question on leaving
        }
        if (!Na__VegData__FindPalette(sceneData, Na__VegPalUi__State.currentUid)) {
            Na__VegPalUi__State.currentUid = palettes[0].Vegetation__Palette__Uid;
        }
        return Na__VegPalUi__State.currentUid;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Palette Last Worked On
    // ------------------------------------------------------------
    function Na__VegPalUi__CurrentUid() {
        return Na__VegPalUi__State.currentUid;
    }
    function Na__VegPalUi__SetCurrentUid(uid) {
        const changed = Na__VegPalUi__State.currentUid !== uid;
        Na__VegPalUi__State.currentUid = uid;
        Na__VegPalUi__RefreshAll();
        if (changed) Na__VegPalUi__NotifyChanged(uid, 'select');
    }
    // ------------------------------------------------------------


    // FUNCTION | Add an Asset to the Palette Last Worked On
    // ------------------------------------------------------------
    // What + Mix on a card does. Already there, it says so rather than doubling it.
    // ------------------------------------------------------------
    async function Na__VegPalUi__AddAsset(assetId, assetName) {
        await Na__VegPalUi__Ensure();
        const sceneData = Na__VegRun__GetSceneData();
        const palette = Na__VegData__FindPalette(sceneData, Na__VegPalUi__State.currentUid);
        const items = palette.Vegetation__Palette__Items;
        if (items.some((item) => item.Vegetation__PaletteItem__AssetId === assetId)) {
            Na__VegShell__Toast((assetName || assetId) + ' is already in ' + palette.Vegetation__Palette__Name + '.', false);
            return false;
        }
        Na__VegShell__BeforeChange('');
        items.push({ Vegetation__PaletteItem__AssetId : assetId, Vegetation__PaletteItem__Weight : Na__VegPalUi__ADDED_WEIGHT });
        Na__VegShell__MarkChanged();
        await Na__VegRun__EnsureRecipe(assetId);
        await Na__VegRun__SyncPlants();
        Na__VegPalUi__NotifyChanged(palette.Vegetation__Palette__Uid);
        Na__VegPalUi__RefreshAll();
        Na__VegShell__Toast((assetName || assetId) + ' added to ' + palette.Vegetation__Palette__Name + '.', false);
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What a Global Palette Was Proven At, for a Tool's onPick
    // ------------------------------------------------------------
    function Na__VegPalUi__LayoutOf(standard) {
        const layout = { plantScale : standard.Palette__PlantScale, spacingMm : standard.Palette__SpacingMm };
        if (standard.Palette__BrushDensityPerSquareM > 0) layout.brushDensity   = standard.Palette__BrushDensityPerSquareM;
        if (standard.Palette__BrushMinSpacingMm > 0)      layout.brushSpacingMm = standard.Palette__BrushMinSpacingMm;
        return layout;
    }
    function Na__VegPalUi__BrushWords(standard) {
        if (!(standard.Palette__BrushDensityPerSquareM > 0) || !(standard.Palette__BrushMinSpacingMm > 0)) return '';
        const density = Number(standard.Palette__BrushDensityPerSquareM);
        const densTxt = density < 1 ? density.toFixed(2) : density.toFixed(1);
        return ', brushed at ' + densTxt + ' per sq m, ' + Math.round(standard.Palette__BrushMinSpacingMm) + ' mm apart';
    }
    // ------------------------------------------------------------


    // FUNCTION | Take a Global Palette into the Project, Found or Copied, and Made Current
    // ------------------------------------------------------------
    // A copy made earlier is found by its StandardId and used as it now stands, so a project's
    // own changes to it are kept. Returns its uid.
    // ------------------------------------------------------------
    async function Na__VegPalUi__TakeStandard(standard) {
        await Na__VegPalUi__Ensure();
        const sceneData = Na__VegRun__GetSceneData();
        const palettes  = sceneData.Vegetation__SceneData__Palettes;
        let palette = palettes.find((row) => row.Vegetation__Palette__StandardId === standard.Palette__Id);
        if (!palette) {
            Na__VegShell__BeforeChange('');
            palette = {
                Vegetation__Palette__Uid        : Na__VegData__NextUid('PAL', palettes, 'Vegetation__Palette__Uid'),
                Vegetation__Palette__Name       : standard.Palette__Name,
                Vegetation__Palette__Category   : standard.Palette__Category || Na__VegGlobalPal__DEFAULT_CATEGORY,
                Vegetation__Palette__StandardId : standard.Palette__Id,
                Vegetation__Palette__Items      : (standard.Palette__Items || []).map((item) => {
                    const row = {
                        Vegetation__PaletteItem__AssetId : item.Item__AssetId,
                        Vegetation__PaletteItem__Weight  : item.Item__Weight
                    };
                    if (item.Item__PlantScale > 0 && item.Item__PlantScale !== 1) {
                        row.Vegetation__PaletteItem__PlantScale = item.Item__PlantScale;
                    }
                    return row;
                })
            };
            palettes.push(palette);
            Na__VegShell__MarkChanged();
        }
        for (const item of palette.Vegetation__Palette__Items) await Na__VegRun__EnsureRecipe(item.Vegetation__PaletteItem__AssetId);
        Na__VegPalUi__State.currentUid = palette.Vegetation__Palette__Uid;
        return palette.Vegetation__Palette__Uid;
    }
    // ------------------------------------------------------------


    // FUNCTION | Register a Callback to Open the Visual Palette Browser Tab
    // ------------------------------------------------------------
    function Na__VegPalUi__SetBrowseHandler(handler) {
        Na__VegPalUi__State.onOpenBrowser = typeof handler === 'function' ? handler : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Create a Fresh Project Palette (Copy of Current) and Make It Active
    // ------------------------------------------------------------
    async function Na__VegPalUi__CreateNew() {
        await Na__VegPalUi__Ensure();
        const sceneData = Na__VegRun__GetSceneData();
        const palettes  = sceneData.Vegetation__SceneData__Palettes;
        const source    = Na__VegData__FindPalette(sceneData, Na__VegPalUi__State.currentUid) || palettes[0];
        const globals   = Na__VegGlobalPal__Get().palettes || [];
        const category  = Na__VegPalUi__CategoryOf(source, globals);

        Na__VegShell__BeforeChange('');
        const uid = Na__VegData__NextUid('PAL', palettes, 'Vegetation__Palette__Uid');
        palettes.push({
            Vegetation__Palette__Uid      : uid,
            Vegetation__Palette__Name     : 'Palette ' + (palettes.length + 1),
            Vegetation__Palette__Category : category,
            Vegetation__Palette__Items    : source
                ? JSON.parse(JSON.stringify(source.Vegetation__Palette__Items || []))
                : []
        });
        Na__VegPalUi__State.currentUid = uid;
        Na__VegShell__MarkChanged();
        Na__VegPalUi__NotifyChanged(uid, 'select');
        Na__VegPalUi__RefreshAll();
        return uid;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Palette of Just One Plant, Found or Made, and Made Current
    // ------------------------------------------------------------
    // Called by a card's Draw Path. Returns its uid.
    // ------------------------------------------------------------
    async function Na__VegPalUi__OnlyThis(assetId, assetName) {
        await Na__VegPalUi__Ensure();
        const sceneData = Na__VegRun__GetSceneData();
        const palettes  = sceneData.Vegetation__SceneData__Palettes;
        let palette = palettes.find((row) => {
            const items = row.Vegetation__Palette__Items || [];
            return items.length === 1 && items[0].Vegetation__PaletteItem__AssetId === assetId;
        });
        await Na__VegRun__EnsureRecipe(assetId);
        const recipe = Na__VegRun__RecipeFor(assetId);
        if (!palette) {
            Na__VegShell__BeforeChange('');
            palette = {
                Vegetation__Palette__Uid      : Na__VegData__NextUid('PAL', palettes, 'Vegetation__Palette__Uid'),
                Vegetation__Palette__Name     : assetName || assetId,
                Vegetation__Palette__Category : Na__VegData__IsWallRecipe(recipe) ? 'Wall Vines' : Na__VegGlobalPal__DEFAULT_CATEGORY,
                Vegetation__Palette__Items    : [{ Vegetation__PaletteItem__AssetId : assetId, Vegetation__PaletteItem__Weight : Na__VegPalUi__ONLY_WEIGHT }]
            };
            palettes.push(palette);
            Na__VegShell__MarkChanged();
        }
        Na__VegPalUi__State.currentUid = palette.Vegetation__Palette__Uid;
        Na__VegPalUi__RefreshAll();
        return palette.Vegetation__Palette__Uid;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Plants' Pictures
// -----------------------------------------------------------------------------

    // FUNCTION | Be Given the Cards' Picture Drawer
    // ------------------------------------------------------------
    function Na__VegPalUi__SetPictureDrawer(drawPicture) {
        Na__VegPalUi__State.drawPicture = drawPicture;
        Na__VegPalUi__State.pictures.clear();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Small Picture of One Plant, Drawn Once and Copied After
    // ------------------------------------------------------------
    function Na__VegPalUi__Picture(assetId, size) {
        const state  = Na__VegPalUi__State;
        const canvas = Na__VegShell__El('canvas', 'na-veg-palette-pic');
        canvas.style.width  = size.w + 'px';
        canvas.style.height = size.h + 'px';
        canvas.setAttribute('aria-hidden', 'true');
        const key   = assetId + '|' + size.w + 'x' + size.h;
        const paint = (source) => {
            canvas.width  = source.width;
            canvas.height = source.height;
            canvas.getContext('2d').drawImage(source, 0, 0);
        };
        if (state.pictures.has(key)) {
            paint(state.pictures.get(key));
            return canvas;
        }
        if (!state.drawPicture) return canvas;
        Na__VegRun__EnsureRecipe(assetId).then((recipe) => {
            if (!recipe || !state.drawPicture) return;
            let source = state.pictures.get(key);
            if (!source) {
                source = document.createElement('canvas');
                state.drawPicture(source, recipe, size);
                state.pictures.set(key, source);
            }
            paint(source);
        }).catch(() => {});
        return canvas;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Save Global Palette Drawer (Managers and App Admins)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Inline Save-as-Global Card
    // ------------------------------------------------------------
    function Na__VegPalUi__BuildGlobalDrawer(context) {
        const palette       = context.palette;
        const linkedGlobal  = context.linkedGlobal;
        const allCategories = context.allCategories;
        const toolLayout    = context.toolLayout;
        const onClose       = context.onClose;
        const onSaved       = context.onSaved;
        const onRemoved     = context.onRemoved;

        const box = Na__VegShell__El('div', 'na-veg-global-save');
        const head = Na__VegShell__El('div', 'na-veg-global-save__head');
        head.appendChild(Na__VegShell__El('span', 'na-veg-global-save__title', linkedGlobal ? 'Save or Update Global Palette' : 'Save as Permanent Global Palette'));
        box.appendChild(head);

        let saveMode = linkedGlobal ? 'update' : 'new';
        let confirmRemove = false;
        let removeBtn = null;

        const nameInput = Na__VegShell__El('input', 'na-veg-field');
        nameInput.type = 'text';
        nameInput.maxLength = 80;
        nameInput.placeholder = 'Global palette name';
        nameInput.value = palette.Vegetation__Palette__Name || '';
        nameInput.setAttribute('aria-label', 'Global palette name');

        const descInput = Na__VegShell__El('input', 'na-veg-field');
        descInput.type = 'text';
        descInput.maxLength = 400;
        descInput.placeholder = 'Optional note (e.g. low evergreen shrubs for front planters)';
        descInput.value = (linkedGlobal && linkedGlobal.Palette__Description) ? linkedGlobal.Palette__Description : '';
        descInput.setAttribute('aria-label', 'Global palette notes');

        // MODE CHOICE | Update existing global vs create a new permanent copy
        if (linkedGlobal) {
            const modeRow = Na__VegShell__El('div', 'na-veg-global-save__row');
            modeRow.appendChild(Na__VegShell__Choice(
                [['update', 'Update "' + linkedGlobal.Palette__Name + '"'], ['new', 'Save as New']],
                saveMode,
                (mode) => {
                    saveMode = mode;
                    confirmRemove = false;
                    if (removeBtn) {
                        removeBtn.hidden = saveMode !== 'update';
                        removeBtn.textContent = 'Remove Global';
                    }
                    if (saveMode === 'new' && nameInput.value.trim() === linkedGlobal.Palette__Name) {
                        nameInput.value = linkedGlobal.Palette__Name + ' Copy';
                    } else if (saveMode === 'update' && nameInput.value.trim() === linkedGlobal.Palette__Name + ' Copy') {
                        nameInput.value = palette.Vegetation__Palette__Name || linkedGlobal.Palette__Name;
                    }
                }
            ).row);
            box.appendChild(modeRow);
        }

        // NAME FIELD
        const nameLbl = Na__VegShell__El('label', 'na-veg-global-save__field');
        nameLbl.appendChild(Na__VegShell__El('span', 'na-veg-global-save__label', 'Palette Name'));
        nameLbl.appendChild(nameInput);
        box.appendChild(nameLbl);

        // CATEGORY SELECT + CUSTOM GROUP INPUT
        const catLbl = Na__VegShell__El('label', 'na-veg-global-save__field');
        catLbl.appendChild(Na__VegShell__El('span', 'na-veg-global-save__label', 'Palette Category'));
        const catSelect = Na__VegShell__El('select', 'na-veg-field');
        catSelect.setAttribute('aria-label', 'Global palette category');
        const currentCat = context.currentCategory || Na__VegGlobalPal__DEFAULT_CATEGORY;
        allCategories.forEach((cat) => {
            const opt = Na__VegShell__El('option', '', cat);
            opt.value = cat;
            opt.selected = cat.toLowerCase() === currentCat.toLowerCase();
            catSelect.appendChild(opt);
        });
        const customOpt = Na__VegShell__El('option', '', '+ New category...');
        customOpt.value = Na__VegPalUi__CUSTOM_CATEGORY;
        catSelect.appendChild(customOpt);
        catLbl.appendChild(catSelect);

        const customCatInput = Na__VegShell__El('input', 'na-veg-field');
        customCatInput.type = 'text';
        customCatInput.maxLength = 48;
        customCatInput.placeholder = 'Type new category name (e.g. Woodland Edge)';
        customCatInput.style.marginTop = '4px';
        customCatInput.hidden = true;
        customCatInput.setAttribute('aria-label', 'New palette category name');
        catSelect.addEventListener('change', () => {
            const isCustom = catSelect.value === Na__VegPalUi__CUSTOM_CATEGORY;
            customCatInput.hidden = !isCustom;
            if (isCustom) customCatInput.focus();
        });
        catLbl.appendChild(customCatInput);
        box.appendChild(catLbl);

        // NOTES FIELD
        const descLbl = Na__VegShell__El('label', 'na-veg-global-save__field');
        descLbl.appendChild(Na__VegShell__El('span', 'na-veg-global-save__label', 'Description (optional)'));
        descLbl.appendChild(descInput);
        box.appendChild(descLbl);

        // INCLUDE TOOL SCALE & SPACING CHECKBOX
        let includeLayout = true;
        const scaleVal    = toolLayout && toolLayout.plantScale > 0 ? toolLayout.plantScale : 1;
        const spacingVal  = toolLayout && toolLayout.spacingMm > 0 ? Math.round(toolLayout.spacingMm) : 650;
        const brushSummary = (toolLayout && toolLayout.toolKind === 'brush' && toolLayout.brushDensity > 0 && toolLayout.brushSpacingMm > 0)
            ? ('  |  brush ' + Number(toolLayout.brushDensity).toFixed(1) + '/sq m, ' + Math.round(toolLayout.brushSpacingMm) + ' mm')
            : '';
        const layoutTick = Na__VegShell__Tick(
            'Save current scale & spacing (' + Number(scaleVal).toFixed(2) + ', ' + spacingVal + ' mm' + brushSummary + ')',
            includeLayout,
            (checked) => { includeLayout = checked; },
            'Choosing this global palette later will apply this scale and spacing to the tool'
        );
        layoutTick.row.style.fontSize = '11.5px';
        box.appendChild(layoutTick.row);

        // BUTTONS
        const btnRow = Na__VegShell__El('div', 'na-veg-row na-veg-global-save__actions');
        const saveBtn = Na__VegShell__Button('Save Permanently', 'na-veg-btn--strong', async () => {
            const cleanName = nameInput.value.trim();
            if (!cleanName) {
                Na__VegShell__Toast('Enter a name for the global palette.', true);
                nameInput.focus();
                return;
            }
            const chosenCat = catSelect.value === Na__VegPalUi__CUSTOM_CATEGORY
                ? customCatInput.value.trim()
                : catSelect.value;
            if (!chosenCat) {
                Na__VegShell__Toast('Type a category name or choose an existing one.', true);
                customCatInput.focus();
                return;
            }

            const payload = {
                Palette__Name        : cleanName,
                Palette__Category    : chosenCat,
                Palette__Description : descInput.value.trim(),
                Palette__PlantScale  : includeLayout ? Number(Number(scaleVal).toFixed(2)) : (linkedGlobal && linkedGlobal.Palette__PlantScale > 0 ? linkedGlobal.Palette__PlantScale : 1.0),
                Palette__SpacingMm   : includeLayout ? spacingVal : (linkedGlobal && linkedGlobal.Palette__SpacingMm > 0 ? Math.round(linkedGlobal.Palette__SpacingMm) : 650),
                Palette__Items       : (palette.Vegetation__Palette__Items || []).map((item) => {
                    const row = {
                        Item__AssetId : item.Vegetation__PaletteItem__AssetId,
                        Item__Weight  : Math.round(Number(item.Vegetation__PaletteItem__Weight) || 0)
                    };
                    if (item.Vegetation__PaletteItem__PlantScale > 0 && item.Vegetation__PaletteItem__PlantScale !== 1) {
                        row.Item__PlantScale = Number(Number(item.Vegetation__PaletteItem__PlantScale).toFixed(2));
                    }
                    return row;
                })
            };

            if (includeLayout && toolLayout && toolLayout.toolKind === 'brush') {
                if (toolLayout.brushDensity > 0)   payload.Palette__BrushDensityPerSquareM = Number(Number(toolLayout.brushDensity).toFixed(2));
                if (toolLayout.brushSpacingMm > 0) payload.Palette__BrushMinSpacingMm      = Math.round(toolLayout.brushSpacingMm);
            } else if (!includeLayout && linkedGlobal) {
                if (linkedGlobal.Palette__BrushDensityPerSquareM > 0) payload.Palette__BrushDensityPerSquareM = linkedGlobal.Palette__BrushDensityPerSquareM;
                if (linkedGlobal.Palette__BrushMinSpacingMm > 0)      payload.Palette__BrushMinSpacingMm      = linkedGlobal.Palette__BrushMinSpacingMm;
            }

            if (saveMode === 'update' && linkedGlobal) {
                payload.Palette__Id = linkedGlobal.Palette__Id;
            }

            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';
            const res = await Na__VegGlobalPal__Save(payload);
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save Permanently';
            if (!res.ok) {
                Na__VegShell__Toast(res.error || 'Global palette could not be saved.', true);
                return;
            }
            onSaved(res.palette, res.created);
        });
        btnRow.appendChild(saveBtn);

        if (linkedGlobal) {
            removeBtn = Na__VegShell__Button('Remove Global', 'na-veg-btn--danger', async () => {
                if (!confirmRemove) {
                    confirmRemove = true;
                    removeBtn.textContent = 'Confirm Remove?';
                    return;
                }
                removeBtn.disabled = true;
                const res = await Na__VegGlobalPal__Delete(linkedGlobal.Palette__Id);
                removeBtn.disabled = false;
                if (!res.ok) {
                    confirmRemove = false;
                    removeBtn.textContent = 'Remove Global';
                    Na__VegShell__Toast(res.error || 'Global palette could not be removed.', true);
                    return;
                }
                onRemoved(linkedGlobal);
            }, 'Retire this global palette from the shared library (existing projects keep their local copies)');
            removeBtn.hidden = saveMode !== 'update';
            btnRow.appendChild(removeBtn);
        }

        btnRow.appendChild(Na__VegShell__Button('Cancel', 'na-veg-btn--plain', onClose));
        box.appendChild(btnRow);
        return box;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Editor
// -----------------------------------------------------------------------------

    // FUNCTION | Mount a Palette Editor into a Panel
    // ------------------------------------------------------------
    // options: { holder, onPick(paletteUid, layout), getToolLayout() }
    // onPick is told when another palette is chosen here, so a tool can move its path or
    // its brush to it. layout is given when a global palette is chosen: { plantScale, spacingMm, ... }.
    // getToolLayout() returns { toolKind, plantScale, spacingMm, brushDensity?, brushSpacingMm? }
    // for the horizontal foliage preview and global palette saving.
    // Returns a function that takes the editor away again.
    // ------------------------------------------------------------
    async function Na__VegPalUi__Mount(options) {
        await Na__VegPalUi__Ensure();
        const catalogue = await Na__VegLib__LoadCatalogue();
        await Na__VegGlobalPal__Load();

        if (!Na__VegPalUi__State.globalListener && typeof window !== 'undefined') {
            Na__VegPalUi__State.globalListener = true;
            window.addEventListener(Na__VegGlobalPal__CHANGED_EVENT, () => Na__VegPalUi__RefreshAll());
        }

        const nameOf = (assetId) => {
            const row = catalogue.find((candidate) => candidate.Asset__Id === assetId);
            return row ? row.Asset__Name : assetId;
        };

        const holder = options.holder;
        let globalDrawerOpen = false;
        let previewHandle    = null;

        function buildPreviewSnapshot(palette) {
            const toolLayout = typeof options.getToolLayout === 'function' ? options.getToolLayout() : null;
            const globals    = Na__VegGlobalPal__Get().palettes || [];
            return {
                paletteName : palette.Vegetation__Palette__Name || '',
                category    : Na__VegPalUi__CategoryOf(palette, globals),
                plantScale  : (toolLayout && toolLayout.plantScale > 0) ? toolLayout.plantScale : 1,
                spacingMm   : (toolLayout && toolLayout.spacingMm > 0) ? toolLayout.spacingMm : 650,
                toolKind    : (toolLayout && toolLayout.toolKind) ? toolLayout.toolKind : 'line',
                items       : (palette.Vegetation__Palette__Items || []).map((item) => ({
                    assetId : item.Vegetation__PaletteItem__AssetId,
                    weight  : item.Vegetation__PaletteItem__Weight,
                    scale   : item.Vegetation__PaletteItem__PlantScale > 0 ? item.Vegetation__PaletteItem__PlantScale : 1,
                    recipe  : Na__VegRun__RecipeFor(item.Vegetation__PaletteItem__AssetId)
                }))
            };
        }

        function draw() {
            if (previewHandle) {
                previewHandle.destroy();
                previewHandle = null;
            }
            const sceneData = Na__VegRun__GetSceneData();
            const palettes  = sceneData.Vegetation__SceneData__Palettes;
            const palette   = Na__VegData__FindPalette(sceneData, Na__VegPalUi__State.currentUid) || palettes[0];
            holder.textContent = '';
            if (!palette) return;

            const globalSnap    = Na__VegGlobalPal__Get();
            const globals       = globalSnap.palettes || [];
            const canWrite      = Na__VegGlobalPal__CanWrite();
            const allCategories = Na__VegPalUi__AllCategories(sceneData);
            const currentCat    = Na__VegPalUi__CategoryOf(palette, globals);
            const linkedGlobal  = globals.find((row) => row.Palette__Id === palette.Vegetation__Palette__StandardId) || null;

            // 1. ACTIVE PALETTE HEADER BANNER + BROWSE PALETTES BUTTON
            const items       = palette.Vegetation__Palette__Items || [];
            let hasWallItem   = false;
            let hasGroundItem = false;
            items.forEach((item) => {
                const r = Na__VegRun__RecipeFor(item.Vegetation__PaletteItem__AssetId);
                if (!r) return;
                if (Na__VegData__IsWallRecipe(r)) hasWallItem = true;
                else hasGroundItem = true;
            });

            const activeBar = Na__VegShell__El('div', 'na-veg-pal-active');
            const activeInfo = Na__VegShell__El('div', 'na-veg-pal-active__info');
            activeInfo.appendChild(Na__VegShell__El('div', 'na-veg-pal-active__name', palette.Vegetation__Palette__Name));
            const activeBadges = Na__VegShell__El('div', 'na-veg-pal-active__badges');
            activeBadges.appendChild(Na__VegShell__El('span', 'na-veg-pal-badge na-veg-pal-badge--cat', currentCat));
            if (hasWallItem) {
                activeBadges.appendChild(Na__VegShell__El('span', 'na-veg-pal-badge na-veg-pal-badge--wall', 'Wall'));
            }
            activeBadges.appendChild(Na__VegShell__El(
                'span',
                'na-veg-pal-badge ' + (linkedGlobal ? 'na-veg-pal-badge--global' : 'na-veg-pal-badge--project'),
                linkedGlobal ? 'Global' : 'Project'
            ));
            activeInfo.appendChild(activeBadges);
            activeBar.appendChild(activeInfo);

            if (Na__VegPalUi__State.onOpenBrowser) {
                const browseBtn = Na__VegShell__Button(
                    'Browse Palettes',
                    'na-veg-btn--browse',
                    () => {
                        if (Na__VegPalUi__State.onOpenBrowser) Na__VegPalUi__State.onOpenBrowser();
                    },
                    'Open the visual Palette Browser tab to pick from all global and project palettes'
                );
                activeBar.appendChild(browseBtn);
            }
            holder.appendChild(activeBar);

            // 2. HORIZONTAL FOLIAGE COLLECTION PREVIEW (LEFT TO RIGHT)
            const previewHolder = Na__VegShell__El('div', '');
            holder.appendChild(previewHolder);
            previewHandle = Na__VegPalPrev__Mount({
                holder      : previewHolder,
                getSnapshot : () => buildPreviewSnapshot(palette)
            });

            // Make sure every recipe in this palette is loaded so the preview renders promptly
            const missingRecipes = items
                .map((item) => item.Vegetation__PaletteItem__AssetId)
                .filter((id) => !Na__VegRun__RecipeFor(id));
            if (missingRecipes.length > 0) {
                Promise.all(missingRecipes.map((id) => Na__VegRun__EnsureRecipe(id)))
                    .then(() => { if (previewHandle) previewHandle.update(true); })
                    .catch(() => {});
            }

            // 3. ORIGIN PROVENANCE NOTE
            if (linkedGlobal) {
                const fromText = 'Proven at scale '
                    + Number(linkedGlobal.Palette__PlantScale).toFixed(2) + ', ' + Math.round(linkedGlobal.Palette__SpacingMm) + ' mm spacing'
                    + Na__VegPalUi__BrushWords(linkedGlobal)
                    + (canWrite ? '. Edits stay in this project until Save Global.' : '. Edits stay in this project.');
                const from = Na__VegShell__El('p', 'na-veg-panel__hint', fromText);
                from.style.marginTop = '2px';
                from.style.marginBottom = '6px';
                holder.appendChild(from);
            } else if (!canWrite) {
                const note = Na__VegShell__El('p', 'na-veg-panel__hint', 'Project palette. Authors on localhost can save permanent global palettes.');
                note.style.marginTop = '2px';
                note.style.marginBottom = '6px';
                holder.appendChild(note);
            }

            // 4. PALETTE NAME AND CATEGORY ROW (SINGLE SOURCE OF TRUTH, NO DUPLICATE PICKER)
            const metaRow = Na__VegShell__El('div', 'na-veg-pal-meta-row');
            const nameWrap = Na__VegShell__El('label', 'na-veg-pal-field-group');
            nameWrap.appendChild(Na__VegShell__El('span', 'na-veg-pal-field-label', 'Palette name'));
            const name = Na__VegShell__El('input', 'na-veg-field');
            name.type = 'text';
            name.value = palette.Vegetation__Palette__Name;
            name.placeholder = 'Palette name';
            name.setAttribute('aria-label', 'Palette name');
            name.addEventListener('change', () => {
                Na__VegShell__BeforeChange('');
                palette.Vegetation__Palette__Name = name.value.trim() || palette.Vegetation__Palette__Name;
                Na__VegShell__MarkChanged();
                Na__VegPalUi__NotifyChanged(palette.Vegetation__Palette__Uid, 'meta');
                Na__VegPalUi__RefreshAll();
            });
            nameWrap.appendChild(name);
            metaRow.appendChild(nameWrap);

            const catWrap = Na__VegShell__El('label', 'na-veg-pal-field-group');
            catWrap.appendChild(Na__VegShell__El('span', 'na-veg-pal-field-label', 'Category'));
            const catPicker = Na__VegShell__El('select', 'na-veg-field na-veg-pal-cat-select');
            catPicker.setAttribute('aria-label', 'Palette category');
            catPicker.title = 'Category group for this palette';
            allCategories.forEach((cat) => {
                const opt = Na__VegShell__El('option', '', cat);
                opt.value = cat;
                opt.selected = cat.toLowerCase() === currentCat.toLowerCase();
                catPicker.appendChild(opt);
            });
            catPicker.addEventListener('change', () => {
                Na__VegShell__BeforeChange('');
                palette.Vegetation__Palette__Category = catPicker.value;
                Na__VegShell__MarkChanged();
                Na__VegPalUi__NotifyChanged(palette.Vegetation__Palette__Uid, 'meta');
                Na__VegPalUi__RefreshAll();
            });
            catWrap.appendChild(catPicker);
            metaRow.appendChild(catWrap);
            holder.appendChild(metaRow);

            // 6. ACTIONS ROW (NEW, SAVE GLOBAL FOR MANAGERS/ADMINS, DELETE)
            const actions = Na__VegShell__El('div', 'na-veg-row');
            actions.appendChild(Na__VegShell__Button('New Palette', '', () => {
                globalDrawerOpen = false;
                Na__VegShell__BeforeChange('');
                const uid = Na__VegData__NextUid('PAL', palettes, 'Vegetation__Palette__Uid');
                palettes.push({
                    Vegetation__Palette__Uid      : uid,
                    Vegetation__Palette__Name     : 'Palette ' + (palettes.length + 1),
                    Vegetation__Palette__Category : currentCat,
                    Vegetation__Palette__Items    : JSON.parse(JSON.stringify(palette.Vegetation__Palette__Items))
                });
                Na__VegPalUi__State.currentUid = uid;
                Na__VegShell__MarkChanged();
                if (options.onPick) options.onPick(uid);
                Na__VegPalUi__NotifyChanged(uid, 'select');
                Na__VegPalUi__RefreshAll();
            }, 'A new project palette, starting as a copy of this one'));

            if (canWrite) {
                const globalBtn = Na__VegShell__Button(
                    linkedGlobal ? 'Save Global' : 'Save as Global',
                    globalDrawerOpen ? 'na-veg-btn--strong' : 'na-veg-btn--global',
                    () => {
                        globalDrawerOpen = !globalDrawerOpen;
                        draw();
                    },
                    'Save this palette permanently for all projects (localhost authoring)'
                );
                actions.appendChild(globalBtn);
            }

            const remove = Na__VegShell__Button('Delete', 'na-veg-btn--danger', () => {
                const usedPaths   = sceneData.Vegetation__SceneData__Paths.filter((path) => path.Vegetation__Path__PaletteUid === palette.Vegetation__Palette__Uid).length;
                const usedPatches = (sceneData.Vegetation__SceneData__Patches || []).filter((patch) => patch.Vegetation__Patch__PaletteUid === palette.Vegetation__Palette__Uid).length;
                if (usedPaths > 0 || usedPatches > 0) {
                    const parts = [];
                    if (usedPaths > 0) parts.push(usedPaths + (usedPaths === 1 ? ' path' : ' paths'));
                    if (usedPatches > 0) parts.push(usedPatches + (usedPatches === 1 ? ' painted patch' : ' painted patches'));
                    Na__VegShell__Toast(palette.Vegetation__Palette__Name + ' draws ' + parts.join(' and ') + ', so it stays. Move them to another palette first.', true);
                    return;
                }
                if (palettes.length === 1) {
                    Na__VegShell__Toast('The tools need at least one palette.', true);
                    return;
                }
                globalDrawerOpen = false;
                Na__VegShell__BeforeChange('');
                palettes.splice(palettes.indexOf(palette), 1);
                Na__VegPalUi__State.currentUid = palettes[0].Vegetation__Palette__Uid;
                Na__VegShell__MarkChanged();
                if (options.onPick) options.onPick(Na__VegPalUi__State.currentUid);
                Na__VegPalUi__NotifyChanged(Na__VegPalUi__State.currentUid, 'select');
                Na__VegPalUi__RefreshAll();
            });
            actions.appendChild(remove);
            holder.appendChild(actions);

            // 7. INLINE SAVE GLOBAL PALETTE DRAWER (WHEN OPEN)
            if (canWrite && globalDrawerOpen) {
                const toolLayout = typeof options.getToolLayout === 'function' ? options.getToolLayout() : null;
                holder.appendChild(Na__VegPalUi__BuildGlobalDrawer({
                    palette,
                    linkedGlobal,
                    allCategories,
                    currentCategory : currentCat,
                    toolLayout,
                    onClose : () => {
                        globalDrawerOpen = false;
                        draw();
                    },
                    onSaved : (savedPalette, created) => {
                        globalDrawerOpen = false;
                        Na__VegShell__BeforeChange('');
                        palette.Vegetation__Palette__Name       = savedPalette.Palette__Name;
                        palette.Vegetation__Palette__Category   = savedPalette.Palette__Category;
                        palette.Vegetation__Palette__StandardId = savedPalette.Palette__Id;
                        Na__VegShell__MarkChanged();
                        Na__VegShell__Toast(
                            (created ? 'Saved permanent global palette "' : 'Updated global palette "')
                            + savedPalette.Palette__Name + '" in ' + savedPalette.Palette__Category + '.',
                            false
                        );
                        Na__VegPalUi__RefreshAll();
                    },
                    onRemoved : (retiredPalette) => {
                        globalDrawerOpen = false;
                        Na__VegShell__BeforeChange('');
                        delete palette.Vegetation__Palette__StandardId;
                        Na__VegShell__MarkChanged();
                        Na__VegShell__Toast('Removed "' + retiredPalette.Palette__Name + '" from global palettes (this project keeps its copy).', false);
                        Na__VegPalUi__RefreshAll();
                    }
                }));
            }

            // 7. THE ITEMS | One slider each, the shares and horizontal preview shown live
            if (hasWallItem && hasGroundItem) {
                const mixWarn = Na__VegShell__El(
                    'p',
                    'na-veg-panel__hint',
                    'Wall Vines attach to vertical walls and ground plants sit on ground surfaces. Keep them in separate palettes for predictable brushing and paths.'
                );
                mixWarn.style.margin = '4px 0 6px';
                holder.appendChild(mixWarn);
            }
            const shares   = Na__VegBrush__SharesOf(items.map((item) => ({ weight : item.Vegetation__PaletteItem__Weight })));
            const shareEls = [];
            items.forEach((item, index) => {
                const row = Na__VegShell__El('div', 'na-veg-palette-item');
                row.appendChild(Na__VegPalUi__Picture(item.Vegetation__PaletteItem__AssetId, Na__VegPalUi__ITEM_PIC));
                const side = Na__VegShell__El('div', 'na-veg-palette-item__side');
                row.appendChild(side);
                const top = Na__VegShell__El('div', 'na-veg-palette-item__top');
                const label = Na__VegShell__El('span', 'na-veg-palette-item__name', nameOf(item.Vegetation__PaletteItem__AssetId));
                label.title = nameOf(item.Vegetation__PaletteItem__AssetId);
                top.appendChild(label);
                const share = Na__VegShell__El('span', 'na-veg-palette-item__share', Math.round(shares[index]) + '%');
                shareEls.push(share);
                top.appendChild(share);

                const scale = Na__VegShell__El('input', 'na-veg-field na-veg-field--number na-veg-palette-item__scale');
                const scaleConfig = Na__VegShell__Config().Vegetation__DevTools__Config;
                scale.type  = 'number';
                scale.min   = String(scaleConfig.Vegetation__DevTools__PlantScaleMin);
                scale.max   = String(scaleConfig.Vegetation__DevTools__PlantScaleMax);
                scale.step  = String(scaleConfig.Vegetation__DevTools__PlantScaleStep);
                scale.value = Number(item.Vegetation__PaletteItem__PlantScale > 0 ? item.Vegetation__PaletteItem__PlantScale : 1).toFixed(2);
                scale.title = 'This plant\'s own scale in the mix, on top of the tool\'s Plant scale';
                scale.setAttribute('aria-label', 'Scale of ' + nameOf(item.Vegetation__PaletteItem__AssetId));
                scale.addEventListener('change', async () => {
                    const value = Math.min(scaleConfig.Vegetation__DevTools__PlantScaleMax, Math.max(scaleConfig.Vegetation__DevTools__PlantScaleMin, Number(scale.value) || 1));
                    scale.value = value.toFixed(2);
                    Na__VegShell__BeforeChange('');
                    if (value === 1) delete item.Vegetation__PaletteItem__PlantScale;
                    else item.Vegetation__PaletteItem__PlantScale = value;
                    Na__VegShell__MarkChanged();
                    if (previewHandle) previewHandle.update(true);
                    await Na__VegRun__SyncPlants();
                    Na__VegPalUi__NotifyChanged(palette.Vegetation__Palette__Uid);
                });
                top.appendChild(scale);

                const out = Na__VegShell__El('button', 'na-veg-palette-item__remove', '×');
                out.type = 'button';
                out.title = 'Take this out of the palette';
                out.addEventListener('click', async () => {
                    if (items.length === 1) {
                        Na__VegShell__Toast('A palette needs at least one plant.', true);
                        return;
                    }
                    Na__VegShell__BeforeChange('');
                    items.splice(items.indexOf(item), 1);
                    Na__VegShell__MarkChanged();
                    Na__VegPalUi__RefreshAll();
                    await Na__VegRun__SyncPlants();
                    Na__VegPalUi__NotifyChanged(palette.Vegetation__Palette__Uid);
                });
                top.appendChild(out);
                side.appendChild(top);

                const slider = Na__VegShell__El('input', 'na-veg-slider__input');
                slider.type = 'range';
                slider.min = '0';
                slider.max = String(Na__VegPalUi__WEIGHT_MAX);
                slider.step = '1';
                slider.value = String(item.Vegetation__PaletteItem__Weight);
                slider.setAttribute('aria-label', 'Probability of ' + nameOf(item.Vegetation__PaletteItem__AssetId));
                slider.addEventListener('input', () => {
                    Na__VegShell__BeforeChange('palette-weight');
                    item.Vegetation__PaletteItem__Weight = Number(slider.value);
                    Na__VegShell__MarkChanged();
                    const live = Na__VegBrush__SharesOf(items.map((row2) => ({ weight : row2.Vegetation__PaletteItem__Weight })));
                    shareEls.forEach((el, k) => { el.textContent = Math.round(live[k]) + '%'; });
                    if (previewHandle) previewHandle.update(false);
                });
                slider.addEventListener('change', () => {
                    if (previewHandle) previewHandle.update(true);
                    Na__VegRun__SyncPlants();
                    Na__VegPalUi__NotifyChanged(palette.Vegetation__Palette__Uid);
                });
                side.appendChild(slider);
                holder.appendChild(row);
            });

            // 9. ADD WITHOUT THE BROWSER | Folded by default beside the twin-panel Asset Browser
            const missing = catalogue.filter((row) => !items.some((item) => item.Vegetation__PaletteItem__AssetId === row.Asset__Id));
            if (missing.length > 0) {
                const add = Na__VegShell__El('details', 'na-veg-palette-add');
                add.open = Na__VegPalUi__State.addOpen;
                add.addEventListener('toggle', () => { Na__VegPalUi__State.addOpen = add.open; });
                add.appendChild(Na__VegShell__El('summary', 'na-veg-palette-add__title', 'Add a plant (or use + Mix in Asset Browser)'));
                const grid = Na__VegShell__El('div', 'na-veg-palette-add__grid');
                missing.forEach((row) => {
                    const tile = Na__VegShell__El('button', 'na-veg-palette-tile');
                    tile.type  = 'button';
                    tile.title = 'Add ' + row.Asset__Name + ' to ' + palette.Vegetation__Palette__Name;
                    tile.appendChild(Na__VegPalUi__Picture(row.Asset__Id, Na__VegPalUi__TILE_PIC));
                    tile.appendChild(Na__VegShell__El('span', 'na-veg-palette-tile__name', row.Asset__Name));
                    tile.addEventListener('click', () => { Na__VegPalUi__AddAsset(row.Asset__Id, row.Asset__Name); });
                    grid.appendChild(tile);
                });
                add.appendChild(grid);
                holder.appendChild(add);
            }
        }

        const entry = {
            draw,
            refreshPreview : (immediate) => { if (previewHandle) previewHandle.update(immediate); }
        };
        Na__VegPalUi__State.editors.add(entry);
        draw();
        return () => {
            if (previewHandle) {
                previewHandle.destroy();
                previewHandle = null;
            }
            Na__VegPalUi__State.editors.delete(entry);
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Palette Editor API
    // ------------------------------------------------------------
    export {
        Na__VegPalUi__Ensure,
        Na__VegPalUi__CurrentUid,
        Na__VegPalUi__SetCurrentUid,
        Na__VegPalUi__AddAsset,
        Na__VegPalUi__OnlyThis,
        Na__VegPalUi__TakeStandard,
        Na__VegPalUi__CreateNew,
        Na__VegPalUi__LayoutOf,
        Na__VegPalUi__BrushWords,
        Na__VegPalUi__CategoryOf,
        Na__VegPalUi__SetBrowseHandler,
        Na__VegPalUi__SetPictureDrawer,
        Na__VegPalUi__RefreshAll,
        Na__VegPalUi__RefreshPreviews,
        Na__VegPalUi__Mount
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
