#!/usr/bin/env node
/* Regression tests for mid-read scroll jumps in the Markt-Digest PWA.
   Serves a local copy (never writes production breaking.json). */
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = process.env.MD_APP || path.resolve(HERE, "..");
const ROOT = process.env.MD_SERVE || fs.mkdtempSync(path.join(os.tmpdir(), "md-scroll-"));
const VIEW = { width: 390, height: 844 };
const TOL = 2;

function cpDir(src, dest) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    if (name === ".git" || name === "docs" || name === "tools") continue;
    const from = path.join(src, name), to = path.join(dest, name);
    const st = fs.lstatSync(from);
    if (st.isDirectory()) {
      fs.cpSync(from, to, { recursive: true });
    } else {
      fs.copyFileSync(from, to);
    }
  }
}

function startServer(dir, port) {
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
  };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    let rel = decodeURIComponent(u.pathname);
    if (rel.endsWith("/")) rel += "index.html";
    const file = path.join(dir, rel);
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end("not found"); return;
    }
    const ext = path.extname(file);
    res.writeHead(200, {
      "content-type": types[ext] || "application/octet-stream",
      "cache-control": "no-store",
    });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

function writeBreaking(items) {
  const body = {
    schema: 1,
    updated: new Date().toISOString(),
    items,
  };
  fs.writeFileSync(path.join(ROOT, "breaking.json"), JSON.stringify(body, null, 2));
}

function activeItem() {
  const now = Date.now();
  return {
    id: "2026-12-03-scroll-test",
    published: new Date(now - 60_000).toISOString(),
    expires: new Date(now + 24 * 3600 * 1000).toISOString(),
    headline: "Testmeldung nur lokal, bitte ignorieren",
    what: "Diese Meldung existiert nur auf dem Testserver und wird nicht veroeffentlicht.",
    why: "Prueft, dass das Breaking-Band die Leseposition nicht an den Anfang setzt.",
    source: { title: "Test", url: "https://example.com/scroll-test", site: "Test" },
  };
}

async function waitEdition(page) {
  await page.waitForSelector(".hero, .section, article.card, .cover", { timeout: 20000 });
  await page.waitForFunction(() => typeof window.__mdRefresh === "function" && !!document.querySelector(".section, .week, .dd-card, .grid"), { timeout: 20000 });
  await page.waitForTimeout(300);
}

async function scrollDeep(page) {
  await page.evaluate(() => {
    const els = [...document.querySelectorAll(".section h2, .wk-range, .up-btn, .foot")];
    const el = els[Math.max(0, els.length - 2)] || els[0];
    if (el) el.scrollIntoView({ block: "center", behavior: "auto" });
    else window.scrollTo(0, 2400);
  });
  await page.waitForTimeout(250);
  const y = await page.evaluate(() => window.scrollY);
  if (y < 400) {
    await page.evaluate(() => window.scrollTo(0, 1800));
    await page.waitForTimeout(200);
  }
}

async function snap(page) {
  return page.evaluate(() => {
    const y = window.scrollY || 0;
    const mid = document.elementFromPoint(195, 420);
    const hold = mid && mid.closest("article, .section, .card, h2, h3, p");
    const top = hold ? hold.getBoundingClientRect().top : (mid ? mid.getBoundingClientRect().top : null);
    const key = hold
      ? (hold.id || hold.getAttribute("data-id") || (hold.innerText || "").slice(0, 90))
      : (mid && (mid.innerText || mid.tagName));
    return { y, top, key: String(key || ""), href: location.href };
  });
}

function assertNear(label, a, b, tol = TOL) {
  if (typeof a !== "number" || typeof b !== "number" || Math.abs(a - b) > tol) {
    throw new Error(`${label}: expected ${b}, got ${a}`);
  }
}

function assertNotTop(label, y) {
  if (!(y > 300)) throw new Error(`${label}: jumped to top (scrollY=${y})`);
}

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log("  PASS  " + name);
  } catch (err) {
    results.push({ name, ok: false, err: String(err && err.stack || err) });
    console.log("  FAIL  " + name);
    console.log("        " + err);
  }
}

