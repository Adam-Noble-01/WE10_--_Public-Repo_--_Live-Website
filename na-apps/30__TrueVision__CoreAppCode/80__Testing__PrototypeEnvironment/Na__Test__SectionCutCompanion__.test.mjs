// =============================================================================
// TRUEVISION3D - TEST - THE SECTION CUT CARRIED ACROSS THE EXISTING AND PROPOSED LINE
// =============================================================================
//
// FILE       : Na__Test__SectionCutCompanion__.test.mjs
// NAMESPACE  : Na__Test
// MODULE     : Section Cut Engine - The Model Cut in Tandem
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Prove the section cut engine cuts the comparison's other model in
//              tandem with the 3D view's own while (and only while) it holds one
// CREATED    : 01-Dec-2026
//
// DESCRIPTION:
// - Runs the shipped engine, cap meshes, cap geometry and polygon ops as they
//   ship, against the vendored three.js r184 and Clipper2, with the real
//   section cut config read from disk. Only the page is stood in for: a
//   window with an event bus, an empty document and a renderer that records
//   which overlay scene it was asked to draw.
// - Two buildings in different places: the 3D view's own model, and the
//   comparison's other phase, kept hidden between its side's draws exactly as
//   the comparison keeps it. Each check is what Adam would see:
//     - no comparison: nothing of the other model is cut, built or drawn;
//     - a comparison with no cut: its materials stay uncut, no caps;
//     - a settled cut: both models clipped by the one live list, each with
//       caps sliced from its own geometry, the hidden root put back hidden;
//     - a glide: both sets of caps hidden, then rebuilt together on the settle;
//     - a cut above the other building: its caps empty, the live ones whole;
//     - the prepare hook runs before each slice and what it hides is not cut;
//     - letting it go: its materials uncut, its caps given back, the live cut
//       untouched, a material both models share still cut;
//     - the overlays: each draws its own scene, neither from below the cut.
//
// USAGE:
//     node 80__Testing__PrototypeEnvironment/Na__Test__SectionCutCompanion__.test.mjs
//
//   Exit 0 = every check passed. Exit 1 = at least one did not.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 01-Dec-2026 - Version 0.0.1 (v2.190.10)
// - Created with the engine's companion root (Na__SectionCut__Engine__ 1.3.1,
//   Na__SectionCut__CapMeshes__ 1.1.2).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Imports and Locations
// -----------------------------------------------------------------------------

    import { readFileSync } from 'node:fs';
    import { dirname, join, resolve } from 'node:path';
    import { fileURLToPath, pathToFileURL } from 'node:url';
    import { register } from 'node:module';

    const SCRIPT_DIR  = dirname(fileURLToPath(import.meta.url));
    const APP         = resolve(SCRIPT_DIR, '..');
    const SECTION_DIR = join(APP, '02__Src__AppModules', '41__System__SectionCutEngine');
    const THREE_DIR   = join(APP, '04__Lib__ThirdParty__VersionLocked', '01__Vendor__ThreeJs__v0.184.0');
    const THREE_URL   = pathToFileURL(join(THREE_DIR, 'build', 'three.module.js')).href;
    const ADDONS_URL  = pathToFileURL(join(THREE_DIR, 'examples', 'jsm')).href + '/';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Check Harness
