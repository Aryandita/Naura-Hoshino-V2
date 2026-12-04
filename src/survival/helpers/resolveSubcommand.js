"use strict";

const fs = require("node:fs");
const path = require("node:path");

const directory = path.resolve(
  __dirname,
  "../../../plugin/survival/subcommands",
);
const files = new Map();
for (const file of fs.readdirSync(directory)) {
  if (file.endsWith(".js") && !file.endsWith(".test.js")) {
    files.set(path.basename(file, ".js").toLowerCase(), file);
  }
}

module.exports = function resolveSubcommand(name) {
  const file = files.get(name?.toLowerCase());
  if (!file) return null;
  const command = require(path.join(directory, file));
  return typeof command.execute === "function" ? command : null;
};
