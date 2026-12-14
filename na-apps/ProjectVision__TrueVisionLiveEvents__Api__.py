#!/usr/bin/env python3
# =============================================================================
# NOBLE ARCHITECTURE - TRUEVISION LIVE EVENTS API (FLASK BLUEPRINT)
# =============================================================================
#
# FILE       : ProjectVision__TrueVisionLiveEvents__Api__.py
# MODULE     : TrueVisionLiveEventsApi
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Tell every open TrueVision tab on this PC, as it happens, that a project changed and who changed it
# CREATED    : 14-Dec-2026
#
# DESCRIPTION:
# - WHY. Adam, 14-Dec-2026: "in this local version, when I'm working on it,
#   agents can update stuff in real time alongside me". An agent's change
#   reached R2 and the repository copy, but his open tab read the project
#   once, at load, and never heard of it again. IdeaSpace solved the same
#   thing with one event stream per board; this is TrueVision's, per project.
# - ONE STREAM PER PROJECT. A tab opens GET /api/projects/<code>/events and
#   keeps it open (Server-Sent Events). Every change this server writes, and
#   every change a writer announces, goes to every tab on that project as one
#   event: which top-level keys or which file changed, who changed them
#   (X-TrueVision-Actor: human, or agent:<name>) and from which window
#   (X-TrueVision-Client), so a tab never reacts to its own save.
# - WHAT IS WRITTEN HERE ANNOUNCES ITSELF. The project data route and the
#   sibling file route call live_events_announce_project and
#   live_events_announce_file after a write (the main server does that), so
#   the app's own mirror writes and an MCP's mirror writes need no second
#   call. A save that reaches R2 alone (a Dev menu setting) is announced by
#   its writer through POST .../changed.
# - PRESENCE. POST .../presence { name, note, expiresMs } puts "an agent is
#   working" in front of every tab on the project for a while. It is never
#   logged, but the hub keeps each agent's latest for two minutes
#   (LIVE_EVENTS_AGENT_PRESENCE_MS), and a tab that connects or reloads hears
#   those first, so it shows who is at work straight away.
# - AGENTS AT WORK, FROM THE MCP'S JOURNAL (Adam, 14-Dec-2026: "Ensure when
#   the agents are editing, it shows up here, because I can't see when
#   they're editing still"). Every TrueVision MCP server on this PC writes a
#   line per tool call to its journal. Once a tab has opened a stream, this
#   module reads what the journal gains every LIVE_EVENTS_JOURNAL_POLL_SECONDS
#   and turns each line that names a project into Presence on that project:
#   the agent's name (Agent for an MCP older than v2.190.28, which never says
#   who it is) and what the call did in plain words ("editing D11 on the
#   sandbox"). Drafting on the sandbox, which reaches neither R2 nor this
#   server, shows too. Nothing here acts on a line beyond saying who is at
#   work: writes still announce themselves as before.
# - WHERE THE JOURNALS ARE. An MCP the Claude desktop app starts runs inside
#   that packaged app, and Windows keeps the files such a process makes in
#   %LOCALAPPDATA% in the app's own store instead:
#   %LOCALAPPDATA%\Packages\<app>\LocalCache\Local\TrueVision__McpServer\.
#   This server starts at login, outside the app, so at the ordinary path it
#   sees only a journal an MCP run from a terminal wrote (on Adam's PC an old
#   one that no longer grows). Every journal found in either place is read,
#   each from its own end, and one file seen through both paths (as it is
#   from inside the app) is read once.
# - REPLAY. Each project keeps its last LIVE_EVENTS_LOG_LIMIT events in
#   memory with a sequence number. A tab that reconnects says the last one it
#   had (Last-Event-ID, or ?since=) and the boot it had it from (?boot=):
#   from the same boot it gets what it missed; from another boot (the server
#   restarted) or from before the log, a Resync tells it to read R2 afresh.
#   Nothing is kept on disk: R2 is the truth, this only says when to look.
# - THE SERVER'S OWN THREADS. app.run is threaded, so each open stream holds
#   one thread, woken every LIVE_EVENTS_HEARTBEAT_SECONDS to send a comment
#   line; a closed tab is noticed at the next one and its queue dropped.
#   At most LIVE_EVENTS_SUBSCRIBER_LIMIT streams per project are kept open.
# - LOCALHOST ONLY. The public website runs none of this: on the web the app
#   reads at load and checks R2 before every save (the Worker's etag), which
#   is what keeps a stale tab from writing over a live change there.
#
# ROUTES:
#   GET  /api/projects/<code>/events?since=<seq>&boot=<boot>   text/event-stream
#   POST /api/projects/<code>/presence      { name, note, expiresMs }       -> { status }
#   POST /api/projects/<code>/changed       { keys, file, etag, source }    -> { status, seq }
#
# EVENTS (data is one JSON object, keys in three stages):
#   Hello           unlogged, first on every stream: LiveEvent__Envelope__Boot and __Seq (the latest)
#   ProjectChanged  logged: __Keys (top-level keys), __Drawings ({ savedIso, digest }), __Etag, __Source
#   FileChanged     logged: __File (a sibling file's name)
#   Presence        unlogged: __Name, __Note, __ExpiresMs, __Source (journal: read from the MCP's journal)
#   Resync         unlogged: read R2 afresh, the gap cannot be replayed
#   Every event:    __Seq (logged only), __Type, __Boot, __ProjectCode, __Actor, __ClientId, __Iso
#
# -----
#
# DEVELOPMENT LOG:
# 14-Dec-2026 - Version 1.1.1 (TrueVision3D v2.190.28)
# - Found on Adam's 8090 after its restart: no agent ever showed. The MCPs
#   the Claude app starts write their journal into the app's own store
#   (Packages\<app>\LocalCache\Local), which a server started at login
#   cannot see at the ordinary path; it watched an old journal there that no
#   longer grows. Every journal in the ordinary path and in each packaged
#   app's store is now read, each file once, looked for again every
#   LIVE_EVENTS_JOURNAL_FIND_SECONDS.
#
# 14-Dec-2026 - Version 1.1.0 (TrueVision3D v2.190.28)
# - Agents at work show on the chip while they work, not only when a save
#   lands: the MCP journal is read and each line naming a project becomes
#   Presence on it. The hub keeps each agent's latest presence for two
#   minutes and sends it to a tab that connects. Needs a restart of the
#   local server to take effect.
#
# 14-Dec-2026 - Version 1.0.0
# - Initial implementation (TrueVision3D v2.190.23): one event stream per
#   project, announced writes, presence, replay by sequence and boot, the
#   capability truevision-live-events in /api/health. Registered by
#   ProjectVision__LocalServer__Main__.py; a running server picks it up only
#   when it is restarted.
#
# =============================================================================


