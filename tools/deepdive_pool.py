#!/usr/bin/env python3
"""Persistent pool of weekend Deep Dive candidates.

The pool lives outside the public app repo (like sent.jsonl). Candidates are
collected on weekdays and ranked at the weekend. An unused piece from a
previous week can beat a weaker new one: ranking is quality times a gentle
freshness factor that depends on timelessness (evergreen decays slowly,
news-driven pieces decay fast).

Usage:
  python3 tools/deepdive_pool.py add --url … --source awilkinson --type x_article \\
      --title "…" --author "…" --published 2026-11-30 --theme saas-margen \\
      --thesis "…" --scores originality=9,data=6,relevance=8,credibility=7,timelessness=8,substance=8 \\
      --conflict "…" --image yes [--image-note "…"] [--notes "…"]
  python3 tools/deepdive_pool.py add --update …          # revise an existing URL
  python3 tools/deepdive_pool.py list [--status offen] [--json]
  python3 tools/deepdive_pool.py rank [--date YYYY-MM-DD] [--n 10] [--json]
  python3 tools/deepdive_pool.py pick [--date YYYY-MM-DD] [--json]
  python3 tools/deepdive_pool.py mark-used <id-or-url> --edition 2026-12-05-morgen
  python3 tools/deepdive_pool.py expire [--date YYYY-MM-DD]
  python3 tools/deepdive_pool.py reject <id-or-url> --reason "…"
"""
from __future__ import annotations

import argparse, datetime as dt, json, os, re, sys, urllib.parse
from zoneinfo import ZoneInfo

ZURICH = ZoneInfo("Europe/Zurich")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))          # app/
BOT = os.path.abspath(os.path.join(ROOT, ".."))           # news-bot/
POOL_PATH = os.environ.get("DEEPDIVE_POOL", os.path.join(BOT, "deepdive", "pool.json"))
SENT = os.path.abspath(os.path.join(BOT, "sent.jsonl"))
EDITIONS = os.path.join(ROOT, "editions")

SCHEMA = 1
MAX_AGE_DAYS = 42          # ~6 weeks: hard expiry
F_FLOOR = 0.60             # freshness never falls below this until hard expiry
SCORE_KEYS = ("originality", "data", "relevance", "credibility", "timelessness", "substance")
SCORE_DE = {
    "originality": "Originalität der These",
    "data": "Datentiefe",
    "relevance": "Relevanz für Langfristanleger",
    "credibility": "Glaubwürdigkeit der Quelle",
    "timelessness": "Beständigkeit (veraltet langsam)",
    "substance": "Länge und Substanz",
}
TYPES = ("x_article", "pdf", "video", "web")
STATUSES = ("offen", "verwendet", "verworfen", "abgelaufen")
TYPE_ALIASES = {"x-article": "x_article", "article": "web", "youtube": "video"}


class Error(SystemExit):
    def __init__(self, msg):
        super().__init__(f"deepdive pool: {msg}")


def today_zurich(override=None):
    if override:
        return dt.date.fromisoformat(override)
    return dt.datetime.now(ZURICH).date()


def now_iso():
    return dt.datetime.now(ZURICH).replace(microsecond=0).isoformat()


def norm_url(u):
    """Same canonical key as tools/publish.py: X status id, YouTube id, else host+path."""
    if not isinstance(u, str):
        return ""
    u = u.strip()
    if re.fullmatch(r"\d{8,}", u):
        return "x:" + u
    m = re.match(r"^https?://(?:www\.|mobile\.)?(?:x|twitter)\.com/[^/]+/status/(\d+)", u, re.I) or re.match(
        r"^https?://(?:www\.)?(?:x|twitter)\.com/i/(?:web/)?status/(\d+)", u, re.I)
    if m:
        return "x:" + m.group(1)
    m = re.match(r"^https?://(?:www\.|m\.)?youtube\.com/watch\?(?:[^#]*&)?v=([\w-]{11})", u, re.I) or re.match(
        r"^https?://youtu\.be/([\w-]{11})", u, re.I)
    if m:
        return "yt:" + m.group(1)
    p = urllib.parse.urlparse(u)
    return (re.sub(r"^www\.", "", p.netloc.lower()) + p.path.rstrip("/")).lower()


