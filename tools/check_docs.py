#!/usr/bin/env python3
"""Check that docs/ still describes the code (anti-drift, see docs/SYNC.md).

    python3 tools/check_docs.py                       # run all checks; exit 1 on errors, warnings never fail
    python3 tools/check_docs.py --record routines/markt-digest-taeglich.md --status wörtlich
                                                      # store the current prompt hash of a routine file in docs/routines/VERSIONS.json

Checks:
  1. docs mention the current service worker cache version (md-shell-vN in sw.js)
  2. every section / horizon / slot / category / status / image source / deep-dive type and every required
     schema key found in tools/publish.py appears somewhere in docs/
  3. every tools/*.py script is mentioned in docs/07-werkzeuge.md
  4. each docs/routines/*.md prompt (between the PROMPT-START/PROMPT-END markers) matches the hash in
     docs/routines/VERSIONS.json (error); a prompt that is only 'rekonstruiert' (not verbatim) is a warning
  5. code newer than docs by git timestamp (warning)
  6. no e-mail addresses in docs (error; the repo is public)
publish.py --check calls run() and prints the result as warnings only.
"""
from __future__ import annotations

import argparse
import ast
import datetime as dt
import glob
import hashlib
import json
import os
import re
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DOCS = os.path.join(ROOT, "docs")
ROUTINES = os.path.join(DOCS, "routines")
VERSIONS = os.path.join(ROUTINES, "VERSIONS.json")
START, END = "<!-- PROMPT-START -->", "<!-- PROMPT-END -->"
CODE_FILES = ["index.html", "style.css", "app.js", "sw.js", "manifest.json", "tools/publish.py", "tools/publish_breaking.py", "tools/deepdive_pool.py",
              "tools/original_from_x.py", "tools/original_from_web.py", "tools/make_icons.py"]
LISTS = ["SECTIONS", "HORIZONS", "SLOTS", "IMAGE_SOURCES", "WEEK_CATEGORIES", "WEEK_STATUS", "DD_TYPES"]


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def docs_text():
    parts = []
    for p in sorted(glob.glob(os.path.join(DOCS, "**", "*.md"), recursive=True)):
        parts.append(read(p))
    return "\n".join(parts)


def prompt_of(path):
    t = read(path)
    if START not in t or END not in t:
        return None
    return t.split(START, 1)[1].split(END, 1)[0].strip()


