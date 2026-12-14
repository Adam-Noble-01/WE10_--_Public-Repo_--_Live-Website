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
#   working" in front of every tab on the project for a while; it is never
#   logged, so a tab that connects later does not hear old presence.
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
#   Presence        unlogged: __Name, __Note, __ExpiresMs
#   Resync          unlogged: read R2 afresh, the gap cannot be replayed
#   Every event:    __Seq (logged only), __Type, __Boot, __ProjectCode, __Actor, __ClientId, __Iso
#
# -----
#
# DEVELOPMENT LOG:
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
import queue
import re
import threading
import time
import uuid

from collections import deque
from datetime import datetime, timezone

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

truevision_live_events_api    = Blueprint('truevision_live_events_api', __name__)

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | The Hub: Projects, Logs and Subscribers
# -----------------------------------------------------------------------------

_live_lock     = threading.Lock()
_live_projects = {}                                                 # <-- code -> { 'seq', 'log', 'subs' }


def _live_project(code):
    """The hub's record for one project, made on first use. Call with the lock held."""
    record = _live_projects.get(code)
    if record is None:
        record = {'seq': 0, 'log': deque(maxlen=LIVE_EVENTS_LOG_LIMIT), 'subs': set()}
        _live_projects[code] = record
    return record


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
