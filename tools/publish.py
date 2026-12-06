#!/usr/bin/env python3
"""Publish one Markt-Digest edition to the app (GitHub Pages, branch main).

    python3 tools/publish.py /path/to/edition.json            # validate, copy images, prune, index, commit, push
    python3 tools/publish.py edition.json --no-push            # same, but stop before git
    python3 tools/publish.py edition.json --check              # validate only, write nothing (also prints docs/ drift warnings, see docs/SYNC.md)

Input JSON: see app-publish.md (schema 1; Monday to Saturday editions need the "week_ahead" object = Wochenvorschau; Sunday editions need the "week_review" object = Wochenrückblick instead and must not carry week_ahead; Saturday and Sunday editions also need the "deep_dive" object = Wochenend-Deep-Dive; "unlisted": true + slot "vorschau" makes a preview that is not listed in index.json). Images in the input may be given as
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
SECTIONS = ["makro", "geopolitik", "aktien", "tech", "europa", "asien", "schweiz", "vietnam", "krypto"]
HORIZONS = ["kurzfristig", "mittelfristig", "langfristig"]
SLOTS = {"morgen": "Morgenausgabe", "abend": "Abendausgabe", "vorschau": "Vorschau"}  # "vorschau" only with "unlisted": true (not in index.json)
IMAGE_SOURCES = ["photo", "video_preview", "article_cover", "quoted_photo", "link_card", "other"]
WEEK_CATEGORIES = ["Daten", "Notenbank", "Earnings", "Politik", "Geopolitik", "IPO", "Feiertag"]
WEEK_STATUS = ["bestätigt", "zu bestätigen", "verschoben", "abgesagt", "erledigt"]
WEEK_DIR = os.path.abspath(os.path.join(ROOT, "..", "week"))  # canonical calendar, outside the public repo
REVIEW_DIR = os.environ.get("MD_REVIEW_DIR") or os.path.abspath(os.path.join(ROOT, "..", "review"))  # persisted Wochenrückblicke, outside the public repo
REVIEW_STATUS = ["neu", "anhaltend", "verstärkt", "abgeschwächt", "gekippt", "umbruch"]
REF_MARK = re.compile(r"\[\^([A-Za-z0-9][A-Za-z0-9_-]*)\]")  # inline citation in week_review texts, e.g. [^r1]
MIN_IMAGE_WIDTH = 200
UA = "Mozilla/5.0 (compatible; markt-digest-publisher)"
PAGES_URL = "https://alpinzkus.github.io/markt-digest/"
SENT = os.path.abspath(os.path.join(ROOT, "..", "sent.jsonl"))  # dedupe store of the routine, outside the public repo
DD_TYPES = ["video", "pdf", "article", "x-article"]
DD_KINDS = ["these", "belege", "gegenargumente", "langfrist", "kontext"]  # kontext is optional, the other four are required
DD_REQUIRED = ["these", "belege", "gegenargumente", "langfrist"]
DD_STALE_DAYS = 21  # warn when the source is older than this


class Bad(Exception):
    pass


def need(cond, msg):
    if not cond:
        raise Bad(msg)


def is_http(u):
    return isinstance(u, str) and re.match(r"^https?://", u) is not None


def is_x_url(u):
    """True for x.com / twitter.com URLs (status or /i/article)."""
    if not is_http(u):
        return False
    host = urllib.parse.urlparse(u).netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    if host.startswith("mobile."):
        host = host[len("mobile."):]
    return host in ("x.com", "twitter.com")


def _iso_tz(v, what):
    need(isinstance(v, str), f"{what}: ISO time with zone required")
    try:
        d = dt.datetime.fromisoformat(v)
    except ValueError:
        raise Bad(f"{what}: not an ISO datetime: {v}")
    need(d.tzinfo is not None, f"{what}: zone missing (e.g. +01:00)")
    return d


def _odds(lst, what):
    need(isinstance(lst, list), f"{what}: odds must be a list")
    for o in lst:
        need(isinstance(o, dict) and o.get("label"), f"{what}: odds[].label required")
        need(isinstance(o.get("pct"), (int, float)) and not isinstance(o.get("pct"), bool) and 0 <= o["pct"] <= 100, f"{what}: odds[].pct must be a number 0-100")
        need(is_http(o.get("url")), f"{what}: odds[].url (link to the market) must be http(s)")
        _iso_tz(o.get("as_of"), f"{what}: odds[].as_of")


def _sources(lst, what):
    need(isinstance(lst, list) and lst, f"{what}: at least one source link")
    for s in lst:
        need(isinstance(s, dict) and is_http(s.get("url")) and s.get("title"), f"{what}: source needs title and http(s) url")


def _text(o, key, what, maxlen=700):
    need(isinstance(o.get(key), str) and o[key].strip(), f"{what}: {key} required")
    need(len(o[key]) <= maxlen, f"{what}: {key} too long (max {maxlen} characters)")


def monday_of(d):
    return d - dt.timedelta(days=d.weekday())


def week_event_ids(wa):
    ids = []
    for day in wa.get("days") or []:
        for e in day.get("events") or []:
            if isinstance(e, dict) and e.get("id"):
                ids.append(e["id"])
    return ids


def load_week_canonical(monday):
    """Return (week_ahead, path, kind) from the week file, else the Monday edition, else (None, None, None)."""
    path = os.path.join(WEEK_DIR, monday.isoformat() + ".json")
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f), path, "week-file"
    mon_ed = os.path.join(EDITIONS, monday.isoformat() + "-morgen.json")
    if os.path.isfile(mon_ed):
        with open(mon_ed, encoding="utf-8") as f:
            ed = json.load(f)
        if ed.get("week_ahead"):
            return ed["week_ahead"], mon_ed, "monday-edition"
    return None, None, None


def write_week_canonical(wa, monday):
    os.makedirs(WEEK_DIR, exist_ok=True)
    path = os.path.join(WEEK_DIR, monday.isoformat() + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(wa, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return path


def validate_result(res, what):
    need(isinstance(res, dict) and isinstance(res.get("actual"), str) and res["actual"].strip(), f"{what}: result.actual required")
    need(len(res["actual"]) <= 400, f"{what}: result.actual too long")
    if res.get("vs"):
        _text(res, "vs", what, 240)
    if res.get("taken_as"):
        _text(res, "taken_as", what, 500)
    if res.get("sources"):
        _sources(res["sources"], what)


def norm_url(u):
    """Canonical key for dedupe: X status id, YouTube video id, else host+path without query, fragment and trailing slash."""
    if not isinstance(u, str):
        return ""
    u = u.strip()
    if re.fullmatch(r"\d{8,}", u):
        return "x:" + u
    m = re.match(r"^https?://(?:www\.|mobile\.)?(?:x|twitter)\.com/[^/]+/status/(\d+)", u, re.I) or re.match(r"^https?://(?:www\.)?(?:x|twitter)\.com/i/(?:web/)?status/(\d+)", u, re.I)
    if m:
        return "x:" + m.group(1)
    m = re.match(r"^https?://(?:www\.|m\.)?youtube\.com/watch\?(?:[^#]*&)?v=([\w-]{11})", u, re.I) or re.match(r"^https?://youtu\.be/([\w-]{11})", u, re.I)
    if m:
        return "yt:" + m.group(1)
    p = urllib.parse.urlparse(u)
    return (re.sub(r"^www\.", "", p.netloc.lower()) + p.path.rstrip("/")).lower()


def youtube_id(u):
    k = norm_url(u)
    return k[3:] if k.startswith("yt:") else None


KOBEISSI_HANDLE = "kobeissiletter"
KL_RULES_FROM = dt.date(2026, 12, 7)  # max 3 primary KL items; KL deep dive at most once per weekend
MAX_KL_PRIMARY = 3


def is_kobeissi_handle(h):
    return (h or "").lstrip("@").lower() == KOBEISSI_HANDLE


def is_kobeissi_deep_dive(dd):
    """True if this deep dive is a Kobeissi Letter piece (URL, author, source_name or handle)."""
    if not isinstance(dd, dict):
        return False
    if is_kobeissi_handle(dd.get("handle")):
        return True
    text = " ".join(str(dd.get(k) or "") for k in ("url", "author", "source_name")).lower()
    return "kobeissiletter" in text.replace(" ", "")


def listed_editions_on(day):
    """Published (not unlisted) editions in editions/ whose date is day."""
    out = []
    if not os.path.isdir(EDITIONS):
        return out
    want = day.isoformat() if hasattr(day, "isoformat") else str(day)
    for fn in os.listdir(EDITIONS):
        if not fn.endswith(".json"):
            continue
        try:
            with open(os.path.join(EDITIONS, fn), encoding="utf-8") as f:
                e = json.load(f)
        except ValueError:
            continue
        if not isinstance(e, dict) or e.get("unlisted"):
            continue
        if e.get("date") == want:
            out.append(e)
    return out


def sent_deep_dive_keys(skip_edition):
    """URL keys of deep dives already used: sent.jsonl and every other published (listed) edition.
    Unlisted previews do not count — a pool pick must still be publishable after a mid-week preview."""
    keys = {}
    if os.path.isfile(SENT):
        with open(SENT, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    e = json.loads(line)
                except ValueError:
                    continue
                if e.get("edition") == skip_edition:
                    continue
                k = norm_url(str(e.get("id", "")))
                if k:
                    keys[k] = f"sent.jsonl ({e.get('date', '?')})"
    if os.path.isdir(EDITIONS):
        for fn in os.listdir(EDITIONS):
            if fn.endswith(".json") and fn[:-5] != skip_edition:
                try:
                    with open(os.path.join(EDITIONS, fn), encoding="utf-8") as f:
                        e = json.load(f)
                except ValueError:
                    continue
                if e.get("unlisted"):
                    continue
                dd = e.get("deep_dive")
                if isinstance(dd, dict) and dd.get("url"):
                    keys[norm_url(dd["url"])] = f"edition {fn[:-5]}"
    return keys


ORIG_TYPE_FOR = {"video": "video", "pdf": "pdf", "article": "article", "x-article": "article"}
BLOCK_TYPES = ["h", "p", "quote", "ul", "img"]


def validate_original(dd):
    """deep_dive.original = the source itself, shown in the app: article (reader view), pdf (page images + PDF file), video (youtube-nocookie player + optional transcript)."""
    w = "deep_dive.original"
    o = dd["original"]
    need(isinstance(o, dict), f"{w} must be an object")
    need(o.get("type") == ORIG_TYPE_FOR[dd["source_type"]], f"{w}.type must be '{ORIG_TYPE_FOR[dd['source_type']]}' for source_type '{dd['source_type']}'")
    if o.get("lang"):
        need(o["lang"] in ("de", "en", "fr", "es"), f"{w}.lang: de/en/fr/es")
    if o["type"] == "article":
        bl = o.get("blocks")
        need(isinstance(bl, list) and len(bl) >= 5, f"{w}.blocks: the FULL article as blocks [{{t:h|p|quote|ul|img}}] (at least 5)")
        chars = 0
        for b in bl:
            need(isinstance(b, dict) and b.get("t") in BLOCK_TYPES, f"{w}.blocks[].t must be one of {BLOCK_TYPES}")
            if b["t"] in ("h", "p", "quote"):
                need(isinstance(b.get("text"), str) and b["text"].strip(), f"{w}.blocks: {b['t']} needs text")
                chars += len(b["text"])
            elif b["t"] == "ul":
                need(isinstance(b.get("items"), list) and b["items"] and all(isinstance(i, str) and i.strip() for i in b["items"]), f"{w}.blocks: ul needs items[]")
                chars += sum(len(i) for i in b["items"])
            else:
                need(b.get("file") or b.get("url") or str(b.get("src", "")).startswith("assets/"), f"{w}.blocks: img needs file, url or src")
                need(b.get("alt"), f"{w}.blocks: img needs alt")
        need(chars >= 1500, f"{w}: article text too short ({chars} characters). The original must be complete, not an excerpt")
        need(chars <= 150000, f"{w}: article text too long")
    elif o["type"] == "pdf":
        f = o.get("file")
        need((isinstance(f, str) and os.path.isfile(f)) or str(o.get("src", "")).startswith("assets/"), f"{w}.file: path of the PDF on the box (or an existing assets/ src)")
        if f:
            with open(f, "rb") as fh:
                need(fh.read(5) == b"%PDF-", f"{w}.file is not a PDF")
            need(os.path.getsize(f) <= 25 * 1024 * 1024, f"{w}.file larger than 25 MB")
    else:
        vid = o.get("video_id")
        need(isinstance(vid, str) and re.fullmatch(r"[\w-]{11}", vid), f"{w}.video_id: 11-character YouTube id")
        yt = youtube_id(dd["url"])
        need(yt is None or yt == vid, f"{w}.video_id does not match deep_dive.url")
        tr = o.get("transcript")
        if tr is not None:
            need(isinstance(tr, list) and all(isinstance(t, dict) and isinstance(t.get("text"), str) and t["text"].strip() for t in tr), f"{w}.transcript: [{{t: '12:30' (optional), text}}]")
        else:
            print(f"WARN {w}.transcript missing: the app shows 'Kein Transkript verfügbar'", file=sys.stderr)


def validate_deep_dive(ed):
    """deep_dive = Wochenend-Deep-Dive (Titelseite + erste Rubrik). Required on Saturday/Sunday (Zurich date), optional otherwise."""
    date = dt.date.fromisoformat(ed["date"])
    dd = ed.get("deep_dive")
    weekend = date.weekday() >= 5
    if dd is None:
        need(not weekend, f"deep_dive is required on Saturday and Sunday editions ({ed['date']} is a {'Saturday' if date.weekday() == 5 else 'Sunday'}): one in-depth analysis as cover story and first section")
        return
    w = "deep_dive"
    need(isinstance(dd, dict), f"{w} must be an object")
    for k in ("headline", "author", "source_name", "source_type", "url", "source_date", "teaser", "summary", "original", "impact", "length"):
        need(k in dd, f"{w}: missing {k}")
    _text(dd, "headline", w, 120)
    _text(dd, "teaser", w, 280)
    _text(dd, "author", w, 120)
    _text(dd, "source_name", w, 120)
    if dd.get("original_title"):
        _text(dd, "original_title", w, 200)
    if dd.get("note"):
        _text(dd, "note", w, 300)
    need(dd["source_type"] in DD_TYPES, f"{w}.source_type must be one of {DD_TYPES}")
    need(is_http(dd["url"]), f"{w}.url must be http(s) (the original document, video or article)")
    if is_x_url(dd["url"]):
        need(dd["source_type"] == "x-article", f"{w}: X Deep Dives must be genuine X Articles (source_type 'x-article'), not a regular post or thread")
    if dd["source_type"] == "x-article":
        need(is_x_url(dd["url"]), f"{w}: source_type 'x-article' requires an x.com or twitter.com URL")
    try:
        sd = dt.date.fromisoformat(dd["source_date"])
    except (TypeError, ValueError):
        raise Bad(f"{w}.source_date must be YYYY-MM-DD (date the source was published)")
    need(sd <= date, f"{w}.source_date ({sd}) is after the edition date ({date})")
    if (date - sd).days > DD_STALE_DAYS:
        print(f"WARN {w}.source_date is {(date - sd).days} days old (prefer sources from the last 1-2 weeks)", file=sys.stderr)
    ln = dd["length"]
    need(isinstance(ln, dict) and ln.get("kind") in ("read", "watch"), f"{w}.length.kind must be 'read' or 'watch'")
    need(isinstance(ln.get("minutes"), int) and not isinstance(ln.get("minutes"), bool) and 1 <= ln["minutes"] <= 600, f"{w}.length.minutes must be an integer 1-600")
    need((ln["kind"] == "watch") == (dd["source_type"] == "video"), f"{w}.length.kind must be 'watch' for video and 'read' otherwise")
    if ln.get("detail"):
        _text(ln, "detail", w + ".length", 60)
    _text(dd, "summary", w, 700)
    need(len(dd["summary"].strip()) >= 120, f"{w}.summary: 120-700 characters (2-3 sentences, the original follows below it)")
    need(len(re.findall(r"[.!?](?:\s|$)", dd["summary"].strip())) <= 4, f"{w}.summary: at most 3 sentences (short lead; the full original is shown in the app)")
    if dd.get("paragraphs") or dd.get("charts"):
        print(f"WARN {w}.paragraphs / charts are ignored (replaced by summary + original)", file=sys.stderr)
        dd.pop("paragraphs", None)
        dd.pop("charts", None)
    validate_original(dd)
    need(isinstance(dd["impact"], list) and dd["impact"], f"{w}.impact required (assets + horizon)")
    for leg in dd["impact"]:
        need(leg.get("stance") in ("Bullish", "Bearish"), f"{w}: impact stance must be Bullish/Bearish")
        need(leg.get("asset"), f"{w}: impact asset required")
        need(leg.get("horizon") in HORIZONS, f"{w}: impact horizon must be one of {HORIZONS}")
    kn = dd.get("key_numbers") or []
    need(isinstance(kn, list) and len(kn) <= 4, f"{w}.key_numbers: at most 4 ({{value,label}}, numbers copied from the source)")
    for n in kn:
        need(isinstance(n, dict) and isinstance(n.get("value"), str) and 1 <= len(n["value"]) <= 14 and isinstance(n.get("label"), str) and 3 <= len(n["label"]) <= 80, f"{w}.key_numbers[]: value (max 14 characters, e.g. '-33 %') and label (max 80) required")
    dd["key_numbers"] = kn
    # hero image is required on the cover (typographic cover is only a last-resort render fallback in the app)
    need(hero_source_available(dd), DD_HERO_HINT)
    dd.setdefault("image_fallbacks", [])
    need((dd.get("image") or {}).get("treatment") in (None, "backdrop"), f"{w}.image.treatment must be omitted or 'backdrop' (blurred backdrop for charts and PDF pages)")
    # dedupe against sent.jsonl and other published editions (unlisted previews do not count)
    key = norm_url(dd["url"])
    used = sent_deep_dive_keys(ed.get("id"))
    need(key not in used, f"{w}.url was already used as a deep dive or sent item: {used.get(key)}. Pick a different source")
    # @KobeissiLetter deep dive at most once per weekend (Sat/Sun), from 2026-12-07 (older editions unchanged)
    date = dt.date.fromisoformat(ed["date"])
    if date >= KL_RULES_FROM and date.weekday() >= 5 and is_kobeissi_deep_dive(dd):
        mon = monday_of(date)
        other = mon + dt.timedelta(days=5 if date.weekday() == 6 else 6)
        for other_ed in listed_editions_on(other):
            if other_ed.get("id") == ed.get("id"):
                continue
            if is_kobeissi_deep_dive(other_ed.get("deep_dive")):
                need(False, (
                    f"{w}: @KobeissiLetter may be used as the deep dive at most once per weekend "
                    f"(Saturday or Sunday). {other_ed['id']} already uses a Kobeissi Letter deep dive. "
                    "Pick a different approved source for this day. @KobeissiLetter remains an approved deep-dive source."
                ))


def validate_week_ahead(ed):
    """Every edition must carry week_ahead (Wochenvorschau) for the week of the edition date."""
    date = dt.date.fromisoformat(ed["date"])
    wa = ed.get("week_ahead")
    need(isinstance(wa, dict), "week_ahead (Wochenvorschau) is required on every edition")
    for k in ("range_label", "as_of", "days"):
        need(k in wa, f"week_ahead: missing {k}")
    need(isinstance(wa["range_label"], str) and wa["range_label"].strip(), "week_ahead.range_label required (e.g. '7.–13. Dezember 2026')")
    asof = _iso_tz(wa["as_of"], "week_ahead.as_of")
    pub = dt.datetime.fromisoformat(ed["published"])
    if abs((pub - asof).total_seconds()) > 24 * 3600:
        print(f"WARN week_ahead.as_of ({wa['as_of']}) is more than 24 h away from published ({ed['published']}): refresh odds, results and status", file=sys.stderr)
    if "priorities" in wa:
        print("WARN week_ahead.priorities is ignored (top events live in the calendar as events with top: true)", file=sys.stderr)
    days = wa["days"]
    need(isinstance(days, list) and len(days) == 7, "week_ahead.days: exactly 7 entries (Monday to Sunday)")
    first = dt.date.fromisoformat(days[0]["date"])
    need(first.weekday() == 0, "week_ahead.days[0].date must be a Monday")
    monday = monday_of(date)
    need(first == monday, f"week_ahead.days[0].date must be the Monday of this edition's week ({monday})")
    eids = set()
    tops = 0
    for i, d in enumerate(days):
        dd = dt.date.fromisoformat(d["date"])
        need(dd == first + dt.timedelta(days=i), f"week_ahead.days[{i}].date must be {first + dt.timedelta(days=i)}")
        d.setdefault("events", [])
        d.setdefault("note", "")
        need(isinstance(d["events"], list), f"week_ahead.days[{i}].events must be a list")
        for e in d["events"]:
            w = f"event {e.get('id') or repr(str(e.get('title', '?'))[:40])} on {d['date']}"
            need(re.match(r"^[a-z0-9][a-z0-9-]*$", e.get("id", "")), f"{w}: id must be lowercase letters, digits, '-'")
            need(e["id"] not in eids, f"{w}: duplicate event id")
            eids.add(e["id"])
            need(isinstance(e.get("time"), str) and re.match(r"^(\d{2}:\d{2}|laufend|ganztägig)$", e["time"]), f"{w}: time must be HH:MM (Zurich), 'laufend' or 'ganztägig'")
            need(e.get("category") in WEEK_CATEGORIES, f"{w}: category must be one of {WEEK_CATEGORIES}")
            _text(e, "title", w, 140)
            _text(e, "why", w, 700)
            if e.get("consensus"):
                _text(e, "consensus", w)
            e.setdefault("consensus", "")
            e.setdefault("region", "")
            e.setdefault("time_note", "")
            e.setdefault("status", "bestätigt")
            e["top"] = bool(e.get("top"))
            need(e["status"] in WEEK_STATUS, f"{w}: status must be one of {WEEK_STATUS}")
            if e["top"]:
                tops += 1
                sc = e.get("scenarios")
                need(isinstance(sc, list) and 2 <= len(sc) <= 4, f"{w}: top events need 2 to 4 scenarios")
                for x in sc:
                    need(isinstance(x, dict) and x.get("label") and x.get("text"), f"{w}: scenarios[] need label and text")
                need(isinstance(e.get("impact"), list) and e["impact"], f"{w}: top events need impact (with horizon)")
                for leg in e["impact"]:
                    need(leg.get("stance") in ("Bullish", "Bearish"), f"{w}: stance must be Bullish/Bearish")
                    need(leg.get("asset"), f"{w}: impact asset required")
                    need(leg.get("horizon") in HORIZONS, f"{w}: horizon must be one of {HORIZONS}")
            else:
                e.setdefault("scenarios", [])
                e.setdefault("impact", [])
            if e["status"] == "erledigt" or e.get("result"):
                need(e.get("result"), f"{w}: result required when status is erledigt (or drop result)")
                validate_result(e["result"], w)
            _odds(e.get("odds", []), w)
            e.setdefault("odds", [])
            _sources(e.get("sources"), w)
        d["events"].sort(key=lambda e: (e["time"] not in ("laufend", "ganztägig"), e["time"], e["id"]))
    need(len(eids) >= 3, "week_ahead: fewer than 3 events in the whole week looks incomplete")
    need(1 <= tops <= 6, "week_ahead: mark 1 to 6 events as top: true (highlighted in the calendar, no separate Top-4 list)")
    # Mid-week: event set must match the canonical calendar of this week (no additions, no removals).
    if date.weekday() != 0:
        canon, src, kind = load_week_canonical(monday)
        if canon is None:
            print(f"WARN no canonical week file for {monday} (expected {os.path.join(WEEK_DIR, monday.isoformat() + '.json')}) and no Monday edition: treating this as a mid-week bootstrap. After this publish, reuse the same event ids; do not add events later in the week.", file=sys.stderr)
        else:
            want, got = set(week_event_ids(canon)), set(week_event_ids(wa))
            added, removed = sorted(got - want), sorted(want - got)
            need(not added and not removed, "week_ahead: mid-week editions must keep the Monday event set (ids). "
                 + (f"Added: {added}. " if added else "")
                 + (f"Removed: {removed}. Mark a dropped event status 'abgesagt' instead of deleting it." if removed else "")
                 + f" Compared to {kind} {src}.")


# ---------- Wochenrückblick (Sunday editions replace week_ahead) ----------
def is_sunday(ed):
    return dt.date.fromisoformat(ed["date"]).weekday() == 6


def load_published_edition(ed_id):
    path = os.path.join(EDITIONS, ed_id + ".json")
    if not os.path.isfile(path):
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def edition_source_urls(target):
    """All source URLs that appear in an edition's items, week_ahead events (incl. results) and deep dive."""
    urls = []
    for it in target.get("items") or []:
        urls += [s.get("url") for s in it.get("sources") or [] if isinstance(s, dict)]
    for day in (target.get("week_ahead") or {}).get("days") or []:
        for ev in day.get("events") or []:
            urls += [s.get("url") for s in ev.get("sources") or [] if isinstance(s, dict)]
            urls += [s.get("url") for s in (ev.get("result") or {}).get("sources") or [] if isinstance(s, dict)]
            urls += [o.get("url") for o in ev.get("odds") or [] if isinstance(o, dict)]
    dd = target.get("deep_dive") or {}
    if dd.get("url"):
        urls.append(dd["url"])
    return {norm_url(u) for u in urls if u}


