"use strict";

const { MessageFlags } = require("discord.js");
const typeRaceEngine = require("../../services/typeRaceEngine");
const ui = require("../../config/ui");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");

module.exports = [
  {
    prefix: "typerace_start_",
    label: "typerace-start-button",
    defer: false,
    async handler(interaction) {
      const raceId = interaction.customId.replace("typerace_start_", "");
      typeRaceEngine.deleteRaceSession(raceId);

      return interaction.reply({
        ...buildContainerV2({
          accentColorHex: "#F59E0B",
          authorName: "TypeRacer Speed Arena",
          title: `${ui.getEmoji("ui_info")} Format TypeRacer Diperbarui`,
          description:
            "TypeRacer kini memakai **gambar Canvas anti copy-paste** dan pengetikan langsung di chat agar teks selalu terbaca utuh di HP maupun PC.\n\nSilakan mulai ronde baru melalui `/arcade play game:typerace`!",
          footerText: ui.getFooter("core"),
        }),
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
      });
    },
  },
];