# #region ---------------------------------------------------------------------
# REGION | Imports
# -----------------------------------------------------------------------------

import json
import os
import queue
import re
import threading
import time
import uuid

from collections import deque
from datetime import datetime, timezone
from pathlib import Path

from flask import Blueprint, Response, jsonify, request

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Constants
# -----------------------------------------------------------------------------

LIVE_EVENTS_CAPABILITY        = 'truevision-live-events'            # <-- Listed in /api/health: the app opens a stream only when it is there
LIVE_EVENTS_ACTOR_HEADER      = 'X-TrueVision-Actor'                # <-- human, or agent:<name>
LIVE_EVENTS_CLIENT_HEADER     = 'X-TrueVision-Client'               # <-- The writing window's own id: a tab ignores its own echo
LIVE_EVENTS_HEARTBEAT_SECONDS = 15                                  # <-- A comment line this often keeps the stream open and finds closed tabs
LIVE_EVENTS_RETRY_MS          = 2000                                # <-- The browser's own reconnect wait
LIVE_EVENTS_LOG_LIMIT         = 500                                 # <-- Events kept per project for a reconnect to replay
LIVE_EVENTS_QUEUE_LIMIT       = 1000                                # <-- Events waiting for one slow tab before it is dropped
LIVE_EVENTS_SUBSCRIBER_LIMIT  = 40                                  # <-- Open streams per project
LIVE_EVENTS_PRESENCE_MS       = 8000                                # <-- How long a presence note lasts when it does not say
LIVE_EVENTS_PRESENCE_MAX_MS   = 600000
LIVE_EVENTS_NOTE_LIMIT        = 300                                 # <-- Characters of a presence note
LIVE_EVENTS_KEY_LIMIT         = 200                                 # <-- Keys named in one announcement

LIVE_EVENTS_BOOT              = datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S') + '-' + uuid.uuid4().hex[:6]

LIVE_EVENTS_LOGGED            = frozenset({'ProjectChanged', 'FileChanged'})

LIVE_EVENTS_CODE_PATTERN      = re.compile(r'^[A-Za-z]{2}[0-9]{2}$')          # <-- The main server's own rule for a project code
LIVE_EVENTS_NAME_PATTERN      = re.compile(r'^[A-Za-z0-9_.-]{1,60}$')
LIVE_EVENTS_ACTOR_PATTERN     = re.compile(r'^(human|agent:[A-Za-z0-9_.-]{1,60})$')
LIVE_EVENTS_CLIENT_PATTERN    = re.compile(r'^[A-Za-z0-9_.-]{1,80}$')
LIVE_EVENTS_KEY_PATTERN       = re.compile(r'^[A-Za-z0-9_]{1,120}$')
LIVE_EVENTS_FILE_PATTERN      = re.compile(r'^[A-Za-z0-9_.-]{1,120}\.json$')

