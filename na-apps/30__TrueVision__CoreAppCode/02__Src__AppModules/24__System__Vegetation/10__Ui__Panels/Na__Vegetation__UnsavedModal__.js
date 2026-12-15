// =============================================================================
// TRUEVISION3D - VEGETATION - UNSAVED CHANGES MODAL
// =============================================================================
//
// FILE       : Na__Vegetation__UnsavedModal__.js
// NAMESPACE  : Na__VegModal
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Custom in-app modal warning when closing the Vegetation menu or
//              leaving the model with unsaved vegetation changes, letting the
//              user save directly from the modal before proceeding
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "warn when closing the menu that changes have not been
//   saved would you like to save? using a custom model to stop users
//   accidentally not commiting their changes when leaving the menu / model
//   (show the same model if they use the breadcrumbs to go back)".
// - WORKS IN BOTH WINDOWS. A popped-out Vegetation panel lives in its own OS
//   window, so options.hostDocument opens the modal inside whichever document
//   the user is looking at (the pop-out window when clicking Close there, or
//   the main page when docked, folding from Tools & Settings, closing the OS
//   pop-out window, or clicking the Project Hub / breadcrumb back link).
// - SAVES INLINE. Pressing Save & Close / Save & Leave / Save Changes runs the
//   caller's onSave() while keeping the modal open in a Saving... state with
//   buttons disabled and Escape/backdrop paused. If saving fails, the error
//   shows inside the modal and the user stays put without losing any work.
// - THREE ANSWERS:
//     'saved'    - changes were saved cleanly; caller proceeds to close / leave
//     'discard'  - user explicitly chose to close / leave without saving
//     'cancel'   - user cancelled (or pressed Escape / backdrop) and stays put
// - SAFE KEYBOARD DEFAULTS: Escape cancels; Enter activates the focused button
//   (Save is focused by default, never Discard). Capture-phase keydown stops
//   propagation so 3D model and panel hotkeys never fire behind the modal.
//
// INTEGRATION:
// - Used by ./Na__Vegetation__PanelShell__.js for Close, Tools & Settings fold,
//   OS pop-out window close, and Project Hub / breadcrumb leave guards.
// - Styled by ./Na__Vegetation__Styles__Panels__.css (.na-veg-modal*).
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 24__System__Vegetation/10__Ui__Panels/Na__Vegetation__UnsavedModal__.js (ValeVision3D v2.99.51)
// - Ported on     : 15-Dec-2026 for TrueVision3D v2.190.43
// - Parity        : verbatim (header banner apart)
// - Divergences   : none in behaviour.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.0.0 (TrueVision3D v2.190.43, ValeVision3D v2.99.51)
// - Initial port: custom unsaved vegetation changes modal supporting docked
//   panels, popped-out windows and Project Hub / breadcrumb leave navigation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Modal Root Id and Copy per Context
    // ------------------------------------------------------------
    const Na__VegModal__ROOT_ID = 'naVegUnsavedModal';
    const Na__VegModal__COPY = {
        'close-menu' : {
            title        : 'Unsaved Vegetation Changes',
            message      : 'Your vegetation changes have not been saved yet. Would you like to save them before closing the Vegetation menu?',
            saveLabel    : 'Save & Close',
            discardLabel : 'Close Without Saving',
            cancelLabel  : 'Cancel'
        },
        'os-close' : {
            title        : 'Unsaved Vegetation Changes',
            message      : 'You closed the Vegetation window with unsaved changes. Would you like to save them now?',
            saveLabel    : 'Save Changes',
            discardLabel : 'Close Without Saving',
            cancelLabel  : 'Keep Editing'
        },
        'leave-model' : {
            title        : 'Unsaved Vegetation Changes',
            message      : 'Your vegetation changes have not been saved yet. Would you like to save them before leaving this model?',
            saveLabel    : 'Save & Leave',
            discardLabel : 'Leave Without Saving',
            cancelLabel  : 'Cancel'
        }
    };
    // ------------------------------------------------------------

    // MODULE VARIABLES | Currently Open Modal Closer (Single Instance)
    // ------------------------------------------------------------
    let Na__VegModal__ActiveRoot  = null;
    let Na__VegModal__ActiveClose = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Modal Construction Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Make an Element in the Target Document
    // ------------------------------------------------------------
    function Na__VegModal__El(doc, tag, className, text) {
        const el = doc.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Warning Triangle Icon SVG (Matches House Line Style)
    // ------------------------------------------------------------
    function Na__VegModal__WarningIconSvg() {
        return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">'
            + '<path d="M12 3.2L2.8 19.6a1.1 1.1 0 0 0 .96 1.64h16.48a1.1 1.1 0 0 0 .96-1.64L12 3.2z" '
            + 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'
            + '<line x1="12" y1="9.4" x2="12" y2="14.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
            + '<circle cx="12" cy="17.3" r="1.15" fill="currentColor"/>'
            + '</svg>';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Close Any Currently Open Modal With a Given Result
    // ------------------------------------------------------------
    function Na__VegModal__CloseActive(result) {
        if (typeof Na__VegModal__ActiveClose === 'function') {
            Na__VegModal__ActiveClose(result);
        }
        Na__VegModal__ActiveClose = null;
        Na__VegModal__ActiveRoot  = null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Settle an Open Modal If It Lives in That Document (Popup Closing)
    // ------------------------------------------------------------
    function Na__VegModal__CloseActiveIn(hostDocument) {
        if (!Na__VegModal__ActiveRoot || typeof Na__VegModal__ActiveClose !== 'function') return;
        if (hostDocument && Na__VegModal__ActiveRoot.ownerDocument !== hostDocument) return;
        Na__VegModal__CloseActive('cancel');
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Unsaved Vegetation Modal Currently Open?
    // ------------------------------------------------------------
    function Na__VegModal__IsOpen() {
        return typeof Na__VegModal__ActiveClose === 'function';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Ask What to Do About Unsaved Vegetation Changes
    // ------------------------------------------------------------
    // options: {
    //     hostDocument  : Document (defaults to main document),
    //     context       : 'close-menu' | 'os-close' | 'leave-model',
    //     onSave        : async () => boolean,
    //     onCancelClick : () => void   // optional sync hook inside Cancel click gesture
    // }
    // Resolves 'saved' | 'discard' | 'cancel'.
    // ------------------------------------------------------------
    function Na__VegModal__AskUnsaved(options) {
        const opts = options || {};
        const doc  = (opts.hostDocument && opts.hostDocument.body) ? opts.hostDocument : document;
        const copy = Na__VegModal__COPY[opts.context] || Na__VegModal__COPY['close-menu'];

        Na__VegModal__CloseActive('cancel');                                   // <-- Never stack two modals

        // REMOVE ANY STALE NODE | One modal root per document
        const prior = doc.getElementById(Na__VegModal__ROOT_ID);
        if (prior) prior.remove();

        const root = Na__VegModal__El(doc, 'div', 'na-veg-modal is-open');
        root.id = Na__VegModal__ROOT_ID;
        root.setAttribute('aria-hidden', 'false');

        const backdrop = Na__VegModal__El(doc, 'div', 'na-veg-modal__backdrop');
        root.appendChild(backdrop);

        const card = Na__VegModal__El(doc, 'div', 'na-veg-modal__card');
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-modal', 'true');
        card.setAttribute('aria-labelledby', 'naVegUnsavedModalTitle');
        card.setAttribute('aria-describedby', 'naVegUnsavedModalMessage');

        const head = Na__VegModal__El(doc, 'div', 'na-veg-modal__head');
        const icon = Na__VegModal__El(doc, 'span', 'na-veg-modal__icon');
        icon.innerHTML = Na__VegModal__WarningIconSvg();
        head.appendChild(icon);
        const titleEl = Na__VegModal__El(doc, 'h3', 'na-veg-modal__title', copy.title);
        titleEl.id = 'naVegUnsavedModalTitle';
        head.appendChild(titleEl);
        card.appendChild(head);

        const messageEl = Na__VegModal__El(doc, 'p', 'na-veg-modal__message', copy.message);
        messageEl.id = 'naVegUnsavedModalMessage';
        card.appendChild(messageEl);

        const errorEl = Na__VegModal__El(doc, 'p', 'na-veg-modal__error');
        errorEl.setAttribute('role', 'alert');
        errorEl.hidden = true;
        card.appendChild(errorEl);

        const actions    = Na__VegModal__El(doc, 'div', 'na-veg-modal__actions');
        const cancelBtn  = Na__VegModal__El(doc, 'button', 'na-veg-modal__btn na-veg-modal__btn--cancel', copy.cancelLabel);
        const discardBtn = Na__VegModal__El(doc, 'button', 'na-veg-modal__btn na-veg-modal__btn--discard', copy.discardLabel);
        const saveBtn    = Na__VegModal__El(doc, 'button', 'na-veg-modal__btn na-veg-modal__btn--save', copy.saveLabel);
        cancelBtn.type   = 'button';
        discardBtn.type  = 'button';
        saveBtn.type     = 'button';
        actions.appendChild(cancelBtn);
        actions.appendChild(discardBtn);
        actions.appendChild(saveBtn);
        card.appendChild(actions);

        root.appendChild(card);
        doc.body.appendChild(root);
        Na__VegModal__ActiveRoot = root;

        return new Promise((resolve) => {
            let busy    = false;
            let settled = false;

            const setBusy = (saving) => {
                busy = saving;
                saveBtn.disabled    = saving;
                discardBtn.disabled = saving;
                cancelBtn.disabled  = saving;
                saveBtn.textContent = saving ? 'Saving...' : copy.saveLabel;
                saveBtn.classList.toggle('na-veg-modal__btn--saving', saving);
            };

            const settleModal = (result) => {
                if (settled) return;
                settled = true;
                doc.removeEventListener('keydown', onKeyDown, true);
                backdrop.removeEventListener('click', onBackdropClick);
                cancelBtn.removeEventListener('click', onCancel);
                discardBtn.removeEventListener('click', onDiscard);
                saveBtn.removeEventListener('click', onSaveClick);
                if (root.parentNode) root.remove();
                if (Na__VegModal__ActiveRoot === root) {
                    Na__VegModal__ActiveRoot  = null;
                    Na__VegModal__ActiveClose = null;
                }
                resolve(result);
            };

            const onCancel = () => {
                if (busy) return;
                if (typeof opts.onCancelClick === 'function') {
                    try { opts.onCancelClick(); } catch (error) { /* non-fatal */ }
                }
                settleModal('cancel');
            };

            const onBackdropClick = () => {
                if (busy) return;
                settleModal('cancel');
            };

            const onDiscard = () => {
                if (busy) return;
                settleModal('discard');
            };

            const onSaveClick = async () => {
                if (busy) return;
                errorEl.hidden = true;
                errorEl.textContent = '';
                if (typeof opts.onSave !== 'function') {
                    settleModal('saved');
                    return;
                }
                setBusy(true);
                let ok = false;
                try {
                    ok = Boolean(await opts.onSave());
                } catch (error) {
                    ok = false;
                }
                if (settled) return;                                           // <-- Window closed while save ran
                if (ok) {
                    settleModal('saved');
                    return;
                }
                setBusy(false);
                errorEl.textContent = 'Could not save vegetation changes. Please try again, or stay in the menu so your work is not lost.';
                errorEl.hidden = false;
                try { saveBtn.focus(); } catch (error) { /* focus failures are non-fatal */ }
            };

            const onKeyDown = (event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    if (!busy) settleModal('cancel');
                    return;
                }
                if (event.key === 'Enter') {
                    event.stopPropagation();                                   // <-- Keep Enter inside the modal; focused button handles its own click
                }
            };

            backdrop.addEventListener('click', onBackdropClick);
            cancelBtn.addEventListener('click', onCancel);
            discardBtn.addEventListener('click', onDiscard);
            saveBtn.addEventListener('click', onSaveClick);
            doc.addEventListener('keydown', onKeyDown, true);

            Na__VegModal__ActiveClose = settleModal;

            // FOCUS | Safe primary Save button by default so Enter commits rather than discards
            try { saveBtn.focus(); } catch (error) { /* focus failures are non-fatal */ }
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Unsaved Changes Modal API
    // ------------------------------------------------------------
    export {
        Na__VegModal__AskUnsaved,
        Na__VegModal__CloseActiveIn,
        Na__VegModal__IsOpen
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
