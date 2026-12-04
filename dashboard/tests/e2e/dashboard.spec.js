// @ts-check
const { test, expect } = require("@playwright/test");

test.describe("Dashboard Home Page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("should load dashboard home page", async ({ page }) => {
    // Check page title
    await expect(page).toHaveTitle(/Naura Hoshino/);

    // Check main content is visible
    const mainContent = page.locator(".main-content");
    await expect(mainContent).toBeVisible();
  });

  test("should display sidebar navigation", async ({ page }) => {
    const sidebar = page.getByRole("complementary", { name: "Navigasi utama" });
    await expect(sidebar).toBeVisible();

    // Check nav groups exist
    await expect(sidebar.getByText("Studio", { exact: true })).toBeVisible();
    await expect(sidebar.getByText("Ekonomi", { exact: true })).toBeVisible();
  });

  test("should have working hamburger menu on mobile", async ({ page }) => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });

    const hamburger = page.locator("#hamburgerBtn");
    await expect(hamburger).toBeVisible();

    // Click to open sidebar
    await hamburger.click();

    const sidebar = page.locator(".sidebar");
    await expect(sidebar).toHaveAttribute("data-open", "true");

    // Tap the scrim next to the drawer at this viewport width.
    const overlay = page.locator(".sidebar-overlay");
    await overlay.click({ position: { x: 360, y: 300 } });

    await expect(sidebar).toHaveAttribute("data-open", "false");
  });

  test("should display telemetry cards", async ({ page }) => {
    const telemetryGrid = page.locator("#telemetryGrid");
    await expect(telemetryGrid).toBeVisible();

    // Check for metric cards
    const metricCards = page.locator(".metric-card");
    await expect(metricCards.first()).toBeVisible();
  });

  test("should have theme switcher controls", async ({ page }) => {
    const darkLightToggle = page.locator("#themeDarkLightToggle");
    await expect(darkLightToggle).toBeVisible();

    const beforeTheme = await page.locator("html").getAttribute("data-theme");
    await darkLightToggle.click();
    const afterTheme = await page.locator("html").getAttribute("data-theme");
    expect(afterTheme).not.toBe(beforeTheme);
  });
});

test.describe("Authentication Flow", () => {
  test("should show login button when not authenticated", async ({ page }) => {
    await page.goto("/");

    const authBtn = page.locator("#headerAuthBtn");
    await expect(authBtn).toBeVisible();
    await expect(authBtn).toContainText("Login");
    await expect(authBtn).toHaveAttribute("href", /\/auth\/discord/);
  });

  test("should open diagnostics popover and close on escape", async ({
    page,
  }) => {
    await page.goto("/");

    const notifBtn = page.locator("#consoleNotifBtn");
    await notifBtn.click();

    const popover = page.locator("#consoleNotifPopover");
    await expect(popover).toHaveAttribute("data-open", "true");

    await page.keyboard.press("Escape");
    await expect(popover).toHaveAttribute("data-open", "false");
  });
});

test.describe("Navigation", () => {
  test("should navigate to status page", async ({ page }) => {
    await page.goto("/");

    const statusLink = page.locator('a[href="/status"]').first();
    await statusLink.click();

    await expect(page).toHaveURL(/\/status/);
  });

  test("should navigate to music page", async ({ page }) => {
    await page.goto("/");

    const musicLink = page.locator('a[href="/music"]').first();
    await musicLink.click();

    await expect(page).toHaveURL(/\/music/);
  });

  test("should navigate to economy page", async ({ page }) => {
    await page.goto("/");

    const navigation = page.getByRole("navigation", {
      name: "Menu utama dashboard",
    });
    await navigation.getByText("Ekonomi", { exact: true }).click();
    const economyLink = navigation.getByRole("link", {
      name: "Ringkasan Ekonomi",
    });
    await economyLink.click();

    await expect(page).toHaveURL(/\/economy/);
  });
});

test("guest profile and Adisha do not display fabricated account data", async ({
  page,
}) => {
  await page.goto("/profile");
  await expect(page.locator("#profileTag")).toContainText(
    "Masuk dengan Discord",
  );
  await expect(page.locator("#profileNC")).toHaveText("-");
  await expect(page.locator("#profileVitalHpVal")).toHaveText("-");

  await page.goto("/adisha-map");
  await expect(page.locator("#hudPlayerName")).toContainText(
    "Masuk lewat Discord",
  );
  await expect(page.locator("#valCoinsSc")).toHaveText("- SC");
  await expect(page.locator("#labelHp")).toHaveText("-");
});

test("guest music player has no simulated Discord server", async ({ page }) => {
  await page.goto("/player");
  const picker = page.getByTitle("Pilih Server Discord");
  await expect(picker.locator("option")).toHaveText(
    "Tidak ada server tersedia",
  );
  await expect(picker).toHaveValue("");
});
