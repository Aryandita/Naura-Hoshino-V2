// Lokasi: test/m3ManifestConfig.test.js
// Automated Test Suite for Milestone M3: Active Custom Emoji Config, Template Parity & Fallback Resolution
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ui = require("../src/config/ui");
const { parseEmoji, stripCustomEmojis } = require("../src/config/ui/helpers");

const ROOT_DIR = path.resolve(__dirname, "..");
const ACTIVE_CONFIG_PATH = path.join(ROOT_DIR, "src/config/ui/customEmojis.js");
const TEMPLATE_PATH = path.join(
  ROOT_DIR,
  "src/config/ui/customEmojis.template.js",
);

test("M3 Config: Active customEmojis.js exports 67 keys, resolves Discord IDs & Unicode fallbacks safely", () => {
  assert.ok(
    fs.existsSync(ACTIVE_CONFIG_PATH),
    "src/config/ui/customEmojis.js must exist",
  );
  const raw = fs.readFileSync(ACTIVE_CONFIG_PATH, "utf8");
  assert.ok(
    !raw.includes("\u2014"),
    "customEmojis.js must not contain any em-dash characters",
  );

  const active = require(ACTIVE_CONFIG_PATH);
  assert.equal(typeof active.getCustomEmoji, "function");
  assert.equal(typeof active.isCustomEmojiConfigured, "function");
  assert.equal(typeof active.customEmojis, "object");
  assert.equal(typeof active.fallbackEmojis, "object");

  const keys = Object.keys(active.customEmojis);
  assert.equal(
    keys.length,
    67,
    "Active customEmojis must define 67 canonical keys",
  );
  assert.equal(Object.keys(active.fallbackEmojis).length, 67);

  let configuredCount = 0;
  for (const key of keys) {
    assert.ok(key in active, `Top-level export missing key "${key}"`);
    const resolved = active.getCustomEmoji(key);
    assert.ok(
      resolved && !resolved.includes("ID_PLACEHOLDER"),
      `Placeholder leaked for ${key}`,
    );

    if (active.isCustomEmojiConfigured(active.customEmojis[key])) {
      configuredCount++;
      assert.equal(resolved, active.customEmojis[key]);
    } else {
      assert.equal(resolved, active.fallbackEmojis[key]);
    }

    const parsed = parseEmoji(resolved);
    assert.ok(parsed && parsed.name, `parseEmoji failed for ${key}`);
  }

  assert.ok(
    configuredCount >= 66,
    `Expected at least 66 configured Discord emojis in active map, got ${configuredCount}`,
  );
  // Explicit verification of placeholder fallback behavior when slot has ID_PLACEHOLDER
  if (!active.isCustomEmojiConfigured(active.customEmojis.naura_donate)) {
    assert.equal(active.getCustomEmoji("naura_donate"), "☕");
  }
});

test("M3 Config Template: customEmojis.template.js maintains exact parity with active config", () => {
  assert.ok(
    fs.existsSync(TEMPLATE_PATH),
    "src/config/ui/customEmojis.template.js must exist",
  );
  const raw = fs.readFileSync(TEMPLATE_PATH, "utf8");
  assert.ok(
    !raw.includes("\u2014"),
    "customEmojis.template.js must not contain any em-dash characters",
  );

  const active = require(ACTIVE_CONFIG_PATH);
  const template = require(TEMPLATE_PATH);

  const activeKeys = Object.keys(active.customEmojis).sort();
  const templateKeys = Object.keys(template.customEmojis).sort();
  assert.deepEqual(
    templateKeys,
    activeKeys,
    "Template keys must match active customEmojis keys",
  );
  assert.deepEqual(
    template.fallbackEmojis,
    active.fallbackEmojis,
    "Template fallbackEmojis must stay synced with active config",
  );

  for (const key of templateKeys) {
    const val = template[key];
    assert.ok(
      val.includes("ID_PLACEHOLDER"),
      `Template slot "${key}" should preserve ID_PLACEHOLDER`,
    );
    assert.equal(template.isCustomEmojiConfigured(val), false);
    assert.equal(template.getCustomEmoji(key), template.fallbackEmojis[key]);
  }
});

test("M3 UI Integration: isCustomEmojiConfigured, ui.getEmoji, and stripCustomEmojis validation", () => {
  const active = require(ACTIVE_CONFIG_PATH);

  assert.equal(
    active.isCustomEmojiConfigured("<:naura_core:123456789012345678>"),
    true,
  );
  assert.equal(
    active.isCustomEmojiConfigured("<a:naura_happy:987654321098765432>"),
    true,
  );
  assert.equal(
    active.isCustomEmojiConfigured("<:invalid_name:notdigits>"),
    false,
  );
  assert.equal(active.isCustomEmojiConfigured("😊"), false);
  assert.equal(active.isCustomEmojiConfigured(null), false);
  assert.equal(active.isCustomEmojiConfigured(undefined), false);
  assert.equal(active.getCustomEmoji(null), null);

  // ui.getEmoji priority: configured customEmojis -> emojis tables -> fallback
  const coreEmoji = ui.getEmoji("naura_core");
  assert.match(coreEmoji, /^<:naura_core:\d{17,20}>$/);
  const parsedCore = ui.parseEmoji(coreEmoji);
  assert.equal(parsedCore.animated, false);
  assert.equal(parsedCore.name, "naura_core");

  const donateEmoji = ui.getEmoji("naura_donate");
  assert.ok(
    typeof donateEmoji === "string" &&
      donateEmoji.length > 0 &&
      !donateEmoji.includes("ID_PLACEHOLDER"),
  );

  const successExpr = ui.getExpressionEmoji("success");
  assert.match(successExpr, /^<a?:[a-zA-Z0-9_]{2,32}:\d{17,20}>$/);

  const cleaned = stripCustomEmojis(
    `Status ${coreEmoji} Siap <a:test:123456789012345678>`,
  );
  assert.equal(cleaned, "Status  Siap");
});
