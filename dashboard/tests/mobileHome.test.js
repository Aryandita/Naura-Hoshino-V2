"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const esbuild = require("esbuild");

function loadModule(file, context, imports) {
  const source = fs.readFileSync(
    path.join(__dirname, "../mobile/src/js", file),
    "utf8",
  );
  const code = esbuild.transformSync(source, {
    format: "cjs",
    loader: "js",
  }).code;
  const module = { exports: {} };
  vm.runInNewContext(code, {
    ...context,
    module,
    exports: module.exports,
    require: (id) => imports[id],
  });
  return module.exports;
}

test(
  "mobile tetap berjalan saat Socket.IO tidak tersedia",
  {
    skip:
      !fs.existsSync(path.resolve(__dirname, "../mobile/src")) &&
      "Dashboard mobile lama tidak ada pada versi ini",
  },
  () => {
    const socket = loadModule("core/socket.js", { window: {}, console }, {});
    assert.equal(socket.initSocket(), null);
  },
);

test(
  "mobile membedakan sesi tamu dari server yang tidak tersedia",
  {
    skip:
      !fs.existsSync(path.resolve(__dirname, "../mobile/src")) &&
      "Dashboard mobile lama tidak ada pada versi ini",
  },
  async () => {
    let response = { status: 0, error: "offline" };
    const auth = loadModule(
      "core/auth.js",
      { window: {} },
      { "./api.js": { apiFetch: async () => response } },
    );
    assert.equal(await auth.getUser(), null);
    assert.equal(auth.getAuthStatus(), "unavailable");
    auth.invalidateUser();
    response = { status: 401, error: "Perlu login" };
    assert.equal(await auth.getUser(), null);
    assert.equal(auth.getAuthStatus(), "guest");
    auth.invalidateUser();
    response = { status: 200, data: { id: "123", displayName: "Naura" } };
    assert.equal((await auth.getUser()).displayName, "Naura");
    assert.equal(auth.getAuthStatus(), "authenticated");
  },
);

test(
  "beranda mobile mengganti skeleton dan menampilkan status aktual termasuk nilai nol",
  {
    skip:
      !fs.existsSync(path.resolve(__dirname, "../mobile/src")) &&
      "Dashboard mobile lama tidak ada pada versi ini",
  },
  async () => {
    const elements = {};
    const element = () => ({
      textContent: "",
      className: "",
      style: {},
      classList: { add() {} },
      setAttribute() {},
    });
    for (const id of [
      "nm-header-name",
      "nm-greeting-title",
      "nm-greeting-expr",
      "nm-header-dot",
      "chip-ping",
      "chip-memory",
      "chip-guilds",
      "chip-uptime",
      "widget-bot-status-dot",
      "widget-bot-status-text",
      "eco-stat-members",
      "eco-stat-survivors",
    ])
      elements[id] = element();
    const grid = (elements["nm-widget-grid"] = {
      children: ["skeleton"],
      replaceChildren() {
        this.children = [];
      },
      appendChild(child) {
        this.children.push(child);
      },
    });
    const listeners = {};
    const document = {
      addEventListener: (name, fn) => {
        listeners[name] = fn;
      },
      getElementById: (id) => elements[id] || null,
      createElement: element,
    };
    let polling;
    const data = {
      bot: {
        online: true,
        ping: 0,
        memoryUsageMB: 0,
        guilds: 0,
        uptimeSeconds: 0,
      },
      services: {},
    };
    const imports = {
      "../components/bottomNav.js": { initBottomNav() {} },
      "../core/theme.js": {
        applyTheme() {},
        loadTheme() {},
        loadWidgetOrder: () => ["bot-status", "services"],
      },
      "../core/api.js": {
        apiFetch: async (url) =>
          url === "/api/health" ? { data } : { error: "unavailable" },
        startPolling: (fn) => {
          polling = fn();
        },
      },
      "../core/socket.js": { initSocket() {}, on() {} },
      "../core/auth.js": {
        getUser: async () => ({ displayName: "Naura" }),
        getAuthStatus: () => "authenticated",
      },
      "../core/reveal.js": { initReveal() {} },
    };
    loadModule(
      "pages/home.js",
      {
        document,
        window: { addEventListener() {} },
        AbortController,
        Date,
        console,
      },
      imports,
    );
    await listeners.DOMContentLoaded();
    await polling;
    assert.equal(grid.children.length, 2);
    assert.equal(elements["chip-ping"].textContent, "0ms");
    assert.equal(elements["chip-memory"].textContent, "0MB");
    assert.equal(elements["chip-guilds"].textContent, 0);
    assert.equal(elements["widget-bot-status-text"].textContent, "Online");
    assert.equal(elements["eco-stat-members"].textContent, "---");
    assert.equal(elements["eco-stat-survivors"].textContent, "---");
  },
);
