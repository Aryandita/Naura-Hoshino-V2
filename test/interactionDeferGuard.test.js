"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { wrapInteractionSafe } = require("../src/interactions/router/interactionGuards");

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
