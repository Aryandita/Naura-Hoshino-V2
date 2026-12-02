/* global window, document, localStorage, getComputedStyle */
"use strict";

const { chromium } = require("@playwright/test");

const VIEWPORTS = Object.freeze({
  mobile: { name: "mobile-320", width: 320, height: 720 },
  tablet: { name: "tablet-768", width: 768, height: 1024 },
  desktop: { name: "desktop-1440", width: 1440, height: 900 },
});

const CORE_ROUTES = Object.freeze([
  { route: "/login?redirect=/profile", label: "login-tamu" },
  { route: "/profile", label: "profil" },
  { route: "/tickets", label: "tickets" },
  { route: "/music", label: "musik" },
]);

const EXTENDED_ROUTES = Object.freeze([
  { route: "/", label: "beranda" },
  { route: "/status", label: "status" },
  { route: "/achievements", label: "pencapaian" },
  { route: "/economy", label: "ekonomi" },
  { route: "/survival-map", label: "peta-survival" },
  { route: "/world", label: "peta-adisha" },
  { route: "/lounge", label: "lounge" },
]);

const SECONDARY_ROUTES = Object.freeze([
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
]);

const RESILIENT_SECONDARY_ROUTES = Object.freeze([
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
]);

const FEATURE_BANNER_ROUTES = Object.freeze([
  "/lounge",
  "/arcade",
  "/economy",
  "/music",
  "/tickets",
  "/portfolio",
]);

async function launchBrowser() {
  return chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
}

async function closeBrowser(browser) {
  if (browser && typeof browser.close === "function") {
    await browser.close().catch(() => {});
  }
}

async function createThemeContext(
  browser,
  theme = "light",
  viewport = VIEWPORTS.desktop,
) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
  });
  await context.addInitScript((selectedTheme) => {
    try {
      localStorage.setItem("naura_console_theme_v1", selectedTheme);
      localStorage.setItem(
        "naura_theme",
        selectedTheme === "dark" ? "midnight" : "light",
      );
      localStorage.setItem("nauraOS", JSON.stringify({ theme: selectedTheme }));
    } catch (_) {}
  }, theme);
  return context;
}

async function settlePage(page) {
  await Promise.race([
    page.waitForLoadState("load").catch(() => {}),
    page.waitForTimeout(3000),
  ]);
  await Promise.race([
    page
      .evaluate(() =>
        document.fonts && document.fonts.ready
          ? document.fonts.ready.catch(() => {})
          : Promise.resolve(),
      )
      .catch(() => {}),
    page.waitForTimeout(800),
  ]);
  await page.waitForTimeout(250);
}

async function scrollLazyImagesIntoView(page) {
  const totalHeight = await page.evaluate(
    () =>
      document.documentElement.scrollHeight || document.body.scrollHeight || 0,
  );
  const steps = Math.min(8, Math.max(2, Math.ceil(totalHeight / 500)));
  for (let i = 1; i <= steps; i++) {
    const y = Math.round((totalHeight * i) / steps);
    await page.evaluate((pos) => window.scrollTo(0, pos), y);
    await page.waitForTimeout(150);
  }
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll("img"));
    for (const img of imgs) {
      if (img.loading === "lazy") {
        img.scrollIntoView({ behavior: "instant", block: "center" });
      }
    }
    await Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((resolve) => {
          const t = setTimeout(resolve, 2500);
          img.addEventListener(
            "load",
            () => {
              clearTimeout(t);
              resolve();
            },
            { once: true },
          );
          img.addEventListener(
            "error",
            () => {
              clearTimeout(t);
              resolve();
            },
            { once: true },
          );
        });
      }),
    );
  });
  await page.waitForTimeout(200);
}