def parse_scores(s):
    if isinstance(s, dict):
        raw = s
    else:
        raw = {}
        for part in s.split(","):
            part = part.strip()
            if not part:
                continue
            if "=" not in part:
                raise Error(f"score '{part}' must be key=1-10")
            k, v = part.split("=", 1)
            raw[k.strip()] = v.strip()
    out = {}
    missing = [k for k in SCORE_KEYS if k not in raw]
    if missing:
        raise Error(f"missing scores: {', '.join(missing)} (need {', '.join(SCORE_KEYS)}=1-10)")
    extra = [k for k in raw if k not in SCORE_KEYS]
    if extra:
        raise Error(f"unknown score keys: {', '.join(extra)}")
    for k in SCORE_KEYS:
        try:
            n = int(raw[k])
        except (TypeError, ValueError):
            raise Error(f"score {k} must be an integer 1-10")
        if not 1 <= n <= 10:
            raise Error(f"score {k}={n} is outside 1-10")
        out[k] = n
    return out


def quality_of(scores):
    return round(sum(scores[k] for k in SCORE_KEYS) / len(SCORE_KEYS), 3)


def half_life(timelessness):
    """Days until freshness is halfway from 1 to the floor. t=2 → 20d, t=5 → 38d, t=8 → 56d."""
    return 8 + 6 * int(timelessness)


def freshness(age_days, timelessness):
    if age_days <= 0:
        return 1.0
    hl = half_life(timelessness)
    return round(F_FLOOR + (1 - F_FLOOR) * (2 ** (-age_days / hl)), 4)


def rank_score(cand, on_date):
    pub = dt.date.fromisoformat(cand["published"])
    age = (on_date - pub).days
    q = quality_of(cand["scores"])
    f = freshness(age, cand["scores"]["timelessness"])
    return round(q * f, 3), q, f, age


def load_pool():
    if not os.path.isfile(POOL_PATH):
        return {"schema": SCHEMA, "updated": now_iso(), "candidates": []}
    with open(POOL_PATH, encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, dict) or "candidates" not in data:
        raise Error(f"unreadable pool file: {POOL_PATH}")
    return data


def save_pool(data):
    data["schema"] = SCHEMA
    data["updated"] = now_iso()
    os.makedirs(os.path.dirname(POOL_PATH), exist_ok=True)
    tmp = POOL_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, POOL_PATH)


def find_by_key(data, key):
    for c in data["candidates"]:
        if c["id"] == key or norm_url(c.get("url", "")) == key:
            return c
    return None


def used_elsewhere(key):
    """URLs already used as a published deep dive: sent.jsonl or a listed edition.
    Unlisted previews do not count, so a previewed piece can still be picked and published."""
    hits = []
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
                if e.get("kind") == "deep_dive" and norm_url(str(e.get("id", ""))) == key:
                    hits.append(f"sent.jsonl ({e.get('edition', '?')}, {e.get('date', '?')})")
    if os.path.isdir(EDITIONS):
        for fn in os.listdir(EDITIONS):
            if not fn.endswith(".json"):
                continue
            try:
                with open(os.path.join(EDITIONS, fn), encoding="utf-8") as f:
                    e = json.load(f)
            except ValueError:
                continue
            if e.get("unlisted"):
                continue
            dd = e.get("deep_dive") or {}
            if isinstance(dd, dict) and dd.get("url") and norm_url(dd["url"]) == key:
                hits.append(f"Ausgabe {fn[:-5]}")
    return hits


def truthy(v):
    if isinstance(v, bool):
        return v
    return str(v).strip().lower() in ("1", "yes", "true", "ja", "y")


