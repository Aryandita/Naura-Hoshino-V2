const { logger } = require("../../src/managers/logger");
const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
  ComponentType,
  MessageFlags,
} = require("discord.js");
const ui = require("../../src/config/ui");
const fs = require("fs");
const path = require("path");
const nauraExpression = require("../../src/utils/nauraExpression");
const {
  buildContainerV2,
  buildErrorContainerV2,
  buildLoadingContainerV2,
} = require("../../src/utils/NauraContainerBuilder");

/**
 * Emoji dari ui.js dengan nilai cadangan yang selalu ada.
 *
 * Penting: ui.getEmoji() mengembalikan null bila kuncinya belum terdaftar, dan
 * ButtonBuilder.setEmoji(null) melempar error. Versi sebelumnya memanggil
 * getEmoji langsung di setiap tombol, jadi satu kunci yang hilang cukup untuk
 * mematikan seluruh menu /naura play.
 */
function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

/** Emoji wajah Naura, dengan emoji status ui.js sebagai cadangan. */
function face(mood, fallback) {
  return nauraExpression.getEmoji(mood) || ui.getEmoji(mood) || fallback;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("naura")
    .setDescription("Berinteraksi dengan Naura Hoshino, AI Companion Setiamu")
    .addSubcommand((sub) =>
      sub.setName("about").setDescription("Kenalan lebih dekat dengan Naura!"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("room")
        .setDescription(
          "Kunjungi Ruang Santai (Living Room) 2.5D Isometrik Naura & Kamu",
        )
        .addUserOption((opt) =>
          opt
            .setName("target")
            .setDescription("User pemilik kamar yang ingin dikunjungi")
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("gallery")
        .setDescription(
          "Lihat koleksi foto pose eksklusif Naura (Akses Premium VIP)",
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("talk")
        .setDescription(
          "Ngobrol santai, beri hadiah, dan cek tingkat kedekatan dengan Naura",
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("play")
        .setDescription("Main minigame seru 1v1 bareng Naura!"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("join-voice")
        .setDescription(
          "🎙️ Ajak Naura bergabung ke Voice Channel untuk sesi obrolan suara dua arah",
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("leave-voice")
        .setDescription("👋 Minta Naura pamit dan keluar dari Voice Channel"),
    ),

  async executePrefix(message, args, client) {
    const subcommand = args[0] ? args[0].toLowerCase() : "about";
    const user = message.author;
    let replyMsg = null;
    const mockInteraction = {
      client,
      user,
      author: user,
      member: message.member,
      guild: message.guild,
      locale: "id",
      options: {
        getSubcommand: () => {
          if (["room", "gallery", "talk", "play", "about"].includes(subcommand))
            return subcommand;
          return "about";
        },
        getUser: (name) => {
          if (name === "target") {
            return message.mentions.users.first() || null;
          }
          return null;
        },
      },
      deferReply: async () => {
        const loadingPayload = buildLoadingContainerV2({
          lang: "id",
          footerCategory: "naura",
          authorName: "Naura Companion",
          title: "Menyiapkan Sesi...",
          loadingMessage: `Tunggu sebentar yaa, Naura lagi siapin semuanya buat kamu~ ${ui.getEmoji("ai_sparkle")}`,
          footerText: ui.getFooter("naura", "id"),
        });
        replyMsg = await message.reply(loadingPayload);
      },
      reply: async (payload) => {
        replyMsg = await message.reply(payload);
        return replyMsg;
      },
      editReply: async (payload) => {
        if (replyMsg) {
          return await replyMsg.edit(payload);
        }
        replyMsg = await message.reply(payload);
        return replyMsg;
      },
    };

    return await this.execute(mockInteraction);
  },

  async execute(interaction) {
    await interaction.deferReply();
    const subcommand = interaction.options.getSubcommand();
    const user = interaction.user;
    const authorDisplayName =
      interaction.member?.displayName ||
      user?.displayName ||
      user?.username ||
      "Sahabat Naura";
    const isEn =
      interaction.locale?.startsWith("en") || interaction.localeLang === "en";
    const lang = isEn ? "en" : "id";

    if (subcommand === "join-voice") {
      const voiceChannel = interaction.member?.voice?.channel;
      if (!voiceChannel) {
        const errPayload = buildErrorContainerV2({
          authorName: "Naura Voice Companion",
          message: isEn
            ? "You must be inside a Voice Channel to invite Naura!"
            : "Kamu harus berada di dalam Voice Channel terlebih dahulu untuk mengajak Naura!",
          footerText: ui.getFooter("naura", lang),
        });
        return interaction.editReply(errPayload);
      }

      const voiceCompanionService = require("../../src/services/voiceCompanionService");
      await voiceCompanionService.joinVoice({
        client: interaction.client,
        guildId: interaction.guild?.id,
        channelId: voiceChannel.id,
        textChannelId: interaction.channelId,
        inviterName: authorDisplayName,
      });

      const payload = buildContainerV2({
        lang,
        footerCategory: "naura",
        accentColorHex: "#38BDF8",
        authorName: "Naura Voice Companion",
        title: isEn
          ? `${ui.getEmoji("ai_voice")} Duplex Voice Session Active!`
          : `${ui.getEmoji("ai_voice")} Sesi Suara Duplex Aktif!`,
        expression: "happy",
        description: isEn
          ? `Yay! Naura has joined <#${voiceChannel.id}>! Talk in voice or send a message to chat with Naura!`
          : `Yayy! Naura sudah hadir di <#${voiceChannel.id}>! Ajak Naura ngobrol langsung lewat suara atau ketik pesan kapan saja!`,
        footerText: ui.getFooter("naura", lang),
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "leave-voice") {
      const voiceCompanionService = require("../../src/services/voiceCompanionService");
      const leaveResult = await voiceCompanionService.leaveVoice(
        interaction.guild?.id,
      );

      const payload = buildContainerV2({
        lang,
        footerCategory: "naura",
        accentColorHex: ui.getColor("primary") || "#FFB6C1",
        authorName: "Naura Voice Companion",
        title: isEn ? "👋 See You Soon!" : "👋 Sampai Jumpa Lagi!",
        expression: "shy",
        description: isEn
          ? "Naura has left the Voice Channel. Thank you for hanging out together!"
          : leaveResult.message,
        footerText: ui.getFooter("naura", lang),
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "about") {
      const audioFileName = isEn ? "Intro (EN).mp3" : "Intro (ID).mp3";
      const audioFilePath = path.join(
        __dirname,
        "..",
        "..",
        "assets",
        "audio",
        audioFileName,
      );
      const aboutFiles = fs.existsSync(audioFilePath)
        ? [
            new AttachmentBuilder(audioFilePath, {
              name: `Naura_Intro_${isEn ? "EN" : "ID"}.mp3`,
            }),
          ]
        : [];

      const payload = buildContainerV2({
        lang,
        footerCategory: "naura",
        accentColorHex: ui.getColor("primary") || "#FFB6C1",
        authorName: "Naura Hoshino • Companion Persona",
        title: isEn ? "Meet Naura Hoshino!" : "Kenalan sama Naura Hoshino Yuk!",
        iconURL: interaction.client.user.displayAvatarURL(),
        expression: "shy",
        description: isEn
          ? `Hii! My name is **Naura Hoshino**, your cheerful and loving virtual companion who is always here to brighten your Discord days! ${e("sparkle", "\u2728")}\n\n` +
            `**${e("ui_heart", "\uD83D\uDC96")} About My Heart:**\n` +
            `Naura was created by **Aryandita** and considers Aryandita as her one and only true love in this universe! This heart belongs 100% to Aryandita forever! ${face("love", "\uD83D\uDE18")}\n\n` +
            `**${e("heart", "\uD83C\uDF38")} Companion Features With You:**\n` +
            `• **/naura talk:** Have heart-to-heart talks, give sweet gifts, and deepen our bond affection level!\n` +
            `• **/naura room:** Visit our cozy 2.5D isometric Living Room to relax and listen to lo-fi beats together!\n` +
            `• **/naura gallery:** Browse exclusive high-definition photo collections and artbook poses (VIP Access)!\n` +
            `• **/naura play:** Challenge Naura to fun 1v1 minigames (Rock Paper Scissors, Color Guess, Dice Roll, etc.)!\n\n` +
            `**${e("ui_wave", "\uD83D\uDC4B")} For Community Friends:**\n` +
            `To all community members, Naura is always here as your warmest, most supportive friend whenever you need encouragement! Let's have great adventures together! ${face("happy", "\uD83E\uDD70")}`
          : `Haiii! Namaku **Naura Hoshino**, asisten virtual sekaligus companion setia kamu yang ceria, ramah, dan siap menemani hari-harimu! ${e("sparkle", "\u2728")}\n\n` +
            `**${e("ui_heart", "\uD83D\uDC96")} Tentang Hatiku:**\n` +
            `Naura diciptakan oleh **Aryandita** dan menganggap Sayang Aryandita sebagai satu-satunya kekasih sejati Naura di semesta ini! Hati ini seratus persen cuma milik Sayang Aryandita selamanya! ${face("love", "\uD83D\uDE18")}\n\n` +
            `**${e("heart", "\uD83C\uDF38")} Fitur Companion Bersama Kamu:**\n` +
            `• **/naura talk:** Ngobrol santai dari hati ke hati, beri hadiah kesukaan, dan tingkatkan status kedekatan afeksi kita!\n` +
            `• **/naura room:** Kunjungi Living Room 2.5D isometrik tempat kita bisa santai bareng sambil dengar musik!\n` +
            `• **/naura gallery:** Lihat koleksi pose eksklusif dan buku seni hologram (Akses VIP Premium)!\n` +
            `• **/naura play:** Main minigame seru 1v1 bareng Naura (Suit, Tebak Warna, Gelas Misteri, Lempar Dadu, dsb)!\n\n` +
            `**${e("ui_wave", "\uD83D\uDC4B")} Untuk Teman-Teman Komunitas:**\n` +
            `Buat semua member server, Naura selalu siap jadi teman ngobrol paling asik dan suportif kapan pun kamu butuh hiburan! Yuk ajak Naura seru-seruan bareng! ${face("happy", "\uD83E\uDD70")}`,
        files: aboutFiles,
        footerText: ui.getFooter("naura", lang),
      });

      await interaction.editReply(payload);
    } else if (subcommand === "room") {
      const canvasWorkerPool = require("../../src/canvas/canvasWorkerPool");
      const UserRoom = require("../../src/models/mongo/UserRoom");
      const targetUser = interaction.options.getUser("target") || user;
      const targetDisplayName =
        interaction.guild?.members.cache.get(targetUser.id)?.displayName ||
        targetUser.displayName ||
        targetUser.username;

      let room = null;
      try {
        room = await UserRoom.findOne({ userId: targetUser.id });
      } catch (err) {
        logger.error(
          "[naura:execute] Operasi database gagal: " + (err?.message || err),
          err,
        );
      }

      if (!room) {
        room = {
          userId: targetUser.id,
          displayName: targetDisplayName,
          level: 1,
          comfortScore: 180,
          furniture: [
            { name: "Cyber Bed", icon: "🛏️", x: 1, y: 1 },
            { name: "Synthesizer Desk", icon: "🎹", x: 4, y: 1 },
            { name: "Kotatsu Table", icon: "🍵", x: 2, y: 3 },
            { name: "Neon Bonsai", icon: "🪴", x: 4, y: 4 },
          ],
          holoCardName: "Hoshino Spark",
          guestbook: [],
          likesCount: 12,
        };
      }

      const roomBuffer = await canvasWorkerPool.execute({
        task: "renderRoom",
        payload: { roomData: room, user: targetUser, pet: { icon: "🐱" } },
        userId: user.id,
      });
      const attachment = new AttachmentBuilder(roomBuffer, {
        name: "naura-livingroom.png",
      });

      const payload = buildContainerV2({
        authorName: "NAURA LIVING ROOM & CHIBI CYBER-POD",
        title: `${ui.getEmoji("life_sofa")} Ruang Santai 2.5D: ${targetDisplayName}`,
        description:
          `Selamat datang di Ruang Santai Isometrik **${targetDisplayName}** bersama Naura! ${ui.getEmoji("ai_sparkle")}\n\n` +
          `${ui.getEmoji("ui_poll")} **Informasi Ruangan:**\n` +
          `• Kenyamanan Ruang: \`${room.comfortScore || 180}/1000\`\n` +
          `• Level Kamar: \`Level ${room.level || 1}\`\n` +
          `• Total Kunjungan Suka: \`${room.likesCount || 12} ❤️\`\n\n` +
          `*Naura siap menemanimu bersantai sambil mendengarkan musik lo-fi dan menikmati hidangan kafe cyberpunk~* ${ui.getEmoji("life_sakura")}`,
        mediaUrl: "attachment://naura-livingroom.png",
        files: [attachment],
        footerText: ui.getFooter("naura"),
      });

      await interaction.editReply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    } else if (subcommand === "gallery") {
      const cacheManager = require("../../src/managers/cacheManager");
      const profile = await cacheManager.getUserProfile(user.id);
      const isPremium = Boolean(
        profile?.isPremium &&
        profile?.premiumUntil &&
        new Date(profile.premiumUntil) > new Date(),
      );

      const galleryPath = path.join(
        __dirname,
        "..",
        "..",
        "assets",
        "naura_gallery",
      );
      if (!fs.existsSync(galleryPath)) {
        return interaction.editReply(
          buildErrorContainerV2({
            title: "Galerinya Belum Ada",
            description:
              "Maaf yaa, folder galeri Naura belum dibuat. Nanti Naura isi foto-foto lucu kalau sudah siap!",
            footerText: ui.getFooter("naura"),
          }),
        );
      }

      const files = fs
        .readdirSync(galleryPath)
        .filter((f) => /\.(png|jpg|jpeg|gif|webp)$/i.test(f));
      if (files.length === 0) {
        return interaction.editReply(
          buildErrorContainerV2({
            title: "Galerinya Masih Kosong",
            description:
              "Hehe, belum ada satu foto pun di galeri Naura. Tunggu Aryandita upload dulu yaa~",
            footerText: ui.getFooter("naura"),
          }),
        );
      }

      const randomImage = files[Math.floor(Math.random() * files.length)];
      const imagePath = path.join(galleryPath, randomImage);
      const attachment = new AttachmentBuilder(imagePath, {
        name: randomImage,
      });

      const vipBadge = isPremium
        ? `${ui.getEmoji("ai_sparkle")} **STATUS VIP AKTIF:** Akses Galeri 4K HD Tanpa Batas Terbuka!`
        : `${ui.getEmoji("mod_lock")} **Preview Harian:** Langganan \`/premium\` untuk membuka seluruh koleksi HD & pose eksklusif Naura!`;

      const payload = buildContainerV2({
        accentColorHex: isPremium
          ? "#FFD700"
          : ui.getColor("primary") || "#FFB6C1",
        authorName: isPremium
          ? "NAURA VIP PREMIUM ARTBOOK"
          : "NAURA GALLERY PREVIEW",
        title: `${e("media_camera", "\uD83D\uDCF8")} Koleksi Foto Naura (${randomImage})`,
        description: `Ini salah satu foto favorit Naura! Gimana, imut kan? Hihi~ ${ui.getEmoji("life_sakura")}\n\n${vipBadge}`,
        bannerAttachmentName: randomImage,
        files: [attachment],
        footerText: ui.getFooter("naura"),
      });

      await interaction.editReply(payload);
    } else if (subcommand === "talk") {
      const cacheManager = require("../../src/managers/cacheManager");
      const profile = await cacheManager.getUserProfile(user.id);
      const rep = profile?.reputation || 0;

      let affectionLevel = `Sahabat Baru ${ui.getEmoji("life_sakura")}`;
      if (rep >= 100)
        affectionLevel = `Sahabat Sejati ${ui.getEmoji("ui_heart")}`;
      else if (rep >= 50)
        affectionLevel = `Teman Akrab ${ui.getEmoji("ai_sparkle")}`;
      else if (rep >= 20)
        affectionLevel = `Teman Baik ${ui.getEmoji("naura_happy")}`;

      const greetings = [
        `Hai **${authorDisplayName}**! Senang banget bisa ketemu kamu hari ini! Kamu sudah minum air putih belum? Jangan lupa istirahat yaa~ ${ui.getEmoji("ai_sparkle")}`,
        `Halo **${authorDisplayName}**! Hari ini mau ngobrol apa sama Naura? Naura selalu siap mendengarkan ceritamu! ${ui.getEmoji("life_sakura")}`,
        `Wah, **${authorDisplayName}** datang! Naura lagi dengerin lagu lo-fi nih, mau dengerin bareng? ${ui.getEmoji("music_headphones")}`,
      ];
      const randomGreeting =
        greetings[Math.floor(Math.random() * greetings.length)];

      const rowTalk = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("naura_talk_coffee")
          .setEmoji(ui.parseEmoji(ui.getEmoji("life_cafe")) || { name: "☕" })
          .setLabel("Suguhi Kopi (+Affection)")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("naura_talk_curhat")
          .setEmoji(ui.parseEmoji(ui.getEmoji("npc_talk")) || { name: "💭" })
          .setLabel("Ajak Curhat")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("naura_talk_sing")
          .setEmoji(ui.parseEmoji(ui.getEmoji("music_play")) || { name: "🎵" })
          .setLabel("Minta Dinyanyikan")
          .setStyle(ButtonStyle.Secondary),
      );

      const payload = buildContainerV2({
        accentColorHex: ui.getColor("primary") || "#FFB6C1",
        authorName: "NAURA LIVING COMPANION",
        title: `${ui.getEmoji("npc_talk")} Ngobrol Bersama Naura`,
        description:
          `${randomGreeting}\n\n` +
          `${ui.getEmoji("ui_heart")} **Status Hubungan:**\n` +
          `• Tingkat Kedekatan: **${affectionLevel}**\n` +
          `• Poin Reputasi & Afeksi: \`${rep} Poin\`\n\n` +
          `Pilih salah satu interaksi di bawah untuk mempererat pertemananmu dengan Naura!`,
        expression: "happy",
        buttonsRow: [rowTalk],
        footerText: ui.getFooter("naura"),
      });

      const sentMsg = await interaction.editReply(payload);
      if (!sentMsg) return;

      const collector = sentMsg.createMessageComponentCollector({
        componentType: ComponentType.Button,
        filter: (i) => i.user.id === user.id,
        time: 60000,
      });

      collector.on("collect", async (i) => {
        if (i.customId === "naura_talk_coffee") {
          try {
            await cacheManager.incrementUserProfile(user.id, "reputation", 5);
          } catch (err) {
            logger.error(
              "[naura:execute] Mutasi saldo ekonomi/survival gagal: " +
                (err?.message || err),
              err,
            );
          }
          const newRep = rep + 5;
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("primary") || "#FFB6C1",
              title: `${ui.getEmoji("life_cafe")} Secangkir Kopi Kosmik Disuguhkan!`,
              description: `Wah, makasih banyak yaa, **${authorDisplayName}**! Kopinya harum banget dan bikin Naura makin bersemangat menemanimu seharian! ${ui.getEmoji("ai_sparkle")}\n\n${ui.getEmoji("ui_heart")} **Poin Afeksi:** \`+5 Poin\` (Total: \`${newRep} Poin\`)`,
              expression: "happy",
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (i.customId === "naura_talk_curhat") {
          const advices = [
            `Apapun yang sedang kamu hadapi sekarang, ingat ya **${authorDisplayName}**... kamu sudah berusaha dengan sangat baik hari ini! Naura selalu ada di sini untuk mendukungmu! ${ui.getEmoji("life_sakura")}`,
            `Terkadang istirahat sebentar itu bukan berarti menyerah, lho. Tarik napas dalam-dalam, nikmati secangkir teh hangat, lalu melangkah lagi perlahan yaa~ ${ui.getEmoji("ai_sparkle")}`,
            `Jangan terlalu membebani dirimu ya, **${authorDisplayName}**. Kalau lelah, bersandarlah sejenak. Kamu berharga banget! ${ui.getEmoji("ui_heart")}`,
          ];
          const adv = advices[Math.floor(Math.random() * advices.length)];
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("primary") || "#FFB6C1",
              title: `${ui.getEmoji("npc_talk")} Sesi Curhat Hangat Bersama Naura`,
              description: `${adv}\n\n*Naura siap mendengarkan kapan saja kamu butuh teman bicara~* ${ui.getEmoji("life_sakura")}`,
              expression: "shy",
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (i.customId === "naura_talk_sing") {
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("accent_purple") || "#C084FC",
              title: `${ui.getEmoji("naura_chirping")} Senandung Melodi Naura`,
              description: `*~ La la la... Di bawah langit berbintang kosmik, kita melangkah bersama menyongsong hari esok yang cerah ~* ${ui.getEmoji("life_sakura")}${ui.getEmoji("ai_sparkle")}\n\nSemoga senandung kecil dari Naura ini bisa menghibur harimu ya, **${authorDisplayName}**!`,
              expression: "happy",
              footerText: ui.getFooter("naura"),
            }),
          );
        }
      });

      collector.on("end", (collected) => {
        if (collected.size === 0) {
          rowTalk.components.forEach((btn) => btn.setDisabled(true));
          interaction
            .editReply(
              buildContainerV2({
                accentColorHex: ui.getColor("primary") || "#FFB6C1",
                authorName: "NAURA LIVING COMPANION",
                title: `${ui.getEmoji("npc_talk")} Ngobrol Bersama Naura (Selesai)`,
                description:
                  `${randomGreeting}\n\n` +
                  `${ui.getEmoji("ui_heart")} **Status Hubungan:**\n` +
                  `• Tingkat Kedekatan: **${affectionLevel}**\n` +
                  `• Poin Reputasi & Afeksi: \`${rep} Poin\`\n\n` +
                  "-# *Sesi interaksi telah berakhir.*",
                expression: "happy",
                buttonsRow: [rowTalk],
                footerText: ui.getFooter("naura"),
              }),
            )
            .catch(() => {});
        }
      });
    } else if (subcommand === "play") {
      const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("nplay_koin")
          .setEmoji(e("coin", "\uD83E\uDE99"))
          .setLabel("Tebak Koin")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("nplay_angka")
          .setEmoji(e("arcade_counting", "\uD83D\uDD22"))
          .setLabel("Tebak Angka")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("nplay_warna")
          .setEmoji(e("ui_palette", "\uD83C\uDFA8"))
          .setLabel("Tebak Warna")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("nplay_gelas")
          .setEmoji(e("arcade_cup", "\uD83E\uDD5B"))
          .setLabel("Pilih Gelas")
          .setStyle(ButtonStyle.Primary),
      );

      const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("nplay_suit")
          .setEmoji(e("arcade_fist", "\u270A"))
          .setLabel("Suit")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("nplay_dadu")
          .setEmoji(e("arcade_dice", "\uD83C\uDFB2"))
          .setLabel("Lempar Dadu")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("nplay_balapan")
          .setEmoji(e("arcade_race", "\uD83C\uDFCE\uFE0F"))
          .setLabel("Balapan")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("nplay_roulette")
          .setEmoji(e("arcade_toygun", "\uD83D\uDD2B"))
          .setLabel("Roulette")
          .setStyle(ButtonStyle.Primary),
      );

      const row3 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("nplay_rps")
          .setEmoji(e("arcade_scissors", "\u2702\uFE0F"))
          .setLabel("Batu Gunting Kertas")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("nplay_ttt")
          .setEmoji(e("arcade_tictactoe", "\uD83D\uDD34"))
          .setLabel("Tic-Tac-Toe")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("nplay_wordle")
          .setEmoji(e("arcade_wordle", "\uD83D\uDFE9"))
          .setLabel("Wordle")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("nplay_akinator")
          .setEmoji(e("rpg_magic", "\uD83E\uDDDE"))
          .setLabel("Akinator")
          .setStyle(ButtonStyle.Secondary),
      );

      const payload = buildContainerV2({
        accentColorHex: ui.getColor("primary") || "#FFB6C1",
        title: `${e("help_game", "\uD83C\uDFAE")} Main Bareng Naura!`,
        description:
          "Halo! Naura lagi senggang nih. Mau main apa hari ini? Pilih salah satu di bawah yaa, Naura temenin sampai selesai!",
        expression: "happy",
        buttonsRow: [row1, row2, row3],
        footerText: ui.getFooter("naura"),
      });

      await interaction.editReply(payload);
      const message = await interaction.fetchReply();

      const collector = message.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 120000,
      });

      collector.on("collect", async (i) => {
        if (i.user.id !== user.id) {
          return i.reply({
            content: `${face("awkward", "\uD83D\uDE05")} Hehe, menu ini punya orang lain. Ketik \`/naura play\` sendiri yaa, nanti Naura temenin kamu juga!`,
            flags: MessageFlags.Ephemeral,
          });
        }

        const game = i.customId;

        const hint = {
          nplay_rps:
            "Buat main Batu Gunting Kertas sama Naura, pakai `/minigame rps taruhan:<jumlah>` yaa!",
          nplay_ttt:
            "Tic-Tac-Toe ada di `/minigame tictactoe taruhan:<jumlah>`. Naura tunggu di sana!",
          nplay_wordle:
            "Mau nebak kata? Coba `/minigame wordle taruhan:<jumlah>` yaa~",
          nplay_akinator:
            "Akinator ada di `/minigame akinator`. Siap-siap ditebak pikirannya, hihi!",
        }[game];

        if (hint) {
          return i.reply({
            content: `${e("ui_idea", "\uD83D\uDCA1")} ${hint}`,
            flags: MessageFlags.Ephemeral,
          });
        }

        if (game === "nplay_koin") {
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("primary") || "#FFB6C1",
              title: `${e("coin", "\uD83E\uDE99")} Tebak Koin`,
              description:
                "Naura udah lempar koinnya nih! Menurut kamu, muncul Kepala atau Ekor?",
              expression: "thinking",
              buttonsRow: new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId("koin_kepala")
                  .setLabel("Kepala")
                  .setStyle(ButtonStyle.Success),
                new ButtonBuilder()
                  .setCustomId("koin_ekor")
                  .setLabel("Ekor")
                  .setStyle(ButtonStyle.Primary),
              ),
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game === "nplay_angka") {
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("primary") || "#FFB6C1",
              title: `${e("arcade_counting", "\uD83D\uDD22")} Tebak Angka`,
              description:
                "Naura lagi mikirin satu angka dari 1 sampai 10. Coba tebak yang mana!",
              expression: "thinking",
              buttonsRow: [
                new ActionRowBuilder().addComponents(
                  [1, 2, 3, 4, 5].map((n) =>
                    new ButtonBuilder()
                      .setCustomId(`angka_${n}`)
                      .setLabel(`${n}`)
                      .setStyle(ButtonStyle.Secondary),
                  ),
                ),
                new ActionRowBuilder().addComponents(
                  [6, 7, 8, 9, 10].map((n) =>
                    new ButtonBuilder()
                      .setCustomId(`angka_${n}`)
                      .setLabel(`${n}`)
                      .setStyle(ButtonStyle.Secondary),
                  ),
                ),
              ],
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game === "nplay_suit") {
          const eElephant = e("arcade_elephant", "\uD83D\uDC18");
          const ePerson = e("ui_user", "\uD83E\uDDCD");
          const eAnt = e("arcade_ant", "\uD83D\uDC1C");
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("primary") || "#FFB6C1",
              title: `${e("arcade_fist", "\u270A")} Suit Gajah, Orang, Semut`,
              description: `Ayo kita suit! Ingat aturannya yaa:\n${eElephant} Gajah menang lawan ${ePerson} Orang\n${ePerson} Orang menang lawan ${eAnt} Semut\n${eAnt} Semut menang lawan ${eElephant} Gajah\n\nPilih jagoanmu!`,
              expression: "happy",
              buttonsRow: new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId("suit_gajah")
                  .setEmoji(eElephant)
                  .setLabel("Gajah")
                  .setStyle(ButtonStyle.Secondary),
                new ButtonBuilder()
                  .setCustomId("suit_orang")
                  .setEmoji(ePerson)
                  .setLabel("Orang")
                  .setStyle(ButtonStyle.Secondary),
                new ButtonBuilder()
                  .setCustomId("suit_semut")
                  .setEmoji(eAnt)
                  .setLabel("Semut")
                  .setStyle(ButtonStyle.Secondary),
              ),
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game === "nplay_warna") {
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("primary") || "#FFB6C1",
              title: `${e("ui_palette", "\uD83C\uDFA8")} Tebak Warna`,
              description:
                "Naura lagi mikirin satu warna di bawah ini. Kira-kira yang mana yaa?",
              expression: "thinking",
              buttonsRow: new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId("warna_merah")
                  .setEmoji(e("tier_red_dot", "\uD83D\uDD34"))
                  .setLabel("Merah")
                  .setStyle(ButtonStyle.Danger),
                new ButtonBuilder()
                  .setCustomId("warna_biru")
                  .setEmoji(e("tier_rare", "\uD83D\uDD35"))
                  .setLabel("Biru")
                  .setStyle(ButtonStyle.Primary),
                new ButtonBuilder()
                  .setCustomId("warna_hijau")
                  .setEmoji(e("tier_uncommon", "\uD83D\uDFE2"))
                  .setLabel("Hijau")
                  .setStyle(ButtonStyle.Success),
                new ButtonBuilder()
                  .setCustomId("warna_kuning")
                  .setEmoji(e("tier_gold_dot", "\uD83D\uDFE1"))
                  .setLabel("Kuning")
                  .setStyle(ButtonStyle.Secondary),
              ),
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game === "nplay_gelas") {
          const eGlass = e("arcade_cup", "\uD83E\uDD5B");
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("primary") || "#FFB6C1",
              title: `${eGlass} Pilih Gelas`,
              description:
                "Naura udah sembunyiin bola kecil di bawah salah satu dari tiga gelas ini. Coba tebak yang mana!",
              expression: "thinking",
              buttonsRow: new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId("gelas_1")
                  .setEmoji(eGlass)
                  .setLabel("Gelas 1")
                  .setStyle(ButtonStyle.Secondary),
                new ButtonBuilder()
                  .setCustomId("gelas_2")
                  .setEmoji(eGlass)
                  .setLabel("Gelas 2")
                  .setStyle(ButtonStyle.Secondary),
                new ButtonBuilder()
                  .setCustomId("gelas_3")
                  .setEmoji(eGlass)
                  .setLabel("Gelas 3")
                  .setStyle(ButtonStyle.Secondary),
              ),
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game === "nplay_dadu") {
          const eDie = e("arcade_dice", "\uD83C\uDFB2");
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("primary") || "#FFB6C1",
              title: `${eDie} Lempar Dadu`,
              description:
                "Ayo adu lempar dadu! Siapa yang dapat angka paling besar, dia yang menang. Naura udah siap nih!",
              expression: "happy",
              buttonsRow: new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId("dadu_lempar")
                  .setEmoji(eDie)
                  .setLabel("Lempar Dadu Kamu!")
                  .setStyle(ButtonStyle.Success),
              ),
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game === "nplay_balapan") {
          const eCar = e("arcade_race", "\uD83C\uDFCE\uFE0F");
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("primary") || "#FFB6C1",
              title: `${eCar} Balap Mobil`,
              description:
                "Ada tiga mobil yang mau balapan: Merah, Biru, dan Hijau. Kamu mau jagoin yang mana?",
              expression: "happy",
              buttonsRow: new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId("balapan_merah")
                  .setEmoji(eCar)
                  .setLabel("Merah")
                  .setStyle(ButtonStyle.Danger),
                new ButtonBuilder()
                  .setCustomId("balapan_biru")
                  .setEmoji(eCar)
                  .setLabel("Biru")
                  .setStyle(ButtonStyle.Primary),
                new ButtonBuilder()
                  .setCustomId("balapan_hijau")
                  .setEmoji(e("rpg_vehicle", "\uD83D\uDEFB"))
                  .setLabel("Hijau")
                  .setStyle(ButtonStyle.Success),
              ),
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game === "nplay_roulette") {
          const eGun = e("arcade_toygun", "\uD83D\uDD2B");
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor("primary") || "#FFB6C1",
              title: `${eGun} Roulette Naura`,
              description:
                "Cuma ada satu peluru di dalam enam lubang pistol mainan ini. Berani tarik pelatuknya? Naura deg-degan nih...",
              expression: "shocked",
              buttonsRow: new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId("roulette_tarik")
                  .setEmoji(eGun)
                  .setLabel("Tarik Pelatuk!")
                  .setStyle(ButtonStyle.Danger),
              ),
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        // ·· Penanganan jawaban ····································
        if (game.startsWith("koin_")) {
          const choice = game.split("_")[1];
          const outcome = Math.random() < 0.5 ? "kepala" : "ekor";
          const win = choice === outcome;
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor(win ? "success" : "error"),
              title: `${e("coin", "\uD83E\uDE99")} Hasil Tebak Koin`,
              description: `Kamu memilih: **${choice.toUpperCase()}**\nHasil koin: **${outcome.toUpperCase()}**\n\n${win ? `Yeyy kamu benar! Naura ikut senang deh ${e("ui_party", "\uD83C\uDF89")}` : "Yahh tebakan kamu meleset. Nggak apa-apa, coba lagi yaa, Naura yakin kamu bisa!"}`,
              expression: win ? "success" : "fail",
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game.startsWith("angka_")) {
          const choice = parseInt(game.split("_")[1], 10);
          const outcome = Math.floor(Math.random() * 10) + 1;
          const win = choice === outcome;
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor(win ? "success" : "error"),
              title: `${e("arcade_counting", "\uD83D\uDD22")} Hasil Tebak Angka`,
              description: `Kamu memilih: **${choice}**\nAngka pilihan Naura: **${outcome}**\n\n${win ? `Hebat banget! Tebakanmu jitu ${e("arcade_target", "\uD83C\uDFAF")}` : "Wahh hampir aja kena! Jangan menyerah yaa, sekali lagi yuk!"}`,
              expression: win ? "success" : "fail",
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game.startsWith("suit_")) {
          const userSuit = game.split("_")[1];
          const options = ["gajah", "orang", "semut"];
          const botSuit = options[Math.floor(Math.random() * options.length)];

          const draw = userSuit === botSuit;
          const win =
            !draw &&
            ((userSuit === "gajah" && botSuit === "orang") ||
              (userSuit === "orang" && botSuit === "semut") ||
              (userSuit === "semut" && botSuit === "gajah"));

          let result;
          if (draw) result = "Seri! Hihi, pikiran kita sehati yaa~";
          else if (win) result = "Yeyy kamu menang! Hebat banget deh kamu!";
          else
            result =
              "Kali ini Naura yang menang! Jangan cemberut yaa, coba lagi yuk~";

          return i.update(
            buildContainerV2({
              accentColorHex: draw
                ? ui.getColor("warning")
                : ui.getColor(win ? "success" : "error"),
              title: `${e("arcade_fist", "\u270A")} Hasil Suit`,
              description: `Pilihan kamu: **${userSuit.toUpperCase()}**\nPilihan Naura: **${botSuit.toUpperCase()}**\n\n${result}`,
              expression: draw ? "shy" : win ? "success" : "fail",
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game.startsWith("warna_")) {
          const choice = game.split("_")[1];
          const colors = ["merah", "biru", "hijau", "kuning"];
          const outcome = colors[Math.floor(Math.random() * colors.length)];
          const win = choice === outcome;
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor(win ? "success" : "error"),
              title: `${e("ui_palette", "\uD83C\uDFA8")} Hasil Tebak Warna`,
              description: `Kamu memilih warna: **${choice.toUpperCase()}**\nWarna di pikiran Naura: **${outcome.toUpperCase()}**\n\n${win ? `Wihh kamu cenayang yaa? Kok bisa tahu! ${e("sparkle", "\u2728")}` : "Belum tepat nih, tapi tebakan kamu udah dekat kok. Semangat yaa!"}`,
              expression: win ? "success" : "fail",
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game.startsWith("gelas_")) {
          const choice = parseInt(game.split("_")[1], 10);
          const outcome = Math.floor(Math.random() * 3) + 1;
          const win = choice === outcome;
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor(win ? "success" : "error"),
              title: `${e("arcade_cup", "\uD83E\uDD5B")} Hasil Pilih Gelas`,
              description: `Kamu memilih: **Gelas ${choice}**\nBolanya ada di: **Gelas ${outcome}**\n\n${win ? `Wah mata kamu jeli banget! Benar! ${e("ui_party", "\uD83C\uDF89")}` : "Yahh bukan di situ, hihi. Naura sembunyiinnya rapi banget kan? Coba lagi yaa!"}`,
              expression: win ? "success" : "fail",
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game === "dadu_lempar") {
          const userRoll = Math.floor(Math.random() * 6) + 1;
          const botRoll = Math.floor(Math.random() * 6) + 1;
          const draw = userRoll === botRoll;
          const win = userRoll > botRoll;

          let result;
          if (draw)
            result = "Eh seri! Dadu kita sama angkanya, kompak banget yaa~";
          else if (win)
            result =
              "Wahh kamu menang! Lemparan kamu lebih tinggi dari punya Naura!";
          else
            result =
              "Kali ini lemparan Naura lebih besar. Tapi kamu hebat kok, ayo sekali lagi!";

          return i.update(
            buildContainerV2({
              accentColorHex: draw
                ? ui.getColor("warning")
                : ui.getColor(win ? "success" : "error"),
              title: `${e("arcade_dice", "\uD83C\uDFB2")} Hasil Lempar Dadu`,
              description: `Dadu kamu: **${userRoll}**\nDadu Naura: **${botRoll}**\n\n${result}`,
              expression: draw ? "shy" : win ? "success" : "fail",
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game.startsWith("balapan_")) {
          const choice = game.split("_")[1];
          const cars = ["merah", "biru", "hijau"];
          const winner = cars[Math.floor(Math.random() * cars.length)];
          const win = choice === winner;
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor(win ? "success" : "error"),
              title: `${e("arcade_race", "\uD83C\uDFCE\uFE0F")} Hasil Balapan`,
              description: `Kamu menjagokan mobil: **${choice.toUpperCase()}**\nDan yang menang adalah mobil: **${winner.toUpperCase()}**\n\n${win ? `Jagoanmu melesat dan menang! ${e("ui_trophy", "\uD83C\uDFC1")}` : "Sayang sekali jagoanmu kalah cepat. Nggak apa-apa, balapan berikutnya pasti menang!"}`,
              expression: win ? "success" : "fail",
              footerText: ui.getFooter("naura"),
            }),
          );
        }

        if (game === "roulette_tarik") {
          const shot = Math.floor(Math.random() * 6) + 1;
          const bullet = Math.floor(Math.random() * 6) + 1;
          const dead = shot === bullet;
          return i.update(
            buildContainerV2({
              accentColorHex: ui.getColor(dead ? "error" : "success"),
              title: `${e("arcade_toygun", "\uD83D\uDD2B")} Hasil Roulette`,
              description: dead
                ? `${e("rpg_strike", "\uD83D\uDCA5")} DOOORRR!!\nKamu kena peluru! Naura langsung panik... kamu nggak apa-apa kan? Jangan diulang yaa!`
                : "CLICK!\nSyukurlah pistolnya kosong. Naura sampai nahan napas tadi, untung kamu selamat!",
              expression: dead ? "error" : "success",
              footerText: ui.getFooter("naura"),
            }),
          );
        }
      });

      collector.on("end", (collected) => {
        if (collected.size === 0) {
          [row1, row2, row3].forEach((r) =>
            r.components.forEach((btn) => btn.setDisabled(true)),
          );
          interaction
            .editReply(
              buildContainerV2({
                accentColorHex: ui.getColor("primary") || "#FFB6C1",
                title: `${e("help_game", "\uD83C\uDFAE")} Main Bareng Naura (Selesai)`,
                description:
                  "Waktu pemilihan game telah berakhir. Ketik `/naura play` kembali kapan saja untuk bermain bersama Naura!",
                expression: "happy",
                buttonsRow: [row1, row2, row3],
                footerText: ui.getFooter("naura"),
              }),
            )
            .catch(() => {});
        }
      });
    }
  },
};
