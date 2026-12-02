"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createCanvas, GlobalFonts } = require("./canvasRuntime");

test("font Jepang terpasang dan menggambar glyph kanji, hiragana, dan katakana yang berbeda", () => {
  assert.equal(GlobalFonts.has("NauraCJK"), true);
  const render = (character) => {
    const canvas = createCanvas(64, 64);
    const context = canvas.getContext("2d");
    context.font = '48px "NauraCJK"';
    context.fillText(character, 2, 50);
    return Buffer.from(context.getImageData(0, 0, 64, 64).data);
  };
  const images = ["猫", "あ", "ア"].map(render);
  for (const image of images) assert.ok(image.some((byte) => byte !== 0));
  assert.notDeepEqual(images[0], images[1]);
  assert.notDeepEqual(images[1], images[2]);
});
