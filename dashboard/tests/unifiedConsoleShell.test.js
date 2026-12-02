"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sanitizeRedirectUrl } = require("../middleware/redirectSafety");

const src = (...p) =>
  fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");

test("sanitizeRedirectUrl hanya menerima path relatif satu origin", () => {
  for (const bad of [
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    "javascript:alert(1)",
    "/a\r\nb",
    "",
    null,
  ]) {
    assert.equal(sanitizeRedirectUrl(bad, "/x"), "/x", String(bad));
  }
  assert.equal(sanitizeRedirectUrl("/status?a=1", "/x"), "/status?a=1");
  assert.equal(sanitizeRedirectUrl("/profile", "/x"), "/profile");
});

test("status.js memakai /api/health, tanpa placeholder dan endpoint fiktif", () => {
  const js = src("js", "pages", "status.js");
  assert.match(js, /\/api\/health/);
  assert.doesNotMatch(js, /\/api\/status\/|Coming soon/);
  const html = src("pages", "status.html");
  assert.doesNotMatch(html, /\/status\/history|Studio Kontrol OSIS/);
});

test("halaman sekunder tidak lagi memuat stellar.css atau tautan chat mati", () => {
  for (const f of ["automod.html", "soundboard.html", "chat.html"]) {
    const html = src("pages", f);
    assert.doesNotMatch(html, /stellar\.css|\/src\/pages\/chat\.html/, f);
  }
});

test("tidak ada toast 'Coming soon' di JS dashboard", () => {
  for (const f of [
    "naura-os.js",
    "pages/portfolio.js",
    "pages/profile.js",
    "pages/status.js",
  ]) {
    assert.doesNotMatch(src("js", f), /Coming soon/i, f);
  }
});

test("setiap tautan consoleShell terdaftar di server atau dashboardAccess", () => {
  const shell = src("js", "consoleShell.js");
  const server = fs.readFileSync(
    path.join(__dirname, "..", "server.js"),
    "utf8",
  );
  const access = fs.readFileSync(
    path.join(__dirname, "..", "middleware", "dashboardAccess.js"),
    "utf8",
  );
  const known = new Set(["/", "/moderation/tickets"]);
  for (const m of server.matchAll(/webApp\.get\(\s*"([^"]+)"/g))
    known.add(m[1]);
  for (const m of access.matchAll(/"(\/[a-z-]+(?:\/[a-z-]+)?)":/g))
    known.add(m[1]);
  const paths = [...shell.matchAll(/path: "(\/[^"]*)"/g)].map((m) => m[1]);
  assert.ok(paths.length > 30);
  for (const p of paths) assert.ok(known.has(p), `rute ${p} tidak terdaftar`);
});
