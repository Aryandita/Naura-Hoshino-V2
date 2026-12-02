/* global document */
"use strict";

const { describe, it, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const {
  startIsolatedDashboard,
  requestHttp,
} = require("./helpers/serverHarness");
const {
  VIEWPORTS,
  CORE_ROUTES,
  EXTENDED_ROUTES,
  SECONDARY_ROUTES,
  RESILIENT_SECONDARY_ROUTES,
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
  BATCH2_EMOJIS,
  NPC_5_TARGET_IDS,
  PROTECTED_GALLERY_ORIGINALS,
  PROTECTED_GENERAL_FILES,
  runCli,
  getGitStatusEntries,
  evaluateR2Assets,
  collectJsFilesRecursive,
  findSetLabelViolations,
} = require("./helpers/staticGateHelper");

describe("Tier 1: Feature Coverage (Happy Path, 30 Cases)", () => {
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
  // F1: Core Avatar, 2D Favicons, Brand Marks & Naura_Expression Safety (6)
  // =========================================================================

  it("T1-F1-01 [F1] Root avatar asset is unshadowed and served verbatim over HTTP", async () => {
    await getServer();
    const publicPlaceholder = path.join(
      ROOT_DIR,
      "dashboard/public/assets/core/avatar.png",
    );
    assert.equal(
      fs.existsSync(publicPlaceholder),
      false,
      "Stale dashboard/public/assets/core/avatar.png placeholder must be removed",
    );

    const expectedBytes = fs.readFileSync(
      path.join(ROOT_DIR, "assets/core/avatar.png"),
    );
    assert.ok(
      expectedBytes.length > 1000000,
      "Authoritative assets/core/avatar.png must be > 1 MB",
    );

    const res = await requestHttp(server.port, "/assets/core/avatar.png");
    assert.equal(res.status, 200);
    assert.match(res.headers["content-type"] || "", /image\/png/i);
    assert.notEqual(
      res.buffer.length,
      3977,
      "Must not serve stale 3,977 B placeholder",
    );
    assert.equal(
      Buffer.compare(res.buffer, expectedBytes),
      0,
      "/assets/core/avatar.png HTTP body must match assets/core/avatar.png",
    );

    const distAvatar = path.join(
      ROOT_DIR,
      "dashboard/dist/assets/core/avatar.png",
    );
    if (fs.existsSync(distAvatar)) {
      const distBytes = fs.readFileSync(distAvatar);
      assert.equal(
        Buffer.compare(distBytes, expectedBytes),
        0,
        "dashboard/dist/assets/core/avatar.png must not hold stale placeholder",
      );
    }
  });

  it("T1-F1-02 [F1] Core avatar renders cleanly across /, /profile, and /portfolio", async () => {
    await getServer();
    await getBrowser();
    const ctx = await createThemeContext(browser, "light", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();
      for (const route of ["/", "/profile", "/portfolio"]) {
        const audit = await auditPage(page, server.baseUrl, route, {
          checkTabFocus: false,
        });
        assert.equal(audit.status, 200, `${route} must return 200`);
        assert.deepEqual(audit.pageErrors, [], `${route} had page errors`);

        const avatarImgs = audit.images.filter((img) =>
          [
            "sidebarAvatar",
            "headerAvatar",
            "profileAvatar",
            "portfolioAvatar",
            "avatarImage",
          ].includes(img.id),
        );
        assert.ok(
          avatarImgs.length >= 1,
          `${route} must render core avatar image elements`,
        );
        for (const img of avatarImgs) {
          assert.equal(
            img.src.includes("naura_3d_closeup.png"),
            false,
            `${route} #${img.id} must not reference legacy naura_3d_closeup.png`,
          );
          assert.ok(
            img.complete && img.naturalWidth > 0,
            `${route} #${img.id} (${img.src}) failed to load`,
          );
        }
      }
    } finally {
      await ctx.close();
    }
  });

  it("T1-F1-03 [F1] Modern 2D anime /favicon.ico and <link rel='icon'> across key pages", async () => {
    await getServer();
    await getBrowser();
    const legacyIcon = fs.readFileSync(
      path.join(ROOT_DIR, "dashboard/public/naura_3d_closeup.png"),
    );
    const modernAvatar = fs.readFileSync(
      path.join(ROOT_DIR, "assets/discord_profile/naura_discord_avatar.png"),
    );
    const coreAvatar = fs.readFileSync(
      path.join(ROOT_DIR, "assets/core/avatar.png"),
    );

    const favRes = await requestHttp(server.port, "/favicon.ico");
    assert.equal(favRes.status, 200);
    assert.notEqual(
      Buffer.compare(favRes.buffer, legacyIcon),
      0,
      "/favicon.ico must not serve legacy naura_3d_closeup.png",
    );
    const matchesModern =
      Buffer.compare(favRes.buffer, modernAvatar) === 0 ||
      Buffer.compare(favRes.buffer, coreAvatar) === 0;
    assert.equal(
      matchesModern,
      true,
      "/favicon.ico must serve modern 2D anime PNG asset",
    );

    const ctx = await createThemeContext(browser, "light", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();
      for (const route of ["/", "/login", "/player", "/status"]) {
        const audit = await auditPage(page, server.baseUrl, route, {
          checkTabFocus: false,
        });
        assert.equal(audit.status, 200);
        assert.ok(
          audit.faviconHrefs.length >= 1,
          `${route} must declare <link rel="icon">`,
        );
        for (const href of audit.faviconHrefs) {
          assert.equal(
            href.includes("naura_3d_closeup.png"),
            false,
            `${route} <link rel="icon"> still uses legacy naura_3d_closeup.png`,
          );
        }
      }
    } finally {
      await ctx.close();
    }

    const overviewHtml = fs.readFileSync(
      path.join(ROOT_DIR, "dashboard/src/pages/overview.html"),
      "utf8",
    );
    assert.equal(
      overviewHtml.includes("naura_3d_closeup.png"),
      false,
      "overview.html must not reference naura_3d_closeup.png",
    );
  });

  it("T1-F1-04 [F1] Console brand mark and sidebar fallback modernized while preserving iconSvg('bot', 16)", async () => {
    await getServer();
    await getBrowser();
    const ctx = await createThemeContext(browser, "light", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();
      await page.goto(`${server.baseUrl}/`, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("load");

      const brandCheck = await page.evaluate(() => {
        const mark = document.querySelector(".bot-console__brand-mark");
        const img = mark ? mark.querySelector("img") : null;
        const rect = img ? img.getBoundingClientRect() : null;
        const sidebarAvatar = document.getElementById("sidebarAvatar");
        return {
          hasMark: Boolean(mark),
          hasImg: Boolean(img),
          imgSrc: img ? img.getAttribute("src") || "" : "",
          imgLoaded: Boolean(img && img.complete && img.naturalWidth > 0),
          imgW: rect ? rect.width : 0,
          imgH: rect ? rect.height : 0,
          sidebarSrc: sidebarAvatar
            ? sidebarAvatar.getAttribute("src") || ""
            : "",
        };
      });

      assert.equal(
        brandCheck.hasMark,
        true,
        ".bot-console__brand-mark missing",
      );
      assert.equal(
        brandCheck.hasImg,
        true,
        ".bot-console__brand-mark must render a 2D anime <img>",
      );
      assert.equal(brandCheck.imgLoaded, true, "Brand mark <img> must load");
      assert.ok(
        brandCheck.imgW <= 48 && brandCheck.imgH <= 48,
        `Brand mark size (${brandCheck.imgW}x${brandCheck.imgH}) must fit <= 48px`,
      );
      assert.equal(
        brandCheck.sidebarSrc.includes("naura_3d_closeup.png"),
        false,
        "Sidebar avatar must not default to naura_3d_closeup.png",
      );
    } finally {
      await ctx.close();
    }

    const lucideUrl = pathToFileURL(
      path.join(ROOT_DIR, "dashboard/src/js/icons/lucide.js"),
    ).href;
    const { iconSvg } = await import(lucideUrl);
    const botSvg = iconSvg("bot", 16);
    assert.match(botSvg, /^<svg\b/);
    assert.match(botSvg, /<\/svg>$/);
  });

  it("T1-F1-05 [F1] All 7 chat mood expressions resolve cleanly over HTTP and in DOM", async () => {
    await getServer();
    await getBrowser();
    const moods = [
      "Happy",
      "Cheers",
      "Thinking",
      "Shy",
      "Sleepy",
      "Angry",
      "Blow kiss",
    ];
    const ctx = await createThemeContext(browser, "dark", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();
      const failedRequests = [];
      page.on("response", (res) => {
        if (res.url().startsWith(server.baseUrl) && res.status() >= 400) {
          failedRequests.push(`${res.status()} ${new URL(res.url()).pathname}`);
        }
      });

      await page.goto(`${server.baseUrl}/chat`, {
        waitUntil: "domcontentloaded",
      });
      await page.waitForLoadState("load");

      for (const mood of moods) {
        const urlPath = `/assets/Naura_Expression/${encodeURIComponent(mood)}.png`;
        const loaded = await page.evaluate(async (targetSrc) => {
          const img = document.getElementById("chatMascotAvatar");
          if (!img) return { missingEl: true };
          return await new Promise((resolve) => {
            const t = setTimeout(
              () => resolve({ complete: img.complete, w: img.naturalWidth }),
              3000,
            );
            img.onload = () => {
              clearTimeout(t);
              resolve({ complete: true, w: img.naturalWidth });
            };
            img.onerror = () => {
              clearTimeout(t);
              resolve({ complete: false, w: 0 });
            };
            img.src = targetSrc;
          });
        }, urlPath);

        assert.notEqual(loaded.missingEl, true, "#chatMascotAvatar missing");
        assert.ok(
          loaded.complete && loaded.w > 0,
          `Mood expression failed to load: ${urlPath}`,
        );
      }

      assert.deepEqual(failedRequests, [], "Mood cycling caused HTTP errors");
    } finally {
      await ctx.close();
    }
  });

  it("T1-F1-06 [F1] NauraViewer 2D fallback chat flow never requests Talk.png", async () => {
    await getServer();
    await getBrowser();
    const viewerSrc = fs.readFileSync(
      path.join(ROOT_DIR, "dashboard/src/components/NauraViewer/index.js"),
      "utf8",
    );
    assert.equal(
      viewerSrc.includes('setMood("Talk"'),
      false,
      'NauraViewer/index.js must not invoke raw unmapped setMood("Talk")',
    );
    assert.equal(
      viewerSrc.includes("/assets/Naura_Expression/Talk.png"),
      false,
      "NauraViewer/index.js must not reference missing Talk.png",
    );

    const ctx = await createThemeContext(browser, "dark", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();
      const talkRequests = [];
      const httpErrors = [];
      page.on("response", (res) => {
        if (!res.url().startsWith(server.baseUrl)) return;
        const p = new URL(res.url()).pathname;
        if (p.toLowerCase().includes("talk.png")) {
          talkRequests.push(`${res.status()} ${p}`);
        }
        if (res.status() >= 400) {
          httpErrors.push(`${res.status()} ${p}`);
        }
      });

      await page.route("**/api/ai/companion/chat", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            reply: "Halo! Naura siap membantu.",
            mood: "Happy",
            tier: "free",
          }),
        });
      });

      await page.goto(`${server.baseUrl}/chat`, {
        waitUntil: "domcontentloaded",
      });
      await page.waitForLoadState("load");
      await page.fill("#chatInput", "Halo Naura");
      await page.click("#btnSendChat");
      await page.waitForTimeout(800);

      assert.deepEqual(talkRequests, [], "Talk.png must never be requested");
      assert.deepEqual(httpErrors, [], "Chat flow triggered HTTP >= 400");
    } finally {
      await ctx.close();
    }
  });

  // =========================================================================
  // F2: Banners, Curated naura_gallery Strips & Dual-Theme Responsive UI (6)
  // =========================================================================

  it("T1-F2-01 [F2] /login integrates naura_discord_banner.png cleanly in light and dark themes", async () => {
    await getServer();
    await getBrowser();
    for (const theme of ["light", "dark"]) {
      const ctx = await createThemeContext(browser, theme, VIEWPORTS.desktop);
      try {
        const page = await ctx.newPage();
        const audit = await auditPage(
          page,
          server.baseUrl,
          "/login?redirect=/profile",
        );
        assert.equal(audit.status, 200);
        assert.deepEqual(audit.pageErrors, []);
        assert.deepEqual(audit.httpErrors, []);
        assert.ok(audit.overflowPx <= 2, `/login (${theme}) overflowed`);

        const bannerImg = audit.images.find(
          (i) =>
            i.src.includes("naura_discord_banner.png") ||
            i.currentSrc.includes("naura_discord_banner.png"),
        );
        const bannerCss = audit.cssBgUrls.some((u) =>
          u.includes("naura_discord_banner.png"),
        );
        assert.ok(
          (bannerImg && bannerImg.complete && bannerImg.naturalWidth > 0) ||
            bannerCss,
          `/login (${theme}) must display naura_discord_banner.png`,
        );

        const ctaVisible = await page.isVisible('a[href="/auth/discord"]');
        assert.equal(ctaVisible, true, "Discord login CTA must be visible");
      } finally {
        await ctx.close();
      }
    }
  });

  it("T1-F2-02 [F2] / hero integrates naura_discord_banner.png with greeting and quick actions", async () => {
    await getServer();
    await getBrowser();
    for (const theme of ["light", "dark"]) {
      const ctx = await createThemeContext(browser, theme, VIEWPORTS.desktop);
      try {
        const page = await ctx.newPage();
        const audit = await auditPage(page, server.baseUrl, "/");
        assert.equal(audit.status, 200);
        assert.equal(audit.rootTheme, theme);
        assert.deepEqual(audit.pageErrors, []);
        assert.deepEqual(audit.httpErrors, []);
        assert.ok(audit.overflowPx <= 2);

        const bannerImg = audit.images.find(
          (i) =>
            i.src.includes("naura_discord_banner.png") ||
            i.currentSrc.includes("naura_discord_banner.png"),
        );
        const bannerCss = audit.cssBgUrls.some((u) =>
          u.includes("naura_discord_banner.png"),
        );
        assert.ok(
          (bannerImg && bannerImg.complete && bannerImg.naturalWidth > 0) ||
            bannerCss,
          `/ (${theme}) hero must display naura_discord_banner.png`,
        );

        const quickActionsCount = await page.evaluate(
          () => document.querySelectorAll("main a[href]").length,
        );
        assert.ok(
          quickActionsCount >= 3,
          `Expected >= 3 quick action links on /, got ${quickActionsCount}`,
        );
      } finally {
        await ctx.close();
      }
    }
  });

  it("T1-F2-03 [F2] Feature banners from assets/general/ load on all 6 feature/community pages", async () => {
    await getServer();
    await getBrowser();
    const ctx = await createThemeContext(browser, "light", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();
      for (const route of FEATURE_BANNER_ROUTES) {
        const audit = await auditPage(page, server.baseUrl, route);
        assert.equal(audit.status, 200, `${route} failed status`);
        assert.deepEqual(audit.httpErrors, [], `${route} had HTTP >= 400`);

        const generalImgs = audit.images.filter(
          (i) =>
            i.src.includes("/assets/general/") ||
            i.currentSrc.includes("/assets/general/"),
        );
        const generalCss = audit.cssBgUrls.filter((u) =>
          u.includes("/assets/general/"),
        );
        assert.ok(
          generalImgs.some((i) => i.complete && i.naturalWidth > 0) ||
            generalCss.length > 0,
          `${route} must display a themed /assets/general/ banner`,
        );
      }
    } finally {
      await ctx.close();
    }
  });

  it("T1-F2-04 [F2] Curated loading='lazy' naura_gallery strips resolve cleanly on 6 pages", async () => {
    await getServer();
    await getBrowser();
    const ctx = await createThemeContext(browser, "light", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();
      for (const route of FEATURE_BANNER_ROUTES) {
        const audit = await auditPage(page, server.baseUrl, route, {
          scrollLazyImages: true,
        });
        assert.equal(audit.status, 200, `${route} failed status`);
        assert.deepEqual(audit.httpErrors, [], `${route} had HTTP >= 400`);

        const galleryImgs = audit.images.filter(
          (i) =>
            i.src.includes("/assets/naura_gallery/") ||
            i.currentSrc.includes("/assets/naura_gallery/"),
        );
        assert.ok(
          galleryImgs.length >= 2,
          `${route} must include >= 2 curated naura_gallery images, got ${galleryImgs.length}`,
        );
        for (const img of galleryImgs) {
          assert.equal(
            img.loading,
            "lazy",
            `${route} gallery image ${img.src} must specify loading="lazy"`,
          );
          assert.ok(
            img.complete && img.naturalWidth > 0,
            `${route} gallery image ${img.src} failed to load after scroll`,
          );
        }
      }
    } finally {
      await ctx.close();
    }
  });

  it("T1-F2-05 [F2] DESIGN.md dual-theme contrast and runtime cleanliness across showcase pages", async () => {
    await getServer();
    await getBrowser();
    const targetRoutes = [
      "/login?redirect=/profile",
      "/",
      ...FEATURE_BANNER_ROUTES,
    ];
    for (const theme of ["light", "dark"]) {
      const ctx = await createThemeContext(browser, theme, VIEWPORTS.desktop);
      try {
        const page = await ctx.newPage();
        for (const route of targetRoutes) {
          const audit = await auditPage(page, server.baseUrl, route, {
            scrollLazyImages: true,
          });
          assert.equal(audit.status, 200, `${route} (${theme}) HTTP != 200`);
          assert.equal(
            audit.rootTheme,
            theme,
            `${route} data-theme expected ${theme}, got ${audit.rootTheme}`,
          );
          assert.deepEqual(
            audit.pageErrors,
            [],
            `${route} (${theme}) pageerror`,
          );
          assert.deepEqual(
            audit.httpErrors,
            [],
            `${route} (${theme}) HTTP error`,
          );
          const bodyFg = parseCssColor(audit.contrastSample.bodyColor);
          const bodyBg = parseCssColor(audit.contrastSample.bodyBg);
          assert.ok(
            bodyFg && bodyFg.a > 0,
            `${route} (${theme}) body text color invalid/transparent: ${audit.contrastSample.bodyColor}`,
          );
          assert.ok(
            bodyBg && bodyBg.a > 0,
            `${route} (${theme}) body background transparent/invalid: ${audit.contrastSample.bodyBg}`,
          );
          const bodyContrast = contrastRatio(
            audit.contrastSample.bodyColor,
            audit.contrastSample.effectiveBodyBg || audit.contrastSample.bodyBg,
          );
          assert.ok(
            bodyContrast !== null && bodyContrast >= 4.5,
            `${route} (${theme}) body WCAG contrast=${bodyContrast ? bodyContrast.toFixed(2) : "null"} < 4.5 (${audit.contrastSample.bodyColor} on ${audit.contrastSample.bodyBg})`,
          );
          const brokenVisible = audit.images.filter(
            (i) => i.visible && i.src && (!i.complete || i.naturalWidth === 0),
          );
          assert.deepEqual(
            brokenVisible,
            [],
            `${route} (${theme}) has broken visible images`,
          );
        }
      } finally {
        await ctx.close();
      }
    }
  });

  it("T1-F2-06 [F2] Built dashboard/dist parity and programmatic multi-route visual gate", async () => {
    await getServer();
    await getBrowser();
    if (process.env.RUN_DASHBOARD_BUILD === "1") {
      const buildRes = runCli("npm", ["run", "build"], { timeoutMs: 120000 });
      assert.equal(
        buildRes.status,
        0,
        `npm run build failed:\n${buildRes.stderr || buildRes.stdout}`,
      );
    }

    const markerPath = path.join(
      ROOT_DIR,
      "dashboard/dist/.naura-build-complete",
    );
    assert.equal(
      fs.existsSync(markerPath),
      true,
      "dashboard/dist/.naura-build-complete must exist",
    );

    const allRoutes = [
      ...CORE_ROUTES,
      ...EXTENDED_ROUTES,
      ...SECONDARY_ROUTES,
      ...RESILIENT_SECONDARY_ROUTES,
    ];

    for (const theme of ["light", "dark"]) {
      const ctx = await createThemeContext(browser, theme, VIEWPORTS.desktop);
      try {
        const page = await ctx.newPage();
        for (const entry of allRoutes) {
          const audit = await auditPage(page, server.baseUrl, entry.route, {
            allowedHttpErrors: entry.allowedHttpErrors,
            takeScreenshot:
              entry.route === "/" || entry.route === "/login?redirect=/profile",
          });
          assert.equal(audit.status, 200, `${entry.route} (${theme}) status`);
          assert.equal(audit.hasMain, true, `${entry.route} missing <main>`);
          assert.equal(audit.rootTheme, theme, `${entry.route} theme mismatch`);
          assert.ok(
            audit.overflowPx <= 2,
            `${entry.route} (${theme}) overflowPx=${audit.overflowPx}`,
          );
          assert.deepEqual(
            audit.clippedButtons,
            [],
            `${entry.route} (${theme}) clipped buttons`,
          );
          assert.deepEqual(
            audit.pageErrors,
            [],
            `${entry.route} (${theme}) pageErrors`,
          );
          assert.deepEqual(
            audit.httpErrors,
            [],
            `${entry.route} (${theme}) httpErrors`,
          );
          assert.equal(
            audit.tabFocused,
            true,
            `${entry.route} (${theme}) Tab focus failed`,
          );
          if (
            entry.route === "/" ||
            entry.route === "/login?redirect=/profile"
          ) {
            assert.ok(
              audit.screenshotBytes > 1000,
              `${entry.route} (${theme}) expected screenshotBytes > 1000, got ${audit.screenshotBytes}`,
            );
          }
        }
      } finally {
        await ctx.close();
      }
    }
  });

  // =========================================================================
  // F3: Batch-2 Emojis (158->176), Safe Refactor & 5 Story NPCs (53/53) (6)
  // =========================================================================

  it("T1-F3-01 [F3] Registry counts reach 203 while preserving 67 core keys and manifest parity", () => {
    const customEmojis = require(
      path.join(ROOT_DIR, "src/config/ui/customEmojis.js"),
    );
    const templateEmojis = require(
      path.join(ROOT_DIR, "src/config/ui/customEmojis.template.js"),
    );
    const manifest = JSON.parse(
      fs.readFileSync(
        path.join(ROOT_DIR, "assets/emojis/naura_custom/manifest.json"),
        "utf8",
      ),
    );

    assert.equal(Object.keys(customEmojis.customEmojis).length, 67);
    assert.equal(Object.keys(customEmojis.fallbackEmojis).length, 67);
    assert.equal(
      Object.keys(customEmojis.unicodeReplacementEmojis).length,
      136,
    );
    assert.equal(
      Object.keys(customEmojis.unicodeReplacementFallbacks).length,
      136,
    );
    assert.equal(
      Object.keys(customEmojis.customEmojis).length +
        Object.keys(customEmojis.unicodeReplacementEmojis).length,
      203,
    );

    assert.equal(Object.keys(templateEmojis.customEmojis).length, 67);
    assert.equal(
      Object.keys(templateEmojis.unicodeReplacementEmojis).length,
      136,
    );
    assert.equal(manifest.total, 67);
    assert.equal(manifest.emojis.length, 67);
  });

  it("T1-F3-02 [F3] All 18 Batch-2 emoji keys resolve cleanly via ui.getEmoji and ui.parseEmoji", () => {
    const ui = require(path.join(ROOT_DIR, "src/config/ui"));
    for (const item of BATCH2_EMOJIS) {
      const resolved = ui.getEmoji(item.key);
      assert.ok(
        resolved && typeof resolved === "string",
        `ui.getEmoji("${item.key}") returned empty`,
      );
      assert.equal(
        resolved.includes("ID_PLACEHOLDER"),
        false,
        `ID_PLACEHOLDER leaked for ${item.key}`,
      );
      const validTagOrFallback =
        new RegExp(`^<a?:${item.key}:\\d{17,20}>$`).test(resolved) ||
        resolved === item.fallback;
      assert.equal(
        validTagOrFallback,
        true,
        `ui.getEmoji("${item.key}") returned unexpected "${resolved}"`,
      );

      const parsed = ui.parseEmoji(resolved);
      assert.ok(parsed && parsed.name, `ui.parseEmoji failed for ${item.key}`);
    }
  });

  it("T1-F3-03 [F3] docs/CUSTOM_EMOJI_LIST.md documents all 203 icons including 18 Batch-2 keys", () => {
    const docPath = path.join(ROOT_DIR, "docs/CUSTOM_EMOJI_LIST.md");
    const docText = fs.readFileSync(docPath, "utf8");
    assert.equal(
      docText.includes("\u2014"),
      false,
      "docs/CUSTOM_EMOJI_LIST.md must not contain em-dash",
    );
    assert.match(docText, /\b203\b/, "CUSTOM_EMOJI_LIST.md must mention 203");
    for (const item of BATCH2_EMOJIS) {
      assert.ok(
        docText.includes(item.key),
        `docs/CUSTOM_EMOJI_LIST.md missing Batch-2 key: ${item.key}`,
      );
    }
  });

  it("T1-F3-04 [F3] Button .setLabel emoji extraction and .setEmoji(ui.parseEmoji(...)) safety", () => {
    const { ButtonBuilder, ButtonStyle } = require("discord.js");
    const ui = require(path.join(ROOT_DIR, "src/config/ui"));

    const sampleBtn = new ButtonBuilder()
      .setCustomId("e2e_batch2_sample")
      .setLabel("Open Shop")
      .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cart")))
      .setStyle(ButtonStyle.Primary);
    const json = sampleBtn.toJSON();
    assert.equal(json.label, "Open Shop");
    assert.ok(json.emoji && json.emoji.name);

    const targets = [
      ...collectJsFilesRecursive(path.join(ROOT_DIR, "plugin")),
      ...collectJsFilesRecursive(path.join(ROOT_DIR, "src/interactions")),
    ];
    const violations = findSetLabelViolations(targets);
    assert.deepEqual(
      violations,
      [],
      `Unsafe .setLabel emojis:\n${violations.join("\n")}`,
    );
  });

  it("T1-F3-05 [F3] [R2-ASSETS] 18 Batch-2 PNG masters (512x512) and Discord uploadables (128x128)", (t) => {
    const report = evaluateR2Assets("emojis");
    if (report.state === "SKIP_BLOCKER_PENDING") {
      t.skip(
        "CANVA_BLOCKER_PENDING: 0/36 Batch-2 emoji PNGs exported yet; set REQUIRE_CANVA_ASSETS=1 for strict gate",
      );
      return;
    }
    assert.deepEqual(
      report.invalidAssets,
      [],
      `Invalid Batch-2 emoji PNGs:\n${report.invalidAssets.join("\n")}`,
    );
    assert.deepEqual(
      report.missing,
      [],
      `Missing Batch-2 emoji PNGs:\n${report.missing.join("\n")}`,
    );
    assert.equal(report.state, "PASS");
  });

  it("T1-F3-06 [F3] [R2-ASSETS] 53/53 Story NPC portrait resolution and 5 new 1024x1024 RGBA portraits", async (t) => {
    const report = evaluateR2Assets("npcs");
    if (report.state === "SKIP_BLOCKER_PENDING") {
      t.skip(
        "CANVA_BLOCKER_PENDING: 0/5 new Story NPC portraits exported yet; set REQUIRE_CANVA_ASSETS=1 for strict gate",
      );
      return;
    }
    assert.deepEqual(
      report.invalidAssets,
      [],
      `Invalid Story NPC portraits:\n${report.invalidAssets.join("\n")}`,
    );
    assert.deepEqual(
      report.missing,
      [],
      `Missing Story NPC portraits:\n${report.missing.join("\n")}`,
    );

    const npcs = require(path.join(ROOT_DIR, "src/survival/data/npcs"));
    const visualNovelRenderer = require(
      path.join(ROOT_DIR, "src/survival/engines/visualNovelRenderer"),
    );

    const allIds = new Set([...Object.keys(npcs), ...NPC_5_TARGET_IDS]);
    assert.equal(allIds.size, 53, "Expected 53 total Story NPC IDs");
    for (const id of allIds) {
      const resolved = visualNovelRenderer.getCharacterPortrait(id, "neutral");
      assert.ok(
        resolved && fs.existsSync(resolved),
        `Story NPC portrait missing for "${id}"`,
      );
    }

    const scene = await visualNovelRenderer.renderScene({
      characterId: "dimas",
      characterEmotion: "neutral",
      speakerName: "Dimas",
      dialogText: "Selamat datang di Desa Sukamaju.",
    });
    assert.ok(scene && Array.isArray(scene.files) && scene.files.length >= 1);
  });

  // =========================================================================
  // F4: Ephemeral Port 0, HTTPS Reverse Proxy & Clean Shutdown (6)
  // =========================================================================

  it("T1-F4-01 [F4] env.js preserves 0 for DASHBOARD_PORT=0, SERVER_PORT=0, and WEBHOOK_PORT=0", () => {
    const script = [
      'const env = require("./src/config/env");',
      "console.log(JSON.stringify({ d: env.DASHBOARD_PORT, w: env.WEBHOOK_PORT }));",
    ].join(" ");

    const r1 = runCli("node", ["-e", script], { isolatedEnv: true });
    assert.equal(r1.status, 0);

    const checkWithEnv = (overrides) => {
      const childRes = require("node:child_process").spawnSync(
        process.execPath,
        ["-e", script],
        {
          cwd: ROOT_DIR,
          env: {
            ...require(
              path.join(ROOT_DIR, "scripts/run-isolated-tests"),
            ).createTestEnvironment(),
            ...overrides,
          },
          encoding: "utf8",
          timeout: 10000,
        },
      );
      assert.equal(childRes.status, 0, childRes.stderr);
      return JSON.parse(childRes.stdout.trim());
    };

    const resDirect = checkWithEnv({ DASHBOARD_PORT: "0", WEBHOOK_PORT: "0" });
    assert.equal(resDirect.d, 0, "DASHBOARD_PORT=0 must resolve to 0");
    assert.equal(resDirect.w, 0, "WEBHOOK_PORT=0 must resolve to 0");

    const resServerPort = checkWithEnv({ SERVER_PORT: "0", WEBHOOK_PORT: "0" });
    assert.equal(resServerPort.d, 0, "SERVER_PORT=0 must resolve to 0");
  });

  it("T1-F4-02 [F4] Direct HTTP mode binds ephemeral port != 3000 and sets HSTS max-age=0", async () => {
    await getServer();
    assert.notEqual(
      server.port,
      3000,
      "DASHBOARD_PORT=0 must bind ephemeral port, not fallback 3000",
    );
    assert.equal(server.envDashboardPort, 0);

    const health = await requestHttp(server.port, "/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.headers["strict-transport-security"], "max-age=0");

    const login = await requestHttp(server.port, "/login");
    assert.equal(login.status, 200);
  });

  it("T1-F4-03 [F4] Proxy HTTP request redirects 301 to HTTPS when TRUST_PROXY=1 and HTTPS_REDIRECT=true", async () => {
    const pSrv = await getProxyServer();
    assert.equal(pSrv.trustProxy, 1);
    const res = await requestHttp(pSrv.port, "/login", {
      headers: {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "http",
      },
    });
    assert.equal(res.status, 301);
    assert.equal(res.headers.location, "https://naura.example.com/login");
  });

  it("T1-F4-04 [F4] Proxy HTTPS enforces HSTS max-age=31536000 and excludes /api/health from 301", async () => {
    const pSrv = await getProxyServer();
    const healthHttp = await requestHttp(pSrv.port, "/api/health", {
      headers: {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "http",
      },
    });
    assert.equal(healthHttp.status, 200);

    const healthHttps = await requestHttp(pSrv.port, "/api/health", {
      headers: {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "https",
      },
    });
    assert.equal(healthHttps.status, 200);
    assert.match(
      healthHttps.headers["strict-transport-security"] || "",
      /max-age=31536000/,
    );
  });

  it("T1-F4-05 [F4] dashboard/serverHttpsConfig.test.js passes and exits 0 promptly", () => {
    const res = runCli(
      "node",
      ["scripts/run-isolated-tests.js", "dashboard/serverHttpsConfig.test.js"],
      { timeoutMs: 30000 },
    );
    assert.equal(
      res.timedOut,
      false,
      "serverHttpsConfig.test.js timed out (handle leak / double listen)",
    );
    assert.equal(
      res.status,
      0,
      `serverHttpsConfig.test.js failed:\n${res.stdout}\n${res.stderr}`,
    );
    assert.ok(
      res.durationMs < 25000,
      `Expected fast exit < 25s, took ${res.durationMs}ms`,
    );
  });

  it("T1-F4-06 [F4] Webhook server honors WEBHOOK_PORT=0 and createDashboard().close() drains event loop", () => {
    const probeScript = [
      'const db = require("./src/config/database");',
      'const createDashboard = require("./dashboard/server");',
      "async function run() {",
      "  await db.sequelize.sync();",
      "  const dash = createDashboard({ uptime: 100, ws: { ping: 5 }, guilds: { cache: new Map() }, user: { tag: 'Naura#0' } });",
      "  if (!dash.webServer.listening) await new Promise((r) => dash.webServer.once('listening', r));",
      "  const wp = dash.webServer.address().port;",
      "  const whp = dash.webhookServer && dash.webhookServer.address ? dash.webhookServer.address().port : null;",
      "  if (typeof dash.close !== 'function') throw new Error('dash.close missing');",
      "  await dash.close();",
      "  await db.sequelize.close();",
      '  console.log("__E2E_PROBE__" + JSON.stringify({ wp, whp }));',
      "}",
      "run().catch((e) => { console.error(e); process.exit(1); });",
    ].join("\n");

    const { createTestEnvironment } = require(
      path.join(ROOT_DIR, "scripts/run-isolated-tests"),
    );
    const res = require("node:child_process").spawnSync(
      process.execPath,
      ["-e", probeScript],
      {
        cwd: ROOT_DIR,
        env: {
          ...createTestEnvironment(),
          USE_SQLITE: "true",
          DASHBOARD_HOST: "127.0.0.1",
          DASHBOARD_PORT: "0",
          WEBHOOK_PORT: "0",
          SESSION_SECRET: "e2e-probe-secret",
        },
        encoding: "utf8",
        timeout: 150000,
      },
    );

    assert.equal(
      Boolean(res.error && res.error.code === "ETIMEDOUT"),
      false,
      "Node process did not exit after dash.close() (lingering handle leak)",
    );
    assert.equal(res.status, 0, `Probe failed:\n${res.stdout}\n${res.stderr}`);
    const probeLine = res.stdout
      .split(/\r?\n/)
      .find((line) => line.startsWith("__E2E_PROBE__"));
    assert.ok(probeLine, `Probe marker missing in stdout:\n${res.stdout}`);
    const out = JSON.parse(probeLine.slice("__E2E_PROBE__".length));
    assert.ok(
      out.wp > 0 && out.wp !== 3000,
      `Expected ephemeral web port, got ${out.wp}`,
    );
    assert.ok(
      out.whp && out.whp > 0 && out.whp !== 3071,
      `Expected ephemeral webhook port != 3071, got ${out.whp}`,
    );
  });

  // =========================================================================
  // F5: ESLint 0/0, Static Gates, Android Hygiene, Protected Files & Manifest (6)
  // =========================================================================

  it("T1-F5-01 [F5] npm run lint reports 0 errors and 0 warnings", () => {
    const res = runCli("npm", ["run", "lint"], {
      cache: true,
      timeoutMs: 120000,
    });
    assert.equal(
      res.status,
      0,
      `npm run lint failed:\n${res.stdout}\n${res.stderr}`,
    );
    assert.doesNotMatch(
      `${res.stdout}\n${res.stderr}`,
      /\b\d+\s+warnings?\b/i,
      `ESLint still reported warnings:\n${res.stdout}`,
    );
  });

  it("T1-F5-02 [F5] Android untracked compiled assets removed cleanly while preserving tracked files", () => {
    const untracked = getGitStatusEntries(
      "android/app/src/main/assets/",
    ).filter((e) => e.code === "??");
    assert.deepEqual(
      untracked,
      [],
      `Untracked files remain in android/app/src/main/assets/ (${untracked.length})`,
    );

    const lsAssets = runCli(
      "git",
      ["ls-files", "android/app/src/main/assets/"],
      { timeoutMs: 15000 },
    );
    assert.equal(lsAssets.status, 0);
    const trackedCount = lsAssets.stdout
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0).length;
    assert.equal(trackedCount, 63, "Expected 63 tracked android asset files");

    assert.equal(
      fs.existsSync(
        path.join(
          ROOT_DIR,
          "android/app/src/main/java/com/naura/dashboard/MainActivity.kt",
        ),
      ),
      true,
    );
    assert.equal(
      fs.existsSync(path.join(ROOT_DIR, "android/.gitignore")),
      true,
    );
  });

  it("T1-F5-03 [F5] All 7 static QA parity gates exit 0", () => {
    const gates = [
      {
        name: "locales:check:strict",
        cmd: "npm",
        args: ["run", "locales:check:strict"],
      },
      {
        name: "check-em-dash.js",
        cmd: "node",
        args: ["scripts/check-em-dash.js"],
      },
      {
        name: "check-version-parity.js",
        cmd: "node",
        args: ["scripts/check-version-parity.js"],
      },
      { name: "test:requires", cmd: "npm", args: ["run", "test:requires"] },
      {
        name: "test:inline-scripts",
        cmd: "npm",
        args: ["run", "test:inline-scripts"],
      },
      { name: "test:secrets", cmd: "npm", args: ["run", "test:secrets"] },
      { name: "verify:drift", cmd: "npm", args: ["run", "verify:drift"] },
    ];
    for (const gate of gates) {
      const res = runCli(gate.cmd, gate.args, {
        cache: true,
        timeoutMs: 60000,
      });
      assert.equal(
        res.status,
        0,
        `Static gate ${gate.name} failed:\n${res.stdout}\n${res.stderr}`,
      );
    }
  });

  it("T1-F5-04 [F5] Protected 36 gallery originals, qris.jpg, MC_Logo.jpg, and .kilo/worktrees/first-gram/ preserved", () => {
    for (const name of PROTECTED_GALLERY_ORIGINALS) {
      const fp = path.join(ROOT_DIR, "assets/naura_gallery", name);
      assert.equal(
        fs.existsSync(fp),
        true,
        `Missing protected gallery: ${name}`,
      );
      assert.ok(fs.statSync(fp).size > 0, `Empty protected gallery: ${name}`);
    }
    for (const name of PROTECTED_GENERAL_FILES) {
      const fp = path.join(ROOT_DIR, "assets/general", name);
      assert.equal(
        fs.existsSync(fp),
        true,
        `Missing protected general: ${name}`,
      );
      assert.ok(fs.statSync(fp).size > 0, `Empty protected general: ${name}`);
    }
    assert.equal(
      fs.existsSync(path.join(ROOT_DIR, ".kilo/worktrees/first-gram")),
      true,
      ".kilo/worktrees/first-gram/ must be preserved",
    );
  });

  it("T1-F5-05 [F5] docs/commit-grouping-manifest.md maps dirty tree into 5 thematic commits with zero em-dashes", () => {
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
    assert.equal(
      manifest.includes("\u2014"),
      false,
      "Manifest contains em-dash",
    );

    const commitHeadings = manifest.match(/^##+\s+Commit\s+[1-5]\b/gim) || [];
    assert.equal(
      commitHeadings.length,
      5,
      `Expected 5 commit group sections in manifest, found ${commitHeadings.length}`,
    );

    const staged = runCli("git", ["diff", "--cached", "--name-only"]);
    assert.equal(staged.status, 0);
    assert.equal(
      staged.stdout.trim(),
      "",
      "Working tree must remain uncommitted/unstaged for user review",
    );

    const dirtyEntries = getGitStatusEntries().filter(
      (e) =>
        !e.path.startsWith("tests/e2e_acceptance/") &&
        e.path !== "docs/commit-grouping-manifest.md",
    );
    const unmapped = dirtyEntries
      .map((e) => e.path)
      .filter((p) => {
        if (manifest.includes(p)) return false;
        const parts = p.split("/");
        for (let i = 1; i < parts.length; i++) {
          const dirPrefix = `${parts.slice(0, i).join("/")}/`;
          if (manifest.includes(dirPrefix)) return false;
        }
        return true;
      });
    assert.deepEqual(
      unmapped,
      [],
      `Unmapped dirty paths in manifest:\n${unmapped.slice(0, 20).join("\n")}`,
    );
  });

  it("T1-F5-06 [F5] scripts/verify-custom-emojis.js passes 8/8 checks within 90s", () => {
    const res = runCli("node", ["scripts/verify-custom-emojis.js"], {
      cache: true,
      timeoutMs: 90000,
    });
    assert.equal(res.timedOut, false, "verify-custom-emojis.js timed out");
    assert.equal(
      res.status,
      0,
      `verify-custom-emojis.js failed:\n${res.stdout}\n${res.stderr}`,
    );
    assert.match(res.stdout, /8\/8/);
  });
});
