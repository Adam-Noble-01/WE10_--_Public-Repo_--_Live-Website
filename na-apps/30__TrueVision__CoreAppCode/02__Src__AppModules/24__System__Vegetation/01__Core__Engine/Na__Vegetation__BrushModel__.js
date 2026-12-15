// =============================================================================
// TRUEVISION3D - VEGETATION - BRUSH MODEL
// =============================================================================
//
// FILE       : Na__Vegetation__BrushModel__.js
// NAMESPACE  : Na__VegBrush
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The sums behind mixing plants: drawing an asset from a palette by its
//              probability, keeping plants apart, and making one brushed plant's record
// CREATED    : 04-Nov-2026
//
// DESCRIPTION:
// - Adam, 04-Nov-2026: "creates a pallette and you can assign proibability for the items
//   in the selection so you can mix and match and brush the vegetation."
// - A WEIGHT IS NOT A PERCENTAGE UNTIL IT IS SHOWN. Items keep whatever numbers they were
//   given, and the share of each is its weight over the total, so one slider can move
//   without the others having to.
// - NO THREE.JS AND NO PAGE, like the rest of this folder, so the draws can be counted in
//   Node: weights hold over a thousand draws, and spacing holds.
//
// FRAMES:
// - Integer mm in three.js axes, as every saved value is. Only X and Z are read for
//   spacing: plants a storey apart are not neighbours, and the caller says so.
//
// INTEGRATION:
// - Used by ./Na__Vegetation__PathModel__.js and ../20__System__Tools/Na__Vegetation__BushTool__.js.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.3.0 (ValeVision3D v2.99.55)
// - Wall-surface support: IsWallNormal, NormalArray, WallBasis, WallYawDeg, optional 3D
//   voxel spacing in CreateSpacing(cellMm, is3D) for vertically stacked wall vines, and
//   optional wallNormal argument in MakePlop.
//
// 15-Dec-2026 - Version 1.2.0 (ValeVision3D v2.99.45)
// - Radial brush falloff (FalloffWeight, CoreRadiusMm, EffectiveAreaFactor, EffectiveWidthFactor),
//   falloff-aware SpotInDisc, ExpectedCountPerStamp and PreviewSpots for the graphic brush widget.
//
// 04-Nov-2026 - Version 1.1.0 (ValeVision3D v2.86.0)
// - A brushed plant saves the brush's plant scale times its palette item's, with no draw changed.
//
// 04-Nov-2026 - Version 1.0.0 (ValeVision3D v2.85.0)
// - Initial build: Stage 6 of ValeVision__PLAN__VegetationSystem__.md.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Drawing from a Palette
// -----------------------------------------------------------------------------

    // FUNCTION | Each Item's Share of a Palette, as a Percentage
    // ------------------------------------------------------------
    // items: [{ weight }]. All at nothing gives even shares, which is what such a
    // palette would draw.
    // ------------------------------------------------------------
    function Na__VegBrush__SharesOf(items) {
        let total = 0;
        items.forEach((item) => { total += Math.max(0, item.weight || 0); });
        return items.map((item) => (total > 0 ? (Math.max(0, item.weight || 0) / total) * 100 : 100 / Math.max(1, items.length)));
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw One Item by Its Weight
    // ------------------------------------------------------------
    // r is a number from 0 up to but not including 1, from the caller's seeded
    // generator, so the same seed draws the same item. Null from an empty palette.
    // ------------------------------------------------------------
    function Na__VegBrush__DrawItem(items, r) {
        if (!items || items.length === 0) return null;
        let total = 0;
        items.forEach((item) => { total += Math.max(0, item.weight || 0); });
        if (total <= 0) return items[Math.min(items.length - 1, Math.floor(r * items.length))];
        let left = r * total;
        for (let i = 0; i < items.length; i++) {
            left -= Math.max(0, items[i].weight || 0);
            if (left < 0) return items[i];
        }
        return items[items.length - 1];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Keeping Plants Apart
// -----------------------------------------------------------------------------

    // FUNCTION | A Grid That Answers "Is Anything Too Close to Here?"
    // ------------------------------------------------------------
    // Without it every candidate would be checked against every plant, and a stroke
    // over a thousand of them would stutter. minMm may differ from call to call, so the
    // search reaches as many cells as it needs. When is3D is true (wall vines), spacing
    // uses a 3D voxel grid and true Euclidean distance so plants stack cleanly up a wall.
    // ------------------------------------------------------------
    function Na__VegBrush__CreateSpacing(cellMm, is3D) {
        const cell  = Math.max(50, cellMm || 500);
        const cells = new Map();
        const use3D = is3D === true;
        const key2D = (ix, iz) => ix + ':' + iz;
        const key3D = (ix, iy, iz) => ix + ':' + iy + ':' + iz;

        function add(x, y, z) {
            const key = use3D
                ? key3D(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell))
                : key2D(Math.floor(x / cell), Math.floor(z / cell));
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push(x, y, z);
        }

        function isFree(x, y, z, minMm, reachYMm) {
            const reach = Math.ceil(minMm / cell);
            const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
            const minSq = minMm * minMm;
            if (use3D) {
                for (let ix = cx - reach; ix <= cx + reach; ix++) {
                    for (let iy = cy - reach; iy <= cy + reach; iy++) {
                        for (let iz = cz - reach; iz <= cz + reach; iz++) {
                            const list = cells.get(key3D(ix, iy, iz));
                            if (!list) continue;
                            for (let k = 0; k < list.length; k += 3) {
                                const dx = list[k] - x, dy = list[k + 1] - y, dz = list[k + 2] - z;
                                if (dx * dx + dy * dy + dz * dz < minSq) return false;
                            }
                        }
                    }
                }
                return true;
            }
            for (let ix = cx - reach; ix <= cx + reach; ix++) {
                for (let iz = cz - reach; iz <= cz + reach; iz++) {
                    const list = cells.get(key2D(ix, iz));
                    if (!list) continue;
                    for (let k = 0; k < list.length; k += 3) {
                        if (Math.abs(list[k + 1] - y) > reachYMm) continue;    // <-- Another storey is not a neighbour
                        const dx = list[k] - x, dz = list[k + 2] - z;
                        if (dx * dx + dz * dz < minSq) return false;
                    }
                }
            }
            return true;
        }

        return { add, isFree };
    }
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Wall Surface Thresholds
    // ------------------------------------------------------------
    const Na__VegBrush__WALL_MAX_ABS_NY = 0.50;                                // <-- Surfaces tilted >= 60 deg from horizontal accept wall vines
    const Na__VegBrush__WALL_SAME_DOT   = 0.72;                                // <-- Normal dot threshold (~44 deg) for staying on the same wall face
    // ------------------------------------------------------------


    // FUNCTION | Normalise a 3D Normal Vector to Rounded [nx, ny, nz], or Null
    // ------------------------------------------------------------
    function Na__VegBrush__NormalArray(normal) {
        if (!normal) return null;
        const x = Array.isArray(normal) ? normal[0] : normal.x;
        const y = Array.isArray(normal) ? normal[1] : normal.y;
        const z = Array.isArray(normal) ? normal[2] : normal.z;
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
        const len = Math.hypot(x, y, z);
        if (!(len > 1e-6)) return null;
        const round4 = (n) => Math.round((n / len) * 10000) / 10000;
        return [round4(x), round4(y), round4(z)];
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Surface Normal Steep Enough to Be a Wall?
    // ------------------------------------------------------------
    function Na__VegBrush__IsWallNormal(normal) {
        const n = Na__VegBrush__NormalArray(normal);
        return !!(n && Math.abs(n[1]) <= Na__VegBrush__WALL_MAX_ABS_NY);
    }
    // ------------------------------------------------------------


    // FUNCTION | Right-Handed Tangent Frame on a Wall (+Z Outward Normal, +Y Up Along Wall)
    // ------------------------------------------------------------
    // Matches Na__VegBuild__WallBasis so overlays, wall patches, line paths and rendered
    // vines share the exact same tangent basis on every facade.
    // ------------------------------------------------------------
    function Na__VegBrush__WallBasis(normal) {
        const n = Na__VegBrush__NormalArray(normal) || [0, 0, 1];
        const nx = n[0], ny = n[1], nz = n[2];
        let ux = nz, uy = 0, uz = -nx;
        const uLen = Math.hypot(ux, uz);
        if (uLen > 1e-6) {
            ux /= uLen; uz /= uLen;
        } else {
            ux = 1; uy = 0; uz = 0;
        }
        const vx = ny * uz - nz * uy;
        const vy = nz * ux - nx * uz;
        const vz = nx * uy - ny * ux;
        return { ux, uy, uz, vx, vy, vz, nx, ny, nz };
    }
    // ------------------------------------------------------------


    // FUNCTION | Yaw in Degrees Facing Local +Z Outward Along a Wall Normal
    // ------------------------------------------------------------
    function Na__VegBrush__WallYawDeg(normal) {
        const n = Na__VegBrush__NormalArray(normal) || [0, 0, 1];
        return Math.round((Math.atan2(n[0], n[2]) * 180) / Math.PI);
    }
    // ------------------------------------------------------------


    // FUNCTION | Clamp a Falloff Percentage to 0..100
    // ------------------------------------------------------------
    function Na__VegBrush__ClampFalloff(falloffPercent) {
        const value = Number(falloffPercent);
        if (!Number.isFinite(value) || value <= 0) return 0;
        if (value >= 100) return 100;
        return Math.round(value);
    }
    // ------------------------------------------------------------


    // FUNCTION | Inner Full-Density Core Radius of a Soft Brush, in Mm
    // ------------------------------------------------------------
    // At 0% falloff the core is the whole disc; at 100% the core is a point at the centre.
    // ------------------------------------------------------------
    function Na__VegBrush__CoreRadiusMm(radiusMm, falloffPercent) {
        const share = Na__VegBrush__ClampFalloff(falloffPercent) / 100;
        return Math.max(0, (radiusMm || 0) * (1 - share));
    }
    // ------------------------------------------------------------


    // FUNCTION | Cosine Density Weight at Normalised Distance u (0..1) from Brush Centre
    // ------------------------------------------------------------
    // Returns 1 inside the solid core [0, 1 - f], then tapers smoothly with zero slope at
    // both ends down to 0 at the outer edge u = 1.
    // ------------------------------------------------------------
    function Na__VegBrush__FalloffWeight(normDist, falloffPercent) {
        if (normDist <= 0) return 1;
        if (normDist >= 1) return 0;
        const falloff = Na__VegBrush__ClampFalloff(falloffPercent) / 100;
        if (falloff <= 0) return 1;
        const core = 1 - falloff;
        if (normDist <= core) return 1;
        const t = (normDist - core) / falloff;
        return 0.5 * (1 + Math.cos(Math.PI * t));
    }
    // ------------------------------------------------------------


    // FUNCTION | Fraction of Disc Area Carrying Full Density Under Cosine Falloff
    // ------------------------------------------------------------
    // Analytical integral of 2 * u * w(u) over [0, 1], so the core stays at the user's
    // configured density while the feathered skirt tapers naturally toward zero.
    // ------------------------------------------------------------
    function Na__VegBrush__EffectiveAreaFactor(falloffPercent) {
        const f = Na__VegBrush__ClampFalloff(falloffPercent) / 100;
        if (f <= 0) return 1;
        const c = 1 - f;
        return (c * c) + (c * f) + (f * f * (0.5 - (2 / (Math.PI * Math.PI))));
    }
    // ------------------------------------------------------------


    // FUNCTION | Fraction of Brush Width Carrying Full Density Along a Swept Stroke
    // ------------------------------------------------------------
    // Analytical integral of w(u) over [0, 1]: c + 0.5 * f = 1 - 0.5 * f.
    // ------------------------------------------------------------
    function Na__VegBrush__EffectiveWidthFactor(falloffPercent) {
        const f = Na__VegBrush__ClampFalloff(falloffPercent) / 100;
        return 1 - (0.5 * f);
    }
    // ------------------------------------------------------------


    // FUNCTION | Expected Plant Count for One Stationary Brush Stamp
    // ------------------------------------------------------------
    function Na__VegBrush__ExpectedCountPerStamp(radiusMm, densityPerSquareM, falloffPercent) {
        const rM = Math.max(0, (radiusMm || 0) / 1000);
        const d  = Math.max(0, densityPerSquareM || 0);
        return d * Math.PI * rM * rM * Na__VegBrush__EffectiveAreaFactor(falloffPercent);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Spot in a Disc, Offset from Its Centre, Respecting Optional Radial Falloff
    // ------------------------------------------------------------
    // With falloffPercent = 0 this makes the exact two draws (angle, r) as v1.0.0.
    // With falloffPercent > 0 it rejection-samples the radial density w(u) so spots crowd
    // naturally in the core and thin smoothly toward the outer edge.
    // ------------------------------------------------------------
    function Na__VegBrush__SpotInDisc(rng, radiusMm, falloffPercent) {
        const falloff = Na__VegBrush__ClampFalloff(falloffPercent);
        if (falloff <= 0) {
            const angle = rng.angle();
            const r     = Math.sqrt(rng.next()) * radiusMm;                    // <-- The root keeps it even: otherwise the centre crowds
            return { dx : Math.cos(angle) * r, dz : Math.sin(angle) * r, normDist : radiusMm > 0 ? r / radiusMm : 0 };
        }
        let u = 0;
        for (let tries = 0; tries < 32; tries++) {
            const candidate = Math.sqrt(rng.next());
            if (rng.next() <= Na__VegBrush__FalloffWeight(candidate, falloff)) {
                u = candidate;
                break;
            }
            u = candidate;
        }
        const angle = rng.angle();
        const r     = u * radiusMm;
        return { dx : Math.cos(angle) * r, dz : Math.sin(angle) * r, normDist : u };
    }
    // ------------------------------------------------------------


    // FUNCTION | Deterministic Sample Stamp Layout for the Graphic Brush Preview
    // ------------------------------------------------------------
    // Uses the same falloff and spacing rules as the live tool so the preview reflects
    // real plant footprints, spacing limits and feathering. No three.js, no DOM.
    // ------------------------------------------------------------
    function Na__VegBrush__PreviewSpots(options) {
        const rng       = options.rng;
        const radiusMm  = Math.max(50, options.radiusMm || 900);
        const falloff   = Na__VegBrush__ClampFalloff(options.falloffPercent);
        const density   = Math.max(0, options.densityPerSquareM || 0.9);
        const minGapMm  = Math.max(50, options.minSpacingMm || 650);
        const scale     = options.plantScale > 0 ? options.plantScale : 1;
        const items     = Array.isArray(options.items) ? options.items : [];
        const maxSpots  = options.maxSpots > 0 ? options.maxSpots : 48;
        const expected  = Na__VegBrush__ExpectedCountPerStamp(radiusMm, density, falloff);
        const target    = Math.min(maxSpots, Math.max(expected >= 0.35 ? 1 : 0, Math.round(expected)));
        const spacing   = Na__VegBrush__CreateSpacing(minGapMm);
        const spots     = [];

        for (let i = 0; i < target; i++) {
            for (let attempt = 0; attempt < 8; attempt++) {
                const spot = Na__VegBrush__SpotInDisc(rng, radiusMm, falloff);
                if (!spacing.isFree(spot.dx, 0, spot.dz, minGapMm, 1000)) continue;
                spacing.add(spot.dx, 0, spot.dz);
                const picked = items.length > 0 ? Na__VegBrush__DrawItem(items, rng.next()) : null;
                const itemScale = picked && picked.scale > 0 ? picked.scale : 1;
                const baseWidth = picked && picked.widthMm > 0 ? picked.widthMm : 720;
                const baseDepth = picked && picked.depthMm > 0 ? picked.depthMm : baseWidth;
                const canopyRadiusMm = Math.max(90, ((baseWidth + baseDepth) * 0.25) * itemScale * scale);
                spots.push({
                    dxMm           : spot.dx,
                    dzMm           : spot.dz,
                    canopyRadiusMm : canopyRadiusMm,
                    normDist       : spot.normDist,
                    assetIndex     : picked && Number.isFinite(picked.index) ? picked.index : 0
                });
                break;
            }
        }

        return {
            spots         : spots,
            expectedCount : expected,
            coreRadiusMm  : Na__VegBrush__CoreRadiusMm(radiusMm, falloff)
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | One Brushed Plant
// -----------------------------------------------------------------------------

    // FUNCTION | Make the Saved Record of One Brushed Plant
    // ------------------------------------------------------------
    // item: { assetId, scale, recipe }. brush: the tool's block. point: [x, y, z] in mm.
    // Scale variation changes the plant's size and never its scallops: the builder fits
    // centres, not radii, so the line language holds. Plant scale is the whole plant.
    // ------------------------------------------------------------
    function Na__VegBrush__MakePlop(item, point, brush, rng, uid, strokeUid, wallNormal) {
        const size  = item.recipe.Asset__Size;
        const vary  = (brush.Vegetation__Brush__ScaleVariationPercent || 0) / 100;
        const scale = 1 + rng.range(-vary, vary);
        const turn  = brush.Vegetation__Brush__RotationVariationDeg || 0;
        const zoom  = (brush.Vegetation__Brush__PlantScale > 0 ? brush.Vegetation__Brush__PlantScale : 1) * (item.scale > 0 ? item.scale : 1);
        const drawnYaw = Math.round(rng.range(-turn, turn));
        const wn    = wallNormal ? Na__VegBrush__NormalArray(wallNormal) : null;
        const plop  = {
            Vegetation__Plop__Uid        : uid,
            Vegetation__Plop__AssetId    : item.assetId,
            Vegetation__Plop__Seed       : Math.floor(rng.next() * 1000000000),
            Vegetation__Plop__PositionMm : point.map(Math.round),
            Vegetation__Plop__YawDeg     : wn ? Na__VegBrush__WallYawDeg(wn) : drawnYaw,
            Vegetation__Plop__SizeMm     : [size.Size__WidthMm, size.Size__DepthMm, size.Size__HeightMm].map((mm) => Math.round(mm * scale)),
            Vegetation__Plop__StrokeUid  : strokeUid
        };
        if (zoom !== 1) plop.Vegetation__Plop__Scale = Math.round(zoom * 1000) / 1000;
        if (wn) plop.Vegetation__Plop__WallNormal = wn;
        return plop;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Brush Model API
    // ------------------------------------------------------------
    export {
        Na__VegBrush__SharesOf,
        Na__VegBrush__DrawItem,
        Na__VegBrush__CreateSpacing,
        Na__VegBrush__WALL_SAME_DOT,
        Na__VegBrush__NormalArray,
        Na__VegBrush__IsWallNormal,
        Na__VegBrush__WallBasis,
        Na__VegBrush__WallYawDeg,
        Na__VegBrush__ClampFalloff,
        Na__VegBrush__CoreRadiusMm,
        Na__VegBrush__FalloffWeight,
        Na__VegBrush__EffectiveAreaFactor,
        Na__VegBrush__EffectiveWidthFactor,
        Na__VegBrush__ExpectedCountPerStamp,
        Na__VegBrush__SpotInDisc,
        Na__VegBrush__PreviewSpots,
        Na__VegBrush__MakePlop
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
