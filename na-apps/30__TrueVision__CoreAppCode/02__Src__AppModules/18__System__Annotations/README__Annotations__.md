# 18__System__Annotations

Notes pinned to the model and simple drawn volumes: a General Note or a Structural Note on a leader from a point of the
building, and a box drawn on the model with three clicks, pushed and pulled to size, with red dotted edges and
see-through faces. Built in ValeVision 3D (v2.99.35 to v2.99.37, 11-Dec-2026) and ported to TrueVision 3D (section In
TrueVision).

Adam, 14-Dec-2026, of TrueVision: "port that exact same feature and all of its features from ValeVision 3D to
TrueVision", with the annotations section of the menu "only used by me to add them, never edited by the clients"; the
client side "only allows for toggling on and off".

## In TrueVision

Ported from ValeVision 3D v2.99.37 at TrueVision v2.190.21 (14-Dec-2026). Most of this folder is ValeVision's code as it
was; each file's PORT NOTE says what differs. Around it, in TrueVision:

- **Only the author edits.** `Na__DevGate__IsStaff` is `IsAuthoringEnabled`, and the panel is prepared only when
  `Na__DevGate__CanCreateAssets` (an author on a computer or tablet). Everyone else, an author on a phone included, gets
  Tools & Settings > Annotations with the one Show Annotations tick, and only on a project with something ticked for
  clients. A client's tick changes their own screen and is never saved.
- **Saved into the project data.** `Annotations__SceneData` is a top-level key of `TrueVision__ProjectData__.json`,
  written whole by Save Annotations through `../22__System__SceneAssets/Na__SceneAssets__Api__.js`: R2 first through
  the Worker, then the local copy through the ProjectVision local server, refused (nothing written) if R2 changed since
  the window read it. The key is on the three keep-lists (`Na__DevSavedKeys`; the build's `TRUEVISION_DEV_OWNED_KEYS`;
  the sync's `DEV_OWNED_PROJECT_DATA_KEYS`), so a push from SketchUp keeps it. There is no Remove All, so it is on
  neither reset list.
- **No server strips what clients may not see.** In ValeVision the server sends a client link's copy without the notes
  and volumes not ticked for clients (`na_client_copy`). TrueVision has no server: the page alone keeps them off a
  client's screen (`Na__AnnData__ForViewer`, and the door's own count), but **their words are in the project data every
  viewer downloads.** Never write in an unticked note what a client must not read.
- **No Changes section and no who-added-it lines:** TrueVision has one author and keeps no list of who did what. The
  Only Mine tick appears only with such a list, so it never appears here.
- **Typing never moves the camera.** The orbit keys ignore a focused text box
  (`../10__NavigationAndCameras/Na__DefaultNavmode__MouseControls.js`, as ValeVision's), or a note with W, A, S, D, Q or E
  in it moves the view. Walk mode has no such guard in either app.
- **No help rows.** TrueVision's help lists no tool's own keys, so ValeVision's three Annotations rows were left out.
- **Loads last.** Nothing beyond the door (`Na__Annotations__.js`) loads until the model is whole
  (`na-app-model-complete`), as for plants and people. A changed content stamp is announced as `na-placed-assets-changed`,
  on which an open sheet refills its frames.
- **Scenes shown clean** use TrueVision's own events: the carousel's `na-presentation-mode-scene-activated` (the scene
  chosen, its id already stored) and `na-presentation-mode-scenes-loaded` / `-cleared`. The tick is in each 3D scene's
  Advanced section of the Presentation Scenes editor (`Na__PresentationMode__DevMenu__SceneEditor.js`), with a NO NOTES
  chip on a folded row.
- **Start-up safety.** The door reads the scene data through a namespace import, and the scene editor names the key
  itself, so a page holding an older cached scene data file still starts.
- **Not ported:** ValeVision's `vv3d_` annotation tools and their Node sums (`Na__ValeVisionMcp__Tools__Annotations__.py`,
  `Na__ValeVisionMcp__AnnotationsSums__.mjs`). The truevision3d MCP has no twin yet.

## Note 11's Eleven Questions

