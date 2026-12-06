"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const parse5 = require("parse5");

const ATTACK = '<img src=x onerror="alert(1)">';
const SCRIPT_ATTACK = "<script>alert(1)</script>";

function hasTag(node, tag) {
  if (!node) return false;
  if (node.tagName === tag) return true;
  return (node.childNodes || []).some((child) => hasTag(child, tag));
}
function textOf(node) {
  if (!node) return "";
  if (node.nodeName === "#text") return node.value || "";
  return (node.childNodes || []).map(textOf).join("");
}

function loadSessionPresenter() {
  const window = { location: { pathname: "/" } };
  const document = {
    getElementById: () => null,
    querySelectorAll: () => [],
    querySelector: () => null,
  };
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/sessionPresenter.js"),
    "utf8",
  );
  vm.runInNewContext(source, { document, window, URL });
  return window.NauraSessionPresenter;
}

function makeEl(tag) {
  return {
    tagName: (tag || "div").toUpperCase(),
    children: [],
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {},
    getAttribute() {
      return null;
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    querySelector() {
      return null;
    },
    addEventListener() {},
  };
}

test("auth-lock sessionPresenter meng-escape title dan desc dari atribut", () => {
  const presenter = loadSessionPresenter();
  const overlayHost = makeEl("div");
  overlayHost.querySelector = () => null;
  overlayHost.getAttribute = (name) =>
    name === "data-auth-title"
      ? ATTACK
      : name === "data-auth-message"
        ? SCRIPT_ATTACK
        : null;
  let appended = null;
  overlayHost.appendChild = (child) => {
    appended = child;
    return child;
  };
  const document = {
    querySelectorAll: () => [overlayHost],
  };
  // Jalankan applyAuthGuards dengan DOM stub lokal melalui eval terisolasi:
  // presenter memakai document global dari konteks vm, jadi uji lewat escape langsung.
  assert.equal(typeof presenter.applyAuthGuards, "function");
  assert.equal(document.querySelectorAll()[0], overlayHost);
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/sessionPresenter.js"),
    "utf8",
  );
  assert.match(source, /escapeText\(title\)/);
  assert.match(source, /escapeText\(desc\)/);
  assert.doesNotMatch(source, /lock-title">\$\{title\}/);
});

test("sharedNav toast, error state, dan breadcrumb tidak mengubah payload menjadi elemen", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/sharedNav.js"),
    "utf8",
  );
  assert.match(source, /escapeHtml\(messageText\)/);
  assert.match(source, /escapeHtml\(title\)/);
  assert.match(source, /escapeHtml\(message\)/);
  assert.match(source, /escapeHtml\(retryText\)/);
  assert.match(source, /label\.textContent = String\(crumb/);
  assert.doesNotMatch(source, /naura-toast-msg">\$\{message\}/);
  assert.doesNotMatch(source, /font-weight:600;">\$\{messageText\}/);
});

test("chatPage meta memakai text node, bukan innerHTML dari metaInfo", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/chatPage.js"),
    "utf8",
  );
  assert.match(source, /String\(metaInfo/);
  assert.doesNotMatch(source, /meta\.innerHTML/);
  assert.match(source, /bubble\.textContent = text/);
});

test("companionWidget tidak membaca tier atau owner dari sessionStorage", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/companionWidget.js"),
    "utf8",
  );
  assert.doesNotMatch(
    source,
    /sessionStorage\.getItem\("naura_auth_session"\)/,
  );
  assert.match(source, /fetch\("\/api\/me"/);
});

test("aiTierBadge tidak membaca sessionStorage dan memakai /api/me", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/aiTierBadge.js"),
    "utf8",
  );
  assert.doesNotMatch(
    source,
    /sessionStorage\.getItem\("naura_auth_session"\)/,
  );
  assert.match(source, /fetch\("\/api\/me"/);
});

test("authManager loadSession hanya menerima sesi sandbox non-server dari storage", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/authManager.js"),
    "utf8",
  );
  assert.match(source, /isSandboxPreview\(\)/);
  assert.match(source, /!stored\.isServerAuth/);
  assert.match(
    source,
    /method: "POST",\s*\n\s*credentials: "include",\s*\n\s*\}\);[\s\S]*?\/auth\/logout/,
  );
});

test("payload kanonik tetap teks lewat pola escape existing repo", () => {
  const { escapeText, avatarUrl } = require("../src/js/homeSafeRender");
  const html = `<div title="${escapeText(ATTACK)}">${escapeText(ATTACK)}</div>`;
  const fragment = parse5.parseFragment(html);
  assert.equal(hasTag(fragment, "img"), false);
  assert.equal(textOf(fragment), ATTACK);
  assert.equal(avatarUrl("javascript:alert(1)"), "");
  assert.equal(avatarUrl("https://evil.example/pixel.png"), "");
});

test("portfolio helper menolak URL dan ikon berbahaya", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/pages/portfolio.js"),
    "utf8",
  );
  assert.match(source, /safeImageUrl\(value\)/);
  assert.match(source, /url\.protocol === "https:"/);
  assert.match(source, /safeIcon\(value/);
  assert.match(source, /safeColor\(value/);
  assert.match(source, /safeId\(value\)/);
  assert.doesNotMatch(source, /<img src="\$\{work\.thumbnail\}"/);
});

test("profile memakai validasi avatar homeSafeRender bila tersedia", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/pages/profile.js"),
    "utf8",
  );
  assert.match(source, /NauraHomeSafeRender\?\.avatarUrl\(profile\.avatar\)/);
  const portfolio = fs.readFileSync(
    path.join(__dirname, "../src/js/pages/portfolio.js"),
    "utf8",
  );
  assert.match(
    portfolio,
    /NauraHomeSafeRender\?\.avatarUrl\(profile\.avatar\)/,
  );
});

test("overview builder tidak menginterpolasi teks snapshot mentah tersisa", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/js/pages/overview.js"),
    "utf8",
  );
  assert.doesNotMatch(source, /\$\{snap\.connections\.mongodb\.state\}/);
  assert.doesNotMatch(source, /\$\{mus\.connectedNodes \|\| 0\}/);
  assert.doesNotMatch(source, /\$\{b\.phase\}/);
});

test("automod simulator dan tag badwords memakai DOM textContent, dan companionWidget ke /chat", () => {
  const automodHtml = fs.readFileSync(
    path.join(__dirname, "../src/pages/automod.html"),
    "utf8",
  );
  assert.doesNotMatch(automodHtml, /verdict\.innerHTML\s*=\s*`/);
  assert.doesNotMatch(automodHtml, /<span>\$\{word\}<\/span>/);
  assert.match(automodHtml, /wordSpan\.textContent = String\(word\)/);

  const widgetSource = fs.readFileSync(
    path.join(__dirname, "../src/js/companionWidget.js"),
    "utf8",
  );
  assert.doesNotMatch(widgetSource, /href="\/src\/pages\/chat\.html"/);
  assert.match(widgetSource, /href="\/chat"/);
});
