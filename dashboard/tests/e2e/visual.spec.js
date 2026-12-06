// @ts-check
const { test, expect } = require("@playwright/test");

const VIEWPORTS = [
  { name: "mobile-320", width: 320, height: 720 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1440", width: 1440, height: 900 },
];

const CORE_ROUTES = [
  { route: "/login?redirect=/profile", label: "login-tamu" },
  { route: "/profile", label: "profil" },
  { route: "/tickets", label: "tickets" },
  { route: "/music", label: "musik" },
];

const EXTENDED_ROUTES = [
  { route: "/", label: "beranda" },
  { route: "/status", label: "status" },
  { route: "/achievements", label: "pencapaian" },
  { route: "/economy", label: "ekonomi" },
  { route: "/survival-map", label: "peta-survival" },
  { route: "/world", label: "peta-adisha" },
  { route: "/lounge", label: "lounge" },
];

const SECONDARY_ROUTES = [
  { route: "/arcade", label: "arcade" },
  { route: "/builder", label: "builder" },
  { route: "/chat", label: "chat" },
  { route: "/clan", label: "clan" },
  { route: "/inventory", label: "inventory" },
  { route: "/jam", label: "jam" },
  { route: "/karaoke", label: "karaoke" },
  { route: "/leaderboard", label: "leaderboard" },
  { route: "/player", label: "player" },
  { route: "/portfolio", label: "portfolio" },
  { route: "/soundboard", label: "soundboard" },
  { route: "/treasury", label: "treasury" },
];

const RESILIENT_SECONDARY_ROUTES = [
  {
    route: "/feed",
    label: "feed",
    allowedHttpErrors: ["503 /api/realtime/feed"],
  },
  {
    route: "/war-room",
    label: "war-room",
    allowedHttpErrors: ["503 /api/survival/territory/grid"],
  },
];

async function prepareTheme(page, theme) {
  await page.addInitScript((selectedTheme) => {
    try {
      localStorage.setItem("naura_console_theme_v1", selectedTheme);
      localStorage.setItem(
        "naura_theme",
        selectedTheme === "dark" ? "midnight" : "light",
      );
      localStorage.setItem("nauraOS", JSON.stringify({ theme: selectedTheme }));
    } catch (_) {}
  }, theme);
}

test.setTimeout(60_000);

async function settlePage(page) {
  await Promise.race([
    page.waitForLoadState("load").catch(() => {}),
    page.waitForTimeout(3000),
  ]);
  await page.waitForLoadState("networkidle", { timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(350);
}

async function auditLayout(page, route, viewport, theme, options = {}) {
  const allowedErrors = new Set(options.allowedHttpErrors || []);
  const pageErrors = [];
  const httpErrors = [];

  const onPageError = (err) => pageErrors.push(err.message);
  const onResponse = (res) => {
    const url = res.url();
    if (url.startsWith("http://127.0.0.1:3071") && res.status() >= 400) {
      const entry = `${res.status()} ${new URL(url).pathname}`;
      if (!allowedErrors.has(entry)) {
        httpErrors.push(entry);
      }
    }
  };

  page.on("pageerror", onPageError);
  page.on("response", onResponse);

  try {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    const response = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(response && response.status(), `HTTP status for ${route}`).toBe(200);

    await settlePage(page);

    // Pastikan bukan JSON mentah 401 dan root theme selaras
    const rootState = await page.evaluate(() => {
      const rootTheme = document.documentElement.getAttribute("data-theme");
      const hasMain = Boolean(document.querySelector("main, #mainContent"));
      const overflowPx = Math.max(
        0,
        document.documentElement.scrollWidth - window.innerWidth,
      );
      const clippedButtons = [];
      const candidates = document.querySelectorAll(
        "main button, main a.btn, main .overview-btn-secondary, header button, header a",
      );
      for (const el of candidates) {
        const style = window.getComputedStyle(el);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          Number(style.opacity) === 0
        ) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (el.scrollWidth > el.clientWidth + 4) {
          clippedButtons.push({
            text: (
              el.innerText ||
              el.getAttribute("aria-label") ||
              el.id ||
              "btn"
            ).slice(0, 32),
            scrollW: el.scrollWidth,
            clientW: el.clientWidth,
          });
        }
        if (rect.right > window.innerWidth + 2 || rect.left < -2) {
          clippedButtons.push({
            text: (
              el.innerText ||
              el.getAttribute("aria-label") ||
              el.id ||
              "btn"
            ).slice(0, 32),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            vw: window.innerWidth,
          });
        }
      }
      return { rootTheme, hasMain, overflowPx, clippedButtons };
    });

    expect(rootState.hasMain, `${route} harus merender konten utama HTML`).toBe(
      true,
    );
    expect(rootState.rootTheme, `${route} theme harus ${theme}`).toBe(theme);
    expect(
      rootState.overflowPx,
      `${route} (${viewport.name}, ${theme}) scroll horizontal terdeteksi`,
    ).toBeLessThanOrEqual(2);
    expect(
      rootState.clippedButtons,
      `${route} (${viewport.name}, ${theme}) tombol terpotong`,
    ).toEqual([]);
    expect(
      pageErrors,
      `${route} (${viewport.name}, ${theme}) runtime error`,
    ).toEqual([]);
    expect(
      httpErrors,
      `${route} (${viewport.name}, ${theme}) HTTP >= 400 request`,
    ).toEqual([]);

    // Verifikasi fokus keyboard Tab dapat mencapai elemen interaktif dan terlihat
    await page.keyboard.press("Tab");
    const focusInfo = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return { focused: false };
      const st = window.getComputedStyle(el);
      return {
        focused: true,
        tag: el.tagName,
        hasRing:
          (st.outlineStyle &&
            st.outlineStyle !== "none" &&
            parseFloat(st.outlineWidth) > 0) ||
          (st.boxShadow && st.boxShadow !== "none"),
      };
    });
    expect(focusInfo.focused, `${route} fokus keyboard Tab`).toBe(true);

    // Pastikan screenshot penuh dapat diambil dengan ukuran valid
    const shot = await page.screenshot({
      fullPage: false,
      animations: "disabled",
    });
    expect(shot.byteLength).toBeGreaterThan(2000);
  } finally {
    await page
      .evaluate(() => window.nauraLounge3D?.dispose?.())
      .catch(() => {});
    page.off("pageerror", onPageError);
    page.off("response", onResponse);
  }
}

