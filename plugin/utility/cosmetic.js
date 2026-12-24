"use strict";

const crypto = require("crypto");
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
const currencyHelper = require("../../src/survival/engines/currency");
const { executeAtomicPayment } = require("../../src/utils/transactionHelper");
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

function n(value) {
  return (Number(value) || 0).toLocaleString("id-ID");
}

function safeButtonEmoji(name, fallback) {
  return ui.parseEmoji(ui.getEmoji(name) || fallback) || { name: fallback };
}

function hidden(payload) {
  return {
    ...payload,
    flags:
      (payload.flags || MessageFlags.IsComponentsV2) | MessageFlags.Ephemeral,
  };
}

async function handleShop(interaction, userId) {
  await interaction.deferReply();

  let assets;
  try {
    assets = await CanvasAsset.findAll();
  } catch (_err) {
    return interaction.editReply(
      `${ui.getEmoji("ui_cross")} Terjadi kesalahan saat memuat data toko.`,
    );
  }

  if (!assets || assets.length === 0) {
    return interaction.editReply(
      `${ui.getEmoji("ui_cart")} Toko kosmetik saat ini sedang kosong. Harap tunggu update selanjutnya!`,
    );
  }

  const pdCur = currencyHelper.byKind(currencyHelper.COIN);
  const ownedCosmetics = await UserCosmetic.findAll({ where: { userId } });
  const ownedAssetIds = ownedCosmetics.map((uc) => uc.assetId);
  const ITEMS_PER_PAGE = 6;
  const COLLECTOR_MS = 120000;

  let activePage = 0;
  let viewMode = "list"; // "list" | "confirm"
  let pendingAsset = null;

  async function walletNow() {
    const profile = (await cacheManager.getUserProfile(userId)) || {};
    return {
      profile,
      balance: currencyHelper.balanceOf(pdCur, { profile }),
    };
  }

  async function renderList() {
    viewMode = "list";
    pendingAsset = null;
    const { balance } = await walletNow();
    const paged = paginateCatalog(assets, activePage, ITEMS_PER_PAGE);
    activePage = paged.page;

    const lines = paged.items.map((asset, idx) => {
      const isOwned = ownedAssetIds.includes(asset.id);
      const typeLabel = String(asset.type || "asset").toUpperCase();
      const icon =
        asset.type === "background"
          ? ui.getEmoji("ui_gallery") || "🖼️"
          : ui.getEmoji("ui_palette") || "🎨";
      const vipNote = asset.isPremiumOnly
        ? ` • ${ui.getEmoji("ui_crown") || "👑"} VIP Only`
        : "";
      const priceLabel = isOwned
        ? `${ui.getEmoji("ui_check") || "✅"} **Sudah Dimiliki**`
        : `**${n(asset.price)} PD**${vipNote}`;
      const desc = `Aset visual **${asset.type || "kosmetik"}** untuk menghias kartu profil & rank canvas.${asset.isPremiumOnly ? " Eksklusif untuk member VIP." : ""}`;
      return [
        `**\`[${idx + 1}]\`** ${icon} **[${typeLabel}] ${asset.name}** - ${priceLabel}`,
        `> ${desc}`,
      ].join("\n");
    });

    lines.push(
      "",
      `${ui.getEmoji("info") || "💡"} **Cara Beli:** Ketik angka **\`1\`** s.d. **\`${paged.items.length}\`** di chat ini *(Halaman **${paged.page + 1}/${paged.totalPages}**)* atau tekan tombol **Pilih Nomor**.`,
    );

    const pageRow = buildCatalogPaginationRow({
      prefix: "cosm",
      page: paged.page,
      totalPages: paged.totalPages,
      itemCount: paged.items.length,
    });

    return buildContainerV2({
      accentColorHex: "#00d9ff",
      authorName: "Naura Cosmetic System",
      title: `${ui.getEmoji("ui_cart") || "🛒"} Toko Kosmetik Naura`,
      description: [
        `${currencyHelper.emojiOf(pdCur)} **Saldo Kamu:** \`${n(balance)} ${pdCur.name} (${pdCur.short})\``,
        "",
        lines.join("\n"),
      ].join("\n"),
      buttonsRow: [pageRow],
      footerText: "Naura Cosmetic System",
    });
  }

  async function renderConfirm(asset) {
    viewMode = "confirm";
    pendingAsset = asset;
    const { balance, profile } = await walletNow();
    const isOwned = ownedAssetIds.includes(asset.id);
    const price = Math.max(0, Number(asset.price) || 0);
    const after = balance - price;
    const typeLabel = String(asset.type || "asset").toUpperCase();
    const vipBlocked = Boolean(asset.isPremiumOnly && !profile.isPremium);

    const confirmRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("cosm_confirm_buy")
        .setLabel(isOwned ? "Sudah Dimiliki" : "Konfirmasi Beli")
        .setEmoji(safeButtonEmoji("ui_check", "✅"))
        .setStyle(ButtonStyle.Success)
        .setDisabled(isOwned || vipBlocked),
      new ButtonBuilder()
        .setCustomId("cosm_back")
        .setLabel("Kembali ke Daftar")
        .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("cosm_close")
        .setLabel("Tutup")
        .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
        .setStyle(ButtonStyle.Danger),
    );

    const lines = [
      `Pastikan aset kosmetik pilihanmu sudah sesuai sebelum transaksi diproses:`,
      "",
      `**[${typeLabel}] ${asset.name}**`,
      `> Aset visual **${asset.type || "kosmetik"}** untuk menghias kartu profil & rank canvas.${asset.isPremiumOnly ? " Eksklusif untuk member VIP." : ""}`,
      "",
      `• **Harga:** **${n(price)} ${pdCur.name} (${pdCur.short})**`,
      `• **Saldo Sekarang:** **${n(balance)} PD**`,
      after >= 0
        ? `• **Sisa Saldo Setelah Beli:** **${n(after)} PD**`
        : `• **Kekurangan Saldo:** **${n(Math.abs(after))} PD**`,
      isOwned
        ? `• ${ui.getEmoji("ui_check") || "✅"} *Kamu sudah memiliki kosmetik ini.*`
        : null,
      vipBlocked
        ? `• ${ui.getEmoji("ui_crown") || "👑"} *Kosmetik ini eksklusif untuk member VIP.*`
        : null,
    ].filter(Boolean);

    return buildContainerV2({
      accentColorHex: "#00d9ff",
      authorName: "Naura Cosmetic System",
      title: `${ui.getEmoji("ui_cart") || "🛒"} Konfirmasi Pembelian Kosmetik`,
      description: lines.join("\n"),
      buttonsRow: [confirmRow],
      footerText: "Naura Cosmetic System",
    });
  }

  let activeCard = await renderList();
  const msg = await interaction.editReply(activeCard);
  if (!msg || typeof msg.createMessageComponentCollector !== "function") {
    return msg;
  }

  const collector = msg.createMessageComponentCollector({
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
      filter: (m) =>
        m.author &&
        m.author.id === userId &&
        !m.author.bot &&
        /^\d{1,3}$/.test(String(m.content || "").trim()),
      time: COLLECTOR_MS,
    });

    chatCollector.on("collect", async (m) => {
      if (viewMode !== "list") return;
      const paged = paginateCatalog(assets, activePage, ITEMS_PER_PAGE);
      const picked = resolveTypedSelection(m.content, paged.items);
      m.delete().catch(() => {});
      if (!picked.ok) return;
      activeCard = await renderConfirm(picked.item);
      await interaction.editReply(activeCard).catch(() => {});
    });
  }

  collector.on("collect", async (i) => {
    if (i.customId === "cosm_pick_modal") {
      const paged = paginateCatalog(assets, activePage, ITEMS_PER_PAGE);
      const modal = buildPickNumberModal({
        customId: `cosm_modal_${i.id}`,
        maxNumber: paged.items.length,
      });
      await i.showModal(modal);
      const submitted = await i
        .awaitModalSubmit({
          filter: (m) =>
            m.customId === `cosm_modal_${i.id}` && m.user.id === userId,
          time: 45000,
        })
        .catch(() => null);
      if (!submitted) return;
      await submitted.deferUpdate().catch(() => {});
      const raw = submitted.fields.getTextInputValue("item_number");
      const picked = resolveTypedSelection(raw, paged.items);
      if (!picked.ok) {
        return submitted.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Nomor Tidak Valid",
              description: `Masukkan angka antara **1** sampai **${paged.items.length}**.`,
              footerText: "Naura Cosmetic System",
            }),
          ),
        );
      }
      activeCard = await renderConfirm(picked.item);
      return submitted.editReply(activeCard).catch(() => {});
    }

    await i.deferUpdate();

    if (i.customId === "cosm_close") {
      stopChat("closed");
      collector.stop("closed");
      return i.editReply(disableContainerV2(activeCard)).catch(() => {});
    }

    if (i.customId === "cosm_back") {
      activeCard = await renderList();
      return i.editReply(activeCard);
    }

    if (i.customId === "cosm_page_prev") {
      activePage = Math.max(0, activePage - 1);
      activeCard = await renderList();
      return i.editReply(activeCard);
    }

    if (i.customId === "cosm_page_next") {
      activePage += 1;
      activeCard = await renderList();
      return i.editReply(activeCard);
    }

    if (i.customId === "cosm_confirm_buy" && pendingAsset) {
      const asset = pendingAsset;
      const { balance, profile } = await walletNow();

      if (ownedAssetIds.includes(asset.id)) {
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Sudah Dimiliki",
              description: `${ui.getEmoji("ui_cross")} Kamu sudah memiliki kosmetik ini.`,
              footerText: "Naura Cosmetic System",
            }),
          ),
        );
        activeCard = await renderConfirm(asset);
        return i.editReply(activeCard);
      }

      if (asset.isPremiumOnly && !profile.isPremium) {
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Khusus VIP",
              description: `${ui.getEmoji("ui_cross")} Kosmetik ini eksklusif untuk member VIP.`,
              footerText: "Naura Cosmetic System",
            }),
          ),
        );
        activeCard = await renderConfirm(asset);
        return i.editReply(activeCard);
      }

      const price = Math.max(0, Number(asset.price) || 0);
      if (price === 0) {
        await UserCosmetic.create({
          userId,
          assetId: asset.id,
          isActive: false,
        });
        ownedAssetIds.push(asset.id);
      } else {
        if (balance < price) {
          await i.followUp(
            hidden(
              buildErrorContainerV2({
                title: "Saldo Tidak Cukup",
                description: `${ui.getEmoji("ui_cross")} Uangmu tidak cukup. Kosmetik ini harganya **${n(price)} PD**, tapi kamu hanya punya **${n(balance)} PD**.`,
                footerText: "Naura Cosmetic System",
              }),
            ),
          );
          activeCard = await renderConfirm(asset);
          return i.editReply(activeCard);
        }

        const reqId = `cosmetic_${userId}_${asset.id}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
        const payment = await executeAtomicPayment({
          userId,
          amount: price,
          currency: "pratamaDollars",
          requestId: reqId,
          idempotency: "required",
          reason: `cosmetic_buy_${asset.id}`,
          action: async () => {
            await UserCosmetic.create({
              userId,
              assetId: asset.id,
              isActive: false,
            });
          },
        });

        if (!payment || !payment.ok) {
          await i.followUp(
            hidden(
              buildErrorContainerV2({
                title: "Transaksi Gagal",
                description: `${ui.getEmoji("ui_cross")} Transaksi gagal, saldo PD kamu tetap aman.`,
                footerText: "Naura Cosmetic System",
              }),
            ),
          );
          activeCard = await renderConfirm(asset);
          return i.editReply(activeCard);
        }
        ownedAssetIds.push(asset.id);
      }

      await i.followUp(
        hidden(
          buildContainerV2({
            accentColorHex: ui.getColor("success") || "#22c55e",
            title: `${ui.getEmoji("ui_check")} Pembelian Berhasil`,
            description: `Berhasil membeli **${asset.name}** seharga **${n(price)} PD**. Gunakan \`/cosmetic equip\` untuk menggunakannya.`,
            footerText: "Naura Cosmetic System",
          }),
        ),
      );
      activeCard = await renderList();
      return i.editReply(activeCard);
    }
  });

  collector.on("end", async (_collected, reason) => {
    stopChat(reason || "ended");
    if (reason === "navigated" || reason === "closed") return;
    if (activeCard) {
      await interaction
        .editReply(disableContainerV2(activeCard))
        .catch(() => {});
    }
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
