#!/usr/bin/env python3
# =============================================================================
# NOBLE ARCHITECTURE - CLOUDFLARE R2 MODEL SYNC UTILITY
# =============================================================================
#
# FILE       : CloudflareR2__ModelSync__Main__.py
# NAMESPACE  : ProjectVision
# MODULE     : Cloudflare R2 Model Sync
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Sync GLB model files and project data to Cloudflare R2 bucket
# CREATED    : 27-Feb-2026
#
# DESCRIPTION:
# - Scans na-project-portal/{year}-Projects/ for TrueVision model groups
# - Each subfolder under 30__TrueVision__AppContent/ is a model group
# - Uploads .glb files to Cloudflare R2 via boto3 (S3-compatible API)
# - Also uploads TrueVision__ProjectData__.json and TrueVision__DrawingNotes__.json for each project
# - Uses incremental sync (HEAD check, date comparison, skip/new/update)
# - Mirrors the GLBs: a GLB on R2 under a project's TrueVision folder that the
#   local folders no longer hold is deleted, once every upload has landed
# - Dry-run preview then yes/no confirmation before uploading
# - Colourful console output using ANSI escape codes
# - GLB purge mode: delete all GLB files from R2 for a given project
#
# USAGE:
#   python CloudflareR2__ModelSync__Main__.py
#   python CloudflareR2__ModelSync__Main__.py --dry-run-only
#   python CloudflareR2__ModelSync__Main__.py --project NP03__AshnessClose
#   python CloudflareR2__ModelSync__Main__.py --purge RB05
#   python CloudflareR2__ModelSync__Main__.py --instructions
#
# =============================================================================

import os
import sys
import re
import json
import argparse
import ctypes
import boto3
from pathlib import Path
from datetime import datetime, timezone
from typing import List, Dict, Tuple, Optional
from urllib.parse import unquote
from dotenv import load_dotenv
from botocore.exceptions import ClientError, NoCredentialsError

from ProjectVision__FileWriter__ import write_bytes_file


# -----------------------------------------------------------------------------
# REGION | Windows Console Initialisation
# -----------------------------------------------------------------------------

def _enable_windows_ansi():
    """Enable ANSI escape code processing on Windows 10+ consoles."""
    if sys.platform != 'win32':
        return
    try:
        kernel32 = ctypes.windll.kernel32
        STD_OUTPUT_HANDLE = -11
        ENABLE_VIRTUAL_TERMINAL_PROCESSING = 0x0004
        handle = kernel32.GetStdHandle(STD_OUTPUT_HANDLE)
        mode = ctypes.c_ulong()
        kernel32.GetConsoleMode(handle, ctypes.byref(mode))
        kernel32.SetConsoleMode(handle, mode.value | ENABLE_VIRTUAL_TERMINAL_PROCESSING)
    except Exception:
        pass

_enable_windows_ansi()

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Module Constants and Configuration
# -----------------------------------------------------------------------------

    # MODULE CONSTANTS | Paths and Prefixes
    # ------------------------------------------------------------
SCRIPT_DIR                         = Path(__file__).parent
REPO_ROOT                          = SCRIPT_DIR.parent.parent
PORTAL_ROOT                        = REPO_ROOT / 'na-project-portal'
R2_BASE_PREFIX                     = 'NaProjectPortal'
CDN_BASE_URL                       = 'https://cdn.noble-architecture.com'
ENV_FILE_PATH                      = 'API__Cloudflare/Token__CloudflareR2.env'
    # ------------------------------------------------------------

    # MODULE CONSTANTS | Folder Patterns
    # ------------------------------------------------------------
YEAR_FOLDER_PATTERN                = re.compile(r'^(\d{2})-Projects$')
PROJECT_DIR_PATTERN                = re.compile(r'^([A-Z]{2}[0-9]{2})(?:__|_-_)(.+)$')
PROJECT_CODE_PATTERN               = re.compile(r'^[A-Z]{2}\d{2}$', re.IGNORECASE)
TRUEVISION_CONTENT_FOLDER          = '30__TrueVision__AppContent'
SITEPLAN_FOLDER_NAME               = 'SitePlan__DrawingData'                      # Site plan store: GLBs + manifest, never a design phase
SITEPLAN_FOLDER_PREFIX             = 'SitePlan__DrawingData'                      # Every site plan folder starts with this - __Existing, __Proposed, or the original name
SITEPLAN_MANIFEST_FILENAME         = 'TrueVision__SitePlanData__Manifest__.json'
POINTCLOUD_FOLDER_NAME             = 'PointCloud__ViewportData'                   # Point cloud store (GLB Builder 2.11+): WebP tiles + manifests, never a design phase
POINTCLOUD_MANIFEST_FILENAME       = 'TrueVision__PointCloudData__Manifest__.json'
POINTCLOUD_FILE_PATTERN            = re.compile(r'^.+\.(webp|json)$', re.IGNORECASE)
SCENESYNC_FOLDER_NAME              = 'SceneSync__SketchUpSceneData'               # Scene Sync store (GLB Builder 2.12+): manifest + optional synced carousel thumbnails
SCENESYNC_MANIFEST_FILENAME        = 'TrueVision__SceneSyncData__Manifest__.json'
SCENESYNC_THUMBNAIL_PATTERN        = re.compile(r'^sus_[0-9a-f]{8,32}\.(webp|jpg|jpeg|png)$', re.IGNORECASE)
PLANVISION_CONTENT_FOLDER          = '20__PlanVision__AppContent'
GLB_FILE_PATTERN                   = re.compile(r'^.+\.glb$', re.IGNORECASE)
PLANVISION_FILE_PATTERN            = re.compile(r'^.+\.(png|pdf|json)$', re.IGNORECASE)
DAS_FOLDER_PATTERN                 = re.compile(r'^\d{2}__DesignState?ment$', re.IGNORECASE)
DAS_FILE_PATTERN                   = re.compile(r'^.+\.(png|jpg|jpeg|webp|svg|gif|pdf|md|html|json)$', re.IGNORECASE)
JSON_PROJECT_DATA_FILENAME         = 'TrueVision__ProjectData__.json'
JSON_DRAWING_NOTES_FILENAME        = 'TrueVision__DrawingNotes__.json'
JSON_DRAWING_NOTES_LEGACY_FILENAME = 'TrueVision__ProjectSpecification__.json'
JSON_DRAWING_NOTES_STAMP_KEY       = 'ProjectSpecification__UpdatedIso'
PLANVISION_DATA_FILENAME           = 'PlanVision__ProjectData__.json'
MASTER_PROJECT_INDEX_PATH          = SCRIPT_DIR / '05__AppData' / 'ProjectVision__MasterProjectIndex__Core__.json'
SKIP_FOLDER_PREFIXES               = ('.', '00__')
    # ------------------------------------------------------------

    # MODULE CONSTANTS | TrueVision Dev-Owned Project Data Keys
    # ------------------------------------------------------------
    # These keys are written live to R2 by the TrueVision Dev menu
    # (Save Camera, Orbit Max, Navigation Modes, Presentation Scenes,
    # Project Lighting), by the drawings save (the drawings, the drawing
    # register, section cuts), by Save Vegetation and Save Entourage (the
    # placed plants and people) and by Save Annotations (notes pinned to the
    # model and drawn volumes). The build pipeline must NEVER clobber them:
    # when re-uploading the project data JSON, the existing R2 values for
    # these keys are preserved (overlaid back onto the freshly built local
    # document). Keep this list in sync with TRUEVISION_DEV_OWNED_KEYS in
    # ProjectVision__BuildScript__.py and Na__DevSavedKeys in
    # 30__TrueVision__CoreAppCode/.../Na__AppFlow__LoadingSequence.js
DEV_OWNED_PROJECT_DATA_KEYS        = (
    'PresentationMode__SavedCameraScenes',     # <-- Saved camera scenes (Presentation Mode)
    'Navmode__EnabledModes',                   # <-- Walk / Fly enable flags
    'Navmode__OrbitMaxDistanceMm',             # <-- Per-project orbit zoom cap
    'RenderEffect__AssetCullDistanceMm',       # <-- Per-project furniture / decor cull distance
    'Navmode__FovOverrides',                   # <-- Per-project Orbit/Walk/Fly default FOV overrides
    'Camera__DefaultPosition',                 # <-- Saved camera position / rotation / FOV
    'OrbitHelperCube__Position',               # <-- Saved orbit target
    'LayoutEditor__DrawingsData',              # <-- Floor plans, elevations and Layout Editor sheets (TrueVision v2.21.0+)
    'SceneLighting__ProjectOverrides',         # <-- The project's own sun and fill, Dev Tools > Project Lighting (TrueVision v2.184.0)
    'LayoutEditor__DrawingRegister',           # <-- The drawing register: numbering and revisions, saved with the drawings
    'CrossSection__SceneData',                 # <-- Section cuts by scene, saved with the drawings
    'Vegetation__SceneData',                   # <-- Linework plants, Save Vegetation (TrueVision v2.185.0)
    'Entourage__SceneData',                    # <-- Camera-facing people, Save Entourage (TrueVision v2.185.0)
    'Annotations__SceneData',                  # <-- Notes pinned to the model and drawn volumes, Save Annotations (TrueVision v2.190.21)
)

    # MODULE CONSTANTS | Dev-Owned Keys That Are Absent at Their Default
    # ------------------------------------------------------------
    # A TrueVision Dev Tools reset deletes these keys from the R2 copy
    # (Na__CfApi__DeleteProjectKeys) rather than writing a default. So when
    # R2 holds the project data but not one of these keys, the reset stands:
    # the key is dropped from the upload (and so from the local mirror), or
    # the local copy's older value would go back up and undo the reset.
    # Keep in sync with Na__DevKeysAbsentAtDefault in
    # 30__TrueVision__CoreAppCode/.../Na__AppFlow__LoadingSequence.js