# Agents at work, read from the TrueVision MCP's journal (one line per tool call, every MCP server on this PC)
LIVE_EVENTS_LOCAL_APPDATA          = Path(os.environ.get('LOCALAPPDATA') or (Path.home() / 'AppData' / 'Local'))
LIVE_EVENTS_JOURNAL_FILE           = LIVE_EVENTS_LOCAL_APPDATA / 'TrueVision__McpServer' / 'Journal__TrueVisionMcp__.jsonl'
LIVE_EVENTS_JOURNAL_PACKAGES       = LIVE_EVENTS_LOCAL_APPDATA / 'Packages'          # <-- Packaged apps' own stores: an MCP the Claude app starts writes its journal in one
LIVE_EVENTS_JOURNAL_IN_PACKAGE     = Path('LocalCache', 'Local', 'TrueVision__McpServer', 'Journal__TrueVisionMcp__.jsonl')
LIVE_EVENTS_JOURNAL_FIND_SECONDS   = 30                             # <-- How often the journals are looked for again
LIVE_EVENTS_JOURNAL_POLL_SECONDS   = 1.5                            # <-- How often the journals are looked at
LIVE_EVENTS_JOURNAL_REPEAT_SECONDS = 20                             # <-- The same agent, project and words are said again at most this often
LIVE_EVENTS_JOURNAL_READ_LIMIT     = 4 * 1024 * 1024                # <-- Bytes read in one look
LIVE_EVENTS_AGENT_PRESENCE_MS      = 120000                         # <-- An agent shows this long after its last call (the chip's own linger)
LIVE_EVENTS_KNOWN_CODES_SECONDS    = 120                            # <-- How long the list of project folders is trusted
LIVE_EVENTS_UNNAMED_AGENT          = 'Agent'                        # <-- A line from an MCP older than v2.190.28, which never says who it is
LIVE_EVENTS_DEFAULT_AGENT          = 'Claude'                       # <-- What an MCP that was given no name writes as
LIVE_EVENTS_PORTAL_DIR             = Path(__file__).resolve().parent.parent / 'na-project-portal'

LIVE_EVENTS_JOURNAL_QUIET = frozenset({                             # <-- Calls about the server or the code, not about working on a project
    'tv3d_status', 'tv3d_journal', 'tv3d_project_list', 'tv3d_presence', 'tv3d_live_events', 'tv3d_live_check',
    'tv3d_consumers', 'tv3d_check', 'tv3d_reload_tools', 'tv3d_patch_file', 'tv3d_learning_image', 'tv3d_close', 'tv3d_sandbox_stop'})

LIVE_EVENTS_JOURNAL_WORDS = {                                       # <-- What a call did, in Adam's words; {sheet} is the call's sheet
    'tv3d_open'                 : 'opening the project',
    'tv3d_sandbox_load_project' : 'copying the project to the sandbox',
    'tv3d_sandbox_promote'      : 'saving to the live project',
    'tv3d_sandbox_start'        : 'starting a sandbox',
    'tv3d_sandbox_changes'      : 'checking the sandbox changes',
    'tv3d_param_set'            : 'changing a setting',
    'tv3d_param_get'            : 'reading the project',
    'tv3d_param_find'           : 'reading the project',
    'tv3d_project_get'          : 'reading the project',
    'tv3d_project_compare'      : 'checking the project',
    'tv3d_validate'             : 'checking the project',
    'tv3d_key_owners'           : 'checking the project',
    'tv3d_reader_walk'          : 'checking it as a client sees it',
    'tv3d_sheet_show'           : 'looking at {sheet}',
    'tv3d_sheet_create'         : 'adding a sheet',
    'tv3d_sheet_edit'           : 'editing {sheet}',
    'tv3d_sheet_markup'         : 'marking up {sheet}',
    'tv3d_sheet_to_ideaspace'   : 'sending {sheet} to IdeaSpace',
    'tv3d_viewport_add'         : 'adding a view to {sheet}',
    'tv3d_viewport_edit'        : 'editing a view on {sheet}',
    'tv3d_drawing_title_edit'   : 'editing a drawing title',
    'tv3d_drawings'             : 'working on the drawings',
    'tv3d_plan_create'          : 'drawing a plan',
    'tv3d_elevation_create'     : 'drawing an elevation',
    'tv3d_elevation_edit'       : 'editing an elevation',
    'tv3d_elevation_finish'     : 'finishing an elevation',
    'tv3d_floor_areas'          : 'measuring floor areas',
    'tv3d_wall_poche'           : 'filling the walls',
    'tv3d_drawing_notes'        : 'editing the drawing notes',
    'tv3d_pack_merge'           : 'merging drawings',
    'tv3d_pack_audit'           : 'checking the drawings',
    'tv3d_scene_add'            : 'adding a scene',
    'tv3d_scene_groups'         : 'setting up scenes',
    'tv3d_export_scenes'        : 'exporting scenes',
    'tv3d_record_transition'    : 'recording a transition',
    'tv3d_scrapbook'            : 'using the scrapbook',
    'tv3d_page_library'         : 'using the drawing library'
}

