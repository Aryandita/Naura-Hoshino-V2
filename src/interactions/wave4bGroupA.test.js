"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { handleComponent } = require("./router/componentRouter");
const {
  wrapInteractionSafe,
  attachAutoAcknowledgeGuard,
} = require("./router/interactionGuards");
const { respondError } = require("./safeExecute");
const handleAutocomplete = require("./autocomplete");

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function deferredInteraction(extra = {}) {
  const state = { editReply: [], followUp: [], reply: [] };
  const interaction = {
    deferred: true,
    replied: false,
    localeLang: "id",
    user: { id: "user-wave4b-a" },
    customId: "wave4b_unknown_999999",
    isButton: () => true,
    isModalSubmit: () => false,
    isAnySelectMenu: () => false,
    async reply(payload) {
      state.reply.push(payload);
      throw new Error("reply langsung tidak boleh dipanggil saat deferred");
    },
    async editReply(payload) {
      state.editReply.push(payload);
      return payload;
    },
    async followUp(payload) {
      state.followUp.push(payload);
      return payload;
    },
    async update() {},
    ...extra,
  };
  return { interaction, state };
}

describe("Wave 4B Grup A - stale component deferred", () => {
  it("A1: komponen basi yang di-auto-defer oleh guard diteruskan ke editReply lewat reply", async () => {
    const { interaction, state } = deferredInteraction({
      _autoDeferredByGuard: true,
    });
    wrapInteractionSafe(interaction);
    await handleComponent(interaction, {});
    await wait(2900);
    assert.equal(state.editReply.length, 1);
    assert.equal(state.reply.length, 0);
    assert.equal(state.followUp.length, 0);
  });

  it("A1-fix: komponen milik collector yang sudah deferred/replied tidak ditimpa atau dispam expired", async () => {
    const deferredByCollector = deferredInteraction({
      deferred: true,
      replied: false,
      _autoDeferredByGuard: false,
    });
    const repliedByCollector = deferredInteraction({
      deferred: false,
      replied: true,
    });
    wrapInteractionSafe(deferredByCollector.interaction);
    wrapInteractionSafe(repliedByCollector.interaction);
    await handleComponent(deferredByCollector.interaction, {});
    await handleComponent(repliedByCollector.interaction, {});
    await wait(2900);
    assert.equal(deferredByCollector.state.editReply.length, 0);
    assert.equal(deferredByCollector.state.followUp.length, 0);
    assert.equal(deferredByCollector.state.reply.length, 0);
    assert.equal(repliedByCollector.state.editReply.length, 0);
    assert.equal(repliedByCollector.state.followUp.length, 0);
    assert.equal(repliedByCollector.state.reply.length, 0);
  });
});

describe("Wave 4B Grup A - respondError lewat wrapper", () => {
  it("A2: respondError saat deferred memakai editReply, bukan followUp langsung", async () => {
    const { interaction, state } = deferredInteraction();
    wrapInteractionSafe(interaction);
    await respondError(interaction, "pesan galat uji");
    assert.equal(state.editReply.length, 1);
    assert.equal(state.reply.length, 0);
    assert.equal(state.followUp.length, 0);
  });

  it("A2: respondError saat replied memakai followUp lewat reply", async () => {
    const { interaction, state } = deferredInteraction({ replied: true });
    wrapInteractionSafe(interaction);
    await respondError(interaction, "pesan galat uji");
    assert.equal(state.followUp.length, 1);
    assert.equal(state.reply.length, 0);
    assert.equal(state.editReply.length, 0);
  });
});

