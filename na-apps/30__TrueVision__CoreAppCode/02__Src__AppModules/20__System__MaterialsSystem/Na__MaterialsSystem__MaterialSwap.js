// =============================================================================
// TRUEVISION3D - MATERIALS SYSTEM - MATERIAL SWAP
// =============================================================================
//
// FILE       : Na__MaterialsSystem__MaterialSwap.js
// NAMESPACE  : Na__MaterialsSystem
// MODULE     : MaterialSwap
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Traverse loaded models and swap materials based on the library
// CREATED    : 23-Feb-2026
//
// DESCRIPTION:
// - Traverses a THREE.Group scene graph after model loading.
// - Checks each mesh node's material.name against the materials lookup map.
// - If a match is found, creates a new THREE.MeshStandardMaterial with PBR
//   properties from the library config and applies it to the mesh.
// - If no match is found, the existing material (whitecard) is preserved.
// - Supports optional texture URL hot-swapping from TextureMaps config.
// - Handles IsDoubleSided, Transparent, DepthWrite, and EnvMapIntensity.
// - AoExclude: true in the library config assigns a mesh to THREE.js layer 1
//   and tags node.userData.na_aoExclude = true. The render pipeline disables
//   layer 1 on the camera during depth pre-passes so the SSAO shader never
//   receives depth data for these meshes (foliage, plants, etc.).
// - WATER: a material that is water (an SSOT entry with WaterSurface, a GLB
//   material with extras.Na__WaterSurface from the GLB Builder 2.16.0, or a
//   MAT###__Water__ name) becomes TrueVision's whitecard water, styled by the
//   app as the glass and the mirror are: clear, what lies under the surface
//   seen through it and bent by gentle waves (refraction), reflecting a grey
//   whitecard sky rather than the HDR, with a faint grey-green tint. The SSOT
//   says WHAT is water and holds its ripple map; the app config's
//   MaterialsSystem__Config__WaterSurface block says how it looks here
//   (Na__MaterialsSystem__CreateWaterMaterial).
// - METALS: a metal has no envMap unless the config's
//   Scene__Environment__MetalMaterialPattern names it; then it reflects the
//   scene environment at its SSOT EnvMapIntensity (ApplyMetalEnvironment-
//   Overrides). Today only MAT617 satin chrome: a soft sheen, never a mirror.
// - FLOWER PETALS: MAT165__Generic__FlowerPetals (SSOT 1.13.0) and any
//   MAT###__*FlowerPetal* name resolve as soft translucent matte double-sided
//   petals (Opacity 0.85, DepthWrite false, AoExclude true -> layer 1, no
//   shadow casting), using the SSOT entry first and built-in defaults if the
//   fetched SSOT copy predates 1.13.0.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.1.4 (v2.190.5)
// - SketchUp duplicate material suffix normalisation (Adam, 30-Nov-2026,
//   SK02 internal shower screens and pendant glass bulbs rendering opaque):
//   added Na__MaterialsSystem__ResolveCanonicalName so indexed material names
//   suffixed with trailing digits by SketchUp on component import (such as
//   MAT101__Glass__ClearDefault1, MAT101__Glass__ClearDefault2,
//   MAT617__Metal__Ironmongery__SatinChrome1, MAT160__Generic__PlantFoliage1)
//   resolve back to their canonical SSOT entry when an exact lookup misses.
//   Exact SSOT matches always take priority. Swapped materials carry their
//   canonical SketchUpName, so ApplyGlassEnvironmentOverrides,
//   ApplyMirrorEnvironmentOverrides, ApplyMetalEnvironmentOverrides and AO
//   exclusion all apply cleanly even to previously exported R2 GLBs.
//
// 29-Nov-2026 - Version 1.1.3 (v2.189.16)
// - Flower petals (Adam, 29-Nov-2026, Vanity Unit Library hydrangea blooms):
//   added built-in fallback handling (Na__MaterialsSystem__FLOWER_PETAL_DEFAULTS)
//   for MAT165__Generic__FlowerPetals (SSOT 1.13.0) so translucent double-sided
//   flower petals render with soft transparency (Opacity 0.85, DepthWrite false),
//   AO/profile-line layer 1 exclusion, and castShadow false even before the SSOT
//   is pushed to GitHub main. The SSOT entry always takes priority once present.
//
// 29-Nov-2026 - Version 1.1.2 (v2.189.14)
// - Satin chrome (Adam, 29-Nov-2026: "We need kind of an indication of
//   metal, but without it being glossy and reflective"; he chose D2). New
//   export ApplyMetalEnvironmentOverrides gives the scene environment to the
//   metals the config's Scene__Environment__MetalMaterialPattern names
//   (^MAT617__, the SSOT 1.12.0 satin chrome), at each one's own SSOT
//   EnvMapIntensity read from the lookup map (a name the SSOT does not hold
//   is left alone). MAT612 to MAT616 are not matched and draw as before.
//
// 29-Nov-2026 - Version 1.1.1 (v2.189.13)
// - Whitecard water (Adam, 29-Nov-2026, of the SK02 hot tub: "the water is
//   just far too saturated and blue. It sticks out like a sore thumb" and
//   "Just like with the glass and the mirror textures ... we need to do a
//   similar thing with the water"). The SSOT's teal at 0.65 over the HDR's
//   blue sky is gone. Water is now a MeshPhysicalMaterial with transmission,
//   so the tub's floor and seats are seen through it, bent by the surface.
//   The surface is deformed by eight directional waves worked out in the
//   shader in world space (no tile to repeat, each wave faded out as it nears
//   the pixel's size); the SSOT's ripple map stays only as faint detail. It
//   reflects a grey whitecard sky drawn in the shader. Every value is in the
//   app config (MaterialsSystem__Config__WaterSurface); Refraction false gives
//   a cheaper blended water. The refraction pass is drawn at half size.
//   ApplyWaterEnvironmentOverrides now keeps the HDR off water.
//
// 17-Nov-2026 - Version 1.1.0 (v2.188.0)
// - Water surfaces (Adam, with the SK02 hot tub: "add handling for a water
//   material"). The SSOT's MAT150__Water__ClearDefault (SSOT 1.10.0), any
//   MAT###__Water__ name, or a GLB material the GLB Builder marked as water
//   is swapped for a water surface even where the app's copy of the SSOT
//   has no entry for it, its ripple map from the SSOT's NormalUrl or the
//   app's own copy (07__AppAssets__Textures). AO-excluded like foliage.
//   New export ApplyWaterEnvironmentOverrides, called beside the glass one.
//
// 23-Feb-2026 - Version 1.0.0
// - The material swap from the materials library.
//
// =============================================================================

