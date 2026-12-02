"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const RealtimeBridge = require("./realtimeBridge");

function fixture(user, auth = {}, member = true) {
  const handlers = {};
  const rooms = [];
  const session = user
    ? { passport: { user }, reload: (callback) => callback(null) }
    : {};
  const socket = {
    id: "socket",
    connected: true,
    handshake: { auth },
    request: { session },
    on: (event, handler) => {
      handlers[event] = handler;
    },
    join: (room) => rooms.push(room),
    leave() {},
    emit() {},
  };
  const io = {
    on: (_event, handler) => handler(socket),
    to: () => ({ emit() {} }),
    emit() {},
  };
  const guild = {
    members: {
      fetch: async () => {
        if (!member) throw new Error("not a member");
        return { id: user.id };
      },
    },
  };
  const bridge = Object.create(RealtimeBridge.prototype);
  Object.assign(bridge, {
    io,
    client: { guilds: { cache: new Map([["42", guild]]) } },
    presenceMap: new Map(),
  });
  bridge._setupSocketHandlers();
  return { bridge, socket, handlers, rooms };
}

test("handshake palsu tidak memberi akses room pribadi", async () => {
  const { handlers, rooms } = fixture(null, {
    userId: "victim",
    guildIds: ["42"],
  });
  await handlers.subscribe(["user:victim", "guild:42", "global", null]);
  assert.deepEqual(rooms.sort(), ["global", "global"]);
});

test("room pribadi memakai sesi dan keanggotaan Discord", async () => {
  const { handlers, rooms } = fixture(
    { id: "owner", guilds: [{ id: "42" }] },
    { userId: "victim", guildIds: ["43"] },
  );
  await handlers.subscribe([
    "user:owner",
    "user:victim",
    "guild:42",
    "guild:43",
    "economy:private",
  ]);
  assert.ok(rooms.includes("user:owner"));
  assert.ok(rooms.includes("guild:42"));
  assert.ok(!rooms.includes("user:victim"));
  assert.ok(!rooms.includes("guild:43"));
  assert.ok(!rooms.includes("economy:private"));
});

test("guild ditolak jika keanggotaan tidak dapat diverifikasi", async () => {
  const { handlers, rooms } = fixture(
    { id: "owner", guilds: [{ id: "42" }] },
    {},
    false,
  );
  await handlers.subscribe(["guild:42"]);
  assert.ok(!rooms.includes("guild:42"));
});

test("transaksi dikirim hanya ke sesi pengirim dan penerima yang masih sah", async () => {
  let target;
  const events = [];
  const bridge = Object.create(RealtimeBridge.prototype);
  const makeSocket = (id, expired) => ({
    rooms: new Set([`user:${id}`]),
    request: {
      session: {
        passport: { user: { id } },
        reload: (cb) => cb(expired ? new Error("expired") : null),
      },
    },
    emit: (name, data) => events.push({ id, name, data }),
  });
  bridge.io = {
    in: (rooms) => {
      target = rooms;
      return {
        fetchSockets: async () => [
          makeSocket("sender", false),
          makeSocket("receiver", true),
        ],
      };
    },
  };
  await bridge._emitPrivate(
    ["user:sender", "user:receiver"],
    "economy:transaction",
    { grossAmount: 10 },
  );
  assert.deepEqual(target, ["user:sender", "user:receiver"]);
  assert.equal(events.length, 1);
  assert.equal(events[0].id, "sender");
  assert.equal(events[0].data.grossAmount, 10);
});

test("pengiriman strict meneruskan kegagalan Socket.IO untuk dicoba ulang", async () => {
  const bridge = Object.create(RealtimeBridge.prototype);
  bridge.io = {
    in: () => ({
      fetchSockets: async () => {
        throw new Error("socket unavailable");
      },
    }),
  };
  await assert.rejects(
    bridge._emitPrivate(
      ["user:sender"],
      "economy:transaction",
      {},
      { strict: true },
    ),
    /socket unavailable/,
  );
});

test("routing transfer tidak menyiarkan detail transaksi ke room publik", () => {
  const bridge = Object.create(RealtimeBridge.prototype);
  let sent;
  bridge._emitPrivate = (rooms, name, data) => {
    sent = { rooms, name, data };
  };
  bridge._handleEventBusEvent("economy:transaction", {
    from: "sender",
    to: "receiver",
    grossAmount: 10,
  });
  assert.deepEqual(sent.rooms, ["user:sender", "user:receiver"]);
  assert.equal(sent.name, "economy:transaction");
  assert.equal(sent.data.grossAmount, 10);
});

test("unsubscribe membatalkan subscribe yang masih memeriksa membership", async () => {
  const { bridge, handlers, rooms } = fixture({ id: "owner", guilds: [] });
  let finish;
  bridge._canSubscribe = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const pending = handlers.subscribe(["guild:42"]);
  handlers.unsubscribe(["guild:42"]);
  finish(true);
  await pending;
  assert.ok(!rooms.includes("guild:42"));
});

test("event guild tidak dikirim setelah keanggotaan dicabut", async () => {
  const { bridge, socket } = fixture({ id: "owner", guilds: [{ id: "42" }] });
  socket.rooms = new Set(["guild:42"]);
  let delivered = false;
  socket.emit = () => {
    delivered = true;
  };
  bridge.client.guilds.cache.get("42").members.fetch = async () => {
    throw new Error("not a member");
  };
  bridge.io.in = () => ({ fetchSockets: async () => [socket] });
  await bridge._emitPrivate(["guild:42"], "survival:territory:claimed", {});
  assert.equal(delivered, false);
});
