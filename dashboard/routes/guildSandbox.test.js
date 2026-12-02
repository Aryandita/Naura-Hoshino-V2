"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const createGuildRouter = require("./guild");
const guildSettings = require("../../src/managers/guildSettingsService");

test("pengaturan sandbox mobile hanya tersimpan dalam sesi, tanpa query database", async (t) => {
  const read = t.mock.method(guildSettings, "getGuildSetting", async () => {
    throw new Error("database should not be used");
  });
  const update = t.mock.method(
    guildSettings,
    "updateGuildSetting",
    async () => {
      throw new Error("database should not be used");
    },
  );
  const router = createGuildRouter({});
  const handler = (method) =>
    router.stack
      .find(
        (layer) =>
          layer.route?.path === "/api/guild/:id/settings" &&
          layer.route.methods[method],
      )
      .route.stack.at(-1).handle;
  const response = () => ({
    json(body) {
      this.body = body;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
  });
  const session = {};
  const write = response();
  await handler("post")(
    {
      isSandbox: true,
      guildId: "sandbox",
      session,
      body: { prefix: "!", modules: { music: false, arbitrary: true } },
    },
    write,
  );
  assert.equal(write.body.success, true);
  assert.equal(write.body.isSandbox, true);
  const result = response();
  await handler("get")(
    { isSandbox: true, guildId: "sandbox", session },
    result,
  );
  assert.equal(result.body.prefix, "!");
  assert.equal(result.body.modules.music, false);
  assert.equal(result.body.modules.arbitrary, undefined);
  assert.equal(read.mock.callCount(), 0);
  assert.equal(update.mock.callCount(), 0);
});
