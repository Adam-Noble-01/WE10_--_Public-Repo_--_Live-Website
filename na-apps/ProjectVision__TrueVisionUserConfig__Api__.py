#!/usr/bin/env python3
# =============================================================================
# NOBLE ARCHITECTURE - TRUEVISION USER CONFIG API (FLASK BLUEPRINT)
# =============================================================================
#
# FILE       : ProjectVision__TrueVisionUserConfig__Api__.py
# MODULE     : TrueVisionUserConfigApi
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Read and write TrueVision's user config files: the practice spelling dictionary, and the per-machine remembered Dev Window screen layout
# CREATED    : 22-Sep-2026
#
# DESCRIPTION:
# - THE USER CONFIG FOLDER. The settings that belong to the practice rather
#   than to a project live at the TrueVision app root, in:
#       na-apps/30__TrueVision__CoreAppCode/50__TrueVision__UserConfig/
#   The first of them is TrueVision__UserSpellings__.json: the words the spell
#   check in TrueVision's text boxes accepts that the browser's own dictionary
#   does not know - manufacturers, product names, the practice's own terms.
# - A browser cannot write a file, so the app's Add to Dictionary asks this
#   blueprint to. Registered by ProjectVision__LocalServer__Main__.py.
#   Localhost only; on the public website there is no such server and the
#   dictionary is read-only (it is still read, from the file itself).
# - THE FILE KEEPS ITS HOUSE STYLE. It is written by hand as often as by the
#   app, so every write puts it back exactly the way it is laid out by hand:
#   four-space indents, the keys of each object padded so their colons line
#   up, a blank line between the top-level blocks, and one word to a line.
#   A document that round-trips through here is byte-identical, so the first
#   Add never rewrites the whole file in git.
# - ONE WORD AT A TIME, AND CHECKED. A word is letters and digits (any
#   alphabet), with an apostrophe inside it if it needs one - the same
#   definition of a word the app's spell check reads text with - at most
#   MAX_WORD_LENGTH long and with a letter in it. Anything else is refused:
#   a request can never write a sentence, a path or markup into the file.
# - NOTHING IS LOST. The file is read fresh from disk for every change, so a
#   word Adam typed in by hand a moment ago is kept. The change goes to a
#   temporary file beside it that is then moved over the old one
#   (os.replace), so a crash mid-write leaves the old dictionary whole. A word
#   the app adds goes into the AddedInTheApp group, which is kept in
#   alphabetical order; a word already in ANY group is not added twice.
#   Remove takes a word out of whichever groups hold it.
# - A BROKEN FILE IS NEVER WRITTEN OVER, AND SAYS WHERE IT IS BROKEN. A hand
#   edit that leaves a comma out makes the file unreadable; both routes then
#   answer 500 with unreadable: true and the line and column to look at, and
#   no change is written until it is put right - a rewrite from what could be
#   read would throw the rest of the file away. A byte order mark, which some
#   Windows editors put at the front of a file they save, is read past.
#
# ROUTES:
#   GET  /api/truevision/user-config/spellings      { status, writable, document }
#   POST /api/truevision/user-config/spellings      { action : 'add' | 'remove', word }
#                                                   -> { status, added | removed, word, document }
#   GET  /api/truevision/user-config/window-layout  { status, writable, machine, fileName, document }
#   POST /api/truevision/user-config/window-layout  { windowKey, bounds?, poppedOut? }
#                                                   -> { status, machine, fileName, windowKey, entry, document }
#   Any, with the file broken:                      500 { error, unreadable : true }
#
# -----
#
# DEVELOPMENT LOG:
# 15-Dec-2026 - Version 1.0.5
# - Added _veg_merge_new_standard_palettes(doc) in _veg_read_document() so newly
#   shipped standard palettes automatically merge into existing global palette
#   stores without overwriting user edits or reviving retired palettes.
#
# 15-Dec-2026 - Version 1.0.4
# - Added Wall Vines to VEG_DEFAULT_CATEGORIES for full palette category parity
#   with ValeVision 3D (TrueVision3D v2.190.43).
#
# 15-Dec-2026 - Version 1.0.3
# - Combined Small Shrubs and Medium Shrubs into a single Shrubs starter category
#   for global vegetation palettes (TrueVision3D v2.190.41).
#
# 15-Dec-2026 - Version 1.0.2
# - Added global vegetation palettes routes (/api/truevision/user-config/vegetation-palettes,
#   /save and /delete) persisting permanent palettes and categories in house-style JSON to
#   50__TrueVision__UserConfig/TrueVision__VegetationPalettes__Global__.json, seeded from
#   53__Vegetation__AssetLibrary/VegetationLibrary__StandardPalettes__.json (TrueVision3D v2.190.34).
#
# 15-Dec-2026 - Version 1.0.1
# - Added per-machine window layout config routes (/api/truevision/user-config/window-layout)
#   persisting popped-out Dev Window screen coordinates, sizes and popped-out preferences to
#   50__TrueVision__UserConfig/TrueVision__WindowLayout__<MachineName>__.json (gitignored per PC)
#   in the same atomic house-style JSON format (TrueVision3D v2.190.32).
#
# 22-Sep-2026 - Version 1.0.0
# - Initial implementation: the spelling dictionary's read, add and remove,
#   the house-style writer, the atomic write, and a broken file reported by
#   line and column rather than written over (TrueVision3D v2.144.0).
#
# =============================================================================


