#!/usr/bin/env python3
# =============================================================================
# TRUEVISION3D - TEST - GLOBAL VEGETATION PALETTES API
# =============================================================================
#
# FILE       : Na__Test__UserVegetationPalettesApi__.test.py
# MODULE     : UserVegetationPalettesApiTest
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Prove the global vegetation palettes routes, auto-seeding from
#              standard palettes, custom category persistence, house-style JSON
#              formatting, retirement without ID reuse, validation, and broken-file
#              protection
# CREATED    : 15-Dec-2026
#
# DESCRIPTION:
# - Drives na-apps/ProjectVision__TrueVisionUserConfig__Api__.py through
#   Flask's test client against a temporary copy of USER_CONFIG_DIR so the
#   real 50__TrueVision__UserConfig folder is never written.
#
# USAGE:
#     python 80__Testing__PrototypeEnvironment/Na__Test__UserVegetationPalettesApi__.test.py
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

ROUTE_READ   = '/api/truevision/user-config/vegetation-palettes'
ROUTE_SAVE   = '/api/truevision/user-config/vegetation-palettes/save'
ROUTE_DELETE = '/api/truevision/user-config/vegetation-palettes/delete'
failed = 0


def check(name, passed, detail=''):
    global failed
    if not passed:
        failed += 1
    print(('  PASS  ' if passed else '  FAIL  ') + name + (('   ' + str(detail)) if (detail and not passed) else ''))


print('\nTrueVision3D - global vegetation palettes api\n')

real_dir = api.USER_CONFIG_DIR
temp_dir = tempfile.mkdtemp(prefix='na_veg_palettes_api_')
api.USER_CONFIG_DIR = temp_dir

app = Flask(__name__)
app.register_blueprint(api.truevision_user_config_api)
client = app.test_client()

try:
    file_path = os.path.join(temp_dir, api.VEG_PALETTES_FILE_NAME)

    # 1. Initial read auto-seeds the 13 standard palettes when file is absent
    res  = client.get(ROUTE_READ)
    body = res.get_json()
    pals = body.get('palettes') or []
    cats = body.get('categories') or []
    check('initial read auto-seeds 13 standard palettes and starter categories',
          res.status_code == 200 and body.get('writable') is True and len(pals) == 13 and 'Shrubs' in cats and 'Wall Vines' in cats and 'Small Shrubs' not in cats and 'Medium Shrubs' not in cats and 'Mixed Borders' in cats,
          body)

    # 2. Save a brand-new global palette into a custom category with brush settings and per-item scale
    res = client.post(ROUTE_SAVE, json={
        'palette': {
            'Palette__Name'                   : 'Orchard Meadow Edge',
            'Palette__Category'               : 'Orchard Borders',
            'Palette__Description'            : 'Fruit trees with arching grass underplanting.',
            'Palette__PlantScale'             : 0.95,
            'Palette__SpacingMm'              : 1400,
            'Palette__BrushDensityPerSquareM' : 1.25,
            'Palette__BrushMinSpacingMm'      : 900,
            'Palette__Items'                  : [
                {'Item__AssetId': 'VVL_07_0001', 'Item__Weight': 40, 'Item__PlantScale': 0.85},
                {'Item__AssetId': 'VVL_07_3001', 'Item__Weight': 60}
            ]
        }
    })
    body = res.get_json()
    saved = body.get('palette') or {}
    check('creates VVP_0014 in custom category with brush settings and per-item scale',
          res.status_code == 200 and body.get('created') is True and saved.get('Palette__Id') == 'VVP_0014'
          and saved.get('Palette__Category') == 'Orchard Borders'
          and saved.get('Palette__BrushDensityPerSquareM') == 1.25
          and saved.get('Palette__BrushMinSpacingMm') == 900
          and saved['Palette__Items'][0].get('Item__PlantScale') == 0.85
          and 'Orchard Borders' in (body.get('categories') or []),
          body)

    raw_text = open(file_path, encoding='utf-8').read()
    parsed   = json.loads(raw_text)
    check('written file round-trips through _veg_dump_house_style byte for byte',
          api._veg_dump_house_style(parsed) == raw_text)

    # 3. Update VVP_0014 in place
    res = client.post(ROUTE_SAVE, json={
        'palette': {
            'Palette__Id'         : 'VVP_0014',
            'Palette__Name'       : 'Orchard Meadow Edge (Updated)',
            'Palette__Category'   : 'Trees',
            'Palette__PlantScale' : 1.1,
            'Palette__SpacingMm'  : 1600,
            'Palette__Items'      : [
                {'Item__AssetId': 'VVL_07_0001', 'Item__Weight': 50},
                {'Item__AssetId': 'VVL_07_0011', 'Item__Weight': 50}
            ]
        }
    })
    body = res.get_json()
    check('updates VVP_0014 in place without changing count',
          res.status_code == 200 and body.get('created') is False and len(body.get('palettes') or []) == 14
          and body['palette']['Palette__Name'] == 'Orchard Meadow Edge (Updated)'
          and body['palette']['Palette__Category'] == 'Trees',
          body)

    # 4. Retire VVP_0014 and verify ID is never reused (next created must be VVP_0015)
    res  = client.post(ROUTE_DELETE, json={'id': 'VVP_0014'})
    body = res.get_json()
    check('retires VVP_0014 from active list into retired archive',
          res.status_code == 200 and body.get('removed') == 'VVP_0014' and len(body.get('palettes') or []) == 13,
          body)

    res  = client.post(ROUTE_SAVE, json={
        'palette': {
            'Palette__Name'     : 'Formal Boxwood Edge',
            'Palette__Category' : 'Topiary & Accents',
            'Palette__Items'    : [{'Item__AssetId': 'VVL_07_2001', 'Item__Weight': 100}]
        }
    })
    body = res.get_json()
    check('retired id VVP_0014 is never reused (next id is VVP_0015)',
          res.status_code == 200 and body.get('created') is True and body['palette']['Palette__Id'] == 'VVP_0015',
          body)

    # 5. Validation and 404 refusals
    check('refuses palette with blank name',
          client.post(ROUTE_SAVE, json={'palette': {'Palette__Name': '   ', 'Palette__Items': [{'Item__AssetId': 'VVL_07_2001', 'Item__Weight': 10}]}}).status_code == 400)
    check('refuses palette with empty items',
          client.post(ROUTE_SAVE, json={'palette': {'Palette__Name': 'Empty', 'Palette__Items': []}}).status_code == 400)
    check('refuses palette with invalid asset id',
          client.post(ROUTE_SAVE, json={'palette': {'Palette__Name': 'Bad', 'Palette__Items': [{'Item__AssetId': '../bad', 'Item__Weight': 10}]}}).status_code == 400)
    check('refuses deleting unknown palette id with 404',
          client.post(ROUTE_DELETE, json={'id': 'VVP_9999'}).status_code == 404)

    # 6. Broken JSON protection (500 unreadable)
    with open(file_path, 'w', encoding='utf-8') as handle:
        handle.write('{broken json')
    res = client.get(ROUTE_READ)
    check('unreadable file returns 500 with unreadable: true',
          res.status_code == 500 and (res.get_json() or {}).get('unreadable') is True,
          res.get_json())

finally:
    api.USER_CONFIG_DIR = real_dir
    shutil.rmtree(temp_dir, ignore_errors=True)

print(f'\nResult: {"PASS" if failed == 0 else f"FAIL ({failed} failed)"}\n')
sys.exit(0 if failed == 0 else 1)
