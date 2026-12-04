const symbols = [
  { icon: "🌙", label: "Bulan" },
  { icon: "⭐", label: "Bintang" },
  { icon: "🪐", label: "Planet" },
  { icon: "☄️", label: "Komet" },
  { icon: "🚀", label: "Roket" },
  { icon: "🛰️", label: "Satelit" },
];

export function shuffleMemoryDeck(random = Math.random) {
  const deck = [...symbols.keys(), ...symbols.keys()];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function createMemoryRound(deck = shuffleMemoryDeck()) {
  const matched = new Set();
  let first = null;
  let missed = [];
  let attempts = 0;

  return {
    get score() {
      return { attempts, pairs: matched.size / 2, total: deck.length / 2 };
    },
    card(index) {
      if (matched.has(index)) return "matched";
      if (index === first || missed.includes(index)) return "open";
      return "covered";
    },
    pick(index) {
      if (matched.has(index) || index === first) return null;
      missed = [];
      if (first === null) {
        first = index;
        return "first";
      }
      const previous = first;
      first = null;
      attempts += 1;
      if (deck[previous] !== deck[index]) {
        missed = [previous, index];
        return "miss";
      }
      matched.add(previous);
      matched.add(index);
      return matched.size === deck.length ? "complete" : "match";
    },
  };
}

export function initMemoryPractice(panel) {
  const board = panel.querySelector("[data-memory-board]");
  const status = panel.querySelector("[data-memory-status]");
  const pairs = panel.querySelector("[data-memory-pairs]");
  const attempts = panel.querySelector("[data-memory-attempts]");
  const reset = panel.querySelector("[data-memory-reset]");
  const prompt = status.textContent;
  let deck = shuffleMemoryDeck();
  let round = createMemoryRound(deck);

  const buttons = deck.map((_, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-ghost arcade-memory-tile";
    button.addEventListener("click", () => {
      const outcome = round.pick(index);
      if (!outcome) return;
      render();
      const label = symbols[deck[index]].label;
      const { attempts: count } = round.score;
      switch (outcome) {
        case "first":
          status.textContent = label + ". Buka satu kartu lagi.";
          break;
        case "miss":
          status.textContent =
            label +
            ". Belum cocok. Pilihan berikutnya menutup kedua kartu tadi.";
          break;
        case "match":
          status.textContent =
            "Pasangan " + label + " cocok. Pilih kartu berikutnya.";
          break;
        case "complete":
          status.textContent = `Semua pasangan ditemukan dalam ${count} percobaan!`;
          break;
      }
    });
    return button;
  });

  function render() {
    for (const [index, button] of buttons.entries()) {
      const state = round.card(index);
      const position = index + 1;
      const { icon, label } = symbols[deck[index]];
      const description = {
        covered: "tertutup",
        open: label,
        matched: label + ", sudah cocok",
      };
      button.dataset.state = state;
      button.textContent = state === "covered" ? String(position) : icon;
      button.setAttribute(
        "aria-label",
        `Kartu ${position}, ${description[state]}`,
      );
      button.setAttribute("aria-disabled", String(state === "matched"));
    }
    const score = round.score;
    pairs.textContent = `${score.pairs}/${score.total}`;
    attempts.textContent = String(score.attempts);
  }

  reset.addEventListener("click", () => {
    deck = shuffleMemoryDeck();
    round = createMemoryRound(deck);
    render();
    status.textContent = "Papan diacak ulang. " + prompt;
  });

  board.replaceChildren(...buttons);
  render();
  reset.disabled = false;
}