def add_candidate(args):
    typ = TYPE_ALIASES.get((args.type or "").replace("_", "-") if False else args.type, args.type)
    typ = TYPE_ALIASES.get(typ, typ)
    if typ not in TYPES:
        raise Error(f"type must be one of {TYPES}")
    if not args.url or not re.match(r"^https?://", args.url):
        raise Error("url must be http(s)")
    key = norm_url(args.url)
    if not key:
        raise Error("could not normalise url")
    scores = parse_scores(args.scores)
    pub = dt.date.fromisoformat(args.published)
    found = dt.date.fromisoformat(args.found) if args.found else today_zurich(getattr(args, "date", None) or getattr(args, "today", None))
    if not (args.source or "").strip():
        raise Error("source is required (stable id, e.g. awilkinson, myrmikan, howardmarks, pettis, raydalio)")
    if not (args.theme or "").strip():
        raise Error("theme is required (slug; Saturday and Sunday must differ in source and theme)")
    if not (args.thesis or "").strip():
        raise Error("thesis (short German note) is required")
    if not (args.title or "").strip() or not (args.author or "").strip():
        raise Error("title and author are required")

    cand = {
        "id": key,
        "url": args.url.strip(),
        "source": args.source.strip().lower(),
        "source_name": (args.source_name or args.source).strip(),
        "type": typ,
        "title": args.title.strip(),
        "author": args.author.strip(),
        "published": pub.isoformat(),
        "found": found.isoformat(),
        "theme": args.theme.strip().lower(),
        "thesis": args.thesis.strip(),
        "scores": scores,
        "quality": quality_of(scores),
        "conflict": (args.conflict or "").strip(),
        "image": truthy(args.image),
        "image_note": (args.image_note or "").strip(),
        "overtaken": bool(args.overtaken),
        "overtaken_note": (args.overtaken_note or "").strip(),
        "status": "offen",
        "used_in": None,
        "notes": (args.notes or "").strip(),
    }

    data = load_pool()
    existing = find_by_key(data, key)
    if existing and not args.update:
        raise Error(f"already in the pool as {existing['id']} ({existing['status']}, found {existing['found']}). Use --update to revise.")
    hits = used_elsewhere(key)
    official = [h for h in hits if not h.startswith("Vorschau ")]
    preview = [h for h in hits if h.startswith("Vorschau ")]
    if official and not args.update:
        cand["status"] = "verwendet"
        # prefer the edition id if present
        for h in official:
            m = re.search(r"(Ausgabe|sent\.jsonl) ([^\s,]+)", h)
            if m and m.group(1) == "Ausgabe":
                cand["used_in"] = m.group(2)
                break
        print(f"WARN already used: {'; '.join(official)}. Stored as verwendet.", file=sys.stderr)
    elif preview:
        print(f"WARN only used in an unlisted preview ({'; '.join(preview)}); keeping status offen so it can still be picked for a real weekend.", file=sys.stderr)
        if not cand["notes"]:
            cand["notes"] = "Unlisted Vorschau: " + "; ".join(preview)
        elif "Vorschau" not in cand["notes"]:
            cand["notes"] = cand["notes"] + " | Unlisted Vorschau: " + "; ".join(preview)

    if existing and args.update:
        # keep found date, status and used_in unless explicitly reset
        cand["found"] = existing.get("found", cand["found"])
        if existing.get("status") in ("verwendet", "verworfen") and not official:
            cand["status"] = existing["status"]
            cand["used_in"] = existing.get("used_in")
        if official:
            cand["status"] = "verwendet"
            cand["used_in"] = cand.get("used_in") or existing.get("used_in")
        data["candidates"] = [c for c in data["candidates"] if c is not existing] + [cand]
        save_pool(data)
        print(f"updated {cand['id']}  quality={cand['quality']}  status={cand['status']}")
        return cand

    data["candidates"].append(cand)
    save_pool(data)
    print(f"added {cand['id']}  quality={cand['quality']}  status={cand['status']}")
    return cand


