// =============================================================================
// TRUEVISION3D - ANNOTATIONS - DRAWING A BOX ON THE TOOL OVERLAY
// =============================================================================
//
// FILE       : Na__Annotations__BoxPaint__.js
// NAMESPACE  : Na__AnnPaint
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The few shapes the modelling tools draw over the model while they work: a box's
//              edges, one face lit up, a base rectangle, and the dot that says where a pick lands
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - ON THE PLANTS' TOOL OVERLAY (Na__Vegetation__ToolOverlay__.js), a 2D canvas over the model,
//   so a preview can never print and never needs a place in the scene. This only turns boxes in
//   mm into the pen's world metres.
//
// INTEGRATION:
// - Used by the tools in this folder, from their paint(pen).
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/20__System__Tools/Na__Annotations__BoxPaint__.js 0.0.2 (ValeVision3D v2.99.36)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header and console prefix apart)
// - Divergences   : none in behaviour.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - The pick dot has its own colour on an edge and on a face.
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | This System's Sums
    // ------------------------------------------------------------
    import { Na__AnnBox__Edges, Na__AnnBox__FaceCorners } from '../02__Core__Data/Na__Annotations__VolumeMaths__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Shapes
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Point in mm as the Pen Wants It: Metres
    // ------------------------------------------------------------
    function Na__AnnPaint__M(pointMm) {
        return [pointMm[0] / 1000, pointMm[1] / 1000, pointMm[2] / 1000];
    }
    // ------------------------------------------------------------


    // FUNCTION | A Box's Twelve Edges
    // ------------------------------------------------------------
    // style: { colour, width, dash } as the pen's polyline takes.
    // ------------------------------------------------------------
    function Na__AnnPaint__Edges(pen, box, style) {
        Na__AnnBox__Edges(box).forEach((edge) => pen.polyline([Na__AnnPaint__M(edge.a), Na__AnnPaint__M(edge.b)], style));
    }
    // ------------------------------------------------------------


    // FUNCTION | One Face of a Box, Filled and Outlined
    // ------------------------------------------------------------
    // style: { fill, colour, width, dash } as the pen's polygon takes.
    // ------------------------------------------------------------
    function Na__AnnPaint__Face(pen, box, axis, side, style) {
        pen.polygon(Na__AnnBox__FaceCorners(box, axis, side).map(Na__AnnPaint__M), style);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Dot Where a Pick Lands: Navy on the Grid, Green on a Vertex, Its Own Colour on an Edge or a Face
    // ------------------------------------------------------------
    // toolsConfig: Annotations__ModellingTools__Config.
    // ------------------------------------------------------------
    function Na__AnnPaint__SnapDot(pen, pointMm, kind, toolsConfig) {
        if (!pointMm) return;
        const snapped  = { vertex : toolsConfig.Annotations__ModellingTools__SnapDotVertex, edge : toolsConfig.Annotations__ModellingTools__SnapDotEdge, face : toolsConfig.Annotations__ModellingTools__SnapDotFace }[kind];
        const onVertex = Boolean(snapped);                                     // <-- Any snap is drawn larger than a grid pick
        const colour   = snapped || toolsConfig.Annotations__ModellingTools__SnapDotGrid;
        pen.dot(Na__AnnPaint__M(pointMm), onVertex ? 7 : 5, '#ffffff');
        pen.dot(Na__AnnPaint__M(pointMm), onVertex ? 5 : 3.5, colour);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Box Paint API
    // ------------------------------------------------------------
    export {
        Na__AnnPaint__M,
        Na__AnnPaint__Edges,
        Na__AnnPaint__Face,
        Na__AnnPaint__SnapDot
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
