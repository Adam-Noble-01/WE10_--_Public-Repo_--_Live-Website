# Door Animation System - Technical Documentation
# =============================================================================

**Feature:** Click-to-Open Door Animation for TrueVision3D  
**Created:** 14-Feb-2026  
**Author:** Adam Noble - Noble Architecture  
**Module Version:** 1.12.0 (01-Dec-2026: cupboard doors and drawers that open on a press only; copies of one definition each register)

---

## Recent Changes

**V1.12.0 - 01-Dec-2026 (TrueVision3D v2.190.11)**
- **Fixtures: cupboards and drawers that open on a press.** Adam, 01-Dec-2026:
  "interior doors will always open by default when you walk up to them, unless
  toggled. Fixtures, however, have to be opened." A record is a fixture when its
  ADR name carries a `FixtureAdrNameTokens` token (Element Assembly Studio Pro
  2.7.20 writes `ADR__CabinetFixture__<cabinet id>__<front>` for a cabinet whose
  "Openable in TrueVision" toggle is on) or when it was found in a fixtures
  category (`FixtureCategoryNameTokens`). A fixture opens and shuts on the same
  presses as a door (a click in Orbit, a double-click in Walk and Fly, a
  double-tap on touch), is never set manual, is skipped by the proximity
  trigger, and moves in `FixtureDurationMs`. `record.isFixture`,
  `record.fixtureKind` (`'door'`, `'drawer'` or `'sliding'`),
  `Na__DoorAnim__IsFixture`; `Na__DoorAnim__SetManual` refuses a fixture.
