"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

test("snapshot memperbarui metrik tanpa menimpa saldo pribadi atau ping gateway", () => {
  const elements = {
    statPing: { textContent: "42" },
    walletAmount: { textContent: "123" },
    statUsers: { textContent: "-" },
    statServers: { textContent: "-" },
  };
  const handlers = {};
  class EventSourceMock {
    addEventListener(name, handler) {
      handlers[name] = handler;
    }
  }
  const document = {
    readyState: "complete",
    getElementById: (id) => elements[id] || null,
    querySelectorAll: () => [],
  };
  const window = { EventSource: EventSourceMock, dispatchEvent() {} };
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/supabaseRealtime.js"),
    "utf8",
  );
  vm.runInNewContext(source, {
    document,
    window,
    EventSource: EventSourceMock,
    CustomEvent: class {},
  });
  handlers.snapshot({
    data: JSON.stringify({
      supabase: { latencyMs: 12 },
      overview: { registeredUsers: 9, activeGuilds: 3, treasuryPoolNc: 9999 },
    }),
  });
  assert.equal(elements.statUsers.textContent, "9");
  assert.equal(elements.statServers.textContent, "3");
  assert.equal(elements.statPing.textContent, "42");
  assert.equal(elements.walletAmount.textContent, "123");
});
