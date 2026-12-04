// =============================================================================
// TRUEVISION3D - SCENE INSPECTOR - ICONS
// =============================================================================
//
// FILE       : Na__SceneInspector__Icons__.js
// NAMESPACE  : Na__SiIcon
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The inspector's line icons as SVG strings, stroked in
//              currentColor, so a button takes its colour from its text
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - One 24 x 24 viewBox each, round caps and joins, 1.75 stroke, no fill:
//   the app's line style. The designer's drawings
//   (Icon__SceneInspector__<Name>__.svg) replace these paths one for one; the
//   names here are the design contract's.
// - Na__SiIcon__Get(name) returns the string; an unknown name returns a dot,
//   never nothing, so a missing drawing shows.
//
// INTEGRATION:
// - Read by the shell, the tree and the details pane. Views may use it too.
// - Authoring only.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1 (TrueVision3D v2.190.14)
// - Initial build: 24-unit stand-ins, then the designer's twenty 1024 drawings
//   (Pick in 3D a crosshair, Isolate four squares, Restore an undo hook).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | The Drawings
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Designer's Drawings (1024 artboard, 64 stroke), by Contract Name
    // ------------------------------------------------------------
    // From 03__Design\Icons\Icon__SceneInspector__<Name>__.svg (design
    // contract 8.1); #172b3a became currentColor. They win over the 24-unit
    // stand-ins below, which remain only for names the set does not draw.
    // ------------------------------------------------------------
    const Na__SiIcon__DRAWINGS_1024 = {
        Density      : '<path d="M472 296 H824"/><path d="M472 512 H824"/><path d="M472 728 H824"/><path d="M264 232 V792"/><path d="M184 320 L264 232 L344 320"/><path d="M184 704 L264 792 L344 704"/>',
        Dock         : '<path d="M560 232 H296 Q232 232 232 296 V728 Q232 792 296 792 H728 Q792 792 792 728 V464"/><path d="M808 216 L520 504"/><path d="M520 376 V504 H648"/>',
        Export       : '<path d="M216 600 V760 Q216 808 264 808 H760 Q808 808 808 760 V600"/><path d="M512 648 V200"/><path d="M344 368 L512 200 L680 368"/>',
        Filter       : '<path d="M200 240 H824 L584 528 V776 L440 840 V528 Z"/>',
        Frame        : '<path d="M200 384 V200 H384"/><path d="M640 200 H824 V384"/><path d="M824 640 V824 H640"/><path d="M384 824 H200 V640"/><circle cx="512" cy="512" r="88" fill="currentColor" stroke="none"/>',
        HeatIn3d     : '<path d="M512 512 L806.44 342 L806.44 682 L512 852 Z" fill="currentColor"/><path d="M512 172 L806.44 342 L806.44 682 L512 852 L217.56 682 L217.56 342 Z"/><path d="M217.56 342 L512 512 L806.44 342 M512 512 L512 852"/>',
        Hidden       : '<path d="M152 512 Q512 128 872 512 Q512 896 152 512 Z" stroke-opacity="0.45"/><circle cx="512" cy="512" r="96" stroke-opacity="0.45"/><path d="M216 808 L808 216"/>',
        Isolate      : '<rect x="200" y="200" width="248" height="248" rx="40"/><rect x="576" y="200" width="248" height="248" rx="40" stroke-opacity="0.45"/><rect x="200" y="576" width="248" height="248" rx="40" stroke-opacity="0.45"/><rect x="576" y="576" width="248" height="248" rx="40" stroke-opacity="0.45"/>',
        PickIn3d     : '<circle cx="512" cy="512" r="256"/><path d="M512 168 V320"/><path d="M512 704 V856"/><path d="M168 512 H320"/><path d="M704 512 H856"/><circle cx="512" cy="512" r="72" fill="currentColor" stroke="none"/>',
        PopOut       : '<path d="M560 232 H296 Q232 232 232 296 V728 Q232 792 296 792 H728 Q792 792 792 728 V464"/><path d="M488 536 L808 216"/><path d="M600 216 H808 V424"/>',
        Refresh      : '<path d="M682 294 A296 296 0 1 1 387 268"/><path d="M208 203 L387 268 L322 446"/>',
        Restore      : '<rect x="448" y="448" width="376" height="376" rx="48" stroke-opacity="0.45"/><path d="M376 264 H600 Q760 264 760 424 V448"/><path d="M488 152 L376 264 L488 376"/>',
        TypeCamera   : '<path d="M168 360 Q168 304 224 304 H360 L416 224 H608 L664 304 H800 Q856 304 856 360 V744 Q856 800 800 800 H224 Q168 800 168 744 Z"/><circle cx="512" cy="552" r="120"/>',
        TypeGroup    : '<path d="M168 304 Q168 232 240 232 H416 L496 320 H784 Q856 320 856 392 V720 Q856 792 784 792 H240 Q168 792 168 720 Z"/>',
        TypeInstanced: '<path d="M328 344 V232 Q328 168 392 168 H776 Q840 168 840 232 V616 Q840 680 776 680 H696" stroke-opacity="0.45"/><rect x="184" y="344" width="512" height="512" rx="56"/>',
        TypeLight    : '<path d="M408 712 Q408 616 360 560 A232 232 0 1 1 664 560 Q616 616 616 712 Z"/><path d="M432 840 H592"/>',
        TypeLine     : '<path d="M232 776 L448 392 L640 584 L792 248"/><circle cx="232" cy="776" r="72" fill="currentColor" stroke="none"/><circle cx="792" cy="248" r="72" fill="currentColor" stroke="none"/>',
        TypeMesh     : '<path d="M512 172 L806.44 342 L806.44 682 L512 852 L217.56 682 L217.56 342 Z"/><path d="M217.56 342 L512 512 L806.44 342 M512 512 L512 852"/>',
        ViewOptions  : '<path d="M200 296 H296"/><path d="M456 296 H824"/><circle cx="376" cy="296" r="80"/><path d="M200 512 H568"/><path d="M728 512 H824"/><circle cx="648" cy="512" r="80"/><path d="M200 728 H360"/><path d="M520 728 H824"/><circle cx="440" cy="728" r="80"/>',
        Visible      : '<path d="M152 512 Q512 128 872 512 Q512 896 152 512 Z"/><circle cx="512" cy="512" r="96" fill="currentColor" stroke="none"/>'
    };
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Path Data by Contract Name
    // ------------------------------------------------------------
    const Na__SiIcon__PATHS = {
        PopOut       : '<path d="M14 4h6v6"/><path d="M20 4l-8 8"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
        Dock         : '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M15 4v16"/><path d="M11 9l-3 3 3 3"/>',
        Close        : '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>',
        Refresh      : '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
        Filter       : '<path d="M4 5h16l-6 7.5V19l-4 1.5v-8z"/>',
        ViewOptions  : '<path d="M4 7h9"/><path d="M17 7h3"/><circle cx="15" cy="7" r="2"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="9" cy="17" r="2"/>',
        PickIn3d     : '<path d="M5 3l12 6.5-5.2 1.6L9.5 16z"/><path d="M12 12l6 6"/>',
        HeatIn3d     : '<path d="M12 3c3 4 5 6.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-5 .5 2 1.5 3 3 3-1-3 0-5.5 0-8z"/>',
        Isolate      : '<rect x="8" y="8" width="8" height="8" rx="1"/><path d="M3 7V4h3"/><path d="M18 4h3v3"/><path d="M21 17v3h-3"/><path d="M6 20H3v-3"/>',
        ShowAll      : '<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/><path d="M12 2v2"/><path d="M12 20v2"/>',
        Restore      : '<rect x="10.5" y="10.5" width="8.8" height="8.8" rx="1.1" opacity=".45"/><path d="M8.8 6.2h5.3q3.7 0 3.7 3.7v.6"/><path d="M11.4 3.6L8.8 6.2l2.6 2.6"/>',   // <-- The designer's 1024 drawing at 24: an undo hook over a ghosted box
        Density      : '<path d="M4 6h16"/><path d="M4 10h16"/><path d="M4 14h16"/><path d="M4 18h16"/>',
        Export       : '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/>',
        Frame        : '<path d="M4 9V4h5"/><path d="M15 4h5v5"/><path d="M20 15v5h-5"/><path d="M9 20H4v-5"/><circle cx="12" cy="12" r="2.5"/>',
        Visible      : '<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
        Hidden       : '<path d="M3 3l18 18"/><path d="M10.6 5.6A10 10 0 0 1 12 5.5C18.5 5.5 22 12 22 12a17 17 0 0 1-3.3 4.1"/><path d="M6.6 6.7C3.7 8.5 2 12 2 12s3.5 6.5 10 6.5a9.7 9.7 0 0 0 4.4-1"/>',
        Chevron      : '<path d="M9 6l6 6-6 6"/>',
        Columns      : '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M9 4v16"/><path d="M15 4v16"/>',
        SelectParent : '<path d="M12 19V6"/><path d="M6 11l6-6 6 6"/>',
        CopyPath     : '<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
        Search       : '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
        TypeMesh     : '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5"/><path d="M12 12v9"/><path d="M12 12L4 7.5"/>',
        TypeInstanced: '<rect x="3" y="9" width="9" height="9" rx="1"/><path d="M7 9V5h10v10h-5"/><path d="M11 5V2h10v10h-4"/>',
        TypeGroup    : '<path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
        TypeLine     : '<path d="M4 20L20 4"/><circle cx="4" cy="20" r="1.5"/><circle cx="20" cy="4" r="1.5"/>',
        TypePoints   : '<circle cx="6" cy="8" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="10" cy="15" r="1.5"/><circle cx="18" cy="16" r="1.5"/>',
        TypeLight    : '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/>',
        TypeCamera   : '<rect x="3" y="7" width="13" height="10" rx="1.5"/><path d="M16 11l5-3v8l-5-3"/>',
        TypeOther    : '<circle cx="12" cy="12" r="3"/>',
        Info         : '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5v.01"/>'
    };
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Type Family to Glyph
    // ------------------------------------------------------------
    const Na__SiIcon__FAMILY_GLYPH = {
        mesh      : 'TypeMesh',
        instanced : 'TypeInstanced',
        group     : 'TypeGroup',
        line      : 'TypeLine',
        points    : 'TypePoints',
        light     : 'TypeLight',
        camera    : 'TypeCamera',
        other     : 'TypeOther'
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | An Icon as an SVG String
    // ------------------------------------------------------------
    function Na__SiIcon__Get(name, sizePx) {
        const size  = Number(sizePx) || 18;
        const drawn = Na__SiIcon__DRAWINGS_1024[name];
        const paths = drawn || Na__SiIcon__PATHS[name] || Na__SiIcon__PATHS.TypeOther;
        const frame = drawn ? '" viewBox="0 0 1024 1024" fill="none" stroke="currentColor" stroke-width="64"' : '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"';
        return '<svg class="na-si-icon na-si-icon--' + String(name).toLowerCase() + '" width="' + size + '" height="' + size
            + frame + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
            + paths + '</svg>';
    }
    // ------------------------------------------------------------


    // FUNCTION | The Glyph for a Type Family (mesh, line, group...)
    // ------------------------------------------------------------
    function Na__SiIcon__ForFamily(family, sizePx) {
        return Na__SiIcon__Get(Na__SiIcon__FAMILY_GLYPH[family] || 'TypeOther', sizePx || 14);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Icons API
    // ------------------------------------------------------------
    export {
        Na__SiIcon__Get,
        Na__SiIcon__ForFamily
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
