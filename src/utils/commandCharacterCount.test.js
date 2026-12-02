const { test } = require("node:test");
const assert = require("node:assert/strict");
const count = require("./commandCharacterCount");
test("menghitung nama, deskripsi, pilihan, dan lokalisasi tanpa metadata JSON", () => {
  const command = {
    name: "x",
    description: "abc",
    name_localizations: { id: "panjang" },
    options: [
      {
        name: "judul",
        description: "cari",
        choices: [{ name: "satu", value: "abcd" }],
        required: true,
      },
    ],
  };
  assert.equal(count(command), 27);
});

test("definisi survival memenuhi batas karakter Discord", () => {
  const survival = require("../survival/data/survivalData").toJSON();
  assert.ok(count(survival) <= 8000);
});
