// =============================================================================
// IDEASPACE - FREEHAND AND HIGHLIGHTER - STROKE LOOKS - THE PEN'S TYPES
// =============================================================================
//
// FILE       : Ids__Freehand__LooksPen__.js
// NAMESPACE  : Ids__InkPen
// MODULE     : InkLooks
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The pen's three types, each drawn from the stroke's stored
//              points: Digital (as before), Technical and Loose Sketchy
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - ADAM, 25-Nov-2026: "in the pen tool add addutional pen types, 1. default =
//   digital (same as now) 2. Technical Pen 3. Loose Sketchy Pen., see Painterly
//   NPR project as we did extensive work with this before".
// - DIGITAL: unchanged. A smooth Catmull-Rom path with round ends; a pen with
//   real pressure is a filled outline whose width follows it.
// - TECHNICAL (PainterlyNPR's Technical stop and its tubular-nib pens): one
//   even width, pressure ignored, round tubular ends. The line is steadied: a
//   run between two corners that is nearly straight is drawn dead straight,
//   a corner stays sharp, a curve stays smooth.
// - SKETCHY (PainterlyNPR's Drawing Discipline at looseness 0.8, between
//   Architectural Sketch and Expressive Concept): a smooth drift and a slight
//   bow (never a visible sine), wobble and tremor from seeded noise,
//   overshoot past each end (or a missed end), pressure along the line,
//   tapered ends, a dot of ink where the pen landed, a flick as it leaves, a
//   controlled break on a long line and lighter searching lines beside it.
//   Crossings build density, as ink does.
// - THE GEOMETRY IS NEVER CHANGED: each type is drawn from the stored points,
//   so a stroke can change type later and keep its hand.
// - Each function takes the cleaned spec from Ids__InkLooks__Paths and its
//   recipe (Ids__InkLooks__RECIPES), and returns path descriptions.
//
// PORT NOTE:
// - Ids__InkPen__Sketchy follows PainterlyNPR__StrokeSynthesis__Stroke
//   (Na__PainterlyNPR/02__Src__AppModules/33__Stroke__Synthesis/
//   PainterlyNPR__StrokeSynthesis__Pen__.mjs), with the numbers of the
//   Discipline stops in 35__Line__DrawingDiscipline/
//   Na__DrawingDiscipline__Config.json taken at looseness 0.8. Divergences:
//   SVG outlines instead of GPU ribbons; one alpha per pass (an SVG fill
//   cannot vary its alpha along a path); the landing dot grows less on a
//   heavy pen; every length multiplied by the hand (Ids__InkPen__Hand),
//   because a whiteboard pen is two to five times a technical pen's width and
//   is seen on screen.
//
// INTEGRATION:
// - Called by Ids__InkLooks__Paths (Ids__Freehand__Looks__.js) only.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 25-Nov-2026 - Version 0.0.1 (IdeaSpace v0.0.41)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Stroke Maths and the Kit (Both Pure)
    // ------------------------------------------------------------
    import { Ids__InkStroke__ToPoints, Ids__InkStroke__SmoothPathData, Ids__InkStroke__OutlinePathData } from './Ids__Freehand__Stroke__.js';
    import { Ids__InkLooksKit__Between, Ids__InkLooksKit__Centripetal, Ids__InkLooksKit__CircleData, Ids__InkLooksKit__Clamp, Ids__InkLooksKit__Clean, Ids__InkLooksKit__EndFrame, Ids__InkLooksKit__Fmt, Ids__InkLooksKit__Length, Ids__InkLooksKit__Noise1, Ids__InkLooksKit__Resample, Ids__InkLooksKit__RibbonData, Ids__InkLooksKit__Rng, Ids__InkLooksKit__SmoothStep } from './Ids__Freehand__LooksKit__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Digital and Technical
