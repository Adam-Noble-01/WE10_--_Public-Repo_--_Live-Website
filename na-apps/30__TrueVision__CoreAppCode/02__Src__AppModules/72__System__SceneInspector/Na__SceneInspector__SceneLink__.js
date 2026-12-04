// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - THE LINK TO THE 3D VIEW
// =============================================================================
//
// FILE       : Na__SceneInspector__SceneLink__.js
// NAMESPACE  : Na__SiLink
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Everything the inspector does to the 3D view: outline the
//              selection, frame it, find what is under a click, hide, show
//              and isolate, and put every one of those back when it closes
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - THE APP'S OWN PARTS, NONE REBUILT:
//   - Frame moves the camera with the Presentation Scenes' own glide,
//     Na__PresentationMode__Camera__AnimateToScene, given a one-off orbit
//     pose (never saved): it lets walk and fly go first, as a scene does.
//   - Pick in 3D asks the app's own hit resolver through the seams file
//     (TrueVision: the context menu's, visible meshes only, linework never
//     beating the face behind it); an app without one gets the inspector's
//     own small raycaster over visible meshes.
// - LINEWORK GOES WITH ITS MESH (the old Isolate Pair, now on by default): a
//   category's <Key>__MeshRoot and <Key>__LineworkRoot are a pair, and a
//   mesh's linework is the partner's child of the same name or number. Hide,
//   Show and Isolate take the partner too, unless SetPairLinework(false).
//   - The outline is one LineSegments box per selected object, registered
//     with Na__InteractiveOverlays__, so it shows in the interactive 3D frame
//     and never in a still, a thumbnail or a sheet's picture.
// - NOTHING IS LEFT BEHIND. Every visibility the inspector changes is written
//   down with what it was; Show all and closing put each back. Isolate keeps
//   its own list, so leaving it restores exactly what it hid. The outline
//   group carries userData.Na__SceneInspectorOwned so no snapshot lists it.
// - NO COST WHEN CLOSED: no frame hook, no listener; the pick listener is on
//   only while Pick in 3D is.
//
// INTEGRATION:
// - Initialized by Na__SceneInspector__Shell__.js with the scene, camera and
//   orbit controls Index.html hands the Dev Tools door.
// - Authoring only.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.14)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Core
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Asking for a Frame
    // @delegate: ../05__RenderPipeline/Na__RenderLoop__Invalidation.js
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Overlays Drawn Only in the Interactive 3D Frame
    // @delegate: ../05__RenderPipeline/Na__RenderLoop__InteractiveOverlays__.js
    // ------------------------------------------------------------
    import {
        Na__InteractiveOverlays__Register,
        Na__InteractiveOverlays__Unregister,
        Na__InteractiveOverlays__SetWanted
    } from '../05__RenderPipeline/Na__RenderLoop__InteractiveOverlays__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Scenes' Own Camera Glide
    // @delegate: ../21__System__PresentationMode/Na__PresentationMode__Camera__SceneTransition.js
    // ------------------------------------------------------------
    import { Na__PresentationMode__Camera__AnimateToScene } from '../21__System__PresentationMode/Na__PresentationMode__Camera__SceneTransition.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The App's Seams: Its Hit Resolver (or none) and the Category Pair's Names
    // @delegate: ./Na__SceneInspector__AppSeams__.js
    // ------------------------------------------------------------
    import {
        Na__SiSeam__ResolveHit,
        Na__SiSeam__ModelRoleOf,
        Na__SiSeam__PartnerRootOf
    } from './Na__SceneInspector__AppSeams__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Units (metres in three.js, integer mm in data)
    // @delegate: ../04__MathUtils/Na__Math__Units.js
    // ------------------------------------------------------------
    import { Na__Math__ConvertUnitsToMm } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Outline, the Glide and the Click
    // ------------------------------------------------------------
    const Na__SiLink__OUTLINE_NAME      = 'SceneInspector__SelectionOutline';
    const Na__SiLink__OUTLINE_MAX       = 60;                                  // <-- More selected than this: one box round them all
    const Na__SiLink__CLICK_SLOP_PX     = 5;                                   // <-- A press that moves further is a drag, not a pick
    // ------------------------------------------------------------

    // MODULE VARIABLES | What It Holds and What It Changed
    // ------------------------------------------------------------
    const Na__SiLink__State = {
        scene        : null,
        camera       : null,
        controls     : null,
        canvas       : null,
        resolve      : null,                                                   // <-- id -> Object3D (the snapshot's map)
        idOf         : null,                                                   // <-- Object3D -> id the snapshot knows (walks up)
        outline      : null,                                                   // <-- THREE.Group in the scene while something is outlined
        colour       : 0x1a7fc4,
        framePadding : 1.35,
        frameMs      : 450,
        hidden       : new Map(),                                              // <-- Object3D -> visible before Hide or Show
        isolated     : new Map(),                                              // <-- Object3D -> visible before Isolate
        isolateIds   : [],
        pick         : null,                                                   // <-- { onPick, down, onDown, onClick } while Pick in 3D is on
        pairLinework : true,                                                   // <-- Linework goes with its mesh
        raycaster    : null
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Setting Up
// -----------------------------------------------------------------------------

    // FUNCTION | Hand the Link Its Scene, Camera and Controls
    // ------------------------------------------------------------
    // options : { scene, camera, controls, canvas, config }
    // ------------------------------------------------------------
    function Na__SiLink__Initialize(options) {
        const state = Na__SiLink__State;
        const opts  = options || {};
        state.scene    = opts.scene    || state.scene;
        state.camera   = opts.camera   || state.camera;
        state.controls = opts.controls || state.controls;
        state.canvas   = opts.canvas   || state.canvas;
        const config   = opts.config || {};
        if (Number.isFinite(config.SceneInspector__Link__FramePaddingFactor)) state.framePadding = config.SceneInspector__Link__FramePaddingFactor;
        if (Number.isFinite(config.SceneInspector__Link__FrameDurationMs))    state.frameMs      = config.SceneInspector__Link__FrameDurationMs;
        if (typeof config.SceneInspector__Link__HighlightColourHex === 'string') {
            state.colour = parseInt(config.SceneInspector__Link__HighlightColourHex.replace('#', ''), 16) || state.colour;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | How an Id Becomes an Object, and an Object an Id (from the snapshot)
    // ------------------------------------------------------------
    function Na__SiLink__SetResolver(resolve, idOf) {
        Na__SiLink__State.resolve = typeof resolve === 'function' ? resolve : null;
        Na__SiLink__State.idOf    = typeof idOf === 'function' ? idOf : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Live Object Behind an Id, or Null
    // ------------------------------------------------------------
    function Na__SiLink__Object(id) {
        const state = Na__SiLink__State;
        if (!id || !state.resolve) return null;
        return state.resolve(id) || null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Outline
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A World Box Round an Object, or Null When It Has No Size
    // ------------------------------------------------------------
    function Na__SiLink__BoxOf(object) {
        if (!object) return null;
        object.updateWorldMatrix(true, true);
        const box = new THREE.Box3().setFromObject(object);
        return box.isEmpty() ? null : box;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Twelve Edges of a Box as Line Segments
    // ------------------------------------------------------------
    function Na__SiLink__BoxLines(box, material) {
        const a = box.min;
        const b = box.max;
        const p = [
            a.x, a.y, a.z,  b.x, a.y, a.z,   b.x, a.y, a.z,  b.x, a.y, b.z,   b.x, a.y, b.z,  a.x, a.y, b.z,   a.x, a.y, b.z,  a.x, a.y, a.z,
            a.x, b.y, a.z,  b.x, b.y, a.z,   b.x, b.y, a.z,  b.x, b.y, b.z,   b.x, b.y, b.z,  a.x, b.y, b.z,   a.x, b.y, b.z,  a.x, b.y, a.z,
            a.x, a.y, a.z,  a.x, b.y, a.z,   b.x, a.y, a.z,  b.x, b.y, a.z,   b.x, a.y, b.z,  b.x, b.y, b.z,   a.x, a.y, b.z,  a.x, b.y, b.z
        ];
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        const lines = new THREE.LineSegments(geometry, material);
        lines.renderOrder   = 999;
        lines.frustumCulled = false;
        lines.userData.Na__SceneInspectorOwned = true;
        return lines;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Take the Outline Out of the Scene and Free It
    // ------------------------------------------------------------
    function Na__SiLink__DropOutline() {
        const state = Na__SiLink__State;
        const group = state.outline;
        if (!group) return;
        state.outline = null;
        Na__InteractiveOverlays__Unregister(group);
        if (group.parent) group.parent.remove(group);
        const materials = new Set();
        group.traverse((child) => {
            if (child.geometry) child.geometry.dispose();
            if (child.material) materials.add(child.material);
        });
        materials.forEach((m) => m.dispose());
    }
    // ------------------------------------------------------------


    // FUNCTION | Outline These Objects in 3D (an empty list takes the outline away)
    // ------------------------------------------------------------
    function Na__SiLink__Highlight(ids) {
        const state = Na__SiLink__State;
        Na__SiLink__DropOutline();
        const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
        if (!state.scene || list.length === 0) { Na__RenderLoop__RequestRender(); return 0; }

        const boxes = [];
        list.forEach((id) => {
            const object = Na__SiLink__Object(id);
            if (!object || object === state.scene) return;                     // <-- The whole scene needs no box
            const box = Na__SiLink__BoxOf(object);
            if (box) boxes.push(box);
        });
        if (boxes.length === 0) { Na__RenderLoop__RequestRender(); return 0; }

        const material = new THREE.LineBasicMaterial({ color : state.colour, depthTest : false, transparent : true, opacity : 0.95 });
        const group    = new THREE.Group();
        group.name     = Na__SiLink__OUTLINE_NAME;
        group.userData.Na__SceneInspectorOwned = true;

        if (boxes.length > Na__SiLink__OUTLINE_MAX) {
            const all = boxes.reduce((acc, box) => acc.union(box), new THREE.Box3());
            group.add(Na__SiLink__BoxLines(all, material));
        } else {
            boxes.forEach((box) => group.add(Na__SiLink__BoxLines(box, material)));
        }

        state.scene.add(group);
        Na__InteractiveOverlays__Register(group);
        Na__InteractiveOverlays__SetWanted(group, true);
        state.outline = group;
        Na__RenderLoop__RequestRender();
        return boxes.length;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Frame
// -----------------------------------------------------------------------------

    // FUNCTION | Glide the Camera So These Objects Fill the View
    // ------------------------------------------------------------
    // Keeps the direction the camera looks from; only the distance and the
    // point it orbits change. Returns false when there is nothing to frame.
    // ------------------------------------------------------------
    function Na__SiLink__Frame(ids) {
        const state  = Na__SiLink__State;
        const camera = state.camera;
        if (!camera) return false;

        const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
        const box  = new THREE.Box3();
        list.forEach((id) => {
            const one = Na__SiLink__BoxOf(Na__SiLink__Object(id));
            if (one) box.union(one);
        });
        if (box.isEmpty()) return false;

        const sphere = box.getBoundingSphere(new THREE.Sphere());
        const radius = Math.max(sphere.radius, 0.05);                         // <-- 50 mm: a point still gets a view
        const fovRad = THREE.MathUtils.degToRad(camera.fov || 50);
        const aspect = camera.aspect || 1;
        const fitV   = radius / Math.sin(fovRad / 2);
        const fitH   = radius / Math.sin(Math.atan(Math.tan(fovRad / 2) * aspect));
        const dist   = Math.max(fitV, fitH) * state.framePadding;

        const target    = state.controls && state.controls.target ? state.controls.target : new THREE.Vector3();
        const direction = camera.position.clone().sub(target);
        if (direction.lengthSq() < 1e-8) camera.getWorldDirection(direction).negate();
        direction.normalize();

        const position = sphere.center.clone().addScaledVector(direction, dist);
        const aim      = new THREE.PerspectiveCamera();
        aim.up.copy(camera.up);
        aim.position.copy(position);
        aim.lookAt(sphere.center);

        const mm = (v) => Math.round(Na__Math__ConvertUnitsToMm(v));
        const pose = {
            PresentationMode__Scene__NavigationMode    : 'orbit',
            PresentationMode__Scene__CameraPosition    : {
                Camera__DefaultPos      : { Camera__DefaultPos__PosX : mm(position.x), Camera__DefaultPos__PosY : mm(position.y), Camera__DefaultPos__PosZ : mm(position.z) },
                Camera__DefaultRotation : { Camera__DefaultRotation__RotX : aim.rotation.x, Camera__DefaultRotation__RotY : aim.rotation.y, Camera__DefaultRotation__RotZ : aim.rotation.z },
                Camera__DefaultMisc     : { Camera__DefaultMisc__Fov : camera.fov }
            },
            PresentationMode__Scene__OrbitHelperCubePosition : {
                OrbitHelperCube__Position__PosX : mm(sphere.center.x),
                OrbitHelperCube__Position__PosY : mm(sphere.center.y),
                OrbitHelperCube__Position__PosZ : mm(sphere.center.z)
            }
        };

        Na__PresentationMode__Camera__AnimateToScene(camera, state.controls, pose, { durationMs : state.frameMs, easing : 'easeInOutCubic' });
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Hide, Show and Isolate
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Linework (or Mesh) That Pairs With an Object, or Null
    // ------------------------------------------------------------
    // A role root pairs with the other root of its category; an object inside
    // one pairs with the object at the same path of names under the partner
    // root (a cabinet with its cabinet, a leg with that leg). Anything else
    // has no pair: SK02's merged material batches ("27__...FixturesDefault")
    // share their root's general "Linework" nodes, and matching them by their
    // leading number paired every batch with one towel radiator's lines.
    // ------------------------------------------------------------
    function Na__SiLink__PartnerOf(object) {
        let root  = object;
        const path = [];                                                      // <-- Names from the root's child down to the object
        while (root && !Na__SiSeam__ModelRoleOf(root)) {                      // <-- Which roots pair is the app's to say (the seams)
            path.unshift(root.name);
            root = root.parent;
        }
        if (!root || !root.parent) return null;
        const partner = Na__SiSeam__PartnerRootOf(root);
        if (!partner) return null;
        let match = partner;
        for (const name of path) {                                            // <-- The same path of names down the other tree, or no pair
            if (!name) return null;
            match = match.children.find((c) => c.name === name);
            if (!match) return null;
        }
        return match;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Objects for a List of Ids, Their Linework Partners Added When Pairing Is On
    // ------------------------------------------------------------
    function Na__SiLink__ObjectsWithPartners(ids) {
        const state   = Na__SiLink__State;
        const objects = (Array.isArray(ids) ? ids : [ids]).map(Na__SiLink__Object).filter((o) => o && o !== state.scene);
        if (!state.pairLinework) return objects;
        const all = new Set(objects);
        objects.forEach((object) => {
            const partner = Na__SiLink__PartnerOf(object);
            if (partner) all.add(partner);
        });
        return Array.from(all);
    }
    // ------------------------------------------------------------


    // FUNCTION | Linework Goes With Its Mesh: On or Off
    // ------------------------------------------------------------
    function Na__SiLink__SetPairLinework(on) {
        Na__SiLink__State.pairLinework = on !== false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Set an Object's Visibility, Writing Down What It Was First
    // ------------------------------------------------------------
    function Na__SiLink__SetVisible(map, object, visible) {
        if (!object) return;
        if (!map.has(object)) map.set(object, object.visible);
        object.visible = visible;
    }
    // ------------------------------------------------------------


    // FUNCTION | Hide These Objects
    // ------------------------------------------------------------
    function Na__SiLink__Hide(ids) {
        const state = Na__SiLink__State;
        Na__SiLink__ObjectsWithPartners(ids).forEach((object) => {
            Na__SiLink__SetVisible(state.hidden, object, false);              // <-- Never the scene itself (left out above)
        });
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Show These Objects
    // ------------------------------------------------------------
    function Na__SiLink__Show(ids) {
        const state = Na__SiLink__State;
        Na__SiLink__ObjectsWithPartners(ids).forEach((object) => {
            Na__SiLink__SetVisible(state.hidden, object, true);
        });
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Object Visible Now (its own flag)?
    // ------------------------------------------------------------
    function Na__SiLink__IsVisible(id) {
        const object = Na__SiLink__Object(id);
        return Boolean(object && object.visible !== false);
    }
    // ------------------------------------------------------------


    // FUNCTION | Is Every Ancestor Visible Too (does it show on screen)?
    // ------------------------------------------------------------
    function Na__SiLink__IsShown(id) {
        let object = Na__SiLink__Object(id);
        while (object) {
            if (object.visible === false) return false;
            object = object.parent;
        }
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Show Only These Objects (their ancestors stay, every other branch is hidden)
    // ------------------------------------------------------------
    // Lights and cameras are never hidden: a model isolated in the dark
    // tells nobody anything. Calling it again first undoes the last isolate.
    // ------------------------------------------------------------
    function Na__SiLink__Isolate(ids) {
        const state = Na__SiLink__State;
        Na__SiLink__ExitIsolate();

        const targets = Na__SiLink__ObjectsWithPartners(ids);
        if (targets.length === 0) return false;

        const keep = new Set();
        targets.forEach((object) => {
            let current = object;
            while (current) { keep.add(current); current = current.parent; }
        });

        keep.forEach((object) => {
            if (targets.includes(object)) return;                              // <-- The selection's own subtree is untouched
            (object.children || []).forEach((child) => {
                if (keep.has(child)) return;
                if (child.isLight || child.isCamera) return;
                if (child.userData && child.userData.Na__SceneInspectorOwned) return;
                Na__SiLink__SetVisible(state.isolated, child, false);
            });
        });
        targets.forEach((object) => {
            let current = object;
            while (current && current !== state.scene) {                      // <-- A hidden ancestor would hide the lot
                if (current.visible === false) Na__SiLink__SetVisible(state.isolated, current, true);
                current = current.parent;
            }
        });
        state.isolateIds = (Array.isArray(ids) ? ids : [ids]).slice();
        Na__RenderLoop__RequestRender();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Leave Isolate: Everything It Hid Comes Back as It Was
    // ------------------------------------------------------------
    function Na__SiLink__ExitIsolate() {
        const state = Na__SiLink__State;
        if (state.isolated.size === 0 && state.isolateIds.length === 0) return false;
        state.isolated.forEach((visible, object) => { object.visible = visible; });
        state.isolated.clear();
        state.isolateIds = [];
        Na__RenderLoop__RequestRender();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is Isolate On?
    // ------------------------------------------------------------
    function Na__SiLink__IsIsolated() {
        return Na__SiLink__State.isolateIds.length > 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | Show All: Undo Every Hide, Show and Isolate the Inspector Made
    // ------------------------------------------------------------
    // The app's own hiding (a storey isolated, a layer switched off, the
    // other design phase) is never touched: only what the inspector wrote down.
    // ------------------------------------------------------------
    function Na__SiLink__ShowAll() {
        const state   = Na__SiLink__State;
        const changed = state.hidden.size + state.isolated.size;
        Na__SiLink__ExitIsolate();
        state.hidden.forEach((visible, object) => { object.visible = visible; });
        state.hidden.clear();
        Na__RenderLoop__RequestRender();
        return changed;
    }
    // ------------------------------------------------------------


    // FUNCTION | Hide Everything (the old Hide All): every branch under the scene but its lights and cameras
    // ------------------------------------------------------------
    // Written down like any hide, so Show all and closing bring it all back.
    // ------------------------------------------------------------
    function Na__SiLink__HideEverything() {
        const state = Na__SiLink__State;
        if (!state.scene) return 0;
        let count = 0;
        state.scene.children.forEach((child) => {
            if (child.isLight || child.isCamera) return;
            if (child.userData && child.userData.Na__SceneInspectorOwned) return;
            if (child.visible === false) return;
            Na__SiLink__SetVisible(state.hidden, child, false);
            count++;
        });
        Na__RenderLoop__RequestRender();
        return count;
    }
    // ------------------------------------------------------------


    // FUNCTION | Has Hide Everything Left Nothing Showing?
    // ------------------------------------------------------------
    function Na__SiLink__IsEverythingHidden() {
        const state = Na__SiLink__State;
        if (!state.scene) return false;
        return !state.scene.children.some((child) => {
            if (child.isLight || child.isCamera) return false;
            if (child.userData && child.userData.Na__SceneInspectorOwned) return false;
            return child.visible !== false;                                    // <-- Something still showing
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | How Many Objects the Inspector Has Changed Just Now
    // ------------------------------------------------------------
    function Na__SiLink__ChangedCount() {
        return Na__SiLink__State.hidden.size + Na__SiLink__State.isolated.size;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pick in 3D
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Id of the Nearest Object the Snapshot Knows
    // ------------------------------------------------------------
    function Na__SiLink__IdFor(object) {
        const state = Na__SiLink__State;
        let current = object;
        while (current) {
            if (state.idOf) {
                const id = state.idOf(current);
                if (id) return id;
            } else {
                return current.uuid;
            }
            current = current.parent;
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is an Object Drawn (it and every ancestor visible)?
    // ------------------------------------------------------------
    function Na__SiLink__IsDrawn(object) {
        let current = object;
        while (current) {
            if (current.visible === false) return false;
            current = current.parent;
        }
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What Is Under a Point on the Canvas: the App's Resolver, or the Inspector's Own Raycaster
    // ------------------------------------------------------------
    function Na__SiLink__HitAt(clientX, clientY) {
        const state = Na__SiLink__State;
        if (typeof Na__SiSeam__ResolveHit === 'function') return Na__SiSeam__ResolveHit(clientX, clientY);
        if (!state.camera || !state.canvas || !state.scene) return null;

        const rect = state.canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return null;
        const ndc  = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
        state.raycaster = state.raycaster || new THREE.Raycaster();
        state.raycaster.setFromCamera(ndc, state.camera);
        const hits = state.raycaster.intersectObject(state.scene, true);
        for (const hit of hits) {
            const object = hit.object;
            if (!object.isMesh || object.isLineSegments2 || object.isLine2) continue;                 // <-- Faces only: lines never beat the face behind
            if (object.userData && object.userData.Na__SceneInspectorOwned) continue;
            if (!Na__SiLink__IsDrawn(object)) continue;
            return { hitObject : object, point : hit.point };
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Pick in 3D On or Off: While On, a Click on the Model Selects
    // ------------------------------------------------------------
    // The click is taken in the capture phase at the window, before a door
    // or the context menu can have it; a press that drags still orbits.
    // onPick(id, hit) is told what was clicked, or (null) for empty space.
    // ------------------------------------------------------------
    function Na__SiLink__SetPickMode(on, onPick) {
        const state = Na__SiLink__State;
        if (!on) {
            if (state.pick) {
                window.removeEventListener('pointerdown', state.pick.onDown, true);
                window.removeEventListener('click', state.pick.onClick, true);
                if (state.canvas) state.canvas.classList.remove('na-si-picking');
                state.pick = null;
            }
            return false;
        }
        if (state.pick) { state.pick.onPick = onPick; return true; }
        if (!state.canvas) return false;

        const pick = { onPick, down : null, onDown : null, onClick : null };
        pick.onDown = (event) => {
            if (event.target !== state.canvas || event.button !== 0) { pick.down = null; return; }
            pick.down = { x : event.clientX, y : event.clientY };
        };
        pick.onClick = (event) => {
            if (event.target !== state.canvas || !pick.down) return;
            const moved = Math.hypot(event.clientX - pick.down.x, event.clientY - pick.down.y);
            pick.down = null;
            if (moved > Na__SiLink__CLICK_SLOP_PX) return;                     // <-- A drag: navigation keeps it
            event.stopImmediatePropagation();
            event.preventDefault();
            const hit = Na__SiLink__HitAt(event.clientX, event.clientY);
            const id  = hit && hit.hitObject ? Na__SiLink__IdFor(hit.hitObject) : null;
            if (typeof pick.onPick === 'function') pick.onPick(id, hit);
        };
        window.addEventListener('pointerdown', pick.onDown, true);
        window.addEventListener('click', pick.onClick, true);
        state.canvas.classList.add('na-si-picking');
        state.pick = pick;
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is Pick in 3D On?
    // ------------------------------------------------------------
    function Na__SiLink__IsPicking() {
        return Boolean(Na__SiLink__State.pick);
    }
    // ------------------------------------------------------------


    // FUNCTION | The World Box of an Object, in Integer mm (for the Selection pane)
    // ------------------------------------------------------------
    function Na__SiLink__BoxMm(id) {
        const box = Na__SiLink__BoxOf(Na__SiLink__Object(id));
        if (!box) return null;
        const size   = box.getSize(new THREE.Vector3());
        const centre = box.getCenter(new THREE.Vector3());
        const mm     = (v) => Math.round(Na__Math__ConvertUnitsToMm(v));
        return {
            size   : { x : mm(size.x), y : mm(size.y), z : mm(size.z) },
            centre : { x : mm(centre.x), y : mm(centre.y), z : mm(centre.z) }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Closing
// -----------------------------------------------------------------------------

    // FUNCTION | Put Everything Back: the Outline Gone, Every Visibility Restored, Pick Off
    // ------------------------------------------------------------
    function Na__SiLink__RestoreAll() {
        Na__SiLink__SetPickMode(false);
        Na__SiLink__DropOutline();
        Na__SiLink__ShowAll();
        Na__SiLink__State.resolve = null;
        Na__SiLink__State.idOf    = null;
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Link API
    // ------------------------------------------------------------
    export {
        Na__SiLink__Initialize,
        Na__SiLink__SetResolver,
        Na__SiLink__Object,
        Na__SiLink__Highlight,
        Na__SiLink__Frame,
        Na__SiLink__Hide,
        Na__SiLink__Show,
        Na__SiLink__IsVisible,
        Na__SiLink__IsShown,
        Na__SiLink__Isolate,
        Na__SiLink__ExitIsolate,
        Na__SiLink__IsIsolated,
        Na__SiLink__ShowAll,
        Na__SiLink__ChangedCount,
        Na__SiLink__HideEverything,
        Na__SiLink__IsEverythingHidden,
        Na__SiLink__SetPairLinework,
        Na__SiLink__SetPickMode,
        Na__SiLink__IsPicking,
        Na__SiLink__BoxMm,
        Na__SiLink__RestoreAll
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
