// =============================================================================
// TRUEVISION3D - VEGETATION - PAINTED PATCH MODEL
// =============================================================================
//
// FILE       : Na__Vegetation__PatchModel__.js
// NAMESPACE  : Na__VegPatch
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The sums behind painted brush areas: chronological paint/erase CSG
//              footprints, smooth surface-draped Marching Squares meshes and borders,
//              legacy stroke area estimation, and deterministic patch repopulation
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "Add a coloured overlay to show brushed areas use a slightly
//   differenty shade of tansparent muted green for each painted area. Add a right click
//   to edit painted patchj allowing for editing of previous painted areas."
// - A PAINTED PATCH IS A CHRONOLOGICAL LIST OF SIGNED DISCS: [xMm, yMm, zMm, radiusMm],
//   positive for paint and negative for erase. Evaluated in order as a 2D signed distance
//   field (min for union, max(-d) for subtraction), overlapping brush strokes merge into
//   one uniform seamless wash with zero double-blended circle seams, and erasing carves
//   clean cutouts that can later be painted back over.
// - MARCHING SQUARES OVER REAL SURFACE SAMPLES drapes the muted green wash and its crisp
//   border onto slopes while clipping cleanly at planter walls and steep faces so no sheet
//   drops vertically down a planter edge or climbs a building wall.
// - LEGACY STROKES (brushed before patches existed) get an estimated footprint from their
//   plants' positions and measured spreads so existing projects show overlays and can be
//   right-clicked to edit without dirtying the record until changed.
// - NO THREE.JS AND NO PAGE, like the rest of 01__Core__Engine, so SDF maths, surface
//   triangulation, hit-testing and regeneration are verified directly in Node.
//
// FRAMES:
// - Marks, bounds and plant positions are integer mm in three.js axes (Y up).
// - BuildPatchSurface converts fill triangles and border segments to world metres once
//   on output, ready for THREE.BufferGeometry and LineSegmentsGeometry.
//
// INTEGRATION:
// - Used by ../20__System__Tools/Na__Vegetation__PatchOverlay__.js,
//   ../20__System__Tools/Na__Vegetation__BushTool__.js and
//   ../10__Ui__Panels/Na__Vegetation__AssetBrowser__.js.
// - @delegate: ./Na__Vegetation__BrushModel__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.2.0 (ValeVision3D v2.99.55)
// - Wall Brush vertical stem-network growth (Na__VegPatch__PopulateWallStemNetwork):
//   grows continuous vertically ascending climbing stems up masonry piers, steers cleanly
//   around recessed windows and doors, branches diagonal/spandrel lateral shoots across
//   the entire painted wall silhouette, and emits Vegetation__Plop__StemsMm bundles so
//   brushed wall vines read as living vertical climbers rather than disconnected blotches.
//
// 15-Dec-2026 - Version 1.1.0 (ValeVision3D v2.99.55)
// - Wall patch support (Vegetation__Patch__Surface === 'Wall'): multi-face wall plane
//   grouping, local (u, v) tangent Marching Squares with perpendicular wall probing so
//   window openings, doors and wall edges clip cleanly, 3D wall hit/overlap/prune tests,
//   and wall-normal-aware Populate. Ground patches remain bit-for-bit unchanged.
//
// 15-Dec-2026 - Version 1.0.0 (ValeVision3D v2.99.46)
// - Initial build: signed-disc CSG SDF, Marching Squares surface draping, legacy stroke
//   footprint estimation, shade indexing, hit-testing and deterministic repopulation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Palette Draws, Falloff, Wall Math and Plop Builder
    // ------------------------------------------------------------
    import {
        Na__VegBrush__DrawItem,
        Na__VegBrush__WALL_SAME_DOT,
        Na__VegBrush__NormalArray,
        Na__VegBrush__IsWallNormal,
        Na__VegBrush__WallBasis,
        Na__VegBrush__WallYawDeg,
        Na__VegBrush__ClampFalloff,
        Na__VegBrush__FalloffWeight,
        Na__VegBrush__MakePlop
    } from './Na__Vegetation__BrushModel__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Sampling, Legacy Estimation and Safety Caps
    // ------------------------------------------------------------
    const Na__VegPatch__DEFAULT_REACH_Y_MM = 1800;                             // <-- Another storey is not part of the same painted bed
    const Na__VegPatch__MIN_CELL_MM        = 90;                               // <-- Never finer than this, even for a 200 mm brush
    const Na__VegPatch__DEFAULT_CELL_MM    = 180;
    const Na__VegPatch__DEFAULT_MAX_CELLS  = 4500;
    const Na__VegPatch__DEFAULT_LIFT_MM    = 18;
    const Na__VegPatch__BORDER_EXTRA_MM    = 4;                                // <-- Border sits slightly above fill so they never fight
    const Na__VegPatch__LEGACY_MIN_R_MM    = 450;
    const Na__VegPatch__LEGACY_MAX_R_MM    = 1400;
    const Na__VegPatch__LEGACY_SPREAD      = 0.65;
    const Na__VegPatch__POPULATE_TRIES     = 14;
    const Na__VegPatch__DEFAULT_MAX_PLANTS = 600;
    const Na__VegPatch__WALL_TOL_DEFAULT   = 180;                              // <-- Default perpendicular tolerance in mm for hugging masonry while skipping window recesses
    const Na__VegPatch__WALL_HIT_PERP_MM   = 360;                              // <-- Maximum perpendicular distance from a wall mark to count as clicking on that patch
    const Na__VegPatch__DEFAULT_SHADES     = [
        { Shade__Name : 'Sage',       Shade__Fill : '#6f8f72', Shade__Border : '#466649' },
        { Shade__Name : 'Moss',       Shade__Fill : '#7b9162', Shade__Border : '#52673c' },
        { Shade__Name : 'Eucalyptus', Shade__Fill : '#5f8c80', Shade__Border : '#3a6459' },
        { Shade__Name : 'Lichen',     Shade__Fill : '#8a9a6e', Shade__Border : '#5e6e44' },
        { Shade__Name : 'Pine',       Shade__Fill : '#587d63', Shade__Border : '#365740' },
        { Shade__Name : 'Willow',     Shade__Fill : '#769884', Shade__Border : '#4b6d5a' },
        { Shade__Name : 'Olive',      Shade__Fill : '#858f5e', Shade__Border : '#5b6438' },
        { Shade__Name : 'Fern',       Shade__Fill : '#628a69', Shade__Border : '#3c6243' }
    ];
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Shades, Bounds and CSG Hit Tests
// -----------------------------------------------------------------------------

    // FUNCTION | A Stable Shade Index from a Patch's Uid Number
    // ------------------------------------------------------------
    // S0001 -> 0, S0002 -> 1, ... so deleting one patch never recolours another.
    // ------------------------------------------------------------
    function Na__VegPatch__ShadeIndex(uid, shadesCount) {
        const count  = Math.max(1, shadesCount || Na__VegPatch__DEFAULT_SHADES.length);
        const match  = String(uid || '').match(/(\d+)$/);
        const number = match ? parseInt(match[1], 10) : 1;
        return ((number - 1) % count + count) % count;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Muted Green Shade Record for a Patch or Uid
    // ------------------------------------------------------------
    function Na__VegPatch__ShadeOf(patchOrUid, overlayConfig) {
        const list = (overlayConfig && Array.isArray(overlayConfig.Vegetation__BrushOverlay__Shades) && overlayConfig.Vegetation__BrushOverlay__Shades.length > 0)
            ? overlayConfig.Vegetation__BrushOverlay__Shades
            : Na__VegPatch__DEFAULT_SHADES;
        let index = 0;
        if (patchOrUid && typeof patchOrUid === 'object') {
            if (Number.isInteger(patchOrUid.Vegetation__Patch__ShadeIndex) && patchOrUid.Vegetation__Patch__ShadeIndex >= 0) {
                index = patchOrUid.Vegetation__Patch__ShadeIndex % list.length;
            } else {
                index = Na__VegPatch__ShadeIndex(patchOrUid.Vegetation__Patch__Uid, list.length);
            }
        } else {
            index = Na__VegPatch__ShadeIndex(patchOrUid, list.length);
        }
        return list[index] || list[0];
    }
    // ------------------------------------------------------------


    // FUNCTION | A Patch's Display Name, Falling Back Cleanly from Its Uid
    // ------------------------------------------------------------
    function Na__VegPatch__DisplayName(patch, uid) {
        if (patch && patch.Vegetation__Patch__Name) return patch.Vegetation__Patch__Name;
        const text = String((patch && patch.Vegetation__Patch__Uid) || uid || '');
        const match = text.match(/(\d+)$/);
        if (match) return 'Patch ' + parseInt(match[1], 10);
        return text || 'Patch';
    }
    // ------------------------------------------------------------


    // FUNCTION | The Bounds of Every Positive Painted Mark, or Null
    // ------------------------------------------------------------
    function Na__VegPatch__MarksBounds(marks) {
        if (!Array.isArray(marks) || marks.length === 0) return null;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
        let minRadius = Infinity;
        let hasPositive = false;
        for (let i = 0; i < marks.length; i++) {
            const mark = marks[i];
            if (!mark || mark.length < 4 || !(mark[3] > 0)) continue;
            hasPositive = true;
            const x = mark[0], y = mark[1], z = mark[2], r = mark[3];
            if (x - r < minX) minX = x - r;
            if (x + r > maxX) maxX = x + r;
            if (y - r < minY) minY = y - r;
            if (y + r > maxY) maxY = y + r;
            if (z - r < minZ) minZ = z - r;
            if (z + r > maxZ) maxZ = z + r;
            if (r < minRadius) minRadius = r;
        }
        if (!hasPositive) return null;
        return { minX, maxX, minY, maxY, minZ, maxZ, minRadius };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Do These Marks Carry Per-Dab Wall Normals?
    // ------------------------------------------------------------
    function Na__VegPatch__AreWallMarks(marks) {
        if (!Array.isArray(marks)) return false;
        for (let i = 0; i < marks.length; i++) {
            if (marks[i] && marks[i].length >= 7) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Chronological Signed Distance to a Patch's Marks in XZ
    // ------------------------------------------------------------
    // Returns { sdf, refY, nearestPosY, bestNormDist }: sdf <= 0 inside the painted area,
    // > 0 outside. Paint marks (+r) take min (union); erase marks (-r) take max(-d).
    // When filterY is a finite number, marks on another storey (> reachYMm away) are skipped.
    // ------------------------------------------------------------
    function Na__VegPatch__MarksSdf(marks, xMm, zMm, filterY, reachYMm) {
        const checkY = Number.isFinite(filterY);
        const maxDY  = reachYMm > 0 ? reachYMm : Na__VegPatch__DEFAULT_REACH_Y_MM;
        let sdf = Infinity;
        let refY = null;
        let nearestPosDist = Infinity;
        let nearestPosY = 0;
        let bestNormDist = 1;
        for (let i = 0; i < marks.length; i++) {
            const mark = marks[i];
            if (!mark || mark.length < 4) continue;
            const mr = mark[3];
            if (!mr) continue;
            if (checkY && Math.abs(filterY - mark[1]) > maxDY) continue;
            const dx = xMm - mark[0];
            const dz = zMm - mark[2];
            const r  = Math.abs(mr);
            const dist = Math.hypot(dx, dz);
            const d  = dist - r;
            if (mr > 0) {
                if (d < nearestPosDist) {
                    nearestPosDist = d;
                    nearestPosY = mark[1];
                }
                const norm = r > 0 ? dist / r : 1;
                if (norm < bestNormDist) bestNormDist = norm;
                if (d < sdf) {
                    sdf  = d;
                    refY = mark[1];
                }
            } else {
                const inv = -d;
                if (inv > sdf) sdf = inv;
            }
        }
        return { sdf, refY, nearestPosY, bestNormDist };
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a 3D Point Inside This Patch's Painted Area?
    // ------------------------------------------------------------
    // Walks backwards: the last covering mark decides IN (+r) or OUT (-r), which is
    // mathematically identical to applying every union and subtraction in order.
    // ------------------------------------------------------------
    function Na__VegPatch__MarksContainPoint(marks, pointMm, reachYMm, isWall) {
        if (!Array.isArray(marks) || marks.length === 0 || !pointMm) return false;
        const wallMode = isWall === true || (isWall === undefined && Na__VegPatch__AreWallMarks(marks));
        const px = pointMm[0], py = pointMm[1], pz = pointMm[2];
        if (wallMode) {
            for (let i = marks.length - 1; i >= 0; i--) {
                const mark = marks[i];
                if (!mark || mark.length < 4 || !mark[3]) continue;
                const r  = Math.abs(mark[3]);
                const dx = px - mark[0], dy = py - mark[1], dz = pz - mark[2];
                if (mark.length >= 7) {
                    const perp = Math.abs(dx * mark[4] + dy * mark[5] + dz * mark[6]);
                    if (perp > Na__VegPatch__WALL_HIT_PERP_MM) continue;
                    const inPlaneSq = Math.max(0, dx * dx + dy * dy + dz * dz - perp * perp);
                    if (inPlaneSq <= r * r) return mark[3] > 0;
                } else if (dx * dx + dy * dy + dz * dz <= r * r) {
                    return mark[3] > 0;
                }
            }
            return false;
        }
        const maxDY = reachYMm > 0 ? reachYMm : Na__VegPatch__DEFAULT_REACH_Y_MM;
        for (let i = marks.length - 1; i >= 0; i--) {
            const mark = marks[i];
            if (!mark || mark.length < 4 || !mark[3]) continue;
            if (Math.abs(py - mark[1]) > maxDY) continue;
            const r  = Math.abs(mark[3]);
            const dx = px - mark[0], dz = pz - mark[2];
            if (dx * dx + dz * dz <= r * r) return mark[3] > 0;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does an Erase Disc Overlap Any Painted Mark of This Patch?
    // ------------------------------------------------------------
    function Na__VegPatch__MarksOverlapDisc(marks, xMm, yMm, zMm, radiusMm, reachYMm, isWall) {
        if (!Array.isArray(marks) || marks.length === 0 || !(radiusMm > 0)) return false;
        const wallMode = isWall === true || (isWall === undefined && Na__VegPatch__AreWallMarks(marks));
        if (wallMode) {
            for (let i = 0; i < marks.length; i++) {
                const mark = marks[i];
                if (!mark || mark.length < 4 || !(mark[3] > 0)) continue;
                const reach = mark[3] + radiusMm;
                const dx = xMm - mark[0], dy = yMm - mark[1], dz = zMm - mark[2];
                if (dx * dx + dy * dy + dz * dz <= reach * reach) return true;
            }
            return false;
        }
        const maxDY = reachYMm > 0 ? reachYMm : Na__VegPatch__DEFAULT_REACH_Y_MM;
        for (let i = 0; i < marks.length; i++) {
            const mark = marks[i];
            if (!mark || mark.length < 4 || !(mark[3] > 0)) continue;
            if (Math.abs(yMm - mark[1]) > maxDY) continue;
            const reach = mark[3] + radiusMm;
            const dx = xMm - mark[0], dz = zMm - mark[2];
            if (dx * dx + dz * dz <= reach * reach) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does Any Part of the Patch Remain Painted After Erasing?
    // ------------------------------------------------------------
    // Quick check before building a full surface: tests each positive mark's centre and
    // eight perimeter samples so a completely erased patch is pruned cleanly.
    // ------------------------------------------------------------
    function Na__VegPatch__HasAnyPaintedArea(marks, reachYMm, isWall) {
        if (!Array.isArray(marks) || marks.length === 0) return false;
        const wallMode = isWall === true || (isWall === undefined && Na__VegPatch__AreWallMarks(marks));
        for (let i = marks.length - 1; i >= 0; i--) {
            const mark = marks[i];
            if (!mark || mark.length < 4 || !(mark[3] > 0)) continue;
            const x = mark[0], y = mark[1], z = mark[2], r = mark[3];
            if (Na__VegPatch__MarksContainPoint(marks, [x, y, z], reachYMm, wallMode)) return true;
            if (wallMode) {
                const basis = Na__VegBrush__WallBasis(mark.length >= 7 ? [mark[4], mark[5], mark[6]] : [0, 0, 1]);
                for (let k = 0; k < 8; k++) {
                    const a  = (k / 8) * Math.PI * 2;
                    const cu = Math.cos(a) * r * 0.72;
                    const cv = Math.sin(a) * r * 0.72;
                    const px = x + basis.ux * cu + basis.vx * cv;
                    const py = y + basis.uy * cu + basis.vy * cv;
                    const pz = z + basis.uz * cu + basis.vz * cv;
                    if (Na__VegPatch__MarksContainPoint(marks, [px, py, pz], reachYMm, true)) return true;
                }
            } else {
                for (let k = 0; k < 8; k++) {
                    const a = (k / 8) * Math.PI * 2;
                    if (Na__VegPatch__MarksContainPoint(marks, [x + Math.cos(a) * r * 0.72, y, z + Math.sin(a) * r * 0.72], reachYMm, false)) {
                        return true;
                    }
                }
            }
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Estimate Soft Painted Marks from Legacy Brushed Plops
    // ------------------------------------------------------------
    // Older projects saved brushed plants with a StrokeUid and no patch record. Each plant
    // gets a soft disc from its measured spread so neighbouring plants merge into one bed.
    // ------------------------------------------------------------
    function Na__VegPatch__EstimateMarksFromPlops(plops, sizeOf) {
        if (!Array.isArray(plops) || plops.length === 0) return [];
        const marks = [];
        for (let i = 0; i < plops.length; i++) {
            const plop = plops[i];
            const pos  = plop && plop.Vegetation__Plop__PositionMm;
            if (!pos || pos.length < 3) continue;
            const size   = sizeOf ? sizeOf(plop) : (plop.Vegetation__Plop__SizeMm || [900, 900, 900]);
            const wn     = plop.Vegetation__Plop__WallNormal;
            const spread = wn ? Math.max(size[0] || 900, size[2] || 900) : Math.max(size[0] || 900, size[1] || 900);
            const radius = Math.round(Math.max(Na__VegPatch__LEGACY_MIN_R_MM, Math.min(Na__VegPatch__LEGACY_MAX_R_MM, spread * Na__VegPatch__LEGACY_SPREAD)));
            if (Array.isArray(wn) && wn.length >= 3) {
                marks.push([Math.round(pos[0]), Math.round(pos[1]), Math.round(pos[2]), radius, wn[0], wn[1], wn[2]]);
            } else {
                marks.push([Math.round(pos[0]), Math.round(pos[1]), Math.round(pos[2]), radius]);
            }
        }
        return marks;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Compact Content Key for Caching Built Patch Surfaces
    // ------------------------------------------------------------
    function Na__VegPatch__SurfaceSignature(patch) {
        if (!patch) return '';
        if (patch.Vegetation__Patch__Surface === 'Wall') {
            return JSON.stringify([
                'Wall',
                patch.Vegetation__Patch__Marks || [],
                patch.Vegetation__Patch__WallNormal || null,
                patch.Vegetation__Patch__SameWallPlaneOnly !== false,
                patch.Vegetation__Patch__WallPlaneToleranceMm || Na__VegPatch__WALL_TOL_DEFAULT
            ]);
        }
        return JSON.stringify([
            patch.Vegetation__Patch__Marks || [],
            patch.Vegetation__Patch__MaxSlopeDeg,
            patch.Vegetation__Patch__SameHeightOnly === true,
            patch.Vegetation__Patch__SameHeightMm
        ]);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Smooth Surface-Draped Patch Mesh (Marching Squares)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Interpolate a Zero-Crossing Along One Marching Squares Edge
    // ------------------------------------------------------------
    function Na__VegPatch__CrossPoint(a, b, sa, sb, liftMm) {
        let t = 0.5;
        let yMm = 0;
        if (a.valid && b.valid) {
            const denom = sa - sb;
            t = Math.abs(denom) > 1e-6 ? Math.max(0, Math.min(1, sa / denom)) : 0.5;
            yMm = a.yMm + (b.yMm - a.yMm) * t;
        } else if (a.valid) {
            t = b.rawSdf <= 0 ? 0.5 : Math.max(0.05, Math.min(0.95, sa / (sa - sb)));
            yMm = a.yMm;
        } else {
            t = a.rawSdf <= 0 ? 0.5 : Math.max(0.05, Math.min(0.95, sa / (sa - sb)));
            yMm = b.yMm;
        }
        return [
            a.xMm + (b.xMm - a.xMm) * t,
            yMm + liftMm,
            a.zMm + (b.zMm - a.zMm) * t
        ];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Unsigned XZ Area of a Small Simple Polygon, in Sq Mm
    // ------------------------------------------------------------
    function Na__VegPatch__PolyAreaMm2(poly) {
        let sum = 0;
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i];
            const b = poly[(i + 1) % poly.length];
            sum += a[0] * b[2] - b[0] * a[2];
        }
        return Math.abs(sum) * 0.5;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Group Wall Marks into Coplanar Wall Faces
    // ------------------------------------------------------------
    // On a flat facade this produces 1 group; when corner-wrapping around a 90 deg return
    // it produces one group per wall face so each face clips cleanly at corners and windows.
    // ------------------------------------------------------------
    function Na__VegPatch__GroupWallMarks(marks, defaultNormal, toleranceMm) {
        const fallbackN = Na__VegBrush__NormalArray(defaultNormal) || [0, 0, 1];
        const planeBand = Math.max(toleranceMm * 2.5, 450);
        const groups    = [];
        const ownerOf   = new Int32Array(marks.length).fill(-1);

        for (let i = 0; i < marks.length; i++) {
            const mark = marks[i];
            if (!mark || mark.length < 4 || !(mark[3] > 0)) continue;
            const mn = (mark.length >= 7 ? Na__VegBrush__NormalArray([mark[4], mark[5], mark[6]]) : null) || fallbackN;
            let picked = -1;
            for (let g = 0; g < groups.length; g++) {
                const grp = groups[g];
                const dot = mn[0] * grp.normal[0] + mn[1] * grp.normal[1] + mn[2] * grp.normal[2];
                if (dot < Na__VegBrush__WALL_SAME_DOT) continue;
                const dW = Math.abs(
                    (mark[0] - grp.origin[0]) * grp.normal[0]
                    + (mark[1] - grp.origin[1]) * grp.normal[1]
                    + (mark[2] - grp.origin[2]) * grp.normal[2]
                );
                if (dW <= planeBand) {
                    picked = g;
                    break;
                }
            }
            if (picked < 0) {
                picked = groups.length;
                groups.push({
                    origin : [mark[0], mark[1], mark[2]],
                    normal : mn,
                    basis  : Na__VegBrush__WallBasis(mn),
                    marks  : []
                });
            }
            ownerOf[i] = picked;
        }

        // POPULATE EACH GROUP IN CHRONOLOGICAL ORDER (OWN PAINT MARKS + NEARBY ERASE MARKS)
        for (let g = 0; g < groups.length; g++) {
            const grp = groups[g];
            const o   = grp.origin;
            const b   = grp.basis;
            for (let i = 0; i < marks.length; i++) {
                const mark = marks[i];
                if (!mark || mark.length < 4 || !mark[3]) continue;
                const mr = mark[3];
                const dx = mark[0] - o[0], dy = mark[1] - o[1], dz = mark[2] - o[2];
                const mw = dx * b.nx + dy * b.ny + dz * b.nz;
                if (mr > 0) {
                    if (ownerOf[i] !== g) continue;
                } else {
                    if (Math.abs(mw) > Math.abs(mr) + Math.max(toleranceMm, 320)) continue;
                }
                const mu = dx * b.ux + dy * b.uy + dz * b.uz;
                const mv = dx * b.vx + dy * b.vy + dz * b.vz;
                grp.marks.push({ u : mu, v : mv, w : mw, r : mr });
            }
        }
        return groups;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Chronological Signed Distance in Local Wall-Plane (u, v)
    // ------------------------------------------------------------
    function Na__VegPatch__WallMarksSdf(localMarks, uMm, vMm) {
        let sdf = Infinity;
        let refW = null;
        let nearestPosDist = Infinity;
        let nearestPosW = 0;
        let bestNormDist = 1;
        for (let i = 0; i < localMarks.length; i++) {
            const m  = localMarks[i];
            const mr = m.r;
            const r  = Math.abs(mr);
            const dist = Math.hypot(uMm - m.u, vMm - m.v);
            const d  = dist - r;
            if (mr > 0) {
                if (d < nearestPosDist) {
                    nearestPosDist = d;
                    nearestPosW = m.w;
                }
                const norm = r > 0 ? dist / r : 1;
                if (norm < bestNormDist) bestNormDist = norm;
                if (d < sdf) {
                    sdf  = d;
                    refW = m.w;
                }
            } else {
                const inv = -d;
                if (inv > sdf) sdf = inv;
            }
        }
        return { sdf, refW, nearestPosW, bestNormDist };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Interpolate a Zero-Crossing on a Wall-Plane Marching Squares Edge
    // ------------------------------------------------------------
    function Na__VegPatch__WallCrossPoint(a, b, sa, sb, origin, basis, liftMm) {
        let t = 0.5;
        let wMm = 0;
        if (a.valid && b.valid) {
            const denom = sa - sb;
            t = Math.abs(denom) > 1e-6 ? Math.max(0, Math.min(1, sa / denom)) : 0.5;
            wMm = a.wMm + (b.wMm - a.wMm) * t;
        } else if (a.valid) {
            t = b.rawSdf <= 0 ? 0.5 : Math.max(0.05, Math.min(0.95, sa / (sa - sb)));
            wMm = a.wMm;
        } else {
            t = a.rawSdf <= 0 ? 0.5 : Math.max(0.05, Math.min(0.95, sa / (sa - sb)));
            wMm = b.wMm;
        }
        const uMm = a.uMm + (b.uMm - a.uMm) * t;
        const vMm = a.vMm + (b.vMm - a.vMm) * t;
        const wn  = wMm + liftMm;
        return {
            u : uMm,
            v : vMm,
            p : [
                origin[0] + basis.ux * uMm + basis.vx * vMm + basis.nx * wn,
                origin[1] + basis.uy * uMm + basis.vy * vMm + basis.ny * wn,
                origin[2] + basis.uz * uMm + basis.vz * vMm + basis.nz * wn
            ]
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Unsigned Area of a Small 2D Polygon in Wall (u, v) Space, Sq Mm
    // ------------------------------------------------------------
    function Na__VegPatch__WallPolyAreaMm2(poly) {
        let sum = 0;
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i];
            const b = poly[(i + 1) % poly.length];
            sum += a.u * b.v - b.u * a.v;
        }
        return Math.abs(sum) * 0.5;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Smooth Wall-Draped Patch Mesh (Clips Windows, Doors & Corners)
    // ------------------------------------------------------------
    // sampleWallSurface(xMm, yMm, zMm, nx, ny, nz) -> { pointMm: [x,y,z], normal: [nx,ny,nz], signedOffsetMm } | null
    // ------------------------------------------------------------
    function Na__VegPatch__BuildWallPatchSurface(marks, options, sampleWallSurface) {
        const cfg          = options || {};
        const baseCellMm   = Math.max(Na__VegPatch__MIN_CELL_MM, cfg.gridCellMm || Na__VegPatch__DEFAULT_CELL_MM);
        const maxCells     = Math.max(100, cfg.maxCells || Na__VegPatch__DEFAULT_MAX_CELLS);
        const liftMm       = Number.isFinite(cfg.surfaceLiftMm) ? cfg.surfaceLiftMm : Na__VegPatch__DEFAULT_LIFT_MM;
        const borderExtra  = Na__VegPatch__BORDER_EXTRA_MM;
        const toleranceMm  = cfg.wallPlaneToleranceMm > 0 ? cfg.wallPlaneToleranceMm : Na__VegPatch__WALL_TOL_DEFAULT;
        const groups       = Na__VegPatch__GroupWallMarks(marks, cfg.wallNormal, toleranceMm);

        const fillCoords   = [];
        const borderCoords = [];
        const cells        = [];
        let totalAreaMm2   = 0;
        let usedCellMm     = baseCellMm;

        const maxCellsPerGroup = Math.max(100, Math.floor(maxCells / Math.max(1, groups.length)));

        for (let g = 0; g < groups.length; g++) {
            const grp = groups[g];
            const o   = grp.origin;
            const b   = grp.basis;
            const localMarks = grp.marks;

            let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity, minR = Infinity;
            let hasPos = false;
            for (let i = 0; i < localMarks.length; i++) {
                const m = localMarks[i];
                if (!(m.r > 0)) continue;
                hasPos = true;
                if (m.u - m.r < minU) minU = m.u - m.r;
                if (m.u + m.r > maxU) maxU = m.u + m.r;
                if (m.v - m.r < minV) minV = m.v - m.r;
                if (m.v + m.r > maxV) maxV = m.v + m.r;
                if (m.r < minR) minR = m.r;
            }
            if (!hasPos) continue;

            let cellMm = Math.max(Na__VegPatch__MIN_CELL_MM, Math.min(baseCellMm, Math.round(minR / 3)));
            const spanU = maxU - minU;
            const spanV = maxV - minV;
            const estCells = Math.ceil((spanU + cellMm * 2) / cellMm) * Math.ceil((spanV + cellMm * 2) / cellMm);
            if (estCells > maxCellsPerGroup) {
                cellMm = Math.ceil(cellMm * Math.sqrt(estCells / maxCellsPerGroup));
            }
            usedCellMm = cellMm;

            const originU = Math.floor((minU - cellMm) / cellMm) * cellMm;
            const originV = Math.floor((minV - cellMm) / cellMm) * cellMm;
            const cols    = Math.max(1, Math.ceil((maxU + cellMm - originU) / cellMm));
            const rows    = Math.max(1, Math.ceil((maxV + cellMm - originV) / cellMm));
            const stride  = cols + 1;
            const verts   = new Array(stride * (rows + 1));
            const bandMm  = cellMm * 1.5;

            for (let iv = 0; iv <= rows; iv++) {
                const vv = originV + iv * cellMm;
                for (let iu = 0; iu <= cols; iu++) {
                    const uu    = originU + iu * cellMm;
                    const evald = Na__VegPatch__WallMarksSdf(localMarks, uu, vv);
                    if (evald.sdf > bandMm) {
                        verts[iv * stride + iu] = { uMm : uu, vMm : vv, wMm : 0, rawSdf : evald.sdf, effSdf : evald.sdf, valid : false };
                        continue;
                    }
                    const checkW = evald.refW !== null ? evald.refW : evald.nearestPosW;
                    const px = o[0] + b.ux * uu + b.vx * vv + b.nx * checkW;
                    const py = o[1] + b.uy * uu + b.vy * vv + b.ny * checkW;
                    const pz = o[2] + b.uz * uu + b.vz * vv + b.nz * checkW;
                    const hit = sampleWallSurface
                        ? sampleWallSurface(px, py, pz, b.nx, b.ny, b.nz)
                        : { pointMm : [px, py, pz], normal : grp.normal, signedOffsetMm : 0 };

                    let valid = false;
                    let wMm   = checkW;
                    if (hit && hit.pointMm && hit.normal && Na__VegBrush__IsWallNormal(hit.normal)) {
                        const hn  = Na__VegBrush__NormalArray(hit.normal);
                        const dot = hn ? (hn[0] * b.nx + hn[1] * b.ny + hn[2] * b.nz) : 0;
                        if (dot >= Na__VegBrush__WALL_SAME_DOT && Math.abs(hit.signedOffsetMm || 0) <= toleranceMm) {
                            valid = true;
                            wMm = (hit.pointMm[0] - o[0]) * b.nx
                                + (hit.pointMm[1] - o[1]) * b.ny
                                + (hit.pointMm[2] - o[2]) * b.nz;
                        }
                    }
                    const effSdf = valid ? evald.sdf : Math.max(cellMm * 0.35, evald.sdf);
                    verts[iv * stride + iu] = { uMm : uu, vMm : vv, wMm, rawSdf : evald.sdf, effSdf, valid };
                }
            }

            const cliffLimitMm = Math.max(toleranceMm, cellMm * 1.6);
            const cellAreaMm2  = cellMm * cellMm;
            const vertPt = (c) => {
                const wn = c.wMm + liftMm;
                return {
                    u : c.uMm,
                    v : c.vMm,
                    p : [
                        o[0] + b.ux * c.uMm + b.vx * c.vMm + b.nx * wn,
                        o[1] + b.uy * c.uMm + b.vy * c.vMm + b.ny * wn,
                        o[2] + b.uz * c.uMm + b.vz * c.vMm + b.nz * wn
                    ]
                };
            };
            const pushTri = (a, c, d) => {
                fillCoords.push(
                    a.p[0] / 1000, a.p[1] / 1000, a.p[2] / 1000,
                    c.p[0] / 1000, c.p[1] / 1000, c.p[2] / 1000,
                    d.p[0] / 1000, d.p[1] / 1000, d.p[2] / 1000
                );
            };
            const pushBorder = (a, c) => {
                borderCoords.push(
                    (a.p[0] + b.nx * borderExtra) / 1000,
                    (a.p[1] + b.ny * borderExtra) / 1000,
                    (a.p[2] + b.nz * borderExtra) / 1000,
                    (c.p[0] + b.nx * borderExtra) / 1000,
                    (c.p[1] + b.ny * borderExtra) / 1000,
                    (c.p[2] + b.nz * borderExtra) / 1000
                );
            };
            const fanPoly = (poly) => {
                for (let k = 1; k + 1 < poly.length; k++) pushTri(poly[0], poly[k], poly[k + 1]);
            };

            // MARCHING SQUARES PER WALL CELL (CCW LOOKING AT WALL FROM OUTSIDE: c0=(iu,iv), c1=(iu+1,iv), c2=(iu+1,iv+1), c3=(iu,iv+1))
            for (let iv = 0; iv < rows; iv++) {
                for (let iu = 0; iu < cols; iu++) {
                    const c0 = verts[iv * stride + iu];
                    const c1 = verts[iv * stride + (iu + 1)];
                    const c2 = verts[(iv + 1) * stride + (iu + 1)];
                    const c3 = verts[(iv + 1) * stride + iu];
                    const s0 = c0.effSdf, s1 = c1.effSdf, s2 = c2.effSdf, s3 = c3.effSdf;
                    const mask = (s0 <= 0 ? 1 : 0) | (s1 <= 0 ? 2 : 0) | (s2 <= 0 ? 4 : 0) | (s3 <= 0 ? 8 : 0);
                    if (mask === 0) continue;

                    const corners = [c0, c1, c2, c3];
                    const vals    = [s0, s1, s2, s3];
                    let minW = Infinity, maxW = -Infinity, sumW = 0, validCount = 0;
                    for (let k = 0; k < 4; k++) {
                        if (corners[k].valid && vals[k] <= 0) {
                            if (corners[k].wMm < minW) minW = corners[k].wMm;
                            if (corners[k].wMm > maxW) maxW = corners[k].wMm;
                            sumW += corners[k].wMm;
                            validCount++;
                        }
                    }
                    if (validCount === 0 || (maxW - minW) > cliffLimitMm) continue;

                    let cellPaintedMm2 = 0;
                    if (mask === 15) {
                        const p0 = vertPt(c0), p1 = vertPt(c1), p2 = vertPt(c2), p3 = vertPt(c3);
                        pushTri(p0, p1, p2);
                        pushTri(p0, p2, p3);
                        cellPaintedMm2 = cellAreaMm2;
                    } else if (mask === 5 || mask === 10) {
                        const sc  = (s0 + s1 + s2 + s3) * 0.25;
                        const e01 = Na__VegPatch__WallCrossPoint(c0, c1, s0, s1, o, b, liftMm);
                        const e12 = Na__VegPatch__WallCrossPoint(c1, c2, s1, s2, o, b, liftMm);
                        const e23 = Na__VegPatch__WallCrossPoint(c2, c3, s2, s3, o, b, liftMm);
                        const e30 = Na__VegPatch__WallCrossPoint(c3, c0, s3, s0, o, b, liftMm);
                        if (mask === 5) {
                            const p0 = vertPt(c0), p2 = vertPt(c2);
                            if (sc <= 0) {
                                const poly = [p0, e01, e12, p2, e23, e30];
                                fanPoly(poly);
                                pushBorder(e01, e12);
                                pushBorder(e23, e30);
                                cellPaintedMm2 = Na__VegPatch__WallPolyAreaMm2(poly);
                            } else {
                                const tA = [p0, e01, e30], tB = [p2, e23, e12];
                                fanPoly(tA); fanPoly(tB);
                                pushBorder(e01, e30); pushBorder(e23, e12);
                                cellPaintedMm2 = Na__VegPatch__WallPolyAreaMm2(tA) + Na__VegPatch__WallPolyAreaMm2(tB);
                            }
                        } else {
                            const p1 = vertPt(c1), p3 = vertPt(c3);
                            if (sc <= 0) {
                                const poly = [e01, p1, e12, e23, p3, e30];
                                fanPoly(poly);
                                pushBorder(e12, e23);
                                pushBorder(e30, e01);
                                cellPaintedMm2 = Na__VegPatch__WallPolyAreaMm2(poly);
                            } else {
                                const tA = [p1, e12, e01], tB = [p3, e30, e23];
                                fanPoly(tA); fanPoly(tB);
                                pushBorder(e12, e01); pushBorder(e30, e23);
                                cellPaintedMm2 = Na__VegPatch__WallPolyAreaMm2(tA) + Na__VegPatch__WallPolyAreaMm2(tB);
                            }
                        }
                    } else {
                        const poly = [];
                        let exitPt = null, enterPt = null;
                        for (let k = 0; k < 4; k++) {
                            const next = (k + 1) & 3;
                            const a = corners[k], c = corners[next];
                            const sa = vals[k], sc = vals[next];
                            const inA = sa <= 0, inC = sc <= 0;
                            if (inA) poly.push(vertPt(a));
                            if (inA !== inC) {
                                const pt = Na__VegPatch__WallCrossPoint(a, c, sa, sc, o, b, liftMm);
                                poly.push(pt);
                                if (inA) exitPt = pt; else enterPt = pt;
                            }
                        }
                        if (poly.length >= 3) {
                            fanPoly(poly);
                            cellPaintedMm2 = Na__VegPatch__WallPolyAreaMm2(poly);
                        }
                        if (exitPt && enterPt) pushBorder(exitPt, enterPt);
                    }

                    if (cellPaintedMm2 > 0) {
                        totalAreaMm2 += cellPaintedMm2;
                        cells.push({
                            isWall     : true,
                            uMm        : c0.uMm,
                            vMm        : c0.vMm,
                            wMm        : sumW / validCount,
                            cellMm     : cellMm,
                            weight     : cellPaintedMm2 / cellAreaMm2,
                            origin     : o,
                            basis      : b,
                            normal     : grp.normal,
                            localMarks : localMarks
                        });
                    }
                }
            }
        }

        return {
            fillPositionsM   : new Float32Array(fillCoords),
            borderPositionsM : new Float32Array(borderCoords),
            cells,
            areaM2           : totalAreaMm2 / 1000000,
            cellMm           : usedCellMm,
            surface          : 'Wall'
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Smooth Surface-Draped Mesh and Plantable Area for One Patch
    // ------------------------------------------------------------
    // sampleSurface(xMm, refYMm, zMm) -> { yMm, normalY } | null (ground), or
    // sampleSurface(xMm, yMm, zMm, nx, ny, nz) -> { pointMm, normal, signedOffsetMm } | null (wall).
    // Returns { fillPositionsM, borderPositionsM, cells, areaM2, cellMm }.
    // All positions are world metres, ready for THREE.BufferGeometry and LineSegmentsGeometry.
    // ------------------------------------------------------------
    function Na__VegPatch__BuildPatchSurface(marks, options, sampleSurface) {
        if (options && options.surface === 'Wall') {
            return Na__VegPatch__BuildWallPatchSurface(marks, options, sampleSurface);
        }
        const empty = {
            fillPositionsM   : new Float32Array(0),
            borderPositionsM : new Float32Array(0),
            cells            : [],
            areaM2           : 0,
            cellMm           : Na__VegPatch__DEFAULT_CELL_MM
        };
        const bounds = Na__VegPatch__MarksBounds(marks);
        if (!bounds) return empty;

        const cfg            = options || {};
        const baseCellMm     = Math.max(Na__VegPatch__MIN_CELL_MM, cfg.gridCellMm || Na__VegPatch__DEFAULT_CELL_MM);
        const maxCells       = Math.max(100, cfg.maxCells || Na__VegPatch__DEFAULT_MAX_CELLS);
        const liftMm         = Number.isFinite(cfg.surfaceLiftMm) ? cfg.surfaceLiftMm : Na__VegPatch__DEFAULT_LIFT_MM;
        const borderLiftMm   = liftMm + Na__VegPatch__BORDER_EXTRA_MM;
        const cosMaxSlope    = Math.cos(((Number.isFinite(cfg.maxSlopeDeg) ? cfg.maxSlopeDeg : 35) * Math.PI) / 180);
        const sameHeightOnly = cfg.sameHeightOnly === true;
        const sameHeightMm   = cfg.sameHeightMm > 0 ? cfg.sameHeightMm : 200;
        const reachYMm       = cfg.reachYMm > 0 ? cfg.reachYMm : Na__VegPatch__DEFAULT_REACH_Y_MM;

        let cellMm = Math.max(Na__VegPatch__MIN_CELL_MM, Math.min(baseCellMm, Math.round(bounds.minRadius / 3)));
        const spanX = bounds.maxX - bounds.minX;
        const spanZ = bounds.maxZ - bounds.minZ;
        const estCells = Math.ceil((spanX + cellMm * 2) / cellMm) * Math.ceil((spanZ + cellMm * 2) / cellMm);
        if (estCells > maxCells) {
            cellMm = Math.ceil(cellMm * Math.sqrt(estCells / maxCells));
        }

        const originX = Math.floor((bounds.minX - cellMm) / cellMm) * cellMm;
        const originZ = Math.floor((bounds.minZ - cellMm) / cellMm) * cellMm;
        const cols    = Math.max(1, Math.ceil((bounds.maxX + cellMm - originX) / cellMm));
        const rows    = Math.max(1, Math.ceil((bounds.maxZ + cellMm - originZ) / cellMm));
        const stride  = cols + 1;
        const verts   = new Array(stride * (rows + 1));
        const bandMm  = cellMm * 1.5;

        // EVALUATE SDF AND SURFACE HEIGHT AT EACH NEARBY GRID VERTEX
        for (let iz = 0; iz <= rows; iz++) {
            const vz = originZ + iz * cellMm;
            for (let ix = 0; ix <= cols; ix++) {
                const vx    = originX + ix * cellMm;
                const evald = Na__VegPatch__MarksSdf(marks, vx, vz);
                if (evald.sdf > bandMm) {
                    verts[iz * stride + ix] = { xMm : vx, zMm : vz, yMm : 0, rawSdf : evald.sdf, effSdf : evald.sdf, valid : false, refY : evald.nearestPosY };
                    continue;
                }
                const checkY = evald.refY !== null ? evald.refY : evald.nearestPosY;
                const hit = sampleSurface ? sampleSurface(vx, checkY, vz) : { yMm : checkY, normalY : 1 };
                let valid = false;
                let yMm   = checkY;
                if (hit && Number.isFinite(hit.yMm) && hit.normalY >= cosMaxSlope) {
                    const dy = Math.abs(hit.yMm - checkY);
                    if (sameHeightOnly ? dy <= sameHeightMm : dy <= reachYMm) {
                        valid = true;
                        yMm = hit.yMm;
                    }
                }
                const effSdf = valid ? evald.sdf : Math.max(cellMm * 0.35, evald.sdf);
                verts[iz * stride + ix] = { xMm : vx, zMm : vz, yMm, rawSdf : evald.sdf, effSdf, valid, refY : checkY };
            }
        }

        const fillCoords   = [];
        const borderCoords = [];
        const cells        = [];
        const cliffLimitMm = Math.max(sameHeightMm, cellMm * 1.8);
        const cellAreaMm2  = cellMm * cellMm;
        let totalAreaMm2   = 0;

        const pushTri = (p0, p1, p2) => {
            fillCoords.push(
                p0[0] / 1000, p0[1] / 1000, p0[2] / 1000,
                p1[0] / 1000, p1[1] / 1000, p1[2] / 1000,
                p2[0] / 1000, p2[1] / 1000, p2[2] / 1000
            );
        };
        const pushBorder = (a, b) => {
            borderCoords.push(
                a[0] / 1000, (a[1] - liftMm + borderLiftMm) / 1000, a[2] / 1000,
                b[0] / 1000, (b[1] - liftMm + borderLiftMm) / 1000, b[2] / 1000
            );
        };
        const fanPoly = (poly) => {
            for (let k = 1; k + 1 < poly.length; k++) pushTri(poly[0], poly[k], poly[k + 1]);
        };

        // MARCHING SQUARES PER CELL (CCW FROM ABOVE: c0=(ix,iz), c1=(ix,iz+1), c2=(ix+1,iz+1), c3=(ix+1,iz))
        for (let iz = 0; iz < rows; iz++) {
            for (let ix = 0; ix < cols; ix++) {
                const c0 = verts[iz * stride + ix];
                const c1 = verts[(iz + 1) * stride + ix];
                const c2 = verts[(iz + 1) * stride + (ix + 1)];
                const c3 = verts[iz * stride + (ix + 1)];
                const s0 = c0.effSdf, s1 = c1.effSdf, s2 = c2.effSdf, s3 = c3.effSdf;
                const mask = (s0 <= 0 ? 1 : 0) | (s1 <= 0 ? 2 : 0) | (s2 <= 0 ? 4 : 0) | (s3 <= 0 ? 8 : 0);
                if (mask === 0) continue;

                // SKIP VERTICAL CLIFF CELLS SO NO TRIANGLE BRIDGES A RETAINING WALL
                const corners = [c0, c1, c2, c3];
                const vals    = [s0, s1, s2, s3];
                let minY = Infinity, maxY = -Infinity, sumY = 0, validCount = 0;
                for (let k = 0; k < 4; k++) {
                    if (corners[k].valid && vals[k] <= 0) {
                        if (corners[k].yMm < minY) minY = corners[k].yMm;
                        if (corners[k].yMm > maxY) maxY = corners[k].yMm;
                        sumY += corners[k].yMm;
                        validCount++;
                    }
                }
                if (validCount === 0 || (maxY - minY) > cliffLimitMm) continue;

                let cellPaintedMm2 = 0;
                if (mask === 15) {
                    const p0 = [c0.xMm, c0.yMm + liftMm, c0.zMm];
                    const p1 = [c1.xMm, c1.yMm + liftMm, c1.zMm];
                    const p2 = [c2.xMm, c2.yMm + liftMm, c2.zMm];
                    const p3 = [c3.xMm, c3.yMm + liftMm, c3.zMm];
                    pushTri(p0, p1, p2);
                    pushTri(p0, p2, p3);
                    cellPaintedMm2 = cellAreaMm2;
                } else if (mask === 5 || mask === 10) {
                    const sc  = (s0 + s1 + s2 + s3) * 0.25;
                    const e01 = Na__VegPatch__CrossPoint(c0, c1, s0, s1, liftMm);
                    const e12 = Na__VegPatch__CrossPoint(c1, c2, s1, s2, liftMm);
                    const e23 = Na__VegPatch__CrossPoint(c2, c3, s2, s3, liftMm);
                    const e30 = Na__VegPatch__CrossPoint(c3, c0, s3, s0, liftMm);
                    if (mask === 5) {
                        const p0 = [c0.xMm, c0.yMm + liftMm, c0.zMm];
                        const p2 = [c2.xMm, c2.yMm + liftMm, c2.zMm];
                        if (sc <= 0) {
                            const poly = [p0, e01, e12, p2, e23, e30];
                            fanPoly(poly);
                            pushBorder(e01, e12);
                            pushBorder(e23, e30);
                            cellPaintedMm2 = Na__VegPatch__PolyAreaMm2(poly);
                        } else {
                            const tA = [p0, e01, e30];
                            const tB = [p2, e23, e12];
                            fanPoly(tA);
                            fanPoly(tB);
                            pushBorder(e01, e30);
                            pushBorder(e23, e12);
                            cellPaintedMm2 = Na__VegPatch__PolyAreaMm2(tA) + Na__VegPatch__PolyAreaMm2(tB);
                        }
                    } else {
                        const p1 = [c1.xMm, c1.yMm + liftMm, c1.zMm];
                        const p3 = [c3.xMm, c3.yMm + liftMm, c3.zMm];
                        if (sc <= 0) {
                            const poly = [e01, p1, e12, e23, p3, e30];
                            fanPoly(poly);
                            pushBorder(e12, e23);
                            pushBorder(e30, e01);
                            cellPaintedMm2 = Na__VegPatch__PolyAreaMm2(poly);
                        } else {
                            const tA = [p1, e12, e01];
                            const tB = [p3, e30, e23];
                            fanPoly(tA);
                            fanPoly(tB);
                            pushBorder(e12, e01);
                            pushBorder(e30, e23);
                            cellPaintedMm2 = Na__VegPatch__PolyAreaMm2(tA) + Na__VegPatch__PolyAreaMm2(tB);
                        }
                    }
                } else {
                    const poly = [];
                    let exitPt = null, enterPt = null;
                    for (let k = 0; k < 4; k++) {
                        const next = (k + 1) & 3;
                        const a = corners[k], b = corners[next];
                        const sa = vals[k], sb = vals[next];
                        const inA = sa <= 0, inB = sb <= 0;
                        if (inA) poly.push([a.xMm, a.yMm + liftMm, a.zMm]);
                        if (inA !== inB) {
                            const pt = Na__VegPatch__CrossPoint(a, b, sa, sb, liftMm);
                            poly.push(pt);
                            if (inA) exitPt = pt; else enterPt = pt;
                        }
                    }
                    if (poly.length >= 3) {
                        fanPoly(poly);
                        cellPaintedMm2 = Na__VegPatch__PolyAreaMm2(poly);
                    }
                    if (exitPt && enterPt) pushBorder(exitPt, enterPt);
                }

                if (cellPaintedMm2 > 0) {
                    totalAreaMm2 += cellPaintedMm2;
                    cells.push({
                        xMm    : c0.xMm,
                        zMm    : c0.zMm,
                        yMm    : sumY / validCount,
                        cellMm : cellMm,
                        weight : cellPaintedMm2 / cellAreaMm2
                    });
                }
            }
        }

        return {
            fillPositionsM   : new Float32Array(fillCoords),
            borderPositionsM : new Float32Array(borderCoords),
            cells,
            areaM2           : totalAreaMm2 / 1000000,
            cellMm
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Patch Records and Live Regeneration
// -----------------------------------------------------------------------------

    // FUNCTION | Build a New Patch Record from the Current Brush Settings
    // ------------------------------------------------------------
    function Na__VegPatch__CreateRecord(uid, brush, seed, shadesCount, marks, wallOptions) {
        const match  = String(uid || '').match(/(\d+)$/);
        const number = match ? parseInt(match[1], 10) : 1;
        const record = {
            Vegetation__Patch__Uid                   : uid,
            Vegetation__Patch__Name                  : 'Patch ' + number,
            Vegetation__Patch__ShadeIndex            : Na__VegPatch__ShadeIndex(uid, shadesCount),
            Vegetation__Patch__Seed                  : seed,
            Vegetation__Patch__PaletteUid            : brush.Vegetation__Brush__PaletteUid || '',
            Vegetation__Patch__PlantScale            : brush.Vegetation__Brush__PlantScale > 0 ? brush.Vegetation__Brush__PlantScale : 1,
            Vegetation__Patch__DensityPerSquareM     : brush.Vegetation__Brush__DensityPerSquareM,
            Vegetation__Patch__MinSpacingMm          : brush.Vegetation__Brush__MinSpacingMm,
            Vegetation__Patch__FalloffPercent        : Na__VegBrush__ClampFalloff(brush.Vegetation__Brush__FalloffPercent),
            Vegetation__Patch__RotationVariationDeg  : brush.Vegetation__Brush__RotationVariationDeg,
            Vegetation__Patch__ScaleVariationPercent : brush.Vegetation__Brush__ScaleVariationPercent,
            Vegetation__Patch__MaxSlopeDeg           : brush.Vegetation__Brush__MaxSlopeDeg,
            Vegetation__Patch__SameHeightOnly        : brush.Vegetation__Brush__SameHeightOnly === true,
            Vegetation__Patch__SameHeightMm          : brush.Vegetation__Brush__SameHeightMm > 0 ? brush.Vegetation__Brush__SameHeightMm : 200,
            Vegetation__Patch__Marks                 : Array.isArray(marks) ? marks.map((m) => m.slice()) : []
        };
        if (wallOptions && wallOptions.surface === 'Wall') {
            record.Vegetation__Patch__Surface              = 'Wall';
            record.Vegetation__Patch__WallNormal           = Na__VegBrush__NormalArray(wallOptions.wallNormal) || [0, 0, 1];
            record.Vegetation__Patch__SameWallPlaneOnly    = brush.Vegetation__Brush__SameWallPlaneOnly !== false;
            record.Vegetation__Patch__WallPlaneToleranceMm = brush.Vegetation__Brush__WallPlaneToleranceMm > 0
                ? brush.Vegetation__Brush__WallPlaneToleranceMm
                : Na__VegPatch__WALL_TOL_DEFAULT;
        }
        return record;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Patch Record's Rules in the Shape MakePlop Expects
    // ------------------------------------------------------------
    function Na__VegPatch__ToBrushRules(patch) {
        const rules = {
            Vegetation__Brush__PaletteUid            : patch.Vegetation__Patch__PaletteUid,
            Vegetation__Brush__PlantScale            : patch.Vegetation__Patch__PlantScale,
            Vegetation__Brush__DensityPerSquareM     : patch.Vegetation__Patch__DensityPerSquareM,
            Vegetation__Brush__MinSpacingMm          : patch.Vegetation__Patch__MinSpacingMm,
            Vegetation__Brush__FalloffPercent        : Na__VegBrush__ClampFalloff(patch.Vegetation__Patch__FalloffPercent),
            Vegetation__Brush__RotationVariationDeg  : patch.Vegetation__Patch__RotationVariationDeg,
            Vegetation__Brush__ScaleVariationPercent : patch.Vegetation__Patch__ScaleVariationPercent,
            Vegetation__Brush__MaxSlopeDeg           : patch.Vegetation__Patch__MaxSlopeDeg,
            Vegetation__Brush__SameHeightOnly        : patch.Vegetation__Patch__SameHeightOnly === true,
            Vegetation__Brush__SameHeightMm          : patch.Vegetation__Patch__SameHeightMm > 0 ? patch.Vegetation__Patch__SameHeightMm : 200
        };
        if (patch.Vegetation__Patch__Surface === 'Wall') {
            rules.Vegetation__Brush__SameWallPlaneOnly    = patch.Vegetation__Patch__SameWallPlaneOnly !== false;
            rules.Vegetation__Brush__WallPlaneToleranceMm = patch.Vegetation__Patch__WallPlaneToleranceMm > 0
                ? patch.Vegetation__Patch__WallPlaneToleranceMm
                : Na__VegPatch__WALL_TOL_DEFAULT;
        }
        return rules;
    }
    // ------------------------------------------------------------


    // FUNCTION | Copy a Patch's Rules Back into the Brush Tool Defaults
    // ------------------------------------------------------------
    function Na__VegPatch__CopyRulesToBrush(patch, brush) {
        if (!patch || !brush) return;
        brush.Vegetation__Brush__PaletteUid            = patch.Vegetation__Patch__PaletteUid || brush.Vegetation__Brush__PaletteUid;
        brush.Vegetation__Brush__PlantScale            = patch.Vegetation__Patch__PlantScale > 0 ? patch.Vegetation__Patch__PlantScale : 1;
        brush.Vegetation__Brush__DensityPerSquareM     = patch.Vegetation__Patch__DensityPerSquareM;
        brush.Vegetation__Brush__MinSpacingMm          = patch.Vegetation__Patch__MinSpacingMm;
        if (patch.Vegetation__Patch__FalloffPercent !== undefined) {
            brush.Vegetation__Brush__FalloffPercent = Na__VegBrush__ClampFalloff(patch.Vegetation__Patch__FalloffPercent);
        }
        brush.Vegetation__Brush__RotationVariationDeg  = patch.Vegetation__Patch__RotationVariationDeg;
        brush.Vegetation__Brush__ScaleVariationPercent = patch.Vegetation__Patch__ScaleVariationPercent;
        brush.Vegetation__Brush__MaxSlopeDeg           = patch.Vegetation__Patch__MaxSlopeDeg;
        brush.Vegetation__Brush__SameHeightOnly        = patch.Vegetation__Patch__SameHeightOnly === true;
        brush.Vegetation__Brush__SameHeightMm          = patch.Vegetation__Patch__SameHeightMm > 0 ? patch.Vegetation__Patch__SameHeightMm : 200;
        if (patch.Vegetation__Patch__Surface === 'Wall') {
            brush.Vegetation__Brush__SameWallPlaneOnly    = patch.Vegetation__Patch__SameWallPlaneOnly !== false;
            brush.Vegetation__Brush__WallPlaneToleranceMm = patch.Vegetation__Patch__WallPlaneToleranceMm > 0
                ? patch.Vegetation__Patch__WallPlaneToleranceMm
                : Na__VegPatch__WALL_TOL_DEFAULT;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Keep a Wall Vine's Foliage Clear of Recessed Windows, Doors & Wall Edges
    // ------------------------------------------------------------
    // Probes 4 cardinal shoulder points at ~28% of the vine's width/height in the wall plane.
    // If one side overhangs a recessed window or building edge, nudges the centre onto solid
    // masonry (and re-probes); if a pier is too narrow to hold the vine cleanly, returns null
    // so glass panes stay crisp and unobstructed.
    // ------------------------------------------------------------
    function Na__VegPatch__FitWallVineSpot(hitPointMm, normal, sizeMm, scale, wallTolMm, sampleWallSurface) {
        if (!sampleWallSurface || !hitPointMm || !normal) return { pointMm : hitPointMm, normal };
        const wn = Na__VegBrush__NormalArray(normal);
        if (!wn) return null;
        const b    = Na__VegBrush__WallBasis(wn);
        const zoom = scale > 0 ? scale : 1;
        const offU = Math.max(120, Math.min(360, ((sizeMm && sizeMm[0] ? sizeMm[0] : 1200) * zoom) * 0.28));
        const offV = Math.max(120, Math.min(340, ((sizeMm && sizeMm[2] ? sizeMm[2] : 1100) * zoom) * 0.28));

        const isWallOk = (px, py, pz) => {
            const h = sampleWallSurface(px, py, pz, b.nx, b.ny, b.nz);
            if (!h || !h.pointMm || !h.normal || !Na__VegBrush__IsWallNormal(h.normal)) return false;
            const hn  = Na__VegBrush__NormalArray(h.normal);
            const dot = hn ? (hn[0] * b.nx + hn[1] * b.ny + hn[2] * b.nz) : 0;
            return dot >= Na__VegBrush__WALL_SAME_DOT && Math.abs(h.signedOffsetMm || 0) <= wallTolMm;
        };

        const check4 = (c) => ({
            posU : isWallOk(c[0] + b.ux * offU, c[1] + b.uy * offU, c[2] + b.uz * offU),
            negU : isWallOk(c[0] - b.ux * offU, c[1] - b.uy * offU, c[2] - b.uz * offU),
            posV : isWallOk(c[0] + b.vx * offV, c[1] + b.vy * offV, c[2] + b.vz * offV),
            negV : isWallOk(c[0] - b.vx * offV, c[1] - b.vy * offV, c[2] - b.vz * offV)
        });

        const first = check4(hitPointMm);
        if (first.posU && first.negU && first.posV && first.negV) {
            return { pointMm : hitPointMm, normal : wn };
        }
        if ((!first.posU && !first.negU) || (!first.posV && !first.negV)) return null;

        let shiftU = 0, shiftV = 0;
        if (!first.posU && first.negU) shiftU = -offU * 0.72;
        else if (!first.negU && first.posU) shiftU = offU * 0.72;
        if (!first.posV && first.negV) shiftV = -offV * 0.72;
        else if (!first.negV && first.posV) shiftV = offV * 0.72;

        const nudged = [
            hitPointMm[0] + b.ux * shiftU + b.vx * shiftV,
            hitPointMm[1] + b.uy * shiftU + b.vy * shiftV,
            hitPointMm[2] + b.uz * shiftU + b.vz * shiftV
        ];
        const centreHit = sampleWallSurface(nudged[0], nudged[1], nudged[2], b.nx, b.ny, b.nz);
        if (!centreHit || !centreHit.pointMm || !centreHit.normal || !Na__VegBrush__IsWallNormal(centreHit.normal)) return null;
        const cn  = Na__VegBrush__NormalArray(centreHit.normal);
        const dot = cn ? (cn[0] * b.nx + cn[1] * b.ny + cn[2] * b.nz) : 0;
        if (dot < Na__VegBrush__WALL_SAME_DOT || Math.abs(centreHit.signedOffsetMm || 0) > wallTolMm) return null;

        const after = check4(centreHit.pointMm);
        if ((!after.posU && !after.negU) || (!after.posV && !after.negV)) return null;
        const okCount = (after.posU ? 1 : 0) + (after.negU ? 1 : 0) + (after.posV ? 1 : 0) + (after.negV ? 1 : 0);
        if (okCount < 3) return null;
        return { pointMm : centreHit.pointMm, normal : cn };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Grow Continuous Vertically Climbing Stem Network Across a Brushed Wall Patch
    // ------------------------------------------------------------
    // Replaces isolated dot-stamping on vertical facades: reads the exact window-clipped
    // wall cells per coplanar face, roots climbing stems along bottom masonry edges and
    // piers, climbs vertically (+v) while steering cleanly around recessed windows/doors,
    // branches lateral/spandrel runners across uncovered stone, and packs each vertical
    // climbing stem + its side shoots into a WallVine plop with Vegetation__Plop__StemsMm.
    // ------------------------------------------------------------
    function Na__VegPatch__PopulateWallStemNetwork(patch, items, surface, rng, nextUid, sampleSurface, options) {
        const cfg        = options || {};
        const maxBundles = cfg.maxPlants > 0 ? cfg.maxPlants : Na__VegPatch__DEFAULT_MAX_PLANTS;
        const density    = patch.Vegetation__Patch__DensityPerSquareM > 0 ? patch.Vegetation__Patch__DensityPerSquareM : 2.0;
        const minGap     = patch.Vegetation__Patch__MinSpacingMm > 0 ? patch.Vegetation__Patch__MinSpacingMm : 460;
        const falloff    = Na__VegBrush__ClampFalloff(patch.Vegetation__Patch__FalloffPercent);
        const patchZoom  = patch.Vegetation__Patch__PlantScale > 0 ? patch.Vegetation__Patch__PlantScale : 1;
        const wallTolMm  = patch.Vegetation__Patch__WallPlaneToleranceMm > 0
            ? patch.Vegetation__Patch__WallPlaneToleranceMm
            : Na__VegPatch__WALL_TOL_DEFAULT;
        const patchUid   = patch.Vegetation__Patch__Uid;

        // GROUP WALL CELLS BY COPLANAR WALL FACE (EACH FACE SHARES ITS localMarks INSTANCE)
        const groupList = [];
        const groupMap  = new Map();
        for (let i = 0; i < surface.cells.length; i++) {
            const cell = surface.cells[i];
            if (!cell || !cell.isWall) continue;
            let grp = groupMap.get(cell.localMarks);
            if (!grp) {
                grp = {
                    origin     : cell.origin,
                    basis      : cell.basis,
                    normal     : cell.normal,
                    cellMm     : cell.cellMm,
                    localMarks : cell.localMarks,
                    cells      : []
                };
                groupMap.set(cell.localMarks, grp);
                groupList.push(grp);
            }
            grp.cells.push(cell);
        }
        if (groupList.length === 0) return [];

        const densFactor  = Math.sqrt(Math.max(0.45, Math.min(4.0, density / 2.2)));
        const hasWistOnly = items.every((it) => it.recipe && it.recipe.Asset__WallVine && it.recipe.Asset__WallVine.WallVine__Habit === 'Wisteria');
        const colGapMm    = hasWistOnly
            ? Math.max(820, Math.min(1380, Math.round((minGap * 1.80) / densFactor)))
            : Math.max(340, Math.min(720, Math.round((minGap * 1.04) / densFactor)));
        const out         = [];

        for (let g = 0; g < groupList.length && out.length < maxBundles; g++) {
            const grp    = groupList[g];
            const o      = grp.origin;
            const b      = grp.basis;
            const cellMm = Math.max(80, grp.cellMm || 160);

            // 1. INDEX VALID PAINTED MASONRY CELLS ON INTEGER (iu, iv) GRID
            const cellGrid = new Map();
            let minIu = Infinity, maxIu = -Infinity, minIv = Infinity, maxIv = -Infinity;
            let sumW = 0;
            for (let i = 0; i < grp.cells.length; i++) {
                const c  = grp.cells[i];
                const iu = Math.round(c.uMm / cellMm);
                const iv = Math.round(c.vMm / cellMm);
                cellGrid.set(iu + ',' + iv, { iu, iv, uMm : c.uMm, vMm : c.vMm, wMm : c.wMm, cell : c });
                if (iu < minIu) minIu = iu; if (iu > maxIu) maxIu = iu;
                if (iv < minIv) minIv = iv; if (iv > maxIv) maxIv = iv;
                sumW += c.wMm;
            }
            if (cellGrid.size === 0) continue;
            const avgW = sumW / cellGrid.size;

            // CACHED REAL WALL-PLANE PROBE (KEEPS STEMS & FOLIAGE STRICTLY OFF WINDOW GLASS!)
            const probeCache = new Map();
            const probeWall  = (uMm, vMm) => {
                const key = Math.round(uMm / 25) + ',' + Math.round(vMm / 25);
                if (probeCache.has(key)) return probeCache.get(key);
                const px  = o[0] + b.ux * uMm + b.vx * vMm + b.nx * avgW;
                const py  = o[1] + b.uy * uMm + b.vy * vMm + b.ny * avgW;
                const pz  = o[2] + b.uz * uMm + b.vz * vMm + b.nz * avgW;
                let ok    = true;
                let wHit  = avgW;
                if (sampleSurface) {
                    const hit = sampleSurface(px, py, pz, b.nx, b.ny, b.nz);
                    ok = !!(hit && hit.pointMm && hit.normal && Na__VegBrush__IsWallNormal(hit.normal));
                    if (ok) {
                        const hn  = Na__VegBrush__NormalArray(hit.normal);
                        const dot = hn ? (hn[0] * b.nx + hn[1] * b.ny + hn[2] * b.nz) : 0;
                        if (dot < Na__VegBrush__WALL_SAME_DOT || Math.abs(hit.signedOffsetMm || 0) > wallTolMm) {
                            ok = false;
                        } else {
                            wHit = (hit.pointMm[0] - o[0]) * b.nx + (hit.pointMm[1] - o[1]) * b.ny + (hit.pointMm[2] - o[2]) * b.nz;
                        }
                    }
                }
                const res = { ok, wMm : wHit };
                probeCache.set(key, res);
                return res;
            };

            const minVWall = minIv * cellMm;
            const marginMm = Math.round(Math.min(130, Math.max(70, 95 * patchZoom)));
            const isSafeWall = (uMm, vMm, strictMargin) => {
                const iu = Math.floor(uMm / cellMm);
                const iv = Math.floor(vMm / cellMm);
                if (!cellGrid.has(iu + ',' + iv)) return false;
                const evald = Na__VegPatch__WallMarksSdf(grp.localMarks, uMm, vMm);
                if (evald.sdf > cellMm * 0.12) return false;
                if (!probeWall(uMm, vMm).ok) return false;
                if (strictMargin && sampleSurface) {
                    if (!probeWall(uMm + marginMm, vMm).ok) return false;
                    if (!probeWall(uMm - marginMm, vMm).ok) return false;
                    if (!probeWall(uMm, vMm + marginMm).ok) return false;
                    if (vMm > minVWall + cellMm * 1.8 && !probeWall(uMm, vMm - marginMm).ok) return false;
                }
                return true;
            };

            // COVERAGE TRACKING GRID SO PARALLEL CLIMBING STEMS & BRANCHES FILL THE WALL EVENLY WITHOUT SELF-BLOCKING
            const stepMm    = Math.max(195, Math.min(265, Math.round(cellMm * 1.48)));
            const covStepMm = Math.max(220, Math.min(380, Math.round(stepMm * 1.50)));
            const covMap    = new Map();
            const covKey    = (u, v) => Math.floor(u / covStepMm) + ',' + Math.floor(v / covStepMm);
            const covAt     = (u, v) => covMap.get(covKey(u, v)) || 0;
            const markCov   = (u, v, add, spread) => {
                const cu = Math.floor(u / covStepMm), cv = Math.floor(v / covStepMm);
                const k  = cu + ',' + cv;
                covMap.set(k, (covMap.get(k) || 0) + (add || 1));
                if (spread) {
                    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
                    for (let i = 0; i < nb.length; i++) {
                        const nk = (cu + nb[i][0]) + ',' + (cv + nb[i][1]);
                        covMap.set(nk, (covMap.get(nk) || 0) + 0.45);
                    }
                }
            };

            // 2. FIND CLIMBING ROOTS ALONG TRUE LOWER MASONRY EDGES (SKIP FLOATING MID-AIR SILL/LINTEL FRAGMENTS)
            const pierHeadroom = (uMm, vMm) => {
                let clearSteps = 0;
                for (let k = 1; k <= 12; k++) {
                    if (isSafeWall(uMm, vMm + k * cellMm, false)) clearSteps++;
                    else break;
                }
                return clearSteps;
            };
            const rawRoots = [];
            for (let iv = minIv; iv <= maxIv; iv++) {
                let iu = minIu;
                while (iu <= maxIu) {
                    const isBottomEdge = cellGrid.has(iu + ',' + iv) && !cellGrid.has(iu + ',' + (iv - 1));
                    if (!isBottomEdge) { iu++; continue; }
                    const startIu = iu;
                    while (iu <= maxIu && cellGrid.has(iu + ',' + iv) && !cellGrid.has(iu + ',' + (iv - 1))) iu++;
                    const endIu = iu - 1;
                    const u0 = startIu * cellMm;
                    const u1 = (endIu + 1) * cellMm;
                    const spanU = u1 - u0;
                    // For Wisteria, scan every ~480 mm to discover tall masonry piers cleanly, then space accepted trunks by colGapMm
                    const probeGap = hasWistOnly ? Math.min(colGapMm, 480) : colGapMm;
                    const nR = Math.max(1, Math.round(spanU / probeGap));
                    const isBaseEdge = (iv <= minIv + 3);
                    for (let r = 0; r < nR; r++) {
                        const baseU = u0 + ((r + 0.5) / nR) * spanU;
                        const ru    = Math.max(u0 + cellMm * 0.25, Math.min(u1 - cellMm * 0.25, baseU + rng.range(-0.18, 0.18) * probeGap));
                        // Step slightly up through partially-clipped plinth/sill boundary cells to find solid masonry!
                        let rv = null;
                        const vFracs = [0.35, 0.68, 0.96, 1.35];
                        for (let vf = 0; vf < vFracs.length; vf++) {
                            const candV = iv * cellMm + cellMm * vFracs[vf];
                            if (isSafeWall(ru, candV, true) || isSafeWall(ru, candV, false)) {
                                rv = candV;
                                break;
                            }
                        }
                        if (rv === null) continue;
                        const head = pierHeadroom(ru, rv);
                        if (!isBaseEdge && head < 5) continue;
                        rawRoots.push({ u : ru, v : rv, isBaseEdge, head });
                    }
                }
            }
            // Grow tallest vertical masonry pier roots FIRST so they establish strong trunks from ground to cornice!
            rawRoots.sort((a, b) => (b.isBaseEdge ? 1 : 0) - (a.isBaseEdge ? 1 : 0) || b.head - a.head || a.v - b.v);
            // For Wisteria, keep sculptural trunks spaced cleanly on actual masonry piers (never crowd 6 trunks under window sills!)
            const roots = [];
            if (hasWistOnly) {
                for (let i = 0; i < rawRoots.length; i++) {
                    const cand = rawRoots[i];
                    const nearPier = roots.some((kept) => Math.abs(kept.u - cand.u) < (cand.head < 5 ? colGapMm * 1.35 : colGapMm * 0.88) && Math.abs(kept.v - cand.v) < 1200);
                    if (nearPier) continue;
                    roots.push(cand);
                }
                if (roots.length === 0 && rawRoots.length > 0) roots.push(rawRoots[0]);
            } else {
                for (let i = 0; i < rawRoots.length; i++) roots.push(rawRoots[i]);
            }

            const bundles = [];

            // HELPER | Find Nearest Open Masonry Pier Left or Right When Blocked By a Window Sill
            const pierBypassDir = (uMm, vMm) => {
                for (let k = 1; k <= 7; k++) {
                    const du = k * stepMm;
                    const rOk = isSafeWall(uMm + du, vMm, false) && isSafeWall(uMm + du, vMm + stepMm * 2, false);
                    const lOk = isSafeWall(uMm - du, vMm, false) && isSafeWall(uMm - du, vMm + stepMm * 2, false);
                    if (rOk && !lOk) return 1;
                    if (lOk && !rOk) return -1;
                    if (rOk && lOk) return (covAt(uMm + du, vMm + stepMm) <= covAt(uMm - du, vMm + stepMm)) ? 1 : -1;
                }
                return 0;
            };

            // HELPER | Grow One Lateral Branch / Sweeping Lintel & Spandrel Bough From (su, sv)
            const growLateral = (su, sv, initAng, maxSteps, wantHoriz) => {
                const pts = [[su, sv]];
                let u = su, v = sv, ang = initAng;
                for (let st = 0; st < maxSteps; st++) {
                    const targetUp = wantHoriz ? ang : (ang + (Math.PI * 0.5 - ang) * 0.14);
                    const cands = [0, 0.22, -0.22, 0.48, -0.48];
                    let best = null;
                    for (let c = 0; c < cands.length; c++) {
                        const a   = targetUp + cands[c] + rng.range(-0.07, 0.07);
                        const len = stepMm * rng.range(0.84, 1.02);
                        const nu  = u + Math.cos(a) * len;
                        const nv  = v + Math.sin(a) * len;
                        // Horizontal spandrel boughs use a clean 55 mm margin in all 4 directions so they glide through 500 mm Georgian spandrels without nicking window corners!
                        const okWall = wantHoriz
                            ? (isSafeWall(nu, nv, false) && probeWall(nu + 55, nv).ok && probeWall(nu - 55, nv).ok && probeWall(nu, nv + 55).ok && probeWall(nu, nv - 55).ok)
                            : isSafeWall(nu, nv, true);
                        if (!okWall) continue;
                        if (!isSafeWall((u + nu) * 0.5, (v + nv) * 0.5, false)) continue;
                        const score = (c === 0 ? 1.15 : 0.72) - covAt(nu, nv) * (wantHoriz ? 0.42 : 0.55);
                        if (!best || score > best.score) best = { u : nu, v : nv, a, score };
                    }
                    if (!best) break;
                    if (falloff > 0 && st >= 2 && !wantHoriz) {
                        const ev = Na__VegPatch__WallMarksSdf(grp.localMarks, best.u, best.v);
                        if (rng.next() > Na__VegBrush__FalloffWeight(ev.bestNormDist, falloff) * 1.15) break;
                    }
                    u = best.u; v = best.v; ang = best.a;
                    pts.push([u, v]);
                    markCov(u, v, wantHoriz ? 0.65 : 0.85, false);
                }
                return pts.length >= 2 ? pts : null;
            };

            // 3. GROW CONTINUOUS VERTICALLY CLIMBING MAIN STEMS UP STONE PIERS & AROUND WINDOWS
            const steerOffsets = [0, 0.32, -0.32, 0.64, -0.64, 0.98, -0.98, 1.32, -1.32, 1.54, -1.54];
            for (let r = 0; r < roots.length; r++) {
                const rt = roots[r];
                if (!rt.isBaseEdge && covAt(rt.u, rt.v) >= 0.85 && covAt(rt.u, rt.v + stepMm * 1.5) >= 0.75) continue;
                if (rt.head < 3 && covAt(rt.u, rt.v) >= 0.5) continue;

                const mainPts = [[rt.u, rt.v]];
                let u = rt.u, v = rt.v;
                let phase = rng.angle();
                let prevDx = 0, prevDy = 1;
                const meander = rng.range(0.14, 0.24);

                for (let step = 0; step < 44; step++) {
                    phase += rng.range(0.52, 0.88);
                    const upBlocked = !isSafeWall(u, v + stepMm, false);
                    const bypassDir = upBlocked ? pierBypassDir(u, v) : 0;
                    const prefAng   = upBlocked && bypassDir !== 0
                        ? (bypassDir > 0 ? 0.22 : (Math.PI - 0.22))
                        : (Math.PI * 0.5 + Math.sin(phase) * meander);
                    let best = null;

                    for (let c = 0; c < steerOffsets.length; c++) {
                        const a   = prefAng + steerOffsets[c];
                        const dx  = Math.cos(a), dy = Math.sin(a);
                        if (dx * prevDx + dy * prevDy < -0.20) continue;
                        const nu  = u + dx * stepMm;
                        const nv  = v + dy * stepMm;
                        const strict = c < 5;
                        if (!isSafeWall(nu, nv, strict)) continue;
                        if (!isSafeWall((u + nu) * 0.5, (v + nv) * 0.5, false)) continue;
                        if (hasWistOnly && covAt(nu, nv) >= 1.50) continue;    // <-- Never stack a second Wisteria trunk on top of a prior trunk!

                        const upClear  = isSafeWall(nu, nv + stepMm, false) ? 1.5 : 0;
                        const up2Clear = isSafeWall(nu, nv + stepMm * 2, false) ? 0.9 : 0;
                        const vertPref = upBlocked ? (dx * bypassDir * 1.3 + dy * 0.6) : (dy * 1.50);
                        const penalty  = covAt(nu, nv) * 0.60 + Math.abs(steerOffsets[c]) * 0.45;
                        const score    = vertPref + upClear + up2Clear - penalty + rng.range(-0.10, 0.10);
                        if (!best || score > best.score) best = { u : nu, v : nv, dx, dy, score };
                    }
                    if (!best) break;
                    u = best.u; v = best.v;
                    prevDx = best.dx; prevDy = best.dy;
                    mainPts.push([u, v]);
                }
                if (mainPts.length < (hasWistOnly ? 5 : 3)) continue;
                // Mark this trunk's coverage AFTER climbing so it never blocks its own steps!
                for (let k = 0; k < mainPts.length; k++) markCov(mainPts[k][0], mainPts[k][1], 1.0, !hasWistOnly);

                // GROW BRANCHING LATERAL SHOOTS & SWEEPING HORIZONTAL LINTEL/SPANDREL BOUGHS OFF THIS VERTICAL TRUNK
                const branches = [];
                let bSide = rng.chance(0.5) ? 1 : -1;
                const startK = (hasWistOnly && rt.isBaseEdge) ? 3 : 1;
                const kStep  = hasWistOnly ? 1 : 2;
                for (let k = startK; k < mainPts.length; k += kStep) {
                    const [su, sv] = mainPts[k];
                    bSide = -bSide;

                    // Standard ascending diagonal branch (every 2 steps on Wisteria so vertical piers stay breathable!)
                    if ((k % 2 === 1) && k < mainPts.length - 1) {
                        const diagAng = Math.PI * 0.5 + bSide * rng.range(0.56, 1.15);
                        const diagPts = growLateral(su, sv, diagAng, rng.int(3, hasWistOnly ? 5 : 5), false);
                        if (diagPts) branches.push(diagPts);
                    }

                    // Sweeping horizontal bough/runner straight across stone spandrels, window heads & below sills!
                    for (let dir of [-1, 1]) {
                        const probeU = su + dir * (hasWistOnly ? 440 : Math.min(440, colGapMm * 0.72));
                        const probeOpen = isSafeWall(probeU, sv, false)
                            && probeWall(probeU + 55, sv).ok && probeWall(probeU - 55, sv).ok
                            && probeWall(probeU, sv + 55).ok && probeWall(probeU, sv - 55).ok
                            && covAt(probeU, sv) < (hasWistOnly ? 0.45 : 0.65);
                        if (probeOpen) {
                            const spAng = dir > 0 ? rng.range(-0.08, 0.16) : (Math.PI - rng.range(-0.08, 0.16));
                            const spPts = growLateral(su, sv, spAng, rng.int(hasWistOnly ? 6 : 5, hasWistOnly ? 13 : 10), true);
                            if (spPts) branches.push(spPts);
                        }
                    }
                }
                bundles.push({ mainPts, branches, isRooted : rt.isBaseEdge });
            }

            // 4. BACKFILL LARGE UNCOVERED MASONRY AREAS ONLY FOR DENSE GROUND-COVER CLIMBERS (SKIP FLOATING ISLANDS ON WISTERIA!)
            if (!hasWistOnly) {
                const sortedCells = grp.cells.slice().sort((p, q) => p.vMm - q.vMm || p.uMm - q.uMm);
                for (let i = 0; i < sortedCells.length; i++) {
                    const c = sortedCells[i];
                    const cu = c.uMm + cellMm * 0.5, cv = c.vMm + cellMm * 0.5;
                    if (covAt(cu, cv) >= 0.35) continue;
                    if (!isSafeWall(cu, cv, true)) continue;
                    const fillPts = [[cu, cv]];
                    let fu = cu, fv = cv;
                    for (let step = 0; step < 9; step++) {
                        let best = null;
                        for (let cAng = 0; cAng < steerOffsets.length; cAng++) {
                            const a  = Math.PI * 0.5 + steerOffsets[cAng];
                            const nu = fu + Math.cos(a) * stepMm;
                            const nv = fv + Math.sin(a) * stepMm;
                            if (!isSafeWall(nu, nv, true)) continue;
                            if (!isSafeWall((fu + nu) * 0.5, (fv + nv) * 0.5, false)) continue;
                            const sc = Math.sin(a) * 1.1 - covAt(nu, nv) * 1.1;
                            if (!best || sc > best.sc) best = { u : nu, v : nv, sc };
                        }
                        if (!best) break;
                        fu = best.u; fv = best.v;
                        fillPts.push([fu, fv]);
                    }
                    if (fillPts.length >= 5) {
                        fillPts.forEach(([pu, pv]) => markCov(pu, pv, 1.0, true));
                        const extra = [];
                        const mid = fillPts[Math.floor(fillPts.length * 0.5)];
                        const lat = growLateral(mid[0], mid[1], Math.PI * 0.5 + (rng.chance(0.5) ? 0.85 : -0.85), 3, false);
                        if (lat) extra.push(lat);
                        bundles.push({ mainPts : fillPts, branches : extra, isRooted : false });
                    }
                }
            }

            // 5. EMIT PLOPS WITH COMPACT INTEGER Vegetation__Plop__StemsMm (SPLITTING VERY TALL RUNS AT ~3.2 m)
            const MAX_SEG_PTS = 14;
            for (let bi = 0; bi < bundles.length && out.length < maxBundles; bi++) {
                const bun   = bundles[bi];
                const item  = Na__VegBrush__DrawItem(items, rng.next());
                if (!item || !item.recipe) continue;
                const recipe = item.recipe;
                const vine   = recipe.Asset__WallVine || {};
                const habit  = vine.WallVine__Habit || 'Ivy';
                const stemW  = Math.max(14, vine.WallVine__StemWidthMm || 22);
                const zoom   = patchZoom * (item.scale > 0 ? item.scale : 1);
                const depthMm = (recipe.Asset__Size && recipe.Asset__Size.Size__DepthMm) ? recipe.Asset__Size.Size__DepthMm : 200;

                const parts = [];
                if (bun.mainPts.length <= MAX_SEG_PTS) {
                    parts.push({ main : bun.mainPts, branches : bun.branches, isFirst : true, isLast : true });
                } else {
                    for (let s0 = 0; s0 < bun.mainPts.length - 1; s0 += MAX_SEG_PTS - 2) {
                        const s1   = Math.min(bun.mainPts.length, s0 + MAX_SEG_PTS);
                        const seg  = bun.mainPts.slice(s0, s1);
                        const vMin = seg[0][1] - 120;
                        const vMax = seg[seg.length - 1][1] + 120;
                        const subB = bun.branches.filter((br) => br[0][1] >= vMin && br[0][1] <= vMax);
                        parts.push({ main : seg, branches : subB, isFirst : s0 === 0, isLast : s1 >= bun.mainPts.length });
                        if (s1 >= bun.mainPts.length) break;
                    }
                }

                for (let pi = 0; pi < parts.length && out.length < maxBundles; pi++) {
                    const part = parts[pi];
                    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
                    const growBBox = (pts) => {
                        for (let k = 0; k < pts.length; k++) {
                            if (pts[k][0] < minU) minU = pts[k][0];
                            if (pts[k][0] > maxU) maxU = pts[k][0];
                            if (pts[k][1] < minV) minV = pts[k][1];
                            if (pts[k][1] > maxV) maxV = pts[k][1];
                        }
                    };
                    growBBox(part.main);
                    part.branches.forEach(growBBox);

                    const midU = (minU + maxU) * 0.5;
                    const midV = (minV + maxV) * 0.5;
                    const wHit = probeWall(midU, midV).wMm;
                    const ax   = o[0] + b.ux * midU + b.vx * midV + b.nx * wHit;
                    const ay   = o[1] + b.uy * midU + b.vy * midV + b.ny * wHit;
                    const az   = o[2] + b.uz * midU + b.vz * midV + b.nz * wHit;

                    const w0Main = Math.round(stemW * (part.isFirst ? rng.range(1.00, 1.24) : rng.range(0.66, 0.84)));
                    const w1Main = Math.max(4, Math.round(w0Main * (part.isLast ? 0.24 : 0.62)));
                    const stemsMm = [{
                        p : part.main.map(([pu, pv]) => [Math.round(pu - midU), Math.round(pv - midV)]),
                        w : [w0Main, w1Main],
                        m : 1,
                        r : (bun.isRooted && part.isFirst) ? 1 : 0,
                        b : (bun.isRooted && part.isFirst) ? (habit === 'Wisteria' ? 0.26 : (habit === 'Rose' ? 0.14 : 0.11)) : 0,
                        t : part.isLast ? (habit === 'Ivy' ? 0.12 : 0.0) : 0
                    }];

                    // Companion twining gnarled trunk for brushed Wisteria so vertical piers read unmistakably woody!
                    if (habit === 'Wisteria' && part.main.length >= 3) {
                        const twinPhase = rng.angle();
                        const twinPts   = part.main.map(([pu, pv], idx) => {
                            const sway = Math.sin(idx * 0.95 + twinPhase) * 58;
                            return [Math.round(pu + sway - midU), Math.round(pv - midV)];
                        });
                        stemsMm.push({
                            p : twinPts,
                            w : [Math.max(12, Math.round(w0Main * 0.58)), Math.max(6, Math.round(w1Main * 0.65))],
                            m : 1,
                            r : (bun.isRooted && part.isFirst) ? 1 : 0,
                            b : (bun.isRooted && part.isFirst) ? 0.28 : 0,
                            t : 0
                        });
                    }

                    for (let k = 0; k < part.branches.length; k++) {
                        const br = part.branches[k];
                        const bw0 = Math.max(7, Math.round(stemW * (habit === 'Wisteria' ? rng.range(0.46, 0.64) : rng.range(0.42, 0.58))));
                        stemsMm.push({
                            p : br.map(([pu, pv]) => [Math.round(pu - midU), Math.round(pv - midV)]),
                            w : [bw0, habit === 'Wisteria' ? 9 : 4],
                            m : 0,
                            b : 0.02,
                            t : habit === 'Ivy' ? 0.14 : 0.0
                        });
                    }

                    const spanU = Math.max(320, (maxU - minU) + 280 * zoom);
                    const spanV = Math.max(320, (maxV - minV) + 280 * zoom);
                    const plop = {
                        Vegetation__Plop__Uid        : nextUid(),
                        Vegetation__Plop__AssetId    : item.assetId,
                        Vegetation__Plop__Seed       : Math.floor(rng.next() * 1000000000),
                        Vegetation__Plop__PositionMm : [Math.round(ax), Math.round(ay), Math.round(az)],
                        Vegetation__Plop__YawDeg     : Na__VegBrush__WallYawDeg(grp.normal),
                        Vegetation__Plop__SizeMm     : [Math.round(spanU / zoom), Math.round(depthMm), Math.round(spanV / zoom)],
                        Vegetation__Plop__StrokeUid  : patchUid,
                        Vegetation__Plop__WallNormal : grp.normal.slice(),
                        Vegetation__Plop__StemsMm    : stemsMm
                    };
                    if (Math.abs(zoom - 1) > 1e-4) plop.Vegetation__Plop__Scale = Math.round(zoom * 1000) / 1000;
                    out.push(plop);
                }
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | Deterministically Repopulate a Painted Patch from Its Marks, Rules and Seed
    // ------------------------------------------------------------
    // surface: from Na__VegPatch__BuildPatchSurface. spacing: pre-filled with every OTHER plant.
    // sampleSurface(xMm, refYMm, zMm) -> { yMm, normalY } | null.
    // ------------------------------------------------------------
    function Na__VegPatch__Populate(patch, items, surface, spacing, rng, nextUid, sampleSurface, options) {
        if (!patch || !items || items.length === 0 || !surface || !surface.cells || surface.cells.length === 0) return [];
        const marks = patch.Vegetation__Patch__Marks || [];
        if (marks.length === 0) return [];

        if (patch.Vegetation__Patch__Surface === 'Wall') {
            return Na__VegPatch__PopulateWallStemNetwork(patch, items, surface, rng, nextUid, sampleSurface, options);
        }

        const cfg            = options || {};
        const maxPlants      = cfg.maxPlants > 0 ? cfg.maxPlants : Na__VegPatch__DEFAULT_MAX_PLANTS;
        const reachYMm       = cfg.reachYMm > 0 ? cfg.reachYMm : Na__VegPatch__DEFAULT_REACH_Y_MM;
        const density        = patch.Vegetation__Patch__DensityPerSquareM > 0 ? patch.Vegetation__Patch__DensityPerSquareM : 0;
        const minGap         = patch.Vegetation__Patch__MinSpacingMm > 0 ? patch.Vegetation__Patch__MinSpacingMm : 100;
        const falloff        = Na__VegBrush__ClampFalloff(patch.Vegetation__Patch__FalloffPercent);
        const cosMaxSlope    = Math.cos(((Number.isFinite(patch.Vegetation__Patch__MaxSlopeDeg) ? patch.Vegetation__Patch__MaxSlopeDeg : 35) * Math.PI) / 180);
        const sameHeightOnly = patch.Vegetation__Patch__SameHeightOnly === true;
        const sameHeightMm   = patch.Vegetation__Patch__SameHeightMm > 0 ? patch.Vegetation__Patch__SameHeightMm : 200;
        const brushRules     = Na__VegPatch__ToBrushRules(patch);
        const patchUid       = patch.Vegetation__Patch__Uid;

        const rawWanted = surface.areaM2 * density;
        let targetCount = Math.min(maxPlants, Math.round(rawWanted));
        if (targetCount === 0 && rawWanted >= 0.25) targetCount = 1;
        if (targetCount <= 0) return [];

        // CUMULATIVE CELL WEIGHTS | Uniform sampling over the exact painted area
        const cells  = surface.cells;
        const cdf    = new Float64Array(cells.length);
        let totalW   = 0;
        for (let i = 0; i < cells.length; i++) {
            totalW += cells[i].weight;
            cdf[i] = totalW;
        }
        if (!(totalW > 0)) return [];

        const pickCell = (u) => {
            const target = u * totalW;
            let lo = 0, hi = cells.length - 1;
            while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if (cdf[mid] < target) lo = mid + 1;
                else hi = mid;
            }
            return cells[lo];
        };

        const isWall         = patch.Vegetation__Patch__Surface === 'Wall';
        const wallTolMm      = patch.Vegetation__Patch__WallPlaneToleranceMm > 0
            ? patch.Vegetation__Patch__WallPlaneToleranceMm
            : Na__VegPatch__WALL_TOL_DEFAULT;

        const out = [];
        for (let n = 0; n < targetCount; n++) {
            let placed = false;
            for (let attempt = 0; attempt < Na__VegPatch__POPULATE_TRIES && !placed; attempt++) {
                const cell = pickCell(rng.next());
                if (isWall && cell.isWall) {
                    const uMm   = cell.uMm + rng.next() * cell.cellMm;
                    const vMm   = cell.vMm + rng.next() * cell.cellMm;
                    const evald = Na__VegPatch__WallMarksSdf(cell.localMarks, uMm, vMm);
                    if (evald.sdf > 0) continue;
                    if (falloff > 0 && rng.next() > Na__VegBrush__FalloffWeight(evald.bestNormDist, falloff)) continue;

                    const o    = cell.origin;
                    const b    = cell.basis;
                    const refW = evald.refW !== null ? evald.refW : cell.wMm;
                    const px   = o[0] + b.ux * uMm + b.vx * vMm + b.nx * refW;
                    const py   = o[1] + b.uy * uMm + b.vy * vMm + b.ny * refW;
                    const pz   = o[2] + b.uz * uMm + b.vz * vMm + b.nz * refW;
                    const hit  = sampleSurface
                        ? sampleSurface(px, py, pz, b.nx, b.ny, b.nz)
                        : { pointMm : [px, py, pz], normal : cell.normal, signedOffsetMm : 0 };
                    if (!hit || !hit.pointMm || !hit.normal || !Na__VegBrush__IsWallNormal(hit.normal)) continue;
                    const hn  = Na__VegBrush__NormalArray(hit.normal);
                    const dot = hn ? (hn[0] * b.nx + hn[1] * b.ny + hn[2] * b.nz) : 0;
                    if (dot < Na__VegBrush__WALL_SAME_DOT || Math.abs(hit.signedOffsetMm || 0) > wallTolMm) continue;

                    const item = Na__VegBrush__DrawItem(items, rng.next());
                    if (!item || !item.recipe) break;
                    const itemSize = item.recipe.Asset__Size;
                    const itemZoom = (brushRules.Vegetation__Brush__PlantScale > 0 ? brushRules.Vegetation__Brush__PlantScale : 1) * (item.scale > 0 ? item.scale : 1);
                    const fitted = Na__VegPatch__FitWallVineSpot(
                        hit.pointMm,
                        hn,
                        itemSize ? [itemSize.Size__WidthMm, itemSize.Size__DepthMm, itemSize.Size__HeightMm] : [1200, 200, 1100],
                        itemZoom,
                        wallTolMm,
                        sampleSurface
                    );
                    if (!fitted) continue;
                    const hx = fitted.pointMm[0], hy = fitted.pointMm[1], hz = fitted.pointMm[2];
                    if (!spacing.isFree(hx, hy, hz, minGap, reachYMm)) continue;

                    const uid = nextUid();
                    out.push(Na__VegBrush__MakePlop(item, [hx, hy, hz], brushRules, rng, uid, patchUid, fitted.normal));
                    spacing.add(hx, hy, hz);
                    placed = true;
                    continue;
                }

                const xMm   = cell.xMm + rng.next() * cell.cellMm;
                const zMm   = cell.zMm + rng.next() * cell.cellMm;
                const evald = Na__VegPatch__MarksSdf(marks, xMm, zMm, cell.yMm, reachYMm);
                if (evald.sdf > 0) continue;
                if (falloff > 0 && rng.next() > Na__VegBrush__FalloffWeight(evald.bestNormDist, falloff)) continue;

                const refY = evald.refY !== null ? evald.refY : cell.yMm;
                const hit  = sampleSurface ? sampleSurface(xMm, refY, zMm) : { yMm : refY, normalY : 1 };
                if (!hit || !Number.isFinite(hit.yMm) || hit.normalY < cosMaxSlope) continue;
                if (sameHeightOnly && Math.abs(hit.yMm - refY) > sameHeightMm) continue;
                if (!spacing.isFree(xMm, hit.yMm, zMm, minGap, reachYMm)) continue;

                const item = Na__VegBrush__DrawItem(items, rng.next());
                if (!item || !item.recipe) break;
                const uid = nextUid();
                out.push(Na__VegBrush__MakePlop(item, [xMm, hit.yMm, zMm], brushRules, rng, uid, patchUid));
                spacing.add(xMm, hit.yMm, zMm);
                placed = true;
            }
        }
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Painted Patch Model API
    // ------------------------------------------------------------
    export {
        Na__VegPatch__DEFAULT_SHADES,
        Na__VegPatch__ShadeIndex,
        Na__VegPatch__ShadeOf,
        Na__VegPatch__DisplayName,
        Na__VegPatch__MarksBounds,
        Na__VegPatch__MarksSdf,
        Na__VegPatch__MarksContainPoint,
        Na__VegPatch__MarksOverlapDisc,
        Na__VegPatch__HasAnyPaintedArea,
        Na__VegPatch__EstimateMarksFromPlops,
        Na__VegPatch__SurfaceSignature,
        Na__VegPatch__BuildPatchSurface,
        Na__VegPatch__CreateRecord,
        Na__VegPatch__ToBrushRules,
        Na__VegPatch__CopyRulesToBrush,
        Na__VegPatch__FitWallVineSpot,
        Na__VegPatch__Populate
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
