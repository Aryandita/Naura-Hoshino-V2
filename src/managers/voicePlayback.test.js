"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const {
  createAudioResource,
  createAudioPlayer,
  AudioPlayerStatus,
  NoSubscriberBehavior,
  entersState,
} = require("@discordjs/voice");

test("voice native memproses WAV dan menyelesaikan pemutaran lokal", async () => {
  const pcm = Buffer.alloc((48000 * 2 * 2) / 2);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(pcm.length + 36, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(48000, 24);
  header.writeUInt32LE(192000, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  const player = createAudioPlayer({
    behaviors: { noSubscriber: NoSubscriberBehavior.Play },
  });
  try {
    player.play(
      createAudioResource(Readable.from([Buffer.concat([header, pcm])])),
    );
    await entersState(player, AudioPlayerStatus.Playing, 5000);
    assert.equal(player.state.status, AudioPlayerStatus.Playing);
    await entersState(player, AudioPlayerStatus.Idle, 5000);
  } finally {
    player.stop(true);
  }
});