| # | Question | Answer |
|---|---|---|
| 1 | Picture or aid? | **A volume is a picture element** in the 3D view (its faces and fat-line edges are in the scene). **A note is an aid:** an HTML card over the canvas, so no export, thumbnail, video or sheet prints it. The tools' previews, size chips and the measurements box are aids |
| 2 | Which render paths? | Volumes: every perspective render of the scene. Hidden for every orthographic camera, so never on a plan, section or elevation. The Layout Editor's snapshot fingerprint carries the annotations stamp, so a sheet's 3D picture redraws when a volume changes |
| 3 | Does it move on its own? | No. Every change calls the render request; note cards follow the camera through the app's render hook |
| 4 | Both engines? | Volumes are on layer 1: drawn by the scene render, out of the normal, depth and profile captures, so they take no black outline |
| 5 | Frames? | Saved: integer mm in three.js axes, Y up. A volume is two corners (min and max); a note is an anchor point and a label point. Converted to metres once, in the layers |
| 6 | Depth or a shader? | No shader of its own. A dash length is in mm on the model, held to so many line widths on screen close to the camera |
| 7 | Settings and data? | `Na__Annotations__AppConfig__.json`: note kinds, style presets, the 5 mm grid, snap reach, dash sizes. Project key `Annotations__SceneData` with `__Notes` and `__Volumes`, on the three keep-lists |
| 8 | Data from SketchUp? | None. Nothing syncs to or from SketchUp |
| 9 | Who may see it? | Everyone sees what is ticked for clients, with Show Annotations in Tools & Settings. The author gets the panel on a computer or tablet. A scene may be shown clean: `PresentationMode__Scene__HideAnnotations`, unticked in the scene's Advanced section, hides every note and volume while that scene is on show, except from the author with the panel open. **The page decides alone** (section In TrueVision) |
| 10 | A drawing feature? | No. Not on drawings in this release |
| 11 | What else hears the click? | The plants' tool host has the clicks (`24__System__Vegetation/20__System__Tools`): one tool at a time, doors and navigation stand down while a tool is armed |

## The Modelling Tools

- **Draw Volume, three clicks:** first corner of the base, opposite corner, then the depth, as the Noble Drawing Tools
  box does. The base plane is the face under the first click (floor, wall or soffit); Tab cycles the plane.
- **The 5 mm world grid:** every pick and every pushed face lands on a whole 5 mm in world coordinates, unless a snap
  takes it.
- **Snap To:** Vertex, Edge and Face, each on or off on its own, kept per browser. A vertex is tried before an edge
  before a face. Control held always reaches for a vertex.
- **Push/Pull:** the P key, only while the Modelling Tools section is open. Hover lights a face, a click takes hold, the
  pointer moves it, a second click leaves it.
- **The measurements box:** at the foot of the view while a tool is in use, always in mm. Type a size and press Enter:
  `600,400` for a base, `1000` for a depth or a push.
- **Sizes on the object:** width, depth and height on its edges while drawing, pushing or selected, and how far a
  pushed face has travelled.
- **Style, per volume:** edge colour, Solid, Dashed or Dotted, edge width, face colour and face opacity; presets in the
  config (Red Dotted is the default).

The three keys are rows of `Na__TrueVision__ToolKeysDictionary` in `../02__AppData/Na__Hotkeys__3dModelTab__.json`:
`TrueVision__ToolKeys__PushPull` (P), `TrueVision__ToolKeys__PlaneCycle` (Tab) and
`TrueVision__ToolKeys__VertexSnapHold` (Control).

## Files

