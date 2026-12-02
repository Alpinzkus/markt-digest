/* Markt-Digest app: vanilla JS, no build step. Data: index.json + editions/<id>.json */
(function () {
  "use strict";

  var SECTIONS = [
    { key: "makro", label: "Makro und Notenbanken", short: "Makro", id: "makro-notenbanken" },
    { key: "geopolitik", label: "Geopolitik", short: "Geopolitik", id: "geopolitik" },
    { key: "aktien", label: "Aktien und Earnings", short: "Aktien", id: "aktien-earnings" },
    { key: "tech", label: "Tech und KI", short: "Tech", id: "tech-ki" },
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
  var state = { index: null, current: null, edition: null, open: {} };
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
  function renderTabs() {
    $tabs.textContent = "";
    state.index.editions.forEach(function (e) {
      var active = e.id === state.current;
      $tabs.appendChild(h("button", {
        type: "button", "data-id": e.id, "aria-current": active ? "true" : null,
        title: e.lead, text: tabText(e),
        onclick: function () { show(e.id, true); }
      }));
    });
    var act = $tabs.querySelector('[aria-current="true"]');
    if (act && act.scrollIntoView) act.scrollIntoView({ block: "nearest", inline: "center" });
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

    var cover = h("section", { class: "cover", id: "titelblatt", "aria-label": "Titelseite" }, [hero]);
    if (ed.notice) {
      cover.appendChild(h("div", { class: "notice" }, [h("div", {}, [h("div", { class: "t", text: ed.notice.title }), h("div", { text: ed.notice.text })])]));
    }
    var wa = ed.week_ahead || null;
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
    body.appendChild(h("button", { type: "button", class: "up-btn", text: "Nach oben", onclick: function () { scrollTo({ top: 0, behavior: "smooth" }); } }));
    body.appendChild(h("div", { class: "foot", text: "Einschätzungen sind eigene Einordnungen der Meldungen, keine Anlageberatung. Quellen: öffentliche Posts auf X" + (dd ? " sowie die Deep-Dive-Quelle." : ".") }));

    $main.textContent = "";
    $main.appendChild(cover);
    $main.appendChild(secnav);
    $main.appendChild(body);
    measure();
    setupSpy((dd ? [{ sec: { id: DD_ID } }] : []).concat(groups, wa ? [{ sec: { id: WEEK_ID } }] : []), chipEls);
    document.title = ("Markt-Digest · " + dayLabel(ed.date) + " " + slotLabel({ label: ed.label, slot: ed.slot })).trim();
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

  /* ---------- navigation ---------- */
  function show(id, push) {
    closeReader();
    state.current = id; state.open = {};
    renderTabs();
    $main.setAttribute("aria-busy", "true");
    return fetchJson("editions/" + id + ".json").then(function (ed) {
      if (state.current !== id) return;
      state.edition = ed; render(); scrollTo(0, 0); prefetchImages(ed);
      if (push) history.pushState({ e: id }, "", "?e=" + encodeURIComponent(id));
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
    var id = new URLSearchParams(location.search).get("e");
    var eds = state.index ? state.index.editions : [];
    show(eds.some(function (e) { return e.id === id; }) ? id : (eds[0] && eds[0].id), false);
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

  function loadIndex() {
    return fetchJson("index.json").then(function (idx) {
      var firstLoad = !state.index;
      var prevNewest = state.index && state.index.editions[0] && state.index.editions[0].id;
      state.index = idx;
      cleanCaches(idx);
      var newest = idx.editions[0] && idx.editions[0].id;
      if (firstLoad) {
        var want = new URLSearchParams(location.search).get("e");
        var start = idx.editions.some(function (e) { return e.id === want; }) || /^\d{4}-\d{2}-\d{2}-vorschau$/.test(want || "") ? want : newest;
        if (!start) { $main.textContent = "Noch keine Ausgabe vorhanden."; return; }
        return show(start, false).then(function () { history.replaceState({ e: start }, "", "?e=" + encodeURIComponent(start)); });
      }
      renderTabs();
      if (newest && prevNewest && newest !== prevNewest && state.current !== newest) {
        $newbar.hidden = false;
        document.getElementById("newbar-btn").onclick = function () { $newbar.hidden = true; show(newest, true); };
      }
    });
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && state.index) loadIndex().catch(function () {});
  });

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
  if ("serviceWorker" in navigator) {
    addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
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
