// =============================================================================
// TRUEVISION3D - PRESENTATION MODE - PROJECT DATA SCENE DATA
// =============================================================================
//
// FILE       : Na__PresentationMode__ProjectJson__SceneData.js
// NAMESPACE  : Na__PresentationMode
// MODULE     : PresentationMode - Project Data Scene Data
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Read, validate, normalise and expose saved camera scenes from
//              the per-project PresentationMode__SavedCameraScenes JSON block
// CREATED    : 21-Jun-2026
//
// DESCRIPTION:
// - Reads and validates the PresentationMode__SavedCameraScenes block from a
//   loaded TrueVision__ProjectData__.json object.
// - Provides helpers to check whether a project has valid saved scenes, sort
//   scenes by Order, get the default scene, get a scene by id, and resolve
//   thumbnail URLs against the project's R2 CDN content path.
// - Holds module-level state for the active project's scene config, the active
//   project folder + year (used for thumbnail URL resolution) and the
//   currently selected scene id.
// - Owns the split between the VIEWER's scene set and the AUTHORED one. A
//   scene flagged PresentationMode__Scene__LayoutEditorOnly is a real scene
//   with a real camera that the model viewer must never offer, so every
//   viewer-facing accessor here drops it and the authoring accessor keeps it.
// - Says whether a scene goes without the project's annotations
//   (PresentationMode__Scene__HideAnnotations): HidesAnnotations for a scene,
//   SceneHidesAnnotations for the scene on show or one by id.
// - Pure data layer - no DOM, no camera operations.
//
// INTEGRATION:
// - Called from Na__AppFlow__LoadingSequence.js after projectData is fetched.
// - Consumed by Na__PresentationMode__UI__SceneCarousel.js and the dev editor.
// - Read by ../18__System__Annotations/Na__Annotations__.js through a namespace
//   import, so an older cached copy of this file never stops the page starting.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 1.2.2 (TrueVision3D v2.190.21, from ValeVision3D v2.99.36's 1.4.2)
// - Annotations per scene, as in ValeVision 3D. Adam, 11-Dec-2026: "a toggle so you can select
//   which scenes you do and don't see the annotations and drawn objects in". A scene may carry
//   PresentationMode__Scene__HideAnnotations (true; absent means its notes and drawn volumes
//   show), unticked in its Advanced section. Added HIDE_ANNOTATIONS_KEY, HidesAnnotations and
//   SceneHidesAnnotations, which 18__System__Annotations reads.
//
// 26-Nov-2026 - Version 1.2.1 (TrueVision3D v2.189.10)
// - GetActiveProjectFolder: the folder the active config was adopted for,
//   so the carousel keeps its scene across a mid-edit re-dispatch of the
//   same project and never across a project switch.
//
// 19-Oct-2026 - Version 1.2.0 (Scene Sync, v2.174.0)
// - RegisterConfigHook: a hook runs on every config SetActiveConfig adopts,
//   the load's and each Presentation Scenes editor commit's. Scene Sync puts
//   the synced SketchUp scenes in this way; they are marked layout editor
//   only, so the viewer's own scene set is the same as without them.
//
// 28-Sep-2026 - Version 1.1.1 (per-scene lighting, v2.161.0)
// - The schema note names PresentationMode__Scene__Lighting, so a project's own
//   description of its saved scenes stays true once a scene has been relit.
//
// 19-Sep-2026 - Version 1.1.0
// - Added the PresentationMode__Scene__LayoutEditorOnly flag: a scene the
//   Layout Editor may place and the Dev menu may preview, but which never
//   appears in the viewer carousel. Absent key means false.
// - GetSortedScenes, GetDefaultScene and HasValidSavedScenes now filter those
//   scenes out, which is what makes one flag hide a scene from the strip, the
//   chevrons, the number hotkeys, the group counts and the opening view at
//   once. Added GetAllAuthoredScenes for the surfaces that want everything.
// - The block's own schema description now lives here as a constant, so the
//   note written into the project JSON is stamped from the module that owns
//   the shape rather than drifting behind it.
//
// 21-Jun-2026 - Version 1.0.0
// - Ported from ValeVision3D. Thumbnail URL resolution rewired to the
//   TrueVision R2 CDN content path (folder + year aware).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | CDN Content URL Builder + Localhost Detection
    // ------------------------------------------------------------
    import { Na__CfApi__BuildContentCdnUrl } from '../80__CloudflareIntegration/Na__CloudflareIntegration__ApiClient__.js';
    import { Na__AppUtils__IsRunningOnLocalhost } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Scene Group Ordering
    // ------------------------------------------------------------
    // Scene Order is per-group (it restarts at 1 inside every group), so the
    // playback sequence is (Group Order, then Scene Order) and can no longer be
    // derived from Scene Order alone. The groups module is a leaf - it imports
    // nothing back from here - so this dependency stays one-directional.
    // @delegate: ./Na__PresentationMode__SceneGroups__Data__.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__SceneGroups__SortScenesForPlayback
    } from './Na__PresentationMode__SceneGroups__Data__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | JSON Section and Scene Key Names
    // ------------------------------------------------------------
    const Na__PresentationMode__SECTION_KEY       = 'PresentationMode__SavedCameraScenes';            // <-- Root block key
    const Na__PresentationMode__ENABLED_KEY       = 'PresentationMode__SavedCameraScenes__Enabled';   // <-- Enabled flag key
    const Na__PresentationMode__SCENES_KEY        = 'PresentationMode__SavedCameraScenes__Scenes';    // <-- Scenes array key
    const Na__PresentationMode__DEFAULT_SCENE_KEY = 'PresentationMode__SavedCameraScenes__DefaultSceneId'; // <-- Default scene id key
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Layout-Editor-Only Scene Flag
    // ------------------------------------------------------------
    // A scene the Layout Editor may place in a viewport but the model viewer
    // must never offer. Drawing sheets need framings nobody should be flown
    // to - a head-on garage door at 90mm, a corner tight enough to read a
    // cill detail - and before this flag existed the only way to have them
    // was to let them clutter the carousel with cards that look like mistakes.
    //
    // ABSENT KEY MEANS false, exactly like the navigation mode and layer
    // timing flags, so every scene authored before this existed is a viewer
    // scene and the project JSON stays free of keys that say "default".
    // ------------------------------------------------------------
    const Na__PresentationMode__LAYOUT_ONLY_KEY   = 'PresentationMode__Scene__LayoutEditorOnly';     // <-- Per-scene viewer-hidden flag
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Per-Scene Annotations Flag
    // ------------------------------------------------------------
    // ABSENT KEY MEANS SHOWN: only an explicit true hides a project's notes and
    // drawn volumes while the scene is on show, so every scene saved before the
    // option existed shows them as it always did.
    // ------------------------------------------------------------
    const Na__PresentationMode__HIDE_ANNOTATIONS_KEY = 'PresentationMode__Scene__HideAnnotations';   // <-- Per-scene: notes and drawn volumes are not shown in this scene (absent means shown)
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Canonical Schema Description for the Saved Scenes Block
    // ------------------------------------------------------------
    // The block carries its own schema note in the project JSON, which is the
    // first thing anyone opening the file reads. Holding the wording HERE, in
    // the module that owns the schema, is what stops it describing a shape the
    // code stopped writing two features ago - the dev editor stamps this onto
    // the config on every save.
    // ------------------------------------------------------------
    const Na__PresentationMode__SCHEMA_DESCRIPTION =
        'Optional per-project saved camera scenes for Presentation Mode. Camera position and orbit target values are '
        + 'integer millimetres; rotations and FOV use the same format as Camera__DefaultPosition. Scenes are split into '
        + 'named Groups; Scene Order restarts at 1 within each group. A scene with '
        + 'PresentationMode__Scene__LayoutEditorOnly set true is available to the Layout Editor and the Dev menu but is '
        + 'hidden from the viewer carousel; the key is omitted when false. A scene may carry '
        + 'PresentationMode__Scene__Lighting, its own sun and fill light, holding only the settings that differ from the '
        + 'app\'s default lighting; the key is omitted when the scene uses the default.';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Active Project Scene Config and Selection
    // ------------------------------------------------------------
    let Na__PresentationMode__ActiveConfig        = null;   // <-- Full PresentationMode__SavedCameraScenes block
    let Na__PresentationMode__ActiveProjectFolder = null;   // <-- Project folder used to resolve thumbnail URLs
    let Na__PresentationMode__ActiveYearCode      = null;   // <-- Year code used to resolve thumbnail URLs
    let Na__PresentationMode__ActiveSceneId       = null;   // <-- Currently displayed/selected scene id
    const Na__PresentationMode__ConfigHooks       = [];     // <-- (config) => void, run on every config adopted (Scene Sync)
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Validation Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Validate a Single Scene Object Has Minimum Required Fields
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__IsValidScene(scene) {
        if (!scene || typeof scene !== 'object') return false;

        const id   = scene.PresentationMode__Scene__Id;
        const name = scene.PresentationMode__Scene__Name;
        const cam  = scene.PresentationMode__Scene__CameraPosition;

        if (!id || typeof id !== 'string')   return false;  // <-- Id must exist
        if (!name || typeof name !== 'string') return false; // <-- Name must exist
        if (!cam || typeof cam !== 'object')  return false;  // <-- Camera block must exist

        const pos = cam.Camera__DefaultPos;
        if (!pos) return false;

        const x = pos.Camera__DefaultPos__PosX;
        const y = pos.Camera__DefaultPos__PosY;
        const z = pos.Camera__DefaultPos__PosZ;

        return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z); // <-- Position values must be numeric
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Filter Raw Scenes Array to Valid Scenes Only
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__FilterValidScenes(scenes) {
        if (!Array.isArray(scenes)) return [];
        return scenes.filter(Na__PresentationMode__ProjectJson__IsValidScene); // <-- Discard any malformed entries
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Scene Authored for the Layout Editor Only?
    // ------------------------------------------------------------
    // True ONLY for an explicit true, so a legacy string, a 0 or a stray null
    // reads as "a normal viewer scene" rather than silently vanishing a card.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__IsLayoutEditorOnlyScene(scene) {
        return Boolean(scene) && scene[Na__PresentationMode__LAYOUT_ONLY_KEY] === true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Drop the Layout-Editor-Only Scenes From a List
    // ------------------------------------------------------------
    // The one place the viewer's scene set narrows. Everything the VIEWER
    // walks - the carousel strip, the chevrons, the number hotkeys, the group
    // counts, the opening scene - goes through the accessors below and so
    // through here. Everything that AUTHORS scenes - this project's Dev menu,
    // the Layout Editor's viewport picker - reads the raw config array and is
    // deliberately untouched by it.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__FilterViewerScenes(scenes) {
        if (!Array.isArray(scenes)) return [];
        return scenes.filter(scene => !Na__PresentationMode__ProjectJson__IsLayoutEditorOnlyScene(scene));
    }
    // ------------------------------------------------------------


    // FUNCTION | Does This Scene Go Without the Annotations?
    // ------------------------------------------------------------
    // True ONLY for an explicit true, so every scene saved before the option
    // existed shows its project's notes and drawn volumes as it always did.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__HidesAnnotations(scene) {
        return Boolean(scene) && scene[Na__PresentationMode__HIDE_ANNOTATIONS_KEY] === true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does the Scene on Show (or the One Named) Go Without the Annotations?
    // ------------------------------------------------------------
    // sceneId: a scene being applied now; without one, the scene on show, and
    // before any has been picked the scene the model opens on. False with no
    // scenes at all.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__SceneHidesAnnotations(sceneId) {
        const config = Na__PresentationMode__ActiveConfig;
        if (!config) return false;
        const id = sceneId || Na__PresentationMode__ActiveSceneId;
        const scene = id ? Na__PresentationMode__ProjectJson__GetSceneById(config, id) : Na__PresentationMode__ProjectJson__GetDefaultScene(config);
        return Na__PresentationMode__ProjectJson__HidesAnnotations(scene);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Scene Data Accessors
