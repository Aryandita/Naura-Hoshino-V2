"use strict";

// Discord menghitung nilai terpanjang dari setiap field dan lokalnya.
function longest(value, localizations) {
  return Math.max(
    0,
    ...[value, ...Object.values(localizations || {})]
      .filter((v) => typeof v === "string")
      .map((v) => [...v].length),
  );
}

function commandCharacterCount(command) {
  let total =
    longest(command.name, command.name_localizations) +
    longest(command.description, command.description_localizations);
  for (const choice of command.choices || []) {
    total += longest(choice.name, choice.name_localizations);
    if (typeof choice.value === "string") total += [...choice.value].length;
  }
  for (const option of command.options || [])
    total += commandCharacterCount(option);
  return total;
}

module.exports = commandCharacterCount;
