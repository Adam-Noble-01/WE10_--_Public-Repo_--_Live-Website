// =============================================================================
// TRUEVISION3D - TEST - SECTION CUT CAP GEOMETRY AND 2D POLYGON UNION
// =============================================================================
//
// FILE       : Na__Test__SectionCutCap__.test.mjs
// NAMESPACE  : Na__Test
// MODULE     : Section Cut Cap Geometry Test
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Prove Na__SectionCut__CapGeometry__ and Na__SectionCut__CapPolygonOps__
//              produce exact boolean-style caps with zero phantom bridge triangles
//              across flush solids, overlapping doors/screens, T-junctions,
//              corner-touching bowties, hollow voids with islands, mirrored
//              components, reversed-normal solids, dangling fins, large world
//              offsets, and vertical elevation cuts
// CREATED    : 30-Nov-2026
//
// USAGE:
//     node 80__Testing__PrototypeEnvironment/Na__Test__SectionCutCap__.test.mjs
//
//   Exit 0 = every check passed. Exit 1 = at least one did not.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.0.0
// - Initial suite written alongside Na__SectionCut__CapPolygonOps__.js and
//   Na__SectionCut__CapGeometry__.js v2.0.0.
//
// =============================================================================

import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';


// -----------------------------------------------------------------------------
// REGION | Load Shipped Modules Against Real Vendored Three.js and Clipper2
// -----------------------------------------------------------------------------

    const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
    const APP_ROOT   = resolve(SCRIPT_DIR, '..');
    const SECT_DIR   = resolve(APP_ROOT, '02__Src__AppModules', '41__System__SectionCutEngine');
    const THREE_URL  = pathToFileURL(resolve(APP_ROOT, '04__Lib__ThirdParty__VersionLocked', '01__Vendor__ThreeJs__v0.184.0', 'build', 'three.module.js')).href;
    const CLIPPER_URL = pathToFileURL(resolve(APP_ROOT, '04__Lib__ThirdParty__VersionLocked', '03__Vendor__Clipper2Js__v0.9.0', 'fesm2020', 'clipper2-js.mjs')).href;
    const SCRATCH    = mkdtempSync(join(tmpdir(), 'na-sectcap-'));

    // Rewrite only the relative vendor/import-map specifiers so the exact shipped
    // modules run directly under Node with zero stubs.
    const opsSrc = readFileSync(join(SECT_DIR, 'Na__SectionCut__CapPolygonOps__.js'), 'utf8')
        .replace("'../../04__Lib__ThirdParty__VersionLocked/03__Vendor__Clipper2Js__v0.9.0/fesm2020/clipper2-js.mjs'", "'" + CLIPPER_URL + "'");
    writeFileSync(join(SCRATCH, 'Na__SectionCut__CapPolygonOps__.mjs'), opsSrc, 'utf8');

    const capSrc = readFileSync(join(SECT_DIR, 'Na__SectionCut__CapGeometry__.js'), 'utf8')
        .replace("from 'three';", "from '" + THREE_URL + "';")
        .replace("from './Na__SectionCut__CapPolygonOps__.js';", "from './Na__SectionCut__CapPolygonOps__.mjs';");
    writeFileSync(join(SCRATCH, 'Na__SectionCut__CapGeometry__.mjs'), capSrc, 'utf8');

    const THREE = await import(THREE_URL);
    const OPS   = await import(pathToFileURL(join(SCRATCH, 'Na__SectionCut__CapPolygonOps__.mjs')).href);
    const CAP   = await import(pathToFileURL(join(SCRATCH, 'Na__SectionCut__CapGeometry__.mjs')).href);

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Test Helpers (3D Solid Builders + Cap Verification)
// -----------------------------------------------------------------------------

    let passed = 0;
    let failed = 0;
    function check(name, ok, detail) {
        if (ok) {
            passed++;
            console.log('  PASS  ' + name);
            return;
        }
        failed++;
        console.error('  FAIL  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail) : ''));
    }

    function near(actual, expected, tol = 1e-3) {
        return Math.abs(actual - expected) <= tol;
    }

    // Build an axis-aligned solid box from [x0..x1] x [y0..y1] x [z0..z1]
    function makeBox(x0, x1, y0, y1, z0, z1) {
        const geom = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
        const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
        mesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
        mesh.updateMatrixWorld(true);
        return mesh;
    }

    // Build a hollow rectangular tube (outer box minus inner void, single closed solid)
    function makeHollowTube(outerMinX, outerMaxX, innerMinX, innerMaxX, y0, y1, outerMinZ, outerMaxZ, innerMinZ, innerMaxZ) {
        const shape = new THREE.Shape();
        shape.moveTo(outerMinX, outerMinZ);
        shape.lineTo(outerMaxX, outerMinZ);
        shape.lineTo(outerMaxX, outerMaxZ);
        shape.lineTo(outerMinX, outerMaxZ);
        shape.closePath();

        const hole = new THREE.Path();
        hole.moveTo(innerMinX, innerMinZ);
        hole.lineTo(innerMinX, innerMaxZ);
        hole.lineTo(innerMaxX, innerMaxZ);
        hole.lineTo(innerMaxX, innerMinZ);
        hole.closePath();
        shape.holes.push(hole);

        const geom = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false });
        // ExtrudeGeometry extrudes along +Z from XY; rotateX(+PI/2) maps (x, y_shape, z_ext) -> (x, -z_ext, y_shape)
        geom.rotateX(Math.PI * 0.5);
        geom.translate(0, y1, 0);
        const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
        mesh.updateMatrixWorld(true);
        return mesh;
    }

    // Sum total 3D area of capPositions Float32Array
    function totalCapArea(capPositions) {
        if (!capPositions) return 0;
        let area = 0;
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
        const ab = new THREE.Vector3(), ac = new THREE.Vector3(), cr = new THREE.Vector3();
        for (let i = 0; i < capPositions.length; i += 9) {
            a.set(capPositions[i],     capPositions[i + 1], capPositions[i + 2]);
            b.set(capPositions[i + 3], capPositions[i + 4], capPositions[i + 5]);
            c.set(capPositions[i + 6], capPositions[i + 7], capPositions[i + 8]);
            ab.subVectors(b, a);
            ac.subVectors(c, a);
            cr.crossVectors(ab, ac);
            area += cr.length() * 0.5;
        }
        return area;
    }

    // Check whether ANY cap triangle covers a world (x, z) point on a horizontal plan cut
    function pointCoveredByCapXZ(capPositions, px, pz) {
        if (!capPositions) return false;
        for (let i = 0; i < capPositions.length; i += 9) {
            const ax = capPositions[i],     az = capPositions[i + 2];
            const bx = capPositions[i + 3], bz = capPositions[i + 5];
            const cx = capPositions[i + 6], cz = capPositions[i + 8];
            const d1 = ((px - bx) * (az - bz)) - ((ax - bx) * (pz - bz));
            const d2 = ((px - cx) * (bz - cz)) - ((bx - cx) * (pz - cz));
            const d3 = ((px - ax) * (cz - az)) - ((cx - ax) * (pz - az));
            const hasNeg = (d1 < -1e-7) || (d2 < -1e-7) || (d3 < -1e-7);
            const hasPos = (d1 >  1e-7) || (d2 >  1e-7) || (d3 >  1e-7);
            if (!(hasNeg && hasPos)) return true;
        }
        return false;
    }

    function runPlanCut(meshes, cutY = 1.8) {
        const root = new THREE.Group();
        for (const m of meshes) root.add(m);
        root.updateMatrixWorld(true);
        const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), cutY);
        return CAP.Na__SectCap__ComputeSectionGeometry(root, plane);
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Test Cases
// -----------------------------------------------------------------------------

    console.log('TrueVision3D - Section cut cap geometry and 2D polygon union');

    // 1. FLUSH SIDE-BY-SIDE SOLIDS (Exact SK02 architrave-touching-wall bug)
    {
        const wall       = makeBox(0.0, 3.0, 0, 3, 0.0, 0.22);   // 0.66 m^2
        const architrave = makeBox(3.0, 3.06, 0, 3, 0.0, 0.02);  // 0.0012 m^2, flush at x=3.0
        const res = runPlanCut([wall, architrave]);
        const area = totalCapArea(res.capPositions);
        check('1. flush architrave + wall merges into 1 outer loop with exact area',
            res.loopCount === 1 && near(area, 0.6612, 1e-3),
            { loopCount: res.loopCount, area });
        check('1b. flush architrave + wall leaves open space empty',
            !pointCoveredByCapXZ(res.capPositions, 3.03, 0.15));
    }

    // 2. L-WALL + EMBEDDED SHOWER SCREEN + OPEN DOOR LEAF (Exact SK02 Store & Shower bugs)
    {
        // L-shaped room walls: bottom wall [0..3] x [0..0.2], right wall [2.8..3.0] x [0.2..3.0]
        const wallBottom   = makeBox(0.0, 3.0, 0, 3, 0.0, 0.2);          // 0.60 m^2
        const wallRight    = makeBox(2.8, 3.0, 0, 3, 0.2, 3.0);          // 0.56 m^2
        // Open door leaf sticking into the empty room, overlapping right wall by 5 mm at hinge
        const openDoorLeaf = makeBox(2.75, 2.805, 0, 3, 1.9, 2.75);      // 0.055 x 0.85 = 0.04675 (overlap 0.005 x 0.85 = 0.00425)
        // Glass shower screen sticking into room from bottom wall, overlapping by 10 mm
        const showerGlass  = makeBox(0.9, 0.92, 0, 3, 0.19, 1.4);        // 0.02 x 1.21 = 0.0242 (overlap 0.02 x 0.01 = 0.0002)

        const expectedArea = 0.60 + 0.56 + (0.05 * 0.85) + (0.02 * 1.20); // 1.2265 m^2
        const res = runPlanCut([wallBottom, wallRight, openDoorLeaf, showerGlass]);
        const area = totalCapArea(res.capPositions);
        check('2. L-wall + overlapping open door + embedded shower screen produces exact union area',
            res.loopCount === 1 && near(area, expectedArea, 2e-3),
            { loopCount: res.loopCount, area, expectedArea });
        check('2b. empty store room space between open door and bottom wall stays 100% clear',
            !pointCoveredByCapXZ(res.capPositions, 2.5, 1.0)
            && !pointCoveredByCapXZ(res.capPositions, 2.7, 1.5)
            && !pointCoveredByCapXZ(res.capPositions, 2.0, 2.0));
        check('2c. empty shower tray space beside glass screen stays 100% clear',
            !pointCoveredByCapXZ(res.capPositions, 0.4, 0.8)
            && !pointCoveredByCapXZ(res.capPositions, 1.5, 0.8));
        check('2d. door leaf and shower screen interiors ARE filled',
            pointCoveredByCapXZ(res.capPositions, 2.77, 2.3)
            && pointCoveredByCapXZ(res.capPositions, 0.91, 0.8));
    }

    // 3. T-JUNCTION WALLS (Partial collinear edge overlap -> zero internal seam)
    {
        const extWall  = makeBox(0.0, 4.0, 0, 3, 0.0, 0.3);              // 1.20 m^2
        const studWall = makeBox(1.8, 1.9, 0, 3, 0.3, 2.3);              // 0.20 m^2
        const res = runPlanCut([extWall, studWall]);
        const area = totalCapArea(res.capPositions);
        const outlineSegCount = res.outlinePositions ? res.outlinePositions.length / 6 : 0;
        check('3. T-junction walls union into 1 clean 8-edge polygon with exact area',
            res.loopCount === 1 && outlineSegCount === 8 && near(area, 1.40, 1e-3),
            { loopCount: res.loopCount, outlineSegCount, area });
    }

    // 4. CORNER-TOUCHING BOWTIE SOLIDS (Shared vertex branch junction)
    {
        const boxA = makeBox(0.0, 1.0, 0, 3, 0.0, 1.0);                  // 1.0 m^2
        const boxB = makeBox(1.0, 2.0, 0, 3, 1.0, 2.0);                  // 1.0 m^2
        const res = runPlanCut([boxA, boxB]);
        const area = totalCapArea(res.capPositions);
        check('4. corner-touching bowtie splits into 2 clean loops with exact area',
            res.loopCount === 2 && near(area, 2.0, 1e-3),
            { loopCount: res.loopCount, area });
        check('4b. bowtie empty quadrants stay empty',
            !pointCoveredByCapXZ(res.capPositions, 0.5, 1.5)
            && !pointCoveredByCapXZ(res.capPositions, 1.5, 0.5));
    }

    // 5. HOLLOW CAVITY WALL + SOLID COLUMN INSIDE VOID
    {
        const hollowWall = makeHollowTube(0.0, 4.0, 1.0, 3.0, 0, 3, 0.0, 4.0, 1.0, 3.0); // 16 - 4 = 12 m^2
        const column     = makeBox(1.75, 2.25, 0, 3, 1.75, 2.25);                        // 0.25 m^2 inside void
        const res = runPlanCut([hollowWall, column]);
        const area = totalCapArea(res.capPositions);
        check('5. hollow wall + interior column produces 3 loops (outer, hole, island) and exact area 12.25 m^2',
            res.loopCount === 3 && near(area, 12.25, 2e-3),
            { loopCount: res.loopCount, area });
        check('5b. void stays empty while wall and interior column are filled',
            pointCoveredByCapXZ(res.capPositions, 0.5, 0.5)
            && !pointCoveredByCapXZ(res.capPositions, 1.3, 1.3)
            && pointCoveredByCapXZ(res.capPositions, 2.0, 2.0));
    }

    // 6. SOLID BURIED COMPLETELY INSIDE ANOTHER SOLID (Same outward winding)
    {
        const wall = makeBox(0.0, 1.0, 0, 3, 0.0, 1.0);                  // 1.0 m^2
        const post = makeBox(0.4, 0.6, 0, 3, 0.4, 0.6);                  // 0.04 m^2 inside wall
        const res = runPlanCut([wall, post]);
        const area = totalCapArea(res.capPositions);
        check('6. solid inside solid stays 1 solid outer loop (never punched as a fake hole)',
            res.loopCount === 1 && near(area, 1.0, 1e-3) && pointCoveredByCapXZ(res.capPositions, 0.5, 0.5),
            { loopCount: res.loopCount, area });
    }

    // 7. INSIDE-OUT / REVERSED-NORMAL SOLID AT DEPTH 0
    {
        const box = makeBox(0.0, 1.0, 0, 3, 0.0, 1.0);
        // Flip every triangle winding to simulate an inside-out SketchUp group
        const idx = box.geometry.index;
        for (let i = 0; i < idx.count; i += 3) {
            const b = idx.getX(i + 1);
            const c = idx.getX(i + 2);
            idx.setX(i + 1, c);
            idx.setX(i + 2, b);
        }
        const res = runPlanCut([box]);
        const area = totalCapArea(res.capPositions);
        check('7. standalone inside-out solid still fills as solid with exact area',
            res.loopCount === 1 && near(area, 1.0, 1e-3),
            { loopCount: res.loopCount, area });
    }

    // 8. DANGLING SINGLE-SIDED FIN TOUCHING CLOSED SOLID
    {
        const solid = makeBox(0.0, 1.0, 0, 3, 0.0, 1.0);
        const finGeom = new THREE.BufferGeometry();
        finGeom.setAttribute('position', new THREE.Float32BufferAttribute([
            1.0, 0.0, 1.0,   2.0, 0.0, 1.0,   2.0, 3.0, 1.0,
            1.0, 0.0, 1.0,   2.0, 3.0, 1.0,   1.0, 3.0, 1.0
        ], 3));
        const fin = new THREE.Mesh(finGeom, new THREE.MeshBasicMaterial());
        fin.updateMatrixWorld(true);
        const res = runPlanCut([solid, fin]);
        const area = totalCapArea(res.capPositions);
        check('8. dangling single-sided fin is pruned cleanly without breaking closed solid',
            res.loopCount === 1 && res.openChainCount > 0 && near(area, 1.0, 1e-3),
            { loopCount: res.loopCount, openChainCount: res.openChainCount, area });
    }

    // 9. NEGATIVE-DETERMINANT MIRRORED COMPONENT INSTANCE
    {
        const normalBox   = makeBox(0.0, 1.0, 0, 3, 0.0, 1.0);           // [0..1] x [0..1]
        const mirroredBox = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 1), new THREE.MeshBasicMaterial());
        mirroredBox.scale.set(-1, 1, 1);                                 // det = -1!
        mirroredBox.position.set(-0.5, 1.5, 0.5);                        // [-1..0] x [0..1], flush at x=0
        mirroredBox.updateMatrixWorld(true);
        const res = runPlanCut([normalBox, mirroredBox]);
        const area = totalCapArea(res.capPositions);
        check('9. mirrored (det < 0) box restores outward normal and unions cleanly with adjacent box',
            res.loopCount === 1 && near(area, 2.0, 1e-3),
            { loopCount: res.loopCount, area });
    }

    // 10. LARGE WORLD-COORDINATE OFFSET (Centering prevents integer overflow)
    {
        const ox = 500000.0;
        const oz = -300000.0;
        const boxA = makeBox(ox, ox + 2.0, 0, 3, oz, oz + 1.0);
        const boxB = makeBox(ox + 1.0, ox + 3.0, 0, 3, oz, oz + 1.0);
        const res = runPlanCut([boxA, boxB]);
        const area = totalCapArea(res.capPositions);
        check('10. huge world-coordinate site offset stays exact without integer overflow',
            res.loopCount === 1 && near(area, 3.0, 2e-3),
            { loopCount: res.loopCount, area });
    }

    // 11. VERTICAL ELEVATION SECTION PLANE (normal = (0, 0, -1))
    {
        const root = new THREE.Group();
        root.add(makeBox(0.0, 3.0, 0.0, 2.5, -1.0, 1.0));                // 3.0 x 2.5 = 7.5 m^2
        root.add(makeBox(2.5, 4.0, 0.0, 2.5, -1.0, 1.0));                // overlaps 0.5 x 2.5 -> total 4.0 x 2.5 = 10.0 m^2
        root.updateMatrixWorld(true);
        const vertPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.0);
        const res = CAP.Na__SectCap__ComputeSectionGeometry(root, vertPlane);
        const area = totalCapArea(res.capPositions);
        check('11. vertical elevation section plane unions overlapping solids cleanly',
            res.loopCount === 1 && near(area, 10.0, 2e-3),
            { loopCount: res.loopCount, area });
    }

    // 12. STRICT INTERIOR POINT HELPER ON CONCAVE U-SHAPE
    {
        const uShape = [
            { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 8, y: 10 },
            { x: 8, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 10 }, { x: 0, y: 10 }
        ];
        const pt = OPS.Na__SectCapOps__StrictInteriorPoint(uShape);
        check('12. StrictInteriorPoint returns a strictly interior point for concave U-shape',
            pt !== null && OPS.Na__SectCapOps__PointInLoopWhere(pt.x, pt.y, uShape) === 1,
            pt);
    }

    rmSync(SCRATCH, { recursive: true, force: true });

    console.log('\nResult: ' + passed + ' passed, ' + failed + ' failed.');
    process.exit(failed > 0 ? 1 : 0);

// endregion -------------------------------------------------------------------
