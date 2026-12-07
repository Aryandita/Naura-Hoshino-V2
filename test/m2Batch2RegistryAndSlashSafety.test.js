"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const acorn = require("acorn");

const REPO_ROOT = path.resolve(__dirname, "..");

const customEmojisConfig = require("../src/config/ui/customEmojis");
const templateConfig = require("../src/config/ui/customEmojis.template");
const emojisBase = require("../src/config/ui/emojis_base");
const emojisGame = require("../src/config/ui/emojis_game");
const emojisMedia = require("../src/config/ui/emojis_media");
const ui = require("../src/config/ui");

const BATCH_2_KEYS = [
  "ui_party",
  "rpg_castle",
  "ui_user",
  "rpg_scroll",
  "ui_palette",
  "ui_location",
  "ui_crown",
  "ui_cart",
  "ui_alarm",
  "ui_search",
  "arcade_hanafuda",
  "ui_calendar",
  "ui_gear",
  "ui_trash",
  "rpg_droplet",
  "ui_info",
  "ui_rocket",
  "ui_link",
];

const M3_NEW_27_KEYS = [
  "season_autumn",
  "music_headphones",
  "rpg_paw",
  "ui_broom",
  "ui_medal_bronze",
  "ui_medal_gold",
  "ui_medal_silver",
  "ui_home",
  "ui_recycle",
  "music_autoplay",
  "music_filter",
  "music_loop",
  "music_lyrics",
  "music_playpause",
  "music_shuffle",
  "music_stop",
  "music_vol_down",
  "music_vol_up",
  "nav_first",
  "nav_last",
  "nav_next",
  "nav_prev",
  "ui_rename",
  "ui_restart",
  "voice_hide",
  "voice_stage",
  "voice_unhide",
];

const BATCH_6_ARCADE_9_KEYS = [
  "arcade_cup",
  "arcade_fist",
  "arcade_race",
  "arcade_toygun",
  "arcade_scissors",
  "arcade_tictactoe",
  "arcade_wordle",
  "arcade_elephant",
  "arcade_ant",
  "ui_wave",
];

const CUSTOM_TAG_REGEX = /<a?:\w+:(?:\d+|ID_PLACEHOLDER)>/;
const CONFIGURED_TAG_REGEX = /^<a?:\w+:\d{17,20}>$/;

function collectJsFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      collectJsFiles(full, out);
    } else if (
      ent.isFile() &&
      ent.name.endsWith(".js") &&
      !ent.name.endsWith(".test.js") &&
      !ent.name.endsWith(".spec.js")
    ) {
      out.push(full);
    }
  }
  return out;
}

function getCalleeName(callee) {
  if (!callee) return null;
  if (callee.type === "Identifier") return callee.name;
  if (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.type === "Identifier"
  ) {
    return callee.property.name;
  }
  return null;
}

function getPropKeyName(node) {
  if (!node || !node.key) return null;
  if (!node.computed && node.key.type === "Identifier") return node.key.name;
  if (node.key.type === "Literal") return String(node.key.value);
  return null;
}

function getChainRootText(callNode, code) {
  let cur = callNode;
  while (
    cur &&
    cur.type === "CallExpression" &&
    cur.callee.type === "MemberExpression"
  ) {
    cur = cur.callee.object;
  }
  return cur ? code.slice(cur.start, cur.end) : "";
}

function subtreeHasForbiddenEmoji(node) {
  let hit = null;
  (function scan(n) {
    if (!n || typeof n !== "object" || hit) return;
    if (n.type === "CallExpression") {
      const name = getCalleeName(n.callee);
      if (
        name === "getEmoji" ||
        name === "getExpressionEmoji" ||
        name === "getCustomEmoji"
      ) {
        hit = `call:${name}`;
        return;
      }
    }
    if (n.type === "Literal" && typeof n.value === "string") {
      if (CUSTOM_TAG_REGEX.test(n.value)) {
        hit = `literal:${n.value}`;
        return;
      }
    }
    if (n.type === "TemplateElement") {
      if (CUSTOM_TAG_REGEX.test(n.value.cooked || "")) {
        hit = `template:${n.value.cooked}`;
        return;
      }
    }
    for (const k of Object.keys(n)) {
      if (
        k === "type" ||
        k === "start" ||
        k === "end" ||
        k === "loc" ||
        k === "range"
      ) {
        continue;
      }
      const v = n[k];
      if (Array.isArray(v)) v.forEach(scan);
      else if (v && typeof v.type === "string") scan(v);
    }
  })(node);
  return hit;
}

