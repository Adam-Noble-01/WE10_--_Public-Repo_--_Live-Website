// =============================================================================
// TRUEVISION3D - TEST - DISTANCE CULLING - FLOOR BANDS
// =============================================================================
//
// FILE       : Na__Test__DistanceCullingFloorBands__.test.mjs
// NAMESPACE  : Na__Test
// MODULE     : Distance Culling Floor Bands Test
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Prove the floor bands find each level of each slab, close the gaps under walls but keep the stairwell open, and hide an item only when the floor really stands between it and the camera
// CREATED    : 14-Dec-2026
//
// DESCRIPTION:
// - The module imports nothing, so it runs here exactly as the app runs it.
//   Node reads the app's .js modules as CommonJS, so the module is copied to
//   a temporary .mjs first.
// - THE FIXTURE is a small two-storey house in metres, three.js axes (Y up):
//   a ground slab at 0 facing up, and a first floor slab 10 m by 8 m, its
//   soffit at 2.45 m facing down and its top at 2.70 m facing up, built as
//   two rooms with a 150 mm gap between them (under a wall), a stairwell
//   2 m by 3 m cut out of it, and a raised platform at 2.85 m in one corner
//   (the case that keeps each level its own band).
//
// USAGE:
//     node 80__Testing__PrototypeEnvironment/Na__Test__DistanceCullingFloorBands__.test.mjs
//
//   Exit 0 = every check passed. Exit 1 = at least one did not.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 0.0.1
// - Written with the floor bands (TrueVision3D v2.190.27).
//
// =============================================================================

import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';


