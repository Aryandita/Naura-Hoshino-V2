"use strict";

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require("discord.js");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const { buildArcadeEndRow } = require("../helpers/minigameShared");
const {
  genGameId,
  cid,
  parseCid,
  setState,
  States,
  rewardOnce,
  tryReset,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

// Pure object custom emoji keys (no Naura face emojis allowed on buttons)
const MEMORY_SYMBOL_KEYS = [
  "food",
  "rpg_paw",
  "rpg_scroll",
  "ui_crown",
  "arcade_target",
  "ui_rocket",
];

module.exports = {
  name: "memory",
  MEMORY_SYMBOL_KEYS,
  async execute(interaction, context) {
    const { user, coinEmoji } = context;
    const gameId = genGameId("memory", user.id);
    setState(gameId, States.WAITING_INPUT);

    const deck = [...MEMORY_SYMBOL_KEYS, ...MEMORY_SYMBOL_KEYS].sort(
      () => Math.random() - 0.5,
    );
    let flipped = [];
    const matched = [];
    let attempts = 0;
    let finished = false;
    const totalPairs = MEMORY_SYMBOL_KEYS.length;

    const buildMemoryBoard = (disableAll) => {
      const rows = [];
      for (let i = 0; i < 3; i++) {
        const row = new ActionRowBuilder();
        for (let j = 0; j < 4; j++) {
          const idx = i * 4 + j;
          const isMatched = matched.includes(idx);
          const isFlipped = flipped.includes(idx) || isMatched;
          const btn = new ButtonBuilder()
            .setCustomId(cid(gameId, `mem_${idx}`))
            .setStyle(
              isMatched
                ? ButtonStyle.Success
                : isFlipped
                  ? ButtonStyle.Primary
                  : ButtonStyle.Secondary,
            )
            .setDisabled(disableAll || isFlipped);

          if (isFlipped) {
            const parsedEmoji = ui.parseEmoji(ui.getEmoji(deck[idx]));
            if (parsedEmoji) btn.setEmoji(parsedEmoji);
            else btn.setLabel(deck[idx].toUpperCase());
          } else {
            btn.setLabel("?");
          }
          row.addComponents(btn);
        }
        rows.push(row);
      }
      return rows;
    };

    const renderMemory = (
      desc,
      disabled,
      includeEndRow = false,
      color = null,
    ) => {
      const rows = buildMemoryBoard(disabled);
      if (includeEndRow) rows.push(buildArcadeEndRow("memory"));
      return buildContainerV2({
        accentColorHex: color || ui.getColor("primary") || "#38BDF8",
        authorName: "Naura Arcade - Memory Match",
        title: `${ui.getEmoji("arcade")} Memory Match`,
        description: desc,
        buttonsRow: rows,
        footerText: ui.getFooter("core"),
      });
    };

    await interaction.editReply(
      renderMemory(
        `Cocokkan **${totalPairs} pasangan** ikon tersembunyi!\n` +
          `Pasangan: \`0/${totalPairs}\` | Percobaan: **0**`,
        false,
      ),
    );

    const message = await interaction.fetchReply();
    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 90000,
    });

    collector.on("collect", async (i) => {
      if (finished) return;
      if (i.user.id !== user.id) return ui.sendError(i, "err_sys_9", true);
      const parsed = parseCid(i.customId);
      if (!parsed || parsed.gameId !== gameId) {
        return ui.sendError(i, "err_sys_9", true);
      }
      const idx = parseInt(parsed.action.split("_")[1], 10);
      if (flipped.includes(idx) || matched.includes(idx)) return;
      flipped.push(idx);

      if (flipped.length === 2) {
        attempts++;
        const [first, second] = flipped;
        const isPair = deck[first] === deck[second];
        await i.update(
          renderMemory(
            `Pasangan: \`${Math.floor(matched.length / 2)}/${totalPairs}\` | Percobaan: **${attempts}**` +
              (isPair
                ? `\n${ui.getEmoji("ui_check")} Cocok!`
                : "\nBelum cocok, diingat ya..."),
            true,
          ),
        );
        if (isPair) matched.push(first, second);

        setTimeout(async () => {
          if (finished) return;
          flipped = [];
          const pairsFound = Math.floor(matched.length / 2);
          if (pairsFound === totalPairs) {
            finished = true;
            setState(gameId, States.FINISHED);
            const rewardMp = ArcadeEngine.getConfig("memory").win;
            await rewardOnce(gameId, () =>
              ArcadeEngine.postGame(user.id, "memory", "win"),
            );
            await interaction
              .editReply(
                renderMemory(
                  `${ui.getEmoji("ui_party")} Berhasil mencocokkan semua **${totalPairs} pasangan** dalam **${attempts}** percobaan!\n\n` +
                    `> ${ui.getEmoji("ui_gift")} **Hadiah:** **+${rewardMp}** ${coinEmoji}`,
                  true,
                  true,
                  "#22C55E",
                ),
              )
              .catch(() => {});
            collector.stop("win");
          } else {
            await interaction
              .editReply(
                renderMemory(
                  `Cocokkan **${totalPairs} pasangan** ikon tersembunyi!\n` +
                    `Pasangan: \`${pairsFound}/${totalPairs}\` | Percobaan: **${attempts}**`,
                  false,
                ),
              )
              .catch(() => {});
            tryReset(collector, gameId);
          }
        }, 1200);
      } else {
        await i.update(
          renderMemory(
            `Pasangan: \`${Math.floor(matched.length / 2)}/${totalPairs}\` | Percobaan: **${attempts}**\nPilih kartu kedua!`,
            false,
          ),
        );
      }
    });

    collector.on("end", async (_collected, reason) => {
      if (reason === "time" && !finished) {
        finished = true;
        setState(gameId, States.EXPIRED);
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "memory", "loss"),
        );
        await interaction
          .editReply(
            renderMemory(
              `${ui.getEmoji("ui_alarm")} Waktu habis! Kamu berhasil menemukan \`${Math.floor(matched.length / 2)}/${totalPairs}\` pasangan.`,
              true,
              true,
              "#F59E0B",
            ),
          )
          .catch(() => {});
      }
    });
  },
};
