/* Markt-Digest app: vanilla JS, no build step. Data: index.json + editions/<id>.json */
(function () {
  "use strict";

  var SECTIONS = [
    { key: "makro", label: "Makro und Notenbanken", short: "Makro", id: "makro-notenbanken" },
    { key: "geopolitik", label: "Geopolitik", short: "Geopolitik", id: "geopolitik" },
    { key: "aktien", label: "Aktien und Earnings", short: "Aktien", id: "aktien-earnings" },
    { key: "tech", label: "Tech und KI", short: "Tech", id: "tech-ki" },
    { key: "europa", label: "Europa", short: "Europa", id: "europa" },
    { key: "asien", label: "Asien", short: "Asien", id: "asien" },
    { key: "schweiz", label: "Schweiz", short: "Schweiz", id: "schweiz" },
    { key: "vietnam", label: "Vietnam", short: "Vietnam", id: "vietnam" },
    { key: "krypto", label: "Krypto und DeFi", short: "Krypto", id: "krypto-defi" }
  ];
  var HORIZON = { kurzfristig: "Tage–Wochen", mittelfristig: "Monate", langfristig: "Jahre" };
  var DD_ID = "deep-dive";
  var DD_KIND = {
    these: "Die These", belege: "Belege und Zahlen", gegenargumente: "Gegenargumente und Risiken",
    langfrist: "Was es für Langfristanleger heisst", kontext: "Kontext"
  };
  var DD_TYPE = { video: "Video", pdf: "PDF-Report", article: "Artikel", "x-article": "X-Artikel" };
  var DD_CTA = { video: "Video ansehen", pdf: "PDF öffnen", article: "Original lesen", "x-article": "Artikel auf X lesen" };
  var WD_LONG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

  var $main = document.getElementById("main");
  var $tabs = document.getElementById("tabs");
  var $newbar = document.getElementById("newbar");
  var state = { index: null, current: null, edition: null, open: {}, breaking: [] };
  var spy = null;

  /* ---------- helpers ---------- */
  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  }
  function safeUrl(u) { return /^https?:\/\//i.test(u) ? u : "#"; }
  function scrollToId(id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
  function fetchJson(path) {
    return fetch(path + (path.indexOf("?") < 0 ? "?" : "&") + "t=" + Date.now(), { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(path + " " + r.status);
      return r.json();
    });
  }
  var MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  var DAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  function dayLabel(date) {
    var p = date.split("-").map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12));
    return DAYS[d.getUTCDay()] + " " + p[2] + ". " + MONTHS[p[1] - 1];
  }
  /* One edition per day: the usual morning edition needs no suffix, tests and evening editions keep theirs. */
  function slotLabel(e) {
    if (e.label === "Morgenausgabe") return "";
    if (e.label === "Abendausgabe") return "Abend";
    return (e.label || "").replace(/ausgabe$/i, "") || e.slot;
  }
  function tabText(e) {
    var parts = [dayLabel(e.date)], sl = slotLabel(e);
    if (sl) parts.push(sl);
    return parts.join(" · ");
  }
  function asOf(iso) {
    try {
      return new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) + " Uhr";
    } catch (e) { return iso; }
  }

  /* ---------- theme ---------- */
  function setTheme(t, save) {
    document.documentElement.setAttribute("data-theme", t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", t === "dunkel" ? "#161616" : "#F7F5F0");
    if (save) { try { localStorage.setItem("md-theme", t); } catch (e) {} }
    document.querySelectorAll("#theme-seg button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-theme-value") === t));
    });
  }
  document.querySelectorAll("#theme-seg button").forEach(function (b) {
    b.addEventListener("click", function () { setTheme(b.getAttribute("data-theme-value"), true); });
  });
  setTheme(document.documentElement.getAttribute("data-theme"), false);

  /* ---------- heights for hero + anchors ---------- */
  var topbar = document.getElementById("topbar");
  function measure() {
    var root = document.documentElement.style;
    root.setProperty("--topbar-h", topbar.offsetHeight + "px");
    var sn = document.getElementById("secnav");
    if (sn) root.setProperty("--stick-h", sn.offsetHeight + "px");
  }
  measure();
  if (window.ResizeObserver) new ResizeObserver(measure).observe(topbar);
  addEventListener("resize", measure);

  /* ---------- tabs ---------- */
  /* The edition tabs live in the top bar, which scrolls away. Never call
     Element.scrollIntoView on a tab: that scrolls the window to bring the bar
     back, which jumps the reader to the start. Only adjust $tabs.scrollLeft. */
  function scrollTabsHorizontally(btn) {
    if (!btn || !$tabs) return;
    var cr = $tabs.getBoundingClientRect(), br = btn.getBoundingClientRect();
    var delta = (br.left + br.right) / 2 - (cr.left + cr.right) / 2;
    if (Math.abs(delta) >= 1) $tabs.scrollLeft += delta;
  }
  function renderTabs() {
    if (!state.index) return;
    var sig = state.index.editions.map(function (e) { return e.id + "\t" + tabText(e); }).join("|") + "#" + state.current;
    if ($tabs.getAttribute("data-sig") === sig) return;
    $tabs.setAttribute("data-sig", sig);
    $tabs.textContent = "";
    state.index.editions.forEach(function (e) {
      var active = e.id === state.current;
      $tabs.appendChild(h("button", {
        type: "button", "data-id": e.id, "aria-current": active ? "true" : null,
        title: e.lead, text: tabText(e),
        onclick: function () { show(e.id, true); }
      }));
    });
    scrollTabsHorizontally($tabs.querySelector('[aria-current="true"]'));
  }

  /* ---------- rendering ---------- */
  function figure(img, eager) {
    var im = h("img", { src: img.src, alt: img.alt, loading: eager ? "eager" : "lazy", decoding: "async", style: "aspect-ratio:" + (img.ratio || "16/9") });
    return h("div", { class: "fig" }, [im, img.caption ? h("div", { class: "cap", text: img.caption }) : null]);
  }
  function impactLine(item) {
    var el = h("div", { class: "impact" }, [h("span", { class: "lbl", text: "Einschätzung: " })]);
    item.impact.forEach(function (leg, i) {
      if (i > 0) el.appendChild(document.createTextNode(" · "));
      el.appendChild(h("span", { class: leg.stance === "Bullish" ? "bullish" : "bearish", text: leg.stance + ":" }));
      el.appendChild(document.createTextNode(" " + leg.asset + " (" + leg.horizon + ", " + HORIZON[leg.horizon] + ")"));
    });
    return el;
  }
  function card(item, sec) {
    var moreBox = h("div", { class: "more", hidden: !state.open[item.id] }, []);
    item.tweets.forEach(function (t) {
      moreBox.appendChild(h("div", { class: "quote" }, [h("div", { class: "txt", text: t.text }), h("div", { class: "cite", text: t.cite })]));
    });
    item.extra_images.forEach(function (im) { moreBox.appendChild(figure(im, false)); });
    var hasMore = item.tweets.length || item.extra_images.length;
    var btn = h("button", {
      type: "button", class: "more-btn", "aria-expanded": String(!!state.open[item.id]), text: state.open[item.id] ? "Weniger" : "+ Mehr",
      onclick: function () {
        var open = moreBox.hidden;
        moreBox.hidden = !open; state.open[item.id] = open;
        btn.textContent = open ? "Weniger" : "+ Mehr"; btn.setAttribute("aria-expanded", String(open));
      }
    });
    return h("div", { class: "card", id: item.id, "data-sec": item.section }, [
      h("h3", { text: item.headline }),
      item.image ? figure(item.image, false) : placeholder(item, sec ? sec.label : ""),
      h("p", { class: "abstract", text: item.abstract }),
      impactLine(item),
      h("p", { class: "byline", text: item.byline }),
      h("div", { class: "links" }, item.sources.map(function (s) {
        return h("a", { href: safeUrl(s.url), target: "_blank", rel: "noopener noreferrer", text: s.title + " · " + (s.site || "X") });
      })),
      hasMore ? btn : null,
      hasMore ? moreBox : null
    ]);
  }
  function placeholder(item, secLabel) {
    return h("div", { class: "ph", "data-sec": item.section, role: "img", "aria-label": "Kein Bild im Post. Quelle: @" + item.handle }, [
      h("div", { class: "h", text: "@" + item.handle }),
      h("div", { class: "s", text: secLabel + " · Post auf X" })
    ]);
  }

  function chip(label, count, sec, onclick) {
    return h("button", { type: "button", class: "chip", "data-sec": sec || null, onclick: onclick }, [
      sec ? h("i") : null, label, count ? h("span", { class: "n", text: String(count) }) : null
    ]);
  }

  /* ---------- Deep Dive (Samstag und Sonntag: Titelseite + erste Rubrik) ---------- */
  function ddDate(iso) {
    var p = String(iso || "").split("-").map(Number);
    return p.length === 3 ? p[2] + ". " + MONTHS[p[1] - 1] + " " + p[0] : "";
  }
  function ddLength(dd) {
    var l = dd.length || {}, bits = [];
    if (l.minutes) bits.push(l.minutes + " Min. " + (l.kind === "watch" ? "Laufzeit" : "Lesezeit"));
    if (l.detail) bits.push(l.detail);
    return bits.join(" · ");
  }
  function ddMeta(dd) {
    var bits = [dd.source_name];
    if (dd.author && dd.author !== dd.source_name) bits.push(dd.author);
    return bits.join(" · ");
  }
  function ddFigure(img, dd, eager) {
    var fig = figure(img, eager);
    if (dd.source_type === "video") {
      fig.classList.add("dd-video");
      fig.appendChild(h("span", { class: "dd-play", "aria-hidden": "true", text: "▶" }));
    }
    return fig;
  }
  /* ----- original inside the app: reader overlay (article, pdf) or inline player (video) ----- */
  var readerEl = null;
  function closeReader() {
    if (!readerEl) return;
    readerEl.remove(); readerEl = null;
    document.documentElement.classList.remove("rd-lock");
  }
  function ddCredit(dd, pos) {
    var o = dd.original || {};
    return h("div", { class: "rd-credit rd-credit-" + pos }, [
      h("div", { class: "rd-credit-t", text: "Original von " + dd.author + (dd.source_date ? " · " + ddDate(dd.source_date) : "") }),
      h("div", { class: "rd-credit-s", text: dd.source_name + (o.lang === "en" ? " · Originalsprache Englisch" : "") }),
      h("a", { class: "rd-credit-a", href: safeUrl(dd.url), target: "_blank", rel: "noopener noreferrer", text: (DD_CTA[dd.source_type] || "Original öffnen") + " ↗" })
    ]);
  }
  function readerBlocks(blocks) {
    return blocks.map(function (b) {
      if (b.t === "h") return h(b.level === 3 ? "h3" : "h2", { class: "rd-h", text: b.text });
      if (b.t === "quote") return h("blockquote", { class: "rd-q", text: b.text });
      if (b.t === "ul") return h("ul", { class: "rd-ul" }, (b.items || []).map(function (i) { return h("li", { text: i }); }));
      if (b.t === "img") return h("a", { class: "rd-img", href: safeUrl(b.src), target: "_blank", rel: "noopener" }, [figure(b, false)]);
      return h("p", { text: b.text });
    });
  }
  function readerPdf(dd, o, bar) {
    var pages = o.pages || [], ind = h("span", { class: "rd-pg", text: pages.length ? "Seite 1 / " + pages.length : "" });
    bar.appendChild(ind);
    var box = h("div", { class: "rd-pages" }, pages.map(function (p, i) {
      var im = h("img", { src: p.src, alt: "Seite " + (i + 1) + " von " + pages.length, loading: i < 2 ? "eager" : "lazy", decoding: "async", style: "aspect-ratio:" + (p.ratio || "17/22") });
      im.addEventListener("error", function () {
        im.replaceWith(h("p", { class: "rd-fail" }, ["Seite " + (i + 1) + " konnte nicht geladen werden. ", h("a", { href: safeUrl(o.src), target: "_blank", rel: "noopener", text: "PDF öffnen" })]));
      });
      return h("div", { class: "rd-page", "data-n": String(i + 1) }, [im]);
    }));
    if (window.IntersectionObserver && pages.length) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) ind.textContent = "Seite " + e.target.getAttribute("data-n") + " / " + pages.length; });
      }, { rootMargin: "-45% 0px -45% 0px" });
      setTimeout(function () { box.querySelectorAll(".rd-page").forEach(function (el) { io.observe(el); }); }, 0);
    }
    return [h("p", { class: "rd-hint", text: "Zum Vergrössern zwei Finger auseinanderziehen oder doppelt tippen." }), box, h("p", { class: "rd-pdf-link" }, [h("a", { href: safeUrl(o.src), target: "_blank", rel: "noopener noreferrer", text: "PDF im Original öffnen oder speichern ↗" })])];
  }
  function openReader(dd) {
    var o = dd.original; if (!o || readerEl) return;
    var close = h("button", { type: "button", class: "rd-close", "aria-label": "Schliessen", onclick: function () {
      if (history.state && history.state.rd) history.back(); else closeReader();
    } }, ["←", h("span", { text: " Zurück" })]);
    var bar = h("div", { class: "rd-bar" }, [close, h("span", { class: "rd-bt", text: dd.original_title || dd.headline })]);
    var kids = [ddCredit(dd, "top"), h("h1", { class: "rd-title", text: dd.original_title || dd.headline })];
    if (o.type === "pdf") kids = kids.concat(readerPdf(dd, o, bar));
    else kids = kids.concat(readerBlocks(o.blocks || []));
    kids.push(ddCredit(dd, "bottom"));
    var inner = h("div", { class: "rd-in rd-" + o.type }, kids);
    readerEl = h("div", { class: "reader", role: "dialog", "aria-modal": "true", "aria-label": "Original: " + (dd.original_title || dd.headline) }, [bar, h("div", { class: "rd-scroll" }, [inner])]);
    document.body.appendChild(readerEl);
    document.documentElement.classList.add("rd-lock");
    history.pushState({ rd: 1 }, "", location.href);
    close.focus();
  }
  function ddPlayer(dd, o) {
    var link = h("a", { class: "dd-yt-link", href: safeUrl(dd.url), target: "_blank", rel: "noopener noreferrer", text: "Auf YouTube öffnen ↗" });
    var box = h("div", { class: "dd-player" }, []);
    var poster = h("button", { type: "button", class: "dd-poster", "aria-label": "Video abspielen" }, [
      dd.image ? h("img", { src: dd.image.src, alt: dd.image.alt, decoding: "async" }) : null,
      h("span", { class: "dd-play", "aria-hidden": "true", text: "▶" })
    ]);
    poster.addEventListener("click", function () {
      var f = h("iframe", { src: "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(o.video_id) + "?autoplay=1&rel=0&playsinline=1", title: dd.original_title || dd.headline,
        allow: "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen", allowfullscreen: true, referrerpolicy: "strict-origin-when-cross-origin" });
      box.textContent = ""; box.appendChild(f);
    });
    box.appendChild(poster);
    var tr = (o.transcript && o.transcript.length) ? h("details", { class: "dd-transcript" }, [
      h("summary", { text: "Transkript (" + o.transcript.length + " Abschnitte)" }),
      h("div", {}, o.transcript.map(function (t) { return h("p", {}, [t.t ? h("b", { text: t.t + " " }) : null, t.text]); }))
    ]) : h("p", { class: "dd-note", text: "Kein Transkript verfügbar." });
    return h("div", { class: "dd-video-wrap" }, [box, h("div", { class: "dd-yt-row" }, [link]), tr]);
  }

  function ddSection(dd) {
    var typeLabel = DD_TYPE[dd.source_type] || "Quelle";
    var len = ddLength(dd), o = dd.original || null;
    var head = h("div", { class: "dd-head" }, [
      h("span", { class: "dd-type", text: typeLabel }),
      h("span", { class: "dd-src", text: ddMeta(dd) }),
      dd.source_date ? h("span", { class: "dd-date", text: ddDate(dd.source_date) }) : null,
      len ? h("span", { class: "dd-len", text: len }) : null
    ]);
    var nums = (dd.key_numbers && dd.key_numbers.length) ? h("ul", { class: "dd-nums", "aria-label": "Kennzahlen aus der Quelle" }, dd.key_numbers.map(function (n) {
      return h("li", {}, [h("b", { text: n.value }), h("span", { text: n.label })]);
    })) : null;
    var inlineVideo = o && o.type === "video" && o.video_id;
    var readBtn = (o && o.type !== "video") ? h("button", { type: "button", class: "dd-cta dd-read", onclick: function () { openReader(dd); } }, [
      o.type === "pdf" ? "Report im Original lesen" : "Original lesen",
      h("span", { class: "dd-read-m", text: [len, o.lang === "en" ? "Englisch" : ""].filter(Boolean).join(" · ") })
    ]) : null;
    var main = h("div", { class: "dd-main" }, [
      head,
      h("h3", { class: "dd-title", text: dd.headline }),
      dd.original_title ? h("div", { class: "dd-orig", text: "Originaltitel: " + dd.original_title }) : null,
      inlineVideo ? ddPlayer(dd, o) : (dd.image ? ddFigure(dd.image, dd, false) : null),
      h("p", { class: "dd-summary", text: dd.summary || dd.teaser }),
      impactLine(dd),
      readBtn,
      dd.note ? h("p", { class: "dd-note", text: dd.note }) : null
    ]);
    var aside = h("aside", { class: "dd-aside" }, [
      nums,
      h("div", { class: "dd-srcbox" }, [
        h("div", { class: "dd-srcbox-l", text: "Quelle" }),
        h("div", { class: "dd-srcbox-t", text: dd.original_title || dd.headline }),
        h("div", { class: "dd-srcbox-m", text: ddMeta(dd) + (dd.source_date ? " · " + ddDate(dd.source_date) : "") }),
        h("a", { class: "dd-link", href: safeUrl(dd.url), target: "_blank", rel: "noopener noreferrer" }, [(DD_CTA[dd.source_type] || "Original öffnen"), h("span", { "aria-hidden": "true", text: " ↗" })])
      ])
    ]);
    return h("div", { class: "section dd", "data-sec": "deepdive" }, [
      h("h2", { id: DD_ID, text: "Deep Dive" }),
      h("article", { class: "dd-card" }, [h("div", { class: "dd-cols" }, [main, aside])]),
      h("p", { class: "dd-foot", text: "Kurzfassung und Einordnung des Markt-Digest. Das Original wird mit Quellenangabe wiedergegeben, die Urheberrechte liegen bei den Autoren. Keine Anlageberatung." })
    ]);
  }

  /* ---------- Wochenvorschau (every edition, at the end) ---------- */
  var WEEK_ID = "wochenvorschau";
  var WDAY = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  var WDAY_SHORT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  var STATUS_LABEL = { bestätigt: null, "zu bestätigen": "zu bestätigen", verschoben: "verschoben", abgesagt: "abgesagt", erledigt: "erledigt" };
  var STATUS_CLASS = { "zu bestätigen": "tbc", verschoben: "verschoben", abgesagt: "abgesagt", erledigt: "erledigt" };
  function dayParts(date) {
    var p = date.split("-").map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12));
    return { wd: WDAY[d.getUTCDay()], wds: WDAY_SHORT[d.getUTCDay()], day: p[2], mon: MONTHS[p[1] - 1] };
  }
  function pctText(n) { return (Math.round(n * 10) / 10).toString().replace(".", ",") + " %"; }
  function oddsBlock(list) {
    if (!list || !list.length) return null;
    var latest = list.reduce(function (a, o) { return o.as_of > a ? o.as_of : a; }, list[0].as_of);
    return h("div", { class: "odds" }, [
      h("div", { class: "odds-head", text: "Polymarket-Wahrscheinlichkeiten" })
    ].concat(list.map(function (o) {
      return h("div", { class: "odd" }, [
        h("div", { class: "odd-top" }, [
          h("a", { class: "odd-l", href: safeUrl(o.url), target: "_blank", rel: "noopener noreferrer", text: o.label }),
          h("span", { class: "odd-p", text: pctText(o.pct) })
        ]),
        h("div", { class: "odd-bar", role: "img", "aria-label": pctText(o.pct) }, [h("i", { style: "width:" + Math.max(1, Math.min(100, o.pct)) + "%" })])
      ]);
    })).concat([h("div", { class: "odds-foot" }, ["Marktpreis, kein Konsens. Stand ", asOf(latest), " (Zürich). ",
      h("a", { href: safeUrl(list[0].url), target: "_blank", rel: "noopener noreferrer", text: "Zum Markt ↗" })])]));
  }
  function srcLinks(list) {
    if (!list || !list.length) return null;
    return h("div", { class: "links" }, list.map(function (s) {
      return h("a", { href: safeUrl(s.url), target: "_blank", rel: "noopener noreferrer", text: s.title + " · " + (s.site || "Web") });
    }));
  }
  function legs(list) {
    if (!list || !list.length) return null;
    var el = h("div", { class: "impact" }, [h("span", { class: "lbl", text: "Einschätzung: " })]);
    list.forEach(function (leg, i) {
      if (i > 0) el.appendChild(document.createTextNode(" · "));
      el.appendChild(h("span", { class: leg.stance === "Bullish" ? "bullish" : "bearish", text: leg.stance + ":" }));
      el.appendChild(document.createTextNode(" " + leg.asset + " (" + leg.horizon + ", " + HORIZON[leg.horizon] + ")" + (leg.when ? " " + leg.when : "")));
    });
    return el;
  }
  function tag(cat) { return h("span", { class: "tag", "data-cat": cat, text: cat }); }
  function resultBlock(res, compact) {
    if (!res) return null;
    if (compact) {
      return h("div", { class: "ev-res", text: "Ergebnis: " + res.actual + (res.vs ? " — " + res.vs : "") });
    }
    return h("div", { class: "ev-result" }, [
      h("div", { class: "ev-result-h", text: "Ergebnis" }),
      h("p", {}, [h("strong", { text: "Tatsächlicher Wert: " }), res.actual]),
      res.vs ? h("p", {}, [h("strong", { text: "Gegen den Konsens: " }), res.vs]) : null,
      res.taken_as ? h("p", {}, [h("strong", { text: "Wie aufgenommen: " }), res.taken_as]) : null,
      srcLinks(res.sources)
    ]);
  }

  var hoverable = window.matchMedia && matchMedia("(hover: hover) and (min-width: 1000px)");
  var wide = window.matchMedia && matchMedia("(min-width: 1000px)");
  var evReg = [];
  function closeAllEvents(except) {
    evReg.forEach(function (r) { if (r !== except && state.open[r.key]) { r.li.__pinned = false; r.li.__hover = false; r.set(false); } });
  }
  document.addEventListener("click", function (e) {
    if (wide && wide.matches && !(e.target.closest && e.target.closest(".ev"))) closeAllEvents(null);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && readerEl) { if (history.state && history.state.rd) history.back(); else closeReader(); return; }
    if (e.key === "Escape" && wide && wide.matches) closeAllEvents(null);
  });

  function eventRow(ev, dayIdx) {
    var key = "ev-" + ev.id;
    var done = ev.status === "erledigt" || ev.status === "abgesagt";
    var stLabel = STATUS_LABEL[ev.status];
    var detKids = [
      ev.consensus ? h("p", {}, [h("strong", { text: "Erwartet: " }), ev.consensus]) : null,
      resultBlock(ev.result, false),
      ev.why ? h("p", {}, [h("strong", { text: "Warum es zählt: " }), ev.why]) : null,
      (ev.scenarios && ev.scenarios.length) ? h("div", { class: "scen" }, ev.scenarios.map(function (x) {
        return h("div", { class: "sc" }, [h("div", { class: "sc-l", text: x.label }), h("div", { class: "sc-t", text: x.text })]);
      })) : null,
      legs(ev.impact),
      ev.status === "erledigt" ? null : oddsBlock(ev.odds),
      srcLinks(ev.sources)
    ];
    var det = h("div", { class: "ev-det", id: key + "-d", hidden: !state.open[key] }, detKids);
    var head = h("button", { type: "button", class: "ev-h", "aria-expanded": String(!!state.open[key]), "aria-controls": key + "-d" }, [
      h("span", { class: "ev-t", text: ev.time }),
      h("span", { class: "ev-m" }, [
        h("span", { class: "ev-tags" }, [
          tag(ev.category),
          ev.region ? h("span", { class: "ev-r", text: ev.region }) : null,
          ev.top ? h("span", { class: "ev-hi", text: "Wichtig" }) : null,
          stLabel ? h("span", { class: "ev-st ev-st-" + (STATUS_CLASS[ev.status] || ev.status), text: stLabel }) : null
        ]),
        h("span", { class: "ev-ti", text: ev.title }),
        ev.time_note ? h("span", { class: "ev-tn", text: ev.time_note }) : null,
        ev.result ? resultBlock(ev.result, true) : null
      ])
    ]);
    var shine = (ev.top && !done) ? h("span", { class: "ev-shine", "aria-hidden": "true" }) : null;
    var li = h("li", {
      class: "ev" + (ev.top ? " ev-focus" : "") + (done ? " ev-done" : ""),
      id: key,
      "data-cat": ev.category,
      "data-top": ev.top ? "true" : null,
      "data-status": ev.status || "bestätigt",
      "data-open": String(!!state.open[key])
    }, [shine, head, det]);
    function set(open) {
      if (open && wide && wide.matches) closeAllEvents(reg);
      det.hidden = !open; state.open[key] = open;
      li.setAttribute("data-open", String(open)); head.setAttribute("aria-expanded", String(open));
      if (open && wide && wide.matches) {
        det.style.top = ""; det.style.bottom = "";
        requestAnimationFrame(function () {
          var r = det.getBoundingClientRect();
          if (r.bottom > innerHeight - 16) { det.style.top = "auto"; det.style.bottom = "calc(100% + 6px)"; }
        });
      } else { det.style.top = ""; det.style.bottom = ""; }
    }
    var reg = { key: key, li: li, set: set }; evReg.push(reg);
    head.addEventListener("click", function () {
      if (state.open[key] && li.__pinned) { li.__pinned = false; set(false); }
      else { li.__pinned = true; set(true); }
    });
    var t = null;
    li.addEventListener("mouseenter", function () {
      if (!hoverable || !hoverable.matches || state.open[key]) return;
      t = setTimeout(function () { li.__hover = true; set(true); }, 140);
    });
    li.addEventListener("mouseleave", function () {
      clearTimeout(t);
      if (li.__hover && !li.__pinned) set(false);
      li.__hover = false;
    });
    return li;
  }

  function weekSection(wa) {
    evReg.length = 0;
    var legendCats = [];
    wa.days.forEach(function (d) { d.events.forEach(function (e) { if (legendCats.indexOf(e.category) < 0) legendCats.push(e.category); }); });
    var cal = h("div", { class: "cal" }, wa.days.map(function (d, di) {
      var dp = dayParts(d.date);
      return h("section", { class: "day" + (d.events.length ? "" : " empty") + (di >= 3 ? " right" : ""), "aria-label": dp.wd + ", " + dp.day + ". " + dp.mon }, [
        h("h4", {}, [h("span", { class: "dw", text: dp.wd }), h("span", { class: "dd", text: dp.day + ". " + dp.mon })]),
        d.note ? h("p", { class: "day-note", text: d.note }) : null,
        d.events.length ? h("ul", { class: "evs" }, d.events.map(function (e) { return eventRow(e, di); })) : h("p", { class: "day-none", text: "Keine Termine" })
      ]);
    }));
    return h("div", { class: "section week", "data-sec": "woche" }, [
      h("h2", { id: WEEK_ID, text: "Wochenvorschau" }),
      h("div", { class: "wk-range", text: wa.range_label }),
      wa.intro ? h("p", { class: "wk-intro", text: wa.intro }) : null,
      h("div", { class: "wk-stand", text: "Stand " + asOf(wa.as_of) + " (Zürich) · alle Zeiten Zürcher Zeit · Prognosen sind Erwartungen, keine Zusagen" }),
      h("div", { class: "legend", "aria-label": "Kategorien" }, legendCats.map(tag).concat([
        h("span", { class: "ev-hi", text: "Wichtig" }),
        h("span", { class: "legend-hint", text: "goldener Schimmer: die marktbewegendsten Termine · antippen oder (am Computer) mit der Maus überfahren für Details" })
      ])),
      cal,
      wa.footnote ? h("p", { class: "wk-foot", text: wa.footnote }) : null
    ]);
  }

  /* ---------- Wochenrückblick (Sunday editions, at the end, replaces the Wochenvorschau) ---------- */
  var REVIEW_ID = "wochenrueckblick";
  var REVIEW_STATUS_LABEL = { neu: "Neu", anhaltend: "Hält", "verstärkt": "Verstärkt", "abgeschwächt": "Abgeschwächt", gekippt: "Gekippt", umbruch: "Umbruch" };
  var WD_SHORT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  function editionDayShort(edId) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(edId || "");
    if (!m) return edId || "";
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
    return WD_SHORT[d.getUTCDay()] + " " + (+m[3]) + ". " + MONTHS[+m[2] - 1];
  }
  function editionKnown(edId) {
    if (state.current === edId) return true;
    var eds = state.index && state.index.editions || [];
    return eds.some(function (e) { return e.id === edId; });
  }
  function refTargetId(r) { return r.item ? r.item : (r.event ? "ev-" + r.event : ""); }
  function refHref(r) {
    var t = refTargetId(r);
    return "?e=" + encodeURIComponent(r.edition) + (t ? "&to=" + encodeURIComponent(t) : "");
  }
  /* Jump to the referenced edition and item/event. Same edition: just scroll. */
  function openReference(r, ev) {
    if (ev && (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button === 1)) return; /* open in new tab */
    if (ev) ev.preventDefault();
    var t = refTargetId(r);
    if (state.current === r.edition) { if (t) scrollToTarget(t); return; }
    show(r.edition, true, t ? "target:" + t : "top");
  }
  function findTarget(t) {
    if (!t) return null;
    var el = document.getElementById(t);
    if (!el && t.indexOf("ev-") !== 0) el = document.getElementById("ev-" + t);
    return el;
  }
  function scrollToTarget(t) {
    var el = findTarget(t);
    if (!el) { scrollTo(0, 0); return false; }
    if (el.classList.contains("ev") && el.getAttribute("data-open") !== "true") {
      var btn = el.querySelector(".ev-h");
      if (btn) btn.click();
    }
    var pad = 0;
    try { pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0; } catch (e) {}
    var apply = function () {
      var node = findTarget(t);
      if (!node) return;
      var y = Math.max(0, (window.scrollY || 0) + node.getBoundingClientRect().top - pad - 8);
      scrollTo(0, y);
    };
    apply();
    requestAnimationFrame(function () { apply(); requestAnimationFrame(apply); });
    setTimeout(apply, 150);
    setTimeout(function () { apply(); highlightTarget(t); }, 450);
    return true;
  }
  function highlightTarget(t) {
    var el = findTarget(t);
    if (!el) return;
    el.classList.remove("wr-target");
    void el.offsetWidth;
    el.classList.add("wr-target");
    setTimeout(function () { el.classList.remove("wr-target"); }, 2600);
  }
  /* Split a report text on [^refId] markers and turn them into superscript citation links. */
  function richText(text, refMap, refNo) {
    var out = [], re = /\[\^([A-Za-z0-9][A-Za-z0-9_-]*)\]/g, last = 0, m;
    text = String(text || "");
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      var r = refMap[m[1]];
      if (r) out.push(citeLink(r, refNo[r.id]));
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }
  function citeLink(r, n) {
    var known = editionKnown(r.edition);
    var label = editionDayShort(r.edition) + (r.label ? " · " + r.label : "");
    if (!known) {
      return h("sup", { class: "wr-cite wr-cite-off", title: "Ausgabe nicht mehr in der App (älter als 7 Tage). Originalquelle: " + label }, [
        h("a", { href: safeUrl(r.url), target: "_blank", rel: "noopener noreferrer", "aria-label": "Beleg " + n + ": Originalquelle öffnen" , text: String(n) })
      ]);
    }
    return h("sup", { class: "wr-cite" }, [
      h("a", { href: refHref(r), title: "Zur Ausgabe " + label, "aria-label": "Beleg " + n + ": " + label, onclick: function (ev) { openReference(r, ev); }, text: String(n) })
    ]);
  }
  function refChips(ids, refMap, refNo) {
    if (!ids || !ids.length) return null;
    var seen = {};
    return h("span", { class: "wr-refchips" }, ids.map(function (id) {
      if (seen[id] || !refMap[id]) return null; seen[id] = true;
      return citeLink(refMap[id], refNo[id]);
    }));
  }
  function reviewSection(wr) {
    var refs = wr.references || [];
    var refMap = {}, refNo = {};
    refs.forEach(function (r, i) { refMap[r.id] = r; refNo[r.id] = i + 1; });
    var per = wr.period || {};
    var paras = wr.body || [];
    var body = paras.length ? h("div", { class: "wr-body" }, paras.map(function (p, i) {
      var marks = [];
      String(p.text || "").replace(/\[\^([A-Za-z0-9][A-Za-z0-9_-]*)\]/g, function (_, id) { marks.push(id); return _; });
      var extra = (p.refs || []).filter(function (id) { return marks.indexOf(id) < 0; });
      return h("div", { class: "wr-p" + (i === 0 && !p.heading ? " wr-first" : "") }, [
        p.heading ? h("h3", { class: "wr-h", text: p.heading }) : null,
        h("p", {}, richText(p.text, refMap, refNo).concat(extra.length ? [document.createTextNode(" "), refChips(extra, refMap, refNo)] : []))
      ]);
    })) : null;
    var trends = (wr.trends && wr.trends.length) ? h("div", { class: "wr-trends" }, [
      h("h3", { class: "wr-sub", text: "Themen der Woche" }),
      h("ul", { class: "wr-trend-list" }, wr.trends.map(function (t) {
        var st = t.status || "neu";
        return h("li", { class: "wr-trend", "data-status": st }, [
          h("span", { class: "wr-st", "data-status": st, text: REVIEW_STATUS_LABEL[st] || st }),
          h("div", { class: "wr-trend-m" }, [
            h("div", { class: "wr-trend-t" }, [t.title].concat(t.refs && t.refs.length ? [" ", refChips(t.refs, refMap, refNo)] : [])),
            t.note ? h("p", { class: "wr-trend-n" }, richText(t.note, refMap, refNo)) : null
          ])
        ]);
      }))
    ]) : null;
    var prior = wr.prior_reviews || [];
    var priorLine = h("p", { class: "wr-prior", text: prior.length
      ? "Verglichen mit " + prior.length + (prior.length === 1 ? " früherem Rückblick" : " früheren Rückblicken") + " (" + prior.map(editionDayShort).join(", ") + ")."
      : "Erster Wochenrückblick: Die Themen werden ab dem nächsten Sonntag mit diesem Stand verglichen." });
    var impact = (wr.impact && wr.impact.length) ? legs(wr.impact) : null;
    var reflist = refs.length ? h("div", { class: "wr-refs" }, [
      h("h3", { class: "wr-sub", text: "Belege aus den Morgenausgaben der Woche" }),
      h("ol", { class: "wr-ref-list" }, refs.map(function (r) {
        var known = editionKnown(r.edition);
        var kind = r.event ? "Wochenkalender" : "Meldung";
        var title = r.label || (r.item || r.event || "");
        return h("li", { class: "wr-ref", id: "wr-ref-" + r.id }, [
          h("span", { class: "wr-ref-n", text: String(refNo[r.id]) }),
          h("div", { class: "wr-ref-m" }, [
            h("div", { class: "wr-ref-e", text: editionDayShort(r.edition) + " · " + kind }),
            known
              ? h("a", { class: "wr-ref-t", href: refHref(r), onclick: function (ev) { openReference(r, ev); }, text: title })
              : h("span", { class: "wr-ref-t wr-ref-gone", text: title }),
            h("div", { class: "wr-ref-links" }, [
              known ? h("a", { href: refHref(r), onclick: function (ev) { openReference(r, ev); }, text: "In der Ausgabe öffnen →" }) : h("span", { class: "muted", text: "Ausgabe nicht mehr in der App" }),
              h("a", { href: safeUrl(r.url), target: "_blank", rel: "noopener noreferrer", text: "Originalquelle ↗" })
            ])
          ])
        ]);
      }))
    ]) : null;
    return h("div", { class: "section review", "data-sec": "rueckblick" }, [
      h("h2", { id: REVIEW_ID, text: "Wochenrückblick" }),
      h("article", { class: "wr-card" }, [
        h("div", { class: "wr-kicker", text: "Die Woche im Rückblick" + (per.label ? " · " + per.label : "") }),
        h("h3", { class: "wr-title", text: wr.title || "Wochenrückblick" }),
        wr.lead ? h("p", { class: "wr-lead" }, richText(wr.lead, refMap, refNo)) : null,
        body,
        impact ? h("div", { class: "wr-impact" }, [impact]) : null,
        trends,
        trends ? priorLine : null,
        reflist,
        wr.footnote ? h("p", { class: "wr-foot", text: wr.footnote }) : null
      ])
    ]);
  }

  function setupSpy(groups, chipEls) {
    if (spy) removeEventListener("scroll", spy);
    var heads = groups.map(function (g) { return document.getElementById(g.sec.id); });
    var chipsBox = document.getElementById("chips");
    var current = -2, ticking = false;
    function update() {
      ticking = false;
      var line = (document.getElementById("secnav").offsetHeight || 56) + 80, active = -1;
      heads.forEach(function (el, i) { if (el && el.getBoundingClientRect().top <= line) active = i; });
      if (active === current) return;
      current = active;
      chipEls.forEach(function (c, i) { c.setAttribute("aria-current", String(i - 1 === active)); });
      var el = chipEls[active + 1];
      if (el && chipsBox) chipsBox.scrollTo({ left: el.offsetLeft - 16, behavior: "smooth" });
    }
    spy = function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    addEventListener("scroll", spy, { passive: true });
    update();
  }

  function render() {
    var ed = state.edition;
    var groups = SECTIONS.map(function (s) {
      return { sec: s, items: ed.items.filter(function (i) { return i.section === s.key; }) };
    }).filter(function (g) { return g.items.length; });
    var secOf = function (key) { return SECTIONS.filter(function (s) { return s.key === key; })[0]; };
    var byId = {}; ed.items.forEach(function (i) { byId[i.id] = i; });
    var leadItem = byId[ed.lead.id];
    var leadSec = leadItem && secOf(leadItem.section);
    var mh = ed.masthead || {};
    var issueParts = String(mh.line || "").split(" · ");
    var dd = ed.deep_dive || null;

    /* --- cover: full-bleed hero, masthead overlaid (Sa/So: the Deep Dive is the cover story) --- */
    var hero = h("div", { class: "hero" + (dd ? " hero-dd" : ""), "data-sec": dd ? "deepdive" : (leadItem ? leadItem.section : null) }, []);
    var coverImg = dd ? dd.image : (leadItem && leadItem.image);
    if (coverImg) {
      hero.appendChild(h("img", { class: "hero-img" + (coverImg.treatment === "backdrop" ? " hero-backdrop" : ""), src: coverImg.src, alt: coverImg.alt, decoding: "async", fetchpriority: "high" }));
    } else {
      /* Last-resort typographic cover only: publish.py requires a hero image. */
      hero.appendChild(h("div", { class: "hero-ph" }));
      if (dd) hero.appendChild(h("div", { class: "hero-handle hero-dd-mark" }, [h("span", { text: "Deep Dive" }), h("small", { text: ddMeta(dd) })]));
      else if (leadItem) hero.appendChild(h("div", { class: "hero-handle" }, ["@" + leadItem.handle, h("small", { text: (leadSec ? leadSec.label : "") + " · Post auf X" })]));
    }
    hero.appendChild(h("div", { class: "hero-shade" }));
    var story = null;
    if (dd) {
      var pd = ed.date.split("-").map(Number), wd = WD_LONG[new Date(Date.UTC(pd[0], pd[1] - 1, pd[2], 12)).getUTCDay()];
      story = h("button", { type: "button", class: "hero-story hero-story-dd", onclick: function () { scrollToId(DD_ID); } }, [
        h("span", { class: "kick", text: wd + "s-Deep-Dive" }),
        h("h2", { text: dd.headline }),
        dd.teaser ? h("p", { text: dd.teaser }) : null,
        h("span", { class: "dd-cover-meta", text: [DD_TYPE[dd.source_type], ddMeta(dd), ddLength(dd)].filter(Boolean).join(" · ") }),
        h("span", { class: "more", text: "Zum Deep Dive ↓" })
      ]);
    } else if (leadItem) {
      story = h("button", { type: "button", class: "hero-story", onclick: function () { scrollToId(leadItem.id); } }, [
        h("span", { class: "kick", text: "Titelgeschichte · " + (leadSec ? leadSec.label : "") }),
        h("h2", { text: ed.lead.cover_headline || leadItem.headline }),
        ed.lead.teaser ? h("p", { text: ed.lead.teaser }) : null,
        h("span", { class: "more", text: "Zur Geschichte ↓" })
      ]);
    }
    hero.appendChild(h("div", { class: "hero-in" }, [
      h("div", { class: "mast" }, [
        h("div", { class: "rule" }),
        h("h1", { text: mh.title || "Markt-Digest" }),
        h("div", { class: "rule2" }),
        h("div", { class: "issue" }, issueParts.map(function (t) { return h("span", { text: t }); }))
      ]),
      story
    ]));

    var cover = h("section", { class: "cover", id: "titelblatt", "aria-label": "Titelseite" }, [h("div", { class: "bk-strip-slot", id: "breaking-strip" }), hero]);
    if (ed.notice) {
      cover.appendChild(h("div", { class: "notice" }, [h("div", {}, [h("div", { class: "t", text: ed.notice.title }), h("div", { text: ed.notice.text })])]));
    }
    cover.appendChild(h("div", { class: "breaking-slot", id: "breaking-slot" }));
    var wr = ed.week_review || null;
    var wa = wr ? null : (ed.week_ahead || null); /* Sunday: the Wochenrückblick replaces the Wochenvorschau */
    var lines = (ed.cover_lines || []).filter(function (l) { return byId[l.item]; });
    if (lines.length) {
      cover.appendChild(h("div", { class: "lines" }, [
        h("div", { class: "lines-head", text: "In diesem Heft" }),
        h("ol", {}, lines.map(function (l) {
          var it = byId[l.item], sec = secOf(it.section);
          return h("li", { "data-sec": it.section }, [h("button", { type: "button", class: "line", onclick: function () { scrollToId(it.id); } }, [
            h("span", { class: "k", text: sec ? sec.short : "" }),
            h("span", { class: "tx", text: l.text })
          ])]);
        }))
      ]));
    }

    /* --- sticky section banner (swipeable) --- */
    var chipEls = [chip("Titelseite", 0, null, function () { scrollTo({ top: 0, behavior: "smooth" }); })];
    if (dd) chipEls.push(chip("Deep Dive", 0, "deepdive", function () { scrollToId(DD_ID); }));
    groups.forEach(function (g) {
      chipEls.push(chip(g.sec.label.replace(" und ", " & "), g.items.length, g.sec.key, function () { scrollToId(g.sec.id); }));
    });
    var weekCount = wa ? wa.days.reduce(function (n, d) { return n + d.events.length; }, 0) : 0;
    if (wa) chipEls.push(chip("Wochenvorschau", weekCount, "woche", function () { scrollToId(WEEK_ID); }));
    if (wr) chipEls.push(chip("Wochenrückblick", 0, "rueckblick", function () { scrollToId(REVIEW_ID); }));
    var chipsBox = h("div", { class: "chips", id: "chips", role: "tablist" }, chipEls);
    var themeBtn = h("button", { type: "button", class: "theme-btn", "aria-label": "Hell/Dunkel wechseln", title: "Hell/Dunkel wechseln", text: "◐",
      onclick: function () { setTheme(document.documentElement.getAttribute("data-theme") === "dunkel" ? "hell" : "dunkel", true); } });
    var secnav = h("nav", { class: "secnav", id: "secnav", "aria-label": "Rubriken" }, [h("div", { class: "secnav-in" }, [chipsBox, themeBtn])]);

    /* --- sections with cards --- */
    var body = h("div", { class: "wrap" }, []);
    if (dd) body.appendChild(ddSection(dd));
    groups.forEach(function (g) {
      body.appendChild(h("div", { class: "section", "data-sec": g.sec.key }, [
        h("h2", { id: g.sec.id, text: g.sec.label }),
        h("div", { class: "grid" }, g.items.map(function (i) { return card(i, g.sec); }))
      ]));
    });
    if (wa) body.appendChild(weekSection(wa));
    if (wr) body.appendChild(reviewSection(wr));
    body.appendChild(h("button", { type: "button", class: "up-btn", text: "Nach oben", onclick: function () { scrollTo({ top: 0, behavior: "smooth" }); } }));
    body.appendChild(h("div", { class: "foot", text: "Einschätzungen sind eigene Einordnungen der Meldungen, keine Anlageberatung. Quellen: öffentliche Posts auf X" + (dd ? " sowie die Deep-Dive-Quelle." : ".") }));

    $main.textContent = "";
    $main.appendChild(cover);
    $main.appendChild(secnav);
    $main.appendChild(body);
    measure();
    setupSpy((dd ? [{ sec: { id: DD_ID } }] : []).concat(groups, wa ? [{ sec: { id: WEEK_ID } }] : [], wr ? [{ sec: { id: REVIEW_ID } }] : []), chipEls);
    document.title = ("Markt-Digest · " + dayLabel(ed.date) + " " + slotLabel({ label: ed.label, slot: ed.slot })).trim();
    renderBreaking();
    afterView();
  }

  /* ---------- Breaking News (breaking.json): band directly under the cover, before "In diesem Heft" ---------- */
  var TEST_MODE = /[?&]test=1\b/.test(location.search);
  function breakingActive() {
    var now = Date.now();
    return (state.breaking || []).filter(function (i) {
      return Date.parse(i.expires) > now && Date.parse(i.published) <= now + 60000 && (!i.test || TEST_MODE);
    }).sort(function (a, b) { return Date.parse(b.published) - Date.parse(a.published); }).slice(0, 3);
  }
  function bkTime(iso) {
    try {
      return new Date(iso).toLocaleString("de-CH", { timeZone: "Europe/Zurich", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " Uhr (Zürich)";
    } catch (e) { return iso; }
  }
  function breakingCard(it) {
    var img = it.image && it.image.src ? h("div", { class: "bk-fig" }, [h("img", { src: it.image.src, alt: it.image.alt || "", loading: "eager", decoding: "async", style: "aspect-ratio:" + (it.image.ratio || "16/9") }), it.image.caption ? h("div", { class: "cap", text: it.image.caption }) : null]) : null;
    return h("article", { class: "bk" + (img ? " has-img" : ""), "aria-label": "Breaking News" }, [
      h("div", { class: "bk-main" }, [
        h("div", { class: "bk-head" }, [
          h("span", { class: "bk-pill" }, [h("span", { class: "bk-dot", "aria-hidden": "true" }), "Breaking News"]),
          it.test ? h("span", { class: "bk-test", text: "Test" }) : null,
          h("time", { class: "bk-time", datetime: it.published, text: bkTime(it.published) })
        ]),
        h("h2", { class: "bk-h", text: it.headline }),
        h("p", { class: "bk-what", text: it.what }),
        h("p", { class: "bk-why" }, [h("b", { text: "Warum wichtig: " }), it.why]),
        it.source && it.source.url ? h("a", { class: "bk-src", href: safeUrl(it.source.url), target: "_blank", rel: "noopener noreferrer" }, ["Quelle: " + (it.source.site || it.source.title) + " ↗"]) : null
      ]),
      img
    ]);
  }
  function renderBreaking() {
    var slot = document.getElementById("breaking-slot");
    if (!slot) return;
    var newest = state.index && state.index.editions[0] && state.index.editions[0].id;
    var items = state.current === newest ? breakingActive() : [];
    var sig = items.map(function (i) { return i.id; }).join("|");
    if (slot.getAttribute("data-sig") === sig) return;
    /* Keep the same content under the finger when the band or strip is inserted or removed. */
    var anchor = document.getElementById("secnav") || slot.nextElementSibling;
    var before = (window.scrollY > 40 && anchor) ? anchor.getBoundingClientRect().top : null;
    slot.setAttribute("data-sig", sig);
    slot.textContent = "";
    items.forEach(function (i) { slot.appendChild(breakingCard(i)); });
    /* thin red strip above the cover: Breaking is visible at the very top, tapping jumps to the band */
    var strip = document.getElementById("breaking-strip");
    if (strip) {
      strip.textContent = "";
      if (items.length) strip.appendChild(h("button", { type: "button", class: "bk-strip", onclick: function () { scrollToId("breaking-slot"); } }, [
        h("span", { class: "bk-dot", "aria-hidden": "true" }), h("b", { text: "Breaking News" }), h("span", { class: "bk-strip-t", text: items[0].headline }), h("span", { class: "bk-strip-go", text: "↓" })
      ]));
    }
    measure();
    if (before != null && anchor) {
      var delta = anchor.getBoundingClientRect().top - before;
      if (Math.abs(delta) >= 1) scrollTo(0, (window.scrollY || 0) + delta);
    }
  }
  function loadBreaking() {
    return fetchJson("breaking.json").then(function (b) { state.breaking = (b && b.items) || []; }).catch(function () { /* offline or absent: keep what we have */ });
  }

  /* ---------- "something new" badge on the app icon (Badging API) ----------
     Unread = the newest edition or an active breaking item the reader has not seen yet. Seen state lives in localStorage
     (page) and in Cache Storage "md-meta" (service worker, for periodic background sync). Without Web Push the badge can only be
     set while the page or the service worker runs; see docs/10-breaking-und-badge.md. */
  var SEEN_KEY = "md-seen";
  function readSeen() { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || null; } catch (e) { return null; } }
  function newestId() { return state.index && state.index.editions[0] && state.index.editions[0].id; }
  function unseenBreaking() {
    var seen = readSeen();
    if (!seen) return [];
    return breakingActive().filter(function (i) { return !i.test && (seen.breaking || []).indexOf(i.id) < 0; });
  }
  function unreadNow() {
    var seen = readSeen();
    if (!seen) return false; /* first run: nothing is "new" yet */
    var n = newestId();
    if (n && seen.edition !== n) return true;
    return unseenBreaking().length > 0;
  }
  /* Where to land on open or a longer resume: unseen breaking (on the newest
     edition, at the band) wins over an unseen new edition (cover / top). */
  function unreadLanding() {
    if (!readSeen() || !newestId()) return null;
    if (unseenBreaking().length) return { edition: newestId(), scroll: "breaking" };
    var seen = readSeen();
    if (seen.edition !== newestId()) return { edition: newestId(), scroll: "top" };
    return null;
  }
  function writeSeen(seen) {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch (e) {}
    if (window.caches) caches.open("md-meta").then(function (c) { return c.put("seen.json", new Response(JSON.stringify(seen), { headers: { "content-type": "application/json" } })); }).catch(function () {});
  }
  function saveSeen() {
    var seen = { edition: newestId() || null, breaking: breakingActive().filter(function (i) { return !i.test; }).map(function (i) { return i.id; }), at: new Date().toISOString() };
    writeSeen(seen);
  }
  function breakingIdsInView() {
    if (state.current !== newestId()) return [];
    var slot = document.getElementById("breaking-slot");
    if (!slot || !slot.querySelector(".bk")) return [];
    var r = slot.getBoundingClientRect(), vh = window.innerHeight || 800;
    if (r.bottom < 60 || r.top > vh - 40) return [];
    return breakingActive().filter(function (i) { return !i.test; }).map(function (i) { return i.id; });
  }
  function markBreakingSeen() {
    var prev = readSeen() || { edition: null, breaking: [] };
    var ids = (prev.breaking || []).slice();
    breakingActive().forEach(function (i) {
      if (!i.test && ids.indexOf(i.id) < 0) ids.push(i.id);
    });
    var n = newestId();
    writeSeen({ edition: (n && state.current === n) ? n : prev.edition, breaking: ids, at: new Date().toISOString() });
    setBadge(false);
  }
  function setBadge(on) {
    try {
      if (on && navigator.setAppBadge) navigator.setAppBadge(1).catch(function () {});
      else if (!on && navigator.clearAppBadge) navigator.clearAppBadge().catch(function () {});
    } catch (e) {}
  }
  /* Mark as seen only what the reader has actually looked at. A new breaking
     item arriving mid-read must stay unseen so the badge and the next open can
     still point to it. First run marks the current state and is never "unread". */
  function afterView() {
    if (document.visibilityState !== "visible") return;
    if (!readSeen()) { saveSeen(); setBadge(false); return; }
    var prev = readSeen();
    var seen = { edition: prev.edition || null, breaking: (prev.breaking || []).slice(), at: new Date().toISOString() };
    if (state.current === newestId() && state.edition) seen.edition = newestId();
    breakingIdsInView().forEach(function (id) { if (seen.breaking.indexOf(id) < 0) seen.breaking.push(id); });
    writeSeen(seen);
    setBadge(false);
  }

  /* Enable the badge: iOS shows badges only after notification permission; Android shows a dot only for notifications. */
  var $badgeBtn = document.getElementById("badge-btn");
  function standalone() { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true; }
  function offerBadge() {
    if (!$badgeBtn || !("Notification" in window) || !standalone() || Notification.permission !== "default") return;
    $badgeBtn.hidden = false;
    $badgeBtn.onclick = function () {
      Notification.requestPermission().then(function (p) {
        $badgeBtn.hidden = true;
        if (p === "granted") registerPeriodicCheck();
      }).catch(function () {});
    };
  }
  function registerPeriodicCheck() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.ready.then(function (reg) {
      if (!reg.periodicSync) return;
      return reg.periodicSync.register("md-check", { minInterval: 6 * 3600 * 1000 });
    }).catch(function () {});
  }

  /* Warm the cache with every image of the open edition so it can be read offline. */
  function prefetchImages(ed) {
    var urls = [];
    ed.items.forEach(function (i) {
      if (i.image) urls.push(i.image.src);
      i.extra_images.forEach(function (im) { urls.push(im.src); });
    });
    if (ed.deep_dive) {
      if (ed.deep_dive.image) urls.push(ed.deep_dive.image.src);
      var od = ed.deep_dive.original || {};
      (od.blocks || []).forEach(function (b) { if (b.t === "img") urls.push(b.src); });
      (od.pages || []).forEach(function (p) { urls.push(p.src); });
    }
    var run = function () { urls.forEach(function (u) { fetch(u).catch(function () {}); }); };
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 4000 }); else setTimeout(run, 1500);
  }

  /* ---------- scroll position (survives a mid-read refresh or iOS PWA resume) ---------- */
  var SCROLL_KEY = "md-scroll";
  var scrollTimer = null;
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  function saveScroll() {
    if (!state.current) return;
    var rec = { e: state.current, y: window.scrollY || 0 };
    if (readerEl) {
      var box = readerEl.querySelector(".rd-scroll");
      rec.rd = box ? box.scrollTop : 0;
    }
    try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify(rec)); } catch (e) {}
  }
  function saveScrollSoon() {
    if (scrollTimer) return;
    scrollTimer = setTimeout(function () { scrollTimer = null; saveScroll(); if (document.visibilityState === "visible") afterView(); }, 400);
  }
  function readScroll() {
    try { return JSON.parse(sessionStorage.getItem(SCROLL_KEY) || "null"); } catch (e) { return null; }
  }
  function midRead() {
    if ((window.scrollY || 0) > 40) return true;
    var rec = readScroll();
    return !!(rec && rec.y > 40);
  }
  function restoreScroll(id) {
    var rec = readScroll();
    if (!rec || rec.e !== id || typeof rec.y !== "number" || rec.y < 1) return false;
    var y = rec.y;
    var apply = function () { if (Math.abs((window.scrollY || 0) - y) > 1) scrollTo(0, y); };
    apply();
    requestAnimationFrame(function () { apply(); requestAnimationFrame(apply); });
    setTimeout(apply, 120);
    setTimeout(apply, 400);
    return true;
  }
  addEventListener("scroll", saveScrollSoon, { passive: true });
  addEventListener("pagehide", saveScroll);
  function scrollToBreaking() {
    var el = document.getElementById("breaking-slot");
    if (!el) { scrollTo(0, 0); return; }
    var pad = 0;
    try { pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0; } catch (e) {}
    var apply = function () {
      var slot = document.getElementById("breaking-slot");
      if (!slot) return;
      var y = Math.max(0, (window.scrollY || 0) + slot.getBoundingClientRect().top - pad);
      scrollTo(0, y);
    };
    apply();
    requestAnimationFrame(function () { apply(); requestAnimationFrame(apply); });
    setTimeout(apply, 120);
    setTimeout(apply, 400);
  }

  /* ---------- navigation ---------- */
  function show(id, push, land) {
    closeReader();
    state.current = id; state.open = {};
    renderTabs();
    $main.setAttribute("aria-busy", "true");
    if (push) land = land || "top";
    land = land || "restore";
    return fetchJson("editions/" + id + ".json").then(function (ed) {
      if (state.current !== id) return;
      state.edition = ed; render();
      var to = typeof land === "string" && land.indexOf("target:") === 0 ? land.slice(7) : null;
      if (land === "breaking") { scrollToBreaking(); markBreakingSeen(); saveScroll(); }
      else if (to) { scrollToTarget(to); saveScroll(); }
      else if (land === "top") { scrollTo(0, 0); saveScroll(); }
      else if (!restoreScroll(id)) scrollTo(0, 0);
      prefetchImages(ed);
      if (push) history.pushState({ e: id, to: to }, "", "?e=" + encodeURIComponent(id) + (to ? "&to=" + encodeURIComponent(to) : ""));
    }).catch(function () {
      $main.textContent = "";
      $main.appendChild(h("div", { class: "err" }, [h("div", {}, [
        h("div", { class: "t", text: "Ausgabe konnte nicht geladen werden" }),
        h("div", { text: "Keine Verbindung oder die Ausgabe ist nicht mehr verfügbar. " }),
        h("button", { type: "button", class: "retry", text: "Nochmals versuchen", onclick: function () { show(id, false); } })
      ])]));
    }).then(function () { $main.removeAttribute("aria-busy"); });
  }
  addEventListener("popstate", function () {
    if (readerEl) { closeReader(); return; }
    var q = new URLSearchParams(location.search);
    var id = q.get("e"), to = q.get("to");
    var eds = state.index ? state.index.editions : [];
    show(eds.some(function (e) { return e.id === id; }) ? id : (eds[0] && eds[0].id), false, to ? "target:" + to : undefined);
  });

  function cleanCaches(index) {
    if (!window.caches) return;
    var keep = {};
    index.editions.forEach(function (e) { keep[e.id] = true; });
    caches.open("md-data-v1").then(function (c) {
      return c.keys().then(function (reqs) {
        reqs.forEach(function (r) {
          var m = new URL(r.url).pathname.match(/\/(?:editions\/|assets\/)([0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z]+)/);
          if (m && !keep[m[1]]) c.delete(r);
        });
      });
    }).catch(function () {});
  }

  function goToUnread(landing) {
    if (!landing || !landing.edition) return Promise.resolve(false);
    $newbar.hidden = true;
    var already = state.current === landing.edition && state.edition;
    var next = already ? Promise.resolve() : show(landing.edition, false, landing.scroll).then(function () {
      history.replaceState({ e: landing.edition }, "", "?e=" + encodeURIComponent(landing.edition));
    });
    return next.then(function () {
      if (already) {
        renderBreaking();
        if (landing.scroll === "breaking") scrollToBreaking();
        else scrollTo(0, 0);
        saveScroll();
      }
      if (landing.scroll === "breaking") markBreakingSeen();
      else afterView();
      return true;
    });
  }
  var RESUME_JUMP_MS = 30000;
  function loadIndex(opts) {
    opts = opts || {};
    return Promise.all([fetchJson("index.json"), loadBreaking()]).then(function (r) { return r[0]; }).then(function (idx) {
      var firstLoad = !state.index;
      var reason = opts.reason || (firstLoad ? "start" : "poll");
      var hiddenFor = opts.hiddenFor || 0;
      var prevNewest = state.index && state.index.editions[0] && state.index.editions[0].id;
      state.index = idx;
      cleanCaches(idx);
      var newest = idx.editions[0] && idx.editions[0].id;
      var landing = unreadLanding();
      if (firstLoad) {
        var want = new URLSearchParams(location.search).get("e");
        var wantTo = new URLSearchParams(location.search).get("to");
        var isPreview = /^\d{4}-\d{2}-\d{2}-vorschau$/.test(want || "");
        var start, land = "restore";
        if (wantTo && want && (idx.editions.some(function (e) { return e.id === want; }) || isPreview)) { start = want; land = "target:" + wantTo; }
        else if (landing && !isPreview) { start = landing.edition; land = landing.scroll; }
        else start = idx.editions.some(function (e) { return e.id === want; }) || isPreview ? want : newest;
        if (!start) { $main.textContent = "Noch keine Ausgabe vorhanden."; return; }
        return show(start, false, land).then(function () { history.replaceState({ e: start }, "", "?e=" + encodeURIComponent(start) + (land && land.indexOf("target:") === 0 ? "&to=" + encodeURIComponent(land.slice(7)) : "")); });
      }
      renderTabs();
      renderBreaking();
      /* Jump to unseen breaking or a new edition only on a longer resume, never during an in-view poll. */
      if (reason === "resume" && hiddenFor >= RESUME_JUMP_MS && document.visibilityState === "visible" && landing) {
        return goToUnread(landing);
      }
      if (document.visibilityState !== "visible") setBadge(unreadNow()); else afterView();
      if (newest && prevNewest && newest !== prevNewest && state.current !== newest) {
        $newbar.hidden = false;
        document.getElementById("newbar-btn").onclick = function () { $newbar.hidden = true; show(newest, true); };
      }
    });
  }

  var hiddenAt = 0, resumeLock = 0;
  function handleResume(hiddenFor) {
    if (Date.now() - resumeLock < 400) return Promise.resolve();
    resumeLock = Date.now();
    if (state.index) return loadIndex({ reason: "resume", hiddenFor: hiddenFor || 0 }).catch(function () {});
    afterView();
    return Promise.resolve();
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      saveScroll();
      setBadge(unreadNow());
    } else {
      var hiddenFor = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = 0;
      handleResume(hiddenFor);
    }
  });
  addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    var hiddenFor = hiddenAt ? Date.now() - hiddenAt : RESUME_JUMP_MS;
    hiddenAt = 0;
    handleResume(hiddenFor);
  });
  /* Breaking should show up without a manual reload: refresh every 3 minutes while the app is open.
     The refresh must never rebuild the edition, reset scroll, or jump to new content. */
  setInterval(function () {
    if (document.visibilityState === "visible" && state.index) loadIndex({ reason: "poll" }).catch(function () {});
  }, 3 * 60 * 1000);
  window.__mdRefresh = function () { return state.index ? loadIndex({ reason: "poll" }) : Promise.resolve(); };
  window.__mdResume = function (hiddenFor) { return loadIndex({ reason: "resume", hiddenFor: hiddenFor || 0 }); };
  window.__mdCurrent = function () { return state.current; };

  offerBadge();
  if ("Notification" in window && Notification.permission === "granted") registerPeriodicCheck();

  /* ---------- install button + service worker ---------- */
  var deferred = null, $install = document.getElementById("install");
  addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); deferred = e; $install.hidden = false;
  });
  $install.addEventListener("click", function () {
    if (!deferred) return;
    deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; $install.hidden = true; });
  });
  addEventListener("appinstalled", function () { $install.hidden = true; });
  /* Service Worker: a new version must not reload the page mid-read.
     First install activates immediately. An update waits: on a cold start at
     the top it applies once, otherwise a small «Neue Version» hint lets the
     reader tap when ready. */
  function offerShellUpdate(reg) {
    var bar = document.getElementById("swbar");
    if (!bar) return;
    bar.hidden = false;
    var btn = document.getElementById("swbar-btn");
    if (!btn) return;
    btn.onclick = function () { applyWaitingWorker(reg, true); };
  }
  function applyWaitingWorker(reg, fromTap) {
    var w = reg && reg.waiting;
    if (!w) { if (fromTap) location.reload(); return; }
    var once = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (once) return; once = true; location.reload();
    });
    w.postMessage("md-skip-waiting");
    setTimeout(function () { if (!once && fromTap) location.reload(); }, 1500);
  }
  function watchServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("sw.js").then(function (reg) {
      var consider = function () {
        if (!reg.waiting || !navigator.serviceWorker.controller) return;
        if (midRead()) offerShellUpdate(reg);
        else applyWaitingWorker(reg, false);
      };
      consider();
      reg.addEventListener("updatefound", function () {
        var inst = reg.installing;
        if (!inst) return;
        inst.addEventListener("statechange", function () { if (inst.state === "installed") consider(); });
      });
    }).catch(function () {});
  }
  if ("serviceWorker" in navigator) {
    addEventListener("load", watchServiceWorker);
  }

  loadIndex().catch(function () {
    $main.textContent = "";
    $main.appendChild(h("div", { class: "err" }, [h("div", {}, [
      h("div", { class: "t", text: "Keine Verbindung" }),
      h("div", { text: "Der Markt-Digest konnte nicht geladen werden. " }),
      h("button", { type: "button", class: "retry", text: "Nochmals versuchen", onclick: function () { location.reload(); } })
    ])]));
  });
})();
