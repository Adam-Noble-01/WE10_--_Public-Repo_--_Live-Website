// =============================================================================
// TRUEVISION3D - VEGETATION - THE LINEAR TOOL
// =============================================================================
//
// FILE       : Na__Vegetation__LinearTool__.js
// NAMESPACE  : Na__VegLinear
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Draw and edit paths that make vegetation, with fluid tool switching,
//              immediate 3D preview and rules in the right-hand panel
// CREATED    : 04-Nov-2026
//
// DESCRIPTION:
// - Adam, 04-Nov-2026: "Linear placement tool (a quick array tool allowing for drawing and
//   editing paths thaty create vegetation like your demo, ensure each asset gets a sligtly
//   random rot and scale (but add advanced parameters dropdown for use rto be able to
//   configure ths feature too."
// - FLUID TOOL SWITCH (Adam, 15-Dec-2026): Selecting Line Tool arms Draw mode immediately,
//   mirroring the Brush Tool. No separate "Draw New Path" button is required before the tool
//   responds in 3D space: the crosshair, 3D target reticle, first-plant ghost preview, cursor
//   HUD and top viewport mode banner appear straight away, and the first click starts a line.
// - DRAW: Click along a planter or wall. Plants appear as you go, with a dashed rubber band
//   and real-size ghost previews ahead of each click (Adam, 11-Nov-2026). Enter or a double
//   click finishes; Backspace undoes the last point; Escape cancels an in-progress line.
//   After finishing, the path stays active in the top bar (rules live-editable, grips
//   draggable) while clicking anywhere else on the model immediately starts the next line.
// - EDIT: Switch to Edit in the top Draw | Edit toggle, right-click any path on the model,
//   or click Edit from In Project. Drag a grip to reshape; click the line to insert a point;
//   Delete removes the hovered grip or the whole path.
// - PLAIN CLICKS LEAVE A DRAG TO THE ORBIT. Only a press on a grip is taken.
// - A PATH SAVES ITS RULES, NOT ITS PLANTS (plan, D16). Bake to Plants turns one into single
//   plants for hand editing, one way, with undo.
// - PLANT SCALE (Adam, 04-Nov-2026: "I would set a scale of 0.5"). The whole plant, with the
//   Spacing slider following by the same ratio, so half size is the same bed, smaller.
//
// FRAMES:
// - Points are picked in world metres and saved as integer mm in three.js axes, once, here.
// - A click that misses the model lands on the level of the path's last point, so a path can
//   cross open ground.
//
// INTEGRATION:
// - Mounted by the Vegetation panel's Line Tool tab (../10__Ui__Panels/Na__Vegetation__AssetBrowser__.js),
//   which a card's Draw Path, a palette's Use in Line and a path's Edit in In Project open too.
// - @delegate: ./Na__Vegetation__ToolHost__.js
// - @delegate: ./Na__Vegetation__ToolOverlay__.js
// - @delegate: ../01__Core__Engine/Na__Vegetation__PathModel__.js
// - @delegate: ../10__Ui__Panels/Na__Vegetation__PaletteEditor__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.8.0 (TrueVision3D v2.190.49)
// - Fluid Brush-like tool switching: opening the Line Tool immediately arms Draw mode with
//   3D ground/wall target reticle, first-plant ghost preview, floating cursor HUD and top
//   viewport mode banner, so the very first click starts a new line with zero button friction.
// - Added Draw | Edit mode toggle and in-place Active Line Bar (matching Brush Tool's patch
//   bar) so clicking points and finishing lines updates live without rebuilding sliders or
//   PaletteEditor, while keeping a just-finished line live-editable and its grips draggable
//   until the next click starts a new line.
// - Added canvas right-click context menu on existing paths (Edit, Regenerate, Focus view,
//   Bake, Delete) and mid-stroke quick menu (Finish, Undo point, Cancel), plus rule sync to
//   defaults, Wall/Ground surface detach on palette switch, and Escape-to-fold parity.
//
// 15-Dec-2026 - Version 1.7.2 (TrueVision3D v2.190.47)
// - Guarded async PaletteEditor mounts with palMountSeq / palMountPromise and
//   made Na__VegLinear__UsePalette async so Palette Browser tool switches never
//   flash stale layouts or leak editors.
//
// 15-Dec-2026 - Version 1.7.1 (ValeVision3D v2.99.57)
// - Exported Na__VegLinear__UsePalette(paletteUid, layout) for direct Palette
//   Browser activation and extended Spacing slider max from 4000 mm to 6000 mm
//   to match global woodland and conifer forest palettes.
//
// 15-Dec-2026 - Version 1.7.0 (ValeVision3D v2.99.55)
// - Seamless Wall Vines line paths: automatically switches to Wall surface mode when the
//   active palette holds Wall Vines, capturing per-point wall normals along vertical,
//   horizontal and corner facades, showing wall-hugging ghost proxies while drawing, and
//   keeping Vegetation__Path__PointNormals in lockstep across edits and Bake to Plants.
//
// 15-Dec-2026 - Version 1.6.3 (ValeVision3D v2.99.49)
// - Passes getToolLayout to PaletteEditor so the horizontal foliage preview and
//   Save Global capture the path's live plant scale and spacing.
//
// 02-Dec-2026 - Version 1.6.2 (TrueVision3D v2.190.12, ValeVision3D v2.99.24)
// - Enter, Escape, Backspace and Delete are the 3D Model tab file's Finish,
//   Cancel, RemoveLastPoint and Delete tool keys (Na__AppUtils__ModelTabKeys__).
//   Same keys.
//
// 26-Nov-2026 - Version 1.6.1 (ValeVision3D v2.99.3)
// - The instruction note is gone: the same words are the tooltip of an (i) (Adam, 26-Nov-2026:
//   "no overwhelming notes in the UI, info is tghere if you need it by hoveer over intuitivie
//   tooltips"; ../../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js).
//
// 12-Nov-2026 - Version 1.6.0 (ValeVision3D v2.97.0)
// - A standard palette chosen in the Mix sets the path's plant scale and spacing to its own.
//
// 11-Nov-2026 - Version 1.5.0 (ValeVision3D v2.94.2)
// - Drawing shows the plants the next click adds as proxies, and the first plant before the first
//   click (its seed is picked when drawing starts). A curved path's rubber band follows its curve.
// - The hover throttle no longer drops the last move, so the band ends where the pointer stopped.
//
// 06-Nov-2026 - Version 1.4.0 (ValeVision3D v2.91.0)
// - A section of the Vegetation panel: Mount draws into it. Toggle, OpenOn and DrawWith open that
//   section, so every way in still works.
//
// 05-Nov-2026 - Version 1.3.0 (ValeVision3D v2.89.0)
// - Called the Line Tool on screen. New Seed clears a path's plants changed by hand, which were of plants no longer there.
//
// 04-Nov-2026 - Version 1.1.0 (ValeVision3D v2.86.0)
// - Plant scale and Height. Draw With, a card's way in to a path of one plant. Proxies at the
//   size a plant really is, and a baked plant keeps its scale.
//
// 04-Nov-2026 - Version 1.0.0 (ValeVision3D v2.85.0)
// - Initial build: Stage 5 of ValeVision__PLAN__VegetationSystem__.md.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Engine, Data and Runtime
    // ------------------------------------------------------------
    import {
        Na__VegPath__Line,
        Na__VegPath__InsertIndex,
        Na__VegPath__SetPlantScale
    } from '../01__Core__Engine/Na__Vegetation__PathModel__.js';
    import {
        Na__VegBrush__IsWallNormal,
        Na__VegBrush__NormalArray
    } from '../01__Core__Engine/Na__Vegetation__BrushModel__.js';
    import {
        Na__VegData__NextUid,
        Na__VegData__NextStrokeUid,
        Na__VegData__FindPath,
        Na__VegData__IsWallRecipe,
        Na__VegData__Work,
        Na__VegData__IsOnServer
    } from '../02__Core__Data/Na__Vegetation__SceneData__.js';
    import { Na__SceneInfo__Tip } from '../../22__System__SceneAssets/Na__SceneAssets__InfoTip__.js';
    import { Na__SceneChanges__OwnerLines } from '../../22__System__SceneAssets/Na__SceneAssets__ChangesPanel__.js';
    import { Na__EntPopup__Open, Na__EntPopup__Close } from '../../28__System__Entourage/10__Ui__Panels/Na__Entourage__FigureMenu__.js';
    import {
        Na__VegRun__GetSceneData,
        Na__VegRun__GetLayer,
        Na__VegRun__SyncPlants,
        Na__VegRun__PathPlants,
        Na__VegRun__PaintProxy,
        Na__VegRun__PaletteItems,
        Na__VegRun__EnsureRecipe,
        Na__VegRun__SizeOf,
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
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__TOOL, Na__ModelKeys__Matches } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    import { Na__VegPick__AtPointer, Na__VegPick__RayAt, Na__VegPick__OnLevel } from './Na__Vegetation__SurfacePick__.js';
    import { Na__VegOverlay__ToScreen } from './Na__Vegetation__ToolOverlay__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Section's Rows and Focus Framing
    // ------------------------------------------------------------
    const Na__VegLinear__SEED_RANGE   = 1000000000;
    const Na__VegLinear__HOVER_MS     = 35;
    const Na__VegLinear__FOCUS_MIN_M  = 5;
    const Na__VegLinear__FOCUS_FACTOR = 3.2;
    const Na__VegLinear__BEHIND_M     = 0.1;
    const Na__VegLinear__ADVANCED     = [
        { Key : 'Vegetation__PathAdvanced__RotationVariationDeg',    Label : 'Rotation variation',  Min : 0, Max : 45,   Step : 1,  Unit : ' deg', Title : 'Each long plant turns a little off the path. Round plants turn freely.' },
        { Key : 'Vegetation__PathAdvanced__ScaleVariationPercent',   Label : 'Scale variation',     Min : 0, Max : 40,   Step : 1,  Unit : '%',    Title : 'Changes a plant\'s size, never its scallops, so the line language holds.' },
        { Key : 'Vegetation__PathAdvanced__HeightVariationPercent',  Label : 'Height variation',    Min : 0, Max : 40,   Step : 1,  Unit : '%',    Title : 'Apart from scale, so a run undulates.' },
        { Key : 'Vegetation__PathAdvanced__SpacingVariationPercent', Label : 'Spacing variation',   Min : 0, Max : 45,   Step : 1,  Unit : '%',    Title : 'Or it reads as a colonnade.' },
        { Key : 'Vegetation__PathAdvanced__SideOffsetMm',            Label : 'Side offset',         Min : 0, Max : 400,  Step : 5,  Unit : ' mm',  Title : 'Off the line, so a row is not ruled.' },
        { Key : 'Vegetation__PathAdvanced__DepthAcrossMm',           Label : 'Depth across',        Min : 0, Max : 2000, Step : 10, Unit : ' mm',  Title : 'Fits every plant to a bed of this width. 0 keeps each asset\'s own.' },
        { Key : 'Vegetation__PathAdvanced__HeightFitMm',             Label : 'Height',              Min : 0, Max : 4000, Step : 10, Unit : ' mm',  Title : 'Fits every plant to this height, a clipped hedge to its exact line. 0 keeps each asset\'s own.' }
    ];
    // ------------------------------------------------------------

    // MODULE VARIABLES | What the Tool Is Doing
    // ------------------------------------------------------------
    const Na__VegLinear__State = {
        context          : null,
        mode             : 'draw',                                             // <-- 'draw' (armed immediately on switch) | 'edit' (dedicated grip & segment edit)
        selectedUid      : '',
        pendingSelectUid : '',                                                 // <-- Requested by OpenOn before Mount completes
        drawingUid       : '',                                                 // <-- '__armed__' when ready for point 1, or the path uid mid-stroke
        lastClickAt      : 0,
        lastClickX       : 0,
        lastClickY       : 0,
        hoverPoint       : null,                                               // <-- World metres under the pointer, for reticle and rubber band
        hoverNormal      : null,                                               // <-- Wall outward normal under the pointer when drawing Wall Vine paths
        hoverScreen      : null,                                               // <-- Local canvas CSS pixels under the pointer, for floating cursor HUD
        hoverWallInvalid : false,                                              // <-- Wall Vines palette hovering a non-wall surface
        hoverPathUid     : '',                                                 // <-- Existing path hovered under pointer
        hoverInsertPoint : null,                                               // <-- World metres on selected segment when hovering to insert in Edit mode
        nextSeed         : 0,                                                  // <-- Picked when armed, so the first plant shown before click 1 is what click 1 makes
        hoverGrip        : -1,
        hoverAt          : 0,
        hoverLate        : null,                                               // <-- A move inside the throttle, handled when it ends
        hoverTimer       : 0,
        dragGrip         : -1,
        dragMoved        : false,
        dragProxies      : null,
        rightAt          : null,                                               // <-- Right pointerdown coords, so right-drag pan never opens the path menu
        canvasBound      : false,
        body             : null,
        fold             : null,                                               // <-- Folds the Line Tool section: what Escape does when idle
        lineBar          : null,                                               // <-- Active line header bar, updated in place without rebuilding sliders/palette
        unmountPal       : null,
        palMountSeq      : 0,
        palMountPromise  : null
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Selected Path, or Null
    // ------------------------------------------------------------
    function Na__VegLinear__Selected() {
        const uid = Na__VegLinear__State.selectedUid;
        return uid ? Na__VegData__FindPath(Na__VegRun__GetSceneData(), uid) : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Path Currently Mid-Stroke, or Null
    // ------------------------------------------------------------
    function Na__VegLinear__Drawing() {
        const uid = Na__VegLinear__State.drawingUid;
        if (!uid || uid === '__armed__') return null;
        return Na__VegData__FindPath(Na__VegRun__GetSceneData(), uid);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What the Next Path Starts From
    // ------------------------------------------------------------
    function Na__VegLinear__Defaults() {
        return Na__VegRun__GetSceneData().Vegetation__SceneData__Tools.Vegetation__Tools__Linear;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Block the Panel's Rows Work On
    // ------------------------------------------------------------
    function Na__VegLinear__Rules() {
        return Na__VegLinear__Drawing() || Na__VegLinear__Selected() || Na__VegLinear__Defaults();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Copy Planting Rules From an Active Path Back to Next-Line Defaults
    // ------------------------------------------------------------
    // Keeps the next line you click to draw aligned with any spacing, scale, curve,
    // palette or advanced rule you just tuned on the finished path.
    // ------------------------------------------------------------
    function Na__VegLinear__SyncRulesToDefaults(source) {
        const defaults = Na__VegLinear__Defaults();
        if (!source || !defaults || source === defaults) return;
        defaults.Vegetation__Path__PaletteUid = source.Vegetation__Path__PaletteUid;
        defaults.Vegetation__Path__PlantScale = source.Vegetation__Path__PlantScale;
        defaults.Vegetation__Path__SpacingMm  = source.Vegetation__Path__SpacingMm;
        defaults.Vegetation__Path__Curved     = source.Vegetation__Path__Curved === true;
        if (source.Vegetation__Path__Advanced && defaults.Vegetation__Path__Advanced) {
            Object.assign(defaults.Vegetation__Path__Advanced, source.Vegetation__Path__Advanced);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A World Point in Metres as a Saved Point in Mm
    // ------------------------------------------------------------
    function Na__VegLinear__ToMm(point) {
        return [Math.round(point.x * 1000), Math.round(point.y * 1000), Math.round(point.z * 1000)];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Saved Line in Metres, for the Drawing Layer
    // ------------------------------------------------------------
    function Na__VegLinear__LineInMetres(path) {
        const line = Na__VegPath__Line(path.Vegetation__Path__PointsMm, path.Vegetation__Path__Curved === true);
        return line.points.map((p) => [p[0] / 1000, p[1] / 1000, p[2] / 1000]);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does This Path or Active Mix Run Along Vertical Walls?
    // ------------------------------------------------------------
    function Na__VegLinear__IsWallPath(pathOrRules) {
        if (pathOrRules && pathOrRules.Vegetation__Path__Surface === 'Wall') return true;
        const paletteUid = pathOrRules && pathOrRules.Vegetation__Path__PaletteUid;
        if (!paletteUid) return false;
        return Na__VegRun__PaletteItems(paletteUid).some((item) => item && item.recipe && item.weight > 0 && Na__VegData__IsWallRecipe(item.recipe));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Pick a Vertical Wall Point and Normal Under the Pointer, or Null
    // ------------------------------------------------------------
    function Na__VegLinear__WallHitAt(clientX, clientY) {
        const hit = Na__VegPick__AtPointer(clientX, clientY);
        if (!hit || !Na__VegBrush__IsWallNormal(hit.normal)) return null;
        return { point : hit.point, normal : Na__VegBrush__NormalArray(hit.normal) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Where a Click Lands: the Model, or the Level of the Last Point
    // ------------------------------------------------------------
    function Na__VegLinear__PointAt(clientX, clientY, levelM) {
        const hit = Na__VegPick__AtPointer(clientX, clientY);
        if (hit) return hit.point;
        return Na__VegPick__OnLevel(clientX, clientY, levelM);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Canvas's Corner, to Bring a Pointer into the Layer's Pixels
    // ------------------------------------------------------------
    function Na__VegLinear__LocalPointer(event) {
        const rect = Na__VegLinear__State.context.renderer.domElement.getBoundingClientRect();
        return { x : event.clientX - rect.left, y : event.clientY - rect.top };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Which Grip of a Path Is Under a Pointer, or -1
    // ------------------------------------------------------------
    function Na__VegLinear__GripAt(path, event) {
        if (!path) return -1;
        const local = Na__VegLinear__LocalPointer(event);
        const reach = Na__VegShell__Config().Vegetation__DevTools__Config.Vegetation__DevTools__GripRadiusPx + 3;
        const points = path.Vegetation__Path__PointsMm;
        for (let i = points.length - 1; i >= 0; i--) {
            const screen = Na__VegOverlay__ToScreen(points[i][0] / 1000, points[i][1] / 1000, points[i][2] / 1000);
            if (screen && Math.abs(screen.x - local.x) <= reach && Math.abs(screen.y - local.y) <= reach) return i;
        }
        return -1;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | How Far a Pointer Is from a Path's Line, in Pixels
    // ------------------------------------------------------------
    function Na__VegLinear__PixelsFromLine(path, event) {
        const local  = Na__VegLinear__LocalPointer(event);
        const points = Na__VegLinear__LineInMetres(path);
        let best = Infinity;
        let previous = null;
        points.forEach((p) => {
            const screen = Na__VegOverlay__ToScreen(p[0], p[1], p[2]);
            if (screen && previous) {
                const ex = screen.x - previous.x, ey = screen.y - previous.y;
                const lengthSq = ex * ex + ey * ey;
                const t = lengthSq > 0 ? Math.max(0, Math.min(1, ((local.x - previous.x) * ex + (local.y - previous.y) * ey) / lengthSq)) : 0;
                const distance = Math.hypot(previous.x + ex * t - local.x, previous.y + ey * t - local.y);
                if (distance < best) best = distance;
            }
            previous = screen;
        });
        return best;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Which Existing Path Is Under a Pointer (Line or Plant), or Null
    // ------------------------------------------------------------
    function Na__VegLinear__PathAtEvent(event, extraHitPx) {
        const config = Na__VegShell__Config().Vegetation__DevTools__Config;
        const hitPx  = config.Vegetation__DevTools__SegmentHitPx + (extraHitPx || 0);
        const paths  = Na__VegRun__GetSceneData().Vegetation__SceneData__Paths || [];

        // CHECK POLYLINES FIRST | Direct click on a path line or near a grip
        let bestPath = null;
        let bestDist = hitPx;
        for (let i = paths.length - 1; i >= 0; i--) {
            const d = Na__VegLinear__PixelsFromLine(paths[i], event);
            if (d <= bestDist) {
                bestDist = d;
                bestPath = paths[i];
            }
        }
        if (bestPath) return bestPath;

        // CHECK PATH PLANTS | Right-clicking a hedge or border plant picks its owning path
        const ray   = Na__VegPick__RayAt(event.clientX, event.clientY);
        const layer = Na__VegRun__GetLayer();
        if (ray && layer) {
            const hit = layer.pick(ray.origin, ray.direction);
            if (hit && hit.pathUid) {
                const path = Na__VegData__FindPath(Na__VegRun__GetSceneData(), hit.pathUid);
                if (path) {
                    const surface = Na__VegPick__AtPointer(event.clientX, event.clientY);
                    if (surface) {
                        const plant = Na__VegRun__PathPlants(path).find((row) => row.Vegetation__Plop__Uid === hit.uid);
                        if (plant) {
                            const at     = plant.Vegetation__Plop__PositionMm;
                            const size   = Na__VegRun__SizeOf(plant);
                            const isWall = Array.isArray(plant.Vegetation__Plop__WallNormal);
                            const midY   = isWall ? at[1] : (at[1] + size[2] / 2);
                            const middle = Math.hypot(at[0] / 1000 - ray.origin.x, midY / 1000 - ray.origin.y, at[2] / 1000 - ray.origin.z);
                            const reach  = Math.max(size[0], size[1], size[2]) / 2000;
                            if (surface.point.distanceTo(ray.origin) < middle - reach - Na__VegLinear__BEHIND_M) return null;
                        }
                    }
                    return path;
                }
            }
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read the Recipes of a Mix, So Its Plants Can Be Shown Before Any Is Built
    // ------------------------------------------------------------
    function Na__VegLinear__ReadMix(paletteUid) {
        const unread = Na__VegRun__PaletteItems(paletteUid).filter((item) => !item.recipe);
        if (unread.length === 0) return;
        const wasWall = Na__VegLinear__IsWallPath(Na__VegLinear__Rules());
        Promise.all(unread.map((item) => Na__VegRun__EnsureRecipe(item.assetId))).then(() => {
            if (Na__VegLinear__State.body && wasWall !== Na__VegLinear__IsWallPath(Na__VegLinear__Rules())) {
                Na__VegLinear__PaintPanel();
            }
            Na__VegTools__Repaint();
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep the Canvas Cursor Honest for Draw, Edit, Grip and Insert States
    // ------------------------------------------------------------
    function Na__VegLinear__SetCursor() {
        const state = Na__VegLinear__State;
        if (!state.context || Na__VegTools__Current() !== Na__VegLinear__Tool) return;
        const canvas = state.context.renderer.domElement;
        if (state.hoverGrip >= 0 || state.dragGrip >= 0) {
            canvas.style.cursor = 'move';
            return;
        }
        if (state.mode === 'draw') {
            canvas.style.cursor = 'crosshair';
            return;
        }
        if (state.hoverInsertPoint) {
            canvas.style.cursor = 'copy';
            return;
        }
        canvas.style.cursor = state.hoverPathUid ? 'pointer' : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a Length in Metres for HUD and Bar Readouts
    // ------------------------------------------------------------
    function Na__VegLinear__FormatLength(mm) {
        const metres = (Number(mm) || 0) / 1000;
        if (metres < 1) return Math.round(Number(mm) || 0) + ' mm';
        return metres.toFixed(1) + ' m';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Modes and Drawing a Path
// -----------------------------------------------------------------------------

    // FUNCTION | Arm Draw Mode Ready to Start a New Line on the First Click
    // ------------------------------------------------------------
    function Na__VegLinear__EnterDrawMode(options) {
        const opts  = options || {};
        const state = Na__VegLinear__State;
        state.mode             = 'draw';
        if (opts.keepSelected !== true) state.selectedUid = '';
        state.drawingUid       = '__armed__';                                  // <-- The path record is created on the first click
        state.hoverPathUid     = '';
        state.hoverInsertPoint = null;
        state.hoverGrip        = -1;
        state.nextSeed         = Math.floor(Math.random() * Na__VegLinear__SEED_RANGE);
        Na__VegLinear__ReadMix(Na__VegLinear__Defaults().Vegetation__Path__PaletteUid);
        Na__VegLinear__SetCursor();
        if (opts.fullPaint !== false) Na__VegLinear__PaintPanel();
        else Na__VegLinear__PaintLineBar();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // FUNCTION | Switch to Edit Mode (Optionally Focusing One Existing Path)
    // ------------------------------------------------------------
    async function Na__VegLinear__EnterEditMode(pathUid) {
        const state = Na__VegLinear__State;
        if (Na__VegLinear__Drawing()) {
            await Na__VegLinear__FinishDrawing(false);
        }
        state.mode             = 'edit';
        state.drawingUid       = '';
        state.hoverPoint       = null;
        state.hoverNormal      = null;
        state.hoverWallInvalid = false;
        state.hoverInsertPoint = null;
        if (pathUid !== undefined) {
            state.selectedUid = pathUid && Na__VegData__FindPath(Na__VegRun__GetSceneData(), pathUid) ? pathUid : '';
        }
        const selected = Na__VegLinear__Selected();
        if (selected) {
            const items = Na__VegRun__PaletteItems(selected.Vegetation__Path__PaletteUid);
            for (const item of items) await Na__VegRun__EnsureRecipe(item.assetId);
        }
        Na__VegLinear__SetCursor();
        Na__VegLinear__PaintPanel();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Plants the Next Click Would Add, Worked Out but Not Built
    // ------------------------------------------------------------
    // Adam, 11-Nov-2026: "show previews of the assets as you draw the line otherwise its hard to
    // understand what your doing". Before click 1, shows the path's first plant right under the
    // pointer; mid-stroke, shows every plant the next click adds plus the curve it will follow.
    // Returns { plants, line, totalPlants, totalMm, segMm }.
    // ------------------------------------------------------------
    function Na__VegLinear__Ghosts() {
        const state = Na__VegLinear__State;
        const none  = { plants : [], line : null, totalPlants : 0, totalMm : 0, segMm : 0 };
        if (state.mode !== 'draw' || !state.drawingUid || !state.hoverPoint || state.hoverWallInvalid || state.hoverGrip >= 0) {
            return none;
        }
        const hoverMm = Na__VegLinear__ToMm(state.hoverPoint);
        const drawing = Na__VegLinear__Drawing();

        if (!drawing) {
            const defaults = Na__VegLinear__Defaults();
            const isWall   = Na__VegLinear__IsWallPath(defaults);
            const ghost    = Object.assign({}, defaults, {
                Vegetation__Path__Uid          : '__ghost__',
                Vegetation__Path__PointsMm     : [hoverMm, [hoverMm[0] + 1, hoverMm[1], hoverMm[2]]],
                Vegetation__Path__Seed         : state.nextSeed || 1,
                Vegetation__Path__Curved       : false,
                Vegetation__Path__PlantChanges : null
            });
            if (isWall && state.hoverNormal) {
                ghost.Vegetation__Path__Surface      = 'Wall';
                ghost.Vegetation__Path__PointNormals = [state.hoverNormal, state.hoverNormal];
            }
            const first = Na__VegRun__PathPlants(ghost).slice(0, 1);
            return { plants : first, line : null, totalPlants : first.length, totalMm : 0, segMm : 0 };
        }

        const points = drawing.Vegetation__Path__PointsMm;
        if (points.length === 0) return none;
        const last = points[points.length - 1];
        if (last[0] === hoverMm[0] && last[1] === hoverMm[1] && last[2] === hoverMm[2]) {
            const curLine   = Na__VegPath__Line(points, drawing.Vegetation__Path__Curved === true);
            const curPlants = Na__VegRun__PathPlants(drawing);
            return { plants : [], line : null, totalPlants : curPlants.length, totalMm : curLine.total, segMm : 0 };
        }
        const ghost = Object.assign({}, drawing, { Vegetation__Path__PointsMm : points.concat([hoverMm]) });
        if (drawing.Vegetation__Path__Surface === 'Wall' && Array.isArray(drawing.Vegetation__Path__PointNormals)) {
            const lastNorm = drawing.Vegetation__Path__PointNormals[drawing.Vegetation__Path__PointNormals.length - 1] || [0, 0, 1];
            ghost.Vegetation__Path__PointNormals = drawing.Vegetation__Path__PointNormals.concat([state.hoverNormal || lastNorm]);
        }
        const havePlants = Na__VegRun__PathPlants(drawing);
        const have       = new Set(havePlants.map((plant) => plant.Vegetation__Plop__Uid));
        const allGhost   = Na__VegRun__PathPlants(ghost);
        const ghostLine  = Na__VegPath__Line(ghost.Vegetation__Path__PointsMm, drawing.Vegetation__Path__Curved === true);
        const segMm      = Math.hypot(hoverMm[0] - last[0], hoverMm[1] - last[1], hoverMm[2] - last[2]);
        return {
            plants      : allGhost.filter((plant) => !have.has(plant.Vegetation__Plop__Uid)),
            line        : drawing.Vegetation__Path__Curved === true ? Na__VegLinear__LineInMetres(ghost) : null,
            totalPlants : allGhost.length,
            totalMm     : ghostLine.total,
            segMm       : segMm
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put a New Point on the Path Being Drawn
    // ------------------------------------------------------------
    async function Na__VegLinear__AddPoint(point, wallNormal) {
        const state     = Na__VegLinear__State;
        const sceneData = Na__VegRun__GetSceneData();
        let path        = Na__VegLinear__Drawing();
        if (!path) {
            Na__VegShell__BeforeChange('');
            state.selectedUid = '';                                            // <-- Detach any previously finished path cleanly
            const defaults = Na__VegLinear__Defaults();
            const uid      = Na__VegData__NextUid('P', sceneData.Vegetation__SceneData__Paths, 'Vegetation__Path__Uid');
            path = JSON.parse(JSON.stringify(defaults));                       // <-- Every parameter written, as the plan says
            path.Vegetation__Path__Uid      = uid;
            path.Vegetation__Path__Name     = 'Path ' + uid.replace(/^P0*/, '');
            path.Vegetation__Path__PointsMm = [];
            path.Vegetation__Path__Seed     = state.nextSeed || Math.floor(Math.random() * Na__VegLinear__SEED_RANGE);
            delete path.Vegetation__Path__PlantChanges;                        // <-- A new path of its own: another's plants changed by hand are not its
            path.Vegetation__Path__PaletteUid = defaults.Vegetation__Path__PaletteUid || await Na__VegPalUi__Ensure();
            if (wallNormal) {
                path.Vegetation__Path__Surface      = 'Wall';
                path.Vegetation__Path__PointNormals = [];
            }
            sceneData.Vegetation__SceneData__Paths.push(path);
            state.drawingUid = uid;
        }
        path.Vegetation__Path__PointsMm.push(Na__VegLinear__ToMm(point));
        if (path.Vegetation__Path__Surface === 'Wall') {
            if (!Array.isArray(path.Vegetation__Path__PointNormals)) path.Vegetation__Path__PointNormals = [];
            path.Vegetation__Path__PointNormals.push(wallNormal || [0, 0, 1]);
        }
        Na__VegShell__MarkChanged();
        Na__VegLinear__PaintLineBar();
        Na__VegTools__Repaint();
        await Na__VegRun__PinInUse();
        await Na__VegRun__SyncPlants();
        Na__VegLinear__PaintLineBar();
    }
    // ------------------------------------------------------------


    // FUNCTION | Take Back the Last Point of the In-Progress Line
    // ------------------------------------------------------------
    async function Na__VegLinear__UndoLastPoint() {
        const state   = Na__VegLinear__State;
        const drawing = Na__VegLinear__Drawing();
        if (!drawing || drawing.Vegetation__Path__PointsMm.length === 0) return;
        drawing.Vegetation__Path__PointsMm.pop();
        if (Array.isArray(drawing.Vegetation__Path__PointNormals)) {
            drawing.Vegetation__Path__PointNormals.pop();
        }
        if (drawing.Vegetation__Path__PointsMm.length === 0) {
            const sceneData = Na__VegRun__GetSceneData();
            sceneData.Vegetation__SceneData__Paths = sceneData.Vegetation__SceneData__Paths.filter((row) => row !== drawing);
            state.drawingUid = state.mode === 'draw' ? '__armed__' : '';
        }
        Na__VegLinear__PaintLineBar();
        await Na__VegLinear__Changed();
    }
    // ------------------------------------------------------------


    // FUNCTION | Finish the Path Being Drawn
    // ------------------------------------------------------------
    // A path of one point draws nothing and is not kept. In Draw mode, stays armed
    // with the finished path active in the top bar so rules/grips can be tweaked right
    // away OR the next click anywhere on the model starts a fresh line immediately.
    // ------------------------------------------------------------
    async function Na__VegLinear__FinishDrawing(stayArmed) {
        const state = Na__VegLinear__State;
        const path  = Na__VegLinear__Drawing();
        const keepDraw = stayArmed !== false && state.mode === 'draw';
        state.drawingUid = keepDraw ? '__armed__' : '';
        if (!keepDraw) {
            state.hoverPoint       = null;
            state.hoverNormal      = null;
            state.hoverWallInvalid = false;
        }
        state.nextSeed = Math.floor(Math.random() * Na__VegLinear__SEED_RANGE);
        if (path) {
            if (path.Vegetation__Path__PointsMm.length < 2) {
                const sceneData = Na__VegRun__GetSceneData();
                sceneData.Vegetation__SceneData__Paths = sceneData.Vegetation__SceneData__Paths.filter((row) => row !== path);
                await Na__VegRun__SyncPlants();
            } else {
                state.selectedUid = path.Vegetation__Path__Uid;
                Na__VegLinear__SyncRulesToDefaults(path);
            }
        }
        Na__VegLinear__SetCursor();
        Na__VegLinear__PaintLineBar();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // FUNCTION | Throw Away the Path Being Drawn
    // ------------------------------------------------------------
    async function Na__VegLinear__CancelDrawing() {
        const state = Na__VegLinear__State;
        const path  = Na__VegLinear__Drawing();
        state.drawingUid = state.mode === 'draw' ? '__armed__' : '';
        state.nextSeed   = Math.floor(Math.random() * Na__VegLinear__SEED_RANGE);
        if (path) {
            const sceneData = Na__VegRun__GetSceneData();
            sceneData.Vegetation__SceneData__Paths = sceneData.Vegetation__SceneData__Paths.filter((row) => row !== path);
            await Na__VegRun__SyncPlants();
        }
        Na__VegLinear__SetCursor();
        Na__VegLinear__PaintLineBar();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Editing a Path, Focus and Right-Click Menu
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Bring the Picture into Line After an Edit, and Say So
    // ------------------------------------------------------------
    async function Na__VegLinear__Changed() {
        Na__VegShell__MarkChanged();
        Na__VegTools__Repaint();
        await Na__VegRun__SyncPlants();
        Na__VegLinear__PaintLineBar();
    }
    // ------------------------------------------------------------


    // FUNCTION | Take a Point Out of the Selected Path
    // ------------------------------------------------------------
    async function Na__VegLinear__RemovePoint(index) {
        const path = Na__VegLinear__Selected();
        if (!path) return;
        Na__VegShell__BeforeChange('');
        path.Vegetation__Path__PointsMm.splice(index, 1);
        if (Array.isArray(path.Vegetation__Path__PointNormals)) {
            path.Vegetation__Path__PointNormals.splice(index, 1);
        }
        Na__VegLinear__State.hoverGrip = -1;
        if (path.Vegetation__Path__PointsMm.length < 2) {
            await Na__VegLinear__DeletePath(path.Vegetation__Path__Uid, true);
            return;
        }
        await Na__VegLinear__Changed();
    }
    // ------------------------------------------------------------


    // FUNCTION | Reroll a Path's Seed and Repopulate Its Plants
    // ------------------------------------------------------------
    async function Na__VegLinear__NewSeedFor(uid) {
        const targetUid = uid || Na__VegLinear__State.selectedUid;
        const path = targetUid ? Na__VegData__FindPath(Na__VegRun__GetSceneData(), targetUid) : null;
        if (!path) return;
        Na__VegShell__BeforeChange('');
        path.Vegetation__Path__Seed = Math.floor(Math.random() * Na__VegLinear__SEED_RANGE);
        delete path.Vegetation__Path__PlantChanges;                            // <-- Different plants: a change by hand was to one that is no longer there
        await Na__VegLinear__Changed();
    }
    // ------------------------------------------------------------


    // FUNCTION | Delete a Path by Uid (or the Selected Path)
    // ------------------------------------------------------------
    async function Na__VegLinear__DeletePath(uid, alreadyRemembered) {
        const state     = Na__VegLinear__State;
        const targetUid = uid || state.selectedUid;
        const path      = targetUid ? Na__VegData__FindPath(Na__VegRun__GetSceneData(), targetUid) : null;
        if (!path) return;
        if (alreadyRemembered !== true) Na__VegShell__BeforeChange('');
        const sceneData = Na__VegRun__GetSceneData();
        sceneData.Vegetation__SceneData__Paths = sceneData.Vegetation__SceneData__Paths.filter((row) => row !== path);
        if (state.selectedUid === targetUid) state.selectedUid = '';
        if (state.hoverPathUid === targetUid) state.hoverPathUid = '';
        await Na__VegLinear__Changed();
        Na__VegLinear__PaintPanel();
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn a Path into Single Plants
    // ------------------------------------------------------------
    // One way, with undo. They keep a stroke uid so they can still be managed together.
    // ------------------------------------------------------------
    async function Na__VegLinear__BakePath(uid) {
        const state     = Na__VegLinear__State;
        const targetUid = uid || state.selectedUid;
        const path      = targetUid ? Na__VegData__FindPath(Na__VegRun__GetSceneData(), targetUid) : null;
        if (!path) return;
        Na__VegShell__BeforeChange('');
        const sceneData = Na__VegRun__GetSceneData();
        const plops     = sceneData.Vegetation__SceneData__Plops;
        const stroke    = Na__VegData__NextStrokeUid(plops, sceneData.Vegetation__SceneData__Patches);
        Na__VegRun__PathPlants(path).forEach((plant) => {
            const plop = {
                Vegetation__Plop__Uid        : Na__VegData__NextUid('A', plops, 'Vegetation__Plop__Uid'),
                Vegetation__Plop__AssetId    : plant.Vegetation__Plop__AssetId,
                Vegetation__Plop__Seed       : plant.Vegetation__Plop__Seed,
                Vegetation__Plop__PositionMm : plant.Vegetation__Plop__PositionMm,
                Vegetation__Plop__YawDeg     : plant.Vegetation__Plop__YawDeg,
                Vegetation__Plop__SizeMm     : plant.Vegetation__Plop__SizeMm,
                Vegetation__Plop__StrokeUid  : stroke
            };
            if (plant.Vegetation__Plop__Scale) plop.Vegetation__Plop__Scale = plant.Vegetation__Plop__Scale;
            if (plant.Vegetation__Plop__Ends) plop.Vegetation__Plop__Ends = plant.Vegetation__Plop__Ends;
            if (plant.Vegetation__Plop__WallNormal) plop.Vegetation__Plop__WallNormal = plant.Vegetation__Plop__WallNormal.slice();
            if (Array.isArray(plant.Vegetation__Plop__StemsMm)) plop.Vegetation__Plop__StemsMm = JSON.parse(JSON.stringify(plant.Vegetation__Plop__StemsMm));
            plops.push(plop);
        });
        sceneData.Vegetation__SceneData__Paths = sceneData.Vegetation__SceneData__Paths.filter((row) => row !== path);
        if (state.selectedUid === targetUid) state.selectedUid = '';
        if (state.hoverPathUid === targetUid) state.hoverPathUid = '';
        await Na__VegLinear__Changed();
        Na__VegLinear__PaintPanel();
        Na__VegShell__Toast('Baked into single plants: In Project lists them as stroke ' + stroke + '.', false);
    }
    // ------------------------------------------------------------


    // FUNCTION | Frame the Camera onto a Path
    // ------------------------------------------------------------
    function Na__VegLinear__FocusPath(uid) {
        const state   = Na__VegLinear__State;
        const context = state.context;
        if (!context || !context.camera || !context.controls) return;
        const path = uid ? Na__VegData__FindPath(Na__VegRun__GetSceneData(), uid) : null;
        if (!path || !Array.isArray(path.Vegetation__Path__PointsMm) || path.Vegetation__Path__PointsMm.length === 0) return;

        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        const plants = Na__VegRun__PathPlants(path);
        if (plants.length > 0) {
            plants.forEach((plant) => {
                const pos    = plant.Vegetation__Plop__PositionMm;
                const size   = Na__VegRun__SizeOf(plant);
                const reach  = Math.max(size[0], size[1]);
                const isWall = Array.isArray(plant.Vegetation__Plop__WallNormal);
                minX = Math.min(minX, pos[0] - reach); maxX = Math.max(maxX, pos[0] + reach);
                minY = Math.min(minY, isWall ? pos[1] - size[2] / 2 : pos[1]);
                maxY = Math.max(maxY, isWall ? pos[1] + size[2] / 2 : pos[1] + size[2]);
                minZ = Math.min(minZ, pos[2] - reach); maxZ = Math.max(maxZ, pos[2] + reach);
            });
        } else {
            path.Vegetation__Path__PointsMm.forEach((p) => {
                minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
                minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1] + 800);
                minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]);
            });
        }
        const radius = Math.max(maxX - minX, maxY - minY, maxZ - minZ) / 2000;
        const reachM = Math.max(Na__VegLinear__FOCUS_MIN_M, radius * Na__VegLinear__FOCUS_FACTOR);
        const offset = context.camera.position.clone().sub(context.controls.target).setLength(reachM);
        context.controls.target.set((minX + maxX) / 2000, (minY + maxY) / 2000, (minZ + maxZ) / 2000);
        context.camera.position.copy(context.controls.target).add(offset);
        context.controls.update();
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // HANDLERS | Canvas Pointer-Leave and Right-Click Context Menu on Paths
    // ------------------------------------------------------------
    // Respects RightClickSlopPx so right-drag pan stays completely undisturbed.
    // ------------------------------------------------------------
    function Na__VegLinear__OnPointerLeave() {
        const state = Na__VegLinear__State;
        if (Na__VegTools__Current() !== Na__VegLinear__Tool) return;
        state.hoverScreen      = null;
        state.hoverPoint       = null;
        state.hoverNormal      = null;
        state.hoverWallInvalid = false;
        state.hoverPathUid     = '';
        state.hoverInsertPoint = null;
        state.hoverGrip        = -1;
        Na__VegTools__Repaint();
    }
    function Na__VegLinear__OnRightDown(event) {
        if (event.button === 2) {
            Na__VegLinear__State.rightAt = { x : event.clientX, y : event.clientY };
        }
    }
    function Na__VegLinear__OnContextMenu(event) {
        const state = Na__VegLinear__State;
        const from  = state.rightAt;
        state.rightAt = null;
        if (Na__VegTools__Current() !== Na__VegLinear__Tool) return;
        const dev  = Na__VegShell__Config().Vegetation__DevTools__Config;
        const slop = dev && Number.isFinite(dev.Vegetation__DevTools__RightClickSlopPx) ? dev.Vegetation__DevTools__RightClickSlopPx : 4;
        if (from && (Math.abs(event.clientX - from.x) > slop || Math.abs(event.clientY - from.y) > slop)) return;

        // MID-STROKE QUICK MENU | Convenient Finish / Undo / Cancel right under the pointer
        const drawing = Na__VegLinear__Drawing();
        if (drawing) {
            event.preventDefault();
            event.stopImmediatePropagation();                                  // <-- TrueVision: its model menu must not open over this one
            const pts  = drawing.Vegetation__Path__PointsMm.length;
            const rows = [];
            if (pts >= 2) {
                rows.push({ id : 'naVegLineMenuFinish', label : 'Finish line', hint : 'Enter', action : () => Na__VegLinear__FinishDrawing(true) });
            }
            if (pts >= 1) {
                rows.push({ id : 'naVegLineMenuUndoPt', label : 'Undo last point', hint : 'Backspace', action : Na__VegLinear__UndoLastPoint });
            }
            Na__EntPopup__Open({
                title    : (drawing.Vegetation__Path__Name || drawing.Vegetation__Path__Uid) + ' (' + pts + (pts === 1 ? ' pt)' : ' pts)'),
                owner    : [],
                x        : event.clientX,
                y        : event.clientY,
                rows,
                swaps    : [],
                lastRows : [
                    { id : 'naVegLineMenuCancel', label : 'Cancel line', hint : 'Esc', danger : true, action : Na__VegLinear__CancelDrawing }
                ]
            });
            return;
        }

        // EXISTING PATH MENU | Edit, Regenerate, Focus, Bake, Delete (mirrors Brush Tool's patch menu)
        const path = Na__VegLinear__PathAtEvent(event, 4);
        if (!path) return;
        event.preventDefault();
        event.stopImmediatePropagation();                                      // <-- TrueVision: its model menu must not open over this one

        const uid    = path.Vegetation__Path__Uid;
        const name   = path.Vegetation__Path__Name || uid;
        const count  = Na__VegRun__PathPlants(path).length;
        const line   = Na__VegPath__Line(path.Vegetation__Path__PointsMm, path.Vegetation__Path__Curved === true);
        const isEdit = state.mode === 'edit' && state.selectedUid === uid;
        const work   = Na__VegData__Work();
        const owner  = Na__SceneChanges__OwnerLines(work.summary, 'path:' + uid, work.me && work.me.code, Na__VegData__IsOnServer('path', uid));

        const rows = [];
        if (isEdit) {
            rows.push({ id : 'naVegLineMenuNew', label : 'Finish editing & draw new line', action : () => Na__VegLinear__EnterDrawMode() });
        } else {
            rows.push({ id : 'naVegLineMenuEdit', label : 'Edit path', hint : 'grips & rules', action : () => Na__VegLinear__EnterEditMode(uid) });
        }
        rows.push({ id : 'naVegLineMenuSeed', label : 'Regenerate (new seed)', action : () => Na__VegLinear__NewSeedFor(uid) });
        rows.push({ id : 'naVegLineMenuFocus', label : 'Focus view', action : () => Na__VegLinear__FocusPath(uid) });
        rows.push({ id : 'naVegLineMenuBake', label : 'Bake to single plants', action : () => Na__VegLinear__BakePath(uid) });

        Na__EntPopup__Open({
            title    : name + ' (' + count + (count === 1 ? ' plant · ' : ' plants · ') + Na__VegLinear__FormatLength(line.total) + ')',
            owner,
            x        : event.clientX,
            y        : event.clientY,
            rows,
            swaps    : [],
            lastRows : [
                { id : 'naVegLineMenuDelete', label : 'Delete path', danger : true, action : () => Na__VegLinear__DeletePath(uid) }
            ]
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Attach or Detach the Canvas Context-Menu & Leave Listeners
    // ------------------------------------------------------------
    function Na__VegLinear__BindCanvas(on) {
        const state  = Na__VegLinear__State;
        const canvas = state.context && state.context.renderer ? state.context.renderer.domElement : null;
        if (!canvas || state.canvasBound === on) return;
        state.canvasBound = on;
        const way = on ? 'addEventListener' : 'removeEventListener';
        canvas[way]('pointerleave', Na__VegLinear__OnPointerLeave);
        canvas[way]('pointerdown', Na__VegLinear__OnRightDown);
        canvas[way]('contextmenu', Na__VegLinear__OnContextMenu, true);        // <-- Capture: heard before TrueVision's model menu
        if (!on) Na__EntPopup__Close();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Tool on the Model
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | The Tool Itself
    // ------------------------------------------------------------
    const Na__VegLinear__Tool = {
        name : 'linear',

        onPress(event) {
            const state = Na__VegLinear__State;
            if (Na__VegLinear__Drawing()) return false;                        // <-- Mid-stroke takes plain clicks, so a drag still orbits
            const grip = Na__VegLinear__GripAt(Na__VegLinear__Selected(), event);
            if (grip < 0) return false;
            state.dragGrip    = grip;
            state.dragMoved   = false;
            state.dragProxies = null;
            return true;                                                       // <-- Taken: the orbit stands down until release
        },

        onDrag(event) {
            const state = Na__VegLinear__State;
            const path  = Na__VegLinear__Selected();
            if (!path || state.dragGrip < 0) return;
            const isWall = path.Vegetation__Path__Surface === 'Wall';
            if (isWall) {
                const hit = Na__VegLinear__WallHitAt(event.clientX, event.clientY);
                if (!hit) return;
                if (!state.dragMoved) Na__VegShell__BeforeChange('');
                state.dragMoved = true;
                path.Vegetation__Path__PointsMm[state.dragGrip] = Na__VegLinear__ToMm(hit.point);
                if (Array.isArray(path.Vegetation__Path__PointNormals)) {
                    path.Vegetation__Path__PointNormals[state.dragGrip] = hit.normal;
                }
                state.dragProxies = Na__VegRun__PathPlants(path);
                Na__VegTools__Repaint();
                return;
            }
            const held  = path.Vegetation__Path__PointsMm[state.dragGrip];
            const point = Na__VegLinear__PointAt(event.clientX, event.clientY, held[1] / 1000);
            if (!point) return;
            if (!state.dragMoved) Na__VegShell__BeforeChange('');
            state.dragMoved = true;
            path.Vegetation__Path__PointsMm[state.dragGrip] = Na__VegLinear__ToMm(point);
            state.dragProxies = Na__VegRun__PathPlants(path);                  // <-- Sums only: the real plants draw on release
            Na__VegTools__Repaint();
        },

        onRelease() {
            const state = Na__VegLinear__State;
            const moved = state.dragMoved;
            state.dragGrip    = -1;
            state.dragMoved   = false;
            state.dragProxies = null;
            Na__VegLinear__SetCursor();
            if (moved) Na__VegLinear__Changed();
        },

        onClick(event) {
            const state  = Na__VegLinear__State;
            const config = Na__VegShell__Config().Vegetation__DevTools__Config;

            // DRAW MODE | First click starts a new line immediately; double-click finishes
            if (state.mode === 'draw') {
                const drawing = Na__VegLinear__Drawing();
                const now     = performance.now();
                const again   = Boolean(drawing)
                    && (now - state.lastClickAt) < config.Vegetation__DevTools__DoubleClickMs
                    && Math.abs(event.clientX - state.lastClickX) <= config.Vegetation__DevTools__ClickThresholdPx
                    && Math.abs(event.clientY - state.lastClickY) <= config.Vegetation__DevTools__ClickThresholdPx;
                state.lastClickAt = now;
                state.lastClickX  = event.clientX;
                state.lastClickY  = event.clientY;
                if (again) {
                    Na__VegLinear__FinishDrawing(true);
                    return;
                }
                const isWall = Na__VegLinear__IsWallPath(drawing || Na__VegLinear__Defaults());
                if (isWall) {
                    const hit = Na__VegLinear__WallHitAt(event.clientX, event.clientY);
                    if (!hit) {
                        Na__VegShell__Toast('Wall Vines attach to vertical walls. Click along or up a wall facade.', false);
                        return;
                    }
                    Na__VegLinear__AddPoint(hit.point, hit.normal);
                    return;
                }
                const last  = drawing && drawing.Vegetation__Path__PointsMm.length > 0
                    ? drawing.Vegetation__Path__PointsMm[drawing.Vegetation__Path__PointsMm.length - 1]
                    : null;
                const point = Na__VegLinear__PointAt(event.clientX, event.clientY, last ? last[1] / 1000 : 0);
                if (point) Na__VegLinear__AddPoint(point);
                return;
            }

            // EDIT MODE | On the selected path's line, insert a new control point
            const selected = Na__VegLinear__Selected();
            if (selected && Na__VegLinear__PixelsFromLine(selected, event) <= config.Vegetation__DevTools__SegmentHitPx) {
                const isWall = selected.Vegetation__Path__Surface === 'Wall';
                if (isWall) {
                    const hit = Na__VegLinear__WallHitAt(event.clientX, event.clientY);
                    if (hit) {
                        Na__VegShell__BeforeChange('');
                        const mm  = Na__VegLinear__ToMm(hit.point);
                        const idx = Na__VegPath__InsertIndex(selected.Vegetation__Path__PointsMm, mm, true);
                        selected.Vegetation__Path__PointsMm.splice(idx, 0, mm);
                        if (Array.isArray(selected.Vegetation__Path__PointNormals)) {
                            selected.Vegetation__Path__PointNormals.splice(idx, 0, hit.normal);
                        }
                        Na__VegLinear__Changed();
                    }
                    return;
                }
                const point = Na__VegLinear__PointAt(event.clientX, event.clientY, selected.Vegetation__Path__PointsMm[0][1] / 1000);
                if (point) {
                    Na__VegShell__BeforeChange('');
                    const mm = Na__VegLinear__ToMm(point);
                    selected.Vegetation__Path__PointsMm.splice(Na__VegPath__InsertIndex(selected.Vegetation__Path__PointsMm, mm), 0, mm);
                    Na__VegLinear__Changed();
                }
                return;
            }

            // EDIT MODE | Another path's line selects it; empty ground lets go of selection
            const paths = Na__VegRun__GetSceneData().Vegetation__SceneData__Paths;
            let found = '';
            paths.forEach((path) => {
                if (!found && Na__VegLinear__PixelsFromLine(path, event) <= config.Vegetation__DevTools__SegmentHitPx) {
                    found = path.Vegetation__Path__Uid;
                }
            });
            state.selectedUid      = found;
            state.hoverInsertPoint = null;
            Na__VegLinear__SetCursor();
            Na__VegLinear__PaintPanel();
            Na__VegTools__Repaint();
        },

        onHover(event) {
            const state = Na__VegLinear__State;
            const now   = performance.now();
            if (now - state.hoverAt < Na__VegLinear__HOVER_MS) {
                // THE LAST MOVE IS NEVER DROPPED | Or the band and reticle stop short of where the pointer came to rest
                state.hoverLate = { clientX : event.clientX, clientY : event.clientY };
                if (!state.hoverTimer) {
                    state.hoverTimer = window.setTimeout(() => {
                        state.hoverTimer = 0;
                        const late = state.hoverLate;
                        state.hoverLate = null;
                        if (late && Na__VegTools__Current() === Na__VegLinear__Tool) Na__VegLinear__Tool.onHover(late);
                    }, Na__VegLinear__HOVER_MS);
                }
                return;
            }
            state.hoverAt     = now;
            state.hoverLate   = null;
            state.hoverScreen = Na__VegLinear__LocalPointer(event);

            const drawing  = Na__VegLinear__Drawing();
            const selected = Na__VegLinear__Selected();
            const config   = Na__VegShell__Config().Vegetation__DevTools__Config;

            // GRIP HOVER | Available whenever a path is selected and not actively mid-stroke
            if (!drawing && selected) {
                const grip = Na__VegLinear__GripAt(selected, event);
                if (grip >= 0) {
                    state.hoverGrip        = grip;
                    state.hoverInsertPoint = null;
                    state.hoverPathUid     = '';
                    state.hoverWallInvalid = false;
                    Na__VegLinear__SetCursor();
                    Na__VegTools__Repaint();
                    return;
                }
            }
            state.hoverGrip = -1;

            if (state.mode === 'draw') {
                const isWall = Na__VegLinear__IsWallPath(drawing || Na__VegLinear__Defaults());
                if (isWall) {
                    const rawHit = Na__VegPick__AtPointer(event.clientX, event.clientY);
                    if (rawHit && Na__VegBrush__IsWallNormal(rawHit.normal)) {
                        state.hoverPoint       = rawHit.point;
                        state.hoverNormal      = Na__VegBrush__NormalArray(rawHit.normal);
                        state.hoverWallInvalid = false;
                    } else {
                        state.hoverPoint       = rawHit ? rawHit.point : null;
                        state.hoverNormal      = null;
                        state.hoverWallInvalid = Boolean(rawHit);
                    }
                } else {
                    const points = drawing ? drawing.Vegetation__Path__PointsMm : [];
                    const levelM = points.length > 0 ? points[points.length - 1][1] / 1000 : 0;
                    state.hoverPoint       = Na__VegLinear__PointAt(event.clientX, event.clientY, levelM);
                    state.hoverNormal      = null;
                    state.hoverWallInvalid = false;
                }
                state.hoverInsertPoint = null;
                state.hoverPathUid     = '';
                Na__VegLinear__SetCursor();
                Na__VegTools__Repaint();
                return;
            }

            // EDIT MODE HOVER | Segment insert preview or path hover highlight
            state.hoverPoint       = null;
            state.hoverNormal      = null;
            state.hoverWallInvalid = false;
            if (selected && Na__VegLinear__PixelsFromLine(selected, event) <= config.Vegetation__DevTools__SegmentHitPx) {
                const isWall = selected.Vegetation__Path__Surface === 'Wall';
                const hit    = isWall
                    ? Na__VegLinear__WallHitAt(event.clientX, event.clientY)
                    : { point : Na__VegLinear__PointAt(event.clientX, event.clientY, selected.Vegetation__Path__PointsMm[0][1] / 1000), normal : null };
                state.hoverInsertPoint = hit && hit.point ? hit.point : null;
                state.hoverNormal      = hit && hit.normal ? hit.normal : null;
                state.hoverPathUid     = selected.Vegetation__Path__Uid;
            } else {
                state.hoverInsertPoint = null;
                let foundUid = '';
                const paths = Na__VegRun__GetSceneData().Vegetation__SceneData__Paths || [];
                for (let i = paths.length - 1; i >= 0; i--) {
                    if (Na__VegLinear__PixelsFromLine(paths[i], event) <= config.Vegetation__DevTools__SegmentHitPx) {
                        foundUid = paths[i].Vegetation__Path__Uid;
                        break;
                    }
                }
                state.hoverPathUid = foundUid;
            }
            Na__VegLinear__SetCursor();
            Na__VegTools__Repaint();
        },

        onKey(event) {
            const state   = Na__VegLinear__State;
            const drawing = Na__VegLinear__Drawing();

            if (drawing) {
                if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Finish)) {
                    Na__VegLinear__FinishDrawing(true);
                    return true;
                }
                if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Cancel)) {
                    Na__VegLinear__CancelDrawing();
                    return true;
                }
                if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.RemoveLastPoint)) {
                    Na__VegLinear__UndoLastPoint();
                    return true;
                }
                return false;
            }

            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Cancel)) {
                if (state.mode === 'edit' && state.selectedUid) {
                    state.selectedUid      = '';
                    state.hoverInsertPoint = null;
                    Na__VegLinear__SetCursor();
                    Na__VegLinear__PaintPanel();
                    Na__VegTools__Repaint();
                    return true;
                }
                if (state.fold) {
                    state.fold();                                              // <-- Stop Line Tool, mirroring Brush Tool's Escape
                    return true;
                }
                return false;
            }

            if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Delete)) {
                if (state.hoverGrip >= 0) {
                    Na__VegLinear__RemovePoint(state.hoverGrip);
                    return true;
                }
                if (state.selectedUid) {
                    Na__VegLinear__DeletePath(state.selectedUid);
                    return true;
                }
            }
            return false;
        },

        paint(pen) {
            const state      = Na__VegLinear__State;
            const sceneData  = Na__VegRun__GetSceneData();
            const gripRadius = Na__VegShell__Config().Vegetation__DevTools__Config.Vegetation__DevTools__GripRadiusPx;
            const drawing    = Na__VegLinear__Drawing();
            const selected   = Na__VegLinear__Selected();
            const rules      = Na__VegLinear__Rules();
            const isWall     = Na__VegLinear__IsWallPath(drawing || (state.mode === 'edit' ? selected : null) || Na__VegLinear__Defaults());

            // EXISTING PATHS AND GRIPS
            sceneData.Vegetation__SceneData__Paths.forEach((path) => {
                const uid        = path.Vegetation__Path__Uid;
                const isSelected = uid === state.selectedUid;
                const isDrawing  = uid === state.drawingUid;
                const isHovered  = uid === state.hoverPathUid;
                const colour     = (isSelected || isDrawing || isHovered) ? pen.LINE : pen.LINE_SOFT;
                const width      = (isSelected || isDrawing) ? 2.5 : (isHovered ? 2.1 : 1.5);
                pen.polyline(Na__VegLinear__LineInMetres(path), { colour, width });
                if (isSelected || isDrawing) {
                    path.Vegetation__Path__PointsMm.forEach((p, index) => {
                        pen.grip([p[0] / 1000, p[1] / 1000, p[2] / 1000], gripRadius, index === state.hoverGrip || index === state.dragGrip);
                    });
                }
            });

            // MID-DRAG | Proxies only until release
            if (state.dragProxies) {
                state.dragProxies.forEach((plant) => Na__VegRun__PaintProxy(pen, plant));
                return;
            }

            // DRAW MODE LIVE PREVIEW | Ghost plants, rubber band and 3D CAD placement reticle
            const ghosts = Na__VegLinear__Ghosts();
            if (state.mode === 'draw' && state.hoverGrip < 0) {
                ghosts.plants.forEach((plant) => Na__VegRun__PaintProxy(pen, plant));

                if (drawing && state.hoverPoint && !state.hoverWallInvalid && drawing.Vegetation__Path__PointsMm.length > 0) {
                    const last = drawing.Vegetation__Path__PointsMm[drawing.Vegetation__Path__PointsMm.length - 1];
                    const band = ghosts.line || [[last[0] / 1000, last[1] / 1000, last[2] / 1000], [state.hoverPoint.x, state.hoverPoint.y, state.hoverPoint.z]];
                    pen.polyline(band, { colour : pen.LINE, width : 1.75, dash : [6, 5] });
                }

                if (state.hoverPoint && pen.lineMarker) {
                    const spacingM = ((drawing ? drawing.Vegetation__Path__SpacingMm : Na__VegLinear__Defaults().Vegetation__Path__SpacingMm) || 650) / 1000;
                    pen.lineMarker(state.hoverPoint.x, state.hoverPoint.y, state.hoverPoint.z, {
                        spacingM : spacingM,
                        normal   : state.hoverNormal,
                        active   : Boolean(drawing),
                        invalid  : state.hoverWallInvalid
                    });
                }
            }

            // EDIT MODE SEGMENT INSERT BADGE
            if (state.mode === 'edit' && state.hoverInsertPoint && state.hoverGrip < 0 && pen.lineMarker) {
                pen.lineMarker(state.hoverInsertPoint.x, state.hoverInsertPoint.y, state.hoverInsertPoint.z, {
                    insert : true,
                    normal : state.hoverNormal
                });
            }

            // FLOATING CURSOR HUD | Instant feedback right where the eye is looking
            if (state.hoverScreen && pen.lineHud) {
                const hx = state.hoverScreen.x;
                const hy = state.hoverScreen.y;
                if (state.hoverGrip >= 0) {
                    pen.lineHud(hx, hy, {
                        badge   : 'EDIT GRIP',
                        primary : 'Drag to move point',
                        detail  : 'Delete removes vertex'
                    });
                } else if (state.mode === 'draw' && drawing) {
                    const pts    = drawing.Vegetation__Path__PointsMm.length;
                    const segStr = ghosts.segMm > 40 ? ('  (+' + Na__VegLinear__FormatLength(ghosts.segMm) + ')') : '';
                    pen.lineHud(hx, hy, {
                        badge   : isWall ? 'DRAWING WALL LINE' : 'DRAWING LINE',
                        primary : state.hoverWallInvalid
                            ? 'Move onto a vertical wall'
                            : (Na__VegLinear__FormatLength(ghosts.totalMm) + '  ·  ' + ghosts.totalPlants + (ghosts.totalPlants === 1 ? ' plant' : ' plants') + segStr),
                        detail  : pts >= 2 ? 'Click next point  |  Double-click or Enter to finish' : 'Click second point  |  Esc cancels',
                        warn    : state.hoverWallInvalid
                    });
                } else if (state.mode === 'draw' && state.hoverPoint) {
                    const def = Na__VegLinear__Defaults();
                    pen.lineHud(hx, hy, {
                        badge   : isWall ? 'WALL LINE TOOL' : 'LINE TOOL',
                        primary : state.hoverWallInvalid
                            ? 'Click a vertical wall to start'
                            : (selected ? 'Click to start new line' : 'Click to start line'),
                        detail  : 'Spacing ' + Math.round(def.Vegetation__Path__SpacingMm || 650) + ' mm  ·  ' + (def.Vegetation__Path__Curved ? 'Curved' : 'Straight'),
                        warn    : state.hoverWallInvalid
                    });
                } else if (state.mode === 'edit' && state.hoverInsertPoint) {
                    pen.lineHud(hx, hy, {
                        badge   : 'INSERT POINT',
                        primary : 'Click line to add vertex',
                        detail  : 'Drag any square grip to reshape'
                    });
                } else if (state.mode === 'edit' && state.hoverPathUid && state.hoverPathUid !== state.selectedUid) {
                    const hovered = Na__VegData__FindPath(sceneData, state.hoverPathUid);
                    pen.lineHud(hx, hy, {
                        badge   : 'EDIT PATH',
                        primary : 'Click to select ' + (hovered ? (hovered.Vegetation__Path__Name || hovered.Vegetation__Path__Uid) : state.hoverPathUid),
                        detail  : 'Right-click for path actions'
                    });
                }
            }

            // TOP-CENTRE 3D VIEWPORT MODE BANNER | Immediate visual proof on tool switch
            if (pen.toolBanner) {
                if (drawing) {
                    const pts = drawing.Vegetation__Path__PointsMm.length;
                    const len = Na__VegPath__Line(drawing.Vegetation__Path__PointsMm, drawing.Vegetation__Path__Curved === true).total;
                    const cnt = Na__VegRun__PathPlants(drawing).length;
                    pen.toolBanner({
                        badge : isWall ? 'DRAWING WALL LINE' : 'DRAWING LINE',
                        text  : pts + (pts === 1 ? ' pt · ' : ' pts · ') + Na__VegLinear__FormatLength(len) + ' · ' + cnt + (cnt === 1 ? ' plant' : ' plants') + '  ·  Double-click / Enter finish  ·  Esc cancel'
                    });
                } else if (state.mode === 'draw') {
                    const spacingMm = Math.round((rules && rules.Vegetation__Path__SpacingMm) || 650);
                    pen.toolBanner({
                        badge : isWall ? 'WALL LINE TOOL' : 'LINE TOOL',
                        text  : isWall
                            ? ('Click a vertical wall to start  ·  ' + spacingMm + ' mm spacing  ·  Right-click any path to edit')
                            : ('Click model to start a line  ·  ' + spacingMm + ' mm spacing  ·  Right-click any path to edit')
                    });
                } else {
                    pen.toolBanner({
                        badge : 'LINE TOOL · EDIT',
                        text  : selected
                            ? ((selected.Vegetation__Path__Name || selected.Vegetation__Path__Uid) + '  ·  Drag grips or click line to add point  ·  Esc deselect')
                            : 'Click any green path on the model to edit its grips and rules'
                    });
                }
            }
        },

        onDisarm() {
            const state = Na__VegLinear__State;
            Na__VegLinear__BindCanvas(false);
            if (Na__VegLinear__Drawing()) Na__VegLinear__FinishDrawing(false);
            state.drawingUid       = '';
            state.hoverPoint       = null;
            state.hoverNormal      = null;
            state.hoverScreen      = null;
            state.hoverWallInvalid = false;
            state.hoverPathUid     = '';
            state.hoverInsertPoint = null;
            state.hoverGrip        = -1;
            if (state.hoverTimer) {
                window.clearTimeout(state.hoverTimer);
                state.hoverTimer = 0;
            }
            state.hoverLate = null;
            if (state.context && state.context.renderer) {
                state.context.renderer.domElement.style.cursor = '';
            }
        }
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Panel
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Write One of the Panel's Rules, on the Active Path and Next-Line Defaults
    // ------------------------------------------------------------
    function Na__VegLinear__WriteRule(block, key, value, label) {
        const active = Na__VegLinear__Drawing() || Na__VegLinear__Selected();
        Na__VegShell__BeforeChange(label || key);
        block[key] = value;
        if (active) Na__VegLinear__SyncRulesToDefaults(active);
        Na__VegShell__MarkChanged();
        Na__VegLinear__PaintLineBar();
        if (active) {
            Na__VegTools__Repaint();
            Na__VegRun__SyncPlants();
        } else {
            Na__VegTools__Repaint();
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Draw or Refresh the Active Line Bar In Place (Zero Flicker)
    // ------------------------------------------------------------
    function Na__VegLinear__PaintLineBar() {
        const state = Na__VegLinear__State;
        const bar   = state.lineBar;
        if (!bar) return;
        bar.textContent = '';

        const sceneData = Na__VegRun__GetSceneData();
        const drawing   = Na__VegLinear__Drawing();
        const selected  = Na__VegLinear__Selected();
        const defaults  = Na__VegLinear__Defaults();

        if (drawing) {
            const pts   = drawing.Vegetation__Path__PointsMm.length;
            const count = Na__VegRun__PathPlants(drawing).length;
            const line  = Na__VegPath__Line(drawing.Vegetation__Path__PointsMm, drawing.Vegetation__Path__Curved === true);

            const head = Na__VegShell__El('div', 'na-veg-patch-bar__head');
            const dot  = Na__VegShell__El('span', 'na-veg-swatch');
            dot.style.backgroundColor = '#2f7d4f';
            dot.style.borderColor     = '#1e5a37';
            head.appendChild(dot);
            head.appendChild(Na__VegShell__El('span', 'na-veg-patch-bar__name', 'Drawing ' + (drawing.Vegetation__Path__Name || drawing.Vegetation__Path__Uid)));
            head.appendChild(Na__VegShell__El('span', 'na-veg-patch-bar__meta', count + (count === 1 ? ' plant · ' : ' plants · ') + Na__VegLinear__FormatLength(line.total)));
            bar.appendChild(head);

            const actions = Na__VegShell__El('div', 'na-veg-row');
            const finishBtn = Na__VegShell__Button('Finish Line', 'na-veg-btn--strong', () => Na__VegLinear__FinishDrawing(true), 'Enter, or a double click on the model');
            if (pts < 2) finishBtn.disabled = true;
            actions.appendChild(finishBtn);
            actions.appendChild(Na__VegShell__Button('Undo Point', '', Na__VegLinear__UndoLastPoint, 'Backspace'));
            actions.appendChild(Na__VegShell__Button('Cancel', '', Na__VegLinear__CancelDrawing, 'Escape'));
            bar.appendChild(actions);
            return;
        }

        if (selected) {
            const uid   = selected.Vegetation__Path__Uid;
            const count = Na__VegRun__PathPlants(selected).length;
            const line  = Na__VegPath__Line(selected.Vegetation__Path__PointsMm, selected.Vegetation__Path__Curved === true);

            const head = Na__VegShell__El('div', 'na-veg-patch-bar__head');
            const dot  = Na__VegShell__El('span', 'na-veg-swatch');
            dot.style.backgroundColor = '#2f7d4f';
            dot.style.borderColor     = '#1e5a37';
            head.appendChild(dot);

            const nameInput = Na__VegShell__El('input', 'na-veg-field na-veg-patch-bar__name');
            nameInput.type  = 'text';
            nameInput.value = selected.Vegetation__Path__Name || uid;
            nameInput.setAttribute('aria-label', 'Path name');
            nameInput.addEventListener('change', () => {
                const nextName = nameInput.value.trim();
                if (!nextName) {
                    nameInput.value = selected.Vegetation__Path__Name || uid;
                    return;
                }
                Na__VegShell__BeforeChange('');
                selected.Vegetation__Path__Name = nextName;
                Na__VegShell__MarkChanged();
                Na__VegTools__Repaint();
            });
            head.appendChild(nameInput);
            head.appendChild(Na__VegShell__El('span', 'na-veg-patch-bar__meta', count + (count === 1 ? ' plant · ' : ' plants · ') + Na__VegLinear__FormatLength(line.total)));
            bar.appendChild(head);

            const actions = Na__VegShell__El('div', 'na-veg-row');
            const newBtn  = Na__VegShell__Button('New Line', 'na-veg-btn--strong', () => Na__VegLinear__EnterDrawMode(), 'Finish with this path and start a fresh line');
            newBtn.id = 'naVegetationLinearDraw';
            actions.appendChild(newBtn);
            actions.appendChild(Na__VegShell__Button('New Seed', '', () => Na__VegLinear__NewSeedFor(uid), 'The same rules, different plants'));
            actions.appendChild(Na__VegShell__Button('Bake', '', () => Na__VegLinear__BakePath(uid), 'Turns this path into single plants for hand editing. One way, with undo.'));
            actions.appendChild(Na__VegShell__Button('Delete', 'na-veg-btn--danger', () => Na__VegLinear__DeletePath(uid), 'Delete this path and all of its plants'));
            bar.appendChild(actions);

            const note = Na__VegShell__El(
                'p',
                'na-veg-panel__hint',
                state.mode === 'draw'
                    ? 'Drag grips or adjust rules here, or click anywhere on the model to start a new line.'
                    : 'Drag grips to move points, click the line to add one, or press Delete on a grip.'
            );
            note.style.margin = '6px 0 0';
            bar.appendChild(note);
            return;
        }

        if (state.mode === 'draw') {
            const nextUid  = Na__VegData__NextUid('P', sceneData.Vegetation__SceneData__Paths, 'Vegetation__Path__Uid');
            const nextName = 'Path ' + nextUid.replace(/^P0*/, '');
            const head     = Na__VegShell__El('div', 'na-veg-patch-bar__head');
            const dot      = Na__VegShell__El('span', 'na-veg-swatch');
            dot.style.backgroundColor = '#2f7d4f';
            dot.style.borderColor     = '#1e5a37';
            head.appendChild(dot);
            head.appendChild(Na__VegShell__El('span', 'na-veg-patch-bar__name', 'New line (' + nextName + ')'));
            head.appendChild(Na__VegShell__El('span', 'na-veg-patch-bar__meta', Math.round(defaults.Vegetation__Path__SpacingMm || 650) + ' mm · ' + (defaults.Vegetation__Path__Curved ? 'Curved' : 'Straight')));
            bar.appendChild(head);

            const note = Na__VegShell__El(
                'p',
                'na-veg-panel__hint',
                Na__VegLinear__IsWallPath(defaults)
                    ? 'Click along or up a vertical wall to start. Right-click any existing line to edit it.'
                    : 'Click on the model to start this line. Right-click any existing line to edit it.'
            );
            note.style.margin = '0';
            bar.appendChild(note);
            return;
        }

        // EDIT MODE WITH NO PATH SELECTED
        const head = Na__VegShell__El('div', 'na-veg-patch-bar__head');
        const dot  = Na__VegShell__El('span', 'na-veg-swatch');
        dot.style.backgroundColor = '#5c6b78';
        dot.style.borderColor     = '#172b3a';
        head.appendChild(dot);
        head.appendChild(Na__VegShell__El('span', 'na-veg-patch-bar__name', 'No path selected'));
        bar.appendChild(head);

        const actions = Na__VegShell__El('div', 'na-veg-row');
        const newBtn  = Na__VegShell__Button('New Line', 'na-veg-btn--strong', () => Na__VegLinear__EnterDrawMode(), 'Switch back to Draw mode ready for a new line');
        newBtn.id = 'naVegetationLinearDraw';
        actions.appendChild(newBtn);
        bar.appendChild(actions);

        const note = Na__VegShell__El('p', 'na-veg-panel__hint', 'Click any green path on the model to show its grips and edit its rules.');
        note.style.margin = '6px 0 0';
        bar.appendChild(note);
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Panel's Rows for the Active Path, or for the Next One
    // ------------------------------------------------------------
    function Na__VegLinear__PaintPanel() {
        const state = Na__VegLinear__State;
        const body  = state.body;
        Na__VegLinear__SetCursor();
        if (!body) return;
        if (state.unmountPal) { state.unmountPal(); state.unmountPal = null; }
        const palReq = ++state.palMountSeq;
        state.palMountPromise = null;
        state.lineBar         = null;
        body.textContent      = '';

        const selected = Na__VegLinear__Selected();
        const drawing  = Na__VegLinear__Drawing();
        const rules    = Na__VegLinear__Rules();
        const advanced = rules.Vegetation__Path__Advanced;

        // MODE SWITCH | Draw | Edit + Info Tooltip (exact visual twin of Brush Tool's Paint | Erase row)
        const modeRow = Na__VegShell__El('div', 'na-veg-row na-veg-row--between');
        modeRow.appendChild(Na__VegShell__Choice([['draw', 'Draw'], ['edit', 'Edit']], state.mode, (value) => {
            if (value === 'draw') {
                Na__VegLinear__EnterDrawMode({ keepSelected : Boolean(state.selectedUid) });
            } else {
                Na__VegLinear__EnterEditMode();
            }
        }).row);
        modeRow.appendChild(Na__SceneInfo__Tip(
            'Draw mode: click on the model to start a line straight away, click along the route, and double-click or press Enter to finish. Backspace undoes a point, Escape cancels. Left-drag orbits between clicks. Right-click any existing line to edit, regenerate, focus or delete it. Edit mode: click a path to move grips, click its line to add points, or press Delete on a grip.',
            'How to use the Line Tool'
        ));
        modeRow.classList.add('na-scene-info-row');
        body.appendChild(modeRow);

        // ACTIVE LINE BAR | Updated in place during drawing and selection
        state.lineBar = Na__VegShell__El('div', 'na-veg-patch-bar');
        body.appendChild(state.lineBar);
        Na__VegLinear__PaintLineBar();

        const isWallMode = Na__VegLinear__IsWallPath(drawing || selected || rules);
        if (isWallMode) {
            const wallHint = Na__VegShell__El('p', 'na-veg-panel__hint', 'Wall surface mode: lines snap to vertical walls and follow corners or window frames.');
            wallHint.style.margin = '4px 0 6px';
            body.appendChild(wallHint);
        }

        // THE MAIN PARAMETERS | Always resolve Na__VegLinear__Rules() live so finishing a line never leaves stale closures
        body.appendChild(Na__VegShell__El('div', 'na-veg-panel__section', 'Layout'));
        const spacing = Na__VegShell__Slider({
            label   : 'Spacing',
            min     : 300,
            max     : 6000,
            step    : 50,
            value   : rules.Vegetation__Path__SpacingMm,
            format  : (value) => Math.round(value) + ' mm',
            onInput : (value) => {
                Na__VegLinear__WriteRule(Na__VegLinear__Rules(), 'Vegetation__Path__SpacingMm', value);
                Na__VegPalUi__RefreshPreviews(false);
            }
        });
        const plantScale = Na__VegShell__PlantScaleSlider({
            value   : rules.Vegetation__Path__PlantScale,
            title   : 'The whole plant: 0.50 is half the size in every way. Spacing follows, so the bed stays as full.',
            onInput : (value) => {
                const live   = Na__VegLinear__Rules();
                const active = Na__VegLinear__Drawing() || Na__VegLinear__Selected();
                Na__VegShell__BeforeChange('plant-scale');
                Na__VegPath__SetPlantScale(live, value);
                if (active) Na__VegLinear__SyncRulesToDefaults(active);
                spacing.setValue(live.Vegetation__Path__SpacingMm);
                Na__VegShell__MarkChanged();
                Na__VegPalUi__RefreshPreviews(false);
                Na__VegLinear__PaintLineBar();
                if (active) {
                    Na__VegTools__Repaint();
                    Na__VegRun__SyncPlants();
                } else {
                    Na__VegTools__Repaint();
                }
            }
        });
        body.appendChild(plantScale.row);
        body.appendChild(spacing.row);

        const shapeRow = Na__VegShell__El('div', 'na-veg-row na-veg-row--between');
        shapeRow.appendChild(Na__VegShell__Choice([['straight', 'Straight'], ['curved', 'Curved']], rules.Vegetation__Path__Curved ? 'curved' : 'straight', (value) => {
            Na__VegLinear__WriteRule(Na__VegLinear__Rules(), 'Vegetation__Path__Curved', value === 'curved', 'curved');
        }).row);
        body.appendChild(shapeRow);

        // THE MIX
        body.appendChild(Na__VegShell__El('div', 'na-veg-panel__section', 'Mix'));
        const mix = Na__VegShell__El('div', '');
        body.appendChild(mix);
        if (rules.Vegetation__Path__PaletteUid) Na__VegPalUi__SetCurrentUid(rules.Vegetation__Path__PaletteUid);
        state.palMountPromise = Na__VegPalUi__Mount({
            holder        : mix,
            getToolLayout : () => {
                const active = Na__VegLinear__Rules();
                return {
                    toolKind   : 'line',
                    plantScale : active.Vegetation__Path__PlantScale > 0 ? active.Vegetation__Path__PlantScale : 1,
                    spacingMm  : active.Vegetation__Path__SpacingMm > 0 ? active.Vegetation__Path__SpacingMm : 650
                };
            },
            onPick : (paletteUid, layout) => Na__VegLinear__UsePalette(paletteUid, layout)
        }).then((unmount) => {
            if (palReq !== state.palMountSeq || !state.body) {
                if (typeof unmount === 'function') unmount();
                return;
            }
            state.unmountPal = unmount;
        });

        // THE ADVANCED DROPDOWN | Adam: "add advanced parameters dropdown"
        const details = Na__VegShell__El('details', 'na-veg-advanced');
        details.appendChild(Na__VegShell__El('summary', 'na-veg-advanced__title', 'Advanced'));
        Na__VegLinear__ADVANCED.forEach((spec) => {
            details.appendChild(Na__VegShell__Slider({
                label   : spec.Label,
                title   : spec.Title,
                min     : spec.Min,
                max     : spec.Max,
                step    : spec.Step,
                value   : advanced[spec.Key] || 0,                             // <-- A path saved before a rule existed has none of it
                format  : (value) => Math.round(value) + spec.Unit,
                onInput : (value) => Na__VegLinear__WriteRule(Na__VegLinear__Rules().Vegetation__Path__Advanced, spec.Key, value)
            }).row);
        });
        details.appendChild(Na__VegShell__Tick('Align to path', advanced.Vegetation__PathAdvanced__AlignToPath !== false, (checked) => {
            Na__VegLinear__WriteRule(Na__VegLinear__Rules().Vegetation__Path__Advanced, 'Vegetation__PathAdvanced__AlignToPath', checked, 'align');
        }, 'A long plant keeps its long side along the path. Round plants always turn freely.').row);
        details.appendChild(Na__VegShell__Tick('Fit last plant', advanced.Vegetation__PathAdvanced__FitLastPlant !== false, (checked) => {
            Na__VegLinear__WriteRule(Na__VegLinear__Rules().Vegetation__Path__Advanced, 'Vegetation__PathAdvanced__FitLastPlant', checked, 'fit');
        }, 'Shares the length out so plants fill the path from end to end.').row);
        body.appendChild(details);
    }
    // ------------------------------------------------------------


    // FUNCTION | Switch the Line Tool (Active Path or Next Path Defaults) to a Palette
    // ------------------------------------------------------------
    async function Na__VegLinear__UsePalette(paletteUid, layout) {
        if (!paletteUid) return;
        const state    = Na__VegLinear__State;
        const items    = Na__VegRun__PaletteItems(paletteUid);
        for (const item of items) await Na__VegRun__EnsureRecipe(item.assetId);

        const nowWall = Na__VegRun__PaletteItems(paletteUid).some((item) => item && item.recipe && item.weight > 0 && Na__VegData__IsWallRecipe(item.recipe));
        const active  = Na__VegLinear__Drawing() || Na__VegLinear__Selected();
        if (active && ((active.Vegetation__Path__Surface === 'Wall') !== nowWall)) {
            if (Na__VegLinear__Drawing()) await Na__VegLinear__FinishDrawing(false);
            state.selectedUid = '';                                            // <-- Switched between ground and wall vines: start a fresh line for the new surface
            if (state.mode === 'draw') state.drawingUid = '__armed__';
        }

        const target  = Na__VegLinear__Rules();
        const wasWall = Na__VegLinear__IsWallPath(target);
        if (!layout) {
            Na__VegLinear__WriteRule(target, 'Vegetation__Path__PaletteUid', paletteUid, 'palette');
            Na__VegPalUi__SetCurrentUid(paletteUid);
            if (state.body && (wasWall !== nowWall || !active)) {
                Na__VegLinear__PaintPanel();
                if (state.palMountPromise) await state.palMountPromise;
            }
            return;
        }
        // A STANDARD PALETTE | Its mix comes with the plant scale and spacing it was proven at
        Na__VegShell__BeforeChange('palette');
        target.Vegetation__Path__PaletteUid = paletteUid;
        target.Vegetation__Path__PlantScale = layout.plantScale;
        target.Vegetation__Path__SpacingMm  = Math.min(6000, Math.max(300, Math.round(layout.spacingMm)));
        Na__VegLinear__SyncRulesToDefaults(target);
        Na__VegShell__MarkChanged();
        Na__VegPalUi__SetCurrentUid(paletteUid);
        if (state.body) {
            Na__VegLinear__PaintPanel();                                       // <-- The Layout sliders show the new scale and spacing
            if (state.palMountPromise) await state.palMountPromise;
        }
        if (Na__VegLinear__Drawing() || Na__VegLinear__Selected()) {
            Na__VegTools__Repaint();
            await Na__VegRun__SyncPlants();
            Na__VegLinear__PaintLineBar();
        } else {
            Na__VegTools__Repaint();
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Palette's Mix Changed: Load Recipes, Update Ghosts and Active Path
    // ------------------------------------------------------------
    function Na__VegLinear__OnPaletteChanged(event) {
        const state      = Na__VegLinear__State;
        const detail     = event && event.detail ? event.detail : {};
        const paletteUid = detail.paletteUid || '';
        if (detail.kind === 'meta' || detail.kind === 'select') return;
        const rules   = Na__VegLinear__Rules();
        const wasWall = Na__VegLinear__IsWallPath(rules);
        const targetUid = rules && rules.Vegetation__Path__PaletteUid;
        if (!targetUid) return;
        const items = Na__VegRun__PaletteItems(targetUid);
        Promise.all(items.map((item) => Na__VegRun__EnsureRecipe(item.assetId))).then(() => {
            const nowWall = Na__VegLinear__IsWallPath(Na__VegLinear__Rules());
            if (state.body && wasWall !== nowWall) Na__VegLinear__PaintPanel();
            const active = Na__VegLinear__Drawing() || Na__VegLinear__Selected();
            if (active && (!paletteUid || active.Vegetation__Path__PaletteUid === paletteUid)) {
                Na__VegRun__SyncPlants();
                Na__VegLinear__PaintLineBar();
            }
            Na__VegTools__Repaint();
        }).catch(() => {});
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Undo Replaced the Object: Read It Again
    // ------------------------------------------------------------
    function Na__VegLinear__OnObjectReplaced() {
        const state = Na__VegLinear__State;
        if (state.selectedUid && !Na__VegLinear__Selected()) state.selectedUid = '';
        if (state.drawingUid && state.drawingUid !== '__armed__' && !Na__VegLinear__Drawing()) {
            state.drawingUid = state.mode === 'draw' ? '__armed__' : '';
        }
        Na__VegLinear__PaintPanel();
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stop What the Panel Was Doing
    // ------------------------------------------------------------
    function Na__VegLinear__OnClose() {
        const state = Na__VegLinear__State;
        Na__VegLinear__BindCanvas(false);
        state.palMountSeq++;
        state.palMountPromise = null;
        if (state.unmountPal) { state.unmountPal(); state.unmountPal = null; }
        state.body        = null;
        state.fold        = null;
        state.lineBar     = null;
        state.selectedUid = '';
        state.drawingUid  = '';
        state.mode        = 'draw';
        window.removeEventListener('na-vegetation-object-replaced', Na__VegLinear__OnObjectReplaced);
        window.removeEventListener('na-vegetation-palette-changed', Na__VegLinear__OnPaletteChanged);
        if (Na__VegTools__Current() === Na__VegLinear__Tool) Na__VegTools__Disarm();
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Tool's Rows into Its Section, and Arm It Immediately on the Model
    // ------------------------------------------------------------
    // Called by the Vegetation panel when its Line Tool tab opens. Unless opened via
    // OpenOn(pathUid), arms Draw mode immediately so clicking the model starts a line.
    // ------------------------------------------------------------
    async function Na__VegLinear__Mount(context, holder, controls) {
        await Na__VegShell__Prepare(context);
        await Na__VegTools__Prepare(context);
        const state = Na__VegLinear__State;
        state.context = context;

        await Na__VegPalUi__Ensure();
        const defaults = Na__VegLinear__Defaults();
        if (!defaults.Vegetation__Path__PaletteUid) defaults.Vegetation__Path__PaletteUid = await Na__VegPalUi__Ensure();

        // DETERMINE INITIAL MODE | Explicit path edit (OpenOn) vs immediate fluid Draw mode
        const wantUid = state.pendingSelectUid;
        state.pendingSelectUid = '';
        const editTarget = wantUid ? Na__VegData__FindPath(Na__VegRun__GetSceneData(), wantUid) : null;
        if (editTarget) {
            state.mode        = 'edit';
            state.selectedUid = editTarget.Vegetation__Path__Uid;
            state.drawingUid  = '';
            const items = Na__VegRun__PaletteItems(editTarget.Vegetation__Path__PaletteUid);
            for (const item of items) await Na__VegRun__EnsureRecipe(item.assetId);
        } else {
            state.mode        = 'draw';
            state.selectedUid = '';
            state.drawingUid  = '__armed__';
            state.nextSeed    = Math.floor(Math.random() * Na__VegLinear__SEED_RANGE);
            const defaultItems = Na__VegRun__PaletteItems(defaults.Vegetation__Path__PaletteUid);
            for (const item of defaultItems) await Na__VegRun__EnsureRecipe(item.assetId);
        }

        state.body = holder;
        state.fold = controls && controls.fold ? controls.fold : null;
        window.removeEventListener('na-vegetation-object-replaced', Na__VegLinear__OnObjectReplaced);
        window.addEventListener('na-vegetation-object-replaced', Na__VegLinear__OnObjectReplaced);
        window.removeEventListener('na-vegetation-palette-changed', Na__VegLinear__OnPaletteChanged);
        window.addEventListener('na-vegetation-palette-changed', Na__VegLinear__OnPaletteChanged);
        if (Na__VegTools__Current() !== Na__VegLinear__Tool) Na__VegTools__Arm(Na__VegLinear__Tool);
        Na__VegLinear__BindCanvas(true);
        Na__VegLinear__PaintPanel();
        Na__VegTools__Repaint();
        if (state.palMountPromise) await state.palMountPromise;
        return () => {
            if (state.body === holder) Na__VegLinear__OnClose();
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Vegetation Panel on the Line Tool
    // ------------------------------------------------------------
    async function Na__VegLinear__Open(context) {
        const panel = await import('../10__Ui__Panels/Na__Vegetation__AssetBrowser__.js');
        await panel.Na__VegCards__OpenOn(context, 'line');
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Line Tool, or Fold It If It Is Open
    // ------------------------------------------------------------
    async function Na__VegLinear__Toggle(context) {
        const panel = await import('../10__Ui__Panels/Na__Vegetation__AssetBrowser__.js');
        if (panel.Na__VegCards__CurrentSection() === 'line') {
            panel.Na__VegCards__FoldSection('line');
            return;
        }
        await Na__VegLinear__Open(context);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Panel Ready to Draw from a Palette
    // ------------------------------------------------------------
    // A card's Draw Path: the next click on the model starts a path of that palette.
    // ------------------------------------------------------------
    async function Na__VegLinear__DrawWith(context, paletteUid) {
        const state = Na__VegLinear__State;
        state.pendingSelectUid = '';
        await Na__VegLinear__Open(context);
        Na__VegLinear__Defaults().Vegetation__Path__PaletteUid = paletteUid;
        const items = Na__VegRun__PaletteItems(paletteUid);
        for (const item of items) await Na__VegRun__EnsureRecipe(item.assetId);
        if (Na__VegLinear__IsWallPath(Na__VegLinear__Defaults())) {
            Na__VegLinear__Defaults().Vegetation__Path__SpacingMm = 780;       // <-- Natural overlapping facade drape spacing for wall vines
        }
        Na__VegLinear__EnterDrawMode();
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Panel Straight onto Editing One Path
    // ------------------------------------------------------------
    async function Na__VegLinear__OpenOn(context, pathUid) {
        const state = Na__VegLinear__State;
        const panel = await import('../10__Ui__Panels/Na__Vegetation__AssetBrowser__.js');
        if (panel.Na__VegCards__CurrentSection() === 'line' && state.body) {
            await Na__VegLinear__EnterEditMode(pathUid);
            return;
        }
        state.pendingSelectUid = pathUid || '';
        await panel.Na__VegCards__OpenOn(context, 'line');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Linear Tool API
    // ------------------------------------------------------------
    export {
        Na__VegLinear__Mount,
        Na__VegLinear__Toggle,
        Na__VegLinear__OpenOn,
        Na__VegLinear__DrawWith,
        Na__VegLinear__UsePalette
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