def expire_pool(data, on_date, save=True):
    changed = []
    for c in data["candidates"]:
        if c["status"] not in ("offen",):
            continue
        pub = dt.date.fromisoformat(c["published"])
        age = (on_date - pub).days
        reason = None
        if c.get("overtaken"):
            reason = "These von Ereignissen überholt" + (f" ({c.get('overtaken_note')})" if c.get("overtaken_note") else "")
        elif age > MAX_AGE_DAYS:
            reason = f"älter als {MAX_AGE_DAYS} Tage ({age} Tage seit {c['published']})"
        if reason:
            c["status"] = "abgelaufen"
            note = "Abgelaufen: " + reason
            c["notes"] = (c.get("notes") + " | " + note) if c.get("notes") else note
            changed.append((c["id"], reason))
    if save and changed:
        save_pool(data)
    return changed


def ranked(data, on_date, statuses=("offen",)):
    rows = []
    for c in data["candidates"]:
        if c["status"] not in statuses:
            continue
        rs, q, f, age = rank_score(c, on_date)
        rows.append((rs, q, f, age, c))
    rows.sort(key=lambda r: (-r[0], -r[1], r[3], r[4]["published"]))
    return rows


def monday_of(d):
    return d - dt.timedelta(days=d.weekday())


def weekend_of(d):
    """The Saturday/Sunday of the week that contains d (Mon–Sun)."""
    mon = monday_of(d)
    return mon + dt.timedelta(days=5), mon + dt.timedelta(days=6)


def cmd_list(args):
    data = load_pool()
    on = today_zurich(args.date)
    expire_pool(data, on, save=not args.json)
    statuses = tuple(args.status.split(",")) if args.status else STATUSES
    rows = []
    for c in data["candidates"]:
        if c["status"] not in statuses:
            continue
        rs, q, f, age = rank_score(c, on)
        rows.append({"rank_score": rs, "quality": q, "freshness": f, "age_days": age, **c})
    rows.sort(key=lambda r: (0 if r["status"] == "offen" else 1, -r["rank_score"]))
    if args.json:
        json.dump({"date": on.isoformat(), "pool": POOL_PATH, "candidates": rows}, sys.stdout, ensure_ascii=False, indent=2)
        sys.stdout.write("\n")
        return
    if not rows:
        print("keine Kandidaten.")
        return
    print(f"Pool ({len(rows)})  Stand {on.isoformat()}  Datei {POOL_PATH}")
    for i, r in enumerate(rows, 1):
        img = "Bild ja" if r["image"] else "kein Bild"
        print(f"{i:2d}. [{r['status']}] {r['rank_score']:.3f}  Qualität {r['quality']:.3f} × Frische {r['freshness']:.3f}  ({r['age_days']} Tage, Beständigkeit {r['scores']['timelessness']})")
        print(f"    {r['id']}  {r['source']}  {r['type']}  Thema {r['theme']}")
        print(f"    {r['title']}  ({r['author']}, {r['published']})  {img}")
        print(f"    {r['thesis']}")


def cmd_rank(args):
    data = load_pool()
    on = today_zurich(args.date)
    expired = expire_pool(data, on, save=True)
    rows = ranked(data, on, statuses=("offen",))
    n = args.n or 10
    if args.json:
        json.dump({
            "date": on.isoformat(),
            "expired": [{"id": i, "reason": r} for i, r in expired],
            "ranking": [{"rank": i, "rank_score": rs, "quality": q, "freshness": f, "age_days": age, **c} for i, (rs, q, f, age, c) in enumerate(rows[:n], 1)],
        }, sys.stdout, ensure_ascii=False, indent=2)
        sys.stdout.write("\n")
        return
    if expired:
        print(f"Abgelaufen ({len(expired)}): " + "; ".join(f"{i} ({r})" for i, r in expired))
    print(f"Ranking der offenen Kandidaten, {on.isoformat()}  (Qualität × Frische, Frischeboden {F_FLOOR}, Härtegrenze {MAX_AGE_DAYS} Tage)")
    print("Eine unbenutzte, stärkere Vorwochen-These kann eine schwächere neue schlagen.")
    if not rows:
        print("keine offenen Kandidaten.")
        return
    for i, (rs, q, f, age, c) in enumerate(rows[:n], 1):
        print(f"{i:2d}. {rs:.3f}  Q {q:.3f} × F {f:.3f}  {c['source']} / {c['theme']}  {age}d  {c['published']}")
        print(f"    {c['title']}")
        print(f"    Scores: " + ", ".join(f"{SCORE_DE[k].split(' (')[0]} {c['scores'][k]}" for k in SCORE_KEYS))
        print(f"    {c['thesis']}")


