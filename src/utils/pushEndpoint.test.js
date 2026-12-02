"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isAllowedPushEndpoint } = require("./pushEndpoint");
const { sendPushNotification } = require("../services/webPushService");
const { pushState } = require("../../dashboard/routes/api/helpers");
const { createRouter } = require("../../dashboard/routes/api/admin");

test("endpoint push menerima hanya penyedia HTTPS yang didukung", () => {
  for (const url of [
    "https://fcm.googleapis.com/fcm/send/id",
    "https://updates.push.services.mozilla.com/wpush/v2/id",
    "https://web.push.apple.com/id",
  ])
    assert.equal(isAllowedPushEndpoint(url), true);
  for (const url of [
    "https://127.0.0.1/private",
    "https://fcm.googleapis.com.evil.test/id",
    "https://fcm.googleapis.com@evil.test/id",
    "https://evil.test/?fcm.googleapis.com",
    "http://fcm.googleapis.com/id",
    "https://fcm.googleapis.com:444/id",
    "https://fcm.googleapis.com/id#fragment",
    "https://push.apple.com/id",
  ])
    assert.equal(isAllowedPushEndpoint(url), false);
});

test("pendaftaran push menolak tujuan internal sebelum disimpan", async (t) => {
  const save = t.mock.method(pushState, "setSubscription", async () => {});
  t.mock.method(pushState, "getSubscribersCount", async () => 1);
  const handler = createRouter().stack.find(
    (layer) => layer.route?.path === "/push/subscribe",
  ).route.stack[0].handle;
  const response = () => ({
    statusCode: 200,
    status(value) {
      this.statusCode = value;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  });
  const blocked = response();
  await handler(
    { body: { subscription: { endpoint: "https://127.0.0.1/private" } } },
    blocked,
  );
  assert.equal(blocked.statusCode, 400);
  assert.equal(save.mock.callCount(), 0);
  const allowed = response();
  await handler(
    {
      body: {
        subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/id" },
      },
    },
    allowed,
  );
  assert.equal(allowed.statusCode, 200);
  assert.equal(save.mock.callCount(), 1);
});

test("pengiriman push menolak endpoint berbahaya dan tidak mengikuti redirect", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => ({
    status: 201,
  }));
  assert.equal(
    (await sendPushNotification({ endpoint: "https://127.0.0.1/private" }, {}))
      .success,
    false,
  );
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(
    (
      await sendPushNotification(
        { endpoint: "https://fcm.googleapis.com/fcm/send/id" },
        {},
      )
    ).success,
    true,
  );
  assert.equal(fetch.mock.calls[0].arguments[1].redirect, "error");
  assert.ok(fetch.mock.calls[0].arguments[1].signal);
});
