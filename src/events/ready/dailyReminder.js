const { Op } = require("sequelize");
const UserProfile = require("../../models/UserProfile");
const notificationCenter = require("../../services/notificationCenter");
const { logger } = require("../../managers/logger");

module.exports = {
  name: "dailyReminder",
  execute(client) {
    // Pengingat harian terpadu: delegasikan ke Adventure Digest (Components V2)
    // agar tidak terjadi duplikasi DM atau pengingat legacy work/mining.
    const reminderTimer = setInterval(
      async () => {
        try {
          const now = Date.now();
          const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

          const users = await UserProfile.findAll({
            where: {
              dailyNotify: { [Op.or]: [true, null] },
              dailyReminded: { [Op.or]: [false, null] },
            },
          });

          for (const profile of users) {
            const rawId = profile?.userId;
            if (!rawId || !/^\d{17,20}$/.test(String(rawId).trim())) {
              continue;
            }
            const userId = String(rawId).trim();

            const cooldowns = profile.cooldowns || {};
            const dailyTs = cooldowns.daily
              ? new Date(cooldowns.daily).getTime()
              : 0;
            if (now - dailyTs < DAILY_COOLDOWN_MS) continue;

            try {
              const res =
                await notificationCenter.checkAndDispatchAdventureDigest(
                  userId,
                  client,
                  { trigger: "hourly_daily_reminder" },
                );

              if (
                res?.sent === true ||
                res?.reason === "DM_NOT_AUTHORIZED" ||
                res?.reason === "USER_FETCH_FAILED"
              ) {
                profile.dailyReminded = true;
                await profile
                  .save({ fields: ["dailyReminded"] })
                  .catch(() => {});
              }
            } catch (dmErr) {
              if (
                dmErr?.code &&
                [
                  10008, 10013, 10062, 40060, 50001, 50007, 50013, 50027, 50035,
                ].includes(dmErr.code)
              ) {
                profile.dailyReminded = true;
                await profile
                  .save({ fields: ["dailyReminded"] })
                  .catch(() => {});
              } else {
                logger.debug(
                  "[dailyReminder:execute] Dispatch Adventure Digest gagal: " +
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
    );
    if (reminderTimer.unref) reminderTimer.unref();

    logger.system(
      "Sistem notifikasi Daily Reward terpadu (Adventure Digest) berhasil diaktifkan.",
    );
  },
};
