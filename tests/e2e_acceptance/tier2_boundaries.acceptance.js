/* global document */
"use strict";

const { describe, it, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { pathToFileURL } = require("node:url");

const {
  startIsolatedDashboard,
  requestHttp,
  rawHttpRequestNoHost,
} = require("./helpers/serverHarness");
const {
  VIEWPORTS,
  FEATURE_BANNER_ROUTES,
  launchBrowser,
  closeBrowser,
  createThemeContext,
  auditPage,
  parseCssColor,
  contrastRatio,
} = require("./helpers/browserHelper");
const {
  ROOT_DIR,
  PROTECTED_GALLERY_ORIGINALS,
  PROTECTED_GENERAL_FILES,
  runCli,
  getGitStatusEntries,
  inspectPng,
  createSyntheticPng,
  evaluateR2Assets,
  collectJsFilesRecursive,
  inspectPluginSlashDescriptions,
  findSetLabelViolations,
} = require("./helpers/staticGateHelper");

describe("Tier 2: Boundary & Corner Cases (30 Cases)", () => {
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

  // =========================================================================
  // F1 Boundaries (6)
  // =========================================================================

  it("T2-F1-01 [F1] Untracked dashboard/public/assets/core/avatar.png absent in public and dist", () => {
    if (process.env.RUN_DASHBOARD_BUILD === "1") {
      const buildRes = runCli("npm", ["run", "build"], { timeoutMs: 120000 });
      assert.equal(buildRes.status, 0, buildRes.stderr || buildRes.stdout);
    }

    const pubAvatar = path.join(
      ROOT_DIR,
      "dashboard/public/assets/core/avatar.png",
    );
    assert.equal(
      fs.existsSync(pubAvatar),
      false,
      "dashboard/public/assets/core/avatar.png must not exist",
    );

    const distAvatar = path.join(
      ROOT_DIR,
      "dashboard/dist/assets/core/avatar.png",
    );
    if (fs.existsSync(distAvatar)) {
      const distBytes = fs.readFileSync(distAvatar);
      const rootBytes = fs.readFileSync(
        path.join(ROOT_DIR, "assets/core/avatar.png"),
      );
      assert.notEqual(
        distBytes.length,
        3977,
        "dashboard/dist/assets/core/avatar.png must not be stale 3,977 B placeholder",
      );
      assert.equal(
        Buffer.compare(distBytes, rootBytes),
        0,
        "dashboard/dist/assets/core/avatar.png must match root assets/core/avatar.png",
      );
    }
  });

  it("T2-F1-02 [F1] Malicious and invalid avatar URLs fall back to 2D anime avatar, never naura_3d_closeup.png", () => {
    const badInputs = [
      null,
      123,
      "",
      "javascript:alert(1)",
      "//evil.com/x.png",
      "https://evil.com/a.png",
      "/assets/%ZZ",
    ];

    const button = { style: {} };
    const header = { style: {} };
    const sidebar = { style: {} };
    const doc = {
      getElementById: (id) => {
        if (id === "headerAuthBtn") return button;
        if (id === "headerAvatar") return header;
        return null;
      },
      querySelectorAll: (sel) =>
        sel === ".sidebar-user-avatar" ? [sidebar] : [],
      querySelector: () => null,
    };
    const win = { location: { pathname: "/" } };
    const presenterSrc = fs.readFileSync(
      path.join(ROOT_DIR, "dashboard/src/js/sessionPresenter.js"),
      "utf8",
    );
    vm.runInNewContext(presenterSrc, { document: doc, window: win, URL });

    for (const bad of badInputs) {
      win.NauraSessionPresenter.syncUI(
        { username: "Tester", role: "Member", avatar: bad },
        true,
      );
      assert.equal(
        header.src.includes("naura_3d_closeup.png"),
        false,
        `sessionPresenter header.src fell back to naura_3d_closeup for ${String(bad)}`,
      );
      assert.equal(
        sidebar.src.includes("naura_3d_closeup.png"),
        false,
        `sessionPresenter sidebar.src fell back to naura_3d_closeup for ${String(bad)}`,
      );
      assert.ok(
        header.src === "/assets/core/avatar.png" ||
          header.src === "/assets/discord_profile/naura_discord_avatar.png",
        `Unexpected fallback avatar "${header.src}" for ${String(bad)}`,
      );
    }

    const consoleShellSrc = fs.readFileSync(
      path.join(ROOT_DIR, "dashboard/src/js/consoleShell.js"),
      "utf8",
    );
    assert.equal(
      consoleShellSrc.includes("naura_3d_closeup.png"),
      false,
      "consoleShell.js must not fall back to naura_3d_closeup.png",
    );
  });

  it("T2-F1-03 [F1] Broken image error handlers on #sidebarAvatar and #trackArtwork use 2D anime fallback without loop", async () => {
    await getServer();
    await getBrowser();
    const ctx = await createThemeContext(browser, "light", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();

      await page.goto(`${server.baseUrl}/`, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("load");
      const homeFallback = await page.evaluate(async () => {
        const img = document.getElementById("sidebarAvatar");
        if (!img) return { missing: true };
        img.src = "/assets/nonexistent-trigger.png";
        const deadline = Date.now() + 1500;
        while (Date.now() < deadline) {
          const cur = img.getAttribute("src") || "";
          if (!cur.includes("nonexistent-trigger.png")) break;
          await new Promise((r) => setTimeout(r, 50));
        }
        return {
          src: img.getAttribute("src") || "",
          currentSrc: img.currentSrc || "",
          complete: img.complete,
          naturalWidth: img.naturalWidth,
        };
      });
      assert.notEqual(homeFallback.missing, true);
      assert.equal(
        homeFallback.src.includes("nonexistent-trigger.png"),
        false,
        "#sidebarAvatar error handler did not replace broken src",
      );
      assert.equal(
        homeFallback.src.includes("naura_3d_closeup.png"),
        false,
        `#sidebarAvatar error fallback still uses naura_3d_closeup.png (${homeFallback.src})`,
      );
      assert.ok(
        homeFallback.src.includes("/assets/core/avatar.png") ||
          homeFallback.src.includes(
            "/assets/discord_profile/naura_discord_avatar.png",
          ) ||
          homeFallback.src.startsWith("data:image/"),
        `#sidebarAvatar fallback unexpected: ${homeFallback.src}`,
      );
      assert.ok(
        homeFallback.complete && homeFallback.naturalWidth > 0,
        `#sidebarAvatar fallback failed to load (${homeFallback.src})`,
      );

      await page.goto(`${server.baseUrl}/player`, {
        waitUntil: "domcontentloaded",
      });
      await page.waitForLoadState("load");
      const playerFallback = await page.evaluate(async () => {
        const img = document.getElementById("trackArtwork");
        if (!img) return { missing: true };
        const onerrorAttr = img.getAttribute("onerror") || "";
        img.src = "/assets/nonexistent-trigger.png";
        const deadline = Date.now() + 1500;
        while (Date.now() < deadline) {
          const cur = img.getAttribute("src") || "";
          if (!cur.includes("nonexistent-trigger.png")) break;
          await new Promise((r) => setTimeout(r, 50));
        }
        return {
          src: img.getAttribute("src") || "",
          onerrorAttr,
          complete: img.complete,
          naturalWidth: img.naturalWidth,
        };
      });
      assert.notEqual(playerFallback.missing, true);
      assert.equal(
        playerFallback.src.includes("nonexistent-trigger.png"),
        false,
        "#trackArtwork error handler did not replace broken src",
      );
      assert.equal(
        playerFallback.src.includes("naura_3d_closeup.png") ||
          playerFallback.onerrorAttr.includes("naura_3d_closeup.png"),
        false,
        "player.html #trackArtwork fallback still uses naura_3d_closeup.png",
      );
      assert.ok(
        playerFallback.complete && playerFallback.naturalWidth > 0,
        `#trackArtwork fallback failed to load (${playerFallback.src})`,
      );
    } finally {
      await ctx.close();
    }
  });

  it("T2-F1-04 [F1] overview.html keeps restricted routes isolated and Lucide bot icon valid", async () => {
    const html = fs.readFileSync(
      path.join(ROOT_DIR, "dashboard/src/pages/overview.html"),
      "utf8",
    );
    assert.doesNotMatch(
      html,
      /href="\/(?:music|security|minigame|integrations|logs|profile|automod|arcade|automations|activity|economy)"/,
      "overview.html must not link to restricted routes",
    );

    const lucideUrl = pathToFileURL(
      path.join(ROOT_DIR, "dashboard/src/js/icons/lucide.js"),
    ).href;
    const { iconSvg } = await import(lucideUrl);
    const svg = iconSvg("bot", 16);
    assert.match(svg, /^<svg\b/);
    assert.match(svg, /<\/svg>$/);
  });

  it("T2-F1-05 [F1] NauraViewer.setMood handles Talk, UnknownMood, and Blow kiss without 404", async () => {
    await getServer();
    const rawViewer = fs.readFileSync(
      path.join(ROOT_DIR, "dashboard/src/components/NauraViewer/index.js"),
      "utf8",
    );
    const transformed = rawViewer
      .replace(/import\s+["']\.\/viewer\.css["'];?/g, "")
      .replace(
        /import\s*\{\s*Naura3DViewer\s*\}\s*from\s*["']\.\/viewer3d\.js["'];?/g,
        "const Naura3DViewer = null;",
      )
      .replace(
        /import\s*\{\s*WardrobeStudio\s*\}\s*from\s*["']\.\/wardrobeStudio\.js["'];?/g,
        "class WardrobeStudio {}",
      )
      .replace(/export\s+const\s+NauraViewer\s*=/g, "const NauraViewer =")
      .replace(/export\s*\{[^}]*\}\s*;?/g, "")
      .replace(/export\s+default\s+NauraViewer\s*;?/g, "");

    const sandbox = {
      window: {},
      document: { createElement: () => ({}) },
      localStorage: { getItem: () => null, setItem: () => {} },
      setTimeout,
      clearTimeout,
      fetch: async () => ({ ok: false }),
      moduleResult: null,
    };
    vm.runInNewContext(`${transformed}\nmoduleResult = NauraViewer;`, sandbox);
    const viewer = sandbox.moduleResult;
    assert.ok(viewer && typeof viewer.setMood === "function");

    const avatarMock = { src: "" };
    const moodTextMock = { textContent: "" };
    viewer.ui = { chat: { avatar: avatarMock, moodText: moodTextMock } };
    viewer.viewer3d = null;

    for (const inputMood of ["Talk", "UnknownMood", "Blow kiss"]) {
      viewer.setMood(inputMood, "Testing mood");
      const assigned = avatarMock.src;
      assert.equal(
        assigned.toLowerCase().includes("talk.png"),
        false,
        `setMood("${inputMood}") must not resolve to Talk.png`,
      );
      assert.equal(
        assigned.toLowerCase().includes("unknownmood.png"),
        false,
        `setMood("${inputMood}") must not resolve to UnknownMood.png`,
      );
      assert.ok(
        assigned.startsWith("/assets/Naura_Expression/"),
        `Unexpected expression path: ${assigned}`,
      );
      const res = await requestHttp(
        server.port,
        encodeURI(decodeURI(assigned)),
      );
      assert.equal(
        res.status,
        200,
        `Resolved expression path "${assigned}" for mood "${inputMood}" returned HTTP ${res.status}`,
      );
    }
  });

  it("T2-F1-06 [F1] /assets/core/avatar.png Content-Length matches root asset (1,776,119 B)", async () => {
    await getServer();
    const expected = fs.readFileSync(
      path.join(ROOT_DIR, "assets/core/avatar.png"),
    );
    const res = await requestHttp(server.port, "/assets/core/avatar.png");
    assert.equal(res.status, 200);
    assert.equal(
      Number(res.headers["content-length"]),
      expected.length,
      "Content-Length header must equal assets/core/avatar.png size",
    );
    assert.equal(Buffer.compare(res.buffer, expected), 0);
  });

  // =========================================================================
  // F2 Boundaries (6)
  // =========================================================================

  it("T2-F2-01 [F2] Narrow mobile 320x720 has zero overflow and zero clipped buttons on 8 target pages", async () => {
    await getServer();
    await getBrowser();
    const routes = ["/login?redirect=/profile", "/", ...FEATURE_BANNER_ROUTES];
    for (const theme of ["light", "dark"]) {
      const ctx = await createThemeContext(browser, theme, VIEWPORTS.mobile);
      try {
        const page = await ctx.newPage();
        for (const route of routes) {
          const audit = await auditPage(page, server.baseUrl, route);
          assert.equal(audit.status, 200, `${route} (${theme}, 320px)`);
          assert.ok(
            audit.overflowPx <= 2,
            `${route} (${theme}, 320px) overflowPx=${audit.overflowPx}`,
          );
          assert.deepEqual(
            audit.clippedButtons,
            [],
            `${route} (${theme}, 320px) clipped buttons: ${JSON.stringify(audit.clippedButtons)}`,
          );
        }
      } finally {
        await ctx.close();
      }
    }
  });

  it("T2-F2-02 [F2] Tablet 768x1024 responsive reflow has zero overflow and zero clipped buttons on 8 pages", async () => {
    await getServer();
    await getBrowser();
    const routes = ["/login?redirect=/profile", "/", ...FEATURE_BANNER_ROUTES];
    for (const theme of ["light", "dark"]) {
      const ctx = await createThemeContext(browser, theme, VIEWPORTS.tablet);
      try {
        const page = await ctx.newPage();
        for (const route of routes) {
          const audit = await auditPage(page, server.baseUrl, route);
          assert.equal(audit.status, 200, `${route} (${theme}, 768px)`);
          assert.ok(
            audit.overflowPx <= 2,
            `${route} (${theme}, 768px) overflowPx=${audit.overflowPx}`,
          );
          assert.deepEqual(
            audit.clippedButtons,
            [],
            `${route} (${theme}, 768px) clipped buttons`,
          );
        }
      } finally {
        await ctx.close();
      }
    }
  });

  it("T2-F2-03 [F2] Special characters (&, spaces, (1), U+2026) in banner and gallery URLs resolve HTTP 200", async () => {
    await getServer();
    await getBrowser();
    const representativeUrls = [
      "/assets/general/Minigame%20%26%20Arcade%20Banner.jpeg",
      "/assets/general/Economy%20%26%20Market%20Banner.jpeg",
      "/assets/naura_gallery/Girl_character_flight_attendant_%E2%80%A6_202607251633%20(1).jpeg",
      "/assets/discord_profile/naura_discord_banner.png",
    ];
    for (const urlPath of representativeUrls) {
      const res = await requestHttp(server.port, urlPath);
      assert.equal(res.status, 200, `Expected HTTP 200 for ${urlPath}`);
      assert.ok(
        res.buffer.length > 1000,
        `Empty asset response for ${urlPath}`,
      );
    }

    const ctx = await createThemeContext(browser, "light", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();
      const discoveredPaths = new Set();
      for (const route of [
        "/login?redirect=/profile",
        "/",
        ...FEATURE_BANNER_ROUTES,
      ]) {
        const audit = await auditPage(page, server.baseUrl, route, {
          scrollLazyImages: true,
        });
        for (const img of audit.images) {
          if (img.src.startsWith("/assets/")) discoveredPaths.add(img.src);
        }
        for (const cssUrl of audit.cssBgUrls) {
          if (cssUrl.includes("/assets/")) {
            discoveredPaths.add(new URL(cssUrl, server.baseUrl).pathname);
          }
        }
      }
      for (const assetPath of discoveredPaths) {
        const res = await requestHttp(server.port, assetPath);
        assert.equal(
          res.status,
          200,
          `Referenced asset URL returned ${res.status}: ${assetPath}`,
        );
      }
    } finally {
      await ctx.close();
    }
  });

  it("T2-F2-04 [F2] Unauthenticated /tickets and /music return 200 HTML guest preview vs 401 JSON API", async () => {
    await getServer();
    for (const route of ["/tickets", "/music"]) {
      const htmlRes = await requestHttp(server.port, route, {
        headers: { Accept: "text/html,application/xhtml+xml" },
      });
      assert.equal(
        htmlRes.status,
        200,
        `Browser HTML GET ${route} must return 200 guest preview (not 302)`,
      );
      assert.match(
        htmlRes.text,
        /<main\b/i,
        `${route} HTML must render <main>`,
      );

      const jsonRes = await requestHttp(server.port, route, {
        headers: {
          Accept: "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
      });
      assert.equal(
        jsonRes.status,
        401,
        `Unauthenticated XHR/JSON GET ${route} must return 401`,
      );
    }

    const apiRes = await requestHttp(server.port, "/api/tickets", {
      headers: { Accept: "application/json" },
    });
    assert.equal(apiRes.status, 401);
  });

  it("T2-F2-05 [F2] Anti-slop and light/dark contrast boundary on hero and feature banners", async () => {
    await getServer();
    await getBrowser();
    const routes = ["/login?redirect=/profile", "/", ...FEATURE_BANNER_ROUTES];
    for (const theme of ["light", "dark"]) {
      const ctx = await createThemeContext(browser, theme, VIEWPORTS.desktop);
      try {
        const page = await ctx.newPage();
        for (const route of routes) {
          const audit = await auditPage(page, server.baseUrl, route);
          assert.equal(audit.rootTheme, theme);
          const bodyFg = parseCssColor(audit.contrastSample.bodyColor);
          const bodyBg = parseCssColor(audit.contrastSample.bodyBg);
          assert.ok(
            bodyFg && bodyFg.a > 0,
            `${route} (${theme}) body color transparent/invalid: ${audit.contrastSample.bodyColor}`,
          );
          assert.ok(
            bodyBg && bodyBg.a > 0,
            `${route} (${theme}) body background transparent/invalid: ${audit.contrastSample.bodyBg}`,
          );
          const effectiveBodyBg =
            audit.contrastSample.effectiveBodyBg || audit.contrastSample.bodyBg;
          const bodyContrast = contrastRatio(
            audit.contrastSample.bodyColor,
            effectiveBodyBg,
          );
          assert.ok(
            bodyContrast !== null && bodyContrast >= 4.5,
            `${route} (${theme}) body contrast=${bodyContrast ? bodyContrast.toFixed(2) : "null"} < 4.5 (${audit.contrastSample.bodyColor} on ${effectiveBodyBg})`,
          );
          if (audit.contrastSample.headingColor) {
            const headingFg = parseCssColor(audit.contrastSample.headingColor);
            assert.ok(
              headingFg && headingFg.a > 0,
              `${route} (${theme}) heading color transparent/invalid`,
            );
            const headingBg =
              audit.contrastSample.effectiveHeadingBg || effectiveBodyBg;
            const headingContrast = contrastRatio(
              audit.contrastSample.headingColor,
              headingBg,
            );
            assert.ok(
              headingContrast !== null && headingContrast >= 3.0,
              `${route} (${theme}) heading contrast=${headingContrast ? headingContrast.toFixed(2) : "null"} < 3.0 (${audit.contrastSample.headingColor} on ${headingBg})`,
            );
          }
          assert.equal(
            audit.htmlSnapshot.includes("blur-orb-rainbow"),
            false,
            `${route} contains banned rainbow orb anti-slop`,
          );
        }
      } finally {
        await ctx.close();
      }
    }
  });

  it("T2-F2-06 [F2] Lazy-loaded gallery images finish loading with naturalWidth > 0 after scroll", async () => {
    await getServer();
    await getBrowser();
    const ctx = await createThemeContext(browser, "dark", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();
      for (const route of FEATURE_BANNER_ROUTES) {
        const audit = await auditPage(page, server.baseUrl, route, {
          scrollLazyImages: true,
        });
        const galleryImgs = audit.images.filter(
          (i) =>
            i.src.includes("/assets/naura_gallery/") ||
            i.currentSrc.includes("/assets/naura_gallery/"),
        );
        assert.ok(
          galleryImgs.length >= 2,
          `${route} missing lazy naura_gallery strip`,
        );
        for (const img of galleryImgs) {
          assert.equal(
            img.complete,
            true,
            `${route} lazy img incomplete: ${img.src}`,
          );
          assert.ok(
            img.naturalWidth > 0,
            `${route} lazy img naturalWidth=0: ${img.src}`,
          );
        }
      }
    } finally {
      await ctx.close();
    }
  });

  // =========================================================================
  // F3 Boundaries (6)
  // =========================================================================

  it("T2-F3-01 [F3] Slash command .toJSON() descriptions contain 0 custom emoji tags across plugin/", () => {
    const report = inspectPluginSlashDescriptions();
    assert.deepEqual(
      report.requireErrors,
      [],
      `Unexpected plugin require() errors:\n${report.requireErrors.map((e) => `${e.file}: ${e.message}`).join("\n")}`,
    );
    assert.ok(
      report.commandCount >= 20,
      `Expected >= 20 slash commands, found ${report.commandCount}`,
    );
    assert.deepEqual(
      report.tagViolations,
      [],
      `Custom emoji tags in slash descriptions:\n${report.tagViolations.join("\n")}`,
    );
  });

  it("T2-F3-02 [F3] Forbidden contexts untouched and NauraContainerBuilder strips custom emojis cleanly", () => {
    const canvasDir = path.join(ROOT_DIR, "src/canvas");
    const topCanvasFiles = fs
      .readdirSync(canvasDir, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name.endsWith(".js") &&
          !entry.name.endsWith(".test.js"),
      )
      .map((entry) => path.join(canvasDir, entry.name));
    assert.ok(
      topCanvasFiles.length >= 20,
      `Expected >= 20 top-level src/canvas/*.js files, got ${topCanvasFiles.length}`,
    );
    for (const file of topCanvasFiles) {
      const src = fs.readFileSync(file, "utf8");
      assert.equal(
        src.includes("ui.getEmoji"),
        false,
        `src/canvas file must not call ui.getEmoji: ${path.relative(ROOT_DIR, file)}`,
      );
    }

    const { buildContainerV2 } = require(
      path.join(ROOT_DIR, "src/utils/NauraContainerBuilder"),
    );
    const ui = require(path.join(ROOT_DIR, "src/config/ui"));
    assert.equal(
      ui.stripCustomEmojis("<:naura_core:1576017143961624677> Header"),
      "Header",
    );

    const payload = buildContainerV2({
      authorName: "<:naura_core:1576017143961624677> Naura Bot",
      title: "Test Container",
      description: "Valid body",
      footerText: "<a:naura_cheers:1576017381514289355> Footer v2.5.0",
    });
    const serialized = JSON.stringify(payload.components);
    assert.equal(
      serialized.includes("naura_core:1576017143961624677"),
      false,
      "authorName custom emoji should be stripped",
    );
    assert.equal(
      serialized.includes("naura_cheers:1576017381514289355"),
      false,
      "footerText custom emoji should be stripped",
    );

    const guardDirs = [
      path.join(ROOT_DIR, "plugin"),
      path.join(ROOT_DIR, "src/interactions"),
    ];
    const forbiddenHits = [];
    for (const dir of guardDirs) {
      for (const file of collectJsFilesRecursive(dir)) {
        const text = fs.readFileSync(file, "utf8");
        const matches = text.matchAll(
          /(?:authorName|footerText|\.setAuthor|\.setFooter)\s*[:(][^\n;]{0,160}ui\.getEmoji\(/g,
        );
        for (const m of matches) {
          forbiddenHits.push(`${path.relative(ROOT_DIR, file)}: ${m[0]}`);
        }
      }
    }
    assert.deepEqual(forbiddenHits, []);
  });

  it("T2-F3-03 [F3] ButtonBuilder .setLabel and .setEmoji boundary across plugin/ and src/interactions/", () => {
    const { ButtonBuilder, ButtonStyle } = require("discord.js");
    const ui = require(path.join(ROOT_DIR, "src/config/ui"));

    const b1 = new ButtonBuilder()
      .setCustomId("t2_btn_1")
      .setLabel("Party")
      .setEmoji(ui.parseEmoji(ui.getEmoji("ui_party")))
      .setStyle(ButtonStyle.Secondary);
    const j1 = b1.toJSON();
    assert.equal(j1.label, "Party");
    assert.ok(j1.emoji && j1.emoji.name);

    const files = [
      ...collectJsFilesRecursive(path.join(ROOT_DIR, "plugin")),
      ...collectJsFilesRecursive(path.join(ROOT_DIR, "src/interactions")),
    ];
    const badLabels = findSetLabelViolations(files);
    assert.deepEqual(
      badLabels,
      [],
      `Buttons with custom or unextracted emoji inside .setLabel:\n${badLabels.join("\n")}`,
    );
  });

  it("T2-F3-04 [F3] ID_PLACEHOLDER, null, and nonexistent keys resolve safely without placeholder leak", () => {
    const customEmojis = require(
      path.join(ROOT_DIR, "src/config/ui/customEmojis"),
    );
    const ui = require(path.join(ROOT_DIR, "src/config/ui"));

    assert.equal(
      customEmojis.isCustomEmojiConfigured("<:ui_party:ID_PLACEHOLDER>"),
      false,
    );
    assert.equal(customEmojis.getCustomEmoji(null), null);
    assert.equal(
      customEmojis.getCustomEmoji("nonexistent_key_xyz"),
      "nonexistent_key_xyz",
    );

    const party = ui.getEmoji("ui_party");
    assert.ok(party && !party.includes("ID_PLACEHOLDER"));
    const parsedParty = ui.parseEmoji(party);
    assert.ok(parsedParty && parsedParty.name);
  });

  it("T2-F3-05 [F3] Story NPC portrait path traversal returns null and unknown emotion falls back cleanly", () => {
    const visualNovelRenderer = require(
      path.join(ROOT_DIR, "src/survival/engines/visualNovelRenderer"),
    );

    assert.equal(
      visualNovelRenderer.getCharacterPortrait("../secret", "neutral"),
      null,
    );
    assert.equal(
      visualNovelRenderer.getCharacterPortrait("naura", "../evil"),
      null,
    );

    const fallbackNaura = visualNovelRenderer.getCharacterPortrait(
      "naura",
      "unknown_emotion_xyz",
    );
    assert.ok(
      fallbackNaura && fs.existsSync(fallbackNaura),
      "Unknown emotion for naura must fall back to an existing portrait",
    );
  });

  it("T2-F3-06 [F3] [R2-ASSETS] Corrupt, non-RGBA, wrong-size, and opaque-corner PNG boundary", (t) => {
    // Verify PNG validator detects all invalid synthetic boundaries first
    const truncated = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    assert.equal(inspectPng(truncated).valid, false);

    const rgbNoAlpha = createSyntheticPng({
      width: 128,
      height: 128,
      colorType: 2,
      rgba: [255, 0, 0, 255],
    });
    const parsedRgb = inspectPng(rgbNoAlpha);
    assert.equal(parsedRgb.valid, true);
    assert.equal(parsedRgb.colorType, 2);

    const opaqueRgba = createSyntheticPng({
      width: 128,
      height: 128,
      colorType: 6,
      rgba: [0, 255, 0, 255],
    });
    const parsedOpaque = inspectPng(opaqueRgba);
    assert.equal(parsedOpaque.valid, true);
    assert.equal(parsedOpaque.allCornersTransparent, false);

    const interlacedPng = createSyntheticPng({
      width: 128,
      height: 128,
      colorType: 6,
      interlace: 1,
      rgba: [0, 0, 0, 0],
    });
    const parsedInterlaced = inspectPng(interlacedPng);
    assert.equal(parsedInterlaced.valid, false);
    assert.match(parsedInterlaced.error, /interlaced/i);

    const badCrcPng = Buffer.from(opaqueRgba);
    badCrcPng[badCrcPng.length - 1] ^= 0xff;
    const parsedBadCrc = inspectPng(badCrcPng);
    assert.equal(parsedBadCrc.valid, false);
    assert.match(parsedBadCrc.error, /CRC/i);

    const report = evaluateR2Assets("all");
    if (report.state === "SKIP_BLOCKER_PENDING") {
      t.skip(
        "CANVA_BLOCKER_PENDING: 0/41 Canva R2-Assets exported yet; synthetic boundary checks verified",
      );
      return;
    }
    assert.deepEqual(
      report.invalidAssets,
      [],
      `Invalid R2-Assets detected:\n${report.invalidAssets.join("\n")}`,
    );
    assert.deepEqual(
      report.missing,
      [],
      `Missing R2-Assets:\n${report.missing.join("\n")}`,
    );
  });

  // =========================================================================
  // F4 Boundaries (6)
  // =========================================================================

  it("T2-F4-01 [F4] Invalid, negative, and empty port env values fall back safely while 0 is preserved", () => {
    const { createTestEnvironment } = require(
      path.join(ROOT_DIR, "scripts/run-isolated-tests"),
    );
    const evalEnv = (overrides) => {
      const res = require("node:child_process").spawnSync(
        process.execPath,
        [
          "-e",
          'const env=require("./src/config/env");console.log(JSON.stringify({d:env.DASHBOARD_PORT,w:env.WEBHOOK_PORT}));',
        ],
        {
          cwd: ROOT_DIR,
          env: { ...createTestEnvironment(), ...overrides },
          encoding: "utf8",
          timeout: 10000,
        },
      );
      assert.equal(res.status, 0, res.stderr);
      return JSON.parse(res.stdout.trim());
    };

    assert.deepEqual(evalEnv({ DASHBOARD_PORT: "abc", WEBHOOK_PORT: "-5" }), {
      d: 3000,
      w: 3071,
    });
    assert.deepEqual(evalEnv({ DASHBOARD_PORT: "-1", WEBHOOK_PORT: "" }), {
      d: 3000,
      w: 3071,
    });
    assert.deepEqual(
      evalEnv({ DASHBOARD_PORT: "", SERVER_PORT: "0", WEBHOOK_PORT: "0" }),
      { d: 0, w: 0 },
    );
    assert.deepEqual(
      evalEnv({ DASHBOARD_PORT: "8080", WEBHOOK_PORT: "9090" }),
      { d: 8080, w: 9090 },
    );
  });

  it("T2-F4-02 [F4] TRUST_PROXY hop count and boolean string parsing edge cases", () => {
    const { createTestEnvironment } = require(
      path.join(ROOT_DIR, "scripts/run-isolated-tests"),
    );
    const evalTrust = (val) => {
      const res = require("node:child_process").spawnSync(
        process.execPath,
        [
          "-e",
          'const env=require("./src/config/env");console.log(JSON.stringify(env.TRUST_PROXY));',
        ],
        {
          cwd: ROOT_DIR,
          env: { ...createTestEnvironment(), TRUST_PROXY: val },
          encoding: "utf8",
          timeout: 10000,
        },
      );
      assert.equal(res.status, 0, res.stderr);
      return JSON.parse(res.stdout.trim());
    };

    assert.equal(evalTrust("false"), false);
    assert.equal(evalTrust("0"), false);
    assert.equal(evalTrust("true"), true);
    assert.equal(evalTrust("1"), 1);
    assert.equal(evalTrust("2"), 2);
  });

  it("T2-F4-03 [F4] HTTPS_REDIRECT=true with TRUST_PROXY=false ignores spoofed X-Forwarded-Proto", async () => {
    const srv = await startIsolatedDashboard({
      TRUST_PROXY: "false",
      HTTPS_REDIRECT: "true",
    });
    try {
      const res = await requestHttp(srv.port, "/login", {
        headers: {
          Host: "naura.example.com",
          "X-Forwarded-Proto": "http",
        },
      });
      assert.equal(res.status, 200);
      assert.equal(res.headers["strict-transport-security"], "max-age=0");
    } finally {
      await srv.stop();
    }
  });

  it("T2-F4-04 [F4] Proxy HTTP request missing Host header does not crash server", async () => {
    const srv = await getProxyServer();
    const rawRes = await rawHttpRequestNoHost(srv.port, "/login", {
      "X-Forwarded-Proto": "http",
    });
    assert.ok(
      rawRes.status >= 200 && rawRes.status < 500,
      `Unexpected response without Host header: ${rawRes.statusLine}`,
    );
  });

  it("T2-F4-05 [F4] HTTPS_REDIRECT=true never redirects /api/health or /health to https://", async () => {
    const srv = await getProxyServer();
    const apiHealth = await requestHttp(srv.port, "/api/health", {
      headers: {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "http",
      },
    });
    assert.equal(apiHealth.status, 200);

    const health = await requestHttp(srv.port, "/health", {
      headers: {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "http",
      },
    });
    assert.equal(
      (health.headers.location || "").startsWith("https://"),
      false,
      "/health must not redirect to https://",
    );
    if (health.status === 302) {
      assert.equal(
        health.headers.location,
        "/api/health",
        "/health 302 must target /api/health",
      );
      const followed = await requestHttp(srv.port, health.headers.location, {
        headers: {
          Host: "naura.example.com",
          "X-Forwarded-Proto": "http",
        },
      });
      assert.equal(followed.status, 200);
    } else {
      assert.equal(health.status, 200);
    }
  });

  it("T2-F4-06 [F4] Repeated createDashboard() + close() cycles do not leak eventBus listeners or ports", () => {
    const probe = [
      'const db = require("./src/config/database");',
      'const eventBus = require("./src/core/eventBus");',
      'const createDashboard = require("./dashboard/server");',
      "async function main() {",
      "  await db.sequelize.sync();",
      "  const counts = [];",
      "  const ports = [];",
      "  for (let i = 0; i < 3; i++) {",
      "    const dash = createDashboard({ uptime: 10, ws: { ping: 5 }, guilds: { cache: new Map() }, user: { tag: 'Naura#0' } });",
      "    if (!dash.webServer.listening) await new Promise((r) => dash.webServer.once('listening', r));",
      "    ports.push(dash.webServer.address().port);",
      "    if (typeof dash.close !== 'function') throw new Error('close() missing');",
      "    await dash.close();",
      "    counts.push(eventBus.listenerCount('system:log'));",
      "  }",
      "  await db.sequelize.close();",
      '  console.log("__E2E_PROBE__" + JSON.stringify({ ports, counts }));',
      "}",
      "main().catch((e) => { console.error(e); process.exit(1); });",
    ].join("\n");

    const { createTestEnvironment } = require(
      path.join(ROOT_DIR, "scripts/run-isolated-tests"),
    );
    const res = require("node:child_process").spawnSync(
      process.execPath,
      ["-e", probe],
      {
        cwd: ROOT_DIR,
        env: {
          ...createTestEnvironment(),
          USE_SQLITE: "true",
          DASHBOARD_HOST: "127.0.0.1",
          DASHBOARD_PORT: "0",
          WEBHOOK_PORT: "0",
          SESSION_SECRET: "e2e-repeat-secret",
        },
        encoding: "utf8",
        timeout: 150000,
      },
    );
    assert.equal(
      res.status,
      0,
      `Repeat probe failed:\n${res.stdout}\n${res.stderr}`,
    );
    const probeLine = res.stdout
      .split(/\r?\n/)
      .find((line) => line.startsWith("__E2E_PROBE__"));
    assert.ok(probeLine, `Probe marker missing in stdout:\n${res.stdout}`);
    const data = JSON.parse(probeLine.slice("__E2E_PROBE__".length));
    for (const p of data.ports) {
      assert.ok(p > 0 && p !== 3000, `Expected ephemeral port, got ${p}`);
    }
    assert.equal(
      data.counts[2] <= data.counts[0],
      true,
      `eventBus listener leak detected: ${JSON.stringify(data.counts)}`,
    );
  });

  // =========================================================================
  // F5 Boundaries (6)
  // =========================================================================

  it("T2-F5-01 [F5] Em-dash (U+2014) prohibition across repo and acceptance suite", () => {
    const res = runCli("node", ["scripts/check-em-dash.js"], {
      cache: true,
      timeoutMs: 30000,
    });
    assert.equal(res.status, 0, res.stdout || res.stderr);

    const selfFiles = collectJsFilesRecursive(
      path.join(ROOT_DIR, "tests/e2e_acceptance"),
    );
    for (const file of selfFiles) {
      const txt = fs.readFileSync(file, "utf8");
      assert.equal(
        txt.includes("\u2014"),
        false,
        `Em-dash found in ${path.relative(ROOT_DIR, file)}`,
      );
    }
  });

  it("T2-F5-02 [F5] locales:check:strict ignores .kilo/worktrees/first-gram and exits 0", () => {
    assert.equal(
      fs.existsSync(path.join(ROOT_DIR, ".kilo/worktrees/first-gram")),
      true,
    );
    const res = runCli("npm", ["run", "locales:check:strict"], {
      cache: true,
      timeoutMs: 30000,
    });
    assert.equal(res.status, 0, res.stdout || res.stderr);
  });

  it("T2-F5-03 [F5] test:inline-scripts passes across all dashboard HTML pages", () => {
    const res = runCli("npm", ["run", "test:inline-scripts"], {
      cache: true,
      timeoutMs: 30000,
    });
    assert.equal(res.status, 0, res.stdout || res.stderr);
  });

  it("T2-F5-04 [F5] android/app/src/main/assets/ hygiene keeps MainActivity.kt, .gitignore, and 63 tracked assets intact", () => {
    const androidAssets = getGitStatusEntries("android/app/src/main/assets/");
    const deletedOrModified = androidAssets.filter(
      (e) => e.code.includes("D") || e.code.includes("M"),
    );
    assert.deepEqual(
      deletedOrModified,
      [],
      "Tracked files in android/app/src/main/assets/ must not be deleted or modified",
    );

    const androidDirty = getGitStatusEntries("android/");
    assert.ok(
      androidDirty.some((e) => e.path === "android/.gitignore"),
      "android/.gitignore modification must be preserved",
    );
    assert.ok(
      androidDirty.some(
        (e) =>
          e.path ===
          "android/app/src/main/java/com/naura/dashboard/MainActivity.kt",
      ),
      "MainActivity.kt modification must be preserved",
    );
  });

  it("T2-F5-05 [F5] commit-grouping-manifest.md handles quoted paths with spaces and special chars cleanly", () => {
    const manifestPath = path.join(
      ROOT_DIR,
      "docs/commit-grouping-manifest.md",
    );
    assert.equal(
      fs.existsSync(manifestPath),
      true,
      "docs/commit-grouping-manifest.md must exist",
    );
    const manifest = fs.readFileSync(manifestPath, "utf8");
    const dirtyWithSpaces = getGitStatusEntries().filter(
      (e) =>
        e.path.includes(" ") && !e.path.startsWith("tests/e2e_acceptance/"),
    );
    for (const entry of dirtyWithSpaces) {
      const parts = entry.path.split("/");
      const covered =
        manifest.includes(entry.path) ||
        parts.some(
          (_, idx) =>
            idx > 0 && manifest.includes(`${parts.slice(0, idx).join("/")}/`),
        );
      assert.equal(
        covered,
        true,
        `Quoted/spaced git path missing from commit manifest: "${entry.path}"`,
      );
    }
  });

  it("T2-F5-06 [F5] qris.jpg, MC_Logo.jpg, and 36 20260725 gallery originals untouched in git status", () => {
    const galleryDirty = getGitStatusEntries("assets/naura_gallery/").filter(
      (e) =>
        (e.code.includes("D") || e.code.includes("M")) &&
        e.path.includes("20260725"),
    );
    assert.deepEqual(
      galleryDirty,
      [],
      "Protected 20260725 gallery originals must not be modified or deleted",
    );

    const generalProtectedDirty = getGitStatusEntries("assets/general/").filter(
      (e) =>
        (e.code.includes("D") || e.code.includes("M")) &&
        PROTECTED_GENERAL_FILES.some((f) => e.path.endsWith(`/${f}`)),
    );
    assert.deepEqual(
      generalProtectedDirty,
      [],
      "qris.jpg and MC_Logo.jpg must not be modified or deleted",
    );

    assert.equal(PROTECTED_GALLERY_ORIGINALS.length, 36);
    for (const file of PROTECTED_GALLERY_ORIGINALS) {
      assert.equal(
        fs.existsSync(path.join(ROOT_DIR, "assets/naura_gallery", file)),
        true,
        `Missing protected original: ${file}`,
      );
    }
  });
});