def cmd_pick(args):
    data = load_pool()
    on = today_zurich(args.date)
    sat, sun = weekend_of(on)
    expired = expire_pool(data, sat, save=True)  # expiry as of Saturday of that weekend
    rows = ranked(data, sat, statuses=("offen",))
    saturday = rows[0][4] if rows else None
    sunday = None
    sunday_row = None
    if saturday:
        for rs, q, f, age, c in rows[1:]:
            if c["source"] != saturday["source"] and c["theme"] != saturday["theme"]:
                sunday, sunday_row = c, (rs, q, f, age)
                break
    out = {"weekend": {"saturday": sat.isoformat(), "sunday": sun.isoformat()}, "expired": expired,
           "saturday": None, "sunday": None, "sunday_note": None}
    if saturday:
        rs, q, f, age = rows[0][0], rows[0][1], rows[0][2], rows[0][3]
        out["saturday"] = {"rank_score": rs, "quality": q, "freshness": f, "age_days": age, **saturday}
    if sunday:
        rs, q, f, age = sunday_row
        out["sunday"] = {"rank_score": rs, "quality": q, "freshness": f, "age_days": age, **sunday}
    elif saturday and len(rows) > 1:
        out["sunday_note"] = "Kein zweiter offener Kandidat mit anderer Quelle und anderem Thema."
    elif not saturday:
        out["sunday_note"] = "Keine offenen Kandidaten."
    if args.json:
        # don't dump internal expire tuples raw
        out["expired"] = [{"id": i, "reason": r} for i, r in expired]
        json.dump(out, sys.stdout, ensure_ascii=False, indent=2)
        sys.stdout.write("\n")
        return
    print(f"Wochenend-Wahl  Samstag {sat.isoformat()} / Sonntag {sun.isoformat()}")
    if expired:
        print("Abgelaufen: " + "; ".join(f"{i} ({r})" for i, r in expired))
    def show(label, block):
        if not block:
            print(f"{label}: —")
            return
        print(f"{label}: {block['rank_score']:.3f}  {block['title']}")
        print(f"    {block['id']}")
        print(f"    {block['source']} / {block['theme']}  Qualität {block['quality']:.3f} × Frische {block['freshness']:.3f}  ({block['age_days']} Tage)")
        print(f"    {block['url']}")
        if not block.get("image"):
            print("    WARN: noch kein Titelbild (publish.py verlangt eines; Fallbacks in app-publish.md)")
    show("Samstag", out["saturday"])
    show("Sonntag", out["sunday"])
    if out["sunday_note"]:
        print("Sonntag: " + out["sunday_note"])
    return out


def cmd_mark_used(args):
    mark_used(args.id, args.edition, today=args.date)
    print(f"mark-used {norm_url(args.id)} → verwendet in {args.edition}")


def mark_used(url_or_id, edition_id, today=None):
    """Called by the CLI and by publish.py after a real (listed) edition is published."""
    if not url_or_id or not edition_id:
        raise Error("mark-used needs a url/id and an edition id")
    key = norm_url(url_or_id)
    data = load_pool()
    c = find_by_key(data, key)
    if not c:
        print(f"WARN deepdive pool: {key} is not in the pool; not marking used.", file=sys.stderr)
        return None
    c["status"] = "verwendet"
    c["used_in"] = edition_id
    save_pool(data)
    return c


