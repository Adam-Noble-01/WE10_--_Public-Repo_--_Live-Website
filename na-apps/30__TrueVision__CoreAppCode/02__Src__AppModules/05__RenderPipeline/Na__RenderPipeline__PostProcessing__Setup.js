// =============================================================================
// TRUEVISION3D - RENDER PIPELINE - POST PROCESSING SETUP
// =============================================================================
//
// FILE       : Na__RenderPipeline__PostProcessing__Setup.js
// NAMESPACE  : Na__RenderPipeline
// PURPOSE    : Constructs and returns the EffectComposer post-processing
//              pipeline with all visual effect passes in the correct order.
//
// PASS ORDER (each pass reads from the previous pass's output via tDiffuse):
//
//   ┌──────────────────────────────────────────────────────────┐
//   │  1. RenderPass        – renders the scene to a colour RT │
//   │  2. Profile Lines     – architectural edge outlines      │
//   │  3. Fog               – distance-based atmospheric haze  │
//   │  4. SSAO              – screen-space ambient occlusion   │
//   │  5. AO Blur           – 5×5 gaussian to smooth AO noise  │
//   │  6. FXAA              – fast approximate anti-aliasing   │
//   └──────────────────────────────────────────────────────────┘
//
// DEPTH PRE-PASS:
// The fog and SSAO passes need a depth texture.  This texture is captured
// into a SEPARATE WebGLRenderTarget (depthPrePassTarget) which is rendered
// BEFORE the EffectComposer runs each frame.  This is critical because the
// EffectComposer ping-pongs between two internal render targets — attaching
// a DepthTexture directly to those targets causes a WebGL feedback loop:
//   GL_INVALID_OPERATION: Feedback loop formed between Framebuffer and active Texture
//
// The depth pre-pass is invoked from the render loop via renderDepthPrePass()
// and its size is kept in sync via setDepthPrePassSize() on window resize.
//
// LOGARITHMIC DEPTH:
// The renderer uses logarithmicDepthBuffer: true.  Both the fog shader and
// the SSAO shader invert the log encoding using:
//   clipW = pow(cameraFar + 1.0, storedDepth) - 1.0
//
// DEPTHWRITE / DEPTHTEST:
// All ShaderPass materials have depthWrite=false and depthTest=false.  These
// are fullscreen-quad passes that read from the colour RT; they must NOT
// interfere with the depth buffer state between passes.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - TrueVision3D v2.190.46 (with ValeVision3D v2.99.60)
// - Supports per-root AO depth bypass (userData.Na__AoBypass__SkipDepth): when a
//   visible scene child asks to bypass ambient occlusion while still masking
//   profile lines in the normal pass (e.g. Vegetation Shadows off at < 50%
//   transparency), captures a lightweight building-only depth texture for SSAO
//   while leaving profile lines and fog untouched.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Post Processing
    // ------------------------------------------------------------
    import { Na__ViewportSize__Get } from '../01__AppCore/Na__AppCore__ViewportSize__.js';
    import * as THREE from 'three';
    import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
    import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
    import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
    import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
    import { Na__RenderEffect__ProfileLines__Create } from './Na__RenderEffect__ProfileLines__.js';
    import { Na__SectionClipping__GetClipList } from './Na__RenderEffect__SectionClipping__State.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Ambient Occlusion Effect
    // ------------------------------------------------------------
    import {
        Na__RenderEffect__AmbientOcclusion__Create,
        Na__RenderEffect__AmbientOcclusion__CreatePerformanceMonitor
    } from '../07__Scene__EnvironmentEffects/Na__RenderEffect__AmbientOcclusion__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Composer Setup
