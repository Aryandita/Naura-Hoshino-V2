"use strict";

const { createCanvas, runWithLimit } = require("./canvasRuntime");
const {
  getRecipeById,
  resolveCafeTheme,
} = require("../survival/data/cafeRecipes");

/**
 * Render kartu visual etalase Kedai & Kopitiam Adisha (Naura Wilds).
 */
async function drawCafeCard(cafeData) {
  return await runWithLimit(async () => {
    const width = 800;
    const height = 500;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");

    const theme = resolveCafeTheme(cafeData.theme);
    const level = cafeData.level || 1;
    const rep = cafeData.reputation || 0;
    const isPratama =
      cafeData.branch === "kota_pratama" && Boolean(cafeData.pratamaUnlocked);
    const currencyCode = isPratama ? "PD" : "SC";
    const branchLabel = isPratama ? "KOTA PRATAMA (PD)" : "DESA SUKAMAJU (SC)";
    const uncollected = isPratama
      ? Number(cafeData.uncollectedPd || 0)
      : Number(cafeData.uncollectedRevenue || 0);

    // 1. Warm Timber & Hearth Background
    ctx.fillStyle = "#120D0A";
    ctx.beginPath();
    ctx.roundRect(10, 10, width - 20, height - 20, 20);
    ctx.fill();

    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, theme.secondary);
    bgGrad.addColorStop(0.65, "#1C1410");
    bgGrad.addColorStop(1, "#0F0B08");
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(15, 15, width - 30, height - 30, 16);
    ctx.fill();

    // 2. Warm Brass Frame Border
    ctx.save();
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(15, 15, width - 30, height - 30, 16);
    ctx.stroke();
    ctx.restore();

    // 3. Header: Brand Label & Badges
    ctx.font = 'bold 13px "Outfit", "EmojiFont"';
    ctx.fillStyle = theme.accent;
    ctx.textAlign = "left";
    ctx.fillText(`KEDAI & KOPITIAM ADISHA  -  ${branchLabel}`, 40, 50);

    ctx.font = 'bold 13px "Outfit", "EmojiFont"';
    ctx.fillStyle = "#FDE68A";
    ctx.textAlign = "right";
    ctx.fillText(`LEVEL ${level}  |  ${rep} REP`, width - 40, 50);

    // Cafe Name
    ctx.font = 'bold 28px "MontserratBold", "EmojiFont"';
    ctx.fillStyle = "#FEF3C7";
    ctx.textAlign = "left";
    ctx.fillText(cafeData.cafeName || "Kedai Kopitiam Sukamaju", 40, 90);

    // 4. Quick Overview Bar (Idle Revenue & Served Count)
    ctx.fillStyle = "rgba(255, 248, 231, 0.06)";
    ctx.beginPath();
    ctx.roundRect(40, 115, width - 80, 50, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(245, 158, 11, 0.25)";
    ctx.stroke();

    ctx.font = '13px "Outfit", "EmojiFont"';
    ctx.fillStyle = "#FDE68A";
    ctx.fillText("Kas Pasif Kedai:", 55, 146);

    ctx.font = 'bold 15px "Outfit", "EmojiFont"';
    ctx.fillStyle = uncollected > 0 ? "#86EFAC" : "#A8A29E";
    ctx.fillText(
      `${uncollected.toLocaleString("id-ID")} ${currencyCode}`,
      185,
      146,
    );

    ctx.font = '13px "Outfit", "EmojiFont"';
    ctx.fillStyle = "#FDE68A";
    ctx.textAlign = "right";
    ctx.fillText("Tamu Dilayani:", width - 150, 146);

    ctx.font = 'bold 15px "Outfit", "EmojiFont"';
    ctx.fillStyle = theme.accent;
    ctx.fillText(`${cafeData.customersServed || 0}`, width - 55, 146);
    ctx.textAlign = "left";

    // 5. Active Dishes Showcase Grid (Bottom Area)
    ctx.font = 'bold 15px "Outfit", "EmojiFont"';
    ctx.fillStyle = theme.primary;
    ctx.fillText("ETALASE HIDANGAN SIAP SAJI", 40, 200);

    const dishes = cafeData.activeDishes || {};
    const dishEntries = Object.entries(dishes).filter(
      ([, count]) => Number(count) > 0,
    );

    if (dishEntries.length === 0) {
      ctx.fillStyle = "rgba(255, 248, 231, 0.04)";
      ctx.beginPath();
      ctx.roundRect(40, 220, width - 80, 230, 14);
      ctx.fill();

      ctx.font = '15px "Outfit", "EmojiFont"';
      ctx.fillStyle = "rgba(254, 243, 199, 0.65)";
      ctx.textAlign = "center";
      ctx.fillText(
        "Etalase kosong! Tekan Masak Menu di /survival life cafe",
        width / 2,
        340,
      );
    } else {
      const cardW = (width - 110) / 3;
      const cardH = 230;

      dishEntries.slice(0, 3).forEach(([recipeId, count], idx) => {
        const recipe = getRecipeById(recipeId) || {
          name: recipeId,
          emoji: "🍜",
          price: 180,
          buff: { description: "Khasiat Kedai" },
        };
        const cardX = 40 + idx * (cardW + 15);
        const cardY = 220;

        ctx.fillStyle = "rgba(255, 248, 231, 0.05)";
        ctx.beginPath();
        ctx.roundRect(cardX, cardY, cardW, cardH, 12);
        ctx.fill();
        ctx.strokeStyle = "rgba(245, 158, 11, 0.25)";
        ctx.stroke();

        ctx.font = '36px "EmojiFont"';
        ctx.textAlign = "center";
        ctx.fillText(recipe.emoji || "🍜", cardX + cardW / 2, cardY + 52);

        ctx.font = 'bold 14px "Outfit", "EmojiFont"';
        ctx.fillStyle = "#FEF3C7";
        ctx.fillText(
          recipe.name.substring(0, 24),
          cardX + cardW / 2,
          cardY + 88,
        );

        ctx.font = 'bold 12px "Outfit", "EmojiFont"';
        ctx.fillStyle = "#86EFAC";
        ctx.fillText(`STOK: ${count} PORSI`, cardX + cardW / 2, cardY + 118);

        ctx.font = 'bold 13px "Outfit", "EmojiFont"';
        ctx.fillStyle = "#FDE68A";
        ctx.fillText(
          `${(recipe.price || 180).toLocaleString("id-ID")} SC / porsi`,
          cardX + cardW / 2,
          cardY + 145,
        );

        ctx.font = '11px "Outfit", "EmojiFont"';
        ctx.fillStyle = "#D6D3D1";
        const buffDesc = recipe.buff
          ? recipe.buff.description
          : "Khasiat Kedai";
        ctx.fillText(buffDesc.substring(0, 28), cardX + cardW / 2, cardY + 188);
      });
    }

    return canvas.toBuffer("image/png");
  });
}

module.exports = {
  drawCafeCard,
  renderCafeCard: drawCafeCard,
};