function subtreeHasParseEmoji(node) {
  let hit = false;
  (function scan(n) {
    if (!n || typeof n !== "object" || hit) return;
    if (
      n.type === "CallExpression" &&
      getCalleeName(n.callee) === "parseEmoji"
    ) {
      hit = true;
      return;
    }
    for (const k of Object.keys(n)) {
      if (
        k === "type" ||
        k === "start" ||
        k === "end" ||
        k === "loc" ||
        k === "range"
      ) {
        continue;
      }
      const v = n[k];
      if (Array.isArray(v)) v.forEach(scan);
      else if (v && typeof v.type === "string") scan(v);
    }
  })(node);
  return hit;
}

test("M2/M3 Registry: 67 core + 252 unicodeReplacement = 319 with template parity and wired Portal IDs", () => {
  assert.equal(Object.keys(customEmojisConfig.customEmojis).length, 67);
  assert.equal(Object.keys(customEmojisConfig.fallbackEmojis).length, 67);
  assert.equal(
    Object.keys(customEmojisConfig.unicodeReplacementEmojis).length,
    252,
  );
  assert.equal(
    Object.keys(customEmojisConfig.unicodeReplacementFallbacks).length,
    252,
  );

  // Template parity across all 319 entries + KEY_ALIASES
  assert.deepEqual(
    Object.keys(templateConfig.customEmojis),
    Object.keys(customEmojisConfig.customEmojis),
  );
  assert.deepEqual(
    templateConfig.fallbackEmojis,
    customEmojisConfig.fallbackEmojis,
  );
  assert.deepEqual(
    Object.keys(templateConfig.unicodeReplacementEmojis),
    Object.keys(customEmojisConfig.unicodeReplacementEmojis),
  );
  assert.deepEqual(
    templateConfig.unicodeReplacementFallbacks,
    customEmojisConfig.unicodeReplacementFallbacks,
  );
  assert.deepEqual(templateConfig.KEY_ALIASES, customEmojisConfig.KEY_ALIASES);

  // All 18 Batch-2 keys, 27 M3 keys, and 9 Batch-6 arcade keys present and configured in unicodeReplacement maps
  for (const key of [
    ...BATCH_2_KEYS,
    ...M3_NEW_27_KEYS,
    ...BATCH_6_ARCADE_9_KEYS,
  ]) {
    assert.ok(
      key in customEmojisConfig.unicodeReplacementEmojis,
      `Missing ${key} in unicodeReplacementEmojis`,
    );
    assert.ok(
      key in customEmojisConfig.unicodeReplacementFallbacks,
      `Missing ${key} in unicodeReplacementFallbacks`,
    );
    assert.ok(
      customEmojisConfig.isCustomEmojiConfigured(
        customEmojisConfig.unicodeReplacementEmojis[key],
      ),
      `Expected configured Discord ID for ${key}`,
    );
  }

  // Legacy custom Discord tags on colliding short names must NOT be overwritten
  assert.match(emojisBase.party, CONFIGURED_TAG_REGEX);
  assert.match(emojisBase.alarm, CONFIGURED_TAG_REGEX);
  assert.match(emojisBase.search, CONFIGURED_TAG_REGEX);
  assert.match(emojisBase.info, CONFIGURED_TAG_REGEX);
  assert.match(emojisGame.trash, CONFIGURED_TAG_REGEX);

  // Zero duplicate keys across emojis_base, emojis_game, emojis_media
  const allKeys = [
    ...Object.keys(emojisBase),
    ...Object.keys(emojisGame),
    ...Object.keys(emojisMedia),
  ];
  assert.equal(new Set(allKeys).size, allKeys.length);
});

