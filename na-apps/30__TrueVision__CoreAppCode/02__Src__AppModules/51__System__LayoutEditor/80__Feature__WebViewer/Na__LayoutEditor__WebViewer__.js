// =============================================================================
// TRUEVISION3D - LAYOUT EDITOR - WEB VIEWER
// =============================================================================
//
// FILE       : Na__LayoutEditor__WebViewer__.js
// NAMESPACE  : Na__LeVw
// MODULE     : Layout Editor - Web Viewer
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Turn the Layout Editor into a document viewer wherever it cannot author, and cycle the project's documents
// CREATED    : 18-Sep-2026
//
// DESCRIPTION:
// - WHERE THIS APPLIES. Authoring is on where the Dev gate says so - localhost,
//   or an explicitly unlocked device - and off everywhere else. That one answer
//   already decides everything: localhost in a browser and localhost installed
//   as a PWA are both the full editor, and the live site in a browser and the
//   live site installed as a PWA are both this viewer. The display mode is
//   never asked, because it was never the question.
// - WHY A VIEWER RATHER THAN A DISABLED EDITOR. The read-only editor was the
//   whole editor with its buttons greyed: two panel columns of authoring
//   settings, a toolbar of drawing tools, and a tab strip of small tabs. On a
//   desktop that is merely wasteful. On a phone held in portrait - which is how
//   a client actually opens the link you send them - the 550px of panel columns
//   leave the drawing a sliver, and every control on screen is one they must
//   work out is not for them. What a reader needs is the document, big, and a
//   way to get to the next one.
// - WHICH DOCUMENT IS THE TAB STRIP'S JOB, not this module's. The strip is the
//   same one the editor has - every sheet, then the specification - scrolling
//   sideways with an arrow at each end when they do not all fit. This module
//   owns the same ordered list underneath it, for the dock's arrows, the arrow
//   keys and a flick of the thumb, all of which land on the same documents in
//   the same order.
// - WHAT IT SHOWS is a dock at the bottom of the screen: which document of how
//   many, an arrow each side of it, and the controls for however the showing
//   document is being looked at - Fit, zoom and PDF for a drawing, the page
//   keys for the specification. A published drawing with point clouds also
//   gets the point cloud slider's button beside the zoom keys
//   (Na__LayoutEditor__WebViewer__PointCloud__), and one with a 2D drawing
//   the measuring tools' tape measure (Na__LayoutEditor__WebViewer__Measure__).
//   On a desk each symbol has its word beside it; on a phone the dock shows
//   the symbols alone.
// - WHAT IS NOT SHOWN AT ALL. The panel columns, the drawing toolbar, the
//   measurements box and the specification's authoring bar. Not disabled: not
//   built. The two view modules own the reading surfaces (Drawings, Spec) and
//   this module owns the dock and which surface is on.
//
// INTEGRATION:
// - Na__LayoutEditor__ModeController__ initialises this, builds it instead of
//   the panels and toolbar, and routes entering a sheet or the specification
//   through Show.
// - Navigation is handed in as callbacks, so this module never imports the mode
//   controller and the pair cannot form an import cycle.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : none. TrueVision original.
// - Back-port     : candidate (ValeVision has no web viewer).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 1.5.2 (TrueVision3D v2.190.12, ValeVision3D v2.99.24)
// - The reading keys (Left and Right for the drawing before and after, Page Up
//   and Page Down for the specification's pages) are the drawing tabs' file's
//   Reader__ context keys (Na__LeCfg__IsContextKey). Same keys; the bindings'
//   Exact modifiers do what the Ctrl / Cmd / Alt early return did.
//
// 18-Nov-2026 - Version 1.5.1 (TrueVision3D v2.189.1)
// - The dock's - and + step 1.25 a press (was 1.35) and glide there, and Fit
//   glides back to the whole sheet (Na__LeVwDraw__FitEased). Adam, on an iPad:
//   "it seems to jump in like massive chunks of zoom". Three presses still
//   come to about x2 (1.95), the step PDF readers use, and a reader at Fit
//   reaches the closest zoom in fourteen presses instead of eleven.
//
// 19-Oct-2026 - Version 1.5.0
// - SYMBOLS ON A PHONE (TrueVision3D v2.181.0). Adam: "On mobile phone
//   versions of TrueVision, just use the symbols and drop the text." PDF and
//   Share carry house icons made for them (UiIcons__MenuIcons__ToolsMenu,
//   PdfDocument and Share) ahead of their words, and the stylesheet drops
//   every word in the dock below 760px and squares a drawing's controls, so
//   all of them fit a phone instead of scrolling Share off the end. The
//   actions row is marked as a drawing's (na-le-viewer__actions--drawing) for
//   that rule, so the specification's worded page keys keep their width.
//
// 19-Oct-2026 - Version 1.4.0
// - THE MEASURING TOOLS (TrueVision3D v2.180.0). A published drawing with a
//   2D drawing on it (Na__LeVwMs__Summary) puts a Measure button in the dock
//   after the point cloud's: a tape measure that opens PlanVision's tools,
//   each with its own icon (Na__LayoutEditor__WebViewer__Measure__). The
//   tools are bound as the drawing arrives and let go with it; its linework,
//   read to snap to, is let go too, and what the reader measured stays for
//   the session. A finger's tap is handed to them through the drawing
//   surface's tap handler.
//
// 19-Oct-2026 - Version 1.3.0
// - THE POINT CLOUD SLIDER (TrueVision3D v2.176.0). A published drawing with
//   point clouds puts a Point cloud button in the dock after the zoom keys,
//   saying how strong they are now; it opens the slider panel
//   (Na__LayoutEditor__WebViewer__PointCloud__), which fades every point
//   cloud on the sheet together from the drawing as issued. The panel
//   follows the dock when it is rebuilt and goes when the drawing does.
//
// 29-Sep-2026 - Version 1.2.0
// - SHARE IN THE DOCK, BESIDE THE PDF, as Adam asked: a link that opens the
//   drawing showing, read-only, on any device - the same Share box every
//   tab's Share opens (66__Feature__DocumentSharing, TrueVision3D v2.166.0).
//   Under the register it shares the register.
//
// 18-Sep-2026 - Version 1.1.0
// - The document bar and the document list are gone (Adam: "the tab system is
//   too different, use regular tabs"). The tab strip does both jobs again - it
//   names the open document and reaches every other one - so what is left here
//   is the dock, which the strip cannot replace: it is at the bottom of the
//   screen, where the thumb holding a phone actually is.
//
// 18-Sep-2026 - Version 1.0.0
// - Initial implementation for the public web viewer.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Config, Sheet Model, PDF, and the Two Reading Surfaces
    // ------------------------------------------------------------
    import { Na__LeCfg__GetLabel, Na__LeCfg__FormatLabel, Na__LeCfg__GetWebViewerSetup } from '../03__Core__Config/Na__LayoutEditor__ConfigState__.js';
    import { Na__LeModel__GetSheets, Na__LeModel__GetActiveSheet, Na__LeModel__IsSitePlanSheet, Na__LeModel__GetDocumentId, Na__LeModel__GetTabLabel } from '../07__Core__SheetData/Na__LayoutEditor__SheetModel__.js';
    import { Na__LeLayout__Solve } from '../07__Core__SheetData/Na__LayoutEditor__SheetLayout__.js';   // <-- Pure layout: the paper and its drawing area, nothing rendered
    import {
        Na__LeSurface__ShowPublished, Na__LeSurface__GetZoom, Na__LeSurface__GetPixelsPerMm, Na__LeSurface__ZOOM_SETTLED_EVENT,
        Na__LeSurface__GetElements
    } from '../10__Core__SheetSurface/Na__LayoutEditor__SheetSurface__.js';
    // THE PUBLISHED READER | The viewer shows PUBLISHED drawings and never
    // renders one: no viewport render, no projection, no PDF build ever runs on
    // a reader's device. The authoring exporter is deliberately NOT imported
    // here any more - the PDF button downloads the PDF baked at publish.
    import {
        Na__PubDoc__LoadIndex, Na__PubDoc__Build, Na__PubDoc__PaperOf, Na__PubDoc__PdfUrl, Na__PubDoc__Forget
    } from '../../52__System__Layout__PublishedDocuments/Na__PubDoc__Document__.js';
    import { Na__PubDoc__Urls__FromPage } from '../../52__System__Layout__PublishedDocuments/Na__PubDoc__Urls__.js';
    import {
        Na__PubLoad__Begin, Na__PubLoad__Progress, Na__PubLoad__WatchPaint, Na__PubLoad__Finish, Na__PubLoad__CancelAll
    } from '../../52__System__Layout__PublishedDocuments/Na__PubDoc__LoadingScreen__.js';
    import {
        Na__LeVwDraw__Attach,
        Na__LeVwDraw__Detach,
        Na__LeVwDraw__Fit,
        Na__LeVwDraw__FitEased,
        Na__LeVwDraw__ZoomBy,
        Na__LeVwDraw__SetTapHandler
    } from './Na__LayoutEditor__WebViewer__Drawings__.js';
    import {
        Na__LeVwSpec__Show,
        Na__LeVwSpec__Hide,
        Na__LeVwSpec__StepPage
    } from './Na__LayoutEditor__WebViewer__Spec__.js';
    import { Na__LeVwTouch__IsTouchDevice } from './Na__LayoutEditor__WebViewer__TouchControls__.js';
    // @delegate: ../03__Core__Config/Na__LayoutEditor__ConfigState__.js (the drawing tabs' keys, from Na__Hotkeys__DrawingTabs__.json)
    import { Na__LeCfg__IsContextKey } from '../03__Core__Config/Na__LayoutEditor__ConfigState__.js';
    import { Na__LeShareUi__Open } from '../66__Feature__DocumentSharing/Na__LayoutEditor__Share__Button__.js';   // <-- Share, beside the PDF: the link to the drawing showing
    import {
        Na__LeVwPc__ACTION, Na__LeVwPc__DockButton, Na__LeVwPc__Toggle, Na__LeVwPc__Sync, Na__LeVwPc__Close
    } from './Na__LayoutEditor__WebViewer__PointCloud__.js';   // <-- The point cloud slider, beside the zoom keys
    import {
        Na__LeVwMs__ACTION, Na__LeVwMs__DockButton, Na__LeVwMs__Summary, Na__LeVwMs__Show, Na__LeVwMs__Hide,
        Na__LeVwMs__Release, Na__LeVwMs__Toggle, Na__LeVwMs__Sync, Na__LeVwMs__OnTap
    } from './Na__LayoutEditor__WebViewer__Measure__.js';   // <-- The measuring tools, behind one tape measure beside it
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Ids, Classes and the Specification's Place in the List
    // ------------------------------------------------------------
    const Na__LeVw__BODY_CLASS = 'na-le-viewer--active';                         // <-- On the body: the stylesheet collapses the editor shell behind it
    const Na__LeVw__SPEC_ID    = '__specification__';                            // <-- The specification's id in the document list; no sheet can hold it
    const Na__LeVw__ZOOM_STEP  = 1.25;                                           // <-- One dock press, glided; three come to about x2
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Dock's Icons
    // ------------------------------------------------------------
    // The house icons made for the dock's PDF and Share (19-Oct-2026), found
    // beside this module's own address so they resolve on localhost, the live
    // site and an installed app alike, as the measuring tools find theirs.
    // ------------------------------------------------------------
    const Na__LeVw__ICON_BASE  = new URL('../../../01__AppAssets__TrueVision/UiIcons__MenuIcons__ToolsMenu/', import.meta.url).href;
    const Na__LeVw__ICONS      = Object.freeze({
        pdf   : 'Icon__ToolsMenu__PdfDocument__.svg',
        share : 'Icon__ToolsMenu__Share__.svg'
    });
    // ------------------------------------------------------------

    // MODULE VARIABLES | Gate, Chrome and What Is Showing
    // ------------------------------------------------------------
    let Na__LeVw__Editable  = true;                                              // <-- Handed in by the mode controller, so the gate has one source
    let Na__LeVw__ShowToast = null;
    let Na__LeVw__Host      = null;
    let Na__LeVw__Dock      = null;
    let Na__LeVw__Nav       = null;                                              // <-- { enter, openSpec } from the mode controller
    let Na__LeVw__Current   = null;                                              // <-- The showing document's id, or the specification's
    let Na__LeVw__Busy      = false;                                             // <-- A PDF is being fetched
    let Na__LeVw__Keys      = null;
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Published Drawing on Screen
    // ------------------------------------------------------------
    let Na__LeVw__Index     = null;                                              // <-- The project index's answer, loaded once: { Ok, Reason }
    let Na__LeVw__Shown     = null;                                              // <-- { SheetId, DocumentId, State, Host, Markup, Fallback }
    let Na__LeVw__Token     = 0;                                                 // <-- The latest show; an older one landing late is thrown away
    let Na__LeVw__OnSettle  = null;                                              // <-- The zoom-settled listener that swaps raster tiers
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Gate
// -----------------------------------------------------------------------------

    // FUNCTION | Is This Session a Viewer Rather Than an Editor
    // ------------------------------------------------------------
    // Exactly "cannot author, and the viewer is switched on". The editable flag
    // is the mode controller's own, handed in at initialisation, so there is no
    // second reading of the Dev gate here to drift away from it.
    // ------------------------------------------------------------
    function Na__LeVw__IsViewerMode() {
        if (Na__LeVw__Editable) return false;
        return Na__LeCfg__GetWebViewerSetup().enabled;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Document List
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Every Document, in the Order the Tab Strip Would Show Them
    // ------------------------------------------------------------
    // Architectural sheets, then site plans, then the specification. The same
    // order the tab strip uses, so anyone who has seen the editor finds the
    // documents where they left them.
    // ------------------------------------------------------------
    function Na__LeVw__Documents() {
        const sheets = Na__LeModel__GetSheets();
        const list = sheets.map((sheet) => ({ id : sheet.Sheet__Id, name : sheet.Sheet__Name, kind : 'drawing', sheet }));
        if (Na__LeCfg__GetWebViewerSetup().showSpecification) {
            list.push({ id : Na__LeVw__SPEC_ID, name : Na__LeCfg__GetLabel('SpecificationTab', 'Project Specification'), kind : 'spec', sheet : null });
        }
        list.push({ id : 'register', name : 'Drawing Register', kind : 'register', sheet : null });
        return list;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Where in the List the Showing Document Sits (-1 when none)
    // ------------------------------------------------------------
    function Na__LeVw__IndexOf(documents, id) {
        for (let i = 0; i < documents.length; i += 1) { if (documents[i].id === id) return i; }
        return -1;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open a Document by Its Place in the List
    // ------------------------------------------------------------
    function Na__LeVw__Open(entry) {
        if (!entry || !Na__LeVw__Nav) return false;
        if (entry.kind === 'register') return !!Na__LeVw__Nav.openRegister();
        if (entry.kind === 'spec') return !!Na__LeVw__Nav.openSpec();
        return !!Na__LeVw__Nav.enter(entry.id);
    }
    // ------------------------------------------------------------


    // FUNCTION | Step to the Next or Previous Document
    // ------------------------------------------------------------
    // Stops at the ends rather than wrapping: a reader who has reached the last
    // drawing and flicks again should feel the end of the set, not find
    // themselves back at the first without having asked.
    // ------------------------------------------------------------
    function Na__LeVw__Step(direction) {
        const documents = Na__LeVw__Documents();
        if (!documents.length) return false;
        const at   = Na__LeVw__IndexOf(documents, Na__LeVw__Current);
        const next = (at === -1) ? 0 : at + (direction === 'previous' ? -1 : 1);
        if (next < 0 || next >= documents.length) return false;
        return Na__LeVw__Open(documents[next]);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Chrome Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An Element With a Class and Optional Text
    // ------------------------------------------------------------
    function Na__LeVw__El(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined && text !== null) el.textContent = text;
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Button, Sized for a Thumb
    // ------------------------------------------------------------
    // Every control here carries data-na-viewer rather than its own listener,
    // so the chrome is rebuilt freely and one delegated click handler on the
    // host keeps answering.
    //
    // WITH AN ICON (a key of Na__LeVw__ICONS) the button shows the icon and
    // then its word, in a span the stylesheet hides on a phone; the title and
    // aria-label name it either way. The icon is sized on the element as well
    // as in the stylesheet, so a stylesheet a release behind this module
    // cannot draw it at the SVG's own 1024px.
    // ------------------------------------------------------------
    function Na__LeVw__Button(text, action, title, modifier, icon) {
        const file   = icon ? Na__LeVw__ICONS[icon] : null;
        const button = Na__LeVw__El('button', 'na-le-viewer__btn' + (modifier ? ' ' + modifier : '') + (file ? ' na-le-viewer__btn--icon' : ''), file ? null : text);
        button.type = 'button';
        button.setAttribute('data-na-viewer', action);
        if (title) { button.title = title; button.setAttribute('aria-label', title); }
        if (file) {
            const img = Na__LeVw__El('img', 'na-le-viewer__btn-icon');
            img.src = Na__LeVw__ICON_BASE + file;
            img.alt = '';
            img.width = 20;
            img.height = 20;
            img.decoding = 'async';
            img.draggable = false;
            img.setAttribute('aria-hidden', 'true');
            button.appendChild(img);
            button.appendChild(Na__LeVw__El('span', 'na-le-viewer__btn-label', text));
        }
        return button;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Bottom Dock: Previous, the Document's Own Actions, Next
    // ------------------------------------------------------------
    // At the BOTTOM on purpose. A phone is held low in one hand and the top of
    // a six-inch screen is not reachable with the thumb that is holding it, so
    // the controls a reader uses on every document live where the thumb is.
    // ------------------------------------------------------------
    function Na__LeVw__BuildDock() {
        const dock = Na__LeVw__El('div', 'na-le-viewer__dock');
        const step = Na__LeVw__El('div', 'na-le-viewer__step');
        step.appendChild(Na__LeVw__Button('‹', 'previous', Na__LeCfg__GetLabel('ViewerPrevious', 'Previous document'), 'na-le-viewer__btn--step'));
        step.appendChild(Na__LeVw__El('span', 'na-le-viewer__count', ''));
        dock.appendChild(step);
        dock.appendChild(Na__LeVw__El('div', 'na-le-viewer__actions'));
        dock.appendChild(Na__LeVw__Button('›', 'next', Na__LeCfg__GetLabel('ViewerNext', 'Next document'), 'na-le-viewer__btn--step'));
        return dock;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Drawing on Screen When It Is Published With Point Clouds (null otherwise)
    // ------------------------------------------------------------
    function Na__LeVw__CloudShown() {
        const shown = Na__LeVw__Shown;
        if (!shown || shown.SheetId !== Na__LeVw__Current || shown.State !== 'published' || !shown.PointClouds) return null;
        return shown;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Drawing on Screen When It Is Published With a 2D Drawing to Measure (null otherwise)
    // ------------------------------------------------------------
    function Na__LeVw__MeasureShown() {
        const shown = Na__LeVw__Shown;
        if (!shown || shown.SheetId !== Na__LeVw__Current || shown.State !== 'published' || !shown.Measure) return null;
        return shown;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Actions for Whatever Is Showing
    // ------------------------------------------------------------
    // A drawing is a picture: fit it, zoom it, take it away as a PDF. The
    // specification is a document: it keeps Download and Print on its own bar
    // where they already are, so the dock gives it page keys and nothing else.
    // ------------------------------------------------------------
    function Na__LeVw__FillActions() {
        if (!Na__LeVw__Dock) return;
        const actions = Na__LeVw__Dock.querySelector('.na-le-viewer__actions');
        if (!actions) return;
        actions.innerHTML = '';
        actions.classList.toggle('na-le-viewer__actions--drawing', Na__LeVw__Current !== Na__LeVw__SPEC_ID);   // <-- A drawing's controls go square on a phone; the page keys are words and keep their width
        if (Na__LeVw__Current === Na__LeVw__SPEC_ID) {
            actions.appendChild(Na__LeVw__Button(Na__LeCfg__GetLabel('ViewerPageUp', 'Page up'), 'page-up', Na__LeCfg__GetLabel('ViewerPageUpTitle', 'The page before this one')));
            actions.appendChild(Na__LeVw__Button(Na__LeCfg__GetLabel('ViewerPageDown', 'Page down'), 'page-down', Na__LeCfg__GetLabel('ViewerPageDownTitle', 'The page after this one')));
            return;
        }
        actions.appendChild(Na__LeVw__Button(Na__LeCfg__GetLabel('ZoomFit', 'Fit'), 'fit', Na__LeCfg__GetLabel('ViewerFitTitle', 'Show the whole sheet')));
        actions.appendChild(Na__LeVw__Button('−', 'zoom-out', Na__LeCfg__GetLabel('ViewerZoomOutTitle', 'Zoom out')));
        actions.appendChild(Na__LeVw__Button('+', 'zoom-in', Na__LeCfg__GetLabel('ViewerZoomInTitle', 'Zoom in')));
        const cloud = Na__LeVw__CloudShown();                                    // <-- Only a published drawing with a point cloud
        if (cloud) {
            const button = Na__LeVwPc__DockButton(cloud.DocumentId);
            if (button) actions.appendChild(button);
        }
        if (Na__LeVw__MeasureShown()) actions.appendChild(Na__LeVwMs__DockButton());   // <-- Only a published drawing with a 2D drawing on it: one tape measure, its tools behind it
        actions.appendChild(Na__LeVw__Button(Na__LeCfg__GetLabel('ViewerPdf', 'PDF'), 'pdf', Na__LeCfg__GetLabel('ViewerPdfTitle', 'Download this sheet as a PDF at paper size'), null, 'pdf'));
        actions.appendChild(Na__LeVw__Button(Na__LeCfg__GetLabel('ViewerShare', 'Share'), 'share', Na__LeCfg__GetLabel('ViewerShareTitle', 'A link that opens this drawing, read-only, on any device'), null, 'share'));   // <-- Beside the PDF, as Adam asked (66__Feature__DocumentSharing)
    }
    // ------------------------------------------------------------


// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Actions
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Hand the Reader the Showing Drawing's Published PDF
    // ------------------------------------------------------------
    // THE PDF WAS BAKED AT PUBLISH, by the editor's own exporter, and this only
    // opens it. Building a PDF here - as this button used to - renders every
    // viewport at the export level, 20 pixels per millimetre with sixteen
    // samples: the single most expensive thing the app can do, and the button
    // most likely to take a phone down. It is never done on a reader's device.
    // ------------------------------------------------------------
    async function Na__LeVw__Pdf() {
        const shown = Na__LeVw__Shown;
        if (Na__LeVw__Busy || !shown) return;
        Na__LeVw__Busy = true;
        Na__LeVw__Sync();
        try {
            const url = (shown.State === 'published') ? await Na__PubDoc__PdfUrl(shown.DocumentId) : null;
            if (!url) {
                if (Na__LeVw__ShowToast) Na__LeVw__ShowToast(Na__LeCfg__GetLabel('ViewerNoPdf', 'This drawing has no published PDF yet.'), true);
                return;
            }
            const link = document.createElement('a');                            // <-- The browser's own viewer or download; nothing is built here
            link.href = url; link.target = '_blank'; link.rel = 'noopener';
            document.body.appendChild(link);
            link.click();
            link.remove();
        } finally { Na__LeVw__Busy = false; Na__LeVw__Sync(); }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hand the Reader a Link to the Document Showing
    // ------------------------------------------------------------
    // The drawing on screen - or the register, whose page the dock sits under
    // - through the Share box every tab opens (66__Feature__DocumentSharing).
    // The specification shares from its own bar. Whether the drawing is
    // published is already known here, so the box is told rather than left to
    // ask the index again; a drawing that failed to load leaves it to ask.
    // ------------------------------------------------------------
    function Na__LeVw__Share(button) {
        const current = Na__LeVw__Current;
        if (!current || current === Na__LeVw__SPEC_ID) return false;
        if (current === 'register') return Na__LeShareUi__Open(button, { kind : 'register' });
        const shown = (Na__LeVw__Shown && Na__LeVw__Shown.SheetId === current) ? Na__LeVw__Shown : null;
        const published = !shown ? undefined : (shown.State === 'published' ? true : (shown.State === 'unpublished' ? false : undefined));
        return Na__LeShareUi__Open(button, { kind : 'drawing', sheetId : current, published : published });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Delegated Click Handler for the Whole Chrome
    // ------------------------------------------------------------
    function Na__LeVw__OnClick(event) {
        const target = event.target && event.target.closest ? event.target.closest('[data-na-viewer]') : null;
        if (!target) return;
        const action = target.getAttribute('data-na-viewer');
        switch (action) {
            case 'previous'   : Na__LeVw__Step('previous');                                           break;
            case 'next'       : Na__LeVw__Step('next');                                               break;
            case 'fit'        : Na__LeVwDraw__FitEased();                                             break;
            case 'zoom-in'    : Na__LeVwDraw__ZoomBy(Na__LeVw__ZOOM_STEP);                            break;
            case 'zoom-out'   : Na__LeVwDraw__ZoomBy(1 / Na__LeVw__ZOOM_STEP);                        break;
            case 'pdf'        : void Na__LeVw__Pdf();                                                 break;
            case 'share'      : Na__LeVw__Share(target);                                              break;
            case Na__LeVwPc__ACTION : {
                const cloud = Na__LeVw__CloudShown();
                if (cloud) Na__LeVwPc__Toggle(target, cloud.DocumentId, cloud.Host);
                break;
            }
            case Na__LeVwMs__ACTION : {
                const measure = Na__LeVw__MeasureShown();
                if (measure) Na__LeVwMs__Toggle(target, measure.DocumentId, measure.Measure);
                break;
            }
            case 'page-up'    : Na__LeVwSpec__StepPage(-1);                                           break;
            case 'page-down'  : Na__LeVwSpec__StepPage(1);                                            break;
            default           : break;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keys, for a Reader at a Desk
    // ------------------------------------------------------------
    // The left and right arrows cycle documents, because that is the one thing
    // the dock's arrows do and a keyboard reader expects the same. Up, down and
    // the wheel are left alone: they scroll the specification and pan the
    // drawing through the PC controls, which are already attached.
    // ------------------------------------------------------------
    function Na__LeVw__OnKeyDown(event) {
        if (!Na__LeVw__Host || Na__LeVw__Host.hidden) return;
        const active = document.activeElement;
        if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
        // Every key below is a Reader__ context key of the drawing tabs' file.
        if (Na__LeCfg__IsContextKey(event, 'Reader__PreviousDrawing')) { if (Na__LeVw__Step('previous')) event.preventDefault(); return; }
        if (Na__LeCfg__IsContextKey(event, 'Reader__NextDrawing'))     { if (Na__LeVw__Step('next'))     event.preventDefault(); return; }
        if (Na__LeCfg__IsContextKey(event, 'Reader__SpecPageUp')   && Na__LeVw__Current === Na__LeVw__SPEC_ID) { if (Na__LeVwSpec__StepPage(-1)) event.preventDefault(); return; }
        if (Na__LeCfg__IsContextKey(event, 'Reader__SpecPageDown') && Na__LeVw__Current === Na__LeVw__SPEC_ID) { if (Na__LeVwSpec__StepPage(1))  event.preventDefault(); return; }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Record Whether This Session Can Author
    // ------------------------------------------------------------
    // options: { editable, showToast }
    // ------------------------------------------------------------
    function Na__LeVw__Initialize(options) {
        Na__LeVw__Editable  = !!(options && options.editable);
        Na__LeVw__ShowToast = (options && options.showToast) || null;
        return Na__LeVw__IsViewerMode();
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Viewer Chrome Into the Editor Host (once)
    // ------------------------------------------------------------
    // nav: { enter(sheetId), openSpec() } from the mode controller.
    // ------------------------------------------------------------
    function Na__LeVw__Build(host, nav) {
        if (!host || Na__LeVw__Host) return false;
        Na__LeVw__Host = host;
        Na__LeVw__Nav  = nav || null;
        host.classList.add('na-le-host--viewer');
        if (Na__LeVwTouch__IsTouchDevice()) host.classList.add('na-le-host--touch');

        Na__LeVw__Dock = Na__LeVw__BuildDock();

        // THE DOCK IS THE HOST'S, NOT THE SHELL'S. It sits OVER both reading
        // surfaces - the sheet stage and the specification page, which lies
        // across the whole host at inset 0 - so the document being read never
        // covers it. The stylesheet insets both surfaces above it in return.
        host.appendChild(Na__LeVw__Dock);

        host.addEventListener('click', Na__LeVw__OnClick);
        Na__LeVw__Keys = Na__LeVw__OnKeyDown;
        window.addEventListener('keydown', Na__LeVw__Keys);
        Na__LeVwDraw__SetTapHandler(Na__LeVwMs__OnTap);                          // <-- A finger's tap puts a measuring point down while a tool is on
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Show a Drawing Sheet
    // ------------------------------------------------------------
    // options: { fit } - false when the reader is coming BACK to the sheet they
    // left, which keeps its zoom and scroll on purpose.
    //
    // A new document is fitted here rather than left to the mode controller's
    // own deferred fit, which waits a frame for a stage that already has a size
    // on every change but the first. Doing it here means the sheet is whole the
    // instant it appears, and a reader flicking quickly through a set never
    // sees a corner of the next drawing at the last one's zoom.
    // ------------------------------------------------------------
    function Na__LeVw__ShowDrawing(sheet, options) {
        Na__LeVwSpec__Hide();                                                    // <-- The specification lets its gestures go before the stage takes them
        Na__LeVw__Current = sheet ? sheet.Sheet__Id : null;
        Na__LeVwDraw__Attach();                                                  // <-- A drawing keeps the finger for panning; the tabs and the dock change document
        Na__LeVw__Sync();
        if (!sheet) return false;
        // THE PUBLISHED DRAWING, never a rendered one. The mode controller no
        // longer hands the viewer's sheet to the surface to render; the paper
        // is sized here and the baked files are put on it.
        void Na__LeVw__ShowPublished(sheet, !options || options.fit !== false);
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Device Pixels One Paper Millimetre Covers on Screen Now
    // ------------------------------------------------------------
    // The reader's rule for the raster tier: the smallest published picture
    // whose pixels per millimetre meet this. Fitted on a phone in portrait it is
    // about two, which is the smallest tier.
    // ------------------------------------------------------------
    function Na__LeVw__Density() {
        const ppm  = Number(Na__LeSurface__GetPixelsPerMm()) || 3.2;
        const zoom = Number(Na__LeSurface__GetZoom()) || 1;
        return ppm * zoom * (window.devicePixelRatio || 1);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Project Index, Asked For Once
    // ------------------------------------------------------------
    async function Na__LeVw__EnsureIndex() {
        if (Na__LeVw__Index) return Na__LeVw__Index;
        Na__PubDoc__Urls__FromPage();                                            // <-- The same R2 folder every baked asset of this project resolves to
        Na__LeVw__Index = await Na__PubDoc__LoadIndex();
        if (!Na__LeVw__Index.Ok) console.info('[TrueVision3D] Published drawings: ' + Na__LeVw__Index.Reason);
        return Na__LeVw__Index;
    }
    // ------------------------------------------------------------


    // FUNCTION | Put a Sheet's PUBLISHED Drawing on the Paper
    // ------------------------------------------------------------
    // 0. THE LOADING SCREEN goes up at once (Na__PubDoc__LoadingScreen__),
    //    named for the tab that was pressed, and lifts only when every file,
    //    picture and font of the new drawing is on the page - so the drawing
    //    arrives whole instead of popping in piece by piece.
    // 1. The index, once per session. An unpublished drawing costs only that
    //    and the one shared unpublished sheets file, also fetched once.
    // 2. The paper, sized from the index row (or the sheet's own layout when it
    //    is not in the index), so the sheet can be FITTED before anything is
    //    chosen.
    // 3. The markup, built for the fitted density, so a sheet opens on the
    //    smallest picture that is sharp at that size - and put on the paper in
    //    one assignment.
    // A later tab press wins: a show that lands after another has started is
    // thrown away rather than painted over it, and its loading screen with it.
    // ------------------------------------------------------------
    async function Na__LeVw__ShowPublished(sheet, fit) {
        const token = ++Na__LeVw__Token;
        const stage = Na__LeSurface__GetElements().stage;
        const loading = Na__PubLoad__Begin(stage ? (stage.parentElement || stage) : null, Na__LeModel__GetTabLabel(sheet));   // <-- The stage's frame, which does not scroll with the sheet
        const asksIndex = !Na__LeVw__Index;
        if (asksIndex) Na__PubLoad__Progress(loading, { Key : 'index', Done : false });
        const index = await Na__LeVw__EnsureIndex();
        if (asksIndex) Na__PubLoad__Progress(loading, { Key : 'index', Done : true });
        if (token !== Na__LeVw__Token) return false;

        const documentId = Na__LeModel__GetDocumentId(sheet);
        const layout     = Na__LeLayout__Solve(sheet);
        const fallback   = {
            WidthMm       : layout.Page.WidthMm,
            HeightMm      : layout.Page.HeightMm,
            DrawingAreaMm : { X : layout.Drawing.X, Y : layout.Drawing.Y, WidthMm : layout.Drawing.WidthMm, HeightMm : layout.Drawing.HeightMm }
        };
        const paper = Na__PubDoc__PaperOf(documentId, fallback) || { WidthMm : fallback.WidthMm, HeightMm : fallback.HeightMm };

        // THE PREVIOUS DRAWING LETS GO FIRST, so its decoded pictures are free
        // before the next ones are asked for.
        if (Na__LeVw__Shown && Na__LeVw__Shown.DocumentId !== documentId) Na__LeVw__Release();

        const host = Na__LeSurface__ShowPublished({ WidthMm : paper.WidthMm, HeightMm : paper.HeightMm, ScreenPixelsPerMm : layout.ScreenPixelsPerMm });
        if (!host) { Na__PubLoad__Finish(loading); return false; }
        if (fit) Na__LeVwDraw__Fit();

        const built = await Na__PubDoc__Build(documentId, {
            Density       : Na__LeVw__Density(),
            FallbackPaper : fallback,
            IndexReason   : index.Ok ? null : index.Reason,
            OnProgress    : (event) => Na__PubLoad__Progress(loading, event)     // <-- Each file named on the loading screen as it goes out and lands
        });
        if (token !== Na__LeVw__Token) return false;

        host.innerHTML = built.Markup || '';                                     // <-- One parse for the whole sheet
        const painted = Na__PubLoad__WatchPaint(loading, host);                  // <-- In the SAME task as the markup, so no load event can be missed
        Na__LeVw__Shown = { SheetId : sheet.Sheet__Id, DocumentId : documentId, State : built.State, Host : host, Markup : built.Markup, Fallback : fallback,
                            PointClouds : built.PointClouds || null,   // <-- The dock's point cloud slider, when it has any
                            Measure     : null };                      // <-- The dock's tape measure, once Summary says there is a 2D drawing to measure
        if (!built.Ok) console.warn('[TrueVision3D] ' + documentId + ' could not be shown: ' + built.Reason);
        if (built.State === 'published') {
            const shown = Na__LeVw__Shown;
            void Na__LeVwMs__Summary(documentId).then((summary) => {             // <-- The document is already loaded: a lookup, not a fetch
                if (Na__LeVw__Shown !== shown || token !== Na__LeVw__Token) return;
                if (!summary) { Na__LeVwMs__Hide(); return; }
                shown.Measure = summary;
                Na__LeVwMs__Show(documentId);                                    // <-- What this reader measured on it this session, back on the paper
                Na__LeVw__Sync();
            });
        } else {
            Na__LeVwMs__Hide();
        }
        Na__LeVw__WatchZoom();
        Na__LeVw__Sync();
        await painted;
        Na__PubLoad__Finish(loading);                                            // <-- A no-op if a newer tab has taken the cover over
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Swap Raster Tiers When a Zoom Settles
    // ------------------------------------------------------------
    // Rebuilding the markup is a string - cheap - and the pictures already on
    // screen are the browser's to reuse. The paper is only touched when the
    // tier choice actually changed, so a pan or a small zoom costs nothing.
    // ------------------------------------------------------------
    function Na__LeVw__WatchZoom() {
        if (Na__LeVw__OnSettle) return;
        Na__LeVw__OnSettle = async () => {
            const shown = Na__LeVw__Shown;
            if (!shown || shown.State !== 'published') return;
            const token = Na__LeVw__Token;
            const built = await Na__PubDoc__Build(shown.DocumentId, { Density : Na__LeVw__Density(), FallbackPaper : shown.Fallback });
            if (token !== Na__LeVw__Token || Na__LeVw__Shown !== shown) return;
            if (built.Markup && built.Markup !== shown.Markup) {
                shown.Host.innerHTML = built.Markup;
                shown.Markup = built.Markup;
            }
        };
        window.addEventListener(Na__LeSurface__ZOOM_SETTLED_EVENT, Na__LeVw__OnSettle);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Let the Published Drawing on Screen Go
    // ------------------------------------------------------------
    // Emptying the host drops every decoded picture of the drawing at once;
    // the reader's own record of what it was holding goes with it.
    // ------------------------------------------------------------
    function Na__LeVw__Release() {
        const shown = Na__LeVw__Shown;
        Na__LeVw__Shown = null;
        Na__LeVwPc__Close();                                                     // <-- Its point cloud panel goes with it
        Na__LeVwMs__Hide();                                                      // <-- ...and its measuring tools (what was measured stays for the session)
        if (!shown) return;
        if (shown.Host) shown.Host.innerHTML = '';
        Na__LeVwMs__Release(shown.DocumentId);                                   // <-- ...and the linework it read to snap to
        Na__PubDoc__Forget(shown.DocumentId);
    }
    // ------------------------------------------------------------


    // FUNCTION | Show the Project Specification
    // ------------------------------------------------------------
    function Na__LeVw__ShowSpecification() {
        Na__PubLoad__CancelAll();                                                // <-- A drawing still loading must not leave its cover over the specification
        Na__LeVwDraw__Detach();                                                  // <-- One surface owns the touch recogniser at a time
        Na__LeVwPc__Close();
        Na__LeVwMs__Hide();
        Na__LeVw__Current = Na__LeVw__SPEC_ID;
        Na__LeVwSpec__Show({ onSwipe : Na__LeVw__Step });
        Na__LeVw__Sync();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Put Every Reading Surface Away (leaving for the 3D model)
    // ------------------------------------------------------------
    function Na__LeVw__ShowRegister() {
        Na__PubLoad__CancelAll();                                                // <-- Nor over the register
        Na__LeVwSpec__Hide();
        Na__LeVwDraw__Detach();
        Na__LeVwPc__Close();
        Na__LeVwMs__Hide();
        Na__LeVw__Current = 'register';
    }

    function Na__LeVw__Teardown() {
        Na__LeVwSpec__Hide();
        Na__LeVwDraw__Detach();
        Na__LeVw__Token += 1;                                                    // <-- A show still in flight is abandoned
        Na__PubLoad__CancelAll();                                                // <-- ...and its loading screen with it: the 3D model's own veil takes over
        Na__LeVw__Release();                                                     // <-- Back to the 3D model: the drawing's pictures are let go
        Na__LeVw__Current = null;
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Bring the Dock Up to Date With What Is Showing
    // ------------------------------------------------------------
    // The dock's own count says which document of how many, because the tab
    // strip that names it is at the top of the screen and the dock is at the
    // bottom: on a phone a reader's thumb and a reader's eyes are not in the
    // same place, and "4 / 11" beside the arrows is what tells them there is
    // more to come without looking up.
    // ------------------------------------------------------------
    function Na__LeVw__Sync() {
        if (!Na__LeVw__Dock) return false;
        const documents = Na__LeVw__Documents();
        const at = Na__LeVw__IndexOf(documents, Na__LeVw__Current);

        Na__LeVw__FillActions();
        const cloud = Na__LeVw__CloudShown();
        Na__LeVwPc__Sync(Na__LeVw__Dock.querySelector('[data-na-viewer="' + Na__LeVwPc__ACTION + '"]'),
                         cloud ? cloud.DocumentId : null, cloud ? cloud.Host : null);   // <-- An open point cloud panel follows the rebuilt button, or closes
        const measure = Na__LeVw__MeasureShown();
        Na__LeVwMs__Sync(Na__LeVw__Dock.querySelector('[data-na-viewer="' + Na__LeVwMs__ACTION + '"]'),
                         measure ? measure.DocumentId : null);                   // <-- ...and so does an open measure menu
        const previous = Na__LeVw__Dock.querySelector('[data-na-viewer="previous"]');
        const next     = Na__LeVw__Dock.querySelector('[data-na-viewer="next"]');
        const count    = Na__LeVw__Dock.querySelector('.na-le-viewer__count');
        if (previous) previous.disabled = (at <= 0);
        if (next)     next.disabled     = (at === -1 || at >= documents.length - 1);
        if (count)    count.textContent = (at === -1) ? '' : Na__LeCfg__FormatLabel('ViewerCount', '{index} / {total}', { index : at + 1, total : documents.length });
        const pdf = Na__LeVw__Dock.querySelector('[data-na-viewer="pdf"]');
        if (pdf) pdf.disabled = Na__LeVw__Busy;
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn the Body Class On and Off With the Editor Host
    // ------------------------------------------------------------
    function Na__LeVw__SetActive(active) {
        document.body.classList.toggle(Na__LeVw__BODY_CLASS, !!active && Na__LeVw__IsViewerMode());
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Which Document Is Showing
    // ------------------------------------------------------------
    function Na__LeVw__GetCurrentId() { return Na__LeVw__Current; }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Layout Editor Web Viewer API
    // ------------------------------------------------------------
    export {
        Na__LeVw__SPEC_ID,
        Na__LeVw__Initialize,
        Na__LeVw__IsViewerMode,
        Na__LeVw__Build,
        Na__LeVw__ShowDrawing,
        Na__LeVw__ShowSpecification,
        Na__LeVw__ShowRegister,
        Na__LeVw__Teardown,
        Na__LeVw__Sync,
        Na__LeVw__SetActive,
        Na__LeVw__Step,
        Na__LeVw__GetCurrentId
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