DEV_OWNED_KEYS_ABSENT_AT_DEFAULT   = (
    'Navmode__OrbitMaxDistanceMm',             # <-- Orbit Max Zoom Radius, Reset
    'RenderEffect__AssetCullDistanceMm',       # <-- Asset Cull Distance, Reset
    'Navmode__FovOverrides',                   # <-- Default View FOVs, Reset
    'SceneLighting__ProjectOverrides',         # <-- Project Lighting, back to the app default
    'Vegetation__SceneData',                   # <-- Remove All Vegetation (TrueVision v2.185.0)
    'Entourage__SceneData',                    # <-- Remove All Entourage (TrueVision v2.185.0)
)
    # ------------------------------------------------------------

    # MODULE CONSTANTS | Content Types
    # ------------------------------------------------------------
CONTENT_TYPE_GLB                   = 'model/gltf-binary'
CONTENT_TYPE_JSON                  = 'application/json'
CONTENT_TYPE_PNG                   = 'image/png'
CONTENT_TYPE_PDF                   = 'application/pdf'
    # ------------------------------------------------------------

    # MODULE CONSTANTS | Console Colour Codes
    # ------------------------------------------------------------
C_RESET                            = '\033[0m'
C_GREEN                            = '\033[92m'
C_YELLOW                           = '\033[93m'
C_BLUE                             = '\033[94m'
C_CYAN                             = '\033[96m'
C_RED                              = '\033[91m'
C_MAGENTA                          = '\033[95m'
C_BOLD                             = '\033[1m'
C_DIM                              = '\033[2m'
    # ------------------------------------------------------------

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Environment and Credentials
# -----------------------------------------------------------------------------

    # FUNCTION | Load R2 Credentials from .env File
    # ------------------------------------------------------------
def load_r2_credentials() -> Tuple[bool, Optional[Dict[str, str]]]:
    """Load Cloudflare R2 credentials from the API__Cloudflare .env file."""
    env_path = SCRIPT_DIR / ENV_FILE_PATH

    if not env_path.exists():
        print(f"{C_RED}[ERROR] Credentials file not found: {env_path}{C_RESET}")
        print(f"{C_YELLOW}        Create it from the template in API__Cloudflare/{C_RESET}")
        return False, None

    load_dotenv(env_path)

    credentials = {
        'access_key_id'     : os.getenv('R2_ACCESS_KEY_ID'),
        'secret_access_key' : os.getenv('R2_SECRET_ACCESS_KEY'),
        'bucket_name'       : os.getenv('R2_BUCKET_NAME'),
        'endpoint'          : os.getenv('R2_ENDPOINT'),
    }

    missing = [k for k, v in credentials.items() if not v or v.startswith('your_')]
    if missing:
        print(f"{C_RED}[ERROR] Missing or placeholder credentials: {', '.join(missing)}{C_RESET}")
        return False, None

    return True, credentials
    # ------------------------------------------------------------

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | R2 Client Operations
# -----------------------------------------------------------------------------

    # FUNCTION | Create boto3 S3-Compatible Client for R2
    # ------------------------------------------------------------
def create_r2_client(credentials: Dict[str, str]) -> Optional[boto3.client]:
    """Create a boto3 S3-compatible client for Cloudflare R2."""
    try:
        s3_client = boto3.client(
            's3',
            endpoint_url          = credentials['endpoint'],
            aws_access_key_id     = credentials['access_key_id'],
            aws_secret_access_key = credentials['secret_access_key'],
            region_name           = 'auto',
        )
        return s3_client
    except Exception as error:
        print(f"{C_RED}[ERROR] Failed to create R2 client: {error}{C_RESET}")
        return None
    # ------------------------------------------------------------


    # FUNCTION | Check if File Exists in R2 and Return Size + LastModified
    # ------------------------------------------------------------
def check_r2_file(s3_client, bucket_name: str, key: str) -> Tuple[bool, Optional[int], Optional[datetime]]:
    """HEAD request to check if a file exists in R2 and get its size and last modified date."""
    try:
        response = s3_client.head_object(Bucket=bucket_name, Key=key)
        return True, response['ContentLength'], response['LastModified']
    except ClientError as error:
        error_code = error.response['Error']['Code']
        if error_code in ('404', '400', '403'):
            return False, None, None
        print(f"{C_RED}[ERROR] HEAD check failed for {key}: {error}{C_RESET}")
        return False, None, None
    # ------------------------------------------------------------


    # FUNCTION | Upload a Single File to R2
    # ------------------------------------------------------------
def upload_to_r2(s3_client, bucket_name: str, local_path: Path, key: str, content_type: str) -> bool:
    """Upload a file to Cloudflare R2 with the specified content type."""
    try:
        s3_client.upload_file(
            str(local_path),
            bucket_name,
            key,
            ExtraArgs={'ContentType': content_type},
        )
        return True
    except FileNotFoundError:
        print(f"{C_RED}[ERROR] Local file not found: {local_path}{C_RESET}")
        sys.stdout.flush()
        return False
    except Exception as error:
        print(f"{C_RED}[ERROR] Upload failed for {key}: {type(error).__name__}: {error}{C_RESET}")
        sys.stdout.flush()
        return False
    # ------------------------------------------------------------


    # FUNCTION | Upload Raw Bytes to R2 (Used for Merged JSON Payloads)
    # ------------------------------------------------------------
def upload_bytes_to_r2(s3_client, bucket_name: str, data_bytes: bytes, key: str, content_type: str) -> bool:
    """Upload an in-memory byte payload to Cloudflare R2 (used for merged project data)."""
    try:
        s3_client.put_object(
            Bucket      = bucket_name,
            Key         = key,
            Body        = data_bytes,
            ContentType = content_type,
        )
        return True
    except Exception as error:
        print(f"{C_RED}[ERROR] Upload (bytes) failed for {key}: {type(error).__name__}: {error}{C_RESET}")
        sys.stdout.flush()
        return False
    # ------------------------------------------------------------


    # FUNCTION | Fetch and Parse an Existing JSON Object from R2
    # ------------------------------------------------------------
def fetch_r2_json(s3_client, bucket_name: str, key: str) -> Optional[Dict]:
    """GET an object from R2 and parse it as JSON. Returns None if absent or unparseable."""
    try:
        response = s3_client.get_object(Bucket=bucket_name, Key=key)
        body     = response['Body'].read()
        return json.loads(body.decode('utf-8'))
    except ClientError as error:
        error_code = error.response['Error']['Code']
        if error_code in ('NoSuchKey', '404', '400', '403'):
            return None
        print(f"{C_YELLOW}[WARNING] Could not read existing R2 JSON {key}: {error}{C_RESET}")
        return None
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        print(f"{C_YELLOW}[WARNING] Existing R2 JSON {key} is not valid JSON: {error}{C_RESET}")
        return None
    except Exception as error:
        print(f"{C_YELLOW}[WARNING] Unexpected error reading R2 JSON {key}: {error}{C_RESET}")
        return None
    # ------------------------------------------------------------

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Project and File Discovery
# -----------------------------------------------------------------------------

    # FUNCTION | Discover Year Folders in Portal Root
    # ------------------------------------------------------------
def discover_year_folders(portal_root: Path) -> List[Tuple[str, Path]]:
    """Find all {NN}-Projects directories in the portal root."""
    year_folders = []
    if not portal_root.is_dir():
        return year_folders

    for item in sorted(portal_root.iterdir()):
        if item.is_dir():
            match = YEAR_FOLDER_PATTERN.match(item.name)
            if match:
                year_folders.append((match.group(1), item))

    return year_folders
    # ------------------------------------------------------------


    # FUNCTION | Discover Projects Within a Year Folder
    # ------------------------------------------------------------
def discover_projects(year_path: Path) -> List[Dict]:
    """Find all valid project directories within a year folder."""
    projects = []
    if not year_path.is_dir():
        return projects

    for item in sorted(year_path.iterdir()):
        if not item.is_dir():
            continue
        match = PROJECT_DIR_PATTERN.match(item.name)
        if not match:
            continue

        project_code = match.group(1)
        project_name = match.group(2)

        projects.append({
            'project_code'   : project_code,
            'project_name'   : project_name,
            'project_folder' : item.name,
            'project_path'   : item,
        })

    return projects
    # ------------------------------------------------------------


    # FUNCTION | Discover Model Groups Under TrueVision Content
    # ------------------------------------------------------------
def discover_model_groups(project_path: Path) -> List[Dict]:
    """Find all model group subfolders under 30__TrueVision__AppContent/."""
    tv_content_path = project_path / TRUEVISION_CONTENT_FOLDER
    groups = []

    if not tv_content_path.is_dir():
        return groups

    for item in sorted(tv_content_path.iterdir()):
        if not item.is_dir():
            continue
        if item.name.startswith('.') or item.name.startswith('00__'):
            continue
        if item.name.startswith(POINTCLOUD_FOLDER_NAME):
            continue                                                     # <-- The point cloud store syncs on its own (discover_pointcloud_files)
        if item.name.startswith(SCENESYNC_FOLDER_NAME):
            continue                                                     # <-- So does the Scene Sync store (discover_scenesync_files)

        glb_files = sorted([
            f.name for f in item.iterdir()
            if f.is_file() and GLB_FILE_PATTERN.match(f.name)
        ])

        if glb_files:
            extra_files = []
            if item.name.startswith(SITEPLAN_FOLDER_PREFIX) and (item / SITEPLAN_MANIFEST_FILENAME).is_file():
                extra_files.append(SITEPLAN_MANIFEST_FILENAME)          # <-- The site plan manifest travels with its GLBs
            groups.append({
                'group_id'    : item.name,
                'group_path'  : item,
                'glb_files'   : glb_files,
                'extra_files' : extra_files,
            })

    return groups
    # ------------------------------------------------------------


    # FUNCTION | Parse Model Group Folder Name into Label
    # ------------------------------------------------------------
def parse_group_label(group_id: str) -> str:
    """Convert a folder name like DesignPhase01__ConceptDesign__ExistingBuilding to a label."""
    parts = group_id.split('__')
    if len(parts) >= 2:
        label_parts = parts[1:]
        label = ' - '.join(label_parts)
    else:
        label = group_id

    label = re.sub(r'([a-z])([A-Z])', r'\1 \2', label)
    return label
    # ------------------------------------------------------------


    # FUNCTION | Discover PlanVision Content Files Recursively
    # ------------------------------------------------------------
