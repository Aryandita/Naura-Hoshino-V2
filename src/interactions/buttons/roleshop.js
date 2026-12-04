"use strict";

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");
const cacheManager = require("../../managers/cacheManager");
const ui = require("../../config/ui");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const RoleLease = require("../../models/RoleLease");

module.exports = [
  {
    prefix: "roleshop_buy_",
    label: "roleshop-buy",
    async handler(interaction) {
      const args = interaction.customId.replace("roleshop_buy_", "").split("_");
      const roleId = args[0];
      const currency = args[1]; // "SC", "coin", "coupon"

      const guildData = await cacheManager.getGuildSettings(
        interaction.guild.id,
      );
      const shop = guildData?.settings?.roleShop || [];
      const item = shop.find((r) => r.roleId === roleId);

      if (!item) {
        return interaction.reply({
          content: "Item ini sudah tidak dijual.",
          flags: MessageFlags.Ephemeral,
        });
      }

      const roleObj = interaction.guild.roles.cache.get(roleId);
      if (!roleObj) {
        return interaction.reply({
          content: "Role tidak ditemukan di server.",
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!currency) {
        // Tampilkan 3 opsi pembayaran
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`roleshop_buy_${roleId}_nsf`)
            .setLabel(`Bayar pakai NSF (${item.prices.nsf})`)
            .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_gem")))
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`roleshop_buy_${roleId}_coin`)
            .setLabel(`Bayar pakai Coin (${item.prices.coin})`)
            .setEmoji(ui.parseEmoji(ui.getEmoji("eco_cash")))
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId(`roleshop_buy_${roleId}_coupon`)
            .setLabel(`Bayar pakai Coupon (${item.prices.coupon})`)
            .setEmoji(ui.parseEmoji(ui.getEmoji("mod_ticket")))
            .setStyle(ButtonStyle.Success),
        );

        const payload = buildContainerV2({
          accentColorHex: ui.getColor("primary") || "#FFB6C1",
          title: "🛍️ Pilih Metode Pembayaran",
          description: `Kamu akan menyewa role **${roleObj.name}** selama **${item.days} Hari**.\nSilakan pilih metode pembayaran di bawah ini.`,
          buttonsRow: row,
          footerText: ui.getFooter("core"),
        });

        return interaction.reply({ ...payload, flags: MessageFlags.Ephemeral });
      }

      // Proses Pembayaran
      const userId = interaction.user.id;
      const survival = await cacheManager.getUserSurvival(userId);
      const profile = await cacheManager.getUserProfile(userId);

      let price = 0;
      let balance = 0;
      let currencyName = "";

      if (currency === "SC") {
        price = item.prices.nsf;
        balance = survival.sukamajuCoins || 0;
        currencyName = "SC";
      } else if (currency === "coin") {
        price = item.prices.coin;
        balance = profile.pratamaDollars || 0;
        currencyName = "Pratama Dollar";
      } else if (currency === "coupon") {
        price = item.prices.coupon;
        balance = survival.scholarshipVouchers || 0;
        currencyName = "Voucher Beasiswa";
      }

      if (balance < price) {
        return interaction.reply({
          content: `${ui.getEmoji("cross") || `${ui.getEmoji("cross") || "❌"}`} Saldo **${currencyName}** kamu tidak cukup! (Butuh: ${price})`,
          flags: MessageFlags.Ephemeral,
        });
      }

      // Verifikasi pemberian role terlebih dahulu
      try {
        await interaction.member.roles.add(roleObj);
      } catch (err) {
        return interaction.reply({
          content: `${ui.getEmoji("cross") || `${ui.getEmoji("cross") || "❌"}`} Gagal memberikan role. Pastikan bot memiliki izin Manage Roles dan posisi role bot berada di atas role **${roleObj.name}**!`,
          flags: MessageFlags.Ephemeral,
        });
      }

      // Lakukan pemotongan saldo secara atomik
      let debitResult = { ok: false };
      if (currency === "SC") {
        debitResult = await cacheManager.debitUserSurvival(
          userId,
          "sukamajuCoins",
          price,
        );
      } else if (currency === "coin") {
        debitResult = await cacheManager.debitUserProfile(
          userId,
          "pratamaDollars",
          price,
        );
      } else if (currency === "coupon") {
        debitResult = await cacheManager.debitUserSurvival(
          userId,
          "scholarshipVouchers",
          price,
        );
      }

      if (!debitResult || !debitResult.ok) {
        // Rollback pemberian role jika pemotongan saldo gagal
        await interaction.member.roles.remove(roleObj).catch(() => {});
        return interaction.reply({
          content: `${ui.getEmoji("cross") || `${ui.getEmoji("cross") || "❌"}`} Saldo **${currencyName}** kamu tidak mencukupi saat proses transaksi!`,
          flags: MessageFlags.Ephemeral,
        });
      }

      // Catat sewa
      const expiresAt = new Date(Date.now() + item.days * 24 * 60 * 60 * 1000);
      await RoleLease.upsert({
        userId,
        guildId: interaction.guild.id,
        roleId,
        expiresAt,
      });

      const successPayload = buildContainerV2({
        accentColorHex: ui.getColor("success") || "#22C55E",
        title: `${ui.getEmoji("ui_party")} Pembelian Berhasil!`,
        description: `Kamu telah berhasil menyewa role **${roleObj.name}** selama **${item.days} Hari**.\nRole akan dicabut otomatis pada <t:${Math.floor(expiresAt.getTime() / 1000)}:f>.`,
        footerText: ui.getFooter("core"),
      });

      return interaction.reply({
        ...successPayload,
        flags: MessageFlags.Ephemeral,
      });
    },
  },
];
