const { fork } = require("node:child_process");
const { once } = require("node:events");
const path = require("node:path");
const { test, expect } = require("@playwright/test");
const {
  createTestEnvironment,
} = require("../../../scripts/run-isolated-tests");

let fixture;
let origin;

test.beforeAll(async () => {
  fixture = fork(path.join(__dirname, "inventoryServer.cjs"), [], {
    env: { ...createTestEnvironment(), USE_SQLITE: "true" },
  });
  const [{ port }] = await Promise.race([
    once(fixture, "message"),
    once(fixture, "exit").then(([code]) => {
      throw new Error(`Inventory fixture exited before listening (${code})`);
    }),
  ]);
  origin = `http://127.0.0.1:${port}`;
});

test.afterAll(async () => {
  if (!fixture?.connected) return;
  const exited = once(fixture, "exit");
  fixture.disconnect();
  await exited;
});

async function prepare({ page, request }, items = [{ id: "wood", amount: 1 }]) {
  const seed = await request.post(`${origin}/fixture`, { data: { items } });
  expect(seed.ok()).toBe(true);
  const { userId } = await seed.json();
  await page.route(
    /\/api\/(?:inventory(?:\/action)?|me)(?:\?|$)/,
    async (route) => {
      const url = new URL(route.request().url());
      const response = await route.fetch({
        url: `${origin}${url.pathname}${url.search}`,
        headers: { ...route.request().headers(), "x-fixture-user": userId },
      });
      await route.fulfill({ response });
    },
  );
  await page.goto("/inventory", { waitUntil: "domcontentloaded" });
}

function act(page, action, itemId = "wood", options = {}) {
  return page.evaluate(
    async (payload) => {
      const response = await fetch("/api/inventory/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return { status: response.status, ...(await response.json()) };
    },
    { action, itemId, itemIdx: 0, ...options },
  );
}

function readBalance(page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/me");
    const data = await response.json();
    return data.survival.sukamajuCoins;
  });
}

test("renders items and quantities from the inventory API", async ({
  page,
  request,
}) => {
  await prepare({ page, request }, [
    { id: "wood", amount: 3 },
    { id: "sword", amount: 1 },
  ]);
  await expect(page.locator(".inv-slot:not(.empty)")).toHaveCount(2);
  await expect(page.locator(".item-count-badge")).toHaveText("3");
});

test("shows item details for the selected slot", async ({ page, request }) => {
  await prepare({ page, request }, [{ id: "sword", durability: "100/100" }]);
  await expect(page.locator("#detail-name")).toHaveText("Pedang Dasar");
  await expect(page.locator("#detail-type")).toHaveText("weapon");
  await expect(page.locator("#detail-durability")).toHaveText("100/100");
});

test("sells exactly one unit from a stack", async ({ page, request }) => {
  await prepare({ page, request }, [{ id: "wood", count: 3 }]);
  expect(await act(page, "sell")).toMatchObject({
    status: 200,
    success: true,
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".item-count-badge")).toHaveText("2");
});

test("credits the sale amount to the player's Survival balance", async ({
  page,
  request,
}) => {
  await prepare({ page, request });
  expect(await readBalance(page)).toBe(1000);
  expect(await act(page, "sell")).toMatchObject({ success: true });
  expect(await readBalance(page)).toBe(1050);
});

test("rejects unsupported purchases and items with sale restrictions", async ({
  page,
  request,
}) => {
  await prepare({ page, request }, [{ id: "quest_item" }]);
  expect(await act(page, "buy", "quest_item")).toMatchObject({
    status: 400,
    success: false,
  });
  expect(await act(page, "sell", "quest_item")).toMatchObject({
    status: 400,
    success: false,
  });
  expect(await readBalance(page)).toBe(1000);
  await expect(page.locator("#detail-name")).toHaveText("Barang Misi");
});

test("keeps the inventory removal and credited balance after reload", async ({
  page,
  request,
}) => {
  await prepare({ page, request });
  expect(await act(page, "sell")).toMatchObject({ success: true });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#detail-name")).toHaveText("Ransel Masih Kosong");
  expect(await readBalance(page)).toBe(1050);
});

test("trashes an item without crediting a sale", async ({ page, request }) => {
  await prepare({ page, request });
  expect(await act(page, "trash")).toMatchObject({
    status: 200,
    success: true,
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#detail-name")).toHaveText("Ransel Masih Kosong");
  expect(await readBalance(page)).toBe(1000);
});

test("checks both account ownership and the item in the requested slot", async ({
  page,
  request,
}) => {
  await prepare({ page, request });
  expect(
    await act(page, "sell", "wood", { userId: "123456789012345699" }),
  ).toMatchObject({ status: 403, success: false });
  expect(await act(page, "sell", "sword")).toMatchObject({
    status: 400,
    success: false,
  });
  expect(await readBalance(page)).toBe(1000);
  await expect(page.locator("#detail-name")).toHaveText("Kayu");
});