test("M2/M3 Resolution: ui.getEmoji and ui.parseEmoji resolve all 319 keys cleanly without ID_PLACEHOLDER", () => {
  const all319Keys = [
    ...Object.keys(customEmojisConfig.customEmojis),
    ...Object.keys(customEmojisConfig.unicodeReplacementEmojis),
  ];
  assert.equal(all319Keys.length, 319);

  for (const key of all319Keys) {
    const resolved = ui.getEmoji(key);
    assert.equal(
      typeof resolved,
      "string",
      `ui.getEmoji("${key}") must be a string`,
    );
    assert.ok(resolved.length > 0, `ui.getEmoji("${key}") must not be empty`);
    assert.ok(
      !resolved.includes("ID_PLACEHOLDER"),
      `ui.getEmoji("${key}") leaked ID_PLACEHOLDER: ${resolved}`,
    );

    const parsed = ui.parseEmoji(resolved);
    assert.ok(
      parsed && typeof parsed === "object",
      `ui.parseEmoji failed for ${key}`,
    );
    assert.ok(
      typeof parsed.name === "string" &&
        !parsed.name.includes("ID_PLACEHOLDER"),
      `ui.parseEmoji("${key}").name invalid: ${JSON.stringify(parsed)}`,
    );
  }

  // Explicit parseEmoji check for Discord tag vs Unicode placeholder fallback across all 18 Batch-2 keys
  for (const key of BATCH_2_KEYS) {
    assert.deepEqual(ui.parseEmoji(`<:${key}:123456789012345678>`), {
      animated: false,
      name: key,
      id: "123456789012345678",
    });
    const resolved = ui.getEmoji(key);
    const parsed = ui.parseEmoji(resolved);
    if (
      customEmojisConfig.isCustomEmojiConfigured(
        customEmojisConfig.unicodeReplacementEmojis[key],
      )
    ) {
      assert.ok(parsed.id);
    } else {
      const expectedFallback =
        customEmojisConfig.unicodeReplacementFallbacks[key];
      assert.equal(resolved, expectedFallback);
      assert.deepEqual(parsed, { name: expectedFallback });
    }
  }

  // All 158 KEY_ALIASES resolve cleanly via ui.getEmoji(alias) without ID_PLACEHOLDER or null
  const aliasKeys = Object.keys(customEmojisConfig.KEY_ALIASES);
  assert.equal(aliasKeys.length, 158);
  for (const alias of aliasKeys) {
    const resolved = ui.getEmoji(alias);
    assert.equal(
      typeof resolved,
      "string",
      `ui.getEmoji("${alias}") must be a string`,
    );
    assert.ok(resolved.length > 0, `ui.getEmoji("${alias}") must not be empty`);
    assert.ok(
      !resolved.includes("ID_PLACEHOLDER"),
      `ui.getEmoji("${alias}") leaked ID_PLACEHOLDER: ${resolved}`,
    );
    const parsed = ui.parseEmoji(resolved);
    assert.ok(
      parsed && typeof parsed === "object",
      `ui.parseEmoji failed for alias ${alias}`,
    );
    assert.ok(
      typeof parsed.name === "string" &&
        !parsed.name.includes("ID_PLACEHOLDER"),
      `ui.parseEmoji("${alias}").name invalid: ${JSON.stringify(parsed)}`,
    );
  }
});

test("M2 AST Safety: plugin/ and src/interactions/ keep slash descriptions, plain-text UI, and button labels free of custom emoji tags", () => {
  const files = [
    ...collectJsFiles(path.join(REPO_ROOT, "plugin")),
    ...collectJsFiles(path.join(REPO_ROOT, "src/interactions")),
  ];
  assert.ok(files.length >= 300);

  const violations = [];

  for (const file of files) {
    const rel = path.relative(REPO_ROOT, file).replace(/\\/g, "/");
    const code = fs.readFileSync(file, "utf8");
    const ast = acorn.parse(code, {
      ecmaVersion: 2024,
      sourceType: "script",
      ranges: true,
      locations: true,
    });

    const embedVarNames = new Set();
    const modalVarNames = new Set();
    (function collectVars(n) {
      if (!n || typeof n !== "object") return;
      if (
        n.type === "VariableDeclarator" &&
        n.id.type === "Identifier" &&
        n.init
      ) {
        const initText = code.slice(n.init.start, n.init.end);
        if (/new\s+EmbedBuilder\b/.test(initText)) embedVarNames.add(n.id.name);
        if (/new\s+ModalBuilder\b/.test(initText)) modalVarNames.add(n.id.name);
      }
      for (const k of Object.keys(n)) {
        if (
          k === "type" ||
          k === "start" ||
          k === "end" ||
          k === "loc" ||
          k === "range"
        )
          continue;
        const v = n[k];
        if (Array.isArray(v)) v.forEach(collectVars);
        else if (v && typeof v.type === "string") collectVars(v);
      }
    })(ast);

    (function walk(node, ancestors) {
      if (!node || typeof node !== "object") return;

      if (node.type === "CallExpression") {
        const name = getCalleeName(node.callee);
        const rootText = getChainRootText(node, code);

        if (name === "setDescription") {
          const isEmbed =
            /EmbedBuilder/.test(rootText) || embedVarNames.has(rootText.trim());
          if (!isEmbed && node.arguments[0]) {
            const hit = subtreeHasForbiddenEmoji(node.arguments[0]);
            if (hit)
              violations.push(
                `${rel}:${node.loc.start.line} slash .setDescription (${hit})`,
              );
          }
        }

        if (
          [
            "setAuthor",
            "setFooter",
            "addChoices",
            "choice",
            "setPlaceholder",
            "setLabel",
          ].includes(name)
        ) {
          for (const arg of node.arguments) {
            const hit = subtreeHasForbiddenEmoji(arg);
            if (hit)
              violations.push(
                `${rel}:${node.loc.start.line} .${name} (${hit})`,
              );
          }
        }

        if (
          name === "setTitle" &&
          (/ModalBuilder/.test(rootText) || modalVarNames.has(rootText.trim()))
        ) {
          const hit = subtreeHasForbiddenEmoji(node.arguments[0]);
          if (hit)
            violations.push(
              `${rel}:${node.loc.start.line} ModalBuilder.setTitle (${hit})`,
            );
        }

        if (
          name === "parseEmoji" &&
          node.arguments.some(subtreeHasParseEmoji)
        ) {
          violations.push(
            `${rel}:${node.loc.start.line} nested parseEmoji(parseEmoji(...))`,
          );
        }

        if (name === "setEmoji" && node.callee.type === "MemberExpression") {
          let cur = node.callee.object;
          while (
            cur &&
            cur.type === "CallExpression" &&
            cur.callee.type === "MemberExpression"
          ) {
            if (getCalleeName(cur.callee) === "setEmoji") {
              violations.push(
                `${rel}:${node.loc.start.line} duplicate .setEmoji(...) on builder chain`,
              );
              break;
            }
            cur = cur.callee.object;
          }
        }
      }

      if (
        node.type === "TemplateLiteral" &&
        node.expressions.some(subtreeHasParseEmoji)
      ) {
        violations.push(
          `${rel}:${node.loc.start.line} parseEmoji(...) inside TemplateLiteral`,
        );
      }

      if (
        node.type === "BinaryExpression" &&
        node.operator === "+" &&
        (subtreeHasParseEmoji(node.left) || subtreeHasParseEmoji(node.right))
      ) {
        violations.push(
          `${rel}:${node.loc.start.line} parseEmoji(...) inside + string concatenation`,
        );
      }

      if (node.type === "Property") {
        const k = getPropKeyName(node);
        if (k === "authorName" || k === "footerText" || k === "label") {
          const hit = subtreeHasForbiddenEmoji(node.value);
          if (hit)
            violations.push(`${rel}:${node.loc.start.line} ${k} (${hit})`);
        }
        if (k === "name") {
          const obj = ancestors[ancestors.length - 1];
          if (obj && obj.type === "ObjectExpression") {
            const propNames = obj.properties.map(getPropKeyName);
            if (
              propNames.includes("type") &&
              !propNames.includes("value") &&
              !propNames.includes("inline")
            ) {
              const hit = subtreeHasForbiddenEmoji(node.value);
              if (hit)
                violations.push(
                  `${rel}:${node.loc.start.line} contextMenu.name (${hit})`,
                );
            }
          }
        }
      }

      const nextAnc = [...ancestors, node];
      for (const k of Object.keys(node)) {
        if (
          k === "type" ||
          k === "start" ||
          k === "end" ||
          k === "loc" ||
          k === "range"
        )
          continue;
        const v = node[k];
        if (Array.isArray(v)) v.forEach((x) => walk(x, nextAnc));
        else if (v && typeof v.type === "string") walk(v, nextAnc);
      }
    })(ast, []);
  }

  assert.deepEqual(violations, []);
});

