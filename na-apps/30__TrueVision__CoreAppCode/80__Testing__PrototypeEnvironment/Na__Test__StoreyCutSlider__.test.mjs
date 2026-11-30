// =============================================================================
// TRUEVISION3D - TEST - 3D STOREY CUT SLIDER STOPS
// =============================================================================
//
// FILE       : Na__Test__StoreyCutSlider__.test.mjs
// NAMESPACE  : Na__Test
// MODULE     : Storey Cut Slider Stops Test
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Prove the vertical storey cut slider builds ordered, equidistant
//              stops from authored and SketchUp-synced floor plan planes, uses
//              two-word Roof Level / Basement Level labels, maps per-storey
//              icon keys (including 2nd/3rd floors and future basements),
//              interpolates heights cleanly, snaps on release, and resolves
//              Doll's House scene bindings back to live stops
// CREATED    : 30-Nov-2026
//
// USAGE:
//     node 80__Testing__PrototypeEnvironment/Na__Test__StoreyCutSlider__.test.mjs
//
//   Exit 0 = every check passed. Exit 1 = at least one did not.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.1.0
// - Updated for equidistant vertical track fractions (i / (n - 1)), 'Roof Level'
//   and 'Basement Level' labels, Third Floor recognition, per-storey icon keys,
//   future Basement stop ordering, and FindMatchingStopIndex scene bindings.
//
// 30-Nov-2026 - Version 1.0.0
// - Written alongside Na__SectionCut__StoreyStops__.js.
//
// =============================================================================

import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';