def load_prior_reviews(sunday):
    """Persisted reviews with a Sunday date before `sunday`, oldest first: [(date, data)]."""
    out = []
    if not os.path.isdir(REVIEW_DIR):
        return out
    for fn in sorted(os.listdir(REVIEW_DIR)):
        m = re.fullmatch(r"(\d{4}-\d{2}-\d{2})\.json", fn)
        if not m:
            continue
        d = dt.date.fromisoformat(m.group(1))
        if d < sunday:
            try:
                with open(os.path.join(REVIEW_DIR, fn), encoding="utf-8") as f:
                    out.append((d, json.load(f)))
            except ValueError:
                print(f"WARN review file {fn} is not valid JSON, skipped", file=sys.stderr)
    return out


def write_review(wr, ed):
    os.makedirs(REVIEW_DIR, exist_ok=True)
    path = os.path.join(REVIEW_DIR, ed["date"] + ".json")
    data = dict(wr)
    data["edition"] = ed["id"]
    data["published"] = ed["published"]
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return path


def validate_week_review(ed):
    """Sunday editions: week_review (Wochenrückblick) replaces week_ahead. A short interpretive
    overview of the week's morning debriefs (published editions Monday-Saturday) plus a handful
    of themes compared with all earlier reviews."""
    date = dt.date.fromisoformat(ed["date"])
    wr = ed.get("week_review")
    need(isinstance(wr, dict), "week_review (Wochenrückblick) is required on Sunday editions (it replaces the Wochenvorschau)")
    w = "week_review"
    for k in ["title", "period", "trends", "references"]:
        need(k in wr, f"{w}: missing {k}")
    _text(wr, "title", w, 160)
    need(wr.get("lead"), f"{w}.lead required: a short overview (about 4–6 sentences) on the direction of the world and markets")
    _text(wr, "lead", w, 1800)
    if len(wr["lead"]) < 400:
        print(f"WARN {w}.lead is short ({len(wr['lead'])} characters): aim for about 4–6 sentences", file=sys.stderr)
    if len(wr["lead"]) > 1600:
        print(f"WARN {w}.lead is long ({len(wr['lead'])} characters): keep the overview to about 4–6 sentences", file=sys.stderr)

    monday = monday_of(date)
    saturday = monday + dt.timedelta(days=5)
    per = wr["period"]
    need(isinstance(per, dict), f"{w}.period must be an object {{from, to, label}}")
    try:
        p_from, p_to = dt.date.fromisoformat(per.get("from", "")), dt.date.fromisoformat(per.get("to", ""))
    except (TypeError, ValueError):
        raise Bad(f"{w}.period.from / .to must be YYYY-MM-DD")
    need(p_from == monday, f"{w}.period.from must be the Monday of this week ({monday})")
    need(saturday <= p_to <= date, f"{w}.period.to must be the Saturday ({saturday}) or the Sunday ({date}) of this week")
    need(isinstance(per.get("label"), str) and per["label"].strip(), f"{w}.period.label required (e.g. '30. November – 6. Dezember 2026')")

    # references
    refs = wr["references"]
    need(isinstance(refs, list) and refs, f"{w}.references: at least one reference to a morning debrief of this week")
    ref_ids, cache = set(), {}
    for i, r in enumerate(refs):
        need(isinstance(r, dict), f"{w}.references[{i}] must be an object")
        rw = f"{w}.references[{i}] ({r.get('id', '?')})"
        need(re.match(r"^[A-Za-z0-9][A-Za-z0-9_-]*$", str(r.get("id", ""))), f"{rw}: id required (letters, digits, '-', '_')")
        need(r["id"] not in ref_ids, f"{rw}: duplicate reference id")
        ref_ids.add(r["id"])
        eid = r.get("edition")
        need(isinstance(eid, str) and re.match(r"^\d{4}-\d{2}-\d{2}-[a-z]+$", eid), f"{rw}: edition (id of a published edition, e.g. 2026-12-02-morgen) required")
        if eid not in cache:
            cache[eid] = load_published_edition(eid)
        target = cache[eid]
        need(target is not None, f"{rw}: edition {eid} not found in editions/ (only editions still in the app, i.e. the last 7 days, can be referenced)")
        need(not target.get("unlisted"), f"{rw}: {eid} is an unlisted preview; reference a published morning debrief")
        tdate = dt.date.fromisoformat(target["date"])
        need(monday <= tdate <= saturday, f"{rw}: {eid} ({target['date']}) is not a Monday-Saturday edition of this week ({monday} – {saturday})")
        has_item, has_event = bool(r.get("item")), bool(r.get("event"))
        need(has_item != has_event, f"{rw}: exactly one of item (item id) or event (week_ahead event id) required")
        if has_item:
            hit = [it for it in target.get("items") or [] if it.get("id") == r["item"]]
            need(hit, f"{rw}: item {r['item']} not found in edition {eid}")
            urls = {norm_url(s.get("url")) for s in hit[0].get("sources") or [] if isinstance(s, dict)}
        else:
            hit = [ev for day in (target.get("week_ahead") or {}).get("days") or [] for ev in day.get("events") or [] if ev.get("id") == r["event"]]
            need(hit, f"{rw}: week_ahead event {r['event']} not found in edition {eid}")
            urls = {norm_url(s.get("url")) for s in (hit[0].get("sources") or []) + ((hit[0].get("result") or {}).get("sources") or []) if isinstance(s, dict)}
        need(is_http(r.get("url")), f"{rw}: url (original source of the referenced item/event) must be http(s)")
        need(norm_url(r["url"]) in urls or norm_url(r["url"]) in edition_source_urls(target),
             f"{rw}: url {r['url']} is not a source link of the referenced {'item' if has_item else 'event'} in {eid} (no outside facts)")
        if r.get("label"):
            _text(r, "label", rw, 120)

    def check_marks(text, where, used):
        for m in REF_MARK.finditer(text or ""):
            need(m.group(1) in ref_ids, f"{where}: citation [^{m.group(1)}] has no entry in {w}.references")
            used.add(m.group(1))

    def check_ref_list(lst, where, used):
        need(isinstance(lst, list), f"{where} must be a list of reference ids")
        for x in lst:
            need(x in ref_ids, f"{where}: unknown reference id {x!r}")
            used.add(x)

    used = set()
    check_marks(wr.get("lead", ""), w + ".lead", used)
    body = wr.get("body") or []
    need(isinstance(body, list), f"{w}.body must be a list of paragraphs (may be empty: the overview belongs in lead)")
    total = 0
    for i, para in enumerate(body):
        pw = f"{w}.body[{i}]"
        need(isinstance(para, dict), f"{pw} must be an object {{text, heading?, refs?}}")
        _text(para, "text", pw, 3000)
        total += len(para["text"])
        if para.get("heading"):
            _text(para, "heading", pw, 120)
        check_marks(para["text"], pw, used)
        if "refs" in para:
            check_ref_list(para["refs"], pw + ".refs", used)
    if total > 800:
        print(f"WARN {w}.body is long ({total} characters): the Wochenrückblick is a short overview in lead plus a few themes, not an article-by-article recap", file=sys.stderr)

    # themes across weeks
    sunday = date
    priors = load_prior_reviews(sunday)
    prior_trends = {}
    for d, data in priors:
        for t in (data.get("trends") or []) if isinstance(data, dict) else []:
            if isinstance(t, dict) and t.get("id"):
                prior_trends.setdefault(t["id"], []).append((d.isoformat(), t.get("status")))
    trends = wr["trends"]
    need(isinstance(trends, list) and trends, f"{w}.trends: at least one theme (status neu/anhaltend/verstärkt/abgeschwächt/gekippt/umbruch)")
    need(len(trends) <= 5, f"{w}.trends: at most 5 themes (got {len(trends)}; pick the ones that carry the week's direction)")
    tids = set()
    for i, t in enumerate(trends):
        tw = f"{w}.trends[{i}]"
        need(isinstance(t, dict), f"{tw} must be an object")
        need(re.match(r"^[a-z0-9][a-z0-9-]*$", str(t.get("id", ""))), f"{tw}: id required (lowercase letters, digits, '-'; keep it stable across weeks)")
        need(t["id"] not in tids, f"{tw}: duplicate trend id {t['id']}")
        tids.add(t["id"])
        _text(t, "title", tw, 120)
        need(t.get("status") in REVIEW_STATUS, f"{tw}: status must be one of {REVIEW_STATUS}")
        if t.get("note"):
            _text(t, "note", tw, 600)
        else:
            print(f"WARN {tw}: note recommended (1–2 sentences of context and why the theme matters longer term)", file=sys.stderr)
        check_marks(t.get("note", ""), tw + ".note", used)
        if "refs" in t:
            check_ref_list(t["refs"], tw + ".refs", used)
            if len(t["refs"]) > 2:
                print(f"WARN {tw}.refs: {len(t['refs'])} references (cite only the 1–2 most telling pieces of evidence)", file=sys.stderr)
        cited = set(REF_MARK.findall(t.get("note") or "")) | set(t.get("refs") or [])
        if len(cited) > 2:
            print(f"WARN {tw}: {len(cited)} distinct citations (cite only the 1–2 most telling pieces of evidence)", file=sys.stderr)
        if priors:
            seen_before = t["id"] in prior_trends
            if t["status"] == "neu" and seen_before:
                print(f"WARN {tw}: status 'neu' but trend id '{t['id']}' appeared in earlier reviews {[d for d, _ in prior_trends[t['id']]]}", file=sys.stderr)
            if t["status"] in ("anhaltend", "verstärkt", "abgeschwächt", "gekippt") and not seen_before:
                print(f"WARN {tw}: status '{t['status']}' but trend id '{t['id']}' is not in any earlier review (use the same id as before, or 'neu'/'umbruch')", file=sys.stderr)
    if priors:
        missing = sorted(set(prior_trends) - tids)
        if missing:
            print(f"WARN {w}.trends: earlier themes not carried on in this review: {missing} (carry them on with anhaltend/verstärkt/abgeschwächt/gekippt/umbruch, or note that they ended)", file=sys.stderr)

    prior = wr.get("prior_reviews", [])
    need(isinstance(prior, list) and all(isinstance(x, str) for x in prior), f"{w}.prior_reviews must be a list of Sunday dates (YYYY-MM-DD)")
    have = [d.isoformat() for d, _ in priors]
    unknown = sorted(set(prior) - set(have))
    need(not unknown, f"{w}.prior_reviews: no persisted review for {unknown} in {REVIEW_DIR}")
    not_listed = sorted(set(have) - set(prior))
    if not_listed:
        print(f"WARN {w}.prior_reviews does not list all earlier reviews: {not_listed}", file=sys.stderr)
    wr["prior_reviews"] = prior

    for i, leg in enumerate(wr.get("impact") or []):
        need(isinstance(leg, dict) and leg.get("stance") in ("Bullish", "Bearish"), f"{w}.impact[{i}]: stance must be Bullish/Bearish")
        need(leg.get("asset"), f"{w}.impact[{i}]: asset required")
        need(leg.get("horizon") in HORIZONS, f"{w}.impact[{i}]: horizon must be one of {HORIZONS}")
    if wr.get("footnote"):
        _text(wr, "footnote", w, 400)
    unused = sorted(ref_ids - used)
    if unused:
        print(f"WARN {w}.references not cited in lead, body or trends: {unused}", file=sys.stderr)

