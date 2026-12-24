"use strict";

/**
 * @module consume
 * @description Subcommand /survival consume - Katalog berhalaman bekal ransel ala toko
 * dengan pilihan kategori, ketik angka/jumlah, konfirmasi, dan pemakaian atomik massal.
 */

const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  MessageFlags,
} = require("discord.js");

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
  disableContainerV2,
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
  paginateCatalog,
  resolveTypedSelection,
  formatConsumeCatalogBody,
  buildCatalogPaginationRow,
  buildPickNumberModal,
  buildQuantityModal,
  buildQuantityRow,
  buildConsumeConfirmPayload,
} = require("../../../src/survival/helpers/shopCatalogView");

const COLLECTOR_MS = 120000;
const ITEMS_PER_PAGE = 6;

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

function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

function ephemeral(payload) {
  return {
    ...payload,
    flags:
      (payload.flags || MessageFlags.IsComponentsV2) | MessageFlags.Ephemeral,
  };
}

function collectUsableItems(inventory) {
  const usable = new Map();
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
    if (!usable.has(conf.id)) {
      usable.set(conf.id, { ...conf, count: qty });
    } else {
      usable.get(conf.id).count += qty;
    }
  }
  return [...usable.values()];
}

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

    const user = interaction.user;

    try {
      let latestProfile = await cacheManager.getUserProfile(user.id);
      let usableList = collectUsableItems(
        safeParseInventory(latestProfile?.inventory),
      );

      if (usableList.length === 0) {
        const empty = buildErrorContainerV2({
          title: `${e("shy", "🎒")} Tas kamu kosong`,
          description:
            "Duh, nggak ada bekal sama sekali di tasmu. Yuk mancing, nambang, atau mampir ke warung Pak Damar dulu. Naura temani!",
          buttonsRow: [survivalUI.buildSurvivalActionRow("vitals", user.id)],
          footerText: ui.getFooter("survival"),
        });
        return interaction.editReply({ ...empty, embeds: [] });
      }

      let activeCategory = "all"; // all | vital | special
      let activePage = 0;
      let viewMode = "list"; // list | confirm
      let pendingConfirm = null;

      async function refreshInventory() {
        const fresh = await cacheManager.getUserProfile(user.id);
        if (fresh) latestProfile = fresh;
        usableList = collectUsableItems(
          safeParseInventory(latestProfile?.inventory),
        );
      }

      function currentPoolState() {
        const pool = usableList.filter((it) => {
          if (activeCategory === "vital") return !it.effect;
          if (activeCategory === "special") return Boolean(it.effect);
          return true;
        });
        const paged = paginateCatalog(pool, activePage, ITEMS_PER_PAGE);
        activePage = paged.page;
        return { pool, paged };
      }

      function buildCategoryRow() {
        const hasVital = usableList.some((it) => !it.effect);
        const hasSpecial = usableList.some((it) => Boolean(it.effect));
        if (!hasVital || !hasSpecial) return null;

        return new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId("consume_category")
            .setPlaceholder("Filter jenis bekal di ransel...")
            .addOptions([
              {
                label: "Semua Bekal",
                description: `${usableList.length} jenis item siap pakai`,
                value: "all",
                emoji: ui.parseEmoji(e("rpg_backpack", "🎒")),
                default: activeCategory === "all",
              },
              {
                label: "Makanan & Minuman",
                description: "Memulihkan lapar, haus, stamina, atau HP",
                value: "vital",
                emoji: ui.parseEmoji(e("hunger", "🍖")),
                default: activeCategory === "vital",
              },
              {
                label: "Barang Spesial / Khasiat",
                description: "Efek permanen & telur mitologi",
                value: "special",
                emoji: ui.parseEmoji(e("ai_sparkle", "✨")),
                default: activeCategory === "special",
              },
            ]),
        );
      }

      function renderCatalogView() {
        viewMode = "list";
        pendingConfirm = null;
        const { paged } = currentPoolState();
        const body = formatConsumeCatalogBody({
          pageItems: paged.items,
          page: paged.page,
          totalPages: paged.totalPages,
        });

        const catRow = buildCategoryRow();
        const pageRow = buildCatalogPaginationRow({
          prefix: "consume",
          page: paged.page,
          totalPages: paged.totalPages,
          itemCount: paged.items.length,
        });
        const rows = catRow ? [catRow, pageRow] : [pageRow];

        return buildContainerV2({
          accentColorHex: survivalUI.getColor("moss"),
          authorName: "Naura Survival Kit",
          title: `${e("happy", "🎒")} Bekal survival kamu`,
          iconURL: user.displayAvatarURL(),
          expression: "info",
          description: [
            "Ini isi tasmu yang Naura rapikan! Pilih barang untuk mengatur jumlah pemakaian sekaligus tanpa mengulang-ulang.",
            "",
            body,
          ].join("\n"),
          buttonsRow: rows,
          footerText: ui.getFooter("survival"),
        });
      }

      function computePerUnitEffects(conf) {
        const parsedEffects = extractConsumableEffects(conf);
        const isFoodOrDrink =
          conf.iconType === "food" ||
          conf.iconType === "drink" ||
          conf.category === "consumable" ||
          parsedEffects.hunger > 0 ||
          parsedEffects.thirst > 0;
        const survivalVitals = require("../../../src/survival/helpers/survivalVitals");
        const tierEnergyBonus = isFoodOrDrink
          ? Math.min(25, survivalVitals.calculateFoodEnergyBonus(conf))
          : 0;
        return {
          hp: parsedEffects.hp,
          hunger: parsedEffects.hunger,
          thirst: parsedEffects.thirst,
          stamina: parsedEffects.stamina + tierEnergyBonus,
          tierEnergyBonus,
        };
      }

      function renderConfirmView(entry, initialQty = 1) {
        viewMode = "confirm";
        const latestItem = usableList.find((it) => it.id === entry.id);
        if (!latestItem) return renderCatalogView();

        const ownedCount = Math.max(1, Number(latestItem.count) || 1);
        const canBulk = !latestItem.effect && ownedCount > 1;
        const safeQty = latestItem.effect
          ? 1
          : Math.max(
              1,
              Math.min(ownedCount, Math.floor(Number(initialQty) || 1)),
            );
        pendingConfirm = {
          item: latestItem,
          ownedCount,
          quantity: safeQty,
          canBulk,
        };

        const qtyRow = canBulk
          ? buildQuantityRow({
              prefix: "consume",
              currentQty: safeQty,
              presets: [1, 3],
              maxQty: Math.min(99, ownedCount),
              allowAll: true,
            })
          : null;

        return buildConsumeConfirmPayload({
          accentColorHex: survivalUI.getColor("moss"),
          iconURL: user.displayAvatarURL(),
          item: latestItem,
          ownedCount,
          quantity: safeQty,
          unitEffects: latestItem.effect
            ? null
            : computePerUnitEffects(latestItem),
          qtyRow,
          confirmCustomId: "consume_confirm_use",
          backCustomId: "consume_confirm_back",
          closeCustomId: "consume_close",
          footerText: ui.getFooter("survival"),
        });
      }

      async function executeConsume(responder, selectedId, requestedQty = 1) {
        const conf = itemsConfig.find((it) => it.id === selectedId);
        if (!conf) return null;

        const latestSurvival = await cacheManager.getUserSurvival(user.id);
        const freshProfile = await cacheManager.getUserProfile(user.id);
        if (!latestSurvival || !freshProfile)
          throw new Error("Missing survival profile");

        const freshInv = safeParseInventory(freshProfile.inventory);
        const ownedCount = freshInv
          .filter((entry) => entry?.id === selectedId)
          .reduce(
            (sum, entry) => sum + Math.max(1, Number(entry.amount) || 1),
            0,
          );
        const unit = freshInv.find((entry) => entry?.id === selectedId) || {
          id: selectedId,
          name: conf.name,
        };

        const qty = conf.effect
          ? 1
          : Math.max(1, Math.min(99, Math.floor(Number(requestedQty) || 1)));

        const unavailable = () =>
          responder.editReply(
            buildErrorContainerV2({
              interaction,
              errorMessage: "survival_item_unavailable",
            }),
          );

        if (ownedCount < qty) return unavailable();

        // Jalur barang berkhasiat permanen (selalu 1x)
        if (conf.effect) {
          const result = await consumeItem(
            user.id,
            unit,
            () =>
              applyItemEffect(conf.effect, {
                survival: latestSurvival,
                userId: user.id,
              }),
            1,
          );

          if (!result.ok) {
            if (result.reason === "not_enough") return unavailable();
            const reject = buildErrorContainerV2({
              title: `${e("akward", "😅")} Belum bisa dipakai`,
              description:
                EFFECT_FAIL[result.reason] || EFFECT_FAIL.unknown_effect,
              buttonsRow: [
                survivalUI.buildSurvivalActionRow("vitals", user.id),
              ],
              footerText: ui.getFooter("survival"),
            });
            return responder.editReply({ ...reject, embeds: [] });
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
              title: `${e("ai_sparkle", "✨")} Kirin Surgawi Menetas!`,
              desc: "Makhluk sakral pelindung dimensi Hoshino ini kini setia menemanimu.",
              skillDesc: "+30 HP, +15 DMG, +8 Dodge, +8 Crit (All-Rounder)",
            },
            egg_leviathan: {
              petType: "leviathan",
              petName: "Leviathan Samudra",
              passiveSkill: "tank_1",
              imgName: "leviathan.png",
              title: `${e("water", "🌊")} Leviathan Laut Dalam Menetas!`,
              desc: "Raksasa samudra purba ini melindungimu dengan lapisan aura perisai air abadi.",
              skillDesc:
                "+80 HP (Drastis!), +2 DMG, +1 Dodge, +1 Crit (Immortal Tanker)",
            },
            egg_bahamut: {
              petType: "bahamut",
              petName: "Bahamut Kehancuran",
              passiveSkill: "berserk_1",
              imgName: "bahamut.png",
              title: `${e("fire", "🔥")} Bahamut Kehancuran Menetas!`,
              desc: "Naga api apokaliptik pembawa kehancuran mutlak siap membakar semua lawanmu.",
              skillDesc:
                "+5 HP, +35 DMG (Drastis!), +1 Dodge, +2 Crit (Pure Berserker)",
            },
            egg_garuda: {
              petType: "garuda",
              petName: "Garuda Badai Surya",
              passiveSkill: "agility_1",
              imgName: "garuda.png",
              title: `${e("stamina", "⚡")} Garuda Badai Surya Menetas!`,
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

            await UserPet.update(
              { isActive: false },
              { where: { userId: user.id } },
            );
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
              `${e("ui_glow_star", "🌟")} **KEJAIBAN MITOLOGI!** Telur mitologi bergetar dahsyat dan menetaskan **${hatch.petName}**!`,
              `${hatch.desc}`,
              `> ${e("battle", "⚔️")} **Passive Skill Aktif:** \`${hatch.passiveSkill}\` (${hatch.skillDesc})`,
              `> ${e("cat_pet", "🐾")} Ketik \`/survival rpg pet\` untuk merawat, melihat evolusi, dan bermain bersamanya!`,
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
            return responder.editReply(done);
          }

          if (conf.effect === "max_romance") {
            lines.push(
              `${e("blowkiss", "💍")} Kamu resmi menikah dengan **${result.npcName}**! Naura ikut menangis bahagia, sungguh...`,
            );
          } else if (conf.effect === "luck_crown") {
            lines.push(
              `${e("ui_crown", "👑")} LUCK kamu naik dari **${result.before}** jadi **${result.after}** (+${result.gained}) selamanya!`,
            );
          } else if (conf.effect === "trial_vip_1d") {
            const expiryTs = result.expiry
              ? Math.floor(new Date(result.expiry).getTime() / 1000)
              : null;
            const expiryStr = expiryTs
              ? `<t:${expiryTs}:F> (<t:${expiryTs}:R>)`
              : "24 jam ke depan";
            lines.push(
              `${e("ai_sparkle", "✨")} **Voucher VIP 1 Hari** berhasil diaktifkan!`,
              `Status **Naura VIP Starter** kamu aktif hingga **${expiryStr}**.`,
              `Nikmati kuota obrolan AI tak terbatas, bonus XP obrolan, dan gaji survival bertambah!`,
            );
          } else {
            lines.push(
              `${e("ai_sparkle", "✨")} **${result.label}** sudah aktif buat kamu, permanen tanpa kedaluwarsa.`,
            );
          }

          const done = buildContainerV2({
            accentColorHex: ui.getColor("success") || "#22c55e",
            authorName: "Naura Survival Kit",
            title: `${e("cheers", "🌟")} Khasiatnya aktif!`,
            iconURL: user.displayAvatarURL(),
            expression: "reward",
            description: lines.join("\n"),
            buttonsRow: [survivalUI.buildSurvivalActionRow("vitals", user.id)],
            footerText: ui.getFooter("survival"),
          });
          return responder.editReply({ ...done, embeds: [] });
        }

        // Jalur consumable (mendukung pemakaian massal atomik 1..99)
        const perUnit = computePerUnitEffects(conf);
        const hpGain = perUnit.hp * qty;
        const hungerGain = perUnit.hunger * qty;
        const thirstGain = perUnit.thirst * qty;
        const staminaGain = perUnit.stamina * qty;
        const tierEnergyTotal = perUnit.tierEnergyBonus * qty;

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
          maxStamina = getMaxEnergy(getUserPremiumTier(freshProfile));
        } catch (_) {
          maxStamina = 100;
        }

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

        const result = await consumeItem(
          user.id,
          unit,
          async () => ({
            ok:
              !Object.keys(deltas).length ||
              (await cacheManager.incrementUserSurvival(user.id, deltas)),
          }),
          qty,
        );
        if (result.reason === "not_enough") return unavailable();
        if (!result.ok) throw new Error("Survival vitals update rejected");

        const xpGain = Math.min(qty, 25);
        await leveling.addPlayerXP(user.id, xpGain);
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

        const refreshed = await cacheManager.getUserSurvival(user.id);
        const displayHunger = refreshed.hunger ?? newHunger;
        const displayThirst = refreshed.thirst ?? newThirst;
        const displayStamina = refreshed.stamina ?? newStamina;
        const displayHP = refreshed.hp ?? newHP;

        const lines = [
          `Nyam nyam~ kamu menghabiskan **${qty}x ${conf.name}**. Enak, kan? Naura senang lihat kamu makan.`,
          "",
          `${e("stats", "📊")} **Kondisimu sekarang**`,
        ];

        if (hungerGain > 0) {
          const hunBar = survivalUI.buildVitalsBar({
            current: displayHunger,
            target: 100,
            length: 5,
          });
          lines.push(
            `> ${e("hunger", "🍖")} Lapar ${hunBar.emojiBar} \`${Math.floor(displayHunger)}%\` *(+${hungerGain})*`,
          );
        }
        if (thirstGain > 0) {
          const thiBar = survivalUI.buildVitalsBar({
            current: displayThirst,
            target: 100,
            length: 5,
          });
          lines.push(
            `> ${e("thirst", "💧")} Haus ${thiBar.emojiBar} \`${Math.floor(displayThirst)}%\` *(+${thirstGain})*`,
          );
        }
        if (staminaGain > 0) {
          const staBar = survivalUI.buildVitalsBar({
            current: displayStamina,
            target: maxStamina,
            length: 5,
          });
          const bonusTag =
            tierEnergyTotal > 0
              ? ` | Tier ${conf.tier || 1} bonus +${tierEnergyTotal} ${e("stamina", "⚡")}`
              : "";
          lines.push(
            `> ${e("stamina", "⚡")} Stamina ${staBar.emojiBar} \`${Math.floor(displayStamina)}/${maxStamina}\` *(+${staminaGain}${bonusTag})*`,
          );
        }
        if (hpGain > 0) {
          const hpBar = survivalUI.buildVitalsBar({
            current: displayHP,
            target: maxPlayerHP || 100,
            length: 5,
          });
          lines.push(
            `> ${e("health", "💖")} HP ${hpBar.emojiBar} \`${Math.floor(displayHP)}/${maxPlayerHP}\` *(+${hpGain} dipulihkan)*`,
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
          `${e("experience", "✨")} Naura kasih bonus **+${xpGain} XP**. Semangat terus, ya!`,
        );

        const success = buildContainerV2({
          accentColorHex: survivalUI.getColor("moss"),
          authorName: "Naura Survival Kit",
          title: `${e("eat", "😋")} Yummy, habis!`,
          iconURL: user.displayAvatarURL(),
          expression: "success",
          description: lines.join("\n"),
          buttonsRow: [survivalUI.buildSurvivalActionRow("vitals", user.id)],
          footerText: ui.getFooter("survival"),
        });

        return responder.editReply({ ...success, embeds: [] });
      }

      let activePayload = renderCatalogView();
      const response = await interaction.editReply({
        ...activePayload,
        embeds: [],
      });

      const collector = response.createMessageComponentCollector({
        filter: (i) => i.user.id === user.id,
        time: COLLECTOR_MS,
      });

      let chatCollector = null;
      const stopChatCollector = (reason = "stopped") => {
        if (chatCollector && !chatCollector.ended) {
          try {
            chatCollector.stop(reason);
          } catch (_) {
            // Abaikan bila collector sudah berakhir
          }
        }
        chatCollector = null;
      };

      if (
        interaction.channel &&
        typeof interaction.channel.createMessageCollector === "function"
      ) {
        chatCollector = interaction.channel.createMessageCollector({
          filter: (msg) =>
            msg.author &&
            msg.author.id === user.id &&
            !msg.author.bot &&
            /^\d{1,3}(?:[\sxX*]+\d{1,2})?$/.test(
              String(msg.content || "").trim(),
            ),
          time: COLLECTOR_MS,
        });

        chatCollector.on("collect", async (msg) => {
          if (viewMode !== "list") return;
          const { paged } = currentPoolState();
          const picked = resolveTypedSelection(msg.content, paged.items);
          msg.delete().catch(() => {});

          if (!picked.ok) {
            const warn = await interaction.channel
              .send({
                content: `<@${user.id}> Angka harus antara **1** sampai **${Math.max(1, paged.items.length)}** sesuai daftar di halaman ini (contoh: \`1\` atau \`1 3\`).`,
              })
              .catch(() => null);
            if (warn) {
              setTimeout(() => warn.delete().catch(() => {}), 4000);
            }
            return;
          }

          await refreshInventory();
          activePayload = renderConfirmView(picked.item, picked.quantity || 1);
          await interaction.editReply(activePayload).catch(() => {});
        });
      }

      collector.on("collect", async (i) => {
        try {
          if (i.customId === "consume_pick_modal") {
            const { paged } = currentPoolState();
            if (paged.items.length === 0) {
              return i.deferUpdate().catch(() => {});
            }
            const modal = buildPickNumberModal({
              customId: `consume_modal_${i.id}`,
              maxNumber: paged.items.length,
            });
            await i.showModal(modal);
            const submitted = await i
              .awaitModalSubmit({
                filter: (m) =>
                  m.customId === `consume_modal_${i.id}` &&
                  m.user.id === user.id,
                time: 45000,
              })
              .catch(() => null);
            if (!submitted) return;

            await submitted.deferUpdate().catch(() => {});
            const rawNumber = submitted.fields.getTextInputValue("item_number");
            const { paged: freshPaged } = currentPoolState();
            const picked = resolveTypedSelection(rawNumber, freshPaged.items);
            if (!picked.ok) {
              return submitted.followUp(
                ephemeral(
                  buildErrorContainerV2({
                    title: "Nomor Tidak Valid",
                    description: `Masukkan angka antara **1** sampai **${Math.max(1, freshPaged.items.length)}** sesuai daftar bekal di halaman aktif.`,
                    footerText: ui.getFooter("survival"),
                  }),
                ),
              );
            }
            await refreshInventory();
            activePayload = renderConfirmView(
              picked.item,
              picked.quantity || 1,
            );
            return submitted.editReply(activePayload).catch(() => {});
          }

          if (i.customId === "consume_qty_modal") {
            if (!pendingConfirm || !pendingConfirm.canBulk) {
              return i.deferUpdate().catch(() => {});
            }
            const maxCap = Math.min(99, pendingConfirm.ownedCount);
            const modal = buildQuantityModal({
              customId: `consume_qty_submit_${i.id}`,
              title: "Atur Jumlah Pakai",
              label: `Masukkan jumlah pakai (1 - ${maxCap})`,
              placeholder: `Contoh: ${Math.min(3, maxCap)}`,
              currentQty: pendingConfirm.quantity,
              maxQty: maxCap,
            });
            await i.showModal(modal);
            const submitted = await i
              .awaitModalSubmit({
                filter: (m) =>
                  m.customId === `consume_qty_submit_${i.id}` &&
                  m.user.id === user.id,
                time: 45000,
              })
              .catch(() => null);
            if (!submitted) return;

            await submitted.deferUpdate().catch(() => {});
            const rawQty = String(
              submitted.fields.getTextInputValue("item_qty") || "",
            ).trim();
            const parsedQty = /^\d+$/.test(rawQty)
              ? Number.parseInt(rawQty, 10)
              : NaN;
            if (
              !Number.isSafeInteger(parsedQty) ||
              parsedQty < 1 ||
              parsedQty > maxCap
            ) {
              return submitted.followUp(
                ephemeral(
                  buildErrorContainerV2({
                    title: "Jumlah Tidak Valid",
                    description: `Masukkan angka jumlah antara **1** sampai **${maxCap}** sesuai stok di ranselmu.`,
                    footerText: ui.getFooter("survival"),
                  }),
                ),
              );
            }
            await refreshInventory();
            activePayload = renderConfirmView(pendingConfirm.item, parsedQty);
            return submitted.editReply(activePayload).catch(() => {});
          }

          await i.deferUpdate();

          if (i.customId === "consume_close") {
            stopChatCollector("closed");
            collector.stop("closed");
            return i
              .editReply(disableContainerV2(activePayload))
              .catch(() => {});
          }

          if (i.customId === "consume_category") {
            activeCategory = i.values?.[0] || "all";
            activePage = 0;
            activePayload = renderCatalogView();
            return i.editReply(activePayload);
          }

          if (i.customId === "consume_page_prev") {
            activePage = Math.max(0, activePage - 1);
            activePayload = renderCatalogView();
            return i.editReply(activePayload);
          }

          if (i.customId === "consume_page_next") {
            activePage += 1;
            activePayload = renderCatalogView();
            return i.editReply(activePayload);
          }

          if (i.customId === "consume_confirm_back") {
            await refreshInventory();
            activePayload = renderCatalogView();
            return i.editReply(activePayload);
          }

          if (
            i.customId === "consume_qty_1" ||
            i.customId === "consume_qty_3" ||
            i.customId === "consume_qty_all"
          ) {
            if (!pendingConfirm || !pendingConfirm.canBulk) {
              activePayload = renderCatalogView();
              return i.editReply(activePayload);
            }
            const nextQty =
              i.customId === "consume_qty_all"
                ? Math.min(99, pendingConfirm.ownedCount)
                : Number.parseInt(i.customId.split("_").pop(), 10) || 1;
            await refreshInventory();
            activePayload = renderConfirmView(pendingConfirm.item, nextQty);
            return i.editReply(activePayload);
          }

          if (i.customId === "consume_confirm_use") {
            if (!pendingConfirm) {
              activePayload = renderCatalogView();
              return i.editReply(activePayload);
            }
            const chosen = pendingConfirm;
            pendingConfirm = null;
            stopChatCollector("completed");
            collector.stop("completed");
            await cacheManager.withLock(
              `survival:consume:${user.id}`,
              30000,
              () => executeConsume(i, chosen.item.id, chosen.quantity),
            );
          }
        } catch (err) {
          logger.error(
            `[SURVIVAL CONSUME] user=${user.id} interaction=${i.id}`,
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

      collector.on("end", async (_collected, reason) => {
        stopChatCollector(reason || "ended");
        if (
          reason === "navigated" ||
          reason === "closed" ||
          reason === "completed"
        ) {
          return;
        }
        if (activePayload) {
          await interaction
            .editReply(disableContainerV2(activePayload))
            .catch(() => {});
        }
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
