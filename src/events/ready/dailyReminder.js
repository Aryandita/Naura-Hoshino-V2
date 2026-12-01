const { Op } = require("sequelize");
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require("discord.js");
const UserProfile = require("../../models/UserProfile");
const ui = require("../../config/ui");
const { BOT_VERSION } = require("../../config/version");
const { logger } = require("../../managers/logger");

module.exports = {
  name: "dailyReminder",
  execute(client) {
    // ==========================================
    // 🎁 NOTIFIKASI DAILY REWARD OTOMATIS
    // ==========================================
    // Rule 1.9: timer level-modul wajib unref agar tidak menahan proses
    // saat graceful shutdown.
    const reminderTimer = setInterval(
      async () => {
        try {
          const now = new Date();

          // Cooldown durasi (dalam ms) - sesuaikan dengan logika command asli
          const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 jam
          const WORK_COOLDOWN_MS = 4 * 60 * 60 * 1000; //  4 jam
          const MINING_COOLDOWN_MS = 2 * 60 * 60 * 1000; //  2 jam

          // Ambil semua user yang belum opt-out dari notifikasi
          const users = await UserProfile.findAll({
            where: {
              // Hanya kirim ke user yang tidak opt-out (kolom dailyNotify: true / null berarti aktif)
              // Dan belum di-remind (dailyReminded: false / null)
              dailyNotify: { [Op.or]: [true, null] },
              dailyReminded: { [Op.or]: [false, null] },
            },
          });

          for (const profile of users) {
            const rawId = profile?.userId;
            // Validasi format Discord snowflake (17-20 digit) untuk menghindari error API pada mock data/ID uji coba
            if (!rawId || !/^\d{17,20}$/.test(String(rawId).trim())) {
              continue;
            }
            const userId = String(rawId).trim();

            const cooldowns = profile.cooldowns || {};
            const reminders = [];

            // Cek cooldown daily
            const dailyTs = cooldowns.daily
              ? new Date(cooldowns.daily).getTime()
              : 0;
            if (now.getTime() - dailyTs >= DAILY_COOLDOWN_MS) {
              reminders.push(
                `${ui.getEmoji("reward") || "🎁"} **Daily** sudah bisa diklaim!`,
              );
            }

            // Cek cooldown work
            const workTs = cooldowns.work
              ? new Date(cooldowns.work).getTime()
              : 0;
            if (now.getTime() - workTs >= WORK_COOLDOWN_MS) {
              reminders.push(
                `${ui.getEmoji("coin") || "💼"} **Work** sudah bisa dikerjakan!`,
              );
            }

            // Cek cooldown mining
            const miningTs = cooldowns.mining
              ? new Date(cooldowns.mining).getTime()
              : 0;
            if (now.getTime() - miningTs >= MINING_COOLDOWN_MS) {
              reminders.push(
                `${ui.getEmoji("lootbox") || "📦"} **Mining** sudah bisa dijalankan!`,
              );
            }

            // Jika tidak ada reminder yang perlu dikirim, lewati
            if (reminders.length === 0) continue;

            try {
              const user = await client.users.fetch(userId).catch((err) => {
                if (
                  [10008, 10013, 50035].includes(err?.code) ||
                  err?.message?.includes("is not snowflake")
                ) {
                  return null;
                }
                throw err;
              });
              if (!user || user.bot) {
                profile.dailyReminded = true;
                await profile
                  .save({ fields: ["dailyReminded"] })
                  .catch(() => {});
                continue;
              }

              const embed = new EmbedBuilder()
                .setColor(ui.getColor("economy"))
                .setTitle(
                  `${ui.getEmoji("reward") || "🎁"} Waktunya Klaim Hadiah!`,
                )
                .setDescription(
                  `Hai **${user.username}**! Kamu punya aktivitas yang sudah bisa diklaim nih:\n\n` +
                    reminders.join("\n") +
                    `\n\n> Segera klaim sebelum kehabisan waktu ya! ${ui.getEmoji("vip") || "💎"}`,
                )
                .setFooter({
                  text: `Naura Daily Reminder v${BOT_VERSION} • Klik tombol di bawah untuk menonaktifkan notifikasi ini`,
                })
                .setTimestamp();

              const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId(`daily_notify_off_${userId}`)
                  .setLabel("🔕 Matikan Notifikasi Ini")
                  .setStyle(ButtonStyle.Secondary),
              );

              await user.send({ embeds: [embed], components: [row] });

              profile.dailyReminded = true;
              await profile.save({ fields: ["dailyReminded"] });
            } catch (dmErr) {
              if (
                dmErr?.code &&
                [
                  10008, 10013, 10062, 40060, 50001, 50007, 50013, 50027, 50035,
                ].includes(dmErr.code)
              ) {
                // Intentional: Abaikan error DM tertutup, izin Discord, atau unknown user
                profile.dailyReminded = true;
                await profile
                  .save({ fields: ["dailyReminded"] })
                  .catch(() => {});
              } else {
                logger.debug(
                  "[dailyReminder:execute] Pemanggilan Discord API gagal: " +
                    (dmErr?.message || dmErr),
                );
              }
            }
          }
        } catch (error) {
          logger.error("[DAILY REMINDER ERROR]", error.message);
        }
      },
      60 * 60 * 1000,
    ); // Jalankan setiap jam
    if (reminderTimer.unref) reminderTimer.unref();

    logger.system("Sistem notifikasi Daily Reward berhasil diaktifkan.");
  },
};