def validate_week_end(ed):
    """Monday-Saturday: week_ahead required, no week_review. Sunday: week_review required, week_ahead must be absent."""
    if is_sunday(ed):
        need(ed.get("week_ahead") is None, f"week_ahead must be absent on Sunday editions ({ed['date']}): the Wochenrückblick (week_review) replaces the Wochenvorschau on Sunday. The canonical week file stays as last written on Saturday.")
        validate_week_review(ed)
    else:
        need(ed.get("week_review") is None, f"week_review (Wochenrückblick) is only for Sunday editions ({ed['date']} is not a Sunday)")
        validate_week_ahead(ed)


def validate(ed):
    need(isinstance(ed, dict), "edition must be an object")
    for k in ("date", "slot", "published", "masthead", "lead", "items"):
        need(k in ed, f"missing field: {k}")
    need(re.match(r"^\d{4}-\d{2}-\d{2}$", ed["date"]), "date must be YYYY-MM-DD")
    dt.date.fromisoformat(ed["date"])
    need(ed["slot"] in SLOTS, "slot must be 'morgen' or 'abend' ('vorschau' only for unlisted previews)")
    ed["unlisted"] = bool(ed.get("unlisted"))
    need((ed["slot"] == "vorschau") == ed["unlisted"], "slot 'vorschau' and \"unlisted\": true belong together (previews are not listed in index.json)")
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
    # @KobeissiLetter as primary handle: at most 3 items, from 2026-12-07 (older editions unchanged)
    if dt.date.fromisoformat(ed["date"]) >= KL_RULES_FROM:
        kl_ids = [it["id"] for it in ed["items"] if is_kobeissi_handle(it.get("handle"))]
        need(len(kl_ids) <= MAX_KL_PRIMARY, (
            f"at most {MAX_KL_PRIMARY} items may have @KobeissiLetter as the primary handle "
            f"(got {len(kl_ids)}: {', '.join(kl_ids)}). Pick the {MAX_KL_PRIMARY} strongest and give "
            "the rest of the space to other approved sources. @KobeissiLetter may still appear as a "
            "supporting source in the byline (then handle is the original source, and the item does not count against the cap)."
        ))
    need(ed["lead"].get("id") in ids, "lead.id must be the id of one item")
    lines = ed.get("cover_lines")
    need(isinstance(lines, list) and lines, "cover_lines required: 3-5 short teasers (Anrisse) for other top stories")
    dd_cover = isinstance(ed.get("deep_dive"), dict)  # the Deep Dive is the cover story, so the lead news item may appear in cover_lines
    others = len(ids) - (0 if dd_cover else 1)
    need(len(lines) <= 5, "cover_lines: at most 5")
    need(len(lines) >= min(3, others), "cover_lines: at least 3 (fewer only if the edition has fewer other items)")
    seen = set()
    for ln in lines:
        need(ln.get("item") in ids and (dd_cover or ln["item"] != ed["lead"]["id"]), "cover_lines[].item must be an item id other than the lead")
        need(ln["item"] not in seen, "cover_lines: each item at most once")
        seen.add(ln["item"])
        need(isinstance(ln.get("text"), str) and 3 <= len(ln["text"]) <= 80, "cover_lines[].text: 3-80 characters (short Anriss, not the full headline)")
    validate_deep_dive(ed)
    validate_week_end(ed)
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


