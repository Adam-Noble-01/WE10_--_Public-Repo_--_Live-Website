// =============================================================================
// TRUEVISION3D - ANNOTATIONS - READING WHAT IS TYPED IN THE MEASUREMENTS BOX
// =============================================================================
//
// FILE       : Na__Annotations__VcbParse__.js
// NAMESPACE  : Na__AnnVcb
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Turn typed sizes into mm, with the grammar of the SketchUp tools' measurements
//              box (the VCB)
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - THE SAME GRAMMAR AS NOBLE DRAWING TOOLS. A bare number is mm. mm, cm and m are taken as
//   suffixes. Sizes are separated by commas: "2400", "2400,1200", "2400,1200,300". An empty
//   place keeps the size the pointer is showing: ",1200" sets only the second. A leading + or -
//   says which way, where a tool has a way to go: "+50", "-25".
// - PURE: text in, numbers out, so a Node test and the tools read a size the very same way.
//
// INTEGRATION:
// - Used by ../20__System__Tools/Na__Annotations__VcbBox__.js and the two modelling tools.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/02__Core__Data/Na__Annotations__VcbParse__.js 0.0.1 (ValeVision3D v2.99.35)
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
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | One Size, and What a mm Is Worth in Each Unit
    // ------------------------------------------------------------
    const Na__AnnVcb__TOKEN     = /^([+-])?\s*(\d+(?:\.\d+)?|\.\d+)\s*(mm|cm|m)?$/i;   // <-- As the SketchUp tools': sign, number, unit
    const Na__AnnVcb__UNIT_MM   = { mm : 1, cm : 10, m : 1000 };
    const Na__AnnVcb__TYPEABLE  = /^[0-9.,+\-mc ]$/i;                           // <-- What a key may add to the box
    const Na__AnnVcb__MAX_CHARS = 40;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Reading
// -----------------------------------------------------------------------------

    // FUNCTION | Read One Size
    // ------------------------------------------------------------
    // Returns { ok, empty, sign, mm }: sign is '', '+' or '-', and mm is never negative. An empty
    // place is ok and empty: it keeps what the pointer shows.
    // ------------------------------------------------------------
    function Na__AnnVcb__ReadToken(text) {
        const trimmed = String(text === undefined || text === null ? '' : text).trim();
        if (trimmed === '') return { ok : true, empty : true, sign : '', mm : 0 };
        const match = Na__AnnVcb__TOKEN.exec(trimmed);
        if (!match) return { ok : false, empty : false, sign : '', mm : 0 };
        const unit = (match[3] || 'mm').toLowerCase();
        const mm = parseFloat(match[2]) * Na__AnnVcb__UNIT_MM[unit];
        if (!Number.isFinite(mm)) return { ok : false, empty : false, sign : '', mm : 0 };
        return { ok : true, empty : false, sign : match[1] || '', mm };
    }
    // ------------------------------------------------------------


    // FUNCTION | Read Everything Typed: Sizes Separated by Commas
    // ------------------------------------------------------------
    // Returns { ok, tokens, error }. Nothing typed at all is not ok: Enter on an empty box is not
    // a size.
    // ------------------------------------------------------------
    function Na__AnnVcb__ReadList(text) {
        const whole = String(text === undefined || text === null ? '' : text).trim();
        if (whole === '') return { ok : false, tokens : [], error : 'nothing typed' };
        const tokens = whole.split(',').map(Na__AnnVcb__ReadToken);
        const bad = tokens.findIndex((token) => !token.ok);
        if (bad >= 0) return { ok : false, tokens, error : 'size ' + (bad + 1) + ' is not a number in mm, cm or m' };
        if (tokens.every((token) => token.empty)) return { ok : false, tokens, error : 'nothing typed' };
        return { ok : true, tokens, error : '' };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Typed Size Applied to What the Pointer Shows
    // ------------------------------------------------------------
    // liveMm: the signed size the pointer gives now. An unsigned size keeps the pointer's way, and
    // a signed one takes its own. Returns signed mm.
    // ------------------------------------------------------------
    function Na__AnnVcb__Apply(token, liveMm) {
        if (!token || token.empty) return liveMm;
        if (token.sign === '+') return token.mm;
        if (token.sign === '-') return -token.mm;
        return liveMm < 0 ? -token.mm : token.mm;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Typing
// -----------------------------------------------------------------------------

    // FUNCTION | The Text After a Key, or Null If the Key Is Not for the Box
    // ------------------------------------------------------------
    // key: a keyboard event's key. Backspace takes the last character off. A key with Control,
    // Alt or the Windows key held is never for the box, so Ctrl+Z still undoes.
    // ------------------------------------------------------------
    function Na__AnnVcb__TextAfterKey(text, event) {
        if (!event || event.ctrlKey || event.altKey || event.metaKey) return null;
        const key = event.key;
        if (key === 'Backspace') return text.length > 0 ? text.slice(0, -1) : null;
        if (typeof key !== 'string' || key.length !== 1 || !Na__AnnVcb__TYPEABLE.test(key)) return null;
        if (/[mc]/i.test(key) && !/\d\s*[cm]?$/i.test(text)) return null;     // <-- A unit only after a number, so M and C stay the app's own keys
        if (key === ' ' && text === '') return null;                          // <-- A leading space is the app's Space
        if (text.length >= Na__AnnVcb__MAX_CHARS) return text;
        return text + key;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Length as the Box and the Dimensions Show It: "2400 mm"
    // ------------------------------------------------------------
    function Na__AnnVcb__Words(mm) {
        const whole = Math.round(Math.abs(mm) * 10) / 10;
        return (Number.isInteger(whole) ? String(whole) : whole.toFixed(1)) + ' mm';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Measurements Box Reading API
    // ------------------------------------------------------------
    export {
        Na__AnnVcb__ReadToken,
        Na__AnnVcb__ReadList,
        Na__AnnVcb__Apply,
        Na__AnnVcb__TextAfterKey,
        Na__AnnVcb__Words
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
