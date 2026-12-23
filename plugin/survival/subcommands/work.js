"use strict";

/**
 * @module work
 * @description Subcommand /survival work - Pekerjaan part-time untuk mendapatkan SC/PD dengan stamina cost.
 *
 * Fitur Utama:
 * - Job type selection
 * - Wage calculation berdasarkan INT/stat
 * - Stamina consumption
 * - Time advancement
 * - Quest progress increment
 */

// ============================================================================
// CONSTANTS
// ============================================================================

const cacheManager = require("../../../src/managers/cacheManager");
const ui = require("../../../src/config/ui");
const {
  advanceTime,
  getTimeState,
  getWeather,
  getSeason,
} = require("../../../src/survival/helpers/survivalTime");
const leveling = require("../../../src/survival/engines/survivalLeveling");
const diffHelper = require("../../../src/survival/helpers/difficultyHelper");
const currency = require("../../../src/survival/engines/currency");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const {
  safeParseInventory,
} = require("../../../src/survival/engines/inventoryHelper");

const JOBS = {
  janitor: {
    reqInt: 1,
    reqStr: 1,
    reqAgi: 1,
    baseSalary: 200,
    time: 2,
    title: "Tukang Sapu",
  },
  office: {
    reqInt: 10,
    reqStr: 1,
    reqAgi: 1,
    baseSalary: 500,
    time: 4,
    title: "Pekerja Kantoran",
  },
  doctor: {
    reqInt: 30,
    reqStr: 5,
    reqAgi: 20,
    baseSalary: 1500,
    time: 6,
    title: "Dokter Spesialis",
  },
  ceo: {
    reqInt: 80,
    reqStr: 10,
    reqAgi: 30,
    baseSalary: 4500,
    time: 8,
    title: "CEO Perusahaan",
  },
};

const BOOSTERS = {
  basic_shovel: { name: "Sekop Biasa", mult: 1.2 },
  steel_pickaxe: { name: "Beliung Baja", mult: 1.5 },
  enchanted_gloves: { name: "Sarung Tangan Ajaib", mult: 2.0 },
  lucky_charm: { name: "Jimat Keberuntungan", mult: 2.5 },
  laptop_gaming: { name: "Laptop Gaming", mult: 3.0 },
  vip_card: { name: "Kartu VIP", mult: 4.0 },
  golden_ticket: { name: "Tiket Emas", mult: 5.0 },
};

const CITY_LOCATIONS = ["kota", "city", "kota_pratama", "pratama"];

