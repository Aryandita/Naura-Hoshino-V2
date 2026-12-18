"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { MessageFlags } = require("discord.js");
const {
  attachAutoAcknowledgeGuard,
  wrapInteractionSafe,
} = require("../src/events/interactionCreate");

test("Auto-Acknowledge Guard - harus mengabaikan interaction yang null atau tidak memiliki deferReply", () => {
  const cleanup1 = attachAutoAcknowledgeGuard(null);
  assert.equal(typeof cleanup1, "function");
  cleanup1();

  const cleanup2 = attachAutoAcknowledgeGuard({});
  assert.equal(typeof cleanup2, "function");
  cleanup2();
});

test("Auto-Acknowledge Guard - harus mengabaikan autocomplete interaction", () => {
  let deferCalled = false;
  const mockInteraction = {
    isAutocomplete: () => true,
    deferReply: async () => {
      deferCalled = true;
    },
    replied: false,
    deferred: false,
  };

  const cleanup = attachAutoAcknowledgeGuard(mockInteraction, 50);
  return new Promise((resolve) => {
    setTimeout(() => {
      cleanup();
      assert.equal(deferCalled, false);
      resolve();
    }, 100);
  });
});

test("Auto-Acknowledge Guard - harus memanggil deferReply dengan flags Ephemeral saat timeout tercapai", () => {
  let deferCalled = false;
  let passedOptions = null;

  const mockInteraction = {
    isAutocomplete: () => false,
    deferReply: async (opts) => {
      deferCalled = true;
      passedOptions = opts;
    },
    replied: false,
    deferred: false,
  };

  const cleanup = attachAutoAcknowledgeGuard(mockInteraction, 40);

  return new Promise((resolve) => {
    setTimeout(() => {
      cleanup();
      assert.equal(deferCalled, true);
      assert.deepEqual(passedOptions, { flags: MessageFlags.Ephemeral });
      resolve();
    }, 90);
  });
});

test("Auto-Acknowledge Guard - tidak memanggil deferReply bila dibatalkan sebelum timeout", () => {
  let deferCalled = false;

  const mockInteraction = {
    isAutocomplete: () => false,
    deferReply: async () => {
      deferCalled = true;
    },
    replied: false,
    deferred: false,
  };

  const cleanup = attachAutoAcknowledgeGuard(mockInteraction, 80);
  cleanup(); // Dibatalkan langsung

  return new Promise((resolve) => {
    setTimeout(() => {
      assert.equal(deferCalled, false);
      resolve();
    }, 120);
  });
});

test("Auto-Acknowledge Guard - tidak memanggil deferReply bila interaction sudah replied atau deferred", () => {
  let deferCalled1 = false;
  let deferCalled2 = false;

  const mockInteractionReplied = {
    isAutocomplete: () => false,
    deferReply: async () => {
      deferCalled1 = true;
    },
    replied: true,
    deferred: false,
  };

  const mockInteractionDeferred = {
    isAutocomplete: () => false,
    deferReply: async () => {
      deferCalled2 = true;
    },
    replied: false,
    deferred: true,
  };

  const cleanup1 = attachAutoAcknowledgeGuard(mockInteractionReplied, 40);
  const cleanup2 = attachAutoAcknowledgeGuard(mockInteractionDeferred, 40);

  return new Promise((resolve) => {
    setTimeout(() => {
      cleanup1();
      cleanup2();
      assert.equal(deferCalled1, false);
      assert.equal(deferCalled2, false);
      resolve();
    }, 90);
  });
});

test("wrapInteractionSafe - polyfill interaction.options saat undefined", () => {
  const buttonInteraction = {
    customId: "arcade_daily",
    user: { id: "123" },
  };

  wrapInteractionSafe(buttonInteraction);

  assert.ok(buttonInteraction.options);
  assert.equal(typeof buttonInteraction.options.getString, "function");
  assert.equal(buttonInteraction.options.getString("kesulitan"), null);
  assert.equal(buttonInteraction.options.getInteger("taruhan"), null);
  assert.equal(buttonInteraction.options.getUser("lawan"), null);
});

