"use strict";

const fs = require("node:fs");
const path = require("node:path");

const VOICE_DIR = path.join(__dirname, "../../assets/audio/voice");

const VOICE_CUES = Object.freeze({
  standby: "standby.mp3",
  goodbye: "goodbye.mp3",
  welcome_vc: "welcome_vc.mp3",
  queue_empty: "queue_empty.mp3",
  autoplay_on: "autoplay_on.mp3",
  sleep_timer: "sleep_timer.mp3",
  stay_247: "stay_247.mp3",
});

/**
 * Mengembalikan path file MP3 cue voice bila valid dan tersedia di disk.
 * @param {string} cueName
 * @returns {string|null}
 */
function getVoiceCuePath(cueName) {
  if (typeof cueName !== "string") return null;
  const key = cueName.trim().toLowerCase();
  const filename = Object.prototype.hasOwnProperty.call(VOICE_CUES, key)
    ? VOICE_CUES[key]
    : null;
  if (!filename) return null;

  const fullPath = path.join(VOICE_DIR, filename);
  return fs.existsSync(fullPath) ? fullPath : null;
}

/**
 * Membaca buffer audio cue voice dari disk bila tersedia.
 * @param {string} cueName
 * @returns {Buffer|null}
 */
function loadVoiceCueBuffer(cueName) {
  const cuePath = getVoiceCuePath(cueName);
  if (!cuePath) return null;
  return fs.readFileSync(cuePath);
}

module.exports = {
  VOICE_DIR,
  VOICE_CUES,
  getVoiceCuePath,
  loadVoiceCueBuffer,
};
