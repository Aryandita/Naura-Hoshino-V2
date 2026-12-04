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

      const survival = await cacheManager.getUserSurvival(userId);
      if (!survival) {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Profil Tidak Ditemukan",
            description: "Kamu belum memulai perjalanan survival.",
          }),
          flags: MessageFlags.Ephemeral,
        });
      }

      // Check balance
      const cost = bannerData.banner.cost;
      const currencyType = bannerData.banner.currency;
      let balance = 0;
      let profile = null;

      if (currencyType === "coin") {
        profile = await cacheManager.getUserProfile(userId);
        balance = profile ? profile.pratamaDollars : 0;
      } else if (currencyType === "sukamajuCoins") {
        balance = survival.sukamajuCoins;
      } else if (currencyType === "coupon") {
        balance = survival.scholarshipVouchers;
      }

      if (balance < cost) {
        const currName =
          currencyType === "coin"
            ? "Pratama Dollar"
            : currencyType === "sukamajuCoins"
              ? "SC"
              : "Voucher Beasiswa";
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Saldo Tidak Cukup",
            description: `Kamu membutuhkan ${cost} ${currName} untuk roll banner ini.`,
          }),
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply();

      // Deduct balance
      if (currencyType === "coin") {
        await cacheManager.debitUserProfile(userId, "pratamaDollars", cost);
      } else if (currencyType === "sukamajuCoins") {
        await cacheManager.debitUserSurvival(userId, "sukamajuCoins", cost);
      } else if (currencyType === "coupon") {
        await cacheManager.debitUserSurvival(
          userId,
          "scholarshipVouchers",
          cost,
        );
      }

      // Fetch and Update Pity
      const rpgState =
        typeof survival.rpg_state === "string"
          ? JSON.parse(survival.rpg_state)
          : survival.rpg_state || {};
      const pityKey = `pity_${bannerId}`;
      let pityCounter = rpgState[pityKey] || 0;
      pityCounter += 1;

      // Roll
      const pullResult = pullGachaItem(
        bannerData.pool,
        bannerData.banner,
        pityCounter,
      );

      if (!pullResult || !pullResult.item) {
        return interaction.editReply(
          buildErrorContainerV2({
            title: "Gagal Roll",
            description: "Terjadi kesalahan internal saat menarik item.",
          }),
        );
      }

      // Reset Pity if we got the highest rarity
      const isTopRarity =
        pullResult.item.rarity ===
        bannerData.banner.rates[bannerData.banner.rates.length - 1].rarity;
      if (isTopRarity) {
        pityCounter = 0;
      }

      // Save Pity
      await cacheManager.mutateUserSurvivalJson(
        userId,
        "rpg_state",
        (draft) => {
          const nextDraft = draft && typeof draft === "object" ? draft : {};
          nextDraft[pityKey] = pityCounter;
          return nextDraft;
        },
      );

      // Add item to inventory
      await addItemsAtomic(userId, [{ id: pullResult.item.id, amount: 1 }]);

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
