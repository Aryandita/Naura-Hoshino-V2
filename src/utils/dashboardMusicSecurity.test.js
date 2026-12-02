"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadMusicPage(document) {
  const source = fs.readFileSync(
    path.join(__dirname, "../../dashboard/src/js/pages/music.js"),
    "utf8",
  );
  return vm.runInNewContext(`${source}; MusicPage`, {
    document: { ...document, addEventListener() {} },
    URL,
    window: {},
  });
}

test("halaman musik mengamankan teks dan atribut dari data lagu", () => {
  const containers = {
    musicQueueList: { innerHTML: "", querySelectorAll: () => [] },
    musicSearchResults: { innerHTML: "", querySelectorAll: () => [] },
  };
  const document = {
    getElementById: (id) => containers[id],
    createElement: () => ({
      set textContent(value) {
        this.innerHTML = String(value ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
      },
    }),
  };
  const MusicPage = loadMusicPage(document);
  const page = Object.create(MusicPage.prototype);
  const payload = {
    title: "<img src=x onerror=alert(1)>",
    author: "<svg onload=alert(1)>",
    thumbnail: 'https://example.com/" onerror="alert(1)',
    source: "<svg onload=alert(1)>",
    duration: 1,
  };
  page.updateQueue([payload]);
  page.updateSearchResults([payload]);
  for (const container of Object.values(containers)) {
    assert.match(container.innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.match(container.innerHTML, /&lt;svg onload=alert\(1\)&gt;/);
    assert.doesNotMatch(container.innerHTML, /<svg|onerror="alert/);
  }
});

test("halaman musik menolak scope current dan mengirim guildId snowflake nyata ke music_control", () => {
  const emitted = [];
  const MusicPage = loadMusicPage({
    getElementById: () => null,
    createElement: () => ({}),
  });
  const page = Object.create(MusicPage.prototype);
  page.socket = {
    connected: true,
    emit(event, payload) {
      emitted.push({
        event,
        payload:
          payload && typeof payload === "object" ? { ...payload } : payload,
      });
    },
  };
  page.loadGuildState = () => {};
  page.loadGuildSettings = () => {};

  page.switchGuild("current");
  assert.equal(page.currentGuild, null);
  page.sendCommand("next");
  assert.equal(emitted.length, 0);

  page.switchGuild("123456789012345678");
  assert.equal(page.currentGuild, "123456789012345678");
  page.sendCommand("next");
  assert.deepEqual(emitted, [
    { event: "join_guild_music", payload: "123456789012345678" },
    {
      event: "music_control",
      payload: {
        guildId: "123456789012345678",
        action: "skip",
        value: undefined,
      },
    },
  ]);
});
