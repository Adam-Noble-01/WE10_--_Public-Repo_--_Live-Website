// =============================================================================
// TRUEVISION3D - TEST - DOOR INTERACTION (PICKING AND THE DOORS SET BY HAND)
// =============================================================================
//
// FILE       : Na__Test__DoorInteraction__.test.mjs
// NAMESPACE  : Na__Test
// MODULE     : Door Interaction Test
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Prove the door picker sees only the door a person can see, and the
//              Walk and Fly proximity trigger leaves a door set by hand alone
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
} catch (error) {
    failed++;
    console.error('  FAIL: the suite could not run:', error && error.stack ? error.stack : error);
} finally {
    rmSync(tmpDir, { recursive : true, force : true });
}

console.log(`\nDoor interaction: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
