/**
 * @module roleShop
 * @description Toko role berbayar dengan sistem sewa (SC, PD, VB) dan katalog berhalaman.
 * @author Naura Hoshino V2 Development Team
 * @version 2.11.0
 * @since 1.0.0
 */

"use strict";

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");
const cacheManager = require("../../src/managers/cacheManager");
const guildSettingsService = require("../../src/managers/guildSettingsService");
const ui = require("../../src/config/ui");
const currencyHelper = require("../../src/survival/engines/currency");
const {
  buildContainerV2,
  buildErrorContainerV2,
  disableContainerV2,
} = require("../../src/utils/NauraContainerBuilder");
const {
  paginateCatalog,
  resolveTypedSelection,
  buildCatalogPaginationRow,
  buildPickNumberModal,
} = require("../../src/survival/helpers/shopCatalogView");

const COLLECTOR_MS = 120000;
const ITEMS_PER_PAGE = 6;

function n(val) {
  return (Number(val) || 0).toLocaleString("id-ID");
}

function safeButtonEmoji(name, fallback) {
  return ui.parseEmoji(ui.getEmoji(name) || fallback) || { name: fallback };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("roleshop")
    .setDescription("🛍️ Kelola atau beli Role Berbayar di server.")
    .addSubcommand((sub) =>
      sub
        .setName("setup")
        .setDescription("Admin: Daftarkan role untuk disewa.")
        .addRoleOption((opt) =>
          opt
            .setName("role")
            .setDescription("Role yang disewakan")
            .setRequired(true),
        )
        .addIntegerOption((opt) =>
          opt
            .setName("durasi_hari")
            .setDescription("Durasi sewa (hari)")
            .setRequired(true),
        )
        .addIntegerOption((opt) =>
          opt
            .setName("harga_nsf")
            .setDescription("Harga dalam Sukamaju Koin (SC)")
            .setRequired(true),
        )
        .addIntegerOption((opt) =>
          opt
            .setName("harga_coin")
            .setDescription("Harga dalam Pratama Dollar (PD)")
            .setRequired(true),
        )
        .addIntegerOption((opt) =>
          opt
            .setName("harga_coupon")
            .setDescription("Harga dalam Voucher Beasiswa (VB)")
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("buy").setDescription("User: Beli/Sewa role yang tersedia."),
    ),

  async execute(interaction) {
    const subCmd = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (subCmd === "setup") {
      if (!interaction.member.permissions.has("ManageRoles")) {
        return interaction.reply({
          content: "Kamu butuh izin Manage Roles!",
          flags: MessageFlags.Ephemeral,
        });
      }

      const role = interaction.options.getRole("role");
      const days = interaction.options.getInteger("durasi_hari");
      const hNsf = interaction.options.getInteger("harga_nsf");
      const hCoin = interaction.options.getInteger("harga_coin");
      const hCoupon = interaction.options.getInteger("harga_coupon");

      const guildData = await cacheManager.getGuildSettings(guildId);
      const settings = guildData.settings || {};
      if (!settings.roleShop) settings.roleShop = [];

      settings.roleShop = settings.roleShop.filter((r) => r.roleId !== role.id);

      settings.roleShop.push({
        roleId: role.id,
        days,
        prices: { nsf: hNsf, coin: hCoin, coupon: hCoupon },
      });

      await guildSettingsService.updateGuildSetting(
        guildId,
        "roleShop",
        settings.roleShop,
      );
      return interaction.reply({
        content: `${ui.getEmoji("ui_check")} Role ${role.name} berhasil ditambahkan ke Role Shop!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (subCmd === "buy") {
      const guildData = await cacheManager.getGuildSettings(guildId);
      const shop = guildData?.settings?.roleShop || [];

      if (shop.length === 0) {
        return interaction.reply({
          content: "Belum ada role yang disewakan di server ini.",
          flags: MessageFlags.Ephemeral,
        });
      }

      const userId = interaction.user.id;
      const scCur = currencyHelper.byKind(currencyHelper.FRAGMENT);
      const pdCur = currencyHelper.byKind(currencyHelper.COIN);
      const vbCur = currencyHelper.byKind(currencyHelper.COUPON);
      const eShop = ui.getEmoji("ui_cart") || "🛒";
      const eInfo = ui.getEmoji("info") || "ℹ️";

      let activePage = 0;
      let viewMode = "list"; // "list" | "confirm"

      async function balancesNow() {
        const [survival, profile] = await Promise.all([
          cacheManager.getUserSurvival(userId),
          cacheManager.getUserProfile(userId),
        ]);
        const holders = { survival, profile };
        return {
          sc: currencyHelper.balanceOf(scCur, holders),
          pd: currencyHelper.balanceOf(pdCur, holders),
          vb: currencyHelper.balanceOf(vbCur, holders),
        };
      }

      async function renderList() {
        viewMode = "list";
        const bal = await balancesNow();
        const paged = paginateCatalog(shop, activePage, ITEMS_PER_PAGE);
        activePage = paged.page;

        const lines = paged.items.map((item, idx) => {
          const roleObj = interaction.guild.roles.cache.get(item.roleId);
          const roleName = roleObj ? roleObj.name : "Role Terhapus";
          return [
            `**\`[${idx + 1}]\`** **${roleName}** - Durasi **${item.days} Hari**`,
            `> ${currencyHelper.emojiOf(scCur)} \`${n(item.prices.nsf)} SC\` • ${currencyHelper.emojiOf(pdCur)} \`${n(item.prices.coin)} PD\` • ${currencyHelper.emojiOf(vbCur)} \`${n(item.prices.coupon)} VB\``,
          ].join("\n");
        });

        lines.push(
          "",
          `${eInfo} **Cara Sewa:** Ketik angka **\`1\`** s.d. **\`${paged.items.length}\`** di chat ini *(Halaman **${paged.page + 1}/${paged.totalPages}**)* atau tekan tombol **Pilih Nomor**.`,
        );

        const pageRow = buildCatalogPaginationRow({
          prefix: "rshop",
          page: paged.page,
          totalPages: paged.totalPages,
          itemCount: paged.items.length,
        });

        return buildContainerV2({
          accentColorHex: ui.getColor("primary") || "#FFB6C1",
          authorName: "Server Role Shop",
          title: `${eShop} Katalog Sewa Role`,
          description: [
            `**Dompetmu:** ${currencyHelper.emojiOf(scCur)} \`${n(bal.sc)} SC\` • ${currencyHelper.emojiOf(pdCur)} \`${n(bal.pd)} PD\` • ${currencyHelper.emojiOf(vbCur)} \`${n(bal.vb)} VB\``,
            "",
            lines.join("\n"),
          ].join("\n"),
          buttonsRow: [pageRow],
          footerText: ui.getFooter("core"),
        });
      }

      async function renderConfirm(item) {
        viewMode = "confirm";
        const bal = await balancesNow();
        const roleObj = interaction.guild.roles.cache.get(item.roleId);
        const roleName = roleObj ? roleObj.name : "Role Terhapus";

        const payRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`roleshop_buy_${item.roleId}_sc`)
            .setLabel(`Bayar SC (${n(item.prices.nsf)})`)
            .setEmoji(
              currencyHelper.emojiObjectOf(scCur) ||
                ui.parseEmoji(currencyHelper.emojiOf(scCur)),
            )
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`roleshop_buy_${item.roleId}_coin`)
            .setLabel(`Bayar PD (${n(item.prices.coin)})`)
            .setEmoji(
              currencyHelper.emojiObjectOf(pdCur) ||
                ui.parseEmoji(currencyHelper.emojiOf(pdCur)),
            )
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId(`roleshop_buy_${item.roleId}_coupon`)
            .setLabel(`Bayar VB (${n(item.prices.coupon)})`)
            .setEmoji(
              currencyHelper.emojiObjectOf(vbCur) ||
                ui.parseEmoji(currencyHelper.emojiOf(vbCur)),
            )
            .setStyle(ButtonStyle.Success),
        );

        const navRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("rshop_back")
            .setLabel("Kembali ke Daftar")
            .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("rshop_close")
            .setLabel("Tutup")
            .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
            .setStyle(ButtonStyle.Danger),
        );

        return buildContainerV2({
          accentColorHex: ui.getColor("primary") || "#FFB6C1",
          authorName: "Server Role Shop",
          title: `${eShop} Konfirmasi Sewa Role`,
          description: [
            `Kamu akan menyewa role **${roleName}** selama **${item.days} Hari**.`,
            "",
            `**Pilihan Harga & Saldo Kamu:**`,
            `• ${currencyHelper.emojiOf(scCur)} **SC:** \`${n(item.prices.nsf)} SC\` *(Saldo: \`${n(bal.sc)}\`)*`,
            `• ${currencyHelper.emojiOf(pdCur)} **PD:** \`${n(item.prices.coin)} PD\` *(Saldo: \`${n(bal.pd)}\`)*`,
            `• ${currencyHelper.emojiOf(vbCur)} **VB:** \`${n(item.prices.coupon)} VB\` *(Saldo: \`${n(bal.vb)}\`)*`,
          ].join("\n"),
          buttonsRow: [payRow, navRow],
          footerText: ui.getFooter("core"),
        });
      }

      let activeCard = await renderList();
      const rawResponse = await interaction.reply({
        ...activeCard,
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
        withResponse: true,
      });
      const response = rawResponse?.resource?.message ?? rawResponse;

      if (
        !response ||
        typeof response.createMessageComponentCollector !== "function"
      ) {
        return response;
      }

      const collector = response.createMessageComponentCollector({
        filter: (i) => i.user.id === userId,
        time: COLLECTOR_MS,
      });

      let chatCollector = null;
      const stopChat = (reason = "stopped") => {
        if (chatCollector && !chatCollector.ended) {
          try {
            chatCollector.stop(reason);
          } catch (_) {
            // Abaikan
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
            msg.author.id === userId &&
            !msg.author.bot &&
            /^\d{1,3}$/.test(String(msg.content || "").trim()),
          time: COLLECTOR_MS,
        });

        chatCollector.on("collect", async (msg) => {
          if (viewMode !== "list") return;
          const paged = paginateCatalog(shop, activePage, ITEMS_PER_PAGE);
          const picked = resolveTypedSelection(msg.content, paged.items);
          msg.delete().catch(() => {});
          if (!picked.ok) return;
          activeCard = await renderConfirm(picked.item);
          await interaction
            .editReply({
              ...activeCard,
              flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
            })
            .catch(() => {});
        });
      }

      collector.on("collect", async (i) => {
        if (i.customId.startsWith("roleshop_buy_")) {
          // Ditangani oleh interaction handler global src/interactions/buttons/roleshop.js
          stopChat("purchased");
          collector.stop("purchased");
          return;
        }

        if (i.customId === "rshop_pick_modal") {
          const paged = paginateCatalog(shop, activePage, ITEMS_PER_PAGE);
          const modal = buildPickNumberModal({
            customId: `rshop_modal_${i.id}`,
            maxNumber: paged.items.length,
          });
          await i.showModal(modal);
          const submitted = await i
            .awaitModalSubmit({
              filter: (m) =>
                m.customId === `rshop_modal_${i.id}` && m.user.id === userId,
              time: 45000,
            })
            .catch(() => null);
          if (!submitted) return;
          await submitted.deferUpdate().catch(() => {});
          const raw = submitted.fields.getTextInputValue("item_number");
          const picked = resolveTypedSelection(raw, paged.items);
          if (!picked.ok) {
            return submitted.followUp({
              ...buildErrorContainerV2({
                title: "Nomor Tidak Valid",
                description: `Masukkan angka antara **1** sampai **${paged.items.length}**.`,
                footerText: ui.getFooter("core"),
              }),
              flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
            });
          }
          activeCard = await renderConfirm(picked.item);
          return submitted
            .editReply({
              ...activeCard,
              flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
            })
            .catch(() => {});
        }

        await i.deferUpdate();

        if (i.customId === "rshop_close") {
          stopChat("closed");
          collector.stop("closed");
          return i.editReply(disableContainerV2(activeCard)).catch(() => {});
        }

        if (i.customId === "rshop_back") {
          activeCard = await renderList();
          return i.editReply(activeCard);
        }

        if (i.customId === "rshop_page_prev") {
          activePage = Math.max(0, activePage - 1);
          activeCard = await renderList();
          return i.editReply(activeCard);
        }

        if (i.customId === "rshop_page_next") {
          activePage += 1;
          activeCard = await renderList();
          return i.editReply(activeCard);
        }
      });

      collector.on("end", async (_collected, reason) => {
        stopChat(reason || "ended");
        if (
          reason === "navigated" ||
          reason === "closed" ||
          reason === "purchased"
        )
          return;
        if (activeCard) {
          await interaction
            .editReply(disableContainerV2(activeCard))
            .catch(() => {});
        }
      });
    }
  },
};