# #region ---------------------------------------------------------------------
# REGION | Imports
# -----------------------------------------------------------------------------

import os
import re
import json
import socket
import traceback
import unicodedata

from datetime import datetime, timezone

from flask import Blueprint, jsonify, request

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Configuration
# -----------------------------------------------------------------------------

SCRIPT_DIR              = os.path.dirname(os.path.abspath(__file__))
TRUEVISION_APP_DIR      = os.path.join(SCRIPT_DIR, '30__TrueVision__CoreAppCode')
USER_CONFIG_DIR         = os.path.join(TRUEVISION_APP_DIR, '50__TrueVision__UserConfig')

SPELLINGS_FILE_NAME     = 'TrueVision__UserSpellings__.json'
KEY_PREFIX              = 'TrueVision__UserSpellings__'
KEY_META                = KEY_PREFIX + 'Meta'
KEY_UPDATED             = KEY_PREFIX + 'UpdatedIso'
KEY_GROUPS              = KEY_PREFIX + 'Groups'

APP_GROUP_KEY           = 'AddedInTheApp'                            # <-- The one group the app writes into
APP_GROUP_TITLE         = 'Added in TrueVision'
APP_GROUP_NOTE          = ('Words added from a spell-checked box with Add to Dictionary. The app keeps this group '
                           'in alphabetical order and only ever adds here; move a word into a group above whenever you like.')

MAX_WORD_LENGTH         = 60
MAX_BODY_BYTES          = 4096                                       # <-- A word is a few bytes; this only stops a runaway request
WORD_PATTERN            = re.compile(r"^[^\W_]+(?:['’][^\W_]+)*$")   # <-- Letters and digits, an apostrophe only inside: the app's own word
ACTIONS                 = frozenset({'add', 'remove'})
UNREADABLE_ERRORS       = (json.JSONDecodeError, UnicodeDecodeError)  # <-- A file edited by hand into something that is not JSON, or not UTF-8

WINDOW_LAYOUT_PREFIX    = 'TrueVision__WindowLayout__'
WINDOW_LAYOUT_KEY_META  = WINDOW_LAYOUT_PREFIX + 'Meta'
WINDOW_LAYOUT_KEY_UPD   = WINDOW_LAYOUT_PREFIX + 'UpdatedIso'
WINDOW_LAYOUT_KEY_WINS  = WINDOW_LAYOUT_PREFIX + 'Windows'

VEG_PALETTES_FILE_NAME  = 'TrueVision__VegetationPalettes__Global__.json'
VEG_PALETTES_SEED_PATH  = os.path.join(TRUEVISION_APP_DIR, '53__Vegetation__AssetLibrary', 'VegetationLibrary__StandardPalettes__.json')
VEG_KEY_PREFIX          = 'VegetationPalettes__Global__'
VEG_KEY_META            = VEG_KEY_PREFIX + 'Meta'
VEG_KEY_UPDATED         = VEG_KEY_PREFIX + 'UpdatedIso'
VEG_KEY_CATEGORIES      = VEG_KEY_PREFIX + 'Categories'
VEG_KEY_PALETTES        = VEG_KEY_PREFIX + 'Palettes'
VEG_KEY_RETIRED         = VEG_KEY_PREFIX + 'Retired'
VEG_DEFAULT_CATEGORIES  = ['Bedding Plants', 'Shrubs', 'Mixed Borders', 'Hedges', 'Topiary & Accents', 'Trees', 'Wall Vines']
VEG_DEFAULT_CATEGORY    = 'Mixed Borders'
VEG_PALETTE_ID_RE       = re.compile(r'^VVP_([0-9]{4,6})$')
VEG_ASSET_ID_RE         = re.compile(r'^VVL_[0-9]{2}_[0-9]{4}$')
VEG_MAX_BODY_BYTES      = 256 * 1024
WINDOW_KEY_PATTERN      = re.compile(r'^[A-Za-z][A-Za-z0-9_-]{0,63}$')
WINDOW_MIN_SIZE_PX      = 320
WINDOW_MAX_SIZE_PX      = 16384
WINDOW_MAX_COORD_PX     = 32768
WINDOW_MAX_BODY_BYTES   = 8192

INDENT                  = '    '

truevision_user_config_api = Blueprint('truevision_user_config_api', __name__)

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | The House-Style Writer
# -----------------------------------------------------------------------------

def _scalar(value):
    """One JSON value that is not an object or an array, as the file writes it."""
    return json.dumps(value, ensure_ascii=False)


def _format_value(value, depth):
    """A value at an indent depth: objects and arrays open onto their own lines."""
    if isinstance(value, dict):
        return _format_object(value, depth)
    if isinstance(value, list):
        return _format_array(value, depth)
    return _scalar(value)


