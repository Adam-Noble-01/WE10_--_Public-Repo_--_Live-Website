// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE MEASUREMENTS BOX
// =============================================================================
//
// FILE       : Na__Annotations__VcbBox__.js
// NAMESPACE  : Na__AnnVcbBox
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The small box at the foot of the 3D view that shows the size being drawn, in mm,
//              and takes a typed size, as SketchUp's measurements box (the VCB) does
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - Adam, 11-Dec-2026: "when tool in use add a vcb and make the vcb use mm as units".
// - IT SHOWS, THE TOOL TYPES. Nothing here is a text field: a field would take the keyboard from
//   the model, and SketchUp's box never needs a click. The armed tool is handed every key by the
//   tool host, keeps what has been typed and paints it here. Typed text shows in place of the
//   live size until Enter or Escape.
// - A PAGE ELEMENT, so it never prints in an export.
//
// INTEGRATION:
// - Painted by ./Na__Annotations__VolumeTool__.js and ./Na__Annotations__PushPullTool__.js.
// - Reads what is typed with ../02__Core__Data/Na__Annotations__VcbParse__.js.
// - Styled by ../10__Ui__Panels/Na__Annotations__Styles__.css.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/20__System__Tools/Na__Annotations__VcbBox__.js 0.0.1 (ValeVision3D v2.99.35)
// - Ported on     : 14-Dec-2026 for TrueVision3D v2.190.21
// - Parity        : identical (header and console prefix apart)
// - Divergences   : none in behaviour.
// - Back-port     : n/a (this IS the port).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup, and How Long a Refusal Shows
    // ------------------------------------------------------------
    const Na__AnnVcbBox__ID       = 'naAnnotationsVcb';
    const Na__AnnVcbBox__WRONG_MS = 1600;
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Box
    // ------------------------------------------------------------
    const Na__AnnVcbBox__State = {
        root       : null,
        label      : null,
        value      : null,
        hint       : null,
        wrongTimer : 0
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Put the Box on the Page, Once
    // ------------------------------------------------------------
    function Na__AnnVcbBox__Mount() {
        const state = Na__AnnVcbBox__State;
        if (state.root) return;
        const root = document.createElement('div');
        root.id = Na__AnnVcbBox__ID;
        root.className = 'na-ann-vcb';
        root.hidden = true;
        root.setAttribute('role', 'status');
        state.label = document.createElement('span');
        state.label.className = 'na-ann-vcb__label';
        state.value = document.createElement('span');
        state.value.className = 'na-ann-vcb__value';
        state.hint = document.createElement('span');
        state.hint.className = 'na-ann-vcb__hint';
        root.appendChild(state.label);
        root.appendChild(state.value);
        root.appendChild(state.hint);
        document.body.appendChild(root);
        state.root = root;
    }
    // ------------------------------------------------------------


    // FUNCTION | Show What Is Being Measured
    // ------------------------------------------------------------
    // options: { label, live, typed, hint }. label: what the number is ("Width, Depth"). live: the
    // size the pointer gives, as words ("2400 mm, 1200 mm"). typed: what has been typed so far,
    // shown in its place. hint: a few words on what to do next.
    // ------------------------------------------------------------
    function Na__AnnVcbBox__Paint(options) {
        Na__AnnVcbBox__Mount();
        const state = Na__AnnVcbBox__State;
        const typed = options.typed || '';
        state.root.hidden = false;
        state.label.textContent = options.label || 'Measurements';
        state.value.textContent = typed !== '' ? typed : (options.live || '');
        state.value.classList.toggle('na-ann-vcb__value--typed', typed !== '');
        state.hint.textContent  = options.hint || '';
        state.root.dataset.typed = typed;
        state.root.dataset.live  = options.live || '';
    }
    // ------------------------------------------------------------


    // FUNCTION | Say a Typed Size Was Not Understood
    // ------------------------------------------------------------
    function Na__AnnVcbBox__Wrong(words) {
        Na__AnnVcbBox__Mount();
        const state = Na__AnnVcbBox__State;
        state.root.hidden = false;
        state.hint.textContent = words;
        state.root.classList.add('na-ann-vcb--wrong');
        window.clearTimeout(state.wrongTimer);
        state.wrongTimer = window.setTimeout(() => state.root.classList.remove('na-ann-vcb--wrong'), Na__AnnVcbBox__WRONG_MS);
    }
    // ------------------------------------------------------------


    // FUNCTION | Take the Box Away: No Tool Is Measuring
    // ------------------------------------------------------------
    function Na__AnnVcbBox__Hide() {
        const state = Na__AnnVcbBox__State;
        if (!state.root) return;
        state.root.hidden = true;
        state.root.classList.remove('na-ann-vcb--wrong');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Measurements Box API
    // ------------------------------------------------------------
    export {
        Na__AnnVcbBox__ID,
        Na__AnnVcbBox__Paint,
        Na__AnnVcbBox__Wrong,
        Na__AnnVcbBox__Hide
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
