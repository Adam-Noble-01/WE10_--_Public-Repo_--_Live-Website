// =============================================================================
// TRUEVISION3D - TEST - MATERIAL DUPLICATE SUFFIX NORMALISATION
// =============================================================================
//
// FILE       : Na__Test__MaterialSuffixNormalise__.test.mjs
// NAMESPACE  : Na__Test
// MODULE     : Material Suffix Normalisation Test
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Prove Na__MaterialsSystem__MaterialSwap resolves SketchUp
//              auto-suffixed duplicate SSOT names (e.g. MAT101__Glass__ClearDefault1,
//              MAT617__Metal__Ironmongery__SatinChrome1, MAT160__Generic__PlantFoliage1)
//              back to their canonical SSOT materials, honours exact matches first,
//              and ensures downstream glass/mirror/metal overrides and AO exclusion
//              apply cleanly to previously exported R2 GLBs
// CREATED    : 30-Nov-2026
//
// USAGE:
//     node 80__Testing__PrototypeEnvironment/Na__Test__MaterialSuffixNormalise__.test.mjs
//
//   Exit 0 = every check passed. Exit 1 = at least one did not.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.0.0
// - Initial suite written alongside Na__MaterialsSystem__MaterialSwap.js v1.1.4.
//
// =============================================================================

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const APP_ROOT   = resolve(SCRIPT_DIR, '..');
const MAT_DIR    = resolve(APP_ROOT, '02__Src__AppModules', '20__System__MaterialsSystem');
const THREE_URL  = pathToFileURL(resolve(APP_ROOT, '04__Lib__ThirdParty__VersionLocked', '01__Vendor__ThreeJs__v0.184.0', 'build', 'three.module.js')).href;

const tmpDir = mkdtempSync(join(tmpdir(), 'na-tv3d-mat-suffix-'));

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

