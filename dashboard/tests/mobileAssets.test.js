"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test(
  "rujukan gambar ekspresi mobile mengarah ke aset yang ada",
  {
    skip:
      !fs.existsSync(path.resolve(__dirname, "../mobile/src")) &&
      "Dashboard mobile lama tidak ada pada versi ini",
  },
  () => {
    const root = path.resolve(__dirname, "../..");
    const src = path.join(root, "dashboard/mobile/src");
    const files = fs
      .readdirSync(src, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(?:js|html)$/.test(entry.name))
      .map((entry) => path.join(entry.parentPath, entry.name));
    let references = 0;
    const missing = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      for (const match of content.matchAll(
        /\/assets\/Naura_Expression\/([^"'`<>\n]+?\.(?:png|jpe?g|webp))/g,
      )) {
        references += 1;
        const target = path.join(
          root,
          "assets/Naura_Expression",
          decodeURIComponent(match[1]),
        );
        if (!fs.existsSync(target))
          missing.push(`${path.relative(root, file)}: ${match[1]}`);
      }
    }
    assert.ok(references > 0, "Tidak ada rujukan yang diperiksa");
    assert.deepEqual(missing, []);
  },
);