def _format_object(obj, depth):
    """
    A nested object: one key to a line, each key padded so the colons line
    up - the way every hand-written TrueVision config is laid out.
    """
    if not obj:
        return '{}'
    pad    = INDENT * (depth + 1)
    width  = max(len(_scalar(str(key))) for key in obj.keys())
    lines  = []
    for key, value in obj.items():
        quoted = _scalar(str(key))
        lines.append(f'{pad}{quoted}{" " * (width - len(quoted))} : {_format_value(value, depth + 1)}')
    return '{\n' + ',\n'.join(lines) + '\n' + (INDENT * depth) + '}'


def _format_array(items, depth):
    """An array: empty on one line, otherwise one item to a line."""
    if not items:
        return '[]'
    pad = INDENT * (depth + 1)
    return '[\n' + ',\n'.join(pad + _format_value(item, depth + 1) for item in items) + '\n' + (INDENT * depth) + ']'


def dump_house_style(document):
    """
    The whole document as text. The top level is a list of blocks, each key
    written unpadded with a blank line between them, as the hand-written
    index and config files are; everything below takes the padded form.
    """
    blocks = [f'{INDENT}{_scalar(str(key))}: {_format_value(value, 1)}' for key, value in document.items()]
    return '{\n' + ',\n\n'.join(blocks) + '\n}\n'

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Reading and Writing the File
# -----------------------------------------------------------------------------

def _log(message):
    """
    A line in the server's output that can never fail the request it
    describes. The word is already on disk when this runs; a console that
    cannot print one of its letters (a cp1252 pipe and a Greek word, say)
    must not turn that into an error the app would report as a failed save.
    """
    try:
        print(message)
    except Exception:
        try:
            print(message.encode('ascii', 'backslashreplace').decode('ascii'))
        except Exception:
            pass


def _now_iso():
    """The current time as the app writes it: UTC, milliseconds, Z."""
    now = datetime.now(timezone.utc)                                 # <-- Read once, so the seconds and the milliseconds are the same instant
    return now.strftime('%Y-%m-%dT%H:%M:%S.') + f'{now.microsecond // 1000:03d}Z'


def _spellings_path():
    """Where the dictionary lives."""
    return os.path.join(USER_CONFIG_DIR, SPELLINGS_FILE_NAME)


def _read_document():
    """
    The dictionary as it is on disk now, or None when it is missing or not a
    JSON object. A file that is not JSON, or not UTF-8, raises one of
    UNREADABLE_ERRORS for the route to explain.
    """
    try:
        with open(_spellings_path(), 'r', encoding='utf-8-sig') as file_handle:   # <-- -sig: a byte order mark a Windows editor saved is read past, not refused
            data = json.load(file_handle)
        return data if isinstance(data, dict) else None
    except FileNotFoundError:
        return None


def _unreadable_message(error, file_name=SPELLINGS_FILE_NAME):
    """Where a file edited by hand stopped being readable, so it can be found and put right."""
    if isinstance(error, json.JSONDecodeError):
        return f'{file_name} is not valid JSON: line {error.lineno}, column {error.colno} ({error.msg})'
    return f'{file_name} is not UTF-8 text (byte {error.start}): save it as UTF-8'


def write_text_atomic(file_path, text):
    """
    Write text so a reader never sees half of it: to a temporary file beside
    the target, flushed to disk, then moved over it. Where the move is
    refused - a target another program holds open on Windows - the file is
    written in place instead, which is what this module did before.
    """
    temp_path = f'{file_path}.{os.getpid()}.tmp'                     # <-- *.tmp is ignored by git, so a leftover never reaches the repository
    try:
        with open(temp_path, 'w', encoding='utf-8', newline='\n') as file_handle:
            file_handle.write(text)
            file_handle.flush()
            os.fsync(file_handle.fileno())
        os.replace(temp_path, file_path)
    except OSError:
        try:
            os.remove(temp_path)
        except OSError:
            pass
        with open(file_path, 'w', encoding='utf-8', newline='\n') as file_handle:
            file_handle.write(text)


def _write_document(document):
    """Stamp the dictionary and write it in the house style."""
    document[KEY_UPDATED] = _now_iso()
    write_text_atomic(_spellings_path(), dump_house_style(document))


def machine_name():
    """Sanitised Windows/host machine name so each PC keeps its own monitor layout file."""
    raw = ''
    try:
        raw = socket.gethostname() or ''
    except Exception:
        raw = ''
    cleaned = re.sub(r'[^A-Za-z0-9_-]+', '-', raw.strip()).strip('-')
    return cleaned[:48] if cleaned else 'Local'


def window_layout_file_name(machine=None):
    """The per-machine window layout JSON filename."""
    return f'{WINDOW_LAYOUT_PREFIX}{machine or machine_name()}__.json'


def _window_layout_path(machine=None):
    """Where this machine's window layout JSON lives."""
    return os.path.join(USER_CONFIG_DIR, window_layout_file_name(machine))


