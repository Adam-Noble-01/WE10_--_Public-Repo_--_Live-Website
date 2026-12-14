// =============================================================================
// TRUEVISION3D - ANNOTATIONS - THE NOTES OVER THE MODEL
// =============================================================================
//
// FILE       : Na__Annotations__NoteLayer__.js
// NAMESPACE  : Na__AnnNotes
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Stand each note's card over the 3D view, on a leader from the point of the model
//              it is pinned to, and let staff drag a card to where it reads best
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - AFTER THE DETAIL LIBRARY'S CALLOUTS (Vale__ValeVision__DetailLibrary, 42__Feature__
//   InteractiveAnnotations): a numbered badge, the words beside it, and a leader back to a dot on
//   the part it speaks of. There an anchor follows a part of an assembly; here it is a point of
//   the model, because a whitecard's geometry has no node for each part.
// - PAGE ELEMENTS, NOT SCENE OBJECTS. The cards and leaders are HTML and SVG laid exactly over the
//   model's canvas, so words are crisp at any zoom and no export, thumbnail, video or sheet can
//   ever pick them up (the tool overlay's reasoning, Na__Vegetation__ToolOverlay__.js).
// - ONE LOOP, AND IT RESTS. While notes are shown a frame compares the camera with the last one
//   it placed for, and does nothing when neither it nor a note has moved. With no notes, or with
//   them hidden, there is no loop at all.
// - ONLY OVER THE 3D VIEW. A plan or elevation on screen, the Layout Editor or another tab, and
//   the cards are hidden: it reads what the keyboard scope reads, as the tool host does.
// - A CARD FOLDS TO ITS BADGE on a press of the badge, for anyone, so words can be put out of the
//   way of the view. That is this visit's only: nothing is saved by it.
//
// FRAMES:
// - A note's anchor and its card are integer mm in three.js axes. A card dragged travels in the
//   plane that faces the camera through where it was, and is written back in whole mm.
//
// INTEGRATION:
// - Made by ./Na__Annotations__Runtime__.js. host: { onPick(uid), onDragStart(uid),
//   onDrag(uid, labelMm), onDragEnd(uid) }, all optional: a viewer's layer has none.
// - Styled by ../10__Ui__Panels/Na__Annotations__Styles__.css, which the runtime links.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : ValeVision3D 18__System__Annotations/03__System__SceneLayer/Na__Annotations__NoteLayer__.js 0.0.1 (ValeVision3D v2.99.35)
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
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Is the 3D View What Is on Screen?
    // ------------------------------------------------------------
    import { Na__DrawView__GetCamera } from '../../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js';
    import { Na__KeyScope__Is, Na__KeyScope__MODEL } from '../../03__AppUtils/Na__AppUtils__KeyScope__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Markup, and What Counts as a Click
    // ------------------------------------------------------------
    const Na__AnnNotes__SVG_NS    = 'http://www.w3.org/2000/svg';
    const Na__AnnNotes__NEAR_M    = 0.05;                                      // <-- Nearer the eye than this is behind it
    const Na__AnnNotes__CLICK_PX  = 4;                                         // <-- A press that travels less was a click
    const Na__AnnNotes__MM_TO_M   = 0.001;
    const Na__AnnNotes__DOT_PX    = 5;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Layer
