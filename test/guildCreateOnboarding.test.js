"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const { Sequelize } = require("sequelize");

const database = require("../src/config/database");
database.sequelize = new Sequelize({
  dialect: "sqlite",
  storage: ":memory:",
  logging: false,
});

const GuildSettings = require("../src/models/GuildSettings");
const cacheManager = require("../src/managers/cacheManager");
const guildCreate = require("../src/events/guildCreate");
const setupHandlers = require("../src/interactions/buttons/setupPreset");
const askNauraMenu = require("../src/interactions/contextMenus/askNauraMessage");
const summarizeMenu = require("../src/interactions/contextMenus/summarizeMessage");

describe("Wave 1 Onboarding, Setup Preset, and Context Menus", () => {
  before(async () => {
    await GuildSettings.sync();
  });

  after(async () => {
    await database.sequelize.close();
  });

  it("guildCreate.resolveOnboardingBanner mengarah ke file banner nyata yang ada di disk", () => {
    const banner = guildCreate.resolveOnboardingBanner();
    assert.ok(banner, "Banner onboarding tidak boleh null");
    assert.equal(
      fs.existsSync(banner.path),
      true,
      `File banner onboarding harus ada di disk: ${banner.path}`,
    );
  });

  it("guildCreate.execute mengirim Container V2 dengan tombol Preset dan Bahasa serta attachment valid", async () => {
    const sentPayloads = [];
    const mockChannel = {
      isTextBased: () => true,
      permissionsFor: () => ({ has: () => true }),
      send: async (payload) => {
        sentPayloads.push(payload);
        return payload;
      },
    };
    const mockGuild = {
      id: "guild-onboard-1",
      name: "Sanctuary Uji",
      memberCount: 42,
      members: { me: { id: "bot-1" } },
      systemChannel: mockChannel,
      channels: { cache: new Map([["ch-1", mockChannel]]) },
    };

    await guildCreate.execute(mockGuild, {});
    assert.equal(sentPayloads.length, 1);
    const payload = sentPayloads[0];
    assert.ok(Array.isArray(payload.files) && payload.files.length === 1);
    const json = JSON.stringify(payload);
    assert.match(json, /setup_preset_community/);
    assert.match(json, /setup_lang_id/);
    assert.match(json, /setup_lang_en/);
  });

  it("setupPreset handler mendukung setup_preset_community dan setup_lang_en", async () => {
    const origInvalidate = cacheManager.invalidateGuildSettings;
    cacheManager.invalidateGuildSettings = async () => {};

    try {
      const presetEntry = setupHandlers.find(
        (h) => h.prefix === "setup_preset_",
      );
      const langEntry = setupHandlers.find((h) => h.prefix === "setup_lang_");
      assert.ok(presetEntry, "Harus punya handler setup_preset_");
      assert.ok(langEntry, "Harus punya handler setup_lang_");

      let updatedPayload = null;
      await presetEntry.handler({
        customId: "setup_preset_community",
        guild: { id: "guild-setup-1" },
        member: { permissions: { has: () => true } },
        update: async (payload) => {
          updatedPayload = payload;
          return payload;
        },
        reply: async (payload) => payload,
      });

      assert.ok(updatedPayload);
      assert.match(JSON.stringify(updatedPayload), /COMMUNITY/);

      let langReply = null;
      await langEntry.handler({
        customId: "setup_lang_en",
        guild: { id: "guild-setup-1" },
        member: { permissions: { has: () => true } },
        reply: async (payload) => {
          langReply = payload;
          return payload;
        },
      });

      assert.ok(langReply);
      assert.match(JSON.stringify(langReply), /English/);

      const saved = await GuildSettings.findByPk("guild-setup-1");
      assert.equal(saved.settings.features.leveling, true);
      assert.equal(saved.settings.language, "en");
    } finally {
      cacheManager.invalidateGuildSettings = origInvalidate;
    }
  });

  it("askNauraMessage dan summarizeMessage context menu berjalan aman di mode DM (guild null)", async () => {
    const aiEnsembleRouter = require("../src/ai/aiEnsembleRouter");
    const origGen = aiEnsembleRouter.generate;
    aiEnsembleRouter.generate = async ({ taskType, prompt }) => ({
      text: `Hasil (${taskType}): ${prompt.slice(0, 40)}`,
      provider: "openrouter",
      model: "google/gemma-4-26b-a4b-it:free",
    });

    try {
      let askReply = null;
      await askNauraMenu.execute({
        user: { id: "u-ctx-1", username: "Tester" },
        guild: null,
        targetMessage: {
          content: "Bagaimana cara kerja transaksi atomik?",
          author: { id: "u-ctx-2" },
        },
        deferReply: async () => {},
        editReply: async (p) => {
          askReply = p;
          return p;
        },
      });
      assert.ok(askReply);
      assert.match(JSON.stringify(askReply), /Tanggapan Naura AI/);

      let summaryReply = null;
      const msgMap = new Map([
        [
          "m1",
          {
            content: "Kita rilis patch onboarding malam ini jam 9.",
            createdTimestamp: 1000,
            author: { bot: false, username: "Arya" },
          },
        ],
        [
          "m2",
          {
            content: "Siap, aku test dulu context menu di DM.",
            createdTimestamp: 2000,
            author: { bot: false, username: "NauraTester" },
          },
        ],
      ]);
      await summarizeMenu.execute({
        user: { id: "u-ctx-1", username: "Tester" },
        guild: null,
        channel: { messages: { fetch: async () => msgMap } },
        targetMessage: {
          id: "m2",
          content: "ok",
          author: { id: "u-ctx-1" },
        },
        deferReply: async () => {},
        editReply: async (p) => {
          summaryReply = p;
          return p;
        },
      });
      assert.ok(summaryReply);
      assert.match(
        JSON.stringify(summaryReply),
        /Ringkasan Percakapan Channel Terbaru/,
      );
    } finally {
      aiEnsembleRouter.generate = origGen;
    }
  });
});
