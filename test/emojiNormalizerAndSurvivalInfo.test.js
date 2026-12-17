"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
} = require("discord.js");
const {
  resolveComponentCustomEmoji,
  normalizeComponentRowEmojis,
  UNICODE_TO_CUSTOM_KEY,
} = require("../src/utils/containerEmojiNormalizer");
const { buildContainerV2 } = require("../src/utils/NauraContainerBuilder");
const { customEmojis } = require("../src/config/ui/customEmojis");

const FACE_EXPRESSION_IDS = new Set(
  [
    "naura_happy",
    "naura_thinking",
    "naura_cry",
    "naura_angry",
    "naura_shy",
    "naura_sleepy",
    "naura_shocked",
    "naura_eat",
    "naura_cheers",
    "naura_chirping",
    "naura_annoy",
    "naura_blow_kiss",
    "naura_akward",
    "naura_confused",
    "naura_hmph",
    "naura_impressed",
    "naura_read",
  ]
    .map((key) => String(customEmojis[key] || "").match(/(\d{17,20})>/)?.[1])
    .filter(Boolean),
);

describe("Fase 1: Component Emoji Normalization & Survival Info Layout", () => {
  it("resolveComponentCustomEmoji meng-upgrade Unicode ke custom emoji tanpa pernah memakai wajah Naura", () => {
    const shop = resolveComponentCustomEmoji("🏪");
    assert.ok(shop && shop.id);
    assert.equal(shop.name, "rpg_market_stall");

    const basket = resolveComponentCustomEmoji("🧺");
    assert.ok(basket && basket.id);
    assert.equal(basket.name, "rpg_basket");

    const compass = resolveComponentCustomEmoji("🧭");
    assert.ok(compass && compass.id);
    assert.equal(compass.name, "ui_compass");

    const rest = resolveComponentCustomEmoji("💤");
    assert.ok(rest && rest.id);
    assert.equal(rest.name, "rpg_rest");

    const v4Keys = [
      "rpg_basket",
      "rpg_market_stall",
      "ui_compass",
      "rpg_rest",
      "ui_vote",
      "ui_door",
      "ui_folder",
      "ui_tag",
      "ui_stop_sign",
      "rpg_clinic",
      "rpg_anchor",
      "rpg_dragon",
      "rpg_mushroom",
      "ui_galaxy",
      "life_cake",
      "ui_radio",
    ];
    for (const key of v4Keys) {
      const tag = require("../src/config/ui").getEmoji(key);
      assert.match(tag, /^<:[a-z0-9_]+:\d{17,20}>$/);
      const id = tag.match(/(\d{17,20})>/)[1];
      assert.equal(FACE_EXPRESSION_IDS.has(id), false);
    }

    const farm = resolveComponentCustomEmoji("🌾");
    assert.ok(farm && farm.id);
    assert.equal(farm.name, "rpg_plant");

    // 🎵 pada komponen wajib memakai objek naura_music, BUKAN naura_chirping
    const musicNote = resolveComponentCustomEmoji("🎵");
    assert.ok(musicNote && musicNote.id);
    assert.equal(musicNote.name, "NauraMusic");
    assert.equal(FACE_EXPRESSION_IDS.has(musicNote.id), false);

    // Marker papan & angka tidak boleh diubah
    assert.equal(resolveComponentCustomEmoji("🟢"), null);
    assert.equal(resolveComponentCustomEmoji("🔴"), null);

    // Pastikan seluruh key di UNICODE_TO_CUSTOM_KEY yang teresolusi di komponen bebas ID wajah Naura
    for (const unicode of Object.keys(UNICODE_TO_CUSTOM_KEY)) {
      const resolved = resolveComponentCustomEmoji(unicode);
      if (resolved) {
        assert.equal(
          FACE_EXPRESSION_IDS.has(resolved.id),
          false,
          `Komponen unicode "${unicode}" tidak boleh memetakan ke wajah Naura (${resolved.name})`,
        );
      }
    }
  });

  it("normalizeComponentRowEmojis meng-upgrade Button emoji, label berawalan Unicode, dan Select Option emoji", () => {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("town_market")
        .setLabel("Pasar Desa")
        .setEmoji("🏪")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId("town_roam")
        .setLabel("🌾 Kerja Lapangan")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("board_green")
        .setLabel("Slot")
        .setEmoji("🟢")
        .setStyle(ButtonStyle.Secondary),
    );

    const normalized = normalizeComponentRowEmojis(row.toJSON());
    assert.equal(normalized.components[0].emoji.name, "rpg_market_stall");
    assert.ok(normalized.components[0].emoji.id);

    assert.equal(normalized.components[1].label, "Kerja Lapangan");
    assert.equal(normalized.components[1].emoji.name, "rpg_plant");
    assert.ok(normalized.components[1].emoji.id);

    // Dot hijau tetap Unicode
    assert.equal(normalized.components[2].emoji.name, "🟢");
    assert.equal(normalized.components[2].emoji.id, undefined);

    const selectRow = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId("test_menu")
        .setPlaceholder("Pilih")
        .addOptions([
          { label: "Musik", value: "music", emoji: "🎵" },
          { label: "Kalender", value: "cal", emoji: "📅" },
        ]),
    );
    const normSelect = normalizeComponentRowEmojis(selectRow.toJSON());
    assert.equal(normSelect.components[0].options[0].emoji.name, "NauraMusic");
    assert.ok(normSelect.components[0].options[0].emoji.id);
    assert.equal(normSelect.components[0].options[1].emoji.name, "ui_calendar");
  });

  it("buildContainerV2 menormalkan emoji tombol secara otomatis pada buttonsRow", () => {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("btn_npc")
        .setLabel("Sapa Warga")
        .setEmoji("👥")
        .setStyle(ButtonStyle.Secondary),
    );

    const payload = buildContainerV2({
      title: "Uji Komponen",
      description: "Isi uji",
      buttonsRow: [row],
      allowCleanup: false,
      footerText: "Naura Test",
    });

    const container = payload.components[0];
    const actionRow = container.components.find((c) => c.type === 1);
    assert.ok(actionRow);
    assert.equal(actionRow.components[0].emoji.name, "npc_group");
    assert.ok(actionRow.components[0].emoji.id);
  });

  it("/survival profile info menghilangkan blok duplikat Keadaan badanmu dan men-deduplikasi tombol town", () => {
    const infoSource = fs.readFileSync(
      path.join(__dirname, "../plugin/survival/subcommands/info.js"),
      "utf8",
    );
    assert.equal(
      infoSource.includes("Keadaan badanmu:"),
      false,
      "Blok Keadaan badanmu yang menduplikasi HUD & Canvas harus sudah dihapus",
    );
    assert.ok(
      infoSource.includes('exclude: ["info", "collect", "shop"]'),
      "buildSurvivalActionRow('town') wajib mengecualikan tombol yang sudah tampil di row1",
    );
    assert.equal(infoSource.includes('"🌾 Bertani"'), false);
    assert.equal(infoSource.includes('"🧺 Kumpul Bahan"'), false);
  });
});
