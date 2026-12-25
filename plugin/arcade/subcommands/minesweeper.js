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
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

const NUMBER_LABELS = ["0", "1", "2", "3", "4", "5", "6", "7", "8"];

function clampMinesweeperConfig(rawSize, rawBombs) {
  const numericSize = Number.isFinite(Number(rawSize))
    ? Math.trunc(Number(rawSize))
    : 4;
  const size = Math.max(3, Math.min(5, numericSize));
  const totalCells = size * size;
  const defaultBombs = Math.max(2, Math.round(totalCells * 0.2));
  const numericBombs = Number.isFinite(Number(rawBombs))
    ? Math.trunc(Number(rawBombs))
    : defaultBombs;
  const bombs = Math.max(1, Math.min(totalCells - 2, numericBombs));
  return { size, bombs };
}

function createGrid(size, bombs) {
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  let placed = 0;
  while (placed < bombs) {
    const r = Math.floor(Math.random() * size);
    const c = Math.floor(Math.random() * size);
    if (grid[r][c] !== "B") {
      grid[r][c] = "B";
      placed++;
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === "B") continue;
      let count = 0;
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          if (
            r + i >= 0 &&
            r + i < size &&
            c + j >= 0 &&
            c + j < size &&
            grid[r + i][c + j] === "B"
          ) {
            count++;
          }
        }
      }
      grid[r][c] = count;
    }
  }
  return grid;
}

function floodReveal(grid, size, startR, startC, revealed, flagged) {
  const stack = [[startR, startC]];
  while (stack.length > 0) {
    const [r, c] = stack.pop();
    const key = `${r}_${c}`;
    if (revealed.has(key) || flagged.has(key)) continue;
    if (grid[r][c] === "B") continue;
    revealed.add(key);
    if (grid[r][c] === 0) {
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          const nr = r + i;
          const nc = c + j;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            const nKey = `${nr}_${nc}`;
            if (
              !revealed.has(nKey) &&
              !flagged.has(nKey) &&
              grid[nr][nc] !== "B"
            ) {
              stack.push([nr, nc]);
            }
          }
        }
      }
    }
  }
}