test("wrapInteractionSafe - memastikan flag IsComponentsV2 otomatis disematkan pada Container V2", async () => {
  let passedReplyOpts = null;
  const mockInteraction = {
    reply: async (opts) => {
      passedReplyOpts = opts;
    },
  };

  wrapInteractionSafe(mockInteraction);

  // Simulasi payload container V2 yang salah ditimpa hanya dengan flags: Ephemeral
  await mockInteraction.reply({
    flags: MessageFlags.Ephemeral,
    components: [{ type: 17, components: [] }],
  });

  assert.ok(passedReplyOpts);
  assert.equal(
    passedReplyOpts.flags & MessageFlags.IsComponentsV2,
    MessageFlags.IsComponentsV2,
    "Flag IsComponentsV2 harus aktif saat components bertipe 17",
  );
  assert.equal(
    passedReplyOpts.flags & MessageFlags.Ephemeral,
    MessageFlags.Ephemeral,
    "Flag Ephemeral tetap dipertahankan",
  );
});

test("wrapInteractionSafe lazyDefer fast path: deferReply + editReply cepat langsung membalas lewat reply tanpa defer/webhook", async () => {
  let deferCalls = 0;
  let editCalls = 0;
  const replyPayloads = [];
  const mockMessage = { id: "msg-fast-1", edit: async () => mockMessage };

  const interaction = {
    deferred: false,
    replied: false,
    _lazyDeferMs: 250,
    isChatInputCommand: () => true,
    isRepliable: () => true,
    async deferReply() {
      deferCalls += 1;
      this.deferred = true;
    },
    async reply(opts) {
      replyPayloads.push(opts);
      this.replied = true;
      return { resource: { message: mockMessage } };
    },
    async editReply(opts) {
      editCalls += 1;
      return opts;
    },
  };

  wrapInteractionSafe(interaction);
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  assert.equal(deferCalls, 0);
  assert.equal(interaction._lazyDeferActive, true);

  const result = await interaction.editReply({
    components: [{ type: 17, components: [] }],
  });

  assert.equal(deferCalls, 0);
  assert.equal(editCalls, 0);
  assert.equal(replyPayloads.length, 1);
  assert.equal(replyPayloads[0].withResponse, true);
  assert.equal(
    replyPayloads[0].flags & MessageFlags.Ephemeral,
    MessageFlags.Ephemeral,
  );
  assert.equal(
    replyPayloads[0].flags & MessageFlags.IsComponentsV2,
    MessageFlags.IsComponentsV2,
  );
  assert.equal(result, mockMessage);
  assert.equal(interaction._lazyDeferActive, false);
});

test("wrapInteractionSafe lazyDefer slow path: melewati batas waktu memicu deferReply lalu editReply", async () => {
  let deferCalls = 0;
  let editCalls = 0;
  let replyCalls = 0;

  const interaction = {
    deferred: false,
    replied: false,
    _lazyDeferMs: 160,
    isChatInputCommand: () => true,
    async deferReply() {
      deferCalls += 1;
      this.deferred = true;
    },
    async reply() {
      replyCalls += 1;
    },
    async editReply(opts) {
      editCalls += 1;
      return { edited: opts };
    },
  };

  wrapInteractionSafe(interaction);
  await interaction.deferReply();
  assert.equal(deferCalls, 0);

  await new Promise((resolve) => setTimeout(resolve, 210));
  assert.equal(deferCalls, 1);

  const res = await interaction.editReply({ content: "hasil lambat" });
  assert.equal(replyCalls, 0);
  assert.equal(editCalls, 1);
  assert.equal(res.edited.content, "hasil lambat");
});

