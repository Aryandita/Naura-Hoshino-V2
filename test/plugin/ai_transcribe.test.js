"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const {
  resolveFfmpegPath,
} = require("../../src/downloader/downloaderCompress");
const { toWav } = require("../../plugin/ai/subcommands/transcribe");
test("konversi transkripsi menghasilkan WAV mono 16 kHz", async (t) => {
  const folder = fs.mkdtempSync(path.join(__dirname, "transcribe-test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const input = path.join(folder, "input.mp3");
  const output = path.join(folder, "output.wav");
  execFileSync(resolveFfmpegPath(), [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=1",
    input,
  ]);
  assert.equal(await toWav(input, output), output);
  const wave = fs.readFileSync(output);
  assert.equal(wave.toString("ascii", 0, 4), "RIFF");
  assert.equal(wave.readUInt16LE(22), 1);
  assert.equal(wave.readUInt32LE(24), 16000);
});
