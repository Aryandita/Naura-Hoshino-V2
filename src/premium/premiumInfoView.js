// Tampilan /premium info: kartu tier, menu pilihan paket, dan alur QRIS.
const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  AttachmentBuilder,
  MessageFlags,
} = require("discord.js");
const fs = require("fs");
const { logger } = require("../managers/logger");
const ui = require("../config/ui");
const env = require("../config/env");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../utils/NauraContainerBuilder");
const { PREMIUM_TIERS, tierByKey } = require("./premiumTiers");
const store = require("./premiumStore");
const { getUserPremiumTier } = require("./premiumHelper");
const { isTrialActive, getTrialState } = require("./premiumTrial");
const { buildTierCard } = require("./premiumCard");

const QRIS_PATH = "./assets/general/qris.jpg";
const COLLECTOR_MS = 120000;

// Flag ephemeral wajib digabung, bukan ditimpa, agar IsComponentsV2 selamat.
function ephemeral(payload) {
  return { ...payload, flags: (payload.flags || 0) | MessageFlags.Ephemeral };
}

function buildSelectRow(disabled) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("premium_tier_select")
      .setPlaceholder(
        disabled
          ? "Menu sudah tidak aktif"
          : "Pilih paket langganan untuk melihat detailnya...",
      )
      .setDisabled(Boolean(disabled))
      .addOptions(
        Object.entries(PREMIUM_TIERS).map(([key, t]) => ({
          label: `${t.name} - ${t.price}`,
          description: `Akses penuh selama ${t.days} hari`,
          value: key,
          emoji: t.emoji,
        })),
      ),
  );
}

function buildInfoPayload({
  isPremium,
  isTrial,
  canTryTrial,
  tierData,
  daysLeft,
  attachment,
  disabled,
}) {
  const badge = ui.getEmoji("premium_badge") || "\ud83d\udc8e";

  const statusLine = isPremium
    ? `Kamu sedang aktif sebagai **${tierData.name}**${isTrial ? " *(Mode Free Trial)*" : ""}, masih ada **${daysLeft} hari** lagi. Terima kasih ya!`
    : canTryTrial
      ? `Yuk buat pengalamanmu bersama Naura jadi lebih seru dengan fitur eksklusif ini, atau coba gratis 3 hari lewat \`/premium trial\`.`
      : `Yuk buat pengalamanmu bersama Naura jadi lebih seru dengan fitur eksklusif ini.`;

  return buildContainerV2({
    accentColorHex: isPremium
      ? ui.getPremiumColor(tierData.tier)
      : ui.getColor("primary"),
    title: `${badge} Naura V.I.P Subscription`,
    expression: isPremium ? "celebrate" : "info",
    description: [
      statusLine,
      ``,
      `Pilih paket dari menu di bawah untuk melihat **harga**, **daftar fitur**, dan **cara pembayaran** lewat QRIS.`,
      ``,
      `Kalau mau membandingkan semua tier sekaligus, ketik \`/premium benefits\` ya.`,
    ].join("\n"),
    bannerAttachmentName: attachment ? "premium-card.png" : null,
    files: attachment ? [attachment] : [],
    buttonsRow: buildSelectRow(disabled),
    footerText: ui.getFooter("premium"),
  });
}

function buildDetailPayload(tierInfo, qrisName, selectRow, detailFiles = []) {
  const btnRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`premium_contact_owner_${tierInfo.tier}`)
      .setLabel("Sudah bayar - Konfirmasi ke Owner")
      .setEmoji(ui.parseEmoji(ui.getEmoji("ui_check")) || { name: "✅" })
      .setStyle(ButtonStyle.Success),
  );

  return buildContainerV2({
    accentColorHex: ui.getPremiumColor(tierInfo.tier),
    title: `${ui.getPremiumEmoji(tierInfo.tier)} Rincian Paket: ${tierInfo.name}`,
    description: [
      `**Harga:** \`${tierInfo.price}\` untuk durasi **${tierInfo.days} hari**`,
      ``,
      `**Fitur & Keistimewaan yang kamu dapatkan:**`,
      ...tierInfo.features.map((f) => `・ ${f}`),
      ``,
      `**Cara Pembayaran:**`,
      `1. Pindai kode QRIS di bawah menggunakan e-wallet atau mobile banking apa pun`,
      `2. Masukkan nominal transfer tepat sebesar **${tierInfo.price}**`,
      `3. Setelah transfer berhasil, klik tombol **Sudah bayar** di bawah ini`,
      `4. Tim Owner Naura akan segera memvalidasi dan mengaktifkan status premiummu!`,
      ``,
      `-# QRIS mendukung GoPay, OVO, DANA, ShopeePay, LinkAja, BCA, Mandiri, BRI, BNI, dan semua bank di Indonesia.`,
    ].join("\n"),
    bannerAttachmentName: qrisName,
    files: detailFiles,
    buttonsRow: [selectRow, btnRow],
    footerText: ui.getFooter("premium"),
  });
}

