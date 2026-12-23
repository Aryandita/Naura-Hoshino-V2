"use strict";

const DIFFICULTY_ORDER = ["Mudah", "Normal", "Sulit", "Ekstrim"];
const DIFFICULTY_SWITCH_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 jam

const DIFFICULTY_CONFIGS = {
  Mudah: {
    label: "Mudah",
    emojiKey: "diff_easy",
    expMultiplier: 1.0,
    coinMultiplier: 1.0,
    drainMultiplier: 0.85,
    passiveDecay: false,
    passiveFloor: 100,
    canPassOut: false,
    zeroVitalStaminaMultOne: 1.25,
    zeroVitalStaminaMultBoth: 1.5,
    zeroVitalWorkStaminaCost: 5,
    clinicPenaltySc: 0,
    clinicPenaltyPd: 0,
    shopPriceMultiplier: 1.0,
    extreme: false,
    description:
      "Santai tanpa peluruhan offline & tanpa pingsan. Bonus XP/SC standar (1.0x).",
  },
  Normal: {
    label: "Normal",
    emojiKey: "diff_normal",
    expMultiplier: 1.05,
    coinMultiplier: 1.05,
    drainMultiplier: 1.0,
    passiveDecay: false,
    passiveFloor: 100,
    canPassOut: false,
    zeroVitalStaminaMultOne: 1.5,
    zeroVitalStaminaMultBoth: 2.0,
    zeroVitalWorkStaminaCost: 10,
    clinicPenaltySc: 0,
    clinicPenaltyPd: 0,
    shopPriceMultiplier: 1.0,
    extreme: false,
    description:
      "Seimbang tanpa peluruhan offline & tanpa pingsan. Bonus +5% XP & +5% SC/PD.",
  },
  Sulit: {
    label: "Sulit",
    emojiKey: "diff_hard",
    expMultiplier: 1.15,
    coinMultiplier: 1.15,
    drainMultiplier: 1.1,
    passiveDecay: true,
    passiveFloor: 20,
    canPassOut: true,
    zeroVitalStaminaMultOne: 1.75,
    zeroVitalStaminaMultBoth: 2.25,
    zeroVitalWorkStaminaCost: 12,
    clinicPenaltySc: 250,
    clinicPenaltyPd: 25,
    shopPriceMultiplier: 1.0,
    extreme: false,
    description:
      "Tantangan ringan (decay lantai 20, risiko klinik 250 SC/25 PD). Bonus +15% XP & SC/PD.",
  },
  Ekstrim: {
    label: "Ekstrim",
    emojiKey: "diff_extreme",
    expMultiplier: 1.3,
    coinMultiplier: 1.25,
    drainMultiplier: 1.25,
    passiveDecay: true,
    passiveFloor: 10,
    canPassOut: true,
    zeroVitalStaminaMultOne: 2.0,
    zeroVitalStaminaMultBoth: 2.5,
    zeroVitalWorkStaminaCost: 15,
    clinicPenaltySc: 250,
    clinicPenaltyPd: 25,
    shopPriceMultiplier: 1.5,
    extreme: true,
    description:
      "Hardcore (decay lantai 10, harga toko 1.5x, risiko klinik). Bonus +30% XP & +25% SC/PD.",
  },
};

const DEFAULT_CONFIG = DIFFICULTY_CONFIGS.Normal;

function getDifficultyConfig(levelStr) {
  return DIFFICULTY_CONFIGS[levelStr] || DEFAULT_CONFIG;
}

function isHardcoreDifficulty(levelStr) {
  return levelStr === "Sulit" || levelStr === "Ekstrim";
}

/**
 * Validasi apakah pemain boleh berganti mode kesulitan.
 * - Mudah <-> Normal: bebas tanpa cooldown.
 * - Masuk atau keluar Sulit / Ekstrim: cooldown 24 jam.
 *
 * @param {object} rpgState
 * @param {string} targetDifficulty
 * @param {number} [now=Date.now()]
 * @returns {{ ok: boolean, reason?: string, remainingMs?: number, requiresCooldown?: boolean, current?: string, target?: string }}
 */
function canChangeDifficulty(rpgState, targetDifficulty, now = Date.now()) {
  if (
    !targetDifficulty ||
    !Object.prototype.hasOwnProperty.call(DIFFICULTY_CONFIGS, targetDifficulty)
  ) {
    return { ok: false, reason: "invalid" };
  }

  const state = rpgState && typeof rpgState === "object" ? rpgState : {};
  const current = DIFFICULTY_CONFIGS[state.difficulty]
    ? state.difficulty
    : "Normal";

  if (current === targetDifficulty) {
    return { ok: false, reason: "same", current, target: targetDifficulty };
  }

  const requiresCooldown =
    isHardcoreDifficulty(current) || isHardcoreDifficulty(targetDifficulty);

  if (!requiresCooldown) {
    return {
      ok: true,
      requiresCooldown: false,
      current,
      target: targetDifficulty,
    };
  }

  const rawLast = state.last_difficulty_change_at;
  const lastMs = rawLast ? new Date(rawLast).getTime() : 0;
  if (Number.isFinite(lastMs) && lastMs > 0) {
    const elapsed = now - lastMs;
    if (elapsed < DIFFICULTY_SWITCH_COOLDOWN_MS) {
      return {
        ok: false,
        reason: "cooldown",
        remainingMs: DIFFICULTY_SWITCH_COOLDOWN_MS - elapsed,
        requiresCooldown: true,
        current,
        target: targetDifficulty,
      };
    }
  }

  return {
    ok: true,
    requiresCooldown: true,
    current,
    target: targetDifficulty,
  };
}

module.exports = {
  DIFFICULTY_CONFIGS,
  DIFFICULTY_ORDER,
  DIFFICULTY_SWITCH_COOLDOWN_MS,
  getDifficultyConfig,
  isHardcoreDifficulty,
  canChangeDifficulty,
};
