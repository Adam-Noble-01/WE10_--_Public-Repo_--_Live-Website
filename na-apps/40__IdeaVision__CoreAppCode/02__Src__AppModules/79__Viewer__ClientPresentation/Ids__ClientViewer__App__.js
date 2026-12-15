// =============================================================================
// IDEASPACE - CLIENT VIEWER - THE PAGE (IDEAVISION)
// =============================================================================
//
// FILE       : Ids__ClientViewer__App__.js
// NAMESPACE  : Ids__ClientViewer
// MODULE     : ClientViewer
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The client's view of a job's Presentation page: read the page
//              (from /present/<CODE>/data on IdeaSpace, or from its public
//              copy on cdn.noble-architecture.com), draw it, and let the
//              client move around it (drag, wheel, pinch, keys) and step
//              through its frames (the top-level regions) like slides
// CREATED    : 23-Nov-2026
//
// DESCRIPTION:
// - ADAM'S BRIEF (23-Nov-2026): "a new way for me to present (in a navigatable
//   viewer) to clients: a project and my ideas, with the aim of receiving
//   feedback". Comments and approval come later; this page is their home.
// - READ ONLY BY CONSTRUCTION: it never loads the editing app and never holds
//   Adam's token. Every address is relative to its own, so it works at
//   /present/SK02 locally and /ideaspace/present/SK02 on Na-Server.
// - FRAMES: the page's top-level regions, top to bottom then left to right. The
//   strip lists them; Previous and Next (and the arrow keys) fly to each, and
//   Overview (Home or 0) shows the whole page. A page with no regions is shown
//   whole, with no strip.
// - A REFUSED BOARD (switched off in the Project Hub, or no such board) shows a
//   plain message, never server detail.
// - LIVE ENOUGH: the page is read again about every 10 s while the tab is in
//   view, and when it comes back into view, so a client looking at it while
//   Adam presents sees his latest arrangement.
// - TWO HOMES, ONE VIEWER: on IdeaSpace (/present/<CODE>, the LAN view) it
//   reads <CODE>/data beside itself. On the website (NaWeb
//   na-apps/40__IdeaVision__CoreAppCode/index.html?project=SK02, the page's
//   <meta name="ids-viewer-mode" content="cdn">) it trusts only ?project=,
//   finds the year and folder in ProjectVision's master index, shows
//   nothing unless the index says subApps.ideaVision is true, and reads the
//   copy the IdeaVision Publisher keeps on R2. A 403 or 404 there clears the
//   page: when Adam closes the door, open tabs lose the board too.
// - TESTS ONLY: ?ids-test-base=http://127.0.0.1:<port>/ points the CDN mode
//   at a local folder, and only when the page itself is on localhost.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.5 (IdeaSpace v0.0.77)
// - ?region=RGN_<8 hex> opens the page on that region (IdeaSpace's Copy link
//   to region, Presentation page only): its frame when it is one, else the
//   region itself. A region no longer on the page opens the whole page.
// 03-Dec-2026 - Version 0.0.4 (IdeaSpace v0.0.63)
// - The CDN mode for the public page on the website (shared decisions v2,
//   section 6), the 10 s check while visible, pictures asked for with
//   ?v=<the first 8 of their SHA-256>, and a closed door clearing the page.
// 03-Dec-2026 - Version 0.0.3 (IdeaSpace v0.0.60)
// - The client's keys (next, back, the whole page, zoom, the pinch) come from
//   the app-wide hotkey config's Viewer section, which /present/app/ now
//   serves (Adam, 03-Dec-2026).
// 23-Nov-2026 - Version 0.0.2 (IdeaSpace v0.0.32)
// - Every camera change asks the Sharpen module for a pass, so pictures
//   swap to their originals when zoomed in.
// 23-Nov-2026 - Version 0.0.1 (IdeaSpace v0.0.23)
// - First build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports, Constants and State
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Drawer
    // ------------------------------------------------------------
    import { Ids__ClientViewer__Build } from './Ids__ClientViewer__Render__.js';
    import { Ids__ImageSharpen__Schedule } from '../61__Feature__ImageDrop/Ids__ImageDrop__Sharpen__.js';
    import { Ids__Hotkeys__Held, Ids__Hotkeys__Is } from '../15__System__ModeController/Ids__ModeController__Hotkeys__.js';
    // ------------------------------------------------------------

    const Ids__Viewer__PX_PER_MM   = 96 / 25.4;                                // <-- One board mm is one CSS mm at 100 % (contract section 4.1)
    const Ids__Viewer__MIN_ZOOM    = 0.02;
    const Ids__Viewer__MAX_ZOOM    = 12;
    const Ids__Viewer__FIT_MARGIN  = 0.06;
    const Ids__Viewer__POLL_MS     = 10000;                                    // <-- Shared decisions v2, section 6: about every 10 s while visible
    const Ids__Viewer__INDEX_MS    = 60000;
    const Ids__Viewer__CODE        = /^[A-Z0-9]{2,6}$/;
    const Ids__Viewer__REGION      = /^RGN_[0-9a-f]{8}$/;                   // <-- ?region= from a shared region link (v0.0.77)
    const Ids__Viewer__YEAR        = /^\d{2}$/;
    const Ids__Viewer__FOLDER      = /^[A-Z]{2}\d{2}[A-Za-z0-9_-]{1,80}$/;
    const Ids__Viewer__CDN_BASE    = 'https://cdn.noble-architecture.com/';
    const Ids__Viewer__DATA_FILE   = 'IdeaVision__PresentationData__.json';
    const Ids__Viewer__State       = {
        Code : '', Svg : null, World : null, Camera : { x : 0, y : 0, zoom : 1 }, Bounds : null, Frames : [], Frame : -1,
        Drag : null, Pointers : new Map(), Pinch : null, Seq : -1, Animation : 0,
        Mode : 'lan', ContentBase : '', IndexAt : 0, Hashes : new Map(), Loading : false,
        Region : '', Regions : new Map()
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Addresses
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Project Code From the Address (/present/SK02 or /ideaspace/present/SK02)
    // ------------------------------------------------------------
    function Ids__Viewer__CodeFromPath() {
        const parts = window.location.pathname.split('/').filter(Boolean);
        return (parts[parts.length - 1] || '').toUpperCase();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One of the Page's Own Meta Settings ('' When It Has None)
    // ------------------------------------------------------------
    function Ids__Viewer__Meta(name) {
        const element = document.querySelector(`meta[name="${name}"]`);
        return element ? String(element.getAttribute('content') || '') : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Project Code From ?project= (the CDN Mode Trusts Nothing Else)
    // ------------------------------------------------------------
    function Ids__Viewer__CodeFromQuery() {
        const code = String(new URLSearchParams(window.location.search).get('project') || '').toUpperCase();
        return Ids__Viewer__CODE.test(code) ? code : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Region a Shared Link Opens On, From ?region= ('' When None or Not an Id)
    // ------------------------------------------------------------
    function Ids__Viewer__RegionFromQuery() {
        const region = String(new URLSearchParams(window.location.search).get('region') || '');
        return Ids__Viewer__REGION.test(region) ? region : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The CDN's Base: the Public Bucket, or a Local Test Folder When the Page Is on This Machine
    // ------------------------------------------------------------
    function Ids__Viewer__CdnBase() {
        const local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
        const test = new URLSearchParams(window.location.search).get('ids-test-base') || '';
        if (local && /^http:\/\/(localhost|127\.0\.0\.1)(:\d{2,5})?\/$/.test(test)) return test;
        return Ids__Viewer__Meta('ids-viewer-cdn-base') || Ids__Viewer__CDN_BASE;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Address Beside This Page: ./SK02/data, ./SK02/assets/...
    // ------------------------------------------------------------
    function Ids__Viewer__Url(path) {
        return new URL(`${encodeURIComponent(Ids__Viewer__State.Code)}/${path}`, window.location.href).href;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Picture's Address, Stamped With Its Own Hash So a Replaced Picture Shows at Once
    // ------------------------------------------------------------
    function Ids__Viewer__AssetUrl(folder, fileName) {
        const sha = Ids__Viewer__State.Hashes.get(`${folder}/${fileName}`) || '';
        const stamp = /^[0-9a-f]{64}$/.test(sha) ? `?v=${sha.slice(0, 8)}` : '';
        const path = `${encodeURIComponent(folder)}/${encodeURIComponent(fileName)}`;
        if (Ids__Viewer__State.Mode === 'cdn') return new URL(`${path}${stamp}`, Ids__Viewer__State.ContentBase).href;
        return Ids__Viewer__Url(`assets/${path}`) + stamp;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Every Picture's Hash, by Its Path, From the Page's Asset List
    // ------------------------------------------------------------
    function Ids__Viewer__ReadHashes(data) {
        Ids__Viewer__State.Hashes.clear();
        (Array.isArray(data.IdsPresent__Page__Assets) ? data.IdsPresent__Page__Assets : []).forEach((asset) => {
            if (asset.IdsPresent__Asset__Full) Ids__Viewer__State.Hashes.set(String(asset.IdsPresent__Asset__Full), String(asset.IdsPresent__Asset__Sha256 || ''));
            if (asset.IdsPresent__Asset__Preview) Ids__Viewer__State.Hashes.set(String(asset.IdsPresent__Asset__Preview), String(asset.IdsPresent__Asset__PreviewSha256 || ''));
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Camera
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Board mm Per Screen Pixel at the Current Zoom
    // ------------------------------------------------------------
    function Ids__Viewer__Scale() { return Ids__Viewer__PX_PER_MM * Ids__Viewer__State.Camera.zoom; }
    // ------------------------------------------------------------


    // FUNCTION | Draw the Camera: the World Group's Transform and the Zoom Readout
    // ------------------------------------------------------------
    function Ids__Viewer__Apply() {
        const { Svg, World, Camera } = Ids__Viewer__State;
        if (!Svg || !World) return;
        const width = Svg.clientWidth, height = Svg.clientHeight, scale = Ids__Viewer__Scale();
        World.setAttribute('transform', `translate(${width / 2 - Camera.x * scale} ${height / 2 - Camera.y * scale}) scale(${scale})`);
        const zoom = document.querySelector('[data-ids-role="viewer-zoom"]');
        if (zoom) zoom.textContent = `${Math.round(Camera.zoom * 100)} %`;
        Ids__ImageSharpen__Schedule(Svg);                                      // <-- Sharp pictures once the view settles
    }
    // ------------------------------------------------------------


    // FUNCTION | Look at a Box (mm), With a Margin, Optionally Gliding There
    // ------------------------------------------------------------
    function Ids__Viewer__LookAt(rect, glide) {
        const svg = Ids__Viewer__State.Svg;
        if (!svg || !rect) return;
        const width = Math.max(1, svg.clientWidth), height = Math.max(1, svg.clientHeight);
        const margin = 1 + Ids__Viewer__FIT_MARGIN * 2;
        const zoom = Math.min(Ids__Viewer__MAX_ZOOM, Math.max(Ids__Viewer__MIN_ZOOM,
            Math.min(width / (rect.w * margin * Ids__Viewer__PX_PER_MM), height / (rect.h * margin * Ids__Viewer__PX_PER_MM))));
        const target = { x : rect.x + rect.w / 2, y : rect.y + rect.h / 2, zoom : zoom };
        window.cancelAnimationFrame(Ids__Viewer__State.Animation);
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!glide || reduce) { Object.assign(Ids__Viewer__State.Camera, target); Ids__Viewer__Apply(); return; }
        const start = Object.assign({}, Ids__Viewer__State.Camera), began = performance.now(), duration = 420;
        const step = (now) => {
            const t = Math.min(1, (now - began) / duration), ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
            Ids__Viewer__State.Camera.x = start.x + (target.x - start.x) * ease;
            Ids__Viewer__State.Camera.y = start.y + (target.y - start.y) * ease;
            Ids__Viewer__State.Camera.zoom = Math.exp(Math.log(start.zoom) + (Math.log(target.zoom) - Math.log(start.zoom)) * ease);
            Ids__Viewer__Apply();
            if (t < 1) Ids__Viewer__State.Animation = window.requestAnimationFrame(step);
        };
        Ids__Viewer__State.Animation = window.requestAnimationFrame(step);
    }
    // ------------------------------------------------------------


    // FUNCTION | Zoom About a Screen Point
    // ------------------------------------------------------------
    function Ids__Viewer__ZoomAt(factor, clientX, clientY) {
        const svg = Ids__Viewer__State.Svg, camera = Ids__Viewer__State.Camera;
        const box = svg.getBoundingClientRect();
        const sx = (clientX ?? box.left + box.width / 2) - box.left, sy = (clientY ?? box.top + box.height / 2) - box.top;
        const before = Ids__Viewer__Scale();
        const worldX = camera.x + (sx - box.width / 2) / before, worldY = camera.y + (sy - box.height / 2) / before;
        camera.zoom = Math.min(Ids__Viewer__MAX_ZOOM, Math.max(Ids__Viewer__MIN_ZOOM, camera.zoom * factor));
        const after = Ids__Viewer__Scale();
        camera.x = worldX - (sx - box.width / 2) / after;
        camera.y = worldY - (sy - box.height / 2) / after;
        Ids__Viewer__Apply();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Moving Around: Drag, Wheel, Pinch, Keys
// -----------------------------------------------------------------------------

    // FUNCTION | Listen to the Pointer, the Wheel and the Keys
    // ------------------------------------------------------------
    function Ids__Viewer__BindInput(svg) {
        svg.addEventListener('pointerdown', (event) => {
            if (event.target.closest && event.target.closest('a')) return;      // <-- A link card opens its link
            svg.setPointerCapture(event.pointerId);
            Ids__Viewer__State.Pointers.set(event.pointerId, { x : event.clientX, y : event.clientY });
            window.cancelAnimationFrame(Ids__Viewer__State.Animation);
            if (Ids__Viewer__State.Pointers.size === 2) {
                const [a, b] = Array.from(Ids__Viewer__State.Pointers.values());
                Ids__Viewer__State.Pinch = { distance : Math.hypot(a.x - b.x, a.y - b.y) };
            }
            svg.classList.add('is-dragging');
        });
        svg.addEventListener('pointermove', (event) => {
            const last = Ids__Viewer__State.Pointers.get(event.pointerId);
            if (!last) return;
            const now = { x : event.clientX, y : event.clientY };
            Ids__Viewer__State.Pointers.set(event.pointerId, now);
            if (Ids__Viewer__State.Pointers.size === 2 && Ids__Viewer__State.Pinch) {
                const [a, b] = Array.from(Ids__Viewer__State.Pointers.values());
                const distance = Math.hypot(a.x - b.x, a.y - b.y);
                Ids__Viewer__ZoomAt(distance / Math.max(1, Ids__Viewer__State.Pinch.distance), (a.x + b.x) / 2, (a.y + b.y) / 2);
                Ids__Viewer__State.Pinch.distance = distance;
                return;
            }
            const scale = Ids__Viewer__Scale();
            Ids__Viewer__State.Camera.x -= (now.x - last.x) / scale;
            Ids__Viewer__State.Camera.y -= (now.y - last.y) / scale;
            Ids__Viewer__Apply();
        });
        const end = (event) => {
            Ids__Viewer__State.Pointers.delete(event.pointerId);
            if (Ids__Viewer__State.Pointers.size < 2) Ids__Viewer__State.Pinch = null;
            if (!Ids__Viewer__State.Pointers.size) svg.classList.remove('is-dragging');
        };
        svg.addEventListener('pointerup', end);
        svg.addEventListener('pointercancel', end);
        svg.addEventListener('wheel', (event) => {
            event.preventDefault();
            const unit  = event.deltaMode === 1 ? 33.33 : (event.deltaMode === 2 ? 800 : 1);
            const delta = (event.deltaY || event.deltaX) * unit;                // <-- The wheel always zooms, as on the board (Adam, 23-Nov-2026)
            const pinch = Ids__Hotkeys__Held(event, 'viewer:ids.viewer.wheelPinch') && Math.abs(delta) < 40;
            if (pinch) Ids__Viewer__ZoomAt(Math.exp(-delta * 0.01), event.clientX, event.clientY);
            else if (Math.abs(delta) >= 40 || event.deltaMode !== 0) Ids__Viewer__ZoomAt(Math.pow(1.06, -Math.sign(delta)), event.clientX, event.clientY);   // <-- One roll, one 6 % step
            else Ids__Viewer__ZoomAt(Math.pow(1.06, -delta / 100), event.clientX, event.clientY);
        }, { passive : false });
        window.addEventListener('keydown', (event) => {
            if (event.target && /INPUT|TEXTAREA/.test(event.target.tagName)) return;
            if (Ids__Hotkeys__Is(event, 'viewer:ids.viewer.next')) { event.preventDefault(); Ids__Viewer__GoFrame(Ids__Viewer__State.Frame + 1); }
            else if (Ids__Hotkeys__Is(event, 'viewer:ids.viewer.previous')) { event.preventDefault(); Ids__Viewer__GoFrame(Ids__Viewer__State.Frame - 1); }
            else if (Ids__Hotkeys__Is(event, 'viewer:ids.viewer.overview')) Ids__Viewer__GoFrame(-1);
            else if (Ids__Hotkeys__Is(event, 'viewer:ids.viewer.zoomIn')) Ids__Viewer__ZoomAt(1.25);
            else if (Ids__Hotkeys__Is(event, 'viewer:ids.viewer.zoomOut')) Ids__Viewer__ZoomAt(0.8);
        });
        window.addEventListener('resize', Ids__Viewer__Apply);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Frames (the Presentation's Slides)
// -----------------------------------------------------------------------------

    // FUNCTION | Fly to a Frame (-1 Is the Whole Page)
    // ------------------------------------------------------------
    function Ids__Viewer__GoFrame(index) {
        const frames = Ids__Viewer__State.Frames;
        const clamped = Math.max(-1, Math.min(frames.length - 1, index));
        Ids__Viewer__State.Frame = clamped;
        Ids__Viewer__LookAt(clamped < 0 ? Ids__Viewer__State.Bounds : frames[clamped].Rect, true);
        document.querySelectorAll('[data-ids-frame]').forEach((button) => button.classList.toggle('is-active', Number(button.dataset.idsFrame) === clamped));
        const label = document.querySelector('[data-ids-role="viewer-frame-label"]');
        if (label) label.textContent = clamped < 0 ? 'Overview' : `${clamped + 1} of ${frames.length}  ·  ${frames[clamped].Name}`;
        const active = document.querySelector(`[data-ids-frame="${clamped}"]`);
        if (active && active.scrollIntoView) active.scrollIntoView({ block : 'nearest', inline : 'nearest' });
    }
    // ------------------------------------------------------------


    // FUNCTION | The First View: the Shared Link's Region When It Is on the Page, Else the Whole Page
    // ------------------------------------------------------------
    function Ids__Viewer__GoStart() {
        const region = Ids__Viewer__State.Region ? Ids__Viewer__State.Regions.get(Ids__Viewer__State.Region) : null;
        if (!region) { Ids__Viewer__GoFrame(-1); return; }
        const index = Ids__Viewer__State.Frames.findIndex((frame) => frame.Id === Ids__Viewer__State.Region);
        if (index >= 0) { Ids__Viewer__GoFrame(index); return; }
        let top = region, guard = 0;                                           // <-- A region inside a frame: the strip marks the frame that holds it...
        while (top.Parent && Ids__Viewer__State.Regions.has(top.Parent) && guard < 64) { top = Ids__Viewer__State.Regions.get(top.Parent); guard += 1; }
        const holder = Ids__Viewer__State.Frames.findIndex((frame) => frame.Rect === top.Rect);
        Ids__Viewer__GoFrame(holder);
        Ids__Viewer__LookAt(region.Rect, false);                               // <-- ...and the camera goes to the region itself
        const label = document.querySelector('[data-ids-role="viewer-frame-label"]');
        if (label) label.textContent = holder >= 0 ? `${holder + 1} of ${Ids__Viewer__State.Frames.length}  ·  ${region.Name}` : region.Name;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Frame Strip
    // ------------------------------------------------------------
    function Ids__Viewer__BuildFrames() {
        const strip = document.querySelector('[data-ids-role="viewer-frames"]');
        const nav = document.querySelector('[data-ids-role="viewer-nav"]');
        if (!strip || !nav) return;
        strip.textContent = '';
        const frames = Ids__Viewer__State.Frames;
        nav.hidden = frames.length === 0;
        const button = (index, text) => {
            const element = document.createElement('button');
            element.type = 'button';
            element.className = 'ids-viewer__frame';
            element.dataset.idsFrame = String(index);
            element.textContent = text;
            element.addEventListener('click', () => Ids__Viewer__GoFrame(index));
            return element;
        };
        strip.appendChild(button(-1, 'Overview'));
        frames.forEach((frame, index) => strip.appendChild(button(index, `${index + 1}  ${frame.Name}`)));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Loading the Page
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Show a Plain Message Over the Page (Refused, Missing, Offline)
    // ------------------------------------------------------------
    function Ids__Viewer__Message(title, body) {
        const box = document.querySelector('[data-ids-role="viewer-message"]');
        if (!box) return;
        box.hidden = !title;
        box.querySelector('h2').textContent = title || '';
        box.querySelector('p').textContent = body || '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clear the Page: the Door Has Closed, or There Is No Board
    // ------------------------------------------------------------
    function Ids__Viewer__Clear() {
        Ids__Viewer__State.World.textContent = '';
        Ids__Viewer__State.Frames = [];
        Ids__Viewer__State.Bounds = null;
        Ids__Viewer__State.Seq = -1;
        Ids__Viewer__State.Hashes.clear();
        Ids__Viewer__BuildFrames();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The CDN Mode: Is the Card On, and Where Is the Copy? (The Index Is Read Once a Minute)
    // ------------------------------------------------------------
    async function Ids__Viewer__CdnShared() {
        if (Date.now() - Ids__Viewer__State.IndexAt < Ids__Viewer__INDEX_MS) return Boolean(Ids__Viewer__State.ContentBase);
        const index = new URL(Ids__Viewer__Meta('ids-viewer-index'), window.location.href).href;
        const response = await fetch(index, { cache : 'no-cache', credentials : 'omit' });
        if (!response.ok) throw new Error(`the project index answered ${response.status}`);
        const projects = ((await response.json()) || {}).projects || {};
        const project = Object.prototype.hasOwnProperty.call(projects, Ids__Viewer__State.Code) ? projects[Ids__Viewer__State.Code] : null;
        const year = String((project && project.projectYear) || ''), folder = String((project && project.projectFolder) || '');
        const on = Boolean(project && project.subApps && project.subApps.ideaVision === true);
        Ids__Viewer__State.IndexAt = Date.now();
        Ids__Viewer__State.ContentBase = on && Ids__Viewer__YEAR.test(year) && Ids__Viewer__FOLDER.test(folder) && folder.startsWith(Ids__Viewer__State.Code)
            ? new URL(`NaProjectPortal/${year}-Projects/${folder}/40__IdeaVision__AppContent/`, Ids__Viewer__CdnBase()).href : '';
        return Boolean(Ids__Viewer__State.ContentBase);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read the Page: { Data } or { Refused : 'closed' | 'missing', Data }
    // ------------------------------------------------------------
    async function Ids__Viewer__Read() {
        if (Ids__Viewer__State.Mode === 'lan') {
            const response = await fetch(Ids__Viewer__Url('data'), { cache : 'no-store', credentials : 'same-origin' });
            const data = await response.json().catch(() => null);
            if (!response.ok || !data || data.IdsApi__Response__Ok !== true) return { Refused : response.status === 403 ? 'closed' : 'missing', Data : data };
            return { Data : data };
        }
        if (!Ids__Viewer__State.Code) return { Refused : 'missing' };
        if (!(await Ids__Viewer__CdnShared())) return { Refused : 'closed' };
        const response = await fetch(new URL(Ids__Viewer__DATA_FILE, Ids__Viewer__State.ContentBase).href, { cache : 'no-cache', credentials : 'omit' });
        if (response.status === 403 || response.status === 404) return { Refused : 'closed' };
        if (!response.ok) throw new Error(`the board answered ${response.status}`);
        const data = await response.json().catch(() => null);
        if (!data || data.IdsPresent__Project__Code !== Ids__Viewer__State.Code) return { Refused : 'missing' };
        return { Data : data };
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Page and Draw It (First Time: Fit; After: Keep the Client's View)
    // ------------------------------------------------------------
    async function Ids__Viewer__Load() {
        if (Ids__Viewer__State.Loading) return;
        Ids__Viewer__State.Loading = true;
        try {
            await Ids__Viewer__LoadOnce();
        } finally {
            Ids__Viewer__State.Loading = false;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Read and Draw
    // ------------------------------------------------------------
    async function Ids__Viewer__LoadOnce() {
        let read = null;
        try {
            read = await Ids__Viewer__Read();
        } catch (error) {
            if (Ids__Viewer__State.Seq === -1) Ids__Viewer__Message('Could not reach the board', 'Check your connection, then reload this page.');
            return;                                                            // <-- A drawn page stays while the connection drops
        }
        if (read.Refused) {
            const title = document.querySelector('[data-ids-role="viewer-title"]');
            if (title) title.textContent = Ids__Viewer__State.Code;
            Ids__Viewer__Clear();
            const data = read.Data;
            const said = data && data.IdsApi__Response__Error ? data.IdsApi__Response__Error + (data.IdsApi__Response__WhatToDo ? ` ${data.IdsApi__Response__WhatToDo}` : '') : '';
            Ids__Viewer__Message(read.Refused === 'closed' ? 'Not open to view yet' : 'Board not found',
                said || (read.Refused === 'closed' ? 'Noble Architecture opens it from the Project Hub when it is ready for you.' : 'Check the link and try again.'));
            return;
        }
        const data = read.Data;
        Ids__Viewer__Message('');
        const name = data.IdsPresent__Project__Name || Ids__Viewer__State.Code;
        document.title = `${name} | IdeaVision`;
        const title = document.querySelector('[data-ids-role="viewer-title"]');
        if (title) title.textContent = `${Ids__Viewer__State.Code}  ${name}`;
        if (data.IdsPresent__Page__Seq === Ids__Viewer__State.Seq) return;      // <-- Nothing the client sees has changed since it was drawn
        const first = Ids__Viewer__State.Seq === -1;
        Ids__Viewer__State.Seq = data.IdsPresent__Page__Seq;
        Ids__Viewer__ReadHashes(data);
        const built = Ids__ClientViewer__Build(data.IdsPresent__Page__Items || [], Ids__Viewer__AssetUrl);
        Ids__Viewer__State.World.textContent = '';
        Ids__Viewer__State.World.appendChild(built.Group);
        Ids__Viewer__State.Bounds = built.Bounds;
        Ids__Viewer__State.Frames = built.Frames;
        Ids__Viewer__State.Regions = built.Regions || new Map();
        Ids__Viewer__BuildFrames();
        if (!built.Bounds) { Ids__Viewer__Message('Nothing here yet', 'Noble Architecture has not placed anything on this board yet.'); return; }
        if (first) Ids__Viewer__GoStart(); else Ids__Viewer__Apply();
    }
    // ------------------------------------------------------------


    // FUNCTION | Start the Viewer
    // ------------------------------------------------------------
    function Ids__ClientViewer__Start() {
        Ids__Viewer__State.Mode = Ids__Viewer__Meta('ids-viewer-mode') === 'cdn' ? 'cdn' : 'lan';
        Ids__Viewer__State.Code = Ids__Viewer__State.Mode === 'cdn' ? Ids__Viewer__CodeFromQuery() : Ids__Viewer__CodeFromPath();
        Ids__Viewer__State.Region = Ids__Viewer__RegionFromQuery();
        Ids__Viewer__State.Svg = document.querySelector('[data-ids-role="viewer-surface"]');
        Ids__Viewer__State.World = Ids__Viewer__State.Svg.querySelector('[data-ids-role="viewer-world"]');
        Ids__Viewer__BindInput(Ids__Viewer__State.Svg);
        const on = (role, run) => { const element = document.querySelector(`[data-ids-role="${role}"]`); if (element) element.addEventListener('click', run); };
        on('viewer-prev', () => Ids__Viewer__GoFrame(Ids__Viewer__State.Frame - 1));
        on('viewer-next', () => Ids__Viewer__GoFrame(Ids__Viewer__State.Frame + 1));
        on('viewer-fit', () => Ids__Viewer__GoFrame(Ids__Viewer__State.Frame));
        on('viewer-zoom-in', () => Ids__Viewer__ZoomAt(1.25));
        on('viewer-zoom-out', () => Ids__Viewer__ZoomAt(0.8));
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Ids__Viewer__Load(); });
        window.setInterval(() => { if (document.visibilityState === 'visible') Ids__Viewer__Load(); }, Ids__Viewer__POLL_MS);
        Ids__Viewer__Load();
        window.Ids__ClientViewer = { State : Ids__Viewer__State, GoFrame : Ids__Viewer__GoFrame, Reload : Ids__Viewer__Load };   // <-- For checks and the future comment layer
    }
    // ------------------------------------------------------------

    Ids__ClientViewer__Start();

// endregion -------------------------------------------------------------------
