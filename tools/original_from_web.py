#!/usr/bin/env python3
"""Web article -> deep_dive.original (reader view blocks), readability-style with BeautifulSoup.

    python3 original_from_web.py <url> [--lang de] > original.json

Takes <article> (or the container with the most paragraph text), keeps h2/h3, p, blockquote, lists and images (absolute URLs,
alt text, figcaption), drops nav/aside/footer/forms/scripts. Check the output: paywalled or script-rendered pages give too little text
(publish.py rejects articles under 1500 characters; then link only is NOT enough: choose another source).
"""
import argparse, json, re, sys, urllib.parse, urllib.request
from bs4 import BeautifulSoup

UA = "Mozilla/5.0 (compatible; markt-digest-publisher)"

def p_text_len(el):
    """Total characters in all nested <p> tags (not only direct children)."""
    if el is None:
        return 0
    return sum(len(p.get_text(" ", strip=True)) for p in el.find_all("p"))


def choose_root(soup):
    """Pick the tightest container that still holds most of the article text.

    The first <article> is often a teaser or related-story card (e.g. Carnegie
    'China Financial Markets' pages). Scoring only direct-child <p> also misses
    nested article bodies. Prefer the deepest container that keeps at least 80%
    of the longest candidate's paragraph text.
    """
    cands = []
    for el in soup.find_all(["article", "main", "div", "section"]):
        n = p_text_len(el)
        if n >= 400:
            cands.append((n, el))
    if not cands:
        return soup.body or soup
    best = max(n for n, _ in cands)
    tight = [(n, el) for n, el in cands if n >= 0.8 * best]
    # deepest = most parents; among those, the smaller text is the tighter wrap
    return max(tight, key=lambda c: (len(list(c[1].parents)), -c[0]))[1]




def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("--lang", default="de")
    a = ap.parse_args()
    html = urllib.request.urlopen(urllib.request.Request(a.url, headers={"User-Agent": UA}), timeout=30).read().decode("utf-8", "replace")
    soup = BeautifulSoup(html, "lxml")
    for t in soup(["script", "style", "nav", "aside", "footer", "form", "noscript", "iframe", "header", "svg", "button"]):
        t.decompose()
    root = choose_root(soup)
    blocks, seen = [], set()
    for el in root.find_all(["h2", "h3", "p", "blockquote", "ul", "ol", "img", "figure"]):
        if el.name == "figure":
            continue
        if el.name in ("p", "blockquote") and el.find_parent("blockquote") is not None and el.name == "p":
            continue
        if el.name in ("h2", "h3"):
            tx = el.get_text(" ", strip=True)
            if tx:
                blocks.append({"t": "h", "level": int(el.name[1]), "text": tx})
        elif el.name == "p":
            tx = re.sub(r"\s+", " ", el.get_text(" ", strip=True))
            if len(tx) > 1 and tx not in seen:
                seen.add(tx)
                blocks.append({"t": "p", "text": tx})
        elif el.name == "blockquote":
            tx = re.sub(r"\s+", " ", el.get_text(" ", strip=True))
            if tx:
                blocks.append({"t": "quote", "text": tx})
        elif el.name in ("ul", "ol"):
            items = [re.sub(r"\s+", " ", li.get_text(" ", strip=True)) for li in el.find_all("li", recursive=False)]
            items = [i for i in items if i]
            if items:
                blocks.append({"t": "ul", "items": items})
        elif el.name == "img":
            src = el.get("src") or el.get("data-src") or ""
            if not src or src.startswith("data:"):
                continue
            fig = el.find_parent("figure")
            cap = fig.find("figcaption").get_text(" ", strip=True) if fig and fig.find("figcaption") else ""
            blocks.append({"t": "img", "url": urllib.parse.urljoin(a.url, src), "alt": el.get("alt") or cap or "Bild aus dem Artikel", "caption": cap, "source": "article_cover"})
    title = (soup.find("h1").get_text(" ", strip=True) if soup.find("h1") else (soup.title.string if soup.title else ""))
    chars = sum(len(b.get("text", "")) + sum(len(i) for i in b.get("items", [])) for b in blocks)
    print(json.dumps({"type": "article", "lang": a.lang, "blocks": blocks}, ensure_ascii=False, indent=1))
    print(f"title: {title}; blocks: {len(blocks)}; text characters: {chars}; images: {sum(1 for b in blocks if b['t'] == 'img')}", file=sys.stderr)


if __name__ == "__main__":
    main()
