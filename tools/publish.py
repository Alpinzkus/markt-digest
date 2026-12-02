#!/usr/bin/env python3
"""Publish one Markt-Digest edition to the app (GitHub Pages, branch main).

    python3 tools/publish.py /path/to/edition.json            # validate, copy images, prune, index, commit, push
    python3 tools/publish.py edition.json --no-push            # same, but stop before git
    python3 tools/publish.py edition.json --check              # validate only, write nothing

Input JSON: see app-publish.md (schema 1). Images in the input may be given as
{"file": "/local/path.png"} or {"url": "https://..."}; they are copied/downloaded
into assets/<edition-id>/ and rewritten to {"src": "assets/<edition-id>/<name>"}.
Image resolution per item, first success wins: `image`, then `image_fallbacks[]`
(in order), then `og_url` (og:image / twitter:image of that page). If nothing works the
item gets no image and the app draws a styled placeholder (section colour + handle).
The result of every item is printed ("IMAGES:" lines) and stored as image.source.
Editions older than 7 calendar days (Zurich date, today included) are removed,
together with their images. index.json is regenerated from editions/*.json.
"""
import argparse
import datetime as dt
import html
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
EDITIONS = os.path.join(ROOT, "editions")
ASSETS = os.path.join(ROOT, "assets")
KEEP_DAYS = 7
MIN_KEEP = 2  # never prune below this many editions
SECTIONS = ["makro", "geopolitik", "aktien", "tech", "krypto"]
HORIZONS = ["kurzfristig", "mittelfristig", "langfristig"]
SLOTS = {"morgen": "Morgenausgabe", "abend": "Abendausgabe"}
IMAGE_SOURCES = ["photo", "video_preview", "article_cover", "quoted_photo", "link_card", "other"]
MIN_IMAGE_WIDTH = 200
UA = "Mozilla/5.0 (compatible; markt-digest-publisher)"
PAGES_URL = "https://alpinzkus.github.io/markt-digest/"


class Bad(Exception):
    pass


def need(cond, msg):
    if not cond:
        raise Bad(msg)


def is_http(u):
    return isinstance(u, str) and re.match(r"^https?://", u) is not None


def validate(ed):
    need(isinstance(ed, dict), "edition must be an object")
    for k in ("date", "slot", "published", "masthead", "lead", "items"):
        need(k in ed, f"missing field: {k}")
    need(re.match(r"^\d{4}-\d{2}-\d{2}$", ed["date"]), "date must be YYYY-MM-DD")
    dt.date.fromisoformat(ed["date"])
    need(ed["slot"] in SLOTS, "slot must be 'morgen' or 'abend'")
    dt.datetime.fromisoformat(ed["published"])
    need(isinstance(ed["masthead"], dict) and ed["masthead"].get("line"), "masthead.line required")
    ed.setdefault("id", f"{ed['date']}-{ed['slot']}")
    need(ed["id"] == f"{ed['date']}-{ed['slot']}", "id must be <date>-<slot>")
    need(isinstance(ed["items"], list) and ed["items"], "items must be a non-empty list")
    ids = set()
    for it in ed["items"]:
        for k in ("id", "section", "headline", "abstract", "impact", "byline", "sources"):
            need(k in it, f"item {it.get('id', '?')}: missing {k}")
        need(re.match(r"^[a-z0-9][a-z0-9-]*$", it["id"]), f"item id not url-safe: {it['id']}")
        need(it["id"] not in ids, f"duplicate item id: {it['id']}")
        ids.add(it["id"])
        need(it["section"] in SECTIONS, f"item {it['id']}: section must be one of {SECTIONS}")
        need(isinstance(it["impact"], list) and it["impact"], f"item {it['id']}: impact required (with horizon)")
        for leg in it["impact"]:
            need(leg.get("stance") in ("Bullish", "Bearish"), f"item {it['id']}: stance must be Bullish/Bearish")
            need(leg.get("asset"), f"item {it['id']}: impact asset required")
            need(leg.get("horizon") in HORIZONS, f"item {it['id']}: horizon must be one of {HORIZONS}")
        need(it["sources"], f"item {it['id']}: at least one source link")
        for s in it["sources"]:
            need(is_http(s.get("url")) and s.get("title"), f"item {it['id']}: source needs title and http(s) url")
        it.setdefault("tweets", [])
        it.setdefault("extra_images", [])
        it.setdefault("image_fallbacks", [])
        if not it.get("handle"):
            m = re.search(r"@([A-Za-z0-9_]{1,15})", it["byline"])
            need(m, f"item {it['id']}: handle missing and no @handle in byline")
            it["handle"] = m.group(1)
        it["handle"] = it["handle"].lstrip("@")
    need(ed["lead"].get("id") in ids, "lead.id must be the id of one item")
    lines = ed.get("cover_lines")
    need(isinstance(lines, list) and lines, "cover_lines required: 3-5 short teasers (Anrisse) for other top stories")
    others = len(ids) - 1
    need(len(lines) <= 5, "cover_lines: at most 5")
    need(len(lines) >= min(3, others), "cover_lines: at least 3 (fewer only if the edition has fewer other items)")
    seen = set()
    for ln in lines:
        need(ln.get("item") in ids and ln["item"] != ed["lead"]["id"], "cover_lines[].item must be an item id other than the lead")
        need(ln["item"] not in seen, "cover_lines: each item at most once")
        seen.add(ln["item"])
        need(isinstance(ln.get("text"), str) and 3 <= len(ln["text"]) <= 80, "cover_lines[].text: 3-80 characters (short Anriss, not the full headline)")
    return ed


