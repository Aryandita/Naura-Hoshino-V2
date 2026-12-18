"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  attachAutoDelete,
  adaptSurvivalInteraction,
  scheduleAutoDelete,
  cancelAutoDelete,
} = require("../src/survival/helpers/survivalContext");

function createStubInteraction(subcommand, messageObj) {
  let deleted = false;
  const interaction = {
    guildId: "1453217350257082370",
    ephemeral: false,
    deferred: false,
    replied: false,
    localeLang: "id",
    message: messageObj,
    options: {
      getSubcommand: () => subcommand,
    },
    reply: async () => messageObj,
    editReply: async () => messageObj,
    deleteReply: async () => {
      deleted = true;
    },
    isChatInputCommand: () => true,
  };
  return { interaction, wasDeleted: () => deleted };
}

test("attachAutoDelete mengecualikan subcommand story dan membatalkan timer yang ada", async () => {
  const msgId = "story_exempt_msg_1";
  let preExistingFired = false;
  scheduleAutoDelete(
    msgId,
    () => {
      preExistingFired = true;
    },
    30,
  );

  const messageObj = { id: msgId };
  const { interaction, wasDeleted } = createStubInteraction(
    "story",
    messageObj,
  );
  attachAutoDelete(interaction);

  await interaction.editReply({ content: "Story Hub" });
  await new Promise((resolve) => setTimeout(resolve, 60));

  assert.equal(preExistingFired, false);
  assert.equal(wasDeleted(), false);
  assert.equal(cancelAutoDelete(msgId), false);
});

test("adaptSurvivalInteraction ke aksi story membatalkan timer auto-delete pesan sebelumnya", async () => {
  const msgId = "story_switch_msg_2";
  let timerFired = false;
  scheduleAutoDelete(
    msgId,
    () => {
      timerFired = true;
    },
    30,
  );

  const { interaction } = createStubInteraction("info", { id: msgId });
  adaptSurvivalInteraction(interaction, "info");
  adaptSurvivalInteraction(interaction, "story");

  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(timerFired, false);
});

test("cancelAutoDelete membatalkan penghapusan terjadwal untuk subcommand survival reguler", async () => {
  const msgId = "regular_info_msg_3";
  let timerFired = false;
  scheduleAutoDelete(
    msgId,
    () => {
      timerFired = true;
    },
    30,
  );

  assert.equal(cancelAutoDelete(msgId), true);
  assert.equal(cancelAutoDelete(msgId), false);
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(timerFired, false);
});
