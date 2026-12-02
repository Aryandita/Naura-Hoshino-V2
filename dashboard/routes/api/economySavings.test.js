"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRouter } = require("./economy");
const cacheManager = require("../../../src/managers/cacheManager");

test("setoran dan penarikan dashboard memakai pemindahan atomik dan melaporkan error", async (t) => {
  const calls = [];
  let result = { ok: true };
  t.mock.method(cacheManager, "moveProfileSavings", async (...args) => {
    calls.push(args);
    return result;
  });
  const router = createRouter({});
  const handler = (path) =>
    router.stack.find((layer) => layer.route?.path === path).route.stack.at(-1)
      .handle;
  const response = () => ({
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  });
  const request = { user: { id: "user" }, validated: { amount: 100 } };
  let res = response();
  await handler("/economy/deposit")(request, res);
  assert.equal(res.body.success, true);
  assert.deepEqual(calls.pop(), ["user", 100, true]);
  result = { ok: false, reason: "insufficient" };
  res = response();
  await handler("/economy/withdraw")(request, res);
  assert.equal(res.statusCode, 400);
  assert.deepEqual(calls.pop(), ["user", 100, false]);
  result = { ok: false, reason: "error" };
  res = response();
  await handler("/economy/deposit")(request, res);
  assert.equal(res.statusCode, 503);
});
