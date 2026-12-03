// =============================================================================
// IDEASPACE - FREEHAND AND HIGHLIGHTER - STROKE
// =============================================================================
//
// FILE       : Ids__Freehand__Stroke__.js
// NAMESPACE  : Ids__InkStroke
// MODULE     : InkStroke
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Turn the points a pen, mouse or finger gives into a stored
//              stroke: captured, smoothed, thinned, rounded to 0.1 mm, and
//              drawn back as a smooth SVG path (with pressure when present)
// CREATED    : 19-Nov-2026
//
// DESCRIPTION:
// - CAPTURE: every sample is board mm. A sample closer than MinStepPx on
//   screen to the last one kept is dropped. The coalesced events of each
//   pointermove are read too, so a fast stroke keeps its shape (plan section
//   12, "Freehand lag": coalesced pointer events, smoothing kept off the main
//   path). Nothing here runs per sample beyond one distance test.
// - FINISH (on pointer up): a light moving average takes out jitter, then
//   Ramer-Douglas-Peucker thins the points at a tolerance set ON SCREEN, so a
//   stroke drawn zoomed in keeps its detail. The result is rounded to 0.1 mm
//   and stored relative to the stroke's own top-left corner (contract
//   section 4.4). The box takes in half the stroke's width, so selection and
//   culling cover the ink.
// - DRAW: the stored points are drawn as a Catmull-Rom curve. A stroke of one
//   width is a path of cubic Beziers (no sampling); a pen stroke with
//   pressure is a filled outline whose width follows the pressure, with
//   round ends.
// - PRESSURE is kept only from a pen whose pressure really varies. A mouse
//   reports a constant 0.5 (or 0), so its strokes store Pressures [].
// - Pure functions, apart from Ids__InkStroke__ReadPointerSamples which reads
//   a PointerEvent. No store, no DOM writes.
//
// PORT NOTE:
// - Ids__InkStroke__Simplify is ported from AudioSPACE,
//   NaAudio__AudioSpace/02__Src__AppModules/03__AppUtils/
//   NaAudio__AppUtils__CurveLane__.mjs, NaAudio__CurveLane__Thin (an
//   iterative Ramer-Douglas-Peucker with a keep mask). Divergence: the
//   distance is the perpendicular distance to the chord in 2D, not the
//   vertical distance in a lane.
// - Ids__InkStroke__CurvePoints is ported from PainterlyNPR,
//   Na__PainterlyNPR/02__Src__AppModules/40__Organic__GrammarFramework/
//   PainterlyNPR__OrganicGrammar__Sketch__.mjs,
//   PainterlyNPR__OrganicGrammar__SketchCurve (uniform Catmull-Rom sampled
//   at a fixed step). Divergence: pressure is carried along instead of depth.
//
// INTEGRATION:
// - The pen and highlighter tools (Ids__Freehand__Tools__.js) and their item
//   types (Ids__Freehand__Items__.js) in this folder.
// - Numbers from Ids__Freehand__Config__.json.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 19-Nov-2026 - Version 0.0.1 (IdeaSpace v0.0.1)
// - Initial build: capture with coalesced events, moving average, 2D RDP,
//   0.1 mm rounding, Catmull-Rom Bezier path, pressure outline, straight
//   strokes for the highlighter.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Numbers That Are Not Tunables
    // ------------------------------------------------------------
    const Ids__InkStroke__EPSILON          = 1e-9;
    const Ids__InkStroke__PRESSURE_SPREAD  = 0.05;                            // <-- A pen whose pressure moves less than this is drawn at one width
    const Ids__InkStroke__PATH_DECIMALS    = 2;                               // <-- 0.01 mm in a path: finer than any screen
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Numbers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Round to a Step (0.1 mm), Never -0
    // ------------------------------------------------------------
    function Ids__InkStroke__Round(value, step) {
        const places  = Math.max(0, Math.round(-Math.log10(step)));
        const rounded = Number((Math.round(value / step) * step).toFixed(places));
        return rounded === 0 ? 0 : rounded;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Number for an SVG Path
    // ------------------------------------------------------------
    function Ids__InkStroke__Fmt(value) {
        const text = Number(value.toFixed(Ids__InkStroke__PATH_DECIMALS));
        return String(text === 0 ? 0 : text);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Capture
// -----------------------------------------------------------------------------

    // FUNCTION | Start a Stroke at the First Pointer Sample
    // ------------------------------------------------------------
    // A capture is { points: [{x, y, p}], pointerType }. Points are board mm in
    // whatever frame the tool works in (the tool uses world mm, then the item
    // is placed in its parent's frame on finish).
    // ------------------------------------------------------------
    function Ids__InkStroke__StartCapture(xMm, yMm, pressure, pointerType) {
        return {
            points      : [{ x : xMm, y : yMm, p : Ids__InkStroke__CleanPressure(pressure) }],
            pointerType : pointerType || 'mouse'
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Add One Sample, Unless It Is Too Close to the Last
    // ------------------------------------------------------------
    // Returns true when the sample was kept.
    // ------------------------------------------------------------
    function Ids__InkStroke__AddSample(capture, xMm, yMm, pressure, minStepMm) {
        const last = capture.points[capture.points.length - 1];
        if (last && Math.hypot(xMm - last.x, yMm - last.y) < minStepMm) {
            last.p = Math.max(last.p, Ids__InkStroke__CleanPressure(pressure));   // <-- A pen pressing harder in place still counts
            return false;
        }
        capture.points.push({ x : xMm, y : yMm, p : Ids__InkStroke__CleanPressure(pressure) });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Every Sample a PointerEvent Carries, Coalesced First
    // ------------------------------------------------------------
    // toBoardMm(clientX, clientY) -> {x, y}. Returns [{x, y, p}].
    // ------------------------------------------------------------
    function Ids__InkStroke__ReadPointerSamples(event, toBoardMm, useCoalesced) {
        let events = [event];
        if (useCoalesced && typeof event.getCoalescedEvents === 'function') {
            const coalesced = event.getCoalescedEvents();
            if (coalesced && coalesced.length) events = coalesced;
        }
        return events.map((one) => {
            const point = toBoardMm(one.clientX, one.clientY);
            return { x : point.x, y : point.y, p : Ids__InkStroke__CleanPressure(one.pressure) };
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Pressure in 0 to 1, 0.5 When None Is Given
    // ------------------------------------------------------------
    function Ids__InkStroke__CleanPressure(pressure) {
        if (typeof pressure !== 'number' || !isFinite(pressure) || pressure <= 0) return 0.5;
        return Math.min(1, pressure);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Smoothing and Thinning
// -----------------------------------------------------------------------------

    // FUNCTION | Moving Average Over Three Points, Ends Kept
    // ------------------------------------------------------------
    function Ids__InkStroke__Average(points, passes) {
        let current = points.map((point) => ({ x : point.x, y : point.y, p : point.p }));
        for (let pass = 0; pass < passes; pass++) {
            if (current.length < 3) break;
            const next = [current[0]];
            for (let i = 1; i < current.length - 1; i++) {
                const a = current[i - 1], b = current[i], c = current[i + 1];
                next.push({ x : (a.x + b.x + c.x) / 3, y : (a.y + b.y + c.y) / 3, p : b.p });
            }
            next.push(current[current.length - 1]);
            current = next;
        }
        return current;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Distance From a Point to the Line Through a and b
    // ------------------------------------------------------------
    function Ids__InkStroke__ChordDistance(point, a, b) {
        const dx  = b.x - a.x;
        const dy  = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < Ids__InkStroke__EPSILON) return Math.hypot(point.x - a.x, point.y - a.y);
        return Math.abs(dy * point.x - dx * point.y + b.x * a.y - b.y * a.x) / len;
    }
    // ------------------------------------------------------------


    // FUNCTION | Thin a Run of Points (Ramer-Douglas-Peucker, 2D)
    // ------------------------------------------------------------
    // Keeps the first and the last, and any point further than toleranceMm
    // from the straight line between the points kept either side of it.
    // @delegate: PORT NOTE in the header (AudioSPACE NaAudio__CurveLane__Thin)
    // ------------------------------------------------------------
    function Ids__InkStroke__Simplify(points, toleranceMm) {
        const count = points.length;
        if (count <= 2) return points.slice();

        const keep      = new Uint8Array(count);
        keep[0]         = 1;
        keep[count - 1] = 1;

        const stack = [[0, count - 1]];
        while (stack.length) {
            const [first, last] = stack.pop();
            let worst         = -1;
            let worstDistance = toleranceMm;
            for (let i = first + 1; i < last; i++) {
                const distance = Ids__InkStroke__ChordDistance(points[i], points[first], points[last]);
                if (distance > worstDistance) { worstDistance = distance; worst = i; }
            }
            if (worst > 0) {
                keep[worst] = 1;
                stack.push([first, worst], [worst, last]);
            }
        }

        const kept = [];
        for (let i = 0; i < count; i++) if (keep[i]) kept.push(points[i]);
        return kept;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Smooth Curve Through the Points (Catmull-Rom), Sampled
    // ------------------------------------------------------------
    // Returns [{x, y, p}] every stepMm or so along each span; pressure is
    // carried linearly along a span.
    // @delegate: PORT NOTE in the header (PainterlyNPR SketchCurve)
    // ------------------------------------------------------------
    function Ids__InkStroke__CurvePoints(points, stepMm) {
        const n = points.length;
        if (n < 3) return points.map((point) => ({ x : point.x, y : point.y, p : point.p }));
        const out = [];
        for (let i = 0; i < n - 1; i++) {
            const p0 = points[Math.max(i - 1, 0)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(i + 2, n - 1)];
            const steps = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / stepMm));
            for (let k = i ? 1 : 0; k <= steps; k++) {
                const t = k / steps, t2 = t * t, t3 = t2 * t;
                const along = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
                out.push({ x : along(p0.x, p1.x, p2.x, p3.x), y : along(p0.y, p1.y, p2.y, p3.y), p : p1.p + (p2.p - p1.p) * t });
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Straight Stroke's End (Shift With the Highlighter)
    // ------------------------------------------------------------
    // snapDeg 0 keeps any angle; otherwise the angle snaps to its steps.
    // ------------------------------------------------------------
    function Ids__InkStroke__StraightEnd(start, end, snapDeg) {
        if (!snapDeg) return { x : end.x, y : end.y };
        const length = Math.hypot(end.x - start.x, end.y - start.y);
        const step   = snapDeg * Math.PI / 180;
        const angle  = Math.round(Math.atan2(end.y - start.y, end.x - start.x) / step) * step;
        return { x : start.x + Math.cos(angle) * length, y : start.y + Math.sin(angle) * length };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Finishing a Stroke
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Does a Pen's Pressure Really Vary?
    // ------------------------------------------------------------
    function Ids__InkStroke__PressureVaries(points, pointerType) {
        if (pointerType !== 'pen') return false;
        let low = 1, high = 0;
        for (const point of points) { low = Math.min(low, point.p); high = Math.max(high, point.p); }
        return high - low > Ids__InkStroke__PRESSURE_SPREAD;
    }
    // ------------------------------------------------------------


    // FUNCTION | Finish a Stroke Into the Item's Geometry
    // ------------------------------------------------------------
    // options: { pixelsPerMm, widthMm, settings (Freehand__Smoothing__Settings),
    //            straight: true for a two-point stroke }.
    // Returns { XMm, YMm, WidthMm, HeightMm, PointsMm, Pressures } in the
    // capture's frame: the corner is the top-left of the ink, the points are
    // relative to it, everything rounded to RoundMm.
    // ------------------------------------------------------------
    function Ids__InkStroke__Finish(capture, options) {
        const settings  = options.settings;
        const roundMm   = settings.FreehandSmoothing__Settings__RoundMm || 0.1;
        const ppm       = options.pixelsPerMm > 0 ? options.pixelsPerMm : 1;
        let points      = capture.points;

        if (options.straight && points.length > 1) {
            points = [points[0], points[points.length - 1]];
        } else if (points.length > 2) {
            points = Ids__InkStroke__Average(points, settings.FreehandSmoothing__Settings__Passes || 0);
            points = Ids__InkStroke__Simplify(points, (settings.FreehandSmoothing__Settings__SimplifyPx || 0.6) / ppm);
        }
        if (points.length === 1) points = [points[0], { x : points[0].x, y : points[0].y, p : points[0].p }];   // <-- A click is a dot

        const withPressure = !options.straight && Ids__InkStroke__PressureVaries(points, capture.pointerType);
        const half         = options.widthMm / 2;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const point of points) {
            minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
            maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
        }
        const cornerX = Ids__InkStroke__Round(minX - half, roundMm);
        const cornerY = Ids__InkStroke__Round(minY - half, roundMm);

        const flat      = [];
        const pressures = [];
        let lastX = null, lastY = null;
        points.forEach((point, index) => {
            const x = Ids__InkStroke__Round(point.x - cornerX, roundMm);
            const y = Ids__InkStroke__Round(point.y - cornerY, roundMm);
            const isLast = index === points.length - 1;
            if (x === lastX && y === lastY && !(isLast && flat.length === 2)) return;   // <-- Rounding can join two points; a dot keeps its pair
            flat.push(x, y);
            if (withPressure) pressures.push(Ids__InkStroke__Round(point.p, 0.01));
            lastX = x; lastY = y;
        });
        if (flat.length === 2) { flat.push(flat[0], flat[1]); if (withPressure) pressures.push(pressures[0]); }

        return {
            XMm       : cornerX,
            YMm       : cornerY,
            WidthMm   : Ids__InkStroke__Round(Math.max(roundMm, maxX + half - cornerX), roundMm),
            HeightMm  : Ids__InkStroke__Round(Math.max(roundMm, maxY + half - cornerY), roundMm),
            PointsMm  : flat,
            Pressures : pressures
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Points From a Stored Flat List
    // ------------------------------------------------------------
    function Ids__InkStroke__ToPoints(flat, pressures) {
        const points = [];
        const has    = Array.isArray(pressures) && pressures.length * 2 === flat.length;
        for (let i = 0; i + 1 < flat.length; i += 2) {
            points.push({ x : flat[i], y : flat[i + 1], p : has ? pressures[i / 2] : 0.5 });
        }
        return points;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Drawing a Stroke Back
// -----------------------------------------------------------------------------

    // FUNCTION | One-Width Stroke: Catmull-Rom as Cubic Beziers
    // ------------------------------------------------------------
    // Drawn with stroke-width, round caps and joins. Two points are a line.
    // ------------------------------------------------------------
    function Ids__InkStroke__SmoothPathData(flat) {
        const points = Ids__InkStroke__ToPoints(flat, []);
        const f      = Ids__InkStroke__Fmt;
        if (!points.length) return '';
        if (points.length < 3) {
            const last = points[points.length - 1];
            return `M${f(points[0].x)} ${f(points[0].y)}L${f(last.x)} ${f(last.y)}`;
        }
        let d = `M${f(points[0].x)} ${f(points[0].y)}`;
        for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[Math.max(i - 1, 0)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(i + 2, points.length - 1)];
            const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
            const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
            d += `C${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2.x)} ${f(p2.y)}`;
        }
        return d;
    }
    // ------------------------------------------------------------


    // FUNCTION | Pressure Stroke: a Filled Outline With Round Ends
    // ------------------------------------------------------------
    // widthMm is the full weight at pressure 1 (pressure 0.5 draws it at the
    // weight's own width, so a light pen still reads as the chosen weight).
    // floor keeps the thinnest part at that share of the weight.
    // ------------------------------------------------------------
    function Ids__InkStroke__OutlinePathData(flat, pressures, widthMm, floor, stepMm) {
        const samples = Ids__InkStroke__CurvePoints(Ids__InkStroke__ToPoints(flat, pressures), stepMm);
        const f       = Ids__InkStroke__Fmt;
        if (!samples.length) return '';
        const halfAt  = (p) => (widthMm / 2) * Math.max(floor, Math.min(2, p * 2));
        if (samples.length === 1 || Math.hypot(samples[samples.length - 1].x - samples[0].x, samples[samples.length - 1].y - samples[0].y) < Ids__InkStroke__EPSILON && samples.length < 3) {
            const r = halfAt(samples[0].p);
            return `M${f(samples[0].x - r)} ${f(samples[0].y)}A${f(r)} ${f(r)} 0 1 0 ${f(samples[0].x + r)} ${f(samples[0].y)}A${f(r)} ${f(r)} 0 1 0 ${f(samples[0].x - r)} ${f(samples[0].y)}Z`;
        }
        const left = [], right = [], radii = [];
        for (let i = 0; i < samples.length; i++) {
            const a  = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)];
            const tx = b.x - a.x, ty = b.y - a.y, len = Math.hypot(tx, ty) || 1;
            const nx = -ty / len, ny = tx / len, h = halfAt(samples[i].p);
            left.push({ x : samples[i].x + nx * h, y : samples[i].y + ny * h });
            right.push({ x : samples[i].x - nx * h, y : samples[i].y - ny * h });
            radii.push(h);
        }
        const last = samples.length - 1;
        let d = `M${f(left[0].x)} ${f(left[0].y)}`;
        for (let i = 1; i <= last; i++) d += `L${f(left[i].x)} ${f(left[i].y)}`;
        d += `A${f(radii[last])} ${f(radii[last])} 0 0 0 ${f(right[last].x)} ${f(right[last].y)}`;
        for (let i = last - 1; i >= 0; i--) d += `L${f(right[i].x)} ${f(right[i].y)}`;
        d += `A${f(radii[0])} ${f(radii[0])} 0 0 0 ${f(left[0].x)} ${f(left[0].y)}Z`;
        return d;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Capture, Smoothing, Finish, Drawing
    // ------------------------------------------------------------
    export {
        Ids__InkStroke__StartCapture,
        Ids__InkStroke__AddSample,
        Ids__InkStroke__ReadPointerSamples,
        Ids__InkStroke__Average,
        Ids__InkStroke__Simplify,
        Ids__InkStroke__CurvePoints,
        Ids__InkStroke__StraightEnd,
        Ids__InkStroke__Finish,
        Ids__InkStroke__ToPoints,
        Ids__InkStroke__SmoothPathData,
        Ids__InkStroke__OutlinePathData,
        Ids__InkStroke__Round
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
