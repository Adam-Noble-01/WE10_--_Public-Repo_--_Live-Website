// =============================================================================
// IDEASPACE - FREEHAND AND HIGHLIGHTER - STROKE LOOKS
// =============================================================================
//
// FILE       : Ids__Freehand__Looks__.js
// NAMESPACE  : Ids__InkLooks
// MODULE     : InkLooks
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : How a stored stroke is drawn: the recipes, the highlighter's
//              chisel band with frayed ends, the pen's type chosen, and the
//              paths put into an SVG group
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - ONE LOOK, EVERYWHERE: the board (Ids__Freehand__Items__.js), the client's
//   IdeaVision view (79__Viewer__ClientPresentation) and the tool panel's
//   preview (Ids__Freehand__Panel__.js) all draw a stroke through
//   Ids__InkLooks__Paths, so it looks the same on Adam's board, in a region's
//   PNG and on the client's screen.
// - THE GEOMETRY IS NEVER CHANGED: the stored points are the hand's. A look is
//   drawn from them every time, the way PainterlyNPR's line styles read the
//   model's edges and never move them. The eraser and the selection work on
//   the true line.
// - Ids__InkLooks__Paths returns [{ D, Fill, Stroke, StrokeWidthMm, LineCap,
//   LineJoin, MiterLimit, Opacity }] in the item's own millimetres.
//   Ids__InkLooks__Draw turns them into <path> children of a group.
// - THE HIGHLIGHTER. Adam, 25-Nov-2026: "Improve the Highlighjter pen stroke
//   making it squarer and more realistic ... currently the pen stroke is
//   rounded and looks bad". A chisel nib's band, as his Typora highlighter is
//   (the 'mark' rule in noble-markdown-style.css lays svgbox's pen-brushes
//   brush-9 under the text): long edges straight, ends flat and nearly
//   square to the stroke, frayed into dry bristles of uneven length with thin
//   slivers between them, corners mitred. The body is one stroked path with
//   flat caps; each end is a filled comb of bristles over its last stretch.
//   The item's group carries the opacity and the multiply, so the comb and the
//   body never double where they overlap.
// - THE PEN'S TYPES are in Ids__Freehand__LooksPen__.js.
//
// INTEGRATION:
// - Imports only the stroke maths, the kit and the pen's types, none of which
//   reach further, so the client view can load all four
//   (IDS__PRESENT__SHARED_FILES in 06__Server__FlaskApi/Ids__Api__Present__.py).
// - No document state: Ids__InkLooks__Draw only creates and sets the paths of
//   the group it is given.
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

    // MODULE IMPORTS | The Stroke Maths, the Kit and the Pen's Types (All Pure)
    // ------------------------------------------------------------
    import { Ids__InkStroke__ToPoints } from './Ids__Freehand__Stroke__.js';
    import { Ids__InkLooksKit__Between, Ids__InkLooksKit__Centripetal, Ids__InkLooksKit__Clamp, Ids__InkLooksKit__Clean, Ids__InkLooksKit__EndFrame, Ids__InkLooksKit__Fmt, Ids__InkLooksKit__Length, Ids__InkLooksKit__Noise1, Ids__InkLooksKit__PolylineData, Ids__InkLooksKit__Rng, Ids__InkLooksKit__Seed } from './Ids__Freehand__LooksKit__.js';
    import { Ids__InkPen__Digital, Ids__InkPen__Technical, Ids__InkPen__Sketchy } from './Ids__Freehand__LooksPen__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants: The Recipes
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Pen Types, and Where the Look's Numbers Live
    // ------------------------------------------------------------
    // The recipes live here, not in a config file, because the client view
    // loads no JSON: one home for the numbers every drawer uses. The pen
    // types' names and order for the panel are in Ids__Freehand__Config__.json.
    // ------------------------------------------------------------
    const Ids__InkLooks__SVG_NS    = 'http://www.w3.org/2000/svg';
    const Ids__InkLooks__PEN_TYPES = Object.freeze(['Digital', 'Technical', 'Sketchy']);
    const Ids__InkLooks__RECIPES   = Object.freeze({
        Highlight : Object.freeze({
            RetractShare   : 0.16,                                            // <-- The flat body stops this share of the width short of each end; the bristles do the rest
            OverlapShare   : 0.12,                                            // <-- Each comb reaches this far back into the body, so no seam shows
            LaneMm         : 0.4,                                             // <-- One bristle every 0.4 mm across the band
            LanesMin       : 8,
            LanesMax       : 24,
            JitterShare    : 0.05,                                            // <-- How far each bristle's end wanders, as a share of the width
            ClusterShare   : 0.6,                                             // <-- Of that wander, the share shared with its neighbours (bristles clump as a real nib's do)
            StreakChance   : 0.15,                                            // <-- A long dry streak
            StreakShare    : [0.08, 0.24],
            NotchChance    : 0.1,                                             // <-- A bristle that ran dry early
            NotchShare     : [0.04, 0.12],
            PartShare      : [0.005, 0.03],                                   // <-- How far back two bristles part, mostly: the end still reads square
            SliverChance   : 0.3,                                             // <-- Now and then they part deeply ...
            SliverShare    : [0.06, 0.16],                                    // <-- ... a thin dry sliver of paper between them
            SlantDeg       : [2, 9],                                          // <-- The chisel's end, cut a little off square
            CornerShare    : 0.05,                                            // <-- A worn nib: the outer bristles a touch shorter
            StepShare      : 0.125,                                           // <-- The centreline sampled every eighth of the width
            StepMinMm      : 0.25,
            DabShare       : 0.7,                                             // <-- A click is a dab this share of the width long
            MiterLimit     : 2.2                                              // <-- A turn sharper than about 54 degrees is bevelled, never a spike
        }),
        Technical : Object.freeze({
            CornerDeg      : 48,                                              // <-- A turn sharper than this over the window is a corner, kept sharp
            CornerWindow   : [1.5, 5],                                        // <-- The window: four pen widths, held between these millimetres
            StraightMm     : 0.6,                                             // <-- A run within this of its chord is drawn dead straight ...
            StraightShare  : 0.025                                            // <-- ... or within this share of its length, whichever is larger
        }),
        Sketchy : Object.freeze({
            Looseness        : 0.8,                                           // <-- Where on PainterlyNPR's Drawing Discipline the numbers below were taken
            BoardHand        : 2.4,                                           // <-- Every length below is multiplied by this and by the weight (Ids__InkPen__Hand)
            WobbleMm         : 0.2,
            DriftMm          : 0.53,
            TremorMm         : 0.025,
            OvershootMm      : 2.46,
            OvershootMinMm   : 3,                                             // <-- No overshoot on a shorter line: a short tick crossed its neighbours (PainterlyNPR rule 11)
            OvershootShare   : 0.1,                                           // <-- Past an end (or short of it) by at most this share of the run there: 6 mm ran a small box's corners into its middle
            FlickShare       : 0.06,                                          // <-- The flick's length, at most this share of the last run
            UndershootChance : 0.13,
            PressureVar      : 0.39,
            BreakChance      : 0.22,
            BreakMinMm       : 9,
            OverdrawChance   : 0.31,                                          // <-- An expected count of searching lines, up to three
            OverdrawMinMm    : 5,
            TaperInMm        : 0.86,
            TaperOutMm       : 1.73,
            DwellChance      : 0.2,
            DwellGrow        : 0.8,                                           // <-- The landing dot's extra width at Medium; less on heavier pens, or Heavy wore a pin head
            FlickChance      : 0.27,
            SpacingShare     : 0.5,                                           // <-- Resampled every half pen width ...
            SpacingMm        : [0.25, 0.8],                                   // <-- ... held between these
            CornerDeg        : 50,                                            // <-- A turn sharper than this is a corner: a box in one stroke is four edges
            CornerWindowHand : 1.2,                                           // <-- The turn read over this many hands ...
            CornerWindow     : [1.5, 6]                                       // <-- ... held between these millimetres
        })
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Highlighter: a Chisel Band With Frayed Ends
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One End's Comb of Bristles, as a Filled Outline
    // ------------------------------------------------------------
    // Drawn in the end's own frame: u outward along the stroke from the true
    // end, v across it. The comb's root sits back inside the body. Each lane
    // is one bristle ending in a point; where two bristles part, the outline
    // runs back between them: mostly a little, so the end reads square, now
    // and then deeply, a dry sliver. A few bristles run on as streaks.
    // ------------------------------------------------------------
    function Ids__InkLooks__FrayData(frame, widthMm, retractMm, rng, recipe) {
        const f      = Ids__InkLooksKit__Fmt;
        const half   = widthMm / 2;
        const lanes  = Ids__InkLooksKit__Clamp(Math.round(widthMm / recipe.LaneMm), recipe.LanesMin, recipe.LanesMax);
        const lane   = widthMm / lanes;
        const slant  = Math.tan(rng.Range(recipe.SlantDeg[0], recipe.SlantDeg[1]) * Math.PI / 180) * (rng.Chance(0.5) ? 1 : -1);
        const root   = -retractMm - widthMm * recipe.OverlapShare;
        const floor  = root + widthMm * 0.08;
        const clump  = rng.IntRange(1, 1e6);
        const point  = (u, v) => `${f(frame.x + u * frame.tx - v * frame.ty)} ${f(frame.y + u * frame.ty + v * frame.tx)}`;

        const tips = [];
        for (let k = 0; k < lanes; k++) {
            const v      = -half + (k + 0.5) * lane;
            const shared = (Ids__InkLooksKit__Noise1(k * 0.45, clump) * 2 - 1) * recipe.ClusterShare;   // <-- Bristles clump, as a real nib's do
            const own    = rng.Spread(1 - recipe.ClusterShare);
            let u        = slant * v + (shared + own) * recipe.JitterShare * widthMm;
            if (rng.Chance(recipe.StreakChance)) u += rng.Range(recipe.StreakShare[0], recipe.StreakShare[1]) * widthMm;
            else if (rng.Chance(recipe.NotchChance)) u -= rng.Range(recipe.NotchShare[0], recipe.NotchShare[1]) * widthMm;
            if (k === 0 || k === lanes - 1) u -= recipe.CornerShare * widthMm;
            tips.push(Math.max(floor + lane, u));                             // <-- A bristle never ends behind its own root
        }
        const parting = (k) => {                                             // <-- Where bristle k and k + 1 part: mostly shallow, sometimes a deep dry sliver
            const depth = rng.Chance(recipe.SliverChance) ? recipe.SliverShare : recipe.PartShare;
            return Math.max(floor, Math.min(tips[k], tips[k + 1]) - rng.Range(depth[0], depth[1]) * widthMm);
        };

        const edge = lane * 0.9;                                             // <-- The outer bristles run to their point from the band's own edge
        let d = `M${point(root, -half)}L${point(Math.max(floor, tips[0] - edge), -half)}`;
        for (let k = 0; k < lanes; k++) {
            const mid = -half + (k + 0.5) * lane + rng.Spread(lane * 0.2);
            d += `L${point(tips[k], mid)}`;
            if (k < lanes - 1) d += `L${point(parting(k), -half + (k + 1) * lane)}`;
        }
        d += `L${point(Math.max(floor, tips[lanes - 1] - edge), half)}L${point(root, half)}Z`;
        return d;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Highlighter's Paths
    // ------------------------------------------------------------
    function Ids__InkLooks__Highlight(spec, recipe) {
        const widthMm = spec.WidthMm;
        const rng     = Ids__InkLooksKit__Rng(spec.Seed);
        let points    = Ids__InkLooksKit__Clean(Ids__InkStroke__ToPoints(spec.PointsMm, []));
        if (!points.length) return [];

        let total = points.length > 1 ? Ids__InkLooksKit__Length(points) : 0;
        const dab = widthMm * recipe.DabShare;
        if (total < dab * 0.5) {                                             // <-- A click or a tiny stroke: one dab of the chisel
            const first = points[0], last = points[points.length - 1];
            const cx = (first.x + last.x) / 2, cy = (first.y + last.y) / 2;
            const along = Math.hypot(last.x - first.x, last.y - first.y);
            const dx = along > 1e-6 ? (last.x - first.x) / along : 1, dy = along > 1e-6 ? (last.y - first.y) / along : 0;
            points = [{ x : cx - dx * dab / 2, y : cy - dy * dab / 2, p : 0.5 }, { x : cx + dx * dab / 2, y : cy + dy * dab / 2, p : 0.5 }];
        }
        const step    = Math.max(recipe.StepMinMm, widthMm * recipe.StepShare);
        const line    = points.length >= 3 ? Ids__InkLooksKit__Clean(Ids__InkLooksKit__Centripetal(points, step)) : points;
        total         = Ids__InkLooksKit__Length(line);
        const retract = Math.min(widthMm * recipe.RetractShare, Math.max(0, (total - widthMm * 0.2) / 2));
        const body    = retract > 0 ? Ids__InkLooksKit__Between(line, retract, total - retract) : line;

        const paths = [];
        if (body.length >= 2 && Ids__InkLooksKit__Length(body) > 1e-3) {
            paths.push({ D : Ids__InkLooksKit__PolylineData(body), Fill : 'none', Stroke : spec.Colour, StrokeWidthMm : widthMm,
                         LineCap : 'butt', LineJoin : 'miter', MiterLimit : recipe.MiterLimit });
        }
        const reach = Math.max(widthMm * 0.6, retract * 2);
        [true, false].forEach((atStart) => {
            paths.push({ D : Ids__InkLooks__FrayData(Ids__InkLooksKit__EndFrame(line, atStart, reach), widthMm, retract, rng, recipe), Fill : spec.Colour, Stroke : 'none' });
        });
        return paths;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Paths and Drawing
// -----------------------------------------------------------------------------

    // FUNCTION | A Pen Type Read Safely: Digital Unless It Is One of the Three
    // ------------------------------------------------------------
    function Ids__InkLooks__PenType(value) {
        return Ids__InkLooks__PEN_TYPES.includes(value) ? value : 'Digital';
    }
    // ------------------------------------------------------------


    // FUNCTION | Every Path a Stroke Is Drawn With
    // ------------------------------------------------------------
    // spec: { Kind 'Ink' | 'Highlight', PointsMm (flat, local mm), Pressures,
    //         WidthMm, Colour, PenType, PressureFloor, CurveStepMm, Seed }.
    // A look that fails falls back to Digital: a stroke is never lost.
    // ------------------------------------------------------------
    function Ids__InkLooks__Paths(spec) {
        const kind  = spec && spec.Kind === 'Highlight' ? 'Highlight' : 'Ink';
        const flat  = spec && Array.isArray(spec.PointsMm) ? spec.PointsMm : [];
        if (flat.length < 2) return [];
        const clean = {
            Kind          : kind,
            PointsMm      : flat,
            Pressures     : Array.isArray(spec.Pressures) ? spec.Pressures : [],
            WidthMm       : Number(spec.WidthMm) > 0 ? Number(spec.WidthMm) : (kind === 'Highlight' ? 6 : 0.7),
            Colour        : spec.Colour || (kind === 'Highlight' ? '#ffee00' : '#172b3a'),
            PenType       : Ids__InkLooks__PenType(spec.PenType),
            PressureFloor : Number(spec.PressureFloor) > 0 ? Number(spec.PressureFloor) : 0.15,
            CurveStepMm   : Number(spec.CurveStepMm) > 0 ? Number(spec.CurveStepMm) : 0.5,
            Seed          : Number.isInteger(spec.Seed) ? spec.Seed >>> 0 : Ids__InkLooksKit__Seed(flat)
        };
        try {
            if (kind === 'Highlight') return Ids__InkLooks__Highlight(clean, Ids__InkLooks__RECIPES.Highlight);
            if (clean.PenType === 'Technical') return Ids__InkPen__Technical(clean, Ids__InkLooks__RECIPES.Technical);
            if (clean.PenType === 'Sketchy') return Ids__InkPen__Sketchy(clean, Ids__InkLooks__RECIPES.Sketchy);
        } catch (error) {
            console.warn(`[IdeaSpace InkLooks] The ${kind === 'Highlight' ? 'highlighter' : clean.PenType} look failed; drawn as Digital:`, error);
        }
        return Ids__InkPen__Digital(clean);
    }
    // ------------------------------------------------------------


    // FUNCTION | Make a Group's <path> Children Match the Paths
    // ------------------------------------------------------------
    // Reuses the paths already there, adds or removes the rest.
    // ------------------------------------------------------------
    function Ids__InkLooks__Draw(group, paths) {
        const doc   = group.ownerDocument || document;
        const kept  = Array.from(group.childNodes).filter((node) => node.nodeType === 1);
        paths.forEach((spec, index) => {
            let path = kept[index];
            if (!path || String(path.tagName).toLowerCase() !== 'path') {
                path = doc.createElementNS(Ids__InkLooks__SVG_NS, 'path');
                group.insertBefore(path, kept[index] || null);
                kept.splice(index, 0, path);
            }
            path.setAttribute('d', spec.D);
            path.setAttribute('fill', spec.Fill || 'none');
            if (spec.Stroke && spec.Stroke !== 'none') {
                path.setAttribute('stroke', spec.Stroke);
                path.setAttribute('stroke-width', String(spec.StrokeWidthMm));
                path.setAttribute('stroke-linecap', spec.LineCap || 'round');
                path.setAttribute('stroke-linejoin', spec.LineJoin || 'round');
                if (spec.MiterLimit) path.setAttribute('stroke-miterlimit', String(spec.MiterLimit));
                else path.removeAttribute('stroke-miterlimit');
            } else {
                path.setAttribute('stroke', 'none');
                ['stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit'].forEach((name) => path.removeAttribute(name));
            }
            if (typeof spec.Opacity === 'number' && spec.Opacity < 1) path.setAttribute('opacity', String(Number(spec.Opacity.toFixed(3))));
            else path.removeAttribute('opacity');
        });
        kept.slice(paths.length).forEach((node) => node.remove());
    }
    // ------------------------------------------------------------


    // FUNCTION | A Sample Stroke for a Preview: One Gentle Wave Across a Box
    // ------------------------------------------------------------
    // widthMm, heightMm: the box; marginMm: kept clear at each side;
    // amplitudeMm: the wave's height. Returns flat points, in the box's mm.
    // ------------------------------------------------------------
    function Ids__InkLooks__SampleWave(widthMm, heightMm, marginMm, amplitudeMm) {
        const flat  = [];
        const steps = 12;
        for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const x = marginMm + u * Math.max(0.1, widthMm - 2 * marginMm);
            const y = heightMm / 2 - amplitudeMm * Math.sin(u * Math.PI * 2);
            flat.push(Number(x.toFixed(2)), Number(y.toFixed(2)));
        }
        return flat;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Looks
    // ------------------------------------------------------------
    export {
        Ids__InkLooks__PEN_TYPES,
        Ids__InkLooks__RECIPES,
        Ids__InkLooks__PenType,
        Ids__InkLooks__Paths,
        Ids__InkLooks__Draw,
        Ids__InkLooks__SampleWave
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