// -----------------------------------------------------------------------------

    let passed = 0;
    let failed = 0;
    function check(name, condition, detail) {
        if (condition) { passed++; console.log('  ok    ' + name); return true; }
        failed++;
        console.log('  FAIL  ' + name + (detail !== undefined ? '\n        ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''));
        return false;
    }
    function section(title) { console.log('\n' + title); }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Loading the Real Modules, With Only the Page Stood In For
// -----------------------------------------------------------------------------
//
// The import map's two entries ('three' and 'three/addons/') are resolved to
// the vendored copy, and every .js under the app is loaded as a module, which
// is what the browser does with the page's import map.
//
// -----------------------------------------------------------------------------

    const HOOKS = `
        let MAP = {};
        export async function initialize(data) { MAP = (data && data.map) || {}; }
        export async function resolve(specifier, context, next) {
            if (specifier === 'three') return { url : MAP.three, shortCircuit : true };
            if (specifier.startsWith('three/addons/')) return { url : MAP.addons + specifier.slice('three/addons/'.length), shortCircuit : true };
            return next(specifier, context);
        }
        export async function load(url, context, next) {
            const bare = url.split('?')[0];
            if (bare.startsWith('file:') && bare.endsWith('.js') && bare.indexOf('30__TrueVision__CoreAppCode') !== -1) {
                const loaded = await next(url, Object.assign({}, context, { format : 'module' }));
                return Object.assign({}, loaded, { format : 'module' });
            }
            return next(url, context);
        }
    `;
    register('data:text/javascript,' + encodeURIComponent(HOOKS), { parentURL : import.meta.url, data : { map : { three : THREE_URL, addons : ADDONS_URL } } });

    // THE PAGE | An event bus for the render requests, an empty document, the config from disk
    const page = new EventTarget();
    page.innerWidth  = 1600;
    page.innerHeight = 900;
    globalThis.window   = page;
    globalThis.document = { getElementById : () => null };
    globalThis.fetch    = async (url) => {
        const path = fileURLToPath(url);
        return { ok : true, status : 200, json : async () => JSON.parse(readFileSync(path, 'utf8')) };
    };

    const THREE  = await import(THREE_URL);
    const ENGINE = await import(pathToFileURL(join(SECTION_DIR, 'Na__SectionCut__Engine__.js')).href);

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Two Buildings, the Renderer and the Readers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Wall: an Axis-Aligned Box in Metres, With Its Own Material
    function wall(name, x0, x1, y0, y1, z0, z1, material) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material || new THREE.MeshStandardMaterial());
        mesh.name = name;
        mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        return mesh;
    }

    // HELPER FUNCTION | A Category Group, as the Model Loader Builds Them
    function category(name, children) {
        const group = new THREE.Group();
        group.name = name;
        children.forEach((child) => group.add(child));
        return group;
    }

    // THE 3D VIEW'S OWN MODEL | The proposal: a 5 m wall, 3 m tall, at the origin
    const sharedMaterial = new THREE.MeshStandardMaterial({ name : 'Shared__BothPhases' });
    const liveRoot = new THREE.Group();
    liveRoot.name = 'Na__ModelGroup__Root';
    liveRoot.add(category('Storey__GroundFloor__ProposedWalls', [ wall('Live__Wall', 0, 5, 0, 3, 0, 0.2) ]));
    liveRoot.add(category('Storey__GroundFloor__ProposedFixtures', [ wall('Live__Shared', 6, 7, 0, 1, 0, 1, sharedMaterial) ]));

    // THE OTHER PHASE | The existing building, 10 m along: 2.5 m tall, and an upper wall the prepare hook can hide
    const otherRoot = new THREE.Group();
    otherRoot.name = 'Na__ModelPhase__DesignPhase01__ConceptDesign__ExistingBuilding';
    const otherUpper = category('Storey__FirstFloor__ExistingWalls', [ wall('Other__UpperWall', 20, 22, 0, 2.5, 1, 1.3) ]);
    otherRoot.add(category('Storey__GroundFloor__ExistingWalls', [ wall('Other__Wall', 10, 14, 0, 2.5, 1, 1.3) ]));
    otherRoot.add(otherUpper);
    otherRoot.add(category('Storey__GroundFloor__ExistingFixtures', [ wall('Other__Shared', 16, 17, 0, 1, 0, 1, sharedMaterial) ]));
    otherRoot.visible = false;                                                   // <-- As the comparison keeps it between its own side's draws

    const scene = new THREE.Scene();
    scene.add(liveRoot);
    scene.add(otherRoot);
    scene.updateMatrixWorld(true);

    // THE RENDERER | Records which overlay scene it was asked to draw
    const renderer = {
        localClippingEnabled : false,
        autoClear            : true,
        target               : null,
        drawn                : [],
        getRenderTarget()  { return this.target; },
        setRenderTarget(t) { this.target = t; },
        clearDepth()       {},
        render(overlay)    { this.drawn.push(overlay); }
    };

    const above = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
    above.position.set(8, 30, 8);
    above.updateMatrixWorld(true);
    const below = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
    below.position.set(8, 0.5, 8);
    below.updateMatrixWorld(true);

    // READERS | The materials under a root, a mesh's bounds, what one overlay call drew
    function materialsUnder(root) {
        const found = [];
        root.traverse((obj) => { if (obj.isMesh) found.push(obj.material); });
        return found;
    }
    function boundsOf(mesh) {
        const position = mesh && mesh.geometry && mesh.geometry.attributes.position;
        if (!position || position.count === 0) return null;
        const box = new THREE.Box3().setFromBufferAttribute(position);
        return { minX : box.min.x, maxX : box.max.x, minY : box.min.y, maxY : box.max.y, minZ : box.min.z, maxZ : box.max.z };
    }
    function drawOnce(draw, camera) {
        renderer.drawn = [];
        draw(camera);
        return renderer.drawn.slice();
    }
    const near = (a, b, tol = 1e-4) => Math.abs(a - b) <= tol;

    const PLANE = 'StoreyCutSlider__LiveCut';
    let liveOverlay      = null;                                                // <-- Caught the first time each overlay is drawn
    let companionOverlay = null;
    const liveFill       = () => liveOverlay ? liveOverlay.getObjectByName('Na__SectionCut__CapFill__' + PLANE) : null;
    const companionFill  = () => companionOverlay ? companionOverlay.getObjectByName('Na__SectionCut__CapFill__' + PLANE + '__Companion') : null;
    const companionLine  = () => companionOverlay ? companionOverlay.getObjectByName('Na__SectionCut__CapOutline__' + PLANE + '__Companion') : null;

    let prepared = 0;
    const prepare = () => { prepared++; otherUpper.visible = false; };      // <-- Stands in for the comparison's MirrorStoreys

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Checks
// -----------------------------------------------------------------------------

    console.log('TrueVision3D - the section cut carried across the Existing and Proposed line');
    await ENGINE.Na__SectionCut__Initialize({ renderer, modelRoot : liveRoot });

    // 1. NO COMPARISON | Only the 3D view's model is cut
    section('1. No comparison: only the 3D view\'s own model is cut');
    ENGINE.Na__SectionCut__UpsertHorizontalPlane(PLANE, 1200, null);
    ENGINE.Na__SectionCut__SetActivePlane(PLANE);
    const clipList = materialsUnder(liveRoot)[0].clippingPlanes;
    check('the live model is clipped by the one live list', Array.isArray(clipList) && clipList.length === 1 && materialsUnder(liveRoot).every((m) => m.clippingPlanes === clipList));
    check('the other phase is not cut at all', materialsUnder(otherRoot).filter((m) => m !== sharedMaterial).every((m) => m.clippingPlanes === null));
    check('no companion is held', ENGINE.Na__SectionCut__GetCompanionRoot() === null);
    let drawn = drawOnce(ENGINE.Na__SectionCut__RenderCompanionOverlay, above);
    check('the companion overlay draws nothing', drawn.length === 0, drawn.map((s) => s.name));
    drawn = drawOnce(ENGINE.Na__SectionCut__RenderOverlay, above);
    liveOverlay = drawn[0] || null;
    check('the live overlay draws its own scene', drawn.length === 1 && liveOverlay.name === 'Na__SectionCut__OverlayScene');
    const liveBounds = boundsOf(liveFill());
    check('the live caps are sliced from the live wall at 1200', liveBounds && near(liveBounds.minY, 1.2) && near(liveBounds.maxY, 1.2) && liveBounds.minX > -0.01 && liveBounds.maxX < 7.01, liveBounds);

    // 2. A COMPARISON, AND THE CUT CARRIED ACROSS
    section('2. The comparison comes on over a settled cut');
    check('the 3D view\'s own root is refused as a companion', ENGINE.Na__SectionCut__SetCompanionRoot(liveRoot) === true && ENGINE.Na__SectionCut__GetCompanionRoot() === null);
    ENGINE.Na__SectionCut__SetCompanionRoot(otherRoot, { prepare });
    check('the other phase is the companion', ENGINE.Na__SectionCut__GetCompanionRoot() === otherRoot);
    check('its materials take the same live list', materialsUnder(otherRoot).every((m) => m.clippingPlanes === clipList && m.clipShadows === true));
    check('the prepare hook ran before its slice', prepared === 1);
    check('its root is put back hidden after the slice', otherRoot.visible === false);
    drawn = drawOnce(ENGINE.Na__SectionCut__RenderCompanionOverlay, above);
    companionOverlay = drawn[0] || null;
    check('the companion overlay draws its own scene', drawn.length === 1 && companionOverlay.name === 'Na__SectionCut__CompanionOverlayScene', drawn.map((s) => s.name));
    const otherBounds = boundsOf(companionFill());
    check('its caps are visible', !!companionFill() && companionFill().visible === true && companionLine().visible === true);
    check('its caps are sliced from its own wall at 1200, not the live one', otherBounds && near(otherBounds.minY, 1.2) && near(otherBounds.maxY, 1.2) && otherBounds.minX > 9.99 && otherBounds.maxX < 17.01, otherBounds);
    check('the wall its prepare hook hid (x 20 to 22) is not cut', otherBounds && otherBounds.maxX < 17.01, otherBounds);
    drawn = drawOnce(ENGINE.Na__SectionCut__RenderOverlay, above);
    check('the live overlay still draws only its own scene', drawn.length === 1 && drawn[0] === liveOverlay);
    check('the live caps are unchanged', JSON.stringify(boundsOf(liveFill())) === JSON.stringify(liveBounds));

    // 3. A GLIDE AND ITS SETTLE
    section('3. The Storeys slider glides, then settles');
    ENGINE.Na__SectionCut__SetPlaneHeightMm(PLANE, 1500, 'defer');
    check('both sets of caps hide while it glides', liveFill().visible === false && companionFill().visible === false && companionLine().visible === false);
    check('the clip plane moves for both at once', near(clipList[0].constant, 1.5) && materialsUnder(otherRoot)[0].clippingPlanes === clipList);
    const preparedBefore = prepared;
    ENGINE.Na__SectionCut__SetPlaneHeightMm(PLANE, 1500, false);
    check('the settle rebuilds both', liveFill().visible === true && companionFill().visible === true);
    check('both are at the new height', near(boundsOf(liveFill()).minY, 1.5) && near(boundsOf(companionFill()).minY, 1.5));
    check('the prepare hook ran once for the settle', prepared === preparedBefore + 1);
    check('the companion root is still hidden', otherRoot.visible === false);

    // 4. A CUT ABOVE THE OTHER BUILDING
    section('4. A cut above the existing building but through the proposal');
    ENGINE.Na__SectionCut__SetPlaneHeightMm(PLANE, 2800, false);
    check('the live caps are there', liveFill().visible === true && near(boundsOf(liveFill()).minY, 2.8));
    check('the other building has nothing to fill', companionFill().visible === false && companionLine().visible === false);

    // 5. THE COMPARISON GOES OFF
    section('5. The comparison goes off with the cut still on');
    ENGINE.Na__SectionCut__SetPlaneHeightMm(PLANE, 1200, false);
    ENGINE.Na__SectionCut__SetCompanionRoot(null);
    check('no companion is held', ENGINE.Na__SectionCut__GetCompanionRoot() === null);
    check('its own materials are uncut again', materialsUnder(otherRoot).filter((m) => m !== sharedMaterial).every((m) => m.clippingPlanes === null && m.clipShadows === false));
    check('a material both phases share stays cut for the live model', sharedMaterial.clippingPlanes === clipList);
    check('the live model is still cut', materialsUnder(liveRoot).every((m) => m.clippingPlanes === clipList));
    check('its caps are given back', companionOverlay.getObjectByName('Na__SectionCut__CompanionCapRoot').children.length === 0);
    drawn = drawOnce(ENGINE.Na__SectionCut__RenderCompanionOverlay, above);
    check('the companion overlay draws nothing', drawn.length === 0);

    // 6. A COMPARISON ARRIVING MID-GLIDE
    section('6. The comparison comes on while the slider glides');
    ENGINE.Na__SectionCut__SetPlaneHeightMm(PLANE, 1300, 'defer');
    const preparedMidGlide = prepared;
    ENGINE.Na__SectionCut__SetCompanionRoot(otherRoot, { prepare });
    check('its materials are clipped at once', materialsUnder(otherRoot).every((m) => m.clippingPlanes === clipList));
    check('no caps are built until the settle', prepared === preparedMidGlide && !companionFill());
    ENGINE.Na__SectionCut__SetPlaneHeightMm(PLANE, 1300, false);
    check('the settle builds them', !!companionFill() && companionFill().visible === true && near(boundsOf(companionFill()).minY, 1.3));

    // 7. THE OVERLAYS FROM BELOW
    section('7. A camera below the cut');
    check('the live overlay is not drawn', drawOnce(ENGINE.Na__SectionCut__RenderOverlay, below).length === 0);
    check('the companion overlay is not drawn', drawOnce(ENGINE.Na__SectionCut__RenderCompanionOverlay, below).length === 0);

    // 8. THE SLIDER LEAVES (Roof Level, Reset, a drawing)
    section('8. The cut ends with the comparison still on');
    ENGINE.Na__SectionCut__RemovePlane(PLANE);
    check('neither model is cut', materialsUnder(liveRoot).every((m) => m.clippingPlanes === null) && materialsUnder(otherRoot).every((m) => m.clippingPlanes === null));
    check('the companion caps go with the plane', companionOverlay.getObjectByName('Na__SectionCut__CompanionCapRoot').children.length === 0);
    check('the companion overlay draws nothing', drawOnce(ENGINE.Na__SectionCut__RenderCompanionOverlay, above).length === 0);
    check('the companion is still held for the next cut', ENGINE.Na__SectionCut__GetCompanionRoot() === otherRoot);

    // 9. A NEW CUT WITH THE COMPARISON STILL ON (the slider opened over Before / After)
    section('9. The slider opens with the comparison on');
    ENGINE.Na__SectionCut__UpsertHorizontalPlane(PLANE, 1200, null);
    ENGINE.Na__SectionCut__SetActivePlane(PLANE, { deferCaps : true });
    check('both models are clipped as the opening glide starts', materialsUnder(otherRoot).every((m) => Array.isArray(m.clippingPlanes) && m.clippingPlanes.length === 1));
    ENGINE.Na__SectionCut__SetPlaneHeightMm(PLANE, 1200, false);
    check('the live model gets caps as it settles', !!liveFill() && liveFill().visible === true && near(boundsOf(liveFill()).minY, 1.2));
    drawn = drawOnce(ENGINE.Na__SectionCut__RenderCompanionOverlay, above);
    check('so does the other, and its overlay draws them', drawn.length === 1 && !!companionFill() && companionFill().visible === true && near(boundsOf(companionFill()).minY, 1.2));
    ENGINE.Na__SectionCut__SetCompanionRoot(null);
    ENGINE.Na__SectionCut__RemoveAllPlanes();
    check('everything is uncut at the end', materialsUnder(liveRoot).every((m) => m.clippingPlanes === null) && materialsUnder(otherRoot).every((m) => m.clippingPlanes === null));

    console.log('\n' + passed + ' passed, ' + failed + ' failed');
    process.exit(failed > 0 ? 1 : 0);

// endregion -------------------------------------------------------------------