module.exports = {
  name: "minesweeper",
  clampMinesweeperConfig,
  createGrid,
  floodReveal,
  async execute(interaction, context) {
    const { user, coinEmoji } = context;
    const rawSize =
      context.ukuran || interaction.options?.getInteger?.("ukuran") || 4;
    const rawBombs =
      context.bom || interaction.options?.getInteger?.("bom") || null;
    const { size, bombs } = clampMinesweeperConfig(rawSize, rawBombs);

    const gameId = genGameId("minesweeper", user.id);
    setState(gameId, States.WAITING_INPUT);

    const grid = createGrid(size, bombs);
    const revealed = new Set();
    const flagged = new Set();
    let flagMode = false;
    let finished = false;
    const safeTotal = size * size - bombs;

    const revealAll = () => {
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) revealed.add(`${r}_${c}`);
      }
    };

    const checkWin = () => {
      let safeRevealed = 0;
      for (const key of revealed) {
        const [r, c] = key.split("_").map(Number);
        if (grid[r][c] !== "B") safeRevealed++;
      }
      return safeRevealed >= safeTotal;
    };

    const buildBoard = (disabled) => {
      const rows = [];
      for (let r = 0; r < size; r++) {
        const row = new ActionRowBuilder();
        for (let c = 0; c < size; c++) {
          const key = `${r}_${c}`;
          const isRevealed = revealed.has(key);
          const isFlagged = flagged.has(key);
          const btn = new ButtonBuilder()
            .setCustomId(cid(gameId, `cell_${r}_${c}`))
            .setDisabled(disabled || (isRevealed && !flagMode));

          if (isFlagged && !isRevealed) {
            btn
              .setEmoji(ui.parseEmoji(ui.getEmoji("flag_flag")))
              .setStyle(ButtonStyle.Danger);
          } else if (isRevealed) {
            const cell = grid[r][c];
            if (cell === "B") {
              btn
                .setEmoji(ui.parseEmoji(ui.getEmoji("bomb")))
                .setStyle(ButtonStyle.Danger);
            } else if (cell === 0) {
              btn
                .setLabel(".")
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(true);
            } else {
              btn
                .setLabel(NUMBER_LABELS[cell])
                .setStyle(ButtonStyle.Primary)
                .setDisabled(true);
            }
          } else {
            btn.setLabel("?").setStyle(ButtonStyle.Secondary);
          }
          row.addComponents(btn);
        }
        rows.push(row);
      }

      // Discord API allows max 5 ActionRows per message:
      // Add toggle/surrender row only for size <= 4; finished states replace controls with end row.
      if (!disabled && size <= 4) {
        rows.push(
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(cid(gameId, "ms_mode"))
              .setLabel(flagMode ? "Mode: Bendera" : "Mode: Gali")
              .setEmoji(
                ui.parseEmoji(ui.getEmoji(flagMode ? "flag_flag" : "search")),
              )
              .setStyle(flagMode ? ButtonStyle.Danger : ButtonStyle.Success),
            new ButtonBuilder()
              .setCustomId(cid(gameId, "ms_quit"))
              .setLabel("Menyerah")
              .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cross")))
              .setStyle(ButtonStyle.Secondary),
          ),
        );
      }
      return rows;
    };

    const statusLine = () => {
      const modeText =
        size <= 4
          ? flagMode
            ? `${ui.getEmoji("flag_flag")} Mode **Bendera** (klik sel untuk tandai/hapus bendera)`
            : `${ui.getEmoji("search")} Mode **Gali** (klik sel untuk membuka)`
          : `${ui.getEmoji("search")} Mode **Gali** (Papan 5x5 penuh batas tombol Discord)`;
      return [
        `Papan: \`${size}x${size}\` | Ranjau: **${bombs}** ${ui.getEmoji("bomb")} | Bendera: **${flagged.size}** ${ui.getEmoji("flag_flag")} | Terbuka: \`${revealed.size}/${safeTotal}\``,
        modeText,
      ].join("\n");
    };

    await interaction.editReply(
      buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "Naura Arcade - Minesweeper",
        title: `${ui.getEmoji("bomb")} Minesweeper (${size}x${size})`,
        description: statusLine(),
        buttonsRow: buildBoard(false),
        footerText: ui.getFooter("core"),
      }),
    );

    const message = await interaction.fetchReply();
    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 120000,
    });

    collector.on("collect", async (i) => {
      if (finished) return;
      if (i.user.id !== user.id) return ui.sendError(i, "err_sys_9", true);
      const parsed = parseCid(i.customId);
      if (!parsed || parsed.gameId !== gameId) {
        return ui.sendError(i, "err_sys_9", true);
      }

      if (parsed.action === "ms_mode") {
        flagMode = !flagMode;
        await i.update(
          buildContainerV2({
            accentColorHex: flagMode ? "#F59E0B" : "#38BDF8",
            authorName: "Naura Arcade - Minesweeper",
            title: `${ui.getEmoji("bomb")} Minesweeper (${size}x${size})`,
            description: statusLine(),
            buttonsRow: buildBoard(false),
            footerText: ui.getFooter("core"),
          }),
        );
        return;
      }

      if (parsed.action === "ms_quit") {
        finished = true;
        setState(gameId, States.FINISHED);
        revealAll();
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "minesweeper", "loss"),
        );
        const rows = [...buildBoard(true)];
        if (rows.length < 5) rows.push(buildArcadeEndRow("minesweeper"));
        await i.update(
          buildContainerV2({
            accentColorHex: "#F59E0B",
            authorName: "Naura Arcade - Minesweeper",
            title: `${ui.getEmoji("ui_cross")} Permainan Dihentikan`,
            description: "Kamu menyerah dan semua lokasi ranjau dibuka.",
            buttonsRow: rows,
            footerText: ui.getFooter("core"),
          }),
        );
        collector.stop("quit");
        return;
      }

      if (!parsed.action.startsWith("cell_")) return;
      const [, rs, cs] = parsed.action.split("_");
      const r = parseInt(rs, 10);
      const c = parseInt(cs, 10);
      const key = `${r}_${c}`;

      if (flagMode) {
        if (revealed.has(key)) return i.deferUpdate().catch(() => {});
        if (flagged.has(key)) flagged.delete(key);
        else flagged.add(key);
        await i.update(
          buildContainerV2({
            accentColorHex: "#F59E0B",
            authorName: "Naura Arcade - Minesweeper",
            title: `${ui.getEmoji("bomb")} Minesweeper (${size}x${size})`,
            description: statusLine(),
            buttonsRow: buildBoard(false),
            footerText: ui.getFooter("core"),
          }),
        );
        return;
      }

      if (flagged.has(key) || revealed.has(key)) {
        return i.deferUpdate().catch(() => {});
      }

      if (grid[r][c] === "B") {
        finished = true;
        setState(gameId, States.FINISHED);
        revealAll();
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "minesweeper", "loss"),
        );
        const rows =
          size <= 4
            ? [...buildBoard(true), buildArcadeEndRow("minesweeper")]
            : [buildArcadeEndRow("minesweeper")];
        await i.update(
          buildContainerV2({
            accentColorHex: "#EF4444",
            authorName: "Naura Arcade - Minesweeper",
            expression: "sad",
            title: `${ui.getEmoji("bomb")} BOOM! Kamu Menginjak Ranjau!`,
            description:
              size <= 4
                ? "Semua lokasi ranjau kini ditampilkan. Coba lagi ya!"
                : "Kamu menginjak ranjau pada papan 5x5. Coba lagi di ronde berikutnya!",
            buttonsRow: rows,
            footerText: ui.getFooter("core"),
          }),
        );
        collector.stop("lose");
        return;
      }

      floodReveal(grid, size, r, c, revealed, flagged);

      if (checkWin()) {
        finished = true;
        setState(gameId, States.FINISHED);
        revealAll();
        const rewardMp = ArcadeEngine.getConfig("minesweeper").win;
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "minesweeper", "win"),
        );
        const rows =
          size <= 4
            ? [...buildBoard(true), buildArcadeEndRow("minesweeper")]
            : [buildArcadeEndRow("minesweeper")];
        await i.update(
          buildContainerV2({
            accentColorHex: "#22C55E",
            authorName: "Naura Arcade - Minesweeper",
            expression: "cheers",
            title: `${ui.getEmoji("ui_party")} SELAMAT! Semua Area Aman!`,
            description: `Kamu berhasil membersihkan seluruh papan \`${size}x${size}\` tanpa meledakkan ranjau!\n\n> ${ui.getEmoji("ui_gift")} **Hadiah:** **+${rewardMp}** ${coinEmoji}`,
            buttonsRow: rows,
            footerText: ui.getFooter("core"),
          }),
        );
        collector.stop("win");
        return;
      }

      await i.update(
        buildContainerV2({
          accentColorHex: "#38BDF8",
          authorName: "Naura Arcade - Minesweeper",
          title: `${ui.getEmoji("bomb")} Minesweeper (${size}x${size})`,
          description: statusLine(),
          buttonsRow: buildBoard(false),
          footerText: ui.getFooter("core"),
        }),
      );
    });

    collector.on("end", async (_collected, reason) => {
      if (reason === "time" && !finished) {
        finished = true;
        setState(gameId, States.EXPIRED);
        await rewardOnce(gameId, () =>
          ArcadeEngine.postGame(user.id, "minesweeper", "loss"),
        );
        const rows =
          size <= 4
            ? [...buildBoard(true), buildArcadeEndRow("minesweeper")]
            : [buildArcadeEndRow("minesweeper")];
        await interaction
          .editReply(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "Naura Arcade - Minesweeper",
              title: `${ui.getEmoji("ui_alarm")} WAKTU HABIS!`,
              description: "Waktu bermain Minesweeper telah habis.",
              buttonsRow: rows,
              footerText: ui.getFooter("core"),
            }),
          )
          .catch(() => {});
      }
    });
  },
};
