import { initRpsPractice } from "../arcadePractice.js";
import { initMemoryPractice } from "../memoryPractice.js";

const webPracticeGames = new Set(["rps", "memory"]);

const categories = {
  classic: ["typerace", "akinator", "tod"],
  card: ["blackjack"],
  word: ["hangman", "wordle", "tebakkata", "tebakgambar", "tts"],
  puzzle: ["memory", "minesweeper"],
  edu: [
    "trivia",
    "math",
    "edu_peta",
    "edu_belanja",
    "edu_sukukata",
    "edu_flagrush",
  ],
  pvp: ["tictactoe", "rps", "duel"],
};
const categoryLabels = {
  classic: "Klasik",
  card: "Kartu",
  word: "Kata",
  puzzle: "Puzzle",
  edu: "Edukasi",
  pvp: "PvP",
};

export function normalizeArcadeCatalog(catalog, config = {}) {
  const entries = Array.isArray(catalog)
    ? catalog.map((entry) => [entry?.id, entry])
    : Object.entries(catalog || {});

  return entries.flatMap(([id, entry]) => {
    const name = entry?.label || entry?.name;
    if (
      typeof id !== "string" ||
      id === "leaderboard" ||
      typeof name !== "string"
    )
      return [];
    const category =
      Object.keys(categories).find((key) => categories[key].includes(id)) ||
      "classic";
    return [
      {
        id,
        name,
        category,
        description: entry.desc || entry.description || "",
        emoji: entry.emoji || "",
        fee: Number.isFinite(config[id]?.fee) ? config[id].fee : null,
        win: Number.isFinite(config[id]?.win) ? config[id].win : null,
      },
    ];
  });
}

const number = new Intl.NumberFormat("id-ID");
const points = (value) =>
  Number.isFinite(value) ? number.format(value) + " MP" : "-";

function textElement(tag, content, className) {
  const element = document.createElement(tag);
  element.textContent = content;
  if (className) element.className = className;
  return element;
}

async function readArcade(path) {
  const response = await fetch("/api/arcade/" + path);
  if (!response.ok) throw new Error("Arcade unavailable");
  const data = await response.json();
  if (!data.success) throw new Error("Arcade unavailable");
  return data;
}

class ArcadePage {
  constructor() {
    this.games = [];
    this.category = "all";
    this.grid = document.getElementById("arcadeGameGrid");
    this.detail = document.getElementById("arcadeGameDetail");
    this.search = document.getElementById("arcadeGameSearch");
    this.sort = document.getElementById("arcadeSortSelect");
    this.tabs = Array.from(document.querySelectorAll(".arcade-cat-btn"));

    this.search.addEventListener("input", () => this.renderGames());
    this.sort.addEventListener("change", () => this.renderGames());
    this.tabs.forEach((button) =>
      button.addEventListener("click", () => {
        this.category = button.dataset.cat;
        for (const tab of this.tabs) {
          const active = tab === button;
          tab.setAttribute("aria-pressed", String(active));
          tab.classList.toggle("btn-primary", active);
          tab.classList.toggle("btn-ghost", !active);
        }
        this.renderGames();
      }),
    );
    document
      .getElementById("arcadeBtnCloseDetail")
      .addEventListener("click", () => {
        this.detail.hidden = true;
        if (this.opener?.isConnected) this.opener.focus();
      });

    this.loadGames();
    this.loadBalance();
    this.loadLeaderboard();
  }

  async loadGames() {
    try {
      const data = await readArcade("games");
      this.games = normalizeArcadeCatalog(data.games, data.config);
      this.renderGames();
    } catch {
      this.grid.replaceChildren(
        textElement(
          "p",
          "Katalog Arcade belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.",
          "arcade-grid-message",
        ),
      );
    }
  }