test("M2/M3 Docs & Em-Dash: docs/CUSTOM_EMOJI_LIST.md and customEmojis.js have zero em-dashes, zero ID_PLACEHOLDER, and document all 203 keys", () => {
  const docPath = path.join(REPO_ROOT, "docs/CUSTOM_EMOJI_LIST.md");
  const cePath = path.join(REPO_ROOT, "src/config/ui/customEmojis.js");
  const tplPath = path.join(
    REPO_ROOT,
    "src/config/ui/customEmojis.template.js",
  );

  const docContent = fs.readFileSync(docPath, "utf8");
  const ceContent = fs.readFileSync(cePath, "utf8");
  const tplContent = fs.readFileSync(tplPath, "utf8");

  assert.equal(
    docContent.includes("\u2014"),
    false,
    "docs/CUSTOM_EMOJI_LIST.md must not contain em-dash",
  );
  assert.equal(
    ceContent.includes("\u2014"),
    false,
    "customEmojis.js must not contain em-dash",
  );
  assert.equal(
    tplContent.includes("\u2014"),
    false,
    "customEmojis.template.js must not contain em-dash",
  );

  assert.equal(
    ceContent.includes("ID_PLACEHOLDER"),
    false,
    "customEmojis.js must have zero ID_PLACEHOLDER",
  );
  assert.equal(
    docContent.includes("ID_PLACEHOLDER"),
    false,
    "docs/CUSTOM_EMOJI_LIST.md must have zero ID_PLACEHOLDER",
  );

  assert.ok(
    docContent.includes("203"),
    "docs/CUSTOM_EMOJI_LIST.md must reference 203 total emojis",
  );
  assert.ok(
    docContent.includes("136"),
    "docs/CUSTOM_EMOJI_LIST.md must reference 136 unicode replacement keys",
  );
  for (const key of [
    ...BATCH_2_KEYS,
    ...M3_NEW_27_KEYS,
    ...BATCH_6_ARCADE_9_KEYS,
  ]) {
    assert.ok(
      docContent.includes(`\`${key}\``),
      `docs/CUSTOM_EMOJI_LIST.md missing key ${key}`,
    );
  }
});
