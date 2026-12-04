// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - SNAPSHOT INDEX
// =============================================================================
//
// FILE       : Na__SceneInspector__SnapshotIndex__.js
// NAMESPACE  : Na__SiIndex
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The data layer's snapshot (Na__SiSnap__Take) laid out the way the
//              tree, the selection pane and the 3D link read it: nodes by uuid,
//              each with its own and its subtree's figures under one set of
//              short names
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - The snapshot is the authority (its shapes belong to the data layer); this
//   only re-keys it. Built once per snapshot by the shell, in a few
//   milliseconds on SK02, and shared by the views through context.getIndex().
// - The selection's ids are node uuids, the same in the snapshot, the index and
//   the scene, so a selection outlives a Refresh.
// - FIGURES (own: the object alone; sub: it and everything under it):
//     meshes (fat lines left out), triangles (as the GPU draws them), meshTriangles (meshes only:
//     a fat line's 6 a segment left out), vertices, drawCalls (an estimate),
//     lineSegments, materials (unique materials), memoryBytes (geometry share +
//     texture share, so a parent's sum adds up to the scene's), nodes.
// - The data layer's own total for each node wins where it gives one, so the
//   tree, the charts and the Selection pane show one figure.
// - Objects the inspector put in the scene itself (its selection outline,
//   userData.Na__SceneInspectorOwned) are left out of the index.
//
// INTEGRATION:
// - Read by Na__SceneInspector__Shell__.js; the shell hands the result to its
//   views. Authoring only.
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

    // MODULE IMPORTS | The Data Layer's Words for a Key
    // ------------------------------------------------------------
    import { Na__SiSnap__Label } from './Na__SceneInspector__Snapshot__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Data Layer's Cost Block in the Index's Names
    // ------------------------------------------------------------
    function Na__SiIndex__Figures(cost, materialSlots, family) {
        const c = cost || {};
        return {
            meshes       : family === 'line' ? 0 : (c.meshCount || 0),                // <-- A fat line is a three.js Mesh: counted as linework, never as a mesh
            triangles    : c.triangles || 0,
            meshTriangles: Number.isFinite(c.meshTriangles) ? c.meshTriangles : (family === 'line' ? 0 : (c.triangles || 0)),   // <-- Mesh only: a fat line's 6 a segment are not counted
            vertices     : c.vertices || 0,
            drawCalls    : c.drawCallsEst || 0,
            lineSegments : c.lineSegments || 0,
            materials    : materialSlots || 0,
            memoryBytes  : (c.geometryBytesShare || 0) + (c.textureBytesShareEst || 0),
            nodes        : 1
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Plain Words for a Category Key (Storey__GroundFloor__ProposedFurniture -> Ground Floor, Proposed Furniture)
    // ------------------------------------------------------------
    function Na__SiIndex__Label(key) {
        return Na__SiSnap__Label(key);                                         // <-- The data layer's words, the same in every view
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Build
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Index from a Snapshot
    // ------------------------------------------------------------
    // objectAt(nodeIndex) returns the live Object3D (the data layer's ObjectAt),
    // used only to leave out the inspector's own objects.
    // ------------------------------------------------------------
    function Na__SiIndex__Build(snapshot, objectAt) {
        if (!snapshot || !Array.isArray(snapshot.Nodes) || snapshot.Nodes.length === 0) return null;
        const started  = performance.now();
        const records  = snapshot.Nodes;
        const nodes    = new Map();
        const order    = [];
        const byIndex  = new Array(records.length);
        const skipped  = new Set();

        records.forEach((record) => {
            const parentSkipped = record.parentIndex >= 0 && skipped.has(record.parentIndex);
            const object = objectAt ? objectAt(record.nodeIndex) : null;
            if (parentSkipped || (object && object.userData && object.userData.Na__SceneInspectorOwned)) {
                skipped.add(record.nodeIndex);
                return;
            }
            const parent = record.parentIndex >= 0 ? byIndex[record.parentIndex] : null;
            const node = {
                id          : record.uuid,
                nodeIndex   : record.nodeIndex,
                parentId    : parent ? parent.id : null,
                childIds    : [],
                depth       : record.depth,
                name        : record.name || '',
                path        : record.path || '',
                type        : record.type,
                family      : record.family,
                visible     : record.visible,
                category    : record.categoryKey || null,
                categoryLabel : record.categoryKey ? Na__SiIndex__Label(record.categoryKey) : (record.isAppObject ? 'App objects' : null),
                storey      : record.storey ? Na__SiIndex__Label(record.storey) : null,
                modelRole   : record.modelRole || null,
                isAppObject : Boolean(record.isAppObject),
                libraryAsset: record.libraryAsset || null,
                libraryAssetLabel : record.libraryAsset ? [record.libraryAsset.code, record.libraryAsset.name].filter(Boolean).join(' ') : null,
                instances   : record.instanceCount || 1,
                isConsolidated : Boolean(record.isConsolidated),
                geometryId  : record.geometryId,
                materialIds : record.materialIds || [],
                boundsMinMm : record.boundsMinMm || null,
                boundsMaxMm : record.boundsMaxMm || null,
                own         : Na__SiIndex__Figures(record.own, record.own && Number.isFinite(record.own.materialCount) ? record.own.materialCount : (record.materialIds || []).length, record.family),
                sub         : null
            };
            byIndex[record.nodeIndex] = node;
            nodes.set(node.id, node);
            order.push(node.id);
            if (parent) parent.childIds.push(node.id);
        });

        // ROLL UP | Children before parents: the pre-order list read backwards. The
        // data layer's own totals win for every figure it gives (one figure, every
        // view); the roll-up fills what it does not (object counts).
        for (let i = order.length - 1; i >= 0; i--) {
            const node = nodes.get(order[i]);
            const sub  = { ...node.own };
            node.childIds.forEach((childId) => {
                const child = nodes.get(childId);
                if (!child || !child.sub) return;
                Object.keys(sub).forEach((key) => { sub[key] += child.sub[key] || 0; });
            });
            const record = records[node.nodeIndex];
            if (record && record.total) {
                const given = Na__SiIndex__Figures(record.total, record.total.materialCount);
                ['triangles', 'vertices', 'drawCalls', 'lineSegments', 'memoryBytes'].forEach((key) => { sub[key] = given[key]; });   // <-- Meshes stay the roll-up's own sum: the data layer counts fat lines as meshes
                if (Number.isFinite(record.total.meshTriangles)) sub.meshTriangles = record.total.meshTriangles;   // <-- Else the roll-up's own sum
                if (Number.isFinite(record.total.materialCount)) sub.materials = record.total.materialCount;
            }
            node.sub = sub;
        }

        const materials = new Map();
        (snapshot.Materials || []).forEach((m) => materials.set(m.materialId, { name : m.name || '', colourHex : m.colourHex || null, type : m.type, opacity : m.opacity }));

        const root   = byIndex[0];
        const totals = snapshot.Totals || {};
        return {
            snapshot,
            rootId    : root ? root.id : null,
            order,
            nodes,
            materials,
            builtMs   : Math.round(performance.now() - started),
            totals    : {
                objects     : nodes.size,
                meshes      : root ? root.sub.meshes : 0,
                triangles   : root ? root.sub.triangles : 0,
                meshTriangles : root ? root.sub.meshTriangles : 0,
                lineSegments  : root ? root.sub.lineSegments : 0,
                vertices    : root ? root.sub.vertices : 0,
                drawCalls   : root ? root.sub.drawCalls : 0,
                materials   : totals.materialsUnique || materials.size,
                textures    : totals.texturesUnique || 0,
                memoryBytes : root ? root.sub.memoryBytes : 0
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Snapshot Index API
    // ------------------------------------------------------------
    export {
        Na__SiIndex__Build,
        Na__SiIndex__Label
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
