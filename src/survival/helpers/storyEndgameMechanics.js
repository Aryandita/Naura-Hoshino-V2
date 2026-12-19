"use strict";

/**
 * Pure domain helpers (SSOT) for Story Bible Bab 5-6 endgame mechanics:
 * - Lisensi & Sertifikasi Mandiri (Bab 6 open-world tracks)
 * - Utilitas Berlian Adisha (BA) untuk kriya budaya & proyek komunitas
 * - Pekan Pasar Raya Lintas Kawasan (Bab 5 cooperative event)
 *
 * Seluruh state disimpan atomik di rpg_state / StoryProgress flags tanpa migrasi DB baru.
 */

const PEKAN_PASAR_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const PEKAN_PASAR_REWARD_SC = 350;
const PEKAN_PASAR_REWARD_PD = 75;
const PEKAN_PASAR_MILESTONE_STEP = 5;

const STORY_LICENSE_TRACKS = Object.freeze({
  wirausaha_koperasi: Object.freeze({
    id: "wirausaha_koperasi",
    title: "Lisensi Wirausaha & Koperasi Mandiri",
    issuer: "Koperasi Mira & Bupati Rahmat",
    summary:
      "Mengakui kelayakan usaha lintas desa, pengemasan mutu, dan jalur distribusi koperasi antarwilayah.",
    bonusLabel: "Akses kontrak distribusi koperasi & reputasi dagang warga",
  }),
  pembina_komunitas: Object.freeze({
    id: "pembina_komunitas",
    title: "Lisensi Pembina & Relawan Komunitas",
    issuer: "Pak Kades Tirto & Naura",
    summary:
      "Mengakui kontribusi gotong royong lintas kawasan, pembinaan warga baru, dan proyek fasilitas umum.",
    bonusLabel: "Penghargaan balai warga & prioritas proyek komunitas",
  }),
  ahli_kriya_regional: Object.freeze({
    id: "ahli_kriya_regional",
    title: "Lisensi Ahli Kriya & Riset Wilayah",
    issuer: "Prof. Habibie, Tarek & Elsa Frost",
    summary:
      "Mengakui keahlian terapan di bidang tempa logam dingin, kaca kuarsa, botani, serta kelautan.",
    bonusLabel: "Sertifikat vokasi lintas wilayah & kurasi pameran kriya",
  }),
});

const STORY_BA_SINKS = Object.freeze({
  gallery_curation: Object.freeze({
    id: "gallery_curation",
    title: "Kurasi Galeri & Bingkai Kriya Abadi",
    costBa: 1,
    patron: "Mbak Rini, Elsa Frost & Tarek",
    flagKey: "ba_sink_gallery_curation",
    rewardSummary:
      "Membuka Bingkai Warisan Pameran Kriya di galeri serta penghargaan kolektor +250 PD.",
    grantPratamaDollars: 250,
    grantScholarshipVouchers: 2,
  }),
  civic_patronage: Object.freeze({
    id: "civic_patronage",
    title: "Patron Proyek Gotong Royong Lintas Kawasan",
    costBa: 1,
    patron: "Pak Kades Tirto, Bram & Dara Rimba",
    flagKey: "ba_sink_civic_patronage",
    rewardSummary:
      "Mendanai penerangan jalur jembatan dan pos relawan, memperoleh +1.500 SC serta Piagam Patron Warga.",
    grantSukamajuCoins: 1500,
    grantScholarshipVouchers: 2,
  }),
  vocation_endowment: Object.freeze({
    id: "vocation_endowment",
    title: "Dana Abadi Beasiswa & Magang Vokasi",
    costBa: 1,
    patron: "Prof. Habibie, Bu Ratna & Mira",
    flagKey: "ba_sink_vocation_endowment",
    rewardSummary:
      "Mencetak beasiswa pelatihan vokasi bagi warga muda serta menganugerahkan +5 Voucher Beasiswa (VB) & +250 EXP.",
    grantScholarshipVouchers: 5,
    grantExp: 250,
  }),
});

