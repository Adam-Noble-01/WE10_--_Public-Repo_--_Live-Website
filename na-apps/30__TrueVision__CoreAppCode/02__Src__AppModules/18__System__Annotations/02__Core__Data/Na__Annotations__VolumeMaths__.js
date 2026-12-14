// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE SUMS OF A DRAWN VOLUME
// =============================================================================
//
// FILE       : Na__Annotations__VolumeMaths__.js
// NAMESPACE  : Na__AnnBox
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Everything a drawn volume is worked out with: the world grid, the base plane,
//              the three clicks, a face under a ray, and a face pushed or pulled
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - A VOLUME IS A BOX SQUARE TO THE WORLD: two corners, Min and Max, in integer mm. That is all
//   the record holds, so a volume can never be saved skewed, inside out or off the grid.
// - AFTER NOBLE DRAWING TOOLS IN SKETCHUP (Na__NobleDrawingTools__DrawnVolumeTool__.rb and
//   Na__NobleDrawingTools__DrawnPushPullTool__.rb): a base rectangle on a plane, then a depth along
//   that plane's normal, every pick on the 5 mm world grid, and a pushed face travelling along
//   its own normal.
// - PURE: arrays of numbers in, arrays of numbers out. No three.js and no page, so the tools,
//   the scene layer, the MCP's sums and a Node test all run the very same lines.
//
// FRAMES:
// - Every point is [x, y, z] in three.js axes: X right, Y up. A function says in its name whether
//   it takes metres (the world) or mm (the record). An axis is 0, 1 or 2 for X, Y or Z.
// - IN SKETCHUP'S WORDS: three.js Y is SketchUp's blue, so a plane whose normal is axis 1 is
//   SketchUp's XY (a floor), axis 2 is its XZ and axis 0 is its YZ.
//
// INTEGRATION:
// - Used by ../20__System__Tools (the volume and push pull tools), ../03__System__SceneLayer
//   (what is drawn) and 96__Dev__McpServer__Python/Na__ValeVisionMcp__AnnotationsSums__.mjs.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/02__Core__Data/Na__Annotations__VolumeMaths__.js 0.0.1 (ValeVision3D v2.99.35)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header and console prefix apart)
// - Divergences   : none in behaviour. ValeVision's MCP sums (Na__ValeVisionMcp__AnnotationsSums__.mjs)
//                   have no TrueVision twin yet.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Axes, and the Planes a Volume's Base May Lie On
    // ------------------------------------------------------------
    const Na__AnnBox__AXIS_NAMES  = ['X', 'Y', 'Z'];
    const Na__AnnBox__PLANE_MODES = ['Auto', 'Floor', 'UprightFront', 'UprightSide'];   // <-- TAB cycles these, as the SketchUp tool cycles Auto > XY > XZ > YZ
    const Na__AnnBox__PLANE_AXIS  = { Floor : 1, UprightFront : 2, UprightSide : 0 };   // <-- The plane's normal
    const Na__AnnBox__PLANE_WORDS = {
        Auto         : 'Auto (the surface you click)',
        Floor        : 'Floor plane (SketchUp XY)',
        UprightFront : 'Upright plane facing front (SketchUp XZ)',
        UprightSide  : 'Upright plane facing side (SketchUp YZ)'
    };
    const Na__AnnBox__EPSILON     = 1e-9;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Units and the World Grid
