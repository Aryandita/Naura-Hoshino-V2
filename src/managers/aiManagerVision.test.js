"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const aiManager = require("./aiManager");

describe("AIManager - Multimodal Vision AI", () => {
  it("menolak pemanggilan chatVision jika buffer gambar kosong", async () => {
    await assert.rejects(
      async () => {
        await aiManager.chatVision({
          userId: "123456789",
          prompt: "Jelaskan gambar ini",
          imageBuffer: null,
          mimeType: "image/png",
        });
      },
      {
        name: "ValidationError",
        message: /Buffer gambar tidak valid atau kosong/i,
      },
    );
  });

  it("menolak pemanggilan chatVision jika imageBuffer bukan Buffer", async () => {
    await assert.rejects(
      async () => {
        await aiManager.chatVision({
          userId: "123456789",
          prompt: "Jelaskan gambar ini",
          imageBuffer: "bukan_buffer",
          mimeType: "image/png",
        });
      },
      {
        name: "ValidationError",
        message: /Buffer gambar tidak valid atau kosong/i,
      },
    );
  });
  it("menolak Buffer tanpa isi", async () => {
    await assert.rejects(
      () => aiManager.chatVision({ imageBuffer: Buffer.alloc(0) }),
      /Buffer gambar tidak valid atau kosong/i,
    );
  });
});
