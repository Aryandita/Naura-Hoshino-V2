"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  STORY_LICENSE_TRACKS,
  STORY_BA_SINKS,
  PEKAN_PASAR_ROLES,
  PEKAN_PASAR_COOLDOWN_MS,
  getStoryLicenseTracks,
  getStoryBaSinks,
  getPekanPasarRoles,
  hasUnlockedPekanPasar,
  hasUnlockedEndgameLicenses,
  evaluatePekanPasarContribution,
  applyPekanPasarContributionToRpgState,
  extractStoryEndgameSummary,
} = require("../src/survival/helpers/storyEndgameMechanics");
const storyEngine = require("../src/survival/engines/storyEngine");
const survivalData = require("../src/survival/data/survivalData");

test("SSOT lisensi dan BA sink diekspor identik dari helper dan storyEngine", () => {
  const helperTracks = getStoryLicenseTracks();
  const engineTracks = storyEngine.getStoryLicenseTracks();
  assert.deepEqual(
    engineTracks.map((t) => t.id),
    Object.keys(STORY_LICENSE_TRACKS),
  );
  assert.equal(helperTracks.length, 3);
  assert.ok(Object.isFrozen(helperTracks));

  const helperSinks = getStoryBaSinks();
  const engineSinks = storyEngine.getStoryBaSinks();
  assert.deepEqual(
    engineSinks.map((s) => s.id),
    Object.keys(STORY_BA_SINKS),
  );
  assert.equal(helperSinks.length, 3);
  assert.ok(Object.isFrozen(helperSinks));

  const roles = getPekanPasarRoles();
  assert.deepEqual(
    roles.map((r) => r.id),
    Object.keys(PEKAN_PASAR_ROLES),
  );
  assert.equal(roles.length, 4);
  assert.ok(Object.isFrozen(roles));
});

test("Pekan Pasar Raya mengunci sebelum Bab 5, menerapkan cooldown 12 jam, dan memberi +1 BA tiap 5 kontribusi", () => {
  const t0 = 1700000000000;
  const lockedProgress = {
    currentChapter: "chapter2",
    completedChapters: ["chapter1"],
    flags: {},
  };
  assert.equal(hasUnlockedPekanPasar(lockedProgress), false);
  const lockedEval = evaluatePekanPasarContribution(
    {},
    lockedProgress,
    "pembukuan",
    t0,
  );
  assert.equal(lockedEval.ok, false);
  assert.equal(lockedEval.reason, "chapter_locked");

  const unlockedProgress = {
    currentChapter: "chapter5",
    completedChapters: ["chapter1", "chapter2", "chapter3", "chapter4"],
    flags: {},
  };
  assert.equal(hasUnlockedPekanPasar(unlockedProgress), true);
  assert.equal(hasUnlockedEndgameLicenses(unlockedProgress), false);

  const invalidRole = evaluatePekanPasarContribution(
    {},
    unlockedProgress,
    "peran_fiktif",
    t0,
  );
  assert.equal(invalidRole.ok, false);
  assert.equal(invalidRole.reason, "invalid_role");

  let rpgState = {};
  for (let i = 1; i <= 5; i++) {
    const now = t0 + (i - 1) * (PEKAN_PASAR_COOLDOWN_MS + 1000);
    const ev = evaluatePekanPasarContribution(
      rpgState,
      unlockedProgress,
      "logistik",
      now,
    );
    assert.equal(ev.ok, true);
    assert.equal(ev.nextContributions, i);
    assert.equal(ev.rewardSc, 350);
    assert.equal(ev.rewardPd, 75);
    assert.equal(ev.rewardBa, i === 5 ? 1 : 0);

    rpgState = applyPekanPasarContributionToRpgState(rpgState, "logistik", now);

    const onCooldown = evaluatePekanPasarContribution(
      rpgState,
      unlockedProgress,
      "promosi_kriya",
      now + 60000,
    );
    assert.equal(onCooldown.ok, false);
    assert.equal(onCooldown.reason, "cooldown");
    assert.ok(onCooldown.remainingMs > 0);
  }

  assert.equal(rpgState.pekanPasarRaya.contributions, 5);
  assert.equal(rpgState.pekanPasarRaya.baAwarded, 1);
  assert.equal(rpgState.pekanPasarRaya.byRole.logistik, 5);
});

test("extractStoryEndgameSummary mengembalikan objek immutable terpadu", () => {
  const t0 = 1700000000000;
  const progress = {
    currentChapter: "chapter6",
    completedChapters: [
      "chapter1",
      "chapter2",
      "chapter3",
      "chapter4",
      "chapter5",
      "chapter6",
    ],
    flags: {
      licenses: ["wirausaha_koperasi"],
      ba_sink_gallery_curation: true,
    },
  };
  const survival = {
    adishaDiamonds: 4,
    rpg_state: {
      ba_story_projects: ["civic_patronage"],
      pekanPasarRaya: {
        contributions: 7,
        baAwarded: 1,
        lastContributionAt: t0 - PEKAN_PASAR_COOLDOWN_MS - 10,
      },
    },
  };
  const summary = extractStoryEndgameSummary({
    progress,
    survival,
    nowMs: t0,
  });
  assert.ok(Object.isFrozen(summary));
  assert.equal(summary.adishaDiamonds, 4);
  assert.equal(summary.licensesOwned, 1);
  assert.equal(summary.licensesTotal, 3);
  assert.equal(summary.licensesUnlocked, true);
  assert.equal(summary.baProjectsOwned, 2);
  assert.equal(summary.baProjectsTotal, 3);
  assert.equal(summary.pekanPasarContributions, 7);
  assert.equal(summary.pekanPasarNextMilestone, 10);
  assert.equal(summary.canContributePekanPasar, true);
});

test("root slash command /survival tetap memenuhi batas <= 25 opsi Discord API", () => {
  const json = survivalData.toJSON();
  assert.ok(Array.isArray(json.options));
  assert.ok(
    json.options.length <= 25,
    `Jumlah opsi root /survival (${json.options.length}) melebihi batas 25 Discord API`,
  );
});
