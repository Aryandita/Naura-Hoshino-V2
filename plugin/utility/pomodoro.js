/**
 * @namespace: plugin/utility/pomodoro.js
 * @type: Command
 * @copyright 2026 Aryandita Praftian
 * @assistant Naura Hoshino
 * @version 1.0.0
 * @description Pomodoro Study & Focus Room with Voice Channel Chime & Focus XP
 */

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  MessageFlags,
} = require("discord.js");
const path = require("node:path");
const fs = require("node:fs");
const VoiceManager = require("../../src/managers/voiceManager");
const cacheManager = require("../../src/managers/cacheManager");
const ui = require("../../src/config/ui");
const { logger } = require("../../src/managers/logger");
const {
  buildContainerV2,
  buildErrorContainerV2,
  disableContainerV2,
} = require("../../src/utils/NauraContainerBuilder");

const activePomodoros = new Map();

const IGNORED_CODES = new Set([10062, 40060, 10008, 50027]);

function isIgnorableError(err) {
  return Boolean(err && err.code && IGNORED_CODES.has(Number(err.code)));
}

function logCollectorError(err, context) {
  if (isIgnorableError(err)) return;
  try {
    logger.debug(`[pomodoro:${context}] ${err?.message || err}`);
  } catch (_) {}
}

function stopExistingCollector(existing) {
  if (
    existing &&
    existing.collector &&
    typeof existing.collector.stop === "function"
  ) {
    try {
      existing.collector.stop("pomodoro-stopped");
    } catch (err) {
      logCollectorError(err, "stop-collector");
    }
  }
}

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function buildPomodoroButtons(session) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("pomodoro_pause")
        .setLabel(session.isPaused ? "Lanjutkan" : "Jeda")
        .setEmoji(
          ui.parseEmoji(
            session.isPaused
              ? ui.getEmoji("music_play") || "▶️"
              : ui.getEmoji("music_pause") || "⏸️",
          ),
        )
        .setStyle(session.isPaused ? ButtonStyle.Success : ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId("pomodoro_skip")
        .setLabel("Lewati Fase")
        .setEmoji(
          ui.parseEmoji(
            ui.getEmoji("musicSkip") || ui.getEmoji("music_skip") || "⏭️",
          ),
        )
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("pomodoro_stop")
        .setLabel("Selesai / Berhenti")
        .setEmoji(ui.parseEmoji(ui.getEmoji("musicStop") || "⏹️"))
        .setStyle(ButtonStyle.Danger),
    ),
  ];
}

