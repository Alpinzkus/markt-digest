#!/usr/bin/env python3
"""Publish a Breaking News item (Black-Swan short message) to the Markt-Digest app, without waiting for the next daily edition.

    python3 tools/publish_breaking.py --headline "…" --what "…" --why "…" \\
        --source-url https://x.com/<handle>/status/<id> [--source-title "…"] [--source-site X] \\
        [--image-url https://…jpg --image-alt "…" [--image-caption "…"]] [--published ISO] [--hours 24] [--id my-id]
    python3 tools/publish_breaking.py --entry item.json        # same fields as JSON object (see docs/10-breaking-und-badge.md)
    python3 tools/publish_breaking.py --list                   # show the items in breaking.json
    python3 tools/publish_breaking.py --remove <id>            # remove an item (and its image)
    add --check to validate only, --no-push to stop before git, --test to publish a test item (only visible with ?test=1)

The app (breaking.json at the repo root) shows each active item as a "Breaking News" band directly under the cover of the newest
edition, before "In diesem Heft", until `expires` (default 24 h after `published`, at most 48 h). Dedupe: an item with the same id or
the same source URL is skipped (exit code 0, "SKIPPED"). Expired items older than 7 days are pruned on every run (and by publish.py).
Never pushes with --force.
"""
import argparse
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import publish as P  # reuse image download, url helpers, Bad/need

ROOT = P.ROOT
BREAKING = os.path.join(ROOT, "breaking.json")
ZURICH = ZoneInfo("Europe/Zurich")
DEFAULT_HOURS, MAX_HOURS, KEEP_DAYS = 24, 48, 7
MAX_ACTIVE = 3


def now():
    return dt.datetime.now(ZURICH).replace(microsecond=0)


def load():
    if os.path.isfile(BREAKING):
        with open(BREAKING, encoding="utf-8") as f:
            return json.load(f)
    return {"schema": 1, "updated": now().isoformat(), "items": []}


