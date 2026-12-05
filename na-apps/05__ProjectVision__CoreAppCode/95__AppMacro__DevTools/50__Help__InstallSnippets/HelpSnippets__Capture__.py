#!/usr/bin/env python3
"""
PROJECT VISION - INSTALL GUIDE SNIPPETS CAPTURE
=============================================================================
FILE    : HelpSnippets__Capture__.py
AUTHOR  : Adam Noble - Noble Architecture
PURPOSE : Render every step diagram in HelpSnippets__Studio__.html at 2x Retina
          resolution and save crisp WebP images into:
          05__ProjectVision__CoreAppCode/install-app/Help__Snippets/
CREATED : 05-Dec-2026

USAGE:
  python HelpSnippets__Capture__.py               # capture all 25 diagrams
  python HelpSnippets__Capture__.py Mac-          # capture matching filter
=============================================================================
"""

import functools
import http.server
import io
import mimetypes
import socket
import sys
import threading
import time
from pathlib import Path
from urllib.parse import unquote

from PIL import Image
from playwright.sync_api import sync_playwright

STUDIO_DIR = Path(__file__).resolve().parent
HUB_DIR = STUDIO_DIR.parent.parent
REPO_ROOT = HUB_DIR.parent.parent
OUT_DIR = HUB_DIR / "install-app" / "Help__Snippets"
MARGIN_PX = 16


class StudioRequestHandler(http.server.SimpleHTTPRequestHandler):
    """Serves /__studio/* from STUDIO_DIR and all website paths from REPO_ROOT."""

    def translate_path(self, path_str: str) -> str:
        clean = unquote(path_str.split("?", 1)[0].split("#", 1)[0])
        if clean.startswith("/__studio/"):
            rel = clean[len("/__studio/"):]
            return str((STUDIO_DIR / rel).resolve())
        rel = clean.lstrip("/")
        return str((REPO_ROOT / rel).resolve())

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt: str, *args) -> None:
        pass


def start_studio_server() -> tuple[http.server.ThreadingHTTPServer, int]:
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), StudioRequestHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def intercept_noble_assets(route) -> None:
    """Serve www.noble-architecture.com/na-apps/* directly from local REPO_ROOT."""
    url = route.request.url
    prefix = "https://www.noble-architecture.com/"
    if url.startswith(prefix):
        rel = unquote(url[len(prefix):].split("?", 1)[0])
        local_file = (REPO_ROOT / rel).resolve()
        if local_file.is_file():
            mime, _ = mimetypes.guess_type(str(local_file))
            route.fulfill(
                status=200,
                headers={"Access-Control-Allow-Origin": "*"},
                content_type=mime or "application/octet-stream",
                body=local_file.read_bytes(),
            )
            return
    route.continue_()


def main() -> None:
    filter_token = sys.argv[1] if len(sys.argv) > 1 else ""
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    server, port = start_studio_server()
    base_url = f"http://localhost:{port}/__studio/HelpSnippets__Studio__.html"

    chrome_candidates = [
        Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
        Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
    ]
    browser_exe = next((str(p) for p in chrome_candidates if p.is_file()), None)

    captured_count = 0
    try:
        with sync_playwright() as p:
            launch_kwargs = {
                "headless": True,
                "args": ["--ignore-gpu-blocklist", "--enable-webgl", "--use-gl=angle"],
            }
            if browser_exe:
                launch_kwargs["executable_path"] = browser_exe
            browser = p.chromium.launch(**launch_kwargs)
            context = browser.new_context(
                viewport={"width": 1600, "height": 1200},
                device_scale_factor=2,
            )
            context.route("**/*", intercept_noble_assets)
            page = context.new_page()
            page.goto(base_url, wait_until="domcontentloaded")
            page.wait_for_function("window.__snipReady === true", timeout=10000)
            snip_ids: list[str] = page.evaluate("window.__snipList")

            selected_ids = [s for s in snip_ids if filter_token in s]
            for snip_id in selected_ids:
                page.goto(f"{base_url}?snip={snip_id}", wait_until="domcontentloaded")
                page.wait_for_function("window.__snipReady === true", timeout=25000)
                time.sleep(0.15)

                clip_box = page.evaluate(
                    """() => {
                        const root = document.getElementById('Snip');
                        const items = [root, ...root.querySelectorAll('.Ring, .Tip')];
                        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                        for (const el of items) {
                            const r = el.getBoundingClientRect();
                            if (r.width <= 0 || r.height <= 0) continue;
                            minX = Math.min(minX, r.left + window.scrollX);
                            minY = Math.min(minY, r.top + window.scrollY);
                            maxX = Math.max(maxX, r.right + window.scrollX);
                            maxY = Math.max(maxY, r.bottom + window.scrollY);
                        }
                        return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
                    }"""
                )

                clip = {
                    "x": max(0, clip_box["x"] - MARGIN_PX),
                    "y": max(0, clip_box["y"] - MARGIN_PX),
                    "width": clip_box["width"] + 2 * MARGIN_PX,
                    "height": clip_box["height"] + 2 * MARGIN_PX,
                }
                png_bytes = page.screenshot(clip=clip, type="png")
                out_path = OUT_DIR / f"HelpSnippet__projectvision__{snip_id}__.webp"
                with Image.open(io.BytesIO(png_bytes)) as img:
                    img.save(out_path, format="WEBP", quality=90, method=6)
                captured_count += 1
                print(
                    f"ok  {out_path.name:<58}  "
                    f"{round(clip['width'])}x{round(clip['height'])} css px  "
                    f"({out_path.stat().st_size // 1024} KB)"
                )

            browser.close()
    finally:
        server.shutdown()

    print(f"\nCaptured {captured_count} diagram(s) in {OUT_DIR}")


if __name__ == "__main__":
    main()