DD_HERO_HINT = (
    "deep_dive needs a hero image for the cover (a typographic cover is only a last-resort render fallback in the app, not a valid publish result). "
    "Supply image, image_fallbacks or og_url, in this order when the source has no cover: "
    "(1) a chart or graphic from the article itself, "
    "(2) the first PDF page or a key chart page, "
    "(3) a video thumbnail, "
    "(4) a relevant image from a post by the author or source, "
    "(5) a real photo from a reputable related article (its og:image). "
    "Never invent a chart."
)


def hero_source_available(dd):
    """True if publish can resolve a hero image (explicit candidate or an auto-fallback from the original)."""
    if dd.get("image") or dd.get("image_fallbacks") or dd.get("og_url"):
        return True
    if dd.get("source_type") == "video" and youtube_id(dd.get("url") or ""):
        return True
    o = dd.get("original") or {}
    if o.get("type") == "pdf" and (o.get("file") or o.get("pages") or o.get("src")):
        return True
    if o.get("type") == "article":
        for b in o.get("blocks") or []:
            if b.get("t") == "img" and (b.get("url") or b.get("file") or str(b.get("src", "")).startswith("assets/")):
                return True
    return False


def auto_hero_candidates(dd):
    """Fallbacks after explicit image / image_fallbacks / og_url: article graphics, PDF first page, YouTube thumbs."""
    cands = []
    o = dd.get("original") or {}
    title = dd.get("original_title") or dd.get("headline") or ""
    if o.get("type") == "article":
        for i, b in enumerate(o.get("blocks") or []):
            if b.get("t") != "img":
                continue
            cand = {k: b[k] for k in ("url", "file", "alt", "caption", "source", "treatment") if k in b}
            if "file" not in cand and "url" not in cand and str(b.get("src", "")).startswith("assets/"):
                cand["file"] = os.path.join(ROOT, b["src"])
            if not (cand.get("file") or cand.get("url")):
                continue
            cand.setdefault("source", "article_cover")
            cand.setdefault("alt", f"Grafik aus dem Artikel «{title}»" if title else "Grafik aus dem Artikel")
            cands.append((f"original.blocks[{i}]", cand))
    if o.get("type") == "pdf":
        pages = o.get("pages") or []
        if pages and str(pages[0].get("src", "")).startswith("assets/"):
            p0 = pages[0]
            cands.append(("original.pages[0]", {
                "file": os.path.join(ROOT, p0["src"]),
                "alt": f"Erste Seite des Reports «{title}»" if title else "Erste Seite des Reports",
                "caption": "Erste Seite: " + dd["source_name"],
                "source": "article_cover",
                "treatment": "backdrop",
            }))
    yt = youtube_id(dd.get("url") or "")
    if dd.get("source_type") == "video" and yt:
        for q in ("maxresdefault", "sddefault", "hqdefault"):
            cands.append((f"youtube:{q}", {"url": f"https://i.ytimg.com/vi/{yt}/{q}.jpg", "source": "video_preview",
                                           "alt": "Vorschaubild des Videos «" + title + "»", "caption": "Vorschaubild: " + dd["source_name"]}))
    return cands


