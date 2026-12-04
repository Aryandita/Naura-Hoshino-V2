"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { MessageFlags } = require("discord.js");
const env = require("../../config/env");
const { createSliceOfLifeSession } = require("./sliceOfLifeSession");

const TEST_STAGING_GUILD_ID = "1453217350257082370";

function withStagingEnv(fn) {
  const prevStaging = env.PROLOGUE_STAGING_MODE;
  const prevEnvGuild = env.GUILD_ID;
  const hasProcGuild = Object.prototype.hasOwnProperty.call(
    process.env,
    "GUILD_ID",
  );
  const prevProcGuild = process.env.GUILD_ID;
  env.PROLOGUE_STAGING_MODE = true;
  env.GUILD_ID = TEST_STAGING_GUILD_ID;
  process.env.GUILD_ID = TEST_STAGING_GUILD_ID;
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      env.PROLOGUE_STAGING_MODE = prevStaging;
      env.GUILD_ID = prevEnvGuild;
      if (hasProcGuild) {
        process.env.GUILD_ID = prevProcGuild;
      } else {
        delete process.env.GUILD_ID;
      }
    });
}

function setup() {
  let options,
    prefix,
    data,
    moved = 0,
    response;
  const store = {
    async read() {
      return { ok: true, progress: { scene: "start", completed: false } };
    },
    async transition(_id, scene, index) {
      moved++;
      return {
        ok: true,
        progress: {
          scene: scene === "start" && index === 0 ? "naura" : "start",
          completed: false,
        },
      };
    },
  };
  const renderer = {
    async renderScene(d, opts) {
      data = d;
      prefix = opts.customIdPrefix;
      return { components: [] };
    },
  };
  const interaction = {
    guildId: "g",
    member: { displayName: "**Nama**" },
    user: { id: "owner" },
    async editReply(p) {
      response = p;
      return { id: "message" };
    },
  };
  const session = createSliceOfLifeSession({
    store,
    renderer,
    createCollector(_m, _u, opts) {
      options = opts;
    },
    buildError(message) {
      return { message };
    },
  });
  return {
    session,
    interaction,
    get options() {
      return options;
    },
    get prefix() {
      return prefix;
    },
    get data() {
      return data;
    },
    get moved() {
      return moved;
    },
    get response() {
      return response;
    },
  };
}

test("memulai dari adegan tersimpan dengan nama pengguna dan mention aman", async () => {
  const x = setup();
  await x.session.start(x.interaction);
  assert.equal(x.data.speakerName, "\\*\\*Nama\\*\\*");
  assert.deepEqual(x.response.allowedMentions, { parse: [] });
});

test("menolak pemilik lain dan custom ID yang bukan milik sesi", async () => {
  const x = setup();
  await x.session.start(x.interaction);
  const replies = [];
  const button = {
    user: { id: "other" },
    customId: `${x.prefix}_0`,
    async reply(v) {
      replies.push(v);
    },
  };
  await x.options.onCollect(button, { stop() {} });
  button.user.id = "owner";
  button.customId = "sol_bad_0";
  await x.options.onCollect(button, { stop() {} });
  assert.equal(x.moved, 0);
  assert.equal(replies.length, 2);
});

test("memproses pilihan valid lalu menavigasi ke adegan berikut", async () => {
  const x = setup();
  await x.session.start(x.interaction);
  let stopped = false;
  const button = {
    user: { id: "owner" },
    customId: `${x.prefix}_0`,
    async deferUpdate() {},
    async editReply() {
      return { id: "message" };
    },
  };
  await x.options.onCollect(button, {
    stop(reason) {
      stopped = reason === "navigated";
    },
  });
  assert.equal(x.moved, 1);
  assert.equal(stopped, true);
  assert.equal(x.data.speakerName, "Naura");
});

test("mode staging menolak start dari DM dan server Discord lain tanpa membaca store", async () => {
  await withStagingEnv(async () => {
    let readCount = 0;
    const session = createSliceOfLifeSession({
      store: {
        async read() {
          readCount++;
          return { ok: true, progress: { scene: "start", completed: false } };
        },
        async transition() {
          return { ok: true, progress: { scene: "naura", completed: false } };
        },
      },
      renderer: {
        async renderScene() {
          return { components: [] };
        },
      },
      createCollector() {},
      buildError(message) {
        return { message, flags: MessageFlags.IsComponentsV2 };
      },
    });

    const replies = [];
    await session.start({
      guildId: null,
      user: { id: "owner" },
      async reply(payload) {
        replies.push(payload);
      },
    });
    await session.start({
      guildId: "999999999999999999",
      user: { id: "owner" },
      async reply(payload) {
        replies.push(payload);
      },
    });

    assert.equal(readCount, 0);
    assert.equal(replies.length, 2);
    assert.ok(
      replies.every(
        (p) => (p.flags & MessageFlags.Ephemeral) === MessageFlags.Ephemeral,
      ),
    );
  });
});

test("mode staging mengizinkan server uji dan menolak klik collector dari guild berbeda", async () => {
  await withStagingEnv(async () => {
    let options;
    let prefix;
    let moved = 0;
    const session = createSliceOfLifeSession({
      store: {
        async read() {
          return { ok: true, progress: { scene: "start", completed: false } };
        },
        async transition() {
          moved++;
          return { ok: true, progress: { scene: "naura", completed: false } };
        },
      },
      renderer: {
        async renderScene(_d, opts) {
          prefix = opts.customIdPrefix;
          return { components: [] };
        },
      },
      createCollector(_m, _u, opts) {
        options = opts;
      },
      buildError(message) {
        return { message, flags: MessageFlags.IsComponentsV2 };
      },
    });

    await session.start({
      guildId: TEST_STAGING_GUILD_ID,
      commandName: "survival",
      options: {
        getSubcommandGroup: () => "profile",
        getSubcommand: () => "story",
      },
      member: { displayName: "Player" },
      user: { id: "owner" },
      async reply() {
        assert.fail("The staging story command should be accepted");
      },
      async editReply() {
        return { id: "message", guildId: TEST_STAGING_GUILD_ID };
      },
    });

    const rejectedReplies = [];
    await options.onCollect(
      {
        guildId: "999999999999999999",
        user: { id: "owner" },
        customId: `${prefix}_0`,
        isMessageComponent: () => true,
        async reply(p) {
          rejectedReplies.push(p);
        },
      },
      { stop() {} },
    );
    await options.onCollect(
      {
        guildId: null,
        user: { id: "owner" },
        customId: `${prefix}_0`,
        isMessageComponent: () => true,
        async reply(p) {
          rejectedReplies.push(p);
        },
      },
      { stop() {} },
    );

    assert.equal(moved, 0);
    assert.equal(rejectedReplies.length, 2);
    assert.ok(
      rejectedReplies.every(
        (p) => (p.flags & MessageFlags.Ephemeral) === MessageFlags.Ephemeral,
      ),
    );

    let stopped = false;
    await options.onCollect(
      {
        guildId: TEST_STAGING_GUILD_ID,
        user: { id: "owner" },
        customId: `${prefix}_0`,
        isMessageComponent: () => true,
        async deferUpdate() {},
        async editReply() {
          return { id: "message", guildId: TEST_STAGING_GUILD_ID };
        },
      },
      {
        stop(reason) {
          stopped = reason === "navigated";
        },
      },
    );
    assert.equal(moved, 1);
    assert.equal(stopped, true);
  });
});
