// =============================================================================
// TRUEVISION3D - VEGETATION - THE ASSET BROWSER
// =============================================================================
//
// FILE       : Na__Vegetation__AssetBrowser__.js
// NAMESPACE  : Na__VegCards
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Vegetation Assets: the library as cards to place from, everything this
//              project holds, to select, focus, move, turn or take out, and who changed what
// CREATED    : 04-Nov-2026
//
// DESCRIPTION:
// - Adam, 04-Nov-2026: "Vegetation Assets (Opens a new asset browser panel) - For Dev Only",
//   after the Assets drawer in PainterlyNPR. Search, categories by collection then type,
//   filter chips behind a funnel, and a Rendered | Proxy picture on each card.
// - CARDS ARE DRAWN LIVE BY THE SAME CODE AS THE SCENE, on a 2D canvas, so there are no
//   picture files to go stale (plan, D13), and a card shows the project's own line rules.
// - CLICK A CARD, THEN CLICK THE MODEL (NPR's gesture). Escape, or the card again, stops.
//   The + on a card adds it to the palette last worked on instead.
// - IN THIS PROJECT. Every path, stroke and single plant. A click on a plant in the model selects
//   it here. Its saved record is no longer shown (Adam, 11-Nov-2026: "remove the section showing
//   the code thats no longer needed"), and what is selected is headed by its name.
// - A PLANT'S OWN COPY OF ITS ASSET (plan, D14). Improving the library changes nothing here
//   until Update to Latest is pressed for that asset.
// - SIZING WHAT IS PLANTED (Adam, 04-Nov-2026: "Add some controls to be able to size and scale
//   the assets"). The Assets tab has a Plant scale for the next plant dropped, with its proxy
//   shown under the pointer. A selected plant has a scale, and a width, depth and height
//   showing what it really measures; a stroke and a path have a scale for all their plants.
// - DRAW PATH ON A CARD. A hedge is drawn alone, so a card goes straight to the Linear Tool
//   with a palette of just that plant.
//
// - WHO DID WHAT (Adam, 05-Nov-2026: "who inserted what etc"). In This Project says it on each row,
//   and whether it is waiting for an admin, with a tick for only your own. The Changes tab is
//   ../../22__System__SceneAssets/Na__SceneAssets__ChangesPanel__.js.
// - RIGHT-CLICK A PLANT: ../20__System__Tools/Na__Vegetation__PlantMenu__.js, while this is open.
//
// - ONE PANEL FOR ALL OF IT, AS DROPDOWN SECTIONS (Adam, 06-Nov-2026: "make the new menu on the left
//   feel more like the sestablished style of the right each with dropdown sections and graphics etc",
//   "we currently have multiple places for creating things"). The panel is called Vegetation, and
//   holds Line Tool, Brush Tool, Assets, In This Project and Change Log, in that order (Adam,
//   11-Nov-2026), one open at a time (../../22__System__SceneAssets/Na__SceneAssets__Hub__.js). The
//   two tools draw into their section, and are armed on the model only while it is open.
// - IT OPENS WHEN VEGETATION IS UNFOLDED IN TOOLS & SETTINGS, AND GOES WHEN IT IS FOLDED (Adam:
//   "people would expect those sections are the entry point for their respective asset browsers").
//   It opens with every section folded (Adam, 11-Nov-2026: "When the menu first opens close the
//   vegtation assets as it makes it hard to navigate the menu"); a card's Draw Path, a path's Edit and
//   a plant picked on the model still open their own section. Closing it here folds the menu's too.
//
// INTEGRATION:
// - Opened and closed by Tools & Settings > Vegetation (Na__Vegetation__MenuSection__.js).
// - @delegate: ../../22__System__SceneAssets/Na__SceneAssets__Hub__.js
// - @delegate: ../20__System__Tools/Na__Vegetation__ToolHost__.js
// - @delegate: ../20__System__Tools/Na__Vegetation__LinearTool__.js
// - @delegate: ../20__System__Tools/Na__Vegetation__BushTool__.js
// - @delegate: ./Na__Vegetation__PaletteEditor__.js
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 24__System__Vegetation/10__Ui__Panels/Na__Vegetation__AssetBrowser__.js 1.7.0 (ValeVision3D v2.99.46)
// - Ported on     : 15-Dec-2026 for TrueVision3D v2.190.36
// - Parity        : adapted (no Change Log tab, TrueVision window title)
// - Divergences   : No Change Log tab: TrueVision keeps no multi-user list of who did what
//                   (one author, every save straight in), so it would only ever say that list
//                   could not be read. Its drawing code stays, unused, so later ports from
//                   ValeVision still line up cleanly. Header and window title adapted.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.11.0 (TrueVision3D v2.190.47)
// - Converted the left pane into two tabs: Asset Browser and the new visual
//   Palette Browser (Na__Vegetation__PaletteBrowser__.js), with live per-tab
//   count pills, direct Brush / Line Tool palette activation, and a Browse
//   Palettes jump link from the right-hand Palette Editor.
//
// 15-Dec-2026 - Version 1.10.0 (TrueVision3D v2.190.46, ValeVision3D v2.99.60)
// - Added the Visual Settings top-bar tab (key: 'visual', icon: 'VisualSettings') hosting
//   Vegetation Shadows, Line Rules, Advanced Line Rules and This View stats inside the
//   dedicated Vegetation window, and bumped default pop-out width to 1260 px.
//
// 15-Dec-2026 - Version 1.9.0 (TrueVision3D v2.190.44, ValeVision3D v2.99.52)
// - Defaults to opening on the Brush Tool tab (keeping Place as the Escape/fold
//   fallback), mounts the tool tab strip into the top header bar (panel.tabSlot)
//   with a visual divider between planting tools and In Project, drops the
//   redundant Brush/Line active status pill, and bumps default popup width to 1160 px.
//
// 15-Dec-2026 - Version 1.8.1 (TrueVision3D v2.190.41, ValeVision3D v2.99.53)
// - Combined Small Shrubs and Medium Shrubs into a single Shrubs category in
//   DEFAULT_ORDER.
//
// 15-Dec-2026 - Version 1.8.0 (TrueVision3D v2.190.40, ValeVision3D v2.99.51)
// - Reordered Vegetation categories so Bedding Plants, Small Shrubs and Medium
//   Shrubs appear first and Trees last (via Vegetation__Categories__Config).
// - Switched to shared progressive loading (Na__SceneAssets__ProgressiveFeed__.js)
//   and L1/L2 temporary browser caching (Na__SceneAssets__BrowserCache__.js):
//   window opens immediately on the first 10 sorted assets loaded in parallel,
//   then builds out remaining assets in non-blocking background chunks, while
//   reusing cached recipes and card thumbnails until a new model, app version
//   or library index loads.
//
// 15-Dec-2026 - Version 1.7.0 (ValeVision3D v2.99.49)
// - Asset categories (Trees, Medium Shrubs, Small Shrubs, Bedding Plants, Hedges,
//   Topiary, Grasses) read from Asset__Category (falling back to Asset__TypeLabel)
//   and ordered by Vegetation__Categories__Config for pills, headings, card grouping
//   and search.
//
// 15-Dec-2026 - Version 1.6.0 (ValeVision3D v2.99.44)
// - Twin-panel Browser / Configurations pop-out window (Na__SceneAssets__TwinWindow__.js),
//   popped out by default with Dock / Pop Out toggle: persistent multi-column Asset Browser
//   on the left (search, category pills, keyword filters, live In Mix badges, + Mix and Draw
//   Path actions) beside tabbed Configurations on the right (Place, Line Tool, Brush Tool,
//   In Project, Change Log), live header status pill and footer project tally.
//
// 15-Dec-2026 - Version 1.5.4 (ValeVision3D v2.99.46)
// - In This Project lists painted brush patches with their muted green colour swatch and
//   name, offers an Edit button that opens the Brush Tool on that patch, removes the patch
//   record alongside its plants on Delete, and selects patches clicked in Change Log.
//
// 14-Dec-2026 - Version 1.5.3 (TrueVision3D v2.190.26, ValeVision3D v2.99.40)
// - Cards stroke out.fine with the layer's lighter fine grass line style (layer.fineStyle),
//   so Arching Grass reads lightly on its card as it does in the 3D view.
//
// 02-Dec-2026 - Version 1.5.2 (TrueVision3D v2.190.12, ValeVision3D v2.99.24)
// - Escape and Delete / Backspace are the 3D Model tab file's Cancel and
//   Delete tool keys (Na__AppUtils__ModelTabKeys__). Same keys. With
//   TrueVision3D's 1.5.2-tv.1.
//
// 26-Nov-2026 - Version 1.5.1 (ValeVision3D v2.99.3)
// - The instruction note is gone: the same words are the tooltip of an (i) (Adam, 26-Nov-2026:
//   "no overwhelming notes in the UI, info is tghere if you need it by hoveer over intuitivie
//   tooltips"; ../../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js).
//   The line under the slider shows only while a card is armed or a plant is being moved.
//
// 17-Nov-2026 - Version 1.5.0 (ValeVision3D v2.99.0, TrueVision3D v2.189.0)
// - A card for a plant whose blades grow from inside it (bush.bladesUnder: stems, a grass) paints
//   every blade first, the furthest first, each its fill then its lines, then the balls' fill
//   and lines over them. Every other card is drawn as before.
//
// 11-Nov-2026 - Version 1.4.0 (ValeVision3D v2.94.2)
// - Opens with every section folded. Sections in Adam's order: Line Tool, Brush Tool, Assets, In This
//   Project, Change Log (was Changes; its key is still 'changes'). In This Project no longer shows
//   the selected item's saved record: it is headed by its name instead of What It Saves.
//
// 06-Nov-2026 - Version 1.3.0 (ValeVision3D v2.91.0)
// - The panel is Vegetation, as dropdown sections: Assets, Line Tool, Brush Tool, In This Project and
//   Changes. Open, Close, FoldSection and CurrentSection for the menu section and the tools.
//
// 05-Nov-2026 - Version 1.2.0 (ValeVision3D v2.89.0)
// - The tabs have their icons, and there is a Changes tab. Rows say who did it. Open on a named tab.
//   Right-click a plant. Update to Latest is an admin's, as it changes every viewer's picture.
//
// 04-Nov-2026 - Version 1.1.0 (ValeVision3D v2.86.0)
// - Plant scale and sizes, a proxy under the pointer while a card is armed, Draw Path, and a box
//   for a hedge on a card.
//
// 04-Nov-2026 - Version 1.0.0 (ValeVision3D v2.85.0)
// - Initial build: Stage 4 of ValeVision__PLAN__VegetationSystem__.md. The cards are the
//   prototype's, moved in.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Engine, Data and Runtime
    // ------------------------------------------------------------
    import { Na__VegBuild__BuildPlant } from '../01__Core__Engine/Na__Vegetation__BushBuilder__.js';
    import { Na__VegContour__CreateOut, Na__VegContour__ResetOut, Na__VegContour__DrawBush } from '../01__Core__Engine/Na__Vegetation__Contour__.js';
    import {
        Na__VegData__NextUid,
        Na__VegData__FindPath,
        Na__VegData__FindPatch,
        Na__VegData__FindPalette,
        Na__VegData__IsWallRecipe,
        Na__VegData__WORK_EVENT,
        Na__VegData__SYSTEM,
        Na__VegData__Work,
        Na__VegData__TakeAnswer,
        Na__VegData__IsDirty
    } from '../02__Core__Data/Na__Vegetation__SceneData__.js';
    import {
        Na__VegBrush__IsWallNormal,
        Na__VegBrush__NormalArray,
        Na__VegBrush__WallYawDeg
    } from '../01__Core__Engine/Na__Vegetation__BrushModel__.js';
    import {
        Na__VegPatch__ShadeOf,
        Na__VegPatch__DisplayName
    } from '../01__Core__Engine/Na__Vegetation__PatchModel__.js';
    import {
        Na__SceneChanges__AddStyles,
        Na__SceneChanges__Icon,
        Na__SceneChanges__CountWaiting,
        Na__SceneChanges__WhoDid,
        Na__SceneChanges__WhoLine,
        Na__SceneChanges__Draw
    } from '../../22__System__SceneAssets/Na__SceneAssets__ChangesPanel__.js';
    import { Na__SceneTwin__Create, Na__SceneTwin__ProjectSubtitle } from '../../22__System__SceneAssets/Na__SceneAssets__TwinWindow__.js';
    import { Na__SceneInfo__Tip } from '../../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js';
    import {
        Na__SceneCache__EnsureScope,
        Na__SceneCache__SyncLibrary,
        Na__SceneCache__LibrarySignature,
        Na__SceneCache__StyleSignature,
        Na__SceneCache__ThumbKey,
        Na__SceneCache__GetRecipe,
        Na__SceneCache__BlitToCanvas,
        Na__SceneCache__PaintThumbSync,
        Na__SceneCache__LoadThumb,
        Na__SceneCache__SaveThumb
    } from '../../22__System__SceneAssets/Na__SceneAssets__BrowserCache__.js';
    import { Na__SceneFeed__CreateController } from '../../22__System__SceneAssets/Na__SceneAssets__ProgressiveFeed__.js';
    import { Na__VegPath__SetPlantScale } from '../01__Core__Engine/Na__Vegetation__PathModel__.js';
    import { Na__VegLib__LoadCatalogue, Na__VegLib__LoadAsset, Na__VegLib__PinAsset } from '../02__Core__Data/Na__Vegetation__Library__.js';
    import {
        Na__VegRun__GetSceneData,
        Na__VegRun__GetLayer,
        Na__VegRun__GetContext,
        Na__VegRun__SyncPlants,
        Na__VegRun__PathPlants,
        Na__VegRun__EnsureRecipe,
        Na__VegRun__RecipeFor,
        Na__VegRun__SizeOf,
        Na__VegRun__PaintProxy,
        Na__VegRun__RefreshAsset,
        Na__VegRun__PinInUse,
        Na__VegRun__SetMode,
        Na__VegRun__GetMode
    } from '../03__System__SceneLayer/Na__Vegetation__Runtime__.js';
    import { Na__RenderLoop__RequestRender } from '../../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Shell, Tools and Palettes
    // ------------------------------------------------------------
    import {
        Na__VegShell__El,
        Na__VegShell__Button,
        Na__VegShell__Choice,
        Na__VegShell__Slider,
        Na__VegShell__PlantScaleSlider,
        Na__VegShell__Open,
        Na__VegShell__Close,
        Na__VegShell__IsOpen,
        Na__VegShell__MarkChanged,
        Na__VegShell__BeforeChange,
        Na__VegShell__Toast,
        Na__VegShell__Config,
        Na__VegShell__Prepare,
        Na__VegShell__Save,
        Na__VegShell__AfterReplaced
    } from './Na__Vegetation__PanelShell__.js';
    import {
        Na__VegPalUi__AddAsset,
        Na__VegPalUi__OnlyThis,
        Na__VegPalUi__TakeStandard,
        Na__VegPalUi__LayoutOf,
        Na__VegPalUi__BrushWords,
        Na__VegPalUi__SetBrowseHandler,
        Na__VegPalUi__SetPictureDrawer,
        Na__VegPalUi__CurrentUid
    } from './Na__Vegetation__PaletteEditor__.js';
    import {
        Na__VegPalBrowser__Count,
        Na__VegPalBrowser__Render,
        Na__VegPalBrowser__Refresh,
        Na__VegPalBrowser__PaintActive,
        Na__VegPalBrowser__Cancel
    } from './Na__Vegetation__PaletteBrowser__.js';
    import {
        Na__VegGlobalPal__CHANGED_EVENT,
        Na__VegGlobalPal__Load
    } from '../02__Core__Data/Na__Vegetation__GlobalPalettes__.js';
    import {
        Na__VegTools__Prepare,
        Na__VegTools__Arm,
        Na__VegTools__Current,
        Na__VegTools__Repaint,
        Na__VegTools__SetFallback
    } from '../20__System__Tools/Na__Vegetation__ToolHost__.js';
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__TOOL, Na__ModelKeys__Matches } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    import { Na__VegPick__AtPointer, Na__VegPick__RayAt } from '../20__System__Tools/Na__Vegetation__SurfacePick__.js';
    import { Na__VegPlantMenu__Start, Na__VegPlantMenu__Stop, Na__VegPlantMenu__Paint } from '../20__System__Tools/Na__Vegetation__PlantMenu__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Panel and Its Cards
    // ------------------------------------------------------------
    const Na__VegCards__PANEL_ID      = 'naVegetationAssetsPanel';
    const Na__VegCards__WINDOW_KEY    = 'Vegetation';
    const Na__VegCards__CACHE_KEY     = 'vegetation';
    const Na__VegCards__OPEN_TAB      = 'brush';                               // <-- Default tool when the Vegetation window opens
    const Na__VegCards__WINDOW_W      = 1260;
    const Na__VegCards__WINDOW_H      = 760;
    const Na__VegCards__CARD_W        = 196;
    const Na__VegCards__CARD_H        = 120;
    const Na__VegCards__PREVIEW_SIZE  = { w : 86, h : 74 };
    const Na__VegCards__ALL_CATEGORY  = 'All';
    const Na__VegCards__DEFAULT_ORDER = ['Bedding Plants', 'Shrubs', 'Grasses', 'Hedges', 'Topiary', 'Conifers', 'Trees', 'Wall Vines'];
    const Na__VegCards__SEED_RANGE    = 1000000000;
    const Na__VegCards__TEST_ROW      = 'TESTROW';                             // <-- The stand-in row of v2.84.0, should a project still hold one
    const Na__VegCards__FOCUS_MIN_M   = 5;
    const Na__VegCards__FOCUS_FACTOR  = 3.5;
    const Na__VegCards__HOVER_MS      = 40;
    const Na__VegCards__SIZE_MIN_MM   = 50;
    const Na__VegCards__SIZE_MAX_MM   = 30000;
    const Na__VegCards__RULES_DEBOUNCE_MS = 140;
    // ------------------------------------------------------------

    // MODULE VARIABLES | What the Open Panel Holds
    // ------------------------------------------------------------
    const Na__VegCards__State = {
        context        : null,
        panel          : null,                                                 // <-- Shell parts (setStatus, setFootInfo, isInWindow, ...)
        tab            : '',                                                   // <-- Active right-pane tab key
        hub            : null,                                                 // <-- The twin-panel host, while open
        opening        : null,                                                 // <-- The panel being built: a second ask waits for it
        search         : '',
        category       : Na__VegCards__ALL_CATEGORY,                           // <-- Quick type pill filter in the Browser
        chips          : new Set(),
        chipsOpen      : false,
        pictures       : 'rendered',
        pictureSyncs   : new Set(),                                            // <-- Callbacks keeping Rendered | Proxy toggles in step
        catalogue      : [],
        recipes        : new Map(),
        cardEls        : new Map(),                                            // <-- assetId -> { card, canvas, badge, addBtn, row }
        cardOut        : null,
        feed           : Na__SceneFeed__CreateController(),                    // <-- Progressive first-10 + background grid builder
        repaintFeed    : Na__SceneFeed__CreateController(),                    // <-- Progressive Rendered | Proxy / line-rule repainter
        lineRulesTimer : 0,
        armedId        : null,
        moving         : false,
        selected       : null,                                                 // <-- { kind : 'plop' | 'path' | 'stroke', uid }
        hoverAt        : 0,
        hoverHit       : null,                                                 // <-- World metres under the pointer while a card is armed
        hoverNormal    : null,                                                 // <-- Surface normal under the pointer while a card is armed
        hintEl         : null,
        listEl         : null,
        matchesEl      : null,
        resume         : null,
        onlyMine       : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Cards' Pictures
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Card's Seed: the Same Picture Every Time
    // ------------------------------------------------------------
    function Na__VegCards__CardSeed(assetId) {
        return 500 + assetId.charCodeAt(assetId.length - 2) * 37 + assetId.charCodeAt(assetId.length - 3) * 11;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ordered Category List From Config (With Safe Fallback)
    // ------------------------------------------------------------
    function Na__VegCards__CategoryOrder() {
        const cfg = Na__VegShell__Config();
        const order = cfg && cfg.Vegetation__Categories__Config
            ? cfg.Vegetation__Categories__Config.Vegetation__Categories__AssetOrder
            : null;
        return Array.isArray(order) && order.length > 0 ? order : Na__VegCards__DEFAULT_ORDER;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Display Category Label for One Catalogue Row
    // ------------------------------------------------------------
    function Na__VegCards__CategoryOf(row) {
        return (row && (row.Asset__Category || row.Asset__TypeLabel || row.Asset__CollectionLabel)) || '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Current Card Rendering Style Signature (Cache Key)
    // ------------------------------------------------------------
    function Na__VegCards__StyleSignature() {
        const state = Na__VegCards__State;
        if (state.pictures === 'proxy') return 'proxy';
        const layer = Na__VegRun__GetLayer();
        return Na__SceneCache__StyleSignature({
            mode      : state.pictures,
            style     : layer ? layer.style : null,
            factors   : layer ? layer.factors : null,
            fineStyle : layer ? layer.fineStyle : null
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Deterministic Thumbnail Cache Key for a Plant Card
    // ------------------------------------------------------------
    function Na__VegCards__ThumbKey(assetId, assetVersion, size, dpr) {
        const w = size ? size.w : Na__VegCards__CARD_W;
        const h = size ? size.h : Na__VegCards__CARD_H;
        return Na__SceneCache__ThumbKey(
            Na__VegCards__CACHE_KEY,
            assetId,
            assetVersion || '0',
            w,
            h,
            dpr,
            Na__VegCards__StyleSignature()
        );
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Load One Asset's Recipe Through the Shared Temp Cache
    // ------------------------------------------------------------
    async function Na__VegCards__LoadRecipe(row) {
        if (!row || !row.Asset__Id) return null;
        const state  = Na__VegCards__State;
        const id     = row.Asset__Id;
        const recipe = await Na__SceneCache__GetRecipe(
            Na__VegCards__CACHE_KEY,
            id,
            row.Asset__Version || '',
            () => Na__VegLib__LoadAsset(id)
        );
        if (recipe) state.recipes.set(id, recipe);
        return recipe;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Draw One Card's Picture from the Same Code as the Scene
    // ------------------------------------------------------------
    // A flat front view on a 2D canvas: no second GL context for a card each. size: { w, h }, for a
    // smaller picture than a card's, as in the right-click menu. Uses the shared L1/L2 thumbnail
    // cache so reopens, filters and reloads paint instantly without recomputing geometry.
    // ------------------------------------------------------------
    function Na__VegCards__DrawPicture(canvas, recipe, size, cachedThumb) {
        if (!canvas || !recipe) return;
        const state    = Na__VegCards__State;
        const layer    = Na__VegRun__GetLayer();
        const ownerWin = (canvas && canvas.ownerDocument && canvas.ownerDocument.defaultView) || window;
        const dpr      = Math.min(ownerWin.devicePixelRatio || 1, 2);
        const w        = size ? size.w : Na__VegCards__CARD_W;
        const h        = size ? size.h : Na__VegCards__CARD_H;
        const version  = (recipe.Asset__Meta && recipe.Asset__Meta.Meta__Version) || '0';
        const thumbKey = Na__VegCards__ThumbKey(recipe.Asset__Id, version, size, dpr);

        if (cachedThumb && Na__SceneCache__BlitToCanvas(canvas, cachedThumb, size ? w : 0, size ? h : 0)) {
            return;
        }
        if (Na__SceneCache__PaintThumbSync(canvas, thumbKey, size ? w : 0, size ? h : 0)) {
            return;
        }

        canvas.width  = w * dpr;
        canvas.height = h * dpr;
        if (size) {
            canvas.style.width  = w + 'px';
            canvas.style.height = h + 'px';
        } else {
            canvas.style.height = '';
        }

        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.lineCap = 'round';

        const own    = recipe.Asset__Size;
        const widthM = own.Size__WidthMm / 1000, highM = own.Size__HeightMm / 1000;
        const px     = size
            ? Math.min((w - 10) / (widthM * 1.08), (h - 10) / (highM * 1.08))
            : Math.min((w - 34) / (widthM * 1.08), (h - 26) / (highM * 1.08));
        const ox     = w / 2, oy = size ? h - 5 : h - 14;

        if (state.pictures === 'proxy' && recipe.Asset__Proxy && recipe.Asset__Proxy.Proxy__Shape === 'Box') {
            // THE PROXY | A box, the same one the scene places
            const rx = (widthM / 2) * px, ry = highM * px;
            ctx.fillStyle   = '#e6ede1';
            ctx.strokeStyle = '#5f7a66';
            ctx.lineWidth   = 1;
            ctx.fillRect(ox - rx, oy - ry, rx * 2, ry);
            ctx.strokeRect(ox - rx, oy - ry, rx * 2, ry);
        } else if (state.pictures === 'proxy') {
            // THE PROXY | A faceted dome, the same one the scene places
            const rx = (widthM / 2) * px, ry = highM * px;
            ctx.fillStyle   = '#e6ede1';
            ctx.strokeStyle = '#5f7a66';
            ctx.lineWidth   = 1;
            ctx.beginPath();
            for (let a = 0; a <= 32; a++) {
                const t = (Math.PI * a) / 32;
                const x = ox - Math.cos(t) * rx, y = oy - Math.sin(t) * ry;
                if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            for (let ring = 1; ring < 5; ring++) {
                const lat = (Math.PI * 0.5 * ring) / 5;
                const y = oy - Math.sin(lat) * ry, half = Math.cos(lat) * rx;
                ctx.beginPath();
                ctx.moveTo(ox - half, y);
                ctx.lineTo(ox + half, y);
                ctx.stroke();
            }
            [-0.62, -0.25, 0.25, 0.62].forEach((share) => {
                ctx.beginPath();
                for (let a = 0; a <= 16; a++) {
                    const t = (Math.PI * 0.5 * a) / 16;
                    const x = ox + Math.cos(t) * rx * share, y = oy - Math.sin(t) * ry;
                    if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                }
                ctx.stroke();
            });
        } else {
            // RENDERED | Flat parallel, from this card's own seed. A card has no depth test,
            // so it paints in order: the bush's own lines already hide themselves, a blade
            // behind the bush is left out, and a blade in front covers what it crosses.
            const bush = Na__VegBuild__BuildPlant(recipe, {
                seed : Na__VegCards__CardSeed(recipe.Asset__Id), positionMm : [0, 0, 0], yawDeg : 0, sizeMm : null
            }, layer.factors);
            const allBlades   = bush.blades;
            const frontBlades = bush.blades.filter((blade) => blade.p[2] >= 0);
            bush.blades = [];
            bush.core   = null;                                                // <-- A card draws lines only, so a box's core would only cover them

            if (!state.cardOut) state.cardOut = Na__VegContour__CreateOut(60000, 30000, 60000, 30000);
            const out  = state.cardOut;
            const fineColour = (layer && layer.fineStyle && layer.fineStyle.colour) ? layer.fineStyle.colour : '#727272';
            const fineWidth  = 0.9 * ((layer && layer.fineStyle && Number.isFinite(layer.fineStyle.weightShare)) ? layer.fineStyle.weightShare : 0.55);
            const view = {
                eyeX : 0, eyeY : 0, eyeZ : 30, fwdX : 0, fwdY : 0, fwdZ : -1, upX : 0, upY : 1, upZ : 0, rightX : 1, rightY : 0, rightZ : 0,
                isOrtho : true, focalPx : px, halfWidthPx : 1e5, halfHeightPx : 1e5
            };
            const stroke = (buffer, count) => {
                ctx.beginPath();
                for (let k = 0; k < count; k++) {
                    const b = k * 6;
                    ctx.moveTo(ox + buffer[b] * px, oy - buffer[b + 1] * px);
                    ctx.lineTo(ox + buffer[b + 3] * px, oy - buffer[b + 4] * px);
                }
                ctx.stroke();
            };

            const fill = () => {
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                for (let v = 0; v + 2 < out.fillCount; v += 3) {
                    ctx.moveTo(ox + out.fill[v * 3] * px, oy - out.fill[v * 3 + 1] * px);
                    ctx.lineTo(ox + out.fill[v * 3 + 3] * px, oy - out.fill[v * 3 + 4] * px);
                    ctx.lineTo(ox + out.fill[v * 3 + 6] * px, oy - out.fill[v * 3 + 7] * px);
                    ctx.closePath();
                }
                ctx.fill();
            };

            if (bush.bladesUnder) {
                // BLADES THAT GROW FROM INSIDE THE PLANT (v1.5.0) | Stems and a grass's blades:
                // every blade first, the furthest first, each its own fill then its lines; then the
                // balls' fill over their feet, then the balls' lines
                const blades = allBlades.slice().sort((p, q) => (p.p[2] + p.p[5] + p.p[8] + p.p[11]) - (q.p[2] + q.p[5] + q.p[8] + q.p[11]));
                const balls  = bush.count;
                bush.count = 0;
                ctx.strokeStyle = '#141414';
                blades.forEach((blade) => {
                    bush.blades = [blade];
                    Na__VegContour__ResetOut(out);
                    Na__VegContour__DrawBush(bush, view, layer.style, out);
                    fill();
                    if (out.outerCount > 0) {
                        ctx.strokeStyle = '#141414';
                        ctx.lineWidth   = 0.9;
                        stroke(out.outer, out.outerCount);
                    }
                    if (out.innerCount > 0) {
                        ctx.strokeStyle = '#141414';
                        ctx.lineWidth   = 0.75;
                        stroke(out.inner, out.innerCount);
                    }
                    if (out.fineCount > 0) {
                        ctx.strokeStyle = fineColour;
                        ctx.lineWidth   = fineWidth;
                        stroke(out.fine, out.fineCount);
                    }
                });
                bush.count  = balls;
                bush.blades = [];
                Na__VegContour__ResetOut(out);
                Na__VegContour__DrawBush(bush, view, layer.style, out);
                fill();
                ctx.strokeStyle = '#141414';
                ctx.lineWidth = 0.9;
                stroke(out.outer, out.outerCount);
                ctx.lineWidth = 0.75;
                stroke(out.inner, out.innerCount);
            } else {
                Na__VegContour__ResetOut(out);
                Na__VegContour__DrawBush(bush, view, layer.style, out);
                ctx.strokeStyle = '#141414';
                ctx.lineWidth = 0.9;
                stroke(out.outer, out.outerCount);
                ctx.lineWidth = 0.75;
                stroke(out.inner, out.innerCount);

                // THE FRONT BLADES | Their own fill first, then their lines
                bush.count  = 0;
                bush.blades = frontBlades;
                Na__VegContour__ResetOut(out);
                Na__VegContour__DrawBush(bush, view, layer.style, out);
                fill();
                ctx.strokeStyle = '#141414';
                ctx.lineWidth = 0.9;
                stroke(out.outer, out.outerCount);
                ctx.lineWidth = 0.75;
                stroke(out.inner, out.innerCount);
                if (out.fineCount > 0) {
                    ctx.strokeStyle = fineColour;
                    ctx.lineWidth   = fineWidth;
                    stroke(out.fine, out.fineCount);
                }
            }
        }

        ctx.strokeStyle = '#141414';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(size ? 3 : 10, oy);
        ctx.lineTo(w - (size ? 3 : 10), oy);
        ctx.stroke();

        Na__SceneCache__SaveThumb(thumbKey, canvas);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Placing, Selecting and Moving: the Tool on the Model
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Say What a Click on the Model Will Do, and Paint the Header Status Pill
    // ------------------------------------------------------------
    function Na__VegCards__WriteHint() {
        const state = Na__VegCards__State;
        if (state.hintEl) {
            if (state.armedId) {
                const recipe = state.recipes.get(state.armedId) || Na__VegRun__RecipeFor(state.armedId);
                state.hintEl.textContent = Na__VegData__IsWallRecipe(recipe)
                    ? 'Click a vertical wall facade to place one. Escape or the card again to stop.'
                    : 'Click the model to drop one. Escape or the card again to stop.';
            } else if (state.moving) {
                state.hintEl.textContent = 'Click the model where this plant should go. Escape cancels.';
            } else {
                state.hintEl.textContent = '';
            }
            state.hintEl.hidden = !state.armedId && !state.moving;
        }
        Na__VegCards__PaintStatus();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Live Placement / Move Status Pill in the Window Header
    // ------------------------------------------------------------
    // Active Brush / Line tools are highlighted directly in the top tool switcher,
    // so the header pill only shows during single-plant placement or moving.
    // ------------------------------------------------------------
    function Na__VegCards__PaintStatus() {
        const state = Na__VegCards__State;
        if (!state.panel || !state.panel.setStatus) return;
        if (state.armedId) {
            state.panel.setStatus('Placing: ' + Na__VegCards__AssetName(state.armedId), () => Na__VegCards__StopPlacing());
            return;
        }
        if (state.moving) {
            state.panel.setStatus('Moving plant: click model', () => Na__VegCards__StopPlacing());
            return;
        }
        state.panel.setStatus('');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Update Card Armed Badges and Visual Highlights
    // ------------------------------------------------------------
    function Na__VegCards__PaintArmedCards() {
        const state = Na__VegCards__State;
        state.cardEls.forEach((entry, id) => {
            const armed = id === state.armedId;
            entry.card.classList.toggle('na-veg-card--armed', armed);
            if (entry.badge) entry.badge.hidden = !armed;
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Asset Ids Currently in the Active Palette (for Browser In Mix Badges)
    // ------------------------------------------------------------
    function Na__VegCards__ActivePaletteIds() {
        const ids = new Set();
        const sceneData = Na__VegRun__GetSceneData();
        if (!sceneData) return ids;
        const palettes = sceneData.Vegetation__SceneData__Palettes || [];
        const uid      = Na__VegPalUi__CurrentUid();
        const palette  = (uid && Na__VegData__FindPalette(sceneData, uid)) || palettes[0];
        if (!palette || !Array.isArray(palette.Vegetation__Palette__Items)) return ids;
        palette.Vegetation__Palette__Items.forEach((item) => {
            if (item && item.Vegetation__PaletteItem__AssetId) ids.add(item.Vegetation__PaletteItem__AssetId);
        });
        return ids;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint + Mix / In Mix State on Every Browser Card
    // ------------------------------------------------------------
    function Na__VegCards__PaintMixBadges() {
        const inMix = Na__VegCards__ActivePaletteIds();
        Na__VegCards__State.cardEls.forEach((entry, id) => {
            if (!entry.addBtn) return;
            const has = inMix.has(id);
            entry.addBtn.classList.toggle('na-veg-card__action--in-mix', has);
            entry.addBtn.textContent = has ? 'In Mix' : '+ Mix';
            entry.addBtn.title = has
                ? 'Already in the active palette'
                : 'Add to the active palette used by Line Tool and Brush Tool';
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Repaint Mounted Browser Cards Progressively (Cache-Backed)
    // ------------------------------------------------------------
    function Na__VegCards__RepaintMountedCards() {
        const state   = Na__VegCards__State;
        const entries = Array.from(state.cardEls.entries());
        if (entries.length === 0) return;
        const sampleCanvas = entries[0][1] && entries[0][1].canvas;
        const ownerWin     = (sampleCanvas && sampleCanvas.ownerDocument && sampleCanvas.ownerDocument.defaultView) || window;
        const dpr          = Math.min(ownerWin.devicePixelRatio || 1, 2);

        state.repaintFeed.start({
            items       : entries,
            ownerWindow : ownerWin,
            prepareItem : async ([id, entry]) => {
                const row    = entry.row || state.catalogue.find((candidate) => candidate.Asset__Id === id);
                const recipe = state.recipes.get(id) || (row ? await Na__VegCards__LoadRecipe(row) : null);
                if (!recipe) return null;
                const version     = (recipe.Asset__Meta && recipe.Asset__Meta.Meta__Version) || (row && row.Asset__Version) || '0';
                const thumbKey    = Na__VegCards__ThumbKey(id, version, null, dpr);
                const cachedThumb = await Na__SceneCache__LoadThumb(thumbKey);
                return { recipe, cachedThumb };
            },
            mountItem : ([id, entry], prepared) => {
                if (!prepared || !prepared.recipe || !entry || !entry.canvas) return;
                if (state.cardEls.get(id) !== entry) return;
                Na__VegCards__DrawPicture(entry.canvas, prepared.recipe, null, prepared.cachedThumb);
            }
        });
    }
    // ------------------------------------------------------------


    // HANDLER | Project Vegetation Line Rules Changed: Refresh Open Cards
    // ------------------------------------------------------------
    function Na__VegCards__OnLineRulesChanged() {
        const state = Na__VegCards__State;
        if (!state.hub) return;
        if (state.lineRulesTimer) window.clearTimeout(state.lineRulesTimer);
        state.lineRulesTimer = window.setTimeout(() => {
            state.lineRulesTimer = 0;
            if (state.hub && state.hub.currentBrowserTab && state.hub.currentBrowserTab() === 'palettes') {
                Na__VegPalBrowser__Refresh();
            } else if (state.pictures !== 'proxy') {
                Na__VegCards__RepaintMountedCards();
            }
            if (state.tab === 'place') Na__VegCards__DrawPlace();
        }, Na__VegCards__RULES_DEBOUNCE_MS);
    }
    // ------------------------------------------------------------


    // HANDLER | Palette Selection, Mix or Metadata Changed: Keep Both Browsers in Step
    // ------------------------------------------------------------
    function Na__VegCards__OnPaletteChanged(event) {
        const state  = Na__VegCards__State;
        const detail = event && event.detail ? event.detail : {};
        Na__VegCards__PaintMixBadges();
        if (state.hub && state.hub.currentBrowserTab && state.hub.currentBrowserTab() === 'palettes') {
            if (detail.kind === 'select') Na__VegPalBrowser__PaintActive();
            else Na__VegPalBrowser__Refresh();
        } else if (state.hub) {
            state.hub.setBrowserTabCount('palettes', Na__VegPalBrowser__Count(state.catalogue));
        }
    }
    // ------------------------------------------------------------


    // HANDLER | Global Palettes Saved or Retired on Server: Refresh Palette Browser
    // ------------------------------------------------------------
    function Na__VegCards__OnGlobalPalettesChanged() {
        const state = Na__VegCards__State;
        if (state.hub) state.hub.setBrowserTabCount('palettes', Na__VegPalBrowser__Count(state.catalogue));
        Na__VegPalBrowser__Refresh();
    }
    // ------------------------------------------------------------


    // HANDLER | Undo or Server Sync Replaced Project Data: Refresh Lists and Palette Browser
    // ------------------------------------------------------------
    function Na__VegCards__OnObjectReplaced() {
        Na__VegCards__DrawList();
        Na__VegPalBrowser__Refresh();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Switch Card Preview Mode (Rendered | Proxy) Across Browser and Place Tab
    // ------------------------------------------------------------
    function Na__VegCards__SetPictures(mode) {
        const state = Na__VegCards__State;
        if (state.pictures === mode) return;
        state.pictures = mode;
        state.pictureSyncs.forEach((sync) => sync(mode));
        Na__VegCards__RepaintMountedCards();
        if (state.tab === 'place') Na__VegCards__DrawPlace();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Cursor for What a Click Will Do
    // ------------------------------------------------------------
    function Na__VegCards__SetCursor() {
        const state = Na__VegCards__State;
        const canvas = state.context.renderer.domElement;
        canvas.style.cursor = (state.armedId || state.moving) ? 'crosshair' : '';
    }
    // ------------------------------------------------------------


    // FUNCTION | Stop Placing or Moving, and Hand Back Whatever Was Armed Before
    // ------------------------------------------------------------
    function Na__VegCards__StopPlacing() {
        const state = Na__VegCards__State;
        state.armedId = null;
        state.moving  = false;
        state.hoverHit    = null;
        state.hoverNormal = null;
        Na__VegCards__PaintArmedCards();
        Na__VegCards__SetCursor();
        Na__VegCards__WriteHint();
        if (state.tab === 'place') Na__VegCards__DrawPlace();
        if (state.resume) {
            const tool = state.resume;
            state.resume = null;
            Na__VegTools__Arm(tool);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Take the Clicks, Remembering a Tool That Had Them
    // ------------------------------------------------------------
    function Na__VegCards__TakeClicks() {
        const current = Na__VegTools__Current();
        if (current && current !== Na__VegCards__Tool) Na__VegCards__State.resume = current;
        if (current !== Na__VegCards__Tool) Na__VegTools__Arm(Na__VegCards__Tool);
    }
    // ------------------------------------------------------------


    // FUNCTION | Arm a Card, or Disarm It If It Is Armed
    // ------------------------------------------------------------
    function Na__VegCards__ArmCard(assetId) {
        const state = Na__VegCards__State;
        if (state.armedId === assetId) {
            Na__VegCards__StopPlacing();
            return;
        }
        state.moving  = false;
        state.armedId = assetId;
        Na__VegCards__PaintArmedCards();
        if (state.hub && state.tab !== 'place') {
            state.hub.open('place');                                           // <-- Switches right pane to Place so scale & preview show beside the armed card
        }
        Na__VegCards__TakeClicks();
        Na__VegCards__SetCursor();
        Na__VegCards__WriteHint();
        if (state.tab === 'place') Na__VegCards__DrawPlace();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Plant Scale the Next Card Drops At
    // ------------------------------------------------------------
    function Na__VegCards__PlaceBlock() {
        return Na__VegRun__GetSceneData().Vegetation__SceneData__Tools.Vegetation__Tools__Place;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write a Plant's Scale. Exactly 1 Is the Same as None
    // ------------------------------------------------------------
    function Na__VegCards__WriteScale(plop, value) {
        if (value === 1) delete plop.Vegetation__Plop__Scale;
        else plop.Vegetation__Plop__Scale = value;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Drop a Plant Where the Pointer Is
    // ------------------------------------------------------------
    async function Na__VegCards__PlaceAt(event) {
        const state = Na__VegCards__State;
        const assetId = state.armedId;
        const hit = Na__VegPick__AtPointer(event.clientX, event.clientY);
        if (!hit) return;                                                      // <-- The sky: stay armed

        const recipe = await Na__VegRun__EnsureRecipe(assetId);
        if (!recipe) return;
        const isWall = Na__VegData__IsWallRecipe(recipe);
        if (isWall) {
            if (!Na__VegBrush__IsWallNormal(hit.normal)) {
                Na__VegShell__Toast('Wall Vines attach to vertical walls. Click on a wall facade.', true);
                return;
            }
        } else {
            const maxSlope = Na__VegShell__Config().Vegetation__DevTools__Config.Vegetation__DevTools__MaxPlaceSlopeDeg;
            if (hit.normal.y < Math.cos((maxSlope * Math.PI) / 180)) {
                Na__VegShell__Toast('That spot does not face up. Try the top of a planter, or the ground.', true);
                return;
            }
        }

        const sceneData = Na__VegRun__GetSceneData();
        const size  = recipe.Asset__Size;
        const place = recipe.Asset__Placement || {};
        const vary  = (place.Placement__ScaleVariationPercent || 0) / 100;
        const scale = 1 + (Math.random() * 2 - 1) * vary;
        const turn  = place.Placement__RotationVariationDeg || 0;
        const wn    = isWall ? Na__VegBrush__NormalArray(hit.normal) : null;

        Na__VegShell__BeforeChange('');
        const plop = {
            Vegetation__Plop__Uid        : Na__VegData__NextUid('A', sceneData.Vegetation__SceneData__Plops, 'Vegetation__Plop__Uid'),
            Vegetation__Plop__AssetId    : assetId,
            Vegetation__Plop__Seed       : Math.floor(Math.random() * Na__VegCards__SEED_RANGE),
            Vegetation__Plop__PositionMm : [hit.point.x, hit.point.y, hit.point.z].map((m) => Math.round(m * 1000)),
            Vegetation__Plop__YawDeg     : wn ? Na__VegBrush__WallYawDeg(wn) : Math.round((Math.random() * 2 - 1) * turn),
            Vegetation__Plop__SizeMm     : [size.Size__WidthMm, size.Size__DepthMm, size.Size__HeightMm].map((mm) => Math.round(mm * scale))
        };
        if (wn) plop.Vegetation__Plop__WallNormal = wn;
        Na__VegCards__WriteScale(plop, Na__VegCards__PlaceBlock().Vegetation__Place__PlantScale || 1);
        sceneData.Vegetation__SceneData__Plops.push(plop);
        Na__VegShell__MarkChanged();
        await Na__VegRun__PinInUse();
        await Na__VegRun__SyncPlants();
        state.selected = { kind : 'plop', uid : plop.Vegetation__Plop__Uid };
        Na__VegCards__DrawList();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Move the Selected Plant to Where the Pointer Is
    // ------------------------------------------------------------
    async function Na__VegCards__MoveTo(event) {
        const plop = Na__VegCards__SelectedPlop();
        const hit = Na__VegPick__AtPointer(event.clientX, event.clientY);
        if (!plop || !hit) return;
        const isWall = Array.isArray(plop.Vegetation__Plop__WallNormal)
            || Na__VegData__IsWallRecipe(Na__VegRun__RecipeFor(plop.Vegetation__Plop__AssetId));
        if (isWall && !Na__VegBrush__IsWallNormal(hit.normal)) {
            Na__VegShell__Toast('Wall Vines attach to vertical walls. Click on a wall facade.', true);
            return;
        }
        Na__VegShell__BeforeChange('');
        plop.Vegetation__Plop__PositionMm = [hit.point.x, hit.point.y, hit.point.z].map((m) => Math.round(m * 1000));
        if (isWall) {
            const wn = Na__VegBrush__NormalArray(hit.normal);
            plop.Vegetation__Plop__WallNormal = wn;
            plop.Vegetation__Plop__YawDeg     = Na__VegBrush__WallYawDeg(wn);
        }
        Na__VegShell__MarkChanged();
        Na__VegCards__StopPlacing();
        await Na__VegRun__SyncPlants();
        Na__VegCards__DrawList();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Select Whatever Plant Is Under the Pointer
    // ------------------------------------------------------------
    function Na__VegCards__SelectAt(event) {
        const state = Na__VegCards__State;
        const ray = Na__VegPick__RayAt(event.clientX, event.clientY);
        const layer = Na__VegRun__GetLayer();
        if (!ray || !layer) return;
        const hit = layer.pick(ray.origin, ray.direction);
        if (!hit) {
            state.selected = null;
        } else if (hit.pathUid) {
            state.selected = { kind : 'path', uid : hit.pathUid };
        } else if (hit.strokeUid) {
            state.selected = { kind : 'plop', uid : hit.uid };
        } else {
            state.selected = { kind : 'plop', uid : hit.uid };
        }
        if (state.selected && state.tab !== 'project') Na__VegCards__ShowTab('project');
        else Na__VegCards__DrawList();
    }
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Tool Itself
    // ------------------------------------------------------------
    const Na__VegCards__Tool = {
        name : 'cards',
        onClick(event) {
            const state = Na__VegCards__State;
            if (state.armedId) Na__VegCards__PlaceAt(event);
            else if (state.moving) Na__VegCards__MoveTo(event);
            else Na__VegCards__SelectAt(event);
        },
        onHover(event) {
            const state = Na__VegCards__State;
            if (!state.armedId) return;
            const now = performance.now();
            if (now - state.hoverAt < Na__VegCards__HOVER_MS) return;
            state.hoverAt     = now;
            const hit = Na__VegPick__AtPointer(event.clientX, event.clientY);
            state.hoverHit    = hit ? hit.point : null;
            state.hoverNormal = hit ? hit.normal : null;
            Na__VegTools__Repaint();
        },
        onKey(event) {
            const state = Na__VegCards__State;
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Cancel)) {
                if (state.armedId || state.moving) {
                    Na__VegCards__StopPlacing();
                    return true;
                }
                if (state.selected) {
                    state.selected = null;
                    Na__VegCards__DrawList();
                    return true;
                }
                return false;
            }
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Delete) && state.selected) {
                Na__VegCards__RemoveSelected();
                return true;
            }
            return false;
        },
        paint(pen) {
            const state = Na__VegCards__State;
            if (!Na__VegPlantMenu__Paint(pen)) Na__VegCards__PaintSelected(pen);
            if (state.armedId && state.hoverHit) {
                const recipe = state.recipes.get(state.armedId) || Na__VegRun__RecipeFor(state.armedId);
                if (!recipe || !recipe.Asset__Size) return;
                const isWall = Na__VegData__IsWallRecipe(recipe);
                const wn     = (isWall && state.hoverNormal && Na__VegBrush__IsWallNormal(state.hoverNormal))
                    ? Na__VegBrush__NormalArray(state.hoverNormal)
                    : null;
                if (isWall && !wn) return;                                     // <-- Only preview Wall Vines when hovering a vertical wall
                const size   = recipe.Asset__Size;
                const preview = {
                    Vegetation__Plop__AssetId    : state.armedId,
                    Vegetation__Plop__PositionMm : [state.hoverHit.x, state.hoverHit.y, state.hoverHit.z].map((m) => m * 1000),
                    Vegetation__Plop__YawDeg     : wn ? Na__VegBrush__WallYawDeg(wn) : 0,
                    Vegetation__Plop__SizeMm     : [size.Size__WidthMm, size.Size__DepthMm, size.Size__HeightMm],
                    Vegetation__Plop__Scale      : Na__VegCards__PlaceBlock().Vegetation__Place__PlantScale || 1
                };
                pen.dome(
                    preview.Vegetation__Plop__PositionMm,
                    Na__VegRun__SizeOf(preview),
                    preview.Vegetation__Plop__YawDeg,
                    null,
                    recipe.Asset__Proxy ? recipe.Asset__Proxy.Proxy__Shape : 'Dome',
                    wn
                );
            }
        }
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | What Is Selected
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Selected Saved Plop, or Null
    // ------------------------------------------------------------
    function Na__VegCards__SelectedPlop() {
        const selected = Na__VegCards__State.selected;
        if (!selected || selected.kind !== 'plop') return null;
        return Na__VegRun__GetSceneData().Vegetation__SceneData__Plops.find((plop) => plop.Vegetation__Plop__Uid === selected.uid) || null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Plants the Selection Covers, in the Shape of Saved Plops
    // ------------------------------------------------------------
    function Na__VegCards__SelectedPlants() {
        const selected = Na__VegCards__State.selected;
        if (!selected) return [];
        const sceneData = Na__VegRun__GetSceneData();
        if (selected.kind === 'plop') {
            const plop = Na__VegCards__SelectedPlop();
            return plop ? [plop] : [];
        }
        if (selected.kind === 'stroke') {
            return sceneData.Vegetation__SceneData__Plops.filter((plop) => plop.Vegetation__Plop__StrokeUid === selected.uid);
        }
        const path = Na__VegData__FindPath(sceneData, selected.uid);
        return path ? Na__VegRun__PathPlants(path) : [];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show the Selection on the Model
    // ------------------------------------------------------------
    function Na__VegCards__PaintSelected(pen) {
        Na__VegCards__SelectedPlants().forEach((plop) => Na__VegRun__PaintProxy(pen, plop, pen.SELECTED));
    }
    // ------------------------------------------------------------


    // FUNCTION | Take the Selection Out of the Project
    // ------------------------------------------------------------
    async function Na__VegCards__RemoveSelected() {
        const state = Na__VegCards__State;
        const selected = state.selected;
        if (!selected) return;
        const sceneData = Na__VegRun__GetSceneData();
        Na__VegShell__BeforeChange('');
        if (selected.kind === 'plop') {
            sceneData.Vegetation__SceneData__Plops = sceneData.Vegetation__SceneData__Plops.filter((plop) => plop.Vegetation__Plop__Uid !== selected.uid);
        } else if (selected.kind === 'stroke') {
            sceneData.Vegetation__SceneData__Plops = sceneData.Vegetation__SceneData__Plops.filter((plop) => plop.Vegetation__Plop__StrokeUid !== selected.uid);
            if (Array.isArray(sceneData.Vegetation__SceneData__Patches)) {
                sceneData.Vegetation__SceneData__Patches = sceneData.Vegetation__SceneData__Patches.filter((patch) => patch.Vegetation__Patch__Uid !== selected.uid);
            }
        } else {
            sceneData.Vegetation__SceneData__Paths = sceneData.Vegetation__SceneData__Paths.filter((path) => path.Vegetation__Path__Uid !== selected.uid);
        }
        state.selected = null;
        Na__VegShell__MarkChanged();
        await Na__VegRun__SyncPlants();
        Na__VegCards__DrawList();
    }
    // ------------------------------------------------------------


    // FUNCTION | Bring the Selection to the Middle of the View
    // ------------------------------------------------------------
    function Na__VegCards__FocusSelected() {
        const plants = Na__VegCards__SelectedPlants();
        if (plants.length === 0) return;
        let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        plants.forEach((plop) => {
            const [x, y, z] = plop.Vegetation__Plop__PositionMm;
            const size = Na__VegRun__SizeOf(plop);
            const reach = Math.max(size[0], size[1]);
            const isWall = Array.isArray(plop.Vegetation__Plop__WallNormal);
            minX = Math.min(minX, x - reach); maxX = Math.max(maxX, x + reach);
            minY = Math.min(minY, isWall ? y - size[2] / 2 : y);
            maxY = Math.max(maxY, isWall ? y + size[2] / 2 : y + size[2]);
            minZ = Math.min(minZ, z - reach); maxZ = Math.max(maxZ, z + reach);
        });
        const { camera, controls } = Na__VegRun__GetContext();
        const radius = Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2000;
        const reachM = Math.max(Na__VegCards__FOCUS_MIN_M, radius * Na__VegCards__FOCUS_FACTOR);
        const offset = camera.position.clone().sub(controls.target).setLength(reachM);
        controls.target.set((minX + maxX) / 2000, (minY + maxY) / 2000, (minZ + maxZ) / 2000);
        camera.position.copy(controls.target).add(offset);
        controls.update();
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Lists
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An Asset's Name from the Catalogue
    // ------------------------------------------------------------
    function Na__VegCards__AssetName(assetId) {
        const row = Na__VegCards__State.catalogue.find((candidate) => candidate.Asset__Id === assetId);
        return row ? row.Asset__Name : assetId;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Row of In This Project
    // ------------------------------------------------------------
    function Na__VegCards__Row(kind, uid, text, meta, who, swatchColour) {
        const state = Na__VegCards__State;
        const isSelected = state.selected && state.selected.kind === kind && state.selected.uid === uid;
        const row = Na__VegShell__El('button', 'na-veg-list-row na-scene-list-row' + (isSelected ? ' na-veg-list-row--selected' : ''));
        row.type = 'button';
        const label = Na__VegShell__El('span', 'na-veg-list-row__label');
        if (swatchColour) {
            const swatch = Na__VegShell__El('span', 'na-veg-swatch');
            swatch.style.backgroundColor = swatchColour;
            swatch.setAttribute('aria-hidden', 'true');
            label.appendChild(swatch);
        }
        label.appendChild(Na__VegShell__El('span', '', text));
        row.appendChild(label);
        row.appendChild(Na__VegShell__El('span', 'na-veg-list-row__meta', meta));
        if (who && (who.name || who.waiting)) row.appendChild(Na__SceneChanges__WhoLine(who));
        row.addEventListener('click', () => {
            state.selected = isSelected ? null : { kind, uid };
            Na__VegCards__DrawList();
        });
        return row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Selected Plant's Scale and Size
    // ------------------------------------------------------------
    // Scale is the whole plant, the same bush, smaller. Width, depth and height show what it
    // really measures and fit it to a space, and there its clumps keep their own size, as a
    // stretched run's do. So what is saved is the number typed, over the scale.
    // ------------------------------------------------------------
    function Na__VegCards__AppendPlantSize(holder, plop) {
        const recipe  = Na__VegRun__RecipeFor(plop.Vegetation__Plop__AssetId);
        const own     = recipe ? [recipe.Asset__Size.Size__WidthMm, recipe.Asset__Size.Size__DepthMm, recipe.Asset__Size.Size__HeightMm] : null;
        const fields  = [];
        const showSize = () => {
            const measured = Na__VegRun__SizeOf(plop);
            fields.forEach((field, index) => { field.value = String(measured[index]); });
        };

        const scale = Na__VegShell__PlantScaleSlider({
            label   : 'Scale',
            value   : plop.Vegetation__Plop__Scale,
            title   : 'The whole plant: 0.50 is half the size in every way, and the same bush',
            onInput : (value) => {
                Na__VegShell__BeforeChange('plant-scale');
                Na__VegCards__WriteScale(plop, value);
                Na__VegShell__MarkChanged();
                showSize();
                Na__VegTools__Repaint();
                Na__VegRun__SyncPlants();
            },
            onChange : () => { Na__VegCards__DrawList(); }
        });
        scale.row.style.marginTop = '8px';
        holder.appendChild(scale.row);

        const sizes = Na__VegShell__El('div', 'na-veg-row');
        ['Width', 'Depth', 'Height'].forEach((label, index) => {
            const wrap  = Na__VegShell__El('label', 'na-veg-size-field');
            wrap.appendChild(Na__VegShell__El('span', '', label + ' mm'));
            const input = Na__VegShell__El('input', 'na-veg-field na-veg-field--number');
            input.type = 'number';
            input.min  = String(Na__VegCards__SIZE_MIN_MM);
            input.max  = String(Na__VegCards__SIZE_MAX_MM);
            input.step = '10';
            input.addEventListener('change', async () => {
                const value = Number(input.value);
                if (!(value > 0)) {
                    showSize();
                    return;
                }
                const zoom  = plop.Vegetation__Plop__Scale > 0 ? plop.Vegetation__Plop__Scale : 1;
                const saved = (plop.Vegetation__Plop__SizeMm || own || Na__VegRun__SizeOf(plop)).slice();
                saved[index] = Math.round(Math.min(Na__VegCards__SIZE_MAX_MM, Math.max(Na__VegCards__SIZE_MIN_MM, value)) / zoom);
                Na__VegShell__BeforeChange('');
                plop.Vegetation__Plop__SizeMm = saved;
                Na__VegShell__MarkChanged();
                await Na__VegRun__SyncPlants();
                Na__VegCards__DrawList();
            });
            wrap.appendChild(input);
            fields.push(input);
            sizes.appendChild(wrap);
        });
        if (own) {
            const reset = Na__VegShell__Button('Reset Size', '', async () => {
                Na__VegShell__BeforeChange('');
                plop.Vegetation__Plop__SizeMm = own.slice();
                delete plop.Vegetation__Plop__Scale;
                Na__VegShell__MarkChanged();
                await Na__VegRun__SyncPlants();
                Na__VegCards__DrawList();
            }, 'Back to its asset\'s own size, at a scale of 1');
            reset.style.alignSelf = 'flex-end';
            sizes.appendChild(reset);
        }
        holder.appendChild(sizes);
        showSize();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Scale for All of a Stroke's Plants
    // ------------------------------------------------------------
    // By the ratio from where they stand, so a plant that differed still differs. The slider
    // shows the first plant's scale, so a stroke set to 0.50 says so when it is opened again.
    // ------------------------------------------------------------
    function Na__VegCards__AppendStrokeScale(holder) {
        const plants = Na__VegCards__SelectedPlants();
        if (plants.length === 0) return;
        let current = plants[0].Vegetation__Plop__Scale > 0 ? plants[0].Vegetation__Plop__Scale : 1;
        const scale = Na__VegShell__PlantScaleSlider({
            label   : 'Scale of all its plants',
            value   : current,
            onInput : (value) => {
                const ratio = value / current;
                current = value;
                Na__VegShell__BeforeChange('stroke-scale');
                plants.forEach((plop) => {
                    const was = plop.Vegetation__Plop__Scale > 0 ? plop.Vegetation__Plop__Scale : 1;
                    Na__VegCards__WriteScale(plop, Math.round(was * ratio * 1000) / 1000);
                });
                Na__VegShell__MarkChanged();
                Na__VegTools__Repaint();
                Na__VegRun__SyncPlants();
            },
            onChange : () => { Na__VegCards__DrawList(); }
        });
        scale.row.style.marginTop = '8px';
        holder.appendChild(scale.row);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Path's Plant Scale, as in the Linear Tool
    // ------------------------------------------------------------
    function Na__VegCards__AppendPathScale(holder, path) {
        const scale = Na__VegShell__PlantScaleSlider({
            value   : path.Vegetation__Path__PlantScale,
            title   : 'The whole plant: 0.50 is half the size in every way. Its spacing follows, so the bed stays as full.',
            onInput : (value) => {
                Na__VegShell__BeforeChange('plant-scale');
                Na__VegPath__SetPlantScale(path, value);
                Na__VegShell__MarkChanged();
                Na__VegTools__Repaint();
                Na__VegRun__SyncPlants();
            },
            onChange : () => { Na__VegCards__DrawList(); }
        });
        scale.row.style.marginTop = '8px';
        holder.appendChild(scale.row);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Name and Actions of What Is Selected
    // ------------------------------------------------------------
    // Headed by its name, as a figure is in Entourage's panel. The saved record is no longer
    // shown (Adam, 11-Nov-2026: "remove the section showing the code thats no longer needed").
    // ------------------------------------------------------------
    function Na__VegCards__AppendDetail(holder) {
        const state = Na__VegCards__State;
        const selected = state.selected;
        if (!selected) return;
        const sceneData = Na__VegRun__GetSceneData();
        const heading = (title) => holder.appendChild(Na__VegShell__El('div', 'na-veg-panel__section', title));
        const actions = Na__VegShell__El('div', 'na-veg-row');
        actions.style.marginTop = '8px';
        actions.appendChild(Na__VegShell__Button('Focus', '', Na__VegCards__FocusSelected, 'Bring it to the middle of the view'));

        if (selected.kind === 'plop') {
            const plop = Na__VegCards__SelectedPlop();
            if (!plop) return;
            heading(Na__VegCards__AssetName(plop.Vegetation__Plop__AssetId));
            actions.appendChild(Na__VegShell__Button('New Seed', '', async () => {
                Na__VegShell__BeforeChange('');
                plop.Vegetation__Plop__Seed = Math.floor(Math.random() * Na__VegCards__SEED_RANGE);
                Na__VegShell__MarkChanged();
                await Na__VegRun__SyncPlants();
                Na__VegCards__DrawList();
            }, 'The same rules, a different bush'));
            actions.appendChild(Na__VegShell__Button('Move', '', () => {
                state.armedId = null;
                state.moving  = true;
                Na__VegCards__TakeClicks();
                Na__VegCards__SetCursor();
                Na__VegCards__WriteHint();
            }, 'Then click the model where it should go'));
            actions.appendChild(Na__VegShell__Button('Remove', 'na-veg-btn--danger', Na__VegCards__RemoveSelected));
            holder.appendChild(actions);

            const turn = Na__VegShell__Slider({
                label   : 'Turn',
                min     : -180,
                max     : 180,
                step    : 1,
                value   : plop.Vegetation__Plop__YawDeg || 0,
                format  : (value) => Math.round(value) + ' deg',
                onInput : () => { Na__VegTools__Repaint(); },
                onChange: async (value) => {
                    Na__VegShell__BeforeChange('');
                    plop.Vegetation__Plop__YawDeg = value;
                    Na__VegShell__MarkChanged();
                    await Na__VegRun__SyncPlants();
                    Na__VegCards__DrawList();
                }
            });
            turn.row.style.marginTop = '8px';
            holder.appendChild(turn.row);
            Na__VegCards__AppendPlantSize(holder, plop);
        } else if (selected.kind === 'stroke') {
            const patch = Na__VegData__FindPatch(sceneData, selected.uid);
            const title = selected.uid === Na__VegCards__TEST_ROW ? 'Test row' : (patch ? Na__VegPatch__DisplayName(patch, selected.uid) : 'Stroke ' + selected.uid);
            heading(title);
            if (selected.uid !== Na__VegCards__TEST_ROW) {
                actions.appendChild(Na__VegShell__Button('Edit', '', async () => {
                    const tool = await import('../20__System__Tools/Na__Vegetation__BushTool__.js');
                    await tool.Na__VegBushTool__OpenOn(state.context, selected.uid);
                }, 'Edit this painted area and its planting rules in the Brush Tool'));
            }
            actions.appendChild(Na__VegShell__Button('Remove', 'na-veg-btn--danger', Na__VegCards__RemoveSelected));
            holder.appendChild(actions);
            Na__VegCards__AppendStrokeScale(holder);
        } else {
            const path = Na__VegData__FindPath(sceneData, selected.uid);
            if (!path) return;
            heading(path.Vegetation__Path__Name || 'Path ' + selected.uid);
            actions.appendChild(Na__VegShell__Button('Edit', '', async () => {
                const tool = await import('../20__System__Tools/Na__Vegetation__LinearTool__.js');
                await tool.Na__VegLinear__OpenOn(state.context, selected.uid);
            }, 'In the Line Tool'));
            actions.appendChild(Na__VegShell__Button('Remove', 'na-veg-btn--danger', Na__VegCards__RemoveSelected));
            holder.appendChild(actions);
            Na__VegCards__AppendPathScale(holder, path);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Update to Latest, for an Asset the Library Has Since Improved
    // ------------------------------------------------------------
    function Na__VegCards__AppendPinned(holder) {
        const state = Na__VegCards__State;
        const sceneData = Na__VegRun__GetSceneData();
        const pinned = sceneData.Vegetation__SceneData__Assets;
        const ids = Object.keys(pinned);
        if (ids.length === 0) return;
        holder.appendChild(Na__VegShell__El('div', 'na-veg-panel__section', 'This project\'s copies of its assets'));
        ids.forEach((assetId) => {
            const row = Na__VegShell__El('div', 'na-veg-row na-veg-row--between');
            const mine = pinned[assetId].Asset__Meta ? pinned[assetId].Asset__Meta.Meta__Version : '?';
            const catalogueRow = state.catalogue.find((candidate) => candidate.Asset__Id === assetId);
            row.appendChild(Na__VegShell__El('span', '', Na__VegCards__AssetName(assetId) + ' ' + mine));
            if (Na__VegData__Work().isAdmin && catalogueRow && catalogueRow.Asset__Version !== mine) {
                row.appendChild(Na__VegShell__Button('Update to ' + catalogueRow.Asset__Version, '', async () => {
                    Na__VegShell__BeforeChange('');
                    delete pinned[assetId];
                    await Na__VegLib__PinAsset(sceneData, assetId);
                    Na__VegShell__MarkChanged();
                    await Na__VegRun__RefreshAsset(assetId);
                    Na__VegCards__DrawList();
                }, 'Its plants draw again from the library\'s newer rules'));
            }
            holder.appendChild(row);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw What the Current Tab Shows, and Refresh Footer Tally & Tab Badges
    // ------------------------------------------------------------
    function Na__VegCards__DrawList() {
        const state = Na__VegCards__State;
        if (state.tab === 'place')   Na__VegCards__DrawPlace();
        if (state.tab === 'project') Na__VegCards__DrawProject();
        if (state.tab === 'changes') Na__VegCards__DrawChanges();
        Na__VegCards__PaintCounts();
        Na__VegCards__PaintMixBadges();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Update Project Tab Count Badge, Change Log Badge and Footer Tally
    // ------------------------------------------------------------
    function Na__VegCards__PaintCounts() {
        const state = Na__VegCards__State;
        const hub   = state.hub;
        const sceneData = Na__VegRun__GetSceneData();
        if (sceneData) {
            const paths   = sceneData.Vegetation__SceneData__Paths || [];
            const patches = sceneData.Vegetation__SceneData__Patches || [];
            const plops   = sceneData.Vegetation__SceneData__Plops || [];
            const singles = plops.filter((plop) => !plop.Vegetation__Plop__StrokeUid);
            const totalItems = paths.length + patches.length + singles.length;
            if (hub) hub.setCount('project', totalItems);

            if (state.panel && state.panel.setFootInfo) {
                const bits = [];
                if (paths.length > 0)   bits.push(paths.length + (paths.length === 1 ? ' path' : ' paths'));
                if (patches.length > 0) bits.push(patches.length + (patches.length === 1 ? ' patch' : ' patches'));
                if (plops.length > 0)   bits.push(plops.length + (plops.length === 1 ? ' plant' : ' plants'));
                state.panel.setFootInfo(bits.length > 0 ? bits.join(' · ') : 'No plants placed yet');
            }
        }
        Na__VegCards__PaintCount();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | In This Project (Grouped Cards)
    // ------------------------------------------------------------
    function Na__VegCards__DrawProject() {
        const state = Na__VegCards__State;
        const holder = state.listEl;
        if (!holder) return;
        const sceneData = Na__VegRun__GetSceneData();
        holder.textContent = '';

        const paths   = sceneData.Vegetation__SceneData__Paths;
        const patches = sceneData.Vegetation__SceneData__Patches || [];
        const plops   = sceneData.Vegetation__SceneData__Plops;
        const work    = Na__VegData__Work();
        const myCode  = work.me ? work.me.code : '';
        const whoDid  = (key) => Na__SceneChanges__WhoDid(work.summary, key, myCode);

        const listCard = Na__VegShell__El('div', 'na-scene-card-group');
        listCard.appendChild(Na__VegShell__El('div', 'na-scene-card-group__title', 'Placed Vegetation'));
        if (paths.length === 0 && patches.length === 0 && plops.length === 0) {
            listCard.appendChild(Na__VegShell__El('p', 'na-veg-panel__hint', 'Nothing planted yet. Pick a plant from the Browser on the left, or use Line Tool or Brush Tool above.'));
        } else {
            const mine = Na__VegShell__El('label', 'na-scene-mine');
            const tick = Na__VegShell__El('input', 'na-veg-tick__input');
            tick.type = 'checkbox';
            tick.id = 'naVegetationOnlyMine';
            tick.checked = state.onlyMine;
            tick.addEventListener('change', () => {
                state.onlyMine = tick.checked;
                Na__VegCards__DrawProject();
            });
            mine.appendChild(tick);
            mine.appendChild(Na__VegShell__El('span', '', 'Only mine'));
            listCard.appendChild(mine);
        }

        const pathRows = paths.filter((path) => !state.onlyMine || whoDid('path:' + path.Vegetation__Path__Uid).mine);
        if (pathRows.length > 0) {
            listCard.appendChild(Na__VegShell__El('div', 'na-veg-panel__section', 'Paths'));
            pathRows.forEach((path) => {
                const count = Na__VegRun__PathPlants(path).length;
                listCard.appendChild(Na__VegCards__Row('path', path.Vegetation__Path__Uid, path.Vegetation__Path__Name || path.Vegetation__Path__Uid, count + (count === 1 ? ' plant' : ' plants'), whoDid('path:' + path.Vegetation__Path__Uid)));
            });
        }

        const strokes = new Map();
        const singles = [];
        patches.forEach((patch) => {
            const uid = patch.Vegetation__Patch__Uid;
            const who = whoDid('patch:' + uid);
            if (state.onlyMine && !who.mine) return;
            strokes.set(uid, { count : 0, who, patch });
        });
        plops.forEach((plop) => {
            const who = whoDid('plop:' + plop.Vegetation__Plop__Uid);
            const uid = plop.Vegetation__Plop__StrokeUid;
            if (uid) {
                const patch = Na__VegData__FindPatch(sceneData, uid);
                if (state.onlyMine && !who.mine && (!patch || !whoDid('patch:' + uid).mine)) return;
                const stroke = strokes.get(uid) || { count : 0, who : patch ? whoDid('patch:' + uid) : who, patch };   // <-- Brushed together: the patch or first plant stands for it
                stroke.count++;
                stroke.who = { name : stroke.who.name || who.name, mine : stroke.who.mine || who.mine, waiting : stroke.who.waiting || who.waiting };
                strokes.set(uid, stroke);
            } else {
                if (state.onlyMine && !who.mine) return;
                singles.push({ plop, who });
            }
        });
        if (strokes.size > 0) {
            const overlayCfg = Na__VegShell__Config() ? Na__VegShell__Config().Vegetation__BrushOverlay__Config : null;
            listCard.appendChild(Na__VegShell__El('div', 'na-veg-panel__section', 'Painted patches'));
            strokes.forEach((stroke, uid) => {
                const label = uid === Na__VegCards__TEST_ROW ? 'Test row' : (stroke.patch ? Na__VegPatch__DisplayName(stroke.patch, uid) : 'Stroke ' + uid);
                const swatch = uid === Na__VegCards__TEST_ROW ? '' : Na__VegPatch__ShadeOf(stroke.patch || uid, overlayCfg).Shade__Fill;
                listCard.appendChild(Na__VegCards__Row('stroke', uid, label, stroke.count + (stroke.count === 1 ? ' plant' : ' plants'), stroke.who, swatch));
            });
        }
        if (singles.length > 0) {
            listCard.appendChild(Na__VegShell__El('div', 'na-veg-panel__section', 'Single plants'));
            singles.forEach(({ plop, who }) => {
                listCard.appendChild(Na__VegCards__Row('plop', plop.Vegetation__Plop__Uid, Na__VegCards__AssetName(plop.Vegetation__Plop__AssetId), plop.Vegetation__Plop__Uid, who));
            });
        }
        holder.appendChild(listCard);

        if (state.selected) {
            const detailCard = Na__VegShell__El('div', 'na-scene-card-group');
            Na__VegCards__AppendDetail(detailCard);
            if (detailCard.childNodes.length > 0) holder.appendChild(detailCard);
        }

        const pinnedCard = Na__VegShell__El('div', 'na-scene-card-group');
        Na__VegCards__AppendPinned(pinnedCard);
        if (pinnedCard.childNodes.length > 0) holder.appendChild(pinnedCard);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Right Pane: Single Plant Placement & 3D Display Settings
    // ------------------------------------------------------------
    function Na__VegCards__DrawPlace() {
        const state  = Na__VegCards__State;
        const holder = state.listEl;
        if (!holder) return;
        holder.textContent = '';

        // CARD 1 | Single Plant Placement
        const placeCard = Na__VegShell__El('div', 'na-scene-card-group');
        placeCard.appendChild(Na__VegShell__El('div', 'na-scene-card-group__title', 'Single Plant Placement'));

        if (state.armedId) {
            const row    = state.catalogue.find((candidate) => candidate.Asset__Id === state.armedId);
            const recipe = state.recipes.get(state.armedId) || Na__VegRun__RecipeFor(state.armedId);
            const preview = Na__VegShell__El('div', 'na-veg-armed-preview');
            const canvas  = Na__VegShell__El('canvas', 'na-veg-armed-preview__canvas');
            preview.appendChild(canvas);
            if (recipe) {
                Na__VegCards__DrawPicture(canvas, recipe, Na__VegCards__PREVIEW_SIZE);
            } else if (row) {
                Na__VegCards__LoadRecipe(row).then((loaded) => {
                    if (loaded && canvas.isConnected) Na__VegCards__DrawPicture(canvas, loaded, Na__VegCards__PREVIEW_SIZE);
                }).catch(() => {});
            }

            const info = Na__VegShell__El('div', 'na-veg-armed-preview__info');
            info.appendChild(Na__VegShell__El('div', 'na-veg-armed-preview__name', row ? row.Asset__Name : state.armedId));
            if (row) {
                info.appendChild(Na__VegShell__El('div', 'na-veg-armed-preview__meta', row.Asset__Id + ' · ' + row.Asset__WidthMm + ' × ' + row.Asset__HeightMm + ' mm'));
            }
            const actions = Na__VegShell__El('div', 'na-veg-armed-preview__actions');
            actions.appendChild(Na__VegShell__Button('Stop Placing', 'na-veg-btn--strong', () => Na__VegCards__StopPlacing(), 'Escape'));
            actions.appendChild(Na__VegShell__Button('Draw Path', '', async () => {
                const paletteUid = await Na__VegPalUi__OnlyThis(state.armedId, row ? row.Asset__Name : state.armedId);
                const tool = await import('../20__System__Tools/Na__Vegetation__LinearTool__.js');
                await tool.Na__VegLinear__DrawWith(state.context, paletteUid);
            }, 'Draw a path of only this plant in Line Tool'));
            actions.appendChild(Na__VegShell__Button('+ Mix', '', () => {
                Na__VegPalUi__AddAsset(state.armedId, row ? row.Asset__Name : state.armedId);
            }, 'Add to the active palette'));
            info.appendChild(actions);
            preview.appendChild(info);
            placeCard.appendChild(preview);
        } else {
            placeCard.appendChild(Na__VegShell__El('p', 'na-veg-panel__hint', 'Click any plant card in the Asset Browser on the left to drop single plants on the model, or switch to Line Tool or Brush Tool above.'));
        }

        placeCard.appendChild(Na__VegShell__PlantScaleSlider({
            value   : Na__VegCards__PlaceBlock().Vegetation__Place__PlantScale,
            title   : 'The next plant dropped from a card: 0.50 is half the size in every way. Its proxy shows under the pointer.',
            onInput : (value) => {
                Na__VegShell__BeforeChange('place-plant-scale');
                Na__VegCards__PlaceBlock().Vegetation__Place__PlantScale = value;
                Na__VegShell__MarkChanged();
                Na__VegTools__Repaint();
            }
        }).row);

        state.hintEl = Na__VegShell__El('p', 'na-veg-panel__hint na-veg-panel__hint--strong');
        placeCard.appendChild(state.hintEl);
        Na__VegCards__WriteHint();
        holder.appendChild(placeCard);

        // CARD 2 | 3D View & Card Display
        const viewCard = Na__VegShell__El('div', 'na-scene-card-group');
        viewCard.appendChild(Na__VegShell__El('div', 'na-scene-card-group__title', '3D View Display'));

        const model = Na__VegShell__El('div', 'na-veg-row na-veg-row--between');
        model.appendChild(Na__VegShell__El('span', 'na-veg-panel__hint', 'Model'));
        model.lastChild.style.margin = '0';
        model.appendChild(Na__VegShell__Choice([['rendered', 'Rendered'], ['proxy', 'Proxy'], ['both', 'Both']], Na__VegRun__GetMode(), (value) => {
            Na__VegRun__SetMode(value);
        }).row);
        viewCard.appendChild(model);

        const cardsRow = Na__VegShell__El('div', 'na-veg-row na-veg-row--between');
        cardsRow.style.marginBottom = '0';
        cardsRow.appendChild(Na__VegShell__El('span', 'na-veg-panel__hint', 'Card previews'));
        cardsRow.lastChild.style.margin = '0';
        const picChoice = Na__VegShell__Choice([['rendered', 'Rendered'], ['proxy', 'Proxy']], state.pictures, (value) => {
            Na__VegCards__SetPictures(value);
        });
        cardsRow.appendChild(picChoice.row);
        viewCard.appendChild(cardsRow);
        holder.appendChild(viewCard);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Left Pane: Persistent Asset Browser Toolbar & Multi-Column Grid
    // ------------------------------------------------------------
    function Na__VegCards__DrawBrowser() {
        const state = Na__VegCards__State;
        const hub   = state.hub;
        if (!hub) return;

        // PANE HEADER ACTIONS | Rendered | Proxy toggle always in reach
        hub.browserHeadActions.textContent = '';
        state.pictureSyncs.clear();
        const headerChoice = Na__VegShell__Choice([['rendered', 'Rendered'], ['proxy', 'Proxy']], state.pictures, (value) => {
            Na__VegCards__SetPictures(value);
        });
        state.pictureSyncs.add((mode) => headerChoice.setValue(mode));
        hub.browserHeadActions.appendChild(headerChoice.row);

        // STICKY TOOLBAR | Search, Filter button, (i), Category pills, Keyword chips
        const bar = hub.browserBar;
        bar.textContent = '';

        const finding = Na__VegShell__El('div', 'na-veg-row na-scene-info-row');
        finding.style.marginBottom = '0';
        const search = Na__VegShell__El('input', 'na-veg-field');
        search.type = 'search';
        search.placeholder = 'Search plants...';
        search.value = state.search;
        search.style.flex = '1 1 auto';
        search.style.width = 'auto';
        search.addEventListener('input', () => {
            state.search = search.value;
            Na__VegCards__DrawMatches(state.matchesEl);
        });
        finding.appendChild(search);

        const funnel = Na__VegShell__Button(
            state.chips.size > 0 ? 'Filter (' + state.chips.size + ')' : 'Filter',
            state.chipsOpen || state.chips.size > 0 ? 'na-veg-btn--strong' : '',
            () => {
                state.chipsOpen = !state.chipsOpen;
                Na__VegCards__DrawBrowser();
            },
            'Filter by keyword'
        );
        finding.appendChild(funnel);
        finding.appendChild(Na__SceneInfo__Tip('Click a plant card, then click the model to place one. + Mix adds it to the active Line or Brush palette. Draw Path starts a path of only that plant.', 'How to place plants'));
        bar.appendChild(finding);

        // CATEGORY QUICK-FILTER PILLS | Bedding Plants, Small Shrubs, Medium Shrubs first; Trees last
        const cfgCats    = Na__VegCards__CategoryOrder();
        const categoryOf = Na__VegCards__CategoryOf;
        const foundCats  = new Set();
        state.catalogue.forEach((row) => {
            if (row.Asset__Status === 'Retired') return;
            const cat = categoryOf(row);
            if (cat) foundCats.add(cat);
        });
        const categories = [];
        cfgCats.forEach((cat) => { if (foundCats.has(cat)) categories.push(cat); });
        Array.from(foundCats).sort().forEach((cat) => { if (!categories.includes(cat)) categories.push(cat); });
        if (categories.length > 1) {
            const pills = Na__VegShell__El('div', 'na-veg-cat-pills');
            [Na__VegCards__ALL_CATEGORY].concat(categories).forEach((cat) => {
                const pill = Na__VegShell__El('button', 'na-veg-cat-pill' + (state.category === cat ? ' na-veg-cat-pill--on' : ''), cat);
                pill.type = 'button';
                pill.addEventListener('click', () => {
                    state.category = cat;
                    Na__VegCards__DrawBrowser();
                });
                pills.appendChild(pill);
            });
            bar.appendChild(pills);
        }

        if (state.chipsOpen) {
            const chips = Na__VegShell__El('div', 'na-veg-chips');
            chips.style.marginTop = '6px';
            chips.style.marginBottom = '2px';
            const words = new Set();
            state.catalogue.forEach((row) => (row.Asset__Keywords || []).forEach((word) => words.add(word)));
            Array.from(words).sort().forEach((word) => {
                const chip = Na__VegShell__El('button', 'na-veg-chip' + (state.chips.has(word) ? ' na-veg-chip--on' : ''), word);
                chip.type = 'button';
                chip.addEventListener('click', () => {
                    if (state.chips.has(word)) state.chips.delete(word); else state.chips.add(word);
                    Na__VegCards__DrawBrowser();
                });
                chips.appendChild(chip);
            });
            bar.appendChild(chips);
        }

        // SCROLLABLE GRID BODY
        const body = hub.browserBody;
        body.textContent = '';
        const matches = Na__VegShell__El('div', 'na-veg-card-grid');
        state.matchesEl = matches;
        body.appendChild(matches);
        return Na__VegCards__DrawMatches(matches);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Multi-Column Cards Left by Search, Category and Chips
    // ------------------------------------------------------------
    // Loads and renders the first 10 visible assets immediately in parallel,
    // then continues building out the remaining assets progressively in the
    // background through Na__SceneAssets__ProgressiveFeed__.js.
    // ------------------------------------------------------------
    function Na__VegCards__DrawMatches(holder) {
        const state = Na__VegCards__State;
        state.feed.cancel();
        state.repaintFeed.cancel();
        if (!holder) return null;
        holder.textContent = '';
        state.cardEls.clear();
        const cfgCats    = Na__VegCards__CategoryOrder();
        const categoryOf = Na__VegCards__CategoryOf;
        const catRank    = (cat) => {
            const idx = cfgCats.indexOf(cat);
            return idx >= 0 ? idx : 999;
        };

        const needle = state.search.trim().toLowerCase();
        const activeRows = state.catalogue.filter((row) => row.Asset__Status !== 'Retired');
        const rows = activeRows.filter((row) => {
            const cat = categoryOf(row);
            if (state.category !== Na__VegCards__ALL_CATEGORY && cat !== state.category) return false;
            const words = (row.Asset__Keywords || []);
            for (const chip of state.chips) {
                if (!words.includes(chip)) return false;
            }
            if (!needle) return true;
            return (row.Asset__Name + ' ' + row.Asset__Id + ' ' + cat + ' ' + (row.Asset__TypeLabel || '') + ' ' + words.join(' ')).toLowerCase().includes(needle);
        });

        // Sort into contiguous category sections: Bedding Plants, Small Shrubs, Medium Shrubs first; Trees last
        rows.sort((a, b) => {
            const ca = categoryOf(a), cb = categoryOf(b);
            const ra = catRank(ca), rb = catRank(cb);
            if (ra !== rb) return ra - rb;
            if (ca !== cb) return ca.localeCompare(cb);
            return String(a.Asset__Id || '').localeCompare(String(b.Asset__Id || ''));
        });

        const finalCountLabel = rows.length === activeRows.length
            ? ''
            : rows.length + ' of ' + activeRows.length;
        if (state.hub) state.hub.setBrowserTabCount('assets', activeRows.length);

        if (rows.length === 0) {
            if (state.hub) state.hub.setBrowserCount(finalCountLabel);
            const empty = Na__VegShell__El('p', 'na-veg-panel__hint', 'No plants match your search or filters.');
            empty.style.gridColumn = '1 / -1';
            holder.appendChild(empty);
            return null;
        }

        // GROUP COUNTS PER SECTION HEADING
        const groupCounts = new Map();
        rows.forEach((row) => {
            const heading = categoryOf(row);
            groupCounts.set(heading, (groupCounts.get(heading) || 0) + 1);
        });

        const ownerWin = (holder.ownerDocument && holder.ownerDocument.defaultView) || window;
        const dpr      = Math.min(ownerWin.devicePixelRatio || 1, 2);
        const inMix    = Na__VegCards__ActivePaletteIds();
        let lastHeading = '';

        return state.feed.start({
            items       : rows,
            ownerWindow : ownerWin,
            prepareItem : async (row) => {
                const recipe      = await Na__VegCards__LoadRecipe(row);
                const version     = (recipe && recipe.Asset__Meta && recipe.Asset__Meta.Meta__Version) || row.Asset__Version || '0';
                const thumbKey    = Na__VegCards__ThumbKey(row.Asset__Id, version, null, dpr);
                const cachedThumb = await Na__SceneCache__LoadThumb(thumbKey);
                return { recipe, cachedThumb };
            },
            mountItem : (row, prepared) => {
                if (!holder.isConnected) return;
                const heading = categoryOf(row);
                if (heading !== lastHeading) {
                    const head = Na__VegShell__El('div', 'na-veg-card-grid__heading');
                    head.appendChild(Na__VegShell__El('span', '', heading));
                    head.appendChild(Na__VegShell__El('span', 'na-veg-card-grid__count', String(groupCounts.get(heading))));
                    holder.appendChild(head);
                    lastHeading = heading;
                }
                const recipe = (prepared && prepared.recipe) || state.recipes.get(row.Asset__Id) || null;
                const armed  = state.armedId === row.Asset__Id;
                const card   = Na__VegShell__El('div', 'na-veg-card na-veg-card--grid' + (armed ? ' na-veg-card--armed' : ''));
                card.setAttribute('role', 'button');
                card.tabIndex = 0;
                card.dataset.assetId = row.Asset__Id;
                if (recipe && recipe.Asset__Description) card.title = recipe.Asset__Description;

                const badge = Na__VegShell__El('span', 'na-veg-card__badge', 'Placing');
                badge.hidden = !armed;
                card.appendChild(badge);

                const canvas = Na__VegShell__El('canvas', 'na-veg-card__picture');
                card.appendChild(canvas);
                card.appendChild(Na__VegShell__El('div', 'na-veg-card__name', row.Asset__Name));
                card.appendChild(Na__VegShell__El('div', 'na-veg-card__meta', row.Asset__WidthMm + ' × ' + row.Asset__HeightMm + ' mm · ' + row.Asset__Id));
                card.addEventListener('click', () => Na__VegCards__ArmCard(row.Asset__Id));

                // CLEAN BOTTOM ACTION BAR | Never covers the plant drawing
                const actions = Na__VegShell__El('div', 'na-veg-card__actions');
                const has = inMix.has(row.Asset__Id);
                const add = Na__VegShell__El('button', 'na-veg-card__action' + (has ? ' na-veg-card__action--in-mix' : ''), has ? 'In Mix' : '+ Mix');
                add.type = 'button';
                add.title = has ? 'Already in the active palette' : 'Add to the active palette used by Line Tool and Brush Tool';
                add.addEventListener('click', (event) => {
                    event.stopPropagation();
                    Na__VegPalUi__AddAsset(row.Asset__Id, row.Asset__Name);
                });
                actions.appendChild(add);

                const draw = Na__VegShell__El('button', 'na-veg-card__action', 'Draw Path');
                draw.type = 'button';
                draw.title = 'Draw a path of only this plant with the Line Tool: how a hedge is made';
                draw.addEventListener('click', async (event) => {
                    event.stopPropagation();
                    const paletteUid = await Na__VegPalUi__OnlyThis(row.Asset__Id, row.Asset__Name);
                    const tool = await import('../20__System__Tools/Na__Vegetation__LinearTool__.js');
                    await tool.Na__VegLinear__DrawWith(state.context, paletteUid);
                });
                actions.appendChild(draw);
                card.appendChild(actions);

                state.cardEls.set(row.Asset__Id, { card, canvas, badge, addBtn : add, row });
                holder.appendChild(card);
                if (recipe) Na__VegCards__DrawPicture(canvas, recipe, null, prepared ? prepared.cachedThumb : null);
            },
            onProgress : (built, total, phase) => {
                if (!state.hub) return;
                if (phase === 'done') {
                    state.hub.setBrowserCount(finalCountLabel);
                } else {
                    state.hub.setBrowserCount(built + ' / ' + total + ' plants');
                }
            }
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Activate a Palette Chosen From the Visual Palette Browser
    // ------------------------------------------------------------
    async function Na__VegCards__OnSelectPalette(entry, targetTool) {
        const state = Na__VegCards__State;
        if (!entry) return;
        let uid       = entry.uid || '';
        let layout    = null;
        let copiedNow = false;

        const sceneData = Na__VegRun__GetSceneData();
        const existing  = entry.standard
            ? (sceneData.Vegetation__SceneData__Palettes || []).find((row) => row && row.Vegetation__Palette__StandardId === entry.standard.Palette__Id)
            : (uid ? Na__VegData__FindPalette(sceneData, uid) : null);

        if (entry.standard && !existing) {
            uid       = await Na__VegPalUi__TakeStandard(entry.standard);
            layout    = Na__VegPalUi__LayoutOf(entry.standard);
            copiedNow = true;
            const created = Na__VegData__FindPalette(sceneData, uid);
            entry.uid            = uid;
            entry.projectPalette = created || null;
            entry.isInProject    = Boolean(created);
        } else {
            if (existing) {
                uid                  = existing.Vegetation__Palette__Uid;
                entry.uid            = uid;
                entry.projectPalette = existing;
                entry.isInProject    = true;
                for (const item of (existing.Vegetation__Palette__Items || [])) {
                    await Na__VegRun__EnsureRecipe(item.Vegetation__PaletteItem__AssetId);
                }
            }
            if (entry.standard) layout = Na__VegPalUi__LayoutOf(entry.standard);
        }
        if (!uid) return;

        const target = (targetTool === 'line' || targetTool === 'brush')
            ? targetTool
            : (state.tab === 'line' ? 'line' : 'brush');

        if (target === 'line') {
            const tool = await import('../20__System__Tools/Na__Vegetation__LinearTool__.js');
            await tool.Na__VegLinear__UsePalette(uid, layout);
        } else {
            const tool = await import('../20__System__Tools/Na__Vegetation__BushTool__.js');
            await tool.Na__VegBushTool__UsePalette(uid, layout);
        }

        if (state.tab !== target) {
            await Na__VegCards__ShowTab(target);
        }

        if (copiedNow && entry.standard) {
            Na__VegShell__Toast(
                entry.standard.Palette__Name + ' (' + entry.category + ') loaded at scale '
                + Number(entry.standard.Palette__PlantScale).toFixed(2) + ', '
                + Math.round(entry.standard.Palette__SpacingMm) + ' mm spacing'
                + Na__VegPalUi__BrushWords(entry.standard) + '.',
                false
            );
        } else {
            Na__VegShell__Toast(
                entry.name + ' active in ' + (target === 'line' ? 'Line Tool' : 'Brush Tool') + '.',
                false
            );
        }

        Na__VegCards__PaintMixBadges();
        Na__VegPalBrowser__PaintActive();
        if (state.hub) state.hub.showConfigInNarrow();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Switch Left Pane Between Asset Browser and Palette Browser
    // ------------------------------------------------------------
    function Na__VegCards__DrawLeftPane(browserKey) {
        const state = Na__VegCards__State;
        const hub   = state.hub;
        if (!hub) return null;
        if (browserKey === 'palettes') {
            state.feed.cancel();
            state.repaintFeed.cancel();
            state.cardEls.clear();
            state.matchesEl = null;
            return Na__VegPalBrowser__Render({
                hub             : hub,
                catalogue       : state.catalogue,
                activeToolTab   : () => state.tab,
                onSelectPalette : Na__VegCards__OnSelectPalette
            });
        }
        Na__VegPalBrowser__Cancel(false);
        return Na__VegCards__DrawBrowser();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Panel
// -----------------------------------------------------------------------------

    // SUB FUNCTION | The Changes Tab
    // ------------------------------------------------------------
    function Na__VegCards__DrawChanges() {
        const state = Na__VegCards__State;
        if (!state.listEl) return;
        const work = Na__VegData__Work();
        Na__SceneChanges__Draw(state.listEl, {
            system    : Na__VegData__SYSTEM,
            summary   : work.summary,
            isAdmin   : work.isAdmin,
            nameOf    : (what) => (what ? Na__VegCards__AssetName(what) : ''),
            saveFirst : async () => (Na__VegData__IsDirty() ? Na__VegShell__Save() : true),
            onAnswer  : async (answer) => {
                state.selected = null;
                await Na__VegData__TakeAnswer(answer);
                await Na__VegShell__AfterReplaced();
            },
            onItem    : (item) => {
                state.selected = { kind : item.Kind === 'path' ? 'path' : item.Kind === 'patch' ? 'stroke' : 'plop', uid : item.Uid };
                Na__VegTools__Repaint();
            },
            toast     : Na__VegShell__Toast,
            redraw    : Na__VegCards__DrawChanges
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Changes Row Says How Many Are Waiting
    // ------------------------------------------------------------
    // An admin's count is everyone's. Anyone else's is their own.
    // ------------------------------------------------------------
    function Na__VegCards__PaintCount() {
        const hub = Na__VegCards__State.hub;
        if (!hub) return;
        const work = Na__VegData__Work();
        hub.setCount('changes', Na__SceneChanges__CountWaiting(work.summary, work.isAdmin ? '' : (work.me && work.me.code)));
    }
    // ------------------------------------------------------------


    // HANDLER | Who Did What Has Changed
    // ------------------------------------------------------------
    function Na__VegCards__OnWorkChanged() {
        Na__VegCards__PaintCount();
        if (Na__VegCards__State.listEl) Na__VegCards__DrawList();
    }
    // ------------------------------------------------------------


    // FUNCTION | Open a Section, Folding the One That Was Open
    // ------------------------------------------------------------
    // 'assets', 'line', 'brush', 'project' or 'changes'. Resolves once it is drawn.
    // ------------------------------------------------------------
    function Na__VegCards__ShowTab(tab) {
        const hub = Na__VegCards__State.hub;
        return hub ? hub.open(tab) : Promise.resolve();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Section That Is a List: It Draws into Its Body While Open
    // ------------------------------------------------------------
    function Na__VegCards__ListSection(key, draw) {
        return (body) => {
            const state = Na__VegCards__State;
            state.tab    = key;
            state.listEl = body;
            draw();
            Na__VegTools__Repaint();
            return () => {
                if (state.listEl !== body) return;                             // <-- A section opened since owns the list now
                state.listEl = null;
                state.hintEl = null;
            };
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Section That Is a Tool: Armed on the Model While Open
    // ------------------------------------------------------------
    // The tool draws its own rows into the body, and hands back how to stop.
    // ------------------------------------------------------------
    function Na__VegCards__ToolSection(key, load) {
        return async (body, controls) => {
            const state = Na__VegCards__State;
            state.tab = key;
            const mount = await load();
            return mount(state.context, body, controls);
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Mount the Visual Settings Tab (Shadows + Linework)
    // ------------------------------------------------------------
    function Na__VegCards__VisualSection() {
        return async (body) => {
            const state = Na__VegCards__State;
            state.tab = 'visual';
            if (state.armedId || state.moving) Na__VegCards__StopPlacing();
            const panel = await import('./Na__Vegetation__LineworkPanel__.js');
            return panel.Na__VegLine__Mount(state.context, body);
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Right Pane's Configuration Tabs, in Order
    // ------------------------------------------------------------
    function Na__VegCards__Sections() {
        const state = Na__VegCards__State;
        return [
            {
                key   : 'place',
                label : 'Place',
                icon  : 'Vegetation',
                title : 'Single plant placement scale and 3D display options',
                mount : (body) => {
                    const stop = Na__VegCards__ListSection('place', Na__VegCards__DrawPlace)(body);
                    return () => {
                        if (state.armedId) Na__VegCards__StopPlacing();
                        stop();
                    };
                }
            },
            {
                key   : 'line',
                label : 'Line Tool',
                icon  : 'VegetationLine',
                title : 'Draw a line on the model and plants are set out along it: how a hedge or a bed is made',
                mount : Na__VegCards__ToolSection('line', async () => (await import('../20__System__Tools/Na__Vegetation__LinearTool__.js')).Na__VegLinear__Mount)
            },
            {
                key   : 'brush',
                label : 'Brush Tool',
                icon  : 'VegetationBrush',
                title : 'Brush plants on from a palette. Alt takes them away',
                mount : Na__VegCards__ToolSection('brush', async () => (await import('../20__System__Tools/Na__Vegetation__BushTool__.js')).Na__VegBushTool__Mount)
            },
            {
                key           : 'project',
                label         : 'In Project',
                icon          : 'InThisProject',
                title         : 'Every path, painted patch and plant here: select, focus, size, move or take out',
                dividerBefore : true,
                mount         : Na__VegCards__ListSection('project', Na__VegCards__DrawProject)
            },
            {
                key   : 'visual',
                label : 'Visual Settings',
                icon  : 'VisualSettings',
                title : 'Vegetation shadows, advanced linework rules and view statistics',
                mount : Na__VegCards__VisualSection()
            }
        ];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stop What the Panel Was Doing
    // ------------------------------------------------------------
    function Na__VegCards__OnClose() {
        const state = Na__VegCards__State;
        state.feed.cancel();
        state.repaintFeed.cancel();
        Na__VegPalBrowser__Cancel(true);
        Na__VegPalUi__SetBrowseHandler(null);
        if (state.lineRulesTimer) {
            window.clearTimeout(state.lineRulesTimer);
            state.lineRulesTimer = 0;
        }
        if (state.hub) {
            const hub = state.hub;
            state.hub = null;
            hub.destroy();                                                     // <-- The open section stops first: a tool lets go of the model
        }
        state.panel   = null;
        state.armedId = null;
        state.moving  = false;
        state.selected = null;
        state.resume  = null;
        state.listEl  = null;
        state.matchesEl = null;
        state.hintEl  = null;
        state.cardEls.clear();
        state.pictureSyncs.clear();
        window.removeEventListener('na-vegetation-object-replaced', Na__VegCards__OnObjectReplaced);
        window.removeEventListener('na-vegetation-palette-changed', Na__VegCards__OnPaletteChanged);
        window.removeEventListener('na-vegetation-linerules-changed', Na__VegCards__OnLineRulesChanged);
        window.removeEventListener(Na__VegGlobalPal__CHANGED_EVENT, Na__VegCards__OnGlobalPalettesChanged);
        window.removeEventListener(Na__VegData__WORK_EVENT, Na__VegCards__OnWorkChanged);
        if (state.context) Na__VegPlantMenu__Stop(state.context);
        Na__VegTools__SetFallback(null);
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Panel, Opening on a Tab
    // ------------------------------------------------------------
    // Checks state.hub (not IsOpen) because MenuSection may have pre-opened the
    // pop-out shell synchronously on click while the library is still loading.
    // ------------------------------------------------------------
    async function Na__VegCards__Build(context, tab) {
        const state = Na__VegCards__State;
        if (state.hub) {
            if (state.panel && state.panel.isInWindow()) state.panel.popOut();
            return;
        }
        if (!state.opening) {
            state.opening = Na__VegCards__BuildNow(context, tab).finally(() => { state.opening = null; });
        }
        await state.opening;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build It Now
    // ------------------------------------------------------------
    // Opens the twin-panel window as soon as the small catalogue index is ready
    // (rather than blocking on every recipe fetch), renders the first 10 assets
    // in parallel, then continues building out the rest in the background.
    // ------------------------------------------------------------
    async function Na__VegCards__BuildNow(context, tab) {
        const state = Na__VegCards__State;
        state.context = context;

        const [ , , scope, catalogue ] = await Promise.all([
            Na__VegShell__Prepare(context),
            Na__VegTools__Prepare(context),
            Na__SceneCache__EnsureScope(context),
            Na__VegLib__LoadCatalogue(),
            Na__VegGlobalPal__Load()
        ]);
        state.catalogue = catalogue || [];

        const sync = await Na__SceneCache__SyncLibrary(
            Na__VegCards__CACHE_KEY,
            Na__SceneCache__LibrarySignature(state.catalogue, Na__VegCards__CategoryOrder())
        );
        if ((scope && scope.purged) || (sync && sync.purged)) state.recipes.clear();

        Na__SceneChanges__AddStyles();
        const panel = Na__VegShell__Open({
            id       : Na__VegCards__PANEL_ID,
            title    : 'Vegetation',
            subtitle : Na__SceneTwin__ProjectSubtitle(),
            side     : 'left',
            twin     : true,
            icon     : Na__SceneChanges__Icon('Vegetation', 'na-scene-hub__title-icon'),
            onClose  : Na__VegCards__OnClose,
            popOut   : {
                key              : Na__VegCards__WINDOW_KEY,
                title            : 'Vegetation - TrueVision 3D',
                width            : Na__VegCards__WINDOW_W,
                height           : Na__VegCards__WINDOW_H,
                defaultPoppedOut : true,
                onHomeChanged    : () => {
                    if (state.hub) state.hub.syncLayout();
                }
            }
        });
        state.panel = panel;
        state.hub   = Na__SceneTwin__Create(panel.body, {
            key                : Na__VegCards__WINDOW_KEY,
            browserTitle       : 'Asset Browser',
            browserTabLabel    : 'Browse',
            browserTabIcon     : 'Vegetation',
            browserTabs        : [
                { key : 'assets',   label : 'Asset Browser',   title : 'Browse individual plants to place or add to a palette' },
                { key : 'palettes', label : 'Palette Browser', title : 'Browse and pick visual planting palettes' }
            ],
            defaultBrowserTab  : 'assets',
            onBrowserTabChange : (browserKey) => Na__VegCards__DrawLeftPane(browserKey),
            defaultTab         : 'place',
            defaultSplitPct    : 54,
            headerTabSlot      : panel.tabSlot,
            sections           : Na__VegCards__Sections(),
            onOpened           : (key) => {
                if (!key) state.tab = '';
                Na__VegCards__PaintStatus();
                Na__VegCards__PaintMixBadges();
                Na__VegPalBrowser__PaintActive();
                Na__VegTools__Repaint();
            }
        });

        state.listEl = null;
        window.addEventListener('na-vegetation-object-replaced', Na__VegCards__OnObjectReplaced);
        window.addEventListener('na-vegetation-palette-changed', Na__VegCards__OnPaletteChanged);
        window.addEventListener('na-vegetation-linerules-changed', Na__VegCards__OnLineRulesChanged);
        window.addEventListener(Na__VegGlobalPal__CHANGED_EVENT, Na__VegCards__OnGlobalPalettesChanged);
        window.addEventListener(Na__VegData__WORK_EVENT, Na__VegCards__OnWorkChanged);
        Na__VegTools__SetFallback(Na__VegCards__Tool);                         // <-- Whenever no tool has the clicks, a click selects a plant
        if (!Na__VegTools__Current()) Na__VegTools__Arm(Na__VegCards__Tool);
        Na__VegPalUi__SetPictureDrawer(Na__VegCards__DrawPicture);             // <-- The palette's plant pictures are the cards' own
        Na__VegPalUi__SetBrowseHandler(() => {
            if (state.hub) state.hub.setBrowserTab('palettes', { reveal : true });
        });
        Na__VegPlantMenu__Start(context, {
            hasTheClicks : () => Na__VegTools__Current() === Na__VegCards__Tool && !state.armedId && !state.moving,
            onPicked     : (kind, uid) => {
                state.selected = kind ? { kind, uid } : null;
                if (kind && state.tab !== 'project') Na__VegCards__ShowTab('project');
                else Na__VegCards__DrawList();
            },
            onChanged    : Na__VegCards__DrawList,
            catalogue    : () => state.catalogue,
            recipeOf     : (assetId) => state.recipes.get(assetId) || Na__VegRun__RecipeFor(assetId) || null,
            drawPicture  : Na__VegCards__DrawPicture,
            startMove    : () => {
                state.armedId = null;
                state.moving  = true;
                Na__VegCards__TakeClicks();
                Na__VegCards__SetCursor();
                Na__VegCards__WriteHint();
            }
        });
        const browserJob = Na__VegCards__DrawLeftPane('assets');
        state.hub.setBrowserTabCount('palettes', Na__VegPalBrowser__Count(state.catalogue));
        Na__VegCards__PaintCounts();
        await Na__VegCards__ShowTab(tab || Na__VegCards__OPEN_TAB);
        state.hub.setBrowserTabCount('palettes', Na__VegPalBrowser__Count(state.catalogue));
        if (browserJob && browserJob.initialReady) {
            await browserJob.initialReady;                                     // <-- First 10 cards live; remaining assets build in background
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Twin-Panel Window on Brush Tool + Asset Browser
    // ------------------------------------------------------------
    async function Na__VegCards__Open(context) {
        await Na__VegCards__Build(context, Na__VegCards__OPEN_TAB);
    }
    // ------------------------------------------------------------


    // FUNCTION | Close the Panel, If It Is Open
    // ------------------------------------------------------------
    // What folding Vegetation in Tools & Settings does.
    // ------------------------------------------------------------
    function Na__VegCards__Close() {
        Na__VegShell__Close(Na__VegCards__PANEL_ID);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Panel, or Close It If It Is Open
    // ------------------------------------------------------------
    async function Na__VegCards__Toggle(context) {
        if (Na__VegShell__IsOpen(Na__VegCards__PANEL_ID)) {
            Na__VegCards__Close();
            return;
        }
        await Na__VegCards__Build(context, Na__VegCards__OPEN_TAB);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Panel on a Section, or Go to That Section If It Is Open
    // ------------------------------------------------------------
    async function Na__VegCards__OpenOn(context, tab) {
        await Na__VegCards__Build(context, tab);
        await Na__VegCards__ShowTab(tab);                                     // <-- Already open, or opened by an ask before this one
    }
    // ------------------------------------------------------------


    // FUNCTION | Fold a Section, If It Is the Open One
    // ------------------------------------------------------------
    // The Brush Tool's Escape: stop brushing.
    // ------------------------------------------------------------
    function Na__VegCards__FoldSection(tab) {
        const hub = Na__VegCards__State.hub;
        if (hub && hub.current() === tab) hub.fold();
    }
    // ------------------------------------------------------------


    // FUNCTION | Which Section Is Open: '' When the Panel Is Shut or All Are Folded
    // ------------------------------------------------------------
    function Na__VegCards__CurrentSection() {
        const hub = Na__VegCards__State.hub;
        return hub ? hub.current() : '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Asset Browser API
    // ------------------------------------------------------------
    export {
        Na__VegCards__Open,
        Na__VegCards__Close,
        Na__VegCards__Toggle,
        Na__VegCards__OpenOn,
        Na__VegCards__FoldSection,
        Na__VegCards__CurrentSection
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