async function main() {
  cpDir(SRC, ROOT);
  writeBreaking([]);
  const server = await startServer(ROOT, 0);
  const port = server.address().port;
  const newestId = JSON.parse(fs.readFileSync(path.join(ROOT, "index.json"), "utf8")).editions[0].id;
  const url = "http://127.0.0.1:" + port + "/?e=" + newestId;
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--disable-gpu", "--no-sandbox"],
  });
  const ctx = await browser.newContext({
    viewport: VIEW,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "allow",
  });

  console.log("Serving", ROOT, "at", url);

  await test("poll refresh does not reset scroll", async () => {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await waitEdition(page);
    await scrollDeep(page);
    const before = await snap(page);
    assertNotTop("before poll", before.y);
    await page.evaluate(() => window.__mdRefresh());
    await page.waitForTimeout(400);
    const after = await snap(page);
    assertNear("scrollY after poll", after.y, before.y, 2);
    if (after.key && before.key && after.key !== before.key) {
      throw new Error("visible content changed after no-op poll: " + before.key + " -> " + after.key);
    }
    await page.close();
  });

  await test("visibilitychange does not reset scroll", async () => {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await waitEdition(page);
    await scrollDeep(page);
    const before = await snap(page);
    assertNotTop("before visibility", before.y);
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(100);
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(500);
    const after = await snap(page);
    assertNotTop("after visibility", after.y);
    assertNear("scrollY after visibility", after.y, before.y, 2);
    await page.close();
  });

  await test("new breaking item patches in place without jumping to top", async () => {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await waitEdition(page);
    await scrollDeep(page);
    const before = await snap(page);
    assertNotTop("before breaking", before.y);
    writeBreaking([activeItem()]);
    await page.evaluate(() => window.__mdRefresh());
    await page.waitForTimeout(600);
    const after = await snap(page);
    assertNotTop("after breaking", after.y);
    if (after.top != null && before.top != null) {
      assertNear("visible content top after breaking insert", after.top, before.top, 4);
    }
    const hasBand = await page.evaluate(() => !!document.querySelector(".bk, .bk-strip"));
    if (!hasBand) throw new Error("breaking band did not appear");
    await page.close();
    writeBreaking([]);
  });

  await test("reload restores saved scroll position", async () => {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await waitEdition(page);
    await scrollDeep(page);
    const before = await snap(page);
    assertNotTop("before reload", before.y);
    await page.evaluate(() => {
      /* flush the throttled save */
      window.dispatchEvent(new Event("pagehide"));
    });
    await page.reload({ waitUntil: "load", timeout: 30000 });
    await waitEdition(page);
    await page.waitForTimeout(500);
    const after = await snap(page);
    assertNotTop("after reload", after.y);
    assertNear("scrollY after reload", after.y, before.y, 80);
    await page.close();
  });

  await test("new edition on cold start opens at the cover", async () => {
    const idx = JSON.parse(fs.readFileSync(path.join(ROOT, "index.json"), "utf8"));
    const newest = idx.editions[0].id;
    const older = (idx.editions[1] && idx.editions[1].id) || "2026-01-01-morgen";
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await waitEdition(page);
    await page.evaluate(({ older, newest }) => {
      localStorage.setItem("md-seen", JSON.stringify({ edition: older, breaking: [], at: new Date().toISOString() }));
      sessionStorage.setItem("md-scroll", JSON.stringify({ e: older, y: 2200 }));
    }, { older, newest });
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await waitEdition(page);
    await page.waitForTimeout(400);
    const cur = await page.evaluate(() => window.__mdCurrent());
    if (cur !== newest) throw new Error("expected newest edition " + newest + ", got " + cur);
    const y = await page.evaluate(() => window.scrollY || 0);
    if (y > 80) throw new Error("expected cover/top, scrollY=" + y);
    await page.close();
  });

  await test("new breaking on long resume scrolls to the band", async () => {
    writeBreaking([]);
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await waitEdition(page);
    await scrollDeep(page);
    const before = await snap(page);
    assertNotTop("before long resume", before.y);
    writeBreaking([activeItem()]);
    await page.evaluate(() => window.__mdResume(35000));
    await page.waitForTimeout(700);
    const hasBand = await page.evaluate(() => !!document.querySelector("#breaking-slot .bk"));
    if (!hasBand) throw new Error("breaking band did not appear on resume");
    const top = await page.evaluate(() => {
      const el = document.getElementById("breaking-slot");
      return el ? el.getBoundingClientRect().top : 9999;
    });
    if (top > 160) throw new Error("expected to land on breaking band, slot top=" + top);
    const y = await page.evaluate(() => window.scrollY || 0);
    if (Math.abs(y - before.y) < 80) throw new Error("still at previous reading position, scrollY=" + y);
    await page.close();
    writeBreaking([]);
  });

  await test("short resume with new breaking does not jump", async () => {
    writeBreaking([]);
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await waitEdition(page);
    await scrollDeep(page);
    const before = await snap(page);
    assertNotTop("before short resume", before.y);
    writeBreaking([activeItem()]);
    await page.evaluate(() => window.__mdResume(2000));
    await page.waitForTimeout(500);
    const after = await snap(page);
    assertNotTop("after short resume", after.y);
    if (after.top != null && before.top != null) {
      assertNear("visible content top after short resume", after.top, before.top, 8);
    }
    const slotTop = await page.evaluate(() => {
      const el = document.getElementById("breaking-slot");
      return el ? el.getBoundingClientRect().top : 0;
    });
    if (slotTop > -20 && slotTop < 160) throw new Error("jumped to breaking band on short resume, slot top=" + slotTop);
    const hasStrip = await page.evaluate(() => !!document.querySelector(".bk-strip, #breaking-slot .bk"));
    if (!hasStrip) throw new Error("expected breaking hint/band without jump");
    await page.close();
    writeBreaking([]);
  });

    await test("service worker update does not auto-reload mid-read", async () => {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await waitEdition(page);
    await page.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.ready);
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, { timeout: 15000 }).catch(() => {});
    /* Give the first SW a moment to finish installing/activating. */
    await page.waitForTimeout(800);
    await scrollDeep(page);
    const before = await snap(page);
    assertNotTop("before SW update", before.y);
    await page.evaluate(() => { window.__mdStay = 1; });

    const swPath = path.join(ROOT, "sw.js");
    let sw = fs.readFileSync(swPath, "utf8");
    const m = sw.match(/var SHELL = "(md-shell-v\d+)"/);
    if (!m) throw new Error("expected md-shell-vN in test copy");
    sw = sw.replace(m[0], 'var SHELL = "' + m[1] + '-test"');
    fs.writeFileSync(swPath, sw);

    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) throw new Error("no SW registration");
      await reg.update();
    });
    await page.waitForTimeout(2000);
    const stayed = await page.evaluate(() => window.__mdStay === 1);
    if (!stayed) throw new Error("page reloaded automatically after SW update");
    const after = await snap(page);
    assertNotTop("after SW update", after.y);
    assertNear("scrollY after SW update", after.y, before.y, 4);

    const hint = await page.waitForSelector("#swbar:not([hidden])", { timeout: 8000 }).catch(() => null);
    if (!hint) {
      const waiting = await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        return !!(reg && reg.waiting);
      });
      if (!waiting) throw new Error("no waiting worker and no Neue-Version hint");
      throw new Error("waiting worker present but #swbar stayed hidden");
    }
    await page.close();
  });

  await browser.close();
  server.close();

  const failed = results.filter((r) => !r.ok);
  console.log("\n" + (results.length - failed.length) + " passed, " + failed.length + " failed, " + results.length + " total");
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