def discover_planvision_content(project_path: Path, das_only: bool = False) -> List[Dict]:
    """Walk 20__PlanVision__AppContent/ and collect all syncable content files.

    Standard folders sync PNG, PDF, and JSON files. Design & Access Statement
    folders (NN__DesignStatment) use the wider DAS pattern so markdown, HTML,
    and all statement image formats mirror to R2 exactly as they sit locally.
    With das_only=True only statement-folder files plus the PlanVision project
    data JSON (which carries the design-access-statement object) are returned.
    """
    pv_content_path = project_path / PLANVISION_CONTENT_FOLDER
    files = []

    if not pv_content_path.is_dir():
        return files

    for root_path, dirs, filenames in os.walk(pv_content_path):
        dirs[:] = [d for d in dirs if not any(d.startswith(p) for p in SKIP_FOLDER_PREFIXES)]
        root          = Path(root_path)
        relative_root = root.relative_to(pv_content_path)
        in_das_folder = any(DAS_FOLDER_PATTERN.match(part) for part in relative_root.parts)

        for fname in sorted(filenames):
            file_pattern = DAS_FILE_PATTERN if in_das_folder else PLANVISION_FILE_PATTERN
            if not file_pattern.match(fname):
                continue
            if das_only and not in_das_folder and fname != PLANVISION_DATA_FILENAME:
                continue                                                 # <-- DAS-only mode still syncs the PV data JSON

            local_path = root / fname
            relative   = local_path.relative_to(pv_content_path)

            files.append({
                'local_path'    : local_path,
                'relative_path' : relative,
                'filename'      : fname,
            })

    return files
    # ------------------------------------------------------------

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | File Sync Logic
# -----------------------------------------------------------------------------

    # FUNCTION | Build R2 Key from Local Path
    # ------------------------------------------------------------
def build_r2_key(year_folder_name: str, project_folder: str, content_folder: str, subfolder: str, filename: str) -> str:
    """Construct the R2 object key mirroring the local folder structure."""
    return f"{R2_BASE_PREFIX}/{year_folder_name}/{project_folder}/{content_folder}/{subfolder}/{filename}"
    # ------------------------------------------------------------


    # FUNCTION | Build R2 Key for PlanVision Content File
    # ------------------------------------------------------------
def build_r2_key_planvision(year_folder_name: str, project_folder: str, relative_path: Path) -> str:
    """Construct the R2 key for a PlanVision content file."""
    rel_posix = relative_path.as_posix()
    return f"{R2_BASE_PREFIX}/{year_folder_name}/{project_folder}/{PLANVISION_CONTENT_FOLDER}/{rel_posix}"
    # ------------------------------------------------------------


    # FUNCTION | Build R2 Key for Project Data JSON
    # ------------------------------------------------------------
def build_r2_key_project_data(year_folder_name: str, project_folder: str) -> str:
    """Construct the R2 key for TrueVision__ProjectData__.json."""
    return f"{R2_BASE_PREFIX}/{year_folder_name}/{project_folder}/{TRUEVISION_CONTENT_FOLDER}/{JSON_PROJECT_DATA_FILENAME}"
    # ------------------------------------------------------------


    # FUNCTION | Build R2 Key for Drawing Notes JSON
    # ------------------------------------------------------------
def build_r2_key_drawing_notes(year_folder_name: str, project_folder: str, filename: str) -> str:
    """Construct the R2 key for a drawing-notes sibling beside the project data."""
    return f"{R2_BASE_PREFIX}/{year_folder_name}/{project_folder}/{TRUEVISION_CONTENT_FOLDER}/{filename}"
    # ------------------------------------------------------------


    # HELPER FUNCTION | Format File Size for Display
    # ------------------------------------------------------------
def format_size(size_bytes: int) -> str:
    """Format file size in human-readable format."""
    if size_bytes < 1024:
        return f"{size_bytes} B"
    elif size_bytes < 1024 * 1024:
        return f"{size_bytes / 1024:.1f} KB"
    elif size_bytes < 1024 * 1024 * 1024:
        return f"{size_bytes / (1024 * 1024):.2f} MB"
    else:
        return f"{size_bytes / (1024 * 1024 * 1024):.2f} GB"
    # ------------------------------------------------------------


    # FUNCTION | Determine Upload Action for a Single File
    # ------------------------------------------------------------
def determine_action(s3_client, bucket_name: str, local_path: Path, r2_key: str) -> Tuple[str, str]:
    """Compare local file date to R2 LastModified and return action (new/update/skip) with detail."""
    stat        = local_path.stat()
    local_size  = stat.st_size
    local_mtime = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc)
    exists, remote_size, remote_mtime = check_r2_file(s3_client, bucket_name, r2_key)

    if not exists:
        return 'new', f"NEW ({format_size(local_size)})"
    elif local_mtime > remote_mtime:
        return 'update', (
            f"UPDATE (local {local_mtime:%Y-%m-%d %H:%M} "
            f"vs remote {remote_mtime:%Y-%m-%d %H:%M})"
        )
    else:
        return 'skip', f"SKIP ({format_size(local_size)})"
    # ------------------------------------------------------------


    # FUNCTION | Build the TrueVision Project Data Sync Operation (Dev-Key Safe)
    # ------------------------------------------------------------
def build_project_data_operation(
    s3_client, bucket_name: str,
    year_folder_name: str, project: Dict, project_data_path: Path
) -> Dict:
    """Build the project-data JSON operation, preserving dev-owned keys from R2.

    The freshly built local document supplies model groups, labels, project
    metadata, etc. The existing R2 copy supplies the dev-owned keys (camera,
    orbit, nav modes, presentation scenes) so live Dev-menu edits are never
    overwritten by a build. The op carries pre-merged bytes to upload.
    """
    r2_key      = build_r2_key_project_data(year_folder_name, project['project_folder'])
    remote_json = fetch_r2_json(s3_client, bucket_name, r2_key)

    with open(project_data_path, 'r', encoding='utf-8') as fh:
        local_data = json.load(fh)

    merged        = dict(local_data)
    dev_preserved = []
    dev_reset     = []
    if remote_json:
        for key in DEV_OWNED_PROJECT_DATA_KEYS:
            if key in remote_json:
                merged[key] = remote_json[key]                          # <-- Keep live dev edit from R2
                dev_preserved.append(key)
            elif key in DEV_OWNED_KEYS_ABSENT_AT_DEFAULT and key in merged:
                del merged[key]                                         # <-- Reset to its default on R2: the local copy's older value must not go back up
                dev_reset.append(key)

    merged_bytes = (json.dumps(merged, indent=4, ensure_ascii=False) + '\n').encode('utf-8')

    # Local file is stale whenever the merged document (build + R2 dev keys)
    # differs from what is currently on disk. This lets us mirror live in-app
    # R2 edits back down to the local project data for easy local reading.
    local_out_of_sync = (merged != local_data)                          # <-- Pull R2 dev keys down to local

    if remote_json is None:
        action = 'new'
        detail = f"NEW ({format_size(len(merged_bytes))})"
    elif merged != remote_json:
        action = 'update'
        note   = f" [preserved: {', '.join(dev_preserved)}]" if dev_preserved else ''
        note  += f" [reset on R2, dropped: {', '.join(dev_reset)}]" if dev_reset else ''
        detail = f"UPDATE (local build + R2 dev keys){note}"
    else:
        action = 'skip'
        detail = "SKIP (R2 already current; dev keys intact)"

    return {
        'local_path'        : project_data_path,
        'r2_key'            : r2_key,
        'content_type'      : CONTENT_TYPE_JSON,
        'action'            : action,
        'detail'            : detail,
        'size'              : len(merged_bytes),
        'group_id'          : '__project_data__',
        'filename'          : JSON_PROJECT_DATA_FILENAME,
        'merged_bytes'      : merged_bytes,                             # <-- Upload these bytes, not the raw local file
        'local_out_of_sync' : local_out_of_sync,                        # <-- Mirror merged JSON back to local file
        'dev_preserved'     : dev_preserved,                            # <-- Dev keys pulled from R2 (for logging)
        'dev_reset'         : dev_reset,                                # <-- Dev keys reset to their default on R2 and so dropped (for logging)
    }
    # ------------------------------------------------------------


    # FUNCTION | Mirror R2 Dev-Owned Keys Back into Local Project Data
    # ------------------------------------------------------------
def sync_project_data_to_local(operations: List[Dict]) -> int:
    """Write merged project-data JSON (build + R2 dev keys) back to local disk.

    Keeps the local TrueVision__ProjectData__.json in sync with R2 so a
    developer can read the live in-app config locally. Saving locally does not
    push anything; this is a read-from-R2 convenience mirror only. Returns the
    number of local files updated.
    """
    updated = 0
    for op in operations:
        if op.get('group_id') not in ('__project_data__', '__drawing_notes__'):
            continue
        if not op.get('local_out_of_sync'):
            continue
        merged_bytes = op.get('merged_bytes')
        local_path   = op.get('local_path')
        if merged_bytes is None or local_path is None:
            continue

        try:
            local_path.parent.mkdir(parents=True, exist_ok=True)
            write_bytes_file(local_path, merged_bytes)                  # <-- Temp + rename: a git diff mapping the file cannot block it
            updated += 1
            pulled = op.get('dev_preserved') or []
            reset  = op.get('dev_reset') or []
            note   = f" [pulled: {', '.join(pulled)}]" if pulled else ''
            note  += f" [reset on R2, dropped: {', '.join(reset)}]" if reset else ''   # <-- A SKIP can still drop one here: R2 already reset, the local copy not yet
            label  = 'drawing notes' if op.get('group_id') == '__drawing_notes__' else str(local_path)
            print(f"  {C_GREEN}[LOCAL SYNC] {label}{note}{C_RESET}")
        except OSError as error:
            print(f"  {C_RED}[LOCAL SYNC FAILED] {local_path}: {error}{C_RESET}")

    return updated
    # ------------------------------------------------------------


    # HELPER FUNCTION | ISO Stamp From a Drawing-Notes Document
    # ------------------------------------------------------------