def _new_window_layout_document(machine):
    """A fresh per-machine window layout document in the house style."""
    now = _now_iso()
    return {
        WINDOW_LAYOUT_KEY_META: {
            'Meta__FileName'    : window_layout_file_name(machine),
            'Meta__MachineName' : machine,
            'Meta__Description' : 'Per-machine remembered screen positions, sizes and popped-out choices for TrueVision 3D tool windows. Written automatically by the ProjectVision local server (na-apps/ProjectVision__TrueVisionUserConfig__Api__.py) and ignored by git so each PC keeps its own monitor layout.',
            'Meta__Version'     : '1.0.0',
            'Meta__Created'     : '15-Dec-2026',
            'Meta__Author'      : 'Adam Noble - Noble Architecture'
        },
        WINDOW_LAYOUT_KEY_UPD  : now,
        WINDOW_LAYOUT_KEY_WINS : {}
    }


def _read_window_layout(machine=None):
    """Read this machine's window layout JSON, or None when it does not exist yet."""
    try:
        with open(_window_layout_path(machine), 'r', encoding='utf-8-sig') as file_handle:
            data = json.load(file_handle)
        return data if isinstance(data, dict) else None
    except FileNotFoundError:
        return None


def _write_window_layout(document, machine=None):
    """Stamp this machine's window layout document and write it atomically in the house style."""
    document[WINDOW_LAYOUT_KEY_UPD] = _now_iso()
    write_text_atomic(_window_layout_path(machine), dump_house_style(document))


def clean_window_bounds(raw):
    """Validate and round a { left, top, width, height } object, or return None."""
    if not isinstance(raw, dict):
        return None
    out = {}
    for field in ('left', 'top', 'width', 'height'):
        val = raw.get(field)
        if isinstance(val, bool) or not isinstance(val, (int, float)):
            return None
        rounded = int(round(val))
        if field in ('left', 'top'):
            if abs(rounded) > WINDOW_MAX_COORD_PX:
                return None
        else:
            if rounded < WINDOW_MIN_SIZE_PX or rounded > WINDOW_MAX_SIZE_PX:
                return None
        out[field] = rounded
    return out

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Words and Groups
# -----------------------------------------------------------------------------

def clean_word(raw):
    """
    The word as it will be stored, or None when it is not one word: NFC,
    trimmed, a curly apostrophe kept as typed, letters and digits with an
    apostrophe only inside, a letter somewhere, at most MAX_WORD_LENGTH.
    """
    if not isinstance(raw, str):
        return None
    word = unicodedata.normalize('NFC', raw.strip())
    if not word or len(word) > MAX_WORD_LENGTH:
        return None
    if not WORD_PATTERN.match(word):
        return None
    if not any(character.isalpha() for character in word):
        return None
    return word


def _match_key(word):
    """How two spellings are compared: case and the apostrophe's shape set aside."""
    return unicodedata.normalize('NFC', word).replace('’', "'").casefold()


def _groups(document):
    """The groups list, made present and made a list of objects."""
    groups = document.get(KEY_GROUPS)
    if not isinstance(groups, list):
        groups = []
        document[KEY_GROUPS] = groups
    return [group for group in groups if isinstance(group, dict)]


def _words_of(group):
    """A group's words list, made present."""
    words = group.get('Group__Words')
    if not isinstance(words, list):
        words = []
        group['Group__Words'] = words
    return words


def _find(document, word):
    """Every (group, index) holding the word, in any case."""
    key   = _match_key(word)
    found = []
    for group in _groups(document):
        for index, entry in enumerate(_words_of(group)):
            if isinstance(entry, str) and _match_key(entry) == key:
                found.append((group, index))
    return found


def _app_group(document):
    """The group the app adds to, made when the file has none: always last, where the app's own words belong."""
    for group in _groups(document):
        if group.get('Group__Key') == APP_GROUP_KEY:
            return group
    group = {
        'Group__Key'   : APP_GROUP_KEY,
        'Group__Title' : APP_GROUP_TITLE,
        'Group__Note'  : APP_GROUP_NOTE,
        'Group__Words' : []
    }
    document[KEY_GROUPS].append(group)
    return group


def add_word(document, word):
    """Add a clean word to the app's group unless a group has it already. True when it was added."""
    if _find(document, word):
        return False
    _groups(document)                                                # <-- Makes the groups list present first
    group = _app_group(document)
    words = _words_of(group)
    words.append(word)
    words.sort(key=lambda entry: (_match_key(entry) if isinstance(entry, str) else '', entry if isinstance(entry, str) else ''))
    return True


def remove_word(document, word):
    """Take a word out of every group that holds it, in any case. How many were taken out."""
    found = _find(document, word)
    for group, index in sorted(found, key=lambda pair: pair[1], reverse=True):
        del _words_of(group)[index]
    return len(found)

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Route Handlers
# -----------------------------------------------------------------------------

@truevision_user_config_api.route('/api/truevision/user-config/spellings', methods=['GET'])
def spellings_read():
    """The dictionary as it is on disk, and whether this server can write it."""
    try:
        document = _read_document()
    except UNREADABLE_ERRORS as error:
        message = _unreadable_message(error)
        _log(f'[UserConfig] {message}')
        return jsonify({'error': message, 'unreadable': True}), 500
    except Exception as error:
        traceback.print_exc()
        return jsonify({'error': f'The spelling dictionary could not be read: {type(error).__name__}'}), 500

    return jsonify({
        'status'   : 'ok',
        'writable' : os.path.isdir(USER_CONFIG_DIR),
        'document' : document
    })


