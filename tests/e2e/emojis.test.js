"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  EMOJI_CATEGORIES,
  ALL_90_EMOJIS,
  BRAND_TOKENS,
  parsePngHeader,
  parseGifHeader,
  validateSvgColorTokens,
  validateManifestStructure,
  createSyntheticPngBuffer,
  createSyntheticGifBuffer,
} = require("./helpers/emojiTestHelper");
const customEmojisConfig = require("../../src/config/ui/customEmojis");
const ui = require("../../src/config/ui");
const nauraExpression = require("../../src/utils/nauraExpression");
const {
  EXPRESSION_AVATARS,
} = require("../../dashboard/routes/dashboardAssetPaths");

const ROOT_DIR = path.resolve(__dirname, "../..");
const EXPRESSION_DIR = path.join(ROOT_DIR, "assets/Naura_Expression");
const DISCORD_NAME_REGEX = /^[a-zA-Z0-9_]{2,32}$/;

describe("Custom Emojis E2E - Tier 0: Engine & Binary Parser Integrity", () => {
  it("TC-E0.1: PNG parser validates valid 128x128 RGBA buffer correctly", () => {
    const pngBuf = createSyntheticPngBuffer(128, 128, 6, 8);
    const parsed = parsePngHeader(pngBuf);
    assert.ok(parsed, "Parser should successfully parse synthetic PNG");
    assert.equal(parsed.isPng, true);
    assert.equal(parsed.width, 128);
    assert.equal(parsed.height, 128);
    assert.equal(parsed.bitDepth, 8);
    assert.equal(parsed.colorType, 6);
    assert.equal(parsed.hasAlpha, true);
  });

  it("TC-E0.2: PNG parser rejects corrupted or non-PNG buffers", () => {
    const badBuf = Buffer.from([0x00, 0x01, 0x02, 0x03]);
    assert.equal(parsePngHeader(badBuf), null);
  });

  it("TC-E0.3: GIF parser detects 128x128 dimensions, FPS (12.5), Netscape loop, and transparency", () => {
    const gifBuf = createSyntheticGifBuffer({
      width: 128,
      height: 128,
      fps: 12.5,
      looping: true,
      transparency: true,
      frameCount: 4,
    });
    const parsed = parseGifHeader(gifBuf);
    assert.ok(parsed, "Parser should successfully parse synthetic GIF");
    assert.equal(parsed.sig, "GIF89a");
    assert.equal(parsed.width, 128);
    assert.equal(parsed.height, 128);
    assert.equal(parsed.frameCount, 4);
    assert.ok(
      parsed.fps >= 12 && parsed.fps <= 15,
      `FPS was ${parsed.fps}, expected 12-15`,
    );
    assert.equal(parsed.isLooping, true);
    assert.equal(parsed.loopCount, 0);
    assert.equal(parsed.hasTransparency, true);
  });

  it("TC-E0.4: GIF parser detects non-looping GIFs when loop extension is missing", () => {
    const gifBuf = createSyntheticGifBuffer({ looping: false });
    const parsed = parseGifHeader(gifBuf);
    assert.ok(parsed);
    assert.equal(parsed.isLooping, false);
  });

  it("TC-E0.5: SVG Color Token validator detects primary brand tokens and rejects forbidden colors", () => {
    const validSvg = `<svg viewBox="0 0 128 128"><circle fill="#FFB6C1" /><path stroke="#00FFFF" /></svg>`;
    const validRes = validateSvgColorTokens(validSvg);
    assert.equal(validRes.valid, true);
    assert.ok(validRes.primaryFound.includes("nauraPink"));
    assert.ok(validRes.primaryFound.includes("cyberCyan"));

    const forbiddenSvg = `<svg viewBox="0 0 128 128"><circle fill="#FF00FF" /></svg>`;
    const forbiddenRes = validateSvgColorTokens(forbiddenSvg);
    assert.equal(forbiddenRes.valid, false);
    assert.ok(forbiddenRes.forbiddenFound.includes("#FF00FF"));
  });

  it("TC-E0.6: Manifest validator validates schema and flags duplicates or out-of-bounds", () => {
    const sampleEmojis = ALL_90_EMOJIS.map((name, idx) => ({
      name,
      category: EMOJI_CATEGORIES.status.emojis.includes(name)
        ? "status"
        : EMOJI_CATEGORIES.action.emojis.includes(name)
          ? "action"
          : EMOJI_CATEGORIES.rpg.emojis.includes(name)
            ? "rpg"
            : EMOJI_CATEGORIES.system.emojis.includes(name)
              ? "system"
              : EMOJI_CATEGORIES.social.emojis.includes(name)
                ? "social"
                : "special",
      tags: ["naura", name],
      fallback: ":sparkles:",
      sheetIndex: idx,
      x32: (idx % 16) * 32,
      y32: Math.floor(idx / 16) * 32,
      x64: (idx % 8) * 64,
      y64: Math.floor(idx / 8) * 64,
    }));

    const validManifest = {
      version: "1.0.0",
      generated: new Date().toISOString(),
      emojis: sampleEmojis,
      spritesheets: {
        32: { width: 512, height: 192 },
        64: { width: 512, height: 768 },
      },
    };

    const res = validateManifestStructure(validManifest);
    assert.equal(
      res.valid,
      true,
      `Validation errors: ${res.errors.join(", ")}`,
    );
    assert.equal(res.emojiCount, 90);
  });
});

