// =============================================================================
// TRUEVISION3D - APP FLOW - LOADING SEQUENCE
// =============================================================================
//
// FILE       : Na__AppFlow__LoadingSequence.js
// NAMESPACE  : Na__AppFlow
// MODULE     : LoadingSequence
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Main scene loading sequence, render loop, and resize handler
// CREATED    : 24-Feb-2026
//
// DESCRIPTION:
// - Initialises scene lighting and the render pipeline composer.
// - Resolves model URLs from the URL query parameter or config defaults.
// - Loads the OrbitHelperCube GLB and sets the orbit target from its centre.
// - Re-applies any saved camera / orbit target values from project.json.
// - Loads all scene models via the multi-model loader.
// - Runs the PBR materials second-pass if the materials system is enabled.
// - Initialises door animations and walk-mode collision meshes.
// - Starts the RAF render loop (including walk mode, door proximity, fog updates).
// - Attaches the window resize handler.
//
// Context Object (Na__AppFlow__StartLoadingSequence argument):
// - scene, camera, renderer, controls, modelRoot, fogPass, lineResolution
// - updateNavigation  : orbit controls update function from nav bundle
// - pipelineRef       : { current: null } mutable ref - module writes pipeline state here
// - configs           : lightingConfig, groundPlane, profileLines, models,
//                       modelUrls, materialsSystem, doorAnimation,
//                       orbitHelperCubeDebugVisible, perSceneLighting
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 1.7.7 (v2.190.23)
// - Live collaboration: the R2 client is told which keys R2 owns (Na__DevSavedKeys,
//   Na__CfApi__SetR2OwnedKeys) before the merge base is registered, so a save that
//   finds one of them missing on R2 leaves it reset rather than putting this
//   window's copy back. Registering the base also notes what each key was (the
//   seen copies every later save is checked against: CfApi 1.7.0). On localhost the
//   seen copies are then set from R2's own copy, read for the overlay
//   (Na__CfApi__NoteSeenFromR2): the file's value of a key R2 lacks is not R2's.
//
// 14-Dec-2026 - Version 1.7.6 (v2.190.21)
// - Annotations (18__System__Annotations, ported from ValeVision 3D v2.99.35): the project's
//   Annotations__SceneData is dispatched after the plants' and people's, with or without a key,
//   and is on Na__DevSavedKeys, so localhost lays the R2 copy over the local one. Not on
//   Na__DevKeysAbsentAtDefault: there is no Remove All, a save always writes the whole key.
//
// 01-Dec-2026 - Version 1.7.5 (v2.190.11)
// - Fixtures (cupboard doors and drawers that open on a press only): the
//   fixtures category groups go to the door system with the door groups
//   (Na__DoorAnimation__CollectFixtureCategories), which now starts for
//   fixtures alone; when a stage arrives after the first look, and when the
//   model is whole, Na__DoorAnimation__RefreshFixtures registers the fixtures
//   that have come in, leaving every door and cupboard as it was.
//
// 01-Dec-2026 - Version 1.7.4 (v2.190.10)
// - The section cut overlay with the comparison on draws both models' fills,
//   each on its own side of the line: the 3D view's own as before, and the
//   other phase's (Na__SectionCut__RenderCompanionOverlay), which the engine
//   now cuts in tandem with it.
//
// 30-Nov-2026 - Version 1.7.3 (v2.190.6)
// - Na__ReinitializeModelBoundSystems starts the door hints
//   (Na__DoorHints__Initialize: the tip on a door, the light-up, the first
//   prompt) beside the door animation. Once; a rebind needs nothing more.
//
// 29-Nov-2026 - Version 1.7.2 (v2.189.14)
// - Satin chrome: Na__ApplyLibraryMaterials calls
//   Na__MaterialsSystem__ApplyMetalEnvironmentOverrides beside the mirror and
//   glass overrides when Scene__Environment__MetalEnabled is true, for the
//   names Scene__Environment__MetalMaterialPattern matches (^MAT617__).
//
// 17-Nov-2026 - Version 1.7.1 (v2.188.0)
// - Water surfaces reflect the scene environment: Na__ApplyLibraryMaterials
//   calls Na__MaterialsSystem__ApplyWaterEnvironmentOverrides beside the
//   mirror and glass overrides.
//
// 15-Nov-2026 - Version 1.7.0 (v2.186.0)
// - THE MODEL LOADS IN STAGES (Na__ModelLoader__StartStagedLoad): the building,
//   then fixtures, furniture and interior decor, several files at once. A
//   reader sees the model as soon as the building is in and the rest arrives
//   around them, with a small status in the corner; na-app-scene-ready is that
//   first look, and the new na-app-model-complete is the whole model. An
//   author still waits for the whole model (the Layout Editor, baking and
//   publishing key their pictures by a fingerprint of every category), unless
//   the config says otherwise. The design phase library is told the model is
//   live only when it is whole, as before.
// - Each category takes the materials library as it is built, off-scene, so
//   nothing reaches the screen in the loader's plain materials. After the
//   first look a category arriving refreshes only what holds a list of the
//   scene's objects; the storey, toggle and door systems were bound at the
//   first look to every category group, which exist, empty, from the start.
// - Leaving the 3D view for a sheet or a drawing while the model is still
//   arriving holds the Design Phase overlay up until it is whole.
// - THE EXISTING AND PROPOSED COMPARISON. The effect chain is handed to
//   Na__RenderEffect__SplitCompare__ while a comparison is on, every render
//   request is noted there, and the section cut overlay is confined to the 3D
//   view's own side of the line. Na__UiFeature__PhaseCompare__ is initialised
//   beside the design phase library.
// - The AO performance monitor is not fed while a model is loading or a
//   comparison is on: neither says anything about the device.
// - The Design Phase menu is handed a way to shut every door before a phase
//   leaves the 3D view for the cache.
//
// 15-Nov-2026 - Version 1.6.0 (v2.185.0)
// - VEGETATION AND ENTOURAGE, ported from ValeVision 3D v2.98.6. Every project
//   tells the two doors its Vegetation__SceneData and Entourage__SceneData (null
//   with none) once the drawings and section cuts are out, so each door decides
//   whether anything loads. Both keys join Na__DevSavedKeys (on localhost they
//   come from R2, as the drawings do) and Na__DevKeysAbsentAtDefault (Remove All
//   deletes the key on R2, and the local copy's older planting must not return).
//
// 14-Nov-2026 - Version 1.5.3 (v2.184.3)
// - THE DRAWING REGISTER AND SECTION CUTS join Na__DevSavedKeys: on localhost
//   they are laid over the local copy from R2 like the drawings, so a copy
//   older than R2 (the other PC saved last) is neither shown nor saved back.
//   The build's and the sync's keep-lists hold them too.
// - A RESET HOLDS (Na__DevKeysAbsentAtDefault). The Dev Tools keys a reset
//   deletes on R2 are dropped from the loaded data when the R2 copy lacks
//   them, so an older local value no longer comes back on localhost or rides
//   out to R2 with the next save of any key.
//
// 13-Nov-2026 - Version 1.5.2 (v2.184.1)
// - The resize handler follows the 3D view's own box (Na__ViewportSize__Watch), not the window, and sizes
//   the renderer without an inline style: the canvas runs from the underside of the top bar to the bottom
//   of the window, where it used to run the bar's height off the bottom. It runs once as it is attached,
//   which replaces the model gate's own catch-up call.
//
// 12-Nov-2026 - Version 1.5.1 (v2.184.0)
// - PROJECT LIGHTING, ported from ValeVision 3D v2.98.0. The project's own
//   lighting (SceneLighting__ProjectOverrides) is read as soon as the save
//   merge base is registered, before any scene, drawing or navigation mode
//   is announced; on localhost the key joins Na__DevSavedKeys, so a saved
//   lighting is laid over the local copy from R2 like every Dev-menu key.
//   The lighting setup is handed the app config's Scene__ProjectLighting.
//
// 19-Oct-2026 - Version 1.5.0 (v2.183.0)
// - THE MODEL GATE (Na__AppFlow__ModelGate__). The model files and the sky
//   dome wait at it, just after the drawings go out. It is open unless a
//   reader was sent straight to a document (Na__LayoutEditor__Share__Open__
//   arms it), and then they load when the reader goes to the 3D Model tab.
// - The sky dome (Scene__Environment) is loaded beside the model files rather
//   than before the project data: the materials pass is its only reader, and
//   it was 1.5 MB in front of every drawing. Nothing between the two places
//   used it.
// - The project data is asked for at once, beside the data library, instead
//   of after it and the sky dome; it is awaited where it always was.
//
// 19-Oct-2026 - Version 1.4.1 (v2.175.1)
// - FIXED: a project whose presentation block Scene Sync's placeholder had
//   left switched off showed no carousel at load (JW02). Before the carousel
//   decides, Na__SsLive__RepairPresentationBlock switches such a block back on.
//
// 19-Oct-2026 - Version 1.4.0 (Scene Sync, v2.174.0)
// - The SketchUp scenes TrueVision Sync keeps in step are read as soon as the
//   project data is in (Na__SsStore__Load, alongside the orbit helper) and
//   waited for, at most Na__SceneSync__WaitMs, just before the scenes and the
//   drawings go out: Na__SsLive__Use builds them into read-only plans,
//   elevations and scenes, which the drawings load hook and the presentation
//   config hook put in place as each is adopted.
// - A project whose only scenes are for the Layout Editor (synced, or authored
//   as layout editor only) has its scene config adopted quietly: the Layout
//   Editor can bind its viewports to them, and the carousel, which has
//   nothing to show, is never told. Before this such a project adopted no
//   config at all, and its layout editor only scenes could not be placed.
//
// 28-Sep-2026 - Version 1.3.1 (per-scene lighting, v2.161.0)
// - configs.perSceneLighting (the app config's Scene__PerSceneLighting block)
//   is handed to the lighting setup, which hands both lights to
//   Na__Scene__PerSceneLighting__. Ported from ValeVision3D v2.71.0.
//
// 13-Sep-2026 - Version 1.3.0
// - The design phase library is initialised before any project data, handed
//   the model groups with the phase about to load, and told when that phase
//   is in (also after a failed load, so nothing waits on it). The preferred
//   group rule moved into the library unchanged.
// - The materials pass is now a helper, Na__ApplyLibraryMaterials, shared with
//   the Design Phase menu and the library: a phase looks the same however it
//   was loaded.
//
// 16-Jun-2026 - Version 1.2.0
// - Wired camera-follow billboard system (SiteVegetation2D 2D vegetation).
// - Imports Na__CameraFollow__Initialize/Update; collects mesh+linework roots from
//   ALL loaded categories; initialises inside Na__ReinitializeModelBoundSystems
//   (rebind-aware across model-group switches) and updates per-frame in the render loop.
//
// 28-Feb-2026 - Version 1.1.0
// - Added model-group switch rebind pipeline via Na__ReinitializeModelBoundSystems.
// - Group switching now refreshes model toggles, storey controls, door bindings,
//   and walk-mode collision meshes against newly loaded scene objects.
// - Added preferred model group selection (latest non-existing group) for startup.
//
// 24-Feb-2026 - Version 1.0.0
// - Extracted from index.html inline script block (lines 604-849).
// - Na__UiFeature__UpdateStatus and Na__UiFeature__ShowScene moved to private
//   module functions; both now use document.getElementById directly.
// - Na__AppFlow__StartLoadingSequence refactored to accept a context object
//   instead of closing over index.html scope variables.
// - Na__RenderPipeline__State written back to context.pipelineRef.current
//   so the ImageExportControls lazy getter in index.html can read it.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js GLTF Loader
    // ------------------------------------------------------------
    import { Na__ViewportSize__Watch } from './Na__AppCore__ViewportSize__.js';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Pipeline
    // ------------------------------------------------------------
    import { Na__RenderPipeline__SetupComposer } from '../05__RenderPipeline/Na__RenderPipeline__PostProcessing__Setup.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Model Loader
    // ------------------------------------------------------------
    import {
        Na__ModelLoader__StartStagedLoad,
        Na__ModelLoader__SeparateOrbitCubeUrl,
        Na__ModelLoader__LoadOrbitHelperCube
    } from '../15__ModelLoader/Na__ModelLoader__MultiModel.js';
    import { Na__LoadPlan__ResolveSettings } from '../15__ModelLoader/Na__ModelLoader__LoadPlan__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Existing and Proposed Comparison, and the Model Stream Status
    // ------------------------------------------------------------
    // @delegate: ../05__RenderPipeline/Na__RenderEffect__SplitCompare__.js
    // @delegate: ../26__System__ToggleModelElements/Na__UiFeature__PhaseCompare__.js
    // @delegate: ./Na__AppFlow__ModelStreamStatus__.js
    import {
        Na__SplitCompare__SIDE_BEFORE,
        Na__SplitCompare__SIDE_AFTER,
        Na__SplitCompare__IsActive,
        Na__SplitCompare__GetLiveSide,
        Na__SplitCompare__NoteRenderRequest,
        Na__SplitCompare__Draw,
        Na__SplitCompare__ScissorSide
    } from '../05__RenderPipeline/Na__RenderEffect__SplitCompare__.js';
    import { Na__PhaseCompare__Initialize } from '../26__System__ToggleModelElements/Na__UiFeature__PhaseCompare__.js';
    import {
        Na__ModelGroupTransitionOverlay__Show,
        Na__ModelGroupTransitionOverlay__Hide
    } from '../26__System__ToggleModelElements/Na__UiFeature__ModelGroupTransitionOverlay__.js';
    import {
        Na__StreamStatus__Show,
        Na__StreamStatus__Hide
    } from './Na__AppFlow__ModelStreamStatus__.js';
    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Scene Lighting
    // ------------------------------------------------------------
    import {
        Na__Scene__SetupDefaultSceneLighting,
        Na__Scene__ApplyEnvironmentMap
    } from '../06__Scene__LightingEffects/Na__Scene__DefaultSceneLighting.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Project's Own Lighting (read with the merge base, before any scene)
    // @delegate: ../06__Scene__LightingEffects/Na__Scene__ProjectLighting__.js
    // ------------------------------------------------------------
    import { Na__ProjLight__LoadFromRecord } from '../06__Scene__LightingEffects/Na__Scene__ProjectLighting__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Fog Effect
    // ------------------------------------------------------------
    import {
        Na__Scene__SetFogOrbitReference,
        Na__Scene__UpdateFogPassUniforms
    } from '../07__Scene__EnvironmentEffects/Na__Scene__DefaultFogEffect.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Math Utils
    // ------------------------------------------------------------
    import { Na__Math__ConvertMmToUnits, Na__Math__ConvertUnitsToMm } from '../04__MathUtils/Na__Math__Units.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Camera Controls
    // ------------------------------------------------------------
    import { Na__UiFeature__ApplyCameraConfig } from '../11__CameraUtils/Na__UiFeature__CameraPosition__Controls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Navigation Toolbar Support (Modes State + Reset View Capture)
    // ------------------------------------------------------------
    import { Na__NavigationModes__SetEnabledModes } from '../10__NavigationAndCameras/Na__NavigationModes__State.js';
    import { Na__CameraStartState__CaptureStartState } from '../10__NavigationAndCameras/Na__Camera__ProjectStartState.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Presentation Mode Scene Data (Saved Camera Scenes)
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__ProjectJson__GetSavedCameraScenes,
        Na__PresentationMode__ProjectJson__HasValidSavedScenes,
        Na__PresentationMode__ProjectJson__FilterValidScenes,
        Na__PresentationMode__ProjectJson__SetActiveConfig
    } from '../21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Scene Sync (SketchUp scenes kept in step by TrueVision Sync)
    // ------------------------------------------------------------
    // @delegate: ../23__System__SceneSync/Na__SceneSync__Store__.js
    // @delegate: ../23__System__SceneSync/Na__SceneSync__Live__.js
    // ------------------------------------------------------------
    import { Na__SsStore__Load, Na__SsStore__Settle, Na__SsStore__GetUrl } from '../23__System__SceneSync/Na__SceneSync__Store__.js';
    import {
        Na__SsLive__Use,
        Na__SsLive__HasScenes,
        Na__SsLive__HasPresentationScenes,
        Na__SsLive__NeedsNavigationMode,
        Na__SsLive__NewContainerConfig,
        Na__SsLive__RepairPresentationBlock
    } from '../23__System__SceneSync/Na__SceneSync__Live__.js';
    import { Na__PlCfg__GetDefaultExclusionTokens } from '../50__System__ProjectedLinework/Na__ProjectedLinework__ConfigAccess__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Cloudflare R2 API Client (source-of-truth project data)
    // ------------------------------------------------------------
    import {
        Na__CfApi__IsConfigured,
        Na__CfApi__ReadProjectData,
        Na__CfApi__SetLoadedProjectData,
        Na__CfApi__SetR2OwnedKeys,
        Na__CfApi__NoteSeenFromR2
    } from '../80__CloudflareIntegration/Na__CloudflareIntegration__ApiClient__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | DataLib Loader (Single Source of Truth)
    // ------------------------------------------------------------
    import { Na__DataLib__LoadAll, Na__DataLib__GetMaterials } from './AppCore__DataLib__Loader.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Model Gate (the model files wait here while a reader reads a document)
    // ------------------------------------------------------------
    // @delegate: ./Na__AppFlow__ModelGate__.js
    // ------------------------------------------------------------
    import { Na__ModelGate__Pass } from './Na__AppFlow__ModelGate__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Materials System
    // ------------------------------------------------------------
    import { Na__MaterialsSystem__BuildLookup } from '../20__System__MaterialsSystem/Na__MaterialsSystem__LibraryLoader.js';
    import {
        Na__MaterialsSystem__ApplyMaterials,
        Na__MaterialsSystem__ApplyMirrorEnvironmentOverrides,
        Na__MaterialsSystem__ApplyGlassEnvironmentOverrides,
        Na__MaterialsSystem__ApplyMetalEnvironmentOverrides,
        Na__MaterialsSystem__ApplyWaterEnvironmentOverrides
    } from '../20__System__MaterialsSystem/Na__MaterialsSystem__MaterialSwap.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Model Toggle Controls
    // ------------------------------------------------------------
    import { Na__UiFeature__InitializeModelToggleControls } from '../26__System__ToggleModelElements/Na__UiFeature__ModelToggle__Controls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Storey View Controls
    // ------------------------------------------------------------
    import { Na__UiFeature__InitializeStoreyViewControls } from '../26__System__ToggleModelElements/Na__UiFeature__StoreyView__Controls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Storey Isolate Controls
    // ------------------------------------------------------------
    import { Na__UiFeature__InitializeStoreyIsolateControls } from '../26__System__ToggleModelElements/Na__UiFeature__StoreyIsolate__Controls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Context Menu System
    // ------------------------------------------------------------
    import { Na__ContextMenu__ResetForModelChange } from '../27__System__ContextMenuSystem/Na__ContextMenuSystem__SystemLogic__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Section Cut Engine and 2D Drawing Modes
    // ------------------------------------------------------------
    // A 2D drawing - a floor plan or an elevation - owns the view outright
    // while it is displayed. The render loop asks the DRAWING VIEW BROKER for
    // a camera each frame and, when it answers, draws flat instead of running
    // the composer. Asking the broker rather than each controller in turn is
    // what keeps the loop from growing a branch per drawing type.
    // @delegate: ../40__System__DrawingViewCore/
    // @delegate: ../41__System__SectionCutEngine/Na__SectionCut__Engine__.js
    // @delegate: ../42__System__FloorPlanViews/Na__FloorPlan__ModeController__.js
    // @delegate: ../45__System__ElevationViews/Na__Elevation__ModeController__.js
    // ------------------------------------------------------------
    import {
        Na__SectionCut__RenderOverlay,
        Na__SectionCut__RenderCompanionOverlay,
        Na__SectionCut__HandleResize,
        Na__SectionCut__SetModelRoot
    } from '../41__System__SectionCutEngine/Na__SectionCut__Engine__.js';
    import {
        Na__DrawView__GetCamera,
        Na__DrawView__IsActive,
        Na__DrawView__CHANGED_EVENT
    } from '../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js';
    import { Na__DrawMarkup__SyncFrame } from '../40__System__DrawingViewCore/Na__DrawView__MarkupMount__.js';
    import {
        Na__DrawProfile__Initialise,
        Na__DrawProfile__RenderOverlay,
        Na__DrawProfile__HandleResize,
        Na__DrawProfile__InvalidateSceneCache
    } from '../40__System__DrawingViewCore/Na__DrawView__ProfileLines__.js';
    import {
        Na__FloorPlanMode__HandleResize
    } from '../42__System__FloorPlanViews/Na__FloorPlan__ModeController__.js';
    import {
        Na__ElevationMode__HandleResize
    } from '../45__System__ElevationViews/Na__Elevation__ModeController__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | A Drawing's Depth Fog Layer
    // ------------------------------------------------------------
    // The one effect besides the silhouette edge that a flat drawing takes, and
    // for the same reason it goes OUTSIDE the composer: there is no composer in
    // the drawing branch to put it in. Sizes itself to whatever it is drawn
    // into, so it has no resize to be forwarded.
    // @delegate: ../49__System__ElevationDepthFog/Na__ElevationDepthFog__RenderLayer__.js
    // ------------------------------------------------------------
    import { Na__ElevFog__RenderOverlay } from '../49__System__ElevationDepthFog/Na__ElevationDepthFog__RenderLayer__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Door Animation System
    // ------------------------------------------------------------
    import {
        Na__DoorAnimation__Initialize,
        Na__DoorAnimation__RebindModelGroups,
        Na__DoorAnimation__RefreshFixtures,
        Na__DoorAnimation__CollectFixtureCategories,
        Na__DoorAnimation__Update,
        Na__DoorAnimation__HasActiveAnimations,
        Na__DoorAnim__DoorRegistry,
        Na__DoorAnim__ApplyPanelTransform
    } from '../25__System__3dObject__InteractionSystem/3dObjectIInteraction__Animation__ClickToOpenDoors__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Door Hints (the tip on a door, the light-up, the first prompt)
    // @delegate: ../25__System__3dObject__InteractionSystem/Na__DoorInteraction__Hints__.js
    // ------------------------------------------------------------
    import { Na__DoorHints__Initialize } from '../25__System__3dObject__InteractionSystem/Na__DoorInteraction__Hints__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Camera Follow Billboard System
    // ------------------------------------------------------------
    import {
        Na__CameraFollow__Initialize,
        Na__CameraFollow__Update
    } from '../25__System__3dObject__InteractionSystem/3dObjectInteraction__Animation__CameraFollowBillboards__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Walk Mode System
    // ------------------------------------------------------------
    import {
        Na__WalkMode__IsActive,
        Na__WalkMode__Update,
        Na__WalkMode__SetCollisionMeshes,
        Na__WalkMode__GetCapsulePosition,
        Na__WalkMode__SetFovOverride
    } from '../10__NavigationAndCameras/Na__Navmode__WalkMode__SystemLogic.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Fly Mode System
    // ------------------------------------------------------------
    import {
        Na__FlyMode__IsActive,
        Na__FlyMode__Update,
        Na__FlyMode__GetCameraPosition,
        Na__FlyMode__SetFovOverride
    } from '../10__NavigationAndCameras/Na__Navmode__FlyMode__SystemLogic.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Door Proximity System
    // ------------------------------------------------------------
    import { Na__DoorProximity__Update } from '../25__System__3dObject__InteractionSystem/3dObjectInteraction__Animation__WalkMode__ProximityToOpenDoors__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Project Loader Utilities
    // ------------------------------------------------------------
    import {
        Na__AppUtils__IsRunningOnLocalhost,
        Na__AppUtils__GetProjectCodeFromUrl,
        Na__AppUtils__GetProjectFolderFromUrl,
        Na__AppUtils__GetYearFromUrl,
        Na__AppUtils__FetchTrueVisionProjectData,
        Na__AppUtils__HasModelGroups,
        Na__AppUtils__ExtractModelGroup,
        Na__AppUtils__FetchProjectJson,
        Na__AppUtils__ExtractModelUrls
    } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Model Group Selector UI
    // ------------------------------------------------------------
    import {
        Na__UiFeature__InitializeModelGroupSelector
    } from '../26__System__ToggleModelElements/Na__UiFeature__ModelGroupSelector.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Design Phase Library (every model group, the live one, the rest off-scene)
    // ------------------------------------------------------------
    import {
        Na__PhaseLib__CHANGED_EVENT,
        Na__PhaseLib__Initialize,
        Na__PhaseLib__ResolvePreferredIndex,
        Na__PhaseLib__SetGroups,
        Na__PhaseLib__SetLive,
        Na__PhaseLib__GetLiveId,
        Na__PhaseLib__NoteLoadReport
    } from '../26__System__ToggleModelElements/Na__ModelGroup__PhaseLibrary__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Loop Invalidation
    // ------------------------------------------------------------
    import {
        NA__REQUEST_RENDER_EVENT,
        NA__REQUEST_ACTIVE_RENDER_EVENT,
        NA__STOP_ACTIVE_RENDER_EVENT,
        Na__RenderLoop__IsPaused
    } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Interactive Overlays (authoring aids drawn in the live 3D frame and nowhere else)
    // ------------------------------------------------------------
    // @delegate: ../05__RenderPipeline/Na__RenderLoop__InteractiveOverlays__.js
    // ------------------------------------------------------------
    import {
        Na__InteractiveOverlays__BeginFrame,
        Na__InteractiveOverlays__EndFrame
    } from '../05__RenderPipeline/Na__RenderLoop__InteractiveOverlays__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Progressive Refinement (Idle-Time Supersampling)
    // @delegate: ../05__RenderPipeline/Na__RenderEffect__ProgressiveRefine__.js
    // ------------------------------------------------------------
    import {
        Na__ProgressiveRefine__Create,
        Na__ProgressiveRefine__SetActive,
        Na__Refine__FRAME_REFINE,
        Na__Refine__FRAME_PRESENT
    } from '../05__RenderPipeline/Na__RenderEffect__ProgressiveRefine__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Distance Culling
    // ------------------------------------------------------------
    import {
        Na__DistanceCulling__Initialize,
        Na__DistanceCulling__RegisterModelGroups,
        Na__DistanceCulling__Update,
        Na__DistanceCulling__SetCullDistanceMm
    } from '../05__RenderPipeline/Na__RenderEffect__DistanceCulling__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Dev-Menu-Saved Project Data Keys (R2 overlay on localhost)
    // ------------------------------------------------------------
    // The localhost loader overlays ONLY these keys from the live R2 copy onto
    // the full base project data, so dev edits persist while model-defining
    // keys always come from the complete base file. Keep in sync with
    // TRUEVISION_DEV_OWNED_KEYS in ProjectVision__BuildScript__.py and
    // DEV_OWNED_PROJECT_DATA_KEYS in CloudflareR2__ModelSync__Main__.py: a key
    // missing from either is wiped from R2 by the next build and sync.
    const Na__DevSavedKeys = [
        'PresentationMode__SavedCameraScenes',   // <-- Saved camera scenes (Presentation Mode)
        'LayoutEditor__DrawingsData',            // <-- Floor plans, elevations, sheets and their markup (v2.21.0)
        'Navmode__EnabledModes',                 // <-- Walk / Fly enable flags
        'Navmode__OrbitMaxDistanceMm',           // <-- Per-project orbit zoom cap
        'RenderEffect__AssetCullDistanceMm',     // <-- Per-project furniture / decor cull distance
        'Navmode__FovOverrides',                 // <-- Per-project Orbit/Walk/Fly default FOV overrides
        'Camera__DefaultPosition',               // <-- Saved camera position / rotation / FOV
        'OrbitHelperCube__Position',             // <-- Saved orbit target
        'SceneLighting__ProjectOverrides',       // <-- The project's own lighting, Dev Tools > Project Lighting (v2.184.0)
        'LayoutEditor__DrawingRegister',         // <-- The drawing register: numbering and revisions, saved with the drawings (v2.184.3)
        'CrossSection__SceneData',               // <-- Section cuts by scene, saved with the drawings (v2.184.3)
        'Vegetation__SceneData',                 // <-- Linework plants: their paths, strokes, palettes and line rules (v2.185.0)
        'Entourage__SceneData',                  // <-- Camera-facing people and their line rules (v2.185.0)
        'Annotations__SceneData'                 // <-- Notes pinned to the model and drawn volumes, Save Annotations (v2.190.21)
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Dev-Menu Keys That Are Absent at Their Default (a reset deletes them)
    // ------------------------------------------------------------
    // A Dev Tools reset takes these keys out of the R2 copy
    // (Na__CfApi__DeleteProjectKeys) rather than writing a default. So on
    // localhost an R2 copy without one means the default, and the local copy's
    // older value is dropped: shown, it would also go back to R2 with the next
    // save of any key, since every save writes the whole loaded document. Keep
    // in sync with DEV_OWNED_KEYS_ABSENT_AT_DEFAULT in
    // CloudflareR2__ModelSync__Main__.py.
    const Na__DevKeysAbsentAtDefault = [
        'Navmode__OrbitMaxDistanceMm',           // <-- Orbit Max Zoom Radius, Reset
        'RenderEffect__AssetCullDistanceMm',     // <-- Asset Cull Distance, Reset
        'Navmode__FovOverrides',                 // <-- Default View FOVs, Reset
        'SceneLighting__ProjectOverrides',       // <-- Project Lighting, back to the app default
        'Vegetation__SceneData',                 // <-- Remove All Vegetation (v2.185.0)
        'Entourage__SceneData'                   // <-- Remove All Entourage (v2.185.0)
    ];
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Private UI Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Refine the Installable App Name from Project Data
    // ------------------------------------------------------------
    // The PWA manifest is built at boot from the project folder in the URL,
    // long before this data arrives, so "RB05__WestFarm" already reads as
    // "West Farm". Where the project data carries a better name, this hands it
    // over and the manifest is rebuilt, which browsers pick up on their next
    // installability evaluation. Entirely best-effort: the PWA modules are
    // optional and the app must boot identically without them.
    // @delegate: ../62__Feature__AppInstallability/
    // ------------------------------------------------------------
    function Na__AppFlow__RefinePwaProjectName(projectData) {
        try {
            const contextModule  = window.TrueVision__Pwa__ProjectContext;    // <-- PWA project context
            const manifestModule = window.TrueVision__Pwa__Manifest;          // <-- PWA manifest builder
            if (!contextModule || !manifestModule) return;                    // <-- PWA modules not loaded

            const projectName    = projectData && projectData.projectName;    // <-- e.g. "WestFarm"
            if (!projectName) return;                                         // <-- Nothing better to offer

            if (contextModule.setProjectDataName(projectName)) {
                manifestModule.refresh();                                     // <-- Name changed, rebuild the manifest
            }
        } catch (error) {
            console.warn('[TrueVision3D] PWA project name refinement skipped:', error);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Update Status Display
    // ------------------------------------------------------------
    function Na__UiFeature__UpdateStatus(message, isError = false) {
        const statusText      = document.getElementById('statusText');       // <-- Debug status element
        const loadingIndicator = document.getElementById('loadingIndicator'); // <-- Loading overlay text

        if (statusText) statusText.textContent = message;
        if (!loadingIndicator) return;
        loadingIndicator.textContent = message;

        if (isError) {
            loadingIndicator.style.color = '#d32f2f';                        // <-- Error color
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show Scene When Ready
    // ------------------------------------------------------------
    function Na__UiFeature__ShowScene() {
        const statusText       = document.getElementById('statusText');      // <-- Debug status element
        const loadingOverlay   = document.getElementById('loadingOverlay');  // <-- Loading overlay container
        const canvas           = document.getElementById('renderCanvas');    // <-- Render canvas
        const loadingIndicator = document.getElementById('loadingIndicator'); // <-- Loading overlay text

        if (statusText) statusText.textContent = 'Complete - TrueVision3D Ready';

        if (loadingOverlay) {
            loadingOverlay.classList.add('hidden');
            setTimeout(() => {
                loadingOverlay.style.display = 'none';
            }, 500);
        }

        if (canvas) {
            canvas.classList.remove('canvas-hidden');
            canvas.classList.add('canvas-visible');
        }

        if (loadingIndicator) {
            loadingIndicator.style.display = 'none';
        }

        window.dispatchEvent(new CustomEvent('na-app-scene-ready'));         // <-- Model is loaded and visible; post-load UI may appear
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Main Loading Sequence
// -----------------------------------------------------------------------------

    // FUNCTION | Main Loading Sequence
    // ------------------------------------------------------------
    async function Na__AppFlow__StartLoadingSequence(context) {

        // THE PROJECT, READ OFF THE ADDRESS, AND ITS DATA ASKED FOR AT ONCE
        // ---------------------------------------------------------------
        // The project data is what the drawings, the scenes and the model list
        // all come out of, so it is requested before anything else is waited
        // on: beside the data library rather than after it. It is still
        // AWAITED where it always was, below, so nothing reads it any sooner;
        // the catch only stops a failure being reported as unhandled before
        // that await takes it.
        // ---------------------------------------------------------------
        const projectCode   = Na__AppUtils__GetProjectCodeFromUrl();
        const projectFolder = Na__AppUtils__GetProjectFolderFromUrl();
        const yearCode      = Na__AppUtils__GetYearFromUrl();
        const Na__ProjectData__Request = (projectCode && projectFolder)
            ? Na__AppUtils__FetchTrueVisionProjectData(projectFolder, yearCode)    // <-- CDN (prod) or local file (dev)
            : null;
        if (Na__ProjectData__Request) Na__ProjectData__Request.catch(() => {});
        // ---------------------------------------------------------------

        // LOAD DATALIB INDEX FILES (must complete before any system reads DataLib data)
        // ---------------------------------------------------------------
        await Na__DataLib__LoadAll();                                         // <-- Parallel fetch of all 4 DataLib files from GitHub
        // ---------------------------------------------------------------

        // DESTRUCTURE CONTEXT | Scene Instances
        // ---------------------------------------------------------------
        const {
            scene      : Na__Scene__Main,
            camera     : Na__Camera__Main,
            renderer   : Na__Renderer__Main,
            controls   : Na__Controls__Orbit,
            modelRoot  : Na__ModelGroup__Root,
            fogPass    : Na__SceneEffect__FogPass,
            lineResolution   : Na__LineResolution__Screen,
            updateNavigation : Na__Navmode__UpdateNavigation,
            pipelineRef,
            configs
        } = context;
        // ---------------------------------------------------------------

        // DESTRUCTURE CONTEXT | Config Values
        // ---------------------------------------------------------------
        const {
            lightingConfig              : Na__Config__LightingConfig,
            sceneEnvironment            : Na__Config__SceneEnvironment,
            groundPlane                 : Na__Config__GroundPlane,
            profileLines                : Na__Config__ProfileLines,
            models                      : Na__Config__Models,
            modelUrls                   : Na__ModelDefaults__ModelUrls,
            materialsSystem             : Na__Config__MaterialsSystem,
            doorAnimation               : Na__Config__DoorAnimation,
            cameraFollow                : Na__Config__CameraFollow,
            orbitHelperCubeDebugVisible : Na__OrbitHelperCube__Debug__Visible,
            storeyVisibility            : Na__Config__StoreyVisibility,
            ambientOcclusion            : Na__Config__AmbientOcclusion,
            progressiveRefine           : Na__Config__ProgressiveRefine,
            distanceCulling             : Na__Config__DistanceCulling,
            perSceneLighting            : Na__Config__PerSceneLighting,
            projectLighting             : Na__Config__ProjectLighting
        } = configs;
        // ---------------------------------------------------------------

        Na__DistanceCulling__Initialize(Na__Config__DistanceCulling);    // <-- Configure furniture/decor distance culling (mm -> units)

        Na__UiFeature__UpdateStatus('Creating scene...');
        Na__Scene__SetupDefaultSceneLighting(
            Na__Scene__Main,
            Na__Config__LightingConfig,
            Na__Config__GroundPlane,
            Na__Config__PerSceneLighting || null,                            // <-- Per-scene lighting switch, flight blend and slider ranges
            Na__Config__ProjectLighting  || null                             // <-- Project lighting switch (v2.184.0)
        );
        // THE SKY DOME IS THE MODEL'S, so it loads with the model files, behind
        // the model gate (below). Its only reader is the materials pass, which
        // runs after them; here it held 1.5 MB in front of every drawing.
        let Na__Scene__EnvironmentTexture = null;

        const Na__RenderPipeline__State = Na__RenderPipeline__SetupComposer(Na__Renderer__Main, Na__Scene__Main, Na__Camera__Main, Na__Config__ProfileLines, Na__SceneEffect__FogPass, Na__Config__AmbientOcclusion, Na__Controls__Orbit.target);
        const Na__RenderComposer__Main  = Na__RenderPipeline__State.composer;
        pipelineRef.current = Na__RenderPipeline__State;                     // <-- Write back to index.html ref for ImageExport

        // 2D DRAWING PROFILE LINES | The same silhouette edges, for the flat views.
        // Handed the pipeline state so it can borrow the 3D effect's two buffers
        // rather than allocate a second pair that could never be in use at the
        // same time; it falls back to its own when profile lines are disabled.
        Na__DrawProfile__Initialise(
            Na__Renderer__Main,
            Na__Scene__Main,
            Na__Config__ProfileLines,
            Na__RenderPipeline__State
        );
        const Na__AoPerformanceMonitorStartupDelayMs = (Na__Config__AmbientOcclusion && Number.isFinite(Na__Config__AmbientOcclusion.RenderEffect__AmbientOcclusion__PerformanceMonitorStartupDelayMs))
            ? Na__Config__AmbientOcclusion.RenderEffect__AmbientOcclusion__PerformanceMonitorStartupDelayMs
            : 3000;
        let Na__RenderLoop__CanMonitorAoPerformance = false;                 // <-- Prevent startup spikes from disabling AO too early

        // AO MONITOR | Not fed while a model is loading or a comparison is on
        // ---------------------------------------------------------------
        // The monitor switches ambient occlusion off for the session when
        // frames run slow. A file being parsed between two frames, and a
        // comparison drawing the scene twice, are both slow frames that say
        // nothing about the device - and the model is now on screen while its
        // heavier tiers and the comparison's other phase load.
        // ---------------------------------------------------------------
        let   Na__ModelLoad__LiveInFlight   = false;                         // <-- The 3D view's own model is loading
        const Na__ModelLoad__PhasesInFlight = new Set();                     // <-- Design phases loading off-scene, by id
        let   Na__ModelLoad__QuietUntil     = 0;                             // <-- performance.now() before which the frames after a load are not counted
        const Na__ModelLoad__StartQuiet = () => {
            Na__ModelLoad__QuietUntil = performance.now() + Math.max(0, Na__AoPerformanceMonitorStartupDelayMs);
        };
        window.addEventListener(Na__PhaseLib__CHANGED_EVENT, (event) => {
            const detail = (event && event.detail) || {};
            if (detail.kind === 'loading' && detail.groupId) {
                Na__ModelLoad__PhasesInFlight.add(detail.groupId);
            } else if ((detail.kind === 'ready' || detail.kind === 'failed' || detail.kind === 'evicted') && Na__ModelLoad__PhasesInFlight.delete(detail.groupId)) {
                Na__ModelLoad__StartQuiet();
            } else if (detail.kind === 'live-loading') {
                Na__ModelLoad__LiveInFlight = true;                          // <-- The Design Phase menu is fetching a phase into the 3D view
            } else if (detail.kind === 'live') {
                Na__ModelLoad__LiveInFlight = false;
                Na__ModelLoad__StartQuiet();
            } else if (detail.kind === 'groups') {
                Na__ModelLoad__PhasesInFlight.clear();
            }
        });
        const Na__RenderLoop__AoMonitorIsFair = () => !Na__ModelLoad__LiveInFlight
            && Na__ModelLoad__PhasesInFlight.size === 0
            && performance.now() >= Na__ModelLoad__QuietUntil
            && !Na__SplitCompare__IsActive();
        // ---------------------------------------------------------------

        let modelUrls = [...Na__ModelDefaults__ModelUrls];                   // <-- Start with config defaults
        let Na__Saved__ProjectCameraConfig = null;                           // <-- Hoisted for post-OrbitCube re-apply
        let Na__Saved__ProjectOrbitTarget  = null;                           // <-- Hoisted for post-OrbitCube re-apply
        let Na__ProjectData__AllModelGroups = null;                          // <-- Store all model groups for group selector UI
        let Na__ProjectData__Full = null;                                    // <-- Full project data (nav modes + presentation scenes)
        let Na__AppFlow__R2CopyAtLoad = null;                                // <-- localhost: R2's own copy as read for the overlay (the seen copies)

        // HELPER FUNCTION | Pick Latest Concept Group (prefer non-existing, newest at end)
        // ------------------------------------------------------------
        // The rule itself moved into the design phase library on 13-Sep-2026,
        // word for word, because the Layout Editor's Project Default has to be
        // this same answer and two copies of a rule drift apart.
        // ------------------------------------------------------------
        const Na__ResolvePreferredModelGroupIndex = (modelGroups) => Na__PhaseLib__ResolvePreferredIndex(modelGroups);
        // ------------------------------------------------------------

        // HELPER FUNCTION | Resolve Door Category Name Tokens from AppConfig
        // ------------------------------------------------------------
        const Na__ResolveDoorCategoryNameTokens = (doorAnimationConfig) => {
            const defaultTokens = ['ProposedDoors'];                         // <-- Backward-compatible fallback
            const configuredTokens = doorAnimationConfig && doorAnimationConfig['3dObject__Interaction__DoorAnimation__CategoryNameTokens'];
            if (!Array.isArray(configuredTokens)) return defaultTokens;

            const normalizedTokens = configuredTokens
                .filter((token) => typeof token === 'string')
                .map((token) => token.trim())
                .filter((token) => token.length > 0);

            return normalizedTokens.length > 0 ? normalizedTokens : defaultTokens;
        };
        // ------------------------------------------------------------

        const Na__DoorAnimation__CategoryNameTokens = Na__ResolveDoorCategoryNameTokens(Na__Config__DoorAnimation);

        // HELPER FUNCTION | Collect Door Mesh/Linework Roots from Loaded Groups
        // ------------------------------------------------------------
        const Na__CollectDoorModelGroups = (loadedModelGroups) => {
            const doorMeshGroups = [];
            const doorLineworkGroups = [];

            if (!loadedModelGroups || typeof loadedModelGroups.forEach !== 'function') {
                return { doorMeshGroups, doorLineworkGroups };
            }

            loadedModelGroups.forEach((categoryGroup, categoryKey) => {
                const hasDoorCategoryToken = Na__DoorAnimation__CategoryNameTokens.some((token) => categoryKey.includes(token));
                if (!hasDoorCategoryToken) return;

                const children = categoryGroup.children || [];
                let taggedMesh = null;
                let taggedLinework = null;

                for (const child of children) {
                    const modelType = child.userData && child.userData.Na__ModelType;
                    if (modelType === 'mesh') taggedMesh = child;
                    if (modelType === 'linework') taggedLinework = child;
                }

                if (taggedMesh)     doorMeshGroups.push(taggedMesh);
                if (taggedLinework) doorLineworkGroups.push(taggedLinework);
                if (!taggedMesh && !taggedLinework) {
                    console.warn(`[DoorAnimation] Category "${categoryKey}" matched door token but has no tagged mesh/linework children — skipping.`);
                }
            });

            return { doorMeshGroups, doorLineworkGroups };
        };
        // ------------------------------------------------------------

        // HELPER FUNCTION | Collect Mesh/Linework Roots from ALL Loaded Categories
        // ------------------------------------------------------------
        // Camera-follow billboards are identified by their baked glTF extras flag,
        // not by category, so every loaded category is scanned. The billboard
        // module filters out non-billboard nodes during its own traverse.
        const Na__CollectCameraFollowModelGroups = (loadedModelGroups) => {
            const meshRoots     = [];
            const lineworkRoots = [];

            if (!loadedModelGroups || typeof loadedModelGroups.forEach !== 'function') {
                return { meshRoots, lineworkRoots };
            }

            loadedModelGroups.forEach((categoryGroup) => {
                const children = categoryGroup.children || [];
                for (const child of children) {
                    const modelType = child.userData && child.userData.Na__ModelType;
                    if (modelType === 'mesh')     meshRoots.push(child);
                    if (modelType === 'linework') lineworkRoots.push(child);
                }
            });

            return { meshRoots, lineworkRoots };
        };
        // ------------------------------------------------------------


        // HELPER FUNCTION | Reinitialize Model-Bound Runtime Systems
        // ------------------------------------------------------------
        const Na__ReinitializeModelBoundSystems = (loadedModelGroups) => {
            Na__ContextMenu__ResetForModelChange();                          // <-- Old isolation/hidden set refers to replaced groups
            Na__UiFeature__InitializeModelToggleControls(loadedModelGroups);
            Na__UiFeature__InitializeStoreyViewControls(Na__ModelGroup__Root, Na__Config__StoreyVisibility || {});
            Na__UiFeature__InitializeStoreyIsolateControls();

            if (Na__Config__DoorAnimation['3dObject__Interaction__DoorAnimation__Enabled'] !== false) {
                const { doorMeshGroups, doorLineworkGroups } = Na__CollectDoorModelGroups(loadedModelGroups);
                const fixtureCategories = Na__DoorAnimation__CollectFixtureCategories(loadedModelGroups, Na__Config__DoorAnimation);   // <-- v1.7.5: the groups, filled by a later tier on a reader's load
                if (doorMeshGroups.length > 0 || doorLineworkGroups.length > 0 || fixtureCategories.length > 0) {
                    const rebound = Na__DoorAnimation__RebindModelGroups(doorMeshGroups, doorLineworkGroups, fixtureCategories);
                    if (!rebound) {
                        Na__DoorAnimation__Initialize(
                            Na__Scene__Main,
                            Na__Camera__Main,
                            Na__Renderer__Main.domElement,
                            doorMeshGroups,
                            doorLineworkGroups,
                            Na__Config__DoorAnimation,
                            fixtureCategories                                    // <-- Cupboard doors and drawers: open on a press only
                        );
                    }
                    Na__DoorHints__Initialize(Na__Camera__Main, Na__Renderer__Main.domElement, Na__Config__DoorAnimation); // <-- Once; later calls do nothing
                    console.log(`[TrueVision3D] Door animation ready (${doorMeshGroups.length} mesh, ${doorLineworkGroups.length} linework, ${fixtureCategories.length} fixtures categories)`);
                } else {
                    console.log('[TrueVision3D] Door animation enabled but no door model groups found');
                }
            }

            if (!Na__Config__CameraFollow || Na__Config__CameraFollow['3dObject__Interaction__CameraFollow__Enabled'] !== false) {
                const { meshRoots, lineworkRoots } = Na__CollectCameraFollowModelGroups(loadedModelGroups);
                const billboardCount = Na__CameraFollow__Initialize(meshRoots, lineworkRoots, Na__Config__CameraFollow || {}, Na__Camera__Main);
                console.log(`[TrueVision3D] Camera-follow billboards ready (${billboardCount} registered)`);
            }

            Na__WalkMode__SetCollisionMeshes(Na__ModelGroup__Root);
            Na__DistanceCulling__RegisterModelGroups(loadedModelGroups); // <-- (Re)build furniture/decor cull registry on load + group switch
            Na__SectionCut__SetModelRoot(Na__ModelGroup__Root);          // <-- Fresh materials need the clip planes re-applied, then caps rebuilt
            if (Na__RenderPipeline__State && typeof Na__RenderPipeline__State.invalidateProfileLinesCache === 'function') {
                Na__RenderPipeline__State.invalidateProfileLinesCache();     // <-- Scene graph changed, rebuild cached profile-line inputs
            }
            Na__DrawProfile__InvalidateSceneCache();                        // <-- The 2D views keep their own list of the same objects
            window.dispatchEvent(new CustomEvent(NA__REQUEST_RENDER_EVENT)); // <-- Redraw after runtime rebinds or visibility changes
        };
        // ------------------------------------------------------------

        // HELPER FUNCTION | Apply the Materials Library to Freshly Loaded Groups
        // ------------------------------------------------------------
        // The PBR second pass with the mirror and glass environment overrides,
        // lifted out of the startup load unchanged. The Design Phase menu and the
        // design phase library run it too, so a phase looks the same however it
        // came to be loaded. Before 13-Sep-2026 a phase switched to from the menu
        // kept the loader's plain materials.
        // ------------------------------------------------------------
        const Na__ApplyLibraryMaterials = async (loadedModelGroups) => {
            if (!Na__Config__MaterialsSystem.MaterialsSystem__Config__Enabled || !loadedModelGroups) return;
            const Na__MaterialsLibraryData = Na__DataLib__GetMaterials();  // <-- Cached; no network fetch here
            if (!Na__MaterialsLibraryData) return;
            const Na__MaterialsLookupMap = Na__MaterialsSystem__BuildLookup(Na__MaterialsLibraryData);
            if (Na__MaterialsLookupMap.size === 0) return;

            for (const [, group] of loadedModelGroups) {
                await Na__MaterialsSystem__ApplyMaterials(group, Na__MaterialsLookupMap, Na__Config__MaterialsSystem);

                if (Na__Scene__EnvironmentTexture && Na__Config__SceneEnvironment && Na__Config__SceneEnvironment.Scene__Environment__MirrorOnly === true) {
                    Na__MaterialsSystem__ApplyMirrorEnvironmentOverrides(group, Na__Scene__EnvironmentTexture, {
                        targetMaterialName : Na__Config__SceneEnvironment.Scene__Environment__MirrorMaterialName,
                        envMapIntensity    : Na__Config__SceneEnvironment.Scene__Environment__MirrorEnvMapIntensity,
                        brightnessBoost    : Na__Config__SceneEnvironment.Scene__Environment__MirrorBrightnessBoost,
                        roughnessOverride  : Na__Config__SceneEnvironment.Scene__Environment__MirrorRoughnessOverride
                    });

                    if (Na__Config__SceneEnvironment.Scene__Environment__GlassEnabled === true) {
                        Na__MaterialsSystem__ApplyGlassEnvironmentOverrides(group, Na__Scene__EnvironmentTexture, {
                            targetMaterialName : Na__Config__SceneEnvironment.Scene__Environment__GlassMaterialName,
                            envMapIntensity    : Na__Config__SceneEnvironment.Scene__Environment__GlassEnvMapIntensity,
                            brightnessMultiplier: Na__Config__SceneEnvironment.Scene__Environment__GlassBrightnessMultiplier
                        });
                    }

                    if (Na__Config__SceneEnvironment.Scene__Environment__MetalEnabled === true) {
                        Na__MaterialsSystem__ApplyMetalEnvironmentOverrides(group, Na__Scene__EnvironmentTexture, {
                            materialPattern : Na__Config__SceneEnvironment.Scene__Environment__MetalMaterialPattern,
                            lookupMap       : Na__MaterialsLookupMap
                        });                                                 // <-- Satin chrome's soft sheen (v2.189.14)
                    }

                    Na__MaterialsSystem__ApplyWaterEnvironmentOverrides(group, Na__Scene__EnvironmentTexture);  // <-- Water reflects the sky (v2.188.0)
                }
            }
        };
        // ------------------------------------------------------------

        // DESIGN PHASE LIBRARY | Registered Before Any Project Data Arrives
        // ------------------------------------------------------------
        // Every other design phase loads through the same loader, configs and
        // materials pass as the model this sequence loads below.
        // @delegate: ../26__System__ToggleModelElements/Na__ModelGroup__PhaseLibrary__.js
        // ------------------------------------------------------------
        Na__PhaseLib__Initialize({
            modelRoot      : Na__ModelGroup__Root,
            modelsConfig   : Na__Config__Models,
            lineResolution : Na__LineResolution__Screen,
            afterLoad      : Na__ApplyLibraryMaterials
        });
        // ------------------------------------------------------------

        // STAGED LOAD SETTINGS | The tiers, the first look, the comparison's background load
        // ------------------------------------------------------------
        // @delegate: ../15__ModelLoader/Na__ModelLoader__LoadPlan__.js
        const Na__LoadSettings = Na__LoadPlan__ResolveSettings(Na__Config__Models);
        // ------------------------------------------------------------

        // HELPER FUNCTION | Rebuild What Holds a List of the Scene's Objects
        // ------------------------------------------------------------
        // The composer's profile line pass and the 2D drawings' own each keep
        // a list of the scene's meshes and fat lines. Anything that joins or
        // leaves the scene - a category arriving, the comparison's other phase -
        // has them rebuilt, or its lines draw as solid quads in the normals.
        // ------------------------------------------------------------
        const Na__InvalidateSceneObjectCaches = () => {
            if (Na__RenderPipeline__State && typeof Na__RenderPipeline__State.invalidateProfileLinesCache === 'function') {
                Na__RenderPipeline__State.invalidateProfileLinesCache();
            }
            Na__DrawProfile__InvalidateSceneCache();
        };
        // ------------------------------------------------------------

        // EXISTING AND PROPOSED | The comparison, registered beside the library it reads
        // ------------------------------------------------------------
        // Its button shows only on a project with both phases, and only once
        // the model is on screen.
        // @delegate: ../26__System__ToggleModelElements/Na__UiFeature__PhaseCompare__.js
        // ------------------------------------------------------------
        Na__PhaseCompare__Initialize({
            scene                 : Na__Scene__Main,
            modelRoot             : Na__ModelGroup__Root,
            canvas                : Na__Renderer__Main.domElement,
            invalidateSceneCaches : Na__InvalidateSceneObjectCaches,
            settings              : Na__LoadSettings
        });
        // ------------------------------------------------------------

        // HELPER FUNCTION | Shut Every Door at Once, Without Animating
        // ------------------------------------------------------------
        // For a phase about to leave the 3D view for the phase library. The
        // door system reads a panel's closed pose from wherever it stands when
        // it is next bound, so a door left open would come back with open as
        // its closed pose.
        // ------------------------------------------------------------
        const Na__ShutEveryDoorNow = () => {
            if (!Na__DoorAnim__DoorRegistry || typeof Na__DoorAnim__DoorRegistry.forEach !== 'function') return;
            Na__DoorAnim__DoorRegistry.forEach((doorRecord) => {
                (doorRecord && Array.isArray(doorRecord.panels) ? doorRecord.panels : []).forEach((panel) => {
                    Na__DoorAnim__ApplyPanelTransform(panel.modObjectMesh, panel, 0);
                    Na__DoorAnim__ApplyPanelTransform(panel.modObjectLinework, panel, 0);
                });
            });
        };
        // ------------------------------------------------------------

        // RESOLVE PROJECT-SPECIFIC MODEL URLS (the project was read off the address at the top)
        if (projectCode && projectFolder) {
            // NEW PATH | Fetch TrueVision__ProjectData__.json (full base) then,
            // on localhost, overlay the Dev-menu-saved keys from the live R2 copy
            // (bypasses CDN cache) so saves persist and are visible on reload.
            // The model-defining keys always come from the full base file, so a
            // partial R2 copy can never break model loading; the next save
            // re-seeds R2 with the complete merged document.
            try {
                Na__UiFeature__UpdateStatus('Loading project data...');
                const projectData = await Na__ProjectData__Request;             // <-- Asked for at the top, beside the data library

                if (Na__AppUtils__IsRunningOnLocalhost() && Na__CfApi__IsConfigured()) {
                    const r2Result = await Na__CfApi__ReadProjectData();       // <-- Fresh read from R2 via worker
                    if (r2Result.ok && !r2Result.missing && r2Result.data) {
                        const r2Data = r2Result.data;
                        Na__AppFlow__R2CopyAtLoad = r2Data;                     // <-- What R2 held as the window loaded: the seen copies, once the loaded one is registered
                        Na__DevSavedKeys.forEach((key) => {
                            if (r2Data[key] !== undefined) projectData[key] = r2Data[key]; // <-- Overlay dev-saved value from R2
                        });
                        Na__DevKeysAbsentAtDefault.forEach((key) => {
                            if (r2Data[key] === undefined) delete projectData[key];   // <-- Reset to its default on R2: the local copy's older value must not come back
                        });
                        console.log('[TrueVision3D] Overlaid Dev-menu-saved keys from R2 (localhost source of truth).');
                    }
                }

                Na__ProjectData__Full          = projectData;                  // <-- Retain full data for nav modes + presentation scenes
                Na__Saved__ProjectCameraConfig = projectData.Camera__DefaultPosition || null;
                Na__Saved__ProjectOrbitTarget  = projectData.OrbitHelperCube__Position || null;
                Na__SsStore__Load(projectData);                                // <-- The synced SketchUp scenes: read alongside the models, waited for below

                Na__AppFlow__RefinePwaProjectName(projectData);                // <-- Name the installable app after the project

                if (Na__AppUtils__HasModelGroups(projectData)) {
                    Na__ProjectData__AllModelGroups = projectData.modelGroups;
                    const activeIndex = Na__ResolvePreferredModelGroupIndex(projectData.modelGroups);
                    const groupUrls   = Na__AppUtils__ExtractModelGroup(projectData, activeIndex);
                    Na__PhaseLib__SetGroups(projectData.modelGroups, activeIndex); // <-- Every design phase, and the one the 3D view is about to load

                    if (groupUrls.length > 0) {
                        modelUrls = groupUrls;
                    }
                    console.log(`[TrueVision3D] Loaded ${projectData.modelGroups.length} model group(s), active: ${activeIndex}`);
                }
            } catch (error) {
                console.warn('[TrueVision3D] TrueVision project data load failed, trying legacy path', error);

                // LEGACY FALLBACK | Try old project.json format
                try {
                    const legacyData = await Na__AppUtils__FetchProjectJson(projectCode);

                    Na__ProjectData__Full          = legacyData;               // <-- Retain full data for nav modes + presentation scenes
                    Na__Saved__ProjectCameraConfig = legacyData.Camera__DefaultPosition
                        || legacyData.trueVision_Camera__DefaultPosition
                        || legacyData.valeVision_Camera__DefaultPosition
                        || null;
                    Na__Saved__ProjectOrbitTarget = legacyData.OrbitHelperCube__Position || null;

                    const projectUrls = Na__AppUtils__ExtractModelUrls(legacyData);
                    if (projectUrls.length > 0) {
                        modelUrls = projectUrls;
                    }
                } catch (legacyError) {
                    console.warn('[TrueVision3D] Legacy project data also failed, using defaults', legacyError);
                }
            }
        } else if (projectCode) {
            // LEGACY PATH | Only ?project= provided (no project-folder), use old fetch
            try {
                Na__UiFeature__UpdateStatus('Loading project data...');
                const projectData = await Na__AppUtils__FetchProjectJson(projectCode);

                Na__ProjectData__Full          = projectData;                  // <-- Retain full data for nav modes + presentation scenes
                Na__Saved__ProjectCameraConfig = projectData.Camera__DefaultPosition
                    || projectData.trueVision_Camera__DefaultPosition
                    || projectData.valeVision_Camera__DefaultPosition
                    || null;
                Na__Saved__ProjectOrbitTarget  = projectData.OrbitHelperCube__Position || null;

                Na__AppFlow__RefinePwaProjectName(projectData);                // <-- Name the installable app after the project

                const projectUrls = Na__AppUtils__ExtractModelUrls(projectData);
                if (projectUrls.length > 0) {
                    modelUrls = projectUrls;
                }
            } catch (error) {
                console.warn('[TrueVision3D] Project data load failed, using defaults', error);
            }
        }

        // SEPARATE ORBIT HELPER CUBE URL FROM MODEL URLS
        const { orbitCubeUrl, filteredUrls } = Na__ModelLoader__SeparateOrbitCubeUrl(modelUrls);
        modelUrls = filteredUrls;                                            // <-- Use filtered URLs (without orbit cube) for model loading
        if (!orbitCubeUrl) {
            console.warn('[TrueVision3D] OrbitHelperCube URL not found in model list. Orbit target will use saved project target if available.');
        }

        // LOAD ORBIT HELPER CUBE IF PRESENT
        let Na__OrbitHelperCube__Mesh = null;                                // <-- Store orbit cube mesh reference
        let Na__OrbitHelperCube__CenterPosition = null;                      // <-- Store orbit cube center for target precedence
        if (orbitCubeUrl) {
            try {
                Na__UiFeature__UpdateStatus('Loading orbit helper cube...');
                const loader = new GLTFLoader();
                const orbitCubeResult = await Na__ModelLoader__LoadOrbitHelperCube(orbitCubeUrl, loader);

                if (orbitCubeResult && orbitCubeResult.mesh && orbitCubeResult.centerPosition) {
                    Na__OrbitHelperCube__Mesh = orbitCubeResult.mesh;        // <-- Store mesh reference
                    Na__OrbitHelperCube__CenterPosition = orbitCubeResult.centerPosition.clone(); // <-- Store center position
                    Na__OrbitHelperCube__Mesh.name = 'OrbitHelperCube';      // <-- Name for debugging
                    Na__OrbitHelperCube__Mesh.visible = Na__OrbitHelperCube__Debug__Visible;  // <-- Hide unless debug enabled

                    Na__Scene__Main.add(Na__OrbitHelperCube__Mesh);          // <-- Add to scene
                    Na__Scene__SetFogOrbitReference(Na__SceneEffect__FogPass, orbitCubeResult.centerPosition); // <-- Fog anchor now follows orbit cube center

                    console.log('[TrueVision3D] OrbitHelperCube loaded. Center resolved:', orbitCubeResult.centerPosition);
                } else {
                    console.warn('[TrueVision3D] OrbitHelperCube loaded but center position could not be resolved.');
                }
            } catch (error) {
                console.warn('[TrueVision3D] OrbitHelperCube could not be loaded. Orbit will use saved project target if available.', error);
            }
        }

        // RESOLVE FINAL ORBIT TARGET (STRICT PRECEDENCE)
        // 1) Loaded OrbitHelperCube GLB center (authoritative fixed anchor)
        // 2) Saved project OrbitHelperCube__Position (only if helper cube unavailable)
        // 3) Keep current controls target (no Dev__DefaultCube fallback)
        let Na__FinalOrbitTargetApplied = false;
        if (Na__OrbitHelperCube__CenterPosition && Na__OrbitHelperCube__CenterPosition.isVector3) {
            Na__Controls__Orbit.target.copy(Na__OrbitHelperCube__CenterPosition);
            Na__FinalOrbitTargetApplied = true;
            if (Na__Saved__ProjectOrbitTarget) {
                console.warn('[TrueVision3D] Saved OrbitHelperCube__Position ignored because OrbitHelperCube GLB center is available.');
            }
        } else if (Na__Saved__ProjectOrbitTarget) {
            Na__Controls__Orbit.target.set(
                Na__Math__ConvertMmToUnits(Na__Saved__ProjectOrbitTarget.OrbitHelperCube__Position__PosX),  // <-- Saved orbit X
                Na__Math__ConvertMmToUnits(Na__Saved__ProjectOrbitTarget.OrbitHelperCube__Position__PosY),  // <-- Saved orbit Y
                Na__Math__ConvertMmToUnits(Na__Saved__ProjectOrbitTarget.OrbitHelperCube__Position__PosZ)   // <-- Saved orbit Z
            );
            Na__FinalOrbitTargetApplied = true;
        } else {
            console.warn('[TrueVision3D] No saved orbit target and no OrbitHelperCube center resolved. Keeping current controls.target.');
        }

        // RE-APPLY SAVED CAMERA (without legacy Camera__DefaultTarget override)
        if (Na__Saved__ProjectCameraConfig) {
            const Na__CameraConfigWithoutLegacyTarget = { ...Na__Saved__ProjectCameraConfig };
            if (Na__CameraConfigWithoutLegacyTarget.Camera__DefaultTarget) {
                delete Na__CameraConfigWithoutLegacyTarget.Camera__DefaultTarget;
            }
            Na__UiFeature__ApplyCameraConfig(
                Na__Camera__Main,                                            // <-- Re-apply saved camera position + FOV
                Na__Controls__Orbit,                                         // <-- Re-apply with correct orbit target
                Na__CameraConfigWithoutLegacyTarget
            );
        }
        if (Na__FinalOrbitTargetApplied || Na__Saved__ProjectCameraConfig) {
            Na__Controls__Orbit.update();                                    // <-- Finalize controls with restored state
        }

        // APPLY PER-PROJECT ORBIT MAX DISTANCE OVERRIDE (if present in project data)
        if (Na__ProjectData__Full && Number.isFinite(Na__ProjectData__Full.Navmode__OrbitMaxDistanceMm)) {
            Na__Controls__Orbit.maxDistance = Na__Math__ConvertMmToUnits(Na__ProjectData__Full.Navmode__OrbitMaxDistanceMm); // <-- Per-project zoom-out cap
            Na__Controls__Orbit.update();
        }

        // APPLY PER-PROJECT ASSET CULL DISTANCE OVERRIDE (if present in project data)
        // Runs ahead of the model load below, so RegisterModelGroups builds the
        // cull registry against the project distance rather than the AppConfig
        // default. Ignored when culling is disabled in AppConfig.
        if (Na__ProjectData__Full && Number.isFinite(Na__ProjectData__Full.RenderEffect__AssetCullDistanceMm)) {
            const Na__ProjectCullDistanceMm = Na__ProjectData__Full.RenderEffect__AssetCullDistanceMm;
            if (Na__DistanceCulling__SetCullDistanceMm(Na__ProjectCullDistanceMm)) {
                console.log(`[TrueVision3D] Asset cull distance override applied: ${Na__ProjectCullDistanceMm}mm (project data).`);
            }
        }

        // APPLY PER-PROJECT FOV OVERRIDES (Orbit live, Walk/Fly staged for activation)
        // Orbit FOV is applied to the live camera BEFORE CaptureStartState below so
        // the canonical Reset View state carries the per-project orbit FOV too.
        const Na__FovOverrides = (Na__ProjectData__Full && Na__ProjectData__Full.Navmode__FovOverrides) || null;
        if (Na__FovOverrides) {
            const orbitFovDeg = Na__FovOverrides.Navmode__FovOverrides__OrbitDeg;
            const walkFovDeg  = Na__FovOverrides.Navmode__FovOverrides__WalkDeg;
            const flyFovDeg   = Na__FovOverrides.Navmode__FovOverrides__FlyDeg;

            if (Number.isFinite(orbitFovDeg) && orbitFovDeg > 0) {
                Na__Camera__Main.fov = orbitFovDeg;                          // <-- Per-project orbit/default FOV
                Na__Camera__Main.updateProjectionMatrix();
            }
            if (Number.isFinite(walkFovDeg) && walkFovDeg > 0) {
                Na__WalkMode__SetFovOverride(walkFovDeg);                    // <-- Staged for next Walk activation
            }
            if (Number.isFinite(flyFovDeg) && flyFovDeg > 0) {
                Na__FlyMode__SetFovOverride(flyFovDeg);                      // <-- Staged for next Fly activation
            }
        }

        // SCENE SYNC | The SketchUp scenes TrueVision Sync keeps in step, built into
        // read-only plans, elevations and scenes BEFORE the scenes and drawings go
        // out below, so every listener finds them beside Adam's own from the
        // start. The read began with the project data; this waits for it, never
        // longer than Na__SceneSync__WaitMs. The orbit's limits are the ones just
        // set, so a synced camera is placed where the orbit will leave it.
        {
            const Na__SceneSync__WaitMs   = 3000;
            const Na__SceneSync__Manifest = await Na__SsStore__Settle(Na__SceneSync__WaitMs);
            const Na__SceneSync__Count    = Na__SsLive__Use(Na__SceneSync__Manifest, {
                orbitMinMm           : Na__Math__ConvertUnitsToMm(Na__Controls__Orbit.minDistance),
                orbitMaxMm           : Na__Math__ConvertUnitsToMm(Na__Controls__Orbit.maxDistance),
                defaultExcludeTokens : Na__PlCfg__GetDefaultExclusionTokens()
            }, { url : Na__SsStore__GetUrl() });
            if (Na__SceneSync__Count > 0) console.log(`[TrueVision3D] Scene Sync: ${Na__SceneSync__Count} SketchUp scene(s) in step with SketchUp.`);
            Na__SsLive__RepairPresentationBlock(Na__ProjectData__Full);           // <-- A block Scene Sync 1.0.0 left switched off is switched back on before the carousel decides
        }

        // REGISTER FULL PROJECT DATA AS THE DEV-MENU SAVE MERGE BASE
        // Dev-menu saves merge changed keys into this object and write the whole
        // document back to R2, so model groups / camera / etc. are never dropped.
        // Since v2.190.23 a save builds on R2's own copy and this is what each
        // key was when the window started (the seen copies the save checks).
        Na__CfApi__SetR2OwnedKeys(Na__DevSavedKeys);                          // <-- A dev key missing on R2 was reset there: a save leaves it reset
        Na__CfApi__SetLoadedProjectData(Na__ProjectData__Full);
        if (Na__AppFlow__R2CopyAtLoad) Na__CfApi__NoteSeenFromR2(Na__AppFlow__R2CopyAtLoad);   // <-- localhost: what each key is on R2, not in the file

        // APPLY THE PROJECT'S OWN LIGHTING (the app default when key absent)
        // Before any scene or drawing is announced, so every scene resolves
        // over it; the 3D view only, never a drawing.
        // @delegate: ../06__Scene__LightingEffects/Na__Scene__ProjectLighting__.js
        Na__ProjLight__LoadFromRecord(Na__ProjectData__Full);

        // CAPTURE CANONICAL CAMERA START STATE (Reset View target on the nav toolbar)
        Na__CameraStartState__CaptureStartState(Na__Camera__Main, Na__Controls__Orbit, Na__Saved__ProjectCameraConfig);

        // RESOLVE + BROADCAST NAVIGATION MODES (reveals Walk/Fly toolbar buttons)
        // If synced internal presentation scenes require Fly mode and the project has not explicitly
        // configured Navmode__EnabledModes yet, enable Fly/Walk in memory so internal scenes enter Fly.
        const Na__SavedEnabledModes = (Na__ProjectData__Full && Na__ProjectData__Full.Navmode__EnabledModes) || null;
        const Na__EnabledModes__Config = Na__SavedEnabledModes
            || (Na__SsLive__NeedsNavigationMode('fly') ? { Navmode__EnabledModes__Walk : true, Navmode__EnabledModes__Fly : true } : null);
        Na__NavigationModes__SetEnabledModes(Na__EnabledModes__Config);
        window.dispatchEvent(new CustomEvent('na-navigation-modes-loaded', {
            detail : { enabledModes: Na__EnabledModes__Config }              // <-- Toolbar + help panel + dev checkboxes listen
        }));

        // BROADCAST PRESENTATION MODE SCENES (reveals Views button + adaptive top toolbar)
        const Na__HasAuthoredViewerScenes = Boolean(Na__ProjectData__Full) && Na__PresentationMode__ProjectJson__HasValidSavedScenes(Na__ProjectData__Full);
        const Na__HasSyncedCarouselScenes = Na__SsLive__HasPresentationScenes();
        if (Na__HasAuthoredViewerScenes || Na__HasSyncedCarouselScenes) {
            const Na__RawSceneConfig = Na__ProjectData__Full ? Na__PresentationMode__ProjectJson__GetSavedCameraScenes(Na__ProjectData__Full) : null;
            const Na__SceneConfig = Na__RawSceneConfig
                ? (Na__RawSceneConfig.PresentationMode__SavedCameraScenes__Enabled === true
                    ? Na__RawSceneConfig
                    : Object.assign({}, Na__RawSceneConfig, { PresentationMode__SavedCameraScenes__Enabled : true }))
                : Na__SsLive__NewContainerConfig(true);
            window.dispatchEvent(new CustomEvent('na-presentation-mode-scenes-loaded', {
                detail : {
                    sceneConfig   : Na__SceneConfig,
                    projectFolder : projectFolder,                           // <-- Folder + year drive R2 thumbnail URL resolution
                    year          : yearCode
                }
            }));
        } else {
            // LAYOUT EDITOR SCENES ONLY | Nothing for the viewer to show, but scenes the
            // Layout Editor binds viewports to: synced SketchUp scenes, or scenes authored
            // as layout editor only. The config is adopted quietly (the Scene Sync hook
            // adds the synced ones) and the carousel is never told, so the viewer opens
            // exactly as it would with no scenes. A project with neither adopts nothing.
            const Na__QuietConfig = Na__ProjectData__Full ? Na__PresentationMode__ProjectJson__GetSavedCameraScenes(Na__ProjectData__Full) : null;
            const Na__HasAuthored = Boolean(Na__QuietConfig) && Na__PresentationMode__ProjectJson__FilterValidScenes(Na__QuietConfig.PresentationMode__SavedCameraScenes__Scenes).length > 0;
            if (Na__HasAuthored || Na__SsLive__HasScenes()) {
                Na__PresentationMode__ProjectJson__SetActiveConfig(Na__QuietConfig || Na__SsLive__NewContainerConfig(), projectFolder, yearCode);
            }
        }

        // BROADCAST THE DRAWINGS BLOCK (floor plans, elevations, Layout Editor sheets)
        // Dispatched unconditionally, and AFTER the scenes above, for two reasons.
        // Unconditionally, because a project with no block still needs the empty
        // skeleton built - the dev panels create the first drawing into it. After
        // the scenes, because the scene config is what the legacy migration reads:
        // before v2.21.0 drawings lived inside PresentationMode__SavedCameraScenes,
        // and a project saved before then still holds them there. The config is
        // passed in the detail rather than looked up, so the migration never
        // depends on which listener ran first.
        {
            const Na__DrawingsBlock = (Na__ProjectData__Full && Na__ProjectData__Full['LayoutEditor__DrawingsData']) || null;
            const Na__SceneConfigForDrawings = (Na__ProjectData__Full && Na__ProjectData__Full['PresentationMode__SavedCameraScenes']) || null;
            window.dispatchEvent(new CustomEvent('na-layouteditor-drawingsdata-loaded', {
                detail : {
                    block       : Na__DrawingsBlock,                         // <-- null on a project that has never saved drawings
                    sceneConfig : Na__SceneConfigForDrawings,                // <-- Migration source for pre-v2.21.0 projects
                    projectCode : projectCode
                }
            }));
        }

        // BROADCAST THE SECTION SCENE BINDINGS (TD06)
        // A separate top-level key, in ValeVision's exact schema, so a project
        // document written by either app is readable by the other. Dispatched
        // after the scenes so a listener can resolve a name immediately, and
        // unconditionally so a project with no bindings still clears any stale
        // in-memory block from a previous project in the same session.
        window.dispatchEvent(new CustomEvent('na-crosssection-scenedata-loaded', {
            detail : {
                block : (Na__ProjectData__Full && Na__ProjectData__Full['CrossSection__SceneData']) || null
            }
        }));

        // TELL THE VEGETATION AND ENTOURAGE DOORS (ported from ValeVision 3D v2.98.6)
        // With or without a key, because an author can place them on any project:
        // null is no key, and each door decides. For a reader with no key that is
        // one test and nothing fetched.
        // @delegate: ../24__System__Vegetation/Na__Vegetation__.js
        // @delegate: ../28__System__Entourage/Na__Entourage__.js
        window.dispatchEvent(new CustomEvent('na-vegetation-scenedata-loaded', {
            detail : { sceneData : (Na__ProjectData__Full && Na__ProjectData__Full['Vegetation__SceneData']) || null }
        }));
        window.dispatchEvent(new CustomEvent('na-entourage-scenedata-loaded', {
            detail : { sceneData : (Na__ProjectData__Full && Na__ProjectData__Full['Entourage__SceneData']) || null }
        }));

        // TELL THE ANNOTATIONS DOOR (ported from ValeVision 3D v2.99.35): notes and drawn
        // volumes, told with or without a key, as the plants and people are. The door
        // loads nothing more until the model is whole.
        // @delegate: ../18__System__Annotations/Na__Annotations__.js
        window.dispatchEvent(new CustomEvent('na-annotations-scenedata-loaded', {
            detail : { sceneData : (Na__ProjectData__Full && Na__ProjectData__Full['Annotations__SceneData']) || null }
        }));

        // THE MODEL GATE | The drawings are out; the model's own files wait here
        // ---------------------------------------------------------------
        // Open, so passed at once, unless a reader was sent straight to a
        // document: then the model files and the sky dome are asked for when
        // the reader goes to the 3D Model tab, and never if they do not.
        // Everything below runs exactly as it did, only later.
        // @delegate: ./Na__AppFlow__ModelGate__.js
        // ---------------------------------------------------------------
        const Na__ModelGate__Result = await Na__ModelGate__Pass();
        if (Na__ModelGate__Result.Waited) Na__UiFeature__UpdateStatus('Loading the 3D model...');
        const Na__Scene__EnvironmentLoad = Na__Scene__ApplyEnvironmentMap(Na__Scene__Main, Na__Renderer__Main, Na__Config__SceneEnvironment)
            .then((texture) => { Na__Scene__EnvironmentTexture = texture; return texture; });   // <-- Beside the model files; never rejects (null on failure), and kept even if the model fails
        // ---------------------------------------------------------------

        // LOAD THE MODELS IN STAGES | The building first, then each heavier tier
        // ---------------------------------------------------------------
        // Every category group is under the model root, empty, the moment the
        // load starts, and they fill stage by stage: walls, roofs, landscape,
        // doors, floors, windows and stairs, then fixtures, then furniture,
        // then interior decor. A READER is shown the model when the first
        // stage is in (Na__LoadSettings.revealAfterTier) and the rest arrives
        // around them. An AUTHOR waits for the whole model, as before: the
        // Layout Editor, baking and publishing key what they make by a
        // fingerprint of every category, and a picture made of half a model
        // would be stored under a key nothing asks for again.
        // @delegate: ../15__ModelLoader/Na__ModelLoader__MultiModel.js
        // ---------------------------------------------------------------
        let Na__StagedLoad        = null;                                    // <-- The staged load of the 3D view's own model
        let Na__LoadedModelGroups = null;                                    // <-- Map of category -> THREE.Group, complete from the start
        let Na__ModelStreaming    = false;                                   // <-- True from the first look until the model is whole
        let Na__ModelHeldOverlay  = false;                                   // <-- The Design Phase overlay is up because the reader left the 3D view mid-load
        const Na__ModelLoad__Marks = { startedAt : 0, firstLookAt : 0, completeAt : 0 };
        const Na__ModelLoad__STREAMING_BODY_CLASS = 'na-model-streaming';   // <-- On the body from the first look until the model is whole: the scene carousel is hidden and ignores navigation meanwhile

        // HELPER FUNCTION | A Category Arrived After the First Look
        // ------------------------------------------------------------
        const Na__OnCategoryArrived = () => {
            Na__InvalidateSceneObjectCaches();
            window.dispatchEvent(new CustomEvent(NA__REQUEST_RENDER_EVENT));
        };
        // ------------------------------------------------------------

        // HELPER FUNCTION | A Whole Stage Arrived After the First Look
        // ------------------------------------------------------------
        // The systems that hold a list of the model's own objects take the
        // model again. The storey, toggle, context menu and door systems are
        // NOT rebound: they were bound at the first look to the category
        // groups, which have not changed, and rebinding would throw away
        // whatever the reader has switched off or opened since. The door
        // system only registers the fixtures that have come in (v1.7.5): every
        // door and cupboard it holds stays exactly as it was.
        // ------------------------------------------------------------
        const Na__OnStageArrived = (stage) => {
            if (!Na__ModelStreaming) return;
            if (!Na__Config__CameraFollow || Na__Config__CameraFollow['3dObject__Interaction__CameraFollow__Enabled'] !== false) {
                const { meshRoots, lineworkRoots } = Na__CollectCameraFollowModelGroups(Na__LoadedModelGroups);
                Na__CameraFollow__Initialize(meshRoots, lineworkRoots, Na__Config__CameraFollow || {}, Na__Camera__Main);
            }
            Na__WalkMode__SetCollisionMeshes(Na__ModelGroup__Root);
            Na__DistanceCulling__RegisterModelGroups(Na__LoadedModelGroups);
            Na__SectionCut__SetModelRoot(Na__ModelGroup__Root);              // <-- Fresh materials need the clip planes re-applied, then caps rebuilt
            Na__DoorAnimation__RefreshFixtures();                            // <-- v1.7.5: cupboard doors and drawers that have arrived (nothing before the door system starts)
            Na__OnCategoryArrived();

            const next = Na__StagedLoad ? Na__StagedLoad.stages[stage.index + 1] : null;
            if (next) Na__StreamStatus__Show('Loading ' + next.label + '...');
        };
        // ------------------------------------------------------------

        // HELPER FUNCTION | The 3D View's Model Is Whole
        // ------------------------------------------------------------
        const Na__FinishLiveModel = () => {
            Na__ModelStreaming = false;
            Na__ModelLoad__Marks.completeAt = performance.now();
            Na__StreamStatus__Hide();
            document.body.classList.remove(Na__ModelLoad__STREAMING_BODY_CLASS);   // <-- The scene carousel comes back: scenes are for a whole model

            Na__PhaseLib__NoteLoadReport(Na__PhaseLib__GetLiveId(), {
                live        : true,
                stages      : Na__StagedLoad ? Na__StagedLoad.stages.map((stage) => ({ name : stage.name, categories : stage.keys.length })) : [],
                progress    : Na__StagedLoad ? Na__StagedLoad.getProgress() : null,
                startedAt   : Math.round(Na__ModelLoad__Marks.startedAt),
                firstLookAt : Math.round(Na__ModelLoad__Marks.firstLookAt),
                completeAt  : Math.round(Na__ModelLoad__Marks.completeAt)
            });
            Na__PhaseLib__SetLive(undefined, Na__LoadedModelGroups);         // <-- The live phase is in: other design phases may load now
            Na__DoorAnimation__RefreshFixtures();                            // <-- v1.7.5: the last fixtures in (a no-op when every one is held)

            // INITIALIZE MODEL GROUP SELECTOR (switch between design phases)
            if (Na__ProjectData__AllModelGroups && Na__ProjectData__AllModelGroups.length > 1) {
                Na__UiFeature__InitializeModelGroupSelector(
                    Na__ProjectData__AllModelGroups,
                    Na__ModelGroup__Root,
                    Na__Config__Models,
                    Na__LineResolution__Screen,
                    Na__UiFeature__UpdateStatus,
                    Na__ReinitializeModelBoundSystems,
                    Na__ApplyLibraryMaterials,                               // <-- A phase switched to gets the library materials too
                    { beforeSwap : Na__ShutEveryDoorNow }                    // <-- A phase leaves the 3D view for the cache with its doors shut
                );
            }

            if (Na__ModelHeldOverlay) {
                Na__ModelHeldOverlay = false;
                Na__ModelGroupTransitionOverlay__Hide();
            }
            window.dispatchEvent(new CustomEvent('na-app-model-complete', {  // <-- Every category is in; na-app-scene-ready was the first look
                detail : {
                    categories  : Na__LoadedModelGroups ? Na__LoadedModelGroups.size : 0,
                    firstLookMs : Math.round(Na__ModelLoad__Marks.firstLookAt - Na__ModelLoad__Marks.startedAt),
                    completeMs  : Math.round(Na__ModelLoad__Marks.completeAt - Na__ModelLoad__Marks.startedAt)
                }
            }));
            window.dispatchEvent(new CustomEvent(NA__REQUEST_RENDER_EVENT));
        };
        // ------------------------------------------------------------

        // HELPER FUNCTION | The Reader Left the 3D View While the Model Is Still Arriving
        // ------------------------------------------------------------
        // A sheet or a drawing reads the whole model, so the Design Phase
        // overlay goes up until it is whole - what the loading screen did when
        // it stayed up for the whole load.
        // ------------------------------------------------------------
        const Na__HoldForWholeModel = () => {
            if (!Na__ModelStreaming || Na__ModelHeldOverlay) return;
            Na__ModelHeldOverlay = true;
            Na__ModelGroupTransitionOverlay__Show('the rest of the model');
        };
        window.addEventListener('na-layouteditor-mode-changed', (event) => {
            if (event && event.detail && event.detail.isActive) Na__HoldForWholeModel();
        });
        window.addEventListener(Na__DrawView__CHANGED_EVENT, () => {
            if (Na__DrawView__IsActive()) Na__HoldForWholeModel();
        });
        // ------------------------------------------------------------

        try {
            Na__ModelLoad__Marks.startedAt = performance.now();
            Na__ModelLoad__LiveInFlight    = true;                           // <-- Until the design phase library is told the model is live

            if (modelUrls.length > 0) {
                Na__StagedLoad = Na__ModelLoader__StartStagedLoad(
                    modelUrls,                                               // <-- Array of CDN URLs (orbit cube already filtered out)
                    Na__ModelGroup__Root,                                    // <-- Scene root group
                    Na__Config__Models,                                      // <-- Material configs (baseMesh + linework) and the loading tiers
                    Na__LineResolution__Screen,                              // <-- Screen resolution for line width
                    {
                        statusCallback     : (message) => { if (!Na__ModelStreaming) Na__UiFeature__UpdateStatus(message); },   // <-- The loading screen's words, until it lifts
                        onCategoryBuilt    : async (category, holder) => {
                            await Na__Scene__EnvironmentLoad;                // <-- The sky dome, before its one reader (mirror and glass reflections)
                            await Na__ApplyLibraryMaterials(new Map([ [ category, holder ] ]));   // <-- PBR materials from the library, before the category is on screen
                        },
                        onCategoryAttached : () => { if (Na__ModelStreaming) Na__OnCategoryArrived(); },
                        onStageLoaded      : Na__OnStageArrived
                    }
                );
                Na__LoadedModelGroups = Na__StagedLoad.groups;
            }

            // WHEN THE MODEL IS SHOWN | The first stage for a reader, the whole model for an author
            const Na__RevealEarly = Na__LoadSettings.revealAfterTier !== null
                && (!Na__DevGate__IsAuthoringEnabled() || Na__LoadSettings.revealEarlyWhenAuthoring);
            const Na__RevealStage = (Na__StagedLoad && Na__RevealEarly)
                ? Na__StagedLoad.stages.find((stage) => stage.name === Na__LoadSettings.revealAfterTier)
                : null;

            if (Na__StagedLoad) {
                if (Na__RevealStage) await Na__StagedLoad.whenStage(Na__RevealStage.index);
                else                 await Na__StagedLoad.whenDone();
            }
            await Na__Scene__EnvironmentLoad;

            Na__ModelStreaming = Boolean(Na__StagedLoad) && !Na__StagedLoad.getProgress().done;
            Na__ModelLoad__Marks.firstLookAt = performance.now();

            Na__UiFeature__ShowScene();                                      // <-- Reveal the scene: the building is in (a reader) or the whole model is (an author)
            window.setTimeout(() => {
                Na__RenderLoop__CanMonitorAoPerformance = true;              // <-- Enable AO monitor only after scene settles
            }, Math.max(0, Na__AoPerformanceMonitorStartupDelayMs));

            // INITIALIZE MODEL-BOUND RUNTIME SYSTEMS
            // Every category group is in the Map, so the storeys and toggles are
            // complete even while some groups are still empty.
            Na__ReinitializeModelBoundSystems(Na__LoadedModelGroups);

            if (Na__ModelStreaming) {
                // THE REST ARRIVES AROUND THE READER. Not awaited: the render
                // loop below has to be running for them to see it arrive.
                document.body.classList.add(Na__ModelLoad__STREAMING_BODY_CLASS);
                const next = Na__StagedLoad.stages[Na__RevealStage.index + 1];
                if (next) Na__StreamStatus__Show('Loading ' + next.label + '...');
                Na__StagedLoad.whenDone().then(Na__FinishLiveModel, (error) => {
                    console.error('[TrueVision3D] Model load error after the first look:', error);
                    Na__FinishLiveModel();
                });
            } else {
                Na__FinishLiveModel();
            }

        } catch (error) {
            console.error('[TrueVision3D] Model load error:', error);
            Na__ModelStreaming = false;
            Na__StreamStatus__Hide();
            document.body.classList.remove(Na__ModelLoad__STREAMING_BODY_CLASS);
            Na__PhaseLib__SetLive(undefined, null);                          // <-- Nothing may wait for a load that has failed
            window.dispatchEvent(new CustomEvent('na-app-model-complete', {  // <-- Nor for this: the plants and people start on it (detail.failed says the model is not all there)
                detail : { categories : 0, failed : true }
            }));
            Na__UiFeature__UpdateStatus('Model load error - check console', true);
            Na__RenderLoop__CanMonitorAoPerformance = true;                  // <-- Do not keep monitor blocked forever on load errors
        }

        // RENDER LOOP | Invalidation-Based Rendering
        let Na__RenderLoop__PrevTimestamp = performance.now();               // <-- Previous frame timestamp for delta
        let Na__RenderLoop__FrameHandle = null;                              // <-- Active RAF handle (or null when idle)
        const Na__RenderLoop__ActiveReasons = new Set();                     // <-- Reasons that require continuous frames

        // PROGRESSIVE REFINEMENT | Idle-time supersampling of the 3D viewport.
        // @delegate: ../05__RenderPipeline/Na__RenderEffect__ProgressiveRefine__.js
        // ---------------------------------------------------------------
        // Costs nothing while the camera moves: the frames below are exactly
        // the frames this loop drew before it existed. Once the camera has held
        // still for the debounce the loop keeps going instead of idling and
        // redraws the same frame with sub-pixel jitter, averaging, until the
        // viewport holds a full 16-sample image. Anything that changes what the
        // frame should look like resets it.
        // ---------------------------------------------------------------
        const Na__RenderLoop__Refiner = Na__ProgressiveRefine__Create({
            renderer : Na__Renderer__Main,
            config   : Na__Config__ProgressiveRefine
        });
        Na__ProgressiveRefine__SetActive(Na__RenderLoop__Refiner);            // <-- The Visual Effects panel polls it from here
        let Na__RenderLoop__RefineWakeHandle = null;                         // <-- Pending debounce timer (settle wake-up)

        // CONSTANT | How Long to Leave a Stranded Refinement Before Restarting It
        // ---------------------------------------------------------------
        // Comfortably longer than the settle debounce, because this is a safety
        // net and not a schedule: it must never race the ordinary wake-up and
        // steal a burst that was about to carry on by itself.
        // ---------------------------------------------------------------
        const Na__RenderLoop__STRANDED_RECOVERY_MS = 1000;
        // ---------------------------------------------------------------

        // STATE | Watching a Refinement Actually Get Somewhere
        // ---------------------------------------------------------------
        // Comfortably longer than a chunk. The budget is 100ms and a cold first
        // chunk on a heavy model measured 260ms, so a count that has not moved
        // for two and a half seconds is stuck rather than busy.
        // ---------------------------------------------------------------
        const Na__RenderLoop__NO_PROGRESS_MS   = 2500;
        let   Na__RenderLoop__RefineSeenSamples = 0;                         // <-- Sample count at the last look
        let   Na__RenderLoop__RefineSeenAt      = 0;                         // <-- When it was last seen to change (0: not watching)
        // ---------------------------------------------------------------

        // SUB FUNCTION | Cancel a Pending Refinement Wake-Up
        // ---------------------------------------------------------------
        function Na__RenderLoop__CancelRefineWake() {
            if (Na__RenderLoop__RefineWakeHandle === null) return;
            window.clearTimeout(Na__RenderLoop__RefineWakeHandle);
            Na__RenderLoop__RefineWakeHandle = null;
        }
        // ---------------------------------------------------------------

        function Na__RenderLoop__ScheduleFrame() {
            if (Na__RenderLoop__FrameHandle !== null) return;
            Na__RenderLoop__FrameHandle = requestAnimationFrame(Na__RenderLoop__Tick);
        }

        function Na__RenderLoop__RequestRenderOnce() {
            Na__SplitCompare__NoteRenderRequest();                            // <-- Unless the comparison's line asked, its two held pictures are stale
            if (document.hidden) return;
            Na__RenderLoop__CancelRefineWake();
            Na__RenderLoop__Refiner.reset();                                  // <-- The scene changed; the running average is stale
            Na__RenderLoop__ScheduleFrame();
        }

        function Na__RenderLoop__EnableActiveRendering(reason = 'general') {
            Na__RenderLoop__ActiveReasons.add(reason);
            Na__RenderLoop__RequestRenderOnce();
        }

        function Na__RenderLoop__DisableActiveRendering(reason = 'general') {
            Na__RenderLoop__ActiveReasons.delete(reason);
            Na__RenderLoop__RequestRenderOnce();
        }

        const NA__ORBIT_TRAILING_FRAMES = 3;                                   // <-- Extra frames after orbit 'end' to let controls.update() settle
        let Na__RenderLoop__OrbitTrailingFrames = 0;

        // SUB FUNCTION | Run the Effect Chain Once Through the Camera's Projection
        // ---------------------------------------------------------------
        // Everything in here reads camera.projectionMatrix, which is exactly
        // why it is one function: a refinement sample nudges that projection
        // and needs every one of these to repeat through the nudged matrix.
        // Jitter only the scene render, as three's own SSAARenderPass does, and
        // the walls smooth out while every profile line stays as stepped as it
        // was. The lines are the drawing.
        // ---------------------------------------------------------------
        function Na__RenderLoop__DrawEffectChainOnce() {
            Na__RenderPipeline__State.updateAoUniforms(Na__Camera__Main);     // <-- Update AO camera matrices
            Na__RenderPipeline__State.renderDepthPrePass();                   // <-- Populate depth texture for fog + AO (no-op when profile lines provide it)
            Na__RenderPipeline__State.renderProfileNormals();                 // <-- Update profile lines
            Na__RenderComposer__Main.render();                                // <-- Render with post-processing
        }
        // ---------------------------------------------------------------

        // SUB FUNCTION | The Effect Chain, or the Comparison in Its Place
        // ---------------------------------------------------------------
        // With the Existing and Proposed comparison on, the chain is run once
        // for each side and the two are joined at the line. That happens in
        // HERE, and not around the frame, so a refinement sample - which calls
        // this function and reads the composer's buffer - averages the joined
        // picture and never knows there were two. A frame in which something
        // is moving is never held over for the line's next move.
        // @delegate: ../05__RenderPipeline/Na__RenderEffect__SplitCompare__.js
        // ---------------------------------------------------------------
        function Na__RenderLoop__DrawEffectChain() {
            if (Na__SplitCompare__IsActive()) {
                const Na__Frame__IsStill = !Na__DoorAnimation__HasActiveAnimations()
                    && Na__RenderLoop__OrbitTrailingFrames === 0
                    && Na__RenderLoop__ActiveReasons.size === 0
                    && !Na__WalkMode__IsActive()
                    && !Na__FlyMode__IsActive();
                const Na__Compare__Drew = Na__SplitCompare__Draw({
                    renderer  : Na__Renderer__Main,
                    composer  : Na__RenderComposer__Main,
                    camera    : Na__Camera__Main,
                    drawChain : Na__RenderLoop__DrawEffectChainOnce,
                    cacheable : Na__Frame__IsStill
                });
                if (Na__Compare__Drew) return;
            }
            Na__RenderLoop__DrawEffectChainOnce();
        }
        // ---------------------------------------------------------------

        // SUB FUNCTION | Draw the Section Cut Overlay Onto the Finished Frame
        // ---------------------------------------------------------------
        // Drawn AFTER post-processing so fog, SSAO and the Sobel never touch
        // the cut fills. It goes equally well on top of a composer frame or a
        // presented average - and a refinement present overwrites the whole
        // canvas, so it has to go back on after each one. With the Existing
        // and Proposed comparison on, each model's fills keep to its own side
        // of the line: the 3D view's own, and the other phase's, which the
        // engine cuts in tandem.
        // @delegate: ../41__System__SectionCutEngine/Na__SectionCut__Engine__.js
        // ---------------------------------------------------------------
        function Na__RenderLoop__DrawSectionOverlay() {
            const Na__Compare__LiveSide = Na__SplitCompare__GetLiveSide();
            Na__SplitCompare__ScissorSide(Na__Renderer__Main, Na__Compare__LiveSide, () => {   // <-- The 3D view's own model's cut: with a comparison on it stays on that model's side of the line
                Na__SectionCut__RenderOverlay(Na__Camera__Main);              // <-- Section fills sit on top, free of post-processing
            });
            if (!Na__SplitCompare__IsActive()) return;

            const Na__Compare__OtherSide = (Na__Compare__LiveSide === Na__SplitCompare__SIDE_BEFORE) ? Na__SplitCompare__SIDE_AFTER : Na__SplitCompare__SIDE_BEFORE;
            Na__SplitCompare__ScissorSide(Na__Renderer__Main, Na__Compare__OtherSide, () => {
                Na__SectionCut__RenderCompanionOverlay(Na__Camera__Main);     // <-- The other phase's fills on its side; nothing while no cut is active
            });
        }
        // ---------------------------------------------------------------

        function Na__RenderLoop__RenderFrame(deltaMs) {
            // ENGINE HELD | The third stand-down point, and the one this port was
            // missing. A Layout Editor sheet or an offscreen snapshot has taken
            // a hold, which Na__RenderLoop__Invalidation documents as "the loop
            // keeps running and paints NOTHING". Feeding the hold into sceneBusy
            // further down stopped the REFINEMENT but not the painting, so a
            // sheet that owned the screen was still being drawn over frame by
            // frame. suspend() rather than reset(), because a held engine must
            // ask for no frames of its own until the holder lets go; Resume()
            // requests one the moment the last hold clears.
            if (Na__RenderLoop__IsPaused()) {
                Na__RenderLoop__Refiner.suspend();
                return false;                                                // <-- Idle until Resume() asks for a frame
            }

            // 2D DRAWING MODE | A parallel drawing, not a 3D view. A floor plan
            // looking down or an elevation looking sideways - the loop does not
            // need to know which, only that one of them owns the viewport.
            // Checked FIRST so none of the 3D per-frame work runs: walk/fly
            // physics, orbit updates, door proximity, billboard facing, fog
            // uniforms and distance culling are all meaningless on a drawing,
            // and culling in particular would hide furniture the drawing must
            // show. The composer is bypassed too - fog, SSAO and tone mapping
            // shade a parallel drawing like a surface, which is exactly wrong.
            // A flat render leaves the poche and the linework on their own.
            //
            // THE ONE PASS A DRAWING DOES WANT IS THE EDGE PASS, and bypassing
            // the composer used to throw it out along with the rest. Flat
            // shading is what makes a plan read as a drawing, but it is also
            // what erases every rounded form on it - a curved wall and the
            // floor behind it resolve to the same colour, and the linework GLB
            // has no edge to offer because the silhouette of a curve is a
            // tangent, not a crease. So the Sobel comes back on its own,
            // OUTSIDE the composer: Na__DrawProfile__ takes two orthographic
            // pre-passes and inks that missing outline over the drawing.
            // It goes AFTER the beauty render because it blends onto it, and
            // BEFORE the cut fills so a poche stays solid.
            const Na__Drawing__Camera = Na__DrawView__GetCamera();
            if (Na__Drawing__Camera) {
                Na__RenderLoop__Refiner.suspend();                            // <-- A drawing owns the screen; this pass is the 3D viewport only
                Na__Renderer__Main.render(Na__Scene__Main, Na__Drawing__Camera);
                Na__DrawProfile__RenderOverlay(Na__Drawing__Camera);          // <-- Silhouette edges for rounded geometry
                Na__ElevFog__RenderOverlay(Na__Drawing__Camera);              // <-- The drawing's own depth fog: AFTER the edges so it fades them, BEFORE the cut so a poche stays solid. One null check when the drawing has none
                Na__SectionCut__RenderOverlay(Na__Drawing__Camera);          // <-- Cut fills and profile outlines
                Na__DrawMarkup__SyncFrame();                                 // <-- Reproject the markup onto the new view
                return Na__RenderLoop__ActiveReasons.size > 0;               // <-- Only pan/zoom keeps frames coming
            }

            // INTERACTIVE 3D FRAME | The only frame an authoring overlay is drawn in.
            // The drawing planes sit in the main scene, and the main scene is also
            // rendered by a sheet's 3D viewport, a thumbnail, a still and a video
            // export. They are invisible by default and switched on HERE - past the
            // hold and past the 2D drawing, so neither can ever show one - and
            // switched off again in the tick's finally. A render path nobody has
            // written yet therefore cannot print a plane.
            Na__InteractiveOverlays__BeginFrame();

            if (Na__WalkMode__IsActive()) {
                Na__WalkMode__Update(deltaMs);                               // <-- Update walk mode physics and camera
                Na__DoorProximity__Update(Na__WalkMode__GetCapsulePosition()); // <-- Proximity door triggers (walk)
            } else if (Na__FlyMode__IsActive()) {
                Na__FlyMode__Update(deltaMs);                                // <-- Update fly mode camera (no gravity / no collision)
                Na__DoorProximity__Update(Na__FlyMode__GetCameraPosition()); // <-- Proximity door triggers (fly)
            } else {
                Na__Navmode__UpdateNavigation();                              // <-- Update orbit controls only when active
            }

            Na__DoorAnimation__Update(deltaMs);                              // <-- Update door animations
            Na__CameraFollow__Update(Na__Camera__Main);                      // <-- Rotate 2D billboards to face the camera
            Na__Scene__UpdateFogPassUniforms(Na__SceneEffect__FogPass, Na__Camera__Main); // <-- Update fog camera matrices
            Na__DistanceCulling__Update(Na__Camera__Main.position);          // <-- Cull distant furniture/decor before render (camera-move only)

            if (Na__RenderComposer__Main && Na__RenderPipeline__State) {
                // PROGRESSIVE REFINEMENT | What kind of frame is this?
                // ---------------------------------------------------------
                // sceneBusy is everything that changes the picture WITHOUT
                // moving the camera, which the stillness test cannot see. A
                // render hold used to be tested here too; it now stands the
                // refiner down at the top of this function, before any of the
                // per-frame work, so by the time control reaches this line the
                // engine is known not to be held.
                // ---------------------------------------------------------
                const Na__Refine__SceneBusy = Na__DoorAnimation__HasActiveAnimations()
                    || Na__RenderLoop__OrbitTrailingFrames > 0;

                // NO TIMESTAMP IS PASSED, deliberately. The only one this loop
                // has is the animation frame's, which is when the frame BEGAN,
                // and the refiner measures everything else with performance.now().
                // Handing it the frame clock put its settle test on a different
                // clock from its own wake-up scheduler, which is what jammed the
                // refinement part-way. It reads the one clock itself now.
                const Na__Refine__FrameMode = Na__RenderLoop__Refiner.planFrame({
                    camera    : Na__Camera__Main,
                    sceneBusy : Na__Refine__SceneBusy
                });

                let Na__Refine__DidDraw = false;
                if (Na__Refine__FrameMode === Na__Refine__FRAME_PRESENT) {
                    // CONVERGED | Nothing left to draw and the loop cannot idle
                    // (walk and fly hold it open to poll the keyboard). The
                    // finished average is copied back out rather than the frame
                    // skipping: the drawing buffer is not preserved, so a frame
                    // that draws nothing composites an empty one and flashes.
                    Na__Refine__DidDraw = Na__RenderLoop__Refiner.presentAgain(Na__RenderLoop__DrawSectionOverlay);

                } else if (Na__Refine__FrameMode === Na__Refine__FRAME_REFINE) {
                    // AO GETS THE FULL KERNEL HERE, ROTATED PER SAMPLE.
                    // The burst already pays for sixteen SSAO passes - the effect
                    // runs inside drawChain like everything else in the chain - so
                    // the only question is whether those sixteen say anything
                    // different to each other. SSAO's kernel rotation is hashed
                    // from the fullscreen quad's UV, which the jitter does not
                    // move, so without onSample they were sixteen identical
                    // estimates and the noise survived into the parked image.
                    try {
                        Na__Refine__DidDraw = Na__RenderLoop__Refiner.renderChunk({
                            camera      : Na__Camera__Main,
                            composer    : Na__RenderComposer__Main,
                            fxaaPass    : Na__RenderPipeline__State.fxaaPassRef || null,
                            drawChain   : Na__RenderLoop__DrawEffectChain,
                            drawOverlay : Na__RenderLoop__DrawSectionOverlay,
                            onSample    : Na__RenderPipeline__State.setAoRefineSample
                        });
                    } finally {
                        Na__RenderPipeline__State.setAoFullQuality();     // <-- Rotation put back; the exporters borrow this same pass
                    }
                }

                // ORDINARY FRAME | Exactly the frame this loop always drew, and
                // the fallback for a refinement that could not draw - a frame
                // MUST put something on the canvas or the viewport flashes.
                // The AO performance monitor samples here and ONLY here: a
                // refinement chunk is several frames' work in one and would
                // read to it as a catastrophic frame rate.
                if (!Na__Refine__DidDraw) {
                    if (Na__RenderLoop__CanMonitorAoPerformance && Na__RenderLoop__AoMonitorIsFair()) {
                        Na__RenderPipeline__State.monitorAoFrame(deltaMs);   // <-- AO performance auto-disable check (post-startup only; never while a model loads or a comparison is on)
                    }
                    Na__RenderLoop__Refiner.noteNormalFrame(Na__RenderLoop__PrevTimestamp, deltaMs); // <-- Frame rate readout + chunk sizing

                    // AO ON A MOVING FRAME | BORROWED, AND PUT BACK IN THE SAME FRAME.
                    // A reduced kernel is right here and nowhere else: this is the
                    // image nobody studies, and the burst that follows the camera
                    // stopping restores it and then some. The restore is not
                    // optional and not deferrable - the still exporter, the video
                    // exporter and the Layout Editor all borrow this composer
                    // BETWEEN frames and render through it without asking for a
                    // quality, so a budget left lowered here would quietly ship a
                    // half-sampled export. Same borrow-and-return discipline the
                    // refiner uses for FXAA and renderToScreen, for the same reason.
                    Na__RenderPipeline__State.setAoLiveQuality();
                    try {
                        Na__RenderLoop__DrawEffectChain();
                    } finally {
                        Na__RenderPipeline__State.setAoFullQuality();
                    }
                    Na__RenderLoop__DrawSectionOverlay();
                }
            }

            if (Na__RenderLoop__OrbitTrailingFrames > 0) {
                Na__RenderLoop__OrbitTrailingFrames--;
                return true;                                                 // <-- Keep rendering for trailing settle frames
            }

            return Na__WalkMode__IsActive()
                || Na__FlyMode__IsActive()
                || Na__DoorAnimation__HasActiveAnimations()
                || Na__RenderLoop__ActiveReasons.size > 0;
        }

        // SUB FUNCTION | Notice a Refinement That Has Stopped Getting Anywhere
        // ---------------------------------------------------------------
        // The stranded-burst check below only runs when the refiner asks for
        // NOTHING, and the clock-mismatch stall did the opposite: it asked for
        // another frame every time and then refused to use it. A part-finished
        // total that has not grown for this long is wrong whichever way it got
        // there, so this watches the count rather than the answer. Restarting
        // the run is always safe - the worst case is sixteen samples drawn
        // twice - and the warning means a stall of this shape can never be
        // silent again.
        // ---------------------------------------------------------------
        function Na__RenderLoop__WatchRefineProgress() {
            const status = Na__RenderLoop__Refiner.getStatus();

            if (!status.enabled || status.converged || !(status.samplesDone > 0)) {
                Na__RenderLoop__RefineSeenSamples = status.samplesDone;       // <-- Nothing in flight; keep the marker honest
                Na__RenderLoop__RefineSeenAt      = 0;
                return;
            }

            const now = performance.now();

            if (status.samplesDone !== Na__RenderLoop__RefineSeenSamples) {   // <-- It moved; the run is healthy
                Na__RenderLoop__RefineSeenSamples = status.samplesDone;
                Na__RenderLoop__RefineSeenAt      = now;
                return;
            }

            if (Na__RenderLoop__RefineSeenAt === 0) {                         // <-- First sighting at this count
                Na__RenderLoop__RefineSeenAt = now;
                return;
            }

            if ((now - Na__RenderLoop__RefineSeenAt) < Na__RenderLoop__NO_PROGRESS_MS) return;

            // THE ROOT CAUSE IS STILL OPEN, so this says everything needed to
            // close it: how far it got, what the refiner was asking for while
            // it sat there, and whether the loop was being held open by
            // something. A stall that reports itself is a stall that gets fixed.
            const pending = Na__RenderLoop__Refiner.getPendingWork();
            console.warn('[TrueVision3D] Progressive refinement stalled at '
                + status.samplesDone + ' of ' + status.sampleCount + '; restarting the run.',
                { wanted    : pending.wanted,
                  delayMs   : pending.delayMs,
                  fps       : Math.round(status.fps),
                  readBuffer : (Na__RenderComposer__Main && Na__RenderComposer__Main.readBuffer)
                      ? Na__RenderComposer__Main.readBuffer.width + 'x' + Na__RenderComposer__Main.readBuffer.height
                      : null,                                                 // <-- A fractional size here is the buffer-rebuild stall
                  pixelRatio : Na__Renderer__Main.getPixelRatio(),
                  dpr        : window.devicePixelRatio,
                  activeReasons : Array.from(Na__RenderLoop__ActiveReasons),
                  trailing  : Na__RenderLoop__OrbitTrailingFrames,
                  held      : Na__RenderLoop__IsPaused(),
                  hidden    : document.hidden });
            Na__RenderLoop__RefineSeenSamples = 0;
            Na__RenderLoop__RefineSeenAt      = 0;
            Na__RenderLoop__Refiner.reset();                                  // <-- Fresh run; RequestRenderOnce would recurse through here
            Na__RenderLoop__ScheduleFrame();
        }
        // ---------------------------------------------------------------

        // SUB FUNCTION | Arm Whatever Comes After This Frame
        // ---------------------------------------------------------------
        // EVERY tick ends here, on every path, which is the whole point of it
        // being its own function. A burst of refinement only stays alive
        // because the tick that ends a chunk asks for the next one, so a tick
        // that returns early - or throws - abandons the burst with no frame
        // pending and no wake-up armed, and nothing ever comes back for it.
        // That is what left the Visual Effects readout frozen part-way through
        // a run, "6 of 16" for ever on a machine fast enough to fit six samples
        // into the first chunk. Arming is now unconditional.
        // ---------------------------------------------------------------
        function Na__RenderLoop__ArmNextFrame(keepRendering) {
            if (document.hidden) return;                                     // <-- visibilitychange re-arms on the way back

            Na__RenderLoop__WatchRefineProgress();                           // <-- Runs on every path, moving or idle

            if (keepRendering) {
                Na__RenderLoop__ScheduleFrame();                             // <-- Something is still moving
                return;
            }

            // SETTLE | The loop is free to idle. Before it does, ask whether the
            // viewport still owes itself samples. delayMs is what is left of the
            // debounce, so the engine sits genuinely idle through it - a run of
            // small nudges never starts and abandons a burst - and then wakes to
            // draw the next chunk. Once converged this asks for nothing and the
            // loop stops exactly as it always did, with the canvas holding the
            // refined image and the GPU switched off.
            const Na__Refine__Pending = Na__RenderLoop__Refiner.getPendingWork();

            if (Na__Refine__Pending.wanted) {
                if (Na__Refine__Pending.delayMs <= 0) {
                    Na__RenderLoop__ScheduleFrame();                         // <-- Mid-burst: straight back for the next chunk
                    return;
                }
                Na__RenderLoop__RefineWakeHandle = window.setTimeout(() => {
                    Na__RenderLoop__RefineWakeHandle = null;
                    Na__RenderLoop__ScheduleFrame();                         // <-- Debounce served; begin refining
                }, Na__Refine__Pending.delayMs);
                return;
            }

            // STRANDED BURST | Nothing was armed, yet a part-finished total is
            // on the canvas. Every legitimate stand-down - a 2D sheet, an engine
            // hold, the tab going away, a camera nudge - throws the total away
            // as it stands down, so a count between one and fifteen with nothing
            // scheduled is a state the refiner should never be able to reach.
            // It costs one wake-up to make it recoverable instead of permanent,
            // and because a resting app always reads zero or converged, this can
            // never turn into a loop that wakes itself for ever.
            const Na__Refine__Status = Na__RenderLoop__Refiner.getStatus();
            if (!Na__Refine__Status.enabled) return;
            if (Na__Refine__Status.converged) return;
            if (!(Na__Refine__Status.samplesDone > 0)) return;

            Na__RenderLoop__RefineWakeHandle = window.setTimeout(() => {
                Na__RenderLoop__RefineWakeHandle = null;
                Na__RenderLoop__RequestRenderOnce();                          // <-- Start the run again rather than leave it half done
            }, Na__RenderLoop__STRANDED_RECOVERY_MS);
        }
        // ---------------------------------------------------------------

        function Na__RenderLoop__Tick(timestamp) {
            Na__RenderLoop__FrameHandle = null;
            Na__RenderLoop__CancelRefineWake();                              // <-- A frame is running; any pending wake-up is spent

            const now     = timestamp || performance.now();                  // <-- Current timestamp
            const deltaMs = now - Na__RenderLoop__PrevTimestamp;             // <-- Time since last frame
            Na__RenderLoop__PrevTimestamp = now;                             // <-- Update previous timestamp

            // A THROWN FRAME MUST NOT STOP THE LOOP. Without this, one bad frame
            // - a pass with no buffer, a model swapped mid-render - takes the
            // whole render loop with it: the tick unwinds before it can ask for
            // another, and the viewport freezes until something else happens to
            // request a redraw. The error is still reported, once per frame.
            let keepRendering = false;
            try {
                keepRendering = Na__RenderLoop__RenderFrame(deltaMs);
            } catch (error) {
                console.error('[TrueVision3D] Render frame failed; the loop carries on:', error);
            } finally {
                Na__InteractiveOverlays__EndFrame();                         // <-- Every path, thrown frames included: no overlay outlives its frame
                Na__RenderLoop__ArmNextFrame(keepRendering);
            }
        }

        window.addEventListener(NA__REQUEST_RENDER_EVENT, Na__RenderLoop__RequestRenderOnce);
        window.addEventListener(NA__REQUEST_ACTIVE_RENDER_EVENT, (event) => {
            Na__RenderLoop__EnableActiveRendering(event.detail && event.detail.reason ? event.detail.reason : 'general');
        });
        window.addEventListener(NA__STOP_ACTIVE_RENDER_EVENT, (event) => {
            Na__RenderLoop__DisableActiveRendering(event.detail && event.detail.reason ? event.detail.reason : 'general');
        });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                Na__RenderLoop__CancelRefineWake();
                Na__RenderLoop__Refiner.suspend();                            // <-- No wake-up timer firing into a backgrounded tab
                return;
            }
            Na__RenderLoop__RequestRenderOnce();
        });

        Na__Controls__Orbit.addEventListener('start', () => {
            Na__RenderLoop__OrbitTrailingFrames = 0;                          // <-- Cancel any pending trail; user is actively interacting
            Na__RenderLoop__EnableActiveRendering('orbit');
        });
        Na__Controls__Orbit.addEventListener('end', () => {
            Na__RenderLoop__DisableActiveRendering('orbit');
            Na__RenderLoop__OrbitTrailingFrames = NA__ORBIT_TRAILING_FRAMES;  // <-- Render a few more frames to let controls.update() settle
            Na__RenderLoop__RequestRenderOnce();
        });
        Na__Controls__Orbit.addEventListener('change', Na__RenderLoop__RequestRenderOnce);

        Na__RenderLoop__RequestRenderOnce();

        // RESIZE HANDLER
        // ---------------------------------------------------------------
        // Attached here, after the model, so a reader who waited at the model
        // gate may have turned the phone, or watched the tab strip appear,
        // with nothing listening: the handler is run once for them below.
        // ---------------------------------------------------------------
        // The 3D view's own box, not the window: it starts under the top bar.
        // @delegate: ./Na__AppCore__ViewportSize__.js
        const Na__AppFlow__OnResize = (width, height) => {
            Na__Camera__Main.aspect = width / height;
            Na__Camera__Main.updateProjectionMatrix();
            Na__Renderer__Main.setSize(width, height, false);                // <-- false: an inline style would pin the box off the stylesheet
            if (Na__RenderComposer__Main && Na__RenderPipeline__State) {
                Na__RenderComposer__Main.setSize(width, height);
                Na__RenderPipeline__State.setDepthPrePassSize(width, height); // <-- Resize depth pre-pass RT
                Na__RenderPipeline__State.setProfileLinesSize(width, height);
                Na__RenderPipeline__State.setAoSize(width, height);          // <-- Update AO resolution uniform
                Na__RenderPipeline__State.setFxaaSize(width, height);        // <-- Update FXAA resolution uniform
            }

            Na__LineResolution__Screen.set(width, height);
            Na__SectionCut__HandleResize(width, height);                     // <-- Fat-line resolution for the cut profiles
            Na__DrawProfile__HandleResize(width, height);                    // <-- Sobel step is in buffer pixels, so it follows the viewport
            // Both 2D cameras keep their own aspect, so both are told - each
            // reprojects its markup only if it is the one on screen.
            Na__FloorPlanMode__HandleResize(width, height);                  // <-- Ortho frustum aspect + markup reprojection
            Na__ElevationMode__HandleResize(width, height);
            Na__RenderLoop__RequestRenderOnce();
        };
        Na__ViewportSize__Watch(Na__AppFlow__OnResize);                      // <-- Runs once now (the gate may have waited: the view as it is now, not as it was when the page opened), then on every change of the box
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | App Flow API
    // ------------------------------------------------------------
    export {
        Na__AppFlow__StartLoadingSequence
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