// -----------------------------------------------------------------------------

    // FUNCTION | A World Point in Metres as mm, Unrounded, and Back
    // ------------------------------------------------------------
    function Na__AnnBox__MToMm(pointM) {
        return [pointM[0] * 1000, pointM[1] * 1000, pointM[2] * 1000];
    }
    function Na__AnnBox__MmToM(pointMm) {
        return [pointMm[0] / 1000, pointMm[1] / 1000, pointMm[2] / 1000];
    }
    // ------------------------------------------------------------


    // FUNCTION | A Length on the World Grid
    // ------------------------------------------------------------
    // The grid is measured from the model's origin, so two volumes drawn at different times meet
    // exactly. gridMm of 0 or less rounds to the whole mm.
    // ------------------------------------------------------------
    function Na__AnnBox__SnapMm(valueMm, gridMm) {
        const step = gridMm > 0 ? gridMm : 1;
        const snapped = Math.round(valueMm / step) * step;
        return Math.round(snapped) === 0 ? 0 : Math.round(snapped);          // <-- Never -0
    }
    // ------------------------------------------------------------


    // FUNCTION | A Point on the World Grid
    // ------------------------------------------------------------
    function Na__AnnBox__SnapPointMm(pointMm, gridMm) {
        return [Na__AnnBox__SnapMm(pointMm[0], gridMm), Na__AnnBox__SnapMm(pointMm[1], gridMm), Na__AnnBox__SnapMm(pointMm[2], gridMm)];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Base Plane
// -----------------------------------------------------------------------------

    // FUNCTION | The Axis a Direction Mostly Runs Along: 0, 1 or 2
    // ------------------------------------------------------------
    function Na__AnnBox__DominantAxis(direction) {
        const x = Math.abs(direction[0]), y = Math.abs(direction[1]), z = Math.abs(direction[2]);
        if (y >= x && y >= z) return 1;                                      // <-- A tie goes to the floor
        return x >= z ? 0 : 2;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Base Plane's Normal Axis, from the Mode and the Surface Clicked
    // ------------------------------------------------------------
    function Na__AnnBox__PlaneAxisFor(mode, surfaceNormal) {
        if (mode && Na__AnnBox__PLANE_AXIS[mode] !== undefined) return Na__AnnBox__PLANE_AXIS[mode];
        return surfaceNormal ? Na__AnnBox__DominantAxis(surfaceNormal) : 1;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Two Axes That Lie in a Plane, Width First
    // ------------------------------------------------------------
    function Na__AnnBox__PlaneAxes(normalAxis) {
        if (normalAxis === 1) return [0, 2];
        if (normalAxis === 2) return [0, 1];
        return [2, 1];
    }
    // ------------------------------------------------------------


    // FUNCTION | The Mode After This One, for the TAB Key
    // ------------------------------------------------------------
    function Na__AnnBox__NextPlaneMode(mode) {
        const at = Na__AnnBox__PLANE_MODES.indexOf(mode);
        return Na__AnnBox__PLANE_MODES[(at + 1) % Na__AnnBox__PLANE_MODES.length];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Rays
// -----------------------------------------------------------------------------

    // FUNCTION | Where a Ray Meets the Plane Square to an Axis, or Null
    // ------------------------------------------------------------
    // origin and direction in any one unit; coordinate is the plane's place along the axis in it.
    // Null when the ray runs along the plane or the plane is behind it.
    // ------------------------------------------------------------
    function Na__AnnBox__RayPlane(origin, direction, axis, coordinate) {
        if (Math.abs(direction[axis]) < Na__AnnBox__EPSILON) return null;
        const t = (coordinate - origin[axis]) / direction[axis];
        if (!(t > 0)) return null;
        const point = [origin[0] + direction[0] * t, origin[1] + direction[1] * t, origin[2] + direction[2] * t];
        point[axis] = coordinate;                                            // <-- Exactly on the plane
        return point;
    }
    // ------------------------------------------------------------


    // FUNCTION | How Far Along an Axis Line a Ray Comes Closest to It, or Null
    // ------------------------------------------------------------
    // The line runs through linePoint along the axis. This is how a depth and a pushed face follow
    // the pointer: the pointer's ray is projected onto the line the face travels on. Returns the
    // place along the axis (a world coordinate, not a distance from linePoint). Null when the ray
    // runs along the line, which has no one answer.
    // ------------------------------------------------------------
    function Na__AnnBox__RayAlongAxis(origin, direction, linePoint, axis) {
        const lengthSq = direction[0] * direction[0] + direction[1] * direction[1] + direction[2] * direction[2];
        if (lengthSq < Na__AnnBox__EPSILON) return null;
        const along  = direction[axis];                                      // <-- e . d, with e the unit axis
        const wx = linePoint[0] - origin[0], wy = linePoint[1] - origin[1], wz = linePoint[2] - origin[2];
        const w = [wx, wy, wz];
        const eDotW = w[axis];
        const dDotW = direction[0] * wx + direction[1] * wy + direction[2] * wz;
        const denominator = lengthSq - along * along;
        if (denominator < lengthSq * 1e-6) return null;                      // <-- Looking straight down the line
        const t = (along * dDotW - lengthSq * eDotW) / denominator;
        return linePoint[axis] + t;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Boxes
// -----------------------------------------------------------------------------

    // FUNCTION | A Box from Any Two Opposite Corners: { min, max }, Whole mm
    // ------------------------------------------------------------
    function Na__AnnBox__FromCorners(aMm, bMm) {
        const min = [], max = [];
        for (let k = 0; k < 3; k++) {
            min.push(Math.round(Math.min(aMm[k], bMm[k])));
            max.push(Math.round(Math.max(aMm[k], bMm[k])));
        }
        return { min, max };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Box from the Three Clicks: Two Base Corners and a Depth
    // ------------------------------------------------------------
    // aMm and bMm are the base rectangle's opposite corners, both on the base plane (b's place
    // along the normal is taken from a). depthMm runs along the normal axis, either way.
    // ------------------------------------------------------------
    function Na__AnnBox__FromBaseAndDepth(aMm, bMm, normalAxis, depthMm) {
        const far = bMm.slice();
        far[normalAxis] = aMm[normalAxis] + depthMm;
        return Na__AnnBox__FromCorners(aMm, far);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Box's Three Sizes, in mm
    // ------------------------------------------------------------
    function Na__AnnBox__Size(box) {
        return [box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]];
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This a Box Worth Keeping? Every Side at Least the Minimum
    // ------------------------------------------------------------
    function Na__AnnBox__IsSolid(box, minSizeMm) {
        if (!box || !Array.isArray(box.min) || !Array.isArray(box.max)) return false;
        const least = minSizeMm > 0 ? minSizeMm : 1;
        for (let k = 0; k < 3; k++) {
            if (!Number.isFinite(box.min[k]) || !Number.isFinite(box.max[k])) return false;
            if (box.max[k] - box.min[k] < least) return false;
        }
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Box's Eight Corners
    // ------------------------------------------------------------
    // Corner n has its X from max when bit 0 is set, Y when bit 1 is, Z when bit 2 is.
    // ------------------------------------------------------------
    function Na__AnnBox__Corners(box) {
        const corners = [];
        for (let n = 0; n < 8; n++) {
            corners.push([
                (n & 1) ? box.max[0] : box.min[0],
                (n & 2) ? box.max[1] : box.min[1],
                (n & 4) ? box.max[2] : box.min[2]
            ]);
        }
        return corners;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Box's Twelve Edges, Each { axis, a, b }
    // ------------------------------------------------------------
    function Na__AnnBox__Edges(box) {
        const corners = Na__AnnBox__Corners(box);
        const edges = [];
        for (let n = 0; n < 8; n++) {
            for (let axis = 0; axis < 3; axis++) {
                const bit = 1 << axis;
                if (n & bit) continue;                                       // <-- Each edge once, from its min end
                edges.push({ axis, a : corners[n], b : corners[n | bit] });
            }
        }
        return edges;
    }
    // ------------------------------------------------------------


    // FUNCTION | One Face's Four Corners, in Order Round It
    // ------------------------------------------------------------
    // side: -1 for the face at min along the axis, +1 for the one at max.
    // ------------------------------------------------------------
    function Na__AnnBox__FaceCorners(box, axis, side) {
        const [u, v] = Na__AnnBox__PlaneAxes(axis);
        const place = side > 0 ? box.max[axis] : box.min[axis];
        const make = (uValue, vValue) => {
            const point = [0, 0, 0];
            point[axis] = place;
            point[u]    = uValue;
            point[v]    = vValue;
            return point;
        };
        return [make(box.min[u], box.min[v]), make(box.max[u], box.min[v]), make(box.max[u], box.max[v]), make(box.min[u], box.max[v])];
    }
    // ------------------------------------------------------------


    // FUNCTION | The Middle of a Face
    // ------------------------------------------------------------
    function Na__AnnBox__FaceCentre(box, axis, side) {
        const centre = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
        centre[axis] = side > 0 ? box.max[axis] : box.min[axis];
        return centre;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Face of a Box a Ray Strikes First, or Null
    // ------------------------------------------------------------
    // origin, direction and the box in one unit. Returns { distance, axis, side, point }: side is
    // -1 or +1 as above. A ray that starts inside the box strikes the face it leaves by, which is
    // the face seen from in there.
    // ------------------------------------------------------------
    function Na__AnnBox__RayBox(origin, direction, box) {
        let near = -Infinity, far = Infinity;
        let nearAxis = -1, farAxis = -1, nearSide = 0, farSide = 0;
        for (let axis = 0; axis < 3; axis++) {
            const d = direction[axis];
            if (Math.abs(d) < Na__AnnBox__EPSILON) {
                if (origin[axis] < box.min[axis] || origin[axis] > box.max[axis]) return null;
                continue;
            }
            let t1 = (box.min[axis] - origin[axis]) / d;
            let t2 = (box.max[axis] - origin[axis]) / d;
            let side1 = -1, side2 = 1;
            if (t1 > t2) { const swap = t1; t1 = t2; t2 = swap; side1 = 1; side2 = -1; }
            if (t1 > near) { near = t1; nearAxis = axis; nearSide = side1; }
            if (t2 < far)  { far  = t2; farAxis  = axis; farSide  = side2; }
            if (near > far) return null;
        }
        if (far < 0) return null;                                            // <-- Wholly behind
        const inside   = near < 0;
        const distance = inside ? far : near;
        const axis     = inside ? farAxis : nearAxis;
        const side     = inside ? farSide : nearSide;
        if (axis < 0) return null;
        const point = [origin[0] + direction[0] * distance, origin[1] + direction[1] * distance, origin[2] + direction[2] * distance];
        point[axis] = side > 0 ? box.max[axis] : box.min[axis];
        return { distance, axis, side, point };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Push and Pull
// -----------------------------------------------------------------------------

    // FUNCTION | Move One Face to a Place Along Its Axis
    // ------------------------------------------------------------
    // Returns a new box. The face never passes the one opposite: it stops minSizeMm short, so a
    // push can make a volume thin and never inside out.
    // ------------------------------------------------------------
    function Na__AnnBox__PushFaceTo(box, axis, side, placeMm, minSizeMm) {
        const least = minSizeMm > 0 ? minSizeMm : 1;
        const out = { min : box.min.slice(), max : box.max.slice() };
        if (side > 0) out.max[axis] = Math.round(Math.max(placeMm, box.min[axis] + least));
        else          out.min[axis] = Math.round(Math.min(placeMm, box.max[axis] - least));
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | Push a Face by a Distance: Out Is Positive, In Is Negative
    // ------------------------------------------------------------
    function Na__AnnBox__PushFaceBy(box, axis, side, distanceMm, minSizeMm) {
        const from = side > 0 ? box.max[axis] : box.min[axis];
        return Na__AnnBox__PushFaceTo(box, axis, side, from + (side > 0 ? distanceMm : -distanceMm), minSizeMm);
    }
    // ------------------------------------------------------------


    // FUNCTION | How Far a Face Has Travelled Between Two Boxes: Out Is Positive
    // ------------------------------------------------------------
    function Na__AnnBox__FaceTravel(before, after, axis, side) {
        return side > 0 ? after.max[axis] - before.max[axis] : before.min[axis] - after.min[axis];
    }
    // ------------------------------------------------------------


    // FUNCTION | A Face in Words: "Top", "Front" and So On
    // ------------------------------------------------------------
    // Front, Back, Left and Right as the model's Front view sees them: +Z is towards that viewer.
    // ------------------------------------------------------------
    function Na__AnnBox__FaceName(axis, side) {
        if (axis === 1) return side > 0 ? 'Top' : 'Bottom';
        if (axis === 0) return side > 0 ? 'Right' : 'Left';
        return side > 0 ? 'Front' : 'Back';
    }
    // ------------------------------------------------------------


    // FUNCTION | A Face from Its Word, for an Agent: { axis, side }, or Null
    // ------------------------------------------------------------
    function Na__AnnBox__FaceFromName(name) {
        const faces = {
            top : [1, 1], bottom : [1, -1], right : [0, 1], left : [0, -1], front : [2, 1], back : [2, -1]
        };
        const found = faces[String(name || '').trim().toLowerCase()];
        return found ? { axis : found[0], side : found[1] } : null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Volume Maths API
    // ------------------------------------------------------------
    export {
        Na__AnnBox__AXIS_NAMES,
        Na__AnnBox__PLANE_MODES,
        Na__AnnBox__PLANE_WORDS,
        Na__AnnBox__MToMm,
        Na__AnnBox__MmToM,
        Na__AnnBox__SnapMm,
        Na__AnnBox__SnapPointMm,
        Na__AnnBox__DominantAxis,
        Na__AnnBox__PlaneAxisFor,
        Na__AnnBox__PlaneAxes,
        Na__AnnBox__NextPlaneMode,
        Na__AnnBox__RayPlane,
        Na__AnnBox__RayAlongAxis,
        Na__AnnBox__FromCorners,
        Na__AnnBox__FromBaseAndDepth,
        Na__AnnBox__Size,
        Na__AnnBox__IsSolid,
        Na__AnnBox__Corners,
        Na__AnnBox__Edges,
        Na__AnnBox__FaceCorners,
        Na__AnnBox__FaceCentre,
        Na__AnnBox__RayBox,
        Na__AnnBox__PushFaceTo,
        Na__AnnBox__PushFaceBy,
        Na__AnnBox__FaceTravel,
        Na__AnnBox__FaceName,
        Na__AnnBox__FaceFromName
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
