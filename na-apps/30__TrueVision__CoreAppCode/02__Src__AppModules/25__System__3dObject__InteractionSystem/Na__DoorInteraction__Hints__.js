// =============================================================================
// TRUEVISION3D - DOOR INTERACTION - HINTS (TIP, LIGHT-UP AND FIRST PROMPT)
// =============================================================================
//
// FILE       : Na__DoorInteraction__Hints__.js
// NAMESPACE  : Na__DoorHints
// MODULE     : 3D Object Interactions - Door Interaction (Hints)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Show people that a door can be opened, and how, in every mode
// CREATED    : 30-Nov-2026
//
// DESCRIPTION:
// - THE TIP. Resting the pointer on a door a person can see brings up a small
//   card beside it in the navigation mode banner's style (white, a pale blue
//   badge with the door icon, a title and one line): what it is and what a
//   press does there. Orbit: "Click to open". Walk and Fly: "Double-click to
//   open and keep it open", or "Kept shut · double-click to open" once a person
//   has set it. On a touch screen a TAP brings the same card up above the
//   finger, and it says "Double-tap".
// - THE LIGHT-UP. While the card shows, the leaf (or leaves) that would move
//   are outlined in blue: an SVG laid over the canvas, never a change to the
//   scene, its materials or its render passes, so nothing else can notice it.
//   It follows a leaf as it swings, and pulses once when a press acts.
// - THE FIRST PROMPT. The first time a door opens by itself in Walk or Fly, a
//   banner in the mode banner's place says doors open as you approach and that
//   a double-click (double-tap) keeps one open or shut. Once a visit, on at
//   most three visits per device, and never again once a person has done it.
// - NEVER IN THE WAY. No full pick runs while a button is held, while the view
//   is moving, or while a tool or a 2D drawing has the view: the pick waits for
//   the pointer and the camera to rest (the occlusion test is about 2.4 ms on
//   a 775k triangle model; the door-only test that hides the tip the moment the
//   pointer leaves a door is a hundredth of that). The card and the outline
//   take no pointer events, and nothing here stops or captures an event.
//
// INTEGRATION:
// - Na__DoorHints__Initialize(camera, canvas, config) once, after the door
//   system (Na__AppFlow__LoadingSequence.js). A design phase switch needs
//   nothing more: the door registry announces itself.
// - Reads and drives nothing but the door system's exports; the tap, the
//   toggles and the per-frame hook come from it (Na__DoorAnim__OnInteraction,
//   Na__DoorAnim__OnFrame).
// - Styles: Na__DoorInteraction__Styles__.css (the prompt wears the mode
//   banner's own classes from Na__UiFeature__Styles__NavigationToolbar__.css).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 01-Dec-2026 - Version 1.1.0 (v2.190.11)
// - Fixtures (Element Assembly Studio Pro's Openable Fronts): the card names a
//   Cupboard Door, a Drawer or a Sliding Cupboard Door, and says only what a
//   press does ("Click to open", "Double-click to close", "Double-tap to
//   open"): a fixture never opens by itself, so there is no "keep it open".
//   Setting one in Walk or Fly does not count as having learned the door
//   prompt, which is about doors opening as you approach.
//
// 30-Nov-2026 - Version 1.0.1 (v2.190.7)
// - The first prompt's "Double-tap" or "Double-click" follows the controls
//   running (<html data-na-controls>), as the mode banner now does, rather than
//   the pointer media query alone.
//
// 30-Nov-2026 - Version 1.0.0 (v2.190.6)
// - Initial build with double-click doors in Walk and Fly: the hover tip, the
//   tap light-up, the outline, the first prompt.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js (projection only)
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------


    // MODULE IMPORTS | The Door System
    // @delegate: ./3dObjectIInteraction__Animation__ClickToOpenDoors__.js
    // ------------------------------------------------------------
    import {
        Na__DoorAnim__DoorRegistry,
        Na__DoorAnim__PickDoorAt,
        Na__DoorAnim__IsManual,
        Na__DoorAnim__IsClickHeld,
        Na__DoorAnim__OnInteraction,
        Na__DoorAnim__OnFrame,
        Na__DoorAnim__MOD_TYPE_FIXED,
        Na__DoorAnim__MOD_TYPE_MVE_ONLY
    } from './3dObjectIInteraction__Animation__ClickToOpenDoors__.js';
    // ------------------------------------------------------------


    // MODULE IMPORTS | Which Way the Viewer Is Moving, and Whether a Drawing Owns the View
    // ------------------------------------------------------------
    import { Na__WalkMode__IsActive }  from '../10__NavigationAndCameras/Na__Navmode__WalkMode__SystemLogic.js';
    import { Na__FlyMode__IsActive }   from '../10__NavigationAndCameras/Na__Navmode__FlyMode__SystemLogic.js';
    import { Na__DrawView__GetCamera } from '../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Elements, the Icon, Storage
    // ------------------------------------------------------------
    const Na__DoorHints__TIP_ID          = 'naDoorTip';
    const Na__DoorHints__OUTLINE_ID      = 'naDoorOutline';
    const Na__DoorHints__PROMPT_ID       = 'naDoorPrompt';
    const Na__DoorHints__ICON_URL        = '01__AppAssets__TrueVision/UiIcons__MenuIcons__NavigationMenu/Icon__NavigationMenu__InteractiveDoor__.svg';
    const Na__DoorHints__SVG_NS          = 'http://www.w3.org/2000/svg';
    const Na__DoorHints__STORE_SHOWN     = 'TrueVision3D__DoorHints__PromptShown';   // <-- How many visits the first prompt has shown on
    const Na__DoorHints__STORE_USED      = 'TrueVision3D__DoorHints__Used';          // <-- '1' once a person has set a door in Walk or Fly
    const Na__DoorHints__TOAST_UP        = '#naNavModeToast.na-nav-mode-toast--visible';
    const Na__DoorHints__DOT             = ' · ';                               // <-- The mode banner's own separator
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Classes
    // ------------------------------------------------------------
    const Na__DoorHints__TIP_VISIBLE     = 'na-door-tip--visible';
    const Na__DoorHints__OUTLINE_VISIBLE = 'na-door-outline--visible';
    const Na__DoorHints__OUTLINE_PULSE   = 'na-door-outline--pulse';
    const Na__DoorHints__PROMPT_VISIBLE  = 'na-nav-mode-toast--visible';
    const Na__DoorHints__CANVAS_HOVER    = 'na-door-hover';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Placement and Stillness
    // ------------------------------------------------------------
    const Na__DoorHints__EDGE_PX          = 8;                                  // <-- Clear of the window's edge
    const Na__DoorHints__MOUSE_OFFSET_X   = 16;                                 // <-- Below and to the right of the pointer, as a tooltip sits
    const Na__DoorHints__MOUSE_OFFSET_Y   = 22;
    const Na__DoorHints__TOUCH_LIFT_PX    = 58;                                 // <-- Above a finger, which hides what is under it
    const Na__DoorHints__DRAG_PX          = 4;                                  // <-- A held mouse that travels this far is a look or an orbit
    const Na__DoorHints__QUICK_MS         = 33;                                 // <-- At most 30 door-only checks a second (0.2 ms each on TV05)
    const Na__DoorHints__STILL_MOVE_M     = 0.0005;                             // <-- 0.5 mm: a camera that moves less is still
    const Na__DoorHints__STILL_TURN       = 0.0002;                             // <-- About a hundredth of a degree in a rotation element
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Door States (as the door system names them)
    // ------------------------------------------------------------
    const Na__DoorHints__STATE_OPEN      = 'OPEN';
    const Na__DoorHints__STATE_OPENING   = 'OPENING';
    const Na__DoorHints__STATE_CLOSING   = 'CLOSING';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Configuration (overridden by the door animation config block)
    // ------------------------------------------------------------
    const Na__DoorHints__Config = {
        enabled           : true,
        hoverDelayMs      : 450,                                                // <-- A pointer rests this long on a door before its tip shows
        hoverWarmMs       : 120,                                                // <-- Moving straight from one door to the next, or along one
        warmWindowMs      : 700,                                                // <-- A tip hidden less than this ago counts as warm
        tapHoldMs         : 2800,                                               // <-- A tapped door's tip stays this long
        restAfterMotionMs : 260,                                                // <-- The view rests this long before the pointer is asked again
        promptHoldMs      : 5000,                                               // <-- The first prompt stays this long
        promptMaxShows    : 3                                                   // <-- Visits per device the first prompt shows on
    };
    // ------------------------------------------------------------


    // MODULE VARIABLES | Everything Else
    // ------------------------------------------------------------
    const Na__DoorHints__State = {
        ready           : false,
        camera          : null,
        canvas          : null,
        tip             : null,
        tipTitle        : null,
        tipHint         : null,
        outline         : null,
        outlinePaths    : [],
        prompt          : null,
        promptTitle     : null,
        promptHint      : null,
        pointer         : { inside : false, down : false, type : 'mouse', x : 0, y : 0, pressX : 0, pressY : 0 },
        shown           : null,                                                 // <-- { doorRecord, panel, pointerType, x, y, holdTimer, wasAnimating }
        hoverTimer      : null,
        restTimer       : null,
        quickAt         : -Infinity,                                            // <-- When the last door-only check ran
        promptTimer     : null,
        promptHideTimer : null,
        lastHiddenAt    : -Infinity,
        pose            : new Float64Array(32),                                 // <-- The camera's world and projection matrices last seen
        poseValid       : false,
        promptThisVisit : false,
        boxes           : new WeakMap()                                         // <-- panel -> [{ mesh, corners }] in the mesh's own frame
    };
    // ------------------------------------------------------------


    // MODULE VARIABLES | Reused Maths
    // ------------------------------------------------------------
    const Na__DoorHints__Cut     = new THREE.Vector3();                         // <-- Where a box edge crosses the near plane
    const Na__DoorHints__Corners = Array.from({ length : 8 }, () => new THREE.Vector3());   // <-- One box's corners, in the camera's frame
    const Na__DoorHints__Points  = [];
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is the Viewer Walking or Flying?
    // ------------------------------------------------------------
    function Na__DoorHints__IsFreeMode() {
        return Na__WalkMode__IsActive() || Na__FlyMode__IsActive();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | May a Hint Show at All?
    // ------------------------------------------------------------
    function Na__DoorHints__CanShow() {
        const state = Na__DoorHints__State;
        if (!state.ready || !Na__DoorHints__Config.enabled) return false;
        if (Na__DoorAnim__DoorRegistry.size === 0) return false;
        if (Na__DoorAnim__IsClickHeld()) return false;                           // <-- A planting or figure tool has the clicks
        if (Na__DrawView__GetCamera()) return false;                             // <-- A plan or an elevation owns the view
        if (typeof document !== 'undefined' && document.hidden) return false;
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is This a Touch-First Device? (as the mode banner decides)
    // ------------------------------------------------------------
    // The controls running decide (Index.html's <html data-na-controls>); the
    // pointer media query only where nothing has marked it.
    // ------------------------------------------------------------
    function Na__DoorHints__IsTouchPrimary() {
        const controls = document.documentElement ? document.documentElement.getAttribute('data-na-controls') : null;
        if (controls === 'touch') return true;
        if (controls === 'mouse') return false;
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
        return window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read and Write the Device's Memory, Quietly
    // ------------------------------------------------------------
    function Na__DoorHints__StoreGet(key) {
        try { return window.localStorage.getItem(key); } catch (error) { return null; }
    }
    function Na__DoorHints__StoreSet(key, value) {
        try { window.localStorage.setItem(key, value); } catch (error) { /* private browsing: forget it */ }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What a Press Acts On: the Leaf of an Independent Pair, Else the Door
    // ------------------------------------------------------------
    function Na__DoorHints__TargetOf(doorRecord, panel) {
        return (doorRecord && doorRecord.isIndependentPanels === true && panel) ? panel : doorRecord;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is It Open, or on Its Way?
    // ------------------------------------------------------------
    // The state, not the progress: a door a person has just set swinging reads
    // as where it is going, so the card says the next thing to do at once.
    // ------------------------------------------------------------
    function Na__DoorHints__IsOpenOrOpening(target) {
        return !!target && (target.state === Na__DoorHints__STATE_OPEN || target.state === Na__DoorHints__STATE_OPENING);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is Any Part of a Door Moving?
    // ------------------------------------------------------------
    function Na__DoorHints__IsAnimating(doorRecord) {
        if (!doorRecord) return false;
        const moving = (state) => state === Na__DoorHints__STATE_OPENING || state === Na__DoorHints__STATE_CLOSING;
        if (doorRecord.isIndependentPanels === true) return (doorRecord.panels || []).some((panel) => moving(panel.state));
        return moving(doorRecord.state);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Same Door, Same Leaf?
    // ------------------------------------------------------------
    function Na__DoorHints__SameTarget(shown, hit) {
        return !!(shown && hit && shown.doorRecord === hit.doorRecord && (shown.panel || null) === (hit.panel || null));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Words
// -----------------------------------------------------------------------------

    // FUNCTION | What the Door Is
    // ------------------------------------------------------------
    function Na__DoorHints__Kind(doorRecord) {
        if (!doorRecord) return 'Door';
        if (doorRecord.isFixture === true) {                                     // <-- v1.1.0+: a cupboard door, drawer or interactive furniture piece
            if (doorRecord.fixtureKind === 'sofabed') return 'Sofa Bed';
            if (doorRecord.fixtureKind === 'drawer')  return 'Drawer';
            if (doorRecord.fixtureKind === 'sliding') return 'Sliding Cupboard Door';
            return 'Cupboard Door';
        }
        if (doorRecord.isBifold === true) return 'Bifold Doors';
        const panels = Array.isArray(doorRecord.panels) ? doorRecord.panels : [];
        if (panels.some((panel) => panel.type === Na__DoorAnim__MOD_TYPE_MVE_ONLY)) return 'Sliding Door';
        const moving = panels.filter((panel) => panel.type !== Na__DoorAnim__MOD_TYPE_FIXED).length;
        return moving >= 2 ? 'Double Doors' : 'Door';
    }
    // ------------------------------------------------------------


    // FUNCTION | What a Press Will Do Here, Now
    // ------------------------------------------------------------
    function Na__DoorHints__HintText(doorRecord, panel, pointerType) {
        const touch = pointerType === 'touch';
        const open  = Na__DoorHints__IsOpenOrOpening(Na__DoorHints__TargetOf(doorRecord, panel));

        if (doorRecord && doorRecord.isFixture === true) {                      // <-- v1.1.0+: a fixture or interactive furniture piece opens on a press only
            const press = touch ? 'Double-tap' : (Na__DoorHints__IsFreeMode() ? 'Double-click' : 'Click');
            if (doorRecord.fixtureKind === 'sofabed') {
                return open ? `${press} to fold into sofa` : `${press} to unfold into bed`;
            }
            return open ? `${press} to close` : `${press} to open`;
        }

        if (!Na__DoorHints__IsFreeMode()) {                                      // <-- Orbit: a click with a mouse, a double-tap with a finger
            if (touch) return open ? 'Double-tap to close' : 'Double-tap to open';
            return open ? 'Click to close' : 'Click to open';
        }

        const press = touch ? 'double-tap' : 'double-click';
        if (Na__DoorAnim__IsManual(doorRecord)) {
            return open ? `Kept open${Na__DoorHints__DOT}${press} to close` : `Kept shut${Na__DoorHints__DOT}${press} to open`;
        }
        const Press = touch ? 'Double-tap' : 'Double-click';
        return open ? `${Press} to close and keep it shut` : `${Press} to open and keep it open`;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Elements
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Tip, Made on First Use
    // ------------------------------------------------------------
    function Na__DoorHints__EnsureTip() {
        const state = Na__DoorHints__State;
        if (state.tip) return state.tip;

        const tip = document.createElement('div');
        tip.id        = Na__DoorHints__TIP_ID;
        tip.className = 'na-door-tip';
        tip.setAttribute('role', 'tooltip');
        tip.setAttribute('aria-hidden', 'true');

        const badge = document.createElement('div');
        badge.className = 'na-door-tip__badge';
        const icon = document.createElement('img');
        icon.className = 'na-door-tip__icon';
        icon.alt       = '';
        icon.draggable = false;
        icon.src       = Na__DoorHints__ICON_URL;
        badge.appendChild(icon);

        const body  = document.createElement('div');
        body.className = 'na-door-tip__body';
        const title = document.createElement('div');
        title.className = 'na-door-tip__title';
        const hint  = document.createElement('div');
        hint.className = 'na-door-tip__hint';
        body.appendChild(title);
        body.appendChild(hint);

        tip.appendChild(badge);
        tip.appendChild(body);
        document.body.appendChild(tip);

        state.tip      = tip;
        state.tipTitle = title;
        state.tipHint  = hint;
        return tip;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Outline Layer, Just Above the Canvas
    // ------------------------------------------------------------
    // Placed straight after the canvas, so every panel that comes later in the
    // page still paints over it.
    // ------------------------------------------------------------
    function Na__DoorHints__EnsureOutline() {
        const state = Na__DoorHints__State;
        if (state.outline) return state.outline;

        const svg = document.createElementNS(Na__DoorHints__SVG_NS, 'svg');
        svg.setAttribute('id', Na__DoorHints__OUTLINE_ID);
        svg.setAttribute('class', 'na-door-outline');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');

        if (state.canvas && state.canvas.parentNode) state.canvas.insertAdjacentElement('afterend', svg);
        else document.body.appendChild(svg);

        state.outline = svg;
        return svg;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Nth Outline Path, Made When First Needed
    // ------------------------------------------------------------
    function Na__DoorHints__PathAt(index) {
        const state = Na__DoorHints__State;
        while (state.outlinePaths.length <= index) {
            const path = document.createElementNS(Na__DoorHints__SVG_NS, 'path');
            state.outline.appendChild(path);
            state.outlinePaths.push(path);
        }
        return state.outlinePaths[index];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The First Prompt, in the Mode Banner's Own Classes
    // ------------------------------------------------------------
    function Na__DoorHints__EnsurePrompt() {
        const state = Na__DoorHints__State;
        if (state.prompt) return state.prompt;

        const prompt = document.createElement('div');
        prompt.id        = Na__DoorHints__PROMPT_ID;
        prompt.className = 'na-nav-mode-toast na-door-prompt';
        prompt.setAttribute('role', 'status');
        prompt.setAttribute('aria-live', 'polite');
        prompt.setAttribute('aria-atomic', 'true');

        const badge = document.createElement('div');
        badge.className = 'na-nav-mode-toast__badge';
        const icon = document.createElement('img');
        icon.className = 'na-nav-mode-toast__icon';
        icon.alt       = '';
        icon.src       = Na__DoorHints__ICON_URL;
        badge.appendChild(icon);

        const body  = document.createElement('div');
        body.className = 'na-nav-mode-toast__body';
        const title = document.createElement('div');
        title.className = 'na-nav-mode-toast__title';
        const hint  = document.createElement('div');
        hint.className = 'na-nav-mode-toast__hint';
        body.appendChild(title);
        body.appendChild(hint);

        prompt.appendChild(badge);
        prompt.appendChild(body);
        document.body.appendChild(prompt);

        state.prompt      = prompt;
        state.promptTitle = title;
        state.promptHint  = hint;
        return prompt;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Placing the Tip and Drawing the Outline
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Put the Tip Beside the Pointer, Inside the Window
    // ------------------------------------------------------------
    function Na__DoorHints__PlaceTip(x, y, pointerType) {
        const tip = Na__DoorHints__State.tip;
        if (!tip) return;

        const width  = tip.offsetWidth  || 220;
        const height = tip.offsetHeight || 48;
        const viewW  = window.innerWidth;
        const viewH  = window.innerHeight;
        const edge   = Na__DoorHints__EDGE_PX;
        let left, top;

        if (pointerType === 'touch') {
            left = x - width / 2;
            top  = y - height - Na__DoorHints__TOUCH_LIFT_PX;
            if (top < edge) top = y + Na__DoorHints__TOUCH_LIFT_PX;              // <-- No room above: below the finger instead
        } else {
            left = x + Na__DoorHints__MOUSE_OFFSET_X;
            top  = y + Na__DoorHints__MOUSE_OFFSET_Y;
            if (left + width  > viewW - edge) left = x - Na__DoorHints__MOUSE_OFFSET_X - width;
            if (top  + height > viewH - edge) top  = y - 12 - height;
        }

        left = Math.min(Math.max(left, edge), Math.max(edge, viewW - width  - edge));
        top  = Math.min(Math.max(top,  edge), Math.max(edge, viewH - height - edge));
        tip.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Leaves That Would Move
    // ------------------------------------------------------------
    function Na__DoorHints__PanelsToOutline(doorRecord, panel) {
        if (doorRecord.isIndependentPanels === true && panel) return [panel];
        const panels = Array.isArray(doorRecord.panels) ? doorRecord.panels : [];
        const moving = panels.filter((entry) => entry.type !== Na__DoorAnim__MOD_TYPE_FIXED);
        return moving.length > 0 ? moving : panels;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Leaf's Boxes: the Corners of Each of Its Meshes
    // ------------------------------------------------------------
    // Eight corners a mesh, in the mesh's own frame, read once: the hull of them
    // all on the screen is the leaf's outline, handles included.
    // ------------------------------------------------------------
    function Na__DoorHints__BoxesOf(panel) {
        const state = Na__DoorHints__State;
        const known = state.boxes.get(panel);
        if (known) return known;

        const boxes = [];
        const root  = panel && panel.modObjectMesh;
        if (root && typeof root.traverse === 'function') {
            root.traverse((child) => {
                if (!child.isMesh || child.isLineSegments2 || child.isLine2) return;
                const geometry = child.geometry;
                if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
                if (!geometry.boundingBox) geometry.computeBoundingBox();
                const box = geometry.boundingBox;
                if (!box || box.isEmpty()) return;
                const corners = [];
                for (let i = 0; i < 8; i++) {
                    corners.push(new THREE.Vector3(
                        (i & 1) ? box.max.x : box.min.x,
                        (i & 2) ? box.max.y : box.min.y,
                        (i & 4) ? box.max.z : box.min.z
                    ));
                }
                boxes.push({ mesh : child, corners : corners });
            });
        }

        state.boxes.set(panel, boxes);
        return boxes;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Point in the Camera's Frame, on the Screen
    // ------------------------------------------------------------
    function Na__DoorHints__PushScreenPoint(viewPoint, camera, width, height, out) {
        Na__DoorHints__Cut.copy(viewPoint).applyMatrix4(camera.projectionMatrix);   // <-- Perspective divide included
        out.push([(Na__DoorHints__Cut.x + 1) * 0.5 * width, (1 - Na__DoorHints__Cut.y) * 0.5 * height]);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Leaf's Outline Points on the Screen, or False
    // ------------------------------------------------------------
    // Each mesh's box is cut by the camera's near plane first: the corners in
    // front of the camera, and the points where its twelve edges cross the
    // plane. The hull of those is the outline of what can be seen, so a leaf
    // swung open right beside the viewer (standing in a doorway) still lights up.
    // ------------------------------------------------------------
    function Na__DoorHints__ProjectPanel(panel, camera, width, height, out) {
        out.length = 0;
        if (panel && panel.modObjectMesh && panel.modObjectMesh.visible === false) return false;
        const boxes = Na__DoorHints__BoxesOf(panel);
        if (boxes.length === 0) return false;
        const near    = Number.isFinite(camera.near) && camera.near > 0 ? camera.near : 0.01;
        const planeZ  = -near * 1.001;                                           // <-- A hair in front of the near plane
        const corners = Na__DoorHints__Corners;

        for (let b = 0; b < boxes.length; b++) {
            const mesh = boxes[b].mesh;
            mesh.updateWorldMatrix(true, false);
            const local = boxes[b].corners;
            for (let c = 0; c < 8; c++) {
                corners[c].copy(local[c]).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
            }

            for (let c = 0; c < 8; c++) {
                if (corners[c].z <= planeZ) Na__DoorHints__PushScreenPoint(corners[c], camera, width, height, out);
            }

            for (let c = 0; c < 8; c++) {                                        // <-- The twelve edges: corners one bit apart
                for (let bit = 1; bit <= 4; bit <<= 1) {
                    if (c & bit) continue;
                    const a = corners[c], e = corners[c | bit];
                    const aFront = a.z <= planeZ, eFront = e.z <= planeZ;
                    if (aFront === eFront) continue;
                    const t = (planeZ - a.z) / (e.z - a.z);
                    Na__DoorHints__Cut.copy(a).lerp(e, t);
                    Na__DoorHints__PushScreenPoint(Na__DoorHints__Cut.clone(), camera, width, height, out);
                }
            }
        }
        return out.length >= 3;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Convex Hull of Points on the Screen (Monotone Chain)
    // ------------------------------------------------------------
    function Na__DoorHints__Hull(points) {
        if (points.length < 3) return points.slice();
        const sorted = points.slice().sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
        const cross  = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

        const lower = [];
        for (let i = 0; i < sorted.length; i++) {
            while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], sorted[i]) <= 0) lower.pop();
            lower.push(sorted[i]);
        }
        const upper = [];
        for (let i = sorted.length - 1; i >= 0; i--) {
            while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], sorted[i]) <= 0) upper.pop();
            upper.push(sorted[i]);
        }
        lower.pop();
        upper.pop();
        return lower.concat(upper);
    }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Outline Round the Shown Door's Moving Leaves
    // ------------------------------------------------------------
    function Na__DoorHints__DrawOutline() {
        const state  = Na__DoorHints__State;
        const shown  = state.shown;
        const svg    = state.outline;
        const camera = state.camera;
        const canvas = state.canvas;
        if (!shown || !svg || !camera || !canvas) return;

        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) {
            svg.classList.remove(Na__DoorHints__OUTLINE_VISIBLE);
            return;
        }

        svg.style.left   = `${rect.left}px`;
        svg.style.top    = `${rect.top}px`;
        svg.style.width  = `${rect.width}px`;
        svg.style.height = `${rect.height}px`;
        svg.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);

        camera.updateMatrixWorld();                                              // <-- Where the camera is this frame (and its inverse)
        const panels = Na__DoorHints__PanelsToOutline(shown.doorRecord, shown.panel);
        let drawn = 0;

        if (shown.doorRecord && shown.doorRecord.hasStagedPanels === true) {     // <-- Multi-part staged furniture: one clean unified hull, never overlapping boxes
            const combined = [];
            for (let p = 0; p < panels.length; p++) {
                if (Na__DoorHints__ProjectPanel(panels[p], camera, rect.width, rect.height, Na__DoorHints__Points)) {
                    for (let i = 0; i < Na__DoorHints__Points.length; i++) combined.push(Na__DoorHints__Points[i]);
                }
            }
            const path0 = Na__DoorHints__PathAt(0);
            const hull  = combined.length >= 3 ? Na__DoorHints__Hull(combined) : [];
            if (hull.length >= 3) {
                let d = `M${hull[0][0].toFixed(1)} ${hull[0][1].toFixed(1)}`;
                for (let i = 1; i < hull.length; i++) d += ` L${hull[i][0].toFixed(1)} ${hull[i][1].toFixed(1)}`;
                path0.setAttribute('d', `${d} Z`);
                drawn = 1;
            } else {
                path0.setAttribute('d', '');
            }
            for (let i = 1; i < state.outlinePaths.length; i++) state.outlinePaths[i].setAttribute('d', '');
        } else {
            for (let p = 0; p < panels.length; p++) {
                const path = Na__DoorHints__PathAt(p);
                if (!Na__DoorHints__ProjectPanel(panels[p], camera, rect.width, rect.height, Na__DoorHints__Points)) {
                    path.setAttribute('d', '');
                    continue;
                }
                const hull = Na__DoorHints__Hull(Na__DoorHints__Points);
                if (hull.length < 3) {
                    path.setAttribute('d', '');
                    continue;
                }
                let d = `M${hull[0][0].toFixed(1)} ${hull[0][1].toFixed(1)}`;
                for (let i = 1; i < hull.length; i++) d += ` L${hull[i][0].toFixed(1)} ${hull[i][1].toFixed(1)}`;
                path.setAttribute('d', `${d} Z`);
                drawn++;
            }
            for (let i = panels.length; i < state.outlinePaths.length; i++) state.outlinePaths[i].setAttribute('d', '');
        }

        svg.classList.toggle(Na__DoorHints__OUTLINE_VISIBLE, drawn > 0);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Pulse of the Outline When a Press Acts
    // ------------------------------------------------------------
    function Na__DoorHints__Pulse() {
        const svg = Na__DoorHints__State.outline;
        if (!svg) return;
        svg.classList.remove(Na__DoorHints__OUTLINE_PULSE);
        void svg.getBoundingClientRect();                                        // <-- Restart the animation
        svg.classList.add(Na__DoorHints__OUTLINE_PULSE);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Showing and Hiding
// -----------------------------------------------------------------------------

    // FUNCTION | Show the Card and the Outline for a Door
    // ------------------------------------------------------------
    // options.holdMs > 0 takes them down after that long (a tap: no pointer
    // rests on a touch screen). options.pulse pulses the outline once.
    // ------------------------------------------------------------
    function Na__DoorHints__Show(hit, x, y, pointerType, options) {
        if (!hit || !hit.doorRecord) return;
        const state = Na__DoorHints__State;
        const tip   = Na__DoorHints__EnsureTip();
        Na__DoorHints__EnsureOutline();
        Na__DoorHints__HidePrompt();                                             // <-- They have found a door: the first prompt has done its job

        if (state.shown && state.shown.holdTimer) clearTimeout(state.shown.holdTimer);
        state.shown = {
            doorRecord   : hit.doorRecord,
            panel        : hit.panel || null,
            pointerType  : pointerType === 'touch' ? 'touch' : 'mouse',
            x            : x,
            y            : y,
            holdTimer    : null,
            wasAnimating : true                                                  // <-- Draw on the next frame whatever it holds
        };

        tip.dataset.pointer = state.shown.pointerType;
        Na__DoorHints__RefreshText();
        tip.classList.add(Na__DoorHints__TIP_VISIBLE);
        tip.setAttribute('aria-hidden', 'false');

        Na__DoorHints__DrawOutline();
        if (options && options.pulse === true) Na__DoorHints__Pulse();
        if (state.canvas) state.canvas.classList.toggle(Na__DoorHints__CANVAS_HOVER, state.shown.pointerType !== 'touch');
        Na__DoorHints__StorePose();

        const holdMs = options && Number.isFinite(options.holdMs) ? options.holdMs : 0;
        if (holdMs > 0) {
            const shownNow = state.shown;
            shownNow.holdTimer = setTimeout(() => {
                if (Na__DoorHints__State.shown === shownNow) Na__DoorHints__Hide('held');
            }, holdMs);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Say Again What a Press Will Do (the Door Moved or Was Set)
    // ------------------------------------------------------------
    function Na__DoorHints__RefreshText() {
        const state = Na__DoorHints__State;
        const shown = state.shown;
        if (!shown || !state.tipTitle || !state.tipHint) return;
        state.tipTitle.textContent = Na__DoorHints__Kind(shown.doorRecord);
        state.tipHint.textContent  = Na__DoorHints__HintText(shown.doorRecord, shown.panel, shown.pointerType);
        Na__DoorHints__PlaceTip(shown.x, shown.y, shown.pointerType);           // <-- The words may have changed its width
    }
    // ------------------------------------------------------------


    // FUNCTION | Take the Card and the Outline Down
    // ------------------------------------------------------------
    function Na__DoorHints__Hide(reason) {
        const state = Na__DoorHints__State;
        const shown = state.shown;
        if (!shown) return;
        if (shown.holdTimer) clearTimeout(shown.holdTimer);

        state.shown        = null;
        state.lastHiddenAt = performance.now();
        if (state.tip) {
            state.tip.classList.remove(Na__DoorHints__TIP_VISIBLE);
            state.tip.setAttribute('aria-hidden', 'true');
            state.tip.dataset.hiddenBy = reason || '';
        }
        if (state.outline) {
            state.outline.classList.remove(Na__DoorHints__OUTLINE_VISIBLE);
            state.outline.classList.remove(Na__DoorHints__OUTLINE_PULSE);
        }
        if (state.canvas) state.canvas.classList.remove(Na__DoorHints__CANVAS_HOVER);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Hover: Asking When the Pointer Rests
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Stop Any Pick Waiting to Run
    // ------------------------------------------------------------
    function Na__DoorHints__CancelHoverPick() {
        const state = Na__DoorHints__State;
        if (state.hoverTimer !== null) {
            clearTimeout(state.hoverTimer);
            state.hoverTimer = null;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ask Once the Pointer Has Rested This Long
    // ------------------------------------------------------------
    function Na__DoorHints__SchedulePick(delayMs) {
        const state = Na__DoorHints__State;
        Na__DoorHints__CancelHoverPick();
        state.hoverTimer = setTimeout(() => {
            state.hoverTimer = null;
            Na__DoorHints__RunHoverPick();
        }, Math.max(0, delayMs || 0));
    }
    // ------------------------------------------------------------


    // FUNCTION | The Full Pick for a Resting Pointer (with the Occlusion Test)
    // ------------------------------------------------------------
    function Na__DoorHints__RunHoverPick() {
        const state   = Na__DoorHints__State;
        const pointer = state.pointer;
        if (!pointer.inside || pointer.down || pointer.type === 'touch') return;
        if (!Na__DoorHints__CanShow()) {
            Na__DoorHints__Hide('unavailable');
            return;
        }

        const hit = Na__DoorAnim__PickDoorAt(pointer.x, pointer.y);
        if (!hit) {
            if (state.shown && state.shown.pointerType !== 'touch') Na__DoorHints__Hide('nothing');
            return;
        }
        if (state.shown && Na__DoorHints__SameTarget(state.shown, hit)) {
            state.shown.x = pointer.x;
            state.shown.y = pointer.y;
            Na__DoorHints__PlaceTip(pointer.x, pointer.y, state.shown.pointerType);
            return;
        }
        Na__DoorHints__Show(hit, pointer.x, pointer.y, 'mouse', null);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ask Again Once the View Has Rested
    // ------------------------------------------------------------
    // After a look drag, a walk or an orbit, a pointer left resting on a door
    // gets its card without having to move.
    // ------------------------------------------------------------
    function Na__DoorHints__ArmRestPick() {
        const state = Na__DoorHints__State;
        if (state.restTimer !== null) clearTimeout(state.restTimer);
        state.restTimer = setTimeout(() => {
            state.restTimer = null;
            const pointer = state.pointer;
            if (pointer.inside && !pointer.down && pointer.type !== 'touch') Na__DoorHints__SchedulePick(0);
        }, Na__DoorHints__Config.restAfterMotionMs);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Camera: Still or Moving
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Remember Where the Camera Is
    // ------------------------------------------------------------
    function Na__DoorHints__StorePose() {
        const state  = Na__DoorHints__State;
        const camera = state.camera;
        if (!camera) return;
        camera.updateMatrixWorld();
        const world = camera.matrixWorld.elements;
        const lens  = camera.projectionMatrix.elements;
        for (let i = 0; i < 16; i++) {
            state.pose[i]      = world[i];
            state.pose[16 + i] = lens[i];
        }
        state.poseValid = true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Has the Camera Moved, Turned or Changed Lens Since?
    // ------------------------------------------------------------
    // Elements 12 to 14 of the world matrix are its position in metres; the rest
    // are its turn. A camera at rest in Walk is drawn every frame, so only a real
    // move counts.
    // ------------------------------------------------------------
    function Na__DoorHints__PoseChanged() {
        const state = Na__DoorHints__State;
        if (!state.poseValid) return true;
        const world = state.camera.matrixWorld.elements;
        const lens  = state.camera.projectionMatrix.elements;
        for (let i = 0; i < 16; i++) {
            const tolerance = (i >= 12 && i <= 14) ? Na__DoorHints__STILL_MOVE_M : Na__DoorHints__STILL_TURN;
            if (Math.abs(world[i] - state.pose[i]) > tolerance) return true;
            if (Math.abs(lens[i] - state.pose[16 + i]) > Na__DoorHints__STILL_TURN) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Each 3D Frame, After the Doors Move
    // ------------------------------------------------------------
    // Cheap unless something shows or a mouse is over the model: then one look
    // at the camera's matrices, and the outline drawn while its door swings.
    // ------------------------------------------------------------
    function Na__DoorHints__OnFrame() {
        const state = Na__DoorHints__State;
        if (!state.ready || !state.camera) return;
        if (!state.shown && !state.pointer.inside) return;

        state.camera.updateMatrixWorld();
        if (Na__DoorHints__PoseChanged()) {
            Na__DoorHints__StorePose();
            if (state.shown) Na__DoorHints__Hide('camera');                      // <-- The view moved: the card no longer points at the door
            Na__DoorHints__CancelHoverPick();
            if (state.pointer.inside && state.pointer.type !== 'touch') Na__DoorHints__ArmRestPick();
            return;
        }

        const shown = state.shown;
        if (!shown) return;
        const animating = Na__DoorHints__IsAnimating(shown.doorRecord);
        if (animating || shown.wasAnimating) Na__DoorHints__DrawOutline();       // <-- And once more as it comes to rest
        shown.wasAnimating = animating;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The First Prompt
// -----------------------------------------------------------------------------

    // FUNCTION | Take the First Prompt Down
    // ------------------------------------------------------------
    function Na__DoorHints__HidePrompt() {
        const state = Na__DoorHints__State;
        if (state.promptTimer !== null)     { clearTimeout(state.promptTimer);     state.promptTimer = null; }
        if (state.promptHideTimer !== null) { clearTimeout(state.promptHideTimer); state.promptHideTimer = null; }
        if (state.prompt) state.prompt.classList.remove(Na__DoorHints__PROMPT_VISIBLE);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show the First Prompt, Once the Mode Banner Has Gone
    // ------------------------------------------------------------
    function Na__DoorHints__ShowPrompt() {
        const state = Na__DoorHints__State;
        state.promptTimer = null;
        if (!Na__DoorHints__IsFreeMode() || !Na__DoorHints__CanShow()) return;
        if (document.querySelector(Na__DoorHints__TOAST_UP)) {                  // <-- The mode banner holds the place: wait for it
            state.promptTimer = setTimeout(Na__DoorHints__ShowPrompt, 800);
            return;
        }

        const shownBefore = parseInt(Na__DoorHints__StoreGet(Na__DoorHints__STORE_SHOWN) || '0', 10) || 0;
        Na__DoorHints__StoreSet(Na__DoorHints__STORE_SHOWN, String(shownBefore + 1));

        const prompt = Na__DoorHints__EnsurePrompt();
        const touch  = Na__DoorHints__IsTouchPrimary();
        state.promptTitle.textContent = 'Doors open as you approach';
        state.promptHint.textContent  = touch
            ? 'Double-tap a door to keep it open or shut'
            : 'Double-click a door to keep it open or shut';
        prompt.classList.add(Na__DoorHints__PROMPT_VISIBLE);

        state.promptHideTimer = setTimeout(Na__DoorHints__HidePrompt, Na__DoorHints__Config.promptHoldMs);
        console.log('[DoorHints] First prompt shown');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Door Opened by Itself: Is This the Moment to Say So?
    // ------------------------------------------------------------
    function Na__DoorHints__MaybePrompt() {
        const state = Na__DoorHints__State;
        if (state.promptThisVisit) return;
        if (!Na__DoorHints__Config.enabled || Na__DoorHints__Config.promptMaxShows <= 0) return;
        if (!Na__DoorHints__IsFreeMode()) return;
        state.promptThisVisit = true;                                            // <-- Once a visit, whatever happens next

        if (Na__DoorHints__StoreGet(Na__DoorHints__STORE_USED) === '1') return;  // <-- They have done it: they know
        const shownBefore = parseInt(Na__DoorHints__StoreGet(Na__DoorHints__STORE_SHOWN) || '0', 10) || 0;
        if (shownBefore >= Na__DoorHints__Config.promptMaxShows) return;

        const bannerUp = !!document.querySelector(Na__DoorHints__TOAST_UP);
        state.promptTimer = setTimeout(Na__DoorHints__ShowPrompt, bannerUp ? 2700 : 600);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Person Has Set a Door in Walk or Fly: No More Prompts
    // ------------------------------------------------------------
    function Na__DoorHints__MarkUsed() {
        Na__DoorHints__StoreSet(Na__DoorHints__STORE_USED, '1');
        Na__DoorHints__HidePrompt();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Events
// -----------------------------------------------------------------------------

    // SUB FUNCTION | A Mouse or Pen Moves Over the Model
    // ------------------------------------------------------------
    function Na__DoorHints__OnPointerMove(event) {
        if (event.pointerType === 'touch') return;                               // <-- A finger has no hover: the door system reports taps
        const state   = Na__DoorHints__State;
        const pointer = state.pointer;
        pointer.inside = true;
        pointer.type   = event.pointerType || 'mouse';
        pointer.x      = event.clientX;
        pointer.y      = event.clientY;

        if (event.buttons !== 0) {                                               // <-- Held: a look, an orbit, a pan, or a click on its way
            pointer.down = true;
            if (Math.hypot(event.clientX - pointer.pressX, event.clientY - pointer.pressY) > Na__DoorHints__DRAG_PX) {
                Na__DoorHints__Hide('drag');
                Na__DoorHints__CancelHoverPick();
            }
            return;
        }
        pointer.down = false;

        if (!Na__DoorHints__CanShow()) {
            Na__DoorHints__Hide('unavailable');
            Na__DoorHints__CancelHoverPick();
            return;
        }

        // AT MOST 30 QUICK CHECKS A SECOND | Between them the card follows the pointer and the rest pick waits
        const now = performance.now();
        if (now - state.quickAt < Na__DoorHints__QUICK_MS) {
            if (state.shown && state.shown.pointerType !== 'touch') {
                state.shown.x = event.clientX;
                state.shown.y = event.clientY;
                Na__DoorHints__PlaceTip(event.clientX, event.clientY, state.shown.pointerType);
                Na__DoorHints__SchedulePick(Na__DoorHints__Config.hoverWarmMs);
            } else {
                const warmNow = (now - state.lastHiddenAt) < Na__DoorHints__Config.warmWindowMs;
                Na__DoorHints__SchedulePick(warmNow ? Na__DoorHints__Config.hoverWarmMs : Na__DoorHints__Config.hoverDelayMs);
            }
            return;
        }
        state.quickAt = now;

        // QUICK CHECK | The door meshes alone: off every door, the card goes at once
        const candidate = Na__DoorAnim__PickDoorAt(event.clientX, event.clientY, { skipOcclusion : true });
        if (!candidate) {
            if (state.shown && state.shown.pointerType !== 'touch') Na__DoorHints__Hide('left');
            Na__DoorHints__CancelHoverPick();
            return;
        }

        if (state.shown && Na__DoorHints__SameTarget(state.shown, candidate)) {
            state.shown.x = event.clientX;
            state.shown.y = event.clientY;
            Na__DoorHints__PlaceTip(event.clientX, event.clientY, state.shown.pointerType);
            Na__DoorHints__SchedulePick(Na__DoorHints__Config.hoverWarmMs);      // <-- Still the door they see? Asked when the pointer rests
            return;
        }

        if (state.shown) Na__DoorHints__Hide('another');
        const warm = (performance.now() - state.lastHiddenAt) < Na__DoorHints__Config.warmWindowMs;
        Na__DoorHints__SchedulePick(warm ? Na__DoorHints__Config.hoverWarmMs : Na__DoorHints__Config.hoverDelayMs);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | A Press Begins on the Model
    // ------------------------------------------------------------
    // The card stays through a left click (a double-click updates it); only a
    // drag, seen in the move handler, takes it down. Any other button is a pan
    // or the right-click menu, which the card would sit behind: it goes at once.
    // ------------------------------------------------------------
    function Na__DoorHints__OnPointerDown(event) {
        if (event.pointerType === 'touch') return;
        const pointer = Na__DoorHints__State.pointer;
        pointer.down   = true;
        pointer.pressX = event.clientX;
        pointer.pressY = event.clientY;
        Na__DoorHints__CancelHoverPick();
        if (event.button !== 0) Na__DoorHints__Hide('other-button');
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | A Press Ends Anywhere
    // ------------------------------------------------------------
    function Na__DoorHints__OnWindowPointerUp(event) {
        if (event.pointerType === 'touch') return;
        Na__DoorHints__State.pointer.down = false;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Pointer Leaves the Model
    // ------------------------------------------------------------
    // A finger "leaves" after every lift, so a tap's card is not taken down here.
    // ------------------------------------------------------------
    function Na__DoorHints__OnPointerLeave(event) {
        if (event.pointerType === 'touch') return;
        const state = Na__DoorHints__State;
        state.pointer.inside = false;
        Na__DoorHints__CancelHoverPick();
        if (state.restTimer !== null) { clearTimeout(state.restTimer); state.restTimer = null; }
        if (state.shown && state.shown.pointerType !== 'touch') Na__DoorHints__Hide('leave');
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Wheel Zooms
    // ------------------------------------------------------------
    function Na__DoorHints__OnWheel() {
        Na__DoorHints__Hide('wheel');
        Na__DoorHints__CancelHoverPick();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Escape Puts Everything Away
    // ------------------------------------------------------------
    function Na__DoorHints__OnKeyDown(event) {
        if (event.key !== 'Escape') return;                                      // <-- Moving keys move the camera, which the frame check sees
        Na__DoorHints__Hide('escape');
        Na__DoorHints__HidePrompt();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Navigation Mode Changed (the Mode Banner Takes the Stage)
    // ------------------------------------------------------------
    function Na__DoorHints__OnModeChanged() {
        Na__DoorHints__Hide('mode');
        Na__DoorHints__CancelHoverPick();
        Na__DoorHints__HidePrompt();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | A Plan or an Elevation Came or Went
    // ------------------------------------------------------------
    function Na__DoorHints__OnDrawingChanged() {
        Na__DoorHints__Hide('drawing');
        Na__DoorHints__CancelHoverPick();
        Na__DoorHints__HidePrompt();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | What the Door System Says People Did
    // ------------------------------------------------------------
    function Na__DoorHints__OnDoorInteraction(detail) {
        if (!detail) return;
        const state = Na__DoorHints__State;

        switch (detail.kind) {
            case 'tap': {                                                        // <-- A finger tapped once: light the door up, or put the card away
                if (!detail.hit) {
                    if (state.shown && state.shown.pointerType === 'touch') Na__DoorHints__Hide('tap-elsewhere');
                    return;
                }
                if (!Na__DoorHints__CanShow()) return;
                Na__DoorHints__Show(detail.hit, detail.clientX, detail.clientY, 'touch', { holdMs : Na__DoorHints__Config.tapHoldMs });
                return;
            }
            case 'toggled': {                                                    // <-- A press acted: say what the next one does, and pulse
                if (detail.freeMode === true && detail.fixture !== true) Na__DoorHints__MarkUsed();   // <-- v1.1.0: the prompt is about doors that open by themselves
                if (!detail.hit || !Na__DoorHints__CanShow()) return;
                const touch = detail.pointerType === 'touch';
                Na__DoorHints__Show(detail.hit, detail.clientX, detail.clientY, touch ? 'touch' : 'mouse', {
                    holdMs : touch ? Na__DoorHints__Config.tapHoldMs : 0,
                    pulse  : true
                });
                return;
            }
            case 'animated': {                                                   // <-- Any door set moving: the card's words may be out of date
                if (state.shown && state.shown.doorRecord === detail.doorRecord) Na__DoorHints__RefreshText();
                if (detail.source === 'proximity' && detail.opening === true) Na__DoorHints__MaybePrompt();
                return;
            }
            case 'manual': {
                if (state.shown && state.shown.doorRecord === detail.doorRecord) Na__DoorHints__RefreshText();
                return;
            }
            case 'registry': {                                                   // <-- New door records: whatever showed belonged to the old ones
                Na__DoorHints__Hide('registry');
                Na__DoorHints__CancelHoverPick();
                state.boxes = new WeakMap();
                return;
            }
            default:
                return;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read the Hint Settings From the Door Animation Config Block
    // ------------------------------------------------------------
    function Na__DoorHints__ApplyConfig(config) {
        if (!config || typeof config !== 'object') return;
        const prefix = '3dObject__Interaction__DoorHints__';
        if (typeof config[`${prefix}Enabled`] === 'boolean') Na__DoorHints__Config.enabled = config[`${prefix}Enabled`];

        const readCount = (key, field, allowZero) => {
            const value = config[`${prefix}${key}`];
            if (Number.isFinite(value) && (value > 0 || (allowZero && value === 0))) Na__DoorHints__Config[field] = value;
        };
        readCount('HoverDelayMs',      'hoverDelayMs',      false);
        readCount('HoverWarmMs',       'hoverWarmMs',       false);
        readCount('TapHoldMs',         'tapHoldMs',         false);
        readCount('RestAfterMotionMs', 'restAfterMotionMs', false);
        readCount('PromptHoldMs',      'promptHoldMs',      false);
        readCount('PromptMaxShows',    'promptMaxShows',    true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Start the Door Hints (Once; Later Calls Do Nothing)
    // ------------------------------------------------------------
    function Na__DoorHints__Initialize(camera, canvas, config) {
        const state = Na__DoorHints__State;
        if (state.ready) return true;
        if (!camera || !canvas || typeof document === 'undefined') return false;

        Na__DoorHints__ApplyConfig(config);
        if (!Na__DoorHints__Config.enabled) {
            console.log('[DoorHints] Door hints switched off in the app config');
            return false;
        }

        state.camera = camera;
        state.canvas = canvas;

        const passive = { passive : true };
        canvas.addEventListener('pointermove',  Na__DoorHints__OnPointerMove,  passive);
        canvas.addEventListener('pointerdown',  Na__DoorHints__OnPointerDown,  passive);
        canvas.addEventListener('pointerleave', Na__DoorHints__OnPointerLeave, passive);
        canvas.addEventListener('wheel',        Na__DoorHints__OnWheel,        passive);
        window.addEventListener('pointerup',    Na__DoorHints__OnWindowPointerUp, passive);
        window.addEventListener('keydown',      Na__DoorHints__OnKeyDown);
        window.addEventListener('blur', () => { Na__DoorHints__Hide('blur'); Na__DoorHints__CancelHoverPick(); });
        window.addEventListener('na-navigation-mode-changed', Na__DoorHints__OnModeChanged);
        window.addEventListener('na-floorplan-mode-changed',  Na__DoorHints__OnDrawingChanged);
        window.addEventListener('na-elevation-mode-changed',  Na__DoorHints__OnDrawingChanged);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) { Na__DoorHints__Hide('hidden'); Na__DoorHints__CancelHoverPick(); }
        });

        Na__DoorAnim__OnInteraction(Na__DoorHints__OnDoorInteraction);
        Na__DoorAnim__OnFrame(Na__DoorHints__OnFrame);

        state.ready = true;
        console.log('[DoorHints] Door hints ready (hover tip, tap light-up, first prompt)');
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | What the Hints Show Now (for checks and the MCP)
    // ------------------------------------------------------------
    function Na__DoorHints__Describe() {
        const state = Na__DoorHints__State;
        const shown = state.shown;
        const tipVisible = !!(state.tip && state.tip.classList.contains(Na__DoorHints__TIP_VISIBLE));
        const paths = state.outlinePaths.map((path) => path.getAttribute('d') || '').filter((d) => d.length > 0);
        return {
            ready         : state.ready,
            shown         : shown ? {
                door        : shown.doorRecord.adrName,
                key         : shown.doorRecord.registryKey || shown.doorRecord.adrName,
                fixture     : shown.doorRecord.isFixture === true,               // <-- v1.1.0
                leaf        : shown.panel && shown.panel.modObjectMesh ? shown.panel.modObjectMesh.name : null,
                pointerType : shown.pointerType,
                manual      : Na__DoorAnim__IsManual(shown.doorRecord)
            } : null,
            tipVisible    : tipVisible,
            title         : state.tipTitle ? state.tipTitle.textContent : null,
            hint          : state.tipHint ? state.tipHint.textContent : null,
            hiddenBy      : state.tip ? (state.tip.dataset.hiddenBy || null) : null,
            outlineShown  : !!(state.outline && state.outline.classList.contains(Na__DoorHints__OUTLINE_VISIBLE)),
            outlinePaths  : paths.length,
            promptVisible : !!(state.prompt && state.prompt.classList.contains(Na__DoorHints__PROMPT_VISIBLE)),
            promptText    : state.prompt ? `${state.promptTitle.textContent} | ${state.promptHint.textContent}` : null,
            pointer       : { ...state.pointer }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Door Hints API
    // ------------------------------------------------------------
    export {
        Na__DoorHints__Initialize,                                               // <-- Once, after the door system
        Na__DoorHints__Hide,                                                     // <-- Take the card and outline down
        Na__DoorHints__HidePrompt,                                               // <-- Take the first prompt down
        Na__DoorHints__Describe                                                  // <-- What shows now, as plain values
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
