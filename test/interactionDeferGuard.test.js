"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  wrapInteractionSafe,
} = require("../src/interactions/router/interactionGuards");

test("wrapInteractionSafe forwards first deferReply and ignores duplicate deferReply calls", async () => {
  let deferCalls = 0;
  let lastOptions = null;

  const interaction = {
    deferred: false,
    replied: false,
    async deferReply(options) {
      deferCalls++;
      lastOptions = options;
      this.deferred = true;
      return "deferred-ok";
    },
  };

  wrapInteractionSafe(interaction);

  const first = await interaction.deferReply({ flags: 64 });
  assert.equal(first, "deferred-ok");
  assert.equal(deferCalls, 1);
  assert.deepEqual(lastOptions, { flags: 64 });

  const second = await interaction.deferReply();
  assert.equal(second, undefined);
  assert.equal(deferCalls, 1);
});

test("wrapInteractionSafe ignores deferReply when interaction is already replied", async () => {
  let deferCalls = 0;

  const interaction = {
    deferred: false,
    replied: true,
    async deferReply() {
      deferCalls++;
      return "should-not-run";
    },
  };

  wrapInteractionSafe(interaction);

  const res = await interaction.deferReply();
  assert.equal(res, undefined);
  assert.equal(deferCalls, 0);
});

test("wrapInteractionSafe coalesces concurrent in-flight deferReply calls into one request", async () => {
  let deferCalls = 0;
  let releaseDefer;
  const deferGate = new Promise((resolve) => {
    releaseDefer = resolve;
  });

  const interaction = {
    deferred: false,
    replied: false,
    async deferReply() {
      deferCalls++;
      await deferGate;
      this.deferred = true;
      return "coalesced-ok";
    },
  };

  wrapInteractionSafe(interaction);

  const p1 = interaction.deferReply({ flags: 64 });
  const p2 = interaction.deferReply();
  assert.equal(deferCalls, 1);

  releaseDefer();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1, "coalesced-ok");
  assert.equal(r2, "coalesced-ok");
  assert.equal(deferCalls, 1);
});

test("wrapInteractionSafe awaits in-flight deferReply before reply/editReply", async () => {
  let deferCalls = 0;
  let replyCalls = 0;
  let editReplyCalls = 0;
  let releaseDefer;
  const deferGate = new Promise((resolve) => {
    releaseDefer = resolve;
  });

  const interaction = {
    deferred: false,
    replied: false,
    async deferReply() {
      deferCalls++;
      await deferGate;
      this.deferred = true;
      return "deferred";
    },
    async reply() {
      replyCalls++;
      return "reply";
    },
    async editReply(options) {
      editReplyCalls++;
      this.replied = true;
      return { via: "editReply", options };
    },
  };

  wrapInteractionSafe(interaction);

  const deferPromise = interaction.deferReply();
  const replyPromise = interaction.reply({ content: "halo" });

  releaseDefer();
  await deferPromise;
  const replyRes = await replyPromise;

  assert.equal(deferCalls, 1);
  assert.equal(replyCalls, 0);
  assert.equal(editReplyCalls, 1);
  assert.equal(replyRes.via, "editReply");
});

test("wrapInteractionSafe absorbs DiscordAPIError[40060] on deferReply and routes editReply cleanly", async () => {
  let deferCalls = 0;
  let replyCalls = 0;
  let editReplyCalls = 0;

  const interaction = {
    deferred: false,
    replied: false,
    async deferReply() {
      deferCalls++;
      const err = new Error("Interaction has already been acknowledged.");
      err.code = 40060;
      throw err;
    },
    async reply() {
      replyCalls++;
      return "should-not-use-reply";
    },
    async editReply(options) {
      editReplyCalls++;
      return { via: "editReply", options };
    },
  };

  wrapInteractionSafe(interaction);

  const deferRes = await interaction.deferReply();
  assert.equal(deferRes, undefined);
  assert.equal(deferCalls, 1);

  const editRes = await interaction.editReply({ content: "queue" });
  assert.equal(replyCalls, 0);
  assert.equal(editReplyCalls, 1);
  assert.equal(editRes.via, "editReply");

  const secondDefer = await interaction.deferReply();
  assert.equal(secondDefer, undefined);
  assert.equal(deferCalls, 1);
});
