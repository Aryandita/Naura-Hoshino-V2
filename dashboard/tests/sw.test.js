"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("skrip sesi memakai jaringan terlebih dahulu dan cache saat offline", async () => {
  const listeners = {};
  const entries = new Map();
  const cache = {
    match: async (request) => entries.get(request.url),
    put: async (request, response) => entries.set(request.url, response),
  };
  let online = true;
  const response = (body) => ({
    ok: true,
    body,
    clone() {
      return response(this.body);
    },
  });
  const context = {
    URL,
    self: {
      location: { origin: "https://naura.example" },
      addEventListener: (name, fn) => {
        listeners[name] = fn;
      },
    },
    caches: { open: async () => cache },
    fetch: async () => {
      if (!online) throw new Error("offline");
      return response("new");
    },
  };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../public/sw.js"), "utf8"),
    context,
  );
  const request = {
    method: "GET",
    url: "https://naura.example/src/js/sessionPresenter.js",
    mode: "no-cors",
  };
  entries.set(request.url, response("old"));
  async function dispatch() {
    let result;
    listeners.fetch({
      request,
      respondWith(value) {
        result = value;
      },
    });
    return result;
  }
  assert.equal((await dispatch()).body, "new");
  online = false;
  assert.equal((await dispatch()).body, "new");
});
