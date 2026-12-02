"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const esbuild = require("esbuild");

test(
  "transfer mobile memakai ID yang sama setelah sheet dibuka kembali",
  {
    skip:
      !fs.existsSync(path.resolve(__dirname, "../mobile/src")) &&
      "Dashboard mobile lama tidak ada pada versi ini",
  },
  async () => {
    const listeners = {};
    const makeElement = () => ({
      style: {},
      children: [],
      value: "",
      disabled: false,
      handlers: {},
      addEventListener(name, callback) {
        this.handlers[name] = callback;
      },
      appendChild(child) {
        this.children.push(child);
      },
      remove() {},
      querySelector(selector) {
        this.nodes ||= {};
        return (this.nodes[selector] ||= makeElement());
      },
    });
    const transferButton = makeElement();
    const body = makeElement();
    const document = {
      body,
      addEventListener(name, callback) {
        listeners[name] = callback;
      },
      getElementById(id) {
        return id === "eco-btn-transfer" ? transferButton : null;
      },
      createElement: makeElement,
    };
    const data = new Map();
    const localStorage = {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
      removeItem: (key) => data.delete(key),
    };
    const sent = [];
    const imports = {
      "../components/bottomNav.js": { initBottomNav() {} },
      "../core/theme.js": { applyTheme() {}, loadTheme() {} },
      "../core/api.js": {
        apiFetch: async () => ({ data: {} }),
        apiPost: async (_path, payload) => {
          sent.push({ ...payload });
          return sent.length === 1
            ? { error: "offline", status: 0 }
            : { data: { success: true }, status: 200 };
        },
        invalidateCache() {},
      },
      "../core/auth.js": {
        getUser: async () => ({ id: "u" }),
        redirectToLogin() {},
      },
      "../components/toaster.js": {
        toastError() {},
        toastSuccess() {},
        toastWarn() {},
      },
      "../core/reveal.js": { initReveal() {} },
    };
    const source = fs.readFileSync(
      path.join(__dirname, "../mobile/src/js/pages/economy.js"),
      "utf8",
    );
    const code = esbuild.transformSync(source, {
      format: "cjs",
      loader: "js",
    }).code;
    const module = { exports: {} };
    vm.runInNewContext(code, {
      document,
      window: { confirm: () => true },
      localStorage,
      crypto: { randomUUID: () => "12345678-1234-4234-8234-123456789abc" },
      module,
      exports: module.exports,
      require: (id) => imports[id],
    });
    await listeners.DOMContentLoaded();
    transferButton.handlers.click();
    let sheet = body.children.at(-1);
    sheet.querySelector("#eco-target").value = "recipient";
    sheet.querySelector("#eco-amount").value = "100";
    await sheet.querySelector("#eco-sheet-confirm").handlers.click();
    assert.equal(data.size, 1);
    transferButton.handlers.click();
    sheet = body.children.at(-1);
    assert.equal(sheet.querySelector("#eco-target").value, "recipient");
    await sheet.querySelector("#eco-sheet-confirm").handlers.click();
    assert.deepEqual(sent[0], sent[1]);
    assert.equal(data.size, 0);
  },
);