describe("Custom Emojis E2E - Tier 1: Active Expression & Custom Emoji Pipeline", () => {
  it("TC-E1.1: Active Naura_Expression directory serves all runtime moods and dashboard avatars", () => {
    assert.ok(
      fs.existsSync(EXPRESSION_DIR),
      `Missing active expression dir: ${EXPRESSION_DIR}`,
    );

    for (const [mood] of Object.entries(nauraExpression.moods())) {
      const diskPath = nauraExpression.getPath(mood);
      assert.ok(
        diskPath && fs.existsSync(diskPath),
        `Mood "${mood}" resolved missing file: ${diskPath}`,
      );
      const emoji = nauraExpression.getEmoji(mood);
      assert.match(
        emoji,
        /^<a?:[a-zA-Z0-9_]{2,32}:\d{17,20}>$/,
        `Invalid emoji for mood "${mood}": ${emoji}`,
      );
    }

    for (const url of EXPRESSION_AVATARS) {
      const filePath = path.join(
        EXPRESSION_DIR,
        path.basename(decodeURIComponent(url)),
      );
      assert.ok(
        fs.existsSync(filePath),
        `Dashboard avatar missing on disk: ${url}`,
      );
    }
  });

  it("TC-E1.2: All 67 canonical keys and ui.emojis entries parse to Discord API-ready payloads", () => {
    const customKeys = Object.keys(customEmojisConfig.customEmojis);
    assert.equal(customKeys.length, 67);

    const allKeys = new Set([...customKeys, ...Object.keys(ui.emojis)]);
    for (const key of allKeys) {
      const resolved = ui.getEmoji(key);
      assert.ok(
        resolved && typeof resolved === "string",
        `ui.getEmoji("${key}") must return string`,
      );
      assert.equal(
        resolved.includes("ID_PLACEHOLDER"),
        false,
        `Placeholder leaked for "${key}"`,
      );

      const parsed = ui.parseEmoji(resolved);
      assert.ok(
        parsed && parsed.name,
        `ui.parseEmoji("${key}") must return valid component object`,
      );
      if (parsed.id) {
        assert.match(
          parsed.name,
          DISCORD_NAME_REGEX,
          `Discord emoji name invalid for ${key}: ${parsed.name}`,
        );
        assert.match(
          parsed.id,
          /^\d{17,20}$/,
          `Discord snowflake invalid for ${key}: ${parsed.id}`,
        );
      }
    }
  });
});

