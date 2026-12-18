"use strict";

/**
 * Skrip opsional untuk mengaudit dan membersihkan record ID sintetis / sisa pengujian
 * dari tabel utama pengguna di database (mode dry-run secara bawaan).
 *
 * Pemakaian:
 *   node scripts/cleanup-synthetic-test-users.js           # Audit saja (tanpa hapus)
 *   node scripts/cleanup-synthetic-test-users.js --apply   # Hapus record sintetis
 */

const { Op } = require("sequelize");
const { sequelize } = require("../src/managers/dbManager");
const {
  isSyntheticTestUserId,
  isRealDiscordUserId,
} = require("../dashboard/utils/leaderboardUserFilter");

const TARGET_MODEL_NAMES = [
  "UserProfile",
  "UserSurvival",
  "UserLeveling",
  "DuelRecord",
];

async function run() {
  const applyMode = process.argv.includes("--apply");

  try {
    await sequelize.authenticate();
    console.log(
      `[CleanupTestUsers] Terhubung ke database (mode: ${applyMode ? "APPLY / HAPUS" : "DRY-RUN"}).`,
    );

    let totalCandidates = 0;
    let totalDeleted = 0;

    for (const modelName of TARGET_MODEL_NAMES) {
      const model = sequelize.models?.[modelName];
      if (!model) {
        console.log(`[CleanupTestUsers] Model ${modelName} tidak terdaftar.`);
        continue;
      }

      const rows = await model.findAll({
        attributes: ["userId"],
        raw: true,
      });

      const syntheticIds = Array.from(
        new Set(
          rows
            .map((r) => String(r.userId || ""))
            .filter(
              (uid) =>
                uid && isSyntheticTestUserId(uid) && !isRealDiscordUserId(uid),
            ),
        ),
      );

      totalCandidates += syntheticIds.length;
      const sample = syntheticIds.slice(0, 8).join(", ");
      console.log(
        `[CleanupTestUsers] ${modelName}: ${syntheticIds.length} ID sintetis dari ${rows.length} baris` +
          (sample ? ` (contoh: ${sample})` : ""),
      );

      if (applyMode && syntheticIds.length > 0) {
        const deleted = await model.destroy({
          where: { userId: { [Op.in]: syntheticIds } },
        });
        totalDeleted += Number(deleted) || 0;
        console.log(
          `[CleanupTestUsers] ${modelName}: menghapus ${deleted} baris sintetis.`,
        );
      }
    }

    if (applyMode) {
      console.log(
        `[CleanupTestUsers] Selesai. Total baris terhapus: ${totalDeleted}.`,
      );
    } else {
      console.log(
        `[CleanupTestUsers] Dry-run selesai (${totalCandidates} ID sintetis ditemukan). Jalankan dengan --apply untuk menghapus.`,
      );
    }
  } finally {
    await sequelize.close().catch(() => {});
  }
}

run().catch((err) => {
  console.error("[CleanupTestUsers] Gagal:", err?.message || err);
  process.exitCode = 1;
});
