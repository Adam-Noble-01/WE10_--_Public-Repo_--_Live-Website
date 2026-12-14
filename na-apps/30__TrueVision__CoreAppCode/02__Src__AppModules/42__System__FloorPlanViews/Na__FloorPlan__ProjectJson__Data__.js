// =============================================================================
// TRUEVISION3D - FLOOR PLAN VIEWS - PROJECT DATA
// =============================================================================
//
// FILE       : Na__FloorPlan__ProjectJson__Data__.js
// NAMESPACE  : Na__FpData
// MODULE     : Floor Plan Views - Project Data
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Read, validate, normalise and mutate the per-project floor plan definitions
// CREATED    : 31-Aug-2026
//
// DESCRIPTION:
// - Floor plans are stored NESTED INSIDE the existing
//   PresentationMode__SavedCameraScenes block, under ...__FloorPlans, with a
//   per-scene ...__Scene__FloorPlanId pointing back at them. This mirrors how
//   scene groups were added and is the whole reason the feature needs no
//   change to the three dev-owned key lists that guard the R2 sync path:
//   Na__DevSavedKeys in Na__AppFlow__LoadingSequence.js,
//   DEV_OWNED_PROJECT_DATA_KEYS in CloudflareR2__ModelSync__Main__.py, and
//   TRUEVISION_DEV_OWNED_KEYS in ProjectVision__BuildScript__.py. A new
//   top-level key would have needed all three edited in lockstep, and missing
//   one would let a ProjectVision build silently wipe every floor plan.
// - A floor plan owns a floor DATUM and a CUT OFFSET above it. The cut height
//   is datum + offset, so a plan authored at datum 0 still slices the walls at
//   the standard architectural height rather than skimming the slab.
// - Annotations ride along inside each plan, so every plan cut carries its own
//   independent markup. This module stores them opaquely; the annotations
//   system owns their shape.
// - A plan is a plan OF a building storey - ground floor, first floor, roof -
//   which is a fact no height can state and plenty downstream wants: the
//   drawing title on a sheet first. FloorPlan__StoreyLevel holds a storey's
//   key once somebody has CHOSEN one; until then GetStoreyLevel answers with
//   an educated guess and writes nothing. See Na__FloorPlan__StoreyLevel__.
// - Pure data layer - no DOM, no Three.js, no camera operations.
//
// INTEGRATION:
// - Na__FloorPlan__DevMenu__Editor__ mutates through here, then hands the
//   whole PresentationMode block to Na__CfApi__MergeAndSaveKeys.
// - Na__FloorPlan__ModeController__ reads through here to drive the cut.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 14-Dec-2026 - Version 1.1.1 (TrueVision3D v2.190.23)
// - NormalisePlan is exported, for the live collaboration merge (73): a plan this
//   window has read carries its filled-in defaults, so R2's copy is compared with
//   it normalised the same way, never as a change both sides made. No behaviour change.
//
// 20-Sep-2026 - Version 1.1.0
// - The building storey a plan is a plan of: FloorPlan__StoreyLevel, with
//   GetStoreyLevel (chosen, or guessed from the name and the cut height and
//   never written down), IsStoreyLevelSet, GetStoreyLevelChoices and
//   SetStoreyLevel, which announces STOREY_CHANGED_EVENT.
//
// 31-Aug-2026 - Version 1.0.0
// - Initial implementation for the Floor Plan Builder.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Floor Plan Config Defaults
    // ------------------------------------------------------------
    // @delegate: ./Na__FloorPlan__ConfigState__.js
    // ------------------------------------------------------------
    import {
        Na__FpCfg__GetDatumRangeMm,
        Na__FpCfg__GetCutOffsetMm,
        Na__FpCfg__GetDefaultViewDepthMm,
        Na__FpCfg__GetStoreyLevelSetup,
        Na__FpCfg__FormatLabel
    } from './Na__FloorPlan__ConfigState__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Storey Levels (the list, and the guess for a plan nobody has chosen for)
    // ------------------------------------------------------------
    // @delegate: ./Na__FloorPlan__StoreyLevel__.js
    // ------------------------------------------------------------
    import {
        Na__FpLevel__IsKey,
        Na__FpLevel__Choices,
        Na__FpLevel__Resolve
    } from './Na__FloorPlan__StoreyLevel__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


    // MODULE IMPORTS | The Drawings Block (records moved here in v2.21.0)
    // ------------------------------------------------------------
    // Records used to live nested inside PresentationMode__SavedCameraScenes.
    // They now live in the top-level LayoutEditor__DrawingsData block, and this
    // module reads them from there. The sceneConfig argument is kept on every
    // public function because the SCENE side of the link - which scene shows
    // which drawing - genuinely still lives in the presentation block.
    // @delegate: ../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js
    // ------------------------------------------------------------
    import {
        Na__DrawData__GetFloorPlansArray,
        Na__DrawData__GetClientDimensionsEnabled,
        Na__DrawData__SetClientDimensionsEnabled
    } from '../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js';
    // ------------------------------------------------------------

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | JSON Key Names
    // ------------------------------------------------------------
    // FLOOR_PLANS_KEY is nested inside PresentationMode__SavedCameraScenes,
    // never at the top level of the project document. See the header note.
    // ------------------------------------------------------------
    const Na__FpData__FLOOR_PLANS_KEY   = 'PresentationMode__SavedCameraScenes__FloorPlans';
    const Na__FpData__SCENE_PLAN_ID_KEY = 'PresentationMode__Scene__FloorPlanId';
    const Na__FpData__SCENE_ID_KEY      = 'PresentationMode__Scene__Id';
    const Na__FpData__SCENES_KEY        = 'PresentationMode__SavedCameraScenes__Scenes';
    const Na__FpData__CLIENT_DIMS_KEY   = 'PresentationMode__SavedCameraScenes__ClientDimensionsEnabled';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Floor Plan Record Field Names
    // ------------------------------------------------------------
    const Na__FpData__PLAN_ID           = 'FloorPlan__Id';
    const Na__FpData__PLAN_NAME         = 'FloorPlan__Name';
    const Na__FpData__PLAN_ORDER        = 'FloorPlan__Order';
    const Na__FpData__PLAN_ENABLED      = 'FloorPlan__Enabled';
    const Na__FpData__PLAN_DATUM_MM     = 'FloorPlan__FloorDatumMm';
    const Na__FpData__PLAN_CUT_OFFSET   = 'FloorPlan__CutOffsetMm';
    const Na__FpData__PLAN_VIEW_DEPTH   = 'FloorPlan__ViewDepthMm';
    const Na__FpData__PLAN_SCENE_ID     = 'FloorPlan__SceneId';
    const Na__FpData__PLAN_ZOOM         = 'FloorPlan__CameraZoom';
    const Na__FpData__PLAN_TARGET       = 'FloorPlan__CameraTargetMm';
    const Na__FpData__PLAN_ANNOTATIONS  = 'FloorPlan__Annotations';
    const Na__FpData__PLAN_STOREY       = 'FloorPlan__StoreyLevel';              // <-- A storey's key, ONLY once somebody has chosen one. Absent = still a guess
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Announcement That a Plan's Storey Has Been Chosen
    // ------------------------------------------------------------
    // detail : { planId, key }. The Layout Editor's drawing titles are written
    // from the storey, and no sheet changes when it is chosen.
    // ------------------------------------------------------------
    const Na__FpData__STOREY_CHANGED_EVENT = 'na-floorplan-storey-changed';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Per-Drawing Style Toggles, Exclusions and Linework Asset
    // ------------------------------------------------------------
    // Added 10-Sep-2026 (re-alignment Phase C). Key names and defaults are
    // ValeVision's exactly, so a drawing record is readable by both apps.
    //
    // projectedLinework defaults OFF because the projection is the slow part of
    // opening a drawing, and a record written before the feature existed must
    // not suddenly start baking on load.
    // ------------------------------------------------------------
    const Na__FpData__REC_STYLES   = 'FloorPlan__Styles';
    const Na__FpData__REC_EXCLUDE  = 'FloorPlan__ExcludeCategoryTokens';
    const Na__FpData__REC_LINEWORK = 'FloorPlan__LineworkAsset';

    const Na__FpData__STYLE_KEYS = Object.freeze({
        projectedLinework : 'Styles__ProjectedLinework',
        profileLinework   : 'Styles__ProfileLinework',
        glassOpaque       : 'Styles__GlassOpaque',
        whitecard         : 'Styles__Whitecard',
        hiddenLines       : 'Styles__HiddenLines'
    });
    const Na__FpData__STYLE_DEFAULTS = Object.freeze({
        projectedLinework : false,
        profileLinework   : true,
        glassOpaque       : false,
        whitecard         : true,
        hiddenLines       : false
    });
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Id Formatting
    // ------------------------------------------------------------
    const Na__FpData__ID_PREFIX  = 'FloorPlan_';
    const Na__FpData__ID_PADDING = 3;                                            // <-- FloorPlan_001
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Validation and Normalisation
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is This a Structurally Valid Floor Plan Record?
    // ------------------------------------------------------------
    function Na__FpData__IsValidPlan(plan) {
        if (!plan || typeof plan !== 'object') return false;

        const id   = plan[Na__FpData__PLAN_ID];
        const name = plan[Na__FpData__PLAN_NAME];
        if (!id || typeof id !== 'string')     return false;                     // <-- Id must exist
        if (!name || typeof name !== 'string') return false;                     // <-- Name must exist

        return Number.isFinite(plan[Na__FpData__PLAN_DATUM_MM]);                 // <-- Datum must be numeric
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fill In Any Missing Optional Fields From Config
    // ------------------------------------------------------------
    // Applied on read so a hand-edited or partially written plan still drives
    // a correct cut rather than producing NaN geometry.
    // ------------------------------------------------------------
    function Na__FpData__NormalisePlan(plan, index) {
        const cutOffset = Na__FpCfg__GetCutOffsetMm();

        if (!Number.isFinite(plan[Na__FpData__PLAN_CUT_OFFSET])) {
            plan[Na__FpData__PLAN_CUT_OFFSET] = cutOffset.defaultMm;
        }
        if (!Number.isFinite(plan[Na__FpData__PLAN_ORDER])) {
            plan[Na__FpData__PLAN_ORDER] = index + 1;
        }
        if (typeof plan[Na__FpData__PLAN_ENABLED] !== 'boolean') {
            plan[Na__FpData__PLAN_ENABLED] = true;
        }
        if (!Array.isArray(plan[Na__FpData__PLAN_ANNOTATIONS])) {
            plan[Na__FpData__PLAN_ANNOTATIONS] = [];
        }
        // View depth is deliberately allowed to stay null - that is the
        // ordinary infinite cut downward, not a missing value.
        if (plan[Na__FpData__PLAN_VIEW_DEPTH] !== null
            && !Number.isFinite(plan[Na__FpData__PLAN_VIEW_DEPTH])) {
            plan[Na__FpData__PLAN_VIEW_DEPTH] = null;
        }
        return plan;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Reading Floor Plans
// -----------------------------------------------------------------------------

    // FUNCTION | Get Every Valid Floor Plan, Sorted by Order
    // ------------------------------------------------------------
    // sceneConfig is the PresentationMode__SavedCameraScenes block. Returns a
    // new array of the LIVE plan objects, so mutating a returned plan edits
    // the config the save path will write.
    // ------------------------------------------------------------
    function Na__FpData__GetFloorPlans(sceneConfig) {
        // NO sceneConfig GUARD. The records moved to the top-level drawings
        // block in v2.21.0, so reading them does not need the scene config at
        // all - and callers legitimately pass null. The old guard returned an
        // empty set for every one of them, which read as "this project has no
        // drawings" on a project that had two.

        const raw = Na__DrawData__GetFloorPlansArray();                                    // <-- Top-level drawings block, not the scene config
        if (!Array.isArray(raw)) return [];                                      // <-- A project with no plans reads as an empty set

        return raw
            .filter(Na__FpData__IsValidPlan)
            .map(Na__FpData__NormalisePlan)
            .sort((a, b) => a[Na__FpData__PLAN_ORDER] - b[Na__FpData__PLAN_ORDER]);
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Only the Enabled Floor Plans
    // ------------------------------------------------------------
    function Na__FpData__GetEnabledFloorPlans(sceneConfig) {
        return Na__FpData__GetFloorPlans(sceneConfig)
            .filter((plan) => plan[Na__FpData__PLAN_ENABLED] !== false);
    }
    // ------------------------------------------------------------


    // FUNCTION | Get One Floor Plan by Id
    // ------------------------------------------------------------
    function Na__FpData__GetPlanById(sceneConfig, planId) {
        if (!planId) return null;
        const plans = Na__FpData__GetFloorPlans(sceneConfig);
        for (let i = 0; i < plans.length; i++) {
            if (plans[i][Na__FpData__PLAN_ID] === planId) return plans[i];
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Floor Plan a Scene Drives, If Any
    // ------------------------------------------------------------
    // This is the hook the carousel path uses: an ordinary 3D scene returns
    // null and behaves exactly as it always has.
    // ------------------------------------------------------------
    function Na__FpData__GetPlanForScene(sceneConfig, scene) {
        if (!scene || typeof scene !== 'object') return null;
        const planId = scene[Na__FpData__SCENE_PLAN_ID_KEY];
        if (!planId) return null;
        return Na__FpData__GetPlanById(sceneConfig, planId);
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Scene a Floor Plan Scene?
    // ------------------------------------------------------------
    function Na__FpData__IsFloorPlanScene(scene) {
        return Boolean(scene && typeof scene === 'object' && scene[Na__FpData__SCENE_PLAN_ID_KEY]);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Derived Values
// -----------------------------------------------------------------------------

    // FUNCTION | Compute the Absolute Cut Height of a Plan in Millimetres
    // ------------------------------------------------------------
    // The single place datum and offset are combined. Everything downstream -
    // the clip plane, the camera height, the annotation layer - reads this,
    // so the two-number model can never drift apart.
    // ------------------------------------------------------------
    function Na__FpData__GetCutHeightMm(plan) {
        if (!plan) return null;

        const datum  = Number.isFinite(plan[Na__FpData__PLAN_DATUM_MM])
            ? plan[Na__FpData__PLAN_DATUM_MM]
            : Na__FpCfg__GetDatumRangeMm().defaultMm;
        const offset = Number.isFinite(plan[Na__FpData__PLAN_CUT_OFFSET])
            ? plan[Na__FpData__PLAN_CUT_OFFSET]
            : Na__FpCfg__GetCutOffsetMm().defaultMm;

        return datum + offset;
    }
    // ------------------------------------------------------------


    // FUNCTION | Which Building Storey a Plan Is a Plan Of
    // ------------------------------------------------------------
    // { key, label, title, guessed, from } - the storey somebody chose, or an
    // educated guess from the plan's name and then its cut height. THE GUESS
    // IS NEVER WRITTEN TO THE RECORD: it is worked out here every time, so it
    // follows a plan whose cut is moved, and a record is not changed by being
    // read (the Dev menu holds each open row as a draft and would call that an
    // edit). title is what a drawing title says: "Ground Floor Plan".
    // from is 'set', 'name' or 'height'. Null for no plan.
    // ------------------------------------------------------------
    function Na__FpData__GetStoreyLevel(plan) {
        if (!plan || typeof plan !== 'object') return null;
        return Na__FpLevel__Resolve(
            plan[Na__FpData__PLAN_STOREY],
            plan[Na__FpData__PLAN_NAME],
            Na__FpData__GetCutHeightMm(plan),
            Na__FpCfg__GetStoreyLevelSetup()
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Has Somebody Chosen This Plan's Storey (or is it still a guess)
    // ------------------------------------------------------------
    function Na__FpData__IsStoreyLevelSet(plan) {
        return Boolean(plan) && Na__FpLevel__IsKey(plan[Na__FpData__PLAN_STOREY], Na__FpCfg__GetStoreyLevelSetup());
    }
    // ------------------------------------------------------------


    // FUNCTION | The Storeys to Choose From, in the Order They Are Offered
    // ------------------------------------------------------------
    // [{ key, label }] - Ground floor, First floor, Second floor, Roof plan,
    // Basement level, unless the config says otherwise.
    // ------------------------------------------------------------
    function Na__FpData__GetStoreyLevelChoices() {
        return Na__FpLevel__Choices(Na__FpCfg__GetStoreyLevelSetup());
    }
    // ------------------------------------------------------------


    // FUNCTION | Get a Plan's View Depth in Millimetres (null = infinite)
    // ------------------------------------------------------------
    function Na__FpData__GetViewDepthMm(plan) {
        if (!plan) return null;
        const depth = plan[Na__FpData__PLAN_VIEW_DEPTH];
        return (Number.isFinite(depth) && depth > 0) ? depth : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Get a Plan's Saved Camera Zoom and Pan Target
    // ------------------------------------------------------------
    // Returns null members when the plan has never been framed, which tells
    // the camera module to fit the model bounds instead.
    // ------------------------------------------------------------
    function Na__FpData__GetSavedView(plan) {
        if (!plan) return { zoom: null, targetXMm: null, targetZMm: null };

        const target = plan[Na__FpData__PLAN_TARGET];
        const zoom   = plan[Na__FpData__PLAN_ZOOM];

        return {
            zoom      : Number.isFinite(zoom) && zoom > 0 ? zoom : null,
            targetXMm : (target && Number.isFinite(target.PosX)) ? target.PosX : null,
            targetZMm : (target && Number.isFinite(target.PosZ)) ? target.PosZ : null
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Store a Plan's Camera Zoom and Pan Target
    // ------------------------------------------------------------
    function Na__FpData__SetSavedView(plan, zoom, targetXMm, targetZMm) {
        if (!plan) return false;
        if (Number.isFinite(zoom) && zoom > 0) plan[Na__FpData__PLAN_ZOOM] = zoom;
        if (Number.isFinite(targetXMm) && Number.isFinite(targetZMm)) {
            plan[Na__FpData__PLAN_TARGET] = {
                PosX : Math.round(targetXMm),
                PosZ : Math.round(targetZMm)
            };
        }
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Mutating Floor Plans
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Ensure the Floor Plans Array Exists on the Block
    // ------------------------------------------------------------
    function Na__FpData__EnsureArray(sceneConfig) {
        return Na__DrawData__GetFloorPlansArray();                                         // <-- Live array from the drawings block
    }
    // ------------------------------------------------------------


    // FUNCTION | Allocate the Next Free Floor Plan Id
    // ------------------------------------------------------------
    // Scans for the highest numeric suffix in use rather than counting, so
    // deleting a middle plan never causes an id collision.
    // ------------------------------------------------------------
    function Na__FpData__NextPlanId(sceneConfig) {
        const plans = Na__FpData__GetFloorPlans(sceneConfig);
        let highest = 0;

        for (let i = 0; i < plans.length; i++) {
            const id = plans[i][Na__FpData__PLAN_ID];
            if (typeof id !== 'string' || !id.startsWith(Na__FpData__ID_PREFIX)) continue;
            const parsed = parseInt(id.slice(Na__FpData__ID_PREFIX.length), 10);
            if (Number.isFinite(parsed) && parsed > highest) highest = parsed;
        }

        return Na__FpData__ID_PREFIX + String(highest + 1).padStart(Na__FpData__ID_PADDING, '0');
    }
    // ------------------------------------------------------------


    // FUNCTION | Create and Append a New Floor Plan
    // ------------------------------------------------------------
    // options: { name, floorDatumMm, cutOffsetMm, viewDepthMm }. Anything
    // omitted falls back to the config default.
    // ------------------------------------------------------------
    function Na__FpData__CreatePlan(sceneConfig, options) {
        const array = Na__FpData__EnsureArray(sceneConfig);
        if (!array) return null;

        const opts       = options || {};
        const datumRange = Na__FpCfg__GetDatumRangeMm();
        const cutOffset  = Na__FpCfg__GetCutOffsetMm();
        const planId     = Na__FpData__NextPlanId(sceneConfig);
        const order      = array.length + 1;

        const plan = {};
        plan[Na__FpData__PLAN_ID]          = planId;
        plan[Na__FpData__PLAN_NAME]        = (typeof opts.name === 'string' && opts.name.trim().length > 0)
            ? opts.name.trim()
            : Na__FpCfg__FormatLabel('NewPlanNameFormat', 'Floor Plan {index}', { index: order });
        plan[Na__FpData__PLAN_ORDER]       = order;
        plan[Na__FpData__PLAN_ENABLED]     = true;
        plan[Na__FpData__PLAN_DATUM_MM]    = Number.isFinite(opts.floorDatumMm) ? opts.floorDatumMm : datumRange.defaultMm;
        plan[Na__FpData__PLAN_CUT_OFFSET]  = Number.isFinite(opts.cutOffsetMm)  ? opts.cutOffsetMm  : cutOffset.defaultMm;
        plan[Na__FpData__PLAN_VIEW_DEPTH]  = Number.isFinite(opts.viewDepthMm) && opts.viewDepthMm > 0
            ? opts.viewDepthMm
            : Na__FpCfg__GetDefaultViewDepthMm();
        plan[Na__FpData__PLAN_SCENE_ID]    = null;                               // <-- Linked when the scene is created
        plan[Na__FpData__PLAN_ANNOTATIONS] = [];

        array.push(plan);
        return plan;
    }
    // ------------------------------------------------------------


    // FUNCTION | Delete a Floor Plan and Unlink Its Scene
    // ------------------------------------------------------------
    // Returns the id of the scene that should be removed alongside it, or
    // null. The caller owns scene deletion so scene ordering stays in one
    // place rather than being split across two modules.
    // ------------------------------------------------------------
    function Na__FpData__DeletePlan(sceneConfig, planId) {
        const array = Na__FpData__EnsureArray(sceneConfig);
        if (!array) return null;

        let orphanedSceneId = null;
        for (let i = 0; i < array.length; i++) {
            if (array[i][Na__FpData__PLAN_ID] !== planId) continue;
            orphanedSceneId = array[i][Na__FpData__PLAN_SCENE_ID] || null;
            array.splice(i, 1);
            break;
        }

        Na__FpData__RenumberOrder(sceneConfig);
        return orphanedSceneId;
    }
    // ------------------------------------------------------------


    // FUNCTION | Rewrite Order to a Clean 1..n Sequence
    // ------------------------------------------------------------
    function Na__FpData__RenumberOrder(sceneConfig) {
        const plans = Na__FpData__GetFloorPlans(sceneConfig);
        for (let i = 0; i < plans.length; i++) plans[i][Na__FpData__PLAN_ORDER] = i + 1;
    }
    // ------------------------------------------------------------


    // FUNCTION | Choose a Plan's Storey, or Hand It Back to the Guess
    // ------------------------------------------------------------
    // key is one of GetStoreyLevelChoices; nothing (null, '') takes the choice
    // off the record, and the plan is guessed again. A key that names no
    // storey is refused and the record left alone. Announced at once, saved or
    // not, so a drawing title on an open sheet follows the dropdown - the save
    // is whoever is editing the plan's. Returns true when the record changed.
    // ------------------------------------------------------------
    function Na__FpData__SetStoreyLevel(plan, key) {
        if (!plan || typeof plan !== 'object') return false;

        const wanted = (typeof key === 'string') ? key.trim().toLowerCase() : '';
        if (wanted !== '' && !Na__FpLevel__IsKey(wanted, Na__FpCfg__GetStoreyLevelSetup())) return false;

        const held = (typeof plan[Na__FpData__PLAN_STOREY] === 'string') ? plan[Na__FpData__PLAN_STOREY] : '';
        if (held === wanted) return false;                                       // <-- Nothing to say

        if (wanted === '') delete plan[Na__FpData__PLAN_STOREY];                 // <-- Absent, never '': absent is what "still a guess" looks like
        else plan[Na__FpData__PLAN_STOREY] = wanted;

        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
            window.dispatchEvent(new CustomEvent(Na__FpData__STOREY_CHANGED_EVENT, {
                detail : { planId : plan[Na__FpData__PLAN_ID] || null, key : wanted }
            }));
        }
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Link a Floor Plan to the Scene That Displays It
    // ------------------------------------------------------------
    // Writes both directions at once so the pair can never half-exist.
    // ------------------------------------------------------------
    function Na__FpData__LinkPlanToScene(plan, scene) {
        if (!plan || !scene) return false;
        plan[Na__FpData__PLAN_SCENE_ID]      = scene[Na__FpData__SCENE_ID_KEY];
        scene[Na__FpData__SCENE_PLAN_ID_KEY] = plan[Na__FpData__PLAN_ID];
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Find the Scene a Floor Plan Is Displayed By
    // ------------------------------------------------------------
    function Na__FpData__FindSceneForPlan(sceneConfig, plan) {
        if (!sceneConfig || !plan) return null;
        const scenes = sceneConfig[Na__FpData__SCENES_KEY];
        if (!Array.isArray(scenes)) return null;

        const planId = plan[Na__FpData__PLAN_ID];
        for (let i = 0; i < scenes.length; i++) {
            if (scenes[i] && scenes[i][Na__FpData__SCENE_PLAN_ID_KEY] === planId) return scenes[i];
        }
        return null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Client Measuring Grant
// -----------------------------------------------------------------------------

    // FUNCTION | May Clients Measure on This Project?
    // ------------------------------------------------------------
    // Nested inside the PresentationMode block like everything else here, so
    // the grant rides the existing R2 dev-key path and needs no new top-level
    // key. Absent reads as OFF: a project nobody has considered never exposes
    // the tool.
    // ------------------------------------------------------------
    function Na__FpData__GetClientDimensionsEnabled(sceneConfig) {
        return Na__DrawData__GetClientDimensionsEnabled();                                 // <-- Migrated with the records in v2.21.0
    }
    // ------------------------------------------------------------


    // FUNCTION | Grant or Withhold Client Measuring for This Project
    // ------------------------------------------------------------
    function Na__FpData__SetClientDimensionsEnabled(sceneConfig, enabled) {
        return Na__DrawData__SetClientDimensionsEnabled(enabled === true);                 // <-- Migrated with the records in v2.21.0
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API - Annotations Storage
// -----------------------------------------------------------------------------

    // FUNCTION | Get a Plan's Annotation Array (Live Reference)
    // ------------------------------------------------------------
    // Stored opaquely: the annotations system owns the item shape, this
    // module only guarantees the array exists and is persisted.
    // ------------------------------------------------------------
    function Na__FpData__GetAnnotations(plan) {
        if (!plan) return [];
        if (!Array.isArray(plan[Na__FpData__PLAN_ANNOTATIONS])) {
            plan[Na__FpData__PLAN_ANNOTATIONS] = [];
        }
        return plan[Na__FpData__PLAN_ANNOTATIONS];
    }
    // ------------------------------------------------------------


    // FUNCTION | Replace a Plan's Annotation Array Wholesale
    // ------------------------------------------------------------
    function Na__FpData__SetAnnotations(plan, annotations) {
        if (!plan) return false;
        plan[Na__FpData__PLAN_ANNOTATIONS] = Array.isArray(annotations) ? annotations : [];
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Styles, Exclusions and the Baked Linework Asset (Phase C)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Fill In Every Style Key on a Record
    // ------------------------------------------------------------
    // Mutates the record so the defaults are written on first read. A record
    // that keeps returning defaults without storing them would silently change
    // behaviour the first time an unrelated save happened to persist them.
    // ------------------------------------------------------------
    function Na__FpData__NormaliseStyles(plan) {
        let styles = plan[Na__FpData__REC_STYLES];
        if (!styles || typeof styles !== 'object') {
            styles = {};
            plan[Na__FpData__REC_STYLES] = styles;
        }
        Object.keys(Na__FpData__STYLE_KEYS).forEach((name) => {
            const key = Na__FpData__STYLE_KEYS[name];
            if (typeof styles[key] !== 'boolean') styles[key] = Na__FpData__STYLE_DEFAULTS[name];
        });
        return styles;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read a Record's Style Toggles as Plain Flags
    // ------------------------------------------------------------
    function Na__FpData__GetStyles(plan) {
        const flags = Object.assign({}, Na__FpData__STYLE_DEFAULTS);
        if (!plan) return flags;
        const styles = Na__FpData__NormaliseStyles(plan);
        Object.keys(Na__FpData__STYLE_KEYS).forEach((name) => {
            flags[name] = styles[Na__FpData__STYLE_KEYS[name]] === true;
        });
        return flags;
    }
    // ------------------------------------------------------------


    // FUNCTION | Set One Style Toggle by Its Flag Name
    // ------------------------------------------------------------
    function Na__FpData__SetStyle(plan, name, enabled) {
        if (!plan || !Na__FpData__STYLE_KEYS[name]) return false;
        Na__FpData__NormaliseStyles(plan)[Na__FpData__STYLE_KEYS[name]] = (enabled === true);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read a Record's Category Exclusion Tokens
    // ------------------------------------------------------------
    // null means "use the AppConfig default list", which is not the same as an
    // empty array, which means "exclude nothing". Returns a COPY, so a caller
    // filtering the list cannot quietly edit the saved record.
    // ------------------------------------------------------------
    function Na__FpData__GetExcludeTokens(plan) {
        if (!plan) return null;
        const tokens = plan[Na__FpData__REC_EXCLUDE];
        return Array.isArray(tokens) ? tokens.slice() : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Set the Exclusion Tokens (null Restores the Default List)
    // ------------------------------------------------------------
    function Na__FpData__SetExcludeTokens(plan, tokens) {
        if (!plan) return false;
        plan[Na__FpData__REC_EXCLUDE] = Array.isArray(tokens) ? tokens.slice() : null;
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Baked Linework Asset Reference
    // ------------------------------------------------------------
    function Na__FpData__GetLineworkAsset(plan) {
        if (!plan) return null;
        const asset = plan[Na__FpData__REC_LINEWORK];
        return (asset && typeof asset === 'object') ? asset : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Write the Baked Linework Asset Reference (null Clears It)
    // ------------------------------------------------------------
    function Na__FpData__SetLineworkAsset(plan, asset) {
        if (!plan) return false;
        plan[Na__FpData__REC_LINEWORK] = (asset && typeof asset === 'object') ? asset : null;
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Floor Plan Project Data API
    // ------------------------------------------------------------
    export {
        Na__FpData__NormalisePlan,
        Na__FpData__GetStyles,
        Na__FpData__SetStyle,
        Na__FpData__GetExcludeTokens,
        Na__FpData__SetExcludeTokens,
        Na__FpData__GetLineworkAsset,
        Na__FpData__SetLineworkAsset,
        Na__FpData__FLOOR_PLANS_KEY,
        Na__FpData__SCENE_PLAN_ID_KEY,
        Na__FpData__GetFloorPlans,
        Na__FpData__GetEnabledFloorPlans,
        Na__FpData__GetPlanById,
        Na__FpData__GetPlanForScene,
        Na__FpData__IsFloorPlanScene,
        Na__FpData__GetCutHeightMm,
        Na__FpData__STOREY_CHANGED_EVENT,
        Na__FpData__GetStoreyLevel,
        Na__FpData__IsStoreyLevelSet,
        Na__FpData__GetStoreyLevelChoices,
        Na__FpData__SetStoreyLevel,
        Na__FpData__GetViewDepthMm,
        Na__FpData__GetSavedView,
        Na__FpData__SetSavedView,
        Na__FpData__NextPlanId,
        Na__FpData__CreatePlan,
        Na__FpData__DeletePlan,
        Na__FpData__RenumberOrder,
        Na__FpData__LinkPlanToScene,
        Na__FpData__FindSceneForPlan,
        Na__FpData__GetClientDimensionsEnabled,
        Na__FpData__SetClientDimensionsEnabled,
        Na__FpData__GetAnnotations,
        Na__FpData__SetAnnotations
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
