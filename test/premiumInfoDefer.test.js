"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MessageFlags } = require("discord.js");
const {
  wrapInteractionSafe,
} = require("../src/interactions/router/interactionGuards");
const { buildConfirmPayload } = require("../src/premium/premiumInfoView");
const ui = require("../src/config/ui");

describe("Premium info immediate defer & email config", () => {
  it("wrapInteractionSafe langsung memanggil originalDeferReply tanpa _immediate saat _immediate=true", async () => {
    const calls = [];
    const interaction = {
      deferred: false,
      replied: false,
      createdTimestamp: Date.now(),
      isChatInputCommand: () => true,
      isRepliable: () => true,
      async deferReply(opts) {
        calls.push(opts);
        this.deferred = true;
        return { ok: true };
      },
      async reply() {
        return { ok: true };
      },
      async editReply() {
        return { ok: true };
      },
    };

    wrapInteractionSafe(interaction);

    await interaction.deferReply({ _immediate: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0], undefined);
    assert.equal(interaction.deferred, true);

    const callsWithFlags = [];
    const ephemeralInteraction = {
      deferred: false,
      replied: false,
      createdTimestamp: Date.now(),
      isChatInputCommand: () => true,
      isRepliable: () => true,
      async deferReply(opts) {
        callsWithFlags.push(opts);
        this.deferred = true;
        return { ok: true };
      },
      async reply() {
        return { ok: true };
      },
      async editReply() {
        return { ok: true };
      },
    };

    wrapInteractionSafe(ephemeralInteraction);
    await ephemeralInteraction.deferReply({
      _immediate: true,
      flags: MessageFlags.Ephemeral,
    });
    assert.equal(callsWithFlags.length, 1);
    assert.deepEqual(callsWithFlags[0], { flags: MessageFlags.Ephemeral });
    assert.equal("_immediate" in callsWithFlags[0], false);
  });

  it("/premium execute mengirim deferReply({ _immediate: true }) dan tidak menduplikasi getUserProfile untuk self", async (t) => {
    const cacheManager = require("../src/managers/cacheManager");
    const infoViewPath = require.resolve("../src/premium/premiumInfoView");
    const premiumPath = require.resolve("../plugin/premium/premium");
    const originalGetUserProfile = cacheManager.getUserProfile;
    const originalInfoViewModule = require.cache[infoViewPath];
    const originalPremiumModule = require.cache[premiumPath];

    let profileCalls = 0;
    let infoCalls = 0;
    cacheManager.getUserProfile = async (userId) => {
      profileCalls += 1;
      return { userId, is_premium: false };
    };

    require.cache[infoViewPath] = {
      id: infoViewPath,
      filename: infoViewPath,
      loaded: true,
      exports: {
        runInfo: async () => {
          infoCalls += 1;
          return { ok: true };
        },
      },
    };
    delete require.cache[premiumPath];

    t.after(() => {
      cacheManager.getUserProfile = originalGetUserProfile;
      if (originalInfoViewModule) {
        require.cache[infoViewPath] = originalInfoViewModule;
      } else {
        delete require.cache[infoViewPath];
      }
      if (originalPremiumModule) {
        require.cache[premiumPath] = originalPremiumModule;
      } else {
        delete require.cache[premiumPath];
      }
    });

    const premiumCommand = require("../plugin/premium/premium");
    const deferCalls = [];
    const mockInteraction = {
      user: { id: "user-123" },
      options: {
        getSubcommand: () => "info",
        getUser: () => null,
      },
      async deferReply(opts) {
        deferCalls.push(opts);
      },
    };

    await premiumCommand.execute(mockInteraction);
    assert.deepEqual(deferCalls, [{ _immediate: true }]);
    assert.equal(profileCalls, 1);
    assert.equal(infoCalls, 1);
  });

  it("buildConfirmPayload membaca ui.email resmi", () => {
    const originalEmail = ui.email;
    try {
      const payload = buildConfirmPayload();
      const serialized = JSON.stringify(payload);
      assert.match(serialized, /support@naurahoshino\.cv/);

      ui.email = "custom-test@naurahoshino.cv";
      const customPayload = buildConfirmPayload();
      assert.match(
        JSON.stringify(customPayload),
        /custom-test@naurahoshino\.cv/,
      );
    } finally {
      ui.email = originalEmail;
    }
  });
});
