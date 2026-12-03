// =============================================================================
// IDEASPACE - FREEHAND AND HIGHLIGHTER - STROKE LOOKS - THE KIT
// =============================================================================
//
// FILE       : Ids__Freehand__LooksKit__.js
// NAMESPACE  : Ids__InkLooksKit
// MODULE     : InkLooks
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The small tools every stroke look is made with: a seed from a
//              stroke's own points, a seeded random stream and smooth noise,
//              and the polyline maths (trim, resample, a curve that never
//              loops, ribbons and circles as path data)
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - DETERMINISTIC: Ids__InkLooksKit__Seed hashes a stroke's points (relative
//   to its corner), so a stroke draws the same on every screen and reload,
//   and a copy or a duplicate looks exactly like its original.
// - Pure: no imports, no DOM. Loaded by the client view too
//   (IDS__PRESENT__SHARED_FILES in 06__Server__FlaskApi/Ids__Api__Present__.py).
//
// PORT NOTE:
// - Ids__InkLooksKit__Rng, __HashUnit and __Noise1 are ported from
//   PainterlyNPR, Na__PainterlyNPR/02__Src__AppModules/03__AppUtils/
//   PainterlyNPR__AppUtils__SeededRandom__.mjs (PainterlyNPR__SeededRandom__
//   Create, HashUnit, Noise1): the same generator and the same smooth value
//   noise. No divergence.
// - Ids__InkLooksKit__Resample is PainterlyNPR__StrokeSynthesis__Resample
//   (33__Stroke__Synthesis/PainterlyNPR__StrokeSynthesis__Pen__.mjs).
//   Divergence: it carries pressure, and its last sample lands on the end.
//
// INTEGRATION:
// - Ids__Freehand__LooksPen__.js (the pen's types) and Ids__Freehand__Looks__.js
//   (the highlighter, and the one entry point every drawer calls).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 25-Nov-2026 - Version 0.0.1 (IdeaSpace v0.0.41)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Seeds and Noise
// -----------------------------------------------------------------------------

    // FUNCTION | A Stroke's Seed, From Its Own Points
    // ------------------------------------------------------------
    // FNV-1a over the points at 0.1 mm. The points are relative to the item's
    // corner, so a copy, a move or a duplicate keeps the seed and the look.
    // ------------------------------------------------------------
    function Ids__InkLooksKit__Seed(flat) {
        let hash = 0x811c9dc5;
        const list = Array.isArray(flat) ? flat : [];
        for (let i = 0; i < list.length; i++) {
            const value = Math.round(Number(list[i]) * 10) | 0;
            hash = Math.imul(hash ^ (value & 0xffff), 0x01000193) >>> 0;
            hash = Math.imul(hash ^ ((value >>> 16) & 0xffff), 0x01000193) >>> 0;
        }
        return (hash >>> 0) || 1;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Seeded Random Stream
    // ------------------------------------------------------------
    // @delegate: PORT NOTE in the header (PainterlyNPR__SeededRandom__Create)
    // ------------------------------------------------------------
    function Ids__InkLooksKit__Rng(seed) {
        let state = (seed >>> 0) || 1;
        const next = () => {
            state = (state + 0x6D2B79F5) >>> 0;
            let t = state;
            t  = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        return {
            Next     : next,
            Range    : (a, b) => a + (b - a) * next(),
            IntRange : (a, b) => a + Math.floor(next() * (b - a + 1)),
            Spread   : (m) => (next() * 2 - 1) * m,
            Chance   : (p) => next() < p
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hash an Integer to 0..1
    // ------------------------------------------------------------
    function Ids__InkLooksKit__HashUnit(i, seed) {
        let h = (Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
        h  = Math.imul(h ^ (h >>> 13), 1274126177);
        h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
    }
    // ------------------------------------------------------------


    // FUNCTION | Smooth 1D Value Noise: Drift Along a Stroke, Never a Sine
    // ------------------------------------------------------------
    function Ids__InkLooksKit__Noise1(x, seed) {
        const i = Math.floor(x);
        const f = x - i;
        const u = f * f * (3 - 2 * f);
        const a = Ids__InkLooksKit__HashUnit(i, seed);
        const b = Ids__InkLooksKit__HashUnit(i + 1, seed);
        return a + (b - a) * u;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Polyline Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Small Numbers
    // ------------------------------------------------------------
    function Ids__InkLooksKit__Clamp(value, low, high) { return Math.min(high, Math.max(low, value)); }
    function Ids__InkLooksKit__SmoothStep(edge0, edge1, x) {
        const t = Ids__InkLooksKit__Clamp((x - edge0) / (edge1 - edge0), 0, 1);
        return t * t * (3 - 2 * t);
    }
    function Ids__InkLooksKit__Fmt(value) {
        const text = Number(value.toFixed(2));                               // <-- 0.01 mm in a path: finer than any screen
        return String(text === 0 ? 0 : text);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Points With Repeats Taken Out
    // ------------------------------------------------------------
    function Ids__InkLooksKit__Clean(points) {
        const out = [];
        points.forEach((point) => {
            const last = out[out.length - 1];
            if (!last || Math.hypot(point.x - last.x, point.y - last.y) > 1e-6) out.push({ x : point.x, y : point.y, p : point.p === undefined ? 0.5 : point.p });
        });
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Length of a Polyline
    // ------------------------------------------------------------
    function Ids__InkLooksKit__Length(points) {
        let total = 0;
        for (let i = 1; i < points.length; i++) total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
        return total;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Part of a Polyline Between Two Distances Along It
    // ------------------------------------------------------------
    function Ids__InkLooksKit__Between(points, from, to) {
        const out  = [];
        const lerp = (a, b, t) => ({ x : a.x + (b.x - a.x) * t, y : a.y + (b.y - a.y) * t, p : a.p + (b.p - a.p) * t });
        let walked = 0;
        for (let i = 0; i < points.length - 1; i++) {
            const a = points[i], b = points[i + 1];
            const length = Math.hypot(b.x - a.x, b.y - a.y);
            const start = walked, end = walked + length;
            walked = end;
            if (length <= 0 || end < from) continue;
            if (!out.length) out.push(lerp(a, b, Ids__InkLooksKit__Clamp((from - start) / length, 0, 1)));
            if (end <= to) { out.push({ x : b.x, y : b.y, p : b.p }); continue; }
            out.push(lerp(a, b, Ids__InkLooksKit__Clamp((to - start) / length, 0, 1)));
            break;
        }
        return Ids__InkLooksKit__Clean(out);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An End's Point and Its Outward Direction
    // ------------------------------------------------------------
    // The direction is read over reachMm back from the end, so a small hook in
    // the last points does not swing it.
    // ------------------------------------------------------------
    function Ids__InkLooksKit__EndFrame(points, atStart, reachMm) {
        const n    = points.length;
        const end  = atStart ? points[0] : points[n - 1];
        let inner  = atStart ? points[Math.min(1, n - 1)] : points[Math.max(0, n - 2)];
        let walked = 0;
        for (let k = 1; k < n; k++) {
            const here = atStart ? points[k] : points[n - 1 - k];
            const prev = atStart ? points[k - 1] : points[n - k];
            walked += Math.hypot(here.x - prev.x, here.y - prev.y);
            inner = here;
            if (walked >= reachMm) break;
        }
        const tx  = end.x - inner.x, ty = end.y - inner.y;
        const len = Math.hypot(tx, ty);
        return len > 1e-9 ? { x : end.x, y : end.y, tx : tx / len, ty : ty / len } : { x : end.x, y : end.y, tx : atStart ? -1 : 1, ty : 0 };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Smooth Curve Through the Points That Never Loops (Centripetal Catmull-Rom)
    // ------------------------------------------------------------
    // The uniform curve the Digital pen uses overshoots and can loop where a
    // short span meets a long one, as at a sketched corner. The centripetal
    // form (alpha 0.5) cannot. Sampled about every stepMm; pressure carried.
    // ------------------------------------------------------------
    function Ids__InkLooksKit__Centripetal(points, stepMm) {
        const n = points.length;
        if (n < 3) return points.map((point) => ({ x : point.x, y : point.y, p : point.p }));
        const knot = (a, b) => Math.max(1e-6, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)));
        const mix  = (a, b, ta, tb, t) => {
            const span = tb - ta;
            const u = span > 1e-9 ? (t - ta) / span : 0;
            return { x : a.x + (b.x - a.x) * u, y : a.y + (b.y - a.y) * u };
        };
        const out = [{ x : points[0].x, y : points[0].y, p : points[0].p }];
        for (let i = 0; i < n - 1; i++) {
            const p1 = points[i], p2 = points[i + 1];
            const p0 = i > 0 ? points[i - 1] : { x : 2 * p1.x - p2.x, y : 2 * p1.y - p2.y };   // <-- Ends reflected, so the first and last spans have a neighbour
            const p3 = i + 2 < n ? points[i + 2] : { x : 2 * p2.x - p1.x, y : 2 * p2.y - p1.y };
            const t0 = 0, t1 = t0 + knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3);
            const steps = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / stepMm));
            for (let k = 1; k <= steps; k++) {
                const t  = t1 + (t2 - t1) * (k / steps);
                const a1 = mix(p0, p1, t0, t1, t), a2 = mix(p1, p2, t1, t2, t), a3 = mix(p2, p3, t2, t3, t);
                const b1 = mix(a1, a2, t0, t2, t), b2 = mix(a2, a3, t1, t3, t);
                const c  = mix(b1, b2, t1, t2, t);
                out.push({ x : c.x, y : c.y, p : p1.p + (p2.p - p1.p) * (k / steps) });
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | Resample a Polyline at a Fixed Spacing
    // ------------------------------------------------------------
    // Returns { X, Y, P, S, Length }: positions, pressure and the distance
    // along. @delegate: PORT NOTE in the header (StrokeSynthesis__Resample)
    // ------------------------------------------------------------
    function Ids__InkLooksKit__Resample(points, spacing) {
        const X = [points[0].x], Y = [points[0].y], P = [points[0].p], S = [0];
        let carried = 0, total = 0;
        for (let i = 0; i < points.length - 1; i++) {
            const a = points[i], b = points[i + 1];
            const length = Math.hypot(b.x - a.x, b.y - a.y);
            if (length < 1e-9) continue;
            let at = spacing - carried;
            while (at <= length) {
                const t = at / length;
                X.push(a.x + (b.x - a.x) * t); Y.push(a.y + (b.y - a.y) * t); P.push(a.p + (b.p - a.p) * t); S.push(total + at);
                at += spacing;
            }
            carried = length - (at - spacing);
            total  += length;
        }
        const last = points[points.length - 1];
        if (Math.hypot(last.x - X[X.length - 1], last.y - Y[Y.length - 1]) > spacing * 0.25) { X.push(last.x); Y.push(last.y); P.push(last.p); S.push(total); }
        else if (X.length > 1) { X[X.length - 1] = last.x; Y[Y.length - 1] = last.y; S[S.length - 1] = total; }   // <-- Land on the true end
        return { X, Y, P, S, Length : total };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Polyline as Path Data
    // ------------------------------------------------------------
    function Ids__InkLooksKit__PolylineData(points) {
        const f = Ids__InkLooksKit__Fmt;
        return points.map((point, index) => `${index ? 'L' : 'M'}${f(point.x)} ${f(point.y)}`).join('');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Variable-Width Ribbon With Round Ends, as a Filled Outline
    // ------------------------------------------------------------
    function Ids__InkLooksKit__RibbonData(X, Y, H) {
        const f = Ids__InkLooksKit__Fmt;
        const n = X.length;
        const left = [], right = [];
        for (let i = 0; i < n; i++) {
            const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
            const tx = X[i1] - X[i0], ty = Y[i1] - Y[i0], len = Math.hypot(tx, ty) || 1;
            const nx = -ty / len, ny = tx / len;
            left.push(`${f(X[i] + nx * H[i])} ${f(Y[i] + ny * H[i])}`);
            right.push(`${f(X[i] - nx * H[i])} ${f(Y[i] - ny * H[i])}`);
        }
        let d = `M${left[0]}`;
        for (let i = 1; i < n; i++) d += `L${left[i]}`;
        d += `A${f(H[n - 1])} ${f(H[n - 1])} 0 0 0 ${right[n - 1]}`;
        for (let i = n - 2; i >= 0; i--) d += `L${right[i]}`;
        d += `A${f(H[0])} ${f(H[0])} 0 0 0 ${left[0]}Z`;
        return d;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Filled Circle
    // ------------------------------------------------------------
    function Ids__InkLooksKit__CircleData(x, y, r) {
        const f = Ids__InkLooksKit__Fmt;
        return `M${f(x - r)} ${f(y)}A${f(r)} ${f(r)} 0 1 0 ${f(x + r)} ${f(y)}A${f(r)} ${f(r)} 0 1 0 ${f(x - r)} ${f(y)}Z`;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Kit
    // ------------------------------------------------------------
    export {
        Ids__InkLooksKit__Seed,
        Ids__InkLooksKit__Rng,
        Ids__InkLooksKit__HashUnit,
        Ids__InkLooksKit__Noise1,
        Ids__InkLooksKit__Clamp,
        Ids__InkLooksKit__SmoothStep,
        Ids__InkLooksKit__Fmt,
        Ids__InkLooksKit__Clean,
        Ids__InkLooksKit__Length,
        Ids__InkLooksKit__Between,
        Ids__InkLooksKit__EndFrame,
        Ids__InkLooksKit__Centripetal,
        Ids__InkLooksKit__Resample,
        Ids__InkLooksKit__PolylineData,
        Ids__InkLooksKit__RibbonData,
        Ids__InkLooksKit__CircleData
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