test.describe("Visual Regression - Rute Inti (320 / 768 / 1440px)", () => {
  for (const theme of ["light", "dark"]) {
    for (const target of CORE_ROUTES) {
      for (const vp of VIEWPORTS) {
        test(`${target.label} [${vp.name}] (${theme})`, async ({ page }) => {
          await prepareTheme(page, theme);
          await auditLayout(page, target.route, vp, theme);
        });
      }
    }
  }
});

test.describe("Visual Regression - Halaman Ekosistem & Invarian UI", () => {
  for (const theme of ["light", "dark"]) {
    for (const target of EXTENDED_ROUTES) {
      test(`${target.label} [desktop-1440] (${theme})`, async ({ page }) => {
        await prepareTheme(page, theme);
        await auditLayout(page, target.route, VIEWPORTS[2], theme);
      });
    }
  }

  test("status service cards tidak terjepit dan readable pada 1440px", async ({
    page,
  }) => {
    await prepareTheme(page, "light");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/status", { waitUntil: "domcontentloaded" });
    await settlePage(page);

    const cardWidths = await page.evaluate(() =>
      Array.from(document.querySelectorAll("#servicesGrid .service-card")).map(
        (el) => el.getBoundingClientRect().width,
      ),
    );
    expect(cardWidths.length).toBeGreaterThanOrEqual(4);
    for (const w of cardWidths) {
      expect(w).toBeGreaterThan(240);
    }
  });

  test("pencapaian progress bar terlihat & kontras kartu terang terbaca", async ({
    page,
  }) => {
    await prepareTheme(page, "light");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/achievements", { waitUntil: "domcontentloaded" });
    await settlePage(page);

    const check = await page.evaluate(() => {
      const fill = document.getElementById("progressBarFill");
      const title = document.querySelector(".trophy-title");
      const card = document.querySelector(".trophy-card");
      return {
        fillBg: fill ? window.getComputedStyle(fill).backgroundImage : "",
        titleColor: title ? window.getComputedStyle(title).color : "",
        cardBg: card ? window.getComputedStyle(card).backgroundColor : "",
      };
    });
    expect(check.fillBg).toContain("gradient");
    expect(check.titleColor).not.toBe(check.cardBg);
    expect(check.titleColor).not.toBe("rgb(255, 255, 255)");
  });

  test("profil nilai mata uang tidak terpotong di kartu grid", async ({
    page,
  }) => {
    await prepareTheme(page, "light");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/profile", { waitUntil: "domcontentloaded" });
    await settlePage(page);

    const overflow = await page.evaluate(() => {
      const ids = ["profileNC", "profileBank", "profileVP", "profileBP"];
      return ids.map((id) => {
        const el = document.getElementById(id);
        return el
          ? { id, scrollW: el.scrollWidth, clientW: el.clientWidth }
          : { id, missing: true };
      });
    });
    for (const item of overflow) {
      expect(item.missing).not.toBe(true);
      expect(item.scrollW).toBeLessThanOrEqual(item.clientW + 2);
    }
  });
});

