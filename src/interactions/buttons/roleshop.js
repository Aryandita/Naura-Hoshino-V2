"use strict";

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");
const cacheManager = require("../../managers/cacheManager");
const ui = require("../../config/ui");
const currencyHelper = require("../../survival/engines/currency");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const RoleLease = require("../../models/RoleLease");

function normalizeRoleShopCurrency(rawCurrency) {
  const key = String(rawCurrency || "")
    .trim()
    .toLowerCase();
  if (key === "sc" || key === "nsf" || key === "fragment") {
    return {
      key: "sc",
      currency: currencyHelper.byKind(currencyHelper.FRAGMENT),
      priceField: "nsf",
    };
  }
  if (key === "coin" || key === "pd") {
    return {
      key: "coin",
      currency: currencyHelper.byKind(currencyHelper.COIN),
      priceField: "coin",
    };
  }
  if (key === "coupon" || key === "vb") {
    return {
      key: "coupon",
      currency: currencyHelper.byKind(currencyHelper.COUPON),
      priceField: "coupon",
    };
  }
  return null;
}

module.exports = [
  {
    prefix: "roleshop_buy_",
    label: "roleshop-buy",
    async handler(interaction) {
      const args = interaction.customId.replace("roleshop_buy_", "").split("_");
      const roleId = args[0];
      const rawCurrency = args[1]; // "sc"/"nsf", "coin"/"pd", "coupon"/"vb"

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

      const eCart = ui.getEmoji("ui_cart") || "🛒";
      const eCross = ui.getEmoji("ui_cross") || "❌";

      if (!rawCurrency) {
        const scCur = currencyHelper.byKind(currencyHelper.FRAGMENT);
        const pdCur = currencyHelper.byKind(currencyHelper.COIN);
        const vbCur = currencyHelper.byKind(currencyHelper.COUPON);

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`roleshop_buy_${roleId}_sc`)
            .setLabel(`Bayar SC (${item.prices.nsf})`)
            .setEmoji(
              currencyHelper.emojiObjectOf(scCur) ||
                ui.parseEmoji(currencyHelper.emojiOf(scCur)),
            )
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`roleshop_buy_${roleId}_coin`)
            .setLabel(`Bayar PD (${item.prices.coin})`)
            .setEmoji(
              currencyHelper.emojiObjectOf(pdCur) ||
                ui.parseEmoji(currencyHelper.emojiOf(pdCur)),
            )
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId(`roleshop_buy_${roleId}_coupon`)
            .setLabel(`Bayar VB (${item.prices.coupon})`)
            .setEmoji(
              currencyHelper.emojiObjectOf(vbCur) ||
                ui.parseEmoji(currencyHelper.emojiOf(vbCur)),
            )
            .setStyle(ButtonStyle.Success),
        );

        const payload = buildContainerV2({
          accentColorHex: ui.getColor("primary") || "#FFB6C1",
          title: `${eCart} Pilih Metode Pembayaran`,
          description: `Kamu akan menyewa role **${roleObj.name}** selama **${item.days} Hari**.\nSilakan pilih metode pembayaran di bawah ini.`,
          buttonsRow: row,
          footerText: ui.getFooter("core"),
        });

        return interaction.reply({ ...payload, flags: MessageFlags.Ephemeral });
      }

      const curSpec = normalizeRoleShopCurrency(rawCurrency);
      if (!curSpec) {
        return interaction.reply({
          content: `${eCross} Metode pembayaran tidak dikenali.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const userId = interaction.user.id;
      const [survival, profile] = await Promise.all([
        cacheManager.getUserSurvival(userId),
        cacheManager.getUserProfile(userId),
      ]);

      const price = Math.max(0, Number(item.prices?.[curSpec.priceField] || 0));
      const balance = currencyHelper.balanceOf(curSpec.currency, {
        survival,
        profile,
      });
      const currencyName = `${curSpec.currency.name} (${curSpec.currency.short})`;

      if (balance < price) {
        return interaction.reply({
          content: `${eCross} Saldo **${currencyName}** kamu tidak cukup! (Butuh: ${price.toLocaleString("id-ID")}, Saldo: ${balance.toLocaleString("id-ID")})`,
          flags: MessageFlags.Ephemeral,
        });
      }

      try {
        await interaction.member.roles.add(roleObj);
      } catch (_err) {
        return interaction.reply({
          content: `${eCross} Gagal memberikan role. Pastikan bot memiliki izin Manage Roles dan posisi role bot berada di atas role **${roleObj.name}**!`,
          flags: MessageFlags.Ephemeral,
        });
      }

      let debitResult = { ok: false };
      if (price <= 0) {
        debitResult = { ok: true };
      } else if (curSpec.currency.owner === "profile") {
        debitResult = await cacheManager.debitUserProfile(
          userId,
          curSpec.currency.field,
          price,
        );
      } else {
        debitResult = await cacheManager.debitUserSurvival(
          userId,
          curSpec.currency.field,
          price,
        );
      }

      if (!debitResult || !debitResult.ok) {
        await interaction.member.roles.remove(roleObj).catch(() => {});
        return interaction.reply({
          content: `${eCross} Saldo **${currencyName}** kamu tidak mencukupi saat proses transaksi!`,
          flags: MessageFlags.Ephemeral,
        });
      }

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
        description: `Kamu telah berhasil menyewa role **${roleObj.name}** selama **${item.days} Hari** dengan membayar ${currencyHelper.format(curSpec.currency, price)}.\nRole akan dicabut otomatis pada <t:${Math.floor(expiresAt.getTime() / 1000)}:f>.`,
        footerText: ui.getFooter("core"),
      });

      return interaction.reply({
        ...successPayload,
        flags: MessageFlags.Ephemeral,
      });
    },
  },
];
module.exports.normalizeRoleShopCurrency = normalizeRoleShopCurrency;
