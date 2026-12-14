// =============================================================================
// TRUEVISION3D - DISTANCE CULLING - FLOOR BANDS
// =============================================================================
//
// FILE      : Na__RenderEffect__DistanceCulling__FloorBands__.js
// NAMESPACE : Na__FloorBands
// MODULE    : DistanceCulling FloorBands (pure logic leaf)
// AUTHOR    : Adam Noble - Noble Architecture
// PURPOSE   : Plan maps of solid floor, so the distance culling can hide
//             decor that a floor stands between it and the camera
// CREATED   : 14-Dec-2026
//
// DESCRIPTION:
// - WHAT A BAND IS. The level faces of one floor category at one height,
//   facing one way: a slab's top (facing up) and its soffit (facing down)
//   are two bands. Heights within LevelTolerance of each other are one
//   level. Keeping each level apart is what keeps the rule exact: a rug on a
//   floor that is raised somewhere else can never count as under it.
// - THE PLAN MAP. Each band is laid on a plan grid (100 mm cells, coarser only
//   past 1,024 cells a side) marking where its faces cover. Gaps narrower than
//   GapClose are then closed (a dilate, then an erode of the same size), so
//   the strips under walls and between room finishes count as floor, and only
//   real openings stay open: the stairwell, a void, everything past the
//   slab's edge.
// - THE QUESTION. An integral image of the open cells answers "is there any
//   opening in this plan rectangle?" in four reads, whatever its size.
// - THE RULE (IsBehind). A band facing up hides from a camera above it; a band
//   facing down hides from a camera below it (the face the camera sees, so a
//   lone face seen from its back hides nothing). The item must lie wholly
//   beyond the band. Every line of sight from the camera to the item then
//   crosses the band inside the rectangle spanned by the lines to the box's
//   eight corners (seen from a point, a box projects to the hull of its
//   corners). If that rectangle, widened by EdgeMargin, holds no opening, the
//   floor hides the whole item. Anything less certain stays shown: the rule
//   only hides what cannot be seen.
// - Pure logic: no DOM and no three.js, so Node runs it exactly as the app
//   does (80__Testing__PrototypeEnvironment/Na__Test__DistanceCullingFloorBands__.test.mjs).
//
// INTEGRATION:
// - Na__RenderEffect__DistanceCulling__.js gathers each floor category's
//   triangles in world space (three.js axes, Y up, scene units, wound so the
//   rendered front face is counter-clockwise), calls Na__FloorBands__Build on
//   every registration, once for each facing, and Na__FloorBands__IsBehind
//   for each decor item each frame.
//
// -----
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.27)
// - Initial version: a band for each level and facing, plan maps with narrow
//   gaps closed, the rectangle question and the behind-a-floor rule.
//
// =============================================================================


// #Region ---
// REGION | Module Constants
// -----

    // MODULE CONSTANTS | Face Selection and Grid Limits
    // ------------------------------------------------------------
    const Na__FloorBands__MinNormalY  = 0.7;                             // <-- A face counts as floor within about 45 degrees of level
    const Na__FloorBands__MaxCells    = 1024;                            // <-- Most cells a side; a larger band takes a coarser cell
    const Na__FloorBands__InsideEps   = 1e-9;                            // <-- A cell centre on a face's edge counts as covered
    // ------------------------------------------------------------

// endregion ----


