// =============================================================================
// TRUEVISION3D - SECTION CUT ENGINE - CAP GEOMETRY
// =============================================================================
//
// FILE       : Na__SectionCut__CapGeometry__.js
// NAMESPACE  : Na__SectCap
// MODULE     : Section Cut Engine - Cap Geometry
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Compute boolean-style cap fills + clean outer profile loops for a section plane
// CREATED    : 31-Aug-2026
//
// DESCRIPTION:
// - Implements a robust 2D boolean geometric section cap: iterate every visible
//   model triangle, intersect it with the section plane, collect oriented
//   contour segments (accounting for mirrored negative-determinant transforms),
//   weld and chain them into strictly simple closed loops, run Clipper2 2D
//   boolean union (via Na__SectionCut__CapPolygonOps__.js) to merge touching
//   and overlapping solids cleanly, then earcut-triangulate each clean outer
//   ring with its strictly interior holes via THREE.ShapeUtils.
// - Interior clutter removal: T-junctions, flush architraves, fitted cabinets,
//   embedded shower channels, and open door leaves overlapping their linings
//   are unioned into clean outer boundaries with zero phantom bridge triangles
//   and zero internal wall-join seams.
// - All 3D triangle slicing runs in each mesh's LOCAL space (plane pulled back
//   through the inverse world matrix) so vertices are never transformed unless
//   their triangle actually crosses the plane.
//
// INTEGRATION:
// - Called by Na__SectionCut__CapMeshes__.js on plane insert, datum change
//   (throttled) and slider release.
// - Delegates 2D welding, simple-loop chaining, Clipper2 union and hole
//   assignment to ./Na__SectionCut__CapPolygonOps__.js.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 2.0.0
// - Fixed phantom triangulated cap artefacts slashing across rooms when flush
//   or slightly overlapping solids (door leaves, shower screens, architraves,
//   cabinets) were misclassified as holes via boundary-vertex ray casting or
//   stitched across arbitrary branch pops in ChainLoops.
// - Extracted 2D welding, dead-end pruning, sharpest-right simple-loop chaining,
//   Clipper2 boolean union, and strict-interior hole assignment into sibling
//   pure module Na__SectionCut__CapPolygonOps__.js.
// - Added negative-determinant normal handling in ExtractMeshSegments for
//   mirrored component instances and a centroid-inside guard on earcut output.
//
// 31-Aug-2026 - Version 1.0.0
// - Ported verbatim from the ValeVision3D cross section tool
//   (Na__CrossSectionView__CapGeometry.js, 14-Jul-2026 v1.0.0).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Core
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | 2D Cap Polygon Operations (Welding, Chaining, Clipper2 Union)
    // ------------------------------------------------------------
    // @delegate: ./Na__SectionCut__CapPolygonOps__.js
    // ------------------------------------------------------------
    import {
        Na__SectCapOps__PointInLoopWhere,
        Na__SectCapOps__WeldAndCancel,
        Na__SectCapOps__ChainSimpleLoops,
        Na__SectCapOps__ClassifyAndUnionLoops
    } from './Na__SectionCut__CapPolygonOps__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Numeric Tolerances
    // ------------------------------------------------------------
    const Na__SectCap__DIST_EPSILON         = 1e-9;     // <-- Signed distances snapped off exact zero (avoids degenerate on-plane cases)
    const Na__SectCap__DEFAULT_WELD_TOL     = 0.00025;  // <-- Endpoint weld grid in world units (0.25 mm)
    const Na__SectCap__DEFAULT_MIN_AREA     = 0.0004;   // <-- Minimum loop area in m^2 (discards slivers)
    const Na__SectCap__DEFAULT_MAX_SEGMENTS = 250000;   // <-- Hard safety cap on crossing segments per recompute
    const Na__SectCap__MIN_TRI_AREA         = 1e-10;    // <-- Skip zero-area degenerate triangles after earcut
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Plane Basis Helpers
// -----------------------------------------------------------------------------

    // FUNCTION | Build an Orthonormal 2D Basis (u, v, origin) on a Plane
    // ------------------------------------------------------------
    // u and v span the plane; origin is the plane point closest to world 0.
    // Shared with the gizmo module so gizmo axes match cap 2D coordinates.
    // ------------------------------------------------------------
    function Na__SectCap__BuildPlaneBasis(plane) {
        const n      = plane.normal;                                            // <-- Unit normal (kept-side direction)
        const helper = (Math.abs(n.y) < 0.9)
            ? new THREE.Vector3(0, 1, 0)                                        // <-- World up for vertical section planes
            : new THREE.Vector3(1, 0, 0);                                       // <-- Fallback for horizontal (plan) cuts

        const u = new THREE.Vector3().crossVectors(helper, n).normalize();      // <-- In-plane "right" axis
        const v = new THREE.Vector3().crossVectors(n, u);                       // <-- In-plane "up" axis (orthonormal)
        const origin = n.clone().multiplyScalar(-plane.constant);               // <-- Point on plane closest to world origin

        return { u, v, n: n.clone(), origin };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mesh Eligibility Filtering
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Walk Parent Chain to Detect Linework GLB Root
    // ------------------------------------------------------------
    function Na__SectCap__IsInsideLineworkGroup(object) {
        let current = object;
        while (current) {
            if (current.userData && current.userData.Na__ModelType === 'linework') {
                return true;                                                    // <-- Linework GLBs contribute no cut surfaces
            }
            current = current.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Collect Cut-Eligible Meshes (Respecting Visibility)
    // ------------------------------------------------------------
    // Recursive descent carrying the ancestor visibility flag so meshes
    // hidden by the model-layer toggles never contribute cap geometry.
    // ------------------------------------------------------------
    function Na__SectCap__CollectEligibleMeshes(root) {
        const meshes = [];

        function visit(object) {
            if (!object.visible) return;                                        // <-- Hidden branch: skip entire subtree
            if (object.userData && object.userData.naSectionCutHelper) return;  // <-- Never cut our own gizmos / caps

            if (object.isMesh && !object.isLine2 && !object.isLineSegments2
                && !Na__SectCap__IsInsideLineworkGroup(object)) {
                meshes.push(object);
            }

            const children = object.children;
            for (let i = 0; i < children.length; i++) visit(children[i]);
        }

        visit(root);
        return meshes;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Triangle-Plane Segment Extraction
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Scratch Objects (Allocation-Free Hot Loop)
    // ------------------------------------------------------------
    const Na__SectCap__ScratchPlane   = new THREE.Plane();
    const Na__SectCap__ScratchMatrix  = new THREE.Matrix4();
    const Na__SectCap__ScratchSphere  = new THREE.Sphere();
    const Na__SectCap__ScratchVecA    = new THREE.Vector3();
    const Na__SectCap__ScratchVecB    = new THREE.Vector3();
    const Na__SectCap__ScratchVecC    = new THREE.Vector3();
    const Na__SectCap__ScratchEdge1   = new THREE.Vector3();
    const Na__SectCap__ScratchEdge2   = new THREE.Vector3();
    const Na__SectCap__ScratchNormal  = new THREE.Vector3();
    const Na__SectCap__ScratchTangent = new THREE.Vector3();
    const Na__SectCap__ScratchHit1    = new THREE.Vector3();
    const Na__SectCap__ScratchHit2    = new THREE.Vector3();
    const Na__SectCap__ScratchDelta   = new THREE.Vector3();
    // ------------------------------------------------------------


    // SUB FUNCTION | Extract Oriented Intersection Segments From One Mesh
    // ------------------------------------------------------------
    // Signed distances are computed against the plane pulled back into the
    // mesh's local space (sign-exact under affine transforms), then only the
    // few crossing triangles are transformed to world space. Each segment is
    // oriented by cross(outwardTriNormal, planeNormal) in WORLD space, flipping
    // triangle cross products whenever matrixWorld has a negative determinant
    // (mirrored SketchUp components) so outward normals stay consistent.
    // Segments are appended to outSegments as 4 floats: x1, y1, x2, y2 in
    // plane 2D coordinates.
    // ------------------------------------------------------------
    function Na__SectCap__ExtractMeshSegments(mesh, plane, basis, outSegments, maxSegments) {
        const geometry = mesh.geometry;
        if (!geometry || !geometry.attributes || !geometry.attributes.position) return true;

        // BROAD PHASE | World bounding sphere vs plane distance
        if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
        if (geometry.boundingSphere !== null) {
            Na__SectCap__ScratchSphere.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
            if (Math.abs(plane.distanceToPoint(Na__SectCap__ScratchSphere.center)) > Na__SectCap__ScratchSphere.radius) {
                return true;                                                    // <-- Mesh entirely on one side; no cut surface
            }
        }

        const worldMatrix = mesh.matrixWorld;
        const det = worldMatrix.determinant();
        if (Math.abs(det) < 1e-12) return true;                                 // <-- Singular / collapsed transform
        const flipNormal = det < 0;                                             // <-- Mirrored instance inverts world-space cross(e1, e2)

        // LOCAL-SPACE PLANE | Pull the world plane back through the inverse world matrix
        Na__SectCap__ScratchMatrix.copy(worldMatrix).invert();
        Na__SectCap__ScratchPlane.copy(plane).applyMatrix4(Na__SectCap__ScratchMatrix);
        const ln = Na__SectCap__ScratchPlane.normal;
        const lc = Na__SectCap__ScratchPlane.constant;

        const posAttr     = geometry.attributes.position;
        const indexAttr   = geometry.index;
        const vertexCount = posAttr.count;

        // SIGNED DISTANCES | Per unique vertex, snapped off exact zero
        const dists = new Float32Array(vertexCount);
        for (let i = 0; i < vertexCount; i++) {
            let d = ln.x * posAttr.getX(i) + ln.y * posAttr.getY(i) + ln.z * posAttr.getZ(i) + lc;
            if (d > -Na__SectCap__DIST_EPSILON && d < Na__SectCap__DIST_EPSILON) d = Na__SectCap__DIST_EPSILON; // <-- On-plane vertices treated as kept side
            dists[i] = d;
        }

        const triCount = indexAttr ? (indexAttr.count / 3) : (vertexCount / 3);
        const { u, v, origin, n } = basis;

        for (let t = 0; t < triCount; t++) {
            const ia = indexAttr ? indexAttr.getX(t * 3)     : t * 3;
            const ib = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
            const ic = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

            const da = dists[ia];
            const db = dists[ib];
            const dc = dists[ic];

            const sa = da > 0;
            const sb = db > 0;
            const sc = dc > 0;
            if (sa === sb && sb === sc) continue;                               // <-- All vertices on one side; no crossing

            // CROSSING TRIANGLE | Gather world-space vertices
            Na__SectCap__ScratchVecA.fromBufferAttribute(posAttr, ia).applyMatrix4(worldMatrix);
            Na__SectCap__ScratchVecB.fromBufferAttribute(posAttr, ib).applyMatrix4(worldMatrix);
            Na__SectCap__ScratchVecC.fromBufferAttribute(posAttr, ic).applyMatrix4(worldMatrix);

            // EDGE INTERSECTIONS | Exactly two edges cross the plane
            let hitCount = 0;
            const edges = [
                [Na__SectCap__ScratchVecA, Na__SectCap__ScratchVecB, da, db],
                [Na__SectCap__ScratchVecB, Na__SectCap__ScratchVecC, db, dc],
                [Na__SectCap__ScratchVecC, Na__SectCap__ScratchVecA, dc, da]
            ];
            for (let e = 0; e < 3 && hitCount < 2; e++) {
                const [p1, p2, d1, d2] = edges[e];
                if ((d1 > 0) === (d2 > 0)) continue;                            // <-- Edge does not cross
                const frac = d1 / (d1 - d2);                                    // <-- Zero-crossing parameter along the edge
                const target = (hitCount === 0) ? Na__SectCap__ScratchHit1 : Na__SectCap__ScratchHit2;
                target.copy(p1).lerp(p2, frac);
                hitCount++;
            }
            if (hitCount !== 2) continue;                                       // <-- Defensive: degenerate triangle

            // ORIENTATION | Segment direction follows cross(outwardTriNormal, planeNormal)
            Na__SectCap__ScratchEdge1.subVectors(Na__SectCap__ScratchVecB, Na__SectCap__ScratchVecA);
            Na__SectCap__ScratchEdge2.subVectors(Na__SectCap__ScratchVecC, Na__SectCap__ScratchVecA);
            Na__SectCap__ScratchNormal.crossVectors(Na__SectCap__ScratchEdge1, Na__SectCap__ScratchEdge2);
            if (flipNormal) Na__SectCap__ScratchNormal.negate();                // <-- Restore outward normal on mirrored instances
            Na__SectCap__ScratchTangent.crossVectors(Na__SectCap__ScratchNormal, n);
            Na__SectCap__ScratchDelta.subVectors(Na__SectCap__ScratchHit2, Na__SectCap__ScratchHit1);

            let h1 = Na__SectCap__ScratchHit1;
            let h2 = Na__SectCap__ScratchHit2;
            if (Na__SectCap__ScratchDelta.dot(Na__SectCap__ScratchTangent) < 0) {
                h1 = Na__SectCap__ScratchHit2;                                  // <-- Swap to enforce consistent winding
                h2 = Na__SectCap__ScratchHit1;
            }

            // PROJECT TO PLANE 2D | (p - origin) . u / v
            const r1x = h1.x - origin.x, r1y = h1.y - origin.y, r1z = h1.z - origin.z;
            const r2x = h2.x - origin.x, r2y = h2.y - origin.y, r2z = h2.z - origin.z;
            outSegments.push(
                r1x * u.x + r1y * u.y + r1z * u.z,
                r1x * v.x + r1y * v.y + r1z * v.z,
                r2x * u.x + r2y * u.y + r2z * u.z,
                r2x * v.x + r2y * v.y + r2z * v.z
            );

            if (outSegments.length / 4 > maxSegments) return false;             // <-- Safety abort: model too dense for live caps
        }

        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Safe Polygon Triangulation
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Earcut-Triangulate Clean Outer Polygons With Centroid Guard
    // ------------------------------------------------------------
    // Clipper2 guarantees every outer ring and its holes are simple and
    // pairwise non-crossing. As a belt-and-braces safeguard against numerical
    // edge cases, each emitted triangle is checked to ensure its centroid does
    // not fall outside its outer contour or inside any of its holes.
    // ------------------------------------------------------------
    function Na__SectCap__TriangulatePolygons(polygons) {
        const capTriangles2d = [];                                              // <-- Flat list of 2D triangle vertices (x, y)

        for (let i = 0; i < polygons.length; i++) {
            const poly      = polygons[i];
            const outerPts  = poly.pts;
            const holes     = poly.holes || [];
            const contour   = outerPts.map((p) => new THREE.Vector2(p.x, p.y));
            const holeLoops = holes.map((h) => h.map((p) => new THREE.Vector2(p.x, p.y)));

            try {
                const faces  = THREE.ShapeUtils.triangulateShape(contour, holeLoops);
                const allPts = contour.concat(...holeLoops);

                for (let f = 0; f < faces.length; f++) {
                    const face = faces[f];
                    const a = allPts[face[0]];
                    const b = allPts[face[1]];
                    const c = allPts[face[2]];

                    const triArea = Math.abs(((b.x - a.x) * (c.y - a.y)) - ((c.x - a.x) * (b.y - a.y))) * 0.5;
                    if (triArea < Na__SectCap__MIN_TRI_AREA) continue;          // <-- Skip degenerate sliver triangle

                    const cx = (a.x + b.x + c.x) / 3;
                    const cy = (a.y + b.y + c.y) / 3;
                    if (Na__SectCapOps__PointInLoopWhere(cx, cy, outerPts) === -1) continue; // <-- Reject any exterior bridge triangle

                    let inHole = false;
                    for (let h = 0; h < holes.length; h++) {
                        if (Na__SectCapOps__PointInLoopWhere(cx, cy, holes[h]) === 1) {
                            inHole = true;
                            break;
                        }
                    }
                    if (inHole) continue;

                    capTriangles2d.push(a.x, a.y, b.x, b.y, c.x, c.y);
                }
            } catch (triError) {
                console.warn('[SectionCut] Cap triangulation failed for one loop; outline kept, fill skipped.', triError);
            }
        }

        return capTriangles2d;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Section Geometry Computation
// -----------------------------------------------------------------------------

    // FUNCTION | Compute Cap Fill + Profile Outline Geometry for a Section Plane
    // ------------------------------------------------------------
    // Parameters:
    //   modelRoot - root Object3D containing the loaded model groups
    //   plane     - THREE.Plane (normal points toward the KEPT half-space)
    //   options   - { weldToleranceUnits, minLoopAreaUnits2, maxSegments }
    // Returns:
    //   {
    //     capPositions     : Float32Array | null   (world-space cap triangles)
    //     outlinePositions : Float32Array | null   (world-space segment pairs for fat lines)
    //     loopCount, openChainCount, aborted
    //   }
    // ------------------------------------------------------------
    function Na__SectCap__ComputeSectionGeometry(modelRoot, plane, options = {}) {
        const weldTol     = Number.isFinite(options.weldToleranceUnits) ? options.weldToleranceUnits : Na__SectCap__DEFAULT_WELD_TOL;
        const minLoopArea = Number.isFinite(options.minLoopAreaUnits2)  ? options.minLoopAreaUnits2  : Na__SectCap__DEFAULT_MIN_AREA;
        const maxSegments = Number.isFinite(options.maxSegments)        ? options.maxSegments        : Na__SectCap__DEFAULT_MAX_SEGMENTS;

        const basis  = Na__SectCap__BuildPlaneBasis(plane);
        const meshes = Na__SectCap__CollectEligibleMeshes(modelRoot);

        // SEGMENT EXTRACTION | Oriented 2D contour segments from every mesh
        const segments = [];
        let aborted = false;
        for (let m = 0; m < meshes.length; m++) {
            if (!Na__SectCap__ExtractMeshSegments(meshes[m], plane, basis, segments, maxSegments)) {
                aborted = true;                                                 // <-- Density guard tripped; return empty result
                break;
            }
        }
        if (aborted || segments.length === 0) {
            return { capPositions: null, outlinePositions: null, loopCount: 0, openChainCount: 0, aborted };
        }

        // WELD -> PRUNE & CHAIN SIMPLE LOOPS -> CLIPPER2 UNION & HOLE ASSIGNMENT -> TRIANGULATE
        const { pointsX, pointsY, segCount } = Na__SectCapOps__WeldAndCancel(segments, weldTol);
        const { loops, openChainCount }      = Na__SectCapOps__ChainSimpleLoops(pointsX, pointsY, segCount);
        const polygons                       = Na__SectCapOps__ClassifyAndUnionLoops(loops, minLoopArea, weldTol);
        const capTriangles2d                 = Na__SectCap__TriangulatePolygons(polygons);

        // WORLD-SPACE OUTPUT | 2D plane coordinates lifted back through the basis
        const { u, v, origin } = basis;
        function lift(x, y, out, offset) {
            out[offset]     = origin.x + u.x * x + v.x * y;
            out[offset + 1] = origin.y + u.y * x + v.y * y;
            out[offset + 2] = origin.z + u.z * x + v.z * y;
        }

        // CAP FILL TRIANGLES
        let capPositions = null;
        if (capTriangles2d.length > 0) {
            capPositions = new Float32Array((capTriangles2d.length / 2) * 3);
            for (let i = 0, o = 0; i < capTriangles2d.length; i += 2, o += 3) {
                lift(capTriangles2d[i], capTriangles2d[i + 1], capPositions, o);
            }
        }

        // PROFILE OUTLINE SEGMENTS | Every kept outer ring + assigned hole ring
        const outlineRings = [];
        let edgeCount = 0;
        for (let i = 0; i < polygons.length; i++) {
            const poly = polygons[i];
            outlineRings.push(poly.pts);
            edgeCount += poly.pts.length;
            const holes = poly.holes || [];
            for (let h = 0; h < holes.length; h++) {
                outlineRings.push(holes[h]);
                edgeCount += holes[h].length;
            }
        }

        let outlinePositions = null;
        if (edgeCount > 0) {
            outlinePositions = new Float32Array(edgeCount * 6);
            let o = 0;
            for (let i = 0; i < outlineRings.length; i++) {
                const pts = outlineRings[i];
                for (let p = 0, len = pts.length; p < len; p++) {
                    const p1 = pts[p];
                    const p2 = pts[(p + 1) % len];
                    lift(p1.x, p1.y, outlinePositions, o);
                    lift(p2.x, p2.y, outlinePositions, o + 3);
                    o += 6;
                }
            }
        }

        return {
            capPositions,
            outlinePositions,
            loopCount: outlineRings.length,
            openChainCount,
            aborted: false
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Cap Geometry API
    // ------------------------------------------------------------
    export {
        Na__SectCap__ComputeSectionGeometry,
        Na__SectCap__BuildPlaneBasis
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
