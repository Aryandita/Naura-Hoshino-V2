"use strict";

/**
 * Aturan Etika & Tahapan Romansa Dewasa Naura Wilds:
 * - NPC anak-anak (Budi & Siti) mutlak dilarang memasuki alur romansa atau lamaran.
 * - Fase 1 (Prolog s.d. Bab 3) berfokus pada persahabatan & kepercayaan warga (maks level 2: Sahabat).
 * - Fase 2 (Bab 4 s.d. Bab 6, terbuka setelah Chapter 3 selesai) membuka cabang romansa dewasa opsional.
 */

const STRICTLY_CHILD_NPCS = new Set(["budi", "siti"]);
const ROMANCE_PHASE_2_REQUIRED_CHAPTER = "chapter3";
const PHASE_2_CHAPTERS = new Set(["chapter4", "chapter5", "chapter6"]);

function normalizeNpcId(npcId) {
  return String(npcId || "")
    .toLowerCase()
    .trim();
}

function isChildNpc(npcId) {
  return STRICTLY_CHILD_NPCS.has(normalizeNpcId(npcId));
}

function isRomancePhase2Unlocked(storyProgress) {
  if (!storyProgress || typeof storyProgress !== "object") return false;
  const completed = Array.isArray(storyProgress.completedChapters)
    ? storyProgress.completedChapters.map((c) => String(c || "").toLowerCase())
    : [];
  if (completed.includes(ROMANCE_PHASE_2_REQUIRED_CHAPTER)) return true;

  const currentChapter = String(
    storyProgress.currentChapter || "",
  ).toLowerCase();
  return PHASE_2_CHAPTERS.has(currentChapter);
}

function evaluateAdultRomanceEligibility({
  npcId,
  npcType = null,
  romanceableIds = null,
  storyProgress = null,
  requirePhase2 = true,
} = {}) {
  const normalized = normalizeNpcId(npcId);
  if (!normalized) {
    return { allowed: false, phase: 1, reason: "not_romanceable" };
  }
  if (isChildNpc(normalized)) {
    return { allowed: false, phase: 1, reason: "child_npc_forbidden" };
  }

  const inAllowlist = Array.isArray(romanceableIds)
    ? romanceableIds.includes(normalized)
    : romanceableIds instanceof Set
      ? romanceableIds.has(normalized)
      : null;

  const isTypeRomansa = npcType === "romansa";
  const isAdultCandidate =
    inAllowlist !== null
      ? inAllowlist && (npcType === null || isTypeRomansa)
      : isTypeRomansa;

  if (!isAdultCandidate) {
    return { allowed: false, phase: 1, reason: "not_romanceable" };
  }

  const phase2 = isRomancePhase2Unlocked(storyProgress);
  if (requirePhase2 && !phase2) {
    return { allowed: false, phase: 1, reason: "phase2_locked" };
  }

  return { allowed: true, phase: phase2 ? 2 : 1, reason: "ok" };
}

function resolveEffectiveRelationshipLevel({
  affection = 0,
  currentLevel = 0,
  storyProgress = null,
  npcId = null,
  npcType = "romansa",
  romanceableIds = null,
} = {}) {
  const safeAffection = Math.max(0, Number(affection) || 0);
  const safeCurrent = Math.max(0, Number(currentLevel) || 0);

  let computed = 0;
  if (safeAffection >= 90) computed = 3;
  else if (safeAffection >= 60) computed = 2;
  else if (safeAffection >= 30) computed = 1;

  const rawNext = Math.max(safeCurrent, computed);
  if (isChildNpc(npcId)) {
    return Math.min(rawNext, 2);
  }

  // Jaga progres menikah / pacar lama agar tidak turun paksa
  if (safeCurrent >= 3) {
    return safeCurrent;
  }

  const eligibility = evaluateAdultRomanceEligibility({
    npcId,
    npcType,
    romanceableIds,
    storyProgress,
    requirePhase2: true,
  });

  return eligibility.allowed ? rawNext : Math.min(rawNext, 2);
}

module.exports = {
  STRICTLY_CHILD_NPCS,
  ROMANCE_PHASE_2_REQUIRED_CHAPTER,
  PHASE_2_CHAPTERS,
  isChildNpc,
  isRomancePhase2Unlocked,
  evaluateAdultRomanceEligibility,
  resolveEffectiveRelationshipLevel,
};