function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival work
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    if (
      typeof interaction.deferUpdate === "function" &&
      !interaction.deferred &&
      !interaction.replied
    ) {
      await interaction.deferUpdate().catch(() => {});
    }

    const user = interaction.user;
    const pekerjaan = interaction.options?.getString?.("pekerjaan") || null;

    const survival = await cacheManager.getUserSurvival(user.id);
    const profile = await cacheManager.getUserProfile(user.id);
    const preRpgState = survival.rpg_state || {};
    const preDiffConfig = diffHelper.getDifficultyConfig(
      preRpgState.difficulty || "Normal",
    );

    if (survival.currentLocation === "prison")
      return ui.sendError(interaction, "err_sys_68", true);
    if (!CITY_LOCATIONS.includes(survival.currentLocation))
      return ui.sendError(interaction, "err_sys_69", true);
    if (
      preDiffConfig.canPassOut &&
      ((survival.hunger || 0) <= 25 || (survival.thirst || 0) <= 25)
    )
      return ui.sendError(interaction, "err_sys_70", true);

    const job = JOBS[pekerjaan] || JOBS.janitor;
    const int = survival.intelligence || 1;
    const str = survival.strength || 1;
    const agi = survival.agility || 1;

    if (int < job.reqInt || str < job.reqStr || agi < job.reqAgi) {
      return ui.sendError(
        interaction,
        [
          `Maaf ya, kemampuanmu belum cukup untuk jadi **${job.title}**. Naura yakin kamu bisa kalau berlatih sedikit lagi!`,
          "",
          `Syaratnya: ${e("read", "\uD83E\uDDE0")} ${job.reqInt} INT \u2022 ${e("happy", "\uD83D\uDCAA")} ${job.reqStr} STR \u2022 ${e("chirping", "\uD83C\uDFC3")} ${job.reqAgi} AGI`,
          `Punyamu sekarang: INT ${int} \u2022 STR ${str} \u2022 AGI ${agi}`,
        ].join("\n"),
        true,
      );
    }

    const rpgState = survival.rpg_state || {};

    if (rpgState.sick) {
      return ui.sendError(
        interaction,
        `${e("cry", "\uD83E\uDD12")} Kamu sedang sakit, jadi belum ada kantor yang mau menerimamu. Minum obat dan istirahat dulu ya, kesehatanmu lebih penting.`,
        true,
      );
    }

    const inventory = safeParseInventory(profile.inventory);

    if (pekerjaan === "doctor" || pekerjaan === "ceo") {
      const hasIjazah = inventory.some((i) => i && i.id === "certificate");
      if (!hasIjazah) {
        return ui.sendError(
          interaction,
          `${e("read", "\uD83C\uDF93")} Posisi **${job.title}** butuh sertifikat akademik resmi. Belajar dan ikut ujian Prof. Habibie dulu lewat \`/survival study\` ya, Naura dukung kamu!`,
          true,
        );
      }
    }

    const timeUpdate = await advanceTime(user.id, job.time);
    const timeState = getTimeState(timeUpdate.hour);
    const weather = getWeather(timeUpdate.day, timeUpdate.hour);
    const season = getSeason(timeUpdate.day);
    const diffConfig = diffHelper.getDifficultyConfig(
      rpgState.difficulty || "Normal",
    );

    const {
      calculateVitalRewardBonus,
      applyWorkStudyZeroVitalStamina,
    } = require("../../../src/survival/helpers/survivalVitals");

    const intBonus = int * 5;
    const baseSalaryWithInt = job.baseSalary + intBonus;
    const rewardCalc = calculateVitalRewardBonus(baseSalaryWithInt, survival, {
      type: "coin",
      currencyKind: currency.COIN,
      includeDifficulty: true,
    });
    let salary = rewardCalc.finalAmount;

    let bestMultiplier = 1;
    let activeBoosterName = null;

    for (const item of inventory) {
      const booster = item && BOOSTERS[item.id];
      if (booster && booster.mult > bestMultiplier) {
        bestMultiplier = booster.mult;
        activeBoosterName = booster.name;
      }
    }

    if (bestMultiplier > 1) salary = Math.floor(salary * bestMultiplier);
    const baseSalaryBeforeVip = salary;

    const {
      getUserPremiumTier,
      getWorkWageBonus,
    } = require("../../../src/premium/premiumHelper");
    const {
      isTrialActive,
      recordTrialBonus,
      buildMissedBonusHint,
    } = require("../../../src/premium/premiumTrial");
    const tier = getUserPremiumTier(profile);
    const wageBonusPercent = getWorkWageBonus(tier);
    if (wageBonusPercent > 0) {
      salary = Math.floor(salary * (1 + wageBonusPercent));
    }

    const drainHunger = Math.floor(job.time * 5 * diffConfig.drainMultiplier);
    const drainThirst = Math.floor(job.time * 6 * diffConfig.drainMultiplier);

    const newHunger = Math.max(0, (survival.hunger || 0) - drainHunger);
    const newThirst = Math.max(0, (survival.thirst || 0) - drainThirst);

    // Rule 1.8: upah dulu, biaya belakangan. Bila penulisan gaji gagal,
    // pemain tidak boleh kehilangan tenaga untuk hasil yang tidak masuk.
    const walletAfter = await currency.reward(
      currency.COIN,
      { survival, profile },
      salary,
    );

    if (wageBonusPercent > 0 && isTrialActive(profile)) {
      await recordTrialBonus(user.id, {
        bonusCoins: salary - baseSalaryBeforeVip,
        worksCount: 1,
      }).catch(() => {});
    }

    // Rule 1.8: kuras statistik sebagai delta negatif atomik, bukan nilai
    // absolut hasil pembacaan cache. Dua shift yang selesai berdekatan bisa
    // saling menimpa bila ditulis absolut. Statistik yang akan menyentuh nol
    // ditulis sebagai angka pasti supaya tidak pernah minus.
    const drain = {};
    const floored = {};
    for (const [field, amount] of [
      ["hunger", drainHunger],
      ["thirst", drainThirst],
    ]) {
      if (amount <= 0) continue;
      const now = Number(survival[field]) || 0;
      if (now - amount <= 0) floored[field] = 0;
      else drain[field] = -amount;
    }

    if (Object.keys(drain).length > 0) {
      await cacheManager.incrementUserSurvival(user.id, drain);
    }
    await cacheManager.updateUserSurvival(user.id, floored);

    const zeroVitalStamina = await applyWorkStudyZeroVitalStamina(
      user.id,
      survival,
    );

    const xpData = await leveling.addPlayerXP(user.id, job.time * 15);

    try {
      const {
        incrementQuestProgress,
      } = require("../../../src/survival/engines/questGenerator");
      await incrementQuestProgress(user.id, `work_${pekerjaan}`);

      const UserQuest = require("../../../src/models/UserQuest");
      const today = new Date().toISOString().split("T")[0];
      const [quest] = await UserQuest.findOrCreate({
        where: { userId: user.id },
        defaults: { lastReset: today },
      });

      if (quest.lastReset !== today) {
        quest.workCount = 0;
        quest.dungeonKills = 0;
        quest.collectCount = 0;
        quest.isClaimed = false;
        quest.lastReset = today;
      }

      quest.workCount = (quest.workCount || 0) + 1;
      // Rule 1.8: fields eksplisit agar tidak menimpa kolom lain.
      await quest.save({ fields: ["workCount"] });
    } catch (err) {
      // Intentional: Papan misi opsional, jadi galatnya tidak boleh membatalkan gaji.
    }

    const lines = [
      `Kerja bagus! Kamu menyelesaikan shift sebagai **${job.title}** selama **${job.time} jam**. Naura bawakan minum, ya?`,
      "",
      `> ${e("cheers", "\uD83D\uDCB5")} Gaji diterima: ${currency.format(currency.COIN, salary)} *(termasuk bonus INT +${intBonus})*`,
      `> ${e("read", "\uD83D\uDC5D")} Saldo dompetmu sekarang: **${walletAfter.toLocaleString("id-ID")}**`,
    ];

    if (wageBonusPercent > 0)
      lines.push(
        `> ${e("impressed", "\uD83D\uDC8E")} Bonus VIP **+${Math.round(wageBonusPercent * 100)}%** ikut dihitung`,
      );
    else if (tier === "none") {
      const trialHint = buildMissedBonusHint(profile, {
        baseSalary: baseSalaryBeforeVip,
      });
      if (trialHint) lines.push(trialHint);
    }
    if (activeBoosterName)
      lines.push(
        `> ${e("happy", "\uD83D\uDE80")} Booster aktif: **${activeBoosterName}** (gaji x${bestMultiplier})`,
      );
    if (rewardCalc.wellFed && rewardCalc.wellFed.coinBonus > 0) {
      lines.push(
        `> ${e(rewardCalc.wellFed.emojiKey, "🌟")} Status **${rewardCalc.wellFed.label}**: bonus +${Math.round(rewardCalc.wellFed.coinBonus * 100)}% gaji PD & +${Math.round(rewardCalc.wellFed.xpBonus * 100)}% XP`,
      );
    } else if (zeroVitalStamina.applied) {
      lines.push(
        `> ${e("vital_lelah", "⏳")} Status **Lelah**: menarik stamina darurat **-${zeroVitalStamina.spent}** (hasil gaji tetap utuh 100%)`,
      );
    }

    if (xpData && xpData.hasLeveledUp) {
      lines.push(
        "",
        `${e("impressed", "\uD83C\uDF1F")} **Naik level!** Kamu sekarang **Level ${xpData.currentLevel}**, dan batas statusmu naik jadi **${xpData.maxStatCap}**. Naura bangga banget!`,
      );
    }

    const fields = [
      {
        name: "Kondisi fisikmu",
        value: `${e("eat", "\uD83C\uDF54")} Lapar ${Math.floor(newHunger)}% \u2022 ${e("chirping", "\uD83E\uDD64")} Haus ${Math.floor(newThirst)}%`,
      },
      {
        name: "Waktu & cuaca",
        value: `${timeState.emoji} Hari ${timeUpdate.day}, ${String(timeUpdate.hour).padStart(2, "0")}:00\n${season.emoji} ${season.name} \u2022 ${weather.emoji} ${weather.name}`,
      },
    ];

    const weatherName = weather.name || "";
    const accentColor = weatherName.includes("Badai")
      ? "#1f2937"
      : weatherName.includes("Hujan")
        ? "#3b82f6"
        : weatherName.includes("Panas")
          ? "#ef4444"
          : ui.getColor("success");

    const payload = buildContainerV2({
      accentColorHex: accentColor,
      authorName: "Naura Employment Center",
      title: `${e("cheers", "\uD83C\uDFE2")} Shift selesai: ${job.title}`,
      iconURL: user.displayAvatarURL(),
      expression: "economy",
      description: lines.join("\n"),
      fields,
      buttonsRow: [
        survivalUI.buildSurvivalActionRow("economy", user.id, {
          exclude: ["work"],
          survival,
          profile,
        }),
      ],
      footerText: ui.getFooter("survival"),
    });

    return interaction.editReply({ ...payload, embeds: [] });
  },
};