@truevision_user_config_api.route('/api/truevision/user-config/spellings', methods=['POST'])
def spellings_change():
    """Add one word to the dictionary, or take one out."""
    if request.content_length is not None and request.content_length > MAX_BODY_BYTES:
        return jsonify({'error': 'The request is too large'}), 413

    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({'error': 'Request body must be a JSON object'}), 400

    action = body.get('action')
    if action not in ACTIONS:
        return jsonify({'error': f'Unknown action "{action}": add or remove'}), 400

    word = clean_word(body.get('word'))
    if not word:
        return jsonify({'error': f'"{body.get("word")}" is not one word: letters and digits, with an apostrophe inside it if needed, up to {MAX_WORD_LENGTH} characters'}), 400

    if not os.path.isdir(USER_CONFIG_DIR):
        return jsonify({'error': 'The user config folder 50__TrueVision__UserConfig is missing'}), 500

    try:
        document = _read_document()
        if document is None:
            return jsonify({'error': f'{SPELLINGS_FILE_NAME} is missing or is not a JSON object - restore it before adding words'}), 500

        if action == 'add':
            changed = add_word(document, word)
            if changed:
                _write_document(document)
        else:
            removed = remove_word(document, word)
            if removed:
                _write_document(document)
    except UNREADABLE_ERRORS as error:
        message = f'{_unreadable_message(error)} - nothing was written'
        _log(f'[UserConfig] {message}')
        return jsonify({'error': message, 'unreadable': True}), 500
    except Exception as error:
        traceback.print_exc()
        return jsonify({'error': f'The spelling dictionary could not be written: {type(error).__name__}'}), 500

    if action == 'add':
        if changed:
            _log(f'[UserConfig] Added "{word}" to the spelling dictionary')
        return jsonify({'status': 'ok', 'added': changed, 'word': word, 'document': document})
    if removed:
        _log(f'[UserConfig] Removed "{word}" from the spelling dictionary')
    return jsonify({'status': 'ok', 'removed': removed, 'word': word, 'document': document})


@truevision_user_config_api.route('/api/truevision/user-config/window-layout', methods=['GET'])
def window_layout_read():
    """This machine's remembered Dev Window positions and popped-out choices."""
    host      = machine_name()
    file_name = window_layout_file_name(host)
    try:
        document = _read_window_layout(host)
    except UNREADABLE_ERRORS as error:
        message = _unreadable_message(error, file_name)
        _log(f'[UserConfig] {message}')
        return jsonify({'error': message, 'unreadable': True, 'machine': host, 'fileName': file_name}), 500
    except Exception as error:
        traceback.print_exc()
        return jsonify({'error': f'The window layout config could not be read: {type(error).__name__}'}), 500

    return jsonify({
        'status'   : 'ok',
        'writable' : os.path.isdir(USER_CONFIG_DIR),
        'machine'  : host,
        'fileName' : file_name,
        'document' : document
    })


@truevision_user_config_api.route('/api/truevision/user-config/window-layout', methods=['POST'])
def window_layout_update():
    """Update one Dev Window's remembered screen bounds and/or popped-out choice for this machine."""
    if request.content_length is not None and request.content_length > WINDOW_MAX_BODY_BYTES:
        return jsonify({'error': 'The request is too large'}), 413

    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({'error': 'Request body must be a JSON object'}), 400

    window_key = body.get('windowKey')
    if not isinstance(window_key, str) or not WINDOW_KEY_PATTERN.match(window_key):
        return jsonify({'error': 'Invalid windowKey'}), 400

    has_bounds    = 'bounds' in body and body.get('bounds') is not None
    has_popped    = 'poppedOut' in body and body.get('poppedOut') is not None
    if not has_bounds and not has_popped:
        return jsonify({'error': 'Request must include bounds and/or poppedOut'}), 400

    bounds = None
    if has_bounds:
        bounds = clean_window_bounds(body.get('bounds'))
        if bounds is None:
            return jsonify({'error': 'Invalid bounds: left, top, width (>= 320) and height (>= 320) must be finite numbers'}), 400

    popped_out = None
    if has_popped:
        if not isinstance(body.get('poppedOut'), bool):
            return jsonify({'error': 'poppedOut must be a boolean'}), 400
        popped_out = body.get('poppedOut')

    if not os.path.isdir(USER_CONFIG_DIR):
        return jsonify({'error': 'The user config folder 50__TrueVision__UserConfig is missing'}), 500

    host      = machine_name()
    file_name = window_layout_file_name(host)
    try:
        document = _read_window_layout(host)
        if document is None:
            document = _new_window_layout_document(host)

        windows = document.get(WINDOW_LAYOUT_KEY_WINS)
        if not isinstance(windows, dict):
            windows = {}
            document[WINDOW_LAYOUT_KEY_WINS] = windows

        existing = windows.get(window_key)
        entry    = dict(existing) if isinstance(existing, dict) else {}
        if has_popped:
            entry['Window__PoppedOut'] = popped_out
        if bounds is not None:
            entry['Window__LeftPx']   = bounds['left']
            entry['Window__TopPx']    = bounds['top']
            entry['Window__WidthPx']  = bounds['width']
            entry['Window__HeightPx'] = bounds['height']
        entry['Window__UpdatedIso'] = _now_iso()
        windows[window_key] = entry

        _write_window_layout(document, host)
    except UNREADABLE_ERRORS as error:
        message = f'{_unreadable_message(error, file_name)} - nothing was written'
        _log(f'[UserConfig] {message}')
        return jsonify({'error': message, 'unreadable': True, 'machine': host, 'fileName': file_name}), 500
    except Exception as error:
        traceback.print_exc()
        return jsonify({'error': f'The window layout config could not be written: {type(error).__name__}'}), 500

    return jsonify({
        'status'    : 'ok',
        'machine'   : host,
        'fileName'  : file_name,
        'windowKey' : window_key,
        'entry'     : entry,
        'document'  : document
    })