def resolve_deep_dive_images(dd, ed_id, write, check):
    """Hero image (assets/<id>/dd-0.*). Required at publish time. Auto-fallbacks: article graphics, PDF first page, YouTube thumb."""
    out = []
    cands = []
    if dd.get("image"):
        cands.append(("image", dd["image"]))
    for n, c in enumerate(dd.get("image_fallbacks", [])):
        cands.append((f"image_fallbacks[{n}]", c))
    if dd.get("og_url"):
        cands.append(("og_url", {"og": dd["og_url"]}))
    cands.extend(auto_hero_candidates(dd))
    dd.pop("image", None)
    dd.pop("image_fallbacks", None)
    dd.pop("og_url", None)
    if check:
        out.append("IMAGES: deep_dive: not resolved in --check mode")
        return out
    attempts, img = [], None
    for label, cand in cands:
        try:
            if "og" in cand:
                u = og_image_url(cand["og"])
                need(u, "no og:image/twitter:image on page")
                cand = {"url": u, "alt": dd["headline"], "caption": "Bild von " + urllib.parse.urlparse(cand["og"]).netloc, "source": "link_card"}
            img = try_candidate(cand, ed_id, "dd-0", write)
            need(img.get("alt"), "alt text required")
            img.setdefault("source", "photo" if label == "image" else "other")
            need(img["source"] in IMAGE_SOURCES, f"image.source must be one of {IMAGE_SOURCES}")
            if attempts:
                out.append(f"IMAGES: deep_dive: {img['source']} ({img['src']}); skipped: {' | '.join(attempts)}")
            else:
                out.append(f"IMAGES: deep_dive: {img['source']} ({img['src']})")
            break
        except Exception as e:
            img = None
            attempts.append(f"{label}: {e}")
    if img:
        dd["image"] = img
    else:
        detail = ("no hero image could be loaded: " + " | ".join(attempts)) if attempts else "no hero image candidates given"
        need(False, detail + ". " + DD_HERO_HINT)
    return out


