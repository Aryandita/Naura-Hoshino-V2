"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { escapeText, avatarUrl } = require("../src/js/homeSafeRender");
const parse5 = require("parse5");

test("teks dan atribut dari data eksternal tidak menjadi elemen atau atribut HTML", () => {
  const attack = `"><img src=x onerror="alert(1)">&'`;
  const html = `<div title="${escapeText(attack)}">${escapeText(attack)}</div>`;
  const div = parse5.parseFragment(html).childNodes[0];
  assert.equal(div.tagName, "div");
  assert.equal(div.attrs.length, 1);
  assert.equal(div.attrs[0].value, attack);
  assert.equal(div.childNodes.length, 1);
  assert.equal(div.childNodes[0].value, attack);
  assert.equal(escapeText("Naura & teman"), "Naura &amp; teman");
});

test("avatar hanya menerima CDN Discord HTTPS atau aset lokal yang aman", () => {
  assert.equal(
    avatarUrl("https://cdn.discordapp.com/avatars/1/hash.png?size=128"),
    "https://cdn.discordapp.com/avatars/1/hash.png?size=128",
  );
  assert.equal(
    avatarUrl("/assets/Naura_Expression/Blow%20kiss.png"),
    "/assets/Naura_Expression/Blow%20kiss.png",
  );
  for (const url of [
    "javascript:alert(1)",
    "//evil.example/x",
    "https://cdn.discordapp.com.evil.example/x",
    "/assets/%2e%2e/auth/logout",
    "/assets/%5c../auth/logout",
  ]) {
    assert.equal(avatarUrl(url), "");
  }
});
