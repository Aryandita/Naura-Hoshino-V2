const { logger } = require("../../managers/logger");
const ui = require("../../config/ui");
const {
  is247Active,
  isGuild247Enabled,
  persist247Config,
  parkPlayer,
  greetReturningListener,
  PARK_DELAY_MS,
} = require("../../music/standby247");

module.exports = {
  name: "musicAutoDisconnect",
  execute(oldState, newState, client) {
    const { guild } = newState;
    if (!guild) return;

    // ==========================================
    // 🎵 LOGIKA AUTO-DISCONNECT MUSIC (3 MENIT ALONE GUARD)
    // ==========================================
    if (!client.aloneDisconnectTimers) client.aloneDisconnectTimers = new Map();

    const botId = client.user?.id;
    const actorId =
      newState.id || oldState.id || newState.member?.id || oldState.member?.id;

    if (botId && actorId === botId) {
      if (oldState.channelId && oldState.channelId !== newState.channelId) {
        const oldTimerKey = `${guild.id}:${oldState.channelId}`;
        if (client.aloneDisconnectTimers.has(oldTimerKey)) {
          clearTimeout(client.aloneDisconnectTimers.get(oldTimerKey));
          client.aloneDisconnectTimers.delete(oldTimerKey);
        }
      }

      const manager = client.musicManager;
      const activePlayer = manager?.poru?.players?.get(guild.id);

      if (newState.channelId && oldState.channelId !== newState.channelId) {
        if (activePlayer) {
          activePlayer.voiceChannel = newState.channelId;
        }
        isGuild247Enabled(manager, activePlayer, guild.id)
          .then((enabled) => {
            if (enabled) {
              return persist247Config(guild.id, {
                enabled: true,
                voiceChannel: newState.channelId,
                textChannel: activePlayer?.textChannel || null,
              });
            }
          })
          .catch(() => {});
      }

      if (
        !newState.channelId &&
        oldState.channelId &&
        activePlayer &&
        !activePlayer.destroyed
      ) {
        const targetVc = oldState.channelId || activePlayer.voiceChannel;
        isGuild247Enabled(manager, activePlayer, guild.id)
          .then((enabled) => {
            if (!enabled || activePlayer.destroyed) return;
            if (activePlayer._voiceKickReconnectTimer) {
              clearTimeout(activePlayer._voiceKickReconnectTimer);
            }
            const timer = setTimeout(async () => {
              activePlayer._voiceKickReconnectTimer = null;
              if (
                activePlayer.destroyed ||
                activePlayer._socketReconnectTimer
              ) {
                return;
              }
              const currentPlayer = manager?.poru?.players?.get(guild.id);
              if (!currentPlayer || currentPlayer.destroyed) return;
              if (guild.members?.me?.voice?.channelId) return;
              if (
                !(await isGuild247Enabled(manager, currentPlayer, guild.id))
              ) {
                return;
              }

              try {
                if (typeof currentPlayer.connect === "function" && targetVc) {
                  currentPlayer.voiceChannel = targetVc;
                  currentPlayer.connect({
                    guildId: guild.id,
                    voiceChannel: targetVc,
                    textChannel: currentPlayer.textChannel,
                    deaf: true,
                    mute: Boolean(currentPlayer.mute),
                  });
                }
              } catch (err) {
                logger.warn(
                  `[Standby247] Gagal auto-rejoin setelah disconnect di guild ${guild.id}: ${err?.message || err}`,
                );
              }
            }, 3000);
            if (timer.unref) timer.unref();
            activePlayer._voiceKickReconnectTimer = timer;
          })
          .catch(() => {});
      }
    }

    const checkChannelAlone = (voiceChan) => {
      if (!voiceChan || !guild) return;
      const botInChan = voiceChan.members.has(client.user.id);
      if (!botInChan) return;

      const nonBotMembers = voiceChan.members.filter((m) => !m.user.bot);
      const timerKey = `${guild.id}:${voiceChan.id}`;

      const manager = client.musicManager;
      const activePlayer = manager?.poru?.players?.get(guild.id);

      if (nonBotMembers.size === 0) {
        // Mode 24/7: tidak pernah keluar. Hentikan lagu setelah jeda singkat dan
        // tetap siaga tanpa stream aktif.
        if (is247Active(manager, activePlayer)) {
          if (
            !client.aloneDisconnectTimers.has(timerKey) &&
            !activePlayer.aloneParked247
          ) {
            const parkTimer = setTimeout(() => {
              client.aloneDisconnectTimers.delete(timerKey);
              const currentChan =
                guild.channels.cache.get(voiceChan.id) || voiceChan;
              if (currentChan && !currentChan.members.has(client.user.id)) {
                return;
              }
              const stillAlone = currentChan.members.every((m) => m.user.bot);
              const currentPlayer =
                manager?.poru?.players?.get(guild.id) || activePlayer;
              if (stillAlone && is247Active(manager, currentPlayer)) {
                parkPlayer(manager, currentPlayer).catch((err) =>
                  logger.warn(
                    `[Standby247] Gagal memarkir player: ${err?.message || err}`,
                  ),
                );
              }
            }, PARK_DELAY_MS);
            if (parkTimer.unref) parkTimer.unref();
            client.aloneDisconnectTimers.set(timerKey, parkTimer);
          }
          return;
        }

        // Bot sendirian di voice channel! Pasang timer 3 menit
        if (!client.aloneDisconnectTimers.has(timerKey)) {
          logger.info(
            `[MUSIC ALONE] Bot sendirian di VC ${voiceChan.name} (${guild.name}). Memasang timer disconnect 3 menit...`,
          );
          const timer = setTimeout(
            () => {
              client.aloneDisconnectTimers.delete(timerKey);
              const currentChan = guild.channels.cache.get(voiceChan.id);
              if (currentChan && currentChan.members.has(client.user.id)) {
                const aloneMembers = currentChan.members.filter(
                  (m) => !m.user.bot,
                );
                const guardPlayer = client.musicManager?.poru?.players?.get(
                  guild.id,
                );
                if (
                  aloneMembers.size === 0 &&
                  is247Active(client.musicManager, guardPlayer)
                ) {
                  // 24/7 diaktifkan saat timer berjalan: jangan keluar.
                  parkPlayer(client.musicManager, guardPlayer).catch(() => {});
                  return;
                }
                if (aloneMembers.size === 0) {
                  logger.info(
                    `[MUSIC ALONE] 3 menit berlalu, memutus koneksi music player di ${guild.name}...`,
                  );
                  const poru = client.musicManager?.poru;
                  const player = poru?.players?.get(guild.id);
                  if (player) {
                    client.musicManager?.cancelSleepTimer?.(guild.id);
                    const textChanId = player.textChannel;
                    player.destroy();
                    if (textChanId) {
                      const textChan = guild.channels.cache.get(textChanId);
                      if (textChan) {
                        const {
                          buildContainerV2,
                        } = require("../../utils/NauraContainerBuilder");
                        const payload = buildContainerV2({
                          accentColorHex: ui.getColor("warning") || "#FFA500",
                          authorName: "Naura Voice Guard",
                          title: `${ui.getEmoji("offline") || ui.getEmoji("power") || "🔌"} Otomatis Disconnect`,
                          description: `Naura telah keluar dari Voice Channel karena sendirian selama **3 menit** untuk menghemat resource server. Silakan panggil kembali dengan \`/music play\`! ${ui.getEmoji("naura_sleepy") || "💤"}`,
                          expression: "sleepy",
                          footerText: ui.getFooter("music"),
                        });
                        textChan.send(payload).catch(() => {});
                      }
                    }
                  }
                }
              }
            },
            3 * 60 * 1000,
          );

          if (timer.unref) timer.unref();
          client.aloneDisconnectTimers.set(timerKey, timer);
        }
      } else {
        // Ada user lain di voice channel, batalkan timer jika ada
        if (client.aloneDisconnectTimers.has(timerKey)) {
          logger.info(
            `[MUSIC ALONE] User bergabung kembali di VC ${voiceChan.name}. Membatalkan timer disconnect.`,
          );
          clearTimeout(client.aloneDisconnectTimers.get(timerKey));
          client.aloneDisconnectTimers.delete(timerKey);
        }

        // Pendengar kembali ke player 24/7 yang sedang diparkir: sapa dan tunggu lagu baru.
        if (
          activePlayer?.aloneParked247 &&
          is247Active(manager, activePlayer)
        ) {
          greetReturningListener(manager, activePlayer).catch((err) =>
            logger.warn(`[Standby247] Gagal menyapa: ${err?.message || err}`),
          );
        }
      }
    };

    if (oldState.channel) checkChannelAlone(oldState.channel);
    if (newState.channel) checkChannelAlone(newState.channel);
  },
};
