// =============================================================================
// TRUEVISION3D - DOOR INTERACTION - PICKING
// =============================================================================
//
// FILE       : Na__DoorInteraction__Picking__.js
// NAMESPACE  : Na__DoorPick
// MODULE     : 3D Object Interactions - Door Interaction (Picking)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Say which door, if any, a person is pointing at: the door they
//              can see, never one behind a wall
// CREATED    : 30-Nov-2026
//
// DESCRIPTION:
// - DOOR FIRST, THEN WHAT STANDS IN FRONT. The ray meets the door meshes alone
//   (a few dozen: about a hundredth of a millisecond), and only when it meets
//   one is the rest of the model asked whether anything solid stands nearer.
//   Most of the screen is not a door, so most picks never touch the walls.
//   The question asked of the walls is "anything nearer than this?", so it
//   stops at the first solid face it finds.
// - A FILTER THAT TELLS THE TRUTH, as the vegetation surface pick has it
//   (24__System__Vegetation/20__System__Tools/Na__Vegetation__SurfacePick__.js):
//   fat lines (LineSegments2 is isMesh) never count, a layer switched off never
//   counts, a face a section has cut away never counts, and glass never hides
//   what is behind it.
// - Pure helpers. The door system hands in its own registry, raycaster and
//   model root, so this module imports nothing of the app's but the section
//   cut list.
//
// COST (TV05, 775k triangles, 30-Nov-2026): the door meshes alone 0.01 ms; the
// occlusion test about 2.4 ms when the ray meets a door, because each storey's
// walls are one merged mesh whose bounding sphere holds the camera. That is why
// the hover tip asks only when the pointer and the view have come to rest.
//
// INTEGRATION:
// - Used by 3dObjectIInteraction__Animation__ClickToOpenDoors__.js
//   (Na__DoorAnim__PickDoorAt), which every click, tap and hover goes through.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.0.0 (v2.190.6)
// - Initial build: door-first picking with an occlusion test against the
//   visible model, for double-click doors in Walk and Fly and their hover tips.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Section Cuts (the live clip list every material shares)
    // ------------------------------------------------------------
    import { Na__SectionClipping__GetClipList } from '../05__RenderPipeline/Na__RenderEffect__SectionClipping__State.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | What Counts
    // ------------------------------------------------------------
    const Na__DoorPick__SURFACES_MS           = 300;                             // <-- A layer switched off is seen within this
    const Na__DoorPick__SEE_THROUGH_OPACITY   = 0.9;                             // <-- Below this a material is glass, not a wall
    const Na__DoorPick__SEE_THROUGH_TRANSMIT  = 0.01;                            // <-- Physical glass (transmission) at or above this
    const Na__DoorPick__IGNORE_NAME_TOKENS    = ['OrbitHelperCube'];             // <-- Helpers that are never in anyone's way
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Surfaces, Briefly Trusted, and a Reused Hit List
    // ------------------------------------------------------------
    const Na__DoorPick__State   = { root : null, surfaces : [], surfacesAt : -Infinity };
    const Na__DoorPick__Scratch = [];                                            // <-- One mesh's hits at a time, emptied after each
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Filters
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is This a Line, However It Is Drawn?
    // ------------------------------------------------------------
    // LineSegments2 and Line2 extend THREE.Mesh, so isMesh alone lets an edge win
    // over the face it outlines.
    // ------------------------------------------------------------
    function Na__DoorPick__IsLine(object) {
        if (!object) return false;
        if (object.isLineSegments2 || object.isLine2 || object.isLine || object.isPoints) return true;
        const material = object.material;
        return !!(material && !Array.isArray(material) && material.isLineMaterial);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is Every Ancestor of This Object Switched On?
    // ------------------------------------------------------------
    // THREE.Raycaster does not test object.visible, so a hidden storey would
    // otherwise be pickable through the one in front of it.
    // ------------------------------------------------------------
    function Na__DoorPick__IsChainVisible(object) {
        let current = object;
        while (current) {
            if (current.visible === false) return false;
            current = current.parent;
        }
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Material a Hit Landed On
    // ------------------------------------------------------------
    function Na__DoorPick__MaterialOf(hit) {
        const material = hit && hit.object ? hit.object.material : null;
        if (!Array.isArray(material)) return material || null;
        const index = hit.face && Number.isInteger(hit.face.materialIndex) ? hit.face.materialIndex : 0;
        return material[index] || material[0] || null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Can a Person See Through This Material?
    // ------------------------------------------------------------
    function Na__DoorPick__IsSeeThrough(material) {
        if (!material) return false;
        if (material.visible === false || material.colorWrite === false) return true;
        if (Number.isFinite(material.transmission) && material.transmission >= Na__DoorPick__SEE_THROUGH_TRANSMIT) return true;
        if (material.transparent === true && Number.isFinite(material.opacity) && material.opacity < Na__DoorPick__SEE_THROUGH_OPACITY) return true;
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Has a Section Cut This Point Away?
    // ------------------------------------------------------------
    function Na__DoorPick__IsCut(point, clipList) {
        if (!clipList || !point) return false;
        for (let k = 0; k < clipList.length; k++) {
            if (clipList[k].distanceToPoint(point) < 0) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is a Whole Branch Out of Anyone's Way?
    // ------------------------------------------------------------
    function Na__DoorPick__IsIgnoredBranch(node) {
        const data = node.userData || {};
        if (data.Na__ModelType === 'linework') return true;                      // <-- Edges are drawn over faces; the faces decide
        if (data.naSectionCutHelper) return true;                                // <-- The section engine's own helpers
        const name = node.name || '';
        for (let i = 0; i < Na__DoorPick__IGNORE_NAME_TOKENS.length; i++) {
            if (name.indexOf(Na__DoorPick__IGNORE_NAME_TOKENS[i]) !== -1) return true;
        }
        return false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Doors and the Surfaces
// -----------------------------------------------------------------------------

    // FUNCTION | Every Mesh a Door Is Made Of (Frames, Leaves, Handles)
    // ------------------------------------------------------------
    // The mesh model only: a door's linework is a copy of its edges. The frame
    // counts, so pointing at the architrave of a door is pointing at the door.
    // ------------------------------------------------------------
    function Na__DoorPick__CollectDoorMeshes(doorRegistry) {
        const meshes = [];
        if (!doorRegistry || typeof doorRegistry.forEach !== 'function') return meshes;

        doorRegistry.forEach((doorRecord) => {
            const adrObject = doorRecord && doorRecord.adrObjectMesh;
            if (!adrObject || typeof adrObject.traverse !== 'function') return;
            adrObject.traverse((child) => {
                if (child.isMesh && !Na__DoorPick__IsLine(child)) meshes.push(child);
            });
        });

        return meshes;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Group Under the Scene That Holds the Whole Model
    // ------------------------------------------------------------
    // Walks up from any object in the model (a door) to the direct child of the
    // scene: Na__ModelGroup__Root in Index.html.
    // ------------------------------------------------------------
    function Na__DoorPick__FindModelRoot(object) {
        let node = object || null;
        while (node && node.parent && !node.parent.isScene) node = node.parent;
        return node;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Every Visible Solid Surface Under the Model Root
    // ------------------------------------------------------------
    // Kept for SURFACES_MS, so a pointer resting on a door does not walk the
    // scene graph again for every check. A hidden branch is skipped whole.
    // ------------------------------------------------------------
    function Na__DoorPick__Surfaces(modelRoot) {
        const state = Na__DoorPick__State;
        const now   = performance.now();
        if (state.root === modelRoot && (now - state.surfacesAt) < Na__DoorPick__SURFACES_MS) return state.surfaces;

        state.root       = modelRoot;
        state.surfacesAt = now;
        state.surfaces   = [];
        if (!modelRoot) return state.surfaces;

        const stack = [modelRoot];
        while (stack.length > 0) {
            const node = stack.pop();
            if (!node || node.visible === false) continue;                       // <-- A layer switched off, and all beneath it
            if (node !== modelRoot && Na__DoorPick__IsIgnoredBranch(node)) continue;

            if (node.isMesh && !Na__DoorPick__IsLine(node)) {
                const material = node.material;
                if (!(material && !Array.isArray(material) && material.visible === false)) state.surfaces.push(node);
            }

            const children = node.children;
            for (let i = 0; i < children.length; i++) stack.push(children[i]);
        }

        return state.surfaces;
    }
    // ------------------------------------------------------------


    // FUNCTION | Forget the Surfaces (the Model or Its Layers Changed)
    // ------------------------------------------------------------
    function Na__DoorPick__ForgetSurfaces() {
        Na__DoorPick__State.root       = null;
        Na__DoorPick__State.surfaces   = [];
        Na__DoorPick__State.surfacesAt = -Infinity;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Questions
// -----------------------------------------------------------------------------

    // FUNCTION | The Nearest Door Hit a Person Could Really See, or Null
    // ------------------------------------------------------------
    // The raycaster is already set from the camera. A glazed door is pointed at
    // through its own glass, so a door's see-through parts still count as the door.
    // ------------------------------------------------------------
    function Na__DoorPick__FirstDoorHit(raycaster, doorMeshes) {
        if (!raycaster || !doorMeshes || doorMeshes.length === 0) return null;

        const hits     = raycaster.intersectObjects(doorMeshes, false);          // <-- Sorted nearest first
        const clipList = Na__SectionClipping__GetClipList();

        for (let i = 0; i < hits.length; i++) {
            const hit = hits[i];
            if (!Na__DoorPick__IsChainVisible(hit.object)) continue;            // <-- A storey switched off
            const material = Na__DoorPick__MaterialOf(hit);
            if (material && material.visible === false) continue;
            if (Na__DoorPick__IsCut(hit.point, clipList)) continue;              // <-- Cut away by a section: not there to point at
            return hit;
        }

        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does Anything Solid Stand Nearer Than a Distance Along the Ray?
    // ------------------------------------------------------------
    // Stops at the first solid face it finds. The raycaster's near and far are
    // put back as they were.
    // ------------------------------------------------------------
    function Na__DoorPick__IsOccluded(raycaster, modelRoot, maxDistance) {
        if (!raycaster || !modelRoot || !(maxDistance > 0)) return false;

        const surfaces  = Na__DoorPick__Surfaces(modelRoot);
        const clipList  = Na__SectionClipping__GetClipList();
        const savedNear = raycaster.near;
        const savedFar  = raycaster.far;
        const scratch   = Na__DoorPick__Scratch;

        raycaster.near = 0;
        raycaster.far  = maxDistance;                                            // <-- Meshes wholly beyond the door are skipped by their bounding sphere

        try {
            for (let m = 0; m < surfaces.length; m++) {
                scratch.length = 0;
                surfaces[m].raycast(raycaster, scratch);
                for (let h = 0; h < scratch.length; h++) {
                    const hit = scratch[h];
                    if (!(hit.distance <= maxDistance)) continue;
                    if (Na__DoorPick__IsCut(hit.point, clipList)) continue;      // <-- Cut away: the door behind it shows
                    if (Na__DoorPick__IsSeeThrough(Na__DoorPick__MaterialOf(hit))) continue;   // <-- Glass: the door behind it shows
                    return true;                                                 // <-- Something solid is nearer: they are not looking at the door
                }
            }
            return false;
        } finally {
            scratch.length = 0;
            raycaster.near = savedNear;
            raycaster.far  = savedFar;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Door Picking Helpers
    // ------------------------------------------------------------
    export {
        Na__DoorPick__CollectDoorMeshes,                                         // <-- Every mesh of every registered door (mesh model)
        Na__DoorPick__FindModelRoot,                                             // <-- The scene's child that holds the model
        Na__DoorPick__FirstDoorHit,                                              // <-- Nearest visible, uncut door hit, or null
        Na__DoorPick__IsOccluded,                                                // <-- Anything solid nearer than a distance?
        Na__DoorPick__ForgetSurfaces,                                            // <-- Drop the short-lived surface list
        Na__DoorPick__IsSeeThrough                                               // <-- Glass and invisible materials
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
