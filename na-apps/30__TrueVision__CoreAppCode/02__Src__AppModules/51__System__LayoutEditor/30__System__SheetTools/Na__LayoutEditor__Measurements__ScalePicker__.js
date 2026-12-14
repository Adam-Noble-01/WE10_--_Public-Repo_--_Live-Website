// =============================================================================
// TRUEVISION3D - LAYOUT EDITOR - MEASUREMENTS BOX - SCALE PICKER
// =============================================================================
//
// FILE       : Na__LayoutEditor__Measurements__ScalePicker__.js
// NAMESPACE  : Na__LeScalePick
// MODULE     : Layout Editor - Measurements Box - Scale Picker
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The scale chip of the Measurements box as a CAD-style scale list, for a host that lets the sheet's scale be picked
// CREATED    : 12-Dec-2026
//
// DESCRIPTION:
// - A HOST'S OFFER. The chip at the right of the Measurements box says the
//   scale a reading is at. A host whose sheet has a scale of its own to pick
//   (IdeaSpace's whiteboard, an embedded sheet with no viewports) offers it
//   through Na__LeScalePick__Set({ choices, current, pick }), and the chip
//   becomes a button: a click opens the list of scales above it, the one in
//   use ticked, as AutoCAD's annotation scale list does. Picking one calls
//   the host's pick(denominator), which sets the sheet's
//   Sheet__Embedded.ScaleDenominator; Draw at scale and Measure at scale then
//   read and draw at it, so 2500 typed at 1:50 draws 50 mm.
// - TRUEVISION ITSELF OFFERS NOTHING. Its sheets take their scale from their
//   viewports (Na__LayoutEditor__DrawingScale__), so with no offer the chip
//   stays a plain label, exactly as before.
// - current() may answer null: the offer is on hold (IdeaSpace while a scale
//   canvas has the editor), and the chip is a label again meanwhile.
// - The list opens above the box, or below it when the box has been moved
//   near the top of the screen and there is more room there.
// - Keys while the list is open: Up and Down move, Enter picks, Escape
//   closes. A click anywhere else closes it.
//
// INTEGRATION:
// - Na__LayoutEditor__Measurements__ binds the chip (Bind), asks Offered on
//   every refresh, and hands its keys here first (OnKey).
// - Labels: LayoutEditor__Labels__MeasureScalePick* in the app config.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 12-Dec-2026 - Version 1.0.0 (TrueVision3D v2.190.20)
// - Initial implementation, for IdeaSpace's whiteboard (Adam, 12-Dec-2026:
//   "add a way to change that scale like the CAD System so i can scale draw
//   in the whiteboard space").
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Config and the Scale's Label
    // ------------------------------------------------------------
    import { Na__LeCfg__GetLabel, Na__LeCfg__FormatLabel } from '../03__Core__Config/Na__LayoutEditor__ConfigState__.js';
    import { Na__LeDrawScale__Label } from '../07__Core__SheetData/Na__LayoutEditor__DrawingScale__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | The Host's Offer, the Chip and the List
    // ------------------------------------------------------------
    let Na__LeScalePick__Offer    = null;   // <-- { choices : [1, 5, 50 ...], current() : n | null, pick(n) } from the host, or null
    let Na__LeScalePick__Chip     = null;
    let Na__LeScalePick__Root     = null;
    let Na__LeScalePick__Menu     = null;
    let Na__LeScalePick__Index    = -1;     // <-- The choice the keys are on while the list is open
    let Na__LeScalePick__OnPicked = null;   // <-- The box's own follow-up: refresh and say the new scale
    let Na__LeScalePick__Outside  = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Offer
