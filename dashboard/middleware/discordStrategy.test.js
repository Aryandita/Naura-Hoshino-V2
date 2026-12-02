"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const DiscordStrategy = require("./discordStrategy");
function makeStrategy(scope = ["identify", "guilds"]) {
  return new DiscordStrategy(
    {
      clientID: "dummy",
      clientSecret: "dummy",
      callbackURL: "https://example.test/callback",
      scope,
      state: true,
    },
    () => {},
  );
}
test("strategi memuat profil dan guild tanpa menyimpan token", async () => {
  const strategy = makeStrategy();
  const calls = [];
  strategy._oauth2.get = (url, token, callback) => {
    calls.push(url);
    callback(
      null,
      JSON.stringify(
        url.endsWith("/guilds")
          ? [{ id: "42", permissions: "32" }]
          : { id: "123", username: "Test" },
      ),
    );
  };
  const profile = await new Promise((resolve, reject) =>
    strategy.userProfile("dummy-token", (error, value) =>
      error ? reject(error) : resolve(value),
    ),
  );
  assert.equal(profile.id, "123");
  assert.equal(profile.guilds[0].id, "42");
  assert.equal(Object.hasOwn(profile, "accessToken"), false);
  assert.equal(calls.length, 2);
});
test("strategi meneruskan kegagalan fetch dan JSON rusak", async () => {
  const strategy = makeStrategy();
  strategy._oauth2.get = (_url, _token, callback) => callback(null, "invalid");
  await assert.rejects(
    new Promise((resolve, reject) =>
      strategy.userProfile("dummy", (error, value) =>
        error ? reject(error) : resolve(value),
      ),
    ),
    SyntaxError,
  );
});
test("state menolak nilai salah dan tidak bisa dipakai ulang", async () => {
  const strategy = makeStrategy();
  const request = { session: {} };
  const store = strategy._stateStore;
  const issue = () =>
    new Promise((resolve, reject) =>
      store.store(request, (error, value) =>
        error ? reject(error) : resolve(value),
      ),
    );
  const verify = (value) =>
    new Promise((resolve, reject) =>
      store.verify(request, value, (error, valid) =>
        error ? reject(error) : resolve(valid),
      ),
    );
  let state = await issue();
  assert.equal(await verify("wrong"), false);
  state = await issue();
  assert.equal(await verify(state), true);
  assert.equal(await verify(state), false);
});

test("profil lama tidak meneruskan token ke sesi dan respons", () => {
  const input = {
    id: "123",
    accessToken: "dummy",
    refreshToken: "dummy",
    guilds: [{ id: "42", permissions: "32" }],
  };
  const safe = DiscordStrategy.sanitizeProfile(input);
  assert.deepEqual(safe, {
    id: "123",
    guilds: [{ id: "42", permissions: "32" }],
  });
  assert.equal(input.accessToken, "dummy");
});

test("state yang hilang dan profil tanpa guild ditangani aman", async () => {
  const strategy = makeStrategy(["identify"]);
  strategy._oauth2.get = (_url, _token, cb) =>
    cb(null, JSON.stringify({ id: "123" }));
  const profile = await new Promise((resolve, reject) =>
    strategy.userProfile("dummy", (error, value) =>
      error ? reject(error) : resolve(value),
    ),
  );
  assert.equal(profile.guilds, undefined);
  const ok = await new Promise((resolve, reject) =>
    strategy._stateStore.verify({ session: {} }, undefined, (error, valid) =>
      error ? reject(error) : resolve(valid),
    ),
  );
  assert.equal(ok, false);
});

test("kesalahan API dan respons daftar guild yang tidak valid diteruskan", async () => {
  const strategy = makeStrategy();
  const fetchProfile = () =>
    new Promise((resolve, reject) =>
      strategy.userProfile("dummy", (error, value) =>
        error ? reject(error) : resolve(value),
      ),
    );
  strategy._oauth2.get = (_url, _token, cb) =>
    cb(new Error("network unavailable"));
  await assert.rejects(fetchProfile(), {
    name: "InternalOAuthError",
    message: "Gagal mengambil profil Discord",
  });
  strategy._oauth2.get = (url, _token, cb) =>
    cb(
      null,
      JSON.stringify(
        url.endsWith("/guilds") ? { message: "invalid" } : { id: "123" },
      ),
    );
  await assert.rejects(fetchProfile(), /Daftar guild Discord tidak valid/);
});