const PEKAN_PASAR_ROLES = Object.freeze({
  pembukuan: Object.freeze({
    id: "pembukuan",
    label: "Pembukuan Koperasi",
    leadNpc: "Mira & Bu Ratna",
    summary: "Merapikan buku kas lintas desa dan neraca stok pameran.",
    rewardSc: PEKAN_PASAR_REWARD_SC,
    rewardPd: PEKAN_PASAR_REWARD_PD,
  }),
  logistik: Object.freeze({
    id: "logistik",
    label: "Logistik Angkut",
    leadNpc: "Bram & Raden",
    summary: "Menjaga alur pengiriman peti kriya dari dermaga ke alun-alun.",
    rewardSc: PEKAN_PASAR_REWARD_SC,
    rewardPd: PEKAN_PASAR_REWARD_PD,
  }),
  promosi_kriya: Object.freeze({
    id: "promosi_kriya",
    label: "Promosi Kriya",
    leadNpc: "Luna & Tarek",
    summary: "Menata etalase kriya lokal dan memperkenalkan karya pengrajin.",
    rewardSc: PEKAN_PASAR_REWARD_SC,
    rewardPd: PEKAN_PASAR_REWARD_PD,
  }),
  jamuan_komunitas: Object.freeze({
    id: "jamuan_komunitas",
    label: "Jamuan Komunitas",
    leadNpc: "Ningsih & Mbak Siti",
    summary: "Menyiapkan jamu hangat dan hidangan santai bagi relawan.",
    rewardSc: PEKAN_PASAR_REWARD_SC,
    rewardPd: PEKAN_PASAR_REWARD_PD,
  }),
});

function safeObject(val) {
  if (!val) return {};
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch {
      return {};
    }
  }
  return typeof val === "object" && !Array.isArray(val) ? val : {};
}

