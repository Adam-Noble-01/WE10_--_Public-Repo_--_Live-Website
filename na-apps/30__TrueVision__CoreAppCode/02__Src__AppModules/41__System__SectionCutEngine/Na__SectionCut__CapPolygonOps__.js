// =============================================================================
// TRUEVISION3D - SECTION CUT ENGINE - 2D CAP POLYGON OPERATIONS
// =============================================================================
//
// FILE       : Na__SectionCut__CapPolygonOps__.js
// NAMESPACE  : Na__SectCapOps
// MODULE     : Section Cut Engine - 2D Cap Polygon Operations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Weld oriented cut segments, extract strictly simple closed loops,
//              union touching and overlapping solids via Clipper2, and assign
//              holes cleanly so cap fills never produce phantom triangles
// CREATED    : 30-Nov-2026
//
// DESCRIPTION:
// - Pure 2D computational geometry companion to Na__SectionCut__CapGeometry__.js.
//   Has no Three.js dependency so it runs directly under Node for unit testing.
// - Pipeline stages:
//     1. WeldAndCancel       - Quantise segment endpoints onto the weld grid,
//                              annihilate opposing contact edges (a>b vs b>a),
//                              and preserve forward multiplicity so touching
//                              solids remain Eulerian.
//     2. ChainSimpleLoops    - Iteratively prune dead-end dangling edges, walk
//                              closed cycles choosing the sharpest-right turn at
//                              branch junctions (keeping solid material strictly
//                              on the right), and split any revisited vertex
//                              immediately so every emitted loop is simple.
//     3. ClassifyAndUnion    - Distinguish genuine interior voids from flush or
//                              overlapping solids using a strict interior point
//                              and winding-sign parity, then run Clipper2
//                              ClipType.Union (FillRule.Positive) on centered
//                              exact integers so T-junctions, flush architraves,
//                              embedded shower screens, and open door leaves
//                              merge into clean, non-crossing outer rings and
//                              strictly interior hole rings.
// - Uses only Clipper64 flat execute from the vendored clipper2-js v0.9.0
//   (never PolyTree or InflatePaths, which throw in that port), then tidies
//   every returned ring in exact integer arithmetic (removing duplicate
//   vertices, straight-through corners, and spikes) before hole assignment.
//
// INTEGRATION:
// - Imported by Na__SectionCut__CapGeometry__.js.
// - Tested directly by 80__Testing__PrototypeEnvironment/Na__Test__SectionCutCap__.test.mjs.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.0.0
// - Initial extraction and Clipper2 union pipeline fixing phantom earcut bridge
//   triangles caused by flush/overlapping solids being misclassified as holes
//   via boundary-vertex ray casting and arbitrary branch pops.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Vendored Clipper2 (Direct Path for Browser + Node Parity)
    // ------------------------------------------------------------
    import {
        Clipper64,
        ClipType,
        FillRule,
        Path64,
        Paths64,
        Point64
    } from '../../04__Lib__ThirdParty__VersionLocked/03__Vendor__Clipper2Js__v0.9.0/fesm2020/clipper2-js.mjs';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Numeric Thresholds and Integer Grid Limits
    // ------------------------------------------------------------
    const Na__SectCapOps__RAW_MIN_AREA        = 1e-10;  // <-- Discard zero-area degenerate raw loops before union
    const Na__SectCapOps__HAIRLINE_THICKNESS  = 1e-5;   // <-- Drop 10-micron numerical hairlines after union (keeps thin glass)
    const Na__SectCapOps__MAX_INT_EXTENT      = 3e7;    // <-- Keeps every cross product < 9e14 (well inside MAX_SAFE_INTEGER)
    const Na__SectCapOps__DEFAULT_INT_SCALE   = 40000;  // <-- 25-micron step (exact 10x multiple of the 0.25 mm weld grid)
    const Na__SectCapOps__BOUNDARY_EPS        = 1e-10;  // <-- Tolerance for point-on-segment classification
    const Na__SectCapOps__CHAIN_STEP_GUARD    = 200000; // <-- Safety limit per loop walk
    const Na__SectCapOps__TWO_PI              = Math.PI * 2;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | 2D Polygon Primitives (Area, Bounds, Inclusion, Interior Point)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Shoelace Signed Area of a 2D Point Loop
    // ------------------------------------------------------------
    // Positive = CCW in (x, y), Negative = CW in (x, y).
    // Shifts by pts[0] for numerical stability at large world offsets.
    // ------------------------------------------------------------
    function Na__SectCapOps__SignedArea(pts) {
        const len = pts.length;
        if (len < 3) return 0;
        const x0 = pts[0].x;
        const y0 = pts[0].y;
        let area2 = 0;
        for (let i = 1; i < len - 1; i++) {
            const ax = pts[i].x - x0;
            const ay = pts[i].y - y0;
            const bx = pts[i + 1].x - x0;
            const by = pts[i + 1].y - y0;
            area2 += (ax * by) - (bx * ay);
        }
        return area2 * 0.5;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Axis-Aligned Bounding Box of a Loop
    // ------------------------------------------------------------
    function Na__SectCapOps__ComputeBounds(pts) {
        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i < pts.length; i++) {
            const x = pts[i].x;
            const y = pts[i].y;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
        return { minX, minY, maxX, maxY };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Point Location Relative to a Loop
    // ------------------------------------------------------------
    // Returns:  1 = strictly inside, 0 = on an edge or vertex, -1 = strictly outside.
    // Explicit boundary detection prevents adjacent flush loops from ever being
    // misclassified as nested inside their neighbour.
    // ------------------------------------------------------------
    function Na__SectCapOps__PointInLoopWhere(px, py, pts) {
        let inside = false;
        const len = pts.length;
        for (let i = 0, j = len - 1; i < len; j = i++) {
            const xi = pts[i].x, yi = pts[i].y;
            const xj = pts[j].x, yj = pts[j].y;

            const dx = xj - xi;
            const dy = yj - yi;
            const lenSq = (dx * dx) + (dy * dy);
            if (lenSq > 0) {
                const cross = (dx * (py - yi)) - (dy * (px - xi));
                if ((cross * cross) <= (Na__SectCapOps__BOUNDARY_EPS * Na__SectCapOps__BOUNDARY_EPS * lenSq)) {
                    const minX = (xi < xj ? xi : xj) - Na__SectCapOps__BOUNDARY_EPS;
                    const maxX = (xi > xj ? xi : xj) + Na__SectCapOps__BOUNDARY_EPS;
                    const minY = (yi < yj ? yi : yj) - Na__SectCapOps__BOUNDARY_EPS;
                    const maxY = (yi > yj ? yi : yj) + Na__SectCapOps__BOUNDARY_EPS;
                    if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
                        return 0;                                               // <-- Point lies on edge or vertex
                    }
                }
            }

            const crosses = ((yi > py) !== (yj > py))
                && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi);
            if (crosses) inside = !inside;
        }
        return inside ? 1 : -1;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Strict Interior Point of Any Simple Polygon
    // ------------------------------------------------------------
    // Picks a horizontal scanline strictly between the two consecutive distinct
    // vertex Y coordinates with the widest vertical gap, so the scanline never
    // passes through a vertex or horizontal edge. Intersects all crossing edges
    // and returns the midpoint of the widest odd-parity interior chord.
    // ------------------------------------------------------------
    function Na__SectCapOps__StrictInteriorPoint(pts) {
        const len = pts.length;
        if (len < 3) return null;

        const ys = new Array(len);
        for (let i = 0; i < len; i++) ys[i] = pts[i].y;
        ys.sort((a, b) => a - b);

        // Collect candidate scanline Y midpoints ordered widest vertical band first
        const bands = [];
        for (let i = 0; i < len - 1; i++) {
            const gap = ys[i + 1] - ys[i];
            if (gap > 1e-9) {
                bands.push({ gap, yMid: (ys[i] + ys[i + 1]) * 0.5 });
            }
        }
        bands.sort((a, b) => b.gap - a.gap);

        const hits = [];
        for (let b = 0; b < bands.length; b++) {
            const yMid = bands[b].yMid;
            hits.length = 0;
            for (let i = 0, j = len - 1; i < len; j = i++) {
                const yi = pts[i].y, yj = pts[j].y;
                if ((yi > yMid) === (yj > yMid)) continue;
                const xi = pts[i].x, xj = pts[j].x;
                hits.push(xi + ((xj - xi) * (yMid - yi)) / (yj - yi));
            }
            if (hits.length < 2) continue;
            hits.sort((a, b2) => a - b2);

            let bestWidth = 0;
            let bestX = 0;
            for (let k = 0; k + 1 < hits.length; k += 2) {
                const w = hits[k + 1] - hits[k];
                if (w > bestWidth) {
                    bestWidth = w;
                    bestX = (hits[k] + hits[k + 1]) * 0.5;
                }
            }
            if (bestWidth > 1e-9) {
                return { x: bestX, y: yMid };
            }
        }

        // Defensive fallback: vertex average (only reachable for degenerate zero-area input)
        let sx = 0, sy = 0;
        for (let i = 0; i < len; i++) { sx += pts[i].x; sy += pts[i].y; }
        return { x: sx / len, y: sy / len };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Segment Welding, Dead-End Pruning and Simple Loop Chaining
// -----------------------------------------------------------------------------

    // FUNCTION | Weld Endpoints and Cancel Opposing Duplicate Segments
    // ------------------------------------------------------------
    // Quantises endpoints to the weld grid, cancels exact opposite pairs
    // (a>b vs b>a), and preserves forward multiplicity in segCount so shared
    // boundary edges keep balanced in/out degree at every vertex.
    // ------------------------------------------------------------
    function Na__SectCapOps__WeldAndCancel(segments, weldTol) {
        const invTol   = 1 / weldTol;
        const keyToId  = new Map();                                             // <-- Quantised coordinate key -> point id
        const pointsX  = [];
        const pointsY  = [];
        const segCount = new Map();                                             // <-- Directed "a>b" -> positive multiplicity

        function pointId(x, y) {
            const qx = Math.round(x * invTol);
            const qy = Math.round(y * invTol);
            const key = qx + '|' + qy;
            let id = keyToId.get(key);
            if (id === undefined) {
                id = pointsX.length;
                keyToId.set(key, id);
                pointsX.push(qx * weldTol);                                     // <-- Snapped coordinates for stability
                pointsY.push(qy * weldTol);
            }
            return id;
        }

        for (let i = 0; i < segments.length; i += 4) {
            const a = pointId(segments[i],     segments[i + 1]);
            const b = pointId(segments[i + 2], segments[i + 3]);
            if (a === b) continue;                                              // <-- Degenerate after quantisation

            const reverseKey = b + '>' + a;
            const reverseCount = segCount.get(reverseKey);
            if (reverseCount > 0) {
                if (reverseCount === 1) segCount.delete(reverseKey);            // <-- Opposing pair annihilates
                else segCount.set(reverseKey, reverseCount - 1);
                continue;
            }

            const forwardKey = a + '>' + b;
            segCount.set(forwardKey, (segCount.get(forwardKey) || 0) + 1);
        }

        return { pointsX, pointsY, segCount };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Pick Sharpest-Right Outgoing Edge at a Branch Vertex
    // ------------------------------------------------------------
    // Solid interiors sit to the RIGHT of every directed edge (both CW outer
    // loops and CCW hole loops). Turning sharpest right (smallest positive CCW
    // angle swept from the backward vector cur->prev) stays on the current
    // solid's boundary instead of jumping across into a corner-touching solid.
    // ------------------------------------------------------------
    function Na__SectCapOps__PopSharpestRight(prevId, curId, nextList, pointsX, pointsY) {
        if (nextList.length === 1) return nextList.pop();

        const cx = pointsX[curId];
        const cy = pointsY[curId];
        const backAngle = Math.atan2(pointsY[prevId] - cy, pointsX[prevId] - cx);

        let bestIdx = 0;
        let bestSweep = Infinity;
        for (let i = 0; i < nextList.length; i++) {
            const candId = nextList[i];
            const outAngle = Math.atan2(pointsY[candId] - cy, pointsX[candId] - cx);
            let sweep = outAngle - backAngle;
            if (sweep <= 0) sweep += Na__SectCapOps__TWO_PI;
            if (sweep < bestSweep) {
                bestSweep = sweep;
                bestIdx = i;
            }
        }

        const chosen = nextList[bestIdx];
        nextList.splice(bestIdx, 1);
        return chosen;
    }
    // ------------------------------------------------------------


    // FUNCTION | Prune Dead Ends and Chain Segments Into Strictly Simple Loops
    // ------------------------------------------------------------
    // 1. Preserves forward edge multiplicity so Eulerian balance holds.
    // 2. Iteratively strips edges incident to zero-in-degree or zero-out-degree
    //    vertices so stray open fins never hijack a closed solid walk.
    // 3. Walks closed loops using sharpest-right branch selection and splits off
    //    simple cycles immediately whenever a walk revisits an active vertex.
    // ------------------------------------------------------------
    function Na__SectCapOps__ChainSimpleLoops(pointsX, pointsY, segCount) {
        const outAdj = new Map();                                               // <-- id -> array of destination ids (with multiplicity)
        const inAdj  = new Map();                                               // <-- id -> array of source ids (for dead-end pruning)

        for (const [key, count] of segCount.entries()) {
            if (count <= 0) continue;
            const sep = key.indexOf('>');
            const a = Number(key.slice(0, sep));
            const b = Number(key.slice(sep + 1));

            let oList = outAdj.get(a);
            if (!oList) { oList = []; outAdj.set(a, oList); }
            let iList = inAdj.get(b);
            if (!iList) { iList = []; inAdj.set(b, iList); }

            for (let c = 0; c < count; c++) {
                oList.push(b);
                iList.push(a);
            }
        }

        // DEAD-END PRUNING | Any vertex with inDegree === 0 or outDegree === 0
        // cannot participate in a closed directed cycle.
        let openChainCount = 0;
        const deadQueue = [];
        const queued = new Set();

        function checkDead(id) {
            if (queued.has(id)) return;
            const oLen = (outAdj.get(id) || []).length;
            const iLen = (inAdj.get(id)  || []).length;
            if ((oLen === 0 && iLen > 0) || (iLen === 0 && oLen > 0)) {
                queued.add(id);
                deadQueue.push(id);
            }
        }

        for (const id of outAdj.keys()) checkDead(id);
        for (const id of inAdj.keys())  checkDead(id);

        while (deadQueue.length > 0) {
            const id = deadQueue.pop();
            const oList = outAdj.get(id);
            if (oList && oList.length > 0) {
                openChainCount++;
                while (oList.length > 0) {
                    const dst = oList.pop();
                    const dstIn = inAdj.get(dst);
                    if (dstIn) {
                        const idx = dstIn.indexOf(id);
                        if (idx !== -1) dstIn.splice(idx, 1);
                    }
                    checkDead(dst);
                }
            }
            const iList = inAdj.get(id);
            if (iList && iList.length > 0) {
                openChainCount++;
                while (iList.length > 0) {
                    const src = iList.pop();
                    const srcOut = outAdj.get(src);
                    if (srcOut) {
                        const idx = srcOut.indexOf(id);
                        if (idx !== -1) srcOut.splice(idx, 1);
                    }
                    checkDead(src);
                }
            }
        }

        // SIMPLE CYCLE EXTRACTION | Sharpest-right turns + visited stack splitting
        const loops = [];
        function emitCycle(cycleIds) {
            if (cycleIds.length < 3) {
                openChainCount++;
                return;
            }
            const pts = new Array(cycleIds.length);
            for (let i = 0; i < cycleIds.length; i++) {
                pts[i] = { x: pointsX[cycleIds[i]], y: pointsY[cycleIds[i]] };
            }
            loops.push(pts);
        }

        for (const [startId, startList] of outAdj) {
            while (startList.length > 0) {
                const stack = [startId];
                const posInStack = new Map();
                posInStack.set(startId, 0);

                let prevId = startId;
                let curId  = startList.pop();
                let closed = false;

                for (let guard = 0; guard < Na__SectCapOps__CHAIN_STEP_GUARD; guard++) {
                    const hitIdx = posInStack.get(curId);
                    if (hitIdx !== undefined) {
                        const cycleIds = stack.slice(hitIdx);
                        emitCycle(cycleIds);                                    // <-- Strictly simple cycle extracted

                        if (hitIdx === 0) {
                            closed = true;                                      // <-- Returned to startId; walk complete
                            break;
                        }

                        // Remove popped sub-cycle vertices from stack and resume from curId
                        for (let k = hitIdx + 1; k < stack.length; k++) {
                            posInStack.delete(stack[k]);
                        }
                        stack.length = hitIdx + 1;
                        prevId = stack[hitIdx - 1];
                    } else {
                        posInStack.set(curId, stack.length);
                        stack.push(curId);
                    }

                    const nextList = outAdj.get(curId);
                    if (!nextList || nextList.length === 0) break;

                    const nextId = Na__SectCapOps__PopSharpestRight(prevId, curId, nextList, pointsX, pointsY);
                    prevId = curId;
                    curId  = nextId;
                }

                if (!closed && stack.length > 1) {
                    openChainCount++;
                }
            }
        }

        return { loops, openChainCount };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Clipper2 Integer Cleaning, Union and Hole Assignment
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Clean One Clipper2 Output Ring in Exact Integer Math
    // ------------------------------------------------------------
    // Removes consecutive duplicate vertices, wrap-around repeats, collinear
    // straight-through corners, and zero-width spikes (clipper2-js v0.9.0
    // leaves these in its raw output paths).
    // ------------------------------------------------------------
    function Na__SectCapOps__CleanIntegerRing(path) {
        const ring = [];
        for (let i = 0; i < path.length; i++) {
            const p = path[i];
            const last = ring[ring.length - 1];
            if (!last || last[0] !== p.x || last[1] !== p.y) {
                ring.push([p.x, p.y]);
            }
        }
        while (ring.length > 1
            && ring[0][0] === ring[ring.length - 1][0]
            && ring[0][1] === ring[ring.length - 1][1]) {
            ring.pop();
        }

        let changed = true;
        while (changed && ring.length >= 3) {
            changed = false;
            for (let i = 0; i < ring.length && ring.length >= 3; i++) {
                const a = ring[(i + ring.length - 1) % ring.length];
                const b = ring[i];
                const c = ring[(i + 1) % ring.length];
                const cross = ((b[0] - a[0]) * (c[1] - b[1])) - ((b[1] - a[1]) * (c[0] - b[0]));
                const same  = (a[0] === b[0] && a[1] === b[1]) || (b[0] === c[0] && b[1] === c[1]);
                if (cross === 0 || same) {
                    ring.splice(i, 1);
                    changed = true;
                    i--;
                }
            }
        }

        return ring.length >= 3 ? ring : [];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Verify Every Vertex of Inner Loop Lies Inside or On Outer
    // ------------------------------------------------------------
    // Prevents a partially overlapping reversed-normal solid from being mistaken
    // for an interior hole when its scanline midpoint falls inside the overlap.
    // ------------------------------------------------------------
    function Na__SectCapOps__AllVerticesInsideOrOn(innerPts, outerPts, outerBounds) {
        const eps = Na__SectCapOps__BOUNDARY_EPS;
        for (let i = 0; i < innerPts.length; i++) {
            const p = innerPts[i];
            if (p.x < outerBounds.minX - eps || p.x > outerBounds.maxX + eps
                || p.y < outerBounds.minY - eps || p.y > outerBounds.maxY + eps) {
                return false;
            }
            if (Na__SectCapOps__PointInLoopWhere(p.x, p.y, outerPts) === -1) {
                return false;
            }
        }
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Classify Raw Simple Loops as Solid (+1) vs True Hole (-1)
    // ------------------------------------------------------------
    // In the right-handed plane basis (u, v, n), outward solid contours wind CW
    // (negative signed area) and true interior voids wind CCW (positive area).
    // Fast path: when all loops share negative area (the common architectural
    // case), every loop is a solid with zero containment tests required.
    // When both signs exist, loops are ordered largest-first and assigned roles
    // using a strict interior point: role only flips when a loop has OPPOSITE
    // winding from its immediate strictly-larger container. Two same-sign solids
    // overlapping or nested inside one another ALWAYS remain solids (+1).
    // ------------------------------------------------------------
    function Na__SectCapOps__ClassifyRawLoopRoles(rawLoops) {
        const records = [];
        let hasPositive = false;
        let hasNegative = false;

        for (let i = 0; i < rawLoops.length; i++) {
            const pts = rawLoops[i];
            const area = Na__SectCapOps__SignedArea(pts);
            if (Math.abs(area) < Na__SectCapOps__RAW_MIN_AREA) continue;
            if (area > 0) hasPositive = true;
            else hasNegative = true;
            records.push({ pts, area, absArea: Math.abs(area), role: 1, bounds: null, sample: null });
        }

        // FAST PATH | Every loop has the same winding sign -> all are solids
        if (!(hasPositive && hasNegative)) {
            return records;
        }

        // MIXED WINDINGS | Sort largest-first, assign SOLID (+1) / HOLE (-1)
        records.sort((a, b) => b.absArea - a.absArea);
        for (let i = 0; i < records.length; i++) {
            records[i].bounds = Na__SectCapOps__ComputeBounds(records[i].pts);
            records[i].sample = Na__SectCapOps__StrictInteriorPoint(records[i].pts);
        }

        for (let i = 0; i < records.length; i++) {
            const cur = records[i];
            const sample = cur.sample;
            if (!sample) continue;

            // Search backward among strictly larger already-classified loops
            // (records is descending by absArea, so the LAST match is the smallest container)
            let parentIdx = -1;
            for (let j = i - 1; j >= 0; j--) {
                const cand = records[j];
                if (cand.absArea <= cur.absArea) continue;
                const bb = cand.bounds;
                if (sample.x <= bb.minX || sample.x >= bb.maxX || sample.y <= bb.minY || sample.y >= bb.maxY) continue;
                if (Na__SectCapOps__PointInLoopWhere(sample.x, sample.y, cand.pts) === 1
                    && Na__SectCapOps__AllVerticesInsideOrOn(cur.pts, cand.pts, bb)) {
                    parentIdx = j;
                    break;                                                      // <-- Closest smaller-area true enclosing container
                }
            }

            if (parentIdx === -1) {
                cur.role = 1;                                                   // <-- Top-level loop (even if inside-out) is solid
            } else {
                const parent = records[parentIdx];
                const oppositeWinding = (cur.area > 0) !== (parent.area > 0);
                cur.role = oppositeWinding ? -parent.role : parent.role;        // <-- Flip only on opposite-sign void boundary
            }
        }

        return records;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Assign Hole Rings to Their Immediate Containing Outer Ring
    // ------------------------------------------------------------
    // Clipper2's FillRule.Positive guarantees outer rings have positive area,
    // hole rings have negative area, and no two rings cross. Each hole is placed
    // inside its smallest strictly-larger outer ring that contains its strict
    // interior point.
    // ------------------------------------------------------------
    function Na__SectCapOps__BuildOuterWithHoles(outers, holes) {
        for (let i = 0; i < outers.length; i++) {
            outers[i].bounds = Na__SectCapOps__ComputeBounds(outers[i].pts);
            outers[i].holes  = [];
        }

        for (let h = 0; h < holes.length; h++) {
            const hole = holes[h];
            const holeAbsArea = Math.abs(hole.area);
            const sample = Na__SectCapOps__StrictInteriorPoint(hole.pts);
            if (!sample) continue;

            let bestParent = -1;
            let bestArea   = Infinity;
            for (let o = 0; o < outers.length; o++) {
                const outer = outers[o];
                if (outer.area <= holeAbsArea || outer.area >= bestArea) continue;
                const bb = outer.bounds;
                if (sample.x <= bb.minX || sample.x >= bb.maxX || sample.y <= bb.minY || sample.y >= bb.maxY) continue;
                if (Na__SectCapOps__PointInLoopWhere(sample.x, sample.y, outer.pts) === 1) {
                    bestArea   = outer.area;
                    bestParent = o;
                }
            }

            if (bestParent !== -1) {
                outers[bestParent].holes.push(hole.pts);
            }
        }

        return outers;
    }
    // ------------------------------------------------------------


    // FUNCTION | Union Classified Loops With Clipper2 Into Clean Polygons + Holes
    // ------------------------------------------------------------
    // Returns: Array of { pts: [{x,y},...], area: number (>0), holes: [[{x,y},...], ...] }
    // Every outer ring is CCW (positive area) and every hole ring is CW
    // (negative area), pairwise non-crossing and free of self-intersections.
    // ------------------------------------------------------------
    function Na__SectCapOps__ClassifyAndUnionLoops(rawLoops, minLoopArea, weldTol) {
        const classified = Na__SectCapOps__ClassifyRawLoopRoles(rawLoops);
        if (classified.length === 0) return [];

        // BOUNDING CENTER + SAFE INTEGER SCALE | Avoids overflow at huge site coordinates
        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i < classified.length; i++) {
            const pts = classified[i].pts;
            for (let p = 0; p < pts.length; p++) {
                const x = pts[p].x, y = pts[p].y;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;
        const maxExtent = Math.max(maxX - cx, maxY - cy, 1);

        let scale = (weldTol > 0)
            ? Math.round(10 / weldTol)                                          // <-- Aligns 0.25 mm grid to exact 10-step integers
            : Na__SectCapOps__DEFAULT_INT_SCALE;
        if (scale < 1000) scale = Na__SectCapOps__DEFAULT_INT_SCALE;
        if (maxExtent * scale > Na__SectCapOps__MAX_INT_EXTENT) {
            scale = Math.floor(Na__SectCapOps__MAX_INT_EXTENT / maxExtent);     // <-- Clamp to keep all integer products exact
        }
        if (scale < 1) scale = 1;

        // BUILD CLIPPER2 SUBJECT PATHS | Solids -> CCW (+1), True Holes -> CW (-1)
        const subjectPaths = new Paths64();
        for (let i = 0; i < classified.length; i++) {
            const rec = classified[i];
            const pts = rec.pts;
            const wantPositive = rec.role > 0;
            const isPositive   = rec.area > 0;
            const reverse      = wantPositive !== isPositive;

            const path = new Path64();
            const len  = pts.length;
            for (let k = 0; k < len; k++) {
                const p  = pts[reverse ? (len - 1 - k) : k];
                const ix = Math.round((p.x - cx) * scale);
                const iy = Math.round((p.y - cy) * scale);
                const last = path[path.length - 1];
                if (!last || last.x !== ix || last.y !== iy) {
                    path.push(new Point64(ix, iy));
                }
            }
            if (path.length >= 3) {
                subjectPaths.push(path);
            }
        }

        if (subjectPaths.length === 0) return [];

        // RUN CLIPPER2 UNION (FillRule.Positive)
        const unionOut = new Paths64();
        let clipperOk = false;
        try {
            const clipper = new Clipper64();
            clipper.addSubjectPaths(subjectPaths);
            clipperOk = clipper.execute(ClipType.Union, FillRule.Positive, unionOut);
        } catch (err) {
            console.warn('[SectionCut] Clipper2 union failed; falling back to classified simple loops.', err);
            clipperOk = false;
        }

        // FALLBACK PATH | Safe non-unionized outer/hole pairing if Clipper2 ever failed
        if (!clipperOk) {
            const fallbackOuters = [];
            const fallbackHoles  = [];
            for (let i = 0; i < classified.length; i++) {
                const rec = classified[i];
                if (rec.absArea < minLoopArea) continue;
                const wantPositive = rec.role > 0;
                const isPositive   = rec.area > 0;
                const orientedPts  = (wantPositive !== isPositive) ? rec.pts.slice().reverse() : rec.pts;
                if (wantPositive) {
                    fallbackOuters.push({ pts: orientedPts, area: rec.absArea, holes: [] });
                } else {
                    fallbackHoles.push({ pts: orientedPts, area: -rec.absArea });
                }
            }
            return Na__SectCapOps__BuildOuterWithHoles(fallbackOuters, fallbackHoles);
        }

        // CLEAN OUTPUT RINGS + FILTER SLIVERS + SPLIT OUTERS VS HOLES
        const invScale = 1 / scale;
        const outers   = [];
        const holes    = [];

        for (let i = 0; i < unionOut.length; i++) {
            const intRing = Na__SectCapOps__CleanIntegerRing(unionOut[i]);
            if (intRing.length < 3) continue;

            const pts = new Array(intRing.length);
            let perimeter = 0;
            for (let k = 0; k < intRing.length; k++) {
                const wx = cx + (intRing[k][0] * invScale);
                const wy = cy + (intRing[k][1] * invScale);
                pts[k] = { x: wx, y: wy };
            }
            for (let k = 0, prev = pts.length - 1; k < pts.length; prev = k++) {
                perimeter += Math.hypot(pts[k].x - pts[prev].x, pts[k].y - pts[prev].y);
            }

            const area    = Na__SectCapOps__SignedArea(pts);
            const absArea = Math.abs(area);
            if (absArea < minLoopArea) continue;                                // <-- Discard tiny sliver loops
            if (perimeter > 0 && (absArea / (perimeter * 0.5)) < Na__SectCapOps__HAIRLINE_THICKNESS) {
                continue;                                                       // <-- Discard sub-10-micron hairline slivers
            }

            if (area > 0) {
                outers.push({ pts, area, holes: [] });
            } else {
                holes.push({ pts, area });
            }
        }

        return Na__SectCapOps__BuildOuterWithHoles(outers, holes);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | 2D Cap Polygon Operations API
    // ------------------------------------------------------------
    export {
        Na__SectCapOps__SignedArea,
        Na__SectCapOps__PointInLoopWhere,
        Na__SectCapOps__StrictInteriorPoint,
        Na__SectCapOps__WeldAndCancel,
        Na__SectCapOps__ChainSimpleLoops,
        Na__SectCapOps__ClassifyAndUnionLoops
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
