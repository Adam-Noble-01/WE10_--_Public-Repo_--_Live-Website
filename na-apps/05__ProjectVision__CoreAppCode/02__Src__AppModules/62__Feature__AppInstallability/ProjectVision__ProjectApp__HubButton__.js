// =============================================================================
// PROJECTVISION - PROJECT HUB BUTTON (INSIDE THE INSTALLED PROJECT APP)
// =============================================================================
//
// FILE       : ProjectVision__ProjectApp__HubButton__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__ProjectApp__HubButton
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : A "Project Hub" button in every app the hub opens, shown only
//              inside the installed project app
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - An installed app has no browser back button, and on iPhone and iPad none
//   at all, so a client who opens TrueVision, Project Admin, IdeaVision or
//   PlanVision from their installed project app needs a way back to the hub.
//   This module adds one small button that opens the project's hub.
// - Shown only when the page runs inside an installed app (Adam's plan,
//   05-Dec-2026), not inside a frame (the Studio), and only with a project in
//   the address. In a browser tab the browser's own back button does the job.
//   Test switch: ?hub-button=on shows it anywhere.
// - ONE TAG PER APP. It loads the project app module and its own stylesheet
//   when the page has not, so each app needs only:
//       <script src=".../ProjectVision__ProjectApp__HubButton__.js"
//               data-hub-button-position="bottom-left"></script>
//   data-hub-button-position : top-left, top-right, bottom-left (default) or
//                              bottom-right, picked per app to clear its UI
//   data-hub-button-offset-x : extra pixels in from the side (optional)
//   data-hub-button-offset-y : extra pixels in from the top or bottom (optional)
//   data-hub-button-layer    : the button's z-index (optional, default 1500:
//                              above an app's header and side bars, below
//                              its dialogs, which should cover it)
// - CLASS NAMES ONLY, NO STYLE ATTRIBUTES: IdeaVision's Content Security
//   Policy (style-src 'self') refuses them. The offsets are written as CSS
//   custom properties through the CSSOM, which that policy allows, and so is
//   the layer.
// - The link opens the hub in the same window, so the app stays one window.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - First build.
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | This Script and Its Neighbours
    // ------------------------------------------------------------
    const HUB_BUTTON_SCRIPT             = document.currentScript || null;                                                           // <-- This script's own tag, read once at load
    const HUB_BUTTON_SCRIPT_URL         = (HUB_BUTTON_SCRIPT && HUB_BUTTON_SCRIPT.src) || '';                                       // <-- Its absolute address
    const HUB_BUTTON_PROJECT_APP_FILE   = 'ProjectVision__Pwa__ProjectApp__.js';                                                    // <-- The project app module, beside this file
    const HUB_BUTTON_STYLESHEET_PATH    = '../../04__Style__AppStylesheets/StyleSheet__HubButton__.css';                            // <-- The hub's stylesheet folder
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Button
    // ------------------------------------------------------------
    const HUB_BUTTON_ROOT_ID            = 'pvHubButton';                                                                            // <-- The button's id
    const HUB_BUTTON_STYLESHEET_ID      = 'pvHubButtonStyles';                                                                      // <-- The stylesheet link's id
    const HUB_BUTTON_LABEL              = 'Project Hub';                                                                            // <-- Visible label
    const HUB_BUTTON_ARIA_LABEL         = 'Back to the Project Hub';                                                                // <-- Screen reader label
    const HUB_BUTTON_POSITIONS          = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];                                 // <-- Corners an app may choose
    const HUB_BUTTON_DEFAULT_POSITION   = 'bottom-left';                                                                            // <-- When the tag names none
    const HUB_BUTTON_TEST_PARAM         = 'hub-button';                                                                             // <-- ?hub-button=on
    const HUB_BUTTON_TEST_ON            = 'on';                                                                                     // <-- The one value that counts
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The House Glyph (static markup, no user data)
    // ------------------------------------------------------------
    const HUB_BUTTON_ICON_SVG           = ''
        + '<svg class="pv-hub-button__icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">'
        + '<path d="M3 9.2 10 3.4l7 5.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'
        + '<path d="M5.2 8v8.6h3.6v-4.8h2.4v4.8h3.6V8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'
        + '</svg>';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Resolve a File Beside This Script
    // ---------------------------------------------------------------
    function ProjectVision__ProjectApp__HubButton__Resolve(relativePath) {
        return new URL(relativePath, HUB_BUTTON_SCRIPT_URL || window.location.href).href;                                           // <-- Absolute, from this script's folder
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Read the Tag's Options
    // ---------------------------------------------------------------
    function ProjectVision__ProjectApp__HubButton__ReadOptions() {
        const dataset       = (HUB_BUTTON_SCRIPT && HUB_BUTTON_SCRIPT.dataset) || {};                                               // <-- data-hub-button-* attributes
        const position      = HUB_BUTTON_POSITIONS.indexOf(dataset.hubButtonPosition) !== -1
            ? dataset.hubButtonPosition                                                                                             // <-- The app's chosen corner
            : HUB_BUTTON_DEFAULT_POSITION;                                                                                          // <-- Default corner
        const layer         = Math.round(Number(dataset.hubButtonLayer));                                                           // <-- A z-index, if the app gave one
        return {
            position        : position,
            offsetX         : Math.max(0, Number(dataset.hubButtonOffsetX) || 0),                                                   // <-- Extra pixels in from the side
            offsetY         : Math.max(0, Number(dataset.hubButtonOffsetY) || 0),                                                   // <-- Extra pixels in from the edge
            layer           : layer > 0 ? layer : null                                                                              // <-- Null keeps the stylesheet's 1500
        };
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Is the Test Switch On
    // ---------------------------------------------------------------
    function ProjectVision__ProjectApp__HubButton__IsTestSwitchOn() {
        try {
            return new URLSearchParams(window.location.search).get(HUB_BUTTON_TEST_PARAM) === HUB_BUTTON_TEST_ON;                   // <-- ?hub-button=on
        } catch (error) {
            return false;                                                                                                           // <-- A malformed query is not a switch
        }
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Load the Project App Module When the Page Has Not
    // ---------------------------------------------------------------
    function ProjectVision__ProjectApp__HubButton__EnsureProjectApp() {
        if (window.ProjectVision__Pwa__ProjectApp) return Promise.resolve(window.ProjectVision__Pwa__ProjectApp);                    // <-- TrueVision loads it in <head>

        return new Promise((resolve) => {
            const scriptElement = document.createElement('script');                                                                 // <-- Same origin, so script-src 'self' allows it
            scriptElement.src   = ProjectVision__ProjectApp__HubButton__Resolve(HUB_BUTTON_PROJECT_APP_FILE);
            scriptElement.addEventListener('load', () => resolve(window.ProjectVision__Pwa__ProjectApp || null));
            scriptElement.addEventListener('error', () => resolve(null));                                                           // <-- No module, no button
            document.head.appendChild(scriptElement);
        });
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Link the Button's Stylesheet Once
    // ---------------------------------------------------------------
    function ProjectVision__ProjectApp__HubButton__EnsureStylesheet() {
        if (document.getElementById(HUB_BUTTON_STYLESHEET_ID)) return;                                                              // <-- Already linked
        const linkElement   = document.createElement('link');                                                                       // <-- Same origin, so style-src 'self' allows it
        linkElement.id      = HUB_BUTTON_STYLESHEET_ID;
        linkElement.rel     = 'stylesheet';
        linkElement.href    = ProjectVision__ProjectApp__HubButton__Resolve(HUB_BUTTON_STYLESHEET_PATH);
        document.head.appendChild(linkElement);
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Should the Button Show on This Page
    // ---------------------------------------------------------------
    function ProjectVision__ProjectApp__HubButton__ShouldShow(projectApp, project) {
        if (!project || !project.projectCode) return false;                                                                         // <-- No project, no hub to go back to
        if (ProjectVision__ProjectApp__HubButton__IsTestSwitchOn()) return true;                                                    // <-- Testing, anywhere
        if (projectApp.isFramed()) return false;                                                                                    // <-- Inside the Studio's frame
        return projectApp.isRunningInstalled();                                                                                     // <-- Only inside the installed app
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Functions
// -----------------------------------------------------------------------------

    // FUNCTION | Add the Button When This Page Should Have One
    // ------------------------------------------------------------
    async function ProjectVision__ProjectApp__HubButton__Mount() {
        if (document.getElementById(HUB_BUTTON_ROOT_ID)) return true;                                                               // <-- Already mounted

        const projectApp    = await ProjectVision__ProjectApp__HubButton__EnsureProjectApp();                                       // <-- The one home of the hub's address
        if (!projectApp) return false;                                                                                              // <-- Module failed to load

        const project       = projectApp.readProjectFromLocation();                                                                 // <-- project, project-folder, year
        if (!ProjectVision__ProjectApp__HubButton__ShouldShow(projectApp, project)) return false;                                   // <-- Not inside the app

        const hubUrl        = projectApp.buildHubUrl(project);                                                                      // <-- This project's hub
        if (!hubUrl) return false;

        ProjectVision__ProjectApp__HubButton__EnsureStylesheet();                                                                   // <-- Styles before the button appears

        const options       = ProjectVision__ProjectApp__HubButton__ReadOptions();                                                  // <-- Corner and offsets
        const linkElement   = document.createElement('a');                                                                          // <-- A plain link: the same window
        linkElement.id      = HUB_BUTTON_ROOT_ID;
        linkElement.className = `pv-hub-button pv-hub-button--${options.position}`;
        linkElement.href    = hubUrl;
        linkElement.title   = HUB_BUTTON_LABEL;
        linkElement.setAttribute('aria-label', HUB_BUTTON_ARIA_LABEL);
        linkElement.innerHTML = `${HUB_BUTTON_ICON_SVG}<span class="pv-hub-button__label">${HUB_BUTTON_LABEL}</span>`;              // <-- Static markup only

        if (options.offsetX) linkElement.style.setProperty('--pv-hub-button-offset-x', `${options.offsetX}px`);                    // <-- CSSOM, allowed by the CSP
        if (options.offsetY) linkElement.style.setProperty('--pv-hub-button-offset-y', `${options.offsetY}px`);
        if (options.layer)   linkElement.style.setProperty('--pv-hub-button-layer', String(options.layer));

        document.body.appendChild(linkElement);                                                                                     // <-- Fixed in its corner
        return true;
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Surface and Bootstrap
// -----------------------------------------------------------------------------

    window.ProjectVision__ProjectApp__HubButton = {
        mount       : ProjectVision__ProjectApp__HubButton__Mount
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => { ProjectVision__ProjectApp__HubButton__Mount(); }, { once: true });     // <-- Wait for <body>
    } else {
        ProjectVision__ProjectApp__HubButton__Mount();                                                                              // <-- DOM already ready
    }

// endregion -------------------------------------------------------------------

})();
