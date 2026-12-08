"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { redactSecrets } = require("../src/managers/logWriter");
const handleAutocomplete = require("../src/interactions/autocomplete");
const redisManager = require("../src/managers/redisManager");
const pomodoroCommand = require("../plugin/utility/pomodoro");
const ownerRoutes = require("../dashboard/routes/owner");
const cacheManager = require("../src/managers/cacheManager");
const UserProfile = require("../src/models/UserProfile");
const UserSurvival = require("../src/models/UserSurvival");

test("logWriter redactSecrets meredaksi env key berprefiks dan Authorization Bearer tanpa merusak max_tokens", () => {
  const sample = [
    "DISCORD_TOKEN=secret.discord.value",
    'GROQ_API_KEY="gsk_super_secret"',
    "DB_PASSWORD='pg-pass-123'",
    "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
    "max_tokens=1024",
  ].join(" ");

  const redacted = redactSecrets(sample);
  assert.match(redacted, /DISCORD_TOKEN=\[REDACTED\]/);
  assert.match(redacted, /GROQ_API_KEY="\[REDACTED\]"/);
  assert.match(redacted, /DB_PASSWORD='\[REDACTED\]'/);
  assert.match(redacted, /Bearer \[REDACTED\]/);
  assert.match(redacted, /max_tokens=1024/);
  assert.doesNotMatch(redacted, /secret\.discord\.value/);
  assert.doesNotMatch(redacted, /gsk_super_secret/);
  assert.doesNotMatch(redacted, /pg-pass-123/);
  assert.doesNotMatch(redacted, /eyJhbGciOi/);
});

test("autocomplete tidak memicu unhandledRejection bila handler reject setelah timeout", async (t) => {
  let unhandled = 0;
  const onUnhandled = () => {
    unhandled++;
  };
  process.on("unhandledRejection", onUnhandled);
  t.after(() => process.off("unhandledRejection", onUnhandled));

  const responded = [];
  const interaction = {
    commandName: "slow-cmd",
    responded: false,
    respond: async (choices) => {
      responded.push(choices);
      interaction.responded = true;
    },
  };
  const client = {
    commands: new Map([
      [
        "slow-cmd",
        {
          autocomplete: () =>
            new Promise((_resolve, reject) => {
              const timer = setTimeout(
                () => reject(new Error("late failure")),
                2650,
              );
              timer.unref?.();
            }),
        },
      ],
    ]),
  };

  await handleAutocomplete(interaction, client);
  assert.equal(responded.length, 1);
  assert.deepEqual(responded[0], []);

  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal(unhandled, 0);
});

test("redisManager.increment memakai Lua atomic eval saat client.eval tersedia dan TTL diberikan", async (t) => {
  const origClient = redisManager.client;
  const origConnected = redisManager.isConnected;
  const origReady = redisManager.isReady;
  const evalCalls = [];

  redisManager.client = {
    isReady: true,
    eval: async (script, opts) => {
      evalCalls.push({ script, opts });
      return 1;
    },
  };
  redisManager.isConnected = true;
  Object.defineProperty(redisManager, "isReady", {
    configurable: true,
    get: () => true,
  });

  t.after(() => {
    delete redisManager.isReady;
    redisManager.client = origClient;
    redisManager.isConnected = origConnected;
    if (origReady !== undefined) {
      Object.defineProperty(redisManager, "isReady", {
        configurable: true,
        get: () =>
          Boolean(redisManager.isConnected && redisManager.client?.isReady),
      });
    }
  });

  const val = await redisManager.increment("rl:test:1", 60);
  assert.equal(val, 1);
  assert.equal(evalCalls.length, 1);
  assert.match(evalCalls[0].script, /INCR/);
  assert.match(evalCalls[0].script, /EXPIRE/);
  assert.deepEqual(evalCalls[0].opts, {
    keys: ["rl:test:1"],
    arguments: ["60"],
  });
});

