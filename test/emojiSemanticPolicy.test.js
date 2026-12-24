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
  "akward",
  "annoy",
  "blowkiss",
  "cry",
  "cute",
  "eat",
  "hmph",
  "read",
  "shocked",
]);

const OBSOLETE_SAMPLE_IDS = [
  "1569821849402216609", // old chibi NauraAdishaDiamond
  "1576017143961624677", // old chibi naura_core
  "1569821855060201493", // old chibi NauraSuccess
  "1500310258709434448", // old Youtube
  "1492696903069208627", // old SpinningBook
  "1523227250831392838", // old 6887gdeasy
  "1534169151336222760", // deleted legacy NauraStarFragment
  "1534169156520513677", // deleted legacy NauraCoin
  "1534169148807053472", // deleted legacy NauraCoupon
  "1580021077768405132", // deleted broken ui_wrench
  "1580022256606642257", // deleted broken ui_qr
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
    ]) {
      const m = String(tag).match(/(\d{17,20})>/);
      if (m) activeIds.add(m[1]);
    }
    assert.equal(
      activeIds.size,
      371,
      `Harus terdapat tepat 371 ID aktif, bukan ${activeIds.size}`,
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
      "vbar_red_l",
      "vbar_red_m",
      "vbar_red_r",
      "vbar_orange_l",
      "vbar_orange_m",
      "vbar_orange_r",
      "vbar_green_l",
      "vbar_green_m",
      "vbar_green_r",
      "vbar_empty_l",
      "vbar_empty_m",
      "vbar_empty_r",
      "vital_prima",
      "vital_bugar",
      "vital_lelah",
      "pbar_empty_l",
      "pbar_empty_m",
      "pbar_empty_r",
      "pbar_gold_e",
      "pbar_gold_l",
      "pbar_gold_m",
      "pbar_gold_r",
      "pbar_gold_s",
      "pbar_sakura_e",
      "pbar_sakura_l",
      "pbar_sakura_m",
      "pbar_sakura_r",
      "pbar_sakura_s",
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

  it("ke-5 mata uang resmi memakai emoji Canva unik dan nol label user-facing NSF/Star Fragments", () => {
    const fs = require("node:fs");
    const currency = require("../src/survival/engines/currency");
    const expected = [
      [currency.FRAGMENT, "NauraSukamajuCoin"],
      [currency.COIN, "NauraPratamaDollar"],
      [currency.COUPON, "shop_voucher"],
      [currency.DIAMOND, "NauraAdishaDiamond"],
      [currency.MEDAL, "NauraGameMedal"],
    ];
    const seenIds = new Set();
    for (const [kind, name] of expected) {
      const tag = currency.emojiOf(kind);
      const m = String(tag).match(/^<:([A-Za-z0-9_]+):(\d{17,20})>$/);
      assert.ok(
        m,
        `Emoji mata uang ${kind} harus format statis valid, dapat: ${tag}`,
      );
      assert.equal(
        m[1],
        name,
        `Emoji mata uang ${kind} harus ${name}, bukan ${m[1]}`,
      );
      assert.equal(
        seenIds.has(m[2]),
        false,
        `ID emoji mata uang ${kind} duplikat: ${m[2]}`,
      );
      seenIds.add(m[2]);
    }

    const pluginFiles = collectJsFiles(path.join(ROOT_DIR, "plugin"));
    const localeFiles = [
      path.join(ROOT_DIR, "assets/language/id.json"),
      path.join(ROOT_DIR, "assets/language/en.json"),
    ];
    const leaks = [];
    for (const fp of [...pluginFiles, ...localeFiles]) {
      const lines = fs.readFileSync(fp, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;
        // Abaikan pengenal internal (opsi command, properti objek, konstanta enum, alias fallback)
        if (
          /CURRENCY_TYPES\.NSF|NSF:\s*"nsf"|prices\.nsf|nsf:\s*hNsf|result\.nsf|getInteger\("nsf"\)|getEmoji\("nsf"\)|e\("nsf"/.test(
            line,
          )
        ) {
          return;
        }
        if (/\bNSF\b|Star Fragments?/i.test(line)) {
          leaks.push(`${path.relative(ROOT_DIR, fp)}:${idx + 1} -> ${trimmed}`);
        }
      });
    }
    assert.deepEqual(
      leaks,
      [],
      `Masih ada teks user-facing NSF / Star Fragment:\n${leaks.join("\n")}`,
    );
  });
});
