#!/usr/bin/env python3
"""
Homexa Safe Property Image Pipeline (140 WebP images: 28 listings x 5 photos)

Sources ONLY from trusted royalty-free stock sites (never hotlinks external URLs):
  - Pexels (official API via PEXELS_API_KEY, or local download folder)
  - Unsplash (official API via UNSPLASH_ACCESS_KEY, or local download folder)
  - Pixabay (official API via PIXABAY_API_KEY, or local download folder)
  - StockSnap.io / Kaboompics (local download folder placement — no scraping)

Processing guarantees:
  - Magic-byte verification (JPEG, PNG, WebP, GIF only; blocks SVG/HTML/XML)
  - Strips EXIF / GPS / camera metadata for guest & host privacy
  - Center-crops and resizes to 1200x800 (3:2 editorial ratio)
  - Encodes to WebP with adaptive quality targeting 100-200 KB per photo
  - Saves with SEO-friendly slug filenames ready for ImageKit upload

Usage:
  python scripts/image-pipeline.py --process-local ./raw-photos --out ./staging/stays
  python scripts/image-pipeline.py --fetch-apis --out ./staging/stays
  python scripts/image-pipeline.py --verify ./staging/stays
"""

from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from PIL import Image, ImageOps

TARGET_WIDTH = 1200
TARGET_HEIGHT = 800
MIN_TARGET_BYTES = 95 * 1024
MAX_TARGET_BYTES = 205 * 1024
MAX_RAW_INPUT_BYTES = 20 * 1024 * 1024
ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}
DANGEROUS_PREFIX_RE = re.compile(rb"^\s*(<\?xml|<!doctype|<svg|<html|<script)", re.IGNORECASE)

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CATALOG_PATH = ROOT / "scripts" / "property-image-catalog.json"
DEFAULT_OUTPUT_DIR = ROOT / "staging" / "stays"


def detect_safe_magic(raw: bytes) -> Optional[str]:
    if not raw or len(raw) < 12 or len(raw) > MAX_RAW_INPUT_BYTES:
        return None
    head = raw[:512].lstrip(b"\xef\xbb\xbf")
    if DANGEROUS_PREFIX_RE.match(head) or re.search(rb"<svg[\s>]", head, re.IGNORECASE):
        return None
    if raw[:3] == b"\xff\xd8\xff":
        return "JPEG"
    if raw[:8] == b"\x89PNG\r\n\x1a\n":
        return "PNG"
    if raw[:6] in (b"GIF87a", b"GIF89a"):
        return "GIF"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "WEBP"
    return None


def encode_webp_target_size(raw: bytes, dest_path: Path) -> Tuple[int, int]:
    """Validate, strip metadata, crop to 1200x800, and encode WebP targeting 100-200 KB."""
    detected = detect_safe_magic(raw)
    if detected is None:
        raise ValueError("Rejected non-raster or SVG/HTML payload (magic-byte check failed).")

    with Image.open(io.BytesIO(raw)) as img:
        if (img.format or "").upper() not in ALLOWED_PIL_FORMATS:
            raise ValueError(f"Unsupported image format: {img.format}")

        img = ImageOps.exif_transpose(img)
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGB")
        elif img.mode == "RGBA":
            bg = Image.new("RGB", img.size, (247, 244, 238))
            bg.paste(img, mask=img.split()[3])
            img = bg

        cropped = ImageOps.fit(
            img,
            (TARGET_WIDTH, TARGET_HEIGHT),
            method=Image.Resampling.LANCZOS,
            centering=(0.5, 0.5),
        )

        # Strip EXIF/ICC/comment metadata by copying clean pixel buffer
        clean_img = Image.new("RGB", cropped.size)
        clean_img.paste(cropped)

        best_bytes = None
        best_quality = 80
        # Adaptive quality search aiming strictly inside ~100-200 KB
        for quality in (86, 82, 78, 74, 70, 66, 62, 58, 54, 50, 46):
            buf = io.BytesIO()
            clean_img.save(buf, format="WEBP", quality=quality, method=6)
            data = buf.getvalue()
            best_bytes = data
            best_quality = quality
            if len(data) <= MAX_TARGET_BYTES:
                break

        assert best_bytes is not None
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        dest_path.write_bytes(best_bytes)
        return len(best_bytes), best_quality


def load_catalog(catalog_path: Path) -> List[dict]:
    data = json.loads(catalog_path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("listings"), list):
        raise ValueError("Invalid catalog manifest format.")
    return data["listings"]


