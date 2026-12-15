#!/usr/bin/env python3
# =============================================================================
# TRUEVISION3D - TEST - USER WINDOW LAYOUT API
# =============================================================================
#
# FILE       : Na__Test__UserWindowLayoutApi__.test.py
# MODULE     : UserWindowLayoutApiTest
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Prove the per-machine Dev Window layout config routes, house-style JSON formatting, partial merges, multi-monitor coordinates, and broken-file protection
# CREATED    : 15-Dec-2026
#
# DESCRIPTION:
# - Drives na-apps/ProjectVision__TrueVisionUserConfig__Api__.py through
#   Flask's test client against a temporary copy of USER_CONFIG_DIR so the
#   real 50__TrueVision__UserConfig folder is never written.
#
# USAGE:
#     python 80__Testing__PrototypeEnvironment/Na__Test__UserWindowLayoutApi__.test.py
#
#   Exit 0 = every check passed. Exit 1 = at least one did not. Needs flask.
#
# =============================================================================

import os
import sys
import json
import shutil
import tempfile

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
NA_APPS    = os.path.abspath(os.path.join(SCRIPT_DIR, '..', '..'))
sys.path.insert(0, NA_APPS)

import ProjectVision__TrueVisionUserConfig__Api__ as api          # noqa: E402
from flask import Flask                                            # noqa: E402

ROUTE = '/api/truevision/user-config/window-layout'
failed = 0


def check(name, passed, detail=''):
    global failed
    if not passed:
        failed += 1
    print(('  PASS  ' if passed else '  FAIL  ') + name + (('   ' + str(detail)) if (detail and not passed) else ''))


print('\nTrueVision3D - per-machine window layout api\n')

real_dir = api.USER_CONFIG_DIR
temp_dir = tempfile.mkdtemp(prefix='na_window_layout_api_')
api.USER_CONFIG_DIR = temp_dir

app = Flask(__name__)
app.register_blueprint(api.truevision_user_config_api)
client = app.test_client()

try:
    host = api.machine_name()
    expected_file = api.window_layout_file_name(host)
    file_path = os.path.join(temp_dir, expected_file)

    # 1. Initial read before any window saved
    res = client.get(ROUTE)
    body = res.get_json()
    check('initial read returns null document when file does not exist yet',
          res.status_code == 200 and body.get('writable') is True and body.get('document') is None and body.get('fileName') == expected_file,
          body)

    # 2. Save multi-monitor bounds (negative left coordinate for Left monitor)
    res = client.post(ROUTE, json={
        'windowKey': 'SceneEnvironment',
        'poppedOut': True,
        'bounds': {'left': -1920, 'top': 40, 'width': 520, 'height': 860}
    })
    body = res.get_json()
    check('creates per-machine file with negative multi-screen left coordinate',
          res.status_code == 200 and os.path.isfile(file_path) and body['entry']['Window__LeftPx'] == -1920 and body['entry']['Window__PoppedOut'] is True,
          body)

    raw_text = open(file_path, encoding='utf-8').read()
    parsed = json.loads(raw_text)
    check('written file round-trips through dump_house_style byte for byte',
          api.dump_house_style(parsed) == raw_text)
    check('top-level keys match Adam house style',
          set(parsed.keys()) == {api.WINDOW_LAYOUT_KEY_META, api.WINDOW_LAYOUT_KEY_UPD, api.WINDOW_LAYOUT_KEY_WINS},
          list(parsed.keys()))

    # 3. Partial merge: changing poppedOut preserves previously saved bounds
    res = client.post(ROUTE, json={'windowKey': 'SceneEnvironment', 'poppedOut': False})
    body = res.get_json()
    check('partial poppedOut update keeps existing screen bounds',
          res.status_code == 200 and body['entry']['Window__PoppedOut'] is False and body['entry']['Window__LeftPx'] == -1920 and body['entry']['Window__WidthPx'] == 520,
          body)

    # 4. Second window key merges without disturbing first
    res = client.post(ROUTE, json={
        'windowKey': 'FloorPlans',
        'bounds': {'left': 1940, 'top': 60, 'width': 460, 'height': 840}
    })
    body = res.get_json()
    wins = body['document'][api.WINDOW_LAYOUT_KEY_WINS]
    check('second window merges cleanly alongside first window',
          res.status_code == 200 and 'SceneEnvironment' in wins and 'FloorPlans' in wins and wins['FloorPlans']['Window__LeftPx'] == 1940,
          list(wins.keys()))

    # 5. Read back after writes
    res = client.get(ROUTE)
    body = res.get_json()
    check('read back returns both saved windows',
          res.status_code == 200 and len(body['document'][api.WINDOW_LAYOUT_KEY_WINS]) == 2,
          body)

    # 6. Validation refusals
    check('refuses invalid windowKey',
          client.post(ROUTE, json={'windowKey': '../evil', 'poppedOut': True}).status_code == 400)
    check('refuses bounds smaller than minimum 320px',
          client.post(ROUTE, json={'windowKey': 'Elevations', 'bounds': {'left': 0, 'top': 0, 'width': 100, 'height': 500}}).status_code == 400)
    check('refuses empty payload without bounds or poppedOut',
          client.post(ROUTE, json={'windowKey': 'Elevations'}).status_code == 400)

    # 7. Broken JSON on disk is never overwritten
    broken = '{ "TrueVision__WindowLayout__Meta": '
    with open(file_path, 'w', encoding='utf-8') as f:
        f.write(broken)
    res_get = client.get(ROUTE)
    res_post = client.post(ROUTE, json={'windowKey': 'CrossSections', 'poppedOut': True})
    check('broken file returns 500 unreadable and is not overwritten',
          res_get.status_code == 500 and res_get.get_json().get('unreadable') is True
          and res_post.status_code == 500 and open(file_path, encoding='utf-8').read() == broken)

finally:
    api.USER_CONFIG_DIR = real_dir
    shutil.rmtree(temp_dir, ignore_errors=True)

print('\n  RESULT:', 'PASS' if failed == 0 else f'FAIL ({failed})')
sys.exit(0 if failed == 0 else 1)