LIVE_EVENTS_JOURNAL_SANDBOX   = frozenset({'sandbox', 'sandbox_web'})
LIVE_EVENTS_PROJECT_START     = re.compile(r'^\s*([A-Za-z]{2}[0-9]{2})(?![A-Za-z0-9])')        # <-- SK02, or SK02__AscottGardens
LIVE_EVENTS_PROJECT_ARGUMENT  = re.compile(r'"project"\s*:\s*"([A-Za-z]{2}[0-9]{2})(?![A-Za-z0-9])')
LIVE_EVENTS_PROJECT_PARAMETER = re.compile(r'[?&]project=([A-Za-z]{2}[0-9]{2})(?![A-Za-z0-9])')
LIVE_EVENTS_PROJECT_TOKEN     = re.compile(r'(?<![A-Za-z0-9])([A-Z]{2}[0-9]{2})(?![A-Za-z0-9])')
LIVE_EVENTS_FOLDER_PATTERN    = re.compile(r'^([A-Za-z]{2}[0-9]{2})(?:__|_-_)')                 # <-- A project folder, as the main server reads one
LIVE_EVENTS_SHEET_ID_PATTERN  = re.compile(r'^Sheet_[0-9]{1,4}$')

truevision_live_events_api    = Blueprint('truevision_live_events_api', __name__)

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | The Hub: Projects, Logs and Subscribers
# -----------------------------------------------------------------------------

_live_lock     = threading.Lock()
_live_projects = {}                                                 # <-- code -> { 'seq', 'log', 'subs', 'present' }


def _live_project(code):
    """The hub's record for one project, made on first use. Call with the lock held."""
    record = _live_projects.get(code)
    if record is None:
        record = {'seq': 0, 'log': deque(maxlen=LIVE_EVENTS_LOG_LIMIT), 'subs': set(), 'present': {}}
        _live_projects[code] = record
    return record


def _live_remember_presence(record, envelope):
    """Keep an agent's latest presence, so a tab that connects later hears who is at work. Call with the lock held."""
    key = (envelope.get('LiveEvent__Envelope__ClientId') or '', envelope.get('LiveEvent__Envelope__Actor') or '')
    now = time.time()
    record['present'][key] = (now, envelope)
    if len(record['present']) > 50:
        for stale in [k for k, (at, _e) in record['present'].items() if now - at > LIVE_EVENTS_AGENT_PRESENCE_MS / 1000.0]:
            del record['present'][stale]


def _live_present(code):
    """The presence events of the last two minutes on a project, oldest first: what a tab that connects hears first."""
    now = time.time()
    with _live_lock:
        rows = list(_live_project(code)['present'].values())
    return [envelope for at, envelope in sorted(rows, key=lambda row: row[0]) if now - at <= LIVE_EVENTS_AGENT_PRESENCE_MS / 1000.0]


def _live_clean_code(code):
    """A project code as the hub files it (upper case), or None."""
    text = str(code or '').strip()
    return text.upper() if LIVE_EVENTS_CODE_PATTERN.match(text) else None


def _live_now_iso():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def live_events_identity():
    """Who is writing, from the request's headers: (actor, client). Unknown or malformed reads as ('human', None)."""
    actor  = (request.headers.get(LIVE_EVENTS_ACTOR_HEADER) or '').strip()
    client = (request.headers.get(LIVE_EVENTS_CLIENT_HEADER) or '').strip()
    return (actor if LIVE_EVENTS_ACTOR_PATTERN.match(actor) else 'human',
            client if LIVE_EVENTS_CLIENT_PATTERN.match(client) else None)


def live_events_broadcast(code, event_type, fields, actor='human', client=None):
    """
    Send one event to every stream open on a project. A logged type gets the
    next sequence number and joins the replay log. Returns the sequence
    number, or 0 for an unlogged event or a code the hub refuses.
    """
    clean = _live_clean_code(code)
    if not clean:
        return 0
    envelope = {
        'LiveEvent__Envelope__Type'        : event_type,
        'LiveEvent__Envelope__Boot'        : LIVE_EVENTS_BOOT,
        'LiveEvent__Envelope__ProjectCode' : clean,
        'LiveEvent__Envelope__Actor'       : actor or 'human',
        'LiveEvent__Envelope__ClientId'    : client,
        'LiveEvent__Envelope__Iso'         : _live_now_iso()
    }
    envelope.update(fields or {})
    with _live_lock:
        record = _live_project(clean)
        seq    = 0
        if event_type in LIVE_EVENTS_LOGGED:
            record['seq'] += 1
            seq = record['seq']
            envelope['LiveEvent__Envelope__Seq'] = seq
            record['log'].append(envelope)
        if event_type == 'Presence':
            _live_remember_presence(record, envelope)
        dropped = []
        for subscriber in record['subs']:
            try:
                subscriber.put_nowait(envelope)
            except queue.Full:
                dropped.append(subscriber)                          # <-- A tab this far behind reconnects and replays
        for subscriber in dropped:
            record['subs'].discard(subscriber)
    return seq


def live_events_changed_keys(before, after):
    """The top-level keys whose values differ between two project documents, in sorted order."""
    old = before if isinstance(before, dict) else {}
    new = after if isinstance(after, dict) else {}
    changed = []
    for key in sorted(set(old.keys()) | set(new.keys())):
        if key not in old or key not in new:
            changed.append(key)
            continue
        if old[key] == new[key]:
            continue
        changed.append(key)
    return changed


