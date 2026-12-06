"use strict";

/**
 * @namespace: src/canvas/vnSceneCanvas.js
 * @type: Canvas Renderer
 * @description Visual Novel Stage Compositor (960x540 16:9 PNG) untuk Story Mode & Roam VN.
 */

const fs = require("node:fs");
const path = require("node:path");
const { createCanvas, loadImage, runWithLimit } = require("./canvasRuntime");
const designTokens = require("../config/tokens/designTokens");

const STAGE_WIDTH = 960;
const STAGE_HEIGHT = 540;

const SURVIVAL_COLORS = designTokens.PILLARS.THEME_SURVIVAL.colors;
const NAURA_COLORS = designTokens.PILLARS.THEME_NAURA.colors;

const CHARACTER_ALIASES = Object.freeze({
  kades_tirto: "pak_kades_tirto",
  luna_gacha: "luna",
  boris_es: "boris",
  fatimah_salju: "fatimah",
  pandai_es_tarek: "tarek",
  doro_penyelam: "doro",
});

const EMOTION_ALIASES = Object.freeze({
  surprised: "shocked",
  worried: "concerned",
  relieved: "relaxed",
  curious: "thinking",
  helpful: "working",
  playful: "chirping",
  blushing: "shy",
  sincere: "tender",
  thinking: "thoughtful",
  welcoming: "happy",
  pleased: "happy",
  fatherly: "wise",
  amused: "happy",
  kind: "gentle",
  concerned: "worried",
  warm: "tender",
  gentle: "tender",
  determined: "serious",
});

const EMOTION_FALLBACKS = Object.freeze({
  surprised: ["shocked", "shy", "excited", "happy"],
  worried: ["concerned", "shy", "tired", "sad"],
  relieved: ["relaxed", "gentle", "happy", "casual"],
  curious: ["thinking", "confused", "casual", "happy"],
  helpful: ["working", "friendly", "happy", "kind"],
  playful: ["chirping", "excited", "happy", "casual"],
  blushing: ["shy", "embarrassed", "tender", "happy"],
  sincere: ["tender", "gentle", "warm", "happy"],
  thinking: ["thoughtful", "meditating", "reading", "casual"],
  welcoming: ["happy", "friendly", "official", "relaxed"],
  pleased: ["happy", "satisfied", "proud", "relaxed"],
  fatherly: ["wise", "kind", "relaxed", "official"],
  amused: ["happy", "laughing", "relaxed", "casual"],
  kind: ["gentle", "wise", "happy", "relaxed"],
  concerned: ["worried", "caring", "serious"],
  warm: ["tender", "happy", "gentle", "friendly"],
  gentle: ["tender", "happy", "casual"],
  determined: ["serious", "proud", "working"],
});

const SLOT_X_SINGLE = Object.freeze({
  left: 0.28,
  center: 0.5,
  right: 0.72,
});

const SLOT_X_DOUBLE = Object.freeze({
  left: 0.3,
  center: 0.5,
  right: 0.7,
});

const SLOT_X_TRIPLE = Object.freeze({
  left: 0.22,
  center: 0.5,
  right: 0.78,
});

function sanitizeId(value) {
  return typeof value === "string" && /^[a-z0-9_-]+$/i.test(value)
    ? value
    : null;
}

function sanitizeBgId(value) {
  return typeof value === "string" &&
    /^[a-z0-9_-]+(?:\/[a-z0-9_-]+)?$/i.test(value)
    ? value
    : null;
}

function buildEmotionList(emotion = "neutral") {
  const clean = sanitizeId(emotion) || "neutral";
  const list = [clean];
  const alias = EMOTION_ALIASES[clean];
  if (alias && !list.includes(alias)) list.push(alias);
  const fallbacks = EMOTION_FALLBACKS[clean] || [];
  for (const fb of fallbacks) {
    if (!list.includes(fb)) list.push(fb);
  }
  return list;
}

