// =============================================================================
// TRUEVISION3D - DEV TOOLS - SCENE INSPECTOR CONTROLS
// =============================================================================
//
// FILE       : Na__UiFeature__SceneInspector__Controls.js
// NAMESPACE  : Na__UiFeature
// MODULE     : SceneInspector Controls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The Dev Tools door to the Scene Inspector: the menu row opens it
// CREATED    : 25-May-2026
//
// DESCRIPTION:
// - The Scene Inspector itself lives in 72__System__SceneInspector (its shell,
//   tree, Selection pane, 3D link and data views). This file is only its door:
//   on an authoring page it loads the inspector and turns the Dev Tools row
//   into its switch; on a reader's page it does nothing at all, so a client
//   never loads, sees or pays for any of it.
// - THE ROW: shut, it opens the inspector (docked on the right, or in its own
//   window when that is where it was last); open in its own window, it brings
//   that window forward; open docked, it closes it.
// - The inspector is loaded as the page starts on authoring pages, so the row's
//   first press can open a window straight away (a browser opens one only in
//   the press itself, never after waiting for a download).
// - Everything the old inspector did keeps a home: Scan is gone (it reads by
//   itself), Hide All is the eye in the tree's header, Restore All is the
//   toolbar's Restore (it shows again only what the inspector hid), Isolate
//   Pair is "Linework follows its mesh" (on by default), the filter
//   is Search, the x N instance rows stay, Copy Tree and Download .txt are in
//   Export beside CSV and JSON.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 1.1.1 (TrueVision3D v2.190.14)
// - Became the door to the new Scene Inspector (72__System__SceneInspector):
//   gated to authoring pages, loads the shell, the Dev Tools row is its switch.
//   The old flyout panel, its markup and its stylesheet are gone.
//
// 06-Jun-2026 - Version 1.1.0
// - Added instance aggregation: sibling nodes sharing a base name
//   (after stripping _IDxxxxxxx suffixes) are collapsed into one row
//   showing ×N count, total triangles, and a shared visibility dot.
//   Applies to both the DOM tree and the exported text log.
// - Added Download .txt button: exports the full concise + full report
//   as a timestamped TrueVision_SceneLog_*.txt file.
//
// 25-May-2026 - Version 1.0.0
// - Ported from ValeVision3D Scene Inspector and adapted for TrueVision.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Authoring Gate
    // ------------------------------------------------------------
    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Row and the Inspector's Shell
    // ------------------------------------------------------------
    const Na__SceneInspector__ToggleId  = 'naSceneInspectorToggle';                // <-- The Dev Tools row
    const Na__SceneInspector__ShellPath = '../72__System__SceneInspector/Na__SceneInspector__Shell__.js';
    const Na__SceneInspector__Log       = '[TrueVision3D] Scene Inspector:';
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Loaded Shell
    // ------------------------------------------------------------
    let Na__SceneInspector__Shell   = null;                                       // <-- The shell module once loaded
    let Na__SceneInspector__Loading = null;                                       // <-- Its promise while loading
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Make the Dev Tools Row the Inspector's Switch (authoring pages only)
    // ------------------------------------------------------------
    // options : { camera, controls, renderer, toast }: the app's own, for the
    // inspector's 3D link (frame, outline, pick).
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeSceneInspector(scene, options) {
        if (!Na__DevGate__IsAuthoringEnabled()) return;                          // <-- A reader loads nothing
        const toggle = document.getElementById(Na__SceneInspector__ToggleId);
        if (!toggle || !scene) return;
        const opts = options || {};

        Na__SceneInspector__Loading = import(Na__SceneInspector__ShellPath)
            .then((shell) => {
                shell.Na__SiShell__Initialize({
                    scene,
                    camera       : opts.camera,
                    controls     : opts.controls,
                    renderer     : opts.renderer,
                    toast        : opts.toast,
                    toggleButton : toggle
                });
                Na__SceneInspector__Shell = shell;
                return shell;
            })
            .catch((error) => {
                console.error(Na__SceneInspector__Log, 'it could not be loaded:', error);
                return null;
            });

        toggle.setAttribute('aria-expanded', 'false');
        toggle.addEventListener('click', () => {
            if (Na__SceneInspector__Shell) { Na__SceneInspector__Shell.Na__SiShell__Toggle(); return; }   // <-- In the press itself: a window may open
            Na__SceneInspector__Loading.then((shell) => { if (shell) shell.Na__SiShell__Toggle(); });  // <-- Pressed before it loaded: it opens docked if a window is refused
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Inspector Door
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeSceneInspector
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