describe("Wave 4B Grup A - autocomplete timeout", () => {
  it("A4: autocomplete yang tidak selesai dijawab respond([]) tepat sekali sebelum deadline", async () => {
    const respondCalls = [];
    const interaction = {
      commandName: "uji",
      responded: false,
      async respond(choices) {
        respondCalls.push(choices);
        this.responded = true;
      },
    };
    const client = {
      commands: new Map([
        [
          "uji",
          {
            autocomplete: () => new Promise(() => {}),
          },
        ],
      ]),
    };
    const startedAt = Date.now();
    await handleAutocomplete(interaction, client);
    const elapsed = Date.now() - startedAt;
    assert.equal(respondCalls.length, 1);
    assert.deepEqual(respondCalls[0], []);
    assert.ok(elapsed < 3000, "timeout harus sebelum batas Discord 3 detik");
    assert.ok(elapsed >= 2000, "timeout tidak boleh terlalu dini");
  });

  it("A4: hasil autocomplete cepat tetap dibatasi 25 pilihan dan dijawab sekali", async () => {
    const respondCalls = [];
    const choices = Array.from({ length: 30 }, (_, i) => ({
      name: "pilihan-" + i,
      value: "nilai-" + i,
    }));
    const interaction = {
      commandName: "uji",
      responded: false,
      async respond(payload) {
        respondCalls.push(payload);
        this.responded = true;
      },
    };
    const client = {
      commands: new Map([["uji", { autocomplete: async () => choices }]]),
    };
    await handleAutocomplete(interaction, client);
    assert.equal(respondCalls.length, 1);
    assert.equal(respondCalls[0].length, 25);
  });

  it("A4: autocomplete yang sudah menjawab sendiri tidak dijawab dua kali", async () => {
    const respondCalls = [];
    const interaction = {
      commandName: "uji",
      responded: false,
      async respond(payload) {
        respondCalls.push(payload);
        this.responded = true;
      },
    };
    const client = {
      commands: new Map([
        [
          "uji",
          {
            autocomplete: async (i) => {
              await i.respond([{ name: "-sendiri", value: "sendiri" }]);
              return [{ name: "lain", value: "lain" }];
            },
          },
        ],
      ]),
    };
    await handleAutocomplete(interaction, client);
    assert.equal(respondCalls.length, 1);
  });
});

describe("Wave 4B Grup A - gallery attachment hilang", () => {
  it("C1: referensi MEDIA_GALLERY yatim tanpa file tidak tersisa di payload", async () => {
    let captured = null;
    const interaction = {
      deferred: false,
      replied: false,
      async reply(payload) {
        captured = payload;
      },
      async editReply() {},
      async followUp() {},
      async update() {},
    };
    wrapInteractionSafe(interaction);
    await interaction.reply({
      components: [
        {
          type: 17,
          components: [
            {
              type: 12,
              items: [
                {
                  media: {
                    url: "attachment://wave4b-gallery-missing-zzz.png",
                  },
                },
              ],
            },
            { type: 10, content: "isi tetap ada" },
          ],
        },
      ],
    });
    assert.ok(captured);
    const serialized = JSON.stringify(captured);
    assert.equal(serialized.includes("wave4b-gallery-missing-zzz"), false);
    assert.equal(serialized.includes("attachment://"), false);
    assert.equal(serialized.includes("isi tetap ada"), true);
  });

  it("C1: gallery dengan file terlampir dipertahankan", async () => {
    let captured = null;
    const interaction = {
      deferred: false,
      replied: false,
      async reply(payload) {
        captured = payload;
      },
      async editReply() {},
      async followUp() {},
      async update() {},
    };
    wrapInteractionSafe(interaction);
    await interaction.reply({
      files: [{ name: "wave-ok.png" }],
      components: [
        {
          type: 17,
          components: [
            {
              type: 12,
              items: [{ media: { url: "attachment://wave-ok.png" } }],
            },
          ],
        },
      ],
    });
    assert.ok(captured);
    assert.equal(
      JSON.stringify(captured).includes("attachment://wave-ok.png"),
      true,
    );
  });
});

describe("Wave 5 - interaction reply race and 40060 recovery", () => {
  it("attachAutoAcknowledgeGuard melewati deferReply saat reply masih in-flight", async () => {
    let deferredCalled = 0;
    const interaction = {
      deferred: false,
      replied: false,
      async deferReply() {
        deferredCalled++;
      },
      async reply() {
        await wait(80);
        this.replied = true;
        return "ok";
      },
      async editReply() {},
    };
    wrapInteractionSafe(interaction);
    const cleanup = attachAutoAcknowledgeGuard(interaction, 20);
    try {
      const res = await interaction.reply({ content: "cepat" });
      assert.equal(res, "ok");
      assert.equal(deferredCalled, 0);
    } finally {
      cleanup();
    }
  });

  it("wrapInteractionSafe memulihkan 40060 pada reply lewat editReply", async () => {
    const edited = [];
    const interaction = {
      deferred: false,
      replied: false,
      async reply() {
        const err = new Error("Interaction has already been acknowledged.");
        err.code = 40060;
        throw err;
      },
      async editReply(payload) {
        edited.push(payload);
        return "recovered";
      },
    };
    wrapInteractionSafe(interaction);
    const res = await interaction.reply({ content: "pulih" });
    assert.equal(res, "recovered");
    assert.equal(edited.length, 1);
    assert.equal(edited[0].content, "pulih");
  });
});