function resolveBackgroundPath(backgroundId) {
  const safeId = sanitizeBgId(backgroundId);
  if (!safeId) return null;

  const rootAssets = path.resolve(__dirname, "..", "..", "assets");
  const cwdAssets = path.resolve(process.cwd(), "assets");
  const dirs = [
    path.join(cwdAssets, "survival", "roam", "backgrounds"),
    path.join(rootAssets, "survival", "roam", "backgrounds"),
    path.join(cwdAssets, "survival", "roam", "events"),
    path.join(rootAssets, "survival", "roam", "events"),
    path.join(cwdAssets, "survival", "vn", "backgrounds"),
    path.join(rootAssets, "survival", "vn", "backgrounds"),
    path.join(cwdAssets, "survival", "background"),
    path.join(rootAssets, "survival", "background"),
  ];

  const trimmed = safeId.startsWith("events/") ? safeId.slice(7) : safeId;
  const candidates = safeId === trimmed ? [safeId] : [safeId, trimmed];
  const extensions = [".png", ".webp", ".jpeg", ".jpg"];

  for (const dir of dirs) {
    for (const candidateName of candidates) {
      for (const ext of extensions) {
        const candidate = path.join(dir, `${candidateName}${ext}`);
        try {
          if (fs.existsSync(candidate)) return candidate;
        } catch {
          // Abaikan error akses file individual
        }
      }
    }
  }
  return null;
}

function resolvePortraitPath(characterId, emotion = "neutral") {
  const safeChar = sanitizeId(characterId);
  if (!safeChar) return null;

  const resolvedId = CHARACTER_ALIASES[safeChar] || safeChar;
  const idsToSearch =
    resolvedId !== safeChar ? [resolvedId, safeChar] : [resolvedId];
  const emotions = buildEmotionList(emotion);

  const rootAssets = path.resolve(__dirname, "..", "..", "assets");
  const cwdAssets = path.resolve(process.cwd(), "assets");
  const dirs = [
    path.join(cwdAssets, "survival", "roam", "npcs"),
    path.join(rootAssets, "survival", "roam", "npcs"),
    path.join(cwdAssets, "survival", "vn", "characters"),
    path.join(rootAssets, "survival", "vn", "characters"),
    path.join(cwdAssets, "survival", "characters"),
    path.join(rootAssets, "survival", "characters"),
  ];
  const nauraDirs = [
    path.join(cwdAssets, "Naura_Expression"),
    path.join(rootAssets, "Naura_Expression"),
  ];

  const emotionCandidates = [];
  for (const id of idsToSearch) {
    for (const emo of emotions) {
      for (const dir of dirs) {
        emotionCandidates.push(path.join(dir, id, `${id}_${emo}.png`));
        emotionCandidates.push(path.join(dir, id, `${id}_${emo}.webp`));
        emotionCandidates.push(path.join(dir, id, `${emo}.png`));
        emotionCandidates.push(path.join(dir, id, `${emo}.webp`));
        emotionCandidates.push(path.join(dir, `${id}_${emo}.png`));
        emotionCandidates.push(path.join(dir, `${id}_${emo}.webp`));
      }
      if (resolvedId === "naura") {
        const cap = emo.charAt(0).toUpperCase() + emo.slice(1).toLowerCase();
        for (const dir of nauraDirs) {
          emotionCandidates.push(
            path.join(dir, `naura_${emo.toLowerCase()}.png`),
          );
          emotionCandidates.push(path.join(dir, `${cap}.png`));
          emotionCandidates.push(path.join(dir, `${emo}.png`));
        }
      }
    }
  }

  for (const candidate of emotionCandidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Lanjut cari kandidat berikutnya
    }
  }

  const fallbackCandidates = [];
  for (const id of idsToSearch) {
    for (const dir of dirs) {
      fallbackCandidates.push(path.join(dir, id, `${id}_neutral.png`));
      fallbackCandidates.push(path.join(dir, id, `${id}_neutral.webp`));
      fallbackCandidates.push(path.join(dir, id, "neutral.png"));
      fallbackCandidates.push(path.join(dir, id, "default.png"));
      fallbackCandidates.push(path.join(dir, `${id}_neutral.png`));
      fallbackCandidates.push(path.join(dir, `${id}.png`));
      fallbackCandidates.push(path.join(dir, `${id}.webp`));
      fallbackCandidates.push(path.join(dir, `${id}.jpeg`));
      fallbackCandidates.push(path.join(dir, `${id}.jpg`));
    }
  }
  if (resolvedId === "naura") {
    for (const dir of nauraDirs) {
      fallbackCandidates.push(path.join(dir, "naura_happy.png"));
      fallbackCandidates.push(path.join(dir, "Happy.png"));
    }
  }

  for (const candidate of fallbackCandidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Lanjut cari kandidat berikutnya
    }
  }

  return null;
}

