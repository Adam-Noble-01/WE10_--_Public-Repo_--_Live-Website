# 73__System__LiveCollaboration

Agents working alongside Adam in his open tab, as in IdeaSpace (v2.190.23, 14-Dec-2026). Adam: "in this local
version, when I'm working on it, agents can update stuff in real time alongside me", and "the live version should
always win".

## How It Works

1. **The stream.** On Adam's localhost, authoring on, the door (`Na__LiveCollab__.js`) asks the local server whether
   it has live events (`/api/health` lists `truevision-live-events`). If it has, the feed opens
   `/api/projects/<code>/events` once the drawings have loaded. Anywhere else nothing starts: no stream, no chip.
2. **Announcements.** The local server (8090, or the MCP's sandbox standing in for it) announces every write it makes,
   with the writer's `X-TrueVision-Actor` and `X-TrueVision-Client`. The MCP announces its agents' R2 writes. A tab
   ignores its own announcements by its client id.
3. **Taking a change in** (`Na__LiveCollab__Apply__.js`). A `ProjectChanged` event reads R2 a moment later. The
   drawings block is merged record by record (`Na__LiveCollab__Merge__.js`) with what the tab holds, preferring the
   tab's unsaved edits; what changed is loaded without a reload (`Na__DrawData__Load` with `remote`). A
   `FileChanged` event for the drawing notes takes the notes in (`Na__LeSpec__AdoptLive`). Other keys R2 changed are
   named on a notice with Reload. While Adam drags, saves or types, the change waits.
4. **Saving.** The R2 client's checked save (`Na__CfApi__MergeAndSaveKeys`, CfApi 1.7.0) reads R2 first, keeps R2's
   copy of every key the tab did not change, and merges the drawings through this folder's merge, preferring R2's
   copy: the live version wins. The tab's copy of a record both changed is set aside, and the notice's Put mine back
   saves it over the live version.
5. **The chip** (`Na__LiveCollab__Chip__.js`). One chip per agent at work, left of the Live pill, with what it is
   doing, for two minutes after its last act (an announced save, or a presence note); its dot pulses while the agent
   was heard in the last 30 seconds; three at most, then +N. Notices sit under it.
6. **Agents at work, as they work** (v2.190.28; Adam, 14-Dec-2026: "Ensure when the agents are editing, it shows up
   here, because I can't see when they're editing still"). The local server reads the TrueVision MCP's journal (one
   line per tool call, every MCP on the PC) once a tab has opened a stream, and sends each line that names a project
   as Presence on it (`__Source` `journal`), in plain words: "editing D11 on the sandbox". Drafting on an MCP's
   sandbox reaches neither R2 nor the local server, so this is how it shows. A tab that connects hears the presence
   of the last two minutes first, and shows each agent from the time it was heard. An MCP the Claude desktop app
   starts writes its journal into that app's own store (`%LOCALAPPDATA%\Packages\<app>\LocalCache\Local\`),
   which the local server, started at login outside the app, cannot see at the ordinary path: it reads both.

## Files

| File | Namespace | What |
|---|---|---|
| `Na__LiveCollab__.js` | `Na__LiveCollab` | The door: the start (authors only), the merge registered with the R2 client, saves announced, the feed started |
| `Na__LiveCollab__Feed__.js` | `Na__LiveFeed` | The EventSource: Hello, the boot id, Resync, its own announcements left out, reconnecting |
| `Na__LiveCollab__Apply__.js` | `Na__LiveApply` | Taking R2's changes in: drawings, drawing notes, other keys named; set-aside notices and Put mine back |
| `Na__LiveCollab__Merge__.js` | `Na__LiveMerge` | Pure: three copies (base, mine, theirs) merged record by record by their `__Id`; clashes |
| `Na__LiveCollab__Chip__.js` | `Na__LiveChip` | The bar and the notices |
| `Na__LiveCollab__Styles__.css` | | IdeaSpace's look: orange `#e8590c` chips, 600 11px, radius 10px |

Outside this folder: `03__AppUtils/Na__AppUtils__LiveIdentity__.js` (who this window is), the R2 client
(`80__CloudflareIntegration`), the local mirror (`03__AppUtils/Na__AppUtils__LocalProjectMirror__.js`), and the
server side, `na-apps/ProjectVision__TrueVisionLiveEvents__Api__.py`.

## The Envelope

Every event is one JSON object: `LiveEvent__Envelope__Type` (Hello, Resync, ProjectChanged, FileChanged, Presence),
`__Boot`, `__ProjectCode`, `__Actor` (`human` or `agent:<name>`), `__ClientId`, `__Iso`, `__Seq`, and by type
`__Keys`, `__Drawings`, `__Etag`, `__Source`, `__File`, `__Name`, `__Note`, `__ExpiresMs`, `__Seq__Latest`. The
server keeps the last 500 per project and replays from `Last-Event-ID`; a new boot id or a gap sends Resync. Presence
is never logged: the server keeps each agent's latest for two minutes and sends those to a new stream after Hello.

## Who Gets What

| Who | Stream and chip | Checked save |
|---|---|---|
| Adam, localhost, authoring on, 8090 restarted | Yes | Yes |
| Adam, localhost, 8090 not restarted | No (health lacks the capability) | Yes |
| Adam, localhost, 8090 restarted before v2.190.28 | Yes, but agents show only when they save or call `tv3d_presence` | Yes |
| Anyone on the live web | No | Yes, wherever the app saves |

The Worker's conditional write (R2 handler 1.2.0) has been live since 14-Dec-2026, so the checked save is exact.

## Next Round

Scenes and annotations live (they are named with Reload now).
