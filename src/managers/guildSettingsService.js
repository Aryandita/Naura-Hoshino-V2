// src/managers/guildSettingsService.js
const GuildSettings = require("../models/GuildSettings");
const cacheManager = require("./cacheManager");
const { ValidationError } = require("../errors/DomainError");
const { Transaction } = require("sequelize");

/**
 * Satu-satunya jalur yang disarankan untuk mengubah GuildSettings.settings.
 *
 * Pola berikut sebelumnya tersalin di tiga belas tempat pada interactionCreate.js,
 * dan setiap salinan adalah kesempatan baru untuk lupa menginvalidasi cache:
 *
 *   const [row] = await GuildSettings.findOrCreate({ where: { guildId } });
 *   const settings = row.settings || {};
 *   settings.automod = { ...settings.automod, enabled: true };
 *   row.settings = settings;
 *   row.changed('settings', true);
 *   await row.save();
 *
 * Menjadi:
 *
 *   await updateGuildSetting(guildId, s => {
 *       s.automod = { ...s.automod, enabled: true };
 *   });
 *
 * Invalidasi cache ditangani oleh hook pada model, jadi tidak perlu dipanggil
 * di sini maupun oleh pemanggil.
 *
 * @param {string} guildId
 * @param {(settings: Object) => void | Promise<void>} mutator - Mengubah objek settings di tempat.
 * @returns {Promise<Object>} Objek settings setelah diubah.
 */
async function updateGuildSetting(guildId, mutator) {
  if (!guildId)
    throw new ValidationError("updateGuildSetting membutuhkan guildId.");
  if (typeof mutator !== "function")
    throw new ValidationError("updateGuildSetting membutuhkan fungsi mutator.");

  const settings = await updateLockedGuildSetting({
    sequelize: GuildSettings.sequelize,
    Model: GuildSettings,
    guildId,
    mutator,
  });
  // Hook model berjalan sebelum commit. Invalidasi sekali lagi setelah commit
  // agar cache yang sempat terisi ulang tidak menyimpan versi sebelumnya.
  await require("./cacheInvalidator")
    .invalidateGuild(guildId)
    .catch(() => {});
  return settings;
}

async function updateLockedGuildSetting({
  sequelize,
  Model,
  guildId,
  mutator,
}) {
  await Model.findOrCreate({ where: { guildId } });
  const isSqlite = sequelize.getDialect() === "sqlite";
  return sequelize.transaction(
    isSqlite ? { type: Transaction.TYPES.IMMEDIATE } : {},
    async (transaction) => {
      const row = await Model.findOne({
        where: { guildId },
        transaction,
        ...(isSqlite ? {} : { lock: transaction.LOCK.UPDATE }),
      });
      if (!row) throw new Error("Pengaturan guild tidak ditemukan");
      const settings = row.settings || {};
      await mutator(settings);
      row.settings = settings;
      row.changed("settings", true);
      await row.save({ fields: ["settings"], transaction });
      return settings;
    },
  );
}

/**
 * Membaca settings lewat cache. Pembungkus tipis agar pemanggil cukup mengenal
 * satu modul untuk baca dan tulis.
 *
 * @param {string} guildId
 */
async function getGuildSetting(guildId) {
  return cacheManager.getGuildSettings(guildId);
}

module.exports = {
  updateGuildSetting,
  getGuildSetting,
  updateLockedGuildSetting,
};
