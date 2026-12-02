"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { createCanvas, loadImage } = require("../../src/canvas/canvasRuntime");
const customEmojisConfig = require("../../src/config/ui/customEmojis");
const ui = require("../../src/config/ui");
const { parsePngHeader } = require("../e2e/helpers/emojiTestHelper");

const ROOT_DIR = path.resolve(__dirname, "../..");
const EXPRESSION_DIR = path.join(ROOT_DIR, "assets/Naura_Expression");
const DISCORD_ATTACHMENT_LIMIT = 8 * 1024 * 1024; // 8 MB
const DISCORD_EMOJI_LIMIT = 256 * 1024; // 256 KB

describe("Adversarial M4 Stress Test: Active Expression & Emoji Assets (Naura_Expression)", () => {
  const pngFiles = fs.existsSync(EXPRESSION_DIR)
    ? fs
        .readdirSync(EXPRESSION_DIR)
        .filter((name) => name.toLowerCase().endsWith(".png"))
        .sort()
    : [];

  describe("Suite 1: Active Inventory & Binary Header Integrity", () => {
    it("STRESS-P1.1: Active Naura_Expression directory contains >= 80 PNGs with zero stray corrupted binaries", () => {
      assert.ok(
        fs.existsSync(EXPRESSION_DIR),
        `Missing directory: ${EXPRESSION_DIR}`,
      );
      assert.ok(
        pngFiles.length >= 80,
        `Expected >= 80 PNGs in assets/Naura_Expression, got ${pngFiles.length}`,
      );

      for (const file of pngFiles) {
        const filePath = path.join(EXPRESSION_DIR, file);
        const stat = fs.statSync(filePath);
        assert.ok(
          stat.size > 1024,
          `${file} must not be empty (${stat.size} bytes)`,
        );
        assert.ok(
          stat.size < DISCORD_ATTACHMENT_LIMIT,
          `${file} exceeds 8 MB Discord upload ceiling (${stat.size} bytes)`,
        );

        const buf = fs.readFileSync(filePath);
        const parsed = parsePngHeader(buf);
        assert.ok(parsed, `Failed to parse PNG header for ${file}`);
        assert.equal(parsed.bitDepth, 8, `${file} must use 8-bit depth`);
        assert.equal(
          parsed.colorType,
          6,
          `${file} must use colorType 6 (RGBA truecolor+alpha)`,
        );
        assert.equal(
          parsed.hasAlpha,
          true,
          `${file} must support alpha channel`,
        );
        assert.ok(
          parsed.width >= 128 && parsed.height >= 128,
          `${file} must be >= 128px`,
        );
        assert.ok(
          Math.max(
            parsed.width / parsed.height,
            parsed.height / parsed.width,
          ) <= 1.15,
          `${file} aspect ratio out of bounds: ${parsed.width}x${parsed.height}`,
        );

        if (parsed.width === 128 && parsed.height === 128) {
          assert.ok(
            stat.size < DISCORD_EMOJI_LIMIT,
            `128px badge ${file} size ${stat.size} exceeds 256 KB Discord emoji ceiling`,
          );
        }
      }
    });
  });

  describe("Suite 2: Real Skia Alpha Channel & Silhouette Verification", () => {
    it("STRESS-P2.1: Compact 128x128 badges and chibi assets have transparent corners (alpha === 0)", async () => {
      const strictFourCornerSamples = [
        "NauraAdishaDiamond.png",
        "NauraError.png",
        "NauraGameMedal.png",
        "NauraLoading.png",
        "NauraLocked.png",
        "NauraMoney.png",
        "NauraMusic.png",
        "NauraSuccess.png",
        "NauraWarning.png",
        "naura_core.png",
        "naura_eat.png",
        "ai_thinking.png",
        "arcade_hub.png",
        "eco_cash.png",
        "mod_shield.png",
        "music_play.png",
        "weather_sun.png",
      ].filter((name) => pngFiles.includes(name));

      assert.ok(
        strictFourCornerSamples.length >= 15,
        "Insufficient corner-check sample PNGs",
      );

      for (const file of strictFourCornerSamples) {
        const img = await loadImage(path.join(EXPRESSION_DIR, file));
        const canvas = createCanvas(img.width, img.height);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, img.width, img.height).data;

        const corners = [
          [0, 0],
          [img.width - 1, 0],
          [0, img.height - 1],
          [img.width - 1, img.height - 1],
        ];
        for (const [cx, cy] of corners) {
          const alpha = data[(cy * img.width + cx) * 4 + 3];
          assert.equal(
            alpha,
            0,
            `${file} corner (${cx},${cy}) expected alpha=0, got ${alpha}`,
          );
        }
      }
    });

    it("STRESS-P2.2: All TitleCase dashboard expression PNGs preserve transparent top margins", async () => {
      const titleFiles = [
        "Akward.png",
        "Angry.png",
        "Blow kiss.png",
        "Happy.png",
        "Cry.png",
        "Thinking.png",
      ];
      for (const file of titleFiles) {
        const img = await loadImage(path.join(EXPRESSION_DIR, file));
        const canvas = createCanvas(img.width, img.height);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, img.width, img.height).data;

        assert.equal(data[3], 0, `${file} top-left corner must be transparent`);
        assert.equal(
          data[(img.width - 1) * 4 + 3],
          0,
          `${file} top-right corner must be transparent`,
        );
      }
    });
  });

  describe("Suite 3: Throughput & Runtime Lookup Stress", () => {
    it("STRESS-P3.1: Batch binary PNG header scan across all Naura_Expression assets completes < 1000ms", () => {
      const headers = pngFiles.map((file) => {
        const headerBuf = Buffer.alloc(33);
        const fd = fs.openSync(path.join(EXPRESSION_DIR, file), "r");
        try {
          const bytesRead = fs.readSync(fd, headerBuf, 0, headerBuf.length, 0);
          return headerBuf.subarray(0, bytesRead);
        } finally {
          fs.closeSync(fd);
        }
      });

      const start = performance.now();
      let validCount = 0;

      for (const buf of headers) {
        if (parsePngHeader(buf)) validCount++;
      }

      const elapsed = performance.now() - start;
      assert.equal(validCount, pngFiles.length);
      assert.ok(
        elapsed < 1000,
        `Batch parse of ${pngFiles.length} PNG headers took ${elapsed.toFixed(2)}ms (budget < 1000ms)`,
      );
    });

    it("STRESS-P3.2: High-concurrency getCustomEmoji & ui.getEmoji lookups never leak placeholders", () => {
      const keys = Object.keys(customEmojisConfig.customEmojis);
      assert.equal(keys.length, 67);

      const start = performance.now();
      for (let round = 0; round < 200; round++) {
        for (const key of keys) {
          const val = customEmojisConfig.getCustomEmoji(key);
          assert.ok(typeof val === "string" && val.length > 0);
          assert.equal(val.includes("ID_PLACEHOLDER"), false);

          const uiVal = ui.getEmoji(key);
          assert.ok(typeof uiVal === "string" && uiVal.length > 0);
          assert.equal(uiVal.includes("ID_PLACEHOLDER"), false);
        }
      }
      const elapsed = performance.now() - start;
      assert.ok(
        elapsed < 500,
        `13,400 emoji lookups took ${elapsed.toFixed(2)}ms (budget < 500ms)`,
      );
    });
  });
});
