// =============================================================================
// TRUEVISION3D - VEGETATION - VISUAL PALETTE BROWSER
// =============================================================================
//
// FILE       : Na__Vegetation__PaletteBrowser__.js
// NAMESPACE  : Na__VegPalBrowser
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Visual card browser for global and project vegetation palettes
//              hosted in the Palette Browser tab beside Asset Browser, with live
//              horizontal elevation previews, category pills, species chips and
//              one-click Brush / Line Tool activation
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "you see 'Asset Browser' , Well I want you to make that
//   a tab and create a second Pallette Browser tab with a better more visual
//   pallete browsing experientce as the dropdowns are frankly shit and make it
//   hard to understand".
// - VISUAL SWATCH CARDS: Each palette renders as a clean architectural card
//   with a real horizontal foliage elevation strip (Na__Vegetation__PalettePreview__),
//   species percentage chips, proven scale and spacing metrics, Wall / Global /
//   Project badges, and direct Use in Brush / Use in Line actions.
// - DEDUPLICATED CATALOGUE: Global palettes that have been copied into the
//   current project stay in their category and reflect the project copy's live
//   weights and preview rather than duplicating the card.
// - FAST AND CACHED: Uses Na__SceneAssets__ProgressiveFeed__ (first 10 immediate,
//   rest in background chunks) and Na__SceneAssets__BrowserCache__ (L1 + IndexedDB)
//   keyed by palette content hash and linework style signature, so switching tabs
//   or reloading paints cached elevation strips immediately.
//
// INTEGRATION:
// - Hosted in the left pane of ./Na__Vegetation__AssetBrowser__.js when the
//   Palette Browser tab is selected.
// - Styled by ./Na__Vegetation__Styles__Panels__.css (.na-veg-pal-grid*, .na-veg-pal-card*).
// - @delegate: ./Na__Vegetation__PalettePreview__.js
// - @delegate: ./Na__Vegetation__PaletteEditor__.js
// - @delegate: ../02__Core__Data/Na__Vegetation__GlobalPalettes__.js
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 24__System__Vegetation/10__Ui__Panels/Na__Vegetation__PaletteBrowser__.js 0.0.1
// - Ported on     : 15-Dec-2026 for TrueVision3D v2.190.47
// - Parity        : identical (header only)
// - Divergences   : none.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.47)
// - Initial build: visual Palette Browser tab with cached horizontal foliage
//   elevation cards, search across palette and plant names, scope and category
//   filtering, active/global/project/wall badges, and direct Brush / Line Tool
//   activation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Shell, Preview, Data, Cache and Feed
    // ------------------------------------------------------------
    import {
        Na__VegShell__El,
        Na__VegShell__Button,
        Na__VegShell__Choice,
        Na__VegShell__Config
    } from './Na__Vegetation__PanelShell__.js';
    import { Na__VegPalPrev__PaintCanvas } from './Na__Vegetation__PalettePreview__.js';
    import {
        Na__VegPalUi__CurrentUid,
        Na__VegPalUi__CategoryOf,
        Na__VegPalUi__CreateNew
    } from './Na__Vegetation__PaletteEditor__.js';
    import {
        Na__VegGlobalPal__DEFAULT_CATEGORY,
        Na__VegGlobalPal__Get,
        Na__VegGlobalPal__Load
    } from '../02__Core__Data/Na__Vegetation__GlobalPalettes__.js';
    import { Na__VegLib__LoadAsset } from '../02__Core__Data/Na__Vegetation__Library__.js';
    import {
        Na__VegRun__GetSceneData,
        Na__VegRun__GetLayer,
        Na__VegRun__RecipeFor
    } from '../03__System__SceneLayer/Na__Vegetation__Runtime__.js';
    import { Na__VegBrush__SharesOf } from '../01__Core__Engine/Na__Vegetation__BrushModel__.js';
    import { Na__SceneInfo__Tip } from '../../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js';
    import {
        Na__SceneCache__HashText,
        Na__SceneCache__StyleSignature,
        Na__SceneCache__ThumbKey,
        Na__SceneCache__GetRecipe,
        Na__SceneCache__BlitToCanvas,
        Na__SceneCache__PaintThumbSync,
        Na__SceneCache__LoadThumb,
        Na__SceneCache__SaveThumb
    } from '../../22__System__SceneAssets/Na__SceneAssets__BrowserCache__.js';
    import { Na__SceneFeed__CreateController } from '../../22__System__SceneAssets/Na__SceneAssets__ProgressiveFeed__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Card Strip Dimensions, Defaults and Limits
    // ------------------------------------------------------------
    const Na__VegPalBrowser__CACHE_KEY      = 'vegetation';
    const Na__VegPalBrowser__ALL_CATEGORY   = 'All';
    const Na__VegPalBrowser__STRIP_W        = 280;
    const Na__VegPalBrowser__STRIP_H        = 100;
    const Na__VegPalBrowser__CARD_MAX_PLANTS = 14;
    const Na__VegPalBrowser__MAX_CHIPS      = 4;
    const Na__VegPalBrowser__DEFAULT_ORDER  = [
        'Bedding Plants',
        'Shrubs',
        'Mixed Borders',
        'Hedges',
        'Topiary & Accents',
        'Trees',
        'Wall Vines'
    ];
    // ------------------------------------------------------------

    // MODULE VARIABLES | Filter State, Mounted Cards and Feed Controller
    // ------------------------------------------------------------
    const Na__VegPalBrowser__State = {
        search    : '',
        category  : Na__VegPalBrowser__ALL_CATEGORY,
        scope     : 'all',                                                     // <-- 'all' | 'global' | 'project'
        gridEl    : null,
        cardEls   : new Map(),                                                 // <-- entry.key -> { card, entry, activeBadge, brushBtn, lineBtn }
        lastOpts  : null,                                                      // <-- Most recent Render options for live refresh
        feed      : Na__SceneFeed__CreateController()
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Data Assembly and Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Canonical Ordered Category List for Palettes
    // ------------------------------------------------------------
    function Na__VegPalBrowser__CategoryOrder() {
        const cfg = Na__VegShell__Config();
        const groups = cfg && cfg.Vegetation__Categories__Config
            ? cfg.Vegetation__Categories__Config.Vegetation__Categories__PaletteStarterGroups
            : null;
        return Array.isArray(groups) && groups.length > 0 ? groups : Na__VegPalBrowser__DEFAULT_ORDER;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Deterministic Preview Seed From One Palette Key
    // ------------------------------------------------------------
    function Na__VegPalBrowser__SeedFor(key) {
        const text = String(key || 'palette');
        let hash = 2166136261;
        for (let i = 0; i < text.length; i++) {
            hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
        }
        return (hash >>> 0) || 40715;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a Spacing Value in Mm or Metres
    // ------------------------------------------------------------
    function Na__VegPalBrowser__FormatSpacing(mm) {
        const val = Math.round(Number(mm) || 0);
        if (val <= 0) return '';
        if (val >= 1000) return (val / 1000).toFixed(val % 100 === 0 ? 1 : 2) + ' m';
        return val + ' mm';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format Brush Density Readout Cleanly
    // ------------------------------------------------------------
    function Na__VegPalBrowser__FormatDensity(density) {
        const val = Number(density) || 0;
        if (val <= 0) return '';
        return (val < 1 ? val.toFixed(2) : val.toFixed(1)) + '/m²';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Compare a Project Copy Against Its Linked Global Baseline
    // ------------------------------------------------------------
    function Na__VegPalBrowser__IsModifiedCopy(projectPalette, standard) {
        if (!projectPalette || !standard) return false;
        if ((projectPalette.Vegetation__Palette__Name || '').trim() !== (standard.Palette__Name || '').trim()) return true;
        const pItems = projectPalette.Vegetation__Palette__Items || [];
        const gItems = standard.Palette__Items || [];
        if (pItems.length !== gItems.length) return true;
        for (let i = 0; i < pItems.length; i++) {
            const p = pItems[i];
            const g = gItems[i];
            if (!p || !g) return true;
            if (p.Vegetation__PaletteItem__AssetId !== g.Item__AssetId) return true;
            if (Math.round(Number(p.Vegetation__PaletteItem__Weight) || 0) !== Math.round(Number(g.Item__Weight) || 0)) return true;
            const pScale = p.Vegetation__PaletteItem__PlantScale > 0 ? Number(p.Vegetation__PaletteItem__PlantScale) : 1;
            const gScale = g.Item__PlantScale > 0 ? Number(g.Item__PlantScale) : 1;
            if (Math.abs(pScale - gScale) > 0.005) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Deduplicated List of Global and Project Palettes
    // ------------------------------------------------------------
    // Every Global palette appears once in its category (wearing live project copy
    // data when already taken into this project); project-only custom palettes
    // appear alongside them with a clear Project badge.
    // ------------------------------------------------------------
    function Na__VegPalBrowser__Entries(catalogue) {
        const rows      = Array.isArray(catalogue) ? catalogue : [];
        const byAssetId = new Map();
        rows.forEach((row) => { if (row && row.Asset__Id) byAssetId.set(row.Asset__Id, row); });

        const sceneData = Na__VegRun__GetSceneData();
        const projectPals = (sceneData && Array.isArray(sceneData.Vegetation__SceneData__Palettes))
            ? sceneData.Vegetation__SceneData__Palettes
            : [];
        const globals = Na__VegGlobalPal__Get().palettes || [];

        const linkedProjectByStdId = new Map();
        projectPals.forEach((pal) => {
            if (pal && pal.Vegetation__Palette__StandardId) {
                linkedProjectByStdId.set(pal.Vegetation__Palette__StandardId, pal);
            }
        });

        const buildItemList = (rawItems, isProject) => {
            const mapped = (rawItems || []).map((item) => {
                const assetId = isProject ? item.Vegetation__PaletteItem__AssetId : item.Item__AssetId;
                const weight  = Number(isProject ? item.Vegetation__PaletteItem__Weight : item.Item__Weight) || 0;
                const scale   = isProject
                    ? (item.Vegetation__PaletteItem__PlantScale > 0 ? Number(item.Vegetation__PaletteItem__PlantScale) : 1)
                    : (item.Item__PlantScale > 0 ? Number(item.Item__PlantScale) : 1);
                const catRow  = byAssetId.get(assetId) || null;
                return {
                    assetId  : assetId,
                    name     : catRow ? catRow.Asset__Name : assetId,
                    weight   : weight,
                    scale    : scale,
                    isWall   : Boolean(catRow && catRow.Asset__Surface === 'Wall'),
                    keywords : catRow && Array.isArray(catRow.Asset__Keywords) ? catRow.Asset__Keywords : []
                };
            }).filter((entry) => entry.assetId);

            const shares = Na__VegBrush__SharesOf(mapped.map((entry) => ({ weight : entry.weight })));
            mapped.forEach((entry, idx) => { entry.share = shares[idx] || 0; });
            return mapped;
        };

        const out = [];
        const seenStdIds = new Set();

        globals.forEach((standard) => {
            if (!standard || !standard.Palette__Id) return;
            seenStdIds.add(standard.Palette__Id);
            const linked = linkedProjectByStdId.get(standard.Palette__Id) || null;
            const items  = linked
                ? buildItemList(linked.Vegetation__Palette__Items, true)
                : buildItemList(standard.Palette__Items, false);
            const name     = linked ? (linked.Vegetation__Palette__Name || standard.Palette__Name) : standard.Palette__Name;
            const category = linked
                ? Na__VegPalUi__CategoryOf(linked, globals)
                : (standard.Palette__Category || Na__VegGlobalPal__DEFAULT_CATEGORY);
            const description = standard.Palette__Description || '';
            const isWall = items.some((item) => item.weight > 0 && item.isWall);
            const searchBits = [name, category, description, standard.Palette__Id]
                .concat(items.map((item) => item.name + ' ' + item.assetId + ' ' + item.keywords.join(' ')));

            out.push({
                key            : 'G:' + standard.Palette__Id,
                uid            : linked ? linked.Vegetation__Palette__Uid : '',
                standardId     : standard.Palette__Id,
                standard       : standard,
                projectPalette : linked,
                name           : name,
                category       : category,
                description    : description,
                isGlobal       : true,
                isInProject    : Boolean(linked),
                isModified     : Na__VegPalBrowser__IsModifiedCopy(linked, standard),
                isWall         : isWall,
                plantScale     : standard.Palette__PlantScale > 0 ? standard.Palette__PlantScale : 1,
                spacingMm      : standard.Palette__SpacingMm > 0 ? standard.Palette__SpacingMm : 650,
                brushDensity   : standard.Palette__BrushDensityPerSquareM > 0 ? standard.Palette__BrushDensityPerSquareM : 0,
                brushSpacingMm : standard.Palette__BrushMinSpacingMm > 0 ? standard.Palette__BrushMinSpacingMm : 0,
                items          : items,
                searchText     : searchBits.join(' ').toLowerCase()
            });
        });

        projectPals.forEach((pal) => {
            if (!pal || !pal.Vegetation__Palette__Uid) return;
            if (pal.Vegetation__Palette__StandardId && seenStdIds.has(pal.Vegetation__Palette__StandardId)) return;
            const items    = buildItemList(pal.Vegetation__Palette__Items, true);
            const name     = pal.Vegetation__Palette__Name || pal.Vegetation__Palette__Uid;
            const category = Na__VegPalUi__CategoryOf(pal, globals);
            const isWall   = items.some((item) => item.weight > 0 && item.isWall);
            const searchBits = [name, category, pal.Vegetation__Palette__Uid, 'project']
                .concat(items.map((item) => item.name + ' ' + item.assetId + ' ' + item.keywords.join(' ')));

            out.push({
                key            : 'P:' + pal.Vegetation__Palette__Uid,
                uid            : pal.Vegetation__Palette__Uid,
                standardId     : pal.Vegetation__Palette__StandardId || '',
                standard       : null,
                projectPalette : pal,
                name           : name,
                category       : category,
                description    : 'Project palette saved with this project.',
                isGlobal       : false,
                isInProject    : true,
                isModified     : false,
                isWall         : isWall,
                plantScale     : 1,
                spacingMm      : 650,
                brushDensity   : 0,
                brushSpacingMm : 0,
                items          : items,
                searchText     : searchBits.join(' ').toLowerCase()
            });
        });

        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | Total Count of Available Palettes for the Browser Tab Pill
    // ------------------------------------------------------------
    function Na__VegPalBrowser__Count(catalogue) {
        return Na__VegPalBrowser__Entries(catalogue).length;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cached Elevation Strip Rendering
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Current Linework Style Signature for Palette Strip Cache
    // ------------------------------------------------------------
    function Na__VegPalBrowser__StyleSignature() {
        const layer = Na__VegRun__GetLayer();
        return Na__SceneCache__StyleSignature({
            kind      : 'pal-strip-v1',
            style     : layer ? layer.style : null,
            factors   : layer ? layer.factors : null,
            fineStyle : layer ? layer.fineStyle : null
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Content Hash of One Palette Entry (Invalidates on Edit)
    // ------------------------------------------------------------
    function Na__VegPalBrowser__ContentHash(entry, recipes) {
        const parts = [
            String(entry.plantScale || 1),
            String(entry.spacingMm || 650),
            entry.isWall ? 'W' : 'G'
        ];
        entry.items.forEach((item) => {
            const recipe = recipes ? recipes.get(item.assetId) : null;
            const ver = (recipe && recipe.Asset__Meta && recipe.Asset__Meta.Meta__Version) || '0';
            parts.push([item.assetId, ver, Math.round(item.weight), Number(item.scale).toFixed(2)].join(':'));
        });
        return Na__SceneCache__HashText(parts.join('|'));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Load Every Recipe Needed to Paint One Palette Strip
    // ------------------------------------------------------------
    async function Na__VegPalBrowser__LoadRecipesFor(entry, catalogueById) {
        const recipes = new Map();
        const activeIds = [];
        entry.items.forEach((item) => {
            if (item.weight > 0 && activeIds.indexOf(item.assetId) === -1) activeIds.push(item.assetId);
        });
        await Promise.all(activeIds.map(async (assetId) => {
            const existing = Na__VegRun__RecipeFor(assetId);
            if (existing) {
                recipes.set(assetId, existing);
                return;
            }
            const catRow = catalogueById.get(assetId);
            const loaded = await Na__SceneCache__GetRecipe(
                Na__VegPalBrowser__CACHE_KEY,
                assetId,
                (catRow && catRow.Asset__Version) || '',
                () => Na__VegLib__LoadAsset(assetId)
            );
            if (loaded) recipes.set(assetId, loaded);
        }));
        return recipes;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint One Palette Card's Elevation Strip (With L1/L2 Cache)
    // ------------------------------------------------------------
    function Na__VegPalBrowser__PaintStrip(canvas, entry, recipes, thumbKey, cachedThumb) {
        if (!canvas || !entry) return;
        const w = Na__VegPalBrowser__STRIP_W;
        const h = Na__VegPalBrowser__STRIP_H;
        canvas.style.width  = '100%';
        canvas.style.height = h + 'px';

        if (cachedThumb && Na__SceneCache__BlitToCanvas(canvas, cachedThumb, 0, 0)) {
            return;
        }
        if (thumbKey && Na__SceneCache__PaintThumbSync(canvas, thumbKey, 0, 0)) {
            return;
        }

        const snapshot = {
            paletteName : entry.name,
            category    : entry.category,
            plantScale  : entry.plantScale > 0 ? entry.plantScale : 1,
            spacingMm   : entry.spacingMm > 0 ? entry.spacingMm : 650,
            toolKind    : entry.brushDensity > 0 ? 'brush' : 'line',
            items       : entry.items.map((item) => ({
                assetId : item.assetId,
                weight  : item.weight,
                scale   : item.scale > 0 ? item.scale : 1,
                recipe  : (recipes && recipes.get(item.assetId)) || Na__VegRun__RecipeFor(item.assetId) || null
            }))
        };

        const plan = Na__VegPalPrev__PaintCanvas(canvas, snapshot, {
            seed      : Na__VegPalBrowser__SeedFor(entry.key),
            widthPx   : w,
            heightPx  : h,
            maxPlants : Na__VegPalBrowser__CARD_MAX_PLANTS
        });
        if (plan && thumbKey) {
            Na__SceneCache__SaveThumb(thumbKey, canvas);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Active State and Card Mounting
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is This Palette Entry Currently Active in the Tool?
    // ------------------------------------------------------------
    function Na__VegPalBrowser__IsEntryActive(entry) {
        const currentUid = Na__VegPalUi__CurrentUid();
        if (!currentUid || !entry) return false;
        if (entry.uid && entry.uid === currentUid) return true;
        const sceneData = Na__VegRun__GetSceneData();
        const palettes  = sceneData ? (sceneData.Vegetation__SceneData__Palettes || []) : [];
        const active    = palettes.find((row) => row && row.Vegetation__Palette__Uid === currentUid);
        return Boolean(active && entry.standardId && active.Vegetation__Palette__StandardId === entry.standardId);
    }
    // ------------------------------------------------------------


    // FUNCTION | Lightweight Update of Active Highlights Without Rebuilding Canvases
    // ------------------------------------------------------------
    function Na__VegPalBrowser__PaintActive() {
        const state     = Na__VegPalBrowser__State;
        const activeTab = (state.lastOpts && typeof state.lastOpts.activeToolTab === 'function')
            ? state.lastOpts.activeToolTab()
            : '';

        state.cardEls.forEach((slot) => {
            const active = Na__VegPalBrowser__IsEntryActive(slot.entry);
            slot.card.classList.toggle('na-veg-pal-card--active', active);
            if (slot.activeBadge) slot.activeBadge.hidden = !active;

            const activeBrush = active && activeTab === 'brush';
            const activeLine  = active && activeTab === 'line';
            if (slot.brushBtn) {
                slot.brushBtn.classList.toggle('na-veg-card__action--in-mix', activeBrush);
                slot.brushBtn.textContent = activeBrush ? 'Active · Brush' : 'Use in Brush';
            }
            if (slot.lineBtn) {
                slot.lineBtn.classList.toggle('na-veg-card__action--in-mix', activeLine);
                slot.lineBtn.textContent = activeLine ? 'Active · Line' : 'Use in Line';
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One Visual Palette Card Element
    // ------------------------------------------------------------
    function Na__VegPalBrowser__BuildCard(entry, onSelect, activeTab) {
        const active = Na__VegPalBrowser__IsEntryActive(entry);
        const card   = Na__VegShell__El('div', 'na-veg-pal-card' + (active ? ' na-veg-pal-card--active' : ''));
        card.setAttribute('role', 'button');
        card.tabIndex = 0;
        card.dataset.paletteKey = entry.key;
        if (entry.standardId) card.dataset.standardId = entry.standardId;
        if (entry.uid)        card.dataset.paletteUid = entry.uid;
        if (entry.description) card.title = entry.description;

        // TOP HEADER | Palette Name and Origin / Surface / Active Badges
        const head = Na__VegShell__El('div', 'na-veg-pal-card__head');
        head.appendChild(Na__VegShell__El('div', 'na-veg-pal-card__name', entry.name));

        const badges = Na__VegShell__El('div', 'na-veg-pal-card__badges');
        const activeBadge = Na__VegShell__El('span', 'na-veg-pal-badge na-veg-pal-badge--active', 'Active');
        activeBadge.hidden = !active;
        badges.appendChild(activeBadge);

        if (entry.isWall) {
            badges.appendChild(Na__VegShell__El('span', 'na-veg-pal-badge na-veg-pal-badge--wall', 'Wall'));
        }
        if (entry.isGlobal) {
            badges.appendChild(Na__VegShell__El(
                'span',
                'na-veg-pal-badge ' + (entry.isModified ? 'na-veg-pal-badge--project' : 'na-veg-pal-badge--global'),
                entry.isModified ? 'Edited' : 'Global'
            ));
        } else {
            badges.appendChild(Na__VegShell__El('span', 'na-veg-pal-badge na-veg-pal-badge--project', 'Project'));
        }
        head.appendChild(badges);
        card.appendChild(head);

        // VISUAL ELEVATION STRIP CANVAS
        const previewWrap = Na__VegShell__El('div', 'na-veg-pal-card__preview');
        const canvas      = Na__VegShell__El('canvas', 'na-veg-pal-card__canvas');
        canvas.setAttribute('aria-label', 'Horizontal foliage preview of ' + entry.name);
        previewWrap.appendChild(canvas);
        card.appendChild(previewWrap);

        // SPECIES PROPORTION CHIPS (SORTED HIGHEST SHARE FIRST)
        const activeSpecies = entry.items
            .filter((item) => item.weight > 0)
            .slice()
            .sort((a, b) => b.share - a.share);
        const speciesRow = Na__VegShell__El('div', 'na-veg-pal-card__species');
        const visible    = activeSpecies.slice(0, Na__VegPalBrowser__MAX_CHIPS);
        visible.forEach((item) => {
            const chip = Na__VegShell__El('span', 'na-veg-pal-species-chip', item.name + ' ' + Math.round(item.share) + '%');
            speciesRow.appendChild(chip);
        });
        if (activeSpecies.length > Na__VegPalBrowser__MAX_CHIPS) {
            const extra = activeSpecies.length - Na__VegPalBrowser__MAX_CHIPS;
            const more  = Na__VegShell__El('span', 'na-veg-pal-species-chip na-veg-pal-species-chip--more', '+' + extra + ' more');
            more.title  = activeSpecies.map((item) => item.name + ' (' + Math.round(item.share) + '%)').join(', ');
            speciesRow.appendChild(more);
        }
        card.appendChild(speciesRow);

        // DESCRIPTION AND PROVEN LAYOUT METRICS
        if (entry.description) {
            card.appendChild(Na__VegShell__El('div', 'na-veg-pal-card__desc', entry.description));
        }

        const metrics = [];
        metrics.push('Scale ' + Number(entry.plantScale || 1).toFixed(2));
        if (entry.isGlobal) {
            const lineTxt = Na__VegPalBrowser__FormatSpacing(entry.spacingMm);
            if (lineTxt) metrics.push('Line ' + lineTxt);
            const brushTxt = Na__VegPalBrowser__FormatDensity(entry.brushDensity);
            if (brushTxt) metrics.push('Brush ' + brushTxt);
        }
        metrics.push(activeSpecies.length + ' species');
        card.appendChild(Na__VegShell__El('div', 'na-veg-pal-card__metrics', metrics.join(' · ')));

        // CLEAN BOTTOM ACTION BAR (MIRRORS ASSET BROWSER CARD ACTIONS)
        const actions     = Na__VegShell__El('div', 'na-veg-card__actions');
        const activeBrush = active && activeTab === 'brush';
        const activeLine  = active && activeTab === 'line';

        const brushBtn = Na__VegShell__El(
            'button',
            'na-veg-card__action' + (activeBrush ? ' na-veg-card__action--in-mix' : ''),
            activeBrush ? 'Active · Brush' : 'Use in Brush'
        );
        brushBtn.type  = 'button';
        brushBtn.title = 'Load ' + entry.name + ' into the Brush Tool with its proven scale and density';
        brushBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            if (onSelect) onSelect(entry, 'brush');
        });
        actions.appendChild(brushBtn);

        const lineBtn = Na__VegShell__El(
            'button',
            'na-veg-card__action' + (activeLine ? ' na-veg-card__action--in-mix' : ''),
            activeLine ? 'Active · Line' : 'Use in Line'
        );
        lineBtn.type  = 'button';
        lineBtn.title = 'Load ' + entry.name + ' into the Line Tool with its proven scale and spacing';
        lineBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            if (onSelect) onSelect(entry, 'line');
        });
        actions.appendChild(lineBtn);
        card.appendChild(actions);

        // CARD BODY CLICK / KEYBOARD ACTIVATES IN CURRENT TOOL
        card.addEventListener('click', () => {
            if (onSelect) onSelect(entry, '');
        });
        card.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (onSelect) onSelect(entry, '');
            }
        });

        return { card, canvas, entry, activeBadge, brushBtn, lineBtn };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Render and Refresh API
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Draw the Filtered Multi-Column Visual Palette Grid
    // ------------------------------------------------------------
    function Na__VegPalBrowser__DrawGrid(holder, allEntries, options) {
        const state = Na__VegPalBrowser__State;
        const hub   = options.hub;
        state.feed.cancel();
        if (!holder) return null;
        holder.textContent = '';
        state.cardEls.clear();

        const cfgOrder = Na__VegPalBrowser__CategoryOrder();
        const catRank  = (cat) => {
            const idx = cfgOrder.findIndex((c) => c.toLowerCase() === (cat || '').toLowerCase());
            return idx >= 0 ? idx : 999;
        };

        const needle = state.search.trim().toLowerCase();
        const filtered = allEntries.filter((entry) => {
            if (state.scope === 'global'  && !entry.isGlobal) return false;
            if (state.scope === 'project' && !entry.isInProject) return false;
            if (state.category !== Na__VegPalBrowser__ALL_CATEGORY && entry.category.toLowerCase() !== state.category.toLowerCase()) return false;
            if (needle && entry.searchText.indexOf(needle) === -1) return false;
            return true;
        });

        filtered.sort((a, b) => {
            const ra = catRank(a.category), rb = catRank(b.category);
            if (ra !== rb) return ra - rb;
            const cmpCat = a.category.localeCompare(b.category);
            if (cmpCat !== 0) return cmpCat;
            if (a.isGlobal !== b.isGlobal) return a.isGlobal ? -1 : 1;
            return (a.standardId || a.name).localeCompare(b.standardId || b.name);
        });

        if (hub) {
            hub.setBrowserTabCount('palettes', allEntries.length);
            const countLabel = filtered.length === allEntries.length
                ? ''
                : filtered.length + ' of ' + allEntries.length;
            hub.setBrowserCount(countLabel);
        }

        if (filtered.length === 0) {
            const empty = Na__VegShell__El('p', 'na-veg-panel__hint', 'No palettes match your search or filters.');
            empty.style.gridColumn = '1 / -1';
            holder.appendChild(empty);
            return null;
        }

        const groupCounts = new Map();
        filtered.forEach((entry) => {
            groupCounts.set(entry.category, (groupCounts.get(entry.category) || 0) + 1);
        });

        const catalogueById = new Map();
        (options.catalogue || []).forEach((row) => { if (row && row.Asset__Id) catalogueById.set(row.Asset__Id, row); });

        const ownerWin  = (holder.ownerDocument && holder.ownerDocument.defaultView) || window;
        const dpr       = Math.min(ownerWin.devicePixelRatio || 1, 2);
        const styleSig  = Na__VegPalBrowser__StyleSignature();
        const activeTab = typeof options.activeToolTab === 'function' ? options.activeToolTab() : '';
        let lastHeading = '';

        return state.feed.start({
            items       : filtered,
            ownerWindow : ownerWin,
            prepareItem : async (entry) => {
                const recipes     = await Na__VegPalBrowser__LoadRecipesFor(entry, catalogueById);
                const contentHash = Na__VegPalBrowser__ContentHash(entry, recipes);
                const thumbKey    = Na__SceneCache__ThumbKey(
                    Na__VegPalBrowser__CACHE_KEY,
                    'PALSTRIP_' + entry.key,
                    contentHash,
                    Na__VegPalBrowser__STRIP_W,
                    Na__VegPalBrowser__STRIP_H,
                    dpr,
                    styleSig
                );
                const cachedThumb = await Na__SceneCache__LoadThumb(thumbKey);
                return { recipes, thumbKey, cachedThumb };
            },
            mountItem : (entry, prepared) => {
                if (!holder.isConnected) return;
                if (entry.category !== lastHeading) {
                    const head = Na__VegShell__El('div', 'na-veg-card-grid__heading');
                    head.appendChild(Na__VegShell__El('span', '', entry.category));
                    head.appendChild(Na__VegShell__El('span', 'na-veg-card-grid__count', String(groupCounts.get(entry.category))));
                    holder.appendChild(head);
                    lastHeading = entry.category;
                }
                const slot = Na__VegPalBrowser__BuildCard(entry, options.onSelectPalette, activeTab);
                state.cardEls.set(entry.key, slot);
                holder.appendChild(slot.card);
                Na__VegPalBrowser__PaintStrip(
                    slot.canvas,
                    entry,
                    prepared ? prepared.recipes : null,
                    prepared ? prepared.thumbKey : '',
                    prepared ? prepared.cachedThumb : null
                );
            }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Render the Visual Palette Browser Into the Twin-Panel Left Pane
    // ------------------------------------------------------------
    // options: { hub, catalogue, activeToolTab(), onSelectPalette(entry, targetTool) }
    // ------------------------------------------------------------
    async function Na__VegPalBrowser__Render(options) {
        const state = Na__VegPalBrowser__State;
        const hub   = options && options.hub;
        if (!hub) return null;
        state.lastOpts = options;

        await Na__VegGlobalPal__Load();
        if (hub.currentBrowserTab && hub.currentBrowserTab() !== 'palettes') return null;

        const allEntries = Na__VegPalBrowser__Entries(options.catalogue);

        // PANE HEADER ACTIONS | Scope Filter (All | Global | Project) + New Palette Button
        hub.browserHeadActions.textContent = '';
        const scopeChoice = Na__VegShell__Choice(
            [['all', 'All'], ['global', 'Global'], ['project', 'Project']],
            state.scope,
            (value) => {
                state.scope = value;
                Na__VegPalBrowser__DrawGrid(state.gridEl, Na__VegPalBrowser__Entries(options.catalogue), options);
            }
        );
        hub.browserHeadActions.appendChild(scopeChoice.row);

        const newBtn = Na__VegShell__Button('+ New', 'na-veg-btn--strong', async () => {
            const uid = await Na__VegPalUi__CreateNew();
            if (!uid) return;
            const freshEntries = Na__VegPalBrowser__Entries(options.catalogue);
            const created = freshEntries.find((entry) => entry.uid === uid);
            if (created && typeof options.onSelectPalette === 'function') {
                await options.onSelectPalette(created, '');
            }
            Na__VegPalBrowser__Render(options);
        }, 'Create a new project palette to customise');
        hub.browserHeadActions.appendChild(newBtn);

        // STICKY TOOLBAR | Search + Info Tip + Category Pills
        const bar = hub.browserBar;
        bar.textContent = '';

        const findRow = Na__VegShell__El('div', 'na-veg-row na-scene-info-row');
        findRow.style.marginBottom = '0';
        const search = Na__VegShell__El('input', 'na-veg-field');
        search.type = 'search';
        search.placeholder = 'Search palettes or plants...';
        search.value = state.search;
        search.style.flex = '1 1 auto';
        search.style.width = 'auto';
        search.setAttribute('aria-label', 'Search vegetation palettes');
        search.addEventListener('input', () => {
            state.search = search.value;
            Na__VegPalBrowser__DrawGrid(state.gridEl, Na__VegPalBrowser__Entries(options.catalogue), options);
        });
        findRow.appendChild(search);
        findRow.appendChild(Na__SceneInfo__Tip(
            'Click any palette card to load it into Brush Tool or Line Tool with its proven scale and spacing. Adjust species percentages on the right, or click Save Global to share across all projects.',
            'How to use Palette Browser'
        ));
        bar.appendChild(findRow);

        // CATEGORY QUICK-FILTER PILLS (ORDERED CANONICALLY)
        const cfgOrder  = Na__VegPalBrowser__CategoryOrder();
        const foundCats = new Set();
        allEntries.forEach((entry) => { if (entry.category) foundCats.add(entry.category); });
        const categories = [];
        cfgOrder.forEach((cat) => {
            const matched = Array.from(foundCats).find((f) => f.toLowerCase() === cat.toLowerCase());
            if (matched) categories.push(matched);
        });
        Array.from(foundCats).sort().forEach((cat) => {
            if (!categories.some((c) => c.toLowerCase() === cat.toLowerCase())) categories.push(cat);
        });

        if (state.category !== Na__VegPalBrowser__ALL_CATEGORY && !categories.some((c) => c.toLowerCase() === state.category.toLowerCase())) {
            state.category = Na__VegPalBrowser__ALL_CATEGORY;
        }

        if (categories.length > 1) {
            const pills = Na__VegShell__El('div', 'na-veg-cat-pills');
            [Na__VegPalBrowser__ALL_CATEGORY].concat(categories).forEach((cat) => {
                const isOn = state.category.toLowerCase() === cat.toLowerCase();
                const pill = Na__VegShell__El('button', 'na-veg-cat-pill' + (isOn ? ' na-veg-cat-pill--on' : ''), cat);
                pill.type = 'button';
                pill.addEventListener('click', () => {
                    state.category = cat;
                    Na__VegPalBrowser__Render(options);
                });
                pills.appendChild(pill);
            });
            bar.appendChild(pills);
        }

        // SCROLLABLE PALETTE CARDS BODY
        const body = hub.browserBody;
        body.textContent = '';
        const grid = Na__VegShell__El('div', 'na-veg-pal-grid');
        state.gridEl = grid;
        body.appendChild(grid);
        return Na__VegPalBrowser__DrawGrid(grid, allEntries, options);
    }
    // ------------------------------------------------------------


    // FUNCTION | Re-Render the Palette Browser If It Is Currently Showing
    // ------------------------------------------------------------
    function Na__VegPalBrowser__Refresh() {
        const state = Na__VegPalBrowser__State;
        const opts  = state.lastOpts;
        if (!opts || !opts.hub) return;
        if (opts.hub.currentBrowserTab && opts.hub.currentBrowserTab() !== 'palettes') {
            opts.hub.setBrowserTabCount('palettes', Na__VegPalBrowser__Count(opts.catalogue));
            return;
        }
        const prevScroll = opts.hub.browserBody ? opts.hub.browserBody.scrollTop : 0;
        const task = Na__VegPalBrowser__Render(opts);
        if (prevScroll > 0 && opts.hub.browserBody) {
            Promise.resolve(task).then(() => {
                if (opts.hub && opts.hub.browserBody) opts.hub.browserBody.scrollTop = prevScroll;
            }).catch(() => {});
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Cancel Any In-Flight Progressive Build and Release References
    // ------------------------------------------------------------
    function Na__VegPalBrowser__Cancel(clearRefs) {
        const state = Na__VegPalBrowser__State;
        state.feed.cancel();
        state.cardEls.clear();
        state.gridEl = null;
        if (clearRefs === true) state.lastOpts = null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Visual Palette Browser API
    // ------------------------------------------------------------
    export {
        Na__VegPalBrowser__Count,
        Na__VegPalBrowser__Render,
        Na__VegPalBrowser__Refresh,
        Na__VegPalBrowser__PaintActive,
        Na__VegPalBrowser__Cancel
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