def drawing_notes_stamp(data) -> str:
    """Return ProjectSpecification__UpdatedIso, or empty when the document has none."""
    if not isinstance(data, dict):
        return ''
    value = data.get(JSON_DRAWING_NOTES_STAMP_KEY)
    return value if isinstance(value, str) else ''
    # ------------------------------------------------------------


    # HELPER FUNCTION | Pretty-Print JSON Bytes
    # ------------------------------------------------------------
def dump_json_bytes(data: Dict) -> bytes:
    """Serialise a JSON object the way the local server writes project files."""
    text = json.dumps(data, indent=4, ensure_ascii=False) + '\n'
    return text.encode('utf-8')
    # ------------------------------------------------------------


    # HELPER FUNCTION | Load a Local JSON Object, or None
    # ------------------------------------------------------------
def load_local_json(local_path: Path) -> Optional[Dict]:
    """Read a JSON object from disk. Returns None when the file is absent or unreadable."""
    if not local_path.is_file():
        return None
    try:
        with open(local_path, 'r', encoding='utf-8') as file_handle:
            data = json.load(file_handle)
        return data if isinstance(data, dict) else None
    except (OSError, json.JSONDecodeError, UnicodeDecodeError):
        return None
    # ------------------------------------------------------------


    # FUNCTION | Build the Drawing-Notes Sync Operation (Whole File, No Merge)
    # ------------------------------------------------------------
def build_drawing_notes_operation(
    s3_client, bucket_name: str,
    year_folder_name: str, project: Dict
) -> Optional[Dict]:
    """Keep TrueVision__DrawingNotes__.json in step between disk and R2.

    R2 is the live in-app copy. The local file is the copy an agent can edit.
    The newer ProjectSpecification__UpdatedIso wins. A missing local file is
    seeded from R2, including the previous filename when the new one is absent.
    Returns None when neither copy exists.
    """
    content_dir = project['project_path'] / TRUEVISION_CONTENT_FOLDER
    local_path  = content_dir / JSON_DRAWING_NOTES_FILENAME
    r2_key      = build_r2_key_drawing_notes(year_folder_name, project['project_folder'], JSON_DRAWING_NOTES_FILENAME)
    legacy_key  = build_r2_key_drawing_notes(year_folder_name, project['project_folder'], JSON_DRAWING_NOTES_LEGACY_FILENAME)

    remote = fetch_r2_json(s3_client, bucket_name, r2_key)
    from_legacy = False
    if remote is None:
        remote = fetch_r2_json(s3_client, bucket_name, legacy_key)
        from_legacy = remote is not None

    local = load_local_json(local_path)
    if remote is None and local is None:
        return None

    remote_stamp = drawing_notes_stamp(remote)
    local_stamp  = drawing_notes_stamp(local)

    op = {
        'local_path'        : local_path,
        'r2_key'            : r2_key,
        'content_type'      : CONTENT_TYPE_JSON,
        'filename'          : JSON_DRAWING_NOTES_FILENAME,
        'group_id'          : '__drawing_notes__',
        'action'            : 'skip',
        'detail'            : 'SKIP (drawing notes in sync)',
        'size'              : local_path.stat().st_size if local_path.is_file() else 0,
        'merged_bytes'      : None,
        'local_out_of_sync' : False,
    }

    if local is None and remote is not None:
        remote_bytes = dump_json_bytes(remote)
        op['merged_bytes']      = remote_bytes
        op['local_out_of_sync'] = True
        op['size']              = len(remote_bytes)
        if from_legacy:
            op['action'] = 'new'
            op['detail'] = 'NEW (migrate ProjectSpecification → DrawingNotes on R2 and disk)'
        else:
            op['detail'] = 'LOCAL PULL from R2'
        return op

    if remote is None and local is not None:
        local_bytes = dump_json_bytes(local)
        op['action']       = 'new'
        op['merged_bytes'] = local_bytes
        op['size']         = len(local_bytes)
        op['detail']       = 'NEW (seed R2 from local drawing notes)'
        return op

    if local_stamp and remote_stamp and local_stamp > remote_stamp:
        local_bytes = dump_json_bytes(local)
        op['action']       = 'update'
        op['merged_bytes'] = local_bytes
        op['size']         = len(local_bytes)
        op['detail']       = 'UPDATE (local drawing notes newer)'
        return op

    if remote_stamp and local_stamp and remote_stamp > local_stamp:
        remote_bytes = dump_json_bytes(remote)
        op['merged_bytes']      = remote_bytes
        op['local_out_of_sync'] = True
        op['size']              = len(remote_bytes)
        op['detail']            = 'LOCAL PULL from R2 (cloud drawing notes newer)'
        return op

    if from_legacy:
        remote_bytes = dump_json_bytes(remote)
        op['action']       = 'new'
        op['merged_bytes'] = remote_bytes
        op['size']         = len(remote_bytes)
        op['detail']       = 'NEW (migrate ProjectSpecification → DrawingNotes on R2)'
        return op

    return op
    # ------------------------------------------------------------


    # FUNCTION | Collect All Sync Operations for a Project
    # ------------------------------------------------------------
def collect_sync_operations(
    s3_client, bucket_name: str,
    year_folder_name: str, project: Dict, model_groups: List[Dict],
    project_data_path: Optional[Path]
) -> List[Dict]:
    """Build a list of all file operations (GLB + JSON) for one project."""
    operations = []

    for group in model_groups:
        for filename in group['glb_files']:
            local_path = group['group_path'] / filename
            r2_key = build_r2_key(
                year_folder_name, project['project_folder'],
                TRUEVISION_CONTENT_FOLDER, group['group_id'], filename
            )
            action, detail = determine_action(s3_client, bucket_name, local_path, r2_key)

            operations.append({
                'local_path'   : local_path,
                'r2_key'       : r2_key,
                'content_type' : CONTENT_TYPE_GLB,
                'action'       : action,
                'detail'       : detail,
                'size'         : local_path.stat().st_size,
                'group_id'     : group['group_id'],
                'filename'     : filename,
            })

        for filename in group.get('extra_files', []):
            local_path = group['group_path'] / filename
            r2_key = build_r2_key(
                year_folder_name, project['project_folder'],
                TRUEVISION_CONTENT_FOLDER, group['group_id'], filename
            )
            action, detail = determine_action(s3_client, bucket_name, local_path, r2_key)

            operations.append({
                'local_path'   : local_path,
                'r2_key'       : r2_key,
                'content_type' : resolve_content_type(filename),
                'action'       : action,
                'detail'       : detail,
                'size'         : local_path.stat().st_size,
                'group_id'     : group['group_id'],
                'filename'     : filename,
            })

    if project_data_path and project_data_path.is_file():
        operations.append(build_project_data_operation(
            s3_client, bucket_name, year_folder_name, project, project_data_path
        ))

    drawing_notes_op = build_drawing_notes_operation(
        s3_client, bucket_name, year_folder_name, project
    )
    if drawing_notes_op:
        operations.append(drawing_notes_op)

    return operations
    # ------------------------------------------------------------


    # FUNCTION | List Every GLB R2 Holds Under a Project's TrueVision Folder
    # ------------------------------------------------------------
def list_r2_project_glbs(s3_client, bucket_name: str, year_folder_name: str, project_folder: str) -> List[Dict]:
    """Return {key, size} for every .glb object under the project's TrueVision prefix, at any depth."""
    prefix  = f"{R2_BASE_PREFIX}/{year_folder_name}/{project_folder}/{TRUEVISION_CONTENT_FOLDER}/"
    objects = []
    for page in s3_client.get_paginator('list_objects_v2').paginate(Bucket=bucket_name, Prefix=prefix):
        for obj in page.get('Contents', []):
            if GLB_FILE_PATTERN.match(obj['Key']):
                objects.append({'key': obj['Key'], 'size': obj['Size']})
    return objects
    # ------------------------------------------------------------


    # HELPER FUNCTION | Every R2 Key a Project Data Document Points At
    # ------------------------------------------------------------
def referenced_glb_keys(document) -> set:
    """Collect the R2 key behind every CDN .glb URL anywhere in the document."""
    base, keys, pending = CDN_BASE_URL + '/', set(), [document]
    while pending:
        value = pending.pop()
        if isinstance(value, dict):
            pending.extend(value.values())
        elif isinstance(value, list):
            pending.extend(value)
        elif isinstance(value, str) and value.startswith(base) and GLB_FILE_PATTERN.match(value):
            keys.add(unquote(value[len(base):]))
    return keys
    # ------------------------------------------------------------


    # FUNCTION | Collect Deletions for GLBs the Local Folders No Longer Hold
    # ------------------------------------------------------------
def collect_stale_glb_operations(
    s3_client, bucket_name: str,
    year_folder_name: str, project: Dict, tv_operations: List[Dict]
) -> List[Dict]:
    """Mirror the local GLB set: a GLB on R2 that this sync would not upload is stale.

    The local folders are the source of truth - the build lists exactly their GLBs
    in TrueVision__ProjectData__.json - so a GLB only R2 holds is an old export: a
    tag since removed, a file renamed, a scheme deleted or archived. Only .glb keys
    under the project's TrueVision folder are considered; JSON, drawing notes and
    PlanVision content are never touched.

    A GLB the project data R2 serves after this sync still points at is kept, with a
    warning: a sync run without a fresh build must not pull a model out from under
    the app.
    """
    prefix   = f"{R2_BASE_PREFIX}/{year_folder_name}/{project['project_folder']}/{TRUEVISION_CONTENT_FOLDER}/"
    expected = {op['r2_key'] for op in tv_operations if op['content_type'] == CONTENT_TYPE_GLB}

    live_document = None
    for op in tv_operations:
        if op['group_id'] == '__project_data__' and op.get('merged_bytes'):
            live_document = json.loads(op['merged_bytes'].decode('utf-8'))   # <-- What R2 will serve once this sync lands
    if live_document is None:
        live_document = fetch_r2_json(
            s3_client, bucket_name, build_r2_key_project_data(year_folder_name, project['project_folder'])
        )                                                                    # <-- No local project data: R2's copy stays live
    referenced = referenced_glb_keys(live_document) if live_document else set()

    operations = []
    for obj in list_r2_project_glbs(s3_client, bucket_name, year_folder_name, project['project_folder']):
        relative = obj['key'][len(prefix):]
        if obj['key'] in expected:
            continue
        if obj['key'] in referenced:
            print(f"  {C_YELLOW}[KEPT] {relative} - not in the local folders, but "
                  f"{JSON_PROJECT_DATA_FILENAME} still points at it. Run the build, then sync again.{C_RESET}")
            continue
        operations.append({
            'local_path'   : None,
            'r2_key'       : obj['key'],
            'content_type' : CONTENT_TYPE_GLB,
            'action'       : 'delete',
            'detail'       : f"DELETE (on R2 only, {format_size(obj['size'])})",
            'size'         : 0,                                          # <-- Nothing is uploaded for a deletion
            'group_id'     : '__stale_glbs__',
            'filename'     : relative,
        })

    return operations
    # ------------------------------------------------------------


    # HELPER FUNCTION | Say What R2 Holds When No Local Folder Has a GLB
    # ------------------------------------------------------------
