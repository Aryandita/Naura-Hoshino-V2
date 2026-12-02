/* global document */
"use strict";

const { describe, it, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  startIsolatedDashboard,
  requestHttp,
} = require("./helpers/serverHarness");
const {
  VIEWPORTS,
  FEATURE_BANNER_ROUTES,
  launchBrowser,
  closeBrowser,
  createThemeContext,
  auditPage,
} = require("./helpers/browserHelper");
const {
  ROOT_DIR,
  NPC_5_TARGET_IDS,
  PROTECTED_GALLERY_ORIGINALS,
  PROTECTED_GENERAL_FILES,
  runCli,
  getGitStatusEntries,
} = require("./helpers/staticGateHelper");

describe("Tier 3: Cross-Feature Pairwise Combinations (10 Cases)", () => {
  let server = null;
  let proxyServer = null;
  let browser = null;

  async function getServer() {
    if (!server) server = await startIsolatedDashboard();
    return server;
  }

  async function getProxyServer() {
    if (!proxyServer) {
      proxyServer = await startIsolatedDashboard({
        TRUST_PROXY: "1",
        HTTPS_REDIRECT: "true",
      });
    }
    return proxyServer;
  }

  async function getBrowser() {
    if (!browser) browser = await launchBrowser();
    return browser;
  }

  after(async () => {
    await closeBrowser(browser);
    if (proxyServer) await proxyServer.stop();
    if (server) await server.stop();
  });

  it("T3-01 [F1] [F2] Unshadowed avatar + /login and / hero banners across light/dark at 320px and 1440px", async () => {
    await getServer();
    await getBrowser();
    if (process.env.RUN_DASHBOARD_BUILD === "1") {
      const buildRes = runCli("npm", ["run", "build"], { timeoutMs: 120000 });
      assert.equal(buildRes.status, 0, buildRes.stderr || buildRes.stdout);
    }

    const avatarBytes = fs.readFileSync(
      path.join(ROOT_DIR, "assets/core/avatar.png"),
    );
    const avatarRes = await requestHttp(server.port, "/assets/core/avatar.png");
    assert.equal(avatarRes.status, 200);
    assert.equal(Buffer.compare(avatarRes.buffer, avatarBytes), 0);

    const favRes = await requestHttp(server.port, "/favicon.ico");
    assert.equal(favRes.status, 200);

    for (const theme of ["light", "dark"]) {
      for (const vp of [VIEWPORTS.mobile, VIEWPORTS.desktop]) {
        const ctx = await createThemeContext(browser, theme, vp);
        try {
          const page = await ctx.newPage();
          for (const route of ["/login?redirect=/profile", "/"]) {
            const audit = await auditPage(page, server.baseUrl, route);
            assert.equal(audit.status, 200);
            assert.ok(audit.overflowPx <= 2, `${route} (${theme}, ${vp.name})`);
            assert.deepEqual(audit.httpErrors, []);
            assert.deepEqual(audit.pageErrors, []);
            assert.equal(
              audit.htmlSnapshot.includes("naura_3d_closeup.png"),
              false,
              `${route} still references naura_3d_closeup.png`,
            );
            const hasBanner =
              audit.images.some(
                (i) =>
                  i.src.includes("naura_discord_banner.png") &&
                  i.complete &&
                  i.naturalWidth > 0,
              ) ||
              audit.cssBgUrls.some((u) =>
                u.includes("naura_discord_banner.png"),
              );
            assert.equal(hasBanner, true, `${route} missing discord banner`);
          }
        } finally {
          await ctx.close();
        }
      }
    }
  });

  it("T3-02 [F2] [F3] Feature banners & lazy gallery strips coexist with 203 emoji registry & NPC integrity", async () => {
    await getServer();
    await getBrowser();

    const ui = require(path.join(ROOT_DIR, "src/config/ui"));
    const customEmojis = require(
      path.join(ROOT_DIR, "src/config/ui/customEmojis"),
    );
    assert.equal(
      Object.keys(customEmojis.customEmojis).length +
        Object.keys(customEmojis.unicodeReplacementEmojis).length,
      203,
    );
    const partyEmoji = ui.getEmoji("ui_party");
    assert.ok(partyEmoji && !partyEmoji.includes("ID_PLACEHOLDER"));

    const npcs = require(path.join(ROOT_DIR, "src/survival/data/npcs"));
    const visualNovelRenderer = require(
      path.join(ROOT_DIR, "src/survival/engines/visualNovelRenderer"),
    );
    const existingNpcs = Object.keys(npcs).filter(
      (id) => !NPC_5_TARGET_IDS.includes(id),
    );
    assert.ok(existingNpcs.length >= 48);
    for (const id of existingNpcs.slice(0, 10)) {
      const portrait = visualNovelRenderer.getCharacterPortrait(id, "neutral");
      assert.ok(
        portrait && fs.existsSync(portrait),
        `NPC portrait missing: ${id}`,
      );
    }

    for (const theme of ["light", "dark"]) {
      for (const vp of [
        VIEWPORTS.mobile,
        VIEWPORTS.tablet,
        VIEWPORTS.desktop,
      ]) {
        const ctx = await createThemeContext(browser, theme, vp);
        try {
          const page = await ctx.newPage();
          for (const route of FEATURE_BANNER_ROUTES) {
            const audit = await auditPage(page, server.baseUrl, route, {
              scrollLazyImages: vp.width === 1440,
            });
            assert.equal(audit.status, 200, `${route} (${theme}, ${vp.name})`);
            assert.ok(
              audit.overflowPx <= 2,
              `${route} (${theme}, ${vp.name}) overflowPx=${audit.overflowPx}`,
            );
            assert.deepEqual(
              audit.clippedButtons,
              [],
              `${route} (${theme}, ${vp.name}) clippedButtons`,
            );
            assert.deepEqual(audit.httpErrors, []);
            assert.deepEqual(audit.pageErrors, []);
            assert.equal(
              audit.htmlSnapshot.includes("ID_PLACEHOLDER"),
              false,
              `${route} leaked ID_PLACEHOLDER in HTML`,
            );
            assert.equal(
              /<a?:[a-zA-Z0-9_]+:\d{17,20}>/.test(audit.htmlSnapshot),
              false,
              `${route} leaked raw Discord custom emoji markup in HTML`,
            );

            const hasGeneralBanner =
              audit.images.some(
                (i) =>
                  i.src.includes("/assets/general/") &&
                  i.complete &&
                  i.naturalWidth > 0,
              ) || audit.cssBgUrls.some((u) => u.includes("/assets/general/"));
            assert.equal(
              hasGeneralBanner,
              true,
              `${route} (${theme}, ${vp.name}) missing general banner`,
            );

            const galleryImgs = audit.images.filter((i) =>
              i.src.includes("/assets/naura_gallery/"),
            );
            assert.ok(
              galleryImgs.length >= 2,
              `${route} missing naura_gallery strip`,
            );
          }
        } finally {
          await ctx.close();
        }
      }
    }
  });

  it("T3-03 [F1] [F4] Port 0 + TRUST_PROXY=1 + HTTPS_REDIRECT=true serving avatar and favicon with HSTS", async () => {
    const srv = await getProxyServer();
    assert.ok(srv.port > 0 && srv.port !== 3000);
    const headers = {
      Host: "naura.example.com",
      "X-Forwarded-Proto": "https",
    };
    const avatarRes = await requestHttp(srv.port, "/assets/core/avatar.png", {
      headers,
    });
    assert.equal(avatarRes.status, 200);
    assert.match(
      avatarRes.headers["strict-transport-security"] || "",
      /max-age=31536000/,
    );

    const favRes = await requestHttp(srv.port, "/favicon.ico", { headers });
    assert.equal(favRes.status, 200);
    assert.match(
      favRes.headers["strict-transport-security"] || "",
      /max-age=31536000/,
    );
  });

  it("T3-04 [F2] [F4] Proxy HTTP redirects /login and /tickets to HTTPS while excluding /api/health", async () => {
    const srv = await getProxyServer();
    const headers = {
      Host: "naura.example.com",
      "X-Forwarded-Proto": "http",
    };
    const loginRes = await requestHttp(srv.port, "/login", { headers });
    assert.equal(loginRes.status, 301);
    assert.equal(loginRes.headers.location, "https://naura.example.com/login");

    const ticketsRes = await requestHttp(srv.port, "/tickets", { headers });
    assert.equal(ticketsRes.status, 301);
    assert.equal(
      ticketsRes.headers.location,
      "https://naura.example.com/tickets",
    );

    const healthRes = await requestHttp(srv.port, "/api/health", { headers });
    assert.equal(healthRes.status, 200);
    const parsed = JSON.parse(healthRes.text);
    assert.equal(typeof parsed, "object");
  });

  it("T3-05 [F2] [F5] Visual assets coexist cleanly with inline-scripts, em-dash, and ESLint 0/0", () => {
    const inlineRes = runCli("npm", ["run", "test:inline-scripts"], {
      cache: true,
      timeoutMs: 30000,
    });
    assert.equal(inlineRes.status, 0, inlineRes.stdout || inlineRes.stderr);

    const emRes = runCli("node", ["scripts/check-em-dash.js"], {
      cache: true,
      timeoutMs: 30000,
    });
    assert.equal(emRes.status, 0, emRes.stdout || emRes.stderr);

    const lintRes = runCli("npm", ["run", "lint"], {
      cache: true,
      timeoutMs: 120000,
    });
    assert.equal(lintRes.status, 0, lintRes.stdout || lintRes.stderr);
    assert.doesNotMatch(
      `${lintRes.stdout}\n${lintRes.stderr}`,
      /\b\d+\s+warnings?\b/i,
    );
  });

  it("T3-06 [F3] [F5] 203 emoji registry and AST refactor pass lint, test:requires, verify:drift, and em-dash", () => {
    const customEmojis = require(
      path.join(ROOT_DIR, "src/config/ui/customEmojis.js"),
    );
    assert.equal(
      Object.keys(customEmojis.customEmojis).length +
        Object.keys(customEmojis.unicodeReplacementEmojis).length,
      203,
    );

    for (const [cmd, args, timeoutMs] of [
      ["npm", ["run", "test:requires"], 60000],
      ["npm", ["run", "verify:drift"], 60000],
      ["node", ["scripts/check-em-dash.js"], 30000],
      ["npm", ["run", "lint"], 120000],
    ]) {
      const res = runCli(cmd, args, { cache: true, timeoutMs });
      assert.equal(
        res.status,
        0,
        `${cmd} ${args.join(" ")} failed:\n${res.stdout}\n${res.stderr}`,
      );
      if (args.includes("lint")) {
        assert.doesNotMatch(
          `${res.stdout}\n${res.stderr}`,
          /\b\d+\s+warnings?\b/i,
        );
      }
    }
  });

  it("T3-07 [F3] [F1] Shared Naura_Expression integrity across Discord tests, verify-custom-emojis, and /chat", async () => {
    await getServer();
    await getBrowser();
    const unitRes = runCli(
      "node",
      [
        "scripts/run-isolated-tests.js",
        "test/m1ExpressionEmojis.test.js",
        "src/utils/dashboardAssets.test.js",
      ],
      { timeoutMs: 45000 },
    );
    assert.equal(unitRes.status, 0, unitRes.stdout || unitRes.stderr);

    const verifyRes = runCli("node", ["scripts/verify-custom-emojis.js"], {
      cache: true,
      timeoutMs: 90000,
    });
    assert.equal(verifyRes.status, 0, verifyRes.stdout || verifyRes.stderr);

    const ctx = await createThemeContext(browser, "dark", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();
      const talk404 = [];
      page.on("response", (res) => {
        if (res.status() >= 400 && res.url().includes("Talk.png")) {
          talk404.push(res.url());
        }
      });
      await page.goto(`${server.baseUrl}/chat`, {
        waitUntil: "domcontentloaded",
      });
      await page.waitForLoadState("load");
      const src = await page.evaluate(() => {
        const img = document.getElementById("chatMascotAvatar");
        return img ? img.getAttribute("src") || "" : "";
      });
      assert.match(src, /^\/assets\/Naura_Expression\//);
      assert.deepEqual(talk404, []);
    } finally {
      await ctx.close();
    }
  });

  it("T3-08 [F3] [F4] Webhook emoji formatting and port 0 lifecycle tear down cleanly", async () => {
    await getServer();
    const ui = require(path.join(ROOT_DIR, "src/config/ui"));
    const cheers = ui.getEmoji("naura_cheers");
    assert.ok(cheers && !cheers.includes("ID_PLACEHOLDER"));

    assert.ok(
      server.webhookPort &&
        server.webhookPort > 0 &&
        server.webhookPort !== 3071,
      `Expected ephemeral webhook port != 3071, got ${server.webhookPort}`,
    );

    const whHealth = await requestHttp(
      server.webhookPort,
      "/api/webhook/health",
    );
    assert.equal(whHealth.status, 200);
  });

  it("T3-09 [F4] [F5] serverHttpsConfig.test.js + lint + test:secrets + check-version-parity pass", () => {
    const httpsRes = runCli(
      "node",
      ["scripts/run-isolated-tests.js", "dashboard/serverHttpsConfig.test.js"],
      { timeoutMs: 30000 },
    );
    assert.equal(httpsRes.status, 0, httpsRes.stdout || httpsRes.stderr);

    for (const [cmd, args, timeoutMs] of [
      ["npm", ["run", "test:secrets"], 45000],
      ["node", ["scripts/check-version-parity.js"], 30000],
      ["npm", ["run", "lint"], 120000],
    ]) {
      const res = runCli(cmd, args, { cache: true, timeoutMs });
      assert.equal(res.status, 0, res.stdout || res.stderr);
      if (args.includes("lint")) {
        assert.doesNotMatch(
          `${res.stdout}\n${res.stderr}`,
          /\b\d+\s+warnings?\b/i,
        );
      }
    }
  });

  it("T3-10 [F1] [F2] [F5] Protected gallery/general assets and clean android/ remain intact alongside dist/", () => {
    if (process.env.RUN_DASHBOARD_BUILD === "1") {
      const buildRes = runCli("npm", ["run", "build"], { timeoutMs: 120000 });
      assert.equal(buildRes.status, 0, buildRes.stderr || buildRes.stdout);
    }

    assert.equal(
      fs.existsSync(
        path.join(ROOT_DIR, "dashboard/dist/.naura-build-complete"),
      ),
      true,
    );

    for (const file of PROTECTED_GALLERY_ORIGINALS) {
      assert.equal(
        fs.existsSync(path.join(ROOT_DIR, "assets/naura_gallery", file)),
        true,
        `Missing protected gallery file: ${file}`,
      );
    }
    for (const file of PROTECTED_GENERAL_FILES) {
      assert.equal(
        fs.existsSync(path.join(ROOT_DIR, "assets/general", file)),
        true,
        `Missing protected general file: ${file}`,
      );
    }

    const untrackedAndroid = getGitStatusEntries(
      "android/app/src/main/assets/",
    ).filter((e) => e.code === "??");
    assert.deepEqual(untrackedAndroid, []);
  });
});