def materialize_original(dd, ed_id, write):
    """Store the original in assets/<id>/: article images, PDF file + page images. Returns report lines."""
    out = []
    o = dd["original"]
    if o["type"] == "article":
        kept, n_img, n_ok = [], 0, 0
        for b in o["blocks"]:
            if b["t"] != "img":
                kept.append(b)
                continue
            n_img += 1
            im = materialize(b, ed_id, f"dd-orig-{n_img}", write)
            if im:
                n_ok += 1
                im["t"] = "img"
                kept.append(im)
        o["blocks"] = kept
        out.append(f"IMAGES: deep_dive original: {n_ok} of {n_img} article images stored; {sum(len(b.get('text', '')) for b in kept)} text characters")
    elif o["type"] == "pdf":
        f = o.pop("file", None)
        if f:
            dest_rel = f"assets/{ed_id}/original.pdf"
            if write:
                os.makedirs(os.path.join(ASSETS, ed_id), exist_ok=True)
                shutil.copyfile(f, os.path.join(ROOT, dest_rel))
            o["src"] = dest_rel
            pages = []
            if write:
                prefix = os.path.join(ASSETS, ed_id, "dd-page")
                for old in os.listdir(os.path.join(ASSETS, ed_id)):
                    if old.startswith("dd-page-"):
                        os.remove(os.path.join(ASSETS, ed_id, old))
                r = subprocess.run(["pdftoppm", "-jpeg", "-jpegopt", "quality=82", "-scale-to-x", "1500", "-scale-to-y", "-1", f, prefix], capture_output=True, text=True)
                need(r.returncode == 0, f"deep_dive.original: pdftoppm failed: {r.stderr.strip()[:200]}")
                files = sorted(x for x in os.listdir(os.path.join(ASSETS, ed_id)) if x.startswith("dd-page-"))
                need(files and len(files) <= 60, f"deep_dive.original: PDF has {len(files)} pages (1-60 allowed)")
                for x in files:
                    rel = f"assets/{ed_id}/{x}"
                    pages.append({"src": rel, "ratio": ratio_of(os.path.join(ROOT, rel), "17/22")})
            o["pages"] = pages
        out.append(f"IMAGES: deep_dive original: pdf {o.get('src')}, {len(o.get('pages', []))} page images")
    else:
        out.append(f"IMAGES: deep_dive original: youtube-nocookie player {o['video_id']}, transcript: {'yes' if o.get('transcript') else 'no'}")
    return out


