"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  replaceContainerUnicodeEmojis,
  UNICODE_TO_CUSTOM_KEY,
} = require("../src/utils/containerEmojiNormalizer");
const { buildContainerV2 } = require("../src/utils/NauraContainerBuilder");
const {
  buildAdventureDigestContainer,
} = require("../src/services/notificationCenter");
const {
  getCustomEmoji,
  isCustomEmojiConfigured,
} = require("../src/config/ui/customEmojis");

function collectTextNodes(containerComponents) {
  const texts = [];
  for (const comp of containerComponents || []) {
    if (!comp || typeof comp !== "object") continue;
    if (comp.type === 10 && typeof comp.content === "string") {
      texts.push(comp.content);
    }
    if (Array.isArray(comp.components)) {
      texts.push(...collectTextNodes(comp.components));
    }
  }
  return texts;
}

describe("Components V2 Body Emoji Normalizer & Adventure Digest", () => {
  it("semua key pada UNICODE_TO_CUSTOM_KEY terkonfigurasi sebagai custom emoji valid", () => {
    for (const [unicode, key] of Object.entries(UNICODE_TO_CUSTOM_KEY)) {
      const tag = getCustomEmoji(key);
      assert.ok(
        isCustomEmojiConfigured(tag),
        `Key "${key}" untuk Unicode "${unicode}" harus memiliki tag custom emoji valid`,
      );
    }
  });

  it("meng-upgrade Unicode emoji isi container menjadi tag <a?:name:id>", () => {
    const samples = [
      ["🗺️", "edu_map"],
      ["⚡", "ai_vip_fast"],
      ["📜", "rpg_scroll"],
      ["🌟", "ui_glow_star"],
      ["☕", "life_cafe"],
      ["🪙", "eco_cash"],
      ["🔥", "ui_fire"],
      ["🎁", "ui_gift"],
      ["❤️‍🩹", "ui_heart_mending"],
      ["❤️", "ui_heart"],
      ["✨", "ai_sparkle"],
    ];

    for (const [unicode, key] of samples) {
      const upgraded = replaceContainerUnicodeEmojis(`Status ${unicode} siap`);
      assert.strictEqual(upgraded, `Status ${getCustomEmoji(key)} siap`);
      assert.ok(
        /^Status <(a)?:[a-zA-Z0-9_]+:\d+> siap$/.test(upgraded),
        `Hasil upgrade untuk ${unicode} harus berupa tag custom emoji Discord`,
      );
    }
  });

  it("melewati code block, inline code, tag emoji Discord, dan titik papan game", () => {
    const existing = getCustomEmoji("ui_check");
    const input = [
      `Sudah custom ${existing} dan ❤️ ok`,
      "Status `[██████████] 147/150 ⚡` tetap utuh",
      "```txt\n🗺️ ⚡ 📜 🔥 🎁\n```",
      "Papan game: 🟢🔴🟡🟣⚪",
    ].join("\n");

    const result = replaceContainerUnicodeEmojis(input);

    assert.ok(
      result.includes(
        `Sudah custom ${existing} dan ${getCustomEmoji("ui_heart")} ok`,
      ),
    );
    assert.ok(result.includes("`[██████████] 147/150 ⚡`"));
    assert.ok(result.includes("```txt\n🗺️ ⚡ 📜 🔥 🎁\n```"));
    assert.ok(result.includes("Papan game: 🟢🔴🟡🟣⚪"));
  });

  it("buildContainerV2 meng-upgrade title/description/fields tanpa mencemari author/footer dan memperbaiki tombol cleanup", () => {
    const customPattern = /<a?:[a-zA-Z0-9_]{2,32}:\d+>/;

    const payload = buildContainerV2({
      authorName: "Naura ✨ Author",
      title: "🗺️ Judul Uji",
      description: "Energi ⚡ siap dan `kode ⚡` aman",
      expressionImage: false,
      expressionEmoji: false,
      fields: [{ name: "🔥 Streak", value: "🎁 Klaim sekarang" }],
      allowCleanup: true,
      footerText: "Naura Footer ⚡",
    });

    const texts = collectTextNodes(payload.components[0].components);
    const headerText = texts[0];
    const bodyText = texts[1];
    const fieldText = texts[2];
    const footerText = texts[texts.length - 1];

    assert.ok(headerText.includes(`## ${getCustomEmoji("edu_map")} Judul Uji`));
    assert.ok(
      !customPattern.test(headerText.split("\n")[0]),
      "authorName harus bebas custom emoji",
    );
    assert.ok(
      bodyText.includes(`Energi ${getCustomEmoji("ai_vip_fast")} siap`),
    );
    assert.ok(bodyText.includes("`kode ⚡`"));
    assert.ok(fieldText.includes(`**${getCustomEmoji("ui_fire")} Streak**`));
    assert.ok(
      fieldText.includes(`${getCustomEmoji("ui_gift")} Klaim sekarang`),
    );
    assert.ok(
      !customPattern.test(footerText),
      "footerText harus bebas custom emoji",
    );

    const rows = payload.components[0].components.filter((c) => c.type === 1);
    const cleanupBtn = rows
      .flatMap((r) => r.components)
      .find((b) => b.custom_id === "msg_cleanup");
    assert.ok(cleanupBtn, "Tombol msg_cleanup harus ada");
    assert.strictEqual(cleanupBtn.emoji.id, "1577433253508288543");

    const preserved = buildContainerV2({
      title: "⚡ Judul Tetap",
      description: "🎁 Deskripsi Tetap",
      expressionImage: false,
      expressionEmoji: false,
      preserveUnicodeEmojis: true,
    });
    const preservedTexts = collectTextNodes(preserved.components[0].components);
    assert.ok(preservedTexts[0].includes("⚡ Judul Tetap"));
    assert.ok(preservedTexts[1].includes("🎁 Deskripsi Tetap"));
  });

  it("buildAdventureDigestContainer memakai custom emoji di header, description, seluruh 4 fields, dan seluruh tombol", () => {
    const customPattern = /<a?:[a-zA-Z0-9_]{2,32}:\d+>/;
    const hoursOffset = (4 - (new Date().getHours() % 4)) % 4;
    const userId = `10000000000000${1000 + hoursOffset}`;

    const payload = buildAdventureDigestContainer({
      user: { id: userId, displayName: "Ryaa_" },
      readiness: {
        userId,
        eligibleItems: ["stamina", "quest", "cafe", "streak"],
        stamina: {
          ready: true,
          current: 150,
          max: 150,
          percentage: 100,
          progressBar: "[██████████] 150/150",
        },
        quest: {
          status: "READY_TO_START",
          progress: 0,
          target: 1,
        },
        cafe: {
          ready: false,
          totalRevenue: 0,
        },
        streak: {
          currentStreak: 0,
          canClaim: true,
          isExpiring: false,
          nextRewardDay: 1,
        },
      },
    });

    const containerItems = payload.components[0].components;
    const texts = collectTextNodes(containerItems);
    const headerText = texts[0];
    const descText = texts[1];
    const fieldTexts = texts.slice(2, 6);
    const footerText = texts[texts.length - 1];

    assert.ok(
      headerText.includes(`${getCustomEmoji("edu_map")} Adventure Digest`),
    );
    assert.ok(
      !customPattern.test(headerText.split("\n")[0]),
      "authorName harus bebas custom emoji",
    );
    assert.ok(
      !customPattern.test(footerText),
      "footerText harus bebas custom emoji",
    );
    assert.ok(descText.includes(getCustomEmoji("ai_sparkle")));
    assert.strictEqual(fieldTexts.length, 4);

    for (const ft of fieldTexts) {
      assert.ok(
        customPattern.test(ft),
        `Setiap field Adventure Digest harus memakai custom emoji: ${ft}`,
      );
    }

    const bodyJoined = [headerText, descText, ...fieldTexts].join("\n");
    const forbiddenUnicode = /[🗺⚡📜🌟☕🍲🪙🔥🎁]/u;
    assert.ok(
      !forbiddenUnicode.test(bodyJoined),
      `Body Adventure Digest masih memiliki Unicode lama: ${bodyJoined}`,
    );

    const actionRow = containerItems.find((c) => c.type === 1);
    assert.ok(actionRow && actionRow.components.length === 4);
    for (const btn of actionRow.components) {
      assert.ok(
        btn.emoji && /^\d+$/.test(String(btn.emoji.id)),
        `Tombol ${btn.label} harus memakai custom emoji ID`,
      );
    }
  });
});
