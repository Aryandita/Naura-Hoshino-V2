"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const handlers = require("../src/interactions/buttons/arcade");
const redis = require("../src/managers/redisManager");
const currency = require("../src/survival/engines/currency");

for (const game of ["trivia", "rhythm"]) {
  test(`${game} membayar kemenangan dalam MP seperti mata uang taruhan`, async (t) => {
    const session =
      game === "trivia"
        ? { userId: "123", bet: 20, answerIndex: 1 }
        : { userId: "123", bet: 20, targetSequence: ["RED"], userInputs: [] };
    t.mock.method(redis, "get", async () => JSON.stringify(session));
    t.mock.method(redis, "del", async () => 1);
    const reward = t.mock.method(currency, "reward", async () => 40);
    let payload;
    const interaction = {
      customId:
        game === "trivia"
          ? "arcade_trivia_session_1"
          : "arcade_rhythm_session_RED",
      user: { id: "123" },
      deferUpdate: async () => {},
      editReply: async (value) => {
        payload = value;
      },
    };
    await handlers
      .find((item) => item.label === `arcade-${game}`)
      .handler(interaction);
    assert.equal(reward.mock.calls.length, 1);
    assert.deepEqual(reward.mock.calls[0].arguments, [
      currency.MEDAL,
      { userId: "123" },
      40,
    ]);
    assert.match(JSON.stringify(payload.components), /40 MP/);
  });
}

test("dua jawaban trivia bersamaan hanya menghasilkan satu hadiah", async (t) => {
  let session = JSON.stringify({ userId: "123", bet: 20, answerIndex: 1 });
  t.mock.method(redis, "get", async () => session);
  t.mock.method(redis, "del", async () => {
    session = null;
  });
  const reward = t.mock.method(currency, "reward", async () => 40);
  const interaction = () => ({
    customId: "arcade_trivia_uniqueconcurrency_1",
    user: { id: "123" },
    deferUpdate: async () => {},
    editReply: async () => {},
    reply: async () => {},
  });
  const handler = handlers.find((item) => item.label === "arcade-trivia");
  await Promise.all([
    handler.handler(interaction()),
    handler.handler(interaction()),
  ]);
  assert.equal(reward.mock.calls.length, 1);
});