import * as THREE from 'three';
import { Na__MaterialsSystem__IsIndexedName } from './Na__MaterialsSystem__LibraryLoader.js';
import { Na__DataLib__GetPipelineExclusions } from '../01__AppCore/AppCore__DataLib__Loader.js';


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Shared Texture Loader Instance
    // ------------------------------------------------------------
    const Na__MaterialsSystem__TextureLoader = new THREE.TextureLoader();     // <-- Reused for all texture loads
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Water Surfaces (v2.188.0)
    // ------------------------------------------------------------
    const Na__MaterialsSystem__WATER_NAME_PATTERN = /^MAT\d{3}__Water__/;   // <-- Water by name, whatever the app's SSOT copy holds
    const Na__MaterialsSystem__WATER_DEFAULTS     = Object.freeze({         // <-- MAT150__GenericWater (SSOT 1.10.0), for water the SSOT copy lacks
        SketchUpName    : 'MAT150__Water__ClearDefault',
        WaterSurface    : Object.freeze({ TileSizeMm: 700, SecondTileSizeMm: 430, RippleStrength: 1.4 })
    });
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Translucent Flower Petals (v2.189.16)
    // ------------------------------------------------------------
    // Matches MAT165__Generic__FlowerPetals (SSOT 1.13.0) or any indexed
    // FlowerPetal material so translucent single-plane blooms render
    // double-sided and AO-excluded even before the SSOT is pushed to main.
    // ------------------------------------------------------------
    const Na__MaterialsSystem__FLOWER_PETAL_NAME_PATTERN = /^MAT165__Generic__FlowerPetals$|^MAT\d{3}__.*FlowerPetal/i;
    const Na__MaterialsSystem__FLOWER_PETAL_DEFAULTS     = Object.freeze({
        SketchUpName       : 'MAT165__Generic__FlowerPetals',
        BaseColor          : 'rgb(245, 243, 238)',
        Opacity            : 0.85,
        Transparent        : true,
        IsDoubleSided      : true,
        DepthWrite         : false,
        PbrRoughness       : 0.85,
        PbrMetallic        : 0.0,
        EnvMapIntensity    : 0.0,
        AoExclude          : true,
        ProfileLineExclude : true
    });
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Whitecard Water Look (v2.189.13)
    // ------------------------------------------------------------
    // How TrueVision draws water, whatever colour the SSOT gives it: the app
    // config's MaterialsSystem__Config__WaterSurface block, key by key as
    // MaterialsSystem__Water__<Key>, over these. Colours are sRGB as seen on
    // screen; lengths are integer mm.
    // ------------------------------------------------------------
    const Na__MaterialsSystem__WATER_LOOK_DEFAULTS = Object.freeze({
        Refraction            : true,                   // <-- See through the moving surface (transmission); false is the cheaper blended water
        RefractionResolution  : 0.5,                    // <-- The refraction pass's size against the screen's (0.25 to 1)
        RefractionDepthMm     : 60,                     // <-- How far what is under the surface is bent by it
        TintColour            : 'rgb(238, 243, 243)',   // <-- What light picks up crossing the surface
        DepthColour           : 'rgb(200, 216, 216)',   // <-- What it tends to through the water; the blended water's colour
        DepthDistanceMm       : 3000,                   // <-- Water this deep takes the DepthColour
        BlendedOpacityDown    : 0.25,                   // <-- Refraction false: opacity looking straight down
        BlendedOpacityGrazing : 0.95,                   // <-- Refraction false: opacity looking along the surface
        Roughness             : 0.05,
        WaveLengthMm          : 1000,                   // <-- The longest of the eight waves; each next one is 0.72 of the last
        WaveSlope             : 0.12,                   // <-- The longest wave's steepness
        WaveFalloff           : 0.35,                   // <-- 0 keeps the short waves as steep; 1 takes 0.72 off each in turn
        WaveDirectionDeg      : 30,                     // <-- The breeze, in plan
        WaveSpreadDeg         : 69,                     // <-- The whole fan of wave directions about it
        RippleMapStrength     : 0.05,                   // <-- The SSOT's ripple map, as fine detail only
        SkyZenith             : 0.5,                    // <-- The whitecard sky it reflects: overhead
        SkyHorizon            : 1.0,                    // <-- At the horizon
        SkyBelow              : 0.55                    // <-- Below it (a steep wave seen low)
    });
    const Na__MaterialsSystem__WATER_IOR          = 1.333;                  // <-- Water's index of refraction
    const Na__MaterialsSystem__WATER_NORMAL_FALLBACK_URL                   // <-- The SSOT's ripple map, kept with the app (offline, or before the SSOT is pushed)
        = './01__AppAssets__TrueVision/07__AppAssets__Textures/MAT150__Water__ClearDefault__Normal__.png';
    const Na__MaterialsSystem__WaterNormalCache   = new Map();             // <-- Ripple map URL -> Promise<THREE.Texture|null>, one load each
    const Na__MaterialsSystem__WaterState         = new WeakMap();         // <-- Water material -> its shader uniforms
    let   Na__MaterialsSystem__WaterFlatNormal    = null;                  // <-- 1 x 1 level normal, until a ripple map loads
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Colour Parsing Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Parse RGB String to THREE.Color
    // ------------------------------------------------------------
    // Accepts "rgb(R, G, B)" format and returns a THREE.Color.
    // Returns white if parsing fails.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ParseRgbString(rgbString) {
        if (!rgbString || typeof rgbString !== 'string') {
            return new THREE.Color(1, 1, 1);                                  // <-- Fallback white
        }

        const match = rgbString.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
        if (!match) {
            return new THREE.Color(1, 1, 1);                                  // <-- Fallback white
        }

        return new THREE.Color(
            parseInt(match[1], 10) / 255.0,                                   // <-- R normalised to 0-1
            parseInt(match[2], 10) / 255.0,                                   // <-- G normalised to 0-1
            parseInt(match[3], 10) / 255.0                                    // <-- B normalised to 0-1
        );
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Texture Loading Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Load Texture from URL (Async, Nullable)
    // ------------------------------------------------------------
    // Returns a Promise that resolves to a THREE.Texture or null.
    // Silently returns null if the URL is null/undefined.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__LoadTexture(textureUrl) {
        if (!textureUrl) return Promise.resolve(null);                        // <-- No URL, no texture

        return new Promise((resolve) => {
            Na__MaterialsSystem__TextureLoader.load(
                textureUrl,
                (texture) => {
                    texture.colorSpace = THREE.SRGBColorSpace;                // <-- Ensure correct colour space
                    resolve(texture);
                },
                undefined,
                (error) => {
                    console.warn(`[MaterialsSystem] Texture load failed: ${textureUrl}`, error);
                    resolve(null);                                            // <-- Graceful fallback
                }
            );
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Material Creation
// -----------------------------------------------------------------------------

    // FUNCTION | Create PBR Material from Library Config
    // ------------------------------------------------------------
    // Builds a THREE.MeshStandardMaterial using the full set of PBR
    // properties from a material library config entry. Handles
    // transparency, double-sided rendering, depth write, and
    // environment map intensity.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__CreatePbrMaterial(config, polygonOffsetConfig) {
        const baseColor = Na__MaterialsSystem__ParseRgbString(config.BaseColor);
        const emissive  = Na__MaterialsSystem__ParseRgbString(config.EmissiveFactor || 'rgb(0,0,0)');

        const isTransparent  = (config.Transparent === true);                 // <-- Explicit opt-in, defaults false
        const isDoubleSided  = (config.IsDoubleSided === true);              // <-- Explicit opt-in, defaults false (single-sided is more performant)
        const depthWrite     = (config.DepthWrite !== false);                 // <-- Defaults true, only false when explicitly set
        const opacity        = (typeof config.Opacity === 'number') ? config.Opacity : 1.0;

        const materialParams = {
            color               : baseColor,
            roughness           : (typeof config.PbrRoughness === 'number') ? config.PbrRoughness : 1.0,
            metalness           : (typeof config.PbrMetallic  === 'number') ? config.PbrMetallic  : 0.0,
            transparent         : isTransparent,
            opacity             : opacity,
            side                : isDoubleSided ? THREE.DoubleSide : THREE.FrontSide,
            depthWrite          : depthWrite,
            emissive            : emissive,
            emissiveIntensity   : (typeof config.EmissiveIntensity === 'number') ? config.EmissiveIntensity : 0.0,
            envMapIntensity     : (typeof config.EnvMapIntensity === 'number') ? config.EnvMapIntensity : 0.0,
            polygonOffset       : true,
            polygonOffsetFactor : polygonOffsetConfig.factor,
            polygonOffsetUnits  : polygonOffsetConfig.units
        };

        if (typeof config.AlphaTest === 'number' && config.AlphaTest > 0) {
            materialParams.alphaTest = config.AlphaTest;                      // <-- Alpha testing threshold
        }

        const material  = new THREE.MeshStandardMaterial(materialParams);
        material.name   = config.SketchUpName || '';                          // <-- Preserve material name for debugging

        return material;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Texture Application
// -----------------------------------------------------------------------------

    // FUNCTION | Apply Texture Maps to Material (Async)
    // ------------------------------------------------------------
    // Reads the TextureMaps section of a config and loads any
    // non-null URLs, assigning them to the correct material slots.
    // Returns a Promise that resolves when all textures are loaded.
    // ------------------------------------------------------------
    async function Na__MaterialsSystem__ApplyTextureMaps(material, config) {
        const textureMaps = config.TextureMaps;
        if (!textureMaps) return;                                             // <-- No texture maps section

        const loadPromises = [];                                              // <-- Parallel texture loads

        if (textureMaps.BaseColorUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.BaseColorUrl).then((tex) => {
                    if (tex) material.map = tex;                              // <-- Base colour / diffuse map
                })
            );
        }

        if (textureMaps.NormalUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.NormalUrl).then((tex) => {
                    if (tex) {
                        tex.colorSpace = THREE.LinearSRGBColorSpace;          // <-- Normal maps are linear
                        material.normalMap = tex;
                        if (typeof config.NormalScale === 'number') {
                            material.normalScale = new THREE.Vector2(config.NormalScale, config.NormalScale);
                        }
                    }
                })
            );
        }

        if (textureMaps.RoughnessUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.RoughnessUrl).then((tex) => {
                    if (tex) {
                        tex.colorSpace = THREE.LinearSRGBColorSpace;          // <-- Roughness is linear
                        material.roughnessMap = tex;
                    }
                })
            );
        }

        if (textureMaps.MetallicUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.MetallicUrl).then((tex) => {
                    if (tex) {
                        tex.colorSpace = THREE.LinearSRGBColorSpace;          // <-- Metallic is linear
                        material.metalnessMap = tex;
                    }
                })
            );
        }

        if (textureMaps.EmissiveUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.EmissiveUrl).then((tex) => {
                    if (tex) material.emissiveMap = tex;                      // <-- Emissive map
                })
            );
        }

        if (textureMaps.OcclusionUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.OcclusionUrl).then((tex) => {
                    if (tex) {
                        tex.colorSpace = THREE.LinearSRGBColorSpace;          // <-- AO is linear
                        material.aoMap = tex;
                        if (typeof config.OcclusionStrength === 'number') {
                            material.aoMapIntensity = config.OcclusionStrength;
                        }
                    }
                })
            );
        }

        if (textureMaps.AlphaUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.AlphaUrl).then((tex) => {
                    if (tex) {
                        tex.colorSpace = THREE.LinearSRGBColorSpace;          // <-- Alpha is linear
                        material.alphaMap   = tex;
                        material.transparent = true;                          // <-- Force transparency when alpha map present
                    }
                })
            );
        }

        await Promise.all(loadPromises);                                      // <-- Wait for all textures
        material.needsUpdate = true;                                          // <-- Flag material for GPU upload
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pipeline Exclusion Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read Ambient-Occlusion Exclusion Tokens from DataLib
    // ------------------------------------------------------------
    // Returns { tokens: [...], matchMode: 'contains'|'prefix' } sourced from
    // the Components DataLib Na__DataLib__PipelineExclusions section, or an
    // empty token list when unavailable.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__GetAoExclusionTokens() {
        const exclusions = Na__DataLib__GetPipelineExclusions();
        if (!exclusions) return { tokens: [], matchMode: 'contains' };

        const aoSection = exclusions.Na__DataLib__PipelineExclusions__AmbientOcclusion;
        const tokens    = (aoSection && Array.isArray(aoSection.Names)) ? aoSection.Names : [];
        const matchMode = (typeof exclusions.MatchMode === 'string') ? exclusions.MatchMode : 'contains';
        return { tokens, matchMode };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Test a Name Against Exclusion Tokens
    // ------------------------------------------------------------
    function Na__MaterialsSystem__NameMatchesExclusion(name, tokens, matchMode) {
        if (!name || !tokens || tokens.length === 0) return false;
        for (const token of tokens) {
            if (!token) continue;
            if (matchMode === 'contains') {
                if (name.includes(token)) return true;
            } else if (name.startsWith(token) || token.startsWith(name)) {
                return true;
            }
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Test a Node or Any Ancestor Against Exclusion Tokens
    // ------------------------------------------------------------
    function Na__MaterialsSystem__NodeOrAncestorExcluded(node, tokens, matchMode) {
        if (!tokens || tokens.length === 0) return false;
        let current = node;
        while (current) {
            if (Na__MaterialsSystem__NameMatchesExclusion(current.name, tokens, matchMode)) {
                return true;
            }
            current = current.parent;
        }
        return false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Water Surfaces
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A 1 x 1 Level Normal Map
    // ------------------------------------------------------------
    // Holds a water material's normal map slot until the ripple map has
    // loaded, so the shader always samples a valid texture.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__FlatNormalTexture() {
        if (!Na__MaterialsSystem__WaterFlatNormal) {
            Na__MaterialsSystem__WaterFlatNormal = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat);
            Na__MaterialsSystem__WaterFlatNormal.needsUpdate = true;
        }
        return Na__MaterialsSystem__WaterFlatNormal;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Water Settings for a Material, or Null
    // ------------------------------------------------------------
    // A material is water when its SSOT entry carries WaterSurface, when its
    // GLB material carries extras.Na__WaterSurface (GLB Builder 2.16.0 on, read
    // by GLTFLoader into userData), or when its name is MAT###__Water__. The
    // first that answers wins: the SSOT stays the authority, and a GLB or a
    // name still works while the app's copy of the SSOT (GitHub main) has no
    // entry for it.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__WaterSettings(materialName, config, sourceMaterial) {
        if (config && config.WaterSurface && typeof config.WaterSurface === 'object') {
            return config.WaterSurface;                                       // <-- The SSOT entry
        }
        const fromGlb = (sourceMaterial && sourceMaterial.userData) ? sourceMaterial.userData.Na__WaterSurface : null;
        if (fromGlb && typeof fromGlb === 'object') {
            return fromGlb;                                                   // <-- The GLB Builder's extras
        }
        if (materialName && Na__MaterialsSystem__WATER_NAME_PATTERN.test(materialName)) {
            return Na__MaterialsSystem__WATER_DEFAULTS.WaterSurface;          // <-- The name alone
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Canonical SSOT Material Name
    // ------------------------------------------------------------
    // SketchUp appends a trailing integer (e.g. MAT101__Glass__ClearDefault1,
    // MAT617__Metal__Ironmongery__SatinChrome1) whenever an imported component
    // carries an SSOT material whose PBR flags, colour, opacity or attribute
    // dictionaries differ from an existing model material of the same name.
    // Exact SSOT match always wins; only when the exact name is absent from
    // lookupMap do we strip trailing digits and resolve to that base name if
    // the SSOT (or built-in flower-petal / water patterns) recognises it.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ResolveCanonicalName(materialName, lookupMap) {
        if (!materialName || typeof materialName !== 'string') return materialName;
        if (lookupMap && lookupMap.has(materialName)) return materialName;

        if (Na__MaterialsSystem__IsIndexedName(materialName)) {
            const stripped = materialName.replace(/\d+$/, '');
            if (stripped !== materialName) {
                if (lookupMap && lookupMap.has(stripped)) {
                    return stripped;
                }
                if (Na__MaterialsSystem__FLOWER_PETAL_NAME_PATTERN.test(stripped)
                    || Na__MaterialsSystem__WATER_NAME_PATTERN.test(stripped)) {
                    return stripped;
                }
            }
        }
        return materialName;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Material Config From SSOT or Built-In Defaults
    // ------------------------------------------------------------
    // The SSOT lookup map always wins when it holds the entry (exact name
    // first, then suffix-normalised canonical name for SketchUp import
    // duplicates). If the fetched SSOT copy predates MAT165__Generic__FlowerPetals
    // (SSOT 1.13.0), fall back to Na__MaterialsSystem__FLOWER_PETAL_DEFAULTS so
    // translucent petals render double-sided and AO-excluded without waiting on
    // a GitHub push.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ResolveMaterialConfig(materialName, lookupMap) {
        const canonicalName = Na__MaterialsSystem__ResolveCanonicalName(materialName, lookupMap);
        const ssotConfig    = lookupMap ? lookupMap.get(canonicalName) : null;
        if (ssotConfig) return ssotConfig;
        if (canonicalName && Na__MaterialsSystem__FLOWER_PETAL_NAME_PATTERN.test(canonicalName)) {
            return Object.assign({}, Na__MaterialsSystem__FLOWER_PETAL_DEFAULTS, { SketchUpName: canonicalName });
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is This Material a Water Surface
    // ------------------------------------------------------------
    function Na__MaterialsSystem__IsWaterMaterial(material) {
        return !!(material && material.userData && material.userData.na_isWater === true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Whitecard Water Look, From the App Config
    // ------------------------------------------------------------
    // Each MaterialsSystem__Water__<Key> of the config's
    // MaterialsSystem__Config__WaterSurface block over its default, taken only
    // when it is the same kind of value (a finite number, a string, a boolean).
    // ------------------------------------------------------------
    function Na__MaterialsSystem__WaterLook(materialsConfig) {
        const block = (materialsConfig && materialsConfig.MaterialsSystem__Config__WaterSurface
            && typeof materialsConfig.MaterialsSystem__Config__WaterSurface === 'object')
            ? materialsConfig.MaterialsSystem__Config__WaterSurface
            : {};
        const look = {};
        for (const [key, fallback] of Object.entries(Na__MaterialsSystem__WATER_LOOK_DEFAULTS)) {
            const value = block[`MaterialsSystem__Water__${key}`];
            const fits  = (typeof value === typeof fallback) && (typeof value !== 'number' || Number.isFinite(value));
            look[key]   = fits ? value : fallback;
        }
        return look;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An sRGB "rgb(R, G, B)" Colour, as Seen on Screen
    // ------------------------------------------------------------
    // setStyle reads it as sRGB and converts it into the working colour space,
    // so the colour in the config is the colour on screen.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ScreenColour(style, fallbackStyle) {
        const valid = (typeof style === 'string') && /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/.test(style.trim());
        return new THREE.Color().setStyle(valid ? style.trim() : fallbackStyle);
    }
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Water Shader Chunks (v2.189.13)
    // ------------------------------------------------------------
    // Injected into three's own standard and physical shaders, so log depth,
    // the section clip planes, fog and transmission keep working.
    // - The vertex shader passes on the world position.
    // - The surface: eight directional waves (the longest WaveLengthMm, each
    //   next 0.72 of the last, fanned about the breeze), summed as slopes in
    //   world plan, their crests bent a little so none runs straight. Each is
    //   faded out as its length nears the pixel's footprint, so far water is
    //   calm rather than shimmering. The SSOT's ripple map is added faintly,
    //   in two layers of different sizes. World space because a GLB's UVs
    //   follow SketchUp's texture placement, or are missing from a whitecard
    //   export.
    // - The reflection: a grey whitecard sky (SkyZenith overhead, SkyHorizon
    //   at the horizon, SkyBelow under it), never the HDR, whose blue sky and
    //   brown field made water bold. Any image light is greyed too.
    // - The blended water only (NA_WATER_BLENDED): its opacity runs from
    //   BlendedOpacityDown looking down to BlendedOpacityGrazing along the
    //   surface (Schlick), so it is clear from above and a sheen when low.
    // ------------------------------------------------------------
    const Na__MaterialsSystem__WATER_VERTEX_COMMON = '#include <common>\nvarying vec3 vNaWaterWorldPos;';
    const Na__MaterialsSystem__WATER_VERTEX_WORLDPOS = [
        '#include <worldpos_vertex>',
        'vec4 naWaterWorld = vec4( transformed, 1.0 );',
        '#ifdef USE_BATCHING',
        '    naWaterWorld = batchingMatrix * naWaterWorld;',
        '#endif',
        '#ifdef USE_INSTANCING',
        '    naWaterWorld = instanceMatrix * naWaterWorld;',
        '#endif',
        'vNaWaterWorldPos = ( modelMatrix * naWaterWorld ).xyz;'
    ].join('\n');
    const Na__MaterialsSystem__WATER_FRAGMENT_PARS = [
        '#include <common>',
        'uniform sampler2D naWaterNormalMap;',
        'uniform vec2  naWaterTile;',
        'uniform float naWaterRipple;',
        'uniform vec3  naWaterWave;',
        'uniform vec2  naWaterWaveDir;',
        'uniform vec3  naWaterSky;',
        'uniform vec2  naWaterOpacity;',
        'varying vec3  vNaWaterWorldPos;',
        'vec2 naWaterWaveGradient( vec2 p, float foot ) {',
        '    vec2  g      = vec2( 0.0 );',
        '    float lambda = naWaterWave.x;',
        '    float slope  = naWaterWave.y;',
        '    float decay  = mix( 1.0, 0.72, naWaterWave.z );',
        '    for ( int i = 0; i < 8; i ++ ) {',
        '        float fi = float( i );',
        '        float a  = naWaterWaveDir.x + ( fract( fi * 0.618034 ) - 0.5 ) * naWaterWaveDir.y;',
        '        vec2  d  = vec2( cos( a ), sin( a ) );',
        '        float k  = 6.2831853 / lambda;',
        '        float ph = fi * 1.7 + 0.9 * sin( dot( p, vec2( - d.y, d.x ) ) * k * 0.31 + fi );',
        '        g       += d * cos( dot( p, d ) * k + ph ) * slope * smoothstep( 2.0 * foot, 6.0 * foot, lambda );',
        '        lambda  *= 0.72;',
        '        slope   *= decay;',
        '    }',
        '    return g;',
        '}'
    ].join('\n');
    const Na__MaterialsSystem__WATER_FRAGMENT_NORMAL = [
        '#include <normal_fragment_maps>',
        '{',
        '    vec2  naPlan   = vec2( vNaWaterWorldPos.x, - vNaWaterWorldPos.z );',
        '    vec2  naFw     = fwidth( naPlan );',
        '    vec2  naWave   = naWaterWaveGradient( naPlan, max( naFw.x, naFw.y ) );',
        '    vec2  naRipple = ( texture2D( naWaterNormalMap, naPlan / naWaterTile.x ).xy * 2.0 - 1.0 )',
        '                   + ( texture2D( naWaterNormalMap, naPlan / naWaterTile.y + vec2( 0.37, 0.61 ) ).xy * 2.0 - 1.0 );',
        '    vec3  naWorldN = normalize( vec3( - naWave.x + naRipple.x * naWaterRipple, 1.0, naWave.y - naRipple.y * naWaterRipple ) ) * faceDirection;',
        '    normal = normalize( ( viewMatrix * vec4( naWorldN, 0.0 ) ).xyz );',
        '}'
    ].join('\n');
    const Na__MaterialsSystem__WATER_FRAGMENT_SKY = [
        '#include <lights_fragment_maps>',
        '#if defined( RE_IndirectSpecular )',
        '{',
        '    vec3  naRef = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix );',
        '    float naSky = naRef.y >= 0.0',
        '        ? mix( naWaterSky.y, naWaterSky.x, pow( clamp( naRef.y, 0.0, 1.0 ), 0.6 ) )',
        '        : mix( naWaterSky.y, naWaterSky.z, clamp( - naRef.y * 4.0, 0.0, 1.0 ) );',
        '    radiance = vec3( naSky );',
        '}',
        '#endif',
        '#if defined( RE_IndirectDiffuse )',
        '    iblIrradiance = vec3( dot( iblIrradiance, vec3( 0.2126, 0.7152, 0.0722 ) ) );',
        '#endif'
    ].join('\n');
    const Na__MaterialsSystem__WATER_FRAGMENT_ALPHA = [
        '#ifdef NA_WATER_BLENDED',
        '{',
        '    vec3  naView    = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition );',
        '    float naFresnel = pow( 1.0 - clamp( abs( dot( normal, naView ) ), 0.0, 1.0 ), 5.0 );',
        '    diffuseColor.a  = mix( naWaterOpacity.x, naWaterOpacity.y, naFresnel );',
        '}',
        '#endif',
        '#include <opaque_fragment>'
    ].join('\n');
    // ------------------------------------------------------------


    // FUNCTION | Create a Water Surface Material
    // ------------------------------------------------------------
    // TrueVision's whitecard water, from the look (Na__MaterialsSystem__WaterLook)
    // and the SSOT's WaterSurface (its ripple map's two tile sizes). The SSOT's
    // colour, opacity and RippleStrength are SketchUp's and other renderers';
    // the look here is the app's own, as the glass and the mirror are.
    // - Refraction (the default): a MeshPhysicalMaterial with transmission, so
    //   what is under the surface is drawn through it, bent by the waves and
    //   tinted towards DepthColour. Not blended, so it writes depth. three draws
    //   the opaque scene into a picture first whenever water is on screen; that
    //   picture is RefractionResolution of the screen's size, set on the
    //   renderer as the water is drawn (the app's only transmissive material),
    //   so it holds from the next frame.
    // - Blended (Refraction false): a MeshStandardMaterial, transparent, no
    //   depth write, in DepthColour, its opacity by the view (Schlick).
    // Still water: no clock, so the progressive refinement settles on it like
    // everything else. The uniforms live in a WeakMap, not in userData: a
    // material clone copies userData through JSON, which must not meet a
    // texture.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__CreateWaterMaterial(water, polygonOffsetConfig, look) {
        const defaults   = Na__MaterialsSystem__WATER_LOOK_DEFAULTS;
        const refraction = (look.Refraction === true);
        const shared     = {
            roughness           : Math.min(1, Math.max(0, look.Roughness)),
            metalness           : 0.0,
            side                : THREE.DoubleSide,
            polygonOffset       : true,
            polygonOffsetFactor : polygonOffsetConfig.factor,
            polygonOffsetUnits  : polygonOffsetConfig.units
        };

        let material;
        if (refraction) {
            material = new THREE.MeshPhysicalMaterial(Object.assign(shared, {
                color               : Na__MaterialsSystem__ScreenColour(look.TintColour, defaults.TintColour),
                transmission        : 1.0,                                    // <-- Light passes through: the floor and seats are seen
                ior                 : Na__MaterialsSystem__WATER_IOR,
                thickness           : Math.max(0, look.RefractionDepthMm) / 1000,        // <-- Integer mm in data, metres in three.js
                attenuationColor    : Na__MaterialsSystem__ScreenColour(look.DepthColour, defaults.DepthColour),
                attenuationDistance : Math.max(1, look.DepthDistanceMm) / 1000
            }));
            const passScale = Math.min(1, Math.max(0.25, look.RefractionResolution));
            material.onBeforeRender = (renderer) => {
                if (renderer.transmissionResolutionScale !== passScale) {
                    renderer.transmissionResolutionScale = passScale;      // <-- The refraction pass's size; from the next frame
                }
            };
        } else {
            material = new THREE.MeshStandardMaterial(Object.assign(shared, {
                color       : Na__MaterialsSystem__ScreenColour(look.DepthColour, defaults.DepthColour),
                transparent : true,
                opacity     : Math.min(1, Math.max(0, look.BlendedOpacityDown)),
                depthWrite  : false
            }));
            material.defines = { NA_WATER_BLENDED: '' };
        }
        material.name = Na__MaterialsSystem__WATER_DEFAULTS.SketchUpName;   // <-- The caller gives it its own

        const tileA = Math.max(50, Number(water.TileSizeMm) || 700) / 1000;       // <-- Integer mm in data, metres in three.js
        const tileB = Math.max(50, Number(water.SecondTileSizeMm) || 430) / 1000;
        const uniforms = {
            naWaterNormalMap : { value: Na__MaterialsSystem__FlatNormalTexture() },
            naWaterTile      : { value: new THREE.Vector2(tileA, tileB) },
            naWaterRipple    : { value: Math.max(0, look.RippleMapStrength) },
            naWaterWave      : { value: new THREE.Vector3(
                Math.max(50, look.WaveLengthMm) / 1000,                           // <-- The longest wave, metres
                Math.max(0, look.WaveSlope),
                Math.min(1, Math.max(0, look.WaveFalloff))
            ) },
            naWaterWaveDir   : { value: new THREE.Vector2(
                THREE.MathUtils.degToRad(look.WaveDirectionDeg),
                THREE.MathUtils.degToRad(Math.max(0, look.WaveSpreadDeg))
            ) },
            naWaterSky       : { value: new THREE.Vector3(look.SkyZenith, look.SkyHorizon, look.SkyBelow) },
            naWaterOpacity   : { value: new THREE.Vector2(look.BlendedOpacityDown, look.BlendedOpacityGrazing) }
        };
        Na__MaterialsSystem__WaterState.set(material, uniforms);
        material.userData.na_isWater = true;                                  // <-- JSON-safe flags only

        material.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, uniforms);
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', Na__MaterialsSystem__WATER_VERTEX_COMMON)
                .replace('#include <worldpos_vertex>', Na__MaterialsSystem__WATER_VERTEX_WORLDPOS);
            shader.fragmentShader = shader.fragmentShader
                .replace('#include <common>', Na__MaterialsSystem__WATER_FRAGMENT_PARS)
                .replace('#include <normal_fragment_maps>', Na__MaterialsSystem__WATER_FRAGMENT_NORMAL)
                .replace('#include <lights_fragment_maps>', Na__MaterialsSystem__WATER_FRAGMENT_SKY)
                .replace('#include <opaque_fragment>', Na__MaterialsSystem__WATER_FRAGMENT_ALPHA);
        };
        material.customProgramCacheKey = () => (refraction ? 'na-water-surface-v2-refraction' : 'na-water-surface-v2-blended');
        return material;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Load a Ripple Map Once, Repeating
    // ------------------------------------------------------------
    function Na__MaterialsSystem__LoadWaterNormal(url) {
        if (!Na__MaterialsSystem__WaterNormalCache.has(url)) {
            Na__MaterialsSystem__WaterNormalCache.set(url, Na__MaterialsSystem__LoadTexture(url).then((tex) => {
                if (!tex) return null;
                tex.colorSpace = THREE.LinearSRGBColorSpace;                  // <-- Normal maps are linear
                tex.wrapS      = THREE.RepeatWrapping;                        // <-- Seamless tile, laid in world space
                tex.wrapT      = THREE.RepeatWrapping;
                tex.anisotropy = 8;                                           // <-- Clamped to the device; keeps ripples crisp at a grazing look
                tex.needsUpdate = true;
                return tex;
            }));
        }
        return Na__MaterialsSystem__WaterNormalCache.get(url);
    }
    // ------------------------------------------------------------


    // FUNCTION | Give a Water Material Its Ripple Map (Async)
    // ------------------------------------------------------------
    // The SSOT's NormalUrl first; the app's own copy of the same map when the
    // SSOT has none or it cannot be fetched (offline, or not yet pushed).
    // ------------------------------------------------------------
    async function Na__MaterialsSystem__ApplyWaterNormalMap(material, config) {
        const uniforms = Na__MaterialsSystem__WaterState.get(material);
        if (!uniforms) return;
        const ssotUrl = (config && config.TextureMaps && config.TextureMaps.NormalUrl) ? config.TextureMaps.NormalUrl : null;
        let texture = ssotUrl ? await Na__MaterialsSystem__LoadWaterNormal(ssotUrl) : null;
        if (!texture) {
            texture = await Na__MaterialsSystem__LoadWaterNormal(Na__MaterialsSystem__WATER_NORMAL_FALLBACK_URL);
        }
        if (texture) {
            uniforms.naWaterNormalMap.value = texture;                        // <-- A uniform swap: no shader rebuild
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Keep the HDR Off Water Surfaces
    // ------------------------------------------------------------
    // Called beside the mirror and glass overrides. Until v2.189.13 it gave
    // water the HDR; water now reflects the whitecard sky its own shader draws
    // (the HDR's blue sky and brown field made it bold), so this makes sure no
    // HDR reaches a water material and counts the water it found. The
    // envMapTexture argument is kept so the loading sequence's call is
    // unchanged.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ApplyWaterEnvironmentOverrides(modelGroup, envMapTexture) {
        if (!modelGroup) return;
        const processedMaterials = new Set();
        let waterMatchedCount = 0;

        const applyToMaterial = (material) => {
            if (!Na__MaterialsSystem__IsWaterMaterial(material) || processedMaterials.has(material)) return;
            processedMaterials.add(material);
            if (material.envMap) {
                material.envMap      = null;                                  // <-- The whitecard sky, never the HDR
                material.needsUpdate = true;
            }
            waterMatchedCount++;
        };

        modelGroup.traverse((node) => {
            if (!node.isMesh || !node.material) return;
            if (Array.isArray(node.material)) {
                node.material.forEach(applyToMaterial);
            } else {
                applyToMaterial(node.material);
            }
        });

        if (waterMatchedCount > 0) {
            console.log(`[MaterialsSystem] Water surfaces: matched=${waterMatchedCount}, whitecard sky (no HDR)`);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Main Material Swap Function
// -----------------------------------------------------------------------------

    // FUNCTION | Apply Materials from Library to Model Group
    // ------------------------------------------------------------
    // Traverses all meshes in a THREE.Group. For each mesh whose
    // material.name matches the lookup map, creates a new PBR
    // material from the library config and replaces the existing
    // material. Meshes with no match retain their current material
    // (whitecard fallback preserved).
    //
    // Parameters:
    //   modelGroup        - THREE.Group containing loaded model meshes
    //   lookupMap         - Map<SketchUpName, MaterialConfig> from LibraryLoader
    //   materialsConfig   - MaterialsSystem__Config section from app config
    // ------------------------------------------------------------
    async function Na__MaterialsSystem__ApplyMaterials(modelGroup, lookupMap, materialsConfig) {
        if (!modelGroup || !lookupMap || lookupMap.size === 0) return;         // <-- Guard against invalid input
        const mirrorDebugName = 'MAT140__Mirror__ClearDefault';                 // <-- Targeted diagnostics for black mirror investigation

        const polygonOffsetConfig = {
            factor : (typeof materialsConfig.MaterialsSystem__Config__PolygonOffsetFactor === 'number')
                ? materialsConfig.MaterialsSystem__Config__PolygonOffsetFactor
                : 2,
            units  : (typeof materialsConfig.MaterialsSystem__Config__PolygonOffsetUnits === 'number')
                ? materialsConfig.MaterialsSystem__Config__PolygonOffsetUnits
                : 2
        };

        const waterLook       = Na__MaterialsSystem__WaterLook(materialsConfig);   // <-- The app's whitecard water (v2.189.13)
        const materialCache   = new Map();                                    // <-- Cache created materials by SketchUpName
        const texturePromises = [];                                           // <-- Collect async texture loads
        let   swapCount       = 0;                                            // <-- Counter for logging
        let   indexedSeen     = 0;                                            // <-- Indexed material names encountered
        let   indexedMissing  = 0;                                            // <-- Indexed names not found in lookup map
        let   normalisedCount = 0;                                            // <-- SketchUp suffixed duplicates normalised to canonical SSOT name
        let   mirrorSeen      = 0;                                            // <-- Number of mirror materials encountered in traversal
        let   mirrorSwapped   = 0;                                            // <-- Number of mirror materials swapped from library
        let   aoExcludedCount = 0;                                            // <-- Meshes assigned to AO-excluded layer 1
        let   waterCount      = 0;                                            // <-- Water surface materials made (v2.188.0)

        const { tokens: aoExclusionTokens, matchMode: aoExclusionMatchMode }  // <-- Name-based AO exclusion list from Components DataLib
            = Na__MaterialsSystem__GetAoExclusionTokens();

        const Na__MaterialsSystem__ResolveSwappedMaterial = (sourceMaterial) => {
            const materialName = sourceMaterial ? sourceMaterial.name : null;

            if (!materialName || !Na__MaterialsSystem__IsIndexedName(materialName)) {
                return sourceMaterial;                                         // <-- No indexed name, keep original material
            }
            indexedSeen++;

            const canonicalName = Na__MaterialsSystem__ResolveCanonicalName(materialName, lookupMap);
            if (canonicalName !== materialName) {
                normalisedCount++;
            }
            if (canonicalName === mirrorDebugName) {
                mirrorSeen++;
            }

            const config = Na__MaterialsSystem__ResolveMaterialConfig(canonicalName, lookupMap);  // <-- SSOT first, flower-petal fallback if SSOT predates 1.13.0
            const water  = Na__MaterialsSystem__WaterSettings(canonicalName, config, sourceMaterial);   // <-- Water, by the SSOT, the GLB or the name
            if (!config && !water) {
                indexedMissing++;
                if (canonicalName === mirrorDebugName) {
                    console.warn('[MaterialsSystem] Mirror material indexed but missing in lookup map:', materialName);
                }
                return sourceMaterial;                                         // <-- Not in library, keep existing material
            }

            let pbrMaterial;

            if (materialCache.has(canonicalName)) {
                pbrMaterial = materialCache.get(canonicalName);                // <-- Reuse cached canonical material instance
            } else if (water) {
                pbrMaterial = Na__MaterialsSystem__CreateWaterMaterial(water, polygonOffsetConfig, waterLook);
                pbrMaterial.name = canonicalName;                              // <-- Canonical name, not a suffixed duplicate
                materialCache.set(canonicalName, pbrMaterial);
                texturePromises.push(Na__MaterialsSystem__ApplyWaterNormalMap(pbrMaterial, config));
                waterCount++;
            } else {
                pbrMaterial = Na__MaterialsSystem__CreatePbrMaterial(config, polygonOffsetConfig);
                materialCache.set(canonicalName, pbrMaterial);                 // <-- Cache for reuse under canonical SSOT name

                const hasTextures = config.TextureMaps && Object.values(config.TextureMaps).some((url) => url !== null);
                if (hasTextures) {
                    texturePromises.push(
                        Na__MaterialsSystem__ApplyTextureMaps(pbrMaterial, config)
                    );
                }
            }

            swapCount++;
            if (canonicalName === mirrorDebugName) {
                mirrorSwapped++;
            }
            return pbrMaterial;
        };

        modelGroup.traverse((node) => {
            if (!node.isMesh) return;                                         // <-- Skip non-mesh nodes

            if (Array.isArray(node.material)) {
                node.material = node.material.map((material) => Na__MaterialsSystem__ResolveSwappedMaterial(material));
            } else {
                node.material = Na__MaterialsSystem__ResolveSwappedMaterial(node.material);
            }

            // AO EXCLUSION | Assign AO-exempt meshes to Three.js layer 1 so the render
            // pipeline can temporarily blind the camera to layer 1 during depth pre-passes,
            // preventing the SSAO shader from accumulating occlusion on foliage geometry.
            // Two independent drivers: (a) material-level AoExclude flag, and
            // (b) name-based exclusion tokens from the Components DataLib (covers
            // stems/branches/leaves even when their material is not a foliage MAT).
            let   na_aoExclude    = false;
            let   na_isTransPlant = false;
            const primaryMaterial = Array.isArray(node.material) ? node.material[0] : node.material;
            if (primaryMaterial && Na__MaterialsSystem__IsIndexedName(primaryMaterial.name)) {
                const matConfig = Na__MaterialsSystem__ResolveMaterialConfig(primaryMaterial.name, lookupMap);
                if ((matConfig && matConfig.AoExclude === true)
                    || (!matConfig && Na__MaterialsSystem__IsWaterMaterial(primaryMaterial))) {   // <-- Water the SSOT copy lacks: AO-excluded by the defaults
                    na_aoExclude = true;                                      // <-- Material-driven AO exclusion
                }
                if (matConfig && matConfig.AoExclude === true && matConfig.Transparent === true) {
                    na_isTransPlant = true;                                   // <-- Translucent botanicals (flower petals, foliage) skip hard shadow stamps
                }
            }
            if (!na_aoExclude && Na__MaterialsSystem__NodeOrAncestorExcluded(node, aoExclusionTokens, aoExclusionMatchMode)) {
                na_aoExclude = true;                                          // <-- Name-driven AO exclusion
            }
            if (na_aoExclude) {
                node.layers.set(1);                                           // <-- Layer 1 = AO-excluded; camera.layers.enable(1) in setup keeps it visible
                node.userData.na_aoExclude = true;                            // <-- Tag for debugging / identification
                if (na_isTransPlant) {
                    node.castShadow = false;                                  // <-- Translucent petals do not cast opaque shadow blocks
                }
                aoExcludedCount++;
            }
        });

        if (texturePromises.length > 0) {
            await Promise.all(texturePromises);                               // <-- Wait for all texture loads
        }

        console.log(
            `[MaterialsSystem] IndexedSeen=${indexedSeen}, Swapped=${swapCount}, Normalised=${normalisedCount}, IndexedMissing=${indexedMissing}, UniqueSwapped=${materialCache.size}, MirrorSeen=${mirrorSeen}, MirrorSwapped=${mirrorSwapped}, AoExcluded=${aoExcludedCount}, Water=${waterCount}`
        );
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mirror-Only Environment Overrides
// -----------------------------------------------------------------------------

    // FUNCTION | Apply Mirror-Only Environment and Brightness Overrides
    // ------------------------------------------------------------
    // Applies env reflections and optional brightness boost only to
    // the targeted mirror material name, avoiding scene-wide tinting.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ApplyMirrorEnvironmentOverrides(modelGroup, envMapTexture, options = {}) {
        if (!modelGroup || !envMapTexture) return;

        const targetMaterialName = (typeof options.targetMaterialName === 'string' && options.targetMaterialName.length > 0)
            ? options.targetMaterialName
            : 'MAT140__Mirror__ClearDefault';

        const envIntensity = Number.isFinite(options.envMapIntensity) ? options.envMapIntensity : 1.6;
        const brightnessBoost = Number.isFinite(options.brightnessBoost) ? options.brightnessBoost : 1.15;
        const roughnessOverride = Number.isFinite(options.roughnessOverride) ? options.roughnessOverride : null;

        let mirrorMatchedCount = 0;
        const processedMaterials = new Set();                                 // <-- Ensures each material instance is only boosted once, even when shared across many meshes

        const applyToMaterial = (material) => {
            if (!material || material.name !== targetMaterialName) return;
            if (processedMaterials.has(material)) return;                     // <-- Skip: already processed (shared instance hit by another mesh)
            processedMaterials.add(material);

            material.envMap = envMapTexture;
            material.envMapIntensity = envIntensity;
            if (roughnessOverride !== null && 'roughness' in material) {
                material.roughness = roughnessOverride;
            }

            if (material.color && typeof material.color.multiplyScalar === 'function') {
                material.color.multiplyScalar(brightnessBoost);
            }

            material.needsUpdate = true;
            mirrorMatchedCount++;
        };

        modelGroup.traverse((node) => {
            if (!node.isMesh || !node.material) return;

            if (Array.isArray(node.material)) {
                node.material.forEach(applyToMaterial);
            } else {
                applyToMaterial(node.material);
            }
        });

        console.log(
            `[MaterialsSystem] Mirror overrides applied: target=${targetMaterialName}, matched=${mirrorMatchedCount}, envIntensity=${envIntensity}, brightnessBoost=${brightnessBoost}, roughness=${roughnessOverride}`
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply Subtle Glass Environment Overrides
    // ------------------------------------------------------------
    // Applies a low-intensity environment reflection to window glass
    // so it reflects slightly without affecting the full scene tone.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ApplyGlassEnvironmentOverrides(modelGroup, envMapTexture, options = {}) {
        if (!modelGroup || !envMapTexture) return;

        const targetMaterialName = (typeof options.targetMaterialName === 'string' && options.targetMaterialName.length > 0)
            ? options.targetMaterialName
            : 'MAT101__Glass__ClearDefault';

        const envIntensity = Number.isFinite(options.envMapIntensity) ? options.envMapIntensity : 0.3;
        const brightnessMultiplier = Number.isFinite(options.brightnessMultiplier) ? options.brightnessMultiplier : 1.0;
        let glassMatchedCount = 0;
        const processedMaterials = new Set();                                 // <-- Ensures each material instance is only darkened once, even when shared across many meshes (e.g. door leaves sharing one cached glass material)

        const applyToMaterial = (material) => {
            if (!material || material.name !== targetMaterialName) return;
            if (processedMaterials.has(material)) return;                     // <-- Skip: already processed (shared instance hit by another mesh)
            processedMaterials.add(material);

            material.envMap = envMapTexture;
            material.envMapIntensity = envIntensity;
            if (material.color && typeof material.color.multiplyScalar === 'function') {
                material.color.multiplyScalar(brightnessMultiplier);
            }
            material.needsUpdate = true;
            glassMatchedCount++;
        };

        modelGroup.traverse((node) => {
            if (!node.isMesh || !node.material) return;

            if (Array.isArray(node.material)) {
                node.material.forEach(applyToMaterial);
            } else {
                applyToMaterial(node.material);
            }
        });

        console.log(
            `[MaterialsSystem] Glass overrides applied: target=${targetMaterialName}, matched=${glassMatchedCount}, envIntensity=${envIntensity}, brightnessMultiplier=${brightnessMultiplier}`
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply Soft Metal Environment Overrides
    // ------------------------------------------------------------
    // Gives the scene environment to the metals whose material name matches
    // the config's pattern, at each one's own SSOT EnvMapIntensity. Without it
    // a metal has no envMap: a metallic surface ignores the ambient light, so
    // it drew near black with a pin-point highlight. Only the names the
    // pattern matches change (the config ships ^MAT617__: the satin chrome),
    // so MAT612 to MAT616 draw as before. A name the SSOT lookup does not hold
    // (an app whose copy of the SSOT predates the entry) or whose
    // EnvMapIntensity is not above 0 is left alone: three's own default
    // envMapIntensity of 1 must never reach a material the SSOT did not set.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ApplyMetalEnvironmentOverrides(modelGroup, envMapTexture, options = {}) {
        if (!modelGroup || !envMapTexture) return;
        const lookupMap = (options.lookupMap instanceof Map) ? options.lookupMap : null;
        if (!lookupMap) return;                                               // <-- The SSOT decides the strength

        let pattern = null;
        try {
            pattern = (typeof options.materialPattern === 'string' && options.materialPattern.length > 0)
                ? new RegExp(options.materialPattern)
                : null;
        } catch (error) {
            console.warn('[MaterialsSystem] Metal overrides: the material pattern is not a valid regular expression:', options.materialPattern);
            return;
        }
        if (!pattern) return;                                                 // <-- No pattern, no metal touched

        let metalMatchedCount = 0;
        const processedMaterials = new Set();                                 // <-- Each shared material instance once

        const applyToMaterial = (material) => {
            if (!material || typeof material.name !== 'string' || !pattern.test(material.name)) return;
            if (processedMaterials.has(material)) return;
            processedMaterials.add(material);
            const config    = lookupMap.get(material.name);
            const intensity = config ? config.EnvMapIntensity : null;
            if (!(typeof intensity === 'number' && intensity > 0)) return;    // <-- Not in the SSOT, or no reflection asked for

            material.envMap          = envMapTexture;
            material.envMapIntensity = intensity;                             // <-- The SSOT's EnvMapIntensity, never three's default
            material.needsUpdate     = true;
            metalMatchedCount++;
        };

        modelGroup.traverse((node) => {
            if (!node.isMesh || !node.material) return;

            if (Array.isArray(node.material)) {
                node.material.forEach(applyToMaterial);
            } else {
                applyToMaterial(node.material);
            }
        });

        if (metalMatchedCount > 0) {
            console.log(`[MaterialsSystem] Metal overrides applied: pattern=${pattern.source}, matched=${metalMatchedCount}`);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Material Swap API
    // ------------------------------------------------------------
    export {
        Na__MaterialsSystem__ApplyMaterials,
        Na__MaterialsSystem__ApplyMirrorEnvironmentOverrides,
        Na__MaterialsSystem__ApplyGlassEnvironmentOverrides,
        Na__MaterialsSystem__ApplyMetalEnvironmentOverrides,
        Na__MaterialsSystem__ApplyWaterEnvironmentOverrides,
        Na__MaterialsSystem__IsWaterMaterial,
        Na__MaterialsSystem__ResolveCanonicalName,
        Na__MaterialsSystem__ResolveMaterialConfig
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

