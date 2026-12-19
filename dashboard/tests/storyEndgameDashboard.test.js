"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const userRouteSrc = fs.readFileSync(
  path.join(__dirname, "../routes/user.js"),
  "utf8",
);
const economyApiSrc = fs.readFileSync(
  path.join(__dirname, "../routes/api/economy.js"),
  "utf8",
);
const profileHtmlSrc = fs.readFileSync(
  path.join(__dirname, "../src/pages/profile.html"),
  "utf8",
);
const profileJsSrc = fs.readFileSync(
  path.join(__dirname, "../src/js/pages/profile.js"),
  "utf8",
);
const economyHtmlSrc = fs.readFileSync(
  path.join(__dirname, "../src/pages/economy.html"),
  "utf8",
);
const economyJsSrc = fs.readFileSync(
  path.join(__dirname, "../src/js/pages/economy.js"),
  "utf8",
);

test("API user.js dan economy.js menyalurkan data endgame Story Bible realtime dari DB nyata", () => {
  assert.match(userRouteSrc, /extractStoryEndgameSummary/);
  assert.match(userRouteSrc, /adishaDiamonds:\s*storyEndgame\.adishaDiamonds/);
  assert.match(userRouteSrc, /storyEndgame:\s*\{/);

  assert.match(economyApiSrc, /StoryProgress/);
  assert.match(economyApiSrc, /totalAdishaDiamonds/);
  assert.match(economyApiSrc, /totalLicensesIssued/);
  assert.match(economyApiSrc, /totalBaProjectsCompleted/);
  assert.match(economyApiSrc, /totalPekanPasarContributions/);
  assert.doesNotMatch(economyApiSrc, /UserStoryProgress/);
});

test("halaman profile dan economy memiliki hook DOM endgame realtime tanpa em-dash", () => {
  assert.match(profileHtmlSrc, /id="profileEndgameSection"/);
  for (const id of [
    "profileBA",
    "profileLicensesCount",
    "profileBaProjectsCount",
    "profilePasarCount",
    "profileEndgameStatus",
    "profileEndgameDetail",
  ]) {
    assert.match(profileHtmlSrc, new RegExp(`id="${id}"`));
    assert.match(profileJsSrc, new RegExp(`getElementById\\("${id}"\\)`));
  }

  assert.match(economyHtmlSrc, /id="econEndgameSection"/);
  for (const id of [
    "statUserBA",
    "statTotalBA",
    "statTotalLicenses",
    "statTotalBaProjects",
    "statTotalPasar",
  ]) {
    assert.match(economyHtmlSrc, new RegExp(`id="${id}"`));
    assert.match(economyJsSrc, new RegExp(`getElementById\\("${id}"\\)`));
  }

  assert.doesNotMatch(profileHtmlSrc, /\u2014/);
  assert.doesNotMatch(profileJsSrc, /\u2014/);
  assert.doesNotMatch(economyHtmlSrc, /\u2014/);
  assert.doesNotMatch(economyJsSrc, /\u2014/);
});