def report_unmirrored_glbs(s3_client, bucket_name: str, year_folder_name: str, project: Dict) -> None:
    """A project with no local GLBs at all is never mirrored.

    That reads as a missing or half-copied checkout, not as an instruction to
    empty the bucket, so its R2 GLBs are left alone and the count is reported.
    """
    remote = list_r2_project_glbs(s3_client, bucket_name, year_folder_name, project['project_folder'])
    if remote:
        print(f"  {C_YELLOW}[!] {project['project_folder']} - no local folder holds a GLB, so the "
              f"{len(remote)} GLB(s) on R2 were left alone. To clear them: --purge {project['project_code']}{C_RESET}")
    # ------------------------------------------------------------


    # FUNCTION | Delete the Stale GLBs From R2
    # ------------------------------------------------------------
def delete_stale_glbs(s3_client, bucket_name: str, stale_operations: List[Dict]) -> Tuple[int, int]:
    """Delete each stale GLB key. Returns (deleted, failed)."""
    deleted = 0
    failed  = 0

    for op in stale_operations:
        try:
            s3_client.delete_object(Bucket=bucket_name, Key=op['r2_key'])
            deleted += 1
            print(f"  {C_RED}[REMOVED] {op['r2_key']}{C_RESET}")
        except Exception as error:
            failed += 1
            print(f"  {C_RED}[ERROR] Failed to delete {op['r2_key']}: {error}{C_RESET}")
        sys.stdout.flush()

    return deleted, failed
    # ------------------------------------------------------------


    # FUNCTION | Resolve Content Type from File Extension
    # ------------------------------------------------------------
def resolve_content_type(filename: str) -> str:
    """Return the appropriate MIME type for a PlanVision file."""
    ext = Path(filename).suffix.lower()
    return {
        '.png'  : CONTENT_TYPE_PNG,
        '.pdf'  : CONTENT_TYPE_PDF,
        '.json' : CONTENT_TYPE_JSON,
        '.glb'  : CONTENT_TYPE_GLB,
        '.jpg'  : 'image/jpeg',
        '.jpeg' : 'image/jpeg',
        '.webp' : 'image/webp',
        '.svg'  : 'image/svg+xml',
        '.gif'  : 'image/gif',
        '.md'   : 'text/markdown',
        '.html' : 'text/html',
    }.get(ext, 'application/octet-stream')
    # ------------------------------------------------------------


    # FUNCTION | Collect PlanVision Sync Operations for a Project
    # ------------------------------------------------------------
def collect_planvision_sync_operations(
    s3_client, bucket_name: str,
    year_folder_name: str, project: Dict, pv_files: List[Dict]
) -> List[Dict]:
    """Build a list of all PlanVision file operations (PNG + PDF + JSON)."""
    operations = []

    for pv_file in pv_files:
        local_path    = pv_file['local_path']
        relative_path = pv_file['relative_path']
        filename      = pv_file['filename']

        r2_key = build_r2_key_planvision(
            year_folder_name, project['project_folder'], relative_path
        )
        content_type = resolve_content_type(filename)
        action, detail = determine_action(s3_client, bucket_name, local_path, r2_key)

        parent_folder = str(relative_path.parent) if relative_path.parent != Path('.') else '__pv_root__'

        operations.append({
            'local_path'   : local_path,
            'r2_key'       : r2_key,
            'content_type' : content_type,
            'action'       : action,
            'detail'       : detail,
            'size'         : local_path.stat().st_size,
            'group_id'     : f'PV:{parent_folder}',
            'filename'     : filename,
        })

    return operations
    # ------------------------------------------------------------


    # FUNCTION | Discover the Point Cloud Store's Files
    # ------------------------------------------------------------
def discover_pointcloud_files(project_path: Path) -> List[Dict]:
    """Every WebP and JSON file in the project's point cloud store, at any depth.

    The GLB Builder's point cloud export (2.11+) writes PointCloud__ViewportData/
    with one folder per scene and one sub-folder per revision (named by a hash of
    what changes its pixels), plus the store manifest at the top. Folders that
    start with 00__ (the export's staging) are skipped.

    Returned in upload order: images first, then each revision's manifest, then
    the store manifest LAST, so a reader on the CDN never finds a manifest that
    names a file which has not arrived yet.
    """
    content_path = project_path / TRUEVISION_CONTENT_FOLDER
    store_path   = content_path / POINTCLOUD_FOLDER_NAME
    files = []

    if not store_path.is_dir():
        return files

    for root_path, dirs, filenames in os.walk(store_path):
        dirs[:] = sorted(d for d in dirs if not any(d.startswith(p) for p in SKIP_FOLDER_PREFIXES))
        root = Path(root_path)
        for fname in sorted(filenames):
            if not POINTCLOUD_FILE_PATTERN.match(fname):
                continue
            local_path = root / fname
            files.append({
                'local_path'    : local_path,
                'relative_path' : local_path.relative_to(content_path),
                'filename'      : fname,
            })

    def upload_rank(entry):
        if entry['filename'] == POINTCLOUD_MANIFEST_FILENAME and entry['local_path'].parent == store_path:
            return 2                                                      # <-- the store manifest, very last
        return 1 if entry['filename'].lower().endswith('.json') else 0
    return sorted(files, key=lambda entry: (upload_rank(entry), entry['relative_path'].as_posix()))
    # ------------------------------------------------------------


    # FUNCTION | Discover the Scene Sync Store's Manifest and Synced Thumbnails
    # ------------------------------------------------------------
def discover_scenesync_files(project_path: Path) -> List[Dict]:
    """The Scene Sync manifest and any synced carousel thumbnails (GLB Builder 2.12+/2.17+).

    SceneSync__SketchUpSceneData/ holds the manifest plus an optional Thumbnails/
    subfolder of sus_<hex>.(jpg|webp|png) carousel thumbnails for presentation-synced
    SketchUp scenes.
    """
    content_path  = project_path / TRUEVISION_CONTENT_FOLDER
    store_dir     = content_path / SCENESYNC_FOLDER_NAME
    manifest_path = store_dir / SCENESYNC_MANIFEST_FILENAME
    if not manifest_path.is_file():
        return []
    files = [{
        'local_path'    : manifest_path,
        'relative_path' : manifest_path.relative_to(content_path),
        'filename'      : SCENESYNC_MANIFEST_FILENAME,
    }]
    thumbs_dir = store_dir / 'Thumbnails'
    if thumbs_dir.is_dir():
        for thumb in sorted(thumbs_dir.iterdir()):
            if thumb.is_file() and SCENESYNC_THUMBNAIL_PATTERN.match(thumb.name):
                files.append({
                    'local_path'    : thumb,
                    'relative_path' : thumb.relative_to(content_path),
                    'filename'      : thumb.name,
                })
    return files
    # ------------------------------------------------------------


    # FUNCTION | Collect Point Cloud Sync Operations for a Project
    # ------------------------------------------------------------
def collect_pointcloud_sync_operations(
    s3_client, bucket_name: str,
    year_folder_name: str, project: Dict, pc_files: List[Dict],
    store_folder: str = POINTCLOUD_FOLDER_NAME
) -> List[Dict]:
    """Upload what R2 lacks or holds older. One LIST call for the whole store
    instead of a HEAD per tile; the same new / update / skip rule as everything
    else. Point cloud files are NEVER deleted from R2: a TrueVision viewport may
    be pinned to an older revision, and the other computer may hold revisions
    this one does not (the tiles are not in git). The Scene Sync store goes
    through here too (store_folder), with the same rules."""
    prefix = f"{R2_BASE_PREFIX}/{year_folder_name}/{project['project_folder']}/{TRUEVISION_CONTENT_FOLDER}/{store_folder}/"
    remote = {}
    try:
        for page in s3_client.get_paginator('list_objects_v2').paginate(Bucket=bucket_name, Prefix=prefix):
            for obj in page.get('Contents', []):
                remote[obj['Key']] = (obj['Size'], obj['LastModified'])
    except Exception as error:
        print(f"  {C_YELLOW}[!] Could not list the {store_folder} store on R2 ({error}); every file is treated as new.{C_RESET}")
        remote = {}

    operations = []
    for pc_file in pc_files:
        local_path = pc_file['local_path']
        r2_key = (f"{R2_BASE_PREFIX}/{year_folder_name}/{project['project_folder']}/"
                  f"{TRUEVISION_CONTENT_FOLDER}/{pc_file['relative_path'].as_posix()}")
        stat = local_path.stat()
        local_mtime = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc)
        if r2_key not in remote:
            action, detail = 'new', f"NEW ({format_size(stat.st_size)})"
        elif local_mtime > remote[r2_key][1]:
            action, detail = 'update', f"UPDATE (local {local_mtime:%Y-%m-%d %H:%M} vs remote {remote[r2_key][1]:%Y-%m-%d %H:%M})"
        else:
            action, detail = 'skip', f"SKIP ({format_size(stat.st_size)})"
        operations.append({
            'local_path'   : local_path,
            'r2_key'       : r2_key,
            'content_type' : resolve_content_type(pc_file['filename']),
            'action'       : action,
            'detail'       : detail,
            'size'         : stat.st_size,
            'group_id'     : pc_file['relative_path'].parent.as_posix(),
            'filename'     : pc_file['filename'],
        })

    return operations
    # ------------------------------------------------------------

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Console Output and Reporting
# -----------------------------------------------------------------------------

    # FUNCTION | Print Discovery Banner
    # ------------------------------------------------------------
