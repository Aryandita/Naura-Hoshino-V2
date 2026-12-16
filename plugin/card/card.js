"use strict";

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
  MessageFlags,
} = require("discord.js");
const crypto = require("crypto");
const CardEngine = require("../../src/card/cardEngine");
const CardBattleEngine = require("../../src/card/cardBattleEngine");
const cardBattleService = require("../../src/services/cardBattleEngine");
const CardBattleV2Engine = require("../../src/card/cardBattleV2Engine");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../src/utils/NauraContainerBuilder");
const ui = require("../../src/config/ui");
const UserCard = require("../../src/models/UserCard");
const UserCardDeck = require("../../src/models/UserCardDeck");
const cacheManager = require("../../src/managers/cacheManager");
const redisManager = require("../../src/managers/redisManager");
const currency = require("../../src/survival/engines/currency");
const canvasWorkerPool = require("../../src/canvas/canvasWorkerPool");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("card")
    .setDescription(
      "🎴 Sistem Koleksi Kartu Anime, TCG Battle & Tower of Babel",
    )
    .addSubcommand((sub) =>
      sub
        .setName("ranked")
        .setDescription(
          "🏆 Lihat papan peringkat divisi TCG Ranked Ladder global",
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("drop")
        .setDescription("Munculkan 3 kartu anime untuk diperebutkan di chat!"),
    )
    .addSubcommand((sub) =>
      sub.setName("daily").setDescription("Buka 1 kartu gratis harianmu!"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("collection")
        .setDescription("Lihat daftar kartu anime milikmu"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("view")
        .setDescription("Lihat dan render visual kartu anime")
        .addStringOption((opt) =>
          opt
            .setName("code")
            .setDescription("Kode unik kartu (misal: nra-7x9q)")
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("deck")
        .setDescription(
          "Kelola susunan deck pertarungan TCG Anda (hingga 5 kartu)",
        )
        .addStringOption((opt) =>
          opt
            .setName("card1")
            .setDescription("Kode kartu ke-1 (misal: nra-7x9q)")
            .setRequired(false),
        )
        .addStringOption((opt) =>
          opt
            .setName("card2")
            .setDescription("Kode kartu ke-2 (misal: nra-ab12)")
            .setRequired(false),
        )
        .addStringOption((opt) =>
          opt
            .setName("card3")
            .setDescription("Kode kartu ke-3 (misal: nra-cd34)")
            .setRequired(false),
        )
        .addStringOption((opt) =>
          opt
            .setName("card4")
            .setDescription("Kode kartu ke-4 (misal: nra-ef56)")
            .setRequired(false),
        )
        .addStringOption((opt) =>
          opt
            .setName("card5")
            .setDescription("Kode kartu ke-5 (misal: nra-gh78)")
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("battle")
        .setDescription("Tantang pemain lain dalam duel kartu TCG!")
        .addUserOption((opt) =>
          opt
            .setName("opponent")
            .setDescription(
              "Pemain yang ingin ditantang (kosongkan untuk melawan AI)",
            )
            .setRequired(false),
        )
        .addIntegerOption((opt) =>
          opt
            .setName("bet")
            .setDescription("Taruhan Star Fragments (Opsional)")
            .setMinValue(0)
            .setMaxValue(100000)
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("tower")
        .setDescription(
          "Tantang lantai Tower of Babel dan panjat menara legendaris!",
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("burn")
        .setDescription("Bakar kartu duplikat untuk mendapatkan Star Fragments")
        .addStringOption((opt) =>
          opt
            .setName("code")
            .setDescription("Kode unik kartu yang ingin dibakar")
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("dye")
        .setDescription(
          "Warnai bingkai kartu dengan warna Hex pilihanmu (Biaya: 100 SC)",
        )
        .addStringOption((opt) =>
          opt
            .setName("code")
            .setDescription("Kode unik kartu")
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("hex")
            .setDescription("Kode warna hex (misal: #FFB6C1 atau #00FFFF)")
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("trade")
        .setDescription(
          "🤝 Buka tawaran barter kartu dan Star Fragments dengan pemain lain",
        )
        .addUserOption((opt) =>
          opt
            .setName("target")
            .setDescription("Pemain yang ingin diajak barter")
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("my_card")
            .setDescription(
              "Kode kartu yang ingin kamu tawarkan (misal: nra-7x9q)",
            )
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("target_card")
            .setDescription(
              "Kode kartu milik target yang kamu inginkan (Opsional)",
            )
            .setRequired(false),
        )
        .addIntegerOption((opt) =>
          opt
            .setName("star_fragments")
            .setDescription(
              "Tambahan Star Fragments yang ingin kamu sertakan dalam tawaran",
            )
            .setMinValue(0)
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("fuse")
        .setDescription(
          "⚡ Gabungkan 3 kartu sejenis untuk membangkitkan 1 Kartu Awakened",
        )
        .addStringOption((opt) =>
          opt
            .setName("main_card")
            .setDescription(
              "Kode kartu utama yang ingin dibangkitkan (misal: nra-7x9q)",
            )
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("material_1")
            .setDescription("Kode kartu bahan ke-1 (akan dibakar)")
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("material_2")
            .setDescription("Kode kartu bahan ke-2 (akan dibakar)")
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("inscribe")
        .setDescription(
          "✍️ Ukir pesan / tanda tangan digital pada kartu koleksimu (Biaya: 100 ⭐)",
        )
        .addStringOption((opt) =>
          opt
            .setName("code")
            .setDescription("Kode unik kartu")
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("text")
            .setDescription("Teks ukiran / pesan digital (maks 40 karakter)")
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("awaken")
        .setDescription(
          "⚡ Lakukan Celestial Fusion pada 3 kartu duplikat untuk membuka wujud Mythic Awakened!",
        )
        .addStringOption((opt) =>
          opt
            .setName("card1")
            .setDescription(
              "Kode kartu utama yang ingin di-awaken (misal: nra-7x9q)",
            )
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("card2")
            .setDescription("Kode kartu duplikat ke-2 sebagai material")
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("card3")
            .setDescription("Kode kartu duplikat ke-3 sebagai material")
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("frame")
        .setDescription(
          "🎨 Tempa bingkai holografik bercahaya pada kartu koleksimu (Biaya: 150 ⭐)",
        )
        .addStringOption((opt) =>
          opt
            .setName("code")
            .setDescription("Kode unik kartu yang ingin ditempa")
            .setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("style")
            .setDescription("Gaya bingkai holografik")
            .setRequired(true)
            .addChoices(
              {
                name: "☀️ Solar Flare Gold (Api Keemasan)",
                value: "solar_flare",
              },
              {
                name: "⚡ Cyber Matrix Emerald (Matrix Neon)",
                value: "cyber_matrix",
              },
              {
                name: "🔮 Prismatic Violet (Hologram Pelangi)",
                value: "prismatic",
              },
            ),
        ),
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();
    const userId = interaction.user.id;

    if (subcommand === "ranked") {
      await interaction.deferReply();

      // Coba ambil dari Redis Sorted Sets O(1) jika tersedia
      let topDecks = [];
      const zsetKey = "leaderboard:zset:card_elo";
      if (redisManager && redisManager.isReady) {
        try {
          const cachedScores = await redisManager.zRevRangeWithScores(
            zsetKey,
            0,
            9,
          );
          if (cachedScores && cachedScores.length > 0) {
            const userIds = cachedScores.map((entry) => entry.value);
            const userDecks = await UserCardDeck.findAll({
              where: { userId: userIds },
            }).catch(() => []);
            const deckMap = new Map(userDecks.map((d) => [d.userId, d]));
            topDecks = cachedScores.map((entry) => {
              const d = deckMap.get(entry.value);
              return {
                userId: entry.value,
                eloRating: Math.round(Number(entry.score) || 1000),
                wins: typeof d?.wins === "number" ? d.wins : null,
                losses: typeof d?.losses === "number" ? d.losses : null,
              };
            });
          }
        } catch (_) {}
      }

      if (topDecks.length === 0) {
        // Ambil top 10 dari database UserCardDeck order by eloRating DESC
        const dbDecks = await UserCardDeck.findAll({
          order: [["eloRating", "DESC"]],
          limit: 10,
        });
        topDecks = dbDecks;
        if (redisManager && redisManager.isReady && dbDecks.length > 0) {
          try {
            for (const d of dbDecks) {
              await redisManager.zAdd(zsetKey, d.eloRating || 1000, d.userId);
            }
          } catch (_) {}
        }
      }

      // Ambil deck user pemanggil untuk mengetahui posisinya
      const [myDeck] = await UserCardDeck.findOrCreate({ where: { userId } });
      const myElo = myDeck.eloRating || 1000;
      const myTier = CardBattleV2Engine.getRankTier(myElo);

      if (!topDecks || topDecks.length === 0) {
        const emptyContainer = buildContainerV2({
          title: `${ui.getEmoji("ui_trophy")} Papan Peringkat TCG Ranked Ladder`,
          description: `**Divisi Anda:** ${myTier.icon} **${myTier.name}** (\`${myElo} ELO\`)\n\nBelum ada petarung yang bertanding di Ranked Ladder musim ini. Jadilah yang pertama menantang pemain lain lewat \`/card battle\`!`,
          color: 0x93c5fd,
          footerText: ui.getFooter("core"),
        });
        return interaction.editReply(emptyContainer);
      }

      let leaderboardDesc = `**Divisi Anda:** ${myTier.icon} **${myTier.name}** (\`${myElo} ELO\` | Menang: ${myDeck.wins || 0} / Kalah: ${myDeck.losses || 0})\n\n`;
      leaderboardDesc += "━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n";

      for (let i = 0; i < topDecks.length; i++) {
        const deck = topDecks[i];
        const elo = deck.eloRating || 1000;
        const tier = CardBattleV2Engine.getRankTier(elo);
        const medal =
          i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `\`#${i + 1}\``;
        const winLoss =
          typeof deck.wins === "number" && typeof deck.losses === "number"
            ? ` | ${ui.getEmoji("arcade_duel")} ${deck.wins}W - ${deck.losses}L`
            : "";
        leaderboardDesc += `${medal} <@${deck.userId}> : ${tier.icon} **${tier.name}** (\`${elo} ELO\`${winLoss})\n`;
      }

      const container = buildContainerV2({
        accentColorHex: myTier.color || "#FFD700",
        title: "🌌 TCG Ranked Ladder: Divisi Kosmik",
        description: leaderboardDesc,
        footerText: ui.getFooter("core"),
      });

      return interaction.editReply(container);
    }

    if (subcommand === "drop") {
      const dropSession = await CardEngine.createDropSession(
        interaction.channelId,
      );

      const buttonsRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("card_claim_0")
          .setLabel("1️⃣ Klaim Kartu 1")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("card_claim_1")
          .setLabel("2️⃣ Klaim Kartu 2")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("card_claim_2")
          .setLabel("3️⃣ Klaim Kartu 3")
          .setStyle(ButtonStyle.Primary),
      );

      const lines = dropSession.cards.map(
        (c, i) => `**${i + 1}.** ${c.name}, *${c.series}*`,
      );

      const payload = buildContainerV2({
        accentColorHex: "#F9A8D4",
        title: `${ui.getEmoji("arcade_hanafuda")} 3 Kartu Anime Muncul di Chat!`,
        description: `Cepat klaim salah satu kartu sebelum pemain lain mengambilnya!\n\n${lines.join("\n")}`,
        footerText: ui.getFooter("core"),
        buttonsRow,
      });

      return interaction.reply(payload);
    }

    if (subcommand === "daily") {
      await interaction.deferReply();
      const card = await CardEngine.claimDailyCard(userId);
      if (!card) {
        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Hadiah Harian Sudah Diambil",
            description:
              "Kamu sudah mengklaim kartu harian gratis hari ini. Coba lagi besok!",
            footerText: ui.getFooter("core"),
          }),
        });
      }

      const imgBuffer = await canvasWorkerPool.execute("renderCard", card);
      const attachment = new AttachmentBuilder(imgBuffer, {
        name: "daily_card.png",
      });

      const payload = buildContainerV2({
        accentColorHex: "#FFD700",
        title: `${ui.getEmoji("ai_sparkle")} Kartu Harian Berhasil Dibuka!`,
        description: `Selamat! Kamu mendapatkan **${card.characterName}** (*${card.seriesName}*)!\n\n🏷️ **Kode:** \`${card.cardCode}\`\n${ui.getEmoji("ui_glow_star")} **Kondisi:** \`${card.quality}\`\n${ui.getEmoji("arcade_counting")} **Print:** \`#${card.printNumber}\``,
        footerText: ui.getFooter("core"),
        bannerAttachmentName: attachment?.name,
        files: attachment ? [attachment] : [],
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "deck") {
      await interaction.deferReply();
      const rawCodes = [
        interaction.options.getString("card1"),
        interaction.options.getString("card2"),
        interaction.options.getString("card3"),
        interaction.options.getString("card4"),
        interaction.options.getString("card5"),
      ];
      const validCodes = rawCodes.filter(Boolean).map((c) => c.trim());

      const [userDeck] = await UserCardDeck.findOrCreate({ where: { userId } });

      if (validCodes.length >= 3) {
        // Validate card ownership
        const cards = await UserCard.findAll({
          where: {
            userId,
            cardCode: validCodes,
          },
        });

        if (cards.length < validCodes.length) {
          return interaction.editReply({
            ...buildErrorContainerV2({
              title: "Kartu Tidak Valid",
              description:
                "Pastikan Anda memiliki seluruh kartu yang dimasukkan di koleksi Anda.",
              footerText: ui.getFooter("core"),
            }),
          });
        }

        let deckMetaDesc = "";
        if (validCodes.length === 5) {
          try {
            const deckSummary = cardBattleService.validateDeck5(cards);
            const synergyNames = deckSummary.synergies.map((s) => s.name);
            const synergyText =
              synergyNames.length > 0
                ? synergyNames.join(", ")
                : "Tidak ada resonansi khusus";
            deckMetaDesc = `\n\n${ui.getEmoji("ui_star")} **Deck Power:** \`${deckSummary.deckPower}\` | ${ui.getEmoji("ai_vip_fast")} **Tim SPD:** \`${deckSummary.teamSpd}\`\n🌌 **Sinergi Elemen:** ${synergyText}`;
          } catch (valErr) {
            return interaction.editReply({
              ...buildErrorContainerV2({
                title: "Deck 5-Kartu Tidak Memenuhi Syarat",
                description: valErr.message,
                footerText: ui.getFooter("core"),
              }),
            });
          }
        }

        userDeck.activeDeck = validCodes;
        await userDeck.save({ fields: ["activeDeck"] });

        const cardLines = cards
          .map((c, i) => `${i + 1}. \`${c.characterName}\` (${c.cardCode})`)
          .join("\n");

        const payload = buildContainerV2({
          accentColorHex: "#86EFAC",
          title: `${ui.getEmoji("arcade_card")} Active Battle Deck Diperbarui!`,
          description: `Deck ${validCodes.length}-Kartu Anda berhasil disimpan:\n${cardLines}${deckMetaDesc}`,
          footerText: ui.getFooter("core"),
        });

        return interaction.editReply(payload);
      }

      // View Deck
      const currentDeckCodes = userDeck.activeDeck || [];
      const deckCards =
        currentDeckCodes.length > 0
          ? await UserCard.findAll({
              where: { userId, cardCode: currentDeckCodes },
            })
          : [];

      let synergySummary = "";
      if (deckCards.length === 5) {
        try {
          const deckSummary = cardBattleService.validateDeck5(deckCards);
          const synergyNames = deckSummary.synergies.map((s) => s.name);
          synergySummary = `\n${ui.getEmoji("ui_star")} **Deck Power:** \`${deckSummary.deckPower}\` | 🌌 **Sinergi:** ${synergyNames.length > 0 ? synergyNames.join(", ") : "Standar"}`;
        } catch (_) {}
      }

      const listText =
        deckCards.length > 0
          ? deckCards
              .map(
                (c, i) =>
                  `**Slot ${i + 1}:** ${c.characterName} (\`${c.cardCode}\`) - ${ui.getEmoji("ui_glow_star")} ${c.quality} #${c.printNumber}`,
              )
              .join("\n")
          : "*Deck masih kosong. Gunakan `/card deck card1:.. card2:.. card3:..` untuk mengatur deck.*";

      const payload = buildContainerV2({
        accentColorHex: "#C084FC",
        title: `${ui.getEmoji("arcade_hanafuda")} Active TCG Deck: ${interaction.user.username}`,
        description: `${ui.getEmoji("ui_trophy")} **ELO Rating:** \`${userDeck.eloRating}\` | ${ui.getEmoji("arcade_duel")} **W/L:** \`${userDeck.wins}W / ${userDeck.losses}L\`${synergySummary}\n🗼 **Tower Lantai:** \`${userDeck.towerFloor}\` (Rekor: \`${userDeck.highestFloor}\`)\n\n${listText}`,
        footerText: ui.getFooter("core"),
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "tower") {
      await interaction.deferReply();
      const [userDeck] = await UserCardDeck.findOrCreate({ where: { userId } });
      const currentDeckCodes = userDeck.activeDeck || [];

      let leadCard;
      if (currentDeckCodes.length > 0) {
        leadCard = await UserCard.findOne({
          where: { userId, cardCode: currentDeckCodes[0] },
        });
      }
      if (!leadCard) {
        leadCard = await UserCard.findOne({ where: { userId } });
      }

      if (!leadCard) {
        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Belum Memiliki Kartu",
            description:
              "Anda membutuhkan minimal 1 kartu anime untuk menantang Tower of Babel. Gunakan `/card drop` atau `/card daily`!",
            footerText: ui.getFooter("core"),
          }),
        });
      }

      const p1Card = CardBattleEngine.computeCardStats(leadCard);
      const floor = userDeck.towerFloor || 1;
      const monsterCard = CardBattleEngine.getTowerMonster(floor);

      const sessionId = crypto.randomBytes(6).toString("hex");
      const sessionData = {
        sessionId,
        isPvE: true,
        isTower: true,
        towerFloor: floor,
        p1UserId: userId,
        p2UserId: "TOWER_BOSS_AI",
        p1User: { username: interaction.user.username },
        p2User: { username: monsterCard.characterName },
        p1Card,
        p2Card: monsterCard,
        turn: 1,
        roundNumber: 1,
      };

      await redisManager.set(
        `card:battle:${sessionId}`,
        JSON.stringify(sessionData),
        "EX",
        600,
      );

      const arenaBuffer = await canvasWorkerPool.execute("renderCardBattle", {
        p1: p1Card,
        p2: monsterCard,
        p1User: sessionData.p1User,
        p2User: sessionData.p2User,
        turnLog: `🏰 **TOWER OF BABEL - LANTAI ${floor}**! Kalahkan penjaga menara untuk melangkah ke lantai berikutnya!`,
        roundNumber: 1,
      });

      const attachment = new AttachmentBuilder(arenaBuffer, {
        name: "tower-battle.png",
      });

      const actionRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`card_battle_atk_${sessionId}`)
          .setLabel("Attack")
          .setEmoji(ui.parseEmoji(ui.getEmoji("arcade_duel")))
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`card_battle_skill_${sessionId}`)
          .setLabel(`Skill (${p1Card.skill.name})`)
          .setEmoji(ui.parseEmoji(ui.getEmoji("ai_sparkle")))
          .setStyle(ButtonStyle.Success)
          .setDisabled(p1Card.energy < p1Card.skill.energyCost),
        new ButtonBuilder()
          .setCustomId(`card_battle_def_${sessionId}`)
          .setLabel("Guard")
          .setEmoji(ui.parseEmoji(ui.getEmoji("mod_shield")))
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`card_battle_burst_${sessionId}`)
          .setLabel("🌌 Burst")
          .setStyle(ButtonStyle.Primary)
          .setDisabled(p1Card.energy < 5),
        new ButtonBuilder()
          .setCustomId(`card_battle_forfeit_${sessionId}`)
          .setLabel("Forfeit")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_flag_white")))
          .setStyle(ButtonStyle.Danger),
      );

      const payload = buildContainerV2({
        accentColorHex: "#93C5FD",
        title: `🗼 Tower of Babel - Tantangan Lantai ${floor}`,
        description: `Penjaga Lantai: **${monsterCard.characterName}** (${monsterCard.elementEmoji} ${monsterCard.element})\nHP: \`${monsterCard.maxHp}\` | ATK: \`${monsterCard.atk}\`\n\nPilih aksi giliran Anda!`,
        footerText: ui.getFooter("core"),
        bannerAttachmentName: attachment?.name,
        files: attachment ? [attachment] : [],
        buttonsRow: actionRow,
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "battle") {
      await interaction.deferReply();
      const opponent = interaction.options.getUser("opponent");
      const bet = interaction.options.getInteger("bet") || 0;

      const [p1Deck] = await UserCardDeck.findOrCreate({ where: { userId } });
      const p1DeckCodes = p1Deck.activeDeck || [];
      const leadCard =
        p1DeckCodes.length > 0
          ? await UserCard.findOne({
              where: { userId, cardCode: p1DeckCodes[0] },
            })
          : await UserCard.findOne({ where: { userId } });

      if (!leadCard) {
        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Belum Memiliki Kartu",
            description:
              "Anda membutuhkan minimal 1 kartu anime untuk bertarung. Buka kartu lewat `/card drop` atau `/card daily`!",
            footerText: ui.getFooter("core"),
          }),
        });
      }

      if (bet > 0) {
        const canDebit = await currency.charge(
          "starFragments",
          { userId },
          bet,
        );
        if (!canDebit) {
          return interaction.editReply({
            ...buildErrorContainerV2({
              title: "Saldo Star Fragments Kurang",
              description: `Anda membutuhkan **${bet} Star Fragments** untuk taruhan duel ini.`,
              footerText: ui.getFooter("core"),
            }),
          });
        }
      }

      const p1Card = cardBattleService.computeCardStats(leadCard);
      let p2Card;
      let p2User;
      let isPvE = false;

      let p1SynergyText = "";
      if (p1DeckCodes.length === 5) {
        const fullDeck = await UserCard.findAll({
          where: { userId, cardCode: p1DeckCodes },
        });
        if (fullDeck.length === 5) {
          try {
            const summary = cardBattleService.validateDeck5(fullDeck);
            if (summary.synergies.length > 0) {
              p1SynergyText = `\n🌌 **Resonansi Deck:** ${summary.synergies.map((s) => s.name).join(", ")}`;
            }
          } catch (_) {}
        }
      }

      if (!opponent || opponent.id === userId || opponent.bot) {
        // AI Opponent Battle
        isPvE = true;
        p2User = { username: "Cyber Hologram AI" };
        const catalog = CardEngine.getCatalog();
        const randMeta = catalog[Math.floor(Math.random() * catalog.length)];
        p2Card = cardBattleService.computeCardStats({
          characterName: randMeta.name,
          seriesName: randMeta.series,
          quality: "GOOD",
          printNumber: 42,
        });
      } else {
        // PvP Opponent Battle
        p2User = { username: opponent.username };
        const [p2Deck] = await UserCardDeck.findOrCreate({
          where: { userId: opponent.id },
        });
        const p2DeckCodes = p2Deck.activeDeck || [];
        const oppCard =
          p2DeckCodes.length > 0
            ? await UserCard.findOne({
                where: { userId: opponent.id, cardCode: p2DeckCodes[0] },
              })
            : await UserCard.findOne({ where: { userId: opponent.id } });

        if (!oppCard) {
          return interaction.editReply({
            ...buildErrorContainerV2({
              title: "Lawan Belum Memiliki Kartu",
              description: `${opponent.username} belum memiliki kartu anime untuk bertarung.`,
              footerText: ui.getFooter("core"),
            }),
          });
        }
        p2Card = cardBattleService.computeCardStats(oppCard);
      }

      const sessionId = crypto.randomBytes(6).toString("hex");
      const sessionData = {
        sessionId,
        isPvE,
        betAmount: bet,
        p1UserId: userId,
        p2UserId: opponent ? opponent.id : "AI_BOT",
        p1User: { username: interaction.user.username },
        p2User: { username: p2User.username },
        p1Card,
        p2Card,
        turn: 1,
        roundNumber: 1,
      };

      await redisManager.set(
        `card:battle:${sessionId}`,
        JSON.stringify(sessionData),
        "EX",
        600,
      );

      const arenaBuffer = await canvasWorkerPool.execute("renderCardBattle", {
        p1: p1Card,
        p2: p2Card,
        p1User: sessionData.p1User,
        p2User: sessionData.p2User,
        turnLog: `⚔️ **DUEL DIMULAI!** ${interaction.user.username} menantang ${p2User.username}!`,
        roundNumber: 1,
      });

      const attachment = new AttachmentBuilder(arenaBuffer, {
        name: "card-battle-start.png",
      });

      const actionRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`card_battle_atk_${sessionId}`)
          .setLabel("Attack")
          .setEmoji(ui.parseEmoji(ui.getEmoji("arcade_duel")))
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`card_battle_skill_${sessionId}`)
          .setLabel(`Skill (${p1Card.skill.name})`)
          .setEmoji(ui.parseEmoji(ui.getEmoji("ai_sparkle")))
          .setStyle(ButtonStyle.Success)
          .setDisabled(p1Card.energy < p1Card.skill.energyCost),
        new ButtonBuilder()
          .setCustomId(`card_battle_def_${sessionId}`)
          .setLabel("Guard")
          .setEmoji(ui.parseEmoji(ui.getEmoji("mod_shield")))
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`card_battle_burst_${sessionId}`)
          .setLabel("🌌 Burst")
          .setStyle(ButtonStyle.Primary)
          .setDisabled(p1Card.energy < 5),
        new ButtonBuilder()
          .setCustomId(`card_battle_forfeit_${sessionId}`)
          .setLabel("Forfeit")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_flag_white")))
          .setStyle(ButtonStyle.Danger),
      );

      const payload = buildContainerV2({
        accentColorHex: "#F9A8D4",
        title: `${ui.getEmoji("arcade_duel")} Duel Kartu Anime: ${interaction.user.username} vs ${p2User.username}`,
        description: `Taruhan: **${bet} Star Fragments** ${ui.getEmoji("ui_glow_star")}\nGiliran: <@${userId}>${p1SynergyText}\n\nPilih aksi serangan atau pertahanan Anda!`,
        footerText: ui.getFooter("core"),
        bannerAttachmentName: attachment?.name,
        files: attachment ? [attachment] : [],
        buttonsRow: actionRow,
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "collection") {
      await interaction.deferReply();
      const cards = await UserCard.findAll({
        where: { userId },
        limit: 20,
        order: [["createdAt", "DESC"]],
      });

      if (cards.length === 0) {
        const emptyState = ui.ux.buildEmptyStatePrompt({
          type: "barter",
          user: interaction.user,
          lang: "id",
          actionCmd: "/card daily",
          ctaLabel: "Buka Kartu Harian",
          ctaEmoji: ui.getEmoji("arcade_hanafuda"),
          ctaCustomId: "card_claim_daily_cta",
        });

        const emptyPayload = buildContainerV2({
          accentColorHex: "#F9A8D4",
          title: emptyState.title,
          description: emptyState.description,
          expression: emptyState.expression,
          buttonsRow: emptyState.buttonsRow,
          footerText: ui.getFooter("core"),
        });

        return interaction.editReply(emptyPayload);
      }

      const lines = cards.map(
        (c) =>
          `• **${c.characterName}** (\`${c.cardCode}\`) - ${ui.getEmoji("ui_glow_star")} \`${c.quality}\` | ${ui.getEmoji("arcade_counting")} \`#${c.printNumber}\` ${c.dyeColor ? `| ${ui.getEmoji("ui_palette")} \`${c.dyeColor}\`` : ""}`,
      );

      const payload = buildContainerV2({
        accentColorHex: "#FFB6C1",
        title: `${ui.getEmoji("arcade_hanafuda")} Koleksi Kartu: ${interaction.user.username}`,
        description: `Total Kartu: **${cards.length} kartu**\n\n${lines.join("\n")}`,
        footerText: ui.getFooter("core"),
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "view") {
      const code = interaction.options.getString("code").trim();
      await interaction.deferReply();

      const card = await UserCard.findOne({
        where: { cardCode: code, userId },
      });
      if (!card) {
        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Kartu Tidak Ditemukan",
            description:
              "Kartu dengan kode tersebut tidak ditemukan di koleksimu.",
            footerText: ui.getFooter("core"),
          }),
        });
      }

      const imgBuffer = await canvasWorkerPool.execute("renderCard", card);
      const attachment = new AttachmentBuilder(imgBuffer, {
        name: `${card.cardCode}.png`,
      });

      const payload = buildContainerV2({
        accentColorHex: card.dyeColor || "#FFB6C1",
        title: `${ui.getEmoji("arcade_hanafuda")} ${card.characterName} (#${card.printNumber})`,
        description: `${ui.getEmoji("ui_glow_star")} **Kondisi:** \`${card.quality}\`\n🏷️ **Kode:** \`${card.cardCode}\`\n${ui.getEmoji("media_tv")} **Serial:** *${card.seriesName}*\n${ui.getEmoji("rpg_moneybag")} **Nilai Lebur:** \`${card.burnValue || 100} Star Fragments\``,
        footerText: ui.getFooter("core"),
        bannerAttachmentName: attachment?.name,
        files: attachment ? [attachment] : [],
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "burn") {
      const code = interaction.options.getString("code").trim();
      await interaction.deferReply();

      const card = await UserCard.findOne({
        where: { cardCode: code, userId },
      });
      if (!card) {
        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Kartu Tidak Ditemukan",
            description: "Kartu tidak ditemukan atau bukan milikmu.",
            footerText: ui.getFooter("core"),
          }),
        });
      }

      const rewardFrag = card.burnValue || 100;
      await card.destroy();
      await cacheManager.incrementUserSurvival(
        userId,
        "starFragments",
        rewardFrag,
      );

      const payload = buildContainerV2({
        accentColorHex: "#E74C3C",
        title: `${ui.getEmoji("ui_fire")} Kartu Berhasil Dibakar`,
        description: `Kartu **${card.characterName}** (\`${card.cardCode}\`) telah dilebur menjadi **+${rewardFrag} Star Fragments** ${ui.getEmoji("ui_glow_star")}`,
        footerText: ui.getFooter("core"),
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "dye") {
      const code = interaction.options.getString("code").trim();
      const hex = interaction.options.getString("hex").trim();
      await interaction.deferReply();

      const card = await UserCard.findOne({
        where: { cardCode: code, userId },
      });
      if (!card) {
        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Kartu Tidak Ditemukan",
            description: "Kartu tidak ditemukan atau bukan milikmu.",
            footerText: ui.getFooter("core"),
          }),
        });
      }

      card.dyeColor = hex;
      await card.save({ fields: ["dyeColor"] });

      const payload = buildContainerV2({
        accentColorHex: hex,
        title: `${ui.getEmoji("ui_palette")} Kartu Berhasil Diwarnai!`,
        description: `Kartu **${card.characterName}** kini memancarkan aura warna \`${hex}\`!`,
        footerText: ui.getFooter("core"),
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "trade") {
      const targetUser = interaction.options.getUser("target");
      const myCardCode = interaction.options.getString("kartuku").trim();
      const targetCardCode = interaction.options.getString("kartu_target")
        ? interaction.options.getString("kartu_target").trim()
        : null;
      const starFragOffer =
        interaction.options.getInteger("star_fragments") || 0;

      if (targetUser.id === userId || targetUser.bot) {
        return interaction.reply({
          ...buildErrorContainerV2({
            title: "Target Barter Tidak Valid",
            description:
              "Kamu tidak dapat melakukan barter dengan dirimu sendiri atau bot.",
          }),
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply();

      // Cek kepemilikan kartu pengirim
      const myCard = await UserCard.findOne({
        where: { cardCode: myCardCode, userId },
      });
      if (!myCard) {
        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Kartu Tidak Ditemukan",
            description: `Kartu dengan kode \`${myCardCode}\` tidak ada di inventory kamu!`,
          }),
        });
      }

      // Cek kepemilikan kartu target jika diisi
      let targetCard = null;
      if (targetCardCode) {
        targetCard = await UserCard.findOne({
          where: { cardCode: targetCardCode, userId: targetUser.id },
        });
        if (!targetCard) {
          return interaction.editReply({
            ...buildErrorContainerV2({
              title: "Kartu Target Tidak Valid",
              description: `Kartu dengan kode \`${targetCardCode}\` tidak ditemukan di koleksi <@${targetUser.id}>!`,
            }),
          });
        }
      }

      // Cek kecukupan star fragments pengirim
      if (starFragOffer > 0) {
        const UserSurvival = require("../../src/models/UserSurvival");
        const surv = await UserSurvival.findOne({ where: { userId } });
        if (!surv || (surv.starFragments || 0) < starFragOffer) {
          return interaction.editReply({
            ...buildErrorContainerV2({
              title: "Star Fragments Tidak Cukup",
              description: `Saldo Star Fragments milikmu tidak mencukupi untuk menawarkan ${starFragOffer} Star Fragments (NSF)!`,
            }),
          });
        }
      }

      const tradeId = crypto.randomBytes(6).toString("hex");
      const tradeSession = {
        tradeId,
        initiatorId: userId,
        targetUserId: targetUser.id,
        initiatorCardCode: myCardCode,
        targetCardCode,
        starFragmentsOffer: starFragOffer,
        createdAt: Date.now(),
      };

      await redisManager.setCache(
        `card:trade:${tradeId}`,
        JSON.stringify(tradeSession),
        120,
      ); // 2 min TTL

      const buttonsRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`card_trade_accept_${tradeId}`)
          .setLabel("Terima Barter")
          .setEmoji(ui.parseEmoji(ui.getEmoji("eco_trade")))
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`card_trade_decline_${tradeId}`)
          .setLabel("Tolak")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cross")))
          .setStyle(ButtonStyle.Secondary),
      );

      const timeline = ui.ux.buildVisualTimeline({
        steps: [
          { label: "Ajukan Tawaran" },
          { label: "Verifikasi Lawan" },
          { label: "Konfirmasi Barter" },
          { label: "Selesai" },
        ],
        currentStepIndex: 1,
        user: interaction.user,
        lang: "id",
      });

      const payload = buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "🎴 Live P2P Card Barter",
        title: "Tawaran Barter Kartu Diajukan!",
        description: `${timeline.timeline}\n*${timeline.message}*\n\n<@${userId}> mengajak <@${targetUser.id}> untuk melakukan pertukaran kartu:\n\n**Tawaran dari <@${userId}>:**\n- ${ui.getEmoji("arcade_hanafuda")} **${myCard.characterName}** (\`${myCard.cardCode}\` - *${myCard.rarity}*)${starFragOffer > 0 ? `\n- ${ui.getEmoji("ui_star")} **+${starFragOffer.toLocaleString()} Star Fragments**` : ""}\n\n**Permintaan Kartu:**\n- ${targetCard ? `${ui.getEmoji("arcade_hanafuda")} **${targetCard.characterName}** (\`${targetCard.cardCode}\` - *${targetCard.rarity}*)` : "*Bebas / Tanpa Kartu Tukar*"}\n\n<@${targetUser.id}>, silakan tekan tombol di bawah untuk menyetujui transaksi barter ini (berlaku 2 menit).`,
        footerText: ui.getFooter("core"),
        buttonsRow,
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "fuse") {
      const mainCardCode = interaction.options.getString("main_card");
      const mat1 = interaction.options.getString("material_1");
      const mat2 = interaction.options.getString("material_2");

      const result = await CardEngine.fuseCards(
        userId,
        mainCardCode,
        mat1,
        mat2,
      );
      if (!result.success) {
        let msg = "Gagal melakukan Card Fusion.";
        if (result.reason === "THREE_CARDS_REQUIRED")
          msg = "Dibutuhkan 3 kartu untuk melakukan fusion!";
        if (result.reason === "DUPLICATE_CODES_SELECTED")
          msg = "Kode kartu yang dipilih tidak boleh sama!";
        if (result.reason === "CARDS_NOT_FOUND_OR_NOT_OWNED")
          msg = "Salah satu atau lebih kartu tidak ditemukan di koleksimu!";

        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Fusion Gagal",
            description: msg,
            footerText: ui.getFooter("core"),
          }),
        });
      }

      const imgBuffer = await canvasWorkerPool.execute(
        "renderCard",
        result.card,
      );
      const attachment = new AttachmentBuilder(imgBuffer, {
        name: "awakened_card.png",
      });

      const payload = buildContainerV2({
        accentColorHex: "#A855F7",
        authorName: "⚡ Card Awakening & Fusion",
        title: `${ui.getEmoji("ai_sparkle")} Kartu Berhasil Dibangkitkan!`,
        description: [
          `Selamat! Kartu **${result.card.characterName}** telah berhasil mencapai status **AWAKENED ${ui.getEmoji("ai_vip_fast")}**!`,
          ``,
          `🏷️ **Kode Kartu:** \`${result.card.cardCode}\``,
          `${ui.getEmoji("ui_star")} **Tingkat Kelangkaan:** \`${result.card.rarity}\``,
          `${ui.getEmoji("ai_sparkle")} **Awakening Level:** \`Tier ${result.card.awakeningLevel}\``,
          `${ui.getEmoji("ui_fire")} **Nilai Jual (Burn):** \`${result.card.burnValue} ${ui.getEmoji("ui_star")}\``,
          ``,
          `-# ${ui.getEmoji("arcade_hanafuda")} Dua kartu bahan telah dikorbankan untuk memperkuat kartu utama ini!`,
        ].join("\n"),
        footerText: ui.getFooter("core"),
        bannerAttachmentName: attachment?.name,
        files: attachment ? [attachment] : [],
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "inscribe") {
      const code = interaction.options.getString("code");
      const text = interaction.options.getString("text");

      const result = await CardEngine.inscribeCard(userId, code, text);
      if (!result.success) {
        let msg = "Gagal mengukir kartu.";
        if (result.reason === "CARD_NOT_FOUND")
          msg = `Kartu dengan kode \`${code}\` tidak ditemukan di koleksimu!`;
        if (result.reason === "INSUFFICIENT_FUNDS")
          msg = `Saldo Star Fragments tidak cukup (Biaya: 100 ${ui.getEmoji("ui_star")})!`;

        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Ukiran Gagal",
            description: msg,
            footerText: ui.getFooter("core"),
          }),
        });
      }

      const imgBuffer = await canvasWorkerPool.execute(
        "renderCard",
        result.card,
      );
      const attachment = new AttachmentBuilder(imgBuffer, {
        name: "inscribed_card.png",
      });

      const payload = buildContainerV2({
        accentColorHex: "#F9A8D4",
        authorName: "✍️ Digital Card Inscription",
        title: `${ui.getEmoji("ai_sparkle")} Ukiran Kartu Berhasil!`,
        description: [
          `Pesan digital telah diukir permanen pada kartu **${result.card.characterName}** (\`${result.card.cardCode}\`)!`,
          ``,
          `${ui.getEmoji("npc_talk")} **Ukiran Pesan:** *"${result.inscription}"*`,
          `${ui.getEmoji("ui_user")} **Pencetak Asli:** <@${userId}>`,
          ``,
          `-# ${ui.getEmoji("ui_idea")} *Ukiran pesan dan tanda tangan ini akan tetap tersimpan saat kartu dibarter via \`/card trade\`!*`,
        ].join("\n"),
        footerText: ui.getFooter("core"),
        bannerAttachmentName: attachment?.name,
        files: attachment ? [attachment] : [],
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "awaken") {
      await interaction.deferReply();
      const card1 = interaction.options.getString("card1");
      const card2 = interaction.options.getString("card2");
      const card3 = interaction.options.getString("card3");

      const result = await CardEngine.awakenCard(userId, card1, card2, card3);
      if (!result.success) {
        let msg = "Gagal melakukan awakening kartu.";
        if (result.reason === "CARD_NOT_FOUND")
          msg = "Salah satu kartu tidak ditemukan atau bukan milikmu!";
        if (result.reason === "DUPLICATE_CODES")
          msg = "Ketiga kode kartu yang dimasukkan harus berbeda!";
        if (result.reason === "CHARACTER_MISMATCH")
          msg = "Ketiga kartu harus merupakan karakter anime yang sama!";

        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Awakening Gagal",
            description: msg,
            footerText: ui.getFooter("core"),
          }),
        });
      }

      const imgBuffer = await canvasWorkerPool.execute(
        "renderCard",
        result.card,
      );
      const attachment = new AttachmentBuilder(imgBuffer, {
        name: "awakened_card.png",
      });

      const payload = buildContainerV2({
        accentColorHex: "#FFD700",
        authorName: "⚡ Celestial Card Fusion & Awakening",
        title: `${ui.getEmoji("ai_sparkle")} Wujud Mythic Awakened Terbuka: ${result.card.characterName}!`,
        description: [
          `Selamat, <@${userId}>! Tiga kartu berhasil disatukan dalam fusi kosmik bintang.`,
          ``,
          `${ui.getEmoji("arcade_hanafuda")} **Kartu Utama:** **${result.card.characterName}** (\`${result.card.cardCode}\`)`,
          `${ui.getEmoji("ui_star")} **Tier Baru:** \`${result.card.rarity}\` (Awakening Level: +${result.card.awakeningLevel})`,
          `${ui.getEmoji("naura_shard")} **Kekuatan Nilai:** Nilai Star Fragments berlipat ganda!`,
          ``,
          `-# ${ui.getEmoji("ui_idea")} *Kartu ini kini memancarkan aura neon keemasan dan siap mendominasi TCG Tower & Battle!*`,
        ].join("\n"),
        footerText: ui.getFooter("core"),
        bannerAttachmentName: attachment?.name,
        files: attachment ? [attachment] : [],
      });

      return interaction.editReply(payload);
    }

    if (subcommand === "frame") {
      await interaction.deferReply();
      const code = interaction.options.getString("code");
      const style = interaction.options.getString("style");

      const result = await CardEngine.setFrameStyle(userId, code, style);
      if (!result.success) {
        let msg = "Gagal menempa bingkai kartu.";
        if (result.reason === "CARD_NOT_FOUND")
          msg = `Kartu dengan kode \`${code}\` tidak ditemukan di koleksimu!`;
        if (result.reason === "INSUFFICIENT_FUNDS")
          msg = `Saldo Star Fragments tidak cukup (Biaya: 150 ${ui.getEmoji("ui_star")})!`;

        return interaction.editReply({
          ...buildErrorContainerV2({
            title: "Tempa Bingkai Gagal",
            description: msg,
            footerText: ui.getFooter("core"),
          }),
        });
      }

      const imgBuffer = await canvasWorkerPool.execute(
        "renderCard",
        result.card,
      );
      const attachment = new AttachmentBuilder(imgBuffer, {
        name: "framed_card.png",
      });

      const styleNames = {
        solar_flare: `${ui.getEmoji("weather_sun")} Solar Flare Gold`,
        cyber_matrix: `${ui.getEmoji("ai_vip_fast")} Cyber Matrix Emerald`,
        prismatic: `${ui.getEmoji("naura_core")} Prismatic Violet`,
      };

      const payload = buildContainerV2({
        accentColorHex: "#06B6D4",
        authorName: "🎨 Holographic Frame Alchemist",
        title: `${ui.getEmoji("ai_sparkle")} Penempaan Bingkai Holografik Berhasil!`,
        description: [
          `Bingkai kartu **${result.card.characterName}** (\`${result.card.cardCode}\`) berhasil ditempa ulang!`,
          ``,
          `${ui.getEmoji("ui_palette")} **Gaya Bingkai:** **${styleNames[style] || style}**`,
          `${ui.getEmoji("ui_star")} **Biaya:** \`150 Star Fragments\``,
          ``,
          `-# ${ui.getEmoji("ui_idea")} *Bingkai holografik ini akan bersinar menyala saat kartu dipamerkan di \`/card view\` atau dipasang di \`/room view\`!*`,
        ].join("\n"),
        footerText: ui.getFooter("core"),
        bannerAttachmentName: attachment?.name,
        files: attachment ? [attachment] : [],
      });

      return interaction.editReply(payload);
    }
  },
};
