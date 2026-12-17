// Guardrail semantik emoji UI Naura Hoshino V2 (RULES.md 1.4.2)
"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { collectJsFiles, readSource } = require("./helpers/astRepoCache");
const ui = require("../src/config/ui");
const customEmojisConfig = require("../src/config/ui/customEmojis");
const emojisBase = require("../src/config/ui/emojis_base");

const ROOT_DIR = path.resolve(__dirname, "..");

const FACE_EXPRESSION_KEYS = new Set([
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
  "naura_blowkiss",
  "naura_akward",
  "naura_confused",
  "naura_hmph",
  "naura_impressed",
  "naura_read",
  "sad",
  "happy",
  "sleepy",
  "shy",
  "angry",
  "love",
  "kiss",
  "wink",
  "smile",
  "crying",
  "confused",
  "surprised",
  "cheers",
  "chirping",
  "eating",
  "reading",
  "impressed",
  "annoyed",
  "thinking",
]);

const OBSOLETE_SAMPLE_IDS = [
  "1569821849402216609", // old chibi NauraAdishaDiamond
  "1576017143961624677", // old chibi naura_core
  "1569821855060201493", // old chibi NauraSuccess
  "1500310258709434448", // old Youtube
  "1492696903069208627", // old SpinningBook
  "1523227250831392838", // old 6887gdeasy
];

describe("Emoji Semantic Policy Guardrail (RULES.md 1.4.2)", () => {
  it("dilarang memakai emoji wajah Naura pada tombol atau opsi select menu", () => {
    const files = [
      ...collectJsFiles(path.join(ROOT_DIR, "src")),
      ...collectJsFiles(path.join(ROOT_DIR, "plugin")),
    ];
    const violations = [];

    const faceIds = new Set(
      Object.entries(customEmojisConfig.customEmojis)
        .filter(([key]) => FACE_EXPRESSION_KEYS.has(key))
        .map(([, tag]) => tag.match(/(\d{17,20})>/)?.[1])
        .filter(Boolean),
    );

    for (const filePath of files) {
      const lines = readSource(filePath).split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (!line.includes("setEmoji") && !/\bemoji\s*:/.test(line)) return;
        for (const m of line.matchAll(
          /(?:getEmoji|getCustomEmoji|getExpressionEmoji|e)\(\s*["']([a-zA-Z0-9_]+)["']\s*\)/g,
        )) {
          const resolvedTag = String(ui.getEmoji(m[1]) || "");
          const resolvedId = resolvedTag.match(/(\d{17,20})>/)?.[1];
          if (
            FACE_EXPRESSION_KEYS.has(m[1]) ||
            (resolvedId && faceIds.has(resolvedId))
          ) {
            violations.push(
              `${path.relative(ROOT_DIR, filePath)}:${idx + 1} (${m[1]})`,
            );
          }
        }
        const directProps = line.match(/ui\.emojis\.([a-zA-Z0-9_]+)/g) || [];
        for (const ref of directProps) {
          const key = ref.replace("ui.emojis.", "");
          const resolvedId = String(ui.emojis[key] || "").match(
            /(\d{17,20})>/,
          )?.[1];
          if (
            FACE_EXPRESSION_KEYS.has(key) ||
            (resolvedId && faceIds.has(resolvedId))
          ) {
            violations.push(
              `${path.relative(ROOT_DIR, filePath)}:${idx + 1} (${key})`,
            );
          }
        }
      });
    }

    assert.deepEqual(
      violations,
      [],
      `Ditemukan emoji ekspresi wajah Naura pada tombol/select:\n${violations.join("\n")}`,
    );

    for (const aliasKey of ["setup_welcome", "beg"]) {
      const resolvedId = String(emojisBase[aliasKey] || "").match(
        /(\d{17,20})>/,
      )?.[1];
      assert.equal(
        faceIds.has(resolvedId),
        false,
        `Alias UI ${aliasKey} tidak boleh memakai ID wajah Naura`,
      );
    }
  });

  it("nol referensi ID emoji usang yang sudah dihapus dan seluruh 12 brand pihak ketiga aktif", () => {
    const activeIds = new Set();
    for (const tag of [
      ...Object.values(customEmojisConfig.customEmojis),
      ...Object.values(customEmojisConfig.unicodeReplacementEmojis),
      "<a:NauraCoin:1534169156520513677>",
      "<:NauraStarFragment:1534169151336222760>",
      "<:NauraCoupon:1534169148807053472>",
    ]) {
      const m = String(tag).match(/(\d{17,20})>/);
      if (m) activeIds.add(m[1]);
    }
    assert.equal(
      activeIds.size,
      344,
      `Harus terdapat tepat 344 ID aktif, bukan ${activeIds.size}`,
    );

    const files = [
      ...collectJsFiles(path.join(ROOT_DIR, "src")),
      ...collectJsFiles(path.join(ROOT_DIR, "plugin")),
    ];
    const foreignTags = [];
    for (const filePath of files) {
      const content = readSource(filePath);
      for (const m of content.matchAll(/<a?:[A-Za-z0-9_]+:(\d{17,20})>/g)) {
        if (!activeIds.has(m[1]) || OBSOLETE_SAMPLE_IDS.includes(m[1])) {
          foreignTags.push(`${path.relative(ROOT_DIR, filePath)} -> ${m[0]}`);
        }
      }
    }
    assert.deepEqual(
      foreignTags,
      [],
      `Masih ada tag emoji usang:\n${foreignTags.join("\n")}`,
    );

    const brandKeys = [
      "brand_youtube",
      "brand_spotify",
      "brand_soundcloud",
      "brand_tiktok",
      "brand_instagram",
      "brand_x",
      "brand_facebook",
      "brand_threads",
      "brand_minecraft",
      "brand_saweria",
      "brand_trakteer",
      "brand_topgg",
    ];
    for (const key of brandKeys) {
      const tag = ui.getEmoji(key);
      assert.match(
        tag,
        /^<:[a-zA-Z0-9_]+:\d{17,20}>$/,
        `Brand emoji ${key} belum terkonfigurasi`,
      );
    }

    const e1ObjectOnlyKeys = [
      "ui_wrench",
      "ui_calculator",
      "ui_qr",
      "ui_password",
      "arcade_8ball",
      "ui_meme",
    ];
    const faceIdSet = new Set(
      Object.entries(customEmojisConfig.customEmojis)
        .filter(([k]) => FACE_EXPRESSION_KEYS.has(k))
        .map(([, t]) => String(t).match(/(\d{17,20})>/)?.[1])
        .filter(Boolean),
    );
    for (const key of e1ObjectOnlyKeys) {
      assert.equal(
        FACE_EXPRESSION_KEYS.has(key),
        false,
        `E1 emoji ${key} harus ikon objek murni, bukan ekspresi wajah`,
      );
      const tag = ui.getEmoji(key);
      assert.match(
        tag,
        /^<:[a-zA-Z0-9_]+:\d{17,20}>$/,
        `E1 emoji ${key} belum terkonfigurasi dengan Discord snowflake ID`,
      );
      const idMatch = tag.match(/(\d{17,20})>/);
      assert.equal(
        faceIdSet.has(idMatch[1]),
        false,
        `E1 emoji ${key} tidak boleh memakai ID emoji wajah Naura`,
      );
    }
  });
});
