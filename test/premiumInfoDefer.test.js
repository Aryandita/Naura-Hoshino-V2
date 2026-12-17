"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const EventEmitter = require("node:events");
const { ComponentType, MessageFlags } = require("discord.js");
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

  it("runInfo memanggil deferUpdate sebelum editReply pada dropdown paket dan deferReply sebelum editReply pada tombol konfirmasi", async (t) => {
    const cardPath = require.resolve("../src/premium/premiumCard");
    const infoViewPath = require.resolve("../src/premium/premiumInfoView");
    const originalCardModule = require.cache[cardPath];
    const originalInfoViewModule = require.cache[infoViewPath];

    require.cache[cardPath] = {
      id: cardPath,
      filename: cardPath,
      loaded: true,
      exports: {
        buildTierCard: async () => null,
        toBuffer: () => null,
      },
    };
    delete require.cache[infoViewPath];

    t.after(() => {
      if (originalCardModule) {
        require.cache[cardPath] = originalCardModule;
      } else {
        delete require.cache[cardPath];
      }
      if (originalInfoViewModule) {
        require.cache[infoViewPath] = originalInfoViewModule;
      } else {
        delete require.cache[infoViewPath];
      }
    });

    const { runInfo } = require("../src/premium/premiumInfoView");
    const selectCollector = new EventEmitter();
    const buttonCollector = new EventEmitter();

    const messageObj = {
      createMessageComponentCollector({ componentType }) {
        if (componentType === ComponentType.StringSelect) {
          return selectCollector;
        }
        if (componentType === ComponentType.Button) {
          return buttonCollector;
        }
        return new EventEmitter();
      },
    };

    const rootInteraction = {
      user: { id: "user-123" },
      async editReply() {
        return messageObj;
      },
    };

    await runInfo(rootInteraction, { is_premium: false });

    const selectCalls = [];
    let selectEditPayload = null;
    const selectInteraction = {
      user: { id: "user-123" },
      values: ["tier_0"],
      async deferUpdate() {
        selectCalls.push("deferUpdate");
      },
      async update() {
        selectCalls.push("update");
      },
      async editReply(payload) {
        selectCalls.push("editReply");
        selectEditPayload = payload;
        return { ok: true };
      },
    };

    selectCollector.emit("collect", selectInteraction);
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepEqual(selectCalls, ["deferUpdate", "editReply"]);
    assert.ok(selectEditPayload);
    assert.deepEqual(selectEditPayload.attachments, []);
    assert.match(
      JSON.stringify(selectEditPayload),
      /premium_contact_owner_starter/,
    );

    const btnCalls = [];
    let btnDeferOpts = null;
    let btnEditPayload = null;
    const buttonInteraction = {
      user: { id: "user-123" },
      customId: "premium_contact_owner_starter",
      async deferReply(opts) {
        btnCalls.push("deferReply");
        btnDeferOpts = opts;
      },
      async reply() {
        btnCalls.push("reply");
      },
      async editReply(payload) {
        btnCalls.push("editReply");
        btnEditPayload = payload;
        return { ok: true };
      },
    };

    buttonCollector.emit("collect", buttonInteraction);
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepEqual(btnCalls, ["deferReply", "editReply"]);
    assert.deepEqual(btnDeferOpts, { flags: MessageFlags.Ephemeral });
    assert.ok(btnEditPayload);
    assert.match(JSON.stringify(btnEditPayload), /support@naurahoshino\.cv/);
  });
});