def fetch_json(url: str, headers: Optional[Dict[str, str]] = None) -> dict:
    req = urllib.request.Request(url, headers=headers or {"User-Agent": "HomexaImagePipeline/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


class _HttpsOnlyRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if urllib.parse.urlparse(newurl).scheme != "https":
            raise ValueError(f"Refusing non-HTTPS redirect target: {newurl}")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _safe_child_path(base_dir: Path, *parts: str) -> Path:
    base = base_dir.resolve()
    for part in parts:
        if not part or Path(part).is_absolute() or ".." in Path(part).parts:
            raise ValueError(f"Unsafe path component in catalog: {part!r}")
    candidate = base.joinpath(*parts).resolve()
    try:
        candidate.relative_to(base)
    except ValueError as exc:
        raise ValueError(f"Path escapes base directory: {candidate}") from exc
    return candidate


def download_bytes(url: str) -> bytes:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https":
        raise ValueError(f"Refusing non-HTTPS download URL: {url}")
    opener = urllib.request.build_opener(_HttpsOnlyRedirectHandler)
    req = urllib.request.Request(url, headers={"User-Agent": "HomexaImagePipeline/1.0"})
    with opener.open(req, timeout=30) as resp:
        content_type = (resp.headers.get("Content-Type") or "").lower()
        if "svg" in content_type or not content_type.startswith("image/"):
            raise ValueError(f"Rejected Content-Type {content_type!r} for {url}")
        data = resp.read(MAX_RAW_INPUT_BYTES + 1)
        if len(data) > MAX_RAW_INPUT_BYTES:
            raise ValueError(f"File exceeds {MAX_RAW_INPUT_BYTES} bytes limit.")
        return data


def load_env_file(env_path: Path) -> None:
    """Load simple KEY=VALUE entries from backend/.env without overriding process env."""
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def search_pexels(query: str, api_key: str, used_urls: set) -> Optional[Tuple[str, str]]:
    params = urllib.parse.urlencode({"query": query, "per_page": 25, "orientation": "landscape"})
    data = fetch_json(
        f"https://api.pexels.com/v1/search?{params}",
        headers={"Authorization": api_key, "User-Agent": "HomexaImagePipeline/1.0"},
    )
    for pick in data.get("photos") or []:
        url = (pick.get("src") or {}).get("large2x") or (pick.get("src") or {}).get("large")
        if url and url not in used_urls:
            return url, f"Pexels / {pick.get('photographer', 'Unknown')} ({pick.get('url', '')})"
    return None


def search_unsplash(query: str, access_key: str, used_urls: set) -> Optional[Tuple[str, str]]:
    params = urllib.parse.urlencode({"query": query, "per_page": 25, "orientation": "landscape"})
    data = fetch_json(
        f"https://api.unsplash.com/search/photos?{params}",
        headers={"Authorization": f"Client-ID {access_key}", "User-Agent": "HomexaImagePipeline/1.0"},
    )
    for pick in data.get("results") or []:
        url = (pick.get("urls") or {}).get("regular")
        if url and url not in used_urls:
            photographer = (pick.get("user") or {}).get("name", "Unknown")
            link = (pick.get("links") or {}).get("html", "")
            return url, f"Unsplash / {photographer} ({link})"
    return None


def search_pixabay(query: str, api_key: str, used_urls: set) -> Optional[Tuple[str, str]]:
    params = urllib.parse.urlencode(
        {"key": api_key, "q": query, "image_type": "photo", "orientation": "horizontal", "per_page": 25}
    )
    data = fetch_json(f"https://pixabay.com/api/?{params}")
    for pick in data.get("hits") or []:
        url = pick.get("largeImageURL")
        if url and url not in used_urls:
            return url, f"Pixabay / {pick.get('user', 'Unknown')} ({pick.get('pageURL', '')})"
    return None


def process_local_dir(input_dir: Path, out_dir: Path, listings: List[dict]) -> None:
    """
    Expects source files in either:
      <input_dir>/<category>/<slug>/<file-stem>.(jpg|jpeg|png|webp|gif)
    or flat by SEO filename stem inside <input_dir>.
    """
    raw_exts = (".jpg", ".jpeg", ".png", ".webp", ".gif")
    processed = 0
    missing = 0

    for listing in listings:
        category = listing["category"]
        slug = listing["slug"]
        for photo in listing["photos"]:
            target_name = photo["fileName"]
            stem = Path(target_name).stem
            candidates = []
            for ext in raw_exts:
                candidates.append(_safe_child_path(input_dir, category, slug, f"{stem}{ext}"))
                candidates.append(_safe_child_path(input_dir, f"{stem}{ext}"))
            source = next((c for c in candidates if c.is_file()), None)
            if not source:
                print(f"[MISSING] {category}/{slug}/{target_name}")
                missing += 1
                continue

            dest = _safe_child_path(out_dir, category, slug, target_name)
            size_bytes, quality = encode_webp_target_size(source.read_bytes(), dest)
            processed += 1
            print(f"[OK] {dest.relative_to(out_dir)} ({size_bytes // 1024} KB, q={quality})")

    print(f"\nProcessed: {processed} | Missing: {missing}")


def fetch_from_apis(out_dir: Path, listings: List[dict]) -> None:
    load_env_file(ROOT / "backend" / ".env")
    pexels_key = os.environ.get("PEXELS_API_KEY", "").strip()
    unsplash_key = os.environ.get("UNSPLASH_ACCESS_KEY", "").strip()
    pixabay_key = os.environ.get("PIXABAY_API_KEY", "").strip()

    if not any((pexels_key, unsplash_key, pixabay_key)):
        print(
            "Error: set at least one official API key in backend/.env or environment:\n"
            "  PEXELS_API_KEY, UNSPLASH_ACCESS_KEY, or PIXABAY_API_KEY.\n"
            "For StockSnap.io or Kaboompics photos, download them manually and run --process-local <dir>.",
            file=sys.stderr,
        )
        sys.exit(1)

    attr_path = out_dir / "attributions.json"
    attributions: List[dict] = []
    used_urls = set()
    if attr_path.is_file():
        try:
            attributions = json.loads(attr_path.read_text(encoding="utf-8"))
            for row in attributions:
                if row.get("sourceUrl"):
                    used_urls.add(row["sourceUrl"])
        except Exception:
            attributions = []

    downloaded = 0
    skipped = 0

    for listing in listings:
        category = listing["category"]
        slug = listing["slug"]
        for photo in listing["photos"]:
            dest = _safe_child_path(out_dir, category, slug, photo["fileName"])
            if dest.is_file() and dest.stat().st_size > 1024:
                skipped += 1
                continue

            query = photo["searchQuery"]
            preferred = photo.get("preferredSource", "pexels")
            order = [preferred] + [s for s in ("pexels", "unsplash", "pixabay") if s != preferred]

            hit = None
            for provider in order:
                try:
                    if provider == "pexels" and pexels_key:
                        hit = search_pexels(query, pexels_key, used_urls)
                    elif provider == "unsplash" and unsplash_key:
                        hit = search_unsplash(query, unsplash_key, used_urls)
                    elif provider == "pixabay" and pixabay_key:
                        hit = search_pixabay(query, pixabay_key, used_urls)
                except Exception as exc:
                    print(f"[WARN] {provider} query failed for {photo['fileName']}: {exc}")
                if hit:
                    break

            if not hit:
                print(f"[MISS] No unique API match for {photo['fileName']} (query={query!r})")
                continue

            url, credit = hit
            try:
                raw = download_bytes(url)
                size_bytes, quality = encode_webp_target_size(raw, dest)
                used_urls.add(url)
                attributions.append(
                    {
                        "file": str(dest.relative_to(out_dir)).replace("\\", "/"),
                        "listingSlug": slug,
                        "sourceUrl": url,
                        "credit": credit,
                        "sizeKB": round(size_bytes / 1024, 1),
                    }
                )
                downloaded += 1
                print(f"[OK] {dest.name} ({size_bytes // 1024} KB, q={quality}) — {credit}")
                time.sleep(0.25)
            except Exception as exc:
                print(f"[ERR] Failed {photo['fileName']}: {exc}")

    out_dir.mkdir(parents=True, exist_ok=True)
    attr_path.write_text(json.dumps(attributions, indent=2), encoding="utf-8")
    print(f"\nDownloaded & converted: {downloaded} | Skipped existing: {skipped} | Credits: {attr_path}")


def verify_output(out_dir: Path, listings: List[dict]) -> None:
    expected = 0
    ok = 0
    issues = 0
    for listing in listings:
        category = listing["category"]
        slug = listing["slug"]
        for photo in listing["photos"]:
            expected += 1
            fp = out_dir / category / slug / photo["fileName"]
            if not fp.is_file():
                issues += 1
                print(f"[MISSING] {category}/{slug}/{photo['fileName']}")
                continue
            raw = fp.read_bytes()
            if detect_safe_magic(raw) != "WEBP":
                issues += 1
                print(f"[INVALID] Not a valid WebP binary: {fp}")
                continue
            size_kb = len(raw) / 1024
            if size_kb < 40 or size_kb > 240:
                print(f"[SIZE_WARN] {fp.name}: {size_kb:.1f} KB (target 100-200 KB)")
            ok += 1

    print(f"\nVerified WebP assets: {ok}/{expected} | Issues: {issues}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Homexa safe WebP property image pipeline")
    parser.add_argument("--catalog", type=Path, default=DEFAULT_CATALOG_PATH)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUTPUT_DIR)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--process-local", type=Path, help="Convert local downloaded images to 1200x800 WebP")
    group.add_argument("--fetch-apis", action="store_true", help="Fetch via official Pexels/Unsplash/Pixabay APIs")
    group.add_argument("--verify", action="store_true", help="Verify staged WebP files against the 140-image manifest")
    args = parser.parse_args()

    listings = load_catalog(args.catalog)
    if args.process_local:
        process_local_dir(args.process_local, args.out, listings)
    elif args.fetch_apis:
        fetch_from_apis(args.out, listings)
    elif args.verify:
        verify_output(args.out, listings)


if __name__ == "__main__":
    main()
