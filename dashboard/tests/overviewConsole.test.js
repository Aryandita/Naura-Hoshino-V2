"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("halaman overview memakai stack MPA proyek, mendukung mode malam, dan bebas tautan ke dashboard lama", () => {
  const html = fs.readFileSync(
    path.join(__dirname, "../src/pages/overview.html"),
    "utf8",
  );
  const css = fs.readFileSync(
    path.join(__dirname, "../src/css/bot-console.css"),
    "utf8",
  );
  const js = fs.readFileSync(
    path.join(__dirname, "../src/js/pages/overview.js"),
    "utf8",
  );

  assert.match(html, /\/src\/css\/bot-console\.css/);
  assert.match(
    html,
    /<script type="module" src="\/src\/js\/pages\/overview\.js"><\/script>/,
  );
  assert.match(html, /id="consoleThemeBtn"/);
  assert.match(css, /:root\[data-theme="dark"\]/);
  assert.match(js, /naura_console_theme_v1/);

  assert.doesNotMatch(html, /iconify-icon|react|unpkg\.com/);
  assert.doesNotMatch(
    html,
    /href="\/(?:music|security|minigame|integrations|logs|profile|automod|arcade|automations|activity|economy)"/,
  );
  assert.doesNotMatch(html, /\u2014/);
  assert.doesNotMatch(css, /\u2014/);
  assert.doesNotMatch(js, /\u2014/);
});

test("ikon lucide inline tersedia untuk seluruh ikon konsol, plugin, dan mode malam", async () => {
  const { iconSvg } = await import("../src/js/icons/lucide.js");
  const required = [
    "bot",
    "layout-dashboard",
    "music-2",
    "shield-check",
    "gamepad-2",
    "plug",
    "scroll-text",
    "menu",
    "search",
    "bell",
    "users",
    "terminal",
    "trending-up",
    "trending-down",
    "toggle-right",
    "sparkles",
    "arrow-up-right",
    "audio-lines",
    "disc-3",
    "play",
    "pause",
    "skip-forward",
    "download",
    "trophy",
    "refresh-cw",
    "moon",
    "sun",
    "coins",
    "swords",
    "database",
    "layers",
    "cpu",
    "folder-code",
    "radio",
    "alert-circle",
    "check-circle-2",
    "server",
    "wallet",
    "ticket",
  ];
  for (const name of required) {
    const svg = iconSvg(name, 16);
    assert.match(svg, /^<svg\b/);
    assert.match(svg, /<\/svg>$/);
  }
});

test("vite.config.mjs dan server.js menjaga route overview terisolasi dari halaman lama", () => {
  const viteCfg = fs.readFileSync(
    path.join(__dirname, "../vite.config.mjs"),
    "utf8",
  );
  const serverJs = fs.readFileSync(
    path.join(__dirname, "../server.js"),
    "utf8",
  );

  assert.match(
    viteCfg,
    /overview:\s*resolve\(__dirname,\s*"src\/pages\/overview\.html"\)/,
  );
  const access = fs.readFileSync(
    path.join(__dirname, "../middleware/dashboardAccess.js"),
    "utf8",
  );
  assert.match(serverJs, /registerPrivilegedPages\(webApp, view\)/);
  assert.match(access, /"\/overview": "overview\.html"/);
  assert.doesNotMatch(
    serverJs,
    /webApp\.get\("\/security",\s*view\("automod\.html"\)\)/,
  );
  assert.doesNotMatch(
    serverJs,
    /webApp\.get\("\/minigame",\s*view\("arcade\.html"\)\)/,
  );
  assert.doesNotMatch(serverJs, /webApp\.get\("\/integrations"/);
  assert.doesNotMatch(
    serverJs,
    /webApp\.get\("\/logs",\s*view\("activity\.html"\)\)/,
  );
});

test("scanPluginCatalog mengindeks seluruh kategori plugin dan subcommand nyata di repository", () => {
  const { scanPluginCatalog } = require("../routes/api/console");
  const catalog = scanPluginCatalog(true);

  assert.ok(catalog.totalCategories >= 10);
  assert.ok(catalog.totalCommands >= 100);
  assert.ok(catalog.totalSubcommands >= 50);

  const ids = new Set(catalog.categories.map((c) => c.id));
  for (const expected of [
    "economy",
    "survival",
    "music",
    "ai",
    "arcade",
    "admin",
    "utility",
  ]) {
    assert.ok(
      ids.has(expected),
      `Kategori plugin/${expected} harus terdeteksi`,
    );
  }
});

test("probeSupabaseRestHealth memverifikasi HTTP REST dan halaman utama tidak menampilkan Menunggu koneksi saat PostgreSQL aktif", async () => {
  const { probeSupabaseRestHealth } = require("../routes/api/console");

  let queryCount = 0;
  const okProbe = await probeSupabaseRestHealth(true, {
    isSupabaseAvailable: () => true,
    getSupabaseClient: () => ({
      from() {
        return {
          select() {
            queryCount += 1;
            return Promise.resolve({ error: null, status: 200 });
          },
        };
      },
    }),
  });
  assert.equal(queryCount, 1);
  assert.deepEqual(okProbe, { reachable: true, httpStatus: 200 });

  const failProbe = await probeSupabaseRestHealth(true, {
    isSupabaseAvailable: () => true,
    getSupabaseClient: () => ({
      from() {
        return {
          select() {
            return Promise.resolve({
              error: { message: "down" },
              status: 503,
            });
          },
        };
      },
    }),
  });
  assert.deepEqual(failProbe, { reachable: false, httpStatus: 503 });

  const disabledProbe = await probeSupabaseRestHealth(true, {
    isSupabaseAvailable: () => false,
  });
  assert.deepEqual(disabledProbe, { reachable: false, httpStatus: null });

  const indexJs = fs.readFileSync(
    path.join(__dirname, "../src/js/pages/index.js"),
    "utf8",
  );
  assert.match(indexJs, /conn\.postgres\?\.online/);
  assert.match(indexJs, /Primary aktif/);
});

test("prefetchDisplayLabels dan resolveDisplayLabel meresolusi username Discord valid dan melakukan fallback aman", async () => {
  const {
    prefetchDisplayLabels,
    resolveDisplayLabel,
  } = require("../routes/api/console");

  const validUid = "795241173009825853";
  const dummyUid = "test_03";
  const syntheticSnowflake = "998877665544332211";
  let fetchCalls = 0;

  const stubClient = {
    users: {
      cache: new Map(),
      async fetch(uid) {
        fetchCalls += 1;
        return { id: uid, globalName: "Aryandita", username: "aryaa_0607" };
      },
    },
  };

  await prefetchDisplayLabels(
    stubClient,
    [validUid, validUid, dummyUid, syntheticSnowflake],
    true,
  );
  assert.equal(fetchCalls, 1);

  assert.equal(
    resolveDisplayLabel(stubClient, validUid, true, "EKO"),
    "Aryandita",
  );
  assert.equal(
    resolveDisplayLabel(stubClient, dummyUid, true, "EKO"),
    "EKO-t_03",
  );
  assert.equal(
    resolveDisplayLabel(stubClient, syntheticSnowflake, true, "EKO"),
    "EKO-2211",
  );
  assert.equal(
    resolveDisplayLabel(stubClient, validUid, false, "EKO"),
    "EKO-5853",
  );

  await prefetchDisplayLabels(stubClient, [validUid], true);
  assert.equal(fetchCalls, 1);
});