// -----------------------------------------------------------------------------

    // FUNCTION | Na__RenderPipeline__SetupComposer
    //
    // Builds the full EffectComposer pipeline and returns an object of
    // functions that the render loop and resize handler need to call:
    //
    //   composer              – the EffectComposer instance
    //   renderDepthPrePass()  – render depth-only into the pre-pass RT
    //   setDepthPrePassSize() – resize the pre-pass RT on window resize
    //   renderProfileNormals()– render normals for profile-line detection
    //   setProfileLinesSize() – resize the profile-lines RT
    //   updateAoUniforms()    – sync camera matrices into the AO shader
    //   setAoSize()           – update AO + blur resolution uniforms
    //   monitorAoFrame()      – feed delta into the perf auto-disable check
    //
    // Plus three references the 2D drawing views borrow rather than duplicate,
    // because a drawing and a 3D scene can never be on screen at the same time:
    //
    //   profileLinesPassRef   – the Sobel ShaderPass (null when disabled)
    //   profileNormalTarget   – its full-res normal buffer (null when disabled)
    //   profileColorTarget    – its half-res colour buffer (null when disabled)
    //
    // Parameters:
    //   renderer            – the WebGLRenderer
    //   scene               – the Three.js scene
    //   camera              – the perspective camera
    //   profileLinesConfig  – AppConfig block for profile lines (or null)
    //   fogPass             – pre-built fog ShaderPass (or null)
    //   aoConfig            – AppConfig block for ambient occlusion (or null)
    // ------------------------------------------------------------
    function Na__RenderPipeline__SetupComposer(renderer, scene, camera, profileLinesConfig, fogPass, aoConfig, orbitTarget) {
        const pixelRatio = renderer.getPixelRatio();
        const viewSize   = Na__ViewportSize__Get();                          // <-- The 3D view's box (under the top bar), not the window
        const width      = viewSize.width * pixelRatio;
        const height     = viewSize.height * pixelRatio;

        // AO-EXCLUDED LAYER SETUP
        // Materials with AoExclude: true in the library are moved to Three.js layer 1
        // during the material swap pass. Enabling layer 1 here keeps them visible in the
        // main RenderPass. Both depth pre-passes below temporarily disable layer 1 so the
        // SSAO shader never receives depth data for foliage or other AO-excluded geometry.
        camera.layers.enable(1);                                               // <-- Layer 1 = AO-excluded objects (visible in main render)

        // DEPTH PRE-PASS TARGET
        // Separate RT with a FloatType DepthTexture.  Rendered once per frame
        // BEFORE the EffectComposer to provide a clean depth texture for fog
        // and SSAO without triggering a WebGL read/write feedback loop.
        const depthPrePassTarget = new THREE.WebGLRenderTarget(width, height, {
            minFilter    : THREE.NearestFilter,
            magFilter    : THREE.NearestFilter,
            format       : THREE.RedFormat,
            type         : THREE.UnsignedByteType,
            depthTexture : new THREE.DepthTexture(width, height, THREE.FloatType)
        });

        // COLOUR RENDER TARGET
        // Used by the EffectComposer for its internal ping-pong buffers.
        // Deliberately has NO DepthTexture to avoid the feedback loop.
        const renderTarget = new THREE.WebGLRenderTarget(width, height, {
            minFilter    : THREE.LinearFilter,
            magFilter    : THREE.LinearFilter,
            format       : THREE.RGBAFormat,
            type         : THREE.HalfFloatType
        });
        
        const composer = new EffectComposer(renderer, renderTarget);

        // PASS 1 — SCENE RENDER
        composer.addPass(new RenderPass(scene, camera));

        // PASS 2 — PROFILE LINES (optional)
        let renderProfileNormals = () => {};
        let setProfileLinesSize = () => {};
        let invalidateProfileLinesCache = () => {};
        let profileLinesPassRef = null;
        let profileLinesDepthTexture = null;                               // <-- Depth texture from profile normal pass (avoids separate depth pre-pass)
        let profileNormalTarget = null;                                    // <-- Exposed for the 2D drawing profile lines module
        let profileColorTarget  = null;                                    // <-- Exposed for the 2D drawing profile lines module

        const profileLinesEnabled = profileLinesConfig
            && profileLinesConfig.RenderEffect__ProfileLines__Enabled === true;
        if (profileLinesEnabled) {
            const profileLines = Na__RenderEffect__ProfileLines__Create(renderer, scene, camera, profileLinesConfig, viewSize.width, viewSize.height, orbitTarget);
            profileLines.pass.material.depthWrite = false;
            profileLines.pass.material.depthTest  = false;
            composer.addPass(profileLines.pass);
            renderProfileNormals = profileLines.renderProfileNormals;
            setProfileLinesSize = profileLines.setSize;
            invalidateProfileLinesCache = profileLines.invalidateSceneCache;
            profileLinesPassRef = profileLines.pass;
            profileLinesDepthTexture = profileLines.depthTexture;          // <-- Normal pass already writes depth; reuse it
            profileNormalTarget = profileLines.normalRenderTarget;         // <-- Borrowed by the 2D drawing views; only one is ever on screen
            profileColorTarget  = profileLines.profileColorRenderTarget;
        }

        // DEPTH SOURCE | Use normal-pass depth when available, fall back to dedicated pre-pass
        const depthTexture = profileLinesDepthTexture || depthPrePassTarget.depthTexture;
        const needsSeparateDepthPrePass = !profileLinesDepthTexture;       // <-- Only render the extra depth pass when profile lines are off
        const aoDepthMaterial = new THREE.MeshBasicMaterial({
            colorWrite : false,
            side       : THREE.DoubleSide
        });
        let lastAoCamera = camera;

        // Visible direct scene children asking to bypass AO depth capture
        function findAoBypassRoots() {
            const list = [];
            for (let i = 0; i < scene.children.length; i++) {
                const child = scene.children[i];
                if (child && child.visible && child.userData && child.userData.Na__AoBypass__SkipDepth === true) {
                    list.push(child);
                }
            }
            return list;
        }

        // Render lightweight depth-only pass excluding AO-bypassing roots (SSAO only)
        function renderAoCleanDepth(activeCamera, targetW, targetH, skipRoots) {
            if (depthPrePassTarget.width !== targetW || depthPrePassTarget.height !== targetH) {
                depthPrePassTarget.setSize(targetW, targetH);
            }
            const hidden = [];
            const hide = (obj) => {
                if (obj && obj.visible) {
                    obj.visible = false;
                    hidden.push(obj);
                }
            };
            const savedOverride    = scene.overrideMaterial;
            const savedBackground  = scene.background;
            const savedShadowAuto  = renderer.shadowMap.autoUpdate;
            const savedTarget      = renderer.getRenderTarget();
            const layer1WasEnabled = activeCamera.layers.isEnabled(1);
            try {
                skipRoots.forEach(hide);
                scene.traverse((obj) => {
                    if (obj.isLine2 || obj.isLineSegments2) hide(obj);
                });
                aoDepthMaterial.clippingPlanes = Na__SectionClipping__GetClipList();
                activeCamera.layers.disable(1);
                renderer.shadowMap.autoUpdate = false;
                scene.background       = null;
                scene.overrideMaterial = aoDepthMaterial;
                renderer.setRenderTarget(depthPrePassTarget);
                renderer.clear(false, true, false);
                renderer.render(scene, activeCamera);
            } finally {
                scene.overrideMaterial        = savedOverride;
                scene.background              = savedBackground;
                renderer.shadowMap.autoUpdate = savedShadowAuto;
                renderer.setRenderTarget(savedTarget);
                if (layer1WasEnabled) activeCamera.layers.enable(1);
                for (let i = hidden.length - 1; i >= 0; i--) hidden[i].visible = true;
            }
        }

        // Depth pre-pass render function — called from the render loop.
        // When profile lines are active, the normal pass already populates an
        // equivalent depth texture, so this becomes a no-op (saving a full scene render).
        function renderDepthPrePass() {
            if (!needsSeparateDepthPrePass) return;                        // <-- Normal pass depth is shared; skip redundant render
            const skipRoots = findAoBypassRoots();
            skipRoots.forEach((obj) => { obj.visible = false; });
            camera.layers.disable(1);                                      // <-- Exclude AO-exempt meshes from depth capture
            try {
                renderer.setRenderTarget(depthPrePassTarget);
                renderer.clear();
                renderer.render(scene, camera);
                renderer.setRenderTarget(null);
            } finally {
                camera.layers.enable(1);                                   // <-- Restore layer 1 visibility for main render
                skipRoots.forEach((obj) => { obj.visible = true; });
            }
        }

        function setDepthPrePassSize(w, h) {
            const currentPixelRatio = renderer.getPixelRatio();
            depthPrePassTarget.setSize(w * currentPixelRatio, h * currentPixelRatio);
        }

        // PASS 3 — FOG (optional)
        if (fogPass) {
            fogPass.material.depthWrite = false;
            fogPass.material.depthTest  = false;
            fogPass.uniforms['tDepth'].value = depthTexture;
            composer.addPass(fogPass);
        }

        // PASS 4 + 5 — SSAO + AO BLUR (optional)
        let updateAoUniforms = () => {};
        let setAoSize        = () => {};
        let monitorAoFrame   = () => {};
        let disableAo        = () => {};
        let enableAo         = () => {};
        let setAoFullQuality  = () => {};                                  // <-- The resting state: anything that does not ask gets this
        let setAoLiveQuality  = () => {};                                  // <-- Reduced kernel, borrowed for ONE ordinary frame
        let setAoRefineSample = () => {};                                  // <-- Full kernel, rotated per progressive-refinement sample
        let aoPassRef        = null;
        const aoEnabled = aoConfig
            && aoConfig.RenderEffect__AmbientOcclusion__Enabled === true;
        if (aoEnabled) {
            const aoState = Na__RenderEffect__AmbientOcclusion__Create(camera, aoConfig, depthTexture);

            const originalAoRender = aoState.pass.render;
            aoState.pass.render = function (passRenderer, writeBuffer, readBuffer, deltaTime, maskActive) {
                const skipRoots = findAoBypassRoots();
                const needsCleanDepth = skipRoots.length > 0 && (
                    (profileLinesDepthTexture && profileLinesRuntimeEnabled && skipRoots.some((obj) => obj.userData.Na__AoBypass__InNormalDepth !== false))
                    || (profileLinesDepthTexture && !profileLinesRuntimeEnabled)
                );
                if (needsCleanDepth) {
                    const activeCam = lastAoCamera || camera;
                    const targetW   = (readBuffer && readBuffer.width)  || depthPrePassTarget.width;
                    const targetH   = (readBuffer && readBuffer.height) || depthPrePassTarget.height;
                    renderAoCleanDepth(activeCam, targetW, targetH, skipRoots);
                    aoState.pass.uniforms['tDepth'].value = depthPrePassTarget.depthTexture;
                } else {
                    aoState.pass.uniforms['tDepth'].value = depthTexture;
                }
                originalAoRender.call(aoState.pass, passRenderer, writeBuffer, readBuffer, deltaTime, maskActive);
            };

            composer.addPass(aoState.pass);      // SSAO
            composer.addPass(aoState.blurPass);   // AO Blur

            updateAoUniforms = (cam) => {
                if (cam) lastAoCamera = cam;
                aoState.updateUniforms(cam);
            };
            setAoSize        = aoState.setSize;
            disableAo        = aoState.disable;
            enableAo         = aoState.enable;
            setAoFullQuality  = aoState.setFullQuality;
            setAoLiveQuality  = aoState.setLiveQuality;
            setAoRefineSample = aoState.setRefineSample;
            aoPassRef        = aoState.pass;
            monitorAoFrame   = Na__RenderEffect__AmbientOcclusion__CreatePerformanceMonitor(aoState, aoConfig);
        }

        // Runtime toggle — returns the new ON/OFF state as a boolean
        function toggleAo() {
            if (!aoPassRef) return false;
            const currentlyOn = aoPassRef.enabled;
            if (currentlyOn) { disableAo(); } else { enableAo(); }
            return !currentlyOn;
        }

        // Runtime toggle — profile lines ON/OFF; returns new state
        let profileLinesRuntimeEnabled = true;
        function toggleProfileLines() {
            if (!profileLinesPassRef) return false;
            profileLinesRuntimeEnabled = !profileLinesRuntimeEnabled;
            profileLinesPassRef.enabled = profileLinesRuntimeEnabled;
            return profileLinesRuntimeEnabled;
        }

        // Wrapped renderProfileNormals that respects the runtime toggle and excludes
        // AO-exempt meshes (layer 1) from the normal/depth capture so the SSAO shader
        // does not process foliage pixels from the profile-lines depth path either.
        const originalRenderProfileNormals = renderProfileNormals;
        renderProfileNormals = () => {
            if (!profileLinesRuntimeEnabled) return;
            camera.layers.disable(1);                                      // <-- Exclude AO-exempt meshes from normals + depth capture
            originalRenderProfileNormals();
            camera.layers.enable(1);                                       // <-- Restore layer 1 visibility for main render
        };
        
        // PASS 6 — FXAA (always last)
        const fxaaPass = new ShaderPass(FXAAShader);
        fxaaPass.material.depthWrite = false;
        fxaaPass.material.depthTest  = false;
        fxaaPass.material.uniforms['resolution'].value.x = 1 / (viewSize.width * pixelRatio);
        fxaaPass.material.uniforms['resolution'].value.y = 1 / (viewSize.height * pixelRatio);
        composer.addPass(fxaaPass);

        function setFxaaSize(w, h) {
            const currentPixelRatio = renderer.getPixelRatio();
            fxaaPass.material.uniforms['resolution'].value.x = 1 / (w * currentPixelRatio);
            fxaaPass.material.uniforms['resolution'].value.y = 1 / (h * currentPixelRatio);
        }
        
        return {
            composer,
            renderDepthPrePass,
            setDepthPrePassSize,
            renderProfileNormals,
            setProfileLinesSize,
            invalidateProfileLinesCache,
            updateAoUniforms,
            setAoSize,
            monitorAoFrame,

            // AO QUALITY BUDGET | Borrowed for a draw, never held across one
            // ------------------------------------------------------------
            // setAoLiveQuality() walks fewer kernel samples, for the moving
            // frame nobody studies. setAoRefineSample(i) restores the full
            // kernel and rotates it, so the progressive burst averages sixteen
            // independent AO estimates rather than sixteen copies of one.
            // setAoFullQuality() is the resting state and MUST be restored after
            // any reduced draw: the exporters and the Layout Editor borrow this
            // same composer and never ask for a quality, so they inherit
            // whatever the last caller left behind.
            // ------------------------------------------------------------
            setAoFullQuality,
            setAoLiveQuality,
            setAoRefineSample,
            setFxaaSize,
            toggleAo,
            toggleProfileLines,
            profileLinesPassRef,                                           // <-- 2D drawing profile lines read the pass and its two buffers
            aoPassRef,                                                     // <-- The Visual Effects readout reads its TRUE state: the
                                                                           //     performance monitor disables AO without telling the UI
            profileNormalTarget,
            profileColorTarget,

            // EXPORT HOOKS | The two passes a supersampled export has to reach
            // ------------------------------------------------------------
            // fxaaPassRef is switched OFF while supersampling. FXAA would
            // soften every sample before the average, so the result would be
            // sixteen blurred pictures averaged into one blurred picture.
            // fogPassRef is re-synced per tile and per sample, because the fog
            // shader rebuilds world positions from the camera's inverse
            // projection - and a tile's sub-frustum and a sample's jitter both
            // change it. Left stale, the fog planes land in a different place
            // on every tile and the joins band.
            // ------------------------------------------------------------
            fxaaPassRef : fxaaPass,
            fogPassRef  : fogPass || null
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Render Pipeline API
    // ------------------------------------------------------------
    export {
        Na__RenderPipeline__SetupComposer
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