def live_events_announce_project(code, before, after, drawings=None, source='mirror'):
    """
    After the project data route has written: announce the keys that changed,
    with the writer's identity from this request. Nothing changed, nothing is
    sent. Returns the sequence number (0 when nothing was sent).
    """
    keys = live_events_changed_keys(before, after)
    if not keys:
        return 0
    actor, client = live_events_identity()
    return live_events_broadcast(code, 'ProjectChanged', {
        'LiveEvent__Envelope__Keys'     : keys[:LIVE_EVENTS_KEY_LIMIT],
        'LiveEvent__Envelope__Drawings' : drawings,
        'LiveEvent__Envelope__Etag'     : None,
        'LiveEvent__Envelope__Source'   : source
    }, actor, client)


def live_events_announce_file(code, filename, source='mirror'):
    """After the sibling file route has written: announce the file by name."""
    actor, client = live_events_identity()
    return live_events_broadcast(code, 'FileChanged', {
        'LiveEvent__Envelope__File'   : filename,
        'LiveEvent__Envelope__Source' : source
    }, actor, client)

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | The Stream
# -----------------------------------------------------------------------------

def _live_format(envelope):
    """One event as Server-Sent Events text: logged events carry an id, so the browser's reconnect says where it was."""
    lines = []
    seq   = envelope.get('LiveEvent__Envelope__Seq')
    if seq:
        lines.append('id: ' + str(seq))
    lines.append('event: ' + envelope.get('LiveEvent__Envelope__Type', 'message'))
    lines.append('data: ' + json.dumps(envelope, ensure_ascii=False, separators=(',', ':')))
    return '\n'.join(lines) + '\n\n'


def _live_subscribe(code):
    """A queue that hears every event of a project from now on, or None when the project has too many open."""
    subscriber = queue.Queue(maxsize=LIVE_EVENTS_QUEUE_LIMIT)
    with _live_lock:
        record = _live_project(code)
        if len(record['subs']) >= LIVE_EVENTS_SUBSCRIBER_LIMIT:
            return None
        record['subs'].add(subscriber)
    return subscriber


def _live_unsubscribe(code, subscriber):
    with _live_lock:
        record = _live_projects.get(code)
        if record:
            record['subs'].discard(subscriber)


def _live_replay(code, since, boot):
    """
    What a stream that had event `since` from boot `boot` missed:
    (events, resync). resync is True when the gap cannot be replayed.
    """
    with _live_lock:
        record = _live_project(code)
        log    = list(record['log'])
        latest = record['seq']
    if since is None:
        return [], False                                            # <-- A first connection: the tab has just read R2
    if boot and boot != LIVE_EVENTS_BOOT:
        return [], True                                             # <-- The server restarted: its numbers mean nothing now
    if since > latest:
        return [], True
    if since < latest and (not log or log[0]['LiveEvent__Envelope__Seq'] > since + 1):
        return [], True                                             # <-- Older than the log keeps
    return [event for event in log if event['LiveEvent__Envelope__Seq'] > since], False


def _live_stream(code, subscriber, since, boot):
    """The generator Flask streams: retry, hello, replay or resync, ready, then live events and heartbeats."""
    try:
        yield 'retry: ' + str(LIVE_EVENTS_RETRY_MS) + '\n\n'
        with _live_lock:
            latest = _live_project(code)['seq']
        yield _live_format({
            'LiveEvent__Envelope__Type'        : 'Hello',
            'LiveEvent__Envelope__Boot'        : LIVE_EVENTS_BOOT,
            'LiveEvent__Envelope__ProjectCode' : code,
            'LiveEvent__Envelope__Seq__Latest' : latest,
            'LiveEvent__Envelope__Iso'         : _live_now_iso()
        })
        events, resync = _live_replay(code, since, boot)
        last_sent      = since if (since is not None and not resync) else latest
        if resync:
            yield _live_format({
                'LiveEvent__Envelope__Type'        : 'Resync',
                'LiveEvent__Envelope__Boot'        : LIVE_EVENTS_BOOT,
                'LiveEvent__Envelope__ProjectCode' : code,
                'LiveEvent__Envelope__Iso'         : _live_now_iso()
            })
        for envelope in events:
            last_sent = envelope['LiveEvent__Envelope__Seq']
            yield _live_format(envelope)
        for envelope in _live_present(code):                        # <-- Who is at work now: their __Iso says when they were last heard
            yield _live_format(envelope)
        yield ': ready\n\n'
        while True:
            try:
                envelope = subscriber.get(timeout=LIVE_EVENTS_HEARTBEAT_SECONDS)
            except queue.Empty:
                yield ': hb\n\n'
                continue
            seq = envelope.get('LiveEvent__Envelope__Seq')
            if seq:
                if seq <= last_sent:
                    continue                                        # <-- Already sent by the replay
                last_sent = seq
            yield _live_format(envelope)
    finally:
        _live_unsubscribe(code, subscriber)