def save(data):
    data["updated"] = now().isoformat()
    data["items"].sort(key=lambda i: i["published"], reverse=True)
    with open(BREAKING, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def slug(text, n=40):
    s = re.sub(r"[^a-z0-9]+", "-", text.lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")).strip("-")
    return (s[:n].rstrip("-")) or "meldung"


def iso_tz(v, what):
    try:
        d = dt.datetime.fromisoformat(v)
    except (TypeError, ValueError):
        raise P.Bad(f"{what} must be an ISO timestamp with time zone")
    P.need(d.tzinfo is not None, f"{what} needs a time zone offset (e.g. +01:00)")
    return d


def text(o, key, mx, mn=1):
    v = o.get(key)
    P.need(isinstance(v, str) and mn <= len(v.strip()) <= mx, f"{key}: required text, {mn}-{mx} characters")
    o[key] = v.strip()


def validate(item):
    for k in ("headline", "what", "why", "source"):
        P.need(k in item, f"missing field: {k}")
    text(item, "headline", 120, 8)
    text(item, "what", 400, 20)
    text(item, "why", 220, 10)
    s = item["source"]
    P.need(isinstance(s, dict) and P.is_http(s.get("url")) and s.get("title"), "source needs title and http(s) url")
    s.setdefault("site", urllib.parse.urlparse(s["url"]).netloc.replace("www.", ""))
    pub = iso_tz(item.get("published") or now().isoformat(), "published")
    item["published"] = pub.isoformat()
    exp = item.get("expires")
    exp = iso_tz(exp, "expires") if exp else pub + dt.timedelta(hours=DEFAULT_HOURS)
    P.need(pub < exp <= pub + dt.timedelta(hours=MAX_HOURS), f"expires must be after published and at most {MAX_HOURS} h later")
    item["expires"] = exp.isoformat()
    item["test"] = bool(item.get("test"))
    item.setdefault("id", f"{pub.strftime('%Y-%m-%d-%H%M')}-{slug(item['headline'])}")
    P.need(re.match(r"^[a-z0-9][a-z0-9-]*$", item["id"]), f"id not url-safe: {item['id']}")
    if item.get("image"):
        im = item["image"]
        P.need(isinstance(im, dict) and (im.get("url") or im.get("file") or str(im.get("src", "")).startswith("assets/breaking/")) and im.get("alt"), "image needs url or file, and alt")
    return item


def prune(data, ref=None):
    ref = ref or now()
    keep, gone = [], []
    for i in data["items"]:
        (gone if dt.datetime.fromisoformat(i["expires"]) < ref - dt.timedelta(days=KEEP_DAYS) else keep).append(i)
    for i in gone:
        drop_assets(i["id"])
    data["items"] = keep
    return [i["id"] for i in gone]


def drop_assets(item_id):
    d = os.path.join(ROOT, "assets", "breaking")
    if os.path.isdir(d):
        for fn in os.listdir(d):
            if fn.rsplit(".", 1)[0] == item_id:
                os.remove(os.path.join(d, fn))
        if not os.listdir(d):
            os.rmdir(d)


def git(*args, check=True):
    return subprocess.run(["git", "-C", ROOT, *args], check=check, text=True, capture_output=True)


def push(message):
    git("pull", "--rebase", "--autostash", "origin", "main", check=False)
    git("add", "-A")
    if git("status", "--porcelain").stdout.strip():
        git("commit", "-m", message)
    for _ in (1, 2):
        r = git("push", "origin", "main", check=False)
        if r.returncode == 0:
            print("pushed. Live in ~1 minute at", P.PAGES_URL)
            return
        git("pull", "--rebase", "--autostash", "origin", "main", check=False)
    print(r.stderr, file=sys.stderr)
    sys.exit("push failed")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--entry", help="JSON file with one item (fields as in docs/10-breaking-und-badge.md)")
    ap.add_argument("--headline"); ap.add_argument("--what"); ap.add_argument("--why")
    ap.add_argument("--source-url"); ap.add_argument("--source-title"); ap.add_argument("--source-site")
    ap.add_argument("--image-url"); ap.add_argument("--image-file"); ap.add_argument("--image-alt"); ap.add_argument("--image-caption")
    ap.add_argument("--published"); ap.add_argument("--hours", type=int); ap.add_argument("--id")
    ap.add_argument("--test", action="store_true", help="test item: only visible in the app with ?test=1")
    ap.add_argument("--remove", metavar="ID"); ap.add_argument("--list", action="store_true")
    ap.add_argument("--check", action="store_true"); ap.add_argument("--no-push", action="store_true")
    a = ap.parse_args()

    data = load()
    if a.list:
        for i in data["items"]:
            state = "TEST " if i.get("test") else ""
            live = "aktiv" if dt.datetime.fromisoformat(i["expires"]) > now() else "abgelaufen"
            print(f"{i['id']}  {state}{live}  bis {i['expires']}  {i['headline']}")
        print(f"{len(data['items'])} item(s)")
        return
    if a.remove:
        P.need(any(i["id"] == a.remove for i in data["items"]), f"id not found: {a.remove}")
        data["items"] = [i for i in data["items"] if i["id"] != a.remove]
        drop_assets(a.remove)
        prune(data)
        save(data)
        print(f"removed {a.remove}")
        if not a.no_push:
            push(f"Breaking entfernt: {a.remove}")
        return

    if a.entry:
        with open(a.entry, encoding="utf-8") as f:
            item = json.load(f)
    else:
        P.need(a.headline and a.what and a.why and a.source_url, "--headline, --what, --why and --source-url are required (or --entry file.json)")
        item = {"headline": a.headline, "what": a.what, "why": a.why,
                "source": {"url": a.source_url, "title": a.source_title or a.headline, **({"site": a.source_site} if a.source_site else {})}}
        if a.image_url or a.image_file:
            item["image"] = {("url" if a.image_url else "file"): a.image_url or a.image_file, "alt": a.image_alt or "", **({"caption": a.image_caption} if a.image_caption else {})}
        if a.published: item["published"] = a.published
        if a.hours:
            P.need(0 < a.hours <= MAX_HOURS, f"--hours: 1-{MAX_HOURS}")
            pub = iso_tz(a.published or now().isoformat(), "published")
            item["expires"] = (pub + dt.timedelta(hours=a.hours)).isoformat()
        if a.id: item["id"] = a.id
    if a.test:
        item["test"] = True
    item = validate(item)

    key = P.norm_url(item["source"]["url"])
    for i in data["items"]:
        if i["id"] == item["id"] or P.norm_url(i["source"]["url"]) == key:
            print(f"SKIPPED duplicate: {i['id']} (same id or source url already in breaking.json)")
            return
    active = [i for i in data["items"] if dt.datetime.fromisoformat(i["expires"]) > now() and not i.get("test")]
    if not item["test"] and len(active) >= MAX_ACTIVE:
        print(f"WARN {len(active)} breaking items already active; the app shows the newest {MAX_ACTIVE}", file=sys.stderr)

    write = not a.check
    if item.get("image"):
        try:
            img = P.try_candidate(item["image"], "breaking", item["id"], write)
            img.setdefault("source", "other")
            item["image"] = img
        except Exception as e:
            print(f"WARN image dropped: {e}", file=sys.stderr)
            item.pop("image", None)
    if a.check:
        print(f"OK: {item['id']} valid" + (" (test)" if item["test"] else ""))
        return
    data["items"].append(item)
    pruned = prune(data)
    save(data)
    print(f"wrote breaking.json: {item['id']}{' (TEST, only visible with ?test=1)' if item['test'] else ''}; visible until {item['expires']}; pruned: {pruned or 'none'}")
    if not a.no_push:
        push(f"Breaking{' (Test)' if item['test'] else ''}: {item['id']}")


if __name__ == "__main__":
    try:
        main()
    except P.Bad as e:
        sys.exit(f"INVALID BREAKING ITEM: {e}")
