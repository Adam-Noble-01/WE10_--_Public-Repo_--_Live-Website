// =============================================================================
// TRUEVISION3D - SECTION CUT ENGINE - STOREY SLIDER STOPS
// =============================================================================
//
// FILE       : Na__SectionCut__StoreyStops__.js
// NAMESPACE  : Na__StoreyStops
// MODULE     : Section Cut Engine - Storey Slider Stops (pure data leaf)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Turn configured floor plan planes into ordered, snapped vertical
//              slider stops from the lowest floor up to the full uncut roof
// CREATED    : 30-Nov-2026
//
// DESCRIPTION:
// - The 3D Storey Cut Slider follows whatever floor plan planes a project has
//   configured (authored in Dev Tools -> Floor Plans or synced from SketchUp
//   Scene Sync). Adding, moving or removing a floor plan plane immediately
//   updates the stops this module produces.
// - Pure logic with no DOM and no Three.js imports so it runs directly under
//   Node in Na__Test__StoreyCutSlider__.test.mjs.
// - Stops are ordered strictly bottom-to-top (lowest floor at fraction 0, top
//   uncut Roof Level stop at fraction 1). When a project has floor plans (e.g.
//   Ground Floor and First Floor) but no explicit Roof plan, a top uncut
//   Roof Level stop is appended automatically using the measured building top
//   height so clients can always slide smoothly from full building down into
//   each storey.
// - Track fractions are spaced EQUIDISTANT along the vertical rail (i / (n - 1))
//   so every floor stop has balanced breathing room (e.g. 0%, 50%, 100% for
//   Ground Floor, First Floor, Roof Level), while piecewise-linear mapping
//   still glides through every real 3D building millimetre between floors.
// - FUTURE BASEMENT SUPPORT:
//   Floor plans assigned to the 'basement' storey level (cut height below
//   -1000 mm, FloorPlan__StoreyLevel: 'basement', or names containing
//   'Basement', 'Cellar' or 'Lower Ground') are automatically recognised by
//   Na__StoreyStops__ResolveStoreyKey, sorted beneath Ground Floor at track
//   fraction 0, labelled 'Basement Level' (unless given a custom name like
//   'Lower Ground'), and paired with iconKey 'basement' (Icon__StoreyCut__Basement__.svg).
//   No extra wiring is needed once a project includes a basement floor plan.
//
// INTEGRATION:
// - Na__UiFeature__StoreyCutSlider__.js feeds enabled floor plans from
//   Na__FloorPlan__ProjectJson__Data__.js and building bounds from
//   Na__FloorPlan__Framing__.js into Na__StoreyStops__Build.
// - Tested by 80__Testing__PrototypeEnvironment/Na__Test__StoreyCutSlider__.test.mjs.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.1.0
// - Equidistant vertical track fractions (i / (n - 1)) for balanced spacing.
// - Renamed top stop label from 'Roof' to 'Roof Level' (two-word symmetry with
//   'Ground Floor' and 'First Floor').
// - Added canonical icon key resolution (basement, ground, first, second,
//   third, roof), explicit Third Floor name recognition, future Basement
//   support notes/hooks, and scene-binding stop matcher FindMatchingStopIndex.
//
// 30-Nov-2026 - Version 1.0.0
// - Initial implementation for the interactive 3D Storey Cut Slider.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Stop Layout and Tolerance Defaults (Millimetres / Track Fractions)
    // ------------------------------------------------------------
    const Na__StoreyStops__ROOF_STOP_ID         = 'StoreyStop__Roof';
    const Na__StoreyStops__ROOF_LABEL           = 'Roof Level';                 // <-- Two-word symmetry with Ground Floor / First Floor
    const Na__StoreyStops__ROOF_CLEARANCE_MM    = 400;                          // <-- Clears the ridge cleanly before settling uncut
    const Na__StoreyStops__ROOF_MIN_ABOVE_MM    = 2400;                         // <-- Fallback rise above highest cut when bounds are unavailable
    const Na__StoreyStops__ROOF_EXPLICIT_GAP_MM = 500;                          // <-- Minimum step above the floor below an explicit Roof plan
    const Na__StoreyStops__DEDUPE_TOL_MM        = 50;                           // <-- Plans within 50 mm share one stop
    const Na__StoreyStops__BASEMENT_MAX_CUT_MM  = -1000;                        // <-- Future basement support: cuts below -1000 mm classify as basement
    const Na__StoreyStops__GENERIC_PLAN_RE      = /^floor\s*plan\s*\d+$/i;      // <-- Generic auto-generated plan name ("Floor Plan 1")
    const Na__StoreyStops__ROOF_NAME_RE         = /^roof(\s+(floor|level))?(\s+plan)?$/i;
    const Na__StoreyStops__BASEMENT_NAME_RE     = /^basement(\s+(floor|level))?(\s+plan)?$/i;
    const Na__StoreyStops__THIRD_HINT_RE        = /\b(third|3rd)\b|thirdfloor/i;
    const Na__StoreyStops__SECOND_HINT_RE       = /\b(second|2nd)\b|secondfloor/i;
    const Na__StoreyStops__FIRST_HINT_RE        = /\b(first|1st)\b|firstfloor/i;
    const Na__StoreyStops__GROUND_HINT_RE       = /\bground\b|groundfloor/i;
    const Na__StoreyStops__BASEMENT_HINT_RE     = /\b(basement|cellar|lower\s*ground|sub[\s-]*basement)\b|basement/i;
    const Na__StoreyStops__ROOF_HINT_RE         = /\broof\b/i;
    const Na__StoreyStops__TRAILING_PLAN_RE     = /\s+plan$/i;
    const Na__StoreyStops__STOREY_LABELS        = Object.freeze({
        basement : 'Basement Level',                                            // <-- Future basement support: matches two-word floor/level rhythm
        ground   : 'Ground Floor',
        first    : 'First Floor',
        second   : 'Second Floor',
        third    : 'Third Floor',
        roof     : 'Roof Level'
    });
    const Na__StoreyStops__CANONICAL_ICON_KEYS  = Object.freeze([
        'basement',
        'ground',
        'first',
        'second',
        'third',
        'roof'
    ]);
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Label, Storey Key and Icon Key Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Title-Case a Plain Words Label
    // ------------------------------------------------------------
    function Na__StoreyStops__TitleCase(text) {
        if (typeof text !== 'string') return '';
        return text
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\b([a-z])([a-z]*)/gi, (_, first, rest) => first.toUpperCase() + rest.toLowerCase());
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve Canonical Storey Key for a Floor Plan
    // ------------------------------------------------------------
    // Uses Na__FpData__GetStoreyLevel's key when set, while also recognising
    // Third Floor names (which the 5-band FloorPlan default config can guess
    // as 'roof' from height >= 6800 mm) and future Basement plans (explicit
    // 'basement' key, basement/cellar/lower-ground names, or cuts < -1000 mm).
    // ------------------------------------------------------------
    function Na__StoreyStops__ResolveStoreyKey(planName, storey, cutHeightMm) {
        const raw        = (typeof planName === 'string') ? planName.replace(/\s+/g, ' ').trim() : '';
        const rawKey     = (storey && typeof storey.key === 'string') ? storey.key.trim().toLowerCase() : '';
        const wasGuessed = Boolean(storey && storey.guessed === true);

        // Explicit author choice always wins (unless absent).
        if (rawKey && !wasGuessed && Na__StoreyStops__CANONICAL_ICON_KEYS.includes(rawKey)) {
            return rawKey;
        }

        // FUTURE BASEMENT SUPPORT: longest/most-specific name hints first so
        // "Lower Ground Floor" classifies as 'basement' rather than 'ground'.
        if (raw && Na__StoreyStops__BASEMENT_HINT_RE.test(raw)) return 'basement';
        if (raw && Na__StoreyStops__THIRD_HINT_RE.test(raw))    return 'third';
        if (raw && Na__StoreyStops__SECOND_HINT_RE.test(raw))   return 'second';
        if (raw && Na__StoreyStops__FIRST_HINT_RE.test(raw))    return 'first';
        if (raw && Na__StoreyStops__GROUND_HINT_RE.test(raw))   return 'ground';
        if (raw && Na__StoreyStops__ROOF_HINT_RE.test(raw))     return 'roof';

        if (rawKey && Na__StoreyStops__CANONICAL_ICON_KEYS.includes(rawKey)) {
            return rawKey;
        }

        // Height fallback for unlabelled plans (future basement cuts < -1000 mm).
        if (Number.isFinite(cutHeightMm) && cutHeightMm < Na__StoreyStops__BASEMENT_MAX_CUT_MM) {
            return 'basement';
        }
        return rawKey;
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve Which Per-Storey Icon Asset Key Matches a Stop
    // ------------------------------------------------------------
    // Returns one of: 'basement' | 'ground' | 'first' | 'second' | 'third' | 'roof'.
    // Future basement stops resolve to 'basement' automatically so they pick up
    // Icon__StoreyCut__Basement__.svg with zero UI changes.
    // ------------------------------------------------------------
    function Na__StoreyStops__ResolveIconKey(stop, index, stops) {
        if (!stop || typeof stop !== 'object') return 'ground';
        if (stop.isRoof || stop.isUncut) return 'roof';

        const key = (typeof stop.storeyKey === 'string') ? stop.storeyKey.trim().toLowerCase() : '';
        if (Na__StoreyStops__CANONICAL_ICON_KEYS.includes(key)) return key;

        const label = (typeof stop.label === 'string') ? stop.label : '';
        if (Na__StoreyStops__BASEMENT_HINT_RE.test(label)) return 'basement';
        if (Na__StoreyStops__THIRD_HINT_RE.test(label))    return 'third';
        if (Na__StoreyStops__SECOND_HINT_RE.test(label))   return 'second';
        if (Na__StoreyStops__FIRST_HINT_RE.test(label))    return 'first';
        if (Na__StoreyStops__GROUND_HINT_RE.test(label))   return 'ground';
        if (Na__StoreyStops__ROOF_HINT_RE.test(label))     return 'roof';

        if (Number.isFinite(stop.cutHeightMm) && stop.cutHeightMm < Na__StoreyStops__BASEMENT_MAX_CUT_MM) {
            return 'basement';
        }

        // Custom-named above-ground floor fallback (e.g. "Mezzanine"): step up
        // cleanly by position among non-basement stops.
        let aboveGroundRank = 0;
        if (Array.isArray(stops) && Number.isInteger(index) && index >= 0) {
            for (let i = 0; i < index; i++) {
                const earlier = stops[i];
                if (!earlier) continue;
                const isSubterranean = earlier.storeyKey === 'basement'
                    || (Number.isFinite(earlier.cutHeightMm) && earlier.cutHeightMm < Na__StoreyStops__BASEMENT_MAX_CUT_MM);
                if (!isSubterranean) aboveGroundRank++;
            }
        }
        if (aboveGroundRank <= 0) return 'ground';
        if (aboveGroundRank === 1) return 'first';
        if (aboveGroundRank === 2) return 'second';
        return 'third';
    }
    // ------------------------------------------------------------


    // FUNCTION | Turn a Floor Plan Name and Storey Info Into a Short Client Label
    // ------------------------------------------------------------
    // Clients see crisp two-word architectural names on the vertical rail
    // ("Ground Floor", "First Floor", "Second Floor", "Third Floor", "Roof Level",
    // "Basement Level") rather than raw SketchUp sync codes
    // ("TV32__PLAN__GroundFloor") or trailing "Plan" suffixes.
    // ------------------------------------------------------------
    function Na__StoreyStops__FormatLabel(planName, storey, resolvedKey) {
        const raw       = (typeof planName === 'string') ? planName.replace(/\s+/g, ' ').trim() : '';
        const storeyKey = (typeof resolvedKey === 'string' && resolvedKey)
            ? resolvedKey.trim().toLowerCase()
            : ((storey && typeof storey.key === 'string') ? storey.key.trim().toLowerCase() : '');
        const fallback  = Na__StoreyStops__STOREY_LABELS[storeyKey]
            || Na__StoreyStops__TitleCase(storey && storey.label ? storey.label : '');

        if (storeyKey === 'roof' && (raw === '' || raw.includes('__') || Na__StoreyStops__GENERIC_PLAN_RE.test(raw) || Na__StoreyStops__ROOF_NAME_RE.test(raw))) {
            return Na__StoreyStops__ROOF_LABEL;
        }

        if (raw === '' || raw.includes('__') || Na__StoreyStops__GENERIC_PLAN_RE.test(raw)) {
            return fallback || 'Floor';
        }

        if (Na__StoreyStops__ROOF_NAME_RE.test(raw)) {
            return Na__StoreyStops__ROOF_LABEL;
        }

        if (Na__StoreyStops__BASEMENT_NAME_RE.test(raw)) {
            return Na__StoreyStops__STOREY_LABELS.basement;
        }

        const stripped = raw.replace(Na__StoreyStops__TRAILING_PLAN_RE, '').trim();
        if (Na__StoreyStops__ROOF_NAME_RE.test(stripped))     return Na__StoreyStops__ROOF_LABEL;
        if (Na__StoreyStops__BASEMENT_NAME_RE.test(stripped)) return Na__StoreyStops__STOREY_LABELS.basement;
        return stripped || fallback || raw;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Track Fraction Layout
// -----------------------------------------------------------------------------

    // FUNCTION | Assign Equidistant Vertical Track Fractions (0 = Bottom, 1 = Top)
    // ------------------------------------------------------------
    // Spaces every stop evenly along the vertical rail (e.g. 0, 0.5, 1 for
    // Ground Floor, First Floor, Roof Level; 0, 0.3333, 0.6667, 1 for four
    // stops) so the slider looks visually balanced regardless of roof pitch
    // height, while piecewise-linear interpolation still glides through every
    // real 3D building millimetre between consecutive stops.
    // ------------------------------------------------------------
    function Na__StoreyStops__AssignFractions(stops) {
        const count = Array.isArray(stops) ? stops.length : 0;
        if (count === 0) return stops;
        if (count === 1) {
            stops[0].fraction = 1;
            return stops;
        }

        for (let i = 0; i < count; i++) {
            stops[i].fraction = Math.round((i / (count - 1)) * 10000) / 10000;
        }
        stops[0].fraction         = 0;
        stops[count - 1].fraction = 1;
        return stops;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building Ordered Stops From Floor Plans
// -----------------------------------------------------------------------------

    // FUNCTION | Build Ordered Slider Stops From Enabled Floor Plans
    // ------------------------------------------------------------
    // plans   : Array of floor plan records (authored and/or SketchUp-synced)
    // options : {
    //   getCutHeightMm   : (plan) => number | null
    //   resolveStorey    : (plan) => { key, label, title } | null
    //   buildingMaxYMm   : number | null   (measured building top in mm)
    //   roofClearanceMm  : number          (default 400 mm above building top)
    //   dedupeToleranceMm: number          (default 50 mm)
    //   minTrackGap      : number          (default 0.14)
    // }
    //
    // Returns an empty array when the project has no cutting floor plans to
    // slide between; otherwise returns stops ordered lowest (0) to Roof (1).
    // ------------------------------------------------------------
    function Na__StoreyStops__Build(plans, options) {
        if (!Array.isArray(plans) || plans.length === 0) return [];

        const opts            = options || {};
        const getCutHeightMm  = (typeof opts.getCutHeightMm === 'function')
            ? opts.getCutHeightMm
            : (plan) => {
                const datum  = Number.isFinite(plan.FloorPlan__FloorDatumMm) ? plan.FloorPlan__FloorDatumMm : 0;
                const offset = Number.isFinite(plan.FloorPlan__CutOffsetMm)  ? plan.FloorPlan__CutOffsetMm  : 1200;
                return datum + offset;
            };
        const resolveStorey   = (typeof opts.resolveStorey === 'function') ? opts.resolveStorey : () => null;
        const buildingMaxYMm  = Number.isFinite(opts.buildingMaxYMm) ? opts.buildingMaxYMm : null;
        const roofClearanceMm = Number.isFinite(opts.roofClearanceMm) ? opts.roofClearanceMm : Na__StoreyStops__ROOF_CLEARANCE_MM;
        const dedupeTolMm     = Number.isFinite(opts.dedupeToleranceMm) ? opts.dedupeToleranceMm : Na__StoreyStops__DEDUPE_TOL_MM;

        // 1. Collect valid enabled floor plans with finite cut heights.
        const rawEntries = [];
        for (let i = 0; i < plans.length; i++) {
            const plan = plans[i];
            if (!plan || typeof plan !== 'object') continue;
            if (plan.FloorPlan__Enabled === false) continue;

            const cutHeightMm = getCutHeightMm(plan);
            if (!Number.isFinite(cutHeightMm)) continue;

            const storey    = resolveStorey(plan);
            const storeyKey = Na__StoreyStops__ResolveStoreyKey(plan.FloorPlan__Name, storey, cutHeightMm);
            const isSynced  = plan.Sync__Source === 'sketchup';

            rawEntries.push({
                id          : String(plan.FloorPlan__Id || ('FloorPlan_' + (i + 1))),
                planId      : plan.FloorPlan__Id || null,
                label       : Na__StoreyStops__FormatLabel(plan.FloorPlan__Name, storey, storeyKey),
                storeyKey   : storeyKey,
                iconKey     : 'ground',
                cutHeightMm : Math.round(cutHeightMm),
                order       : Number.isFinite(plan.FloorPlan__Order) ? plan.FloorPlan__Order : (i + 1),
                isSynced    : isSynced,
                isRoof      : storeyKey === 'roof',
                isUncut     : false,
                isSynthetic : false,
                fraction    : 0
            });
        }

        if (rawEntries.length === 0) return [];

        // 2. Sort lowest cut height to highest (prefer authored over synced on ties).
        //    FUTURE BASEMENT SUPPORT: basement cuts (negative mm below -1000) naturally
        //    sort ahead of Ground Floor here so they occupy index 0 (bottom of rail).
        rawEntries.sort((a, b) => {
            if (a.cutHeightMm !== b.cutHeightMm) return a.cutHeightMm - b.cutHeightMm;
            if (a.isSynced !== b.isSynced) return a.isSynced ? 1 : -1;
            return a.order - b.order;
        });

        // 3. Deduplicate plans sitting at effectively the same cut height.
        const stops = [];
        for (let i = 0; i < rawEntries.length; i++) {
            const candidate = rawEntries[i];
            const prev      = stops.length > 0 ? stops[stops.length - 1] : null;
            if (prev && Math.abs(candidate.cutHeightMm - prev.cutHeightMm) <= dedupeTolMm) {
                if (prev.isSynced && !candidate.isSynced) {
                    stops[stops.length - 1] = candidate;                         // <-- Authored plan wins over synced duplicate
                }
                continue;
            }
            stops.push(candidate);
        }

        // 4. Ensure the top stop is an uncut Roof Level stop above the highest storey.
        const top = stops[stops.length - 1];
        if (top.isRoof) {
            if (stops.length < 2) return [];                                     // <-- Only a Roof plan and no cutting floors below it
            const belowRoof  = stops[stops.length - 2];
            const desiredTop = Math.max(
                top.cutHeightMm,
                belowRoof.cutHeightMm + Na__StoreyStops__ROOF_EXPLICIT_GAP_MM,
                buildingMaxYMm !== null ? Math.round(buildingMaxYMm + roofClearanceMm) : top.cutHeightMm
            );
            top.cutHeightMm = desiredTop;
            top.isUncut     = true;
            top.label       = top.label || Na__StoreyStops__ROOF_LABEL;
        } else {
            const minRoofAbove = top.cutHeightMm + Na__StoreyStops__ROOF_MIN_ABOVE_MM;
            const roofHeightMm = (buildingMaxYMm !== null)
                ? Math.round(Math.max(top.cutHeightMm + Na__StoreyStops__ROOF_EXPLICIT_GAP_MM, buildingMaxYMm + roofClearanceMm))
                : Math.round(minRoofAbove);

            stops.push({
                id          : Na__StoreyStops__ROOF_STOP_ID,
                planId      : null,
                label       : Na__StoreyStops__ROOF_LABEL,
                storeyKey   : 'roof',
                iconKey     : 'roof',
                cutHeightMm : roofHeightMm,
                order       : top.order + 1,
                isSynced    : false,
                isRoof      : true,
                isUncut     : true,
                isSynthetic : true,
                fraction    : 1
            });
        }

        if (stops.length < 2) return [];

        // 5. Assign per-storey icon keys and equidistant vertical track fractions.
        for (let i = 0; i < stops.length; i++) {
            stops[i].iconKey = Na__StoreyStops__ResolveIconKey(stops[i], i, stops);
        }
        return Na__StoreyStops__AssignFractions(stops);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Interpolation, Snapping and Default Landing
// -----------------------------------------------------------------------------

    // FUNCTION | Convert a Track Fraction (0..1) Into a World Cut Height (mm)
    // ------------------------------------------------------------
    function Na__StoreyStops__FractionToHeightMm(stops, fraction) {
        if (!Array.isArray(stops) || stops.length === 0) return null;
        if (stops.length === 1) return stops[0].cutHeightMm;

        const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
        if (clamped <= stops[0].fraction) return stops[0].cutHeightMm;
        const last = stops[stops.length - 1];
        if (clamped >= last.fraction) return last.cutHeightMm;

        for (let i = 0; i < stops.length - 1; i++) {
            const lo = stops[i];
            const hi = stops[i + 1];
            if (clamped >= lo.fraction && clamped <= hi.fraction) {
                const span = hi.fraction - lo.fraction;
                const t    = (span > 0) ? ((clamped - lo.fraction) / span) : 0;
                return Math.round(lo.cutHeightMm + (hi.cutHeightMm - lo.cutHeightMm) * t);
            }
        }
        return last.cutHeightMm;
    }
    // ------------------------------------------------------------


    // FUNCTION | Convert a World Cut Height (mm) Back Into a Track Fraction (0..1)
    // ------------------------------------------------------------
    function Na__StoreyStops__HeightMmToFraction(stops, heightMm) {
        if (!Array.isArray(stops) || stops.length === 0) return 0;
        if (stops.length === 1) return stops[0].fraction;
        if (!Number.isFinite(heightMm)) return 1;

        if (heightMm <= stops[0].cutHeightMm) return stops[0].fraction;
        const last = stops[stops.length - 1];
        if (heightMm >= last.cutHeightMm) return last.fraction;

        for (let i = 0; i < stops.length - 1; i++) {
            const lo = stops[i];
            const hi = stops[i + 1];
            if (heightMm >= lo.cutHeightMm && heightMm <= hi.cutHeightMm) {
                const span = hi.cutHeightMm - lo.cutHeightMm;
                const t    = (span > 0) ? ((heightMm - lo.cutHeightMm) / span) : 0;
                return lo.fraction + (hi.fraction - lo.fraction) * t;
            }
        }
        return last.fraction;
    }
    // ------------------------------------------------------------


    // FUNCTION | Find the Nearest Configured Stop to a Track Fraction
    // ------------------------------------------------------------
    function Na__StoreyStops__FindNearestStop(stops, fraction) {
        if (!Array.isArray(stops) || stops.length === 0) return null;
        const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));

        let bestIndex = 0;
        let bestDist  = Math.abs(clamped - stops[0].fraction);

        for (let i = 1; i < stops.length; i++) {
            const dist = Math.abs(clamped - stops[i].fraction);
            if (dist < bestDist) {
                bestDist  = dist;
                bestIndex = i;
            }
        }

        return {
            index    : bestIndex,
            stop     : stops[bestIndex],
            distance : bestDist
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Choose the Opening Cut Stop When the User First Opens the Slider
    // ------------------------------------------------------------
    // Opens one stop down from Roof (e.g. First Floor on a two-storey house,
    // Ground Floor on a bungalow) so the animated entrance immediately shows
    // the building slicing open without requiring any written instruction.
    // ------------------------------------------------------------
    function Na__StoreyStops__FindOpeningStopIndex(stops) {
        if (!Array.isArray(stops) || stops.length === 0) return -1;
        if (stops.length === 1) return 0;
        for (let i = stops.length - 1; i >= 0; i--) {
            if (!stops[i].isUncut) return i;
        }
        return 0;
    }
    // ------------------------------------------------------------

    // FUNCTION | Match a Saved Scene Storey Cut Binding Against Live Stops
    // ------------------------------------------------------------
    // Resolves PresentationMode__Scene__StoreyCut back to a stop index:
    //   1. Exact stop id or linked floor plan id
    //   2. Canonical storey key (e.g. 'basement', 'ground', 'first', 'second', 'third')
    //   3. Closest cutting stop to a saved cut height in mm
    // Returns -1 when no configured cutting stop matches.
    // ------------------------------------------------------------
    function Na__StoreyStops__FindMatchingStopIndex(stops, binding) {
        if (!Array.isArray(stops) || stops.length === 0) return -1;
        if (!binding || typeof binding !== 'object') return -1;

        const stopId    = (typeof binding.StoreyCut__StopId === 'string')    ? binding.StoreyCut__StopId.trim() : '';
        const planId    = (typeof binding.StoreyCut__PlanId === 'string')    ? binding.StoreyCut__PlanId.trim() : '';
        const storeyKey = (typeof binding.StoreyCut__StoreyKey === 'string') ? binding.StoreyCut__StoreyKey.trim().toLowerCase() : '';
        const heightMm  = binding.StoreyCut__CutHeightMm;

        if (stopId || planId) {
            for (let i = 0; i < stops.length; i++) {
                const s = stops[i];
                if (stopId && s.id === stopId) return i;
                if (planId && s.planId === planId) return i;
            }
        }

        if (storeyKey) {
            for (let i = 0; i < stops.length; i++) {
                const s = stops[i];
                if (s.storeyKey === storeyKey || s.iconKey === storeyKey) return i;
            }
        }

        if (Number.isFinite(heightMm)) {
            let bestIndex = -1;
            let bestDiff  = Infinity;
            for (let i = 0; i < stops.length; i++) {
                if (stops[i].isUncut) continue;
                const diff = Math.abs(stops[i].cutHeightMm - heightMm);
                if (diff < bestDiff) {
                    bestDiff  = diff;
                    bestIndex = i;
                }
            }
            if (bestIndex !== -1) return bestIndex;
        }

        return -1;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Storey Stops Pure Data API
    // ------------------------------------------------------------
    export {
        Na__StoreyStops__ROOF_STOP_ID,
        Na__StoreyStops__ROOF_LABEL,
        Na__StoreyStops__ResolveStoreyKey,
        Na__StoreyStops__ResolveIconKey,
        Na__StoreyStops__FormatLabel,
        Na__StoreyStops__AssignFractions,
        Na__StoreyStops__Build,
        Na__StoreyStops__FractionToHeightMm,
        Na__StoreyStops__HeightMmToFraction,
        Na__StoreyStops__FindNearestStop,
        Na__StoreyStops__FindOpeningStopIndex,
        Na__StoreyStops__FindMatchingStopIndex
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