def ext_for(path_or_url, content_type=None):
    ext = os.path.splitext(re.sub(r"[?#].*$", "", path_or_url))[1].lower()
    if ext in (".jpg", ".jpeg", ".png", ".webp", ".gif"):
        return ".jpg" if ext == ".jpeg" else ext
    guess = mimetypes.guess_extension(content_type or "") or ".jpg"
    return ".jpg" if guess == ".jpe" else guess


def ratio_of(path, fallback):
    try:
        from PIL import Image
        with Image.open(path) as im:
            return f"{im.width}/{im.height}"
    except Exception:
        return fallback


def _fetch(url, limit=None):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read(limit) if limit else r.read()
        return data, r.headers.get("Content-Type", "")


def og_image_url(page_url):
    """Return the og:image / twitter:image URL of a page, or None."""
    need(is_http(page_url), f"bad og_url: {page_url}")
    html_text = _fetch(page_url, 700000)[0].decode("utf-8", "replace")
    for tag in re.findall(r"<meta\b[^>]*>", html_text, flags=re.I):
        if re.search(r"""(?:property|name)\s*=\s*["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["']""", tag, flags=re.I):
            m = re.search(r"""content\s*=\s*["']([^"']+)["']""", tag, flags=re.I)
            if m:
                return urllib.parse.urljoin(page_url, html.unescape(m.group(1)))
    return None


def _store(data_or_path, ext, ed_id, name, write):
    rel = f"assets/{ed_id}/{name}{ext}"
    dest = os.path.join(ROOT, rel)
    if write:
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        if isinstance(data_or_path, bytes):
            with open(dest, "wb") as f:
                f.write(data_or_path)
        else:
            shutil.copyfile(data_or_path, dest)
    return rel, dest


def try_candidate(cand, ed_id, name, write):
    """Copy/download one image candidate. Returns the cleaned image dict or raises Bad/Exception."""
    out = {k: v for k, v in cand.items() if k not in ("file", "url")}
    if "file" in cand:
        src = cand["file"]
        need(os.path.isfile(src), f"file not found: {src}")
        ext, data = ext_for(src), src
    elif "url" in cand:
        need(is_http(cand["url"]), f"bad url: {cand['url']}")
        data, ctype = _fetch(cand["url"])
        need(ctype.startswith("image/") or ext_for(cand["url"]) != ".jpg" or data[:3] == b"\xff\xd8\xff", f"not an image ({ctype or 'no content-type'})")
        ext = ext_for(cand["url"], ctype)
    else:
        need(str(cand.get("src", "")).startswith("assets/"), "candidate needs file, url or an existing assets/ src")
        return out
    rel, dest = _store(data, ext, ed_id, name, write)
    if write:
        try:
            from PIL import Image
            with Image.open(dest) as im:
                need(im.width >= MIN_IMAGE_WIDTH, f"image too small ({im.width}px)")
                out["ratio"] = f"{im.width}/{im.height}"
        except ImportError:
            out["ratio"] = cand.get("ratio", "16/9")
        except Bad:
            os.remove(dest)
            raise
        except Exception as e:
            os.remove(dest)
            raise Bad(f"unreadable image: {e}")
    else:
        out["ratio"] = cand.get("ratio", "16/9")
    out["src"] = rel
    return out


def resolve_item_image(it, ed_id, write):
    """image -> image_fallbacks[] -> og_url -> None. Records source and the attempts made."""
    cands = []
    if it.get("image"):
        cands.append(("image", it["image"]))
    for n, c in enumerate(it.get("image_fallbacks", [])):
        cands.append((f"image_fallbacks[{n}]", c))
    if it.get("og_url"):
        cands.append(("og_url", {"og": it["og_url"]}))
    attempts = []
    for label, cand in cands:
        try:
            if "og" in cand:
                u = og_image_url(cand["og"])
                need(u, "no og:image/twitter:image on page")
                cand = {"url": u, "alt": it["headline"], "caption": "Bild von " + urllib.parse.urlparse(cand["og"]).netloc, "source": "link_card"}
            img = try_candidate(cand, ed_id, f"{it['id']}-0", write)
            need(img.get("alt"), "alt text required")
            img.setdefault("source", "photo" if label == "image" else "other")
            need(img["source"] in IMAGE_SOURCES, f"image.source must be one of {IMAGE_SOURCES}")
            return img, attempts
        except Exception as e:
            attempts.append(f"{label}: {e}")
    return None, attempts