// -----------------------------------------------------------------------------
// REGION | The Modules Under Test
// -----------------------------------------------------------------------------

    const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
    const SECTION    = resolve(SCRIPT_DIR, '..', '02__Src__AppModules', '41__System__SectionCutEngine');
    const PLANS      = resolve(SCRIPT_DIR, '..', '02__Src__AppModules', '42__System__FloorPlanViews');
    const SCRATCH    = mkdtempSync(join(tmpdir(), 'na-storeycut-'));

    copyFileSync(join(SECTION, 'Na__SectionCut__StoreyStops__.js'), join(SCRATCH, 'StoreyStops.mjs'));
    copyFileSync(join(PLANS,   'Na__FloorPlan__StoreyLevel__.js'),  join(SCRATCH, 'StoreyLevel.mjs'));

    const S = await import(pathToFileURL(join(SCRATCH, 'StoreyStops.mjs')).href);
    const L = await import(pathToFileURL(join(SCRATCH, 'StoreyLevel.mjs')).href);

    const LEVEL_SETUP = L.Na__FpLevel__Setup(null);
    const getCutMm    = (p) => (p.FloorPlan__FloorDatumMm || 0) + (p.FloorPlan__CutOffsetMm || 0);
    const getStorey   = (p) => L.Na__FpLevel__Resolve(p.FloorPlan__StoreyLevel, p.FloorPlan__Name, getCutMm(p), LEVEL_SETUP);

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Checks
// -----------------------------------------------------------------------------

    let failures = 0;
    function check(name, passed, detail) {
        if (!passed) failures++;
        console.log((passed ? '  PASS  ' : '  FAIL  ') + name + ((!passed && detail !== undefined) ? '  -> ' + JSON.stringify(detail) : ''));
    }

    console.log('TrueVision3D - 3D storey cut slider stops');

    // 1. EMPTY / DISABLED PROJECTS -> NO SLIDER
    check('no floor plans yields empty stop list', S.Na__StoreyStops__Build([]).length === 0);
    check('only disabled floor plans yields empty stop list', S.Na__StoreyStops__Build([
        { FloorPlan__Id : 'FloorPlan_001', FloorPlan__Name : 'Ground Floor Plan', FloorPlan__Enabled : false, FloorPlan__FloorDatumMm : 0, FloorPlan__CutOffsetMm : 1200 }
    ]).length === 0);
    check('roof plan alone with no floors below yields empty stop list', S.Na__StoreyStops__Build([
        { FloorPlan__Id : 'FloorPlan_001', FloorPlan__Name : 'Roof Plan', FloorPlan__Enabled : true, FloorPlan__FloorDatumMm : 0, FloorPlan__CutOffsetMm : 7000, FloorPlan__StoreyLevel : 'roof' }
    ], { getCutHeightMm : getCutMm, resolveStorey : getStorey }).length === 0);

    // 2. SK02 ASCOTT GARDENS (2 synced SketchUp plans, no Roof plan -> auto-appends Roof Level)
    const sk02Plans = [
        { FloorPlan__Id : 'sus_de02f1bd', FloorPlan__Name : 'TV33__PLAN__FirstFloor',  FloorPlan__Enabled : true, FloorPlan__Order : 2, FloorPlan__FloorDatumMm : 3290, FloorPlan__CutOffsetMm : 1200, Sync__Source : 'sketchup' },
        { FloorPlan__Id : 'sus_9726c08f', FloorPlan__Name : 'TV32__PLAN__GroundFloor', FloorPlan__Enabled : true, FloorPlan__Order : 1, FloorPlan__FloorDatumMm : 600,  FloorPlan__CutOffsetMm : 1200, Sync__Source : 'sketchup' }
    ];
    const sk02Stops = S.Na__StoreyStops__Build(sk02Plans, {
        getCutHeightMm : getCutMm,
        resolveStorey  : getStorey,
        buildingMaxYMm : 8100
    });
    check('SK02 builds three stops bottom-to-top: Ground Floor, First Floor, Roof Level',
        sk02Stops.map((s) => s.label).join(' | ') === 'Ground Floor | First Floor | Roof Level',
        sk02Stops.map((s) => s.label));
    check('SK02 heights follow the floor plan cuts plus building roof clearance',
        sk02Stops[0].cutHeightMm === 1800 && sk02Stops[1].cutHeightMm === 4490 && sk02Stops[2].cutHeightMm === 8500,
        sk02Stops.map((s) => s.cutHeightMm));
    check('SK02 top Roof Level stop is uncut and synthetic',
        sk02Stops[2].isUncut === true && sk02Stops[2].isSynthetic === true && sk02Stops[0].isUncut === false);
    check('SK02 opening stop is First Floor (one step down from Roof Level)',
        S.Na__StoreyStops__FindOpeningStopIndex(sk02Stops) === 1);
    check('SK02 track fractions are strictly equidistant: 0, 0.5, 1',
        sk02Stops[0].fraction === 0 && sk02Stops[1].fraction === 0.5 && sk02Stops[2].fraction === 1,
        sk02Stops.map((s) => s.fraction));
    check('SK02 icon keys map cleanly to ground, first, roof',
        sk02Stops.map((s) => s.iconKey).join(',') === 'ground,first,roof',
        sk02Stops.map((s) => s.iconKey));

    // 3. RB05 WEST FARM (4 authored plans including explicit Roof Plan -> no duplicate Roof Level)
    const rb05Plans = [
        { FloorPlan__Id : 'FloorPlan_001', FloorPlan__Name : 'Ground Floor Plan', FloorPlan__Enabled : true, FloorPlan__Order : 1, FloorPlan__FloorDatumMm : 0, FloorPlan__CutOffsetMm : 2000 },
        { FloorPlan__Id : 'FloorPlan_002', FloorPlan__Name : 'First Floor Plan',  FloorPlan__Enabled : true, FloorPlan__Order : 2, FloorPlan__FloorDatumMm : 0, FloorPlan__CutOffsetMm : 6000 },
        { FloorPlan__Id : 'FloorPlan_003', FloorPlan__Name : 'Second Floor Plan', FloorPlan__Enabled : true, FloorPlan__Order : 3, FloorPlan__FloorDatumMm : 0, FloorPlan__CutOffsetMm : 9250 },
        { FloorPlan__Id : 'FloorPlan_004', FloorPlan__Name : 'Roof Plan',         FloorPlan__Enabled : true, FloorPlan__Order : 4, FloorPlan__FloorDatumMm : 0, FloorPlan__CutOffsetMm : 11500 }
    ];
    const rb05Stops = S.Na__StoreyStops__Build(rb05Plans, {
        getCutHeightMm : getCutMm,
        resolveStorey  : getStorey,
        buildingMaxYMm : 10800
    });
    check('RB05 builds four stops without duplicating Roof Level',
        rb05Stops.map((s) => s.label).join(' | ') === 'Ground Floor | First Floor | Second Floor | Roof Level',
        rb05Stops.map((s) => s.label));
    check('RB05 explicit Roof Level stop settles uncut and preserves plan id',
        rb05Stops[3].isUncut === true && rb05Stops[3].isSynthetic === false && rb05Stops[3].planId === 'FloorPlan_004');
    check('RB05 track fractions are equidistant: 0, 0.3333, 0.6667, 1',
        rb05Stops[0].fraction === 0 && Math.abs(rb05Stops[1].fraction - 1 / 3) < 0.001
        && Math.abs(rb05Stops[2].fraction - 2 / 3) < 0.001 && rb05Stops[3].fraction === 1,
        rb05Stops.map((s) => s.fraction));
    check('RB05 opening stop is Second Floor with icon keys ground,first,second,roof',
        S.Na__StoreyStops__FindOpeningStopIndex(rb05Stops) === 2
        && rb05Stops.map((s) => s.iconKey).join(',') === 'ground,first,second,roof',
        rb05Stops.map((s) => s.iconKey));

    // 4. JW02 JUGGLES JOINT (single-storey bungalow: Ground + Roof Floor Plan)
    const jw02Plans = [
        { FloorPlan__Id : 'FloorPlan_001', FloorPlan__Name : 'Ground Floor Plan', FloorPlan__Enabled : true, FloorPlan__Order : 1, FloorPlan__FloorDatumMm : 0,    FloorPlan__CutOffsetMm : 1250, FloorPlan__StoreyLevel : 'ground' },
        { FloorPlan__Id : 'FloorPlan_002', FloorPlan__Name : 'Roof Floor Plan',   FloorPlan__Enabled : true, FloorPlan__Order : 2, FloorPlan__FloorDatumMm : 5700, FloorPlan__CutOffsetMm : 1200 }
    ];
    const jw02Stops = S.Na__StoreyStops__Build(jw02Plans, {
        getCutHeightMm : getCutMm,
        resolveStorey  : getStorey,
        buildingMaxYMm : 6200
    });
    check('JW02 cleans Roof Floor Plan to Roof Level and opens at Ground Floor',
        jw02Stops.map((s) => s.label).join(' | ') === 'Ground Floor | Roof Level' && S.Na__StoreyStops__FindOpeningStopIndex(jw02Stops) === 0,
        jw02Stops.map((s) => s.label));

    // 5. FULL 6-LEVEL BUILDING (Future Basement + Ground + 1st + 2nd + 3rd + Roof Level)
    const sixLevelPlans = [
        { FloorPlan__Id : 'Plan_B',  FloorPlan__Name : 'Basement Plan',     FloorPlan__Enabled : true, FloorPlan__Order : 1, FloorPlan__FloorDatumMm : -2700, FloorPlan__CutOffsetMm : 1200 },
        { FloorPlan__Id : 'Plan_GF', FloorPlan__Name : 'Ground Floor Plan', FloorPlan__Enabled : true, FloorPlan__Order : 2, FloorPlan__FloorDatumMm : 0,     FloorPlan__CutOffsetMm : 1200 },
        { FloorPlan__Id : 'Plan_1F', FloorPlan__Name : 'First Floor Plan',  FloorPlan__Enabled : true, FloorPlan__Order : 3, FloorPlan__FloorDatumMm : 2900,  FloorPlan__CutOffsetMm : 1200 },
        { FloorPlan__Id : 'Plan_2F', FloorPlan__Name : 'Second Floor Plan', FloorPlan__Enabled : true, FloorPlan__Order : 4, FloorPlan__FloorDatumMm : 5800,  FloorPlan__CutOffsetMm : 1200 },
        { FloorPlan__Id : 'Plan_3F', FloorPlan__Name : 'Third Floor Plan',  FloorPlan__Enabled : true, FloorPlan__Order : 5, FloorPlan__FloorDatumMm : 8700,  FloorPlan__CutOffsetMm : 1200 }
    ];
    const sixStops = S.Na__StoreyStops__Build(sixLevelPlans, {
        getCutHeightMm : getCutMm,
        resolveStorey  : getStorey,
        buildingMaxYMm : 13200
    });
    check('6-level building keeps Basement at bottom, recognises Third Floor, and appends Roof Level',
        sixStops.map((s) => s.label).join(' | ') === 'Basement Level | Ground Floor | First Floor | Second Floor | Third Floor | Roof Level',
        sixStops.map((s) => s.label));
    check('6-level building assigns all 6 canonical icon keys in order',
        sixStops.map((s) => s.iconKey).join(',') === 'basement,ground,first,second,third,roof',
        sixStops.map((s) => s.iconKey));
    check('6-level building spaces all 6 stops equidistantly (0, 0.2, 0.4, 0.6, 0.8, 1)',
        sixStops.map((s) => s.fraction).join(',') === '0,0.2,0.4,0.6,0.8,1',
        sixStops.map((s) => s.fraction));

    // 6. PS01 GENERIC NAMES + CUSTOM DEV MENU PLAN + DEDUPLICATION
    const customPlans = [
        { FloorPlan__Id : 'FloorPlan_001', FloorPlan__Name : 'Floor Plan 1',   FloorPlan__Enabled : true, FloorPlan__Order : 1, FloorPlan__FloorDatumMm : 0,    FloorPlan__CutOffsetMm : 1600 },
        { FloorPlan__Id : 'sus_dup',       FloorPlan__Name : 'TV32__PLAN__GF', FloorPlan__Enabled : true, FloorPlan__Order : 2, FloorPlan__FloorDatumMm : 420,  FloorPlan__CutOffsetMm : 1200, Sync__Source : 'sketchup' },
        { FloorPlan__Id : 'FloorPlan_002', FloorPlan__Name : 'Mezzanine Plan', FloorPlan__Enabled : true, FloorPlan__Order : 3, FloorPlan__FloorDatumMm : 1800, FloorPlan__CutOffsetMm : 1100 }
    ];
    const customStops = S.Na__StoreyStops__Build(customPlans, {
        getCutHeightMm : getCutMm,
        resolveStorey  : getStorey,
        buildingMaxYMm : 7200
    });
    check('deduplicates plans within 50 mm and keeps authored over synced',
        customStops.length === 3 && customStops[0].planId === 'FloorPlan_001',
        customStops.map((s) => ({ id : s.id, label : s.label, h : s.cutHeightMm })));
    check('generic Floor Plan 1 maps to Ground Floor, Mezzanine trims Plan, and top is Roof Level',
        customStops[0].label === 'Ground Floor' && customStops[1].label === 'Mezzanine' && customStops[2].label === 'Roof Level',
        customStops.map((s) => s.label));

    // 7. INTERPOLATION, INVERSE AND NEAREST-STOP SNAP
    const midFrac   = (sk02Stops[0].fraction + sk02Stops[1].fraction) / 2;
    const midHeight = S.Na__StoreyStops__FractionToHeightMm(sk02Stops, midFrac);
    check('midpoint fraction (0.25) interpolates midway between Ground and First cut heights',
        midFrac === 0.25 && Math.abs(midHeight - Math.round((1800 + 4490) / 2)) <= 2,
        { midFrac, midHeight });
    check('exact stop heights round-trip back to their equidistant stop fractions',
        Math.abs(S.Na__StoreyStops__HeightMmToFraction(sk02Stops, 4490) - 0.5) < 0.0002);
    check('snap finds Ground Floor near bottom, First Floor near 0.5, Roof Level near top',
        S.Na__StoreyStops__FindNearestStop(sk02Stops, 0.05).index === 0
        && S.Na__StoreyStops__FindNearestStop(sk02Stops, 0.54).index === 1
        && S.Na__StoreyStops__FindNearestStop(sk02Stops, 0.92).index === 2);

    // 8. SCENE BINDING MATCHING (Doll's House scene states)
    check('matches SK02 Dollhouse Ground Floor binding by storeyKey',
        S.Na__StoreyStops__FindMatchingStopIndex(sk02Stops, { StoreyCut__Enabled : true, StoreyCut__StoreyKey : 'ground' }) === 0);
    check('matches SK02 Dollhouse First Floor binding by storeyKey',
        S.Na__StoreyStops__FindMatchingStopIndex(sk02Stops, { StoreyCut__Enabled : true, StoreyCut__StoreyKey : 'first' }) === 1);
    check('matches authored scene binding by StopId / PlanId',
        S.Na__StoreyStops__FindMatchingStopIndex(sk02Stops, { StoreyCut__Enabled : true, StoreyCut__PlanId : 'sus_de02f1bd' }) === 1);
    check('falls back to nearest cutting stop by CutHeightMm when id and key absent',
        S.Na__StoreyStops__FindMatchingStopIndex(sk02Stops, { StoreyCut__Enabled : true, StoreyCut__CutHeightMm : 1750 }) === 0);
    check('matches future Basement scene binding to index 0 on 6-level building',
        S.Na__StoreyStops__FindMatchingStopIndex(sixStops, { StoreyCut__Enabled : true, StoreyCut__StoreyKey : 'basement' }) === 0);

    rmSync(SCRATCH, { recursive : true, force : true });

    if (failures > 0) {
        console.error(`FAILED: ${failures} check(s) failed.`);
        process.exit(1);
    }
    console.log('ALL PASSED');

// endregion -------------------------------------------------------------------
