"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { describe, test, after } = require("node:test");
const assert = require("node:assert/strict");

const vnSceneCanvas = require("../src/canvas/vnSceneCanvas");
const canvasWorkerPool = require("../src/canvas/canvasWorkerPool");
const visualNovelRenderer = require("../src/survival/engines/visualNovelRenderer");
const prologueSliceOfLife = require("../src/survival/data/storyDrafts/prologueSliceOfLife");
const prologue = require("../src/survival/data/story/prologue");

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

after(async () => {
  await canvasWorkerPool.shutdown();
});

describe("VN Scene Canvas & Prologue Visuals", () => {
  test("vnSceneCanvas.renderVnScene menghasilkan PNG valid untuk single, multi-character stage, dan narrator-only", async () => {
    const singleBuf = await vnSceneCanvas.renderVnScene({
      background: "desa_pagi",
      character: "naura",
      emotion: "happy",
      location: "Jalan Utama Sukamaju",
      speakerName: "Naura",
    });
    assert.ok(Buffer.isBuffer(singleBuf));
    assert.deepEqual(singleBuf.subarray(0, 8), PNG_SIGNATURE);
    assert.ok(singleBuf.length > 5000);

    const multiBuf = await vnSceneCanvas.renderVnScene({
      background: "desa_sukamaju/warung_morning",
      location: "Balai Desa Sukamaju",
      stage: [
        {
          id: "naura",
          name: "Naura",
          emotion: "happy",
          speaking: false,
          position: "left",
        },
        {
          id: "kades_tirto",
          name: "Pak Kades Tirto",
          emotion: "happy",
          speaking: true,
          position: "right",
        },
      ],
    });
    assert.ok(Buffer.isBuffer(multiBuf));
    assert.deepEqual(multiBuf.subarray(0, 8), PNG_SIGNATURE);
    assert.ok(multiBuf.length > 5000);

    const narratorBuf = await vnSceneCanvas.renderVnScene({
      background: "desa_malam",
      location: "Kamar Singgah",
      stage: [],
    });
    assert.ok(Buffer.isBuffer(narratorBuf));
    assert.deepEqual(narratorBuf.subarray(0, 8), PNG_SIGNATURE);
    assert.ok(narratorBuf.length > 5000);

    // Uji jalur kartu potret non-transparan (.jpeg)
    const opaqueCardBuf = await vnSceneCanvas.renderVnScene({
      background: "desa_pagi",
      location: "Uji Kartu Potret",
      stage: [
        {
          id: "naura",
          name: "Naura",
          speaking: true,
          portraitPath: path.join(
            process.cwd(),
            "assets",
            "survival",
            "background",
            "desa_siang.jpeg",
          ),
        },
      ],
    });
    assert.ok(Buffer.isBuffer(opaqueCardBuf));
    assert.deepEqual(opaqueCardBuf.subarray(0, 8), PNG_SIGNATURE);
  });

  test("visualNovelRenderer.EMOTION_ALIASES memetakan emosi prolog ke file sprite yang ada", () => {
    assert.equal(
      path.basename(
        visualNovelRenderer.getCharacterPortrait("ningsih", "blushing"),
      ),
      "ningsih_shy.png",
    );
    assert.equal(
      path.basename(
        visualNovelRenderer.getCharacterPortrait("kades_tirto", "fatherly"),
      ),
      "pak_kades_tirto_wise.png",
    );
    assert.equal(
      path.basename(
        visualNovelRenderer.getCharacterPortrait("naura", "surprised"),
      ),
      "naura_shocked.png",
    );
  });

  test("renderComposedScene mematuhi kontrak, menangani disableCanvas, dan berjalan via canvasWorkerPool", async () => {
    const disabled = await visualNovelRenderer.renderComposedScene(
      { background: "desa_pagi", character: "naura" },
      { disableCanvas: true },
    );
    assert.equal(disabled, null);

    const composed = await visualNovelRenderer.renderComposedScene({
      background: "desa_sukamaju/warung_morning",
      location: "Balai Desa Sukamaju",
      stage: [
        {
          id: "naura",
          name: "Naura",
          emotion: "neutral",
          speaking: false,
          position: "left",
        },
        {
          id: "kades_tirto",
          name: "Pak Kades Tirto",
          emotion: "welcoming",
          speaking: true,
          position: "right",
        },
      ],
    });
    assert.ok(composed);
    assert.ok(Buffer.isBuffer(composed.buffer));
    assert.match(composed.filename, /^vn_.*\.png$/);
    assert.equal(composed.speakerName, "Pak Kades Tirto");

    const workerComposed = await visualNovelRenderer.renderComposedScene(
      {
        background: "desa_pagi",
        character: "naura",
        emotion: "happy",
        location: "Gerbang Sukamaju",
        speakerName: "Naura",
      },
      { useWorker: true },
    );
    assert.ok(workerComposed);
    assert.deepEqual(workerComposed.buffer.subarray(0, 8), PNG_SIGNATURE);
  });

  test("renderScene menempatkan MediaGallery (type 12) di atas teks dialog (topBannerAttachmentName)", async () => {
    const payload = await visualNovelRenderer.renderScene({
      title: "Prolog - Hari Pertama",
      location: "Jalan Utama Sukamaju",
      speakerName: "Naura",
      dialogText: "Selamat datang di Desa Sukamaju!",
      characterId: "naura",
      characterEmotion: "happy",
      backgroundId: "desa_pagi",
      choices: [{ label: "Lanjut" }],
    });

    const container = payload.components[0];
    assert.equal(container.type, 17);
    const galleryIdx = container.components.findIndex((c) => c.type === 12);
    const dialogIdx = container.components.findIndex(
      (c) =>
        c.type === 10 &&
        typeof c.content === "string" &&
        c.content.includes("Selamat datang di Desa Sukamaju!"),
    );
    assert.ok(galleryIdx !== -1, "Harus ada komponen MediaGallery (type 12)");
    assert.ok(dialogIdx !== -1, "Harus ada komponen dialog (type 10)");
    assert.ok(
      galleryIdx < dialogIdx,
      "MediaGallery adegan harus tampil di atas teks dialog",
    );
  });

  test("seluruh scene pada prologueSliceOfLife.js dan prologue.js memiliki background terverifikasi dan 0 MISSING_ASSETS", () => {
    const missing = [];

    for (const [chapterName, chapter] of [
      ["prologueSliceOfLife", prologueSliceOfLife],
      ["prologue", prologue],
    ]) {
      for (const [sceneId, scene] of Object.entries(chapter.scenes)) {
        const textToCheck = [
          scene.title,
          scene.location,
          scene.text,
          ...(scene.dialog || []).map((d) => d.text),
          ...(scene.choices || []).map((c) => c.label),
        ]
          .filter(Boolean)
          .join("\n");
        assert.equal(
          textToCheck.includes("\u2014"),
          false,
          `Em-dash ditemukan di ${chapterName}:${sceneId}`,
        );

        if (!scene.background) {
          missing.push(`${chapterName}:${sceneId}:missing_background`);
        } else {
          const bgPath = visualNovelRenderer.getBackground(scene.background);
          if (!bgPath || !fs.existsSync(bgPath)) {
            missing.push(`${chapterName}:${sceneId}:bg(${scene.background})`);
          }
        }

        if (scene.character) {
          const charPath = visualNovelRenderer.getCharacterPortrait(
            scene.character,
            scene.emotion || "neutral",
          );
          if (!charPath || !fs.existsSync(charPath)) {
            missing.push(
              `${chapterName}:${sceneId}:char(${scene.character}:${scene.emotion})`,
            );
          }
        }

        for (const member of scene.stage || []) {
          const stagePath = visualNovelRenderer.getCharacterPortrait(
            member.id,
            member.emotion || "neutral",
          );
          if (!stagePath || !fs.existsSync(stagePath)) {
            missing.push(
              `${chapterName}:${sceneId}:stage(${member.id}:${member.emotion})`,
            );
          }
        }
      }
    }

    assert.deepEqual(missing, []);
  });
});
