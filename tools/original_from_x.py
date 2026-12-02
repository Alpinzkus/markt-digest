#!/usr/bin/env python3
"""X article -> deep_dive.original (reader view blocks).

    python3 original_from_x.py <x-api-response.json> [--lang en] > original.json

Input: the saved result of get_posts_by_id with post.fields=article and
expansions=article.cover_media,article.media_entities, media.fields=url,type,width,height,media_key.
Output (stdout): {"type":"article","lang":..,"blocks":[..]} and meta on stderr (title, date, minutes).
X returns plain text only (no formatting, no image positions): short title-case lines become headings, runs of short lines
become lists, images are added as a gallery at the end ("Grafiken aus dem Artikel"). Review the headings before publishing.
"""
import argparse, json, re, sys


def load(path):
    t = open(path, encoding="utf-8").read()
    i = t.index('{"data"')
    return json.loads(t[i:t.rindex("}") + 1], strict=False)


def is_heading(line, nxt):
    l = line.strip().rstrip(":").strip()
    if not l or len(l) > 80 or nxt is None:
        return False
    if re.search(r"[.!…][”\"’)]*$", l) or not l[0].isalpha() and not l[0].isdigit():
        return False
    words = [w for w in re.findall(r"[A-Za-zÄÖÜäöüéèà][\w’'&-]*", l)]
    if not words or len(words) > 11:
        return False
    caps = sum(1 for w in words if w[0].isupper())
    small = {"a", "an", "the", "of", "to", "in", "on", "and", "or", "for", "is", "at", "by", "vs", "with", "from", "not", "now", "are", "it", "as", "its", "your", "you"}
    big = [w for w in words if w.lower() not in small]
    return bool(big) and all(w[0].isupper() or w[0].isdigit() for w in big) and caps >= 2


def blocks_from_text(text):
    lines = [x.strip() for x in text.replace("\r", "").split("\n")]
    lines = [x for x in lines if x]
    out, i = [], 0
    while i < len(lines):
        ln = lines[i]
        nxt = lines[i + 1] if i + 1 < len(lines) else None
        if is_heading(ln, nxt):
            out.append({"t": "h", "level": 2, "text": ln.rstrip(":").strip()})
            i += 1
            continue
        j = i
        run = []
        while j < len(lines) and len(lines[j]) <= 45 and not re.search(r"[.!?:][”\"’)]*$", lines[j]) and not is_heading(lines[j], lines[j + 1] if j + 1 < len(lines) else None):
            run.append(lines[j]); j += 1
        if len(run) >= 3:
            out.append({"t": "ul", "items": run})
            i = j
            continue
        out.append({"t": "p", "text": ln})
        i += 1
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--lang", default="en")
    a = ap.parse_args()
    d = load(a.file)
    art = d["data"]["article"]
    blocks = blocks_from_text(art["plain_text"])
    media = {m["media_key"]: m for m in (d.get("includes", {}).get("media") or [])}
    order = []
    cov = art.get("cover_media")
    if isinstance(cov, str):
        order.append(cov)
    for k in art.get("media_entities") or []:
        if k not in order:
            order.append(k)
    for k in media:
        if k not in order:
            order.append(k)
    imgs = [media[k] for k in order if k in media and media[k].get("type") == "photo" and media[k].get("url")]
    if imgs:
        blocks.append({"t": "h", "level": 2, "text": "Grafiken aus dem Artikel"})
        for n, m in enumerate(imgs, 1):
            blocks.append({"t": "img", "url": m["url"], "alt": f"Grafik {n} aus dem Artikel «{art.get('title', '')}»", "caption": f"Grafik {n} von {len(imgs)} (Original-Artikel)", "source": "article_cover"})
    words = len(art["plain_text"].split())
    print(json.dumps({"type": "article", "lang": a.lang, "blocks": blocks}, ensure_ascii=False, indent=1))
    print(f"title: {art.get('title')}; created_at: {d['data'].get('created_at')}; words: {words}; minutes: {max(1, round(words / 230))}; blocks: {len(blocks)}; images: {len(imgs)}", file=sys.stderr)


if __name__ == "__main__":
    main()