def _live_int(text):
    try:
        value = int(str(text).strip())
        return value if value >= 0 else None
    except (TypeError, ValueError):
        return None

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Agents at Work, Read From the MCP's Journal
# -----------------------------------------------------------------------------
# One thread, started by the first stream a tab opens, looks at the journal
# every LIVE_EVENTS_JOURNAL_POLL_SECONDS and reads only what it gained since
# the last look (from the end at the first look: old lines say nothing about
# now). Only this thread touches _live_journal_state.

_live_journal_state = {'thread': None, 'journals': {}, 'found': (0.0, []), 'said': {}, 'codes': (0.0, frozenset()), 'data': {}, 'numbers': {}}


def _live_known_codes():
    """
    The codes of the project folders in the portal (the newest year's first,
    as the main server finds them), with each one's project data file, looked
    up at most every LIVE_EVENTS_KNOWN_CODES_SECONDS.
    """
    stamp, codes = _live_journal_state['codes']
    if time.time() - stamp < LIVE_EVENTS_KNOWN_CODES_SECONDS:
        return codes
    data = {}
    try:
        years = sorted((p for p in LIVE_EVENTS_PORTAL_DIR.iterdir() if p.is_dir() and p.name.endswith('-Projects')), key=lambda p: p.name, reverse=True)
        for year in years:
            for folder in sorted(year.iterdir()):
                match = LIVE_EVENTS_FOLDER_PATTERN.match(folder.name)
                if not (match and folder.is_dir()):
                    continue
                path = folder / '30__TrueVision__AppContent' / 'TrueVision__ProjectData__.json'
                code = match.group(1).upper()
                if code not in data or (data[code] is None and path.is_file()):
                    data[code] = path if path.is_file() else None
    except OSError:
        pass
    codes = frozenset(data)
    _live_journal_state.update(codes=(time.time(), codes), data=data)
    return codes


def _live_sheet_number(code, sheet):
    """
    The drawing number Adam knows a sheet by (D11) for the id an agent gave
    (Sheet_008), from the project's local copy, read again only when that
    file changes. Anything else, or a sheet the copy does not hold yet (one
    an agent has just made on its sandbox), is answered as given.
    """
    if not LIVE_EVENTS_SHEET_ID_PATTERN.match(sheet):
        return sheet
    _live_known_codes()
    path = _live_journal_state['data'].get(code)
    try:
        stamp = path.stat().st_mtime if path else None
    except OSError:
        stamp = None
    if stamp is None:
        return sheet
    cached = _live_journal_state['numbers'].get(code)
    if not cached or cached[0] != stamp:
        numbers = {}
        try:
            with open(path, encoding='utf-8') as handle:
                document = json.load(handle)
            for row in ((document.get('LayoutEditor__DrawingsData') or {}).get('LayoutEditor__DrawingsData__Sheets') or []):
                number = str(((row.get('Sheet__Fields') or {}).get('Sheet__Fields__DrawingNumber')) or '').strip()
                if row.get('Sheet__Id') and number:
                    numbers[str(row['Sheet__Id'])] = number[:12]
        except (OSError, ValueError, AttributeError, TypeError):
            pass
        cached = (stamp, numbers)
        _live_journal_state['numbers'][code] = cached
    return cached[1].get(sheet, sheet)


def _live_journal_code(row, arguments):
    """
    The project a journal line worked on, or None. A v2.190.28 MCP writes it
    as the line's project (its argument, else the page it drives); an older
    one only in what it was given or answered, so there it is read from the
    project argument, a ?project= address, or the one known code the line
    names. A line naming two projects is nobody's.
    """
    for value in (row.get('project'), arguments.get('project')):
        match = LIVE_EVENTS_PROJECT_START.match(str(value or ''))
        if match:
            return match.group(1).upper()
    if row.get('client'):
        return None                                                 # <-- A v2.190.28 MCP says its project itself: none said is none
    given = str(row.get('arguments') or '')
    text  = given + '\n' + str(row.get('answer') or '')
    for pattern, source in ((LIVE_EVENTS_PROJECT_ARGUMENT, given), (LIVE_EVENTS_PROJECT_PARAMETER, text)):
        found = {code.upper() for code in pattern.findall(source)}
        if len(found) == 1:
            return found.pop()
    found = set(LIVE_EVENTS_PROJECT_TOKEN.findall(text)) & _live_known_codes()
    return found.pop() if len(found) == 1 else None


def _live_journal_words(code, tool, row, arguments):
    """What a call did, in plain words, such as 'editing D11 on the sandbox'."""
    words = LIVE_EVENTS_JOURNAL_WORDS.get(tool) or ('looking at the project' if row.get('readOnly') else 'working in the app')
    sheet = _live_sheet_number(code, str(arguments.get('sheet') or '').strip()[:24])
    words = words.replace('{sheet}', sheet or 'a sheet')
    place = str(row.get('env') or arguments.get('target') or arguments.get('env') or '')
    real  = place == 'real' or bool(arguments.get('confirm_real_data'))
    if tool == 'tv3d_sandbox_promote' or (tool == 'tv3d_param_set' and real):
        words = 'checking a save to the live project' if arguments.get('dry_run') else 'saving to the live project'
    elif place in LIVE_EVENTS_JOURNAL_SANDBOX and not row.get('readOnly'):
        words += ' on the sandbox'
    return words[:LIVE_EVENTS_NOTE_LIMIT]