# endregion -------------------------------------------------------------------


# #region ---------------------------------------------------------------------
# REGION | Global Vegetation Palettes (50__TrueVision__UserConfig)
# -----------------------------------------------------------------------------

def _veg_palettes_path():
    return os.path.join(USER_CONFIG_DIR, VEG_PALETTES_FILE_NAME)


def _veg_scalar(value):
    return json.dumps(value, ensure_ascii=False)


def _veg_format_value(value, depth):
    if isinstance(value, dict):
        if not value:
            return '{}'
        pad   = '    ' * (depth + 1)
        width = max(len(_veg_scalar(str(k))) for k in value.keys())
        lines = [f'{pad}{_veg_scalar(str(k))}{" " * (width - len(_veg_scalar(str(k))))} : {_veg_format_value(v, depth + 1)}' for k, v in value.items()]
        return '{\n' + ',\n'.join(lines) + '\n' + ('    ' * depth) + '}'
    if isinstance(value, list):
        if not value:
            return '[]'
        pad = '    ' * (depth + 1)
        return '[\n' + ',\n'.join(pad + _veg_format_value(item, depth + 1) for item in value) + '\n' + ('    ' * depth) + ']'
    return _veg_scalar(value)


def _veg_dump_house_style(document):
    blocks = [f'    {_veg_scalar(str(k))}: {_veg_format_value(v, 1)}' for k, v in document.items()]
    return '{\n' + ',\n\n'.join(blocks) + '\n}\n'


def _veg_seed_palettes():
    if not os.path.isfile(VEG_PALETTES_SEED_PATH):
        return []
    try:
        with open(VEG_PALETTES_SEED_PATH, 'r', encoding='utf-8-sig') as handle:
            raw = json.load(handle)
        rows = raw.get('VegetationLibrary__StandardPalettes__Palettes') if isinstance(raw, dict) else []
        seeded = []
        for row in rows if isinstance(rows, list) else []:
            if not isinstance(row, dict) or not row.get('Palette__Id'):
                continue
            item = dict(row)
            if not item.get('Palette__Category'):
                item['Palette__Category'] = VEG_DEFAULT_CATEGORY
            seeded.append(item)
        return seeded
    except Exception:
        return []


def _veg_default_document():
    return {
        VEG_KEY_META: {
            'Meta__FileName'    : VEG_PALETTES_FILE_NAME,
            'Meta__Description' : 'Global permanent vegetation palettes shared across TrueVision 3D projects.',
            'Meta__Version'     : '1.0.0',
            'Meta__Created'     : '15-Dec-2026',
            'Meta__Author'      : 'Adam Noble - Noble Architecture',
        },
        VEG_KEY_UPDATED    : _now_iso(),
        VEG_KEY_CATEGORIES : list(VEG_DEFAULT_CATEGORIES),
        VEG_KEY_PALETTES   : _veg_seed_palettes(),
        VEG_KEY_RETIRED    : [],
    }


def _veg_merge_new_standard_palettes(document):
    """Append any newly shipped standard palettes absent from active or retired lists."""
    palettes = document.get(VEG_KEY_PALETTES)
    if not isinstance(palettes, list):
        return False
    known_ids = {
        row.get('Palette__Id')
        for row in palettes
        if isinstance(row, dict) and row.get('Palette__Id')
    }
    retired_ids = {
        str(item)
        for item in (document.get(VEG_KEY_RETIRED) or [])
        if isinstance(item, str) and item
    }
    changed = False
    for row in _veg_seed_palettes():
        pid = row.get('Palette__Id')
        if not pid or pid in known_ids or pid in retired_ids:
            continue
        palettes.append(row)
        known_ids.add(pid)
        changed = True
    if changed:
        document[VEG_KEY_CATEGORIES] = _veg_all_categories(document)
    return changed


def _veg_read_document():
    path = _veg_palettes_path()
    try:
        with open(path, 'r', encoding='utf-8-sig') as handle:
            doc = json.load(handle)
    except FileNotFoundError:
        return _veg_default_document()
    if not isinstance(doc, dict):
        return _veg_default_document()
    if not isinstance(doc.get(VEG_KEY_CATEGORIES), list):
        doc[VEG_KEY_CATEGORIES] = list(VEG_DEFAULT_CATEGORIES)
    if not isinstance(doc.get(VEG_KEY_PALETTES), list):
        doc[VEG_KEY_PALETTES] = []
    if not isinstance(doc.get(VEG_KEY_RETIRED), list):
        doc[VEG_KEY_RETIRED] = []
    _veg_merge_new_standard_palettes(doc)
    return doc


