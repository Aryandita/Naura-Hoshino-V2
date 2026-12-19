"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const authRouteSrc = fs.readFileSync(
  path.join(__dirname, "../routes/auth.js"),
  "utf8",
);
const indexJsSrc = fs.readFileSync(
  path.join(__dirname, "../src/js/pages/index.js"),
  "utf8",
);
const indexHtmlSrc = fs.readFileSync(
  path.join(__dirname, "../src/pages/index.html"),
  "utf8",
);
const telemetrySrc = fs.readFileSync(
  path.join(__dirname, "../routes/api/telemetry.js"),
  "utf8",
);
const economyApiSrc = fs.readFileSync(
  path.join(__dirname, "../routes/api/economy.js"),
  "utf8",
);

test("/auth/status selalu mengirim Cache-Control private, no-store dan index.js fetch tanpa cache", () => {
  assert.match(
    authRouteSrc,
    /router\.get\("\/auth\/status"[\s\S]{0,160}Cache-Control",\s*"private,\s*no-store"/,
  );
  assert.match(indexJsSrc, /fetch\("\/auth\/status",\s*\{[\s\S]*no-store/);
  assert.match(indexHtmlSrc, /id="statUsersNote"/);
  assert.match(indexHtmlSrc, /id="statUptime"/);
  assert.match(indexHtmlSrc, /id="statCpu"/);
});

test("telemetry.js bebas string hardcoded lama dan menyaring user sintetis", () => {
  assert.match(telemetrySrc, /buildRealUserIdSequelizeWhere/);
  assert.match(
    telemetrySrc,
    /const pkg = require\("\.\.\/\.\.\/\.\.\/package\.json"\)/,
  );
  assert.doesNotMatch(telemetrySrc, /3 node kluster siaga/);
  assert.doesNotMatch(telemetrySrc, /Poru Audio Engine v4/);
  assert.doesNotMatch(telemetrySrc, /\|\|\s*"v2\.5\.0"/);
  assert.doesNotMatch(
    telemetrySrc,
    /shards:\s*\[\{\s*id:\s*0,\s*status:\s*"online"/,
  );
  assert.doesNotMatch(telemetrySrc, /eventLoop:\s*"healthy"/);
  assert.doesNotMatch(telemetrySrc, /\u2014/);
});

test("economy.js tidak menyuntikkan contributionXp palsu untuk ketua klan", () => {
  assert.doesNotMatch(economyApiSrc, /contributionXp:\s*1000/);
  assert.doesNotMatch(economyApiSrc, /isOnline:\s*true/);
  assert.doesNotMatch(economyApiSrc, /\u2014/);
});