def print_banner():
    """Print the utility title banner."""
    print(f"\n{C_CYAN}{C_BOLD}{'=' * 80}{C_RESET}")
    print(f"{C_CYAN}{C_BOLD}  NOBLE ARCHITECTURE - CLOUDFLARE R2 MODEL SYNC UTILITY{C_RESET}")
    print(f"{C_CYAN}{C_BOLD}{'=' * 80}{C_RESET}")
    print(f"{C_BLUE}  Target: Cloudflare R2 Bucket (noble-architecture-cdn){C_RESET}")
    print(f"{C_BLUE}  Prefix: {R2_BASE_PREFIX}/{C_RESET}\n")
    # ------------------------------------------------------------


    # FUNCTION | Print Operations Preview for a Project
    # ------------------------------------------------------------
def print_project_operations(project: Dict, operations: List[Dict]):
    """Print the sync operations preview for one project."""
    if not operations:
        print(f"  {C_YELLOW}[!] {project['project_folder']} - No syncable files found{C_RESET}\n")
        return

    new_count    = sum(1 for op in operations if op['action'] == 'new')
    update_count = sum(1 for op in operations if op['action'] == 'update')
    skip_count   = sum(1 for op in operations if op['action'] == 'skip')
    delete_count = sum(1 for op in operations if op['action'] == 'delete')
    total_size   = sum(op['size'] for op in operations)

    print(f"  {C_CYAN}{C_BOLD}[PROJECT] {project['project_folder']}{C_RESET}")
    print(f"           Files: {len(operations) - delete_count}  |  "
          f"{C_GREEN}New: {new_count}{C_RESET}  |  "
          f"{C_YELLOW}Update: {update_count}{C_RESET}  |  "
          f"{C_BLUE}Skip: {skip_count}{C_RESET}  |  "
          f"{C_RED}Delete: {delete_count}{C_RESET}  |  "
          f"Size: {format_size(total_size)}")

    current_group = None
    for op in operations:
        if op['group_id'] != current_group:
            current_group = op['group_id']
            if current_group == '__project_data__':
                print(f"    {C_MAGENTA}[Config]{C_RESET}")
            elif current_group == '__drawing_notes__':
                print(f"    {C_MAGENTA}[Drawing Notes]{C_RESET}")
            elif current_group == '__stale_glbs__':
                print(f"    {C_RED}[On R2 only - no longer in the local folders]{C_RESET}")
            else:
                print(f"    {C_DIM}[{current_group}]{C_RESET}")

        if op['action'] == 'new':
            print(f"      {C_GREEN}[+] {op['filename']}{C_RESET} - {op['detail']}")
        elif op['action'] == 'update':
            print(f"      {C_YELLOW}[^] {op['filename']}{C_RESET} - {op['detail']}")
        elif op['action'] == 'skip':
            print(f"      {C_BLUE}[=] {op['filename']}{C_RESET} - {op['detail']}")
        elif op['action'] == 'delete':
            print(f"      {C_RED}[-] {op['filename']}{C_RESET} - {op['detail']}")

    print()
    # ------------------------------------------------------------


    # FUNCTION | Print Final Summary
    # ------------------------------------------------------------
def print_summary(all_operations: List[Dict], dry_run: bool):
    """Print the overall sync summary."""
    del_count   = sum(1 for op in all_operations if op['action'] == 'delete')
    total       = len(all_operations) - del_count
    new_count   = sum(1 for op in all_operations if op['action'] == 'new')
    upd_count   = sum(1 for op in all_operations if op['action'] == 'update')
    skip_count  = sum(1 for op in all_operations if op['action'] == 'skip')
    total_size  = sum(op['size'] for op in all_operations)

    print(f"{C_CYAN}{'=' * 80}{C_RESET}")
    print(f"{C_CYAN}{C_BOLD}  SYNC SUMMARY{C_RESET}")
    print(f"{C_CYAN}{'=' * 80}{C_RESET}")
    print(f"  Total files scanned  : {total}")
    print(f"  {C_GREEN}New uploads          : {new_count}{C_RESET}")
    print(f"  {C_YELLOW}Updated files        : {upd_count}{C_RESET}")
    print(f"  {C_BLUE}Skipped (unchanged)  : {skip_count}{C_RESET}")
    print(f"  {C_RED}Stale GLBs to delete : {del_count}{C_RESET}")
    print(f"  Total data size      : {format_size(total_size)}")

    if dry_run:
        print(f"\n  {C_YELLOW}{C_BOLD}DRY RUN - No files were uploaded or deleted{C_RESET}")

    print(f"{C_CYAN}{'=' * 80}{C_RESET}\n")
    # ------------------------------------------------------------

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | User Confirmation
# -----------------------------------------------------------------------------

    # FUNCTION | Prompt for Upload Confirmation
    # ------------------------------------------------------------
def prompt_confirmation(stale_count: int = 0) -> bool:
    """Ask user to confirm upload. Returns True if confirmed."""
    print(f"\n{C_YELLOW}{C_BOLD}{'=' * 80}{C_RESET}")
    print(f"{C_YELLOW}{C_BOLD}  CONFIRMATION REQUIRED{C_RESET}")
    print(f"{C_YELLOW}{C_BOLD}{'=' * 80}{C_RESET}")

    question = 'Proceed with uploading files to Cloudflare R2?'
    if stale_count:
        question = f'Proceed with the Cloudflare R2 sync, deleting {stale_count} stale GLB file(s)?'

    try:
        response = input(
            f"\n  {C_CYAN}{question} (yes/no): {C_RESET}"
        ).strip().lower()

        if response in ('yes', 'y'):
            print(f"  {C_GREEN}[OK] Confirmed - Proceeding with upload...{C_RESET}\n")
            return True
        else:
            print(f"  {C_RED}[CANCEL] Upload cancelled. No files were uploaded or deleted.{C_RESET}\n")
            return False
    except (KeyboardInterrupt, EOFError):
        print(f"\n  {C_RED}[CANCEL] Cancelled by user.{C_RESET}\n")
        return False
    # ------------------------------------------------------------

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Project GLB Purge
# -----------------------------------------------------------------------------

    # FUNCTION | Resolve Project Info from Code
    # ------------------------------------------------------------
def resolve_project_info(project_code: str) -> Optional[Dict[str, str]]:
    """Look up a project code in the master index, falling back to folder scan."""
    code = project_code.upper()

    if MASTER_PROJECT_INDEX_PATH.is_file():
        try:
            with open(MASTER_PROJECT_INDEX_PATH, 'r', encoding='utf-8') as fh:
                index = json.load(fh)
            entry = index.get('projects', {}).get(code)
            if entry:
                return {
                    'project_code'   : code,
                    'project_name'   : entry.get('projectName', code),
                    'project_folder' : entry.get('projectFolder', ''),
                    'project_year'   : entry.get('projectYear', ''),
                }
        except (json.JSONDecodeError, KeyError):
            pass

    for year_code, year_path in discover_year_folders(PORTAL_ROOT):
        for project in discover_projects(year_path):
            if project['project_code'] == code:
                return {
                    'project_code'   : code,
                    'project_name'   : project['project_name'],
                    'project_folder' : project['project_folder'],
                    'project_year'   : year_code,
                }

    return None
    # ------------------------------------------------------------


    # FUNCTION | Purge GLB Files from R2 for a Project
    # ------------------------------------------------------------