def cmd_reject(args):
    key = norm_url(args.id)
    data = load_pool()
    c = find_by_key(data, key)
    if not c:
        raise Error(f"not in the pool: {key}")
    c["status"] = "verworfen"
    reason = (args.reason or "").strip()
    if reason:
        note = "Verworfen: " + reason
        c["notes"] = (c.get("notes") + " | " + note) if c.get("notes") else note
    save_pool(data)
    print(f"rejected {key}" + (f" ({reason})" if reason else ""))


def cmd_expire(args):
    data = load_pool()
    on = today_zurich(args.date)
    changed = expire_pool(data, on, save=True)
    if not changed:
        print(f"nichts abgelaufen (Stand {on.isoformat()})")
        return
    print(f"{len(changed)} abgelaufen (Stand {on.isoformat()}):")
    for i, r in changed:
        print(f"  {i}: {r}")


def build_parser():
    p = argparse.ArgumentParser(description="Pool of weekend Deep Dive candidates")
    sub = p.add_subparsers(dest="cmd", required=True)

    def add_date(sp):
        sp.add_argument("--date", "--today", dest="date", help="Zurich date YYYY-MM-DD (default: today)")
        return sp

    a = add_date(sub.add_parser("add", help="add a candidate (deduped by URL against the pool and sent.jsonl)"))
    a.add_argument("--url", required=True)
    a.add_argument("--source", required=True, help="stable source id (awilkinson, kobeissi, myrmikan, raoulgmi, andreijikh, themarket, howardmarks, apricitas, pettis, gmo, ecbblog, raydalio)")
    a.add_argument("--source-name", default="", help="display name")
    a.add_argument("--type", required=True, choices=list(TYPES) + list(TYPE_ALIASES))
    a.add_argument("--title", required=True)
    a.add_argument("--author", required=True)
    a.add_argument("--published", required=True, help="YYYY-MM-DD (date the source was published)")
    a.add_argument("--found", help="YYYY-MM-DD (default: today)")
    a.add_argument("--theme", required=True, help="slug; Saturday and Sunday picks must differ in source and theme")
    a.add_argument("--thesis", required=True, help="short German thesis note")
    a.add_argument("--scores", required=True, help="originality=…,data=…,relevance=…,credibility=…,timelessness=…,substance=… (each 1-10)")
    a.add_argument("--conflict", default="", help="conflict-of-interest note")
    a.add_argument("--image", required=True, help="yes/no: is a cover image available?")
    a.add_argument("--image-note", default="")
    a.add_argument("--notes", default="")
    a.add_argument("--overtaken", action="store_true")
    a.add_argument("--overtaken-note", default="")
    a.add_argument("--update", action="store_true", help="revise an existing candidate with the same URL")

    ls = add_date(sub.add_parser("list", help="list candidates"))
    ls.add_argument("--status", help="comma-separated: offen,verwendet,verworfen,abgelaufen")
    ls.add_argument("--json", action="store_true")

    rk = add_date(sub.add_parser("rank", help="rank open candidates"))
    rk.add_argument("-n", type=int, default=10)
    rk.add_argument("--json", action="store_true")

    pk = add_date(sub.add_parser("pick", help="best for Saturday, then best with a different source and theme for Sunday"))
    pk.add_argument("--json", action="store_true")

    mu = add_date(sub.add_parser("mark-used", help="mark a candidate as used in an edition"))
    mu.add_argument("id", help="pool id or URL")
    mu.add_argument("--edition", required=True)

    add_date(sub.add_parser("expire", help="mark open candidates older than 6 weeks, or overtaken, as abgelaufen"))

    rj = add_date(sub.add_parser("reject", help="mark a candidate as verworfen"))
    rj.add_argument("id")
    rj.add_argument("--reason", default="")
    return p


def main(argv=None):
    args = build_parser().parse_args(argv)
    ({
        "add": add_candidate,
        "list": cmd_list,
        "rank": cmd_rank,
        "pick": cmd_pick,
        "mark-used": cmd_mark_used,
        "expire": cmd_expire,
        "reject": cmd_reject,
    })[args.cmd](args)


if __name__ == "__main__":
    try:
        main()
    except Error:
        raise
    except Exception as e:
        sys.exit(f"deepdive pool: {e}")