try {
    // Load real vendored Three.js and rewrite imports in a temp copy so Node runs without importmap
    const THREE = await import(THREE_URL);
    writeFileSync(join(tmpDir, 'package.json'), '{"type":"module"}\n', 'utf8');

    // Stub AppCore__DataLib__Loader.js (returns null pipeline exclusions for pure material-driven tests)
    writeFileSync(join(tmpDir, 'AppCore__DataLib__Loader.js'), 'export function Na__DataLib__GetPipelineExclusions() { return null; }\n', 'utf8');

    const loaderSrc = readFileSync(join(MAT_DIR, 'Na__MaterialsSystem__LibraryLoader.js'), 'utf8');
    writeFileSync(join(tmpDir, 'Na__MaterialsSystem__LibraryLoader.js'), loaderSrc, 'utf8');

    const swapSrc = readFileSync(join(MAT_DIR, 'Na__MaterialsSystem__MaterialSwap.js'), 'utf8')
        .replace("from 'three'", `from '${THREE_URL}'`)
        .replace("from '../01__AppCore/AppCore__DataLib__Loader.js'", "from './AppCore__DataLib__Loader.js'");
    writeFileSync(join(tmpDir, 'Na__MaterialsSystem__MaterialSwap.js'), swapSrc, 'utf8');

    const { Na__MaterialsSystem__BuildLookup } = await import(pathToFileURL(join(tmpDir, 'Na__MaterialsSystem__LibraryLoader.js')).href);
    const {
        Na__MaterialsSystem__ApplyMaterials,
        Na__MaterialsSystem__ApplyGlassEnvironmentOverrides,
        Na__MaterialsSystem__ApplyMetalEnvironmentOverrides,
        Na__MaterialsSystem__ResolveCanonicalName,
        Na__MaterialsSystem__ResolveMaterialConfig
    } = await import(pathToFileURL(join(tmpDir, 'Na__MaterialsSystem__MaterialSwap.js')).href);

    // Build lookup map from a representative SSOT subset matching Na__DataLib__CoreIndex__Materials__.json
    const ssotSubset = {
        Na__DataLib__CoreIndex__Materials: {
            MAT100__BasicSeries__: {
                MAT101__GenericGlass: {
                    SketchUpName: 'MAT101__Glass__ClearDefault',
                    BaseColor: 'rgb(46, 48, 51)',
                    Opacity: 0.32,
                    Transparent: true,
                    IsDoubleSided: true,
                    PbrRoughness: 0.05,
                    PbrMetallic: 0.0,
                    DepthWrite: false,
                    EnvMapIntensity: 0.8
                },
                MAT160__Generic__PlantFoliage: {
                    SketchUpName: 'MAT160__Generic__PlantFoliage',
                    BaseColor: 'rgb(140, 150, 125)',
                    Opacity: 1.0,
                    Transparent: false,
                    IsDoubleSided: true,
                    DepthWrite: true,
                    PbrRoughness: 0.85,
                    AoExclude: true
                }
            },
            MAT600__MetalSeries__: {
                MAT617__Metal__Ironmongery__SatinChrome: {
                    SketchUpName: 'MAT617__Metal__Ironmongery__SatinChrome',
                    BaseColor: 'rgb(214, 218, 222)',
                    PbrRoughness: 0.35,
                    PbrMetallic: 0.5,
                    EnvMapIntensity: 0.3
                }
            },
            MAT900__TestSeries__: {
                MAT999__DigitBase: {
                    SketchUpName: 'MAT999__Test__Base',
                    BaseColor: 'rgb(100, 100, 100)',
                    Opacity: 0.5,
                    Transparent: true
                },
                MAT999__DigitExact: {
                    SketchUpName: 'MAT999__Test__Base2',
                    BaseColor: 'rgb(200, 200, 200)',
                    Opacity: 0.8,
                    Transparent: true
                }
            }
        }
    };

    const lookupMap = Na__MaterialsSystem__BuildLookup(ssotSubset, true);

    console.log('\n[1] ResolveCanonicalName & ResolveMaterialConfig');
    assert(Na__MaterialsSystem__ResolveCanonicalName('MAT101__Glass__ClearDefault1', lookupMap) === 'MAT101__Glass__ClearDefault', 'MAT101...1 -> canonical');
    assert(Na__MaterialsSystem__ResolveCanonicalName('MAT101__Glass__ClearDefault2', lookupMap) === 'MAT101__Glass__ClearDefault', 'MAT101...2 -> canonical');
    assert(Na__MaterialsSystem__ResolveCanonicalName('MAT617__Metal__Ironmongery__SatinChrome1', lookupMap) === 'MAT617__Metal__Ironmongery__SatinChrome', 'MAT617...1 -> canonical');
    assert(Na__MaterialsSystem__ResolveCanonicalName('MAT160__Generic__PlantFoliage1', lookupMap) === 'MAT160__Generic__PlantFoliage', 'MAT160...1 -> canonical');
    assert(Na__MaterialsSystem__ResolveCanonicalName('MAT165__Generic__FlowerPetals1', lookupMap) === 'MAT165__Generic__FlowerPetals', 'MAT165...1 -> built-in flower petal canonical');
    assert(Na__MaterialsSystem__ResolveCanonicalName('MAT999__Test__Base2', lookupMap) === 'MAT999__Test__Base2', 'Exact SSOT key ending in digit takes precedence over stripped base');
    assert(Na__MaterialsSystem__ResolveCanonicalName('MAT999__Test__Base3', lookupMap) === 'MAT999__Test__Base', 'Unlisted digit suffix falls back to stripped base');
    assert(Na__MaterialsSystem__ResolveCanonicalName('MAT701__Glass__BlackenedGlass', lookupMap) === 'MAT701__Glass__BlackenedGlass', 'Non-suffixed unknown MAT code stays unchanged');
    assert(Na__MaterialsSystem__ResolveMaterialConfig('MAT101__Glass__ClearDefault1', lookupMap)?.Opacity === 0.32, 'ResolveMaterialConfig returns SSOT config for MAT101...1');

    console.log('\n[2] ApplyMaterials + Environment Overrides + AO Exclusion on Simulated Old R2 GLB');
    const group = new THREE.Group();
    const geom  = new THREE.BoxGeometry(1, 1, 1);

    const meshGlassExact   = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ name: 'MAT101__Glass__ClearDefault', transparent: false, opacity: 1.0 }));
    const meshGlassSuffix1 = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ name: 'MAT101__Glass__ClearDefault1', transparent: false, opacity: 1.0 }));
    const meshGlassSuffix2 = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ name: 'MAT101__Glass__ClearDefault2', transparent: false, opacity: 1.0 }));
    const meshSatinSuffix1 = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ name: 'MAT617__Metal__Ironmongery__SatinChrome1', metalness: 0.0, roughness: 1.0 }));
    const meshFoliageSfx1  = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ name: 'MAT160__Generic__PlantFoliage1', roughness: 1.0 }));
    const meshUnknown      = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ name: 'MAT701__Glass__BlackenedGlass', transparent: true, opacity: 0.4 }));
    group.add(meshGlassExact, meshGlassSuffix1, meshGlassSuffix2, meshSatinSuffix1, meshFoliageSfx1, meshUnknown);

    await Na__MaterialsSystem__ApplyMaterials(group, lookupMap, { MaterialsSystem__Config__PolygonOffsetFactor: 2, MaterialsSystem__Config__PolygonOffsetUnits: 2 });

    assert(meshGlassSuffix1.material.name === 'MAT101__Glass__ClearDefault', 'Shower glass mesh receives canonical MAT101 name');
    assert(meshGlassSuffix1.material.transparent === true && Math.abs(meshGlassSuffix1.material.opacity - 0.32) < 1e-6, 'Shower glass becomes transparent (0.32)');
    assert(meshGlassSuffix1.material.side === THREE.DoubleSide && meshGlassSuffix1.material.depthWrite === false, 'Shower glass is double-sided with depthWrite false');
    assert(meshGlassSuffix1.material === meshGlassExact.material && meshGlassSuffix2.material === meshGlassExact.material, 'All MAT101 exact & suffixed meshes share one cached material instance');
    assert(meshSatinSuffix1.material.name === 'MAT617__Metal__Ironmongery__SatinChrome', 'Shower SatinChrome receives canonical MAT617 name');
    assert(Math.abs(meshSatinSuffix1.material.metalness - 0.5) < 1e-6 && Math.abs(meshSatinSuffix1.material.roughness - 0.35) < 1e-6, 'Shower SatinChrome gets metallic 0.5 & roughness 0.35');
    assert(meshFoliageSfx1.material.name === 'MAT160__Generic__PlantFoliage', 'Foliage receives canonical MAT160 name');
    assert(meshFoliageSfx1.userData.na_aoExclude === true, 'Suffixed foliage still gets AO exclusion on layer 1');
    assert(meshUnknown.material.name === 'MAT701__Glass__BlackenedGlass' && meshUnknown.material.transparent === true, 'Unknown MAT701 preserves GLB fallback material');

    // Downstream glass & metal environment overrides match canonical names cleanly
    const fakeEnv = new THREE.Texture();
    Na__MaterialsSystem__ApplyGlassEnvironmentOverrides(group, fakeEnv, { targetMaterialName: 'MAT101__Glass__ClearDefault', envMapIntensity: 0.3 });
    Na__MaterialsSystem__ApplyMetalEnvironmentOverrides(group, fakeEnv, { materialPattern: '^MAT617__', lookupMap });
    assert(meshGlassSuffix1.material.envMap === fakeEnv && Math.abs(meshGlassSuffix1.material.envMapIntensity - 0.3) < 1e-6, 'Glass env override reaches previously suffixed shower glass');
    assert(meshSatinSuffix1.material.envMap === fakeEnv && Math.abs(meshSatinSuffix1.material.envMapIntensity - 0.3) < 1e-6, 'Metal env override reaches previously suffixed SatinChrome');

    console.log(`\nResult: ${passed} passed, ${failed} failed.`);
    if (failed > 0) process.exitCode = 1;
} finally {
    rmSync(tmpDir, { recursive: true, force: true });
}
