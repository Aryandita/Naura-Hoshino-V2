"use strict";

/**
 * dashboard/routes/adishaNpcInteractions.js
 * Endpoint interaksi RPG & AI on-demand untuk NPC di Peta Adisha 3D:
 * - GET  /world/npc/:npcId/context
 * - POST /world/npc/:npcId/greet
 * - POST /world/npc/:npcId/gift
 * - POST /world/npc/:npcId/shop/buy
 * - POST /world/npc/:npcId/chat
 */

const UserNPC = require("../../src/models/UserNPC");
const npcsData = require("../../src/survival/data/npcs");
const { ADISHA_REGIONS } = require("../../src/survival/data/adishaWorldData");
const npcGiftPreferences = require("../../src/survival/data/npcGiftPreferences");
const shopkeepers = require("../../src/survival/data/shopkeepers");
const shopStock = require("../../src/survival/data/shopStock");
const npcPerksEngine = require("../../src/survival/engines/npcPerksEngine");
const { COIN, COUPON } = require("../../src/survival/engines/currency");
const inventoryHelper = require("../../src/survival/engines/inventoryHelper");
const {
  GREET_COOLDOWN_MS,
  MAX_DAILY_GIFTS,
  GIFT_COST,
  isSameDay,
  refreshRelationship,
} = require("../../src/survival/helpers/npcHelpers");
const { getTimeState } = require("../../src/survival/helpers/survivalTime");
const { stripThinkingArtifacts } = require("../../src/adapters/aiBoundaryAdapter");
const RateLimiter = require("../../src/utils/rateLimiter");
const { logger } = require("../../src/managers/logger");
const { getMapNpcById } = require("./adishaMapNpcs");

const COIN_GIFT_ID = "__coin_gift__";

function currencyCodeForShop(shopCurrency) {
  if (shopCurrency === COUPON) return "VB";
  if (shopCurrency === COIN) return "PD";
  return "SC";
}

function discountPercentForLevel(level) {
  const safe = Math.max(0, Math.min(4, Number(level) || 0));
  if (safe === 1) return 10;
  if (safe === 2) return 15;
  if (safe === 3) return 20;
  if (safe >= 4) return 25;
  return 0;
}

function buildShopPayload(shopKey, discountPercent = 0) {
  const shop = shopkeepers.SHOPS[shopKey];
  if (!shop) return null;
  const currencyCode = currencyCodeForShop(shop.currency);
  const categories = [];
  const items = [];

  for (const [catKey, catLabel] of Object.entries(shop.categories || {})) {
    const rawList = shopStock.stockForShop(shopKey, catKey) || [];
    const filtered = rawList.filter(
      (entry) =>
        entry &&
        entry.id &&
        !String(entry.id).startsWith("prop_") &&
        !String(entry.id).startsWith("veh_"),
    );
    if (filtered.length === 0) continue;
    categories.push({ key: catKey, label: catLabel });
    for (const entry of filtered) {
      const basePrice = Math.max(1, Number(entry.price) || 1);
      const saved = Math.floor((basePrice * discountPercent) / 100);
      const finalPrice = Math.max(1, basePrice - saved);
      items.push({
        id: entry.id,
        name: entry.name || entry.id,
        category: catKey,
        basePrice,
        finalPrice,
        discountPercent,
        currencyCode,
        description: entry.description || "",
      });
    }
  }

  return {
    key: shop.key,
    name: shop.shopName,
    currencyCode,
    discountPercent,
    categories,
    items,
  };
}

function buildRelationshipSnapshot(rel, canMarry = false) {
  const level = Math.max(0, Math.min(4, Number(rel?.level ?? rel?.relationshipLevel) || 0));
  const affection = Math.max(0, Number(rel?.affection) || 0);
  const title =
    rel?.title ||
    npcPerksEngine.RELATIONSHIP_TITLES?.[level] ||
    ["Kenalan", "Teman", "Sahabat", "Sahabat Karib / Pacar", "Pasangan Hidup"][level] ||
    "Kenalan";
  return {
    affection,
    level,
    title,
    isMarried: Boolean(rel?.isMarried || level === 4),
    discountPercent: discountPercentForLevel(level),
    canMarry: Boolean(canMarry),
  };
}

function pickRandomLine(list, fallback) {
  if (!Array.isArray(list) || list.length === 0) return fallback;
  return list[Math.floor(Math.random() * list.length)];
}