def sha(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def load_versions():
    if os.path.isfile(VERSIONS):
        with open(VERSIONS, encoding="utf-8") as f:
            return json.load(f)
    return {}


def record(rel, status):
    path = os.path.join(DOCS, rel) if not os.path.isabs(rel) else rel
    p = prompt_of(path)
    if p is None:
        sys.exit(f"{rel}: PROMPT-START/PROMPT-END markers missing")
    if status not in ("wörtlich", "rekonstruiert"):
        sys.exit("--status must be 'wörtlich' or 'rekonstruiert'")
    v = load_versions()
    key = os.path.relpath(path, DOCS)
    v[key] = {"sha256": sha(p), "status": status, "recorded": dt.date.today().isoformat()}
    with open(VERSIONS, "w", encoding="utf-8") as f:
        json.dump(v, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")
    print(f"recorded {key}: {status}, {v[key]['sha256'][:12]}")


def publish_constants():
    src = read(os.path.join(ROOT, "tools", "publish.py"))
    tree = ast.parse(src)
    out = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name) and node.targets[0].id in LISTS:
            try:
                val = ast.literal_eval(node.value)
            except ValueError:
                continue
            out[node.targets[0].id] = list(val.keys()) if isinstance(val, dict) else list(val)
    keys = set()
    for m in re.finditer(r"for k in \(([^)]*)\)", src):
        keys.update(re.findall(r'"([A-Za-z_]+)"', m.group(1)))
    keys.update({"schema", "week_ahead", "deep_dive", "cover_lines", "unlisted"})
    return out, sorted(keys)


def git_ts(*paths):
    try:
        r = subprocess.run(["git", "-C", ROOT, "log", "-1", "--format=%ct", "--", *paths], capture_output=True, text=True, check=True)
        return int(r.stdout.strip() or 0)
    except Exception:
        return 0


def dirty(paths):
    try:
        r = subprocess.run(["git", "-C", ROOT, "status", "--porcelain", "--", *paths], capture_output=True, text=True, check=True)
        return [ln[3:] for ln in r.stdout.splitlines()]
    except Exception:
        return []


def run():
    """Return (errors, warnings) as lists of strings."""
    errors, warns = [], []
    if not os.path.isdir(DOCS):
        return ["docs/ folder missing"], warns
    text = docs_text()
    # 1. SW cache version
    sw = read(os.path.join(ROOT, "sw.js"))
    m = re.search(r'var SHELL = "(md-shell-v\d+)"', sw)
    if not m:
        warns.append("sw.js: SHELL cache version not found")
    elif m.group(1) not in read(os.path.join(DOCS, "01-architektur.md")):
        errors.append(f"docs/01-architektur.md does not mention the current cache version {m.group(1)} (sw.js)")
    # 2. schema vocabulary
    consts, keys = publish_constants()
    for name, vals in consts.items():
        for v in vals:
            if v not in text:
                errors.append(f"docs do not mention {name} value '{v}' (tools/publish.py)")
    for k in keys:
        if k not in text:
            errors.append(f"docs do not mention schema key '{k}' (tools/publish.py)")
    # 3. tools mentioned
    wz = read(os.path.join(DOCS, "07-werkzeuge.md"))
    for p in sorted(glob.glob(os.path.join(ROOT, "tools", "*.py"))):
        name = os.path.basename(p)
        if name not in wz:
            errors.append(f"docs/07-werkzeuge.md does not mention tools/{name}")
    # 4. routines
    versions = load_versions()
    files = sorted(glob.glob(os.path.join(ROUTINES, "*.md")))
    if not files:
        errors.append("docs/routines/*.md missing")
    for p in files:
        rel = os.path.relpath(p, DOCS)
        pr = prompt_of(p)
        if pr is None:
            errors.append(f"{rel}: PROMPT-START/PROMPT-END markers missing")
            continue
        rec = versions.get(rel)
        if not rec:
            errors.append(f"{rel}: no recorded version; run check_docs.py --record {rel} --status wörtlich|rekonstruiert")
            continue
        if rec["sha256"] != sha(pr):
            errors.append(f"{rel}: prompt text changed since the recorded version ({rec.get('recorded')}). If the saved routine prompt changed, update the file and run check_docs.py --record {rel}; otherwise revert")
        if rec.get("status") != "wörtlich":
            warns.append(f"{rel}: prompt is only '{rec.get('status')}' (not verbatim from the saved routine); paste the saved prompt and re-record")
    # 5. code newer than docs
    code_ts, docs_ts = git_ts(*CODE_FILES), git_ts("docs")
    if code_ts > docs_ts:
        warns.append("code files changed in a commit after the last docs commit (docs/SYNC.md: update docs in the same commit)")
    d = dirty(CODE_FILES)
    if d and not dirty(["docs"]):
        warns.append("uncommitted code changes without docs changes: " + ", ".join(d))
    # 6. e-mail addresses
    for p in sorted(glob.glob(os.path.join(DOCS, "**", "*.md"), recursive=True)):
        for em in re.findall(r"[\w.+-]+@[\w-]+\.[\w.-]+", read(p)):
            errors.append(f"{os.path.relpath(p, ROOT)}: e-mail address '{em}' (repo is public)")
    return errors, warns


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--record", help="routine file relative to docs/ (e.g. routines/markt-digest-taeglich.md)")
    ap.add_argument("--status", default="wörtlich")
    a = ap.parse_args()
    if a.record:
        record(a.record, a.status)
        return
    errors, warns = run()
    for w in warns:
        print("WARN  " + w)
    for e in errors:
        print("ERROR " + e)
    print(f"check_docs: {len(errors)} error(s), {len(warns)} warning(s)")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
