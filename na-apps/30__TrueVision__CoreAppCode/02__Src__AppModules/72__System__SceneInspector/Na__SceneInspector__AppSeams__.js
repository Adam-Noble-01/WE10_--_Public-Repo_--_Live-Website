// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - APP SEAMS
// =============================================================================
//
// FILE       : Na__SceneInspector__AppSeams__.js
// NAMESPACE  : Na__SiSeam
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Everything about the Scene Inspector that differs between
//              TrueVision 3D and ValeVision 3D, in one file: the app's name and
//              console prefix, the storage prefix, the scene's category and
//              role patterns, the words that differ, and every app module one
//              app has and the other lacks
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - THE TWIN RULE: every other file in 72__System__SceneInspector is the same
//   in both apps (bar its banner word and DEVELOPMENT LOG lines). ValeVision's
//   copy of THIS file gives the same exports with ValeVision's values.
// - Na__SiSeam__ResolveHit is the app's own hit resolver where it has one
//   (TrueVision: the context menu's, which knows doors, categories and fat
//   lines); null where it has none, and the inspector's own small raycaster
//   is used instead (Na__SceneInspector__SceneLink__.js).
//
// INTEGRATION:
// - Read by the shell, the selection store and the 3D link.
// - Authoring only.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.14)
// - Initial build.
// - Na__SiSeam__ENGINE_EVENT (null: one engine), Na__SiSeam__RequestRender and
//   Na__SiSeam__ViewHost for Heat in 3D; Na__SiSeam__WORDS.model.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports (TrueVision-only modules live here and nowhere else)
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | TrueVision's Hit Resolver (ValeVision has none)
    // ------------------------------------------------------------
    import { Na__ContextMenu__Picking__ResolveHit } from '../27__System__ContextMenuSystem/Na__ContextMenuSystem__Picking__HitResolver__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Design Phase in the 3D View (for the head's subtitle)
    // ------------------------------------------------------------
    import { Na__PhaseLib__GetLiveId, Na__PhaseLib__GetShortLabel, Na__PhaseLib__GetRoot, Na__PhaseLib__CHANGED_EVENT } from '../26__System__ToggleModelElements/Na__ModelGroup__PhaseLibrary__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Ask the App for a Frame (it draws on demand)
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The App's Values
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Names
    // ------------------------------------------------------------
    const Na__SiSeam__APP_NAME       = 'TrueVision 3D';
    const Na__SiSeam__FILE_PREFIX    = 'TrueVision';                            // <-- Export files: TrueVision_SceneLog_<time>.txt
    const Na__SiSeam__LOG_PREFIX     = '[TrueVision3D] Scene Inspector:';
    const Na__SiSeam__STORAGE_PREFIX = 'TrueVision3D__SceneInspector__';   // <-- The pop-out window's own keys come from Na__DevWin__*
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Scene's Naming
    // ------------------------------------------------------------
    const Na__SiSeam__CATEGORY_PATTERN = /^(?:TrueVision|Storey)__\w+/;      // <-- A category group: TrueVision__<Cat>, Storey__<Storey>__<Cat>
    const Na__SiSeam__MESH_ROLE_SUFFIX = '__MeshRoot';                       // <-- A category's meshes ...
    const Na__SiSeam__LINE_ROLE_SUFFIX = '__LineworkRoot';                   // <-- ... and its linework, a pair
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Words That Differ Between the Apps
    // ------------------------------------------------------------
    const Na__SiSeam__WORDS = {
        reader : 'reader',
        client : 'client',
        model  : 'Model'                                                       // <-- The model's own root, unnamed, when the app has no design phase
    };
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The App's Own Hit Resolver, or Null
    // ------------------------------------------------------------
    // (clientX, clientY) -> { hitObject, point, ... } | null
    // ------------------------------------------------------------
    const Na__SiSeam__ResolveHit = Na__ContextMenu__Picking__ResolveHit;
    // ------------------------------------------------------------

    // FUNCTION | The Head's Subtitle: Project Code and Design Phase ("SK02 · Scheme-01")
    // ------------------------------------------------------------
    // Empty parts drop out; a project with no design phases shows its code alone.
    // ------------------------------------------------------------
    const Na__SiSeam__PHASE_EVENT = Na__PhaseLib__CHANGED_EVENT;               // <-- Repaint the subtitle when it fires
    const Na__SiSeam__ENGINE_EVENT = null;                                     // <-- A render engine switch (window, heard with capture): TrueVision has one engine, so none. ValeVision names its own
    function Na__SiSeam__PhaseLabel() {
        try { const id = Na__PhaseLib__GetLiveId(); return id ? Na__PhaseLib__GetShortLabel(id) : ''; } catch (error) { return ''; }
    }
    function Na__SiSeam__PhaseRootUuid() {
        try { const root = Na__PhaseLib__GetRoot(Na__PhaseLib__GetLiveId()); return root ? root.uuid : null; } catch (error) { return null; }
    }
    function Na__SiSeam__ProjectLine() {
        let code = '';
        try { code = new URLSearchParams(window.location.search).get('project') || ''; } catch (error) { code = ''; }
        return [code, Na__SiSeam__PhaseLabel()].filter(Boolean).join(' · ');
    }
    // ------------------------------------------------------------


    // FUNCTION | A Model Root's Role in Its Category's Pair: { role : 'mesh' | 'line', key } or Null
    // ------------------------------------------------------------
    // TrueVision names them: <Category>__MeshRoot and <Category>__LineworkRoot,
    // siblings under the category. (ValeVision's copy reads its own marks.)
    // ------------------------------------------------------------
    function Na__SiSeam__ModelRoleOf(object) {
        const name = object && object.name;
        if (!name) return null;
        if (name.endsWith(Na__SiSeam__MESH_ROLE_SUFFIX)) return { role : 'mesh', key : name.slice(0, -Na__SiSeam__MESH_ROLE_SUFFIX.length) };
        if (name.endsWith(Na__SiSeam__LINE_ROLE_SUFFIX)) return { role : 'line', key : name.slice(0, -Na__SiSeam__LINE_ROLE_SUFFIX.length) };
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Other Root of a Model Root's Pair (its linework for its meshes, and back), or Null
    // ------------------------------------------------------------
    function Na__SiSeam__PartnerRootOf(root) {
        const own = Na__SiSeam__ModelRoleOf(root);
        if (!own || !root.parent) return null;
        const want = own.key + (own.role === 'mesh' ? Na__SiSeam__LINE_ROLE_SUFFIX : Na__SiSeam__MESH_ROLE_SUFFIX);
        return root.parent.children.find((child) => child.name === want) || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Model Root's Plain Word ("Meshes", "Linework"), or Null
    // ------------------------------------------------------------
    function Na__SiSeam__RoleWordOfName(name) {
        const text = String(name || '');
        if (text.endsWith(Na__SiSeam__MESH_ROLE_SUFFIX)) return 'Meshes';
        if (text.endsWith(Na__SiSeam__LINE_ROLE_SUFFIX)) return 'Linework';
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Ask the App to Draw One Frame (Heat in 3D, after it paints or restores)
    // ------------------------------------------------------------
    function Na__SiSeam__RequestRender() {
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | The Element That Holds the 3D View (Heat in 3D's legend card goes in it), or Null
    // ------------------------------------------------------------
    function Na__SiSeam__ViewHost() {
        const canvas = document.getElementById('renderCanvas');
        return canvas ? canvas.parentElement : null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Seams API
    // ------------------------------------------------------------
    export {
        Na__SiSeam__APP_NAME,
        Na__SiSeam__FILE_PREFIX,
        Na__SiSeam__ModelRoleOf,
        Na__SiSeam__PartnerRootOf,
        Na__SiSeam__RoleWordOfName,
        Na__SiSeam__LOG_PREFIX,
        Na__SiSeam__STORAGE_PREFIX,
        Na__SiSeam__CATEGORY_PATTERN,
        Na__SiSeam__MESH_ROLE_SUFFIX,
        Na__SiSeam__LINE_ROLE_SUFFIX,
        Na__SiSeam__WORDS,
        Na__SiSeam__ResolveHit,
        Na__SiSeam__PHASE_EVENT,
        Na__SiSeam__ENGINE_EVENT,
        Na__SiSeam__PhaseLabel,
        Na__SiSeam__PhaseRootUuid,
        Na__SiSeam__ProjectLine,
        Na__SiSeam__RequestRender,
        Na__SiSeam__ViewHost
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