def summarize(ed):
    lead = next(i for i in ed["items"] if i["id"] == ed["lead"]["id"])
    dd = ed.get("deep_dive")
    out = {
        "id": ed["id"], "date": ed["date"], "slot": ed["slot"],
        "label": ed.get("label") or SLOTS[ed["slot"]],
        "published": ed["published"], "count": len(ed["items"]),
        "lead": dd["headline"] if dd else lead["headline"],
    }
    if dd:
        out["deep_dive"] = {"headline": dd["headline"], "source_name": dd["source_name"], "source_type": dd["source_type"]}
    if ed.get("week_ahead"):
        out["week"] = ed["week_ahead"]["range_label"]
    elif isinstance(ed.get("week_review"), dict):
        out["week"] = (ed["week_review"].get("period") or {}).get("label", "")
        out["week_review"] = True
    return out


def rebuild_index():
    eds = []
    for fn in os.listdir(EDITIONS):
        if fn.endswith(".json"):
            with open(os.path.join(EDITIONS, fn), encoding="utf-8") as f:
                e = json.load(f)
            if not e.get("unlisted"):  # previews stay reachable by link (?e=<id>) but are never listed
                eds.append(summarize(e))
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
            if e.get("unlisted"):  # previews: removed once older than the window, never counted as a real edition
                if dt.date.fromisoformat(e["date"]) < cutoff:
                    os.remove(os.path.join(EDITIONS, fn))
                    shutil.rmtree(os.path.join(ASSETS, e["id"]), ignore_errors=True)
                continue
            found.append((e["published"], e["id"], dt.date.fromisoformat(e["date"])))
    found.sort(reverse=True)
    removed = []
    for pos, (_, ed_id, d) in enumerate(found):
        if d < cutoff and pos >= MIN_KEEP:
            os.remove(os.path.join(EDITIONS, ed_id + ".json"))
            shutil.rmtree(os.path.join(ASSETS, ed_id), ignore_errors=True)
            removed.append(ed_id)
    return removed