def live_events_journal_presence(row):
    """What one journal line says about an agent at work: (code, name, client, words), or None when it says nothing."""
    if not isinstance(row, dict):
        return None
    tool = str(row.get('tool') or '')
    if not tool.startswith('tv3d_') or tool in LIVE_EVENTS_JOURNAL_QUIET:
        return None
    try:
        arguments = json.loads(row.get('arguments') or '{}')
    except (TypeError, ValueError):
        arguments = {}                                              # <-- The journal cuts long arguments short: the patterns read those
    if not isinstance(arguments, dict):
        arguments = {}
    code = _live_journal_code(row, arguments)
    if not code:
        return None
    client = str(row.get('client') or '')
    client = client if LIVE_EVENTS_CLIENT_PATTERN.match(client) else None
    name   = str(row.get('agent') or '')
    if not LIVE_EVENTS_NAME_PATTERN.match(name):
        name = LIVE_EVENTS_DEFAULT_AGENT if client else LIVE_EVENTS_UNNAMED_AGENT
    return code, name, client, _live_journal_words(code, tool, row, arguments)


def _live_journal_say(code, name, client, words):
    """Put an agent on a project's chip, unless the same words went out under LIVE_EVENTS_JOURNAL_REPEAT_SECONDS ago."""
    said = _live_journal_state['said']
    key  = (code, name, client)
    now  = time.time()
    last = said.get(key)
    if last and last[0] == words and now - last[1] < LIVE_EVENTS_JOURNAL_REPEAT_SECONDS:
        return 0
    said[key] = (words, now)
    if len(said) > 500:
        for stale in [k for k, (_w, at) in said.items() if now - at > LIVE_EVENTS_AGENT_PRESENCE_MS / 1000.0]:
            del said[stale]
    live_events_broadcast(code, 'Presence', {
        'LiveEvent__Envelope__Name'      : name,
        'LiveEvent__Envelope__Note'      : words,
        'LiveEvent__Envelope__ExpiresMs' : LIVE_EVENTS_AGENT_PRESENCE_MS,
        'LiveEvent__Envelope__Source'    : 'journal'
    }, 'agent:' + name, client)
    return 1


def _live_journal_files():
    """
    Every MCP journal on this PC, each file once: the ordinary path, where an
    MCP run from a terminal writes, and each packaged app's own store, where
    an MCP the Claude app starts writes (see WHERE THE JOURNALS ARE). Looked
    for again every LIVE_EVENTS_JOURNAL_FIND_SECONDS.
    """
    stamp, found = _live_journal_state['found']
    if time.time() - stamp < LIVE_EVENTS_JOURNAL_FIND_SECONDS:
        return found
    candidates = [Path(LIVE_EVENTS_JOURNAL_FILE)]
    if LIVE_EVENTS_JOURNAL_PACKAGES:
        try:
            candidates += sorted(entry / LIVE_EVENTS_JOURNAL_IN_PACKAGE for entry in Path(LIVE_EVENTS_JOURNAL_PACKAGES).iterdir())
        except OSError:
            pass
    found, seen = [], set()
    for path in candidates:
        try:
            info = path.stat()
        except OSError:
            continue
        identity = (info.st_dev, info.st_ino) if info.st_ino else str(path).lower()
        if identity in seen:
            continue                                                # <-- From inside a packaged app both paths are one file
        seen.add(identity)
        found.append(path)
    _live_journal_state['found'] = (time.time(), found)
    return found


def live_events_journal_poll(path=None):
    """
    Read what each MCP journal gained since its last look (only `path` when
    given) and put each agent at work on its project's chip. A journal's
    first look only finds its end. Returns the number of presence events sent.
    """
    sent = 0
    for each in ([Path(path)] if path else _live_journal_files()):
        try:
            sent += _live_journal_read(each)
        except OSError:
            continue                                                # <-- A journal that cannot be read never stops the others
    return sent


def _live_journal_read(path):
    """What one journal gained since its last look, put on the chips: the presence events sent."""
    state = _live_journal_state['journals'].setdefault(str(path), {'offset': None, 'buffer': b''})
    try:
        size = path.stat().st_size
    except OSError:
        return 0
    if state['offset'] is None or size < state['offset']:           # <-- Its first look, or a journal started afresh
        state['offset'], state['buffer'] = size, b''
        return 0
    if size == state['offset']:
        return 0
    with open(path, 'rb') as handle:
        handle.seek(state['offset'])
        data = handle.read(min(size - state['offset'], LIVE_EVENTS_JOURNAL_READ_LIMIT))
    state['offset'] += len(data)
    lines = (state['buffer'] + data).split(b'\n')
    state['buffer'] = lines.pop()                                    # <-- A line still being written waits for the next look
    if len(state['buffer']) > LIVE_EVENTS_JOURNAL_READ_LIMIT:
        state['buffer'] = b''
    sent = 0
    for raw in lines:
        try:
            row = json.loads(raw.decode('utf-8', errors='replace'))
        except ValueError:
            continue
        found = live_events_journal_presence(row)
        if found:
            sent += _live_journal_say(*found)
    return sent