def purge_project_glbs(s3_client, bucket_name: str, project_info: Dict[str, str]) -> int:
    """List and delete all .glb objects under a project's TrueVision prefix."""
    prefix = (
        f"{R2_BASE_PREFIX}/"
        f"{project_info['project_year']}-Projects/"
        f"{project_info['project_folder']}/"
        f"{TRUEVISION_CONTENT_FOLDER}/"
    )

    # -- Warning banner -------------------------------------------------------
    print(f"\n{C_RED}{C_BOLD}{'=' * 80}{C_RESET}")
    print(f"{C_RED}{C_BOLD}  WARNING - DESTRUCTIVE OPERATION - GLB PURGE{C_RESET}")
    print(f"{C_RED}{C_BOLD}{'=' * 80}{C_RESET}")
    print(f"  Project Code   : {C_YELLOW}{C_BOLD}{project_info['project_code']}{C_RESET}")
    print(f"  Project Name   : {C_YELLOW}{C_BOLD}{project_info['project_name']}{C_RESET}")
    print(f"  Project Folder : {C_CYAN}{project_info['project_folder']}{C_RESET}")
    print(f"  R2 Prefix      : {C_CYAN}{prefix}{C_RESET}")
    print(f"\n  {C_RED}This will permanently delete ALL .glb files under this prefix.{C_RESET}")
    print(f"{C_RED}{C_BOLD}{'=' * 80}{C_RESET}")

    # -- Enumerate GLB keys before confirming ---------------------------------
    print(f"\n  {C_BLUE}[SCAN] Listing GLB files in R2...{C_RESET}")
    sys.stdout.flush()

    glb_keys        = []
    continuation    = None

    while True:
        list_kwargs = {'Bucket': bucket_name, 'Prefix': prefix, 'MaxKeys': 1000}
        if continuation:
            list_kwargs['ContinuationToken'] = continuation

        response = s3_client.list_objects_v2(**list_kwargs)

        for obj in response.get('Contents', []):
            if obj['Key'].lower().endswith('.glb'):
                glb_keys.append(obj['Key'])

        if response.get('IsTruncated'):
            continuation = response['NextContinuationToken']
        else:
            break

    if not glb_keys:
        print(f"  {C_YELLOW}[INFO] No GLB files found under this prefix. Nothing to purge.{C_RESET}\n")
        return 0

    print(f"  {C_YELLOW}Found {len(glb_keys)} GLB file(s) to delete:{C_RESET}\n")
    for key in glb_keys:
        short_key = key.replace(prefix, '')
        print(f"    {C_RED}[-] {short_key}{C_RESET}")

    # -- Confirmation ---------------------------------------------------------
    print(f"\n  {C_RED}{C_BOLD}Type 'yes' to confirm deletion of all "
          f"{len(glb_keys)} GLB file(s) for "
          f"{project_info['project_code']} ({project_info['project_name']}).{C_RESET}")

    try:
        response = input(f"  {C_RED}Confirm purge (yes/no): {C_RESET}").strip().lower()
    except (KeyboardInterrupt, EOFError):
        print(f"\n  {C_BLUE}[CANCEL] Purge cancelled by user.{C_RESET}\n")
        return 0

    if response != 'yes':
        print(f"  {C_BLUE}[CANCEL] Purge cancelled. No files were deleted.{C_RESET}\n")
        return 0

    # -- Delete ---------------------------------------------------------------
    print(f"\n  {C_RED}{C_BOLD}MODE: PURGING GLB FILES FROM R2{C_RESET}\n")

    deleted  = 0
    errors   = 0

    for key in glb_keys:
        try:
            s3_client.delete_object(Bucket=bucket_name, Key=key)
            deleted += 1
            short_key = key.replace(prefix, '')
            print(f"  {C_RED}[DELETED] {short_key}{C_RESET}")
        except Exception as error:
            errors += 1
            print(f"  {C_RED}[ERROR] Failed to delete {key}: {error}{C_RESET}")
        sys.stdout.flush()

    # -- Summary --------------------------------------------------------------
    print(f"\n{C_CYAN}{'=' * 80}{C_RESET}")
    print(f"{C_CYAN}{C_BOLD}  PURGE SUMMARY{C_RESET}")
    print(f"{C_CYAN}{'=' * 80}{C_RESET}")
    print(f"  Project        : {project_info['project_code']} ({project_info['project_name']})")
    print(f"  {C_RED}Deleted          : {deleted}{C_RESET}")
    if errors:
        print(f"  {C_RED}Errors           : {errors}{C_RESET}")
    print(f"{C_CYAN}{'=' * 80}{C_RESET}\n")

    return 0 if errors == 0 else 1
    # ------------------------------------------------------------


    # FUNCTION | Run R2 Purge Pipeline
    # ------------------------------------------------------------
def run_r2_purge(project_code: str) -> int:
    """Validate, connect, resolve project, and purge its GLB files from R2."""
    code = project_code.upper()

    print(f"\n{C_CYAN}{C_BOLD}{'=' * 80}{C_RESET}")
    print(f"{C_CYAN}{C_BOLD}  NOBLE ARCHITECTURE - CLOUDFLARE R2 GLB PURGE{C_RESET}")
    print(f"{C_CYAN}{C_BOLD}{'=' * 80}{C_RESET}\n")

    # Validate project code format
    if not PROJECT_CODE_PATTERN.match(code):
        print(f"  {C_RED}[ERROR] Invalid project code format: '{project_code}'{C_RESET}")
        print(f"  {C_YELLOW}        Expected format: two letters + two digits (e.g. RB05, NP03){C_RESET}\n")
        return 1

    # Load credentials
    print(f"  {C_BLUE}[INIT] Loading Cloudflare R2 credentials...{C_RESET}")
    success, credentials = load_r2_credentials()
    if not success:
        return 1
    print(f"  {C_GREEN}[OK] Credentials loaded - Bucket: {credentials['bucket_name']}{C_RESET}\n")

    # Create client
    print(f"  {C_BLUE}[INIT] Connecting to Cloudflare R2...{C_RESET}")
    s3_client = create_r2_client(credentials)
    if not s3_client:
        return 1

    bucket_name = credentials['bucket_name']

    try:
        s3_client.list_objects_v2(Bucket=bucket_name, Prefix=R2_BASE_PREFIX + '/', MaxKeys=1)
        print(f"  {C_GREEN}[OK] Connected to Cloudflare R2 (credentials verified){C_RESET}\n")
    except Exception as error:
        print(f"  {C_RED}[ERROR] R2 connection test failed: {error}{C_RESET}\n")
        return 1

    # Resolve project
    print(f"  {C_BLUE}[RESOLVE] Looking up project code: {code}...{C_RESET}")
    project_info = resolve_project_info(code)

    if not project_info:
        print(f"  {C_RED}[ERROR] Project '{code}' not found in master index or local folders.{C_RESET}\n")
        return 1

    print(f"  {C_GREEN}[OK] Resolved: {project_info['project_folder']} "
          f"({project_info['project_name']}){C_RESET}\n")

    return purge_project_glbs(s3_client, bucket_name, project_info)
    # ------------------------------------------------------------

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | Main Entry Point
# -----------------------------------------------------------------------------

    # FUNCTION | Main Sync Execution
    # ------------------------------------------------------------
def run_r2_sync(
    target_project: Optional[str] = None,
    dry_run_only: bool = False,
    auto_confirm_upload: bool = False,
    sync_truevision: bool = True,
    sync_planvision: bool = True,
    das_only: bool = False,
):
    """Execute the full R2 sync pipeline. Called by the build script or CLI."""

    print_banner()

    # STEP 1 | Load credentials
    print(f"  {C_BLUE}[INIT] Loading Cloudflare R2 credentials...{C_RESET}")
    success, credentials = load_r2_credentials()
    if not success:
        return 1
    print(f"  {C_GREEN}[OK] Credentials loaded - Bucket: {credentials['bucket_name']}{C_RESET}\n")

    # STEP 2 | Create R2 client
    print(f"  {C_BLUE}[INIT] Connecting to Cloudflare R2...{C_RESET}")
    s3_client = create_r2_client(credentials)
    if not s3_client:
        return 1

    bucket_name = credentials['bucket_name']

    # STEP 2b | Validate credentials with a test request
    try:
        s3_client.list_objects_v2(Bucket=bucket_name, Prefix=R2_BASE_PREFIX + '/', MaxKeys=1)
        print(f"  {C_GREEN}[OK] Connected to Cloudflare R2 (credentials verified){C_RESET}\n")
    except ClientError as error:
        error_code = error.response['Error']['Code']
        print(f"  {C_RED}[ERROR] R2 credential verification failed ({error_code}){C_RESET}")
        print(f"  {C_YELLOW}        Check R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY in:{C_RESET}")
        print(f"  {C_YELLOW}        {SCRIPT_DIR / ENV_FILE_PATH}{C_RESET}")
        print(f"  {C_YELLOW}        The Access Key ID should be a ~32-char alphanumeric string,{C_RESET}")
        print(f"  {C_YELLOW}        not a token name. Find it in Cloudflare Dashboard > R2 > API Tokens.{C_RESET}\n")
        return 1
    except Exception as error:
        print(f"  {C_RED}[ERROR] R2 connection test failed: {error}{C_RESET}\n")
        return 1

    # STEP 3 | Discover year folders
    year_folders = discover_year_folders(PORTAL_ROOT)
    if not year_folders:
        print(f"  {C_YELLOW}[WARNING] No year folders found in {PORTAL_ROOT}{C_RESET}")
        return 0

    print(f"  {C_BLUE}[SCAN] Found {len(year_folders)} year folder(s): "
          f"{', '.join(yf[0] + '-Projects' for yf in year_folders)}{C_RESET}\n")

    # STEP 4 | Discover projects and collect operations
    all_operations = []
    project_op_groups = []

    for year_code, year_path in year_folders:
        year_folder_name = year_path.name
        projects = discover_projects(year_path)

        for project in projects:
            if target_project and project['project_folder'] != target_project:
                continue

            project_operations = []

            # TrueVision sync
            if sync_truevision:
                model_groups     = discover_model_groups(project['project_path'])
                project_data_path = (
                    project['project_path'] / TRUEVISION_CONTENT_FOLDER / JSON_PROJECT_DATA_FILENAME
                )

                if model_groups:
                    tv_ops = collect_sync_operations(
                        s3_client, bucket_name,
                        year_folder_name, project, model_groups,
                        project_data_path if project_data_path.is_file() else None
                    )
                    project_operations.extend(tv_ops)
                    project_operations.extend(collect_stale_glb_operations(
                        s3_client, bucket_name, year_folder_name, project, tv_ops
                    ))                                                   # <-- A sync mirrors: R2 loses GLBs the local folders lost
                elif project_data_path.is_file():
                    # No GLBs yet -- sync the project data JSON on its own so the
                    # TrueVision app can load the project config from CDN before
                    # any model files have been exported. Dev-owned keys already
                    # in R2 are preserved by build_project_data_operation.
                    project_operations.append(build_project_data_operation(
                        s3_client, bucket_name, year_folder_name, project, project_data_path
                    ))
                    drawing_notes_op = build_drawing_notes_operation(
                        s3_client, bucket_name, year_folder_name, project
                    )
                    if drawing_notes_op:
                        project_operations.append(drawing_notes_op)
                    report_unmirrored_glbs(s3_client, bucket_name, year_folder_name, project)

                # Point cloud store: uploads only, never mirrored (see collect_pointcloud_sync_operations).
                # Queued FIRST, so the files are on R2 before the project data that points at them.
                pc_files = discover_pointcloud_files(project['project_path'])
                if pc_files:
                    project_operations[0:0] = collect_pointcloud_sync_operations(
                        s3_client, bucket_name, year_folder_name, project, pc_files
                    )
                # Scene Sync store: its one manifest, uploads only, ahead of the project data too.
                ss_files = discover_scenesync_files(project['project_path'])
                if ss_files:
                    project_operations[0:0] = collect_pointcloud_sync_operations(
                        s3_client, bucket_name, year_folder_name, project, ss_files, store_folder=SCENESYNC_FOLDER_NAME
                    )

            # PlanVision sync
            if sync_planvision:
                pv_files = discover_planvision_content(project['project_path'], das_only=das_only)
                if pv_files:
                    pv_ops = collect_planvision_sync_operations(
                        s3_client, bucket_name,
                        year_folder_name, project, pv_files
                    )
                    project_operations.extend(pv_ops)

            if project_operations:
                all_operations.extend(project_operations)
                project_op_groups.append((project, project_operations))

    if not all_operations:
        print(f"  {C_YELLOW}[INFO] No syncable files found.{C_RESET}\n")
        return 0

    # STEP 5 | Print dry-run preview
    print(f"  {C_YELLOW}{C_BOLD}MODE: DRY RUN (preview){C_RESET}\n")

    for project, operations in project_op_groups:
        print_project_operations(project, operations)

    print_summary(all_operations, dry_run=True)

    needs_upload = any(op['action'] in ('new', 'update') for op in all_operations)
    stale_ops    = [op for op in all_operations if op['action'] == 'delete']

    if dry_run_only:
        return 0

    # STEP 5b | Mirror R2 dev-owned keys back into the local project data files
    # so the local TrueVision__ProjectData__.json reflects live in-app edits.
    local_synced = sync_project_data_to_local(all_operations)
    if local_synced:
        print(f"  {C_GREEN}[OK] Synced R2 config into {local_synced} local project data file(s).{C_RESET}\n")

    if not needs_upload and not stale_ops:
        print(f"  {C_GREEN}All files are up to date. No uploads needed.{C_RESET}\n")
        return 0

    # STEP 6 | Confirm and upload
    if auto_confirm_upload:
        print(f"  {C_GREEN}[OK] Upload confirmed by caller. Skipping interactive prompt.{C_RESET}\n")
    elif not prompt_confirmation(len(stale_ops)):
        return 0

    print(f"  {C_GREEN}{C_BOLD}MODE: UPLOADING FILES TO R2{C_RESET}\n")

    upload_success = 0
    upload_fail    = 0

    for op in all_operations:
        if op['action'] in ('skip', 'delete'):
            continue

        if op.get('merged_bytes') is not None:
            ok = upload_bytes_to_r2(
                s3_client, bucket_name, op['merged_bytes'], op['r2_key'], op['content_type']
            )                                                            # <-- Merged JSON (dev keys preserved)
        else:
            ok = upload_to_r2(s3_client, bucket_name, op['local_path'], op['r2_key'], op['content_type'])

        if ok:
            upload_success += 1
            print(f"  {C_GREEN}[UPLOADED] {op['r2_key']}{C_RESET}")
        else:
            upload_fail += 1
        sys.stdout.flush()

    print(f"\n  {C_GREEN}{C_BOLD}Upload complete! "
          f"{upload_success} file(s) uploaded, {upload_fail} failed.{C_RESET}\n")
    sys.stdout.flush()

    # STEP 7 | Remove the stale GLBs - last, and only after a clean upload. Until
    # the new project data has landed, the live copy on R2 may still point at them.
    delete_fail = 0
    if stale_ops and upload_fail:
        print(f"  {C_YELLOW}[HELD] {len(stale_ops)} stale GLB(s) left on R2 because {upload_fail} upload(s) failed. "
              f"Sync again once the uploads succeed.{C_RESET}\n")
    elif stale_ops:
        print(f"  {C_RED}{C_BOLD}MODE: REMOVING STALE GLBS FROM R2{C_RESET}\n")
        deleted, delete_fail = delete_stale_glbs(s3_client, bucket_name, stale_ops)
        print(f"\n  {C_GREEN}{C_BOLD}Stale GLB cleanup: {deleted} removed from R2, {delete_fail} failed.{C_RESET}\n")
        sys.stdout.flush()

    return 0 if upload_fail == 0 and delete_fail == 0 else 1
    # ------------------------------------------------------------

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | CLI Entry Point
# -----------------------------------------------------------------------------

    # CONSTANT | Instructions Text
    # ------------------------------------------------------------
