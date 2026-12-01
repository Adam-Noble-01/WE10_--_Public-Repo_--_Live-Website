// =============================================================================
// TRUEVISION3D - SECTION CUT ENGINE - CAP MESHES AND OVERLAY SCENE
// =============================================================================
//
// FILE       : Na__SectionCut__CapMeshes__.js
// NAMESPACE  : Na__SectMesh
// MODULE     : Section Cut Engine - Cap Meshes and Overlay Scene
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Own the section overlay scene, cap fill and profile outline meshes
// CREATED    : 31-Aug-2026
//
// DESCRIPTION:
// - This module answers "what gets DRAWN"; the engine answers "what gets CUT".
//   It owns the overlay scene, builds and disposes the per-plane cap fill and
//   profile outline meshes, drives the cap geometry recompute, and paints the
//   overlay onto the frame.
// - The overlay is a SEPARATE THREE.Scene. Caps and outlines drawn there never
//   pass through fog, SSAO or the Sobel profile pass, which is what keeps a
//   plan's poche flat and clean rather than shaded like a 3D surface.
// - Cap and outline are nudged off the cut plane into the REMOVED half-space.
//   Without that offset they z-fight with the geometry they are capping; the
//   outline sits proud of the fill so the profile always reads on top.
// - Holds no clipping state and no plane registry. Every function takes the
//   plane record it should act on, so the engine stays the single owner of
//   what a "plane" is.
// - THE COMPANION LAYER. While the Existing and Proposed comparison holds a
//   second model beside the 3D view's own, the engine cuts that one too, and
//   its caps go in a second overlay scene of their own. A plane record then
//   carries a second cap and outline pair (record.companion), built when it
//   is first needed, recomputed from that model, and hidden, repainted,
//   resized and disposed with the first pair. RenderCompanionOverlay draws
//   it. RenderOverlay and RenderDepthInto draw the 3D view's own caps only,
//   so a thumbnail, a still or a drawing never shows the companion's.
//
// INTEGRATION:
// - Na__SectionCut__Engine__ calls Ensure / Build / Recompute / Dispose and
//   forwards the render loop's per-frame RenderOverlay and
//   RenderCompanionOverlay calls.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 01-Dec-2026 - Version 1.1.2 (v2.190.10)
// - The companion layer: RecomputeCompanionCaps, DisposeCompanionMeshes and
//   RenderCompanionOverlay, and a record's companion pair hidden, repainted,
//   resized and disposed with its own.
//   Building, slicing, disposing and drawing a pair are one helper each
//   (NewPair, RecomputeInto, DisposePair, RenderOver), used by both layers.
// - DisposeMeshes takes each mesh off whatever holds it (removeFromParent).
//
// 13-Nov-2026 - Version 1.1.1 (v2.184.1)
// - Cap outlines start at the 3D view's own size (Na__ViewportSize__Get), which
//   now stops under the top bar, not the window's.
//
// 20-Sep-2026 - Version 1.1.0 (Elevation Depth Fog)
// - RenderDepthInto: the overlay scene drawn into a bound depth buffer with
//   nothing cleared, beside RenderOverlay, which clears depth first because it
//   lands on a finished picture. For the drawing's depth fog.
//
// 31-Aug-2026 - Version 1.0.0
// - Initial implementation for the Floor Plan Builder. Split out of the
//   engine so both files stay inside the house 600-line limit.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Core and Fat Lines
    // ------------------------------------------------------------
    import { Na__ViewportSize__Get } from '../01__AppCore/Na__AppCore__ViewportSize__.js';
    import * as THREE from 'three';
    import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
    import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
    import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Loop Invalidation
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Cap Geometry Engine
    // ------------------------------------------------------------
    // @delegate: ./Na__SectionCut__CapGeometry__.js
    // ------------------------------------------------------------
    import { Na__SectCap__ComputeSectionGeometry } from './Na__SectionCut__CapGeometry__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Config and Appearance State
    // ------------------------------------------------------------
    // @delegate: ./Na__SectionCut__ConfigState__.js
    // ------------------------------------------------------------
    import {
        Na__SectCutCfg__CapOffsetUnits,
        Na__SectCutCfg__LineOffsetUnits,
        Na__SectCutCfg__WeldTolUnits,
        Na__SectCutCfg__MinLoopArea,
        Na__SectCutCfg__MaxSegments,
        Na__SectCutCfg__GetAppearance
    } from './Na__SectionCut__ConfigState__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Overlay Scene and Cap Root
    // ------------------------------------------------------------
    let Na__SectMesh__OverlayScene = null;   // <-- Separate scene: caps/outlines skip post-processing
    let Na__SectMesh__CapRoot      = null;   // <-- Group holding every cap + outline mesh
    // ------------------------------------------------------------

    // MODULE VARIABLES | Companion Overlay Scene and Cap Root
    // ------------------------------------------------------------
    let Na__SectMesh__CompanionScene   = null;   // <-- The caps of the model cut in tandem: drawn on that model's side of the line
    let Na__SectMesh__CompanionCapRoot = null;   // <-- Group holding every companion cap + outline mesh
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Overlay Scene Construction
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One Overlay Scene and the Group Its Meshes Hang From
    // ------------------------------------------------------------
    function Na__SectMesh__NewOverlay(sceneName, rootName) {
        const scene = new THREE.Scene();                                         // <-- No background or fog: composited colour survives underneath
        scene.name  = sceneName;

        const capRoot = new THREE.Group();
        capRoot.name  = rootName;
        capRoot.userData.naSectionCutHelper = true;                              // <-- Never let the cap engine cut its own output
        scene.add(capRoot);
        return { scene, capRoot };
    }
    // ------------------------------------------------------------


    // FUNCTION | Ensure the Overlay Scene and Cap Root Exist
    // ------------------------------------------------------------
    function Na__SectMesh__EnsureOverlayScene() {
        if (!Na__SectMesh__OverlayScene) {
            const overlay = Na__SectMesh__NewOverlay('Na__SectionCut__OverlayScene', 'Na__SectionCut__CapRoot');
            Na__SectMesh__OverlayScene = overlay.scene;
            Na__SectMesh__CapRoot      = overlay.capRoot;
        }
        return Na__SectMesh__OverlayScene;
    }
    // ------------------------------------------------------------


    // FUNCTION | Ensure the Companion Overlay Scene and Cap Root Exist
    // ------------------------------------------------------------
    // Built the first time a comparison's other model is cut, never before.
    // ------------------------------------------------------------
    function Na__SectMesh__EnsureCompanionScene() {
        if (!Na__SectMesh__CompanionScene) {
            const overlay = Na__SectMesh__NewOverlay('Na__SectionCut__CompanionOverlayScene', 'Na__SectionCut__CompanionCapRoot');
            Na__SectMesh__CompanionScene   = overlay.scene;
            Na__SectMesh__CompanionCapRoot = overlay.capRoot;
        }
        return Na__SectMesh__CompanionScene;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mesh Construction and Disposal
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One Hidden, Empty Cap Fill and Profile Outline Pair
    // ------------------------------------------------------------
    // A plane record is itself a pair ({ capMesh, outlineMesh, ... }), and so
    // is its companion: every helper below takes either.
    // ------------------------------------------------------------
    function Na__SectMesh__NewPair(name, parent) {
        const appearance = Na__SectCutCfg__GetAppearance();

        const capMaterial = new THREE.MeshBasicMaterial({
            color : new THREE.Color(appearance.fillColor),
            side  : THREE.DoubleSide,
            fog   : false
        });
        const capMesh = new THREE.Mesh(new THREE.BufferGeometry(), capMaterial);
        capMesh.name = 'Na__SectionCut__CapFill__' + name;
        capMesh.userData.naSectionCutHelper = true;
        capMesh.renderOrder = 1;
        capMesh.visible = false;

        const outlineMaterial = new LineMaterial({
            color      : new THREE.Color(appearance.lineColor).getHex(),
            linewidth  : appearance.lineWidthPx,
            worldUnits : false
        });
        const viewSize = Na__ViewportSize__Get();                            // <-- The 3D view's box (under the top bar), not the window
        outlineMaterial.resolution.set(viewSize.width, viewSize.height);
        const outlineMesh = new LineSegments2(new LineSegmentsGeometry(), outlineMaterial);
        outlineMesh.name = 'Na__SectionCut__CapOutline__' + name;
        outlineMesh.userData.naSectionCutHelper = true;
        outlineMesh.renderOrder = 2;
        outlineMesh.visible = false;

        parent.add(capMesh);
        parent.add(outlineMesh);
        return { capMesh, outlineMesh };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Cap Fill and Profile Outline Meshes for a Plane
    // ------------------------------------------------------------
    // Both start hidden and empty; the first recompute fills them.
    // ------------------------------------------------------------
    function Na__SectMesh__BuildMeshes(id) {
        Na__SectMesh__EnsureOverlayScene();
        return Na__SectMesh__NewPair(id, Na__SectMesh__CapRoot);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Give a Plane Record Its Companion Pair (once)
    // ------------------------------------------------------------
    function Na__SectMesh__EnsureCompanionMeshes(record) {
        if (!record.companion) {
            Na__SectMesh__EnsureCompanionScene();
            record.companion = Na__SectMesh__NewPair(record.id + '__Companion', Na__SectMesh__CompanionCapRoot);
        }
        return record.companion;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Take One Pair Off Its Overlay and Dispose It
    // ------------------------------------------------------------
    function Na__SectMesh__DisposePair(pair) {
        if (!pair) return;
        const meshes = [ pair.capMesh, pair.outlineMesh ];
        for (let i = 0; i < meshes.length; i++) {
            const mesh = meshes[i];
            if (!mesh) continue;
            mesh.removeFromParent();                                             // <-- Whichever overlay holds it
            if (mesh.geometry) mesh.geometry.dispose();
            if (mesh.material) mesh.material.dispose();
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Remove and Fully Dispose One Plane's Meshes
    // ------------------------------------------------------------
    function Na__SectMesh__DisposeMeshes(record) {
        if (!record) return;
        Na__SectMesh__DisposePair(record);
        Na__SectMesh__DisposeCompanionMeshes(record);
    }
    // ------------------------------------------------------------


    // FUNCTION | Remove and Fully Dispose One Plane's Companion Pair
    // ------------------------------------------------------------
    // When the comparison lets its other model go. The plane's own pair is
    // untouched: the 3D view's model is still cut.
    // ------------------------------------------------------------
    function Na__SectMesh__DisposeCompanionMeshes(record) {
        if (!record || !record.companion) return;
        Na__SectMesh__DisposePair(record.companion);
        record.companion = null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hide One Pair
    // ------------------------------------------------------------
    function Na__SectMesh__HidePair(pair) {
        if (!pair) return;
        pair.capMesh.visible     = false;
        pair.outlineMesh.visible = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Hide a Plane's Cap and Outline Without Disposing Them
    // ------------------------------------------------------------
    // Its companion pair too, when it has one: both models' caps hide together.
    // ------------------------------------------------------------
    function Na__SectMesh__HideMeshes(record) {
        if (!record) return;
        Na__SectMesh__HidePair(record);
        Na__SectMesh__HidePair(record.companion);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint One Pair From an Appearance
    // ------------------------------------------------------------
    function Na__SectMesh__PaintPair(pair, appearance) {
        if (!pair) return;
        pair.capMesh.material.color.set(appearance.fillColor);
        pair.outlineMesh.material.color.set(new THREE.Color(appearance.lineColor).getHex());
        pair.outlineMesh.material.linewidth = appearance.lineWidthPx;
    }
    // ------------------------------------------------------------


    // FUNCTION | Repaint Every Mesh From the Current Appearance
    // ------------------------------------------------------------
    // Called when the config fetch settles after meshes were already built,
    // and whenever the dev controls override the appearance live.
    // ------------------------------------------------------------
    function Na__SectMesh__RepaintAll(records) {
        const appearance = Na__SectCutCfg__GetAppearance();
        records.forEach((record) => {
            Na__SectMesh__PaintPair(record, appearance);
            Na__SectMesh__PaintPair(record.companion, appearance);
        });
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Update Fat-Line Resolution After a Viewport Resize
    // ------------------------------------------------------------
    function Na__SectMesh__HandleResize(records, width, height) {
        records.forEach((record) => {
            const pairs = [ record, record.companion ];
            for (let i = 0; i < pairs.length; i++) {
                const material = pairs[i] ? pairs[i].outlineMesh.material : null;
                if (material && material.resolution) material.resolution.set(width, height);
            }
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cap Geometry Recomputation
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Offset Cap and Outline Off the Cut Plane
    // ------------------------------------------------------------
    function Na__SectMesh__UpdateOffsets(pair, plane) {
        pair.capMesh.position.copy(plane.normal)
            .multiplyScalar(-Na__SectCutCfg__CapOffsetUnits());
        pair.outlineMesh.position.copy(plane.normal)
            .multiplyScalar(-Na__SectCutCfg__LineOffsetUnits());
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Slice One Model With a Plane Into One Pair
    // ------------------------------------------------------------
    // Returns true when the plane produced geometry, false when it sits
    // outside the model.
    // ------------------------------------------------------------
    function Na__SectMesh__RecomputeInto(pair, plane, modelRoot) {
        const result = Na__SectCap__ComputeSectionGeometry(modelRoot, plane, {
            weldToleranceUnits : Na__SectCutCfg__WeldTolUnits(),
            minLoopAreaUnits2  : Na__SectCutCfg__MinLoopArea(),
            maxSegments        : Na__SectCutCfg__MaxSegments()
        });

        // CAP FILL | Swap in the freshly triangulated geometry
        const oldCapGeometry = pair.capMesh.geometry;
        if (result.capPositions) {
            const capGeometry = new THREE.BufferGeometry();
            capGeometry.setAttribute('position', new THREE.BufferAttribute(result.capPositions, 3));
            capGeometry.computeVertexNormals();                                  // <-- Flat normals for the profile-lines normal pass
            pair.capMesh.geometry = capGeometry;
            pair.capMesh.visible  = true;
        } else {
            pair.capMesh.geometry = new THREE.BufferGeometry();
            pair.capMesh.visible  = false;                                       // <-- Plane sits outside the model: nothing to fill
        }
        if (oldCapGeometry) oldCapGeometry.dispose();

        // PROFILE OUTLINE | Fat line segments around every cut island
        const oldOutlineGeometry = pair.outlineMesh.geometry;
        if (result.outlinePositions) {
            const outlineGeometry = new LineSegmentsGeometry();
            outlineGeometry.setPositions(result.outlinePositions);
            pair.outlineMesh.geometry = outlineGeometry;
            pair.outlineMesh.visible  = true;
        } else {
            pair.outlineMesh.geometry = new LineSegmentsGeometry();
            pair.outlineMesh.visible  = false;
        }
        if (oldOutlineGeometry) oldOutlineGeometry.dispose();

        Na__SectMesh__UpdateOffsets(pair, plane);

        if (result.aborted) {
            console.warn('[TrueVision3D] Section cut recompute aborted - model exceeds the live segment budget; the clip plane is still cutting.');
        }
        Na__RenderLoop__RequestRender();
        return pair.capMesh.visible;
    }
    // ------------------------------------------------------------


    // FUNCTION | Recompute Cap Fill and Profile Outline for One Plane
    // ------------------------------------------------------------
    // modelRoot is the live scene subtree to slice. Returns true when the
    // plane produced geometry, false when it sits outside the model.
    // ------------------------------------------------------------
    function Na__SectMesh__RecomputeCaps(record, modelRoot) {
        if (!record || !modelRoot) return false;
        return Na__SectMesh__RecomputeInto(record, record.plane, modelRoot);
    }
    // ------------------------------------------------------------


    // FUNCTION | Recompute the Companion's Cap Fill and Outline for One Plane
    // ------------------------------------------------------------
    // The same plane through the comparison's other model, into the record's
    // companion pair (built on first use). The caller makes sure that model
    // is visible for the slice: a hidden branch slices to nothing.
    // ------------------------------------------------------------
    function Na__SectMesh__RecomputeCompanionCaps(record, companionRoot) {
        if (!record || !companionRoot) return false;
        return Na__SectMesh__RecomputeInto(Na__SectMesh__EnsureCompanionMeshes(record), record.plane, companionRoot);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Overlay Rendering
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Draw One Overlay Scene Onto the Finished Picture
    // ------------------------------------------------------------
    // autoClear off and no scene background, so the already-composited model
    // image survives underneath. Only depth is cleared, so caps and profiles
    // always sit on top of the geometry they belong to. Inside a scissor (one
    // side of the comparison's line) the clear and the draw keep to it.
    // ------------------------------------------------------------
    function Na__SectMesh__RenderOver(renderer, camera, scene) {
        if (!renderer || !camera || !scene) return;

        const savedAutoClear = renderer.autoClear;

        // WHERE THE COMPOSITED IMAGE IS. This used to name the canvas outright,
        // which is right on screen and wrong during a supersampled bake: that
        // draws the whole frame into an offscreen target, and caps insisting on
        // the canvas would land on a buffer nobody reads. Whatever was bound on
        // the way in is the image these fills belong on.
        const outputTarget = renderer.getRenderTarget();

        renderer.autoClear = false;
        renderer.setRenderTarget(outputTarget);                                  // <-- The canvas on screen; the sample target during a bake
        renderer.clearDepth();                                                   // <-- Fresh depth: fills sit on the composited image
        renderer.render(scene, camera);

        renderer.autoClear = savedAutoClear;
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Section Overlay After the Main Render
    // ------------------------------------------------------------
    // The 3D view's own model's caps.
    // ------------------------------------------------------------
    function Na__SectMesh__RenderOverlay(renderer, camera) {
        Na__SectMesh__RenderOver(renderer, camera, Na__SectMesh__OverlayScene);
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Companion's Section Overlay After the Main Render
    // ------------------------------------------------------------
    // The caps of the model cut in tandem. Nothing until one has been built.
    // ------------------------------------------------------------
    function Na__SectMesh__RenderCompanionOverlay(renderer, camera) {
        Na__SectMesh__RenderOver(renderer, camera, Na__SectMesh__CompanionScene);
    }
    // ------------------------------------------------------------


    // FUNCTION | Add the Caps' Depth to a Depth Buffer Somebody Else Is Building
    // ------------------------------------------------------------
    // For a pass that reads depth rather than colour - the drawing's depth fog.
    // The overlay above CLEARS depth before it draws, because its job is to
    // land on top of a finished picture; a depth pre-pass wants the opposite,
    // the caps tested against the model already in the buffer and written
    // where they win. They always win where they are: everything nearer than
    // the cut has been clipped away, so the cap is the first thing a ray from
    // the viewer meets, and it lies ON the drawing plane.
    //
    // WITHOUT THIS A POCHE HAS THE DEPTH OF WHATEVER IS BEHIND IT - the far
    // side of a room - and a fog measured from the plane would fade the one
    // part of a section that is, by definition, not behind the plane at all.
    //
    // Nothing is cleared and the target is whatever is bound. autoClear is
    // handed back as found.
    // ------------------------------------------------------------
    function Na__SectMesh__RenderDepthInto(renderer, camera) {
        if (!renderer || !camera || !Na__SectMesh__OverlayScene) return;

        const savedAutoClear = renderer.autoClear;
        renderer.autoClear = false;                                              // <-- The model's depth must survive: the caps are tested against it
        renderer.render(Na__SectMesh__OverlayScene, camera);
        renderer.autoClear = savedAutoClear;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Cap Mesh and Overlay API
    // ------------------------------------------------------------
    export {
        Na__SectMesh__EnsureOverlayScene,
        Na__SectMesh__BuildMeshes,
        Na__SectMesh__DisposeMeshes,
        Na__SectMesh__DisposeCompanionMeshes,
        Na__SectMesh__HideMeshes,
        Na__SectMesh__RepaintAll,
        Na__SectMesh__HandleResize,
        Na__SectMesh__RecomputeCaps,
        Na__SectMesh__RecomputeCompanionCaps,
        Na__SectMesh__RenderOverlay,
        Na__SectMesh__RenderCompanionOverlay,
        Na__SectMesh__RenderDepthInto
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