async function auditPage(page, baseUrl, route, options = {}) {
  const allowedErrors = new Set(options.allowedHttpErrors || []);
  const pageErrors = [];
  const httpErrors = [];
  const requests = [];

  const onPageError = (err) => pageErrors.push(err.message);
  const onResponse = (res) => {
    const url = res.url();
    if (url.startsWith(baseUrl)) {
      const parsedPath = new URL(url).pathname;
      requests.push({ status: res.status(), pathname: parsedPath, url });
      if (res.status() >= 400) {
        const entry = `${res.status()} ${parsedPath}`;
        if (!allowedErrors.has(entry)) {
          httpErrors.push(entry);
        }
      }
    }
  };

  page.on("pageerror", onPageError);
  page.on("response", onResponse);

  try {
    const response = await page.goto(`${baseUrl}${route}`, {
      waitUntil: "domcontentloaded",
      timeout: 20000,
    });
    const status = response ? response.status() : 0;
    await settlePage(page);

    if (options.scrollLazyImages) {
      await scrollLazyImagesIntoView(page);
    }

    const dom = await page.evaluate(() => {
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
        const style = getComputedStyle(el);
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

      const images = Array.from(document.querySelectorAll("img")).map((img) => {
        const st = getComputedStyle(img);
        return {
          id: img.id || "",
          className: typeof img.className === "string" ? img.className : "",
          src: img.getAttribute("src") || "",
          currentSrc: img.currentSrc || "",
          loading: img.getAttribute("loading") || "",
          complete: img.complete,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          visible: st.display !== "none" && st.visibility !== "hidden",
        };
      });

      const faviconHrefs = Array.from(
        document.querySelectorAll('link[rel*="icon"]'),
      ).map((el) => el.getAttribute("href") || "");

      const cssBgUrls = [];
      for (const el of document.querySelectorAll("*")) {
        const bg = getComputedStyle(el).backgroundImage;
        if (bg && bg !== "none" && bg.includes("url(")) {
          const matches = bg.matchAll(/url\(["']?([^"')]+)["']?\)/g);
          for (const m of matches) {
            if (m[1] && !m[1].startsWith("data:")) {
              cssBgUrls.push(m[1]);
            }
          }
        }
      }

      const parseRgba = (str) => {
        const m = String(str || "").match(
          /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i,
        );
        if (!m) return null;
        return {
          r: Number(m[1]),
          g: Number(m[2]),
          b: Number(m[3]),
          a: m[4] === undefined ? 1 : Number(m[4]),
        };
      };

      const resolveEffectiveBg = (startEl) => {
        const layers = [];
        let cur = startEl;
        while (cur) {
          const parsed = parseRgba(getComputedStyle(cur).backgroundColor);
          if (parsed && parsed.a > 0) {
            layers.push(parsed);
            if (parsed.a >= 0.999) break;
          }
          cur = cur.parentElement;
        }
        if (layers.length === 0) return null;
        let out = { ...layers[layers.length - 1] };
        if (out.a < 0.999) {
          // Composite over white if root has semi-transparent bg
          out = {
            r: out.r * out.a + 255 * (1 - out.a),
            g: out.g * out.a + 255 * (1 - out.a),
            b: out.b * out.a + 255 * (1 - out.a),
            a: 1,
          };
        }
        for (let i = layers.length - 2; i >= 0; i--) {
          const fg = layers[i];
          const a = fg.a;
          out = {
            r: fg.r * a + out.r * (1 - a),
            g: fg.g * a + out.g * (1 - a),
            b: fg.b * a + out.b * (1 - a),
            a: 1,
          };
        }
        return `rgb(${Math.round(out.r)}, ${Math.round(out.g)}, ${Math.round(out.b)})`;
      };

      const bodySt = getComputedStyle(document.body);
      const heading = document.querySelector(
        "h1, h2, .login-title, .page-title",
      );
      const headingSt = heading ? getComputedStyle(heading) : null;

      return {
        rootTheme,
        hasMain,
        overflowPx,
        clippedButtons,
        images,
        faviconHrefs,
        cssBgUrls: [...new Set(cssBgUrls)],
        contrastSample: {
          bodyColor: bodySt.color,
          bodyBg: bodySt.backgroundColor,
          effectiveBodyBg: resolveEffectiveBg(document.body) || "",
          headingColor: headingSt ? headingSt.color : "",
          headingBg: headingSt ? headingSt.backgroundColor : "",
          effectiveHeadingBg: heading ? resolveEffectiveBg(heading) || "" : "",
        },
        htmlSnapshot: document.documentElement.outerHTML.slice(0, 20000),
      };
    });

    let tabFocused = false;
    if (options.checkTabFocus !== false) {
      await page.keyboard.press("Tab");
      tabFocused = await page.evaluate(() => {
        const el = document.activeElement;
        return Boolean(el && el !== document.body);
      });
    }

    let screenshotBytes = 0;
    if (options.takeScreenshot) {
      const shot = await page.screenshot({
        fullPage: false,
        animations: "disabled",
      });
      screenshotBytes = shot.byteLength;
    }

    return {
      status,
      ...dom,
      tabFocused,
      screenshotBytes,
      pageErrors,
      httpErrors,
      requests,
    };
  } finally {
    page.off("pageerror", onPageError);
    page.off("response", onResponse);
  }
}

function parseCssColor(colorStr) {
  const m = String(colorStr || "").match(
    /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i,
  );
  if (!m) return null;
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] === undefined ? 1 : Number(m[4]),
  };
}

function relativeLuminance(rgb) {
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return (
    0.2126 * toLinear(rgb.r) +
    0.7152 * toLinear(rgb.g) +
    0.0722 * toLinear(rgb.b)
  );
}

function contrastRatio(fgStr, bgStr) {
  const fg = parseCssColor(fgStr);
  const bg = parseCssColor(bgStr);
  if (!fg || !bg || fg.a <= 0 || bg.a <= 0) return null;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

module.exports = {
  VIEWPORTS,
  CORE_ROUTES,
  EXTENDED_ROUTES,
  SECONDARY_ROUTES,
  RESILIENT_SECONDARY_ROUTES,
  FEATURE_BANNER_ROUTES,
  launchBrowser,
  closeBrowser,
  createThemeContext,
  settlePage,
  scrollLazyImagesIntoView,
  auditPage,
  parseCssColor,
  contrastRatio,
};
