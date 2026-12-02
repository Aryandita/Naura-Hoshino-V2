"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const visualNovelRenderer = require("../src/survival/engines/visualNovelRenderer");

const PENDING_PORTRAIT_IDS = new Set(["dimas", "mira"]);

describe("Story Bible NPC Portrait Coverage", () => {
  it("memastikan 51/53 NPC di docs/alur-naratif-naura-draft.md memiliki potret lokal yang valid", () => {
    const biblePath = path.join(
      process.cwd(),
      "docs",
      "alur-naratif-naura-draft.md",
    );
    const content = fs.readFileSync(biblePath, "utf8");
    const ids = [...content.matchAll(/ID Database\*\*:\s*`([a-z0-9_]+)`/g)].map(
      (m) => m[1],
    );

    assert.strictEqual(ids.length, 53, "Story Bible harus memuat tepat 53 ID NPC");

    for (const newlyAdded of ["kang_deden", "nadia", "raka"]) {
      const resolved = visualNovelRenderer.getCharacterPortrait(newlyAdded);
      assert.ok(resolved, `Potret baru ${newlyAdded} harus teresolusi`);
      assert.ok(fs.existsSync(resolved), `Berkas potret ${newlyAdded} harus ada: ${resolved}`);
    }

    const unexpectedMissing = [];
    let resolvedCount = 0;

    for (const id of ids) {
      const portraitPath = visualNovelRenderer.getCharacterPortrait(id);
      if (portraitPath && fs.existsSync(portraitPath)) {
        resolvedCount += 1;
      } else if (!PENDING_PORTRAIT_IDS.has(id)) {
        unexpectedMissing.push(id);
      }
    }

    assert.deepStrictEqual(
      unexpectedMissing,
      [],
      `NPC selain antrean pending harus memiliki potret: ${unexpectedMissing.join(", ")}`,
    );
    assert.ok(resolvedCount >= 51, `Minimal 51 NPC teresolusi potretnya (ditemukan ${resolvedCount})`);
  });
});