test("wrapInteractionSafe withResponse cache melewati fetchReply dan memakai channel message.edit", async () => {
  let originalFetchCalls = 0;
  let originalEditCalls = 0;
  const channelEdits = [];
  const editedMsg = {
    id: "msg-cached-1",
    edit: async (opts) => {
      channelEdits.push(opts);
      return editedMsg;
    },
  };

  const interaction = {
    deferred: false,
    replied: false,
    isChatInputCommand: () => true,
    isRepliable: () => true,
    async deferReply() {
      this.deferred = true;
    },
    async reply() {
      this.replied = true;
      return { resource: { message: editedMsg } };
    },
    async editReply() {
      originalEditCalls += 1;
      return editedMsg;
    },
    async fetchReply() {
      originalFetchCalls += 1;
      return editedMsg;
    },
  };

  wrapInteractionSafe(interaction);
  const firstMsg = await interaction.reply({ content: "loading" });
  assert.equal(firstMsg, editedMsg);

  const fetched = await interaction.fetchReply();
  assert.equal(fetched, editedMsg);
  assert.equal(originalFetchCalls, 0);

  await interaction.editReply({ content: "selesai" });
  assert.equal(channelEdits.length, 1);
  assert.equal(channelEdits[0].content, "selesai");
  assert.equal(originalEditCalls, 0);
});

test("wrapInteractionSafe editReply fallback ke webhook saat channel edit gagal atau ephemeral", async () => {
  let originalEditCalls = 0;
  const failingMsg = {
    id: "msg-fail-edit",
    edit: async () => {
      throw new Error("Missing Access");
    },
  };

  const pubInteraction = {
    deferred: false,
    replied: false,
    isChatInputCommand: () => true,
    isRepliable: () => true,
    async reply() {
      this.replied = true;
      return { resource: { message: failingMsg } };
    },
    async editReply(opts) {
      originalEditCalls += 1;
      return opts;
    },
  };
  wrapInteractionSafe(pubInteraction);
  await pubInteraction.reply({ content: "publik" });
  await pubInteraction.editReply({ content: "edit fallback" });
  assert.equal(originalEditCalls, 1);

  let ephMsgEditCalls = 0;
  let ephWebhookEditCalls = 0;
  const ephMsg = {
    id: "msg-eph",
    edit: async () => {
      ephMsgEditCalls += 1;
      return ephMsg;
    },
  };
  const ephInteraction = {
    deferred: false,
    replied: false,
    isChatInputCommand: () => true,
    isRepliable: () => true,
    async reply() {
      this.replied = true;
      return { resource: { message: ephMsg } };
    },
    async editReply(opts) {
      ephWebhookEditCalls += 1;
      return opts;
    },
  };
  wrapInteractionSafe(ephInteraction);
  await ephInteraction.reply({
    content: "rahasia",
    flags: MessageFlags.Ephemeral,
  });
  await ephInteraction.editReply({ content: "edit rahasia" });
  assert.equal(ephMsgEditCalls, 0);
  assert.equal(ephWebhookEditCalls, 1);
});

test("wrapInteractionSafe update dengan files otomatis deferUpdate lalu editReply; tanpa files langsung update", async () => {
  const fileCalls = [];
  const fileBtn = {
    deferred: false,
    replied: false,
    isButton: () => true,
    async deferUpdate() {
      fileCalls.push("deferUpdate");
      this.deferred = true;
    },
    async update() {
      fileCalls.push("originalUpdate");
    },
    async editReply(opts) {
      fileCalls.push("editReply");
      return opts;
    },
  };
  wrapInteractionSafe(fileBtn);
  const resWithFile = await fileBtn.update({
    content: "kartu",
    files: [{ name: "qris.jpg" }],
  });
  assert.deepEqual(fileCalls, ["deferUpdate", "editReply"]);
  assert.equal(resWithFile.files.length, 1);

  const plainCalls = [];
  const plainBtn = {
    deferred: false,
    replied: false,
    isButton: () => true,
    async deferUpdate() {
      plainCalls.push("deferUpdate");
      this.deferred = true;
    },
    async update(opts) {
      plainCalls.push("originalUpdate");
      return opts;
    },
    async editReply() {
      plainCalls.push("editReply");
    },
  };
  wrapInteractionSafe(plainBtn);
  const resPlain = await plainBtn.update({ content: "teks saja" });
  assert.deepEqual(plainCalls, ["originalUpdate"]);
  assert.equal(resPlain.content, "teks saja");
});
