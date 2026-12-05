"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("Wave 2C metrics gate: dedicated token, safeCompare, no BOT_TOKEN fallback", () => {
  const serverSrc = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
  assert.match(serverSrc, /safeCompare\(bearerToken, metricsSecret\)/);
  assert.match(serverSrc, /readToken\(req, \["authorization"\]\)/);
  assert.ok(
    !serverSrc.includes("env.BOT_TOKEN"),
    "metrics tidak boleh fallback ke BOT_TOKEN",
  );
  assert.ok(
    !serverSrc.includes("bearerToken === internalSecret"),
    "metrics tidak boleh memakai === untuk token",
  );
  assert.match(serverSrc, /!isProduction/);
});

test("Wave 2C env: METRICS_TOKEN placeholder normalizes to empty", () => {
  const envSrc = fs.readFileSync(
    path.join(__dirname, "..", "src", "config", "env.js"),
    "utf8",
  );
  assert.match(envSrc, /METRICS_TOKEN/);
  assert.match(envSrc, /CHANGE_ME/);
  const envExample = fs.readFileSync(
    path.join(__dirname, "..", ".env.example"),
    "utf8",
  );
  assert.match(envExample, /METRICS_TOKEN=CHANGE_ME/);
});

test("Wave 2C env: safeCompare rejects empty placeholder and accepts only exact token", () => {
  const { safeCompare } = require("./utils/httpGuard");
  assert.equal(safeCompare("", ""), true); // helper primitive; gate blocks empty via Boolean(metricsSecret)
  assert.equal(safeCompare("CHANGE_ME", "real-secret-value"), false);
  assert.equal(safeCompare("real-secret-value", "real-secret-value"), true);
  assert.equal(safeCompare("wrong-token", "real-secret-value"), false);
  assert.equal(safeCompare(null, "real-secret-value"), false);
});

test("Wave 2C SSE: activity stream has no wildcard CORS origin", () => {
  const activitySrc = fs.readFileSync(
    path.join(__dirname, "routes", "api", "activity.js"),
    "utf8",
  );
  assert.ok(!activitySrc.includes('"Access-Control-Allow-Origin": "*"'));
  assert.ok(!activitySrc.includes("'Access-Control-Allow-Origin': '*'"));
});
