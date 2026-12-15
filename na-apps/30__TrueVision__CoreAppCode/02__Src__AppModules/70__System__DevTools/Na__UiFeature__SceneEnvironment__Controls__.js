// =============================================================================
// TRUEVISION3D - DEV TOOLS - SCENE ENVIRONMENT WINDOW
// =============================================================================
//
// FILE       : Na__UiFeature__SceneEnvironment__Controls__.js
// NAMESPACE  : Na__SceneEnvDev
// MODULE     : System - Dev Tools
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Dev Tools > Scene Environment: dedicated pop-out window uniting
//              Project Lighting (sun, ambient and shadow controls) and North
//              Direction (compass bearing, gizmo and elevation facing preview)
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - UNITES LIGHTING AND NORTH. Project Lighting reads North Direction to report
//   where the sun sits in compass words, so adjusting North beside the sun
//   sliders updates the sun readout live in one window (stacked by default,
//   side-by-side when stretched wide).
// - POPPED OUT BY DEFAULT. Built on Na__DevTools__WindowShell__.js, so it opens
//   in its own movable window on first use and remembers its per-machine screen
//   position and size across reloads and multi-screen setups.
// - Authoring only (Na__DevGate__IsAuthoringEnabled); clients see the saved
//   lighting and north direction without loading this window.
//
// INTEGRATION:
// - Initialised from Index.html in place of separate Project Lighting and North
//   Direction Dev Tools dropdown sections.
// - Markup: #naSceneEnvironmentDevItem and #naSceneEnvironmentDevToggle in Dev
//   Tools.
// @delegate: ./Na__DevTools__WindowShell__.js
// @delegate: ../06__Scene__LightingEffects/Na__Scene__ProjectLighting__DevMenu__.js
// @delegate: ../46__System__NorthDirection/Na__North__DevMenu__Editor__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.36)
// - Initial build: dedicated Scene Environment pop-out window combining Project
//   Lighting and North Direction.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Authoring Gate, Project Code and Shared Window Shell
    // ------------------------------------------------------------
    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';
    import { Na__AppUtils__GetProjectCodeFromUrl } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    import { Na__DevShell__Create } from './Na__DevTools__WindowShell__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Project Lighting and North Direction Sub-Editors
    // ------------------------------------------------------------
    import { Na__ProjLightDev__Initialize } from '../06__Scene__LightingEffects/Na__Scene__ProjectLighting__DevMenu__.js';
    import { Na__North__DevMenu__Initialize } from '../46__System__NorthDirection/Na__North__DevMenu__Editor__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup Ids and Window Geometry
    // ------------------------------------------------------------
    const Na__SceneEnvDev__ITEM_ID        = 'naSceneEnvironmentDevItem';
    const Na__SceneEnvDev__TOGGLE_ID      = 'naSceneEnvironmentDevToggle';
    const Na__SceneEnvDev__ROOT_ID        = 'naSceneEnvironmentWindow';
    const Na__SceneEnvDev__WINDOW_KEY     = 'SceneEnvironment';
    const Na__SceneEnvDev__TITLE          = 'Scene Environment';
    const Na__SceneEnvDev__DOCKED_W_PX    = 440;
    const Na__SceneEnvDev__WINDOW_W_PX    = 500;
    const Na__SceneEnvDev__WINDOW_H_PX    = 860;
    const Na__SceneEnvDev__INFO_TEXT      =
        'Controls this project\'s sun lighting and true north in one window. Moving North updates the sun\'s '
        + 'compass readout and elevation names live. Stretch the window wider to view both sections side by side. '
        + 'Window position is remembered automatically for this PC.';
    // ------------------------------------------------------------

    // MODULE VARIABLES | Singleton Guard and Handles
    // ------------------------------------------------------------
    let Na__SceneEnvDev__Initialized = false;
    let Na__SceneEnvDev__Shell       = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize the Authoring-Only Scene Environment Window
    // ------------------------------------------------------------
    // context: { modelRoot, showToast }
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeSceneEnvironment(context) {
        if (Na__SceneEnvDev__Initialized) return true;
        if (!Na__DevGate__IsAuthoringEnabled()) return false;

        const menuItem = document.getElementById(Na__SceneEnvDev__ITEM_ID);
        const toggle   = document.getElementById(Na__SceneEnvDev__TOGGLE_ID);
        if (!menuItem || !toggle) return false;

        const opts          = context || {};
        const appShowToast  = typeof opts.showToast === 'function' ? opts.showToast : null;
        let lightingHandle  = null;
        let northHandle     = null;
        let lightingVisible = true;
        let northVisible    = true;

        // MIRRORED TOAST | Show on the main 3D view and in this window's footer when popped out
        const showToast = (message, isError) => {
            if (appShowToast) appShowToast(message, isError === true);
            if (Na__SceneEnvDev__Shell && Na__SceneEnvDev__Shell.isOpen()) {
                Na__SceneEnvDev__Shell.say(message, isError === true);
            }
        };

        // SECTIONS | Two crisp cards inside the shell body (2-column when stretched wide)
        const sections = document.createElement('div');
        sections.className = 'na-dev-win__sections';

        const lightingCard = document.createElement('section');
        lightingCard.className = 'na-dev-win__section';
        lightingCard.setAttribute('data-na-scene-env', 'lighting');
        const lightingHead = document.createElement('h3');
        lightingHead.className   = 'na-dev-win__section-head';
        lightingHead.textContent = 'Project Lighting';
        const lightingBody = document.createElement('div');
        lightingBody.id        = 'naProjectLightingDevPanel';
        lightingBody.className = 'na-pm-dev__panel is-open';
        lightingCard.appendChild(lightingHead);
        lightingCard.appendChild(lightingBody);

        const northCard = document.createElement('section');
        northCard.className = 'na-dev-win__section';
        northCard.setAttribute('data-na-scene-env', 'north');
        const northHead = document.createElement('h3');
        northHead.className   = 'na-dev-win__section-head';
        northHead.textContent = 'North Direction';
        const northBody = document.createElement('div');
        northBody.id        = 'naNorthDevPanel';
        northBody.className = 'na-pm-dev__panel is-open';
        northCard.appendChild(northHead);
        northCard.appendChild(northBody);

        sections.appendChild(lightingCard);
        sections.appendChild(northCard);

        const updateMenuVisibility = () => {
            lightingCard.hidden = !lightingVisible;
            northCard.hidden    = !northVisible;
            const anyVisible = lightingVisible || northVisible;
            menuItem.style.display = anyVisible ? '' : 'none';
            if (!anyVisible && Na__SceneEnvDev__Shell && Na__SceneEnvDev__Shell.isOpen()) {
                void Na__SceneEnvDev__Shell.close();
            }
        };

        const shell = Na__DevShell__Create({
            id               : Na__SceneEnvDev__ROOT_ID,
            windowKey        : Na__SceneEnvDev__WINDOW_KEY,
            title            : Na__SceneEnvDev__TITLE,
            side             : 'right',
            dockedWidthPx    : Na__SceneEnvDev__DOCKED_W_PX,
            windowWidthPx    : Na__SceneEnvDev__WINDOW_W_PX,
            windowHeightPx   : Na__SceneEnvDev__WINDOW_H_PX,
            defaultPoppedOut : true,
            wideGrid         : true,
            infoText         : Na__SceneEnvDev__INFO_TEXT,
            toggleButton     : toggle,
            showToast        : appShowToast,
            getSubtitle      : () => Na__AppUtils__GetProjectCodeFromUrl() || '',
            onOpen           : () => {
                if (lightingHandle && typeof lightingHandle.render === 'function') lightingHandle.render();
                if (northHandle && typeof northHandle.onOpen === 'function') northHandle.onOpen();
            },
            onClose          : () => {
                if (northHandle && typeof northHandle.onClose === 'function') northHandle.onClose();
            }
        });
        shell.body.appendChild(sections);

        Na__SceneEnvDev__Shell       = shell;
        Na__SceneEnvDev__Initialized = true;
        menuItem.style.display       = '';

        toggle.addEventListener('click', () => shell.toggle());

        // MOUNT SUB-EDITORS | Project Lighting (sync) and North Direction (async config load)
        const isOpen = () => shell.isOpen();
        const getHostDocument = () => shell.getDocument();

        lightingHandle = Na__ProjLightDev__Initialize({
            container            : lightingBody,
            isOpen,
            getHostDocument,
            showToast,
            onAvailabilityChange : (available) => {
                lightingVisible = available !== false;
                updateMenuVisibility();
            }
        });

        void Promise.resolve(Na__North__DevMenu__Initialize({
            container       : northBody,
            isOpen,
            getHostDocument,
            modelRoot       : opts.modelRoot || null,
            showToast
        })).then((handle) => {
            if (!handle) {
                northVisible = false;
                updateMenuVisibility();
                return;
            }
            northHandle = (typeof handle === 'object') ? handle : null;
            if (shell.isOpen() && northHandle && typeof northHandle.onOpen === 'function') northHandle.onOpen();
        });

        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Environment Window API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeSceneEnvironment
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