// -----------------------------------------------------------------------------

    // FUNCTION | Get Raw PresentationMode Block from Project Data
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetSavedCameraScenes(projectData) {
        if (!projectData || typeof projectData !== 'object') return null;
        return projectData[Na__PresentationMode__SECTION_KEY] || null; // <-- Return the block or null if absent
    }
    // ------------------------------------------------------------


    // FUNCTION | Check Whether projectData Contains Valid Saved Scenes
    // ------------------------------------------------------------
    // "Valid" here means valid TO THE VIEWER, because this is the gate that
    // decides whether the carousel is built at all. A project whose every
    // scene is layout-editor-only has plenty of scenes and nothing to show,
    // and must get the plain bottom-toolbar layout rather than an empty strip.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__HasValidSavedScenes(projectData) {
        const config = Na__PresentationMode__ProjectJson__GetSavedCameraScenes(projectData);
        if (!config) return false;                                           // <-- No section at all

        if (config[Na__PresentationMode__ENABLED_KEY] !== true) return false; // <-- Explicitly disabled

        const scenes = Na__PresentationMode__ProjectJson__FilterViewerScenes(
            Na__PresentationMode__ProjectJson__FilterValidScenes(config[Na__PresentationMode__SCENES_KEY])
        );
        return scenes.length > 0;                                            // <-- At least one viewer-visible scene required
    }
    // ------------------------------------------------------------


    // FUNCTION | Sort Scenes Array Into Playback Order
    // ------------------------------------------------------------
    // Groups first, then Scene Order within each group. When the project
    // defines no groups this degrades to a plain Scene Order sort, so a project
    // authored before grouping existed orders exactly as it always did.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__SortScenesByOrder(scenes, config) {
        if (!Array.isArray(scenes)) return [];
        const sceneConfig = config || Na__PresentationMode__ActiveConfig;
        return Na__PresentationMode__SceneGroups__SortScenesForPlayback(scenes, sceneConfig);
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Default Scene from the Active Config
    // ------------------------------------------------------------
    // A layout-editor-only scene is never the opening view, even when it is
    // named as the default: the project would load looking at a framing the
    // viewer has no card for and no way back to.
    function Na__PresentationMode__ProjectJson__GetDefaultScene(config) {
        if (!config) return null;

        const sorted = Na__PresentationMode__ProjectJson__SortScenesByOrder(
            Na__PresentationMode__ProjectJson__FilterViewerScenes(
                Na__PresentationMode__ProjectJson__FilterValidScenes(config[Na__PresentationMode__SCENES_KEY])
            ),
            config                                                           // <-- Explicit: may run before SetActiveConfig
        );
        if (sorted.length === 0) return null;

        const defaultId = config[Na__PresentationMode__DEFAULT_SCENE_KEY];
        if (defaultId) {
            const match = sorted.find(s => s.PresentationMode__Scene__Id === defaultId);
            if (match) return match;                                         // <-- Use configured default
        }

        return sorted[0];                                                    // <-- Fallback to first sorted scene
    }
    // ------------------------------------------------------------


    // FUNCTION | Get a Specific Scene by Id
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetSceneById(config, sceneId) {
        if (!config || !sceneId) return null;

        const scenes = Na__PresentationMode__ProjectJson__FilterValidScenes(config[Na__PresentationMode__SCENES_KEY]);
        return scenes.find(s => s.PresentationMode__Scene__Id === sceneId) || null; // <-- Return matching scene or null
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve Thumbnail URL for a Scene (TrueVision R2 CDN content path)
    // ------------------------------------------------------------
    // Thumbnail URL from JSON is a relative path like:
    //   "PresentationMode/Thumbnails/Scene_001.webp"
    // Resolved against the project's R2 CDN content directory. A cache-bust
    // query is appended so freshly re-uploaded thumbnails refresh immediately.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__ResolveThumbnailUrl(scene) {
        const rawUrl = scene && scene.PresentationMode__Scene__ThumbnailUrl;
        if (!rawUrl) return null;

        if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://') || rawUrl.startsWith('/')) {
            return rawUrl;                                                   // <-- Already absolute, pass through
        }

        const folder = Na__PresentationMode__ActiveProjectFolder;
        const year   = Na__PresentationMode__ActiveYearCode;
        if (!folder) return null;

        // SYNCED SKETCHUP THUMBNAILS | On localhost, serve from the repository portal first
        // so a SketchUp Scene Sync shows its thumbnails before any Cloudflare R2 push.
        if (Na__AppUtils__IsRunningOnLocalhost() && rawUrl.startsWith('SceneSync__SketchUpSceneData/')) {
            const localUrl = `${window.location.origin}/na-project-portal/${year || '26'}-Projects/${folder}/30__TrueVision__AppContent/${rawUrl}`;
            return `${localUrl}?t=${Date.now()}`;
        }

        const cdnUrl = Na__CfApi__BuildContentCdnUrl(folder, year, rawUrl); // <-- cdn.../<year>-Projects/<folder>/30__TrueVision__AppContent/<rawUrl>

        // Cache-bust on localhost so regenerated thumbnails show without a hard reload.
        return Na__AppUtils__IsRunningOnLocalhost() ? `${cdnUrl}?t=${Date.now()}` : cdnUrl;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State Management
