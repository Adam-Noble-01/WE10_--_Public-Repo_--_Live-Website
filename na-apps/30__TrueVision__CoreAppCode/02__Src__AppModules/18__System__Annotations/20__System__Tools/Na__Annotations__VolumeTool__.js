// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE DRAW VOLUME TOOL
// =============================================================================
//
// FILE       : Na__Annotations__VolumeTool__.js
// NAMESPACE  : Na__AnnVolTool
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Draw a volume on the model with three clicks: two corners of its base, then its
//              depth, every pick on the 5 mm world grid
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - AFTER NOBLE DRAWING TOOLS' DRAWN VOLUME IN SKETCHUP (Na__NobleDrawingTools__DrawnVolumeTool__.rb;
//   Adam, 11-Dec-2026: "the volume tool use the same 3 click system and 5mm world grid that my
//   drawing tools syustem uses").
//     Click 1   the first corner, on the surface under the pointer. That surface sets the base
//               plane: a floor gives a level base, a wall an upright one. TAB picks the plane by
//               hand before the click: Auto, Floor, Upright facing front, Upright facing side.
//     Click 2   the opposite corner of the base, on that plane.
//     Click 3   the depth, along the plane's normal: the pointer's ray is projected onto the
//               line the volume grows along, so it follows the pointer from any angle.
// - EVERY PICK IS ON THE WORLD GRID, and holding Control snaps to a vertex of the model or of
//   another volume instead (./Na__Annotations__SnapPick__.js).
// - TYPED SIZES IN MM, as the SketchUp tool's measurements box. After click 1: "2400" pins the
//   first side and the pointer still picks the other, "2400,1200" sets both and moves on to the
//   depth, "2400,1200,300" places the volume. After click 2: "300" places it. A leading + grows it
//   out of the surface clicked and - into it. Backspace on an empty box lets a pinned side go,
//   then steps back a click. Escape starts the volume again, and a second Escape puts the tool down.
// - THE SIZES ARE WRITTEN ON IT while it is drawn (./Na__Annotations__DimensionLabels__.js).
// - IT STAYS UP after a volume is placed, for the next one, as a SketchUp tool does.
//
// FRAMES:
// - Every point here is mm in three.js axes. The pick hands them over already converted.
//
// INTEGRATION:
// - Armed by ../10__Ui__Panels/Na__Annotations__Panel__.js, which is handed each finished box
//   (hooks.onPlaced) and makes the record's volume from it.
// - On the plants' tool host: one tool has the clicks at a time, whichever system it belongs to.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/20__System__Tools/Na__Annotations__VolumeTool__.js 0.0.2 (ValeVision3D v2.99.36)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header, console prefix and the tool key's action name apart)
// - Divergences   : none in behaviour. Tab is the 3D Model tab file's TrueVision__ToolKeys__PlaneCycle.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - The second and third clicks take what the snap modes find: a vertex or an edge always, a
//   face that stands up from the base for the corner, one parallel to the base for the depth.
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Shared Tool Host and the Tool Keys
    // ------------------------------------------------------------
    import { Na__VegTools__Arm, Na__VegTools__Disarm, Na__VegTools__Current, Na__VegTools__Repaint } from '../../24__System__Vegetation/20__System__Tools/Na__Vegetation__ToolHost__.js';
    // @delegate: ../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__TOOL, Na__ModelKeys__Matches } from '../../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | This System
    // ------------------------------------------------------------
    import {
        Na__AnnBox__PLANE_WORDS,
        Na__AnnBox__SnapMm,
        Na__AnnBox__SnapPointMm,
        Na__AnnBox__PlaneAxisFor,
        Na__AnnBox__PlaneAxes,
        Na__AnnBox__NextPlaneMode,
        Na__AnnBox__RayPlane,
        Na__AnnBox__RayAlongAxis,
        Na__AnnBox__FromCorners,
        Na__AnnBox__FromBaseAndDepth,
        Na__AnnBox__IsSolid
    } from '../02__Core__Data/Na__Annotations__VolumeMaths__.js';
    import { Na__AnnVcb__ReadList, Na__AnnVcb__Apply, Na__AnnVcb__TextAfterKey, Na__AnnVcb__Words } from '../02__Core__Data/Na__Annotations__VcbParse__.js';
    import { Na__AnnSnap__Pick } from './Na__Annotations__SnapPick__.js';
    import { Na__AnnVcbBox__Paint, Na__AnnVcbBox__Wrong, Na__AnnVcbBox__Hide } from './Na__Annotations__VcbBox__.js';
    import { Na__AnnDims__Begin, Na__AnnDims__End, Na__AnnDims__Clear, Na__AnnDims__Box } from './Na__Annotations__DimensionLabels__.js';
    import { Na__AnnPaint__Edges, Na__AnnPaint__Face, Na__AnnPaint__SnapDot } from './Na__Annotations__BoxPaint__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Tool's Name, and the Key That Cycles the Base Plane
    // ------------------------------------------------------------
    const Na__AnnVolTool__NAME      = 'annotations-volume';
    const Na__AnnVolTool__PLANE_KEY = 'TrueVision__ToolKeys__PlaneCycle';      // <-- Tab, in Na__Hotkeys__3dModelTab__.json
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Volume Being Drawn
    // ------------------------------------------------------------
    const Na__AnnVolTool__State = {
        config  : null,                                                        // <-- Annotations__ModellingTools__Config
        hooks   : {},
        stage   : 0,                                                           // <-- Clicks made: 0, 1 or 2
        mode    : 'Auto',                                                      // <-- The base plane: Auto takes the surface clicked
        axis    : 1,                                                           // <-- The base plane's normal
        facing  : 1,                                                           // <-- +1 or -1: which way along the normal is out of the surface clicked
        a       : null,                                                        // <-- The first corner
        b       : null,                                                        // <-- The opposite corner of the base
        depthMm : 0,
        live    : { pointMm : null, kind : '' },
        pinned  : [null, null],                                                // <-- Typed base sizes the pointer must keep to, or null
        typed   : ''
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Following the Pointer
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Start a Volume Again from Nothing
    // ------------------------------------------------------------
    function Na__AnnVolTool__Reset() {
        const state = Na__AnnVolTool__State;
        state.stage   = 0;
        state.a       = null;
        state.b       = null;
        state.depthMm = 0;
        state.pinned  = [null, null];
        state.typed   = '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Base's Two Signed Sizes as They Stand: [u, v] in mm
    // ------------------------------------------------------------
    function Na__AnnVolTool__BaseSizes() {
        const state = Na__AnnVolTool__State;
        if (!state.a || !state.b) return [0, 0];
        const [u, v] = Na__AnnBox__PlaneAxes(state.axis);
        return [state.b[u] - state.a[u], state.b[v] - state.a[v]];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Bring the Volume into Line with Where the Pointer Is
    // ------------------------------------------------------------
    function Na__AnnVolTool__Track(event) {
        const state = Na__AnnVolTool__State;
        const grid  = state.config.Annotations__ModellingTools__GridMm;
        const pick  = Na__AnnSnap__Pick(event);
        if (!pick) return;

        // BEFORE THE FIRST CLICK | The surface under the pointer, and the plane it would give
        if (state.stage === 0) {
            state.live = { pointMm : pick.pointMm, kind : pick.kind };
            state.axis   = Na__AnnBox__PlaneAxisFor(state.mode, pick.normal);
            state.facing = pick.normal[state.axis] < 0 ? -1 : 1;
            return;
        }

        // A SNAP | A vertex or an edge always counts. A face counts for the base's corner when it
        // stands up from the base plane, and for the depth when it is parallel to it.
        const snapped = pick.kind === 'vertex' || pick.kind === 'edge' || pick.kind === 'face';
        const upright = pick.kind === 'face' && Math.abs(pick.normal[state.axis]) < 0.5;
        const wanted  = snapped && (pick.kind !== 'face' || (state.stage === 1 ? upright : !upright));
        const vertex  = wanted ? pick.pointMm : null;
        const kind    = wanted ? pick.kind : 'grid';
        const [u, v] = Na__AnnBox__PlaneAxes(state.axis);

        // THE OPPOSITE CORNER | Where the pointer's ray meets the base plane
        if (state.stage === 1) {
            let point = Na__AnnBox__RayPlane(pick.ray.origin, pick.ray.direction, state.axis, state.a[state.axis]);
            if (!point && !vertex) return;                                     // <-- Looking along the plane: the corner stays where it was
            if (vertex) point = vertex.slice();
            else point = Na__AnnBox__SnapPointMm(point, grid);
            point[state.axis] = state.a[state.axis];
            [u, v].forEach((axis, k) => {
                if (state.pinned[k] === null) return;
                point[axis] = state.a[axis] + (point[axis] - state.a[axis] < 0 ? -state.pinned[k] : state.pinned[k]);
            });
            state.b    = point;
            state.live = { pointMm : point, kind };
            return;
        }

        // THE DEPTH | The pointer's ray projected onto the line the volume grows along
        let place = vertex ? vertex[state.axis] : Na__AnnBox__RayAlongAxis(pick.ray.origin, pick.ray.direction, state.b, state.axis);
        if (place === null) return;
        if (!vertex) place = Na__AnnBox__SnapMm(place, grid);
        state.depthMm = place - state.a[state.axis];
        const tip = state.b.slice();
        tip[state.axis] = place;
        state.live = { pointMm : tip, kind };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Clicks and Typed Sizes
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is the Base a Rectangle Yet? Both Sides at Least the Minimum
    // ------------------------------------------------------------
    function Na__AnnVolTool__BaseIsSound() {
        const least = Na__AnnVolTool__State.config.Annotations__ModellingTools__MinSizeMm;
        const sizes = Na__AnnVolTool__BaseSizes();
        return Math.abs(sizes[0]) >= least && Math.abs(sizes[1]) >= least;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hand Over the Finished Volume, and Stand Ready for the Next
    // ------------------------------------------------------------
    function Na__AnnVolTool__Place() {
        const state = Na__AnnVolTool__State;
        const box = Na__AnnBox__FromBaseAndDepth(state.a, state.b, state.axis, state.depthMm);
        if (!Na__AnnBox__IsSolid(box, state.config.Annotations__ModellingTools__MinSizeMm)) {
            Na__AnnVcbBox__Wrong('Too thin: every side is at least ' + state.config.Annotations__ModellingTools__MinSizeMm + ' mm');
            return false;
        }
        Na__AnnVolTool__Reset();
        if (state.hooks.onPlaced) state.hooks.onPlaced(box);
        return true;
    }
    // ------------------------------------------------------------


    // HANDLER | A Click on the Model
    // ------------------------------------------------------------
    function Na__AnnVolTool__OnClick(event) {
        const state = Na__AnnVolTool__State;
        Na__AnnVolTool__Track(event);
        if (state.stage === 0) {
            if (!state.live.pointMm) return;
            state.a      = state.live.pointMm.slice();
            state.b      = state.a.slice();
            state.stage  = 1;
            state.typed  = '';
        } else if (state.stage === 1) {
            if (!Na__AnnVolTool__BaseIsSound()) {
                Na__AnnVcbBox__Wrong('Move further: the base needs two sides');
                return;
            }
            state.stage   = 2;
            state.depthMm = 0;
            state.pinned  = [null, null];
            state.typed   = '';
        } else {
            Na__AnnVolTool__Place();
        }
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Depth from a Typed Size: + Is Out of the Surface Clicked, - Is into It
    // ------------------------------------------------------------
    function Na__AnnVolTool__TypedDepth(token) {
        const state = Na__AnnVolTool__State;
        if (token.sign === '+') return token.mm * state.facing;
        if (token.sign === '-') return -token.mm * state.facing;
        return Na__AnnVcb__Apply(token, state.depthMm !== 0 ? state.depthMm : state.facing);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Enter: Take What Was Typed
    // ------------------------------------------------------------
    function Na__AnnVolTool__TakeTyped() {
        const state = Na__AnnVolTool__State;
        const read = Na__AnnVcb__ReadList(state.typed);
        state.typed = '';
        if (!read.ok) { Na__AnnVcbBox__Wrong('Not a size: ' + read.error); return; }
        if (state.stage === 0) { Na__AnnVcbBox__Wrong('Click the first corner, then type a size'); return; }

        if (state.stage === 2) {
            if (read.tokens[0].empty) return;
            state.depthMm = Na__AnnVolTool__TypedDepth(read.tokens[0]);
            Na__AnnVolTool__Place();
            return;
        }

        // THE BASE | One size pins a side, two set the base, three place the volume
        const [u, v] = Na__AnnBox__PlaneAxes(state.axis);
        const live = Na__AnnVolTool__BaseSizes();
        [u, v].forEach((axis, k) => {
            const token = read.tokens[k];
            if (!token || token.empty) return;
            const size = Na__AnnVcb__Apply(token, live[k] !== 0 ? live[k] : 1);
            state.pinned[k] = Math.abs(size);
            state.b[axis]   = state.a[axis] + size;
        });
        const bothGiven = read.tokens.length >= 2 && !read.tokens[0].empty && !read.tokens[1].empty;
        if (!bothGiven && read.tokens.length < 3) return;                      // <-- One side pinned: the pointer still picks the other
        if (!Na__AnnVolTool__BaseIsSound()) { Na__AnnVcbBox__Wrong('The base needs two sides'); return; }
        state.stage   = 2;
        state.depthMm = 0;
        state.pinned  = [null, null];
        if (read.tokens.length >= 3 && !read.tokens[2].empty) {
            state.depthMm = Na__AnnVolTool__TypedDepth(read.tokens[2]);
            Na__AnnVolTool__Place();
        }
    }
    // ------------------------------------------------------------


    // HANDLER | A Key, While the Tool Is Up
    // ------------------------------------------------------------
    // True when the key was the tool's, so the app's own keys never see a typed digit.
    // ------------------------------------------------------------
    function Na__AnnVolTool__OnKey(event) {
        const state = Na__AnnVolTool__State;
        if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Cancel)) {
            if (state.typed !== '') state.typed = '';
            else if (state.stage > 0) Na__AnnVolTool__Reset();
            else if (state.hooks.onStop) state.hooks.onStop();
            Na__VegTools__Repaint();
            return true;
        }
        if (Na__ModelKeys__Matches(event, Na__AnnVolTool__PLANE_KEY)) {
            if (state.stage === 0) state.mode = Na__AnnBox__NextPlaneMode(state.mode);
            else Na__AnnVcbBox__Wrong('The plane is set by the first click: press Escape to start again');
            Na__VegTools__Repaint();
            return true;
        }
        if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Finish)) {
            if (state.typed !== '') Na__AnnVolTool__TakeTyped();
            Na__VegTools__Repaint();
            return true;
        }
        const after = Na__AnnVcb__TextAfterKey(state.typed, event);
        if (after !== null) {
            state.typed = after;
            Na__VegTools__Repaint();
            return true;
        }
        if (event.key === 'Backspace' && !event.ctrlKey && !event.altKey && !event.metaKey) {
            if (state.pinned[0] !== null || state.pinned[1] !== null) state.pinned = [null, null];
            else if (state.stage === 2) state.stage = 1;
            else if (state.stage === 1) Na__AnnVolTool__Reset();
            Na__VegTools__Repaint();
            return true;
        }
        return false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | What It Draws
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Measurements Box, for This Click
    // ------------------------------------------------------------
    function Na__AnnVolTool__PaintVcb() {
        const state = Na__AnnVolTool__State;
        if (state.stage === 0) {
            Na__AnnVcbBox__Paint({ label : 'Draw Volume', live : Na__AnnBox__PLANE_WORDS[state.mode], typed : state.typed, hint : 'Click the first corner. Tab changes the plane, Ctrl snaps to a vertex' });
        } else if (state.stage === 1) {
            const sizes = Na__AnnVolTool__BaseSizes();
            Na__AnnVcbBox__Paint({ label : 'Base', live : Na__AnnVcb__Words(sizes[0]) + ', ' + Na__AnnVcb__Words(sizes[1]), typed : state.typed, hint : 'Click the opposite corner, or type sizes in mm and press Enter' });
        } else {
            Na__AnnVcbBox__Paint({ label : 'Depth', live : Na__AnnVcb__Words(state.depthMm), typed : state.typed, hint : 'Click to finish, or type a depth in mm and press Enter' });
        }
    }
    // ------------------------------------------------------------


    // HANDLER | Draw the Volume So Far on the Overlay
    // ------------------------------------------------------------
    function Na__AnnVolTool__Paint(pen) {
        const state  = Na__AnnVolTool__State;
        const config = state.config;
        const stroke = { colour : config.Annotations__ModellingTools__PreviewStroke, width : 2 };
        const filled = { fill : config.Annotations__ModellingTools__PreviewFill, colour : config.Annotations__ModellingTools__PreviewStroke, width : 2 };
        Na__AnnDims__Begin();
        if (state.stage === 1 && state.b) {
            const base = Na__AnnBox__FromCorners(state.a, state.b);
            Na__AnnPaint__Face(pen, base, state.axis, 1, filled);
            Na__AnnDims__Box(pen, base);
        } else if (state.stage === 2) {
            const box = Na__AnnBox__FromBaseAndDepth(state.a, state.b, state.axis, state.depthMm);
            Na__AnnPaint__Face(pen, box, state.axis, state.depthMm >= 0 ? -1 : 1, filled);   // <-- The base it grows from
            Na__AnnPaint__Edges(pen, box, stroke);
            Na__AnnDims__Box(pen, box);
        }
        Na__AnnPaint__SnapDot(pen, state.live.pointMm, state.live.kind, config);
        Na__AnnDims__End();
        Na__AnnVolTool__PaintVcb();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Tool, as the Tool Host Takes It
    // ------------------------------------------------------------
    const Na__AnnVolTool__Tool = {
        name     : Na__AnnVolTool__NAME,
        cursor   : 'crosshair',
        onHover  : (event) => { Na__AnnVolTool__Track(event); Na__VegTools__Repaint(); },
        onClick  : Na__AnnVolTool__OnClick,
        onKey    : Na__AnnVolTool__OnKey,
        paint    : Na__AnnVolTool__Paint,
        onDisarm : () => {
            Na__AnnVolTool__Reset();
            Na__AnnVolTool__State.live = { pointMm : null, kind : '' };
            Na__AnnDims__Clear();
            Na__AnnVcbBox__Hide();
            if (Na__AnnVolTool__State.hooks.onDisarmed) Na__AnnVolTool__State.hooks.onDisarmed();
        }
    };
    // ------------------------------------------------------------


    // FUNCTION | Say What the Tool Works With
    // ------------------------------------------------------------
    // config: Na__Annotations__AppConfig__.json. hooks: { onPlaced(box), onStop(), onDisarmed() }.
    // onStop: Escape with nothing in hand, which asks whoever armed it to put it down.
    // ------------------------------------------------------------
    function Na__AnnVolTool__Prepare(config, hooks) {
        Na__AnnVolTool__State.config = config.Annotations__ModellingTools__Config;
        Na__AnnVolTool__State.hooks  = hooks || {};
    }
    // ------------------------------------------------------------


    // FUNCTION | Put the Tool on the Model, or Take It Off
    // ------------------------------------------------------------
    function Na__AnnVolTool__Arm() {
        if (Na__AnnVolTool__IsArmed()) return;
        Na__AnnVolTool__Reset();
        Na__VegTools__Arm(Na__AnnVolTool__Tool);
    }
    function Na__AnnVolTool__Disarm() {
        if (Na__AnnVolTool__IsArmed()) Na__VegTools__Disarm();
    }
    function Na__AnnVolTool__IsArmed() {
        return Na__VegTools__Current() === Na__AnnVolTool__Tool;
    }
    // ------------------------------------------------------------


    // FUNCTION | Where the Tool Stands, for a Check
    // ------------------------------------------------------------
    function Na__AnnVolTool__Status() {
        const state = Na__AnnVolTool__State;
        return {
            armed   : Na__AnnVolTool__IsArmed(),
            stage   : state.stage,
            mode    : state.mode,
            axis    : state.axis,
            a       : state.a,
            b       : state.b,
            depthMm : state.depthMm,
            live    : state.live,
            pinned  : state.pinned,
            typed   : state.typed
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Draw Volume Tool API
    // ------------------------------------------------------------
    export {
        Na__AnnVolTool__NAME,
        Na__AnnVolTool__Prepare,
        Na__AnnVolTool__Arm,
        Na__AnnVolTool__Disarm,
        Na__AnnVolTool__IsArmed,
        Na__AnnVolTool__Status
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