function buildPomodoroContainer(session) {
  const isFocus = session.mode === "focus";
  const statusColor = session.isPaused
    ? "#f59e0b"
    : isFocus
      ? "#60A5FA"
      : "#34D399";
  const modeTitle = isFocus ? "Sesi Fokus Belajar" : "Waktu Istirahat";
  const eIcon = isFocus
    ? ui.getEmoji("book") || "📚"
    : ui.getEmoji("coffee") || "☕";
  const eClock = ui.getEmoji("clock") || "⏳";
  const eFire = ui.getEmoji("fire") || "🔥";
  const eLeaf = ui.getEmoji("bonsai") || "🌿";
  const eSparkle = ui.getEmoji("sparkle") || "💡";

  return buildContainerV2({
    accentColorHex: statusColor,
    authorName: `Pomodoro Timer • ${session.username}`,
    title: `${eIcon} ${modeTitle} (Siklus #${session.cycle})`,
    description: [
      `### ${eClock} Sisa Waktu: \`${formatTime(session.timeLeft)}\``,
      `**Status:** ${session.isPaused ? `${ui.getEmoji("music_pause") || "⏸️"} Dijeda` : isFocus ? `${eFire} Sedang Fokus Bekerja / Belajar` : `${eLeaf} Rehat & Minum Air`}`,
      `**Target Fokus:** ${session.focusDuration / 60} Menit | **Istirahat:** ${session.breakDuration / 60} Menit`,
      session.voiceChannelId
        ? `**Voice Room:** <#${session.voiceChannelId}> (Notifikasi Audio Aktif)`
        : "",
      "",
      `${eSparkle} *Gunakan tombol di bawah untuk mengontrol sesi belajarmu.*`,
    ]
      .filter(Boolean)
      .join("\n"),
    buttonsRow: buildPomodoroButtons(session),
    footerText: "Fokus belajar bersama Naura Hoshino",
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("pomodoro")
    .setDescription(
      "Mulai sesi fokus belajar / kerja Pomodoro dengan pengingat suara VC & XP",
    )
    .addSubcommand((sub) =>
      sub
        .setName("start")
        .setDescription("Mulai sesi Pomodoro baru")
        .addIntegerOption((opt) =>
          opt
            .setName("fokus")
            .setDescription("Durasi waktu fokus dalam menit (default 25 menit)")
            .setMinValue(5)
            .setMaxValue(120)
            .setRequired(false),
        )
        .addIntegerOption((opt) =>
          opt
            .setName("istirahat")
            .setDescription(
              "Durasi waktu istirahat dalam menit (default 5 menit)",
            )
            .setMinValue(1)
            .setMaxValue(30)
            .setRequired(false),
        )
        .addBooleanOption((opt) =>
          opt
            .setName("suara_vc")
            .setDescription(
              "Nyalakan pengingat suara di Voice Channel? (default: Ya jika di VC)",
            )
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("stop")
        .setDescription("Hentikan sesi Pomodoro yang sedang berjalan"),
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();
    const userId = interaction.user.id;

    if (subcommand === "stop") {
      const existing = activePomodoros.get(userId);
      if (!existing) {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Tidak Ada Sesi",
            description: `${ui.getEmoji("ui_cross")} Kamu tidak memiliki sesi Pomodoro yang sedang aktif.`,
            footerText: ui.getFooter("utility"),
          }),
          flags: MessageFlags.Ephemeral,
        });
      }

      clearInterval(existing.interval);
      stopExistingCollector(existing);
      if (activePomodoros.get(userId) === existing)
        activePomodoros.delete(userId);
      const totalMins = Math.max(1, Math.round(existing.totalFocusTime / 60));
      const xpEarned = totalMins * 5;
      if (!existing.xpAwarded) {
        existing.xpAwarded = true;
        await cacheManager.incrementUserSurvival(
          userId,
          "survival_xp",
          xpEarned,
        );
      }

      return interaction.reply(
        buildContainerV2({
          accentColorHex: ui.getColor("success") || "#34D399",
          authorName: "Pomodoro Selesai",
          title: "Sesi Belajar Berakhir",
          description: `Kamu telah menyelesaikan fokus belajar selama **${totalMins} Menit**.\nReward Fokus: **+${xpEarned} Survival XP** telah ditambahkan ke profilmu.`,
          footerText: ui.getFooter("utility"),
        }),
      );
    }

    if (subcommand === "start") {
      if (activePomodoros.has(userId)) {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Sesi Sedang Berjalan",
            description:
              "Kamu sudah memiliki sesi Pomodoro yang aktif. Gunakan `/pomodoro stop` jika ingin menghentikan sesi saat ini.",
            footerText: ui.getFooter("utility"),
          }),
          flags: MessageFlags.Ephemeral,
        });
      }

      const focusMinutes = interaction.options.getInteger("fokus") || 25;
      const breakMinutes = interaction.options.getInteger("istirahat") || 5;
      const vcOpt = interaction.options.getBoolean("suara_vc");

      const voiceChannel = interaction.member?.voice?.channel;
      const enableVoice = vcOpt !== false && Boolean(voiceChannel);

      const session = {
        userId,
        username: interaction.user.displayName || interaction.user.username,
        focusDuration: focusMinutes * 60,
        breakDuration: breakMinutes * 60,
        timeLeft: focusMinutes * 60,
        mode: "focus",
        cycle: 1,
        isPaused: false,
        totalFocusTime: 0,
        voiceChannelId: enableVoice ? voiceChannel.id : null,
        interaction,
        interval: null,
        collector: null,
        xpAwarded: false,
      };

      const container = buildPomodoroContainer(session);
      activePomodoros.set(userId, session);

      let replyMsg;
      try {
        const rawReply = await interaction.reply({
          ...container,
          withResponse: true,
        });
        replyMsg = rawReply?.resource?.message ?? rawReply;
      } catch (err) {
        if (activePomodoros.get(userId) === session)
          activePomodoros.delete(userId);
        throw err;
      }

      const audioChimePath = path.resolve(
        __dirname,
        "../../assets/audio/Intro (ID).mp3",
      );

      session.interval = setInterval(async () => {
        if (session.isPaused) return;

        session.timeLeft -= 5;
        if (session.mode === "focus") {
          session.totalFocusTime += 5;
        }

        if (session.timeLeft <= 0) {
          if (session.mode === "focus") {
            // Selesai fokus -> Masuk istirahat
            session.mode = "break";
            session.timeLeft = session.breakDuration;

            if (
              enableVoice &&
              interaction.member?.voice?.channel &&
              fs.existsSync(audioChimePath)
            ) {
              await VoiceManager.playFile(audioChimePath, interaction.member);
            }

            await interaction
              .followUp({
                content: `${ui.getEmoji("ui_bell")} <@${userId}> **Waktu fokus selesai!** Saatnya istirahat selama ${breakMinutes} menit. Rileks sejenak yaa~ ${ui.getEmoji("life_cafe")}`,
              })
              .catch(() => {});
          } else {
            // Selesai istirahat -> Masuk fokus siklus baru
            session.mode = "focus";
            session.timeLeft = session.focusDuration;
            session.cycle += 1;

            if (
              enableVoice &&
              interaction.member?.voice?.channel &&
              fs.existsSync(audioChimePath)
            ) {
              await VoiceManager.playFile(audioChimePath, interaction.member);
            }

            await interaction
              .followUp({
                content: `${ui.getEmoji("ui_bell")} <@${userId}> **Waktu istirahat selesai!** Mari mulai sesi fokus siklus #${session.cycle}. Semangat! ${ui.getEmoji("ui_fire")}`,
              })
              .catch(() => {});
          }
        }

        const updated = buildPomodoroContainer(session);

        await replyMsg.edit(updated).catch(() => {});
      }, 5000);
      if (session.interval && typeof session.interval.unref === "function")
        session.interval.unref();

      const collector = replyMsg.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 14400000, // 4 jam
      });

      session.collector = collector;

      collector.on("collect", async (i) => {
        try {
          if (i.user.id !== userId) {
            const deniedPayload = buildErrorContainerV2({
              title: "Akses Ditolak",
              description: "Ini bukan sesi Pomodoro milikmu.",
              footerText: ui.getFooter("utility"),
            });
            return await i.reply({
              ...deniedPayload,
              flags: MessageFlags.Ephemeral,
            });
          }

          if (i.customId === "pomodoro_pause") {
            session.isPaused = !session.isPaused;
            const updated = buildPomodoroContainer(session);
            return await i.update(updated);
          }

          if (i.customId === "pomodoro_skip") {
            session.timeLeft = 0;
            return await i.reply({
              content: `${ui.getEmoji("music_skip") || "⏭️"} Fase saat ini dilewati!`,
              flags: MessageFlags.Ephemeral,
            });
          }
          if (i.customId === "pomodoro_stop") {
            if (!activePomodoros.has(userId)) {
              await i
                .deferUpdate()
                .catch((err) => logCollectorError(err, "stop-defer"));
              return;
            }
            clearInterval(session.interval);
            if (activePomodoros.get(userId) === session)
              activePomodoros.delete(userId);
            try {
              collector.stop("pomodoro-stopped");
            } catch (err) {
              logCollectorError(err, "stop-collector");
            }

            const totalMins = Math.max(
              1,
              Math.round(session.totalFocusTime / 60),
            );
            const xpEarned = totalMins * 5;
            if (!session.xpAwarded) {
              session.xpAwarded = true;
              await cacheManager.incrementUserSurvival(
                userId,
                "survival_xp",
                xpEarned,
              );
            }

            const finalContainer = buildContainerV2({
              accentColorHex: ui.getColor("success") || "#22c55e",
              authorName: "Pomodoro Selesai",
              title: `${ui.getEmoji("celebrate") || `${ui.getEmoji("party") || "🎉"}`} Sesi Belajar Berakhir!`,
              description: `Hebat! Kamu telah fokus belajar selama **${totalMins} Menit**.\n${ui.getEmoji("sparkles") || `${ui.getEmoji("ai_sparkle") || "✨"}`} **Reward Fokus:** +${xpEarned} Survival XP!`,
              footerText: ui.getFooter("utility"),
            });

            return await i.update(finalContainer);
          }
        } catch (err) {
          logCollectorError(err, "collect");
        }
      });

      collector.on("end", async (_collected, reason) => {
        try {
          if (session.interval) {
            clearInterval(session.interval);
            session.interval = null;
          }
          if (activePomodoros.get(userId) === session) {
            activePomodoros.delete(userId);
          }
          if (reason === "time") {
            const disabledPayload = disableContainerV2(
              buildPomodoroContainer(session),
            );
            await replyMsg.edit(disabledPayload);
          }
        } catch (err) {
          logCollectorError(err, "end");
        }
      });
    }
  },
};
