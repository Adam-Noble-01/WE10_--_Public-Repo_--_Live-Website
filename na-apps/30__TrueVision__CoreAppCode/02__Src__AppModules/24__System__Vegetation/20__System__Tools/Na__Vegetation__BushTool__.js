// =============================================================================
// TRUEVISION3D - VEGETATION - THE BUSH TOOL
// =============================================================================
//
// FILE       : Na__Vegetation__BushTool__.js
// NAMESPACE  : Na__VegBushTool
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Brush plants onto the model from a palette
// CREATED    : 04-Nov-2026
//
// DESCRIPTION:
// - Adam, 04-Nov-2026: "Vegetation Bush tool, creates a pallette and you can assign
//   proibability for the items in the selection so you can mix and match and brush the
//   vegetation."
// - THE LEFT BUTTON PAINTS, so while this is armed the middle button orbits, as in SketchUp,
//   and the wheel still zooms. Alt, or the Erase toggle, takes plants away instead.
// - EACH PLANT IS DRAWN FROM THE PALETTE BY ITS PROBABILITY, evenly but not regularly spaced,
//   and set on the real surface under it. Too steep, or too close to another, and that spot
//   is passed over, so plants never stack. Same Height Only keeps a stroke on the surface it
//   started on: brushing a planter leaves the ground beside it alone.
// - WHILE PAINTING NEW PLANTS ARE PROXIES on the drawing layer, and they draw as lines on
//   release, so the stroke stays smooth however many there are: nothing is built and the
//   model is not rendered until then.
// - A STROKE IS ONE UNDO, and saves its plants as themselves (plan, D17): they depend on the
//   surface under the pointer at that moment.
// - A PATH'S PLANTS ARE NOT ERASED HERE. They would come straight back from its rules, so a
//   stroke leaves them and says so: edit the path, or bake it.
// - PLANT SCALE (Adam, 04-Nov-2026: "I would set a scale of 0.5") is the whole plant. Density and
//   Minimum spacing follow it by the same ratio, so half size is the same bed, smaller.
//
// FRAMES:
// - Picks are world metres, and everything saved is integer mm in three.js axes, once, here.
//
// - A SECTION OF THE VEGETATION PANEL (Adam, 06-Nov-2026: "we currently have multiple places for
//   creating things"). Its rows are drawn into the Brush Tool section on the left, not a panel of
//   its own on the right. It is armed only while that section is open, and Escape folds it.
//
// INTEGRATION:
// - Mounted by the Vegetation panel's Brush Tool section (../10__Ui__Panels/Na__Vegetation__AssetBrowser__.js).
// - @delegate: ./Na__Vegetation__ToolHost__.js
// - @delegate: ../01__Core__Engine/Na__Vegetation__BrushModel__.js
// - @delegate: ../10__Ui__Panels/Na__Vegetation__PaletteEditor__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.8.3 (TrueVision3D v2.190.49)
// - Added the matching top-centre 3D viewport mode banner (pen.toolBanner) so switching
//   between Brush Tool and Line Tool immediately announces the active tool in 3D space.
//
// 15-Dec-2026 - Version 1.8.2 (TrueVision3D v2.190.47)
// - Guarded async PaletteEditor mounts with palMountSeq / palMountPromise so
//   switching tools from Palette Browser never leaks editors or flashes stale
//   palettes.
//
// 15-Dec-2026 - Version 1.8.1 (ValeVision3D v2.99.57)
// - Exported Na__VegBushTool__UsePalette(paletteUid, layout) for direct Palette
//   Browser activation without mount races, extended Minimum spacing to 6000 mm
//   and Density down to 0.05/sq m for orchard and woodland forest palettes, and
//   stopped metadata-only renames from needlessly rebuilding the whole panel.
//
// 15-Dec-2026 - Version 1.8.1 (ValeVision3D v2.99.55)
// - Wall Vine brush strokes accumulate wall dabs with live muted-green wash during drag
//   and grow one unified vertical stem network across the merged patch on release (and
//   re-route stems cleanly around erased wall cutouts).
//
// 15-Dec-2026 - Version 1.8.0 (ValeVision3D v2.99.55)
// - Seamless Wall Vines brushing: automatically enters Wall surface mode whenever the
//   active palette contains Wall Vines, projecting the 3D brush disc flat onto walls,
//   probing perpendicular into masonry so recessed windows and doors are skipped cleanly,
//   using 3D voxel spacing, building wall-plane muted green patches, and exposing Same
//   wall plane only (with tolerance) in Advanced so users can optionally wrap corners.
//
// 15-Dec-2026 - Version 1.7.1 (ValeVision3D v2.99.49)
// - Passes getToolLayout to PaletteEditor so the horizontal foliage preview and
//   Save Global capture the brush's live plant scale, density and minimum spacing.
//
// 15-Dec-2026 - Version 1.7.0 (ValeVision3D v2.99.46)
// - Painted brush patches with distinct transparent muted green 3D overlays (layer 1,
//   interactive overlays registry: Na__Vegetation__PatchOverlay__) and right-click to
//   edit previous painted areas (both shape via paint/erase and live planting rules).
// - Stays in one active patch across strokes until New Patch is pressed; Show painted
//   areas toggle; estimates soft footprints for older legacy brush strokes; exports
//   OpenOn(context, patchUid) for PlantMenu and In This Project.
//
// 15-Dec-2026 - Version 1.6.0 (ValeVision3D v2.99.45)
// - Graphic brush configuration card (Na__Vegetation__BrushConfigWidget__) with live real-scale
//   top-down palette preview, interactive falloff curve, metrics and presets.
// - Radial brush falloff (Vegetation__Brush__FalloffPercent) for both painting and feathered
//   erasing, plus Photoshop-style 3D viewport brush disc and floating HUD during adjustment.
// - Shift + middle mouse (drag or wheel) adjusts brush area; Ctrl + Shift + middle mouse
//   (drag or wheel) adjusts falloff, leaving plain middle mouse free to orbit.
//
// 02-Dec-2026 - Version 1.5.2 (TrueVision3D v2.190.12, ValeVision3D v2.99.24)
// - The erase hold (Alt) and Escape are the 3D Model tab file's EraseHold
//   and Cancel tool keys (Na__AppUtils__ModelTabKeys__). Same keys.
//
// 26-Nov-2026 - Version 1.5.1 (ValeVision3D v2.99.3)
// - The instruction note is gone: the same words are the tooltip of an (i) (Adam, 26-Nov-2026:
//   "no overwhelming notes in the UI, info is tghere if you need it by hoveer over intuitivie
//   tooltips"; ../../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js).
//
// 17-Nov-2026 - Version 1.5.0 (ValeVision3D v2.99.0, TrueVision3D v2.189.0)
// - A standard palette with a brush of its own sets the brush's density and minimum spacing to
//   it, at its plant scale, in place of scaling the brush's own.
//
// 12-Nov-2026 - Version 1.4.0 (ValeVision3D v2.97.0)
// - A standard palette chosen sets the brush's plant scale, with density and spacing following.
//
// 06-Nov-2026 - Version 1.3.0 (ValeVision3D v2.91.0)
// - A section of the Vegetation panel: Mount draws into it, Escape folds it. Toggle opens that section.
//
// 05-Nov-2026 - Version 1.2.0 (ValeVision3D v2.89.0)
// - Called the Brush Tool on screen.
//
// 04-Nov-2026 - Version 1.1.0 (ValeVision3D v2.86.0)
// - Plant scale, with Density and Minimum spacing following. Proxies at the size a plant really
//   is. Density goes up to 20 per square metre, for small plants.
//
// 04-Nov-2026 - Version 1.0.0 (ValeVision3D v2.85.0)
// - Initial build: Stage 6 of ValeVision__PLAN__VegetationSystem__.md.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Engine, Data and Runtime
    // ------------------------------------------------------------
    import { Na__VegRand__Create } from '../01__Core__Engine/Na__Vegetation__Random__.js';
    import {
        Na__VegBrush__DrawItem,
        Na__VegBrush__CreateSpacing,
        Na__VegBrush__WALL_SAME_DOT,
        Na__VegBrush__NormalArray,
        Na__VegBrush__IsWallNormal,
        Na__VegBrush__ClampFalloff,
        Na__VegBrush__FalloffWeight,
        Na__VegBrush__EffectiveAreaFactor,
        Na__VegBrush__EffectiveWidthFactor,
        Na__VegBrush__ExpectedCountPerStamp,
        Na__VegBrush__SpotInDisc,
        Na__VegBrush__MakePlop
    } from '../01__Core__Engine/Na__Vegetation__BrushModel__.js';
    import {
        Na__VegData__NextUid,
        Na__VegData__NextStrokeUid,
        Na__VegData__FindPatch,
        Na__VegData__IsWallRecipe,
        Na__VegData__Work,
        Na__VegData__IsOnServer
    } from '../02__Core__Data/Na__Vegetation__SceneData__.js';
    import {
        Na__VegPatch__ShadeOf,
        Na__VegPatch__DisplayName,
        Na__VegPatch__MarksBounds,
        Na__VegPatch__MarksContainPoint,
        Na__VegPatch__MarksOverlapDisc,
        Na__VegPatch__HasAnyPaintedArea,
        Na__VegPatch__EstimateMarksFromPlops,
        Na__VegPatch__CreateRecord,
        Na__VegPatch__CopyRulesToBrush,
        Na__VegPatch__Populate
    } from '../01__Core__Engine/Na__Vegetation__PatchModel__.js';
    import {
        Na__VegRun__GetSceneData,
        Na__VegRun__GetLayer,
        Na__VegRun__SyncPlants,
        Na__VegRun__PaletteItems,
        Na__VegRun__WantedPlants,
        Na__VegRun__EnsureRecipe,
        Na__VegRun__SizeOf,
        Na__VegRun__PaintProxy,
        Na__VegRun__PinInUse
    } from '../03__System__SceneLayer/Na__Vegetation__Runtime__.js';
    import { Na__RenderLoop__RequestRender } from '../../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Panels and Tools
    // ------------------------------------------------------------
    import {
        Na__VegShell__El,
        Na__VegShell__Button,
        Na__VegShell__Slider,
        Na__VegShell__PlantScaleSlider,
        Na__VegShell__Tick,
        Na__VegShell__Choice,
        Na__VegShell__MarkChanged,
        Na__VegShell__BeforeChange,
        Na__VegShell__Toast,
        Na__VegShell__Config,
        Na__VegShell__Prepare
    } from '../10__Ui__Panels/Na__Vegetation__PanelShell__.js';
    import { Na__VegBrushUi__Mount } from '../10__Ui__Panels/Na__Vegetation__BrushConfigWidget__.js';
    import {
        Na__VegPalUi__Ensure,
        Na__VegPalUi__Mount,
        Na__VegPalUi__SetCurrentUid,
        Na__VegPalUi__RefreshPreviews
    } from '../10__Ui__Panels/Na__Vegetation__PaletteEditor__.js';
    import {
        Na__VegTools__Prepare,
        Na__VegTools__Arm,
        Na__VegTools__Disarm,
        Na__VegTools__Current,
        Na__VegTools__Repaint
    } from './Na__Vegetation__ToolHost__.js';
    import {
        Na__VegPatchOverlay__Initialize,
        Na__VegPatchOverlay__SampleSurface,
        Na__VegPatchOverlay__SampleWallSurface,
        Na__VegPatchOverlay__ClearSurfaceCache,
        Na__VegPatchOverlay__Sync,
        Na__VegPatchOverlay__GetSurface,
        Na__VegPatchOverlay__Hide
    } from './Na__Vegetation__PatchOverlay__.js';
    import { Na__EntPopup__Open, Na__EntPopup__Close } from '../../28__System__Entourage/10__Ui__Panels/Na__Entourage__FigureMenu__.js';
    import { Na__SceneChanges__OwnerLines } from '../../22__System__SceneAssets/Na__SceneAssets__ChangesPanel__.js';
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__TOOL, Na__ModelKeys__Matches, Na__ModelKeys__IsModifierHeld } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    import { Na__VegPick__AtPointer, Na__VegPick__RayAt, Na__VegPick__Under } from './Na__Vegetation__SurfacePick__.js';
    import { Na__SceneInfo__Tip } from '../../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Stroke's Pace
    // ------------------------------------------------------------
    const Na__VegBushTool__TICK_MS      = 30;                                 // <-- A pick no oftener than this
    const Na__VegBushTool__STEP_SHARE   = 0.25;                                // <-- Of the radius: how far the brush travels before it paints again
    const Na__VegBushTool__TRIES_A_PLANT = 6;                                  // <-- Spots tried for each plant owed, before it gives up for this stamp
    const Na__VegBushTool__SEED_RANGE   = 2147483647;
    const Na__VegBushTool__REACH_Y_MM   = 1800;                                // <-- A plant further above or below than this is not a neighbour: another storey
    const Na__VegBushTool__DENSITY_MIN    = 0.05;                              // <-- Per square metre, for orchard and woodland trees
    const Na__VegBushTool__DENSITY_MAX    = 20;                                // <-- Per square metre, for small plants
    const Na__VegBushTool__SPACING_MIN    = 100;
    const Na__VegBushTool__SPACING_MAX    = 6000;                              // <-- Matches global palettes API max for mature forest trees
    const Na__VegBushTool__DRAG_STEP_MM   = 25;                                // <-- Fine radius snap during live Shift + MMB drag
    const Na__VegBushTool__PANEL_CLEAR_PX = 312;                               // <-- Keep viewport-centred slider previews clear of the 296 px left panel
    const Na__VegBushTool__REGEN_DEBOUNCE = 90;                                // <-- Smooth live patch regeneration while dragging a slider
    const Na__VegBushTool__TEST_ROW       = 'TESTROW';                         // <-- Legacy v2.84.0 test marker, never treated as a brush patch
    const Na__VegBushTool__FOCUS_MIN_M    = 5;
    const Na__VegBushTool__FOCUS_FACTOR   = 3.2;
    const Na__VegBushTool__BEHIND_M       = 0.1;
    // ------------------------------------------------------------

    // MODULE VARIABLES | What the Brush Is Doing
    // ------------------------------------------------------------
    const Na__VegBushTool__State = {
        context        : null,
        body           : null,
        fold           : null,                                                 // <-- Folds the Brush Tool section: what Escape does
        unmountPal     : null,
        palMountSeq    : 0,
        palMountPromise: null,
        configWidget   : null,                                                 // <-- Graphic brush configuration card ({ root, update })
        patchBar       : null,                                                 // <-- Active painted patch header bar, updated in place
        erase          : false,
        showOverlay    : true,                                                 // <-- Transparent muted green 3D overlays while Brush Tool is open
        activePatchUid : '',                                                   // <-- '' starts a fresh patch on the next paint stroke; else edits/adds to this patch
        hoverPatchUid  : '',                                                   // <-- Patch under the pointer, for subtle border highlight before right-click
        pendingPatchUid: '',                                                   // <-- Requested by OpenOn before Mount completes
        rightAt        : null,                                                 // <-- Right pointerdown coords, so right-drag pan never opens the patch menu
        contextBound   : false,
        regenTimer     : 0,
        ringAt         : null,                                                 // <-- World metres under the pointer, and the ring is drawn there
        ringNormal     : null,                                                 // <-- Surface normal under the pointer, for wall-aligned brush rings
        hoverAt        : 0,
        altHeld        : false,
        sliders        : {},                                                   // <-- The brush's sliders on the panel, by key
        adjust         : null,                                                 // <-- Live Photoshop-style brush size/falloff overlay state
        hudTimer       : 0,
        stroke         : null                                                  // <-- { uid, plops, dabs, eraseDabs, shade, startY, last, owed, spacing, rng, erasing, items, changed, skippedPathPlants, tickAt }
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Brush's Settings in the Project's Object
    // ------------------------------------------------------------
    function Na__VegBushTool__Brush() {
        return Na__VegRun__GetSceneData().Vegetation__SceneData__Tools.Vegetation__Tools__Brush;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does This Palette (or Active Patch) Brush onto Vertical Walls?
    // ------------------------------------------------------------
    function Na__VegBushTool__PaletteWallInfo(paletteUid) {
        const items = Na__VegRun__PaletteItems(paletteUid).filter((item) => item && item.recipe && item.weight > 0);
        let wallCount = 0, groundCount = 0;
        for (let i = 0; i < items.length; i++) {
            if (Na__VegData__IsWallRecipe(items[i].recipe)) wallCount++;
            else groundCount++;
        }
        return { isWall : wallCount > 0, mixed : wallCount > 0 && groundCount > 0, wallCount, groundCount };
    }
    function Na__VegBushTool__IsWallMode() {
        const state = Na__VegBushTool__State;
        const active = state.activePatchUid ? Na__VegBushTool__FindAnyPatch(state.activePatchUid) : null;
        if (active && active.Vegetation__Patch__Surface === 'Wall') return true;
        return Na__VegBushTool__PaletteWallInfo(Na__VegBushTool__Brush().Vegetation__Brush__PaletteUid).isWall;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Brush Limits and Gesture Tunables from Config
    // ------------------------------------------------------------
    function Na__VegBushTool__Limits() {
        const cfg = Na__VegShell__Config();
        const dev = (cfg && cfg.Vegetation__DevTools__Config) ? cfg.Vegetation__DevTools__Config : {};
        return {
            radiusMinMm        : dev.Vegetation__DevTools__BrushRadiusMinMm        || 200,
            radiusMaxMm        : dev.Vegetation__DevTools__BrushRadiusMaxMm        || 4000,
            radiusStepMm       : dev.Vegetation__DevTools__BrushRadiusStepMm       || 50,
            falloffStepPercent : dev.Vegetation__DevTools__BrushFalloffStepPercent || 5,
            dragPxPerDouble    : dev.Vegetation__DevTools__BrushDragPxPerDouble    || 180,
            dragFalloffPxSpan  : dev.Vegetation__DevTools__BrushDragFalloffPxSpan  || 220,
            hudHoldMs          : dev.Vegetation__DevTools__BrushHudHoldMs          || 1100
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a Brush Radius Slider Readout with Real Diameter
    // ------------------------------------------------------------
    function Na__VegBushTool__FormatRadius(radiusMm) {
        const r   = Math.round(radiusMm || 0);
        const dia = ((r * 2) / 1000).toFixed(2);
        return r + ' mm (' + dia + ' m dia)';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a Falloff Percentage with Plain Softness Word
    // ------------------------------------------------------------
    function Na__VegBushTool__FormatFalloff(falloffPercent) {
        const f = Na__VegBrush__ClampFalloff(falloffPercent);
        const word = f <= 0 ? 'Hard' : (f <= 25 ? 'Crisp' : (f <= 60 ? 'Soft' : 'Feather'));
        return f + '% (' + word + ')';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Snapshot of Active Palette Items for the Graphic Brush Preview
    // ------------------------------------------------------------
    function Na__VegBushTool__PalettePreviewItems() {
        const brush = Na__VegBushTool__Brush();
        const raw   = Na__VegRun__PaletteItems(brush.Vegetation__Brush__PaletteUid);
        const out   = [];
        raw.forEach((item, index) => {
            if (!item || !(item.weight > 0)) return;
            const size = item.recipe && item.recipe.Asset__Size ? item.recipe.Asset__Size : null;
            const isWallItem = Na__VegData__IsWallRecipe(item.recipe);
            out.push({
                weight  : item.weight,
                scale   : item.scale > 0 ? item.scale : 1,
                widthMm : size ? size.Size__WidthMm : 720,
                depthMm : size ? (isWallItem ? size.Size__HeightMm : size.Size__DepthMm) : 720,
                index   : index
            });
        });
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Refresh the Graphic Brush Card If Mounted
    // ------------------------------------------------------------
    function Na__VegBushTool__RefreshWidget() {
        const widget = Na__VegBushTool__State.configWidget;
        if (widget && typeof widget.update === 'function') widget.update();
        Na__VegPalUi__RefreshPreviews(false);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply a New Brush Radius and Sync Panel + Overlay
    // ------------------------------------------------------------
    function Na__VegBushTool__SetRadiusMm(radiusMm, snapStepMm) {
        const limits = Na__VegBushTool__Limits();
        const step   = snapStepMm > 0 ? snapStepMm : limits.radiusStepMm;
        const snapped = Math.round((Number(radiusMm) || limits.radiusMinMm) / step) * step;
        const clamped = Math.max(limits.radiusMinMm, Math.min(limits.radiusMaxMm, snapped));
        const brush   = Na__VegBushTool__Brush();
        if (brush.Vegetation__Brush__RadiusMm === clamped) return clamped;
        Na__VegShell__BeforeChange('brush-Vegetation__Brush__RadiusMm');
        brush.Vegetation__Brush__RadiusMm = clamped;
        if (Na__VegBushTool__State.sliders.Vegetation__Brush__RadiusMm) {
            Na__VegBushTool__State.sliders.Vegetation__Brush__RadiusMm.setValue(clamped);
        }
        Na__VegShell__MarkChanged();
        Na__VegBushTool__RefreshWidget();
        Na__VegTools__Repaint();
        return clamped;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply a New Brush Falloff and Sync Panel + Overlay
    // ------------------------------------------------------------
    function Na__VegBushTool__SetFalloffPercent(falloffPercent) {
        const clamped = Na__VegBrush__ClampFalloff(falloffPercent);
        const brush   = Na__VegBushTool__Brush();
        if (Na__VegBrush__ClampFalloff(brush.Vegetation__Brush__FalloffPercent) === clamped) return clamped;
        Na__VegShell__BeforeChange('brush-Vegetation__Brush__FalloffPercent');
        brush.Vegetation__Brush__FalloffPercent = clamped;
        if (Na__VegBushTool__State.sliders.Vegetation__Brush__FalloffPercent) {
            Na__VegBushTool__State.sliders.Vegetation__Brush__FalloffPercent.setValue(clamped);
        }
        Na__VegShell__MarkChanged();
        Na__VegBushTool__OnActiveRuleChanged();
        Na__VegBushTool__RefreshWidget();
        Na__VegTools__Repaint();
        return clamped;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clear Any Timed Brush Adjustment Overlay
    // ------------------------------------------------------------
    function Na__VegBushTool__ClearHudTimer() {
        if (Na__VegBushTool__State.hudTimer) {
            window.clearTimeout(Na__VegBushTool__State.hudTimer);
            Na__VegBushTool__State.hudTimer = 0;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve an Anchor Point in the Open 3D View for Panel Slider Previews
    // ------------------------------------------------------------
    function Na__VegBushTool__PanelPreviewAnchor() {
        const state   = Na__VegBushTool__State;
        const context = state.context;
        const canvas  = context && context.renderer ? context.renderer.domElement : null;
        if (!canvas) return { anchorWorld : state.ringAt, anchorScreen : null };
        const rect    = canvas.getBoundingClientRect();
        const midX    = Math.round(rect.left + Na__VegBushTool__PANEL_CLEAR_PX + Math.max(80, (rect.width - Na__VegBushTool__PANEL_CLEAR_PX) * 0.5));
        const midY    = Math.round(rect.top + (rect.height * 0.54));
        const hit     = Na__VegPick__AtPointer(midX, midY);
        if (hit && hit.point) {
            return { anchorWorld : hit.point.clone(), anchorScreen : { x : midX - rect.left, y : midY - rect.top } };
        }
        if (state.ringAt) {
            return { anchorWorld : state.ringAt.clone(), anchorScreen : { x : midX - rect.left, y : midY - rect.top } };
        }
        return { anchorWorld : null, anchorScreen : { x : midX - rect.left, y : midY - rect.top } };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show the Photoshop-Style Viewport Adjustment Overlay
    // ------------------------------------------------------------
    function Na__VegBushTool__ShowAdjustHud(kind, options) {
        const state  = Na__VegBushTool__State;
        const opts   = options || {};
        const limits = Na__VegBushTool__Limits();
        Na__VegBushTool__ClearHudTimer();

        let anchorWorld  = opts.anchorWorld || null;
        let anchorScreen = opts.anchorScreen || null;
        if (!anchorWorld && !anchorScreen) {
            const resolved = Na__VegBushTool__PanelPreviewAnchor();
            anchorWorld  = resolved.anchorWorld;
            anchorScreen = resolved.anchorScreen;
        }

        state.adjust = {
            kind          : kind === 'falloff' ? 'falloff' : 'size',
            dragging      : opts.dragging === true,
            anchorWorld   : anchorWorld,
            anchorScreen  : anchorScreen,
            startX        : opts.startX || 0,
            startRadiusMm : opts.startRadiusMm || Na__VegBushTool__Brush().Vegetation__Brush__RadiusMm,
            startFalloff  : opts.startFalloff !== undefined ? opts.startFalloff : Na__VegBrush__ClampFalloff(Na__VegBushTool__Brush().Vegetation__Brush__FalloffPercent),
            hint          : opts.hint || ''
        };
        Na__VegTools__Repaint();

        if (!state.adjust.dragging) {
            const holdMs = opts.holdMs > 0 ? opts.holdMs : limits.hudHoldMs;
            state.hudTimer = window.setTimeout(() => {
                state.hudTimer = 0;
                if (state.adjust && !state.adjust.dragging) {
                    state.adjust = null;
                    Na__VegTools__Repaint();
                }
            }, holdMs);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is This Press or Drag Erasing?
    // ------------------------------------------------------------
    function Na__VegBushTool__IsErasing(event) {
        return Na__VegBushTool__State.erase || Na__ModelKeys__IsModifierHeld(event, Na__ModelKeys__TOOL.EraseHold);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Overlay Config Block from AppConfig
    // ------------------------------------------------------------
    function Na__VegBushTool__OverlayConfig() {
        const cfg = Na__VegShell__Config();
        return (cfg && cfg.Vegetation__BrushOverlay__Config) ? cfg.Vegetation__BrushOverlay__Config : {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Saved Patches List on the Open Project
    // ------------------------------------------------------------
    function Na__VegBushTool__PatchesList() {
        const sceneData = Na__VegRun__GetSceneData();
        if (!Array.isArray(sceneData.Vegetation__SceneData__Patches)) {
            sceneData.Vegetation__SceneData__Patches = [];
        }
        return sceneData.Vegetation__SceneData__Patches;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Count Plants Belonging to One Patch / Stroke
    // ------------------------------------------------------------
    function Na__VegBushTool__PatchPlantCount(uid) {
        if (!uid) return 0;
        const plops = Na__VegRun__GetSceneData().Vegetation__SceneData__Plops || [];
        let count = 0;
        for (let i = 0; i < plops.length; i++) {
            if (plops[i].Vegetation__Plop__StrokeUid === uid) count++;
        }
        return count;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Estimate an Editable Patch Record for an Older Legacy Brush Stroke
    // ------------------------------------------------------------
    // Never written into sceneData until the user actually edits it, so merely viewing an
    // existing project never marks it unsaved.
    // ------------------------------------------------------------
    function Na__VegBushTool__BuildVirtualLegacyPatch(uid, strokePlops) {
        const sceneData  = Na__VegRun__GetSceneData();
        const brush      = Na__VegBushTool__Brush();
        const overlayCfg = Na__VegBushTool__OverlayConfig();
        const shades     = Array.isArray(overlayCfg.Vegetation__BrushOverlay__Shades) ? overlayCfg.Vegetation__BrushOverlay__Shades.length : 8;
        const marks      = Na__VegPatch__EstimateMarksFromPlops(strokePlops, Na__VegRun__SizeOf);

        // PICK BEST MATCHING PALETTE | Prefer a project palette holding all assets in the stroke
        const assetIds = new Set(strokePlops.map((p) => p.Vegetation__Plop__AssetId));
        const palettes = sceneData.Vegetation__SceneData__Palettes || [];
        let paletteUid = brush.Vegetation__Brush__PaletteUid || (palettes[0] ? palettes[0].Vegetation__Palette__Uid : '');
        let bestScore  = -1;
        for (let i = 0; i < palettes.length; i++) {
            const pal   = palettes[i];
            const items = (pal.Vegetation__Palette__Items || []).filter((item) => item.Vegetation__PaletteItem__Weight > 0);
            const palSet = new Set(items.map((item) => item.Vegetation__PaletteItem__AssetId));
            let matched = 0;
            assetIds.forEach((id) => { if (palSet.has(id)) matched++; });
            const score = (matched * 100) - Math.abs(palSet.size - assetIds.size);
            if (matched > 0 && score > bestScore) {
                bestScore  = score;
                paletteUid = pal.Vegetation__Palette__Uid;
            }
        }

        const firstScale = strokePlops[0] && strokePlops[0].Vegetation__Plop__Scale > 0 ? strokePlops[0].Vegetation__Plop__Scale : 1;
        const seed       = (strokePlops[0] && strokePlops[0].Vegetation__Plop__Seed) || 1;
        const firstWall  = strokePlops.find((p) => p && Array.isArray(p.Vegetation__Plop__WallNormal));
        const virtualBrush = Object.assign({}, brush, {
            Vegetation__Brush__PaletteUid : paletteUid,
            Vegetation__Brush__PlantScale : firstScale
        });
        const wallOpts = firstWall ? { surface : 'Wall', wallNormal : firstWall.Vegetation__Plop__WallNormal } : null;
        const record = Na__VegPatch__CreateRecord(uid, virtualBrush, seed, shades, marks, wallOpts);
        record._isLegacy = true;
        return record;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Every Painted Patch: Saved Patches Plus Estimated Legacy Strokes
    // ------------------------------------------------------------
    function Na__VegBushTool__AllPatches() {
        const sceneData = Na__VegRun__GetSceneData();
        const saved     = Na__VegBushTool__PatchesList();
        const savedIds  = new Set(saved.map((p) => p.Vegetation__Patch__Uid));
        const legacyMap = new Map();
        (sceneData.Vegetation__SceneData__Plops || []).forEach((plop) => {
            const uid = plop.Vegetation__Plop__StrokeUid;
            if (!uid || uid === Na__VegBushTool__TEST_ROW || savedIds.has(uid)) return;
            if (!legacyMap.has(uid)) legacyMap.set(uid, []);
            legacyMap.get(uid).push(plop);
        });
        const out = saved.slice();
        legacyMap.forEach((strokePlops, uid) => {
            out.push(Na__VegBushTool__BuildVirtualLegacyPatch(uid, strokePlops));
        });
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find a Saved or Estimated Legacy Patch by Uid
    // ------------------------------------------------------------
    function Na__VegBushTool__FindAnyPatch(uid) {
        if (!uid) return null;
        return Na__VegBushTool__AllPatches().find((p) => p.Vegetation__Patch__Uid === uid) || null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Promote an Estimated Legacy Patch into sceneData When First Edited
    // ------------------------------------------------------------
    function Na__VegBushTool__EnsureSavedPatch(uid) {
        if (!uid) return null;
        const sceneData = Na__VegRun__GetSceneData();
        const existing  = Na__VegData__FindPatch(sceneData, uid);
        if (existing) return existing;
        const found = Na__VegBushTool__FindAnyPatch(uid);
        if (!found) return null;
        const saved = Object.assign({}, found);
        delete saved._isLegacy;
        Na__VegBushTool__PatchesList().push(saved);
        return saved;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Sync Current Brush Planting Rules onto a Saved Patch
    // ------------------------------------------------------------
    function Na__VegBushTool__CopyBrushToPatch(patch) {
        if (!patch) return;
        const brush = Na__VegBushTool__Brush();
        patch.Vegetation__Patch__PaletteUid            = brush.Vegetation__Brush__PaletteUid;
        patch.Vegetation__Patch__PlantScale            = brush.Vegetation__Brush__PlantScale > 0 ? brush.Vegetation__Brush__PlantScale : 1;
        patch.Vegetation__Patch__DensityPerSquareM     = brush.Vegetation__Brush__DensityPerSquareM;
        patch.Vegetation__Patch__MinSpacingMm          = brush.Vegetation__Brush__MinSpacingMm;
        patch.Vegetation__Patch__FalloffPercent        = Na__VegBrush__ClampFalloff(brush.Vegetation__Brush__FalloffPercent);
        patch.Vegetation__Patch__RotationVariationDeg  = brush.Vegetation__Brush__RotationVariationDeg;
        patch.Vegetation__Patch__ScaleVariationPercent = brush.Vegetation__Brush__ScaleVariationPercent;
        patch.Vegetation__Patch__MaxSlopeDeg           = brush.Vegetation__Brush__MaxSlopeDeg;
        patch.Vegetation__Patch__SameHeightOnly        = brush.Vegetation__Brush__SameHeightOnly === true;
        patch.Vegetation__Patch__SameHeightMm          = brush.Vegetation__Brush__SameHeightMm > 0 ? brush.Vegetation__Brush__SameHeightMm : 200;
        if (patch.Vegetation__Patch__Surface === 'Wall') {
            patch.Vegetation__Patch__SameWallPlaneOnly    = brush.Vegetation__Brush__SameWallPlaneOnly !== false;
            patch.Vegetation__Patch__WallPlaneToleranceMm = brush.Vegetation__Brush__WallPlaneToleranceMm > 0 ? brush.Vegetation__Brush__WallPlaneToleranceMm : 180;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep the 3D Layer-1 Muted Green Patch Overlays in Step
    // ------------------------------------------------------------
    function Na__VegBushTool__SyncOverlay() {
        const state = Na__VegBushTool__State;
        if (!state.context) return;
        const overlayCfg = Na__VegBushTool__OverlayConfig();
        Na__VegPatchOverlay__Initialize(state.context, overlayCfg);
        const isOpen = Na__VegTools__Current() === Na__VegBushTool__Tool;
        Na__VegPatchOverlay__Sync(Na__VegBushTool__AllPatches(), {
            visible   : isOpen && state.showOverlay === true,
            activeUid : state.activePatchUid,
            hoverUid  : state.hoverPatchUid,
            config    : overlayCfg
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cancel Any Queued Live Patch Regeneration
    // ------------------------------------------------------------
    function Na__VegBushTool__ClearRegenTimer() {
        if (Na__VegBushTool__State.regenTimer) {
            window.clearTimeout(Na__VegBushTool__State.regenTimer);
            Na__VegBushTool__State.regenTimer = 0;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Repopulate One Patch Live from Its Saved Area, Rules and Seed
    // ------------------------------------------------------------
    async function Na__VegBushTool__RegeneratePatchNow(uid) {
        const patch = Na__VegBushTool__EnsureSavedPatch(uid);
        if (!patch) return;
        const overlayCfg = Na__VegBushTool__OverlayConfig();
        await Na__VegBushTool__ReadPaletteRecipes();
        const items = Na__VegRun__PaletteItems(patch.Vegetation__Patch__PaletteUid).filter((item) => item.recipe && item.weight > 0);
        const sceneData = Na__VegRun__GetSceneData();
        const keptPlops = sceneData.Vegetation__SceneData__Plops.filter((plop) => plop.Vegetation__Plop__StrokeUid !== uid);

        // SPACING GRID OF EVERY OTHER PLANT | Paths plus all other patches and singles
        const isWall  = patch.Vegetation__Patch__Surface === 'Wall';
        const activeItems = isWall ? items.filter((item) => Na__VegData__IsWallRecipe(item.recipe)) : items;
        const spacing = Na__VegBrush__CreateSpacing(patch.Vegetation__Patch__MinSpacingMm, isWall);
        keptPlops.forEach((plop) => {
            const p = plop.Vegetation__Plop__PositionMm;
            spacing.add(p[0], p[1], p[2]);
        });
        Na__VegRun__WantedPlants().forEach((plop) => {
            if (!plop.Vegetation__Plop__PathUid) return;
            const p = plop.Vegetation__Plop__PositionMm;
            spacing.add(p[0], p[1], p[2]);
        });

        // UPDATE OVERLAY FIRST SO MAX-SLOPE, SAME-HEIGHT OR WALL TOLERANCE CHANGES REBUILD THE SURFACE
        Na__VegBushTool__SyncOverlay();
        const surface = Na__VegPatchOverlay__GetSurface(patch, overlayCfg);
        const generated = [];
        let freshPlops = [];
        if (activeItems.length > 0 && surface && surface.cells.length > 0) {
            const rng = Na__VegRand__Create(patch.Vegetation__Patch__Seed || 1);
            freshPlops = Na__VegPatch__Populate(
                patch,
                activeItems,
                surface,
                spacing,
                rng,
                () => {
                    const next = Na__VegData__NextUid('A', keptPlops.concat(generated), 'Vegetation__Plop__Uid');
                    generated.push({ Vegetation__Plop__Uid : next });
                    return next;
                },
                isWall ? Na__VegPatchOverlay__SampleWallSurface : Na__VegPatchOverlay__SampleSurface,
                {
                    maxPlants : overlayCfg.Vegetation__BrushOverlay__MaxPlantsPerPatch || 600,
                    reachYMm  : Na__VegBushTool__REACH_Y_MM
                }
            );
        }

        sceneData.Vegetation__SceneData__Plops = keptPlops.concat(freshPlops);
        Na__VegShell__MarkChanged();
        await Na__VegRun__PinInUse();
        await Na__VegRun__SyncPlants();
        Na__VegBushTool__PaintPatchBar();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Rule Slider or Palette Changed While Editing an Active Patch
    // ------------------------------------------------------------
    function Na__VegBushTool__OnActiveRuleChanged(immediate) {
        const state = Na__VegBushTool__State;
        if (!state.activePatchUid) return;
        const patch = Na__VegBushTool__EnsureSavedPatch(state.activePatchUid);
        if (!patch) return;
        Na__VegBushTool__CopyBrushToPatch(patch);
        Na__VegBushTool__ClearRegenTimer();
        const uid = state.activePatchUid;
        if (immediate === true) {
            Na__VegBushTool__RegeneratePatchNow(uid);
            return;
        }
        state.regenTimer = window.setTimeout(() => {
            state.regenTimer = 0;
            if (Na__VegBushTool__State.activePatchUid === uid) {
                Na__VegBushTool__RegeneratePatchNow(uid);
            }
        }, Na__VegBushTool__REGEN_DEBOUNCE);
    }
    // ------------------------------------------------------------


    // FUNCTION | Switch the Brush Tool onto Editing a Previous Painted Patch
    // ------------------------------------------------------------
    async function Na__VegBushTool__SelectPatch(uid) {
        const state = Na__VegBushTool__State;
        const patch = Na__VegBushTool__FindAnyPatch(uid);
        if (!patch) return;
        Na__VegBushTool__ClearRegenTimer();
        state.activePatchUid = patch.Vegetation__Patch__Uid;
        Na__VegPatch__CopyRulesToBrush(patch, Na__VegBushTool__Brush());
        await Na__VegBushTool__ReadPaletteRecipes();
        Na__VegBushTool__PaintPanel();
        Na__VegBushTool__SyncOverlay();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // FUNCTION | Finish Editing the Current Patch and Ready a Fresh One
    // ------------------------------------------------------------
    function Na__VegBushTool__StartNewPatch() {
        const state = Na__VegBushTool__State;
        Na__VegBushTool__ClearRegenTimer();
        state.activePatchUid = '';
        Na__VegBushTool__PaintPanel();
        Na__VegBushTool__SyncOverlay();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // FUNCTION | Reroll a Painted Patch's Seed and Repopulate Its Area
    // ------------------------------------------------------------
    async function Na__VegBushTool__NewSeedFor(uid) {
        const targetUid = uid || Na__VegBushTool__State.activePatchUid;
        if (!targetUid) return;
        Na__VegShell__BeforeChange('');
        const patch = Na__VegBushTool__EnsureSavedPatch(targetUid);
        if (!patch) return;
        patch.Vegetation__Patch__Seed = Math.floor(Math.random() * Na__VegBushTool__SEED_RANGE) || 1;
        if (targetUid === Na__VegBushTool__State.activePatchUid) {
            Na__VegBushTool__CopyBrushToPatch(patch);
        }
        await Na__VegBushTool__RegeneratePatchNow(targetUid);
    }
    // ------------------------------------------------------------


    // FUNCTION | Delete a Painted Patch and All Its Plants in One Undo Step
    // ------------------------------------------------------------
    async function Na__VegBushTool__DeletePatch(uid) {
        const targetUid = uid || Na__VegBushTool__State.activePatchUid;
        if (!targetUid) return;
        const state     = Na__VegBushTool__State;
        const sceneData = Na__VegRun__GetSceneData();
        Na__VegBushTool__ClearRegenTimer();
        Na__VegShell__BeforeChange('');
        sceneData.Vegetation__SceneData__Plops = sceneData.Vegetation__SceneData__Plops.filter((plop) => plop.Vegetation__Plop__StrokeUid !== targetUid);
        sceneData.Vegetation__SceneData__Patches = Na__VegBushTool__PatchesList().filter((patch) => patch.Vegetation__Patch__Uid !== targetUid);
        if (state.activePatchUid === targetUid) state.activePatchUid = '';
        if (state.hoverPatchUid === targetUid) state.hoverPatchUid = '';
        Na__VegShell__MarkChanged();
        await Na__VegRun__SyncPlants();
        Na__VegBushTool__SyncOverlay();
        Na__VegBushTool__PaintPanel();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // FUNCTION | Frame the Camera onto a Painted Patch
    // ------------------------------------------------------------
    function Na__VegBushTool__FocusPatch(uid) {
        const state   = Na__VegBushTool__State;
        const context = state.context;
        if (!context || !context.camera || !context.controls) return;
        const patch = Na__VegBushTool__FindAnyPatch(uid);
        if (!patch) return;

        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        const plops = (Na__VegRun__GetSceneData().Vegetation__SceneData__Plops || []).filter((p) => p.Vegetation__Plop__StrokeUid === uid);
        if (plops.length > 0) {
            plops.forEach((plop) => {
                const pos   = plop.Vegetation__Plop__PositionMm;
                const size  = Na__VegRun__SizeOf(plop);
                const reach = Math.max(size[0], size[1]);
                const isWallPlop = Array.isArray(plop.Vegetation__Plop__WallNormal);
                minX = Math.min(minX, pos[0] - reach); maxX = Math.max(maxX, pos[0] + reach);
                minY = Math.min(minY, isWallPlop ? pos[1] - size[2] / 2 : pos[1]);
                maxY = Math.max(maxY, isWallPlop ? pos[1] + size[2] / 2 : pos[1] + size[2]);
                minZ = Math.min(minZ, pos[2] - reach); maxZ = Math.max(maxZ, pos[2] + reach);
            });
        } else {
            const bounds = Na__VegPatch__MarksBounds(patch.Vegetation__Patch__Marks);
            if (!bounds) return;
            const firstPos = (patch.Vegetation__Patch__Marks || []).find((m) => m && m[3] > 0);
            const yMm = firstPos ? firstPos[1] : 0;
            minX = bounds.minX; maxX = bounds.maxX;
            minY = patch.Vegetation__Patch__Surface === 'Wall' ? bounds.minY : yMm;
            maxY = patch.Vegetation__Patch__Surface === 'Wall' ? bounds.maxY : yMm + 1000;
            minZ = bounds.minZ; maxZ = bounds.maxZ;
        }
        const radius = Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2000;
        const reachM = Math.max(Na__VegBushTool__FOCUS_MIN_M, radius * Na__VegBushTool__FOCUS_FACTOR);
        const offset = context.camera.position.clone().sub(context.controls.target).setLength(reachM);
        context.controls.target.set((minX + maxX) / 2000, (minY + maxY) / 2000, (minZ + maxZ) / 2000);
        context.camera.position.copy(context.controls.target).add(offset);
        context.controls.update();
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Which Painted Patch Contains a World Point (Topmost First)?
    // ------------------------------------------------------------
    function Na__VegBushTool__PatchAtPoint(worldPoint) {
        if (!worldPoint) return null;
        const ptMm    = [worldPoint.x * 1000, worldPoint.y * 1000, worldPoint.z * 1000];
        const patches = Na__VegBushTool__AllPatches();
        for (let i = patches.length - 1; i >= 0; i--) {
            if (Na__VegPatch__MarksContainPoint(patches[i].Vegetation__Patch__Marks, ptMm, Na__VegBushTool__REACH_Y_MM, patches[i].Vegetation__Patch__Surface === 'Wall')) {
                return patches[i];
            }
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Which Painted Patch Is Under a Pointer Event?
    // ------------------------------------------------------------
    // Checks both the ground footprint AND brushed plant canopies so right-clicking
    // either the green wash or a bush standing inside it finds that patch cleanly.
    // ------------------------------------------------------------
    function Na__VegBushTool__PatchAtEvent(event) {
        const surface = Na__VegPick__AtPointer(event.clientX, event.clientY);
        const ray     = Na__VegPick__RayAt(event.clientX, event.clientY);
        const layer   = Na__VegRun__GetLayer();
        let plantPatch = null;

        if (ray && layer) {
            const hit = layer.pick(ray.origin, ray.direction);
            if (hit && hit.strokeUid && hit.strokeUid !== Na__VegBushTool__TEST_ROW) {
                let occluded = false;
                if (surface) {
                    const plop = (Na__VegRun__GetSceneData().Vegetation__SceneData__Plops || []).find((p) => p.Vegetation__Plop__Uid === hit.uid);
                    if (plop) {
                        const at     = plop.Vegetation__Plop__PositionMm;
                        const size   = Na__VegRun__SizeOf(plop);
                        const middle = Math.hypot(at[0] / 1000 - ray.origin.x, (at[1] + size[2] / 2) / 1000 - ray.origin.y, at[2] / 1000 - ray.origin.z);
                        const reach  = Math.max(size[0], size[1], size[2]) / 2000;
                        if (surface.point.distanceTo(ray.origin) < middle - reach - Na__VegBushTool__BEHIND_M) occluded = true;
                    }
                }
                if (!occluded) plantPatch = Na__VegBushTool__FindAnyPatch(hit.strokeUid);
            }
        }

        if (plantPatch) return plantPatch;
        return surface ? Na__VegBushTool__PatchAtPoint(surface.point) : null;
    }
    // ------------------------------------------------------------


    // HANDLERS | Right-Click on a Painted Patch While the Brush Tool Is Armed
    // ------------------------------------------------------------
    // Respects RightClickSlopPx so right-drag pan stays completely undisturbed.
    // ------------------------------------------------------------
    function Na__VegBushTool__OnRightDown(event) {
        if (event.button === 2) {
            Na__VegBushTool__State.rightAt = { x : event.clientX, y : event.clientY };
        }
    }
    function Na__VegBushTool__OnContextMenu(event) {
        const state = Na__VegBushTool__State;
        const from  = state.rightAt;
        state.rightAt = null;
        if (Na__VegTools__Current() !== Na__VegBushTool__Tool) return;
        const dev  = Na__VegShell__Config().Vegetation__DevTools__Config;
        const slop = dev && Number.isFinite(dev.Vegetation__DevTools__RightClickSlopPx) ? dev.Vegetation__DevTools__RightClickSlopPx : 4;
        if (from && (Math.abs(event.clientX - from.x) > slop || Math.abs(event.clientY - from.y) > slop)) return;

        const patch = Na__VegBushTool__PatchAtEvent(event);
        if (!patch) return;
        event.preventDefault();
        event.stopImmediatePropagation();                                      // <-- TrueVision: its model menu must not open over this one

        const uid       = patch.Vegetation__Patch__Uid;
        const name      = Na__VegPatch__DisplayName(patch, uid);
        const count     = Na__VegBushTool__PatchPlantCount(uid);
        const isCurrent = state.activePatchUid === uid;

        // WHO ADDED IT AND WHEN | Patch owner first, falling back to first plop for legacy strokes
        const work = Na__VegData__Work();
        let ownerKey = 'patch:' + uid;
        let onServer = Na__VegData__IsOnServer('patch', uid);
        if (!onServer && patch._isLegacy) {
            const firstPlop = (Na__VegRun__GetSceneData().Vegetation__SceneData__Plops || []).find((p) => p.Vegetation__Plop__StrokeUid === uid);
            if (firstPlop) {
                ownerKey = 'plop:' + firstPlop.Vegetation__Plop__Uid;
                onServer = Na__VegData__IsOnServer('plop', firstPlop.Vegetation__Plop__Uid);
            }
        }
        const owner = Na__SceneChanges__OwnerLines(work.summary, ownerKey, work.me && work.me.code, onServer);

        const rows = [];
        if (isCurrent) {
            rows.push({ id : 'naVegPatchMenuNew', label : 'Finish and start new patch', action : Na__VegBushTool__StartNewPatch });
        } else {
            rows.push({ id : 'naVegPatchMenuEdit', label : 'Edit painted patch', hint : 'shape & rules', action : () => Na__VegBushTool__SelectPatch(uid) });
        }
        rows.push({ id : 'naVegPatchMenuSeed', label : 'Regenerate (new seed)', action : () => Na__VegBushTool__NewSeedFor(uid) });
        rows.push({ id : 'naVegPatchMenuFocus', label : 'Focus view', action : () => Na__VegBushTool__FocusPatch(uid) });

        Na__EntPopup__Open({
            title    : name + ' (' + count + (count === 1 ? ' plant)' : ' plants)'),
            owner,
            x        : event.clientX,
            y        : event.clientY,
            rows,
            swaps    : [],
            lastRows : [
                { id : 'naVegPatchMenuDelete', label : 'Delete painted patch', danger : true, action : () => Na__VegBushTool__DeletePatch(uid) }
            ]
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Attach or Detach the Canvas Right-Click Listener
    // ------------------------------------------------------------
    function Na__VegBushTool__BindContextMenu(on) {
        const state  = Na__VegBushTool__State;
        const canvas = state.context && state.context.renderer ? state.context.renderer.domElement : null;
        if (!canvas || state.contextBound === on) return;
        state.contextBound = on;
        const way = on ? 'addEventListener' : 'removeEventListener';
        canvas[way]('pointerdown', Na__VegBushTool__OnRightDown);
        canvas[way]('contextmenu', Na__VegBushTool__OnContextMenu, true);      // <-- Capture: heard before TrueVision's model menu
        if (!on) Na__EntPopup__Close();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | A Stroke
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Grid Holding Everything Already Planted
    // ------------------------------------------------------------
    function Na__VegBushTool__SpacingNow(brush, is3D) {
        const spacing = Na__VegBrush__CreateSpacing(brush.Vegetation__Brush__MinSpacingMm, is3D === true);
        Na__VegRun__WantedPlants().forEach((plop) => {
            const p = plop.Vegetation__Plop__PositionMm;
            spacing.add(p[0], p[1], p[2]);
        });
        return spacing;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Plant What Is Owed Round a Point
    // ------------------------------------------------------------
    function Na__VegBushTool__Stamp(stroke, centreMm) {
        const brush   = Na__VegBushTool__Brush();
        const radius  = brush.Vegetation__Brush__RadiusMm;
        const falloff = Na__VegBrush__ClampFalloff(brush.Vegetation__Brush__FalloffPercent);
        const minGap  = brush.Vegetation__Brush__MinSpacingMm;
        const cosMax  = Math.cos((brush.Vegetation__Brush__MaxSlopeDeg * Math.PI) / 180);
        const sameH   = brush.Vegetation__Brush__SameHeightOnly === true;
        const heightT = brush.Vegetation__Brush__SameHeightMm;
        const sceneData = Na__VegRun__GetSceneData();

        while (stroke.owed >= 1) {
            let planted = false;
            for (let attempt = 0; attempt < Na__VegBushTool__TRIES_A_PLANT && !planted; attempt++) {
                const spot = Na__VegBrush__SpotInDisc(stroke.rng, radius, falloff);
                const xMm = centreMm[0] + spot.dx, zMm = centreMm[2] + spot.dz;
                const hit = Na__VegPick__Under(xMm / 1000, centreMm[1] / 1000, zMm / 1000);
                if (!hit || hit.normal.y < cosMax) continue;
                const yMm = hit.point.y * 1000;
                if (sameH && Math.abs(yMm - stroke.startY) > heightT) continue;
                if (!stroke.spacing.isFree(xMm, yMm, zMm, minGap, Na__VegBushTool__REACH_Y_MM)) continue;

                const item = Na__VegBrush__DrawItem(stroke.items, stroke.rng.next());
                if (!item || !item.recipe) break;
                const uid = Na__VegData__NextUid('A', sceneData.Vegetation__SceneData__Plops.concat(stroke.plops), 'Vegetation__Plop__Uid');
                stroke.plops.push(Na__VegBrush__MakePlop(item, [xMm, yMm, zMm], brush, stroke.rng, uid, stroke.uid));
                stroke.spacing.add(xMm, yMm, zMm);
                planted = true;
            }
            stroke.owed -= 1;                                                  // <-- Owed whether it landed or not: a full bed must not pile up debts
        }
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Take Out What the Brush Passes Over (Respecting Falloff)
    // ------------------------------------------------------------
    function Na__VegBushTool__EraseAt(stroke, centreMm, isWallHit) {
        const brush    = Na__VegBushTool__Brush();
        const radius   = brush.Vegetation__Brush__RadiusMm;
        const falloff  = Na__VegBrush__ClampFalloff(brush.Vegetation__Brush__FalloffPercent);
        const radiusSq = radius * radius;
        const use3D    = isWallHit === true;
        const inRing = (p) => {
            const dx = p[0] - centreMm[0], dy = p[1] - centreMm[1], dz = p[2] - centreMm[2];
            if (use3D) return dx * dx + dy * dy + dz * dz <= radiusSq;
            return dx * dx + dz * dz <= radiusSq && Math.abs(dy) <= Na__VegBushTool__REACH_Y_MM;
        };
        const shouldRemove = (p) => {
            const dx = p[0] - centreMm[0], dy = p[1] - centreMm[1], dz = p[2] - centreMm[2];
            const distSq = use3D ? (dx * dx + dy * dy + dz * dz) : (dx * dx + dz * dz);
            if (distSq > radiusSq || (!use3D && Math.abs(dy) > Na__VegBushTool__REACH_Y_MM)) return false;
            if (falloff <= 0) return true;
            const normDist = radius > 0 ? Math.sqrt(distSq) / radius : 0;
            const weight   = Na__VegBrush__FalloffWeight(normDist, falloff);
            if (weight >= 0.999) return true;                                  // <-- Inside the solid core: always erased
            return stroke.rng.next() < weight;                                 // <-- Outer feathered skirt: thins smoothly
        };
        const sceneData = Na__VegRun__GetSceneData();
        const before = sceneData.Vegetation__SceneData__Plops.length;
        sceneData.Vegetation__SceneData__Plops = sceneData.Vegetation__SceneData__Plops.filter((plop) => !shouldRemove(plop.Vegetation__Plop__PositionMm));
        if (sceneData.Vegetation__SceneData__Plops.length !== before) {
            stroke.changed = true;
            Na__VegRun__SyncPlants();
        }
        if (!stroke.skippedPathPlants) {
            stroke.skippedPathPlants = Na__VegRun__WantedPlants().some((plop) => plop.Vegetation__Plop__PathUid && inRing(plop.Vegetation__Plop__PositionMm));
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Brush Has Reached a New Point
    // ------------------------------------------------------------
    function Na__VegBushTool__AdvanceTo(stroke, event) {
        const hit = Na__VegPick__AtPointer(event.clientX, event.clientY);
        if (!hit) return;
        Na__VegBushTool__State.ringAt     = hit.point;
        Na__VegBushTool__State.ringNormal = hit.normal;
        const centreMm = [hit.point.x * 1000, hit.point.y * 1000, hit.point.z * 1000];
        const brush    = Na__VegBushTool__Brush();
        const radius   = brush.Vegetation__Brush__RadiusMm;
        const falloff  = Na__VegBrush__ClampFalloff(brush.Vegetation__Brush__FalloffPercent);
        const hitIsWall = Na__VegBrush__IsWallNormal(hit.normal);

        if (stroke.erasing) {
            if (stroke.last) {
                const travelled = hitIsWall
                    ? Math.hypot(centreMm[0] - stroke.last[0], centreMm[1] - stroke.last[1], centreMm[2] - stroke.last[2])
                    : Math.hypot(centreMm[0] - stroke.last[0], centreMm[2] - stroke.last[2]);
                if (travelled < radius * Na__VegBushTool__STEP_SHARE) {
                    Na__VegTools__Repaint();
                    return;
                }
            }
            stroke.last = centreMm;
            if (hitIsWall) {
                const hn = Na__VegBrush__NormalArray(hit.normal);
                stroke.eraseDabs.push([Math.round(centreMm[0]), Math.round(centreMm[1]), Math.round(centreMm[2]), -Math.round(radius), hn[0], hn[1], hn[2]]);
            } else {
                stroke.eraseDabs.push([Math.round(centreMm[0]), Math.round(centreMm[1]), Math.round(centreMm[2]), -Math.round(radius)]);
            }
            Na__VegBushTool__EraseAt(stroke, centreMm, hitIsWall);
            Na__VegTools__Repaint();
            return;
        }

        const perMm2 = brush.Vegetation__Brush__DensityPerSquareM / 1000000;
        if (stroke.isWall) {
            if (!hitIsWall) {
                if (!stroke.last && !stroke.warnedNonWall) {
                    stroke.warnedNonWall = true;
                    Na__VegShell__Toast('Wall Vines attach to vertical walls. Drag across a wall facade.', false);
                }
                Na__VegTools__Repaint();
                return;
            }
            const hn       = Na__VegBrush__NormalArray(hit.normal);
            const sameWall = brush.Vegetation__Brush__SameWallPlaneOnly !== false;
            const wallTol  = brush.Vegetation__Brush__WallPlaneToleranceMm > 0 ? brush.Vegetation__Brush__WallPlaneToleranceMm : 180;
            if (!stroke.last) {
                stroke.wallNormal = hn;
                stroke.wallOrigin = centreMm.slice();
                stroke.owed      += perMm2 * Math.PI * radius * radius * Na__VegBrush__EffectiveAreaFactor(falloff);
            } else {
                if (sameWall && stroke.wallNormal) {
                    const dot = hn[0] * stroke.wallNormal[0] + hn[1] * stroke.wallNormal[1] + hn[2] * stroke.wallNormal[2];
                    const dW  = Math.abs(
                        (centreMm[0] - stroke.wallOrigin[0]) * stroke.wallNormal[0]
                        + (centreMm[1] - stroke.wallOrigin[1]) * stroke.wallNormal[1]
                        + (centreMm[2] - stroke.wallOrigin[2]) * stroke.wallNormal[2]
                    );
                    if (dot < Na__VegBrush__WALL_SAME_DOT || dW > wallTol * 1.5) {
                        Na__VegTools__Repaint();                               // <-- Slipped into a window recess or round a corner: stay on starting wall
                        return;
                    }
                }
                const travelled = Math.hypot(centreMm[0] - stroke.last[0], centreMm[1] - stroke.last[1], centreMm[2] - stroke.last[2]);
                if (travelled < radius * Na__VegBushTool__STEP_SHARE) {
                    Na__VegTools__Repaint();
                    return;
                }
                stroke.owed += perMm2 * travelled * radius * 2 * Na__VegBrush__EffectiveWidthFactor(falloff);
            }
            stroke.last = centreMm;
            stroke.dabs.push([Math.round(centreMm[0]), Math.round(centreMm[1]), Math.round(centreMm[2]), Math.round(radius), hn[0], hn[1], hn[2]]);
            Na__VegTools__Repaint();                                           // <-- Wall vines grow one unified vertical stem network on release
            return;
        }

        const sameH   = brush.Vegetation__Brush__SameHeightOnly === true;
        const heightT = brush.Vegetation__Brush__SameHeightMm > 0 ? brush.Vegetation__Brush__SameHeightMm : 200;
        if (!stroke.last) {
            stroke.startY = centreMm[1];
            stroke.owed  += perMm2 * Math.PI * radius * radius * Na__VegBrush__EffectiveAreaFactor(falloff);   // <-- Effective area under falloff
        } else {
            if (sameH && Math.abs(centreMm[1] - stroke.startY) > heightT) {
                Na__VegTools__Repaint();                                       // <-- Slipped off a planter onto another level: leave it alone
                return;
            }
            const travelled = Math.hypot(centreMm[0] - stroke.last[0], centreMm[2] - stroke.last[2]);
            if (travelled < radius * Na__VegBushTool__STEP_SHARE) {
                Na__VegTools__Repaint();
                return;
            }
            stroke.owed += perMm2 * travelled * radius * 2 * Na__VegBrush__EffectiveWidthFactor(falloff);      // <-- Effective swept band under falloff
        }
        stroke.last = centreMm;
        stroke.dabs.push([Math.round(centreMm[0]), Math.round(centreMm[1]), Math.round(centreMm[2]), Math.round(radius)]);
        Na__VegBushTool__Stamp(stroke, centreMm);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Stroke Is Over: Plants Become Plants and the Painted Area Updates
    // ------------------------------------------------------------
    async function Na__VegBushTool__FinishStroke() {
        const state  = Na__VegBushTool__State;
        const stroke = state.stroke;
        state.stroke = null;
        if (!stroke) return;

        const sceneData  = Na__VegRun__GetSceneData();
        const overlayCfg = Na__VegBushTool__OverlayConfig();
        const shades     = Array.isArray(overlayCfg.Vegetation__BrushOverlay__Shades) ? overlayCfg.Vegetation__BrushOverlay__Shades.length : 8;

        if (stroke.erasing) {
            let carvedAny = false;
            const carvedWallUids = [];
            if (stroke.eraseDabs.length > 0) {
                const allPatches = Na__VegBushTool__AllPatches();
                allPatches.forEach((candidate) => {
                    const isWallPatch = candidate.Vegetation__Patch__Surface === 'Wall';
                    const overlapping = stroke.eraseDabs.filter((dab) => Na__VegPatch__MarksOverlapDisc(
                        candidate.Vegetation__Patch__Marks,
                        dab[0], dab[1], dab[2], Math.abs(dab[3]),
                        Na__VegBushTool__REACH_Y_MM,
                        isWallPatch
                    ));
                    if (overlapping.length === 0) return;

                    const uid       = candidate.Vegetation__Patch__Uid;
                    const remaining = Na__VegBushTool__PatchPlantCount(uid);
                    if (candidate._isLegacy && remaining === 0) return;        // <-- Fully erased legacy stroke leaves nothing behind

                    const saved = Na__VegBushTool__EnsureSavedPatch(uid);
                    if (!saved) return;
                    saved.Vegetation__Patch__Marks.push(...overlapping);
                    carvedAny = true;

                    // PRUNE COMPLETELY ERASED PATCHES | No invisible empty shell left behind
                    if (!Na__VegPatch__HasAnyPaintedArea(saved.Vegetation__Patch__Marks, Na__VegBushTool__REACH_Y_MM, isWallPatch) && (isWallPatch || remaining === 0)) {
                        sceneData.Vegetation__SceneData__Patches = Na__VegBushTool__PatchesList().filter((p) => p.Vegetation__Patch__Uid !== uid);
                        if (isWallPatch) {
                            sceneData.Vegetation__SceneData__Plops = sceneData.Vegetation__SceneData__Plops.filter((p) => p.Vegetation__Plop__StrokeUid !== uid);
                        }
                        if (state.activePatchUid === uid) state.activePatchUid = '';
                        if (state.hoverPatchUid === uid) state.hoverPatchUid = '';
                    } else if (isWallPatch) {
                        carvedWallUids.push(uid);
                    }
                });
            }

            if (stroke.changed || carvedAny) Na__VegShell__MarkChanged();
            if (stroke.skippedPathPlants) {
                Na__VegShell__Toast('A path\'s plants come from its rules, so they stay. Edit the path in the Line Tool, or bake it into single plants.', false);
            }
            for (let i = 0; i < carvedWallUids.length; i++) {
                await Na__VegBushTool__RegeneratePatchNow(carvedWallUids[i]);  // <-- Re-routes vertical stems cleanly around erased wall cutouts
            }
            await Na__VegRun__SyncPlants();
            Na__VegBushTool__SyncOverlay();
            Na__VegBushTool__PaintPatchBar();
            Na__VegTools__Repaint();
            return;
        }

        if (stroke.dabs.length > 0) {
            let patch = Na__VegData__FindPatch(sceneData, stroke.uid);
            if (!patch) {
                patch = Na__VegBushTool__EnsureSavedPatch(stroke.uid);
            }
            if (!patch) {
                const seed     = Math.floor(Math.random() * Na__VegBushTool__SEED_RANGE) || 1;
                const wallOpts = stroke.isWall ? { surface : 'Wall', wallNormal : stroke.wallNormal } : null;
                patch = Na__VegPatch__CreateRecord(stroke.uid, Na__VegBushTool__Brush(), seed, shades, [], wallOpts);
                Na__VegBushTool__PatchesList().push(patch);
            }
            patch.Vegetation__Patch__Marks.push(...stroke.dabs);
            state.activePatchUid = patch.Vegetation__Patch__Uid;
            if (stroke.isWall) {
                // GROW ONE CONTINUOUS VERTICAL STEM NETWORK ACROSS THE ENTIRE MERGED WALL PATCH
                Na__VegBushTool__CopyBrushToPatch(patch);
                await Na__VegBushTool__RegeneratePatchNow(patch.Vegetation__Patch__Uid);
            } else {
                if (stroke.plops.length > 0) {
                    sceneData.Vegetation__SceneData__Plops.push(...stroke.plops);
                }
                Na__VegShell__MarkChanged();
                await Na__VegRun__PinInUse();
                await Na__VegRun__SyncPlants();
                Na__VegBushTool__SyncOverlay();
                Na__VegBushTool__PaintPatchBar();
            }
        }
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Tool on the Model
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | The Tool Itself
    // ------------------------------------------------------------
    const Na__VegBushTool__Tool = {
        name           : 'bush',
        cursor         : 'crosshair',
        paintsWithLeft : true,

        wantsMiddlePress(event) {
            return event && event.shiftKey === true;                           // <-- Plain middle button orbits; Shift + MMB (and Ctrl + Shift + MMB) adjusts brush
        },

        onMiddlePress(event) {
            if (!event || event.shiftKey !== true) return false;
            const state  = Na__VegBushTool__State;
            const brush  = Na__VegBushTool__Brush();
            const kind   = (event.ctrlKey === true || event.metaKey === true) ? 'falloff' : 'size';
            const canvas = state.context && state.context.renderer ? state.context.renderer.domElement : null;
            const rect   = canvas ? canvas.getBoundingClientRect() : { left : 0, top : 0 };
            const hit    = Na__VegPick__AtPointer(event.clientX, event.clientY);
            if (hit && hit.point) state.ringAt = hit.point;

            Na__VegBushTool__ShowAdjustHud(kind, {
                dragging      : true,
                anchorWorld   : hit && hit.point ? hit.point.clone() : null,
                anchorScreen  : { x : event.clientX - rect.left, y : event.clientY - rect.top },
                startX        : event.clientX,
                startRadiusMm : brush.Vegetation__Brush__RadiusMm,
                startFalloff  : Na__VegBrush__ClampFalloff(brush.Vegetation__Brush__FalloffPercent),
                hint          : kind === 'falloff' ? 'Drag L/R for falloff  |  Release Ctrl for size' : 'Drag L/R for size  |  Hold Ctrl for falloff'
            });
            return true;
        },

        onWheel(event) {
            if (!event || event.shiftKey !== true) return false;               // <-- Plain wheel zooms the camera as usual
            const rawDelta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
            if (rawDelta === 0) return true;

            const state  = Na__VegBushTool__State;
            const brush  = Na__VegBushTool__Brush();
            const limits = Na__VegBushTool__Limits();
            const kind   = (event.ctrlKey === true || event.metaKey === true) ? 'falloff' : 'size';
            const dir    = rawDelta < 0 ? 1 : -1;
            const canvas = state.context && state.context.renderer ? state.context.renderer.domElement : null;
            const rect   = canvas ? canvas.getBoundingClientRect() : { left : 0, top : 0 };
            const hit    = Na__VegPick__AtPointer(event.clientX, event.clientY);
            if (hit && hit.point) state.ringAt = hit.point;

            if (kind === 'falloff') {
                const cur = Na__VegBrush__ClampFalloff(brush.Vegetation__Brush__FalloffPercent);
                Na__VegBushTool__SetFalloffPercent(cur + (dir * limits.falloffStepPercent));
            } else {
                const cur  = brush.Vegetation__Brush__RadiusMm;
                const step = Math.max(limits.radiusStepMm, Math.round((cur * 0.12) / limits.radiusStepMm) * limits.radiusStepMm);
                Na__VegBushTool__SetRadiusMm(cur + (dir * step), limits.radiusStepMm);
            }

            Na__VegBushTool__ShowAdjustHud(kind, {
                dragging     : false,
                anchorWorld  : hit && hit.point ? hit.point.clone() : null,
                anchorScreen : { x : event.clientX - rect.left, y : event.clientY - rect.top }
            });
            return true;
        },

        onPress(event) {
            const state = Na__VegBushTool__State;
            Na__VegBushTool__ClearHudTimer();
            state.adjust = null;
            const brush   = Na__VegBushTool__Brush();
            const rawItems = Na__VegRun__PaletteItems(brush.Vegetation__Brush__PaletteUid).filter((item) => item.recipe && item.weight > 0);
            const erasing = Na__VegBushTool__IsErasing(event);
            const wallInfo = Na__VegBushTool__PaletteWallInfo(brush.Vegetation__Brush__PaletteUid);
            const isWall  = !erasing && wallInfo.isWall;
            const items   = isWall ? rawItems.filter((item) => Na__VegData__IsWallRecipe(item.recipe)) : rawItems;
            if (!erasing && items.length === 0) {
                Na__VegShell__Toast('This palette has nothing to plant: give an item some probability.', true);
                return true;
            }

            Na__VegShell__BeforeChange('');
            const sceneData = Na__VegRun__GetSceneData();
            const existing  = (!erasing && state.activePatchUid) ? Na__VegBushTool__FindAnyPatch(state.activePatchUid) : null;
            const matchesSurface = existing && ((existing.Vegetation__Patch__Surface === 'Wall') === isWall);
            const targetUid = matchesSurface
                ? state.activePatchUid
                : Na__VegData__NextStrokeUid(sceneData.Vegetation__SceneData__Plops, Na__VegBushTool__PatchesList());
            state.stroke = {
                uid          : targetUid,
                isWall       : isWall,
                wallNormal   : null,
                wallOrigin   : null,
                warnedNonWall: false,
                plops        : [],
                dabs         : [],
                eraseDabs    : [],
                shade        : Na__VegPatch__ShadeOf(matchesSurface ? existing : targetUid, Na__VegBushTool__OverlayConfig()),
                startY       : 0,
                last         : null,
                owed         : 0,
                spacing      : Na__VegBushTool__SpacingNow(brush, isWall),
                rng          : Na__VegRand__Create(Math.floor(Math.random() * Na__VegBushTool__SEED_RANGE)),
                erasing,
                items,
                changed      : false,
                skippedPathPlants : false,
                tickAt       : 0
            };
            Na__VegBushTool__AdvanceTo(state.stroke, event);
            return true;                                                       // <-- Taken: the left button paints
        },

        onDrag(event) {
            const state = Na__VegBushTool__State;
            if (state.adjust && state.adjust.dragging) {
                const brush    = Na__VegBushTool__Brush();
                const limits   = Na__VegBushTool__Limits();
                const wantKind = (event.ctrlKey === true || event.metaKey === true) ? 'falloff' : 'size';
                if (wantKind !== state.adjust.kind) {                          // <-- Seamless switch if Ctrl is pressed or released mid-drag
                    state.adjust.kind          = wantKind;
                    state.adjust.startX        = event.clientX;
                    state.adjust.startRadiusMm = brush.Vegetation__Brush__RadiusMm;
                    state.adjust.startFalloff  = Na__VegBrush__ClampFalloff(brush.Vegetation__Brush__FalloffPercent);
                    state.adjust.hint          = wantKind === 'falloff' ? 'Drag L/R for falloff  |  Release Ctrl for size' : 'Drag L/R for size  |  Hold Ctrl for falloff';
                }
                const dx = event.clientX - state.adjust.startX;
                if (state.adjust.kind === 'falloff') {
                    const nextFalloff = state.adjust.startFalloff + ((dx / limits.dragFalloffPxSpan) * 100);
                    Na__VegBushTool__SetFalloffPercent(nextFalloff);
                } else {
                    const nextRadius = state.adjust.startRadiusMm * Math.pow(2, dx / limits.dragPxPerDouble);
                    Na__VegBushTool__SetRadiusMm(nextRadius, Na__VegBushTool__DRAG_STEP_MM);
                }
                Na__VegTools__Repaint();
                return;
            }
            const stroke = state.stroke;
            if (!stroke) return;
            const now = performance.now();
            if (now - stroke.tickAt < Na__VegBushTool__TICK_MS) return;
            stroke.tickAt = now;
            Na__VegBushTool__AdvanceTo(stroke, event);
        },

        onRelease() {
            const state = Na__VegBushTool__State;
            if (state.adjust && state.adjust.dragging) {
                const kind = state.adjust.kind;
                if (kind === 'falloff' && state.activePatchUid) {
                    Na__VegBushTool__OnActiveRuleChanged(true);
                }
                Na__VegBushTool__ShowAdjustHud(kind, {
                    dragging     : false,
                    anchorWorld  : state.adjust.anchorWorld,
                    anchorScreen : state.adjust.anchorScreen,
                    holdMs       : Math.round(Na__VegBushTool__Limits().hudHoldMs * 0.55)
                });
                return;
            }
            Na__VegBushTool__FinishStroke();
        },

        onHover(event) {
            const state = Na__VegBushTool__State;
            const now = performance.now();
            if (now - state.hoverAt < Na__VegBushTool__TICK_MS) return;
            state.hoverAt = now;
            const wasAlt = state.altHeld;
            state.altHeld = Na__ModelKeys__IsModifierHeld(event, Na__ModelKeys__TOOL.EraseHold);
            if (wasAlt !== state.altHeld) Na__VegBushTool__RefreshWidget();
            const hit = Na__VegPick__AtPointer(event.clientX, event.clientY);
            state.ringAt     = hit ? hit.point : null;
            state.ringNormal = hit ? hit.normal : null;

            const hovered = state.showOverlay && hit ? Na__VegBushTool__PatchAtPoint(hit.point) : null;
            const nextHoverUid = hovered ? hovered.Vegetation__Patch__Uid : '';
            if (nextHoverUid !== state.hoverPatchUid) {
                state.hoverPatchUid = nextHoverUid;
                Na__VegBushTool__SyncOverlay();
            }
            Na__VegTools__Repaint();
        },

        onKey(event) {
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.EraseHold)) {
                event.preventDefault();                                        // <-- Or the browser's menu takes the focus on release
                if (!Na__VegBushTool__State.altHeld) {
                    Na__VegBushTool__State.altHeld = true;
                    Na__VegBushTool__RefreshWidget();
                    Na__VegTools__Repaint();
                }
                return false;
            }
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Cancel)) {
                const fold = Na__VegBushTool__State.fold;                    // <-- Stop brushing: its section folds, and the tool with it
                if (fold) fold();
                return true;
            }
            return false;
        },

        onKeyUp(event) {
            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.EraseHold)) {
                if (Na__VegBushTool__State.altHeld) {
                    Na__VegBushTool__State.altHeld = false;
                    Na__VegBushTool__RefreshWidget();
                    Na__VegTools__Repaint();
                }
            }
        },

        paint(pen) {
            const state   = Na__VegBushTool__State;
            const stroke  = state.stroke;
            const brush   = Na__VegBushTool__Brush();
            const radiusMm = brush.Vegetation__Brush__RadiusMm;
            const radiusM  = radiusMm / 1000;
            const falloff  = Na__VegBrush__ClampFalloff(brush.Vegetation__Brush__FalloffPercent);
            const erasing  = stroke ? stroke.erasing : (state.erase || state.altHeld);
            const isWall   = stroke ? stroke.isWall : Na__VegBushTool__IsWallMode();
            const discNorm = (isWall || erasing) ? state.ringNormal : null;

            if (stroke) {
                if (state.showOverlay) {
                    if (!stroke.erasing && stroke.dabs.length > 0 && pen.paintDabs) {
                        pen.paintDabs(stroke.dabs, { fill : stroke.shade.Shade__Fill, alpha : 0.30 });
                    } else if (stroke.erasing && stroke.eraseDabs.length > 0 && pen.paintDabs) {
                        pen.paintDabs(stroke.eraseDabs, { fill : pen.ERASE, alpha : 0.22 });
                    }
                }
                stroke.plops.forEach((plop) => Na__VegRun__PaintProxy(pen, plop));
            }

            if (state.adjust) {
                const adj      = state.adjust;
                const expected = Na__VegBrush__ExpectedCountPerStamp(radiusMm, brush.Vegetation__Brush__DensityPerSquareM, falloff);
                let hudX = 0, hudY = 0, offsetPx = 40;
                const projected = adj.anchorWorld ? pen.toScreen(adj.anchorWorld.x, adj.anchorWorld.y, adj.anchorWorld.z) : null;
                if (adj.anchorWorld && projected) {
                    pen.brushDisc(adj.anchorWorld.x, adj.anchorWorld.y, adj.anchorWorld.z, radiusM, {
                        falloffPercent : falloff,
                        erasing        : erasing,
                        active         : true,
                        adjustKind     : adj.kind,
                        normal         : discNorm
                    });
                    hudX     = projected.x;
                    hudY     = projected.y;
                    offsetPx = Math.min(180, radiusM * pen.pixelsPerMetre(adj.anchorWorld));
                } else {
                    const vp = pen.viewport();
                    const sx = adj.anchorScreen ? adj.anchorScreen.x : (vp.widthPx * 0.55);
                    const sy = adj.anchorScreen ? adj.anchorScreen.y : (vp.heightPx * 0.5);
                    const radiusPx = Math.max(14, Math.min(240, radiusM * pen.pixelsPerMetre(null)));
                    pen.screenBrushDisc(sx, sy, radiusPx, {
                        falloffPercent : falloff,
                        erasing        : erasing,
                        active         : true,
                        adjustKind     : adj.kind
                    });
                    hudX     = sx;
                    hudY     = sy;
                    offsetPx = radiusPx;
                }
                pen.brushHud(hudX, hudY, {
                    adjustKind        : adj.kind,
                    radiusMm          : radiusMm,
                    falloffPercent    : falloff,
                    densityPerSquareM : brush.Vegetation__Brush__DensityPerSquareM,
                    expectedCount     : expected,
                    erasing           : erasing,
                    offsetPx          : offsetPx,
                    hint              : adj.hint
                });
                return;
            }

            if (state.ringAt) {
                pen.brushDisc(state.ringAt.x, state.ringAt.y, state.ringAt.z, radiusM, {
                    falloffPercent : falloff,
                    erasing        : erasing,
                    active         : false,
                    normal         : discNorm
                });
            }

            if (pen.toolBanner) {
                const diaM = ((radiusMm * 2) / 1000).toFixed(1) + ' m';
                if (erasing) {
                    pen.toolBanner({
                        badge : 'ERASE BRUSH',
                        text  : 'Drag to erase plants  ·  ' + diaM + ' dia  ·  Release Alt to paint',
                        warn  : true
                    });
                } else {
                    pen.toolBanner({
                        badge : isWall ? 'WALL BRUSH TOOL' : 'BRUSH TOOL',
                        text  : isWall
                            ? ('Drag across a vertical wall to paint vines  ·  ' + diaM + ' dia  ·  Alt erase')
                            : ('Drag on model to paint  ·  ' + diaM + ' dia  ·  Alt erase  ·  Shift + MMB size')
                    });
                }
            }
        },

        onDisarm() {
            const state = Na__VegBushTool__State;
            Na__VegBushTool__ClearHudTimer();
            Na__VegBushTool__ClearRegenTimer();
            Na__VegBushTool__BindContextMenu(false);
            Na__VegPatchOverlay__Hide();
            state.adjust        = null;
            state.hoverPatchUid = '';
            if (state.stroke) Na__VegBushTool__FinishStroke();
            state.ringAt     = null;
            state.ringNormal = null;
            state.altHeld    = false;
        }
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Panel
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One Slider Over One of the Brush's Keys
    // ------------------------------------------------------------
    function Na__VegBushTool__BrushSlider(key, label, min, max, step, format, title, extra) {
        const brush  = Na__VegBushTool__Brush();
        const opts   = extra || {};
        const slider = Na__VegShell__Slider({
            label,
            min,
            max,
            step,
            title,
            value   : brush[key] !== undefined ? brush[key] : min,
            format,
            onInput : (value) => {
                Na__VegShell__BeforeChange('brush-' + key);
                Na__VegBushTool__Brush()[key] = value;
                Na__VegShell__MarkChanged();
                if (key !== 'Vegetation__Brush__RadiusMm') Na__VegBushTool__OnActiveRuleChanged();
                Na__VegBushTool__RefreshWidget();
                if (opts.previewKind) {
                    Na__VegBushTool__ShowAdjustHud(opts.previewKind, { dragging : true });
                } else {
                    Na__VegTools__Repaint();
                }
            },
            onChange : () => {
                if (key !== 'Vegetation__Brush__RadiusMm' && Na__VegBushTool__State.activePatchUid) {
                    Na__VegBushTool__OnActiveRuleChanged(true);
                }
                if (opts.previewKind) {
                    Na__VegBushTool__ShowAdjustHud(opts.previewKind, {
                        dragging : false,
                        holdMs   : Math.round(Na__VegBushTool__Limits().hudHoldMs * 0.6)
                    });
                }
            }
        });
        Na__VegBushTool__State.sliders[key] = slider;
        return slider.row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Plant Scale Slider, with Density and Spacing Following
    // ------------------------------------------------------------
    // From where they stood when the slider was taken up, so a limit reached on the way
    // down is not carried back up.
    // ------------------------------------------------------------
    function Na__VegBushTool__PlantScaleRow() {
        const state = Na__VegBushTool__State;
        let from = null;
        return Na__VegShell__PlantScaleSlider({
            value   : Na__VegBushTool__Brush().Vegetation__Brush__PlantScale,
            title   : 'The whole plant: 0.50 is half the size in every way. Density and spacing follow, so the bed stays as full.',
            onInput : (value) => {
                const brush = Na__VegBushTool__Brush();
                if (!from) {
                    from = {
                        scale   : brush.Vegetation__Brush__PlantScale > 0 ? brush.Vegetation__Brush__PlantScale : 1,
                        density : brush.Vegetation__Brush__DensityPerSquareM,
                        spacing : brush.Vegetation__Brush__MinSpacingMm
                    };
                }
                const ratio = value / from.scale;
                Na__VegShell__BeforeChange('brush-plant-scale');
                brush.Vegetation__Brush__PlantScale = value;
                const scaledDensity = from.density / (ratio * ratio);
                brush.Vegetation__Brush__DensityPerSquareM = Math.max(
                    Na__VegBushTool__DENSITY_MIN,
                    Math.min(Na__VegBushTool__DENSITY_MAX, Math.round(scaledDensity * 20) / 20)
                );
                brush.Vegetation__Brush__MinSpacingMm = Math.max(
                    Na__VegBushTool__SPACING_MIN,
                    Math.min(Na__VegBushTool__SPACING_MAX, Math.round(from.spacing * ratio))
                );
                state.sliders.Vegetation__Brush__DensityPerSquareM.setValue(brush.Vegetation__Brush__DensityPerSquareM);
                state.sliders.Vegetation__Brush__MinSpacingMm.setValue(brush.Vegetation__Brush__MinSpacingMm);
                Na__VegShell__MarkChanged();
                Na__VegBushTool__OnActiveRuleChanged();
                Na__VegBushTool__RefreshWidget();
            },
            onChange : () => {
                from = null;
                if (Na__VegBushTool__State.activePatchUid) Na__VegBushTool__OnActiveRuleChanged(true);
            }
        }).row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Draw or Refresh the Active Painted Patch Bar Inside the Panel
    // ------------------------------------------------------------
    function Na__VegBushTool__PaintPatchBar() {
        const state = Na__VegBushTool__State;
        const bar   = state.patchBar;
        if (!bar) return;
        bar.textContent = '';

        const sceneData  = Na__VegRun__GetSceneData();
        const overlayCfg = Na__VegBushTool__OverlayConfig();
        const active     = state.activePatchUid ? Na__VegBushTool__FindAnyPatch(state.activePatchUid) : null;

        if (active) {
            const uid   = active.Vegetation__Patch__Uid;
            const shade = Na__VegPatch__ShadeOf(active, overlayCfg);
            const count = Na__VegBushTool__PatchPlantCount(uid);

            const head = Na__VegShell__El('div', 'na-veg-patch-bar__head');
            const dot  = Na__VegShell__El('span', 'na-veg-swatch');
            dot.style.backgroundColor = shade.Shade__Fill;
            dot.style.borderColor     = shade.Shade__Border;
            dot.title = shade.Shade__Name + ' overlay shade';
            head.appendChild(dot);

            const nameInput = Na__VegShell__El('input', 'na-veg-field na-veg-patch-bar__name');
            nameInput.type  = 'text';
            nameInput.value = Na__VegPatch__DisplayName(active, uid);
            nameInput.setAttribute('aria-label', 'Painted patch name');
            nameInput.addEventListener('change', () => {
                const nextName = nameInput.value.trim();
                if (!nextName) {
                    nameInput.value = Na__VegPatch__DisplayName(active, uid);
                    return;
                }
                Na__VegShell__BeforeChange('');
                const saved = Na__VegBushTool__EnsureSavedPatch(uid);
                if (saved) {
                    saved.Vegetation__Patch__Name = nextName;
                    Na__VegShell__MarkChanged();
                }
            });
            head.appendChild(nameInput);
            head.appendChild(Na__VegShell__El('span', 'na-veg-patch-bar__meta', count + (count === 1 ? ' plant' : ' plants')));
            bar.appendChild(head);

            const actions = Na__VegShell__El('div', 'na-veg-row');
            actions.appendChild(Na__VegShell__Button('New Patch', 'na-veg-btn--strong', Na__VegBushTool__StartNewPatch, 'Finish this painted area and start a fresh patch in the next muted green shade'));
            actions.appendChild(Na__VegShell__Button('New Seed', '', () => Na__VegBushTool__NewSeedFor(uid), 'Repopulate this painted area with a fresh random arrangement'));
            actions.appendChild(Na__VegShell__Button('Delete', 'na-veg-btn--danger', () => Na__VegBushTool__DeletePatch(uid), 'Delete this painted patch and all of its plants'));
            bar.appendChild(actions);
        } else {
            const nextUid = Na__VegData__NextStrokeUid(sceneData.Vegetation__SceneData__Plops, Na__VegBushTool__PatchesList());
            const shade   = Na__VegPatch__ShadeOf(nextUid, overlayCfg);
            const head    = Na__VegShell__El('div', 'na-veg-patch-bar__head');
            const dot     = Na__VegShell__El('span', 'na-veg-swatch');
            dot.style.backgroundColor = shade.Shade__Fill;
            dot.style.borderColor     = shade.Shade__Border;
            head.appendChild(dot);
            head.appendChild(Na__VegShell__El('span', 'na-veg-patch-bar__name', 'New painted patch (' + Na__VegPatch__DisplayName(null, nextUid) + ')'));
            bar.appendChild(head);
            const note = Na__VegShell__El('p', 'na-veg-panel__hint', 'Drag to paint this patch. Right-click any green patch on the model to edit it.');
            note.style.margin = '0';
            bar.appendChild(note);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Panel's Rows
    // ------------------------------------------------------------
    function Na__VegBushTool__PaintPanel() {
        const state = Na__VegBushTool__State;
        const body = state.body;
        if (!body) return;
        if (state.unmountPal) { state.unmountPal(); state.unmountPal = null; }
        const palReq = ++state.palMountSeq;
        state.palMountPromise = null;
        state.configWidget = null;
        state.patchBar     = null;
        state.sliders      = {};
        body.textContent   = '';
        const brush    = Na__VegBushTool__Brush();
        const limits   = Na__VegBushTool__Limits();
        const wallInfo = Na__VegBushTool__PaletteWallInfo(brush.Vegetation__Brush__PaletteUid);
        const isWall   = Na__VegBushTool__IsWallMode();

        const mode = Na__VegShell__El('div', 'na-veg-row na-veg-row--between');
        mode.appendChild(Na__VegShell__Choice([['paint', 'Paint'], ['erase', 'Erase']], state.erase ? 'erase' : 'paint', (value) => {
            state.erase = value === 'erase';
            Na__VegBushTool__RefreshWidget();
            Na__VegTools__Repaint();
        }).row);
        mode.appendChild(Na__SceneInfo__Tip('Drag on the model to paint a patch. Press New Patch when moving to the next bed. Right-click any muted green patch to edit or delete it. Hold Alt to erase. Shift + middle mouse adjusts brush area; Ctrl + Shift + middle mouse adjusts falloff. Plain middle mouse orbits, wheel zooms, Escape stops brushing.', 'How to use the Brush Tool'));
        mode.classList.add('na-scene-info-row');
        body.appendChild(mode);

        body.appendChild(Na__VegShell__Tick('Show painted areas', state.showOverlay === true, (checked) => {
            state.showOverlay = checked;
            if (!checked) state.hoverPatchUid = '';
            Na__VegBushTool__SyncOverlay();
            Na__VegTools__Repaint();
        }, 'Show each painted patch in a distinct transparent muted green shade while the Brush Tool is open').row);

        state.patchBar = Na__VegShell__El('div', 'na-veg-patch-bar');
        body.appendChild(state.patchBar);
        Na__VegBushTool__PaintPatchBar();

        if (isWall) {
            const wallHint = Na__VegShell__El(
                'p',
                'na-veg-panel__hint',
                wallInfo.mixed
                    ? 'Wall surface mode: drag across vertical walls. This mix also contains ground plants, which are skipped on walls.'
                    : 'Wall surface mode: drag across vertical walls. Recessed windows, doors and edges are skipped automatically.'
            );
            wallHint.style.margin = '4px 0 6px';
            body.appendChild(wallHint);
        }

        body.appendChild(Na__VegShell__El('div', 'na-veg-panel__section', 'Brush'));
        const widgetHolder = Na__VegShell__El('div', '');
        body.appendChild(widgetHolder);
        state.configWidget = Na__VegBrushUi__Mount({
            holder   : widgetHolder,
            getState : () => {
                const cur = Na__VegBushTool__Brush();
                return {
                    radiusMm          : cur.Vegetation__Brush__RadiusMm,
                    falloffPercent    : Na__VegBrush__ClampFalloff(cur.Vegetation__Brush__FalloffPercent),
                    densityPerSquareM : cur.Vegetation__Brush__DensityPerSquareM,
                    minSpacingMm      : cur.Vegetation__Brush__MinSpacingMm,
                    plantScale        : cur.Vegetation__Brush__PlantScale,
                    erasing           : state.erase || state.altHeld,
                    paletteItems      : Na__VegBushTool__PalettePreviewItems(),
                    radiusMinMm       : limits.radiusMinMm,
                    radiusMaxMm       : limits.radiusMaxMm,
                    radiusStepMm      : limits.radiusStepMm
                };
            },
            onRadiusChange  : (radiusMm, live) => {
                Na__VegBushTool__SetRadiusMm(radiusMm, live ? Na__VegBushTool__DRAG_STEP_MM : limits.radiusStepMm);
                Na__VegBushTool__ShowAdjustHud('size', { dragging : live === true });
            },
            onFalloffChange : (falloffPercent, live) => {
                Na__VegBushTool__SetFalloffPercent(falloffPercent);
                Na__VegBushTool__ShowAdjustHud('falloff', { dragging : live === true });
            },
            onEndDrag       : () => {
                if (state.adjust) {
                    if (state.adjust.kind === 'falloff' && state.activePatchUid) {
                        Na__VegBushTool__OnActiveRuleChanged(true);
                    }
                    Na__VegBushTool__ShowAdjustHud(state.adjust.kind, {
                        dragging     : false,
                        anchorWorld  : state.adjust.anchorWorld,
                        anchorScreen : state.adjust.anchorScreen,
                        holdMs       : Math.round(limits.hudHoldMs * 0.6)
                    });
                }
            }
        });

        body.appendChild(Na__VegBushTool__BrushSlider(
            'Vegetation__Brush__RadiusMm',
            'Brush size',
            limits.radiusMinMm,
            limits.radiusMaxMm,
            limits.radiusStepMm,
            Na__VegBushTool__FormatRadius,
            'Brush radius and full footprint diameter. Shift + middle mouse adjusts live on the model.',
            { previewKind : 'size' }
        ));
        body.appendChild(Na__VegBushTool__BrushSlider(
            'Vegetation__Brush__FalloffPercent',
            'Falloff',
            0,
            100,
            1,
            Na__VegBushTool__FormatFalloff,
            'Soft feathering from solid centre core to outer brush edge: 0% is hard, 100% tapers from centre to edge. Ctrl + Shift + middle mouse adjusts live.',
            { previewKind : 'falloff' }
        ));
        body.appendChild(Na__VegBushTool__PlantScaleRow());
        body.appendChild(Na__VegBushTool__BrushSlider(
            'Vegetation__Brush__DensityPerSquareM',
            'Density',
            Na__VegBushTool__DENSITY_MIN,
            Na__VegBushTool__DENSITY_MAX,
            0.05,
            (value) => (Number(value) < 1 ? Number(value).toFixed(2) : Number(value).toFixed(1)) + ' per sq m'
        ));

        body.appendChild(Na__VegShell__El('div', 'na-veg-panel__section', 'Palette'));
        const mix = Na__VegShell__El('div', '');
        body.appendChild(mix);
        if (brush.Vegetation__Brush__PaletteUid) Na__VegPalUi__SetCurrentUid(brush.Vegetation__Brush__PaletteUid);
        state.palMountPromise = Na__VegPalUi__Mount({
            holder        : mix,
            getToolLayout : () => {
                const cur = Na__VegBushTool__Brush();
                return {
                    toolKind       : 'brush',
                    plantScale     : cur.Vegetation__Brush__PlantScale > 0 ? cur.Vegetation__Brush__PlantScale : 1,
                    spacingMm      : cur.Vegetation__Brush__MinSpacingMm > 0 ? cur.Vegetation__Brush__MinSpacingMm : 650,
                    brushDensity   : cur.Vegetation__Brush__DensityPerSquareM,
                    brushSpacingMm : cur.Vegetation__Brush__MinSpacingMm
                };
            },
            onPick : (paletteUid, layout) => Na__VegBushTool__UsePalette(paletteUid, layout)
        }).then((unmount) => {
            if (palReq !== state.palMountSeq || !state.body) {
                if (typeof unmount === 'function') unmount();
                return;
            }
            state.unmountPal = unmount;
        });

        const details = Na__VegShell__El('details', 'na-veg-advanced');
        details.appendChild(Na__VegShell__El('summary', 'na-veg-advanced__title', 'Advanced'));
        details.appendChild(Na__VegBushTool__BrushSlider('Vegetation__Brush__MinSpacingMm', 'Minimum spacing', Na__VegBushTool__SPACING_MIN, Na__VegBushTool__SPACING_MAX, 50, (value) => Math.round(value) + ' mm', 'So plants never stack'));
        details.appendChild(Na__VegBushTool__BrushSlider('Vegetation__Brush__RotationVariationDeg', 'Rotation variation', 0, 180, 1, (value) => Math.round(value) + ' deg'));
        details.appendChild(Na__VegBushTool__BrushSlider('Vegetation__Brush__ScaleVariationPercent', 'Scale variation', 0, 40, 1, (value) => Math.round(value) + '%', 'Changes a plant\'s size, never its scallops'));
        if (isWall) {
            details.appendChild(Na__VegShell__Tick('Same wall plane only', brush.Vegetation__Brush__SameWallPlaneOnly !== false, (checked) => {
                Na__VegShell__BeforeChange('');
                Na__VegBushTool__Brush().Vegetation__Brush__SameWallPlaneOnly = checked;
                Na__VegShell__MarkChanged();
                Na__VegBushTool__OnActiveRuleChanged(true);
            }, 'Stays on the starting wall plane and skips recessed windows and corners. Untick to wrap vines around building corners.').row);
            details.appendChild(Na__VegBushTool__BrushSlider('Vegetation__Brush__WallPlaneToleranceMm', 'Wall plane tolerance', 80, 500, 10, (value) => Math.round(value) + ' mm', 'How far in or out from the wall face vines follow trim before skipping window recesses'));
        } else {
            details.appendChild(Na__VegBushTool__BrushSlider('Vegetation__Brush__MaxSlopeDeg', 'Max slope', 0, 80, 1, (value) => Math.round(value) + ' deg', 'A surface steeper than this takes no plants'));
            details.appendChild(Na__VegShell__Tick('Same height only', brush.Vegetation__Brush__SameHeightOnly === true, (checked) => {
                Na__VegShell__BeforeChange('');
                Na__VegBushTool__Brush().Vegetation__Brush__SameHeightOnly = checked;
                Na__VegShell__MarkChanged();
                Na__VegBushTool__OnActiveRuleChanged(true);
            }, 'A stroke stays on the surface it started on, so brushing a planter leaves the ground beside it alone').row);
        }
        body.appendChild(details);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Palette's Recipes, So the First Press Has Them
    // ------------------------------------------------------------
    async function Na__VegBushTool__ReadPaletteRecipes() {
        const items = Na__VegRun__PaletteItems(Na__VegBushTool__Brush().Vegetation__Brush__PaletteUid);
        for (const item of items) await Na__VegRun__EnsureRecipe(item.assetId);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Undo Replaced the Object: Read It Again
    // ------------------------------------------------------------
    function Na__VegBushTool__OnObjectReplaced() {
        const state = Na__VegBushTool__State;
        if (state.activePatchUid && !Na__VegBushTool__FindAnyPatch(state.activePatchUid)) {
            state.activePatchUid = '';
        }
        if (state.hoverPatchUid && !Na__VegBushTool__FindAnyPatch(state.hoverPatchUid)) {
            state.hoverPatchUid = '';
        }
        Na__VegBushTool__SyncOverlay();
        Na__VegBushTool__PaintPanel();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // FUNCTION | Switch the Brush Tool to a Palette (Optionally With Proven Layout)
    // ------------------------------------------------------------
    async function Na__VegBushTool__UsePalette(paletteUid, layout) {
        if (!paletteUid) return;
        const state   = Na__VegBushTool__State;
        const brush   = Na__VegBushTool__Brush();
        const wasWall = Na__VegBushTool__IsWallMode();
        brush.Vegetation__Brush__PaletteUid = paletteUid;
        if (layout) {
            // A STANDARD PALETTE | Takes its plant scale, density and spacing following, as the slider does
            const ratio = layout.plantScale / (brush.Vegetation__Brush__PlantScale > 0 ? brush.Vegetation__Brush__PlantScale : 1);
            brush.Vegetation__Brush__PlantScale = layout.plantScale;
            brush.Vegetation__Brush__DensityPerSquareM = Math.max(
                Na__VegBushTool__DENSITY_MIN,
                Math.min(Na__VegBushTool__DENSITY_MAX, Math.round((brush.Vegetation__Brush__DensityPerSquareM / (ratio * ratio)) * 20) / 20)
            );
            brush.Vegetation__Brush__MinSpacingMm = Math.max(
                Na__VegBushTool__SPACING_MIN,
                Math.min(Na__VegBushTool__SPACING_MAX, Math.round(brush.Vegetation__Brush__MinSpacingMm * ratio))
            );

            // ITS OWN BRUSH, WHERE IT HAS ONE (v1.5.0) | Proven at that plant scale, so taken as it is
            if (layout.brushDensity > 0) {
                brush.Vegetation__Brush__DensityPerSquareM = Math.max(
                    Na__VegBushTool__DENSITY_MIN,
                    Math.min(Na__VegBushTool__DENSITY_MAX, Math.round(layout.brushDensity * 20) / 20)
                );
            }
            if (layout.brushSpacingMm > 0) {
                brush.Vegetation__Brush__MinSpacingMm = Math.max(
                    Na__VegBushTool__SPACING_MIN,
                    Math.min(Na__VegBushTool__SPACING_MAX, Math.round(layout.brushSpacingMm))
                );
            }
        }
        Na__VegShell__MarkChanged();
        await Na__VegBushTool__ReadPaletteRecipes();
        const nowWall = Na__VegBushTool__PaletteWallInfo(paletteUid).isWall;
        if (state.activePatchUid) {
            const active = Na__VegBushTool__FindAnyPatch(state.activePatchUid);
            if (active && ((active.Vegetation__Patch__Surface === 'Wall') !== nowWall)) {
                state.activePatchUid = '';                                     // <-- Switched between ground and wall vines: start fresh patch for the new surface
                if (state.body) Na__VegBushTool__SyncOverlay();
            } else if (state.body) {
                Na__VegBushTool__OnActiveRuleChanged(true);
            }
        }
        Na__VegPalUi__SetCurrentUid(paletteUid);
        if (state.body) {
            if (layout || wasWall !== nowWall) {
                Na__VegBushTool__PaintPanel();                                 // <-- Update sliders and surface-specific Advanced rows
                if (state.palMountPromise) await state.palMountPromise;
            } else {
                Na__VegBushTool__RefreshWidget();                              // <-- Palette plant sizes update in the graphic preview
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Palette's Mix Changed: Load Recipes, Redraw Preview and Update Active Patch
    // ------------------------------------------------------------
    function Na__VegBushTool__OnPaletteChanged(event) {
        const state      = Na__VegBushTool__State;
        const detail     = event && event.detail ? event.detail : {};
        const paletteUid = detail.paletteUid || '';
        if (detail.kind === 'meta' || detail.kind === 'select') return;        // <-- Renames and UsePalette handle their own paint without rebuilding sliders
        const wasWall = Na__VegBushTool__IsWallMode();
        Na__VegBushTool__ReadPaletteRecipes().then(() => {
            const nowWall = Na__VegBushTool__IsWallMode();
            if (wasWall !== nowWall) Na__VegBushTool__PaintPanel();
            else Na__VegBushTool__RefreshWidget();
            if (state.activePatchUid) {
                const active = Na__VegBushTool__FindAnyPatch(state.activePatchUid);
                if (active && (!paletteUid || active.Vegetation__Patch__PaletteUid === paletteUid)) {
                    Na__VegBushTool__OnActiveRuleChanged(true);
                }
            }
        }).catch(() => {});
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stop What the Section Was Doing
    // ------------------------------------------------------------
    function Na__VegBushTool__OnClose() {
        const state = Na__VegBushTool__State;
        Na__VegBushTool__ClearHudTimer();
        Na__VegBushTool__ClearRegenTimer();
        Na__VegBushTool__BindContextMenu(false);
        Na__VegPatchOverlay__Hide();
        state.adjust        = null;
        state.configWidget  = null;
        state.patchBar      = null;
        state.hoverPatchUid = '';
        state.palMountSeq++;
        state.palMountPromise = null;
        if (state.unmountPal) { state.unmountPal(); state.unmountPal = null; }
        state.body = null;
        state.fold = null;
        window.removeEventListener('na-vegetation-object-replaced', Na__VegBushTool__OnObjectReplaced);
        window.removeEventListener('na-vegetation-palette-changed', Na__VegBushTool__OnPaletteChanged);
        if (Na__VegTools__Current() === Na__VegBushTool__Tool) Na__VegTools__Disarm();
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Tool's Rows into Its Section, and Arm It on the Model
    // ------------------------------------------------------------
    // Called by the Vegetation panel when its Brush Tool section opens. controls.fold folds that
    // section, which is what Escape does. Returns what stops it.
    // ------------------------------------------------------------
    async function Na__VegBushTool__Mount(context, holder, controls) {
        await Na__VegShell__Prepare(context);
        await Na__VegTools__Prepare(context);
        const state = Na__VegBushTool__State;
        state.context = context;

        Na__VegPatchOverlay__ClearSurfaceCache();
        Na__VegPatchOverlay__Initialize(context, Na__VegBushTool__OverlayConfig());

        const palette = await Na__VegPalUi__Ensure();
        const brush = Na__VegBushTool__Brush();
        if (!brush.Vegetation__Brush__PaletteUid) brush.Vegetation__Brush__PaletteUid = palette;

        if (state.pendingPatchUid) {
            const wantUid = state.pendingPatchUid;
            state.pendingPatchUid = '';
            const found = Na__VegBushTool__FindAnyPatch(wantUid);
            if (found) {
                state.activePatchUid = found.Vegetation__Patch__Uid;
                Na__VegPatch__CopyRulesToBrush(found, brush);
            }
        } else if (state.activePatchUid && !Na__VegBushTool__FindAnyPatch(state.activePatchUid)) {
            state.activePatchUid = '';
        }

        await Na__VegBushTool__ReadPaletteRecipes();

        state.body = holder;
        state.fold = controls && controls.fold ? controls.fold : null;
        window.removeEventListener('na-vegetation-object-replaced', Na__VegBushTool__OnObjectReplaced);
        window.addEventListener('na-vegetation-object-replaced', Na__VegBushTool__OnObjectReplaced);
        window.removeEventListener('na-vegetation-palette-changed', Na__VegBushTool__OnPaletteChanged);
        window.addEventListener('na-vegetation-palette-changed', Na__VegBushTool__OnPaletteChanged);
        Na__VegTools__Arm(Na__VegBushTool__Tool);
        Na__VegBushTool__BindContextMenu(true);
        Na__VegBushTool__PaintPanel();
        Na__VegBushTool__SyncOverlay();
        if (state.palMountPromise) await state.palMountPromise;
        return () => {
            if (state.body === holder) Na__VegBushTool__OnClose();
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Brush Tool Straight onto Editing One Painted Patch
    // ------------------------------------------------------------
    // Called by right-clicking a brushed plant (PlantMenu) or clicking Edit in In This Project.
    // ------------------------------------------------------------
    async function Na__VegBushTool__OpenOn(context, patchUid) {
        const state = Na__VegBushTool__State;
        const panel = await import('../10__Ui__Panels/Na__Vegetation__AssetBrowser__.js');
        if (panel.Na__VegCards__CurrentSection() === 'brush' && state.body) {
            await Na__VegBushTool__SelectPatch(patchUid);
            return;
        }
        state.pendingPatchUid = patchUid || '';
        await panel.Na__VegCards__OpenOn(context, 'brush');
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Brush Tool, or Fold It If It Is Open
    // ------------------------------------------------------------
    async function Na__VegBushTool__Toggle(context) {
        const panel = await import('../10__Ui__Panels/Na__Vegetation__AssetBrowser__.js');
        if (panel.Na__VegCards__CurrentSection() === 'brush') {
            panel.Na__VegCards__FoldSection('brush');
            return;
        }
        await panel.Na__VegCards__OpenOn(context, 'brush');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Bush Tool API
    // ------------------------------------------------------------
    export {
        Na__VegBushTool__Mount,
        Na__VegBushTool__OpenOn,
        Na__VegBushTool__Toggle,
        Na__VegBushTool__UsePalette
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