  renderGames() {
    const query = this.search.value.trim().toLocaleLowerCase("id");
    const games = this.games.filter(
      (game) =>
        (this.category === "all" || this.category === game.category) &&
        (game.name + " " + game.description)
          .toLocaleLowerCase("id")
          .includes(query),
    );
    if (this.sort.value === "name")
      games.sort((a, b) => a.name.localeCompare(b.name, "id"));
    if (!games.length) {
      this.grid.replaceChildren(
        textElement(
          "p",
          "Tidak ada permainan yang cocok.",
          "arcade-grid-message",
        ),
      );
      return;
    }
    this.grid.replaceChildren(
      ...games.map((game) => {
        const card = document.createElement("article");
        card.className = "card game-card arcade-catalog-card";
        card.setAttribute("role", "listitem");
        const artwork = textElement("div", game.emoji, "arcade-catalog-art");
        artwork.setAttribute("aria-hidden", "true");
        const title = textElement("h3", game.name);
        const description = textElement("p", game.description);
        const platform = webPracticeGames.has(game.id)
          ? "Web dan Discord"
          : "Discord";
        const badge = textElement(
          "span",
          categoryLabels[game.category] + " · " + platform,
          "badge badge-neutral",
        );
        const open = textElement(
          "button",
          "Lihat detail",
          "btn btn-primary btn-sm",
        );
        open.type = "button";
        open.setAttribute("aria-label", "Lihat detail " + game.name);
        open.addEventListener("click", () => this.showGameDetail(game, open));
        const footer = document.createElement("div");
        footer.className = "arcade-catalog-actions";
        footer.append(badge, open);
        card.append(artwork, title, description, footer);
        return card;
      }),
    );
  }

  showGameDetail(game, opener) {
    this.opener = opener;
    document.getElementById("arcadeDetailName").textContent = game.name;
    document.getElementById("arcadeDetailDesc").textContent = game.description;
    document.getElementById("arcadeDetailFee").textContent = points(game.fee);
    document.getElementById("arcadeDetailWinReward").textContent = points(
      game.win,
    );
    document.getElementById("arcadeDetailType").textContent =
      categoryLabels[game.category];
    document.getElementById("arcadeDetailArtwork").textContent = game.emoji;
    document.getElementById("arcadeDetailGame").textContent = game.id;
    const practiceLink = document.getElementById("arcadePracticeLink");
    practiceLink.hidden = !webPracticeGames.has(game.id);
    if (!practiceLink.hidden) practiceLink.href = "#" + game.id;
    this.detail.hidden = false;
    document.getElementById("arcadeDetailTitle").focus({ preventScroll: true });
    this.detail.scrollIntoView({ block: "start" });
  }

  async loadBalance() {
    try {
      const data = await readArcade("balance");
      if (!data.isGuest && Number.isFinite(data.balanceMP)) {
        document.getElementById("arcadeMPAmount").textContent = number.format(
          data.balanceMP,
        );
      }
    } catch {
      // Tanda kosong tetap ditampilkan bila saldo tidak tersedia.
    }
  }

  async loadLeaderboard() {
    const tbody = document.getElementById("arcadeLeaderboardBody");
    let standings;
    let emptyMessage = "Belum ada peringkat MP yang tersedia.";
    try {
      const data = await readArcade("mp-leaderboard");
      standings = data.leaderboard;
    } catch {
      emptyMessage = "Peringkat MP belum bisa dimuat.";
    }
    if (!Array.isArray(standings) || !standings.length) {
      const row = tbody.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 3;
      cell.textContent = emptyMessage;
      tbody.replaceChildren(row);
      return;
    }
    tbody.replaceChildren(
      ...standings.map((entry, i) => {
        const row = document.createElement("tr");
        const label =
          typeof entry.userId === "string"
            ? "Pemain · " + entry.userId.slice(-4)
            : "Pemain";
        row.append(
          textElement("td", String(i + 1)),
          textElement("td", label),
          textElement("td", points(entry.mp)),
        );
        return row;
      }),
    );
  }
}

if (typeof document !== "undefined") {
  const boot = () => {
    initRpsPractice(document.getElementById("rps"));
    initMemoryPractice(document.getElementById("memory"));
    window.arcadePage = new ArcadePage();
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
}
