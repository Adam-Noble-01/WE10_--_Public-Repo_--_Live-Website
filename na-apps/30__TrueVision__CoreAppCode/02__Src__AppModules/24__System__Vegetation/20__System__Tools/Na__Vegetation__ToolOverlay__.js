// =============================================================================
// TRUEVISION3D - VEGETATION - THE TOOLS' DRAWING LAYER
// =============================================================================
//
// FILE       : Na__Vegetation__ToolOverlay__.js
// NAMESPACE  : Na__VegOverlay
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Draw what a tool needs on top of the model: paths, grips, the brush ring,
//              plants being painted, and the selected plant
// CREATED    : 04-Nov-2026
//
// DESCRIPTION:
// - A 2D CANVAS OVER THE MODEL, NOT OBJECTS IN THE SCENE. The plan first said overlays in
//   the scene, registered so no export prints them. This goes one better: it is not in the
//   WebGL canvas at all, so no export, thumbnail, video or sheet can ever pick it up, no
//   profile pass can outline it, and neither engine has to know. Drawing it costs no
//   render of the model, which is what keeps a brush stroke smooth.
// - ALWAYS ON TOP, as a CAD aid is. A grip behind a wall can still be taken.
// - IT LOOKS AFTER ITS OWN FRAMES. Only while a tool wants it: a frame is skipped unless
//   the camera moved or the tool said something changed, and it stops when the tool does.
//
// FRAMES:
// - Takes world metres, and works out pixels itself with the camera's own matrices. A
//   segment crossing the camera's near plane is cut there, so a path running behind the
//   viewer never streaks across the screen.
//
// INTEGRATION:
// - Used by ./Na__Vegetation__ToolHost__.js.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.5.0 (TrueVision3D v2.190.49)
// - Added Line Tool 3D viewport primitives on the pen: lineMarker (ground/wall-plane
//   CAD target reticle, spacing guide ring, node diamond and segment-insert badge),
//   lineHud (compact cursor HUD badge matching brushHud), and toolBanner (top-centre
//   3D viewport active-tool pill visible immediately on tool switch).
//
// 15-Dec-2026 - Version 1.4.0 (ValeVision3D v2.99.55)
// - Wall-plane overlay projection for wall vines: brushDisc, paintDabs and dome accept an
//   optional wall normal to render wall-hugging 3D brush rings, falloff washes, live stroke
//   dabs and flat wall-cushion proxies flush to any vertical facade.
//
// 15-Dec-2026 - Version 1.3.1 (ValeVision3D v2.99.46)
// - paintDabs on the pen: composites a live brush drag's discs at full opacity onto a scratch
//   canvas and blits once at the target alpha, so mid-drag painted areas stay uniform with no
//   double-blended circle overlaps.
//
// 15-Dec-2026 - Version 1.3.0 (ValeVision3D v2.99.45)
// - Photoshop-style brush adjustment primitives on the pen: brushDisc (3D ground-projected radial
//   falloff gradient, core ring, dashed outer edge, cardinal ticks and diameter guide),
//   screenBrushDisc (true-scale screen fallback), brushHud (live floating metric and falloff
//   curve badge), pixelsPerMetre and viewport.
//
// 05-Nov-2026 - Version 1.2.0 (ValeVision3D v2.88.0)
// - A filled shape, a filled ring and a dot on the pen, for the ring under a figure. Nothing the plants draw changed.
//
// 04-Nov-2026 - Version 1.1.0 (ValeVision3D v2.86.0)
// - A box for a plant whose asset asks for one: a hedge.
//
// 04-Nov-2026 - Version 1.0.0 (ValeVision3D v2.85.0)
// - Initial build: Stage 5 of ValeVision__PLAN__VegetationSystem__.md.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js and Wall Tangent Basis
    // ------------------------------------------------------------
    import * as THREE from 'three';
    import {
        Na__VegBrush__IsWallNormal,
        Na__VegBrush__WallBasis
    } from '../01__Core__Engine/Na__Vegetation__BrushModel__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Look
    // ------------------------------------------------------------
    const Na__VegOverlay__LINE       = '#2f7d4f';
    const Na__VegOverlay__LINE_SOFT  = 'rgba(47, 125, 79, 0.55)';
    const Na__VegOverlay__GRIP_FILL  = '#ffffff';
    const Na__VegOverlay__PROXY_FILL = 'rgba(214, 228, 205, 0.55)';
    const Na__VegOverlay__PROXY_LINE = 'rgba(95, 122, 102, 0.95)';
    const Na__VegOverlay__SELECTED   = '#172b3a';
    const Na__VegOverlay__ERASE      = '#a3322a';
    const Na__VegOverlay__RING_STEPS = 48;
    const Na__VegOverlay__NEAR_M     = 0.05;
    const Na__VegOverlay__HUD_BG     = 'rgba(23, 43, 58, 0.92)';
    const Na__VegOverlay__HUD_BORDER = 'rgba(255, 255, 255, 0.16)';
    const Na__VegOverlay__HUD_TEXT   = '#ffffff';
    const Na__VegOverlay__HUD_MUTED  = 'rgba(214, 226, 236, 0.80)';
    const Na__VegOverlay__HUD_GREEN  = '#62d493';
    const Na__VegOverlay__HUD_RED    = '#f27c74';
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Canvas and Its Loop
    // ------------------------------------------------------------
    const Na__VegOverlay__State = {
        context  : null,
        canvas   : null,
        ctx      : null,
        painter  : null,
        frame    : 0,
        wants    : true,
        signature: new Float64Array(16),
        widthPx  : 0,
        heightPx : 0,
        scratch  : null,
        scratchCtx : null
    };
    const Na__VegOverlay__V = new THREE.Vector3();
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Canvas
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Lay the Layer Exactly Over the Model's Canvas
    // ------------------------------------------------------------
    function Na__VegOverlay__Fit() {
        const state = Na__VegOverlay__State;
        const model = state.context.renderer.domElement;
        const rect  = model.getBoundingClientRect();
        const dpr   = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
        state.canvas.style.left   = model.offsetLeft + 'px';
        state.canvas.style.top    = model.offsetTop + 'px';
        state.canvas.style.width  = rect.width + 'px';
        state.canvas.style.height = rect.height + 'px';
        if (state.canvas.width !== w || state.canvas.height !== h) {
            state.canvas.width  = w;
            state.canvas.height = h;
            state.wants = true;
        }
        state.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        state.widthPx  = rect.width;
        state.heightPx = rect.height;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Has the Camera Moved Since the Last Drawing?
    // ------------------------------------------------------------
    function Na__VegOverlay__CameraMoved() {
        const state = Na__VegOverlay__State;
        const camera = state.context.camera;
        camera.updateMatrixWorld();
        const e = camera.matrixWorld.elements;
        let moved = false;
        for (let k = 0; k < 16; k++) {
            if (state.signature[k] !== e[k]) { state.signature[k] = e[k]; moved = true; }
        }
        return moved;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Frame, If There Is Anything New to Draw
    // ------------------------------------------------------------
    function Na__VegOverlay__Tick() {
        const state = Na__VegOverlay__State;
        if (!state.painter) { state.frame = 0; return; }
        state.frame = requestAnimationFrame(Na__VegOverlay__Tick);
        Na__VegOverlay__Fit();
        if (!Na__VegOverlay__CameraMoved() && !state.wants) return;
        state.wants = false;
        state.ctx.clearRect(0, 0, state.widthPx, state.heightPx);
        state.painter(Na__VegOverlay__Pen);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Drawing in the World
// -----------------------------------------------------------------------------

    // FUNCTION | A World Point on the Screen, in Css Pixels, or Null If Behind the Camera
    // ------------------------------------------------------------
    function Na__VegOverlay__ToScreen(x, y, z) {
        const state = Na__VegOverlay__State;
        const camera = state.context.camera;
        Na__VegOverlay__V.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        if (!camera.isOrthographicCamera && Na__VegOverlay__V.z > -Na__VegOverlay__NEAR_M) return null;
        Na__VegOverlay__V.applyMatrix4(camera.projectionMatrix);
        return { x : (Na__VegOverlay__V.x * 0.5 + 0.5) * state.widthPx, y : (-Na__VegOverlay__V.y * 0.5 + 0.5) * state.heightPx };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Segment on the Screen, Cut at the Near Plane, or Null
    // ------------------------------------------------------------
    function Na__VegOverlay__Segment(a, b) {
        const state  = Na__VegOverlay__State;
        const camera = state.context.camera;
        const va = new THREE.Vector3(a[0], a[1], a[2]).applyMatrix4(camera.matrixWorldInverse);
        const vb = new THREE.Vector3(b[0], b[1], b[2]).applyMatrix4(camera.matrixWorldInverse);
        const limit = -Na__VegOverlay__NEAR_M;
        if (va.z > limit && vb.z > limit) return null;
        if (va.z > limit) va.lerp(vb, (limit - va.z) / (vb.z - va.z));
        else if (vb.z > limit) vb.lerp(va, (limit - vb.z) / (va.z - vb.z));
        va.applyMatrix4(camera.projectionMatrix);
        vb.applyMatrix4(camera.projectionMatrix);
        return {
            ax : (va.x * 0.5 + 0.5) * state.widthPx, ay : (-va.y * 0.5 + 0.5) * state.heightPx,
            bx : (vb.x * 0.5 + 0.5) * state.widthPx, by : (-vb.y * 0.5 + 0.5) * state.heightPx
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Line Through World Points
    // ------------------------------------------------------------
    function Na__VegOverlay__Polyline(points, style) {
        const ctx = Na__VegOverlay__State.ctx;
        ctx.strokeStyle = style.colour || Na__VegOverlay__LINE;
        ctx.lineWidth   = style.width || 2;
        ctx.setLineDash(style.dash || []);
        ctx.beginPath();
        for (let i = 1; i < points.length; i++) {
            const s = Na__VegOverlay__Segment(points[i - 1], points[i]);
            if (!s) continue;
            ctx.moveTo(s.ax, s.ay);
            ctx.lineTo(s.bx, s.by);
        }
        ctx.stroke();
        ctx.setLineDash([]);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Grip at a World Point
    // ------------------------------------------------------------
    function Na__VegOverlay__Grip(point, radiusPx, hot) {
        const screen = Na__VegOverlay__ToScreen(point[0], point[1], point[2]);
        if (!screen) return;
        const ctx = Na__VegOverlay__State.ctx;
        ctx.fillStyle   = hot ? Na__VegOverlay__LINE : Na__VegOverlay__GRIP_FILL;
        ctx.strokeStyle = Na__VegOverlay__LINE;
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.rect(screen.x - radiusPx, screen.y - radiusPx, radiusPx * 2, radiusPx * 2);
        ctx.fill();
        ctx.stroke();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tangent Plane Basis for Either Ground (XZ) or a Wall Face (UV)
    // ------------------------------------------------------------
    function Na__VegOverlay__PlaneAxes(normal) {
        if (normal && Na__VegBrush__IsWallNormal(normal)) {
            const b = Na__VegBrush__WallBasis(normal);
            return { ux : b.ux, uy : b.uy, uz : b.uz, vx : b.vx, vy : b.vy, vz : b.vz, nx : b.nx, ny : b.ny, nz : b.nz, isWall : true };
        }
        return { ux : 1, uy : 0, uz : 0, vx : 0, vy : 0, vz : 1, nx : 0, ny : 1, nz : 0, isWall : false };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Ring Lying in a Tangent Plane Round a World Point
    // ------------------------------------------------------------
    function Na__VegOverlay__PlaneRing(x, y, z, radiusM, plane, style) {
        const points = [];
        for (let k = 0; k <= Na__VegOverlay__RING_STEPS; k++) {
            const angle = (k / Na__VegOverlay__RING_STEPS) * Math.PI * 2;
            const cu = Math.cos(angle) * radiusM;
            const cv = Math.sin(angle) * radiusM;
            points.push([
                x + plane.ux * cu + plane.vx * cv,
                y + plane.uy * cu + plane.vy * cv,
                z + plane.uz * cu + plane.vz * cv
            ]);
        }
        Na__VegOverlay__Polyline(points, style);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Ring Lying Level Round a World Point
    // ------------------------------------------------------------
    function Na__VegOverlay__Ring(x, y, z, radiusM, style) {
        const points = [];
        for (let k = 0; k <= Na__VegOverlay__RING_STEPS; k++) {
            const angle = (k / Na__VegOverlay__RING_STEPS) * Math.PI * 2;
            points.push([x + Math.cos(angle) * radiusM, y, z + Math.sin(angle) * radiusM]);
        }
        Na__VegOverlay__Polyline(points, style);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Plant's Proxy, from Its Saved Record in Mm
    // ------------------------------------------------------------
    // The same dome the scene's proxies use, drawn as rings, a box for a hedge, or a flat
    // wall-hugging cushion when wallNormal is set. colour: an outline in place of the sage,
    // for what is selected or about to go.
    // ------------------------------------------------------------
    function Na__VegOverlay__Dome(positionMm, sizeMm, yawDeg, colour, shape, wallNormal) {
        const ctx = Na__VegOverlay__State.ctx;
        const x = positionMm[0] / 1000, y = positionMm[1] / 1000, z = positionMm[2] / 1000;
        const a = sizeMm[0] / 2000, b = sizeMm[1] / 2000, h = sizeMm[2] / 1000;

        if (wallNormal && Na__VegBrush__IsWallNormal(wallNormal)) {
            const basis  = Na__VegBrush__WallBasis(wallNormal);
            const halfH  = h * 0.5;
            const depthM = Math.max(0.08, sizeMm[1] / 1000);
            const wat = (u, v, w) => [
                x + basis.ux * u + basis.vx * v + basis.nx * w,
                y + basis.uy * u + basis.vy * v + basis.ny * w,
                z + basis.uz * u + basis.vz * v + basis.nz * w
            ];
            const back  = [wat(-a, -halfH, 0.01), wat(a, -halfH, 0.01), wat(a, halfH, 0.01), wat(-a, halfH, 0.01), wat(-a, -halfH, 0.01)];
            const front = [wat(-a, -halfH, depthM), wat(a, -halfH, depthM), wat(a, halfH, depthM), wat(-a, halfH, depthM), wat(-a, -halfH, depthM)];
            const style = { colour : colour || Na__VegOverlay__PROXY_LINE, width : colour ? 1.6 : 1 };
            Na__VegOverlay__Polygon(front.slice(0, 4), { fill : Na__VegOverlay__PROXY_FILL });
            Na__VegOverlay__Polyline(back, style);
            Na__VegOverlay__Polyline(front, style);
            for (let k = 0; k < 4; k++) Na__VegOverlay__Polyline([back[k], front[k]], style);
            return;
        }

        const yaw = ((yawDeg || 0) * Math.PI) / 180;
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const at = (px, py, pz) => [x + px * c + pz * s, y + py, z - px * s + pz * c];   // <-- Yaw about +Y carries local x to (cos, 0, -sin)

        if (shape === 'Box') {
            const foot = [at(-a, 0, -b), at(a, 0, -b), at(a, 0, b), at(-a, 0, b), at(-a, 0, -b)];
            const head = [at(-a, h, -b), at(a, h, -b), at(a, h, b), at(-a, h, b), at(-a, h, -b)];
            const style = { colour : colour || Na__VegOverlay__PROXY_LINE, width : colour ? 1.6 : 1 };
            Na__VegOverlay__Polyline(foot, style);
            Na__VegOverlay__Polyline(head, style);
            for (let k = 0; k < 4; k++) Na__VegOverlay__Polyline([foot[k], head[k]], style);
            return;
        }

        const rings = [];
        for (let r = 0; r <= 3; r++) {
            const lat = (r / 3) * (Math.PI / 2) * 0.92;
            const ring = [];
            for (let k = 0; k <= 16; k++) {
                const angle = (k / 16) * Math.PI * 2;
                ring.push(at(Math.cos(angle) * a * Math.cos(lat), h * Math.sin(lat), Math.sin(angle) * b * Math.cos(lat)));
            }
            rings.push(ring);
        }

        // THE SILHOUETTE, ROUGHLY | The base ring's bounds up to the top, filled pale
        const top = Na__VegOverlay__ToScreen(...at(0, h, 0));
        const screens = rings[0].map((p) => Na__VegOverlay__ToScreen(p[0], p[1], p[2])).filter(Boolean);
        if (top && screens.length > 8) {
            ctx.fillStyle = Na__VegOverlay__PROXY_FILL;
            ctx.beginPath();
            screens.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
            ctx.closePath();
            ctx.fill();
            let left = screens[0], right = screens[0];
            screens.forEach((p) => { if (p.x < left.x) left = p; if (p.x > right.x) right = p; });
            ctx.beginPath();
            ctx.moveTo(left.x, left.y);
            ctx.quadraticCurveTo(left.x, top.y, top.x, top.y);
            ctx.quadraticCurveTo(right.x, top.y, right.x, right.y);
            ctx.closePath();
            ctx.fill();
        }
        rings.forEach((ring) => Na__VegOverlay__Polyline(ring, { colour : colour || Na__VegOverlay__PROXY_LINE, width : colour ? 1.6 : 1 }));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Closed Shape Through World Points, Filled and Outlined
    // ------------------------------------------------------------
    // style: { fill, colour, width, dash }. One point behind the camera and it is not drawn:
    // this is for what stands in front of whoever is working.
    // ------------------------------------------------------------
    function Na__VegOverlay__Polygon(points, style) {
        const ctx = Na__VegOverlay__State.ctx;
        ctx.beginPath();
        for (let i = 0; i < points.length; i++) {
            const screen = Na__VegOverlay__ToScreen(points[i][0], points[i][1], points[i][2]);
            if (!screen) return;
            if (i === 0) ctx.moveTo(screen.x, screen.y);
            else ctx.lineTo(screen.x, screen.y);
        }
        ctx.closePath();
        if (style.fill) {
            ctx.fillStyle = style.fill;
            ctx.fill();
        }
        if (style.colour) {
            ctx.strokeStyle = style.colour;
            ctx.lineWidth   = style.width || 1;
            ctx.setLineDash(style.dash || []);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Ring Lying Level Round a World Point, Filled
    // ------------------------------------------------------------
    function Na__VegOverlay__Disc(x, y, z, radiusM, style) {
        const points = [];
        for (let k = 0; k < Na__VegOverlay__RING_STEPS; k++) {
            const angle = (k / Na__VegOverlay__RING_STEPS) * Math.PI * 2;
            points.push([x + Math.cos(angle) * radiusM, y, z + Math.sin(angle) * radiusM]);
        }
        Na__VegOverlay__Polygon(points, style);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Dot at a World Point, Its Radius in Pixels
    // ------------------------------------------------------------
    function Na__VegOverlay__Dot(point, radiusPx, colour) {
        const screen = Na__VegOverlay__ToScreen(point[0], point[1], point[2]);
        if (!screen) return;
        const ctx = Na__VegOverlay__State.ctx;
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.arc(screen.x, screen.y, radiusPx, 0, Math.PI * 2);
        ctx.fill();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Rounded Rectangle Path on the Overlay Canvas
    // ------------------------------------------------------------
    function Na__VegOverlay__RoundRect(ctx, x, y, w, h, r) {
        const rad = Math.min(r, w * 0.5, h * 0.5);
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.lineTo(x + w - rad, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
        ctx.lineTo(x + w, y + h - rad);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
        ctx.lineTo(x + rad, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
        ctx.lineTo(x, y + rad);
        ctx.quadraticCurveTo(x, y, x + rad, y);
        ctx.closePath();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cosine Radial Gradient Matching Brush Falloff (0..100%)
    // ------------------------------------------------------------
    // Draws in unit circle space (radius = 1), so it works identically inside an affine
    // 3D ground-plane transform or a 2D screen-space circle.
    // ------------------------------------------------------------
    function Na__VegOverlay__MakeFalloffGradient(ctx, radius, falloffPercent, rgb, peakAlpha) {
        const f    = Math.max(0, Math.min(100, Number(falloffPercent) || 0)) / 100;
        const core = 1 - f;
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(0.0001, radius));
        grad.addColorStop(0, 'rgba(' + rgb + ', ' + peakAlpha.toFixed(3) + ')');
        if (f <= 0.001) {
            grad.addColorStop(0.97, 'rgba(' + rgb + ', ' + (peakAlpha * 0.88).toFixed(3) + ')');
            grad.addColorStop(1, 'rgba(' + rgb + ', ' + (peakAlpha * 0.65).toFixed(3) + ')');
            return grad;
        }
        if (core > 0.01) {
            grad.addColorStop(core, 'rgba(' + rgb + ', ' + peakAlpha.toFixed(3) + ')');
        }
        const steps = 8;
        for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            const u = core + (f * t);
            const w = 0.5 * (1 + Math.cos(Math.PI * t));
            grad.addColorStop(Math.min(1, u), 'rgba(' + rgb + ', ' + (peakAlpha * w).toFixed(3) + ')');
        }
        return grad;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format a World Length in Metres or Millimetres
    // ------------------------------------------------------------
    function Na__VegOverlay__FormatMetres(mm) {
        const value = Math.round(mm || 0);
        if (value >= 1000) return (value / 1000).toFixed(2) + ' m';
        return value + ' mm';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Softness Word for a Falloff Percentage
    // ------------------------------------------------------------
    function Na__VegOverlay__FalloffWord(falloffPercent) {
        const f = Math.round(falloffPercent || 0);
        if (f <= 0)  return 'Hard';
        if (f <= 25) return 'Crisp';
        if (f <= 60) return 'Soft';
        return 'Feather';
    }
    // ------------------------------------------------------------


    // FUNCTION | Screen Pixels per 1.0 World Metre at a World Point (or Orbit Target)
    // ------------------------------------------------------------
    function Na__VegOverlay__PixelsPerMetre(worldPoint) {
        const state   = Na__VegOverlay__State;
        const camera  = state.context && state.context.camera;
        const controls = state.context && state.context.controls;
        if (!camera) return 80;
        camera.updateMatrixWorld();
        const origin = worldPoint
            ? new THREE.Vector3(worldPoint.x, worldPoint.y, worldPoint.z)
            : (controls && controls.target ? controls.target.clone() : new THREE.Vector3(0, 0, 0));
        const right  = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
        const p0     = Na__VegOverlay__ToScreen(origin.x, origin.y, origin.z);
        const p1     = Na__VegOverlay__ToScreen(origin.x + right.x, origin.y + right.y, origin.z + right.z);
        if (!p0 || !p1) return 80;
        const px = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        return Number.isFinite(px) && px > 2 ? px : 80;
    }
    // ------------------------------------------------------------


    // FUNCTION | Current Overlay Viewport Size in CSS Pixels
    // ------------------------------------------------------------
    function Na__VegOverlay__Viewport() {
        return { widthPx : Na__VegOverlay__State.widthPx, heightPx : Na__VegOverlay__State.heightPx };
    }
    // ------------------------------------------------------------


    // FUNCTION | Photoshop-Style 3D Ground-Plane Brush Disc with Soft Falloff Shading
    // ------------------------------------------------------------
    // options: { falloffPercent, erasing, active, adjustKind }
    // Projects the outer ring in true 3D perspective, clips to it, and renders a ground-plane
    // radial cosine gradient matching the exact falloff profile plus inner core ring and ticks.
    // ------------------------------------------------------------
    function Na__VegOverlay__BrushDisc(x, y, z, radiusM, options) {
        const opts     = options || {};
        const falloff  = Math.max(0, Math.min(100, Number(opts.falloffPercent) || 0));
        const erasing  = opts.erasing === true;
        const active   = opts.active === true;
        const coreM    = radiusM * (1 - (falloff / 100));
        const stroke   = erasing ? Na__VegOverlay__ERASE : Na__VegOverlay__LINE;
        const rgb      = erasing ? '178, 52, 44' : '47, 125, 79';
        const peak     = active ? 0.42 : 0.16;
        const ctx      = Na__VegOverlay__State.ctx;
        const plane    = Na__VegOverlay__PlaneAxes(opts.normal);
        const lift     = plane.isWall ? 0.015 : 0;
        const cx       = x + plane.nx * lift;
        const cy       = y + plane.ny * lift;
        const cz       = z + plane.nz * lift;

        // OUTER BOUNDARY POINTS IN 3D | Used both for clipping the fill and for the exact outline
        const outerWorld = [];
        const outerScreen = [];
        let allInFront = true;
        for (let k = 0; k <= Na__VegOverlay__RING_STEPS; k++) {
            const angle = (k / Na__VegOverlay__RING_STEPS) * Math.PI * 2;
            const cu = Math.cos(angle) * radiusM;
            const cv = Math.sin(angle) * radiusM;
            const wx = cx + plane.ux * cu + plane.vx * cv;
            const wy = cy + plane.uy * cu + plane.vy * cv;
            const wz = cz + plane.uz * cu + plane.vz * cv;
            outerWorld.push([wx, wy, wz]);
            if (k < Na__VegOverlay__RING_STEPS) {
                const s = Na__VegOverlay__ToScreen(wx, wy, wz);
                if (!s) allInFront = false;
                else outerScreen.push(s);
            }
        }

        // PROJECTED RADIAL FALLOFF FILL | Affine plane gradient clipped to true perspective ring
        const sc = Na__VegOverlay__ToScreen(cx, cy, cz);
        const su = Na__VegOverlay__ToScreen(cx + plane.ux * radiusM, cy + plane.uy * radiusM, cz + plane.uz * radiusM);
        const sv = Na__VegOverlay__ToScreen(cx + plane.vx * radiusM, cy + plane.vy * radiusM, cz + plane.vz * radiusM);
        if (allInFront && sc && su && sv && outerScreen.length === Na__VegOverlay__RING_STEPS) {
            const ax = su.x - sc.x, ay = su.y - sc.y;
            const bx = sv.x - sc.x, by = sv.y - sc.y;
            const det = Math.abs((ax * by) - (ay * bx));
            if (det > 4) {
                ctx.save();
                ctx.beginPath();
                for (let i = 0; i < outerScreen.length; i++) {
                    if (i === 0) ctx.moveTo(outerScreen[i].x, outerScreen[i].y);
                    else ctx.lineTo(outerScreen[i].x, outerScreen[i].y);
                }
                ctx.closePath();
                ctx.clip();
                ctx.transform(ax, ay, bx, by, sc.x, sc.y);
                ctx.fillStyle = Na__VegOverlay__MakeFalloffGradient(ctx, 1, falloff, rgb, peak);
                ctx.beginPath();
                ctx.arc(0, 0, 1.35, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        // OUTER RING | Solid for hard brush (0% falloff), dashed when feathered
        Na__VegOverlay__Polyline(outerWorld, {
            colour : stroke,
            width  : active ? 2.2 : 1.8,
            dash   : falloff > 0 ? [6, 4] : []
        });

        // INNER FULL-DENSITY CORE RING | Clearly shows where 100% density ends and feather begins
        if (falloff > 0 && falloff < 100 && coreM > 0.02) {
            Na__VegOverlay__PlaneRing(cx, cy, cz, coreM, plane, {
                colour : active ? '#ffffff' : stroke,
                width  : active ? 2.4 : 1.4,
                dash   : []
            });
            if (active) {
                Na__VegOverlay__PlaneRing(cx, cy, cz, coreM, plane, {
                    colour : stroke,
                    width  : 1.4,
                    dash   : []
                });
            }
        }

        // ACTIVE ADJUSTMENT GUIDES | Diameter line and cardinal ticks on the brush plane
        if (active) {
            const tick = Math.min(radiusM * 0.14, 0.25);
            const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            const ptOn = (u, v) => [cx + plane.ux * u + plane.vx * v, cy + plane.uy * u + plane.vy * v, cz + plane.uz * u + plane.vz * v];
            dirs.forEach(([du, dv]) => {
                Na__VegOverlay__Polyline(
                    [ptOn(du * (radiusM - tick), dv * (radiusM - tick)), ptOn(du * (radiusM + tick * 0.45), dv * (radiusM + tick * 0.45))],
                    { colour : stroke, width : 1.6 }
                );
            });
            if (opts.adjustKind === 'size') {
                Na__VegOverlay__Polyline(
                    [ptOn(-radiusM, 0), ptOn(radiusM, 0)],
                    { colour : 'rgba(255, 255, 255, 0.85)', width : 2.2 }
                );
                Na__VegOverlay__Polyline(
                    [ptOn(-radiusM, 0), ptOn(radiusM, 0)],
                    { colour : stroke, width : 1.2, dash : [4, 4] }
                );
            }
        }

        // CENTRE CROSSHAIR DOT | Anchors the exact brush pick point
        if (sc) {
            ctx.save();
            ctx.fillStyle   = stroke;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth   = 1.5;
            ctx.beginPath();
            ctx.arc(sc.x, sc.y, active ? 3.5 : 2.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Screen-Space Brush Disc Fallback (When Adjusting Over Sky or From the Panel)
    // ------------------------------------------------------------
    function Na__VegOverlay__ScreenBrushDisc(screenX, screenY, radiusPx, options) {
        const opts    = options || {};
        const falloff = Math.max(0, Math.min(100, Number(opts.falloffPercent) || 0));
        const erasing = opts.erasing === true;
        const active  = opts.active !== false;
        const stroke  = erasing ? Na__VegOverlay__ERASE : Na__VegOverlay__LINE;
        const rgb     = erasing ? '178, 52, 44' : '47, 125, 79';
        const r       = Math.max(12, Math.min(260, radiusPx || 40));
        const coreR   = r * (1 - (falloff / 100));
        const ctx     = Na__VegOverlay__State.ctx;

        ctx.save();
        ctx.translate(screenX, screenY);

        // SOFT FALLOFF FILL
        ctx.fillStyle = Na__VegOverlay__MakeFalloffGradient(ctx, r, falloff, rgb, active ? 0.40 : 0.16);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // OUTER RING
        ctx.strokeStyle = stroke;
        ctx.lineWidth   = active ? 2.2 : 1.8;
        ctx.setLineDash(falloff > 0 ? [6, 4] : []);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // INNER CORE RING
        if (falloff > 0 && falloff < 100 && coreR > 3) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth   = 2.6;
            ctx.beginPath();
            ctx.arc(0, 0, coreR, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = stroke;
            ctx.lineWidth   = 1.4;
            ctx.beginPath();
            ctx.arc(0, 0, coreR, 0, Math.PI * 2);
            ctx.stroke();
        }

        // DIAMETER GUIDE WHEN ADJUSTING SIZE
        if (opts.adjustKind === 'size') {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth   = 2;
            ctx.beginPath();
            ctx.moveTo(-r, 0);
            ctx.lineTo(r, 0);
            ctx.stroke();

            ctx.strokeStyle = stroke;
            ctx.lineWidth   = 1.2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(-r, 0);
            ctx.lineTo(r, 0);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // CENTRE DOT
        ctx.fillStyle   = stroke;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth   = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.restore();
    }
    // ------------------------------------------------------------


    // FUNCTION | Photoshop-Style Floating Brush Adjustment HUD Badge on the 2D Overlay
    // ------------------------------------------------------------
    // info: { adjustKind : 'size'|'falloff', radiusMm, falloffPercent, densityPerSquareM,
    //         expectedCount, erasing, offsetPx, hint }
    // ------------------------------------------------------------
    function Na__VegOverlay__BrushHud(anchorX, anchorY, info) {
        const state = Na__VegOverlay__State;
        const ctx   = state.ctx;
        if (!ctx || !info) return;

        const w       = 228;
        const h       = 92;
        const margin  = 14;
        const gap     = Math.min(96, Math.max(24, (info.offsetPx || 32) + 16));
        const erasing = info.erasing === true;
        const isSize  = info.adjustKind !== 'falloff';
        const accent  = erasing ? Na__VegOverlay__HUD_RED : Na__VegOverlay__HUD_GREEN;
        const accentRgb = erasing ? '242, 124, 116' : '98, 212, 147';
        const falloff = Math.max(0, Math.min(100, Math.round(info.falloffPercent || 0)));
        const radiusMm = Math.round(info.radiusMm || 900);
        const diaMm    = radiusMm * 2;

        // KEEP INSIDE THE VIEWPORT | Prefer right/below anchor, flip cleanly if near an edge
        let x = anchorX + gap;
        let y = anchorY - (h * 0.5);
        if (x + w + margin > state.widthPx) x = anchorX - gap - w;
        if (x < margin) x = Math.max(margin, Math.min(state.widthPx - w - margin, anchorX - (w * 0.5)));
        if (y < margin + 56) y = margin + 56;
        if (y + h + margin > state.heightPx) y = state.heightPx - h - margin;

        ctx.save();

        // CARD BACKING
        ctx.shadowColor   = 'rgba(0, 0, 0, 0.28)';
        ctx.shadowBlur    = 14;
        ctx.shadowOffsetY = 4;
        Na__VegOverlay__RoundRect(ctx, x, y, w, h, 8);
        ctx.fillStyle = Na__VegOverlay__HUD_BG;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth   = 1;
        ctx.strokeStyle = Na__VegOverlay__HUD_BORDER;
        ctx.stroke();

        // HEADER BADGE
        const titleText = (erasing ? 'ERASE ' : 'BRUSH ') + (isSize ? 'SIZE' : 'FALLOFF');
        ctx.font         = '600 10px "Open Sans", "Segoe UI", sans-serif';
        ctx.fillStyle    = accent;
        ctx.textBaseline = 'top';
        ctx.fillText(titleText, x + 11, y + 9);

        // MINI CROSS-SECTION FALLOFF CURVE (TOP RIGHT)
        const cw = 54, ch = 20;
        const cx = x + w - cw - 11;
        const cy = y + 8;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
        Na__VegOverlay__RoundRect(ctx, cx, cy, cw, ch, 4);
        ctx.fill();

        const fShare = falloff / 100;
        const core   = 1 - fShare;
        ctx.beginPath();
        ctx.moveTo(cx + 3, cy + ch - 3);
        const samples = 24;
        for (let i = 0; i <= samples; i++) {
            const u = Math.abs(((i / samples) * 2) - 1);
            let weight = 1;
            if (fShare > 0 && u > core) {
                const t = (u - core) / fShare;
                weight = 0.5 * (1 + Math.cos(Math.PI * t));
            }
            const px = cx + 3 + ((i / samples) * (cw - 6));
            const py = (cy + ch - 3) - (weight * (ch - 7));
            ctx.lineTo(px, py);
        }
        ctx.lineTo(cx + cw - 3, cy + ch - 3);
        ctx.closePath();
        ctx.fillStyle   = 'rgba(' + accentRgb + ', 0.28)';
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth   = 1.4;
        ctx.stroke();

        // SIZE METRIC LINE
        ctx.font      = (isSize ? '700 ' : '400 ') + '12px "Open Sans", "Segoe UI", sans-serif';
        ctx.fillStyle = isSize ? Na__VegOverlay__HUD_TEXT : Na__VegOverlay__HUD_MUTED;
        ctx.fillText('Area: ' + Na__VegOverlay__FormatMetres(diaMm) + ' dia  (R ' + radiusMm + ' mm)', x + 11, y + 29);

        // FALLOFF METRIC LINE
        ctx.font      = (!isSize ? '700 ' : '400 ') + '12px "Open Sans", "Segoe UI", sans-serif';
        ctx.fillStyle = !isSize ? Na__VegOverlay__HUD_TEXT : Na__VegOverlay__HUD_MUTED;
        ctx.fillText('Falloff: ' + falloff + '%  (' + Na__VegOverlay__FalloffWord(falloff) + ')', x + 11, y + 48);

        // FOOTER METRICS & GESTURE CUE
        const count   = Number.isFinite(info.expectedCount) ? info.expectedCount : 0;
        const approx  = count < 0.5 ? '< 1 plant' : ('~' + Math.round(count) + (Math.round(count) === 1 ? ' plant' : ' plants'));
        const summary = erasing
            ? 'Core ' + Na__VegOverlay__FormatMetres(diaMm * (1 - fShare)) + '  |  Drag L/R'
            : (Number(info.densityPerSquareM || 0).toFixed(1) + '/m2  |  ' + approx + ' / stamp');
        ctx.font      = '400 10.5px "Open Sans", "Segoe UI", sans-serif';
        ctx.fillStyle = Na__VegOverlay__HUD_MUTED;
        ctx.fillText(info.hint || summary, x + 11, y + 69);

        ctx.restore();
    }
    // ------------------------------------------------------------


    // FUNCTION | Composite a Live Brush Drag's Discs as One Uniform Translucent Wash
    // ------------------------------------------------------------
    // dabs: [[xMm, yMm, zMm, radiusMm], ...], style: { fill, alpha }.
    // Drawn solid on an offscreen scratch canvas and blitted once at style.alpha so
    // overlapping dabs during an active drag never double-blend into dark rings.
    // ------------------------------------------------------------
    function Na__VegOverlay__PaintDabs(dabs, style) {
        if (!Array.isArray(dabs) || dabs.length === 0) return;
        const state = Na__VegOverlay__State;
        if (!state.canvas || !state.ctx || state.widthPx <= 0 || state.heightPx <= 0) return;

        if (!state.scratch) {
            state.scratch    = document.createElement('canvas');
            state.scratchCtx = state.scratch.getContext('2d');
        }
        const scratch = state.scratch;
        const sctx    = state.scratchCtx;
        const dpr     = Math.min(window.devicePixelRatio || 1, 2);
        if (scratch.width !== state.canvas.width || scratch.height !== state.canvas.height) {
            scratch.width  = state.canvas.width;
            scratch.height = state.canvas.height;
        }
        sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        sctx.clearRect(0, 0, state.widthPx, state.heightPx);
        sctx.fillStyle = (style && style.fill) || Na__VegOverlay__LINE;

        const steps = 28;
        const fallbackPlane = Na__VegOverlay__PlaneAxes(style && style.normal);
        let drewAny = false;
        for (let i = 0; i < dabs.length; i++) {
            const dab = dabs[i];
            if (!dab || dab.length < 4) continue;
            const rM = Math.abs(dab[3]) / 1000;
            if (!(rM > 0)) continue;
            const plane = dab.length >= 7
                ? Na__VegOverlay__PlaneAxes([dab[4], dab[5], dab[6]])
                : fallbackPlane;
            const lift = plane.isWall ? 0.015 : 0;
            const x = dab[0] / 1000 + plane.nx * lift;
            const y = dab[1] / 1000 + plane.ny * lift;
            const z = dab[2] / 1000 + plane.nz * lift;
            sctx.beginPath();
            let count = 0;
            for (let k = 0; k < steps; k++) {
                const angle  = (k / steps) * Math.PI * 2;
                const cu     = Math.cos(angle) * rM;
                const cv     = Math.sin(angle) * rM;
                const screen = Na__VegOverlay__ToScreen(
                    x + plane.ux * cu + plane.vx * cv,
                    y + plane.uy * cu + plane.vy * cv,
                    z + plane.uz * cu + plane.vz * cv
                );
                if (!screen) { count = 0; break; }
                if (count === 0) sctx.moveTo(screen.x, screen.y);
                else sctx.lineTo(screen.x, screen.y);
                count++;
            }
            if (count === steps) {
                sctx.closePath();
                sctx.fill();
                drewAny = true;
            }
        }
        if (!drewAny) return;

        const ctx = state.ctx;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = style && Number.isFinite(style.alpha) ? style.alpha : 0.28;
        ctx.drawImage(scratch, 0, 0);
        ctx.restore();
    }
    // ------------------------------------------------------------


    // FUNCTION | 3D Ground- or Wall-Plane Line Tool Placement Reticle & Node Marker
    // ------------------------------------------------------------
    // options: { spacingM, normal, active, invalid, insert }
    // Visually distinct from BrushDisc: crisp CAD crosshair ticks, a light dashed spacing
    // reference ring and a white-filled node diamond (or '+' dot when inserting on a segment).
    // ------------------------------------------------------------
    function Na__VegOverlay__LineMarker(x, y, z, options) {
        const opts    = options || {};
        const invalid = opts.invalid === true;
        const insert  = opts.insert === true;
        const stroke  = invalid ? Na__VegOverlay__ERASE : Na__VegOverlay__LINE;
        const plane   = Na__VegOverlay__PlaneAxes(opts.normal);
        const lift    = plane.isWall ? 0.016 : 0.008;
        const cx      = x + plane.nx * lift;
        const cy      = y + plane.ny * lift;
        const cz      = z + plane.nz * lift;
        const sc      = Na__VegOverlay__ToScreen(cx, cy, cz);
        const ctx     = Na__VegOverlay__State.ctx;

        if (!insert) {
            const spacingM = Number(opts.spacingM) > 0 ? Number(opts.spacingM) : 0.65;
            const ringR    = Math.max(0.16, Math.min(1.25, spacingM * 0.5));
            const tickIn   = Math.min(ringR * 0.30, 0.14);
            const tickOut  = Math.min(Math.max(ringR * 0.78, 0.24), 0.55);

            // LIGHT SPACING REFERENCE RING | Shows plant pitch on the ground or wall plane
            Na__VegOverlay__PlaneRing(cx, cy, cz, ringR, plane, {
                colour : invalid ? 'rgba(163, 50, 42, 0.60)' : 'rgba(47, 125, 79, 0.45)',
                width  : opts.active ? 1.5 : 1.25,
                dash   : [5, 4]
            });

            // FOUR CAD CROSSHAIR ARMS ON THE TARGET PLANE
            const ptOn = (u, v) => [cx + plane.ux * u + plane.vx * v, cy + plane.uy * u + plane.vy * v, cz + plane.uz * u + plane.vz * v];
            const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            dirs.forEach(([du, dv]) => {
                Na__VegOverlay__Polyline(
                    [ptOn(du * tickIn, dv * tickIn), ptOn(du * tickOut, dv * tickOut)],
                    { colour : stroke, width : 1.6 }
                );
            });
        }

        if (!sc || !ctx) return;
        ctx.save();
        if (insert) {
            ctx.fillStyle   = Na__VegOverlay__LINE;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth   = 1.8;
            ctx.beginPath();
            ctx.arc(sc.x, sc.y, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth   = 1.6;
            ctx.beginPath();
            ctx.moveTo(sc.x - 3.5, sc.y);
            ctx.lineTo(sc.x + 3.5, sc.y);
            ctx.moveTo(sc.x, sc.y - 3.5);
            ctx.lineTo(sc.x, sc.y + 3.5);
            ctx.stroke();
        } else {
            // CRISP NODE DIAMOND | Anchors the exact path vertex point
            const d = opts.active ? 6 : 5.5;
            ctx.fillStyle   = '#ffffff';
            ctx.strokeStyle = stroke;
            ctx.lineWidth   = 2;
            ctx.beginPath();
            ctx.moveTo(sc.x, sc.y - d);
            ctx.lineTo(sc.x + d, sc.y);
            ctx.lineTo(sc.x, sc.y + d);
            ctx.lineTo(sc.x - d, sc.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
        ctx.restore();
    }
    // ------------------------------------------------------------


    // FUNCTION | Compact Floating Line Tool Cursor HUD Badge on the 2D Overlay
    // ------------------------------------------------------------
    // info: { badge, primary, detail, warn }
    // ------------------------------------------------------------
    function Na__VegOverlay__LineHud(anchorX, anchorY, info) {
        const state = Na__VegOverlay__State;
        const ctx   = state.ctx;
        if (!ctx || !info) return;

        const badge   = String(info.badge || 'LINE TOOL');
        const primary = String(info.primary || '');
        const detail  = String(info.detail || '');
        const accent  = info.warn === true ? Na__VegOverlay__HUD_RED : Na__VegOverlay__HUD_GREEN;

        ctx.save();
        ctx.font = '600 9.5px "Open Sans", "Segoe UI", sans-serif';
        const wBadge = ctx.measureText(badge).width;
        ctx.font = '700 12px "Open Sans", "Segoe UI", sans-serif';
        const wPrim  = ctx.measureText(primary).width;
        ctx.font = '400 10.5px "Open Sans", "Segoe UI", sans-serif';
        const wDet   = detail ? ctx.measureText(detail).width : 0;

        const padX   = 11;
        const w      = Math.max(156, Math.min(300, Math.ceil(Math.max(wBadge, wPrim, wDet) + (padX * 2) + 4)));
        const h      = detail ? 58 : 42;
        const margin = 14;
        const gapX   = 18;
        const gapY   = 18;

        let x = anchorX + gapX;
        let y = anchorY + gapY;
        if (x + w + margin > state.widthPx) x = anchorX - gapX - w;
        if (x < margin) x = margin;
        if (y + h + margin > state.heightPx) y = anchorY - gapY - h;
        if (y < margin + 62) y = margin + 62;

        ctx.shadowColor   = 'rgba(0, 0, 0, 0.26)';
        ctx.shadowBlur    = 12;
        ctx.shadowOffsetY = 3;
        Na__VegOverlay__RoundRect(ctx, x, y, w, h, 7);
        ctx.fillStyle = Na__VegOverlay__HUD_BG;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth   = 1;
        ctx.strokeStyle = Na__VegOverlay__HUD_BORDER;
        ctx.stroke();

        ctx.textBaseline = 'top';
        ctx.font         = '600 9.5px "Open Sans", "Segoe UI", sans-serif';
        ctx.fillStyle    = accent;
        ctx.fillText(badge, x + padX, y + 8);

        ctx.font      = '700 12px "Open Sans", "Segoe UI", sans-serif';
        ctx.fillStyle = Na__VegOverlay__HUD_TEXT;
        ctx.fillText(primary, x + padX, y + 22);

        if (detail) {
            ctx.font      = '400 10.5px "Open Sans", "Segoe UI", sans-serif';
            ctx.fillStyle = Na__VegOverlay__HUD_MUTED;
            ctx.fillText(detail, x + padX, y + 39);
        }
        ctx.restore();
    }
    // ------------------------------------------------------------


    // FUNCTION | Slim Top-Centre Active Tool Mode Banner on the 2D Overlay
    // ------------------------------------------------------------
    // Makes switching to a tool immediately unmistakable in 3D space even before
    // the pointer moves off a popped-out window onto the WebGL canvas.
    // info: { badge, text, warn }
    // ------------------------------------------------------------
    function Na__VegOverlay__ToolBanner(info) {
        const state = Na__VegOverlay__State;
        const ctx   = state.ctx;
        if (!ctx || !info || state.widthPx < 240) return;

        const badge  = String(info.badge || 'LINE TOOL');
        const text   = String(info.text || '');
        const accent = info.warn === true ? Na__VegOverlay__HUD_RED : Na__VegOverlay__HUD_GREEN;

        ctx.save();
        ctx.font = '700 10.5px "Open Sans", "Segoe UI", sans-serif';
        const wBadge = ctx.measureText(badge).width;
        ctx.font = '400 11.5px "Open Sans", "Segoe UI", sans-serif';
        const wText  = text ? ctx.measureText(text).width : 0;

        const padX   = 13;
        const dotW   = 13;
        const sepW   = text ? 16 : 0;
        const w      = Math.min(state.widthPx - 28, Math.ceil(padX * 2 + dotW + wBadge + sepW + wText));
        const h      = 30;
        const x      = Math.round((state.widthPx - w) * 0.5);
        let y        = 72;
        const navBar = document.querySelector('#naNavToolbar, .na-nav-toolbar');
        if (navBar && state.canvas) {
            const navRect = navBar.getBoundingClientRect();
            const canRect = state.canvas.getBoundingClientRect();
            if (navRect.height > 0) {
                y = Math.max(12, Math.round(navRect.bottom - canRect.top) + 8); // <-- Always 8 px clear of the floating Orbit/Walk/Fly bar
            }
        }

        ctx.shadowColor   = 'rgba(0, 0, 0, 0.22)';
        ctx.shadowBlur    = 10;
        ctx.shadowOffsetY = 3;
        Na__VegOverlay__RoundRect(ctx, x, y, w, h, 15);
        ctx.fillStyle = 'rgba(23, 43, 58, 0.88)';
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth   = 1;
        ctx.strokeStyle = Na__VegOverlay__HUD_BORDER;
        ctx.stroke();

        // LIVE STATUS DOT
        const cy = y + (h * 0.5);
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(x + padX + 3.5, cy, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // BADGE + MESSAGE
        ctx.textBaseline = 'middle';
        ctx.font         = '700 10.5px "Open Sans", "Segoe UI", sans-serif';
        ctx.fillStyle    = accent;
        const bx = x + padX + dotW;
        ctx.fillText(badge, bx, cy + 0.5);

        if (text) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
            ctx.fillRect(bx + wBadge + 7, y + 8, 1, h - 16);

            ctx.font      = '400 11.5px "Open Sans", "Segoe UI", sans-serif';
            ctx.fillStyle = Na__VegOverlay__HUD_TEXT;
            ctx.fillText(text, bx + wBadge + sepW, cy + 0.5);
        }
        ctx.restore();
    }
    // ------------------------------------------------------------


    // MODULE CONSTANTS | What a Tool's Painter Is Handed
    // ------------------------------------------------------------
    const Na__VegOverlay__Pen = {
        polyline       : Na__VegOverlay__Polyline,
        polygon        : Na__VegOverlay__Polygon,
        grip           : Na__VegOverlay__Grip,
        ring           : Na__VegOverlay__Ring,
        disc           : Na__VegOverlay__Disc,
        dot            : Na__VegOverlay__Dot,
        dome           : Na__VegOverlay__Dome,
        paintDabs      : Na__VegOverlay__PaintDabs,
        brushDisc      : Na__VegOverlay__BrushDisc,
        screenBrushDisc: Na__VegOverlay__ScreenBrushDisc,
        brushHud       : Na__VegOverlay__BrushHud,
        lineMarker     : Na__VegOverlay__LineMarker,
        lineHud        : Na__VegOverlay__LineHud,
        toolBanner     : Na__VegOverlay__ToolBanner,
        pixelsPerMetre : Na__VegOverlay__PixelsPerMetre,
        viewport       : Na__VegOverlay__Viewport,
        toScreen       : Na__VegOverlay__ToScreen,
        LINE           : Na__VegOverlay__LINE,
        LINE_SOFT      : Na__VegOverlay__LINE_SOFT,
        SELECTED       : Na__VegOverlay__SELECTED,
        ERASE          : Na__VegOverlay__ERASE
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Put the Layer on the Page, Once
    // ------------------------------------------------------------
    function Na__VegOverlay__Mount(context) {
        const state = Na__VegOverlay__State;
        state.context = context;
        if (state.canvas) return;
        const model = context.renderer.domElement;
        const canvas = document.createElement('canvas');
        canvas.className = 'na-veg-overlay';
        const zIndex = window.getComputedStyle(model).zIndex;
        if (zIndex && zIndex !== 'auto') canvas.style.zIndex = zIndex;         // <-- Later in the page at the same level: on top of the model, under every panel
        model.insertAdjacentElement('afterend', canvas);
        state.canvas = canvas;
        state.ctx    = canvas.getContext('2d');
    }
    // ------------------------------------------------------------


    // FUNCTION | Give the Layer Something to Draw, or Null to Stop
    // ------------------------------------------------------------
    function Na__VegOverlay__SetPainter(painter) {
        const state = Na__VegOverlay__State;
        state.painter = painter;
        state.wants   = true;
        if (painter && !state.frame) {
            state.frame = requestAnimationFrame(Na__VegOverlay__Tick);
        }
        if (!painter && state.canvas) {
            state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Something Changed: Draw Again at the Next Frame
    // ------------------------------------------------------------
    function Na__VegOverlay__Invalidate() {
        Na__VegOverlay__State.wants = true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Tool Overlay API
    // ------------------------------------------------------------
    export {
        Na__VegOverlay__Mount,
        Na__VegOverlay__SetPainter,
        Na__VegOverlay__Invalidate,
        Na__VegOverlay__ToScreen
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
