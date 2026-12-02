// Lokasi: test/m1ExpressionEmojis.test.js
// Automated Test Suite for Milestone M1: Active Expression Artwork & NauraExpression Contract
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const nauraExpression = require("../src/utils/nauraExpression");
const {
  EXPRESSION_AVATARS,
} = require("../dashboard/routes/dashboardAssetPaths");
const { parsePngHeader } = require("../tests/e2e/helpers/emojiTestHelper");

const EXPRESSION_DIR = nauraExpression.EXPRESSION_DIR;
const MAX_HIGHRES_BYTES = 5 * 1024 * 1024; // 5 MB safe limit for Discord attachments
const MAX_ICON_BYTES = 256 * 1024; // 256 KB Discord custom emoji limit

const UI_BADGE_FILES = [
  "NauraAdishaDiamond.png",
  "NauraBattle.png",
  "NauraError.png",
  "NauraGameMedal.png",
  "NauraLoading.png",
  "NauraLocked.png",
  "NauraMoney.png",
  "NauraMusic.png",
  "NauraSuccess.png",
  "NauraWarning.png",
];

function readValidRgbaPng(filePath) {
  assert.ok(fs.existsSync(filePath), `File must exist: ${filePath}`);
  const buf = fs.readFileSync(filePath);
  const parsed = parsePngHeader(buf);
  assert.ok(parsed, `Invalid PNG binary header: ${filePath}`);
  assert.equal(parsed.bitDepth, 8, `Bit depth must be 8-bit: ${filePath}`);
  assert.equal(parsed.colorType, 6, `Color type must be 6 (RGBA): ${filePath}`);
  return { buf, parsed };
}

test("M1: All 17 canonical Naura expressions exist and resolve via nauraExpression", async (t) => {
  assert.equal(
    nauraExpression.EXPRESSIONS.length,
    17,
    "nauraExpression.EXPRESSIONS must define exactly 17 canonical expressions",
  );
  assert.ok(
    fs.existsSync(EXPRESSION_DIR),
    `Active expression directory must exist: ${EXPRESSION_DIR}`,
  );

  for (const expr of nauraExpression.EXPRESSIONS) {
    await t.test(`Expression asset & resolver: ${expr}`, () => {
      // TitleCase expression artwork used by dashboard / legacy UI remains intact
      const titleFile = path.join(EXPRESSION_DIR, `${expr}.png`);
      const { buf, parsed } = readValidRgbaPng(titleFile);
      assert.ok(
        buf.length > 100 * 1024 && buf.length < MAX_HIGHRES_BYTES,
        `${expr}.png size (${buf.length} bytes) must be between 100 KB and 5 MB`,
      );
      assert.ok(
        parsed.width >= 600 && parsed.height >= 600,
        `${expr}.png dimensions (${parsed.width}x${parsed.height}) must be >= 600px`,
      );
      assert.ok(
        Math.max(parsed.width / parsed.height, parsed.height / parsed.width) <=
          1.15,
        `${expr}.png aspect ratio must remain balanced`,
      );

      // Runtime path resolution (migrated chibi snake_case or TitleCase fallback)
      assert.equal(
        nauraExpression.exists(expr),
        true,
        `nauraExpression.exists("${expr}") must return true`,
      );
      const resolvedPath = nauraExpression.getPath(expr);
      assert.ok(
        resolvedPath && fs.existsSync(resolvedPath),
        `Resolved path must exist: ${resolvedPath}`,
      );
      readValidRgbaPng(resolvedPath);

      // Discord custom emoji tag resolution
      const emojiTag = nauraExpression.getEmoji(expr);
      assert.match(
        emojiTag,
        /^<a?:[a-zA-Z0-9_]{2,32}:\d{17,20}>$/,
        `getEmoji("${expr}") must return valid Discord custom emoji tag, got "${emojiTag}"`,
      );
    });
  }
});

test("M1: Dashboard EXPRESSION_AVATARS and 10 UI badge PNGs are valid RGBA assets", async (t) => {
  assert.ok(
    EXPRESSION_AVATARS.length >= 5,
    "EXPRESSION_AVATARS must not be empty",
  );
  for (const url of EXPRESSION_AVATARS) {
    const filePath = path.join(
      EXPRESSION_DIR,
      path.basename(decodeURIComponent(url)),
    );
    readValidRgbaPng(filePath);
  }

  for (const filename of UI_BADGE_FILES) {
    await t.test(`UI badge PNG: ${filename}`, () => {
      const filePath = path.join(EXPRESSION_DIR, filename);
      const { buf, parsed } = readValidRgbaPng(filePath);
      if (filename === "NauraBattle.png") {
        assert.equal(
          parsed.width,
          parsed.height,
          "NauraBattle.png must be square",
        );
        assert.ok(parsed.width >= 128 && buf.length < MAX_HIGHRES_BYTES);
      } else {
        assert.equal(parsed.width, 128, `${filename} width must be 128px`);
        assert.equal(parsed.height, 128, `${filename} height must be 128px`);
        assert.ok(
          buf.length < MAX_ICON_BYTES,
          `${filename} size (${buf.length} bytes) must stay strictly < 256 KB`,
        );
      }
    });
  }
});

test("M1: nauraExpression mood routing, attachment naming, and decorate() safety", () => {
  nauraExpression.clearCache();

  // Case-insensitive and alias resolution
  assert.equal(nauraExpression.resolveExpression("blow_kiss"), "Blow kiss");
  assert.equal(nauraExpression.resolveExpression("awkward"), "Akward");
  assert.equal(nauraExpression.resolveExpression("think"), "Thinking");
  assert.equal(nauraExpression.resolveExpression("unknown_mood_xyz"), "Happy");
  assert.equal(nauraExpression.resolveExpression(""), "Happy");

  // Image moment gating
  assert.equal(nauraExpression.shouldAttachImage("success"), true);
  assert.equal(nauraExpression.shouldAttachImage("loading"), false);

  // Safe attachment:// URL without spaces
  const blowKissAtt = nauraExpression.getAttachment("Blow kiss");
  assert.ok(blowKissAtt, "getAttachment('Blow kiss') must resolve");
  assert.equal(blowKissAtt.fileName, "naura_blow_kiss.png");
  assert.equal(blowKissAtt.url, "attachment://naura_blow_kiss.png");
  assert.ok(
    !blowKissAtt.fileName.includes(" "),
    "Attachment filename must never contain spaces",
  );

  // decorate() respects moment threshold unless force: true
  const makeMockEmbed = () => ({
    thumb: null,
    image: null,
    author: null,
    setThumbnail(v) {
      this.thumb = v;
    },
    setImage(v) {
      this.image = v;
    },
    setAuthor(v) {
      this.author = v;
    },
  });

  const nonMoment = nauraExpression.decorate(makeMockEmbed(), "loading");
  assert.equal(nonMoment.files.length, 0);
  assert.equal(nonMoment.expression, null);

  const forcedMoment = nauraExpression.decorate(makeMockEmbed(), "loading", {
    as: "image",
    force: true,
  });
  assert.equal(forcedMoment.files.length, 1);
  assert.equal(forcedMoment.expression, "Thinking");
  assert.ok(forcedMoment.embed.image.startsWith("attachment://"));
});
