"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildMockInteraction } = require("./prefixCommand");
const msg = {
  author: {},
  mentions: {
    users: { first: () => null },
    channels: { first: () => null },
    roles: { first: () => null },
  },
  attachments: { first: () => null },
  channel: {},
};
test("prefix mempertahankan kata judul yang menyerupai nama subcommand", () => {
  const cmd = {
    data: {
      name: "anime",
      options: [{ type: 3, name: "judul", required: true }],
    },
  };
  const interaction = buildMockInteraction(
    msg,
    {},
    cmd,
    "anime",
    ["anime", "movie"],
    null,
  );
  assert.equal(interaction.options.getString("judul"), "anime movie");
  assert.equal(
    buildMockInteraction(msg, {}, cmd, "anime", [], null).options.getString(
      "judul",
    ),
    null,
  );
});
test("prefix tetap mengenali subcommand terdaftar", () => {
  const cmd = {
    data: {
      name: "music",
      options: [
        { type: 1, name: "play", options: [{ type: 3, name: "query" }] },
      ],
    },
  };
  const interaction = buildMockInteraction(
    msg,
    {},
    cmd,
    "music",
    ["p", "Diri", "Tulus"],
    null,
  );
  assert.equal(interaction.options.getSubcommand(), "play");
  assert.equal(interaction.options.getString("query"), "Diri Tulus");
});