function buildConfirmPayload() {
  const owners =
    env.OWNER_IDS && env.OWNER_IDS.length
      ? env.OWNER_IDS.map((id) => `<@${id}>`).join(", ")
      : "owner Naura";

  return buildContainerV2({
    accentColorHex: ui.getColor("success"),
    title: "Konfirmasi Pembayaran Langganan",
    expression: "success",
    description: [
      `Terima kasih telah melakukan pembayaran langganan Naura Premium! 🎉`,
      ``,
      `**Silakan hubungi Owner berikut:** ${owners}`,
      `📧 **Atau kirimkan bukti transfer via Email Resmi:** \`${ui.email || ui.links?.email || "support@naurahoshino.cv"}\``,
      ``,
      `**Mohon lampirkan informasi berikut saat konfirmasi:**`,
      `・ Username Discord kamu`,
      `・ Tangkapan layar / bukti transfer pembayaran`,
      `・ Paket yang kamu pilih`,
      ``,
      `-# Status premium akan aktif maksimal dalam 1x24 jam setelah konfirmasi diterima.`,
    ].join("\n"),
    footerText: ui.getFooter("premium"),
  });
}

async function runInfo(interaction, profile) {
  const isPremium = store.isActive(profile);
  const daysLeft = isPremium ? store.daysLeft(profile) : 0;
  const resolvedTier = isPremium ? getUserPremiumTier(profile) : "none";
  const tierKey =
    resolvedTier !== "none"
      ? resolvedTier
      : ui.getPremiumTier(daysLeft, isPremium);
  const tierData = tierByKey(tierKey) || {
    name: "Regular Member",
    tier: "none",
  };
  const isTrial = isTrialActive(profile);
  const canTryTrial = !isPremium && !getTrialState(profile)?.claimedAt;

  const attachment = await buildTierCard(
    interaction.user,
    tierData,
    isPremium,
    daysLeft,
    store.expiryOf(profile),
    "premium-card.png",
  );

  const state = {
    isPremium,
    isTrial,
    canTryTrial,
    tierData,
    daysLeft,
    attachment,
    disabled: false,
  };
  const messageObj = await interaction.editReply(buildInfoPayload(state));

  const collector = messageObj.createMessageComponentCollector({
    componentType: ComponentType.StringSelect,
    time: COLLECTOR_MS,
  });

  collector.on("collect", async (i) => {
    if (i.user.id !== interaction.user.id) {
      return i.reply(
        ephemeral(
          buildErrorContainerV2({
            description: "Menu ini punya orang yang memanggil perintahnya ya.",
            footerText: ui.getFooter("premium"),
          }),
        ),
      );
    }

    const tierInfo = PREMIUM_TIERS[i.values[0]];
    if (!tierInfo) return;

    try {
      await i.deferUpdate();
    } catch (err) {
      logger.warn(
        `[Premium Info] Gagal deferUpdate dropdown paket: ${err?.message || err}`,
      );
      return;
    }

    const detailFiles = [];
    let qrisName = null;
    if (fs.existsSync(QRIS_PATH)) {
      detailFiles.push(
        new AttachmentBuilder(QRIS_PATH, { name: "qris-naura.jpg" }),
      );
      qrisName = "qris-naura.jpg";
    }

    const payload = buildDetailPayload(
      tierInfo,
      qrisName,
      buildSelectRow(false),
      detailFiles,
    );
    await i.editReply({ ...payload, attachments: [] }).catch((err) => {
      logger.warn(
        `[Premium Info] Gagal memperbarui rincian paket: ${err?.message || err}`,
      );
    });
  });

  const btnCollector = messageObj.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: COLLECTOR_MS,
  });

  btnCollector.on("collect", async (i) => {
    if (!i.customId.startsWith("premium_contact_owner_")) return;

    if (i.user.id !== interaction.user.id) {
      return i.reply(
        ephemeral(
          buildErrorContainerV2({
            description:
              "Tombol ini punya orang yang memanggil perintahnya ya.",
            footerText: ui.getFooter("premium"),
          }),
        ),
      );
    }

    try {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
    } catch (err) {
      logger.warn(
        `[Premium Info] Gagal deferReply tombol konfirmasi: ${err?.message || err}`,
      );
      return;
    }

    await i.editReply(ephemeral(buildConfirmPayload())).catch((err) => {
      logger.warn(
        `[Premium Info] Gagal mengirim konfirmasi pembayaran: ${err?.message || err}`,
      );
    });
  });

  collector.on("end", () => {
    // Panel dibangun ulang seutuhnya. Mengirim components saja akan
    // mengosongkan isi Container V2.
    const closing = buildInfoPayload({ ...state, disabled: true });
    interaction.editReply(closing).catch(() => {});
  });
}

module.exports = { runInfo, ephemeral, buildConfirmPayload };
