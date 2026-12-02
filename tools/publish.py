#!/usr/bin/env python3
"""Publish one Markt-Digest edition to the app (GitHub Pages, branch main).

    python3 tools/publish.py /path/to/edition.json            # validate, copy images, prune, index, commit, push
    python3 tools/publish.py edition.json --no-push            # same, but stop before git
    python3 tools/publish.py edition.json --check              # validate only, write nothing

Input JSON: see app-publish.md (schema 1). Images in the input may be given as
{"file": "/local/path.png"} or {"url": "https://..."}; they are copied/downloaded
into assets/<edition-id>/ and rewritten to {"src": "assets/<edition-id>/<name>"}.
Editions older than 7 calendar days (Zurich date, today included) are removed,
together with their images. index.json is regenerated from editions/*.json.
"""
import argparse
import datetime as dt
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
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
    need(ed["lead"].get("id") in ids, "lead.id must be the id of one item")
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


def materialize(image, ed_id, name, write):
    """Copy/download one image into assets/<ed_id>/ and return the cleaned dict."""
    out = {k: v for k, v in image.items() if k not in ("file", "url")}
    if "file" in image or "url" in image:
        if "file" in image:
            src = image["file"]
            need(os.path.isfile(src), f"image file not found: {src}")
            ext = ext_for(src)
            data = None
        else:
            need(is_http(image["url"]), f"bad image url: {image['url']}")
            req = urllib.request.Request(image["url"], headers={"User-Agent": "Mozilla/5.0 markt-digest"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
                ext = ext_for(image["url"], r.headers.get("Content-Type"))
        rel = f"assets/{ed_id}/{name}{ext}"
        dest = os.path.join(ROOT, rel)
        if write:
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            if data is None:
                shutil.copyfile(src, dest)
            else:
                with open(dest, "wb") as f:
                    f.write(data)
            out["ratio"] = ratio_of(dest, image.get("ratio", "16/9"))
        else:
            out["ratio"] = image.get("ratio", "16/9")
        out["src"] = rel
    else:
        need(str(image.get("src", "")).startswith("assets/"), "image needs file, url or an existing assets/ src")
    need(image.get("alt"), f"image {name}: alt text required")
    out.setdefault("ratio", "16/9")
    return out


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
    for it in ed["items"]:
        if it.get("image"):
            it["image"] = materialize(it["image"], ed_id, f"{it['id']}-0", write)
        it["extra_images"] = [materialize(im, ed_id, f"{it['id']}-{n + 1}", write) for n, im in enumerate(it["extra_images"])]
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