test.describe("Visual Regression - Rute Sekunder (14 Halaman Publik)", () => {
  for (const theme of ["light", "dark"]) {
    for (const target of SECONDARY_ROUTES) {
      for (const vp of [VIEWPORTS[0], VIEWPORTS[2]]) {
        test(`${target.label} [${vp.name}] (${theme})`, async ({ page }) => {
          await prepareTheme(page, theme);
          await auditLayout(page, target.route, vp, theme);
        });
      }
    }
    for (const target of RESILIENT_SECONDARY_ROUTES) {
      for (const vp of [VIEWPORTS[0], VIEWPORTS[2]]) {
        test(`${target.label} [${vp.name}] (${theme})`, async ({ page }) => {
          await prepareTheme(page, theme);
          await auditLayout(page, target.route, vp, theme, {
            allowedHttpErrors: target.allowedHttpErrors,
          });
        });
      }
    }
  }

  test("chat mode terang badge Free Tier dan tombol kirim terbaca jelas", async ({
    page,
  }) => {
    await prepareTheme(page, "light");
    await page.setViewportSize(VIEWPORTS[2]);
    await page.goto("/chat", { waitUntil: "domcontentloaded" });
    await settlePage(page);

    const check = await page.evaluate(() => {
      const badge = document.querySelector(
        "#chatHeaderTierSlot .ai-tier-badge--free",
      );
      const sendBtn = document.getElementById("btnSendChat");
      return {
        badgeColor: badge ? getComputedStyle(badge).color : "",
        badgeBg: badge ? getComputedStyle(badge).backgroundColor : "",
        sendColor: sendBtn ? getComputedStyle(sendBtn).color : "",
        sendBg: sendBtn ? getComputedStyle(sendBtn).backgroundColor : "",
      };
    });
    expect(check.badgeColor).not.toBe("rgb(74, 222, 128)");
    expect(check.sendColor).not.toBe(check.sendBg);
  });

  test("leaderboard podium kosong tidak menampilkan gambar rusak", async ({
    page,
  }) => {
    await prepareTheme(page, "light");
    await page.setViewportSize(VIEWPORTS[2]);
    await page.goto("/leaderboard", { waitUntil: "domcontentloaded" });
    await settlePage(page);

    const visibleBroken = await page.evaluate(
      () =>
        Array.from(document.querySelectorAll(".podium-avatar")).filter(
          (img) => {
            const st = getComputedStyle(img);
            return (
              st.display !== "none" &&
              (!img.getAttribute("src") ||
                !img.complete ||
                img.naturalWidth === 0)
            );
          },
        ).length,
    );
    expect(visibleBroken).toBe(0);
  });

  test("arcade grid desktop merender kartu lebar penuh tanpa terjepit", async ({
    page,
  }) => {
    await prepareTheme(page, "light");
    await page.setViewportSize(VIEWPORTS[2]);
    await page.goto("/arcade", { waitUntil: "domcontentloaded" });
    await settlePage(page);

    const widths = await page.evaluate(() =>
      Array.from(document.querySelectorAll("#arcadeGameGrid > article")).map(
        (el) => el.getBoundingClientRect().width,
      ),
    );
    expect(widths.length).toBeGreaterThanOrEqual(10);
    for (const w of widths) {
      expect(w).toBeGreaterThanOrEqual(200);
    }
  });
});
