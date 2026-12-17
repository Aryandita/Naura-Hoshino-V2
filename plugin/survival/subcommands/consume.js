"use strict";

/**
 * @module consume
 * @description Subcommand /survival consume - Konsumsi item makanan/minuman untuk memulihkan vitals.
 *
 * Fitur Utama:
 * - Item effect lookup (hunger, thirst, hp, stamina)
 * - Inventory consumption dengan atomic decrement
 * - Cooldown tracking per item type
 * - Buff application dari consumable spesial
 */

const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require("discord.js");

// ============================================================================
// CONSTANTS
// ============================================================================

const cacheManager = require("../../../src/managers/cacheManager");
const itemsConfig = require("../../../src/survival/data/items");
const {
  safeParseInventory,
} = require("../../../src/survival/engines/inventoryHelper");
const consumeItem = require("../../../src/survival/helpers/consumeItem");
const ui = require("../../../src/config/ui");
const { logger } = require("../../../src/managers/logger");
const leveling = require("../../../src/survival/engines/survivalLeveling");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const {
  applyItemEffect,
} = require("../../../src/survival/helpers/specialEffects");
const {
  extractConsumableEffects,
  hasConsumableVitalEffects,
} = require("../../../src/survival/helpers/itemEffects");
const {
  resolveItemEmoji,
} = require("../../../src/survival/helpers/itemEmojiResolver");

const COLLECTOR_MS = 60000;
const MAX_OPTIONS = 25;

const ITEM_EMOJI = {
  apple: "\uD83C\uDF4E",
  mineral_water: ui.getEmoji("rpg_droplet"),
  diamond_ring: ui.getEmoji("naura_shard"),
  luck_crown: ui.getEmoji("ui_crown"),
  midas_gloves: "\uD83E\uDDE4",
  void_backpack: ui.getEmoji("rpg_backpack"),
  star_compass: "\uD83E\uDDED",
  memory_album: "\uD83D\uDCD4",
  phoenix_charm: "\uD83E\uDEB6",
  eternal_pet_egg: ui.getEmoji("rpg_pet_egg"),
  trial_voucher_1d: ui.getEmoji("rpg_ticket_vip"),
};

function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

// Pesan penolakan khas Naura untuk setiap alasan kegagalan dari specialEffects.
const EFFECT_FAIL = {
  no_bond:
    "Kamu belum punya kedekatan sama siapa pun, jadi cincinnya belum ada yang bisa dipakaikan. Coba akrab dulu lewat `/survival npc` ya, Naura bantu doakan!",
  already_married:
    "Kamu kan sudah menikah, sayang. Cincinnya Naura simpan balik ke tas, jangan sampai ada yang cemburu!",
  already_owned:
    "Khasiat barang ini sudah menempel permanen di kamu, jadi nggak bisa dipakai dua kali. Naura simpan lagi ya biar nggak terbuang.",
  unknown_effect:
    "Hmm, Naura belum tahu cara memakai barang ini. Nanti Naura tanya Bagas dulu, ya!",
};

