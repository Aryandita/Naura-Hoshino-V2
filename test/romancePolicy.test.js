"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  STRICTLY_CHILD_NPCS,
  isChildNpc,
  isRomancePhase2Unlocked,
  evaluateAdultRomanceEligibility,
  resolveEffectiveRelationshipLevel,
} = require("../src/survival/helpers/romancePolicy");
const familyEngine = require("../src/survival/engines/familyEngine");

test("romancePolicy memblokir mutlak tokoh anak (Budi & Siti) dalam situasi apa pun", () => {
  assert.equal(STRICTLY_CHILD_NPCS.has("budi"), true);
  assert.equal(STRICTLY_CHILD_NPCS.has("siti"), true);
  assert.equal(isChildNpc("Budi"), true);
  assert.equal(isChildNpc("siti"), true);
  assert.equal(isChildNpc("mbak_siti"), false);

  const unlockedProgress = {
    currentChapter: "chapter4",
    completedChapters: ["prologue", "chapter1", "chapter2", "chapter3"],
  };

  for (const childId of ["budi", "siti", "SITI"]) {
    const res = evaluateAdultRomanceEligibility({
      npcId: childId,
      npcType: "romansa",
      storyProgress: unlockedProgress,
      requirePhase2: true,
    });
    assert.equal(res.allowed, false);
    assert.equal(res.reason, "child_npc_forbidden");

    assert.equal(
      resolveEffectiveRelationshipLevel({
        affection: 100,
        currentLevel: 0,
        storyProgress: unlockedProgress,
        npcId: childId,
        npcType: "romansa",
      }),
      2,
    );
  }
});

test("romancePolicy membuka romansa dewasa bertahap Fase 2 setelah Chapter 3 selesai", () => {
  const fase1Progress = {
    currentChapter: "chapter2",
    completedChapters: ["prologue", "chapter1"],
  };
  assert.equal(isRomancePhase2Unlocked(fase1Progress), false);

  const lockedEval = evaluateAdultRomanceEligibility({
    npcId: "mbak_siti",
    npcType: "romansa",
    storyProgress: fase1Progress,
    requirePhase2: true,
  });
  assert.deepEqual(lockedEval, {
    allowed: false,
    phase: 1,
    reason: "phase2_locked",
  });

  // Pada Fase 1, afeksi tinggi berhenti di level 2 (Sahabat)
  assert.equal(
    resolveEffectiveRelationshipLevel({
      affection: 95,
      currentLevel: 0,
      storyProgress: fase1Progress,
      npcId: "ningsih",
      npcType: "romansa",
    }),
    2,
  );

  const fase2Progress = {
    currentChapter: "chapter4",
    completedChapters: ["prologue", "chapter1", "chapter2", "chapter3"],
  };
  assert.equal(isRomancePhase2Unlocked(fase2Progress), true);

  const openEval = evaluateAdultRomanceEligibility({
    npcId: "mbak_siti",
    npcType: "romansa",
    storyProgress: fase2Progress,
    requirePhase2: true,
  });
  assert.deepEqual(openEval, { allowed: true, phase: 2, reason: "ok" });

  assert.equal(
    resolveEffectiveRelationshipLevel({
      affection: 95,
      currentLevel: 2,
      storyProgress: fase2Progress,
      npcId: "ningsih",
      npcType: "romansa",
    }),
    3,
  );

  // Simpan kompatibilitas level >= 3 yang sudah ada sebelumnya untuk NPC dewasa
  assert.equal(
    resolveEffectiveRelationshipLevel({
      affection: 100,
      currentLevel: 4,
      storyProgress: fase1Progress,
      npcId: "wulan",
      npcType: "romansa",
    }),
    4,
  );
});

test("familyEngine.marryNpc menolak tokoh anak dan mengunci lamaran bila Fase 2 belum terbuka", async () => {
  const survivalStub = { userId: "795241173009825853", rpg_state: {} };

  const childRes = await familyEngine.marryNpc(
    "795241173009825853",
    survivalStub,
    "siti",
    { storyProgress: { completedChapters: ["chapter3"] } },
  );
  assert.deepEqual(childRes, { ok: false, reason: "child_npc_forbidden" });

  const lockedRes = await familyEngine.marryNpc(
    "795241173009825853",
    survivalStub,
    "mbak_siti",
    {
      storyProgress: {
        currentChapter: "chapter1",
        completedChapters: ["prologue"],
      },
    },
  );
  assert.deepEqual(lockedRes, { ok: false, reason: "romance_phase2_locked" });
});
