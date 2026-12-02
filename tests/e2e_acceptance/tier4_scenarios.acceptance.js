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
  CORE_ROUTES,
  EXTENDED_ROUTES,
  SECONDARY_ROUTES,
  RESILIENT_SECONDARY_ROUTES,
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
  evaluateR2Assets,
  inspectPluginSlashDescriptions,
} = require("./helpers/staticGateHelper");

describe("Tier 4: Real-World Application Scenarios (6 End-to-End Workflows)", () => {
  let server = null;
  let browser = null;

  async function getServer() {
    if (!server) server = await startIsolatedDashboard();
    return server;
  }

  async function getBrowser() {
    if (!browser) browser = await launchBrowser();
    return browser;
  }

  after(async () => {
    await closeBrowser(browser);
    if (server) await server.stop();
  });

  it("T4-01 [F1] [F2] Unauthenticated Visitor Discovery & Login Flow (/, /login, /tickets, /music)", async () => {
    await getServer();
    await getBrowser();
    for (const vp of [VIEWPORTS.mobile, VIEWPORTS.desktop]) {
      const ctx = await createThemeContext(browser, "light", vp);
      try {
        const page = await ctx.newPage();

        const homeAudit = await auditPage(page, server.baseUrl, "/");
        assert.equal(homeAudit.status, 200);
        assert.equal(homeAudit.rootTheme, "light");
        assert.ok(homeAudit.overflowPx <= 2);
        assert.deepEqual(homeAudit.clippedButtons, []);
        assert.deepEqual(homeAudit.httpErrors, []);
        assert.deepEqual(homeAudit.pageErrors, []);
        assert.equal(
          homeAudit.htmlSnapshot.includes("naura_3d_closeup.png"),
          false,
        );

        const loginAudit = await auditPage(
          page,
          server.baseUrl,
          "/login?redirect=/profile",
        );
        assert.equal(loginAudit.status, 200);
        assert.ok(loginAudit.overflowPx <= 2);
        assert.deepEqual(loginAudit.httpErrors, []);
        assert.equal(
          loginAudit.images.some(
            (i) =>
              i.src.includes("naura_discord_banner.png") &&
              i.complete &&
              i.naturalWidth > 0,
          ) ||
            loginAudit.cssBgUrls.some((u) =>
              u.includes("naura_discord_banner.png"),
            ),
          true,
          "/login must render naura_discord_banner.png",
        );

        const hasDiscordAndTrophy = await page.evaluate(() => {
          const discord = document.querySelector('a[href="/auth/discord"]');
          const trophy = document.querySelector('a[href="/achievements"]');
          return {
            hasDiscord: Boolean(discord),
            hasTrophy: Boolean(trophy),
          };
        });
        assert.equal(hasDiscordAndTrophy.hasDiscord, true);
        assert.equal(hasDiscordAndTrophy.hasTrophy, true);

        // Toggle theme on / and verify dark mode persists
        await page.goto(`${server.baseUrl}/`, {
          waitUntil: "domcontentloaded",
        });
        await page.waitForLoadState("load");
        await page.click("#themeDarkLightToggle");
        const newTheme = await page.evaluate(() =>
          document.documentElement.getAttribute("data-theme"),
        );
        assert.equal(newTheme, "dark");

        // Guest-preview routes return HTTP 200 HTML without forced redirect
        for (const guestRoute of ["/tickets", "/music"]) {
          const guestAudit = await auditPage(page, server.baseUrl, guestRoute);
          assert.equal(guestAudit.status, 200);
          assert.equal(guestAudit.hasMain, true);
          assert.ok(guestAudit.overflowPx <= 2);
          assert.deepEqual(guestAudit.httpErrors, []);
        }
      } finally {
        await ctx.close();
      }
    }
  });

  it("T4-02 [F1] [F2] Community & Feature Showcase Exploration across 8 interactive routes", async () => {
    await getServer();
    await getBrowser();
    const ctx = await createThemeContext(browser, "dark", VIEWPORTS.desktop);
    try {
      const page = await ctx.newPage();

      for (const route of FEATURE_BANNER_ROUTES) {
        const audit = await auditPage(page, server.baseUrl, route, {
          scrollLazyImages: true,
        });
        assert.equal(audit.status, 200, `${route} status`);
        assert.equal(audit.rootTheme, "dark", `${route} theme`);
        assert.ok(audit.overflowPx <= 2, `${route} overflow`);
        assert.deepEqual(audit.httpErrors, [], `${route} HTTP errors`);
        assert.deepEqual(audit.pageErrors, [], `${route} page errors`);

        const bannerOk =
          audit.images.some(
            (i) =>
              i.src.includes("/assets/general/") &&
              i.complete &&
              i.naturalWidth > 0,
          ) || audit.cssBgUrls.some((u) => u.includes("/assets/general/"));
        assert.equal(bannerOk, true, `${route} missing general banner`);

        const galleryImgs = audit.images.filter((i) =>
          i.src.includes("/assets/naura_gallery/"),
        );
        assert.ok(galleryImgs.length >= 2, `${route} missing gallery strip`);
        for (const img of galleryImgs) {
          assert.ok(
            img.complete && img.naturalWidth > 0,
            `${route} lazy gallery failed: ${img.src}`,
          );
        }
      }

      // Explore /player and verify avatar & artwork never fall back to naura_3d_closeup.png
      const playerAudit = await auditPage(page, server.baseUrl, "/player");
      assert.equal(playerAudit.status, 200);
      assert.equal(
        playerAudit.htmlSnapshot.includes("naura_3d_closeup.png"),
        false,
        "/player still references naura_3d_closeup.png",
      );

      // Explore /chat, cycle Blow kiss, send chat message, verify zero Talk.png requests
      const chatHttpErrors = [];
      const onChatRes = (res) => {
        if (res.url().startsWith(server.baseUrl) && res.status() >= 400) {
          chatHttpErrors.push(`${res.status()} ${new URL(res.url()).pathname}`);
        }
      };
      page.on("response", onChatRes);
      try {
        await page.route("**/api/ai/companion/chat", async (route) => {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              reply: "Halo! Selamat datang di Naura OS.",
              mood: "Blow kiss",
              tier: "free",
            }),
          });
        });

        await page.goto(`${server.baseUrl}/chat`, {
          waitUntil: "domcontentloaded",
        });
        await page.waitForLoadState("load");
        await page.fill("#chatInput", "Hai Naura");
        await page.click("#btnSendChat");
        await page.waitForTimeout(800);

        const avatarState = await page.evaluate(() => {
          const img = document.getElementById("chatMascotAvatar");
          return {
            src: img ? img.getAttribute("src") || "" : "",
            loaded: Boolean(img && img.complete && img.naturalWidth > 0),
          };
        });
        assert.equal(
          avatarState.loaded,
          true,
          "Chat mascot avatar failed to load",
        );
        assert.deepEqual(chatHttpErrors, [], "Chat caused HTTP >= 400");
      } finally {
        page.off("response", onChatRes);
      }
    } finally {
      await ctx.close();
    }
  });

  it("T4-03 [F4] Reverse-Proxy Production Boot, Health Probe, 301/HSTS & Clean Teardown", async () => {
    const srv = await startIsolatedDashboard({
      TRUST_PROXY: "1",
      HTTPS_REDIRECT: "true",
      DASHBOARD_PORT: "0",
      WEBHOOK_PORT: "0",
    });
    try {
      assert.ok(srv.port > 0 && srv.port !== 3000, `Bad web port: ${srv.port}`);
      assert.ok(
        srv.webhookPort && srv.webhookPort > 0 && srv.webhookPort !== 3071,
        `Bad webhook port: ${srv.webhookPort}`,
      );
      assert.equal(
        srv.hasCloseMethod,
        true,
        "createDashboard() must expose close()",
      );

      const healthInternal = await requestHttp(srv.port, "/api/health");
      assert.equal(healthInternal.status, 200);

      const proxyHttpLogin = await requestHttp(srv.port, "/login", {
        headers: {
          Host: "panel.naura.local",
          "X-Forwarded-Proto": "http",
        },
      });
      assert.equal(proxyHttpLogin.status, 301);
      assert.equal(
        proxyHttpLogin.headers.location,
        "https://panel.naura.local/login",
      );

      const proxyHttpsHome = await requestHttp(srv.port, "/", {
        headers: {
          Host: "panel.naura.local",
          "X-Forwarded-Proto": "https",
        },
      });
      assert.equal(proxyHttpsHome.status, 200);
      assert.match(
        proxyHttpsHome.headers["strict-transport-security"] || "",
        /max-age=31536000;\s*includeSubDomains/i,
      );
    } finally {
      await srv.stop();
    }

    const isolatedTest = runCli(
      "node",
      ["scripts/run-isolated-tests.js", "dashboard/serverHttpsConfig.test.js"],
      { timeoutMs: 30000 },
    );
    assert.equal(
      isolatedTest.status,
      0,
      isolatedTest.stdout || isolatedTest.stderr,
    );
  });

  it("T4-04 [F3] Discord Command & Interaction Emoji Safety Lifecycle + 53/53 Story NPC Resolution", async (t) => {
    const customEmojis = require(
      path.join(ROOT_DIR, "src/config/ui/customEmojis"),
    );
    const ui = require(path.join(ROOT_DIR, "src/config/ui"));
    const { buildContainerV2 } = require(
      path.join(ROOT_DIR, "src/utils/NauraContainerBuilder"),
    );
    const {
      ButtonBuilder,
      ButtonStyle,
      ActionRowBuilder,
    } = require("discord.js");
    const visualNovelRenderer = require(
      path.join(ROOT_DIR, "src/survival/engines/visualNovelRenderer"),
    );

    assert.equal(
      Object.keys(customEmojis.customEmojis).length +
        Object.keys(customEmojis.unicodeReplacementEmojis).length,
      203,
    );

    // Validate all slash commands .toJSON() descriptions in isolated subprocess
    const slashReport = inspectPluginSlashDescriptions();
    assert.deepEqual(
      slashReport.requireErrors,
      [],
      `Unexpected plugin require() errors:\n${slashReport.requireErrors.map((e) => `${e.file}: ${e.message}`).join("\n")}`,
    );
    assert.ok(
      slashReport.commandCount >= 20,
      `Expected >= 20 slash commands, found ${slashReport.commandCount}`,
    );
    assert.deepEqual(
      slashReport.tagViolations,
      [],
      `Custom emoji tags in slash descriptions:\n${slashReport.tagViolations.join("\n")}`,
    );

    // Validate Components V2 + ButtonBuilder with ui.parseEmoji(ui.getEmoji(...))
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("t4_story_btn")
        .setLabel("Mulai Cerita")
        .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_scroll")))
        .setStyle(ButtonStyle.Primary),
    );
    const container = buildContainerV2({
      authorName: "Naura Story Engine",
      title: `${ui.getEmoji("ui_party")} Bab Baru`,
      description: "Uji lifecycle emoji aman",
      buttonsRow: [row],
      footerText: ui.getFooter("survival"),
    });
    const serialized = JSON.stringify(container.components);
    assert.equal(serialized.includes("ID_PLACEHOLDER"), false);

    // Verify 48 existing NPCs resolve unconditionally
    const npcs = require(path.join(ROOT_DIR, "src/survival/data/npcs"));
    const existingWithoutNew = Object.keys(npcs).filter(
      (id) => !NPC_5_TARGET_IDS.includes(id),
    );
    for (const id of existingWithoutNew) {
      const p = visualNovelRenderer.getCharacterPortrait(id, "neutral");
      assert.ok(p && fs.existsSync(p), `Existing NPC missing portrait: ${id}`);
    }

    // Evaluate R2-Assets per 3-state Canva Blocker Contract
    const report = evaluateR2Assets("all");
    if (report.state === "SKIP_BLOCKER_PENDING") {
      t.skip(
        "CANVA_BLOCKER_PENDING: R2-Code passed; 0/41 Canva R2-Assets exported yet",
      );
      return;
    }
    assert.deepEqual(report.invalidAssets, [], report.invalidAssets.join("\n"));
    assert.deepEqual(report.missing, [], report.missing.join("\n"));

    for (const id of NPC_5_TARGET_IDS) {
      const p = visualNovelRenderer.getCharacterPortrait(id, "neutral");
      assert.ok(p && fs.existsSync(p), `Missing new Story NPC portrait: ${id}`);
    }
  });

  it("T4-05 [F1] [F2] [F4] Built Dashboard Serving & Multi-Viewport Visual Regression Gate", async () => {
    await getServer();
    await getBrowser();
    if (process.env.RUN_DASHBOARD_BUILD === "1") {
      const buildRes = runCli("npm", ["run", "build"], { timeoutMs: 120000 });
      assert.equal(buildRes.status, 0, buildRes.stderr || buildRes.stdout);
    }

    const marker = path.join(ROOT_DIR, "dashboard/dist/.naura-build-complete");
    assert.equal(fs.existsSync(marker), true, "dist build marker missing");
    assert.equal(
      fs.existsSync(
        path.join(ROOT_DIR, "dashboard/public/assets/core/avatar.png"),
      ),
      false,
      "Stale public avatar placeholder must not exist",
    );

    const routeGroups = [
      ...CORE_ROUTES.map((r) => ({
        ...r,
        viewports: [VIEWPORTS.mobile, VIEWPORTS.tablet, VIEWPORTS.desktop],
      })),
      ...EXTENDED_ROUTES.map((r) => ({ ...r, viewports: [VIEWPORTS.desktop] })),
      ...SECONDARY_ROUTES.map((r) => ({
        ...r,
        viewports: [VIEWPORTS.mobile, VIEWPORTS.desktop],
      })),
      ...RESILIENT_SECONDARY_ROUTES.map((r) => ({
        ...r,
        viewports: [VIEWPORTS.mobile, VIEWPORTS.desktop],
      })),
    ];

    for (const theme of ["light", "dark"]) {
      const ctxCache = new Map();
      try {
        for (const vp of [
          VIEWPORTS.mobile,
          VIEWPORTS.tablet,
          VIEWPORTS.desktop,
        ]) {
          ctxCache.set(vp.name, await createThemeContext(browser, theme, vp));
        }

        for (const entry of routeGroups) {
          for (const vp of entry.viewports) {
            const ctx = ctxCache.get(vp.name);
            const page = await ctx.newPage();
            try {
              const audit = await auditPage(page, server.baseUrl, entry.route, {
                allowedHttpErrors: entry.allowedHttpErrors,
                takeScreenshot:
                  entry.route === "/" ||
                  entry.route === "/login?redirect=/profile",
              });
              assert.equal(
                audit.status,
                200,
                `${entry.route} [${vp.name}] (${theme}) status`,
              );
              assert.equal(
                audit.hasMain,
                true,
                `${entry.route} [${vp.name}] (${theme}) missing <main>`,
              );
              assert.equal(
                audit.rootTheme,
                theme,
                `${entry.route} [${vp.name}] (${theme}) theme mismatch`,
              );
              assert.ok(
                audit.overflowPx <= 2,
                `${entry.route} [${vp.name}] (${theme}) overflowPx=${audit.overflowPx}`,
              );
              assert.deepEqual(
                audit.clippedButtons,
                [],
                `${entry.route} [${vp.name}] (${theme}) clippedButtons`,
              );
              assert.deepEqual(
                audit.pageErrors,
                [],
                `${entry.route} [${vp.name}] (${theme}) pageErrors`,
              );
              assert.deepEqual(
                audit.httpErrors,
                [],
                `${entry.route} [${vp.name}] (${theme}) httpErrors`,
              );
              assert.equal(
                audit.tabFocused,
                true,
                `${entry.route} [${vp.name}] (${theme}) Tab focus`,
              );
              if (
                entry.route === "/" ||
                entry.route === "/login?redirect=/profile"
              ) {
                assert.ok(
                  audit.screenshotBytes > 1000,
                  `${entry.route} [${vp.name}] (${theme}) expected screenshotBytes > 1000, got ${audit.screenshotBytes}`,
                );
              }
            } finally {
              await page.close();
            }
          }
        }
      } finally {
        for (const ctx of ctxCache.values()) {
          await ctx.close();
        }
      }
    }
  });

  it("T4-06 [F5] [F3] [F4] Pre-Commit QA Hygiene, Isolated Unit Gates, Protected Files & 5-Commit Manifest", () => {
    const lintRes = runCli("npm", ["run", "lint"], {
      cache: true,
      timeoutMs: 120000,
    });
    assert.equal(lintRes.status, 0, lintRes.stdout || lintRes.stderr);
    assert.doesNotMatch(
      `${lintRes.stdout}\n${lintRes.stderr}`,
      /\b\d+\s+warnings?\b/i,
    );

    for (const [cmd, args, timeoutMs] of [
      ["npm", ["run", "locales:check:strict"], 30000],
      ["node", ["scripts/check-em-dash.js"], 30000],
      ["node", ["scripts/check-version-parity.js"], 30000],
      ["npm", ["run", "test:requires"], 60000],
      ["npm", ["run", "test:inline-scripts"], 30000],
      ["npm", ["run", "test:secrets"], 45000],
      ["npm", ["run", "verify:drift"], 60000],
      ["node", ["scripts/verify-custom-emojis.js"], 90000],
    ]) {
      const res = runCli(cmd, args, { cache: true, timeoutMs });
      assert.equal(
        res.status,
        0,
        `${cmd} ${args.join(" ")} failed:\n${res.stdout}\n${res.stderr}`,
      );
    }

    const targetedTests = [
      "dashboard/serverHttpsConfig.test.js",
      "test/m1ExpressionEmojis.test.js",
      "test/m2CategoryEmojis.test.js",
      "test/m3ManifestConfig.test.js",
      "src/utils/dashboardAssets.test.js",
      "dashboard/tests/overviewConsole.test.js",
      "dashboard/tests/unifiedConsoleShell.test.js",
      "dashboard/tests/sessionPresenterSecurity.test.js",
      "test/survivalVisualNovelRenderer.test.js",
    ];
    const unitRes = runCli(
      "node",
      [
        "scripts/run-isolated-tests.js",
        "--test-timeout=30000",
        ...targetedTests,
      ],
      { timeoutMs: 60000 },
    );
    assert.equal(unitRes.status, 0, unitRes.stdout || unitRes.stderr);

    const untrackedAndroid = getGitStatusEntries(
      "android/app/src/main/assets/",
    ).filter((e) => e.code === "??");
    assert.deepEqual(untrackedAndroid, []);

    for (const file of PROTECTED_GALLERY_ORIGINALS) {
      assert.equal(
        fs.existsSync(path.join(ROOT_DIR, "assets/naura_gallery", file)),
        true,
      );
    }
    for (const file of PROTECTED_GENERAL_FILES) {
      assert.equal(
        fs.existsSync(path.join(ROOT_DIR, "assets/general", file)),
        true,
      );
    }
    assert.equal(
      fs.existsSync(path.join(ROOT_DIR, ".kilo/worktrees/first-gram")),
      true,
    );

    const manifestPath = path.join(
      ROOT_DIR,
      "docs/commit-grouping-manifest.md",
    );
    assert.equal(
      fs.existsSync(manifestPath),
      true,
      "docs/commit-grouping-manifest.md missing",
    );
    const manifest = fs.readFileSync(manifestPath, "utf8");
    assert.equal(manifest.includes("\u2014"), false);
    const headings = manifest.match(/^##+\s+Commit\s+[1-5]\b/gim) || [];
    assert.equal(headings.length, 5);
  });
});