- **The Fixtures tier arrives late.** On a reader's staged load the fixtures
  come after the doors, so the module keeps the fixtures CATEGORY groups
  (`Na__DoorAnimation__CollectFixtureCategories`) and reads their roots at each
  scan. `Na__DoorAnimation__RefreshFixtures` (called by the loading sequence on
  each stage's arrival and when the model is complete) registers what has
  arrived and keeps every record it holds, open ones included. `Initialize` and
  `RebindModelGroups` take the fixture categories as a last argument; the system
  starts for fixtures alone.
- **Copies each register.** An Assembly Run's spans are copies of one cabinet
  definition, so their ADRs share a name. A second copy's registry key is
  `'<name>#2'` (`record.registryKey`; `adrName` stays the node's own name, which
  a plan viewport's saved door keys use); a hit finds its record by object
  (`Na__DoorAnim__RecordForObject`), and each copy's linework is paired with its
  mesh by position.
- **For the MCP and checks:** `Na__DoorAnim__ListInteractive` returns every door
  and fixture as plain rows (key, name, fixture, kind, state, progress, manual,
  panels, linework, and the ADR's position in mm in three.js axes). The
  registry announces doors and fixtures apart: `<html data-na-door-count>` (all)
  and `data-na-fixture-count`, and the event's `detail.doors` / `detail.fixtures`.
- **Elsewhere:** the hint names a fixture "Cupboard Door", "Sliding Cupboard
  Door" or "Drawer" and says "Click to open" (Orbit) or "Double-click" /
  "Double-tap"; the right-click menu says "Open Cupboard" or "Open Drawer" and
  never offers "Let It Open as You Approach" for one; the help panel shows a
  "Cupboards and Drawers" row when the model has one.

**V1.11.1 - 30-Nov-2026 (TrueVision3D v2.190.8)**
- **A glazed leaf is still the door.** The door raycaster also tests render layer 1, where
  MaterialSwap puts AO-excluded meshes (glass, water): `intersectObjects` skips a layer the raycaster
  does not test, so a leaf moved there could not be pointed at. The occlusion test calls each
  mesh's own raycast and meets layer 1 anyway.

**V1.11.0 - 30-Nov-2026 (TrueVision3D v2.190.6)**
- **Presses told apart from navigation.** Orbit, mouse or pen: one click opens or
  shuts a door at once, as before; the second click of a double-click is
  swallowed, so a double-click is one swing. Walk and Fly, mouse or pen: a
  DOUBLE-CLICK opens or shuts a door; a single click belongs to the look drag.
  Touch, every mode: a TAP lights the door up and says what to do; a DOUBLE-TAP
  acts. A press that travels (ClickThresholdPx for a mouse, TouchSlopPx for a
  finger), is held past PressMaxMs (taps, and clicks in Walk and Fly), or meets a
  second finger is navigation. No listener stops an event or captures a pointer.
- **Kept as set.** A door opened or shut in Walk or Fly is MANUAL
  (`doorRecord.isManual`): the proximity trigger skips it, every other door keeps
  opening as you approach. `Na__DoorAnim__SetManual` / `IsManual`; the right-click
  menu's "Let It Open as You Approach" hands it back. A new scan (a design phase
  switch) starts every door automatic again.
- **The door a person can see.** `Na__DoorAnim__PickDoorAt` (through
  `Na__DoorInteraction__Picking__.js`): the door meshes first, then "anything
  solid nearer?" against the visible model, so a click on a wall no longer swings
  the door behind it; glass, a storey switched off and a section's cut never hide
  one. Linework is no longer raycast. Costs on TV05 (775k triangles): 2.3 ms on a
  visible door, 0.36 ms on a hidden one, 0.006 ms off every door.
- **Doors swing in Orbit.** The frame that wakes an idle view carried the idle gap
  as its delta, so a 600 ms swing ended in one frame. Each animation's first step
  is capped at one frame (`FIRST_STEP_MAX_MS`); Walk and Fly are unchanged.
- **For the hint module** (`Na__DoorInteraction__Hints__.js`): `OnInteraction`
  (taps, toggles, manual changes, a new registry), `OnFrame` (each 3D frame after
  the doors move), `IsClickHeld`, `ToggleHit`; `ToggleDoor` / `TogglePanel` take an
  optional source (`'proximity'`, `'menu'`, `'click'`, `'double-click'`,
  `'double-tap'`). The registry announces itself: `'na-door-registry-changed'` on
  window and `<html data-na-door-count>` (the help panel's Interactive Features).

**V1.9.0 — 14-Sep-2026**
- Layout Editor plan viewports draw every door OPEN, with swing arcs, whatever
  the 3D view shows, bar the doors a viewport closes. They pose the doors
  through this module, so a plan opens a door exactly as a click in the 3D
  view does, mirrored and interior-inverted doors included.
- New exports: `Na__DoorAnim__DescribeDoors` (records for any groups, never
  registered), `Na__DoorAnim__ComputePanelLocalPose` (a panel's local pose at a
  progress, touching nothing), `Na__DoorAnim__ApplyPanelTransform`,
  `Na__DoorAnim__GetLiveProgress` and the `MOD_TYPE_*` constants.
- `ScanForDoors` now scans through `ScanGroupsInto`; its behaviour, warnings
  and log lines are unchanged.

**V1.7.0 — 10-Jul-2026**
- ADR names containing a configured independent token (default
  `ExteriorDoubleDoor`) now own animation state per MOD panel. Clicking either
  leaf resolves the nearest MOD ancestor and animates only that leaf.
- Walk/Fly proximity measures each independent leaf from its paired ROT world
  position. Unfixed two-leaf pairs open/close together; orbit clicks remain
  independent. Assemblies with a FIXED leaf retain nearest-leaf sensor behavior.
- `InteriorDoor`, `BifoldDoor`, `SlidingDoor`, and unknown legacy ADR names
  remain lockstep. Two `ROT_ONLY` panels do not imply independence.
- Added `IndependentPanelsEnabled` as an emergency lockstep kill-switch and
  `IndependentPanelAdrNameTokens` as the explicit classification allow-list.

**V1.3.0 — 17-May-2026**
- Bifold doors animate ~3× slower than single/sliding doors via the new
  `BifoldDurationMultiplier` config (default `3.0`). Applied per-door at scan
  time by detecting any `ROT_MVE` panel - sliding and single doors are
  untouched.
- The SketchUp ExtFold layout modules (`Layout__EqualEqual`,
  `Layout__AllOneWay`, `Layout__MasterSlaves`) emit an accordion phasing
  contract: slaves rotate ~ ±90° (matching the master's outward swing sign)
  with an alternating termination tilt, and translate by
  `k * (panel_width - panel_thickness - gap)` toward the cascade jamb. This
  gives the open state a true zig-zag concertina silhouette rather than the
  previous flat-deck-of-cards stack.
- Right-jamb masters now also swing **outward** correctly (positive sign in
  TrueVision's anticlockwise convention) - prior to V1.7.2 the right side
  could swing inward into the room.

**SketchUp ExtFold V1.7.4 — 17-May-2026** (TrueVision wire contract unchanged)
- Termination tilt raised from ±2° → ±5° so adjacent panels sit ~10° apart in
  the open state, making the alternating zigzag clearly readable across the
  room (the prior ±2° was too subtle and the user reported the rotation read
  as "all the same way around").
- Adaptive panel gap: `gap = max(50, 2*panel_w*sin(angle) + 30)` so adjacent
  panels never physically overlap regardless of panel width. For a typical
  800mm panel at ±5° this yields a ~170mm gap (220mm hinge spacing), giving
  a clean accordion stack.

**SketchUp ExtFold V1.7.6 — 18-May-2026** (TrueVision wire contract unchanged)
- Replaced V1.7.4's uniform hinge spacing with **pair-aware alternating
  spacing** so the open state reads as a series of true V pairs:
  - **Within a V pair** (odd slave_pos paired with previous panel): the gap
    is the adaptive `max(50, 2*panel_w*sin(angle) + safety)`.
  - **Between adjacent V pairs** (even slave_pos starting a new pair): the
    gap is a fixed `NA_ACCORDION_GAP_BETWEEN_PAIRS_MM = 10mm`, giving the
    real-bifold knuckle-hinge gap at the head-track level.

**SketchUp ExtFold V1.7.7 — 18-May-2026** (TrueVision wire contract unchanged)
- Reduced `NA_ACCORDION_GAP_SAFETY_MM` from 30 → 10mm so the outer V vertex
  gap at the far edges of each V pair matches the inner Λ gap at the
  head-track. Every knuckle in the bifold now reads at a uniform 10mm,
  matching a real-bifold concertina where every knuckle is the same width.
- For a typical 800mm panel at ±5° tilt the within-pair gap drops from 170
  → 150mm (hinge spacing 200mm) and the outer V vertex air gap drops from
  30 → 10mm.
- The TrueVision wire contract (`ROT__<deg>-Deg__MVE__X<signed>-mm`) is
  unchanged - only the numeric MVE values shifted. For a 4-panel × 800mm
  left cascade, slaves now emit MVE values of **-600 / -1340 / -1940mm**
  (vs V1.7.6's -581 / -1321 / -1901mm).

---

## Quick Start

**1. Model Setup in SketchUp:**
- Name door assemblies with `ADR` prefix (e.g., `ADR002__InternalDoor__GroundFloor__PorchToLounge`)
- Inside each ADR you can mix any of the following MOD types as flat siblings:
  - `MOD001__ROT__90-Deg__DoorPanel` or `MOD001__ROT__-90-Deg__DoorPanel`     — hinged panel (interior, exterior double, or bifold master)
  - `MOD003__ROT__-95-Deg__MVE__X-600-mm__BifoldPanel`                        — bifold slave: rotates ~ ±90° (alternating ±5° tilt) AND slides toward the cascade jamb (V1.7.7 uniform 10mm knuckles)
  - `MOD002__MVE__X+1200-mm__SlidingPanel`                                     — sliding moving leaf (translation only)
  - `MOD003__FIXED__SlidingPanel`                                              — sliding fixed leaf (never animated)
- Add one `ROT###__RotationPoint__<system>` marker per ROT/ROT_MVE panel (paired by sibling index).
- Use a positive degree value (e.g. `90-Deg`) to open anticlockwise, or a negative value (e.g. `-90-Deg`) to open clockwise when viewed from above
- Place all doors on tag `25__ProposedBuilding__Doors` (or `15__ExistingBuilding__Doors`).

**2. Export from SketchUp:**
- Extensions → TrueVision GLB Builder → Export GLBs
- Generates: `*__ProposedDoors__MeshModel__.glb` and `*__ProposedDoors__LineworkModel__.glb`

**3. TrueVision3D loads automatically:**
- Models detected by multi-model loader
- Door animation initializes if config enabled
- Click any door to open/close

---

## Integration (Main Application)

### Module Location
**File:** [`25__System__3dObject__InteractionSystem/3dObjectIInteraction__Animation__ClickToOpenDoors__.js`](./3dObjectIInteraction__Animation__ClickToOpenDoors__.js)

### Configuration
**File:** [`02__Src__AppModules/02__AppData/Na__AppConfig__Main.json`](../02__AppData/Na__AppConfig__Main.json)

```json
{
    "3dObject__InteractionsSystem": {
        "3dObject__Interaction__DoorAnimation": {
            "3dObject__Interaction__DoorAnimation__Description"               : "Interactive door animation settings for click-to-open doors. Single, bifold, and sliding doors are all supported via the unified ADR/MOD/ROT/MVE/FIXED naming contract emitted by the SketchUp Element Assembly Studio Pro plugin and exported through GLB Builder v1.5.0+. Animation progress drives every panel of a multi-panel ADR in lockstep.",
            "3dObject__Interaction__DoorAnimation__Enabled"                   : true,
            "3dObject__Interaction__DoorAnimation__AnimationDurationMs"       : 600,
            "3dObject__Interaction__DoorAnimation__BifoldDurationMultiplier"  : 3.0,
            "3dObject__Interaction__DoorAnimation__DefaultRotationDeg"        : 90,
            "3dObject__Interaction__DoorAnimation__ClickThresholdPx"          : 4,
            "3dObject__Interaction__DoorAnimation__MultiPanelEnabled"         : true,
            "3dObject__Interaction__DoorAnimation__IndependentPanelsEnabled" : true,
            "3dObject__Interaction__DoorAnimation__IndependentPanelAdrNameTokens": [
                "ExteriorDoubleDoor"
            ],
            "3dObject__Interaction__DoorAnimation__CategoryNameTokens"        : [
                "ProposedDoors",
                "ExistingDoors"
            ]
        }
    }
}
```

Since V1.11.0 the same block also carries (defaults shown):

```json
"3dObject__Interaction__DoorAnimation__DoublePressMs"  : 450,
"3dObject__Interaction__DoorAnimation__DoublePressMaxPx": 12,
"3dObject__Interaction__DoorAnimation__DoubleTapMaxPx" : 40,
"3dObject__Interaction__DoorAnimation__TouchSlopPx"    : 8,
"3dObject__Interaction__DoorAnimation__PressMaxMs"     : 600,
"3dObject__Interaction__DoorHints__Enabled"            : true,
"3dObject__Interaction__DoorHints__HoverDelayMs"       : 450,
"3dObject__Interaction__DoorHints__HoverWarmMs"        : 120,
"3dObject__Interaction__DoorHints__TapHoldMs"          : 2800,
"3dObject__Interaction__DoorHints__RestAfterMotionMs"  : 260,
"3dObject__Interaction__DoorHints__PromptHoldMs"       : 5000,
"3dObject__Interaction__DoorHints__PromptMaxShows"     : 3
```

`DoublePressMs` and the two reach values decide a double-click and a double-tap.
`TouchSlopPx` matches the Walk and Fly touch dead zone (8 px), so a tap never
walked. The DoorHints keys time the hover tip (it waits `HoverDelayMs` on a door,
`HoverWarmMs` moving straight from one to the next), the tapped door's tip
(`TapHoldMs`), the re-check after the view moves (`RestAfterMotionMs`) and the
first prompt (shown on at most `PromptMaxShows` visits per device, never again
once a person has set a door in Walk or Fly). `DoorHints__Enabled` false takes
every hint away and leaves the presses as they are.

Since V1.12.0 the block also carries the fixture keys (defaults shown):

```json
"3dObject__Interaction__DoorAnimation__FixturesEnabled"          : true,
"3dObject__Interaction__DoorAnimation__FixtureDurationMs"        : 500,
"3dObject__Interaction__DoorAnimation__FixtureAdrNameTokens"     : ["CabinetFixture"],
"3dObject__Interaction__DoorAnimation__FixtureCategoryNameTokens": ["ProposedFixtures", "ExistingFixtures"]
```

`FixturesEnabled` false leaves every fixture shut and static (not registered).
`FixtureAdrNameTokens` marks a fixture by its ADR name wherever it was exported;
`FixtureCategoryNameTokens` makes every ADR in those categories a fixture. The
door categories (`CategoryNameTokens`) stay as they are: a fixture never joins
the proximity trigger or a plan viewport's open doors.

`MultiPanelEnabled` is a kill-switch. When set to `false`, the scanner ignores every MOD type except the legacy `ROT_ONLY` pattern, reverting bifold and sliding doors to a static (non-animated) state. Useful for emergency rollback if a multi-panel cascade misbehaves on a specific deployment; in normal operation, leave it `true`.

`IndependentPanelsEnabled` is the independent-leaf kill-switch. Set it to
`false` to return every ADR, including Exterior Double Doors, to the established
whole-door lockstep path without changing the exported GLB.

`IndependentPanelAdrNameTokens` is an explicit allow-list matched against the
ADR node name. The default `["ExteriorDoubleDoor"]` is intentionally narrow:
independence is never inferred from panel count or from two `ROT_ONLY` nodes,
because Interior Double Doors share that structure and must stay lockstep.

`BifoldDurationMultiplier` (V1.3.0+) scales the animation duration **only** for bifold doors so the accordion fold reads as a deliberate concertina rather than a snap. Detected at scan time by the presence of any `ROT_MVE` panel - sliding doors (`MVE_ONLY` + `FIXED`) and single hinged doors (`ROT_ONLY`) are unaffected. Default `3.0` (i.e. `600ms * 3 = 1800ms`).

### Main App Integration
**File:** [`index.html`](../index.html)

```javascript
// Import
import {
    Na__DoorAnimation__Initialize,
    Na__DoorAnimation__Update
} from '././3dObjectIInteraction__Animation__ClickToOpenDoors__.js';

// After models load (find door groups)
let doorMeshGroup = null;
let doorLineworkGroup = null;

Na__LoadedModelGroups.forEach((group, categoryKey) => {
    if (categoryKey.includes('ProposedDoors') && categoryKey.includes('MeshModel')) {
        doorMeshGroup = group;
    }
    if (categoryKey.includes('ProposedDoors') && categoryKey.includes('LineworkModel')) {
        doorLineworkGroup = group;
    }
});

// Initialize (if enabled and models exist)
if (Na__Config__DoorAnimation.DoorAnimation__Enabled !== false) {
    if (doorMeshGroup || doorLineworkGroup) {
        Na__DoorAnimation__Initialize(
            Na__Scene__Main,
            Na__Camera__Main,
            Na__Renderer__Main.domElement,
            doorMeshGroup,
            doorLineworkGroup,
            Na__Config__DoorAnimation
        );
    }
}

// Render loop (with delta time)
let Na__RenderLoop__PrevTimestamp = performance.now();
function Na__RenderLoop__Animate() {
    requestAnimationFrame(Na__RenderLoop__Animate);
    
    const now = performance.now();
    const deltaMs = now - Na__RenderLoop__PrevTimestamp;
    Na__RenderLoop__PrevTimestamp = now;
    
    Na__Navmode__UpdateNavigation();
    Na__DoorAnimation__Update(deltaMs);  // Update door animations
    
    if (Na__RenderComposer__Main && Na__RenderPipeline__State) {
        Na__RenderPipeline__State.renderProfileNormals();
        Na__RenderComposer__Main.render();
    }
}
```

---

## Naming Conventions

### ADR (Door Assembly)
- **Format:** `ADR###__[Description]`
- **Example:** `ADR002__InteriorDoor`, `ADR007__BifoldDoor`, `ADR009__SlidingDoor`,
  `ADR010__ExteriorDoubleDoor__`
- **Purpose:** Top-level container for the door assembly. Every MOD/ROT/MVE marker
  lives as a flat sibling under the ADR component definition.
- **3-Digit Code:** Globally unique identifier (001-099); allocator scans every
  door-system attribute dictionary so interior, bifold, and sliding doors share
  one id pool and never collide.

### MOD (Modifier Object - Animated Panel)

The MOD name encodes everything the engine needs to animate the panel. Four
patterns exist; the parser classifies on the substrings present in the name in
priority order (`__ROT__` + `__MVE__` is checked before plain `__ROT__`).

| Pattern                                                                   | Type      | Used by                              |
|---------------------------------------------------------------------------|-----------|--------------------------------------|
| `MOD###__ROT__<deg>-Deg__<tag>`                                           | ROT_ONLY  | Interior/exterior-double hinged leaf, bifold master |
| `MOD###__ROT__<deg>-Deg__MVE__<axis><signed-mm>-mm__<tag>`                | ROT_MVE   | Bifold slave (rotates + slides)      |
| `MOD###__MVE__<axis><signed-mm>-mm__<tag>`                                | MVE_ONLY  | Sliding moving leaf                  |
| `MOD###__FIXED__<tag>`                                                    | FIXED     | Sliding fixed leaf (no animation)    |

- `<deg>` may be positive or negative (`90-Deg`, `-90-Deg`, `180-Deg`).
  Negative values reverse the swing direction; parsed by `/(-?\d+)-Deg/i`.
- `<axis>` is one of `X`, `Y`, `Z`. Resolves to the **MOD's parent (ADR) local**
  axis vector at runtime, so an `X+1200-mm` slide moves the panel along the door
  head regardless of the building wall's world orientation.
- `<signed-mm>` is the magnitude with explicit sign (e.g. `+1200`, `-600`),
  parsed by `__MVE__([XYZ])([+\-]\d+)-mm/i`. The signed mm value is funneled
  through `Na__Math__ConvertMmToUnits` for engine-unit conversion.
- `<tag>` is a free-form descriptor (`DoorPanel`, `BifoldPanel`, `SlidingPanel`...).

### ROT (Rotation/Hinge Point Marker)
- **Format:** `ROT###__RotationPoint__[System]HingeCentre`
- **Examples:** `ROT001__RotationPoint__DoorHingeCentre` (interior),
  `ROT001..ROT005__RotationPoint__BifoldHingeCentre` (one per bifold rotating panel).
- **Purpose:** Defines the local pivot point for a rotating MOD. The marker's
  group geometry lives on the helper-only `02__DoorHelpers__RotationPivots`
  layer so it is excluded from the rendered GLB but the empty named group
  survives so its position vector remains addressable as the pivot.
- **Pairing rule:** Within an ADR, the Nth ROT### sibling pairs with the Nth
  rotating MOD sibling. Sliding doors include a placeholder ROT001 so the
  Walk-Mode proximity module always has a world-position anchor.

### MVE (Movement Track Marker - Informational)
- **Format:** `MVE###__MovementPoint__[System]PanelTrack`
- **Examples:** `MVE001__MovementPoint__BifoldPanelTrack`,
  `MVE001..MVE002__MovementPoint__SlidingPanelTrack`.
- **Purpose:** Visual aid in SketchUp + GLB scene graph; the canonical animation
  axis + magnitude is parsed from the MOD name itself, so the MVE marker is
  not actually read by the runtime animation.

### Cabinet Fixtures (Element Assembly Studio Pro 2.7.20)
A cabinet whose "Openable in TrueVision" toggle is on builds one ADR per moving
front, inside `Na__Cabinet__Fronts`:

| Node | Name |
|---|---|
| Assembly | `ADR__CabinetFixture__<cabinet id>__<front>` (no 3-digit code: the cabinet id makes it unique in the model) |
| Hinged door | `MOD001__ROT__<signed deg>-Deg__CabinetDoor`, with `ROT001__RotationPoint__CabinetDoorHingeCentre` at the hinge (left hinge negative, right hinge positive, so both swing out) |
| Drawer | `MOD001__MVE__Z+<mm>-mm__CabinetDrawer` (ADR local +Z is the cabinet's front), with `MVE001__MovementPoint__CabinetDrawerTrack` |

The handle and the drawer box are built inside the MOD, so they move with it.
Fixed fronts (fillers) stay where they were. Copies of the cabinet in a run
share the ADR names in SketchUp; three.js's GLTFLoader suffixes repeats within
one file (`_1`, `_2`, which every parser here tolerates), and the registry keys
apart any that still match across files (see V1.12.0).

---

## SketchUp Model Setup

### Single Hinged (interior) door

```
SketchUp Model
├─ 25__ProposedBuilding__Doors (tag: 25__)
│  └─ ADR002__InternalDoor__GroundFloor__PorchToLounge ← Door assembly
│     ├─ MOD001__ROT__90-Deg__DoorPanel ← Rotating panel
│     │  ├─ [Door panel geometry]
│     │  ├─ [Door handle 1]
│     │  └─ [Door handle 2]
│     ├─ OuterShell ← Fixed frame (not animated)
│     │  └─ [Frame geometry]
│     └─ ROT001__RotationPoint__DoorHingeCentre ← Hinge pivot
```

### Exterior Double Door (independent leaves)

```
SketchUp Model
├─ 25__ProposedBuilding__Doors
│  └─ ADR010__ExteriorDoubleDoor__
│     ├─ MOD001__ROT__-90-Deg__ExteriorDoubleDoorPanel
│     ├─ ROT001__RotationPoint__ExteriorDoubleDoorHingeCentre
│     ├─ MOD002__ROT__90-Deg__ExteriorDoubleDoorPanel
│     └─ ROT002__RotationPoint__ExteriorDoubleDoorHingeCentre
```

The ADR token selects independent coupling. MOD001 and MOD002 retain separate
state/progress and pair with ROT001 and ROT002 by rotating-sibling index.
Do not add `MVE` tokens to exterior-double leaves.

### Bifold door (3-panel cascade, MasterSlaves layout)

The SketchUp ExtFold layout modules emit an "accordion phasing" contract:
every panel rotates to roughly **perpendicular** to the wall (with an
alternating termination tilt of ±5° as of V1.7.4) and the slaves translate
toward the cascade jamb so they stack as a series of V pairs. As of V1.7.6
the per-slave hinge spacing **alternates** between an adaptive within-pair
gap (`max(50, 2*panel_w*sin(angle)+30)` mm, ~170mm at 800mm panels and
±5° tilt) and a fixed between-pairs gap (10mm), producing real-bifold V
pairs with knuckle-style separation rather than a uniform deck-of-cards
collapse. Slaves use ~±90° (matching the master's outward sign), NOT 180°.

```
SketchUp Model
├─ 25__ProposedBuilding__Doors
│  └─ ADR007__BifoldDoor                                              ← Door assembly
│     ├─ MOD001__ROT__-85-Deg__BifoldPanel                            ← Master (left-jamb, hinged only, swings outward, +5° tilt)
│     ├─ MOD002__ROT__-95-Deg__MVE__X-600-mm__BifoldPanel             ← Slave 1 (paired with master in V pair 1; -5° tilt, slides toward LEFT jamb)
│     ├─ MOD003__ROT__-85-Deg__MVE__X-1340-mm__BifoldPanel            ← Slave 2 (starts V pair 2 with 10mm gap from Slave 1; +5° tilt)
│     ├─ ROT001__RotationPoint__BifoldHingeCentre                     ← Pairs with MOD001
│     ├─ ROT002__RotationPoint__BifoldHingeCentre                     ← Pairs with MOD002
│     ├─ ROT003__RotationPoint__BifoldHingeCentre                     ← Pairs with MOD003
│     ├─ MVE001__MovementPoint__BifoldPanelTrack                      ← Informational only
│     └─ MVE002__MovementPoint__BifoldPanelTrack                      ← Informational only
```

**Sign conventions (V1.7.7 contract):**

- Left-jamb master / left-cascade slave: `rot_degrees ≈ -90` (-85 or -95)
- Right-jamb master / right-cascade slave: `rot_degrees ≈ +90` (+85 or +95)
- Slaves alternate the ±5° tilt by their position from the cascade master,
  giving the open state a zig-zag concertina silhouette with ~10° between
  adjacent panels (clearly readable across the room)
- Slave `mve_distance_mm` for the k-th slave from the cascade master is
  `(k * panel_width) - cumulative_hinge_offset` with a NEGATIVE sign for left
  cascades and a POSITIVE sign for right cascades. As of V1.7.6 the cumulative
  hinge offset uses **pair-aware alternating gaps**, and as of V1.7.7 the
  within-pair safety drops from 30 → 10mm so every knuckle (inner Λ and outer V)
  is the same 10mm:
    - For odd i in [1..k]: `gap(i) = within_pair_gap = max(50, 2*panel_w*sin(angle)+10)` mm (~150mm at 800mm panels and ±5° tilt).
    - For even i in [1..k]: `gap(i) = NA_ACCORDION_GAP_BETWEEN_PAIRS_MM = 10mm`.
    - `cumulative_hinge_offset = sum_{i=1..k} (panel_thickness + gap(i))`.

  For a 4-panel × 800mm left cascade this gives slave MVE distances of
  **-600 / -1340 / -1940mm** (V1.7.7), vs V1.7.6's -581 / -1321 / -1901mm
  and V1.7.4's uniform -580 / -1160 / -1740mm.

### Sliding door (one moving + one fixed leaf)

```
SketchUp Model
├─ 25__ProposedBuilding__Doors
│  └─ ADR009__SlidingDoor                                         ← Door assembly
│     ├─ MOD001__MVE__X+1200-mm__SlidingPanel                     ← Moving leaf
│     ├─ MOD002__FIXED__SlidingPanel                              ← Fixed leaf
│     ├─ ROT001__RotationPoint__SlidingDoorPlaceholder            ← Walk-Mode anchor (no rotation)
│     └─ MVE001__MovementPoint__SlidingPanelTrack                 ← Informational only
```

**Entity Naming in SketchUp:**
1. Select group/component in Outliner
2. Right-click → Entity Info
3. Set **Instance Name** field to ADR/MOD/ROT format

---

## GLB Export Process

### Door Handler Module
**File:** `Na__TrueVision__GlbBuilder__SpecialObject__DoorObjectHandling__.rb`  
**Location:** SketchUp Plugins folder

**Detection:**
- Inline detection during scene graph traversal
- ADR-prefixed entities diverted from virtual flattening
- Hierarchy preserved: ADR > MOD/ROT/OuterShell node structure

**Transform Conjugation:**
```ruby
# Converts SketchUp Z-up to glTF Y-up for local coordinate spaces
M_gltf = Z_UP_TO_Y_UP * M_sketchup * inv(Z_UP_TO_Y_UP)
# Enables (0, 1, 0) Y-axis rotation in Three.js
```

**Output:**
- Mesh GLB: ADR nodes with TRIANGLES primitives
- Linework GLB: ADR nodes with LINES primitives
- Both have identical hierarchy with matching node names

---

## Animation System

### Press Detection (V1.11.0)
- Tracks how far each press travels (its furthest point, not just where it ends)
  to tell a press from a look, an orbit or a walk: 4 px for a mouse
  (`ClickThresholdPx`), 8 px for a finger (`TouchSlopPx`)
- Orbit with a mouse: one click acts; Walk and Fly with a mouse: a double-click
  acts; a finger in any mode: a tap shows (the hint module), a double-tap acts
- Picks the door a person can see (`Na__DoorAnim__PickDoorAt`): every mesh of
  the mesh model under each ADR, frames included and FIXED leaves included, then
  an any-hit test against the visible model for something solid in front
- Walks up scene graph to find ADR and nearest MOD ancestors
- Lockstep ADRs toggle the whole door; independent ADRs toggle only the
  resolved panel descriptor; in Walk and Fly the door then becomes manual

### Animation
- Smooth ease-in-out cubic interpolation driven by a unified `[0..1]` progress
  value, so a multi-panel bifold cascade with mixed ROT-only + ROT+MVE panels
  always finishes its travel at exactly the same instant
- Per-panel transformation is applied via `Na__DoorAnim__ApplyPanelTransform`:
    1. Restore the MOD's initial transform (position + quaternion)
    2. For ROT_* panels, rotate by `progress * targetAngleRad` around the
       per-panel hinge pivot (Y-axis local rotation, post-multiplied)
    3. For MVE_* panels, translate along the resolved local axis by
       `progress * mveDistanceUnits`
- Mid-animation reversal scales duration proportional to the remaining progress
- Animates both mesh and linework MOD objects simultaneously
- Independent Exterior Double Door leaves run the same transform/easing path
  with separate `state`, `currentProgress`, start/end progress, and timing fields

### Effective Animation Duration (V1.3.0+)
Bifold doors animate slower than single hinged or sliding doors so the
accordion fold reads as deliberate, mechanical motion rather than a snap.

- Detection: any door with at least one `ROT_MVE` panel is classified as a
  bifold during `Na__DoorAnimation__ScanForDoors`. Single (`ROT_ONLY`) and
  sliding (`MVE_ONLY` + `FIXED`) doors keep the base duration.
- Per-door `effectiveDurationMs` is cached on the `doorRecord` at scan time:
  `bifold ? AnimationDurationMs * BifoldDurationMultiplier : AnimationDurationMs`
- `Na__DoorAnim__ToggleDoor` reads `doorRecord.effectiveDurationMs` for both
  the open and close phases, and the completion handler resets
  `doorRecord.animDurationMs` back to the same effective duration so partial
  reversals scale against the door's own native speed.

### States
- `CLOSED` → `OPENING` → `OPEN` → `CLOSING` → `CLOSED`
- Supports clicking during animation to reverse direction
- Duration scales proportionally for partial reversals
- Lockstep Walk/Fly proximity calls `Na__DoorAnim__ToggleDoor`.
- Independent Walk/Fly proximity applies one shared near-state to both panels
  of an unfixed two-leaf pair. Assemblies containing FIXED panels retain the
  nearest eligible ROT-linked leaf path. ADR-level legacy state fields remain
  aliases of the primary panel for older consumers.

---

## Coordinate System

**SketchUp:** Z-up, inches  
**glTF:** Y-up, meters  
**Three.js:** Y-up, meters

**Rotation Axis:**
- Y-axis `(0, 1, 0)` for vertical rotation
- Enabled by transform conjugation in GLB export
- Standard glTF/Three.js convention

---

## Dual Model Animation

TrueVision3D uses separate mesh and linework GLB files:
- **Mesh:** Solid geometry (TRIANGLES primitives)
- **Linework:** Edge geometry (LINES primitives)

Both animate together:
- Door registry links mesh and linework versions
- Single animation state drives both transforms
- Perfect visual synchronization

---

## API Reference

### `Na__DoorAnimation__Initialize(scene, camera, rendererDomElement, modelGroupMesh, modelGroupLinework, config)`

Initializes the door animation system.

**Parameters:**
- `scene` (THREE.Scene) - Three.js scene
- `camera` (THREE.Camera) - Three.js camera
- `rendererDomElement` (HTMLElement) - Canvas for pointer events
- `modelGroupMesh` (THREE.Group | null) - Mesh model group
- `modelGroupLinework` (THREE.Group | null) - Linework model group
- `config` (Object) - Animation configuration

**Config Properties:**
- `3dObject__Interaction__DoorAnimation__AnimationDurationMs` (number) - Base animation duration in ms (single hinged + sliding)
- `3dObject__Interaction__DoorAnimation__BifoldDurationMultiplier` (number, default 3.0) - Multiplier applied to base duration for any door with a `ROT_MVE` panel (V1.3.0+)
- `3dObject__Interaction__DoorAnimation__DefaultRotationDeg` (number) - Fallback rotation angle
- `3dObject__Interaction__DoorAnimation__ClickThresholdPx` (number) - Click detection threshold
- `3dObject__Interaction__DoorAnimation__MultiPanelEnabled` (boolean) - Kill-switch for ROT_MVE/MVE_ONLY/FIXED panel parsing
- `3dObject__Interaction__DoorAnimation__IndependentPanelsEnabled` (boolean) - Kill-switch returning all ADRs to lockstep
- `3dObject__Interaction__DoorAnimation__IndependentPanelAdrNameTokens` (string[]) - Explicit ADR tokens allowed to animate per panel

---

### `Na__DoorAnimation__Update(deltaMs)`

Updates all door animations. Call every frame in render loop.

**Parameters:**
- `deltaMs` (number) - Time elapsed since last frame in milliseconds

---

### `Na__DoorAnimation__ScanForDoors()`

Re-scans scene graph for door assemblies. Useful for dynamically loaded models.

### `Na__DoorAnim__TogglePanel(doorRecord, panel)`

Toggles one panel only when `doorRecord.isIndependentPanels === true`. Returns
`true` when an eligible panel animation was started/reversed, otherwise `false`.
External whole-door callers should continue using `Na__DoorAnim__ToggleDoor`.

---

### `Na__DoorAnim__DescribeDoors(meshGroups, lineworkGroups)` (V1.9.0)

Returns door records for any mesh and linework groups without registering them
or adding listeners. A door the registry holds comes back as the registry's own
record; any other is built once, at rest, and cached by its ADR object. Used by
`50__System__ProjectedLinework/Na__ProjectedLinework__DoorPose__.js`.

### `Na__DoorAnim__ComputePanelLocalPose(panel, progress, outPosition, outQuaternion)` (V1.9.0)

Writes a panel's local position and quaternion at `progress` (0 shut, 1 open)
into the vectors given, touching nothing. `Na__DoorAnim__ApplyPanelTransform`
writes the same pose onto a MOD object.

### `Na__DoorAnim__GetLiveProgress(doorRecord, panel)` (V1.9.0)

The progress the 3D view holds a panel at: the panel's own for independent
leaves, the door's otherwise, and 0 for a record built outside the registry.

---

## Troubleshooting

### Door doesn't animate when clicked

**1. Verify hierarchy in GLB:**
- Node graph should show `ADR > MOD/ROT` structure
- If flattened: re-export with updated GLB Builder plugin (v1.5.0+)

**2. Check console during export:**
```
[DoorHandler] Detected door assembly: ADR002__...
[DoorHandler] Building door assembly: ADR002__...
```

**3. Check console during Three.js load:**
```
[DoorAnimation] Registered door (mesh): "ADR002__..." (90 deg)
[DoorAnimation] Linked linework for door: "ADR002__..."
[DoorAnimation] Scan complete. 1 door(s) found.
```

**4. Verify model groups passed to initializer:**
- Must pass both mesh and linework groups separately
- Groups must contain the loaded GLB scenes

### Only mesh animates (linework doesn't move)

**Check linework linking:**
- Console should show: `Linked linework for door: "ADR002__..."`
- If missing: linework GLB not loaded or ADR names don't match

**Verify model group names:**
- Both GLB scenes must have names ending in `__MeshModel__` and `__LineworkModel__`
- Model loader sets these automatically from GLB filenames

---

## Related Files

**SketchUp Plugin (Ruby):**
- `Na__TrueVision__GlbBuilder__SpecialObject__DoorObjectHandling__.rb` - Door export handler
- `Na__TrueVision__GlbBuilder__EngineCore__GeometryHandling__.rb` - Mesh traversal with door detection
- `Na__TrueVision__GlbBuilder__EngineCore__LineworkModelHandling__.rb` - Linework traversal with door detection
- `Na__TrueVision__GlbBuilder__Main__.rb` - TAG_RANGES configuration

**TrueVision3D Application (JavaScript):**
- `25__System__3dObject__InteractionSystem/3dObjectIInteraction__Animation__ClickToOpenDoors__.js` - Door animation module
- `02__Src__AppModules/02__AppData/Na__AppConfig__Main.json` - Configuration
- `index.html` - Main application bootstrap

**Test Environment:**
- `80__Testing__PrototypeEnvironment/` - Imports from main app for testing new features
- Place matching mesh/linework GLBs containing an `ExteriorDoubleDoor` ADR in
  `TestEnv__GlbFiles`, then verify left click, right click, rapid reversal,
  coupled-pair Walk/Fly proximity, and kill-switch fallback.

---

## Performance

- **Raycasting:** O(n) where n = door panel meshes (typically 1-10 per door)
- **Animation:** O(m) where m = actively animating doors
- **Memory:** ~200 bytes per door record (~20 KB for 100 doors)

---

## Future Enhancements

- Audio cues (hinge creak, latch click)
- Collision detection (prevent camera passing through closed doors)
- Door state persistence across sessions
- Per-panel handle hover highlights

---

## Version History

**Version 1.12.0** (01-Dec-2026)
- Cabinet fixtures (cupboard doors, sliding cupboard doors, drawers) open on a
  press only; copies of one definition each register; `ListInteractive`.

**Version 1.7.0** (10-Jul-2026)
- Explicit token-based independent Exterior Double Door coupling.
- Per-panel click state, progress, timing, easing, and mid-animation reversal.
- Nearest-MOD hit resolution shared by mesh and linework branches.
- Coupled-pair Walk/Fly proximity for unfixed two-leaf Exterior Double Doors;
  nearest-eligible-leaf behavior when a FIXED panel exists.
- ADR-level compatibility aliases retained; active-render checks inspect
  independent panel states.

**Version 1.4.0** (17-May-2026)
- Multi-panel door pipeline: bifold (multi-MOD with rotation+translation
  cascades) and sliding (MVE-only moving leaves + FIXED leaves) now animate
  alongside the legacy single ROT-only interior door behaviour.
- Replaced angle-based animation state with a unified `[0..1]` progress so
  mixed ROT/MVE cascades stay synchronised across every panel of an ADR.
- New AppConfig kill-switch `MultiPanelEnabled` (default true) for emergency
  rollback to single-MOD behaviour.
- Walk-Mode proximity now activates correctly for bifold + sliding ADRs (no
  proximity-side change required).

**Version 1.3.0** (28-Feb-2026)
- Added `Na__DoorAnimation__RebindModelGroups` for safe model-group switching;
  door registry refreshes against newly loaded model roots without duplicating
  pointer listeners.

**Version 1.2.0** (06-Mar-2026)
- Negative rotation degree support (`-90-Deg`) to reverse door swing direction
- Regex updated from `/(\d+)-Deg/i` to `/(-?\d+)-Deg/i`
- Validation guard updated to allow negative values (`degrees !== 0`)

**Version 1.1.0** (14-Feb-2026)
- Dual model support (mesh + linework)
- Y-axis rotation with proper Y-up coordinate space
- Hierarchy-preserving GLB export integration
- Synchronized mesh and linework animation

**Version 1.0.0** (14-Feb-2026)
- Initial implementation with single model group support

---

# =============================================================================
# END OF DOCUMENTATION
# =============================================================================

