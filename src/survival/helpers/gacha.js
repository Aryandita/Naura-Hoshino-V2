"use strict";
const { logger } = require("../../managers/logger");

const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");
const cacheManager = require("../../managers/cacheManager");
const { getBannerPool } = require("../data/gachaBanners");
const { addItemsAtomic } = require("../engines/inventoryHelper");

// Helper function to pick item based on rate
function pullGachaItem(pool, banner, pityCounter) {
  const isPity = pityCounter >= banner.pityMax;

  // Decide Rarity
  let selectedRarity = "Biasa";
  if (isPity) {
    selectedRarity = banner.rates[banner.rates.length - 1].rarity; // Top rarity
  } else {
    const rand = Math.random() * 100;
    let cumulative = 0;
    for (const rate of banner.rates) {
      cumulative += rate.chance;
      if (rand <= cumulative) {
        selectedRarity = rate.rarity;
        break;
      }
    }
  }

  // Pick random item from that rarity pool
  const itemsInRarity = pool[selectedRarity] || [];
  if (itemsInRarity.length === 0) return null;
  const item = itemsInRarity[Math.floor(Math.random() * itemsInRarity.length)];
  return { item, isPity };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("gacha")
    .setDescription("Sistem Gacha Naura - Undi Nasibmu!")
    .addSubcommand((sub) =>
      sub
        .setName("roll")
        .setDescription("Lakukan gacha pada banner tertentu")
        .addStringOption((opt) =>
          opt
            .setName("banner")
            .setDescription("Pilih banner gacha")
            .setRequired(true)
            .addChoices(
              {
                name: "Silver Supply Drop (Pratama Dollar)",
                value: "standard",
              },
              { name: "Gold Mystic Crate (Sukamaju Koin)", value: "gold" },
              {
                name: "Diamond Mythic Crate (Voucher Beasiswa)",
                value: "premium",
              },
            ),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("equip")
        .setDescription("Pasang banner visual ke profil atau musik")
        .addStringOption((opt) =>
          opt
            .setName("item_id")
            .setDescription("ID Banner yang kamu miliki")
            .setRequired(true),
        ),
    ),

  async execute(interaction, client) {
    const subcommand = interaction.options.getSubcommand();
    const userId = interaction.user.id;

    if (subcommand === "roll") {
      const bannerId = interaction.options.getString("banner");
      const bannerData = await getBannerPool(bannerId);

      if (!bannerData) {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Banner Tidak Ditemukan",
            description: "Banner gacha tidak valid.",
          }),
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!interaction.deferred && !interaction.replied) {
        await interaction.deferReply();
      }

      const cost = bannerData.banner.cost;
      const currencyType = bannerData.banner.currency;
      const pityKey = `pity_${bannerId}`;
      const currName =
        currencyType === "coin"
          ? "Pratama Dollar"
          : currencyType === "sukamajuCoins"
            ? "SC"
            : "Voucher Beasiswa";
      const topRarity =
        bannerData.banner.rates[bannerData.banner.rates.length - 1].rarity;

      const insufficientPayload = () =>
        buildErrorContainerV2({
          title: "Saldo Tidak Cukup",
          description: `Kamu membutuhkan ${cost} ${currName} untuk roll banner ini.`,
        });
      const genericPayload = (description) =>
        buildErrorContainerV2({
          title: "Gagal Roll",
          description,
        });

      const refundDebit = async () => {
        try {
          let refundRes = false;
          if (currencyType === "coin") {
            refundRes = await cacheManager.incrementUserProfile(
              userId,
              "pratamaDollars",
              cost,
            );
          } else if (currencyType === "sukamajuCoins") {
            refundRes = await cacheManager.incrementUserSurvival(
              userId,
              "sukamajuCoins",
              cost,
            );
          } else if (currencyType === "coupon") {
            refundRes = await cacheManager.incrementUserSurvival(
              userId,
              "scholarshipVouchers",
              cost,
            );
          }
          return refundRes === true || refundRes?.ok === true;
        } catch (refundError) {
          logger.error(
            "[gacha:execute] Refund gagal: " +
              (refundError?.message || refundError),
          );
          return false;
        }
      };

      let outcome;
      try {
        outcome = await cacheManager.withLock(
          `gacha:${userId}`,
          10_000,
          async () => {
            if (!["coin", "sukamajuCoins", "coupon"].includes(currencyType)) {
              return { payload: genericPayload("Banner gacha tidak valid.") };
            }

            const survival = await cacheManager.getUserSurvival(userId);
            if (!survival) {
              return {
                payload: buildErrorContainerV2({
                  title: "Profil Tidak Ditemukan",
                  description: "Kamu belum memulai perjalanan survival.",
                }),
              };
            }

            let rpgState;
            try {
              rpgState =
                typeof survival.rpg_state === "string"
                  ? JSON.parse(survival.rpg_state)
                  : survival.rpg_state || {};
            } catch {
              return {
                payload: genericPayload(
                  "Data pity gacha rusak dan tidak bisa diproses.",
                ),
              };
            }
            if (
              !rpgState ||
              typeof rpgState !== "object" ||
              Array.isArray(rpgState)
            ) {
              return {
                payload: genericPayload(
                  "Data pity gacha rusak dan tidak bisa diproses.",
                ),
              };
            }

            let balance = 0;
            if (currencyType === "coin") {
              const profile = await cacheManager.getUserProfile(userId);
              balance = profile ? Number(profile.pratamaDollars) || 0 : 0;
            } else if (currencyType === "sukamajuCoins") {
              balance = Number(survival.sukamajuCoins) || 0;
            } else {
              balance = Number(survival.scholarshipVouchers) || 0;
            }
            if (balance < cost) {
              return { payload: insufficientPayload() };
            }

            const previousPity = Number(rpgState[pityKey]) || 0;
            const pityCounter = previousPity + 1;
            const pullResult = pullGachaItem(
              bannerData.pool,
              bannerData.banner,
              pityCounter,
            );
            if (!pullResult || !pullResult.item) {
              return {
                payload: genericPayload(
                  "Terjadi kesalahan internal saat menarik item.",
                ),
              };
            }
            const isTopRarity = pullResult.item.rarity === topRarity;

            let debitResult;
            if (currencyType === "coin") {
              debitResult = await cacheManager.debitUserProfile(
                userId,
                "pratamaDollars",
                cost,
              );
            } else if (currencyType === "sukamajuCoins") {
              debitResult = await cacheManager.debitUserSurvival(
                userId,
                "sukamajuCoins",
                cost,
              );
            } else {
              debitResult = await cacheManager.debitUserSurvival(
                userId,
                "scholarshipVouchers",
                cost,
              );
            }
            const debitOk = debitResult === true || debitResult?.ok === true;
            if (!debitOk) {
              if (debitResult?.reason === "insufficient") {
                return { payload: insufficientPayload() };
              }
              return {
                payload: genericPayload(
                  "Saldo tidak bisa dipotong saat ini. Silakan coba lagi.",
                ),
              };
            }

            let computedPity = null;
            let draftCorrupt = false;
            let pityResult = null;
            try {
              pityResult = await cacheManager.mutateUserSurvivalJson(
                userId,
                "rpg_state",
                (draft) => {
                  let state = draft;
                  if (typeof draft === "string") {
                    try {
                      state = JSON.parse(draft);
                    } catch {
                      draftCorrupt = true;
                      return null;
                    }
                  }
                  if (state == null) state = {};
                  if (
                    !state ||
                    typeof state !== "object" ||
                    Array.isArray(state)
                  ) {
                    draftCorrupt = true;
                    return null;
                  }
                  const nextDraft = { ...state };
                  const draftPity = Number(nextDraft[pityKey]) || 0;
                  computedPity = isTopRarity ? 0 : draftPity + 1;
                  nextDraft[pityKey] = computedPity;
                  return nextDraft;
                },
              );
            } catch {
              pityResult = null;
            }
            const pityOk = pityResult === true || pityResult?.ok === true;
            if (draftCorrupt || !pityOk) {
              const refunded = await refundDebit();
              return {
                payload: genericPayload(
                  refunded
                    ? "Pity gacha tidak bisa disimpan. Saldo dikembalikan, silakan coba lagi."
                    : "Pity gacha tidak bisa disimpan dan refund saldo gagal. Silakan hubungi pengelola.",
                ),
              };
            }

            let grantResult = null;
            try {
              grantResult = await addItemsAtomic(userId, [
                { id: pullResult.item.id, amount: 1 },
              ]);
            } catch {
              grantResult = null;
            }
            const grantOk = grantResult === true || grantResult?.ok === true;
            if (!grantOk) {
              const refunded = await refundDebit();
              try {
                await cacheManager.mutateUserSurvivalJson(
                  userId,
                  "rpg_state",
                  (draft) => {
                    let parsedDraft = draft;
                    if (typeof draft === "string") {
                      try {
                        parsedDraft = JSON.parse(draft);
                      } catch {
                        return null;
                      }
                    }
                    const state =
                      parsedDraft &&
                      typeof parsedDraft === "object" &&
                      !Array.isArray(parsedDraft)
                        ? { ...parsedDraft }
                        : {};
                    state[pityKey] = previousPity;
                    return state;
                  },
                );
              } catch (rollbackError) {
                logger.error(
                  "[gacha:execute] Rollback pity gagal: " +
                    (rollbackError?.message || rollbackError),
                );
              }
              return {
                payload: genericPayload(
                  refunded
                    ? "Item gacha tidak bisa ditambahkan. Saldo dikembalikan, silakan coba lagi."
                    : "Item gacha tidak bisa ditambahkan dan refund saldo gagal. Silakan hubungi pengelola.",
                ),
              };
            }

            return {
              pullResult,
              pityCounter: computedPity ?? (isTopRarity ? 0 : pityCounter),
            };
          },
        );
      } catch (lockError) {
        if (lockError?.code === "RESOURCE_LOCKED") {
          return interaction.editReply(
            buildErrorContainerV2({
              title: "Gacha Sedang Diproses",
              description:
                "Roll gacha sebelumnya masih diproses. Tunggu beberapa detik lalu coba lagi.",
            }),
          );
        }
        logger.error(
          "[gacha:execute] Roll gagal: " + (lockError?.message || lockError),
        );
        return interaction.editReply(
          genericPayload("Terjadi kesalahan internal saat menarik item."),
        );
      }

      if (outcome?.payload) {
        return interaction.editReply(outcome.payload);
      }

      if (!outcome?.pullResult?.item) {
        return interaction.editReply(
          genericPayload("Terjadi kesalahan internal saat menarik item."),
        );
      }

      const pullResult = outcome.pullResult;
      const pityCounter = outcome.pityCounter;

      const colorMap = {
        Biasa: "#B2BABB",
        Langka: "#3498DB",
        Epic: "#9B59B6",
        Legendary: "#F1C40F",
        Mythic: "#E74C3C",
      };

      const { AttachmentBuilder } = require("discord.js");
      const lunaFile = "luna_gacha.png";
      const lunaPath = ui.getCharacterImagePath(lunaFile);

      const payload = buildContainerV2({
        accentColorHex: colorMap[pullResult.item.rarity] || "#FFFFFF",
        authorName: "Luna - Penjaga Gacha",
        iconURL: lunaPath ? `attachment://${lunaFile}` : undefined,
        title: `${ui.getEmoji("gacha_store") || "🎰"} Hasil Gacha: ${bannerData.banner.name}`,
        description: `Selamat! Kamu mendapatkan **${pullResult.item.name}** [${pullResult.item.rarity}]\n\n${pullResult.item.description}`,
        footerText: pullResult.isPity
          ? "Guaranteed Pity!"
          : `Pity Counter: ${pityCounter}/${bannerData.banner.pityMax}`,
      });

      if (!lunaPath) return interaction.editReply(payload);
      return interaction.editReply({
        ...payload,
        files: [
          ...(payload.files || []),
          new AttachmentBuilder(lunaPath, { name: lunaFile }),
        ],
      });
    } else if (subcommand === "equip") {
      const itemId = interaction.options.getString("item_id");
      const itemsArray = require("../data/items");
      const targetItem = itemsArray.find((i) => i.id === itemId);

      if (!targetItem || targetItem.category !== "banner") {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Item Tidak Valid",
            description: "ID yang dimasukkan bukan banner.",
          }),
          flags: MessageFlags.Ephemeral,
        });
      }

      // Check if user has it
      const profile = await cacheManager.getUserProfile(userId);
      let inventory = {};
      try {
        inventory =
          typeof profile.inventory === "string"
            ? JSON.parse(profile.inventory)
            : profile.inventory || {};
      } catch (e) {
        logger.debug(
          "[gacha:execute] Parsing data gagal, menggunakan fallback: " +
            (e?.message || e),
        );
      }

      if (!inventory[itemId] || inventory[itemId] <= 0) {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Item Tidak Dimiliki",
            description: "Kamu tidak memiliki banner ini di inventory.",
          }),
          flags: MessageFlags.Ephemeral,
        });
      }

      // Save to Profile
      await cacheManager.mutateUserProfileJson(
        userId,
        "activeBanners",
        (draft) => {
          const nextDraft = draft && typeof draft === "object" ? draft : {};
          nextDraft.equippedBanner = targetItem.attributes?.banner_url || null;
          return nextDraft;
        },
      );

      return interaction.reply({
        ...buildContainerV2({
          title: "Banner Terpasang!",
          description: `Kamu berhasil memasang **${targetItem.name}** sebagai banner profil & musik utamamu.`,
        }),
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