function optionEmoji(itOrId) {
  const raw =
    typeof itOrId === "string"
      ? ITEM_EMOJI[itOrId] || resolveItemEmoji(itOrId)
      : resolveItemEmoji(itOrId) || ITEM_EMOJI[itOrId?.id];
  return (
    ui.parseEmoji(raw || e("soup", "\uD83C\uDF72")) || { name: "\uD83C\uDF72" }
  );
}

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival consume
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    if (!interaction.deferred && !interaction.replied) {
      if (typeof interaction.deferUpdate === "function") {
        await interaction.deferUpdate().catch(() => {});
      } else if (typeof interaction.deferReply === "function") {
        await interaction.deferReply().catch(() => {});
      }
    }

    try {
      const user = interaction.user;
      const profile = await cacheManager.getUserProfile(user.id);

      const inventory = safeParseInventory(profile.inventory);
      const usable = {};

      // Selain perbekalan biasa, barang Voucher Beasiswa berkhasiat dan hasil
      // buruan/tangkapan yang bisa dimakan juga dapat dipakai dari sini.
      for (const entry of inventory) {
        if (!entry || !entry.id) continue;
        const conf = itemsConfig.find((it) => it.id === entry.id);
        if (!conf) continue;
        const edible =
          conf.category === "consumable" ||
          Boolean(conf.effect) ||
          hasConsumableVitalEffects(conf);
        if (!edible) continue;

        const qty = Math.max(1, Number(entry.amount) || 1);
        if (!usable[conf.id]) usable[conf.id] = { ...conf, count: qty };
        else usable[conf.id].count += qty;
      }

      const keys = Object.keys(usable).slice(0, MAX_OPTIONS);

      if (keys.length === 0) {
        const empty = buildErrorContainerV2({
          title: `${e("shy", "\uD83C\uDF92")} Tas kamu kosong`,
          description:
            "Duh, nggak ada bekal sama sekali di tasmu. Yuk mancing, nambang, atau mampir ke warung Pak Damar dulu. Naura temani!",
          footerText: ui.getFooter("survival"),
        });
        return interaction.editReply({ ...empty, embeds: [] });
      }

      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId("consume_item")
        .setPlaceholder("Pilih bekal atau barang yang mau dipakai...")
        .addOptions(
          keys.map((id) => {
            const it = usable[id];
            return new StringSelectMenuOptionBuilder()
              .setLabel(`${it.name} (x${it.count})`.substring(0, 100))
              .setDescription(
                (it.effect
                  ? "Khasiat permanen"
                  : it.description || "Perbekalan"
                ).substring(0, 100),
              )
              .setEmoji(optionEmoji(it))
              .setValue(id);
          }),
        );

      const selectRow = new ActionRowBuilder().addComponents(selectMenu);

      const menuPayload = buildContainerV2({
        accentColorHex: survivalUI.getColor("moss"),
        authorName: "Naura Survival Kit",
        title: `${e("happy", "\uD83C\uDF92")} Bekal survival kamu`,
        iconURL: user.displayAvatarURL(),
        expression: "info",
        description:
          "Ini isi tasmu yang Naura rapikan! Mau makan, minum, atau pakai barang spesial? Pilih saja di bawah, Naura siapkan.",
        buttonsRow: selectRow,
        footerText: ui.getFooter("survival"),
      });

      const response = await interaction.editReply({
        ...menuPayload,
        embeds: [],
      });

      const collector = response.createMessageComponentCollector({
        filter: (i) => i.user.id === user.id,
        time: COLLECTOR_MS,
        max: 1,
      });

      async function onSelect(i) {
        const selectedId = i.values[0];
        const conf = itemsConfig.find((it) => it.id === selectedId);
        if (!conf || !keys.includes(selectedId)) return;

        // Baca ulang data survival & profil terbaru saat user memilih item agar
        // nilai vital tidak memakai snapshot basi sebelum klik.
        const latestSurvival = await cacheManager.getUserSurvival(user.id);
        const latestProfile = await cacheManager.getUserProfile(user.id);
        if (!latestSurvival || !latestProfile)
          throw new Error("Missing survival profile");
        const unit = safeParseInventory(latestProfile.inventory).find(
          (entry) => entry?.id === selectedId,
        ) || { id: selectedId, name: conf.name };
        const unavailable = () =>
          i.editReply(
            buildErrorContainerV2({
              interaction,
              errorMessage: "survival_item_unavailable",
            }),
          );

        // Jalur barang berkhasiat: tidak menyentuh statistik lapar/haus.
        if (conf.effect) {
          const result = await consumeItem(user.id, unit, () =>
            applyItemEffect(conf.effect, {
              survival: latestSurvival,
              userId: user.id,
            }),
          );

          if (!result.ok) {
            if (result.reason === "not_enough") return unavailable();
            const reject = buildErrorContainerV2({
              title: `${e("akward", "\uD83D\uDE05")} Belum bisa dipakai`,
              description:
                EFFECT_FAIL[result.reason] || EFFECT_FAIL.unknown_effect,
              footerText: ui.getFooter("survival"),
            });
            return i.editReply({
              ...reject,
              embeds: [],
              components: reject.components,
            });
          }

          const lines = [
            `Kamu memakai **${conf.name}**, dan khasiatnya menempel permanen!`,
            "",
          ];

          const MYTHIC_HATCH_DATA = {
            mythic_celestial_egg: {
              petType: "kirin",
              petName: "Kirin Surgawi",
              passiveSkill: "celestial_1",
              imgName: "kirin.png",
              title: `${ui.getEmoji("sparkles") || `${ui.getEmoji("ai_sparkle") || "✨"}`} Kirin Surgawi Menetas!`,
              desc: "Makhluk sakral pelindung dimensi Hoshino ini kini setia menemanimu.",
              skillDesc: "+30 HP, +15 DMG, +8 Dodge, +8 Crit (All-Rounder)",
            },
            egg_leviathan: {
              petType: "leviathan",
              petName: "Leviathan Samudra",
              passiveSkill: "tank_1",
              imgName: "leviathan.png",
              title: `${ui.getEmoji("water") || "🌊"} Leviathan Laut Dalam Menetas!`,
              desc: "Raksasa samudra purba ini melindungimu dengan lapisan aura perisai air abadi.",
              skillDesc:
                "+80 HP (Drastis!), +2 DMG, +1 Dodge, +1 Crit (Immortal Tanker)",
            },
            egg_bahamut: {
              petType: "bahamut",
              petName: "Bahamut Kehancuran",
              passiveSkill: "berserk_1",
              imgName: "bahamut.png",
              title: `${ui.getEmoji("fire") || "🔥"} Bahamut Kehancuran Menetas!`,
              desc: "Naga api apokaliptik pembawa kehancuran mutlak siap membakar semua lawanmu.",
              skillDesc:
                "+5 HP, +35 DMG (Drastis!), +1 Dodge, +2 Crit (Pure Berserker)",
            },
            egg_garuda: {
              petType: "garuda",
              petName: "Garuda Badai Surya",
              passiveSkill: "agility_1",
              imgName: "garuda.png",
              title: `${ui.getEmoji("stamina") || "⚡"} Garuda Badai Surya Menetas!`,
              desc: "Dewa angin dan kilat suci ini memberimu kecepatan gerak secepat cahaya.",
              skillDesc:
                "+10 HP, +5 DMG, +20 Dodge & +15 Crit (Drastis!) (Phantom God)",
            },
          };

          if (MYTHIC_HATCH_DATA[conf.effect]) {
            const UserPet = require("../../../src/models/UserPet");
            const fs = require("fs");
            const path = require("path");
            const { AttachmentBuilder } = require("discord.js");
            const hatch = MYTHIC_HATCH_DATA[conf.effect];

            // Nonaktifkan pet lama
            await UserPet.update(
              { isActive: false },
              { where: { userId: user.id } },
            );

            // Buat Pet Mitologi Baru
            await UserPet.create({
              userId: user.id,
              petName: hatch.petName,
              petType: hatch.petType,
              isTamed: true,
              isActive: true,
              petLevel: 1,
              affection: 100,
              mood: "happy",
              evolutionStage: 1,
              passiveSkill: hatch.passiveSkill,
            });

            lines.push(
              `${ui.getEmoji("star") || "🌟"} **KEJAIBAN MITOLOGI!** Telur mitologi bergetar dahsyat dan menetaskan **${hatch.petName}**!`,
              `${hatch.desc}`,
              `> ${ui.getEmoji("battle") || "⚔️"} **Passive Skill Aktif:** \`${hatch.passiveSkill}\` (${hatch.skillDesc})`,
              `> ${ui.getEmoji("cat_pet") || "🐾"} Ketik \`/survival rpg pet\` untuk merawat, melihat evolusi, dan bermain bersamanya!`,
            );

            let petAttachment = null;
            const imgPath = path.join(
              __dirname,
              `../../../assets/survival/pets/${hatch.imgName}`,
            );
            if (fs.existsSync(imgPath)) {
              petAttachment = new AttachmentBuilder(imgPath, {
                name: "pet.png",
              });
            }

            const done = buildContainerV2({
              accentColorHex: survivalUI.getColor("amber"),
              authorName: "Naura Mythic Hatching",
              title: hatch.title,
              iconURL: user.displayAvatarURL(),
              expression: "cheers",
              description: lines.join("\n"),
              bannerAttachmentName: petAttachment ? "pet.png" : undefined,
              files: petAttachment ? [petAttachment] : [],
              footerText: ui.getFooter("survival"),
            });

            return i.editReply(done);
          } else if (conf.effect === "max_romance") {
            lines.push(
              `${e("blowkiss", "\uD83D\uDC8D")} Kamu resmi menikah dengan **${result.npcName}**! Naura ikut menangis bahagia, sungguh...`,
            );
          } else if (conf.effect === "luck_crown") {
            lines.push(
              `${e("impressed", "\uD83D\uDC51")} LUCK kamu naik dari **${result.before}** jadi **${result.after}** (+${result.gained}) selamanya!`,
            );
          } else if (conf.effect === "trial_vip_1d") {
            const expiryTs = result.expiry
              ? Math.floor(new Date(result.expiry).getTime() / 1000)
              : null;
            const expiryStr = expiryTs
              ? `<t:${expiryTs}:F> (<t:${expiryTs}:R>)`
              : "24 jam ke depan";
            lines.push(
              `${e("cheers", "\u2728")} **Voucher VIP 1 Hari** berhasil diaktifkan!`,
              `Status **🌱 Naura VIP Starter** kamu aktif hingga **${expiryStr}**.`,
              `Nikmati kuota obrolan AI tak terbatas, bonus XP obrolan, dan gaji survival bertambah!`,
            );
          } else {
            lines.push(
              `${e("cheers", "\u2728")} **${result.label}** sudah aktif buat kamu, permanen tanpa kedaluwarsa.`,
            );
          }

          const done = buildContainerV2({
            accentColorHex: ui.getColor("success") || "#00FF00",
            authorName: "Naura Survival Kit",
            title: `${e("cheers", "\uD83C\uDF1F")} Khasiatnya aktif!`,
            iconURL: user.displayAvatarURL(),
            expression: "reward",
            description: lines.join("\n"),
            footerText: ui.getFooter("survival"),
          });

          return i.editReply({ ...done, embeds: [] });
        }

        // Normalisasi seluruh format efek consumable (effects, flat, & Restore).
        const parsedEffects = extractConsumableEffects(conf);
        const hpGain = parsedEffects.hp;
        const hungerGain = parsedEffects.hunger;
        const thirstGain = parsedEffects.thirst;
        let staminaGain = parsedEffects.stamina;

        const survivalVitals = require("../../../src/survival/helpers/survivalVitals");
        const isFoodOrDrink =
          conf.iconType === "food" ||
          conf.iconType === "drink" ||
          conf.category === "consumable" ||
          hungerGain > 0 ||
          thirstGain > 0;

        let tierEnergyBonus = 0;
        if (isFoodOrDrink) {
          tierEnergyBonus = Math.min(
            25,
            survivalVitals.calculateFoodEnergyBonus(conf),
          );
          staminaGain = staminaGain + tierEnergyBonus;
        }

        // Hitung level cap HP memakai data survival terbaru
        const level = latestSurvival.survival_level || 1;
        const maxStat = leveling.getMaxStatCap(level);
        const activeStrength = Math.min(latestSurvival.strength || 1, maxStat);
        const maxPlayerHP =
          100 + Math.floor(level / 5) * 10 + activeStrength * 10;

        let maxStamina = 100;
        try {
          const {
            getUserPremiumTier,
            getMaxEnergy,
          } = require("../../../src/premium/premiumHelper");
          maxStamina = getMaxEnergy(getUserPremiumTier(latestProfile));
        } catch (_) {
          maxStamina = 100;
        }

        // Hitung nilai baru dengan guard null/NaN serta pertahankan stamina ekstra
        // agar stamina > maxStamina tidak turun mendadak saat makan.
        const rawHp = latestSurvival.hp;
        const currentHP =
          rawHp !== undefined &&
          rawHp !== null &&
          Number.isFinite(Number(rawHp))
            ? Math.max(0, Number(rawHp))
            : maxPlayerHP;
        const currentHunger = Math.max(0, Number(latestSurvival.hunger) || 0);
        const currentThirst = Math.max(0, Number(latestSurvival.thirst) || 0);
        const currentStamina = Math.max(0, Number(latestSurvival.stamina) || 0);
        const staminaCeiling = Math.max(maxStamina, currentStamina);

        const newHP = Math.min(maxPlayerHP, currentHP + hpGain);
        const newHunger = Math.min(
          100,
          Math.max(0, currentHunger + hungerGain),
        );
        const newThirst = Math.min(
          100,
          Math.max(0, currentThirst + thirstGain),
        );
        const newStamina = Math.min(
          staminaCeiling,
          Math.max(0, currentStamina + staminaGain),
        );

        const deltas = {};
        if (hungerGain !== 0) deltas.hunger = newHunger - currentHunger;
        if (thirstGain !== 0) deltas.thirst = newThirst - currentThirst;
        if (staminaGain !== 0) deltas.stamina = newStamina - currentStamina;
        if (hpGain !== 0) deltas.hp = newHP - (Number(rawHp) || 0);
        const result = await consumeItem(user.id, unit, async () => ({
          ok:
            !Object.keys(deltas).length ||
            (await cacheManager.incrementUserSurvival(user.id, deltas)),
        }));
        if (result.reason === "not_enough") return unavailable();
        if (!result.ok) throw new Error("Survival vitals update rejected");
        await leveling.addPlayerXP(user.id, 1);
        if (typeof cacheManager.flushUser === "function") {
          await cacheManager.flushUser(user.id).catch((flushErr) => {
            logger.warn(
              `[SURVIVAL CONSUME] flushUser gagal untuk ${user.id}: ${flushErr?.message || flushErr}`,
            );
          });
        }
        if (typeof cacheManager.smartInvalidateUserCanvas === "function") {
          cacheManager.smartInvalidateUserCanvas(user.id).catch(() => {});
        }

        // Susun pesan kondisi setelah konsumsi
        const refreshed = await cacheManager.getUserSurvival(user.id);
        const displayHunger = refreshed.hunger ?? newHunger;
        const displayThirst = refreshed.thirst ?? newThirst;
        const displayStamina = refreshed.stamina ?? newStamina;
        const displayHP = refreshed.hp ?? newHP;

        const lines = [
          `Nyam nyam~ kamu menghabiskan **${conf.name}**. Enak, kan? Naura senang lihat kamu makan.`,
          "",
          `**${e("read", "\u2728")} Kondisimu sekarang**`,
        ];

        if (hungerGain > 0) {
          const hunBar = survivalUI.buildVitalsBar({
            current: displayHunger,
            target: 100,
            length: 8,
            showPercentage: true,
          });
          lines.push(
            `> ${e("eat", "\uD83C\uDF54")} Lapar: \`${hunBar.bar}\` *(+${hungerGain})*`,
          );
        }
        if (thirstGain > 0) {
          const thiBar = survivalUI.buildVitalsBar({
            current: displayThirst,
            target: 100,
            length: 8,
            showPercentage: true,
          });
          lines.push(
            `> ${e("chirping", "\uD83E\uDD64")} Haus: \`${thiBar.bar}\` *(+${thirstGain})*`,
          );
        }
        if (staminaGain > 0) {
          const staBar = survivalUI.buildVitalsBar({
            current: displayStamina,
            target: maxStamina,
            length: 8,
            showPercentage: true,
          });
          const bonusTag =
            tierEnergyBonus > 0
              ? ` *(Tier ${conf.tier || 1} bonus +${tierEnergyBonus}${ui.getEmoji("ai_vip_fast")})*`
              : "";
          lines.push(
            `> ${e("happy", "\u26A1")} Stamina: \`${staBar.bar}\` *(+${staminaGain})${bonusTag}*`,
          );
        }
        if (hpGain > 0) {
          const hpBar = survivalUI.buildVitalsBar({
            current: displayHP,
            target: maxPlayerHP || 100,
            length: 8,
            showPercentage: true,
          });
          lines.push(
            `> ${e("cheers", "\u2764\uFE0F")} HP: \`${hpBar.bar}\` *(+${hpGain} dipulihkan)*`,
          );
        }

        if (
          hungerGain === 0 &&
          thirstGain === 0 &&
          staminaGain === 0 &&
          hpGain === 0
        ) {
          lines.push(
            "> *(Item ini tidak memberikan efek statistik langsung.)*",
          );
        }

        lines.push(
          "",
          `${e("impressed", "\uD83C\uDF1F")} Naura kasih bonus **+1 XP**. Semangat terus, ya!`,
        );

        const success = buildContainerV2({
          accentColorHex: survivalUI.getColor("moss"),
          authorName: "Naura Survival Kit",
          title: `${e("eat", "\uD83D\uDE0B")} Yummy, habis!`,
          iconURL: user.displayAvatarURL(),
          expression: "success",
          description: lines.join("\n"),
          buttonsRow: [survivalUI.buildSurvivalActionRow("vitals", user.id)],
          footerText: ui.getFooter("survival"),
        });

        await i.editReply({ ...success, embeds: [] });
      }

      collector.on("collect", async (i) => {
        try {
          await i.deferUpdate();
          await cacheManager.withLock(
            `survival:consume:${user.id}`,
            30000,
            () => onSelect(i),
          );
        } catch (err) {
          logger.error(
            `[SURVIVAL CONSUME] user=${user.id} item=${i.values?.[0]} interaction=${i.id}`,
            err,
          );
          const failure = buildErrorContainerV2({
            interaction,
            errorMessage: "survival_sys_error",
          });
          if (i.deferred || i.replied)
            await i.editReply(failure).catch(() => {});
        }
      });

      collector.on("end", (collected) => {
        if (collected.size > 0) return;

        const timeout = buildErrorContainerV2({
          title: `${e("sleepy", "\u231B")} Waktunya habis`,
          description:
            "Naura sudah tunggu satu menit, tapi belum ada yang dipilih. Nggak apa-apa, panggil Naura lagi kalau perut kamu sudah keroncongan!",
          buttonsRow: [survivalUI.buildSurvivalActionRow("vitals", user.id)],
          footerText: ui.getFooter("survival"),
        });

        interaction.editReply({ ...timeout, embeds: [] }).catch(() => {});
      });
    } catch (err) {
      logger.error("[SURVIVAL CONSUME ERROR]", err);
      const errPayload = buildErrorContainerV2({
        title: `${e("akward", "😅")} Gagal Membuka Bekal`,
        description:
          "Duh, ada sedikit kendala waktu Naura merapikan bekalmu. Coba buka kembali sebentar lagi ya!",
        footerText: ui.getFooter("survival"),
      });
      return interaction
        .editReply({ ...errPayload, embeds: [] })
        .catch(() => {});
    }
  },
};