def _live_journal_loop():
    while True:
        try:
            live_events_journal_poll()
        except Exception:                                           # <-- A bad look never stops the watch
            pass
        time.sleep(LIVE_EVENTS_JOURNAL_POLL_SECONDS)


def live_events_journal_watch():
    """Start the journal watch once; the first stream a tab opens calls this. Answers True when it runs."""
    with _live_lock:
        thread = _live_journal_state['thread']
        if thread is not None and thread.is_alive():
            return True
        thread = threading.Thread(target=_live_journal_loop, name='TrueVisionLiveEventsJournal', daemon=True)
        _live_journal_state['thread'] = thread
    thread.start()
    return True

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Routes
# -----------------------------------------------------------------------------

@truevision_live_events_api.route('/api/projects/<project_code>/events')
def live_events_stream_api(project_code):
    """The project's event stream (Server-Sent Events)."""
    code = _live_clean_code(project_code)
    if not code:
        return jsonify({'error': 'Invalid project code'}), 400
    since = _live_int(request.headers.get('Last-Event-ID'))
    if since is None:
        since = _live_int(request.args.get('since'))
    boot = (request.args.get('boot') or '').strip()[:40]
    live_events_journal_watch()                                     # <-- From the first tab on, agents at work show as they work
    subscriber = _live_subscribe(code)
    if subscriber is None:
        return jsonify({'error': 'Too many open streams on this project'}), 503
    response = Response(_live_stream(code, subscriber, since, boot), mimetype='text/event-stream')
    response.headers['Cache-Control']     = 'no-store'
    response.headers['X-Accel-Buffering'] = 'no'
    return response


@truevision_live_events_api.route('/api/projects/<project_code>/presence', methods=['POST'])
def live_events_presence_api(project_code):
    """An agent says it is working on the project: shown on every tab, never logged."""
    code = _live_clean_code(project_code)
    if not code:
        return jsonify({'error': 'Invalid project code'}), 400
    body  = request.get_json(silent=True) or {}
    name  = str(body.get('name') or '').strip()
    if not LIVE_EVENTS_NAME_PATTERN.match(name):
        return jsonify({'error': 'name must be 1 to 60 letters, digits, dots, dashes or underscores'}), 400
    note  = str(body.get('note') or '').strip()[:LIVE_EVENTS_NOTE_LIMIT]
    try:
        expires = int(body.get('expiresMs') or LIVE_EVENTS_PRESENCE_MS)
    except (TypeError, ValueError):
        expires = LIVE_EVENTS_PRESENCE_MS
    expires = max(1000, min(LIVE_EVENTS_PRESENCE_MAX_MS, expires))
    _actor, client = live_events_identity()
    live_events_broadcast(code, 'Presence', {
        'LiveEvent__Envelope__Name'      : name,
        'LiveEvent__Envelope__Note'      : note,
        'LiveEvent__Envelope__ExpiresMs' : expires
    }, 'agent:' + name, client)
    return jsonify({'status': 'ok', 'projectCode': code})


@truevision_live_events_api.route('/api/projects/<project_code>/changed', methods=['POST'])
def live_events_changed_api(project_code):
    """A writer that reached R2 alone says which keys or which file it changed."""
    code = _live_clean_code(project_code)
    if not code:
        return jsonify({'error': 'Invalid project code'}), 400
    body = request.get_json(silent=True) or {}
    keys = [key for key in (body.get('keys') or []) if isinstance(key, str) and LIVE_EVENTS_KEY_PATTERN.match(key)][:LIVE_EVENTS_KEY_LIMIT]
    file = body.get('file') if isinstance(body.get('file'), str) and LIVE_EVENTS_FILE_PATTERN.match(body.get('file')) else None
    etag = str(body.get('etag'))[:80] if isinstance(body.get('etag'), str) else None
    source = 'r2' if body.get('source') not in ('r2', 'mirror', 'file') else body.get('source')
    if not keys and not file:
        return jsonify({'error': 'Name the keys or the file that changed'}), 400
    actor, client = live_events_identity()
    seq = 0
    if keys:
        seq = live_events_broadcast(code, 'ProjectChanged', {
            'LiveEvent__Envelope__Keys'     : keys,
            'LiveEvent__Envelope__Drawings' : None,
            'LiveEvent__Envelope__Etag'     : etag,
            'LiveEvent__Envelope__Source'   : source
        }, actor, client)
    if file:
        seq = live_events_broadcast(code, 'FileChanged', {
            'LiveEvent__Envelope__File'   : file,
            'LiveEvent__Envelope__Source' : source
        }, actor, client)
    return jsonify({'status': 'ok', 'projectCode': code, 'seq': seq})

# endregion -------------------------------------------------------------------
