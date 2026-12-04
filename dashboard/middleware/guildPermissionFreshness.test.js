"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { requireGuildManager, MANAGE_GUILD } = require("./auth");

test("akses guild ditolak bila izin Discord terbaru sudah dicabut", async () => {
  const calls = [];
  const guildId = "123456789012345678";
  const guild = {
    members: {
      fetch: async (options) => {
        calls.push(options);
        return {
          id: options.user,
          guild: { id: guildId },
          permissions: { has: () => false },
        };
      },
    },
  };
  const req = {
    user: {
      id: "111111111111111111",
      guilds: [{ id: guildId, permissions: String(MANAGE_GUILD) }],
    },
    isAuthenticated: () => true,
    query: { guildId },
    app: {
      locals: {
        discordClient: { guilds: { cache: new Map([[guildId, guild]]) } },
      },
    },
  };
  const res = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let allowed = false;
  await requireGuildManager(req, res, () => {
    allowed = true;
  });
  assert.equal(allowed, false);
  assert.equal(res.statusCode, 403);
  assert.deepEqual(calls, [{ user: "111111111111111111", force: true }]);
  guild.members.fetch = async () => {
    throw new Error("Discord unavailable");
  };
  await requireGuildManager(req, res, () => {
    allowed = true;
  });
  assert.equal(allowed, false);
  assert.equal(res.statusCode, 503);
});

test("izin guild pada cluster lain diperiksa melalui member Discord terbaru", async () => {
  const guildId = "123456789012345678";
  const userId = "111111111111111111";
  let fetchOptions;
  const remoteGuild = {
    members: {
      fetch: async (options) => {
        fetchOptions = options;
        return {
          id: userId,
          guild: { id: guildId },
          permissions: { has: (permission) => permission === MANAGE_GUILD },
        };
      },
    },
  };
  const remoteClient = { guilds: { cache: new Map([[guildId, remoteGuild]]) } };
  const client = {
    guilds: { cache: new Map() },
    cluster: {
      broadcastEval: async (fn, { context }) => [
        null,
        await fn(remoteClient, context),
      ],
    },
  };
  const req = {
    user: {
      id: userId,
      guilds: [{ id: guildId, permissions: String(MANAGE_GUILD) }],
    },
    isAuthenticated: () => true,
    query: { guildId },
    app: { locals: { discordClient: client } },
  };
  const res = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let allowed = false;
  await requireGuildManager(req, res, () => {
    allowed = true;
  });
  assert.equal(allowed, true);
  assert.equal(req.guildId, guildId);
  assert.deepEqual(fetchOptions, { user: userId, force: true });
});
