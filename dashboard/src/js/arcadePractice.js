const beats = { rock: "scissors", paper: "rock", scissors: "paper" };
const choices = Object.keys(beats);
const results = {
  win: "Kamu menang!",
  draw: "Seri!",
  loss: "Naura menang!",
};

export function resolveRpsRound(player, naura) {
  if (player === naura) return "draw";
  return beats[player] === naura ? "win" : "loss";
}

export function initRpsPractice(panel) {
  const fieldset = panel.querySelector("fieldset");
  const status = panel.querySelector("[data-round-status]");
  const reset = panel.querySelector("[data-reset-score]");
  const buttons = Array.from(panel.querySelectorAll("[data-rps-choice]"));
  const labels = Object.fromEntries(
    buttons.map((button) => [
      button.dataset.rpsChoice,
      button.querySelector("[data-choice-label]").textContent,
    ]),
  );
  const counters = Object.fromEntries(
    Array.from(panel.querySelectorAll("[data-rps-score]"), (counter) => [
      counter.dataset.rpsScore,
      counter,
    ]),
  );
  const score = { win: 0, draw: 0, loss: 0 };
  const prompt = status.textContent;

  for (const button of buttons) {
    button.addEventListener("click", () => {
      const player = button.dataset.rpsChoice;
      const naura = choices[Math.floor(Math.random() * choices.length)];
      const result = resolveRpsRound(player, naura);
      score[result] += 1;
      counters[result].textContent = String(score[result]);
      const round = score.win + score.draw + score.loss;
      status.textContent = `Ronde ${round}. ${results[result]} Kamu memilih ${labels[player]}. Naura memilih ${labels[naura]}.`;
    });
  }

  reset.addEventListener("click", () => {
    for (const result of Object.keys(score)) {
      score[result] = 0;
      counters[result].textContent = "0";
    }
    status.textContent = "Skor direset. " + prompt;
  });

  fieldset.disabled = false;
}
