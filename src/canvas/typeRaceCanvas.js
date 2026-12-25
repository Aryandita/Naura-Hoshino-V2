"use strict";

const { createCanvas, runWithLimit } = require("./canvasRuntime");

const DIFFICULTY_STYLES = {
  easy: {
    accent: "#22C55E",
    badgeBg: "rgba(34, 197, 94, 0.18)",
    label: "MUDAH",
  },
  medium: {
    accent: "#38BDF8",
    badgeBg: "rgba(56, 189, 248, 0.18)",
    label: "SEDANG",
  },
  hard: {
    accent: "#F59E0B",
    badgeBg: "rgba(245, 158, 11, 0.18)",
    label: "SULIT",
  },
};

function drawRoundedRect(
  ctx,
  x,
  y,
  w,
  h,
  r,
  fillColor,
  strokeColor,
  lineWidth,
) {
  ctx.save();
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
  if (fillColor) {
    ctx.fillStyle = fillColor;
    ctx.fill();
  }
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth || 1;
    ctx.stroke();
  }
  ctx.restore();
}

function wrapTextLines(ctx, text, maxWidth) {
  const words = String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Render kartu kutipan TypeRacer anti copy-paste (960 x dynamic height).
 * @param {object} payload
 * @param {string} payload.quote
 * @param {string} [payload.difficulty='medium']
 * @param {string} [payload.difficultyLabel]
 * @param {number} [payload.length]
 * @param {number} [payload.timeLimitSeconds=90]
 * @returns {Promise<Buffer>}
 */
async function renderTypeRaceCard(payload = {}) {
  return runWithLimit("typeRaceCard", async () => {
    const quote = String(payload.quote || "").trim();
    const diffKey = DIFFICULTY_STYLES[payload.difficulty]
      ? payload.difficulty
      : "medium";
    const style = DIFFICULTY_STYLES[diffKey];
    const diffText = String(
      payload.difficultyLabel || style.label,
    ).toUpperCase();
    const charLength = Number(payload.length) || quote.length;
    const timeLimit = Number(payload.timeLimitSeconds) || 90;

    const W = 960;
    const padX = 48;
    const quoteBoxPadX = 32;
    const maxTextWidth = W - padX * 2 - quoteBoxPadX * 2;

    const measureCanvas = createCanvas(W, 360);
    const mCtx = measureCanvas.getContext("2d");
    const fontSize = quote.length > 170 ? 25 : quote.length > 120 ? 28 : 31;
    const lineHeight = Math.round(fontSize * 1.48);
    mCtx.font = `600 ${fontSize}px sans-serif`;
    const lines = wrapTextLines(mCtx, quote, maxTextWidth);

    const quoteBoxHeight = Math.max(150, lines.length * lineHeight + 56);
    const H = Math.max(320, 128 + quoteBoxHeight + 52);

    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext("2d");

    // Dark slate background gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0F172A");
    bg.addColorStop(0.55, "#1E293B");
    bg.addColorStop(1, "#0B1120");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle diagonal anti-OCR pattern across canvas
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.05)";
    ctx.lineWidth = 1;
    for (let x = -H; x < W + H; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H, H);
      ctx.stroke();
    }
    ctx.restore();

    // Soft top-left glow matching difficulty
    const glow = ctx.createRadialGradient(140, 80, 10, 140, 80, 260);
    glow.addColorStop(0, style.badgeBg);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Outer card border
    drawRoundedRect(ctx, 14, 14, W - 28, H - 28, 20, null, style.accent, 2);

    // Header
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "700 22px sans-serif";
    ctx.fillText("TYPERACER SPEED ARENA", padX, 64);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "500 15px sans-serif";
    ctx.fillText(
      `Ketik ulang kalimat di bawah ini langsung di chat (${charLength} karakter | batas ${timeLimit} detik)`,
      padX,
      90,
    );

    // Difficulty pill badge (top-right)
    ctx.font = "700 14px sans-serif";
    const badgeText = diffText;
    const badgeW = Math.max(
      96,
      Math.ceil(ctx.measureText(badgeText).width) + 28,
    );
    const badgeX = W - padX - badgeW;
    drawRoundedRect(
      ctx,
      badgeX,
      44,
      badgeW,
      34,
      17,
      style.badgeBg,
      style.accent,
      1.5,
    );
    ctx.fillStyle = style.accent;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeText, badgeX + badgeW / 2, 61);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    // Inner quote container
    const boxY = 114;
    drawRoundedRect(
      ctx,
      padX,
      boxY,
      W - padX * 2,
      quoteBoxHeight,
      16,
      "rgba(2, 6, 23, 0.72)",
      "rgba(148, 163, 184, 0.25)",
      1.5,
    );

    // Left accent bar inside quote box
    drawRoundedRect(
      ctx,
      padX + 10,
      boxY + 18,
      5,
      quoteBoxHeight - 36,
      3,
      style.accent,
      null,
      0,
    );

    // Subtle noise dots inside quote box for anti-OCR without hurting readability
    ctx.save();
    ctx.fillStyle = "rgba(226, 232, 240, 0.04)";
    for (let i = 0; i < 60; i++) {
      const dx = padX + 24 + ((i * 137) % (W - padX * 2 - 48));
      const dy = boxY + 16 + ((i * 73) % (quoteBoxHeight - 32));
      ctx.fillRect(dx, dy, 2, 2);
    }
    ctx.restore();

    // Target quote text (centered vertically inside box)
    ctx.font = `600 ${fontSize}px sans-serif`;
    ctx.fillStyle = "#F1F5F9";
    const totalTextHeight = lines.length * lineHeight;
    let textY =
      boxY + Math.round((quoteBoxHeight - totalTextHeight) / 2) + fontSize - 4;
    for (const line of lines) {
      ctx.fillText(line, padX + quoteBoxPadX, textY);
      textY += lineHeight;
    }

    // Footer tip
    ctx.fillStyle = "#64748B";
    ctx.font = "500 13px sans-serif";
    ctx.fillText(
      "Naura Arcade - Anti Copy-Paste Canvas | Perhatikan huruf besar, kecil, dan tanda baca",
      padX,
      H - 28,
    );

    return canvas.toBuffer("image/png");
  });
}

module.exports = {
  DIFFICULTY_STYLES,
  wrapTextLines,
  renderTypeRaceCard,
};