// -----------------------------------------------------------------------------
// REGION | The Module Under Test
// -----------------------------------------------------------------------------

    const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
    const SYSTEM     = resolve(SCRIPT_DIR, '..', '02__Src__AppModules', '05__RenderPipeline');
    const SCRATCH    = mkdtempSync(join(tmpdir(), 'na-floorbands-'));
    copyFileSync(join(SYSTEM, 'Na__RenderEffect__DistanceCulling__FloorBands__.js'), join(SCRATCH, 'FloorBands.mjs'));
    const bands = await import(pathToFileURL(join(SCRATCH, 'FloorBands.mjs')).href);

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Checks and Fixture
// -----------------------------------------------------------------------------

    let failures = 0;
    function check(name, passed, detail) {
        if (!passed) failures++;
        console.log((passed ? '  PASS  ' : '  FAIL  ') + name + ((!passed && detail !== undefined) ? '  -> ' + JSON.stringify(detail) : ''));
    }

    // FIXTURE | A level rectangle as two triangles (x0..x1, z0..z1 at height y),
    // wound so its front faces up (up true) or down (up false)
    function level(out, x0, z0, x1, z1, y, up) {
        if (up) {
            out.push(x0, y, z0,  x1, y, z1,  x1, y, z0);
            out.push(x0, y, z0,  x0, y, z1,  x1, y, z1);
        } else {
            out.push(x0, y, z0,  x1, y, z0,  x1, y, z1);
            out.push(x0, y, z0,  x1, y, z1,  x0, y, z1);
        }
    }

    // FIXTURE | A slab: its soffit facing down and its top facing up
    function slab(out, x0, z0, x1, z1, soffit, top) {
        level(out, x0, z0, x1, z1, soffit, false);
        level(out, x0, z0, x1, z1, top, true);
    }

    // FIXTURE | First floor: two rooms (x 0..4.925 and 5.075..10, z 0..8) with
    // a 150 mm gap at x 4.925..5.075, and a stairwell at x 6..8, z 0..3 cut
    // out of the right room (the stairwell meets the slab's front edge).
    const firstFloor = [];
    slab(firstFloor, 0,     0, 4.925, 8, 2.45, 2.70);                    // <-- Left room
    slab(firstFloor, 5.075, 0, 6,     8, 2.45, 2.70);                    // <-- Right room, left of the stairwell
    slab(firstFloor, 8,     0, 10,    8, 2.45, 2.70);                    // <-- Right room, right of the stairwell
    slab(firstFloor, 6,     3, 8,     8, 2.45, 2.70);                    // <-- Right room, behind the stairwell
    level(firstFloor, 8.5, 6.5, 10, 8, 2.85, true);                      // <-- Raised platform, 2.25 m2, in the back right corner
    firstFloor.push(0, 0, 0,  0, 2.45, 0,  0, 2.45, 8);                  // <-- A wall face: vertical, so it makes no band

    const groundFloor = [];
    level(groundFloor, -1, -1, 11, 9, 0, true);

    const options = { cellSize: 0.1, gapClose: 0.4, levelTolerance: 0.03, minBandArea: 2 };
    const all     = firstFloor.concat(groundFloor);
    const up      = bands.Na__FloorBands__Build(all, Object.assign({ facing: 'up' },   options));
    const down    = bands.Na__FloorBands__Build(all, Object.assign({ facing: 'down' }, options));
    const both    = bands.Na__FloorBands__Build(all, options);
    const ground  = up[0];
    const top     = up[1];
    const raised  = up[2];
    const soffit  = down[0];

    const box = (minX, minY, minZ, maxX, maxY, maxZ) => ({ minX, minY, minZ, maxX, maxY, maxZ });
    const MARGIN = 0.2;
    const hiddenBy = (camera, item) => [ground, top, raised, soffit].some((band) => band && bands.Na__FloorBands__IsBehind(band, camera[0], camera[1], camera[2], item, MARGIN));

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Bands
// -----------------------------------------------------------------------------

    check('facing up: the ground slab, the first floor top and the raised platform',
        up.length === 3 && up.every((b) => b.facing === 'up'), up.map((b) => [b.minY, b.maxY]));
    check('facing down: the first floor soffit alone',
        down.length === 1 && down[0].facing === 'down', down.map((b) => [b.minY, b.maxY]));
    check('either facing: all four levels', both.length === 4, both.map((b) => [b.minY, b.maxY]));
    check('the levels are 0, 2.70, 2.85 up and 2.45 down',
        ground && ground.minY === 0 && top && top.minY === 2.70 && top.maxY === 2.70 && raised && raised.minY === 2.85 && soffit && soffit.minY === 2.45);
    check('a 100 mm cell', top && Math.abs(top.cell - 0.1) < 1e-12, top && top.cell);
    // The map's floor: 80 m2 less the 6 m2 stairwell, with the 0.15 x 8 m gap closed: 74 m2
    check('the soffit map calls 74 m2 floor (gap closed, stairwell open)', soffit && Math.abs(soffit.solidArea - 74) < 1.0, soffit && soffit.solidArea);
    check('a level under 2 m2 is no band', bands.Na__FloorBands__Build(all, Object.assign({}, options, { minBandArea: 3 })).length === 3);

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Openings
// -----------------------------------------------------------------------------

    check('the stairwell is open',                bands.Na__FloorBands__HasOpening(soffit, 6.5, 0.5, 7.5, 2.5) === true);
    check('the middle of the left room is floor', bands.Na__FloorBands__HasOpening(soffit, 1, 2, 3, 6) === false);
    check('the gap under the wall is closed',     bands.Na__FloorBands__HasOpening(soffit, 4.8, 4, 5.2, 6) === false);
    check('past the slab edge is open',           bands.Na__FloorBands__HasOpening(soffit, 9.5, 4, 10.5, 5) === true);
    check('an unreadable rectangle is open',      bands.Na__FloorBands__HasOpening(soffit, NaN, 0, 1, 1) === true);

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Behind a Floor
// -----------------------------------------------------------------------------

    // Camera downstairs at eye height, in the left room
    const below = [2, 1.6, 4];
    check('downstairs: a vase upstairs in the left room is hidden',
        hiddenBy(below, box(1, 2.70, 6, 1.4, 3.1, 6.4)) === true);
    check('downstairs: it is the soffit that hides it, not the top',
        bands.Na__FloorBands__IsBehind(soffit, ...below, box(1, 2.70, 6, 1.4, 3.1, 6.4), MARGIN) === true &&
        bands.Na__FloorBands__IsBehind(top,    ...below, box(1, 2.70, 6, 1.4, 3.1, 6.4), MARGIN) === false);
    check('downstairs under the stairwell: a vase upstairs beside it stays (seen up the stairwell)',
        hiddenBy([7, 1.6, 1.5], box(8.05, 2.70, 3.05, 8.3, 3.1, 3.3)) === false);
    check('downstairs in the left room: the same vase is hidden (the slab behind the stairwell is in the way)',
        hiddenBy(below, box(8.05, 2.70, 3.05, 8.3, 3.1, 3.3)) === true);
    check('downstairs: a picture high on the stairwell wall stays (seen up the stairwell)',
        hiddenBy([7, 1.6, 1.5], box(6.9, 3.8, 3.1, 7.1, 4.4, 3.15)) === false);
    check('downstairs: a lamp downstairs is not the floor\'s to hide',
        hiddenBy(below, box(3, 0, 3, 3.3, 1.5, 3.3)) === false);
    check('downstairs: a tall plant through the slab\'s depth stays',
        hiddenBy(below, box(1, 2.0, 1, 1.4, 3.0, 1.4)) === false);

    // Camera upstairs at eye height, in the left room
    const above = [2, 4.3, 4];
    check('upstairs: a cushion downstairs under solid floor is hidden',
        hiddenBy(above, box(1, 0.4, 6, 1.5, 0.8, 6.5)) === true);
    check('upstairs: the hall downstairs seen down the stairwell stays',
        hiddenBy([7, 4.3, 4], box(6.8, 0, 1.0, 7.2, 1.0, 1.4)) === false);
    check('upstairs: a rug on the floor stays, though the platform is higher (one band per level)',
        hiddenBy(above, box(1, 2.70, 5, 3, 2.72, 7)) === false);
    check('upstairs: a mat under the platform\'s top is hidden by the platform',
        hiddenBy([9, 4.3, 5], box(9.0, 2.70, 7.0, 9.5, 2.72, 7.5)) === true);

    // Camera between the soffit and the top (on the stair, inside the slab's depth)
    check('on the stair, inside the slab\'s depth: nothing upstairs is hidden',
        hiddenBy([7, 2.6, 1.5], box(1, 2.70, 6, 1.4, 3.1, 6.4)) === false);
    check('on the stair, inside the slab\'s depth: nothing downstairs is hidden',
        hiddenBy([7, 2.6, 1.5], box(1, 0.4, 6, 1.5, 0.8, 6.5)) === false);

    // Camera outside, in the garden at eye height, in front of the house
    check('garden: a picture near the front of the first floor stays (seen through the window)',
        hiddenBy([2, 1.6, -4], box(1.8, 3.4, 0.3, 2.2, 4.0, 0.35)) === false);
    check('garden: a vase deep in the first floor is hidden',
        hiddenBy([2, 1.6, -1], box(2, 2.70, 6, 2.3, 3.0, 6.3)) === true);

    // A lone face hides only from the side it faces
    const loneTop = bands.Na__FloorBands__Build([], options);
    check('nothing built from nothing', loneTop.length === 0);
    check('the top faces up, so from below it hides nothing',
        bands.Na__FloorBands__IsBehind(top, ...below, box(1, 2.9, 6, 1.4, 3.1, 6.4), MARGIN) === false);
    check('the soffit faces down, so from above it hides nothing',
        bands.Na__FloorBands__IsBehind(soffit, ...above, box(1, 0.4, 6, 1.5, 0.8, 6.5), MARGIN) === false);

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Limits
// -----------------------------------------------------------------------------

    const wide  = [];
    level(wide, 0, 0, 300, 20, 5, true);
    const coarse = bands.Na__FloorBands__Build(wide, options)[0];
    check('a 300 m band takes a coarser cell (no more than 1,024 a side)', coarse && coarse.cell > 0.1 && coarse.w <= 1024 + 2 * 4, coarse && [coarse.cell, coarse.w]);
    check('walls alone make no band', bands.Na__FloorBands__Build([0, 0, 0, 0, 3, 0, 0, 3, 5], options).length === 0);

// endregion -------------------------------------------------------------------


rmSync(SCRATCH, { recursive: true, force: true });
console.log(failures === 0 ? '\nALL PASSED' : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