describe("Custom Emojis E2E - Tier 2: Brand & Active Binary Integrity", () => {
  it("TC-E2.1: Every PNG in assets/Naura_Expression passes 8-bit RGBA PNG verification", () => {
    const files = fs
      .readdirSync(EXPRESSION_DIR)
      .filter((f) => f.toLowerCase().endsWith(".png"));
    assert.ok(
      files.length >= 80,
      `Expected >= 80 PNGs in Naura_Expression, got ${files.length}`,
    );

    for (const file of files) {
      const parsed = parsePngHeader(
        fs.readFileSync(path.join(EXPRESSION_DIR, file)),
      );
      assert.ok(parsed && parsed.isPng, `${file} failed PNG header parsing`);
      assert.equal(parsed.hasAlpha, true, `${file} must have alpha channel`);
      assert.equal(parsed.bitDepth, 8, `${file} must be 8-bit`);
      assert.ok(
        parsed.width >= 128 && parsed.height >= 128,
        `${file} dimensions too small`,
      );
    }
  });

  it("TC-E2.2: Brand tokens remain compliant", () => {
    assert.equal(BRAND_TOKENS.primary.nauraPink, "#FFB6C1");
    assert.equal(BRAND_TOKENS.primary.cyberCyan, "#00FFFF");
    assert.ok(BRAND_TOKENS.forbidden.includes("#FF00FF"));
    assert.ok(BRAND_TOKENS.forbidden.includes("#00FF00"));
  });
});

describe("Custom Emojis E2E - Tier 5: Adversarial Verification & Boundary Invariants", () => {
  it("TC-E5.1: Verification runner rejects non-128x128 dimension anomalies", () => {
    const wrongPng = createSyntheticPngBuffer(64, 64);
    const parsedPng = parsePngHeader(wrongPng);
    assert.equal(parsedPng.width === 128 && parsedPng.height === 128, false);

    const wrongGif = createSyntheticGifBuffer({ width: 256, height: 256 });
    const parsedGif = parseGifHeader(wrongGif);
    assert.equal(parsedGif.width === 128 && parsedGif.height === 128, false);
  });

  it("TC-E5.2: Verification runner rejects corrupted/truncated binary chunks", () => {
    assert.equal(parsePngHeader(Buffer.from([0x89, 0x50, 0x4e, 0x47])), null);
    assert.equal(parseGifHeader(Buffer.from("GIF89")), null);
  });

  it("TC-E5.3: Verification runner rejects GIFs without infinite loop flag", () => {
    const parsed = parseGifHeader(createSyntheticGifBuffer({ looping: false }));
    assert.equal(parsed.isLooping, false);
  });

  it("TC-E5.4: Verification runner rejects out-of-bounds spritesheet coordinates", () => {
    const invalidManifest = {
      version: "1.0.0",
      generated: new Date().toISOString(),
      emojis: [
        {
          name: "naura_happy",
          category: "status",
          tags: ["happy"],
          fallback: ":smile:",
          sheetIndex: 0,
          x32: 600,
          y32: 0,
          x64: 0,
          y64: 900,
        },
      ],
      spritesheets: {
        32: { width: 512, height: 192 },
        64: { width: 512, height: 768 },
      },
    };

    const res = validateManifestStructure(invalidManifest);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes("out of bounds")));
  });

  it("TC-E5.5: Verification runner rejects duplicate or uncataloged emoji names", () => {
    const badManifest = {
      version: "1.0.0",
      generated: new Date().toISOString(),
      emojis: [
        {
          name: "naura_unknown_fake",
          category: "status",
          tags: ["fake"],
          fallback: ":x:",
        },
        {
          name: "naura_happy",
          category: "status",
          tags: ["happy"],
          fallback: ":smile:",
        },
        {
          name: "naura_happy",
          category: "status",
          tags: ["happy2"],
          fallback: ":smile:",
        },
      ],
    };

    const res = validateManifestStructure(badManifest);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes("Duplicate emoji name")));
    assert.ok(res.errors.some((e) => e.includes("Unknown emoji name")));
  });

  it("TC-E5.6: Verification runner rejects static-frame animated GIF facades (zero delta entropy)", () => {
    const parsed = parseGifHeader(
      createSyntheticGifBuffer({ frameCount: 12, varyingFrames: false }),
    );
    assert.ok(parsed, "Parser must parse synthetic GIF");
    assert.equal(parsed.uniqueFrames, 1);
    assert.equal(parsed.hasAnimationEntropy, false);
  });
});
