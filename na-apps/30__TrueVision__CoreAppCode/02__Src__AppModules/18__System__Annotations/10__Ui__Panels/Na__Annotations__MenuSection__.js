// =============================================================================
// TRUEVISION3D - ANNOTATIONS - TOOLS & SETTINGS MENU SECTION
// =============================================================================
//
// FILE       : Na__Annotations__MenuSection__.js
// NAMESPACE  : Na__AnnMenu
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The Annotations section in the Tools & Settings menu: Show Annotations for
//              everyone, and for staff the Annotations panel, which follows the section's fold
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - FURNISHINGS' SECTION (Na__Furnishings__MenuSection__.js) without the transparency slider: a
//   volume's own style says how see-through it is.
// - THE STAFF'S PANEL FOLLOWS THE FOLD. Unfolding Annotations opens the panel on the left, folding
//   it closes it, and closing the panel folds the section. Clients get the one row.
// - SHOW ANNOTATIONS IS HELD FOR THE NEXT SAVE, so every viewer opens the project as it was left.
//
// INTEGRATION:
// - Markup: index.html, ids naAnnotationsMenuItem, naAnnotationsToggle, naAnnotationsPanel and
//   naAnnotationsShowToggle.
// - Shown by ../Na__Annotations__.js, the door.
// - @delegate: ./Na__Annotations__Panel__.js
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/10__Ui__Panels/Na__Annotations__MenuSection__.js 0.0.1 (ValeVision3D v2.99.35)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header, console prefix and one comment apart)
// - Divergences   : none in behaviour. CanCreateAssets is an author on a computer or tablet, so a
//                   client, and an author on a phone, get the Show Annotations row and nothing else.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build, after Na__Furnishings__MenuSection__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup Ids
    // ------------------------------------------------------------
    const Na__AnnMenu__ITEM_ID   = 'naAnnotationsMenuItem';
    const Na__AnnMenu__TOGGLE_ID = 'naAnnotationsToggle';
    const Na__AnnMenu__PANEL_ID  = 'naAnnotationsPanel';
    const Na__AnnMenu__SHOW_ID   = 'naAnnotationsShowToggle';
    const Na__AnnMenu__HUB_ID    = 'naAnnotationsHubPanel';                    // <-- The Annotations panel on the left (Na__Annotations__Panel__.js)
    // ------------------------------------------------------------

    // MODULE VARIABLES | What Has Been Wired
    // ------------------------------------------------------------
    const Na__AnnMenu__State = {
        context  : null,
        wired    : false,
        staffed  : false,
        shell    : null,                                                       // <-- The panel's shell, once this person may add annotations
        data     : null
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Where Every Viewer Starts, and the Row Everyone Gets
// -----------------------------------------------------------------------------

    // FUNCTION | Where Every Viewer Starts on This Project: as It Was Saved
    // ------------------------------------------------------------
    function Na__AnnMenu__StartingState(sceneData) {
        return { shown : !sceneData || sceneData.Annotations__SceneData__ShowByDefault !== false };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hold Show Annotations in the Project's Object, for the Next Save
    // ------------------------------------------------------------
    function Na__AnnMenu__HoldForSave(shown) {
        const data = Na__AnnMenu__State.data;
        const sceneData = data ? data.Na__AnnData__Current() : null;
        if (!sceneData || sceneData.Annotations__SceneData__ShowByDefault === shown) return;
        sceneData.Annotations__SceneData__ShowByDefault = shown;
        data.Na__AnnData__SetDirty(true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Runtime, Started
    // ------------------------------------------------------------
    async function Na__AnnMenu__Runtime() {
        const door = await import('../Na__Annotations__.js');
        await door.Na__Annotations__EnsureStarted();
        return import('../03__System__SceneLayer/Na__Annotations__Runtime__.js');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Wire the Section Once
    // ------------------------------------------------------------
    function Na__AnnMenu__Wire() {
        if (Na__AnnMenu__State.wired) return;
        const toggle = document.getElementById(Na__AnnMenu__TOGGLE_ID);
        const panel  = document.getElementById(Na__AnnMenu__PANEL_ID);
        const show   = document.getElementById(Na__AnnMenu__SHOW_ID);
        if (!toggle || !panel || !show) return;
        Na__AnnMenu__State.wired = true;

        toggle.addEventListener('click', () => {
            panel.classList.toggle('is-open');
            Na__AnnMenu__FollowFold();
        });
        show.addEventListener('change', async () => {
            const runtime = await Na__AnnMenu__Runtime();
            runtime.Na__AnnRun__SetShown(show.checked);
            Na__AnnMenu__HoldForSave(show.checked);
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Staff's Part: the Panel Follows the Fold
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is the Section Unfolded?
    // ------------------------------------------------------------
    function Na__AnnMenu__IsUnfolded() {
        const panel = document.getElementById(Na__AnnMenu__PANEL_ID);
        return !!(panel && panel.classList.contains('is-open'));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open the Annotations Panel
    // ------------------------------------------------------------
    async function Na__AnnMenu__OpenPanel() {
        const context = Na__AnnMenu__State.context;
        try {
            const door = await import('../Na__Annotations__.js');
            await door.Na__Annotations__EnsureStarted();
            const panel = await import('./Na__Annotations__Panel__.js');
            await panel.Na__AnnPanel__Open(context);
            if (!Na__AnnMenu__IsUnfolded()) panel.Na__AnnPanel__Close();       // <-- Folded again while it loaded
        } catch (error) {
            console.warn('[TrueVision3D Annotations] The Annotations panel could not open:', error);
            if (context && context.showToast) context.showToast('The Annotations panel could not open: ' + (error && error.message), true);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Section Was Unfolded or Folded: the Panel Follows
    // ------------------------------------------------------------
    function Na__AnnMenu__FollowFold() {
        const shell = Na__AnnMenu__State.shell;
        if (!shell) return;
        if (Na__AnnMenu__IsUnfolded()) Na__AnnMenu__OpenPanel();
        else shell.Na__AnnShell__Close(Na__AnnMenu__HUB_ID);
    }
    // ------------------------------------------------------------


    // HANDLER | The Panel Closed: Its Section Folds
    // ------------------------------------------------------------
    function Na__AnnMenu__OnPanelClosed(event) {
        const detail = event.detail || {};
        if (detail.id !== Na__AnnMenu__HUB_ID) return;
        const panel = document.getElementById(Na__AnnMenu__PANEL_ID);
        if (panel) panel.classList.remove('is-open');
        const data = Na__AnnMenu__State.data;
        const context = Na__AnnMenu__State.context;
        if (data && data.Na__AnnData__IsDirty() && context && context.showToast) {
            context.showToast('Annotations has unsaved changes. Unfold Annotations in Tools & Settings to save them.', false);
        }
    }
    // ------------------------------------------------------------


    // HANDLER | The Panel Is Opening from Somewhere Else: Its Section Unfolds
    // ------------------------------------------------------------
    function Na__AnnMenu__OnPanelOpening(event) {
        const detail = event.detail || {};
        if (detail.owner !== 'annotations' || detail.side !== 'left') return;
        const panel = document.getElementById(Na__AnnMenu__PANEL_ID);
        if (panel) panel.classList.add('is-open');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Get the Panel Ready for Staff Who May Add Annotations
    // ------------------------------------------------------------
    // The gate only decides what the page offers: the placed-assets file asks it again before each
    // save (TrueVision has no server of its own).
    // ------------------------------------------------------------
    async function Na__AnnMenu__PrepareStaff() {
        if (Na__AnnMenu__State.staffed) return;
        const gate = await import('../../03__AppUtils/Na__AppUtils__DevGate__.js');
        if (!gate.Na__DevGate__CanCreateAssets()) return;
        if (Na__AnnMenu__State.staffed) return;
        Na__AnnMenu__State.staffed = true;

        const context = Na__AnnMenu__State.context;
        const data    = await import('../02__Core__Data/Na__Annotations__SceneData__.js');
        const door    = await import('../Na__Annotations__.js');
        await door.Na__Annotations__EnsureStarted();                           // <-- The panel and the leave-site guard need the layers
        const shell = await import('./Na__Annotations__PanelShell__.js');
        await shell.Na__AnnShell__Prepare(context);
        Na__AnnMenu__State.shell = shell;
        Na__AnnMenu__State.data  = data;
        window.addEventListener(shell.Na__AnnShell__CLOSED_EVENT, Na__AnnMenu__OnPanelClosed);
        window.addEventListener(shell.Na__AnnShell__OPENING_EVENT, Na__AnnMenu__OnPanelOpening);
        if (Na__AnnMenu__IsUnfolded()) Na__AnnMenu__OpenPanel();               // <-- Unfolded before this was ready
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Show the Section, Set to Where This Project Starts
    // ------------------------------------------------------------
    function Na__AnnMenu__Show(context, starting) {
        Na__AnnMenu__State.context = context;
        const item = document.getElementById(Na__AnnMenu__ITEM_ID);
        if (!item) return false;                                               // <-- Markup absent: annotations still draw
        Na__AnnMenu__Wire();
        const show = document.getElementById(Na__AnnMenu__SHOW_ID);
        if (show) show.checked = starting.shown;
        item.style.display = '';
        Na__AnnMenu__PrepareStaff().catch((error) => {
            console.warn('[TrueVision3D Annotations] The staff panel could not be prepared:', error && error.message);
        });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Hide the Section, and Close Anything Opened from It
    // ------------------------------------------------------------
    function Na__AnnMenu__Hide() {
        const item = document.getElementById(Na__AnnMenu__ITEM_ID);
        if (item) item.style.display = 'none';
        const panel = document.getElementById(Na__AnnMenu__PANEL_ID);
        if (panel) panel.classList.remove('is-open');
        if (Na__AnnMenu__State.staffed) {
            import('./Na__Annotations__PanelShell__.js').then((shell) => shell.Na__AnnShell__CloseAll()).catch(() => {});
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Menu Section API
    // ------------------------------------------------------------
    export {
        Na__AnnMenu__HUB_ID,
        Na__AnnMenu__StartingState,
        Na__AnnMenu__Show,
        Na__AnnMenu__Hide
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
