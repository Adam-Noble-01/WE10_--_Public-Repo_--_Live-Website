// =============================================================================
// PROJECTVISION - PWA PROJECT CONTEXT
// =============================================================================
//
// FILE       : ProjectVision__Pwa__ProjectContext__.js
// NAMESPACE  : ProjectVision
// MODULE     : ProjectVision__Pwa__ProjectContext
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Which project this hub page is for, as the installer sees it
// CREATED    : 05-Dec-2026
//
// DESCRIPTION:
// - Synchronous, in <head>: read from the page's own address before the
//   browser asks whether the page is installable. The name comes from the
//   project folder ("JW02__JugglesJoint" becomes "Juggles Joint"), the same
//   rule TrueVision follows (ProjectVision__Pwa__ProjectApp says why).
// - Once the master index has loaded, the hub calls setProjectData() with the
//   project's folder and year (and its index name, used only when there is no
//   folder); the manifest builder then injects or rebuilds the manifest, so the
//   start address carries all three.
// - The storage key is the project code alone, like the app's identity:
//   declining on one project never silences another.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 05-Dec-2026 - Version 1.0.0 (ProjectVision v0.5.7)
// - First build, after TrueVision3D's TrueVision__Pwa__ProjectContext__.js
//   (version 1.0.0).
//
// =============================================================================

(function () {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    const PROJECT_CONTEXT_PRODUCT_NAME      = 'Project Vision';                                                                     // <-- Used when no project is known
    const PROJECT_CONTEXT_GENERIC_KEY       = 'no-project';                                                                         // <-- Storage namespace with no project

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    let ProjectVision__Pwa__ProjectContext__Snapshot     = null;                                                                    // <-- Cached descriptor, rebuilt on demand
    let ProjectVision__Pwa__ProjectContext__FromIndex    = {                                                                        // <-- What the master index supplied
        projectName     : null,
        projectFolder   : null,
        projectYear     : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building the Descriptor
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Shared Project App Module, or Null
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__ProjectContext__ProjectApp() {
        return window.ProjectVision__Pwa__ProjectApp || null;                                                                       // <-- Loaded first in <head>
    }
    // ---------------------------------------------------------------


    // HELPER FUNCTION | Build the Descriptor from the Address and the Index
    // ---------------------------------------------------------------
    function ProjectVision__Pwa__ProjectContext__BuildSnapshot() {
        const projectApp    = ProjectVision__Pwa__ProjectContext__ProjectApp();                                                     // <-- Shared module
        const fromAddress   = projectApp ? projectApp.readProjectFromLocation() : { projectCode: null, projectFolder: null, yearCode: null };
        const fromIndex     = ProjectVision__Pwa__ProjectContext__FromIndex;                                                        // <-- Index values, once loaded

        const projectCode   = fromAddress.projectCode;                                                                              // <-- The code always comes from the address
        const projectFolder = fromAddress.projectFolder || fromIndex.projectFolder;                                                 // <-- The address wins, as on the hub
        const yearCode      = fromAddress.yearCode || fromIndex.projectYear;                                                        // <-- The address wins, as on the hub
        const givenName     = fromIndex.projectName || null;                                                                        // <-- The index's name, used only without a folder

        const identity      = projectApp && projectCode
            ? projectApp.buildIdentity({ projectCode, projectFolder, yearCode, displayName: givenName })                            // <-- The project app's identity
            : null;

        return {
            hasProject      : Boolean(identity),
            projectCode     : projectCode,
            projectFolder   : projectFolder,
            yearCode        : yearCode,
            projectKey      : identity ? identity.projectCode : PROJECT_CONTEXT_GENERIC_KEY,                                         // <-- One storage namespace per code
            displayName     : identity ? identity.displayName : null,
            appName         : identity ? identity.appName : PROJECT_CONTEXT_PRODUCT_NAME,
            shortName       : identity ? identity.shortName : PROJECT_CONTEXT_PRODUCT_NAME,
            identity        : identity                                                                                              // <-- Null with no valid project
        };
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Functions
// -----------------------------------------------------------------------------

    // FUNCTION | The Current Descriptor
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectContext__Get() {
        if (!ProjectVision__Pwa__ProjectContext__Snapshot) {
            ProjectVision__Pwa__ProjectContext__Snapshot = ProjectVision__Pwa__ProjectContext__BuildSnapshot();                      // <-- Build once, reuse
        }
        return ProjectVision__Pwa__ProjectContext__Snapshot;
    }
    // ---------------------------------------------------------------


    // FUNCTION | Take the Project's Real Name, Folder and Year from the Index
    // ------------------------------------------------------------
    // Returns true when anything changed, so the caller rebuilds the manifest.
    function ProjectVision__Pwa__ProjectContext__SetProjectData(projectData) {
        const supplied      = projectData || {};                                                                                    // <-- Tolerate a missing record
        const nextValues    = {
            projectName     : String(supplied.projectName || '').trim() || null,
            projectFolder   : String(supplied.projectFolder || '').trim() || null,
            projectYear     : /^[0-9]{2}$/.test(String(supplied.projectYear || '').trim()) ? String(supplied.projectYear).trim() : null
        };
        const current       = ProjectVision__Pwa__ProjectContext__FromIndex;                                                        // <-- What is in force now
        const changed       = nextValues.projectName   !== current.projectName
                           || nextValues.projectFolder !== current.projectFolder
                           || nextValues.projectYear   !== current.projectYear;
        if (!changed) return false;                                                                                                 // <-- Nothing new

        ProjectVision__Pwa__ProjectContext__FromIndex  = nextValues;                                                                // <-- Store the index's values
        ProjectVision__Pwa__ProjectContext__Snapshot   = null;                                                                      // <-- Invalidate the cache
        return true;
    }
    // ---------------------------------------------------------------


    // FUNCTION | The Project's Hub Address (the App's Start Address)
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectContext__GetLaunchUrl() {
        const identity      = ProjectVision__Pwa__ProjectContext__Get().identity;                                                   // <-- Null with no project
        return identity ? identity.startUrl : window.location.href;                                                                 // <-- Degrade to the current page
    }
    // ---------------------------------------------------------------


    // FUNCTION | The Storage Key for This Project
    // ------------------------------------------------------------
    function ProjectVision__Pwa__ProjectContext__GetStorageKey() {
        return ProjectVision__Pwa__ProjectContext__Get().projectKey;                                                                // <-- Stable per-project token
    }
    // ---------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Surface
// -----------------------------------------------------------------------------

    window.ProjectVision__Pwa__ProjectContext = {
        get                 : ProjectVision__Pwa__ProjectContext__Get,
        setProjectData      : ProjectVision__Pwa__ProjectContext__SetProjectData,
        getLaunchUrl        : ProjectVision__Pwa__ProjectContext__GetLaunchUrl,
        getStorageKey       : ProjectVision__Pwa__ProjectContext__GetStorageKey
    };

// endregion -------------------------------------------------------------------

})();
