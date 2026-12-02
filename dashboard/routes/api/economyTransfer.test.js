"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRouter } = require("./economy");
const cacheManager = require("../../../src/managers/cacheManager");
const { schemas } = require("../../middleware/validation");

test("transfer meminta identitas transaksi UUID v4", () => {
  const input = { amount: 100, target: "22345678901234567" };
  assert.equal(schemas.TransferRequest.safeParse(input).success, false);
  assert.equal(
    schemas.TransferRequest.safeParse({
      ...input,
      requestId: "12345678-1234-4234-8234-123456789abc",
    }).success,
    true,
  );
  assert.equal(
    schemas.TransferRequest.safeParse({ ...input, requestId: "not-a-uuid" })
      .success,
    false,
  );
});

test("transfer dashboard memanggil transaksi dan melaporkan kegagalan", async (t) => {
  let result = { ok: true };
  let replay = null;
  const calls = [];
  t.mock.method(cacheManager, "getProfileTransferReplay", async () => replay);
  t.mock.method(cacheManager, "transferProfileWallet", async (...args) => {
    calls.push(args);
    return result;
  });
  const router = createRouter({});
  const handler = router.stack
    .find((layer) => layer.route?.path === "/economy/transfer")
    .route.stack.at(-1).handle;
  const request = {
    user: { id: "12345678901234567" },
    validated: {
      target: "22345678901234567",
      amount: 100,
      requestId: "12345678-1234-4234-8234-123456789abc",
    },
  };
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
  let res = response();
  await handler(request, res);
  assert.equal(res.body.success, true);
  assert.deepEqual(calls.pop(), [
    request.user.id,
    request.validated.target,
    100,
    {
      requestId: request.validated.requestId,
      requestTarget: request.validated.target,
    },
  ]);
  result = { ok: false, reason: "error" };
  res = response();
  await handler(request, res);
  assert.equal(res.statusCode, 503);
  result = { ok: false, reason: "insufficient" };
  res = response();
  await handler(request, res);
  assert.equal(res.statusCode, 400);
  replay = { ok: true };
  request.validated.target = "nama-yang-tidak-lagi-tercache";
  res = response();
  await handler(request, res);
  assert.equal(res.body.success, true);
});