// #Region ---
// REGION | Grid Helpers
// -----

    // HELPER FUNCTION | Integral Image of a Grid (Sum of Every Cell Above and Left)
    // ------------------------------------------------------------
    // Returns a (w + 1) x (h + 1) table, so the sum over cells i0..i1, j0..j1
    // is four reads (see SumInRect). invert counts the zero cells instead.
    // ------------------------------------------------------------
    function Na__FloorBands__Integral(grid, w, h, invert) {
        const stride = w + 1;
        const table  = new Int32Array(stride * (h + 1));
        for (let j = 0; j < h; j++) {
            let rowSum = 0;
            for (let i = 0; i < w; i++) {
                const value = grid[j * w + i] ? 1 : 0;
                rowSum += invert ? 1 - value : value;
                table[(j + 1) * stride + (i + 1)] = table[j * stride + (i + 1)] + rowSum;
            }
        }
        return table;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Sum of an Integral Image Over Cells i0..i1, j0..j1 (Inclusive)
    // ------------------------------------------------------------
    function Na__FloorBands__SumInRect(table, w, i0, j0, i1, j1) {
        const stride = w + 1;
        return table[(j1 + 1) * stride + (i1 + 1)]
             - table[j0 * stride + (i1 + 1)]
             - table[(j1 + 1) * stride + i0]
             + table[j0 * stride + i0];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Dilate a Grid by a Square of Radius r Cells
    // ------------------------------------------------------------
    function Na__FloorBands__Dilate(grid, w, h, r) {
        const table = Na__FloorBands__Integral(grid, w, h, false);
        const out   = new Uint8Array(w * h);
        for (let j = 0; j < h; j++) {
            const j0 = Math.max(0, j - r);
            const j1 = Math.min(h - 1, j + r);
            for (let i = 0; i < w; i++) {
                const i0 = Math.max(0, i - r);
                const i1 = Math.min(w - 1, i + r);
                out[j * w + i] = Na__FloorBands__SumInRect(table, w, i0, j0, i1, j1) > 0 ? 1 : 0;
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Erode a Grid by a Square of Radius r Cells
    // ------------------------------------------------------------
    // A cell stays only when its whole square is set; a square that runs past
    // the grid's edge is not whole, so the edge erodes (the grid is padded, so
    // that never reaches a face's own cells).
    // ------------------------------------------------------------
    function Na__FloorBands__Erode(grid, w, h, r) {
        const table = Na__FloorBands__Integral(grid, w, h, false);
        const out   = new Uint8Array(w * h);
        const whole = (2 * r + 1) * (2 * r + 1);
        for (let j = r; j < h - r; j++) {
            for (let i = r; i < w - r; i++) {
                out[j * w + i] = Na__FloorBands__SumInRect(table, w, i - r, j - r, i + r, j + r) === whole ? 1 : 0;
            }
        }
        return out;
    }
    // ------------------------------------------------------------

// endregion ----


// #Region ---
// REGION | Band Building
// -----

    // HELPER FUNCTION | Build One Band's Plan Map From Its Triangles
    // ------------------------------------------------------------
    // positions holds 9 numbers a triangle (ax, ay, az, bx, by, bz, cx, cy, cz);
    // triangles lists the ones in this band. Returns null when nothing usable.
    // ------------------------------------------------------------
    function Na__FloorBands__BuildOne(positions, triangles, cellSize, gapClose, facing) {
        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        let area = 0;

        for (const t of triangles) {
            const o = t * 9;
            for (let v = 0; v < 9; v += 3) {
                const x = positions[o + v], y = positions[o + v + 1], z = positions[o + v + 2];
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
                if (z < minZ) minZ = z;
                if (z > maxZ) maxZ = z;
            }
            const ax = positions[o],     az = positions[o + 2];
            const bx = positions[o + 3], bz = positions[o + 5];
            const cx = positions[o + 6], cz = positions[o + 8];
            area += Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) * 0.5;   // <-- Plan area of the face
        }
        if (!Number.isFinite(minX) || !Number.isFinite(minZ)) return null;

        // GRID | Cell size, closing radius and padding (the padding keeps every
        // closing window inside the grid, so a face's own cells never erode)
        const extent = Math.max(maxX - minX, maxZ - minZ);
        const cell   = Math.max(cellSize, extent / Na__FloorBands__MaxCells);
        const radius = gapClose > 0 ? Math.ceil(gapClose / (2 * cell)) : 0;     // <-- A gap of 2 x radius cells closes
        const pad    = radius + 1;
        const x0     = minX - pad * cell;
        const z0     = minZ - pad * cell;
        const w      = Math.ceil((maxX - minX) / cell) + 1 + 2 * pad;
        const h      = Math.ceil((maxZ - minZ) / cell) + 1 + 2 * pad;

        // RASTER | Mark the cells whose centres a face covers
        let solid = new Uint8Array(w * h);
        for (const t of triangles) {
            const o  = t * 9;
            const ax = positions[o],     az = positions[o + 2];
            const bx = positions[o + 3], bz = positions[o + 5];
            const cx = positions[o + 6], cz = positions[o + 8];
            const d  = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
            if (Math.abs(d) < 1e-12) continue;                           // <-- No plan area (an edge-on sliver)

            const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / cell));
            const i1 = Math.min(w - 1, Math.floor((Math.max(ax, bx, cx) - x0) / cell));
            const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / cell));
            const j1 = Math.min(h - 1, Math.floor((Math.max(az, bz, cz) - z0) / cell));

            for (let j = j0; j <= j1; j++) {
                const pz = z0 + (j + 0.5) * cell;
                for (let i = i0; i <= i1; i++) {
                    const px = x0 + (i + 0.5) * cell;
                    const l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / d;
                    const l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / d;
                    if (l1 >= -Na__FloorBands__InsideEps && l2 >= -Na__FloorBands__InsideEps && (1 - l1 - l2) >= -Na__FloorBands__InsideEps) {
                        solid[j * w + i] = 1;
                    }
                }
            }
        }

        // CLOSE | Fill gaps narrower than gapClose (under walls, between finishes)
        if (radius > 0) {
            solid = Na__FloorBands__Erode(Na__FloorBands__Dilate(solid, w, h, radius), w, h, radius);
        }

        let solidCells = 0;
        for (let k = 0; k < solid.length; k++) solidCells += solid[k];

        return {
            facing    : facing,                                          // <-- 'up', 'down' or 'both'
            minX, minY, minZ, maxX, maxY, maxZ,
            area      : area,                                            // <-- Plan area of its faces
            solidArea : solidCells * cell * cell,                        // <-- Plan area the map calls floor
            x0        : x0,
            z0        : z0,
            cell      : cell,
            w         : w,
            h         : h,
            solid     : solid,                                           // <-- Kept for inspection pictures
            openSum   : Na__FloorBands__Integral(solid, w, h, true)      // <-- Integral image of the open cells
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Floor Bands of One Floor Category
    // ------------------------------------------------------------
    // positions : flat world-space triangles, 9 numbers each (three.js axes,
    //             Y up, scene units, front face counter-clockwise).
    // options   : { cellSize, gapClose, levelTolerance, minBandArea, facing }
    //             in scene units (minBandArea in square units); facing 'up'
    //             keeps the faces whose front looks up, 'down' the ones that
    //             look down, 'both' (the default) either.
    // Faces steeper than about 45 degrees are left out (slab edges, steps'
    // risers). Returns the bands bottom to top.
    // ------------------------------------------------------------
    function Na__FloorBands__Build(positions, options) {
        if (!positions || positions.length < 9) return [];

        const cellSize       = options && options.cellSize       > 0  ? options.cellSize       : 0.1;
        const gapClose       = options && options.gapClose       >= 0 ? options.gapClose       : 0.4;
        const levelTolerance = options && options.levelTolerance >= 0 ? options.levelTolerance : 0.03;
        const minBandArea    = options && options.minBandArea    >= 0 ? options.minBandArea    : 2;
        const facing         = options && (options.facing === 'up' || options.facing === 'down') ? options.facing : 'both';

        // LEVEL FACES | Keep the near-horizontal triangles facing the asked way, with their mean height
        const kept  = [];
        const meanY = [];
        const count = Math.floor(positions.length / 9);
        for (let t = 0; t < count; t++) {
            const o  = t * 9;
            const ux = positions[o + 3] - positions[o], uy = positions[o + 4] - positions[o + 1], uz = positions[o + 5] - positions[o + 2];
            const vx = positions[o + 6] - positions[o], vy = positions[o + 7] - positions[o + 1], vz = positions[o + 8] - positions[o + 2];
            const nx = uy * vz - uz * vy;
            const ny = uz * vx - ux * vz;
            const nz = ux * vy - uy * vx;
            const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
            if (!(length > 0)) continue;                                 // <-- Degenerate
            const level = ny / length;                                   // <-- 1 faces straight up, -1 straight down
            if (facing === 'up'   && level <  Na__FloorBands__MinNormalY) continue;
            if (facing === 'down' && level > -Na__FloorBands__MinNormalY) continue;
            if (facing === 'both' && Math.abs(level) < Na__FloorBands__MinNormalY) continue;
            kept.push(t);
            meanY.push((positions[o + 1] + positions[o + 4] + positions[o + 7]) / 3);
        }
        if (kept.length === 0) return [];

        // LEVELS | Sort by height and split wherever neighbours are more than levelTolerance apart
        const order    = kept.map((_, k) => k).sort((a, b) => meanY[a] - meanY[b]);
        const clusters = [];
        let current    = null;
        let lastY      = -Infinity;
        for (const k of order) {
            if (!current || meanY[k] - lastY > levelTolerance) {
                current = [];
                clusters.push(current);
            }
            current.push(kept[k]);
            lastY = meanY[k];
        }

        const bands = [];
        for (const cluster of clusters) {
            const band = Na__FloorBands__BuildOne(positions, cluster, cellSize, gapClose, facing);
            if (band && band.area >= minBandArea) bands.push(band);      // <-- A hearth or a step is no floor
        }
        return bands;
    }
    // ------------------------------------------------------------

// endregion ----


// #Region ---
// REGION | Queries
// -----

    // FUNCTION | Is There Any Opening in a Plan Rectangle?
    // ------------------------------------------------------------
    // A rectangle reaching past the band's map is open there (past the slab's
    // edge). Anything unreadable answers true: open is the safe answer.
    // ------------------------------------------------------------
    function Na__FloorBands__HasOpening(band, minX, minZ, maxX, maxZ) {
        const i0 = Math.floor((minX - band.x0) / band.cell);
        const i1 = Math.floor((maxX - band.x0) / band.cell);
        const j0 = Math.floor((minZ - band.z0) / band.cell);
        const j1 = Math.floor((maxZ - band.z0) / band.cell);
        if (!(i0 >= 0 && j0 >= 0 && i1 < band.w && j1 < band.h && i0 <= i1 && j0 <= j1)) return true;
        return Na__FloorBands__SumInRect(band.openSum, band.w, i0, j0, i1, j1) > 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does This Band Hide the Whole Box From the Camera?
    // ------------------------------------------------------------
    // box: { minX, minY, minZ, maxX, maxY, maxZ } in world units. margin
    // widens the rectangle, so an item by an opening's edge stays shown.
    // Allocates nothing: it runs for each decor item every frame.
    // ------------------------------------------------------------
    function Na__FloorBands__IsBehind(band, camX, camY, camZ, box, margin) {
        const fromAbove = camY > band.maxY && box.maxY <= band.minY && band.facing !== 'down';
        const fromBelow = camY < band.minY && box.minY >= band.maxY && band.facing !== 'up';
        if (!fromAbove && !fromBelow) return false;                      // <-- Same side, or the item reaches into the band

        // Every corner lies beyond the band, so each line from the camera
        // crosses both of the band's levels between the camera and the corner.
        const levels = band.minY === band.maxY ? 1 : 2;
        let rMinX = Infinity, rMinZ = Infinity, rMaxX = -Infinity, rMaxZ = -Infinity;
        for (let corner = 0; corner < 8; corner++) {
            const px = (corner & 1) ? box.maxX : box.minX;
            const py = (corner & 2) ? box.maxY : box.minY;
            const pz = (corner & 4) ? box.maxZ : box.minZ;
            const dy = py - camY;                                        // <-- Never 0: the camera is past the band, the corner beyond it
            for (let level = 0; level < levels; level++) {
                const t = ((level === 0 ? band.minY : band.maxY) - camY) / dy;
                const x = camX + t * (px - camX);
                const z = camZ + t * (pz - camZ);
                if (x < rMinX) rMinX = x;
                if (x > rMaxX) rMaxX = x;
                if (z < rMinZ) rMinZ = z;
                if (z > rMaxZ) rMaxZ = z;
            }
        }

        const pad = margin > 0 ? margin : 0;
        return !Na__FloorBands__HasOpening(band, rMinX - pad, rMinZ - pad, rMaxX + pad, rMaxZ + pad);
    }
    // ------------------------------------------------------------

// endregion ----


// #Region ---
// REGION | Module Exports
// -----

    // MODULE EXPORTS | Floor Bands API
    // ------------------------------------------------------------
    export {
        Na__FloorBands__Build,
        Na__FloorBands__HasOpening,
        Na__FloorBands__IsBehind
    };
    // ------------------------------------------------------------

// endregion ----