def materialize(image, ed_id, name, write):
    """Extra images (inside '+ Mehr'): a failure here only drops that image."""
    try:
        img = try_candidate(image, ed_id, name, write)
        need(img.get("alt"), "alt text required")
        return img
    except Exception as e:
        print(f"WARN extra image {name} dropped: {e}", file=sys.stderr)
        return None


def summarize(ed):
    lead = next(i for i in ed["items"] if i["id"] == ed["lead"]["id"])
    return {
        "id": ed["id"], "date": ed["date"], "slot": ed["slot"],
        "label": ed.get("label") or SLOTS[ed["slot"]],
        "published": ed["published"], "count": len(ed["items"]),
        "lead": lead["headline"],
    }


def rebuild_index():
    eds = []
    for fn in os.listdir(EDITIONS):
        if fn.endswith(".json"):
            with open(os.path.join(EDITIONS, fn), encoding="utf-8") as f:
                eds.append(summarize(json.load(f)))
    eds.sort(key=lambda e: e["published"], reverse=True)
    index = {"schema": 1, "updated": dt.datetime.now(ZoneInfo("Europe/Zurich")).isoformat(timespec="seconds"), "editions": eds}
    with open(os.path.join(ROOT, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return index


def prune(today):
    cutoff = today - dt.timedelta(days=KEEP_DAYS - 1)
    found = []
    for fn in os.listdir(EDITIONS):
        if fn.endswith(".json"):
            with open(os.path.join(EDITIONS, fn), encoding="utf-8") as f:
                e = json.load(f)
            found.append((e["published"], e["id"], dt.date.fromisoformat(e["date"])))
    found.sort(reverse=True)
    removed = []
    for pos, (_, ed_id, d) in enumerate(found):
        if d < cutoff and pos >= MIN_KEEP:
            os.remove(os.path.join(EDITIONS, ed_id + ".json"))
            shutil.rmtree(os.path.join(ASSETS, ed_id), ignore_errors=True)
            removed.append(ed_id)
    return removed


def git(*args, check=True):
    return subprocess.run(["git", "-C", ROOT, *args], check=check, text=True, capture_output=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("edition")
    ap.add_argument("--no-push", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--today", help="override today's Zurich date (YYYY-MM-DD), for tests")
    a = ap.parse_args()

    with open(a.edition, encoding="utf-8") as f:
        ed = validate(json.load(f))
    write = not a.check
    ed_id = ed["id"]
    if write:
        shutil.rmtree(os.path.join(ASSETS, ed_id), ignore_errors=True)
    report = []
    for it in ed["items"]:
        if a.check:
            report.append(f"IMAGES: {it['id']}: not resolved in --check mode")
            continue
        img, attempts = resolve_item_image(it, ed_id, write)
        it.pop("image", None)
        it.pop("image_fallbacks", None)
        it.pop("og_url", None)
        if img:
            it["image"] = img
            note = f"{img['source']} ({img['src']})" + (f"; skipped: {' | '.join(attempts)}" if attempts else "")
        else:
            note = "PLACEHOLDER (no image found)" + (f"; tried: {' | '.join(attempts)}" if attempts else "; no candidates given" + (f", reason: {it['image_missing_reason']}" if it.get("image_missing_reason") else ""))
        report.append(f"IMAGES: {it['id']}: {note}")
        extras = [materialize(im, ed_id, f"{it['id']}-{n + 1}", write) for n, im in enumerate(it["extra_images"])]
        it["extra_images"] = [e for e in extras if e]
    print("\n".join(report))
    if a.check:
        print(f"OK: {ed_id} valid, {len(ed['items'])} items")
        return

    os.makedirs(EDITIONS, exist_ok=True)
    with open(os.path.join(EDITIONS, ed_id + ".json"), "w", encoding="utf-8") as f:
        json.dump(ed, f, ensure_ascii=False, indent=2)
        f.write("\n")
    today = dt.date.fromisoformat(a.today) if a.today else dt.datetime.now(ZoneInfo("Europe/Zurich")).date()
    removed = prune(today)
    index = rebuild_index()
    print(f"wrote editions/{ed_id}.json; pruned: {removed or 'none'}; index: {[e['id'] for e in index['editions']]}")
    if a.no_push:
        return

    git("pull", "--rebase", "--autostash", "origin", "main", check=False)
    git("add", "-A")
    if git("status", "--porcelain").stdout.strip():
        git("commit", "-m", f"Ausgabe {ed_id}")
    for attempt in (1, 2):
        r = git("push", "origin", "main", check=False)
        if r.returncode == 0:
            break
        git("pull", "--rebase", "--autostash", "origin", "main", check=False)
    else:
        print(r.stderr, file=sys.stderr)
        sys.exit("push failed")
    print("pushed. Live in ~1 minute at", PAGES_URL)


if __name__ == "__main__":
    try:
        main()
    except Bad as e:
        sys.exit(f"INVALID EDITION: {e}")
