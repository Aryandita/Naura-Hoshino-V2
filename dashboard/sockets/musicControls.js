"use strict";

// Commands emitted by the Music Hub which are not part of the legacy handler.
async function applyMusicHubAction(player, action) {
  if (action === "playpause") {
    if (typeof player.pause !== "function")
      throw new Error("Kontrol jeda tidak tersedia.");
    await player.pause(!player.isPaused);
  } else if (action === "previous") {
    if (typeof player.previousTrack !== "function")
      throw new Error("Lagu sebelumnya tidak tersedia.");
    await player.previousTrack();
  } else if (action === "shuffle") {
    if (typeof player.queue?.shuffle !== "function")
      throw new Error("Pengacakan antrean tidak tersedia.");
    await player.queue.shuffle();
  } else if (action === "clear") {
    if (typeof player.queue?.clear !== "function")
      throw new Error("Pembersihan antrean tidak tersedia.");
    await player.queue.clear();
  } else if (action === "loop") {
    if (typeof player.setLoop !== "function")
      throw new Error("Pengulangan tidak tersedia.");
    await player.setLoop(player.loop === "track" ? "none" : "track");
  } else {
    return false;
  }
  return true;
}

module.exports = { applyMusicHubAction };
