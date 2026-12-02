"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const dns = require("node:dns");
const http = require("node:http");
const { EventEmitter } = require("node:events");
const {
  isPublicAddress,
  parsePublicWebhook,
  createPublicLookup,
} = require("./publicWebhook");
const dispatcher = require("../services/webhookDispatcher");
const farmWebhook = require("../services/farmNotificationWebhook");

test("webhook menolak alamat internal, link-local, dan IPv6 khusus", () => {
  for (const address of ["8.8.8.8", "2606:4700:4700::1111"])
    assert.equal(isPublicAddress(address), true, address);
  for (const address of [
    "127.0.0.1",
    "10.0.0.1",
    "169.254.169.254",
    "192.168.1.1",
    "100.64.0.1",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "64:ff9b::7f00:1",
  ])
    assert.equal(isPublicAddress(address), false, address);
  for (const url of [
    "http://127.0.0.1/",
    "http://[::ffff:127.0.0.1]/",
    "https://user:secret@example.org/",
    "file:///etc/passwd",
  ])
    assert.equal(parsePublicWebhook(url), null);
  assert.ok(parsePublicWebhook("https://example.org/webhook"));
});

test("lookup webhook hanya meneruskan alamat publik hasil resolusi", async () => {
  const resolve = (_host, _options, cb) =>
    cb(null, [
      { address: "127.0.0.1", family: 4 },
      { address: "8.8.8.8", family: 4 },
    ]);
  const lookup = createPublicLookup(resolve);
  const single = await new Promise((done, reject) =>
    lookup("example.org", {}, (err, address, family) =>
      err ? reject(err) : done({ address, family }),
    ),
  );
  assert.deepEqual(single, { address: "8.8.8.8", family: 4 });
  const all = await new Promise((done, reject) =>
    lookup("example.org", { all: true }, (err, addresses) =>
      err ? reject(err) : done(addresses),
    ),
  );
  assert.deepEqual(all, [{ address: "8.8.8.8", family: 4 }]);
});

test("DNS yang menunjuk ke jaringan internal ditolak sebelum koneksi webhook", async (t) => {
  t.mock.method(dns, "lookup", (_hostname, _options, cb) =>
    cb(null, [{ address: "127.0.0.1", family: 4 }]),
  );
  assert.equal(
    await dispatcher.dispatch("http://example.org/test", "test", {}),
    false,
  );
  assert.equal(
    (await farmWebhook.setWebhook("test-user", "http://127.0.0.1/test"))
      .success,
    false,
  );
});

test("webhook tidak mengikuti respons redirect", async (t) => {
  const request = t.mock.method(http, "request", (_url, options, callback) => {
    assert.equal(typeof options.lookup, "function");
    const fake = new EventEmitter();
    fake.end = () => callback({ statusCode: 302, resume() {} });
    return fake;
  });
  assert.equal(
    await dispatcher.dispatch("http://example.org/test", "test", {}),
    false,
  );
  assert.equal(request.mock.callCount(), 1);
});
