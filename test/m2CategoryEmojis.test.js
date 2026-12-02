// Lokasi: test/m2CategoryEmojis.test.js
// Automated Test Suite for Milestone M2: Category Emoji Keys, Active Chibi Assets & UI Registries
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { CATEGORY_EMOJIS } = require("../scripts/generate_category_emojis");
const customEmojisConfig = require("../src/config/ui/customEmojis");
const emojisBase = require("../src/config/ui/emojis_base");
const emojisGame = require("../src/config/ui/emojis_game");
const emojisMedia = require("../src/config/ui/emojis_media");
const { parsePngHeader } = require("../tests/e2e/helpers/emojiTestHelper");

const EXPRESSION_DIR = path.resolve(__dirname, "../assets/Naura_Expression");
const MAX_CHIBI_PNG_BYTES = 5 * 1024 * 1024; // 5 MB

const EXPECTED_CATEGORY_KEYS = [
  // A. Core & System (8)
  "naura_core",
  "naura_ping",
  "naura_uptime",
  "naura_cpu",
  "naura_ram",
  "naura_shard",
  "naura_lang",
  "naura_donate",
  // B. AI & ML (6)
  "ai_sparkle",
  "ai_thinking",
  "ai_vision",
  "ai_voice",
  "ai_openrouter",
  "ai_vip_fast",
  // C. Arcade & Education (9)
  "arcade_hub",
  "arcade_dice",
  "arcade_card",
  "arcade_duel",
  "arcade_target",
  "edu_math",
  "edu_map",
  "edu_flag",
  "edu_word",
  // D. Economy & Business (6)
  "eco_cash",
  "eco_bank",
  "eco_shop",
  "eco_work",
  "eco_heist",
  "eco_trade",
  // E. Moderation & Admin (7)
  "mod_shield",
  "mod_warn",
  "mod_mute",
  "mod_kick",
  "mod_ban",
  "mod_lock",
  "mod_ticket",
  // F. Music & Media (6)
  "music_play",
  "music_pause",
  "music_skip",
  "music_queue",
  "music_bass",
  "music_disc",
  // G. Utility & 3rd Party (8)
  "mc_pickaxe",
  "mc_steve",
  "mc_ping",
  "weather_sun",
  "weather_rain",
  "media_anime",
  "media_movie",
  "dl_cobalt",
];

const EXPECTED_EXPRESSION_KEYS = [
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
];

test("M2: CATEGORY_EMOJIS and customEmojis maintain 50 category + 17 expression parity (67 total)", () => {
  assert.equal(EXPECTED_CATEGORY_KEYS.length, 50);
  assert.equal(CATEGORY_EMOJIS.length, 50);

  const generatorKeys = new Set(CATEGORY_EMOJIS.map((item) => item.key));
  for (const key of EXPECTED_CATEGORY_KEYS) {
    assert.ok(generatorKeys.has(key), `CATEGORY_EMOJIS missing key: ${key}`);
  }

  const all67Expected = [
    ...EXPECTED_CATEGORY_KEYS,
    ...EXPECTED_EXPRESSION_KEYS,
  ];
  const configuredKeys = Object.keys(customEmojisConfig.customEmojis);
  assert.equal(
    configuredKeys.length,
    67,
    "customEmojis must contain all 67 keys",
  );
  for (const key of all67Expected) {
    assert.ok(
      key in customEmojisConfig.customEmojis,
      `customEmojis missing key: ${key}`,
    );
    assert.ok(
      key in customEmojisConfig.fallbackEmojis,
      `fallbackEmojis missing key: ${key}`,
    );
  }
});

test("M2: Active snake_case chibi PNGs in Naura_Expression are valid RGBA images", () => {
  const all67Keys = [...EXPECTED_CATEGORY_KEYS, ...EXPECTED_EXPRESSION_KEYS];
  const migratedFiles = all67Keys
    .map((key) => ({ key, filePath: path.join(EXPRESSION_DIR, `${key}.png`) }))
    .filter((entry) => fs.existsSync(entry.filePath));

  assert.ok(
    migratedFiles.length >= 60,
    `Expected at least 60 migrated snake_case PNGs in Naura_Expression, found ${migratedFiles.length}`,
  );

  for (const { key, filePath } of migratedFiles) {
    const buf = fs.readFileSync(filePath);
    assert.ok(
      buf.length > 50 * 1024 && buf.length < MAX_CHIBI_PNG_BYTES,
      `${key}.png byte size (${buf.length}) must be between 50 KB and 5 MB`,
    );
    const parsed = parsePngHeader(buf);
    assert.ok(parsed, `${key}.png must have valid PNG binary header`);
    assert.equal(parsed.bitDepth, 8, `${key}.png must be 8-bit`);
    assert.equal(parsed.colorType, 6, `${key}.png must be RGBA (colorType 6)`);
    assert.equal(parsed.width, parsed.height, `${key}.png must be square`);
    assert.ok(parsed.width >= 128, `${key}.png width must be >= 128px`);
  }
});

test("M2: All 50 category keys resolve to valid Discord tags or Unicode fallbacks without placeholders", () => {
  const discordTagRegex = /^<(a)?:[a-zA-Z0-9_]{2,32}:(\d{17,20})>$/;
  for (const key of EXPECTED_CATEGORY_KEYS) {
    const resolved = customEmojisConfig.getCustomEmoji(key);
    assert.ok(
      typeof resolved === "string" && resolved.trim().length > 0,
      `getCustomEmoji("${key}") must return a non-empty string`,
    );
    assert.ok(
      !resolved.includes("ID_PLACEHOLDER"),
      `getCustomEmoji("${key}") leaked ID_PLACEHOLDER: ${resolved}`,
    );
    const raw = customEmojisConfig.customEmojis[key];
    if (customEmojisConfig.isCustomEmojiConfigured(raw)) {
      assert.match(
        resolved,
        discordTagRegex,
        `Configured tag for ${key} must have valid snowflake ID`,
      );
    } else {
      assert.equal(resolved, customEmojisConfig.fallbackEmojis[key]);
    }
  }
});

test("M2: Legacy & split UI emoji tables (emojis_base, emojis_game, emojis_media) contain clean entries", () => {
  const tables = [
    ["emojis_base.js", emojisBase],
    ["emojis_game.js", emojisGame],
    ["emojis_media.js", emojisMedia],
  ];

  for (const [name, table] of tables) {
    const entries = Object.entries(table);
    assert.ok(
      entries.length > 50,
      `${name} must export populated emoji entries`,
    );
    for (const [key, val] of entries) {
      assert.ok(
        typeof val === "string" && val.trim().length > 0,
        `${name}.${key} must be a non-empty string`,
      );
      assert.ok(
        !val.includes("ID_PLACEHOLDER"),
        `${name}.${key} must not contain ID_PLACEHOLDER`,
      );
      if (val.startsWith("<")) {
        assert.match(
          val,
          /^<a?:\w+:\d{17,20}>$/,
          `${name}.${key} malformed Discord emoji tag: ${val}`,
        );
      }
    }
  }
});
