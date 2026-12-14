// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE VOLUMES IN THE SCENE
// =============================================================================
//
// FILE       : Na__Annotations__SceneLayer__.js
// NAMESPACE  : Na__AnnLayer
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Draw each drawn volume in the 3D view: see-through coloured faces and solid,
//              dashed or dotted edges, in the volume's own style
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - ONE GROUP PER VOLUME, under one root that is a direct child of the scene and never of the
//   model's root: layer toggles, walk collision, bounds measuring and picks of the model never
//   see a volume.
// - ON LAYER 1 (note 11, recipe a). Drawn by the scene render on both engines, and out of the
//   normal, depth and profile captures: a volume takes no black outline, and the fog and the
//   ambient shading never read it. The root carries userData.Na__FogPlane__IsOwnLayer, so with
//   fog on a volume is fogged by its own distance and not by what is behind it (trap T33).
// - FAT LINES FOR THE EDGES (LineSegments2), so a width is in pixels on every screen, and a dash
//   is in mm on the model: a dotted nib reads the same from every view of the same wall.
// - A HAIR LARGER THAN IT IS SAVED. A volume drawn against a wall shares the wall's face, and
//   two faces in one place flicker. The picture alone is swelled by Na__AnnLayer__SWELL_M each
//   way: the record, the dimensions and every pick keep the true size.
// - NEVER ON A DRAWING. A plan, section or elevation is drawn through an orthographic camera,
//   and the root is hidden for it, as furnishings are. Section cuts cut volumes as they cut the
//   model.
//
// FRAMES:
// - A volume arrives as two corners in integer mm, three.js axes. This converts once, here, to
//   world metres.
//
// INTEGRATION:
// - Made by ./Na__Annotations__Runtime__.js, which hands it the app's render hook, clip list and
//   frame request. The tools read boxes() to pick a face.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/03__System__SceneLayer/Na__Annotations__SceneLayer__.js 0.0.3 (ValeVision3D v2.99.37)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header and console prefix apart)
// - Divergences   : none in behaviour.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.3 (ValeVision3D v2.99.37)
// - A volume's faces and edges are drawn with no depth test, last, so the model never hides them
//   (Adam, 11-Dec-2026: "the red lines are getting absorbed by the wall").
//
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - A dash is held to so many line widths on the screen (tameDashes), so a dotted edge close
//   to the camera still reads as dotted.
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js and Its Fat Lines
    // ------------------------------------------------------------
    import * as THREE from 'three';
    import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
    import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
    import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | This System's Sums
    // ------------------------------------------------------------
    import { Na__AnnBox__Corners, Na__AnnBox__Edges } from '../02__Core__Data/Na__Annotations__VolumeMaths__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Layer, the Swell and the Faces of a Box
    // ------------------------------------------------------------
    const Na__AnnLayer__LAYER       = 1;                                       // <-- Drawn on both engines, in no capture (note 10, trap T6)
    const Na__AnnLayer__SWELL_M     = 0.0015;                                  // <-- 1.5 mm each way, in the picture only
    const Na__AnnLayer__MM_TO_M     = 0.001;
    const Na__AnnLayer__NEAREST_M   = 0.3;                                     // <-- A camera nearer a volume than this, or inside it, tames its dashes no further
    const Na__AnnLayer__RENDER_FACE = 9000;                                    // <-- Late: after the model's own see-through parts
    const Na__AnnLayer__RENDER_EDGE = 9001;
    const Na__AnnLayer__FACE_INDEX  = [                                        // <-- Corner n has X from max on bit 0, Y on bit 1, Z on bit 2
        0, 2, 6, 0, 6, 4,                                                      // Min X
        1, 5, 7, 1, 7, 3,                                                      // Max X
        0, 4, 5, 0, 5, 1,                                                      // Min Y
        2, 3, 7, 2, 7, 6,                                                      // Max Y
        0, 1, 3, 0, 3, 2,                                                      // Min Z
        4, 6, 7, 4, 7, 5                                                       // Max Z
    ];
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building One Volume
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Box in mm as a Swelled Box in World Metres
    // ------------------------------------------------------------
    function Na__AnnLayer__WorldBox(box) {
        return {
            min : box.min.map((value) => value * Na__AnnLayer__MM_TO_M - Na__AnnLayer__SWELL_M),
            max : box.max.map((value) => value * Na__AnnLayer__MM_TO_M + Na__AnnLayer__SWELL_M)
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Dash and Gap of a Line Style, in Metres, or Null for Solid
    // ------------------------------------------------------------
    function Na__AnnLayer__DashOf(lineName, styleConfig) {
        const pair = lineName === 'Dashed' ? styleConfig.Annotations__VolumeStyle__DashedMm
                   : lineName === 'Dotted' ? styleConfig.Annotations__VolumeStyle__DottedMm
                   : null;
        if (!Array.isArray(pair) || !(pair[0] > 0) || !(pair[1] > 0)) return null;
        const widths = lineName === 'Dashed' ? styleConfig.Annotations__VolumeStyle__DashMaxWidths : styleConfig.Annotations__VolumeStyle__DotMaxWidths;
        return { dash : pair[0] * Na__AnnLayer__MM_TO_M, gap : pair[1] * Na__AnnLayer__MM_TO_M, maxWidths : widths > 0 ? widths : 0 };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write a Box into a Volume's Two Geometries
    // ------------------------------------------------------------
    function Na__AnnLayer__WriteBox(entry, box) {
        const world   = Na__AnnLayer__WorldBox(box);
        const corners = Na__AnnBox__Corners(world);
        const faces   = entry.faces.geometry.attributes.position;
        corners.forEach((corner, n) => faces.setXYZ(n, corner[0], corner[1], corner[2]));
        faces.needsUpdate = true;
        entry.faces.geometry.computeBoundingSphere();
        entry.faces.geometry.computeBoundingBox();

        const positions = [];
        Na__AnnBox__Edges(world).forEach((edge) => positions.push(edge.a[0], edge.a[1], edge.a[2], edge.b[0], edge.b[1], edge.b[2]));
        entry.edges.geometry.setPositions(positions);
        entry.edges.computeLineDistances();                                    // <-- A dash is measured along the line
        entry.box = { min : box.min.slice(), max : box.max.slice() };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write a Style into a Volume's Two Materials
    // ------------------------------------------------------------
    function Na__AnnLayer__WriteStyle(entry, style, styleConfig) {
        const faceMaterial = entry.faces.material;
        const opacity = Math.min(100, Math.max(0, Number(style.Annotations__Style__FaceOpacityPercent) || 0)) / 100;
        faceMaterial.color.set(style.Annotations__Style__FaceColour);
        faceMaterial.opacity = opacity;
        entry.faces.visible  = opacity > 0;

        const edgeMaterial = entry.edges.material;
        const dash = Na__AnnLayer__DashOf(style.Annotations__Style__EdgeLine, styleConfig);
        edgeMaterial.color.set(style.Annotations__Style__EdgeColour);
        edgeMaterial.linewidth = Number(style.Annotations__Style__EdgeWidthPx) || 2;
        edgeMaterial.dashed    = !!dash;
        if (dash) {
            edgeMaterial.dashSize = dash.dash;
            edgeMaterial.gapSize  = dash.gap;
        }
        entry.dashMaxWidths = dash ? dash.maxWidths : 0;                       // <-- How long a dash may grow on the screen, in line widths: 0 is no limit
        if (!dash) edgeMaterial.dashScale = 1;
        edgeMaterial.needsUpdate = true;                                       // <-- Dashed is a shader define
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make One Volume's Group: Faces and Edges
    // ------------------------------------------------------------
    function Na__AnnLayer__MakeEntry(uid) {
        const group = new THREE.Group();
        group.name = 'Na__AnnotationVolume__' + uid;

        const faceGeometry = new THREE.BufferGeometry();
        faceGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3));
        faceGeometry.setIndex(Na__AnnLayer__FACE_INDEX);
        const faces = new THREE.Mesh(faceGeometry, new THREE.MeshBasicMaterial({
            color       : 0xd9281c,
            transparent : true,
            opacity     : 0.12,
            depthWrite  : false,                                               // <-- See-through: what is behind still draws
            depthTest   : false,                                               // <-- Always in front of the model: a wall never hides a volume
            side        : THREE.DoubleSide,
            fog         : false
        }));
        faces.renderOrder = Na__AnnLayer__RENDER_FACE;

        const edges = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({
            color       : 0xd9281c,
            linewidth   : 2,
            worldUnits  : false,                                               // <-- A width in pixels
            dashed      : false,
            dashScale   : 1,
            transparent : true,                                                // <-- Drawn with the see-through things, so its draw order holds
            depthWrite  : false,
            depthTest   : false                                                // <-- Always in front of the model: a wall never takes a line
        }));
        edges.renderOrder = Na__AnnLayer__RENDER_EDGE;

        [faces, edges].forEach((object) => {
            object.layers.set(Na__AnnLayer__LAYER);
            object.frustumCulled = false;                                      // <-- Twelve lines and twelve triangles: cheaper drawn than tested
            object.raycast = () => {};                                         // <-- Never hit by the app's own picks: the tools pick by the sums
            object.userData.Na__Annotations__IsVolume = true;
            group.add(object);
        });
        return { uid, group, faces, edges, box : null, key : '', dashMaxWidths : 0 };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Layer
// -----------------------------------------------------------------------------

    // FUNCTION | Make the Layer
    // ------------------------------------------------------------
    // options: { scene, config, host : { addRenderHook, getClipList, requestFrame, afterChange } }
    // config is Na__Annotations__AppConfig__.json. Every host member is optional, so a check can
    // make a layer with a bare scene.
    // ------------------------------------------------------------
    function Na__AnnLayer__Create(options) {
        const scene       = options.scene;
        const host        = options.host || {};
        const styleConfig = options.config.Annotations__VolumeStyle__Config;
        const root        = new THREE.Group();
        root.name = 'Na__Annotations__VolumesRoot';
        root.userData.Na__FogPlane__IsOwnLayer = true;                         // <-- The fog draws the volumes alone, by their own distance (see the header)
        scene.add(root);

        const state = {
            entries  : new Map(),                                              // <-- uid -> entry
            shown    : true,
            failed   : false,
            lastClip : undefined
        };

        // SUB FUNCTION | Tell the App the Picture Has Changed
        // ------------------------------------------------------------
        function changed() {
            state.lastClip = undefined;                                        // <-- New materials need the cuts handed to them again
            if (host.afterChange) host.afterChange();
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | Take One Volume Out and Free What It Held
        // ------------------------------------------------------------
        function remove(uid) {
            const entry = state.entries.get(uid);
            if (!entry) return;
            state.entries.delete(uid);
            root.remove(entry.group);
            entry.faces.geometry.dispose();
            entry.faces.material.dispose();
            entry.edges.geometry.dispose();
            entry.edges.material.dispose();
        }
        // ------------------------------------------------------------


        // FUNCTION | Draw Exactly These Volumes
        // ------------------------------------------------------------
        // rows: [{ uid, box : { min, max } in mm, style, key }]. key is anything that changes when
        // the volume does: a volume whose key is as it was is left alone.
        // ------------------------------------------------------------
        function sync(rows) {
            const wanted = new Set(rows.map((row) => row.uid));
            Array.from(state.entries.keys()).forEach((uid) => { if (!wanted.has(uid)) remove(uid); });
            rows.forEach((row) => {
                let entry = state.entries.get(row.uid);
                if (entry && entry.key === row.key) return;
                if (!entry) {
                    entry = Na__AnnLayer__MakeEntry(row.uid);
                    state.entries.set(row.uid, entry);
                    root.add(entry.group);
                }
                Na__AnnLayer__WriteBox(entry, row.box);
                Na__AnnLayer__WriteStyle(entry, row.style, styleConfig);
                entry.key = row.key;
            });
            changed();
        }
        // ------------------------------------------------------------


        // FUNCTION | Show a Volume at Another Size for Now: a Face Being Pushed
        // ------------------------------------------------------------
        // Nothing is saved by this. The next sync puts every volume back to what the object holds.
        // ------------------------------------------------------------
        function previewBox(uid, box) {
            const entry = state.entries.get(uid);
            if (!entry) return;
            Na__AnnLayer__WriteBox(entry, box);
            entry.key = '';                                                    // <-- So the next sync writes it again
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | Show a Volume in Another Style for Now: a Slider Being Dragged
        // ------------------------------------------------------------
        function previewStyle(uid, style) {
            const entry = state.entries.get(uid);
            if (!entry) return;
            Na__AnnLayer__WriteStyle(entry, style, styleConfig);
            entry.key = '';
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | Show or Hide Every Volume
        // ------------------------------------------------------------
        function setShown(shown) {
            state.shown = shown !== false;
            root.visible = state.shown && !state.failed;
            if (host.requestFrame) host.requestFrame();
        }
        // ------------------------------------------------------------


        // FUNCTION | Every Volume on the Page, True Size: [{ uid, box }] in mm
        // ------------------------------------------------------------
        function boxes() {
            if (!state.shown || state.failed) return [];
            return Array.from(state.entries.values()).map((entry) => ({ uid : entry.uid, box : entry.box }));
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | Hold a Near Volume's Dashes to So Many Line Widths on the Screen
        // ------------------------------------------------------------
        // A dash is a length on the model, so a volume a step from the camera would draw its dots as
        // long dashes. dashScale shortens the whole pattern of that volume until its nearest dash is
        // the limit; a volume far enough away is left exactly as the config's mm.
        // ------------------------------------------------------------
        function tameDashes(camera) {
            if (!camera.isPerspectiveCamera) return;
            const at  = camera.matrixWorld.elements;
            const tan = Math.tan(camera.fov * Math.PI / 360) || 1;
            state.entries.forEach((entry) => {
                const material = entry.edges.material;
                if (!material.dashed || !entry.box) return;
                let scale = 1;
                if (entry.dashMaxWidths > 0) {
                    const box = entry.box;
                    const dx = Math.max(box.min[0] * Na__AnnLayer__MM_TO_M - at[12], 0, at[12] - box.max[0] * Na__AnnLayer__MM_TO_M);
                    const dy = Math.max(box.min[1] * Na__AnnLayer__MM_TO_M - at[13], 0, at[13] - box.max[1] * Na__AnnLayer__MM_TO_M);
                    const dz = Math.max(box.min[2] * Na__AnnLayer__MM_TO_M - at[14], 0, at[14] - box.max[2] * Na__AnnLayer__MM_TO_M);
                    const distance   = Math.max(Na__AnnLayer__NEAREST_M, Math.hypot(dx, dy, dz));
                    const heightPx   = material.resolution && material.resolution.y > 1 ? material.resolution.y : 900;   // <-- The last render's own viewport, which LineSegments2 writes
                    const pxPerMetre = (heightPx / 2) / (tan * distance);
                    scale = Math.max(1, (material.dashSize * pxPerMetre) / (material.linewidth * entry.dashMaxWidths));
                }
                if (Math.abs(scale - material.dashScale) > 0.03 * material.dashScale) material.dashScale = scale;
            });
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | Before Each Render of the Scene: Not on a Drawing, and the Section Cuts
        // ------------------------------------------------------------
        function onBeforeSceneRender(camera) {
            if (state.failed) { root.visible = false; return; }
            root.visible = state.shown && state.entries.size > 0 && !camera.isOrthographicCamera;   // <-- Drawings never see a volume
            if (!root.visible) return;
            tameDashes(camera);
            if (!host.getClipList) return;
            const clip = host.getClipList();
            if (clip === state.lastClip) return;
            state.lastClip = clip;
            state.entries.forEach((entry) => {
                entry.faces.material.clippingPlanes = clip;
                entry.edges.material.clippingPlanes = clip;
            });
        }
        // ------------------------------------------------------------


        // FUNCTION | Put the Layer in Front of Every Render of the Scene
        // ------------------------------------------------------------
        function installRenderHook() {
            const hook = (_renderer, _scene, camera) => {
                try {
                    onBeforeSceneRender(camera);
                } catch (error) {
                    state.failed = true;
                    root.visible = false;
                    console.warn('[TrueVision3D Annotations] Drawing failed, so volumes are off for this visit. The model is unaffected:', error);
                }
            };
            if (host.addRenderHook) host.addRenderHook(hook);
        }
        // ------------------------------------------------------------


        // FUNCTION | What Is Drawn, for a Check
        // ------------------------------------------------------------
        function stats() {
            return {
                volumes : state.entries.size,
                shown   : state.shown,
                failed  : state.failed,
                visible : root.visible,
                layer   : Na__AnnLayer__LAYER,
                uids    : Array.from(state.entries.keys())
            };
        }
        // ------------------------------------------------------------


        // FUNCTION | Take Everything Away
        // ------------------------------------------------------------
        function dispose() {
            Array.from(state.entries.keys()).forEach(remove);
            scene.remove(root);
        }
        // ------------------------------------------------------------

        return { root, sync, previewBox, previewStyle, setShown, boxes, installRenderHook, stats, dispose };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Layer API
    // ------------------------------------------------------------
    export {
        Na__AnnLayer__Create,
        Na__AnnLayer__DashOf
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
