"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const Module = require("node:module");

test(
  "chat_message socket: identitas hanya dari sesi server, bukan payload client",
  { timeout: 15000 },
  async () => {
    const original = Module._load;
    const logger = { info() {}, warn() {}, error() {} };
    const chatCalls = [];
    const stubs = {
      "../../src/managers/logger": { logger },
      "../../src/managers/dbManager": { getDbStatus: () => ({}) },
      "../../src/utils/rateLimiter": { isRateLimited: async () => false },
      "../../src/managers/redisManager": {},
      "../../src/managers/mongoManager": {},
      "../../src/managers/cacheManager": {
        getUserProfile: async () => null,
        getUserSurvival: async () => null,
        getFlushMetrics: () => ({}),
        flushAll: async () => {},
      },
      "../../../src/managers/cacheManager": {
        getUserProfile: async () => null,
        getUserSurvival: async () => null,
        getFlushMetrics: () => ({}),
        flushAll: async () => {},
      },
      "../../src/config/env": {
        OWNER_IDS: ["523456789012345678"],
        GEMINI_API: "",
        GEMINI_API_KEY: "",
        GROQ_API_KEY: "",
        OLLAMA_ENABLED: false,
      },
      "../utils/systemMetrics": { getSystemMetrics: () => ({}) },
      "../../src/managers/aiManager": {
        chatCompanion: async (input) => {
          chatCalls.push(input);
          return { reply: "ok", source: "test", username: input.username };
        },
      },
      "../../../src/managers/aiManager": {
        chatCompanion: async (input) => {
          chatCalls.push(input);
          return { reply: "ok", source: "test", username: input.username };
        },
      },
      "./musicControls": { applyMusicHubAction: async () => false },
    };
    // Resolusi path relatif bergantung pemanggil; kunci stub pada path absolut.
    const abs = (rel) => require.resolve(rel);
    const aiManagerPath = abs("../../src/managers/aiManager.js");
    const cacheManagerPath = abs("../../src/managers/cacheManager.js");
    stubs[aiManagerPath] = stubs["../../src/managers/aiManager"];
    stubs[cacheManagerPath] = stubs["../../src/managers/cacheManager"];
    let register;
    try {
      const aiManagerStub = {
        chatCompanion: async (input) => {
          chatCalls.push(input);
          return { reply: "ok", source: "test", username: input.username };
        },
      };
      const cacheManagerStub = {
        getUserProfile: async () => null,
        getUserSurvival: async () => null,
        getFlushMetrics: () => ({}),
        flushAll: async () => {},
      };
      stubs[aiManagerPath] = aiManagerStub;
      stubs[cacheManagerPath] = cacheManagerStub;
      Module._load = function (request, parent, isMain) {
        let resolved = null;
        try {
          resolved = Module._resolveFilename(request, parent, isMain);
        } catch {}
        if (resolved === aiManagerPath) return aiManagerStub;
        if (resolved === cacheManagerPath) return cacheManagerStub;
        return Object.hasOwn(stubs, request)
          ? stubs[request]
          : original.call(this, request, parent, isMain);
      };
      delete require.cache[require.resolve("./index")];
      register = require("./index");
    } finally {
      Module._load = original;
    }

    const client = {
      isReady: () => false,
      channels: { cache: new Map() },
      guilds: { cache: new Map() },
      musicManager: { poru: { players: new Map() } },
    };
    // Handler meminta aiManager secara lazy; pertahankan loader stub aktif.
    const restoreLoader = () => {
      Module._load = original;
    };
    const aiManagerStub2 = {
      chatCompanion: async (input) => {
        chatCalls.push(input);
        return { reply: "ok", source: "test", username: input.username };
      },
    };
    const cacheManagerStub2 = {
      getUserProfile: async () => null,
      getUserSurvival: async () => null,
      getFlushMetrics: () => ({}),
      flushAll: async () => {},
    };
    Module._load = function (request, parent, isMain) {
      let resolved = null;
      try {
        resolved = Module._resolveFilename(request, parent, isMain);
      } catch {}
      if (resolved === aiManagerPath) return aiManagerStub2;
      if (resolved === cacheManagerPath) return cacheManagerStub2;
      return Object.hasOwn(stubs, request)
        ? stubs[request]
        : original.call(this, request, parent, isMain);
    };
    const handlers = {};
    const events = [];
    let connect;
    const io = {
      on: (event, cb) => {
        if (event === "connection") connect = cb;
      },
      in: () => ({ fetchSockets: async () => [] }),
    };
    const session = {
      passport: {
        user: { id: "111111111111111111", username: "pengguna-sesi" },
      },
      reload: (cb) => cb(null),
    };
    const socket = {
      id: "sock-1",
      request: { session },
      on: (name, cb) => {
        handlers[name] = cb;
      },
      emit: (name, value) => events.push([name, value]),
      join() {},
      leave() {},
    };
    register(client, io);
    connect(socket);

    try {
      await handlers.chat_message({
        message: "halo",
        username: "penipu-owner",
        history: [],
      });
    } finally {
      restoreLoader();
    }
    assert.equal(chatCalls.length, 1);
    assert.equal(chatCalls[0].username, "pengguna-sesi");
    assert.equal(chatCalls[0].isOwner, false);
    assert.equal(events.at(-1)[0], "chat_response");
    assert.equal(events.at(-1)[1].username, "pengguna-sesi");

    session.passport.user = undefined;
    Module._load = function (request, parent, isMain) {
      let resolved = null;
      try {
        resolved = Module._resolveFilename(request, parent, isMain);
      } catch {}
      if (resolved === aiManagerPath) return aiManagerStub2;
      if (resolved === cacheManagerPath) return cacheManagerStub2;
      return Object.hasOwn(stubs, request)
        ? stubs[request]
        : original.call(this, request, parent, isMain);
    };
    try {
      await handlers.chat_message({
        message: "halo lagi",
        username: "penipu-owner",
        history: [],
      });
    } finally {
      restoreLoader();
    }
    assert.equal(chatCalls.length, 1);
    assert.equal(events.at(-1)[1].source, "auth_required");

    // Jika session.reload gagal (sesi kedaluwarsa/dicabut), chat_message wajib ditolak
    session.passport.user = {
      id: "111111111111111111",
      username: "pengguna-sesi",
    };
    session.reload = (cb) => cb(new Error("expired"));
    Module._load = function (request, parent, isMain) {
      let resolved = null;
      try {
        resolved = Module._resolveFilename(request, parent, isMain);
      } catch {}
      if (resolved === aiManagerPath) return aiManagerStub2;
      if (resolved === cacheManagerPath) return cacheManagerStub2;
      return Object.hasOwn(stubs, request)
        ? stubs[request]
        : original.call(this, request, parent, isMain);
    };
    try {
      await handlers.chat_message({
        message: "masih bisa tidak?",
        history: [],
      });
    } finally {
      restoreLoader();
    }
    assert.equal(chatCalls.length, 1);
    assert.equal(events.at(-1)[1].source, "auth_required");
  },
);
