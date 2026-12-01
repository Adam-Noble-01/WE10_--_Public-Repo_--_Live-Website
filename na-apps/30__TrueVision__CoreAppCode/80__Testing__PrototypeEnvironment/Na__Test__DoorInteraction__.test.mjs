// =============================================================================
// TRUEVISION3D - TEST - DOOR INTERACTION (PICKING AND THE DOORS SET BY HAND)
// =============================================================================
//
// FILE       : Na__Test__DoorInteraction__.test.mjs
// NAMESPACE  : Na__Test
// MODULE     : Door Interaction Test
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Prove the door picker sees only the door a person can see, the
//              Walk and Fly proximity trigger leaves a door set by hand alone,
//              and cupboard doors and drawers (fixtures) open on a press only
// CREATED    : 30-Nov-2026
//
// USAGE:
//     node 80__Testing__PrototypeEnvironment/Na__Test__DoorInteraction__.test.mjs
//
//   Exit 0 = every check passed. Exit 1 = at least one did not.
//
// WHAT IS NOT HERE:
// - The presses themselves (click, double-click, tap, double-tap) and the hint
//   card: they were proved with a real mouse and real touch in the sandbox
//   (tv3d_mouse, tv3d_touch), as a person meets them.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 01-Dec-2026 - Version 1.1.0 (v2.190.11)
// - Fixtures: the proximity trigger never touches one; the REAL door module
//   (its other imports stubbed) with the shipped AppConfig door block: the
//   Fixtures tier arriving after the first look (RefreshFixtures), two copies
//   of one cabinet (registry keys, linework paired by position, found by
//   object), a cupboard door and a drawer told apart, a fixture never made
//   manual, the swing out to the front and the drawer pulled out, open states
//   kept through a refresh, a fixture whose model has gone dropped, the
//   announcement on <html>, ListInteractive, and FixturesEnabled false.
//
// 30-Nov-2026 - Version 1.0.0 (v2.190.6)
// - Initial suite: Na__DoorInteraction__Picking__.js against the vendored
//   three.js r184 (a wall in front, glass, a storey switched off, a section's
//   cut, linework, the model root), and the proximity trigger with a stub door
//   system (a manual door is skipped; every toggle names 'proximity').
//
// =============================================================================

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR  = dirname(fileURLToPath(import.meta.url));
const APP_ROOT    = resolve(SCRIPT_DIR, '..');
const MODULES     = resolve(APP_ROOT, '02__Src__AppModules');
const DOOR_DIR    = resolve(MODULES, '25__System__3dObject__InteractionSystem');
const THREE_URL   = pathToFileURL(resolve(APP_ROOT, '04__Lib__ThirdParty__VersionLocked', '01__Vendor__ThreeJs__v0.184.0', 'build', 'three.module.js')).href;

const tmpDir = mkdtempSync(join(tmpdir(), 'na-tv3d-door-interaction-'));

let passed = 0;
let failed = 0;

function assert(cond, msg) {
    if (cond) {
        passed++;
        console.log(`  PASS: ${msg}`);
    } else {
        failed++;
        console.error(`  FAIL: ${msg}`);
    }
}

function copyWithImports(sourcePath, targetName, replacements) {
    let text = readFileSync(sourcePath, 'utf8');
    for (const [from, to] of replacements) {
        if (text.indexOf(from) === -1) throw new Error(`Import not found in ${targetName}: ${from}`);
        text = text.split(from).join(to);
    }
    writeFileSync(join(tmpDir, targetName), text, 'utf8');
    return pathToFileURL(join(tmpDir, targetName)).href;
}

