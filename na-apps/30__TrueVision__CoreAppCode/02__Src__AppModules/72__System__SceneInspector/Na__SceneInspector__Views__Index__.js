// =============================================================================
// SCENE INSPECTOR - VIEWS - INDEX
// =============================================================================
//
// FILE       : Na__SceneInspector__Views__Index__.js
// NAMESPACE  : (none: imports only)
// MODULE     : System - Scene Inspector (72__System__SceneInspector)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Loads the chart views, each of which registers itself on import
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - The shell imports this file once (agreed with Coding Monkey 01, 04-Dec-2026), so
//   the shell never lists view files itself. A new view is one more line here.
// - The Tree view is the shell's own and is not listed here.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1
// - First version: Overview, Treemap, Resources, Performance.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Views (each registers itself with Na__SiViews__Register)
    // ------------------------------------------------------------
    import './Na__SceneInspector__View__Overview__.js';
    import './Na__SceneInspector__View__Treemap__.js';
    import './Na__SceneInspector__View__Resources__.js';
    import './Na__SceneInspector__View__Performance__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