// -----------------------------------------------------------------------------

    // FUNCTION | A Host Offers the Sheet's Scale to Be Picked, or Takes the Offer Back (null)
    // ------------------------------------------------------------
    function Na__LeScalePick__Set(offer) {
        const ok = offer && Array.isArray(offer.choices) && typeof offer.current === 'function' && typeof offer.pick === 'function';
        Na__LeScalePick__Offer = ok ? offer : null;
        Na__LeScalePick__Close();
        if (Na__LeScalePick__OnPicked) Na__LeScalePick__OnPicked(null);        // <-- The box shows (or stops showing) the chip as a button at once
        return !!ok;
    }
    // ------------------------------------------------------------

    // FUNCTION | The Scale on Offer Now, or Null (No Offer, or On Hold)
    // ------------------------------------------------------------
    function Na__LeScalePick__Offered() {
        if (!Na__LeScalePick__Offer) return null;
        const n = Number(Na__LeScalePick__Offer.current());
        return Number.isFinite(n) && n > 0 ? n : null;
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | The Choices, Whole and in Order, the Scale in Use Among Them
    // ------------------------------------------------------------
    function Na__LeScalePick__Choices() {
        const list = (Na__LeScalePick__Offer ? Na__LeScalePick__Offer.choices : [])
            .map((n) => Math.round(Number(n)))
            .filter((n) => Number.isFinite(n) && n > 0);
        const now = Na__LeScalePick__Offered();
        if (now && list.indexOf(now) === -1) list.push(now);                   // <-- A scale set elsewhere (an agent, another page) is still listed and ticked
        return Array.from(new Set(list)).sort((a, b) => a - b);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Chip and the List
// -----------------------------------------------------------------------------

    // FUNCTION | Bind the Box's Chip (once, from the box's Mount)
    // ------------------------------------------------------------
    // onPicked(denominator) is called after a pick, and with null when the
    // offer changes, so the box can refresh.
    // ------------------------------------------------------------
    function Na__LeScalePick__Bind(chip, root, onPicked) {
        Na__LeScalePick__Chip     = chip;
        Na__LeScalePick__Root     = root;
        Na__LeScalePick__OnPicked = onPicked || null;
        const swallow = (event) => { event.stopPropagation(); if (event.type !== 'click') event.preventDefault(); };   // <-- Never a press on the sheet under it, never the input's focus lost
        chip.addEventListener('pointerdown', (event) => { if (Na__LeScalePick__IsButton()) swallow(event); });
        chip.addEventListener('mousedown', (event) => { if (Na__LeScalePick__IsButton()) swallow(event); });
        chip.addEventListener('click', (event) => {
            if (!Na__LeScalePick__IsButton()) return;
            swallow(event);
            if (Na__LeScalePick__Menu) Na__LeScalePick__Close(); else Na__LeScalePick__Open();
        });
    }
    // ------------------------------------------------------------

    // FUNCTION | Show the Chip as a Button While There Is an Offer (called on every refresh of the box)
    // ------------------------------------------------------------
    function Na__LeScalePick__Sync(pickable) {
        const chip = Na__LeScalePick__Chip;
        if (!chip) return;
        const on = !!pickable && Na__LeScalePick__Offered() !== null;
        if (chip.classList.contains('na-le-vcb__scale--pickable') === on) return;
        chip.classList.toggle('na-le-vcb__scale--pickable', on);
        if (on) {
            chip.setAttribute('role', 'button');
            chip.setAttribute('tabindex', '0');
            chip.setAttribute('aria-haspopup', 'listbox');
            chip.setAttribute('aria-expanded', 'false');
        } else {
            ['role', 'tabindex', 'aria-haspopup', 'aria-expanded'].forEach((name) => chip.removeAttribute(name));
            Na__LeScalePick__Close();
        }
    }
    function Na__LeScalePick__IsButton() {
        return !!(Na__LeScalePick__Chip && Na__LeScalePick__Chip.classList.contains('na-le-vcb__scale--pickable'));
    }
    // ------------------------------------------------------------

    // FUNCTION | The Title the Chip Carries While It Is a Button
    // ------------------------------------------------------------
    function Na__LeScalePick__Title(denominator) {
        return Na__LeCfg__FormatLabel('MeasureScalePickTitle', 'Drawing at {scale}: typed sizes draw, and dimensions read, at this scale. Click to pick another, as in CAD.', { scale : Na__LeDrawScale__Label(denominator) });
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | Open the List Above the Chip, the Scale in Use Ticked
    // ------------------------------------------------------------
    function Na__LeScalePick__Open() {
        if (!Na__LeScalePick__Root || !Na__LeScalePick__Offered()) return;
        Na__LeScalePick__Close();
        const now  = Na__LeScalePick__Offered();
        const menu = document.createElement('div');
        menu.className = 'na-le-vcb__scales';
        menu.setAttribute('role', 'listbox');
        menu.setAttribute('aria-label', Na__LeCfg__GetLabel('MeasureScalePickList', 'Drawing scale'));
        const head = document.createElement('div');
        head.className   = 'na-le-vcb__scales-head';
        head.textContent = Na__LeCfg__GetLabel('MeasureScalePickList', 'Drawing scale');
        menu.appendChild(head);
        Na__LeScalePick__Choices().forEach((n) => {
            const row = document.createElement('div');
            row.className = 'na-le-vcb__scales-row' + (n === now ? ' na-le-vcb__scales-row--current' : '');
            row.setAttribute('role', 'option');
            row.setAttribute('aria-selected', n === now ? 'true' : 'false');
            row.dataset.denominator = String(n);
            row.textContent = Na__LeDrawScale__Label(n);
            row.addEventListener('pointerdown', (event) => { event.stopPropagation(); event.preventDefault(); });
            row.addEventListener('mousedown', (event) => { event.stopPropagation(); event.preventDefault(); });
            row.addEventListener('pointerenter', () => Na__LeScalePick__Hover(Na__LeScalePick__Rows().indexOf(row)));
            row.addEventListener('click', (event) => { event.stopPropagation(); Na__LeScalePick__Pick(n); });
            menu.appendChild(row);
        });
        menu.addEventListener('wheel', (event) => event.stopPropagation(), { passive : true });   // <-- A long list scrolls itself, never zooms the sheet
        Na__LeScalePick__Root.appendChild(menu);
        Na__LeScalePick__Menu = menu;
        Na__LeScalePick__Place(menu);
        Na__LeScalePick__Chip.setAttribute('aria-expanded', 'true');
        Na__LeScalePick__Chip.classList.add('na-le-vcb__scale--open');
        const rows = Na__LeScalePick__Rows();
        Na__LeScalePick__Hover(Math.max(0, rows.findIndex((row) => Number(row.dataset.denominator) === now)));
        Na__LeScalePick__Outside = (event) => {
            if (menu.contains(event.target) || Na__LeScalePick__Chip.contains(event.target)) return;
            Na__LeScalePick__Close();
        };
        window.addEventListener('pointerdown', Na__LeScalePick__Outside, true);
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | Open the List Below the Box When There Is No Room Above It
    // ------------------------------------------------------------
    // TrueVision's box sits at the foot of the stage, so the list opens above
    // it. A host may move the box (IdeaSpace lets it be dragged to the top of
    // the board), so the side with more room wins.
    // ------------------------------------------------------------
    function Na__LeScalePick__Place(menu) {
        const box    = Na__LeScalePick__Root.getBoundingClientRect();
        const height = menu.offsetHeight;
        const above  = box.top;
        const below  = window.innerHeight - box.bottom;
        menu.classList.toggle('na-le-vcb__scales--below', above < height + 8 && below > above);
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | Close the List
    // ------------------------------------------------------------
    function Na__LeScalePick__Close() {
        if (Na__LeScalePick__Outside) window.removeEventListener('pointerdown', Na__LeScalePick__Outside, true);
        Na__LeScalePick__Outside = null;
        if (Na__LeScalePick__Menu) Na__LeScalePick__Menu.remove();
        Na__LeScalePick__Menu  = null;
        Na__LeScalePick__Index = -1;
        if (Na__LeScalePick__Chip) {
            Na__LeScalePick__Chip.classList.remove('na-le-vcb__scale--open');
            if (Na__LeScalePick__Chip.hasAttribute('aria-expanded')) Na__LeScalePick__Chip.setAttribute('aria-expanded', 'false');
        }
    }
    function Na__LeScalePick__IsOpen() { return !!Na__LeScalePick__Menu; }
    // ------------------------------------------------------------

    // HELPER FUNCTION | The List's Rows, and the One the Keys Are On
    // ------------------------------------------------------------
    function Na__LeScalePick__Rows() {
        return Na__LeScalePick__Menu ? Array.from(Na__LeScalePick__Menu.querySelectorAll('.na-le-vcb__scales-row')) : [];
    }
    function Na__LeScalePick__Hover(index) {
        const rows = Na__LeScalePick__Rows();
        if (!rows.length) return;
        Na__LeScalePick__Index = Math.max(0, Math.min(rows.length - 1, index));
        rows.forEach((row, i) => row.classList.toggle('na-le-vcb__scales-row--active', i === Na__LeScalePick__Index));
        rows[Na__LeScalePick__Index].scrollIntoView({ block : 'nearest' });
    }
    // ------------------------------------------------------------

    // HELPER FUNCTION | Use a Picked Scale: the Host Sets It, the Box Refreshes and Says So
    // ------------------------------------------------------------
    function Na__LeScalePick__Pick(denominator) {
        const offer = Na__LeScalePick__Offer;
        Na__LeScalePick__Close();
        if (!offer || !Number.isFinite(denominator) || denominator <= 0) return;
        if (denominator !== Na__LeScalePick__Offered()) offer.pick(denominator);
        if (Na__LeScalePick__OnPicked) Na__LeScalePick__OnPicked(denominator);
    }
    // ------------------------------------------------------------

    // FUNCTION | The Box's Keys Come Here First While the List Is Open (true: the key was used)
    // ------------------------------------------------------------
    function Na__LeScalePick__OnKey(event) {
        const take = () => { event.preventDefault(); event.stopImmediatePropagation(); };
        if (!Na__LeScalePick__Menu) {                                          // <-- The chip focused (Tab): Enter, Space or an arrow opens the list. Taken here, in the box's capture listener, as a host's own key bindings may hold Enter
            const opens = event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowUp' || event.key === 'ArrowDown';
            if (!opens || event.target !== Na__LeScalePick__Chip || !Na__LeScalePick__IsButton()) return false;
            take();
            Na__LeScalePick__Open();
            return true;
        }
        const rows = Na__LeScalePick__Rows();
        if (event.key === 'ArrowUp')   { take(); Na__LeScalePick__Hover(Na__LeScalePick__Index - 1); return true; }
        if (event.key === 'ArrowDown') { take(); Na__LeScalePick__Hover(Na__LeScalePick__Index + 1); return true; }
        if (event.key === 'Home')      { take(); Na__LeScalePick__Hover(0); return true; }
        if (event.key === 'End')       { take(); Na__LeScalePick__Hover(rows.length - 1); return true; }
        if (event.key === 'Escape')    { take(); Na__LeScalePick__Close(); if (Na__LeScalePick__Chip) Na__LeScalePick__Chip.focus(); return true; }
        if (event.key === 'Enter' || event.key === ' ') {
            take();
            const row = rows[Na__LeScalePick__Index];
            if (row) Na__LeScalePick__Pick(Number(row.dataset.denominator));
            return true;
        }
        Na__LeScalePick__Close();                                              // <-- Any other key (a number to type) closes the list and goes on as ever
        return false;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Layout Editor Measurements Box Scale Picker API
    // ------------------------------------------------------------
    export {
        Na__LeScalePick__Set,
        Na__LeScalePick__Offered,
        Na__LeScalePick__Bind,
        Na__LeScalePick__Sync,
        Na__LeScalePick__Title,
        Na__LeScalePick__Close,
        Na__LeScalePick__IsOpen,
        Na__LeScalePick__OnKey
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
