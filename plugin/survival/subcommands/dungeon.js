// Lokasi: plugin/survival/subcommands/dungeon.js
"use strict";

/**
 * @module dungeon
 * @description Subcommand /survival dungeon - Infinite dungeon crawler dengan procedural rooms dan boss fights.
 *
 * Fitur Utama:
 * - Procedural room generation
 * - Combat encounter system
 * - Boss fight mechanics
 * - Loot drop pool per floor
 * - Leaderboard damage tracking
 */

const { AttachmentBuilder, MessageFlags } = require("discord.js");
const {
  buildErrorContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
// ============================================================================
// CONSTANTS
// ============================================================================

const survivalUI = require("../../../src/utils/survivalUIHelper");
const UserSurvival = require("../../../src/models/UserSurvival");
const cacheManager = require("../../../src/managers/cacheManager");
const ui = require("../../../src/config/ui");
const diffHelper = require("../../../src/survival/helpers/difficultyHelper");
const currency = require("../../../src/survival/engines/currency");
const combat = require("../../../src/survival/engines/dungeonCombat");
const render = require("../../../src/survival/engines/dungeonRender");
const rewards = require("../../../src/survival/engines/dungeonRewards");
const helpers = require("../../../src/survival/helpers/craftHelpers");
const {
  safeParseInventory,
} = require("../../../src/survival/engines/inventoryHelper");
const {
  DUNGEON_PASS_ID,
  DUNGEON_SPECIAL_PASS_ID,
} = require("../../../src/survival/data/items_dungeon");
const {
  evaluateDungeonEntryRequirement,
} = require("../../../src/domain/decisions/dungeonDecisions");

const COLLECTOR_MS = 90000;
const CHOICE_MS = 60000;
const e = helpers.e;

function errorView(message) {
  return buildErrorContainerV2({
    errorMessage: message,
    footerText: ui.getFooter("survival"),
  });
}

function ephemeral(payload) {
  return {
    ...payload,
    flags:
      (payload.flags || MessageFlags.IsComponentsV2) | MessageFlags.Ephemeral,
  };
}

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival dungeon
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;
    const [survival] = await UserSurvival.findOrCreate({
      where: { userId: user.id },
    });
    const profile = await cacheManager.getUserProfile(user.id);

    const inventory = safeParseInventory(profile.inventory);
    const passes = rewards.availablePasses(inventory);

    const isPremium = Boolean(
      profile.isPremium &&
      profile.premiumUntil &&
      profile.premiumUntil > new Date(),
    );
    const floor = profile.dungeon_floor || 1;

    const entryDecision = evaluateDungeonEntryRequirement({
      currentLocation: survival.currentLocation,
      hp: survival.hp,
      stamina: survival.stamina,
      floor,
      isPremium,
      normalPassCount: passes.normal,
      specialPassCount: passes.special,
      freeFloorLimit: combat.FREE_FLOOR_LIMIT,
    });

    if (!entryDecision.isAllowed) {
      if (entryDecision.suggestShopCta) {
        const emptyState = ui.ux.buildEmptyStatePrompt({
          type: "dungeon",
          user,
          lang: "id",
          actionCmd: "/survival shop",
          ctaLabel: "Kunjungi Warung Desa",
          ctaEmoji: ui.getEmoji("ui_cart"),
          ctaCustomId: `survival_act_shop:${user.id}`,
        });

        const {
          buildContainerV2,
        } = require("../../../src/utils/NauraContainerBuilder");
        const dungeonBanner = ui.getBanner("dungeon");
        const entryFiles = dungeonBanner
          ? [
              new AttachmentBuilder(dungeonBanner, {
                name: "banner_dungeon.png",
              }),
            ]
          : [];
        return interaction.editReply(
          buildContainerV2({
            accentColorHex: ui.getColor("crafting") || "#228B22",
            authorName: "Catatan Dungeon Naura",
            title: emptyState.title,
            description: emptyState.description,
            expression: emptyState.expression,
            bannerAttachmentName: dungeonBanner
              ? "banner_dungeon.png"
              : undefined,
            files: entryFiles,
            buttonsRow: emptyState.buttonsRow,
            footerText: ui.getFooter("survival"),
          }),
        );
      }

      return interaction.editReply(errorView(entryDecision.errorMessage));
    }

    const diffConfig = diffHelper.getDifficultyConfig(
      (survival.rpg_state || {}).difficulty || "Normal",
    );
    const stats = combat.statsFor(survival, profile);

    // ===== PERTEMPURAN =====
    const startBattle = async (passId, respond) => {
      const used = await rewards.consumePass(user.id, passId);
      if (!used.ok)
        return respond(
          ephemeral(
            errorView(
              "Tiketnya sudah tidak ada di tasmu. Coba beli lagi dulu, ya?",
            ),
          ),
        );

      const multiplier = used.multiplier;
      const enemy = combat.enemyFor(floor, diffConfig, multiplier);

      let enemyHp = enemy.maxHp;
      let playerHp = Math.min(survival.hp || 100, stats.playerMaxHp);
      let finished = false;

      const opening =
        "Kamu berhadapan dengan **" +
        enemy.name +
        "**!\n" +
        (enemy.special
          ? "Segel merahnya menyala\u2026 musuhnya jauh lebih tebal, tapi jarahannya dua kali lipat. Hati-hati, ya!"
          : "Naura pegang obat-obatannya, kamu fokus bertarung saja!");

      const message = await respond(
        await render.buildBattleView({
          user,
          stats,
          survival,
          enemy,
          enemyHp,
          playerHp,
          floor,
          logText: opening,
        }),
      );

      const collector = message.createMessageComponentCollector({
        filter: (i) => i.user.id === user.id,
        time: COLLECTOR_MS,
      });

      collector.on("collect", async (i) => {
        if (finished) return;

        try {
          await i.deferUpdate();

          if (i.customId === "dungeon_flee") {
            finished = true;
            collector.stop("flee");

            if (Math.random() * 100 < 50 + stats.agility) {
              return i.editReply(
                render.buildClosingView({
                  expression: "sleepy",
                  colorKey: "info",
                  title: e("run", "\ud83c\udfc3") + " Berhasil Kabur",
                  description:
                    "Kelincahanmu menyelamatkanmu. Naura ikut lari di sebelahmu sambil bawa tas, kok!",
                  buttonsRow: [
                    survivalUI.buildSurvivalActionRow("combat", user.id),
                  ],
                }),
              );
            }

            const hit = await rewards.applyFleePenalty(
              user.id,
              playerHp,
              floor,
            );
            return i.editReply(
              render.buildClosingView({
                expression: "cry",
                colorKey: "error",
                title: e("run", "\ud83c\udfc3") + " Gagal Kabur",
                description:
                  "Kamu tersandung dan diserang dari belakang, kehilangan **" +
                  hit.penalty +
                  " HP**. Sini, Naura obati dulu.",
                buttonsRow: [
                  survivalUI.buildSurvivalActionRow("combat", user.id),
                ],
              }),
            );
          }

          if (i.customId !== "dungeon_attack" && i.customId !== "dungeon_skill")
            return;

          const useSkill = i.customId === "dungeon_skill";
          if (
            useSkill &&
            (!stats.skill || (survival.stamina || 0) < stats.skill.cost)
          ) {
            return i.followUp(
              ephemeral(
                errorView(
                  "Staminamu belum cukup untuk skill itu. Serangan biasa dulu, ya!",
                ),
              ),
            );
          }

          const attack = combat.resolveAttack({ useSkill, stats, profile });
          let logText = attack.log;

          if (attack.cost > 0) {
            const staminaLeft = Math.max(
              0,
              (survival.stamina || 0) - attack.cost,
            );
            survival.stamina = staminaLeft;
            await cacheManager.updateUserSurvival(user.id, {
              stamina: staminaLeft,
            });
          }

          enemyHp -= attack.damage;

          if (enemyHp <= 0) {
            finished = true;
            collector.stop("win");

            const win = await rewards.grantVictory({
              userId: user.id,
              survival,
              floor,
              diffConfig,
              stats,
              multiplier,
              playerHp,
            });

            const lines = [
              "Kamu mengalahkan **" +
                enemy.name +
                "**! Naura sudah tepuk tangan dari tadi, lho.",
              "",
              currency.format(currency.FRAGMENT, win.reward.money) +
                " masuk kantongmu, sisa saldo " +
                win.balance.toLocaleString("id-ID") +
                ".",
              "XP bertambah **" + win.reward.xp + "**.",
              "",
              "**Jarahan:**",
              win.lootText,
            ];
            if (win.couponText) lines.push("", win.couponText);
            lines.push(
              "",
              "Lantai berikutnya: **" +
                win.nextFloor +
                "**. Naura tunggu di depan pintunya, ya!",
            );

            return i.editReply(
              render.buildClosingView({
                expression: "success",
                colorKey: "success",
                title: e("cheers", "\ud83c\udf89") + " Pertarungan Menang!",
                description: lines.join("\n"),
                buttonsRow: [
                  survivalUI.buildSurvivalActionRow("combat", user.id),
                ],
              }),
            );
          }

          let enemyHit = combat.enemyDamage(
            floor,
            enemy.isBoss,
            diffConfig,
            multiplier,
          );
          if (Math.random() * 100 < stats.dodgeChance) {
            enemyHit = 0;
            logText +=
              "\nKamu berkelit mulus, serangannya tidak kena sama sekali!";
          }

          playerHp -= enemyHit;

          if (playerHp <= 0) {
            finished = true;
            collector.stop("lose");
            await rewards.applyDefeat(user.id);

            const bgDanger = survivalUI.getSurvivalBackground(
              "tambang",
              "malam",
            );
            const dangerFiles = bgDanger ? [bgDanger.attachment] : [];
            const dangerAttachmentName = bgDanger
              ? bgDanger.attachmentName
              : null;

            return i.editReply(
              survivalUI.buildDangerZoneCard({
                user,
                title: e("cry", "💀") + " Kamu Tumbang di Dungeon!",
                description: `**${enemy.name}** terlalu kuat kali ini. Gatot menyeretmu keluar gua dan Naura menunggumu di desa dengan air hangat. Pulihkan fisikmu sebelum mencoba lagi!`,
                threatLevel:
                  floor >= 20 ? "EKSTREM" : floor >= 10 ? "TINGGI" : "SEDANG",
                dangerWarning: `HP kamu habis di lantai ${floor}. Seluruh stamina terkuras!`,
                topBannerAttachmentName: dangerAttachmentName,
                files: dangerFiles,
                buttonsRow: [
                  survivalUI.buildSurvivalActionRow("combat", user.id),
                ],
              }),
            );
          }

          if (enemyHit > 0)
            logText +=
              "\nMusuh membalas dan memberikan **" + enemyHit + "** damage!";

          survival.hp = playerHp;
          await cacheManager.updateUserSurvival(user.id, { hp: playerHp });

          return i.editReply(
            await render.buildBattleView({
              user,
              stats,
              survival,
              enemy,
              enemyHp,
              playerHp,
              floor,
              logText,
            }),
          );
        } catch (err) {
          finished = true;
          collector.stop("error");
        }
      });
    };

    // Kalau pemain hanya punya satu jenis tiket, langsung masuk. Kalau punya
    // keduanya, biarkan dia memilih supaya tiket mahal tidak terpakai iseng.
    if (passes.normal > 0 && passes.special > 0) {
      const choice = await interaction.editReply(
        render.buildPassChoiceView(passes),
      );
      const picker = choice.createMessageComponentCollector({
        filter: (i) => i.user.id === user.id,
        time: CHOICE_MS,
      });

      picker.on("collect", async (i) => {
        await i.deferUpdate();
        picker.stop("picked");

        if (i.customId === "dungeon_cancel") {
          return i.editReply(
            render.buildClosingView({
              expression: "shy",
              colorKey: "info",
              title: "Baik, nanti saja!",
              description:
                "Tiketmu Naura simpan utuh. Panggil Naura lagi kalau sudah siap, ya!",
            }),
          );
        }

        const passId =
          i.customId === "dungeon_use_special"
            ? DUNGEON_SPECIAL_PASS_ID
            : DUNGEON_PASS_ID;
        return startBattle(passId, (payload) => i.editReply(payload));
      });
      return;
    }

    const passId =
      passes.special > 0 ? DUNGEON_SPECIAL_PASS_ID : DUNGEON_PASS_ID;
    return startBattle(passId, (payload) => interaction.editReply(payload));
  },
};
