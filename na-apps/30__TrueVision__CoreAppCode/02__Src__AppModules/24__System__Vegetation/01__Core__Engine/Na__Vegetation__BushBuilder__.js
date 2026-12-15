// =============================================================================
// TRUEVISION3D - VEGETATION - BUSH BUILDER
// =============================================================================
//
// FILE       : Na__Vegetation__BushBuilder__.js
// NAMESPACE  : Na__VegBuild
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Turn one asset's rules, one seed and one size into a bush: a set of
//              3D balls and strap leaves in world metres, ready for the contour
//              drawer to outline from any camera
// CREATED    : 04-Nov-2026
//
// DESCRIPTION:
// - RULES FIRST, THEN RANDOMNESS (Adam, 04-Nov-2026: "there should be rules for
//   shape etc but then radnomisation to create convincing vegetation effect thats
//   not repetative"). The recipe fixes the habit of the plant; the seed only picks
//   within its ranges.
// - THREE SCALES OF BALL, because one scale reads as a sheep or a cloud:
//     MASSES  the big shape: which humps the outline has, and where it dips.
//     CLUMPS  scattered over the masses: these are the scallops of the outline.
//     NUBS    small balls on the clumps: the irregular little bumps between them.
// - EVERY CLUMP IS DRAWN BY DART THROWING, largest first, so big billows get first
//   choice of the surface and small ones fill the gaps. That gives the uneven
//   rhythm of a hand drawn edge, where an even scatter would give a beaded one.
// - THE PROXY IS THE RULE. Once built, the balls are pulled in to fit the size the
//   plop asked for, so what an artist places as a proxy is what gets drawn.
// - A BALL'S OUTLINE IS NOT A CIRCLE. Each carries a table of radius against the
//   angle round it on the page. A mass's table is a chain of arcs of random length
//   meeting at sharp inward cusps, which is how AutoCAD draws a revision cloud: it
//   means no part of the outline can ever be a long plain curve, from any view. A
//   clump's chain is shallow, so it reads as a cluster of leaves and not a marble.
// - RANDOM NUMBERS PER LOBE ARE KEPT, NOT SPENT. Sixteen numbers per lobe are
//   stored, and the Line Rules sliders compare against them at draw time, so a
//   slider never reshuffles the bush.
//
// - GENERATORS ARE NEVER EDITED (plan, D15). A saved seed must draw the same bush for
//   ever, so what follows is BallCluster version 1, and a new look is a new function
//   beside it, listed in the app's config. THE ORDER OF THE RANDOM DRAWS IS PART OF
//   THAT PROMISE: one rng call added, removed or moved changes every plant it has ever
//   made, with no error anywhere.
// - A PLANT'S SCALE IS THE WHOLE PLANT (Adam, 04-Nov-2026: "I would set a scale of 0.5").
//   Every ball, radius, blade and hook is multiplied after the build, so no random number
//   moves: the same bush, smaller, and a slider never reshuffles it. Its size (sizeMm) is
//   the other control: it fits the bush to a space, and its clumps keep their own size.
// - CLIPPED FORMS (Adam: "a more managed hedge-looking plant"). The same balls and the same
//   line language, on a different habit: a generator of its own, so BallCluster is left
//   alone. Small even clumps sit on the faces of a form, a box, a ball, a cone or a ball on
//   a stem, so the outline is that form with a fine scalloped edge. A clump knows which
//   way its face looks, and the drawer leaves out those facing away (Contour's facing), or
//   a shell of hundreds would cost hundreds. Inside, larger balls lie close behind the faces:
//   any ball at all behind an outline makes it an inner line, so they stop the gaps in the
//   shell from drawing as holes. Being clumps to the drawer, they cost a clump's table.
// - A BOX HAS A SOLID CORE. Fill is a disc for each ball, and there are always gaps between the
//   discs of a flat shell, where a line far behind the hedge would show through. So a box also
//   carries bush.core, twelve triangles of fill just behind its faces, that the drawer writes
//   as they are. It stops short of a lapped end, so it never covers what the next run's lap needs.
// - A LONG HEDGE HAS NO JOINTS. A plop's ends say what a run meets, behind and ahead along its
//   path (Lap, Corner or End). A lapped end has no end face, and over its last Form__LapMm its
//   clumps sink further and further into the body. The path laps the next run by twice that, so
//   wherever one has started to sink the other is full out: each one's end lies behind the
//   other's fill, and the depth test takes it out from any side. A ramp, because a clump left
//   at full depth at the very end would lie in the other's plane and show. At a corner the end
//   face is the other run's long face, so it is left off too.
// - A FLAT FACE IS MARKED, NOT OUTLINED. In a flat shell every ball's outline lies under its
//   neighbours, so no inner arc could ever show. So a share of the clumps carry a mark, an arc
//   drawn inside the outline on the ball's own near surface (bush.marks: how far in), and every
//   clump along a box's edge does, so the top of a hedge reads as a top.
// - FOUR MORE HABITS (v1.2.0, Adam's reference photos of a border, 17-Nov-2026), each a
//   generator of its own beside BallCluster, which is left alone:
//     FloweringMound  a leafy mound carrying flower heads (a hydrangea): Asset__Heads.
//     SpikedClump     a cushion of foliage, flower spikes on stems above it (lavender): Asset__Spikes.
//     GrassFountain   blades only, arching out of a tight crown (a grass): Asset__Fountain.
//     MultiStem       clear stems from one foot into an open canopy (an amelanchier): Asset__Stems.
// - SINGLE-TRUNK FRUIT AND ORNAMENTAL TREES (v1.3.0, 14-Dec-2026):
//     CanopyTree      a tapering trunk with root flare, primary scaffold boughs and forked
//                     secondary branches carrying a lobed crown (Spreading, Pyramidal or Goblet,
//                     Masses__Layout Crown), with optional hanging fruit (Asset__Fruit: Apple,
//                     Pear or Plum polar contours, inked, culled early by lodR). Asset__Tree says
//                     how. Every generator before it is untouched, proven by the engine hash.
// - ESTATE LANDSCAPE TREES AND CONIFERS (v1.4.0, 15-Dec-2026):
//     LandscapeTree   deciduous garden-to-estate trees across Young, Semi-Mature and Mature ages:
//                     Silver Birch (Birch: slender white trunk with lenticel marks, steeply ascending
//                     boughs, airy feathery tiered crown with weeping outer curtains), English Oak
//                     (Oak: monumental buttressed trunk, gnarled elbow-bent scaffold boughs, broad
//                     multi-lobed billowing crown), and European Ash (Ash: tall lofty high-domed airy
//                     crown on steeply ascending lyre-arched cathedral limbs). Reads Asset__Tree.
//     ConiferTree     evergreen conifers across Young, Semi-Mature and Mature ages: Scots Pine
//                     (Pine: soaring clear rugged trunk carrying asymmetric horizontal needle pads on
//                     visible spreading boughs) and Norway Spruce (Spruce: finely layered drooping-to-
//                     upturned bough whorls tapering smoothly to a crisp pointed leader spire).
//                     Reads Asset__Conifer. Every generator before v1.4.0 is untouched, proven by hash.
// - WALL-CLINGING CLIMBERS (v1.5.0, 15-Dec-2026):
//     WallVine        climbing vines built against a vertical facade plane (+Z outward, +Y straight
//                     up): English Ivy (Ivy: tight evergreen masonry mantle with trailing edge
//                     tendrils), Wisteria (Wisteria: gnarled twining stems, lush foliage and
//                     pendulous downward-hanging inked raceme tassels), and Climbing Rose (Rose:
//                     arching canes with scattered inked multi-petal rosette blooms). Reads
//                     Asset__WallVine. Every generator before v1.5.0 is untouched, proven by hash.
// - WHAT A BALL MAY CARRY FOR THEM (v1.2.0). polar: its own chain of arcs, so a flower head's
//   edge is fine florets where a leaf clump's is scallops. noCusps: no hooks from its cusps. ink:
//   its outline is drawn whole inside the plant, at the inner weight, where an ordinary clump's
//   inner lines are thinned to a few arcs: a flower head shows its round against the leaves, a
//   lavender spike shows in front of its cushion. lodR: the radius an inked ball's screen size is
//   judged by, so a spike's whorls leave the drawing together. All four are read by Assemble only
//   when present, so BallCluster's and ClippedForm's plants are unchanged, by the engine hash.
// - STEMS MOVE WITH WHAT THEY CARRY. Assemble fits ball centres to the plop's size and leaves
//   blades as they are, right for a tuft at the foot. A stem ending in a spike or a mass is fitted
//   by the same sums first (FitAhead), so it still meets it in a stretched or narrowed plant.
// - bush.bladesUnder says a flat picture with no depth test (a card) must paint the blades first
//   and the balls' fill over them: stems and a grass's blades grow from inside the plant.
//
// FRAMES:
// - Everything here is three.js world: metres, +Y up. Recipes and plops are integer
//   mm, Y-up, converted once on the way in, as every ValeVision saved value is.
//
// INTEGRATION:
// - A recipe is one asset of 53__Vegetation__AssetLibrary, or a project's pinned copy.
// - Its product is read by Na__Vegetation__Contour__.js. Imports nothing from
//   three.js, so the whole build can move to a worker.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.6.0 (ValeVision3D v2.99.53, TrueVision3D v2.190.41)
// - CottagePerennial version 1 (Asset__Perennial): Delphinium (stately tapering floral spires
//   over lobed basal foliage), Coneflower (slender arching stalks carrying starry ray-petal
//   Echinacea daisies with domed central cones), and Cottage Peony (lush leafy mound crowned
//   with ruffled cup blooms and tight round buds), plus FillBloomPolar and optional bush.eyes /
//   bush.eyeStyle. All earlier assets remain bit-for-bit unchanged by engine hash.
//
// 15-Dec-2026 - Version 1.5.0 (ValeVision3D v2.99.51)
// - WallVine version 1 (Asset__WallVine, Masses__Layout WallMat): English Ivy (Ivy), Wisteria
//   (Wisteria with pendulous inked flower racemes) and Climbing Rose (Rose with arching canes and
//   inked rosette blooms). Assemble adds optional wallMount basis transform (plop.wallNormal) and
//   groundY override only when parts.wallMount is set: all 33 earlier assets remain bit-for-bit
//   unchanged by engine hash.
//
// 15-Dec-2026 - Version 1.4.1 (ValeVision3D v2.99.50, TrueVision3D v2.190.37)
// - Refined ConiferTree BuildSpruce (continuous whorl taper into a crisp needle spire with zero
//   apex pinch, 3-cluster feathered lower/mid bough arms, clear trunk foot above ground) and
//   added European Ash habit (Tree__CrownShape: 'Ash' in LandscapeTree: lofty airy domed crown
//   with pinnate feathery texture on steeply ascending lyre-arched limbs). All 18 earlier assets,
//   Silver Birch, Oak and Pine remain bit-for-bit unchanged by engine hash.
//
// 15-Dec-2026 - Version 1.4.0 (ValeVision3D v2.99.47, TrueVision3D v2.190.32)
// - LandscapeTree version 1 (Silver Birch, English Oak) and ConiferTree version 1 (Scots Pine,
//   Norway Spruce) across Young, Semi-Mature and Mature ages, plus FillOrientedPolar for
//   horizon-aligned flattened conifer pads, drooping spruce sprays, spire tips and weeping birch
//   drapes. Assemble preserves optional polar/noCusps on masses and barkStyle/barkSeed on woody
//   limbs only when present: all 18 earlier assets remain bit-for-bit unchanged by engine hash.
//
// 14-Dec-2026 - Version 1.3.1 (ValeVision3D v2.99.40, TrueVision3D v2.190.26)
// - GrassFountain marks its blades fine: true (preserved by Assemble) so ornamental grass
//   draws on the lighter fine line style without altering RNG draws or any other generator.
//
// 14-Dec-2026 - Version 1.3.0 (ValeVision3D v2.99.39, TrueVision3D v2.190.24)
// - CanopyTree version 1 (Asset__Tree, optional Asset__Fruit, Masses__Layout Crown): single-trunk
//   small-to-medium trees with Spreading (apple), Pyramidal (pear) and Goblet (plum) crowns,
//   tapering trunk and scaffold boughs fitted with the canopy, underside foliage wrap, and
//   botanical Apple, Pear and Plum polar contours (FillFruitPolar). Assemble preserves blade wEnd,
//   flare, flareH and bark only when present: the engine hash of all 15 earlier assets is unchanged.
//
// 09-Dec-2026 - Version 1.2.1 (ValeVision3D v2.99.28)
// - A GROUNDED FOOT (Adam, 09-Dec-2026, of the Upright Shrub: "edit this one but so it touches
//   the ground See it awkwardly hovers?"). MassesUpright's lowest mass sits about a quarter of
//   the way up, so the bush stood in the air. A recipe with Masses__FootSinkMm now has its
//   balls stretched down after the fit (FootOf, FootY): the lowest ball's bottom goes that far
//   below the ground, which the drawer clips, the top stays put, and no random number is drawn.
//   Read only when present: every other asset, and a project's pinned copy made before it, is
//   unchanged.
//
// 17-Nov-2026 - Version 1.2.0 (ValeVision3D v2.99.0, TrueVision3D v2.189.0)
// - FloweringMound, SpikedClump, GrassFountain and MultiStem, version 1 each, and what a ball
//   may carry for them (polar, noCusps, ink, lodR), a head's mark (parts.marked) and
//   bladesUnder: see the header. Assemble reads the new fields only when present: the engine
//   hash of the eleven assets before them is unchanged (39fd60a48826a363a509bfa9158494a0).
//
// 04-Nov-2026 - Version 1.1.0 (ValeVision3D v2.86.0)
// - A plop's scale, and the ClippedForm generator. Assemble is what the two share, moved
//   out of Bush with every draw in the same order: BallCluster's plants are unchanged, by
//   the engine hash.
//
// 04-Nov-2026 - Version 1.0.0 (ValeVision3D v2.83.0)
// - Moved in from the prototype 85__EarlyStage__VegetationLinework, where the look
//   was agreed. Every draw is unchanged. Added BuildPlant, which picks the generator an
//   asset names.
//
// 04-Nov-2026 - Version 0.1.0
// - Initial build for the isolated aesthetic demo.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Seeded Random
    // ------------------------------------------------------------
    import { Na__VegRand__Create } from './Na__Vegetation__Random__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Table Sizes and Tiers
    // ------------------------------------------------------------
    const Na__VegBuild__TAU         = Math.PI * 2;
    const Na__VegBuild__POLAR_MASS  = 720;                                     // <-- Half a degree: a mass's cusps stay sharp in a close up
    const Na__VegBuild__POLAR_CLUMP = 180;
    const Na__VegBuild__POLAR_NUB   = 48;
    const Na__VegBuild__STYLE_N     = 16;                                      // <-- Stored random numbers per lobe (see Contour's U_ indices)
    const Na__VegBuild__CUSP_U_N    = 4;                                       // <-- Stored random numbers per cusp
    const Na__VegBuild__TIER_MASS   = 0;
    const Na__VegBuild__TIER_CLUMP  = 1;
    const Na__VegBuild__TIER_NUB    = 2;
    const Na__VegBuild__MAX_LOBES   = 900;                                     // <-- A very long drift stops here rather than freezing the page
    const Na__VegBuild__U_ARC_ANGLE = 7;                                       // <-- Contour's own number: where round the ball an arc goes
    const Na__VegBuild__ARC_TOP     = 0.5;                                     // <-- Contour reads 0.5 as the top of the ball, and 0 or 1 as well round to a side
    const Na__VegBuild__ARC_SIDE_A  = 0.02;
    const Na__VegBuild__ARC_SIDE_B  = 0.98;
    const Na__VegBuild__MARK_EDGE   = 0.16;                                    // <-- How far in from the outline a mark is, as a share of the radius: an edge's runs along it
    const Na__VegBuild__MARK_FACE   = 0.34;
    const Na__VegBuild__END_REAL    = 'End';                                   // <-- What a clipped run's end may meet: Plop__Ends in the record
    const Na__VegBuild__END_LAP     = 'Lap';
    const Na__VegBuild__END_FACE_NX = 0.7;                                     // <-- A spot whose normal is this much along the run is on an end face
    const Na__VegBuild__LAP_SINK    = 1.6;                                     // <-- How deep the very end of a lap goes, in clump radii
    const Na__VegBuild__LAP_MARKS   = 0.2;                                     // <-- Of the lap's ramp: a clump sunk further than this has no mark
    const Na__VegBuild__CORE_BACK_M = 0.03;                                    // <-- How far behind the deepest clump's outline a box's core lies
    const Na__VegBuild__FORM_FALLBACK = { Form__Shape : 'Ball', Form__Inset : 0.55, Form__Waver : 0.12, Form__EdgeShare : 0, Form__MarkShare : 0.2 };   // <-- An asset with no Asset__Form still draws something
    const Na__VegBuild__CORE_FACES  = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
    const Na__VegBuild__SHELL_TRIES = 14;                                      // <-- A clump gives up after this many spots on a crowded form
    const Na__VegBuild__SHELL_THROWS = 1800;                                   // <-- Clumps tried, of which about two in five land: enough for the longest clipped run
    const Na__VegBuild__GRID_SPAN   = 1024;                                    // <-- Cells a side in the crowding grid's key: far more than a plant has
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Masses: the Big Shape
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Masses of a Rounded Mound (a crown, and shoulders round it)
    // ------------------------------------------------------------
    function Na__VegBuild__MassesMound(rng, a, b, h, rules) {
        const masses = [];
        const count  = rng.int(rules.Masses__CountMin, rules.Masses__CountMax);

        // THE CROWN SITS OFF CENTRE, or every mound has its peak in the middle
        const crownR = Math.min(h, a * 1.6) * rng.range(0.36, 0.44);
        masses.push({
            x : rng.range(-0.30, 0.30) * a,
            y : h - crownR * rng.range(0.98, 1.06),
            z : rng.range(-0.18, 0.18) * b,
            r : crownR
        });

        const start = rng.angle();
        for (let k = 1; k < count; k++) {
            const az     = start + (Na__VegBuild__TAU * (k - 1)) / (count - 1) + rng.range(-0.42, 0.42);
            const spread = rng.range(0.42, 0.72);
            const r      = Math.min(h, a * 1.6) * rng.range(0.26, 0.42);
            masses.push({
                x : Math.cos(az) * a * spread,
                y : r * rng.range(0.72, 1.45),                                 // <-- Shoulders at different heights make the humps and notches
                z : Math.sin(az) * b * spread,
                r
            });
        }
        return masses;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Masses of an Upright Shrub (a loose stack, and side shoots)
    // ------------------------------------------------------------
    function Na__VegBuild__MassesUpright(rng, a, b, h, rules) {
        const masses = [];
        const count  = rng.int(rules.Masses__CountMin, rules.Masses__CountMax);

        for (let k = 0; k < count; k++) {
            const t = (k + 0.5) / count;
            const w = Math.pow(Math.sin(Math.PI * (0.20 + 0.72 * t)), 0.8);    // <-- Fullest a little below the middle, narrowing to the top
            const r = a * rng.range(0.56, 0.78) * w;
            masses.push({
                x : rng.range(-0.34, 0.34) * a,
                y : h * (0.14 + 0.72 * t) + rng.range(-0.05, 0.05) * h,
                z : rng.range(-0.28, 0.28) * b,
                r : Math.max(r, a * 0.26)
            });
        }

        // SIDE SHOOTS | What breaks the outline: without them it is a smooth egg
        const shoots = rng.int(1, 2);
        for (let k = 0; k < shoots; k++) {
            const az = rng.angle();
            masses.push({
                x : Math.cos(az) * a * rng.range(0.55, 0.80),
                y : h * rng.range(0.42, 0.86),
                z : Math.sin(az) * b * rng.range(0.40, 0.70),
                r : a * rng.range(0.20, 0.32)
            });
        }
        return masses;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Masses of a Low Drift (the count follows the length)
    // ------------------------------------------------------------
    function Na__VegBuild__MassesRun(rng, a, b, h, rules) {
        const masses = [];
        const length = a * 2;
        const pitch  = h * rng.range(0.95, 1.25);
        const count  = Math.max(rules.Masses__CountMin, Math.round(length / pitch));

        for (let k = 0; k < count; k++) {
            const t = (k + 0.5) / count;
            const r = h * rng.range(0.42, 0.66);
            masses.push({
                x : (-a + length * t) * 0.84 + rng.range(-0.30, 0.30) * (length / count),
                y : r * rng.range(0.62, 0.98),
                z : rng.range(-0.34, 0.34) * b,
                r
            });
        }
        return masses;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Clumps and Nubs: the Scallops
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Uniformly Random Direction, Kept Off the Underside
    // ------------------------------------------------------------
    function Na__VegBuild__RandomDirection(rng, out) {
        const y  = rng.range(-0.30, 1.0);                                      // <-- Nothing grows on the underside of a mass
        const az = rng.angle();
        const s  = Math.sqrt(Math.max(0, 1 - y * y));
        out.x = Math.cos(az) * s;
        out.y = y;
        out.z = Math.sin(az) * s;
        return out;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Scatter Clumps Over the Masses, Largest First
    // ------------------------------------------------------------
    function Na__VegBuild__ScatterClumps(rng, masses, recipe, factors) {
        const rules   = recipe.Asset__Clumps;
        const scallop = factors.scallop;
        const minR    = (rules.Clumps__RadiusMinMm / 1000) * scallop;
        const maxR    = (rules.Clumps__RadiusMaxMm / 1000) * scallop;
        const clumps  = [];
        const dir     = { x : 0, y : 0, z : 0 };

        // HOW MANY | A saturated throw: try far more than will fit and stop on crowding
        let area = 0;
        masses.forEach((m) => { area += 4 * Math.PI * m.r * m.r; });
        const meanR  = (minR + maxR) * 0.5;
        const target = Math.min(Na__VegBuild__MAX_LOBES, Math.ceil(area / (Math.PI * meanR * meanR * 0.7)));

        const radii = [];
        for (let k = 0; k < target; k++) radii.push(rng.skew(minR, maxR, rules.Clumps__Skew));
        radii.sort((p, q) => q - p);                                           // <-- Biggest billows choose first

        for (let k = 0; k < radii.length; k++) {
            const rc = radii[k];
            for (let tries = 0; tries < 26; tries++) {
                const m = masses[Math.floor(rng.next() * masses.length)];
                Na__VegBuild__RandomDirection(rng, dir);
                const reach = m.r * rng.range(rules.Clumps__ReachMin, rules.Clumps__ReachMax);
                const cx = m.x + dir.x * reach;
                const cy = m.y + dir.y * reach;
                const cz = m.z + dir.z * reach;
                if (cy < rc * 0.10) continue;                                  // <-- Foot clumps sit on the ground, not under it

                // BURIED IN ANOTHER MASS | It could never be seen
                let buried = false;
                for (let j = 0; j < masses.length; j++) {
                    const o = masses[j];
                    if (o === m) continue;
                    const dx = cx - o.x, dy = cy - o.y, dz = cz - o.z;
                    if (dx * dx + dy * dy + dz * dz < (o.r * 0.84) * (o.r * 0.84)) { buried = true; break; }
                }
                if (buried) continue;

                // CROWDING | Overlapping is the point; sitting on top of another is not
                let crowded = false;
                for (let j = 0; j < clumps.length; j++) {
                    const o = clumps[j];
                    const gap = (rc + o.r) * rules.Clumps__Spacing;
                    const dx = cx - o.x, dy = cy - o.y, dz = cz - o.z;
                    if (dx * dx + dy * dy + dz * dz < gap * gap) { crowded = true; break; }
                }
                if (crowded) continue;

                clumps.push({ x : cx, y : cy, z : cz, r : rc, mx : m.x, my : m.y, mz : m.z });
                break;
            }
        }
        return clumps;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Set Nubs on the Clumps
    // ------------------------------------------------------------
    function Na__VegBuild__ScatterNubs(rng, clumps, recipe, factors) {
        const rules = recipe.Asset__Nubs;
        const nubs  = [];
        const count = Math.round(clumps.length * rules.Nubs__Share * factors.nubs);

        for (let k = 0; k < count && clumps.length > 0; k++) {
            const c  = clumps[Math.floor(rng.next() * clumps.length)];
            const rn = rng.range(rules.Nubs__RadiusMinMm, rules.Nubs__RadiusMaxMm) / 1000;

            // OUTWARD FROM THE MASS, with scatter, so nubs break the edge and do not pile in the middle
            let ox = c.x - c.mx, oy = c.y - c.my, oz = c.z - c.mz;
            const len = Math.hypot(ox, oy, oz) || 1;
            ox = ox / len + rng.range(-0.9, 0.9);
            oy = oy / len + rng.range(-0.9, 0.9);
            oz = oz / len + rng.range(-0.9, 0.9);
            const lenB  = Math.hypot(ox, oy, oz) || 1;
            const reach = c.r * rng.range(0.88, 1.04);

            const x = c.x + (ox / lenB) * reach;
            const y = c.y + (oy / lenB) * reach;
            const z = c.z + (oz / lenB) * reach;
            if (y < rn * 0.10) continue;
            nubs.push({ x, y, z, r : rn });
        }
        return nubs;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Strap Leaves
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Tufts of Strap Leaves Round the Foot
    // ------------------------------------------------------------
    // Each blade is a true 3D curve from the foot, so a tuft stands correctly from
    // above as well as from the side. Its width is only given at draw time, turned
    // square to the eye, so a blade never collapses to a sliver when seen edge on.
    // ------------------------------------------------------------
    function Na__VegBuild__BuildTufts(rng, recipe, a, b) {
        const rules  = recipe.Asset__Tufts;
        const blades = [];
        const count  = rng.int(rules.Tufts__CountMin, rules.Tufts__CountMax);

        for (let t = 0; t < count; t++) {
            const az    = rng.angle();
            const ring  = rng.range(0.74, 1.02);
            const baseX = Math.cos(az) * a * ring;
            const baseZ = Math.sin(az) * b * ring;
            const tall  = rng.range(rules.Tufts__HeightMinMm, rules.Tufts__HeightMaxMm) / 1000;
            const n     = rng.int(rules.Tufts__BladesMin, rules.Tufts__BladesMax);

            for (let k = 0; k < n; k++) {
                const bladeAz = rng.angle();
                const h       = tall * rng.range(0.58, 1.0);
                const lean    = h * rng.range(0.12, 0.52);                     // <-- More than this and a blade reads as a croquet hoop
                const dx      = Math.cos(bladeAz), dz = Math.sin(bladeAz);
                const ox      = baseX + dx * rng.range(0.0, 0.05);             // <-- The foot opens out, or the base of a tuft is a black knot
                const oz      = baseZ + dz * rng.range(0.0, 0.05);
                const droop   = rng.range(0.84, 1.0);
                blades.push({
                    p : [
                        ox, 0, oz,
                        ox + dx * lean * 0.15, h * 0.55, oz + dz * lean * 0.15,
                        ox + dx * lean * 0.68, h * 0.98, oz + dz * lean * 0.68,
                        ox + dx * lean * 1.25, h * droop, oz + dz * lean * 1.25
                    ],
                    w : (rules.Tufts__BladeWidthMm / 1000) * rng.range(0.75, 1.2)
                });
            }
        }
        return blades;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building a Bush
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Fill One Ball's Radius Table with a Chain of Arcs
    // ------------------------------------------------------------
    // rules : { chordMinM, chordMaxM, depth, skew, tipShare, ellipse, wobble }
    // Each arc gets its own length, height and lean, so no two runs of the chain
    // repeat. A tipped arc comes to a soft point: a leaf rather than a billow.
    // ------------------------------------------------------------
    function Na__VegBuild__FillPolar(rng, table, base, N, radiusM, rules) {
        if (rules.fruitShape) return Na__VegBuild__FillFruitPolar(rng, table, base, N, rules);
        if (rules.bloomShape) return Na__VegBuild__FillBloomPolar(rng, table, base, N, rules);
        if (rules.axisFlat || rules.flatBottom || rules.spireCone) return Na__VegBuild__FillOrientedPolar(rng, table, base, N, radiusM, rules);
        const TAU = Na__VegBuild__TAU;

        // THE ARC LENGTHS | Thrown until they go round, then scaled to close exactly
        const widths = [];
        let total = 0;
        while (total < TAU && widths.length < 128) {
            const chord = rng.skew(rules.chordMinM, rules.chordMaxM, rules.skew);
            const w = Math.max(chord / radiusM, 0.16);
            widths.push(w);
            total += w;
        }
        const closeUp = TAU / total;

        const arcs = [];
        let at = 0;
        let meanHeight = 0;
        for (let k = 0; k < widths.length; k++) {
            const w = widths[k] * closeUp;
            const height = w * rules.depth * rng.range(0.58, 1.32);
            arcs.push({
                start  : at,
                width  : w,
                height,
                lean   : rng.range(0.72, 1.36),                                // <-- The top of the arc sits off centre, as a pen stroke does
                tipped : rng.chance(rules.tipShare)
            });
            at += w;
            meanHeight += height * w;
        }
        meanHeight /= TAU;

        const offset  = rng.angle();                                           // <-- Where the chain starts round the ball
        const ellipse = rng.range(-rules.ellipse, rules.ellipse);
        const tilt    = rng.angle();
        const w3      = rules.wobble * rng.range(0.4, 1.0);
        const p3      = rng.angle();

        // SAMPLE THE CHAIN | Walking the arcs in step with the table
        let min = Infinity, max = -Infinity;
        for (let k = 0; k < N; k++) {
            const raw = (TAU * k) / N;
            let angle = raw - offset;
            angle -= Math.floor(angle / TAU) * TAU;

            let index = 0;
            while (index < arcs.length - 1 && angle >= arcs[index + 1].start) index++;

            const arc = arcs[index];
            const t   = Math.min(1, Math.max(0, (angle - arc.start) / arc.width));
            const x   = 2 * Math.pow(t, arc.lean) - 1;
            const bump = arc.tipped
                ? Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 1.25)), 1.12)
                : Math.sqrt(Math.max(0, 1 - x * x));

            const f = 1 - meanHeight * 0.5
                + arc.height * bump
                + ellipse * Math.cos(2 * (raw - tilt))
                + w3 * Math.cos(3 * raw + p3);
            table[base + k] = f;
            if (f < min) min = f;
            if (f > max) max = f;
        }
        // THE CUSPS | Where one arc meets the next: the hooks are drawn from these
        const cusps = [];
        for (let k = 0; k < arcs.length; k++) {
            cusps.push((arcs[k].start + offset) % TAU);
        }
        return { min, max, cusps };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build One Bush from Its Recipe and Its Plop
    // ------------------------------------------------------------
    // plop   : { seed, positionMm:[x,y,z], yawDeg, sizeMm:[w,d,h] | null, scale, ends }
    // factors: { scallop, nubs }, the panel's two structural sliders
    // ------------------------------------------------------------
    function Na__VegBuild__Bush(recipe, plop, factors) {
        const rng    = Na__VegRand__Create(plop.seed);
        const size   = recipe.Asset__Size;
        const jitter = 1 + rng.range(-size.Size__JitterShare, size.Size__JitterShare);
        const widthM = ((plop.sizeMm ? plop.sizeMm[0] : size.Size__WidthMm) / 1000) * (plop.sizeMm ? 1 : jitter);
        const depthM = ((plop.sizeMm ? plop.sizeMm[1] : size.Size__DepthMm) / 1000) * (plop.sizeMm ? 1 : jitter);
        const highM  = ((plop.sizeMm ? plop.sizeMm[2] : size.Size__HeightMm) / 1000) * (plop.sizeMm ? 1 : jitter);
        const a = widthM / 2, b = depthM / 2, h = highM;

        // THE BIG SHAPE
        const layout = recipe.Asset__Masses.Masses__Layout;
        let masses;
        if (layout === 'Upright')  masses = Na__VegBuild__MassesUpright(rng, a, b, h, recipe.Asset__Masses);
        else if (layout === 'Run') masses = Na__VegBuild__MassesRun(rng, a, b, h, recipe.Asset__Masses);
        else                       masses = Na__VegBuild__MassesMound(rng, a, b, h, recipe.Asset__Masses);

        // THE SCALLOPS
        const clumps = Na__VegBuild__ScatterClumps(rng, masses, recipe, factors);
        const nubs   = Na__VegBuild__ScatterNubs(rng, clumps, recipe, factors);
        const blades = Na__VegBuild__BuildTufts(rng, recipe, a, b);

        return Na__VegBuild__Assemble(rng, recipe, plop, factors, { masses, clumps, nubs, blades, a, b, h, widthM, depthM, highM });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Where a Grounded Plant's Foot Is: the Lowest Ball, and How Far It Comes Down
    // ------------------------------------------------------------
    // all: the balls before the fit; fitY: the fit's height factor. Null (nothing moves) for a
    // recipe without Masses__FootSinkMm, or a plant whose lowest ball already reaches the ground.
    // Draws no random number, so the plant is the same bush, its foot brought down.
    // ------------------------------------------------------------
    function Na__VegBuild__FootOf(recipe, all, fitY) {
        const sinkMm = recipe.Asset__Masses ? recipe.Asset__Masses.Masses__FootSinkMm : undefined;
        if (typeof sinkMm !== 'number' || all.length === 0) return null;

        let lowBottom = Infinity, lowCentre = 0, topCentre = -Infinity;
        all.forEach((m) => {
            const y = m.y * fitY;
            if (m.tier === Na__VegBuild__TIER_MASS && y - m.r < lowBottom) { lowBottom = y - m.r; lowCentre = y; }   // <-- The body, not a stray nub: one nub on the ground would leave the bush floating
            if (y > topCentre) topCentre = y;
        });
        if (lowBottom === Infinity) return null;
        const drop = lowBottom + sinkMm / 1000;                                // <-- The lowest mass's bottom goes this far down: to the ground, and the sink below it
        if (drop <= 0 || topCentre - lowCentre <= 1e-6) return null;
        return { drop, lowCentre, topCentre };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Ball's Height with the Foot Brought Down
    // ------------------------------------------------------------
    // A stretch, not a shift: the lowest ball comes down the whole drop, the top ball not at all,
    // and every ball between by its share, so the plant keeps its height and its top. Clamped,
    // so no ball comes down further than the lowest: none ends below the sink.
    // ------------------------------------------------------------
    function Na__VegBuild__FootY(y, foot) {
        if (!foot) return y;
        const share = (foot.topCentre - y) / (foot.topCentre - foot.lowCentre);
        return y - foot.drop * Math.min(1, Math.max(0, share));
    }
    // ------------------------------------------------------------


    // FUNCTION | Fit a Plant's Balls to Its Size, and Set Them in the World
    // ------------------------------------------------------------
    // parts: { masses, clumps, nubs, blades, a, b, h, widthM, depthM, highM, faces, core, bladesUnder }.
    // What every generator ends with, and from here on it draws random numbers for each ball in
    // turn, so nothing may be added above a draw. A ball may carry nx, ny, nz, the way its face
    // looks, and mark and markAt, how far in its mark is and where round the ball. From v1.2.0 a
    // clump or nub may also carry polar (its own chain of arcs, as FillPolar's rules, in place
    // of its tier's), noCusps (no hooks from its cusps) and ink (its outline is drawn inside the
    // plant too): see the header. BallCluster and ClippedForm set none of them.
    // ------------------------------------------------------------
    function Na__VegBuild__Assemble(rng, recipe, plop, factors, parts) {
        const { masses, clumps, nubs, blades, a, b, h, widthM, depthM, highM } = parts;

        // THE PLANT'S SCALE | See the header. Applied below, after every draw is decided
        const zoom = plop.scale > 0 ? plop.scale : 1;

        // FIT TO THE PROXY | Centres only: radii stay as the recipe says, so a stretched
        // proxy never stretches a scallop
        let maxX = 0.001, maxZ = 0.001, maxY = 0.001;
        const all = [];
        masses.forEach((m) => all.push({ tier : Na__VegBuild__TIER_MASS, x : m.x, y : m.y, z : m.z, r : m.r, polar : m.polar, noCusps : m.noCusps }));
        clumps.forEach((m) => all.push({ tier : Na__VegBuild__TIER_CLUMP, x : m.x, y : m.y, z : m.z, r : m.r, nx : m.nx, ny : m.ny, nz : m.nz, mark : m.mark, markAt : m.markAt, polar : m.polar, noCusps : m.noCusps, ink : m.ink, lodR : m.lodR, eye : m.eye, eyeStyle : m.eyeStyle }));
        nubs.forEach((m) => all.push({ tier : Na__VegBuild__TIER_NUB, x : m.x, y : m.y, z : m.z, r : m.r, nx : m.nx, ny : m.ny, nz : m.nz, polar : m.polar, ink : m.ink, lodR : m.lodR }));
        const anyInk    = all.some((m) => m.ink === true);
        const anyEye    = all.some((m) => m.eye > 0);
        const wallMount  = parts.wallMount === true;
        const exactLocal = parts.exactLocal === true;
        all.forEach((m) => {
            maxX = Math.max(maxX, Math.abs(m.x) + m.r);
            maxZ = Math.max(maxZ, wallMount ? (m.z + m.r) : (Math.abs(m.z) + m.r));
            maxY = Math.max(maxY, m.y + m.r);
        });
        const fitX = exactLocal ? 1 : (a / maxX);
        const fitZ = exactLocal ? 1 : (wallMount ? (depthM / maxZ) : (b / maxZ));
        const fitY = exactLocal ? 1 : (h / maxY);

        // A GROUNDED FOOT | v1.2.1, see the header. Only a recipe with Masses__FootSinkMm, so no other plant moves
        const foot = Na__VegBuild__FootOf(recipe, all, fitY);

        // INTO THE WORLD | Ground plants yaw about +Y; wall vines align +Z outward along wallNormal with +Y straight up
        const yaw  = ((plop.yawDeg || 0) * Math.PI) / 180;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const ox   = plop.positionMm[0] / 1000;
        const oy   = plop.positionMm[1] / 1000;
        const oz   = plop.positionMm[2] / 1000;
        const wallBasis  = wallMount ? Na__VegBuild__WallBasis(plop.wallNormal, yaw) : null;
        const hasWallNrm = wallMount && Array.isArray(plop.wallNormal) && plop.wallNormal.length >= 3;
        const yShiftM    = (wallMount && hasWallNrm && parts.wallNoYShift !== true) ? (-h * 0.5) : 0;   // <-- Centred vertically on single wall vines; exact local (u,v) when custom stems drive the vine
        const toWorldX   = (lx, ly, lz) => wallBasis
            ? ox + lx * wallBasis.ux + ly * wallBasis.vx + lz * wallBasis.nx
            : ox + lx * cosY + lz * sinY;
        const toWorldY   = (lx, ly, lz) => wallBasis
            ? oy + lx * wallBasis.uy + ly * wallBasis.vy + lz * wallBasis.ny
            : oy + ly;
        const toWorldZ   = (lx, ly, lz) => wallBasis
            ? oz + lx * wallBasis.uz + ly * wallBasis.vz + lz * wallBasis.nz
            : oz - lx * sinY + lz * cosY;

        const n     = all.length;
        const boundsMidY = (wallMount && hasWallNrm) ? 0 : h * 0.5 * zoom;
        const boundsMidZ = wallMount ? depthM * 0.5 * zoom : 0;
        const cb         = parts.customBounds || null;
        const bush  = {
            count    : n,
            cx       : new Float32Array(n),
            cy       : new Float32Array(n),
            cz       : new Float32Array(n),
            r        : new Float32Array(n),
            rMax     : new Float32Array(n),
            rMin     : new Float32Array(n),
            tier     : new Uint8Array(n),
            polar    : null,
            polStart : new Int32Array(n),
            polN     : new Int32Array(n),
            cuspFrom : new Int32Array(n + 1),
            cuspA    : null,
            cuspU    : null,
            style    : new Float32Array(n * Na__VegBuild__STYLE_N),
            blades   : [],
            facing   : parts.faces ? new Float32Array(n * 3) : null,
            marks    : (parts.faces || parts.marked) ? new Float32Array(n) : null,   // <-- v1.2.0: marked, a flower head's mark without a clipped face
            ink      : anyInk ? new Uint8Array(n) : null,                      // <-- v1.2.0: see the header. Null on every plant before it
            inkLodR  : anyInk ? new Float32Array(n) : null,                    // <-- v1.2.0: the radius an inked ball's screen size is judged by: a spike's whorls go together
            eyes     : anyEye ? new Float32Array(n) : null,                    // <-- v1.6.0: flower centre cone or stamen cup ratio (null on all earlier plants)
            eyeStyle : anyEye ? new Uint8Array(n) : null,                      // <-- v1.6.0: 1 Coneflower cone, 2 Cottage Peony stamen cup
            bladesUnder : parts.bladesUnder === true,                          // <-- v1.2.0: a flat picture paints the blades first, then the balls over them
            line     : (zoom === 1) ? recipe.Asset__Line : Object.assign({}, recipe.Asset__Line, {
                Line__CuspHookMinMm : recipe.Asset__Line.Line__CuspHookMinMm * zoom,
                Line__CuspHookMaxMm : recipe.Asset__Line.Line__CuspHookMaxMm * zoom
            }),
            sizeM    : [widthM * zoom, depthM * zoom, highM * zoom],
            groundY  : parts.groundY !== undefined ? parts.groundY : oy,
            boundsCx : cb
                ? toWorldX(cb.cx * zoom, (cb.cy + yShiftM) * zoom, cb.cz * zoom)
                : (wallBasis ? toWorldX(0, boundsMidY, boundsMidZ) : ox),
            boundsCy : cb
                ? toWorldY(cb.cx * zoom, (cb.cy + yShiftM) * zoom, cb.cz * zoom)
                : (wallBasis ? toWorldY(0, boundsMidY, boundsMidZ) : oy + h * 0.5 * zoom),
            boundsCz : cb
                ? toWorldZ(cb.cx * zoom, (cb.cy + yShiftM) * zoom, cb.cz * zoom)
                : (wallBasis ? toWorldZ(0, boundsMidY, boundsMidZ) : oz),
            boundsR  : cb
                ? cb.r * zoom * 1.15
                : Math.hypot(a, h * 0.5, wallMount ? depthM : b) * (wallMount ? 1.18 : 1.15) * zoom
        };

        // THE RADIUS TABLES | One shared array, each ball taking what its size needs
        let tableSize = 0;
        for (let i = 0; i < n; i++) {
            const tier = all[i].tier;
            const size = tier === Na__VegBuild__TIER_MASS ? Na__VegBuild__POLAR_MASS
                : (tier === Na__VegBuild__TIER_CLUMP ? Na__VegBuild__POLAR_CLUMP : Na__VegBuild__POLAR_NUB);
            bush.polStart[i] = tableSize;
            bush.polN[i]     = size;
            tableSize += size;
        }
        bush.polar = new Float32Array(tableSize);

        const massRules = {
            chordMinM : (recipe.Asset__Masses.Masses__ScallopChordMinMm / 1000) * factors.scallop,
            chordMaxM : (recipe.Asset__Masses.Masses__ScallopChordMaxMm / 1000) * factors.scallop,
            depth     : recipe.Asset__Masses.Masses__ScallopDepth,
            skew      : recipe.Asset__Masses.Masses__ScallopSkew,
            tipShare  : recipe.Asset__Masses.Masses__TipShare,
            ellipse   : 0.03,
            wobble    : 0.015
        };
        const clumpDepth = recipe.Asset__Clumps.Clumps__ScallopDepth;
        const clumpTips  = recipe.Asset__Clumps.Clumps__TipShare;
        const clumpEll   = recipe.Asset__Clumps.Clumps__Ellipse;
        const clumpWob   = recipe.Asset__Clumps.Clumps__Wobble;
        const cuspList   = [];

        for (let i = 0; i < n; i++) {
            const m  = all[i];
            const lx = m.x * fitX * zoom;
            const ly = (Na__VegBuild__FootY(m.y * fitY, foot) + yShiftM) * zoom;
            const lz = m.z * fitZ * zoom;
            bush.cx[i]   = toWorldX(lx, ly, lz);
            bush.cy[i]   = toWorldY(lx, ly, lz);
            bush.cz[i]   = toWorldZ(lx, ly, lz);
            bush.r[i]    = m.r * zoom;
            bush.tier[i] = m.tier;

            // A CLUMP'S CHAIN IS SHORT AND SHALLOW; A NUB IS PLAIN | Sizes are per ball, not per bush.
            // A ball carrying its own chain (v1.2.0) takes that instead
            const rules = m.polar ? m.polar : ((m.tier === Na__VegBuild__TIER_MASS) ? massRules : (m.tier === Na__VegBuild__TIER_CLUMP
                ? { chordMinM : m.r * 0.85, chordMaxM : m.r * 1.9, depth : clumpDepth, skew : 1.0, tipShare : clumpTips, ellipse : clumpEll, wobble : clumpWob }
                : { chordMinM : m.r * 2.4, chordMaxM : m.r * 4.0, depth : 0.02, skew : 1.0, tipShare : 0, ellipse : clumpEll, wobble : clumpWob }));
            const span = Na__VegBuild__FillPolar(rng, bush.polar, bush.polStart[i], bush.polN[i], m.r, rules);
            bush.rMax[i] = m.r * zoom * span.max;
            bush.rMin[i] = m.r * zoom * span.min;

            bush.cuspFrom[i] = cuspList.length;
            if (m.tier !== Na__VegBuild__TIER_NUB && m.noCusps !== true) {
                span.cusps.forEach((angle) => cuspList.push(angle));
            }
            if (m.ink === true) {
                bush.ink[i]     = 1;
                bush.inkLodR[i] = (m.lodR > 0 ? m.lodR : m.r) * zoom;
            }

            for (let u = 0; u < Na__VegBuild__STYLE_N; u++) {
                bush.style[i * Na__VegBuild__STYLE_N + u] = rng.next();
            }

            // WHICH WAY IT LOOKS, AND WHETHER IT DRAWS ITS ARC | Clipped forms only: see the header
            if (bush.facing && m.nx !== undefined) {
                bush.facing[i * 3]     = m.nx * cosY + m.nz * sinY;
                bush.facing[i * 3 + 1] = m.ny;
                bush.facing[i * 3 + 2] = -m.nx * sinY + m.nz * cosY;
            }
            if (m.mark > 0) {
                bush.marks[i] = m.mark;
                bush.style[i * Na__VegBuild__STYLE_N + Na__VegBuild__U_ARC_ANGLE] = m.markAt;
            }
            if (m.eye > 0) {
                bush.eyes[i]     = m.eye;
                bush.eyeStyle[i] = m.eyeStyle || 1;
            }
        }

        // A BOX'S CORE | Its eight corners, set in the world as the balls are, as twelve triangles
        if (parts.core) {
            const c = parts.core;
            const corners = [
                [c.x0, 0, -c.zFoot], [c.x1, 0, -c.zFoot], [c.x1, 0, c.zFoot], [c.x0, 0, c.zFoot],
                [c.x0, c.y1, -c.zTop], [c.x1, c.y1, -c.zTop], [c.x1, c.y1, c.zTop], [c.x0, c.y1, c.zTop]
            ].map(([x, y, z]) => {
                const lx = x * fitX * zoom, lz = z * fitZ * zoom;
                return [ox + lx * cosY + lz * sinY, oy + y * fitY * zoom, oz - lx * sinY + lz * cosY];
            });
            bush.core = new Float32Array(Na__VegBuild__CORE_FACES.length * 18);
            let at = 0;
            Na__VegBuild__CORE_FACES.forEach((face) => {
                [face[0], face[1], face[2], face[0], face[2], face[3]].forEach((corner) => {
                    bush.core.set(corners[corner], at);
                    at += 3;
                });
            });
        }

        // A CUSP'S OWN NUMBERS | Kept like a lobe's, so a slider never reshuffles the hooks
        bush.cuspFrom[n] = cuspList.length;
        bush.cuspA = new Float32Array(cuspList);
        bush.cuspU = new Float32Array(cuspList.length * Na__VegBuild__CUSP_U_N);
        for (let k = 0; k < bush.cuspU.length; k++) bush.cuspU[k] = rng.next();

        blades.forEach((blade) => {
            const p = new Float32Array(12);
            for (let k = 0; k < 4; k++) {
                const lx = blade.p[k * 3] * zoom;
                const ly = (blade.p[k * 3 + 1] + yShiftM) * zoom;
                const lz = blade.p[k * 3 + 2] * zoom;
                p[k * 3]     = toWorldX(lx, ly, lz);
                p[k * 3 + 1] = toWorldY(lx, ly, lz);
                p[k * 3 + 2] = toWorldZ(lx, ly, lz);
            }
            if (blade.wEnd !== undefined) {
                const woodBlade = {
                    p,
                    w      : blade.w * zoom,
                    wEnd   : blade.wEnd * zoom,
                    stem   : true,
                    flare  : blade.flare || 0,
                    flareH : blade.flareH || 0,
                    bark   : blade.bark || 0
                };
                if (blade.barkStyle) {
                    woodBlade.barkStyle = blade.barkStyle;
                    woodBlade.barkSeed  = blade.barkSeed || 0;
                }
                bush.blades.push(woodBlade);
            } else if (blade.fine) {
                bush.blades.push({ p, w : blade.w * zoom, fine : true });
            } else {
                bush.blades.push(blade.stem ? { p, w : blade.w * zoom, stem : true } : { p, w : blade.w * zoom });
            }
        });

        return bush;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Clipped Forms: the Faces a Clump Sits On
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Vector Made a Unit Long, Into an Object
    // ------------------------------------------------------------
    function Na__VegBuild__SetNormal(out, x, y, z) {
        const length = Math.hypot(x, y, z) || 1;
        out.nx = x / length;
        out.ny = y / length;
        out.nz = z / length;
    }
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Each Form: How Much Face It Has, a Spot on It, What Fills It
    // ------------------------------------------------------------
    // All in local metres, standing on the origin. spot writes x, y, z, nx, ny, nz, edge (how
    // far the spot is from one of the form's edges, in metres, or Infinity), edgeAt (where
    // round the ball that edge draws) and fit (a share of the clump's radius that fits here).
    // look says which way a point looks, for a nub. body is the balls inside, kept just under
    // the shell, so its gaps show no holes and a far plant whose clumps have dropped out still
    // has its shape.
    // ------------------------------------------------------------
    const Na__VegBuild__FORMS = {

        Box : {
            sharp : true,
            area : (a, b, h) => 4 * a * b + 4 * a * h + 4 * b * h,
            spot(rng, a, b, h, form, out) {
                const batter = form.Form__Batter || 0;
                const faces  = 4 * a * b + 4 * a * h + 4 * b * h;
                let pick = rng.next() * faces;
                const u = rng.next(), v = rng.next();
                const inAt = (y) => 1 - batter * (y / h);                      // <-- A clipped hedge leans in a little to its top
                if (pick < 4 * a * b) {
                    out.x = (2 * u - 1) * a * inAt(h); out.y = h; out.z = (2 * v - 1) * b * inAt(h);
                    Na__VegBuild__SetNormal(out, 0, 1, 0);
                    out.edge = Math.min(a * inAt(h) - Math.abs(out.x), b * inAt(h) - Math.abs(out.z));
                    out.edgeAt = Na__VegBuild__ARC_TOP;
                    return;
                }
                pick -= 4 * a * b;
                if (pick < 4 * a * h) {
                    const side = v < 0.5 ? 1 : -1;
                    out.y = rng.next() * h;
                    out.x = (2 * u - 1) * a * inAt(out.y);
                    out.z = side * b * inAt(out.y);
                    Na__VegBuild__SetNormal(out, 0, batter * b / h, side);
                    const toTop = h - out.y, toEnd = a * inAt(out.y) - Math.abs(out.x);
                    out.edge = Math.min(toTop, toEnd);
                    out.edgeAt = toTop <= toEnd ? Na__VegBuild__ARC_TOP : (rng.chance(0.5) ? Na__VegBuild__ARC_SIDE_A : Na__VegBuild__ARC_SIDE_B);
                    return;
                }
                const side = v < 0.5 ? 1 : -1;
                out.y = rng.next() * h;
                out.z = (2 * u - 1) * b * inAt(out.y);
                out.x = side * a * inAt(out.y);
                Na__VegBuild__SetNormal(out, side, batter * a / h, 0);
                const toTop = h - out.y, toEnd = b * inAt(out.y) - Math.abs(out.z);
                out.edge = Math.min(toTop, toEnd);
                out.edgeAt = toTop <= toEnd ? Na__VegBuild__ARC_TOP : (rng.chance(0.5) ? Na__VegBuild__ARC_SIDE_A : Na__VegBuild__ARC_SIDE_B);
            },
            look(x, y, z, a, b, h, out) {
                const dx = a - Math.abs(x), dy = h - y, dz = b - Math.abs(z);
                if (dy <= dx && dy <= dz) Na__VegBuild__SetNormal(out, 0, 1, 0);
                else if (dz <= dx) Na__VegBuild__SetNormal(out, 0, 0, z < 0 ? -1 : 1);
                else Na__VegBuild__SetNormal(out, x < 0 ? -1 : 1, 0, 0);
            },
            body(rng, a, b, h) {
                // A GRID A BALL'S REACH APART | Close enough that the circles leave no gap, and
                // its outer ones just inside the faces. Only a mid plane: a face seen from
                // any side has it behind it, and a far end has the end balls'.
                const r      = Math.max(0.03, Math.min(b * 0.9, h * 0.48, a * 0.9));
                const pitch  = r * 1.35;
                const across = Math.max(1, Math.ceil((2 * a - 2 * r) / pitch));
                const levels = Math.max(1, Math.ceil((h - 2 * r) / pitch));
                const balls  = [];
                for (let l = 0; l <= levels; l++) {
                    const y = r + ((h - 2 * r) * l) / levels;
                    for (let k = 0; k <= across; k++) {
                        balls.push({
                            x : -a + r + ((2 * a - 2 * r) * k) / across,
                            y,
                            z : 0,
                            r : r * rng.range(0.98, 1.0),
                            mx : 0, my : y, mz : 0
                        });
                    }
                }
                return balls;
            }
        },

        Ball : {
            area : (a, b, h) => 4 * Math.PI * Math.pow((Math.pow(a * b, 1.6) + 2 * Math.pow(a * h * 0.5, 1.6)) / 3, 1 / 1.6),
            spot(rng, a, b, h, form, out) {
                const up = rng.range(form.Form__StemHeightShare > 0 ? -1.0 : -0.72, 1.0), az = rng.angle();   // <-- A ball on the ground has no underside to see
                const s  = Math.sqrt(Math.max(0, 1 - up * up));
                out.x = Math.cos(az) * s * a;
                out.y = h * 0.5 + up * h * 0.5;
                out.z = Math.sin(az) * s * b;
                Na__VegBuild__SetNormal(out, Math.cos(az) * s / a, up / (h * 0.5), Math.sin(az) * s / b);
                out.edge = Infinity;
                out.fit  = 1;
            },
            look(x, y, z, a, b, h, out) {
                Na__VegBuild__SetNormal(out, x / (a * a), (y - h * 0.5) / (h * h * 0.25), z / (b * b));
            },
            body(rng, a, b, h) {
                const y = h * 0.5;
                return [{ x : 0, y, z : 0, r : Math.min(a, b, h * 0.5) * 0.84, mx : 0, my : y, mz : 0 }];
            }
        },

        Cone : {
            area : (a, b, h) => Math.PI * (a + b) * 0.5 * Math.hypot((a + b) * 0.5, h),
            spot(rng, a, b, h, form, out) {
                const k  = Math.sqrt(rng.next());                              // <-- More round the foot than at the tip: the face is wider there
                const az = rng.angle();
                out.y = h * (1 - k);
                out.x = Math.cos(az) * a * k;
                out.z = Math.sin(az) * b * k;
                Na__VegBuild__SetNormal(out, Math.cos(az) * h, (a + b) * 0.5, Math.sin(az) * h);
                out.edge = Infinity;
                out.fit  = Math.min(1, Math.max(0.35, k * 1.7));               // <-- Fine at the tip, or it ends in a string of beads
            },
            look(x, y, z, a, b, h, out) {
                const around = Math.atan2(z, x);
                Na__VegBuild__SetNormal(out, Math.cos(around) * h, (a + b) * 0.5, Math.sin(around) * h);
            },
            body(rng, a, b, h) {
                // A STACK UP THE AXIS TO THE TIP | Each ball overlaps the last, so nothing floats
                const balls = [];
                const wide  = Math.min(a, b);
                let y = wide * 0.72;
                while (y < h) {
                    const r = (1 - y / h) * wide * 0.92;
                    if (r < 0.014) break;
                    balls.push({ x : 0, y, z : 0, r, mx : 0, my : y, mz : 0 });
                    y += Math.max(0.012, r * 0.62);
                }
                return balls;
            }
        }
    };
    // ------------------------------------------------------------


    // SUB FUNCTION | Clumps Over a Form's Faces, Largest First
    // ------------------------------------------------------------
    // A grid answers "is anything too close?", or a shell of hundreds would ask everything
    // about everything. Each clump sits a share of itself in from its spot, so the faces stay
    // flat and only its top shows as a scallop.
    // ------------------------------------------------------------
    function Na__VegBuild__ShellClumps(rng, shape, form, a, b, h, recipe, factors, ends) {
        const rules   = recipe.Asset__Clumps;
        const scallop = factors.scallop;
        const minR    = (rules.Clumps__RadiusMinMm / 1000) * scallop;
        const maxR    = (rules.Clumps__RadiusMaxMm / 1000) * scallop;
        const lapM    = (form.Form__LapMm || 0) / 1000;
        const meanR   = (minR + maxR) * 0.5;
        const target  = Math.min(Na__VegBuild__SHELL_THROWS, Math.ceil(shape.area(a, b, h) / (Math.PI * meanR * meanR * 0.7)));

        const radii = [];
        for (let k = 0; k < target; k++) radii.push(rng.skew(minR, maxR, rules.Clumps__Skew));
        radii.sort((p, q) => q - p);

        const cell  = Math.max(0.001, 2 * maxR * rules.Clumps__Spacing);
        const span  = Na__VegBuild__GRID_SPAN;
        const half  = span / 2;
        const grid  = new Map();
        const keyOf = (ix, iy, iz) => ((ix + half) * span + (iy + half)) * span + (iz + half);
        const edgeReach = form.Form__EdgeShare || 0;
        const markShare = form.Form__MarkShare || 0;
        const clumps = [];
        const spot   = { x : 0, y : 0, z : 0, nx : 0, ny : 0, nz : 0, edge : Infinity, edgeAt : 0, fit : 1 };

        for (let k = 0; k < radii.length; k++) {
            for (let tries = 0; tries < Na__VegBuild__SHELL_TRIES; tries++) {
                spot.fit = 1;
                shape.spot(rng, a, b, h, form, spot);
                const rc   = radii[k] * spot.fit;

                // WHAT THIS END MEETS | See the header
                const meets  = ends ? ends[spot.x < 0 ? 0 : 1] : Na__VegBuild__END_REAL;
                const onEnd  = Math.abs(spot.nx) > Na__VegBuild__END_FACE_NX;
                if (onEnd && meets !== Na__VegBuild__END_REAL) continue;
                const fromEnd = a - Math.abs(spot.x);
                const ramp    = (meets === Na__VegBuild__END_LAP && fromEnd < lapM) ? 1 - fromEnd / lapM : 0;

                const sink = rc * (form.Form__Inset + rng.range(-form.Form__Waver, form.Form__Waver) + ramp * Na__VegBuild__LAP_SINK);
                let cx = spot.x - spot.nx * sink;
                let cy = spot.y - spot.ny * sink;
                let cz = spot.z - spot.nz * sink;

                // A BOX'S CORNERS | A clump on one face stays within the faces next to it, or the corners bulge
                if (shape.sharp) {
                    const within = rc * form.Form__Inset;
                    cx = Math.max(within - a, Math.min(a - within, cx));
                    cy = Math.min(h - within, cy);
                    cz = Math.max(within - b, Math.min(b - within, cz));
                }
                if (cy < rc * 0.10) continue;

                const ix = Math.floor(cx / cell), iy = Math.floor(cy / cell), iz = Math.floor(cz / cell);
                let crowded = false;
                for (let dx = -1; dx <= 1 && !crowded; dx++) {
                    for (let dy = -1; dy <= 1 && !crowded; dy++) {
                        for (let dz = -1; dz <= 1 && !crowded; dz++) {
                            const list = grid.get(keyOf(ix + dx, iy + dy, iz + dz));
                            if (!list) continue;
                            for (let j = 0; j < list.length; j++) {
                                const o = list[j];
                                const gap = (rc + o.r) * rules.Clumps__Spacing;
                                const ox = cx - o.x, oy = cy - o.y, oz = cz - o.z;
                                if (ox * ox + oy * oy + oz * oz < gap * gap) { crowded = true; break; }
                            }
                        }
                    }
                }
                if (crowded) continue;

                const onEdge = spot.edge < rc * edgeReach;
                const clump  = {
                    x : cx, y : cy, z : cz, r : rc,
                    mx : cx - spot.nx, my : cy - spot.ny, mz : cz - spot.nz,   // <-- Where a nub's "out from the mass" starts from
                    nx : spot.nx, ny : spot.ny, nz : spot.nz,
                    mark   : ramp > Na__VegBuild__LAP_MARKS ? 0 : (onEdge ? Na__VegBuild__MARK_EDGE : (rng.chance(markShare) ? Na__VegBuild__MARK_FACE : 0)),
                    markAt : onEdge ? spot.edgeAt : rng.next()
                };
                const key = keyOf(ix, iy, iz);
                if (!grid.has(key)) grid.set(key, []);
                grid.get(key).push(clump);
                clumps.push(clump);
                break;
            }
        }
        return clumps;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build One Clipped Plant: a Form Whose Faces Are Clumps
    // ------------------------------------------------------------
    // recipe.Asset__Form: Form__Shape (Box, Ball, Cone), Form__Inset, Form__Waver,
    // Form__EdgeShare, Form__MarkShare, and for a box Form__Batter and Form__LapMm. With
    // Form__StemHeightShare the form is a head on a clear stem, a standard: that share of the
    // height is stem.
    // ------------------------------------------------------------
    function Na__VegBuild__ClippedForm(recipe, plop, factors) {
        const rng    = Na__VegRand__Create(plop.seed);
        const size   = recipe.Asset__Size;
        const form   = Object.assign({}, Na__VegBuild__FORM_FALLBACK, recipe.Asset__Form);
        const shape  = Na__VegBuild__FORMS[form.Form__Shape] || Na__VegBuild__FORMS.Ball;
        const jitter = 1 + rng.range(-size.Size__JitterShare, size.Size__JitterShare);
        const widthM = ((plop.sizeMm ? plop.sizeMm[0] : size.Size__WidthMm) / 1000) * (plop.sizeMm ? 1 : jitter);
        const depthM = ((plop.sizeMm ? plop.sizeMm[1] : size.Size__DepthMm) / 1000) * (plop.sizeMm ? 1 : jitter);
        const highM  = ((plop.sizeMm ? plop.sizeMm[2] : size.Size__HeightMm) / 1000) * (plop.sizeMm ? 1 : jitter);
        const a = widthM / 2, b = depthM / 2, h = highM;

        // A HEAD ON A STEM | The form is built low and lifted, so its faces are the same sums
        const stemShare = form.Form__StemHeightShare || 0;
        const lift  = h * stemShare;
        const formH = h - lift;

        const body   = shape.body(rng, a, b, formH);
        const shell  = Na__VegBuild__ShellClumps(rng, shape, form, a, b, formH, recipe, factors, plop.ends);
        const nubs   = Na__VegBuild__ScatterNubs(rng, shell, recipe, factors);
        const facing = { nx : 0, ny : 0, nz : 0 };
        nubs.forEach((nub) => {
            shape.look(nub.x, nub.y, nub.z, a, b, formH, facing);
            nub.nx = facing.nx; nub.ny = facing.ny; nub.nz = facing.nz;
        });
        const blades = Na__VegBuild__BuildTufts(rng, recipe, a, b);
        const clumps = body.concat(shell);                                     // <-- See the header: a clump to the drawer

        if (lift > 0) {
            [clumps, nubs].forEach((list) => list.forEach((ball) => { ball.y += lift; }));
            const top   = lift + formH * 0.12;                                 // <-- Just into the head: nothing of it can be seen beyond that
            const leanX = rng.range(-0.010, 0.010), leanZ = rng.range(-0.010, 0.010);
            blades.push({
                p     : [0, 0, 0, leanX, top * 0.33, leanZ, leanX, top * 0.66, leanZ, 0, top, 0],
                w     : (form.Form__StemWidthMm || 40) / 1000,
                stem  : true
            });
        }

        // A BOX'S CORE | See the header
        let core = null;
        if (shape.sharp) {
            const back = form.Form__Inset * (recipe.Asset__Clumps.Clumps__RadiusMaxMm / 1000) + Na__VegBuild__CORE_BACK_M;
            const lapM = (form.Form__LapMm || 0) / 1000;
            const ends = plop.ends;
            core = {
                x0    : -(a - (ends && ends[0] === Na__VegBuild__END_LAP ? lapM : back)),
                x1    : a - (ends && ends[1] === Na__VegBuild__END_LAP ? lapM : back),
                y1    : Math.max(0.01, h - back),
                zFoot : Math.max(0.01, b - back),
                zTop  : Math.max(0.01, b * (1 - (form.Form__Batter || 0)) - back)
            };
        }

        return Na__VegBuild__Assemble(rng, recipe, plop, factors, { masses : [], clumps, nubs, blades, a, b, h, widthM, depthM, highM, faces : true, core });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Flowering Mounds, Spiked Clumps, Grass Fountains and Multi-Stems (v1.2.0)
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Four Habits Added at v1.2.0
    // ------------------------------------------------------------
    const Na__VegBuild__HEAD_TRIES    = 30;                                    // <-- A head gives up after this many spots on a crowded mound
    const Na__VegBuild__HEAD_CLEAR    = 0.35;                                  // <-- Of a leaf clump's radius: one reaching further into a head would lie across it, and goes
    const Na__VegBuild__HEAD_MARK     = 0.38;                                  // <-- How far in from a head's outline its mark lies, as a share of its radius
    const Na__VegBuild__WHORL_TIP     = 0.62;                                  // <-- A spike's top whorl, as a share of its bottom one
    const Na__VegBuild__WHORL_WANDER  = 0.12;                                  // <-- Of a whorl's radius: a spike is never ruled
    const Na__VegBuild__STEM_INTO     = 0.8;                                   // <-- Of the bottom whorl's radius: a stem ends up inside its spike
    const Na__VegBuild__BRANCH_WIDTH  = 0.55;                                  // <-- A side branch, as a share of its stem
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Plop's Size in Metres, as Bush Works It Out
    // ------------------------------------------------------------
    // One jitter draw, as BallCluster's opening, so every habit starts the same way.
    // ------------------------------------------------------------
    function Na__VegBuild__SizeOf(rng, recipe, plop) {
        const size   = recipe.Asset__Size;
        const jitter = 1 + rng.range(-size.Size__JitterShare, size.Size__JitterShare);
        const widthM = ((plop.sizeMm ? plop.sizeMm[0] : size.Size__WidthMm) / 1000) * (plop.sizeMm ? 1 : jitter);
        const depthM = ((plop.sizeMm ? plop.sizeMm[1] : size.Size__DepthMm) / 1000) * (plop.sizeMm ? 1 : jitter);
        const highM  = ((plop.sizeMm ? plop.sizeMm[2] : size.Size__HeightMm) / 1000) * (plop.sizeMm ? 1 : jitter);
        return { widthM, depthM, highM, a : widthM / 2, b : depthM / 2, h : highM };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Fit Assemble Will Make, Worked Out Ahead
    // ------------------------------------------------------------
    // Assemble pulls ball centres in to the plop's size and leaves blades as they are, which is
    // right for a tuft at the foot. A stem that ends in a spike or a mass must move with it, so
    // these generators fit their stems by the same sums first. Draws nothing.
    // ------------------------------------------------------------
    function Na__VegBuild__FitAhead(lists, a, b, h) {
        let maxX = 0.001, maxZ = 0.001, maxY = 0.001;
        lists.forEach((list) => list.forEach((m) => {
            maxX = Math.max(maxX, Math.abs(m.x) + m.r);
            maxZ = Math.max(maxZ, Math.abs(m.z) + m.r);
            maxY = Math.max(maxY, m.y + m.r);
        }));
        return { x : a / maxX, y : h / maxY, z : b / maxZ };
    }
    function Na__VegBuild__FitBlades(blades, fit) {
        blades.forEach((blade) => {
            for (let k = 0; k < 4; k++) {
                blade.p[k * 3]     *= fit.x;
                blade.p[k * 3 + 1] *= fit.y;
                blade.p[k * 3 + 2] *= fit.z;
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Point on a Blade's Centre Line (cubic, t from 0 at the foot to 1)
    // ------------------------------------------------------------
    function Na__VegBuild__BladeAt(p, t) {
        const m = 1 - t;
        const c0 = m * m * m, c1 = 3 * m * m * t, c2 = 3 * m * t * t, c3 = t * t * t;
        return {
            x : c0 * p[0] + c1 * p[3] + c2 * p[6] + c3 * p[9],
            y : c0 * p[1] + c1 * p[4] + c2 * p[7] + c3 * p[10],
            z : c0 * p[2] + c1 * p[5] + c2 * p[8] + c3 * p[11]
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Flower Heads Over a Mound's Masses, Kept Apart
    // ------------------------------------------------------------
    // A head is a clump with its own fine chain (florets, not leaves), no hooks, and inked: its
    // whole round shows against the leaves behind it, as a drawn flower head does. Thrown before
    // the leaves, so the leaves fill round the heads.
    // ------------------------------------------------------------
    function Na__VegBuild__ScatterHeads(rng, masses, recipe, factors, h) {
        const rules = recipe.Asset__Heads;
        const count = rng.int(rules.Heads__CountMin, rules.Heads__CountMax);
        const lowY  = h * rules.Heads__LowShare;                               // <-- Flowers are carried high: none under this
        const polar = {
            chordMinM : (rules.Heads__ScallopChordMinMm / 1000) * factors.scallop,
            chordMaxM : (rules.Heads__ScallopChordMaxMm / 1000) * factors.scallop,
            depth     : rules.Heads__ScallopDepth,
            skew      : 1.0,
            tipShare  : 0,
            ellipse   : rules.Heads__Ellipse,
            wobble    : 0.02
        };
        const heads = [];

        for (let k = 0; k < count; k++) {
            const rh = rng.range(rules.Heads__RadiusMinMm, rules.Heads__RadiusMaxMm) / 1000;
            for (let tries = 0; tries < Na__VegBuild__HEAD_TRIES; tries++) {
                const m     = masses[Math.floor(rng.next() * masses.length)];
                const up    = rng.range(rules.Heads__UpMin, 1.0);              // <-- Heads face out and up, never down into the plant
                const az    = rng.angle();
                const s     = Math.sqrt(Math.max(0, 1 - up * up));
                const reach = m.r * rng.range(rules.Heads__ReachMin, rules.Heads__ReachMax);
                const cx = m.x + Math.cos(az) * s * reach;
                const cy = m.y + up * reach;
                const cz = m.z + Math.sin(az) * s * reach;
                if (cy < Math.max(rh * 0.8, lowY)) continue;                   // <-- A head is carried, never on the ground

                let clear = true;
                for (let j = 0; j < masses.length && clear; j++) {             // <-- Buried in another mass: never seen
                    const o = masses[j];
                    if (o === m) continue;
                    const dx = cx - o.x, dy = cy - o.y, dz = cz - o.z;
                    if (dx * dx + dy * dy + dz * dz < (o.r * 0.84) * (o.r * 0.84)) clear = false;
                }
                for (let j = 0; j < heads.length && clear; j++) {              // <-- Heads touch, but never sit on one another
                    const o = heads[j];
                    const gap = (rh + o.r) * rules.Heads__Spacing;
                    const dx = cx - o.x, dy = cy - o.y, dz = cz - o.z;
                    if (dx * dx + dy * dy + dz * dz < gap * gap) clear = false;
                }
                if (!clear) continue;

                const mark = rng.chance(rules.Heads__MarkShare) ? Na__VegBuild__HEAD_MARK : 0;   // <-- An arc inside the head: the dome of its florets
                heads.push({ x : cx, y : cy, z : cz, r : rh, mx : m.x, my : m.y, mz : m.z, polar, noCusps : true, ink : true, mark, markAt : rng.next() });
                break;
            }
        }
        return heads;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Flowering Mound: Leaves, and Flower Heads Carried Over Them
    // ------------------------------------------------------------
    // FloweringMound version 1 (v1.2.0). BallCluster's masses and leaf clumps, with
    // Asset__Heads: a hydrangea, a rose, a peony. Its leaves' clumps take Asset__Clumps, so tips
    // there read as pointed leaves.
    // ------------------------------------------------------------
    function Na__VegBuild__FloweringMound(recipe, plop, factors) {
        const rng = Na__VegRand__Create(plop.seed);
        const { a, b, h, widthM, depthM, highM } = Na__VegBuild__SizeOf(rng, recipe, plop);

        const masses = recipe.Asset__Masses.Masses__Layout === 'Upright'
            ? Na__VegBuild__MassesUpright(rng, a, b, h, recipe.Asset__Masses)
            : Na__VegBuild__MassesMound(rng, a, b, h, recipe.Asset__Masses);
        const heads  = Na__VegBuild__ScatterHeads(rng, masses, recipe, factors, h);
        const clear  = Na__VegBuild__HEAD_CLEAR;
        const leaves = Na__VegBuild__ScatterClumps(rng, masses, recipe, factors).filter((c) => !heads.some((hd) => {
            const dx = c.x - hd.x, dy = c.y - hd.y, dz = c.z - hd.z, reach = hd.r + c.r * clear;
            return dx * dx + dy * dy + dz * dz < reach * reach;
        }));
        const nubs   = Na__VegBuild__ScatterNubs(rng, leaves, recipe, factors);
        const blades = Na__VegBuild__BuildTufts(rng, recipe, a, b);

        return Na__VegBuild__Assemble(rng, recipe, plop, factors, { masses, clumps : leaves.concat(heads), nubs, blades, a, b, h, widthM, depthM, highM, marked : true });
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Spiked Clump: a Cushion of Foliage, Flower Spikes on Stems Above It
    // ------------------------------------------------------------
    // SpikedClump version 1 (v1.2.0): lavender, and salvia, catmint or veronica by their own
    // numbers. The cushion is BallCluster's mound at Spikes__CushionWidthShare and
    // __CushionHeightShare of the plant. Each spike is a stem from inside the cushion and a
    // column of whorls at its top: small inked clumps, so a spike shows in front of the leaves.
    // The spikes stand tallest in the middle and lean out and lower to the edge, so together
    // they make the dome a lavender's flowers make. The stems are fitted with the balls.
    // ------------------------------------------------------------
    function Na__VegBuild__SpikedClump(recipe, plop, factors) {
        const rng   = Na__VegRand__Create(plop.seed);
        const { a, b, h, widthM, depthM, highM } = Na__VegBuild__SizeOf(rng, recipe, plop);
        const rules = recipe.Asset__Spikes;

        // THE CUSHION
        const ca = a * rules.Spikes__CushionWidthShare;
        const cb = b * rules.Spikes__CushionWidthShare;
        const ch = h * rules.Spikes__CushionHeightShare;
        const masses = Na__VegBuild__MassesMound(rng, ca, cb, ch, recipe.Asset__Masses);
        const clumps = Na__VegBuild__ScatterClumps(rng, masses, recipe, factors);
        const nubs   = Na__VegBuild__ScatterNubs(rng, clumps, recipe, factors);
        const tufts  = Na__VegBuild__BuildTufts(rng, recipe, a, b);

        // THE SPIKES
        const whorls = [], stems = [];
        const count  = rng.int(rules.Spikes__CountMin, rules.Spikes__CountMax);
        const depth  = rules.Spikes__WhorlScallopDepth;
        for (let k = 0; k < count; k++) {
            const az   = rng.angle();
            const out  = Math.sqrt(rng.next());                                // <-- 0 in the middle to 1 at the edge, even over the clump
            const turn = az + rng.range(-0.30, 0.30);

            // THE FOOT | Just under the cushion's top, so only what stands above it shows, and
            // spread over it, or the stems meet in one dark knot on a far plant
            const footR = out * 0.70;
            const fx = Math.cos(az) * ca * footR, fz = Math.sin(az) * cb * footR;
            const fy = ch * 0.88 * Math.sqrt(1 - footR * footR);

            // THE TIP | Further out and lower the further out it is
            const tipR = out * rules.Spikes__Splay * rng.range(0.85, 1.05);
            const tx = Math.cos(turn) * a * tipR, tz = Math.sin(turn) * b * tipR;
            const ty = h * (1 - (1 - rules.Spikes__TopMinShare) * Math.pow(out, 1.6) * rng.range(0.7, 1.0));

            // THE SPIKE'S AXIS | More upright than the line from the foot: a flower stands up
            let ax = (tx - fx) * 0.55, ay = ty - fy, az3 = (tz - fz) * 0.55;
            const al = Math.hypot(ax, ay, az3) || 1;
            ax /= al; ay /= al; az3 /= al;
            const length = rng.range(rules.Spikes__LengthMinMm, rules.Spikes__LengthMaxMm) / 1000;
            const rBase  = rng.range(rules.Spikes__WhorlRadiusMinMm, rules.Spikes__WhorlRadiusMaxMm) / 1000;
            const n      = Math.max(3, Math.ceil(length / (rBase * rules.Spikes__WhorlStepShare)));
            const bx = tx - ax * length, by = ty - ay * length, bz = tz - az3 * length;

            for (let j = 0; j < n; j++) {
                const t  = (j + 0.5) / n;
                const rj = rBase * (1 - (1 - Na__VegBuild__WHORL_TIP) * (j / Math.max(1, n - 1)));
                whorls.push({
                    x : bx + ax * length * t + rng.range(-Na__VegBuild__WHORL_WANDER, Na__VegBuild__WHORL_WANDER) * rj,
                    y : by + ay * length * t,
                    z : bz + az3 * length * t + rng.range(-Na__VegBuild__WHORL_WANDER, Na__VegBuild__WHORL_WANDER) * rj,
                    r : rj,
                    mx : fx, my : fy, mz : fz,
                    polar : { chordMinM : rj * 0.9, chordMaxM : rj * 1.7, depth, skew : 1.0, tipShare : 0.25, ellipse : 0.08, wobble : 0.02 },
                    noCusps : true,
                    ink : true,
                    lodR : rBase                                               // <-- The spike leaves the drawing whole, never tip first
                });
            }

            // THE STEM | Up out of the cushion, then along the spike's axis into its bottom whorl
            const ex = bx + ax * rBase * Na__VegBuild__STEM_INTO, ey = by + ay * rBase * Na__VegBuild__STEM_INTO, ez = bz + az3 * rBase * Na__VegBuild__STEM_INTO;
            const reach = Math.hypot(ex - fx, ey - fy, ez - fz);
            stems.push({
                p : [
                    fx, fy, fz,
                    fx, fy + reach * 0.40, fz,
                    ex - ax * reach * 0.30, ey - ay * reach * 0.30, ez - az3 * reach * 0.30,
                    ex, ey, ez
                ],
                w : (rules.Spikes__StemWidthMm / 1000) * rng.range(0.85, 1.15),
                stem : true
            });
        }

        const balls = clumps.concat(whorls);
        Na__VegBuild__FitBlades(stems, Na__VegBuild__FitAhead([masses, balls, nubs], a, b, h));
        return Na__VegBuild__Assemble(rng, recipe, plop, factors, { masses, clumps : balls, nubs, blades : tufts.concat(stems), a, b, h, widthM, depthM, highM, bladesUnder : true });
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Grass Fountain: Blades Arching Out of a Tight Crown
    // ------------------------------------------------------------
    // GrassFountain version 1 (v1.2.0). No balls at all: Asset__Fountain's blades, each a true
    // 3D curve, the ones in the middle near upright and tallest, the ones at the edge arching
    // out and over, their tips falling. The masses, clumps and nubs blocks are not read.
    // ------------------------------------------------------------
    function Na__VegBuild__GrassFountain(recipe, plop, factors) {
        const rng   = Na__VegRand__Create(plop.seed);
        const { a, b, h, widthM, depthM, highM } = Na__VegBuild__SizeOf(rng, recipe, plop);
        const rules = recipe.Asset__Fountain;
        const crown = rules.Fountain__CrownShare;
        const count = rng.int(rules.Fountain__BladesMin, rules.Fountain__BladesMax);
        const blades = [];

        for (let k = 0; k < count; k++) {
            const az    = rng.angle();
            const rho   = Math.sqrt(rng.next());
            const fx    = Math.cos(az) * a * crown * rho, fz = Math.sin(az) * b * crown * rho;
            const arch  = Math.min(1, Math.pow(rng.next(), 1.1) * 0.85 + rho * 0.30);    // <-- 0 upright, 1 arching right over: more of it at the crown's edge
            const tall  = h * rng.range(rules.Fountain__HeightMinShare, 1.0) * (1 - 0.22 * arch);
            const head  = az + rng.range(-0.55, 0.55);                         // <-- Out, more or less, from where it grows
            const reach = rules.Fountain__ReachMinShare + (rules.Fountain__ReachMaxShare - rules.Fountain__ReachMinShare) * arch;
            const rx    = Math.cos(head) * a * (1 - crown) * reach;
            const rz    = Math.sin(head) * b * (1 - crown) * reach;
            const droop = rules.Fountain__DroopMaxShare - (rules.Fountain__DroopMaxShare - rules.Fountain__DroopMinShare) * arch;
            const knee  = rng.range(0.25, 0.45);                               // <-- Where along it the blade tops out: nearer the crown, so the rest hangs
            blades.push({
                p : [
                    fx, 0, fz,
                    fx + rx * 0.02, tall * 0.60, fz + rz * 0.02,
                    fx + rx * knee, tall * 1.04, fz + rz * knee,
                    fx + rx, tall * droop, fz + rz
                ],
                w    : (rules.Fountain__BladeWidthMm / 1000) * rng.range(0.8, 1.2),
                fine : true
            });
        }
        return Na__VegBuild__Assemble(rng, recipe, plop, factors, { masses : [], clumps : [], nubs : [], blades, a, b, h, widthM, depthM, highM, bladesUnder : true });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Masses of a Multi-Stem's Canopy (a vase: wider the higher it goes)
    // ------------------------------------------------------------
    function Na__VegBuild__MassesVase(rng, a, b, h, base, rules) {
        const masses = [];
        const count  = rng.int(rules.Masses__CountMin, rules.Masses__CountMax);
        const span   = h - base;
        const big    = Math.min(span * 0.42, Math.max(a, b) * 0.55);

        // A CROWN OFF CENTRE | Or the top is a dome on a stick
        const crownR = big * rng.range(0.55, 0.70);
        masses.push({ x : rng.range(-0.25, 0.25) * a, y : h - crownR * rng.range(0.98, 1.04), z : rng.range(-0.20, 0.20) * b, r : crownR });

        // A HEART | Near the middle and below the crown, so no seed leaves a hole through the canopy
        const heartR = big * rng.range(0.50, 0.60);
        masses.push({ x : rng.range(-0.12, 0.12) * a, y : base + span * rng.range(0.40, 0.50), z : rng.range(-0.12, 0.12) * b, r : heartR });

        // THE REST | Round them, in two loose tiers, further out the higher they are: an open
        // canopy with gaps the stems show through, never one ball
        const start = rng.angle();
        for (let k = 2; k < count; k++) {
            const az  = start + (Na__VegBuild__TAU * (k - 1) * 1.618) + rng.range(-0.35, 0.35);   // <-- A golden turn: no two tiers line up
            const up  = (k % 2 === 1) ? rng.range(0.45, 0.95) : rng.range(0.0, 0.45);
            const r   = big * rng.range(0.34, 0.50) * (0.85 + 0.25 * up);
            const out = (0.30 + 0.65 * up) * rng.range(0.85, 1.05);            // <-- Narrow low, wide high: a vase, with no hole in its middle
            masses.push({
                x : Math.cos(az) * Math.max(0, a - r) * out,
                y : base + r * 0.7 + Math.max(0, span - r * 1.7) * up,
                z : Math.sin(az) * Math.max(0, b - r) * out,
                r
            });
        }
        return masses;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Stems of a Multi-Stem, from a Tight Foot into the Canopy
    // ------------------------------------------------------------
    // The first goes up the middle into the heart, the rest fan out to the masses round it in
    // turn, each rising steeply and then leaning out to its mass, and some fork a side branch into
    // another. A stem ends in the lower half of its mass, where the leaves cover it.
    // ------------------------------------------------------------
    function Na__VegBuild__BuildStems(rng, masses, rules, a, b) {
        const stems  = [];
        const count  = rng.int(rules.Stems__CountMin, rules.Stems__CountMax);
        const heart  = masses.length > 1 ? masses[1] : masses[0];
        const around = masses.slice(2).sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x));
        if (around.length === 0) around.push(heart);
        const first  = rng.int(0, around.length - 1);

        for (let k = 0; k < count; k++) {
            const m     = k === 0 ? heart : around[(first + Math.floor(((k - 1) * around.length) / Math.max(1, count - 1))) % around.length];
            const az    = Math.atan2(m.z, m.x) + rng.range(-0.5, 0.5);
            const footR = rng.range(0.15, 1.0) * rules.Stems__FootSpreadShare;
            const fx    = Math.cos(az) * a * footR, fz = Math.sin(az) * b * footR;
            const tx    = m.x + rng.range(-0.3, 0.3) * m.r;
            const ty    = m.y - m.r * rng.range(0.20, 0.45);
            const tz    = m.z + rng.range(-0.3, 0.3) * m.r;
            const width = rng.range(rules.Stems__WidthMinMm, rules.Stems__WidthMaxMm) / 1000;
            const sway  = rng.range(-0.18, 0.18);
            const dx = tx - fx, dz = tz - fz;
            const p = [
                fx, 0, fz,
                fx + dx * 0.10, ty * 0.38, fz + dz * 0.10,
                fx + dx * 0.55 - dz * sway, ty * 0.72, fz + dz * 0.55 + dx * sway,
                tx, ty, tz
            ];
            stems.push({ p, w : width, stem : true });

            // A SIDE BRANCH | From part way up, into the next mass round
            if (rng.chance(rules.Stems__BranchShare) && masses.length > 1) {
                const from = Na__VegBuild__BladeAt(p, rng.range(0.45, 0.70));
                const o    = around[(around.indexOf(m) + (rng.chance(0.5) ? 1 : around.length - 1)) % around.length] || masses[0];
                const ox   = o.x + rng.range(-0.3, 0.3) * o.r, oy = o.y - o.r * rng.range(0.0, 0.3), oz = o.z + rng.range(-0.3, 0.3) * o.r;
                stems.push({
                    p : [
                        from.x, from.y, from.z,
                        from.x + (ox - from.x) * 0.30, from.y + (oy - from.y) * 0.45, from.z + (oz - from.z) * 0.30,
                        from.x + (ox - from.x) * 0.70, from.y + (oy - from.y) * 0.85, from.z + (oz - from.z) * 0.70,
                        ox, oy, oz
                    ],
                    w : width * Na__VegBuild__BRANCH_WIDTH,
                    stem : true
                });
            }
        }
        return stems;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Multi-Stem: Clear Stems from the Ground into an Open Canopy
    // ------------------------------------------------------------
    // MultiStem version 1 (v1.2.0): an amelanchier, a dogwood, a birch grown as a multi-stem.
    // The canopy is BallCluster's clumps on masses laid out as a vase from
    // Stems__CanopyBaseShare of the height (Masses__Layout 'Vase'), and Asset__Stems' stems
    // run up into it, fitted with the balls.
    // ------------------------------------------------------------
    function Na__VegBuild__MultiStem(recipe, plop, factors) {
        const rng   = Na__VegRand__Create(plop.seed);
        const { a, b, h, widthM, depthM, highM } = Na__VegBuild__SizeOf(rng, recipe, plop);
        const rules = recipe.Asset__Stems;
        const base  = h * rules.Stems__CanopyBaseShare;

        const masses = Na__VegBuild__MassesVase(rng, a, b, h, base, recipe.Asset__Masses);
        const clumps = Na__VegBuild__ScatterClumps(rng, masses, recipe, factors);
        const nubs   = Na__VegBuild__ScatterNubs(rng, clumps, recipe, factors);
        const tufts  = Na__VegBuild__BuildTufts(rng, recipe, a, b);
        const stems  = Na__VegBuild__BuildStems(rng, masses, rules, a, b);

        Na__VegBuild__FitBlades(stems, Na__VegBuild__FitAhead([masses, clumps, nubs], a, b, h));
        return Na__VegBuild__Assemble(rng, recipe, plop, factors, { masses, clumps, nubs, blades : tufts.concat(stems), a, b, h, widthM, depthM, highM, bladesUnder : true });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Single-Trunk Canopy Trees and Orchard Fruit (v1.3.0)
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Canopy Tree Layout and Fruit Constants
    // ------------------------------------------------------------
    const Na__VegBuild__TREE_BOUGH_TAPER  = 0.36;                              // <-- Primary bough tip width as a share of its base width
    const Na__VegBuild__TREE_SUB_WIDTH    = 0.56;                              // <-- Secondary branch base width as a share of its parent bough there
    const Na__VegBuild__TREE_SUB_TAPER    = 0.38;
    const Na__VegBuild__TREE_FRUIT_TRIES  = 34;                                // <-- Attempts per fruit to find an outer canopy pocket
    const Na__VegBuild__TREE_FRUIT_MARK   = 0.34;                              // <-- Subtle cheek arc inside a close-up fruit
    const Na__VegBuild__TREE_CLUMP_TRIES  = 24;
    // ------------------------------------------------------------


    // HELPER FUNCTION | Smooth Botanical Polar Profile for Hanging Orchard Fruit
    // ------------------------------------------------------------
    // Angle pi/2 is UP on screen, -pi/2 is DOWN on screen from every horizontal orbit
    // angle, so a pear hangs neck-up and belly-down and an apple carries its stem dimple
    // at the top. A slight seeded hang tilt keeps fruit from looking lined up like soldiers.
    // ------------------------------------------------------------
    function Na__VegBuild__FillFruitPolar(rng, table, base, N, rules) {
        const TAU   = Na__VegBuild__TAU;
        const shape = rules.fruitShape;
        const tilt  = rng.range(-0.24, 0.24);
        const p3    = rng.angle();
        const asym  = (rules.wobble || 0.02) * rng.range(0.4, 1.0);
        let min = Infinity, max = -Infinity;

        for (let k = 0; k < N; k++) {
            const raw = (TAU * k) / N;
            let a = raw - tilt;
            while (a > Math.PI)  a -= TAU;
            while (a < -Math.PI) a += TAU;
            const c = Math.cos(a), s = Math.sin(a);
            let f;

            if (shape === 'Pear') {
                // PYRIFORM | Plump lower belly, concave waist, slender upright neck
                let dTop = a - Math.PI * 0.5;
                while (dTop > Math.PI)  dTop -= TAU;
                while (dTop < -Math.PI) dTop += TAU;
                const neck  = Math.exp(-Math.pow(dTop / 0.36, 2));
                const waist = Math.exp(-Math.pow((s - 0.52) / 0.30, 2)) * (c * c);
                const belly = 0.93 + 0.09 * Math.exp(-Math.pow((s + 0.36) / 0.44, 2));
                f = belly + 0.38 * neck - 0.33 * waist + asym * Math.sin(3 * a + p3);
            } else if (shape === 'Plum') {
                // OVAL DRUPE | Taller than wide, smooth gentle taper at ends
                f = 0.96 - 0.17 * Math.cos(2 * a) + 0.03 * s + asym * Math.sin(3 * a + p3);
            } else {
                // APPLE | Plump broad upper shoulders with subtle top stem and bottom calyx dimples
                const topDip = s > 0.70 ? 0.16 * Math.pow((s - 0.70) / 0.30, 2) : 0;
                const botDip = s < -0.76 ? 0.08 * Math.pow((-s - 0.76) / 0.24, 2) : 0;
                const cheek  = 0.06 * (c * c) + 0.04 * Math.exp(-Math.pow((s - 0.24) / 0.45, 2));
                f = 0.96 + cheek - topDip - botDip + asym * Math.sin(3 * a + p3);
            }

            table[base + k] = f;
            if (f < min) min = f;
            if (f > max) max = f;
        }
        return { min, max, cusps : [] };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Canopy Masses for Spreading, Pyramidal, or Goblet Trees
    // ------------------------------------------------------------
    // Every crown layout places a heart mass (or central spine) so no seed leaves a pinhole
    // through the canopy, while outer tiered lobes build each species' distinct silhouette.
    // ------------------------------------------------------------
    function Na__VegBuild__MassesCrown(rng, a, b, h, base, crownShape, rules) {
        const masses = [];
        const count  = rng.int(rules.Masses__CountMin, rules.Masses__CountMax);
        const span   = Math.max(0.2, h - base);
        const wide   = Math.max(a, b);
        const start  = rng.angle();

        if (crownShape === 'Pyramidal') {
            // PEAR | Tall upright ovoid-pyramidal spire: rounded peak, two spine hearts, tapered whorls
            const big = Math.min(span * 0.34, wide * 0.62);
            const peakR = big * rng.range(0.50, 0.62);
            masses.push({
                x : rng.range(-0.14, 0.14) * a,
                y : h - peakR * rng.range(0.96, 1.04),
                z : rng.range(-0.14, 0.14) * b,
                r : peakR
            });
            // TWO SPINE HEARTS | Close vertical pinholes down the central leader
            const lowHeartR = big * rng.range(0.68, 0.78);
            masses.push({
                x : rng.range(-0.10, 0.10) * a,
                y : base + span * rng.range(0.28, 0.36),
                z : rng.range(-0.10, 0.10) * b,
                r : lowHeartR
            });
            const hiHeartR = big * rng.range(0.56, 0.66);
            masses.push({
                x : rng.range(-0.12, 0.12) * a,
                y : base + span * rng.range(0.56, 0.66),
                z : rng.range(-0.12, 0.12) * b,
                r : hiHeartR
            });

            const rest = Math.max(0, count - 3);
            for (let k = 0; k < rest; k++) {
                const t   = (k + 0.45) / Math.max(1, rest);
                const az  = start + Na__VegBuild__TAU * k * 1.618034 + rng.range(-0.32, 0.32);
                const up  = 0.08 + 0.76 * t + rng.range(-0.04, 0.04);
                const env = Math.pow(Math.sin(Math.PI * (0.16 + 0.76 * up)), 0.72) * (1.08 - 0.50 * up);
                const r   = big * rng.range(0.42, 0.58) * (1.08 - 0.34 * up);
                const out = Math.min(1.0, Math.max(0.22, env * rng.range(0.84, 1.06)));
                masses.push({
                    x : Math.cos(az) * Math.max(0.05, a - r * 0.75) * out,
                    y : base + r * 0.65 + Math.max(0, span - r * 1.65) * up,
                    z : Math.sin(az) * Math.max(0.05, b - r * 0.75) * out,
                    r
                });
            }
        } else if (crownShape === 'Goblet') {
            // PLUM | Open-centred upright-oval / flared orchard goblet: airy billowy silhouette
            const big = Math.min(span * 0.38, wide * 0.56);
            const heartR = big * rng.range(0.62, 0.74);
            masses.push({
                x : rng.range(-0.14, 0.14) * a,
                y : base + span * rng.range(0.46, 0.54),
                z : rng.range(-0.14, 0.14) * b,
                r : heartR
            });
            // TWO UPPER CROWN BILLOWS | Softer asymmetrical rounded-oval summit
            for (let c = 0; c < 2; c++) {
                const az = start + c * Math.PI + rng.range(-0.55, 0.55);
                const r  = big * rng.range(0.50, 0.62);
                masses.push({
                    x : Math.cos(az) * a * rng.range(0.18, 0.36),
                    y : h - r * rng.range(0.96, 1.14),
                    z : Math.sin(az) * b * rng.range(0.18, 0.36),
                    r
                });
            }

            const rest = Math.max(0, count - 3);
            for (let k = 0; k < rest; k++) {
                const az  = start + Na__VegBuild__TAU * k * 1.618034 + rng.range(-0.28, 0.28);
                const hi  = (k % 2 === 1);
                const up  = hi ? rng.range(0.46, 0.82) : rng.range(0.14, 0.48);
                const env = hi ? rng.range(0.66, 0.90) : rng.range(0.56, 0.80);
                const r   = big * rng.range(0.44, 0.56) * (hi ? 1.02 : 0.96);
                masses.push({
                    x : Math.cos(az) * Math.max(0.05, a - r * 0.72) * env,
                    y : base + r * 0.62 + Math.max(0, span - r * 1.62) * up,
                    z : Math.sin(az) * Math.max(0.05, b - r * 0.72) * env,
                    r
                });
            }
        } else {
            // SPREADING (Apple) | Broad wide-shouldered orchard dome, wider than crown depth
            const big = Math.min(span * 0.46, wide * 0.46);
            const heartR = big * rng.range(0.74, 0.86);
            masses.push({
                x : rng.range(-0.14, 0.14) * a,
                y : base + span * rng.range(0.44, 0.52),
                z : rng.range(-0.14, 0.14) * b,
                r : heartR
            });
            // TWO BROAD UPPER DOME MASSES | Undulating orchard skyline, never a pointy cone
            for (let c = 0; c < 2; c++) {
                const az = start + c * Math.PI + rng.range(-0.50, 0.50);
                const r  = big * rng.range(0.58, 0.72);
                masses.push({
                    x : Math.cos(az) * a * rng.range(0.20, 0.42),
                    y : h - r * rng.range(0.96, 1.12),
                    z : Math.sin(az) * b * rng.range(0.20, 0.42),
                    r
                });
            }

            const rest = Math.max(0, count - 3);
            for (let k = 0; k < rest; k++) {
                const az  = start + Na__VegBuild__TAU * k * 1.618034 + rng.range(-0.34, 0.34);
                const hi  = (k % 3 === 2);
                const up  = hi ? rng.range(0.52, 0.78) : rng.range(0.14, 0.48);
                const env = hi ? rng.range(0.60, 0.84) : rng.range(0.74, 1.00);
                const r   = big * rng.range(0.46, 0.62) * (hi ? 0.92 : 1.04);
                masses.push({
                    x : Math.cos(az) * Math.max(0.05, a - r * 0.74) * env,
                    y : base + r * 0.62 + Math.max(0, span - r * 1.62) * up,
                    z : Math.sin(az) * Math.max(0.05, b - r * 0.74) * env,
                    r
                });
            }
        }
        return masses;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Scatter Foliage Clumps Around a Tree Crown (Including Soft Underside)
    // ------------------------------------------------------------
    // Unlike a ground shrub, a raised tree canopy is seen from below at eye level, so clumps
    // wrap down to -undersideReach around the lower canopy masses while keeping clear of ground.
    // ------------------------------------------------------------
    function Na__VegBuild__ScatterTreeClumps(rng, masses, recipe, factors, undersideReach) {
        const rules   = recipe.Asset__Clumps;
        const scallop = factors.scallop;
        const minR    = (rules.Clumps__RadiusMinMm / 1000) * scallop;
        const maxR    = (rules.Clumps__RadiusMaxMm / 1000) * scallop;
        const clumps  = [];

        let area = 0;
        masses.forEach((m) => { area += 4 * Math.PI * m.r * m.r; });
        const meanR  = (minR + maxR) * 0.5;
        const target = Math.min(Na__VegBuild__MAX_LOBES, Math.ceil(area / (Math.PI * meanR * meanR * 0.85)));

        const radii = [];
        for (let k = 0; k < target; k++) radii.push(rng.skew(minR, maxR, rules.Clumps__Skew));
        radii.sort((p, q) => q - p);

        const yMin = -Math.min(0.92, Math.max(0.20, undersideReach));
        for (let k = 0; k < radii.length; k++) {
            const rc = radii[k];
            for (let tries = 0; tries < Na__VegBuild__TREE_CLUMP_TRIES; tries++) {
                const m  = masses[Math.floor(rng.next() * masses.length)];
                const dy = rng.range(yMin, 1.0);
                const az = rng.angle();
                const s  = Math.sqrt(Math.max(0, 1 - dy * dy));
                const dx = Math.cos(az) * s;
                const dz = Math.sin(az) * s;
                const reach = m.r * rng.range(rules.Clumps__ReachMin, rules.Clumps__ReachMax);
                const cx = m.x + dx * reach;
                const cy = m.y + dy * reach;
                const cz = m.z + dz * reach;
                if (cy < rc * 0.50) continue;

                let buried = false;
                for (let j = 0; j < masses.length; j++) {
                    const o = masses[j];
                    if (o === m) continue;
                    const ox = cx - o.x, oy = cy - o.y, oz = cz - o.z;
                    if (ox * ox + oy * oy + oz * oz < (o.r * 0.84) * (o.r * 0.84)) { buried = true; break; }
                }
                if (buried) continue;

                let crowded = false;
                for (let j = 0; j < clumps.length; j++) {
                    const o = clumps[j];
                    const gap = (rc + o.r) * rules.Clumps__Spacing;
                    const ox = cx - o.x, oy = cy - o.y, oz = cz - o.z;
                    if (ox * ox + oy * oy + oz * oz < gap * gap) { crowded = true; break; }
                }
                if (crowded) continue;

                clumps.push({ x : cx, y : cy, z : cz, r : rc, mx : m.x, my : m.y, mz : m.z });
                break;
            }
        }
        return clumps;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Trunk, Primary Scaffold Boughs, and Secondary Branches
    // ------------------------------------------------------------
    // A single tapering trunk rises from (0, 0, 0) with a smooth root flare and subtle organic
    // curve. Primary boughs emerge smoothly along the upper trunk or central leader, fanning
    // out into the outer canopy masses, with optional secondary sub-branches forking above them.
    // ------------------------------------------------------------
    function Na__VegBuild__BuildTreeWood(rng, masses, rules, h, base) {
        const wood       = [];
        const span       = Math.max(0.2, h - base);
        const crownShape = rules.Tree__CrownShape;
        const trunkW     = rng.range(rules.Tree__TrunkWidthMinMm, rules.Tree__TrunkWidthMaxMm) / 1000;
        const trunkWEnd  = trunkW * rules.Tree__TrunkTaper;
        // Crotch sits cleanly below the leafy skirt so scaffold boughs show as an open Y-fork
        const crotchY    = base * rng.range(0.84, 0.94);
        const trunkTopY  = (crownShape === 'Pyramidal')
            ? base + span * rules.Tree__CentralLeaderShare
            : Math.max(crotchY + 0.08, base + span * rules.Tree__CentralLeaderShare);
        const leanAz     = rng.angle();
        const leanMag    = base * rules.Tree__TrunkLeanShare * rng.range(0.50, 1.0);
        const leanX      = Math.cos(leanAz) * leanMag;
        const leanZ      = Math.sin(leanAz) * leanMag;
        const bowX       = -Math.sin(leanAz) * leanMag * rng.range(-0.55, 0.55);
        const bowZ       =  Math.cos(leanAz) * leanMag * rng.range(-0.55, 0.55);

        const trunkP = [
            0, 0, 0,
            leanX * 0.25 + bowX * 0.55, trunkTopY * 0.34, leanZ * 0.25 + bowZ * 0.55,
            leanX * 0.78 - bowX * 0.35, trunkTopY * 0.68, leanZ * 0.78 - bowZ * 0.35,
            leanX, trunkTopY, leanZ
        ];
        wood.push({
            p      : trunkP,
            w      : trunkW,
            wEnd   : trunkWEnd,
            stem   : true,
            flare  : rules.Tree__TrunkFlare,
            flareH : 0.22,
            bark   : 1
        });

        // OUTER MASSES | Sort around azimuth so scaffold boughs radiate evenly in 360 degrees
        const around = masses.slice(3).sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x));
        if (around.length === 0) around.push(masses[0]);
        const boughCount = rng.int(rules.Tree__BoughsCountMin, rules.Tree__BoughsCountMax);
        const firstIdx   = rng.int(0, around.length - 1);
        const crotchT    = Math.min(0.92, Math.max(0.28, crotchY / trunkTopY));

        for (let k = 0; k < boughCount; k++) {
            const target = around[(firstIdx + Math.floor((k * around.length) / boughCount)) % around.length];

            // WHERE ON THE TRUNK THIS BOUGH FORKS
            let tStart;
            if (crownShape === 'Pyramidal') {
                // Lower boughs fork visibly below the canopy skirt, upper ones climb the central leader
                const lowSlot = k < 3;
                if (lowSlot) {
                    tStart = Math.min(0.72, Math.max(0.22, crotchT * rng.range(0.72, 0.90)));
                } else {
                    const massShare = Math.min(0.88, Math.max(0.10, (target.y - base) / Math.max(0.2, trunkTopY - base)));
                    tStart = Math.min(0.86, Math.max(crotchT, crotchT + massShare * (0.86 - crotchT)));
                }
            } else {
                // Open orchard fork clustered visibly just below the lower foliage skirt
                tStart = Math.min(0.94, Math.max(0.56, crotchT * rng.range(0.82, 1.00)));
            }

            const startPt  = Na__VegBuild__BladeAt(trunkP, tStart);
            const trunkAtT = trunkW + (trunkWEnd - trunkW) * tStart;
            const boughW   = trunkAtT * rules.Tree__BoughWidthShare * rng.range(0.88, 1.12);
            const boughEnd = boughW * Na__VegBuild__TREE_BOUGH_TAPER;

            // TARGET POINT | Nestled cleanly into the lower-inner underside of its mass so a
            // branch never skewers out across the front face of the foliage in 3D WebGL
            const tx = target.x * rng.range(0.54, 0.72);
            const ty = Math.max(startPt.y + 0.22, Math.min(base + span * 0.16, target.y - target.r * rng.range(0.30, 0.50)));
            const tz = target.z * rng.range(0.54, 0.72);
            const dx = tx - startPt.x, dy = ty - startPt.y, dz = tz - startPt.z;
            const sway = rng.range(-0.12, 0.12);

            // CONTROL POINTS | Leave cleanly upward from the trunk into a Y-fork, then arc out
            const riseA = (crownShape === 'Pyramidal') ? 0.42 : (crownShape === 'Goblet' ? 0.44 : 0.34);
            const outA  = (crownShape === 'Pyramidal') ? 0.30 : (crownShape === 'Goblet' ? 0.26 : 0.32);
            const boughP = [
                startPt.x, startPt.y, startPt.z,
                startPt.x + dx * outA, startPt.y + dy * riseA, startPt.z + dz * outA,
                startPt.x + dx * 0.68 - dz * sway, startPt.y + dy * 0.74, startPt.z + dz * 0.68 + dx * sway,
                tx, ty, tz
            ];
            wood.push({
                p      : boughP,
                w      : boughW,
                wEnd   : boughEnd,
                stem   : true,
                flare  : 0,
                flareH : 0,
                bark   : 0
            });

            // SECONDARY SUB-BRANCH | Forks low below the canopy skirt into the inner underside
            if (rng.chance(rules.Tree__SubBranchShare) && around.length > 1) {
                const tFork  = rng.range(0.28, 0.48);
                const forkPt = Na__VegBuild__BladeAt(boughP, tFork);
                const step   = rng.chance(0.5) ? 1 : around.length - 1;
                const nbr    = around[(around.indexOf(target) + step) % around.length];
                const ox     = nbr.x * rng.range(0.48, 0.66);
                const oy     = Math.max(forkPt.y + 0.14, Math.min(base + span * 0.14, nbr.y - nbr.r * rng.range(0.28, 0.48)));
                const oz     = nbr.z * rng.range(0.48, 0.66);
                const subW   = (boughW + (boughEnd - boughW) * tFork) * Na__VegBuild__TREE_SUB_WIDTH;
                wood.push({
                    p : [
                        forkPt.x, forkPt.y, forkPt.z,
                        forkPt.x + (ox - forkPt.x) * 0.30, forkPt.y + (oy - forkPt.y) * 0.45, forkPt.z + (oz - forkPt.z) * 0.30,
                        forkPt.x + (ox - forkPt.x) * 0.68, forkPt.y + (oy - forkPt.y) * 0.82, forkPt.z + (oz - forkPt.z) * 0.68,
                        ox, oy, oz
                    ],
                    w      : subW,
                    wEnd   : subW * Na__VegBuild__TREE_SUB_TAPER,
                    stem   : true,
                    flare  : 0,
                    flareH : 0,
                    bark   : 0
                });
            }
        }
        return wood;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Hang Orchard Fruit Around the Outer Foliage Pockets
    // ------------------------------------------------------------
    // Picks genuinely outward-facing clumps on the canopy hull so fruit is not buried behind
    // outer foliage, hangs each fruit slightly below its clump's outer rim, and checks that
    // no other clump sits directly outward in front of it.
    // ------------------------------------------------------------
    function Na__VegBuild__ScatterFruit(rng, masses, leaves, rules, h, base) {
        if (!rules || rules.Fruit__CountMax <= 0 || leaves.length === 0) return [];
        const count  = rng.int(rules.Fruit__CountMin, rules.Fruit__CountMax);
        const lowY   = h * rules.Fruit__LowShare;
        const highY  = h * rules.Fruit__HighShare;
        const midY   = base + (h - base) * 0.48;
        const polar  = { fruitShape : rules.Fruit__Shape, wobble : 0.02 };
        const fruits = [];

        // OUTER HULL CANDIDATES | Clumps facing outward from the crown centre, not tucked inside
        const candidates = [];
        for (let i = 0; i < leaves.length; i++) {
            const c = leaves[i];
            if (c.y < lowY || c.y > highY) continue;
            let ux = c.x - c.mx, uy = c.y - c.my, uz = c.z - c.mz;
            const ul = Math.hypot(ux, uy, uz) || 1;
            ux /= ul; uy /= ul; uz /= ul;
            if (uy < -0.52 || uy > 0.58) continue;

            // Outward horizontal vector from tree spine
            let hx = c.x, hy = (c.y - midY) * 0.45, hz = c.z;
            const hl = Math.hypot(hx, hy, hz) || 1;
            hx /= hl; hy /= hl; hz /= hl;
            if (ux * hx + uy * hy + uz * hz < 0.25) continue;

            // Reject clumps overshadowed by another clump further outward along the same radial ray
            let blocked = false;
            for (let j = 0; j < leaves.length; j++) {
                if (j === i) continue;
                const o  = leaves[j];
                const dx = o.x - c.x, dy = o.y - c.y, dz = o.z - c.z;
                const fwd = dx * hx + dy * hy + dz * hz;
                if (fwd <= c.r * 0.25) continue;
                const perp2 = (dx * dx + dy * dy + dz * dz) - fwd * fwd;
                const clear = o.r * 0.92;
                if (perp2 < clear * clear) { blocked = true; break; }
            }
            if (!blocked) candidates.push({ c, hx, hy, hz });
        }
        if (candidates.length === 0) return fruits;

        const isClear = (fx, fy, fz, rf, host, minFruitSpacing) => {
            if (fy < lowY * 0.88 || fy > highY * 1.04) return false;
            for (let j = 0; j < masses.length; j++) {
                const o = masses[j];
                const dx = fx - o.x, dy = fy - o.y, dz = fz - o.z;
                if (dx * dx + dy * dy + dz * dz < (o.r * 0.88) * (o.r * 0.88)) return false;
            }
            for (let j = 0; j < leaves.length; j++) {
                const o = leaves[j];
                if (o === host) continue;
                const dx = fx - o.x, dy = fy - o.y, dz = fz - o.z;
                if (dx * dx + dy * dy + dz * dz < (o.r * 0.96) * (o.r * 0.96)) return false;
            }
            for (let j = 0; j < fruits.length; j++) {
                const o = fruits[j];
                const gap = (rf + o.r) * minFruitSpacing;
                const dx = fx - o.x, dy = fy - o.y, dz = fz - o.z;
                if (dx * dx + dy * dy + dz * dz < gap * gap) return false;
            }
            return true;
        };

        while (fruits.length < count) {
            const rf = rng.range(rules.Fruit__RadiusMinMm, rules.Fruit__RadiusMaxMm) / 1000;
            let placed = null;
            for (let tries = 0; tries < Na__VegBuild__TREE_FRUIT_TRIES; tries++) {
                const pick = candidates[Math.floor(rng.next() * candidates.length)];
                const c    = pick.c;
                const reach = c.r * rng.range(0.96, 1.08) + rf * 0.35;
                const fx = c.x + pick.hx * reach;
                const fy = c.y + pick.hy * reach - rf * rng.range(0.35, 0.70);
                const fz = c.z + pick.hz * reach;
                if (!isClear(fx, fy, fz, rf, c, rules.Fruit__Spacing)) continue;

                const mark = rng.chance(rules.Fruit__MarkShare) ? Na__VegBuild__TREE_FRUIT_MARK : 0;
                placed = {
                    x : fx, y : fy, z : fz, r : rf,
                    mx : c.mx, my : c.my, mz : c.mz,
                    polar, noCusps : true, ink : true,
                    lodR : rf * rules.Fruit__LodShare,
                    mark, markAt : rng.next(),
                    host : c, hx : pick.hx, hz : pick.hz
                };
                fruits.push(placed);
                break;
            }
            if (!placed) break;

            // FRUITING SPUR PAIR | A twin fruit tucked beside its partner on the same cluster
            if (fruits.length < count && rng.chance(rules.Fruit__ClusterShare)) {
                const rf2  = rng.range(rules.Fruit__RadiusMinMm, rules.Fruit__RadiusMaxMm) / 1000;
                const sign = rng.chance(0.5) ? 1 : -1;
                const hl   = Math.hypot(placed.hx, placed.hz) || 1;
                const px   = -placed.hz / hl * sign;
                const pz   =  placed.hx / hl * sign;
                const sep  = (placed.r + rf2) * rng.range(1.04, 1.22);
                const fx2  = placed.x + px * sep;
                const fy2  = placed.y + rng.range(-0.50, 0.45) * rf2;
                const fz2  = placed.z + pz * sep;
                if (isClear(fx2, fy2, fz2, rf2, placed.host, 0.92)) {
                    const mark2 = rng.chance(rules.Fruit__MarkShare) ? Na__VegBuild__TREE_FRUIT_MARK : 0;
                    fruits.push({
                        x : fx2, y : fy2, z : fz2, r : rf2,
                        mx : placed.mx, my : placed.my, mz : placed.mz,
                        polar, noCusps : true, ink : true,
                        lodR : rf2 * rules.Fruit__LodShare,
                        mark : mark2, markAt : rng.next()
                    });
                }
            }
        }
        return fruits;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Single-Trunk Canopy Tree (Orchard Fruit or Ornamental Tree)
    // ------------------------------------------------------------
    // CanopyTree version 1 (v1.3.0): Apple Tree (Spreading), Pear Tree (Pyramidal) and
    // Plum Tree (Goblet), with tapering trunk, root flare, primary scaffold boughs, forked
    // secondary branches, underside foliage wrap and optional inked orchard fruit.
    // ------------------------------------------------------------
    function Na__VegBuild__CanopyTree(recipe, plop, factors) {
        const rng   = Na__VegRand__Create(plop.seed);
        const { a, b, h, widthM, depthM, highM } = Na__VegBuild__SizeOf(rng, recipe, plop);
        const rules = recipe.Asset__Tree;
        const base  = h * rules.Tree__CanopyBaseShare;

        const masses = Na__VegBuild__MassesCrown(rng, a, b, h, base, rules.Tree__CrownShape, recipe.Asset__Masses);
        const leaves = Na__VegBuild__ScatterTreeClumps(rng, masses, recipe, factors, rules.Tree__UndersideReach);
        const fruits = Na__VegBuild__ScatterFruit(rng, masses, leaves, recipe.Asset__Fruit, h, base);
        const nubs   = Na__VegBuild__ScatterNubs(rng, leaves, recipe, factors).filter((nb) => !fruits.some((fr) => {
            const dx = nb.x - fr.x, dy = nb.y - fr.y, dz = nb.z - fr.z, reach = fr.r + nb.r * 0.90;
            return dx * dx + dy * dy + dz * dz < reach * reach;
        }));
        const tufts  = Na__VegBuild__BuildTufts(rng, recipe, a, b);
        const wood   = Na__VegBuild__BuildTreeWood(rng, masses, rules, h, base);

        const clumps = leaves.concat(fruits);
        Na__VegBuild__FitBlades(wood, Na__VegBuild__FitAhead([masses, clumps, nubs], a, b, h));
        return Na__VegBuild__Assemble(rng, recipe, plop, factors, {
            masses, clumps, nubs,
            blades      : tufts.concat(wood),
            a, b, h, widthM, depthM, highM,
            marked      : fruits.length > 0,
            bladesUnder : true
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Landscape Deciduous Trees and Evergreen Conifers (v1.4.0)
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Landscape Tree and Conifer Constants
    // ------------------------------------------------------------
    const Na__VegBuild__LAND_BOUGH_TAPER  = 0.34;                              // <-- Landscape primary bough tip width share
    const Na__VegBuild__LAND_SUB_WIDTH    = 0.56;                              // <-- Secondary limb width as a share of parent bough
    const Na__VegBuild__LAND_SUB_TAPER    = 0.36;
    const Na__VegBuild__PINE_BOUGH_TAPER  = 0.38;
    const Na__VegBuild__PAD_CLUMP_TRIES   = 22;
    // ------------------------------------------------------------


    // HELPER FUNCTION | Horizon-Aligned Polar Profile for Conifer Pads, Spires and Weeping Drapes
    // ------------------------------------------------------------
    // Keeps the same hand-drawn revision-cloud arc chain as FillPolar while orienting flatness
    // to world horizon (angle 0 right, pi/2 up) so Scots Pine umbrella plates, Norway Spruce
    // layered bough fans, pointed spire tips and weeping Silver Birch clusters read consistently
    // from every orbit azimuth around 360 degrees.
    // ------------------------------------------------------------
    function Na__VegBuild__FillOrientedPolar(rng, table, base, N, radiusM, rules) {
        const TAU = Na__VegBuild__TAU;
        const widths = [];
        let total = 0;
        while (total < TAU && widths.length < 128) {
            const chord = rng.skew(rules.chordMinM, rules.chordMaxM, rules.skew);
            const w = Math.max(chord / radiusM, 0.16);
            widths.push(w);
            total += w;
        }
        const closeUp = TAU / total;

        const arcs = [];
        let at = 0;
        let meanHeight = 0;
        for (let k = 0; k < widths.length; k++) {
            const w = widths[k] * closeUp;
            const height = w * rules.depth * rng.range(0.58, 1.30);
            arcs.push({
                start  : at,
                width  : w,
                height,
                lean   : rng.range(0.72, 1.36),
                tipped : rng.chance(rules.tipShare)
            });
            at += w;
            meanHeight += height * w;
        }
        meanHeight /= TAU;

        const offset     = rng.angle();
        const gentleTilt = rng.range(-0.12, 0.12);
        const axisFlat   = rules.axisFlat || 0;
        const flatBottom = rules.flatBottom || 0;
        const spireCone  = rules.spireCone || 0;
        const w3         = (rules.wobble || 0.02) * rng.range(0.4, 1.0);
        const p3         = rng.angle();

        let min = Infinity, max = -Infinity;
        for (let k = 0; k < N; k++) {
            const raw = (TAU * k) / N;
            let angle = raw - offset;
            angle -= Math.floor(angle / TAU) * TAU;

            let index = 0;
            while (index < arcs.length - 1 && angle >= arcs[index + 1].start) index++;

            const arc = arcs[index];
            const t   = Math.min(1, Math.max(0, (angle - arc.start) / arc.width));
            const x   = 2 * Math.pow(t, arc.lean) - 1;
            const bump = arc.tipped
                ? Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 1.22)), 1.15)
                : Math.sqrt(Math.max(0, 1 - x * x));

            const a = raw - gentleTilt;
            const s = Math.sin(a), c = Math.cos(a);
            let f = 1 - meanHeight * 0.5
                + arc.height * bump
                + axisFlat * Math.cos(2 * a)
                + w3 * Math.cos(3 * raw + p3);

            if (flatBottom > 0 && s < 0) {
                f -= flatBottom * s * s;
            }
            if (spireCone > 0) {
                const apex = Math.max(0, s);
                f -= spireCone * apex * (c * c);
                f += spireCone * 0.62 * apex * apex * apex * apex;
            }
            f = Math.max(0.46, Math.min(1.52, f));

            table[base + k] = f;
            if (f < min) min = f;
            if (f > max) max = f;
        }
        const cusps = [];
        for (let k = 0; k < arcs.length; k++) {
            cusps.push((arcs[k].start + offset) % TAU);
        }
        return { min, max, cusps };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Mass Polar Rules Derived from Asset__Masses with Orientation
    // ------------------------------------------------------------
    function Na__VegBuild__OrientedMassPolar(recipe, factors, axisFlat, flatBottom, spireCone) {
        const m = recipe.Asset__Masses;
        return {
            chordMinM  : (m.Masses__ScallopChordMinMm / 1000) * factors.scallop,
            chordMaxM  : (m.Masses__ScallopChordMaxMm / 1000) * factors.scallop,
            depth      : m.Masses__ScallopDepth,
            skew       : m.Masses__ScallopSkew,
            tipShare   : m.Masses__TipShare,
            ellipse    : 0.03,
            wobble     : 0.015,
            axisFlat   : axisFlat || 0,
            flatBottom : flatBottom || 0,
            spireCone  : spireCone || 0
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Clump Polar Rules with Orientation
    // ------------------------------------------------------------
    function Na__VegBuild__OrientedClumpPolar(rM, recipe, axisFlat, flatBottom, spireCone, tipBoost) {
        const c = recipe.Asset__Clumps;
        return {
            chordMinM  : rM * 0.85,
            chordMaxM  : rM * 1.85,
            depth      : c.Clumps__ScallopDepth,
            skew       : 1.0,
            tipShare   : Math.min(0.92, c.Clumps__TipShare + (tipBoost || 0)),
            ellipse    : c.Clumps__Ellipse,
            wobble     : c.Clumps__Wobble,
            axisFlat   : axisFlat || 0,
            flatBottom : flatBottom || 0,
            spireCone  : spireCone || 0
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Masses of a Silver Birch (Airy Graceful Ascending-Weeping Crown)
    // ------------------------------------------------------------
    function Na__VegBuild__MassesBirch(rng, a, b, h, base, rules, recipe, factors) {
        const masses   = [];
        const count    = rng.int(recipe.Asset__Masses.Masses__CountMin, recipe.Asset__Masses.Masses__CountMax);
        const span     = Math.max(0.2, h - base);
        const wide     = Math.max(a, b);
        const openness = rules.Tree__CrownOpenness !== undefined ? rules.Tree__CrownOpenness : 0.48;
        const flat     = rules.Tree__Flatness !== undefined ? rules.Tree__Flatness : -0.16;
        const mPolar   = flat !== 0 ? Na__VegBuild__OrientedMassPolar(recipe, factors, flat * 0.65, 0, 0) : null;
        const start    = rng.angle();

        // DELICATE FEATHERY SUMMIT | Slender asymmetric birch apex, never a heavy dome
        const peakR = Math.min(span * 0.14, wide * 0.34) * rng.range(0.84, 1.04);
        masses.push({
            x : rng.range(-0.18, 0.18) * a,
            y : h - peakR * rng.range(0.96, 1.05),
            z : rng.range(-0.18, 0.18) * b,
            r : peakR,
            polar : Na__VegBuild__OrientedMassPolar(recipe, factors, Math.min(-0.12, flat * 0.75), 0, 0.14)
        });

        // SLENDER UPPER-MID CORE | Prevents awkward pinhole through upper middle while keeping lower fork open
        const heartR = Math.min(span * 0.19, wide * 0.38) * rng.range(0.84, 0.98);
        masses.push({
            x : rng.range(-0.10, 0.10) * a,
            y : base + span * rng.range(0.56, 0.64),
            z : rng.range(-0.10, 0.10) * b,
            r : heartR,
            polar : mPolar
        });

        // LOWER-MID INNER BRIDGE | Keeps centre lightly veiled on Young without filling the open lower V-fork
        const lowBridgeR = Math.min(span * 0.15, wide * 0.32) * rng.range(0.82, 0.96);
        masses.push({
            x : rng.range(-0.12, 0.12) * a,
            y : base + span * rng.range(0.32, 0.40),
            z : rng.range(-0.12, 0.12) * b,
            r : lowBridgeR,
            polar : mPolar
        });

        // GRACEFUL AIRY CASCADING SUB-CLUSTERS | Separate feathery tiers with organic light bays
        const rest = Math.max(0, count - 3);
        const big  = Math.min(span * 0.16, wide * 0.35);
        for (let k = 0; k < rest; k++) {
            const t   = (k + 0.35) / Math.max(1, rest);
            const az  = start + Na__VegBuild__TAU * k * 1.618034 + rng.range(-0.28, 0.28);
            const up  = 0.12 + 0.74 * t + rng.range(-0.04, 0.04);
            // Tapered airy birch silhouette: widest around lower-mid (up ~ 0.35), tapering gracefully up
            const env = Math.pow(Math.sin(Math.PI * (0.12 + 0.80 * up)), 0.72) * (1.12 - 0.38 * up);
            const r   = big * rng.range(0.60, 0.88) * (1.06 - 0.26 * up);
            const out = Math.min(1.06, Math.max(0.42, env * rng.range(0.76 + openness * 0.18, 1.08)));
            masses.push({
                x : Math.cos(az) * Math.max(0.06, a - r * 0.60) * out,
                y : base + r * 0.92 + Math.max(0, span - r * 1.92) * up,
                z : Math.sin(az) * Math.max(0.06, b - r * 0.60) * out,
                r,
                polar : mPolar
            });
        }
        return masses;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Masses of an English Oak (Monumental Multi-Lobed Billowing Dome)
    // ------------------------------------------------------------
    function Na__VegBuild__MassesOak(rng, a, b, h, base, rules, recipe, factors) {
        const masses = [];
        const count  = rng.int(recipe.Asset__Masses.Masses__CountMin, recipe.Asset__Masses.Masses__CountMax);
        const span   = Math.max(0.2, h - base);
        const wide   = Math.max(a, b);
        const flat   = rules.Tree__Flatness !== undefined ? rules.Tree__Flatness : 0.10;
        const mPolar = flat !== 0 ? Na__VegBuild__OrientedMassPolar(recipe, factors, flat * 0.85, flat > 0 ? 0.06 : 0, 0) : null;
        const start  = rng.angle();
        const big    = Math.min(span * 0.44, wide * 0.44);

        // HEART MASS | Seals the deep centre of the crown
        const heartR = big * rng.range(0.74, 0.86);
        masses.push({
            x : rng.range(-0.10, 0.10) * a,
            y : base + span * rng.range(0.44, 0.52),
            z : rng.range(-0.10, 0.10) * b,
            r : heartR,
            polar : mPolar
        });

        // THREE STATELY SUMMIT BILLOWS | Broad rolling cohesive oak dome without pie-slice notches
        for (let c = 0; c < 3; c++) {
            const az = start + (Na__VegBuild__TAU * c) / 3 + rng.range(-0.32, 0.32);
            const r  = big * rng.range(0.58, 0.72);
            const peakDip = (c === 0) ? rng.range(0.95, 1.02) : rng.range(1.01, 1.12);
            masses.push({
                x : Math.cos(az) * a * rng.range(0.20, 0.40),
                y : h - r * peakDip,
                z : Math.sin(az) * b * rng.range(0.20, 0.40),
                r,
                polar : mPolar
            });
        }

        // SHOULDER AND OUTER CLOUD LOBES | Balanced 360-degree muscular oak shoulders + upper billows
        const rest = Math.max(0, count - 4);
        const lowCount = Math.ceil(rest * 0.58);
        for (let k = 0; k < rest; k++) {
            const isLow = k < lowCount;
            const slot  = isLow ? k : (k - lowCount);
            const total = isLow ? lowCount : Math.max(1, rest - lowCount);
            const az    = start + (isLow ? 0 : Math.PI / total) + (Na__VegBuild__TAU * slot) / total + rng.range(-0.28, 0.28);
            const up    = isLow ? rng.range(0.14, 0.36) : rng.range(0.52, 0.76);
            const env   = isLow ? rng.range(0.78, 1.02) : rng.range(0.62, 0.86);
            const r     = big * rng.range(0.46, 0.62) * (isLow ? 1.04 : 0.92);
            masses.push({
                x : Math.cos(az) * Math.max(0.05, a - r * 0.72) * env,
                y : base + r * 0.56 + Math.max(0, span - r * 1.56) * up,
                z : Math.sin(az) * Math.max(0.05, b - r * 0.72) * env,
                r,
                polar : mPolar
            });
        }
        return masses;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Weeping Outer Birch Foliage Curtains (Delicate Pendulous Drapes)
    // ------------------------------------------------------------
    function Na__VegBuild__AddBirchWeep(rng, masses, clumps, rules, recipe, base, span, a) {
        const weep = rules.Tree__WeepShare || 0;
        if (weep <= 0 || clumps.length === 0) return [];
        const flat   = rules.Tree__Flatness !== undefined ? rules.Tree__Flatness : -0.18;
        const drapes = [];
        const minY   = base * 0.96;

        for (let i = 0; i < clumps.length; i++) {
            const c = clumps[i];
            if (c.y < base + span * 0.18 || c.y > base + span * 0.86) continue;
            const horiz = Math.hypot(c.x, c.z);
            if (horiz < a * 0.50) continue;
            if (!rng.chance(weep * 0.40)) continue;

            const nx  = c.x / (horiz || 1), nz = c.z / (horiz || 1);
            const len = rng.chance(weep * 0.58) ? 2 : 1;
            let px = c.x, py = c.y, pz = c.z, pr = c.r;
            for (let step = 0; step < len; step++) {
                const rd = pr * rng.range(0.66, 0.82);
                const dx = px + nx * rd * rng.range(0.14, 0.34) + rng.range(-0.16, 0.16) * rd;
                const dy = py - pr * rng.range(0.84, 1.12) - rd * 0.34;
                const dz = pz + nz * rd * rng.range(0.14, 0.34) + rng.range(-0.16, 0.16) * rd;
                if (dy < minY) break;

                let blocked = false;
                for (let j = 0; j < masses.length; j++) {
                    const o = masses[j];
                    const ox = dx - o.x, oy = dy - o.y, oz = dz - o.z;
                    if (ox * ox + oy * oy + oz * oz < (o.r * 0.82) * (o.r * 0.82)) { blocked = true; break; }
                }
                if (blocked) break;

                drapes.push({
                    x : dx, y : dy, z : dz, r : rd,
                    mx : c.mx, my : c.my, mz : c.mz,
                    polar : Na__VegBuild__OrientedClumpPolar(rd, recipe, Math.min(-0.14, flat), 0, 0, 0.16)
                });
                px = dx; py = dy; pz = dz; pr = rd;
            }
        }
        return drapes;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Silver Birch Wood: Slender White Lenticel Trunk and Visible Ascending Forks
    // ------------------------------------------------------------
    function Na__VegBuild__BuildBirchWood(rng, masses, rules, h, base) {
        const wood      = [];
        const span      = Math.max(0.2, h - base);
        const trunkW    = rng.range(rules.Tree__TrunkWidthMinMm, rules.Tree__TrunkWidthMaxMm) / 1000;
        const trunkWEnd = trunkW * rules.Tree__TrunkTaper;
        const trunkTopY = base + span * rules.Tree__CentralLeaderShare;
        const leanAz    = rng.angle();
        const leanMag   = base * rules.Tree__TrunkLeanShare * rng.range(0.55, 1.0);
        const leanX     = Math.cos(leanAz) * leanMag;
        const leanZ     = Math.sin(leanAz) * leanMag;
        const bowX      = -Math.sin(leanAz) * leanMag * rng.range(-0.65, 0.65);
        const bowZ      =  Math.cos(leanAz) * leanMag * rng.range(-0.65, 0.65);

        const trunkP = [
            0, 0, 0,
            leanX * 0.24 + bowX * 0.65, trunkTopY * 0.34, leanZ * 0.24 + bowZ * 0.65,
            leanX * 0.78 - bowX * 0.45, trunkTopY * 0.68, leanZ * 0.78 - bowZ * 0.45,
            leanX, trunkTopY, leanZ
        ];
        const barkStyle = rules.Tree__BarkStyle === 'Birch' ? 'birch' : null;
        wood.push({
            p         : trunkP,
            w         : trunkW,
            wEnd      : trunkWEnd,
            stem      : true,
            flare     : rules.Tree__TrunkFlare,
            flareH    : 0.18,
            bark      : barkStyle ? 0 : (rules.Tree__BarkLines || 0),
            barkStyle : barkStyle,
            barkSeed  : rng.range(1.0, 97.0)
        });

        // VISIBLE GRACEFUL ASCENDING FORKS | Emerge clearly below the lower skirt so the slender Y-forks read
        const around = masses.slice(3).sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x));
        if (around.length === 0) around.push(masses[0]);
        const boughCount = rng.int(rules.Tree__BoughsCountMin, rules.Tree__BoughsCountMax);
        const firstIdx   = rng.int(0, around.length - 1);
        const lowForkY   = base * rng.range(0.62, 0.74);
        const lowForkT   = Math.min(0.66, Math.max(0.22, lowForkY / trunkTopY));

        for (let k = 0; k < boughCount; k++) {
            const target = around[(firstIdx + Math.floor((k * around.length) / boughCount)) % around.length];
            const isLow  = k < 3;
            const tierF  = k / Math.max(1, boughCount - 1);
            const tStart = isLow
                ? Math.min(0.66, Math.max(0.24, lowForkT * rng.range(0.92, 1.12)))
                : Math.min(0.84, Math.max(lowForkT + 0.08, lowForkT + tierF * (0.82 - lowForkT)));
            const startPt  = Na__VegBuild__BladeAt(trunkP, tStart);
            const trunkAtT = trunkW + (trunkWEnd - trunkW) * tStart;
            const boughW   = trunkAtT * rules.Tree__BoughWidthShare * rng.range(0.88, 1.12);
            const boughEnd = boughW * Na__VegBuild__LAND_BOUGH_TAPER;

            // Arc gracefully outward and upward beneath the lower canopy clusters into their underside
            const tx = target.x * rng.range(0.56, 0.74);
            const ty = isLow
                ? Math.max(startPt.y + base * 0.24, Math.min(base + span * 0.24, target.y - target.r * 0.16))
                : Math.max(startPt.y + 0.28, Math.min(target.y - target.r * 0.16, base + span * (0.26 + 0.50 * tierF)));
            const tz = target.z * rng.range(0.56, 0.74);
            const dx = tx - startPt.x, dy = ty - startPt.y, dz = tz - startPt.z;
            const sway = rng.range(-0.10, 0.10);

            const boughP = [
                startPt.x, startPt.y, startPt.z,
                startPt.x + dx * 0.22, startPt.y + dy * 0.48, startPt.z + dz * 0.22,
                startPt.x + dx * 0.68 - dz * sway, startPt.y + dy * 0.80, startPt.z + dz * 0.68 + dx * sway,
                tx, ty, tz
            ];
            wood.push({
                p : boughP, w : boughW, wEnd : boughEnd,
                stem : true, flare : 0, flareH : 0, bark : 0,
                barkStyle : isLow ? barkStyle : null,
                barkSeed  : rng.range(1.0, 97.0)
            });

            if (rng.chance(rules.Tree__SubBranchShare) && around.length > 1) {
                const tFork  = rng.range(0.32, 0.50);
                const forkPt = Na__VegBuild__BladeAt(boughP, tFork);
                const step   = rng.chance(0.5) ? 1 : around.length - 1;
                const nbr    = around[(around.indexOf(target) + step) % around.length];
                const ox     = nbr.x * rng.range(0.48, 0.64);
                const oy     = Math.max(forkPt.y + 0.18, Math.min(nbr.y - nbr.r * 0.18, ty + span * 0.08));
                const oz     = nbr.z * rng.range(0.48, 0.64);
                const subW   = (boughW + (boughEnd - boughW) * tFork) * Na__VegBuild__LAND_SUB_WIDTH;
                wood.push({
                    p : [
                        forkPt.x, forkPt.y, forkPt.z,
                        forkPt.x + (ox - forkPt.x) * 0.26, forkPt.y + (oy - forkPt.y) * 0.50, forkPt.z + (oz - forkPt.z) * 0.26,
                        forkPt.x + (ox - forkPt.x) * 0.68, forkPt.y + (oy - forkPt.y) * 0.84, forkPt.z + (oz - forkPt.z) * 0.68,
                        ox, oy, oz
                    ],
                    w : subW, wEnd : subW * Na__VegBuild__LAND_SUB_TAPER,
                    stem : true, flare : 0, flareH : 0, bark : 0
                });
            }
        }
        return wood;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | English Oak Wood: Buttressed Trunk and Gnarled Spreading Scaffold Boughs
    // ------------------------------------------------------------
    function Na__VegBuild__BuildOakWood(rng, masses, rules, h, base) {
        const wood      = [];
        const span      = Math.max(0.2, h - base);
        const gnarl     = rules.Tree__BoughGnarl !== undefined ? rules.Tree__BoughGnarl : 0.55;
        const trunkW    = rng.range(rules.Tree__TrunkWidthMinMm, rules.Tree__TrunkWidthMaxMm) / 1000;
        const trunkWEnd = trunkW * rules.Tree__TrunkTaper;
        const crotchY   = base * rng.range(0.76, 0.86);
        const trunkTopY = Math.max(crotchY + 0.20, base + span * rules.Tree__CentralLeaderShare);
        const leanAz    = rng.angle();
        const leanMag   = base * rules.Tree__TrunkLeanShare * rng.range(0.45, 1.0);
        const leanX     = Math.cos(leanAz) * leanMag;
        const leanZ     = Math.sin(leanAz) * leanMag;
        const bowX      = -Math.sin(leanAz) * leanMag * rng.range(-0.55, 0.55);
        const bowZ      =  Math.cos(leanAz) * leanMag * rng.range(-0.55, 0.55);

        const trunkP = [
            0, 0, 0,
            leanX * 0.28 + bowX * 0.50, trunkTopY * 0.34, leanZ * 0.28 + bowZ * 0.50,
            leanX * 0.78 - bowX * 0.35, trunkTopY * 0.68, leanZ * 0.78 - bowZ * 0.35,
            leanX, trunkTopY, leanZ
        ];
        const barkLines = rules.Tree__BarkLines !== undefined ? rules.Tree__BarkLines : 2;
        wood.push({
            p      : trunkP,
            w      : trunkW,
            wEnd   : trunkWEnd,
            stem   : true,
            flare  : rules.Tree__TrunkFlare,
            flareH : 0.28,
            bark   : barkLines
        });

        // LOWER SHOULDER MASSES FIRST | Wide horizontal sweeping oak scaffold boughs
        const around = masses.slice(4).sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x));
        if (around.length === 0) around.push(masses[0]);
        const boughCount = rng.int(rules.Tree__BoughsCountMin, rules.Tree__BoughsCountMax);
        const firstIdx   = rng.int(0, around.length - 1);
        const crotchT    = Math.min(0.92, Math.max(0.48, crotchY / trunkTopY));

        for (let k = 0; k < boughCount; k++) {
            const target   = around[(firstIdx + Math.floor((k * around.length) / boughCount)) % around.length];
            const tStart   = Math.min(0.92, Math.max(0.50, crotchT * rng.range(0.86, 1.04)));
            const startPt  = Na__VegBuild__BladeAt(trunkP, tStart);
            const trunkAtT = trunkW + (trunkWEnd - trunkW) * tStart;
            const boughW   = trunkAtT * rules.Tree__BoughWidthShare * rng.range(0.88, 1.14);
            const boughEnd = boughW * Na__VegBuild__LAND_BOUGH_TAPER;

            // Wide sweeping horizontal-to-rising oak scaffold bough anchored inside shoulder underside
            const tx = target.x * rng.range(0.60, 0.78);
            const ty = Math.max(startPt.y + 0.22, Math.min(base + span * 0.14, target.y - target.r * rng.range(0.28, 0.44)));
            const tz = target.z * rng.range(0.60, 0.78);
            const dx = tx - startPt.x, dy = ty - startPt.y, dz = tz - startPt.z;
            const crankLat = rng.range(-0.22, 0.22) * gnarl;
            const elbowDip = rng.range(0.08, 0.22) * gnarl;

            const boughP = [
                startPt.x, startPt.y, startPt.z,
                startPt.x + dx * 0.36 + dz * crankLat * 0.5, startPt.y + dy * (0.34 + elbowDip * 0.3), startPt.z + dz * 0.36 - dx * crankLat * 0.5,
                startPt.x + dx * 0.72 - dz * crankLat, startPt.y + dy * (0.58 - elbowDip), startPt.z + dz * 0.72 + dx * crankLat,
                tx, ty, tz
            ];
            wood.push({
                p : boughP, w : boughW, wEnd : boughEnd,
                stem : true, flare : 0, flareH : 0, bark : 0
            });

            if (rng.chance(rules.Tree__SubBranchShare) && around.length > 1) {
                const tFork  = rng.range(0.36, 0.56);
                const forkPt = Na__VegBuild__BladeAt(boughP, tFork);
                const step   = rng.chance(0.5) ? 1 : around.length - 1;
                const nbr    = around[(around.indexOf(target) + step) % around.length];
                const ox     = nbr.x * rng.range(0.50, 0.68);
                const oy     = Math.max(forkPt.y + 0.14, Math.min(base + span * 0.12, nbr.y - nbr.r * rng.range(0.26, 0.44)));
                const oz     = nbr.z * rng.range(0.50, 0.68);
                const subW   = (boughW + (boughEnd - boughW) * tFork) * Na__VegBuild__LAND_SUB_WIDTH;
                wood.push({
                    p : [
                        forkPt.x, forkPt.y, forkPt.z,
                        forkPt.x + (ox - forkPt.x) * 0.34, forkPt.y + (oy - forkPt.y) * 0.44, forkPt.z + (oz - forkPt.z) * 0.34,
                        forkPt.x + (ox - forkPt.x) * 0.70, forkPt.y + (oy - forkPt.y) * 0.76, forkPt.z + (oz - forkPt.z) * 0.70,
                        ox, oy, oz
                    ],
                    w : subW, wEnd : subW * Na__VegBuild__LAND_SUB_TAPER,
                    stem : true, flare : 0, flareH : 0, bark : 0
                });
            }
        }
        return wood;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Masses of a European Ash (Lofty Airy High-Domed Cathedral Crown)
    // ------------------------------------------------------------
    // Taller, lighter and higher-domed than an English Oak, yet broader and grander than a Silver
    // Birch: steeply ascending crown shoulders carrying airy dappled pinnate-leaf billows with soft
    // light bays and a noble rounded-oval summit.
    // ------------------------------------------------------------
    function Na__VegBuild__MassesAsh(rng, a, b, h, base, rules, recipe, factors) {
        const masses   = [];
        const count    = rng.int(recipe.Asset__Masses.Masses__CountMin, recipe.Asset__Masses.Masses__CountMax);
        const span     = Math.max(0.2, h - base);
        const wide     = Math.max(a, b);
        const openness = rules.Tree__CrownOpenness !== undefined ? rules.Tree__CrownOpenness : 0.34;
        const flat     = rules.Tree__Flatness !== undefined ? rules.Tree__Flatness : 0.04;
        const mPolar   = flat !== 0 ? Na__VegBuild__OrientedMassPolar(recipe, factors, flat * 0.70, 0, 0) : null;
        const start    = rng.angle();
        const big      = Math.min(span * 0.32, wide * 0.48);

        // LOFTY SUMMIT DOME | High graceful ash crown peak, softly off-centre
        const peakR = big * rng.range(0.70, 0.82);
        masses.push({
            x : rng.range(-0.12, 0.12) * a,
            y : h - peakR * rng.range(0.95, 1.02),
            z : rng.range(-0.12, 0.12) * b,
            r : peakR,
            polar : mPolar
        });

        // UPPER-MID HEART | Unifies the lofty dome
        const heartR = big * rng.range(0.68, 0.80);
        masses.push({
            x : rng.range(-0.08, 0.08) * a,
            y : base + span * rng.range(0.58, 0.66),
            z : rng.range(-0.08, 0.08) * b,
            r : heartR,
            polar : mPolar
        });

        // LOWER-MID CHALICE HEART | Bridges lower and upper ash tiers so no seed ever splits into floating islands
        const lowHeartR = big * rng.range(0.62, 0.72);
        masses.push({
            x : rng.range(-0.08, 0.08) * a,
            y : base + span * rng.range(0.34, 0.42),
            z : rng.range(-0.08, 0.08) * b,
            r : lowHeartR,
            polar : mPolar
        });

        // THREE HIGH SHOULDER BILLOWS | Even 120-deg upper dome shoulders prevent lopsided notches from any viewing angle
        for (let c = 0; c < 3; c++) {
            const az = start + (Na__VegBuild__TAU * c) / 3 + rng.range(-0.28, 0.28);
            const r  = big * rng.range(0.58, 0.70);
            masses.push({
                x : Math.cos(az) * a * rng.range(0.32, 0.54),
                y : h - r * rng.range(1.10, 1.28),
                z : Math.sin(az) * b * rng.range(0.32, 0.54),
                r,
                polar : mPolar
            });
        }

        // ASCENDING AIRY MID-WAIST AND LOWER CHALICE CLUSTERS | Lofty upright oval with soft light bays, never hollow notches
        const rest     = Math.max(0, count - 6);
        const lowCount = Math.floor(rest * 0.48);
        for (let k = 0; k < rest; k++) {
            const isLow = k < lowCount;
            const slot  = isLow ? k : (k - lowCount);
            const total = isLow ? lowCount : Math.max(1, rest - lowCount);
            const az    = start + (isLow ? 0.35 : Math.PI / total + 0.35) + (Na__VegBuild__TAU * slot) / total + rng.range(-0.22, 0.22);
            const up    = isLow ? rng.range(0.18, 0.34) : rng.range(0.42, 0.66);
            const env   = isLow
                ? rng.range(0.64 + openness * 0.08, 0.86)
                : rng.range(0.72 + openness * 0.08, 0.96);
            const r     = big * rng.range(0.52, 0.66) * (isLow ? 0.96 : 1.02);
            masses.push({
                x : Math.cos(az) * Math.max(0.06, a - r * 0.66) * env,
                y : base + r * 0.70 + Math.max(0, span - r * 1.66) * up,
                z : Math.sin(az) * Math.max(0.06, b - r * 0.66) * env,
                r,
                polar : mPolar
            });
        }
        return masses;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | European Ash Wood: Tall Straight Trunk and Ascending Cathedral-Arch Limbs
    // ------------------------------------------------------------
    function Na__VegBuild__BuildAshWood(rng, masses, rules, h, base) {
        const wood      = [];
        const span      = Math.max(0.2, h - base);
        const trunkW    = rng.range(rules.Tree__TrunkWidthMinMm, rules.Tree__TrunkWidthMaxMm) / 1000;
        const trunkWEnd = trunkW * rules.Tree__TrunkTaper;
        const crotchY   = base * rng.range(0.74, 0.85);
        const trunkTopY = Math.max(crotchY + 0.35, base + span * rules.Tree__CentralLeaderShare);
        const leanAz    = rng.angle();
        const leanMag   = base * rules.Tree__TrunkLeanShare * rng.range(0.40, 1.0);
        const leanX     = Math.cos(leanAz) * leanMag;
        const leanZ     = Math.sin(leanAz) * leanMag;
        const bowX      = -Math.sin(leanAz) * leanMag * rng.range(-0.50, 0.50);
        const bowZ      =  Math.cos(leanAz) * leanMag * rng.range(-0.50, 0.50);

        const trunkP = [
            0, 0, 0,
            leanX * 0.25 + bowX * 0.45, trunkTopY * 0.34, leanZ * 0.25 + bowZ * 0.45,
            leanX * 0.76 - bowX * 0.30, trunkTopY * 0.68, leanZ * 0.76 - bowZ * 0.30,
            leanX, trunkTopY, leanZ
        ];
        const barkLines = rules.Tree__BarkLines !== undefined ? rules.Tree__BarkLines : 1;
        wood.push({
            p      : trunkP,
            w      : trunkW,
            wEnd   : trunkWEnd,
            stem   : true,
            flare  : rules.Tree__TrunkFlare,
            flareH : 0.22,
            bark   : barkLines
        });

        // ASCENDING LYRE-ARCHED PRIMARY BOUGHS | Rise steeply in a graceful chalice then sweep out & slightly up
        const around = masses.slice(6).sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x));
        if (around.length === 0) around.push(masses[0]);
        const boughCount = rng.int(rules.Tree__BoughsCountMin, rules.Tree__BoughsCountMax);
        const firstIdx   = rng.int(0, around.length - 1);
        const crotchT    = Math.min(0.84, Math.max(0.38, crotchY / trunkTopY));

        for (let k = 0; k < boughCount; k++) {
            const target   = around[(firstIdx + Math.floor((k * around.length) / boughCount)) % around.length];
            const isLow    = k < 3;
            const tStart   = isLow
                ? Math.min(0.82, Math.max(0.40, crotchT * rng.range(0.88, 1.04)))
                : Math.min(0.90, Math.max(crotchT + 0.04, crotchT + ((k - 2) / Math.max(1, boughCount - 2)) * (0.86 - crotchT)));
            const startPt  = Na__VegBuild__BladeAt(trunkP, tStart);
            const trunkAtT = trunkW + (trunkWEnd - trunkW) * tStart;
            const boughW   = trunkAtT * rules.Tree__BoughWidthShare * rng.range(0.88, 1.12);
            const boughEnd = boughW * Na__VegBuild__LAND_BOUGH_TAPER;

            // Anchor cleanly inside the lower-inner underside of its ascending crown cluster
            const tx = target.x * rng.range(0.56, 0.72);
            const ty = Math.max(startPt.y + base * 0.28, Math.min(base + span * 0.26, target.y - target.r * rng.range(0.24, 0.40)));
            const tz = target.z * rng.range(0.56, 0.72);
            const dx = tx - startPt.x, dy = ty - startPt.y, dz = tz - startPt.z;
            const sway = rng.range(-0.10, 0.10);

            // Graceful ascending ash curve: steep proud chalice rise, sweeping outward, slight upward lift at tip
            const boughP = [
                startPt.x, startPt.y, startPt.z,
                startPt.x + dx * 0.22, startPt.y + dy * 0.48, startPt.z + dz * 0.22,
                startPt.x + dx * 0.68 - dz * sway, startPt.y + dy * 0.72, startPt.z + dz * 0.68 + dx * sway,
                tx, ty, tz
            ];
            wood.push({
                p : boughP, w : boughW, wEnd : boughEnd,
                stem : true, flare : 0, flareH : 0, bark : 0
            });

            if (rng.chance(rules.Tree__SubBranchShare) && around.length > 1) {
                const tFork  = rng.range(0.36, 0.56);
                const forkPt = Na__VegBuild__BladeAt(boughP, tFork);
                const step   = rng.chance(0.5) ? 1 : around.length - 1;
                const nbr    = around[(around.indexOf(target) + step) % around.length];
                const ox     = nbr.x * rng.range(0.48, 0.64);
                const oy     = Math.max(forkPt.y + 0.20, Math.min(base + span * 0.24, nbr.y - nbr.r * rng.range(0.22, 0.38)));
                const oz     = nbr.z * rng.range(0.48, 0.64);
                const subW   = (boughW + (boughEnd - boughW) * tFork) * Na__VegBuild__LAND_SUB_WIDTH;
                wood.push({
                    p : [
                        forkPt.x, forkPt.y, forkPt.z,
                        forkPt.x + (ox - forkPt.x) * 0.26, forkPt.y + (oy - forkPt.y) * 0.50, forkPt.z + (oz - forkPt.z) * 0.26,
                        forkPt.x + (ox - forkPt.x) * 0.68, forkPt.y + (oy - forkPt.y) * 0.80, forkPt.z + (oz - forkPt.z) * 0.68,
                        ox, oy, oz
                    ],
                    w : subW, wEnd : subW * Na__VegBuild__LAND_SUB_TAPER,
                    stem : true, flare : 0, flareH : 0, bark : 0
                });
            }
        }
        return wood;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Landscape Deciduous Tree (Silver Birch, English Oak or European Ash, v1.4.1)
    // ------------------------------------------------------------
    function Na__VegBuild__LandscapeTree(recipe, plop, factors) {
        const rng   = Na__VegRand__Create(plop.seed);
        const { a, b, h, widthM, depthM, highM } = Na__VegBuild__SizeOf(rng, recipe, plop);
        const rules = recipe.Asset__Tree;
        const base  = h * rules.Tree__CanopyBaseShare;
        const span  = Math.max(0.2, h - base);
        const shape = rules.Tree__CrownShape;
        const isBirch = shape === 'Birch';
        const isAsh   = shape === 'Ash';

        const masses = isBirch
            ? Na__VegBuild__MassesBirch(rng, a, b, h, base, rules, recipe, factors)
            : (isAsh
                ? Na__VegBuild__MassesAsh(rng, a, b, h, base, rules, recipe, factors)
                : Na__VegBuild__MassesOak(rng, a, b, h, base, rules, recipe, factors));

        const leaves = Na__VegBuild__ScatterTreeClumps(rng, masses, recipe, factors, rules.Tree__UndersideReach);
        const flat   = rules.Tree__Flatness || 0;
        if (flat !== 0) {
            const clumpFlat = isBirch ? flat * 0.55 : (isAsh ? flat * 0.60 : flat * 0.70);
            const clumpBot  = (!isBirch && !isAsh && flat > 0) ? 0.05 : 0;
            leaves.forEach((c) => {
                c.polar = Na__VegBuild__OrientedClumpPolar(c.r, recipe, clumpFlat, clumpBot, 0, isAsh ? 0.08 : 0);
            });
        }
        const drapes = isBirch ? Na__VegBuild__AddBirchWeep(rng, masses, leaves, rules, recipe, base, span, a) : [];
        const clumps = leaves.concat(drapes);
        const nubs   = Na__VegBuild__ScatterNubs(rng, leaves, recipe, factors);
        const tufts  = Na__VegBuild__BuildTufts(rng, recipe, a, b);
        const wood   = isBirch
            ? Na__VegBuild__BuildBirchWood(rng, masses, rules, h, base)
            : (isAsh
                ? Na__VegBuild__BuildAshWood(rng, masses, rules, h, base)
                : Na__VegBuild__BuildOakWood(rng, masses, rules, h, base));

        Na__VegBuild__FitBlades(wood, Na__VegBuild__FitAhead([masses, clumps, nubs], a, b, h));
        return Na__VegBuild__Assemble(rng, recipe, plop, factors, {
            masses, clumps, nubs,
            blades      : tufts.concat(wood),
            a, b, h, widthM, depthM, highM,
            bladesUnder : true
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Scots Pine: High Clear Rugged Trunk, Visible Spreading Boughs and Flat Umbrella Pads
    // ------------------------------------------------------------
    function Na__VegBuild__BuildPine(rng, a, b, h, rules, recipe, factors) {
        const base      = h * rules.Conifer__ClearTrunkShare;
        const span      = Math.max(0.2, h - base);
        const wide      = Math.max(a, b);
        const padFlat   = rules.Conifer__PadFlatness;
        const spire     = rules.Conifer__SpireTipShare;
        const tierCount = rng.int(rules.Conifer__TierCountMin, rules.Conifer__TierCountMax);

        // RUGGED SOARING PINE TRUNK | Gently curving timber stem rising into the upper umbrella
        const trunkW    = rng.range(rules.Conifer__TrunkWidthMinMm, rules.Conifer__TrunkWidthMaxMm) / 1000;
        const trunkWEnd = trunkW * rules.Conifer__TrunkTaper;
        const trunkTopY = base + span * (spire > 0.15 ? 0.80 : 0.78);
        const leanAz    = rng.angle();
        const leanMag   = base * rules.Conifer__TrunkLeanShare * rng.range(0.50, 1.0);
        const leanX     = Math.cos(leanAz) * leanMag;
        const leanZ     = Math.sin(leanAz) * leanMag;
        const bowX      = -Math.sin(leanAz) * leanMag * rng.range(-0.60, 0.60);
        const bowZ      =  Math.cos(leanAz) * leanMag * rng.range(-0.60, 0.60);

        const trunkP = [
            0, 0, 0,
            leanX * 0.26 + bowX * 0.55, trunkTopY * 0.34, leanZ * 0.26 + bowZ * 0.55,
            leanX * 0.78 - bowX * 0.40, trunkTopY * 0.68, leanZ * 0.78 - bowZ * 0.40,
            leanX, trunkTopY, leanZ
        ];
        const wood = [{
            p      : trunkP,
            w      : trunkW,
            wEnd   : trunkWEnd,
            stem   : true,
            flare  : rules.Conifer__TrunkFlare,
            flareH : 0.24,
            bark   : rules.Conifer__BarkLines
        }];

        const masses    = [];
        const clumps    = [];
        const padSpecs  = [];
        const startAz   = rng.angle();
        const padMassP  = Na__VegBuild__OrientedMassPolar(recipe, factors, Math.min(0.38, padFlat + 0.04), 0.24, 0);

        // HELPER | Place One Horizontal Pine Cloud Pad (flattened core + optional wing shoulder)
        const addPad = (px, py, pz, rPad, needBough, forkDropShare, customPolar) => {
            const pm = { x : px, y : py, z : pz, r : rPad, polar : customPolar || padMassP };
            masses.push(pm);
            padSpecs.push({ mass : pm, needBough, forkDropShare });
            return pm;
        };

        if (spire > 0.15) {
            // YOUNG SCOTS PINE | Lively irregular layered whorls tapering softly to a crisp top
            const peakR = Math.min(span * 0.18, wide * 0.38) * rng.range(0.88, 1.04);
            addPad(
                leanX + rng.range(-0.12, 0.12) * a,
                h - peakR * rng.range(0.90, 1.00),
                leanZ + rng.range(-0.12, 0.12) * b,
                peakR, false, 0,
                Na__VegBuild__OrientedMassPolar(recipe, factors, padFlat * 0.65, 0.14, spire * 0.38)
            );
            // Inner upper-mid heart prevents awkward centre holes
            const coreR = Math.min(span * 0.17, wide * 0.34) * rng.range(0.86, 1.00);
            const corePt = Na__VegBuild__BladeAt(trunkP, 0.72);
            addPad(corePt.x, base + span * 0.54, corePt.z, coreR, false, 0, padMassP);

            const lowerTiers = Math.max(2, tierCount - 1);
            for (let t = 0; t < lowerTiers; t++) {
                const u     = t / Math.max(1, lowerTiers - 1);
                const yTier = base + span * (0.12 + 0.64 * u);
                const nPads = rng.int(rules.Conifer__BranchesPerTierMin, rules.Conifer__BranchesPerTierMax);
                const env   = 1.02 - 0.44 * u;
                for (let j = 0; j < nPads; j++) {
                    const az    = startAz + t * 2.39996 + (Na__VegBuild__TAU * j) / nPads + rng.range(-0.28, 0.28);
                    const rPad  = Math.min(span * 0.16, wide * 0.32) * rng.range(0.76, 0.98) * (0.86 + 0.20 * env);
                    const reach = Math.min(1.02, env * rng.range(0.76, 1.04));
                    const py    = yTier + rng.range(-0.03, 0.04) * span;
                    const trPt  = Na__VegBuild__BladeAt(trunkP, Math.min(0.94, Math.max(0.18, py / trunkTopY)));
                    addPad(
                        trPt.x + Math.cos(az) * Math.max(0.10, a - rPad * 0.68) * reach,
                        py,
                        trPt.z + Math.sin(az) * Math.max(0.10, b - rPad * 0.68) * reach,
                        rPad, true, 0.12, padMassP
                    );
                }
            }
        } else {
            // SEMI-MATURE & MATURE SCOTS PINE | Picturesque broad flat umbrella crown + visible open bough tiers!
            const capR = Math.min(span * 0.22, wide * 0.36) * rng.range(0.90, 1.04);
            // Central flat crown heart seals the summit so no seed ever forms a doughnut hole
            addPad(
                leanX + rng.range(-0.10, 0.10) * a,
                h - capR * rng.range(0.84, 0.96),
                leanZ + rng.range(-0.10, 0.10) * b,
                capR, false, 0, padMassP
            );
            // Broad flat-topped summit table: 3 wide overlapping umbrella wings around the summit cap
            for (let c = 0; c < 3; c++) {
                const az    = startAz + (Na__VegBuild__TAU * c) / 3 + rng.range(-0.30, 0.30);
                const rWing = capR * rng.range(0.84, 1.02);
                const reach = rng.range(0.56, 0.84);
                addPad(
                    leanX + Math.cos(az) * Math.max(0.12, a - rWing * 0.66) * reach,
                    h - rWing * rng.range(0.92, 1.10),
                    leanZ + Math.sin(az) * Math.max(0.12, b - rWing * 0.66) * reach,
                    rWing, true, 0.22, padMassP
                );
            }

            // MIDDLE PROJECTING HORIZONTAL WING PADS | Separated from the top umbrella by crisp sky notches
            const midPads = rng.int(3, 4);
            const midY    = base + span * rng.range(0.42, 0.52);
            for (let j = 0; j < midPads; j++) {
                const az    = startAz + Math.PI / midPads + (Na__VegBuild__TAU * j) / midPads + rng.range(-0.26, 0.26);
                const rMid  = Math.min(span * 0.19, wide * 0.31) * rng.range(0.82, 1.04);
                const reach = rng.range(0.76, 1.04);
                const py    = midY + rng.range(-0.07, 0.08) * span;
                const trPt  = Na__VegBuild__BladeAt(trunkP, Math.min(0.90, Math.max(0.40, py / trunkTopY)));
                addPad(
                    trPt.x + Math.cos(az) * Math.max(0.14, a - rMid * 0.66) * reach,
                    py,
                    trPt.z + Math.sin(az) * Math.max(0.14, b - rMid * 0.66) * reach,
                    rMid, true, 0.26, padMassP
                );
            }

            // LOWER ASYMMETRIC SCOTS PINE FEATURE PADS | 2 staggered sweeping lower limbs with crisp asymmetry
            const lowPads = 2;
            for (let j = 0; j < lowPads; j++) {
                const az    = startAz + 0.65 + j * Math.PI + rng.range(-0.46, 0.46);
                const rLow  = Math.min(span * 0.16, wide * 0.26) * rng.range(0.76, 1.04);
                const reach = rng.range(0.76, 1.04);
                const py    = base + span * (j === 0 ? rng.range(0.06, 0.15) : rng.range(0.18, 0.29));
                const trPt  = Na__VegBuild__BladeAt(trunkP, Math.min(0.78, Math.max(0.30, py / trunkTopY)));
                addPad(
                    trPt.x + Math.cos(az) * Math.max(0.14, a - rLow * 0.64) * reach,
                    py,
                    trPt.z + Math.sin(az) * Math.max(0.14, b - rLow * 0.64) * reach,
                    rLow, true, 0.24, padMassP
                );
            }
        }

        // SCATTER FLAT HORIZONTAL PINE NEEDLE CLUMPS ONTO EACH PAD (STAYING FLAT, NEVER ROUND BLOBS)
        const cRules  = recipe.Asset__Clumps;
        const minR    = (cRules.Clumps__RadiusMinMm / 1000) * factors.scallop;
        const maxR    = (cRules.Clumps__RadiusMaxMm / 1000) * factors.scallop;
        const meanR   = (minR + maxR) * 0.5;
        const padArea = masses.reduce((acc, m) => acc + 4 * Math.PI * m.r * m.r, 0);
        const target  = Math.min(400, Math.ceil(padArea / (Math.PI * meanR * meanR * 1.05)));
        const radii   = [];
        for (let k = 0; k < target; k++) radii.push(rng.skew(minR, maxR, cRules.Clumps__Skew));
        radii.sort((p, q) => q - p);

        for (let k = 0; k < radii.length; k++) {
            const rc = radii[k];
            for (let tries = 0; tries < Na__VegBuild__PAD_CLUMP_TRIES; tries++) {
                const m  = masses[Math.floor(rng.next() * masses.length)];
                const dy = rng.range(-0.18, 0.96);                             // <-- Flat underside, billowy needle-pad top
                const az = rng.angle();
                const s  = Math.sqrt(Math.max(0, 1 - dy * dy));
                const reach = m.r * rng.range(cRules.Clumps__ReachMin, cRules.Clumps__ReachMax);
                const cx = m.x + Math.cos(az) * s * reach * (1 + padFlat * 1.15);
                const cy = m.y + dy * reach * (1 - padFlat * 1.25);
                const cz = m.z + Math.sin(az) * s * reach * (1 + padFlat * 1.15);
                if (cy < base * 0.80) continue;

                let crowded = false;
                for (let j = 0; j < clumps.length; j++) {
                    const o = clumps[j];
                    const gap = (rc + o.r) * cRules.Clumps__Spacing;
                    const ox = cx - o.x, oy = cy - o.y, oz = cz - o.z;
                    if (ox * ox + oy * oy + oz * oz < gap * gap) { crowded = true; break; }
                }
                if (crowded) continue;

                clumps.push({
                    x : cx, y : cy, z : cz, r : rc,
                    mx : m.x, my : m.y, mz : m.z,
                    polar : Na__VegBuild__OrientedClumpPolar(rc, recipe, Math.min(0.38, padFlat * 1.05), 0.20, 0, 0.10)
                });
                break;
            }
        }

        // DRAMATIC VISIBLE RUGGED PINE BOUGHS | Fork well below each pad so timber structure shows cleanly
        const droop = rules.Conifer__BranchDroop;
        padSpecs.forEach((spec) => {
            if (!spec.needBough) return;
            const pm       = spec.mass;
            const dropY    = span * spec.forkDropShare + pm.r * 0.50;
            const startY   = Math.min(trunkTopY * 0.94, Math.max(base * 0.72, pm.y - dropY));
            const tStart   = Math.min(0.95, Math.max(0.24, startY / trunkTopY));
            const startPt  = Na__VegBuild__BladeAt(trunkP, tStart);
            const trunkAtT = trunkW + (trunkWEnd - trunkW) * tStart;
            const boughW   = trunkAtT * rng.range(0.46, 0.60);
            const boughEnd = boughW * Na__VegBuild__PINE_BOUGH_TAPER;

            // Reach cleanly into the inner underside of its horizontal pad
            const tx = startPt.x + (pm.x - startPt.x) * rng.range(0.68, 0.86);
            const ty = pm.y - pm.r * rng.range(0.14, 0.28);
            const tz = startPt.z + (pm.z - startPt.z) * rng.range(0.68, 0.86);
            const dx = tx - startPt.x, dy = ty - startPt.y, dz = tz - startPt.z;
            const sway = rng.range(-0.18, 0.18);
            const dip  = Math.hypot(dx, dz) * droop * 0.28;

            wood.push({
                p : [
                    startPt.x, startPt.y, startPt.z,
                    startPt.x + dx * 0.34 + dz * sway * 0.5, startPt.y + dy * 0.32 - dip, startPt.z + dz * 0.34 - dx * sway * 0.5,
                    startPt.x + dx * 0.72 - dz * sway, startPt.y + dy * 0.76 - dip * 0.4, startPt.z + dz * 0.72 + dx * sway,
                    tx, ty, tz
                ],
                w : boughW, wEnd : boughEnd,
                stem : true, flare : 0, flareH : 0, bark : 0
            });
        });

        const nubs = Na__VegBuild__ScatterNubs(rng, clumps, recipe, factors);
        return { masses, clumps, nubs, wood };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Norway Spruce: Finely Layered Evergreen Whorls Tapering Smoothly to a Crisp Spire
    // ------------------------------------------------------------
    function Na__VegBuild__BuildSpruce(rng, a, b, h, rules, recipe, factors) {
        const base      = h * rules.Conifer__ClearTrunkShare;
        const spireFrac = 0.05 + 0.03 * rules.Conifer__SpireTipShare;
        const spireH    = h * spireFrac;
        const whorlTop  = h - spireH;
        const whorlSpan = Math.max(0.2, whorlTop - base);
        const wide      = Math.max(a, b);
        const tierCount = rng.int(rules.Conifer__TierCountMin, rules.Conifer__TierCountMax);
        const tierPitch = whorlSpan / Math.max(1, tierCount - 1);
        const padFlat   = rules.Conifer__PadFlatness;
        const droop     = rules.Conifer__BranchDroop;
        const gapShare  = rules.Conifer__TierGapShare;

        // STRAIGHT PROUD CONIFER TRUNK | Terminates cleanly inside the lower skirt core so it never bleeds through upper whorls in 3D
        const trunkW    = rng.range(rules.Conifer__TrunkWidthMinMm, rules.Conifer__TrunkWidthMaxMm) / 1000;
        const trunkWEnd = trunkW * rules.Conifer__TrunkTaper;
        const trunkTopY = Math.min(h * 0.30, base + tierPitch * 0.90);
        const leanAz    = rng.angle();
        const leanMag   = h * rules.Conifer__TrunkLeanShare * rng.range(0.35, 1.0);
        const leanX     = Math.cos(leanAz) * leanMag;
        const leanZ     = Math.sin(leanAz) * leanMag;
        const spineP    = [
            0, 0, 0,
            leanX * 0.30, h * 0.30, leanZ * 0.30,
            leanX * 0.72, h * 0.60, leanZ * 0.72,
            leanX, h * 0.92, leanZ
        ];
        const topPt     = Na__VegBuild__BladeAt(spineP, Math.min(1.0, trunkTopY / (h * 0.92)));
        const trunkP    = [
            0, 0, 0,
            topPt.x * 0.30, trunkTopY * 0.34, topPt.z * 0.30,
            topPt.x * 0.70, trunkTopY * 0.68, topPt.z * 0.70,
            topPt.x, trunkTopY, topPt.z
        ];
        const wood = [{
            p      : trunkP,
            w      : trunkW,
            wEnd   : trunkWEnd,
            stem   : true,
            flare  : rules.Conifer__TrunkFlare,
            flareH : 0.34,
            bark   : rules.Conifer__BarkLines
        }];

        const masses    = [];
        const clumps    = [];
        const nubs      = [];
        const startAz   = rng.angle();
        const cRules    = recipe.Asset__Clumps;
        const nRules    = recipe.Asset__Nubs;
        const minClumpR = (cRules.Clumps__RadiusMinMm / 1000) * factors.scallop;
        const maxClumpR = (cRules.Clumps__RadiusMaxMm / 1000) * factors.scallop;
        const corePolar = Na__VegBuild__OrientedMassPolar(recipe, factors, padFlat * 0.65, 0.06, 0);
        const floorClear = base * 0.48;                                        // <-- Keeps lowest bough tips breathing cleanly above the ground line

        for (let k = 0; k < tierCount; k++) {
            const u          = tierCount > 1 ? k / (tierCount - 1) : 0;
            const whorlY     = base + whorlSpan * u + rng.range(-0.06, 0.06) * tierPitch;
            const spinePt    = Na__VegBuild__BladeAt(spineP, Math.min(1.0, whorlY / (h * 0.92)));
            // Continuous graceful Norway Spruce cone tapering smoothly from wide sweeping skirt to narrow top
            const baseEnv    = Math.pow(1 - u * 0.90, 0.88);
            const tierRhythm = (k === 0) ? rng.range(0.92, 1.00) : (u > 0.82 ? rng.range(0.92, 1.06) : rng.range(0.88, 1.10));
            const tierReach  = baseEnv * tierRhythm;

            // CENTRAL WHORL SPINE MASS | Transitions from flat horizontal core at base to slender tall spine at top
            // Guaranteeing vertical overlap >= 0.68 * tierPitch so upper whorls NEVER detach into floating tiers
            const upperBlend = Math.max(0, (u - 0.50) / 0.50);
            const coreFlat   = padFlat * 0.65 * (1 - upperBlend) - 0.26 * upperBlend;
            const minVertR   = (tierPitch * 0.68) / Math.max(0.70, 1 - coreFlat);
            const coreR      = Math.max(minVertR, Math.min(tierPitch * 0.86, tierReach * wide * 0.44));
            const coreM      = {
                x : spinePt.x + rng.range(-0.02, 0.02) * wide * baseEnv,
                y : whorlY,
                z : spinePt.z + rng.range(-0.02, 0.02) * wide * baseEnv,
                r : coreR,
                polar : upperBlend > 0.05
                    ? Na__VegBuild__OrientedMassPolar(recipe, factors, coreFlat, 0, upperBlend * 0.16)
                    : corePolar
            };
            masses.push(coreM);

            // RADIATING FEATHERED SPRUCE BOUGH ARMS | Drooping on lower mature tiers, subtly upturned near apex
            const maxArms   = rules.Conifer__BranchesPerTierMax;
            const minArms   = rules.Conifer__BranchesPerTierMin;
            const nArms     = u < 0.45
                ? rng.int(minArms, maxArms)
                : (u < 0.78 ? Math.max(4, minArms) : 4);
            const maxSprayR = Math.max(minClumpR * 0.65, Math.min(maxClumpR, tierPitch * (0.68 - gapShare * 0.34)));

            for (let j = 0; j < nArms; j++) {
                const az       = startAz + k * 2.39996 + (Na__VegBuild__TAU * j) / nArms + rng.range(-0.16, 0.16);
                const armScale = rng.range(0.88, 1.08);
                const armX     = Math.cos(az) * a * tierReach * armScale;
                const armZ     = Math.sin(az) * b * tierReach * armScale;
                const armLen   = Math.hypot(armX, armZ);
                // Natural spruce branch sweep: gently drooping on lower tiers, level-to-upturned on young upper shoots
                const sweep    = droop * (1.0 - 1.15 * u) - 0.08 * u;
                const droopM   = armLen * sweep;

                // 3-CLUSTER FEATHERED BOUGH ON WIDE LOWER/MID TIERS, 2-CLUSTER ON UPPER TIERS
                const stations = (u < 0.62 && armLen > minClumpR * 2.2)
                    ? [
                        { f : rng.range(0.34, 0.42), dF : 0.28, rF : 0.96, flatAdd : 0.00, tipAdd : 0.10 },
                        { f : rng.range(0.62, 0.72), dF : 0.66, rF : 0.78, flatAdd : 0.03, tipAdd : 0.14 },
                        { f : rng.range(0.88, 0.99), dF : 0.92, rF : 0.56, flatAdd : 0.06, tipAdd : 0.20 }
                    ]
                    : [
                        { f : rng.range(0.42, 0.54), dF : 0.40, rF : 0.88, flatAdd : 0.00, tipAdd : 0.12 },
                        { f : rng.range(0.82, 0.96), dF : 0.88, rF : 0.60, flatAdd : 0.05, tipAdd : 0.20 }
                    ];

                const baseR = Math.max(minClumpR * 0.56, Math.min(maxSprayR, armLen * 0.34)) * rng.range(0.90, 1.06);
                let firstY = whorlY, midX = spinePt.x + armX * 0.5, midY = whorlY, midZ = spinePt.z + armZ * 0.5;
                let midR = baseR * 0.80, tipX = spinePt.x + armX * 0.9, tipZ = spinePt.z + armZ * 0.9;

                for (let st = 0; st < stations.length; st++) {
                    const sSpec = stations[st];
                    const sr    = Math.max(minClumpR * 0.42, baseR * sSpec.rF);
                    const sx    = spinePt.x + armX * sSpec.f;
                    const lift  = (st === stations.length - 1) ? sr * 0.16 : 0;   // <-- Crisp subtle upturned bough tip
                    const sy    = Math.max(floorClear + sr * 0.65, whorlY - droopM * sSpec.dF + lift + rng.range(-0.04, 0.06) * sr);
                    const sz    = spinePt.z + armZ * sSpec.f;
                    clumps.push({
                        x : sx, y : sy, z : sz, r : sr,
                        mx : coreM.x, my : coreM.y, mz : coreM.z,
                        polar : Na__VegBuild__OrientedClumpPolar(sr, recipe, Math.min(0.34, padFlat + sSpec.flatAdd), 0.10, 0, sSpec.tipAdd)
                    });
                    if (st === 0) firstY = sy;
                    if (st === 1 || stations.length === 2) { midX = sx; midY = sy; midZ = sz; midR = sr; }
                    if (st === stations.length - 1) { tipX = sx; tipZ = sz; }
                }

                // DROOPING NEEDLE-FRINGE NUBS UNDER LOWER & MID BOUGHS
                if (u < 0.68 && rng.chance(nRules.Nubs__Share * factors.nubs)) {
                    const rn = (rng.range(nRules.Nubs__RadiusMinMm, nRules.Nubs__RadiusMaxMm) / 1000) * (1.0 - 0.38 * u);
                    const ny = midY - midR * rng.range(0.36, 0.58);
                    if (ny > floorClear + rn * 0.60) {
                        nubs.push({
                            x : (midX + tipX) * 0.5 + rng.range(-0.32, 0.32) * rn,
                            y : ny,
                            z : (midZ + tipZ) * 0.5 + rng.range(-0.32, 0.32) * rn,
                            r : rn
                        });
                    }
                }

                // LOWEST SKIRT TIMBER BRANCH GLIMPSES | Anchors the lowest bough skirt cleanly to the trunk
                if (k === 0 && j < 4) {
                    const startY  = Math.max(base * 0.72, whorlY - baseR * 0.30);
                    const tStart  = Math.min(0.86, Math.max(0.24, startY / trunkTopY));
                    const startPt = Na__VegBuild__BladeAt(trunkP, tStart);
                    const bw      = (trunkW + (trunkWEnd - trunkW) * tStart) * 0.34;
                    const bx      = spinePt.x + armX * 0.42;
                    const by      = firstY - baseR * 0.10;
                    const bz      = spinePt.z + armZ * 0.42;
                    wood.push({
                        p : [
                            startPt.x, startPt.y, startPt.z,
                            startPt.x + (bx - startPt.x) * 0.36, startPt.y + (by - startPt.y) * 0.30, startPt.z + (bz - startPt.z) * 0.36,
                            startPt.x + (bx - startPt.x) * 0.72, startPt.y + (by - startPt.y) * 0.74, startPt.z + (bz - startPt.z) * 0.72,
                            bx, by, bz
                        ],
                        w : bw, wEnd : bw * 0.36,
                        stem : true, flare : 0, flareH : 0, bark : 0
                    });
                }
            }
        }

        // CRISP SLENDER LEADER APEX | Seamless vertically overlapping conifer tip (zero gaps, tapered conical point)
        const apexPt = Na__VegBuild__BladeAt(spineP, 1.0);
        const tipA   = Math.max(spireH * 0.42, wide * 0.072);
        const tipB   = Math.max(spireH * 0.28, wide * 0.042);
        clumps.push({
            x : apexPt.x + rng.range(-0.010, 0.010) * wide,
            y : whorlTop + spireH * 0.24,
            z : apexPt.z + rng.range(-0.010, 0.010) * wide,
            r : tipA,
            mx : apexPt.x, my : whorlTop, mz : apexPt.z,
            polar : Na__VegBuild__OrientedClumpPolar(tipA, recipe, -0.24, 0, 0.28 * rules.Conifer__SpireTipShare, 0.24)
        });
        clumps.push({
            x : apexPt.x + rng.range(-0.006, 0.006) * wide,
            y : whorlTop + spireH * 0.64,
            z : apexPt.z + rng.range(-0.006, 0.006) * wide,
            r : tipB,
            mx : apexPt.x, my : whorlTop, mz : apexPt.z,
            polar : Na__VegBuild__OrientedClumpPolar(tipB, recipe, -0.32, 0, 0.36 * rules.Conifer__SpireTipShare, 0.28)
        });

        return { masses, clumps, nubs, wood };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build an Evergreen Conifer Tree (Scots Pine or Norway Spruce, v1.4.0)
    // ------------------------------------------------------------
    function Na__VegBuild__ConiferTree(recipe, plop, factors) {
        const rng   = Na__VegRand__Create(plop.seed);
        const { a, b, h, widthM, depthM, highM } = Na__VegBuild__SizeOf(rng, recipe, plop);
        const rules = recipe.Asset__Conifer;
        const built = rules.Conifer__Habit === 'Spruce'
            ? Na__VegBuild__BuildSpruce(rng, a, b, h, rules, recipe, factors)
            : Na__VegBuild__BuildPine(rng, a, b, h, rules, recipe, factors);

        const tufts = Na__VegBuild__BuildTufts(rng, recipe, a, b);
        Na__VegBuild__FitBlades(built.wood, Na__VegBuild__FitAhead([built.masses, built.clumps, built.nubs], a, b, h));
        return Na__VegBuild__Assemble(rng, recipe, plop, factors, {
            masses      : built.masses,
            clumps      : built.clumps,
            nubs        : built.nubs,
            blades      : tufts.concat(built.wood),
            a, b, h, widthM, depthM, highM,
            bladesUnder : true
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Wall-Clinging Climbers (v1.5.0: English Ivy, Wisteria & Climbing Rose)
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Wall Vine Layout and Botanical Detail
    // ------------------------------------------------------------
    const Na__VegBuild__VINE_CLUMP_TRIES  = 24;
    const Na__VegBuild__VINE_FLOWER_TRIES = 36;
    const Na__VegBuild__VINE_MIN_Z_M      = 0.014;                             // <-- Keeps every clump cleanly in front of masonry (never pokes through thin wall)
    // ------------------------------------------------------------


    // HELPER FUNCTION | Right-Handed Tangent Frame on a Wall Face (+Z Outward, +Y Straight Up)
    // ------------------------------------------------------------
    // Aligns local +Z to the wall outward normal and keeps local +Y as close to world +Y as
    // possible, so pendulous Wisteria racemes always hang downward under gravity on any facade.
    // ------------------------------------------------------------
    function Na__VegBuild__WallBasis(wallNormal, yawRad) {
        let nx = Math.sin(yawRad || 0), ny = 0, nz = Math.cos(yawRad || 0);
        if (Array.isArray(wallNormal) && wallNormal.length >= 3) {
            const len = Math.hypot(wallNormal[0], wallNormal[1], wallNormal[2]);
            if (len > 1e-6) {
                nx = wallNormal[0] / len;
                ny = wallNormal[1] / len;
                nz = wallNormal[2] / len;
            }
        }
        // u = normalize(worldUp x n) = normalize(nz, 0, -nx)
        let ux = nz, uy = 0, uz = -nx;
        const uLen = Math.hypot(ux, uz);
        if (uLen > 1e-6) {
            ux /= uLen; uz /= uLen;
        } else {
            ux = 1; uy = 0; uz = 0;
        }
        // v = n x u (points straight +Y on vertical walls, tilts cleanly on battered masonry)
        const vx = ny * uz - nz * uy;
        const vy = nz * ux - nx * uz;
        const vz = nx * uy - ny * ux;
        return { ux, uy, uz, vx, vy, vz, nx, ny, nz };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fit Ahead Factors for a Wall-Mounted Vine (z in [0..depthM])
    // ------------------------------------------------------------
    function Na__VegBuild__FitAheadWall(lists, a, depthM, h) {
        let maxX = 0.001, maxZ = 0.001, maxY = 0.001;
        lists.forEach((list) => {
            list.forEach((m) => {
                maxX = Math.max(maxX, Math.abs(m.x) + m.r);
                maxZ = Math.max(maxZ, m.z + m.r);
                maxY = Math.max(maxY, m.y + m.r);
            });
        });
        return { x : a / maxX, y : h / maxY, z : depthM / maxZ };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Polar Rules for a Fine Inked Rose Rosette or Wisteria Floret Whorl
    // ------------------------------------------------------------
    function Na__VegBuild__WallFlowerPolar(r, isRaceme) {
        if (isRaceme) {
            return {
                oriented  : true,
                chordMinM : r * 0.44,
                chordMaxM : r * 0.80,
                depth     : 0.28,
                skew      : 1.10,
                tipShare  : 0.38,
                ellipse   : 0.06,
                wobble    : 0.02,
                axisFlat  : -0.28,
                bottomFlat: 0,
                peak      : 0
            };
        }
        return {
            chordMinM : r * 0.30,
            chordMaxM : r * 0.56,
            depth     : 0.26,
            skew      : 1.0,
            tipShare  : 0.12,
            ellipse   : 0.07,
            wobble    : 0.02
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Frontmost Foliage Surface Z Near (x, y) So Flowers Sit Proud & Never Bury
    // ------------------------------------------------------------
    function Na__VegBuild__FrontZAt(x, y, masses, clumps, fallbackZ) {
        let frontZ = fallbackZ;
        for (let i = 0; i < masses.length; i++) {
            const m = masses[i];
            const d2 = (x - m.x) * (x - m.x) + (y - m.y) * (y - m.y);
            if (d2 < m.r * m.r) {
                const z = m.z + Math.sqrt(m.r * m.r - d2);
                if (z > frontZ) frontZ = z;
            }
        }
        for (let i = 0; i < clumps.length; i++) {
            const c = clumps[i];
            const d2 = (x - c.x) * (x - c.x) + (y - c.y) * (y - c.y);
            if (d2 < c.r * c.r) {
                const z = c.z + Math.sqrt(c.r * c.r - d2);
                if (z > frontZ) frontZ = z;
            }
        }
        return frontZ;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Arc-Length Table & Point Sampler Along a Wall-Plane Stem Polyline
    // ------------------------------------------------------------
    function Na__VegBuild__VinePolyStats(pts) {
        const cum = [0];
        let total = 0;
        for (let i = 1; i < pts.length; i++) {
            total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
            cum.push(total);
        }
        return { cum, total };
    }

    function Na__VegBuild__VineSampleAt(pts, cum, dist) {
        const n = pts.length;
        if (n === 0) return { x : 0, y : 0, tx : 0, ty : 1, nx : -1, ny : 0 };
        if (n === 1) return { x : pts[0][0], y : pts[0][1], tx : 0, ty : 1, nx : -1, ny : 0 };
        const total = cum[n - 1];
        const d = Math.max(0, Math.min(total, dist));
        let i = 1;
        while (i < n - 1 && cum[i] < d) i++;
        const a = pts[i - 1], b = pts[i];
        const span = cum[i] - cum[i - 1];
        const frac = span > 1e-6 ? (d - cum[i - 1]) / span : 0;
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        const tx = dx / len, ty = dy / len;
        return {
            x  : a[0] + dx * frac,
            y  : a[1] + dy * frac,
            tx,
            ty,
            nx : -ty,
            ny : tx
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Convert Climbing Stem Polylines into Smooth Tapered 3D Woody Blades
    // ------------------------------------------------------------
    // Resamples each stem into smooth Catmull-Rom Bezier spans of ~0.36..0.65 m so every
    // woody stem segment stays cleanly above lodBladePx even from architectural facade views,
    // tapering seamlessly from base width w0 to tip width w1 with subtle masonry-hugging Z.
    // ------------------------------------------------------------
    function Na__VegBuild__VineStemBlades(rng, stems, depthM, habit) {
        const blades = [];
        const isWist = habit === 'Wisteria';
        const isIvy  = habit === 'Ivy';

        for (let s = 0; s < stems.length; s++) {
            const st = stems[s];
            const pts = st.pts;
            if (!pts || pts.length < 2) continue;
            const { cum, total } = Na__VegBuild__VinePolyStats(pts);
            if (total < 0.08) continue;

            // RESAMPLE TO SMOOTH KNOTS (~0.34..0.62 m per cubic Bezier span)
            const targetSeg = st.isMain ? 0.48 : 0.36;
            const segCount  = Math.max(1, Math.min(18, Math.round(total / targetSeg)));
            const knots     = [];
            const zBase     = st.isMain
                ? Math.min(depthM * 0.38, isWist ? rng.range(0.058, 0.098) : (isIvy ? rng.range(0.022, 0.036) : rng.range(0.028, 0.052)))
                : Math.min(depthM * 0.56, isWist ? rng.range(0.072, 0.125) : (isIvy ? rng.range(0.034, 0.062) : rng.range(0.044, 0.084)));
            const zPhase    = rng.angle();
            const zAmp      = Math.min(depthM * 0.14, st.isMain ? (isWist ? 0.026 : 0.012) : 0.018);

            for (let k = 0; k <= segCount; k++) {
                const u   = k / segCount;
                const smp = Na__VegBuild__VineSampleAt(pts, cum, u * total);
                const arch = st.isMain ? Math.sin(u * Math.PI) * zAmp * 0.65 : Math.sin(u * Math.PI * 0.85) * zAmp * 1.1;
                const wave = Math.sin(u * Math.PI * 2.5 + zPhase) * zAmp * 0.45;
                const kz   = Math.max(
                    Na__VegBuild__VINE_MIN_Z_M + 0.008,
                    Math.min(depthM * 0.78, zBase + arch + wave + (st.zOff || 0))
                );
                knots.push([smp.x, smp.y, kz, u]);
            }

            // CATMULL-ROM TO CUBIC BEZIER PER SPAN
            for (let k = 0; k < segCount; k++) {
                const p0 = knots[Math.max(0, k - 1)];
                const p1 = knots[k];
                const p2 = knots[k + 1];
                const p3 = knots[Math.min(segCount, k + 2)];
                const c1x = p1[0] + (p2[0] - p0[0]) / 6;
                const c1y = p1[1] + (p2[1] - p0[1]) / 6;
                const c1z = Math.max(Na__VegBuild__VINE_MIN_Z_M + 0.006, p1[2] + (p2[2] - p0[2]) / 6);
                const c2x = p2[0] - (p3[0] - p1[0]) / 6;
                const c2y = p2[1] - (p3[1] - p1[1]) / 6;
                const c2z = Math.max(Na__VegBuild__VINE_MIN_Z_M + 0.006, p2[2] - (p3[2] - p1[2]) / 6);

                const u0  = p1[3], u1 = p2[3];
                const w0  = st.w0 + (st.w1 - st.w0) * u0;
                const w1  = st.w0 + (st.w1 - st.w0) * u1;
                const isFoot = k === 0 && st.isMain && st.isRooted === true;
                blades.push({
                    p : [
                        p1[0], p1[1], p1[2],
                        c1x,   c1y,   c1z,
                        c2x,   c2y,   c2z,
                        p2[0], p2[1], p2[2]
                    ],
                    w      : w0,
                    wEnd   : w1,
                    stem   : true,
                    flare  : isFoot ? (isWist ? 0.30 : 0.16) : 0,
                    flareH : isFoot ? 0.24 : 0,
                    bark   : st.isMain ? (w0 >= 0.040 ? 2 : (w0 >= 0.020 ? 1 : 0)) : 0
                });
            }
        }
        return blades;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Rooted Vertical Climbing Stem Skeleton (Single Place, Cards & Previews)
    // ------------------------------------------------------------
    // Every Wall Vine asset rises cleanly from y = 0 on real vertical/arching woody stems so
    // it reads immediately as a living wall climber rather than a floating foliage blob.
    // ------------------------------------------------------------
    function Na__VegBuild__DefaultWallStems(rng, a, h, vine) {
        const habit  = vine.WallVine__Habit;
        const stemW  = Math.max(0.014, (vine.WallVine__StemWidthMm || 22) / 1000);
        const stems  = [];

        if (habit === 'Wisteria') {
            // WISTERIA | Bold gnarled S-curving vertical woody trunk climbing from y = 0 into sweeping upper boughs
            const side     = rng.chance(0.5) ? -1 : 1;
            const xFoot    = side * a * rng.range(0.18, 0.34);
            const crotchY  = h * rng.range(0.50, 0.60);
            const xCrotch  = side * a * rng.range(0.04, 0.20);
            const trunkW   = stemW * rng.range(0.95, 1.15);

            // Primary gnarled trunk climbing up & sweeping boldly across the upper lintel
            const mainPts = [
                [xFoot, 0],
                [xFoot - side * a * rng.range(0.06, 0.14), crotchY * 0.44],
                [xCrotch + side * a * rng.range(0.04, 0.10), crotchY],
                [-side * a * rng.range(0.24, 0.44), h * rng.range(0.76, 0.86)],
                [-side * a * rng.range(0.68, 0.90), h * rng.range(0.78, 0.90)]
            ];
            stems.push({
                pts       : mainPts,
                w0        : trunkW,
                w1        : trunkW * 0.24,
                isMain    : true,
                isRooted  : true,
                bareStart : 0.34,
                tipBare   : 0.05
            });

            // Companion twining woody trunk spiralling up the main trunk and branching out the opposite side
            const twinW = trunkW * rng.range(0.58, 0.72);
            const twinPts = [
                [xFoot - side * a * rng.range(0.06, 0.12), 0],
                [xFoot + side * a * rng.range(0.06, 0.12), crotchY * 0.36],
                [xCrotch - side * a * rng.range(0.06, 0.12), crotchY * 0.78],
                [side * a * rng.range(0.32, 0.54), h * rng.range(0.66, 0.76)],
                [side * a * rng.range(0.70, 0.90), h * rng.range(0.56, 0.70)]
            ];
            stems.push({
                pts       : twinPts,
                w0        : twinW,
                w1        : twinW * 0.28,
                isMain    : true,
                isRooted  : true,
                bareStart : 0.36,
                tipBare   : 0.06,
                zOff      : 0.012
            });

            // High arching crown bough forking off the crotch toward the summit
            const nMain = rng.int(vine.WallVine__StemCountMin || 2, vine.WallVine__StemCountMax || 3);
            if (nMain >= 3) {
                stems.push({
                    pts : [
                        [xCrotch, crotchY],
                        [xCrotch - side * a * 0.16, h * rng.range(0.74, 0.82)],
                        [side * a * rng.range(-0.18, 0.26), h * rng.range(0.88, 0.96)],
                        [side * a * rng.range(0.34, 0.62), h * rng.range(0.84, 0.93)]
                    ],
                    w0        : trunkW * 0.44,
                    w1        : trunkW * 0.16,
                    isMain    : true,
                    isRooted  : false,
                    bareStart : 0.06,
                    tipBare   : 0.06
                });
            }

            // Secondary woody bough spurs arching out to carry cascading racemes
            const nSpurs = rng.int(vine.WallVine__TendrilCountMin || 4, vine.WallVine__TendrilCountMax || 6);
            for (let k = 0; k < nSpurs; k++) {
                const parent = stems[k % Math.min(stems.length, 3)];
                const stats  = Na__VegBuild__VinePolyStats(parent.pts);
                const tPick  = rng.range(Math.max(parent.bareStart + 0.10, 0.44), 0.78);
                const orig   = Na__VegBuild__VineSampleAt(parent.pts, stats.cum, tPick * stats.total);
                const dir    = (k % 2 === 0) ? 1 : -1;
                const len    = a * rng.range(0.18, 0.30);
                const ang    = Math.atan2(orig.ty, orig.tx) + dir * rng.range(0.38, 0.80);
                const dx     = Math.cos(ang), dy = Math.sin(ang);
                const p1x    = Math.max(-a * 0.86, Math.min(a * 0.86, orig.x + dx * len * 0.55));
                const p1y    = Math.max(h * 0.50, Math.min(h * 0.92, orig.y + dy * len * 0.55 + 0.04));
                const p2x    = Math.max(-a * 0.88, Math.min(a * 0.88, orig.x + dx * len));
                const p2y    = Math.max(h * 0.46, Math.min(h * 0.92, orig.y + dy * len - 0.02));
                stems.push({
                    pts       : [[orig.x, orig.y], [p1x, p1y], [p2x, p2y]],
                    w0        : trunkW * rng.range(0.22, 0.30),
                    w1        : 0.008,
                    isMain    : false,
                    isRooted  : false,
                    bareStart : 0.0,
                    tipBare   : 0.0
                });
            }
            return stems;
        }

        if (habit === 'Rose') {
            // CLIMBING ROSE | 4-5 slender graceful crossing & S-arching canes rising visibly from y = 0
            const nCanes = rng.int(vine.WallVine__StemCountMin || 4, vine.WallVine__StemCountMax || 5);
            for (let k = 0; k < nCanes; k++) {
                const frac    = nCanes > 1 ? (k / (nCanes - 1)) * 2 - 1 : 0;   // <-- -1..+1 fan
                const x0      = (-frac * 0.11 + rng.range(-0.05, 0.05)) * a;   // <-- Gently crosses at the lower foot
                const xTop    = Math.max(-a * 0.88, Math.min(a * 0.88, (frac * 0.80 + rng.range(-0.09, 0.09)) * a));
                const yTop    = h * (0.96 - Math.abs(frac) * 0.13 + rng.range(-0.04, 0.03));
                const bow1    = (frac * 0.22 - frac * 0.12 + rng.range(-0.08, 0.08)) * a;
                const bow2    = (frac * 0.62 + rng.range(-0.09, 0.09)) * a;
                const w0      = stemW * rng.range(0.86, 1.14);
                const tipDrop = Math.abs(frac) > 0.45 ? h * rng.range(0.06, 0.13) : h * rng.range(0.01, 0.04);
                stems.push({
                    pts : [
                        [x0, 0],
                        [bow1, yTop * 0.28],
                        [bow2, yTop * 0.62],
                        [(bow2 + xTop) * 0.56, yTop * 0.94],
                        [xTop, yTop - tipDrop]
                    ],
                    w0,
                    w1        : Math.max(0.0045, w0 * 0.25),
                    isMain    : true,
                    isRooted  : true,
                    bareStart : rng.range(0.15, 0.21),
                    tipBare   : 0.02
                });
            }

            // Arching lateral flowering shoots springing cleanly off the canes
            const nLat = rng.int(vine.WallVine__TendrilCountMin || 6, vine.WallVine__TendrilCountMax || 9);
            for (let k = 0; k < nLat; k++) {
                const parent = stems[k % nCanes];
                const stats  = Na__VegBuild__VinePolyStats(parent.pts);
                const tPick  = rng.range(0.28, 0.78);
                const orig   = Na__VegBuild__VineSampleAt(parent.pts, stats.cum, tPick * stats.total);
                const outDir = orig.x >= 0 ? (rng.chance(0.68) ? 1 : -1) : (rng.chance(0.68) ? -1 : 1);
                const len    = a * rng.range(0.24, 0.46);
                const dx     = outDir * rng.range(0.60, 0.90);
                const dy     = rng.range(0.26, 0.64);
                const dL     = Math.hypot(dx, dy) || 1;
                const ux = dx / dL, uy = dy / dL;
                const p1x = Math.max(-a * 0.92, Math.min(a * 0.92, orig.x + ux * len * 0.54));
                const p1y = Math.max(h * 0.18, Math.min(h * 0.95, orig.y + uy * len * 0.54 + 0.05));
                const p2x = Math.max(-a * 0.96, Math.min(a * 0.96, orig.x + ux * len));
                const p2y = Math.max(h * 0.16, Math.min(h * 0.94, orig.y + uy * len - 0.07));
                stems.push({
                    pts       : [[orig.x, orig.y], [p1x, p1y], [p2x, p2y]],
                    w0        : stemW * rng.range(0.46, 0.62),
                    w1        : 0.0040,
                    isMain    : false,
                    isRooted  : false,
                    bareStart : 0.02,
                    tipBare   : 0.02
                });
            }
            return stems;
        }

        // ENGLISH IVY | Interwoven sinuous vertical climbing woody stems rising from y = 0 + bridging & reaching runners
        const nMain = rng.int(vine.WallVine__StemCountMin || 4, vine.WallVine__StemCountMax || 5);
        for (let k = 0; k < nMain; k++) {
            const frac  = nMain > 1 ? (k / (nMain - 1)) * 2 - 1 : 0;
            const x0    = frac * a * 0.24 + rng.range(-0.06, 0.06) * a;        // <-- Clustered woody root base weaving upward
            const xTop  = Math.max(-a * 0.80, Math.min(a * 0.80, frac * a * 0.68 + rng.range(-0.14, 0.14) * a));
            const yTop  = h * (0.96 - Math.abs(frac) * 0.13 + rng.range(-0.04, 0.03));
            const w0    = stemW * rng.range(0.82, 1.12);
            const sw1   = ((k % 2 === 0) ? 1 : -1) * rng.range(0.10, 0.22) * a;
            const sw2   = -sw1 * rng.range(0.70, 1.15);
            stems.push({
                pts : [
                    [x0, 0],
                    [x0 + (xTop - x0) * 0.24 + sw1, yTop * 0.24],
                    [x0 + (xTop - x0) * 0.52 + sw2, yTop * 0.52],
                    [x0 + (xTop - x0) * 0.78 + sw1 * 0.6, yTop * 0.78],
                    [xTop, yTop]
                ],
                w0,
                w1        : Math.max(0.0045, w0 * 0.24),
                isMain    : true,
                isRooted  : true,
                bareStart : rng.range(0.08, 0.13),
                tipBare   : rng.range(0.08, 0.13)
            });
        }

        // Interweaving diagonal & outward climbing ivy runners bridging across stems and softening the silhouette
        const nLat = rng.int(vine.WallVine__TendrilCountMin || 8, vine.WallVine__TendrilCountMax || 12);
        for (let k = 0; k < nLat; k++) {
            const parent = stems[k % nMain];
            const stats  = Na__VegBuild__VinePolyStats(parent.pts);
            const tPick  = rng.range(0.14, 0.76);
            const orig   = Na__VegBuild__VineSampleAt(parent.pts, stats.cum, tPick * stats.total);
            // Half weave inward across the body to knit stems together; half reach organically outward
            const inward = (k % 2 === 0) && Math.abs(orig.x) > a * 0.12;
            const side   = inward ? (orig.x > 0 ? -1 : 1) : ((k % 3 === 0) ? -1 : 1);
            const spread = inward ? rng.range(0.55, 1.05) : rng.range(0.48, 0.96);
            const dx     = side * spread;
            const dy     = rng.range(0.36, 0.88);
            const dL     = Math.hypot(dx, dy) || 1;
            const ux = dx / dL, uy = dy / dL;
            const len    = a * rng.range(0.34, 0.68);
            const p1x    = Math.max(-a * 0.92, Math.min(a * 0.92, orig.x + ux * len * 0.50));
            const p1y    = Math.max(h * 0.10, Math.min(h * 0.95, orig.y + uy * len * 0.50));
            const p2x    = Math.max(-a * 0.98, Math.min(a * 0.98, orig.x + ux * len));
            const p2y    = Math.max(h * 0.12, Math.min(h * 0.98, orig.y + uy * len + 0.05));
            stems.push({
                pts       : [[orig.x, orig.y], [p1x, p1y], [p2x, p2y]],
                w0        : stemW * rng.range(0.42, 0.58),
                w1        : 0.0035,
                isMain    : false,
                isRooted  : false,
                bareStart : 0.02,
                tipBare   : inward ? 0.05 : rng.range(0.12, 0.18)
            });
        }
        return stems;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build Foliage Masses, Stem-Hugging Leaf Sprays, Creeping Twigs & Flowers Along Stems
    // ------------------------------------------------------------
    // Foliage NEVER scatters in disconnected circular blobs: every mass, leaf clump, creeping
    // runner twig, pendulous Wisteria raceme and Climbing Rose bloom grows directly from the
    // vertical and branching stems so woody structure and lush foliage weave together naturally.
    // ------------------------------------------------------------
    function Na__VegBuild__PopulateAlongStems(rng, stems, depthM, vine, recipe, factors, isCustom) {
        const habit     = vine.WallVine__Habit;
        const isIvy     = habit === 'Ivy';
        const isWist    = habit === 'Wisteria';
        const isRose    = habit === 'Rose';
        const clumpCfg  = recipe.Asset__Clumps;
        const markShare = vine.WallVine__FaceMarkShare || 0;
        const scallop   = factors.scallop || 1;

        const minR = (clumpCfg.Clumps__RadiusMinMm / 1000) * scallop;
        const maxR = (clumpCfg.Clumps__RadiusMaxMm / 1000) * scallop;

        // MEASURE TOTAL STEM LENGTH AND GROUND FLOOR SO HUGE MULTI-METRE BUNDLES STAY UNDER MAX_LOBES AND ZERO RACEMES POKE BELOW GROUND
        const statsList = stems.map((st) => Na__VegBuild__VinePolyStats(st.pts));
        let totalLenM   = 0;
        let foliatedLen = 0;
        let minStemY    = Infinity;
        let hasRooted   = false;
        for (let i = 0; i < stems.length; i++) {
            const L = statsList[i].total;
            totalLenM += L;
            foliatedLen += L * Math.max(0, 1 - (stems[i].bareStart || 0) - (stems[i].tipBare || 0));
            if (stems[i].isRooted) hasRooted = true;
            for (let k = 0; k < stems[i].pts.length; k++) {
                if (stems[i].pts[k][1] < minStemY) minStemY = stems[i].pts[k][1];
            }
        }
        if (!Number.isFinite(minStemY)) minStemY = 0;
        const softCapM   = isCustom ? 13.5 : 10.0;
        const densScale  = totalLenM > softCapM ? Math.max(0.54, softCapM / totalLenM) : 1.0;

        const masses  = [];
        const leaves  = [];
        const twigs   = [];
        const flowerHosts = [];

        const ivyLeafPolar = (r) => ({
            chordMinM : r * 0.62,
            chordMaxM : r * 1.38,
            depth     : 0.40,
            skew      : 1.18,
            tipShare  : 0.80,
            ellipse   : 0.16,
            wobble    : 0.025
        });

        const roseLeafPolar = (r) => ({
            chordMinM : r * 0.72,
            chordMaxM : r * 1.55,
            depth     : 0.34,
            skew      : 1.12,
            tipShare  : 0.58,
            ellipse   : 0.14,
            wobble    : 0.022
        });

        // 1. WALK EVERY STEM TO GROW BACKBONE MASSES + ALTERNATING STEM-HUGGING LEAF CLUSTERS
        for (let s = 0; s < stems.length; s++) {
            const st = stems[s];
            const { cum, total } = statsList[s];
            if (total < 0.08) continue;

            const bareS = Math.max(0, Math.min(0.65, st.bareStart || 0));
            const tipB  = Math.max(0, Math.min(0.35, st.tipBare || 0));
            const sFrom = bareS * total;
            const sTo   = Math.max(sFrom, (1 - tipB) * total);
            const span  = sTo - sFrom;

            // A. COMPACT BACKBONE MASSES ALONG DENSE CORE OF MAIN STEMS (NEVER PUFFY CIRCLES!)
            const wantMasses = span > 0.12 && (st.isMain || (isWist && total > 0.24) || (isRose && isCustom && total > 0.26) || (isIvy && !isCustom && total > 0.30));
            if (wantMasses) {
                const mStep = (isIvy ? (isCustom ? 0.195 : 0.148) : (isWist ? 0.175 : 0.195)) / densScale;
                const mCount = Math.max(1, Math.round(span / mStep));
                let mSide = rng.chance(0.5) ? 1 : -1;
                for (let k = 0; k < mCount; k++) {
                    if (masses.length >= 175) break;
                    const frac = mCount > 1 ? (k + rng.range(0.18, 0.82)) / mCount : 0.5;
                    const u    = bareS + frac * (1 - bareS - tipB);
                    if (isRose && rng.chance(isCustom ? 0.10 : 0.16)) continue;
                    const smp  = Na__VegBuild__VineSampleAt(st.pts, cum, u * total);
                    const taper = 1.0 - 0.28 * Math.pow(frac, 1.3);
                    const rm   = (isIvy
                        ? rng.range(isCustom ? 0.095 : 0.080, isCustom ? 0.142 : 0.124)
                        : (isWist ? rng.range(isCustom ? 0.128 : 0.110, isCustom ? 0.188 : 0.165) : rng.range(isCustom ? 0.082 : 0.068, isCustom ? 0.122 : 0.104))) * taper * scallop;
                    mSide = -mSide;
                    // Offset alternately left/right so climbing stem channels remain readable!
                    const latOff = (isRose ? rng.range(0.38, 0.78) : (isWist ? rng.range(0.38, 0.85) : rng.range(0.22, 0.58))) * rm * mSide;
                    const upBias = isWist ? rm * rng.range(0.14, 0.44) : 0;    // <-- Wisteria billows above the bough, revealing gnarled wood beneath
                    const mz     = Math.max(
                        Na__VegBuild__VINE_MIN_Z_M + rm * 0.26,
                        Math.min(depthM * 0.62, isIvy ? rng.range(0.030, 0.054) : (isWist ? rng.range(0.092, 0.175) : rng.range(0.048, 0.100)))
                    );
                    masses.push({
                        x : smp.x + smp.nx * latOff,
                        y : smp.y + smp.ny * latOff + upBias,
                        z : mz,
                        r : rm
                    });
                }
            }

            // B. ALTERNATING OVERLAPPING LEAF-SPRAY CLUMPS DIRECTLY ALONG EVERY STEM & LATERAL SHOOT
            if (span > 0.06) {
                const cStep  = (isIvy ? (isCustom ? (st.isMain ? 0.112 : 0.104) : (st.isMain ? 0.080 : 0.076)) : (isWist ? 0.102 : 0.086)) / densScale;
                const cCount = Math.max(2, Math.round(span / cStep));
                let side     = rng.chance(0.5) ? 1 : -1;

                for (let k = 0; k < cCount; k++) {
                    if (leaves.length >= (isCustom && isIvy ? 190 : 295)) break;
                    const frac  = (k + rng.range(0.20, 0.80)) / cCount;
                    const u     = bareS + frac * (1 - bareS - tipB);
                    const smp   = Na__VegBuild__VineSampleAt(st.pts, cum, u * total);
                    const taper = (st.isMain ? 1.0 : 0.88) * (1.0 - 0.30 * Math.pow(frac, 1.35));
                    const sizeBoost = (isCustom && isIvy) ? 1.18 : ((isCustom && isWist) ? 1.14 : (isCustom && isRose ? 1.12 : 1.0));
                    const rc    = Math.max(0.032, rng.skew(minR, maxR, clumpCfg.Clumps__Skew) * taper * sizeBoost);
                    side = -side;

                    // Alternating sides along the sinuous climbing stem, with occasional central weave
                    const weaveOver = isIvy && st.isMain && rng.chance(0.22);
                    const offMag    = weaveOver
                        ? rng.range(0.05, 0.26)
                        : (isRose ? rng.range(0.42, 0.88) : (isIvy ? rng.range(0.36, 0.86) : rng.range(0.32, 0.86)));
                    const cx = smp.x + smp.nx * (side * rc * offMag) + smp.tx * rng.range(-0.18, 0.18) * rc;
                    const cy = smp.y + smp.ny * (side * rc * offMag) + smp.ty * rng.range(-0.18, 0.18) * rc;
                    const czBase = isIvy
                        ? rng.range(0.042, 0.094)
                        : (isWist ? rng.range(0.115, 0.235) : rng.range(0.056, 0.148));
                    const cz = Math.max(Na__VegBuild__VINE_MIN_Z_M + rc * 0.28, Math.min(depthM * 0.92 - rc * 0.35, czBase));

                    // Light spacing filter so leaves weave densely WITHOUT stacking noisy ink clutter
                    let crowded = false;
                    const minSepFactor = isIvy ? (isCustom ? 0.72 : 0.58) : (isWist ? 0.68 : 0.70);
                    for (let j = Math.max(0, leaves.length - 28); j < leaves.length; j++) {
                        const o   = leaves[j];
                        const gap = (rc + o.r) * minSepFactor;
                        const dx  = cx - o.x, dy = cy - o.y, dz = cz - o.z;
                        if (dx * dx + dy * dy + dz * dz < gap * gap) { crowded = true; break; }
                    }
                    if (crowded) continue;

                    const effMarkShare = (isCustom && isIvy) ? markShare * 0.58 : markShare;
                    const wantMark = effMarkShare > 0 && rng.chance(effMarkShare);
                    const clumpObj = {
                        x      : cx,
                        y      : cy,
                        z      : cz,
                        r      : rc,
                        mx     : smp.x,
                        my     : smp.y,
                        mz     : Na__VegBuild__VINE_MIN_Z_M + 0.02,
                        mark   : wantMark ? rng.range(0.38, 0.56) : 0,
                        markAt : wantMark ? rng.angle() : 0
                    };
                    if (isIvy) clumpObj.polar = ivyLeafPolar(rc);
                    else if (isRose) clumpObj.polar = roseLeafPolar(rc);
                    leaves.push(clumpObj);

                    // Record flower host positions directly on the foliated stem!
                    // Keep Wisteria racemes cleanly above the rooted trunk base so gnarled woody trunks show clearly and zero racemes dip below ground
                    if (isWist && (k % 2 === 0)) {
                        const clearOfBase = !hasRooted || (smp.y >= minStemY + 0.62);
                        if (clearOfBase && !(st.isRooted && u < 0.30)) {
                            flowerHosts.push({ x : smp.x, y : smp.y, tx : smp.tx, ty : smp.ty, isMain : st.isMain, isHoriz : Math.abs(smp.tx) > 0.45 });
                        }
                    } else if (isRose && (k % 2 === 0)) {
                        flowerHosts.push({ x : smp.x + smp.nx * side * rc * 0.45, y : smp.y + smp.ny * side * rc * 0.45, isTip : false });
                    }
                }
            }

            // C. IVY CREEPING RUNNER TIPS + DELICATE SIDE TWIGS (MAKES SILHOUETTE READ AS LIVING VINE!)
            if (isIvy && total > 0.28) {
                // Progressive tiny leaf buds tapering out along the live climbing tip
                const tipSteps = st.isMain ? 3 : 2;
                let tSide = rng.chance(0.5) ? 1 : -1;
                for (let t = 0; t < tipSteps; t++) {
                    if (leaves.length >= 300) break;
                    const u   = Math.min(0.95, (1 - tipB) + ((t + 0.25) / (tipSteps + 0.5)) * tipB);
                    const smp = Na__VegBuild__VineSampleAt(st.pts, cum, u * total);
                    const tr  = Math.max(0.020, (0.040 - t * 0.008) * scallop);
                    tSide = -tSide;
                    leaves.push({
                        x     : smp.x + smp.nx * tSide * tr * 0.55,
                        y     : smp.y + smp.ny * tSide * tr * 0.55,
                        z     : Math.max(Na__VegBuild__VINE_MIN_Z_M + tr * 0.30, Math.min(depthM * 0.72, 0.048 + t * 0.004)),
                        r     : tr,
                        mx    : smp.x,
                        my    : smp.y,
                        mz    : Na__VegBuild__VINE_MIN_Z_M + 0.02,
                        polar : ivyLeafPolar(tr)
                    });
                }

                // Short crisp creeping woody offshoot twigs along main stems (especially striking on wide walls!)
                if (st.isMain && total > 0.65) {
                    const twigCount = Math.min(6, Math.floor((span / 0.52) * densScale));
                    for (let tw = 0; tw < twigCount; tw++) {
                        const u   = bareS + ((tw + rng.range(0.25, 0.75)) / Math.max(1, twigCount)) * (1 - bareS - tipB * 0.5);
                        const smp = Na__VegBuild__VineSampleAt(st.pts, cum, u * total);
                        const dir = (tw % 2 === 0) ? 1 : -1;
                        const ang = Math.atan2(smp.ty, smp.tx) + dir * rng.range(0.52, 1.05);
                        const len = rng.range(0.18, 0.34);
                        const dx  = Math.cos(ang), dy = Math.sin(ang);
                        const p1  = [smp.x + dx * len * 0.55, smp.y + dy * len * 0.55 + 0.02];
                        const p2  = [smp.x + dx * len, smp.y + dy * len + 0.05];
                        const tz0 = Math.min(depthM * 0.58, 0.046);
                        const tz2 = Math.min(depthM * 0.76, 0.068);
                        twigs.push({
                            p : [
                                smp.x, smp.y, tz0,
                                smp.x + (p1[0] - smp.x) * 0.65, smp.y + (p1[1] - smp.y) * 0.65, tz0 + 0.014,
                                p1[0] + (p2[0] - p1[0]) * 0.45, p1[1] + (p2[1] - p1[1]) * 0.45, tz2,
                                p2[0], p2[1], tz2 - 0.006
                            ],
                            w      : 0.0085,
                            wEnd   : 0.0028,
                            stem   : true,
                            flare  : 0,
                            flareH : 0,
                            bark   : 0
                        });
                        // Two small alternating ivy leaves riding along the creeping twig
                        for (let tl = 0; tl < 2 && leaves.length < 310; tl++) {
                            const lf = tl === 0 ? 0.42 : 0.76;
                            const lr = (tl === 0 ? 0.036 : 0.025) * scallop;
                            const sgn = tl === 0 ? dir : -dir;
                            leaves.push({
                                x     : smp.x + (p2[0] - smp.x) * lf - dy * sgn * lr * 0.5,
                                y     : smp.y + (p2[1] - smp.y) * lf + dx * sgn * lr * 0.5,
                                z     : Math.min(depthM * 0.82, tz0 + 0.012),
                                r     : lr,
                                mx    : smp.x,
                                my    : smp.y,
                                mz    : tz0,
                                polar : ivyLeafPolar(lr)
                            });
                        }
                    }
                }
            }

            // D. CLIMBING ROSE LATERAL SHOOT TIPS ALWAYS CANDIDATE AS HERO FLOWER HOSTS!
            if (isRose && !st.isMain && total > 0.16) {
                const tip = Na__VegBuild__VineSampleAt(st.pts, cum, total * rng.range(0.84, 0.96));
                flowerHosts.unshift({ x : tip.x, y : tip.y, isTip : true });
            }
        }

        // 2. SPECIES FLOWERS ANCHORED DIRECTLY TO THE STEMS (NEVER FLOATING!)
        const flowers = [];
        const flowerBlades = [];
        const flowerType = vine.WallVine__FlowerType;
        if (flowerType && flowerType !== 'None' && flowerHosts.length > 0) {
            const baseCount = rng.int(vine.WallVine__FlowerCountMin, vine.WallVine__FlowerCountMax);
            const scaledCount = isCustom
                ? Math.min(30, Math.max(5, Math.round(foliatedLen * (flowerType === 'Raceme' ? 3.8 : 5.4))))
                : baseCount;
            const rBoost   = (isCustom && flowerType === 'Bloom') ? 1.28 : (isCustom && flowerType === 'Raceme' ? 1.14 : 1.0);
            const rMin     = ((vine.WallVine__FlowerRadiusMinMm || 38) / 1000) * rBoost;
            const rMax     = ((vine.WallVine__FlowerRadiusMaxMm || 58) / 1000) * rBoost;
            const spacing  = (vine.WallVine__FlowerSpacing || 1.25) * (isCustom ? (flowerType === 'Raceme' ? 1.12 : 0.92) : 1.0);
            const lodShare = vine.WallVine__FlowerLodShare || 1.15;
            const anchors  = [];

            if (flowerType === 'Raceme') {
                // WISTERIA | Airy cascading raceme sprays of natural varied lengths (never rigid icicle combs or poking below ground!)
                const lenMin = ((vine.WallVine__RacemeLengthMinMm || 340) / 1000) * (isCustom ? 0.72 : 0.88);
                const lenMax = ((vine.WallVine__RacemeLengthMaxMm || 580) / 1000) * (isCustom ? 0.96 : 1.00);
                // Prefer horizontal lintel boughs first, then ascending jamb stems
                const sortedHosts = flowerHosts.slice().sort((p, q) => (q.isHoriz ? 1 : 0) - (p.isHoriz ? 1 : 0));

                for (let k = 0; k < scaledCount; k++) {
                    let anchor = null;
                    for (let tries = 0; tries < Na__VegBuild__VINE_FLOWER_TRIES; tries++) {
                        const pool = (tries < 14 && k < Math.ceil(scaledCount * 0.65))
                            ? sortedHosts.slice(0, Math.max(1, Math.ceil(sortedHosts.length * 0.65)))
                            : sortedHosts;
                        const host  = pool[Math.floor(rng.next() * pool.length)];
                        const baseR = rng.range(rMin, rMax);
                        const ax    = host.x + rng.range(-0.14, 0.14);
                        const ay    = host.y - rng.range(0.02, 0.08);
                        if (hasRooted && ay < minStemY + 0.50) continue;

                        let tooClose = false;
                        for (let j = 0; j < anchors.length; j++) {
                            const o = anchors[j];
                            if (Math.hypot(ax - o.x, (ay - o.y) * 0.55) < (baseR + o.r) * spacing) { tooClose = true; break; }
                        }
                        if (tooClose) continue;

                        const frontZ = Na__VegBuild__FrontZAt(ax, ay, masses, leaves, depthM * 0.50);
                        const az     = Math.min(depthM * 1.06, frontZ + baseR * rng.range(0.24, 0.48));
                        anchor = { x : ax, y : ay, z : az, r : baseR, hx : host.x, hy : host.y };
                        anchors.push(anchor);
                        break;
                    }
                    if (!anchor) continue;

                    // Natural mix of short dainty buds, medium plumes & dramatic hero tassels, always staying above ground floor!
                    const rawLen    = rng.chance(0.28) ? rng.range(lenMin * 0.72, lenMin * 1.05) : rng.range(lenMin, lenMax);
                    const maxAboveG = hasRooted ? Math.max(0.14, (anchor.y - minStemY) - 0.16) : rawLen;
                    const racemeLen = Math.min(rawLen, maxAboveG);
                    if (racemeLen < anchor.r * 2.1) continue;
                    const swayX     = rng.range(-0.15, 0.15) * racemeLen;
                    const leanZ     = rng.range(0.02, 0.08) * racemeLen;
                    const lodR      = anchor.r * lodShare;

                    // Fine hanging peduncle connecting back into the parent woody bough
                    flowerBlades.push({
                        p : [
                            anchor.hx, anchor.hy + 0.02, Math.max(Na__VegBuild__VINE_MIN_Z_M + 0.02, anchor.z - anchor.r * 0.55),
                            anchor.x + swayX * 0.22, anchor.y - racemeLen * 0.30, anchor.z + leanZ * 0.35,
                            anchor.x + swayX * 0.72, anchor.y - racemeLen * 0.68, anchor.z + leanZ * 0.72,
                            anchor.x + swayX, anchor.y - racemeLen, anchor.z + leanZ
                        ],
                        w    : 0.007,
                        fine : true
                    });

                    // Walk downward by overlapping plump floret whorls tapering softly to a gentle curved bud tip
                    let distDown = 0;
                    let prevWr   = anchor.r;
                    let wIdx     = 0;
                    while (distDown <= racemeLen && wIdx < 10) {
                        const u     = Math.min(1, distDown / Math.max(0.08, racemeLen));
                        const taper = 1.0 - 0.54 * Math.pow(u, 0.85);
                        const wr    = Math.max(0.017, anchor.r * taper * rng.range(0.92, 1.10));
                        const wy    = anchor.y - distDown;
                        const wx    = anchor.x + swayX * u * u + rng.range(-0.18, 0.18) * wr;
                        const locZ  = Na__VegBuild__FrontZAt(wx, wy, masses, leaves, anchor.z - wr * 0.5);
                        const wz    = Math.min(depthM * 1.08, Math.max(anchor.z + leanZ * u, locZ + wr * 0.20));
                        const nextD = distDown + (prevWr + wr) * 0.65;
                        const isTip = nextD > racemeLen || wIdx === 9;
                        flowers.push({
                            x       : wx,
                            y       : wy,
                            z       : wz,
                            r       : wr,
                            mx      : anchor.hx,
                            my      : anchor.hy,
                            mz      : anchor.z,
                            polar   : isTip ? { bloomShape : 'Bud' } : { bloomShape : 'Floret' },
                            noCusps : true,
                            ink     : true,
                            lodR    : lodR
                        });
                        prevWr   = wr;
                        distDown = nextD;
                        wIdx++;
                    }
                }
            } else {
                // CLIMBING ROSE | Cupped multi-petal English rose blooms & companion buds seated right on canes & lateral tips
                for (let k = 0; k < scaledCount; k++) {
                    let chosen = null;
                    for (let tries = 0; tries < Na__VegBuild__VINE_FLOWER_TRIES; tries++) {
                        const host = (k < flowerHosts.length && tries === 0 && flowerHosts[k].isTip)
                            ? flowerHosts[k]
                            : flowerHosts[Math.floor(rng.next() * flowerHosts.length)];
                        const rb = rng.range(rMin, rMax);
                        const bx = host.x + (host.isTip ? rng.range(-0.02, 0.02) : rng.range(-0.08, 0.08));
                        const by = host.y + (host.isTip ? rng.range(-0.02, 0.02) : rng.range(-0.08, 0.08));

                        let tooClose = false;
                        for (let j = 0; j < anchors.length; j++) {
                            const o = anchors[j];
                            if (Math.hypot(bx - o.x, by - o.y) < (rb + o.r) * spacing) { tooClose = true; break; }
                        }
                        if (tooClose) continue;
                        const frontZ = Na__VegBuild__FrontZAt(bx, by, masses, leaves, depthM * 0.44);
                        const bz     = Math.min(depthM * 1.05, frontZ + rb * rng.range(0.30, 0.56));
                        chosen = { x : bx, y : by, z : bz, r : rb, hx : host.x, hy : host.y };
                        anchors.push(chosen);
                        break;
                    }
                    if (!chosen) continue;

                    flowers.push({
                        x        : chosen.x,
                        y        : chosen.y,
                        z        : chosen.z,
                        r        : chosen.r,
                        mx       : chosen.hx,
                        my       : chosen.hy,
                        mz       : Na__VegBuild__VINE_MIN_Z_M + 0.03,
                        polar    : { bloomShape : 'Peony' },
                        noCusps  : true,
                        ink      : true,
                        lodR     : chosen.r * lodShare,
                        eye      : 0.26 * rng.range(0.90, 1.10),
                        eyeStyle : 2,
                        mark     : rng.chance(0.75) ? 0.44 : 0,
                        markAt   : rng.angle()
                    });

                    // Dainty rosebud tucked tightly beside ~40% of roses
                    if (rng.chance(0.40)) {
                        const ang  = rng.angle();
                        const budR = chosen.r * rng.range(0.42, 0.54);
                        const dist = (chosen.r + budR) * 0.94;
                        const ux   = chosen.x + Math.cos(ang) * dist;
                        const uy   = chosen.y + Math.sin(ang) * dist;
                        const budZ = Na__VegBuild__FrontZAt(ux, uy, masses, leaves, depthM * 0.42);
                        flowers.push({
                            x       : ux,
                            y       : uy,
                            z       : Math.min(depthM * 1.04, Math.max(chosen.z - budR * 0.14, budZ + budR * 0.26)),
                            r       : budR,
                            mx      : chosen.hx,
                            my      : chosen.hy,
                            mz      : Na__VegBuild__VINE_MIN_Z_M + 0.03,
                            polar   : { bloomShape : 'Bud' },
                            noCusps : true,
                            ink     : true,
                            lodR    : chosen.r * lodShare,
                            mark    : 0.36,
                            markAt  : rng.angle()
                        });
                    }
                }
            }
        }

        const rawNubs = Na__VegBuild__ScatterNubs(rng, leaves, recipe, factors);
        const nubs    = rawNubs.filter((nb) => nb.z >= Na__VegBuild__VINE_MIN_Z_M + 0.008).slice(0, (isCustom && isIvy) ? 24 : (isCustom ? 52 : 36));

        return { masses, clumps : leaves.concat(flowers), nubs, extraBlades : twigs.concat(flowerBlades) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Exact Local Bounding Sphere Across All Lobes & Climbing Stem Blades
    // ------------------------------------------------------------
    function Na__VegBuild__VineLocalBounds(lists, blades) {
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        let minZ = Infinity, maxZ = -Infinity;
        lists.forEach((list) => {
            for (let i = 0; i < list.length; i++) {
                const m = list[i];
                if (m.x - m.r < minX) minX = m.x - m.r;
                if (m.x + m.r > maxX) maxX = m.x + m.r;
                if (m.y - m.r < minY) minY = m.y - m.r;
                if (m.y + m.r > maxY) maxY = m.y + m.r;
                if (m.z - m.r < minZ) minZ = m.z - m.r;
                if (m.z + m.r > maxZ) maxZ = m.z + m.r;
            }
        });
        for (let i = 0; i < blades.length; i++) {
            const p = blades[i].p;
            for (let k = 0; k < 4; k++) {
                const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2];
                if (x < minX) minX = x; if (x > maxX) maxX = x;
                if (y < minY) minY = y; if (y > maxY) maxY = y;
                if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
            }
        }
        if (!Number.isFinite(minX)) return null;
        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;
        const cz = (minZ + maxZ) * 0.5;
        const r  = Math.max(0.25, Math.hypot((maxX - minX) * 0.5, (maxY - minY) * 0.5, (maxZ - minZ) * 0.5));
        return { cx, cy, cz, r };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Wall-Clinging Climber (English Ivy, Wisteria or Climbing Rose, v1.7.0)
    // ------------------------------------------------------------
    // Driven by real vertically climbing woody stems and branching lateral runners — either
    // supplied in plop.stemsMm (from Wall Brush stem-network growth or Wall Line paths) or
    // generated from a rooted species climbing skeleton (cards, previews and single placement).
    // ------------------------------------------------------------
    function Na__VegBuild__WallVine(recipe, plop, factors) {
        const rng        = Na__VegRand__Create(plop.seed);
        const { a, h, widthM, depthM, highM } = Na__VegBuild__SizeOf(rng, recipe, plop);
        const vine       = recipe.Asset__WallVine;
        const zoom       = plop.scale > 0 ? plop.scale : 1;
        const baseProjM  = (vine.WallVine__DepthMm || recipe.Asset__Size.Size__DepthMm || 200) / 1000;
        const hasCustom  = Array.isArray(plop.stemsMm) && plop.stemsMm.length > 0;
        const projM      = hasCustom
            ? baseProjM
            : Math.max(0.08, Math.min(depthM, baseProjM * (depthM / (recipe.Asset__Size.Size__DepthMm / 1000 || 1))));

        let stems;
        if (hasCustom) {
            // CONVERT WORLD-MM STEM POLYLINES INTO UNSCALED LOCAL METRES (Assemble multiplies by zoom -> exact wall fit!)
            const inv = 1 / (1000 * zoom);
            const fallbackW = Math.max(0.014, (vine.WallVine__StemWidthMm || 22) / 1000);
            stems = [];
            for (let i = 0; i < plop.stemsMm.length; i++) {
                const raw = plop.stemsMm[i];
                if (!raw || !Array.isArray(raw.p) || raw.p.length < 2) continue;
                const pts = [];
                for (let k = 0; k < raw.p.length; k++) {
                    pts.push([raw.p[k][0] * inv, raw.p[k][1] * inv]);
                }
                const w0 = (Array.isArray(raw.w) && raw.w[0] > 0) ? (raw.w[0] / 1000) : fallbackW;
                const w1 = (Array.isArray(raw.w) && raw.w[1] > 0) ? (raw.w[1] / 1000) : (w0 * 0.28);
                stems.push({
                    pts,
                    w0,
                    w1,
                    isMain    : raw.m !== 0,
                    isRooted  : raw.r === 1,
                    bareStart : Number.isFinite(raw.b) ? raw.b : 0,
                    tipBare   : Number.isFinite(raw.t) ? raw.t : (vine.WallVine__Habit === 'Ivy' ? 0.10 : 0.04)
                });
            }
            if (stems.length === 0) stems = Na__VegBuild__DefaultWallStems(rng, a, h, vine);
        } else {
            stems = Na__VegBuild__DefaultWallStems(rng, a, h, vine);
        }

        const stemBlades = Na__VegBuild__VineStemBlades(rng, stems, projM, vine.WallVine__Habit);
        const built      = Na__VegBuild__PopulateAlongStems(rng, stems, projM, vine, recipe, factors, hasCustom);
        const blades     = stemBlades.concat(built.extraBlades);

        let exactLocal = hasCustom;
        if (!hasCustom) {
            // Fit standalone/card vine cleanly inside [widthM, projM, highM] while keeping stem roots on y = 0
            const fit = Na__VegBuild__FitAheadWall([built.masses, built.clumps, built.nubs], a, projM, h);
            Na__VegBuild__FitBlades(blades, fit);
        }

        const hasWallNrm   = Array.isArray(plop.wallNormal) && plop.wallNormal.length >= 3;
        const oy           = plop.positionMm[1] / 1000;
        const customBounds = hasCustom ? Na__VegBuild__VineLocalBounds([built.masses, built.clumps, built.nubs], blades) : null;

        return Na__VegBuild__Assemble(rng, recipe, plop, factors, {
            masses       : built.masses,
            clumps       : built.clumps,
            nubs         : built.nubs,
            blades,
            a,
            b            : projM * 0.5,
            h,
            widthM,
            depthM       : projM,
            highM,
            marked       : true,
            bladesUnder  : true,
            wallMount    : true,
            exactLocal,
            wallNoYShift : hasCustom,
            customBounds,
            groundY      : hasWallNrm ? -Infinity : (oy - h * 0.04 * zoom)
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | British Country Cottage Garden Perennials (v1.6.0)
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Cottage Perennial Builder Tuning
    // ------------------------------------------------------------
    const Na__VegBuild__PERENNIAL_GOLDEN     = 2.399963229728653;              // <-- Golden angle in radians for natural radial spacing
    const Na__VegBuild__PERENNIAL_TRIES      = 24;                             // <-- Separation tries per bloom head
    const Na__VegBuild__PERENNIAL_LEAF_CLEAR = 0.38;                           // <-- Keeps foliage clumps from poking through proud peony blooms
    // ------------------------------------------------------------


    // HELPER FUNCTION | Botanical Polar Contours for Cottage Perennial Blooms
    // ------------------------------------------------------------
    // Coneflower : 9-11 slender radiating ray petals with crisp V-notches and gentle perspective tilt
    // Peony      : 5-7 lush broad ruffled cup petals forming an open English cottage bloom
    // Floret     : 5-6 irregular ruffled delphinium florets packed along a tapering spire
    // Bud        : softly pointed teardrop bud rising skyward
    // ------------------------------------------------------------
    function Na__VegBuild__FillBloomPolar(rng, table, base, N, rules) {
        const TAU   = Na__VegBuild__TAU;
        const shape = rules.bloomShape;
        let min = Infinity, max = -Infinity;

        if (shape === 'Bud') {
            const tilt = rng.range(-0.22, 0.22);
            const p3   = rng.angle();
            for (let k = 0; k < N; k++) {
                const raw = (TAU * k) / N;
                const a   = raw - tilt;
                const s   = Math.sin(a);                                       // <-- +1 at top (pi/2), -1 at bottom
                const tip = s > 0.35 ? 0.16 * Math.pow((s - 0.35) / 0.65, 1.5) : 0;
                const f   = 0.88 - 0.08 * Math.cos(2 * a) + tip + 0.04 * Math.cos(3 * a + p3);
                table[base + k] = f;
                if (f < min) min = f;
                if (f > max) max = f;
            }
            return { min, max, cusps : [] };
        }

        const petals = rules.petals || (shape === 'Coneflower' ? rng.int(11, 14) : (shape === 'Peony' ? rng.int(7, 9) : rng.int(5, 6)));
        const offset = rng.angle();
        const tilt   = rng.angle();
        const aspect = shape === 'Coneflower'
            ? rng.range(0.74, 0.92)
            : (shape === 'Peony' ? rng.range(0.84, 0.96) : rng.range(0.88, 1.00));

        // Per-petal width and reach variation so every flower feels hand-drawn
        const widths = [], lens = [];
        let sumW = 0;
        for (let p = 0; p < petals; p++) {
            const w = rng.range(0.78, 1.22);
            widths.push(w);
            lens.push(shape === 'Coneflower' ? rng.range(0.82, 1.12) : rng.range(0.84, 1.14));
            sumW += w;
        }
        const starts = [];
        let acc = 0;
        for (let p = 0; p < petals; p++) {
            starts.push(acc);
            widths[p] = (widths[p] / sumW) * TAU;
            acc += widths[p];
        }

        for (let k = 0; k < N; k++) {
            const raw = (TAU * k) / N;
            let a = raw - offset;
            a -= Math.floor(a / TAU) * TAU;

            let idx = 0;
            while (idx < petals - 1 && a >= starts[idx + 1]) idx++;
            const u = Math.min(1, Math.max(0, (a - starts[idx]) / widths[idx]));

            let f;
            if (shape === 'Coneflower') {
                // Slender, organically uneven ray petals with crisp V-notches and subtle notched tips
                const ray  = Math.pow(Math.sin(Math.PI * u), 0.78);
                const nick = -0.022 * Math.cos(Math.PI * 2 * u) * Math.sin(Math.PI * u);
                f = (0.50 + 0.54 * lens[idx] * ray + nick) * (1 - 0.05 * Math.sin(raw));
            } else if (shape === 'Peony') {
                // Broad, crinkled cottage petals with pronounced organic outer ruffle
                const cup    = Math.pow(Math.sin(Math.PI * u), 0.44);
                const ruffle = 0.065 * Math.sin(Math.PI * 3 * u) * Math.sin(Math.PI * u);
                f = 0.72 + 0.34 * lens[idx] * cup + ruffle;
            } else {
                // Floret: crisp 5-6 lobed ruffled delphinium sepal cluster
                const lobe = Math.pow(Math.sin(Math.PI * u), 0.62);
                f = 0.64 + 0.42 * lens[idx] * lobe;
            }

            const sTilt = Math.sin(raw - tilt);
            f *= 1 - (1 - aspect) * sTilt * sTilt;
            table[base + k] = f;
            if (f < min) min = f;
            if (f > max) max = f;
        }
        return { min, max, cusps : [] };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Delphinium: Multi-Floret Tapering Floral Spires Over Finely Cut Cottage Foliage
    // ------------------------------------------------------------
    function Na__VegBuild__BuildDelphinium(rng, recipe, a, b, h, rules, factors) {
        const ca = a * rules.Perennial__CushionWidthShare;
        const cb = b * rules.Perennial__CushionWidthShare;
        const ch = h * rules.Perennial__CushionHeightShare;

        const masses = Na__VegBuild__MassesMound(rng, ca, cb, ch, recipe.Asset__Masses);
        const clumps = Na__VegBuild__ScatterClumps(rng, masses, recipe, factors);
        const nubs   = Na__VegBuild__ScatterNubs(rng, clumps, recipe, factors);
        const tufts  = Na__VegBuild__BuildTufts(rng, recipe, ca * 0.96, cb * 0.96);

        const count    = rng.int(rules.Perennial__StemCountMin, rules.Perennial__StemCountMax);
        const stemW    = (rules.Perennial__StemWidthMm || 9) / 1000;
        const rMin     = rules.Perennial__BloomRadiusMinMm / 1000;
        const rMax     = rules.Perennial__BloomRadiusMaxMm / 1000;
        const lenMin   = rules.Perennial__SpireLengthMinMm / 1000;
        const lenMax   = rules.Perennial__SpireLengthMaxMm / 1000;
        const eyeRatio = rules.Perennial__EyeShare || 0.24;
        const lodShare = rules.Perennial__BloomLodShare || 1.15;
        const startAz  = rng.angle();

        const florets = [];
        const stems   = [];

        for (let k = 0; k < count; k++) {
            const isHero = k < 2;
            const az     = startAz + k * Na__VegBuild__PERENNIAL_GOLDEN + rng.range(-0.20, 0.20);
            const ring   = k === 0
                ? rng.range(0.02, 0.14)
                : (k === 1 ? rng.range(0.24, 0.42) : (0.44 + 0.52 * ((k - 2) / Math.max(1, count - 3)) * rng.range(0.86, 1.06)));
            const footR  = Math.min(0.68, ring * 0.56);
            const fx     = Math.cos(az) * ca * footR;
            const fz     = Math.sin(az) * cb * footR;
            const fy     = ch * rng.range(0.32, 0.56);

            // Tall central hero spires + stepped companion spires fanning gracefully outward
            const tipR   = Math.min(0.96, ring * rules.Perennial__Splay * rng.range(0.86, 1.06));
            const tx     = Math.cos(az) * a * tipR;
            const tz     = Math.sin(az) * b * tipR;
            const ty     = k === 0
                ? h * rng.range(0.96, 1.00)
                : (k === 1
                    ? h * rng.range(0.86, 0.94)
                    : h * (rules.Perennial__TopMinShare + (0.86 - rules.Perennial__TopMinShare) * (1 - ring * 0.58) * rng.range(0.84, 1.04)));

            let ax = (tx - fx) * 0.44, ay = ty - fy, az3 = (tz - fz) * 0.44;
            const al = Math.hypot(ax, ay, az3) || 1;
            ax /= al; ay /= al; az3 /= al;

            const rawLen   = isHero ? rng.range(lenMax * 0.84, lenMax) : rng.range(lenMin, lenMax * 0.82);
            const maxAvail = Math.max(0.22, (ty - ch * 0.72) * 0.94);
            const length   = Math.min(rawLen, maxAvail);
            const rBase    = isHero ? rng.range(rMax * 0.88, rMax) : rng.range(rMin, rMax * 0.86);
            const nTiers   = Math.max(8, Math.min(13, Math.round(length / (rBase * 1.15))));
            const bx       = tx - ax * length;
            const by       = ty - ay * length;
            const bz       = tz - az3 * length;
            const swayX    = rng.range(-0.04, 0.04) * length;
            const swayZ    = rng.range(-0.04, 0.04) * length;
            const tierAz0  = rng.angle();

            // Multi-floret spiral column: paired offset ruffled florets along lower/mid 72%, tapering to spiral buds & tip
            for (let j = 0; j < nTiers; j++) {
                const u     = nTiers > 1 ? j / (nTiers - 1) : 0;
                const swell = u < 0.18 ? (0.94 + 0.08 * (u / 0.18)) : (1.02 - 0.74 * Math.pow((u - 0.18) / 0.82, 0.90));
                const cxT   = bx + ax * length * u + swayX * Math.sin(Math.PI * u);
                const cyT   = by + ay * length * u;
                const czT   = bz + az3 * length * u + swayZ * Math.sin(Math.PI * u);
                const isTip = j === nTiers - 1;
                const pair  = (!isTip && u < 0.72) ? 2 : 1;

                for (let fIdx = 0; fIdx < pair; fIdx++) {
                    const fAz  = tierAz0 + j * Na__VegBuild__PERENNIAL_GOLDEN + fIdx * Math.PI + rng.range(-0.35, 0.35);
                    const rj   = rBase * Math.max(0.26, swell) * (pair === 2 ? rng.range(0.76, 0.94) : rng.range(0.88, 1.04));
                    const offR = pair === 2 ? rj * rng.range(0.38, 0.56) : rj * 0.10;
                    const wx   = cxT + Math.cos(fAz) * offR;
                    const wy   = cyT + (fIdx === 1 ? rj * 0.24 : 0);
                    const wz   = czT + Math.sin(fAz) * offR;
                    const wantEye = (!isTip && u < 0.58 && eyeRatio > 0 && rng.chance(0.55));
                    florets.push({
                        x        : wx,
                        y        : wy,
                        z        : wz,
                        r        : rj,
                        mx       : fx,
                        my       : fy,
                        mz       : fz,
                        polar    : { bloomShape : (isTip || u > 0.86) ? 'Bud' : 'Floret' },
                        noCusps  : true,
                        ink      : true,
                        lodR     : rBase * lodShare,
                        eye      : wantEye ? eyeRatio * rng.range(0.88, 1.12) : 0,
                        eyeStyle : 3,
                        mark     : (!isTip && !wantEye && u < 0.72 && rng.chance(0.50)) ? 0.42 : 0,
                        markAt   : rng.next()
                    });
                }
            }

            // Sturdy tapering flower stem rising out of the basal leaves into the raceme
            const ex = bx + ax * rBase * 1.10;
            const ey = by + ay * rBase * 1.10;
            const ez = bz + az3 * rBase * 1.10;
            const w0 = stemW * (isHero ? 1.12 : rng.range(0.84, 1.04));
            const stemP = [
                fx, fy, fz,
                fx + (ex - fx) * 0.22, fy + (ey - fy) * 0.36, fz + (ez - fz) * 0.22,
                fx + (ex - fx) * 0.68, fy + (ey - fy) * 0.72, fz + (ez - fz) * 0.68,
                ex, ey, ez
            ];
            stems.push({ p : stemP, w : w0, wEnd : w0 * 0.48, stem : true, flare : 0, flareH : 0, bark : 0 });

            // Climbing stem-leaf bract clasping the lower stem just above the basal foliage
            const midStem = Na__VegBuild__BladeAt(stemP, rng.range(0.45, 0.70));
            if (midStem.y > ch * 0.68 && midStem.y < by) {
                const brAz = az + (k % 2 === 0 ? 1.0 : -1.0) * rng.range(0.4, 1.1);
                const brL  = rng.range(0.08, 0.14);
                stems.push({
                    p : [
                        midStem.x, midStem.y, midStem.z,
                        midStem.x + Math.cos(brAz) * brL * 0.35, midStem.y + brL * 0.45, midStem.z + Math.sin(brAz) * brL * 0.35,
                        midStem.x + Math.cos(brAz) * brL * 0.80, midStem.y + brL * 0.55, midStem.z + Math.sin(brAz) * brL * 0.80,
                        midStem.x + Math.cos(brAz) * brL, midStem.y + brL * 0.22, midStem.z + Math.sin(brAz) * brL
                    ],
                    w : 0.016
                });
            }

            // Lateral branching mini-raceme (3-4 florets + connected stem) off the lower stalk on ~50% of spires
            if (rng.chance(rules.Perennial__BudShare)) {
                const latJoin = Na__VegBuild__BladeAt(stemP, rng.range(0.50, 0.78));
                if (latJoin.y > ch * 0.72) {
                    const sideAz = az + (k % 2 === 0 ? 1 : -1) * rng.range(0.65, 1.25);
                    const latOut = rBase * rng.range(1.6, 2.3);
                    const latH   = length * rng.range(0.24, 0.36);
                    const latR   = rBase * rng.range(0.54, 0.68);
                    const lbx    = latJoin.x + Math.cos(sideAz) * latOut;
                    const lby    = latJoin.y + latH * 0.42;
                    const lbz    = latJoin.z + Math.sin(sideAz) * latOut;
                    stems.push({
                        p : [
                            latJoin.x, latJoin.y, latJoin.z,
                            latJoin.x + Math.cos(sideAz) * latOut * 0.45, latJoin.y + latH * 0.16, latJoin.z + Math.sin(sideAz) * latOut * 0.45,
                            lbx, lby - latH * 0.12, lbz,
                            lbx, lby + latR * 0.6, lbz
                        ],
                        w    : w0 * 0.58,
                        stem : true
                    });
                    const nSub = rng.int(3, 4);
                    for (let s = 0; s < nSub; s++) {
                        const su = nSub > 1 ? s / (nSub - 1) : 0;
                        const sr = latR * (1 - 0.58 * su);
                        florets.push({
                            x       : lbx + Math.cos(sideAz) * latOut * 0.14 * su,
                            y       : lby + su * latH * 0.85,
                            z       : lbz + Math.sin(sideAz) * latOut * 0.14 * su,
                            r       : sr,
                            mx      : latJoin.x,
                            my      : latJoin.y,
                            mz      : latJoin.z,
                            polar   : { bloomShape : s === nSub - 1 ? 'Bud' : 'Floret' },
                            noCusps : true,
                            ink     : true,
                            lodR    : rBase * lodShare
                        });
                    }
                }
            }
        }

        const balls = clumps.concat(florets);
        Na__VegBuild__FitBlades(stems, Na__VegBuild__FitAhead([masses, balls, nubs], a, b, h));
        return { masses, clumps : balls, nubs, blades : tufts.concat(stems), marked : true, bladesUnder : true };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Coneflower (Echinacea): Lush Arching Stalks, Stem Leaves & Starry Cone Blooms
    // ------------------------------------------------------------
    function Na__VegBuild__BuildConeflower(rng, recipe, a, b, h, rules, factors) {
        const ca = a * rules.Perennial__CushionWidthShare;
        const cb = b * rules.Perennial__CushionWidthShare;
        const ch = h * rules.Perennial__CushionHeightShare;

        const masses = Na__VegBuild__MassesMound(rng, ca, cb, ch, recipe.Asset__Masses);
        const clumps = Na__VegBuild__ScatterClumps(rng, masses, recipe, factors);
        const nubs   = Na__VegBuild__ScatterNubs(rng, clumps, recipe, factors);
        const tufts  = Na__VegBuild__BuildTufts(rng, recipe, ca * 0.96, cb * 0.96);

        const count    = rng.int(rules.Perennial__StemCountMin, rules.Perennial__StemCountMax);
        const stemW    = (rules.Perennial__StemWidthMm || 5.5) / 1000;
        const rMin     = rules.Perennial__BloomRadiusMinMm / 1000;
        const rMax     = rules.Perennial__BloomRadiusMaxMm / 1000;
        const spacing  = rules.Perennial__BloomSpacing || 0.86;
        const eyeRatio = rules.Perennial__EyeShare || 0.34;
        const lodShare = rules.Perennial__BloomLodShare || 1.15;
        const startAz  = rng.angle();

        const blooms = [];
        const stems  = [];

        for (let k = 0; k < count; k++) {
            const isBud = k >= Math.max(5, Math.round(count * (1 - rules.Perennial__BudShare)));
            const baseR = rng.range(rMin, rMax);
            const r     = isBud ? baseR * rng.range(0.34, 0.44) : baseR;

            let chosen = null;
            for (let tries = 0; tries < Na__VegBuild__PERENNIAL_TRIES; tries++) {
                const az   = startAz + (k + tries * 0.37) * Na__VegBuild__PERENNIAL_GOLDEN + rng.range(-0.28, 0.28);
                const out  = Math.sqrt((k + 0.5) / count) * rng.range(0.74, 1.06);
                const tipR = Math.min(0.94, out * rules.Perennial__Splay * (isBud ? 0.78 : 1.0));
                const bx   = Math.cos(az) * Math.max(0.02, a - r * 0.65) * tipR;
                const bz   = Math.sin(az) * Math.max(0.02, b - r * 0.65) * tipR;
                const dome = 1 - (1 - rules.Perennial__TopMinShare) * Math.pow(Math.min(1, out), 1.18);
                const by   = Math.min(h - r * 1.04, Math.max(ch * 1.02 + r, h * dome * rng.range(0.80, 1.05) - (isBud ? r * 1.1 : 0)));

                let clear = true;
                for (let j = 0; j < blooms.length; j++) {
                    const o   = blooms[j];
                    const gap = (r + o.r) * spacing;
                    const dx  = bx - o.x, dy = by - o.y, dz = bz - o.z;
                    if (dx * dx + dy * dy + dz * dz < gap * gap) { clear = false; break; }
                }
                if (!clear) continue;
                chosen = { x : bx, y : by, z : bz, az, out };
                break;
            }
            if (!chosen) continue;

            blooms.push({
                x        : chosen.x,
                y        : chosen.y,
                z        : chosen.z,
                r        : r,
                mx       : 0,
                my       : ch * 0.5,
                mz       : 0,
                polar    : { bloomShape : isBud ? 'Bud' : 'Coneflower' },
                noCusps  : true,
                ink      : true,
                lodR     : (isBud ? baseR * 0.72 : r) * lodShare,
                eye      : isBud ? 0 : eyeRatio * rng.range(0.92, 1.08),
                eyeStyle : 1
            });

            // Slender arching stalk from inside the leafy basal clump right into the bloom's heart
            const footR = Math.min(0.68, chosen.out * 0.54);
            const fx    = Math.cos(chosen.az) * ca * footR;
            const fz    = Math.sin(chosen.az) * cb * footR;
            const fy    = ch * rng.range(0.36, 0.62);
            const ex    = chosen.x;
            const ey    = chosen.y + r * 0.06;
            const ez    = chosen.z;
            const stemP = [
                fx, fy, fz,
                fx + (ex - fx) * 0.14, fy + (ey - fy) * 0.42, fz + (ez - fz) * 0.14,
                fx + (ex - fx) * 0.64, fy + (ey - fy) * 0.80, fz + (ez - fz) * 0.64,
                ex, ey, ez
            ];
            stems.push({ p : stemP, w : stemW * rng.range(0.84, 1.12), stem : true });

            // Crisp lance-shaped stem leaf branching off ~45% of stalks partway up
            if (!isBud && rng.chance(0.46)) {
                const leafAt = Na__VegBuild__BladeAt(stemP, rng.range(0.36, 0.58));
                if (leafAt.y > ch * 0.75 && leafAt.y < chosen.y - r * 1.4) {
                    const lfAz = chosen.az + (k % 2 === 0 ? 1 : -1) * rng.range(0.45, 1.15);
                    const lfL  = rng.range(0.075, 0.13);
                    stems.push({
                        p : [
                            leafAt.x, leafAt.y, leafAt.z,
                            leafAt.x + Math.cos(lfAz) * lfL * 0.36, leafAt.y + lfL * 0.48, leafAt.z + Math.sin(lfAz) * lfL * 0.36,
                            leafAt.x + Math.cos(lfAz) * lfL * 0.82, leafAt.y + lfL * 0.54, leafAt.z + Math.sin(lfAz) * lfL * 0.82,
                            leafAt.x + Math.cos(lfAz) * lfL, leafAt.y + lfL * 0.16, leafAt.z + Math.sin(lfAz) * lfL
                        ],
                        w : 0.015
                    });
                }
            }
        }

        const balls = clumps.concat(blooms);
        Na__VegBuild__FitBlades(stems, Na__VegBuild__FitAhead([masses, balls, nubs], a, b, h));
        return { masses, clumps : balls, nubs, blades : tufts.concat(stems), marked : false, bladesUnder : true };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Cottage Peony: Finely Divided Foliage Mound With Lush Multi-Layered Cup Blooms & Buds
    // ------------------------------------------------------------
    function Na__VegBuild__BuildPeony(rng, recipe, a, b, h, rules, factors) {
        const ca = a * rules.Perennial__CushionWidthShare;
        const cb = b * rules.Perennial__CushionWidthShare;
        const ch = h * rules.Perennial__CushionHeightShare;

        const masses   = Na__VegBuild__MassesMound(rng, ca, cb, ch, recipe.Asset__Masses);
        const count    = rng.int(rules.Perennial__StemCountMin, rules.Perennial__StemCountMax);
        const stemW    = (rules.Perennial__StemWidthMm || 5.5) / 1000;
        const rMin     = rules.Perennial__BloomRadiusMinMm / 1000;
        const rMax     = rules.Perennial__BloomRadiusMaxMm / 1000;
        const spacing  = rules.Perennial__BloomSpacing || 0.82;
        const eyeRatio = rules.Perennial__EyeShare || 0.31;
        const lodShare = rules.Perennial__BloomLodShare || 1.12;
        const startAz  = rng.angle();
        const lowY     = h * rules.Perennial__TopMinShare;

        const blooms = [];
        const stems  = [];

        for (let k = 0; k < count; k++) {
            const r = rng.range(rMin, rMax);
            for (let tries = 0; tries < Na__VegBuild__PERENNIAL_TRIES; tries++) {
                const m     = masses[(k + tries) % masses.length];
                const az    = startAz + (k + tries * 0.41) * Na__VegBuild__PERENNIAL_GOLDEN + rng.range(-0.28, 0.28);
                const up    = rng.range(-0.14, 1.0);
                const s     = Math.sqrt(Math.max(0, 1 - up * up));
                const reach = m.r * rng.range(1.04, 1.28);
                const bx    = m.x + Math.cos(az) * s * reach;
                const by    = Math.min(h - r * 1.02, m.y + up * reach + r * 0.22);
                const bz    = m.z + Math.sin(az) * s * reach;
                if (by < Math.max(r * 0.85, lowY)) continue;

                let clear = true;
                for (let j = 0; j < masses.length && clear; j++) {
                    const o = masses[j];
                    if (o === m) continue;
                    const dx = bx - o.x, dy = by - o.y, dz = bz - o.z;
                    if (dx * dx + dy * dy + dz * dz < (o.r * 0.80) * (o.r * 0.80)) clear = false;
                }
                for (let j = 0; j < blooms.length && clear; j++) {
                    const o   = blooms[j];
                    const gap = (r + o.r) * spacing;
                    const dx  = bx - o.x, dy = by - o.y, dz = bz - o.z;
                    if (dx * dx + dy * dy + dz * dz < gap * gap) clear = false;
                }
                if (!clear) continue;

                blooms.push({
                    x        : bx,
                    y        : by,
                    z        : bz,
                    r        : r,
                    mx       : m.x,
                    my       : m.y,
                    mz       : m.z,
                    polar    : { bloomShape : 'Peony' },
                    noCusps  : true,
                    ink      : true,
                    lodR     : r * lodShare,
                    eye      : eyeRatio * rng.range(0.90, 1.10),
                    eyeStyle : 2,
                    mark     : rng.chance(0.55) ? 0.36 : 0,
                    markAt   : rng.next()
                });

                // Short rising stem connecting proud blooms cleanly down into the foliage mound (never poking below)
                if (by > ch * 0.78 && stemW > 0) {
                    const sx = bx * 0.74, sz = bz * 0.74;
                    const sy = Math.max(ch * 0.50, by - r * 1.45);
                    stems.push({
                        p : [
                            sx, sy, sz,
                            sx + (bx - sx) * 0.25, sy + (by - sy) * 0.40, sz + (bz - sz) * 0.25,
                            sx + (bx - sx) * 0.72, sy + (by - sy) * 0.76, sz + (bz - sz) * 0.72,
                            bx, by - r * 0.18, bz
                        ],
                        w    : stemW * rng.range(0.84, 1.10),
                        stem : true
                    });
                }

                // Tight round Peony bud tucked snugly beside ~40% of blooms (connected inside the foliage)
                if (rng.chance(rules.Perennial__BudShare)) {
                    const budAz = az + (rng.chance(0.5) ? 0.78 : -0.78);
                    const budR  = r * rng.range(0.36, 0.44);
                    const dist  = (r + budR) * 0.94;
                    const ux    = bx + Math.cos(budAz) * dist;
                    const uy    = Math.min(h - budR * 1.05, by + rng.range(-0.10, 0.40) * r);
                    const uz    = bz + Math.sin(budAz) * dist;
                    if (uy >= lowY * 0.92 && Math.abs(ux) <= a && Math.abs(uz) <= b) {
                        blooms.push({
                            x       : ux,
                            y       : uy,
                            z       : uz,
                            r       : budR,
                            mx      : m.x,
                            my      : m.y,
                            mz      : m.z,
                            polar   : { bloomShape : 'Bud' },
                            noCusps : true,
                            ink     : true,
                            lodR    : r * lodShare,
                            mark    : 0.38,
                            markAt  : rng.next()
                        });
                        if (stemW > 0 && uy > ch * 0.76) {
                            const bsy = Math.max(ch * 0.52, uy - r * 1.25);
                            stems.push({
                                p : [
                                    ux * 0.76, bsy, uz * 0.76,
                                    ux * 0.86, bsy + (uy - bsy) * 0.45, uz * 0.86,
                                    ux * 0.96, uy - budR * 0.6, uz * 0.96,
                                    ux, uy, uz
                                ],
                                w    : stemW * 0.72,
                                stem : true
                            });
                        }
                    }
                }
                break;
            }
        }

        // Leaf clumps wrap finely around the blooms without cutting through their faces
        const clear  = Na__VegBuild__PERENNIAL_LEAF_CLEAR;
        const leaves = Na__VegBuild__ScatterClumps(rng, masses, recipe, factors).filter((c) => !blooms.some((bm) => {
            const dx = c.x - bm.x, dy = c.y - bm.y, dz = c.z - bm.z;
            const reach = bm.r + c.r * clear;
            return dx * dx + dy * dy + dz * dz < reach * reach;
        }));
        const nubs   = Na__VegBuild__ScatterNubs(rng, leaves, recipe, factors);
        const tufts  = Na__VegBuild__BuildTufts(rng, recipe, ca * 0.94, cb * 0.94);
        const balls  = leaves.concat(blooms);

        Na__VegBuild__FitBlades(stems, Na__VegBuild__FitAhead([masses, balls, nubs], a, b, h));
        return { masses, clumps : balls, nubs, blades : tufts.concat(stems), marked : true, bladesUnder : true };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build a Cottage Garden Perennial (Delphinium, Coneflower or Cottage Peony, v1.6.0)
    // ------------------------------------------------------------
    function Na__VegBuild__CottagePerennial(recipe, plop, factors) {
        const rng   = Na__VegRand__Create(plop.seed);
        const { a, b, h, widthM, depthM, highM } = Na__VegBuild__SizeOf(rng, recipe, plop);
        const rules = recipe.Asset__Perennial;
        const habit = rules ? rules.Perennial__Habit : 'Peony';

        let built;
        if (habit === 'Delphinium')      built = Na__VegBuild__BuildDelphinium(rng, recipe, a, b, h, rules, factors);
        else if (habit === 'Coneflower') built = Na__VegBuild__BuildConeflower(rng, recipe, a, b, h, rules, factors);
        else                             built = Na__VegBuild__BuildPeony(rng, recipe, a, b, h, rules, factors);

        return Na__VegBuild__Assemble(rng, recipe, plop, factors, {
            masses      : built.masses,
            clumps      : built.clumps,
            nubs        : built.nubs,
            blades      : built.blades,
            a,
            b,
            h,
            widthM,
            depthM,
            highM,
            marked      : built.marked,
            bladesUnder : built.bladesUnder
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Which Generator
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Generators, by Name and Version
    // ------------------------------------------------------------
    // Kept in step with Vegetation__Generators__Config in Na__Vegetation__AppConfig__.json,
    // which is what the library's build util checks an asset against.
    // ------------------------------------------------------------
    const Na__VegBuild__GENERATORS = {
        BallCluster    : { 1 : Na__VegBuild__Bush },
        ClippedForm    : { 1 : Na__VegBuild__ClippedForm },
        FloweringMound : { 1 : Na__VegBuild__FloweringMound },
        SpikedClump    : { 1 : Na__VegBuild__SpikedClump },
        GrassFountain  : { 1 : Na__VegBuild__GrassFountain },
        MultiStem      : { 1 : Na__VegBuild__MultiStem },
        CanopyTree     : { 1 : Na__VegBuild__CanopyTree },
        LandscapeTree  : { 1 : Na__VegBuild__LandscapeTree },
        ConiferTree      : { 1 : Na__VegBuild__ConiferTree },
        WallVine         : { 1 : Na__VegBuild__WallVine },
        CottagePerennial : { 1 : Na__VegBuild__CottagePerennial }
    };
    // ------------------------------------------------------------


    // FUNCTION | Build a Plant by the Generator Its Recipe Names
    // ------------------------------------------------------------
    // Returns null for a generator this version of the app does not have, and says
    // so: a plant saved by a newer page is left out rather than drawn wrongly.
    // ------------------------------------------------------------
    function Na__VegBuild__BuildPlant(recipe, plop, factors) {
        const named   = recipe.Asset__Generator;
        const family  = named ? Na__VegBuild__GENERATORS[named.Generator__Name] : null;
        const builder = family ? family[named.Generator__Version] : null;
        if (!builder) {
            console.warn('[ValeVision3D Vegetation] No generator for ' + recipe.Asset__Id + ': a plant was left out.');
            return null;
        }
        return builder(recipe, plop, factors);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Bush Builder API
    // ------------------------------------------------------------
    export {
        Na__VegBuild__STYLE_N,
        Na__VegBuild__CUSP_U_N,
        Na__VegBuild__TIER_MASS,
        Na__VegBuild__TIER_CLUMP,
        Na__VegBuild__TIER_NUB,
        Na__VegBuild__BuildPlant
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