def _veg_write_document(document):
    os.makedirs(USER_CONFIG_DIR, exist_ok=True)
    document[VEG_KEY_UPDATED] = _now_iso()
    target = _veg_palettes_path()
    tmp    = target + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as handle:
        handle.write(_veg_dump_house_style(document))
    os.replace(tmp, target)


def _veg_clean_text(raw, max_len):
    if not isinstance(raw, str):
        return ''
    return re.sub(r'\s+', ' ', raw).strip()[:max_len]


def _veg_clean_number(raw, low, high, default=None):
    if raw is None or raw == '' or isinstance(raw, bool):
        return default
    try:
        val = float(raw)
    except (TypeError, ValueError):
        return None
    if val != val:
        return None
    return max(low, min(high, val))


def _veg_all_categories(document):
    seen, out = set(), []
    def add(raw):
        clean = _veg_clean_text(raw, 48)
        if not clean:
            return
        k = clean.casefold()
        if k not in seen:
            seen.add(k)
            out.append(clean)
    for cat in document.get(VEG_KEY_CATEGORIES) or []:
        add(cat)
    for row in document.get(VEG_KEY_PALETTES) or []:
        if isinstance(row, dict):
            add(row.get('Palette__Category'))
    for cat in VEG_DEFAULT_CATEGORIES:
        add(cat)
    return out


def _veg_next_id(document):
    highest = 0
    for bucket in (document.get(VEG_KEY_PALETTES) or [], document.get(VEG_KEY_RETIRED) or []):
        for row in bucket:
            pid = row.get('Palette__Id') if isinstance(row, dict) else (row if isinstance(row, str) else '')
            match = VEG_PALETTE_ID_RE.match(str(pid or ''))
            if match:
                highest = max(highest, int(match.group(1)))
    return f'VVP_{highest + 1:04d}'


def _veg_validate_palette(raw, existing):
    if not isinstance(raw, dict):
        return None, 'Palette data must be a JSON object'
    name = _veg_clean_text(raw.get('Palette__Name'), 80)
    if not name:
        return None, 'A global palette needs a name'
    category    = _veg_clean_text(raw.get('Palette__Category'), 48) or VEG_DEFAULT_CATEGORY
    description = _veg_clean_text(raw.get('Palette__Description'), 400)
    plant_scale = _veg_clean_number(raw.get('Palette__PlantScale'), 0.10, 3.00, 1.0)
    spacing_mm  = _veg_clean_number(raw.get('Palette__SpacingMm'), 100, 6000, 650)
    if plant_scale is None or spacing_mm is None:
        return None, 'Plant scale and spacing must be numbers'

    brush_density = None
    if raw.get('Palette__BrushDensityPerSquareM') not in (None, ''):
        brush_density = _veg_clean_number(raw.get('Palette__BrushDensityPerSquareM'), 0.05, 25.0)
        if brush_density is None:
            return None, 'Brush density must be a number'
        brush_density = round(brush_density, 2)

    brush_spacing = None
    if raw.get('Palette__BrushMinSpacingMm') not in (None, ''):
        brush_spacing = _veg_clean_number(raw.get('Palette__BrushMinSpacingMm'), 100, 6000)
        if brush_spacing is None:
            return None, 'Brush minimum spacing must be a number in mm'
        brush_spacing = int(round(brush_spacing))

    raw_items = raw.get('Palette__Items')
    if not isinstance(raw_items, list) or not raw_items:
        return None, 'A palette needs at least one plant'
    seen_assets, items, total_w = set(), [], 0.0
    for entry in raw_items[:60]:
        if not isinstance(entry, dict):
            return None, 'Each palette plant must be an object'
        asset_id = str(entry.get('Item__AssetId') or '').strip()
        if not VEG_ASSET_ID_RE.match(asset_id):
            return None, f'Invalid plant asset id "{asset_id}"'
        if asset_id in seen_assets:
            continue
        seen_assets.add(asset_id)
        weight = _veg_clean_number(entry.get('Item__Weight'), 0, 1000, 25)
        if weight is None:
            return None, f'Weight for {asset_id} must be a number'
        weight = int(round(weight))
        total_w += weight
        clean_item = {'Item__AssetId': asset_id, 'Item__Weight': weight}
        if entry.get('Item__PlantScale') not in (None, ''):
            item_scale = _veg_clean_number(entry.get('Item__PlantScale'), 0.10, 3.00)
            if item_scale is not None and round(item_scale, 2) != 1.0:
                clean_item['Item__PlantScale'] = round(item_scale, 2)
        items.append(clean_item)
    if not items or total_w <= 0:
        return None, 'At least one plant in the palette must have a weight above 0'

    now_iso = _now_iso()
    clean = {
        'Palette__Id'       : existing['Palette__Id'] if existing else '',
        'Palette__Name'     : name,
        'Palette__Category' : category,
    }
    if description:
        clean['Palette__Description'] = description
    clean['Palette__PlantScale'] = round(plant_scale, 2)
    clean['Palette__SpacingMm']  = int(round(spacing_mm))
    if brush_density is not None:
        clean['Palette__BrushDensityPerSquareM'] = brush_density
    if brush_spacing is not None:
        clean['Palette__BrushMinSpacingMm'] = brush_spacing
    clean['Palette__Items']      = items
    clean['Palette__CreatedIso'] = (existing.get('Palette__CreatedIso') if existing else None) or now_iso
    clean['Palette__UpdatedIso'] = now_iso
    return clean, None