// -----------------------------------------------------------------------------

    // FUNCTION | Store Active Project Scene Config (called by carousel on scenes-loaded)
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__SetActiveConfig(config, projectFolder, yearCode) {
        Na__PresentationMode__ActiveConfig        = config || null;        // <-- Persist config for this session
        Na__PresentationMode__ActiveProjectFolder = projectFolder || null; // <-- Persist folder for URL resolution
        Na__PresentationMode__ActiveYearCode      = yearCode || null;      // <-- Persist year for URL resolution
        Na__PresentationMode__ActiveSceneId       = null;                  // <-- Reset selection on new project load
        if (Na__PresentationMode__ActiveConfig) {
            Na__PresentationMode__ConfigHooks.forEach((hook) => {          // <-- Scene Sync's synced scenes, in every config adopted
                try { hook(Na__PresentationMode__ActiveConfig); }
                catch (hookError) { console.warn('[TrueVision3D] A presentation config hook failed.', hookError); }
            });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Register a Config Hook (runs on every config SetActiveConfig adopts)
    // ------------------------------------------------------------
    // The one place every scene config passes: the load, and every commit of
    // the Presentation Scenes editor. Scene Sync adds the synced SketchUp
    // scenes here, so an editor that rebuilt the scene array from its own
    // copy never loses them. A hook must leave a config it has seen the same.
    // @delegate: ../23__System__SceneSync/Na__SceneSync__Live__.js
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__RegisterConfigHook(hook) {
        if (typeof hook === 'function' && !Na__PresentationMode__ConfigHooks.includes(hook)) Na__PresentationMode__ConfigHooks.push(hook);
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Stored Active Config
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetActiveConfig() {
        return Na__PresentationMode__ActiveConfig; // <-- Return currently loaded project config block
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Project Folder the Active Config Belongs To
    // ------------------------------------------------------------
    // For the carousel, which keeps the scene it is on across a re-dispatch
    // of the same project only: SketchUp scene ids repeat across projects.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetActiveProjectFolder() {
        return Na__PresentationMode__ActiveProjectFolder;
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Currently Active Scene Id
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__SetActiveSceneId(sceneId) {
        Na__PresentationMode__ActiveSceneId = sceneId || null; // <-- Track which scene is currently showing
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Currently Active Scene Id
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetActiveSceneId() {
        return Na__PresentationMode__ActiveSceneId; // <-- Return current selection
    }
    // ------------------------------------------------------------


    // FUNCTION | Tell the Rest of the App the Scene Set Has Changed
    // ------------------------------------------------------------
    // Anything that adds, removes or renames a scene OUTSIDE the Presentation
    // Scenes editor has to say so, or the carousel keeps showing the strip it
    // built on load. That is what happened to floor plan and elevation scenes:
    // they were created correctly and filed into the right group, then stayed
    // invisible for the rest of the session because nothing re-rendered - which
    // reads as "adding a plan does not make a scene".
    //
    // skipCameraApply is always true here. The scene set changed; the viewer's
    // camera did not, and jumping it to the default scene mid-edit would throw
    // away whatever the author was framing.
    //
    // The project folder and year come from whatever SetActiveConfig was last
    // given, so a caller only has to know that something changed.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__BroadcastScenesChanged() {
        if (!Na__PresentationMode__ActiveConfig) return false;

        window.dispatchEvent(new CustomEvent('na-presentation-mode-scenes-loaded', {
            detail : {
                sceneConfig     : Na__PresentationMode__ActiveConfig,
                projectFolder   : Na__PresentationMode__ActiveProjectFolder,
                year            : Na__PresentationMode__ActiveYearCode,
                skipCameraApply : true
            }
        }));
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Sorted Viewer Scenes from Active Config
    // ------------------------------------------------------------
    // Returns every valid VIEWER scene across every enabled group, in playback
    // order - layout-editor-only scenes are already gone. Callers that want
    // only what the carousel is currently showing filter this through
    // Na__PresentationMode__SceneGroups__GetScenesInGroup.
    //
    // This is the viewer's whole scene set: the strip, the chevrons, the
    // number hotkeys and the group counts are all built from it, so one filter
    // here is what makes a hidden scene hidden everywhere rather than a flag
    // five call sites each have to remember. Authoring surfaces read the raw
    // config array instead and keep seeing everything.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetSortedScenes() {
        if (!Na__PresentationMode__ActiveConfig) return [];

        const scenes = Na__PresentationMode__ProjectJson__FilterViewerScenes(
            Na__PresentationMode__ProjectJson__FilterValidScenes(
                Na__PresentationMode__ActiveConfig[Na__PresentationMode__SCENES_KEY]
            )
        );
        return Na__PresentationMode__ProjectJson__SortScenesByOrder(scenes, Na__PresentationMode__ActiveConfig); // <-- Pre-sorted, pre-filtered
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Every Authored Scene from Active Config, Hidden Ones Included
    // ------------------------------------------------------------
    // What the AUTHORING surfaces want: the Dev menu's batch operations walk
    // this, because a scene being hidden from the carousel is no reason for it
    // to miss a thumbnail refresh or an image export.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetAllAuthoredScenes() {
        if (!Na__PresentationMode__ActiveConfig) return [];

        const scenes = Na__PresentationMode__ProjectJson__FilterValidScenes(
            Na__PresentationMode__ActiveConfig[Na__PresentationMode__SCENES_KEY]
        );
        return Na__PresentationMode__ProjectJson__SortScenesByOrder(scenes, Na__PresentationMode__ActiveConfig);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Presentation Mode Scene Data API
    // ------------------------------------------------------------
    export {
        Na__PresentationMode__ProjectJson__GetSavedCameraScenes,
        Na__PresentationMode__ProjectJson__HasValidSavedScenes,
        Na__PresentationMode__ProjectJson__FilterValidScenes,
        Na__PresentationMode__ProjectJson__SortScenesByOrder,
        Na__PresentationMode__ProjectJson__GetDefaultScene,
        Na__PresentationMode__ProjectJson__GetSceneById,
        Na__PresentationMode__ProjectJson__ResolveThumbnailUrl,
        Na__PresentationMode__ProjectJson__SetActiveConfig,
        Na__PresentationMode__ProjectJson__RegisterConfigHook,
        Na__PresentationMode__ProjectJson__GetActiveConfig,
        Na__PresentationMode__ProjectJson__GetActiveProjectFolder,
        Na__PresentationMode__ProjectJson__SetActiveSceneId,
        Na__PresentationMode__ProjectJson__GetActiveSceneId,
        Na__PresentationMode__ProjectJson__GetSortedScenes,
        Na__PresentationMode__ProjectJson__GetAllAuthoredScenes,
        Na__PresentationMode__ProjectJson__IsLayoutEditorOnlyScene,
        Na__PresentationMode__ProjectJson__BroadcastScenesChanged,
        Na__PresentationMode__ProjectJson__HidesAnnotations,
        Na__PresentationMode__ProjectJson__SceneHidesAnnotations,
        Na__PresentationMode__LAYOUT_ONLY_KEY       as Na__PresentationMode__ProjectJson__LAYOUT_ONLY_KEY,
        Na__PresentationMode__HIDE_ANNOTATIONS_KEY  as Na__PresentationMode__ProjectJson__HIDE_ANNOTATIONS_KEY,
        Na__PresentationMode__SCHEMA_DESCRIPTION    as Na__PresentationMode__ProjectJson__SCHEMA_DESCRIPTION
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
