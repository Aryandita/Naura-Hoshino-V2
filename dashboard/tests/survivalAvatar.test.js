"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const safeRender = require("../src/js/homeSafeRender");

test("radar merender avatar sebagai elemen aman dan menolak URL berbahaya", () => {
  const html = fs.readFileSync(
    path.join(__dirname, "../src/pages/survival-map.html"),
    "utf8",
  );
  const startMatch = html.match(/function\s+renderAvatarBlip\s*\(\s*data\s*\)/);
  const endMatch = html.match(/socket\.on\(\s*['"]town:avatar_appear['"]/);
  const source =
    startMatch && endMatch && startMatch.index < endMatch.index
      ? html.slice(startMatch.index, endMatch.index)
      : "";
  assert.ok(source.includes("function renderAvatarBlip"));
  function element(tag) {
    return {
      tag,
      style: {},
      children: [],
      appendChild(child) {
        this.children.push(child);
      },
    };
  }
  const layer = element("layer");
  const render = new Function(
    "document",
    "window",
    "activeAvatars",
    "multiplayerLayer",
    `${source}; return renderAvatarBlip;`,
  )(
    { createElement: element },
    { NauraHomeSafeRender: safeRender },
    new Map(),
    layer,
  );
  render({ userId: "bad", avatar: 'x" onerror="alert(1)' });
  render({ userId: "scheme", avatar: "javascript:alert(1)" });
  render({
    userId: "ok",
    avatar: "https://cdn.discordapp.com/avatars/123/avatar.png",
  });
  assert.equal(layer.children[0].textContent, "👤");
  assert.equal(layer.children[1].textContent, "👤");
  assert.equal(layer.children[2].children[0].tag, "img");
  assert.equal(
    layer.children[2].children[0].src,
    "https://cdn.discordapp.com/avatars/123/avatar.png",
  );
  assert.ok(!source.includes("innerHTML"));
});
