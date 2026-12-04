"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  VOICE_CUES,
  getVoiceCuePath,
  loadVoiceCueBuffer,
} = require("../src/music/voiceCueHelper");

const ROOT_DIR = path.resolve(__dirname, "..");

describe("Fish Audio S3 Pro Voice-Over Assets & Cue Helper", () => {
  it("semua 7 file voice Discord di assets/audio/voice/ tersedia dan > 4000 byte", () => {
    const names = Object.keys(VOICE_CUES);
    assert.equal(names.length, 7);

    for (const cue of names) {
      const resolved = getVoiceCuePath(cue);
      assert.ok(resolved, `Cue ${cue} tidak ditemukan`);
      const stat = fs.statSync(resolved);
      assert.ok(
        stat.size > 4000,
        `${VOICE_CUES[cue]} terlalu kecil (${stat.size} bytes)`,
      );

      const buf = loadVoiceCueBuffer(cue);
      assert.ok(Buffer.isBuffer(buf) && buf.length === stat.size);
    }

    assert.equal(getVoiceCuePath("unknown_cue_name"), null);
    assert.equal(loadVoiceCueBuffer("unknown_cue_name"), null);
  });

  it("semua 9 emote dan 6 sapaan Dashboard Web tersedia dan > 4000 byte", () => {
    const emotes = [
      "wave.mp3",
      "thinking.mp3",
      "dizzy.mp3",
      "cheers.mp3",
      "shy.mp3",
      "sleepy.mp3",
      "blowkiss.mp3",
      "astralcast.mp3",
      "starpose.mp3",
    ];
    const greetings = [
      "morning.mp3",
      "afternoon.mp3",
      "evening.mp3",
      "night.mp3",
      "welcome_owner.mp3",
      "click_react.mp3",
    ];

    for (const file of emotes) {
      const fullPath = path.join(
        ROOT_DIR,
        "dashboard/public/sounds/emotes",
        file,
      );
      assert.ok(fs.existsSync(fullPath), `Emote audio hilang: ${file}`);
      const size = fs.statSync(fullPath).size;
      assert.ok(
        size > 4000,
        `Emote audio ${file} terlalu kecil (${size} bytes)`,
      );
    }

    for (const file of greetings) {
      const fullPath = path.join(
        ROOT_DIR,
        "dashboard/public/sounds/greetings",
        file,
      );
      assert.ok(fs.existsSync(fullPath), `Greeting audio hilang: ${file}`);
      const size = fs.statSync(fullPath).size;
      assert.ok(
        size > 4000,
        `Greeting audio ${file} terlalu kecil (${size} bytes)`,
      );
    }
  });

  it("manifest AI DJ memuat 180 entri dan 36 aset persona default ID/EN cocok ukurannya", () => {
    const manifestPath = path.join(ROOT_DIR, "assets/audio/dj/manifest.json");
    assert.ok(fs.existsSync(manifestPath), "Manifest DJ tidak ditemukan");

    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    assert.equal(manifest.files.length, 180);

    const defaultEntries = manifest.files.filter(
      (entry) => entry.persona === "default",
    );
    assert.equal(defaultEntries.length, 36);

    for (const entry of defaultEntries) {
      const fullPath = path.join(ROOT_DIR, entry.path);
      assert.ok(
        fs.existsSync(fullPath),
        `File DJ default hilang: ${entry.path}`,
      );
      const size = fs.statSync(fullPath).size;
      assert.ok(
        size > 4000,
        `File DJ ${entry.path} terlalu kecil (${size} bytes)`,
      );
      assert.equal(
        size,
        entry.sizeBytes,
        `Size mismatch di manifest untuk ${entry.path}`,
      );
    }
  });
});