| File | Token | What |
|---|---|---|
| `Na__Annotations__.js` | `Na__Annotations` | The one door in, and the only module on the start-up path |
| `Na__Annotations__AppConfig__.json` | | Defaults, note kinds, style presets, the tools' tunables |
| `02__Core__Data/Na__Annotations__SceneData__.js` | `Na__AnnData` | The project's object: defaults, safe reading, the next uid, saving back |
| `02__Core__Data/Na__Annotations__VolumeMaths__.js` | `Na__AnnBox` | Pure sums: the grid, the base plane, the three clicks, a face under a ray, push and pull |
| `02__Core__Data/Na__Annotations__VcbParse__.js` | `Na__AnnVcb` | Typed sizes to mm |
| `02__Core__Data/Na__Annotations__History__.js` | `Na__AnnHist` | Undo and Redo |
| `03__System__SceneLayer/Na__Annotations__SceneLayer__.js` | `Na__AnnLayer` | Volumes in the scene: faces, fat-line edges, the dash cap |
| `03__System__SceneLayer/Na__Annotations__NoteLayer__.js` | `Na__AnnNotes` | Note cards and leaders over the canvas |
| `03__System__SceneLayer/Na__Annotations__Runtime__.js` | `Na__AnnRun` | Makes both layers and keeps them in line with the project's object |
| `10__Ui__Panels/Na__Annotations__MenuSection__.js` | `Na__AnnMenu` | Tools & Settings > Annotations: Show Annotations, and the author's panel |
| `10__Ui__Panels/Na__Annotations__PanelShell__.js` | `Na__AnnShell` | The panel's frame: Save, Undo, Redo, the unsaved-work question |
| `10__Ui__Panels/Na__Annotations__Panel__.js` | `Na__AnnPanel` | Notes, Modelling Tools, In This Project |
| `10__Ui__Panels/Na__Annotations__Styles__.css` | | Cards, leaders, the measurements box, size chips |
| `20__System__Tools/Na__Annotations__SnapPick__.js` | `Na__AnnSnap` | A pointer to a point: on the grid, or on a model corner, edge or face |
| `20__System__Tools/Na__Annotations__VolumeTool__.js` | `Na__AnnVolTool` | Draw Volume |
| `20__System__Tools/Na__Annotations__PushPullTool__.js` | `Na__AnnPush` | Push/Pull |
| `20__System__Tools/Na__Annotations__PointTools__.js` | `Na__AnnPoint` | Pin a note; pick a volume |
| `20__System__Tools/Na__Annotations__VcbBox__.js` | `Na__AnnVcbBox` | The measurements box |
| `20__System__Tools/Na__Annotations__DimensionLabels__.js` | `Na__AnnDims` | Sizes and travel written on a volume |
| `20__System__Tools/Na__Annotations__BoxPaint__.js` | `Na__AnnPaint` | The tools' preview shapes |

Outside this folder, for this system only: `Index.html` (the menu item, the import and the start-up call),
`01__AppCore/Na__AppFlow__LoadingSequence.js` (the key on `Na__DevSavedKeys`, and the event that tells the door),
`22__System__SceneAssets/Na__SceneAssets__Api__.js` (the `Annotations` key) and `Na__SceneAssets__ChangesPanel__.js`
(the note and volume kinds), `21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js` (the scene
setting) and `Na__PresentationMode__DevMenu__SceneEditor.js` (its tick and chip),
`51__System__LayoutEditor/25__System__RenderStyles/Na__LayoutEditor__SnapshotRenderer__.js` (the stamp), the three tool
keys, the orbit keys' typing guard in `10__NavigationAndCameras/Na__DefaultNavmode__MouseControls.js`, two icons in `01__AppAssets__TrueVision/UiIcons__MenuIcons__ToolsMenu`, the stylesheet on the service worker's
precache list, and the key on the build's and the sync's keep-lists in `05__ProjectVision__CoreAppCode`.

## Rules That Bite

- **No app module outside this folder imports anything but `Na__Annotations__.js`.**
- **A volume is an axis-aligned box in integer mm.** No rotation in this release: a turned wall needs a decision first.
- **Push/Pull looks through the volume it holds** when it searches for a model corner. Without that the held volume is
  always the nearest surface and Control never finds a vertex.
- **An unticked note's words reach every viewer's download.** The page hides it; nothing removes it from the file.
- **The tool keys live in the hotkey JSON only.** `../03__AppUtils/Na__AppUtils__ModelTabKeys__.js` is shared with
  ValeVision and was left alone.
- **On show is three things:** the Show Annotations tick, the scene on show, and whether the author's panel is open. Ask
  `Na__AnnRun__IsOnShow`, never the tick alone.
- **An edge is found from triangles.** The side two triangles of one flat face share is a diagonal and is left out
  (`Na__AnnSnap__RealSides`); a face and its back sharing a side is still a real edge.
- **Volumes always draw in front of the model:** no depth test on faces or edges, drawn last. Never give them one back:
  a line lying in a wall is lost in it.
- **The measurements box is drawn above the scene carousel** (z-index 1005 over its 1004, in both apps since
  14-Dec-2026): the carousel covers the same strip at the foot of the view. Anything new placed there must clear it too.
- **Notes never print, and show through walls.** Both are open questions for Adam, not oversights.
- **A port from ValeVision lines up file for file.** Keep each file's PORT NOTE true, and carry ValeVision's later
  changes across the same way.
