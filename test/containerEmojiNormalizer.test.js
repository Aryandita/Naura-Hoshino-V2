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
  customEmojis,
} = require("../src/config/ui/customEmojis");
const fs = require("node:fs");
const path = require("node:path");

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

  it("memetakan seluruh 10 variasi Unicode E1 (🎙️/🛠️/🔧/🧮/📱/🔐/🎱/😂) ke key custom emoji objek murni", () => {
    const e1Mappings = [
      ["\uD83C\uDF99\uFE0F", "ai_voice"], // 🎙️
      ["\uD83C\uDF99", "ai_voice"], // 🎙
      ["\uD83D\uDEE0\uFE0F", "rpg_tools"], // 🛠️
      ["\uD83D\uDEE0", "rpg_tools"], // 🛠
      ["\uD83D\uDD27", "ui_wrench"], // 🔧
      ["\uD83E\uDDEE", "ui_calculator"], // 🧮
      ["\uD83D\uDCF1", "ui_qr"], // 📱
      ["\uD83D\uDD10", "ui_password"], // 🔐
      ["\uD83C\uDFB1", "arcade_8ball"], // 🎱
      ["\uD83D\uDE02", "ui_meme"], // 😂
    ];

    const faceIds = new Set(
      Object.entries(customEmojis)
        .filter(
          ([k]) =>
            k.startsWith("naura_") &&
            ![
              "naura_core",
              "naura_ping",
              "naura_uptime",
              "naura_cpu",
              "naura_ram",
              "naura_shard",
              "naura_lang",
              "naura_donate",
            ].includes(k),
        )
        .map(([, tag]) => String(tag).match(/(\d{17,20})>/)?.[1])
        .filter(Boolean),
    );

    assert.strictEqual(e1Mappings.length, 10);
    for (const [unicode, expectedKey] of e1Mappings) {
      assert.strictEqual(UNICODE_TO_CUSTOM_KEY[unicode], expectedKey);
      const tag = getCustomEmoji(expectedKey);
      assert.ok(
        isCustomEmojiConfigured(tag),
        `Key "${expectedKey}" untuk "${unicode}" harus memiliki Discord custom emoji ID`,
      );
      const id = tag.match(/(\d{17,20})>/)?.[1];
      assert.equal(
        faceIds.has(id),
        false,
        `Key "${expectedKey}" tidak boleh memakai ID ekspresi wajah Naura`,
      );
      assert.strictEqual(
        replaceContainerUnicodeEmojis(`Menu ${unicode} aktif`),
        `Menu ${tag} aktif`,
      );
    }
  });

  it("/tool, /fun, dan Hoshino FM memakai custom emoji objek murni di title/buttons/selects tanpa Unicode mentah", async () => {
    const faceIds = new Set(
      Object.entries(customEmojis)
        .filter(
          ([k]) =>
            k.startsWith("naura_") &&
            ![
              "naura_core",
              "naura_ping",
              "naura_uptime",
              "naura_cpu",
              "naura_ram",
              "naura_shard",
              "naura_lang",
              "naura_donate",
            ].includes(k),
        )
        .map(([, tag]) => String(tag).match(/(\d{17,20})>/)?.[1])
        .filter(Boolean),
    );
    const rawUnicodePattern = /[🎙🛠🔧🧮📱🔐🎱😂🎉✨💡🎲🪙📖💘🎭]/u;

    // 1. /tool
    const toolCmd = require("../plugin/utility/tool");
    let toolReply = null;
    await toolCmd.execute({
      user: { id: "u-e2-tool" },
      localeLang: "id",
      reply: async (payload) => {
        toolReply = payload;
        return payload;
      },
    });
    assert.ok(toolReply, "/tool wajib mengirim payload Components V2");
    const toolTexts = collectTextNodes(toolReply.components[0].components);
    assert.ok(toolTexts[0].includes(getCustomEmoji("rpg_tools")));
    assert.ok(
      !rawUnicodePattern.test(toolTexts[0]),
      "Judul /tool bebas Unicode mentah",
    );
    assert.ok(
      !rawUnicodePattern.test(toolTexts[1]),
      "Deskripsi /tool bebas Unicode mentah",
    );

    const toolRows = toolReply.components[0].components.filter(
      (c) => c.type === 1,
    );
    const toolButtons = toolRows[0].components;
    assert.strictEqual(toolButtons.length, 3);
    for (const btn of toolButtons) {
      assert.ok(
        /^\d{17,20}$/.test(String(btn.emoji?.id)),
        `Tombol /tool ${btn.label} wajib memakai custom emoji ID`,
      );
      assert.equal(
        faceIds.has(String(btn.emoji.id)),
        false,
        `Tombol /tool ${btn.label} dilarang memakai emoji wajah Naura`,
      );
      assert.ok(!rawUnicodePattern.test(btn.label || ""));
    }
    const toolSelect = toolRows[1].components[0];
    assert.strictEqual(toolSelect.options.length, 6);
    for (const opt of toolSelect.options) {
      assert.ok(
        /^\d{17,20}$/.test(String(opt.emoji?.id)),
        `Select /tool ${opt.label} wajib memakai custom emoji ID`,
      );
      assert.equal(
        faceIds.has(String(opt.emoji.id)),
        false,
        `Select /tool ${opt.label} dilarang memakai emoji wajah Naura`,
      );
      assert.ok(!rawUnicodePattern.test(opt.label || ""));
    }

    // 2. /fun
    const funCmd = require("../plugin/utility/fun");
    let funReply = null;
    await funCmd.execute({
      user: { id: "u-e2-fun" },
      localeLang: "id",
      reply: async (payload) => {
        funReply = payload;
        return payload;
      },
    });
    assert.ok(funReply, "/fun wajib mengirim payload Components V2");
    const funTexts = collectTextNodes(funReply.components[0].components);
    assert.ok(funTexts[0].includes(getCustomEmoji("ui_party")));
    assert.ok(
      !rawUnicodePattern.test(funTexts[0]),
      "Judul /fun bebas Unicode mentah",
    );
    assert.ok(
      !rawUnicodePattern.test(funTexts[1]),
      "Deskripsi /fun bebas Unicode mentah",
    );

    const funRows = funReply.components[0].components.filter(
      (c) => c.type === 1,
    );
    const funButtons = funRows[0].components;
    assert.strictEqual(funButtons.length, 3);
    for (const btn of funButtons) {
      assert.ok(
        /^\d{17,20}$/.test(String(btn.emoji?.id)),
        `Tombol /fun ${btn.label} wajib memakai custom emoji ID`,
      );
      assert.equal(
        faceIds.has(String(btn.emoji.id)),
        false,
        `Tombol /fun ${btn.label} dilarang memakai emoji wajah Naura`,
      );
      assert.ok(!rawUnicodePattern.test(btn.label || ""));
    }
    const funSelect = funRows[1].components[0];
    assert.strictEqual(funSelect.options.length, 8);
    for (const opt of funSelect.options) {
      assert.ok(
        /^\d{17,20}$/.test(String(opt.emoji?.id)),
        `Select /fun ${opt.label} wajib memakai custom emoji ID`,
      );
      assert.equal(
        faceIds.has(String(opt.emoji.id)),
        false,
        `Select /fun ${opt.label} dilarang memakai emoji wajah Naura`,
      );
      assert.ok(!rawUnicodePattern.test(opt.label || ""));
    }

    // 3. /qr subcommand payload
    const qrCmd = require("../plugin/utility/qr");
    let qrReply = null;
    await qrCmd.execute({
      options: { getString: () => "https://naura.dev" },
      reply: async (payload) => {
        qrReply = payload;
        return payload;
      },
    });
    const qrTexts = collectTextNodes(qrReply.components[0].components);
    assert.ok(qrTexts[0].includes(getCustomEmoji("ui_qr")));
    assert.ok(!rawUnicodePattern.test(qrTexts[0]));

    // 4. Hoshino FM title in container + source checks
    const fmPayload = buildContainerV2({
      title: `${getCustomEmoji("ai_voice")} Hoshino FM`,
      description: '> _"Selamat menikmati musik!"_',
      expressionImage: false,
      expressionEmoji: false,
      footerText: "Naura Music",
    });
    const fmTexts = collectTextNodes(fmPayload.components[0].components);
    assert.ok(fmTexts[0].includes(`${getCustomEmoji("ai_voice")} Hoshino FM`));
    assert.ok(
      !rawUnicodePattern.test(fmTexts[0]),
      "Judul Hoshino FM bebas Unicode mentah",
    );

    const aiDjSrc = fs.readFileSync(
      path.resolve(__dirname, "../src/services/aiDjTrackService.js"),
      "utf8",
    );
    const queueEndSrc = fs.readFileSync(
      path.resolve(__dirname, "../src/music/poru_events/queueEnd.js"),
      "utf8",
    );
    assert.ok(aiDjSrc.includes('ui.getEmoji("ai_voice")'));
    assert.ok(queueEndSrc.includes('ui.getEmoji("ai_voice")'));
  });

  it("menormalkan seluruh emoji Unicode survival/cuaca yang sebelumnya bocor dan bebas wajah Naura pada vital/cuaca", () => {
    const ui = require("../src/config/ui");
    const weather = require("../src/survival/helpers/survivalWeather");
    const survivalUI = require("../src/utils/survivalUIHelper");

    const faceIds = new Set(
      Object.entries(customEmojis)
        .filter(
          ([k]) =>
            k.startsWith("naura_") &&
            ![
              "naura_core",
              "naura_ping",
              "naura_uptime",
              "naura_cpu",
              "naura_ram",
              "naura_shard",
              "naura_lang",
              "naura_donate",
            ].includes(k),
        )
        .map(([, tag]) => String(tag).match(/(\d{17,20})>/)?.[1])
        .filter(Boolean),
    );

    const leakedSamples = [
      ["🍔", "rpg_hunger"],
      ["👛", "rpg_wallet"],
      ["🥤", "rpg_thirst"],
      ["🛏️", "rpg_bed"],
      ["🌦️", "weather_rain"],
      ["🌤️", "weather_sun"],
      ["☁️", "weather_wind"],
      ["🌅", "weather_sun"],
      ["🌇", "weather_sun"],
    ];

    for (const [unicode, expectedKey] of leakedSamples) {
      assert.strictEqual(UNICODE_TO_CUSTOM_KEY[unicode], expectedKey);
      const tag = getCustomEmoji(expectedKey);
      assert.ok(isCustomEmojiConfigured(tag));
      assert.strictEqual(
        replaceContainerUnicodeEmojis(`Cek ${unicode} ok`),
        `Cek ${tag} ok`,
      );
      const id = tag.match(/(\d{17,20})>/)?.[1];
      assert.equal(faceIds.has(id), false);
    }

    for (const key of [
      "eco_work",
      "wallet",
      "vip",
      "rocket",
      "hunger",
      "thirst",
    ]) {
      const tag = ui.getEmoji(key);
      assert.ok(
        isCustomEmojiConfigured(tag),
        `Key work.js "${key}" wajib mengembalikan custom emoji valid`,
      );
      const id = tag.match(/(\d{17,20})>/)?.[1];
      assert.equal(
        faceIds.has(id),
        false,
        `Key stat "${key}" tidak boleh memakai wajah Naura`,
      );
    }

    for (const h of [6, 12, 17, 21]) {
      const ts = weather.getTimeState(h);
      assert.ok(
        isCustomEmojiConfigured(ts.emoji),
        `getTimeState(${h}) harus custom emoji`,
      );
    }
    for (const d of [1, 7, 20]) {
      const s = weather.getSeason(d);
      assert.ok(
        isCustomEmojiConfigured(s.emoji),
        `getSeason(${d}) harus custom emoji`,
      );
      for (let h = 0; h < 24; h += 3) {
        const w = weather.getWeather(d, h);
        assert.ok(
          isCustomEmojiConfigured(w.emoji),
          `getWeather(${d}, ${h}) harus custom emoji, dapat: ${w.emoji}`,
        );
      }
    }

    // Kemarau berbeda dari ikon siang/pagi (weather_sun)
    assert.notStrictEqual(
      weather.getSeason(7).emoji,
      weather.getTimeState(10).emoji,
    );

    // Alun-Alun dan Bank Sentral pada action row kota memakai ikon berbeda
    const row = survivalUI
      .buildSurvivalActionRow("economy", "123456789012345678", {
        exclude: ["work"],
        survival: { currentLocation: "kota", inGameDay: 7 },
      })
      .toJSON();
    const bankBtn = row.components.find((b) => b.label === "Bank Sentral");
    const townBtn = row.components.find((b) => b.label === "Alun-Alun");
    assert.ok(bankBtn && townBtn);
    assert.notStrictEqual(bankBtn.emoji?.name, townBtn.emoji?.name);
  });
});
