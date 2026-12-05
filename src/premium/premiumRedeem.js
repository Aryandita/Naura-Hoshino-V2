"use strict";

// Alur /premium redeem.
const PremiumVoucher = require("../models/PremiumVoucher");
const ui = require("../config/ui");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../utils/NauraContainerBuilder");
const { tierDisplayName } = require("./premiumTiers");
const store = require("./premiumStore");
const { sendPremiumDM } = require("./premiumNotify");
const { logger } = require("../managers/logger");

function failure(interaction, description) {
  return interaction.editReply(
    buildErrorContainerV2({
      title: "Voucher belum bisa dipakai",
      description,
      footerText: ui.getFooter("premium"),
    }),
  );
}

// Mengembalikan alasan penolakan, atau null bila voucher sah.
function rejectionReason(voucher) {
  if (!voucher)
    return "Kode voucher ini tidak Naura temukan. Coba periksa ejaannya lagi ya.";
  if (voucher.isRedeemed) return "Kode ini sudah pernah ditukarkan sebelumnya.";

  const expiry = store.toDate(voucher.expiresAt);
  if (expiry && expiry.getTime() <= Date.now())
    return "Sayangnya masa berlaku kode ini sudah habis.";

  return null;
}

// Normalisasi jumlah baris yang terpengaruh update Sequelize lintas dialek.
// Postgres mengembalikan [affectedCount], SQLite/MySQL angka biasa.
function affectedRows(result) {
  if (Array.isArray(result)) return Number(result[0]) || 0;
  return Number(result) || 0;
}

// Membuka kembali voucher yang sudah diklaim proses ini bila pemberian
// premium gagal sebelum terkonfirmasi. Hanya melepas klaim yang cocok persis
// dengan code, user, dan waktu klaim proses ini; mengembalikan true hanya
// bila tepat satu baris terlepas.
async function unburnVoucher(code, userId, redeemedAt) {
  const result = await PremiumVoucher.update(
    { isRedeemed: false, redeemedBy: null, redeemedAt: null },
    {
      where: {
        code,
        isRedeemed: true,
        redeemedBy: userId,
        redeemedAt: redeemedAt,
      },
    },
  );
  return affectedRows(result) === 1;
}

async function runRedeem(interaction, profile) {
  const code = interaction.options.getString("kode").toUpperCase().trim();
  const userId = interaction.user.id;
  const voucher = await PremiumVoucher.findOne({ where: { code } });

  const reason = rejectionReason(voucher);
  if (reason) return failure(interaction, reason);

  // Klaim voucher secara atomik: hanya satu proses yang berhasil mengubah
  // isRedeemed dari false menjadi true, proses lain mendapat 0 baris dan
  // tidak pernah sampai ke pemberian premium. Ini menutup celah race antar
  // shard/proses yang sebelumnya hanya ditahan oleh cek lalu simpan.
  const redeemedAt = new Date();
  const claimResult = await PremiumVoucher.update(
    { isRedeemed: true, redeemedBy: userId, redeemedAt },
    { where: { code, isRedeemed: false } },
  );

  if (affectedRows(claimResult) !== 1) {
    const current = await PremiumVoucher.findOne({ where: { code } });
    return failure(
      interaction,
      rejectionReason(current) ||
        "Kode ini sudah pernah ditukarkan sebelumnya.",
    );
  }

  const durationDays = voucher.durationDays;
  let grantConfirmed = false;
  let newExpiry;

  try {
    newExpiry = await store.grantPremium(userId, profile, durationDays);
    grantConfirmed = true;
  } catch (grantError) {
    logger.error(
      "[Premium Redeem] Pemberian premium gagal voucher=" +
        code +
        " user=" +
        userId +
        ":",
      grantError instanceof Error ? grantError.message : String(grantError),
    );

    if (!grantConfirmed) {
      let unburned = false;
      try {
        unburned = await unburnVoucher(code, userId, redeemedAt);
      } catch (compError) {
        logger.error(
          "[Premium Redeem] Kompensasi voucher gagal voucher=" +
            code +
            " user=" +
            userId +
            ":",
          compError instanceof Error ? compError.message : String(compError),
        );
      }

      if (!unburned) {
        logger.error(
          "[Premium Redeem] Kompensasi voucher tidak tuntas voucher=" +
            code +
            " user=" +
            userId,
        );
        return failure(
          interaction,
          "Voucher ini sudah Naura tandai terpakai, tapi pemberian premiumnya belum bisa Naura pastikan. Jangan pakai kode ini lagi dulu ya, laporkan ke pengelola dengan kode voucher di atas.",
        );
      }
    }

    return failure(
      interaction,
      "Pemberian premium dari voucher ini gagal diproses. Kedaluwarsa voucher sudah Naura kembalikan, coba tukarkan lagi sebentar ya.",
    );
  }

  const tierKey = ui.getPremiumTier(durationDays, true);
  const displayName = tierDisplayName(tierKey, durationDays);

  await sendPremiumDM(interaction.client, userId, "redeemed", {
    username: interaction.user.username,
    tierName: displayName,
    premiumUntil: newExpiry,
  });

  return interaction.editReply(
    buildContainerV2({
      accentColorHex: ui.getColor("premium_vip"),
      title: "Voucher V.I.P berhasil ditukarkan!",
      expression: "celebrate",
      description: [
        `Selamat! Kamu sekarang menjadi member **${displayName}**.`,
        ``,
        `Berlaku sampai <t:${Math.floor(newExpiry.getTime() / 1000)}:F>.`,
        ``,
        `-# Ketik \`/premium check\` kalau mau melihat detail langgananmu.`,
      ].join("\n"),
      footerText: ui.getFooter("premium"),
    }),
  );
}

module.exports = { runRedeem };
