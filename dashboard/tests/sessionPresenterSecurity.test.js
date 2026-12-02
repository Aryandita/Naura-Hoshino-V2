"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const parse5 = require("parse5");

test("nama sesi ditampilkan sebagai teks pada tombol akun", () => {
  const button = { style: {} };
  const document = {
    getElementById: (id) => (id === "headerAuthBtn" ? button : null),
    querySelectorAll: () => [],
    querySelector: () => null,
  };
  const window = { location: { pathname: "/" } };
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/sessionPresenter.js"),
    "utf8",
  );
  vm.runInNewContext(source, { document, window, URL });
  const name = '<img src=x onerror="alert(1)">';
  window.NauraSessionPresenter.syncUI(
    { username: name, role: "Member", avatar: "/assets/core/avatar.png" },
    true,
  );
  const fragment = parse5.parseFragment(button.innerHTML);
  assert.equal(
    fragment.childNodes.filter((node) => node.tagName === "img").length,
    0,
  );
  assert.equal(
    fragment.childNodes.find((node) => node.tagName === "span").childNodes[0]
      .value,
    name,
  );
});

test("avatar sesi membatasi sumber dan tetap mendukung avatar sandbox", () => {
  const header = { style: {} };
  const sidebar = { style: {} };
  const document = {
    getElementById: (id) => (id === "headerAvatar" ? header : null),
    querySelectorAll: (selector) =>
      selector === ".sidebar-user-avatar" ? [sidebar] : [],
    querySelector: () => null,
  };
  const window = { location: { pathname: "/" } };
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/sessionPresenter.js"),
    "utf8",
  );
  vm.runInNewContext(source, { document, window, URL });
  const user = {
    username: "Naura",
    role: "Member",
    avatar: "https://evil.example/pixel",
  };
  window.NauraSessionPresenter.syncUI(user, true);
  assert.equal(header.src, "/assets/core/avatar.png");
  assert.equal(sidebar.src, "/assets/core/avatar.png");
  user.avatar = "https://cdn.discordapp.com/avatars/123/hash.png?size=128";
  window.NauraSessionPresenter.syncUI(user, true);
  assert.equal(header.src, user.avatar);
  user.avatar = window.NauraSessionPresenter.ROLE_AVATARS.vip;
  window.NauraSessionPresenter.syncUI(user, true);
  assert.equal(sidebar.src, user.avatar);
});