function drawCoverImage(ctx, img, width, height) {
  const scale = Math.max(width / img.width, height / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const drawX = (width - drawW) * 0.5;
  const drawY = (height - drawH) * 0.45;
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
}

function drawFallbackBackground(ctx, width, height) {
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, SURVIVAL_COLORS.canvas.hex);
  grad.addColorStop(0.5, SURVIVAL_COLORS.surface.hex);
  grad.addColorStop(1, SURVIVAL_COLORS.elevated.hex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(
    width * 0.72,
    height * 0.24,
    20,
    width * 0.72,
    height * 0.24,
    360,
  );
  glow.addColorStop(0, `rgba(${SURVIVAL_COLORS.primary.rgb}, 0.22)`);
  glow.addColorStop(1, `rgba(${SURVIVAL_COLORS.primary.rgb}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawAtmosphericOverlays(ctx, width, height) {
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    width * 0.24,
    width * 0.5,
    height * 0.48,
    width * 0.72,
  );
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(5, 7, 14, 0.46)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  const bottomGrad = ctx.createLinearGradient(0, height * 0.64, 0, height);
  bottomGrad.addColorStop(0, "rgba(6, 10, 18, 0)");
  bottomGrad.addColorStop(1, "rgba(6, 10, 18, 0.72)");
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, height * 0.64, width, height * 0.36);
}

function hasTransparentBackdrop(img, filePath) {
  const ext = path.extname(filePath || "").toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return false;
  try {
    const sample = createCanvas(24, 24);
    const sctx = sample.getContext("2d");
    sctx.drawImage(img, 0, 0, 24, 24);
    const { data } = sctx.getImageData(0, 0, 24, 24);
    const corners = [3, 23 * 4 + 3, 23 * 24 * 4 + 3, (24 * 24 - 1) * 4 + 3];
    return corners.some((idx) => data[idx] < 245);
  } catch {
    return ext === ".png" || ext === ".webp";
  }
}

function drawTransparentCharacter(
  ctx,
  img,
  centerX,
  stageHeight,
  speaking,
  hasOtherSpeaker,
) {
  const scaleFactor = speaking ? 1.04 : hasOtherSpeaker ? 0.94 : 0.96;
  const targetH = Math.round(stageHeight * 0.87 * scaleFactor);
  const ratio = img.width / Math.max(1, img.height);
  const drawH = targetH;
  const drawW = Math.max(1, Math.round(drawH * ratio));
  const drawX = Math.round(centerX - drawW * 0.5);
  const drawY = Math.round(stageHeight - drawH + 14);

  if (speaking) {
    ctx.save();
    ctx.shadowColor = "rgba(255, 224, 178, 0.36)";
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 2;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();
    return;
  }

  // Offscreen alpha-masked tint agar hanya siluet karakter yang diredupkan (tanpa kotak hitam)
  const off = createCanvas(drawW, drawH);
  const octx = off.getContext("2d");
  octx.drawImage(img, 0, 0, drawW, drawH);
  octx.globalCompositeOperation = "source-atop";
  octx.fillStyle = "rgba(10, 8, 22, 0.50)";
  octx.fillRect(0, 0, drawW, drawH);

  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.drawImage(off, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function drawOpaquePortraitCard(ctx, img, centerX, stageHeight, speaking) {
  const scaleFactor = speaking ? 1.04 : 0.94;
  const cardW = Math.round(230 * scaleFactor);
  const cardH = Math.round(290 * scaleFactor);
  const cardX = Math.round(centerX - cardW * 0.5);
  const cardY = Math.round(stageHeight - cardH - 36);
  const radius = 18;

  ctx.save();
  ctx.shadowColor = speaking
    ? `rgba(${SURVIVAL_COLORS.primary.rgb}, 0.45)`
    : "rgba(0, 0, 0, 0.5)";
  ctx.shadowBlur = speaking ? 24 : 14;
  ctx.fillStyle = "rgba(12, 16, 26, 0.85)";
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, radius);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cardX + 4, cardY + 4, cardW - 8, cardH - 8, radius - 4);
  ctx.clip();
  drawCoverImage(
    {
      drawImage: (source, dx, dy, dw, dh) =>
        ctx.drawImage(source, cardX + 4 + dx, cardY + 4 + dy, dw, dh),
    },
    img,
    cardW - 8,
    cardH - 8,
  );
  if (!speaking) {
    ctx.fillStyle = "rgba(10, 8, 22, 0.46)";
    ctx.fillRect(cardX + 4, cardY + 4, cardW - 8, cardH - 8);
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = speaking
    ? `rgba(${SURVIVAL_COLORS.primary.rgb}, 0.92)`
    : "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = speaking ? 3 : 1.5;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, radius);
  ctx.stroke();
  ctx.restore();
}

function drawBadgePill(ctx, text, x, y, options = {}) {
  const label = String(text || "").trim();
  if (!label) return;
  const {
    dotColor = SURVIVAL_COLORS.primary.hex,
    borderColor = `rgba(${SURVIVAL_COLORS.primary.rgb}, 0.48)`,
    bgColor = "rgba(9, 17, 13, 0.78)",
    textColor = "#F8FAFC",
    fontSize = 15,
    maxWidth = 420,
  } = options;

  ctx.save();
  ctx.font = `bold ${fontSize}px InterBold, MontserratBold, sans-serif`;
  let clipped = label;
  while (clipped.length > 4 && ctx.measureText(clipped).width > maxWidth - 48) {
    clipped = clipped.slice(0, -2) + "...";
  }
  const textWidth = ctx.measureText(clipped).width;
  const pillW = Math.min(maxWidth, Math.ceil(textWidth + 42));
  const pillH = 34;

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, pillW, pillH, 17);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = dotColor;
  ctx.beginPath();
  ctx.arc(x + 17, y + pillH * 0.5, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = textColor;
  ctx.textBaseline = "middle";
  ctx.fillText(clipped, x + 29, y + pillH * 0.5 + 0.5);
  ctx.restore();
}

function normalizeStageEntries(data = {}) {
  if (Array.isArray(data.stage)) {
    return data.stage.slice(0, 3).filter((entry) => entry && entry.id);
  }
  const singleChar = data.character || data.characterId;
  if (!singleChar) return [];
  return [
    {
      id: singleChar,
      name: data.speakerName || null,
      emotion: data.emotion || data.characterEmotion || "neutral",
      speaking: data.speaking !== undefined ? Boolean(data.speaking) : true,
      position: "center",
    },
  ];
}

function resolveStageSlotX(entry, index, total, width) {
  const pos = entry.position;
  if (total === 1) {
    const ratio = SLOT_X_SINGLE[pos] ?? SLOT_X_SINGLE.center;
    return width * ratio;
  }
  if (total === 2) {
    if (pos && SLOT_X_DOUBLE[pos] !== undefined) {
      return width * SLOT_X_DOUBLE[pos];
    }
    return width * (index === 0 ? SLOT_X_DOUBLE.left : SLOT_X_DOUBLE.right);
  }
  if (pos && SLOT_X_TRIPLE[pos] !== undefined) {
    return width * SLOT_X_TRIPLE[pos];
  }
  const slots = [SLOT_X_TRIPLE.left, SLOT_X_TRIPLE.center, SLOT_X_TRIPLE.right];
  return width * (slots[index] ?? 0.5);
}

/**
 * Render adegan Visual Novel 960x540 (16:9 PNG).
 * @param {object} data - { background, backgroundPath, character, emotion, location, title, speakerName, stage }
 * @returns {Promise<Buffer>}
 */
async function renderVnScene(data = {}) {
  return await runWithLimit("renderVnScene", async () => {
    const canvas = createCanvas(STAGE_WIDTH, STAGE_HEIGHT);
    const ctx = canvas.getContext("2d");

    // 1. Layer Latar Belakang
    const bgId = data.background || data.backgroundId;
    const bgPath =
      data.backgroundPath && fs.existsSync(data.backgroundPath)
        ? data.backgroundPath
        : resolveBackgroundPath(bgId);

    if (bgPath) {
      try {
        const bgImg = await loadImage(bgPath, bgPath);
        drawCoverImage(ctx, bgImg, STAGE_WIDTH, STAGE_HEIGHT);
      } catch {
        drawFallbackBackground(ctx, STAGE_WIDTH, STAGE_HEIGHT);
      }
    } else {
      drawFallbackBackground(ctx, STAGE_WIDTH, STAGE_HEIGHT);
    }

    drawAtmosphericOverlays(ctx, STAGE_WIDTH, STAGE_HEIGHT);

    // 2. Layer Karakter Panggung (1-3 karakter, rear non-speaking dulu lalu active speaker)
    const rawStage = normalizeStageEntries(data);
    const totalChars = rawStage.length;
    const hasAnySpeaking = rawStage.some((entry) => entry.speaking === true);

    const indexedStage = rawStage
      .map((entry, idx) => ({
        ...entry,
        _idx: idx,
        _x: resolveStageSlotX(entry, idx, totalChars, STAGE_WIDTH),
        _speaking: Boolean(entry.speaking),
      }))
      .sort((a, b) => {
        if (a._speaking === b._speaking) return a._idx - b._idx;
        return a._speaking ? 1 : -1;
      });

    let activeSpeakerName = null;
    for (const member of indexedStage) {
      const portraitPath =
        member.portraitPath && fs.existsSync(member.portraitPath)
          ? member.portraitPath
          : resolvePortraitPath(member.id, member.emotion || "neutral");
      if (!portraitPath) continue;

      try {
        const img = await loadImage(portraitPath, portraitPath);
        const isTransparent = hasTransparentBackdrop(img, portraitPath);
        if (isTransparent) {
          drawTransparentCharacter(
            ctx,
            img,
            member._x,
            STAGE_HEIGHT,
            member._speaking,
            hasAnySpeaking,
          );
        } else {
          drawOpaquePortraitCard(
            ctx,
            img,
            member._x,
            STAGE_HEIGHT,
            member._speaking,
          );
        }
        if (member._speaking && member.name) {
          activeSpeakerName = member.name;
        }
      } catch {
        // Lewati jika satu aset potret gagal dimuat
      }
    }

    // 3. Badge Lokasi / Adegan di kiri atas & Nameplate pembicara aktif di kiri bawah
    const badgeText = data.location || data.title || "Desa Sukamaju";
    drawBadgePill(ctx, badgeText, 20, 18, {
      dotColor: SURVIVAL_COLORS.primary.hex,
      borderColor: `rgba(${SURVIVAL_COLORS.primary.rgb}, 0.50)`,
      bgColor: "rgba(9, 17, 13, 0.78)",
    });

    const speakerLabel = activeSpeakerName || data.speakerName;
    if (
      speakerLabel &&
      speakerLabel !== "Narrator" &&
      speakerLabel !== "System"
    ) {
      drawBadgePill(ctx, speakerLabel, 20, STAGE_HEIGHT - 54, {
        dotColor: NAURA_COLORS.primary.hex,
        borderColor: `rgba(${NAURA_COLORS.primary.rgb}, 0.55)`,
        bgColor: "rgba(18, 21, 31, 0.84)",
        fontSize: 16,
      });
    }

    return canvas.toBuffer("image/png");
  });
}

module.exports = {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  CHARACTER_ALIASES,
  EMOTION_ALIASES,
  EMOTION_FALLBACKS,
  resolveBackgroundPath,
  resolvePortraitPath,
  renderVnScene,
};
