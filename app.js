/* Markt-Digest app: vanilla JS, no build step. Data: index.json + editions/<id>.json */
(function () {
  "use strict";

  var SECTIONS = [
    { key: "makro", label: "Makro und Notenbanken", short: "Makro", id: "makro-notenbanken" },
    { key: "geopolitik", label: "Geopolitik", short: "Geopolitik", id: "geopolitik" },
    { key: "aktien", label: "Aktien und Earnings", short: "Aktien", id: "aktien-earnings" },
    { key: "tech", label: "Tech und KI", short: "Tech", id: "tech-ki" },
    { key: "krypto", label: "Krypto und DeFi", short: "Krypto", id: "krypto-defi" }
  ];
  var HORIZON = { kurzfristig: "Tage–Wochen", mittelfristig: "Monate", langfristig: "Jahre" };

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
  function slotLabel(e) {
    if (e.label === "Morgenausgabe") return "Morgen";
    if (e.label === "Abendausgabe") return "Abend";
    return (e.label || "").replace(/ausgabe$/i, "") || e.slot;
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
        title: e.lead, text: dayLabel(e.date) + " · " + slotLabel(e),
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

    /* --- cover: full-bleed hero, masthead overlaid --- */
    var hero = h("div", { class: "hero", "data-sec": leadItem ? leadItem.section : null }, []);
    if (leadItem && leadItem.image) {
      hero.appendChild(h("img", { class: "hero-img", src: leadItem.image.src, alt: leadItem.image.alt, decoding: "async", fetchpriority: "high" }));
    } else {
      hero.appendChild(h("div", { class: "hero-ph" }));
      if (leadItem) hero.appendChild(h("div", { class: "hero-handle" }, ["@" + leadItem.handle, h("small", { text: (leadSec ? leadSec.label : "") + " · Post auf X" })]));
    }
    hero.appendChild(h("div", { class: "hero-shade" }));
    hero.appendChild(h("div", { class: "hero-in" }, [
      h("div", { class: "mast" }, [
        h("div", { class: "rule" }),
        h("h1", { text: mh.title || "Markt-Digest" }),
        h("div", { class: "rule2" }),
        h("div", { class: "issue" }, issueParts.map(function (t) { return h("span", { text: t }); }))
      ]),
      leadItem ? h("button", { type: "button", class: "hero-story", onclick: function () { scrollToId(leadItem.id); } }, [
        h("span", { class: "kick", text: "Titelgeschichte · " + (leadSec ? leadSec.label : "") }),
        h("h2", { text: ed.lead.cover_headline || leadItem.headline }),
        ed.lead.teaser ? h("p", { text: ed.lead.teaser }) : null,
        h("span", { class: "more", text: "Zur Geschichte ↓" })
      ]) : null
    ]));

    var cover = h("section", { class: "cover", id: "titelblatt", "aria-label": "Titelseite" }, [hero]);
    if (ed.notice) {
      cover.appendChild(h("div", { class: "notice" }, [h("div", {}, [h("div", { class: "t", text: ed.notice.title }), h("div", { text: ed.notice.text })])]));
    }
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
    groups.forEach(function (g) {
      chipEls.push(chip(g.sec.label.replace(" und ", " & "), g.items.length, g.sec.key, function () { scrollToId(g.sec.id); }));
    });
    var chipsBox = h("div", { class: "chips", id: "chips", role: "tablist" }, chipEls);
    var themeBtn = h("button", { type: "button", class: "theme-btn", "aria-label": "Hell/Dunkel wechseln", title: "Hell/Dunkel wechseln", text: "◐",
      onclick: function () { setTheme(document.documentElement.getAttribute("data-theme") === "dunkel" ? "hell" : "dunkel", true); } });
    var secnav = h("nav", { class: "secnav", id: "secnav", "aria-label": "Rubriken" }, [h("div", { class: "secnav-in" }, [chipsBox, themeBtn])]);

    /* --- sections with cards --- */
    var body = h("div", { class: "wrap" }, []);
    groups.forEach(function (g) {
      body.appendChild(h("div", { class: "section", "data-sec": g.sec.key }, [
        h("h2", { id: g.sec.id, text: g.sec.label }),
        h("div", { class: "grid" }, g.items.map(function (i) { return card(i, g.sec); }))
      ]));
    });
    body.appendChild(h("button", { type: "button", class: "up-btn", text: "Nach oben", onclick: function () { scrollTo({ top: 0, behavior: "smooth" }); } }));
    body.appendChild(h("div", { class: "foot", text: "Einschätzungen sind eigene Einordnungen der Meldungen, keine Anlageberatung. Quellen: öffentliche Posts auf X." }));

    $main.textContent = "";
    $main.appendChild(cover);
    $main.appendChild(secnav);
    $main.appendChild(body);
    measure();
    setupSpy(groups, chipEls);
    document.title = "Markt-Digest · " + dayLabel(ed.date) + " " + slotLabel({ label: ed.label, slot: ed.slot });
  }

  /* Warm the cache with every image of the open edition so it can be read offline. */
  function prefetchImages(ed) {
    var urls = [];
    ed.items.forEach(function (i) {
      if (i.image) urls.push(i.image.src);
      i.extra_images.forEach(function (im) { urls.push(im.src); });
    });
    var run = function () { urls.forEach(function (u) { fetch(u).catch(function () {}); }); };
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 4000 }); else setTimeout(run, 1500);
  }

  /* ---------- navigation ---------- */
  function show(id, push) {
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
        var start = idx.editions.some(function (e) { return e.id === want; }) ? want : newest;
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