// -----------------------------------------------------------------------------

    // FUNCTION | Make the Layer
    // ------------------------------------------------------------
    // options: { context : { camera, renderer }, config, kindOf(key) -> { label, colour }, host }
    // ------------------------------------------------------------
    function Na__AnnNotes__Create(options) {
        const context = options.context;
        const config  = options.config.Annotations__Notes__Config;
        const host    = options.host || {};
        const kindOf  = options.kindOf;

        const state = {
            holder    : null,
            svg       : null,
            rows      : new Map(),                                             // <-- uid -> { note, card, line, dot, folded }
            shown     : true,
            editable  : false,
            selected  : '',
            frame     : 0,
            wants     : true,
            signature : new Float64Array(16),
            widthPx   : 0,
            heightPx  : 0,
            drag      : null,                                                  // <-- { uid, downX, downY, moved, plane }
            folded    : new Set()                                              // <-- Uids folded to their badge, this visit only
        };
        const vector    = new THREE.Vector3();
        const raycaster = new THREE.Raycaster();
        const ndc       = new THREE.Vector2();

        // SUB FUNCTION | Make an Element
        // ------------------------------------------------------------
        function el(tag, className, text) {
            const element = document.createElement(tag);
            if (className) element.className = className;
            if (text !== undefined) element.textContent = text;
            return element;
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | Put the Holder on the Page, Once
        // ------------------------------------------------------------
        function mount() {
            if (state.holder) return;
            const model  = context.renderer.domElement;
            const holder = el('div', 'na-ann-notes');
            const zIndex = window.getComputedStyle(model).zIndex;
            if (zIndex && zIndex !== 'auto') holder.style.zIndex = zIndex;     // <-- Later in the page at the same level: over the model, under every panel
            const svg = document.createElementNS(Na__AnnNotes__SVG_NS, 'svg');
            svg.setAttribute('class', 'na-ann-notes__leaders');
            holder.appendChild(svg);
            model.insertAdjacentElement('afterend', holder);
            state.holder = holder;
            state.svg    = svg;
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | Lay the Holder Exactly Over the Model's Canvas
        // ------------------------------------------------------------
        function fit() {
            const model = context.renderer.domElement;
            const rect  = model.getBoundingClientRect();
            if (rect.width !== state.widthPx || rect.height !== state.heightPx) {
                state.widthPx  = rect.width;
                state.heightPx = rect.height;
                state.holder.style.width  = rect.width + 'px';
                state.holder.style.height = rect.height + 'px';
                state.svg.setAttribute('width', rect.width);
                state.svg.setAttribute('height', rect.height);
                state.wants = true;
            }
            const left = model.offsetLeft + 'px', top = model.offsetTop + 'px';
            if (state.holder.style.left !== left) state.holder.style.left = left;
            if (state.holder.style.top !== top) state.holder.style.top = top;
            state.holder.classList.toggle('na-ann-notes--narrow', rect.width < config.Annotations__Notes__CollapseBelowPx);
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | A Point in mm on the Screen, in Css Pixels, or Null If Behind the Eye
        // ------------------------------------------------------------
        function toScreen(pointMm) {
            const camera = context.camera;
            vector.set(pointMm[0] * Na__AnnNotes__MM_TO_M, pointMm[1] * Na__AnnNotes__MM_TO_M, pointMm[2] * Na__AnnNotes__MM_TO_M).applyMatrix4(camera.matrixWorldInverse);
            if (!camera.isOrthographicCamera && vector.z > -Na__AnnNotes__NEAR_M) return null;
            vector.applyMatrix4(camera.projectionMatrix);
            return { x : (vector.x * 0.5 + 0.5) * state.widthPx, y : (-vector.y * 0.5 + 0.5) * state.heightPx };
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | Has the Camera Moved Since the Cards Were Last Placed?
        // ------------------------------------------------------------
        function cameraMoved() {
            const camera = context.camera;
            camera.updateMatrixWorld();
            const world = camera.matrixWorld.elements, lens = camera.projectionMatrix.elements;
            let moved = false;
            for (let k = 0; k < 16; k++) {
                const value = world[k] + lens[k] * 1e3;                        // <-- A zoom of a fixed camera changes only the lens
                if (state.signature[k] !== value) { state.signature[k] = value; moved = true; }
            }
            return moved;
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | Put Every Card, Leader and Dot Where the Camera Now Sees It
        // ------------------------------------------------------------
        function place() {
            state.rows.forEach((row) => {
                const anchor = toScreen(row.note.Annotations__Note__AnchorMm);
                const label  = toScreen(row.note.Annotations__Note__LabelMm);
                const away   = !anchor || !label;
                row.card.hidden = away;
                row.line.style.display = away ? 'none' : '';
                row.dot.style.display  = away ? 'none' : '';
                row.screen = away ? null : { anchor, label };
                if (away) return;
                row.card.style.transform = 'translate(' + label.x.toFixed(1) + 'px, ' + label.y.toFixed(1) + 'px) translate(-50%, -100%)';
                row.line.setAttribute('x1', anchor.x.toFixed(1));
                row.line.setAttribute('y1', anchor.y.toFixed(1));
                row.line.setAttribute('x2', label.x.toFixed(1));
                row.line.setAttribute('y2', label.y.toFixed(1));
                row.dot.setAttribute('cx', anchor.x.toFixed(1));
                row.dot.setAttribute('cy', anchor.y.toFixed(1));
            });
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | One Frame, If There Is Anything New to Place
        // ------------------------------------------------------------
        function tick() {
            if (!state.shown || state.rows.size === 0) { state.frame = 0; return; }
            state.frame = requestAnimationFrame(tick);
            const viewIsUp = !Na__DrawView__GetCamera() && Na__KeyScope__Is(Na__KeyScope__MODEL) && !context.camera.isOrthographicCamera;
            if (state.holder.hidden === viewIsUp) {
                state.holder.hidden = !viewIsUp;
                state.wants = true;
            }
            if (!viewIsUp) return;
            fit();
            if (!cameraMoved() && !state.wants) return;
            state.wants = false;
            place();
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | Start the Loop If It Is Wanted and Resting
        // ------------------------------------------------------------
        function wake() {
            state.wants = true;
            if (state.holder) state.holder.hidden = !state.shown || state.rows.size === 0;
            if (state.shown && state.rows.size > 0 && !state.frame) state.frame = requestAnimationFrame(tick);
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | A Note's Number: N0007 Is 7
        // ------------------------------------------------------------
        function numberOf(note) {
            const number = parseInt(String(note.Annotations__Note__Uid || '').replace(/^\D+/, ''), 10);
            return Number.isFinite(number) ? String(number) : '?';
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | Where a Pointer Meets the Plane a Card Is Dragged In, in mm, or Null
        // ------------------------------------------------------------
        function dragPointMm(event, plane) {
            const rect = context.renderer.domElement.getBoundingClientRect();
            if (!rect.width || !rect.height) return null;
            ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(ndc, context.camera);
            const hit = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
            return hit ? [Math.round(hit.x * 1000), Math.round(hit.y * 1000), Math.round(hit.z * 1000)] : null;
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | A Press on a Card: a Click Picks It, a Drag Moves It
        // ------------------------------------------------------------
        function onCardDown(event, uid) {
            if (event.button !== 0) return;
            const row = state.rows.get(uid);
            if (!row) return;
            event.preventDefault();
            event.stopPropagation();
            const label = row.note.Annotations__Note__LabelMm;
            const normal = context.camera.getWorldDirection(new THREE.Vector3());
            const plane  = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(label[0] * Na__AnnNotes__MM_TO_M, label[1] * Na__AnnNotes__MM_TO_M, label[2] * Na__AnnNotes__MM_TO_M));
            state.drag = { uid, downX : event.clientX, downY : event.clientY, moved : false, plane, onBadge : !!event.target.closest('.na-ann-note__badge') };
            window.addEventListener('pointermove', onDragMove);
            window.addEventListener('pointerup', onDragUp);
        }
        function onDragMove(event) {
            const drag = state.drag;
            if (!drag) return;
            if (!drag.moved) {
                if (Math.abs(event.clientX - drag.downX) <= Na__AnnNotes__CLICK_PX && Math.abs(event.clientY - drag.downY) <= Na__AnnNotes__CLICK_PX) return;
                if (!state.editable) return;                                   // <-- A viewer's press never moves a card
                drag.moved = true;
                if (host.onDragStart) host.onDragStart(drag.uid);
            }
            const row = state.rows.get(drag.uid);
            const point = dragPointMm(event, drag.plane);
            if (!row || !point) return;
            row.note.Annotations__Note__LabelMm = point;
            if (host.onDrag) host.onDrag(drag.uid, point);
            state.wants = true;
        }
        function onDragUp() {
            const drag = state.drag;
            state.drag = null;
            window.removeEventListener('pointermove', onDragMove);
            window.removeEventListener('pointerup', onDragUp);
            if (!drag) return;
            if (drag.moved) {
                if (host.onDragEnd) host.onDragEnd(drag.uid);
                return;
            }
            if (drag.onBadge) {
                if (state.folded.has(drag.uid)) state.folded.delete(drag.uid);
                else state.folded.add(drag.uid);
                const row = state.rows.get(drag.uid);
                if (row) row.card.classList.toggle('na-ann-note--folded', state.folded.has(drag.uid));
                state.wants = true;
            }
            if (host.onPick) host.onPick(drag.uid);
        }
        // ------------------------------------------------------------


        // SUB FUNCTION | Build One Note's Card, Leader and Dot
        // ------------------------------------------------------------
        function build(note) {
            const uid  = note.Annotations__Note__Uid;
            const kind = kindOf(note.Annotations__Note__Kind);

            const card = el('div', 'na-ann-note');
            card.dataset.uid = uid;
            card.style.setProperty('--na-ann-colour', kind.colour);
            const badge = el('button', 'na-ann-note__badge', numberOf(note));
            badge.type  = 'button';
            badge.title = 'Fold or unfold this note';
            card.appendChild(badge);
            const body = el('div', 'na-ann-note__body');
            body.appendChild(el('span', 'na-ann-note__kind', kind.label));
            if (note.Annotations__Note__Title) body.appendChild(el('strong', 'na-ann-note__title', note.Annotations__Note__Title));
            body.appendChild(el('p', 'na-ann-note__text', note.Annotations__Note__Text || ''));
            if (state.editable && note.Annotations__Note__ClientVisible === false) body.appendChild(el('span', 'na-ann-note__staff', 'Staff only'));
            card.appendChild(body);
            card.classList.toggle('na-ann-note--folded', state.folded.has(uid));
            card.classList.toggle('na-ann-note--selected', state.selected === uid);
            card.classList.toggle('na-ann-note--editable', state.editable);
            card.addEventListener('pointerdown', (event) => onCardDown(event, uid));

            const line = document.createElementNS(Na__AnnNotes__SVG_NS, 'line');
            line.setAttribute('class', 'na-ann-notes__leader');
            line.setAttribute('stroke', kind.colour);
            const dot = document.createElementNS(Na__AnnNotes__SVG_NS, 'circle');
            dot.setAttribute('class', 'na-ann-notes__dot');
            dot.setAttribute('r', Na__AnnNotes__DOT_PX);
            dot.setAttribute('fill', kind.colour);
            state.svg.appendChild(line);
            state.svg.appendChild(dot);
            state.holder.appendChild(card);
            return { note, card, line, dot, screen : null };
        }
        // ------------------------------------------------------------


        // FUNCTION | Show Exactly These Notes
        // ------------------------------------------------------------
        // notes: the record's own note objects, already chosen for this viewer. They are held, not
        // copied, so a card dragged writes straight into the project's object.
        // ------------------------------------------------------------
        function sync(notes) {
            mount();
            state.rows.forEach((row) => {
                row.card.remove();
                row.line.remove();
                row.dot.remove();
            });
            state.rows.clear();
            (notes || []).forEach((note) => {
                if (!note || !Array.isArray(note.Annotations__Note__AnchorMm) || !Array.isArray(note.Annotations__Note__LabelMm)) return;
                state.rows.set(note.Annotations__Note__Uid, build(note));
            });
            wake();
        }
        // ------------------------------------------------------------


        // FUNCTION | Show or Hide Every Note
        // ------------------------------------------------------------
        function setShown(shown) {
            state.shown = shown !== false;
            if (state.holder) state.holder.hidden = !state.shown;
            wake();
        }
        // ------------------------------------------------------------


        // FUNCTION | May Cards Be Dragged? (Staff, with the Panel Open)
        // ------------------------------------------------------------
        function setEditable(editable) {
            if (state.editable === !!editable) return;
            state.editable = !!editable;
            sync(Array.from(state.rows.values()).map((row) => row.note));
        }
        // ------------------------------------------------------------


        // FUNCTION | Mark One Note as the One Being Worked On, or None
        // ------------------------------------------------------------
        function setSelected(uid) {
            state.selected = uid || '';
            state.rows.forEach((row, key) => row.card.classList.toggle('na-ann-note--selected', key === state.selected));
        }
        // ------------------------------------------------------------


        // FUNCTION | Something About a Note Changed: Place Again at the Next Frame
        // ------------------------------------------------------------
        function refresh() {
            wake();
        }
        // ------------------------------------------------------------


        // FUNCTION | What Is on the Page, for a Check
        // ------------------------------------------------------------
        function stats() {
            return {
                notes    : state.rows.size,
                shown    : state.shown,
                hidden   : state.holder ? state.holder.hidden : true,
                editable : state.editable,
                cards    : Array.from(state.rows.entries()).map(([uid, row]) => ({
                    uid,
                    away   : row.card.hidden,
                    folded : state.folded.has(uid),
                    screen : row.screen
                }))
            };
        }
        // ------------------------------------------------------------


        // FUNCTION | Take Everything Away
        // ------------------------------------------------------------
        function dispose() {
            if (state.frame) cancelAnimationFrame(state.frame);
            state.frame = 0;
            state.rows.clear();
            if (state.holder) state.holder.remove();
            state.holder = null;
        }
        // ------------------------------------------------------------

        return { sync, setShown, setEditable, setSelected, refresh, stats, dispose };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Note Layer API
    // ------------------------------------------------------------
    export {
        Na__AnnNotes__Create
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
