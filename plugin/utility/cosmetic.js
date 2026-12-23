"use strict";

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  MessageFlags,
} = require("discord.js");
const CanvasAsset = require("../../src/models/CanvasAsset");
const UserCosmetic = require("../../src/models/UserCosmetic");
const cacheManager = require("../../src/managers/cacheManager");
const { buildContainerV2 } = require("../../src/utils/NauraContainerBuilder");
const ui = require("../../src/config/ui");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("cosmetic")
    .setDescription(
      "🎨 Manajemen kosmetik profil canvas kamu (Background & Border)",
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("shop")
        .setDescription("🛒 Beli aset kosmetik baru untuk menghias profilmu"),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("equip")
        .setDescription("👗 Pakai aset kosmetik yang sudah kamu miliki"),
    ),

  async execute(interaction) {
    const subCmd = interaction.options.getSubcommand();
    const userId = interaction.user.id;

    if (subCmd === "shop") {
      await handleShop(interaction, userId);
    } else if (subCmd === "equip") {
      await handleEquip(interaction, userId);
    }
  },
};

async function handleShop(interaction, userId) {
  await interaction.deferReply();

  let assets;
  try {
    assets = await CanvasAsset.findAll();
  } catch (err) {
    return interaction.editReply(
      `${ui.getEmoji("ui_cross")} Terjadi kesalahan saat memuat data toko.`,
    );
  }

  if (!assets || assets.length === 0) {
    return interaction.editReply(
      `${ui.getEmoji("ui_cart")} Toko kosmetik saat ini sedang kosong. Harap tunggu update selanjutnya!`,
    );
  }

  const userProfile = (await cacheManager.getUserProfile(userId)) || {};

  const ownedCosmetics = await UserCosmetic.findAll({ where: { userId } });
  const ownedAssetIds = ownedCosmetics.map((uc) => uc.assetId);

  const options = assets.map((asset) => {
    const isOwned = ownedAssetIds.includes(asset.id);
    const label = `[${asset.type.toUpperCase()}] ${asset.name}`;
    let description = `Harga: ${asset.price} PD ${asset.isPremiumOnly ? `| ${ui.getEmoji("ui_crown")} VIP Only` : ""}`;

    if (isOwned) {
      description = `${ui.getEmoji("ui_check")} Sudah Dimiliki`;
    }

    return {
      label: label,
      description: description,
      value: asset.id.toString(),
      emoji: ui.parseEmoji(
        asset.type === "background"
          ? ui.getEmoji("ui_gallery") || "🖼️"
          : ui.getEmoji("ui_palette") || "🎨",
      ),
    };
  });

  const row = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("cosmetic_shop_select")
      .setPlaceholder("Pilih kosmetik untuk dibeli...")
      .addOptions(options.slice(0, 25)),
  );

  const shopPayload = buildContainerV2({
    accentColorHex: "#00d9ff",
    title: `${ui.getEmoji("ui_cart")} Toko Kosmetik Naura`,
    description: `Uang kamu: **${userProfile.economy_wallet} Pratama Dollar (PD)**\n\nGunakan menu di bawah ini untuk memilih aset yang ingin dibeli. Aset yang sudah dibeli akan otomatis masuk ke inventori kamu.`,
    buttonsRow: [row],
    footerText: "Naura Cosmetic System",
  });

  const msg = await interaction.editReply(shopPayload);

  const filter = (i) =>
    i.customId === "cosmetic_shop_select" && i.user.id === userId;
  const collector = msg.createMessageComponentCollector({
    filter,
    time: 60000,
  });

  collector.on("collect", async (i) => {
    const selectedAssetId = parseInt(i.values[0]);
    const asset = assets.find((a) => a.id === selectedAssetId);

    if (ownedAssetIds.includes(selectedAssetId)) {
      return i.reply({
        content: `${ui.getEmoji("ui_cross")} Kamu sudah memiliki kosmetik ini.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (asset.isPremiumOnly && !userProfile.isPremium) {
      return i.reply({
        content: `${ui.getEmoji("ui_cross")} Kosmetik ini eksklusif untuk member VIP.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (userProfile.economy_wallet < asset.price) {
      return i.reply({
        content: `${ui.getEmoji("ui_cross")} Uangmu tidak cukup. Kosmetik ini harganya **${asset.price} PD**, tapi kamu hanya punya **${userProfile.economy_wallet} PD**.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const debitSuccess = await cacheManager.debitUserProfile(
      userId,
      "economy_wallet",
      asset.price,
    );
    if (!debitSuccess?.ok) {
      return i.reply({
        content: `${ui.getEmoji("ui_cross")} Transaksi gagal, uangmu tidak cukup.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    await UserCosmetic.create({
      userId: userId,
      assetId: asset.id,
      isActive: false,
    });

    ownedAssetIds.push(asset.id);

    await i.reply({
      content: `${ui.getEmoji("ui_check")} Berhasil membeli **${asset.name}** seharga **${asset.price} PD**. Gunakan \`/cosmetic equip\` untuk menggunakannya.`,
      flags: MessageFlags.Ephemeral,
    });
  });
}

async function handleEquip(interaction, userId) {
  await interaction.deferReply();

  const ownedCosmetics = await UserCosmetic.findAll({
    where: { userId },
    include: [{ model: CanvasAsset, as: "asset" }],
  });

  if (!ownedCosmetics || ownedCosmetics.length === 0) {
    return interaction.editReply(
      "👗 Kamu belum memiliki kosmetik apapun. Kunjungi `/cosmetic shop` terlebih dahulu.",
    );
  }

  const options = ownedCosmetics
    .filter((uc) => uc.asset)
    .map((uc) => {
      return {
        label: `[${uc.asset.type.toUpperCase()}] ${uc.asset.name}`,
        description: uc.isActive
          ? `${ui.getEmoji("ui_check")} Sedang dipakai`
          : "Klik untuk memakai",
        value: uc.id.toString(),
        emoji: ui.parseEmoji(
          uc.isActive ? ui.getEmoji("ui_glow_star") || "🌟" : "⬜",
        ),
      };
    });

  const row = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("cosmetic_equip_select")
      .setPlaceholder("Pilih kosmetik untuk dipakai...")
      .addOptions(options.slice(0, 25)),
  );

  const btnRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("cosmetic_unequip_all")
      .setLabel("Copot Semua Kosmetik")
      .setStyle(ButtonStyle.Danger),
  );

  const equipPayload = buildContainerV2({
    accentColorHex: "#00d9ff",
    title: "👗 Inventori Kosmetik",
    description:
      "Pilih kosmetik yang ingin kamu gunakan. Jika kamu memilih tipe yang sama dengan yang sedang aktif, kosmetik lama akan digantikan.",
    buttonsRow: [row, btnRow],
    footerText: "Naura Cosmetic System",
  });

  const msg = await interaction.editReply(equipPayload);

  const filter = (i) =>
    ["cosmetic_equip_select", "cosmetic_unequip_all"].includes(i.customId) &&
    i.user.id === userId;
  const collector = msg.createMessageComponentCollector({
    filter,
    time: 60000,
  });

  collector.on("collect", async (i) => {
    if (i.customId === "cosmetic_unequip_all") {
      await UserCosmetic.update({ isActive: false }, { where: { userId } });
      return i.reply({
        content: `${ui.getEmoji("ui_check")} Semua kosmetik telah dilepas. Profilmu kembali ke desain default.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (i.customId === "cosmetic_equip_select") {
      const selectedUcId = parseInt(i.values[0]);
      const selectedCosmetic = ownedCosmetics.find(
        (uc) => uc.id === selectedUcId,
      );

      if (!selectedCosmetic || !selectedCosmetic.asset) {
        return i.reply({
          content: `${ui.getEmoji("ui_cross")} Terjadi kesalahan, aset tidak ditemukan.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const targetType = selectedCosmetic.asset.type;
      const sameTypeCosmetics = ownedCosmetics.filter(
        (uc) =>
          uc.asset && uc.asset.type === targetType && uc.id !== selectedUcId,
      );

      for (const stc of sameTypeCosmetics) {
        if (stc.isActive) {
          stc.isActive = false;
          await stc.save({ fields: ["isActive"] });
        }
      }

      selectedCosmetic.isActive = true;
      await selectedCosmetic.save({ fields: ["isActive"] });

      await i.reply({
        content: `${ui.getEmoji("ui_check")} Kosmetik **${selectedCosmetic.asset.name}** berhasil dipakai! Cek profilmu dengan \`/profile\`.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  });

  collector.on("end", () => {
    row.components.forEach((c) => c.setDisabled(true));
    btnRow.components.forEach((c) => c.setDisabled(true));
    interaction
      .editReply(
        buildContainerV2({
          accentColorHex: "#00d9ff",
          title: "👗 Inventori Kosmetik (Selesai)",
          description:
            "Sesi pemilihan kosmetik telah berakhir. Gunakan `/cosmetic equip` kembali untuk mengubah pakaian.",
          buttonsRow: [row, btnRow],
          footerText: "Naura Cosmetic System",
        }),
      )
      .catch(() => {});
  });
}