try {
    const THREE = await import(THREE_URL);
    writeFileSync(join(tmpDir, 'package.json'), '{"type":"module"}\n', 'utf8');

    // -------------------------------------------------------------------------
    // MODULES UNDER TEST | Copied with their imports pointed at the copies
    // -------------------------------------------------------------------------
    const clipUrl = copyWithImports(
        resolve(MODULES, '05__RenderPipeline', 'Na__RenderEffect__SectionClipping__State.js'),
        'Na__RenderEffect__SectionClipping__State.js', []);
    const pickUrl = copyWithImports(
        resolve(DOOR_DIR, 'Na__DoorInteraction__Picking__.js'),
        'Na__DoorInteraction__Picking__.js',
        [["from '../05__RenderPipeline/Na__RenderEffect__SectionClipping__State.js'", "from './Na__RenderEffect__SectionClipping__State.js'"]]);
    const unitsUrl = copyWithImports(
        resolve(MODULES, '04__MathUtils', 'Na__Math__Units.js'), 'Na__Math__Units.js', []);

    // STUB DOOR SYSTEM | The proximity trigger's only dependency on the door module
    writeFileSync(join(tmpDir, 'Stub__ClickToOpenDoors.js'), [
        'export const Na__DoorAnim__DoorRegistry = new Map();',
        'export const Na__Stub__Calls = [];',
        'export function Na__DoorAnim__ToggleDoor(record, source) { Na__Stub__Calls.push({ kind: "door", name: record.adrName, source }); record.state = record.state === "CLOSED" ? "OPENING" : "CLOSING"; }',
        'export function Na__DoorAnim__TogglePanel(record, panel, source) { Na__Stub__Calls.push({ kind: "panel", name: record.adrName, source }); return true; }'
    ].join('\n'), 'utf8');
    const proxUrl = copyWithImports(
        resolve(DOOR_DIR, '3dObjectInteraction__Animation__WalkMode__ProximityToOpenDoors__.js'),
        'Proximity.js',
        [["from 'three'", `from '${THREE_URL}'`],
         ["from '../04__MathUtils/Na__Math__Units.js'", "from './Na__Math__Units.js'"],
         ["from './3dObjectIInteraction__Animation__ClickToOpenDoors__.js'", "from './Stub__ClickToOpenDoors.js'"]]);

    const Clip = await import(clipUrl);
    const Pick = await import(pickUrl);
    await import(unitsUrl);

    // -------------------------------------------------------------------------
    // A SMALL MODEL | Scene > model root > categories > MeshRoot / LineworkRoot
    // -------------------------------------------------------------------------
    console.log('\n[1] Picking: the door a person can see');

    const scene     = new THREE.Scene();
    const modelRoot = new THREE.Group();
    scene.add(modelRoot);

    const category = (name, type) => {
        const group = new THREE.Group();
        group.name = name;
        const root = new THREE.Group();
        root.userData.Na__ModelType = type;
        group.add(root);
        modelRoot.add(group);
        return { group, root };
    };

    const doors   = category('Storey__GroundFloor__ProposedDoors', 'mesh');
    const walls   = category('Storey__GroundFloor__ProposedWalls', 'mesh');
    const edges   = category('Storey__GroundFloor__ProposedWalls__Linework', 'linework');

    const adr  = new THREE.Group(); adr.name = 'ADR001__InteriorDoor__Test';
    const mod  = new THREE.Group(); mod.name = 'MOD001__ROT__90-Deg__DoorPanel';
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 0.04), new THREE.MeshBasicMaterial());
    leaf.position.set(0, 0, -5);
    mod.add(leaf); adr.add(mod); doors.root.add(adr);

    const wallMaterial = new THREE.MeshBasicMaterial();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 0.1), wallMaterial);
    wall.position.set(0, 0, -3);
    walls.root.add(wall);

    const edgeMesh = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 0.01), new THREE.MeshBasicMaterial());
    edgeMesh.position.set(0, 0, -1);
    edges.root.add(edgeMesh);
    scene.updateMatrixWorld(true);

    const registry = new Map([[adr.name, { adrName : adr.name, adrObjectMesh : adr }]]);
    const raycaster = new THREE.Raycaster(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1));
    const doorMeshes = Pick.Na__DoorPick__CollectDoorMeshes(registry);

    assert(doorMeshes.length === 1 && doorMeshes[0] === leaf, 'CollectDoorMeshes takes the leaf, and nothing else');
    assert(Pick.Na__DoorPick__FindModelRoot(leaf) === modelRoot, 'FindModelRoot walks up to the scene\'s child');

    const doorHit = Pick.Na__DoorPick__FirstDoorHit(raycaster, doorMeshes);
    assert(!!doorHit && doorHit.object === leaf, 'FirstDoorHit meets the leaf');
    const reach = doorHit ? doorHit.distance - 0.005 : 0;

    Pick.Na__DoorPick__ForgetSurfaces();
    assert(Pick.Na__DoorPick__IsOccluded(raycaster, modelRoot, reach) === true, 'A solid wall in front hides the door');
    assert(raycaster.far === Infinity && raycaster.near === 0, 'IsOccluded puts the raycaster\'s near and far back');

    wallMaterial.transparent = true; wallMaterial.opacity = 0.3;
    Pick.Na__DoorPick__ForgetSurfaces();
    assert(Pick.Na__DoorPick__IsOccluded(raycaster, modelRoot, reach) === false, 'Glass (opacity 0.3) does not hide the door');
    wallMaterial.transparent = false; wallMaterial.opacity = 1;

    const physical = new THREE.MeshPhysicalMaterial({ transmission : 1 });
    wall.material = physical;
    Pick.Na__DoorPick__ForgetSurfaces();
    assert(Pick.Na__DoorPick__IsOccluded(raycaster, modelRoot, reach) === false, 'Physical glass (transmission) does not hide the door');
    wall.material = wallMaterial;

    walls.group.visible = false;
    Pick.Na__DoorPick__ForgetSurfaces();
    assert(Pick.Na__DoorPick__IsOccluded(raycaster, modelRoot, reach) === false, 'A storey switched off does not hide the door');
    walls.group.visible = true;

    Clip.Na__SectionClipping__SetPlanes([new THREE.Plane(new THREE.Vector3(0, 0, -1), -3.5)]);   // <-- Keeps z < -3.5: the wall at -3 is cut away
    Pick.Na__DoorPick__ForgetSurfaces();
    assert(Pick.Na__DoorPick__IsOccluded(raycaster, modelRoot, reach) === false, 'A wall a section has cut away does not hide the door');
    assert(!!Pick.Na__DoorPick__FirstDoorHit(raycaster, doorMeshes), 'The door beyond the cut can still be pointed at');
    Clip.Na__SectionClipping__SetPlanes([new THREE.Plane(new THREE.Vector3(0, 0, 1), 4.5)]);     // <-- Keeps z > -4.5: the door at -5 is cut away
    assert(Pick.Na__DoorPick__FirstDoorHit(raycaster, doorMeshes) === null, 'A door a section has cut away cannot be pointed at');
    Clip.Na__SectionClipping__SetPlanes([]);

    walls.root.remove(wall);
    Pick.Na__DoorPick__ForgetSurfaces();
    assert(Pick.Na__DoorPick__IsOccluded(raycaster, modelRoot, reach) === false, 'Linework in front never hides the door (its faces decide)');

    leaf.visible = false;
    assert(Pick.Na__DoorPick__FirstDoorHit(raycaster, doorMeshes) === null, 'A leaf switched off cannot be pointed at');
    leaf.visible = true;

    assert(Pick.Na__DoorPick__IsSeeThrough(new THREE.MeshBasicMaterial({ transparent : true, opacity : 0.95 })) === false, 'Nearly opaque (0.95) counts as solid');

    // -------------------------------------------------------------------------
    // THE PROXIMITY TRIGGER | A door set by hand stays as it was set
    // -------------------------------------------------------------------------
    console.log('\n[2] Proximity: a door set by hand is left alone');

    const Stub = await import(pathToFileURL(join(tmpDir, 'Stub__ClickToOpenDoors.js')).href);
    const Prox = await import(proxUrl);

    const rotAt = (x) => { const marker = new THREE.Object3D(); marker.position.set(x, 0, 0); marker.updateMatrixWorld(true); return marker; };
    const automatic = { adrName : 'ADR_Auto',   state : 'CLOSED', panels : [{ type : 'ROT_ONLY' }], rotObjectMesh : rotAt(1), isManual : false };
    const manual    = { adrName : 'ADR_Manual', state : 'CLOSED', panels : [{ type : 'ROT_ONLY' }], rotObjectMesh : rotAt(1), isManual : true };
    const farAway   = { adrName : 'ADR_Far',    state : 'OPEN',   panels : [{ type : 'ROT_ONLY' }], rotObjectMesh : rotAt(9), isManual : false };
    const manualOpenFar = { adrName : 'ADR_ManualOpenFar', state : 'OPEN', panels : [{ type : 'ROT_ONLY' }], rotObjectMesh : rotAt(9), isManual : true };
    [automatic, manual, farAway, manualOpenFar].forEach((record) => Stub.Na__DoorAnim__DoorRegistry.set(record.adrName, record));

    Prox.Na__DoorProximity__Initialize(3000);
    Prox.Na__DoorProximity__SetEnabled(true);
    Prox.Na__DoorProximity__Update(new THREE.Vector3(0, 0, 0));

    const called = (name) => Stub.Na__Stub__Calls.filter((call) => call.name === name);
    assert(called('ADR_Auto').length === 1, 'An automatic door within reach opens as you approach');
    assert(called('ADR_Far').length === 1, 'An automatic door out of reach shuts behind you');
    assert(called('ADR_Manual').length === 0, 'A door kept shut by hand stays shut within reach');
    assert(called('ADR_ManualOpenFar').length === 0, 'A door kept open by hand stays open out of reach');
    assert(Stub.Na__Stub__Calls.every((call) => call.source === 'proximity'), 'Every toggle the trigger asks for names its source, proximity');

    Stub.Na__Stub__Calls.length = 0;
    manual.isManual = false;
    Prox.Na__DoorProximity__Update(new THREE.Vector3(0, 0, 0));
    assert(called('ADR_Manual').length === 1, 'Handed back, the door opens as you approach again');

    Stub.Na__Stub__Calls.length = 0;
    Prox.Na__DoorProximity__SetEnabled(false);
    Prox.Na__DoorProximity__Update(new THREE.Vector3(0, 0, 0));
    assert(Stub.Na__Stub__Calls.length === 0, 'In Orbit (trigger off) nothing is toggled');

    // A FIXTURE | Never opened or shut by the trigger, near or far (v1.1.0)
    const cupboardNear = { adrName : 'ADR__CabinetFixture__ACB070__F01', state : 'CLOSED', panels : [{ type : 'ROT_ONLY' }], rotObjectMesh : rotAt(1), isManual : false, isFixture : true };
    const drawerOpenFar = { adrName : 'ADR__CabinetFixture__ACB070__F02', state : 'OPEN', panels : [{ type : 'MVE_ONLY' }], rotObjectMesh : null, isManual : false, isFixture : true };
    [cupboardNear, drawerOpenFar].forEach((record) => Stub.Na__DoorAnim__DoorRegistry.set(record.adrName, record));
    Stub.Na__Stub__Calls.length = 0;
    Prox.Na__DoorProximity__SetEnabled(true);
    Prox.Na__DoorProximity__Update(new THREE.Vector3(0, 0, 0));
    assert(called(cupboardNear.adrName).length === 0, 'A cupboard door within reach stays shut as you walk up to it');
    assert(called(drawerOpenFar.adrName).length === 0, 'An open drawer with no ROT marker stays open as you walk away');
    Prox.Na__DoorProximity__SetEnabled(false);

    // -------------------------------------------------------------------------
    // FIXTURES | The real door module: cupboards and drawers open on a press only
    // -------------------------------------------------------------------------
    console.log('\n[3] Fixtures: cupboard doors and drawers open on a press, never by themselves');

    writeFileSync(join(tmpDir, 'Stub__RenderLoop.js'), 'export function Na__RenderLoop__RequestRender() {}\n', 'utf8');
    writeFileSync(join(tmpDir, 'Stub__WalkMode.js'),   'export function Na__WalkMode__IsActive() { return globalThis.Na__Test__WalkActive === true; }\n', 'utf8');
    writeFileSync(join(tmpDir, 'Stub__FlyMode.js'),    'export function Na__FlyMode__IsActive() { return false; }\n', 'utf8');
    writeFileSync(join(tmpDir, 'Stub__ActiveView.js'), 'export function Na__DrawView__GetCamera() { return null; }\n', 'utf8');
    const doorUrl = copyWithImports(
        resolve(DOOR_DIR, '3dObjectIInteraction__Animation__ClickToOpenDoors__.js'),
        'Doors.js',
        [["from 'three'", `from '${THREE_URL}'`],
         ["from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js'", "from './Stub__RenderLoop.js'"],
         ["from '../04__MathUtils/Na__Math__Units.js'", "from './Na__Math__Units.js'"],
         ["from '../10__NavigationAndCameras/Na__Navmode__WalkMode__SystemLogic.js'", "from './Stub__WalkMode.js'"],
         ["from '../10__NavigationAndCameras/Na__Navmode__FlyMode__SystemLogic.js'", "from './Stub__FlyMode.js'"],
         ["from '../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js'", "from './Stub__ActiveView.js'"]]);

    // THE PAGE | <html data-*> and the window event, as the help panel reads them
    const dataset = {};
    const events  = [];
    globalThis.document = { documentElement : { dataset } };
    globalThis.window   = { dispatchEvent : (event) => { events.push(event); return true; } };

    // THE SHIPPED CONFIG | The AppConfig door block, as the loading sequence passes it
    const appConfig  = JSON.parse(readFileSync(resolve(MODULES, '02__AppData', 'Na__AppConfig__Main.json'), 'utf8'));
    const doorConfig = appConfig['3dObject__InteractionsSystem']['3dObject__Interaction__DoorAnimation'];
    const K          = (name) => `3dObject__Interaction__DoorAnimation__${name}`;
    assert(doorConfig[K('FixturesEnabled')] === true && doorConfig[K('FixtureAdrNameTokens')].includes('CabinetFixture')
        && doorConfig[K('FixtureCategoryNameTokens')].includes('ProposedFixtures') && doorConfig[K('FixtureDurationMs')] > 0,
        'The shipped config turns fixtures on, with the CabinetFixture token, the fixtures categories and a duration');

    // A LOADED MODEL | Categories hold a mesh root and a linework root, as the model loader tags them
    const world     = new THREE.Scene();
    const worldRoot = new THREE.Group();
    world.add(worldRoot);
    const loadedCategory = (key) => {
        const group = new THREE.Group(); group.name = key;
        const mesh  = new THREE.Group(); mesh.userData.Na__ModelType = 'mesh';
        const line  = new THREE.Group(); line.userData.Na__ModelType = 'linework';
        group.add(mesh); group.add(line); worldRoot.add(group);
        return { group, mesh, line };
    };
    const roomDoors = loadedCategory('Storey__GroundFloor__ProposedDoors');
    const fixtures  = loadedCategory('Storey__GroundFloor__ProposedFixtures');
    const walls2    = loadedCategory('Storey__GroundFloor__ProposedWalls');
    const loaded    = new Map([roomDoors, fixtures, walls2].map((category) => [category.group.name, category.group]));

    // Element Assembly Studio Pro 2.7.20's names: one ADR per moving front, the
    // MOD holding the front, a ROT marker at the hinge (a left hinge swings by a
    // negative angle), an MVE marker on a drawer's track
    const hinged = (adrName, x, modName, rotName) => {
        const adr  = new THREE.Group(); adr.name = adrName; adr.position.set(x, 0, 0);
        const mod  = new THREE.Group(); mod.name = modName;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.018), new THREE.MeshBasicMaterial());
        leaf.position.set(0.25, 0.35, 0.009);                                    // <-- The leaf runs +X from the hinge, its face on the front (+Z)
        mod.add(leaf); adr.add(mod);
        const rot  = new THREE.Group(); rot.name = rotName;                      // <-- At the ADR's origin: the hinge
        adr.add(rot);
        return { adr, mod, leaf };
    };
    const cupboardDoor = (adrName, x) => hinged(adrName, x, 'MOD001__ROT__-95-Deg__CabinetDoor', 'ROT001__RotationPoint__CabinetDoorHingeCentre');
    const drawerFront  = (adrName, x) => {
        const adr   = new THREE.Group(); adr.name = adrName; adr.position.set(x, 0.8, 0);
        const mod   = new THREE.Group(); mod.name = 'MOD001__MVE__Z+400-mm__CabinetDrawer';
        const front = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.018), new THREE.MeshBasicMaterial());
        mod.add(front); adr.add(mod);
        const mve   = new THREE.Group(); mve.name = 'MVE001__MovementPoint__CabinetDrawerTrack';
        adr.add(mve);
        return { adr, mod, front };
    };
    const lineworkOf = (built) => {                                              // <-- The linework file's copy: the same names, the same placement
        const adr = new THREE.Group(); adr.name = built.adr.name; adr.position.copy(built.adr.position);
        const mod = new THREE.Group(); mod.name = built.mod.name; adr.add(mod);
        built.adr.children.filter((child) => child !== built.mod).forEach((child) => {
            const marker = new THREE.Group(); marker.name = child.name; marker.position.copy(child.position); adr.add(marker);
        });
        return { adr, mod };
    };

    const roomDoor = hinged('ADR001__InteriorDoor__Test', -3, 'MOD001__ROT__90-Deg__DoorPanel', 'ROT001__RotationPoint__DoorHingeCentre');
    const stray    = cupboardDoor('ADR__CabinetFixture__ACB099__F01', 6);       // <-- A cabinet exported among the doors
    roomDoors.mesh.add(roomDoor.adr); roomDoors.mesh.add(stray.adr);
    roomDoors.line.add(lineworkOf(roomDoor).adr);

    const Doors = await import(doorUrl);
    const fixtureCategories = Doors.Na__DoorAnimation__CollectFixtureCategories(loaded, doorConfig);
    assert(fixtureCategories.length === 1 && fixtureCategories[0] === fixtures.group, 'CollectFixtureCategories finds the fixtures category, never the doors or the walls');

    const canvas = { addEventListener : () => {}, removeEventListener : () => {} };
    Doors.Na__DoorAnimation__Initialize(world, new THREE.PerspectiveCamera(), canvas, [roomDoors.mesh], [roomDoors.line], doorConfig, fixtureCategories);
    const doorRegistry = Doors.Na__DoorAnim__DoorRegistry;
    const recordRoom  = Doors.Na__DoorAnim__RecordForObject(roomDoor.leaf);
    const recordStray = Doors.Na__DoorAnim__RecordForObject(stray.leaf);
    assert(doorRegistry.size === 2 && dataset.naDoorCount === '2' && dataset.naFixtureCount === '1', 'Before the Fixtures tier: the room door and the stray cabinet (data-na-door-count 2, data-na-fixture-count 1)');
    assert(!!recordStray && recordStray.isFixture === true && recordStray.fromFixtureCategory === false, 'A CabinetFixture ADR exported among the doors is a fixture by its name');
    assert(!!recordRoom && recordRoom.isFixture === false && recordRoom.fixtureKind === null, 'The room door is not a fixture');

    // THE FIXTURES TIER ARRIVES | Two copies of one cabinet (a run's spans share a definition) and its drawer
    const copyOne   = cupboardDoor('ADR__CabinetFixture__ACB070__F01', 1);
    const copyTwo   = cupboardDoor('ADR__CabinetFixture__ACB070__F01', 2);
    const drawerOne = drawerFront('ADR__CabinetFixture__ACB070__F02', 1);
    [copyOne, copyTwo, drawerOne].forEach((built) => fixtures.mesh.add(built.adr));
    const lineTwo = lineworkOf(copyTwo);
    const lineOne = lineworkOf(copyOne);
    const lineDrawer = lineworkOf(drawerOne);
    [lineTwo, lineOne, lineDrawer].forEach((built) => fixtures.line.add(built.adr));   // <-- The linework lists the copies the other way round

    events.length = 0;
    const added = Doors.Na__DoorAnimation__RefreshFixtures();
    const recordOne    = Doors.Na__DoorAnim__RecordForObject(copyOne.leaf);
    const recordTwo    = Doors.Na__DoorAnim__RecordForObject(copyTwo.leaf);
    const recordDrawer = Doors.Na__DoorAnim__RecordForObject(drawerOne.front);
    assert(added === 3 && doorRegistry.size === 5, 'RefreshFixtures registers the three fixtures that arrived');
    assert(!!recordOne && !!recordTwo && recordOne !== recordTwo, 'Each copy of the cabinet has its own record, found from its own leaf');
    assert(!!recordOne && !!recordTwo && recordOne.registryKey === 'ADR__CabinetFixture__ACB070__F01'
        && recordTwo.registryKey === 'ADR__CabinetFixture__ACB070__F01#2' && recordTwo.adrName === 'ADR__CabinetFixture__ACB070__F01',
        "The second copy's key is '<name>#2', and its name stays the node's own");
    assert(!!recordOne && !!recordTwo && recordOne.adrObjectLinework === lineOne.adr && recordTwo.adrObjectLinework === lineTwo.adr,
        "Each copy's linework is paired with its mesh by position, whatever order the file lists them in");
    assert(Doors.Na__DoorAnim__RecordForObject(lineTwo.mod) === recordTwo, "A press on the second copy's linework finds the second copy");
    assert(!!recordOne && !!recordDrawer && recordOne.fixtureKind === 'door' && recordDrawer.fixtureKind === 'drawer'
        && Doors.Na__DoorAnim__IsFixture(recordOne) && Doors.Na__DoorAnim__IsFixture(recordDrawer) && !Doors.Na__DoorAnim__IsFixture(recordRoom),
        'A cupboard door and a drawer are fixtures, told apart; the room door is not');
    assert(!!recordOne && recordOne.effectiveDurationMs === doorConfig[K('FixtureDurationMs')]
        && recordRoom.effectiveDurationMs === doorConfig[K('AnimationDurationMs')],
        `A fixture moves in FixtureDurationMs (${doorConfig[K('FixtureDurationMs')]} ms), a room door in AnimationDurationMs (${doorConfig[K('AnimationDurationMs')]} ms)`);
    const announced = events[events.length - 1];
    assert(dataset.naDoorCount === '5' && dataset.naFixtureCount === '4', 'The registry announces 5 in all, 4 of them fixtures, on <html>');
    assert(!!announced && announced.type === 'na-door-registry-changed' && announced.detail.count === 5
        && announced.detail.doors === 1 && announced.detail.fixtures === 4,
        "'na-door-registry-changed' carries count 5, doors 1, fixtures 4");

    // ON A PRESS | In Walk a room door is then kept as set; a fixture is never made manual
    globalThis.Na__Test__WalkActive = true;
    assert(Doors.Na__DoorAnim__SetManual(recordOne, true) === false && recordOne.isManual === false, 'SetManual refuses a fixture');
    Doors.Na__DoorAnim__ToggleHit({ doorRecord : recordOne, panel : recordOne.panels[0] }, 'double-click', null);
    Doors.Na__DoorAnim__ToggleHit({ doorRecord : recordDrawer, panel : recordDrawer.panels[0] }, 'double-click', null);
    Doors.Na__DoorAnim__ToggleHit({ doorRecord : recordRoom, panel : recordRoom.panels[0] }, 'double-click', null);
    assert(recordOne.state === 'OPENING' && recordOne.isManual === false && recordDrawer.isManual === false, 'A double-click in Walk opens the cupboard door and the drawer, and neither is made manual');
    assert(recordRoom.isManual === true, 'The same press on a room door in Walk keeps it as set (manual), as before');
    assert(Doors.Na__DoorAnim__SetManual(recordRoom, false) === true && recordRoom.isManual === false, 'The room door can still be handed back to proximity');
    globalThis.Na__Test__WalkActive = false;

    for (let frame = 0; frame < 4; frame++) Doors.Na__DoorAnimation__Update(400);
    world.updateMatrixWorld(true);
    assert(recordOne.state === 'OPEN' && recordDrawer.state === 'OPEN' && recordTwo.state === 'CLOSED', 'Both open fully; the other copy of the cabinet stays shut');

    // The leaf's free edge on its face is (0.5, 0.35, 0.018) in the MOD; -95 deg about +Y round the hinge at the ADR (x 1 m)
    const freeEdge = copyOne.leaf.localToWorld(new THREE.Vector3(0.25, 0, 0.009));
    const swing    = THREE.MathUtils.degToRad(-95);
    const expectX  = 1 + 0.5 * Math.cos(swing) + 0.018 * Math.sin(swing);
    const expectZ  = -0.5 * Math.sin(swing) + 0.018 * Math.cos(swing);
    assert(Math.abs(freeEdge.x - expectX) < 1e-6 && Math.abs(freeEdge.z - expectZ) < 1e-6 && freeEdge.z > 0.49,
        `The left-hinged cupboard door swings out to the front (+Z): its free edge ends at x ${freeEdge.x.toFixed(4)}, z ${freeEdge.z.toFixed(4)} m`);
    assert(lineOne.mod.quaternion.angleTo(copyOne.mod.quaternion) < 1e-6 && lineOne.mod.position.distanceTo(copyOne.mod.position) < 1e-6,
        'Its linework swings with it');
    assert(Math.abs(drawerOne.mod.position.z - 0.4) < 1e-6 && Math.abs(drawerOne.mod.position.x) < 1e-9 && Math.abs(drawerOne.mod.position.y) < 1e-9,
        'The drawer pulls out 400 mm to the front (+Z), and nowhere else');

    // ANOTHER STAGE | Nothing new: every record kept as it is, open ones open
    const again = Doors.Na__DoorAnimation__RefreshFixtures();
    assert(again === 0 && Doors.Na__DoorAnim__RecordForObject(copyOne.leaf) === recordOne && recordOne.state === 'OPEN' && recordDrawer.state === 'OPEN',
        'Another stage arriving changes nothing: the open cupboard and drawer stay open, the same records');

    // A FIXTURE GOES | Its record is dropped; the doors and the stray cabinet are never touched
    fixtures.mesh.remove(copyTwo.adr);
    fixtures.line.remove(lineTwo.adr);
    Doors.Na__DoorAnimation__RefreshFixtures();
    assert(doorRegistry.size === 4 && !Array.from(doorRegistry.values()).includes(recordTwo)
        && doorRegistry.get(recordRoom.registryKey) === recordRoom && doorRegistry.get(recordStray.registryKey) === recordStray,
        'A fixture whose model has gone is dropped; the room door and the stray cabinet stay');

    // FOR THE MCP | Plain rows
    const rows  = Doors.Na__DoorAnim__ListInteractive();
    const rowOf = (key) => rows.find((row) => row.key === key) || {};
    assert(rows.length === 4 && rowOf('ADR__CabinetFixture__ACB070__F02').kind === 'drawer' && rowOf('ADR__CabinetFixture__ACB070__F02').fixture === true
        && rowOf('ADR__CabinetFixture__ACB070__F02').state === 'OPEN' && rowOf('ADR001__InteriorDoor__Test').fixture === false
        && rowOf('ADR001__InteriorDoor__Test').kind === 'door',
        'ListInteractive: a row for each, with its kind, whether it is a fixture and its state');
    assert(JSON.stringify(rowOf('ADR__CabinetFixture__ACB070__F01').position) === JSON.stringify([1000, 0, 0]),
        'ListInteractive gives the ADR position in mm, three.js axes');

    // FIXTURES SWITCHED OFF | A second copy of the module, FixturesEnabled false
    const DoorsOff = await import(`${doorUrl}?fixtures-off`);
    DoorsOff.Na__DoorAnimation__Initialize(world, new THREE.PerspectiveCamera(), canvas, [roomDoors.mesh], [roomDoors.line],
        { ...doorConfig, [K('FixturesEnabled')] : false }, fixtureCategories);
    const offRows = DoorsOff.Na__DoorAnim__ListInteractive();
    assert(offRows.length === 1 && offRows[0].name === 'ADR001__InteriorDoor__Test', 'FixturesEnabled false: every fixture is left shut and static, the stray one included');
} catch (error) {
    failed++;
    console.error('  FAIL: the suite could not run:', error && error.stack ? error.stack : error);
} finally {
    rmSync(tmpDir, { recursive : true, force : true });
}

console.log(`\nDoor interaction: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
