// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE PUSH/PULL TOOL
// =============================================================================
//
// FILE       : Na__Annotations__PushPullTool__.js
// NAMESPACE  : Na__AnnPush
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Push or pull one face of a drawn volume: hover lights the face, a click takes
//              hold of it, the pointer moves it and a second click leaves it there
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - AFTER NOBLE DRAWING TOOLS' PUSH/PULL IN SKETCHUP (Adam, 11-Dec-2026: "when the modeling tools
//   devmenmu section is open the p key on keyboard allows ytou to push pull faces on the modelled
//   elements. (made using the new system)"). Only volumes made here answer: the model's own
//   geometry is never changed by this app.
// - THE FACE TRAVELS ON THE WORLD GRID, so a pushed face lands on a 5 mm line of the world, not
//   5 mm from where it began. Holding Control snaps it level with a vertex of the model or of
//   another volume instead ("holding control whilst pushing should allow for snapping to vertexes
//   rtather than trhe world grid").
// - THE SIZES ARE WRITTEN ON THE VOLUME while a face is lit or held, and how far the face has
//   travelled ("add dimensions to the objects qwhen your push poulling so you can see the size of
//   each volume"). The measurements box shows the travel in mm and takes a typed one: "300" in
//   the pointer's direction, "+300" out, "-300" in, then Enter.
// - ESCAPE puts a held face back. A second Escape puts the tool down.
// - A VOLUME BEHIND THE MODEL IS NOT PICKED: what is lit is what can be seen
//   (Na__AnnSnap__FaceUnder).
//
// FRAMES:
// - Every point here is mm in three.js axes.
//
// INTEGRATION:
// - Armed by ../10__Ui__Panels/Na__Annotations__Panel__.js (its button, and the P key while its
//   Modelling Tools section is open), which is handed each finished push (hooks.onPushed) and
//   writes it to the record.
// - Shows the push live through hooks.preview, the volume layer's previewBox.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/20__System__Tools/Na__Annotations__PushPullTool__.js 0.0.2 (ValeVision3D v2.99.36)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header and console prefix apart)
// - Divergences   : none in behaviour.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - A held face takes whatever the snap modes find (Na__AnnSnap__SnapUnder): a vertex, an edge,
//   or a face parallel to it. The held volume is looked through, so it never hides the model.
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
        Na__AnnBox__SnapMm,
        Na__AnnBox__RayAlongAxis,
        Na__AnnBox__FaceCentre,
        Na__AnnBox__PushFaceTo,
        Na__AnnBox__PushFaceBy,
        Na__AnnBox__FaceTravel,
        Na__AnnBox__FaceName
    } from '../02__Core__Data/Na__Annotations__VolumeMaths__.js';
    import { Na__AnnVcb__ReadList, Na__AnnVcb__TextAfterKey, Na__AnnVcb__Words } from '../02__Core__Data/Na__Annotations__VcbParse__.js';
    import { Na__AnnSnap__RayMm, Na__AnnSnap__FaceUnder, Na__AnnSnap__SnapUnder } from './Na__Annotations__SnapPick__.js';
    import { Na__AnnVcbBox__Paint, Na__AnnVcbBox__Wrong, Na__AnnVcbBox__Hide } from './Na__Annotations__VcbBox__.js';
    import { Na__AnnDims__Begin, Na__AnnDims__End, Na__AnnDims__Clear, Na__AnnDims__Box, Na__AnnDims__Travel } from './Na__Annotations__DimensionLabels__.js';
    import { Na__AnnPaint__Edges, Na__AnnPaint__Face, Na__AnnPaint__SnapDot } from './Na__Annotations__BoxPaint__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Tool's Name
    // ------------------------------------------------------------
    const Na__AnnPush__NAME = 'annotations-pushpull';
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Face Lit and the Face Held
    // ------------------------------------------------------------
    const Na__AnnPush__State = {
        config : null,                                                         // <-- Annotations__ModellingTools__Config
        hooks  : {},
        hover  : null,                                                         // <-- { uid, axis, side, box } under the pointer
        grab   : null,                                                         // <-- { uid, axis, side, before, now, kind, snapMm } once a face is held
        typed  : ''
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Following the Pointer
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Move the Held Face to Where the Pointer Says
    // ------------------------------------------------------------
    function Na__AnnPush__Track(event) {
        const state = Na__AnnPush__State;
        const grab  = state.grab;
        const ray   = Na__AnnSnap__RayMm(event);
        if (!grab || !ray) return;
        const least = state.config.Annotations__ModellingTools__MinSizeMm;
        let place = null, kind = 'grid', snapMm = null;

        // A SNAP | The held volume is looked through. A face counts only when it is parallel to the
        // held one: then the two end up level. A face seen edge on says nothing about how far to push.
        const snap = Na__AnnSnap__SnapUnder(event, ray, grab.uid);
        if (snap && !(snap.kind === 'face' && Math.abs(snap.normal[grab.axis]) < 0.5)) { place = snap.pointMm[grab.axis]; kind = snap.kind; snapMm = snap.pointMm; }
        if (place === null) {
            const along = Na__AnnBox__RayAlongAxis(ray.origin, ray.direction, Na__AnnBox__FaceCentre(grab.before, grab.axis, grab.side), grab.axis);
            if (along === null) return;                                        // <-- Looking straight down the push: the face stays where it was
            place = Na__AnnBox__SnapMm(along, state.config.Annotations__ModellingTools__GridMm);
        }
        grab.now    = Na__AnnBox__PushFaceTo(grab.before, grab.axis, grab.side, place, least);
        grab.kind   = kind;
        grab.snapMm = snapMm;
        if (state.hooks.preview) state.hooks.preview(grab.uid, grab.now);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Let Go of the Held Face: Keep the Push, or Put It Back
    // ------------------------------------------------------------
    function Na__AnnPush__Release(keep) {
        const state = Na__AnnPush__State;
        const grab  = state.grab;
        if (!grab) return;
        state.grab  = null;
        state.typed = '';
        const travel = Na__AnnBox__FaceTravel(grab.before, grab.now, grab.axis, grab.side);
        if (keep && travel !== 0 && state.hooks.onPushed) {
            state.hooks.onPushed(grab.uid, grab.now, { face : Na__AnnBox__FaceName(grab.axis, grab.side), travelMm : travel });
        } else if (state.hooks.preview) {
            state.hooks.preview(grab.uid, grab.before);
        }
        state.hover = null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Clicks and Typed Distances
// -----------------------------------------------------------------------------

    // HANDLER | The Pointer Moved with No Button Down
    // ------------------------------------------------------------
    function Na__AnnPush__OnHover(event) {
        const state = Na__AnnPush__State;
        if (state.grab) Na__AnnPush__Track(event);
        else state.hover = Na__AnnSnap__FaceUnder(event);
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HANDLER | A Click: Take Hold of the Lit Face, or Leave the Held One Where It Is
    // ------------------------------------------------------------
    function Na__AnnPush__OnClick(event) {
        const state = Na__AnnPush__State;
        if (state.grab) {
            Na__AnnPush__Track(event);
            Na__AnnPush__Release(true);
        } else {
            const face = Na__AnnSnap__FaceUnder(event);
            if (face) {
                const before = { min : face.box.min.slice(), max : face.box.max.slice() };
                state.grab  = { uid : face.uid, axis : face.axis, side : face.side, before, now : before, kind : 'grid', snapMm : null };
                state.typed = '';
                if (state.hooks.onPicked) state.hooks.onPicked(face.uid);
            } else if (state.hooks.onPicked) {
                state.hooks.onPicked('');
            }
        }
        Na__VegTools__Repaint();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Enter: Push by the Typed Distance
    // ------------------------------------------------------------
    // A plain number goes the way the pointer has taken the face, or out if it has not moved.
    // ------------------------------------------------------------
    function Na__AnnPush__TakeTyped() {
        const state = Na__AnnPush__State;
        const grab  = state.grab;
        const read  = Na__AnnVcb__ReadList(state.typed);
        state.typed = '';
        if (!grab) { Na__AnnVcbBox__Wrong('Click a face first, then type how far'); return; }
        if (!read.ok) { Na__AnnVcbBox__Wrong('Not a distance: ' + read.error); return; }
        const token = read.tokens[0];
        if (token.empty) return;
        const travel = Na__AnnBox__FaceTravel(grab.before, grab.now, grab.axis, grab.side);
        const way = token.sign === '+' ? 1 : (token.sign === '-' ? -1 : (travel < 0 ? -1 : 1));
        grab.now = Na__AnnBox__PushFaceBy(grab.before, grab.axis, grab.side, way * token.mm, state.config.Annotations__ModellingTools__MinSizeMm);
        if (state.hooks.preview) state.hooks.preview(grab.uid, grab.now);
        Na__AnnPush__Release(true);
    }
    // ------------------------------------------------------------


    // HANDLER | A Key, While the Tool Is Up
    // ------------------------------------------------------------
    function Na__AnnPush__OnKey(event) {
        const state = Na__AnnPush__State;
        if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Cancel)) {
            if (state.typed !== '') state.typed = '';
            else if (state.grab) Na__AnnPush__Release(false);
            else if (state.hooks.onStop) state.hooks.onStop();
            Na__VegTools__Repaint();
            return true;
        }
        if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Finish)) {
            if (state.typed !== '') Na__AnnPush__TakeTyped();
            Na__VegTools__Repaint();
            return true;
        }
        const after = Na__AnnVcb__TextAfterKey(state.typed, event);
        if (after !== null) {
            state.typed = after;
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

    // HANDLER | Light the Face, and Write the Volume's Sizes on It
    // ------------------------------------------------------------
    function Na__AnnPush__Paint(pen) {
        const state  = Na__AnnPush__State;
        const config = state.config;
        const lit    = { fill : config.Annotations__ModellingTools__HoverFill, colour : config.Annotations__ModellingTools__HoverStroke, width : 2 };
        const grab   = state.grab;
        Na__AnnDims__Begin();
        if (grab) {
            const travel = Na__AnnBox__FaceTravel(grab.before, grab.now, grab.axis, grab.side);
            Na__AnnPaint__Edges(pen, grab.before, { colour : config.Annotations__ModellingTools__HoverStroke, width : 1, dash : [4, 4] });   // <-- Where it began
            Na__AnnPaint__Face(pen, grab.now, grab.axis, grab.side, lit);
            Na__AnnDims__Box(pen, grab.now);
            Na__AnnDims__Travel(pen, grab.now, grab.axis, grab.side, travel);
            if (grab.snapMm) Na__AnnPaint__SnapDot(pen, grab.snapMm, grab.kind, config);
            Na__AnnVcbBox__Paint({ label : 'Distance', live : (travel < 0 ? '-' : '') + Na__AnnVcb__Words(travel), typed : state.typed, hint : 'Click to finish, or type a distance in mm and press Enter. Ctrl snaps to a vertex' });
        } else {
            if (state.hover) {
                Na__AnnPaint__Face(pen, state.hover.box, state.hover.axis, state.hover.side, lit);
                Na__AnnDims__Box(pen, state.hover.box);
            }
            Na__AnnVcbBox__Paint({ label : 'Push/Pull', live : state.hover ? Na__AnnBox__FaceName(state.hover.axis, state.hover.side) + ' face' : '', typed : state.typed, hint : 'Click a face of a volume to push or pull it' });
        }
        Na__AnnDims__End();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Tool, as the Tool Host Takes It
    // ------------------------------------------------------------
    const Na__AnnPush__Tool = {
        name     : Na__AnnPush__NAME,
        cursor   : 'pointer',
        onHover  : Na__AnnPush__OnHover,
        onClick  : Na__AnnPush__OnClick,
        onKey    : Na__AnnPush__OnKey,
        paint    : Na__AnnPush__Paint,
        onDisarm : () => {
            Na__AnnPush__Release(false);
            Na__AnnPush__State.hover = null;
            Na__AnnDims__Clear();
            Na__AnnVcbBox__Hide();
            if (Na__AnnPush__State.hooks.onDisarmed) Na__AnnPush__State.hooks.onDisarmed();
        }
    };
    // ------------------------------------------------------------


    // FUNCTION | Say What the Tool Works With
    // ------------------------------------------------------------
    // config: Na__Annotations__AppConfig__.json. hooks: { preview(uid, box), onPushed(uid, box,
    // { face, travelMm }), onPicked(uid), onStop(), onDisarmed() }.
    // ------------------------------------------------------------
    function Na__AnnPush__Prepare(config, hooks) {
        Na__AnnPush__State.config = config.Annotations__ModellingTools__Config;
        Na__AnnPush__State.hooks  = hooks || {};
    }
    // ------------------------------------------------------------


    // FUNCTION | Put the Tool on the Model, or Take It Off
    // ------------------------------------------------------------
    function Na__AnnPush__Arm() {
        if (Na__AnnPush__IsArmed()) return;
        Na__AnnPush__State.typed = '';
        Na__VegTools__Arm(Na__AnnPush__Tool);
    }
    function Na__AnnPush__Disarm() {
        if (Na__AnnPush__IsArmed()) Na__VegTools__Disarm();
    }
    function Na__AnnPush__IsArmed() {
        return Na__VegTools__Current() === Na__AnnPush__Tool;
    }
    // ------------------------------------------------------------


    // FUNCTION | Where the Tool Stands, for a Check
    // ------------------------------------------------------------
    function Na__AnnPush__Status() {
        const state = Na__AnnPush__State;
        return { armed : Na__AnnPush__IsArmed(), hover : state.hover, grab : state.grab, typed : state.typed };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Push/Pull Tool API
    // ------------------------------------------------------------
    export {
        Na__AnnPush__NAME,
        Na__AnnPush__Prepare,
        Na__AnnPush__Arm,
        Na__AnnPush__Disarm,
        Na__AnnPush__IsArmed,
        Na__AnnPush__Status
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