@truevision_user_config_api.route('/api/truevision/user-config/vegetation-palettes', methods=['GET'])
def vegetation_palettes_read():
    try:
        document = _veg_read_document()
    except UNREADABLE_ERRORS as error:
        message = _unreadable_message(error, VEG_PALETTES_FILE_NAME)
        return jsonify({'error': message, 'unreadable': True}), 500
    except Exception as error:
        traceback.print_exc()
        return jsonify({'error': f'Global palettes could not be read: {type(error).__name__}'}), 500
    return jsonify({
        'status'     : 'ok',
        'writable'   : os.path.isdir(USER_CONFIG_DIR),
        'categories' : _veg_all_categories(document),
        'palettes'   : document.get(VEG_KEY_PALETTES) or [],
        'updatedIso' : document.get(VEG_KEY_UPDATED) or '',
    })


@truevision_user_config_api.route('/api/truevision/user-config/vegetation-palettes/save', methods=['POST'])
def vegetation_palettes_save():
    if request.content_length is not None and request.content_length > VEG_MAX_BODY_BYTES:
        return jsonify({'error': 'The palette request is too large'}), 413
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({'error': 'Request body must be a JSON object'}), 400
    raw_palette  = body.get('palette') if isinstance(body.get('palette'), dict) else body
    requested_id = str(raw_palette.get('Palette__Id') or '').strip()
    if requested_id and not VEG_PALETTE_ID_RE.match(requested_id):
        return jsonify({'error': f'Invalid palette id "{requested_id}"'}), 400
    try:
        document = _veg_read_document()
        palettes = document[VEG_KEY_PALETTES]
        idx = next((i for i, r in enumerate(palettes) if isinstance(r, dict) and r.get('Palette__Id') == requested_id), -1) if requested_id else -1
        existing = palettes[idx] if idx >= 0 else None
        clean, err = _veg_validate_palette(raw_palette, existing)
        if err:
            return jsonify({'error': err}), 400
        created = existing is None
        if created:
            clean['Palette__Id'] = _veg_next_id(document)
            palettes.append(clean)
        else:
            palettes[idx] = clean
        cats = _veg_all_categories(document)
        if clean['Palette__Category'] and not any(c.casefold() == clean['Palette__Category'].casefold() for c in cats):
            cats.append(clean['Palette__Category'])
        document[VEG_KEY_CATEGORIES] = cats
        _veg_write_document(document)
    except UNREADABLE_ERRORS as error:
        return jsonify({'error': _unreadable_message(error, VEG_PALETTES_FILE_NAME), 'unreadable': True}), 500
    except Exception as error:
        traceback.print_exc()
        return jsonify({'error': f'Global palette could not be saved: {type(error).__name__}'}), 500
    return jsonify({
        'status'     : 'ok',
        'created'    : created,
        'palette'    : clean,
        'categories' : _veg_all_categories(document),
        'palettes'   : document[VEG_KEY_PALETTES],
        'updatedIso' : document[VEG_KEY_UPDATED],
    })


@truevision_user_config_api.route('/api/truevision/user-config/vegetation-palettes/delete', methods=['POST'])
def vegetation_palettes_delete():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({'error': 'Request body must be a JSON object'}), 400
    palette_id = str(body.get('id') or body.get('Palette__Id') or '').strip()
    if not VEG_PALETTE_ID_RE.match(palette_id):
        return jsonify({'error': f'Invalid palette id "{palette_id}"'}), 400
    try:
        document = _veg_read_document()
        palettes = document[VEG_KEY_PALETTES]
        idx = next((i for i, r in enumerate(palettes) if isinstance(r, dict) and r.get('Palette__Id') == palette_id), -1)
        if idx < 0:
            return jsonify({'error': f'Global palette {palette_id} was not found'}), 404
        removed = palettes.pop(idx)
        archived = dict(removed)
        archived['Palette__RetiredIso'] = _now_iso()
        document[VEG_KEY_RETIRED].append(archived)
        _veg_write_document(document)
    except UNREADABLE_ERRORS as error:
        return jsonify({'error': _unreadable_message(error, VEG_PALETTES_FILE_NAME), 'unreadable': True}), 500
    except Exception as error:
        traceback.print_exc()
        return jsonify({'error': f'Global palette could not be removed: {type(error).__name__}'}), 500
    return jsonify({
        'status'     : 'ok',
        'removed'    : palette_id,
        'categories' : _veg_all_categories(document),
        'palettes'   : document[VEG_KEY_PALETTES],
        'updatedIso' : document[VEG_KEY_UPDATED],
    })

# endregion -------------------------------------------------------------------