def prune_breaking():
    """Drop breaking.json items that expired more than 7 days ago (and their images). See tools/publish_breaking.py."""
    path = os.path.join(ROOT, "breaking.json")
    if not os.path.isfile(path):
        return []
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    cutoff = dt.datetime.now(ZoneInfo("Europe/Zurich")) - dt.timedelta(days=7)
    gone = [i for i in data.get("items", []) if dt.datetime.fromisoformat(i["expires"]) < cutoff]
    if gone:
        data["items"] = [i for i in data["items"] if i not in gone]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
        for i in gone:
            d = os.path.join(ASSETS, "breaking")
            if os.path.isdir(d):
                for fn in os.listdir(d):
                    if fn.rsplit(".", 1)[0] == i["id"]:
                        os.remove(os.path.join(d, fn))
    return [i["id"] for i in gone]


def record_sent(dd, ed):
    """Remember the deep dive URL in sent.jsonl (dedupe store of the routine). Idempotent per edition."""
    rows = []
    if os.path.isfile(SENT):
        with open(SENT, encoding="utf-8") as f:
            rows = [ln for ln in f.read().splitlines() if ln.strip()]
    key = norm_url(dd["url"])
    for ln in rows:
        try:
            e = json.loads(ln)
        except ValueError:
            continue
        if e.get("edition") == ed["id"] and norm_url(str(e.get("id", ""))) == key:
            return
    rows.append(json.dumps({"id": dd["url"], "handle": dd["source_name"], "date": dd["source_date"], "kind": "deep_dive", "edition": ed["id"]}, ensure_ascii=False))
    with open(SENT, "w", encoding="utf-8") as f:
        f.write("\n".join(rows) + "\n")


def mark_pool_used(dd, ed):
    """Mark the deep dive as verwendet in the persistent candidate pool. Failures are warnings, never block a publish."""
    try:
        tools_dir = os.path.dirname(os.path.abspath(__file__))
        if tools_dir not in sys.path:
            sys.path.insert(0, tools_dir)
        import deepdive_pool
        deepdive_pool.mark_used(dd["url"], ed["id"])
        print(f"IMAGES: deep_dive pool: marked {dd['url']} as verwendet in {ed['id']}")
    except Exception as e:
        print(f"WARN deepdive pool: could not mark used: {e}", file=sys.stderr)


def docs_warnings():
    """Anti-drift hint (docs/SYNC.md): print the result of tools/check_docs.py as warnings. Never blocks a publish."""
    try:
        tools_dir = os.path.dirname(os.path.abspath(__file__))
        if tools_dir not in sys.path:
            sys.path.insert(0, tools_dir)
        import check_docs
        errors, warns = check_docs.run()
        for m in errors + warns:
            print(f"WARN docs: {m}", file=sys.stderr)
        if not errors and not warns:
            print("docs: in sync with code (tools/check_docs.py)")
    except Exception as e:
        print(f"WARN docs: check skipped: {e}", file=sys.stderr)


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
    dd = ed.get("deep_dive")
    if dd:
        if not a.check:
            report.extend(materialize_original(dd, ed_id, write=True))
        report.extend(resolve_deep_dive_images(dd, ed_id, write=not a.check, check=a.check))
    print("\n".join(report))
    if a.check:
        print(f"OK: {ed_id} valid, {len(ed['items'])} items")
        docs_warnings()
        return

    os.makedirs(EDITIONS, exist_ok=True)
    with open(os.path.join(EDITIONS, ed_id + ".json"), "w", encoding="utf-8") as f:
        json.dump(ed, f, ensure_ascii=False, indent=2)
        f.write("\n")
    monday = monday_of(dt.date.fromisoformat(ed["date"]))
    if ed["unlisted"]:
        wk_path = "unchanged (preview)"
    elif ed.get("week_ahead"):
        wk_path = write_week_canonical(ed["week_ahead"], monday)
    else:  # Sunday: Wochenrückblick instead of week_ahead, the canonical week file is left as last written
        wk_path = "unchanged (Sunday: no week_ahead)"
    rv_path = None
    if isinstance(ed.get("week_review"), dict) and not ed["unlisted"]:
        rv_path = write_review(ed["week_review"], ed)
    if dd and not ed["unlisted"]:
        record_sent(dd, ed)
        mark_pool_used(dd, ed)
    today = dt.date.fromisoformat(a.today) if a.today else dt.datetime.now(ZoneInfo("Europe/Zurich")).date()
    removed = prune(today)
    removed_breaking = prune_breaking()
    if removed_breaking:
        print(f"pruned breaking items: {removed_breaking}")
    index = rebuild_index()
    print(f"wrote editions/{ed_id}.json{' (unlisted preview, open with ?e=' + ed_id + ')' if ed['unlisted'] else ''}; week file: {wk_path};{f" review file: {rv_path};" if rv_path else ""} pruned: {removed or 'none'}; index: {[e['id'] for e in index['editions']]}")
    if a.no_push:
        return

    git("pull", "--rebase", "--autostash", "origin", "main", check=False)
    git("add", "-A")
    if git("status", "--porcelain").stdout.strip():
        git("commit", "-m", f"{'Vorschau' if ed['unlisted'] else 'Ausgabe'} {ed_id}")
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
