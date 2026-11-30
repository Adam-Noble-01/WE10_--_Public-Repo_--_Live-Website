// =============================================================================
// TRUEVISION3D - SCENE SYNC - LIVE
// =============================================================================
//
// FILE       : Na__SceneSync__Live__.js
// NAMESPACE  : Na__SsLive
// MODULE     : Scene Sync - Live Records
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Put the synced SketchUp scenes into the app's live drawings and
//              scenes, list them for the panels, and Detach one in TrueVision
// CREATED    : 19-Oct-2026
//
// DESCRIPTION:
// - The loading sequence reads the manifest (Na__SceneSync__Store__) and
//   hands it to Na__SsLive__Use BEFORE it hands the drawings block and the
//   presentation scenes to the app. From then on two hooks keep the synced
//   records in place, so every module that reads a plan, an elevation or a
//   scene finds them exactly as it finds Adam's own:
//   - the drawings load hook (Na__DrawData__RegisterLoadHook) puts the
//     synced plans and elevations in the live drawings block as it is
//     adopted;
//   - the presentation config hook (RegisterConfigHook) puts the synced
//     scenes in every config the app adopts - the one loaded, and the one
//     the Presentation Scenes editor commits after every edit.
//   Both remove synced records first and skip any id a saved record already
//   has, so they can run any number of times.
// - DETACH IN TRUEVISION turns a synced scene's records into ordinary saved
//   ones, in place, same ids: every viewport bound to them keeps working and
//   the next save writes them (Na__SceneSync__DetachedCopy). From then on the
//   saved records win over anything SketchUp sends for that id.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.1.0 (v2.190.0)
// - Presentation Tour Scene Sync: ApplyToConfig now injects synced
//   presentation groups (reusing matching enabled authored groups by id or
//   name without duplication), Detach promotes the scene's synced group if
//   needed, NewContainerConfig accepts enabled = true for carousel tours, and
//   HasPresentationScenes / NeedsNavigationMode let the loading sequence open
//   the carousel and enable Fly mode for projects driven purely by Scene Sync.
//
// 19-Oct-2026 - Version 1.0.1
// - FIXED: presentation scenes did not show at load (JW02). The placeholder
//   block made for a project with synced scenes and no presentation scenes
//   (Sync__Container, switched off so the carousel ignores it) took the first
//   scene authored in the Dev menu and was saved still switched off. The
//   config hook now PROMOTES a container the moment it holds a real scene:
//   the mark goes, it is switched on, and it gets the groups, default scene
//   and schema note a block made by the Dev menu would have.
// - Na__SsLive__RepairPresentationBlock, called by the loading sequence
//   before the carousel decides: a project with synced scenes whose saved
//   block holds viewer scenes but is switched off is switched back on, in
//   memory, and the next save writes it. Nothing in TrueVision ever writes a
//   block switched off, so that state can only be this bug's.
//
// 19-Oct-2026 - Version 1.0.0
// - Initial implementation (Scene Sync, TrueVision v2.174.0).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Records (the leaf)
    // ------------------------------------------------------------
    import {
        Na__SceneSync__Build,
        Na__SceneSync__ApplyToList,
        Na__SceneSync__SetSyntheticIds,
        Na__SceneSync__IsSynced,
        Na__SceneSync__IsDetached,
        Na__SceneSync__DetachedCopy,
        Na__SceneSync__ContainerConfig
    } from './Na__SceneSync__Records__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Live Drawings Block and Presentation Config
    // ------------------------------------------------------------
    import {
        Na__DrawData__FLOOR_PLANS_KEY,
        Na__DrawData__ELEVATIONS_KEY,
        Na__DrawData__RegisterLoadHook,
        Na__DrawData__IsLoaded,
        Na__DrawData__GetBlock
    } from '../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js';
    import {
        Na__PresentationMode__ProjectJson__RegisterConfigHook,
        Na__PresentationMode__ProjectJson__GetActiveConfig,
        Na__PresentationMode__ProjectJson__SCHEMA_DESCRIPTION
    } from '../21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js';
    import { Na__PresentationMode__SceneGroups__GetDefaultGroups } from '../21__System__PresentationMode/Na__PresentationMode__SceneGroups__Data__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Keys and the Change Event
    // ------------------------------------------------------------
    const Na__SsLive__CHANGED_EVENT = 'na-scenesync-changed';                    // <-- detail: { reason }
    const Na__SsLive__SCENES_KEY    = 'PresentationMode__SavedCameraScenes__Scenes';
    const Na__SsLive__BLOCK_KEY     = 'PresentationMode__SavedCameraScenes';
    const Na__SsLive__ENABLED_KEY   = 'PresentationMode__SavedCameraScenes__Enabled';
    const Na__SsLive__GROUPS_KEY    = 'PresentationMode__SavedCameraScenes__Groups';
    const Na__SsLive__DEFAULT_KEY   = 'PresentationMode__SavedCameraScenes__DefaultSceneId';
    const Na__SsLive__DESC_KEY      = 'PresentationMode__SavedCameraScenes__Description';
    const Na__SsLive__CONTAINER_KEY = 'Sync__Container';
    const Na__SsLive__PLAN_ID       = 'FloorPlan__Id';
    const Na__SsLive__ELEVATION_ID  = 'Elevation__Id';
    const Na__SsLive__SCENE_ID      = 'PresentationMode__Scene__Id';
    // ------------------------------------------------------------

    // MODULE VARIABLES | What This Load Built
    // ------------------------------------------------------------
    let Na__SsLive__Built = { plans : [], elevations : [], scenes : [], groups : [], entries : [] };
    let Na__SsLive__Info  = { exportedIso : null, url : null };
    let Na__SsLive__Hooked = false;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Putting the Records in Place
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Announce a Change (on a microtask, never inside the caller)
    // ------------------------------------------------------------
    function Na__SsLive__Dispatch(reason) {
        queueMicrotask(() => window.dispatchEvent(new CustomEvent(Na__SsLive__CHANGED_EVENT, { detail : { reason : reason } })));
    }
    // ------------------------------------------------------------


    // FUNCTION | Synced Plans and Elevations Into a Drawings Block
    // ------------------------------------------------------------
    function Na__SsLive__ApplyToBlock(block) {
        if (!block || typeof block !== 'object') return;
        Na__SceneSync__ApplyToList(block[Na__DrawData__FLOOR_PLANS_KEY], Na__SsLive__Built.plans, Na__SsLive__PLAN_ID);
        Na__SceneSync__ApplyToList(block[Na__DrawData__ELEVATIONS_KEY], Na__SsLive__Built.elevations, Na__SsLive__ELEVATION_ID);
    }
    // ------------------------------------------------------------


    // FUNCTION | Synced Scenes And Synced Presentation Groups Into a Presentation Config
    // ------------------------------------------------------------
    function Na__SsLive__ApplyToConfig(config) {
        if (!config || typeof config !== 'object') return;
        Na__SsLive__PromoteContainer(config);                                    // <-- A placeholder that now holds an authored scene is an ordinary, enabled block
        if (!Array.isArray(config[Na__SsLive__SCENES_KEY])) {
            if (!Na__SsLive__Built.scenes.length) return;                        // <-- Nothing to add: a block without scenes stays as it came
            config[Na__SsLive__SCENES_KEY] = [];
        }

        // SYNCED PRESENTATION GROUPS | Reuse an enabled authored group with the same id or name;
        // otherwise append the synced group (marked Sync__Source 'sketchup' so StripDoc drops it on save).
        const syncedGroups = Array.isArray(Na__SsLive__Built.groups) ? Na__SsLive__Built.groups : [];
        const groupRemap   = {};
        if (syncedGroups.length) {
            if (!Array.isArray(config[Na__SsLive__GROUPS_KEY])) config[Na__SsLive__GROUPS_KEY] = [];
            const groups = config[Na__SsLive__GROUPS_KEY];
            for (let i = groups.length - 1; i >= 0; i--) {
                if (Na__SceneSync__IsSynced(groups[i])) groups.splice(i, 1);
            }
            syncedGroups.forEach((sg) => {
                const sgId   = sg.PresentationMode__Group__Id;
                const sgName = String(sg.PresentationMode__Group__Name || '').trim().toLowerCase();
                const match  = groups.find((g) => g && g.PresentationMode__Group__Enabled !== false
                    && (g.PresentationMode__Group__Id === sgId || String(g.PresentationMode__Group__Name || '').trim().toLowerCase() === sgName));
                if (match) {
                    groupRemap[sgId] = match.PresentationMode__Group__Id;
                } else {
                    groups.push(Object.assign({}, sg));
                }
            });
        }

        const mappedScenes = Object.keys(groupRemap).length
            ? Na__SsLive__Built.scenes.map((scene) => {
                const mapped = groupRemap[scene.PresentationMode__Scene__GroupId];
                return mapped ? Object.assign({}, scene, { PresentationMode__Scene__GroupId : mapped }) : scene;
            })
            : Na__SsLive__Built.scenes;

        Na__SceneSync__ApplyToList(config[Na__SsLive__SCENES_KEY], mappedScenes, Na__SsLive__SCENE_ID);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Authored Viewer Scenes in a List (not synced, not layout editor only)
    // ------------------------------------------------------------
    function Na__SsLive__ViewerScenes(list) {
        return (Array.isArray(list) ? list : []).filter((scene) => scene && typeof scene === 'object' && !Na__SceneSync__IsSynced(scene)
            && typeof scene.PresentationMode__Scene__Id === 'string' && scene.PresentationMode__Scene__LayoutEditorOnly !== true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Promote a Placeholder Block Once It Holds an Authored Scene (in place)
    // ------------------------------------------------------------
    // What the Dev menu's own first scene would have made (BuildDefaultConfig):
    // switched on, the default groups when it has none, a default scene and the
    // schema note. Returns true when it promoted.
    // ------------------------------------------------------------
    function Na__SsLive__PromoteContainer(config) {
        if (!config || config[Na__SsLive__CONTAINER_KEY] !== true) return false;
        const authored = (Array.isArray(config[Na__SsLive__SCENES_KEY]) ? config[Na__SsLive__SCENES_KEY] : []).filter((scene) => scene && !Na__SceneSync__IsSynced(scene));
        if (!authored.length) return false;
        delete config[Na__SsLive__CONTAINER_KEY];
        config[Na__SsLive__ENABLED_KEY] = true;
        if (!Array.isArray(config[Na__SsLive__GROUPS_KEY]) || !config[Na__SsLive__GROUPS_KEY].length) config[Na__SsLive__GROUPS_KEY] = Na__PresentationMode__SceneGroups__GetDefaultGroups();
        if (!config[Na__SsLive__DEFAULT_KEY]) config[Na__SsLive__DEFAULT_KEY] = authored[0].PresentationMode__Scene__Id || null;
        if (typeof config[Na__SsLive__DESC_KEY] !== 'string') config[Na__SsLive__DESC_KEY] = Na__PresentationMode__ProjectJson__SCHEMA_DESCRIPTION;
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Switch Back On a Block a Placeholder Left Switched Off (the loading sequence calls it)
    // ------------------------------------------------------------
    // Only on a project with synced scenes (where the placeholder could have
    // been made), and only a block that holds authored viewer scenes and is
    // switched off: nothing in TrueVision writes a block switched off, so that
    // state is the 1.0.0 bug's. In place, on the project data the app loaded,
    // so the carousel shows now and the next save of any key writes it right.
    // Returns true when it repaired.
    // ------------------------------------------------------------
    function Na__SsLive__RepairPresentationBlock(projectData) {
        if (!Na__SsLive__Built.scenes.length) return false;
        const block = projectData && typeof projectData === 'object' ? projectData[Na__SsLive__BLOCK_KEY] : null;
        if (!block || typeof block !== 'object' || block[Na__SsLive__ENABLED_KEY] === true) return false;
        if (!Na__SsLive__ViewerScenes(block[Na__SsLive__SCENES_KEY]).length) return false;
        block[Na__SsLive__ENABLED_KEY] = true;
        delete block[Na__SsLive__CONTAINER_KEY];
        console.warn('[TrueVision3D SceneSync] The presentation scenes were saved switched off by Scene Sync 1.0.0 and are switched back on. The next save keeps them on.');
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hook In Once
    // ------------------------------------------------------------
    function Na__SsLive__Hook() {
        if (Na__SsLive__Hooked) return;
        Na__SsLive__Hooked = true;
        Na__DrawData__RegisterLoadHook(Na__SsLive__ApplyToBlock);
        Na__PresentationMode__ProjectJson__RegisterConfigHook(Na__SsLive__ApplyToConfig);
    }
    // ------------------------------------------------------------


    // FUNCTION | Use a Manifest (from Na__SsStore__Load; null for none)
    // ------------------------------------------------------------
    // options: Na__SceneSync__Build's (the orbit's limits, the default
    // exclusion tokens). info: { exportedIso, url }, for the panels. Called by
    // the loading sequence before the drawings and scenes go out; called
    // later, it puts the records into what is already loaded as well.
    // ------------------------------------------------------------
    function Na__SsLive__Use(manifest, options, info) {
        Na__SsLive__Hook();
        Na__SsLive__Built = Na__SceneSync__Build(manifest, options);
        Na__SsLive__Info  = Object.assign({ exportedIso : manifest ? manifest.exportedIso : null, url : null }, info || {});
        Na__SceneSync__SetSyntheticIds(Na__SsLive__Built.entries.map((entry) => entry.id));
        if (Na__DrawData__IsLoaded()) Na__SsLive__ApplyToBlock(Na__DrawData__GetBlock());
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        if (config) Na__SsLive__ApplyToConfig(config);
        Na__SsLive__Dispatch('used');
        return Na__SsLive__Built.entries.length;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does This Load Have Synced Scenes?
    // ------------------------------------------------------------
    function Na__SsLive__HasScenes() { return Na__SsLive__Built.scenes.length > 0; }
    // ------------------------------------------------------------


    // FUNCTION | Does This Load Have Viewer-Visible Synced Presentation Tour Scenes?
    // ------------------------------------------------------------
    function Na__SsLive__HasPresentationScenes() {
        return Na__SsLive__Built.scenes.some((scene) => scene && scene.PresentationMode__Scene__LayoutEditorOnly !== true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Does Any Synced Presentation Scene Require a Navigation Mode (e.g. 'fly')?
    // ------------------------------------------------------------
    function Na__SsLive__NeedsNavigationMode(mode) {
        return Na__SsLive__Built.scenes.some((scene) => scene && scene.PresentationMode__Scene__LayoutEditorOnly !== true
            && scene.PresentationMode__Scene__NavigationMode === mode);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Presentation Block to Hold the Synced Scenes (a project that has none)
    // ------------------------------------------------------------
    function Na__SsLive__NewContainerConfig(enabled) { return Na__SceneSync__ContainerConfig(enabled === true); }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Reading, for the Panels
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Live Record of an Id in a List (null when none)
    // ------------------------------------------------------------
    function Na__SsLive__Find(list, idKey, id) {
        return Array.isArray(list) ? (list.find((record) => record && record[idKey] === id) || null) : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Live Scene Record of an Id (synced or detached), or null
    // ------------------------------------------------------------
    function Na__SsLive__SceneRecord(id) {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        return config ? Na__SsLive__Find(config[Na__SsLive__SCENES_KEY], Na__SsLive__SCENE_ID, id) : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Every Synced Scene, With Where It Stands Now
    // ------------------------------------------------------------
    // Each entry from the manifest plus detachedHere: a saved record of that
    // id exists, so TrueVision owns it now and SketchUp's copy is ignored.
    // ------------------------------------------------------------
    function Na__SsLive__Entries() {
        return Na__SsLive__Built.entries.map((entry) => {
            const scene = Na__SsLive__SceneRecord(entry.id);
            return Object.assign({}, entry, { detachedHere : Boolean(scene) && !Na__SceneSync__IsSynced(scene) });
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | One Entry by Id (null when this load has none)
    // ------------------------------------------------------------
    function Na__SsLive__Entry(id) {
        return Na__SsLive__Entries().find((entry) => entry.id === id) || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | When SketchUp Last Synced, and From Where It Was Read
    // ------------------------------------------------------------
    function Na__SsLive__GetInfo() { return Object.assign({}, Na__SsLive__Info); }
    // ------------------------------------------------------------


    // FUNCTION | Is This Scene Id a Synced Scene That SketchUp Still Owns?
    // ------------------------------------------------------------
    function Na__SsLive__IsLiveSynced(sceneId) {
        const scene = sceneId ? Na__SsLive__SceneRecord(sceneId) : null;
        return Na__SceneSync__IsSynced(scene);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Detach in TrueVision
// -----------------------------------------------------------------------------

    // FUNCTION | Make a Synced Scene TrueVision's Own (the caller saves)
    // ------------------------------------------------------------
    // Its drawing record (when it has one) and its scene are replaced in the
    // live arrays by saved copies with the same ids. Returns { ok, name,
    // message }. Nothing is written here: the Layout Editor's own save writes
    // the records with everything else, and until then they are ordinary
    // unsaved edits.
    // ------------------------------------------------------------
    function Na__SsLive__Detach(id) {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        const scenes = config ? config[Na__SsLive__SCENES_KEY] : null;
        const scene  = Na__SsLive__Find(scenes, Na__SsLive__SCENE_ID, id);
        if (!scene || !Na__SceneSync__IsSynced(scene)) {
            return { ok : false, name : null, message : Na__SceneSync__IsDetached(scene) ? 'Already detached.' : 'This scene is not synced from SketchUp.' };
        }
        const whenIso = new Date().toISOString();
        const swap = (list, idKey) => {
            if (!Array.isArray(list)) return;
            const index = list.findIndex((record) => record && record[idKey] === id && Na__SceneSync__IsSynced(record));
            if (index >= 0) list[index] = Na__SceneSync__DetachedCopy(list[index], whenIso);
        };
        if (Na__DrawData__IsLoaded()) {
            const block = Na__DrawData__GetBlock();
            swap(block[Na__DrawData__FLOOR_PLANS_KEY], Na__SsLive__PLAN_ID);
            swap(block[Na__DrawData__ELEVATIONS_KEY], Na__SsLive__ELEVATION_ID);
        }
        swap(scenes, Na__SsLive__SCENE_ID);
        // If this scene belonged to a synced presentation group, promote that group so a save keeps it.
        const groups = Array.isArray(config[Na__SsLive__GROUPS_KEY]) ? config[Na__SsLive__GROUPS_KEY] : null;
        if (groups && scene.PresentationMode__Scene__GroupId) {
            const gIdx = groups.findIndex((g) => g && g.PresentationMode__Group__Id === scene.PresentationMode__Scene__GroupId && Na__SceneSync__IsSynced(g));
            if (gIdx >= 0) groups[gIdx] = Na__SceneSync__DetachedCopy(groups[gIdx], whenIso);
        }
        Na__SceneSync__SetSyntheticIds(Na__SsLive__Built.entries.map((entry) => entry.id).filter((entryId) => entryId !== id));
        Na__SsLive__Dispatch('detached');
        return { ok : true, name : scene.PresentationMode__Scene__Name || id, message : '' };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Initialisation and Exports
// -----------------------------------------------------------------------------

    Na__SsLive__Hook();                                                          // <-- At import: the hooks are in place before any project data arrives

    // MODULE EXPORTS | Scene Sync Live API
    // ------------------------------------------------------------
    export {
        Na__SsLive__CHANGED_EVENT,
        Na__SsLive__Use,
        Na__SsLive__HasScenes,
        Na__SsLive__HasPresentationScenes,
        Na__SsLive__NeedsNavigationMode,
        Na__SsLive__NewContainerConfig,
        Na__SsLive__ApplyToBlock,
        Na__SsLive__ApplyToConfig,
        Na__SsLive__PromoteContainer,
        Na__SsLive__RepairPresentationBlock,
        Na__SsLive__Entries,
        Na__SsLive__Entry,
        Na__SsLive__GetInfo,
        Na__SsLive__IsLiveSynced,
        Na__SsLive__SceneRecord,
        Na__SsLive__Detach
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
