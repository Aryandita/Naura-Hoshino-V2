const { ChannelType, PermissionFlagsBits } = require("discord.js");
const { logger } = require("../../managers/logger");
const cacheManager = require("../../managers/cacheManager");
const tempVoiceRegistry = require("../../managers/tempVoiceRegistry");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const env = require("../../config/env");
const ui = require("../../config/ui");

// Dipertahankan hanya karena berkas lain (ready.js) membaca client.trackedTempChannels.
// Sumber kebenaran kepemilikan sekarang ada di tempVoiceRegistry.
const trackedTempChannels = new Set();

module.exports = {
  name: "tempVoice",
  async execute(oldState, newState, client) {
    const { member, guild } = newState;
    if (!member || member.user.bot) return;

    const userId = member.id;
    const guildId = guild.id;

    // ==========================================
    // 🎛️ SISTEM TEMP VOICE (PRIVATE ROOM)
    // ==========================================
    let tempConfig = null;
    try {
      const settings = await cacheManager.getGuildSettings(guildId);
      if (settings && settings.settings) {
        tempConfig = settings.settings.tempVoice || settings.settings.tempvoice;
      }
    } catch (error) {
      logger.error("[TEMPVOICE CONFIG ERROR]", error);
    }

    if (!tempConfig || !tempConfig.enabled || !tempConfig.triggerChannelId)
      return;

    // LOGIKA C: SISTEM NOTIFIKASI VIP WAITING ROOM
    // Cek jika user join ke waiting room (bukan trigger channel)
    if (newState.channelId && oldState.channelId !== newState.channelId) {
      const channelJoined = newState.channel;
      if (channelJoined && channelJoined.name.startsWith("⏳ Wait - ")) {
        const ownerName = channelJoined.name
          .replace("⏳ Wait - ", "")
          .replace(/「🌟」・|「👑」・|🔊 /g, "")
          .replace(/ VIP Voice| Owner Voice| voice/g, "");

        // Cari channel owner yang sebenarnya
        const ownerChannel = guild.channels.cache.find(
          (c) =>
            c.parentId === tempConfig.categoryId &&
            (c.name.includes(`🔊 ${ownerName} voice`) ||
              c.name.includes(`「🌟」・${ownerName} VIP Voice`) ||
              c.name.includes(`「👑」・${ownerName} Owner Voice`)),
        );

        if (ownerChannel) {
          try {
            const entry = await tempVoiceRegistry.get(ownerChannel.id);
            const ownerId = entry?.ownerId;
            const ownerMember = ownerId
              ? await guild.members.fetch(ownerId).catch(() => null)
              : ownerChannel.members.find((m) => m.user.username === ownerName);

            if (ownerMember) {
              // Cek apakah owner adalah user premium atau owner bot
              const ownerProfile = await cacheManager.getUserProfile(
                ownerMember.id,
              );
              const isBotOwner =
                env.OWNER_IDS && env.OWNER_IDS.includes(ownerMember.id);

              if ((ownerProfile && ownerProfile.isPremium) || isBotOwner) {
                // Kirim DM ke owner
                const dmPayload = buildContainerV2({
                  accentColorHex: ui.getColor("premium-gold") || "#FFD700",
                  title: "🔔 Tamu TempVoice Lounge",
                  description: `Halo **${ownerMember.user.username}**! Seseorang bernama **${member.user.username}** sedang menunggu di **Waiting Room** milikmu.\n\nSilakan cek panel kontrol TempVoice untuk mengizinkan mereka masuk.`,
                  footerText: ui.getFooter("utility"),
                });
                await ownerMember.send(dmPayload).catch(() => {});
              }
            }
          } catch (e) {
            logger.error("[VIP Waiting Room Notif Error]:", e);
          }
        }
      }
    }

    // LOGIKA A: PEMBUATAN RUANGAN BARU
    if (newState.channelId === tempConfig.triggerChannelId) {
      try {
        // Cek status premium pembuat
        const userProfile = await cacheManager.getUserProfile(userId);
        const isPremium = userProfile.isPremium;
        const isBotOwner = env.OWNER_IDS && env.OWNER_IDS.includes(userId);

        const triggerChannel = newState.channel;

        // Atur Bitrate & Nama berdasarkan status
        const maxBitrate = guild.maximumBitrate || 96000;
        let roomBitrate = 64000; // Default 64kbps
        let roomName = `🔊 ${member.user.username} voice`;
        let tier = "standard";

        if (isBotOwner) {
          roomBitrate = Math.min(384000, maxBitrate);
          roomName = `「👑」・${member.user.username} Owner Voice`;
          tier = "owner";
        } else if (isPremium) {
          roomBitrate = Math.min(384000, maxBitrate);
          roomName = `「🌟」・${member.user.username} VIP Voice`;
          tier = "premium";
        }

        // Setup Permissions Dasar
        const permissionOverwrites = [
          {
            id: guild.id,
            allow: [PermissionFlagsBits.Connect],
          },
          {
            id: userId,
            allow: [
              PermissionFlagsBits.ManageChannels,
              PermissionFlagsBits.MuteMembers,
              PermissionFlagsBits.DeafenMembers,
              PermissionFlagsBits.MoveMembers,
            ],
          },
          {
            id: client.user.id,
            allow: [PermissionFlagsBits.Connect],
          },
        ];

        // Jika Premium atau Owner, tambahkan izin kirim file di Voice Text Chat
        if (isPremium || isBotOwner) {
          permissionOverwrites
            .find((p) => p.id === userId)
            .allow.push(
              PermissionFlagsBits.AttachFiles,
              PermissionFlagsBits.EmbedLinks,
            );
        }

        const tempChannel = await guild.channels.create({
          name: roomName,
          type: ChannelType.GuildVoice,
          parent: tempConfig.categoryId || triggerChannel.parentId,
          bitrate: roomBitrate,
          permissionOverwrites: permissionOverwrites,
        });

        await tempVoiceRegistry.register(tempChannel.id, {
          ownerId: userId,
          guildId,
          tier,
          createdAt: Date.now(),
        });

        trackedTempChannels.add(tempChannel.id);
        // Also update client set for ready.js
        client.trackedTempChannels = new Set([
          ...(client.trackedTempChannels || new Set()),
          ...trackedTempChannels,
        ]);

        await member.voice.setChannel(tempChannel);

        const {
          ActionRowBuilder,
          ButtonBuilder,
          ButtonStyle,
        } = require("discord.js");

        const row1 = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("tvc_lock")
            .setLabel("Kunci")
            .setEmoji(ui.parseEmoji(ui.getEmoji("lock")) || { name: "🔒" })
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId("tvc_unlock")
            .setLabel("Buka")
            .setEmoji(ui.parseEmoji(ui.getEmoji("unlock")) || { name: "🔓" })
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId("tvc_hide")
            .setLabel("Sembunyikan")
            .setEmoji(ui.parseEmoji(ui.getEmoji("hide")) || { name: "👻" })
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("tvc_unhide")
            .setLabel("Tampilkan")
            .setEmoji(ui.parseEmoji(ui.getEmoji("unhide")) || { name: "👁️" })
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("tvc_status")
            .setLabel("Status")
            .setEmoji(ui.parseEmoji(ui.getEmoji("npc_talk")) || { name: "💬" })
            .setStyle(ButtonStyle.Primary),
        );

        const row2 = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("tvc_rename")
            .setLabel("Ganti Nama")
            .setEmoji(ui.parseEmoji(ui.getEmoji("rename")) || { name: "✏️" })
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId("tvc_limit")
            .setLabel("Limit User")
            .setEmoji(ui.parseEmoji(ui.getEmoji("limit")) || { name: "👥" })
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId("tvc_region")
            .setLabel("Region")
            .setEmoji(
              ui.parseEmoji(ui.getEmoji("naura_lang")) || { name: "🌍" },
            )
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("tvc_stage")
            .setLabel("Stage Mode")
            .setEmoji(ui.parseEmoji(ui.getEmoji("stage")) || { name: "🎙️" })
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId("tvc_waiting")
            .setLabel("Waiting Room")
            .setEmoji(ui.parseEmoji(ui.getEmoji("naura_uptime") || "⏳"))
            .setStyle(ButtonStyle.Success),
        );

        const row3 = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("tvc_save")
            .setLabel("Simpan Sesi")
            .setEmoji(ui.parseEmoji(ui.getEmoji("naura_ram")) || { name: "💾" })
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId("tvc_move")
            .setLabel("Pindah User")
            .setEmoji(ui.parseEmoji(ui.getEmoji("move")) || { name: "📲" })
            .setStyle(ButtonStyle.Primary),
        );

        // Setup Panel Kontrol (dikirim ke text channel voice tersebut)
        const panelPayload = buildContainerV2({
          accentColorHex:
            isPremium || isBotOwner
              ? "#FFD700"
              : ui.getColor("primary") || "#FFB6C1",
          title: "🎛️ TempVoice Control Panel",
          description:
            `Selamat datang di ruanganmu, **${member.user.username}**!\n\n` +
            (isPremium || isBotOwner
              ? `✨ **${isBotOwner ? "Owner" : "VIP"} Lounge Aktif!**\nRuanganmu di-boost ke **Kualitas Audio Ultra** (${Math.round(roomBitrate / 1000)}kbps)! Kamu juga memiliki akses "Invisible Mode" eksklusif.\n\n`
              : "") +
            `Gunakan tombol-tombol di bawah ini untuk mengatur Voice Channel-mu:`,
          buttonsRow: [row1, row2, row3],
          footerText: ui.getFooter("utility"),
        });

        await tempChannel
          .send({
            content: `<@${userId}>`,
            ...panelPayload,
          })
          .catch(() => {});
      } catch (error) {
        logger.error(
          "\x1b[31m[VOICE ERROR]\x1b[0m Gagal memproses TempVoice:",
          error,
        );
      }
    }

    // LOGIKA B: PENGHAPUSAN RUANGAN KOSONG
    if (oldState.channelId) {
      const oldChannel = oldState.channel;

      const isTracked = oldChannel
        ? trackedTempChannels.has(oldChannel.id) ||
          (await tempVoiceRegistry.isTracked(oldChannel.id))
        : false;

      if (oldChannel && isTracked && oldChannel.members.size === 0) {
        // Menangani penghapusan Waiting Room dengan nama VIP/Owner maupun reguler
        let waitingRoomNameBase = oldChannel.name
          .replace("🔊 ", "")
          .replace(" voice", "");
        if (oldChannel.name.includes("「🌟」・")) {
          waitingRoomNameBase = oldChannel.name
            .replace("「🌟」・", "")
            .replace(" VIP Voice", "");
        } else if (oldChannel.name.includes("「👑」・")) {
          waitingRoomNameBase = oldChannel.name
            .replace("「👑」・", "")
            .replace(" Owner Voice", "");
        }
        const waitingRoomName = `⏳ Wait - ${waitingRoomNameBase}`;

        const waitingRoom = oldChannel.guild.channels.cache.find(
          (c) =>
            c.name === waitingRoomName && c.parentId === tempConfig.categoryId,
        );

        await oldChannel.delete().catch(() => {});
        trackedTempChannels.delete(oldChannel.id);
        if (client.trackedTempChannels)
          client.trackedTempChannels.delete(oldChannel.id);
        await tempVoiceRegistry.unregister(oldChannel.id);

        if (waitingRoom && waitingRoom.members.size === 0) {
          await waitingRoom.delete().catch(() => {});
          trackedTempChannels.delete(waitingRoom.id);
          if (client.trackedTempChannels)
            client.trackedTempChannels.delete(waitingRoom.id);
          await tempVoiceRegistry.unregister(waitingRoom.id);
        }
      }
    }
  },
};
