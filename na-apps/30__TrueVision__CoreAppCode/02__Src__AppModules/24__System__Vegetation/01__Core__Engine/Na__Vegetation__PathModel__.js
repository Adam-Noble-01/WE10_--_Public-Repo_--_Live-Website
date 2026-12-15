// =============================================================================
// TRUEVISION3D - VEGETATION - PATH MODEL
// =============================================================================
//
// FILE       : Na__Vegetation__PathModel__.js
// NAMESPACE  : Na__VegPath
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Turn a path's rules and seed into its plants: the Linear Tool's sums
// CREATED    : 04-Nov-2026
//
// DESCRIPTION:
// - Adam, 04-Nov-2026: "a quick array tool allowing for drawing and editing paths thaty
//   create vegetation like your demo, ensure each asset gets a sligtly random rot and
//   scale". So a path saves its points, its rules and one seed, and its plants are worked
//   out from those every time. They are never written to the record (plan, D16).
// - THE SAME PATH AND SEED ALWAYS DRAW THE SAME PLANTS, with no surface read: each plant
//   sits at the height the path has at that spot, and the points took their height from
//   the model when they were clicked.
// - ONE GENERATOR A PLANT, SEEDED FROM THE PATH'S SEED AND THE PLANT'S NUMBER. Plant 7 is
//   the same plant whatever plant 8 turned out to be, so dragging the end of a path leaves
//   the plants before the change exactly where they were, and only the new ones are built.
// - FITTING THE PATH. With Fit Last Plant the length is shared into whole cells close to
//   the asked-for spacing, and each plant takes the middle of its cell, so a row fills a
//   bed from end to end without hanging over either end.
// - A LONG PLANT IS A RUN, NOT A ROW OF BLOBS. An asset marked StretchAlongPath takes two
//   or three cells at a go and stretches to fit them: the length changes how many clumps
//   it has, never how big they are.
// - A ROUND PLANT TURNS FREELY, A LONG ONE KEEPS ITS LONG SIDE ALONG THE PATH. So does any
//   plant fitted to a narrow bed with Depth Across, or it would stick out of the bed.
// - A PATH'S PLANT SCALE IS THE WHOLE PLANT (Adam, 04-Nov-2026: "I would set a scale of 0.5"),
//   each palette item's own on top of it. It changes no draw, so the same plants stand in
//   the same places, smaller. Spacing is the path's own number and is what follows the
//   slider (SetPlantScale). A run still fills its cells and Depth Across and Height are
//   still real millimetres: what is smaller is the scallops.
// - A CLIPPED PLANT IS KEPT. An asset marked Clipped is a managed one, so size, height,
//   spacing, turn and side variation pass it by: every draw is still made, and left unused.
//   A clipped run stops at each corner of the path, and the two sides meet square. Between
//   corners each run laps the next, by the asset's Form__LapMm at each end. It says what its
//   two ends meet (Plop__Ends, behind and ahead along the path), and the builder sinks a lapped
//   end into the next run's fill, so the hedge has no joints.
// - ONE PLANT OF A PATH CAN BE CHANGED BY HAND (Adam, 05-Nov-2026: "Add the same right click swap for
//   vegetation too"). Vegetation__Path__PlantChanges is keyed by the plant's number, the one its uid
//   ends in: a different asset, a scale, or removed. It is laid over the plant after every draw is made,
//   so no other plant moves. A path with none draws what it drew, number for number. New Seed clears it.
//
// FRAMES:
// - Points and results are integer mm in three.js axes, as every saved value is. A turn of
//   yaw about +Y carries a plant's local x to (cos, 0, -sin), so a plant lies along a
//   heading of (dx, dz) at atan2(-dz, dx).
//
// INTEGRATION:
// - Called by ../03__System__SceneLayer/Na__Vegetation__Runtime__.js, and by
//   ../20__System__Tools/Na__Vegetation__LinearTool__.js for the proxies shown mid-drag.
// - Imports no three.js and needs no page, so it runs in Node for checks.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.4.0 (ValeVision3D v2.99.55)
// - Continuous intertwined climbing stems for Wall Vine paths (Na__VegPath__WallVineRuns):
//   splits multi-face paths at wall corners or long intervals, weaves 2-3 intertwined
//   woody trunks/canes continuously along the drawn 3D path with branching lateral shoots,
//   and emits Vegetation__Plop__StemsMm so Wisteria garlands and Climbing Rose arches
//   read as real continuous climbing vines rather than disconnected blobs.
//
// 15-Dec-2026 - Version 1.3.0 (ValeVision3D v2.99.55)
// - Wall Vine paths (Vegetation__Path__Surface === 'Wall' + Vegetation__Path__PointNormals):
//   interpolates wall normals along 3D vertical/diagonal/corner paths, offsets sideOffset
//   in the wall tangent plane, emits Vegetation__Plop__WallNormal and wall-facing YawDeg,
//   and supports 3D segment distance in InsertIndex(pointsMm, point, is3D). Ground paths
//   remain bit-for-bit unchanged.
//
// 05-Nov-2026 - Version 1.2.0 (ValeVision3D v2.89.0)
// - A single plant of a path can be swapped, scaled or removed, with no other plant moving. Cloud
//   Sync's Python is a port of this: change both.
//
// 04-Nov-2026 - Version 1.1.0 (ValeVision3D v2.86.0)
// - Plant scale, Height, clipped plants and their corners. A path with none of them draws what
//   it drew, number for number. Cloud Sync's Python is a port of this: change both.
//
// 04-Nov-2026 - Version 1.0.0 (ValeVision3D v2.85.0)
// - Initial build: Stage 5 of ValeVision__PLAN__VegetationSystem__.md.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Seeded Numbers, Palette Draws and Wall Math
    // ------------------------------------------------------------
    import { Na__VegRand__Create } from './Na__Vegetation__Random__.js';
    import {
        Na__VegBrush__DrawItem,
        Na__VegBrush__NormalArray,
        Na__VegBrush__WallBasis,
        Na__VegBrush__WallYawDeg
    } from './Na__Vegetation__BrushModel__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Sampling, Limits and Runs
    // ------------------------------------------------------------
    const Na__VegPath__CURVE_STEP_MM    = 120;                                 // <-- A curve is sampled this finely before anything is laid along it
    const Na__VegPath__CURVE_MAX_STEPS  = 64;
    const Na__VegPath__MIN_SPACING_MM   = 200;                                 // <-- Below this a slip of the slider would make thousands of plants
    const Na__VegPath__MAX_PLANTS       = 1500;
    const Na__VegPath__END_SLACK        = 0.000001;                            // <-- Of a cell: a clipped run can end anywhere along one
    const Na__VegPath__CORNER_TURN_RAD  = 0.26;                                // <-- A turn of at least this (15 degrees) is a corner. A curve's samples are not
    const Na__VegPath__CORNER_SLACK_MM  = 1;
    const Na__VegPath__CORNER_MAX_TAN   = 2;                                   // <-- A very sharp point stops overshooting here
    const Na__VegPath__CLIPPED_SLIVER   = 0.5;                                 // <-- Of a cell: less than this before a corner joins the run before it
    const Na__VegPath__CLIPPED_MAX_MM   = 4000;                                // <-- A clipped run's longest, before its scale: a shell of balls costs by the square of them
    const Na__VegPath__RUN_MIN_CELLS    = 2;
    const Na__VegPath__RUN_MAX_CELLS    = 3;
    const Na__VegPath__RUN_FILL_SHARE   = 0.94;                                // <-- Runs nearly touch: a hair of gap reads as two plants, not a fence
    const Na__VegPath__RUN_MIN_WIDTH    = 0.6;                                 // <-- Of the asset's own width, when a path is too short for a whole run
    const Na__VegPath__DEG              = 180 / Math.PI;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Line Plants Are Laid Along
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One Point of a Centripetal Catmull-Rom Span
    // ------------------------------------------------------------
    // Centripetal, because the plain kind overshoots and can loop where points come
    // close together, and a planter's corner is exactly that.
    // ------------------------------------------------------------
    function Na__VegPath__CurvePoint(p0, p1, p2, p3, t) {
        const knot = (a, b, last) => last + Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1e-6, 0.5);
        const t0 = 0;
        const t1 = knot(p0, p1, t0);
        const t2 = knot(p1, p2, t1);
        const t3 = knot(p2, p3, t2);
        const at = t1 + (t2 - t1) * t;
        const out = [0, 0, 0];
        for (let k = 0; k < 3; k++) {
            const a1 = ((t1 - at) * p0[k] + (at - t0) * p1[k]) / (t1 - t0);
            const a2 = ((t2 - at) * p1[k] + (at - t1) * p2[k]) / (t2 - t1);
            const a3 = ((t3 - at) * p2[k] + (at - t2) * p3[k]) / (t3 - t2);
            const b1 = ((t2 - at) * a1 + (at - t0) * a2) / (t2 - t0);
            const b2 = ((t3 - at) * a2 + (at - t1) * a3) / (t3 - t1);
            out[k] = ((t2 - at) * b1 + (at - t1) * b2) / (t2 - t1);
        }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Line a Path Follows, and How Far Along Each Point Is
    // ------------------------------------------------------------
    // Returns { points : [[x, y, z]...], lengths : [0, ...], total, normals? }. Straight is
    // the points themselves. Curved passes through them. When pointNormals is supplied (wall
    // paths), per-sample unit normals are interpolated alongside the points.
    // ------------------------------------------------------------
    function Na__VegPath__Line(pointsMm, curved, pointNormals) {
        const rawPts   = Array.isArray(pointsMm) ? pointsMm : [];
        const hasNorms = Array.isArray(pointNormals) && pointNormals.length >= rawPts.length && rawPts.length > 0;
        const given    = [];
        const givenN   = hasNorms ? [] : null;
        for (let i = 0; i < rawPts.length; i++) {
            const p = rawPts[i];
            if (!Array.isArray(p) || p.length < 3) continue;
            given.push(p);
            if (hasNorms) givenN.push(Na__VegBrush__NormalArray(pointNormals[i]) || [0, 0, 1]);
        }
        let points  = given;
        let normals = givenN;
        if (curved && given.length > 2) {
            points  = [];
            normals = hasNorms ? [] : null;
            for (let i = 0; i < given.length - 1; i++) {
                const p1 = given[i], p2 = given[i + 1];
                const p0 = i > 0 ? given[i - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1], 2 * p1[2] - p2[2]];
                const p3 = i + 2 < given.length ? given[i + 2] : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1], 2 * p2[2] - p1[2]];
                const chord = Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
                const steps = Math.max(2, Math.min(Na__VegPath__CURVE_MAX_STEPS, Math.ceil(chord / Na__VegPath__CURVE_STEP_MM)));
                for (let s = 0; s < steps; s++) {
                    const frac = s / steps;
                    points.push(Na__VegPath__CurvePoint(p0, p1, p2, p3, frac));
                    if (hasNorms) {
                        const na = givenN[i], nb = givenN[i + 1];
                        const nx = na[0] + (nb[0] - na[0]) * frac;
                        const ny = na[1] + (nb[1] - na[1]) * frac;
                        const nz = na[2] + (nb[2] - na[2]) * frac;
                        normals.push(Na__VegBrush__NormalArray([nx, ny, nz]) || na);
                    }
                }
            }
            points.push(given[given.length - 1]);
            if (hasNorms) normals.push(givenN[givenN.length - 1]);
        }
        const lengths = [0];
        let total = 0;
        for (let i = 1; i < points.length; i++) {
            total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]);
            lengths.push(total);
        }
        return normals ? { points, lengths, total, normals } : { points, lengths, total };
    }
    // ------------------------------------------------------------


    // FUNCTION | Where a Line Is at a Distance Along It, and Which Way It Runs
    // ------------------------------------------------------------
    // Returns { x, y, z, dx, dz, tx, ty, tz, wallNormal? } with (dx, dz) a level unit direction
    // and (tx, ty, tz) the 3D unit tangent.
    // ------------------------------------------------------------
    function Na__VegPath__AtDistance(line, distance) {
        const { points, lengths, total, normals } = line;
        const d = Math.max(0, Math.min(total, distance));
        let i = 1;
        while (i < lengths.length - 1 && lengths[i] < d) i++;
        const a = points[i - 1], b = points[i];
        const span = lengths[i] - lengths[i - 1];
        const t = span > 0 ? (d - lengths[i - 1]) / span : 0;

        let dx = 0, dz = 0;
        for (let k = i; k >= 1 && dx === 0 && dz === 0; k--) {
            const ex = points[k][0] - points[k - 1][0], ez = points[k][2] - points[k - 1][2];
            const level = Math.hypot(ex, ez);
            if (level > 1e-6) { dx = ex / level; dz = ez / level; }
        }
        if (dx === 0 && dz === 0) dx = 1;

        const segDx = b[0] - a[0], segDy = b[1] - a[1], segDz = b[2] - a[2];
        const segLen = Math.hypot(segDx, segDy, segDz);
        const tx = segLen > 1e-6 ? segDx / segLen : dx;
        const ty = segLen > 1e-6 ? segDy / segLen : 0;
        const tz = segLen > 1e-6 ? segDz / segLen : dz;

        const out = {
            x : a[0] + segDx * t,
            y : a[1] + segDy * t,
            z : a[2] + segDz * t,
            dx, dz, tx, ty, tz
        };
        if (normals && normals.length >= points.length) {
            const na = normals[i - 1], nb = normals[i];
            const nx = na[0] + (nb[0] - na[0]) * t;
            const ny = na[1] + (nb[1] - na[1]) * t;
            const nz = na[2] + (nb[2] - na[2]) * t;
            out.wallNormal = Na__VegBrush__NormalArray([nx, ny, nz]) || na;
        }
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Plants
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Seed for One Plant, from the Path's Seed and Its Number
    // ------------------------------------------------------------
    function Na__VegPath__PlantSeed(pathSeed, number) {
        return (Math.imul((pathSeed >>> 0) ^ 0x9E3779B9, 0x85EBCA6B) + Math.imul(number + 1, 0xC2B2AE35)) >>> 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Turn in the Range -180 to 180, to a Tenth of a Degree
    // ------------------------------------------------------------
    function Na__VegPath__NeatYaw(deg) {
        let turn = deg % 360;
        if (turn > 180) turn -= 360;
        if (turn <= -180) turn += 360;
        return Math.round(turn * 10) / 10;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Next Real Corner of a Line Past a Distance
    // ------------------------------------------------------------
    // Returns { at, tan } with tan that of half the turn, which says how far past the corner a
    // run must go to close the outside of it. With none, the end of the line and no turn.
    // ------------------------------------------------------------
    function Na__VegPath__NextCorner(line, distance) {
        const { points, lengths, total } = line;
        for (let i = 1; i < points.length - 1; i++) {
            if (lengths[i] <= distance + Na__VegPath__CORNER_SLACK_MM) continue;
            const ax = points[i][0] - points[i - 1][0], az = points[i][2] - points[i - 1][2];
            const bx = points[i + 1][0] - points[i][0], bz = points[i + 1][2] - points[i][2];
            const turn = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz));
            if (turn >= Na__VegPath__CORNER_TURN_RAD) {
                return { at : lengths[i], tan : Math.min(Na__VegPath__CORNER_MAX_TAN, Math.tan(turn / 2)) };
            }
        }
        return { at : total, tan : 0 };
    }
    // ------------------------------------------------------------


    // FUNCTION | Set a Path's Plant Scale, or a New Path's, with Its Spacing Following
    // ------------------------------------------------------------
    // By the ratio, so half size is the same planting, smaller, and the bed stays full. Not
    // held at the minimum: PlantsFor does that, and scaling back then returns to where it was.
    // ------------------------------------------------------------
    function Na__VegPath__SetPlantScale(path, scale) {
        const was = path.Vegetation__Path__PlantScale > 0 ? path.Vegetation__Path__PlantScale : 1;
        path.Vegetation__Path__PlantScale = scale;
        path.Vegetation__Path__SpacingMm  = Math.round((path.Vegetation__Path__SpacingMm * scale) / was);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Continuous Intertwined Climbing Stem Runs Along a 3D Wall Path
    // ------------------------------------------------------------
    // Partitions the 3D wall path into coplanar facade runs (splitting at > 35 deg corners
    // or every ~4.2 m with seamless overlap), weaves 2-3 continuous intertwined woody stems
    // along the entire drawn curve, sprouts organic lateral shoots/bough spurs, and emits
    // WallVine plops carrying Vegetation__Plop__StemsMm.
    // ------------------------------------------------------------
    function Na__VegPath__WallVineRuns(path, line, usable, rules, recipeOf) {
        const pathSeed   = path.Vegetation__Path__Seed || 1;
        const pathZoom   = path.Vegetation__Path__PlantScale > 0 ? path.Vegetation__Path__PlantScale : 1;
        const sideOffset = rules.Vegetation__PathAdvanced__SideOffsetMm || 0;
        const depthFit   = rules.Vegetation__PathAdvanced__DepthAcrossMm || 0;
        const changes    = path.Vegetation__Path__PlantChanges || null;

        // 1. SAMPLE THE 3D WALL PATH EVENLY (~220 mm INTERVALS)
        const stepMm   = 220;
        const nSamples = Math.max(2, Math.min(220, Math.ceil(line.total / stepMm)));
        const samples  = [];
        for (let i = 0; i <= nSamples; i++) {
            const d  = (line.total * i) / nSamples;
            const sp = Na__VegPath__AtDistance(line, d);
            samples.push({
                x      : sp.x,
                y      : sp.y,
                z      : sp.z,
                normal : sp.wallNormal || [0, 0, 1],
                dist   : d
            });
        }

        // 2. PARTITION INTO COPLANAR WALL-FACE RUNS (MAX ~4.2 m WITH 360 mm SEAMLESS OVERLAP)
        const MAX_RUN_MM = 4200;
        const runs = [];
        let runStart = 0;
        for (let i = 1; i < samples.length; i++) {
            const n0  = samples[runStart].normal;
            const ni  = samples[i].normal;
            const dot = n0[0] * ni[0] + n0[1] * ni[1] + n0[2] * ni[2];
            const len = samples[i].dist - samples[runStart].dist;
            const cornerTurn = dot < 0.82;
            const tooLong    = len >= MAX_RUN_MM && i < samples.length - 2;
            if (cornerTurn || tooLong) {
                runs.push({
                    samples  : samples.slice(runStart, i + 1),
                    normal   : n0,
                    isFirst  : runs.length === 0,
                    isLast   : false
                });
                // Overlap by 2 samples (~440 mm) on straight length splits so stems join seamlessly!
                runStart = cornerTurn ? i : Math.max(runStart + 1, i - 2);
            }
        }
        if (runStart < samples.length - 1) {
            runs.push({
                samples : samples.slice(runStart),
                normal  : samples[runStart].normal,
                isFirst : runs.length === 0,
                isLast  : true
            });
        } else if (runs.length > 0) {
            runs[runs.length - 1].isLast = true;
        }

        const plants = [];
        for (let r = 0; r < runs.length; r++) {
            const run    = runs[r];
            const rng    = Na__VegRand__Create(Na__VegPath__PlantSeed(pathSeed, r));
            let item     = Na__VegBrush__DrawItem(usable, rng.next());
            const change = changes ? changes[String(r + 1)] : null;
            if (change && change.Vegetation__PlantChange__Removed === true) continue;
            if (change && change.Vegetation__PlantChange__AssetId && recipeOf) {
                const swapped = recipeOf(change.Vegetation__PlantChange__AssetId);
                if (swapped) item = Object.assign({}, item, { assetId : change.Vegetation__PlantChange__AssetId, recipe : swapped });
            }
            const recipe = item.recipe;
            const vine   = recipe.Asset__WallVine || {};
            const habit  = vine.WallVine__Habit || 'Ivy';
            const isWist = habit === 'Wisteria';
            const isRose = habit === 'Rose';
            const stemW  = Math.max(16, vine.WallVine__StemWidthMm || 24);
            let zoom     = pathZoom * (item.scale > 0 ? item.scale : 1);
            if (change && change.Vegetation__PlantChange__Scale > 0) {
                zoom = Math.round(zoom * change.Vegetation__PlantChange__Scale * 1000) / 1000;
            }
            const depthMm = depthFit > 0 ? depthFit / zoom : ((recipe.Asset__Size && recipe.Asset__Size.Size__DepthMm) || 260);

            // PROJECT RUN SAMPLES INTO LOCAL WALL-FACE (u, v) COORDINATES
            const b  = Na__VegBrush__WallBasis(run.normal);
            const p0 = run.samples[0];
            const uv = [];
            let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
            for (let i = 0; i < run.samples.length; i++) {
                const s  = run.samples[i];
                const dx = s.x - p0.x, dy = s.y - p0.y, dz = s.z - p0.z;
                const u  = dx * b.ux + dy * b.uy + dz * b.uz;
                const v  = dx * b.vx + dy * b.vy + dz * b.vz;
                uv.push({ u, v, dist : s.dist });
            }

            // WEAVE 2-3 CONTINUOUS INTERTWINED CLIMBING STEMS ALONG THE DRAWN PATH CURVE
            const nMains   = isWist ? 2 : 3;
            const rawStems = [];
            const swayBase = Math.max(isWist ? 72 : (isRose ? 102 : 70), sideOffset * 1.10);
            const runStartFrac = uv[0].dist / Math.max(1, line.total);
            const runEndFrac   = uv[uv.length - 1].dist / Math.max(1, line.total);

            for (let m = 0; m < nMains; m++) {
                const phase = (m / nMains) * Math.PI * 2 + rng.range(-0.4, 0.4);
                const freq  = (isWist ? 0.0048 : 0.0042) * rng.range(0.85, 1.18);
                const amp   = swayBase * (m === 0 ? rng.range(0.62, 0.92) : rng.range(1.00, 1.48)) * zoom;
                const bias  = (nMains > 1 ? ((m / (nMains - 1)) - 0.5) : 0) * Math.min(185, swayBase * 1.42) * zoom;
                const pts   = [];

                for (let i = 0; i < uv.length; i++) {
                    const prev = uv[Math.max(0, i - 1)];
                    const next = uv[Math.min(uv.length - 1, i + 1)];
                    const tx   = next.u - prev.u, ty = next.v - prev.v;
                    const tLen = Math.hypot(tx, ty) || 1;
                    const nu   = -ty / tLen, nv = tx / tLen;
                    const wv   = Math.sin(uv[i].dist * freq + phase) * amp + bias;
                    pts.push([uv[i].u + nu * wv, uv[i].v + nv * wv]);
                }

                const wScale = (m === 0 ? 1.16 : (m === 1 ? 0.80 : 0.68)) * (isRose ? 1.15 : 1.0);
                const wBase  = stemW * wScale;
                const w0     = Math.max(8, Math.round(wBase * (1.0 - 0.48 * runStartFrac)));
                const w1     = Math.max(6, Math.round(wBase * (1.0 - 0.62 * runEndFrac)));
                rawStems.push({
                    pts,
                    w0,
                    w1,
                    m : 1,
                    r : (run.isFirst && m < 2) ? 1 : 0,
                    b : run.isFirst ? (isWist ? 0.22 : (isRose ? 0.12 : 0.09)) : 0,
                    t : run.isLast ? (habit === 'Ivy' ? 0.10 : 0.0) : 0
                });
            }

            // BRANCH ORGANIC LATERAL SHOOTS & BOUGH SPURS OFF THE MAIN PATH STEMS
            const branchStep = Math.max(250, Math.min(410, (path.Vegetation__Path__SpacingMm || 520) * 0.48));
            let nextDist = uv[0].dist + (run.isFirst ? (isWist ? 840 : 420) : 140);
            let bSide    = rng.chance(0.5) ? 1 : -1;
            for (let i = 1; i < uv.length - 1; i++) {
                if (uv[i].dist < nextDist) continue;
                nextDist = uv[i].dist + branchStep * rng.range(0.75, 1.20);

                const prev = uv[Math.max(0, i - 1)];
                const next = uv[Math.min(uv.length - 1, i + 1)];
                const tdx  = next.u - prev.u, tdy = next.v - prev.v;
                const tLen = Math.hypot(tdx, tdy) || 1;
                const tx   = tdx / tLen, ty = tdy / tLen;
                const nx   = -ty, ny = tx;
                const isHoriz = Math.abs(tx) > 0.52;
                const twigsHere = (isWist || isRose) ? (isHoriz ? 2 : (rng.chance(0.65) ? 2 : 1)) : 1;

                for (let tw = 0; tw < twigsHere; tw++) {
                    bSide = -bSide;
                    const len  = rng.range(isWist ? 280 : (isRose ? 360 : 280), isWist ? 560 : (isRose ? 660 : 520)) * zoom;
                    // Curve organically upward on verticals, or gracefully outward/arching on horizontal lintels
                    const fwd  = rng.range(0.28, 0.68);
                    const out  = bSide * rng.range(0.72, 1.15);
                    let d1x = tx * fwd + nx * out;
                    let d1y = ty * fwd + ny * out + (isHoriz ? (isWist ? 0.08 : 0.22) : 0.34);
                    const d1L = Math.hypot(d1x, d1y) || 1;
                    d1x /= d1L; d1y /= d1L;

                    const sx = uv[i].u + nx * rng.range(-45, 45);
                    const sy = uv[i].v + ny * rng.range(-45, 45);
                    const m1x = sx + d1x * len * 0.54;
                    const m1y = sy + d1y * len * 0.54 + (isRose ? 65 : 28);
                    const e1x = sx + d1x * len;
                    const e1y = sy + d1y * len + (isWist ? -15 : (isRose ? -45 : 40));
                    rawStems.push({
                        pts : [[sx, sy], [m1x, m1y], [e1x, e1y]],
                        w0  : Math.max(8, Math.round(stemW * rng.range(0.36, 0.52))),
                        w1  : isWist ? 8 : 4,
                        m   : 0,
                        r   : 0,
                        b   : 0.0,
                        t   : habit === 'Ivy' ? 0.14 : 0.0
                    });
                }
            }

            // COMPUTE BOUNDING BOX & ANCHOR POSITION AT WALL-FACE CENTROID
            for (let s = 0; s < rawStems.length; s++) {
                const pts = rawStems[s].pts;
                for (let k = 0; k < pts.length; k++) {
                    if (pts[k][0] < minU) minU = pts[k][0];
                    if (pts[k][0] > maxU) maxU = pts[k][0];
                    if (pts[k][1] < minV) minV = pts[k][1];
                    if (pts[k][1] > maxV) maxV = pts[k][1];
                }
            }
            const midU = (minU + maxU) * 0.5;
            const midV = (minV + maxV) * 0.5;
            const ax   = p0.x + b.ux * midU + b.vx * midV;
            const ay   = p0.y + b.uy * midU + b.vy * midV;
            const az   = p0.z + b.uz * midU + b.vz * midV;

            const stemsMm = rawStems.map((st) => ({
                p : st.pts.map(([pu, pv]) => [Math.round(pu - midU), Math.round(pv - midV)]),
                w : [st.w0, st.w1],
                m : st.m,
                r : st.r,
                b : st.b,
                t : st.t
            }));

            const spanU = Math.max(360, (maxU - minU) + 340 * zoom);
            const spanV = Math.max(360, (maxV - minV) + 340 * zoom);
            const plant = {
                Vegetation__Plop__Uid        : path.Vegetation__Path__Uid + '-' + String(r + 1).padStart(3, '0'),
                Vegetation__Plop__AssetId    : item.assetId,
                Vegetation__Plop__Seed       : Math.floor(rng.next() * 1000000000),
                Vegetation__Plop__PositionMm : [Math.round(ax), Math.round(ay), Math.round(az)],
                Vegetation__Plop__YawDeg     : Na__VegBrush__WallYawDeg(run.normal),
                Vegetation__Plop__SizeMm     : [Math.round(spanU / zoom), Math.round(depthMm), Math.round(spanV / zoom)],
                Vegetation__Plop__PathUid    : path.Vegetation__Path__Uid,
                Vegetation__Plop__WallNormal : run.normal.slice(),
                Vegetation__Plop__StemsMm    : stemsMm
            };
            if (Math.abs(zoom - 1) > 1e-4) plant.Vegetation__Plop__Scale = Math.round(zoom * 1000) / 1000;
            plants.push(plant);
        }
        return plants;
    }
    // ------------------------------------------------------------


    // FUNCTION | Every Plant of a Path
    // ------------------------------------------------------------
    // items: [{ assetId, weight, scale, recipe }], the palette's assets with their recipes
    // read. recipeOf(assetId): a swapped plant's recipe, optional, and a plant whose swap it cannot
    // find stays as drawn. Returns records in the shape of a saved plop, with the path's uid on each,
    // and an empty list for a path too short or with nothing to plant.
    // ------------------------------------------------------------
    function Na__VegPath__PlantsFor(path, items, recipeOf) {
        const usable     = (items || []).filter((item) => item.recipe && (item.weight || 0) > 0);
        const isWallPath = path.Vegetation__Path__Surface === 'Wall'
            && Array.isArray(path.Vegetation__Path__PointNormals)
            && path.Vegetation__Path__PointNormals.length >= (path.Vegetation__Path__PointsMm || []).length;
        const line       = Na__VegPath__Line(
            path.Vegetation__Path__PointsMm,
            path.Vegetation__Path__Curved === true,
            isWallPath ? path.Vegetation__Path__PointNormals : null
        );
        if (usable.length === 0 || line.total <= 0) return [];

        const rules      = path.Vegetation__Path__Advanced || {};
        if (isWallPath && line.total >= 250) {
            const wallUsable = usable.filter((u) => u.recipe && u.recipe.Asset__Generator && u.recipe.Asset__Generator.Generator__Name === 'WallVine');
            if (wallUsable.length > 0) {
                return Na__VegPath__WallVineRuns(path, line, wallUsable, rules, recipeOf);
            }
        }
        const pathSeed   = path.Vegetation__Path__Seed || 1;
        const spacing    = Math.max(Na__VegPath__MIN_SPACING_MM, path.Vegetation__Path__SpacingMm || Na__VegPath__MIN_SPACING_MM);
        const fit        = rules.Vegetation__PathAdvanced__FitLastPlant !== false;
        const alignAny   = rules.Vegetation__PathAdvanced__AlignToPath !== false;
        const rotVar     = rules.Vegetation__PathAdvanced__RotationVariationDeg || 0;
        const scaleVar   = (rules.Vegetation__PathAdvanced__ScaleVariationPercent || 0) / 100;
        const heightVar  = (rules.Vegetation__PathAdvanced__HeightVariationPercent || 0) / 100;
        const spaceVar   = (rules.Vegetation__PathAdvanced__SpacingVariationPercent || 0) / 100;
        const sideOffset = rules.Vegetation__PathAdvanced__SideOffsetMm || 0;
        const depthFit   = rules.Vegetation__PathAdvanced__DepthAcrossMm || 0;
        const heightFit  = rules.Vegetation__PathAdvanced__HeightFitMm || 0;
        const pathZoom   = path.Vegetation__Path__PlantScale > 0 ? path.Vegetation__Path__PlantScale : 1;
        const changes    = path.Vegetation__Path__PlantChanges || null;

        const wanted = fit ? Math.round(line.total / spacing) : Math.ceil(line.total / spacing);
        const cells  = Math.max(1, Math.min(Na__VegPath__MAX_PLANTS, wanted));
        const cell   = fit ? line.total / cells : spacing;

        const plants = [];
        let at = 0, number = 0, tanBehind = 0;
        while (at < cells - Na__VegPath__END_SLACK && number < Na__VegPath__MAX_PLANTS) {
            const rng    = Na__VegRand__Create(Na__VegPath__PlantSeed(pathSeed, number));
            const item   = Na__VegBrush__DrawItem(usable, rng.next());
            const recipe = item.recipe;
            const place  = recipe.Asset__Placement || {};
            const size   = recipe.Asset__Size;
            const isRun  = place.Placement__StretchAlongPath === true;
            const kept   = place.Placement__Clipped === true;
            const zoom   = pathZoom * (item.scale > 0 ? item.scale : 1);

            // HOW MANY CELLS IT TAKES | Drawn even when it cannot use them, so the numbers
            // that follow do not depend on how close to the end of the path this plant is
            const runWanted = rng.int(Na__VegPath__RUN_MIN_CELLS, Na__VegPath__RUN_MAX_CELLS);
            let span        = isRun ? Math.min(runWanted, cells - at) : 1;

            // A CLIPPED RUN STOPS AT A CORNER | And leaves no sliver before one
            const keptRun = kept && isRun;
            const corner  = keptRun ? Na__VegPath__NextCorner(line, at * cell) : null;
            if (keptRun) {
                const from = at * cell;
                let to = Math.min(from + span * cell, from + Na__VegPath__CLIPPED_MAX_MM * zoom, corner.at);
                if (corner.at - to < cell * Na__VegPath__CLIPPED_SLIVER) to = corner.at;
                span = Math.max((to - from) / cell, Na__VegPath__END_SLACK);
            }

            const slip = rng.range(-spaceVar, spaceVar) * cell;
            const mid  = (at + span / 2) * cell + ((isRun || kept) ? 0 : slip);
            const spot = Na__VegPath__AtDistance(line, mid);

            const drawnScale  = 1 + rng.range(-scaleVar, scaleVar);
            const drawnHigher = 1 + rng.range(-heightVar, heightVar);
            const scale  = kept ? 1 : drawnScale;                              // <-- Drawn and left, so what follows does not depend on this
            const higher = kept ? 1 : drawnHigher;
            const depthMm  = depthFit > 0 ? depthFit / zoom : size.Size__DepthMm * scale;
            const heightMm = (heightFit > 0 ? heightFit / zoom : size.Size__HeightMm) * scale * higher;

            // THE ENDS OF A CLIPPED RUN | Square round a corner, lapped along a straight, and
            // exact at the two ends of the path. A longer end moves the run's middle.
            let endBehind = 0, endAhead = 0, ends = null;
            if (keptRun) {
                const lap      = (recipe.Asset__Form ? recipe.Asset__Form.Form__LapMm || 0 : 0) * zoom;
                const halfDep  = (depthMm * zoom) / 2;
                const from     = at * cell, to = from + span * cell;
                const isStart  = from <= Na__VegPath__CORNER_SLACK_MM;
                const isFinish = to >= line.total - Na__VegPath__CORNER_SLACK_MM;
                const atCorner = !isFinish && corner.tan > 0 && to >= corner.at - Na__VegPath__CORNER_SLACK_MM;
                endBehind = isStart ? 0 : (tanBehind > 0 ? tanBehind * halfDep : lap);
                endAhead  = isFinish ? 0 : (atCorner ? corner.tan * halfDep : lap);
                ends = [
                    isStart ? 'End' : (tanBehind > 0 ? 'Corner' : 'Lap'),
                    isFinish ? 'End' : (atCorner ? 'Corner' : 'Lap')
                ];
                tanBehind = atCorner ? corner.tan : 0;
            }
            const along = (endAhead - endBehind) / 2;

            const widthMm = keptRun
                ? (span * cell + endBehind + endAhead) / zoom
                : (isRun
                    ? Math.max(size.Size__WidthMm * Na__VegPath__RUN_MIN_WIDTH, (span * cell * Na__VegPath__RUN_FILL_SHARE) / zoom)
                    : size.Size__WidthMm * scale);

            const heading = Math.atan2(-spot.dz, spot.dx) * Na__VegPath__DEG;
            const aligned = isRun || depthFit > 0 || (alignAny && place.Placement__AlignToPath === true);
            const turned  = rng.range(-rotVar, rotVar);
            const flipped = rng.chance(0.5) ? 180 : 0;                         // <-- A long plant reads the same end on, and differently from behind
            const free    = rng.range(-180, 180);
            const yawDeg  = aligned ? heading + (kept ? 0 : turned + flipped) : free;   // <-- Not flipped: a clipped run's ends are behind and ahead, in that order

            const drawnSide = rng.range(-sideOffset, sideOffset);
            const side = kept ? 0 : drawnSide;
            let px, py, pz, finalYaw;
            let wallNormal = null;
            if (isWallPath && spot.wallNormal) {
                wallNormal = spot.wallNormal;
                // OFFSET ALONG THE WALL FACE PERPENDICULAR TO THE 3D PATH TANGENT
                let sx = wallNormal[1] * spot.tz - wallNormal[2] * spot.ty;
                let sy = wallNormal[2] * spot.tx - wallNormal[0] * spot.tz;
                let sz = wallNormal[0] * spot.ty - wallNormal[1] * spot.tx;
                const sLen = Math.hypot(sx, sy, sz);
                if (sLen > 1e-6) {
                    sx /= sLen; sy /= sLen; sz /= sLen;
                } else {
                    const b = Na__VegBrush__WallBasis(wallNormal);
                    sx = b.ux; sy = b.uy; sz = b.uz;
                }
                px = spot.x + sx * side;
                py = spot.y + sy * side;
                pz = spot.z + sz * side;
                finalYaw = Na__VegBrush__WallYawDeg(wallNormal);
            } else {
                px = spot.x - spot.dz * side + spot.dx * along;
                py = spot.y;
                pz = spot.z + spot.dx * side + spot.dz * along;
                finalYaw = Na__VegPath__NeatYaw(yawDeg);
            }

            const plant = {
                Vegetation__Plop__Uid        : path.Vegetation__Path__Uid + '-' + String(number + 1).padStart(3, '0'),
                Vegetation__Plop__AssetId    : item.assetId,
                Vegetation__Plop__Seed       : Math.floor(rng.next() * 1000000000),
                Vegetation__Plop__PositionMm : [Math.round(px), Math.round(py), Math.round(pz)],
                Vegetation__Plop__YawDeg     : finalYaw,
                Vegetation__Plop__SizeMm     : [Math.round(widthMm), Math.round(depthMm), Math.round(heightMm)],
                Vegetation__Plop__PathUid    : path.Vegetation__Path__Uid
            };
            if (zoom !== 1) plant.Vegetation__Plop__Scale = Math.round(zoom * 1000) / 1000;
            if (ends) plant.Vegetation__Plop__Ends = ends;
            if (wallNormal) plant.Vegetation__Plop__WallNormal = wallNormal;

            // CHANGED BY HAND | After every draw, so what follows does not depend on this
            const change = changes ? changes[String(number + 1)] : null;
            if (change) {
                const other = change.Vegetation__PlantChange__AssetId && recipeOf ? recipeOf(change.Vegetation__PlantChange__AssetId) : null;
                if (other) {
                    const clipped = other.Asset__Placement && other.Asset__Placement.Placement__Clipped === true;
                    const otherScale  = clipped ? 1 : drawnScale;
                    const otherHigher = clipped ? 1 : drawnHigher;
                    const otherSize   = other.Asset__Size;
                    plant.Vegetation__Plop__AssetId = change.Vegetation__PlantChange__AssetId;
                    plant.Vegetation__Plop__SizeMm  = [
                        Math.round(otherSize.Size__WidthMm * otherScale),
                        Math.round(depthFit > 0 ? depthFit / zoom : otherSize.Size__DepthMm * otherScale),
                        Math.round((heightFit > 0 ? heightFit / zoom : otherSize.Size__HeightMm) * otherScale * otherHigher)
                    ];
                    delete plant.Vegetation__Plop__Ends;
                }
                if (change.Vegetation__PlantChange__Scale > 0) {
                    const hand = Math.round(zoom * change.Vegetation__PlantChange__Scale * 1000) / 1000;
                    if (hand !== 1) plant.Vegetation__Plop__Scale = hand;
                    else delete plant.Vegetation__Plop__Scale;
                }
            }
            if (!(change && change.Vegetation__PlantChange__Removed === true)) plants.push(plant);

            at += span;
            number++;
        }
        return plants;
    }
    // ------------------------------------------------------------


    // FUNCTION | How Far a Screen-Free Point Is from a Line, and Where the Nearest Is
    // ------------------------------------------------------------
    // Which of a path's given points does a new point belong between? Measured in plan
    // for ground paths, or in full 3D when is3D is true (vertical climbing wall paths).
    // ------------------------------------------------------------
    function Na__VegPath__InsertIndex(pointsMm, point, is3D) {
        let best = 1, bestSq = Infinity;
        for (let i = 1; i < pointsMm.length; i++) {
            const a = pointsMm[i - 1], b = pointsMm[i];
            const ex = b[0] - a[0], ey = is3D ? (b[1] - a[1]) : 0, ez = b[2] - a[2];
            const lengthSq = ex * ex + ey * ey + ez * ez;
            const dot = (point[0] - a[0]) * ex + (is3D ? (point[1] - a[1]) * ey : 0) + (point[2] - a[2]) * ez;
            const t = lengthSq > 0 ? Math.max(0, Math.min(1, dot / lengthSq)) : 0;
            const nx = a[0] + ex * t - point[0];
            const ny = is3D ? (a[1] + ey * t - point[1]) : 0;
            const nz = a[2] + ez * t - point[2];
            const distanceSq = nx * nx + ny * ny + nz * nz;
            if (distanceSq < bestSq) { bestSq = distanceSq; best = i; }
        }
        return best;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Path Model API
    // ------------------------------------------------------------
    export {
        Na__VegPath__Line,
        Na__VegPath__AtDistance,
        Na__VegPath__SetPlantScale,
        Na__VegPath__PlantsFor,
        Na__VegPath__InsertIndex
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