test("pomodoro collector end selain time tetap membersihkan interval dan activePomodoros", async () => {
  let activeCollector = null;
  let replied = 0;
  const makeInteraction = () => ({
    user: {
      id: "777777777777777777",
      username: "Tester",
      displayName: "Tester",
    },
    member: { voice: null },
    options: {
      getSubcommand: () => "start",
      getInteger: () => 1,
      getBoolean: () => false,
    },
    reply: async () => {
      replied++;
      return {
        edit: async () => {},
        createMessageComponentCollector: () => {
          activeCollector = new EventEmitter();
          activeCollector.stop = () => {};
          return activeCollector;
        },
      };
    },
  });

  await pomodoroCommand.execute(makeInteraction());
  assert.ok(activeCollector, "collector harus dibuat saat start");
  activeCollector.emit("end", new Map(), "messageDelete");

  await new Promise((resolve) => setTimeout(resolve, 20));
  await pomodoroCommand.execute(makeInteraction());
  assert.equal(replied, 2, "sesi kedua harus diizinkan setelah end non-time");
  activeCollector?.emit("end", new Map(), "cleanup");
});

test("owner /api/owner/eco_reset memvalidasi snowflake, flush cache, bersihkan _uncertainWrites, dan hapus dalam transaksi", async (t) => {
  const origFlushUser = cacheManager.flushUser;
  const origDeleteCache = redisManager.deleteCache;
  const origProfileDestroy = UserProfile.destroy;
  const origSurvivalDestroy = UserSurvival.destroy;
  const origTx = UserProfile.sequelize.transaction;

  const events = [];
  const cleanId = "123456789012345678";
  const profileUncertain = cacheManager._uncertainWrites.get(
    cacheManager.writeQueue,
  );
  profileUncertain.set(cleanId, { wallet: 500 });
  cacheManager.writeQueue.set(cleanId, { wallet: 500 });
  cacheManager.survivalQueue.set(cleanId, { sukamajuCoins: 100 });

  cacheManager.flushUser = async (id) => {
    events.push(["flush", id]);
  };
  redisManager.deleteCache = async (key) => {
    events.push(["redis", key]);
  };
  UserProfile.sequelize.transaction = async (fn) => {
    events.push(["tx-begin"]);
    const fakeTx = { id: "tx-eco-reset" };
    return fn(fakeTx);
  };
  UserProfile.destroy = async (opts) => {
    events.push(["destroy-profile", opts]);
    return 1;
  };
  UserSurvival.destroy = async (opts) => {
    events.push(["destroy-survival", opts]);
    return 1;
  };

  t.after(() => {
    cacheManager.flushUser = origFlushUser;
    redisManager.deleteCache = origDeleteCache;
    UserProfile.destroy = origProfileDestroy;
    UserSurvival.destroy = origSurvivalDestroy;
    UserProfile.sequelize.transaction = origTx;
    cacheManager.writeQueue.delete(cleanId);
    cacheManager.survivalQueue.delete(cleanId);
    profileUncertain.delete(cleanId);
  });

  const router = ownerRoutes({ guilds: { cache: new Map() } });
  const layer = router.stack.find(
    (l) => l.route?.path === "/api/owner/eco_reset" && l.route.methods.post,
  );
  assert.ok(layer, "POST /api/owner/eco_reset harus terdaftar");
  const handler = layer.route.stack[0].handle;

  const makeRes = () => {
    let statusCode = 200;
    let body = null;
    return {
      status(c) {
        statusCode = c;
        return this;
      },
      json(d) {
        body = d;
        return this;
      },
      getStatus: () => statusCode,
      getBody: () => body,
    };
  };

  const invalidRes = makeRes();
  await handler({ body: { targetId: "not-a-snowflake" } }, invalidRes);
  assert.equal(invalidRes.getStatus(), 400);

  const okRes = makeRes();
  await handler({ body: { targetId: cleanId } }, okRes);
  assert.equal(okRes.getStatus(), 200);
  assert.equal(okRes.getBody().success, true);
  assert.equal(profileUncertain.has(cleanId), false);
  assert.equal(cacheManager.writeQueue.has(cleanId), false);
  assert.equal(cacheManager.survivalQueue.has(cleanId), false);
  assert.ok(
    events.some(
      ([tag, opts]) =>
        tag === "destroy-profile" && opts.transaction?.id === "tx-eco-reset",
    ),
  );
  assert.ok(
    events.some(
      ([tag, opts]) =>
        tag === "destroy-survival" && opts.transaction?.id === "tx-eco-reset",
    ),
  );
  assert.ok(
    events.some(
      ([tag, k]) => tag === "redis" && k === `user:profile:${cleanId}`,
    ),
  );
  assert.ok(
    events.some(
      ([tag, k]) => tag === "redis" && k === `user:survival:${cleanId}`,
    ),
  );
});