function registerAdishaNpcRoutes(router, deps = {}) {
  const {
    cacheManager,
    requireApiLogin,
    runPlayerMutation,
    runPaidMutation,
    paymentFailure,
    balanceOf,
    freshBalance,
    strictKeyOf,
  } = deps;

  async function safeFindBond(userId, npcId) {
    try {
      return await UserNPC.findOne({ where: { userId, npcId } });
    } catch (_) {
      return null;
    }
  }

  async function safeFindOrCreateBond(userId, npcId) {
    const [row] = await UserNPC.findOrCreate({
      where: { userId, npcId },
      defaults: { affection: 0, relationshipLevel: 0, dailyGifts: 0 },
    });
    return row;
  }

  // 1. Konteks lengkap NPC (relasi, daftar hadiah inventory, etalase toko)
  router.get("/world/npc/:npcId/context", async (req, res) => {
    try {
      const npc = getMapNpcById(req.params.npcId);
      if (!npc) {
        return res
          .status(404)
          .json({ success: false, error: "NPC tidak ditemukan di Peta Adisha." });
      }

      const isLoggedIn = Boolean(
        typeof req.isAuthenticated === "function" &&
          req.isAuthenticated() &&
          req.user,
      );
      const now = new Date();

      let relationship = npc.canGift
        ? buildRelationshipSnapshot(null, npc.canMarry)
        : null;
      let giftState = {
        giftsToday: 0,
        maxDailyGifts: npc.canGift ? MAX_DAILY_GIFTS : 0,
        greetCooldownRemainingMs: 0,
        items: [],
      };

      if (isLoggedIn && npc.canGift) {
        const userId = req.user.id;
        const [rel, bond, profile] = await Promise.all([
          npcPerksEngine.getNpcRelationship(userId, npc.id),
          safeFindBond(userId, npc.id),
          cacheManager.getUserProfile(userId).catch(() => null),
        ]);

        relationship = buildRelationshipSnapshot(rel, npc.canMarry);

        const giftsToday = isSameDay(bond?.lastInteraction, now)
          ? Number(bond?.dailyGifts) || 0
          : 0;
        const lastMs = bond?.lastInteraction
          ? new Date(bond.lastInteraction).getTime()
          : 0;
        const greetCooldownRemainingMs =
          lastMs > 0 ? Math.max(0, GREET_COOLDOWN_MS - (now.getTime() - lastMs)) : 0;

        const inv = inventoryHelper.safeParseInventory(profile?.inventory);
        const giftItems = inv
          .filter((it) => it && it.id && Number(it.amount ?? 1) > 0)
          .slice(0, 12)
          .map((it) => {
            const evalRes = npcGiftPreferences.evaluateGift(npc.id, it.id);
            return {
              id: it.id,
              name: it.name || it.id,
              amount: Number(it.amount ?? 1),
              tierLabel: evalRes.label,
              rp: evalRes.rp,
            };
          });

        giftItems.push({
          id: COIN_GIFT_ID,
          name: "Bingkisan Koin Sukamaju",
          amount: 1,
          cost: GIFT_COST,
          currency: "SC",
          tierLabel: "Sederhana",
          rp: 5,
        });

        giftState = {
          giftsToday,
          maxDailyGifts: MAX_DAILY_GIFTS,
          greetCooldownRemainingMs,
          items: giftItems,
        };
      }

      const shop = npc.shopKey
        ? buildShopPayload(npc.shopKey, relationship?.discountPercent || 0)
        : null;

      return res.json({
        success: true,
        isLoggedIn,
        npc,
        relationship,
        giftState,
        shop,
        coinGiftCost: GIFT_COST,
      });
    } catch (err) {
      logger.error("[AdishaNpcContext] Error:", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. Sapa NPC (sinkron ke afeksi UserNPC bila login)
  router.post("/world/npc/:npcId/greet", requireApiLogin, async (req, res) => {
    try {
      const npc = getMapNpcById(req.params.npcId);
      if (!npc) {
        return res
          .status(404)
          .json({ success: false, error: "NPC tidak ditemukan di Peta Adisha." });
      }

      const line = pickRandomLine(
        npc.greetings,
        "Halo! Senang bertemu denganmu di Benua Adisha.",
      );
      if (!npc.canGift) {
        return res.json({
          success: true,
          onCooldown: false,
          affectionDelta: 0,
          message: line,
        });
      }

      const userId = req.user.id;
      const outcome = await cacheManager.withLock(
        `lock:dashboard:npc:${userId}:${npc.id}`,
        10000,
        async () => {
          const now = new Date();
          const row = await safeFindOrCreateBond(userId, npc.id);
          const lastMs = row.lastInteraction
            ? new Date(row.lastInteraction).getTime()
            : 0;
          const remaining =
            lastMs > 0 ? GREET_COOLDOWN_MS - (now.getTime() - lastMs) : 0;

          if (remaining > 0) {
            return {
              onCooldown: true,
              cooldownRemainingMs: remaining,
              affectionDelta: 0,
              relationship: buildRelationshipSnapshot(
                { affection: row.affection, level: row.relationshipLevel },
                npc.canMarry,
              ),
              message: line,
            };
          }

          const bonus = Math.floor(Math.random() * 2) + 1;
          row.affection = Math.min(100, (Number(row.affection) || 0) + bonus);
          row.lastInteraction = now;
          refreshRelationship(row, npcsData[npc.id] || { id: npc.id, type: "teman" });
          await row.save({
            fields: ["affection", "lastInteraction", "relationshipLevel"],
          });

          return {
            onCooldown: false,
            cooldownRemainingMs: GREET_COOLDOWN_MS,
            affectionDelta: bonus,
            relationship: buildRelationshipSnapshot(
              { affection: row.affection, level: row.relationshipLevel },
              npc.canMarry,
            ),
            message: line,
          };
        },
      );

      return res.json({ success: true, ...outcome });
    } catch (err) {
      logger.error("[AdishaNpcGreet] Error:", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. Beri hadiah ke NPC (item inventory atau bingkisan koin SC atomik)
  router.post("/world/npc/:npcId/gift", requireApiLogin, async (req, res) => {
    try {
      const npc = getMapNpcById(req.params.npcId);
      if (!npc) {
        return res
          .status(404)
          .json({ success: false, error: "NPC tidak ditemukan di Peta Adisha." });
      }
      if (!npc.canGift) {
        return res.status(400).json({
          success: false,
          error: `${npc.name} tidak memiliki sistem hubungan untuk menerima hadiah.`,
        });
      }

      const itemId = String(req.body?.itemId || "").trim();
      if (!itemId) {
        return res
          .status(400)
          .json({ success: false, error: "Pilih hadiah yang ingin diberikan." });
      }

      const requestKey = strictKeyOf(req);
      const userId = req.user.id;

      const outcome = await cacheManager.withLock(
        `lock:dashboard:npc:${userId}:${npc.id}`,
        10000,
        async () => {
          const now = new Date();
          const row = await safeFindOrCreateBond(userId, npc.id);
          const giftsToday = isSameDay(row.lastInteraction, now)
            ? Number(row.dailyGifts) || 0
            : 0;
          if (giftsToday >= MAX_DAILY_GIFTS) {
            return {
              status: 400,
              body: {
                success: false,
                error: `Batas hadiah harian untuk ${npc.name} sudah tercapai (${MAX_DAILY_GIFTS}/${MAX_DAILY_GIFTS}).`,
              },
            };
          }

          let deltaRp = 5;
          let tierLabel = "Sederhana";
          let quote = "Terima kasih banyak atas bingkisannya!";
          let newBalance = null;

          if (itemId === COIN_GIFT_ID) {
            const player = await cacheManager.getUserSurvival(userId);
            const currentSc = Number(
              player?.sukamajuCoins ?? player?.starFragments ?? 0,
            );
            if (currentSc < GIFT_COST) {
              return {
                status: 400,
                body: {
                  success: false,
                  error: `Saldo SC tidak cukup untuk bingkisan (${GIFT_COST} SC).`,
                },
              };
            }

            const payment = await runPaidMutation({
              player: { userId },
              currencyType: "SC",
              amount: GIFT_COST,
              reason: `dashboard_npc_gift_${npc.id}`,
              requestKey,
              action: async () => {},
            });
            if (!payment.ok) {
              return paymentFailure(
                payment,
                `Saldo SC tidak cukup untuk bingkisan (${GIFT_COST} SC).`,
              );
            }
            newBalance = await freshBalance(userId, "SC");
          } else {
            const taken = await inventoryHelper.takeItemsAtomic(userId, [{ id: itemId, amount: 1 }]);
            if (!taken || !taken.ok) {
              return {
                status: 400,
                body: {
                  success: false,
                  error: "Item hadiah tidak ditemukan atau tidak cukup di tasmu.",
                },
              };
            }
            const evalRes = npcGiftPreferences.evaluateGift(npc.id, itemId);
            deltaRp = evalRes.rp;
            tierLabel = evalRes.label;
            quote = evalRes.quote || quote;
          }

          row.affection = Math.max(0, (Number(row.affection) || 0) + deltaRp);
          row.dailyGifts = giftsToday + 1;
          row.lastInteraction = now;
          refreshRelationship(row, npcsData[npc.id] || { id: npc.id, type: "teman" });
          await row.save({
            fields: [
              "affection",
              "dailyGifts",
              "lastInteraction",
              "relationshipLevel",
            ],
          });

          return {
            status: 200,
            body: {
              success: true,
              deltaRp,
              tierLabel,
              quote,
              giftsToday: row.dailyGifts,
              maxDailyGifts: MAX_DAILY_GIFTS,
              relationship: buildRelationshipSnapshot(
                { affection: row.affection, level: row.relationshipLevel },
                npc.canMarry,
              ),
              ...(newBalance !== null ? { currency: "SC", newBalance } : {}),
            },
          };
        },
      );

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      logger.error("[AdishaNpcGift] Error:", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4. Beli barang di toko NPC (diskon relasi + transaksi atomik)
  router.post(
    "/world/npc/:npcId/shop/buy",
    requireApiLogin,
    async (req, res) => {
      try {
        const npc = getMapNpcById(req.params.npcId);
        if (!npc) {
          return res.status(404).json({
            success: false,
            error: "NPC tidak ditemukan di Peta Adisha.",
          });
        }
        if (!npc.shopKey) {
          return res.status(400).json({
            success: false,
            error: `${npc.name} tidak mengelola toko.`,
          });
        }

        const shop = shopkeepers.SHOPS[npc.shopKey];
        const category = String(req.body?.category || "").trim();
        const itemId = String(req.body?.itemId || "").trim();
        if (!category || !itemId) {
          return res.status(400).json({
            success: false,
            error: "Kategori dan barang wajib dipilih.",
          });
        }
        if (itemId.startsWith("prop_") || itemId.startsWith("veh_")) {
          return res.status(400).json({
            success: false,
            error:
              "Pembelian properti atau kendaraan dilakukan melalui dealer resmi atau perintah Discord.",
          });
        }

        const stockList = shopStock.stockForShop(npc.shopKey, category) || [];
        const item = stockList.find((it) => it && it.id === itemId);
        if (!item) {
          return res.status(404).json({
            success: false,
            error: "Barang tidak tersedia di etalase toko ini.",
          });
        }

        const currencyType = currencyCodeForShop(shop.currency);
        const requestKey = strictKeyOf(req);

        const outcome = await runPlayerMutation(req, async (player) => {
          const { discountedPrice, discountPercent } =
            await npcPerksEngine.calculateDiscount(
              player.userId,
              npc.id,
              item.price,
            );
          const currentBal = balanceOf(player, currencyType);
          if (currentBal < discountedPrice) {
            return {
              status: 400,
              body: {
                success: false,
                error: `Saldo tidak cukup! Butuh ${discountedPrice} ${currencyType}, saldo kamu ${currentBal} ${currencyType}.`,
              },
            };
          }

          const payment = await runPaidMutation({
            player,
            currencyType,
            amount: discountedPrice,
            reason: `dashboard_npc_shop_${npc.shopKey}_${item.id}`,
            requestKey,
            action: async () => {
              const added = await inventoryHelper.addItemsAtomic(player.userId, [
                { id: item.id, name: item.name || item.id, amount: 1 },
              ]);
              if (!added || added.ok === false) {
                throw new Error("Gagal menambahkan item ke tas.");
              }
            },
          });

          if (!payment.ok) {
            return paymentFailure(
              payment,
              `Saldo tidak cukup! Butuh ${discountedPrice} ${currencyType}, saldo kamu ${currentBal} ${currencyType}.`,
            );
          }

          const newBalance = await freshBalance(player.userId, currencyType);
          return {
            status: 200,
            body: {
              success: true,
              item: {
                id: item.id,
                name: item.name || item.id,
                basePrice: item.price,
                finalPrice: discountedPrice,
                discountPercent,
                currency: currencyType,
              },
              newBalance,
              message: shopkeepers
                .say(shop.dialog.bought, {
                  nama: player.displayName,
                  barang: item.name || item.id,
                })
                .replace(/\*\*/g, ""),
            },
          };
        });

        return res.status(outcome.status).json(outcome.body);
      } catch (err) {
        logger.error("[AdishaNpcShopBuy] Error:", err.message);
        return res.status(500).json({ success: false, error: err.message });
      }
    },
  );

  // 5. Ngobrol AI sesuai kepribadian NPC (on-demand + rate-limit)
  router.post("/world/npc/:npcId/chat", requireApiLogin, async (req, res) => {
    try {
      const npc = getMapNpcById(req.params.npcId);
      if (!npc) {
        return res
          .status(404)
          .json({ success: false, error: "NPC tidak ditemukan di Peta Adisha." });
      }

      const rawMessage = req.body?.message;
      const cleanMessage =
        typeof rawMessage === "string" ? rawMessage.trim() : "";
      if (!cleanMessage) {
        return res
          .status(400)
          .json({ success: false, error: "Pesan tidak boleh kosong." });
      }
      if (cleanMessage.length > 300) {
        return res.status(400).json({
          success: false,
          error: "Pesan maksimal 300 karakter.",
        });
      }

      const limit = await RateLimiter.consume(
        req.user.id,
        "adisha_npc_ai_chat",
        10,
        60,
      );
      if (limit.limited) {
        return res.status(429).json({
          success: false,
          error: `Terlalu banyak pesan. Coba lagi dalam ${limit.retryAfter} detik.`,
          retryAfter: limit.retryAfter,
        });
      }

      const rawHistory = Array.isArray(req.body?.history)
        ? req.body.history
        : [];
      const safeHistory = rawHistory
        .filter(
          (h) =>
            h &&
            (h.role === "user" || h.role === "model") &&
            typeof h.content === "string" &&
            h.content.trim().length > 0,
        )
        .slice(-6)
        .map((h) => ({
          role: h.role,
          content: h.content.trim().slice(0, 300),
        }));

      const rel = npc.canGift
        ? await npcPerksEngine.getNpcRelationship(req.user.id, npc.id)
        : { title: "Pengembara", level: 0 };
      const now = new Date();
      const timeState = getTimeState(now.getHours());
      let weather = "sunny";
      try {
        const seasonEngine = require("../../src/services/seasonEngine");
        weather = seasonEngine.getCurrentWeather?.()?.id || "sunny";
      } catch (_) {}
      const regionName = ADISHA_REGIONS[npc.regionId]?.name || npc.regionId;
      const systemInstruction = [
        `Kamu berperan penuh sebagai ${npc.name} (${npc.title}) di ${regionName}, Benua Adisha.`,
        npc.personality
          ? `Kepribadianmu: ${npc.personality}`
          : "Kepribadianmu: ramah dan khas warga Adisha.",
        `Status hubunganmu dengan lawan bicara saat ini: ${rel.title} (Level ${rel.level}).`,
        `Waktu dalam dunia saat ini: ${timeState?.label || timeState?.name || "siang"} (jam ${now.getHours()}:00). Cuaca: ${weather}.`,
        "Jawab singkat, alami, dan tetap sesuai karakter dalam Bahasa Indonesia (1 hingga 3 kalimat).",
        "Jangan pernah menampilkan pemikiran internal, analisis, tag <think>, atau komentar di luar karakter.",
      ].join("\n");

      try {
        const aiEnsembleRouter = require("../../src/ai/aiEnsembleRouter");
        const result = await aiEnsembleRouter.generate({
          taskType: aiEnsembleRouter.TASK_TYPES.GENERAL_CHAT,
          prompt: cleanMessage,
          systemInstruction,
          history: safeHistory,
          userId: req.user.id,
          config: { maxOutputTokens: 220, temperature: 0.8 },
        });
        const cleaned = stripThinkingArtifacts(String(result?.text || ""));
        if (cleaned) {
          return res.json({
            success: true,
            reply: cleaned,
            provider: result?.provider || "openrouter",
            model: result?.model || null,
            fallback: false,
          });
        }
      } catch (aiErr) {
        logger.warn(
          `[AdishaNpcChat] AI error untuk ${npc.id}, pakai sapaan kurasi: ${aiErr.message}`,
        );
      }

      return res.json({
        success: true,
        reply: pickRandomLine(
          npc.greetings,
          "Halo! Maaf, pikiranku sedang sedikit sibuk saat ini.",
        ),
        provider: "fallback",
        model: null,
        fallback: true,
      });
    } catch (err) {
      logger.error("[AdishaNpcChat] Error:", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });
}

module.exports = {
  COIN_GIFT_ID,
  registerAdishaNpcRoutes,
};
