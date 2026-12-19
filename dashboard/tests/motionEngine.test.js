"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("shouldEnableLenis mengaktifkan smooth scroll pada halaman utama dan mematikannya di kanvas 3D/peta/chat/reduced-motion", async () => {
  const { MOTION_PRESET, shouldEnableLenis, normalizeMotionPath } =
    await import("../src/js/motionConfig.js");

  assert.ok(MOTION_PRESET.entranceDuration <= 0.45);
  assert.ok(MOTION_PRESET.revealDuration <= 0.45);
  assert.equal(normalizeMotionPath("/overview/"), "/overview");

  for (const p of [
    "/",
    "/status",
    "/overview",
    "/economy",
    "/leaderboard",
    "/login",
  ]) {
    assert.equal(
      shouldEnableLenis(p),
      true,
      `Lenis harus aktif pada halaman ${p}`,
    );
  }

  for (const p of [
    "/lounge",
    "/world",
    "/adisha-map",
    "/survival-map",
    "/chat",
  ]) {
    assert.equal(
      shouldEnableLenis(p),
      false,
      `Lenis harus nonaktif otomatis pada kanvas ${p}`,
    );
  }

  assert.equal(shouldEnableLenis("/", { reducedMotion: true }), false);
  assert.equal(shouldEnableLenis("/", { hasCanvasLock: true }), false);
  assert.equal(shouldEnableLenis("/", { isTouchPrimary: true }), false);
});

test("motionEngine.js menggunakan GSAP, Motion, dan Lenis secara terkoordinasi dengan tactileTilt serta tanpa em-dash", () => {
  const engineSrc = fs.readFileSync(
    path.join(__dirname, "../src/js/motionEngine.js"),
    "utf8",
  );
  const cssSrc = fs.readFileSync(
    path.join(__dirname, "../src/css/bot-console.css"),
    "utf8",
  );
  const shellSrc = fs.readFileSync(
    path.join(__dirname, "../src/js/consoleShell.js"),
    "utf8",
  );
  const buildSrc = fs.readFileSync(
    path.join(__dirname, "../../scripts/build-dashboard.js"),
    "utf8",
  );
  const indexSrc = fs.readFileSync(
    path.join(__dirname, "../src/js/pages/index.js"),
    "utf8",
  );

  assert.match(engineSrc, /from\s+"gsap"/);
  assert.match(engineSrc, /from\s+"gsap\/ScrollTrigger"/);
  assert.match(engineSrc, /from\s+"motion"/);
  assert.match(engineSrc, /from\s+"lenis"/);
  assert.match(engineSrc, /TACTILE_TILT_SELECTOR/);
  assert.match(engineSrc, /\.overview-btn-secondary/);
  assert.match(engineSrc, /\.range-btn/);
  assert.match(engineSrc, /\.bot-console__nav-link/);
  assert.match(engineSrc, /clearProps:\s*"transform,opacity"/);
  assert.match(engineSrc, /isReducedMotionPreferred/);
  assert.doesNotMatch(engineSrc, /\u2014/);

  assert.match(cssSrc, /\.lenis\.lenis-smooth/);
  assert.match(cssSrc, /data-lenis-prevent/);
  assert.match(shellSrc, /bootstrapMotionRuntime/);
  assert.match(shellSrc, /\/vendor\/naura-motion\.bundle\.js/);
  assert.match(buildSrc, /buildMotionVendorBundle/);
  assert.equal(
    (indexSrc.match(/animateListItems\(box,/g) || []).length,
    1,
    "animateListItems(box, ...) hanya boleh dipanggil sekali di updateLeaderboard pada index.js",
  );
});
