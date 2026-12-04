"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const visualNovelRenderer = require("../src/survival/engines/visualNovelRenderer");

describe("Story Bible NPC Portrait Coverage", () => {
  it("memastikan seluruh 53/53 NPC di docs/alur-naratif-naura-draft.md memiliki potret lokal yang valid", () => {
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

    const missing = [];
    let resolvedCount = 0;

    for (const id of ids) {
      const portraitPath = visualNovelRenderer.getCharacterPortrait(id);
      if (portraitPath && fs.existsSync(portraitPath)) {
        resolvedCount += 1;
      } else {
        missing.push(id);
      }
    }

    assert.deepStrictEqual(
      missing,
      [],
      `Seluruh 53 NPC Story Bible harus memiliki potret lokal, kurang: ${missing.join(", ")}`,
    );
    assert.strictEqual(
      resolvedCount,
      53,
      `Harus 53/53 NPC teresolusi (ditemukan ${resolvedCount})`,
    );
  });
});