function uniqueStringIds(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item === "string" && item && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function parseChapterNumber(chapterId) {
  if (typeof chapterId === "number" && Number.isFinite(chapterId)) {
    return chapterId;
  }
  if (chapterId === "prologue") return 0;
  const match = /^chapter_?(\d+)$/i.exec(String(chapterId || ""));
  return match ? Number(match[1]) : 0;
}

function getStoryLicenseTracks() {
  return Object.freeze(Object.values(STORY_LICENSE_TRACKS));
}

function getStoryBaSinks() {
  return Object.freeze(Object.values(STORY_BA_SINKS));
}

function getPekanPasarRoles() {
  return Object.freeze(Object.values(PEKAN_PASAR_ROLES));
}

function hasUnlockedPekanPasar(progress) {
  const safeProgress = safeObject(progress);
  const completed = Array.isArray(safeProgress.completedChapters)
    ? safeProgress.completedChapters
    : [];
  if (
    completed.includes("chapter4") ||
    completed.includes("chapter5") ||
    completed.includes("chapter6")
  ) {
    return true;
  }
  return parseChapterNumber(safeProgress.currentChapter) >= 5;
}

function hasUnlockedEndgameLicenses(progress) {
  const safeProgress = safeObject(progress);
  const completed = Array.isArray(safeProgress.completedChapters)
    ? safeProgress.completedChapters
    : [];
  const flags = safeObject(safeProgress.flags);
  if (Array.isArray(flags.licenses) && flags.licenses.length > 0) return true;
  if (completed.includes("chapter5") || completed.includes("chapter6")) {
    return true;
  }
  return parseChapterNumber(safeProgress.currentChapter) >= 6;
}

function evaluatePekanPasarContribution(
  rpgState,
  progress,
  roleId,
  nowMs = Date.now(),
) {
  const role = PEKAN_PASAR_ROLES[roleId];
  if (!role) {
    return Object.freeze({ ok: false, reason: "invalid_role" });
  }
  if (!hasUnlockedPekanPasar(progress)) {
    return Object.freeze({ ok: false, reason: "chapter_locked", role });
  }

  const state = safeObject(rpgState);
  const eventState = safeObject(state.pekanPasarRaya);
  const lastAt = Number(eventState.lastContributionAt || 0);
  const elapsed = nowMs - lastAt;
  if (lastAt > 0 && elapsed < PEKAN_PASAR_COOLDOWN_MS) {
    return Object.freeze({
      ok: false,
      reason: "cooldown",
      role,
      remainingMs: PEKAN_PASAR_COOLDOWN_MS - elapsed,
      nextAvailableAt: lastAt + PEKAN_PASAR_COOLDOWN_MS,
      contributions: Number(eventState.contributions || 0),
    });
  }

  const nextContributions = Number(eventState.contributions || 0) + 1;
  const awardBa =
    nextContributions > 0 &&
    nextContributions % PEKAN_PASAR_MILESTONE_STEP === 0
      ? 1
      : 0;

  return Object.freeze({
    ok: true,
    role,
    nextContributions,
    rewardSc: role.rewardSc,
    rewardPd: role.rewardPd,
    rewardBa: awardBa,
    nextMilestoneAt:
      Math.ceil(nextContributions / PEKAN_PASAR_MILESTONE_STEP) *
      PEKAN_PASAR_MILESTONE_STEP,
  });
}

function applyPekanPasarContributionToRpgState(
  rpgState,
  roleId,
  nowMs = Date.now(),
) {
  const base = safeObject(rpgState);
  const prevEvent = safeObject(base.pekanPasarRaya);
  const prevByRole = safeObject(prevEvent.byRole);
  const prevCount = Number(prevEvent.contributions || 0);
  const nextCount = prevCount + 1;
  const prevBaAwarded = Number(prevEvent.baAwarded || 0);
  const earnedBa =
    nextCount > 0 && nextCount % PEKAN_PASAR_MILESTONE_STEP === 0 ? 1 : 0;

  return {
    ...base,
    pekanPasarRaya: {
      ...prevEvent,
      contributions: nextCount,
      lastRoleId: roleId,
      lastContributionAt: nowMs,
      baAwarded: prevBaAwarded + earnedBa,
      byRole: {
        ...prevByRole,
        [roleId]: Number(prevByRole[roleId] || 0) + 1,
      },
    },
  };
}

function extractStoryEndgameSummary({
  progress = null,
  survival = null,
  nowMs = Date.now(),
} = {}) {
  const safeProgress = safeObject(progress);
  const flags = safeObject(safeProgress.flags);
  const safeSurvival = safeObject(survival);
  const rpgState = safeObject(safeSurvival.rpg_state);
  const eventState = safeObject(rpgState.pekanPasarRaya);

  const validLicenseIds = new Set(Object.keys(STORY_LICENSE_TRACKS));
  const licenseIdsFromFlags = uniqueStringIds(flags.licenses).filter((id) =>
    validLicenseIds.has(id),
  );
  const licenseIdsFromKeys = Object.keys(STORY_LICENSE_TRACKS).filter(
    (id) => flags[`license_${id}`] === true,
  );
  const licensesOwnedIds = uniqueStringIds([
    ...licenseIdsFromFlags,
    ...licenseIdsFromKeys,
  ]);

  const validSinkIds = new Set(Object.keys(STORY_BA_SINKS));
  const baFromRpg = uniqueStringIds(rpgState.ba_story_projects).filter((id) =>
    validSinkIds.has(id),
  );
  const baFromFlags = Object.values(STORY_BA_SINKS)
    .filter((sink) => flags[sink.flagKey] === true)
    .map((sink) => sink.id);
  const baProjectsOwnedIds = uniqueStringIds([...baFromRpg, ...baFromFlags]);

  const pekanPasarContributions = Math.max(
    0,
    Number(eventState.contributions || 0),
  );
  const lastAt = Number(eventState.lastContributionAt || 0);
  const remainingMs =
    lastAt > 0 && nowMs - lastAt < PEKAN_PASAR_COOLDOWN_MS
      ? PEKAN_PASAR_COOLDOWN_MS - (nowMs - lastAt)
      : 0;
  const remToMilestone =
    PEKAN_PASAR_MILESTONE_STEP -
    (pekanPasarContributions % PEKAN_PASAR_MILESTONE_STEP);
  const pekanPasarUnlocked = hasUnlockedPekanPasar(safeProgress);
  const licensesUnlocked = hasUnlockedEndgameLicenses(safeProgress);

  return Object.freeze({
    adishaDiamonds: Math.max(0, Number(safeSurvival.adishaDiamonds || 0)),
    licensesOwnedIds: Object.freeze(licensesOwnedIds),
    licensesOwned: licensesOwnedIds.length,
    licensesTotal: Object.keys(STORY_LICENSE_TRACKS).length,
    licensesUnlocked,
    baProjectsOwnedIds: Object.freeze(baProjectsOwnedIds),
    baProjectsOwned: baProjectsOwnedIds.length,
    baProjectsTotal: Object.keys(STORY_BA_SINKS).length,
    pekanPasarContributions,
    pekanPasarBaAwarded: Math.max(0, Number(eventState.baAwarded || 0)),
    pekanPasarNextMilestone: pekanPasarContributions + remToMilestone,
    pekanPasarRemainingMs: remainingMs,
    pekanPasarUnlocked,
    canContributePekanPasar: pekanPasarUnlocked && remainingMs === 0,
  });
}

module.exports = {
  PEKAN_PASAR_COOLDOWN_MS,
  PEKAN_PASAR_REWARD_SC,
  PEKAN_PASAR_REWARD_PD,
  PEKAN_PASAR_MILESTONE_STEP,
  STORY_LICENSE_TRACKS,
  STORY_BA_SINKS,
  PEKAN_PASAR_ROLES,
  getStoryLicenseTracks,
  getStoryBaSinks,
  getPekanPasarRoles,
  hasUnlockedPekanPasar,
  hasUnlockedEndgameLicenses,
  evaluatePekanPasarContribution,
  applyPekanPasarContributionToRpgState,
  extractStoryEndgameSummary,
};