// -----------------------------------------------------------------------------

    // FUNCTION | Digital: the Look Before 0.0.41, Unchanged
    // ------------------------------------------------------------
    function Ids__InkPen__Digital(spec) {
        const withPressure = spec.Pressures.length * 2 === spec.PointsMm.length && spec.Pressures.length > 1;
        if (withPressure) {
            return [{ D : Ids__InkStroke__OutlinePathData(spec.PointsMm, spec.Pressures, spec.WidthMm, spec.PressureFloor, spec.CurveStepMm), Fill : spec.Colour, Stroke : 'none' }];
        }
        return [{ D : Ids__InkStroke__SmoothPathData(spec.PointsMm), Fill : 'none', Stroke : spec.Colour, StrokeWidthMm : spec.WidthMm, LineCap : 'round', LineJoin : 'round' }];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Where a Line Turns Sharply: Its Corners
    // ------------------------------------------------------------
    // The turn at each point is read between the line windowMm before it and
    // windowMm after it, so a tremor is not a corner; a corner is the sharpest
    // turn within a window. Returns the indices, the two ends included.
    // ------------------------------------------------------------
    function Ids__InkPen__Corners(points, windowMm, cornerDeg) {
        const n = points.length;
        const S = [0];
        for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
        const at = (s) => {
            const target = Ids__InkLooksKit__Clamp(s, 0, S[n - 1]);
            let lo = 1, hi = n - 1;                                          // <-- The first point at or past the target, by halves: a resampled line has hundreds
            while (lo < hi) { const mid = (lo + hi) >> 1; if (S[mid] < target) lo = mid + 1; else hi = mid; }
            const k = lo;
            const span = S[k] - S[k - 1] || 1;
            const t = Ids__InkLooksKit__Clamp((target - S[k - 1]) / span, 0, 1);
            return { x : points[k - 1].x + (points[k].x - points[k - 1].x) * t, y : points[k - 1].y + (points[k].y - points[k - 1].y) * t };
        };
        const turn = new Array(n).fill(0);
        for (let i = 1; i < n - 1; i++) {
            const a = at(S[i] - windowMm), b = points[i], c = at(S[i] + windowMm);
            const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y;
            const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
            if (lu > 1e-6 && lv > 1e-6) turn[i] = Math.acos(Ids__InkLooksKit__Clamp((ux * vx + uy * vy) / (lu * lv), -1, 1)) * 180 / Math.PI;
        }
        const corners = [0];
        for (let i = 1; i < n - 1; i++) {
            if (turn[i] < cornerDeg) continue;
            let sharpest = true;
            for (let j = i - 1; j >= 1 && S[i] - S[j] < windowMm; j--) if (turn[j] > turn[i]) { sharpest = false; break; }
            for (let j = i + 1; j < n - 1 && S[j] - S[i] < windowMm; j++) if (turn[j] >= turn[i]) { sharpest = false; break; }
            if (sharpest) corners.push(i);
        }
        corners.push(n - 1);
        return corners;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Furthest a Run Strays From Its Chord
    // ------------------------------------------------------------
    function Ids__InkPen__Stray(run) {
        const a = run[0], b = run[run.length - 1];
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        let worst = 0;
        for (let i = 1; i < run.length - 1; i++) {
            const p = run[i];
            const distance = len < 1e-9 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
            worst = Math.max(worst, distance);
        }
        return { Stray : worst, Chord : len };
    }
    // ------------------------------------------------------------


    // FUNCTION | Technical: One Even Width, Straight Runs Straight, Corners Sharp
    // ------------------------------------------------------------
    function Ids__InkPen__Technical(spec, recipe) {
        const f      = Ids__InkLooksKit__Fmt;
        const points = Ids__InkLooksKit__Clean(Ids__InkStroke__ToPoints(spec.PointsMm, []));
        if (!points.length) return [];
        const look   = { Fill : 'none', Stroke : spec.Colour, StrokeWidthMm : spec.WidthMm, LineCap : 'round', LineJoin : 'round' };
        if (points.length === 1) return [Object.assign({ D : `M${f(points[0].x)} ${f(points[0].y)}L${f(points[0].x)} ${f(points[0].y)}` }, look)];   // <-- A click: the nib's round dot

        const windowMm = Ids__InkLooksKit__Clamp(spec.WidthMm * 4, recipe.CornerWindow[0], recipe.CornerWindow[1]);
        const corners  = Ids__InkPen__Corners(points, windowMm, recipe.CornerDeg);
        let d = `M${f(points[0].x)} ${f(points[0].y)}`;
        for (let c = 0; c < corners.length - 1; c++) {
            const run = points.slice(corners[c], corners[c + 1] + 1);
            const { Stray, Chord } = Ids__InkPen__Stray(run);
            const last = run[run.length - 1];
            if (run.length === 2 || Stray <= Math.max(recipe.StraightMm, recipe.StraightShare * Chord)) { d += `L${f(last.x)} ${f(last.y)}`; continue; }
            for (let i = 0; i < run.length - 1; i++) {                       // <-- A curve: Catmull-Rom within the run only, so its corners stay sharp
                const p0 = run[Math.max(i - 1, 0)], p1 = run[i], p2 = run[i + 1], p3 = run[Math.min(i + 2, run.length - 1)];
                d += `C${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`;
            }
        }
        return [Object.assign({ D : d }, look)];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Loose Sketchy
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | How Big a Hand: the Board's Scale, a Little More for a Heavy Pen
    // ------------------------------------------------------------
    function Ids__InkPen__Hand(widthMm, recipe) {
        return recipe.BoardHand * (0.75 + 0.25 * Math.min(3, widthMm / 0.7));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Overshoot Past Each End, or Stop Short of It
    // ------------------------------------------------------------
    function Ids__InkPen__Ends(line, startMm, endMm) {
        let points  = line;
        const total = Ids__InkLooksKit__Length(points);
        const cut0  = startMm < 0 ? Math.min(-startMm, total * 0.3) : 0;
        const cut1  = endMm < 0 ? Math.min(-endMm, total * 0.3) : 0;
        if (cut0 || cut1) points = Ids__InkLooksKit__Between(points, cut0, total - cut1);
        if (points.length < 2) return line;
        if (startMm > 0) {
            const frame = Ids__InkLooksKit__EndFrame(points, true, 1.5);
            points = [{ x : frame.x + frame.tx * startMm, y : frame.y + frame.ty * startMm, p : points[0].p }].concat(points);
        }
        if (endMm > 0) {
            const frame = Ids__InkLooksKit__EndFrame(points, false, 1.5);
            points = points.concat([{ x : frame.x + frame.tx * endMm, y : frame.y + frame.ty * endMm, p : points[points.length - 1].p }]);
        }
        return points;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Flick: the Pen Leaves With a Hook That Curls a Little More Each Step
    // ------------------------------------------------------------
    function Ids__InkPen__Flick(line, rng, hand, capMm) {
        const frame = Ids__InkLooksKit__EndFrame(line, false, 1.5);
        const hook  = rng.Range(18, 40) * Math.PI / 180 * (rng.Chance(0.5) ? 1 : -1);
        const step  = Math.min(rng.Range(0.5, 1.3) * hand, capMm) / 4;        // <-- Never longer than its share of the last run
        const p     = line[line.length - 1].p;
        const out   = line.slice();
        let x = frame.x, y = frame.y;
        for (let j = 1; j <= 4; j++) {
            const turn = hook * (j / 4) * (j / 4);
            x += (frame.tx * Math.cos(turn) - frame.ty * Math.sin(turn)) * step;
            y += (frame.tx * Math.sin(turn) + frame.ty * Math.cos(turn)) * step;
            out.push({ x, y, p });
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Curve Through the Points, Run by Run, So Its Corners Stay Corners
    // ------------------------------------------------------------
    function Ids__InkPen__RunCurve(points, windowMm, cornerDeg) {
        if (points.length < 3) return points.slice();
        const corners = Ids__InkPen__Corners(points, windowMm, cornerDeg);
        const out = [];
        for (let c = 0; c < corners.length - 1; c++) {
            const run   = points.slice(corners[c], corners[c + 1] + 1);
            const curve = run.length >= 3 ? Ids__InkLooksKit__Centripetal(run, 0.5) : run;
            curve.forEach((point, k) => { if (c === 0 || k > 0) out.push(point); });
        }
        return Ids__InkLooksKit__Clean(out);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Lengths of a Line's First and Last Runs (Between Its Ends and Their Nearest Corners)
    // ------------------------------------------------------------
    function Ids__InkPen__EndRuns(points, windowMm, cornerDeg) {
        const corners = Ids__InkPen__Corners(points, windowMm, cornerDeg);
        const length  = (from, to) => Ids__InkLooksKit__Length(points.slice(from, to + 1));
        return [length(corners[0], corners[1]), length(corners[corners.length - 2], corners[corners.length - 1])];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Runs Between a Resampled Line's Corners, as Distances Along It
    // ------------------------------------------------------------
    // A box drawn in one stroke is four runs. PainterlyNPR draws each edge as
    // its own stroke, so here each run takes its own bow and a searching line
    // goes over part of one run, never round a corner.
    // ------------------------------------------------------------
    function Ids__InkPen__Runs(res, windowMm, cornerDeg) {
        const points  = res.X.map((x, i) => ({ x, y : res.Y[i] }));
        const corners = Ids__InkPen__Corners(points, windowMm, cornerDeg);
        const runs = [];
        for (let c = 0; c < corners.length - 1; c++) runs.push([res.S[corners[c]], res.S[corners[c + 1]]]);
        return runs;
    }
    // ------------------------------------------------------------


    // FUNCTION | Sketchy: the Stroke as a Loose Hand Would Make It
    // ------------------------------------------------------------
    // @delegate: PORT NOTE in the header (PainterlyNPR__StrokeSynthesis__Stroke)
    // ------------------------------------------------------------
    function Ids__InkPen__Sketchy(spec, recipe) {
        const widthMm = spec.WidthMm;
        const rng     = Ids__InkLooksKit__Rng(spec.Seed);
        const hand    = Ids__InkPen__Hand(widthMm, recipe);
        const pressed = spec.Pressures.length * 2 === spec.PointsMm.length && spec.Pressures.length > 1;
        const points  = Ids__InkLooksKit__Clean(Ids__InkStroke__ToPoints(spec.PointsMm, pressed ? spec.Pressures : []));
        if (!points.length) return [];
        const first   = points.length > 1 ? Ids__InkLooksKit__Length(points) : 0;
        if (first < 0.3 * hand) {                                            // <-- A dot: where the pen landed and lifted
            return [{ D : Ids__InkLooksKit__CircleData(points[0].x, points[0].y, widthMm * (0.55 + 0.15 * rng.Next())), Fill : spec.Colour, Stroke : 'none' }];
        }

        // The path: a curve that keeps its corners; overshoot or a missed end; sometimes a flick as the pen leaves
        const windowMm = Ids__InkLooksKit__Clamp(recipe.CornerWindowHand * hand, recipe.CornerWindow[0], recipe.CornerWindow[1]);
        let line = Ids__InkPen__RunCurve(points, windowMm, recipe.CornerDeg);
        if (first >= recipe.OvershootMinMm * hand) {
            const [firstRun, lastRun] = Ids__InkPen__EndRuns(line, windowMm, recipe.CornerDeg);   // <-- A pen runs past a corner by a share of the edge it is on, never more
            const end = (runMm) => rng.Chance(recipe.UndershootChance)
                ? -Math.min(recipe.OvershootShare * runMm, (0.1 + rng.Range(0.15, 0.5) * Math.max(recipe.OvershootMm, 0.6)) * hand)
                : Math.min(recipe.OvershootShare * runMm, rng.Range(0.2, 1.0) * recipe.OvershootMm * hand);
            line = Ids__InkPen__Ends(line, end(firstRun), end(lastRun));
            if (rng.Chance(recipe.FlickChance)) line = Ids__InkPen__Flick(line, rng, hand, recipe.FlickShare * lastRun);
        }
        const landed = rng.Chance(recipe.DwellChance);
        const res    = Ids__InkLooksKit__Resample(line, Ids__InkLooksKit__Clamp(widthMm * recipe.SpacingShare, recipe.SpacingMm[0], recipe.SpacingMm[1]));
        const L      = res.Length;
        const n      = res.X.length;
        if (n < 2) return [];

        // Each run its own bow (a drift that is never a sine), as each edge is its own stroke in PainterlyNPR
        const runs = Ids__InkPen__Runs(res, windowMm, recipe.CornerDeg);
        const bows = runs.map(([a, b]) => ({ A : a, B : b, Sign : rng.Chance(0.5) ? 1 : -1, Amp : recipe.DriftMm * hand * Math.min(1, (b - a) / (40 * hand)) }));

        // A controlled break in the middle of the longest run
        let segments  = [[0, L]];
        const longest = runs.reduce((best, run) => (run[1] - run[0] > best[1] - best[0] ? run : best), runs[0]);
        if (longest[1] - longest[0] > recipe.BreakMinMm * hand && rng.Chance(recipe.BreakChance)) {
            const at = longest[0] + rng.Range(0.3, 0.7) * (longest[1] - longest[0]), gap = rng.Range(0.5, 1.6) * hand;
            segments = [[0, at - gap / 2], [at + gap / 2, L]];
        }

        // Searching lines: each a second, lighter try at part of one run, drifting in and out beside it
        const passes = [{ Offset : 0, Seed : spec.Seed, Alpha : 1, Width : 1, From : 0, To : L, Dwell : landed }];
        const tries  = runs.filter(([a, b]) => b - a > recipe.OverdrawMinMm * hand);
        if (tries.length) {
            const expect = Math.min(3, recipe.OverdrawChance);
            const count  = Math.floor(expect) + (rng.Next() < expect - Math.floor(expect) ? 1 : 0);
            const total  = tries.reduce((sum, [a, b]) => sum + (b - a), 0);
            for (let j = 0; j < count; j++) {
                let pick = rng.Next() * total, run = tries[0];
                for (const candidate of tries) { pick -= candidate[1] - candidate[0]; if (pick <= 0) { run = candidate; break; } }   // <-- A longer run is likelier to be gone over
                const span = run[1] - run[0];
                passes.push({ Offset : (rng.Chance(0.5) ? 1 : -1) * rng.Range(0.12, 0.42) * (1 + 0.45 * j) * hand, Seed : (spec.Seed ^ (0x5BD1E995 + Math.imul(j + 1, 0x9E3779B9))) >>> 0,
                              Alpha : 0.6 / (1 + 0.35 * j), Width : 0.85, From : run[0] + rng.Range(0, 0.3) * span, To : run[1] - rng.Range(0, 0.3) * span, Dwell : false });
            }
        }

        // The path's normals, for the bow and the wobble
        const NX = new Float64Array(n), NY = new Float64Array(n);
        for (let i = 0; i < n; i++) {
            const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
            const tx = res.X[i1] - res.X[i0], ty = res.Y[i1] - res.Y[i0], len = Math.hypot(tx, ty) || 1;
            NX[i] = -ty / len; NY[i] = tx / len;
        }

        const taperIn  = recipe.TaperInMm * hand;
        const taperOut = recipe.TaperOutMm * hand;
        const grow     = recipe.DwellGrow * Ids__InkLooksKit__Clamp(0.7 / widthMm, 0.3, 1.2);
        const floor    = spec.PressureFloor;
        const out      = [];
        passes.forEach((pass) => {
            const prng   = Ids__InkLooksKit__Rng(pass.Seed);
            const lambda = prng.Range(5, 11) * hand;
            const seedA = prng.IntRange(1, 1e6), seedB = prng.IntRange(1, 1e6), seedC = prng.IntRange(1, 1e6), seedD = prng.IntRange(1, 1e6);
            const pieces = pass.Offset === 0 ? segments : [[pass.From, pass.To]];   // <-- The break is the main line's; a searching line is one stretch
            let d = '';
            pieces.forEach(([fromRaw, toRaw]) => {
                const s0 = Math.max(fromRaw, pass.From), s1 = Math.min(toRaw, pass.To);
                if (s1 - s0 < 0.3 * hand) return;
                const dwell = pass.Dwell && s0 === 0;
                const X = [], Y = [], H = [];
                let r = 0;
                for (let i = 0; i < n; i++) {
                    const S = res.S[i];
                    if (S < s0 || S > s1) continue;
                    while (r < bows.length - 1 && S > bows[r].B) r++;
                    const bow   = bows[r];
                    const u     = bow.B > bow.A ? Ids__InkLooksKit__Clamp((S - bow.A) / (bow.B - bow.A), 0, 1) : 0;
                    const side  = pass.Offset === 0 ? 0 : pass.Offset * (0.55 + 0.45 * (Ids__InkLooksKit__Noise1(S / lambda + 7.7, seedD) * 2 - 1));
                    const off   = recipe.WobbleMm * hand * (Ids__InkLooksKit__Noise1(S / lambda, seedA) - 0.5) * 2
                                + bow.Amp * bow.Sign * 4 * u * (1 - u)
                                + recipe.TremorMm * hand * (Ids__InkLooksKit__Noise1(S / (0.7 * hand), seedB) - 0.5) * 2
                                + side;
                    const from  = S - s0;
                    const blob  = dwell ? Math.exp(-Math.pow((from - 0.1 * hand) / (0.16 * hand), 2)) : 0;   // <-- The ink the pen left while it rested
                    const tin   = dwell ? 1 : Ids__InkLooksKit__SmoothStep(0, Math.max(taperIn, 0.01), from);
                    const tout  = Ids__InkLooksKit__SmoothStep(0, Math.max(taperOut, 0.01), s1 - S);
                    const shape = (0.4 + 0.6 * tin) * (0.25 + 0.75 * tout);
                    const press = shape * (1 - recipe.PressureVar * Ids__InkLooksKit__Noise1(S / (6 * hand) + 3.1, seedC));
                    const pen   = pressed ? Ids__InkLooksKit__Clamp(res.P[i] * 2, floor, 2) : 1;
                    X.push(res.X[i] + NX[i] * off);
                    Y.push(res.Y[i] + NY[i] * off);
                    H.push(0.5 * widthMm * pass.Width * (0.5 + 0.5 * press) * (1 + grow * blob) * pen);
                }
                if (X.length >= 2) d += Ids__InkLooksKit__RibbonData(X, Y, H);
            });
            if (d) out.push({ D : d, Fill : spec.Colour, Stroke : 'none', Opacity : pass.Alpha });
        });
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Pen's Types
    // ------------------------------------------------------------
    export {
        Ids__InkPen__Digital,
        Ids__InkPen__Technical,
        Ids__InkPen__Sketchy,
        Ids__InkPen__Hand,
        Ids__InkPen__Corners
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