INSTRUCTIONS_TEXT = f"""
{C_CYAN}{C_BOLD}{'=' * 80}{C_RESET}
{C_CYAN}{C_BOLD}  NOBLE ARCHITECTURE - CLOUDFLARE R2 MODEL SYNC UTILITY{C_RESET}
{C_CYAN}{C_BOLD}  Instructions & Usage Guide{C_RESET}
{C_CYAN}{C_BOLD}{'=' * 80}{C_RESET}

  {C_BOLD}OVERVIEW{C_RESET}
  This utility syncs GLB model files and TrueVision project data from
  the local na-project-portal directory to the Cloudflare R2 CDN bucket.
  It can also purge (delete) all GLB files for a specific project.

  {C_BOLD}HOW IT WORKS{C_RESET}
  1. Scans na-project-portal/{{year}}-Projects/ for project folders
  2. Finds all .glb files under 30__TrueVision__AppContent/ subfolders
  3. Compares local file dates against remote R2 timestamps
  4. Lists GLBs R2 holds under the project's TrueVision folder that the
     local folders no longer do - old exports, renamed or removed tags
  5. Shows a dry-run preview of new, updated, unchanged and stale files
  6. Prompts for confirmation, uploads, then deletes the stale GLBs
     (only once every upload has succeeded)

  {C_BOLD}COMMANDS{C_RESET}

  {C_GREEN}Default sync (all projects):{C_RESET}
    python CloudflareR2__ModelSync__Main__.py

  {C_GREEN}Dry run only (preview, no upload):{C_RESET}
    python CloudflareR2__ModelSync__Main__.py --dry-run-only

  {C_GREEN}Sync a single project:{C_RESET}
    python CloudflareR2__ModelSync__Main__.py --project RB05__WestFarm

  {C_GREEN}Purge all GLB files for a project:{C_RESET}
    python CloudflareR2__ModelSync__Main__.py --purge RB05

  {C_GREEN}Via the build pipeline (.bat):{C_RESET}
    ProjectVision__BuildScript__.bat
    ProjectVision__BuildScript__.bat --purge RB05

  {C_BOLD}PURGE MODE{C_RESET}
  The --purge flag accepts a project code (e.g. RB05, NP03).
  It resolves the project name from the master index, lists all .glb
  files in the R2 bucket under that project's TrueVision prefix, and
  asks for explicit 'yes' confirmation before deleting them.
  JSON config files are not affected by purge.
  Aliases: --purge, --Purge, --purgeGlb, --PurgeGlb

  {C_BOLD}FILE COMPARISON{C_RESET}
  Files are compared by modification date (local mtime vs R2 LastModified).
  If the local file is newer than the R2 copy, it is marked for update.
  Files with equal or older local dates are skipped.

  {C_BOLD}PROJECT CODE FORMAT{C_RESET}
  Two uppercase letters + two digits: AA00, RB05, NP03, etc.
  The code maps to a project folder like RB05__WestFarm via the
  master project index (ProjectVision__MasterProjectIndex__Core__.json).

  {C_BOLD}CREDENTIALS{C_RESET}
  R2 credentials are loaded from:
    API__Cloudflare/Token__CloudflareR2.env
  Required keys: R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
                 R2_BUCKET_NAME, R2_ENDPOINT

{C_CYAN}{C_BOLD}{'=' * 80}{C_RESET}
"""
    # ------------------------------------------------------------


if __name__ == '__main__':
    parser = argparse.ArgumentParser(
        description='Noble Architecture - Cloudflare R2 Model Sync Utility',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            'Examples:\n'
            '  python CloudflareR2__ModelSync__Main__.py\n'
            '  python CloudflareR2__ModelSync__Main__.py --dry-run-only\n'
            '  python CloudflareR2__ModelSync__Main__.py --project RB05__WestFarm\n'
            '  python CloudflareR2__ModelSync__Main__.py --purge RB05\n'
            '  python CloudflareR2__ModelSync__Main__.py --instructions\n'
        ),
    )
    parser.add_argument(
        '--dry-run-only',
        action='store_true',
        help='Preview changes only without uploading.',
    )
    parser.add_argument(
        '--project',
        type=str,
        metavar='FOLDER_NAME',
        help='Sync only a specific project folder (e.g. NP03__AshnessClose).',
    )
    parser.add_argument(
        '--purge', '--Purge', '--purgeGlb', '--PurgeGlb',
        dest='purge_project',
        type=str,
        metavar='PROJECT_CODE',
        help='Purge all GLB files from R2 for a project code (e.g. RB05).',
    )
    parser.add_argument(
        '--tv-only', '--truevision-only', '--TrueVision',
        dest='tv_only',
        action='store_true',
        help='Sync only TrueVision files (GLB + TrueVision JSON).',
    )
    parser.add_argument(
        '--pv-only', '--planvision-only', '--PlanVision',
        dest='pv_only',
        action='store_true',
        help='Sync only PlanVision files (PNG + PDF + PlanVision JSON).',
    )
    parser.add_argument(
        '--das-only', '--designstatement-only', '--DAS',
        dest='das_only',
        action='store_true',
        help='Sync only Design & Access Statement files (MD + HTML + images + PlanVision JSON).',
    )
    parser.add_argument(
        '--all',
        dest='sync_all',
        action='store_true',
        help='Scan all projects from year 25 onwards.',
    )
    parser.add_argument(
        '--instructions', '--Instructions', '--help-detail',
        dest='show_instructions',
        action='store_true',
        help='Show detailed usage instructions and exit.',
    )

    args = parser.parse_args()

    if args.show_instructions:
        print(INSTRUCTIONS_TEXT)
        raise SystemExit(0)

    sync_tv = not (args.pv_only or args.das_only)
    sync_pv = not args.tv_only

    try:
        if args.purge_project:
            exit_code = run_r2_purge(project_code=args.purge_project)
        else:
            exit_code = run_r2_sync(
                target_project=args.project,
                dry_run_only=args.dry_run_only,
                sync_truevision=sync_tv,
                sync_planvision=sync_pv,
                das_only=args.das_only,
            )
    except Exception as error:
        import traceback
        print(f"\n{C_RED}{C_BOLD}[FATAL] Unhandled exception:{C_RESET}")
        traceback.print_exc()
        sys.stdout.flush()
        exit_code = 1

    raise SystemExit(exit_code)
