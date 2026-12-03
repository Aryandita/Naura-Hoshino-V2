"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const ffmpegPath = require("ffmpeg-static");

const MIN_POLISHED_BYTES = 4000;

/**
 * Mastering ringan agar seluruh voice-over Naura terdengar jernih, konsisten
 * -16 LUFS, dan hemat ukuran untuk streaming Discord Lavalink maupun Web UI.
 *
 * @param {Buffer} inputBuffer
 * @returns {Buffer}
 */
function polishVoiceMp3Buffer(inputBuffer) {
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    throw new Error("Input audio buffer kosong untuk audioPolish.");
  }

  const token = `${process.pid}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const tmpIn = path.join(os.tmpdir(), `naura_voice_in_${token}.mp3`);
  const tmpOut = path.join(os.tmpdir(), `naura_voice_out_${token}.mp3`);

  fs.writeFileSync(tmpIn, inputBuffer);
  try {
    execFileSync(
      ffmpegPath,
      [
        "-y",
        "-i",
        tmpIn,
        "-af",
        "highpass=f=80,equalizer=f=3200:t=q:w=1.2:g=2,loudnorm=I=-16:TP=-1.5:LRA=11",
        "-ac",
        "1",
        "-ar",
        "44100",
        "-b:a",
        "96k",
        tmpOut,
      ],
      { stdio: "pipe" },
    );

    const outBuf = fs.readFileSync(tmpOut);
    if (outBuf.length <= MIN_POLISHED_BYTES) {
      throw new Error(
        `Output audio terlampau kecil setelah mastering (${outBuf.length} bytes).`,
      );
    }
    return outBuf;
  } finally {
    if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
  }
}

module.exports = {
  MIN_POLISHED_BYTES,
  polishVoiceMp3Buffer,
};
