// =============================================================================
// TRUEVISION3D - DEV TOOLS - CAMERA TOOLS WINDOW
// =============================================================================
//
// FILE       : Na__UiFeature__CameraTools__Controls__.js
// NAMESPACE  : Na__CamToolsDev
// MODULE     : System - Dev Tools
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Dev Tools > Camera Tools: dedicated pop-out window uniting
//              Start Camera (Save Camera Settings), Orbit Max Zoom Radius,
//              Default View FOVs, and Asset Cull Distance
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - CONSOLIDATES CAMERA & VIEW LIMITS. Brings the four per-project camera and
//   viewing distance controls into one clean pop-out window (stacked by
//   default, 2-column grid when stretched wide).
// - POPPED OUT BY DEFAULT. Built on Na__DevTools__WindowShell__.js, so it opens
//   in its own movable window on first use and remembers its per-machine screen
//   position and size across reloads and multi-screen setups.
// - Authoring only (Na__DevGate__IsAuthoringEnabled); clients read the saved
//   camera, max distance, FOV and cull overrides without loading this window.
//
// INTEGRATION:
// - Initialised from Index.html in place of separate Save Camera Settings,
//   Orbit Max Zoom Radius (with Asset Cull Distance) and Default View FOVs
//   Dev Tools dropdown items.
// - Markup: #naCameraToolsDevItem and #naCameraToolsDevToggle in Dev Tools.
// @delegate: ./Na__DevTools__WindowShell__.js
// @delegate: ../11__CameraUtils/Na__UiFeature__SaveCameraSettings.js
// @delegate: ../11__CameraUtils/Na__UiFeature__OrbitMaxDistance__DevControls.js
// @delegate: ../11__CameraUtils/Na__UiFeature__ViewModeFov__DevControls.js
// @delegate: ./Na__UiFeature__AssetCullDistance__DevControls.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.38)
// - Initial build: dedicated Camera Tools pop-out window combining Save Camera
//   Settings, Orbit Max Zoom Radius, Default View FOVs, and Asset Cull Distance.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Authoring Gate, Project Code, Units and Shared Window Shell
    // ------------------------------------------------------------
    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';
    import { Na__AppUtils__GetProjectCodeFromUrl } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    import { Na__Math__ConvertUnitsToMm } from '../04__MathUtils/Na__Math__Units.js';
    import { Na__DevShell__Create } from './Na__DevTools__WindowShell__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Consolidated Camera & Viewing Sub-Editors
    // ------------------------------------------------------------
    import { Na__UiFeature__InitializeSaveCameraButton } from '../11__CameraUtils/Na__UiFeature__SaveCameraSettings.js';
    import { Na__UiFeature__InitializeOrbitMaxDistanceDevControls } from '../11__CameraUtils/Na__UiFeature__OrbitMaxDistance__DevControls.js';
    import { Na__UiFeature__InitializeViewModeFovDevControls } from '../11__CameraUtils/Na__UiFeature__ViewModeFov__DevControls.js';
    import { Na__UiFeature__InitializeAssetCullDistanceDevControls } from './Na__UiFeature__AssetCullDistance__DevControls.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup Ids and Window Geometry
    // ------------------------------------------------------------
    const Na__CamToolsDev__ITEM_ID     = 'naCameraToolsDevItem';
    const Na__CamToolsDev__TOGGLE_ID   = 'naCameraToolsDevToggle';
    const Na__CamToolsDev__ROOT_ID     = 'naCameraToolsWindow';
    const Na__CamToolsDev__WINDOW_KEY  = 'CameraTools';
    const Na__CamToolsDev__TITLE       = 'Camera Tools';
    const Na__CamToolsDev__DOCKED_W_PX = 440;
    const Na__CamToolsDev__WINDOW_W_PX = 480;
    const Na__CamToolsDev__WINDOW_H_PX = 820;
    const Na__CamToolsDev__INFO_TEXT   =
        'Controls this project\'s opening camera view, orbit zoom cap, default view FOVs and furniture cull distance '
        + 'in one window. Stretch the window wider for a two-column layout. Window position is remembered automatically for this PC.';
    // ------------------------------------------------------------

    // MODULE VARIABLES | Singleton Guard and Shell Handle
    // ------------------------------------------------------------
    let Na__CamToolsDev__Initialized = false;
    let Na__CamToolsDev__Shell       = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Card DOM Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build a Standard White Card With Uppercase Heading
    // ------------------------------------------------------------
    function Na__CamToolsDev__MakeCard(sectionKey, title) {
        const card = document.createElement('section');
        card.className = 'na-dev-win__section';
        card.setAttribute('data-na-camera-tools', sectionKey);

        const head = document.createElement('h3');
        head.className   = 'na-dev-win__section-head';
        head.textContent = title;
        card.appendChild(head);
        return card;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One Key-Value Readout Row
    // ------------------------------------------------------------
    function Na__CamToolsDev__MakeKvRow(label, valueId) {
        const row = document.createElement('div');
        row.className = 'na-dev-win__kv';

        const key = document.createElement('span');
        key.className   = 'na-dev-win__kv-label';
        key.textContent = label;

        const val = document.createElement('span');
        val.className   = 'na-dev-win__kv-val';
        if (valueId) val.id = valueId;
        val.textContent = '-';

        row.appendChild(key);
        row.appendChild(val);
        return { row, val };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One Number Input Field Row
    // ------------------------------------------------------------
    function Na__CamToolsDev__MakeNumberField(label, inputId, unit, attrs) {
        const row = document.createElement('label');
        row.className = 'na-dev-win__field-row';
        row.setAttribute('for', inputId);

        const text = document.createElement('span');
        text.className   = 'na-dev-win__field-label';
        text.textContent = label;

        const input = document.createElement('input');
        input.type      = 'number';
        input.id        = inputId;
        input.className = 'na-dev-win__field-input';
        if (attrs) {
            if (attrs.min  !== undefined) input.min  = String(attrs.min);
            if (attrs.max  !== undefined) input.max  = String(attrs.max);
            if (attrs.step !== undefined) input.step = String(attrs.step);
        }

        const unitEl = document.createElement('span');
        unitEl.className   = 'na-dev-win__field-unit';
        unitEl.textContent = unit || '';

        row.appendChild(text);
        row.appendChild(input);
        row.appendChild(unitEl);
        return { row, input };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Button Element
    // ------------------------------------------------------------
    function Na__CamToolsDev__MakeButton(id, label, variantClass) {
        const btn = document.createElement('button');
        btn.type        = 'button';
        btn.id          = id;
        btn.className   = 'na-pm-dev__btn' + (variantClass ? ' ' + variantClass : '');
        btn.textContent = label;
        return btn;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a 3D Position Vector in Millimetres
    // ------------------------------------------------------------
    function Na__CamToolsDev__FormatVecMm(vec) {
        if (!vec || !Number.isFinite(vec.x) || !Number.isFinite(vec.y) || !Number.isFinite(vec.z)) return '-';
        const x = Math.round(Na__Math__ConvertUnitsToMm(vec.x));
        const y = Math.round(Na__Math__ConvertUnitsToMm(vec.y));
        const z = Math.round(Na__Math__ConvertUnitsToMm(vec.z));
        return `${x.toLocaleString()}, ${y.toLocaleString()}, ${z.toLocaleString()} mm`;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize the Authoring-Only Camera Tools Window
    // ------------------------------------------------------------
    // context: {
    //   camera, controls, defaultMaxDistanceMm, defaultCullDistanceMm,
    //   masterFovs, showToast
    // }
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeCameraTools(context) {
        if (Na__CamToolsDev__Initialized) return true;
        if (!Na__DevGate__IsAuthoringEnabled()) return false;

        const menuItem = document.getElementById(Na__CamToolsDev__ITEM_ID);
        const toggle   = document.getElementById(Na__CamToolsDev__TOGGLE_ID);
        if (!menuItem || !toggle) return false;

        const opts         = context || {};
        const camera       = opts.camera || null;
        const controls     = opts.controls || null;
        const appShowToast = typeof opts.showToast === 'function' ? opts.showToast : null;

        // MIRRORED TOAST | Show on main 3D view and in this window's footer when popped out
        const showToast = (message, isError) => {
            if (appShowToast) appShowToast(message, isError === true);
            if (Na__CamToolsDev__Shell && Na__CamToolsDev__Shell.isOpen()) {
                Na__CamToolsDev__Shell.say(message, isError === true);
            }
        };

        const sections = document.createElement('div');
        sections.className = 'na-dev-win__sections';

        // CARD 1 | Start Camera (Save Camera Settings)
        const startCard = Na__CamToolsDev__MakeCard('start-camera', 'Start Camera');
        const startNote = document.createElement('p');
        startNote.className   = 'na-dev-win__note';
        startNote.textContent = 'Saves the current 3D view (position, orbit target and FOV) as this project\'s opening camera on R2.';
        startCard.appendChild(startNote);

        const camKvList = document.createElement('div');
        camKvList.className = 'na-dev-win__kv-list';
        const camPosRow    = Na__CamToolsDev__MakeKvRow('Camera', 'naCameraToolsLivePos');
        const camTargetRow = Na__CamToolsDev__MakeKvRow('Target', 'naCameraToolsLiveTarget');
        const camFovRow    = Na__CamToolsDev__MakeKvRow('Vertical FOV', 'naCameraToolsLiveFov');
        camKvList.appendChild(camPosRow.row);
        camKvList.appendChild(camTargetRow.row);
        camKvList.appendChild(camFovRow.row);
        startCard.appendChild(camKvList);

        const startActions = document.createElement('div');
        startActions.className = 'na-dev-win__actions';
        const saveCamBtn = Na__CamToolsDev__MakeButton('naSaveCameraSettingsButton', 'Save Camera Settings', 'na-pm-dev__btn--primary');
        startActions.appendChild(saveCamBtn);
        startCard.appendChild(startActions);

        // CARD 2 | Orbit Max Zoom Radius
        const orbitCard = Na__CamToolsDev__MakeCard('orbit-max', 'Orbit Max Zoom Radius');
        const orbitKvList = document.createElement('div');
        orbitKvList.className = 'na-dev-win__kv-list';
        orbitKvList.appendChild(Na__CamToolsDev__MakeKvRow('Current cap', 'naOrbitMaxDistanceCurrent').row);
        orbitCard.appendChild(orbitKvList);
        orbitCard.appendChild(Na__CamToolsDev__MakeNumberField('Max radius', 'naOrbitMaxDistanceInput', 'mm', { min : 1000, step : 1000 }).row);
        const orbitActions = document.createElement('div');
        orbitActions.className = 'na-dev-win__actions';
        orbitActions.appendChild(Na__CamToolsDev__MakeButton('naOrbitMaxDistanceApply', 'Apply Live', ''));
        orbitActions.appendChild(Na__CamToolsDev__MakeButton('naOrbitMaxDistanceSave', 'Save', 'na-pm-dev__btn--primary'));
        orbitActions.appendChild(Na__CamToolsDev__MakeButton('naOrbitMaxDistanceClear', 'Clear', 'na-pm-dev__btn--danger'));
        orbitCard.appendChild(orbitActions);

        // CARD 3 | Default View FOVs
        const fovCard = Na__CamToolsDev__MakeCard('view-fovs', 'Default View FOVs');
        fovCard.appendChild(Na__CamToolsDev__MakeNumberField('Orbit', 'naViewModeFovOrbitInput', 'deg', { min : 5, max : 120, step : 0.5 }).row);
        fovCard.appendChild(Na__CamToolsDev__MakeNumberField('Walk',  'naViewModeFovWalkInput',  'deg', { min : 5, max : 120, step : 0.5 }).row);
        fovCard.appendChild(Na__CamToolsDev__MakeNumberField('Fly',   'naViewModeFovFlyInput',   'deg', { min : 5, max : 120, step : 0.5 }).row);
        const fovActions = document.createElement('div');
        fovActions.className = 'na-dev-win__actions';
        fovActions.appendChild(Na__CamToolsDev__MakeButton('naViewModeFovApply', 'Apply Live', ''));
        fovActions.appendChild(Na__CamToolsDev__MakeButton('naViewModeFovSave', 'Save', 'na-pm-dev__btn--primary'));
        fovActions.appendChild(Na__CamToolsDev__MakeButton('naViewModeFovClear', 'Clear', 'na-pm-dev__btn--danger'));
        fovCard.appendChild(fovActions);

        // CARD 4 | Asset Cull Distance
        const cullCard = Na__CamToolsDev__MakeCard('asset-cull', 'Asset Cull Distance');
        cullCard.id = 'naAssetCullDistanceSection';
        const cullKvList = document.createElement('div');
        cullKvList.className = 'na-dev-win__kv-list';
        cullKvList.appendChild(Na__CamToolsDev__MakeKvRow('Current', 'naAssetCullDistanceCurrent').row);
        cullKvList.appendChild(Na__CamToolsDev__MakeKvRow('Source',  'naAssetCullDistanceSource').row);
        cullKvList.appendChild(Na__CamToolsDev__MakeKvRow('Items',   'naAssetCullDistanceStats').row);
        cullCard.appendChild(cullKvList);
        cullCard.appendChild(Na__CamToolsDev__MakeNumberField('Furniture distance', 'naAssetCullDistanceInput', 'mm', { min : 1000, step : 1000 }).row);
        const cullActions = document.createElement('div');
        cullActions.className = 'na-dev-win__actions';
        cullActions.appendChild(Na__CamToolsDev__MakeButton('naAssetCullDistanceApply', 'Apply Live', ''));
        cullActions.appendChild(Na__CamToolsDev__MakeButton('naAssetCullDistanceSave', 'Save', 'na-pm-dev__btn--primary'));
        cullActions.appendChild(Na__CamToolsDev__MakeButton('naAssetCullDistanceClear', 'Clear', 'na-pm-dev__btn--danger'));
        cullCard.appendChild(cullActions);

        sections.appendChild(startCard);
        sections.appendChild(orbitCard);
        sections.appendChild(fovCard);
        sections.appendChild(cullCard);

        const refreshCameraReadout = () => {
            camPosRow.val.textContent    = camera ? Na__CamToolsDev__FormatVecMm(camera.position) : '-';
            camTargetRow.val.textContent = controls ? Na__CamToolsDev__FormatVecMm(controls.target) : '-';
            camFovRow.val.textContent    = (camera && Number.isFinite(camera.fov)) ? `${Math.round(camera.fov * 10) / 10} deg` : '-';
        };

        let orbitHandle = null;
        let fovHandle   = null;
        let cullHandle  = null;

        const refreshAll = () => {
            refreshCameraReadout();
            if (orbitHandle && typeof orbitHandle.refresh === 'function') orbitHandle.refresh();
            if (fovHandle   && typeof fovHandle.refresh   === 'function') fovHandle.refresh();
            if (cullHandle  && typeof cullHandle.refresh  === 'function') cullHandle.refresh();
        };

        const shell = Na__DevShell__Create({
            id               : Na__CamToolsDev__ROOT_ID,
            windowKey        : Na__CamToolsDev__WINDOW_KEY,
            title            : Na__CamToolsDev__TITLE,
            side             : 'right',
            dockedWidthPx    : Na__CamToolsDev__DOCKED_W_PX,
            windowWidthPx    : Na__CamToolsDev__WINDOW_W_PX,
            windowHeightPx   : Na__CamToolsDev__WINDOW_H_PX,
            defaultPoppedOut : true,
            wideGrid         : true,
            infoText         : Na__CamToolsDev__INFO_TEXT,
            toggleButton     : toggle,
            showToast        : appShowToast,
            getSubtitle      : () => Na__AppUtils__GetProjectCodeFromUrl() || '',
            onOpen           : refreshAll
        });
        shell.body.appendChild(sections);

        Na__CamToolsDev__Shell       = shell;
        Na__CamToolsDev__Initialized = true;
        menuItem.style.display       = '';

        toggle.addEventListener('click', () => shell.toggle());

        const getHostDocument = () => shell.getDocument();

        // WIRE SUB-EDITORS | Each binds directly to its card so popup adoption keeps every listener live
        Na__UiFeature__InitializeSaveCameraButton(camera, controls, showToast, {
            button : saveCamBtn
        });

        orbitHandle = Na__UiFeature__InitializeOrbitMaxDistanceDevControls({
            controls             : controls,
            defaultMaxDistanceMm : opts.defaultMaxDistanceMm,
            showToast            : showToast,
            container            : orbitCard,
            getHostDocument      : getHostDocument
        });

        fovHandle = Na__UiFeature__InitializeViewModeFovDevControls({
            camera          : camera,
            masterFovs      : opts.masterFovs,
            showToast       : showToast,
            container       : fovCard,
            getHostDocument : getHostDocument
        });

        cullHandle = Na__UiFeature__InitializeAssetCullDistanceDevControls({
            camera                : camera,
            defaultCullDistanceMm : opts.defaultCullDistanceMm,
            showToast             : showToast,
            container             : cullCard,
            getHostDocument       : getHostDocument
        });

        // LIVE READOUT | Update camera coordinates and cull counts while the window is open
        if (controls && typeof controls.addEventListener === 'function') {
            controls.addEventListener('change', () => {
                if (!shell.isOpen()) return;
                refreshCameraReadout();
                if (cullHandle && typeof cullHandle.refreshDisplay === 'function') cullHandle.refreshDisplay();
            });
        }
        window.addEventListener('na-navigation-modes-loaded', () => {
            if (shell.isOpen()) refreshAll();
        });

        refreshAll();
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Camera Tools Window API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeCameraTools
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
