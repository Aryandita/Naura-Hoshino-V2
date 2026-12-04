const { test, expect } = require("@playwright/test");

const guildId = "123456789012345671";
const quietGuildId = "123456789012345672";
const guestGuildId = "123456789012345673";

for (const path of ["/jam", "/karaoke"]) {
  test(`${path} uses the selected Discord server and clears stopped tracks`, async ({
    page,
  }) => {
    await page.route("**/api/music/guilds*", (route) =>
      route.fulfill({
        json: {
          success: true,
          current: guildId,
          guilds: [
            { id: guildId, name: "Server Musik", botPresent: true },
            { id: quietGuildId, name: "Server Sunyi", botPresent: true },
            {
              id: guestGuildId,
              name: "Server Belum Terhubung",
              botPresent: false,
            },
          ],
        },
      }),
    );
    let playing = true;
    await page.route("**/api/music/state*", (route) => {
      const requestedGuild = new URL(route.request().url()).searchParams.get(
        "guildId",
      );
      const trackIsActive = playing && requestedGuild === guildId;
      return route.fulfill({
        json: {
          success: true,
          guildId: requestedGuild,
          isPlaying: trackIsActive,
          currentTrack: trackIsActive
            ? {
                title: "Lagu Uji",
                author: "Artis Uji",
                position: 15100,
                duration: 90000,
              }
            : null,
          queue: trackIsActive
            ? [{ title: "Antrean Uji", author: "Band Uji" }]
            : [],
        },
      });
    });
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Lagu Uji - Artis Uji").first()).toBeVisible();
    await expect(
      page.getByRole("option", { name: "Server Belum Terhubung" }),
    ).toHaveCount(0);
    if (path === "/jam")
      await expect(page.getByText("Antrean Uji - Band Uji")).toBeVisible();
    if (path === "/karaoke")
      await expect(page.getByText("00:15 / 01:30")).toBeVisible();
    const server = page.getByRole("combobox", { name: "Server Discord" });
    await server.selectOption(quietGuildId);
    await expect(page.getByText("Belum ada lagu aktif.")).toBeVisible();
    await expect(page.getByText("Lagu Uji - Artis Uji")).toHaveCount(0);
    await expect(page.getByText("Antrean Uji - Band Uji")).toHaveCount(0);
    await server.selectOption(guildId);
    await expect(page.getByText("Lagu Uji - Artis Uji")).toBeVisible();
    playing = false;
    await expect(page.getByText("Lagu Uji - Artis Uji")).toHaveCount(0, {
      timeout: 11000,
    });
    await expect(page.getByText("Antrean Uji - Band Uji")).toHaveCount(0);
  });

  test(`${path} displays an honest guest state`, async ({ page }) => {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(
      page.getByText("Belum ada server musik terhubung."),
    ).toBeVisible();
    await expect(
      page.getByText(/RADWIMPS|PENDENGAR AKTIF|Combo x14/),
    ).toHaveCount(0);
  });
}
