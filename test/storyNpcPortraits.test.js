"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { createCanvas, loadImage } = require("../src/canvas/canvasRuntime");
const visualNovelRenderer = require("../src/survival/engines/visualNovelRenderer");

describe("Story Bible NPC Portrait Coverage", () => {
  it("memastikan seluruh 53 NPC Story Bible memiliki potret dengan latar transparan", async () => {
    const biblePath = path.join(
      process.cwd(),
      "docs",
      "alur-naratif-naura-draft.md",
    );
    const content = fs.readFileSync(biblePath, "utf8");
    const ids = [...content.matchAll(/ID Database\*\*:\s*`([a-z0-9_]+)`/g)].map(
      (m) => m[1],
    );

    assert.strictEqual(
      ids.length,
      53,
      "Story Bible harus memuat tepat 53 ID NPC",
    );

    const context = createCanvas(64, 64).getContext("2d");
    const invalid = [];

    for (const id of ids) {
      const portraitPath = visualNovelRenderer.getCharacterPortrait(id);
      if (!portraitPath || !fs.existsSync(portraitPath)) {
        invalid.push(`${id} (berkas tidak ada)`);
        continue;
      }

      const portrait = await loadImage(fs.readFileSync(portraitPath));
      context.clearRect(0, 0, 64, 64);
      context.drawImage(portrait, 0, 0, 64, 64);
      const { data } = context.getImageData(0, 0, 64, 64);
      const hasBackground = data.some(
        (alpha, index) => index % 4 === 3 && alpha === 0,
      );
      const hasCharacter = data.some(
        (alpha, index) => index % 4 === 3 && alpha >= 128,
      );
      if (!hasBackground || !hasCharacter) {
        invalid.push(`${id} (alpha tidak valid)`);
      }
    }

    assert.deepStrictEqual(invalid, []);
  });
});
