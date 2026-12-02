"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const {
  compressWithFFmpeg,
  resolveFfmpegPath,
} = require("./downloaderCompress");

test("kompresi FFmpeg dua lintasan menghasilkan video dengan tinggi terbatas", async (t) => {
  const folder = fs.mkdtempSync(path.join(__dirname, "ffmpeg-test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const source = path.join(folder, "sample.mp4");
  const ffmpeg = resolveFfmpegPath();
  execFileSync(ffmpeg, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc=size=160x120:rate=10",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=2",
    "-t",
    "2",
    "-pix_fmt",
    "yuv420p",
    source,
  ]);
  const output = await compressWithFFmpeg(source, 1, 80);
  assert.ok(fs.statSync(output).size > 0);
  const inspected = require("node:child_process").spawnSync(
    ffmpeg,
    ["-i", output],
    { encoding: "utf8" },
  );
  assert.match(inspected.stderr, /\b\d+x80\b/);
  assert.match(inspected.stderr, /Audio: aac/);
});

test("kompresi menolak input rusak tanpa meninggalkan output parsial", async (t) => {
  const folder = fs.mkdtempSync(path.join(__dirname, "ffmpeg-test-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const source = path.join(folder, "broken.mp4");
  fs.writeFileSync(source, "bukan video");
  await assert.rejects(() => compressWithFFmpeg(source, 1), /FFmpeg gagal/);
  assert.deepEqual(fs.readdirSync(folder), ["broken.mp4"]);
});
